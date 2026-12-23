import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import {
  allocateStockForDelivery,
  commitSubscription,
  createLicenseKeys,
  getOrder,
  getProduct,
  planSubscription,
  updateOrderItemDelivery,
  upsertDeliveryRecord,
  type AppDb,
  type Order,
  type OrderItem,
  type Product,
} from './db.js';

const DAY_MS = 864e5;
const KEY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const WEBHOOK_ATTEMPTS = 3;
const WEBHOOK_TIMEOUT_MS = 6000;

export function generateLicenseKey(prefix: string): string {
  const raw = randomBytes(16);
  const chars: string[] = [];
  for (let i = 0; i < 16; i++) chars.push(KEY_ALPHABET[raw[i]! % KEY_ALPHABET.length]!);
  const groups = [chars.slice(0, 4), chars.slice(4, 8), chars.slice(8, 12), chars.slice(12, 16)].map((group) => group.join(''));
  const cleanPrefix = (prefix || 'CLNZ').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12) || 'CLNZ';
  return `${cleanPrefix}-${groups.join('-')}`;
}

export function signWebhookBody(secret: string, body: string): string {
  return `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`;
}

interface WebhookResult {
  ok: boolean;
  content: string;
  attempts: number;
  error: string;
}

export function buildWebhookPayload(order: Order, item: OrderItem, product: Product, deliveryId: string): Record<string, unknown> {
  return {
    event: 'order.paid',
    deliveryId,
    order: {
      id: order.id,
      number: order.number,
      customerName: order.customerName,
      customerEmail: order.customerEmail,
      country: order.country,
      paymentMethod: order.paymentMethod,
      totalCents: order.totalCents,
      createdAt: order.createdAt,
    },
    item: {
      id: item.id,
      productId: product.id,
      productName: product.name,
      quantity: item.quantity,
      unitPriceCents: item.unitPriceCents,
    },
    product: {
      id: product.id,
      name: product.name,
      category: product.category,
      saleType: product.saleType,
      durationDays: product.durationDays,
    },
  };
}

async function callWebhook(product: Product, order: Order, item: OrderItem, deliveryId: string): Promise<WebhookResult> {
  const url = product.webhookUrl.trim();
  if (!url) return { ok: false, content: '', attempts: 0, error: 'Webhook URL is not configured for this product.' };
  const body = JSON.stringify(buildWebhookPayload(order, item, product, deliveryId));
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'User-Agent': 'ClenzStore-Delivery/1.0',
    'X-Clenz-Event': 'order.paid',
    'Idempotency-Key': `order:${order.id}:item:${item.id}`,
  };
  if (product.webhookSecret) headers['X-Clenz-Signature'] = signWebhookBody(product.webhookSecret, body);

  let attempts = 0;
  let lastError = '';
  for (let attempt = 1; attempt <= WEBHOOK_ATTEMPTS; attempt++) {
    attempts = attempt;
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers,
        body,
        signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
      });
      const text = (await response.text()).slice(0, 4000).trim();
      if (response.ok) {
        let content = text;
        try {
          const parsed = JSON.parse(text) as Record<string, unknown>;
          if (parsed && typeof parsed === 'object') {
            const candidate = parsed.content ?? parsed.message ?? parsed.token ?? parsed.key ?? parsed.url;
            if (typeof candidate === 'string' && candidate.trim()) content = candidate.trim();
          }
        } catch {
          // plain text response — keep raw body
        }
        return { ok: true, content: content || `Delivered via webhook (HTTP ${response.status}).`, attempts, error: '' };
      }
      lastError = `Webhook responded HTTP ${response.status}${text ? `: ${text.slice(0, 180)}` : ''}`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : 'Webhook request failed.';
    }
    if (attempt < WEBHOOK_ATTEMPTS) await new Promise((resolve) => setTimeout(resolve, attempt * 250));
  }
  return { ok: false, content: '', attempts, error: lastError || 'Webhook request failed.' };
}

/**
 * Fulfils every not-yet-delivered item of a paid order.
 * Safe to call repeatedly: items already delivered are skipped.
 */
export async function fulfillOrder(app: AppDb, orderId: string): Promise<Order | null> {
  const order = await getOrder(app, orderId);
  if (!order) return null;
  if (order.status !== 'paid') return order;

  for (const item of order.items) {
    if (item.deliveryStatus === 'delivered') continue;
    const product = item.productId ? await getProduct(app, item.productId) : null;
    if (!product) {
      const at = new Date().toISOString();
      await updateOrderItemDelivery(app, item.id, {
        deliveryStatus: 'failed',
        deliveredContent: '',
        deliveryError: 'Product no longer exists.',
        deliveredAt: null,
      });
      await upsertDeliveryRecord(app, {
        orderId: order.id,
        orderItemId: item.id,
        productId: null,
        productName: item.productName,
        fulfillment: 'unknown',
        status: 'failed',
        attempts: 0,
        result: '',
        error: 'Product no longer exists.',
        at,
      });
      continue;
    }

    if (product.fulfillment === 'stock') {
      const deliveredAt = new Date().toISOString();
      const allocation = await allocateStockForDelivery(app, product.id, item.quantity, order.id, item.id, deliveredAt);
      if (!allocation.ok) {
        const error = `Not enough stock: need ${item.quantity}, ${allocation.available} available.`;
        await updateOrderItemDelivery(app, item.id, {
          deliveryStatus: 'failed',
          deliveredContent: '',
          deliveryError: error,
          deliveredAt: null,
        });
        await upsertDeliveryRecord(app, {
          orderId: order.id,
          orderItemId: item.id,
          productId: product.id,
          productName: product.name,
          fulfillment: 'stock',
          status: 'failed',
          attempts: 0,
          result: '',
          error,
          at: deliveredAt,
        });
        continue;
      }
      const content = allocation.items.map((row) => row.content).join('\n');
      await updateOrderItemDelivery(app, item.id, {
        deliveryStatus: 'delivered',
        deliveredContent: content,
        deliveryError: '',
        deliveredAt,
      });
      await upsertDeliveryRecord(app, {
        orderId: order.id,
        orderItemId: item.id,
        productId: product.id,
        productName: product.name,
        fulfillment: 'stock',
        status: 'delivered',
        attempts: 1,
        result: content,
        error: '',
        at: deliveredAt,
      });
      if (product.saleType === 'subscription') {
        const plan = await planSubscription(app, product, order.customerEmail);
        await commitSubscription(app, order, product, plan);
      }
      continue;
    }

    if (product.fulfillment === 'license') {
      const deliveredAt = new Date().toISOString();
      const plan = product.saleType === 'subscription' ? await planSubscription(app, product, order.customerEmail) : null;
      const expiresAt = plan
        ? plan.expiresAt
        : product.durationDays
          ? new Date(Date.now() + product.durationDays * DAY_MS).toISOString()
          : null;
      const keys = await createLicenseKeys(app, product, order, item.id, item.quantity, deliveredAt, expiresAt);
      const content = keys.join('\n');
      await updateOrderItemDelivery(app, item.id, {
        deliveryStatus: 'delivered',
        deliveredContent: content,
        deliveryError: '',
        deliveredAt,
      });
      await upsertDeliveryRecord(app, {
        orderId: order.id,
        orderItemId: item.id,
        productId: product.id,
        productName: product.name,
        fulfillment: 'license',
        status: 'delivered',
        attempts: 1,
        result: content,
        error: '',
        at: deliveredAt,
      });
      if (plan) await commitSubscription(app, order, product, plan);
      continue;
    }

    // Dynamic delivery through our own webhook endpoint.
    const deliveryId = randomUUID();
    const result = await callWebhook(product, order, item, deliveryId);
    const at = new Date().toISOString();
    if (result.ok) {
      await updateOrderItemDelivery(app, item.id, {
        deliveryStatus: 'delivered',
        deliveredContent: result.content,
        deliveryError: '',
        deliveredAt: at,
      });
      await upsertDeliveryRecord(app, {
        orderId: order.id,
        orderItemId: item.id,
        productId: product.id,
        productName: product.name,
        fulfillment: 'webhook',
        status: 'delivered',
        attempts: result.attempts,
        result: result.content,
        error: '',
        at,
      });
      if (product.saleType === 'subscription') {
        const plan = await planSubscription(app, product, order.customerEmail);
        await commitSubscription(app, order, product, plan);
      }
    } else {
      await updateOrderItemDelivery(app, item.id, {
        deliveryStatus: 'failed',
        deliveredContent: '',
        deliveryError: result.error,
        deliveredAt: null,
      });
      await upsertDeliveryRecord(app, {
        orderId: order.id,
        orderItemId: item.id,
        productId: product.id,
        productName: product.name,
        fulfillment: 'webhook',
        status: 'failed',
        attempts: result.attempts,
        result: '',
        error: result.error,
        at,
      });
    }
  }

  return getOrder(app, orderId);
}
