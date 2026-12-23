import { useCallback, useEffect, useState } from 'react';
import { ApiError, api } from '../api';
import { formatDateTime } from '../format';
import { IconPlus, IconTrash } from '../icons';
import { useToast } from '../toast';
import type { Product, StockItem } from '../types';
import { Modal } from './Modal';

interface StockPoolModalProps {
  product: Product;
  onClose: () => void;
  onChanged: () => void;
}

function errorText(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    const parts = [error.message, ...error.details].filter(Boolean);
    return parts.join(' ');
  }
  return error instanceof Error && error.message ? error.message : fallback;
}

export function StockPoolModal({ product, onClose, onChanged }: StockPoolModalProps) {
  const { notify } = useToast();
  const [items, setItems] = useState<StockItem[] | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const list = await api.stockItems(product.id);
      setItems(list);
    } catch (caught) {
      setError(errorText(caught, 'Could not load the stock pool.'));
    }
  }, [product.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const available = items?.filter((item) => item.status === 'available').length ?? 0;
  const delivered = items?.filter((item) => item.status === 'delivered').length ?? 0;

  async function addItems() {
    if (busy) return;
    if (lines.length === 0) {
      setError('Paste at least one line to add.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.addStockItems(product.id, lines);
      setText('');
      await load();
      onChanged();
      notify(`${lines.length} stock ${lines.length === 1 ? 'item' : 'items'} added.`);
    } catch (caught) {
      setError(errorText(caught, 'Could not add stock items.'));
    } finally {
      setBusy(false);
    }
  }

  async function removeItem(item: StockItem) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await api.deleteStockItem(item.id);
      await load();
      onChanged();
      notify('Stock item removed.');
    } catch (caught) {
      setError(errorText(caught, 'Could not remove the stock item.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={`Stock pool · ${product.name}`}
      subtitle="Each paid unit takes one item from the pool. Delivered items stay listed as history."
      onClose={onClose}
      width={640}
    >
      <div className="pool-summary">
        <span className="pill green">{available} available</span>
        <span className="pill gray">{delivered} delivered</span>
      </div>

      <div className="pool-add">
        <label htmlFor="pool-items" className="field-label">
          Add stock items <span className="hint">one per line — tokens, accounts, keys, any text</span>
        </label>
        <textarea
          id="pool-items"
          className="input pool-textarea"
          rows={5}
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={'token-1\naccount:password\ntext to deliver…'}
        />
        <div className="pool-add-row">
          <span className="hint">{lines.length} line{lines.length === 1 ? '' : 's'} ready</span>
          <button type="button" className="btn btn-primary" onClick={() => void addItems()} disabled={busy}>
            <IconPlus size={15} /> Add to stock
          </button>
        </div>
      </div>

      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}

      {!items ? (
        <p className="muted-line">Loading stock…</p>
      ) : items.length === 0 ? (
        <p className="muted-line">No stock items yet. Paste lines above and add them to the pool.</p>
      ) : (
        <div className="pool-list">
          {items.map((item, index) => (
            <div key={item.id} className={`pool-item${item.status === 'delivered' ? ' delivered' : ''}`}>
              <div className="pool-item-main">
                <span className={`pill ${item.status === 'available' ? 'green' : 'gray'}`}>
                  {item.status === 'available' ? 'Available' : 'Delivered'}
                </span>
                <pre className="pool-content">{item.content}</pre>
                <small>
                  {item.status === 'delivered' && item.deliveredAt
                    ? `Delivered ${formatDateTime(item.deliveredAt)}`
                    : `Added ${formatDateTime(item.createdAt)}`}
                </small>
              </div>
              {item.status === 'available' ? (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm icon-btn"
                  onClick={() => void removeItem(item)}
                  disabled={busy}
                  aria-label={`Remove stock item ${index + 1}`}
                  title="Remove stock item"
                >
                  <IconTrash size={14} />
                </button>
              ) : null}
            </div>
          ))}
        </div>
      )}

      <div className="modal-foot">
        <span />
        <div className="right">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </Modal>
  );
}
