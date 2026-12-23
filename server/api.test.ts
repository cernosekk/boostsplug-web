import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createProduct, listProducts, openDb, type AppDb } from './db.js';
import { createApp } from './index.js';
import { flushNotifications } from './notify.js';

let base = '';
let db: AppDb;
let mongoServer: MongoMemoryServer;
let mongoUri = '';
let closeServer: () => Promise<void>;

before(async () => {
  mongoServer = await MongoMemoryServer.create();
  mongoUri = mongoServer.getUri();
  db = await openDb({ uri: mongoUri, dbName: 'clenz_test_main' });
  const server = createApp(db).listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  const address = server.address() as AddressInfo;
  base = `http://127.0.0.1:${address.port}`;
  closeServer = () => new Promise((resolve) => server.close(() => resolve()));
});

after(async () => {
  await closeServer();
  await db.dropDatabase();
  await db.close();
  await mongoServer.stop();
});

async function api(pathname: string, init?: RequestInit) {
  const headers: Record<string, string> = {
    ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
    ...((init?.headers as Record<string, string> | undefined) ?? {}),
  };
  const response = await fetch(base + pathname, { ...init, headers });
  const text = await response.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { status: response.status, body: body as any };
}

async function createProductApi(payload: Record<string, unknown>) {
  return api('/api/products', { method: 'POST', body: JSON.stringify(payload) });
}

function daysFromNow(iso: string | null): number {
  assert.ok(iso, 'expected an expiry date');
  return (new Date(iso).getTime() - Date.now()) / 864e5;
}

test('starts empty and exposes demo seed only when requested', async () => {
  const [overview, products, orders, customers, licenses, subscriptions, meta] = await Promise.all([
    api('/api/overview'),
    api('/api/products'),
    api('/api/orders'),
    api('/api/customers'),
    api('/api/licenses'),
    api('/api/subscriptions'),
    api('/api/meta'),
  ]);
  assert.equal(overview.status, 200);
  assert.equal(overview.body.allTime.revenueCents, 0);
  assert.equal(overview.body.allTime.paidOrders, 0);
  assert.equal(overview.body.products.total, 0);
  assert.deepEqual(products.body, []);
  assert.deepEqual(orders.body, []);
  assert.deepEqual(customers.body, []);
  assert.deepEqual(licenses.body, []);
  assert.deepEqual(subscriptions.body, []);
  assert.equal((await api('/api/health')).body.ok, true);
  assert.ok(meta.body.saleTypes.includes('subscription'));
  assert.ok(meta.body.fulfillments.includes('webhook'));
  assert.ok(meta.body.categories.includes('Boosts'));

  const demoDb = await openDb({ uri: mongoUri, dbName: 'clenz_test_demo', seed: true });
  try {
    const app = createApp(demoDb);
    const server = app.listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => server.once('listening', () => resolve()));
    const demoBase = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const demoOverview = (await (await fetch(`${demoBase}/api/overview`)).json()) as any;
    const demoProducts = (await (await fetch(`${demoBase}/api/products`)).json()) as any[];
    const demoOrders = (await (await fetch(`${demoBase}/api/orders`)).json()) as any[];
    assert.equal(demoProducts.length, 18);
    assert.ok(demoProducts.every((product) => typeof product.productId === 'string' && product.productId.length > 0));
    assert.ok(demoOrders.length >= 40);
    assert.ok(demoOverview.allTime.revenueCents > 0);
    assert.equal(demoOverview.series['7d'].length, 7);
    assert.equal(demoOverview.series['30d'].length, 30);
    assert.equal(demoOverview.series['90d'].length, 90);
    assert.ok(demoOverview.lowStock.length > 0);
    await new Promise<void>((resolve) => server.close(() => resolve()));
  } finally {
    await demoDb.dropDatabase();
    await demoDb.close();
  }
});

test('product validation rules and CRUD with fulfillment fields', async () => {
  const minimal = await createProductApi({ name: 'Minimal Product', category: 'Claims', priceCents: 500 });
  assert.equal(minimal.status, 201);
  assert.equal(minimal.body.fulfillment, 'stock');
  assert.equal(minimal.body.saleType, 'one_time');
  assert.equal(minimal.body.durationDays, null);
  assert.equal(minimal.body.licensePrefix, 'CLNZ');
  assert.equal(minimal.body.status, 'active');
  assert.equal(minimal.body.stock, 0);

  const sku = await createProductApi({ name: 'SKU Product', category: 'Claims', priceCents: 100, productId: 'clenz-sku-1' });
  assert.equal(sku.status, 201);
  assert.equal(sku.body.productId, 'clenz-sku-1');
  const dupSku = await createProductApi({ name: 'Dup SKU', category: 'Claims', priceCents: 100, productId: 'clenz-sku-1' });
  assert.equal(dupSku.status, 400);
  assert.match(dupSku.body.message, /Product ID/i);
  assert.equal(
    (await createProductApi({ name: 'Bad SKU', category: 'Claims', priceCents: 100, productId: 'bad id!' })).status,
    400,
  );
  const skuOther = await createProductApi({ name: 'SKU Other', category: 'Claims', priceCents: 100, productId: 'clenz-sku-3' });
  const skuPatched = await api(`/api/products/${sku.body.id}`, {
    method: 'PATCH',
    body: JSON.stringify({ productId: 'clenz-sku-2' }),
  });
  assert.equal(skuPatched.status, 200);
  assert.equal(skuPatched.body.productId, 'clenz-sku-2');
  assert.equal(
    (
      await api(`/api/products/${skuOther.body.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ productId: 'clenz-sku-2' }),
      })
    ).status,
    400,
  );
  const skuCleared = await api(`/api/products/${skuOther.body.id}`, {
    method: 'PATCH',
    body: JSON.stringify({ productId: '' }),
  });
  assert.equal(skuCleared.status, 200);
  assert.equal(skuCleared.body.productId, '');
  await api(`/api/products/${sku.body.id}`, { method: 'DELETE' });
  await api(`/api/products/${skuOther.body.id}`, { method: 'DELETE' });

  const subscriptionNoDuration = await createProductApi({
    name: 'Bad Sub',
    category: 'Boosts',
    priceCents: 999,
    saleType: 'subscription',
  });
  assert.equal(subscriptionNoDuration.status, 400);
  assert.match(subscriptionNoDuration.body.message, /duration/i);

  const webhookNoUrl = await createProductApi({
    name: 'Bad Hook',
    category: 'Plans',
    priceCents: 500,
    fulfillment: 'webhook',
  });
  assert.equal(webhookNoUrl.status, 400);
  assert.match(webhookNoUrl.body.message, /Webhook URL/i);

  assert.equal((await createProductApi({ name: '', category: 'Claims', priceCents: 100 })).status, 400);
  assert.equal((await createProductApi({ name: 'X', category: 'Nope', priceCents: 100 })).status, 400);
  assert.equal((await createProductApi({ name: 'X', category: 'Claims', priceCents: 12.5 })).status, 400);
  assert.equal(
    (
      await createProductApi({
        name: 'Bad Image',
        category: 'Claims',
        priceCents: 100,
        imageUrl: 'javascript:alert(1)',
      })
    ).status,
    400,
  );

  const id = minimal.body.id as string;
  const patched = await api(`/api/products/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({
      priceCents: 2500,
      status: 'on_hold',
      fulfillment: 'license',
      saleType: 'subscription',
      durationDays: 30,
      licensePrefix: 'pro',
    }),
  });
  assert.equal(patched.status, 200);
  assert.equal(patched.body.priceCents, 2500);
  assert.equal(patched.body.status, 'on_hold');
  assert.equal(patched.body.fulfillment, 'license');
  assert.equal(patched.body.saleType, 'subscription');
  assert.equal(patched.body.durationDays, 30);
  assert.equal(patched.body.licensePrefix, 'PRO');

  assert.equal((await api(`/api/products/${id}`, { method: 'PATCH', body: JSON.stringify({}) })).status, 400);
  assert.equal(
    (await api(`/api/products/${id}`, { method: 'PATCH', body: JSON.stringify({ durationDays: null }) })).status,
    400,
  );
  assert.equal((await api(`/api/products/${id}`, { method: 'PATCH', body: JSON.stringify({ imageUrl: 'ftp://x' }) })).status, 400);

  assert.equal((await api(`/api/products/${id}`, { method: 'DELETE' })).status, 204);
  assert.equal((await api(`/api/products/${id}`, { method: 'DELETE' })).status, 404);
  assert.equal((await api(`/api/products/${id}`, { method: 'PATCH', body: JSON.stringify({ name: 'X' }) })).status, 404);
});

test('stock pool delivery, failed delivery and retry after restock', async () => {
  const created = await createProductApi({
    name: 'Stock Product',
    category: 'Accounts',
    priceCents: 1299,
    imageUrl: '/img/products/accounts.webp',
  });
  assert.equal(created.status, 201);
  const productId = created.body.id as string;

  const addTwo = await api(`/api/products/${productId}/stock-items`, {
    method: 'POST',
    body: JSON.stringify({ items: ['token-A', 'token-B'] }),
  });
  assert.equal(addTwo.status, 201);
  assert.equal(addTwo.body.added, 2);
  assert.equal(addTwo.body.items.length, 2);
  assert.equal((await api(`/api/products/${productId}`)).body.stock, 2);

  assert.equal(
    (await api(`/api/products/${productId}/stock-items`, { method: 'POST', body: JSON.stringify({ items: [] }) })).status,
    400,
  );

  const overviewBefore = (await api('/api/overview')).body;
  const order = await api('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      customerName: 'Jan Test',
      customerEmail: 'jan@example.com',
      items: [{ productId, quantity: 2 }],
    }),
  });
  assert.equal(order.status, 201);
  assert.equal(order.body.status, 'paid');
  assert.equal(order.body.totalCents, 2598);
  assert.equal(order.body.items[0].deliveryStatus, 'delivered');
  assert.equal(order.body.items[0].deliveredContent, 'token-A\ntoken-B');
  assert.equal(order.body.items[0].imageUrl, '/img/products/accounts.webp');
  assert.equal((await api(`/api/products/${productId}`)).body.stock, 0);
  const stockAfter = (await api(`/api/products/${productId}/stock-items`)).body as any[];
  assert.ok(stockAfter.every((item) => item.status === 'delivered'));
  assert.equal((await api(`/api/stock-items/${stockAfter[0].id}`, { method: 'DELETE' })).status, 409);

  const overviewAfter = (await api('/api/overview')).body;
  assert.equal(overviewAfter.allTime.revenueCents, overviewBefore.allTime.revenueCents + 2598);

  const failed = await api('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      customerName: 'Jan Test',
      customerEmail: 'jan@example.com',
      items: [{ productId, quantity: 1 }],
    }),
  });
  assert.equal(failed.status, 201);
  assert.equal(failed.body.items[0].deliveryStatus, 'failed');
  assert.match(failed.body.items[0].deliveryError, /Not enough stock/i);
  assert.equal(failed.body.items[0].deliveredContent, '');

  const restock = await api(`/api/products/${productId}/stock-items`, {
    method: 'POST',
    body: JSON.stringify({ items: ['token-C'] }),
  });
  assert.equal(restock.status, 201);
  assert.equal((await api(`/api/products/${productId}`)).body.stock, 1);

  const retried = await api(`/api/orders/${failed.body.id}/deliver`, { method: 'POST' });
  assert.equal(retried.status, 200);
  assert.equal(retried.body.items[0].deliveryStatus, 'delivered');
  assert.equal(retried.body.items[0].deliveredContent, 'token-C');
  assert.equal(retried.body.items[0].deliveryError, '');
  assert.equal((await api(`/api/products/${productId}`)).body.stock, 0);

  const retriedAgain = await api(`/api/orders/${failed.body.id}/deliver`, { method: 'POST' });
  assert.equal(retriedAgain.body.items[0].deliveredContent, 'token-C');
  assert.equal((await api(`/api/products/${productId}`)).body.stock, 0);
});

test('license delivery, subscription extension and refund revocation', async () => {
  const created = await createProductApi({
    name: 'Pro License',
    category: 'Licenses',
    priceCents: 1500,
    fulfillment: 'license',
    saleType: 'subscription',
    durationDays: 30,
    licensePrefix: 'test',
  });
  assert.equal(created.status, 201);
  const productId = created.body.id as string;

  const first = await api('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      customerName: 'Ema Buyer',
      customerEmail: 'ema@example.com',
      items: [{ productId, quantity: 1 }],
    }),
  });
  assert.equal(first.status, 201);
  assert.equal(first.body.items[0].deliveryStatus, 'delivered');
  const firstKey = first.body.items[0].deliveredContent as string;
  assert.match(firstKey, /^TEST-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);

  const licenses1 = (await api('/api/licenses')).body as any[];
  assert.equal(licenses1.length, 1);
  assert.equal(licenses1[0].key, firstKey);
  assert.equal(licenses1[0].status, 'active');
  assert.equal(licenses1[0].productName, 'Pro License');
  assert.equal(licenses1[0].customerEmail, 'ema@example.com');
  assert.equal(licenses1[0].orderNumber, first.body.publicCode);

  const subscriptions1 = (await api('/api/subscriptions')).body as any[];
  assert.equal(subscriptions1.length, 1);
  assert.equal(subscriptions1[0].status, 'active');
  assert.equal(subscriptions1[0].productName, 'Pro License');
  const firstExpiry = subscriptions1[0].expiresAt as string;
  const firstDays = daysFromNow(firstExpiry);
  assert.ok(firstDays > 29 && firstDays <= 30.01, `expected ~30 days, got ${firstDays}`);
  assert.equal(licenses1[0].expiresAt, firstExpiry);

  // Renewal: same product + same email extends the subscription from the current expiry.
  const second = await api('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      customerName: 'Ema Buyer',
      customerEmail: 'ema@example.com',
      items: [{ productId, quantity: 1 }],
    }),
  });
  assert.equal(second.status, 201);
  const secondKey = second.body.items[0].deliveredContent as string;
  assert.notEqual(secondKey, firstKey);

  const licenses2 = (await api('/api/licenses')).body as any[];
  assert.equal(licenses2.length, 2);
  const secondLicense = licenses2.find((license) => license.key === secondKey);
  assert.equal(secondLicense.expiresAt, (await api('/api/subscriptions')).body[0].expiresAt);

  const subscriptions2 = (await api('/api/subscriptions')).body as any[];
  assert.equal(subscriptions2.length, 1);
  const secondDays = daysFromNow(subscriptions2[0].expiresAt);
  assert.ok(secondDays > 59 && secondDays <= 60.01, `expected ~60 days, got ${secondDays}`);
  assert.equal(subscriptions2[0].startedAt, subscriptions1[0].startedAt);

  // Manual extension by days.
  const extended = await api(`/api/subscriptions/${subscriptions2[0].id}/extend`, {
    method: 'POST',
    body: JSON.stringify({ days: 5 }),
  });
  assert.equal(extended.status, 200);
  const extendedDays = daysFromNow(extended.body.expiresAt);
  assert.ok(extendedDays > 64 && extendedDays <= 65.01, `expected ~65 days, got ${extendedDays}`);

  // Cancelling an order revokes only licenses issued by that order.
  const refunded = await api(`/api/orders/${second.body.id}`, {
    method: 'PATCH',
    body: JSON.stringify({ status: 'refunded' }),
  });
  assert.equal(refunded.status, 200);
  const afterRefund = (await api('/api/licenses')).body as any[];
  assert.equal(afterRefund.find((license) => license.key === firstKey).status, 'active');
  assert.equal(afterRefund.find((license) => license.key === secondKey).status, 'revoked');
  assert.equal((await api('/api/licenses?status=revoked')).body.length, 1);

  // Manual revoke.
  const revoked = await api(`/api/licenses/${licenses1[0].id}/revoke`, { method: 'POST' });
  assert.equal(revoked.status, 200);
  assert.equal(revoked.body.status, 'revoked');
  assert.equal((await api(`/api/licenses/${licenses1[0].id}/revoke`, { method: 'POST' })).body.status, 'revoked');
  assert.equal((await api('/api/licenses/missing/revoke', { method: 'POST' })).status, 404);

  const cancelled = await api(`/api/subscriptions/${subscriptions2[0].id}/cancel`, { method: 'POST' });
  assert.equal(cancelled.status, 200);
  assert.equal(cancelled.body.status, 'cancelled');
  assert.equal((await api('/api/subscriptions/missing/cancel', { method: 'POST' })).status, 404);
  assert.equal((await api('/api/subscriptions/missing/extend', { method: 'POST', body: '{}' })).status, 404);
});

test('webhook delivery: signed outgoing call, retries, content and idempotent retry', async () => {
  const received: { headers: IncomingMessage['headers']; raw: string; body: any }[] = [];
  let mode: 'ok' | 'fail' = 'fail';
  const target: Server = createServer((req: IncomingMessage, res: ServerResponse) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      received.push({ headers: req.headers, raw, body: JSON.parse(raw) });
      if (mode === 'fail') {
        res.writeHead(500, { 'Content-Type': 'text/plain' });
        res.end('provisioner down');
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ content: 'API-KEY-123' }));
    });
  });
  target.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => target.once('listening', () => resolve()));
  const targetPort = (target.address() as AddressInfo).port;
  try {
    const created = await createProductApi({
      name: 'API Access',
      category: 'Plans',
      priceCents: 900,
      fulfillment: 'webhook',
      saleType: 'one_time',
      webhookUrl: `http://127.0.0.1:${targetPort}/provision`,
      webhookSecret: 'top-secret',
    });
    assert.equal(created.status, 201);
    const productId = created.body.id as string;

    const failed = await api('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        customerName: 'Hook Buyer',
        customerEmail: 'hook@example.com',
        items: [{ productId, quantity: 1 }],
      }),
    });
    assert.equal(failed.status, 201);
    assert.equal(failed.body.items[0].deliveryStatus, 'failed');
    assert.match(failed.body.items[0].deliveryError, /HTTP 500/);
    assert.equal(received.length, 3);

    mode = 'ok';
    const delivered = await api(`/api/orders/${failed.body.id}/deliver`, { method: 'POST' });
    assert.equal(delivered.status, 200);
    assert.equal(delivered.body.items[0].deliveryStatus, 'delivered');
    assert.equal(delivered.body.items[0].deliveredContent, 'API-KEY-123');
    assert.equal(received.length, 4);

    const last = received[received.length - 1]!;
    const expectedSignature = `sha256=${createHmac('sha256', 'top-secret').update(last.raw).digest('hex')}`;
    assert.equal(last.headers['x-clenz-signature'], expectedSignature);
    assert.equal(last.headers['x-clenz-event'], 'order.paid');
    assert.equal(last.headers['idempotency-key'], `order:${failed.body.id}:item:${failed.body.items[0].id}`);
    assert.equal(last.body.event, 'order.paid');
    assert.equal(last.body.order.number, failed.body.number);
    assert.equal(last.body.product.id, productId);
    assert.equal(last.body.item.quantity, 1);

    const again = await api(`/api/orders/${failed.body.id}/deliver`, { method: 'POST' });
    assert.equal(again.body.items[0].deliveredContent, 'API-KEY-123');
    assert.equal(received.length, 4);

    const instant = await api('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        customerName: 'Hook Buyer 2',
        customerEmail: 'hook2@example.com',
        items: [{ productId, quantity: 1 }],
      }),
    });
    assert.equal(instant.body.items[0].deliveryStatus, 'delivered');
    assert.equal(instant.body.items[0].deliveredContent, 'API-KEY-123');
    assert.equal(received.length, 5);
  } finally {
    await new Promise<void>((resolve) => target.close(() => resolve()));
  }
});

test('order lifecycle: pending, mark paid, refunds, validation', async () => {
  const created = await createProductApi({
    name: 'Lifetime Key',
    category: 'Licenses',
    priceCents: 2000,
    fulfillment: 'license',
    saleType: 'one_time',
    licensePrefix: 'LIFE',
  });
  const productId = created.body.id as string;
  const licensesBefore = ((await api('/api/licenses')).body as any[]).length;

  const pending = await api('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      customerName: 'Pending Buyer',
      customerEmail: 'pending@example.com',
      status: 'pending',
      items: [{ productId, quantity: 1 }],
    }),
  });
  assert.equal(pending.status, 201);
  assert.equal(pending.body.status, 'pending');
  assert.equal(pending.body.items[0].deliveryStatus, 'pending');
  assert.equal(((await api('/api/licenses')).body as any[]).length, licensesBefore);
  assert.equal((await api(`/api/orders/${pending.body.id}/deliver`, { method: 'POST' })).status, 400);

  const paid = await api(`/api/orders/${pending.body.id}`, {
    method: 'PATCH',
    body: JSON.stringify({ status: 'paid' }),
  });
  assert.equal(paid.status, 200);
  assert.equal(paid.body.items[0].deliveryStatus, 'delivered');
  assert.match(paid.body.items[0].deliveredContent, /^LIFE-/);
  const lifetime = ((await api('/api/licenses')).body as any[]).find((license) => license.key === paid.body.items[0].deliveredContent);
  assert.equal(lifetime.expiresAt, null);
  assert.equal(lifetime.status, 'active');

  const refunded = await api(`/api/orders/${pending.body.id}`, {
    method: 'PATCH',
    body: JSON.stringify({ status: 'refunded' }),
  });
  assert.equal(refunded.status, 200);
  assert.equal(
    ((await api('/api/licenses')).body as any[]).find((license) => license.id === lifetime.id).status,
    'revoked',
  );

  assert.equal((await api(`/api/orders/${pending.body.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'bogus' }) })).status, 400);
  assert.equal((await api('/api/orders/does-not-exist', { method: 'PATCH', body: JSON.stringify({ status: 'paid' }) })).status, 404);
  assert.equal((await api('/api/orders/does-not-exist/deliver', { method: 'POST' })).status, 404);

  assert.equal(
    (await api('/api/orders', { method: 'POST', body: JSON.stringify({ customerName: 'X', customerEmail: 'bad', items: [{ productId, quantity: 1 }] }) })).status,
    400,
  );
  assert.equal(
    (await api('/api/orders', { method: 'POST', body: JSON.stringify({ customerName: 'X', customerEmail: 'x@example.com', items: [] }) })).status,
    400,
  );
  assert.equal(
    (await api('/api/orders', { method: 'POST', body: JSON.stringify({ customerName: 'X', customerEmail: 'x@example.com', items: [{ productId: 'missing', quantity: 1 }] }) })).status,
    400,
  );
  assert.equal(
    (await api('/api/orders', { method: 'POST', body: JSON.stringify({ customerName: 'X', customerEmail: 'x@example.com', items: [{ productId, quantity: 0 }] }) })).status,
    400,
  );
});

test('incoming order webhook: HMAC check, idempotency and delivery', async () => {
  const created = await createProductApi({ name: 'Hook Stock', category: 'Claims', priceCents: 700 });
  const productId = created.body.id as string;
  await api(`/api/products/${productId}/stock-items`, {
    method: 'POST',
    body: JSON.stringify({ items: ['hook-token-1', 'hook-token-2', 'hook-token-3'] }),
  });

  const previousSecret = process.env.ORDER_WEBHOOK_SECRET;
  try {
    delete process.env.ORDER_WEBHOOK_SECRET;
    const unconfigured = await fetch(`${base}/api/hooks/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ eventId: 'evt-0' }),
    });
    assert.equal(unconfigured.status, 503);

    process.env.ORDER_WEBHOOK_SECRET = 'hook-secret';
    const send = async (payload: Record<string, unknown>, signature?: string) => {
      const raw = JSON.stringify(payload);
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const sig = signature ?? `sha256=${createHmac('sha256', 'hook-secret').update(raw).digest('hex')}`;
      if (sig) headers['X-Clenz-Signature'] = sig;
      const response = await fetch(`${base}/api/hooks/orders`, { method: 'POST', headers, body: raw });
      return { status: response.status, body: (await response.json()) as any };
    };

    const payload = {
      eventId: 'evt-1',
      type: 'order.paid' as const,
      customerName: 'Webhook Buyer',
      customerEmail: 'webhook-buyer@example.com',
      items: [{ productId, quantity: 1 }],
    };
    const unsigned = await send(payload, '');
    assert.equal(unsigned.status, 401);
    const wrongSig = await send(payload, `sha256=${'0'.repeat(64)}`);
    assert.equal(wrongSig.status, 401);

    const ordersBefore = ((await api('/api/orders')).body as any[]).length;
    const first = await send(payload);
    assert.equal(first.status, 201);
    assert.equal(first.body.ok, true);
    assert.equal(first.body.order.source, 'webhook');
    assert.equal(first.body.order.status, 'paid');
    assert.equal(first.body.order.items[0].deliveryStatus, 'delivered');
    assert.equal(first.body.order.items[0].deliveredContent, 'hook-token-1');
    assert.equal(((await api('/api/orders')).body as any[]).length, ordersBefore + 1);

    const duplicate = await send(payload);
    assert.equal(duplicate.status, 200);
    assert.equal(duplicate.body.duplicate, true);
    assert.equal(((await api('/api/orders')).body as any[]).length, ordersBefore + 1);

    const badProduct = await send({ ...payload, eventId: 'evt-2', items: [{ productId: 'missing', quantity: 1 }] });
    assert.equal(badProduct.status, 400);
    const fixed = await send({ ...payload, eventId: 'evt-2' });
    assert.equal(fixed.status, 201);
    assert.equal(fixed.body.order.items[0].deliveredContent, 'hook-token-2');

    const invalidBody = await send({ eventId: 'evt-3', customerName: '', customerEmail: 'nope', items: [] });
    assert.equal(invalidBody.status, 400);
  } finally {
    if (previousSecret === undefined) delete process.env.ORDER_WEBHOOK_SECRET;
    else process.env.ORDER_WEBHOOK_SECRET = previousSecret;
  }
});

test('settings: store defaults, update, payment method CRUD and validation', async () => {
  const initial = await api('/api/settings');
  assert.equal(initial.status, 200);
  assert.equal(initial.body.store.name, 'Clenz Store');
  assert.equal(initial.body.store.lowStockThreshold, 8);
  const defaults = initial.body.payments as any[];
  assert.equal(defaults.length, 2);
  assert.deepEqual(
    defaults.map((method) => method.id),
    ['cards', 'crypto'],
  );
  const cards = defaults.find((method) => method.id === 'cards');
  assert.equal(cards.label, 'Cards');
  assert.equal(cards.icon, 'stripe');
  assert.equal(cards.enabled, true);
  assert.equal(cards.builtin, true);
  const crypto = defaults.find((method) => method.id === 'crypto');
  assert.equal(crypto.label, 'Crypto');
  assert.equal(crypto.icon, 'btc');

  const badStore = await api('/api/settings/store', {
    method: 'PUT',
    body: JSON.stringify({ name: '', domain: 'x', supportEmail: 'nope', lowStockThreshold: 0 }),
  });
  assert.equal(badStore.status, 400);

  const savedStore = await api('/api/settings/store', {
    method: 'PUT',
    body: JSON.stringify({ name: 'My Store', domain: 'shop.example.com', supportEmail: 'help@example.com', lowStockThreshold: 4 }),
  });
  assert.equal(savedStore.status, 200);
  assert.equal(savedStore.body.store.name, 'My Store');
  assert.equal(savedStore.body.store.lowStockThreshold, 4);
  assert.equal((await api('/api/settings')).body.store.domain, 'shop.example.com');

  const added = await api('/api/settings/payments', {
    method: 'POST',
    body: JSON.stringify({ label: 'Revolut', icon: 'revolut', details: 'Send to @kwert' }),
  });
  assert.equal(added.status, 201);
  const revolut = (added.body.payments as any[]).find((method) => method.id === 'revolut');
  assert.ok(revolut);
  assert.equal(revolut.label, 'Revolut');
  assert.equal(revolut.icon, 'revolut');
  assert.equal(revolut.enabled, true);
  assert.equal(revolut.builtin, false);
  assert.equal(revolut.details, 'Send to @kwert');

  const duplicate = await api('/api/settings/payments', {
    method: 'POST',
    body: JSON.stringify({ label: 'Revolut', icon: 'visa' }),
  });
  assert.equal(duplicate.status, 201);
  assert.ok((duplicate.body.payments as any[]).some((method) => method.id === 'revolut-2'));

  assert.equal(
    (await api('/api/settings/payments', { method: 'POST', body: JSON.stringify({ label: 'X', icon: 'nope' }) })).status,
    400,
  );
  assert.equal(
    (await api('/api/settings/payments', { method: 'POST', body: JSON.stringify({ label: '', icon: 'visa' }) })).status,
    400,
  );

  const patched = await api('/api/settings/payments/revolut', {
    method: 'PATCH',
    body: JSON.stringify({ label: 'Revolut Pay', enabled: false, details: 'Pay link: https://example.com/pay' }),
  });
  assert.equal(patched.status, 200);
  const patchedRevolut = (patched.body.payments as any[]).find((method) => method.id === 'revolut');
  assert.equal(patchedRevolut.label, 'Revolut Pay');
  assert.equal(patchedRevolut.enabled, false);
  assert.equal(patchedRevolut.details, 'Pay link: https://example.com/pay');
  assert.equal((await api('/api/settings/payments/revolut', { method: 'PATCH', body: JSON.stringify({}) })).status, 400);
  assert.equal((await api('/api/settings/payments/missing', { method: 'PATCH', body: JSON.stringify({ label: 'X' }) })).status, 404);

  const builtinDelete = await api('/api/settings/payments/cards', { method: 'DELETE' });
  assert.equal(builtinDelete.status, 409);
  assert.equal(builtinDelete.body.error, 'builtin_method');

  const deleted = await api('/api/settings/payments/revolut', { method: 'DELETE' });
  assert.equal(deleted.status, 200);
  assert.equal((deleted.body.payments as any[]).some((method) => method.id === 'revolut'), false);
  assert.equal((await api('/api/settings/payments/revolut', { method: 'DELETE' })).status, 404);
  assert.equal((await api('/api/settings/payments/revolut-2', { method: 'DELETE' })).status, 200);

  // Overview low-stock alerts follow the configured threshold.
  const thresholdProduct = await createProductApi({ name: 'Threshold Stock', category: 'Claims', priceCents: 100 });
  await api(`/api/products/${thresholdProduct.body.id}/stock-items`, {
    method: 'POST',
    body: JSON.stringify({ items: ['s1', 's2', 's3', 's4', 's5'] }),
  });
  const lowWithFour = (await api('/api/overview')).body.lowStock as any[];
  assert.equal(lowWithFour.some((item) => item.name === 'Threshold Stock'), false);
  await api('/api/settings/store', {
    method: 'PUT',
    body: JSON.stringify({ name: 'Clenz Store', domain: 'clenz.cc', supportEmail: '', lowStockThreshold: 8 }),
  });
  const lowWithEight = (await api('/api/overview')).body.lowStock as any[];
  assert.equal(lowWithEight.some((item) => item.name === 'Threshold Stock'), true);
  await api(`/api/products/${thresholdProduct.body.id}`, { method: 'DELETE' });
});

test('payment gateways: Stripe keys and crypto coins with xpub', async () => {
  const initial = (await api('/api/settings')).body;
  assert.equal(initial.gateways.stripe.enabled, true);
  assert.equal(initial.gateways.stripe.publishableKey, '');
  assert.equal(initial.gateways.stripe.secretKey, '');
  assert.equal(initial.gateways.stripe.webhookSecret, '');
  assert.equal(initial.gateways.crypto.enabled, true);
  assert.deepEqual(
    initial.gateways.crypto.coins.map((coin: any) => coin.id),
    ['btc', 'eth', 'usdt', 'sol', 'ltc'],
  );
  const btcDefault = initial.gateways.crypto.coins.find((coin: any) => coin.id === 'btc');
  assert.equal(btcDefault.enabled, true);
  assert.equal(btcDefault.xpub, '');
  assert.equal(btcDefault.label, 'Bitcoin');

  const badStripe = await api('/api/settings/gateways/stripe', {
    method: 'PUT',
    body: JSON.stringify({ enabled: true, publishableKey: 'x'.repeat(300), secretKey: '', webhookSecret: '' }),
  });
  assert.equal(badStripe.status, 400);
  assert.equal(
    (await api('/api/settings/gateways/stripe', { method: 'PUT', body: JSON.stringify({ publishableKey: 'pk' }) })).status,
    400,
  );

  const stripe = await api('/api/settings/gateways/stripe', {
    method: 'PUT',
    body: JSON.stringify({ enabled: true, publishableKey: 'pk_test_123', secretKey: 'sk_test_456', webhookSecret: 'whsec_789' }),
  });
  assert.equal(stripe.status, 200);
  assert.equal(stripe.body.gateways.stripe.publishableKey, 'pk_test_123');
  assert.equal(stripe.body.gateways.stripe.secretKey, 'sk_test_456');
  assert.equal(stripe.body.gateways.stripe.webhookSecret, 'whsec_789');
  assert.equal((await api('/api/settings')).body.gateways.stripe.webhookSecret, 'whsec_789');

  const badCrypto = await api('/api/settings/gateways/crypto', {
    method: 'PUT',
    body: JSON.stringify({ enabled: true, coins: [{ id: 'doge', enabled: true, xpub: 'x' }] }),
  });
  assert.equal(badCrypto.status, 400);
  assert.equal(
    (
      await api('/api/settings/gateways/crypto', {
        method: 'PUT',
        body: JSON.stringify({ enabled: true, coins: [{ id: 'btc', enabled: true, xpub: 'x'.repeat(300) }] }),
      })
    ).status,
    400,
  );

  const crypto = await api('/api/settings/gateways/crypto', {
    method: 'PUT',
    body: JSON.stringify({
      enabled: true,
      coins: [
        { id: 'btc', enabled: true, xpub: 'xpub6CUGRUonZSQ4TWtTMmzXdrXDtypWKiKrhko4egpiMZbpiaQL2jkwSB1icqYh2cfDfVxdx4df189oLKnC5fSwqPfgyP3hooxujYzAu3fDVmz' },
        { id: 'eth', enabled: true, xpub: '0xAbC0000000000000000000000000000000000001' },
        { id: 'usdt', enabled: false, xpub: '' },
        { id: 'sol', enabled: true, xpub: 'So11111111111111111111111111111111111111112' },
        { id: 'ltc', enabled: false, xpub: '' },
      ],
    }),
  });
  assert.equal(crypto.status, 200);
  const savedCoins = crypto.body.gateways.crypto.coins as any[];
  assert.equal(savedCoins.find((coin) => coin.id === 'btc').xpub.startsWith('xpub6'), true);
  assert.equal(savedCoins.find((coin) => coin.id === 'sol').enabled, true);
  assert.equal(savedCoins.find((coin) => coin.id === 'usdt').enabled, false);
  assert.equal(savedCoins.find((coin) => coin.id === 'btc').label, 'Bitcoin');
  const fetchedCoins = (await api('/api/settings')).body.gateways.crypto.coins as any[];
  assert.equal(fetchedCoins.find((coin) => coin.id === 'eth').xpub, '0xAbC0000000000000000000000000000000000001');

  // Restore defaults so later tests run against clean settings.
  await api('/api/settings/gateways/stripe', {
    method: 'PUT',
    body: JSON.stringify({ enabled: true, publishableKey: '', secretKey: '', webhookSecret: '' }),
  });
  const restored = await api('/api/settings/gateways/crypto', {
    method: 'PUT',
    body: JSON.stringify({
      enabled: true,
      coins: [
        { id: 'btc', enabled: true, xpub: '' },
        { id: 'eth', enabled: true, xpub: '' },
        { id: 'usdt', enabled: true, xpub: '' },
        { id: 'sol', enabled: false, xpub: '' },
        { id: 'ltc', enabled: false, xpub: '' },
      ],
    }),
  });
  assert.equal((restored.body.gateways.crypto.coins as any[]).find((coin) => coin.id === 'btc').xpub, '');
});

test('notifications: Discord/Telegram admin + customer messages, low stock and renewal reminders', async () => {
  const discordRequests: { path: string; auth: string; body: any }[] = [];
  const telegramRequests: { path: string; body: any }[] = [];
  const fakeDiscord = createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      const path = req.url ?? '';
      let body: any = null;
      try {
        body = raw ? JSON.parse(raw) : null;
      } catch {
        body = raw;
      }
      discordRequests.push({ path, auth: String(req.headers.authorization ?? ''), body });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(path.includes('/users/@me/channels') ? { id: 'dm-channel-1' } : { id: 'msg-1' }));
    });
  });
  const fakeTelegram = createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      let body: any = null;
      try {
        body = raw ? JSON.parse(raw) : null;
      } catch {
        body = raw;
      }
      telegramRequests.push({ path: req.url ?? '', body });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, result: { message_id: 1 } }));
    });
  });
  fakeDiscord.listen(0, '127.0.0.1');
  fakeTelegram.listen(0, '127.0.0.1');
  await Promise.all([
    new Promise<void>((resolve) => fakeDiscord.once('listening', () => resolve())),
    new Promise<void>((resolve) => fakeTelegram.once('listening', () => resolve())),
  ]);
  const discordPort = (fakeDiscord.address() as AddressInfo).port;
  const telegramPort = (fakeTelegram.address() as AddressInfo).port;
  const previousDiscordBase = process.env.DISCORD_API_BASE;
  const previousTelegramBase = process.env.TELEGRAM_API_BASE;
  process.env.DISCORD_API_BASE = `http://127.0.0.1:${discordPort}`;
  process.env.TELEGRAM_API_BASE = `http://127.0.0.1:${telegramPort}`;

  try {
    const defaults = (await api('/api/settings')).body.notifications;
    assert.equal(defaults.discordEnabled, false);
    assert.equal(defaults.telegramEnabled, false);
    assert.equal(defaults.notifyOrders, true);
    assert.equal(defaults.renewalReminderDays, 3);

    const unconfigured = await api('/api/notifications/test', {
      method: 'POST',
      body: JSON.stringify({ channel: 'discord' }),
    });
    assert.equal(unconfigured.status, 200);
    assert.equal(unconfigured.body.ok, false);
    assert.match(unconfigured.body.error, /required/i);

    const settingsInput = {
      discordEnabled: true,
      discordBotToken: 'discord-token',
      discordChannelId: 'chan-1',
      telegramEnabled: true,
      telegramBotToken: 'tg-token',
      telegramChatId: '999',
      notifyOrders: true,
      notifyLowStock: true,
      notifyDeliveries: true,
      notifyCustomers: true,
      renewalReminders: true,
      renewalReminderDays: 5,
    };
    const saved = await api('/api/settings/notifications', { method: 'PUT', body: JSON.stringify(settingsInput) });
    assert.equal(saved.status, 200);
    assert.equal(saved.body.notifications.discordEnabled, true);
    assert.equal(saved.body.notifications.telegramChatId, '999');
    assert.equal(
      (await api('/api/settings/notifications', { method: 'PUT', body: JSON.stringify({ ...settingsInput, renewalReminderDays: 0 }) }))
        .status,
      400,
    );
    assert.equal(
      (await api('/api/settings/notifications', { method: 'PUT', body: JSON.stringify({ ...settingsInput, discordEnabled: 'yes' }) }))
        .status,
      400,
    );

    const testDiscord = await api('/api/notifications/test', { method: 'POST', body: JSON.stringify({ channel: 'discord' }) });
    assert.equal(testDiscord.body.ok, true);
    const testTelegram = await api('/api/notifications/test', { method: 'POST', body: JSON.stringify({ channel: 'telegram' }) });
    assert.equal(testTelegram.body.ok, true);
    const adminDiscordPost = discordRequests.find((request) => request.path === '/channels/chan-1/messages');
    assert.equal(adminDiscordPost?.auth, 'Bot discord-token');
    assert.match(String(adminDiscordPost?.body.content), /test notification/i);
    const adminTelegramPost = telegramRequests.find((request) => request.path === '/bottg-token/sendMessage');
    assert.equal(adminTelegramPost?.body.chat_id, '999');
    assert.match(String(adminTelegramPost?.body.text), /test notification/i);

    // Stock product with 5 items (threshold 8) -> low stock alert for it once.
    const stockProduct = await createProductApi({ name: 'Notify Stock', category: 'Claims', priceCents: 500 });
    const stockId = stockProduct.body.id as string;
    await api(`/api/products/${stockId}/stock-items`, {
      method: 'POST',
      body: JSON.stringify({ items: ['n1', 'n2', 'n3', 'n4', 'n5'] }),
    });
    await flushNotifications();
    const lowStockAlerts = () =>
      discordRequests.filter((request) => request.path === '/channels/chan-1/messages' && String(request.body?.content).includes('Low stock: Notify Stock'));
    assert.equal(lowStockAlerts().length, 1);
    assert.ok(
      telegramRequests.some(
        (request) => request.body?.chat_id === '999' && String(request.body?.text).includes('Low stock: Notify Stock'),
      ),
    );

    // Paid order with both customer contacts -> admin notification + customer DMs.
    const order = await api('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        customerName: 'Notify Buyer',
        customerEmail: 'notify@example.com',
        paymentMethod: 'cards',
        status: 'paid',
        customerDiscordId: '111222333',
        customerTelegramId: '444555',
        items: [{ productId: stockId, quantity: 2 }],
      }),
    });
    assert.equal(order.status, 201);
    assert.equal(order.body.customerDiscordId, '111222333');
    assert.equal(order.body.customerTelegramId, '444555');
    await flushNotifications();
    assert.ok(
      discordRequests.some(
        (request) => request.path === '/channels/dm-channel-1/messages' && /payment received/i.test(String(request.body?.content)),
      ),
    );
    assert.ok(
      discordRequests.some(
        (request) =>
          request.path === '/users/@me/channels' && request.body?.recipient_id === '111222333',
      ),
    );
    assert.ok(
      discordRequests.some(
        (request) =>
          request.path === '/channels/chan-1/messages' && /New paid order\s+[—–-]\s+PLUG-/.test(String(request.body?.content)),
      ),
    );
    assert.ok(
      telegramRequests.some(
        (request) => request.body?.chat_id === '444555' && /payment received/i.test(String(request.body?.text)),
      ),
    );

    // Remaining 3 units still low -> no duplicate low-stock alert; selling them triggers out-of-stock alert.
    const order2 = await api('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        customerName: 'Notify Buyer',
        customerEmail: 'notify@example.com',
        paymentMethod: 'crypto',
        status: 'paid',
        items: [{ productId: stockId, quantity: 3 }],
      }),
    });
    assert.equal(order2.status, 201);
    await flushNotifications();
    assert.equal(lowStockAlerts().length, 1);
    assert.ok(
      discordRequests.some(
        (request) => request.path === '/channels/chan-1/messages' && String(request.body?.content).includes('Out of stock: Notify Stock'),
      ),
    );

    // Failed delivery alert (empty stock).
    const failedOrder = await api('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        customerName: 'Notify Buyer',
        customerEmail: 'notify@example.com',
        paymentMethod: 'crypto',
        status: 'paid',
        items: [{ productId: stockId, quantity: 1 }],
      }),
    });
    assert.equal(failedOrder.body.items[0].deliveryStatus, 'failed');
    await flushNotifications();
    assert.ok(
      discordRequests.some(
        (request) =>
          request.path === '/channels/chan-1/messages' &&
          String(request.body?.content).includes('Delivery failed') &&
          String(request.body?.content).includes('Not enough stock'),
      ),
    );

    // Subscription license (2-day duration) + pending -> paid: admin payment + customer DM; reminder once.
    const licenseProduct = await createProductApi({
      name: 'Notify License',
      category: 'Licenses',
      priceCents: 900,
      fulfillment: 'license',
      saleType: 'subscription',
      durationDays: 2,
      licensePrefix: 'NTF',
    });
    assert.equal(licenseProduct.status, 201);
    const pending = await api('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        customerName: 'Pending Notify',
        customerEmail: 'pending-notify@example.com',
        paymentMethod: 'cards',
        status: 'pending',
        customerTelegramId: '777888',
        items: [{ productId: licenseProduct.body.id, quantity: 1 }],
      }),
    });
    assert.equal(pending.status, 201);
    assert.equal(pending.body.items[0].deliveryStatus, 'pending');
    await flushNotifications();
    assert.ok(
      !telegramRequests.some((request) => request.body?.chat_id === '777888'),
      'pending order must not notify customer about payment',
    );
    const paid = await api(`/api/orders/${pending.body.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'paid' }),
    });
    assert.equal(paid.status, 200);
    await flushNotifications();
    assert.ok(
      discordRequests.some(
        (request) => request.path === '/channels/chan-1/messages' && String(request.body?.content).includes('Payment received'),
      ),
    );
    assert.ok(
      telegramRequests.some(
        (request) => request.body?.chat_id === '777888' && /payment received/i.test(String(request.body?.text)),
      ),
    );

    const firstReminder = await api('/api/notifications/run-reminders', { method: 'POST' });
    assert.equal(firstReminder.status, 200);
    assert.equal(firstReminder.body.checked, 1);
    assert.equal(firstReminder.body.reminded, 1);
    await flushNotifications();
    assert.ok(
      discordRequests.some(
        (request) =>
          request.path === '/channels/chan-1/messages' &&
          String(request.body?.content).includes('Subscription renewals coming up') &&
          String(request.body?.content).includes('Notify License'),
      ),
    );
    assert.ok(
      telegramRequests.some(
        (request) =>
          request.body?.chat_id === '777888' && /subscription ends in 2 days/i.test(String(request.body?.text)),
      ),
    );
    const secondReminder = await api('/api/notifications/run-reminders', { method: 'POST' });
    assert.equal(secondReminder.body.reminded, 0);

    const log = await api('/api/notifications/log?limit=20');
    assert.equal(log.status, 200);
    assert.ok(Array.isArray(log.body) && log.body.length > 0);
    assert.ok(log.body.some((entry: any) => entry.channel === 'discord' && entry.audience === 'customer' && entry.ok === true));
    assert.ok(log.body.some((entry: any) => entry.channel === 'telegram' && entry.event === 'renewal_reminder' && entry.ok === true));

    await flushNotifications();
    await api(`/api/products/${stockId}`, { method: 'DELETE' });
    await api(`/api/products/${licenseProduct.body.id}`, { method: 'DELETE' });
  } finally {
    await flushNotifications();
    await api('/api/settings/notifications', {
      method: 'PUT',
      body: JSON.stringify({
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
      }),
    });
    if (previousDiscordBase === undefined) delete process.env.DISCORD_API_BASE;
    else process.env.DISCORD_API_BASE = previousDiscordBase;
    if (previousTelegramBase === undefined) delete process.env.TELEGRAM_API_BASE;
    else process.env.TELEGRAM_API_BASE = previousTelegramBase;
    await new Promise<void>((resolve) => fakeDiscord.close(() => resolve()));
    await new Promise<void>((resolve) => fakeTelegram.close(() => resolve()));
  }
});

test('public storefront: products, Stripe card checkout + webhook, crypto checkout', async () => {
  const stripeRequests: { method: string; path: string; auth: string; body: string }[] = [];
  const fakeStripe = createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      const method = req.method ?? '';
      stripeRequests.push({ method, path: req.url ?? '', auth: String(req.headers.authorization ?? ''), body: raw });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      if (method === 'GET' && (req.url ?? '').startsWith('/v1/payment_intents/')) {
        res.end(JSON.stringify({ id: 'pi_test_123', status: 'succeeded', amount: 1299, currency: 'eur' }));
      } else {
        res.end(JSON.stringify({ id: 'pi_test_123', client_secret: 'pi_test_123_secret_abc' }));
      }
    });
  });
  fakeStripe.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => fakeStripe.once('listening', () => resolve()));
  const stripePort = (fakeStripe.address() as AddressInfo).port;
  const previousBase = process.env.STRIPE_API_BASE;
  process.env.STRIPE_API_BASE = `http://127.0.0.1:${stripePort}`;
  const originalGateways = (await api('/api/settings')).body.gateways;

  try {
    await api('/api/settings/gateways/stripe', {
      method: 'PUT',
      body: JSON.stringify({ enabled: true, publishableKey: 'pk_test_public', secretKey: 'sk_test_public', webhookSecret: 'whsec_public' }),
    });
    await api('/api/settings/gateways/crypto', {
      method: 'PUT',
      body: JSON.stringify({
        enabled: true,
        coins: [
          { id: 'btc', enabled: true, xpub: 'bc1qpublicaddress' },
          { id: 'eth', enabled: false, xpub: '' },
          { id: 'usdt', enabled: false, xpub: '' },
          { id: 'sol', enabled: false, xpub: '' },
          { id: 'ltc', enabled: false, xpub: '' },
        ],
      }),
    });

    const product = await createProductApi({
      name: 'Public Stock',
      category: 'Claims',
      priceCents: 1299,
      imageUrl: '/img/products/accounts.webp',
    });
    const productId = product.body.id as string;
    await api(`/api/products/${productId}/stock-items`, {
      method: 'POST',
      body: JSON.stringify({ items: ['pub-delivery-1', 'pub-delivery-2'] }),
    });

    const config = await api('/api/public/config');
    assert.equal(config.status, 200);
    assert.equal(config.body.cards.ready, true);
    assert.equal(config.body.cards.publishableKey, 'pk_test_public');
    assert.equal(config.body.crypto.ready, true);
    assert.ok(config.body.crypto.coins.some((coin: any) => coin.id === 'btc' && coin.address === 'bc1qpublicaddress'));

    const publicProducts = (await api('/api/public/products')).body as any[];
    const listed = publicProducts.find((item) => item.id === productId);
    assert.ok(listed);
    assert.equal(listed.priceCents, 1299);
    assert.equal(listed.available, true);
    assert.equal(listed.stock, 2);
    assert.equal((await api(`/api/public/products/${productId}`)).status, 200);
    assert.equal((await api('/api/public/products/missing')).status, 404);

    assert.equal(
      (await api('/api/public/checkout', { method: 'POST', body: JSON.stringify({ productId, quantity: 5, customerName: 'A', customerEmail: 'a@example.com', paymentMethod: 'crypto' }) })).status,
      400,
    );
    assert.equal(
      (await api('/api/public/checkout', { method: 'POST', body: JSON.stringify({ productId, quantity: 1, customerName: '', customerEmail: 'bad', paymentMethod: 'crypto' }) })).status,
      400,
    );

    const cardCheckout = await api('/api/public/checkout', {
      method: 'POST',
      headers: { Origin: 'http://localhost:5173' },
      body: JSON.stringify({ productId, quantity: 1, customerName: 'Public Buyer', customerEmail: 'public@example.com', paymentMethod: 'cards' }),
    });
    assert.equal(cardCheckout.status, 201);
    const cardCode = cardCheckout.body.order.code as string;
    assert.match(cardCode, /^PLUG-[A-Z0-9]{5}-[A-Z0-9]{5}$/);
    assert.equal(cardCheckout.body.order.status, 'pending');
    assert.equal(cardCheckout.body.order.paymentUrl, '');
    assert.equal(cardCheckout.body.order.paymentClientSecret, 'pi_test_123_secret_abc');
    assert.equal(cardCheckout.body.order.delivered, false);
    assert.equal(stripeRequests.length, 1);
    assert.equal(stripeRequests[0]!.auth, 'Bearer sk_test_public');
    assert.equal(stripeRequests[0]!.path, '/v1/payment_intents');
    const stripeBody = new URLSearchParams(stripeRequests[0]!.body);
    assert.equal(stripeBody.get('amount'), '1299');
    assert.equal(stripeBody.get('currency'), 'eur');
    assert.equal(stripeBody.get('automatic_payment_methods[enabled]'), 'true');
    assert.equal(stripeBody.get('receipt_email'), 'public@example.com');
    assert.equal(stripeBody.get('metadata[order_code]'), cardCode);
    assert.equal(stripeBody.get('description'), `Order ${cardCode}`);
    assert.equal(stripeBody.get('ui_mode'), null);

    const eventPayload = JSON.stringify({
      id: 'evt_public_1',
      type: 'payment_intent.succeeded',
      data: { object: { id: 'pi_test_123', metadata: { order_code: cardCode } } },
    });
    const badHook = await fetch(`${base}/api/webhooks/stripe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Stripe-Signature': 't=123,v1=deadbeef' },
      body: eventPayload,
    });
    assert.equal(badHook.status, 400);
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = `t=${timestamp},v1=${createHmac('sha256', 'whsec_public').update(`${timestamp}.${eventPayload}`).digest('hex')}`;
    const goodHook = await fetch(`${base}/api/webhooks/stripe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Stripe-Signature': signature },
      body: eventPayload,
    });
    assert.equal(goodHook.status, 200);
    assert.equal((await goodHook.json()).received, true);
    const duplicateHook = await fetch(`${base}/api/webhooks/stripe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Stripe-Signature': signature },
      body: eventPayload,
    });
    assert.equal((await duplicateHook.json()).duplicate, true);

    const paidPublic = (await api(`/api/public/orders/${cardCode.toLowerCase()}`)).body;
    assert.equal(paidPublic.status, 'paid');
    assert.equal(paidPublic.delivered, true);
    assert.equal(paidPublic.items[0].deliveredContent, 'pub-delivery-1');
    assert.equal((await api(`/api/products/${productId}`)).body.stock, 1);

    const cryptoCheckout = await api('/api/public/checkout', {
      method: 'POST',
      body: JSON.stringify({ productId, quantity: 1, customerName: 'Crypto Buyer', customerEmail: 'crypto-public@example.com', paymentMethod: 'crypto' }),
    });
    assert.equal(cryptoCheckout.status, 201);
    const cryptoCode = cryptoCheckout.body.order.code as string;
    assert.equal(cryptoCheckout.body.order.status, 'pending');
    assert.equal(cryptoCheckout.body.order.paymentUrl, '');
    assert.equal(cryptoCheckout.body.order.crypto.length, 1);
    assert.equal(cryptoCheckout.body.order.crypto[0].symbol, 'BTC');
    assert.equal(cryptoCheckout.body.order.crypto[0].address, 'bc1qpublicaddress');
    assert.equal(cryptoCheckout.body.order.items[0].deliveredContent, '');
    const adminOrder = ((await api('/api/orders')).body as any[]).find((order) => order.publicCode === cryptoCode);
    assert.ok(adminOrder);
    assert.equal(adminOrder.paymentMethod, 'crypto');
    await api(`/api/orders/${adminOrder.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'paid' }) });
    const deliveredCrypto = (await api(`/api/public/orders/${cryptoCode}`)).body;
    assert.equal(deliveredCrypto.status, 'paid');
    assert.equal(deliveredCrypto.delivered, true);
    assert.equal(deliveredCrypto.items[0].deliveredContent, 'pub-delivery-2');

    const syncProduct = await createProductApi({
      name: 'Public Sync',
      category: 'Claims',
      priceCents: 1299,
      imageUrl: '/img/products/accounts.webp',
    });
    const syncProductId = syncProduct.body.id as string;
    await api(`/api/products/${syncProductId}/stock-items`, {
      method: 'POST',
      body: JSON.stringify({ items: ['sync-delivery-1'] }),
    });
    const syncCheckout = await api('/api/public/checkout', {
      method: 'POST',
      body: JSON.stringify({
        productId: syncProductId,
        quantity: 1,
        customerName: 'Sync Buyer',
        customerEmail: 'sync@example.com',
        paymentMethod: 'cards',
      }),
    });
    assert.equal(syncCheckout.status, 201);
    const syncCode = syncCheckout.body.order.code as string;
    const syncResult = await api(`/api/public/orders/${syncCode}/sync`, { method: 'POST' });
    assert.equal(syncResult.status, 200);
    assert.equal(syncResult.body.status, 'paid');
    assert.equal(syncResult.body.delivered, true);
    assert.equal(syncResult.body.items[0].deliveredContent, 'sync-delivery-1');
    const syncGet = stripeRequests.find((request) => request.method === 'GET');
    assert.ok(syncGet);
    assert.equal(syncGet!.path, '/v1/payment_intents/pi_test_123');
    assert.equal(syncGet!.auth, 'Bearer sk_test_public');
    assert.equal((await api('/api/public/orders/PLUG-00000-00000')).status, 404);

    await api('/api/settings/gateways/stripe', {
      method: 'PUT',
      body: JSON.stringify({ enabled: false, publishableKey: '', secretKey: '', webhookSecret: '' }),
    });
    const disabledCards = await api('/api/public/checkout', {
      method: 'POST',
      body: JSON.stringify({ productId, quantity: 1, customerName: 'X', customerEmail: 'x@example.com', paymentMethod: 'cards' }),
    });
    assert.equal(disabledCards.status, 400);
  } finally {
    const products = (await api('/api/products')).body as any[];
    for (const item of products.filter((entry) => entry.name === 'Public Stock' || entry.name === 'Public Sync')) {
      await api(`/api/products/${item.id}`, { method: 'DELETE' });
    }
    await api('/api/settings/gateways/stripe', {
      method: 'PUT',
      body: JSON.stringify(originalGateways.stripe),
    });
    await api('/api/settings/gateways/crypto', {
      method: 'PUT',
      body: JSON.stringify({
        enabled: originalGateways.crypto.enabled,
        coins: originalGateways.crypto.coins.map((coin: any) => ({ id: coin.id, enabled: coin.enabled, xpub: coin.xpub })),
      }),
    });
    if (previousBase === undefined) delete process.env.STRIPE_API_BASE;
    else process.env.STRIPE_API_BASE = previousBase;
    await new Promise<void>((resolve) => fakeStripe.close(() => resolve()));
  }
});

test('filtering and unknown API routes', async () => {
  const licenses = await api('/api/products?q=license');
  assert.ok(licenses.body.length > 0);
  assert.ok(licenses.body.every((product: any) => /license/i.test(product.name + ' ' + product.description)));
  assert.equal((await api('/api/nope')).status, 404);
  assert.equal((await api('/api/products/missing-id')).status, 404);
  assert.equal((await api('/api/orders/missing-id')).status, 404);
  assert.equal((await api('/api/products/missing-id/stock-items')).status, 404);
  assert.equal((await api('/api/stock-items/missing-id', { method: 'DELETE' })).status, 404);
});

test('products persist in a database without reseeding', async () => {
  const dbName = 'clenz_test_persist';
  const first = await openDb({ uri: mongoUri, dbName, seed: false });
  const created = await createProduct(first, {
    name: 'Persisted Product',
    productId: 'persist-1',
    category: 'Claims',
    priceCents: 500,
    status: 'active',
    fulfillment: 'stock',
    saleType: 'one_time',
    durationDays: null,
    licensePrefix: 'CLNZ',
    webhookUrl: '',
    webhookSecret: '',
    description: '',
    imageUrl: '',
  });
  await first.close();

  const second = await openDb({ uri: mongoUri, dbName, seed: true });
  try {
    const list = await listProducts(second);
    assert.equal(list.length, 1);
    assert.equal(list[0]?.id, created.id);
    assert.equal(list[0]?.productId, 'persist-1');
  } finally {
    await second.dropDatabase();
    await second.close();
  }
});

test('vercel readiness: storefront cart pricing, multi-item orders, admin auth, cron reminders', async () => {
  const requests: { path: string; body: string }[] = [];
  const fakeStripe = createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      requests.push({ path: req.url ?? '', body: raw });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ id: 'pi_cart_1', client_secret: 'pi_cart_1_secret_xyz' }));
    });
  });
  await new Promise<void>((resolve) => fakeStripe.listen(0, '127.0.0.1', () => resolve()));
  const stripePort = (fakeStripe.address() as AddressInfo).port;
  const previousBase = process.env.STRIPE_API_BASE;
  const previousCron = process.env.CRON_SECRET;
  process.env.STRIPE_API_BASE = `http://127.0.0.1:${stripePort}`;
  delete process.env.CRON_SECRET;
  const originalGateways = (await api('/api/settings')).body.gateways;
  const productIds: string[] = [];

  try {
    await api('/api/settings/gateways/stripe', {
      method: 'PUT',
      body: JSON.stringify({ enabled: true, publishableKey: 'pk_cart', secretKey: 'sk_cart', webhookSecret: 'whsec_cart' }),
    });
    await api('/api/settings/gateways/crypto', {
      method: 'PUT',
      body: JSON.stringify({
        enabled: true,
        coins: [
          { id: 'btc', enabled: false, xpub: '' },
          { id: 'eth', enabled: false, xpub: '' },
          { id: 'usdt', enabled: false, xpub: '' },
          { id: 'sol', enabled: false, xpub: '' },
          { id: 'ltc', enabled: true, xpub: 'ltc1qcarttestaddress' },
        ],
      }),
    });

    const first = await createProductApi({ name: 'Cart Stock', category: 'Claims', priceCents: 1000, imageUrl: '/img/products/accounts.webp' });
    const second = await createProductApi({ name: 'Cart License', category: 'Licenses', priceCents: 250 });
    productIds.push(first.body.id, second.body.id);
    await api(`/api/products/${first.body.id}/stock-items`, {
      method: 'POST',
      body: JSON.stringify({ items: ['cart-item-1', 'cart-item-2'] }),
    });
    await api(`/api/products/${second.body.id}/stock-items`, {
      method: 'POST',
      body: JSON.stringify({ items: ['lic-item-1', 'lic-item-2', 'lic-item-3'] }),
    });

    // multi-item card checkout with storefront pricing: 1000 + 2*250 = 1500, promo -150, card fee +40 => 1390
    const cardOrder = await api('/api/public/checkout', {
      method: 'POST',
      body: JSON.stringify({
        items: [
          { productId: first.body.id, quantity: 1 },
          { productId: second.body.id, quantity: 2 },
        ],
        promoCode: 'BOOSTSPLUG10',
        pricing: 'storefront',
        customerName: 'Cart Buyer',
        customerEmail: 'cart@example.com',
        paymentMethod: 'cards',
      }),
    });
    assert.equal(cardOrder.status, 201);
    assert.equal(cardOrder.body.order.items.length, 2);
    assert.equal(cardOrder.body.order.subtotalCents, 1500);
    assert.equal(cardOrder.body.order.totalCents, 1390);
    assert.equal(cardOrder.body.order.paymentClientSecret, 'pi_cart_1_secret_xyz');
    const stripeBody = new URLSearchParams(requests[0]!.body);
    assert.equal(stripeBody.get('amount'), '1390');
    assert.equal(stripeBody.get('metadata[order_code]'), cardOrder.body.order.code);

    // card_elements mode: PI restricted to card only (no Link / redirect methods) so the storefront can use split Card Elements
    const elementsCheckout = await api('/api/public/checkout', {
      method: 'POST',
      body: JSON.stringify({
        productId: first.body.id,
        quantity: 1,
        pricing: 'storefront',
        cardMode: 'card_elements',
        country: 'CZ',
        customerName: 'Elements Buyer',
        customerEmail: 'elements@example.com',
        paymentMethod: 'cards',
      }),
    });
    assert.equal(elementsCheckout.status, 201);
    assert.equal(elementsCheckout.body.order.country, 'CZ');
    const elementsBody = new URLSearchParams(requests[requests.length - 1]!.body);
    assert.equal(elementsBody.get('payment_method_types[0]'), 'card');
    assert.equal(elementsBody.get('automatic_payment_methods[enabled]'), null);
    assert.equal(elementsBody.get('amount'), '1040');

    // crypto storefront pricing: 1000 - 85% discount = 150, custom ltc address exposed
    const cryptoOrder = await api('/api/public/checkout', {
      method: 'POST',
      body: JSON.stringify({
        items: [{ productId: second.body.id, quantity: 1 }],
        pricing: 'storefront',
        customerName: 'Cart Crypto',
        customerEmail: 'cartcrypto@example.com',
        paymentMethod: 'crypto',
      }),
    });
    assert.equal(cryptoOrder.status, 201);
    assert.equal(cryptoOrder.body.order.totalCents, 37);
    assert.equal(cryptoOrder.body.order.subtotalCents, 250);
    assert.ok(cryptoOrder.body.order.crypto.some((coin: any) => coin.id === 'ltc' && coin.address === 'ltc1qcarttestaddress'));

    // webhook paid -> delivered content + imageUrl returned for storefront delivery page
    const eventPayload = JSON.stringify({
      id: 'evt_cart_1',
      type: 'payment_intent.succeeded',
      data: { object: { id: 'pi_cart_1', metadata: { order_code: cardOrder.body.order.code } } },
    });
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = `t=${timestamp},v1=${createHmac('sha256', 'whsec_cart').update(`${timestamp}.${eventPayload}`).digest('hex')}`;
    const hook = await fetch(`${base}/api/webhooks/stripe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Stripe-Signature': signature },
      body: eventPayload,
    });
    assert.equal(hook.status, 200);
    const paid = (await api(`/api/public/orders/${cardOrder.body.order.code}`)).body;
    assert.equal(paid.status, 'paid');
    assert.equal(paid.delivered, true);
    const stockItem = paid.items.find((item: any) => item.productName === 'Cart Stock');
    assert.equal(stockItem.deliveredContent, 'cart-item-1');
    assert.equal(stockItem.imageUrl, '/img/products/accounts.webp');
    assert.ok(paid.items.some((item: any) => item.productName === 'Cart License' && item.quantity === 2));
    assert.equal(paid.paymentMethodLabel, 'Cards');

    // geo detection: Vercel country header is passed through, otherwise empty
    const geo = await api('/api/public/geo', { headers: { 'x-vercel-ip-country': 'CZ', 'x-vercel-ip-timezone': 'Europe/Prague' } });
    assert.equal(geo.status, 200);
    assert.equal(geo.body.country, 'CZ');
    assert.equal(geo.body.timezone, 'Europe/Prague');
    assert.equal((await api('/api/public/geo')).body.country, '');

    // cron endpoint: unconfigured locally -> 503, with CRON_SECRET -> 401/200
    assert.equal((await api('/api/cron/reminders')).status, 503);
    process.env.CRON_SECRET = 'cron-secret-123';
    assert.equal((await api('/api/cron/reminders')).status, 401);
    const cronOk = await api('/api/cron/reminders', { headers: { Authorization: 'Bearer cron-secret-123' } });
    assert.equal(cronOk.status, 200);
    assert.equal(cronOk.body.ok, true);

    // admin Basic Auth middleware protects admin API but not public/webhook/cron routes
    const previousUser = process.env.ADMIN_USER;
    const previousPass = process.env.ADMIN_PASSWORD;
    process.env.ADMIN_USER = 'boss';
    process.env.ADMIN_PASSWORD = 'sup3r-secret';
    const secured = createApp(db).listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => secured.once('listening', () => resolve()));
    const securedBase = `http://127.0.0.1:${(secured.address() as AddressInfo).port}`;
    try {
      assert.equal((await fetch(`${securedBase}/api/products`)).status, 401);
      assert.equal(
        (await fetch(`${securedBase}/api/products`, { headers: { Authorization: `Basic ${Buffer.from('boss:wrong').toString('base64')}` } })).status,
        401,
      );
      const okAdmin = await fetch(`${securedBase}/api/products`, {
        headers: { Authorization: `Basic ${Buffer.from('boss:sup3r-secret').toString('base64')}` },
      });
      assert.equal(okAdmin.status, 200);
      assert.equal((await fetch(`${securedBase}/api/public/config`)).status, 200);
      assert.equal((await fetch(`${securedBase}/api/health`)).status, 200);
    } finally {
      await new Promise<void>((resolve) => secured.close(() => resolve()));
      if (previousUser === undefined) delete process.env.ADMIN_USER;
      else process.env.ADMIN_USER = previousUser;
      if (previousPass === undefined) delete process.env.ADMIN_PASSWORD;
      else process.env.ADMIN_PASSWORD = previousPass;
    }
  } finally {
    if (previousBase === undefined) delete process.env.STRIPE_API_BASE;
    else process.env.STRIPE_API_BASE = previousBase;
    if (previousCron === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = previousCron;
    await new Promise<void>((resolve) => fakeStripe.close(() => resolve()));
    for (const id of productIds) await api(`/api/products/${id}`, { method: 'DELETE' });
    await api('/api/settings/gateways/stripe', { method: 'PUT', body: JSON.stringify(originalGateways.stripe) });
    await api('/api/settings/gateways/crypto', {
      method: 'PUT',
      body: JSON.stringify({
        enabled: originalGateways.crypto.enabled,
        coins: originalGateways.crypto.coins.map((coin: any) => ({ id: coin.id, enabled: coin.enabled, xpub: coin.xpub })),
      }),
    });
  }
});

test('pending orders: 15 min expiry, lazy purge and cancel endpoint', async () => {
  const originalGateways = (await api('/api/settings')).body.gateways;
  const previousCron = process.env.CRON_SECRET;
  const product = await createProductApi({ name: 'TTL Product', category: 'Claims', priceCents: 500 });
  const productId = product.body.id as string;
  let secondProductId = '';
  try {
    await api(`/api/products/${productId}/stock-items`, {
      method: 'POST',
      body: JSON.stringify({ items: ['ttl-1', 'ttl-2', 'ttl-3', 'ttl-4', 'ttl-5', 'ttl-6', 'ttl-7', 'ttl-8'] }),
    });
    await api('/api/settings/gateways/crypto', {
      method: 'PUT',
      body: JSON.stringify({
        enabled: true,
        coins: [
          { id: 'btc', enabled: false, xpub: '' },
          { id: 'eth', enabled: false, xpub: '' },
          { id: 'usdt', enabled: false, xpub: '' },
          { id: 'sol', enabled: false, xpub: '' },
          { id: 'ltc', enabled: true, xpub: 'ltc1qttltest' },
        ],
      }),
    });
    const checkoutCrypto = (body: Record<string, unknown>) =>
      api('/api/public/checkout', {
        method: 'POST',
        body: JSON.stringify({
          productId,
          quantity: 1,
          customerName: 'TTL Buyer',
          customerEmail: 'ttl@example.com',
          paymentMethod: 'crypto',
          ...body,
        }),
      });

    const first = await checkoutCrypto({});
    assert.equal(first.status, 201);
    const firstCode = first.body.order.code as string;
    const expiresAt = Date.parse(first.body.order.expiresAt);
    assert.ok(Number.isFinite(expiresAt));
    const windowMs = expiresAt - Date.parse(first.body.order.createdAt);
    assert.ok(windowMs > 14 * 60 * 1000 && windowMs <= 15 * 60 * 1000 + 1000, `unexpected payment window ${windowMs}`);

    // expire the order by moving createdAt 20 minutes back -> GET returns 410 and removes it
    await db.db.collection('orders').updateOne({ publicCode: firstCode }, { $set: { createdAt: new Date(Date.now() - 20 * 60 * 1000).toISOString() } });
    const expiredGet = await api(`/api/public/orders/${firstCode}`);
    assert.equal(expiredGet.status, 410);
    assert.equal(expiredGet.body.error, 'order_expired');
    assert.equal((await api(`/api/public/orders/${firstCode}`)).status, 404);
    assert.equal(((await api('/api/orders')).body as any[]).some((o) => o.publicCode === firstCode), false);

    // sync on an expired pending order behaves the same
    const secondExpired = await checkoutCrypto({});
    const secondExpiredCode = secondExpired.body.order.code as string;
    await db.db.collection('orders').updateOne({ publicCode: secondExpiredCode }, { $set: { createdAt: new Date(Date.now() - 16 * 60 * 1000).toISOString() } });
    const expiredSync = await api(`/api/public/orders/${secondExpiredCode}/sync`, { method: 'POST' });
    assert.equal(expiredSync.status, 410);
    assert.equal((await api(`/api/public/orders/${secondExpiredCode}`)).status, 404);

    // explicit cancel removes fresh pending order
    const cancellable = await checkoutCrypto({});
    const cancelCode = cancellable.body.order.code as string;
    const cancelled = await api(`/api/public/orders/${cancelCode}/cancel`, { method: 'POST' });
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.body.removed, true);
    assert.equal((await api(`/api/public/orders/${cancelCode}`)).status, 404);

    // paid order cannot be cancelled
    const paidOrder = await checkoutCrypto({});
    const paidCode = paidOrder.body.order.code as string;
    const adminOrder = ((await api('/api/orders')).body as any[]).find((o) => o.publicCode === paidCode);
    await api(`/api/orders/${adminOrder.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'paid' }) });
    assert.equal((await api(`/api/public/orders/${paidCode}/cancel`, { method: 'POST' })).status, 409);

    // creating another order purges expired pending ones automatically
    const stale = await checkoutCrypto({});
    const staleCode = stale.body.order.code as string;
    await db.db.collection('orders').updateOne({ publicCode: staleCode }, { $set: { createdAt: new Date(Date.now() - 25 * 60 * 1000).toISOString() } });
    secondProductId = (await createProductApi({ name: 'TTL Product 2', category: 'Claims', priceCents: 400 })).body.id as string;
    await api(`/api/products/${secondProductId}/stock-items`, { method: 'POST', body: JSON.stringify({ items: ['ttl2-1', 'ttl2-2'] }) });
    const fresh = await checkoutCrypto({ productId: secondProductId });
    assert.equal(fresh.status, 201);
    assert.equal(((await api('/api/orders')).body as any[]).some((o) => o.publicCode === staleCode), false);

    // cron reminder run reports purged expired orders too
    const staleCron = await checkoutCrypto({});
    const staleCronCode = staleCron.body.order.code as string;
    await db.db.collection('orders').updateOne({ publicCode: staleCronCode }, { $set: { createdAt: new Date(Date.now() - 30 * 60 * 1000).toISOString() } });
    process.env.CRON_SECRET = 'ttl-cron-secret';
    const cron = await api('/api/cron/reminders', { headers: { Authorization: 'Bearer ttl-cron-secret' } });
    assert.equal(cron.status, 200);
    assert.ok(cron.body.purgedOrders >= 1);
    assert.equal(((await api('/api/orders')).body as any[]).some((o) => o.publicCode === staleCronCode), false);
  } finally {
    if (previousCron === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = previousCron;
    await api(`/api/products/${productId}`, { method: 'DELETE' });
    if (secondProductId) await api(`/api/products/${secondProductId}`, { method: 'DELETE' });
    await api('/api/settings/gateways/crypto', {
      method: 'PUT',
      body: JSON.stringify({
        enabled: originalGateways.crypto.enabled,
        coins: originalGateways.crypto.coins.map((coin: any) => ({ id: coin.id, enabled: coin.enabled, xpub: coin.xpub })),
      }),
    });
  }
});
