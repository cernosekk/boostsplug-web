export type ProductStatus = 'active' | 'on_hold' | 'draft';
export type OrderStatus = 'paid' | 'pending' | 'refunded' | 'cancelled';
export type SaleType = 'one_time' | 'subscription';
export type Fulfillment = 'stock' | 'license' | 'webhook';
export type DeliveryStatus = 'pending' | 'delivered' | 'failed';
export type LicenseStatus = 'active' | 'expired' | 'revoked';
export type SubscriptionStatus = 'active' | 'expired' | 'cancelled';

export interface Product {
  id: string;
  name: string;
  slug: string;
  /** External product identifier for the storefront / frontend mapping (optional). */
  productId: string;
  category: string;
  priceCents: number;
  /** Available items for stock fulfillment; null for license/webhook products. */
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

export interface CreateOrderInput {
  customerName: string;
  customerEmail: string;
  customerDiscordId?: string;
  customerTelegramId?: string;
  country?: string;
  paymentMethod?: string;
  status?: 'paid' | 'pending';
  items: { productId: string; quantity: number }[];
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

export interface SeriesPoint {
  date: string;
  revenueCents: number;
  orders: number;
}

export interface OverviewData {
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
  series: Record<'7d' | '30d' | '90d', SeriesPoint[]>;
}

export interface Meta {
  currency: 'EUR';
  categories: string[];
  productStatuses: ProductStatus[];
  orderStatuses: OrderStatus[];
  saleTypes: SaleType[];
  fulfillments: Fulfillment[];
}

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

export interface StripeGatewaySettings {
  enabled: boolean;
  publishableKey: string;
  secretKey: string;
  webhookSecret: string;
}

export interface CryptoCoinConfig {
  id: string;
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
