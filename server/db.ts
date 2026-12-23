import { randomBytes, randomUUID } from 'node:crypto';
import { MongoClient, type Collection, type Db } from 'mongodb';

export const CATEGORIES = ['Claims', 'Plans', 'Boosts', 'Accounts', 'Licenses', 'Sources'] as const;
export const PRODUCT_STATUSES = ['active', 'on_hold', 'draft'] as const;
export const ORDER_STATUSES = ['paid', 'pending', 'refunded', 'cancelled'] as const;
export const SALE_TYPES = ['one_time', 'subscription'] as const;
export const FULFILLMENTS = ['stock', 'license', 'webhook'] as const;
export const DELIVERY_STATUSES = ['pending', 'delivered', 'failed'] as const;
export const PAYMENT_ICON_IDS = [
  'visa',
  'paypal',
  'btc',
  'eth',
  'usdt',
  'stripe',
  'revolut',
  'applepay',
  'googlepay',
  'bank',
  'manual',
  'webhook',
] as const;

export type Category = (typeof CATEGORIES)[number];
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type SaleType = (typeof SALE_TYPES)[number];
export type Fulfillment = (typeof FULFILLMENTS)[number];
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];
export type PaymentIconId = (typeof PAYMENT_ICON_IDS)[number];
export type LicenseStatus = 'active' | 'expired' | 'revoked';
export type SubscriptionStatus = 'active' | 'expired' | 'cancelled';

export interface StoreSettings {
  name: string;
  domain: string;
  supportEmail: string;
  lowStockThreshold: number;
}

export interface PaymentMethodConfig {
  id: string;
  label: string;
  icon: string;
  enabled: boolean;
  details: string;
  builtin: boolean;
}

export interface Settings {
  store: StoreSettings;
  payments: PaymentMethodConfig[];
  gateways: GatewaysSettings;
  notifications: NotificationSettings;
}

export interface PaymentMethodInput {
  label: string;
  icon: string;
  enabled: boolean;
  details: string;
}

export type PaymentMethodPatch = Partial<PaymentMethodInput>;

export const CRYPTO_COIN_IDS = ['btc', 'eth', 'usdt', 'sol', 'ltc'] as const;
export type CryptoCoinId = (typeof CRYPTO_COIN_IDS)[number];

export interface StripeGatewaySettings {
  enabled: boolean;
  publishableKey: string;
  secretKey: string;
  webhookSecret: string;
}

export interface CryptoCoinConfig {
  id: CryptoCoinId;
  symbol: string;
  label: string;
  network: string;
  enabled: boolean;
  xpub: string;
}

export interface CryptoGatewaySettings {
  enabled: boolean;
  coins: CryptoCoinConfig[];
}

export interface GatewaysSettings {
  stripe: StripeGatewaySettings;
  crypto: CryptoGatewaySettings;
}

export interface NotificationSettings {
  discordEnabled: boolean;
  discordBotToken: string;
  discordChannelId: string;
  telegramEnabled: boolean;
  telegramBotToken: string;
  telegramChatId: string;
  notifyOrders: boolean;
  notifyLowStock: boolean;
  notifyDeliveries: boolean;
  notifyCustomers: boolean;
  renewalReminders: boolean;
  renewalReminderDays: number;
}

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  discordEnabled: false,
  discordBotToken: '',
  discordChannelId: '',
  telegramEnabled: false,
  telegramBotToken: '',
  telegramChatId: '',
  notifyOrders: true,
  notifyLowStock: true,
  notifyDeliveries: true,
  notifyCustomers: true,
  renewalReminders: true,
  renewalReminderDays: 3,
};

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  name: 'Clenz Store',
  domain: 'clenz.cc',
  supportEmail: '',
  lowStockThreshold: 8,
};

export const DEFAULT_PAYMENT_METHODS: PaymentMethodConfig[] = [
  { id: 'cards', label: 'Cards', icon: 'stripe', enabled: true, details: '', builtin: true },
  { id: 'crypto', label: 'Crypto', icon: 'btc', enabled: true, details: '', builtin: true },
];

export const DEFAULT_STRIPE_SETTINGS: StripeGatewaySettings = {
  enabled: true,
  publishableKey: '',
  secretKey: '',
  webhookSecret: '',
};

export const DEFAULT_CRYPTO_COINS: CryptoCoinConfig[] = [
  { id: 'btc', symbol: 'BTC', label: 'Bitcoin', network: 'Bitcoin', enabled: true, xpub: '' },
  { id: 'eth', symbol: 'ETH', label: 'Ethereum', network: 'Ethereum', enabled: true, xpub: '' },
  { id: 'usdt', symbol: 'USDT', label: 'Tether', network: 'Ethereum (ERC-20)', enabled: true, xpub: '' },
  { id: 'sol', symbol: 'SOL', label: 'Solana', network: 'Solana', enabled: false, xpub: '' },
  { id: 'ltc', symbol: 'LTC', label: 'Litecoin', network: 'Litecoin', enabled: false, xpub: '' },
];

export class DbError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 400, code = 'bad_request') {
    super(message);
    this.name = 'DbError';
    this.status = status;
    this.code = code;
  }
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  /** External product identifier for the storefront / frontend mapping (optional). */
  productId: string;
  category: string;
  priceCents: number;
  /** For stock fulfillment: available items in the pool. Otherwise null (not applicable). */
  stock: number | null;
  status: ProductStatus;
  fulfillment: Fulfillment;
  saleType: SaleType;
  durationDays: number | null;
  licensePrefix: string;
  webhookUrl: string;
  webhookSecret: string;
  description: string;
  imageUrl: string;
  createdAt: string;
  updatedAt: string;
  unitsSold: number;
  ordersCount: number;
  revenueCents: number;
}

export interface ProductInput {
  name: string;
  productId: string;
  category: string;
  priceCents: number;
  status: ProductStatus;
  fulfillment: Fulfillment;
  saleType: SaleType;
  durationDays: number | null;
  licensePrefix: string;
  webhookUrl: string;
  webhookSecret: string;
  description: string;
  imageUrl: string;
}

export interface StockItem {
  id: string;
  productId: string;
  content: string;
  status: 'available' | 'delivered';
  orderId: string | null;
  orderItemId: number | null;
  deliveredAt: string | null;
  createdAt: string;
}

export interface OrderItem {
  id: number;
  productId: string | null;
  productName: string;
  imageUrl: string;
  quantity: number;
  unitPriceCents: number;
  deliveryStatus: DeliveryStatus;
  deliveredContent: string;
  deliveryError: string;
  deliveredAt: string | null;
}

export interface Order {
  id: string;
  number: string;
  publicCode: string;
  paymentUrl: string;
  paymentRef: string;
  paymentClientSecret: string;
  customerName: string;
  customerEmail: string;
  customerDiscordId: string;
  customerTelegramId: string;
  country: string;
  status: OrderStatus;
  paymentMethod: string;
  subtotalCents: number;
  totalCents: number;
  source: string;
  createdAt: string;
  items: OrderItem[];
}

export interface CustomerSummary {
  name: string;
  email: string;
  country: string;
  orders: number;
  paidOrders: number;
  totalSpentCents: number;
  lastOrderAt: string;
  firstOrderAt: string;
}

export interface LicenseRecord {
  id: string;
  key: string;
  productId: string | null;
  productName: string;
  orderId: string | null;
  orderNumber: string;
  customerEmail: string;
  status: LicenseStatus;
  issuedAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
}

export interface SubscriptionRecord {
  id: string;
  productId: string | null;
  productName: string;
  customerEmail: string;
  customerName: string;
  orderId: string | null;
  orderNumber: string;
  status: SubscriptionStatus;
  startedAt: string;
  expiresAt: string | null;
  updatedAt: string;
}

export interface Overview {
  generatedAt: string;
  currency: 'EUR';
  allTime: { revenueCents: number; paidOrders: number; aovCents: number };
  month: { revenueCents: number; paidOrders: number; previousRevenueCents: number; progress: number | null };
  last30: { revenueCents: number; paidOrders: number; previousRevenueCents: number; progress: number | null };
  pending: { orders: number; revenueCents: number };
  refunded: { orders: number; amountCents: number };
  products: { total: number; active: number; onHold: number; draft: number; lowStock: number };
  topProducts: { id: string | null; name: string; category: string | null; units: number; revenueCents: number }[];
  recentOrders: Order[];
  lowStock: { id: string; name: string; stock: number; status: ProductStatus; category: string }[];
  series: Record<'7d' | '30d' | '90d', { date: string; revenueCents: number; orders: number }[]>;
}

/* ------------------------------ Mongo documents ------------------------- */

interface ProductDoc {
  _id: string;
  name: string;
  slug: string;
  productId: string;
  category: string;
  priceCents: number;
  status: string;
  fulfillment: string;
  saleType: string;
  durationDays: number | null;
  licensePrefix: string;
  webhookUrl: string;
  webhookSecret: string;
  description: string;
  imageUrl: string;
  createdAt: string;
  updatedAt: string;
}

interface StockDoc {
  _id: string;
  productId: string;
  content: string;
  status: 'available' | 'delivered';
  orderId: string | null;
  orderItemId: number | null;
  deliveredAt: string | null;
  createdAt: string;
  seq?: number;
}

interface OrderDoc {
  _id: string;
  number: string;
  numberSeq: number;
  publicCode: string;
  paymentUrl: string;
  paymentRef: string;
  paymentClientSecret: string;
  customerName: string;
  customerEmail: string;
  customerDiscordId: string;
  customerTelegramId: string;
  country: string;
  status: string;
  paymentMethod: string;
  subtotalCents: number;
  totalCents: number;
  source: string;
  createdAt: string;
}

interface OrderItemDoc {
  _id: number;
  orderId: string;
  productId: string | null;
  productName: string;
  imageUrl: string;
  quantity: number;
  unitPriceCents: number;
  deliveryStatus: string;
  deliveredContent: string;
  deliveryError: string;
  deliveredAt: string | null;
}

interface LicenseDoc {
  _id: string;
  key: string;
  productId: string | null;
  productName: string;
  orderId: string | null;
  orderItemId: number | null;
  customerEmail: string;
  status: string;
  issuedAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
}

interface SubscriptionDoc {
  _id: string;
  productId: string | null;
  productName: string;
  customerEmail: string;
  customerName: string;
  orderId: string | null;
  status: string;
  startedAt: string;
  expiresAt: string | null;
  updatedAt: string;
}

interface DeliveryDoc {
  _id: string;
  orderId: string;
  orderItemId: number;
  productId: string | null;
  productName: string;
  fulfillment: string;
  status: string;
  attempts: number;
  result: string;
  error: string;
  createdAt: string;
  updatedAt: string;
}

interface WebhookEventDoc {
  _id: string;
  type: string;
  orderId: string | null;
  receivedAt: string;
}

interface SettingDoc {
  _id: string;
  value: unknown;
}

interface AlertStateDoc {
  _id: string;
  value: string;
  updatedAt: string;
}

interface NotificationLogDoc {
  _id: string;
  channel: string;
  audience: string;
  event: string;
  ok: boolean;
  error: string;
  message: string;
  createdAt: string;
}

interface CounterDoc {
  _id: string;
  seq: number;
}

/* --------------------------------- handle ------------------------------- */

export interface AppDb {
  client: MongoClient;
  db: Db;
  close(): Promise<void>;
  dropDatabase(): Promise<void>;
}

export interface OpenDbOptions {
  uri?: string;
  dbName?: string;
  seed?: boolean;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const KEY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function codeGroup(): string {
  const bytes = randomBytes(5);
  let out = '';
  for (let i = 0; i < 5; i++) out += CODE_ALPHABET[bytes[i]! % CODE_ALPHABET.length];
  return out;
}

function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function ensureIndexes(db: Db): Promise<void> {
  await Promise.all([
    db.collection('products').createIndex({ slug: 1 }, { unique: true }),
    db.collection('products').createIndex({ productId: 1 }),
    db.collection('stock_items').createIndex({ productId: 1, status: 1 }),
    db.collection('orders').createIndex({ number: 1 }, { unique: true }),
    db.collection('orders').createIndex({ publicCode: 1 }, { unique: true }),
    db.collection('orders').createIndex({ createdAt: -1 }),
    db.collection('orders').createIndex({ status: 1 }),
    db.collection('order_items').createIndex({ orderId: 1 }),
    db.collection('order_items').createIndex({ productId: 1 }),
    db.collection('licenses').createIndex({ key: 1 }, { unique: true }),
    db.collection('licenses').createIndex({ productId: 1 }),
    db.collection('licenses').createIndex({ customerEmail: 1 }),
    db.collection('subscriptions').createIndex({ customerEmail: 1, productId: 1 }),
    db.collection('deliveries').createIndex({ orderId: 1 }),
    db.collection('deliveries').createIndex({ orderItemId: 1 }, { unique: true }),
    db.collection('notification_log').createIndex({ createdAt: -1 }),
  ]);
}

export async function openDb(options: OpenDbOptions = {}): Promise<AppDb> {
  const uri = (options.uri ?? process.env.MONGODB_URI ?? '').trim();
  if (!uri) {
    throw new DbError(
      'MONGODB_URI is not configured. Set the MongoDB Atlas connection string in the server environment.',
      500,
      'db_not_configured',
    );
  }
  const dbName = (options.dbName ?? process.env.MONGODB_DB ?? 'clenz_admin').trim() || 'clenz_admin';
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 });
  await client.connect();
  const db = client.db(dbName);
  const app: AppDb = {
    client,
    db,
    close: async () => {
      await client.close();
    },
    dropDatabase: async () => {
      await db.dropDatabase();
    },
  };
  await ensureIndexes(db);
  await migrateLegacyPaymentMethods(app);
  if (options.seed === true) {
    const count = await db.collection('products').estimatedDocumentCount();
    if (count === 0) await seedDatabase(app);
  }
  return app;
}

export async function resetDatabase(app: AppDb, seed = false): Promise<void> {
  const collections = await app.db.listCollections({}, { nameOnly: true }).toArray();
  for (const info of collections) {
    await app.db.collection(info.name).drop().catch(() => undefined);
  }
  await ensureIndexes(app.db);
  if (seed) await seedDatabase(app);
}

/* ------------------------------ seed helpers ---------------------------- */

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SEED_PRODUCTS = [
  { name: 'Random Claim', category: 'Claims', price: 100, stock: 60, status: 'active', fulfillment: 'stock', saleType: 'one_time', durationDays: null, prefix: 'CLNZ', image: 'nitro-claims.webp', description: 'Random Nitro gift claim, delivered through the sniper queue.' },
  { name: 'Nitro Claim', category: 'Claims', price: 300, stock: 40, status: 'active', fulfillment: 'stock', saleType: 'one_time', durationDays: null, prefix: 'CLNZ', image: 'nitro-claims.webp', description: 'Nitro claim with priority queue delivery.' },
  { name: 'Lifetime Priority', category: 'Plans', price: 1500, stock: 0, status: 'active', fulfillment: 'webhook', saleType: 'one_time', durationDays: null, prefix: 'CLNZ', image: 'priority-plan.webp', description: 'Lifetime priority access to the sniper queue.' },
  { name: 'Lifetime Nitro', category: 'Plans', price: 2000, stock: 0, status: 'active', fulfillment: 'webhook', saleType: 'one_time', durationDays: null, prefix: 'CLNZ', image: 'lifetime-plan.webp', description: 'Lifetime Nitro plan with priority delivery.' },
  { name: '6 Server Boosts (1 Month)', category: 'Boosts', price: 750, stock: 48, status: 'active', fulfillment: 'stock', saleType: 'subscription', durationDays: 30, prefix: 'CLNZ', image: '1-month-server-boost.webp', description: '6 server boosts for 1 month. Buyer supplies the Discord invite.' },
  { name: '14 Server Boosts (1 Month)', category: 'Boosts', price: 1500, stock: 16, status: 'active', fulfillment: 'stock', saleType: 'subscription', durationDays: 30, prefix: 'CLNZ', image: '1-month-server-boost.webp', description: '14 server boosts for 1 month. Buyer supplies the Discord invite.' },
  { name: '20 Server Boosts (1 Month)', category: 'Boosts', price: 1900, stock: 9, status: 'active', fulfillment: 'stock', saleType: 'subscription', durationDays: 30, prefix: 'CLNZ', image: '1-month-server-boost.webp', description: '20 server boosts for 1 month. Buyer supplies the Discord invite.' },
  { name: '6 Server Boosts (3 Months)', category: 'Boosts', price: 1250, stock: 22, status: 'active', fulfillment: 'stock', saleType: 'subscription', durationDays: 30, prefix: 'CLNZ', image: '3-month-server-boost.webp', description: '6 server boosts for 3 months. Buyer supplies the Discord invite.' },
  { name: '14 Server Boosts (3 Months)', category: 'Boosts', price: 2500, stock: 6, status: 'active', fulfillment: 'stock', saleType: 'subscription', durationDays: 30, prefix: 'CLNZ', image: '3-month-server-boost.webp', description: '14 server boosts for 3 months. Buyer supplies the Discord invite.' },
  { name: '20 Server Boosts (3 Months)', category: 'Boosts', price: 3500, stock: 0, status: 'on_hold', fulfillment: 'stock', saleType: 'subscription', durationDays: 30, prefix: 'CLNZ', image: '3-month-server-boost.webp', description: '20 server boosts for 3 months. Restocking soon.' },
  { name: 'Aged Discord Accounts', category: 'Accounts', price: 115, stock: 37, status: 'active', fulfillment: 'stock', saleType: 'one_time', durationDays: null, prefix: 'CLNZ', image: 'accounts.webp', description: 'Aged Discord accounts with selectable account year.' },
  { name: 'Nitro Token (1 Month)', category: 'Accounts', price: 250, stock: 14, status: 'active', fulfillment: 'stock', saleType: 'one_time', durationDays: 30, prefix: 'CLNZ', image: 'accounts.webp', description: 'Fresh Discord token with 1 month of Nitro.' },
  { name: 'Filled Tokens', category: 'Accounts', price: 100, stock: 3, status: 'active', fulfillment: 'stock', saleType: 'one_time', durationDays: null, prefix: 'CLNZ', image: 'accounts.webp', description: 'Filled Discord tokens, ready for immediate use.' },
  { name: 'Boost Panel Core (Monthly)', category: 'Licenses', price: 999, stock: 0, status: 'active', fulfillment: 'license', saleType: 'subscription', durationDays: 30, prefix: 'BOOST', image: 'software.webp', description: 'Monthly Boost Panel Core license with stock and autobuy tools.' },
  { name: 'Token Checker (Monthly)', category: 'Licenses', price: 450, stock: 0, status: 'active', fulfillment: 'license', saleType: 'subscription', durationDays: 30, prefix: 'TCKR', image: 'token-checker.webp', description: 'Monthly Token Checker license for bulk token validation.' },
  { name: 'Invite Checker (Monthly)', category: 'Licenses', price: 500, stock: 0, status: 'active', fulfillment: 'license', saleType: 'subscription', durationDays: 30, prefix: 'INVT', image: 'invite-checker.webp', description: 'Monthly Invite Checker license for fast membership checks.' },
  { name: 'Self Bot Source', category: 'Sources', price: 450, stock: 12, status: 'active', fulfillment: 'stock', saleType: 'one_time', durationDays: null, prefix: 'CLNZ', image: 'self-bot.webp', description: 'Self Bot source code, delivered automatically.' },
  { name: 'Vouch Bot Source', category: 'Sources', price: 300, stock: 8, status: 'draft', fulfillment: 'stock', saleType: 'one_time', durationDays: null, prefix: 'CLNZ', image: 'vouch-bot.webp', description: 'Vouch Bot source code. Draft — not published yet.' },
] as const;

const SEED_CUSTOMERS = [
  { name: 'Jakub Novák', email: 'jakub.novak@example.com', country: 'Czechia' },
  { name: 'Tereza Dvořáková', email: 'tereza.dvorakova@example.com', country: 'Czechia' },
  { name: 'Lukáš Svoboda', email: 'lukas.svoboda@example.com', country: 'Czechia' },
  { name: 'Mia Kowalska', email: 'mia.kowalska@example.com', country: 'Poland' },
  { name: 'Finn Weber', email: 'finn.weber@example.com', country: 'Germany' },
  { name: 'Oliver Smith', email: 'oliver.smith@example.com', country: 'United Kingdom' },
  { name: 'Emma Johnson', email: 'emma.johnson@example.com', country: 'United States' },
  { name: 'Lucas Martin', email: 'lucas.martin@example.com', country: 'France' },
  { name: 'Sofia Rossi', email: 'sofia.rossi@example.com', country: 'Italy' },
  { name: 'Noah de Vries', email: 'noah.devries@example.com', country: 'Netherlands' },
  { name: 'Adam Horváth', email: 'adam.horvath@example.com', country: 'Slovakia' },
  { name: 'Emily Clarke', email: 'emily.clarke@example.com', country: 'Canada' },
  { name: 'Kacper Zieliński', email: 'kacper.zielinski@example.com', country: 'Poland' },
  { name: 'Lena Müller', email: 'lena.mueller@example.com', country: 'Germany' },
  { name: 'Daniel Procházka', email: 'daniel.prochazka@example.com', country: 'Czechia' },
  { name: 'Chloe Bennett', email: 'chloe.bennett@example.com', country: 'Australia' },
] as const;

async function seedDatabase(app: AppDb): Promise<void> {
  const now = Date.now();
  const productsCol = app.db.collection<ProductDoc>('products');
  const stockCol = app.db.collection<StockDoc>('stock_items');
  const ordersCol = app.db.collection<OrderDoc>('orders');
  const itemsCol = app.db.collection<OrderItemDoc>('order_items');

  const products: { id: string; name: string; price: number }[] = [];
  const productDocs: ProductDoc[] = [];
  const stockDocs: StockDoc[] = [];
  SEED_PRODUCTS.forEach((p, index) => {
    const id = randomUUID();
    const slug = slugify(p.name);
    const createdAt = new Date(now - index * 60_000).toISOString();
    const updatedAt = new Date(now - index * 3 * 3600_000).toISOString();
    products.push({ id, name: p.name, price: p.price });
    productDocs.push({
      _id: id,
      name: p.name,
      slug,
      productId: slug,
      category: p.category,
      priceCents: p.price,
      status: p.status,
      fulfillment: p.fulfillment,
      saleType: p.saleType,
      durationDays: p.durationDays,
      licensePrefix: p.prefix,
      webhookUrl: '',
      webhookSecret: '',
      description: p.description,
      imageUrl: `/img/products/${p.image}`,
      createdAt,
      updatedAt,
    });
    for (let i = 0; i < p.stock; i++) {
      stockDocs.push({
        _id: randomUUID(),
        productId: id,
        content: `${p.name} — demo stock item #${i + 1}`,
        status: 'available',
        orderId: null,
        orderItemId: null,
        deliveredAt: null,
        createdAt,
      });
    }
  });
  await productsCol.insertMany(productDocs);
  if (stockDocs.length > 0) await stockCol.insertMany(stockDocs);

  const rnd = mulberry32(20261221);
  const times: number[] = [];
  for (let i = 0; i < 4; i++) times.push(now - Math.floor((0.3 + rnd() * 7) * 3600_000));
  for (let i = 0; i < 42; i++) times.push(now - Math.floor((1 + Math.pow(rnd(), 1.15) * 44) * 864e5) - Math.floor(rnd() * 12 * 3600_000));
  times.sort((a, b) => a - b);

  const weights = [6, 3, 2, 2, 3, 2, 2, 2, 1, 1, 3, 3, 2, 2, 2, 2, 1, 1];
  const pool: number[] = [];
  weights.forEach((weight, index) => {
    for (let i = 0; i < weight; i++) pool.push(index);
  });
  const methods = ['card', 'card', 'card', 'card', 'card', 'paypal', 'crypto'];

  const orderDocs: OrderDoc[] = [];
  const itemDocs: OrderItemDoc[] = [];
  let itemSeq = 0;
  times.forEach((time, index) => {
    const n = times.length;
    const status: OrderStatus =
      index === n - 2 || index === n - 6
        ? 'pending'
        : index === 7 || index === 27 || index === 34
          ? 'refunded'
          : index === 13 || index === 41
            ? 'cancelled'
            : 'paid';
    const customer = SEED_CUSTOMERS[Math.floor(rnd() * SEED_CUSTOMERS.length)]!;
    const itemCount = rnd() < 0.62 ? 1 : rnd() < 0.82 ? 2 : 3;
    const picked = new Set<number>();
    while (picked.size < itemCount) picked.add(pool[Math.floor(rnd() * pool.length)]!);
    const items = [...picked].map((productIndex) => {
      const product = products[productIndex]!;
      let quantity = 1;
      if (product.price <= 500) quantity = 1 + Math.floor(rnd() * 3);
      else if (rnd() < 0.16) quantity = 2;
      return { product, quantity, productIndex };
    });
    const subtotal = items.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
    const orderId = randomUUID();
    const createdAt = new Date(time).toISOString();
    const numberSeq = 1001 + index;
    orderDocs.push({
      _id: orderId,
      number: `CLZ-${numberSeq}`,
      numberSeq,
      publicCode: `PLUG-${codeGroup()}-${codeGroup()}`,
      paymentUrl: '',
      paymentRef: '',
      paymentClientSecret: '',
      customerName: customer.name,
      customerEmail: customer.email,
      customerDiscordId: '',
      customerTelegramId: '',
      country: customer.country,
      status,
      paymentMethod: methods[Math.floor(rnd() * methods.length)]!,
      subtotalCents: subtotal,
      totalCents: subtotal,
      source: 'demo',
      createdAt,
    });
    for (const item of items) {
      const delivered = status === 'paid';
      const productDoc = productDocs[item.productIndex]!;
      itemSeq += 1;
      itemDocs.push({
        _id: itemSeq,
        orderId,
        productId: item.product.id,
        productName: item.product.name,
        imageUrl: productDoc.imageUrl,
        quantity: item.quantity,
        unitPriceCents: item.product.price,
        deliveryStatus: delivered ? 'delivered' : 'pending',
        deliveredContent: delivered ? 'Demo seed delivery' : '',
        deliveryError: '',
        deliveredAt: delivered ? createdAt : null,
      });
    }
  });
  await ordersCol.insertMany(orderDocs);
  if (itemDocs.length > 0) await itemItemsInsert(app, itemDocs, itemSeq);
}

async function itemItemsInsert(app: AppDb, itemDocs: OrderItemDoc[], lastId: number): Promise<void> {
  await app.db.collection<OrderItemDoc>('order_items').insertMany(itemDocs);
  await app.db.collection<CounterDoc>('counters').updateOne({ _id: 'order_items' }, { $max: { seq: lastId } }, { upsert: true });
}

async function uniquePublicCode(app: AppDb): Promise<string> {
  const col = app.db.collection<OrderDoc>('orders');
  for (let attempt = 0; attempt < 25; attempt++) {
    const code = `PLUG-${codeGroup()}-${codeGroup()}`;
    const exists = await col.findOne({ publicCode: code }, { projection: { _id: 1 } });
    if (!exists) return code;
  }
  throw new Error('Could not generate a unique public order code');
}

/* ------------------------------- products ------------------------------- */

interface ProductStats {
  stock: number | null;
  unitsSold: number;
  ordersCount: number;
  revenueCents: number;
}

async function paidProductStats(app: AppDb, productId: string): Promise<{ unitsSold: number; ordersCount: number; revenueCents: number }> {
  const items = await app.db.collection<OrderItemDoc>('order_items').find({ productId }).toArray();
  if (items.length === 0) return { unitsSold: 0, ordersCount: 0, revenueCents: 0 };
  const orderIds = [...new Set(items.map((item) => item.orderId))];
  const paidOrders = await app.db
    .collection<OrderDoc>('orders')
    .find({ _id: { $in: orderIds }, status: 'paid' }, { projection: { _id: 1 } })
    .toArray();
  const paidSet = new Set(paidOrders.map((order) => order._id));
  let unitsSold = 0;
  let revenueCents = 0;
  const paidOrderIds = new Set<string>();
  for (const item of items) {
    if (!paidSet.has(item.orderId)) continue;
    unitsSold += item.quantity;
    revenueCents += item.quantity * item.unitPriceCents;
    paidOrderIds.add(item.orderId);
  }
  return { unitsSold, ordersCount: paidOrderIds.size, revenueCents };
}

function mapProduct(doc: ProductDoc, stats: ProductStats): Product {
  return {
    id: doc._id,
    name: doc.name,
    slug: doc.slug,
    productId: doc.productId ?? '',
    category: doc.category,
    priceCents: doc.priceCents,
    stock: doc.fulfillment === 'stock' ? stats.stock : null,
    status: doc.status as ProductStatus,
    fulfillment: doc.fulfillment as Fulfillment,
    saleType: doc.saleType as SaleType,
    durationDays: doc.durationDays ?? null,
    licensePrefix: doc.licensePrefix,
    webhookUrl: doc.webhookUrl,
    webhookSecret: doc.webhookSecret,
    description: doc.description,
    imageUrl: doc.imageUrl,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    unitsSold: stats.unitsSold,
    ordersCount: stats.ordersCount,
    revenueCents: stats.revenueCents,
  };
}

async function toProduct(app: AppDb, doc: ProductDoc): Promise<Product> {
  const stock =
    doc.fulfillment === 'stock'
      ? await app.db.collection<StockDoc>('stock_items').countDocuments({ productId: doc._id, status: 'available' })
      : null;
  const stats = await paidProductStats(app, doc._id);
  return mapProduct(doc, { stock, ...stats });
}

export async function listProducts(app: AppDb): Promise<Product[]> {
  const docs = await app.db.collection<ProductDoc>('products').find().sort({ createdAt: -1 }).toArray();
  return Promise.all(docs.map((doc) => toProduct(app, doc)));
}

export async function getProduct(app: AppDb, id: string): Promise<Product | null> {
  const doc = await app.db.collection<ProductDoc>('products').findOne({ _id: id });
  return doc ? toProduct(app, doc) : null;
}

async function uniqueSlug(app: AppDb, name: string, excludeId?: string): Promise<string> {
  const col = app.db.collection<ProductDoc>('products');
  const base = slugify(name) || 'product';
  let candidate = base;
  for (let attempt = 0; attempt < 6; attempt++) {
    const row = await col.findOne({ slug: candidate }, { projection: { _id: 1 } });
    if (!row || row._id === excludeId) return candidate;
    candidate = `${base.slice(0, 72)}-${randomUUID().slice(0, 4)}`;
  }
  return `${base.slice(0, 70)}-${randomUUID().slice(0, 6)}`;
}

export async function isProductIdTaken(app: AppDb, productId: string, excludeId?: string): Promise<boolean> {
  if (!productId) return false;
  const row = await app.db.collection<ProductDoc>('products').findOne({ productId }, { projection: { _id: 1 } });
  return Boolean(row && row._id !== excludeId);
}

export async function createProduct(app: AppDb, input: ProductInput): Promise<Product> {
  const id = randomUUID();
  const now = new Date().toISOString();
  const slug = await uniqueSlug(app, input.name);
  const doc: ProductDoc = {
    _id: id,
    name: input.name,
    slug,
    productId: input.productId,
    category: input.category,
    priceCents: input.priceCents,
    status: input.status,
    fulfillment: input.fulfillment,
    saleType: input.saleType,
    durationDays: input.durationDays,
    licensePrefix: input.licensePrefix,
    webhookUrl: input.webhookUrl,
    webhookSecret: input.webhookSecret,
    description: input.description,
    imageUrl: input.imageUrl,
    createdAt: now,
    updatedAt: now,
  };
  await app.db.collection<ProductDoc>('products').insertOne(doc);
  const created = await getProduct(app, id);
  if (!created) throw new Error('Product insert failed');
  return created;
}

export async function updateProduct(app: AppDb, id: string, input: ProductInput): Promise<Product | null> {
  const existing = await app.db.collection<ProductDoc>('products').findOne({ _id: id }, { projection: { _id: 1 } });
  if (!existing) return null;
  const now = new Date().toISOString();
  const slug = await uniqueSlug(app, input.name, id);
  await app.db.collection<ProductDoc>('products').updateOne(
    { _id: id },
    {
      $set: {
        name: input.name,
        slug,
        productId: input.productId,
        category: input.category,
        priceCents: input.priceCents,
        status: input.status,
        fulfillment: input.fulfillment,
        saleType: input.saleType,
        durationDays: input.durationDays,
        licensePrefix: input.licensePrefix,
        webhookUrl: input.webhookUrl,
        webhookSecret: input.webhookSecret,
        description: input.description,
        imageUrl: input.imageUrl,
        updatedAt: now,
      },
    },
  );
  return getProduct(app, id);
}

export async function deleteProduct(app: AppDb, id: string): Promise<boolean> {
  const result = await app.db.collection<ProductDoc>('products').deleteOne({ _id: id });
  if (result.deletedCount === 0) return false;
  await Promise.all([
    app.db.collection<StockDoc>('stock_items').deleteMany({ productId: id }),
    app.db.collection<OrderItemDoc>('order_items').updateMany({ productId: id }, { $set: { productId: null } }),
    app.db.collection<LicenseDoc>('licenses').updateMany({ productId: id }, { $set: { productId: null } }),
    app.db.collection<SubscriptionDoc>('subscriptions').updateMany({ productId: id }, { $set: { productId: null } }),
  ]);
  return true;
}

/* ------------------------------ stock items ----------------------------- */

function mapStockItem(doc: StockDoc): StockItem {
  return {
    id: doc._id,
    productId: doc.productId,
    content: doc.content,
    status: doc.status,
    orderId: doc.orderId ?? null,
    orderItemId: doc.orderItemId ?? null,
    deliveredAt: doc.deliveredAt ?? null,
    createdAt: doc.createdAt,
  };
}

export async function listStockItems(app: AppDb, productId: string): Promise<StockItem[]> {
  const docs = await app.db
    .collection<StockDoc>('stock_items')
    .find({ productId })
    .sort({ createdAt: 1, seq: 1, _id: 1 })
    .toArray();
  docs.sort((a, b) => (a.status === 'available' ? 0 : 1) - (b.status === 'available' ? 0 : 1));
  return docs.map(mapStockItem);
}

export async function addStockItems(app: AppDb, productId: string, contents: string[]): Promise<StockItem[]> {
  const product = await getProduct(app, productId);
  if (!product) throw new DbError('Product not found', 404, 'not_found');
  if (product.fulfillment !== 'stock') {
    throw new DbError('This product does not use stock pool delivery.', 400, 'bad_request');
  }
  const now = new Date().toISOString();
  const counter = app.db.collection('counters');
  await counter.updateOne({ _id: 'stock_items' } as Record<string, unknown>, { $inc: { seq: contents.length } }, { upsert: true });
  const counterDoc = (await counter.findOne({ _id: 'stock_items' } as Record<string, unknown>)) as { seq?: number } | null;
  const firstSeq = (counterDoc?.seq ?? contents.length) - contents.length + 1;
  const docs: StockDoc[] = contents.map((content, index) => ({
    _id: randomUUID(),
    productId,
    content,
    status: 'available',
    orderId: null,
    orderItemId: null,
    deliveredAt: null,
    createdAt: now,
    seq: firstSeq + index,
  }));
  if (docs.length > 0) await app.db.collection<StockDoc>('stock_items').insertMany(docs);
  return listStockItems(app, productId);
}

export async function deleteStockItem(app: AppDb, itemId: string): Promise<'deleted' | 'not_found' | 'delivered'> {
  const col = app.db.collection<StockDoc>('stock_items');
  const row = await col.findOne({ _id: itemId }, { projection: { _id: 1, status: 1 } });
  if (!row) return 'not_found';
  if (row.status !== 'available') return 'delivered';
  await col.deleteOne({ _id: itemId });
  return 'deleted';
}

/* -------------------------------- orders -------------------------------- */

function mapOrderItem(doc: OrderItemDoc): OrderItem {
  return {
    id: doc._id,
    productId: doc.productId ?? null,
    productName: doc.productName,
    imageUrl: doc.imageUrl ?? '',
    quantity: doc.quantity,
    unitPriceCents: doc.unitPriceCents,
    deliveryStatus: doc.deliveryStatus as DeliveryStatus,
    deliveredContent: doc.deliveredContent,
    deliveryError: doc.deliveryError,
    deliveredAt: doc.deliveredAt ?? null,
  };
}

function mapOrder(doc: OrderDoc, items: OrderItemDoc[]): Order {
  return {
    id: doc._id,
    number: doc.number,
    publicCode: doc.publicCode ?? '',
    paymentUrl: doc.paymentUrl ?? '',
    paymentRef: doc.paymentRef ?? '',
    paymentClientSecret: doc.paymentClientSecret ?? '',
    customerName: doc.customerName,
    customerEmail: doc.customerEmail,
    customerDiscordId: doc.customerDiscordId ?? '',
    customerTelegramId: doc.customerTelegramId ?? '',
    country: doc.country,
    status: doc.status as OrderStatus,
    paymentMethod: doc.paymentMethod,
    subtotalCents: doc.subtotalCents,
    totalCents: doc.totalCents,
    source: doc.source,
    createdAt: doc.createdAt,
    items: items.map(mapOrderItem),
  };
}

export async function listOrders(app: AppDb): Promise<Order[]> {
  const orders = await app.db.collection<OrderDoc>('orders').find().sort({ createdAt: -1, number: -1 }).toArray();
  const items = await app.db.collection<OrderItemDoc>('order_items').find().sort({ _id: 1 }).toArray();
  const byOrder = new Map<string, OrderItemDoc[]>();
  for (const item of items) {
    const list = byOrder.get(item.orderId) ?? [];
    list.push(item);
    byOrder.set(item.orderId, list);
  }
  return orders.map((order) => mapOrder(order, byOrder.get(order._id) ?? []));
}

export async function getOrder(app: AppDb, id: string): Promise<Order | null> {
  const doc = await app.db.collection<OrderDoc>('orders').findOne({ _id: id });
  if (!doc) return null;
  const items = await app.db.collection<OrderItemDoc>('order_items').find({ orderId: id }).sort({ _id: 1 }).toArray();
  return mapOrder(doc, items);
}

export async function getOrderByPublicCode(app: AppDb, code: string): Promise<Order | null> {
  const normalized = code.trim().toUpperCase();
  if (!normalized) return null;
  const doc = await app.db
    .collection<OrderDoc>('orders')
    .findOne({ publicCode: { $regex: `^${escapeRegex(normalized)}$`, $options: 'i' } });
  if (!doc) return null;
  const items = await app.db.collection<OrderItemDoc>('order_items').find({ orderId: doc._id }).sort({ _id: 1 }).toArray();
  return mapOrder(doc, items);
}

export async function setOrderPayment(
  app: AppDb,
  id: string,
  paymentUrl: string,
  paymentRef: string,
  paymentClientSecret = '',
): Promise<Order | null> {
  const result = await app.db
    .collection<OrderDoc>('orders')
    .updateOne({ _id: id }, { $set: { paymentUrl, paymentRef, paymentClientSecret } });
  if (result.matchedCount === 0) return null;
  return getOrder(app, id);
}

export async function deleteOrder(app: AppDb, id: string): Promise<boolean> {
  const result = await app.db.collection<OrderDoc>('orders').deleteOne({ _id: id });
  if (result.deletedCount === 0) return false;
  await app.db.collection<OrderItemDoc>('order_items').deleteMany({ orderId: id });
  return true;
}

export interface CreateOrderItemInput {
  productId: string;
  quantity: number;
}

export interface CreateOrderInput {
  customerName: string;
  customerEmail: string;
  customerDiscordId?: string;
  customerTelegramId?: string;
  country?: string;
  paymentMethod?: string;
  status?: 'paid' | 'pending';
  source?: string;
  createdAt?: string;
  items: CreateOrderItemInput[];
  pricing?: { totalCents?: number };
}

async function nextCounter(app: AppDb, name: string): Promise<number> {
  const col = app.db.collection<CounterDoc>('counters');
  await col.updateOne({ _id: name }, { $inc: { seq: 1 } }, { upsert: true });
  const doc = await col.findOne({ _id: name });
  return doc?.seq ?? 1;
}

async function nextOrderNumber(app: AppDb): Promise<{ number: string; numberSeq: number }> {
  const last = await app.db
    .collection<OrderDoc>('orders')
    .find({ numberSeq: { $exists: true } }, { projection: { numberSeq: 1 } })
    .sort({ numberSeq: -1 })
    .limit(1)
    .toArray();
  const seq = (last[0]?.numberSeq ?? 1000) + 1;
  return { number: `CLZ-${seq}`, numberSeq: seq };
}

export async function createOrder(app: AppDb, input: CreateOrderInput): Promise<Order> {
  if (input.items.length === 0) throw new DbError('Order needs at least one item.', 400, 'bad_request');
  const resolved: { product: Product; quantity: number }[] = [];
  for (const item of input.items) {
    const product = await getProduct(app, item.productId);
    if (!product) throw new DbError(`Product not found: ${item.productId}`, 400, 'invalid_product');
    if (product.status === 'draft') throw new DbError(`Product is a draft and can't be ordered: ${product.name}`, 400, 'invalid_product');
    resolved.push({ product, quantity: item.quantity });
  }
  const subtotal = resolved.reduce((sum, item) => sum + item.product.priceCents * item.quantity, 0);
  const totalCents =
    typeof input.pricing?.totalCents === 'number' ? Math.max(0, Math.round(input.pricing.totalCents)) : subtotal;
  const id = randomUUID();
  const { number, numberSeq } = await nextOrderNumber(app);
  const status = input.status ?? 'paid';
  const source = input.source ?? 'manual';
  const createdAt = input.createdAt ? new Date(input.createdAt).toISOString() : new Date().toISOString();
  const publicCode = await uniquePublicCode(app);
  const orderDoc: OrderDoc = {
    _id: id,
    number,
    numberSeq,
    publicCode,
    paymentUrl: '',
    paymentRef: '',
    paymentClientSecret: '',
    customerName: input.customerName.trim(),
    customerEmail: input.customerEmail.trim().toLowerCase(),
    customerDiscordId: (input.customerDiscordId ?? '').trim(),
    customerTelegramId: (input.customerTelegramId ?? '').trim(),
    country: (input.country ?? '').trim(),
    status,
    paymentMethod: (input.paymentMethod ?? 'manual').trim() || 'manual',
    subtotalCents: subtotal,
    totalCents,
    source,
    createdAt,
  };
  const itemDocs: OrderItemDoc[] = [];
  for (const item of resolved) {
    itemDocs.push({
      _id: await nextCounter(app, 'order_items'),
      orderId: id,
      productId: item.product.id,
      productName: item.product.name,
      imageUrl: item.product.imageUrl,
      quantity: item.quantity,
      unitPriceCents: item.product.priceCents,
      deliveryStatus: 'pending',
      deliveredContent: '',
      deliveryError: '',
      deliveredAt: null,
    });
  }
  await app.db.collection<OrderDoc>('orders').insertOne(orderDoc);
  try {
    await app.db.collection<OrderItemDoc>('order_items').insertMany(itemDocs);
  } catch (error) {
    await app.db.collection<OrderDoc>('orders').deleteOne({ _id: id });
    throw error;
  }
  const created = await getOrder(app, id);
  if (!created) throw new Error('Order insert failed');
  return created;
}

export async function updateOrderStatus(
  app: AppDb,
  id: string,
  status: OrderStatus,
): Promise<{ previous: OrderStatus; order: Order } | null> {
  const existing = await getOrder(app, id);
  if (!existing) return null;
  const previous = existing.status;
  await app.db.collection<OrderDoc>('orders').updateOne({ _id: id }, { $set: { status } });
  const order = await getOrder(app, id);
  if (!order) return null;
  return { previous, order };
}

export async function updateOrderItemDelivery(
  app: AppDb,
  itemId: number,
  patch: Partial<Pick<OrderItemDoc, 'deliveryStatus' | 'deliveredContent' | 'deliveryError' | 'deliveredAt'>>,
): Promise<void> {
  await app.db.collection<OrderItemDoc>('order_items').updateOne({ _id: itemId }, { $set: patch });
}

export type StockAllocation =
  | { ok: true; items: { id: string; content: string }[] }
  | { ok: false; available: number };

export async function allocateStockForDelivery(
  app: AppDb,
  productId: string,
  quantity: number,
  orderId: string,
  orderItemId: number,
  deliveredAt: string,
): Promise<StockAllocation> {
  const col = app.db.collection<StockDoc>('stock_items');
  const available = await col
    .find({ productId, status: 'available' })
    .sort({ createdAt: 1, seq: 1, _id: 1 })
    .limit(quantity)
    .toArray();
  if (available.length < quantity) return { ok: false, available: available.length };
  const ids = available.map((item) => item._id);
  await col.updateMany(
    { _id: { $in: ids }, status: 'available' },
    { $set: { status: 'delivered', orderId, orderItemId, deliveredAt } },
  );
  return { ok: true, items: available.map((item) => ({ id: item._id, content: item.content })) };
}

export async function upsertDeliveryRecord(
  app: AppDb,
  record: {
    orderId: string;
    orderItemId: number;
    productId: string | null;
    productName: string;
    fulfillment: string;
    status: 'delivered' | 'failed';
    attempts: number;
    result: string;
    error: string;
    at: string;
  },
): Promise<void> {
  const col = app.db.collection<DeliveryDoc>('deliveries');
  const existing = await col.findOne({ orderItemId: record.orderItemId }, { projection: { _id: 1 } });
  if (existing) {
    await col.updateOne(
      { _id: existing._id },
      {
        $set: { status: record.status, result: record.result, error: record.error, updatedAt: record.at },
        $inc: { attempts: record.attempts },
      },
    );
    return;
  }
  await col.insertOne({
    _id: randomUUID(),
    orderId: record.orderId,
    orderItemId: record.orderItemId,
    productId: record.productId,
    productName: record.productName,
    fulfillment: record.fulfillment,
    status: record.status,
    attempts: record.attempts,
    result: record.result,
    error: record.error,
    createdAt: record.at,
    updatedAt: record.at,
  });
}

/* ------------------------------- licenses ------------------------------- */

function mapLicense(doc: LicenseDoc, orderNumber: string): LicenseRecord {
  const now = Date.now();
  let status: LicenseStatus = 'active';
  if (doc.status === 'revoked' || doc.revokedAt) status = 'revoked';
  else if (doc.expiresAt && new Date(doc.expiresAt).getTime() <= now) status = 'expired';
  return {
    id: doc._id,
    key: doc.key,
    productId: doc.productId ?? null,
    productName: doc.productName,
    orderId: doc.orderId ?? null,
    orderNumber,
    customerEmail: doc.customerEmail,
    status,
    issuedAt: doc.issuedAt,
    expiresAt: doc.expiresAt ?? null,
    revokedAt: doc.revokedAt ?? null,
  };
}

async function orderNumbersMap(app: AppDb, orderIds: (string | null)[]): Promise<Map<string, string>> {
  const ids = [...new Set(orderIds.filter((id): id is string => Boolean(id)))];
  if (ids.length === 0) return new Map();
  const orders = await app.db
    .collection<OrderDoc>('orders')
    .find({ _id: { $in: ids } }, { projection: { _id: 1, number: 1, publicCode: 1 } })
    .toArray();
  return new Map(orders.map((order) => [order._id, order.publicCode || order.number]));
}

export async function listLicenses(app: AppDb): Promise<LicenseRecord[]> {
  const docs = await app.db.collection<LicenseDoc>('licenses').find().sort({ issuedAt: -1, _id: -1 }).toArray();
  const orderNumbers = await orderNumbersMap(app, docs.map((doc) => doc.orderId));
  return docs.map((doc) => mapLicense(doc, (doc.orderId && orderNumbers.get(doc.orderId)) || ''));
}

export async function revokeLicense(app: AppDb, id: string): Promise<LicenseRecord | null> {
  const col = app.db.collection<LicenseDoc>('licenses');
  const doc = await col.findOne({ _id: id });
  if (!doc) return null;
  await col.updateOne(
    { _id: id },
    { $set: { status: 'revoked', revokedAt: doc.revokedAt ?? new Date().toISOString() } },
  );
  const updated = await col.findOne({ _id: id });
  if (!updated) return null;
  const orderNumbers = await orderNumbersMap(app, [updated.orderId]);
  return mapLicense(updated, (updated.orderId && orderNumbers.get(updated.orderId)) || '');
}

export async function revokeLicensesForOrder(app: AppDb, orderId: string): Promise<number> {
  const result = await app.db
    .collection<LicenseDoc>('licenses')
    .updateMany(
      { orderId, status: 'active' },
      { $set: { status: 'revoked', revokedAt: new Date().toISOString() } },
    );
  return result.modifiedCount;
}

function generateLicenseKey(prefix: string): string {
  const raw = randomBytes(16);
  const chars: string[] = [];
  for (let i = 0; i < 16; i++) chars.push(KEY_ALPHABET[raw[i]! % KEY_ALPHABET.length]!);
  const groups = [chars.slice(0, 4), chars.slice(4, 8), chars.slice(8, 12), chars.slice(12, 16)].map((group) => group.join(''));
  const cleanPrefix = (prefix || 'CLNZ').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12) || 'CLNZ';
  return `${cleanPrefix}-${groups.join('-')}`;
}

async function uniqueLicenseKey(app: AppDb, prefix: string): Promise<string> {
  const col = app.db.collection<LicenseDoc>('licenses');
  for (let attempt = 0; attempt < 20; attempt++) {
    const key = generateLicenseKey(prefix);
    const exists = await col.findOne({ key }, { projection: { _id: 1 } });
    if (!exists) return key;
  }
  throw new Error('Could not generate a unique license key');
}

export async function createLicenseKeys(
  app: AppDb,
  product: Product,
  order: Order,
  itemId: number,
  count: number,
  deliveredAt: string,
  expiresAt: string | null,
): Promise<string[]> {
  const keys: string[] = [];
  const docs: LicenseDoc[] = [];
  for (let i = 0; i < count; i++) {
    const key = await uniqueLicenseKey(app, product.licensePrefix);
    keys.push(key);
    docs.push({
      _id: randomUUID(),
      key,
      productId: product.id,
      productName: product.name,
      orderId: order.id,
      orderItemId: itemId,
      customerEmail: order.customerEmail.toLowerCase(),
      status: 'active',
      issuedAt: deliveredAt,
      expiresAt,
      revokedAt: null,
    });
  }
  if (docs.length > 0) await app.db.collection<LicenseDoc>('licenses').insertMany(docs);
  return keys;
}

/* ----------------------------- subscriptions ---------------------------- */

function mapSubscription(doc: SubscriptionDoc, orderNumber: string): SubscriptionRecord {
  let status: SubscriptionStatus = 'active';
  if (doc.status === 'cancelled') status = 'cancelled';
  else if (doc.expiresAt && new Date(doc.expiresAt).getTime() <= Date.now()) status = 'expired';
  return {
    id: doc._id,
    productId: doc.productId ?? null,
    productName: doc.productName,
    customerEmail: doc.customerEmail,
    customerName: doc.customerName,
    orderId: doc.orderId ?? null,
    orderNumber,
    status,
    startedAt: doc.startedAt,
    expiresAt: doc.expiresAt ?? null,
    updatedAt: doc.updatedAt,
  };
}

export async function listSubscriptions(app: AppDb): Promise<SubscriptionRecord[]> {
  const docs = await app.db
    .collection<SubscriptionDoc>('subscriptions')
    .find()
    .sort({ updatedAt: -1, _id: -1 })
    .toArray();
  const orderNumbers = await orderNumbersMap(app, docs.map((doc) => doc.orderId));
  return docs.map((doc) => mapSubscription(doc, (doc.orderId && orderNumbers.get(doc.orderId)) || ''));
}

export interface SubscriptionPlan {
  existingId: string | null;
  startedAt: string;
  expiresAt: string;
}

/** Computes the new expiry for a subscription order without writing anything. */
export async function planSubscription(app: AppDb, product: Product, customerEmail: string): Promise<SubscriptionPlan> {
  const now = Date.now();
  const days = product.durationDays && product.durationDays > 0 ? product.durationDays : 30;
  const row = await app.db
    .collection<SubscriptionDoc>('subscriptions')
    .findOne(
      { productId: product.id, customerEmail: customerEmail.toLowerCase() },
      { sort: { updatedAt: -1 } },
    );
  const currentExpiry = row?.expiresAt ? new Date(row.expiresAt).getTime() : 0;
  const base = Number.isFinite(currentExpiry) && currentExpiry > now ? currentExpiry : now;
  return {
    existingId: row?._id ?? null,
    startedAt: row?.startedAt ?? new Date(now).toISOString(),
    expiresAt: new Date(base + days * 864e5).toISOString(),
  };
}

export async function commitSubscription(app: AppDb, order: Order, product: Product, plan: SubscriptionPlan): Promise<void> {
  const now = new Date().toISOString();
  const col = app.db.collection<SubscriptionDoc>('subscriptions');
  if (plan.existingId) {
    await col.updateOne(
      { _id: plan.existingId },
      {
        $set: {
          productName: product.name,
          customerEmail: order.customerEmail.toLowerCase(),
          customerName: order.customerName,
          orderId: order.id,
          status: 'active',
          expiresAt: plan.expiresAt,
          updatedAt: now,
        },
      },
    );
  } else {
    await col.insertOne({
      _id: randomUUID(),
      productId: product.id,
      productName: product.name,
      customerEmail: order.customerEmail.toLowerCase(),
      customerName: order.customerName,
      orderId: order.id,
      status: 'active',
      startedAt: plan.startedAt,
      expiresAt: plan.expiresAt,
      updatedAt: now,
    });
  }
}

export async function extendSubscription(app: AppDb, id: string, days?: number): Promise<SubscriptionRecord | null> {
  const col = app.db.collection<SubscriptionDoc>('subscriptions');
  const row = await col.findOne({ _id: id });
  if (!row) return null;
  let extendDays = days;
  if (extendDays === undefined) {
    const product = row.productId ? await getProduct(app, row.productId) : null;
    extendDays = product?.durationDays && product.durationDays > 0 ? product.durationDays : 30;
  }
  const now = Date.now();
  const current = row.expiresAt ? new Date(row.expiresAt).getTime() : 0;
  const base = Number.isFinite(current) && current > now ? current : now;
  const expiresAt = new Date(base + extendDays * 864e5).toISOString();
  await col.updateOne(
    { _id: id },
    { $set: { status: 'active', expiresAt, updatedAt: new Date(now).toISOString() } },
  );
  return (await listSubscriptions(app)).find((subscription) => subscription.id === id) ?? null;
}

export async function cancelSubscription(app: AppDb, id: string): Promise<SubscriptionRecord | null> {
  const col = app.db.collection<SubscriptionDoc>('subscriptions');
  const row = await col.findOne({ _id: id }, { projection: { _id: 1 } });
  if (!row) return null;
  await col.updateOne({ _id: id }, { $set: { status: 'cancelled', updatedAt: new Date().toISOString() } });
  return (await listSubscriptions(app)).find((subscription) => subscription.id === id) ?? null;
}

/* ------------------------------ webhook events -------------------------- */

export async function hasWebhookEvent(app: AppDb, eventId: string): Promise<boolean> {
  const doc = await app.db.collection<WebhookEventDoc>('webhook_events').findOne({ _id: eventId }, { projection: { _id: 1 } });
  return doc !== null;
}

export async function recordWebhookEvent(app: AppDb, eventId: string, type: string, orderId: string | null): Promise<void> {
  await app.db
    .collection<WebhookEventDoc>('webhook_events')
    .replaceOne({ _id: eventId }, { type, orderId, receivedAt: new Date().toISOString() }, { upsert: true });
}

/* ------------------------------- settings ------------------------------- */

async function readSetting<T>(app: AppDb, key: string): Promise<T | null> {
  const doc = await app.db.collection<SettingDoc>('settings').findOne({ _id: key });
  if (!doc) return null;
  return (doc.value ?? null) as T | null;
}

async function writeSetting(app: AppDb, key: string, value: unknown): Promise<void> {
  await app.db.collection<SettingDoc>('settings').replaceOne({ _id: key }, { value }, { upsert: true });
}

/**
 * Old default methods (card/paypal/crypto/bank/manual/webhook) are replaced by
 * just two: Cards (= Stripe, id `cards`) and Crypto. Custom methods are kept.
 */
async function migrateLegacyPaymentMethods(app: AppDb): Promise<void> {
  const stored = await readSetting<PaymentMethodConfig[]>(app, 'payments');
  if (!Array.isArray(stored) || stored.length === 0) return;
  const legacyCard = stored.find((method) => method.id === 'card' && method.builtin !== false);
  if (!legacyCard) return;
  const storedCrypto = stored.find((method) => method.id === 'crypto' && method.builtin !== false);
  const custom = stored.filter((method) => !method.builtin && method.id !== 'cards');
  const migrated: PaymentMethodConfig[] = [
    {
      id: 'cards',
      label: 'Cards',
      icon: 'stripe',
      enabled: legacyCard.enabled !== false,
      details: legacyCard.details ?? '',
      builtin: true,
    },
    {
      id: 'crypto',
      label: storedCrypto?.label ?? 'Crypto',
      icon: storedCrypto?.icon ?? 'btc',
      enabled: storedCrypto ? storedCrypto.enabled !== false : true,
      details: storedCrypto?.details ?? '',
      builtin: true,
    },
    ...custom,
  ];
  await writeSetting(app, 'payments', migrated);
}

export async function getSettings(app: AppDb): Promise<Settings> {
  const rawStore = (await readSetting<Partial<StoreSettings>>(app, 'store')) ?? {};
  const threshold = rawStore.lowStockThreshold;
  const store: StoreSettings = {
    name: typeof rawStore.name === 'string' && rawStore.name.trim() ? rawStore.name : DEFAULT_STORE_SETTINGS.name,
    domain: typeof rawStore.domain === 'string' ? rawStore.domain : DEFAULT_STORE_SETTINGS.domain,
    supportEmail: typeof rawStore.supportEmail === 'string' ? rawStore.supportEmail : DEFAULT_STORE_SETTINGS.supportEmail,
    lowStockThreshold:
      typeof threshold === 'number' && Number.isInteger(threshold) && threshold >= 1
        ? threshold
        : DEFAULT_STORE_SETTINGS.lowStockThreshold,
  };
  const storedPayments = await readSetting<PaymentMethodConfig[]>(app, 'payments');
  const source = Array.isArray(storedPayments) ? storedPayments : DEFAULT_PAYMENT_METHODS;
  const payments: PaymentMethodConfig[] = source.map((method) => ({
    id: String(method.id ?? ''),
    label: String(method.label ?? method.id ?? 'Method'),
    icon: String(method.icon ?? 'manual'),
    enabled: method.enabled !== false,
    details: String(method.details ?? ''),
    builtin: Boolean(method.builtin),
  }));

  const rawGateways = (await readSetting<Partial<GatewaysSettings>>(app, 'gateways')) ?? {};
  const rawStripe: Partial<StripeGatewaySettings> = rawGateways.stripe ?? {};
  const stripe: StripeGatewaySettings = {
    enabled: rawStripe.enabled !== false,
    publishableKey: typeof rawStripe.publishableKey === 'string' ? rawStripe.publishableKey : DEFAULT_STRIPE_SETTINGS.publishableKey,
    secretKey: typeof rawStripe.secretKey === 'string' ? rawStripe.secretKey : DEFAULT_STRIPE_SETTINGS.secretKey,
    webhookSecret: typeof rawStripe.webhookSecret === 'string' ? rawStripe.webhookSecret : DEFAULT_STRIPE_SETTINGS.webhookSecret,
  };
  const rawCrypto = rawGateways.crypto;
  const storedCoins = rawCrypto && Array.isArray(rawCrypto.coins) ? rawCrypto.coins : [];
  const coins: CryptoCoinConfig[] = DEFAULT_CRYPTO_COINS.map((definition) => {
    const found = storedCoins.find((coin) => coin.id === definition.id);
    return {
      ...definition,
      enabled: found && typeof found.enabled === 'boolean' ? found.enabled : definition.enabled,
      xpub: found && typeof found.xpub === 'string' ? found.xpub : definition.xpub,
    };
  });
  const crypto: CryptoGatewaySettings = {
    enabled: rawCrypto ? rawCrypto.enabled !== false : true,
    coins,
  };

  const rawNotify: Partial<NotificationSettings> = (await readSetting<Partial<NotificationSettings>>(app, 'notifications')) ?? {};
  const text = (value: unknown, fallback: string) => (typeof value === 'string' ? value : fallback);
  const reminderDays = rawNotify.renewalReminderDays;
  const notifications: NotificationSettings = {
    discordEnabled: rawNotify.discordEnabled === true,
    discordBotToken: text(rawNotify.discordBotToken, ''),
    discordChannelId: text(rawNotify.discordChannelId, ''),
    telegramEnabled: rawNotify.telegramEnabled === true,
    telegramBotToken: text(rawNotify.telegramBotToken, ''),
    telegramChatId: text(rawNotify.telegramChatId, ''),
    notifyOrders: rawNotify.notifyOrders !== false,
    notifyLowStock: rawNotify.notifyLowStock !== false,
    notifyDeliveries: rawNotify.notifyDeliveries !== false,
    notifyCustomers: rawNotify.notifyCustomers !== false,
    renewalReminders: rawNotify.renewalReminders !== false,
    renewalReminderDays:
      typeof reminderDays === 'number' && Number.isInteger(reminderDays) && reminderDays >= 1 && reminderDays <= 60
        ? reminderDays
        : DEFAULT_NOTIFICATION_SETTINGS.renewalReminderDays,
  };
  return { store, payments, gateways: { stripe, crypto }, notifications };
}

export async function saveStoreSettings(app: AppDb, store: StoreSettings): Promise<Settings> {
  await writeSetting(app, 'store', store);
  return getSettings(app);
}

export async function createPaymentMethod(app: AppDb, input: PaymentMethodInput): Promise<Settings> {
  const settings = await getSettings(app);
  const base = slugify(input.label).slice(0, 40) || 'method';
  const taken = new Set(settings.payments.map((method) => method.id));
  let id = base;
  let suffix = 2;
  while (taken.has(id)) id = `${base}-${suffix++}`;
  settings.payments.push({
    id,
    label: input.label,
    icon: input.icon,
    enabled: input.enabled,
    details: input.details,
    builtin: false,
  });
  await writeSetting(app, 'payments', settings.payments);
  return settings;
}

export async function updatePaymentMethod(app: AppDb, id: string, patch: PaymentMethodPatch): Promise<Settings | null> {
  const settings = await getSettings(app);
  const method = settings.payments.find((item) => item.id === id);
  if (!method) return null;
  if (patch.label !== undefined) method.label = patch.label;
  if (patch.icon !== undefined) method.icon = patch.icon;
  if (patch.enabled !== undefined) method.enabled = patch.enabled;
  if (patch.details !== undefined) method.details = patch.details;
  await writeSetting(app, 'payments', settings.payments);
  return settings;
}

export async function deletePaymentMethod(app: AppDb, id: string): Promise<'deleted' | 'not_found' | 'builtin'> {
  const settings = await getSettings(app);
  const method = settings.payments.find((item) => item.id === id);
  if (!method) return 'not_found';
  if (method.builtin) return 'builtin';
  settings.payments = settings.payments.filter((item) => item.id !== id);
  await writeSetting(app, 'payments', settings.payments);
  return 'deleted';
}

export async function saveStripeSettings(app: AppDb, stripe: StripeGatewaySettings): Promise<Settings> {
  const settings = await getSettings(app);
  await writeSetting(app, 'gateways', { ...settings.gateways, stripe });
  return getSettings(app);
}

export interface CryptoSettingsInput {
  enabled: boolean;
  coins: { id: string; enabled: boolean; xpub: string }[];
}

export async function saveCryptoSettings(app: AppDb, input: CryptoSettingsInput): Promise<Settings> {
  const settings = await getSettings(app);
  const coins = settings.gateways.crypto.coins.map((coin) => {
    const patch = input.coins.find((item) => item.id === coin.id);
    return patch ? { ...coin, enabled: patch.enabled, xpub: patch.xpub } : coin;
  });
  await writeSetting(app, 'gateways', { ...settings.gateways, crypto: { enabled: input.enabled, coins } });
  return getSettings(app);
}

export async function saveNotificationSettings(app: AppDb, input: NotificationSettings): Promise<Settings> {
  await writeSetting(app, 'notifications', input);
  return getSettings(app);
}

/* --------------------- notification state & log ------------------------- */

export async function getAlertState(app: AppDb, key: string): Promise<string | null> {
  const doc = await app.db.collection<AlertStateDoc>('alert_state').findOne({ _id: key });
  return doc ? doc.value : null;
}

export async function setAlertState(app: AppDb, key: string, value: string): Promise<void> {
  await app.db
    .collection<AlertStateDoc>('alert_state')
    .replaceOne({ _id: key }, { value, updatedAt: new Date().toISOString() }, { upsert: true });
}

export interface NotificationLogEntry {
  id: string;
  channel: string;
  audience: string;
  event: string;
  ok: boolean;
  error: string;
  message: string;
  createdAt: string;
}

export async function addNotificationLog(
  app: AppDb,
  entry: { channel: string; audience: string; event: string; ok: boolean; error: string; message: string },
): Promise<void> {
  const col = app.db.collection<NotificationLogDoc>('notification_log');
  await col.insertOne({
    _id: randomUUID(),
    channel: entry.channel,
    audience: entry.audience,
    event: entry.event,
    ok: Boolean(entry.ok),
    error: entry.error.slice(0, 500),
    message: entry.message.slice(0, 1000),
    createdAt: new Date().toISOString(),
  });
  const stale = await col.find({}, { projection: { _id: 1 } }).sort({ createdAt: -1, _id: -1 }).skip(200).toArray();
  if (stale.length > 0) {
    await col.deleteMany({ _id: { $in: stale.map((doc) => doc._id) } });
  }
}

export async function listNotificationLog(app: AppDb, limit = 25): Promise<NotificationLogEntry[]> {
  const docs = await app.db
    .collection<NotificationLogDoc>('notification_log')
    .find()
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit)
    .toArray();
  return docs.map((doc) => ({
    id: doc._id,
    channel: doc.channel,
    audience: doc.audience,
    event: doc.event,
    ok: Boolean(doc.ok),
    error: doc.error,
    message: doc.message,
    createdAt: doc.createdAt,
  }));
}

/* ------------------------------- customers ------------------------------ */

export async function listCustomers(app: AppDb): Promise<CustomerSummary[]> {
  const orders = await listOrders(app);
  const map = new Map<string, CustomerSummary>();
  for (const order of orders) {
    const key = order.customerEmail.toLowerCase();
    const existing = map.get(key);
    const createdAt = order.createdAt;
    if (!existing) {
      map.set(key, {
        name: order.customerName,
        email: order.customerEmail,
        country: order.country,
        orders: 1,
        paidOrders: order.status === 'paid' ? 1 : 0,
        totalSpentCents: order.status === 'paid' ? order.totalCents : 0,
        lastOrderAt: createdAt,
        firstOrderAt: createdAt,
      });
      continue;
    }
    existing.orders += 1;
    if (order.status === 'paid') {
      existing.paidOrders += 1;
      existing.totalSpentCents += order.totalCents;
    }
    if (createdAt > existing.lastOrderAt) {
      existing.lastOrderAt = createdAt;
      existing.name = order.customerName;
      existing.country = order.country;
    }
    if (createdAt < existing.firstOrderAt) existing.firstOrderAt = createdAt;
  }
  return [...map.values()].sort((a, b) => b.totalSpentCents - a.totalSpentCents || b.orders - a.orders);
}

/* ------------------------------- overview ------------------------------- */

function progressOf(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

export async function buildOverview(app: AppDb): Promise<Overview> {
  const orders = await listOrders(app);
  const products = await listProducts(app);
  const now = new Date();
  const nowMs = now.getTime();
  const dayMs = 864e5;
  const paid = orders.filter((order) => order.status === 'paid');
  const sumCents = (list: Order[]) => list.reduce((sum, order) => sum + order.totalCents, 0);

  const monthKey = now.toISOString().slice(0, 7);
  const previousMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)).toISOString().slice(0, 7);
  const paidMonth = paid.filter((order) => order.createdAt.slice(0, 7) === monthKey);
  const paidPreviousMonth = paid.filter((order) => order.createdAt.slice(0, 7) === previousMonth);

  const from30 = new Date(nowMs - 30 * dayMs).toISOString();
  const from60 = new Date(nowMs - 60 * dayMs).toISOString();
  const paidLast30 = paid.filter((order) => order.createdAt >= from30);
  const paidPrevious30 = paid.filter((order) => order.createdAt >= from60 && order.createdAt < from30);

  const pendingOrders = orders.filter((order) => order.status === 'pending');
  const refundedOrders = orders.filter((order) => order.status === 'refunded');

  const allTimeRevenue = sumCents(paid);
  const monthRevenue = sumCents(paidMonth);
  const previousMonthRevenue = sumCents(paidPreviousMonth);
  const last30Revenue = sumCents(paidLast30);
  const previous30Revenue = sumCents(paidPrevious30);

  const makeSeries = (days: number) => {
    const buckets = new Map<string, { revenueCents: number; orders: number }>();
    for (let i = days - 1; i >= 0; i--) {
      const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
      buckets.set(day.toISOString().slice(0, 10), { revenueCents: 0, orders: 0 });
    }
    for (const order of paid) {
      const bucket = buckets.get(order.createdAt.slice(0, 10));
      if (bucket) {
        bucket.revenueCents += order.totalCents;
        bucket.orders += 1;
      }
    }
    return [...buckets.entries()].map(([date, value]) => ({ date, ...value }));
  };

  const productById = new Map(products.map((product) => [product.id, product]));
  const topAgg = new Map<string, { id: string | null; name: string; category: string | null; units: number; revenueCents: number }>();
  for (const order of paid) {
    for (const item of order.items) {
      const key = item.productId ?? `name:${item.productName}`;
      const current = item.productId ? productById.get(item.productId) : undefined;
      const entry = topAgg.get(key) ?? {
        id: item.productId,
        name: current?.name ?? item.productName,
        category: current?.category ?? null,
        units: 0,
        revenueCents: 0,
      };
      entry.units += item.quantity;
      entry.revenueCents += item.quantity * item.unitPriceCents;
      topAgg.set(key, entry);
    }
  }
  const topProducts = [...topAgg.values()].sort((a, b) => b.revenueCents - a.revenueCents).slice(0, 5);

  const lowStockThreshold = (await getSettings(app)).store.lowStockThreshold;
  const lowStockProducts = products
    .filter((product) => product.stock !== null && product.stock <= lowStockThreshold)
    .sort((a, b) => (a.stock ?? 0) - (b.stock ?? 0));
  const lowStock = lowStockProducts.slice(0, 6).map((product) => ({
    id: product.id,
    name: product.name,
    stock: product.stock as number,
    status: product.status,
    category: product.category,
  }));

  return {
    generatedAt: now.toISOString(),
    currency: 'EUR',
    allTime: {
      revenueCents: allTimeRevenue,
      paidOrders: paid.length,
      aovCents: paid.length > 0 ? Math.round(allTimeRevenue / paid.length) : 0,
    },
    month: {
      revenueCents: monthRevenue,
      paidOrders: paidMonth.length,
      previousRevenueCents: previousMonthRevenue,
      progress: progressOf(monthRevenue, previousMonthRevenue),
    },
    last30: {
      revenueCents: last30Revenue,
      paidOrders: paidLast30.length,
      previousRevenueCents: previous30Revenue,
      progress: progressOf(last30Revenue, previous30Revenue),
    },
    pending: { orders: pendingOrders.length, revenueCents: sumCents(pendingOrders) },
    refunded: { orders: refundedOrders.length, amountCents: sumCents(refundedOrders) },
    products: {
      total: products.length,
      active: products.filter((product) => product.status === 'active').length,
      onHold: products.filter((product) => product.status === 'on_hold').length,
      draft: products.filter((product) => product.status === 'draft').length,
      lowStock: lowStockProducts.length,
    },
    topProducts,
    recentOrders: orders.slice(0, 6),
    lowStock,
    series: { '7d': makeSeries(7), '30d': makeSeries(30), '90d': makeSeries(90) },
  };
}

export type { Collection };
