import type { ComponentType } from 'react';
import { IconBank, IconEdit, IconWebhook, type IconProps } from './icons';

export interface PaymentIconDef {
  id: string;
  label: string;
  tone: string;
  brand?: string;
  brandSize?: number;
  Icon?: ComponentType<IconProps>;
}

export const PAYMENT_ICONS: PaymentIconDef[] = [
  { id: 'visa', label: 'Visa / Card', tone: 'blue', brand: '/img/pay/visa.svg', brandSize: 18 },
  { id: 'paypal', label: 'PayPal', tone: 'sky', brand: '/img/pay/paypal.svg', brandSize: 14 },
  { id: 'btc', label: 'Bitcoin', tone: 'gold', brand: '/img/pay/btc.svg', brandSize: 16 },
  { id: 'eth', label: 'Ethereum', tone: 'violet', brand: '/img/pay/eth.svg', brandSize: 16 },
  { id: 'usdt', label: 'Tether / USDT', tone: 'teal', brand: '/img/pay/tether.svg', brandSize: 14 },
  { id: 'stripe', label: 'Stripe', tone: 'violet', brand: '/img/pay/stripe.svg', brandSize: 15 },
  { id: 'revolut', label: 'Revolut', tone: 'slate', brand: '/img/pay/revolut.svg', brandSize: 15 },
  { id: 'applepay', label: 'Apple Pay', tone: 'slate', brand: '/img/pay/applepay.svg', brandSize: 20 },
  { id: 'googlepay', label: 'Google Pay', tone: 'slate', brand: '/img/pay/googlepay.svg', brandSize: 16 },
  { id: 'bank', label: 'Bank', tone: 'teal', Icon: IconBank },
  { id: 'manual', label: 'Manual', tone: 'slate', Icon: IconEdit },
  { id: 'webhook', label: 'Webhook', tone: 'violet', Icon: IconWebhook },
];

export const FALLBACK_METHODS: Record<string, { label: string; icon: string }> = {
  cards: { label: 'Cards', icon: 'stripe' },
  card: { label: 'Cards', icon: 'stripe' },
  crypto: { label: 'Crypto', icon: 'btc' },
  paypal: { label: 'PayPal', icon: 'paypal' },
  bank: { label: 'Bank transfer', icon: 'bank' },
  manual: { label: 'Manual', icon: 'manual' },
  webhook: { label: 'Webhook', icon: 'webhook' },
};

export const DEFAULT_METHOD_OPTIONS: { id: string; label: string; details: string }[] = [
  { id: 'cards', label: 'Cards', details: '' },
  { id: 'crypto', label: 'Crypto', details: '' },
];

export function getPaymentIcon(id: string): PaymentIconDef | undefined {
  return PAYMENT_ICONS.find((icon) => icon.id === id);
}
