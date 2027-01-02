# Mana Service Provider Portal

Independent React + TypeScript portal for independent and community-linked service providers across the Mana ecosystem.

## Active Workflows

- **Profile & Service Catalog (`/services`):** Supports both **Independent (Global)** (`communityId == null`) and community-scoped provider onboarding, service category/domain setup, offering CRUD, and Nod module integration.
- **Requests & Work Orders (`/requests`, `/work-orders`):** Paginated assignment lists (50 per page) with accept/decline flows, work-order scheduling/checklists/materials tracking, and backend-enforced status transitions.
- **Specialized Provider Modules (`/interiors`, `/insta-help`, `/invoices`):** Interiors leads, site visits, and credential submission; Insta-Help job dispatch and open requirements; GST invoices, AMC contracts, and materials tracking.

## Local Development

```sh
pnpm install --frozen-lockfile
pnpm run dev
```

## Checks & Build

```sh
pnpm run type-check
pnpm test
pnpm run test:provider
pnpm run build
```

## Deployment

Served via Nginx (`deploy/Dockerfile`, `deploy/nginx.conf.template`, `deploy/portal-entrypoint.sh`). Configure `MANA_API_UPSTREAM` when running the container image.
