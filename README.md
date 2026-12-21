# Mana Service Provider Portal

Independent React + TypeScript portal for the Mana ecosystem.

## Local development

From the frontend workspace root after installing pnpm dependencies:

```sh
pnpm --filter '@manacommunityapp/service-provider-portal' dev
```

The shell restores the cookie-backed Mana session, supports sign-in/sign-out, and applies the shared `service-provider` access rule before mounting the workspace. `/services` supports provider registration for the current community and manages offerings after backend verification. `/requests` lists assigned provider requests and supports accept/decline; `/work-orders` lists provider-owned work, edits schedules/checklists/materials through the provider progress API, and applies the backend's allowed status transitions. Backend ownership and tenant checks remain authoritative. Technician management and invoices still need their source API and permission mapping.
