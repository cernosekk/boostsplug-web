import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { CountryFlag } from '../components/CountryFlag';
import { PaymentBadge } from '../components/PaymentBadge';
import { ProductThumb } from '../components/ProductThumb';
import { RevenueChart } from '../components/RevenueChart';
import { orderStatusLabel } from '../components/StatusPill';
import { formatDateTime, formatRelativeTime, itemSummary, money, pluralize } from '../format';
import {
  IconAlert,
  IconArrowDown,
  IconArrowUp,
  IconCalendar,
  IconCard,
  IconChevronRight,
  IconOrders,
  IconPlus,
  IconRefresh,
  IconWallet,
} from '../icons';
import { Link } from '../router';
import type { OverviewData } from '../types';

const RANGES = [
  { id: '7d', label: '7 days', title: 'Last 7 days' },
  { id: '30d', label: '30 days', title: 'Last 30 days' },
  { id: '90d', label: '90 days', title: 'Last 90 days' },
] as const;

type RangeId = (typeof RANGES)[number]['id'];

function Delta({ value }: { value: number | null }) {
  if (value === null) {
    return <span className="delta flat">—</span>;
  }
  const up = value >= 0;
  return (
    <span className={`delta ${up ? 'up' : 'down'}`}>
      {up ? <IconArrowUp size={12} /> : <IconArrowDown size={12} />}
      {Math.abs(value).toFixed(1)}%
    </span>
  );
}

function OverviewSkeleton() {
  return (
    <>
      <div className="kpis">
        {[0, 1, 2, 3].map((index) => (
          <div key={index} className="kpi kpi-skel">
            <span className="skel" style={{ width: '42%', height: 10 }} />
            <span className="skel" style={{ width: '66%', height: 28, marginTop: 12 }} />
            <span className="skel" style={{ width: '52%', height: 10, marginTop: 10 }} />
          </div>
        ))}
      </div>
      <div className="overview-grid">
        <div className="card chart-card">
          <span className="skel" style={{ width: 190, height: 18 }} />
          <span className="skel" style={{ display: 'block', width: '100%', height: 200, marginTop: 20 }} />
        </div>
        <div className="card">
          <span className="skel" style={{ width: 140, height: 16 }} />
          <div style={{ display: 'grid', gap: 14, marginTop: 20 }}>
            {[0, 1, 2, 3].map((index) => (
              <span key={index} className="skel" style={{ width: `${90 - index * 10}%`, height: 16 }} />
            ))}
          </div>
        </div>
      </div>
      <div className="overview-grid bottom-grid">
        <div className="card flush">
          <div className="card-head">
            <span className="skel" style={{ width: 150, height: 16 }} />
          </div>
          <div style={{ display: 'grid', gap: 12, padding: 20 }}>
            {[0, 1, 2, 3].map((index) => (
              <span key={index} className="skel" style={{ width: '100%', height: 18 }} />
            ))}
          </div>
        </div>
        <div className="card flush">
          <div className="card-head">
            <span className="skel" style={{ width: 140, height: 16 }} />
          </div>
          <div style={{ display: 'grid', gap: 12, padding: 20 }}>
            {[0, 1, 2].map((index) => (
              <span key={index} className="skel" style={{ width: '100%', height: 18 }} />
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

export default function OverviewPage() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [range, setRange] = useState<RangeId>('30d');
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const result = await api.overview();
      setData(result);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load the overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const selectedRange = RANGES.find((item) => item.id === range) ?? RANGES[1];
  const series = data?.series[range] ?? [];
  const rangeRevenue = series.reduce((sum, point) => sum + point.revenueCents, 0);
  const rangeOrders = series.reduce((sum, point) => sum + point.orders, 0);
  const topMax = data?.topProducts[0]?.revenueCents ?? 0;

  return (
    <div>
      <div className="page-head">
        <div>
          <p className="eyebrow">Overview</p>
          <h1>Store overview</h1>
          <p className="page-sub">Revenue, orders and best sellers across your store.</p>
        </div>
        <div className="page-actions">
          <button
            type="button"
            className="btn btn-ghost icon-btn"
            onClick={() => void load(true)}
            disabled={loading}
            aria-label="Refresh overview"
            title="Refresh"
          >
            <IconRefresh size={16} className={loading ? 'spin' : undefined} />
          </button>
          <Link to="/products?new=1" className="btn btn-primary">
            <IconPlus size={16} /> New product
          </Link>
        </div>
      </div>

      {error && data ? (
        <div className="inline-error" role="alert">
          <IconAlert size={15} />
          <span>{error}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void load(true)}>
            Retry
          </button>
        </div>
      ) : null}

      {!data && loading ? <OverviewSkeleton /> : null}

      {!data && !loading ? (
        <section className="card error-card">
          <span className="error-icon">
            <IconAlert size={22} />
          </span>
          <h2>Could not load the overview</h2>
          <p>{error ?? 'Something went wrong while loading your store data.'}</p>
          <button type="button" className="btn btn-primary" onClick={() => void load()}>
            Try again
          </button>
        </section>
      ) : null}

      {data ? (
        <>
          <div className="kpis">
            <div className="kpi">
              <span className="kpi-label">Total revenue</span>
              <span className="kpi-value">{money(data.allTime.revenueCents)}</span>
              <span className="kpi-meta">{pluralize(data.allTime.paidOrders, 'paid order')} all time</span>
              <span className="kpi-icon">
                <IconWallet size={20} />
              </span>
            </div>
            <div className="kpi">
              <span className="kpi-label">This month</span>
              <span className="kpi-value">{money(data.month.revenueCents)}</span>
              <span className="kpi-meta">
                <Delta value={data.month.progress} /> vs previous month
              </span>
              <span className="kpi-icon">
                <IconCalendar size={20} />
              </span>
            </div>
            <div className="kpi">
              <span className="kpi-label">Last 30 days</span>
              <span className="kpi-value">{money(data.last30.revenueCents)}</span>
              <span className="kpi-meta">
                <Delta value={data.last30.progress} /> {pluralize(data.last30.paidOrders, 'paid order')}
              </span>
              <span className="kpi-icon">
                <IconOrders size={20} />
              </span>
            </div>
            <div className="kpi">
              <span className="kpi-label">Average order</span>
              <span className="kpi-value">{money(data.allTime.aovCents)}</span>
              <span className="kpi-meta">per paid order</span>
              <span className="kpi-icon">
                <IconCard size={20} />
              </span>
            </div>
          </div>

          <div className="overview-grid">
            <section className="card chart-card" aria-labelledby="chart-title">
              <div className="chart-top">
                <div>
                  <div className="chart-stats">
                    <span className="chart-total">{money(rangeRevenue)}</span>
                    <span className="chart-orders">
                      {pluralize(rangeOrders, 'paid order')} · {selectedRange.title.toLowerCase()}
                    </span>
                  </div>
                  <p className="card-sub" id="chart-title">
                    Net revenue before payment fees. Refunds excluded.
                  </p>
                </div>
                <div className="seg" role="tablist" aria-label="Revenue chart range">
                  {RANGES.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={range === item.id}
                      className={range === item.id ? 'on' : undefined}
                      onClick={() => setRange(item.id)}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
              <RevenueChart points={series} />
              <div className="chart-foot">
                <span>
                  <i className="legend-dot" />
                  Paid revenue
                </span>
                <span className="right">
                  Pending {money(data.pending.revenueCents)} · {pluralize(data.pending.orders, 'order')}
                </span>
                <span>
                  Refunded {money(data.refunded.amountCents)} · {pluralize(data.refunded.orders, 'order')}
                </span>
              </div>
            </section>

            <section className="card top-card" aria-labelledby="top-products-title">
              <div className="card-head">
                <div>
                  <h2 id="top-products-title">Top products</h2>
                  <p className="card-sub">By revenue · paid orders</p>
                </div>
                <Link to="/products" className="link-more">
                  Products <IconChevronRight size={14} />
                </Link>
              </div>
              {data.topProducts.length === 0 ? (
                <p className="muted-line">No product sales yet.</p>
              ) : (
                <ol className="top-list">
                  {data.topProducts.map((product, index) => {
                    const share = topMax > 0 ? Math.max(6, Math.round((product.revenueCents / topMax) * 100)) : 0;
                    return (
                      <li key={`${product.id ?? product.name}-${index}`} className="top-row">
                        <span className="top-rank">{String(index + 1).padStart(2, '0')}</span>
                        <div className="top-main">
                          <div className="top-line">
                            <b>{product.name}</b>
                            <span>{money(product.revenueCents)}</span>
                          </div>
                          <div className="top-meta">
                            {product.category ?? 'Product'} · {pluralize(product.units, 'unit')}
                          </div>
                          <div className="top-bar">
                            <i style={{ width: `${share}%` }} />
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </section>
          </div>

          <div className="overview-grid bottom-grid">
            <section className="card flush recent-card" aria-labelledby="recent-orders-title">
              <div className="card-head">
                <div>
                  <h2 id="recent-orders-title">Recent orders</h2>
                  <p className="card-sub">Latest activity from your store</p>
                </div>
                <Link to="/orders" className="link-more">
                  All orders <IconChevronRight size={14} />
                </Link>
              </div>
              {data.recentOrders.length === 0 ? (
                <div className="empty in-table">
                  <span className="empty-icon">
                    <IconOrders size={20} />
                  </span>
                  <h3>No orders yet</h3>
                  <p>Orders will show up here as soon as customers start checking out.</p>
                </div>
              ) : (
                <div className="recent-list">
                  {data.recentOrders.map((order) => {
                    const firstItem = order.items[0];
                    return (
                      <Link
                        key={order.id}
                        to={`/orders?order=${encodeURIComponent(order.id)}`}
                        className="recent-row"
                        title={`${order.publicCode || order.number} · ${order.customerName} · ${formatDateTime(order.createdAt)}`}
                      >
                        <ProductThumb
                          name={firstItem?.productName ?? order.publicCode ?? order.number}
                          imageUrl={firstItem?.imageUrl}
                          className="thumb thumb-sm"
                        />
                        <div className="recent-main">
                          <b className="recent-title">{itemSummary(order.items)}</b>
                          <div className="recent-sub">
                            <span className="recent-customer">{order.customerName}</span>
                            <CountryFlag country={order.country} />
                            <span className="recent-email">{order.customerEmail}</span>
                          </div>
                        </div>
                        <div className="recent-side">
                          <span className="recent-pay">
                            <PaymentBadge method={order.paymentMethod} iconOnly />
                            <b className="recent-total">{money(order.totalCents)}</b>
                          </span>
                          <span className={`recent-state ${order.status}`}>
                            <i />
                            {orderStatusLabel(order.status)}
                          </span>
                          <span className="recent-time">{formatRelativeTime(order.createdAt, now)}</span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="card flush stock-card" aria-labelledby="inventory-title">
              <div className="card-head">
                <div>
                  <h2 id="inventory-title">Inventory alerts</h2>
                  <p className="card-sub">Low stock and unavailable items</p>
                </div>
                <Link to="/products" className="link-more">
                  Manage <IconChevronRight size={14} />
                </Link>
              </div>
              {data.lowStock.length === 0 ? (
                <p className="muted-line pad-line">All products are comfortably stocked.</p>
              ) : (
                <ul className="stock-list">
                  {data.lowStock.map((item) => (
                    <li key={item.id}>
                      <span className={`stock-ico${item.stock === 0 ? ' out' : ''}`}>
                        <IconAlert size={15} />
                      </span>
                      <div className="stock-text">
                        <b title={item.name}>{item.name}</b>
                        <small>{item.category}</small>
                      </div>
                      <span className={`stock-tag${item.stock === 0 ? ' out' : ''}`}>
                        {item.stock === 0 ? 'Out of stock' : `${item.stock} left`}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      ) : null}
    </div>
  );
}
