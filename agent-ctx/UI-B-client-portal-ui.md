# Task UI-B — Client portal assignment UI, client admin, settings timezone, finance gating

**Files changed (only these four):**
- `src/app/app/projects/[id]/page.tsx`
- `src/app/app/clients/[id]/page.tsx`
- `src/app/app/settings/page.tsx`
- `src/app/app/finance/page.tsx`

Backend endpoints were read and confirmed (not modified): `api/projects/[id]/portal-access/route.ts` (GET/PUT/POST), `api/clients/[id]/route.ts` (GET/PATCH/POST/PUT/DELETE), `api/clients/[id]/users/[userId]/route.ts` (PATCH), `api/settings/route.ts` (GET/PUT — already accepts `businessTimezone` enum).

## 1. Project detail page (`src/app/app/projects/[id]/page.tsx`)

- Added `useMe()` (from `@/components/app-shell`) + `roleCan` (from `@/lib/rbac-shared`) to `ProjectDetailPage`; derived `canManageProjects` (`projects.manage` = OWNER/CLIENT_MANAGER) and `canManageFinance` (`finance.manage` = OWNER/SUPPORT_FINANCE).
- **New `PortalAccessCard` component** (rendered in the Overview tab, after the stats grid / Brief / video-contract-snapshot cards, gated on `canManageProjects`):
  - Loads `GET /api/clients/{clientId}` (org portal-user list) and `GET /api/projects/{id}/portal-access` (current assignment) in parallel; skeleton rows while loading, destructive Alert on load error.
  - Card "Client portal access" + CardDescription: "By default every active portal user of {client.name} can see this project in their portal. Restrict it to specific people, or invite someone new by email."
  - Checkbox list (shadcn `Checkbox`, whole row is a `<label>`, `max-h-96 overflow-y-auto`) of the org's portal users: name + email + Active (emerald) / Deactivated (muted zinc) Badge; checked state highlights the border (`has-[[data-state=checked]]:border-primary/50` — verified the Tailwind v4 output emits `:has([data-state="checked"])`).
  - Live hint below the list: 0 checked → "No restrictions — all portal users of {client.name} see this project."; N checked → "Restricted to N portal users — uncheck everyone to restore the default."
  - "Save access" → `PUT /api/projects/{id}/portal-access` `{userIds}` → success toast (message depends on restricted vs default-open) + reload of card data and page.
  - "Invite by email" section (border-separated): Name + Email form → `POST /api/projects/{id}/portal-access`. On `temporaryPassword !== null` opens a one-time Dialog showing the email + monospaced temporary password with a Copy button (`navigator.clipboard`, "Copied" feedback, clipboard-failure toast) and the warning "Shown only once — the user must change it at first sign-in." If `alreadyHadAccess` → info toast "Already has access"; existing user newly granted → "Access granted" toast. Invite errors render inline.
  - Empty state (org has no portal users): dashed-border hint pointing at the invite form; Save button hidden (nothing to restrict).
- **Finance gating (bug fix):** `ExpensesTab` now takes `canManage`; the "Record expense" button + dialog are only rendered when `roleCan(me.role, 'finance.manage')`. The expense LIST/table stays visible to everyone who can open the page.

## 2. Client detail page (`src/app/app/clients/[id]/page.tsx`)

- `ClientDetail` interface extended with `isActive: boolean` (present in the GET response).
- Added `useMe()`/`roleCan` → `canManage` (`clients.manage` = OWNER/CLIENT_MANAGER).
- **Header** is now a flex-wrap row: title/contact line + "Archived" muted badge when inactive, and (gated) action buttons:
  - "Edit client" → controlled Dialog pre-filled with name, businessCategory (Select with the same 12 categories as the clients list page; falls back to "Other" if the stored value is custom), contactName, contactEmail, contactPhone, address, notes (Textarea) → `PATCH /api/clients/{id}` → toast + refresh. Empty optional fields are sent as `undefined` (API zod schema treats `''` as invalid for contactEmail).
  - "Archive client" (destructive button) → AlertDialog confirm → `DELETE /api/clients/{id}` (soft archive) → toast; "Restore client" when archived → `PATCH` `{isActive:true}`.
- **Portal users table:** status column now shows an Active (emerald) / Deactivated (muted zinc) Badge; deactivated rows render at reduced opacity. For `canManage` roles an Activate/Deactivate `Switch` (aria-labelled per user) sits in the actions cell next to the untouched "Reset password" button → `PATCH /api/clients/{id}/users/{userId}` `{isActive}` → toast (deactivation toast notes sessions are revoked immediately). Helper copy above the table (gated): "Deactivating a portal user revokes their active sessions immediately — they cannot sign in until you reactivate them." Table wrapped in `overflow-x-auto` for mobile. "Add portal user" + password reset flows untouched.

## 3. Settings page (`src/app/app/settings/page.tsx`)

- Hardcoded `DEFAULT_TIMEZONE = 'Asia/Kolkata'` + `TIMEZONE_OPTIONS` (the exact 12 supported zones) in the page — did NOT import `@/lib/time` (server-only, imports Prisma).
- Extracted the General tab form into a `GeneralSettingsForm` component that only mounts once settings are loaded, so its `timezone` state initialises lazily from `settings.businessTimezone` (validated against the list, default Asia/Kolkata). This avoids `setState`-in-effect, which the project's `react-hooks/set-state-in-effect` lint rule forbids.
- Added "Business timezone" Select (between Support email and QC checklist) with helper "Used by ASTA AI, task reminders and agenda views. Default: Asia/Kolkata."; value is always sent in the PUT body (`businessTimezone`).
- `agencyName` field already existed — added the helper text "Shown in the admin and portal headers." per spec.
- Access-requests tab untouched (parent keeps its own `busy` for approvals).

## 4. Finance page (`src/app/app/finance/page.tsx`)

- Added `useMe()`/`roleCan` → `canManageFinance` (`finance.manage` = OWNER + SUPPORT_FINANCE).
- "New invoice" button + dialog hidden for roles without the capability (was rendering for CLIENT_MANAGER → 403 on submit).
- Invoice row actions (Send / Mark paid / Void) only rendered when `canManageFinance`; other roles see a muted "—" instead. Invoice list and profitability tab remain visible to everyone who can open the page.

## Deviations & environment notes

1. **Settings page restructure (inner component):** the spec asked for a Select on the existing form; the straightforward `useState` + `useEffect` sync tripped the project's `react-hooks/set-state-in-effect` lint error. Solved by mounting the form only after settings load (lazy state init) — no behaviour change.
2. **Prisma client regeneration + dev-server restart (environment, no source changes):** the pre-existing `/api/projects/[id]/portal-access` route 500'd ("Unknown field `portalAccess`") because the running dev server (started 02:01) held a Prisma client generated before `ProjectPortalAccess` was added to the schema. I ran `bun run db:generate` (schema already contained the model; the SQLite table already existed) and restarted the dev server via the official mechanism (`touch next.config.ts` — no content change) so the fresh client loaded. All four endpoints my UI calls were then verified end-to-end (portal-access GET/PUT/POST incl. `alreadyHadAccess`, client PATCH/DELETE/restore, portal-user PATCH activate/deactivate, settings PUT `businessTimezone`).
3. **Test data fully cleaned up:** created (then removed) a test project, two test portal users, portal-access rows, my login sessions, the `businessTimezone` AppSetting row, and my test AuditLog entries via direct SQLite — the DB is back to its pre-test state (0 projects, original single portal user, client fields restored, 21 pre-existing audit rows).
4. **Gating style:** used `roleCan(me.role, capability)` (the canonical RBAC helper) rather than hardcoding role arrays — for `projects.manage`/`clients.manage` this is exactly OWNER + CLIENT_MANAGER, matching the spec's role lists and the server-side `can()` checks the endpoints enforce.

## Verification

- `bun run lint`: **zero errors project-wide** (also resolves the transient `PortalAccessCard` not-defined error noted in UI-A's record — it caught the file between my two edit batches).
- `bunx tsc --noEmit`: no errors in any of the four files (remaining project errors are pre-existing in `src/lib/ai-tools.ts` / `api/ai/memories/route.ts`, untouched).
- Dev server (after restart): all four pages render 200 with an authenticated OWNER session; dev.log clean.
- Tailwind v4 emits the `:has([data-state="checked"])` variant used by the portal-access checkbox rows (verified in the served CSS).
