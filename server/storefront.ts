import { createHmac, timingSafeEqual } from 'node:crypto';
import { getProduct, getSettings, listProducts, type AppDb, type Order, type Product, type Settings } from './db.js';

function stripeApiBase(): string {
  return (process.env.STRIPE_API_BASE || 'https://api.stripe.com').replace(/\/+$/, '');
}

export interface PublicProduct {
  id: string;
  productId: string;
  name: string;
  category: string;
  priceCents: number;
  saleType: string;
  durationDays: number | null;
  fulfillment: string;
  stock: number | null;
  available: boolean;
  imageUrl: string;
  description: string;
}

export function toPublicProduct(product: Product): PublicProduct {
  const available =
    product.status === 'active' && (product.fulfillment !== 'stock' || (product.stock ?? 0) > 0);
  return {
    id: product.id,
    productId: product.productId,
    name: product.name,
    category: product.category,
    priceCents: product.priceCents,
    saleType: product.saleType,
    durationDays: product.durationDays,
    fulfillment: product.fulfillment,
    stock: product.stock,
    available,
    imageUrl: product.imageUrl,
    description: product.description,
  };
}

export async function listPublicProducts(app: AppDb): Promise<PublicProduct[]> {
  return (await listProducts(app))
    .filter((product) => product.status === 'active')
    .map(toPublicProduct);
}

export async function getPublicProduct(app: AppDb, id: string): Promise<PublicProduct | null> {
  const product = await getProduct(app, id);
  if (!product || product.status !== 'active') return null;
  return toPublicProduct(product);
}

export interface PublicCoin {
  id: string;
  symbol: string;
  label: string;
  network: string;
  address: string;
}

export interface PublicConfig {
  store: { name: string; domain: string };
  cards: { enabled: boolean; ready: boolean; publishableKey: string };
  crypto: { enabled: boolean; ready: boolean; coins: PublicCoin[] };
}

export async function publicConfig(app: AppDb): Promise<PublicConfig> {
  const settings = await getSettings(app);
  const stripe = settings.gateways.stripe;
  const crypto = settings.gateways.crypto;
  const coins = crypto.coins
    .filter((coin) => coin.enabled)
    .map((coin) => ({
      id: coin.id,
      symbol: coin.symbol,
      label: coin.label,
      network: coin.network,
      address: coin.xpub.trim(),
    }));
  return {
    store: { name: settings.store.name, domain: settings.store.domain },
    cards: {
      enabled: stripe.enabled,
      ready: stripe.enabled && Boolean(stripe.secretKey.trim()) && Boolean(stripe.publishableKey.trim()),
      publishableKey: stripe.enabled ? stripe.publishableKey.trim() : '',
    },
    crypto: {
      enabled: crypto.enabled,
      ready: crypto.enabled && coins.some((coin) => Boolean(coin.address)),
      coins,
    },
  };
}

export interface PublicOrderItem {
  productName: string;
  quantity: number;
  unitPriceCents: number;
  deliveryStatus: string;
  deliveredContent: string;
  imageUrl: string;
}

export interface PublicOrder {
  code: string;
  status: string;
  paymentMethod: string;
  paymentMethodLabel: string;
  totalCents: number;
  subtotalCents: number;
  createdAt: string;
  customerName: string;
  items: PublicOrderItem[];
  paymentUrl: string;
  paymentClientSecret: string;
  crypto: PublicCoin[] | null;
  delivered: boolean;
  country: string;
  expiresAt: string;
}

function paymentMethodLabel(settings: Settings, method: string): string {
  const configured = settings.payments.find((item) => item.id === method);
  if (configured?.label) return configured.label;
  if (method === 'cards' || method === 'card') return 'Cards';
  if (method === 'crypto') return 'Crypto';
  return method.charAt(0).toUpperCase() + method.slice(1);
}

export async function toPublicOrder(app: AppDb, order: Order): Promise<PublicOrder> {
  const settings = await getSettings(app);
  const paid = order.status === 'paid';
  const delivered = paid && order.items.length > 0 && order.items.every((item) => item.deliveryStatus === 'delivered');
  const cryptoCoins =
    order.status === 'pending' && order.paymentMethod === 'crypto' && settings.gateways.crypto.enabled
      ? settings.gateways.crypto.coins
          .filter((coin) => coin.enabled && coin.xpub.trim())
          .map((coin) => ({
            id: coin.id,
            symbol: coin.symbol,
            label: coin.label,
            network: coin.network,
            address: coin.xpub.trim(),
          }))
      : null;
  return {
    code: order.publicCode,
    status: order.status,
    paymentMethod: order.paymentMethod,
    paymentMethodLabel: paymentMethodLabel(settings, order.paymentMethod),
    totalCents: order.totalCents,
    subtotalCents: order.subtotalCents,
    createdAt: order.createdAt,
    customerName: order.customerName,
    items: order.items.map((item) => ({
      productName: item.productName,
      quantity: item.quantity,
      unitPriceCents: item.unitPriceCents,
      deliveryStatus: item.deliveryStatus,
      deliveredContent: paid && item.deliveryStatus === 'delivered' ? item.deliveredContent : '',
      imageUrl: item.imageUrl || '',
    })),
    paymentUrl: order.status === 'pending' && order.paymentMethod === 'cards' ? order.paymentUrl : '',
    paymentClientSecret:
      order.status === 'pending' && order.paymentMethod === 'cards' ? order.paymentClientSecret : '',
    crypto: cryptoCoins,
    delivered,
    country: order.country || '',
    expiresAt:
      order.status === 'pending'
        ? new Date(Date.parse(order.createdAt) + 15 * 60 * 1000).toISOString()
        : '',
  };
}

export interface StripeCheckoutSession {
  id: string;
  clientSecret: string;
}

export async function createStripePaymentIntent(
  settings: Settings,
  order: Order,
  options: { cardOnly?: boolean } = {},
): Promise<StripeCheckoutSession> {
  const stripe = settings.gateways.stripe;
  if (!stripe.enabled) throw new Error('Card payments are disabled.');
  const secret = stripe.secretKey.trim();
  if (!secret) throw new Error('Stripe is not configured yet.');
  const params = new URLSearchParams();
  params.set('amount', String(order.totalCents));
  params.set('currency', 'eur');
  if (options.cardOnly) params.set('payment_method_types[0]', 'card');
  else params.set('automatic_payment_methods[enabled]', 'true');
  params.set('receipt_email', order.customerEmail);
  params.set('description', `Order ${order.publicCode}`);
  params.set('metadata[order_code]', order.publicCode);
  const response = await fetch(`${stripeApiBase()}/v1/payment_intents`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secret}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': 'ClenzAdmin/1.0',
    },
    body: params.toString(),
    signal: AbortSignal.timeout(10000),
  });
  let data: { id?: string; client_secret?: string; error?: { message?: string } } | null = null;
  try {
    data = (await response.json()) as { id?: string; client_secret?: string; error?: { message?: string } };
  } catch {
    data = null;
  }
  if (!response.ok) {
    throw new Error(`Stripe error (HTTP ${response.status})${data?.error?.message ? `: ${data.error.message}` : ''}`);
  }
  if (!data?.id || !data?.client_secret) throw new Error('Stripe did not return a PaymentIntent client secret.');
  return { id: String(data.id), clientSecret: String(data.client_secret) };
}

export interface StripePaymentIntentStatus {
  id: string;
  status: string;
  amount: number;
  currency: string;
}

export async function cancelStripePaymentIntent(settings: Settings, paymentIntentId: string): Promise<void> {
  const stripe = settings.gateways.stripe;
  const secret = stripe.secretKey.trim();
  if (!stripe.enabled || !secret || !paymentIntentId.startsWith('pi_')) return;
  await fetch(`${stripeApiBase()}/v1/payment_intents/${encodeURIComponent(paymentIntentId)}/cancel`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secret}`,
      'User-Agent': 'ClenzAdmin/1.0',
    },
    signal: AbortSignal.timeout(8000),
  }).catch(() => undefined);
}

export async function retrieveStripePaymentIntent(
  settings: Settings,
  paymentIntentId: string,
): Promise<StripePaymentIntentStatus> {
  const stripe = settings.gateways.stripe;
  const secret = stripe.secretKey.trim();
  if (!stripe.enabled || !secret) throw new Error('Stripe is not configured yet.');
  const response = await fetch(`${stripeApiBase()}/v1/payment_intents/${encodeURIComponent(paymentIntentId)}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${secret}`,
      'User-Agent': 'ClenzAdmin/1.0',
    },
    signal: AbortSignal.timeout(10000),
  });
  let data: { id?: string; status?: string; amount?: number; currency?: string; error?: { message?: string } } | null = null;
  try {
    data = (await response.json()) as {
      id?: string;
      status?: string;
      amount?: number;
      currency?: string;
      error?: { message?: string };
    };
  } catch {
    data = null;
  }
  if (!response.ok) {
    throw new Error(`Stripe error (HTTP ${response.status})${data?.error?.message ? `: ${data.error.message}` : ''}`);
  }
  if (!data?.id || !data?.status) throw new Error('Stripe did not return a PaymentIntent.');
  return {
    id: String(data.id),
    status: String(data.status),
    amount: Number(data.amount ?? 0),
    currency: String(data.currency ?? ''),
  };
}

export function verifyStripeSignature(secret: string, rawBody: Buffer | undefined, header: string | undefined): boolean {
  if (!secret || !rawBody || !header) return false;
  let timestamp = '';
  const signatures: string[] = [];
  for (const part of header.split(',')) {
    const [key, value] = part.trim().split('=');
    if (key === 't' && value) timestamp = value;
    else if (key === 'v1' && value) signatures.push(value);
  }
  if (!timestamp || signatures.length === 0) return false;
  const expected = createHmac('sha256', secret).update(`${timestamp}.`).update(rawBody).digest();
  for (const signature of signatures) {
    try {
      const given = Buffer.from(signature, 'hex');
      if (given.length === expected.length && timingSafeEqual(given, expected)) return true;
    } catch {
      // ignore malformed signature parts
    }
  }
  return false;
}
