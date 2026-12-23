import { createHmac, timingSafeEqual } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import {
  CATEGORIES,
  CRYPTO_COIN_IDS,
  DbError,
  FULFILLMENTS,
  ORDER_STATUSES,
  PAYMENT_ICON_IDS,
  PRODUCT_STATUSES,
  SALE_TYPES,
  addStockItems,
  buildOverview,
  cancelSubscription,
  createOrder,
  createPaymentMethod,
  createProduct,
  deleteOrder,
  deletePaymentMethod,
  deleteProduct,
  deleteStockItem,
  extendSubscription,
  getOrder,
  getOrderByPublicCode,
  getProduct,
  getSettings,
  hasWebhookEvent,
  isProductIdTaken,
  listCustomers,
  listLicenses,
  listNotificationLog,
  listOrders,
  listProducts,
  listStockItems,
  listSubscriptions,
  openDb,
  recordWebhookEvent,
  revokeLicense,
  revokeLicensesForOrder,
  saveCryptoSettings,
  saveNotificationSettings,
  saveStoreSettings,
  saveStripeSettings,
  setOrderPayment,
  updateOrderStatus,
  updatePaymentMethod,
  updateProduct,
  type AppDb,
  type Order,
  type Product,
  type ProductInput,
} from './db.js';
import { fulfillOrder } from './delivery.js';
import {
  checkLowStockAlerts,
  notifyDeliveryFailed,
  notifyOrderCreated,
  notifyOrderDelivered,
  notifyOrderPaid,
  notifyOrderStatusChanged,
  runRenewalReminders,
  sendTestNotification,
} from './notify.js';
import {
  cancelStripePaymentIntent,
  retrieveStripePaymentIntent,
  createStripePaymentIntent,
  getPublicProduct,
  listPublicProducts,
  publicConfig,
  toPublicOrder,
  verifyStripeSignature,
} from './storefront.js';

const PENDING_ORDER_TTL_MS = 15 * 60 * 1000;

function isPendingOrderExpired(order: { status?: string; createdAt?: string }): boolean {
  if (order.status !== 'pending' || !order.createdAt) return false;
  const created = Date.parse(order.createdAt);
  return Number.isFinite(created) && Date.now() - created > PENDING_ORDER_TTL_MS;
}

const imageUrlSchema = z
  .string()
  .trim()
  .max(500, 'Image URL is too long')
  .refine((value) => value === '' || value.startsWith('/') || /^https:\/\/\S+$/i.test(value), {
    message: 'Image URL must start with / or https://',
  });

const productSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120, 'Name can have at most 120 characters'),
  productId: z
    .string()
    .trim()
    .max(80, 'Product ID can have at most 80 characters')
    .regex(/^[A-Za-z0-9._-]*$/, 'Product ID can only contain letters, numbers, dots, dashes and underscores')
    .optional(),
  category: z.enum(CATEGORIES),
  priceCents: z.number().int('Price must be whole cents').min(0, 'Price cannot be negative').max(100_000_000, 'Price is too high'),
  status: z.enum(PRODUCT_STATUSES).optional(),
  fulfillment: z.enum(FULFILLMENTS).optional(),
  saleType: z.enum(SALE_TYPES).optional(),
  durationDays: z
    .number()
    .int('Duration must be a whole number of days')
    .min(1, 'Duration must be at least 1 day')
    .max(3650, 'Duration is too long')
    .nullable()
    .optional(),
  licensePrefix: z
    .string()
    .trim()
    .max(12, 'License prefix can have at most 12 characters')
    .regex(/^[A-Za-z0-9]*$/, 'License prefix can only contain letters and numbers')
    .optional(),
  webhookUrl: z
    .string()
    .trim()
    .max(500, 'Webhook URL is too long')
    .refine((value) => value === '' || /^https?:\/\/[^\s]+$/i.test(value), { message: 'Webhook URL must start with http:// or https://' })
    .optional(),
  webhookSecret: z.string().trim().max(200, 'Webhook secret is too long').optional(),
  description: z.string().max(2000, 'Description can have at most 2000 characters').optional(),
  imageUrl: imageUrlSchema.optional(),
});

const updateProductSchema = productSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, { message: 'Nothing to update' });

const stockItemsSchema = z.object({
  items: z
    .array(z.string().trim().min(1, 'Stock item cannot be empty').max(4000, 'Stock item is too long'))
    .min(1, 'Add at least one stock item')
    .max(1000, 'Too many stock items at once'),
});

const orderItemsSchema = z
  .array(
    z.object({
      productId: z.string().min(1, 'Product is required'),
      quantity: z.number().int('Quantity must be a whole number').min(1, 'Quantity must be at least 1').max(100, 'Quantity is too high'),
    }),
  )
  .min(1, 'Order needs at least one item')
  .max(20, 'Too many order items');

const contactIdSchema = z
  .string()
  .trim()
  .max(64, 'Contact ID is too long')
  .regex(/^[0-9-]*$/, 'Contact ID must be numeric (digits or hyphens)');

const createOrderSchema = z.object({
  customerName: z.string().trim().min(1, 'Customer name is required').max(120, 'Customer name is too long'),
  customerEmail: z.string().trim().email('Enter a valid email').max(200, 'Email is too long'),
  customerDiscordId: contactIdSchema.optional(),
  customerTelegramId: contactIdSchema.optional(),
  country: z.string().trim().max(80, 'Country is too long').optional(),
  paymentMethod: z.string().trim().max(40, 'Payment method is too long').optional(),
  status: z.enum(['paid', 'pending']).optional(),
  createdAt: z.string().optional(),
  items: orderItemsSchema,
});

const publicCheckoutItemSchema = z.object({
  productId: z.string().min(1, 'Product is required'),
  quantity: z
    .number()
    .int('Quantity must be a whole number')
    .min(1, 'Quantity must be at least 1')
    .max(100, 'Quantity is too high'),
});

const publicCheckoutSchema = z
  .object({
    productId: z.string().min(1, 'Product is required').optional(),
    quantity: z
      .number()
      .int('Quantity must be a whole number')
      .min(1, 'Quantity must be at least 1')
      .max(100, 'Quantity is too high')
      .optional(),
    items: z.array(publicCheckoutItemSchema).min(1, 'Add at least one product').max(20, 'Too many products').optional(),
    promoCode: z.string().trim().max(40, 'Promo code is too long').optional(),
    pricing: z.enum(['list', 'storefront']).optional(),
    cardMode: z.enum(['payment_element', 'card_elements']).optional(),
    customerName: z.string().trim().min(1, 'Name is required').max(120, 'Name is too long'),
    customerEmail: z.string().trim().email('Enter a valid email').max(200, 'Email is too long'),
    customerDiscordId: contactIdSchema.optional(),
    customerTelegramId: contactIdSchema.optional(),
    country: z.string().trim().max(80, 'Country is too long').optional(),
    paymentMethod: z.enum(['cards', 'crypto']),
  })
  .refine((data) => (data.items && data.items.length > 0) || Boolean(data.productId), {
    message: 'Product is required',
    path: ['productId'],
  });

const BOOSTSPLUG_PROMO_RATES: Record<string, number> = { BOOSTSPLUG10: 0.1 };
const BOOSTSPLUG_CRYPTO_DISCOUNT = 0.85;
const BOOSTSPLUG_CARD_FEE_CENTS = 40;

const updateOrderSchema = z.object({ status: z.enum(ORDER_STATUSES) });

const orderHookSchema = z.object({
  eventId: z.string().trim().min(1, 'eventId is required').max(120, 'eventId is too long'),
  type: z.literal('order.paid').optional(),
  customerName: z.string().trim().min(1, 'Customer name is required').max(120, 'Customer name is too long'),
  customerEmail: z.string().trim().email('Enter a valid email').max(200, 'Email is too long'),
  customerDiscordId: contactIdSchema.optional(),
  customerTelegramId: contactIdSchema.optional(),
  country: z.string().trim().max(80, 'Country is too long').optional(),
  paymentMethod: z.string().trim().max(40, 'Payment method is too long').optional(),
  createdAt: z.string().optional(),
  items: orderItemsSchema,
});

const extendSubscriptionSchema = z.object({
  days: z.number().int('Days must be a whole number').min(1, 'Days must be at least 1').max(3650, 'Days is too large').optional(),
});

const storeSettingsSchema = z.object({
  name: z.string().trim().min(1, 'Store name is required').max(80, 'Store name is too long'),
  domain: z.string().trim().max(120, 'Domain is too long'),
  supportEmail: z
    .union([z.literal(''), z.string().trim().email('Enter a valid support email').max(200, 'Email is too long')]),
  lowStockThreshold: z
    .number()
    .int('Threshold must be a whole number')
    .min(1, 'Threshold must be at least 1')
    .max(1000, 'Threshold is too high'),
});

const stripeSettingsSchema = z.object({
  enabled: z.boolean(),
  publishableKey: z.string().trim().max(255, 'Publishable key is too long'),
  secretKey: z.string().trim().max(255, 'Secret key is too long'),
  webhookSecret: z.string().trim().max(255, 'Webhook secret is too long'),
});

const cryptoCoinSchema = z.object({
  id: z.enum(CRYPTO_COIN_IDS),
  enabled: z.boolean(),
  xpub: z.string().trim().max(255, 'xpub / address is too long'),
});

const cryptoSettingsSchema = z.object({
  enabled: z.boolean(),
  coins: z.array(cryptoCoinSchema).max(CRYPTO_COIN_IDS.length, 'Too many coins'),
});

const notificationSettingsSchema = z.object({
  discordEnabled: z.boolean(),
  discordBotToken: z.string().trim().max(300, 'Discord bot token is too long'),
  discordChannelId: z.string().trim().max(64, 'Discord channel ID is too long'),
  telegramEnabled: z.boolean(),
  telegramBotToken: z.string().trim().max(300, 'Telegram bot token is too long'),
  telegramChatId: z.string().trim().max(64, 'Telegram chat ID is too long'),
  notifyOrders: z.boolean(),
  notifyLowStock: z.boolean(),
  notifyDeliveries: z.boolean(),
  notifyCustomers: z.boolean(),
  renewalReminders: z.boolean(),
  renewalReminderDays: z
    .number()
    .int('Reminder days must be a whole number')
    .min(1, 'Reminder days must be at least 1')
    .max(60, 'Reminder days is too large'),
});

const testNotificationSchema = z.object({ channel: z.enum(['discord', 'telegram']) });

const paymentMethodSchema = z.object({
  label: z.string().trim().min(1, 'Method name is required').max(40, 'Method name is too long'),
  icon: z.enum(PAYMENT_ICON_IDS),
  enabled: z.boolean().optional(),
  details: z.string().trim().max(500, 'Details can have at most 500 characters').optional(),
});

const paymentMethodPatchSchema = z
  .object({
    label: z.string().trim().min(1, 'Method name is required').max(40, 'Method name is too long').optional(),
    icon: z.enum(PAYMENT_ICON_IDS).optional(),
    enabled: z.boolean().optional(),
    details: z.string().trim().max(500, 'Details can have at most 500 characters').optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'Nothing to update' });

function invalid(res: Response, error: z.ZodError): void {
  res.status(400).json({
    error: 'validation_error',
    message: error.issues[0]?.message ?? 'Invalid request body',
    details: error.issues.map((issue) => ({
      path: issue.path.map(String).join('.') || '(root)',
      message: issue.message,
    })),
  });
}

function invalidField(res: Response, pathName: string, message: string): void {
  res.status(400).json({
    error: 'validation_error',
    message,
    details: [{ path: pathName, message }],
  });
}

function productRuleError(input: ProductInput): { path: string; message: string } | null {
  if (input.saleType === 'subscription' && (!input.durationDays || input.durationDays < 1)) {
    return { path: 'durationDays', message: 'Subscription products need a duration in days.' };
  }
  if (input.fulfillment === 'webhook' && !input.webhookUrl) {
    return { path: 'webhookUrl', message: 'Webhook URL is required for webhook delivery.' };
  }
  if (input.fulfillment === 'license' && !/^[A-Za-z0-9]{1,12}$/.test(input.licensePrefix)) {
    return { path: 'licensePrefix', message: 'License prefix must be 1-12 letters or numbers.' };
  }
  return null;
}

function queryString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function handleDbError(error: unknown, res: Response, next: NextFunction): void {
  if (error instanceof DbError) {
    res.status(error.status).json({ error: error.code, message: error.message });
    return;
  }
  next(error);
}

function verifySignature(secret: string, rawBody: Buffer | undefined, header: string): boolean {
  if (!rawBody || !header) return false;
  const provided = header.trim();
  const expected = `sha256=${createHmac('sha256', secret).update(rawBody).digest('hex')}`;
  const providedBuffer = Buffer.from(provided);
  const expectedBuffer = Buffer.from(expected);
  if (providedBuffer.length !== expectedBuffer.length) return false;
  return timingSafeEqual(providedBuffer, expectedBuffer);
}

export interface CreateAppOptions {
  staticDir?: string;
}

export function createApp(db: AppDb, options: CreateAppOptions = {}): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(
    express.json({
      limit: '256kb',
      verify: (req, _res, buf) => {
        (req as Request & { rawBody?: Buffer }).rawBody = Buffer.from(buf);
      },
    }),
  );

  const adminUser = (process.env.ADMIN_USER ?? '').trim();
  const adminPassword = process.env.ADMIN_PASSWORD ?? '';
  if (adminUser && adminPassword) {
    app.use((req, res, next) => {
      if (!req.path.startsWith('/api/') || /^\/api\/(health|public\/|webhooks\/|cron\/)/.test(req.path)) {
        next();
        return;
      }
      const header = req.header('authorization') ?? '';
      const [scheme, encoded] = header.split(' ');
      if (scheme === 'Basic' && encoded) {
        const decoded = Buffer.from(encoded, 'base64').toString('utf8');
        const separator = decoded.indexOf(':');
        if (
          separator >= 0 &&
          decoded.slice(0, separator) === adminUser &&
          decoded.slice(separator + 1) === adminPassword
        ) {
          next();
          return;
        }
      }
      res.setHeader('WWW-Authenticate', 'Basic realm="Boostsplug Admin"');
      res.status(401).json({ error: 'unauthorized', message: 'Admin authentication required.' });
    });
  }

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/meta', (_req, res) => {
    res.json({
      currency: 'EUR',
      categories: CATEGORIES,
      productStatuses: PRODUCT_STATUSES,
      orderStatuses: ORDER_STATUSES,
      saleTypes: SALE_TYPES,
      fulfillments: FULFILLMENTS,
    });
  });

  app.get('/api/overview', async (_req, res) => {
    res.json(await buildOverview(db));
  });

  /* ------------------------------- products ------------------------------ */

  app.get('/api/products', async (req, res) => {
    const q = queryString(req.query.q).toLowerCase();
    const status = queryString(req.query.status).toLowerCase();
    const category = queryString(req.query.category).toLowerCase();
    let items = await listProducts(db);
    if (q) {
      items = items.filter(
        (product) => product.name.toLowerCase().includes(q) || product.description.toLowerCase().includes(q),
      );
    }
    if (status && status !== 'all') items = items.filter((product) => product.status === status);
    if (category && category !== 'all') items = items.filter((product) => product.category.toLowerCase() === category);
    res.json(items);
  });

  app.get('/api/products/:id', async (req, res) => {
    const product = await getProduct(db, String(req.params.id));
    if (!product) {
      res.status(404).json({ error: 'not_found', message: 'Product not found' });
      return;
    }
    res.json(product);
  });

  app.post('/api/products', async (req, res) => {
    const parsed = productSchema.safeParse(req.body);
    if (!parsed.success) {
      invalid(res, parsed.error);
      return;
    }
    const data = parsed.data;
    const input: ProductInput = {
      name: data.name,
      productId: data.productId ?? '',
      category: data.category,
      priceCents: data.priceCents,
      status: data.status ?? 'active',
      fulfillment: data.fulfillment ?? 'stock',
      saleType: data.saleType ?? 'one_time',
      durationDays: data.durationDays ?? null,
      licensePrefix: (data.licensePrefix || 'CLNZ').toUpperCase(),
      webhookUrl: data.webhookUrl ?? '',
      webhookSecret: data.webhookSecret ?? '',
      description: data.description ?? '',
      imageUrl: data.imageUrl ?? '',
    };
    const ruleError = productRuleError(input);
    if (ruleError) {
      invalidField(res, ruleError.path, ruleError.message);
      return;
    }
    if (input.productId && (await isProductIdTaken(db, input.productId))) {
      invalidField(res, 'productId', 'Product ID is already used by another product.');
      return;
    }
    const product = await createProduct(db, input);
    res.status(201).json(product);
  });

  app.patch('/api/products/:id', async (req, res) => {
    const id = String(req.params.id);
    const existing = await getProduct(db, id);
    if (!existing) {
      res.status(404).json({ error: 'not_found', message: 'Product not found' });
      return;
    }
    const parsed = updateProductSchema.safeParse(req.body);
    if (!parsed.success) {
      invalid(res, parsed.error);
      return;
    }
    const data = parsed.data;
    const merged: ProductInput = {
      name: data.name ?? existing.name,
      productId: data.productId !== undefined ? data.productId : existing.productId,
      category: data.category ?? existing.category,
      priceCents: data.priceCents ?? existing.priceCents,
      status: data.status ?? existing.status,
      fulfillment: data.fulfillment ?? existing.fulfillment,
      saleType: data.saleType ?? existing.saleType,
      durationDays: data.durationDays !== undefined ? data.durationDays : existing.durationDays,
      licensePrefix: (data.licensePrefix !== undefined ? data.licensePrefix || 'CLNZ' : existing.licensePrefix).toUpperCase(),
      webhookUrl: data.webhookUrl ?? existing.webhookUrl,
      webhookSecret: data.webhookSecret ?? existing.webhookSecret,
      description: data.description ?? existing.description,
      imageUrl: data.imageUrl ?? existing.imageUrl,
    };
    const ruleError = productRuleError(merged);
    if (ruleError) {
      invalidField(res, ruleError.path, ruleError.message);
      return;
    }
    if (merged.productId && (await isProductIdTaken(db, merged.productId, id))) {
      invalidField(res, 'productId', 'Product ID is already used by another product.');
      return;
    }
    const product = await updateProduct(db, id, merged);
    res.json(product);
  });

  app.delete('/api/products/:id', async (req, res) => {
    const removed = await deleteProduct(db, String(req.params.id));
    if (!removed) {
      res.status(404).json({ error: 'not_found', message: 'Product not found' });
      return;
    }
    res.status(204).end();
  });

  /* ----------------------------- stock items ----------------------------- */

  app.get('/api/products/:id/stock-items', async (req, res) => {
    const id = String(req.params.id);
    if (!(await getProduct(db, id))) {
      res.status(404).json({ error: 'not_found', message: 'Product not found' });
      return;
    }
    res.json(await listStockItems(db, id));
  });

  app.post('/api/products/:id/stock-items', async (req, res, next) => {
    const id = String(req.params.id);
    const parsed = stockItemsSchema.safeParse(req.body);
    if (!parsed.success) {
      invalid(res, parsed.error);
      return;
    }
    try {
      const items = await addStockItems(db, id, parsed.data.items);
      await checkLowStockAlerts(db);
      res.status(201).json({ added: parsed.data.items.length, items });
    } catch (error) {
      handleDbError(error, res, next);
    }
  });

  app.delete('/api/stock-items/:id', async (req, res) => {
    const outcome = await deleteStockItem(db, String(req.params.id));
    if (outcome === 'not_found') {
      res.status(404).json({ error: 'not_found', message: 'Stock item not found' });
      return;
    }
    if (outcome === 'delivered') {
      res.status(409).json({ error: 'conflict', message: 'Delivered stock items cannot be removed.' });
      return;
    }
    await checkLowStockAlerts(db);
    res.status(204).end();
  });

  /* -------------------------------- orders ------------------------------- */

  app.get('/api/orders', async (req, res) => {
    const status = queryString(req.query.status).toLowerCase();
    const q = queryString(req.query.q).toLowerCase();
    let items = await listOrders(db);
    if (status && status !== 'all') items = items.filter((order) => order.status === status);
    if (q) {
      items = items.filter(
        (order) =>
          order.number.toLowerCase().includes(q) ||
          order.customerName.toLowerCase().includes(q) ||
          order.customerEmail.toLowerCase().includes(q) ||
          order.items.some((item) => item.productName.toLowerCase().includes(q)),
      );
    }
    res.json(items);
  });

  app.get('/api/orders/:id', async (req, res) => {
    const order = await getOrder(db, String(req.params.id));
    if (!order) {
      res.status(404).json({ error: 'not_found', message: 'Order not found' });
      return;
    }
    res.json(order);
  });

  app.post('/api/orders', async (req, res, next) => {
    const parsed = createOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      invalid(res, parsed.error);
      return;
    }
    const data = parsed.data;
    try {
      let order = await createOrder(db, {
        customerName: data.customerName,
        customerEmail: data.customerEmail,
        customerDiscordId: data.customerDiscordId,
        customerTelegramId: data.customerTelegramId,
        country: data.country,
        paymentMethod: data.paymentMethod,
        status: data.status ?? 'paid',
        createdAt: data.createdAt,
        source: 'manual',
        items: data.items,
      });
      if (order.status === 'paid') {
        order = (await fulfillOrder(db, order.id)) ?? order;
        await notifyDeliveryFailed(db, order);
        await checkLowStockAlerts(db);
      }
      await notifyOrderCreated(db, order);
      res.status(201).json(order);
    } catch (error) {
      handleDbError(error, res, next);
    }
  });

  app.patch('/api/orders/:id', async (req, res, next) => {
    const id = String(req.params.id);
    const parsed = updateOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      invalid(res, parsed.error);
      return;
    }
    try {
      const updated = await updateOrderStatus(db, id, parsed.data.status);
      if (!updated) {
        res.status(404).json({ error: 'not_found', message: 'Order not found' });
        return;
      }
      let order = (await getOrder(db, id)) ?? updated.order;
      if (parsed.data.status === 'paid' && updated.previous !== 'paid') {
        order = (await fulfillOrder(db, id)) ?? order;
        await notifyOrderPaid(db, order);
        await notifyDeliveryFailed(db, order);
        await checkLowStockAlerts(db);
      } else if (
        updated.previous === 'paid' &&
        (parsed.data.status === 'refunded' || parsed.data.status === 'cancelled')
      ) {
        await revokeLicensesForOrder(db, id);
        order = (await getOrder(db, id)) ?? order;
        await notifyOrderStatusChanged(db, order, updated.previous);
      } else if (updated.previous !== parsed.data.status) {
        order = (await getOrder(db, id)) ?? order;
        await notifyOrderStatusChanged(db, order, updated.previous);
      }
      res.json(order);
    } catch (error) {
      handleDbError(error, res, next);
    }
  });

  app.post('/api/orders/:id/deliver', async (req, res, next) => {
    const id = String(req.params.id);
    const existing = await getOrder(db, id);
    if (!existing) {
      res.status(404).json({ error: 'not_found', message: 'Order not found' });
      return;
    }
    if (existing.status !== 'paid') {
      res.status(400).json({ error: 'bad_request', message: 'Only paid orders can be delivered.' });
      return;
    }
    try {
      const hadFailed = existing.items.some((item) => item.deliveryStatus === 'failed');
      const order = (await fulfillOrder(db, id)) ?? existing;
      const stillFailed = order.items.some((item) => item.deliveryStatus === 'failed');
      if (stillFailed) await notifyDeliveryFailed(db, order);
      else if (hadFailed) await notifyOrderDelivered(db, order);
      await checkLowStockAlerts(db);
      res.json(order);
    } catch (error) {
      handleDbError(error, res, next);
    }
  });

  /* --------------------------- incoming order hook ------------------------ */

  app.post('/api/hooks/orders', async (req, res, next) => {
    const secret = process.env.ORDER_WEBHOOK_SECRET ?? '';
    if (!secret) {
      res.status(503).json({ error: 'not_configured', message: 'ORDER_WEBHOOK_SECRET is not set on the server.' });
      return;
    }
    const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
    const signature = req.header('x-clenz-signature') ?? '';
    if (!verifySignature(secret, rawBody, signature)) {
      res.status(401).json({ error: 'invalid_signature', message: 'Invalid or missing X-Clenz-Signature header.' });
      return;
    }
    const parsed = orderHookSchema.safeParse(req.body);
    if (!parsed.success) {
      invalid(res, parsed.error);
      return;
    }
    const data = parsed.data;
    if (await hasWebhookEvent(db, data.eventId)) {
      res.json({ ok: true, duplicate: true });
      return;
    }
    try {
      let order = await createOrder(db, {
        customerName: data.customerName,
        customerEmail: data.customerEmail,
        customerDiscordId: data.customerDiscordId,
        customerTelegramId: data.customerTelegramId,
        country: data.country,
        paymentMethod: data.paymentMethod ?? 'webhook',
        status: 'paid',
        createdAt: data.createdAt,
        source: 'webhook',
        items: data.items,
      });
      order = (await fulfillOrder(db, order.id)) ?? order;
      await recordWebhookEvent(db, data.eventId, data.type ?? 'order.paid', order.id);
      await notifyOrderCreated(db, order);
      await notifyDeliveryFailed(db, order);
      await checkLowStockAlerts(db);
      res.status(201).json({ ok: true, order });
    } catch (error) {
      handleDbError(error, res, next);
    }
  });

  /* ------------------------------- licenses ------------------------------ */

  app.get('/api/licenses', async (req, res) => {
    const status = queryString(req.query.status).toLowerCase();
    const q = queryString(req.query.q).toLowerCase();
    let items = await listLicenses(db);
    if (status && status !== 'all') items = items.filter((license) => license.status === status);
    if (q) {
      items = items.filter(
        (license) =>
          license.key.toLowerCase().includes(q) ||
          license.customerEmail.toLowerCase().includes(q) ||
          license.productName.toLowerCase().includes(q) ||
          license.orderNumber.toLowerCase().includes(q),
      );
    }
    res.json(items);
  });

  app.post('/api/licenses/:id/revoke', async (req, res) => {
    const record = await revokeLicense(db, String(req.params.id));
    if (!record) {
      res.status(404).json({ error: 'not_found', message: 'License not found' });
      return;
    }
    res.json(record);
  });

  /* ----------------------------- subscriptions --------------------------- */

  app.get('/api/subscriptions', async (req, res) => {
    const status = queryString(req.query.status).toLowerCase();
    const q = queryString(req.query.q).toLowerCase();
    let items = await listSubscriptions(db);
    if (status && status !== 'all') items = items.filter((subscription) => subscription.status === status);
    if (q) {
      items = items.filter(
        (subscription) =>
          subscription.productName.toLowerCase().includes(q) ||
          subscription.customerEmail.toLowerCase().includes(q) ||
          subscription.customerName.toLowerCase().includes(q) ||
          subscription.orderNumber.toLowerCase().includes(q),
      );
    }
    res.json(items);
  });

  app.post('/api/subscriptions/:id/extend', async (req, res) => {
    const parsed = extendSubscriptionSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      invalid(res, parsed.error);
      return;
    }
    const record = await extendSubscription(db, String(req.params.id), parsed.data.days);
    if (!record) {
      res.status(404).json({ error: 'not_found', message: 'Subscription not found' });
      return;
    }
    res.json(record);
  });

  app.post('/api/subscriptions/:id/cancel', async (req, res) => {
    const record = await cancelSubscription(db, String(req.params.id));
    if (!record) {
      res.status(404).json({ error: 'not_found', message: 'Subscription not found' });
      return;
    }
    res.json(record);
  });

  /* -------------------------------- customers ---------------------------- */

  app.get('/api/customers', async (req, res) => {
    const q = queryString(req.query.q).toLowerCase();
    let items = await listCustomers(db);
    if (q) {
      items = items.filter(
        (customer) =>
          customer.name.toLowerCase().includes(q) ||
          customer.email.toLowerCase().includes(q) ||
          customer.country.toLowerCase().includes(q),
      );
    }
    res.json(items);
  });

  /* ------------------------------- settings ------------------------------ */

  app.get('/api/settings', async (_req, res) => {
    res.json(await getSettings(db));
  });

  app.put('/api/settings/store', async (req, res) => {
    const parsed = storeSettingsSchema.safeParse(req.body);
    if (!parsed.success) {
      invalid(res, parsed.error);
      return;
    }
    const settings = await saveStoreSettings(db, parsed.data);
    await checkLowStockAlerts(db);
    res.json(settings);
  });

  app.put('/api/settings/gateways/stripe', async (req, res) => {
    const parsed = stripeSettingsSchema.safeParse(req.body);
    if (!parsed.success) {
      invalid(res, parsed.error);
      return;
    }
    res.json(await saveStripeSettings(db, parsed.data));
  });

  app.put('/api/settings/gateways/crypto', async (req, res) => {
    const parsed = cryptoSettingsSchema.safeParse(req.body);
    if (!parsed.success) {
      invalid(res, parsed.error);
      return;
    }
    res.json(await saveCryptoSettings(db, parsed.data));
  });

  app.put('/api/settings/notifications', async (req, res) => {
    const parsed = notificationSettingsSchema.safeParse(req.body);
    if (!parsed.success) {
      invalid(res, parsed.error);
      return;
    }
    res.json(await saveNotificationSettings(db, parsed.data));
  });

  app.post('/api/notifications/test', async (req, res) => {
    const parsed = testNotificationSchema.safeParse(req.body);
    if (!parsed.success) {
      invalid(res, parsed.error);
      return;
    }
    const result = await sendTestNotification(db, parsed.data.channel);
    res.json(result);
  });

  app.post('/api/notifications/run-reminders', async (_req, res) => {
    res.json(await runRenewalReminders(db));
  });

  app.get('/api/notifications/log', async (req, res) => {
    const limitText = queryString(req.query.limit);
    const limit = limitText ? Number(limitText) : 25;
    const safeLimit = Number.isFinite(limit) ? Math.min(200, Math.max(1, Math.trunc(limit))) : 25;
    res.json(await listNotificationLog(db, safeLimit));
  });

  app.post('/api/settings/payments', async (req, res) => {
    const parsed = paymentMethodSchema.safeParse(req.body);
    if (!parsed.success) {
      invalid(res, parsed.error);
      return;
    }
    const settings = await createPaymentMethod(db, {
      label: parsed.data.label,
      icon: parsed.data.icon,
      enabled: parsed.data.enabled ?? true,
      details: parsed.data.details ?? '',
    });
    res.status(201).json(settings);
  });

  app.patch('/api/settings/payments/:id', async (req, res) => {
    const parsed = paymentMethodPatchSchema.safeParse(req.body);
    if (!parsed.success) {
      invalid(res, parsed.error);
      return;
    }
    const settings = await updatePaymentMethod(db, String(req.params.id), parsed.data);
    if (!settings) {
      res.status(404).json({ error: 'not_found', message: 'Payment method not found' });
      return;
    }
    res.json(settings);
  });

  app.delete('/api/settings/payments/:id', async (req, res) => {
    const outcome = await deletePaymentMethod(db, String(req.params.id));
    if (outcome === 'not_found') {
      res.status(404).json({ error: 'not_found', message: 'Payment method not found' });
      return;
    }
    if (outcome === 'builtin') {
      res.status(409).json({ error: 'builtin_method', message: 'Built-in payment methods can only be disabled.' });
      return;
    }
    res.json(await getSettings(db));
  });

  /* ------------------------------ public store ---------------------------- */

  app.get('/api/public/geo', (req, res) => {
    const raw = (req.header('x-vercel-ip-country') || '').trim().toUpperCase();
    const timezone = (req.header('x-vercel-ip-timezone') || '').trim();
    let city = '';
    try {
      city = req.header('x-vercel-ip-city') ? decodeURIComponent(req.header('x-vercel-ip-city') as string) : '';
    } catch {
      city = '';
    }
    res.setHeader('Cache-Control', 'private, no-store');
    res.json({ country: /^[A-Z]{2}$/.test(raw) ? raw : '', city, timezone });
  });

  app.get('/api/public/config', async (_req, res) => {
    res.json(await publicConfig(db));
  });

  app.get('/api/public/products', async (_req, res) => {
    res.json(await listPublicProducts(db));
  });

  app.get('/api/public/products/:id', async (req, res) => {
    const product = await getPublicProduct(db, String(req.params.id));
    if (!product) {
      res.status(404).json({ error: 'not_found', message: 'Product not found' });
      return;
    }
    res.json(product);
  });

  async function deletePendingOrder(orderId: string, paymentMethod: string, paymentRef: string): Promise<boolean> {
    if (paymentMethod === 'cards' && paymentRef.startsWith('pi_')) {
      try {
        const settings = await getSettings(db);
        if (settings.gateways.stripe.enabled && settings.gateways.stripe.secretKey.trim()) {
          await cancelStripePaymentIntent(settings, paymentRef);
        }
      } catch {
        /* best effort */
      }
    }
    return deleteOrder(db, orderId);
  }

  async function recoverPaidPendingOrder(order: Order): Promise<Order | null> {
    if (order.status !== 'pending') return order;
    if (order.paymentMethod !== 'cards' || !order.paymentRef.startsWith('pi_')) return null;
    try {
      const settings = await getSettings(db);
      if (!settings.gateways.stripe.enabled || !settings.gateways.stripe.secretKey.trim()) return null;
      const intent = await retrieveStripePaymentIntent(settings, order.paymentRef);
      if (intent.status === 'succeeded' && intent.amount === order.totalCents && intent.currency.toLowerCase() === 'eur') {
        await updateOrderStatus(db, order.id, 'paid');
        const finalOrder = (await fulfillOrder(db, order.id)) ?? (await getOrder(db, order.id)) ?? order;
        await notifyOrderPaid(db, finalOrder);
        await notifyDeliveryFailed(db, finalOrder);
        await checkLowStockAlerts(db);
        return (await getOrder(db, order.id)) ?? finalOrder;
      }
    } catch {
      /* Stripe lookup failed - leave the order for the next attempt */
    }
    return null;
  }

  async function purgeExpiredPendingOrders(): Promise<number> {
    const cutoff = new Date(Date.now() - PENDING_ORDER_TTL_MS).toISOString();
    const rows = await db.db
      .collection('orders')
      .find({ status: 'pending', createdAt: { $lt: cutoff } })
      .limit(200)
      .toArray();
    let removed = 0;
    for (const row of rows) {
      const id = String(row._id);
      const method = String(row.paymentMethod ?? '');
      const ref = String(row.paymentRef ?? '');
      if (method === 'cards' && ref.startsWith('pi_')) {
        const recovered = await recoverPaidPendingOrder({ ...row, id } as unknown as Order);
        if (recovered) continue;
      }
      if (await deletePendingOrder(id, method, ref)) removed += 1;
    }
    return removed;
  }

  app.get('/api/cron/reminders', async (req, res, next) => {
    try {
      const secret = (process.env.CRON_SECRET ?? '').trim();
      if (secret) {
        const header = req.header('authorization') ?? '';
        const querySecret = typeof req.query.secret === 'string' ? req.query.secret : '';
        if (header !== `Bearer ${secret}` && querySecret !== secret) {
          res.status(401).json({ error: 'unauthorized', message: 'Invalid cron secret.' });
          return;
        }
      } else if (!process.env.VERCEL) {
        res.status(503).json({ error: 'cron_not_configured', message: 'Set CRON_SECRET to run reminders over HTTP.' });
        return;
      }
      const purgedOrders = await purgeExpiredPendingOrders();
      const result = await runRenewalReminders(db);
      res.json({ ok: true, ...result, purgedOrders });
    } catch (error) {
      handleDbError(error, res, next);
    }
  });

  app.post('/api/public/checkout', async (req, res, next) => {
    const parsed = publicCheckoutSchema.safeParse(req.body);
    if (!parsed.success) {
      invalid(res, parsed.error);
      return;
    }
    const data = parsed.data;
    await purgeExpiredPendingOrders().catch(() => 0);
    const requested =
      data.items && data.items.length > 0
        ? data.items
        : [{ productId: data.productId as string, quantity: data.quantity ?? 1 }];
    const merged = new Map<string, number>();
    for (const row of requested) merged.set(row.productId, (merged.get(row.productId) ?? 0) + row.quantity);
    const items = [...merged.entries()].map(([productId, quantity]) => ({ productId, quantity }));
    const resolved: { product: Product; quantity: number }[] = [];
    for (const row of items) {
      const product = await getProduct(db, row.productId);
      if (!product || product.status !== 'active') {
        res.status(404).json({ error: 'not_found', message: 'This product is not available.' });
        return;
      }
      if (product.fulfillment === 'stock' && (product.stock ?? 0) < row.quantity) {
        res.status(400).json({ error: 'out_of_stock', message: `Only ${product.stock ?? 0} left in stock.` });
        return;
      }
      resolved.push({ product, quantity: row.quantity });
    }
    const settings = await getSettings(db);
    if (data.paymentMethod === 'cards') {
      if (
        !settings.gateways.stripe.enabled ||
        !settings.gateways.stripe.secretKey.trim() ||
        !settings.gateways.stripe.publishableKey.trim()
      ) {
        res.status(400).json({ error: 'payment_unavailable', message: 'Card payments are not configured yet.' });
        return;
      }
    } else {
      const configuredCoins = settings.gateways.crypto.coins.filter((coin) => coin.enabled && coin.xpub.trim());
      if (!settings.gateways.crypto.enabled || configuredCoins.length === 0) {
        res.status(400).json({ error: 'payment_unavailable', message: 'Crypto payments are not configured yet.' });
        return;
      }
    }
    const subtotal = resolved.reduce((sum, entry) => sum + entry.product.priceCents * entry.quantity, 0);
    let totalCents = subtotal;
    if (data.pricing === 'storefront') {
      const promoRate = BOOSTSPLUG_PROMO_RATES[(data.promoCode ?? '').trim().toUpperCase()] ?? 0;
      const promoDiscount = Math.round(subtotal * promoRate);
      const cryptoDiscount = data.paymentMethod === 'crypto' ? Math.round(subtotal * BOOSTSPLUG_CRYPTO_DISCOUNT) : 0;
      const fee = data.paymentMethod === 'cards' && subtotal > 0 ? BOOSTSPLUG_CARD_FEE_CENTS : 0;
      totalCents = Math.max(0, subtotal - promoDiscount - cryptoDiscount + fee);
    }
    try {
      let order = await createOrder(db, {
        customerName: data.customerName,
        customerEmail: data.customerEmail,
        customerDiscordId: data.customerDiscordId,
        customerTelegramId: data.customerTelegramId,
        country: data.country,
        paymentMethod: data.paymentMethod,
        status: 'pending',
        source: 'storefront',
        items,
        pricing: { totalCents },
      });
      if (data.paymentMethod === 'cards') {
        try {
          const session = await createStripePaymentIntent(settings, order, {
            cardOnly: data.cardMode === 'card_elements',
          });
          order = (await setOrderPayment(db, order.id, '', session.id, session.clientSecret)) ?? order;
        } catch (error) {
          await deleteOrder(db, order.id);
          res.status(502).json({
            error: 'stripe_error',
            message: error instanceof Error ? error.message : 'Stripe checkout failed.',
          });
          return;
        }
      }
      await notifyOrderCreated(db, order);
      res.status(201).json({ order: await toPublicOrder(db, order) });
    } catch (error) {
      handleDbError(error, res, next);
    }
  });

  app.post('/api/public/orders/:code/cancel', async (req, res, next) => {
    try {
      const order = await getOrderByPublicCode(db, String(req.params.code));
      if (!order) {
        res.status(404).json({ error: 'not_found', message: 'Order not found' });
        return;
      }
      if (order.status !== 'pending') {
        res.status(409).json({ error: 'not_pending', message: 'Only pending orders can be cancelled.' });
        return;
      }
      const recovered = await recoverPaidPendingOrder(order);
      if (recovered) {
        res.status(409).json({ error: 'already_paid', message: 'Order was already paid and delivered.' });
        return;
      }
      await deletePendingOrder(order.id, order.paymentMethod, order.paymentRef);
      res.json({ ok: true, removed: true });
    } catch (error) {
      handleDbError(error, res, next);
    }
  });

  app.post('/api/public/orders/:code/sync', async (req, res, next) => {
    const order = await getOrderByPublicCode(db, String(req.params.code));
    if (!order) {
      res.status(404).json({ error: 'not_found', message: 'Order not found' });
      return;
    }
    if (isPendingOrderExpired(order)) {
      const recovered = await recoverPaidPendingOrder(order);
      if (recovered) {
        res.json(await toPublicOrder(db, recovered));
        return;
      }
      await deletePendingOrder(order.id, order.paymentMethod, order.paymentRef);
      res.status(410).json({ error: 'order_expired', message: 'This order expired and was removed. Please start a new order.' });
      return;
    }
    try {
      if (order.status === 'pending' && order.paymentMethod === 'cards' && order.paymentRef.startsWith('pi_')) {
        const settings = await getSettings(db);
        const secret = settings.gateways.stripe.secretKey.trim();
        if (settings.gateways.stripe.enabled && secret) {
          let intent;
          try {
            intent = await retrieveStripePaymentIntent(settings, order.paymentRef);
          } catch (error) {
            res.status(502).json({
              error: 'stripe_error',
              message: error instanceof Error ? error.message : 'Stripe lookup failed.',
            });
            return;
          }
          if (intent.status === 'succeeded' && intent.amount === order.totalCents && intent.currency.toLowerCase() === 'eur') {
            await updateOrderStatus(db, order.id, 'paid');
            const finalOrder = (await fulfillOrder(db, order.id)) ?? (await getOrder(db, order.id)) ?? order;
            await notifyOrderPaid(db, finalOrder);
            await notifyDeliveryFailed(db, finalOrder);
            await checkLowStockAlerts(db);
            res.json(await toPublicOrder(db, (await getOrder(db, order.id)) ?? finalOrder));
            return;
          }
        }
      }
      res.json(await toPublicOrder(db, order));
    } catch (error) {
      handleDbError(error, res, next);
    }
  });

  app.get('/api/public/orders/:code', async (req, res) => {
    const order = await getOrderByPublicCode(db, String(req.params.code));
    if (!order) {
      res.status(404).json({ error: 'not_found', message: 'Order not found' });
      return;
    }
    if (isPendingOrderExpired(order)) {
      const recovered = await recoverPaidPendingOrder(order);
      if (recovered) {
        res.json(await toPublicOrder(db, recovered));
        return;
      }
      await deletePendingOrder(order.id, order.paymentMethod, order.paymentRef);
      res.status(410).json({ error: 'order_expired', message: 'This order expired and was removed. Please start a new order.' });
      return;
    }
    res.json(await toPublicOrder(db, order));
  });

  /* ------------------------------ stripe webhook --------------------------- */

  app.post('/api/webhooks/stripe', async (req, res, next) => {
    const settings = await getSettings(db);
    const secret = settings.gateways.stripe.webhookSecret.trim();
    if (!secret) {
      res.status(503).json({ error: 'not_configured', message: 'Stripe webhook signing secret is not configured.' });
      return;
    }
    const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
    if (!verifyStripeSignature(secret, rawBody, req.header('stripe-signature'))) {
      res.status(400).json({ error: 'invalid_signature', message: 'Invalid Stripe signature.' });
      return;
    }
    const event = (req.body ?? {}) as {
      id?: string;
      type?: string;
      data?: { object?: { id?: string; client_reference_id?: string; metadata?: { order_code?: string } } };
    };
    const eventId = typeof event.id === 'string' && event.id ? `stripe:${event.id}` : '';
    const type = typeof event.type === 'string' ? event.type : '';
    if (eventId && (await hasWebhookEvent(db, eventId))) {
      res.json({ received: true, duplicate: true });
      return;
    }
    try {
      if (
        type === 'payment_intent.succeeded' ||
        type === 'checkout.session.completed' ||
        type === 'checkout.session.async_payment_succeeded'
      ) {
        const object = event.data?.object ?? {};
        const code =
          type === 'payment_intent.succeeded'
            ? String(object.metadata?.order_code || '')
            : String(object.metadata?.order_code || object.client_reference_id || '');
        const order = code ? await getOrderByPublicCode(db, code) : null;
        if (order && order.status !== 'paid') {
          await updateOrderStatus(db, order.id, 'paid');
          const finalOrder = (await fulfillOrder(db, order.id)) ?? (await getOrder(db, order.id)) ?? order;
          if (eventId) await recordWebhookEvent(db, eventId, type, order.id);
          await notifyOrderPaid(db, finalOrder);
          await notifyDeliveryFailed(db, finalOrder);
          await checkLowStockAlerts(db);
        } else if (eventId) {
          await recordWebhookEvent(db, eventId, type || 'unknown', order?.id ?? null);
        }
      } else if (eventId) {
        await recordWebhookEvent(db, eventId, type || 'unknown', null);
      }
      res.json({ received: true });
    } catch (error) {
      handleDbError(error, res, next);
    }
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'not_found', message: 'Not found' });
  });

  if (options.staticDir && existsSync(path.join(options.staticDir, 'index.html'))) {
    const indexFile = path.join(options.staticDir, 'index.html');
    app.use(express.static(options.staticDir));
    app.use((req, res, next) => {
      if (req.method === 'GET' && !req.path.startsWith('/api')) {
        res.sendFile(indexFile);
        return;
      }
      next();
    });
  }

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (error instanceof SyntaxError && 'status' in error && (error as { status?: number }).status === 400) {
      res.status(400).json({ error: 'bad_json', message: 'Request body is not valid JSON' });
      return;
    }
    if (error instanceof DbError) {
      res.status(error.status).json({ error: error.code, message: error.message });
      return;
    }
    console.error('[clenz-admin] unhandled', error);
    res.status(500).json({ error: 'internal_error', message: 'Internal server error' });
  });

  return app;
}

const moduleDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(moduleDir, '..');

export async function startServer(options: { port?: number; seed?: boolean; uri?: string; dbName?: string } = {}) {
  const port = options.port ?? Number(process.env.PORT ?? 8787);
  const host = process.env.HOST ?? '127.0.0.1';
  const seed = options.seed ?? process.env.SEED_DEMO === '1';
  const db = await openDb({ uri: options.uri, dbName: options.dbName, seed });
  const app = createApp(db, { staticDir: path.join(projectRoot, 'dist') });
  const server = app.listen(port, host, () => {
    console.log(`Clenz Admin running at http://localhost:${port}${seed ? ' (demo seed enabled)' : ''}`);
  });

  const reminderTask = async () => {
    try {
      await runRenewalReminders(db);
    } catch (error) {
      console.error('[clenz-admin] renewal reminder job failed', error);
    }
  };
  const kickoffTimer = setTimeout(() => {
    void reminderTask();
  }, 2500);
  kickoffTimer.unref?.();
  const reminderTimer = setInterval(() => {
    void reminderTask();
  }, 10 * 60_000);
  reminderTimer.unref?.();

  const close = () => {
    clearTimeout(kickoffTimer);
    clearInterval(reminderTimer);
    server.close(() => {
      void db.close().finally(() => process.exit(0));
    });
  };
  process.once('SIGINT', close);
  process.once('SIGTERM', close);
  return { server, db };
}

const isMain = Boolean(process.argv[1]) && path.resolve(process.argv[1] as string) === fileURLToPath(import.meta.url);
if (isMain) {
  startServer().catch((error) => {
    console.error('[clenz-admin] failed to start', error);
    process.exit(1);
  });
}
