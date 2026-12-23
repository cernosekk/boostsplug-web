import { useState, type FormEvent } from 'react';
import { ApiError, api } from '../api';
import { centsToInput, parsePriceInput } from '../format';
import { IconAlert, IconTrash } from '../icons';
import type { Fulfillment, Product, ProductInput, ProductStatus, SaleType } from '../types';
import { Modal } from './Modal';
import { ProductThumb } from './ProductThumb';
import {
  FULFILLMENTS,
  PRODUCT_STATUSES,
  SALE_TYPES,
  fulfillmentLabel,
  productStatusLabel,
  saleTypeLabel,
} from './StatusPill';

interface ProductModalProps {
  product: Product | null;
  categories: string[];
  onClose: () => void;
  onSaved: (product: Product, mode: 'create' | 'edit') => void;
  onDeleted: (id: string) => void;
}

function errorText(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    const parts = [error.message, ...error.details].filter(Boolean);
    return parts.join(' ');
  }
  return error instanceof Error && error.message ? error.message : fallback;
}

export function ProductModal({ product, categories, onClose, onSaved, onDeleted }: ProductModalProps) {
  const isEdit = product !== null;
  const [name, setName] = useState(product?.name ?? '');
  const [productId, setProductId] = useState(product?.productId ?? '');
  const [category, setCategory] = useState(product?.category ?? categories[0] ?? 'Claims');
  const [price, setPrice] = useState(product ? centsToInput(product.priceCents) : '');
  const [status, setStatus] = useState<ProductStatus>(product?.status ?? 'active');
  const [saleType, setSaleType] = useState<SaleType>(product?.saleType ?? 'one_time');
  const [duration, setDuration] = useState(product?.durationDays != null ? String(product.durationDays) : '');
  const [fulfillment, setFulfillment] = useState<Fulfillment>(product?.fulfillment ?? 'stock');
  const [licensePrefix, setLicensePrefix] = useState(product?.licensePrefix ?? 'CLNZ');
  const [webhookUrl, setWebhookUrl] = useState(product?.webhookUrl ?? '');
  const [webhookSecret, setWebhookSecret] = useState(product?.webhookSecret ?? '');
  const [description, setDescription] = useState(product?.description ?? '');
  const [imageUrl, setImageUrl] = useState(product?.imageUrl ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const categoryOptions = categories.includes(category) ? categories : [category, ...categories];

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setError(null);

    const nextErrors: Record<string, string> = {};
    const trimmedName = name.trim();
    if (!trimmedName) nextErrors.name = 'Product name is required.';
    else if (trimmedName.length > 120) nextErrors.name = 'Maximum 120 characters.';

    const trimmedProductId = productId.trim();
    if (trimmedProductId && !/^[A-Za-z0-9._-]{1,80}$/.test(trimmedProductId)) {
      nextErrors.productId = 'Use up to 80 letters, numbers, dots, dashes or underscores.';
    }

    const parsedPrice = parsePriceInput(price);
    if (!parsedPrice.ok) nextErrors.price = parsedPrice.error;

    let durationDays: number | null = null;
    const durationTrim = duration.trim();
    if (durationTrim) {
      if (!/^\d+$/.test(durationTrim)) {
        nextErrors.durationDays = 'Use a whole number of days, or leave empty for lifetime.';
      } else {
        const value = Number(durationTrim);
        if (value < 1 || value > 3650) nextErrors.durationDays = 'Duration must be between 1 and 3650 days.';
        else durationDays = value;
      }
    }
    if (saleType === 'subscription' && durationDays === null && !nextErrors.durationDays) {
      nextErrors.durationDays = 'Subscription products need a duration in days.';
    }

    const trimmedPrefix = licensePrefix.trim().toUpperCase();
    if (fulfillment === 'license' && !/^[A-Za-z0-9]{1,12}$/.test(trimmedPrefix)) {
      nextErrors.licensePrefix = 'Use 1-12 letters or numbers.';
    }

    const trimmedWebhook = webhookUrl.trim();
    const webhookLooksValid = /^https?:\/\/\S+$/i.test(trimmedWebhook);
    if (fulfillment === 'webhook') {
      if (!trimmedWebhook) nextErrors.webhookUrl = 'Webhook URL is required for webhook delivery.';
      else if (!webhookLooksValid) nextErrors.webhookUrl = 'Webhook URL must start with http:// or https://.';
    } else if (trimmedWebhook && !webhookLooksValid) {
      nextErrors.webhookUrl = 'Webhook URL must start with http:// or https://.';
    }

    const trimmedDescription = description.trim();
    if (trimmedDescription.length > 2000) nextErrors.description = 'Maximum 2000 characters.';

    const trimmedImage = imageUrl.trim();
    if (trimmedImage && !trimmedImage.startsWith('/') && !/^https:\/\//i.test(trimmedImage)) {
      nextErrors.imageUrl = 'Use a path starting with / or an https:// URL.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }
    setErrors({});

    const payload: ProductInput = {
      name: trimmedName,
      productId: trimmedProductId,
      category,
      priceCents: parsedPrice.ok ? parsedPrice.value : 0,
      status,
      fulfillment,
      saleType,
      durationDays,
      licensePrefix: trimmedPrefix || 'CLNZ',
      webhookUrl: trimmedWebhook,
      webhookSecret: webhookSecret.trim(),
      description: trimmedDescription,
      imageUrl: trimmedImage,
    };

    setSaving(true);
    try {
      if (product) {
        const updated = await api.updateProduct(product.id, payload);
        onSaved(updated, 'edit');
      } else {
        const created = await api.createProduct(payload);
        onSaved(created, 'create');
      }
    } catch (caught) {
      setError(errorText(caught, 'Could not save the product.'));
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!product || deleting) return;
    setDeleting(true);
    setError(null);
    try {
      await api.deleteProduct(product.id);
      onDeleted(product.id);
    } catch (caught) {
      setError(errorText(caught, 'Could not delete the product.'));
      setDeleting(false);
    }
  }

  if (confirmDelete && product) {
    return (
      <Modal
        title="Delete product"
        onClose={() => {
          if (!deleting) onClose();
        }}
        width={460}
      >
        <div className="confirm-box">
          <span className="confirm-icon">
            <IconAlert size={21} />
          </span>
          <h3>Delete “{product.name}”?</h3>
          <p>
            This removes the product from your store permanently. Past orders keep their item details. This
            action can’t be undone.
          </p>
          {error ? (
            <p className="form-error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="modal-foot">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                setConfirmDelete(false);
                setError(null);
              }}
              disabled={deleting}
            >
              Keep product
            </button>
            <div className="right">
              <button type="button" className="btn btn-danger-solid" onClick={() => void handleDelete()} disabled={deleting}>
                {deleting ? 'Deleting…' : 'Delete permanently'}
              </button>
            </div>
          </div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      title={isEdit ? 'Edit product' : 'New product'}
      subtitle={
        isEdit
          ? 'Changes are saved to your store catalog and reflected immediately.'
          : 'Add a product to your catalog and configure how it is sold and delivered.'
      }
      onClose={() => {
        if (!saving) onClose();
      }}
      width={620}
    >
      <form onSubmit={handleSubmit} noValidate>
        <div className="form-grid">
          <div className="field full">
            <label htmlFor="pf-name">Product name</label>
            <input
              id="pf-name"
              className={`input${errors.name ? ' bad' : ''}`}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. 14 Server Boosts (1 Month)"
              maxLength={120}
              autoFocus
            />
            {errors.name ? <span className="field-err">{errors.name}</span> : null}
          </div>

          <div className="field full">
            <label htmlFor="pf-product-id">
              Product ID <span className="hint">optional — your storefront / frontend identifier</span>
            </label>
            <input
              id="pf-product-id"
              className={`input${errors.productId ? ' bad' : ''}`}
              value={productId}
              onChange={(event) => setProductId(event.target.value)}
              placeholder="e.g. clenz-14-boosts-1m"
              maxLength={80}
              spellCheck={false}
              autoComplete="off"
            />
            {errors.productId ? <span className="field-err">{errors.productId}</span> : null}
          </div>

          <div className="field">
            <label htmlFor="pf-price">Price</label>
            <div className="input-affix">
              <span>€</span>
              <input
                id="pf-price"
                className={`input${errors.price ? ' bad' : ''}`}
                value={price}
                onChange={(event) => setPrice(event.target.value)}
                inputMode="decimal"
                placeholder="0.00"
                autoComplete="off"
              />
            </div>
            {errors.price ? <span className="field-err">{errors.price}</span> : null}
          </div>

          <div className="field">
            <label htmlFor="pf-category">Category</label>
            <select
              id="pf-category"
              className="input select"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              {categoryOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>

          <div className="field full">
            <span className="field-label">
              Status <span className="hint">Active = visible and buyable</span>
            </span>
            <div className="seg seg-status" role="group" aria-label="Product status">
              {PRODUCT_STATUSES.map((option) => (
                <button
                  key={option}
                  type="button"
                  className={status === option ? 'on' : ''}
                  aria-pressed={status === option}
                  onClick={() => setStatus(option)}
                >
                  {productStatusLabel(option)}
                </button>
              ))}
            </div>
          </div>

          <div className="field full">
            <span className="field-label">
              Sale type <span className="hint">Subscription tracks expiry and renewals</span>
            </span>
            <div className="seg seg-status" role="group" aria-label="Sale type">
              {SALE_TYPES.map((option) => (
                <button
                  key={option}
                  type="button"
                  className={saleType === option ? 'on' : ''}
                  aria-pressed={saleType === option}
                  onClick={() => setSaleType(option)}
                >
                  {saleTypeLabel(option)}
                </button>
              ))}
            </div>
          </div>

          <div className="field full">
            <label htmlFor="pf-duration">
              Duration (days){' '}
              <span className="hint">
                {saleType === 'subscription' ? 'required — each paid order extends from the current expiry' : 'empty = lifetime'}
              </span>
            </label>
            <input
              id="pf-duration"
              className={`input${errors.durationDays ? ' bad' : ''}`}
              value={duration}
              onChange={(event) => setDuration(event.target.value)}
              inputMode="numeric"
              placeholder={saleType === 'subscription' ? '30' : 'Lifetime'}
              autoComplete="off"
            />
            {errors.durationDays ? <span className="field-err">{errors.durationDays}</span> : null}
          </div>

          <div className="field full">
            <span className="field-label">
              Delivery <span className="hint">Runs automatically when an order is paid</span>
            </span>
            <div className="seg seg-status" role="group" aria-label="Delivery method">
              {FULFILLMENTS.map((option) => (
                <button
                  key={option}
                  type="button"
                  className={fulfillment === option ? 'on' : ''}
                  aria-pressed={fulfillment === option}
                  onClick={() => setFulfillment(option)}
                >
                  {fulfillmentLabel(option)}
                </button>
              ))}
            </div>
          </div>

          {fulfillment === 'stock' ? (
            <div className="field full">
              <p className="field-note">
                {product
                  ? `Stock pool: ${product.stock ?? 0} item${product.stock === 1 ? '' : 's'} available right now.`
                  : 'Stock is empty after saving.'}{' '}
                Open <b>Stock</b> on the product row to paste the items (one per line) — each paid unit takes one.
              </p>
            </div>
          ) : null}

          {fulfillment === 'license' ? (
            <div className="field full">
              <label htmlFor="pf-prefix">
                License prefix <span className="hint">keys look like PREFIX-XXXX-XXXX-XXXX-XXXX</span>
              </label>
              <input
                id="pf-prefix"
                className={`input${errors.licensePrefix ? ' bad' : ''}`}
                value={licensePrefix}
                onChange={(event) => setLicensePrefix(event.target.value.toUpperCase())}
                maxLength={12}
                placeholder="CLNZ"
                autoComplete="off"
              />
              {errors.licensePrefix ? <span className="field-err">{errors.licensePrefix}</span> : null}
            </div>
          ) : null}

          {fulfillment === 'webhook' ? (
            <>
              <div className="field full">
                <label htmlFor="pf-webhook-url">
                  Webhook URL <span className="hint">our POST goes here on every paid order</span>
                </label>
                <input
                  id="pf-webhook-url"
                  className={`input${errors.webhookUrl ? ' bad' : ''}`}
                  value={webhookUrl}
                  onChange={(event) => setWebhookUrl(event.target.value)}
                  placeholder="https://api.example.com/deliver"
                  spellCheck={false}
                  autoComplete="off"
                />
                {errors.webhookUrl ? <span className="field-err">{errors.webhookUrl}</span> : null}
              </div>
              <div className="field full">
                <label htmlFor="pf-webhook-secret">
                  Webhook secret <span className="hint">optional — signs X-Clenz-Signature (HMAC-SHA256)</span>
                </label>
                <input
                  id="pf-webhook-secret"
                  className="input"
                  value={webhookSecret}
                  onChange={(event) => setWebhookSecret(event.target.value)}
                  placeholder="shared signing secret"
                  spellCheck={false}
                  autoComplete="off"
                />
              </div>
            </>
          ) : null}

          <div className="field full">
            <label htmlFor="pf-description">Description</label>
            <textarea
              id="pf-description"
              className={`input${errors.description ? ' bad' : ''}`}
              rows={3}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Short description shown on the storefront…"
              maxLength={2000}
            />
            {errors.description ? <span className="field-err">{errors.description}</span> : null}
          </div>

          <div className="field full">
            <label htmlFor="pf-image">
              Image URL <span className="hint">optional</span>
            </label>
            <div className="image-input">
              <ProductThumb name={name || 'Product'} imageUrl={imageUrl} className="thumb thumb-sm" />
              <input
                id="pf-image"
                className={`input${errors.imageUrl ? ' bad' : ''}`}
                value={imageUrl}
                onChange={(event) => setImageUrl(event.target.value)}
                placeholder="/img/products/software.webp or https://…"
                spellCheck={false}
              />
            </div>
            {errors.imageUrl ? <span className="field-err">{errors.imageUrl}</span> : null}
          </div>
        </div>

        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}

        <div className="modal-foot">
          {product ? (
            <button
              type="button"
              className="btn-text-danger"
              onClick={() => {
                setError(null);
                setConfirmDelete(true);
              }}
              disabled={saving}
            >
              <IconTrash size={15} /> Delete product
            </button>
          ) : (
            <span />
          )}
          <div className="right">
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={saving}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving…' : isEdit ? 'Save changes' : 'Create product'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
