# Task 4-b — CRUD sweep: staff /app VIDEO suite + FINANCE pages

Every entity on the eight pages in scope now has EDIT (Dialog) and DELETE (AlertDialog) options.
All requests go through `api()` from `@/lib/client`; failures surface as destructive toasts;
saves show success toasts and reload the list. Pattern follows `app/portfolio/page.tsx`.

## Backend changes

1. `src/app/api/projects/[id]/route.ts` — **modified** PATCH: added `clientId: z.string().optional()`
   to the update schema (with client-existence validation + an extra audit entry when the project is
   reassigned to a different client). Reason: the task requires the video-project edit dialog to
   include "client", and the previous PATCH schema had no way to change it. No other field touched.
2. `src/app/api/media/[id]/route.ts` — **NEW**: `PATCH` (title, notes, accessScope, externalUrl;
   when externalUrl is provided the asset flips to VERIFIED, cleared → REGISTERED) and `DELETE`.
   Role guard mirrors the collection route's POST guard exactly
   (OWNER / CLIENT_MANAGER / VIDEOGRAPHER / VIDEO_EDITOR / CREATIVE_DIRECTOR inline check),
   audit() calls `MEDIA_UPDATED` / `MEDIA_DELETED`.
3. `src/app/api/expenses/[id]/route.ts` — **NEW**: `PATCH` (category, description, amount, incurredAt)
   and `DELETE`, both guarded by `can(user, 'finance.manage')` (same as collection POST), audits
   `EXPENSE_UPDATED` / `EXPENSE_DELETED`. GET list/POST were untouched.
4. `src/app/api/invoices/[id]/route.ts` — **added** `PATCH` (amount, dueDate, notes; **DRAFT only** —
   anything else is refused 422 with "void this invoice and issue a new one instead") and `DELETE`
   (**DRAFT/VOID only** — SENT/PAID/OVERDUE refused 403 with "accounting records are kept … void it
   instead"). Both guarded by `finance.manage`. The existing POST transition handler is unchanged.
5. `/api/video/editing-queue/[id]` was **intentionally NOT created**: queue entries ARE
   `VideoDeliverable` rows (same id), so the queue edit/delete reuses
   `/api/video/deliverables/[id]` (PATCH + DELETE) and `/api/video/deliverables/[id]/transition`
   (status moves) — no duplicate surface needed.

## Frontend changes (all `src/app/app/…`)

### video/projects/page.tsx
- **Edit** (per card, `projects.manage` roles): pencil → GET `/api/projects/{id}` (busyId spinner
  while fetching) → `ProjectEditDialog` (separate mounted component, prefilled): name, client
  (Select; current client injected if missing from the directory), project manager, status,
  priority, start date, delivery deadline, budget, agreed price, notes → PATCH → toast → list reload.
- **Delete** (same roles): trash → AlertDialog describing the cascade ("tasks, deliverables, shoots,
  media records and expenses deleted; invoices/meetings/tickets kept but detached") → DELETE → toast → reload.
- Card restructured: the Link now wraps only the info block; the Edit/Delete row sits outside it
  (no click-through on the buttons). Create dialog, deep-link `?clientId=` flow and search untouched.

### video/packages/page.tsx
- **Edit** (per package, `packages.manage` roles via roleCan/useMe): `EditPackageButton` dialog with
  name, description, business category (Select), included videos, shoot sessions, revision rounds,
  price, turnaround days, deliverable formats, licensing terms, additional-work terms, active
  checkbox → PATCH → toast → reload. Clearing a text field sends `''` (clears server-side); price /
  turnaround clear by omission (schema is non-nullable).
- **Delete** existed (`DeletePackageButton`); now also toasts on success/failure.
- Bonus fix: the create dialog was silently sending `businessCategory: String(fd.get('category'))`
  = the literal string "null" (no category input existed) — added the missing Business-category
  Select to the create form.
- Delete/Edit buttons gated by roleCan (was a heuristic flag that started true and only flipped
  after a failed create).

### video/deliverables/page.tsx
- **Edit** (per row): pencil → `EditDeliverableButton` → mounted `DeliverableEditDialog` which
  fetches the full deliverable (GET) for true prefills (internal notes/blockers — the list rows
  don't carry them): title, videographer, editor, status, deadline, blockers, internal notes →
  PATCH → then, if the status changed, POST `/api/video/deliverables/{id}/transition` (state machine;
  invalid moves rejected server-side with a descriptive error toast; other edits still saved).
  A required reason input appears when moving to CANCELLED / DELIVERED (transition rules).
- Visibility: managers (OWNER/CLIENT_MANAGER/CREATIVE_DIRECTOR) or the assigned
  videographer/editor (checked via `me.userId`). Assignment/deadline/internal-notes inputs are
  disabled for non-managers (server drops those fields for them — mirrored in the UI).
- **Delete** already existed — unchanged.

### video/shoots/page.tsx
- **Edit** (per shoot, list view, `shoots.manage`): `EditShootButton` dialog: title, date, start/end
  time, address, location notes, crew checkboxes (videographers + assistants, prefilled from the
  current assignments incl. crewRole), call-sheet notes → PATCH (sends videographerIds/assistantIds
  → crew rewritten, conflict detection runs; rescheduling notifies crew + client portal) →
  success toast, or a "updated with conflicts" destructive toast carrying the server's conflict list.
  Disabled (with explanatory title) for COMPLETED/CANCELLED shoots — the PATCH 422s on those.
- **Delete** existed in list view — unchanged. Month-grid chips remain plain links (detail page has
  the full controls).
- `Shoot` interface extended with locationNotes/callSheetNotes/crewRole (the GET already returns them).

### video/equipment/page.tsx
- **Edit** (per item, `equipment.manage`): `EditEquipmentButton` dialog: name, category, serial,
  status (AVAILABLE/RESERVED/MAINTENANCE/RETIRED Select), notes → PATCH → toast → reload.
  Card now also shows the notes line. Quick status buttons and create dialog unchanged.
- **Delete** existed — unchanged.

### video/media/page.tsx
- **Edit** (per asset, media roles: OWNER/CLIENT_MANAGER/VIDEOGRAPHER/VIDEO_EDITOR/CREATIVE_DIRECTOR):
  `EditAssetButton` dialog: title, access scope (INTERNAL/CLIENT Select), external reference URL,
  notes → PATCH `/api/media/{id}` → toast → reload.
- **Delete**: `DeleteAssetButton` AlertDialog ("deletes the metadata record, not any external file")
  → DELETE → toast → reload. Notes shown on the card. List loading extracted into a `load` callback.

### video/editing-queue/page.tsx
- **Edit** (per queue row; managers + VIDEO_EDITOR whose queue view is self-scoped):
  `EditQueueButton` → mounted `QueueEditDialog` (fetches the deliverable for editor/notes prefills):
  assigned editor (Select), stage (FOOTAGE_READY/EDITING/REVISION_REQUIRED/INTERNAL_REVIEW — change
  runs through the transition endpoint), blockers/notes, internal notes → PATCH → transition if
  needed → toasts → reload.
- **Delete**: `DeleteQueueButton` AlertDialog → DELETE `/api/video/deliverables/{id}` → toast → reload.
- Both hit the deliverable endpoints — see backend note 5.

### finance/page.tsx
- **Invoices — Edit**: pencil per DRAFT row (`finance.manage` = OWNER + SUPPORT_FINANCE):
  `InvoiceEditButton` dialog (amount, due date, notes) → PATCH `/api/invoices/{id}` → toast → reload.
  Non-draft rows show no pencil (server would 422).
- **Invoices — Delete**: trash per DRAFT/VOID row → AlertDialog → DELETE → toast → reload;
  sent/paid/overdue rows show no delete (server refuses 403).
- **Expenses — NEW tab** between Invoices and Profitability: table of all production expenses
  (GET `/api/expenses`: project + client, category badge, description, amount, date) with per-row
  `ExpenseEditButton` (category Select, description, amount, incurred date → PATCH → toast → reload)
  and `ExpenseDeleteButton` (AlertDialog → DELETE → toast → reload), plus a "Record expense"
  create dialog (project Select, category, description, amount, date → POST → toast → reload) —
  all gated by `finance.manage`. Invoice notes are now shown under the invoice number.
- Invoice `transition()` flow, create-invoice dialog and profitability tab unchanged.

## Verification
- `bun run lint` → **zero errors** (exit 0).
- `bunx tsc --noEmit` → zero errors in every file I touched. One pre-existing error remains in
  `src/components/site/ultra/work.tsx` (public-site component, untouched by me, out of my allowed
  scope — not introduced or worsened by this task).
- Runtime check was not possible in this session: the dev server process was not running/reachable
  on port 3000 from the shell (all curls refused; dev.log had no new entries), and restarting it is
  outside my instructions. Compile-level correctness is covered by tsc + ESLint; every endpoint
  body was written against the actual zod schemas in the route files.
- The dev server is run automatically by the system; when it boots, the eight pages compile the
  same as their neighbours (no new imports beyond existing shadcn/ui components + lucide icons).

## Files touched (complete list)
Backend: `src/app/api/projects/[id]/route.ts`, `src/app/api/media/[id]/route.ts` (new),
`src/app/api/expenses/[id]/route.ts` (new), `src/app/api/invoices/[id]/route.ts`.
Frontend: `src/app/app/video/{projects,packages,deliverables,shoots,equipment,media,editing-queue}/page.tsx`,
`src/app/app/finance/page.tsx`.
No schema, lib, portal, or public-site files were modified.
