import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { ProductModal } from '../components/ProductModal';
import { ProductThumb } from '../components/ProductThumb';
import { StockPoolModal } from '../components/StockPoolModal';
import { PRODUCT_STATUSES, ProductStatusPill } from '../components/StatusPill';
import { formatNumber, fulfillmentLabel, money, pluralize, saleLabel } from '../format';
import { IconAlert, IconBox, IconEdit, IconPlus, IconRefresh, IconSearch } from '../icons';
import { useSettings } from '../settings';
import { useRouter } from '../router';
import { useToast } from '../toast';
import type { Meta, Product, ProductStatus } from '../types';

type StatusFilter = 'all' | (typeof PRODUCT_STATUSES)[number];

const STATUS_TABS: { id: StatusFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'on_hold', label: 'On hold' },
  { id: 'draft', label: 'Draft' },
];

const FALLBACK_CATEGORIES = ['Claims', 'Plans', 'Boosts', 'Accounts', 'Licenses', 'Sources'];

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

function StockCell({ product, threshold }: { product: Product; threshold: number }) {
  if (product.fulfillment === 'license') return <span className="stock-unlimited">Generated</span>;
  if (product.fulfillment === 'webhook') return <span className="stock-unlimited">Webhook</span>;
  if (product.stock === null) return <span className="stock-unlimited">Unlimited</span>;
  if (product.stock === 0) return <span className="stock-badge out">Out of stock</span>;
  if (product.stock <= threshold) return <span className="stock-badge low">{product.stock} left</span>;
  return <span className="stock-normal">{formatNumber(product.stock)}</span>;
}

function ProductsSkeleton() {
  return (
    <div className="card flush">
      <div className="filters">
        <span className="skel" style={{ width: 260, height: 40 }} />
        <span className="skel" style={{ width: 300, height: 36 }} />
      </div>
      {[0, 1, 2, 3, 4, 5].map((index) => (
        <div key={index} className="skel-row">
          <span className="skel skel-thumb" />
          <span className="skel" style={{ height: 14, width: '60%' }} />
          <span className="skel" style={{ height: 14, width: 60 }} />
          <span className="skel" style={{ height: 14, width: 50 }} />
          <span className="skel" style={{ height: 22, width: 68, borderRadius: 99 }} />
          <span className="skel" style={{ height: 32, width: 70, marginLeft: 'auto' }} />
        </div>
      ))}
    </div>
  );
}

export default function ProductsPage() {
  const { search, navigate } = useRouter();
  const { notify } = useToast();
  const { settings } = useSettings();
  const lowStockThreshold = settings?.store.lowStockThreshold ?? 8;
  const [products, setProducts] = useState<Product[] | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [category, setCategory] = useState('all');
  const [modal, setModal] = useState<{ product: Product | null } | null>(null);
  const [poolProduct, setPoolProduct] = useState<Product | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [items, metaData] = await Promise.all([api.products(), api.meta()]);
      setProducts(items);
      setMeta(metaData);
      setError(null);
    } catch (caught) {
      setError(messageOf(caught, 'Could not load products.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const params = new URLSearchParams(search);
    if (params.get('new') === '1') {
      setModal({ product: null });
      params.delete('new');
      const qs = params.toString();
      navigate(`/products${qs ? `?${qs}` : ''}`, { replace: true });
    }
  }, [search, navigate]);

  const list = products ?? [];
  const counts: Record<StatusFilter, number> = useMemo(
    () => ({
      all: list.length,
      active: list.filter((product) => product.status === 'active').length,
      on_hold: list.filter((product) => product.status === 'on_hold').length,
      draft: list.filter((product) => product.status === 'draft').length,
    }),
    [list],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return list.filter((product) => {
      if (statusFilter !== 'all' && product.status !== statusFilter) return false;
      if (category !== 'all' && product.category !== category) return false;
      if (!q) return true;
      return (
        product.name.toLowerCase().includes(q) ||
        product.category.toLowerCase().includes(q) ||
        product.description.toLowerCase().includes(q)
      );
    });
  }, [list, query, statusFilter, category]);

  const hasFilters = query.trim() !== '' || statusFilter !== 'all' || category !== 'all';

  const clearFilters = useCallback(() => {
    setQuery('');
    setStatusFilter('all');
    setCategory('all');
  }, []);

  const handleSaved = useCallback(
    (_product: Product, mode: 'create' | 'edit') => {
      setModal(null);
      notify(mode === 'create' ? 'Product created.' : 'Product updated.');
      void load(true);
    },
    [notify, load],
  );

  const handleDeleted = useCallback(
    (_id: string) => {
      setModal(null);
      notify('Product deleted.');
      void load(true);
    },
    [notify, load],
  );

  const categories = meta?.categories ?? FALLBACK_CATEGORIES;

  return (
    <div>
      <div className="page-head">
        <div>
          <p className="eyebrow">Catalog</p>
          <h1>Products</h1>
          <p className="page-sub">Manage prices, stock and availability. Changes are saved straight to your store.</p>
        </div>
        <div className="page-actions">
          <button
            type="button"
            className="btn btn-ghost icon-btn"
            onClick={() => void load(true)}
            disabled={loading}
            aria-label="Refresh products"
            title="Refresh"
          >
            <IconRefresh size={16} className={loading ? 'spin' : undefined} />
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setModal({ product: null })}>
            <IconPlus size={16} /> Add product
          </button>
        </div>
      </div>

      {error && products ? (
        <div className="inline-error" role="alert">
          <IconAlert size={15} />
          <span>{error}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void load(true)}>
            Retry
          </button>
        </div>
      ) : null}

      {!products && loading ? <ProductsSkeleton /> : null}

      {!products && !loading ? (
        <section className="card error-card">
          <span className="error-icon">
            <IconAlert size={22} />
          </span>
          <h2>Could not load products</h2>
          <p>{error ?? 'Something went wrong while loading your catalog.'}</p>
          <button type="button" className="btn btn-primary" onClick={() => void load()}>
            Try again
          </button>
        </section>
      ) : null}

      {products ? (
        <>
          <div className="filters">
            <div className="search">
              <IconSearch size={16} />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search products…"
                aria-label="Search products"
              />
            </div>
            <div className="seg seg-scroll" role="group" aria-label="Filter by status">
              {STATUS_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={statusFilter === tab.id ? 'on' : undefined}
                  aria-pressed={statusFilter === tab.id}
                  onClick={() => setStatusFilter(tab.id)}
                >
                  {tab.label} <span className="seg-count">{counts[tab.id]}</span>
                </button>
              ))}
            </div>
            <select
              className="input select filter-select"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              aria-label="Filter by category"
            >
              <option value="all">All categories</option>
              {categories.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>

          <section className="card flush">
            <div className="table-scroll">
              <table className="data-table product-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Price</th>
                    <th>Stock</th>
                    <th>Sold</th>
                    <th>Status</th>
                    <th className="num">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={6}>
                        <div className="empty in-table">
                          <span className="empty-icon">
                            <IconPlus size={20} />
                          </span>
                          <h3>{list.length === 0 ? 'No products yet' : 'No products match your filters'}</h3>
                          <p>
                            {list.length === 0
                              ? 'Create your first product to start selling.'
                              : 'Try a different search or clear the active filters.'}
                          </p>
                          {list.length === 0 ? (
                            <button type="button" className="btn btn-primary" onClick={() => setModal({ product: null })}>
                              <IconPlus size={15} /> Add product
                            </button>
                          ) : (
                            <button type="button" className="btn btn-ghost" onClick={clearFilters}>
                              Clear filters
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filtered.map((product) => (
                      <tr key={product.id} onDoubleClick={() => setModal({ product })}>
                        <td>
                          <div className="prod-cell">
                            <ProductThumb name={product.name} imageUrl={product.imageUrl} />
                            <div className="prod-text">
                              <span className="prod-name">{product.name}</span>
                              <span className="prod-meta">
                                {product.category} <i /> {saleLabel(product.saleType, product.durationDays)} <i />{' '}
                                {fulfillmentLabel(product.fulfillment)}
                              </span>
                              {product.productId ? (
                                <span className="prod-sku" title={`Product ID: ${product.productId}`}>
                                  {product.productId}
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </td>
                        <td className="nowrap">
                          <b className="price">{money(product.priceCents)}</b>
                        </td>
                        <td>
                          <StockCell product={product} threshold={lowStockThreshold} />
                        </td>
                        <td>
                          <span className="sold-main">{formatNumber(product.unitsSold)} sold</span>
                          {product.revenueCents > 0 ? (
                            <small className="cell-sub">{money(product.revenueCents)}</small>
                          ) : null}
                        </td>
                        <td>
                          <ProductStatusPill status={product.status as ProductStatus} />
                        </td>
                        <td className="num">
                          <div className="table-actions">
                            {product.fulfillment === 'stock' ? (
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                onClick={() => setPoolProduct(product)}
                                aria-label={`Manage stock for ${product.name}`}
                              >
                                <IconBox size={14} /> Stock
                              </button>
                            ) : null}
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => setModal({ product })}
                              aria-label={`Edit ${product.name}`}
                            >
                              <IconEdit size={14} /> Edit
                            </button>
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
                  ? pluralize(list.length, 'product')
                  : `${filtered.length} of ${list.length} products`}
              </span>
              {hasFilters ? (
                <button type="button" className="link-btn" onClick={clearFilters}>
                  Clear filters
                </button>
              ) : null}
            </div>
          </section>
        </>
      ) : null}

      {modal ? (
        <ProductModal
          product={modal.product}
          categories={categories}
          onClose={() => setModal(null)}
          onSaved={handleSaved}
          onDeleted={handleDeleted}
        />
      ) : null}

      {poolProduct ? (
        <StockPoolModal
          product={poolProduct}
          onClose={() => setPoolProduct(null)}
          onChanged={() => void load(true)}
        />
      ) : null}
    </div>
  );
}
