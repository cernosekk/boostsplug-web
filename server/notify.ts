import {
  addNotificationLog,
  getAlertState,
  getOrder,
  getSettings,
  listOrders,
  listProducts,
  listSubscriptions,
  setAlertState,
  type AppDb,
  type NotificationSettings,
  type Order,
  type Settings,
  type SubscriptionRecord,
} from './db.js';

const DAY_MS = 86_400_000;

function discordApiBase(): string {
  return (process.env.DISCORD_API_BASE || 'https://discord.com/api/v10').replace(/\/+$/, '');
}

function telegramApiBase(): string {
  return (process.env.TELEGRAM_API_BASE || 'https://api.telegram.org').replace(/\/+$/, '');
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error ?? 'Unknown error');
}

function euros(cents: number): string {
  return `€${(cents / 100).toFixed(2)}`;
}

function formatDateOnly(iso: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toISOString().slice(0, 10);
}

/* --------------------------- transport & logging ------------------------- */

const inFlight = new Set<Promise<void>>();

function track(promise: Promise<void>): void {
  inFlight.add(promise);
  void promise.finally(() => inFlight.delete(promise));
}

export async function flushNotifications(): Promise<void> {
  while (inFlight.size > 0) {
    await Promise.allSettled([...inFlight]);
  }
}

type LogEntry = { channel: string; audience: string; event: string; ok: boolean; error: string; message: string };

async function record(db: AppDb, entry: LogEntry): Promise<void> {
  try {
    await addNotificationLog(db, entry);
  } catch (error) {
    console.error('[clenz-admin] notification log failed', error);
  }
}

async function sendDiscordChannel(token: string, channelId: string, content: string): Promise<void> {
  const response = await fetch(`${discordApiBase()}/channels/${encodeURIComponent(channelId)}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bot ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'ClenzAdmin/1.0' },
    body: JSON.stringify({ content, allowed_mentions: { parse: [] } }),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) {
    const text = (await response.text()).slice(0, 300);
    throw new Error(`Discord HTTP ${response.status}${text ? `: ${text}` : ''}`);
  }
}

async function sendDiscordDm(token: string, userId: string, content: string): Promise<void> {
  const response = await fetch(`${discordApiBase()}/users/@me/channels`, {
    method: 'POST',
    headers: { Authorization: `Bot ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'ClenzAdmin/1.0' },
    body: JSON.stringify({ recipient_id: userId }),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) {
    const text = (await response.text()).slice(0, 300);
    throw new Error(`Discord DM channel HTTP ${response.status}${text ? `: ${text}` : ''}`);
  }
  const channel = (await response.json()) as { id?: string };
  if (!channel.id) throw new Error('Discord DM channel response has no id.');
  await sendDiscordChannel(token, channel.id, content);
}

async function sendTelegram(token: string, chatId: string, text: string): Promise<void> {
  const response = await fetch(`${telegramApiBase()}/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': 'ClenzAdmin/1.0' },
    body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
    signal: AbortSignal.timeout(8000),
  });
  let data: { ok?: boolean; description?: string } | null = null;
  try {
    data = (await response.json()) as { ok?: boolean; description?: string };
  } catch {
    data = null;
  }
  if (!response.ok || !data?.ok) {
    throw new Error(`Telegram HTTP ${response.status}${data?.description ? `: ${data.description}` : ''}`);
  }
}

function adminChannelsConfigured(settings: Settings): boolean {
  const n = settings.notifications;
  const discord = n.discordEnabled && Boolean(n.discordBotToken.trim()) && Boolean(n.discordChannelId.trim());
  const telegram = n.telegramEnabled && Boolean(n.telegramBotToken.trim()) && Boolean(n.telegramChatId.trim());
  return discord || telegram;
}

function botConfigured(settings: Settings): boolean {
  const n = settings.notifications;
  return (
    (n.discordEnabled && Boolean(n.discordBotToken.trim())) ||
    (n.telegramEnabled && Boolean(n.telegramBotToken.trim()))
  );
}

async function dispatchAdmin(db: AppDb, event: string, message: string): Promise<void> {
  const settings = await getSettings(db);
  const n = settings.notifications;
  if (n.discordEnabled && n.discordBotToken.trim() && n.discordChannelId.trim()) {
    const token = n.discordBotToken.trim();
    const channelId = n.discordChannelId.trim();
    track(
      sendDiscordChannel(token, channelId, message)
        .then(() => record(db, { channel: 'discord', audience: 'admin', event, ok: true, error: '', message }))
        .catch((error) =>
          record(db, { channel: 'discord', audience: 'admin', event, ok: false, error: errorText(error), message }),
        ),
    );
  }
  if (n.telegramEnabled && n.telegramBotToken.trim() && n.telegramChatId.trim()) {
    const token = n.telegramBotToken.trim();
    const chatId = n.telegramChatId.trim();
    track(
      sendTelegram(token, chatId, message)
        .then(() => record(db, { channel: 'telegram', audience: 'admin', event, ok: true, error: '', message }))
        .catch((error) =>
          record(db, { channel: 'telegram', audience: 'admin', event, ok: false, error: errorText(error), message }),
        ),
    );
  }
}

interface CustomerContacts {
  discordId?: string;
  telegramId?: string;
}

async function dispatchCustomer(db: AppDb, event: string, message: string, contacts: CustomerContacts): Promise<void> {
  const settings = await getSettings(db);
  const n = settings.notifications;
  if (!n.notifyCustomers) return;
  if (contacts.discordId && n.discordEnabled && n.discordBotToken.trim()) {
    const token = n.discordBotToken.trim();
    track(
      sendDiscordDm(token, contacts.discordId, message)
        .then(() => record(db, { channel: 'discord', audience: 'customer', event, ok: true, error: '', message }))
        .catch((error) =>
          record(db, { channel: 'discord', audience: 'customer', event, ok: false, error: errorText(error), message }),
        ),
    );
  }
  if (contacts.telegramId && n.telegramEnabled && n.telegramBotToken.trim()) {
    const token = n.telegramBotToken.trim();
    track(
      sendTelegram(token, contacts.telegramId, message)
        .then(() => record(db, { channel: 'telegram', audience: 'customer', event, ok: true, error: '', message }))
        .catch((error) =>
          record(db, { channel: 'telegram', audience: 'customer', event, ok: false, error: errorText(error), message }),
        ),
    );
  }
}

/* ------------------------------ message text ----------------------------- */

function paymentName(settings: Settings, method: string): string {
  const configured = settings.payments.find((item) => item.id === method);
  if (configured?.label) return configured.label;
  const fallbacks: Record<string, string> = {
    cards: 'Cards',
    card: 'Cards',
    crypto: 'Crypto',
    paypal: 'PayPal',
    bank: 'Bank transfer',
    manual: 'Manual',
    webhook: 'Webhook',
  };
  return fallbacks[method] ?? method.charAt(0).toUpperCase() + method.slice(1);
}

function deliverySummary(order: Order): string {
  if (order.status !== 'paid') return 'awaiting payment';
  const total = order.items.length;
  if (total === 0) return 'no items';
  const delivered = order.items.filter((item) => item.deliveryStatus === 'delivered').length;
  const failed = order.items.filter((item) => item.deliveryStatus === 'failed').length;
  if (failed > 0) return `${delivered}/${total} delivered, ${failed} failed`;
  if (delivered === total) return 'delivered';
  return `${delivered}/${total} delivered`;
}

function itemsLine(order: Order): string {
  return order.items.map((item) => `${item.productName} ×${item.quantity}`).join(', ');
}

/* ------------------------------- admin events ---------------------------- */

export async function notifyOrderCreated(db: AppDb, order: Order): Promise<void> {
  const settings = await getSettings(db);
  if (settings.notifications.notifyOrders) {
    const title = order.status === 'paid' ? '💳 New paid order' : '🛒 New order';
    const lines = [
      `${title} — ${order.publicCode || order.number}`,
      `${euros(order.totalCents)} · ${paymentName(settings, order.paymentMethod)}`,
      `Customer: ${order.customerName} <${order.customerEmail}>${order.country ? ` (${order.country})` : ''}`,
      `Items: ${itemsLine(order)}`,
      `Status: ${order.status} · ${deliverySummary(order)}`,
    ];
    await dispatchAdmin(db, 'order_created', lines.join('\n'));
  }
  if (order.status === 'paid') await notifyCustomerPayment(db, order);
}

export async function notifyCustomerPayment(db: AppDb, order: Order): Promise<void> {
  const settings = await getSettings(db);
  if (!settings.notifications.notifyCustomers) return;
  if (!order.customerDiscordId && !order.customerTelegramId) return;
  const lines = [
    `Hi ${order.customerName}, payment received ✅`,
    `Order ${order.publicCode || order.number} — ${euros(order.totalCents)} (${paymentName(settings, order.paymentMethod)})`,
    `Items: ${itemsLine(order)}`,
    `Status: ${deliverySummary(order)}`,
  ];
  await dispatchCustomer(db, 'customer_payment', lines.join('\n'), {
    discordId: order.customerDiscordId || undefined,
    telegramId: order.customerTelegramId || undefined,
  });
}

export async function notifyOrderPaid(db: AppDb, order: Order): Promise<void> {
  const settings = await getSettings(db);
  if (settings.notifications.notifyOrders) {
    const lines = [
      `💰 Payment received — ${order.publicCode || order.number}`,
      `${euros(order.totalCents)} · ${paymentName(settings, order.paymentMethod)}`,
      `Customer: ${order.customerName} <${order.customerEmail}>`,
      `Delivery: ${deliverySummary(order)}`,
    ];
    await dispatchAdmin(db, 'order_paid', lines.join('\n'));
  }
  await notifyCustomerPayment(db, order);
}

export async function notifyOrderStatusChanged(db: AppDb, order: Order, previous: string): Promise<void> {
  if (previous === order.status) return;
  const settings = await getSettings(db);
  if (!settings.notifications.notifyOrders) return;
  const title =
    order.status === 'refunded'
      ? '↩️ Order refunded'
      : order.status === 'cancelled'
        ? '🚫 Order cancelled'
        : `🔄 Order status: ${previous} → ${order.status}`;
  const lines = [
    `${title} — ${order.publicCode || order.number}`,
    `${order.customerName} <${order.customerEmail}> · ${euros(order.totalCents)}`,
  ];
  await dispatchAdmin(db, 'order_status', lines.join('\n'));
}

export async function notifyDeliveryFailed(db: AppDb, order: Order): Promise<void> {
  const settings = await getSettings(db);
  if (!settings.notifications.notifyDeliveries) return;
  const failed = order.items.filter((item) => item.deliveryStatus === 'failed');
  if (failed.length === 0) return;
  const lines = [
    `❌ Delivery failed — ${order.publicCode || order.number}`,
    `Customer: ${order.customerName} <${order.customerEmail}>`,
    ...failed.map((item) => `• ${item.productName} ×${item.quantity}: ${item.deliveryError || 'unknown error'}`),
  ];
  await dispatchAdmin(db, 'delivery_failed', lines.join('\n'));
}

export async function notifyOrderDelivered(db: AppDb, order: Order): Promise<void> {
  const settings = await getSettings(db);
  if (!settings.notifications.notifyDeliveries) return;
  const lines = [
    `✅ Order delivered after retry — ${order.publicCode || order.number}`,
    `Customer: ${order.customerName} <${order.customerEmail}>`,
    ...order.items.map((item) => `• ${item.productName} ×${item.quantity}`),
  ];
  await dispatchAdmin(db, 'order_delivered', lines.join('\n'));
}

/* -------------------------------- low stock ------------------------------ */

export async function checkLowStockAlerts(db: AppDb): Promise<void> {
  const settings = await getSettings(db);
  const n = settings.notifications;
  if (!n.notifyLowStock || !adminChannelsConfigured(settings)) return;
  const threshold = settings.store.lowStockThreshold;
  for (const product of await listProducts(db)) {
    if (product.fulfillment !== 'stock') continue;
    const stock = product.stock ?? 0;
    const next = stock === 0 ? 'out' : stock <= threshold ? 'low' : 'ok';
    const key = `low_stock:${product.id}`;
    const previous = (await getAlertState(db, key)) ?? 'ok';
    if (next === previous) continue;
    await setAlertState(db, key, next);
    if (next === 'ok') continue;
    const title =
      next === 'out' ? `🔴 Out of stock: ${product.name}` : `⚠️ Low stock: ${product.name} — ${stock} left`;
    await dispatchAdmin(db, 'low_stock', `${title}\nThreshold: ${threshold} · category: ${product.category}`);
  }
}

/* ---------------------------- renewal reminders -------------------------- */

async function findCustomerContact(db: AppDb, subscription: SubscriptionRecord): Promise<CustomerContacts> {
  const orders = await listOrders(db);
  const linked = subscription.orderId ? await getOrder(db, subscription.orderId) : null;
  const candidates: Order[] = [];
  if (linked) candidates.push(linked);
  for (const order of orders) {
    if (order.customerEmail.toLowerCase() === subscription.customerEmail.toLowerCase()) candidates.push(order);
  }
  for (const order of candidates) {
    if (order.customerDiscordId || order.customerTelegramId) {
      return {
        discordId: order.customerDiscordId || undefined,
        telegramId: order.customerTelegramId || undefined,
      };
    }
  }
  return {};
}

export interface ReminderRunResult {
  checked: number;
  reminded: number;
}

export async function runRenewalReminders(db: AppDb): Promise<ReminderRunResult> {
  const settings = await getSettings(db);
  const n = settings.notifications;
  if (!n.renewalReminders) return { checked: 0, reminded: 0 };
  const now = Date.now();
  const windowMs = Math.max(1, n.renewalReminderDays) * DAY_MS;
  const expiring = (await listSubscriptions(db)).filter((subscription) => {
    if (subscription.status !== 'active' || !subscription.expiresAt) return false;
    const expiry = new Date(subscription.expiresAt).getTime();
    return Number.isFinite(expiry) && expiry > now && expiry - now <= windowMs;
  });
  if (!botConfigured(settings)) return { checked: expiring.length, reminded: 0 };

  const adminLines: string[] = [];
  let reminded = 0;
  for (const subscription of expiring) {
    const expiresAt = subscription.expiresAt as string;
    const key = `renewal:${subscription.id}:${expiresAt}`;
    if (await getAlertState(db, key)) continue;
    await setAlertState(db, key, new Date(now).toISOString());
    reminded++;
    const days = Math.max(1, Math.ceil((new Date(expiresAt).getTime() - now) / DAY_MS));
    const until = formatDateOnly(expiresAt);
    adminLines.push(
      `• ${subscription.productName} — ${subscription.customerName || subscription.customerEmail} (ends ${until}, in ${days} day${days === 1 ? '' : 's'})`,
    );
    const contact = await findCustomerContact(db, subscription);
    if (contact.discordId || contact.telegramId) {
      const text = [
        `Hi ${subscription.customerName || 'there'}, a quick reminder ⏳`,
        `Your ${subscription.productName} subscription ends in ${days} day${days === 1 ? '' : 's'} (${until}).`,
        'Renew to keep access without interruption.',
      ].join('\n');
      await dispatchCustomer(db, 'renewal_reminder', text, contact);
    }
  }
  if (reminded > 0) {
    await dispatchAdmin(db, 'renewal_reminder', [`⏳ Subscription renewals coming up (${reminded})`, ...adminLines].join('\n'));
  }
  return { checked: expiring.length, reminded };
}

/* ---------------------------------- test --------------------------------- */

export interface TestNotificationResult {
  ok: boolean;
  error: string;
}

export async function sendTestNotification(
  db: AppDb,
  channel: 'discord' | 'telegram',
): Promise<TestNotificationResult> {
  const n: NotificationSettings = (await getSettings(db)).notifications;
  const message = '✅ Clenz Admin test notification — bot connection works.';
  try {
    if (channel === 'discord') {
      if (!n.discordBotToken.trim() || !n.discordChannelId.trim()) {
        return { ok: false, error: 'Discord bot token and channel ID are required.' };
      }
      await sendDiscordChannel(n.discordBotToken.trim(), n.discordChannelId.trim(), message);
    } else {
      if (!n.telegramBotToken.trim() || !n.telegramChatId.trim()) {
        return { ok: false, error: 'Telegram bot token and chat ID are required.' };
      }
      await sendTelegram(n.telegramBotToken.trim(), n.telegramChatId.trim(), message);
    }
    await record(db, { channel, audience: 'admin', event: 'test', ok: true, error: '', message });
    return { ok: true, error: '' };
  } catch (error) {
    const text = errorText(error);
    await record(db, { channel, audience: 'admin', event: 'test', ok: false, error: text, message });
    return { ok: false, error: text };
  }
}
