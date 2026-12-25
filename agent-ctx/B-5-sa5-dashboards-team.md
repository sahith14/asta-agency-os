# B-5 — SA5 Dashboards & Team module (work log + final report)

Scope: founder/global dashboard, video production dashboard, team module, APIs:
- `src/app/app/page.tsx` (upgraded)
- `src/app/app/video/page.tsx` (upgraded)
- `src/app/app/team/page.tsx` (upgraded)
- `src/app/api/overview/route.ts` (extended, backward-compatible)
- `src/app/api/video/dashboard/route.ts` (updated)

## Files delivered
| File | Change |
|---|---|
| `src/app/api/overview/route.ts` | Kept every existing response field; added `videoStats`, `finance`, `departmentBreakdown`, `recentActivity` |
| `src/app/api/video/dashboard/route.ts` | 22-stage + CANCELLED zero-filled `stageCounts` (active projects only), `planProgress`, 14-day `upcomingShoots`, `missingFootage`, `overdueEdits`; kept old `totals`/`recentDeliverables` |
| `src/app/app/page.tsx` | 9 summary cards (6 base + 3 finance-gated), overdue alert, department performance bars, unified activity feed (pipeline + audit), quick links, kept active-projects / my-tasks / upcoming sections |
| `src/app/app/video/page.tsx` | 23-row clickable pipeline funnel (`?status=X` links), per-plan progress bars (N/agreed done), missing-footage + overdue-edits panels, kept totals cards + latest activity |
| `src/app/app/team/page.tsx` | Department filter row + grouped card directory (roles, department, employment status, joined, lead, workload chips), full add-employee dialog (primary role from full ROLE_LABELS, extra-roles multi-select w/ filter, title, phone, department auto-by-role, employmentStatus, teamLeadId) → one-time password dialog with copy; kept OWNER edit/reset/deactivate/reactivate flows |

## API response shapes (new/changed fields only)

`GET /api/overview` — additive:
```
videoStats: { activeMonthlyPlans, videosInProduction, videosAwaitingClient, videosDeliveredMonth, overdueVideos }
finance: { monthlyRevenue, outstandingPayments, activeRetainers } | null   // null when !can(user,'finance.read')
departmentBreakdown: [{ department, employeeCount, openWork }] | null       // null for non-global readers
recentActivity: [{ id, fromStatus, toStatus, changedByName, reason, createdAt,
                   deliverable: { id, title, reference, number, projectId, projectName } }]  // last 15, scoped
```
`GET /api/video/dashboard` — additive (totals/stageCounts/upcomingShoots/recentDeliverables kept):
```
planProgress: [{ id, projectId, projectName, projectReference, client, periodLabel, periodStart,
                 agreed, total, done, inProduction, awaitingClient, cancelled }]
missingFootage: [{ id, title, reference, status, updatedAt, deadline, projectName, clientName }]
overdueEdits:   [{ id, title, reference, status, deadline, editorName, projectName, clientName }]
```

## Definitions / deviations (documented decisions)
- **videosInProduction** = stages IDEA..SOCIAL_PREP (15 stages); awaiting client counted separately.
- **overdueVideos** = deadline < now AND status not in {DELIVERED, ARCHIVED, CANCELLED}.
- **monthlyRevenue** = sum(agreedPrice) of ACTIVE video projects that have a monthly plan (VideoProject).
- **activeRetainers** = sum(agreedPrice) of ALL active projects (both divisions) — total retained contract value, distinct from monthlyRevenue.
- **outstandingPayments** = per client: sum(SENT/OVERDUE invoices) − payments recorded against those invoices or unallocated payments (invoiceId null); clamped at 0 per client.
- **Finance figures** gated by `can(user,'finance.read')` (RBAC capability) — a superset of the old OWNER|SUPPORT_FINANCE hard-coded list, still server-side enforced; existing `counts.invoicesOutstanding` keeps its original gating untouched.
- **Video dashboard scope** now aggregates ACTIVE projects only (DISCOVERY/IN_PROGRESS/REVIEW, not archived); scoped-role OR filter extended to all 7 crew fields (writer/dop/photographer/qc/social + editor/videographer).
- **Missing footage** = SHOOTING|FOOTAGE_UPLOADING with updatedAt older than 3 days. **Overdue edits** = deadline < now AND status in FOOTAGE_READY..SOCIAL_PREP.
- Funnel links use `/app/video/deliverables?status=X` — SA1 owns consuming the param on that page (currently the page filters client-side only; the param is harmless).
- `/api/team` GET reused unchanged (already returns department/roles/workload). `/api/team/[id]` PATCH is OWNER-only with a 7-role subset — left untouched per ownership; edit dialog therefore keeps the API-supported role subset.
- Department select in Add dialog auto-defaults to the role's department (`ROLE_DEPARTMENTS`); "No department" is not offered because the API always defaults it server-side.

## Verification
- `bunx tsc --noEmit` — clean for all 5 owned files (only remaining repo errors are in SA1's in-progress `video/deliverables/[id]/page.tsx`).
- `bunx eslint` on the 5 owned files — zero problems.
- Live smoke tests as Founder on the running dev server: `/api/overview`, `/api/video/dashboard`, `/api/team` POST/GET all return correct real-DB data; scoped-role probe (VIDEOGRAPHER) confirmed zero-scope aggregates, `finance: null`, `departmentBreakdown: null`, audit 403. Probe employees + their audit entries removed afterwards; founder password restored to the seed credential.
- Browser (agent-browser) checks: all three pages render with live data — 9 summary cards, department bars, activity feed, 23-row funnel, plan progress, overdue edits "4d late", team cards grouped by department, add-employee dialog -> temporary-password dialog -> Copy works (toast) -> directory reload. Zero page/console errors.
- `tail -30 dev.log` — only healthy 200 responses; the 5 old `⨯ PrismaClientValidationError` entries predate this work (stale prisma client era, clientVersion 6.19.2) and are unrelated.
- NOTE (environment, pre-existing): `dev.log` stopped appending lines at some point (tee pipe stalled) — the dev server itself is healthy and hot-reloading; verification was done via direct HTTP requests which all returned 200 with current code.
