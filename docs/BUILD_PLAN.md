# ZK Premier Dairies — Build Plan for Cursor

**Project:** WhatsApp-First Milk Subscription & Delivery Platform
**Client:** ZK Premier Dairies, Lahore (signatory: Hassan Irtaza, Director)
**Vendor:** Leen & Sheen Design Studio (signatory: Hassan Ahmed Chaudhry, CEO)
**Source of truth:** the signed Statement of Work (SOW). If this plan and the SOW disagree, the SOW wins.

> **Internal document. Do not share with the client.** It contains our architecture and build methods, which are confidential under SOW Part C, clause 8.

---

## 0. How to use this plan with Cursor

1. Create an empty repo and copy this file to `docs/BUILD_PLAN.md`. Copy `project.mdc` to `.cursor/rules/project.mdc`.
2. Work **one step at a time, in order**. Each step has:
   - **Goal**: what the step delivers
   - **Cursor prompt**: paste it into Cursor Agent (it already points Cursor at this file)
   - **Done when**: acceptance checks. Don't start the next step until all of them pass.
3. After each step: run `pnpm lint && pnpm typecheck && pnpm test`, then commit to a branch named `step-XX-short-name` and merge.
4. Keep `docs/PROGRESS.md` up to date (Cursor creates it in step 1.1). Start each Cursor session with:
   *"Read docs/BUILD_PLAN.md, docs/PROGRESS.md and .cursor/rules/project.mdc, then do Step X.Y."*
5. Never let Cursor skip tests or mark a step done without running the checks.

---

## 1. Decisions to confirm before Day 1

These choices change code. The defaults below are what this plan assumes. If any changes, update this file first.

| # | Decision | Default in this plan | Who confirms |
|---|----------|----------------------|--------------|
| D1 | WhatsApp provider | **Confirmed:** Meta WhatsApp Cloud API directly (still behind an adapter) | Done. Client provides number + Meta Business verification |
| D2 | SMS/OTP provider | Pakistani SMS gateway behind an adapter; console logger in dev | Us |
| D3 | Maps and route optimisation | Google Maps Platform (Geocoding, Maps SDK, Routes / Route Optimization) behind an adapter | Us |
| D4 | Card payments | A Pakistani hosted-checkout gateway (no card data touches our servers) | Client's bank / merchant |
| D5 | JazzCash and Easypaisa | Merchant accounts in the client's name; hosted checkout + server-side status inquiry | Client |
| D6 | Hosting | **Confirmed:** our own server. Docker Compose with separate staging and production stacks, PostgreSQL and Redis in containers, MinIO for files, nginx + TLS, nightly backups copied off the server | Done |
| D7 | Delivery days | Daily delivery, morning and evening slots, configurable per zone | Client |
| D8 | Billing cycle | Weekly invoice in arrears (Phase 1); prepaid wallet deduction per delivery (Phase 2) | Client |
| D9 | Customer-facing language | English and Urdu (and Roman Urdu keywords on WhatsApp). This is the language customers and staff see, not the programming language | Client |

---

## 2. Tech stack

Everything is TypeScript in a single monorepo.

| Layer | Choice |
|-------|--------|
| Monorepo | pnpm workspaces + Turborepo |
| API | NestJS (REST + webhooks), class-validator DTOs, OpenAPI via `@nestjs/swagger` |
| Database | PostgreSQL 16 + Prisma ORM |
| Jobs and scheduling | Redis + BullMQ (billing runs, reminders, message sends, reconciliation) |
| Admin dashboard | Next.js (App Router) + Tailwind + shadcn/ui + TanStack Query + TanStack Table |
| Customer app (Phase 2) | Expo (React Native) + Expo Router; iOS, Android and web from one codebase |
| Rider app (Phase 2) | Expo (React Native), Android; offline store with SQLite + a sync queue |
| Auth | Phone OTP for customers and riders; email + password + optional TOTP for staff; JWT access + rotating refresh tokens |
| Files | S3-compatible storage with signed URLs (payment proofs, proof-of-delivery photos, exports) |
| Push | Expo Notifications (FCM / APNs) |
| PDFs and exports | Server-side PDF generation for invoices and statements; CSV/XLSX exports |
| Observability | Structured JSON logs (pino), Sentry for errors, uptime monitor on `/health` |
| CI | GitHub Actions: lint, typecheck, test, build, Docker image |
| Testing | Vitest/Jest for unit tests, Supertest for API, Playwright for the dashboard, Maestro for the mobile apps |

### Repo layout

```
/apps
  /api            NestJS backend (all business logic)
  /admin          Next.js admin and operations dashboard
  /customer       Expo customer app (Phase 2)
  /rider          Expo rider app (Phase 2)
/packages
  /db             Prisma schema, migrations, seed
  /shared         Shared types, zod schemas, constants, money and date utils
  /ui             Shared dashboard components
  /i18n           English + Urdu strings
  /config         eslint, tsconfig, prettier presets
/infra            docker-compose (dev), Dockerfiles, deploy scripts, nginx
/docs             BUILD_PLAN.md, PROGRESS.md, API.md, RUNBOOK.md, manuals/
```

### Non-negotiable rules (also in project.mdc)

- **Money** is stored as integer paisa (`BigInt`/`Int`), never floats. Format only at the edge.
- **Time zone** is `Asia/Karachi` for all business dates. Store timestamps in UTC; store delivery dates as plain `date`.
- **All external services sit behind adapters** (`WhatsAppProvider`, `SmsProvider`, `MapsProvider`, `PaymentGateway`, `StorageProvider`, `PushProvider`), each with a fake implementation used in tests and dev.
- **Every write by staff is audit-logged** (who, what, before, after, when, IP).
- **Webhooks are verified** (signature or hash) and **idempotent** (store the provider event ID and ignore repeats).
- **The wallet is a ledger.** The balance is the sum of entries; entries are never edited or deleted, only reversed.
- **No secrets in code.** Use `.env` files validated at boot with zod.

---

## 3. Core data model

Cursor builds this in Step 1.2 (Phase 1 tables) and Step 2.2 (Phase 2 tables). Names are a guide; keep relations and constraints.

**Phase 1**
- `User` (staff), `Role`, `Permission`, `UserRole`: role-based access
- `Customer`: name, phone (unique, E.164), whatsappOptIn, language, status
- `Address`: customerId, label, text, lat/lng, zoneId, instructions
- `Zone`: name, polygon (GeoJSON), active, slots offered
- `Product`: name, unit (pouch size), price, active
- `Subscription`: customerId, addressId, productId, qtyPerDay, slot (MORNING/EVENING), startDate, status (ACTIVE/PAUSED/CANCELLED)
- `SubscriptionChange`: history of qty, slot and status changes (source: WHATSAPP/ADMIN/APP)
- `Pause`: subscriptionId, fromDate, toDate (inclusive), reason
- `Delivery`: one row per subscription per date per slot; qty, status (SCHEDULED/OUT/DELIVERED/FAILED/SKIPPED/MISSED), riderId, routeId, failureReason
- `Rider`: name, phone, zones, active
- `Route` and `RouteStop`: date, slot, riderId, ordered stops
- `Manifest`: route snapshot for printing or sending to the rider
- `InventoryBatch`: date, product, qtyIn, source, expiry, coldChainLogs
- `ColdChainLog`: batchId or location, temperature, recordedAt, recordedBy
- `StockMovement`: IN / OUT_TO_ROUTE / RETURN / WASTE
- `Invoice` and `InvoiceLine`: weekly invoice per customer
- `Payment`: method (CASH/BANK_TRANSFER/…), amount, reference, status, proofFileId
- `CashCollection`: riderId, date, amount, linked payments
- `ReconciliationDay`: date, expected vs. collected per rider, variance, closedBy
- `Ticket`, `TicketMessage`: complaint and support tickets, status, assignee, SLA
- `Conversation`, `Message`: WhatsApp thread log (inbound and outbound), handoffState (BOT/HUMAN)
- `MessageTemplate`: approved WhatsApp template names, language, variables
- `AuditLog`
- `Setting`: key/value configuration (cut-off times, reminder schedule and so on)

**Phase 2 (added)**
- `Wallet`: customerId, minBalance, creditLimit, autoTopUp settings, status
- `LedgerEntry`: walletId, amount (+/−), type (TOPUP/DELIVERY_CHARGE/ORDER_CHARGE/CREDIT/REFUND/PROMO/REFERRAL/CASHBACK/LOYALTY/DEPOSIT/ADJUSTMENT/REVERSAL), refType + refId, createdBy, approvalId
- `TopUp`: gateway, amount, status, gatewayRef, raw callback
- `Refund`, `Approval`: maker-checker for adjustments and refunds
- `PromoCode`, `PromoRedemption`, `Referral`, `LoyaltyRule`
- `Deposit`: security deposits
- `Order` and `OrderLine`: one-time add-on orders
- `ProofOfDelivery`: deliveryId, type (PHOTO/SIGNATURE/OTP), fileId, otp, geo
- `RiderShift`, `RiderLocation` (GPS pings), `RiderDevice` (device binding)
- `Rating`: per delivery
- `DeviceToken`, `Notification`, `Campaign`, `Segment`
- `GatewaySettlement`: imported settlement lines used for reconciliation
- `DataRequest`: customer data export and deletion requests

---

# PHASE 1 — ZK Business Management System (30 days)

SOW Phase 1 deliverables: WhatsApp registration (Flows), zone check and subscriptions, subscription self-service on WhatsApp, customer messaging, complaints with human hand-off, dispatch and rider manifests, basic cold-chain inventory, weekly billing, cash collection and daily reconciliation, reporting, audit logs, role-based access, cloud hosting, UAT and training.

## Stage 1: Discovery and design (Days 1–4)

### Step 1.1: Monorepo scaffold
**Goal:** a working monorepo with the API, the admin dashboard and the shared packages, running locally with one command.

**Cursor prompt:**
> Read docs/BUILD_PLAN.md sections 2 and 3. Scaffold the monorepo exactly as described in "Repo layout": pnpm workspaces, Turborepo, apps/api (NestJS), apps/admin (Next.js App Router + Tailwind + shadcn/ui), packages/db (Prisma), packages/shared, packages/ui, packages/i18n, packages/config. Add infra/docker-compose.yml with Postgres 16, Redis 7 and MinIO. Add root scripts: dev, build, lint, typecheck, test, db:migrate, db:seed. Add env validation with zod in apps/api (fail fast on boot). Add a GET /health endpoint that checks the DB and Redis. Add GitHub Actions CI running lint, typecheck, test and build. Create docs/PROGRESS.md with a checklist of every step in BUILD_PLAN.md. Do not build features yet.

**Done when:** `docker compose up` + `pnpm dev` starts the API and the dashboard; `/health` returns OK; CI is green.

### Step 1.2: Phase 1 database schema
**Goal:** every Phase 1 table from section 3, with migrations and seed data.

**Cursor prompt:**
> Implement the Phase 1 data model from BUILD_PLAN.md section 3 in packages/db/prisma/schema.prisma. Money is Int paisa. Delivery dates use @db.Date. Add the indexes needed for: deliveries by (date, slot, zoneId), subscriptions by customer, messages by conversation, audit logs by entity. Add unique constraints: customer phone; delivery (subscriptionId, date, slot); provider message ID. Write a seed script with 3 zones in Lahore (simple polygons), 2 products (e.g. 1L and 0.5L pouch), 3 riders, 30 customers with subscriptions, and one admin user per role. Generate the first migration.

**Done when:** migration applies cleanly on an empty DB; the seed runs twice without errors (idempotent).

### Step 1.3: Auth, roles and audit log
**Goal:** staff login, role-based access and audit logging on every write.

**Cursor prompt:**
> In apps/api build staff authentication: email + password (argon2), JWT access token (15 min) and rotating refresh token (httpOnly cookie for the dashboard), optional TOTP 2FA, lockout after 5 failed attempts. Roles: SUPER_ADMIN, OPS_MANAGER, DISPATCHER, BILLING, SUPPORT_AGENT, VIEWER, with a permission matrix in packages/shared. Add a @RequirePermission() guard. Add a global interceptor that writes an AuditLog row (actor, action, entity, entityId, before, after, ip, userAgent) for every POST/PUT/PATCH/DELETE. In apps/admin build the login page, the session handling, a role-aware sidebar layout and a users and roles management screen. Write tests for the guard and the audit interceptor.

**Done when:** each role sees only its own menu and endpoints (403 otherwise); every write appears in the audit log screen.

### Step 1.4: Adapters and design system
**Goal:** pluggable external services and a consistent dashboard look.

**Cursor prompt:**
> Create provider interfaces in apps/api/src/providers: WhatsAppProvider, SmsProvider, MapsProvider, StorageProvider, each with a Fake implementation (logs to console and stores in memory) and a real implementation stubbed to throw "not configured". Select the implementation from env. In packages/ui set up the dashboard design tokens (primary purple #9333EA, neutral greys), a DataTable component (server-side pagination, sorting, filters, CSV export), form components, a date-range picker, status badges and an empty state. Add packages/i18n with en and ur JSON files and a t() helper; the dashboard supports RTL when Urdu is selected.

**Done when:** the API boots with fake providers and no external accounts; the DataTable demo page works.

## Stage 2: WhatsApp registration, subscriptions, dispatch and CRM (Days 5–14)

### Step 2.1: WhatsApp Cloud API integration
**Goal:** send and receive WhatsApp messages reliably.

**Cursor prompt:**
> Implement the real WhatsAppProvider for the Meta WhatsApp Cloud API. Webhook: GET verification (hub.mode, hub.verify_token, hub.challenge) and POST handler that verifies the X-Hub-Signature-256 HMAC using the app secret on the raw body. Persist every inbound message and status update (sent, delivered, read, failed) into Conversation and Message, deduplicated by the WhatsApp message ID. Queue outbound sends through BullMQ with retries and rate limiting. Support text, interactive buttons, interactive lists, template messages (with variables) and Flow messages. Enforce the 24-hour customer service window: outside it, only approved templates may be sent; throw a clear error otherwise. Add a MessageTemplate admin screen to record approved template names and variables. Tests: signature check, dedupe, 24-hour rule.

**Done when:** a message sent to the test number appears in the DB; a reply goes out; replayed webhooks create no duplicates.

### Step 2.2: WhatsApp registration via Flows, plus zone check
**Goal:** a customer registers inside WhatsApp with no manual re-entry, and gets an automatic zone check and subscription.

**Cursor prompt:**
> Build the registration journey. When an unknown number messages us, reply with a welcome and a WhatsApp Flow "Register". Write the Flow JSON in apps/api/src/whatsapp/flows/register.json: screens for name, address text, area, location pin request, product, quantity per day, slot (morning/evening) and start date (not earlier than the next valid cut-off). Implement the Flow data-exchange endpoint with the required request decryption and response encryption (RSA private key + AES-GCM), and handle the final nfm_reply in the webhook. On submit: geocode the address (or use the pin), run a point-in-polygon zone check, and then either (a) create Customer, Address, Subscription and the first Delivery rows and send a confirmation summary, or (b) if out of zone, save the lead with status OUT_OF_ZONE and send a polite "not yet in your area" message. Store the full Flow response for audit. Tests for the zone check, cut-off logic and both outcomes.

**Done when:** a new number registers end to end on the test number and appears in the dashboard with an active subscription; an out-of-zone address creates a lead instead.

### Step 2.3: Subscription self-service on WhatsApp
**Goal:** pause, resume, quantity change, slot change and missed-delivery requests, all from WhatsApp.

**Cursor prompt:**
> Build a WhatsApp menu (interactive list) for registered customers: Pause, Resume, Change quantity, Change slot, Report missed delivery, My invoice, Talk to support. Each action uses buttons or a small Flow, validates against the cut-off time (Setting: e.g. 9 pm for next-morning changes), updates the Subscription, writes SubscriptionChange (source WHATSAPP), regenerates affected future Delivery rows, and confirms back with the effective date. "Report missed delivery" asks for the date, marks the delivery MISSED_REPORTED and opens a Ticket. Handle free-text with simple keyword intents (English + Roman Urdu: "band", "ruk", "kal nahi", "doodh nahi aya") and fall back to the menu. Tests for every action, including cut-off edge cases at midnight Karachi time.

**Done when:** every action works on the test number, shows in the subscription history and changes the next manifest correctly.

### Step 2.4: Delivery schedule generator
**Goal:** a reliable daily list of who gets what.

**Cursor prompt:**
> Build a scheduler job that runs nightly (Asia/Karachi) and generates Delivery rows for the next 7 days from active subscriptions, respecting pauses, holidays (Setting: holiday dates), zone slot availability and cancellations. It must be idempotent (upsert on the unique key) and must not overwrite deliveries that are already OUT, DELIVERED or FAILED. Add an admin screen to view and edit deliveries by date, slot, zone and rider, and to mark holidays. Tests for pause overlaps, holidays and idempotency.

**Done when:** running the job twice gives the same result; pausing in WhatsApp removes those dates from the schedule.

### Step 2.5: Dispatch dashboard and rider manifests
**Goal:** dispatchers assign deliveries to riders and print or send manifests.

**Cursor prompt:**
> Build the dispatch module. Dispatch board for a selected date and slot: deliveries grouped by zone, a total pouch count per product, drag-and-drop assignment to riders, and auto-assignment by rider zone. Generate Route and RouteStop with stop order (use MapsProvider route optimisation when configured; otherwise nearest-neighbour from the depot). Manifest per rider: printable PDF plus a WhatsApp message to the rider with the stop list (name, address, instructions, qty, map link) and the load-out total. After the run, dispatchers mark each stop DELIVERED or FAILED with a reason (riders have no app in Phase 1). Tests for the totals and the route ordering fallback.

**Done when:** a dispatcher can go from schedule to printed manifests in under 5 minutes for 300 deliveries; totals match the schedule.

### Step 2.6: Basic cold-chain inventory
**Goal:** know stock in, stock out and temperature.

**Cursor prompt:**
> Build inventory: InventoryBatch receiving (date, product, quantity, expiry, supplier/source), StockMovement for load-out to routes (auto-created from manifests), returns and waste, and ColdChainLog entries (temperature readings with location and time). Dashboard: stock on hand per product, today's load-out vs. stock, batches near expiry, and an alert when a temperature reading is outside the configured range (Setting: min/max °C). Tests for stock balance calculations.

**Done when:** stock on hand = received − loaded out + returned − waste, for any date.

### Step 2.7: CRM, complaints and human hand-off
**Goal:** one place to see each customer and handle every complaint.

**Cursor prompt:**
> Build the CRM in apps/admin: customer list with search and filters (zone, status, slot, balance due), customer profile (details, addresses, subscriptions and history, deliveries, invoices, payments, tickets, WhatsApp conversation). Tickets: created from WhatsApp complaints or manually; category, priority, assignee, status, SLA timer, internal notes. Human hand-off: a "Talk to support" request or keyword sets the conversation to HUMAN, notifies agents in the dashboard, and lets an agent reply to the customer from a WhatsApp inbox view (inside the 24-hour window; template picker outside it). A "Return to bot" button. Tests for hand-off state changes.

**Done when:** a complaint on WhatsApp becomes a ticket, an agent replies from the dashboard, and the customer receives it.

## Stage 3: Billing, reconciliation and reports (Days 15–22)

### Step 3.1: Weekly recurring billing and invoices
**Goal:** accurate weekly invoices.

**Cursor prompt:**
> Build billing. A weekly BullMQ job (Setting: billing day, default Monday 6 am Karachi) creates an Invoice per customer for the previous week: one line per DELIVERED delivery (qty × product price at delivery time), plus adjustments (manual credits and debits with a reason and approval), and carries forward the unpaid balance. Missed or failed deliveries are not billed. Generate a PDF invoice, store it, and send it on WhatsApp with an approved template. Invoices are immutable once issued; corrections are credit notes. Tests: price changes mid-week, pauses, missed deliveries, carry-forward.

**Done when:** invoice totals match delivered quantities exactly for the seed data; re-running the job does not duplicate invoices.

### Step 3.2: Payments, reminders and cash collection
**Goal:** record every rupee and chase what is unpaid.

**Cursor prompt:**
> Build payments: record CASH (by rider and date), BANK_TRANSFER (with proof image uploaded by staff or sent by the customer on WhatsApp, auto-attached to the conversation) and OTHER. Allocate payments to the oldest invoices first. Payment reminders: scheduled WhatsApp templates at configurable days after the invoice (e.g. +2, +5, +7) and a weekly statement to customers with a balance. Customer WhatsApp option "My invoice" returns the latest invoice and balance. Riders' cash: CashCollection per rider per day. Tests for allocation and reminder scheduling.

**Done when:** a customer's balance is correct after partial payments; reminders stop once paid.

### Step 3.3: Daily reconciliation
**Goal:** close every day with no unexplained cash.

**Cursor prompt:**
> Build daily reconciliation per date: for each rider, expected cash (from cash-paying customers' deliveries and invoices due), recorded collections, and handed-over cash; variance shown and must be explained (reason + note) before the day can be closed. Also reconcile stock: loaded out vs. delivered vs. returned. Closed days are locked (edits only by OPS_MANAGER with an audit reason). Tests for variance and locking.

**Done when:** a day with a variance cannot be closed without a reason; closed days are read-only.

### Step 3.4: Reporting
**Goal:** the basic reports in the SOW.

**Cursor prompt:**
> Build a reports section: daily deliveries (delivered/failed/missed by zone, slot and rider), active/paused/new/cancelled subscribers, revenue invoiced vs. collected, outstanding balances (aging 0–7, 8–14, 15–30, 30+ days), cash reconciliation history, stock and wastage, and ticket volume and resolution time. Each report has date filters and CSV/XLSX export. A home dashboard with today's key numbers. Use SQL views or efficient Prisma queries; every report must load in under 2 seconds on 10,000 customers of seeded data.

**Done when:** report numbers match direct DB queries on the seed data.

## Stage 4: UAT and live demo on a test number (Days 23–27)

### Step 4.1: Hardening and staging deploy
**Cursor prompt:**
> Prepare staging: production Dockerfiles for api and admin, nginx with TLS, a deploy script for our own server (Docker Compose, separate staging and production stacks), PostgreSQL and Redis containers with persistent volumes, MinIO for files, daily automated DB and file backups copied off the server, with a tested restore script, Sentry, an uptime check on /health, and log rotation. Add rate limiting on auth and webhook endpoints, helmet headers and CORS allow-lists. Write docs/RUNBOOK.md (deploy, rollback, restore, rotate secrets, common incidents). Seed staging with realistic demo data.

### Step 4.2: Test pass
**Cursor prompt:**
> Write Playwright tests for the dashboard critical paths (login per role, dispatch, invoice run, payment entry, reconciliation close, ticket hand-off) and API e2e tests for the WhatsApp journeys using recorded webhook payloads. Generate a UAT checklist in docs/UAT_PHASE1.md that maps every SOW Phase 1 deliverable to test steps and expected results.

**Done when:** all tests are green; the client walks through UAT_PHASE1.md on the test number; issues are fixed and the client signs off UAT in writing (SOW Part C clause 3).

## Stage 5: Training and pilot launch (Days 28–30)

### Step 5.1: Go-live
- Connect the client's production WhatsApp number (verified Meta Business) and submit all message templates for approval **at least a week before** go-live.
- Import the client's existing customers and subscriptions (CSV importer with validation report: Cursor prompt: *"Build a CSV import for customers, addresses and subscriptions with dry-run, a row-level error report, and zone assignment."*).
- Train each role using `docs/manuals/` (Cursor: *"Write short role-based manuals for admin, dispatcher, billing and support in docs/manuals, with screenshots placeholders."*).
- Pilot with one zone for 2–3 days, then open all zones.
- **Phase 1 go-live date = start of the PKR 35,000/month plan.** Record it.

---

# PHASE 2 — ZK Mobile Apps, Wallet & Operations Suite (30 days)

Starts after Phase 1 is delivered and the Phase 2 advance is received. Builds on the same API and database.

## Stage 1: Discovery, UX and app design (Days 1–5)

### Step 6.1: Mobile scaffolds and customer auth
**Cursor prompt:**
> Add apps/customer (Expo + Expo Router, iOS, Android and web) and apps/rider (Expo, Android). Share packages/shared and packages/i18n; add a mobile UI kit (brand purple, Urdu RTL support, large readable fonts). Customer auth: phone + SMS OTP via SmsProvider (6 digits, 5-minute expiry, 5 attempts, resend cooldown, rate-limited per phone and IP), JWT + refresh token stored in SecureStore. Existing WhatsApp customers log in with the same phone and see their data. Include in-app account deletion (required by Apple) that creates a DataRequest. Configure EAS builds for dev, staging and production with separate bundle IDs.

### Step 6.2: Phase 2 database schema
**Cursor prompt:**
> Add the Phase 2 tables from BUILD_PLAN.md section 3 with migrations. Wallet balance must be derived from LedgerEntry (keep a cached balance column updated in the same DB transaction with SELECT … FOR UPDATE on the wallet row). Add a DB constraint so ledger entries can't be updated or deleted (trigger), only reversed. Migrate every existing Phase 1 customer: create a wallet and import any unpaid invoice balance as an opening ledger entry.

## Stage 2: Customer app, wallet and payments (Days 6–15)

### Step 7.1: Wallet engine
**Cursor prompt:**
> Build the wallet service in apps/api: credit(), debit(), reverse(), all inside one DB transaction with an idempotency key. Rules: per-delivery automatic deduction when a delivery is marked DELIVERED (and for add-on orders when confirmed); configurable minimum balance per customer or zone; low-balance alerts (push + WhatsApp) at a threshold; grace period, then auto-pause the subscription at zero (or at the credit limit for pay-later customers) and auto-resume after top-up; automatic credit for missed, failed or short deliveries; optional auto top-up reminder; security deposits as a separate entry type. Write exhaustive tests including concurrency (two debits at once must never overdraw).

### Step 7.2: Payment gateways
**Cursor prompt:**
> Implement PaymentGateway adapters for JazzCash, Easypaisa and the card gateway, using each provider's hosted checkout (no card data on our servers). Flow: create TopUp (PENDING) → redirect to hosted page → handle callback/IPN → verify the provider's secure hash → confirm with the provider's server-side status inquiry API → credit the wallet once (idempotent on gatewayRef). Handle timeouts with a reconciliation job that re-checks PENDING top-ups. Bank transfer: customer uploads proof in the app → staff verifies → wallet credited. Store raw callbacks. Sandbox credentials only in staging. Tests with recorded callbacks, bad hashes and duplicate callbacks.

### Step 7.3: Promotions, referrals and loyalty
**Cursor prompt:**
> Build PromoCode (percentage or fixed, min top-up, per-user and total limits, validity dates, first-top-up only option), referral rewards (both sides credited after the referee's first paid delivery), cashback on top-ups, and loyalty credits by rules (e.g. every N deliveries). All rewards post ledger entries. Add fraud checks: same device or phone reuse, refund-after-promo patterns, velocity limits; flagged cases go to an admin review queue.

### Step 7.4: Customer app screens
**Cursor prompt:**
> Build the customer app: onboarding, home (today's delivery status, wallet balance, quick actions), addresses (multiple, map pin, serviceability check, instructions), subscriptions (multiple per household and address; quantity, slot, start date; skip, pause, resume, vacation mode), calendar of upcoming and past deliveries, product catalogue and one-time add-on orders (for a chosen date, charged to the wallet), wallet (balance, top-up with all methods, auto top-up, transactions, downloadable statements, PIN or biometric confirmation for payments), live rider tracking and ETA on delivery day, proof-of-delivery view, rating and feedback per delivery, invoices and statements, support tickets with status and in-app chat (shared inbox with WhatsApp in the dashboard), profile, family contacts, notification preferences, language switch (English/Urdu). Offline-tolerant reads with cached data. Web build must be responsive.

## Stage 3: Rider app, operations console and notifications (Days 16–22)

### Step 8.1: Rider app
**Cursor prompt:**
> Build the rider app: phone OTP login with device binding (admin approves new devices), shift start/end and check-in, today's route with stop order and navigation links, load-out checklist (confirm counts per product before leaving), stop detail (customer, address, instructions, qty), proof of delivery (photo, signature or customer OTP), failed-delivery reasons and re-attempt flow, cash collection and cash-to-wallet top-ups (with receipt to the customer by WhatsApp/push), masked customer calling via the number masking provider (adapter), offline mode: all actions queue in SQLite and sync automatically with conflict rules, GPS tracking every 30–60 s while on shift (foreground service with a clear notification), daily cash handover, performance summary, and issue/emergency reporting. Include the Google Play prominent disclosure for location before asking permission.

### Step 8.2: Operations and admin console additions
**Cursor prompt:**
> Extend apps/admin: wallet console (search wallets, balances, ledger, manual adjustments and refunds with maker-checker approval and audit trail), gateway reconciliation (import settlement files, match to TopUps, flag mismatches), refunds and disputes, promo/referral/cashback/pricing management, product catalogue and stock for add-on items, zones (draw polygons on a map) and delivery slots, live rider map with delivery progress board, rider management (onboarding, devices, shifts, routes, payouts), customer 360 view including wallet and app activity, customer segments, staff roles by team and branch, bulk import and export.

### Step 8.3: Notifications and engagement
**Cursor prompt:**
> Build a notification service that picks the channel (push, SMS, WhatsApp template) per event and customer preference, with templates per language. Events: order and delivery updates, wallet and payment alerts, low balance, reminders. Campaigns: schedule a message to a segment; win-back for paused or inactive customers; referral promotion. Respect opt-in/opt-out per channel and quiet hours. Log every send with status.

## Stage 4: Reports, security and quality assurance (Days 23–27)

### Step 9.1: Reporting and analytics
**Cursor prompt:**
> Add reports: wallet balances, top-ups by method, credits and refunds; subscriber growth, churn and retention cohorts; area-wise and slot-wise demand; rider performance (on-time rate, completed stops, ratings, delivery time); product and add-on sales; collections and outstanding balances. Excel and PDF export.

### Step 9.2: Security, privacy and reliability
**Cursor prompt:**
> Security pass: encrypt sensitive columns (phone, address, payment refs) at rest with application-level encryption keys from env; TLS everywhere; device and session management screens (revoke sessions/devices); fraud checks on top-ups, refunds and promo codes; customer data export and deletion workflow (DataRequest) with admin approval; dependency and secret scanning in CI; OWASP top-10 review of all endpoints (authz on every route, IDOR checks: a customer or rider can only access their own records). Verify backups restore; add disaster recovery steps to RUNBOOK.md.

### Step 9.3: Quality assurance
**Cursor prompt:**
> Write Maestro flows for the customer and rider apps (login, subscribe, top-up in sandbox, add-on order, track, rate; rider: shift, load-out, deliver with POD, fail, offline then sync, cash handover). Load test the API (k6) for peak morning: 100 riders syncing + 5,000 customers opening the app within 30 minutes. Device test matrix: low-end Android (Android 10+, 2–3 GB RAM), recent Android, iPhone SE and a recent iPhone, iPad. Produce docs/UAT_PHASE2.md mapping every SOW Phase 2 deliverable to test steps.

## Stage 5: UAT, app store submission and go-live (Days 28–30)

### Step 10.1: Release
- Apple Developer and Google Play accounts **in the client's name** (Apple needs a D-U-N-S number: request it in Phase 2, Week 1).
- Store listings: name, descriptions (English/Urdu), screenshots, privacy policy URL, support URL, Play Data safety form, Apple privacy labels, location permission justification, demo login for reviewers.
- Submit early (Day 24–25); store review time is outside the SOW timeline.
- Migrate data, train staff and riders (`docs/manuals/` updated for apps), go live zone by zone.
- **Phase 2 go-live date = start of the Phase 2 monthly plan.** Record it.
- Hand over: documented API (`docs/API.md` generated from OpenAPI) and data export tool, per the SOW.

---

## SOW traceability (check before each phase sign-off)

| SOW deliverable | Step(s) |
|---|---|
| WhatsApp registration form (Flows), no manual re-entry | 2.1, 2.2 |
| Zone check and automatic subscription creation | 2.2, 2.4 |
| Pause, resume, quantity, slot, missed-delivery on WhatsApp | 2.3 |
| Delivery alerts, weekly invoices, payment reminders | 2.1, 3.1, 3.2 |
| Complaints → tickets with human hand-off | 2.7 |
| Dispatch dashboard, rider manifests, cold-chain inventory | 2.5, 2.6 |
| Weekly billing, cash collection, daily reconciliation | 3.1, 3.2, 3.3 |
| Reporting, audit logs, role-based access | 1.3, 3.4 |
| Cloud hosting, UAT, training | 4.1, 4.2, 5.1 |
| Customer app (all listed features) | 6.1, 7.4 |
| Wallet and payments (all listed features) | 7.1, 7.2, 7.3 |
| Rider app (all listed features) | 8.1 |
| Operations and admin console | 8.2 |
| Notifications and engagement | 8.3 |
| Reporting and analytics | 9.1 |
| Security, privacy and reliability | 9.2 |
| Quality assurance | 9.3 |
| Devices and platforms (Android, iOS, web; 3–100 riders) | 6.1, 9.3 |
| Launch and handover (staging, store submission, migration, manuals, API docs) | 4.1, 10.1 |

## Out of scope (from SOW S4). Say no or quote separately

Rider/staff hardware, cold-chain equipment, third-party fees (WhatsApp, SMS, gateways, maps, app stores), photography and marketing content, ads, app store review delays, and anything not in SOW S1.

## Monthly plan duties after go-live

Hosting, monitoring, backups, security patches, OS and library updates, app store compliance updates, bug fixes and support. Track hours and incidents in `docs/SUPPORT_LOG.md`.