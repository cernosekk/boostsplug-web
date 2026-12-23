import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { SubscriptionStatusPill } from '../components/StatusPill';
import { formatDateTime, initials, pluralize } from '../format';
import { IconAlert, IconClock, IconRefresh, IconSearch } from '../icons';
import { useToast } from '../toast';
import type { SubscriptionRecord, SubscriptionStatus } from '../types';

type StatusFilter = 'all' | SubscriptionStatus;
const TABS: { id: StatusFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'expired', label: 'Expired' },
  { id: 'cancelled', label: 'Cancelled' },
];

const EXPIRING_SOON_MS = 7 * 864e5;

export default function SubscriptionsPage() {
  const { notify } = useToast();
  const [subscriptions, setSubscriptions] = useState<SubscriptionRecord[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<StatusFilter>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const list = await api.subscriptions();
      setSubscriptions(list);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load subscriptions.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const list = subscriptions ?? [];
  const counts = useMemo<Record<StatusFilter, number>>(
    () => ({
      all: list.length,
      active: list.filter((subscription) => subscription.status === 'active').length,
      expired: list.filter((subscription) => subscription.status === 'expired').length,
      cancelled: list.filter((subscription) => subscription.status === 'cancelled').length,
    }),
    [list],
  );
  const now = Date.now();
  const expiringSoon = useMemo(
    () =>
      list.filter(
        (subscription) =>
          subscription.status === 'active' &&
          subscription.expiresAt !== null &&
          new Date(subscription.expiresAt).getTime() > now &&
          new Date(subscription.expiresAt).getTime() - now <= EXPIRING_SOON_MS,
      ).length,
    [list, now],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return list.filter((subscription) => {
      if (tab !== 'all' && subscription.status !== tab) return false;
      if (!q) return true;
      return (
        subscription.productName.toLowerCase().includes(q) ||
        subscription.customerEmail.toLowerCase().includes(q) ||
        subscription.customerName.toLowerCase().includes(q) ||
        subscription.orderNumber.toLowerCase().includes(q)
      );
    });
  }, [list, tab, query]);

  const hasFilters = query.trim() !== '' || tab !== 'all';

  async function extend(subscription: SubscriptionRecord) {
    if (busyId) return;
    setBusyId(subscription.id);
    try {
      const updated = await api.extendSubscription(subscription.id);
      notify(
        updated.expiresAt
          ? `Subscription extended to ${formatDateTime(updated.expiresAt)}.`
          : 'Subscription extended.',
      );
      await load(true);
    } catch (caught) {
      notify(caught instanceof Error ? caught.message : 'Could not extend the subscription.', 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function cancel(subscription: SubscriptionRecord) {
    if (busyId) return;
    setBusyId(subscription.id);
    try {
      await api.cancelSubscription(subscription.id);
      notify('Subscription cancelled.');
      await load(true);
    } catch (caught) {
      notify(caught instanceof Error ? caught.message : 'Could not cancel the subscription.', 'error');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <p className="eyebrow">Access</p>
          <h1>Subscriptions</h1>
          <p className="page-sub">
            Recurring access created by paid subscription orders. Renewals extend from the current expiry.
          </p>
        </div>
        <div className="page-actions">
          <button
            type="button"
            className="btn btn-ghost icon-btn"
            onClick={() => void load(true)}
            disabled={loading}
            aria-label="Refresh subscriptions"
            title="Refresh"
          >
            <IconRefresh size={16} className={loading ? 'spin' : undefined} />
          </button>
        </div>
      </div>

      {error && subscriptions ? (
        <div className="inline-error" role="alert">
          <IconAlert size={15} />
          <span>{error}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void load(true)}>
            Retry
          </button>
        </div>
      ) : null}

      {!subscriptions && loading ? <p className="muted-line">Loading subscriptions…</p> : null}

      {!subscriptions && !loading ? (
        <section className="card error-card">
          <span className="error-icon">
            <IconAlert size={22} />
          </span>
          <h2>Could not load subscriptions</h2>
          <p>{error ?? 'Something went wrong while loading subscriptions.'}</p>
          <button type="button" className="btn btn-primary" onClick={() => void load()}>
            Try again
          </button>
        </section>
      ) : null}

      {subscriptions ? (
        <>
          <section className="stat-strip" aria-label="Subscription summary">
            <div className="strip-item">
              <span>Active</span>
              <b>{counts.active}</b>
              <small>{pluralize(counts.all, 'subscription')} total</small>
            </div>
            <div className="strip-item">
              <span>Expiring in 7 days</span>
              <b>{expiringSoon}</b>
              <small>{expiringSoon === 1 ? 'needs attention soon' : 'need attention soon'}</small>
            </div>
            <div className="strip-item">
              <span>Expired</span>
              <b>{counts.expired}</b>
              <small>past expiry date</small>
            </div>
            <div className="strip-item">
              <span>Cancelled</span>
              <b>{counts.cancelled}</b>
              <small>cancelled manually</small>
            </div>
          </section>

          <div className="filters">
            <div className="search search-wide">
              <IconSearch size={16} />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search product, customer or order…"
                aria-label="Search subscriptions"
              />
            </div>
            <div className="seg seg-scroll" role="group" aria-label="Filter by subscription status">
              {TABS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  className={tab === option.id ? 'on' : undefined}
                  aria-pressed={tab === option.id}
                  onClick={() => setTab(option.id)}
                >
                  {option.label} <span className="seg-count">{counts[option.id]}</span>
                </button>
              ))}
            </div>
          </div>

          <section className="card flush">
            <div className="table-scroll">
              <table className="data-table subscription-table">
                <colgroup>
                  <col className="col-product" />
                  <col className="col-customer" />
                  <col className="col-status" />
                  <col className="col-started" />
                  <col className="col-expires" />
                  <col className="col-order" />
                  <col className="col-actions" />
                </colgroup>
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Customer</th>
                    <th>Status</th>
                    <th>Started</th>
                    <th>Expires</th>
                    <th>Order</th>
                    <th className="num">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={7}>
                        <div className="empty in-table">
                          <span className="empty-icon">
                            <IconClock size={20} />
                          </span>
                          <h3>{list.length === 0 ? 'No subscriptions yet' : 'No subscriptions match your filters'}</h3>
                          <p>
                            {list.length === 0
                              ? 'Subscriptions appear here automatically when a paid order for a subscription product is delivered.'
                              : 'Try another search term or reset the status filter.'}
                          </p>
                          {hasFilters ? (
                            <button
                              type="button"
                              className="btn btn-ghost"
                              onClick={() => {
                                setQuery('');
                                setTab('all');
                              }}
                            >
                              Clear filters
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filtered.map((subscription) => (
                      <tr key={subscription.id}>
                        <td>
                          <span className="cell-strong" title={subscription.productName}>
                            {subscription.productName}
                          </span>
                        </td>
                        <td>
                          <div className="cust-cell">
                            <span className="avatar sm">{initials(subscription.customerName || subscription.customerEmail)}</span>
                            <div className="cust-text">
                              <span className="cust-name" title={subscription.customerName}>
                                {subscription.customerName || '—'}
                              </span>
                              <span className="cell-sub" title={subscription.customerEmail}>
                                {subscription.customerEmail}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td>
                          <SubscriptionStatusPill status={subscription.status} />
                        </td>
                        <td>
                          <span className="date-cell">{formatDateTime(subscription.startedAt)}</span>
                        </td>
                        <td>
                          <span className="date-cell">
                            {subscription.expiresAt ? formatDateTime(subscription.expiresAt) : '—'}
                          </span>
                        </td>
                        <td>
                          <span className="order-num" title={subscription.orderNumber}>
                            {subscription.orderNumber || '—'}
                          </span>
                        </td>
                        <td className="num">
                          <div className="table-actions">
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => void extend(subscription)}
                              disabled={busyId === subscription.id}
                            >
                              Extend
                            </button>
                            {subscription.status !== 'cancelled' ? (
                              <button
                                type="button"
                                className="btn-text-danger"
                                onClick={() => void cancel(subscription)}
                                disabled={busyId === subscription.id}
                              >
                                Cancel
                              </button>
                            ) : null}
                          </div>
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
                  ? pluralize(list.length, 'subscription')
                  : `${filtered.length} of ${list.length} subscriptions`}
              </span>
              {hasFilters ? (
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => {
                    setQuery('');
                    setTab('all');
                  }}
                >
                  Clear filters
                </button>
              ) : null}
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}
