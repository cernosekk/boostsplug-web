import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { OrderStatusPill } from '../components/StatusPill';
import { ProductThumb } from '../components/ProductThumb';
import { formatDateTime, money, saleLabel } from '../format';
import { IconAlert, IconCheck, IconCopy, IconRefresh } from '../icons';
import { Link, useRouter } from '../router';
import { useToast } from '../toast';
import type { OrderStatus } from '../types';

interface PublicProduct {
  id: string;
  productId: string;
  name: string;
  category: string;
  priceCents: number;
  saleType: string;
  durationDays: number | null;
  fulfillment: string;
  stock: number | null;
  available: boolean;
  imageUrl: string;
  description: string;
}

interface PublicCoin {
  id: string;
  symbol: string;
  label: string;
  network: string;
  address: string;
}

interface PublicConfig {
  store: { name: string; domain: string };
  cards: { enabled: boolean; ready: boolean; publishableKey: string };
  crypto: { enabled: boolean; ready: boolean; coins: PublicCoin[] };
}

interface PublicOrderItem {
  productName: string;
  quantity: number;
  unitPriceCents: number;
  deliveryStatus: string;
  deliveredContent: string;
}

interface PublicOrder {
  code: string;
  status: string;
  paymentMethod: string;
  paymentMethodLabel: string;
  totalCents: number;
  subtotalCents: number;
  createdAt: string;
  customerName: string;
  items: PublicOrderItem[];
  paymentUrl: string;
  paymentClientSecret: string;
  crypto: PublicCoin[] | null;
  delivered: boolean;
}

const COIN_ICON_SRC: Record<string, string> = {
  btc: '/img/pay/btc.svg',
  eth: '/img/pay/eth.svg',
  usdt: '/img/pay/tether.svg',
  sol: '/img/pay/solana.svg',
  ltc: '/img/pay/ltc.svg',
};

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!response.ok) {
    let message = `Request failed (HTTP ${response.status})`;
    try {
      const body = (await response.json()) as { message?: string };
      if (body?.message) message = body.message;
    } catch {
      // keep generic message
    }
    throw new Error(message);
  }
  return (await response.json()) as T;
}

function errorOf(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

/* ------------------------- Stripe Payment Element ------------------------- */

interface StripePaymentElementInstance {
  mount: (element: HTMLElement | string) => void | Promise<void>;
  destroy: () => void;
  on?: (event: string, handler: (event?: { error?: { message?: string } }) => void) => void;
}

interface StripeElementsInstance {
  create: (type: 'payment', options?: Record<string, unknown>) => StripePaymentElementInstance;
  submit?: () => Promise<{ error?: { message?: string } }>;
}

interface StripeConfirmResult {
  error?: { message?: string };
  paymentIntent?: { status?: string };
}

interface StripeJsInstance {
  elements: (options: { clientSecret: string; appearance?: Record<string, unknown> }) => StripeElementsInstance;
  confirmPayment: (options: {
    elements: StripeElementsInstance;
    confirmParams?: { return_url?: string };
    redirect?: 'always' | 'if_required';
  }) => Promise<StripeConfirmResult>;
}

declare global {
  interface Window {
    Stripe?: (publishableKey: string) => StripeJsInstance;
  }
}

let stripeJsPromise: Promise<void> | null = null;

function loadStripeJs(): Promise<void> {
  if (window.Stripe) return Promise.resolve();
  if (stripeJsPromise) return stripeJsPromise;
  stripeJsPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://js.stripe.com/endive/stripe.js';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      stripeJsPromise = null;
      reject(new Error('Could not load Stripe.js.'));
    };
    document.head.appendChild(script);
  });
  return stripeJsPromise;
}

function StripePaymentForm({
  publishableKey,
  clientSecret,
  returnUrl,
  amountLabel,
  onConfirmed,
}: {
  publishableKey: string;
  clientSecret: string;
  returnUrl: string;
  amountLabel: string;
  onConfirmed?: () => void;
}) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stripeRef = useRef<StripeJsInstance | null>(null);
  const [elements, setElements] = useState<StripeElementsInstance | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    let paymentElement: StripePaymentElementInstance | null = null;
    let stripeInstance: StripeJsInstance | null = null;
    setLoading(true);
    setError(null);
    setElements(null);
    loadStripeJs()
      .then(() => {
        if (!alive || !mountRef.current || !window.Stripe) return;
        const stripe = window.Stripe(publishableKey);
        stripeInstance = stripe;
        stripeRef.current = stripe;
        const stripeElements = stripe.elements({
          clientSecret,
          appearance: {
            theme: 'night',
            variables: {
              colorPrimary: '#6fa7ff',
              colorBackground: '#0f1115',
              colorText: '#e7eaf0',
              colorTextSecondary: '#9aa3b2',
              colorDanger: '#ff6b6b',
              fontFamily: 'Inter, system-ui, sans-serif',
              borderRadius: '10px',
            },
          },
        });
        const payment = stripeElements.create('payment', { layout: 'tabs' });
        paymentElement = payment;
        const markReady = () => {
          if (!alive) return;
          setElements(stripeElements);
          setLoading(false);
        };
        if (typeof payment.on === 'function') {
          payment.on('ready', markReady);
          payment.on('loaderror', (event) => {
            if (!alive) return;
            setLoading(false);
            setError(
              event?.error?.message ||
                'Could not load the payment form. Disable ad blockers for this site and refresh the page.',
            );
          });
        }
        Promise.resolve(payment.mount(mountRef.current))
          .then(() => {
            // Older Stripe.js versions mount synchronously without emitting the ready event.
            if (typeof payment.on !== 'function') markReady();
          })
          .catch((caught) => {
            if (alive) {
              setLoading(false);
              setError(errorOf(caught, 'Could not load the card payment form.'));
            }
          });
      })
      .catch((caught) => {
        if (alive) {
          setLoading(false);
          setError(errorOf(caught, 'Could not load the card payment form.'));
        }
      });
    return () => {
      alive = false;
      if (paymentElement) paymentElement.destroy();
      if (stripeInstance && stripeRef.current === stripeInstance) stripeRef.current = null;
    };
  }, [publishableKey, clientSecret]);

  async function pay(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const stripe = stripeRef.current;
    if (!elements || !stripe || busy) return;
    setBusy(true);
    setError(null);
    try {
      if (typeof elements.submit === 'function') {
        const submitResult = await elements.submit();
        if (submitResult?.error) {
          setError(submitResult.error.message || 'Please check your payment details.');
          setBusy(false);
          return;
        }
      }
      const result = await stripe.confirmPayment({
        elements,
        confirmParams: { return_url: returnUrl },
        redirect: 'if_required',
      });
      if (result.error) {
        const raw = result.error.message || 'Payment failed. Check your details and try again.';
        setError(
          /mounted Payment Element/i.test(raw)
            ? 'The payment form is not ready — an ad blocker can block Stripe. Disable ad blocking for this site, refresh the page and try again.'
            : raw,
        );
        setBusy(false);
        return;
      }
      onConfirmed?.();
    } catch (caught) {
      setError(errorOf(caught, 'Payment failed. Please try again.'));
      setBusy(false);
    }
  }

  return (
    <form className="sf-stripe-form" onSubmit={pay}>
      {loading && !error ? <p className="sf-muted sf-embed-loading">Loading secure payment form…</p> : null}
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="sf-payment-element" ref={mountRef} />
      <button type="submit" className="btn btn-primary sf-submit" disabled={!elements || loading || busy}>
        {busy ? 'Processing payment…' : `Pay ${amountLabel}`}
      </button>
    </form>
  );
}

/* --------------------------------- /card --------------------------------- */

function CardPage() {
  const [products, setProducts] = useState<PublicProduct[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    getJson<PublicProduct[]>('/api/public/products')
      .then((list) => {
        if (alive) setProducts(list);
      })
      .catch((caught) => {
        if (alive) setError(errorOf(caught, 'Could not load products.'));
      });
    return () => {
      alive = false;
    };
  }, []);

  return (
    <div>
      <div className="sf-hero">
        <p className="eyebrow">Instant automatic delivery</p>
        <h1>Pick your product</h1>
        <p>Pay by card through Stripe or with crypto — your order is delivered automatically right after payment.</p>
      </div>
      {error ? (
        <div className="sf-panel sf-error">
          <IconAlert size={18} /> {error}
        </div>
      ) : null}
      {!products && !error ? <p className="sf-muted">Loading products…</p> : null}
      {products && products.length === 0 ? (
        <div className="sf-panel">
          <p className="sf-muted">No products are available right now. Check back soon.</p>
        </div>
      ) : null}
      <div className="sf-grid">
        {products?.map((product) => (
          <article className="sf-card" key={product.id}>
            <ProductThumb name={product.name} imageUrl={product.imageUrl} className="sf-thumb" />
            <div className="sf-card-body">
              <div className="sf-card-top">
                <span className="pill gray">{product.category}</span>
                <span className="sf-kind">{saleLabel(product.saleType, product.durationDays)}</span>
              </div>
              <h2>{product.name}</h2>
              <p>{product.description || 'Delivered automatically after payment.'}</p>
              <div className="sf-card-foot">
                <div>
                  <b className="sf-price">{money(product.priceCents)}</b>
                  <small className={`sf-stock${product.available ? '' : ' out'}`}>
                    {product.fulfillment === 'stock'
                      ? product.available
                        ? `${product.stock} left`
                        : 'Sold out'
                      : 'Instant delivery'}
                  </small>
                </div>
                {product.available ? (
                  <Link to={`/checkout?product=${encodeURIComponent(product.id)}`} className="btn btn-primary sf-buy">
                    Buy now
                  </Link>
                ) : (
                  <span className="btn sf-buy disabled">Sold out</span>
                )}
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------- /checkout ------------------------------- */

function CheckoutPage({ search }: { search: string }) {
  const { navigate } = useRouter();
  const params = new URLSearchParams(search);
  const productId = params.get('product') ?? '';
  const canceled = params.get('canceled') === '1';
  const [product, setProduct] = useState<PublicProduct | null>(null);
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [discordId, setDiscordId] = useState('');
  const [telegramId, setTelegramId] = useState('');
  const [country, setCountry] = useState('');
  const [method, setMethod] = useState<'cards' | 'crypto' | ''>('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    if (!productId) {
      setLoadError('No product selected.');
      return;
    }
    Promise.all([getJson<PublicProduct>(`/api/public/products/${encodeURIComponent(productId)}`), getJson<PublicConfig>('/api/public/config')])
      .then(([loadedProduct, loadedConfig]) => {
        if (!alive) return;
        setProduct(loadedProduct);
        setConfig(loadedConfig);
        if (loadedConfig.cards.ready) setMethod('cards');
        else if (loadedConfig.crypto.ready) setMethod('crypto');
      })
      .catch((caught) => {
        if (alive) setLoadError(errorOf(caught, 'Could not load checkout.'));
      });
    return () => {
      alive = false;
    };
  }, [productId]);

  const maxQty = product && product.fulfillment === 'stock' && product.stock !== null ? Math.min(100, Math.max(1, product.stock)) : 100;

  useEffect(() => {
    if (quantity > maxQty) setQuantity(maxQty);
  }, [maxQty, quantity]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !product) return;
    setError(null);
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedDiscord = discordId.trim();
    const trimmedTelegram = telegramId.trim();
    if (!trimmedName) {
      setError('Enter your name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Enter a valid email.');
      return;
    }
    if (trimmedDiscord && !/^\d+$/.test(trimmedDiscord)) {
      setError('Discord ID must be numeric.');
      return;
    }
    if (trimmedTelegram && !/^-?\d+$/.test(trimmedTelegram)) {
      setError('Telegram chat ID must be numeric.');
      return;
    }
    if (!method) {
      setError('Choose a payment method.');
      return;
    }
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > maxQty) {
      setError(`Quantity must be between 1 and ${maxQty}.`);
      return;
    }
    setBusy(true);
    try {
      const response = await fetch('/api/public/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          productId: product.id,
          quantity,
          customerName: trimmedName,
          customerEmail: trimmedEmail,
          customerDiscordId: trimmedDiscord || undefined,
          customerTelegramId: trimmedTelegram || undefined,
          country: country.trim() || undefined,
          paymentMethod: method,
        }),
      });
      let body: { order?: PublicOrder; message?: string } | null = null;
      try {
        body = (await response.json()) as { order?: PublicOrder; message?: string };
      } catch {
        body = null;
      }
      if (!response.ok || !body?.order) {
        setError(body?.message ?? `Checkout failed (HTTP ${response.status}).`);
        setBusy(false);
        return;
      }
      navigate(`/order/${encodeURIComponent(body.order.code)}`);
    } catch {
      setError('Could not reach the server. Try again.');
      setBusy(false);
    }
  }

  if (loadError) {
    return (
      <div className="sf-panel">
        <h2>Checkout unavailable</h2>
        <p className="sf-muted">{loadError}</p>
        <div className="sf-actions">
          <Link to="/card" className="btn btn-primary">
            Back to products
          </Link>
        </div>
      </div>
    );
  }
  if (!product || !config) return <p className="sf-muted">Loading checkout…</p>;

  const anyReady = config.cards.ready || config.crypto.ready;

  return (
    <div>
      <Link to="/card" className="sf-back">
        ← Back to products
      </Link>
      {canceled ? (
        <div className="sf-panel sf-error">
          <IconAlert size={18} /> Card payment was canceled — you can try again below.
        </div>
      ) : null}
      <div className="sf-hero">
        <p className="eyebrow">Checkout</p>
        <h1>Complete your order</h1>
        <p>Your product is delivered automatically as soon as the payment is confirmed.</p>
      </div>
      <form onSubmit={submit} noValidate>
        <div className="sf-checkout-grid">
          <section className="sf-panel">
            <h2>Your details</h2>
            <p className="card-sub">Used for the order and optional Discord / Telegram notifications.</p>
            <div className="form-grid">
              <div className="field full">
                <label htmlFor="sf-name">Name</label>
                <input id="sf-name" className="input" value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Jan Novák" maxLength={120} autoComplete="name" />
              </div>
              <div className="field full">
                <label htmlFor="sf-email">Email</label>
                <input id="sf-email" className="input" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" maxLength={200} autoComplete="email" />
              </div>
              <div className="field">
                <label htmlFor="sf-discord">Discord ID <span className="hint">optional</span></label>
                <input id="sf-discord" className="input" value={discordId} onChange={(event) => setDiscordId(event.target.value)} placeholder="123456789012345678" inputMode="numeric" autoComplete="off" />
              </div>
              <div className="field">
                <label htmlFor="sf-telegram">Telegram chat ID <span className="hint">optional</span></label>
                <input id="sf-telegram" className="input" value={telegramId} onChange={(event) => setTelegramId(event.target.value)} placeholder="123456789" inputMode="numeric" autoComplete="off" />
              </div>
              <div className="field full">
                <label htmlFor="sf-country">Country <span className="hint">optional</span></label>
                <input id="sf-country" className="input" value={country} onChange={(event) => setCountry(event.target.value)} placeholder="Czechia" maxLength={80} autoComplete="country-name" />
              </div>
            </div>
          </section>

          <section className="sf-panel">
            <h2>Order summary</h2>
            <p className="card-sub">Instant delivery after payment confirmation.</p>
            <div className="sf-summary-product">
              <ProductThumb name={product.name} imageUrl={product.imageUrl} className="thumb thumb-sm" />
              <div>
                <b>{product.name}</b>
                <small>{saleLabel(product.saleType, product.durationDays)} · {money(product.priceCents)} each</small>
              </div>
              <span className="sf-line-price">{money(product.priceCents * quantity)}</span>
            </div>

            <div className="sf-fieldrow">
              <label htmlFor="sf-qty">Quantity{product.fulfillment === 'stock' ? ` (max ${maxQty})` : ''}</label>
              <input
                id="sf-qty"
                className="input"
                type="number"
                min={1}
                max={maxQty}
                value={quantity}
                onChange={(event) => setQuantity(Math.max(1, Math.min(maxQty, Number(event.target.value) || 1)))}
              />
            </div>

            <p className="field-label">Payment method</p>
            <div className="sf-pay-options">
              <button type="button" className={`sf-pay-opt${method === 'cards' ? ' on' : ''}`} disabled={!config.cards.ready} onClick={() => setMethod('cards')}>
                <img src="/img/pay/stripe.svg" alt="" width={18} height={18} />
                <span>
                  <b>Cards — Stripe</b>
                  <small>{config.cards.ready ? 'Secure Stripe Checkout' : 'Card payments are not configured yet'}</small>
                </span>
              </button>
              <button type="button" className={`sf-pay-opt${method === 'crypto' ? ' on' : ''}`} disabled={!config.crypto.ready} onClick={() => setMethod('crypto')}>
                <img src="/img/pay/btc.svg" alt="" width={18} height={18} />
                <span>
                  <b>Crypto</b>
                  <small>
                    {config.crypto.ready
                      ? config.crypto.coins
                          .filter((coin) => coin.address)
                          .map((coin) => coin.symbol)
                          .join(' · ')
                      : 'Crypto payments are not configured yet'}
                  </small>
                </span>
              </button>
            </div>

            {!anyReady ? <p className="field-note">Payments are not configured yet. Please check back soon.</p> : null}

            <div className="sf-total">
              <span>Total</span>
              <b>{money(product.priceCents * quantity)}</b>
            </div>

            {error ? (
              <p className="form-error" role="alert">
                {error}
              </p>
            ) : null}

            <button type="submit" className="btn btn-primary sf-submit" disabled={busy || !method || !anyReady}>
              {busy ? 'Creating order…' : method === 'cards' ? 'Continue to card payment' : method === 'crypto' ? 'Create order & pay with crypto' : 'Choose payment method'}
            </button>
          </section>
        </div>
      </form>
    </div>
  );
}

/* ------------------------------- /order/:code ----------------------------- */

function CopyButton({ text, label }: { text: string; label: string }) {
  const { notify } = useToast();
  return (
    <button
      type="button"
      className="sf-copy"
      aria-label={label}
      title={label}
      onClick={() => {
        navigator.clipboard
          .writeText(text)
          .then(() => notify('Copied to clipboard.'))
          .catch(() => notify('Could not copy.', 'error'));
      }}
    >
      <IconCopy size={14} />
    </button>
  );
}

function OrderPage({ code }: { code: string }) {
  const { navigate } = useRouter();
  const [order, setOrder] = useState<PublicOrder | null>(null);
  const [publishableKey, setPublishableKey] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    getJson<PublicConfig>('/api/public/config')
      .then((loaded) => {
        if (alive) setPublishableKey(loaded.cards.publishableKey);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const load = useCallback(async () => {
    try {
      setOrder(await getJson<PublicOrder>(`/api/public/orders/${encodeURIComponent(code)}`));
      setError(null);
    } catch (caught) {
      setError(errorOf(caught, 'Order not found.'));
    }
  }, [code]);

  const syncingRef = useRef(false);
  const sync = useCallback(async () => {
    if (syncingRef.current) return;
    syncingRef.current = true;
    try {
      const response = await fetch(`/api/public/orders/${encodeURIComponent(code)}/sync`, {
        method: 'POST',
        headers: { Accept: 'application/json' },
      });
      if (response.ok) {
        const data = (await response.json()) as PublicOrder;
        setOrder(data);
        setError(null);
      }
    } catch {
      // keep polling; the order page will retry
    } finally {
      syncingRef.current = false;
    }
  }, [code]);

  useEffect(() => {
    void load();
    void sync();
  }, [load, sync]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      void load();
      void sync();
    }, 3000);
    return () => window.clearInterval(timer);
  }, [load, sync]);

  useEffect(() => {
    if (order && order.status === 'paid' && order.delivered) {
      navigate(`/delivered/${encodeURIComponent(order.code)}`, { replace: true });
    }
  }, [order, navigate]);

  if (error && !order) {
    return (
      <div className="sf-panel">
        <h2>Order not found</h2>
        <p className="sf-muted">{error}</p>
        <div className="sf-actions">
          <Link to="/card" className="btn btn-primary">
            Back to products
          </Link>
        </div>
      </div>
    );
  }
  if (!order) return <p className="sf-muted">Loading order…</p>;

  return (
    <div>
      <Link to="/card" className="sf-back">
        ← Back to products
      </Link>
      <section className="sf-panel">
        <div className="sf-order-head">
          <div>
            <p className="eyebrow">Order</p>
            <h1>{order.code}</h1>
            <p>
              {formatDateTime(order.createdAt)} · {order.customerName} · {order.paymentMethodLabel}
            </p>
          </div>
          <OrderStatusPill status={order.status as OrderStatus} />
        </div>

        <div className="sf-items">
          {order.items.map((item, index) => (
            <div className="sf-item" key={index}>
              <div>
                <b>{item.productName}</b>
                <small>
                  {item.quantity} × {money(item.unitPriceCents)}
                </small>
              </div>
              <span className="amt">{money(item.quantity * item.unitPriceCents)}</span>
            </div>
          ))}
        </div>
        <div className="sf-totals">
          <div className="sf-totals-row">
            <span>Subtotal</span>
            <span>{money(order.subtotalCents)}</span>
          </div>
          <div className="sf-totals-row total">
            <span>Total</span>
            <span>{money(order.totalCents)}</span>
          </div>
        </div>

        {order.status === 'pending' && order.paymentMethod === 'cards' ? (
          <div className="sf-paybox">
            <h3>Card payment</h3>
            {order.paymentClientSecret && publishableKey ? (
              <>
                <p>
                  Choose Credit / Debit Card (or a wallet) and pay right here — you stay on this page. It refreshes
                  automatically once Stripe confirms the payment.
                </p>
                <StripePaymentForm
                  publishableKey={publishableKey}
                  clientSecret={order.paymentClientSecret}
                  returnUrl={`${window.location.origin}/order/${encodeURIComponent(order.code)}`}
                  amountLabel={money(order.totalCents)}
                  onConfirmed={() => void sync()}
                />
              </>
            ) : order.paymentUrl ? (
              <>
                <p>Complete your payment on Stripe. This page refreshes automatically once Stripe confirms it.</p>
                <div className="sf-actions">
                  <a className="btn btn-primary" href={order.paymentUrl}>
                    Continue to card payment
                  </a>
                </div>
              </>
            ) : (
              <p className="sf-hint">Payment form is not available. Please contact support.</p>
            )}
          </div>
        ) : null}

        {order.status === 'pending' && order.paymentMethod === 'crypto' ? (
          <div className="sf-paybox">
            <h3>Pay with crypto</h3>
            <p>
              Send exactly <b>{money(order.totalCents)}</b> and use <b>{order.code}</b> as the payment reference. This
              page refreshes automatically once the payment is confirmed.
            </p>
            {order.crypto && order.crypto.length > 0 ? (
              order.crypto
                .filter((coin) => coin.address)
                .map((coin) => (
                  <div className="sf-coin-addr" key={coin.id}>
                    <img src={COIN_ICON_SRC[coin.id] ?? '/img/pay/btc.svg'} alt="" width={20} height={20} />
                    <div>
                      <b>
                        {coin.label} ({coin.symbol})
                      </b>
                      <small>{coin.network}</small>
                      <code>{coin.address}</code>
                    </div>
                    <CopyButton text={coin.address} label={`Copy ${coin.symbol} address`} />
                  </div>
                ))
            ) : (
              <p className="sf-hint">Crypto addresses are not configured yet. Please contact support.</p>
            )}
          </div>
        ) : null}

        {order.status === 'paid' && !order.delivered ? (
          <div className="sf-paybox">
            <h3>Payment received</h3>
            <p>Your delivery is finishing up. This page refreshes automatically — you'll be redirected once it's done.</p>
          </div>
        ) : null}

        {order.status === 'refunded' || order.status === 'cancelled' ? (
          <div className="sf-paybox">
            <h3>Order {order.status}</h3>
            <p>This order is {order.status}. If you have questions, contact support with your order code.</p>
          </div>
        ) : null}

        <div className="sf-actions">
          <button type="button" className="btn btn-ghost" onClick={() => void load()}>
            <IconRefresh size={15} /> Refresh status
          </button>
          <Link to="/card" className="btn btn-ghost">
            Back to store
          </Link>
        </div>
      </section>
    </div>
  );
}

/* ----------------------------- /delivered/:code --------------------------- */

function DeliveredPage({ code }: { code: string }) {
  const [order, setOrder] = useState<PublicOrder | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { notify } = useToast();

  useEffect(() => {
    let alive = true;
    getJson<PublicOrder>(`/api/public/orders/${encodeURIComponent(code)}`)
      .then((data) => {
        if (alive) setOrder(data);
      })
      .catch((caught) => {
        if (alive) setError(errorOf(caught, 'Order not found.'));
      });
    return () => {
      alive = false;
    };
  }, [code]);

  if (error) {
    return (
      <div className="sf-panel">
        <h2>Order not found</h2>
        <p className="sf-muted">{error}</p>
        <div className="sf-actions">
          <Link to="/card" className="btn btn-primary">
            Back to products
          </Link>
        </div>
      </div>
    );
  }
  if (!order) return <p className="sf-muted">Loading delivery…</p>;

  if (!order.delivered) {
    return (
      <div className="sf-panel">
        <h2>Not delivered yet</h2>
        <p className="sf-muted">
          {order.status === 'pending'
            ? 'This order is still awaiting payment.'
            : 'Your payment was received, but delivery has not finished yet.'}
        </p>
        <div className="sf-actions">
          <Link to={`/order/${encodeURIComponent(order.code)}`} className="btn btn-primary">
            View order status
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div>
      <section className="sf-panel">
        <span className="sf-success-icon">
          <IconCheck size={26} />
        </span>
        <div className="sf-order-head">
          <div>
            <p className="eyebrow">Delivered</p>
            <h1>Payment received — enjoy!</h1>
            <p>
              Order {order.code} · {formatDateTime(order.createdAt)} · {order.customerName}
            </p>
          </div>
        </div>

        <div className="sf-items">
          {order.items.map((item, index) => (
            <div key={index}>
              <div className="sf-item">
                <div>
                  <b>{item.productName}</b>
                  <small>
                    {item.quantity} × {money(item.unitPriceCents)} · delivered
                  </small>
                </div>
                <span className="amt">{money(item.quantity * item.unitPriceCents)}</span>
              </div>
              {item.deliveredContent ? (
                <div className="sf-delivered-box">
                  {item.deliveredContent}
                  <CopyButton text={item.deliveredContent} label="Copy delivered content" />
                </div>
              ) : (
                <p className="sf-hint">Delivered — no text content for this item.</p>
              )}
            </div>
          ))}
        </div>

        <div className="sf-totals">
          <div className="sf-totals-row total">
            <span>Total paid</span>
            <span>{money(order.totalCents)}</span>
          </div>
        </div>

        <div className="sf-actions">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              const text = order.items
                .map((item) => (item.deliveredContent ? `${item.productName}:\n${item.deliveredContent}` : item.productName))
                .join('\n\n');
              navigator.clipboard
                .writeText(text)
                .then(() => notify('Delivery copied to clipboard.'))
                .catch(() => notify('Could not copy.', 'error'));
            }}
          >
            <IconCopy size={15} /> Copy everything
          </button>
          <Link to="/card" className="btn btn-primary">
            Back to store
          </Link>
        </div>
      </section>
    </div>
  );
}

/* -------------------------------- shell ---------------------------------- */

export default function Storefront() {
  const { pathname, search } = useRouter();

  useEffect(() => {
    if (pathname === '/card') document.title = 'Store · Clenz';
    else if (pathname === '/checkout') document.title = 'Checkout · Clenz';
    else if (pathname.startsWith('/delivered/')) document.title = 'Delivered · Clenz';
    else document.title = 'Order · Clenz';
  }, [pathname]);

  let view = <CardPage />;
  if (pathname === '/checkout') view = <CheckoutPage search={search} />;
  else if (pathname.startsWith('/order/')) view = <OrderPage code={decodeURIComponent(pathname.slice('/order/'.length))} />;
  else if (pathname.startsWith('/delivered/')) view = <DeliveredPage code={decodeURIComponent(pathname.slice('/delivered/'.length))} />;

  return (
    <div className="sf">
      <header className="sf-head">
        <Link to="/card" className="sf-brand">
          <img src="/img/clenz-logo.png" alt="" width={30} height={30} />
          <span>CLENZ</span>
        </Link>
        <Link to="/" className="sf-head-link">
          Admin
        </Link>
      </header>
      <main className="sf-main">{view}</main>
      <footer className="sf-foot">Clenz Store · automatic delivery · secure checkout</footer>
    </div>
  );
}
