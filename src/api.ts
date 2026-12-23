import type {
  CreateOrderInput,
  CustomerSummary,
  LicenseRecord,
  Meta,
  NotificationSettings,
  Order,
  OrderStatus,
  OverviewData,
  Product,
  ProductInput,
  Settings,
  StockItem,
  StoreSettings,
  StripeGatewaySettings,
  SubscriptionRecord,
} from './types';

export class ApiError extends Error {
  status: number;
  details: string[];

  constructor(message: string, status: number, details: string[] = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

interface ErrorBody {
  error?: string;
  message?: string;
  details?: { path?: string; message?: string }[];
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init?.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    throw new ApiError('Could not reach the server. Is it running?', 0);
  }

  if (!response.ok) {
    let message = `Request failed (HTTP ${response.status})`;
    let details: string[] = [];
    try {
      const body = (await response.json()) as ErrorBody;
      if (typeof body.message === 'string' && body.message) message = body.message;
      if (Array.isArray(body.details)) {
        details = body.details.map((item) => item.message ?? '').filter(Boolean);
      }
    } catch {
      // Not JSON — keep the generic message.
    }
    throw new ApiError(message, response.status, details);
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

function query(params: Record<string, string | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, value);
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

export const api = {
  meta: () => request<Meta>('/api/meta'),
  overview: () => request<OverviewData>('/api/overview'),
  products: () => request<Product[]>('/api/products'),
  createProduct: (input: ProductInput) =>
    request<Product>('/api/products', { method: 'POST', body: JSON.stringify(input) }),
  updateProduct: (id: string, patch: Partial<ProductInput>) =>
    request<Product>(`/api/products/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  deleteProduct: (id: string) => request<void>(`/api/products/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  stockItems: (productId: string) => request<StockItem[]>(`/api/products/${encodeURIComponent(productId)}/stock-items`),
  addStockItems: (productId: string, items: string[]) =>
    request<{ added: number; items: StockItem[] }>(`/api/products/${encodeURIComponent(productId)}/stock-items`, {
      method: 'POST',
      body: JSON.stringify({ items }),
    }),
  deleteStockItem: (itemId: string) => request<void>(`/api/stock-items/${encodeURIComponent(itemId)}`, { method: 'DELETE' }),
  orders: (filters: { status?: string; q?: string } = {}) => request<Order[]>(`/api/orders${query(filters)}`),
  createOrder: (input: CreateOrderInput) =>
    request<Order>('/api/orders', { method: 'POST', body: JSON.stringify(input) }),
  updateOrderStatus: (id: string, status: OrderStatus) =>
    request<Order>(`/api/orders/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  retryDelivery: (orderId: string) =>
    request<Order>(`/api/orders/${encodeURIComponent(orderId)}/deliver`, { method: 'POST' }),
  licenses: () => request<LicenseRecord[]>('/api/licenses'),
  revokeLicense: (id: string) => request<LicenseRecord>(`/api/licenses/${encodeURIComponent(id)}/revoke`, { method: 'POST' }),
  subscriptions: () => request<SubscriptionRecord[]>('/api/subscriptions'),
  extendSubscription: (id: string, days?: number) =>
    request<SubscriptionRecord>(`/api/subscriptions/${encodeURIComponent(id)}/extend`, {
      method: 'POST',
      body: JSON.stringify(days ? { days } : {}),
    }),
  cancelSubscription: (id: string) =>
    request<SubscriptionRecord>(`/api/subscriptions/${encodeURIComponent(id)}/cancel`, { method: 'POST' }),
  customers: () => request<CustomerSummary[]>('/api/customers'),
  settings: () => request<Settings>('/api/settings'),
  updateStoreSettings: (input: StoreSettings) =>
    request<Settings>('/api/settings/store', { method: 'PUT', body: JSON.stringify(input) }),
  updateStripeSettings: (input: StripeGatewaySettings) =>
    request<Settings>('/api/settings/gateways/stripe', { method: 'PUT', body: JSON.stringify(input) }),
  updateCryptoSettings: (input: { enabled: boolean; coins: { id: string; enabled: boolean; xpub: string }[] }) =>
    request<Settings>('/api/settings/gateways/crypto', { method: 'PUT', body: JSON.stringify(input) }),
  updateNotificationSettings: (input: NotificationSettings) =>
    request<Settings>('/api/settings/notifications', { method: 'PUT', body: JSON.stringify(input) }),
  testNotification: (channel: 'discord' | 'telegram') =>
    request<{ ok: boolean; error: string }>('/api/notifications/test', {
      method: 'POST',
      body: JSON.stringify({ channel }),
    }),
  runRenewalReminders: () =>
    request<{ checked: number; reminded: number }>('/api/notifications/run-reminders', { method: 'POST' }),
  createPaymentMethod: (input: { label: string; icon: string; enabled?: boolean; details?: string }) =>
    request<Settings>('/api/settings/payments', { method: 'POST', body: JSON.stringify(input) }),
  updatePaymentMethod: (
    id: string,
    patch: Partial<{ label: string; icon: string; enabled: boolean; details: string }>,
  ) =>
    request<Settings>(`/api/settings/payments/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  deletePaymentMethod: (id: string) =>
    request<Settings>(`/api/settings/payments/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};
