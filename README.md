# Mana Service Provider Portal

Independent React + TypeScript portal for the Mana ecosystem.

## Local development

From the frontend workspace root after installing pnpm dependencies:

```sh
pnpm --filter '@manacommunityapp/service-provider-portal' dev
```

The shell restores the cookie-backed Mana session, supports sign-in/sign-out, and applies the shared `service-provider` access rule before mounting the workspace. `/services` supports provider registration for the current community and manages offerings after backend verification. `/requests` lists assigned provider requests and supports accept/decline; `/work-orders` lists provider-owned work, edits schedules/checklists/materials through the provider progress API, and applies the backend's allowed status transitions. Backend ownership and tenant checks remain authoritative. Technician management and invoices still need their source API and permission mapping.

- The workspace selector offers the current community and community profiles owned by the authenticated account. Workflows wait for an explicit workspace when multiple profiles exist. Services registration and reads use the selected community; a missing profile opens registration instead of silently falling back to another profile.

- Assigned requests and work orders support Previous/Next pagination with the server's record/page counts, using 50 records per request. A page that disappears after an action returns to the last available page. Loading failures show a retry state rather than an empty list, and write controls wait for successful loading. Responses from previous workspace/page loads are ignored.
- Successful registration updates the parent workspace profile list immediately, so Requests and Work Orders can recognize the new profile without signing in again. Failed profile/catalog loading does not display an enabled registration form. The Services heading stays visible during loading.
- Work-order progress rejects a scheduled end before or equal to the start. Concurrent mutations are blocked until the active action finishes.

Run `npm run test:provider` with Node 24 or newer for the provider pagination contract tests. CI runs these tests before the production build. Local verification passed five contract tests and TypeScript/production builds. A dedicated synthetic provider in an isolated database now verifies the second page of 55 requests and work orders. The Work Orders view has one list pager and shows five cards on page two; the populated browser test caught and removed an accidentally repeated pager inside every card. A live API check also verified acceptance of an assigned synthetic request.
