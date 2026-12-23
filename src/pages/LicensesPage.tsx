import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { LicenseStatusPill } from '../components/StatusPill';
import { formatDate, formatDateTime, pluralize } from '../format';
import { IconAlert, IconCopy, IconKey, IconRefresh, IconSearch } from '../icons';
import { useToast } from '../toast';
import type { LicenseRecord, LicenseStatus } from '../types';

type StatusFilter = 'all' | LicenseStatus;
const TABS: { id: StatusFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'expired', label: 'Expired' },
  { id: 'revoked', label: 'Revoked' },
];

export default function LicensesPage() {
  const { notify } = useToast();
  const [licenses, setLicenses] = useState<LicenseRecord[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<StatusFilter>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const list = await api.licenses();
      setLicenses(list);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load licenses.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const list = licenses ?? [];
  const counts = useMemo<Record<StatusFilter, number>>(
    () => ({
      all: list.length,
      active: list.filter((license) => license.status === 'active').length,
      expired: list.filter((license) => license.status === 'expired').length,
      revoked: list.filter((license) => license.status === 'revoked').length,
    }),
    [list],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return list.filter((license) => {
      if (tab !== 'all' && license.status !== tab) return false;
      if (!q) return true;
      return (
        license.key.toLowerCase().includes(q) ||
        license.customerEmail.toLowerCase().includes(q) ||
        license.productName.toLowerCase().includes(q) ||
        license.orderNumber.toLowerCase().includes(q)
      );
    });
  }, [list, tab, query]);

  const hasFilters = query.trim() !== '' || tab !== 'all';

  async function copyKey(key: string) {
    try {
      await navigator.clipboard.writeText(key);
      notify('License key copied.');
    } catch {
      notify('Could not copy the license key.', 'error');
    }
  }

  async function revoke(license: LicenseRecord) {
    if (busyId) return;
    setBusyId(license.id);
    try {
      await api.revokeLicense(license.id);
      notify('License revoked.');
      await load(true);
    } catch (caught) {
      notify(caught instanceof Error ? caught.message : 'Could not revoke the license.', 'error');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <p className="eyebrow">Access</p>
          <h1>Licenses</h1>
          <p className="page-sub">Every key issued by license delivery, with expiry, customer and revocation.</p>
        </div>
        <div className="page-actions">
          <button
            type="button"
            className="btn btn-ghost icon-btn"
            onClick={() => void load(true)}
            disabled={loading}
            aria-label="Refresh licenses"
            title="Refresh"
          >
            <IconRefresh size={16} className={loading ? 'spin' : undefined} />
          </button>
        </div>
      </div>

      {error && licenses ? (
        <div className="inline-error" role="alert">
          <IconAlert size={15} />
          <span>{error}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void load(true)}>
            Retry
          </button>
        </div>
      ) : null}

      {!licenses && loading ? <p className="muted-line">Loading licenses…</p> : null}

      {!licenses && !loading ? (
        <section className="card error-card">
          <span className="error-icon">
            <IconAlert size={22} />
          </span>
          <h2>Could not load licenses</h2>
          <p>{error ?? 'Something went wrong while loading licenses.'}</p>
          <button type="button" className="btn btn-primary" onClick={() => void load()}>
            Try again
          </button>
        </section>
      ) : null}

      {licenses ? (
        <>
          <section className="stat-strip" aria-label="License summary">
            <div className="strip-item">
              <span>Total licenses</span>
              <b>{pluralize(counts.all, 'key')}</b>
              <small>issued by paid orders</small>
            </div>
            <div className="strip-item">
              <span>Active</span>
              <b>{counts.active}</b>
              <small>valid right now</small>
            </div>
            <div className="strip-item">
              <span>Expired</span>
              <b>{counts.expired}</b>
              <small>past expiry date</small>
            </div>
            <div className="strip-item">
              <span>Revoked</span>
              <b>{counts.revoked}</b>
              <small>manually or by refund</small>
            </div>
          </section>

          <div className="filters">
            <div className="search search-wide">
              <IconSearch size={16} />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search key, product, customer or order…"
                aria-label="Search licenses"
              />
            </div>
            <div className="seg seg-scroll" role="group" aria-label="Filter by license status">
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
              <table className="data-table license-table">
                <colgroup>
                  <col className="col-key" />
                  <col className="col-product" />
                  <col className="col-customer" />
                  <col className="col-order" />
                  <col className="col-issued" />
                  <col className="col-expires" />
                  <col className="col-status" />
                  <col className="col-actions" />
                </colgroup>
                <thead>
                  <tr>
                    <th>License key</th>
                    <th>Product</th>
                    <th>Customer</th>
                    <th>Order</th>
                    <th>Issued</th>
                    <th>Expires</th>
                    <th>Status</th>
                    <th className="num">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={8}>
                        <div className="empty in-table">
                          <span className="empty-icon">
                            <IconKey size={20} />
                          </span>
                          <h3>{list.length === 0 ? 'No licenses yet' : 'No licenses match your filters'}</h3>
                          <p>
                            {list.length === 0
                              ? 'Keys appear here automatically when a paid order for a license product is delivered.'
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
                    filtered.map((license) => (
                      <tr key={license.id}>
                        <td>
                          <span className="key-cell">
                            <span className="mono-key" title={license.key}>
                              {license.key}
                            </span>
                            <button
                              type="button"
                              className="key-copy"
                              onClick={() => void copyKey(license.key)}
                              aria-label={`Copy ${license.key}`}
                              title="Copy key"
                            >
                              <IconCopy size={13} />
                            </button>
                          </span>
                        </td>
                        <td>
                          <span className="cell-strong" title={license.productName}>
                            {license.productName}
                          </span>
                        </td>
                        <td>
                          <span className="cell-strong cust-email" title={license.customerEmail}>
                            {license.customerEmail || '—'}
                          </span>
                        </td>
                        <td>
                          <span className="order-num" title={license.orderNumber}>
                            {license.orderNumber || '—'}
                          </span>
                        </td>
                        <td>
                          <span className="date-cell">{formatDate(license.issuedAt)}</span>
                        </td>
                        <td>
                          <span className="date-cell">
                            {license.expiresAt ? formatDateTime(license.expiresAt) : 'Lifetime'}
                          </span>
                        </td>
                        <td>
                          <LicenseStatusPill status={license.status} />
                        </td>
                        <td className="num">
                          {license.status !== 'revoked' ? (
                            <button
                              type="button"
                              className="btn-text-danger"
                              onClick={() => void revoke(license)}
                              disabled={busyId === license.id}
                            >
                              {busyId === license.id ? 'Revoking…' : 'Revoke'}
                            </button>
                          ) : (
                            <span className="stock-unlimited">—</span>
                          )}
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
                  ? pluralize(list.length, 'license')
                  : `${filtered.length} of ${list.length} licenses`}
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
