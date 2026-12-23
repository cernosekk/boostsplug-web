import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { formatDate, initials, money, pluralize } from '../format';
import { IconAlert, IconRefresh, IconSearch, IconUsers } from '../icons';
import { Link } from '../router';
import type { CustomerSummary } from '../types';

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

function CustomersSkeleton() {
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
            <span className="skel" style={{ height: 14, width: '70%' }} />
            <span className="skel" style={{ height: 14, width: 70 }} />
            <span className="skel" style={{ height: 14, width: 60 }} />
            <span className="skel" style={{ height: 14, width: 70, marginLeft: 'auto' }} />
          </div>
        ))}
      </div>
    </>
  );
}

export default function CustomersPage() {
  const [customers, setCustomers] = useState<CustomerSummary[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const list = await api.customers();
      setCustomers(list);
      setError(null);
    } catch (caught) {
      setError(messageOf(caught, 'Could not load customers.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const list = useMemo(() => customers ?? [], [customers]);
  const totalSpent = list.reduce((sum, customer) => sum + customer.totalSpentCents, 0);
  const averageSpend = list.length > 0 ? Math.round(totalSpent / list.length) : 0;
  const repeatCustomers = list.filter((customer) => customer.paidOrders > 1).length;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (customer) =>
        customer.name.toLowerCase().includes(q) ||
        customer.email.toLowerCase().includes(q) ||
        customer.country.toLowerCase().includes(q),
    );
  }, [list, query]);

  return (
    <div>
      <div className="page-head">
        <div>
          <p className="eyebrow">Audience</p>
          <h1>Customers</h1>
          <p className="page-sub">Everyone who has ordered from your store, grouped by email.</p>
        </div>
        <div className="page-actions">
          <button
            type="button"
            className="btn btn-ghost icon-btn"
            onClick={() => void load(true)}
            disabled={loading}
            aria-label="Refresh customers"
            title="Refresh"
          >
            <IconRefresh size={16} className={loading ? 'spin' : undefined} />
          </button>
        </div>
      </div>

      {error && customers ? (
        <div className="inline-error" role="alert">
          <IconAlert size={15} />
          <span>{error}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void load(true)}>
            Retry
          </button>
        </div>
      ) : null}

      {!customers && loading ? <CustomersSkeleton /> : null}

      {!customers && !loading ? (
        <section className="card error-card">
          <span className="error-icon">
            <IconAlert size={22} />
          </span>
          <h2>Could not load customers</h2>
          <p>{error ?? 'Something went wrong while loading customers.'}</p>
          <button type="button" className="btn btn-primary" onClick={() => void load()}>
            Try again
          </button>
        </section>
      ) : null}

      {customers ? (
        <>
          <section className="stat-strip" aria-label="Customer summary">
            <div className="strip-item">
              <span>Customers</span>
              <b>{pluralize(list.length, 'customer')}</b>
              <small>unique buyers</small>
            </div>
            <div className="strip-item">
              <span>Paid revenue</span>
              <b>{money(totalSpent)}</b>
              <small>across all customers</small>
            </div>
            <div className="strip-item">
              <span>Avg. spend</span>
              <b>{money(averageSpend)}</b>
              <small>per customer</small>
            </div>
            <div className="strip-item">
              <span>Repeat customers</span>
              <b>{repeatCustomers}</b>
              <small>{list.length > 0 ? `${Math.round((repeatCustomers / list.length) * 100)}% of buyers` : 'no buyers yet'}</small>
            </div>
          </section>

          <div className="filters">
            <div className="search">
              <IconSearch size={16} />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search customers by name, email or country…"
                aria-label="Search customers"
              />
            </div>
            <span className="filter-note">{pluralize(filtered.length, 'customer')}</span>
          </div>

          <section className="card flush">
            <div className="table-scroll">
              <table className="data-table customer-table">
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Country</th>
                    <th>Orders</th>
                    <th>Total spent</th>
                    <th>Last order</th>
                    <th className="num">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={6}>
                        <div className="empty in-table">
                          <span className="empty-icon">
                            <IconUsers size={20} />
                          </span>
                          <h3>{list.length === 0 ? 'No customers yet' : 'No customers match your search'}</h3>
                          <p>
                            {list.length === 0
                              ? 'Customer profiles appear automatically after their first order.'
                              : 'Try a different name, email or country.'}
                          </p>
                          {query ? (
                            <button type="button" className="btn btn-ghost" onClick={() => setQuery('')}>
                              Clear search
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filtered.map((customer) => (
                      <tr key={customer.email}>
                        <td>
                          <div className="cust-cell">
                            <span className="avatar">{initials(customer.name)}</span>
                            <div className="cust-text">
                              <span className="cust-name">{customer.name}</span>
                              <span className="cell-sub">{customer.email}</span>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className="country-cell">{customer.country || '—'}</span>
                        </td>
                        <td>
                          <span className="sold-main">{customer.orders}</span>
                          <small className="cell-sub">{customer.paidOrders} paid</small>
                        </td>
                        <td>
                          <b className="price">{money(customer.totalSpentCents)}</b>
                        </td>
                        <td>
                          <span className="date-cell">{formatDate(customer.lastOrderAt)}</span>
                        </td>
                        <td className="num">
                          <Link
                            to={`/orders?q=${encodeURIComponent(customer.email)}`}
                            className="btn btn-ghost btn-sm"
                          >
                            View orders
                          </Link>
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
                  ? pluralize(list.length, 'customer')
                  : `${filtered.length} of ${list.length} customers`}
              </span>
              {query ? (
                <button type="button" className="link-btn" onClick={() => setQuery('')}>
                  Clear search
                </button>
              ) : null}
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}
