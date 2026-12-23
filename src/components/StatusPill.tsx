import type {
  DeliveryStatus,
  Fulfillment,
  LicenseStatus,
  OrderStatus,
  ProductStatus,
  SaleType,
  SubscriptionStatus,
} from '../types';

export const ORDER_STATUSES: OrderStatus[] = ['paid', 'pending', 'refunded', 'cancelled'];
export const PRODUCT_STATUSES: ProductStatus[] = ['active', 'on_hold', 'draft'];
export const SALE_TYPES: SaleType[] = ['one_time', 'subscription'];
export const FULFILLMENTS: Fulfillment[] = ['stock', 'license', 'webhook'];

const PRODUCT_LABELS: Record<ProductStatus, string> = {
  active: 'Active',
  on_hold: 'On hold',
  draft: 'Draft',
};
const PRODUCT_TONES: Record<ProductStatus, string> = {
  active: 'green',
  on_hold: 'amber',
  draft: 'gray',
};

const ORDER_LABELS: Record<OrderStatus, string> = {
  paid: 'Paid',
  pending: 'Pending',
  refunded: 'Refunded',
  cancelled: 'Cancelled',
};
const ORDER_TONES: Record<OrderStatus, string> = {
  paid: 'green',
  pending: 'amber',
  refunded: 'violet',
  cancelled: 'red',
};

const SALE_LABELS: Record<SaleType, string> = {
  one_time: 'One-time',
  subscription: 'Subscription',
};

const FULFILLMENT_LABELS: Record<Fulfillment, string> = {
  stock: 'Stock pool',
  license: 'License key',
  webhook: 'Webhook',
};

const DELIVERY_LABELS: Record<DeliveryStatus, string> = {
  pending: 'Waiting',
  delivered: 'Delivered',
  failed: 'Failed',
};
const DELIVERY_TONES: Record<DeliveryStatus, string> = {
  pending: 'amber',
  delivered: 'green',
  failed: 'red',
};

const LICENSE_LABELS: Record<LicenseStatus, string> = {
  active: 'Active',
  expired: 'Expired',
  revoked: 'Revoked',
};
const LICENSE_TONES: Record<LicenseStatus, string> = {
  active: 'green',
  expired: 'amber',
  revoked: 'red',
};

const SUBSCRIPTION_LABELS: Record<SubscriptionStatus, string> = {
  active: 'Active',
  expired: 'Expired',
  cancelled: 'Cancelled',
};
const SUBSCRIPTION_TONES: Record<SubscriptionStatus, string> = {
  active: 'green',
  expired: 'amber',
  cancelled: 'red',
};

export function productStatusLabel(status: ProductStatus): string {
  return PRODUCT_LABELS[status];
}

export function orderStatusLabel(status: OrderStatus): string {
  return ORDER_LABELS[status];
}

export function saleTypeLabel(type: SaleType): string {
  return SALE_LABELS[type];
}

export function fulfillmentLabel(type: Fulfillment): string {
  return FULFILLMENT_LABELS[type];
}

export function ProductStatusPill({ status }: { status: ProductStatus }) {
  return <span className={`pill ${PRODUCT_TONES[status]}`}>{PRODUCT_LABELS[status]}</span>;
}

export function OrderStatusPill({ status }: { status: OrderStatus }) {
  return (
    <span className={`pill ${ORDER_TONES[status]}${status === 'pending' ? ' pulse' : ''}`}>{ORDER_LABELS[status]}</span>
  );
}

export function DeliveryStatusPill({ status }: { status: DeliveryStatus }) {
  return (
    <span className={`pill ${DELIVERY_TONES[status]}${status === 'pending' ? ' pulse' : ''}`}>
      {DELIVERY_LABELS[status]}
    </span>
  );
}

export function LicenseStatusPill({ status }: { status: LicenseStatus }) {
  return <span className={`pill ${LICENSE_TONES[status]}`}>{LICENSE_LABELS[status]}</span>;
}

export function SubscriptionStatusPill({ status }: { status: SubscriptionStatus }) {
  return <span className={`pill ${SUBSCRIPTION_TONES[status]}`}>{SUBSCRIPTION_LABELS[status]}</span>;
}
