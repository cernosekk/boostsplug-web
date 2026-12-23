# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Buyers of Discord boosts, Nitro, accounts, licenses and tools who land on the Clenz Store storefront and check out in a dark browser session, usually on desktop or mobile after picking a product from the shop. The checkout is a static preview opened in the browser before wiring it to the live API.

## Product Purpose

Sell digital goods and deliver them automatically after payment. Checkout collects the buyer's details, takes payment (crypto or card) and leads to an instant delivery page with the order code and delivered content. Success means the buyer finishes payment without confusion and sees the delivered content immediately.

## Positioning

Own delivery engine, instant automatic fulfilment, 10+ payment methods and an 85% crypto discount; real Discord vouches shown as social proof instead of generic ratings.

## Operating Context

Static preview in `preview/` (vanilla HTML/CSS/JS, hash routing `#/`, `#/cart`, `#/checkout`, `#/delivery/…`), opened directly via `file://`. Test/mock mode only: no real payments. Customer details, cart, promo and orders persist in `localStorage`. Live deployment target is a Windows VPS with the Express + MongoDB admin/storefront in `server/`.

## Capabilities and Constraints

- Two checkout steps: 1. Details (full name, email, optional Discord ID / Telegram chat ID, country) → 2. Payment (crypto with 15 coins / card with test formatting / Apple Pay / Google Pay / Cash App / PayPal placeholders).
- Pricing: crypto discount 85% off subtotal, card fee +€0.40, alt fee +€0.20, promo `CLENZ10` −10%.
- Clenz-style confirmations before paying: TOS/refund consent, boost rules when a boost item is in the cart, Discord username confirmation when a Discord account is linked.
- Mock "Connect Discord" link fills name, email and Discord ID automatically from the linked profile.
- Steps indicator: `1. DETAILS - 2. PAYMENT - 3. DELIVERY` with icons.
- UI copy is English; the owner communicates in Czech.
- No third-party delivery services. Payments: Cards = Stripe (live later), Crypto = direct.

## Brand Commitments

Clenz Store, dark theme, brand blue (`#6fa7ff → #3575e8`), neutral gray surfaces (`#121317 → #0d0e11`, inputs `#16181c`), green crypto accents, Manrope (headings) + Inter (body). Clenz background: `#07080a` with faint 64px grid and soft blue glow (`clenz-boostsplug/src/nd.css` + `clean.css`). No invented testimonials or statistics.

## Evidence on Hand

- Real vouches: `clenz-boostsplug/src/data/reviews.ts` (26 Discord #vouches, all 5★); four avatar images copied to `preview/assets/vouches/`.
- Product data and mock delivery content in `preview/app.js`.
- Reference Clenz sources: `C:\Users\kwert\Downloads\clenz-boostsplug` (checkout confirmations in `src/pages/Checkout.tsx`).
- Project notebook: `PROJECT_MEMORY.md`.

## Product Principles

- Instant, frictionless checkout: few steps, prefilled details, clear price breakdown.
- Trust through real proof (real vouches, buyer protection, encrypted payment).
- Clenz identity: dark, blue-accented, neutral gray surfaces, subtle motion.
- Preview stays test-only and self-contained (works offline from `file://`).

## Accessibility & Inclusion

Keyboard-focusable controls with visible focus states, native checkbox inputs behind custom boxes, real labels on form fields, `aria-hidden` on decorative layers.
