# Progress

Checklist of every step in `docs/BUILD_PLAN.md`. A step is done only when its "Done when" checks pass and `pnpm lint && pnpm typecheck && pnpm test` is green.

## Phase 1

### Stage 1: Discovery and design (Days 1–4)

- [x] Step 1.1: Monorepo scaffold
- [x] Step 1.2: Phase 1 database schema
- [x] Step 1.3: Auth, roles and audit log
- [x] Step 1.4: Adapters and design system

### Stage 2: WhatsApp registration, subscriptions, dispatch and CRM (Days 5–14)

- [x] Step 2.1: WhatsApp Cloud API integration
- [x] Step 2.2: WhatsApp registration via Flows, plus zone check
- [ ] Step 2.3: Subscription self-service on WhatsApp
- [ ] Step 2.4: Delivery schedule generator
- [ ] Step 2.5: Dispatch dashboard and rider manifests
- [ ] Step 2.6: Basic cold-chain inventory
- [ ] Step 2.7: CRM, complaints and human hand-off

### Stage 3: Billing, payments and reconciliation (Days 15–22)

- [ ] Step 3.1: Weekly recurring billing and invoices
- [ ] Step 3.2: Payments, reminders and cash collection
- [ ] Step 3.3: Daily reconciliation
- [ ] Step 3.4: Reporting

### Stage 4: UAT and live demo on a test number (Days 23–27)

- [ ] Step 4.1: Hardening and staging deploy
- [ ] Step 4.2: Test pass

### Stage 5: Training and pilot launch (Days 28–30)

- [ ] Step 5.1: Go-live

## Phase 2

### Stage 1: Discovery, UX and app design (Days 1–5)

- [ ] Step 6.1: Mobile scaffolds and customer auth
- [ ] Step 6.2: Phase 2 database schema

### Stage 2: Customer app, wallet and payments (Days 6–15)

- [ ] Step 7.1: Wallet engine
- [ ] Step 7.2: Payment gateways
- [ ] Step 7.3: Promotions, referrals and loyalty
- [ ] Step 7.4: Customer app screens

### Stage 3: Rider app, operations console and notifications (Days 16–22)

- [ ] Step 8.1: Rider app
- [ ] Step 8.2: Operations and admin console additions
- [ ] Step 8.3: Notifications and engagement

### Stage 4: Reports, security and quality assurance (Days 23–27)

- [ ] Step 9.1: Reporting and analytics
- [ ] Step 9.2: Security, privacy and reliability
- [ ] Step 9.3: Quality assurance

### Stage 5: UAT, app store submission and go-live (Days 28–30)

- [ ] Step 10.1: Release

## What was built

### Step 1.1
- pnpm workspace and Turborepo with `dev`, `build`, `lint`, `typecheck`, `test`, `db:migrate`, `db:seed`, and `db:generate`.
- `apps/api`: NestJS, zod env validation that fails on boot, and `GET /health` checking Postgres and Redis.
- `apps/admin`: Next.js App Router, Tailwind, and shadcn/ui. The home page text comes from `packages/i18n`.
- `packages/db`: Prisma 7 schema with a baseline migration and an idempotent seed that does nothing until Step 1.2.
- `packages/shared`: integer-paisa formatting and Asia/Karachi business dates.
- `packages/ui`, `packages/i18n`, and `packages/config`.
- `infra/docker-compose.yml`: Postgres 16, Redis 7, and MinIO.
- GitHub Actions workflow for lint, typecheck, test, and build.
- `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build` passed. `GET /health` returned OK. The dashboard home page loaded.

### Step 1.2
- Phase 1 tables in `packages/db/prisma/schema.prisma`. Money columns are integers (paisa). Delivery and other business dates use `@db.Date`.
- Indexes: deliveries by date, slot, and zone; subscriptions by customer; messages by conversation; audit logs by entity. Unique: customer phone, delivery (subscription, date, slot), and provider message id.
- Migration `20261204120000_phase1` (the init migration only creates the public schema).
- Seed: 3 Lahore zones (DHA, Gulberg, Model Town), 2 products (1L at 28000 paisa, 0.5L at 15000 paisa), 3 riders, 30 customers with addresses and subscriptions, and one staff user per role. Running it again updates the same rows.
- Applied on an empty database, then seeded three times. Counts stayed at 30 customers, 30 subscriptions, 3 zones, 2 products, 3 riders, 6 users, and 6 roles.
- `pnpm lint`, `pnpm typecheck`, and `pnpm test` passed.

### Step 1.3
- Staff sign-in with argon2 passwords, a 15-minute access token, and a rotating httpOnly refresh cookie. Five failed passwords or sign-in codes lock the account. Optional TOTP can be turned on per user.
- Permission matrix in `packages/shared`. `@RequirePermission()` returns 403 when the signed-in role lacks it. Every POST, PUT, PATCH, and DELETE writes an audit row (secrets stripped).
- Dashboard: sign-in, a sidebar that follows the role, staff and role screens, and an audit log. Dispatch, billing, and support are named in the menu; their tools come in later steps.
- Seed staff can sign in locally. The password is recorded under Questions.
- Checked in the browser: a super admin sees every menu item and a user change appears in the audit log; a dispatcher sees only Home and Dispatch. Endpoint checks: dispatcher, billing, and support receive 403 on users and roles; a viewer can read the audit log and cannot read users.

### Step 1.4
- Provider interfaces for WhatsApp, SMS, maps, and storage. Each has an in-memory fake (console log plus stored messages, lookups, and files) and a real stub that throws "not configured" when used. `WHATSAPP_PROVIDER`, `SMS_PROVIDER`, `MAPS_PROVIDER`, and `STORAGE_PROVIDER` default to `fake`, so the API boots with no external accounts.
- Dashboard tokens: primary purple `#9333EA` and neutral greys, applied to the staff app.
- `packages/ui`: DataTable (the page owns pagination, sorting, and filters; the table does not slice rows), CSV export of the filtered set, text and select fields, a date-range picker, status badges, and an empty state.
- English and Urdu catalogs are JSON files. `t()` and `direction()` live in `packages/i18n`. The dashboard language switch sets `lang` and `dir`, including right-to-left for Urdu.
- Design demo at `/design`, linked for every role that can open the dashboard.
- `pnpm lint`, `pnpm typecheck`, and `pnpm test` passed. The API log shows the fake providers. The design page was checked in the browser: paging, sorting, filtering, CSV export, and Urdu right-to-left.

### Step 2.1
- Meta WhatsApp Cloud API provider: text, interactive buttons, interactive lists, templates with variables, and Flow messages. Missing credentials throw "not configured"; the fake provider is still the default, so the API boots without a Meta account.
- Webhook `GET /webhooks/whatsapp` checks `hub.mode`, `hub.verify_token`, and returns `hub.challenge`. `POST` checks `X-Hub-Signature-256` against the raw body. Inbound messages and status updates (`sent`, `delivered`, `read`, `failed`) are stored on Conversation and Message, and a repeated WhatsApp message id does not create a second row.
- Outbound sends go through a BullMQ queue (`whatsapp-outbound`) with 5 attempts and a limit of 20 sends per second. On this machine Redis cannot run `EVAL`, so the same retries run inline and the send still completes.
- Outside the 24-hour window, free text, buttons, lists, and flows are rejected with "Outside the 24-hour window; only an approved template can be sent". An approved `MessageTemplate` can still be sent. Templates must be marked approved even inside the window.
- Staff screen `/templates` (support read) records template name, language, variables, and approval. `POST /whatsapp/messages` (support write) sends a message.
- Tests cover the signature check, webhook dedupe, and the 24-hour rule. `pnpm lint`, `pnpm typecheck`, and `pnpm test` passed.
- Checked against the local database with a signed webhook: one inbound row for "Need milk tomorrow"; replaying the webhook left that row unique; a text reply was sent and stored as SENT; a text send with no inbound was rejected; an approved template send outside the window was stored as SENT. The templates page was checked in the browser: the saved template is listed, a new Urdu template can be created, and approval can be turned off. Urdu labels and right-to-left layout work, including a 390px-wide viewport.

### Step 2.2
- Unknown numbers get a welcome and a Register Flow. The Flow JSON is `apps/api/src/whatsapp/flows/register.json` (name, address, area, location pin, product, quantity, morning/evening slot, start date). `POST /webhooks/whatsapp/flows` decrypts the data-exchange request and encrypts the response. The final `nfm_reply` is handled on the webhook.
- On submit, the pin is used when it is present; otherwise the address is geocoded. A point inside an active zone creates the customer, address, an active subscription, and the delivery for the start date, then sends a confirmation. A point outside every zone is saved as a lead with status `OUT_OF_ZONE` and a short "not in your area yet" message. The full Flow payload is stored. The same flow token does not create a second subscription or lead.
- Start date cannot be earlier than the next valid cutoff. Morning cutoff is the seeded `cutoff.morning` (`05:00`) and evening is `cutoff.evening` (`14:00`), in Asia/Karachi. Quantity is a whole number from 1 to 10. A slot the zone does not offer is rejected. Overlapping zones use the first active zone by name.
- Customers screen `/customers` (support read) lists active subscriptions and out-of-zone leads.
- Tests cover the zone check, the cutoff, both outcomes, a duplicate token, and a Flow reply that still completes when the confirmation text cannot be sent. `pnpm lint`, `pnpm typecheck`, and `pnpm test` passed.
- Checked on the local database with an encrypted Flow ping, a signed "hello" that stored the welcome and the Register Flow, a signed in-zone reply for Hina Ali (DHA, Full cream milk 1L, 1 a day, morning, delivery 2026-12-05) with one confirmation, a replay that did not send a second confirmation, and an out-of-zone reply for Sana Far. The customers page, signed in as super admin, shows both rows.

## Questions

- Docker is not installed on this machine, so `docker compose up` was not run. `/health` was checked against a local Postgres-compatible server and a Redis listener instead.
- Prisma 7 requires Node.js 22.12 or newer. The Node installed on this machine is 22.11.0. This step was verified with Node 22.23.5.
- A PostgreSQL 18 Windows service is already listening on port 5432. `infra/docker-compose.yml` publishes Postgres on 5432, so that service has to be stopped or the host port changed before Compose can bind it. That service also rejected the `zk` user from `.env.example`, so Step 1.2 was applied on a separate empty database. The Prisma migrate CLI could not open that server; the migration SQL was applied with the `pg` driver and recorded in `_prisma_migrations`.
- A locked staff account stays locked for 15 minutes. Refresh tokens last 7 days. The plan did not set those durations.
- The super admin role always keeps the full permission matrix, so the roles screen cannot remove its access.
- Local seed staff sign in with `zk-seed-password`. That password is for the seeded database only.
- Step 1.4's prompt asks for WhatsApp, SMS, maps, and storage. Payment and push adapters are named in the plan's architecture section and are left for the steps that use them.
- The design demo filters, sorts, and pages 25 sample rows in the browser. The table component itself only renders the page it is given.
- There is no Meta test number on this machine. The done-when checks used a signed webhook and the fake WhatsApp provider. A live Cloud API send still needs `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET`, and `WHATSAPP_VERIFY_TOKEN`.
- The plan does not set the outbound rate limit or retry count. This step uses 20 messages per second and 5 attempts with exponential backoff.
- When Redis cannot run `EVAL`, outbound sends run immediately in the API process with the same retry count, instead of through BullMQ.
- An inbound number that is not already a customer gets a placeholder customer, then the register flow from Step 2.2. A number that already has an active subscription is left for Step 2.3. One conversation is kept per customer.
- There is still no Meta test number. Step 2.2 was checked with a signed webhook, the fake maps and WhatsApp providers, and the local database. A live Flow also needs `WHATSAPP_FLOW_PRIVATE_KEY` and `WHATSAPP_REGISTER_FLOW_ID`.
- The Phase 1 model had no lead table. Step 2.2 adds `Lead` (status `OUT_OF_ZONE`) and `FlowSubmission` for the full Flow payload.
- Registration creates the delivery for the chosen start date only. The rolling schedule is Step 2.4.
- The plan does not set a maximum quantity or the cutoff clock times. Quantity is limited to 1–10. Cutoff times are the seeded settings `cutoff.morning` (`05:00`) and `cutoff.evening` (`14:00`). At exactly the cutoff, the earliest start date is the next Karachi day.
- Where two active zones overlap, the zone whose name comes first alphabetically is used.
- Flow screen labels are English. The welcome, confirmation, and out-of-zone replies are in the English and Urdu catalogs.
- A status update for a WhatsApp message id that is not in the database updates nothing. The message table requires a conversation, so the status cannot be stored on its own.
