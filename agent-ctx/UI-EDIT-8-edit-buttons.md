# Task UI-EDIT-8 — Consistent Edit capability on 7 admin pages

**Files changed (only these seven — all frontend-only):**
- `src/app/app/projects/page.tsx` (Task 1)
- `src/app/app/video/projects/page.tsx` (Task 2)
- `src/app/app/team/page.tsx` (Task 3)
- `src/app/app/tasks/page.tsx` (Task 4)
- `src/app/app/contacts/page.tsx` (Task 5)
- `src/app/app/finance/page.tsx` (Task 6)
- `src/app/app/clients/[id]/page.tsx` (Task 7)

No backend file was modified. All PATCH bodies were verified against the actual zod schemas in the route files before wiring.

## 1. Website projects list (`app/projects/page.tsx`)
- Pencil `Edit {name}` ghost icon button top-right of each card (next to Priority/Status badges, inside the card's `<Link>` — wrapped in a `<span onClick={preventDefault+stopPropagation}>` so clicking it never navigates). Visible only for `roleCan(me.role,'projects.manage')`; disabled for all cards while one fetch is in flight; `Loader2` spinner replaces the pencil on the fetching card.
- `startEdit(id)` → `GET /api/projects/{id}` → `setEditProject(full)`. Fetch failure → destructive toast, no dialog.
- Renders `<ProjectEditDialogAutoOpen>` (new small wrapper component in this file): mounts the imported `ProjectEditDialog` (from `@/app/app/projects/[id]/page`) and auto-opens it via a `useEffect` + `triggerRef.current?.click()` on a `sr-only` trigger passed through the component's existing `trigger` prop. `ProjectEditDialog` manages its own open state and re-syncs its form from the `project` prop, so this is the only way to open it pre-populated from outside without touching that file.
- `onSaved={() => { loadProjects(); setEditProject(null) }}` — reload without navigation + unmount. Cancel just closes (component's own behaviour); clicking the pencil again refetches and reopens (editProject is nulled at fetch start, guaranteeing remount → auto-open).
- `type FullProject = ComponentProps<typeof ProjectEditDialog>['project']` derives the unexported `Detail` type without touching the detail page.
- Team directory: added one mount-time `GET /api/team?pageSize=100` into the existing `managers` state (mirrors the detail page; the create dialog's lazy fetch is untouched). `/api/team` is staff-visible, so the mount fetch is safe for all roles that can open the page.

## 2. Video projects list (`app/video/projects/page.tsx`)
- Identical wiring to Task 1 (pencil per card next to the StatusBadge, `ProjectEditDialogAutoOpen` wrapper, mount-time team fetch). Video contract fields (revision allowance, platforms, objective, locations, contract notes) come free via `project.videoProject` — verified the "Video contract details" section renders pre-populated for a VIDEO_PRODUCTION project.

## 3. Team (`app/team/page.tsx`)
- Added `phone: string | null` to the staff row type (GET /api/team already returns `phone`; it was just undeclared).
- Pencil per row in the Owner-only actions cell (next to existing Reset), `onClick={() => { setEditing(s); setEditError(null) }}`.
- Edit dialog: controlled `open={!!editing}` + uncontrolled `<form key={editing.id}>` + FormData (exact pattern of the calendar page's meeting editor). Fields: Full name, Role Select (mirrors the page's `ROLES` const — the 7 staff roles, NO CLIENT, matching PATCH zod; current role injected as an extra option if it's ever outside the list), Job title, Phone, Account status Select (Active/Deactivated → `isActive` boolean).
- Body sent: `{ name, role, title, phone, isActive }`. Empty title/phone strings are valid per schema and clear the field. Success → "Team member updated" toast + `loadStaff()` (new helper; existing inline fetches untouched). Errors inline destructive Alert.

## 4. Tasks (`app/tasks/page.tsx`)
- Pencil per task row between the status Select and the delete button, with the same hover-reveal classes as the delete button (`sm:opacity-0 sm:group-hover:opacity-100 …`, always visible on touch).
- Edit dialog (same controlled+FormData pattern): Title, Description textarea, Assignee Select (page's existing `team` state, `none` → `null`), Priority (LOW/MEDIUM/HIGH/URGENT), Status (TODO/IN_PROGRESS/BLOCKED/DONE), Due date (`type="date"`, sent as `new Date(v+'T23:59:59.000Z').toISOString()` or `null`).
- **Only form-managed fields are sent**: `{ title, description, assigneeId, priority, status, dueDate }` — see mismatch note below re `projectId`.
- Success → "Task updated" toast + `load(mine, overdue)` (preserves current filters). Errors inline Alert.

## 5. Contacts (`app/contacts/page.tsx`)
- `Contact` interface extended with `notes: string | null` (GET already returns it).
- Card top row restructured into name/meta + actions cluster: pencil Edit + trash Delete ghost icon buttons.
- Edit dialog: Name (required), Job title, Email (type=email), Phone, Company, Notes (Textarea, max 2000) — all pre-populated. Body: `{ name, email: v || undefined, phone, company, jobTitle, notes }` (email cannot be cleared — see mismatch notes; other cleared fields send `''` which the schema accepts and clears).
- Delete: `window.confirm('Delete this contact?')` → `DELETE /api/contacts/{id}` → "Contact deleted" toast + `loadContacts()`; failure → destructive toast.
- Added `useToast` + `Textarea` imports (page previously had no toasts).

## 6. Finance (`app/finance/page.tsx`)
- `Invoice` interface extended with `notes: string | null` (GET returns full records).
- Pencil per invoice row in the actions cell for `canManageFinance` rows, **skipped when `status === 'PAID'`** (verified in browser: PAID row shows no pencil; VOID/DRAFT/SENT/OVERDUE do).
- Edit dialog: Amount (number, required), Due date (`type="date"`, sent as `new Date(v+'T23:59:59.000Z').toISOString()` or `null` to clear), Notes (Input, max 2000, `''` clears).
- Success → "Invoice updated" toast + `load()`. **All errors (incl. 422 "already paid") surface as destructive toasts** per spec — dialog stays open for retry. `issuedAt` is NOT sent (form doesn't manage it).

## 7. Client detail (`app/clients/[id]/page.tsx`)
- Pencil per portal-user row before the activate/deactivate Switch (`canManage` gated — PATCH requires OWNER/CLIENT_MANAGER = `clients.manage`).
- Edit dialog (controlled+FormData): Name (required), Email (type=email, required), Account status Select (Active/Deactivated). Body `{ name, email, isActive }`. Reuses the page's shared `busy` + `editError` (both cleared on open, so no cross-dialog leakage).
- 409 duplicate-email errors render inline in the dialog (verified in browser with a staff-clash email — exact API message shown). Dialog description documents that email changes revoke sessions.

## Endpoint/field mismatches found (NOT hacked around)
1. **`PATCH /api/tasks/[id]` has NO `projectId`** — the task brief claimed it accepts `projectId?`, but the zod schema (`src/app/api/tasks/[id]/route.ts`) only accepts `title, description, status, priority, assigneeId, dueDate, reminderAt, recurrence`. The edit dialog therefore has no project field and never sends one. (It also accepts `reminderAt`/`recurrence`, which the dialog intentionally doesn't manage, per "only send fields the form manages".)
2. **Contact email cannot be cleared** — PATCH schema is `email: z.string().email().optional()` (not nullable, `''` fails `.email()`). The dialog sends `undefined` when empty (email unchanged); every other field clears with `''`.
3. **Task PATCH silently drops fields for non-managerial assignees/creators** — server-side, only `status`/`description` are applied for them (title/assignee/priority/dueDate are ignored without error). Edit button is not role-gated (spec didn't ask); managerial roles get full editing.
4. **Invoice PATCH refuses PAID with 422** (expected) — UI already prevents this by hiding the pencil on PAID rows; the 422 path only matters for races and is toasted destructively.

## Environment fix applied (no source change)
`GET /api/projects/[id]` was returning **500** ("Unknown field `assignments` for include statement on model `Project`") because the running dev server held a Prisma client generated before the `ProjectAssignment` relation was added to the schema (same stale-client issue UI-B hit; schema + SQLite table already had it). Ran `bun run db:generate` and reloaded the dev server via `touch next.config.ts`. This also fixed the pre-existing `meeting.findMany` 500 in `/api/overview` (stale client, not a code bug).

## Verification
- `bunx tsc --noEmit` → **zero errors**.
- `bun run lint` → **zero errors** (whole project).
- All 7 routes return 200 authenticated (307 → /login unauthenticated, as before).
- **End-to-end in a headless browser as OWNER** (agent-browser): projects-list pencil → dialog auto-opens pre-populated → changed priority → toast + card refresh without navigation → cancel path → reopen path → revert; video project edit incl. video-contract section save (revisionAllowance persisted, verified via GET); team member job-title edit/save/reopen/revert; contact edit (all 6 fields incl. notes) + delete via native confirm; invoice edit on draft + PAID row has no edit button; portal-user edit + 409 inline error + successful save. All API bodies also round-trip-verified with curl using the exact dialog payloads.
- Test data left behind (sandbox, clearly labelled): one CANCELLED video project "UI-EDIT-8 Video Test" (no project DELETE endpoint exists) and one PAID + one VOID test invoice for OVIANTO CAFE. The temp contact was deleted.
