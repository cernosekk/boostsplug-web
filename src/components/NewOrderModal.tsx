import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ApiError, api } from '../api';
import { money } from '../format';
import { IconPlus, IconTrash } from '../icons';
import { DEFAULT_METHOD_OPTIONS } from '../payments';
import { useSettings } from '../settings';
import type { Order, Product } from '../types';
import { Modal } from './Modal';

interface NewOrderModalProps {
  onClose: () => void;
  onCreated: (order: Order) => void;
}

interface Row {
  key: number;
  productId: string;
  quantity: string;
}

function errorText(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    const parts = [error.message, ...error.details].filter(Boolean);
    return parts.join(' ');
  }
  return error instanceof Error && error.message ? error.message : fallback;
}

export function NewOrderModal({ onClose, onCreated }: NewOrderModalProps) {
  const { settings } = useSettings();
  const [products, setProducts] = useState<Product[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [discordId, setDiscordId] = useState('');
  const [telegramChatId, setTelegramChatId] = useState('');
  const [country, setCountry] = useState('');
  const [method, setMethod] = useState('cards');
  const [status, setStatus] = useState<'paid' | 'pending'>('paid');
  const [rows, setRows] = useState<Row[]>([{ key: 1, productId: '', quantity: '1' }]);
  const [nextKey, setNextKey] = useState(2);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const methods = useMemo(() => {
    if (!settings) return DEFAULT_METHOD_OPTIONS;
    const list: { id: string; label: string; details: string }[] = [];
    if (settings.gateways.stripe.enabled) {
      list.push({ id: 'cards', label: 'Cards', details: 'Processed via Stripe.' });
    }
    if (settings.gateways.crypto.enabled) {
      const coins = settings.gateways.crypto.coins
        .filter((coin) => coin.enabled)
        .map((coin) => coin.symbol)
        .join(', ');
      list.push({
        id: 'crypto',
        label: 'Crypto',
        details: coins ? `Accepted coins: ${coins}.` : 'No coins enabled in Settings → Crypto.',
      });
    }
    return list;
  }, [settings]);
  const methodKey = methods.map((item) => item.id).join(',');

  useEffect(() => {
    if (methods.length > 0 && !methods.some((item) => item.id === method)) {
      setMethod(methods[0]!.id);
    }
  }, [methodKey, method, methods]);

  useEffect(() => {
    let alive = true;
    api
      .products()
      .then((list) => {
        if (!alive) return;
        const sellable = list.filter((product) => product.status !== 'draft');
        setProducts(sellable);
        setRows([{ key: 1, productId: sellable[0]?.id ?? '', quantity: '1' }]);
      })
      .catch((caught) => {
        if (alive) setLoadError(errorText(caught, 'Could not load products.'));
      });
    return () => {
      alive = false;
    };
  }, []);

  const list = products ?? [];
  const selectedMethod = methods.find((item) => item.id === method);
  const totalCents = rows.reduce((sum, row) => {
    const product = list.find((item) => item.id === row.productId);
    const qty = Number(row.quantity);
    if (!product || !Number.isInteger(qty) || qty < 1) return sum;
    return sum + product.priceCents * qty;
  }, 0);

  function updateRow(key: number, patch: Partial<Row>) {
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  }

  function addRow() {
    const used = new Set(rows.map((row) => row.productId));
    const next = list.find((product) => !used.has(product.id)) ?? list[0];
    setRows((current) => [...current, { key: nextKey, productId: next?.id ?? '', quantity: '1' }]);
    setNextKey((value) => value + 1);
  }

  function removeRow(key: number) {
    setRows((current) => (current.length <= 1 ? current : current.filter((row) => row.key !== key)));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError(null);
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    if (!trimmedName) {
      setError('Customer name is required.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Enter a valid customer email.');
      return;
    }
    if (methods.length === 0) {
      setError('Enable a payment method in Settings first.');
      return;
    }
    const trimmedDiscord = discordId.trim();
    if (trimmedDiscord && !/^\d+$/.test(trimmedDiscord)) {
      setError('Discord ID must be numeric (digits only).');
      return;
    }
    const trimmedTelegram = telegramChatId.trim();
    if (trimmedTelegram && !/^-?\d+$/.test(trimmedTelegram)) {
      setError('Telegram chat ID must be numeric (digits, optional leading -).');
      return;
    }
    const items: { productId: string; quantity: number }[] = [];
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i]!;
      if (!row.productId) {
        setError(`Pick a product for item ${i + 1}.`);
        return;
      }
      if (!/^\d+$/.test(row.quantity.trim())) {
        setError(`Quantity for item ${i + 1} must be a whole number.`);
        return;
      }
      const quantity = Number(row.quantity);
      if (quantity < 1 || quantity > 100) {
        setError(`Quantity for item ${i + 1} must be between 1 and 100.`);
        return;
      }
      items.push({ productId: row.productId, quantity });
    }
    if (items.length === 0) {
      setError('Add at least one item.');
      return;
    }

    setBusy(true);
    try {
      const order = await api.createOrder({
        customerName: trimmedName,
        customerEmail: trimmedEmail,
        customerDiscordId: trimmedDiscord || undefined,
        customerTelegramId: trimmedTelegram || undefined,
        country: country.trim() || undefined,
        paymentMethod: method,
        status,
        items,
      });
      onCreated(order);
    } catch (caught) {
      setError(errorText(caught, 'Could not create the order.'));
      setBusy(false);
    }
  }

  return (
    <Modal
      title="New order"
      subtitle="Creates an order in your store. Paid orders are delivered automatically right away."
      onClose={() => {
        if (!busy) onClose();
      }}
      width={620}
    >
      {loadError ? (
        <p className="form-error" role="alert">
          {loadError}
        </p>
      ) : null}
      {!products && !loadError ? <p className="muted-line">Loading products…</p> : null}
      {products && products.length === 0 ? (
        <p className="field-note">There are no sellable products yet. Create a product first, then come back to place an order.</p>
      ) : null}

      {products && products.length > 0 ? (
        <form onSubmit={handleSubmit} noValidate>
          <div className="form-grid">
            <div className="field full">
              <label htmlFor="no-name">Customer name</label>
              <input
                id="no-name"
                className="input"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="e.g. Jan Novák"
                maxLength={120}
                autoFocus
              />
            </div>
            <div className="field">
              <label htmlFor="no-email">Customer email</label>
              <input
                id="no-email"
                className="input"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="buyer@example.com"
                inputMode="email"
                autoComplete="off"
              />
            </div>
            <div className="field">
              <label htmlFor="no-country">
                Country <span className="hint">optional</span>
              </label>
              <input
                id="no-country"
                className="input"
                value={country}
                onChange={(event) => setCountry(event.target.value)}
                placeholder="Czechia"
                maxLength={80}
              />
            </div>
            <div className="field">
              <label htmlFor="no-discord">
                Discord ID <span className="hint">optional — customer DMs</span>
              </label>
              <input
                id="no-discord"
                className="input"
                value={discordId}
                onChange={(event) => setDiscordId(event.target.value)}
                placeholder="e.g. 123456789012345678"
                inputMode="numeric"
                autoComplete="off"
              />
            </div>
            <div className="field">
              <label htmlFor="no-telegram">
                Telegram chat ID <span className="hint">optional — customer DMs</span>
              </label>
              <input
                id="no-telegram"
                className="input"
                value={telegramChatId}
                onChange={(event) => setTelegramChatId(event.target.value)}
                placeholder="e.g. 123456789"
                inputMode="numeric"
                autoComplete="off"
              />
            </div>
            <div className="field">
              <label htmlFor="no-method">Payment method</label>
              {methods.length > 0 ? (
                <>
                  <select id="no-method" className="input select" value={method} onChange={(event) => setMethod(event.target.value)}>
                    {methods.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  {selectedMethod?.details ? <p className="method-details">{selectedMethod.details}</p> : null}
                </>
              ) : (
                <p className="field-note">No payment methods are enabled. Turn one on in Settings first.</p>
              )}
            </div>
            <div className="field">
              <span className="field-label">Status</span>
              <div className="seg seg-status" role="group" aria-label="Order status">
                <button
                  type="button"
                  className={status === 'paid' ? 'on' : ''}
                  aria-pressed={status === 'paid'}
                  onClick={() => setStatus('paid')}
                >
                  Paid
                </button>
                <button
                  type="button"
                  className={status === 'pending' ? 'on' : ''}
                  aria-pressed={status === 'pending'}
                  onClick={() => setStatus('pending')}
                >
                  Pending
                </button>
              </div>
            </div>
          </div>

          <div className="order-items-editor">
            <span className="field-label">
              Items <span className="hint">price comes from the current product price</span>
            </span>
            {rows.map((row, index) => (
              <div key={row.key} className="order-item-row">
                <select
                  className="input select"
                  value={row.productId}
                  onChange={(event) => updateRow(row.key, { productId: event.target.value })}
                  aria-label={`Item ${index + 1} product`}
                >
                  {list.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name} — {money(product.priceCents)}
                    </option>
                  ))}
                </select>
                <input
                  className="input"
                  value={row.quantity}
                  onChange={(event) => updateRow(row.key, { quantity: event.target.value })}
                  inputMode="numeric"
                  aria-label={`Item ${index + 1} quantity`}
                  placeholder="1"
                />
                <button
                  type="button"
                  className="btn btn-ghost icon-btn btn-sm"
                  onClick={() => removeRow(row.key)}
                  disabled={rows.length <= 1}
                  aria-label={`Remove item ${index + 1}`}
                  title="Remove item"
                >
                  <IconTrash size={14} />
                </button>
              </div>
            ))}
            <div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={addRow} disabled={rows.length >= 20}>
                <IconPlus size={14} /> Add item
              </button>
            </div>
          </div>

          <div className="order-total-row">
            <span>Order total</span>
            <b>{money(totalCents)}</b>
          </div>

          {error ? (
            <p className="form-error" role="alert">
              {error}
            </p>
          ) : null}

          <div className="modal-foot">
            <span />
            <div className="right">
              <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? 'Creating…' : status === 'paid' ? 'Create & deliver' : 'Create order'}
              </button>
            </div>
          </div>
        </form>
      ) : null}
    </Modal>
  );
}
