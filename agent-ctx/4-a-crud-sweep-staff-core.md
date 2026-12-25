# Task 4-a — CRUD sweep: staff /app core pages (edit + delete for every entity)

## Scope
Staff admin pages under `src/app/app/`: clients (list + detail), clients/portal-access,
contacts, enquiries, team, calendar (meetings), tasks, notifications.

Audit result: enquiries page already had full triage-edit (status / assigned-to / notes /
follow-up via the "View & triage" dialog) plus DeleteEnquiryButton (AlertDialog ->
DELETE /api/enquiries/[id], gated by enquiries.manage) — no gaps found, no changes made.

## API routes changed / added

1. `src/app/api/team/[id]/route.ts`
   - PATCH: added `email` to the updateSchema (z.string().email().max(200).optional()).
     Email change is treated as an identity change: normalised (trim+lowercase), checked
     for uniqueness across BOTH Employee and ClientUser tables (409 on clash), sessions
     revoked, audited as TEAM_EMAIL_CHANGED. Response now also returns email/title/phone.
   - NEW `DELETE` export (requireRole ['OWNER'] like its siblings): soft delete — sets
     isActive=false, deletes all EMPLOYEE sessions + password reset tokens, audits
     TEAM_DEACTIVATED. Refuses with 403 "Cannot deactivate the last active Owner —
     promote another team member to Owner first" when the target is the last active OWNER.

2. `src/app/api/notifications/[id]/route.ts` — NEW file.
   - `DELETE` handler using getAuthUser (same style as the sibling [id]/read route):
     deletes one notification only when userType + userId match the caller, 404 otherwise.

3. `src/app/api/team/route.ts`
   - GET: added owner-only `?includeInactive=1` support so the Team page can list
     deactivated accounts and re-activate them (PATCH { isActive: true }).

## UI changes (all 'use client', shadcn Dialog + AlertDialog, api() from '@/lib/client',
## toast from '@/hooks/use-toast', busyId pattern, Pencil/Trash2/Loader2 icons)

### /app/clients/page.tsx
- Edit dialog per client card (prefilled): business name, status (Active/Archived -> isActive),
  business category, contact name/email/phone, address, notes -> PATCH /api/clients/[id].
- Delete (archive) per card: AlertDialog -> DELETE /api/clients/[id] (soft archive per API).
- Buttons inside the Link-wrapped card use preventDefault + stopPropagation.
- Gated by roleCan(me.role, 'clients.manage'). Toasts on success/failure; list reloaded.

### /app/clients/[id]/page.tsx
- Header "Edit client" dialog (same fields as above) + "Delete" (archive) AlertDialog;
  after archive the user is routed back to /app/clients.
- Portal users table gained, per row (OWNER/CLIENT_MANAGER only):
  - Edit dialog (name, email, access Active/Deactivated) -> PATCH /api/clients/[id]/users/[userId]
  - Revoke/Restore access one-click toggle -> same PATCH with { isActive }
  (existing "Reset password" kept).

### /app/clients/portal-access/page.tsx
- Per row: Edit dialog (name, sign-in email, access) -> PATCH /api/clients/[id]/users/[userId].
- Deactivate/Reactivate button (Ban/RotateCcw icons) -> PATCH { isActive } (deactivation
  revokes sessions server-side). Status column now also shows a "Deactivated" badge.
- Existing hard Delete (AlertDialog -> DELETE /api/clients/portal-access) and Resend kept.

### /app/contacts/page.tsx
- Edit dialog per contact (name, job title, email, phone, company, linked client —
  'none' sends clientId: null to unlink) -> PATCH /api/contacts/[id]. Gated by
  roleCan(me.role, 'contacts.manage') (OWNER / CLIENT_MANAGER / SUPPORT_FINANCE).
- Delete per contact: AlertDialog -> DELETE /api/contacts/[id], gated to
  OWNER / CLIENT_MANAGER (mirrors server-side guard). Toasts + reload.

### /app/team/page.tsx
- Edit dialog per member (name, email, role, job title, phone) -> PATCH /api/team/[id]
  (OWNER only, like every action on this page).
- Deactivate per member: AlertDialog ("Deactivate team member?") -> DELETE /api/team/[id]
  (labels it Deactivate; the server soft-deletes + revokes sessions).
- "Show deactivated" owner toggle (includeInactive=1) + per-row "Re-activate"
  -> PATCH { isActive: true }; deactivated rows are dimmed with a badge.

### /app/calendar/page.tsx
- Meetings only (shoots are read-only here): per-row Edit dialog (title, date, start/end
  time, location, notes; prefill uses local-time formatting, save validates end > start)
  -> PATCH /api/meetings/[id].
- Delete per meeting: AlertDialog -> DELETE /api/meetings/[id], gated by
  roleCan(me.role, 'meetings.manage'). Toasts + reload; create form unchanged.

### /app/tasks/page.tsx (verified existing edit/delete; gaps filled)
- DeleteTaskButton now toasts on success ("Task deleted") and failure (was silently
  swallowed). Inline status Select failure also toasts. Removed an unused sendError state.

### /app/notifications/page.tsx
- Per-item Delete button (Trash2) -> AlertDialog -> DELETE /api/notifications/[id];
  works inside Link-wrapped notifications (preventDefault + stopPropagation).
- Existing "Mark read" / "Mark all as read" untouched. Toasts + reload + busyId spinner.

## Verification
- `bunx eslint <my 11 touched files>` — zero problems.
- `bunx tsc --noEmit` — zero errors in any file I touched.
- `bun run lint` — my files contribute zero errors. (At the time of writing, transient
  errors existed in src/app/app/video/** and src/components/site/ultra/work.tsx which
  belong to a concurrent agent's task, not this scope; re-checked until clean — see report.)
