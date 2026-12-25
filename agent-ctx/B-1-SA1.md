# SA1 — Content Planner + Deliverable Workspace (Task B-1)

## Scope delivered

The heart of the monthly video production workflow: the Monthly Content Planner,
the full individual-video deliverable workspace, the videos list, the monthly
plans page, and the four APIs that power them.

## Files created / changed

### Pages (all `'use client'`, premium white/neutral styling, loading + error + empty states)
- `src/app/app/video/planner/page.tsx` (NEW) — Monthly Content Planner.
  Plan select (`/api/projects?serviceType=VIDEO_PRODUCTION&pageSize=100`),
  plan header (client, periodLabel, agreedVideoCount, PM / content manager /
  lead DOP / lead editor / social manager via team directory), grid of numbered
  video cards (number, title, StageBadge, script-readiness indicator from the
  latest brief JSON, writer/editor chips, due date + overdue). Card actions:
  assign-writer select → PATCH, script-stage transitions (WRITING→CONTENT_REVIEW
  submit; CONTENT_REVIEW→CONTENT_APPROVED / back to WRITING with required
  feedback dialog). `?projectId=` deep link (lint-safe external-system pattern).
- `src/app/app/video/deliverables/[id]/page.tsx` (REBUILD) — the deliverable
  workspace. Header "Video NN — Title" + reference + client/project/period +
  StageBadge + deadline; locked banner ("Client approved version locked")
  disabling crew/brief editing; stage-progression card driven by
  `allowedTransitions` from the detail API (reason dialog for CANCELLED /
  DELIVERED / locked-reopen; footage-backup verify gate). Tabs: Brief (all
  BRIEF_FIELDS + durationSec, version-on-save, approve action, version history
  with expandable field view), Crew (7 assignment selects + deadline → PATCH),
  Versions (list with reviewStatus/changeSummary/uploader + inline preview;
  multipart upload with real progress bar), Discussion (DeliverableComment
  thread, pinned first, pin for managers), Timeline (statusHistory). Sidebar:
  production details, read-only socialContent summary, linked shoots.
- `src/app/app/video/deliverables/page.tsx` (UPDATE) — videos list grouped by
  monthly plan (or filtered by plan/stage + search); number, StageBadge, crew
  avatars, deadline with overdue highlight, social status, versions/notes
  counts; kept the edit dialog (now 22-stage) + delete; `?projectId=` deep link.
- `src/app/app/video/projects/page.tsx` (UPDATE) — monthly plans list: period
  label, full monthly team (names via team directory), agreedVideoCount,
  delivered progress + top-stage distribution (from the video list API), links
  to planner/videos/project. "Create monthly plan" dialog (client, package,
  periodStart→periodLabel auto, PM, content manager, lead DOP, lead editor,
  social manager, agreed count → POST /api/projects with the documented body),
  "Duplicate to next month" confirm → the new duplicate API. Kept edit + delete.

### APIs (server-side permission enforcement in every route)
- `src/app/api/video/deliverables/[id]/brief/route.ts` (REWRITE) — GET returns
  `{ brief, briefs }` with parsed JSON content; POST body = briefSchema (+ optional
  `approve: true`): content → NEW CreativeBriefVersion v(n+1) (never overwrites;
  `approve` marks it INTERNAL_APPROVED); approve-only marks the latest version.
  Access: manager roles or crew; write: briefs.edit or crew; approve:
  briefs.approve; briefs frozen while the deliverable is locked. Audits +
  notifies the writer on approval.
- `src/app/api/video/deliverables/[id]/comments/route.ts` (NEW) — GET/POST
  internal thread; author = session employee (id/name/type/role); permission
  manager roles OR any crew member of the video (validated via crew fields);
  `isPinned` for managers only; pinned-first ordering; audited.
- `src/app/api/video/projects/[id]/duplicate-next-month/route.ts` (NEW) — POST
  (projects.manage): creates a NEW Project + VideoProject for the following
  month (periodStart + 1 month, periodLabel e.g. "January 2027", name label
  swap/append), copies client, PM, package snapshot, monthly team, and
  generates the same number of numbered deliverables at IDEA (package template
  or plain "Video NN", lead crew pre-assigned) — mirrors /api/projects POST.
  Audits PROJECT_DUPLICATED and notifies the new team.
- `src/app/api/video/deliverables/[id]/route.ts` (EXTEND) — GET now also returns
  `allowedTransitions: string[]` for the requesting user (computed server-side
  via allowedTransitions from @/lib/pipeline). PATCH/DELETE untouched.
- `src/app/api/video/deliverables/[id]/versions/route.ts` (EXTEND, on top of
  SA2's rewrite) — POST now accepts BOTH SA2's JSON contract AND
  multipart/form-data (`file` + `changeSummary` + `submitForReview` /
  legacy `submitForInternalReview` + optional `previewReference` link). Files
  land in `public/uploads/versions/<uuid>.<ext>` (video/image MIME whitelist,
  64 MB cap) and the public URL becomes previewReference. All SA2 logic
  (supersede, runTransition on submit, permission gates) preserved.
- `src/app/api/video/deliverables/route.ts` (ADDITIVE) — list GET include now
  carries the latest briefVersion (take 1: versionNumber, approvalStatus,
  content) for the planner's script indicator. No existing field changed.
- `src/app/api/projects/route.ts` (ADDITIVE) — list GET videoProject select now
  also returns periodLabel, periodStart, revisionAllowance, contentManagerId,
  leadDopId, leadEditorId, socialManagerId. No existing field changed.

## Verified end-to-end (against the running dev server, then fully cleaned up)
- Login as OWNER → detail GET returns allowedTransitions (EDITING →
  [INTERNAL_REVIEW, CANCELLED]).
- Brief: empty GET → POST v1 → approve-only → double-approve guard (409) →
  POST v2 draft → GET history.
- Comments: POST pinned + normal → GET pinned-first; 403 for a non-crew
  non-manager (VIDEO_EDITOR session).
- Versions: JSON POST + multipart POST (file stored, v registered) with and
  without submit-for-review (stage → INTERNAL_REVIEW via the engine).
- Duplicate-next-month: created "Ember & Oak … — January 2027" with 4 IDEA
  videos and copied team/package snapshot; 403 without projects.manage.
- Permission negatives confirmed for briefs / comments / duplication.
- `bunx tsc --noEmit` clean; `bun run lint` clean for all my files (the only
  repo-wide lint errors left are pre-existing in scripts/seed-qc.js — not mine);
  dev.log shows all four pages compiling and rendering 200.

## Deviations / notes for other agents
1. `/api/video/deliverables` and `/api/projects` list routes received small
   ADDITIVE include extensions (brief indicator + monthly-plan fields) — no
   contract break; flagged here per the shared-file rule.
2. The versions route is shared with SA2: I layered multipart upload on top of
   SA2's JSON contract after they rewrote it. If SA2's copy is later replaced,
   keep the multipart branch (the workspace upload form depends on it).
3. Workspace upload is gated client-side to EDITING/EDITING_CORRECTIONS to match
   the versions API's server-side stage gate.
4. The dev server had died mid-session; restarted detached (`bun run dev`,
   port 3000) so the preview works.
5. Test artifacts (briefs/versions/comments/notifications/audit rows and one
   duplicated plan) were created during verification and then removed — the
   database state was restored (verified).
