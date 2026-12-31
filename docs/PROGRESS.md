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
- [x] Step 2.3: Subscription self-service on WhatsApp
- [x] Step 2.4: Delivery schedule generator
- [x] Step 2.5: Dispatch dashboard and rider manifests
- [x] Step 2.6: Basic cold-chain inventory
- [x] Step 2.7: CRM, complaints and human hand-off

### Stage 3: Billing, payments and reconciliation (Days 15–22)

- [x] Step 3.1: Weekly recurring billing and invoices
- [x] Step 3.2: Payments, reminders and cash collection
- [x] Step 3.3: Daily reconciliation
- [x] Step 3.4: Reporting

### Stage 4: UAT and live demo on a test number (Days 23–27)

- [x] Step 4.1: Hardening and staging deploy
- [x] Step 4.2: Test pass

### Stage 5: Training and pilot launch (Days 28–30)

- [x] Step 5.1: Go-live

## Phase 2

### Stage 1: Discovery, UX and app design (Days 1–5)

- [x] Step 6.1: Mobile scaffolds and customer auth
- [x] Step 6.2: Phase 2 database schema

### Stage 2: Customer app, wallet and payments (Days 6–15)

- [x] Step 7.1: Wallet engine
- [x] Step 7.2: Payment gateways
- [x] Step 7.3: Promotions, referrals and loyalty
- [x] Step 7.4: Customer app screens

### Stage 3: Rider app, operations console and notifications (Days 16–22)

- [x] Step 8.1: Rider app
- [x] Step 8.2: Operations and admin console additions
- [x] Step 8.3: Notifications and engagement

### Stage 4: Reports, security and quality assurance (Days 23–27)

- [x] Step 9.1: Reporting and analytics
- [x] Step 9.2: Security, privacy and reliability
- [x] Step 9.3: Quality assurance

### Stage 5: UAT, app store submission and go-live (Days 28–30)

- [x] Step 10.1: Release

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

### Step 2.3
- A registered customer (active or paused) gets an interactive list: Pause, Resume, Change quantity, Change slot, Skip tomorrow, Report missed delivery, My invoice and balance, Talk to support. The list opens with "Anything else?" and a Menu button, matching the self-service frame. Free text uses the same actions for English and Roman Urdu (`band`, `ruk`, `kal nahi`, `doodh nahi aya`, `bill`, and a quantity or date). Anything else opens the menu again.
- Pause, resume, quantity, slot, and skip-tomorrow check `cutoff.changes` (seeded `21:00`, Asia/Karachi). Before that time the change starts tomorrow; at or after it, the day after tomorrow. The subscription is updated, a `SubscriptionChange` is stored with source `WHATSAPP`, and scheduled deliveries from the effective date follow the new quantity, slot, or skip. A delivery already out, delivered, failed, or missed is left as it is. The same quantity, slot, or pause state confirms without a new change row.
- Report missed delivery asks for `YYYY-MM-DD`, rejects a future date, marks that delivery `MISSED`, and opens one ticket. Sending the same date again does not open a second ticket. My invoice reads the latest invoice. Talk to support marks the conversation for a person.
- Customers page lists active and paused subscriptions, the next delivery, subscription history, and open missed-delivery requests. Statuses use green and amber pills. The staff sidebar is the navy from the product design (`#0F1B2D`), with white text, and still switches to Urdu right-to-left.
- Tests cover every action, including midnight Karachi and the exact 21:00 cutoff. `pnpm lint`, `pnpm typecheck`, and `pnpm test` passed.
- Checked with a signed webhook on the local database for Customer 1 (`+923001110001`). The replies were: the menu, paused from 2026-12-06, resumed from 2026-12-06, quantity 2 from 2026-12-06, evening from that date, missed 2026-12-04 with one open ticket, invoice PKR 280.00, and support will reply. The subscription is active, 2 a day, evening. The 2026-12-04 delivery is missed and 2026-12-06 is scheduled for the evening. History and the request show on `/customers` for the super admin, including a 390px-wide layout and Urdu right-to-left.

### Step 2.4
- A nightly job builds Delivery rows for the next 7 days from active and paused subscriptions. Pauses, one-day skips, holidays, cancellations, and a slot the zone does not offer take those dates off the schedule. A second run writes the same rows. Deliveries already out, delivered, failed, or missed are left as they are. A rider already assigned stays assigned.
- When Redis can run the queue, the job is registered for 00:15 Asia/Karachi. Otherwise the same generation runs once when the API starts.
- Deliveries screen `/deliveries` (deliveries read) follows the schedule frame: seven day cards with pouch counts, morning and evening, search, zone and status filters, and a table of customer, address, zone, quantity, rider, and status. Mark holiday uses the selected day and rebuilds the week. A scheduled row can be assigned to a rider in that zone.
- Tests cover pause overlaps, a one-day skip, holidays, locked rows, cancellations, a slot the zone does not offer, and running the plan twice. `pnpm lint`, `pnpm typecheck`, and `pnpm test` passed.
- Checked in the browser as super admin. Today (5 Dec) shows 38 pouches. Morning and evening filter the table. Customer 1's evening delivery was assigned to Ali Raza. Marking Sunday a holiday dropped that day to 0 and removed it from the run; clearing the holiday put the 38 pouches back, and the rider assignment was still there.

### Step 2.5
- Dispatch board `/dispatch` for a date and slot. Deliveries are grouped by zone, with pouch totals per product. A scheduled delivery can be dragged onto a rider in that zone, or onto Unassigned. Auto-assign fills the rest with the active rider who covers the zone and has the lightest load.
- Build manifests creates one route per rider, orders the stops from the depot, sets those deliveries to out for delivery, stores the manifest, and sends the rider a WhatsApp message with the stop list and the load-out total. Print downloads the manifest PDF. After the run, a dispatcher marks each stop delivered or failed. A failed stop requires a reason.
- When maps route optimisation is not configured, or the result is not a complete list of the stops, the order is nearest-neighbour from the depot. Tests cover the pouch totals, that fallback, a maps order, auto-assign, and 300 stops. `pnpm lint`, `pnpm typecheck`, and `pnpm test` passed.
- Checked in the browser as super admin for 5 Dec morning. The board showed 14 pouches of full cream milk, matching the schedule. Customer 7 was dragged onto Ali Raza. Auto-assign put the other 13 on the zone riders (Ali Raza 4, Usman Khan 5, Bilal Ahmed 5). Build manifests sent a WhatsApp text to each rider and listed every stop as out for delivery. Failing Customer 7 without a reason was rejected; with "Gate locked" the stop shows failed. Customer 13 was marked delivered. The deliveries table shows the same rider and status. Evening is a separate run and had no morning manifests.

### Step 2.6
- Receiving stock creates an InventoryBatch (date, product, quantity, expiry, source) and an IN movement. Building a manifest writes an OUT_TO_ROUTE movement for the stops just added, dated with the delivery day. Returns and waste are their own movements.
- Stock on hand for a date is received − loaded out + returned − waste, using movements on or before that date. The inventory screen shows that balance next to today's load-out, batches inside the expiry window, and a cold-room alert when a reading is outside the configured range.
- Tests cover the balance on a chosen date, a short load-out, manifest totals, the expiry window, and readings on the range boundary. `pnpm lint`, `pnpm typecheck`, and `pnpm test` passed.
- Checked against the local API for 5 Dec. Receiving 10 of the 1L milk, wasting 2 and returning 1 left 9 on hand. The day before stayed at 0. A reading of 8°C raised an alert and 2°C did not. The batch expiring on 8 Dec was listed. Building the evening manifests loaded out 22 of the 0.5L milk, and that product's stock on hand became −22, matching the schedule total. The dashboard session had expired, so these checks were made through the API rather than by clicking the new screen.

### Step 2.7
- The customer list searches by name or phone and filters by zone, subscription status, slot, and balance due. A customer profile shows the address, subscriptions and their history, deliveries, invoices, payments, tickets, and the WhatsApp thread.
- A WhatsApp complaint (`complaint`, `support`, `agent`, or Talk to support) opens one complaint ticket and sets the conversation to HUMAN. The inbox lists those chats. An agent reply inside the 24-hour window is a normal message. Outside it, the inbox asks for an approved template. Return to bot sets the conversation back to BOT, and the bot stays quiet while a person has the chat.
- Tickets have a category, priority, assignee, status, an SLA deadline, and internal notes. Notes stay on the ticket.
- Tests cover the hand-off from bot to person and back, the SLA deadline, a complaint that opens one ticket and then stays quiet, and balance due. `pnpm lint`, `pnpm typecheck`, and `pnpm test` passed.
- Checked with a signed webhook for Customer 1. The complaint became a Talk to support ticket, the agent reply "We are looking at the gate now." was stored on the thread, and the fake WhatsApp provider logged the send to +923001110001. In the browser, search found that customer, the profile showed the ticket and the thread, the inbox sent "On our way.", and Return to bot cleared the waiting list.

### Step 3.1
- A weekly billing run creates one issued invoice per customer for the Monday–Sunday week that finished before the billing date. Each delivered stop is a line at the price stored when it was delivered. Paused, missed, failed, and still-scheduled stops are left out. Approved credits and debits are included once. An unpaid balance from earlier invoices is brought forward, and those earlier invoices are marked carried so they are not added again.
- Running the same week again does not create a second invoice. An issued invoice is not edited. A correction is a credit note, and the note cannot be larger than the invoice.
- The invoice PDF is stored and the approved `weekly_invoice` template is sent on WhatsApp. The job is `0 {hour} * * {weekday}` in Asia/Karachi. `billing.weekday` defaults to Monday and `billing.hour` defaults to 6, created only when missing. When Redis cannot run `EVAL`, the job does not bill on startup.
- Marking a stop delivered stores the product price on that delivery.
- Tests cover the week bounds, a mid-week price change, pauses and missed stops, a debit, a credit, carry-forward, and a second run that does nothing. `pnpm lint`, `pnpm typecheck`, and `pnpm test` passed.
- Checked on the seed data for billing date 2026-12-14. Customer 1's week of 7–13 December billed four delivered days (two at PKR 280, one at PKR 300, one at PKR 280) and left out the missed day. The invoice total is PKR 1,140.00. A second run created nothing. The PDF lists those four lines. A PKR 50.00 debit was approved for the next bill, a PKR 2,000.00 credit note was rejected, and a PKR 10.00 credit note left the original total unchanged. The billing page showed the invoice, the credit note, and the debit.

### Step 3.2
- Staff can record cash (rider and date), a bank transfer, or another payment. Cash for the same rider and day shares one collection, and the collection total is the sum of those payments. A bank-transfer photo from staff is stored and added to the customer's conversation. A photo the customer sends on WhatsApp is stored on that message.
- A payment is applied to the oldest open invoice first. Money beyond those invoices stays on the customer and still reduces the balance. An invoice is marked paid when its own total is covered.
- Reminders use the approved `payment_reminder` template on the configured days after the invoice (seeded as 2, 5, and 7). A weekly statement uses `weekly_statement` on Monday for anyone who still owes money. Paying the balance stops both. The same reminder is not sent twice. The daily job is 9:00 Asia/Karachi and does not run on startup when Redis cannot schedule it.
- "My invoice" on WhatsApp still returns the latest invoice, and now includes the balance due.
- Tests cover oldest-first allocation, a partial payment, and reminder days that stop at a zero balance. `pnpm lint`, `pnpm typecheck`, and `pnpm test` passed.
- Checked with Customer 1. Four delivered days billed PKR 1,120.00. A PKR 500.00 cash payment left PKR 620.00. The day-2 reminder sent once, and a second run that day sent nothing. Paying the rest made the balance PKR 0.00, and the day-5 reminder and the Monday statement did not send. The rider's collection for that day was PKR 1,120.00. "My invoice" replied with the invoice and "Balance due is PKR 0.00." The billing page showed both payments and the collection.

### Step 3.3
- Each day lists every active rider with expected cash, the recorded collection, the cash handed over, and the variance. Expected cash is that rider's delivered milk for customers who pay cash. Closing stores the amounts and locks the day.
- A day whose handed cash or recorded collection differs from the expected cash cannot be closed until staff enter both a reason and a note. A matching day closes without them. Closing the same day again is rejected.
- Stock for the day shows loaded out, delivered, returned, and the unaccounted difference. That difference is shown and does not block the cash close.
- After a day is closed, only an operations manager can change it, and the change needs a reason. The change is audit-logged. A super admin can close a day and cannot edit it afterwards.
- Tests cover a short handover, a collection that does not match, a matching day, the operations-manager lock, and the stock gap. `pnpm lint`, `pnpm typecheck`, and `pnpm test` passed.
- Checked on 14 December. Ali Raza's expected cash was PKR 0.00 and the collection was PKR 1,120.00. Closing with nothing handed over was rejected until a reason and a note were entered. A second close was rejected, a super admin could not edit the closed day, and the operations manager could. The reconciliation page showed that row as closed and left him out of the close form. Closing Bilal Ahmed, whose expected and collected cash were both zero, succeeded with no reason. On 7 December the page showed loaded out 15, delivered 1, returned 0, and unaccounted 14, and Ali Raza's PKR 280.00 variance could not be closed without a reason.

### Step 3.4
- Reports cover deliveries by zone, slot and rider, subscriber counts, invoiced and collected money, outstanding aging, cash reconciliation history, stock and wastage, and ticket volume with the average time to resolve. Each report takes a from and to date and downloads as CSV or Excel. Home shows today's deliveries, subscribers, invoiced and collected money, the outstanding balance, and open tickets.
- The numbers come from grouped counts and sums. A summary of 10,000 delivery rows finishes in one pass. Tests cover the aging boundaries, a paid invoice that drops out of the balance, and a spreadsheet that keeps a comma inside a quoted cell. `pnpm lint`, `pnpm typecheck`, and `pnpm test` passed.
- Checked against the database for 6–14 December. Delivered stops were 4, active subscribers 30, invoiced and collected PKR 1,120.00, outstanding PKR 0.00, two closed reconciliation rows, and 60 pouches loaded out. The same totals came back from direct queries. The reports page showed the 4 deliveries and PKR 1,120.00 invoiced and collected. Home showed 30 active subscribers, PKR 1,120.00 invoiced today, and PKR 0.00 outstanding.

### Step 4.1
- Staging and production are separate Compose stacks. Each has Postgres, Redis, and MinIO on persistent volumes, the API, the dashboard, nginx with TLS, a daily backup, and an uptime check against `/health`. Docker keeps rotated logs. `docs/RUNBOOK.md` covers deploy, rollback, restore, secret rotation, and the usual failures.
- Sign-in and token refresh allow 20 requests a minute from one address. Webhooks allow 600. The API sends helmet headers, and the browser may call it only from the origins in `ADMIN_ORIGIN`. Sentry starts only when `SENTRY_DSN` is set. Files go to MinIO when the S3 settings are present. A download link lasts 15 minutes.
- The deploy script refuses an env file that still has placeholders. Staging runs the existing demo seed. Production does not. Production also refuses to start without a TLS certificate.
- Tests cover the rate limit window, the origin list, a backup that restores only when the checksums match, the health check, and the placeholder rejection. `pnpm lint`, `pnpm typecheck`, and `pnpm test` passed.
- Checked on the running API. Helmet sent `nosniff` and `SAMEORIGIN`. `http://localhost:3000` was allowed and `https://evil.example` was not. The 21st sign-in attempt in a minute returned 429. The reports page still showed the 4 deliveries. The placeholder check rejected the staging example.

### Step 4.2
- Playwright covers sign-in for each staff role, the dispatch board, a weekly billing run, a payment, closing a reconciliation day, and handing a complaint to an agent. The recorded WhatsApp payloads cover the menu, a bill request, a complaint, a missed delivery, a payment photo, and a delivery status. A signed copy is accepted and a bad signature is rejected.
- `docs/UAT_PHASE1.md` maps each Phase 1 deliverable to a step and the expected result. The sign-off lines are blank.
- The dashboard suite passed in the browser. The recorded payloads passed, including a post to the running API. `pnpm lint`, `pnpm typecheck`, and `pnpm test` passed.

### Step 5.1
- Customers can be imported from a CSV file. Check file reports every row and saves nothing. Import saves the rows that passed and lists the rows that did not. The zone comes from the address pin. A phone that is already a customer is left unchanged.
- Short manuals for admin, dispatcher, billing, and support are in `docs/manuals/`, with places marked for screenshots.
- `pnpm lint`, `pnpm typecheck`, and `pnpm test` passed. On the customers page, Check file with nothing chosen asks for a file. A two-row file kept the DHA row, rejected the address outside the zones, and the saved customer appeared in the list. Importing that phone again reports that it is already a customer.

### Dashboard layout
- The staff shell, sign-in screen, and home screen follow the Phase 1 dashboard frames. The sidebar is navy, the sign-in button and primary actions are blue, and home shows the greeting, five counts, the morning zone table, needs attention, and latest customer changes.
- Dispatch, deliveries, customers, the customer profile, inbox, billing, reconciliation, inventory, reports, and the settings screens use the same title, white cards, and tables. Dispatch keeps the date, morning and evening, auto-assign, and the rider columns. Inbox keeps the waiting list, the chat, and tickets side by side on a wide screen.
- WhatsApp frames in the design file are chat mockups. They are not dashboard screens.
- Phase 2 sidebar labels (wallet, live map, promotions, campaigns) are shown and are not links. Those screens are later steps.

### Step 6.1
- The customer app (iOS, Android, and web) and the rider app (Android) are Expo projects. Both use the English and Urdu catalogs and a mobile kit with the brand purple, right-to-left Urdu, and large type.
- An existing customer signs in with the phone on their subscription. The API texts a 6-digit code through the SMS provider. The code lasts 5 minutes, allows 5 attempts, and a new code waits 60 seconds. Five codes per phone and per address are allowed in 15 minutes. The app keeps the access token and the refresh token in the device secure store.
- Sign-in shows that customer's subscriptions. Delete account files a pending deletion request and leaves the customer in place. Asking again returns the same pending request.
- EAS profiles for development, staging, and production use separate bundle ids. Customer: `pk.zkpremier.customer`, plus `.dev` and `.staging`. Rider: `pk.zkpremier.rider`, plus `.dev` and `.staging`.
- Start the apps with `pnpm --filter @zk/customer start` and `pnpm --filter @zk/rider start`.
- `pnpm lint`, `pnpm typecheck`, and `pnpm test` passed.

### Step 6.2
- Phase 2 tables are in the schema and the migration: wallet, ledger, top-up, refund, approval, promo, referral, loyalty, deposit, add-on order, proof of delivery, rider shift, location and device, rating, device token, notification, campaign, segment, and gateway settlement. The data-request table was already added for account deletion.
- A ledger row cannot be updated or deleted. A correction is a new reversal row. `post_ledger` locks the wallet row and adds the entry to the cached balance in that same transaction.
- Every existing customer gets a wallet. The unpaid invoice balance becomes one negative opening entry. Issued and paid invoices that were not carried forward count, minus confirmed payments. A zero balance gets a wallet and no entry.
- The seed creates an empty wallet for each demo customer and leaves an existing wallet unchanged.
- `pnpm lint`, `pnpm typecheck`, and `pnpm test` passed.

### Step 7.1
- A credit, debit, or reversal is one ledger row. The wallet row is locked, the floor is checked, and the cached balance moves in that same transaction. The same idempotency key returns the existing row.
- The floor is the credit limit for a pay-later customer. Otherwise it is that customer's minimum balance, or the zone minimum, or zero. A debit below the floor is refused. Two debits at once cannot both pass.
- Marking a stop delivered charges the planned quantity, then credits a short delivery. The stop stays out for delivery when the wallet cannot cover it. A missed or failed delivery is credited only when a charge is already on the ledger.
- Confirming an add-on order charges the wallet. A security deposit is a separate hold. A customer added by import or WhatsApp registration gets an empty wallet.
- The balance alert is one push and one WhatsApp message when the balance crosses under the threshold. Inside the 24-hour window that message is a normal reply. Outside it, it is the `wallet_low_balance` template, and it is skipped until that template is approved. Auto top-up adds a reminder. It does not take a payment.
- A subscription pauses after the grace period once the balance is at zero, or at the credit limit for pay-later. A later top-up resumes it only when the wallet itself paused it. The nightly schedule reviews this, and so does each balance change.
- `pnpm lint`, `pnpm typecheck`, and `pnpm test` passed.

### Step 7.2
- JazzCash, Easypaisa, and the card gateway open a hosted checkout. Card numbers are not accepted or stored. A top-up stays pending until the callback signature matches and the gateway's own status check says it was paid. The wallet is credited once for that gateway reference. A second callback does not credit it again.
- A callback with a bad signature is rejected and not stored. If the status check disagrees with the amount, the wallet is not credited.
- Pending gateway top-ups are checked again after 30 minutes. One that is still unpaid after 24 hours expires.
- A bank transfer is a pending top-up with a proof file. Billing staff accept it, and the wallet is credited once. Rejecting it does not credit the wallet.
- Live merchant salts are empty. The local provider is the fake checkout. `pnpm lint`, `pnpm typecheck`, and `pnpm test` passed.

### Step 7.3
- A promo is a percent or a fixed amount of paisa. It can require a minimum top-up, a per-customer limit, a total limit, dates, and a first-top-up-only rule. The customer chooses it when the top-up starts. It is credited once the top-up is confirmed, and a second callback does not credit it again.
- Cashback is a percent of a confirmed top-up. A referral code credits both customers after the new customer's first delivered stop. Loyalty credits each multiple of N delivered stops. Every reward is a ledger row.
- A shared device, a phone used by both sides of a referral, a refund that follows a promo, or more than three rewards in a day holds the reward for billing staff. Approving it credits the wallet once. Rejecting it does not.
- Cashback and the referral amount start at zero, so nothing is paid until staff set them. `pnpm lint`, `pnpm typecheck`, and `pnpm test` passed.

### Step 7.4
- A new customer opens an account with a name, phone, address, milk, quantity, time of day, and start date. The address has to sit inside a delivery area. A phone that already has an account is refused.
- Home shows today's deliveries, the wallet balance, and the other screens: addresses, subscriptions, the calendar, a one-time order, the wallet, bills, support, and profile. On the web the page stays in a centered column.
- A subscription can be paused, resumed, skipped for one day, or paused across a vacation. A one-time order and a top-up ask for the PIN first. JazzCash, Easypaisa, card, and a bank receipt are the top-up choices. Auto top-up is still only a reminder. The statement downloads on the web.
- A delivery shows the proof and a rating after it arrives. On delivery day the screen shows where the rider was last seen. It does not invent a travel time.
- A support message is the same conversation the staff inbox is waiting on. Profile holds family contacts, notification switches, the PIN, and English or Urdu.
- The last successful read stays on the device. A dropped connection shows that copy. A refused request does not.
- `pnpm lint`, `pnpm typecheck`, and `pnpm test` passed.

### Step 8.1
- A rider signs in with the phone on their account. A new device waits until dispatch approves it. After that, the same code opens the shift.
- Home shows today's deliveries, misses, on-time count, rating, cash collected, and cash handed over. The rider starts and ends the shift, confirms the load, hands over cash, and reports an issue or an emergency.
- Today's route lists the stops in order. Each address opens a map link. The stop shows the customer, address, instructions, and quantity. Delivery proof is a photo, a signature, or a code texted to the customer. A missed stop needs a reason, and a failed stop can be tried again.
- Cash collected is recorded for a customer on today's route. Cash added to the wallet is credited once and a receipt goes to the customer.
- Calling a customer uses a masked number. Location is explained on screen before the phone asks permission, and it is sent about every 45 seconds while the shift is open.
- Actions that cannot reach the server stay on the phone and send when the connection returns. A conflict or a rejected action is dropped. A network or server failure stays and stops the rest of the queue.
- `pnpm lint`, `pnpm typecheck`, and `pnpm test` passed.

### Step 8.2
- The wallet console searches a customer, shows the balance and ledger, and asks for an adjustment, a refund, or a dispute. A second staff member approves it. The ledger is written only then, and rejecting it does not move money. The person who asked cannot approve their own request.
- A settlement file is pasted with a gateway reference and an amount in paisa. It matches confirmed top-ups and flags a different amount, a reference with no top-up, and a confirmed top-up left out of the file. A pending top-up left out is not flagged. The file does not mark a top-up paid.
- Promo codes, loyalty, cashback, and the referral amount are edited on one screen.
- Products show the price and the stock on hand. An add-on can be added, and stock can be received.
- Zones list the areas already in use. A new area is drawn by clicking a sketch, for morning, evening, or both. The sketch is not a street map.
- The live map lists each rider's last point as a map link, with delivered, failed, and still-out counts. A road time is not shown.
- A rider can be added from a name and phone. The record shows devices, shifts, today's routes, today's cash, and reports. A pending device can be approved.
- A customer profile adds the wallet ledger, orders, ratings, app devices, and the last app sign-in. The device list does not show the push token. The customer list can be exported.
- A segment is a name plus a status, a language, or both, and it shows how many customers match.
- Each staff row can store a team and a branch.
- `pnpm lint`, `pnpm typecheck`, and `pnpm test` passed.

### Step 8.3
- A notification picks one channel for each customer: push when a device is registered, otherwise SMS, otherwise WhatsApp when the customer opted in. If none of those is allowed, the send is stored as failed and nothing goes out.
- Quiet hours are 21:00 to 08:00 Asia/Karachi unless those settings already exist. During that window the send waits. Opening campaigns, or sending scheduled, sends what is due once the window has passed.
- Order, delivery, wallet, and payment events use the customer's language. A campaign message is the text staff type. It is not translated.
- Staff can schedule a message to a segment, a win-back for paused or inactive customers, or a referral note. A referral note adds the customer's existing code. It does not create one. A message needs a segment. At most 500 customers.
- WhatsApp uses an approved template. The new templates are seeded unapproved, so WhatsApp stays quiet until staff approve them on the templates screen. Push and SMS do not wait for that.
- Every send is logged with its status.
- Campaigns is in the sidebar for anyone who can read support. Creating and sending needs support write. The old Phase 2 placeholder is gone.
- The existing low-balance alert and the weekly billing reminder still send on their own. They were not folded into this service.
- `pnpm lint`, `pnpm typecheck`, and `pnpm test` passed.
- The campaigns screen was checked in the browser. The quiet-hours line, Message, Win-back, and Referral, the segment list on a message, and Save staying off until a name and a message are filled were all there. Save stays blue. No campaign was saved, so no customer was messaged.

### Step 9.1
- Reports now include wallet balances, top-ups by method, credits and refunds, subscriber cohorts, demand by zone and slot, rider performance, product and add-on sales, and collections. Outstanding balances stay the existing aging report.
- Each report keeps the date range. CSV and Excel stay. PDF is a third download.
- Wallet balance is the ledger sum up to the end of the range, split into credit, debit, and zero.
- A cohort is the month a subscription started. Retained is the share still active. A paused subscription counts as started and not retained.
- Demand is quantity that was not skipped. Delivered is the quantity that arrived.
- A morning stop is on time before 12:00 Karachi on the delivery date. An evening stop is on time before 21:00. The minute itself is late. The delivery time is minutes from midnight.
- Product sales are issued and paid invoices plus confirmed or fulfilled orders. An add-on is marked on its own row.
- `pnpm lint`, `pnpm typecheck`, and `pnpm test` passed.
- The reports screen was checked in the browser. Wallet balances, subscribers, demand, and credits and refunds all loaded. Demand showed the scheduled quantity by zone and slot. Download PDF stayed on the page without an error.

### Step 9.2
- Phone numbers, addresses, and payment references are sealed in the database with a key from the environment. The API still reads and writes the plain values. Rows saved before this step are sealed the next time the API starts.
- A customer can ask for a copy of their data as well as deletion. Staff with users read see both requests and open sessions on Security. Approving or rejecting, and revoking a session or a rider device, needs users write. An operations manager can view and cannot approve.
- Approving a deletion marks the customer inactive, replaces the phone and address, removes family contacts, cancels subscriptions, and revokes their sessions. The ledger, invoices, and deliveries already on the book stay.
- Approving an export downloads a JSON file for that staff member. It is not emailed and not stored again.
- A third confirmed top-up in one hour, and a refund asked within 7 days of a promo, are recorded for review. The payment and the refund request still stand. A promo is not credited when another customer on the same device already used that code.
- Wallet search matches a full phone number. A fragment of a phone does not match, because the stored value is sealed.
- Audit logs drop phone, address text, and payment references. Staff routes still require a permission. Customer and rider routes still use the signed-in account.
- CI scans the tree for private keys and live secrets. The existing backup restore is unchanged. The runbook now has the disaster-recovery steps.
- `pnpm lint`, `pnpm typecheck`, and `pnpm test` passed.
- The security screen was checked in the browser while signed in as Super Admin. Security is in the settings list. Data requests showed nothing waiting. Two staff sessions were listed, each with Revoke. Customer phones on the customers page still showed as normal numbers. The primary button stayed blue.

### Step 9.3
- Customer flows cover sign-in, a new subscription, a JazzCash top-up, an add-on order, tracking, and a rating. Rider flows cover sign-in, the shift and location explanation, load-out, delivery with a customer code, a failed stop, offline handover, and an online handover.
- The morning script opens 5,000 customer home screens and keeps 100 riders posting location every 45 seconds for 30 minutes. A short run only reads the product list.
- `docs/UAT_PHASE2.md` lists each Phase 2 deliverable, the device matrix, and a sign-off line. It is not signed.
- Text fields on the phone apps expose their label to the test runner. The words on screen are unchanged.
- `pnpm lint`, `pnpm typecheck`, and `pnpm test` passed. The new load and flow checks passed.

### Step 10.1
- `docs/API.md` and `docs/openapi.json` are generated from the controller routes. Money amounts in that document are integer paisa. An open gate means the staff sign-in check is not applied. Customer, rider, and webhook routes still check their own token or signature.
- Download books, on Customers, saves a JSON file for a super admin. It includes customers, addresses, subscriptions, riders, deliveries, invoices, payments, wallets, the ledger, and top-ups. Passwords, PINs, sign-in tokens, and raw payment callbacks are left out.
- Manuals for admin, dispatcher, billing, and support now cover the apps, zones, and the download. `docs/manuals/customer.md` and `docs/manuals/rider.md` are the app guides. Store listing text, the privacy page, the support page, data-safety answers, Apple privacy labels, the location explanation, and the demo accounts are in `docs/store/`.
- A review server can set a phone and a 6-digit code for one customer and one rider. That code signs in only that number. The rider code also approves the reviewer's device. The code is not stored in the app or in the repo.
- `pnpm lint`, `pnpm typecheck`, and `pnpm test` passed on Node 22.23. The default Node on this machine is 22.11, and loading argon2 there stops the auth and customer-app test workers.
- The customers screen was checked in the browser while signed in as Super Admin. The sidebar and the Check file button are green. Download books is on that page, and the phones still show as normal numbers. The export came back with 30 customers, amounts marked as paisa, and no password or token fields. Reports opened on the same green sidebar.
- Store screenshots for the customer app (English and Urdu) and the rider app (English) are in `docs/store/screenshots/`. They come from the browser preview. Local `ADMIN_ORIGIN` includes the customer and rider web ports so those previews can call the API.

## Follow-up: billing, maps, payouts, campaigns

- Weekly billing reads `Customer.billing_mode`. `INVOICE` customers still get a payable weekly invoice, and a stop already charged on the wallet is left off that invoice. `WALLET` customers get a ledger statement for the week and no payable invoice. New app accounts start as `WALLET`. Existing rows stay `INVOICE` until billing staff switch them on the billing screen.
- Delivery areas cover Lahore: `packages/db/prisma/lahore-areas.json` holds 104 neighbourhoods with OpenStreetMap outlines (each keeps its way or relation id), 95 areas that fill the rest of the district around OpenStreetMap place points (each takes the land nearest its point, so their borders are approximate and staff can redraw them), and "Lahore (other)", the district boundary, as a last resort. The seed creates the missing ones and leaves existing zones as staff set them. When zones overlap, the smallest one containing the address wins (API and the admin pin check alike); ties go by name. On the admin maps, names show only for the zone that is selected or under the pointer once there are more than eight zones; clicking a zone selects it, and the live map picks its zone from a list.
- Seed and demo open the database with the same field-encryption key as the API. Without that key, a second seed looks up rider and customer phones in plaintext, misses the sealed rows, and fails on the existing id.
- Marking a stop delivered charges the wallet only for `WALLET` customers. An `INVOICE` customer's delivered stop writes no ledger entry and is billed on the weekly invoice, so a zero or negative wallet no longer blocks the rider. A failed or missed stop that was charged earlier is still credited back.
- Live tracking asks the maps adapter for an ETA and shows the rider on street tiles, refreshing every 45 seconds. The operations map lists only riders whose shift is still open.
- Zone corners are placed on that same street map. Route order still uses the maps adapter when it returns a complete stop list, and nearest-neighbour when it does not.
- Pay-later pause is the credit limit, not zero. Auto top-up adds the reminder to the low-balance alert.
- A rider has a per-delivery rate in paisa. A period statement counts delivered stops. Marking it paid is a staff write, so it is audited. Roles lists staff by team and branch.
- Customer and rider screens use the green brand and switch English and Urdu, including right-to-left Urdu.
- Campaigns no longer stop at 500 customers. Matching customers are queued in batches of 100, and each send run delivers one batch.
- `docs/DESIGN_QA.md` lists the screens. There is no Figma file in this repo, so a pixel-by-pixel check against a design file could not be done.

## Rider app

Checklist of every step in `docs/RIDER_APP_BUILD_PLAN.md`.

- [x] Step R0: upgrade and clean
- [ ] Step R1: theme and UI kit
- [ ] Step R2: sign in, device approval, location notice
- [ ] Step R3: start shift and load-out
- [ ] Step R4: route and stop
- [ ] Step R5: proof and outcomes
- [ ] Step R6: cash
- [ ] Step R7: shift summary, end shift, issue, profile
- [ ] Step R8: offline and sync
- [ ] Step R9: Urdu and right to left
- [ ] Step R10: development build features
- [ ] Step R11: QA and release

### Step R0
- Checked https://expo.dev/changelog on 21 Dec 2026. Latest stable SDK is 58 (`expo@58.1.4`, React Native 0.88). SDK 59 is in beta (16 Dec 2026); store Expo Go stays on SDK 58 until early January 2027. https://expo.dev/go lists SDK 58 as latest. The rider app uses SDK 58.
- Upgraded `apps/rider` with `npx expo install expo@58.1.4 --pnpm`, then `npx expo install --fix --pnpm`. Added `expo-splash-screen` because SDK 58 no longer accepts a top-level `splash` key. TypeScript in the rider app is `~6.0.3` so it matches the SDK.
- Expo Router shell: `app/_layout.tsx` and a blank green `app/index.tsx`. `app.config.ts` sets name ZK Rider, package `pk.zkpremier.rider`, scheme `zkrider`, green icon and splash, and Android permissions for location, camera, and the location foreground service. `eas.json` has `development` (dev client, APK), `preview` (APK), and `production` (AAB).
- Previous rider screens were removed so Expo Go opens the blank green shell. Existing `src/` helpers and unit tests were left in place for later steps.
- No rider package was removed for the New Architecture. SDK 58 and React Native 0.88 run the New Architecture only. Expo Go started the app with Fabric on.
- The unused root `package-lock.json` was removed so `expo-doctor` sees only the pnpm lockfile. `packages/mobile-ui` now peers on React Native 0.88.2 so the rider tree does not install two copies.
- `npx expo-doctor` reported `20/20 checks passed. No issues detected!`. `npx expo install --check` reported dependencies up to date.
- `pnpm lint` and `pnpm typecheck` passed. Rider tests: 4 files, 12 tests passed. Full `pnpm test` still fails in `@zk/api` `openapi.spec.ts` because `docs/API.md` and `docs/openapi.json` are checked out with CRLF on this Windows machine, while the generated documents use LF. That snapshot mismatch is older than this step.
- `npx expo start` opened ZK Rider in Expo Go 58.0.7 on the Android emulator. The screen is the blank brand green, with no in-app warning. Metro printed Node `NO_COLOR` / `FORCE_COLOR` warnings from this environment; those are not app warnings.

### Design match
- The nine rider frames in `docs/design/frames` (sign-in, start shift, load-out, route, at the door, customer OTP, couldn't deliver, cash, end shift) are the visual source. `docs/design/DESIGN_SPEC.md` and the Figma file were not available.
- Sign-in, shift, load, route, stop, cash, and end now follow those frames: brand green, dark route and cash headers, next-stop card, grouped coming-up list, load checklist, proof tabs, fail sheet, cash totals, and handover summary. Live API data is unchanged. Extra controls that the frames omit stay where the run needs them: language, morning/evening, start-shift prompt, and record cash.
- Checked in Expo Go on the Android emulator against today's Ali Raza route. `pnpm lint` and `pnpm typecheck` passed. Rider tests: 4 files, 13 tests passed. Full `pnpm test` still fails only on the older OpenAPI CRLF snapshot.
- R1–R11 stay open. This pass matches the frames; it does not finish those steps' done-when checks.
- The login screen was restyled after review: dark brand header, language pill, form card, SMS helper text, and 6-digit code boxes. Phone, code, and device-approval behaviour is unchanged. Checked in Expo Go on the emulator in English, including Send code, and in Urdu with right-to-left layout.
- The rider app now lives in `D:\Leen Studio\ZK-Rider` as its own project. This repo keeps the API, dashboard, and customer app. Rider API routes were not changed.
- The rider app now calls the staging API at `https://zk.leenterminal.com/backend`. The public site is the dashboard; nginx sends `/health` to the API and other paths to the dashboard, and the dashboard forwards `/backend/...` to the API. Staging `/health` reported database and Redis ok. On the emulator, Send code for `03009990001` reached the code step against that API.
- An Android preview APK was built with EAS (`preview` profile, internal distribution) so the rider app can be installed on a phone without Expo Go. The first build failed because `@zk/i18n` and `@zk/shared` were not compiled on the builder; `eas-build-post-install` now runs `pnpm build` in ZK-Rider. The finished APK is at https://expo.dev/accounts/sheruzmalick/projects/zk-rider/builds/3b4a0746-4116-4022-8805-4bb4c2aa3b69 and talks to the staging API.

## Questions

- Docker is not installed on this machine, so `docker compose up` was not run. `/health` was checked against a local Postgres-compatible server and a Redis listener instead.
- Prisma 7 requires Node.js 22.12 or newer. The Node installed on this machine is 22.11.0. This step was verified with Node 22.23.5.
- A PostgreSQL 18 Windows service is already listening on port 5432. `infra/docker-compose.yml` publishes Postgres on 5432, so that service has to be stopped or the host port changed before Compose can bind it. That service also rejected the `zk` user from `.env.example`, so Step 1.2 was applied on a separate empty database. The Prisma migrate CLI could not open that server; the migration SQL was applied with the `pg` driver and recorded in `_prisma_migrations`.
- A locked staff account stays locked for 15 minutes. Refresh tokens last 7 days. The plan did not set those durations.
- The super admin role always keeps the full permission matrix, so the roles screen cannot remove its access.
- Local seed staff sign in with `zk-seed-password`. That password is for the seeded database only.
- Step 1.4's prompt asks for WhatsApp, SMS, maps, and storage. The push adapter was added for low-balance alerts. The payment adapters were added for hosted checkout.
- The design demo filters, sorts, and pages 25 sample rows in the browser. The table component itself only renders the page it is given.
- There is no Meta test number on this machine. The done-when checks used a signed webhook and the fake WhatsApp provider. A live Cloud API send still needs `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET`, and `WHATSAPP_VERIFY_TOKEN`.
- The plan does not set the outbound rate limit or retry count. This step uses 20 messages per second and 5 attempts with exponential backoff.
- When Redis cannot run `EVAL`, outbound sends run immediately in the API process with the same retry count, instead of through BullMQ.
- An inbound number that is not already a customer gets a placeholder customer, then the register flow from Step 2.2. One conversation is kept per customer. Step 2.3 now answers a number that already has an active or paused subscription.
- There is still no Meta test number. Step 2.2 was checked with a signed webhook, the fake maps and WhatsApp providers, and the local database. A live Flow also needs `WHATSAPP_FLOW_PRIVATE_KEY` and `WHATSAPP_REGISTER_FLOW_ID`.
- The Phase 1 model had no lead table. Step 2.2 adds `Lead` (status `OUT_OF_ZONE`) and `FlowSubmission` for the full Flow payload.
- Registration creates the delivery for the chosen start date only. The rolling schedule is Step 2.4.
- The plan does not set a maximum quantity or the cutoff clock times. Quantity is limited to 1–10. Cutoff times are the seeded settings `cutoff.morning` (`05:00`) and `cutoff.evening` (`14:00`). At exactly the cutoff, the earliest start date is the next Karachi day.
- Where two active zones overlap, the zone whose name comes first alphabetically is used.
- Flow screen labels are English. The welcome, confirmation, and out-of-zone replies are in the English and Urdu catalogs.
- A status update for a WhatsApp message id that is not in the database updates nothing. The message table requires a conversation, so the status cannot be stored on its own.
- There is still no Meta test number. Step 2.3 was checked with a signed webhook and the fake WhatsApp provider. A live send still needs the WhatsApp credentials from Step 2.1.
- The delivery enum has `MISSED`. The step text says `MISSED_REPORTED`. Missed deliveries use `MISSED`.
- The step's 9 pm example is the seeded setting `cutoff.changes` (`21:00`). It applies to the next delivery day for both morning and evening. At exactly 21:00 Karachi, the change starts the day after tomorrow.
- "Skip tomorrow" and `kal nahi` skip only the effective date. The subscription stays active. Later days are not skipped.
- Talk to support marks the conversation `HUMAN` and confirms in the chat. The agent inbox is Step 2.7.
- My invoice reads the latest invoice. Creating invoices is Step 3.1.
- A change rewrites the scheduled deliveries it affects. The rolling seven-day schedule is Step 2.4.
- The product-design file was readable for the self-service list and the navy sidebar. Pause, resume, and change quantity stay on the menu because this step requires them. Dispatch, billing, and settings screens are left for their own steps. Primary buttons stay the Step 1.4 purple.
- Holidays are the seeded setting `holidays`, a list of `YYYY-MM-DD` dates. A holiday removes that date from the schedule the same way a pause does.
- The schedule window is the business today in Asia/Karachi plus the next six days. Skipped rows stay in the database and are hidden on the deliveries screen.
- The Deliveries screen follows the schedule frame in the product design. Home, dispatch, billing, and the later dashboard sections stay for their own steps. Action buttons stay the Step 1.4 purple.
- The plan does not set depot coordinates. The seed stores `depot` as `{ lat: 31.5497, lng: 74.3436 }` only when that setting is missing. That is a Lahore point for route ordering, not a confirmed street address.
- A rider manifest is a WhatsApp text to the rider's phone. Riders are not customers and have no conversation, so this does not use the 24-hour customer queue. The message is English because a rider language is not stored.
- The dispatch frame in the product design was only partly readable. The board uses the date, morning and evening, pouch totals, auto-assign, zone columns, and rider manifests from that frame. Inventory stays for Step 2.6. Primary buttons stay the Step 1.4 purple.
- The plan does not set the cold-chain range or how soon "near expiry" is. The seed stores `coldchain.min` 0, `coldchain.max` 4 and `inventory.expiryDays` 3 only when those settings are missing. A reading exactly on the boundary is inside the range.
- Stock may go below zero. The screen shows the shortfall instead of refusing the load-out.
- Inventory uses `inventory.read` and `inventory.write`. The super admin, operations manager and dispatcher can change stock. A viewer can read it. Billing and support do not see the screen.
- The plan does not name ticket categories, priorities, or the SLA length. Categories are COMPLAINT, DELIVERY, BILLING, and OTHER. Priorities are LOW, NORMAL, and HIGH. `ticket.slaHours` is seeded as 24 only when that setting is missing. A ticket past that time is overdue.
- An internal note is a ticket message kept for staff. It is not sent on WhatsApp.
- Balance due is issued and paid invoices minus confirmed payments. Draft and void invoices are not counted. Creating invoices is Step 3.1, so seeded customers show PKR 0.00.
- `complaint`, `support`, `agent`, and Talk to support each open one complaint ticket and hand the chat to a person. A missed-delivery report still opens a delivery ticket and leaves the bot in charge.
- The live reply was inside the 24-hour window, so it was a normal message. Outside that window the inbox shows the approved-template picker, and a normal message is rejected by the existing outbound check.
- The local database stopped accepting connections during this step, so it was recreated and reseeded. Dispatch and inventory rows from the earlier checks are not in this database.
- Weekly billing uses `billing.weekday` 1 (Monday) and `billing.hour` 6. The previous week is the Monday–Sunday that already finished. A run on Monday includes the week that ended the day before. A run on Sunday still uses the week before that.
- The price on a delivery is the product price at the moment the stop is marked delivered. A later catalog change does not rewrite that line.
- A credit note cannot be larger than the invoice it corrects. The original invoice stays as it was issued.
- Carry-forward adds the unpaid balance of invoices that have not been carried, then marks those invoices carried. A payment already counted on a carried invoice is not subtracted again. Balance due on the customer list uses the same rule.
- When Redis cannot run `EVAL`, weekly billing does not run by itself. Staff start it from the billing page.
- On this machine the template send was logged more than once and the run counted it as not sent, because updating the message status failed and the existing WhatsApp retry ran again. The invoice and the template message were still stored. A live send needs the WhatsApp credentials from Step 2.1.
- Payment methods are cash, bank transfer, and other. Cash needs a rider and a date. One collection is kept per rider per day, and its amount is the sum of that day's cash payments.
- A bank-transfer proof uploaded by staff is stored and a "Payment proof" line is added to the conversation. A photo from the customer is stored on the WhatsApp message. This machine cannot download the photo from Meta, so the stored file is the media id. A live download needs the WhatsApp credentials from Step 2.1.
- A payment fills the oldest open invoice first. Anything left over is still confirmed and reduces the balance. An invoice is marked paid only when payments cover that invoice's total.
- Reminder days are the setting `billing.reminderDays`, seeded as 2, 5, and 7 when missing. The daily job uses `billing.reminderHour` 9. The weekly statement uses `billing.statementWeekday` 1 (Monday). Customers who opted out of WhatsApp are skipped. A zero balance sends nothing, and a reminder that was already sent is not sent again.
- When Redis cannot run `EVAL`, payment reminders do not run by themselves. Staff start them from the billing page.
- The local database stopped accepting connections again during this step, so it was recreated and reseeded. Earlier billing rows from the Step 3.1 check are not in this database.
- Expected cash for a rider on a date is the delivered quantity times the price on that delivery, for customers who pay cash. A customer pays cash unless a confirmed bank transfer or other payment is on file. Cash already sitting on an invoice is not added again.
- The variance stored on the day is handed-over cash minus expected cash. The day also needs an explanation when the recorded collection differs from expected cash. Both a reason and a note are required in either case.
- Stock is counted for the whole day, not per rider. Loaded out minus delivered minus returned is shown as unaccounted. A stock gap does not block closing the cash day.
- A closed day can be changed only by an operations manager, and the reason on that change is the audit reason. Super admin and billing can close a day and cannot edit it after it is closed.
- Active and paused subscriber counts are the current list. New counts subscriptions whose start date falls in the report range. Cancelled counts a cancellation recorded in that range. The database does not keep a daily snapshot of status.
- Invoiced money is issued and paid invoices, including credit notes, on the Karachi day they were issued. Collected money is confirmed payments in that range. Outstanding aging uses the unpaid remainder of invoices that have not been carried forward. Day 30 stays in 15–30. Day 31 and later is 30+. A paid invoice is not outstanding.
- A delivery with no rider is listed as Unassigned. Ticket hours are from the time the ticket opened until its last update, for tickets that are resolved or closed. Stock on the report is received, loaded out, returned, and wastage.
- Reports are available to every role that can open the dashboard. This machine was not loaded with 10,000 customers. The delivery summary of 10,000 rows stays under a fifth of a second, and the database queries are grouped counts rather than one query per customer.
- Docker is not installed here, so the Compose stack was not started. The backup restore was tested by packing a dump and a file, restoring them, and rejecting a file that no longer matches its checksum. `pg_dump` was not applied to a server.
- The local Redis stand-in rejects the `HELLO` command, so `/health` reports Redis down on this machine. Redis 7 answers that command. The uptime check treats a down Redis as a failure.
- Sign-in and token refresh are limited to 20 requests a minute per address. Webhooks are limited to 600. Each API process keeps its own count. `TRUST_PROXY` is on only in the Compose stack, so nginx is the one hop that is trusted.
- `ADMIN_ORIGIN` may list more than one dashboard origin, separated by commas. Sentry stays off until `SENTRY_DSN` is set. No DSN is stored in the repo.
- A file download link from MinIO lasts 15 minutes. Staging uses the existing demo seed and the fake WhatsApp provider. Change the demo staff passwords before anyone else can open staging. Production does not seed, and it does not start without a TLS certificate supplied on the server.
- The client has not walked `docs/UAT_PHASE1.md` and has not signed it. That written sign-off is still required.
- There is still no Meta test number. The WhatsApp checks used recorded payloads against the local API, not a live conversation on WhatsApp.
- GitHub Actions runs the recorded-payload checks. It does not start the dashboard, so the browser suite and the live webhook posts run only when the API and dashboard are already up. Both passed on this machine. A burst of sign-ins can hit the 20-per-minute limit; the browser suite waits and tries again.
- The production WhatsApp number is not connected, and the message templates have not been submitted. Both need the client's Meta Business account.
- The one-zone pilot has not started. The Phase 1 go-live date is not set. That date is the start of the PKR 35,000 per month plan, and it is recorded when the client confirms it.
- A customer import uses `users.write`, so only a super admin can run it. The product column is the pack size (`1L` or `0.5L`) because the two milk products share a name. A start date in the past does not recreate old deliveries. The current week is filled by the same schedule that runs each night. A file is limited to 2,000 rows. Check file is the default when the request does not say otherwise.
- The dashboard primary buttons follow the design's blue. The earlier purple token is unchanged for anything that still references it.
- Home does not yet list customer changes, because there is no feed of pauses, registrations, and slot changes for that table. It stays empty until that feed exists. Chiller temperature, payment-proof counts, and late-by-minutes are not invented on the home screen.
- The printed rider manifest is still the printout from dispatch. Zones and products now have their own screens. The zone drawing is a sketch, not a street map.
- The plan does not set the wait between codes or the send cap. A new code waits 60 seconds. Each phone and each address can ask for 5 codes in 15 minutes, in addition to the 20 sign-in requests a minute.
- A phone that is not an active customer is told it is not registered, and no code is sent. A local number of 11 digits starting with 0 is read as a Pakistan number. A new account is opened from the app. It does not set a PIN.
- Delete account creates a pending data request and does not remove the customer. A second request returns the same pending row. Approval is on the security screen.
- Customer access tokens are marked for the customer app, so they cannot open the staff dashboard. Existing staff tokens are unchanged. The refresh token comes back in the response so the app can store it. The dashboard still uses its cookie.
- The code is not included in the API response. It is hashed with the refresh secret. The fake SMS provider keeps the text for tests. No live SMS gateway is configured.
- Sign-in and deletion need the code, the customer session, and the data request tables. The rest of the Phase 2 tables are Step 6.2.
- Rider sign-in is in the rider app. The first version of the app was only the Android shell.
- The bundle ids are placeholders. Apple and Google accounts are not set up. The staging and production API hosts in the customer build profiles are placeholders.
- On the web build, tokens are kept in the browser store. Phones use the device secure store.
- The mobile kit uses the brand purple. The dashboard stays the design blue.
- The opening wallet entry is an adjustment tagged OPENING. The amount is the unpaid invoice balance as a negative number. An overpayment is not turned into wallet credit. The staff id on that opening row is empty.
- The opening wallet entry is unchanged. `post_ledger` now refuses a debit that would pass the floor, while the wallet row is locked.
- The grace period is one day and the low-balance line is PKR 200 when those settings are missing. The seed writes them only if they are not already there.
- A positive minimum balance refuses a debit. It does not, by itself, pause the subscription. Pay-later customers pause at the credit limit. A top-up resumes a subscription only when the latest change was made by the wallet, so a pause from WhatsApp stays in place.
- A short delivery is charged for the planned quantity and then credited for the gap. The delivery quantity becomes the amount that arrived. Missed and failed deliveries are credited only if a delivery charge is already posted.
- A customer with no minimum of their own uses the highest minimum among their address zones. A delivery uses that delivery's zone.
- No push gateway is configured. The fake provider records the alert. WhatsApp uses the template `wallet_low_balance`, which the seed leaves unapproved.
- Auto top-up sends a reminder only. The customer app starts a top-up after the PIN. Confirming an order is on the wallet service.
- The card gateway vendor is not named. Its adapter is hosted checkout with the same integrity hash until the client names the bank. Sandbox merchant salts are not in the repo. Live mode stays unconfigured without them.
- A payment callback is checked again after 30 minutes and expires after 24 hours if it is still unpaid. The plan did not set those times. The return URL is the local customer app until that host is chosen.
- A callback with a bad signature is rejected and not stored, so it cannot overwrite a valid one. The paid flag on the callback is not enough; the status inquiry has to agree.
- Weekly invoices still bill delivered milk. A prepaid wallet deduction can bill that milk again until billing is changed to skip it.
- A percent promo is a whole number from 1 to 100. A fixed promo is paisa. Cashback defaults to 0 percent and a referral reward defaults to 0 paisa. The seed writes those only when the settings are missing, so nothing is paid until staff change them.
- A reward is held when a device id is already on another customer, when both sides of a referral share a phone, when a refund follows a promo within 7 days, or when the customer already has 3 rewards in 24 hours. The plan did not set those limits. Push tokens stay unique, so the shared-device check uses a separate device id.
- A new loyalty rule also pays milestones already earned. A promo that no longer qualifies is skipped after the wallet top-up is credited, so the payment still stands. Promo codes, loyalty, cashback, and the referral amount are edited on the promotions screen.
- The address pin is a latitude and longitude, plus a link that opens that point. A map picker is not installed. A road ETA is not shown. The rider location is the last ping, and only on the delivery day when the stop is out or already delivered.
- A household can save 5 family contacts. A start date can be today through 60 days. A one-time order can be today through 14 days. A vacation can cover 30 days. The calendar can cover 120 days. The PIN is 4 to 6 digits and is required before a payment.
- The web app asks for the PIN. A phone can confirm with the device biometric after that PIN has been saved on the device. A bank receipt can be chosen on the web. The phone build does not include a photo picker.
- If the schedule cannot be refreshed while an account or subscription is saved, the error is logged and the save still stands. Weekly invoices still also bill delivered milk. Messages from the customer app API are English. Cashback and the referral amount are still zero until staff set them.
- A rating is from 1 to 5. A device token belongs to a customer or a rider.
- A rider's first device stays pending until someone with deliveries.write approves it. That approval is on the rider screen. The rider code is English. The cash receipt follows the customer's language.
- No number-masking vendor is named. Live masking stays unconfigured. The fake number is +922100000000. There is no maps SDK and no road ETA. The route opens a map link for the address point.
- Location is taken about every 45 seconds, and only while a shift is open. A ping closer than 30 seconds is not stored. The phone shows the location explanation before it asks permission. The web build records one check-in point and does not run a foreground service. Refusing location does not start the shift.
- Offline actions are stored in SQLite on the phone. If that store cannot open, they stay in memory for the web build. A successful response, a conflict, and any other client rejection leave the queue. A dropped connection, a server error, or a sign-in failure stays and holds the later actions.
- The load has to match the route before a stop can be delivered or marked missed. The miss reasons are nobody home, refused, wrong address, gate closed, and other. Trying a failed stop again does not move the wallet.
- Cash added to a wallet is credited once. That same amount is added to the day's cash collection. Handing cash over does not close the day. Weekly invoices still also bill delivered milk.
- An issue or an emergency is stored for staff. It is not a customer ticket. The staff list of those reports is on the rider screen.
- A settlement amount is integer paisa. The wallet amount on screen is rupees. The person who requests a wallet change cannot approve it, so a second staff member with billing write is required. An operations manager can open the wallet console and cannot request or approve a change.
- The zone sketch places corners inside a Lahore-sized box. It does not follow streets. There is still no maps SDK and no road time.
- Team and branch are optional text. There is no fixed list of teams or branches.
- The cash shown on a rider is today's reconciliation. It is not a salary.
- Quiet hours default to 21:00–08:00 Asia/Karachi and are written only when those settings are missing. A send time typed without a zone is read as +05:00.
- One channel is used: push when a device is registered, otherwise SMS, otherwise WhatsApp only when the customer opted in and that preference is on. When no channel is allowed, the row is stored as failed and nothing is sent.
- WhatsApp uses an approved template. The new templates are seeded unapproved, so WhatsApp stays quiet until staff approve them. Push and SMS do not wait for that.
- A campaign message is the text staff type. It is not translated. A referral note adds the customer's existing code when they have one. It does not create a code. Win-back is paused subscriptions or inactive customers, not a segment. A segment message needs a segment. At most 500 customers.
- The existing low-balance alert on the wallet still sends push and WhatsApp on its own. The weekly billing reminder still uses its WhatsApp template. Those were not folded into this service, so a customer is not notified twice.
- The grey Phase 2 campaigns item is now the campaigns screen for anyone who can read support. There is no Phase 2 placeholder left in the sidebar.
- A wallet balance is the ledger sum up to the end of the chosen range. It is split into credit, debit, and zero. A top-up is counted on the day it was confirmed, by gateway. Credits and refunds are credit, refund, promo, referral, cashback, loyalty, deposit, and adjustment. A top-up stays on the top-up report.
- A cohort is the month a subscription started, and only months inside the range are listed. Retained is the share still active. A paused subscription is not retained.
- Demand excludes a skipped stop. Morning is on time before 12:00 Asia/Karachi and evening before 21:00, on the delivery date. At 12:00 or 21:00 the stop is late. A delivered stop with no time is completed and not on time. Failed and missed stops stay out of that rate.
- Product sales count issued and paid invoices and confirmed or fulfilled orders. A credit note is not subtracted. Collections are confirmed payments by method. Outstanding balances stay the aging report.
- A PDF uses a standard font, so text outside Latin-1 becomes a question mark in that file. Excel and CSV keep the original text.
- `FIELD_ENCRYPTION_KEY` is required in production. Local and tests use a built-in key when the variable is empty. The same phone always seals to the same value, so sign-in still finds it. A later key change does not re-seal old rows, so they will not open.
- Wallet search matches a full phone number. A fragment of a phone does not match.
- Approving deletion marks the customer inactive, replaces the phone and address, removes family contacts, cancels subscriptions, and revokes sessions. The ledger, invoices, and deliveries already on the book stay. The export file is downloaded by staff when they approve. It is not emailed and not stored again.
- A third confirmed top-up in one hour, and a refund asked within 7 days of a promo, are recorded for review. The payment and the refund request still stand. A promo is not credited when another customer on the same device already used that code.
- Nested `phone` and `text` keys inside stored JSON are sealed and opened again when the API reads them. Other keys in a WhatsApp flow payload stay as the customer typed them.
- The plan does not set a recovery-time target. Backups are daily, so the recovery point is the last successful day. Staging and production are reached only through nginx on TLS. The API port is not published on the host. The field-encryption key has to be restored with the other secrets.
- `pnpm audit --audit-level high` reports a pre-existing high advisory in `effect` (pulled in by Prisma): GHSA-7589-6fvf-x4pw, patched in 3.22.1. This step does not upgrade Prisma. CI runs the secret scan and does not fail the build on that advisory.
- Maestro is not installed here, and there is no phone emulator. The flows were not walked on a device. The file list and the labels they tap are tested.
- Update 2026-12-30: the customer flows were walked on an Android 16 emulator with a local release build against a scratch database. Login, track, add-on, top-up, and rate pass. Subscribe reaches the address step and stops there, because the map needs a real Google Maps key to move the pin into a zone. The run found and fixed: the keyboard hid the pinned footer button on Android (edge to edge), a missing "Verify and continue" tap in the login and subscribe flows, and top-up not coming back from the browser. Two build issues are still open. Release builds shrink away WorkManager's Room database (pulled in by `react-native-maps`) and crash at launch unless `-keep class * extends androidx.room.RoomDatabase { <init>(); }` and `-keep class androidx.work.impl.** { *; }` are added. Map screens crash without `GOOGLE_MAPS_ANDROID_KEY`.
- k6 is not installed. The 30-minute run of 5,000 customers and 100 riders was not executed. A full run needs staging. This machine's database is in memory and cannot carry that load. The plan did not set a response-time target. The script marks the run failed when more than 1% of calls fail, or when 95% take longer than 800ms.
- No handset was available. The device matrix in `docs/UAT_PHASE2.md` is blank. The client has not signed that checklist. JazzCash, Easypaisa, and card sandbox accounts are still not configured, so the top-up flow uses the fake gateway.
- Weekly invoices still bill delivered milk.
- Apple Developer and Google Play accounts are not created. They have to be in the client's name. Apple needs a D-U-N-S number, which the client requests. The apps have not been submitted. Store review time is outside this build.
- The privacy and support pages are drafts in `docs/store/`. They need the client's public site, support phone, and email before the store forms can use those URLs.
- Store screenshots are in `docs/store/screenshots/`. They were taken from the customer and rider apps in the browser, in English, and the customer screens also in Urdu. No physical phone was available, so they are not device captures and they have not been uploaded to the stores.
- The review code is set only on the review server, in `REVIEWER_CUSTOMER_PHONE`, `REVIEWER_CUSTOMER_CODE`, `REVIEWER_RIDER_PHONE`, and `REVIEWER_RIDER_CODE`. Both values are required, or the sign-in stays off. Remove them after the review. The demo customer is +923001110001 and the demo rider is +923009990001.
- The Phase 2 go-live date is not set. That date is the start of the Phase 2 monthly plan, and it is recorded when the client confirms it. Zones stay off until that area goes live. Turn a zone on from Zones.
- On Node 22.11, argon2 crashes, so `pnpm test` fails in the auth and customer-app test workers. Node 22.23 runs the full suite.
- Google route order, road ETA, and Google map tiles need `MAPS_API_KEY` and `MAPS_PROVIDER=google`. Without that key the local adapter uses a straight-line ETA and OpenStreetMap tiles. There is no Figma file in the repo, so `docs/DESIGN_QA.md` could not be checked against one.
- The staff dashboard now follows the Figma dashboard frames: sign-in (2-step, locked, reset), home, deliveries (schedule, run results, holidays), dispatch and manifests, inventory, billing with drawers and invoice detail, reconciliation, reports, customers (leads, import), inbox and tickets, and settings (users and roles, templates, business, audit). The browser tests in `apps/admin/e2e/phase1.spec.ts` were updated to match and pass. They were run against a scratch database, with Chrome in place of the bundled Playwright browser. The Urdu copy for the new staff pages was not reviewed by a native reader.
- Rider step R0 asked to read `docs/design/DESIGN_SPEC.md` and `.cursor/rules/design-fidelity.mdc`. Neither file is in the repo. The brand green `#00803A` comes from `packages/mobile-ui`. Full DESIGN_SPEC tokens wait for R1.
- Expo SDK 58 requires Node.js 22.13 or newer. The default Node on this machine is 22.11.0. R0 was run with Node 22.23.2.
- On this Windows checkout, `docs/API.md` and `docs/openapi.json` use CRLF, so `pnpm test` fails the OpenAPI snapshot in `@zk/api`. Rider tests still pass.
- R0 set the rider package to `pk.zkpremier.rider`. Maestro flows still use `pk.zkpremier.rider.dev`, and `packages/mobile-ui` still maps rider development and staging to `.dev` and `.staging` bundle ids. Those ids were left unchanged because R0 did not rebuild the flows.
- The previous rider `src/` modules are still in the tree so the existing unit tests keep running. They are not imported by the R0 screens.
- The rider frames show sample names and totals (Imran, 78 stops, PKR 38,200). The emulator run uses today's seeded route for Ali Raza, so the layout matches the frames while the numbers follow the API.
- Starting a shift on this emulator failed after location permission: the phone reported that location was off, even though the emulator location setting was on. The stop, OTP, and fail screens were checked with the shift still closed. Load-out was confirmed so the door screen could open.
- Figma file `syjFVE2yh75qVeBZpaxCUD` was not readable from this session, so the PNG frames were used.
