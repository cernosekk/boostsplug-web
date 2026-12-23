import { existsSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import type { Document } from 'mongodb';
import { openDb, type AppDb } from './db.js';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function sqliteFile(): string {
  const arg = process.argv.find((value) => value.startsWith('--file='));
  if (arg) return path.resolve(arg.slice('--file='.length));
  if (process.env.SQLITE_FILE) return path.resolve(process.env.SQLITE_FILE);
  return path.join(projectRoot, 'data', 'store.db');
}

type Row = Record<string, unknown>;

function text(value: unknown): string {
  return value === null || value === undefined ? '' : String(value);
}

function nullableText(value: unknown): string | null {
  return value === null || value === undefined ? null : String(value);
}

function num(value: unknown): number {
  return Number(value ?? 0);
}

function nullableNum(value: unknown): number | null {
  return value === null || value === undefined ? null : Number(value);
}

async function tableRows(sqlite: DatabaseSync, table: string): Promise<Row[]> {
  try {
    return sqlite.prepare(`SELECT * FROM ${table}`).all() as unknown as Row[];
  } catch {
    return [];
  }
}

async function upsert(app: AppDb, collection: string, docs: Row[]): Promise<number> {
  if (docs.length === 0) return 0;
  const col = app.db.collection(collection) as unknown as {
    replaceOne(filter: Record<string, unknown>, replacement: Record<string, unknown>, options: { upsert: boolean }): Promise<unknown>;
  };
  let count = 0;
  for (const doc of docs) {
    await col.replaceOne({ _id: doc._id as string | number }, doc, { upsert: true });
    count++;
  }
  return count;
}

async function main(): Promise<void> {
  const file = sqliteFile();
  if (!existsSync(file)) {
    console.error(`SQLite source not found: ${file}`);
    process.exit(1);
  }
  const app = await openDb({ uri: process.env.MONGODB_URI, dbName: process.env.MONGODB_DB });
  const sqlite = new DatabaseSync(file, { readOnly: true });
  try {
    console.log(`Migrating ${file} -> MongoDB database "${app.db.databaseName}"...`);

    const productRows = await tableRows(sqlite, 'products');
    const productImageById = new Map<string, string>();
    const productDocs = productRows.map((row) => {
      const id = text(row.id);
      const imageUrl = text(row.image_url);
      productImageById.set(id, imageUrl);
      return {
        _id: id,
        name: text(row.name),
        slug: text(row.slug),
        productId: text(row.product_id),
        category: text(row.category),
        priceCents: num(row.price_cents),
        status: text(row.status) || 'active',
        fulfillment: text(row.fulfillment) || 'stock',
        saleType: text(row.sale_type) || 'one_time',
        durationDays: nullableNum(row.duration_days),
        licensePrefix: text(row.license_prefix) || 'CLNZ',
        webhookUrl: text(row.webhook_url),
        webhookSecret: text(row.webhook_secret),
        description: text(row.description),
        imageUrl,
        createdAt: text(row.created_at),
        updatedAt: text(row.updated_at),
      } satisfies Row;
    });

    const stockDocs = (await tableRows(sqlite, 'stock_items')).map((row) => ({
      _id: text(row.id),
      productId: text(row.product_id),
      content: text(row.content),
      status: text(row.status) || 'available',
      orderId: nullableText(row.order_id),
      orderItemId: nullableNum(row.order_item_id),
      deliveredAt: nullableText(row.delivered_at),
      createdAt: text(row.created_at),
    })) satisfies Row[];

    const orderRows = await tableRows(sqlite, 'orders');
    const orderDocs = orderRows.map((row) => {
      const number = text(row.number);
      const match = /^CLZ-(\d+)$/.exec(number);
      return {
        _id: text(row.id),
        number,
        numberSeq: match ? Number(match[1]) : 0,
        publicCode: text(row.public_code),
        paymentUrl: text(row.payment_url),
        paymentRef: text(row.payment_ref),
        paymentClientSecret: text(row.payment_client_secret),
        customerName: text(row.customer_name),
        customerEmail: text(row.customer_email),
        customerDiscordId: text(row.customer_discord_id),
        customerTelegramId: text(row.customer_telegram_id),
        country: text(row.country),
        status: text(row.status) || 'pending',
        paymentMethod: text(row.payment_method) || 'manual',
        subtotalCents: num(row.subtotal_cents),
        totalCents: num(row.total_cents),
        source: text(row.source) || 'manual',
        createdAt: text(row.created_at),
      } satisfies Row;
    });
    // Backfill missing public codes for legacy rows.
    const usedCodes = new Set(orderDocs.map((order) => String(order.publicCode).toUpperCase()).filter(Boolean));
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const group = () => {
      let out = '';
      for (let i = 0; i < 5; i++) out += alphabet[Math.floor(Math.random() * alphabet.length)];
      return out;
    };
    for (const order of orderDocs) {
      if (order.publicCode) continue;
      let code = '';
      do code = `PLUG-${group()}-${group()}`;
      while (usedCodes.has(code));
      usedCodes.add(code);
      order.publicCode = code;
    }

    const itemDocs = (await tableRows(sqlite, 'order_items')).map((row) => ({
      _id: num(row.id),
      orderId: text(row.order_id),
      productId: nullableText(row.product_id),
      productName: text(row.product_name),
      imageUrl: row.product_id !== null && row.product_id !== undefined ? productImageById.get(text(row.product_id)) ?? '' : '',
      quantity: num(row.quantity),
      unitPriceCents: num(row.unit_price_cents),
      deliveryStatus: text(row.delivery_status) || 'pending',
      deliveredContent: text(row.delivered_content),
      deliveryError: text(row.delivery_error),
      deliveredAt: nullableText(row.delivered_at),
    })) satisfies Row[];

    const licenseDocs = (await tableRows(sqlite, 'licenses')).map((row) => ({
      _id: text(row.id),
      key: text(row.key),
      productId: nullableText(row.product_id),
      productName: text(row.product_name),
      orderId: nullableText(row.order_id),
      orderItemId: nullableNum(row.order_item_id),
      customerEmail: text(row.customer_email),
      status: text(row.status) || 'active',
      issuedAt: text(row.issued_at),
      expiresAt: nullableText(row.expires_at),
      revokedAt: nullableText(row.revoked_at),
    })) satisfies Row[];

    const subscriptionDocs = (await tableRows(sqlite, 'subscriptions')).map((row) => ({
      _id: text(row.id),
      productId: nullableText(row.product_id),
      productName: text(row.product_name),
      customerEmail: text(row.customer_email),
      customerName: text(row.customer_name),
      orderId: nullableText(row.order_id),
      status: text(row.status) || 'active',
      startedAt: text(row.started_at),
      expiresAt: nullableText(row.expires_at),
      updatedAt: text(row.updated_at),
    })) satisfies Row[];

    const deliveryDocs = (await tableRows(sqlite, 'deliveries')).map((row) => ({
      _id: text(row.id),
      orderId: text(row.order_id),
      orderItemId: num(row.order_item_id),
      productId: nullableText(row.product_id),
      productName: text(row.product_name),
      fulfillment: text(row.fulfillment),
      status: text(row.status),
      attempts: num(row.attempts),
      result: text(row.result),
      error: text(row.error),
      createdAt: text(row.created_at),
      updatedAt: text(row.updated_at),
    })) satisfies Row[];

    const webhookDocs = (await tableRows(sqlite, 'webhook_events')).map((row) => ({
      _id: text(row.event_id),
      type: text(row.type),
      orderId: nullableText(row.order_id),
      receivedAt: text(row.received_at),
    })) satisfies Row[];

    const settingDocs = (await tableRows(sqlite, 'settings')).map((row) => {
      let value: unknown = row.value;
      try {
        value = JSON.parse(text(row.value));
      } catch {
        // keep raw string
      }
      return { _id: text(row.key), value } satisfies Row;
    });

    const alertDocs = (await tableRows(sqlite, 'alert_state')).map((row) => ({
      _id: text(row.key),
      value: text(row.value),
      updatedAt: text(row.updated_at),
    })) satisfies Row[];

    const logDocs = (await tableRows(sqlite, 'notification_log')).map((row) => ({
      _id: text(row.id),
      channel: text(row.channel),
      audience: text(row.audience),
      event: text(row.event),
      ok: num(row.ok) === 1,
      error: text(row.error),
      message: text(row.message),
      createdAt: text(row.created_at),
    })) satisfies Row[];

    const counts: Record<string, number> = {};
    counts.products = await upsert(app, 'products', productDocs);
    counts.stock_items = await upsert(app, 'stock_items', stockDocs);
    counts.orders = await upsert(app, 'orders', orderDocs);
    counts.order_items = await upsert(app, 'order_items', itemDocs);
    counts.licenses = await upsert(app, 'licenses', licenseDocs);
    counts.subscriptions = await upsert(app, 'subscriptions', subscriptionDocs);
    counts.deliveries = await upsert(app, 'deliveries', deliveryDocs);
    counts.webhook_events = await upsert(app, 'webhook_events', webhookDocs);
    counts.settings = await upsert(app, 'settings', settingDocs);
    counts.alert_state = await upsert(app, 'alert_state', alertDocs);
    counts.notification_log = await upsert(app, 'notification_log', logDocs);

    const maxItemId = itemDocs.reduce((max, item) => Math.max(max, Number(item._id ?? 0)), 0);
    await app.db
      .collection<{ _id: string; seq: number }>('counters')
      .updateOne({ _id: 'order_items' }, { $max: { seq: maxItemId } }, { upsert: true });

    console.log('Migration done:', Object.entries(counts).map(([key, value]) => `${key}=${value}`).join(', '));
  } finally {
    sqlite.close();
    await app.close();
  }
}

main().catch((error) => {
  console.error('Migration failed:', error);
  process.exit(1);
});
