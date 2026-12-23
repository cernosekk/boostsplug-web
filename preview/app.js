/* Boostsplug Store preview — cart, checkout, delivery (static prototype, no backend) */
(() => {
  'use strict';

  /* --------------------------------- data --------------------------------- */

  const PRODUCTS = [
    {
      id: 'boosts-6-1m',
      name: '6 Server Boosts (1 Month)',
      cat: 'Boosts',
      price: 750,
      oldPrice: 1200,
      img: 'assets/products/1-month-server-boost.webp',
      desc: '6 boosts for your Discord server, delivered instantly after payment. Buyer supplies the invite link.',
      tag: 'Instant delivery',
      badge: 'Best seller',
      kind: 'boost',
    },
    {
      id: 'boosts-14-1m',
      name: '14 Server Boosts (1 Month)',
      cat: 'Boosts',
      price: 1500,
      oldPrice: 2200,
      img: 'assets/products/1-month-server-boost.webp',
      desc: '14 boosts for 30 days — level up your server perks instantly. Fully automatic delivery.',
      tag: 'Instant delivery',
      badge: 'Popular',
      kind: 'boost',
    },
    {
      id: 'boosts-20-1m',
      name: '20 Server Boosts (1 Month)',
      cat: 'Boosts',
      price: 1900,
      oldPrice: 2800,
      img: 'assets/products/3-month-server-boost.webp',
      desc: 'Maximum boost power for your server: 20 boosts for 1 month with instant delivery.',
      tag: 'Instant delivery',
      badge: 'Max power',
      kind: 'boost',
    },
    {
      id: 'boost-panel',
      name: 'Boost Panel Core (Monthly)',
      cat: 'Licenses',
      price: 999,
      oldPrice: 1499,
      img: 'assets/products/software.webp',
      desc: 'Monthly license key for Boost Panel Core with stock & autobuy tools. Delivered instantly.',
      tag: 'Instant key',
      badge: 'License',
      kind: 'panel',
    },
    {
      id: 'nitro-token',
      name: 'Nitro Token (1 Month)',
      cat: 'Accounts',
      price: 250,
      oldPrice: 399,
      img: 'assets/products/nitro-claims.webp',
      desc: 'Fresh Discord token with 1 month of Nitro. Delivered automatically right after payment.',
      tag: 'Instant delivery',
      badge: 'Hot',
      kind: 'nitro',
    },
    {
      id: 'aged-accounts',
      name: 'Aged Discord Accounts',
      cat: 'Accounts',
      price: 115,
      oldPrice: 199,
      img: 'assets/products/accounts.webp',
      desc: 'Aged Discord accounts with selectable account year. Instant delivery from our stock pool.',
      tag: 'Instant delivery',
      badge: 'Cheap',
      kind: 'account',
    },
    {
      id: 'self-bot',
      name: 'Self Bot Source',
      cat: 'Sources',
      price: 450,
      oldPrice: 650,
      img: 'assets/products/self-bot.webp',
      desc: 'Full Self Bot source code with setup notes. Delivered as a download key after payment.',
      tag: 'Instant delivery',
      badge: 'New',
      kind: 'license',
    },
    {
      id: 'token-checker',
      name: 'Token Checker (Monthly)',
      cat: 'Licenses',
      price: 450,
      oldPrice: 650,
      img: 'assets/products/token-checker.webp',
      desc: 'Monthly license for the Token Checker — bulk token validation. Instant key delivery.',
      tag: 'Instant key',
      badge: 'Restocked',
      kind: 'panel',
    },
  ];

  const CATEGORIES = ['All', 'Boosts', 'Licenses', 'Accounts', 'Sources'];

  const COINS = [
    { id: 'ltc', name: 'Litecoin', net: 'LTC', sym: 'LTC', icon: 'assets/pay/litecoin.svg', rate: 95, stable: false, color: '#345d9d', address: 'ltc1q3n8k2v5x9m4t7w0c6d2e8r3y5u9p1l4s7a0q' },
    { id: 'sol', name: 'Solana', net: 'SOL', sym: 'SOL', icon: 'assets/pay/solana.svg', rate: 165, stable: false, color: '#9945ff', address: '4Nd1mBQtrMJVYVfKf2PJy9NZUZdTAsp7D4xWLs4gDB4T' },
  ];

  const CARD_FEE = 40;
  const ALT_FEE = 20;
  const CRYPTO_OFF = 0.85;
  const PROMO_CODES = { BOOSTSPLUG10: 0.1 };
  const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

  /* -------------------------------- storage ------------------------------- */

  const memory = {};
  const storage = {
    get(key, fallback) {
      try {
        const raw = window.localStorage.getItem(key);
        if (raw !== null) return JSON.parse(raw);
      } catch {
        /* fall back to memory */
      }
      return key in memory ? memory[key] : fallback;
    },
    set(key, value) {
      memory[key] = value;
      try {
        window.localStorage.setItem(key, JSON.stringify(value));
      } catch {
        /* memory fallback only */
      }
    },
  };

  const KEYS = {
    cart: 'boostsplug_preview_cart_v2',
    promo: 'boostsplug_preview_promo_v2',
    orders: 'boostsplug_preview_orders_v2',
    customer: 'boostsplug_preview_customer_v2',
    discord: 'boostsplug_preview_discord_v2',
  };

  /* Linked Discord profile used by the mock Discord sign-in flow */
  const MOCK_DISCORD_PROFILE = {
    username: 'novak_jan',
    id: '123456789012345678',
    first: 'Jan',
    last: 'Novák',
    email: 'jan.novak@example.com',
  };

  const DISCORD_SVG = `<svg class="icon" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.317 4.37a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.865-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.058a.082.082 0 0 0 .031.056 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128c.126-.094.252-.192.372-.291a.074.074 0 0 1 .078-.01c3.928 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .079.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.3 12.3 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.363 1.225 1.993a.076.076 0 0 0 .084.028 19.84 19.84 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/></svg>`;

  const DEFAULT_CUSTOMER = {
    first: '',
    last: '',
    email: '',
    discord: '',
    telegram: '',
    country: '',
  };

  function normalizeCustomer(raw) {
    const base = { ...DEFAULT_CUSTOMER };
    if (raw && typeof raw === 'object') {
      for (const key of Object.keys(base)) {
        if (typeof raw[key] === 'string') base[key] = raw[key];
      }
      if (!base.first && !base.last && typeof raw.name === 'string' && raw.name.trim()) {
        const parts = raw.name.trim().split(/\s+/);
        base.first = parts[0] || '';
        base.last = parts.slice(1).join(' ');
      }
    }
    return base;
  }

  function splitName(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    return { first: parts[0] || '', last: parts.slice(1).join(' ') };
  }

  function fullName(c = state.customer) {
    return `${String(c.first || '').trim()} ${String(c.last || '').trim()}`.trim();
  }

  const initialCustomer = normalizeCustomer(storage.get(KEYS.customer, null));
  const savedDiscord = storage.get(KEYS.discord, null);
  const savedDiscordName = savedDiscord ? splitName(savedDiscord.name) : { first: '', last: '' };
  const initialDiscord =
    savedDiscord && savedDiscord.connected
      ? {
          connected: true,
          connecting: false,
          username: String(savedDiscord.username || ''),
          id: String(savedDiscord.id || ''),
          first: String(savedDiscord.first || savedDiscordName.first || ''),
          last: String(savedDiscord.last || savedDiscordName.last || ''),
          email: String(savedDiscord.email || ''),
        }
      : { connected: false, connecting: false, username: '', id: '', first: '', last: '', email: '' };
  if (initialDiscord.connected) {
    if (initialDiscord.first) initialCustomer.first = initialDiscord.first;
    if (initialDiscord.last) initialCustomer.last = initialDiscord.last;
    if (initialDiscord.email) initialCustomer.email = initialDiscord.email;
    if (initialDiscord.id) initialCustomer.discord = initialDiscord.id;
    storage.set(KEYS.customer, initialCustomer);
  }

  const state = {
    cart: normalizeCart(storage.get(KEYS.cart, [])),
    promo: storage.get(KEYS.promo, ''),
    orders: storage.get(KEYS.orders, {}),
    customer: initialCustomer,
    discord: initialDiscord,
    confirms: { user: false, kick: false, move: false, apply: false, terms: false },
    confirmMissing: false,
    autofill: false,
    cryptoStatus: 'waiting',
    confirmGot: 0,
    confirmNeed: 6,
    view: 'shop',
    deliveryCode: '',
    category: 'All',
    method: '',
    coin: '',
    checkoutStep: 1,
    detailsError: '',
    errorField: '',
    card: { number: '', expiry: '', cvc: '', name: `${initialCustomer.first} ${initialCustomer.last}`.trim() },
    cartOpen: false,
    processing: false,
    error: '',
    promoInput: '',
    promoError: '',
    country: '',
    countrySource: '',
    checkoutOrderCode: '',
    orderExpired: false,
    orderRestoreError: '',
    resumeLoading: false,
  };

  function normalizeCart(raw) {
    if (!Array.isArray(raw)) return [];
    const out = [];
    for (const row of raw) {
      if (!row || typeof row.id !== 'string') continue;
      // Keep rows even before the server catalog is applied — applyServerCatalog() prunes unknown ids afterwards.
      const qty = Math.max(1, Math.min(50, Number(row.qty) || 1));
      out.push({ id: row.id, qty });
    }
    return out;
  }

  /* -------------------------------- helpers ------------------------------- */

  /* --------------------------- buyer country ---------------------------- */

  const COUNTRY_NAMES = {
    AT: 'Austria',
    AU: 'Australia',
    CA: 'Canada',
    CH: 'Switzerland',
    CZ: 'Czechia',
    DE: 'Germany',
    ES: 'Spain',
    FR: 'France',
    GB: 'United Kingdom',
    IT: 'Italy',
    NL: 'Netherlands',
    PL: 'Poland',
    SE: 'Sweden',
    SK: 'Slovakia',
    US: 'United States',
  };

  const TZ_COUNTRY = {
    'Europe/Prague': 'CZ',
    'Europe/London': 'GB',
    'Europe/Bratislava': 'SK',
    'Europe/Berlin': 'DE',
    'Europe/Vienna': 'AT',
    'Europe/Warsaw': 'PL',
    'Europe/Budapest': 'HU',
    'Europe/Paris': 'FR',
    'Europe/Madrid': 'ES',
    'Europe/Rome': 'IT',
    'Europe/Amsterdam': 'NL',
    'Europe/Brussels': 'BE',
    'Europe/Lisbon': 'PT',
    'Europe/Stockholm': 'SE',
    'Europe/Oslo': 'NO',
    'Europe/Copenhagen': 'DK',
    'Europe/Helsinki': 'FI',
    'Europe/Dublin': 'IE',
    'Europe/Zurich': 'CH',
    'Europe/Kyiv': 'UA',
    'Europe/Kiev': 'UA',
    'Europe/Bucharest': 'RO',
    'Europe/Sofia': 'BG',
    'Europe/Belgrade': 'RS',
    'Europe/Zagreb': 'HR',
    'Europe/Ljubljana': 'SI',
    'America/New_York': 'US',
    'America/Chicago': 'US',
    'America/Denver': 'US',
    'America/Los_Angeles': 'US',
    'America/Toronto': 'CA',
    'America/Vancouver': 'CA',
    'America/Sao_Paulo': 'BR',
    'America/Mexico_City': 'MX',
    'Australia/Sydney': 'AU',
    'Australia/Melbourne': 'AU',
    'Asia/Tokyo': 'JP',
    'Asia/Seoul': 'KR',
    'Asia/Kolkata': 'IN',
    'Asia/Dubai': 'AE',
  };

  function guessCountryFromBrowser() {
    try {
      const langs = [navigator.language, ...(Array.isArray(navigator.languages) ? navigator.languages : [])];
      for (const lang of langs) {
        const match = /[-_]([A-Za-z]{2})$/.exec(String(lang || ''));
        if (match) return match[1].toUpperCase();
      }
    } catch {
      /* ignore */
    }
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (tz && TZ_COUNTRY[tz]) return TZ_COUNTRY[tz];
    } catch {
      /* ignore */
    }
    return '';
  }

  function countryName(code) {
    return COUNTRY_NAMES[code] || String(code || '').toUpperCase();
  }

  function countryFlagHTML(code) {
    const upper = String(code || '').toUpperCase();
    if (!/^[A-Z]{2}$/.test(upper) || !COUNTRY_NAMES[upper]) return '';
    return `<img class="country-flag" src="assets/flags/${upper.toLowerCase()}.svg" alt="" width="16" height="12" />`;
  }

  function countryInlineHTML(code) {
    const upper = String(code || '').toUpperCase();
    if (!upper) return '';
    return `${countryFlagHTML(upper)}${esc(countryName(upper))}`;
  }

  /* --------------------------- backend bridge --------------------------- */

  const API = {
    online: false,
    config: null,
    catalog: 'local',
    stripe: null,
    stripeKey: '',
    elements: null,
    paymentElement: null,
    orderCode: '',
    clientSecret: '',
    intentFor: '',
    creatingOrder: false,
    stripeFailedSig: '',
    stripeErrorMsg: '',
    cryptoOrder: { code: '', sig: '', creating: false, error: '' },
    pollTimer: 0,
    pollCode: '',
    loadingOrders: {},
    orderErrors: {},
    orderExpiresAt: 0,
    timerInterval: 0,
    resumingCode: '',
  };

  const CATEGORY_FALLBACK_IMG = {
    Boosts: 'assets/products/1-month-server-boost.webp',
    Licenses: 'assets/products/software.webp',
    Accounts: 'assets/products/accounts.webp',
    Sources: 'assets/products/self-bot.webp',
    Claims: 'assets/products/nitro-claims.webp',
    Plans: 'assets/products/lifetime-plan.webp',
  };

  function serverImage(url) {
    if (!url) return '';
    if (url.startsWith('/img/products/')) return `assets/products/${url.split('/').pop()}`;
    if (url.startsWith('/img/')) return url;
    if (url.startsWith('assets/')) return url;
    if (/^https?:\/\//i.test(url)) return url;
    return '';
  }

  function applyServerCatalog(products) {
    const localByName = new Map(PRODUCTS.map((p) => [p.name.toLowerCase(), p]));
    const localById = new Map(PRODUCTS.map((p) => [p.id, p]));
    const mapped = [];
    for (const item of products) {
      const local = localById.get(item.productId) || localByName.get(String(item.name || '').toLowerCase()) || {};
      const cat = CATEGORIES.includes(item.category) ? item.category : 'Licenses';
      const kind =
        /boost/i.test(item.name) && cat === 'Boosts'
          ? 'boost'
          : local.kind || (cat === 'Accounts' ? 'account' : cat === 'Sources' ? 'license' : 'panel');
      mapped.push({
        id: item.id,
        productId: item.productId || '',
        name: item.name,
        cat,
        price: item.priceCents,
        oldPrice: local.oldPrice && local.oldPrice > item.priceCents ? local.oldPrice : item.priceCents,
        img: serverImage(item.imageUrl) || local.img || CATEGORY_FALLBACK_IMG[cat] || 'assets/products/1-month-server-boost.webp',
        desc: item.description || local.desc || '',
        tag: item.available === false ? 'Out of stock' : local.tag || 'Instant delivery',
        badge: local.badge || cat,
        kind,
        available: item.available !== false,
      });
    }
    if (mapped.length === 0) return;
    PRODUCTS.splice(0, PRODUCTS.length, ...mapped);
    API.catalog = 'server';
    state.cart = state.cart.filter((row) => PRODUCTS.some((p) => p.id === row.id));
    saveCart();
  }

  async function initBackend() {
    if (window.location.protocol === 'file:') return;
    try {
      const [cfgRes, prodRes, geoRes] = await Promise.all([
        fetch('/api/public/config', { headers: { Accept: 'application/json' } }),
        fetch('/api/public/products', { headers: { Accept: 'application/json' } }),
        fetch('/api/public/geo', { headers: { Accept: 'application/json' } }).catch(() => null),
      ]);
      if (geoRes && geoRes.ok) {
        try {
          const geo = await geoRes.json();
          if (geo && /^[A-Z]{2}$/.test(String(geo.country || ''))) {
            state.country = String(geo.country).toUpperCase();
            state.countrySource = 'ip';
          }
        } catch {
          /* ignore geo errors */
        }
      }
      if (!state.country) {
        state.country = guessCountryFromBrowser();
        state.countrySource = state.country ? 'browser' : '';
      }
      if (!cfgRes.ok || !prodRes.ok) return;
      API.config = await cfgRes.json();
      const products = await prodRes.json();
      API.online = true;
      if (Array.isArray(products) && products.length) applyServerCatalog(products);
    } catch {
      API.online = false;
    }
  }

  async function apiFetch(path, options = {}) {
    const response = await fetch(path, {
      ...options,
      headers: {
        Accept: 'application/json',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {}),
      },
    });
    let body = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    if (!response.ok) {
      const message = (body && (body.message || body.error)) || `Request failed (${response.status})`;
      const error = new Error(message);
      error.status = response.status;
      error.code = body && body.error ? body.error : '';
      throw error;
    }
    return body;
  }

  function serverCoin(coinId) {
    const coins = API.config && API.config.crypto && Array.isArray(API.config.crypto.coins) ? API.config.crypto.coins : [];
    return coins.find((coin) => coin.id === coinId) || null;
  }

  function cardsReady() {
    return Boolean(API.online && API.config && API.config.cards && API.config.cards.ready);
  }

  function cryptoReadyFor(coinId) {
    if (!API.online) return true;
    if (!API.config || !API.config.crypto || !API.config.crypto.ready) return false;
    const coin = serverCoin(coinId);
    return Boolean(coin && coin.address);
  }

  function checkoutPayload(method) {
    return {
      items: cartItems().map((item) => ({ productId: item.id, quantity: item.qty })),
      promoCode: state.promo || undefined,
      pricing: 'storefront',
      customerName: fullName() || state.customer.name || 'Customer',
      customerEmail: state.customer.email || state.discord.email || 'customer@example.com',
      customerDiscordId: state.discord.connected ? state.discord.id : undefined,
      paymentMethod: method,
      country: state.country || undefined,
      ...(method === 'cards' ? { cardMode: 'card_elements' } : {}),
    };
  }

  function checkoutSignature(method) {
    return JSON.stringify({
      method,
      items: cartItems().map((item) => [item.id, item.qty, item.price]),
      promo: state.promo,
      email: state.customer.email || '',
      coin: method === 'crypto' ? state.coin : '',
    });
  }

  function setStripeMessage(message) {
    const el = document.getElementById('stripe-card-msg');
    if (!el) return;
    el.textContent = message || '';
    el.style.display = message ? '' : 'none';
  }

  function stripeElementStyle() {
    return {
      base: {
        color: '#e8eaf0',
        fontFamily: 'Inter, Manrope, sans-serif',
        fontSize: '13px',
        fontWeight: '500',
        '::placeholder': { color: '#7c8595' },
      },
      invalid: { color: '#ff9c9c', iconColor: '#ff9c9c' },
    };
  }

  function bindStripeField(wrapId, element) {
    const wrap = document.getElementById(wrapId);
    if (!wrap) return;
    element.on('focus', () => wrap.classList.add('ff-focus'));
    element.on('blur', () => wrap.classList.remove('ff-focus'));
    element.on('change', (event) => {
      if (event && event.error) setStripeMessage(event.error.message);
      else setStripeMessage('');
    });
  }

  function createStripeCardElement(kind, mountId, wrapId, extra) {
    const mount = document.getElementById(mountId);
    if (!mount) return null;
    mount.innerHTML = '';
    const element = API.elements.create(kind, { style: stripeElementStyle(), disableLink: true, ...(extra || {}) });
    bindStripeField(wrapId, element);
    element.mount(mount);
    return element;
  }

  function mountStripeElements() {
    if (!API.elements) return;
    const numberMount = document.getElementById('stripe-card-number');
    if (!numberMount || numberMount.dataset.mounted === '1') return;
    numberMount.dataset.mounted = '1';
    API.cardNumber = createStripeCardElement('cardNumber', 'stripe-card-number', 'stripe-field-number', { showIcon: true });
    API.cardExpiry = createStripeCardElement('cardExpiry', 'stripe-card-expiry', 'stripe-field-expiry', { placeholder: 'MM / YY' });
    API.cardCvc = createStripeCardElement('cardCvc', 'stripe-card-cvc', 'stripe-field-cvc', { placeholder: '123' });
    const walletMount = document.getElementById('stripe-wallet-mount');
    if (walletMount && walletMount.dataset.mounted !== '1') {
      walletMount.dataset.mounted = '1';
      try {
        const ua = navigator.userAgent || '';
        const isOpera = /OPR\/|Opera/i.test(ua);
        const isFirefox = /Firefox\//i.test(ua);
        const isBrave = Boolean(navigator.brave);
        const canForceGooglePay = !isOpera && !isFirefox && !isBrave;
        const express = API.elements.create('expressCheckout', {
          buttonType: { applePay: 'plain', googlePay: 'plain' },
          buttonHeight: 48,
          buttonTheme: { applePay: 'white', googlePay: 'white' },
          paymentMethods: { googlePay: canForceGooglePay ? 'always' : 'auto', applePay: 'auto', link: 'never' },
        });
        express.on('ready', (event) => {
          const methods = event && event.availablePaymentMethods ? Object.keys(event.availablePaymentMethods).filter((key) => event.availablePaymentMethods[key]) : [];
          const mount = document.getElementById('stripe-wallet-mount');
          const fallback = document.getElementById('stripe-wallet-fallback');
          if (mount) mount.hidden = methods.length === 0;
          if (fallback) fallback.hidden = methods.length > 0;
        });
        express.on('confirm', async () => {
          const code = API.orderCode;
          const base = window.location.href.split('#')[0];
          try {
            const result = await API.stripe.confirmPayment({
              elements: API.elements,
              confirmParams: { return_url: `${base}#/delivery/${encodeURIComponent(code)}` },
            });
            if (result && result.error) {
              setStripeMessage(result.error.message || 'Payment failed.');
              return;
            }
            try {
              await apiFetch(`/api/public/orders/${encodeURIComponent(code)}/sync`, { method: 'POST' });
            } catch {
              /* webhook will still mark the order paid */
            }
            finishServerOrder(code);
          } catch (error) {
            setStripeMessage(error instanceof Error ? error.message : 'Payment failed.');
          }
        });
        express.mount(walletMount);
      } catch {
        /* wallets not available in this browser */
      }
    }
  }

  function syncStripeCheckout() {
    if (!API.online) return;
    if (state.view !== 'checkout' || state.checkoutStep !== 2 || state.method !== 'card') return;
    if (!confirmationList(cartItems()).every((c) => !!state.confirms[c.id])) return;
    if (!cardsReady()) return;
    const sig = checkoutSignature('cards');
    if (API.stripeFailedSig === sig) return;
    if (API.orderCode && API.intentFor === sig) {
      mountStripeElements();
      return;
    }
    if (API.creatingOrder) return;
    void createStripeIntent(sig);
  }

  async function createStripeIntent(sig) {
    if (!window.Stripe) {
      API.stripeFailedSig = sig;
      API.stripeErrorMsg = 'Stripe.js failed to load. Check your internet connection and reload.';
      render();
      return;
    }
    const key = API.config.cards.publishableKey;
    if (API.orderCode && API.intentFor !== sig) {
      const oldCode = API.orderCode;
      clearActiveOrderState();
      clearCheckoutSnapshot();
      cancelOrderOnServer(oldCode);
    }
    API.creatingOrder = true;
    try {
      if (!API.stripe || API.stripeKey !== key) {
        API.stripe = window.Stripe(key);
        API.stripeKey = key;
        API.elements = null;
        API.orderCode = '';
        API.intentFor = '';
        API.paymentElement = null;
      }
      const res = await apiFetch('/api/public/checkout', { method: 'POST', body: JSON.stringify(checkoutPayload('cards')) });
      const order = res.order;
      API.orderCode = order.code;
      API.clientSecret = order.paymentClientSecret || '';
      API.intentFor = sig;
      API.stripeFailedSig = '';
      API.stripeErrorMsg = '';
      API.elements = API.stripe.elements({
        clientSecret: API.clientSecret,
        appearance: stripeElementsAppearance(),
      });
      API.creatingOrder = false;
      API.orderExpiresAt = Date.parse(order.expiresAt) || Date.now() + 15 * 60 * 1000;
      saveCheckoutSnapshot(order.code);
      setCheckoutPath(order.code);
      startOrderTimer();
      render();
      mountStripeElements();
    } catch (error) {
      API.creatingOrder = false;
      API.orderCode = '';
      API.clientSecret = '';
      API.elements = null;
      API.paymentElement = null;
      API.intentFor = '';
      API.stripeFailedSig = sig;
      API.stripeErrorMsg = error instanceof Error ? error.message : 'Could not start card payment.';
      render();
    }
  }

  function showStripePayError(message) {
    state.processing = false;
    state.error = message || '';
    const btn = document.querySelector('.pay-main');
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = `${ic('lock', 16)} Pay ${money(computeTotals('card').total)} with card`;
    }
    let el = document.getElementById('pay-error');
    if (!el) {
      el = document.createElement('p');
      el.className = 'form-error';
      el.id = 'pay-error';
      el.style.marginTop = '10px';
      if (btn && btn.parentElement) btn.insertAdjacentElement('afterend', el);
    }
    el.textContent = message || '';
    el.style.display = message ? '' : 'none';
  }

  async function startStripePayment() {
    if (state.processing) return;
    if (!API.online) return;
    if (!cardsReady()) {
      state.error = 'Card payments are not configured yet. Add your Stripe keys in the dashboard.';
      render();
      return;
    }
    if (!confirmationList(cartItems()).every((c) => !!state.confirms[c.id])) return;
    if (!API.elements || !API.orderCode || !API.stripe || !API.cardNumber) {
      toast('Preparing secure payment - try again in a second.');
      syncStripeCheckout();
      return;
    }
    state.error = '';
    const prevError = document.getElementById('pay-error');
    if (prevError) prevError.style.display = 'none';
    state.processing = true;
    const btn = document.querySelector('.pay-main');
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner"></span> Processing payment…';
    }
    const code = API.orderCode;
    const nameInput = document.getElementById('card-name');
    const billingName = (nameInput && nameInput.value.trim()) || fullName() || 'Customer';
    try {
      const result = await API.stripe.confirmCardPayment(API.clientSecret, {
        payment_method: {
          card: API.cardNumber,
          billing_details: {
            name: billingName,
            email: state.customer.email || undefined,
          },
        },
      });
      if (result.error) {
        showStripePayError(result.error.message || 'Payment failed.');
        return;
      }
      const intent = result.paymentIntent || {};
      if (intent.status !== 'succeeded' && intent.status !== 'processing') {
        showStripePayError('Payment was not completed. Please try again.');
        return;
      }
      try {
        await apiFetch(`/api/public/orders/${encodeURIComponent(code)}/sync`, { method: 'POST' });
      } catch {
        /* webhook will still mark the order paid */
      }
      finishServerOrder(code);
    } catch (error) {
      showStripePayError(error instanceof Error ? error.message : 'Payment failed.');
    }
  }

  function stopCryptoPolling() {
    if (API.pollTimer) {
      window.clearTimeout(API.pollTimer);
      API.pollTimer = 0;
    }
    API.pollCode = '';
  }

  function stripeElementsAppearance() {
    return {
      theme: 'night',
      variables: {
        colorPrimary: '#6fa7ff',
        colorBackground: '#16181c',
        colorText: '#e8eaf0',
        colorDanger: '#ff9c9c',
        borderRadius: '12px',
        fontFamily: 'Inter, Manrope, sans-serif',
      },
    };
  }

  const CHECKOUT_SNAPSHOT_KEY = 'boostsplug_preview_checkout_v1';

  function saveCheckoutSnapshot(code) {
    if (!code) return;
    try {
      window.localStorage.setItem(
        CHECKOUT_SNAPSHOT_KEY,
        JSON.stringify({
          code,
          method: state.method,
          coin: state.coin,
          cart: state.cart,
          promo: state.promo,
          promoInput: state.promoInput,
          customer: state.customer,
          discord: state.discord,
          confirms: state.confirms,
          country: state.country,
          savedAt: Date.now(),
        })
      );
    } catch {
      /* ignore */
    }
  }

  function clearCheckoutSnapshot() {
    try {
      window.localStorage.removeItem(CHECKOUT_SNAPSHOT_KEY);
    } catch {
      /* ignore */
    }
  }

  function readCheckoutSnapshot(code) {
    try {
      const raw = window.localStorage.getItem(CHECKOUT_SNAPSHOT_KEY);
      if (!raw) return null;
      const snap = JSON.parse(raw);
      return snap && snap.code === code ? snap : null;
    } catch {
      return null;
    }
  }

  function restoreCheckoutSnapshot(snap) {
    if (!snap) return;
    state.cart = normalizeCart(snap.cart || []);
    state.promo = snap.promo || '';
    state.promoInput = snap.promoInput || '';
    state.customer = normalizeCustomer(snap.customer || null);
    if (snap.discord) state.discord = { ...initialDiscord, ...snap.discord, connecting: false };
    state.confirms = { user: false, kick: false, move: false, apply: false, terms: false, ...(snap.confirms || {}) };
    if (snap.country) state.country = snap.country;
    state.method = snap.method === 'crypto' ? 'crypto' : 'card';
    state.coin = snap.coin || '';
    state.checkoutStep = 2;
    state.checkoutOrderCode = snap.code;
    saveCart();
    savePromo();
    saveCustomer();
    saveDiscord();
  }

  function setCheckoutPath(code) {
    const target = `/checkout/${encodeURIComponent(code)}`;
    if (window.location.pathname !== target) window.history.pushState(null, '', target);
  }

  function clearCheckoutPath() {
    if (window.location.pathname.startsWith('/checkout')) window.history.replaceState(null, '', '/checkout');
  }

  function stopOrderTimer() {
    if (API.timerInterval) {
      window.clearInterval(API.timerInterval);
      API.timerInterval = 0;
    }
  }

  function startOrderTimer() {
    stopOrderTimer();
    if (!API.orderExpiresAt) return;
    updateOrderTimer();
    API.timerInterval = window.setInterval(updateOrderTimer, 1000);
  }

  function updateOrderTimer() {
    const remaining = Math.max(0, (API.orderExpiresAt || 0) - Date.now());
    const mins = Math.floor(remaining / 60000);
    const secs = Math.floor((remaining % 60000) / 1000);
    const label = document.getElementById('pay-timer');
    if (label) label.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    const bar = document.getElementById('pay-timer-bar');
    if (bar) bar.classList.toggle('low', remaining <= 120000);
    if (API.orderExpiresAt && remaining <= 0) handleOrderExpired();
  }

  function cancelOrderOnServer(code) {
    if (!code || !API.online) return;
    apiFetch(`/api/public/orders/${encodeURIComponent(code)}/cancel`, { method: 'POST' }).catch(() => undefined);
  }

  function clearActiveOrderState() {
    stopOrderTimer();
    stopCryptoPolling();
    API.orderCode = '';
    API.clientSecret = '';
    API.elements = null;
    API.paymentElement = null;
    API.cardNumber = null;
    API.intentFor = '';
    API.creatingOrder = false;
    API.stripeFailedSig = '';
    API.stripeErrorMsg = '';
    API.orderExpiresAt = 0;
    API.cryptoOrder = { code: '', sig: '', creating: false, error: '' };
  }

  function cancelPendingOrder() {
    const code = API.orderCode || API.cryptoOrder.code;
    clearActiveOrderState();
    clearCheckoutSnapshot();
    clearCheckoutPath();
    if (code) cancelOrderOnServer(code);
  }

  function handleOrderExpired() {
    const code = API.orderCode || API.cryptoOrder.code;
    clearActiveOrderState();
    clearCheckoutSnapshot();
    if (code) cancelOrderOnServer(code);
    stopCryptoConfirming();
    state.processing = false;
    state.error = '';
    state.orderExpired = true;
    state.orderRestoreError = '';
    state.resumeLoading = false;
    state.checkoutOrderCode = '';
    state.checkoutStep = 2;
    clearCheckoutPath();
    render();
  }

  async function resumeCheckoutOrder(code) {
    if (state.view !== 'checkout' || !code) return;
    API.resumingCode = code;
    state.checkoutOrderCode = code;
    state.orderExpired = false;
    state.orderRestoreError = '';
    state.resumeLoading = true;
    state.error = '';
    render();
    try {
      const snap = readCheckoutSnapshot(code);
      const pub = await apiFetch(`/api/public/orders/${encodeURIComponent(code)}`);
      if (state.view !== 'checkout' || API.resumingCode !== code) return;
      if (pub.status === 'paid') {
        state.resumeLoading = false;
        API.resumingCode = '';
        finishServerOrder(code);
        return;
      }
      if (!snap) {
        state.resumeLoading = false;
        API.resumingCode = '';
        state.checkoutOrderCode = '';
        state.orderRestoreError = 'This order was started in another browser or the checkout session expired. Please start a new order.';
        state.orderExpired = true;
        render();
        return;
      }
      restoreCheckoutSnapshot(snap);
      state.checkoutStep = 2;
      state.orderExpired = false;
      state.resumeLoading = false;
      API.resumingCode = '';
      API.orderExpiresAt = Date.parse(pub.expiresAt) || Date.now() + 15 * 60 * 1000;
      if (state.method === 'crypto') {
        if (!API.config || !API.config.crypto || !API.config.crypto.ready || !serverCoin(state.coin)) {
          throw new Error('Crypto payments are not available anymore.');
        }
        API.cryptoOrder = { code, sig: checkoutSignature('crypto'), creating: false, error: '' };
        startOrderTimer();
        render();
        startCryptoPolling();
        return;
      }
      if (!cardsReady()) throw new Error('Card payments are not available anymore.');
      const key = API.config.cards.publishableKey;
      if (!window.Stripe) throw new Error('Stripe.js failed to load. Reload the page.');
      if (!API.stripe || API.stripeKey !== key) {
        API.stripe = window.Stripe(key);
        API.stripeKey = key;
      }
      API.orderCode = code;
      API.clientSecret = pub.paymentClientSecret || '';
      API.intentFor = checkoutSignature('cards');
      API.stripeFailedSig = '';
      API.stripeErrorMsg = '';
      API.creatingOrder = false;
      API.elements = API.stripe.elements({ clientSecret: API.clientSecret, appearance: stripeElementsAppearance() });
      startOrderTimer();
      render();
      mountStripeElements();
    } catch (error) {
      if (API.resumingCode !== code) return;
      API.resumingCode = '';
      state.resumeLoading = false;
      clearCheckoutSnapshot();
      state.checkoutOrderCode = '';
      state.orderRestoreError = '';
      state.orderExpired = true;
      if (error && (error.status === 410 || error.status === 404 || error.code === 'order_expired')) {
        clearCheckoutPath();
      } else {
        state.orderRestoreError = error instanceof Error ? error.message : 'Could not restore this order.';
      }
      render();
    }
  }

  function resetCryptoOrder() {
    stopCryptoPolling();
    API.cryptoOrder = { code: '', sig: '', creating: false, error: '' };
  }

  function startCryptoPolling() {
    if (!API.cryptoOrder.code || API.pollTimer) return;
    API.pollCode = API.cryptoOrder.code;
    const tick = async () => {
      API.pollTimer = 0;
      const code = API.pollCode;
      if (!code) return;
      try {
        const pub = await apiFetch(`/api/public/orders/${encodeURIComponent(code)}`);
        if (!API.pollCode || API.pollCode !== code) return;
        if (pub.status === 'paid') {
          stopCryptoPolling();
          state.orders[code] = adaptServerOrder(pub);
          state.cryptoStatus = 'confirmed';
          state.confirmGot = state.confirmNeed;
          render();
          cryptoRedirectTimer = window.setTimeout(() => {
            cryptoRedirectTimer = 0;
            finishServerOrder(code);
          }, 2600);
          return;
        }
      } catch {
        /* keep polling - transient network errors */
      }
      if (API.pollCode === code) API.pollTimer = window.setTimeout(tick, 3000);
    };
    API.pollTimer = window.setTimeout(tick, 3000);
  }

  async function ensureCryptoOrder() {
    if (!API.online) return;
    if (state.view !== 'checkout' || state.checkoutStep !== 2 || state.method !== 'crypto' || !state.coin) return;
    if (!confirmationList(cartItems()).every((c) => !!state.confirms[c.id])) return;
    if (!cryptoReadyFor(state.coin)) return;
    const sig = checkoutSignature('crypto');
    if (API.cryptoOrder.code && API.cryptoOrder.sig !== sig) {
      const oldCode = API.cryptoOrder.code;
      API.cryptoOrder = { code: '', sig: '', creating: false, error: '' };
      clearCheckoutSnapshot();
      cancelOrderOnServer(oldCode);
    }
    if (API.cryptoOrder.sig === sig) {
      if (!API.cryptoOrder.error) startCryptoPolling();
      return;
    }
    if (API.cryptoOrder.creating) return;
    API.cryptoOrder = { code: '', sig, creating: true, error: '' };
    try {
      const res = await apiFetch('/api/public/checkout', { method: 'POST', body: JSON.stringify(checkoutPayload('crypto')) });
      API.cryptoOrder = { code: res.order.code, sig, creating: false, error: '' };
      API.orderExpiresAt = Date.parse(res.order.expiresAt) || Date.now() + 15 * 60 * 1000;
      saveCheckoutSnapshot(res.order.code);
      setCheckoutPath(res.order.code);
      startOrderTimer();
      state.error = '';
      render();
      startCryptoPolling();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not start the crypto order.';
      API.cryptoOrder = { code: '', sig, creating: false, error: message };
      state.error = message;
      render();
    }
  }

  function adaptServerOrder(pub) {
    const method = pub.paymentMethod === 'cards' ? 'card' : pub.paymentMethod;
    let coinId = null;
    if (method === 'crypto') {
      if (state.coin) coinId = state.coin;
      else {
        const label = String(pub.paymentMethodLabel || '').toLowerCase();
        if (label.includes('litecoin') || label.includes('ltc')) coinId = 'ltc';
        else if (label.includes('solana') || label.includes('sol')) coinId = 'sol';
      }
    }
    return {
      _server: true,
      code: pub.code,
      createdAt: Date.parse(pub.createdAt) || Date.now(),
      method,
      methodLabel: method === 'crypto' && coinId ? `Crypto - ${coinById(coinId).name} (${coinById(coinId).net})` : '',
      coin: coinId,
      promo: '',
      country: pub.country || '',
      customer: { ...state.customer, name: pub.customerName || state.customer.name },
      items: pub.items.map((item, index) => ({
        id: `srv-${index}`,
        name: item.productName,
        cat: '',
        img: serverImage(item.imageUrl) || 'assets/products/1-month-server-boost.webp',
        qty: item.quantity,
        price: item.unitPriceCents,
        delivered: item.deliveredContent || '',
        deliveryStatus: item.deliveryStatus || '',
      })),
      sub: pub.subtotalCents,
      promoDiscount: 0,
      cryptoDiscount: 0,
      fee: 0,
      total: pub.totalCents,
      status: pub.status,
      delivered: !!pub.delivered,
    };
  }

  async function ensureServerOrder(code) {
    if (!API.online || !code) return;
    if (state.orders[code] || API.loadingOrders[code]) return;
    API.loadingOrders[code] = true;
    try {
      const pub = await apiFetch(`/api/public/orders/${encodeURIComponent(code)}`);
      state.orders[code] = adaptServerOrder(pub);
      delete API.orderErrors[code];
    } catch (error) {
      API.orderErrors[code] = error instanceof Error ? error.message : 'Order not found';
    }
    delete API.loadingOrders[code];
    if (state.view === 'delivery' && state.deliveryCode === code) render();
  }

  function finishServerOrder(code) {
    stopCryptoPolling();
    stopCryptoConfirming();
    stopOrderTimer();
    clearCheckoutSnapshot();
    API.orderExpiresAt = 0;
    API.resumingCode = '';
    state.orderExpired = false;
    state.orderRestoreError = '';
    state.resumeLoading = false;
    state.checkoutOrderCode = '';
    API.orderCode = '';
    API.clientSecret = '';
    API.elements = null;
    API.paymentElement = null;
    API.intentFor = '';
    API.creatingOrder = false;
    API.stripeFailedSig = '';
    API.stripeErrorMsg = '';
    API.cryptoOrder = { code: '', sig: '', creating: false, error: '' };
    state.cart = [];
    state.promo = '';
    state.promoInput = '';
    state.promoError = '';
    state.error = '';
    state.confirms = { user: false, kick: false, move: false, apply: false, terms: false };
    state.confirmMissing = false;
    state.card = { number: '', expiry: '', cvc: '', name: '' };
    state.method = '';
    state.coin = '';
    state.cryptoStatus = 'waiting';
    state.confirmGot = 0;
    state.processing = false;
    state.cartOpen = false;
    saveCart();
    savePromo();
    go(`#/delivery/${encodeURIComponent(code)}`);
  }

  const appEl = document.getElementById('app');
  const cartRoot = document.getElementById('cart-root');
  const toastRoot = document.getElementById('toast-root');

  function esc(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function money(cents) {
    const sign = cents < 0 ? '-' : '';
    return `${sign}€${(Math.abs(Number(cents) || 0) / 100).toFixed(2)}`;
  }

  function productById(id) {
    return PRODUCTS.find((p) => p.id === id) || null;
  }

  function cartItems() {
    return state.cart
      .map((row) => {
        const product = productById(row.id);
        return product ? { ...product, qty: row.qty } : null;
      })
      .filter(Boolean);
  }

  function cartCount() {
    return state.cart.reduce((sum, row) => sum + row.qty, 0);
  }

  function saveCart() {
    storage.set(KEYS.cart, state.cart);
  }

  function saveOrders() {
    storage.set(KEYS.orders, state.orders);
  }

  function savePromo() {
    storage.set(KEYS.promo, state.promo);
  }

  function saveCustomer() {
    storage.set(KEYS.customer, state.customer);
  }

  function saveDiscord() {
    storage.set(KEYS.discord, state.discord);
  }

  /* Boostsplug-style checkout confirmations: TOS/refund, boost rules and linked Discord username */
  function confirmationList(items) {
    const list = [];
    if (state.discord.connected && state.discord.username) {
      list.push({
        id: 'user',
        html: `I confirm that my Discord username is <b>@${esc(state.discord.username)}</b>.`,
      });
    }
    if (items.some((item) => item.kind === 'boost')) {
      list.push({ id: 'kick', html: 'I confirm that the boosting accounts will not be kicked or banned.' });
      list.push({ id: 'move', html: 'I understand that the boosts cannot be transferred once applied.' });
      list.push({
        id: 'apply',
        html: 'I confirm that "Apply to join" (membership screening) is turned off on my server.',
      });
    }
    list.push({
      id: 'terms',
      html: `I agree to the <button type="button" class="cc-link" data-action="legal" data-legal="terms">Terms</button> and <button type="button" class="cc-link" data-action="legal" data-legal="refund">Refund Policy</button> and ask for delivery to start right away.`,
    });
    return list;
  }

  function confirmsOk() {
    const missing = confirmationList(cartItems()).filter((c) => !state.confirms[c.id]);
    if (missing.length === 0) return true;
    state.confirmMissing = true;
    state.error = 'Please accept the confirmations before paying.';
    state.processing = false;
    render();
    window.setTimeout(() => {
      const el = document.querySelector('.confirm-checks');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 0);
    return false;
  }

  function coinById(id) {
    return COINS.find((c) => c.id === id) || COINS[0];
  }

  const MASCOTS = [
    'assets/mascots/mascot-fly.webp',
    'assets/mascots/mascot-wave.webp',
    'assets/mascots/mascot-left.webp',
    'assets/mascots/mascot-right.webp',
    'assets/mascots/mascot-about.webp',
  ];

  function mascotFor(seed, offset = 0) {
    let hash = 0;
    for (let i = 0; i < String(seed).length; i++) hash = (hash * 31 + String(seed).charCodeAt(i)) >>> 0;
    return MASCOTS[(hash + offset) % MASCOTS.length];
  }

  function randomKey(prefix) {
    const group = () => {
      let out = '';
      for (let i = 0; i < 4; i++) out += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
      return out;
    };
    return `${prefix}-${group()}-${group()}-${group()}-${group()}`;
  }

  function randomPublicCode() {
    const group = () => {
      let out = '';
      for (let i = 0; i < 5; i++) out += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
      return out;
    };
    let code = '';
    do code = `PLUG-${group()}-${group()}`;
    while (state.orders[code]);
    return code;
  }

  function randomHex(length) {
    const chars = '0123456789abcdef';
    let out = '';
    for (let i = 0; i < length; i++) out += chars[Math.floor(Math.random() * chars.length)];
    return out;
  }

  function randomToken() {
    const base = btoaUnicode(`boostsplug-preview-${Date.now()}-${Math.random()}`).replace(/=+$/g, '');
    return `${base}.${randomHex(8)}.${randomHex(12)}`;
  }

  function btoaUnicode(text) {
    try {
      return window.btoa(text);
    } catch {
      return 'Y2xlbnoucHJldmlldw';
    }
  }

  function generateDelivery(product, qty) {
    const lines = [];
    for (let i = 0; i < qty; i++) {
      if (product.kind === 'boost') lines.push(randomKey('BOOST'));
      else if (product.kind === 'panel') lines.push(randomKey('PANEL'));
      else if (product.kind === 'nitro') lines.push(`https://discord.gift/${randomHex(16)}`);
      else if (product.kind === 'account') lines.push(`token: ${randomToken()}`);
      else lines.push(randomKey('SRC'));
    }
    return lines.join('\n');
  }

  function toast(message, kind = 'ok') {
    if (!toastRoot) return;
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    el.textContent = message;
    toastRoot.appendChild(el);
    window.setTimeout(() => el.remove(), 2400);
  }

  function copyText(text, label = 'Copied to clipboard.') {
    const done = () => toast(label);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
    } else {
      fallbackCopy(text, done);
    }
  }

  function flashCopied(btn) {
    if (!btn) return;
    const row = btn.closest('.pi-copy-row, .code-pill, .delivered-box');
    const iconOnly = btn.classList.contains('copy-btn');
    if (!btn.dataset.origHtml) btn.dataset.origHtml = btn.innerHTML;
    window.clearTimeout(btn._copyTimer);
    btn.classList.remove('copied');
    void btn.offsetWidth;
    btn.classList.add('copied');
    if (iconOnly) btn.innerHTML = ic('check', 13);
    else if (btn.classList.contains('btn')) btn.innerHTML = `${ic('check', 15)} Copied!`;
    btn._copyTimer = window.setTimeout(() => {
      btn.classList.remove('copied');
      if (btn.dataset.origHtml) btn.innerHTML = btn.dataset.origHtml;
    }, 1500);
    if (row) {
      window.clearTimeout(row._copyTimer);
      row.classList.remove('copied');
      void row.offsetWidth;
      row.classList.add('copied');
      row._copyTimer = window.setTimeout(() => row.classList.remove('copied'), 1500);
    }
  }

  function fallbackCopy(text, done) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      done();
    } catch {
      toast('Copy failed — select the text manually.', 'err');
    }
  }

  /* --------------------------------- icons -------------------------------- */

  const ICONS = {
    arrowLeft: '<path d="M19 12H5M12 19l-7-7 7-7"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    shield: '<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3z"/><path d="M9 12l2 2 4-4"/>',
  user: '<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20c1.2-3.5 4-5.2 7.5-5.2s6.3 1.7 7.5 5.2"/>',
    cart: '<circle cx="9" cy="20" r="1.4"/><circle cx="17" cy="20" r="1.4"/><path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.8a2 2 0 0 0 2-1.6L21 8H6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    trash: '<path d="M4 7h16M9 7V5h6v2M7 7l1 13h8l1-13M10 11v6M14 11v6"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
    check: '<path d="M4 12.5l5 5L20 6.5"/>',
    bolt: '<path d="M13 2L4 14h6l-1 8 9-12h-6l1-8z"/>',
    chat: '<path d="M21 12a8 8 0 0 1-8 8H4l2-3a8 8 0 1 1 15-5z"/>',
    tag: '<path d="M20 12l-8 8-9-9V3h8l9 9z"/><circle cx="7.5" cy="7.5" r="1.2"/>',
    card: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19"/>',
  swap: '<path d="M4 8h13l-3.5-3.5M20 16H7l3.5 3.5"/>',
  box: '<path d="M21 8l-9-5-9 5v8l9 5 9-5V8z"/><path d="M3.3 8.2L12 13l8.7-4.8"/><path d="M12 13v8.3"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    arrowRight: '<path d="M5 12h14M12 5l7 7-7 7"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
    hourglass: '<path d="M5 22h14M5 2h14M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3z"/>',
  };

  function ic(name, size = 16, extra = '') {
    return `<svg class="icon ${extra}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
  }

  /* -------------------------------- totals -------------------------------- */

  function computeTotals(method = state.method) {
    const items = cartItems();
    const sub = items.reduce((sum, item) => sum + item.price * item.qty, 0);
    const promoRate = PROMO_CODES[state.promo] || 0;
    const promoDiscount = Math.round(sub * promoRate);
    let fee = 0;
    let cryptoDiscount = 0;
    if (method === 'crypto') {
      cryptoDiscount = Math.round(sub * CRYPTO_OFF);
    } else if (method === 'card') {
      fee = sub > 0 ? CARD_FEE : 0;
    } else if (method === 'cashapp' || method === 'paypal') {
      fee = sub > 0 ? ALT_FEE : 0;
    }
    const total = Math.max(0, sub - promoDiscount - cryptoDiscount + fee);
    return { items, sub, promoDiscount, fee, cryptoDiscount, total };
  }

  function coinAmountText(eurCents, coin) {
    const amount = (eurCents / 100) / coin.rate;
    if (coin.stable) return `${amount.toFixed(2)} ${coin.sym}`;
    if (amount >= 100) return `${amount.toFixed(2)} ${coin.sym}`;
    if (amount >= 1) return `${amount.toFixed(4)} ${coin.sym}`;
    return `${amount.toFixed(6)} ${coin.sym}`;
  }

  /* -------------------------------- routing ------------------------------- */

  function parseHash() {
    const raw = (window.location.hash || '').replace(/^#/, '');
    if (raw.startsWith('/delivery/')) {
      return { view: 'delivery', code: decodeURIComponent(raw.slice('/delivery/'.length)) };
    }
    if (raw.startsWith('/cart')) return { view: 'cart', code: '' };
    const pathMatch = /^\/checkout\/([^/]+)\/?$/.exec(window.location.pathname || '');
    if (pathMatch && (raw === '' || raw.startsWith('/checkout'))) {
      return { view: 'checkout', code: decodeURIComponent(pathMatch[1]) };
    }
    if (raw.startsWith('/checkout') || window.location.pathname === '/checkout' || window.location.pathname === '/checkout/') {
      return { view: 'checkout', code: '' };
    }
    return { view: 'shop', code: '' };
  }

  function applyRoute() {
    const route = parseHash();
    state.view = route.view;
    state.deliveryCode = route.view === 'delivery' ? route.code : '';
    state.cartOpen = false;
    state.error = '';
    state.promoError = '';
    if (route.view !== 'checkout') {
      state.resumeLoading = false;
      state.checkoutOrderCode = '';
      state.orderExpired = false;
      state.orderRestoreError = '';
      state.confirmGot = 0;
      if (API.orderCode || API.cryptoOrder.code) cancelPendingOrder();
      else if (API.orderExpiresAt) clearActiveOrderState();
      state.cryptoStatus = 'waiting';
      state.processing = false;
      stopCryptoConfirming();
      if (window.location.pathname.startsWith('/checkout/')) {
        window.history.replaceState(null, '', '/' + (window.location.hash || '#/'));
      }
    }
    if (route.view === 'checkout' && route.code) {
      void resumeCheckoutOrder(route.code);
      return;
    }
    if (route.view === 'checkout') {
      state.checkoutOrderCode = '';
      state.resumeLoading = false;
      state.orderExpired = false;
      state.orderRestoreError = '';
      API.resumingCode = '';
    }
    render();
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  }

  function go(hash) {
    const target = hash || '#/';
    if (window.location.pathname.startsWith('/checkout')) {
      window.history.pushState(null, '', '/' + target);
      applyRoute();
      return;
    }
    if (window.location.hash === target) applyRoute();
    else window.location.hash = target;
  }

  /* --------------------------------- header ------------------------------- */

  function headerHTML(mode) {
    let left = '<span class="pill purple">Instant digital delivery</span>';
    if (mode === 'checkout' || mode === 'delivery' || mode === 'cart') {
      left = `<a class="back-link" href="#/" data-action="back-shop">${ic('arrowLeft', 14)} Back to shop</a>`;
    }
    const sub = mode === 'checkout' ? 'Checkout' : mode === 'delivery' ? 'Delivery' : mode === 'cart' ? 'Cart' : '';
    const rating = `
      <div class="rating">
        <div class="rating-avatars">
          <img src="assets/vouches/hatmza.webp" alt="" width="22" height="22" />
          <img src="assets/vouches/0v3rym.webp" alt="" width="22" height="22" />
          <img src="assets/vouches/visio.webp" alt="" width="22" height="22" />
        </div>
        <div>
          <span class="rating-strong">5.0</span> <span class="rating-stars">★★★★★</span>
          <small>26 vouches on Discord</small>
        </div>
      </div>`;
    const cartBtn =
      mode === 'shop'
        ? `<a class="cart-btn" href="#/cart" data-action="goto-cart" aria-label="Open cart">${ic('cart', 16)} Cart <span class="cart-count">${cartCount()}</span></a>`
        : '';
    return `
      <header class="hdr">
        <div class="hdr-inner">
          <div class="hdr-left">${left}</div>
          <div class="hdr-center">
            <a class="brand" href="#/" aria-label="Boostsplug Store">
              <span class="brand-mark">B</span>
              <span>BOOSTSPLUG</span>
              ${sub ? `<span class="brand-sub">${sub}</span>` : '<span class="brand-accent">STORE</span>'}
            </a>
          </div>
          <div class="hdr-right">${rating}${cartBtn}</div>
        </div>
      </header>`;
  }

  /* ---------------------------------- shop -------------------------------- */

  function shopHTML() {
    const filtered = state.category === 'All' ? PRODUCTS : PRODUCTS.filter((p) => p.cat === state.category);
    const cards = filtered
      .map(
        (p) => `
        <article class="product-card">
          <div class="product-media">
            <span class="badge-tl pill green">${ic('bolt', 11)} ${esc(p.tag)}</span>
            <span class="badge-tr pill purple">${esc(p.badge)}</span>
            <img src="${p.img}" alt="${esc(p.name)}" loading="lazy" />
          </div>
          <div class="product-body">
            <h3>${esc(p.name)}</h3>
            <p class="product-desc">${esc(p.desc)}</p>
            <div class="product-meta">
              <span class="pill">${esc(p.cat)}</span>
              <span class="pill green">${ic('clock', 11)} Auto delivery</span>
            </div>
            <div class="product-foot">
              <div class="price">${money(p.price)} <old>${money(p.oldPrice)}</old></div>
              <div class="product-actions">
                <button type="button" class="icon-btn" data-action="add-cart" data-id="${p.id}" aria-label="Add ${esc(p.name)} to cart" title="Add to cart">${ic('cart', 16)}</button>
                <button type="button" class="btn btn-purple add-btn" data-action="buy-now" data-id="${p.id}">Buy now</button>
              </div>
            </div>
          </div>
        </article>`,
      )
      .join('');

    return `
      ${headerHTML('shop')}
      <main class="page">
        <section class="shop-hero boostsplug-hero">
          <div class="hero-stars" aria-hidden="true"></div>
          <div class="hero-bottom-glow" aria-hidden="true"></div>
          <img class="hero-side-mascot left" src="assets/mascots/mascot-left.webp" alt="" aria-hidden="true" />
          <img class="hero-side-mascot right" src="assets/mascots/mascot-wave.webp" alt="" aria-hidden="true" />
          <div class="boostsplug-hero-inner">
            <div class="boostsplug-logo">
              <span class="boostsplug-crescent"></span>
              <span>Boostsplug</span>
            </div>
            <h1>Instant boosts,<br /><em>without the wait.</em></h1>
            <p>Premium server boosts, Nitro, licenses and tools — delivered automatically right after payment. Pay with crypto and save up to 85%.</p>
            <div class="boostsplug-hero-cta">
              <a href="#products" class="btn btn-blue">${ic('cart', 15)} Browse products</a>
              <button type="button" class="btn btn-indigo" data-action="discord">${DISCORD_SVG} Join Discord</button>
            </div>
            <div class="boostsplug-trust">
              <div class="trust-avatars">
                <img src="assets/vouches/hatmza.webp" alt="Hatmza" title="Hatmza · 14x Server Boosts [1 Month] · 4.60€ · Stripe" width="28" height="28" />
                <img src="assets/vouches/0v3rym.webp" alt="0V3RYM_Dev" title="0V3RYM_Dev · 14x Server Boosts [1 Month] · 4.1€ · Stripe" width="28" height="28" />
                <img src="assets/vouches/visio.webp" alt="visio" title="visio · 14x Server Boosts [1 Month] · 4.42€ · Stripe" width="28" height="28" />
                <img src="assets/vouches/hedge.webp" alt="Hedge" title="Hedge · 14x Server Boosts [3 Months] · €6.35 · Stripe" width="28" height="28" />
                <span class="trust-more" title="22 more real vouches in Discord #vouches">+22</span>
              </div>
              <div class="trust-stars"><span>★★★★★</span> <b>5.0</b> · 26 vouches on Discord</div>
            </div>
            <div class="boostsplug-paywith">
              <span>PAY WITH</span>
              <div class="pay-icons">
                <img src="assets/pay/btc.svg" alt="Bitcoin" />
                <img src="assets/pay/googlepay.svg" alt="Google Pay" />
                <img src="assets/pay/paypal.svg" alt="PayPal" />
                <img src="assets/pay/ethereum.svg" alt="Ethereum" />
                <img src="assets/pay/tether.svg" alt="Tether" />
                <img src="assets/pay/litecoin.svg" alt="Litecoin" />
                <img src="assets/pay/visa.svg" alt="Visa" />
              </div>
            </div>
          </div>
        </section>

        <section id="products">
          <div class="shop-sections">
            <h2>Popular products</h2>
            <div class="cat-pills" role="tablist">
              ${CATEGORIES.map((cat) => `<button type="button" class="cat-pill${state.category === cat ? ' on' : ''}" data-action="set-category" data-cat="${cat}">${cat}</button>`).join('')}
            </div>
          </div>
          <div class="product-grid">${cards || '<p class="product-desc">No products in this category.</p>'}</div>
        </section>

        <footer class="store-foot">
          <span>© ${new Date().getFullYear()} Boostsplug Store — static preview (test mode, no real payments).</span>
          <span>Need help? <a href="#/" data-action="discord" style="color:var(--purple-2)">Join our Discord</a></span>
        </footer>
      </main>`;
  }

  /* ---------------------------------- cart -------------------------------- */

  function cartItemHTML(item) {
    return `
      <div class="cart-item">
        <div class="cart-item-thumb"><img src="${item.img}" alt="" /></div>
        <div class="cart-item-info">
          <b>${esc(item.name)}</b>
          <small>${esc(item.cat)} · ${money(item.price)} each</small>
          <div class="qty-stepper">
            <button type="button" data-action="qty-dec" data-id="${item.id}" aria-label="Decrease quantity">−</button>
            <span>${item.qty}</span>
            <button type="button" data-action="qty-inc" data-id="${item.id}" aria-label="Increase quantity">+</button>
          </div>
        </div>
        <div class="cart-item-side">
          <b>${money(item.price * item.qty)}</b>
          <button type="button" class="remove-btn" data-action="remove-item" data-id="${item.id}" aria-label="Remove ${esc(item.name)}">${ic('trash', 15)}</button>
        </div>
      </div>`;
  }

  function renderCart() {
    if (!cartRoot) return;
    const items = cartItems();
    const count = cartCount();
    const sub = items.reduce((sum, item) => sum + item.price * item.qty, 0);
    const open = state.cartOpen;
    cartRoot.innerHTML = `
      <div class="drawer-backdrop${open ? ' open' : ''}" data-action="close-cart"></div>
      <aside class="cart-drawer${open ? ' open' : ''}" aria-label="Shopping cart" aria-hidden="${open ? 'false' : 'true'}">
        <div class="drawer-head">
          <h3>Your cart <small>${count} item${count === 1 ? '' : 's'}</small></h3>
          <button type="button" class="drawer-close" data-action="close-cart" aria-label="Close cart">${ic('x', 15)}</button>
        </div>
        ${
          items.length === 0
            ? `<div class="cart-empty">
                <span class="empty-icon">${ic('cart', 26)}</span>
                <b>Your cart is empty</b>
                <p style="margin:0;color:var(--muted);font-size:12px">Add a product to get started — delivery is automatic.</p>
                <button type="button" class="btn btn-purple" data-action="close-cart">Browse products</button>
              </div>`
            : `<div class="drawer-body">${items.map(cartItemHTML).join('')}</div>
               <div class="drawer-foot">
                 <div class="totals-row"><span>Subtotal</span><b style="color:var(--text)">${money(sub)}</b></div>
                 <p class="secure-note" style="margin:0;text-align:left">${ic('bolt', 12)} Crypto saves 85% · card adds ${money(CARD_FEE)}</p>
                 <button type="button" class="btn btn-green btn-block" data-action="goto-checkout">${ic('lock', 15)} Continue to checkout</button>
                 <button type="button" class="btn btn-ghost btn-block" data-action="close-cart">Continue shopping</button>
               </div>`
        }
      </aside>`;
    document.body.style.overflow = open ? 'hidden' : '';
  }

  /* ------------------------------- cart page ------------------------------ */

  function cartRowHTML(item) {
    return `
      <div class="cart-row">
        <div class="cart-row-thumb"><img src="${item.img}" alt="" /></div>
        <div class="cart-row-info">
          <div class="cart-row-title">
            <b>${esc(item.name)}</b>
            <span class="pill">${esc(item.cat)}</span>
            <span class="pill green">${ic('bolt', 11)} Instant delivery</span>
          </div>
          <p>${esc(item.desc)}</p>
          <small>${money(item.price)} each · automatic delivery after payment</small>
        </div>
        <div class="cart-row-qty">
          <span class="cart-col-label">Quantity</span>
          <div class="qty-stepper">
            <button type="button" data-action="qty-dec" data-id="${item.id}" aria-label="Decrease quantity">−</button>
            <span>${item.qty}</span>
            <button type="button" data-action="qty-inc" data-id="${item.id}" aria-label="Increase quantity">+</button>
          </div>
        </div>
        <div class="cart-row-total">
          <span class="cart-col-label">Total</span>
          <b>${money(item.price * item.qty)}</b>
          <button type="button" class="remove-btn" data-action="remove-item" data-id="${item.id}" aria-label="Remove ${esc(item.name)}">${ic('trash', 15)} Remove</button>
        </div>
      </div>`;
  }

  function cartPageHTML() {
    const items = cartItems();
    const count = cartCount();
    const sub = items.reduce((sum, item) => sum + item.price * item.qty, 0);
    const cryptoTotal = computeTotals('crypto');
    const cardTotal = computeTotals('card');

    return `
      ${headerHTML('cart')}
      <main class="cart-shell">
        <div class="cart-head-row">
          <div>
            <span class="eyebrow">${ic('cart', 12)} Shopping cart</span>
            <h1>Your cart <span class="cart-head-count">${count} item${count === 1 ? '' : 's'}</span></h1>
            <p>Review your products and quantities before checkout. Every item is delivered automatically once payment is confirmed.</p>
          </div>
          <a class="btn btn-ghost" href="#/" data-action="back-shop">${ic('arrowLeft', 15)} Continue shopping</a>
        </div>

        ${
          items.length === 0
            ? `<div class="empty-page">
                <span class="empty-icon" style="width:58px;height:58px;border-radius:18px;background:rgba(139,92,246,.12);border:1px solid rgba(139,92,246,.25);display:grid;place-items:center;margin:0 auto 12px;color:var(--purple-2)">${ic('cart', 26)}</span>
                <h1>Your cart is empty</h1>
                <p>Add a product to your cart and come back — delivery is automatic and instant.</p>
                <a class="btn btn-purple" href="#/" data-action="back-shop">${ic('arrowLeft', 15)} Browse products</a>
              </div>`
            : `<div class="cart-full-grid">
                <section class="panel cart-list-panel">
                  <div class="cart-list-head">
                    <h2>Products in your cart</h2>
                    <span class="pill">${count} item${count === 1 ? '' : 's'}</span>
                  </div>
                  <div class="cart-rows">${items.map(cartRowHTML).join('')}</div>
                  <div class="cart-list-foot">
                    <span>${ic('shield', 13)} Buyer protected · encrypted checkout</span>
                    <button type="button" class="edit-link" style="margin:0" data-action="back-shop">${ic('arrowLeft', 13)} Add more products</button>
                  </div>
                </section>

                <aside class="panel cart-summary-panel">
                  <h2>Order summary</h2>
                  <p class="cart-summary-sub">What you're buying</p>
                  <div class="cart-summary-items">
                    ${items
                      .map(
                        (item) => `
                      <div class="cart-summary-item">
                        <span><b>${esc(item.name)}</b><small>${item.qty} × ${money(item.price)} each</small></span>
                        <b>${money(item.price * item.qty)}</b>
                      </div>`,
                      )
                      .join('')}
                  </div>
                  <div class="summary-rows">
                    <div class="row"><span>Subtotal (${count} item${count === 1 ? '' : 's'})</span><b>${money(sub)}</b></div>
                    <div class="row discount"><span>Crypto discount (85% off)</span><b>−${money(cryptoTotal.cryptoDiscount)}</b></div>
                    <div class="row" style="padding-top:2px"><span>Pay with crypto</span><b style="color:var(--green);font-family:var(--head);font-size:15px">${money(cryptoTotal.total)}</b></div>
                    <div class="row"><span>Pay with card (+${money(CARD_FEE)} fee)</span><b>${money(cardTotal.total)}</b></div>
                  </div>
                  <p class="cart-summary-note">${ic('bolt', 13)} <span>Cryptocurrency is <b>85% cheaper</b> than card. Promo code can be applied at checkout.</span></p>
                  <button type="button" class="btn btn-green btn-block cart-checkout-btn" data-action="goto-checkout">${ic('lock', 16)} Continue to checkout</button>
                  <a class="btn btn-ghost btn-block" href="#/" data-action="back-shop">Continue shopping</a>
                  <div class="cart-trust-row">
                    <span>${ic('lock', 12)} Encrypted</span>
                    <span>${ic('bolt', 12)} Instant delivery</span>
                    <span>${ic('chat', 12)} 24/7 support</span>
                  </div>
                </aside>
              </div>`
        }
      </main>`;
  }

  /* -------------------------------- checkout ------------------------------ */

  function logoChips() {
    return `
      <span class="logo-row">
        <span class="logo-chip visa"><img src="assets/pay/visa.svg" alt="Visa" /></span>
        <span class="logo-chip mc"><img src="assets/pay/mastercard.svg" alt="Mastercard" /></span>
        <span class="logo-chip apple"><img src="assets/pay/applepay.svg" alt="Apple Pay" /></span>
        <span class="logo-chip gpay"><img src="assets/pay/googlepay.svg" alt="Google Pay" /></span>
      </span>`;
  }

  function coinIconHTML(coin) {
    if (coin.icon) return `<span class="coin-ic coin-ic-${coin.id}"><img src="${coin.icon}" alt="" /></span>`;
    return `<span class="coin-ic" style="background:${coin.color}">${esc(coin.letter || coin.sym.slice(0, 1))}</span>`;
  }

  function coinGridHTML() {
    return `
      <div class="coin-section">
        <h3>Select cryptocurrency</h3>
        <div class="coin-grid">
          ${COINS.map(
            (coin) => `
            <button type="button" class="coin-tile coin-${coin.id}" data-action="select-coin" data-coin="${coin.id}">
              ${coinIconHTML(coin)}
              <span><b>${esc(coin.name)}</b><small>${esc(coin.net)}</small></span>
            </button>`,
          ).join('')}
        </div>
      </div>`;
  }

  function paymentInstructionsHTML(totals) {
    const coin = coinById(state.coin);
    const apiCoin = API.online ? serverCoin(coin.id) : null;
    const address = apiCoin && apiCoin.address ? apiCoin.address : coin.address;
    const amountText = coinAmountText(totals.total, coin);
    const status = state.cryptoStatus || 'waiting';
    const need = state.confirmNeed || 6;
    const got = Math.min(state.confirmGot || 0, need);
    const statusLabel =
      status === 'waiting'
        ? 'Waiting for payment…'
        : status === 'confirming'
          ? 'Waiting for confirmations'
          : 'Payment confirmed';
    const segments = Array.from({ length: need }, (_, i) => `<i class="${i < got ? 'on' : ''}"></i>`).join('');
    const body =
      status === 'waiting'
        ? `<div class="pi-body">
          <div class="pi-qr">
            ${
              address === coin.address
                ? `<img src="assets/qr-${coin.id}.png" alt="QR code for the ${esc(coin.name)} address" width="150" height="150" />`
                : `<span class="pi-qr-coin">${coinIconHTML(coin)}</span>`
            }
          </div>
          <div class="pi-info">
            <div class="pi-field">
              <span class="pi-label">Send exactly</span>
              <div class="pi-copy-row">
                <b class="pi-amount">${esc(amountText)}</b>
                <button type="button" class="copy-btn" data-action="copy" data-copy="${esc(amountText)}" aria-label="Copy amount">${ic('copy', 13)}</button>
              </div>
              <small class="pi-eur">≈ ${money(totals.total)} EUR · ${esc(coin.name)} (${esc(coin.net)})</small>
            </div>
            <div class="pi-field">
              <span class="pi-label">Wallet address</span>
              <div class="pi-copy-row">
                <code>${esc(address)}</code>
                <button type="button" class="copy-btn" data-action="copy" data-copy="${esc(address)}" aria-label="Copy wallet address">${ic('copy', 13)}</button>
              </div>
            </div>
            <div class="pi-field">
              <span class="pi-label">Amount</span>
              <div class="pi-copy-row">
                <code>${esc(amountText)}</code>
                <button type="button" class="copy-btn" data-action="copy" data-copy="${esc(amountText)}" aria-label="Copy amount">${ic('copy', 13)}</button>
              </div>
            </div>
          </div>
        </div>
        <div class="pi-foot">
          <span class="pi-note">${ic('clock', 13)} Send the exact amount to the address above. We're watching the wallet for your payment…</span>
        </div>
        <p class="pi-test">${ic('lock', 11)} ${
          API.online
            ? `Live payment — order ${API.cryptoOrder.code ? esc(API.cryptoOrder.code) : 'is being prepared'} — it is marked paid once the store confirms your payment.`
            : 'Test mode — nothing is sent on-chain; the incoming payment is detected automatically.'
        }</p>
        ${API.online && API.cryptoOrder.error ? `<p class="form-error" style="margin-top:10px">${esc(API.cryptoOrder.error)}</p>` : ''}`
        : `<div class="pi-confirm ${status}">
          <div class="pi-orbit">
            <span class="pi-orbit-ico">${status === 'confirmed' ? ic('check', 30) : ic('hourglass', 26)}</span>
          </div>
          <b class="pi-confirm-title">${status === 'confirmed' ? 'Payment confirmed' : 'Payment received'}</b>
          <span class="pi-confirm-sub">${
            status === 'confirmed'
              ? 'Redirecting you to your delivery…'
              : `Waiting for network confirmations — ${got}/${need}`
          }</span>
          ${status === 'confirming' ? `<span class="pi-progress">${segments}</span>` : ''}
        </div>`;
    return `
      <div class="pay-instructions ${status} coin-${coin.id}">
        <div class="pi-head">
          <span class="pi-title-wrap">
            <span class="pi-coin">${coinIconHTML(coin)}</span>
            <span class="pi-title">Payment instructions</span>
          </span>
          <span class="pi-status ${status}"><i class="pi-dot"></i>${esc(statusLabel)}</span>
        </div>
        ${body}
      </div>`;
  }

  function cardSectionHTML() {
    if (API.online) {
      if (!cardsReady()) {
        return `
      <div class="card-section">
        <div class="card-title-row">
          <h3>Card details</h3>
          <span>${ic('lock', 12)} Encrypted · powered by Stripe</span>
        </div>
        <div class="test-hint">${ic('lock', 13)}<span>Card payments are not configured yet. Enable Stripe and add your keys in the dashboard: Settings → Payment gateways.</span></div>
      </div>`;
      }
      const sig = checkoutSignature('cards');
      const failed = API.stripeFailedSig === sig;
      const ready = API.elements && API.orderCode;
      const nameValue = state.card.name || fullName();
      return `
      <div class="card-section">
        <div class="wallet-row" id="stripe-wallet-row">
          <div id="stripe-wallet-mount" class="stripe-wallet-mount"></div>
          <div id="stripe-wallet-fallback" class="wallet-row-inner">
            <button type="button" class="wallet-btn apple" data-action="wallet-info" data-wallet="Apple Pay"><img src="assets/pay/applepay.svg" alt="Apple Pay" /></button>
            <button type="button" class="wallet-btn google" data-action="wallet-info" data-wallet="Google Pay"><img src="assets/pay/googlepay.svg" alt="Google Pay" /></button>
          </div>
        </div>
        <div class="divider"><span>or pay with card</span></div>
        <div class="card-title-row">
          <h3>Card details</h3>
          <span>${ic('lock', 12)} Encrypted · powered by Stripe</span>
        </div>
        ${
          ready
            ? `<div class="field-group stripe-fields">
          <div class="field full">
            <div class="ff stripe-field stripe-field-number" id="stripe-field-number">
              <div id="stripe-card-number" class="stripe-el"></div>
              <span class="ff-label">Card number</span>
            </div>
          </div>
          <div class="field">
            <div class="ff stripe-field" id="stripe-field-expiry">
              <div id="stripe-card-expiry" class="stripe-el"></div>
              <span class="ff-label">Expiry date</span>
            </div>
          </div>
          <div class="field">
            <div class="ff stripe-field" id="stripe-field-cvc">
              <div id="stripe-card-cvc" class="stripe-el"></div>
              <span class="ff-label">CVC</span>
            </div>
          </div>
          <div class="field full">
            <label class="ff stripe-name-field">
              <input id="card-name" type="text" autocomplete="cc-name" placeholder="Jan Novak" maxlength="80" value="${esc(nameValue)}" data-card="name" />
              <span class="ff-label">Name on card</span>
            </label>
          </div>
        </div>`
            : `<div class="stripe-mount"><div class="stripe-loading"><span class="spinner"></span> Preparing secure payment…</div></div>`
        }
        <div id="stripe-card-msg" class="form-error" ${failed && API.stripeErrorMsg ? '' : 'style="display:none"'}>${
          failed && API.stripeErrorMsg ? esc(API.stripeErrorMsg) : ''
        }</div>
        ${failed ? '<button type="button" class="btn btn-ghost btn-block" data-action="stripe-retry">Try again</button>' : ''}
        <div class="test-hint">${ic('lock', 13)}<span>Processed securely by Stripe. Test card <code>4242 4242 4242 4242</code>, any future expiry and CVC.</span></div>
      </div>`;
    }
    const c = state.card;
    return `
      <div class="card-section">
        <div class="wallet-row">
          <button type="button" class="wallet-btn apple" data-action="wallet-pay" data-wallet="Apple Pay"><img src="assets/pay/applepay.svg" alt="Apple Pay" /></button>
          <button type="button" class="wallet-btn google" data-action="wallet-pay" data-wallet="Google Pay"><img src="assets/pay/googlepay.svg" alt="Google Pay" /></button>
        </div>
        <div class="divider"><span>or pay with card</span></div>
        <div class="card-title-row">
          <h3>Card details</h3>
          <span>${ic('lock', 12)} Encrypted · powered by Stripe (mock)</span>
        </div>
        <div class="field-group">
          <div class="field full">
            <div class="card-input-wrap ff">
              <span class="in-ic">${ic('card', 15)}</span>
              <input id="card-number" type="text" inputmode="numeric" autocomplete="cc-number" placeholder="4242 4242 4242 4242" maxlength="19" value="${esc(c.number)}" data-card="number" />
              <span class="ff-label">Card number</span>
            </div>
          </div>
          <div class="field">
            <label class="ff">
              <input id="card-expiry" type="text" inputmode="numeric" autocomplete="cc-exp" placeholder="MM / YY" maxlength="5" value="${esc(c.expiry)}" data-card="expiry" />
              <span class="ff-label">Expiry date</span>
            </label>
          </div>
          <div class="field">
            <label class="ff">
              <input id="card-cvc" type="text" inputmode="numeric" autocomplete="cc-csc" placeholder="123" maxlength="4" value="${esc(c.cvc)}" data-card="cvc" />
              <span class="ff-label">CVC</span>
            </label>
          </div>
          <div class="field full">
            <label class="ff">
              <input id="card-name" type="text" autocomplete="cc-name" placeholder="Jan Novak" maxlength="80" value="${esc(c.name)}" data-card="name" />
              <span class="ff-label">Name on card</span>
            </label>
          </div>
        </div>
        <div class="test-hint">${ic('bolt', 13)}<span><b>Test mode</b> - use card <code>4242 4242 4242 4242</code>, any future expiry like <code>12/34</code> and any CVC like <code>123</code>. No real payment is processed.</span></div>
      </div>`;
  }

  let lastCheckoutStep = 0;

  function checkoutHTML() {
    if (state.resumeLoading) {
      return `
        <main class="checkout-page">
          <div class="checkout-topbar">
            <a class="back-link" href="#/" data-action="back-shop">${ic('arrowLeft', 14)} Back to shopping</a>
          </div>
          <div class="empty-page">
            <span class="spinner" style="margin:0 auto 14px"></span>
            <h1>Restoring your order…</h1>
            <p>Loading pending order <code>${esc(state.checkoutOrderCode || '')}</code>.</p>
          </div>
        </main>`;
    }
    if (state.orderExpired) {
      return `
        <main class="checkout-page">
          <div class="checkout-topbar">
            <a class="back-link" href="#/" data-action="back-shop">${ic('arrowLeft', 14)} Back to shopping</a>
          </div>
          <div class="empty-page">
            <h1>${state.orderRestoreError ? 'Order could not be restored' : 'Payment window expired'}</h1>
            <p>${esc(state.orderRestoreError || 'The 15-minute payment window for this order has ended and the order was automatically removed. Start a new order to continue.')}</p>
            <button type="button" class="btn btn-blue" data-action="restart-order">${ic('arrowRight', 15)} Start a new order</button>
          </div>
        </main>`;
    }
    const previewStep = state.checkoutStep === 2 ? 2 : 1;
    const totals = computeTotals(previewStep === 2 ? state.method : 'display');
    if (totals.items.length === 0) {
      return `
        <main class="checkout-page">
          <div class="checkout-topbar">
            <a class="back-link" href="#/" data-action="back-shop">${ic('arrowLeft', 14)} Back to shopping</a>
          </div>
          <div class="empty-page">
            <span class="empty-icon" style="width:58px;height:58px;border-radius:18px;background:rgba(111,167,255,.12);border:1px solid rgba(111,167,255,.25);display:grid;place-items:center;margin:0 auto 12px;color:#8fb9ff">${ic('cart', 26)}</span>
            <h1>Your cart is empty</h1>
            <p>Add a product to your cart and come back to checkout.</p>
            <a class="btn btn-blue" href="#/">${ic('arrowLeft', 15)} Back to store</a>
          </div>
        </main>`;
    }

    const step = previewStep;
    const prevStep = lastCheckoutStep;
    const stepAnimate = prevStep !== 0 && prevStep !== step;
    const stepDir = stepAnimate ? (step > prevStep ? ' forward' : ' back') : '';
    lastCheckoutStep = step;
    const first = totals.items[0];
    const cryptoTotal = computeTotals('crypto').total;
    const cryptoTotalNoPromo = (() => {
      const saved = state.promo;
      state.promo = '';
      const t = computeTotals('crypto').total;
      state.promo = saved;
      return t;
    })();
    const savedByCrypto = Math.max(0, totals.sub - cryptoTotalNoPromo);
    const oldBig = totals.total < totals.sub && (state.method === 'crypto' || totals.promoDiscount > 0) ? totals.sub : 0;
    const confirmItems = confirmationList(totals.items);
    const allConfirmed = confirmItems.every((c) => !!state.confirms[c.id]);
    const summaryRows = [];
    summaryRows.push(`<div class="row"><span>Subtotal</span><b>${money(totals.sub)}</b></div>`);
    if (totals.cryptoDiscount > 0) {
      summaryRows.push(`<div class="row discount"><span>Crypto discount (85% off)</span><b>−${money(totals.cryptoDiscount)}</b></div>`);
    }
    if (totals.fee > 0) {
      summaryRows.push(`<div class="row fee"><span>Processing fee</span><b>+${money(totals.fee)}</b></div>`);
    }
    if (totals.promoDiscount > 0) {
      summaryRows.push(`<div class="row discount"><span>Promo ${esc(state.promo)}</span><b>−${money(totals.promoDiscount)}</b></div>`);
    }

    const customer = state.customer;
    const invalidClass = (field) => (state.errorField === field ? ' invalid' : '');
    const discordOn = state.discord.connected;

    const discordInitials = (
      ((state.discord.first || 'D').trim()[0] || 'D') + ((state.discord.last || '').trim()[0] || '')
    ).toUpperCase();
    const discordRowHTML = discordOn
      ? `<div class="discord-panel connected">
          <span class="dc-watermark" aria-hidden="true">${DISCORD_SVG}</span>
          <span class="dc-avatar">${esc(discordInitials)}<i class="dc-online"></i></span>
          <span class="dc-info">
            <b>@${esc(state.discord.username || 'discord')}</b>
            <span class="dc-sub">${ic('check', 11)} Signed in with Discord</span>
          </span>
          <button type="button" class="dc-disconnect" data-action="discord-disconnect">Disconnect</button>
          <span class="dc-synced">${ic('lock', 11)} Email synced from Discord: <b>${esc(state.discord.email || '—')}</b></span>
        </div>`
      : `<div class="discord-panel">
          <span class="dc-watermark" aria-hidden="true">${DISCORD_SVG}</span>
          <div class="dc-head">
            <span class="dc-badge">${DISCORD_SVG}</span>
            <div class="dc-copy">
              <div class="dc-title">Sign in with Discord <span class="dc-req">Required</span></div>
              <p class="dc-text">We take your email address from your Discord account — you only fill in your first and last name.</p>
            </div>
          </div>
          <button type="button" class="dc-btn" data-action="discord-connect" ${state.discord.connecting ? 'disabled' : ''}>
            ${
              state.discord.connecting
                ? `<span class="spinner"></span><span>Signing in…</span>`
                : `${DISCORD_SVG}<span>Continue with Discord</span>${ic('arrowRight', 15)}`
            }
          </button>
          <div class="dc-perks">
            <span>${ic('check', 11)} Email auto-filled</span>
            <span>${ic('check', 11)} Required to continue</span>
            <span>${ic('check', 11)} Delivery updates</span>
          </div>
        </div>`;

    const detailsFormHTML = `
      <div class="secure-heading details-step-heading">
        <h2>Your details</h2>
        <p>${
          discordOn
            ? 'We take your email address from your Discord account — you only fill in your first and last name.'
            : 'Sign in with Discord to continue. We take your email address from your Discord account — you only fill in your first and last name.'
        }</p>
      </div>
      ${discordRowHTML}
      ${
        discordOn
          ? `<div class="details-grid step-form${state.autofill ? ' autofill' : ''}">
        <div class="field">
          <label class="ff">
            <input id="cust-first" class="${invalidClass('first').trim()}" type="text" data-customer="first" value="${esc(customer.first)}" maxlength="60" autocomplete="given-name" placeholder="Jan" />
            <span class="ff-label">First name</span>
          </label>
        </div>
        <div class="field">
          <label class="ff">
            <input id="cust-last" class="${invalidClass('last').trim()}" type="text" data-customer="last" value="${esc(customer.last)}" maxlength="60" autocomplete="family-name" placeholder="Novák" />
            <span class="ff-label">Last name</span>
          </label>
        </div>
        <div class="field full">
          <label class="ff ff-readonly">
            <input id="cust-email" type="email" value="${esc(state.discord.email)}" placeholder="From Discord" readonly aria-readonly="true" tabindex="-1" />
            <span class="ff-label">Email<span class="ff-opt"> from Discord</span></span>
            <span class="ff-side">${ic('lock', 13)}</span>
          </label>
        </div>
      </div>
      ${state.detailsError ? `<p class="form-error" style="margin-bottom:10px" id="details-error">${esc(state.detailsError)}</p>` : ''}
      <button type="button" class="btn btn-blue btn-block step-next-btn" data-action="goto-payment">Continue to payment ${ic('arrowRight', 16)}</button>
      <p class="secure-note">${ic('lock', 12)} Details are used only for delivery, receipts and notifications</p>`
          : ''
      }`;

    const selectedCoin = state.coin ? coinById(state.coin) : null;
    const payOptionCryptoHTML = (on) => {
      const coinCls = on && selectedCoin ? ` coin-${selectedCoin.id}` : '';
      const icons = selectedCoin
        ? `<span class="coin-stack single"><img class="cs-${selectedCoin.id}" src="${selectedCoin.icon}" alt="${esc(selectedCoin.sym)}" /></span>`
        : `<span class="coin-stack">
            <img class="cs-ltc" src="assets/pay/litecoin.svg" alt="LTC" />
            <img class="cs-sol" src="assets/pay/solana.svg" alt="SOL" />
          </span>`;
      return `
        <button type="button" class="pay-option crypto${on ? ' on' : ''}${coinCls}" data-action="select-method" data-method="crypto">
          ${icons}
          <span class="opt-main">
            <span class="opt-title">Cryptocurrency <span class="pill green">CHEAPEST</span></span>
            <span class="opt-sub">Pay ${money(cryptoTotal)}${savedByCrypto > 0 ? ` <span class="opt-save">· save ${money(savedByCrypto)}</span>` : ''}</span>
          </span>
          <span class="pill green">85% OFF</span>
          <span class="radio-dot"></span>
        </button>`;
    };

    const payOptionCardHTML = (on) => `
        <button type="button" class="pay-option card${on ? ' on' : ''}" data-action="select-method" data-method="card">
          ${logoChips()}
          <span class="opt-main">
            <span class="opt-title">Credit / Debit Card <span class="pill blue">Recommended</span></span>
            <span class="opt-sub">Visa, Mastercard, Apple Pay, Google Pay and more</span>
          </span>
          <span class="opt-fee">+${money(CARD_FEE)}</span>
          <span class="radio-dot"></span>
        </button>`;

    const changeLabel = state.method === 'crypto' && state.coin ? 'Change coin' : 'Change payment method';
    const payOptionsHTML = state.method
      ? `<div class="pay-options single">${state.method === 'crypto' ? payOptionCryptoHTML(true) : payOptionCardHTML(true)}</div>
         <button type="button" class="pay-change" data-action="change-method">${ic('swap', 13)}<span>${changeLabel}</span></button>`
      : `<div class="pay-options">${payOptionCryptoHTML(false)}${payOptionCardHTML(false)}</div>`;

    const orderTimerHTML =
      API.orderExpiresAt && (API.orderCode || API.cryptoOrder.code)
        ? `<div class="pay-timer-bar" id="pay-timer-bar">${ic('clock', 14)}<span>Complete payment within</span><b id="pay-timer">15:00</b></div>`
        : '';
    const paymentStepHTML = `
      <div class="secure-heading">
        <h2>Payment method</h2>
        <p>Choose how you'd like to pay</p>
      </div>

      ${payOptionsHTML}

      ${orderTimerHTML}

      ${state.method === 'crypto' && !state.coin ? coinGridHTML() : ''}
      ${
        state.method === 'card' && allConfirmed
          ? `${cardSectionHTML()}
      <button type="button" class="pay-main card-pay pay-inline" data-action="pay" ${state.processing || (API.online && !cardsReady()) ? 'disabled' : ''}>
        ${state.processing ? `<span class="spinner"></span> Processing payment…` : `${ic('lock', 16)} Pay ${money(totals.total)} with card`}
      </button>
      ${state.error ? `<p class="form-error" style="margin-top:10px" id="pay-error">${esc(state.error)}</p>` : ''}`
          : ''
      }
      ${!state.method ? `<p class="pay-pick-hint">Choose a payment method above to continue.</p>` : ''}

      ${
        allConfirmed
          ? ''
          : `<div class="confirm-checks">
        <div class="cc-title">Before you pay</div>
        ${confirmItems
          .map((c) => {
            const on = !!state.confirms[c.id];
            const bad = state.confirmMissing && !on;
            return `<label class="confirm-check${bad ? ' bad' : ''}">
              <input type="checkbox" data-confirm="${c.id}" ${on ? 'checked' : ''} />
              <span class="cc-box">${ic('check', 11)}</span>
              <span class="cc-text">${c.html}</span>
            </label>`;
          })
          .join('')}
      </div>`
      }

      ${state.method === 'crypto' && state.coin && allConfirmed ? paymentInstructionsHTML(totals) : ''}

      <p class="pay-legal">Payments are encrypted and processed securely. Digital goods are delivered instantly after confirmation.</p>`;

    const detailsSummaryHTML =
      step === 2
        ? `<section class="panel details-summary-panel">
            <div class="details-head">
              <h2>Your details</h2>
              <button type="button" class="edit-link" style="margin:0" data-action="goto-details">${ic('arrowLeft', 13)} Edit</button>
            </div>
            <div class="details-summary-rows">
              <div><span>Name</span><b>${esc(fullName() || '—')}</b></div>
              <div><span>Email</span><b>${esc(customer.email || '—')}</b></div>
              ${state.discord.connected && state.discord.username ? `<div><span>Discord</span><b>@${esc(state.discord.username)}</b></div>` : ''}
              ${state.country ? `<div><span>Country</span><b class="summary-country">${countryInlineHTML(state.country)}</b></div>` : ''}
            </div>
          </section>`
        : '';

    return `
      <main class="checkout-page">
        <div class="checkout-topbar">
          <a class="back-link" href="#/" data-action="back-shop">${ic('arrowLeft', 14)} Back to shopping</a>
          <a class="topbar-cart" href="#/cart" data-action="goto-cart">${ic('cart', 14)} Cart <span class="cart-count">${cartCount()}</span></a>
        </div>

        <section class="checkout-head">
          <div class="head-dots" aria-hidden="true"></div>
          <img class="ch-wm" src="assets/firefly-mark.webp" alt="" aria-hidden="true" />
          <div class="ch-inner">
            <div class="ch-cluster" aria-hidden="true">
              <span class="ch-cluster-glow"></span>
              <span class="ch-av left"><img src="assets/vouches/hatmza.webp" alt="" /></span>
              <span class="ch-av right"><img src="assets/vouches/visio.webp" alt="" /></span>
              <span class="ch-av main"><img src="assets/vouches/hedge.webp" alt="" /><i class="ch-ring"></i></span>
              <img class="ch-gem g1" src="assets/dp-gem.webp" alt="" />
              <img class="ch-gem g2" src="assets/dp-gem.webp" alt="" />
              <img class="ch-gem g3" src="assets/dp-gem.webp" alt="" />
            </div>
            <div class="ch-main order-hero-copy">
              <div class="ch-rating"><span class="checkout-stars" aria-label="5 out of 5 stars">★★★★★</span><span><b>5.0</b> · 26 vouches on Discord</span></div>
              <h1>Checkout</h1>
              <p class="order-hero-desc">Finish your order in two quick steps: enter your details, pick crypto or card, and every item is delivered automatically right after payment. Orders are covered by buyer protection with instant replacement if delivery fails, plus 24/7 support on Discord.</p>
              <button type="button" class="hero-readmore" data-action="toggle-desc">Read more</button>
              <div class="checkout-head-badges">
                <span class="pill">${ic('clock', 14)} Instant delivery</span>
                <span class="pill">${ic('tag', 14)} 10+ payment methods</span>
                <span class="pill">${ic('shield', 14)} Buyer protected</span>
              </div>
            </div>
          </div>
        </section>

        <div class="checkout-grid">
          <div class="left-col">
            ${detailsSummaryHTML}

            <section class="panel order-panel">
              <button type="button" class="edit-link" data-action="goto-cart">${ic('arrowLeft', 13)} Edit cart</button>
              <div class="pay-store"><span>Pay Boostsplug Store</span><a href="#/" data-action="info-warranty">Warranty &amp; refunds</a></div>
              <div class="order-lines">
                ${totals.items
                  .map(
                    (item) => `
                  <div class="order-line">
                    <div class="order-line-thumb"><img src="${item.img}" alt="" /></div>
                    <div><b>${esc(item.name)}</b><small>${item.qty} × ${money(item.price)} · ${esc(item.cat)}</small></div>
                    <span class="order-line-amt">${money(item.price * item.qty)}</span>
                  </div>`,
                  )
                  .join('')}
              </div>
              <div class="summary-rows">${summaryRows.join('')}</div>
              <div class="coupon-box">
                <input id="promo-input" type="text" placeholder="Promo code (try BOOSTSPLUG10)" maxlength="24" value="${esc(state.promoInput)}" autocomplete="off" />
                <button type="button" class="btn btn-ghost" data-action="apply-promo">Apply</button>
              </div>
              ${state.promoError ? `<p class="form-error" style="margin-bottom:10px">${esc(state.promoError)}</p>` : ''}
              <div class="total-due">
                <span>Total due${oldBig ? ` <s>${money(oldBig)}</s>` : ''}</span>
                <b>${money(totals.total)}</b>
              </div>
              ${
                step === 2 && !allConfirmed
                  ? `<div class="pay-locked" id="pay-locked" aria-disabled="true">${ic('lock', 15)}<span>Accept all confirmations to unlock payment</span></div>`
                  : ''
              }
              <p class="secure-note">${ic('lock', 12)} All transactions are secure and encrypted</p>
            </section>

            <section class="support-card">
              <h3>Customer Support</h3>
              <p>Questions about delivery, quantity, or payment methods? Our team is available 24/7.</p>
              <div class="support-actions">
                <button type="button" class="btn btn-discord" data-action="discord">${DISCORD_SVG} Discord</button>
                <button type="button" class="btn btn-ghost" data-action="chat">${ic('chat', 14)} Live chat</button>
              </div>
              <div class="support-hints"><span>Join our support server</span><span>Usually replies in minutes</span></div>
            </section>
          </div>

          <div class="right-col">
            <section class="secure-card">
              <div class="secure-top">
                <span class="lock">${ic('lock', 13)} Secure checkout</span>
                <span class="buyer">${ic('shield', 14)} Buyer protected</span>
              </div>
              <div class="steps-row">
                <button type="button" class="step-pill ${step === 2 ? 'done' : 'on'}" data-action="step-details" ${step === 1 ? 'aria-current="step"' : ''}>${step === 2 ? ic('check', 12) : ic('user', 12)}<span>1. DETAILS</span></button>
                <span class="step-sep" aria-hidden="true">-</span>
                <button type="button" class="step-pill ${step === 2 ? 'on' : ''}" data-action="step-payment" ${step === 2 ? 'aria-current="step"' : ''}>${ic('card', 12)}<span>2. PAYMENT</span></button>
                <span class="step-sep" aria-hidden="true">-</span>
                <span class="step-pill step-static">${ic('box', 12)}<span>3. DELIVERY</span></span>
              </div>
              <div class="step-body${stepAnimate ? ` step-anim${stepDir}` : ''}">${step === 1 ? detailsFormHTML : paymentStepHTML}</div>
            </section>
          </div>
        </div>
      </main>`;
  }

  /* -------------------------------- delivery ------------------------------ */

  function formatDateTime(ts) {
    const d = new Date(ts);
    try {
      return d.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch {
      return d.toISOString().slice(0, 16).replace('T', ' ');
    }
  }

  function paymentLabel(order) {
    if (order.methodLabel) return order.methodLabel;
    if (order.method === 'crypto') {
      const coin = coinById(order.coin);
      return `Crypto — ${coin.name} (${coin.net})`;
    }
    if (order.method === 'card') return 'Credit / Debit Card';
    return order.method === 'apple' ? 'Apple Pay' : order.method === 'google' ? 'Google Pay' : order.method;
  }

  function deliveryHTML(code) {
    const order = state.orders[code];
    if (!order) {
      if (API.online && !API.orderErrors[code]) {
        return `
        ${headerHTML('delivery')}
        <main class="delivery-page">
          <div class="empty-page">
            <h1>Loading order…</h1>
            <p>Fetching order <code>${esc(code || '-')}</code> from the store…</p>
          </div>
        </main>`;
      }
      const apiError = API.orderErrors[code]
        ? `<p class="form-error" style="max-width:420px;margin:0 auto 14px">${esc(API.orderErrors[code])}</p>`
        : '';
      return `
        ${headerHTML('delivery')}
        <main class="delivery-page">
          <div class="empty-page">
            <h1>Order not found</h1>
            ${apiError}
            <p>We couldn't find order <code>${esc(code || '-')}</code> in this store. Check the order code or create a new order.</p>
            <a class="btn btn-purple" href="#/">${ic('arrowLeft', 15)} Back to store</a>
          </div>
        </main>`;
    }

    const copyAll = order.items
      .map((item) => `${item.name} (×${item.qty}):\n${item.delivered}`)
      .join('\n\n');

    return `
      ${headerHTML('delivery')}
      <main class="delivery-page">
        <section class="delivery-success">
          <img class="delivery-mascot" src="assets/mascots/mascot-about.webp" alt="" aria-hidden="true" />
          <div class="steps-row delivery-steps" aria-label="Checkout steps">
            <span class="step-pill done">${ic('check', 12)}<span>1. DETAILS</span></span>
            <span class="step-sep" aria-hidden="true">-</span>
            <span class="step-pill done">${ic('check', 12)}<span>2. PAYMENT</span></span>
            <span class="step-sep" aria-hidden="true">-</span>
            <span class="step-pill on" aria-current="step">${ic('box', 12)}<span>3. DELIVERY</span></span>
          </div>
          <div class="success-ring">${ic('check', 34)}</div>
          <h1>Payment confirmed — order delivered</h1>
          <p>Thanks for your order! Your digital items were delivered automatically. Keep this page or copy the contents below.</p>
          <div class="code-pill">
            ${esc(order.code)}
            <button type="button" class="copy-btn" data-action="copy" data-copy="${esc(order.code)}" aria-label="Copy order code">${ic('copy', 13)}</button>
          </div>

          <div class="delivery-grid">
            ${order.items
              .map(
                (item) => `
              <div class="delivered-card">
                <div class="delivered-card-head">
                  <div class="thumb"><img src="${item.img}" alt="" /></div>
                  <div><b>${esc(item.name)}</b><small>${item.qty} × ${money(item.price)} · ${esc(item.cat)}</small></div>
                  <span class="pill green">${ic('check', 11)} Delivered</span>
                </div>
                <div class="delivered-box">${esc(item.delivered || (order._server ? 'Delivery is pending - the store will deliver automatically once stock is available.' : ''))}<button type="button" class="copy-btn" data-action="copy" data-copy="${esc(item.delivered)}" aria-label="Copy delivered content">${ic('copy', 14)}</button></div>
              </div>`,
              )
              .join('')}
          </div>

          <div class="delivery-summary">
            <div class="row"><span>Order code</span><b>${esc(order.code)}</b></div>
            <div class="row"><span>Date</span><b>${esc(formatDateTime(order.createdAt))}</b></div>
            <div class="row"><span>Payment method</span><b>${esc(paymentLabel(order))}</b></div>
            ${order.country ? `<div class="row"><span>Country</span><b>${countryInlineHTML(order.country)}</b></div>` : ''}
            ${order.customer ? `<div class="row"><span>Customer</span><b>${esc(order.customer.name)} · ${esc(order.customer.email)}</b></div>` : ''}
            <div class="row"><span>Subtotal</span><b>${money(order.sub)}</b></div>
            ${order.cryptoDiscount ? `<div class="row"><span>Crypto discount</span><b style="color:var(--green)">−${money(order.cryptoDiscount)}</b></div>` : ''}
            ${order.fee ? `<div class="row fee"><span>Processing fee</span><b style="color:var(--green)">+${money(order.fee)}</b></div>` : ''}
            ${order.promoDiscount ? `<div class="row"><span>Promo ${esc(order.promo)}</span><b style="color:var(--green)">−${money(order.promoDiscount)}</b></div>` : ''}
            <div class="row total"><span>Total paid</span><b>${money(order.total)}</b></div>
          </div>

          <div class="delivery-actions">
            <button type="button" class="btn btn-green" data-action="copy" data-copy="${esc(copyAll)}">${ic('copy', 15)} Copy everything</button>
            <a class="btn btn-ghost" href="#/">${ic('cart', 15)} Back to store</a>
            <button type="button" class="btn btn-ghost" data-action="discord">${ic('chat', 15)} Support</button>
          </div>
          <div class="delivery-notice">${ic('lock', 12)} ${order._server ? 'Order securely processed by the store' : 'Static preview · test order saved in this browser only'}</div>
        </section>
      </main>`;
  }

  /* --------------------------------- render ------------------------------- */

  function syncHeroReadMore() {
    const desc = document.querySelector('.order-hero-desc');
    const btn = document.querySelector('.hero-readmore');
    if (!desc || !btn) return;
    const copy = btn.closest('.order-hero-copy');
    if (copy && copy.classList.contains('expanded')) {
      btn.style.display = '';
      return;
    }
    btn.style.display = desc.scrollHeight > desc.clientHeight + 1 ? '' : 'none';
  }

  /* ------------------------- checkout header dot field -------------------- */

  let headDotsResizeTimer = 0;

  function initHeadDots() {
    const head = document.querySelector('.checkout-head');
    const layer = head && head.querySelector('.head-dots');
    if (!head || !layer) return;

    const W = head.clientWidth;
    const H = head.clientHeight;
    layer.innerHTML = '';
    const dots = [];
    const addDot = (x, y, size, alpha, star) => {
      const el = document.createElement('span');
      el.style.left = x.toFixed(1) + 'px';
      el.style.top = y.toFixed(1) + 'px';
      el.style.width = size + 'px';
      el.style.height = size + 'px';
      const base = 'rgba(255, 255, 255, ' + alpha + ')';
      const baseShadow = star ? '0 0 6px rgba(255, 255, 255, 0.16)' : 'none';
      el.style.backgroundColor = base;
      el.style.boxShadow = baseShadow;
      if (star) el.classList.add('star');
      layer.appendChild(el);
      dots.push({ el, x, y, base, baseShadow, lifted: false });
    };

    const gap = 16;
    const cols = Math.max(1, Math.floor(W / gap));
    const rows = Math.max(1, Math.floor(H / gap));
    const ox = (W - (cols - 1) * gap) / 2;
    const oy = (H - (rows - 1) * gap) / 2;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) addDot(ox + c * gap, oy + r * gap, 1.8, 0.13, false);
    }

    const radius = 58;
    let px = -999;
    let py = -999;
    let raf = 0;

    const apply = () => {
      raf = 0;
      for (const d of dots) {
        const dx = d.x - px;
        const dy = d.y - py;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const t = dist < radius ? 1 - dist / radius : 0;
        const e = t * t * (3 - 2 * t);
        if (e < 0.01) {
          if (d.lifted) {
            d.el.style.transform = 'translate(-50%, -50%)';
            d.el.style.backgroundColor = d.base;
            d.el.style.boxShadow = d.baseShadow;
            d.lifted = false;
          }
          continue;
        }
        d.lifted = true;
        const lift = (e * 9).toFixed(2);
        const scale = (1 + e * 1.35).toFixed(2);
        d.el.style.transform =
          'translate(-50%, -50%) translateY(-' + lift + 'px) scale(' + scale + ')';
        d.el.style.backgroundColor = '#a9ccff';
        d.el.style.boxShadow =
          '0 0 ' + (4 + e * 9).toFixed(1) + 'px rgba(111, 167, 255, ' + (0.25 + e * 0.65).toFixed(2) + ')';
      }
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(apply);
    };

    head.addEventListener('mousemove', (event) => {
      const rect = head.getBoundingClientRect();
      px = event.clientX - rect.left;
      py = event.clientY - rect.top;
      schedule();
    });
    head.addEventListener('mouseleave', () => {
      px = -999;
      py = -999;
      schedule();
    });
  }

  function render() {
    if (!appEl) return;
    if (state.view !== 'checkout') lastCheckoutStep = 0;
    let html = '';
    if (state.view === 'checkout') html = checkoutHTML();
    else if (state.view === 'delivery') html = deliveryHTML(state.deliveryCode);
    else if (state.view === 'cart') html = cartPageHTML();
    else html = shopHTML();
    appEl.innerHTML = html;
    document.title =
      state.view === 'cart'
        ? 'Your cart · Boostsplug Store'
        : state.view === 'checkout'
          ? 'Checkout · Boostsplug Store'
          : state.view === 'delivery'
            ? 'Order delivered · Boostsplug Store'
            : 'Boostsplug Store — Boosts, Tools & Digital Goods';
    renderCart();
    syncHeroReadMore();
    initHeadDots();
    if (API.orderExpiresAt && document.getElementById('pay-timer')) updateOrderTimer();
    if (state.view === 'checkout' && state.checkoutStep === 2) {
      if (state.method === 'card') window.setTimeout(syncStripeCheckout, 0);
      if (state.method === 'crypto' && state.coin) window.setTimeout(ensureCryptoOrder, 0);
    }
    if (state.view === 'delivery' && API.online && state.deliveryCode && !state.orders[state.deliveryCode]) {
      window.setTimeout(() => {
        void ensureServerOrder(state.deliveryCode);
      }, 0);
    }
  }

  /* -------------------------------- actions ------------------------------- */

  function addToCart(id, qty = 1, openDrawer = false) {
    const product = productById(id);
    if (!product) return;
    const existing = state.cart.find((row) => row.id === id);
    if (existing) existing.qty = Math.min(50, existing.qty + qty);
    else state.cart.push({ id, qty });
    saveCart();
    if (openDrawer) state.cartOpen = true;
    render();
    if (openDrawer) toast(`${product.name} added to cart`);
  }

  function changeQty(id, delta) {
    const row = state.cart.find((entry) => entry.id === id);
    if (!row) return;
    row.qty += delta;
    if (row.qty <= 0) state.cart = state.cart.filter((entry) => entry.id !== id);
    saveCart();
    render();
  }

  function removeItem(id) {
    state.cart = state.cart.filter((entry) => entry.id !== id);
    saveCart();
    render();
  }

  function applyPromo() {
    const input = document.getElementById('promo-input');
    const value = (input ? input.value : state.promoInput).trim().toUpperCase();
    state.promoInput = value;
    if (!value) {
      if (state.promo) cancelPendingOrder();
      state.promo = '';
      state.promoError = '';
      savePromo();
      render();
      return;
    }
    if (value in PROMO_CODES) {
      if (state.promo !== value) cancelPendingOrder();
      state.promo = value;
      state.promoError = '';
      savePromo();
      render();
      toast(`Promo ${value} applied — ${Math.round(PROMO_CODES[value] * 100)}% off`);
    } else {
      state.promoError = 'Invalid promo code. Try BOOSTSPLUG10.';
      render();
    }
  }

  function validateDetails() {
    const c = state.customer;
    if (!state.discord.connected) return { field: 'discord', message: 'Sign in with Discord to continue.' };
    if (!c.first.trim()) return { field: 'first', message: 'Enter your first name.' };
    if (!c.last.trim()) return { field: 'last', message: 'Enter your last name.' };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((state.discord.email || c.email).trim())) {
      return { field: 'email', message: 'Your Discord account needs a verified email address.' };
    }
    return null;
  }

  function formatCardNumber(value) {
    const digits = value.replace(/\D/g, '').slice(0, 16);
    return digits.replace(/(.{4})/g, '$1 ').trim();
  }

  function formatExpiry(value) {
    const digits = value.replace(/\D/g, '').slice(0, 4);
    if (digits.length <= 2) return digits;
    return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  }

  function validateCard() {
    const digits = state.card.number.replace(/\D/g, '');
    if (digits.length < 15) return { field: 'number', message: 'Enter a valid card number (test card 4242 4242 4242 4242).' };
    const expiry = state.card.expiry;
    const m = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec(expiry);
    if (!m) return { field: 'expiry', message: 'Enter expiry date as MM/YY (e.g. 12/34).' };
    const month = Number(m[1]);
    const year = 2000 + Number(m[2]);
    const now = new Date();
    const expired = year < now.getFullYear() || (year === now.getFullYear() && month < now.getMonth() + 1);
    if (expired) return { field: 'expiry', message: 'That card is expired — use a future date like 12/34.' };
    if (!/^\d{3,4}$/.test(state.card.cvc)) return { field: 'cvc', message: 'Enter the 3-digit CVC (e.g. 123).' };
    if (state.card.name.trim().length < 2) return { field: 'name', message: 'Enter the name on the card.' };
    return null;
  }

  function markInvalid(field) {
    document.querySelectorAll('[data-card]').forEach((el) => el.classList.toggle('invalid', el.dataset.card === field));
    const first = document.querySelector(`[data-card="${field}"]`);
    if (first) first.focus();
  }

  let cryptoConfirmTimer = 0;
  let cryptoWaitTimer = 0;
  let cryptoRedirectTimer = 0;

  function stopCryptoConfirming() {
    if (cryptoConfirmTimer) {
      window.clearInterval(cryptoConfirmTimer);
      cryptoConfirmTimer = 0;
    }
    if (cryptoWaitTimer) {
      window.clearTimeout(cryptoWaitTimer);
      cryptoWaitTimer = 0;
    }
    if (cryptoRedirectTimer) {
      window.clearTimeout(cryptoRedirectTimer);
      cryptoRedirectTimer = 0;
    }
  }

  function resetCryptoFlow() {
    stopCryptoConfirming();
    stopCryptoPolling();
    API.cryptoOrder = { code: '', sig: '', creating: false, error: '' };
    state.cryptoStatus = 'waiting';
    state.confirmGot = 0;
  }

  function startCryptoWait() {
    if (API.online) {
      void ensureCryptoOrder();
      return;
    }
    if (state.cryptoStatus !== 'waiting' || cryptoWaitTimer) return;
    cryptoWaitTimer = window.setTimeout(() => {
      cryptoWaitTimer = 0;
      if (state.view !== 'checkout' || state.checkoutStep !== 2 || state.method !== 'crypto' || !state.coin) return;
      if (!confirmationList(cartItems()).every((c) => !!state.confirms[c.id])) return;
      startCryptoConfirming();
    }, 2600);
  }

  function updateCryptoProgress() {
    const sub = document.querySelector('.pi-confirm-sub');
    if (sub) sub.textContent = `Waiting for network confirmations — ${state.confirmGot}/${state.confirmNeed}`;
    document.querySelectorAll('.pi-progress i').forEach((el, i) => {
      el.classList.toggle('on', i < state.confirmGot);
    });
  }

  function startCryptoConfirming() {
    stopCryptoConfirming();
    state.cryptoStatus = 'confirming';
    state.confirmGot = 0;
    state.confirmNeed = 6;
    state.processing = true;
    state.error = '';
    render();
    cryptoConfirmTimer = window.setInterval(() => {
      if (state.view !== 'checkout' || state.checkoutStep !== 2 || state.method !== 'crypto' || !state.coin) {
        resetCryptoFlow();
        state.processing = false;
        return;
      }
      state.confirmGot += 1;
      if (state.confirmGot >= state.confirmNeed) {
        stopCryptoConfirming();
        state.cryptoStatus = 'confirmed';
        render();
        cryptoRedirectTimer = window.setTimeout(() => {
          cryptoRedirectTimer = 0;
          if (state.view === 'checkout' && state.checkoutStep === 2 && state.method === 'crypto' && state.cryptoStatus === 'confirmed') {
            completeOrder('crypto');
          }
        }, 4000);
      } else {
        updateCryptoProgress();
      }
    }, 650);
  }

  function startPayment(method = state.method) {
    if (state.processing) return;
    if (!method) return;
    if (method === 'crypto' && !state.coin) {
      state.error = 'Select a cryptocurrency to continue.';
      render();
      return;
    }
    if (method === 'card' && API.online) {
      void startStripePayment();
      return;
    }
    const totals = computeTotals(method);
    if (totals.items.length === 0) {
      toast('Your cart is empty.', 'err');
      return;
    }
    if (method === 'card') {
      const problem = validateCard();
      if (problem) {
        state.error = problem.message;
        state.processing = false;
        render();
        window.setTimeout(() => markInvalid(problem.field), 0);
        return;
      }
    }
    if (!confirmsOk()) return;
    state.error = '';
    if (method === 'crypto') {
      startCryptoConfirming();
      return;
    }
    state.processing = true;
    render();
    window.setTimeout(() => completeOrder(method), 1600);
  }

  function startWallet(wallet) {
    if (API.online) return;
    if (state.processing) return;
    if (cartItems().length === 0) return;
    if (!confirmsOk()) return;
    state.error = '';
    state.processing = true;
    render();
    window.setTimeout(() => completeOrder(wallet === 'Apple Pay' ? 'apple' : 'google'), 1400);
  }

  function completeOrder(method) {
    const totals = computeTotals(method === 'crypto' || method === 'card' ? method : state.method);
    if (totals.items.length === 0) {
      state.processing = false;
      render();
      return;
    }
    let effectiveTotals = totals;
    if (method === 'apple' || method === 'google') {
      effectiveTotals = { ...computeTotals('card'), fee: 0, total: computeTotals('card').sub - computeTotals('card').promoDiscount };
      if (effectiveTotals.total < 0) effectiveTotals.total = 0;
    }
    const code = randomPublicCode();
    const coin = method === 'crypto' ? coinById(state.coin) : null;
    const order = {
      code,
      createdAt: Date.now(),
      method,
      coin: coin ? coin.id : null,
      promo: state.promo,
      country: state.country,
      customer: { ...state.customer, name: fullName() },
      items: totals.items.map((item) => ({
        id: item.id,
        name: item.name,
        cat: item.cat,
        img: item.img,
        qty: item.qty,
        price: item.price,
        delivered: generateDelivery(item, item.qty),
      })),
      sub: effectiveTotals.sub,
      promoDiscount: effectiveTotals.promoDiscount,
      cryptoDiscount: effectiveTotals.cryptoDiscount,
      fee: method === 'apple' || method === 'google' ? 0 : effectiveTotals.fee,
      total: effectiveTotals.total,
    };
    state.orders[code] = order;
    const keys = Object.keys(state.orders);
    if (keys.length > 25) {
      for (const old of keys.slice(0, keys.length - 25)) delete state.orders[old];
    }
    saveOrders();
    state.cart = [];
    state.promo = '';
    state.promoInput = '';
    state.promoError = '';
    state.error = '';
    state.confirms = { user: false, kick: false, move: false, apply: false, terms: false };
    state.confirmMissing = false;
    state.card = { number: '', expiry: '', cvc: '', name: '' };
    state.method = '';
    state.coin = '';
    resetCryptoFlow();
    state.processing = false;
    state.cartOpen = false;
    saveCart();
    savePromo();
    go(`#/delivery/${encodeURIComponent(code)}`);
  }

  /* ------------------------------- delegation ----------------------------- */

  document.addEventListener('click', (event) => {
    const target = event.target.closest('[data-action]');
    if (!target) return;
    const action = target.dataset.action;

    if (action === 'add-cart') {
      addToCart(target.dataset.id, 1, true);
    } else if (action === 'buy-now') {
      addToCart(target.dataset.id, 1, false);
      state.method = '';
      state.cartOpen = false;
      go('#/checkout');
    } else if (action === 'open-cart') {
      state.cartOpen = true;
      renderCart();
    } else if (action === 'goto-cart') {
      event.preventDefault();
      state.cartOpen = false;
      go('#/cart');
    } else if (action === 'goto-checkout') {
      state.checkoutStep = 1;
      state.detailsError = '';
      state.errorField = '';
      state.error = '';
      state.method = '';
      state.coin = '';
      state.autofill = false;
      resetCryptoFlow();
      state.processing = false;
      state.confirms = { user: false, kick: false, move: false, apply: false, terms: false };
      state.confirmMissing = false;
      if (state.discord.connected) {
        state.customer.first = state.discord.first || state.customer.first;
        state.customer.last = state.discord.last || state.customer.last;
        state.customer.email = state.discord.email || state.customer.email;
        state.customer.discord = state.discord.id || state.customer.discord;
        saveCustomer();
      }
      state.cartOpen = false;
      go('#/checkout');
    } else if (action === 'goto-payment') {
      const problem = validateDetails();
      if (problem) {
        if (problem.field === 'discord') toast(problem.message, 'err');
        state.detailsError = problem.message;
        state.errorField = problem.field;
        render();
        window.setTimeout(() => {
          const el =
            document.querySelector(`[data-customer="${problem.field}"]`) ||
            (problem.field === 'discord' ? document.querySelector('[data-action="discord-connect"]') : null);
          if (el) el.focus();
        }, 0);
        return;
      }
      state.detailsError = '';
      state.errorField = '';
      state.autofill = false;
      state.checkoutStep = 2;
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (action === 'goto-details') {
      cancelPendingOrder();
      state.checkoutStep = 1;
      state.error = '';
      state.detailsError = '';
      state.errorField = '';
      state.autofill = false;
      resetCryptoFlow();
      state.processing = false;
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (action === 'step-details') {
      if (state.checkoutStep === 2) {
        cancelPendingOrder();
        state.checkoutStep = 1;
        state.error = '';
        state.detailsError = '';
        state.errorField = '';
        state.autofill = false;
        resetCryptoFlow();
        state.processing = false;
        render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } else if (action === 'step-payment') {
      if (state.checkoutStep !== 1) return;
      const problem = validateDetails();
      if (problem) {
        if (problem.field === 'discord') {
          toast(problem.message, 'err');
          const btn = document.querySelector('[data-action="discord-connect"]');
          if (btn) btn.focus();
          return;
        }
        state.detailsError = problem.message;
        state.errorField = problem.field;
        render();
        window.setTimeout(() => {
          const el = document.querySelector(`[data-customer="${problem.field}"]`);
          if (el) el.focus();
        }, 0);
        return;
      }
      state.detailsError = '';
      state.errorField = '';
      state.autofill = false;
      state.checkoutStep = 2;
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (action === 'close-cart') {
      state.cartOpen = false;
      renderCart();
    } else if (action === 'qty-inc') {
      changeQty(target.dataset.id, 1);
    } else if (action === 'qty-dec') {
      changeQty(target.dataset.id, -1);
    } else if (action === 'remove-item') {
      removeItem(target.dataset.id);
    } else if (action === 'goto-checkout') {
      cancelPendingOrder();
      state.method = '';
      state.coin = '';
      state.cartOpen = false;
      go('#/checkout');
    } else if (action === 'back-shop') {
      event.preventDefault();
      go('#/');
    } else if (action === 'set-category') {
      state.category = target.dataset.cat || 'All';
      render();
    } else if (action === 'select-method') {
      const method = target.dataset.method;
      if (method === 'crypto' || method === 'card') {
        cancelPendingOrder();
        resetCryptoFlow();
        state.processing = false;
        state.method = method;
        state.coin = '';
        state.error = '';
        render();
      }
    } else if (action === 'change-method') {
      cancelPendingOrder();
      resetCryptoFlow();
      state.processing = false;
      state.error = '';
      if (state.method === 'crypto' && state.coin) {
        state.coin = '';
      } else {
        state.method = '';
        state.coin = '';
      }
      render();
    } else if (action === 'select-coin') {
      const coinId = target.dataset.coin || '';
      if (!COINS.some((coin) => coin.id === coinId)) return;
      if (API.online && !cryptoReadyFor(coinId)) {
        toast(`${coinId.toUpperCase()} is not configured in the store settings.`, 'err');
        return;
      }
      cancelPendingOrder();
      resetCryptoFlow();
      state.processing = false;
      state.error = '';
      state.coin = coinId;
      render();
      if (confirmationList(cartItems()).every((c) => !!state.confirms[c.id])) startCryptoWait();
    } else if (action === 'apply-promo') {
      applyPromo();
    } else if (action === 'toggle-desc') {
      const copy = target.closest('.order-hero-copy');
      if (copy) {
        const expanded = copy.classList.toggle('expanded');
        target.textContent = expanded ? 'Read less' : 'Read more';
      }
    } else if (action === 'restart-order') {
      state.orderExpired = false;
      state.orderRestoreError = '';
      state.checkoutOrderCode = '';
      state.resumeLoading = false;
      state.checkoutStep = 1;
      state.method = '';
      state.coin = '';
      clearCheckoutSnapshot();
      clearActiveOrderState();
      clearCheckoutPath();
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (action === 'stripe-retry') {
      API.stripeFailedSig = '';
      API.stripeErrorMsg = '';
      render();
    } else if (action === 'pay') {
      startPayment();
    } else if (action === 'wallet-info') {
      const wallet = target.dataset.wallet || 'Wallet';
      const isOpera = /OPR\/|Opera/i.test(navigator.userAgent || '');
      const hint = isOpera
        ? 'Opera does not support Google Pay or Apple Pay on the web — use Chrome/Edge for Google Pay or Safari for Apple Pay.'
        : wallet === 'Apple Pay'
          ? 'Apple Pay needs Safari on an Apple device with Apple Pay set up.'
          : 'Google Pay needs Chrome or Edge with Google Pay available (not Brave or Firefox).';
      toast(`${wallet} is not available in this browser. ${hint} Pay with the card form below.`);
      const firstField = document.getElementById('card-name') || document.querySelector('.pay-main');
      if (firstField && typeof firstField.focus === 'function') firstField.focus();
    } else if (action === 'wallet-pay') {
      startWallet(target.dataset.wallet || 'Apple Pay');
    } else if (action === 'discord-connect') {
      if (state.discord.connecting) return;
      state.discord.connecting = true;
      render();
      window.setTimeout(() => {
        state.discord = { ...MOCK_DISCORD_PROFILE, connected: true, connecting: false };
        state.customer.first = state.discord.first;
        state.customer.last = state.discord.last;
        state.customer.email = state.discord.email;
        state.customer.discord = state.discord.id;
        state.detailsError = '';
        state.errorField = '';
        state.autofill = true;
        saveCustomer();
        saveDiscord();
        render();
        toast(`Signed in with Discord as @${state.discord.username}.`, 'ok');
        window.setTimeout(() => {
          if (!state.autofill) return;
          state.autofill = false;
          if (state.view !== 'checkout' || state.checkoutStep !== 1) {
            render();
            return;
          }
          state.checkoutStep = 2;
          render();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }, 900);
      }, 650);
    } else if (action === 'discord-disconnect') {
      state.discord = { connected: false, connecting: false, username: '', id: '', first: '', last: '', email: '' };
      state.customer.email = '';
      state.customer.discord = '';
      state.detailsError = '';
      state.errorField = '';
      state.autofill = false;
      saveCustomer();
      saveDiscord();
      render();
      toast('Discord disconnected.', 'ok');
    } else if (action === 'legal') {
      toast(
        target.dataset.legal === 'refund'
          ? 'Refund Policy (preview placeholder): faulty deliveries are replaced or refunded.'
          : 'Terms of Service (preview placeholder): digital goods are delivered instantly after payment.',
        'ok',
      );
    } else if (action === 'copy') {
      copyText(target.dataset.copy || '');
      flashCopied(target);
    } else if (action === 'discord') {
      toast('Discord invite would open here — support preview.');
    } else if (action === 'chat') {
      toast('Live chat would open here — support preview.');
    } else if (action === 'info-warranty') {
      event.preventDefault();
      toast('Warranty & refunds: instant replacement if delivery fails.');
    }
  });

  document.addEventListener('input', (event) => {
    const target = event.target;
    if (target && target.dataset && target.dataset.confirm) {
      state.confirms[target.dataset.confirm] = target.checked;
      state.confirmMissing = false;
      if (state.error && /confirmations/i.test(state.error)) {
        state.error = '';
        const payErr = document.getElementById('pay-error');
        if (payErr) payErr.remove();
      }
      const row = target.closest('.confirm-check');
      if (row) row.classList.remove('bad');
      const boxes = Array.from(document.querySelectorAll('.confirm-check input'));
      const allChecked =
        boxes.length > 0 &&
        boxes.every((box) => box.checked) &&
        confirmationList(cartItems()).every((c) => !!state.confirms[c.id]);
      if (allChecked) {
        render();
        if (state.method === 'crypto') {
          if (state.coin) startCryptoWait();
          window.requestAnimationFrame(() => {
            const panel = document.querySelector('.pay-instructions');
            if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          });
        }
      }
      return;
    }
    if (target && target.id === 'promo-input') {
      state.promoInput = target.value;
      return;
    }
    if (target && target.dataset && target.dataset.customer) {
      const field = target.dataset.customer;
      const oldFull = fullName();
      state.customer[field] = target.value;
      state.detailsError = '';
      state.errorField = '';
      target.classList.remove('invalid');
      saveCustomer();
      if ((field === 'first' || field === 'last') && (!state.card.name || state.card.name === oldFull)) {
        state.card.name = fullName();
        const cardNameInput = document.getElementById('card-name');
        if (cardNameInput) cardNameInput.value = fullName();
      }
      return;
    }
    if (target && target.dataset && target.dataset.card) {
      const field = target.dataset.card;
      let value = target.value;
      if (field === 'number') value = formatCardNumber(value);
      else if (field === 'expiry') value = formatExpiry(value);
      else if (field === 'cvc') value = value.replace(/\D/g, '').slice(0, 4);
      state.card[field] = value;
      if (target.value !== value) target.value = value;
      target.classList.remove('invalid');
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && event.target && event.target.id === 'promo-input') {
      event.preventDefault();
      applyPromo();
    }
    if (event.key === 'Escape' && state.cartOpen) {
      state.cartOpen = false;
      renderCart();
    }
  });

  /* ---------------------------------- boot -------------------------------- */

  window.addEventListener('hashchange', applyRoute);
  window.addEventListener('popstate', applyRoute);
  window.addEventListener('resize', syncHeroReadMore);
  window.addEventListener('resize', () => {
    clearTimeout(headDotsResizeTimer);
    headDotsResizeTimer = setTimeout(initHeadDots, 150);
  });
  state.country = guessCountryFromBrowser();
  state.countrySource = state.country ? 'browser' : '';
  initBackend().finally(() => {
    applyRoute();
  });
})();
