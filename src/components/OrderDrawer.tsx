import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from '../api';
import { formatDateTime, initials, money } from '../format';
import { IconCopy, IconRefresh, IconX } from '../icons';
import { useSettings } from '../settings';
import { useToast } from '../toast';
import type { Order, OrderStatus } from '../types';
import { PaymentBadge } from './PaymentBadge';
import { DeliveryStatusPill, ORDER_STATUSES, OrderStatusPill, orderStatusLabel } from './StatusPill';

interface OrderDrawerProps {
  order: Order;
  onClose: () => void;
  onUpdated: (order: Order) => void;
}

export function OrderDrawer({ order, onClose, onUpdated }: OrderDrawerProps) {
  const { notify } = useToast();
  const { settings } = useSettings();
  const [busy, setBusy] = useState<OrderStatus | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  const failedCount = order.items.filter((item) => item.deliveryStatus === 'failed').length;
  const undeliveredCount = order.items.filter((item) => item.deliveryStatus !== 'delivered').length;
  const code = order.publicCode || order.number;

  async function changeStatus(next: OrderStatus) {
    if (next === order.status || busy || retrying) return;
    setBusy(next);
    setError(null);
    try {
      const updated = await api.updateOrderStatus(order.id, next);
      onUpdated(updated);
      const failed = updated.items.filter((item) => item.deliveryStatus === 'failed').length;
      const updatedCode = updated.publicCode || updated.number;
      if (failed > 0) {
        notify(
          `Order ${updatedCode} marked as ${orderStatusLabel(next).toLowerCase()} - ${failed} delivery failed.`,
          'error',
        );
      } else {
        notify(`Order ${updatedCode} marked as ${orderStatusLabel(next).toLowerCase()}.`);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not update the order status.');
    } finally {
      setBusy(null);
    }
  }

  async function retryDelivery() {
    if (retrying || busy) return;
    setRetrying(true);
    setError(null);
    try {
      const updated = await api.retryDelivery(order.id);
      onUpdated(updated);
      const failed = updated.items.filter((item) => item.deliveryStatus === 'failed').length;
      if (failed > 0) {
        notify(`Delivery still failing for ${failed} item${failed === 1 ? '' : 's'}.`, 'error');
      } else {
        notify(`Order ${updated.publicCode || updated.number} delivered.`);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not retry delivery.');
    } finally {
      setRetrying(false);
    }
  }

  async function copyId() {
    try {
      await navigator.clipboard.writeText(code);
      notify('Order code copied to clipboard.');
    } catch {
      notify('Could not copy the order code.', 'error');
    }
  }

  const units = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const methodDetails = settings?.payments.find((item) => item.id === order.paymentMethod)?.details ?? '';

  return createPortal(
    <div
      className="drawer-layer"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={`Order ${code}`}>
        <div className="drawer-head">
          <div>
            <p className="eyebrow">Order</p>
            <h2>{code}</h2>
            <p className="drawer-date">
              {formatDateTime(order.createdAt)} · Internal #{order.number}
            </p>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close order details">
            <IconX size={17} />
          </button>
        </div>

        <div className="drawer-body">
          <div className="drawer-status-row">
            <OrderStatusPill status={order.status} />
            <button type="button" className="copy-btn" onClick={() => void copyId()} title={code}>
              <IconCopy size={13} /> {code}
            </button>
            <span className="pay-tag">
              <PaymentBadge method={order.paymentMethod} />
              {order.source && order.source !== 'manual' ? <span className="pay-source">via {order.source}</span> : null}
            </span>
          </div>

          {methodDetails ? <p className="pay-details">{methodDetails}</p> : null}

          <section>
            <p className="drawer-sec-title">Customer</p>
            <div className="customer-card">
              <span className="avatar">{initials(order.customerName)}</span>
              <div className="cust-text">
                <b>{order.customerName}</b>
                <a href={`mailto:${order.customerEmail}`}>{order.customerEmail}</a>
                {order.customerDiscordId ? <span className="cust-contact">Discord ID: {order.customerDiscordId}</span> : null}
                {order.customerTelegramId ? (
                  <span className="cust-contact">Telegram chat ID: {order.customerTelegramId}</span>
                ) : null}
              </div>
              <span className="cust-country">{order.country}</span>
            </div>
          </section>

          <section>
            <div className="drawer-sec-head">
              <p className="drawer-sec-title">Items · {units}</p>
              {order.status === 'paid' && undeliveredCount > 0 ? (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => void retryDelivery()}
                  disabled={retrying || busy !== null}
                >
                  <IconRefresh size={14} className={retrying ? 'spin' : undefined} />{' '}
                  {retrying ? 'Delivering…' : failedCount > 0 ? 'Retry delivery' : 'Deliver'}
                </button>
              ) : null}
            </div>
            <div className="drawer-items">
              {order.items.map((item) => (
                <div className="drawer-item" key={item.id}>
                  <div className="drawer-item-main">
                    <b>{item.productName}</b>
                    <small>
                      {item.quantity} × {money(item.unitPriceCents)}
                    </small>
                    <div className="drawer-delivery">
                      <DeliveryStatusPill status={item.deliveryStatus} />
                      {item.deliveredAt ? (
                        <span className="delivery-at">Delivered {formatDateTime(item.deliveredAt)}</span>
                      ) : null}
                    </div>
                    {item.deliveredContent ? <pre className="delivered-box">{item.deliveredContent}</pre> : null}
                    {item.deliveryError ? <p className="delivery-err">{item.deliveryError}</p> : null}
                  </div>
                  <span className="amt">{money(item.quantity * item.unitPriceCents)}</span>
                </div>
              ))}
            </div>
            <div className="totals">
              <div className="totals-row">
                <span>Subtotal</span>
                <span>{money(order.subtotalCents)}</span>
              </div>
              <div className="totals-row total">
                <span>Total</span>
                <span>{money(order.totalCents)}</span>
              </div>
            </div>
          </section>

          <section>
            <p className="drawer-sec-title">Payment status</p>
            <div className="status-grid">
              {ORDER_STATUSES.map((status) => (
                <button
                  key={status}
                  type="button"
                  className={`status-opt${order.status === status ? ' on' : ''}`}
                  disabled={busy !== null || retrying}
                  aria-pressed={order.status === status}
                  onClick={() => void changeStatus(status)}
                >
                  {busy === status ? 'Updating…' : orderStatusLabel(status)}
                </button>
              ))}
            </div>
            <p className="drawer-hint">
              Paid orders count toward revenue and trigger automatic delivery. Marking an order as refunded
              revokes licenses issued by it.
            </p>
            {error ? (
              <p className="form-error" role="alert">
                {error}
              </p>
            ) : null}
          </section>
        </div>
      </aside>
    </div>,
    document.body,
  );
}
