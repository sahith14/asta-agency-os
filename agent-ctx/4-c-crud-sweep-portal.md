# Task 4-c — CRUD sweep: CLIENT PORTAL pages (tickets edit/delete OPEN-gating, notification deletes)

**Task ID: 4-c.** Read UI-EDIT-8 / UI-B records first for conventions; this record follows the same format.

**Files changed (5):**

| # | File | Change |
|---|------|--------|
| 1 | `src/app/api/portal/tickets/route.ts` | MODIFIED — DELETE handler now also rejects tickets whose status is not OPEN (409 "Only open requests can be withdrawn. Reply on the thread if you need it closed."), in addition to the existing clientId ownership + staff-reply guards. GET/POST/PUT/PATCH untouched. |
| 2 | `src/app/portal/support/page.tsx` | MODIFIED — the Withdraw (delete) button now renders only while `t.status === 'OPEN'` (previously rendered for every ticket incl. RESOLVED/CLOSED). The Edit dialog (`EditTicketDialog`, PATCH subject/body/priority) and `DeleteTicketButton` (AlertDialog, DELETE `?ticketId=`) already existed and were wired to the route's exact payload shapes — verified, not rebuilt. |
| 3 | `src/app/api/notifications/[id]/route.ts` | NEW — DELETE handler that deletes one notification only when `userType` + `userId` match the caller. Uses `getAuthUser` + the identical ownership check of the sibling `[id]/read` route (the notifications API serves portal and staff from the same endpoint — sibling routes `route.ts` / `[id]/read` / `read-all` all use `getAuthUser`, not requireClientUser/requireStaff; a mismatched owner gets 404, unauthenticated gets 401). |
| 4 | `src/app/portal/notifications/page.tsx` | MODIFIED — per-item delete: `Trash2` ghost icon button (destructive colour, aria-label per title) beside the existing Mark read action; `onClick` does `preventDefault + stopPropagation` so it never fires the Link wrapper; controlled `AlertDialog` with `deleteTarget` state (portfolio-page pattern) confirms and calls `DELETE /api/notifications/{id}` via `api()`; success toast + `load()` reload, failure → destructive toast with `err.message`. |
| 5 | `src/app/app/notifications/page.tsx` | MODIFIED — identical per-item delete for the staff notifications list (same component pattern, same endpoint). |

## Pages in scope, verified with NO changes (agency-owned data — no client-side edit/delete added)
- `portal/projects` — read-only project/shoot/deliverable progress view. No destructive actions exist; none added.
- `portal/deliverables` — existing comment/approve actions intact (`ReviewDialog` → `POST /api/portal/overview` with decision/comment/timecode). No edit/delete added.
- `portal/invoices` — read-only billing table. No edit/delete added.
- `portal/deliveries` — read-only delivered-files list. No edit/delete added.

## Behaviour matrix (client tickets — final rules)
| Action | Visible when | API guard |
|--------|--------------|-----------|
| Edit (Dialog: subject, priority, body) | status OPEN **and** no visible replies | PATCH: clientId ownership + status OPEN + no EMPLOYEE reply → else 409 |
| Withdraw (AlertDialog) | status OPEN | DELETE: clientId ownership + status OPEN (NEW) + no EMPLOYEE reply → else 409 |
| Reply on thread | status ≠ CLOSED (existing) | PUT (existing) |

## End-to-end verification (curl against the running dev server, Bearer sessions created directly in SQLite, all test data fully removed afterwards — DB verified back to pre-test state)
1. `GET /api/notifications` (client) → own notification listed.
2. `DELETE /api/notifications/{own}` → `{deleted:true}`; repeat → 404.
3. `DELETE` of an EMPLOYEE-owned notification id with a client session → 404 (ownership enforced, no cross-leak).
4. `DELETE /api/notifications/{own}` with the staff (OWNER) session → `{deleted:true}` — staff delete works from /app on the same endpoint.
5. Client ticket lifecycle: POST → 201; PATCH (edit subject/body/priority while OPEN) → 200 with updated fields; DELETE → `{deleted:true}`; GET list → empty.
6. OPEN-only guard: second ticket flipped to RESOLVED → DELETE → 409 "Only open requests can be withdrawn…"; PATCH → 409 "…picked up by our team…".
7. Employee session hitting `/api/portal/tickets` → 403 "Client portal access required" (requireClientUser distinction intact).
8. dev.log: every hit above logged with the expected status (200/201/403/404/409), no compile/runtime errors.

## Lint
- `bunx eslint` on the five files above → **zero errors**.
- Project-wide `bun run lint` ran **clean immediately after my edits**; a later re-run shows 3 transient errors in `src/app/app/video/deliverables/page.tsx` + `src/app/app/video/projects/page.tsx` — files a **concurrent agent task is writing right now** (missing `DialogTrigger`/`AlertDialogTrigger` imports, one set-state-in-effect), outside this task's allowed write scope (`src/app/app/**` except notifications). Not touched, per constraints.
- `bunx tsc --noEmit` on my files: clean (remaining project errors are the same concurrent-agent files + pre-existing `src/components/site/ultra/work.tsx`).

## Notes for the next agent
- `DELETE /api/portal/tickets` semantics are now: own + OPEN + no employee reply on the thread. UI shows the withdraw button only for OPEN tickets; if a staff member (incl. internal replies) has engaged, the server returns a 409 surfaced as a destructive toast.
- Notifications are per-user rows (`userType` + `userId`); the new `[id]` DELETE is the only destructive notifications endpoint — `read`/`read-all` remain the only other mutations.
- Test-data hygiene: sessions, throwaway client/portal user, test tickets/replies, generated staff notifications and audit rows from this sweep were all deleted; counts verified (0 tickets, 1 pre-existing notification, 0 leftover audit rows with my prefixes).
