import { useEffect, useState, type FormEvent } from 'react';
import { ApiError, api } from '../api';
import { IconAlert, IconChat, IconRefresh, IconSend } from '../icons';
import { useSettings } from '../settings';
import { useToast } from '../toast';

function errorText(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    const parts = [error.message, ...error.details].filter(Boolean);
    return parts.join(' ');
  }
  return error instanceof Error && error.message ? error.message : fallback;
}

const COIN_ICON_SRC: Record<string, string> = {
  btc: '/img/pay/btc.svg',
  eth: '/img/pay/eth.svg',
  usdt: '/img/pay/tether.svg',
  sol: '/img/pay/solana.svg',
  ltc: '/img/pay/ltc.svg',
};

interface StripeDraft {
  enabled: boolean;
  publishableKey: string;
  secretKey: string;
  webhookSecret: string;
}

interface CoinDraft {
  id: string;
  enabled: boolean;
  xpub: string;
}

interface CryptoDraft {
  enabled: boolean;
  coins: CoinDraft[];
}

interface NotifyDraft {
  discordEnabled: boolean;
  discordBotToken: string;
  discordChannelId: string;
  telegramEnabled: boolean;
  telegramBotToken: string;
  telegramChatId: string;
  notifyOrders: boolean;
  notifyLowStock: boolean;
  notifyDeliveries: boolean;
  notifyCustomers: boolean;
  renewalReminders: boolean;
  renewalReminderDays: string;
}

const DEFAULT_NOTIFY_DRAFT: NotifyDraft = {
  discordEnabled: false,
  discordBotToken: '',
  discordChannelId: '',
  telegramEnabled: false,
  telegramBotToken: '',
  telegramChatId: '',
  notifyOrders: true,
  notifyLowStock: true,
  notifyDeliveries: true,
  notifyCustomers: true,
  renewalReminders: true,
  renewalReminderDays: '3',
};

export default function SettingsPage() {
  const { settings, apply, reload } = useSettings();
  const { notify } = useToast();
  const [loading, setLoading] = useState(true);
  const [storeForm, setStoreForm] = useState({ name: '', domain: '', supportEmail: '', threshold: '' });
  const [storeError, setStoreError] = useState<string | null>(null);
  const [savingStore, setSavingStore] = useState(false);
  const [stripeDraft, setStripeDraft] = useState<StripeDraft>({
    enabled: true,
    publishableKey: '',
    secretKey: '',
    webhookSecret: '',
  });
  const [cryptoDraft, setCryptoDraft] = useState<CryptoDraft>({ enabled: true, coins: [] });
  const [stripeError, setStripeError] = useState<string | null>(null);
  const [cryptoError, setCryptoError] = useState<string | null>(null);
  const [savingStripe, setSavingStripe] = useState(false);
  const [savingCrypto, setSavingCrypto] = useState(false);
  const [notifyDraft, setNotifyDraft] = useState<NotifyDraft>(DEFAULT_NOTIFY_DRAFT);
  const [notifyError, setNotifyError] = useState<string | null>(null);
  const [savingNotify, setSavingNotify] = useState(false);
  const [testingChannel, setTestingChannel] = useState<'discord' | 'telegram' | null>(null);
  const [runningReminders, setRunningReminders] = useState(false);

  useEffect(() => {
    if (settings) {
      setLoading(false);
      setStoreForm({
        name: settings.store.name,
        domain: settings.store.domain,
        supportEmail: settings.store.supportEmail,
        threshold: String(settings.store.lowStockThreshold),
      });
      setStripeDraft({ ...settings.gateways.stripe });
      setCryptoDraft({
        enabled: settings.gateways.crypto.enabled,
        coins: settings.gateways.crypto.coins.map((coin) => ({ id: coin.id, enabled: coin.enabled, xpub: coin.xpub })),
      });
      setNotifyDraft({
        discordEnabled: settings.notifications.discordEnabled,
        discordBotToken: settings.notifications.discordBotToken,
        discordChannelId: settings.notifications.discordChannelId,
        telegramEnabled: settings.notifications.telegramEnabled,
        telegramBotToken: settings.notifications.telegramBotToken,
        telegramChatId: settings.notifications.telegramChatId,
        notifyOrders: settings.notifications.notifyOrders,
        notifyLowStock: settings.notifications.notifyLowStock,
        notifyDeliveries: settings.notifications.notifyDeliveries,
        notifyCustomers: settings.notifications.notifyCustomers,
        renewalReminders: settings.notifications.renewalReminders,
        renewalReminderDays: String(settings.notifications.renewalReminderDays),
      });
      return;
    }
    let alive = true;
    void reload().finally(() => {
      if (alive) setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [settings, reload]);

  const storeDirty =
    settings !== null &&
    (storeForm.name !== settings.store.name ||
      storeForm.domain !== settings.store.domain ||
      storeForm.supportEmail !== settings.store.supportEmail ||
      storeForm.threshold !== String(settings.store.lowStockThreshold));

  const stripeDirty =
    settings !== null &&
    (stripeDraft.enabled !== settings.gateways.stripe.enabled ||
      stripeDraft.publishableKey !== settings.gateways.stripe.publishableKey ||
      stripeDraft.secretKey !== settings.gateways.stripe.secretKey ||
      stripeDraft.webhookSecret !== settings.gateways.stripe.webhookSecret);

  const cryptoDirty =
    settings !== null &&
    (cryptoDraft.enabled !== settings.gateways.crypto.enabled ||
      settings.gateways.crypto.coins.some((saved) => {
        const draft = cryptoDraft.coins.find((coin) => coin.id === saved.id) ?? saved;
        return draft.enabled !== saved.enabled || draft.xpub !== saved.xpub;
      }));

  const notifyDirty =
    settings !== null &&
    (notifyDraft.discordEnabled !== settings.notifications.discordEnabled ||
      notifyDraft.discordBotToken !== settings.notifications.discordBotToken ||
      notifyDraft.discordChannelId !== settings.notifications.discordChannelId ||
      notifyDraft.telegramEnabled !== settings.notifications.telegramEnabled ||
      notifyDraft.telegramBotToken !== settings.notifications.telegramBotToken ||
      notifyDraft.telegramChatId !== settings.notifications.telegramChatId ||
      notifyDraft.notifyOrders !== settings.notifications.notifyOrders ||
      notifyDraft.notifyLowStock !== settings.notifications.notifyLowStock ||
      notifyDraft.notifyDeliveries !== settings.notifications.notifyDeliveries ||
      notifyDraft.notifyCustomers !== settings.notifications.notifyCustomers ||
      notifyDraft.renewalReminders !== settings.notifications.renewalReminders ||
      notifyDraft.renewalReminderDays !== String(settings.notifications.renewalReminderDays));

  async function saveStore(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingStore) return;
    setStoreError(null);
    const trimmedName = storeForm.name.trim();
    if (!trimmedName) {
      setStoreError('Store name is required.');
      return;
    }
    const email = storeForm.supportEmail.trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setStoreError('Enter a valid support email, or leave it empty.');
      return;
    }
    const thresholdTrim = storeForm.threshold.trim();
    if (!/^\d+$/.test(thresholdTrim) || Number(thresholdTrim) < 1 || Number(thresholdTrim) > 1000) {
      setStoreError('Low-stock threshold must be between 1 and 1000.');
      return;
    }
    setSavingStore(true);
    try {
      const next = await api.updateStoreSettings({
        name: trimmedName,
        domain: storeForm.domain.trim(),
        supportEmail: email,
        lowStockThreshold: Number(thresholdTrim),
      });
      apply(next);
      notify('Store settings saved.');
    } catch (caught) {
      setStoreError(errorText(caught, 'Could not save store settings.'));
    } finally {
      setSavingStore(false);
    }
  }

  async function saveStripe(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingStripe) return;
    setStripeError(null);
    setSavingStripe(true);
    try {
      const next = await api.updateStripeSettings({
        enabled: stripeDraft.enabled,
        publishableKey: stripeDraft.publishableKey.trim(),
        secretKey: stripeDraft.secretKey.trim(),
        webhookSecret: stripeDraft.webhookSecret.trim(),
      });
      apply(next);
      notify('Stripe settings saved.');
    } catch (caught) {
      setStripeError(errorText(caught, 'Could not save Stripe settings.'));
    } finally {
      setSavingStripe(false);
    }
  }

  function updateCoin(id: string, patch: Partial<CoinDraft>) {
    setCryptoDraft((current) => ({
      ...current,
      coins: current.coins.map((coin) => (coin.id === id ? { ...coin, ...patch } : coin)),
    }));
  }

  async function saveCrypto(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingCrypto) return;
    setCryptoError(null);
    setSavingCrypto(true);
    try {
      const next = await api.updateCryptoSettings({
        enabled: cryptoDraft.enabled,
        coins: cryptoDraft.coins.map((coin) => ({ id: coin.id, enabled: coin.enabled, xpub: coin.xpub.trim() })),
      });
      apply(next);
      notify('Crypto settings saved.');
    } catch (caught) {
      setCryptoError(errorText(caught, 'Could not save crypto settings.'));
    } finally {
      setSavingCrypto(false);
    }
  }

  function updateNotify(patch: Partial<NotifyDraft>) {
    setNotifyDraft((current) => ({ ...current, ...patch }));
  }

  async function saveNotifications() {
    if (savingNotify) return;
    setNotifyError(null);
    const daysTrim = notifyDraft.renewalReminderDays.trim();
    if (!/^\d+$/.test(daysTrim) || Number(daysTrim) < 1 || Number(daysTrim) > 60) {
      setNotifyError('Reminder days must be a whole number between 1 and 60.');
      return;
    }
    setSavingNotify(true);
    try {
      const next = await api.updateNotificationSettings({
        discordEnabled: notifyDraft.discordEnabled,
        discordBotToken: notifyDraft.discordBotToken.trim(),
        discordChannelId: notifyDraft.discordChannelId.trim(),
        telegramEnabled: notifyDraft.telegramEnabled,
        telegramBotToken: notifyDraft.telegramBotToken.trim(),
        telegramChatId: notifyDraft.telegramChatId.trim(),
        notifyOrders: notifyDraft.notifyOrders,
        notifyLowStock: notifyDraft.notifyLowStock,
        notifyDeliveries: notifyDraft.notifyDeliveries,
        notifyCustomers: notifyDraft.notifyCustomers,
        renewalReminders: notifyDraft.renewalReminders,
        renewalReminderDays: Number(daysTrim),
      });
      apply(next);
      notify('Notification settings saved.');
    } catch (caught) {
      setNotifyError(errorText(caught, 'Could not save notification settings.'));
    } finally {
      setSavingNotify(false);
    }
  }

  async function testChannel(channel: 'discord' | 'telegram') {
    if (testingChannel) return;
    if (notifyDirty) {
      notify('Save notification settings first, then test.', 'error');
      return;
    }
    setTestingChannel(channel);
    try {
      const result = await api.testNotification(channel);
      if (result.ok) notify(`${channel === 'discord' ? 'Discord' : 'Telegram'} test message sent.`);
      else notify(`${channel === 'discord' ? 'Discord' : 'Telegram'} test failed: ${result.error}`, 'error');
    } catch (caught) {
      notify(errorText(caught, 'Test notification failed.'), 'error');
    } finally {
      setTestingChannel(null);
    }
  }

  async function runReminders() {
    if (runningReminders) return;
    if (notifyDirty) {
      notify('Save notification settings first, then run reminders.', 'error');
      return;
    }
    setRunningReminders(true);
    try {
      const result = await api.runRenewalReminders();
      notify(`Reminders checked: ${result.checked}, sent: ${result.reminded}.`);
    } catch (caught) {
      notify(errorText(caught, 'Could not run renewal reminders.'), 'error');
    } finally {
      setRunningReminders(false);
    }
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <p className="eyebrow">Configuration</p>
          <h1>Settings</h1>
          <p className="page-sub">Store details, stock alerts and payment gateways.</p>
        </div>
        <div className="page-actions">
          <button
            type="button"
            className="btn btn-ghost icon-btn"
            onClick={() => void reload()}
            aria-label="Refresh settings"
            title="Refresh"
          >
            <IconRefresh size={16} />
          </button>
        </div>
      </div>

      {!settings && loading ? <p className="muted-line">Loading settings…</p> : null}

      {!settings && !loading ? (
        <section className="card error-card">
          <span className="error-icon">
            <IconAlert size={22} />
          </span>
          <h2>Could not load settings</h2>
          <p>The server did not answer. Check that the API is running and try again.</p>
          <button type="button" className="btn btn-primary" onClick={() => void reload()}>
            Try again
          </button>
        </section>
      ) : null}

      {settings ? (
        <>
          <section className="card settings-panel" aria-labelledby="store-settings-title">
            <div className="card-head">
              <div>
                <h2 id="store-settings-title">Store details</h2>
                <p className="card-sub">Shown in the sidebar and used for low-stock alerts.</p>
              </div>
            </div>
            <form onSubmit={saveStore} noValidate>
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="set-store-name">Store name</label>
                  <input
                    id="set-store-name"
                    className="input"
                    value={storeForm.name}
                    onChange={(event) => setStoreForm((current) => ({ ...current, name: event.target.value }))}
                    maxLength={80}
                    placeholder="Clenz Store"
                  />
                </div>
                <div className="field">
                  <label htmlFor="set-store-domain">
                    Domain <span className="hint">shown under the store name</span>
                  </label>
                  <input
                    id="set-store-domain"
                    className="input"
                    value={storeForm.domain}
                    onChange={(event) => setStoreForm((current) => ({ ...current, domain: event.target.value }))}
                    maxLength={120}
                    placeholder="clenz.cc"
                    spellCheck={false}
                  />
                </div>
                <div className="field">
                  <label htmlFor="set-store-email">
                    Support email <span className="hint">optional</span>
                  </label>
                  <input
                    id="set-store-email"
                    className="input"
                    type="email"
                    value={storeForm.supportEmail}
                    onChange={(event) => setStoreForm((current) => ({ ...current, supportEmail: event.target.value }))}
                    maxLength={200}
                    placeholder="support@clenz.cc"
                    autoComplete="off"
                  />
                </div>
                <div className="field">
                  <label htmlFor="set-store-threshold">
                    Low-stock threshold <span className="hint">alert when stock ≤ N</span>
                  </label>
                  <input
                    id="set-store-threshold"
                    className="input"
                    value={storeForm.threshold}
                    onChange={(event) => setStoreForm((current) => ({ ...current, threshold: event.target.value }))}
                    inputMode="numeric"
                    placeholder="8"
                    autoComplete="off"
                  />
                </div>
              </div>
              {storeError ? (
                <p className="form-error" role="alert">
                  {storeError}
                </p>
              ) : null}
              <div className="field settings-actions">
                <span className="hint">{storeDirty ? 'Unsaved changes' : 'All changes saved'}</span>
                <button type="submit" className="btn btn-primary" disabled={savingStore}>
                  {savingStore ? 'Saving…' : 'Save store settings'}
                </button>
              </div>
            </form>
          </section>

          <section className="card settings-panel" aria-labelledby="gateways-title">
            <div className="card-head">
              <div>
                <h2 id="gateways-title">Payment gateways</h2>
                <p className="card-sub">
                  Payments are just Cards and Crypto. Enable Stripe for Cards, or Crypto with your own coins and xpub
                  keys — enabled gateways show up in the New order form.
                </p>
              </div>
            </div>

            <div className="gateway-list">
              <div className="gateway-card">
                <div className="gateway-head">
                  <span className="gateway-logo">
                    <img src="/img/pay/stripe.svg" alt="" width={20} height={20} />
                  </span>
                  <div className="gateway-title">
                    <b>Cards — Stripe</b>
                    <small>Card payments processed through your Stripe account — enables the Cards method</small>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={stripeDraft.enabled}
                    aria-label="Enable Stripe"
                    title={stripeDraft.enabled ? 'Enabled — click to disable' : 'Disabled — click to enable'}
                    className={`switch${stripeDraft.enabled ? ' on' : ''}`}
                    onClick={() => setStripeDraft((current) => ({ ...current, enabled: !current.enabled }))}
                  >
                    <span />
                  </button>
                </div>
                <form onSubmit={saveStripe} noValidate>
                  <div className="form-grid">
                    <div className="field">
                      <label htmlFor="stripe-pk">Publishable key</label>
                      <input
                        id="stripe-pk"
                        className="input mono-input"
                        value={stripeDraft.publishableKey}
                        onChange={(event) =>
                          setStripeDraft((current) => ({ ...current, publishableKey: event.target.value }))
                        }
                        placeholder="pk_live_…"
                        maxLength={255}
                        spellCheck={false}
                        autoComplete="off"
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="stripe-sk">Secret key</label>
                      <input
                        id="stripe-sk"
                        className="input mono-input"
                        value={stripeDraft.secretKey}
                        onChange={(event) => setStripeDraft((current) => ({ ...current, secretKey: event.target.value }))}
                        placeholder="sk_live_…"
                        maxLength={255}
                        spellCheck={false}
                        autoComplete="off"
                      />
                    </div>
                    <div className="field full">
                      <label htmlFor="stripe-wh">
                        Webhook signing secret <span className="hint">optional — for payment confirmations</span>
                      </label>
                      <input
                        id="stripe-wh"
                        className="input mono-input"
                        value={stripeDraft.webhookSecret}
                        onChange={(event) =>
                          setStripeDraft((current) => ({ ...current, webhookSecret: event.target.value }))
                        }
                        placeholder="whsec_…"
                        maxLength={255}
                        spellCheck={false}
                        autoComplete="off"
                      />
                    </div>
                  </div>
                  {stripeError ? (
                    <p className="form-error" role="alert">
                      {stripeError}
                    </p>
                  ) : null}
                  <div className="pay-method-foot gateway-foot">
                    <span className="hint">{stripeDirty ? 'Unsaved changes' : 'Saved'}</span>
                    <button type="submit" className="btn btn-primary btn-sm" disabled={!stripeDirty || savingStripe}>
                      {savingStripe ? 'Saving…' : 'Save Stripe settings'}
                    </button>
                  </div>
                </form>
              </div>

              <div className="gateway-card">
                <div className="gateway-head">
                  <span className="gateway-logo">
                    <img src="/img/pay/btc.svg" alt="" width={20} height={20} />
                  </span>
                  <div className="gateway-title">
                    <b>Crypto — direct</b>
                    <small>Pick which coins are accepted and store an xpub key or deposit address for each</small>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={cryptoDraft.enabled}
                    aria-label="Enable Crypto"
                    title={cryptoDraft.enabled ? 'Enabled — click to disable' : 'Disabled — click to enable'}
                    className={`switch${cryptoDraft.enabled ? ' on' : ''}`}
                    onClick={() => setCryptoDraft((current) => ({ ...current, enabled: !current.enabled }))}
                  >
                    <span />
                  </button>
                </div>
                <form onSubmit={saveCrypto} noValidate>
                  <div className="coin-list">
                    {settings.gateways.crypto.coins.map((meta) => {
                      const coin = cryptoDraft.coins.find((item) => item.id === meta.id) ?? {
                        id: meta.id,
                        enabled: meta.enabled,
                        xpub: meta.xpub,
                      };
                      const inputId = `crypto-xpub-${coin.id}`;
                      return (
                        <div className={`coin-row${coin.enabled ? '' : ' off'}`} key={coin.id}>
                          <div className="coin-id">
                            <span className="coin-ico">
                              <img src={COIN_ICON_SRC[coin.id] ?? '/img/pay/btc.svg'} alt="" width={18} height={18} />
                            </span>
                            <span className="coin-name">
                              <b>
                                {meta.label} <em>{meta.symbol}</em>
                              </b>
                              <small>{meta.network}</small>
                            </span>
                          </div>
                          <input
                            id={inputId}
                            className="input mono-input coin-xpub"
                            value={coin.xpub}
                            onChange={(event) => updateCoin(coin.id, { xpub: event.target.value })}
                            placeholder={coin.id === 'btc' ? 'xpub6… / zpub…' : 'Deposit address or xpub…'}
                            maxLength={255}
                            spellCheck={false}
                            autoComplete="off"
                            aria-label={`${meta.label} xpub or deposit address`}
                          />
                          <button
                            type="button"
                            role="switch"
                            aria-checked={coin.enabled}
                            aria-label={`Enable ${meta.label}`}
                            title={coin.enabled ? 'Enabled — click to disable' : 'Disabled — click to enable'}
                            className={`switch${coin.enabled ? ' on' : ''}`}
                            onClick={() => updateCoin(coin.id, { enabled: !coin.enabled })}
                          >
                            <span />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  {cryptoError ? (
                    <p className="form-error" role="alert">
                      {cryptoError}
                    </p>
                  ) : null}
                  <div className="pay-method-foot gateway-foot">
                    <span className="hint">{cryptoDirty ? 'Unsaved changes' : 'Saved'}</span>
                    <button type="submit" className="btn btn-primary btn-sm" disabled={!cryptoDirty || savingCrypto}>
                      {savingCrypto ? 'Saving…' : 'Save crypto settings'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </section>

          <section className="card settings-panel" aria-labelledby="notifications-title">
            <div className="card-head">
              <div>
                <h2 id="notifications-title">Notifications</h2>
                <p className="card-sub">
                  Discord bot and Telegram bot alerts for orders, low stock and deliveries. Customers with a Discord
                  ID or Telegram chat ID also receive payment info and subscription reminders.
                </p>
              </div>
            </div>

            <div className="gateway-list">
              <div className="gateway-card">
                <div className="gateway-head">
                  <span className="gateway-logo discord">
                    <IconChat size={18} />
                  </span>
                  <div className="gateway-title">
                    <b>Discord bot</b>
                    <small>Posts admin alerts to a channel; DMs customers who share a server with the bot</small>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={notifyDraft.discordEnabled}
                    aria-label="Enable Discord notifications"
                    title={notifyDraft.discordEnabled ? 'Enabled — click to disable' : 'Disabled — click to enable'}
                    className={`switch${notifyDraft.discordEnabled ? ' on' : ''}`}
                    onClick={() => updateNotify({ discordEnabled: !notifyDraft.discordEnabled })}
                  >
                    <span />
                  </button>
                </div>
                <div className="form-grid">
                  <div className="field">
                    <label htmlFor="notify-discord-token">Bot token</label>
                    <input
                      id="notify-discord-token"
                      className="input mono-input"
                      value={notifyDraft.discordBotToken}
                      onChange={(event) => updateNotify({ discordBotToken: event.target.value })}
                      placeholder="Discord bot token"
                      maxLength={300}
                      spellCheck={false}
                      autoComplete="off"
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="notify-discord-channel">
                      Admin channel ID <span className="hint">where admin alerts go</span>
                    </label>
                    <input
                      id="notify-discord-channel"
                      className="input mono-input"
                      value={notifyDraft.discordChannelId}
                      onChange={(event) => updateNotify({ discordChannelId: event.target.value })}
                      placeholder="e.g. 123456789012345678"
                      maxLength={64}
                      spellCheck={false}
                      autoComplete="off"
                    />
                  </div>
                </div>
                <div className="gateway-test-row">
                  <span className="hint">
                    Bot needs Send Messages in the channel; for customer DMs it must share a server with them.
                  </span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => void testChannel('discord')}
                    disabled={testingChannel !== null}
                  >
                    {testingChannel === 'discord' ? 'Testing…' : 'Test Discord'}
                  </button>
                </div>
              </div>

              <div className="gateway-card">
                <div className="gateway-head">
                  <span className="gateway-logo telegram">
                    <IconSend size={18} />
                  </span>
                  <div className="gateway-title">
                    <b>Telegram bot</b>
                    <small>Sends admin alerts to a chat and DMs customers who started your bot</small>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={notifyDraft.telegramEnabled}
                    aria-label="Enable Telegram notifications"
                    title={notifyDraft.telegramEnabled ? 'Enabled — click to disable' : 'Disabled — click to enable'}
                    className={`switch${notifyDraft.telegramEnabled ? ' on' : ''}`}
                    onClick={() => updateNotify({ telegramEnabled: !notifyDraft.telegramEnabled })}
                  >
                    <span />
                  </button>
                </div>
                <div className="form-grid">
                  <div className="field">
                    <label htmlFor="notify-telegram-token">Bot token</label>
                    <input
                      id="notify-telegram-token"
                      className="input mono-input"
                      value={notifyDraft.telegramBotToken}
                      onChange={(event) => updateNotify({ telegramBotToken: event.target.value })}
                      placeholder="123456:ABC…"
                      maxLength={300}
                      spellCheck={false}
                      autoComplete="off"
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="notify-telegram-chat">
                      Admin chat ID <span className="hint">your user, group or channel</span>
                    </label>
                    <input
                      id="notify-telegram-chat"
                      className="input mono-input"
                      value={notifyDraft.telegramChatId}
                      onChange={(event) => updateNotify({ telegramChatId: event.target.value })}
                      placeholder="e.g. 123456789"
                      maxLength={64}
                      spellCheck={false}
                      autoComplete="off"
                    />
                  </div>
                </div>
                <div className="gateway-test-row">
                  <span className="hint">
                    Customers must start your bot and have a numeric chat ID; admin chat ID can be negative for groups.
                  </span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => void testChannel('telegram')}
                    disabled={testingChannel !== null}
                  >
                    {testingChannel === 'telegram' ? 'Testing…' : 'Test Telegram'}
                  </button>
                </div>
              </div>

              <div className="notify-options">
                <div className="notify-row">
                  <div className="notify-row-main">
                    <b>Order alerts</b>
                    <small>New orders, payments, refunds and cancellations</small>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={notifyDraft.notifyOrders}
                    aria-label="Notify about orders"
                    className={`switch${notifyDraft.notifyOrders ? ' on' : ''}`}
                    onClick={() => updateNotify({ notifyOrders: !notifyDraft.notifyOrders })}
                  >
                    <span />
                  </button>
                </div>
                <div className="notify-row">
                  <div className="notify-row-main">
                    <b>Low stock alerts</b>
                    <small>When stock drops to the threshold or sells out</small>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={notifyDraft.notifyLowStock}
                    aria-label="Notify about low stock"
                    className={`switch${notifyDraft.notifyLowStock ? ' on' : ''}`}
                    onClick={() => updateNotify({ notifyLowStock: !notifyDraft.notifyLowStock })}
                  >
                    <span />
                  </button>
                </div>
                <div className="notify-row">
                  <div className="notify-row-main">
                    <b>Delivery alerts</b>
                    <small>Failed deliveries and successful retries</small>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={notifyDraft.notifyDeliveries}
                    aria-label="Notify about deliveries"
                    className={`switch${notifyDraft.notifyDeliveries ? ' on' : ''}`}
                    onClick={() => updateNotify({ notifyDeliveries: !notifyDraft.notifyDeliveries })}
                  >
                    <span />
                  </button>
                </div>
                <div className="notify-row">
                  <div className="notify-row-main">
                    <b>Customer messages</b>
                    <small>Payment info and renewal reminders via Discord / Telegram DM</small>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={notifyDraft.notifyCustomers}
                    aria-label="Send customer messages"
                    className={`switch${notifyDraft.notifyCustomers ? ' on' : ''}`}
                    onClick={() => updateNotify({ notifyCustomers: !notifyDraft.notifyCustomers })}
                  >
                    <span />
                  </button>
                </div>
                <div className="notify-row">
                  <div className="notify-row-main">
                    <b>Subscription renewal reminders</b>
                    <small>Reminds customers and you before a subscription ends</small>
                  </div>
                  <span className="notify-days-wrap">
                    Days before
                    <input
                      id="notify-renewal-days"
                      className="input notify-days"
                      value={notifyDraft.renewalReminderDays}
                      onChange={(event) => updateNotify({ renewalReminderDays: event.target.value })}
                      inputMode="numeric"
                      maxLength={2}
                      aria-label="Days before expiry"
                    />
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={notifyDraft.renewalReminders}
                    aria-label="Send renewal reminders"
                    className={`switch${notifyDraft.renewalReminders ? ' on' : ''}`}
                    onClick={() => updateNotify({ renewalReminders: !notifyDraft.renewalReminders })}
                  >
                    <span />
                  </button>
                </div>
              </div>

              {notifyError ? (
                <p className="form-error" role="alert">
                  {notifyError}
                </p>
              ) : null}
              <div className="pay-method-foot gateway-foot">
                <span className="hint">{notifyDirty ? 'Unsaved changes' : 'Saved'}</span>
                <div className="settings-foot-actions">
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => void runReminders()}
                    disabled={runningReminders || savingNotify}
                  >
                    {runningReminders ? 'Running…' : 'Run reminders now'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => void saveNotifications()}
                    disabled={!notifyDirty || savingNotify}
                  >
                    {savingNotify ? 'Saving…' : 'Save notification settings'}
                  </button>
                </div>
              </div>
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}
