# Progress

Checklist of every step in `docs/BUILD_PLAN.md`. A step is done only when its "Done when" checks pass and `pnpm lint && pnpm typecheck && pnpm test` is green.

## Phase 1

### Stage 1: Discovery and design (Days 1–4)

- [x] Step 1.1: Monorepo scaffold
- [ ] Step 1.2: Phase 1 database schema
- [ ] Step 1.3: Auth, roles and audit log
- [ ] Step 1.4: Adapters and design system

### Stage 2: WhatsApp registration, subscriptions, dispatch and CRM (Days 5–14)

- [ ] Step 2.1: WhatsApp Cloud API integration
- [ ] Step 2.2: WhatsApp registration via Flows, plus zone check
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

## Questions

- Docker is not installed on this machine, so `docker compose up` was not run. `/health` was checked against a local Postgres-compatible server and a Redis listener instead.
- Prisma 7 requires Node.js 22.12 or newer. The Node installed on this machine is 22.11.0. This step was verified with Node 22.23.5.
- A PostgreSQL 18 Windows service is already listening on port 5432. `infra/docker-compose.yml` publishes Postgres on 5432, so that service has to be stopped or the host port changed before Compose can bind it.
