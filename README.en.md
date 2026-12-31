# Duka — Shop management, even offline

[![CI](https://github.com/sandratraraoelison/gestion-stock/actions/workflows/ci.yml/badge.svg)](https://github.com/sandratraraoelison/gestion-stock/actions/workflows/ci.yml)

**Duka** is a management app for small shops: stock, sales, PDF invoices and customer credit. It
keeps working **without a connection** and syncs sales when the network comes back, with conflict
handling that a shopkeeper can understand.

> **Live demo**: https://gestion-stock-bice.vercel.app — click **“Tester sans compte”** (demo shop already filled with 18 products, 3 customers and 7 days of sales). The first load may take 30 to 60 s (Render free tier wake‑up). Locally: `docker compose up -d --build`, then http://localhost:3000.

French README: [`README.md`](README.md). Deeper architecture notes (in French):
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Features

| Area | What it covers |
| --- | --- |
| **Roles** | `OWNER` (patron) and `SELLER` (vendeur). Sellers sell and take payments; only owners edit products and stock or create seller accounts. |
| **Stock** | Stock-in, sale stock-out, inventory adjustments, low-stock thresholds, unit per product (piece, kg, sack…), movement history, guarded conditional updates. |
| **Sales** | Touch-friendly checkout, cart, optional customer, full/partial/credit payment, sequential invoice numbers `V-00001`. |
| **PDF invoices** | A4 PDF generated server-side (pdfkit) with items, totals, paid amount, remaining balance and payment history. |
| **Customer credit** | Credit balance per customer, partial payments, overpayment protection. |
| **Offline** | IndexedDB local database, operation outbox, automatic and manual sync, visible conflict resolution. |
| **Dashboard** | Today's sales, cash collected, credit, low-stock alerts, 7-day chart, top products — computed locally so it works offline. |

## Screenshots

Real captures from the demo shop:

| Login / “Tester sans compte” | Dashboard |
| --- | --- |
| ![Login](docs/screenshots/01-login.png) | ![Dashboard](docs/screenshots/02-dashboard.png) |
| **Checkout** | **Synced sale and PDF invoice** |
| ![Checkout](docs/screenshots/03-caisse.png) | ![Sale](docs/screenshots/04-vente.png) |
| **Products and stock** | **Version conflict in the Synchronisation panel** |
| ![Products](docs/screenshots/05-produits.png) | ![Conflict](docs/screenshots/06-conflit.png) |

## Architecture

```mermaid
flowchart LR
    subgraph Client["Next.js 15 PWA — apps/web"]
        UI["React pages & components"]
        R["repository.ts<br/>local read / write"]
        IDB[("IndexedDB<br/>products · customers · sales · outbox")]
        SE["Sync engine sync.ts"]
        UI --> R --> IDB
        UI --> SE
        SE --> R
        R -- "queued operations" --> SE
    end
    subgraph Server["NestJS — apps/api"]
        SYNC["SyncController / SyncService<br/>push + pull"]
        CORE["Business cores<br/>SalesCore · InventoryCore · CustomersCore"]
        REST["REST API"]
        SYNC --> CORE
        REST --> CORE
    end
    DB[("PostgreSQL")]
    SE -- "POST /api/sync" --> SYNC
    SYNC -- "results + changes" --> SE
    CORE --> DB
```

### Monorepo layout

```
apps/api       NestJS 11 + Prisma 6 + PostgreSQL (auth, products, customers, sales, invoices, sync, dashboard)
apps/web       Next.js 15 App Router + Tailwind 4 PWA (IndexedDB offline layer, sync engine, UI)
packages/shared DTO types, sync operation types, pure business rules (planSale, planPayment)
docs           architecture notes, 1-minute video script, screenshots folder
```

## Offline mode and synchronisation

The UI only reads and writes IndexedDB. The server stays the source of truth for stock and invoice
numbers.

1. **Offline mutation**: the sale, payment, product edit or stock adjustment is written locally and
   appended to the `outbox` queue with a client-generated UUID.
2. **Optimistic display**: effective stock and customer credit include pending operations
   (`lib/offline/overlay.ts`). A page reload loses nothing.
3. **Push** (`POST /api/sync`): operations are sent in chronological batches. Each one is idempotent
   (client IDs) and applied in its own database transaction.
4. **Pull**: the response returns everything changed since the last server timestamp (`since`).
   Entities with active local operations are never overwritten.
5. **Conflicts**: each operation gets `applied`, `duplicate`, `conflict` or `rejected`. Conflicting
   operations stay in the queue and show up in the Synchronisation panel:

| Conflict | Example | Resolution |
| --- | --- | --- |
| `insufficient_stock` | Two devices sell the last item offline | **Retry** (after a stock adjustment) or **Cancel sale** (stock effect disappears) |
| `stale_version` | Product edited on another device | **Keep my version** (re-applied on the latest server version) or **Use server version** |
| `overpayment` | Payment exceeds remaining balance | **Retry** or **Discard** local payment |
| `sku_taken`, `invalid_*`, not found | Deleted or invalid reference | **Discard** safely |

## Stack and technical choices

| Layer | Choice | Why |
| --- | --- | --- |
| Front | **Next.js 15 + React 19 + Tailwind CSS 4** | Installable PWA, simple routing, flexible hosting. |
| Local data | **IndexedDB via `idb`** | Structured, transactional, offline storage without heavy dependencies. |
| API | **NestJS 11 + Prisma 6 + PostgreSQL 16** | Clear modules, DTO validation, versioned SQL migrations. |
| Auth | **JWT + BCrypt**, global guards | Stateless, works with offline sessions; roles enforced server-side. |
| PDF | **pdfkit** | Direct generation in the API, no system dependency. |
| Shared | **`@gestion/shared`** | The same sale rules run on the server (truth) and in the checkout (offline). |
| Tests | **Jest + ts-jest** | Sale/payment rules, sync operation validation, role guard, cart, dashboard, effective stock/credit. |
| Infra | **Docker Compose + GitHub Actions** | Reproducible environment; CI runs types, tests, builds and Docker image builds. |

Other practices: integer Ariary amounts, per-shop isolation (`shopId` in JWT), transactional sales,
optimistic concurrency with `Product.version`, strict validation of client-sent sync operations,
typed domain errors, factored UI primitives (`Button`, `Input`, `Modal`, `Badge`, `Card`, `StatCard`,
`EmptyState`, business modals), pure tested helpers.

## Run locally

### Docker (recommended)

```bash
cp .env.example .env
docker compose up -d --build
```

- Web: http://localhost:3000
- API: http://localhost:4000/api (health: `/api/health`)

Migrations run when the API container starts. Optional seed account:

```bash
docker compose exec api npx tsx prisma/seed.ts
# patron@duka.mg / vendeur@duka.mg — password: demo1234
```

### Manual development

Requires Node 20.9+ (24 recommended) and PostgreSQL (e.g. `docker compose up -d db`).

```bash
npm install
cp .env.example .env
npm run build:shared
npm run prisma:generate -w @gestion/api
npm run prisma:migrate -w @gestion/api
npm run db:seed                # optional
npm run dev:api                # http://127.0.0.1:4000/api
npm run dev:web                # http://127.0.0.1:3000
```

## Tests

```bash
npm run typecheck              # TypeScript, API + web
npm run test                   # Jest: API (32 tests) + web (16 tests)
npm run build                  # API + web production builds
```

CI (`.github/workflows/ci.yml`) runs type checks, tests, builds and Docker image builds on every
push and pull request.

## Try offline mode in 2 minutes

1. Open checkout and make a sale.
2. In browser DevTools → **Network** → **Offline** (or turn Wi-Fi off). The header badge shows
   “Hors ligne”.
3. Make a sale, record a payment, adjust stock: everything still works and the badge counts pending
   operations.
4. Go back online: sync starts automatically. Local sales receive their `V-…` number and the PDF
   invoice becomes downloadable.
5. **Conflict**: go offline, sell more than the available stock, then reduce that stock from another
   device so the server refuses the sale. Back online, the Synchronisation panel lets you retry or
   cancel the sale.

## Deployment

The web image inlines `NEXT_PUBLIC_API_URL` **at build time**: pass your public API URL.

```bash
NEXT_PUBLIC_API_URL=https://api.example.com/api \
WEB_ORIGIN=https://example.com \
JWT_SECRET=a-long-random-secret \
docker compose up -d --build
```

Put an HTTPS reverse proxy (Caddy, Nginx, Traefik) in front of ports 3000 and 4000.

**Managed hosting (Vercel + Render + Neon)**: step-by-step guide in
[`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) (French): Next.js front on Vercel (root `apps/web`),
Docker API on Render via `render.yaml`, PostgreSQL on Neon (`DATABASE_URL`). Variables:
`NEXT_PUBLIC_API_URL` on Vercel, `WEB_ORIGIN` and `JWT_SECRET` on Render.

## Known limits

- The service worker caches the app shell; the first visit needs a connection.
- Customer deletion and payment refunds are out of scope.
- The product catalogue is not paginated (deliberate for a small shop).
- The one-minute video still needs to be recorded; the shot list is in
  [`docs/VIDEO_SCRIPT.md`](docs/VIDEO_SCRIPT.md) (French).
