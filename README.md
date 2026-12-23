# Clenz Admin

Administrace obchodu **Clenz** s **vlastním doručováním** — tmavý moderní dashboard (styl Clenz), správa produktů, objednávek, licencí, předplatných a zákazníků. Vše běží na našem Node/Express serveru a **MongoDB Atlas (cloud)** databázi, bez third-party delivery služeb.

## Co to umí

- **Vlastní doručování (fulfillment)** — každý produkt má typ prodeje a způsob doručení:
  - **Typ prodeje:** `one_time` (jednorázově; s délkou = přístup na N dní, bez délky = navždy) nebo `subscription` (předplatné na `duration_days`; každá další zaplacená objednávka stejného produktu a e-mailu prodlouží od aktuální expirace).
  - **Způsob doručení:**
    - **Stock pool** — vlastní sklad textových položek (tokeny, účty, klíče, cokoli). Každá zaplacená jednotka odebere jednu položku a obsah se připíše k objednávce. Při nedostatku je doručení `failed` s důvodem; po doplnění skladu stačí **Retry delivery**.
    - **License key** — vlastní generátor klíčů `PREFIX-XXXX-XXXX-XXXX-XXXX` (bez zaměnitelných znaků). Klíč se uloží k objednávce/zákazníkovi, expirace podle typu prodeje (subscription = expirace předplatného, one_time s délkou = teď + dny, jinak lifetime). Refund/cancel objednávky licence vydané touto objednávkou automaticky revokuje.
    - **Webhook (dynamic)** — po zaplacení pošleme POST na URL produktu s HMAC podpisem a `Idempotency-Key`, 3 pokusy s krátkým backoffem. Odpověď 2xx = doručeno; obsah vezmeme z JSON `content` / `message` / `token` / `key` / `url`, jinak jako text. Detaily níže.
- **Orders** — přehled, hledání, filtr statusu, „Show more“, CSV export, **New order** (ruční vytvoření pro test nebo prodej mimo náš frontend), drawer s doručeným obsahem, delivery statusem a **Retry delivery**. Změna statusu `pending → paid` spustí doručení; `paid → refunded/cancelled` revokuje licence z objednávky. Tržby se počítají jen z `paid`.
- **Storefront checkout flow** — veřejné stránky bez admin sidebaru: `/card` (karty aktivních produktů, cena, dostupnost, Buy now), `/checkout?product=<id>` (údaje zákazníka + volitelný Discord ID / Telegram chat ID, množství, výběr platby Cards = Stripe / Crypto), `/order/PLUG-XXXXX-XXXXX` (stav objednávky, auto-refresh, **Stripe Payment Element přímo na naší stránce** (vlastní tmavý design, karta + Apple/Google Pay inputy inline, žádný iframe Checkout ani okno Stripe), nebo crypto adresy + částka/reference k platbě) a `/delivered/PLUG-XXXXX-XXXXX` (doručený obsah s kopírováním). Karty: Stripe PaymentIntent (`POST /v1/payment_intents`, amount v EUR, `automatic_payment_methods`, metadata `order_code`) + Payment Element přes Stripe.js (secret key + **publishable key** ze Settings; `confirmPayment` s `return_url` na `/order/<code>`) + podepsaný webhook `POST /api/webhooks/stripe` (`payment_intent.succeeded`); žádný Stripe Checkout iframe ani redirect. Starší pending objednávky s uloženou `paymentUrl` mají fallback odkaz. Crypto: zákazník pošle na zobrazenou adresu a objednávku potvrdí admin (PATCH paid) — stránka se sama přesměruje na delivered.
- **Licenses** — seznam všech klíčů (aktivní / expirované / revokované), kopírování, ruční revoke.
- **Subscriptions** — aktivní / expirované / zrušené, „Expiring in 7 days“, prodloužení (**Extend** přidá délku produktu, nebo `{ days }` přes API), **Cancel**.
- **Products** — CRUD s validací, typ prodeje, délka, způsob doručení, prefix licence / webhook URL + secret, obrázek, **Product ID** (volitelný unikátní externí identifikátor pro frontend/storefront — vrací ho `GET /api/products` a zobrazuje se pod názvem v tabulce); u stock produktů tlačítko **Stock** pro správu poolu (hromadné vložení po řádcích, dostupné/doručené, mazání dostupných).
- **Overview** — KPI (tržby celkem / tento měsíc / 30 dní / průměr), SVG graf 7/30/90 dní (monotónní křivka, nikdy nejde pod 0), top produkty, **Recent orders** ve stylu Shoppexu (thumbnail produktu, produkt, zákazník + vlajka země + e-mail, platební metoda, částka, status, relativní čas „37 min ago“; klik na řádek otevře detail objednávky v Orders draweru), inventory alerts (threshold ze Settings).
- **Customers** — agregace z objednávek podle e-mailu.
- **Settings** (`/settings`) — **Store details** (název, doména, support e-mail, **low-stock threshold** řídící alerty v Overview i badge v Products) a **Payment gateways** — platby jsou jen **Cards** (= Stripe: zapnutí + publishable key, secret key, webhook signing secret) a **Crypto** (master switch, zapnutí coinů BTC / ETH / USDT / SOL / LTC a xpub / deposit adresa u každého — uloženo v DB, lze doplnit kdykoliv). Zapnuté gateways řídí nabídku v **New order** (Cards jen když je Stripe on, Crypto jen když je crypto on; hint ukáže „Processed via Stripe.“ / „Accepted coins: …“). Sekce Payment methods byla odstraněna; staré metody (card/paypal/bank/manual/webhook) se při startu migrují na cards + crypto a historie objednávek se dál renderuje (staré `card` = Cards/Stripe badge). Platební CRUD endpointy `/api/settings/payments` zůstávají v API kvůli kompatibilitě. **Notifications**: **Discord bot** (bot token + admin channel ID) a **Telegram bot** (bot token + admin chat ID); přepínače Order alerts / Low stock alerts / Delivery alerts / Customer messages / Subscription renewal reminders + dny před expirací; **Test Discord / Test Telegram** a **Run reminders now**. Admin alerty: nové/zaplacené/refundované objednávky, selhané doručení, low/out-of-stock (jednou na přechod stavu) a souhrn blížících se renewals; zákazník dostane DM (pokud má v objednávce `customerDiscordId` / `customerTelegramId` nebo přišly hookem) o zaplacení a reminder před koncem subscription. Renewal reminder běží i automaticky na pozadí (po startu a každých 10 min). Odeslané/neúspěšné zprávy se logují (`GET /api/notifications/log`).
- **Příchozí order webhook** — `POST /api/hooks/orders` pro náš vlastní frontend/bot: podepsaný HMAC, idempotentní podle `eventId`, založí zaplacenou objednávku a hned ji doručí.

## Stack

- **Klient:** React 18, TypeScript, Vite 5, vlastní CSS (`src/styles.css`, tokeny z Clenz dashboardu `nd-dash.css`), vlastní mini router (History API), inline SVG ikony, fonty Space Grotesk + Inter (`@fontsource`).
- **Server:** Node.js (ověřeno na 26.12.0), Express 5, Zod, oficiální **`mongodb`** driver (async/await), TypeScript.
- **DB:** **MongoDB Atlas** (cloud; `MONGODB_URI` + `MONGODB_DB`, výchozí DB `clenz_admin`), kolekce s indexy vytvořenými při startu (`openDb`), **bez automatického seedu** — start je vždy prázdný, dokud si data nevytvoříš (demo seed jen na vyžádání). Testy používají `mongodb-memory-server` (devDependency; na VPS se binárka nestahuje díky `MONGOMS_DISABLE_POSTINSTALL=1` v instalačním skriptu).

## Spuštění

```bash
npm install

# Atlas connection string (PowerShell):
$env:MONGODB_URI = 'mongodb+srv://user:pass@cluster.mongodb.net/?retryWrites=true&w=majority'
$env:MONGODB_DB  = 'clenz_admin'   # volitelné, výchozí clenz_admin

# vývoj (API 8787 + Vite 5173 s proxy /api -> 8787)
npm run dev          # http://localhost:5173

# produkce
npm run build        # tsc klienta + vite build + tsc serveru (dist/, dist-server/)
npm start            # http://localhost:8787
```

Skripty:

```bash
npm test             # API testy proti MongoMemoryServeru (13 scénářů; stáhne testovací mongod)
npm run db:reset     # smaže MongoDB databázi (kolekce) a nechá ji prázdnou
npm run db:demo      # smaže kolekce a naseeduje demo data (18 produktů, 46 objednávek)
npm run db:migrate   # jednorázově přenese existující data ze SQLite data/store.db do MongoDB (MONGODB_URI/MONGODB_DB; volitelně --file=cesta)
npm run dev:api      # jen API (tsx watch server/index.ts)
npm run dev:web      # jen Vite klient
```

Proměnné prostředí:

| Proměnná | Výchozí | Význam |
| --- | --- | --- |
| `MONGODB_URI` | _(povinné)_ | MongoDB Atlas connection string (`mongodb+srv://…`); bez něj server nenaběhne |
| `MONGODB_DB` | `clenz_admin` | Název databáze v clusteru |
| `PORT` | `8787` | Port HTTP serveru |
| `HOST` | `127.0.0.1` | Bind adresa |
| `ORDER_WEBHOOK_SECRET` | _(nenastaveno)_ | Secret pro HMAC příchozího hooku `POST /api/hooks/orders`; bez něj hook vrací 503 |
| `PUBLIC_BASE_URL` | _(auto)_ | Veřejná URL pro Stripe redirecty (`/order/<code>`); jinak se vezme `Origin` / host requestu |
| `STRIPE_API_BASE` | `https://api.stripe.com` | Override Stripe API base (testy / lokální fake server) |
| `DISCORD_API_BASE` | `https://discord.com/api/v10` | Override Discord API base (testy / lokální fake server) |
| `TELEGRAM_API_BASE` | `https://api.telegram.org` | Override Telegram Bot API base (testy / lokální fake server) |
| `SEED_DEMO` | _(ne)_ | `1` = při startu naseedovat demo data, pokud je DB prázdná |

## Nasazení na Windows VPS (jeden skript)

Zip obsahuje `install-windows.ps1` (spustit v Powershellu jako Administrator z rozbalené složky `clenz-admin`):

```powershell
Expand-Archive "$env:USERPROFILE\Desktop\clenz-admin.zip" -DestinationPath C:\ -Force
cd C:\clenz-admin
powershell -NoProfile -ExecutionPolicy Bypass -File .\install-windows.ps1 -MongoUri 'mongodb+srv://user:pass@cluster.mongodb.net/?retryWrites=true&w=majority'
# vlastní doména / uživatel / heslo / DB:
# powershell -NoProfile -ExecutionPolicy Bypass -File .\install-windows.ps1 -Domain admin.example.com -AdminUser admin -AdminPassword '...' -MongoDb clenz_admin
```

`-MongoUri` je potřeba jen poprvé — skript si `MONGODB_URI` uloží do machine env. V MongoDB Atlas nezapomeň přidat IP adresu VPS (`78.17.193.21`) do **Network Access** (IP Access List).

Skript: stáhne a nainstaluje Node.js 24 LTS (pokud chybí), spustí `npm ci` + `npm run build`, nastaví machine env (`NODE_ENV=production`, `HOST=127.0.0.1`, `PORT=8787`, `PUBLIC_BASE_URL=https://<Domain>`, `MONGODB_URI`, `MONGODB_DB`), zaregistruje Scheduled Task `ClenzAdmin` (autostart jako SYSTEM, restart při pádu), stáhne Caddy do `C:\caddy`, vygeneruje Basic Auth heslo/hash a `C:\caddy\Caddyfile` (veřejné jen `/card*`, `/checkout*`, `/order/*`, `/delivered/*`, `/img/*`, `/assets/*`, `/.well-known/*`, `/api/public/*`, `/api/webhooks/*`; zbytek včetně admin `/api/*` za Basic Auth), vytvoří firewall pravidla pro TCP 80/443 a zaregistruje Scheduled Task `Caddy`. Na konci vypíše admin URL, uživatele a vygenerované heslo. Port 8787 neotevírá (server poslouchá jen na `127.0.0.1`). Výchozí doména je `78-17-193-21.sslip.io` (free DNS na IP `78.17.193.21`, platný HTTPS cert od Caddy) — případně předej `-Domain`.

Migrace existujících dat ze staré SQLite: nejdřív na VPS rozbal aktuální `clenz-update.zip` (obsahuje `package.json` s `mongodb` + `db:migrate`), nastav env `MONGODB_URI`/`MONGODB_DB` (nebo je předej v env) a spusť `npm run db:migrate` — přenese produkty, sklad, objednávky, položky, licence, subscriptiony, deliveries, settings, alert_state i notification_log; `data/store.db` nechá být. Pak `install-windows.ps1 -MongoUri …` (stará SQLite data už nejsou potřeba).

## První nastavení od nuly

1. `npm run dev` → otevři http://localhost:5173 (nebo `npm run build && npm start` → http://localhost:8787).
2. **Products → Add product**: název, cena, kategorie, status, typ prodeje (One-time / Subscription + dny), způsob doručení:
   - Stock pool → po uložení klikni na řádku na **Stock** a vlož položky (každá na řádek).
   - License key → nastav prefix (např. `CLNZ`).
   - Webhook → zadej URL našeho vlastního endpointu (`http://127.0.0.1:…` nebo `https://…`) a případně secret.
3. **Orders → New order**: ruční objednávka (Paid = hned doručit, Pending = doručí se po přepnutí na Paid).
4. Pro prodeje z vlastního frontendu/bota použij `POST /api/hooks/orders` (viz níže) nebo `POST /api/orders`.

## Automatické doručování — pravidla

- **Stock pool:** při zaplacení se odebere `quantity` dostupných položek (v pořadí vložení); obsah se spojí `\n` do `delivered_content`. Stav skladu = počet `available` položek (`product.stock`); `null` u non-stock produktů. Nedostatek = `failed` s textem `Not enough stock: need X, Y available.`; doručené položky nelze smazat.
- **License key:** pro každou jednotku se vygeneruje unikátní klíč. `expires_at`: subscription → shodné s novým `expires_at` předplatného; one_time s `duration_days` → `now + dny`; jinak `null` (lifetime). Admin je vidí na **Licenses**.
- **Subscription:** párování podle `product_id` + `lower(customer_email)`; prodloužení od `max(now, expires_at)` o `duration_days` (fallback 30). Stav `active` / `expired` (podle data) / `cancelled`. Expirace se počítá průběžně, není potřeba cron.
- **Webhook (outgoing):** `POST` na `webhook_url` s:
  - hlavičkami `Content-Type: application/json`, `X-Clenz-Event: order.paid`, `Idempotency-Key: order:<orderId>:item:<orderItemId>`, a pokud je nastaven secret, `X-Clenz-Signature: sha256=<HMAC-SHA256(secret, raw body)>`;
  - tělem:
    ```json
    {
      "event": "order.paid",
      "deliveryId": "…",
      "order": { "id": "…", "number": "CLZ-1001", "customerName": "…", "customerEmail": "…", "country": "…", "paymentMethod": "manual", "totalCents": 1500, "createdAt": "…" },
      "item": { "id": 1, "productId": "…", "productName": "…", "quantity": 1, "unitPriceCents": 1500 },
      "product": { "id": "…", "name": "…", "category": "…", "saleType": "one_time", "durationDays": null }
    }
    ```
  - timeout 6 s, až 3 pokusy (prodlevy 250 ms, 500 ms). 2xx = `delivered`, obsah z JSON klíčů `content|message|token|key|url` nebo raw text. Ne-2xx / timeout = `failed`; lze opakovat **Retry delivery** v draweru.
- **Příchozí hook objednávky** `POST /api/hooks/orders`:
  - hlavička `X-Clenz-Signature: sha256=<hex HMAC-SHA256(ORDER_WEBHOOK_SECRET, raw body)>` (jinak 401; bez nastaveného secretu 503);
  - tělo: `eventId` (povinné, idempotence — opakované `eventId` vrátí `200 { ok: true, duplicate: true }`), `type` (`order.paid`), `customerName`, `customerEmail`, `customerDiscordId?`, `customerTelegramId?`, `country?`, `paymentMethod?`, `createdAt?`, `items: [{ productId, quantity }]`;
  - založí objednávku `source: webhook`, `status: paid`, spustí doručení a vrátí `201 { ok: true, order }`. Při validační chybě se `eventId` nezapíše, takže oprava a retry projde.

## API přehled

| Metoda | Cesta | Popis |
| --- | --- | --- |
| GET | `/api/health` | `{ "ok": true }` |
| GET | `/api/meta` | Kategorie, statusy, saleTypes, fulfillments |
| GET | `/api/overview` | KPI, série 7/30/90 dní, top produkty, recent orders, low stock |
| GET/POST | `/api/products` | Seznam / vytvoření produktu |
| GET/PATCH/DELETE | `/api/products/:id` | Detail / úprava / smazání |
| GET/POST | `/api/products/:id/stock-items` | Sklad produktu / přidání položek `{ items: string[] }` |
| DELETE | `/api/stock-items/:id` | Smazání dostupné položky (doručená → 409) |
| GET/POST | `/api/orders` | Seznam (`?status=`, `?q=`) / vytvoření objednávky (`{ customerName, customerEmail, country?, paymentMethod?, status?, items }`) |
| GET | `/api/orders/:id` | Detail objednávky včetně doručeného obsahu |
| PATCH | `/api/orders/:id` | Změna statusu `{ status }` (spustí doručení / revoke licencí) |
| POST | `/api/orders/:id/deliver` | Retry doručení pro nedoručené položky zaplacené objednávky |
| POST | `/api/hooks/orders` | Příchozí podepsaný order webhook (idempotentní) |
| GET | `/api/public/config` | Veřejná konfigurace (Cards ready, crypto coiny + adresy, store) |
| GET | `/api/public/products` / `/api/public/products/:id` | Aktivní produkty pro storefront |
| POST | `/api/public/checkout` | Vytvoří pending objednávku s kódem `PLUG-…`; u karet založí Stripe PaymentIntent (`automatic_payment_methods`, metadata `order_code`, vrátí `paymentClientSecret`) |
| GET | `/api/public/orders/:code` | Veřejný stav objednávky, doručený obsah (jen po zaplacení), crypto instrukce |
| POST | `/api/public/orders/:code/sync` | Ověří stav PaymentIntentu přímo u Stripe (`GET /v1/payment_intents/:id`); při `succeeded` + shodné částce/euromině označí paid, doručí a pošle notifikace (i bez webhooku) |
| POST | `/api/webhooks/stripe` | Stripe webhook (`Stripe-Signature`), `payment_intent.succeeded` (i legacy `checkout.session.completed` / `async_payment_succeeded`) → paid + doručení |
| GET | `/api/licenses` | Seznam licencí (`?status=active\|expired\|revoked`, `?q=`) |
| POST | `/api/licenses/:id/revoke` | Revokace licence |
| GET | `/api/subscriptions` | Seznam předplatných (`?status=`, `?q=`) |
| POST | `/api/subscriptions/:id/extend` | Prodloužení (`{ days? }`; bez dnů = délka produktu / 30) |
| POST | `/api/subscriptions/:id/cancel` | Zrušení předplatného |
| GET | `/api/customers` | Agregovaní zákazníci (`?q=`) |
| GET | `/api/settings` | Store nastavení + platební metody |
| PUT | `/api/settings/store` | Uložení store údajů (`name`, `domain`, `supportEmail`, `lowStockThreshold`) |
| POST | `/api/settings/payments` | Přidání vlastní platební metody (`label`, `icon`, `enabled?`, `details?`) |
| PATCH | `/api/settings/payments/:id` | Úprava metody (`label`, `icon`, `enabled`, `details`) |
| DELETE | `/api/settings/payments/:id` | Smazání vlastní metody (built-in → 409) |
| PUT | `/api/settings/gateways/stripe` | Stripe gateway (`enabled`, `publishableKey`, `secretKey`, `webhookSecret`) |
| PUT | `/api/settings/gateways/crypto` | Crypto gateway (`enabled`, `coins: [{ id, enabled, xpub }]`; id = `btc`, `eth`, `usdt`, `sol`, `ltc`) |
| PUT | `/api/settings/notifications` | Discord/Telegram bot tokeny + channel/chat ID, přepínače událostí, `renewalReminderDays` |
| POST | `/api/notifications/test` | Test zpráva `{ channel: "discord" \| "telegram" }` → `{ ok, error }` |
| POST | `/api/notifications/run-reminders` | Ruční spuštění renewal reminders → `{ checked, reminded }` |
| GET | `/api/notifications/log` | Poslední odeslané/neúspěšné notifikace (`?limit=`) |

Chyby: `400 { error, message, details }`, `404 { error: "not_found", message }`, `409` konflikt (doručená stock položka), `503` hook bez secretu.

## Kolekce v MongoDB

`products` (fulfillment, saleType, durationDays, licensePrefix, webhookUrl, webhookSecret, …), `stock_items`, `orders` (+ source, paymentClientSecret), `order_items` (deliveryStatus, deliveredContent, deliveryError, deliveredAt, imageUrl; `_id` je auto-increment counter), `licenses`, `subscriptions`, `deliveries` (log pokusů, unikátní `orderItemId`), `webhook_events` (`_id` = eventId), `settings` (`_id` = klíč, `value` = objekt), `alert_state`, `notification_log`, `counters`. Ceny jsou vždy celé centy. Indexy (unique `slug`, `number`, `publicCode`, `key`, `orderItemId`) zakládá `openDb`.

## Struktura

```text
clenz-admin/
├─ public/img/{clenz-logo.png, products/*.webp, pay/*.svg, flags/*.svg}   # pay = brand SVG platebních metod, flags = lokální vlajky zemí
├─ server/
│  ├─ db.ts          # MongoDB vrstva (indexy, CRUD, sklad, licence, subscriptiony, overview), AppDb
│  ├─ delivery.ts    # fulfillment engine (stock / license / webhook), HMAC podpis
│  ├─ storefront.ts  # public views, Stripe PaymentIntent, Stripe podpis
│  ├─ index.ts       # Express API, Zod validace, hook, static, startServer
│  ├─ reset.ts       # db:reset (prázdná) / db:demo (seed)
│  ├─ migrate-sqlite.ts # db:migrate (SQLite -> MongoDB)
│  └─ api.test.ts    # 13 API testů (MongoMemoryServer)
├─ src/
│  ├─ App.tsx, router.tsx, api.ts, types.ts, format.ts, toast.tsx, icons.tsx, styles.css
│  ├─ components/    # ProductModal, StockPoolModal, NewOrderModal, OrderDrawer, RevenueChart, StatusPill, …
│  └─ pages/         # Overview, Products, Orders, Licenses, Subscriptions, Customers, Settings, Storefront
├─ data/store.db     # jen stará lokální SQLite pro db:migrate (gitignore)
└─ dist/ + dist-server/  # výstupy `npm run build`
```

## Design

Tokeny z Clenz dashboardu: plochy `#090a0d` / `#101114` / `#121317`, linky `#202329`, gradient `#6fa7ff → #3575e8`, Space Grotesk nadpisy + Inter text, zaoblené karty s inset highlightem, status pills, kompaktní tabulky. Žádný Tailwind ani jiný CSS framework.

## Ověřeno

- `npm run build` exit 0, `npm test` 13/13 proti `mongodb-memory-server` (prázdný start, demo seed, validace produktů, stock + restock/retry, licence + subscription + revoke při refundu, webhook HMAC/retry/content, lifecycle objednávky, příchozí hook s idempotencí, nastavení + platební metody, platební gateways Stripe/crypto, notifikace Discord/Telegram proti fake API serverům včetně low-stock a renewal reminderů, public storefront + Stripe PaymentIntent/webhook/sync proti fake Stripe API, persistence).
- Headless Brave CDP E2E průběžně proti dev serveru: delivery tok 28/28, Shoppex Recent orders + productId 12/12, Licenses/Subscriptions tabulky bez scrollu při 1447/1320 px, Settings gateways 7/7, Cards/Crypto metody 6/6, Settings bez Payment methods + gateways řídí New order 10/10, Notifications UI 6/6, storefront flow `/card` → `/checkout` → `/order/PLUG-…` → `/delivered/PLUG-…` 8/8.

## Nasazení na Vercel (storefront + Stripe + dashboard)

Projekt je připravený na jedno nasazení na Vercelu:

| URL | Co to je | Zdroj |
| --- | --- | --- |
| `/` | Boostsplug storefront (statické HTML/CSS/JS z `preview/`) | `preview/` → `dist/` |
| `/admin` | Admin dashboard (React + Vite, History API router s base `/admin/`) | `src/` → `dist/admin/` |
| `/api/*` | Express API (produkty, objednávky, Stripe, doručení, notifikace) jako serverless funkce (catch-all route) | `api/index.js` + rewrite `/api/:path*` → `/api` (předává původní cestu v `?__p=`) → `dist-server/` |
| `/img/*` | Obrázky dashboardu a produktů | `public/img/` → `dist/img/` |
| `/api/cron/reminders` | Cron pro renewal reminders (Vercel Cron) | `vercel.json` → `crons` |

Postup:

1. Nahraj repo na GitHub a importuj ho do Vercelu (framework: **Other**, build i output si Vercel vezme z `vercel.json`).
   `vercel.json` volá `npm run build:vercel`: zkontroluje typy (`tsc --noEmit`), přeloží server do `dist-server/`, postaví dashboard s `base=/admin/` do `dist/admin/`, zkopíruje `public/img` do `dist/img` a storefront z `preview/` do kořene `dist/`.
2. V **Project → Settings → Environment Variables** nastav:

   | Proměnná | Povinná | Význam |
   | --- | --- | --- |
   | `MONGODB_URI` | ano | MongoDB Atlas connection string (v Atlasu přidej `0.0.0.0/0` do Network Access, Vercel nemá fixní IP) |
   | `MONGODB_DB` | ne | název DB, výchozí `clenz_admin` |
   | `ADMIN_USER` + `ADMIN_PASSWORD` | ano | HTTP Basic ochrana admin API (`/api/*` kromě `public/`, `webhooks/`, `cron/`, `health`); bez nich je admin API otevřené. Dashboard se při prvním požadavku zeptá na přihlášení. |
   | `CRON_SECRET` | doporučeno | Vercel Cron posílá `Authorization: Bearer <CRON_SECRET>` na `/api/cron/reminders`; bez secretu endpoint vrací 503 (mimo Vercel) |
   | `PUBLIC_BASE_URL` | ne | veřejná URL pro Stripe return odkazy, jinak se vezme origin requestu |
   | `ORDER_WEBHOOK_SECRET` | ne | HMAC secret pro `POST /api/hooks/orders` |

   Šablona je v `.env.example`. Stripe klíče a crypto adresy **nejsou** env proměnné — nastavují se v dashboardu (viz níže).
3. Po deployi otevři `https://<projekt>.vercel.app/admin`:
   - **Settings → Payment gateways → Stripe**: zapnout, `publishable key` (`pk_live_…` / `pk_test_…`), `secret key` (`sk_…`), `webhook signing secret` (`whsec_…`).
   - Ve Stripe Dashboardu přidej webhook `https://<projekt>.vercel.app/api/webhooks/stripe`, event `payment_intent.succeeded`. (Storefront po potvrzení karty volá i `POST /api/public/orders/:code/sync`, takže objednávka projde i když webhook chvíli čeká.)
   - **Settings → Payment gateways → Crypto**: zapnout, povolit mince (LTC / SOL) a vyplnit adresy peněženek. Storefront zobrazí jen mince, které jsou v dashboardu zapnuté a mají adresu.
   - **Products → Add product**: produkty z dashboardu se načtou do storefrontu přes `GET /api/public/products` (název, cena, kategorie, popis, obrázek). U `stock pool` produktů přidej stock items, jinak checkout vrátí `out_of_stock`.
4. Hotovo — storefront na `/` prodává produkty z DB, karty jdou přes reálný Stripe (Payment Element inline, Apple Pay / Google Pay se v něm ukážou automaticky na podporovaných zařízeních), objednávky a doručený obsah vidíš v `/admin` (Orders, Overview, Customers, Licenses…).

Jak platby ve storefrontu fungují:

- **Karta**: po odškrtnutí všech podmínek se v kroku 2 vytvoří pending objednávka přes `POST /api/public/checkout` (více položek najednou, `pricing: 'storefront'`, promo kód) → server založí Stripe PaymentIntent na výslednou částku (cena + poplatek karty 0,40 € − promo 10 %), storefront namountuje Stripe Payment Element. Po `confirmPayment` se zavolá `/sync`, objednávka se označí `paid`, automaticky se doručí (stock pool / licence / webhook) a storefront přejde na delivery stránku s obsahem z DB.
- **Krypto**: po výběru mince a přijetí podmínek se založí pending objednávka (cena − 85 % crypto sleva − promo) a zobrazí se adresa peněženky z dashboardu (QR se ukáže jen pokud adresa odpovídá přibalenému vzorovému QR; jinak ikona mince) + částka. Storefront každé 3 s polluje `GET /api/public/orders/:code`; jakmile objednávku v dashboardu (**Orders → označit paid**, nebo napojený chain watcher přes `POST /api/hooks/orders`) označíš jako zaplacenou, storefront blikne zeleně, přejde na delivery a ukáže doručený obsah.
- **Ceny**: `pricing: 'storefront'` počítá stejně jako preview (krypto sleva 85 %, promo `BOOSTSPLUG10` −10 %, poplatek karty 0,40 €). Bez tohoto pole (starší API volání) platí `total = subtotal`.
- **Mimo Vercel / bez API**: když storefront otevřeš jako `file://` nebo API neodpovídá, běží dál v původním mock režimu (simulované karty, krypto timer, lokální objednávky v localStorage).

Lokální test s reálným API:

```powershell
# terminál 1 – API na 8787 (Mongo Atlas nebo lokální Mongo)
$env:MONGODB_URI = 'mongodb+srv://...'; $env:MONGODB_DB = 'clenz_admin'
npm run dev:api

# terminál 2 – storefront na 4180 s proxy /api -> 8787
npm run dev:store      # http://127.0.0.1:4180

# dashboard (Vite) na 5173 s proxy /api -> 8787
npm run dev:web        # http://127.0.0.1:5173
```

Poznámky:

- Discord přihlášení v storefrontu je zatím mock profil (jméno/e-mail z `preview/app.js`); objednávka posílá `customerName`, `customerEmail` a `customerDiscordId` do API. Pro reálné Discord OAuth je potřeba doplnit OAuth flow (server zatím nemá Discord login endpoint).
- Admin API je chráněné Basic auth, pokud je nastavíš `ADMIN_USER`/`ADMIN_PASSWORD`; veřejné (`/api/public/*`, `/api/webhooks/*`, `/api/cron/*`) zůstávají bez Basic auth (webhook má Stripe podpis, cron `CRON_SECRET`).
- Vercel Hobby dovoluje cron jen 1× denně; plán `0 6 * * *` v `vercel.json` jde změnit (na Pro častěji). Reminder logika je idempotentní.
- `api/index.js` cachuje připojení k MongoDB mezi invokacemi (cold start = `openDb()` + `createApp()`), takže teplé requesty neznovu neotevírají klienta.
- Po změnách v `vercel.json` nebo funkcích je potřeba nový deploy; statické soubory `dist/` se staví při každém deployi.
### Checkout URL `/checkout/<order_id>` + 15minutové platební okno

- Po odškrtnutí podmínek a založení pending objednávky (karta nebo krypto) se URL přepne na **`/checkout/PLUG-XXXXX-XXXXX`** (Vercel rewrite `/checkout/:orderId` → `/index.html`, `<base href="/">` se na http(s) doplní, aby fungovaly relativní assety i na vnořené cestě).
- V platební sekci je viditelný **countdown 15:00** (`#pay-timer-bar`, žlutý, pod 2 minuty červený) podle `expiresAt` z API (createdAt + 15 min).
- Po vypršení: klient zavolá `POST /api/public/orders/:code/cancel`, zobrazí „Payment window expired" a tlačítko **Start a new order**; server zároveň pending objednávky po 15 min lazy-maže (GET/SYNC public order vrací 410 `order_expired`, `POST /api/public/checkout` je purgeuje před vytvořením nové, `GET /api/cron/reminders` purgeuje při cronu) a ruší jejich Stripe PaymentIntent.
- Zavření tabu/okna: stav objednávky (kód, košík, metoda, mince, potvrzení) se ukládá do `localStorage` (`boostsplug_preview_checkout_v1`); po znovuotevření `/checkout/<order_id>` se pending objednávka obnoví (karta znovu namountuje Card Elements se stejným PaymentIntentem, krypto znovu zobrazí instrukce a pokračuje v pollingu) — nevytváří se duplicitní objednávka. Po 15 min už stránka ukáže expired stav.
- Změna metody / mince / promo / kroku zpět pending objednávku na serveru zruší (`cancel`) a uklidí URL, timer i snapshot.
- Nové endpointy: `POST /api/public/orders/:code/cancel` (smaže jen pending objednávku + zruší PI, paid vrací 409); `GET /api/public/orders/:code` a `/sync` vrací 410 `order_expired` pro propadlé pending objednávky a mažou je. `PublicOrder.expiresAt` (ISO) je součástí odpovědi.