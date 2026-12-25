# Task UI-A — Admin Tasks + Calendar page upgrades

**Files changed (only these two):**
- `src/app/app/tasks/page.tsx`
- `src/app/app/calendar/page.tsx`

## Tasks page (`src/app/app/tasks/page.tsx`)
- Extended `Task` interface with `reminderAt: string | null`, `recurrence: string | null`, `overdue: boolean`.
- New-task dialog: added optional "Reminder" (`Input type="datetime-local"`, name `reminderAt`, converted via `new Date(value).toISOString()`, omitted when empty) and "Repeats" Select (No repeat / Daily / Weekly / Monthly → `recurrence` DAILY/WEEKLY/MONTHLY or omitted). POST body extended accordingly.
- Task rows: red "Overdue" outline Badge (rose palette, same as `STATUS_COLORS.OVERDUE`) next to the status Select; Bell icon + `fmtDateTime(reminderAt)` and Repeat icon + Daily/Weekly/Monthly label appended to the meta line (icon spans with `title` tooltips).
- "Overdue only" filter checkbox next to "Only mine" — fetches `/api/tasks?pageSize=100&overdue=true`, combinable with `&mine=true`. Also initialises from `?overdue=true` URL param (mirrors existing `mine` behaviour). Empty state reads "No overdue tasks" when the filter is active.
- Delete per row: trash button (`size="icon" variant="ghost"`, `text-muted-foreground hover:text-destructive`, `sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100`, always visible on mobile/touch), AlertDialog confirm "Delete task?" → `DELETE /api/tasks/[id]` → success toast + list refresh; failures (incl. 403) shown as destructive toast via `useToast()` from `@/hooks/use-toast` (project convention — the app does NOT use `sonner` imports; Toaster is mounted in root layout).
- Status change (`setStatus`) refreshes with current `mine`/`overdue` filters, so recurrence-spawned next occurrences appear after marking DONE.
- Header: added the explanatory line about reminder delivery + recurring spawn.
- Cleanup: removed dead unused `sendError` state in the main component (TaskDetail keeps its own).

## Calendar page (`src/app/app/calendar/page.tsx`)
- Fetches `/api/tasks?pageSize=100` alongside meetings/shoots/clients/projects (failure falls back to empty list, non-blocking). Non-DONE tasks with a `dueDate` are merged into the chronological agenda (same flat sorted list design the page already used — the page had no date-group headers, so tasks slot in by datetime).
- Task entries: `ListChecks` icon, title, "Due {datetime}", priority badge (`PriorityBadge`), red "Overdue" badge when `overdue`, "task" kind label; whole card is a `Link` to `/app/tasks` (hover border like other link-cards).
- Meeting rows: hover-revealed Edit (pencil) + Delete (trash) icon buttons (`sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100`, visible on touch). Visible only for roles OWNER / CLIENT_MANAGER / CREATIVE_DIRECTOR / WEB_DEVELOPER via `useMe()` from `@/components/app-shell` (matches `meetings.manage` capability in `src/lib/rbac-shared.ts`).
- Edit dialog: pre-filled title, date/start/end (local-time helpers `toDateInput`/`toTimeInput` round-trip the ISO timestamps), location, notes (new Textarea), and read-only client/project selects. PATCHes `/api/meetings/[id]` with only the fields the API accepts (title/startAt/endAt/location/notes); inline destructive Alert for errors (e.g. 400 end-before-start), success toast + agenda refresh.
- Delete: state-driven AlertDialog ("Delete meeting?") → `DELETE /api/meetings/[id]` → success/error toast + refresh.
- Extracted `refreshMeetings()`; create dialog now uses it (behaviour unchanged).
- Copy updates: subtitle "Meetings, shoots, and task due dates in one view."; empty state "No meetings, shoots, or task due dates in the next 60 days". Loading skeletons, error alert, responsive layout untouched.

## Deviations from spec
1. **Edit dialog client/project are read-only (disabled selects), not editable.** Verified `PATCH /api/meetings/[id]` zod schema only accepts `title/startAt/endAt/location/notes` — sending clientId/projectId would be silently stripped by zod, so editable selects would lie to the user. They are still pre-filled per spec; a dialog description notes they're fixed after scheduling.
2. **Toast library:** spec suggested `sonner` if used — the project uses shadcn's classic `useToast` (`@/hooks/use-toast`, Toaster in root layout, same pattern as `src/app/app/team/page.tsx`). Used that instead.
3. **Edit success toast added** (spec didn't require it, but it matches team-page conventions and confirms the save).
4. **"Overdue only" also reads `?overdue=true` from the URL** — mirrors the existing `?mine=true` deep-link pattern on this page.
5. Location/notes are sent as empty strings when cleared (API schema is `optional()` not `nullable()`, so `''` is the only way to clear; empty string renders as blank).

## Verification
- `bun run lint`: no errors in either file (sole remaining project error is `projects/[id]/page.tsx` `PortalAccessCard` — another agent's file, untouched).
- `bunx tsc --noEmit`: no errors in either file.
- Dev server compiles both routes cleanly (dev.log).
