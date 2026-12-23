import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api';
import { OrderDrawer } from '../components/OrderDrawer';
import { NewOrderModal } from '../components/NewOrderModal';
import { PaymentBadge } from '../components/PaymentBadge';
import { ORDER_STATUSES, OrderStatusPill, orderStatusLabel } from '../components/StatusPill';
import { formatDateTime, initials, itemSummary, money, pluralize } from '../format';
import { IconAlert, IconDownload, IconOrders, IconPlus, IconRefresh, IconSearch } from '../icons';
import { useRouter } from '../router';
import { useToast } from '../toast';
import type { Order, OrderStatus } from '../types';

type StatusFilter = 'all' | OrderStatus;
const STATUS_TABS: StatusFilter[] = ['all', ...ORDER_STATUSES];

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export function orderCode(order: Pick<Order, 'publicCode' | 'number'>): string {
  return order.publicCode || order.number;
}

function exportOrdersCsv(rows: Order[]): void {
  const esc = (value: string) => `"${value.replace(/"/g, '""')}"`;
  const header = ['Order', 'Date', 'Customer', 'Email', 'Country', 'Status', 'Payment', 'Items', 'Delivery', 'Subtotal', 'Total', 'Currency'];
  const lines = rows.map((order) =>
    [
      orderCode(order),
      order.createdAt,
      order.customerName,
      order.customerEmail,
      order.country,
      order.status,
      order.paymentMethod,
      order.items.map((item) => `${item.quantity}x ${item.productName}`).join('; '),
      order.items.map((item) => `${item.productName}: ${item.deliveryStatus}`).join('; '),
      (order.subtotalCents / 100).toFixed(2),
      (order.totalCents / 100).toFixed(2),
      'EUR',
    ]
      .map((value) => esc(String(value)))
      .join(','),
  );
  const csv = [header.map(esc).join(','), ...lines].join('\r\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `boostsplug-orders-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function OrdersSkeleton() {
  return (
    <>
      <div className="stat-strip strip-skel">
        {[0, 1, 2, 3].map((index) => (
          <div key={index} className="strip-item">
            <span className="skel" style={{ width: 80, height: 10 }} />
            <span className="skel" style={{ width: 120, height: 24, marginTop: 10 }} />
            <span className="skel" style={{ width: 90, height: 10, marginTop: 8 }} />
          </div>
        ))}
      </div>
      <div className="card flush">
        {[0, 1, 2, 3, 4, 5].map((index) => (
          <div key={index} className="skel-row skel-row-order">
            <span className="skel" style={{ height: 14, width: '55%' }} />
            <span className="skel" style={{ height: 14, width: '70%' }} />
            <span className="skel" style={{ height: 14, width: '70%' }} />
            <span className="skel" style={{ height: 22, width: 64, borderRadius: 99 }} />
            <span className="skel" style={{ height: 14, width: 60, marginLeft: 'auto' }} />
          </div>
        ))}
      </div>
    </>
  );
}

export default function OrdersPage() {
  const { search } = useRouter();
  const { notify } = useToast();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState(() => new URLSearchParams(search).get('q') ?? '');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [visible, setVisible] = useState(25);
  const [selected, setSelected] = useState<Order | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const openOrderId = useMemo(() => new URLSearchParams(search).get('order'), [search]);
  const openedOrderRef = useRef<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const list = await api.orders();
      setOrders(list);
      setError(null);
    } catch (caught) {
      setError(messageOf(caught, 'Could not load orders.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!orders || !openOrderId) return;
    if (openedOrderRef.current === openOrderId) return;
    const match = orders.find((order) => order.id === openOrderId);
    if (match) {
      openedOrderRef.current = openOrderId;
      setSelected(match);
    }
  }, [orders, openOrderId]);

  const list = useMemo(() => orders ?? [], [orders]);
  const paid = useMemo(() => list.filter((order) => order.status === 'paid'), [list]);
  const pending = useMemo(() => list.filter((order) => order.status === 'pending'), [list]);
  const refunded = useMemo(() => list.filter((order) => order.status === 'refunded'), [list]);
  const paidRevenue = paid.reduce((sum, order) => sum + order.totalCents, 0);
  const pendingRevenue = pending.reduce((sum, order) => sum + order.totalCents, 0);
  const refundedAmount = refunded.reduce((sum, order) => sum + order.totalCents, 0);

  const counts: Record<StatusFilter, number> = {
    all: list.length,
    paid: paid.length,
    pending: pending.length,
    refunded: refunded.length,
    cancelled: list.filter((order) => order.status === 'cancelled').length,
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return list.filter((order) => {
      if (statusFilter !== 'all' && order.status !== statusFilter) return false;
      if (!q) return true;
      return (
        orderCode(order).toLowerCase().includes(q) ||
        order.number.toLowerCase().includes(q) ||
        order.customerName.toLowerCase().includes(q) ||
        order.customerEmail.toLowerCase().includes(q) ||
        order.items.some((item) => item.productName.toLowerCase().includes(q))
      );
    });
  }, [list, query, statusFilter]);

  const shown = filtered.slice(0, visible);
  const hasFilters = query.trim() !== '' || statusFilter !== 'all';

  function changeStatusFilter(next: StatusFilter) {
    setStatusFilter(next);
    setVisible(25);
  }

  function clearFilters() {
    setQuery('');
    setStatusFilter('all');
    setVisible(25);
  }

  function handleUpdated(updated: Order) {
    setOrders((current) => (current ? current.map((order) => (order.id === updated.id ? updated : order)) : current));
    setSelected(updated);
  }

  function handleCreated(order: Order) {
    setNewOpen(false);
    setOrders((current) => (current ? [order, ...current.filter((item) => item.id !== order.id)] : current));
    setSelected(order);
    const failed = order.items.filter((item) => item.deliveryStatus === 'failed').length;
    if (failed > 0) {
      notify(`Order ${orderCode(order)} created - ${failed} delivery failed.`, 'error');
    } else if (order.status === 'paid') {
      notify(`Order ${orderCode(order)} created and delivered.`);
    } else {
      notify(`Order ${orderCode(order)} created.`);
    }
    void load(true);
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <p className="eyebrow">Sales</p>
          <h1>Orders</h1>
          <p className="page-sub">Track every order, customer and payment status in one place.</p>
        </div>
        <div className="page-actions">
          <button
            type="button"
            className="btn btn-ghost icon-btn"
            onClick={() => void load(true)}
            disabled={loading}
            aria-label="Refresh orders"
            title="Refresh"
          >
            <IconRefresh size={16} className={loading ? 'spin' : undefined} />
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              exportOrdersCsv(filtered);
              notify(`Exported ${pluralize(filtered.length, 'order')} to CSV.`);
            }}
            disabled={filtered.length === 0}
          >
            <IconDownload size={15} /> Export CSV
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setNewOpen(true)}>
            <IconPlus size={16} /> New order
          </button>
        </div>
      </div>

      {error && orders ? (
        <div className="inline-error" role="alert">
          <IconAlert size={15} />
          <span>{error}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void load(true)}>
            Retry
          </button>
        </div>
      ) : null}

      {!orders && loading ? <OrdersSkeleton /> : null}

      {!orders && !loading ? (
        <section className="card error-card">
          <span className="error-icon">
            <IconAlert size={22} />
          </span>
          <h2>Could not load orders</h2>
          <p>{error ?? 'Something went wrong while loading your orders.'}</p>
          <button type="button" className="btn btn-primary" onClick={() => void load()}>
            Try again
          </button>
        </section>
      ) : null}

      {orders ? (
        <>
          <section className="stat-strip" aria-label="Order summary">
            <div className="strip-item">
              <span>Paid revenue</span>
              <b>{money(paidRevenue)}</b>
              <small>{pluralize(paid.length, 'paid order')}</small>
            </div>
            <div className="strip-item">
              <span>Average order</span>
              <b>{paid.length > 0 ? money(Math.round(paidRevenue / paid.length)) : '—'}</b>
              <small>per paid order</small>
            </div>
            <div className="strip-item">
              <span>Pending</span>
              <b>{money(pendingRevenue)}</b>
              <small>{pluralize(pending.length, 'order')} awaiting payment</small>
            </div>
            <div className="strip-item">
              <span>Refunded</span>
              <b>{money(refundedAmount)}</b>
              <small>{pluralize(refunded.length, 'order')} returned</small>
            </div>
          </section>

          <div className="filters">
            <div className="search search-wide">
              <IconSearch size={16} />
              <input
                type="search"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setVisible(25);
                }}
                placeholder="Search order #, customer, email or product…"
                aria-label="Search orders"
              />
            </div>
            <div className="seg seg-scroll" role="group" aria-label="Filter by order status">
              {STATUS_TABS.map((option) => (
                <button
                  key={option}
                  type="button"
                  className={statusFilter === option ? 'on' : undefined}
                  aria-pressed={statusFilter === option}
                  onClick={() => changeStatusFilter(option)}
                >
                  {option === 'all' ? 'All' : orderStatusLabel(option)}{' '}
                  <span className="seg-count">{counts[option]}</span>
                </button>
              ))}
            </div>
          </div>

          <section className="card flush">
            <div className="table-scroll">
              <table className="data-table order-table">
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Customer</th>
                    <th>Items</th>
                    <th>Payment</th>
                    <th>Status</th>
                    <th className="num">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.length === 0 ? (
                    <tr>
                      <td colSpan={6}>
                        <div className="empty in-table">
                          <span className="empty-icon">
                            <IconOrders size={20} />
                          </span>
                          <h3>{list.length === 0 ? 'No orders yet' : 'No orders match your filters'}</h3>
                          <p>
                            {list.length === 0
                              ? 'Orders will appear here as soon as customers start checking out.'
                              : 'Try another search term or reset the status filter.'}
                          </p>
                          {hasFilters ? (
                            <button type="button" className="btn btn-ghost" onClick={clearFilters}>
                              Clear filters
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ) : (
                    shown.map((order) => (
                      <tr
                        key={order.id}
                        className="clickable"
                        tabIndex={0}
                        role="button"
                        aria-label={`View order ${orderCode(order)}`}
                        onClick={() => setSelected(order)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            setSelected(order);
                          }
                        }}
                      >
                        <td>
                          <div className="order-cell">
                            <span className="order-num">{orderCode(order)}</span>
                            <small>{formatDateTime(order.createdAt)}</small>
                          </div>
                        </td>
                        <td>
                          <div className="cust-cell">
                            <span className="avatar sm">{initials(order.customerName)}</span>
                            <div className="cust-text">
                              <span className="cust-name">{order.customerName}</span>
                              <span className="cell-sub">
                                {order.customerEmail}
                                {order.country ? ` · ${order.country}` : ''}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className="items-cell">{itemSummary(order.items)}</span>
                        </td>
                        <td>
                          <PaymentBadge method={order.paymentMethod} />
                        </td>
                        <td>
                          <OrderStatusPill status={order.status} />
                        </td>
                        <td className="num">
                          <b className="price">{money(order.totalCents)}</b>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <div className="table-foot">
              <span>
                {filtered.length === list.length
                  ? pluralize(list.length, 'order')
                  : `${filtered.length} of ${list.length} orders`}
              </span>
              <div className="table-foot-actions">
                {filtered.length > visible ? (
                  <button type="button" className="link-btn" onClick={() => setVisible((count) => count + 25)}>
                    Show more ({filtered.length - visible} remaining)
                  </button>
                ) : null}
                {hasFilters ? (
                  <button type="button" className="link-btn" onClick={clearFilters}>
                    Clear filters
                  </button>
                ) : null}
              </div>
            </div>
          </section>
        </>
      ) : null}

      {newOpen ? <NewOrderModal onClose={() => setNewOpen(false)} onCreated={handleCreated} /> : null}

      {selected ? <OrderDrawer order={selected} onClose={() => setSelected(null)} onUpdated={handleUpdated} /> : null}
    </div>
  );
}
