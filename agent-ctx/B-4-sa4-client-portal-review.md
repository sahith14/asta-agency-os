# B-4 — SA4 Client Review & Approval Portal (work log)

Task ID: B-4 · Agent: SA4 · Module: Client-facing monthly deliverables + review/approval API.

## Files delivered
1. **`src/app/api/portal/deliverables/route.ts`** (EXTENDED — mine): GET remains the same route, response extended (backward-compatible additions only — see contract below).
2. **`src/app/api/portal/deliverables/[id]/review/route.ts`** (NEW — mine): the client review endpoint (POST).
3. **`src/app/portal/deliverables/page.tsx`** (REBUILD — mine): monthly progress grid + review workspace.
4. `src/app/portal/page.tsx` — NOT modified (already links `/portal/deliverables`; kept changes zero per "minimal").
5. No shared files touched (pipeline.ts / auth.ts / rbac / schema untouched).

## API contracts

### GET /api/portal/deliverables (extended)
Existing fields kept (id, reference, number, title, stage, platform, aspectRatio, targetDurationSec, clientNotes, deadline, revisionCount, revisionAllowance, lockedAt, deliveredAt, deliveryReference(only DELIVERED), proposedPostDate, project). Added:
- `videoProject: { id, periodLabel }` — monthly-plan grouping key + label.
- `captions: { instagram, youtube, facebook, hashtags, cta } | null` — from SocialContent, ONLY for reviewable stages (CLIENT_REVIEW/CLIENT_REVISION/CLIENT_APPROVED/SCHEDULED/PUBLISHED/DELIVERED); null otherwise (social copy is WIP pre-review).
- `versions[]` — filter extended from `PENDING_CLIENT|APPROVED` to `PENDING_CLIENT|CLIENT_REJECTED|APPROVED|SUPERSEDED` so the client sees the version history + their own feedback during/after revision cycles. Per version added: `createdAt`, `comments: [{ id, timecode, body, at }]` — **client-authored comments only** (authorType CLIENT_USER; internal QC discussion never leaks).

### POST /api/portal/deliverables/[id]/review (new)
Body: `{ decision: 'APPROVED' | 'REVISION_REQUESTED' | 'COMMENT', reason?: string, comments?: [{ timecode?: 'mm:ss', body }] }` (zod-validated; timecode regex `^\d{1,3}:[0-5]\d$`; reason REQUIRED for REVISION_REQUESTED; COMMENT requires text).
- Guards: `requireClientUser` → deliverable scoped `project.clientId === user.clientId` (uniform 404, no cross-tenant existence leak) → stage must be CLIENT_REVIEW/CLIENT_REVISION (422) → for decisions a `PENDING_CLIENT` version must exist (422 otherwise).
- `COMMENT` → VersionComment rows (authorType CLIENT_USER, authorName) on the version under review (pending ?? latest), audit `VERSION_COMMENT_ADDED`, no transition.
- `APPROVED` → version `reviewStatus=APPROVED`+`approvedAt`; deliverable `status=CLIENT_APPROVED` + `lockedAt` + `lockedVersionId` + `lockedReason`; CLIENT_REVIEW/CLIENT_REVISION → CLIENT_APPROVED.
- `REVISION_REQUESTED` → version `reviewStatus=CLIENT_REJECTED`; deliverable `status=CLIENT_REVISION` + `revisionCount+1`; reason (+ optional timecoded comment) stored on the version thread.
- Writes happen in one `$transaction`; reason/comments persist as VersionComments.

## Chosen client-approval ENGINE path (documented decision)
pipeline.ts's own header states "Client transitions (approve / revision) happen via portal endpoints with their own gates — never through this staff-only table", and `TRANSITIONS['CLIENT_REVIEW']` admits MANAGERS only for CLIENT_APPROVED/CLIENT_REVISION, so `runTransition({ user.roles: ['CLIENT'] })` deterministically 422s. pipeline.ts is on the do-not-edit list, therefore the route implements the sanctioned client path **in-route, replicating the engine exactly**:
- same status update pattern (+ lockedAt/lockedVersionId for approval, revisionCount increment for revision),
- `DeliverableStatusHistory` row (from/to/changedByName=client user/reason),
- `audit(... 'DELIVERABLE_TRANSITION', actorType CLIENT_USER ...)`,
- and the engine's own exported `dispatchStageNotifications()` for the entered stage — so CLIENT_APPROVED notifies PM + social manager + editor, and CLIENT_REVISION notifies editor + social manager + PM, with the client's reason in the notification body. Verified in DB: notifications + history + audit rows produced.
Version reviewStatus changes are direct version-record updates (allowed per non-negotiable #3).

## UI (`/portal/deliverables`)
- **Monthly progress grid**: grouped by monthly plan (`project name — periodLabel`); every video card reads "Video 01 — <client-facing stage>" with progress bar, platform/aspect, due date. Client-facing label map in the page (EDITING_QUEUE/EDITING/FOOTAGE_READY→"In Editing", WRITING/IDEA/CONTENT_*→"In Planning", CLIENT_REVIEW→"Awaiting Your Review", CLIENT_APPROVED→"Approved", …). A page-local `ClientStageBadge` mirrors StageBadge's markup for the client vocabulary; the real `StageBadge` from `@/components/pipeline-status` renders the precise stage in the workspace header (only client-appropriate stages appear there). Internal vocabulary ("Editing Queue", "Internal Review", "QC", "Social Prep") never reaches the client.
- **Review workspace** (videos with versions, i.e. CLIENT_REVIEW+): video player (`<video controls>`, aspect-ratio aware, version switcher), proposed captions card (Instagram/YouTube/Facebook/hashtags/CTA + suggested post date), version history with the client's timecoded feedback (`max-h-96 overflow-y-auto scrollbar-slim`), timestamp feedback form (timecode mm:ss + body → COMMENT), Approve dialog (optional note), Request-revision dialog (required reason + optional timecode), "Download final" for DELIVERED videos (approved version previewReference + deliveryReference link).
- Loading skeletons, error state with retry, empty state, toasts on every action, buttons disabled while saving, responsive 1/2/3-col grid + stacked workspace, no emojis, semantic HTML + aria labels.

## Verification (all end-to-end against real DB, seeded fixture client)
- `bunx tsc --noEmit` clean · `bun run lint` clean for my files (remaining repo errors are SA1/SA2 in-progress files: planner/deliverables pages, scripts/seed-qc.js — not mine).
- curl-verified: login as client → GET list (grouping/captions/comments/version filtering correct) → COMMENT (stored with timecode) → bad timecode 400 → approve non-review-stage 422 → unknown id 404 → no-auth 401 → staff token 403 on both portal endpoints → cross-tenant deliverable 404 + no leak in GET → APPROVED (status/lock/version/history/audit/notification all written) → REVISION_REQUESTED (status/revisionCount+1/version CLIENT_REJECTED/comments/notifications).
- Browser-verified (isolated agent-browser session): grid renders "Video 01 — Awaiting Your Review / In Editing / Delivered …", workspace with player + captions + feedback thread; added timestamp feedback via UI (timecode chip 0:05 appeared); approved via dialog (stage chip → "Client Approved", toast, buttons removed). Test artifacts then removed.
- dev.log: no compile errors from my files (verified on a temporary dev instance on :3111; the system-managed :3000 server was down during this window and is system-restarted — nothing in dev.log implicates my files).

## Fixture data seeded (dev DB) for demo/verification
Client "Papilio Café" + portal user **maria@papiliocafe.example / Papilio-2026!**, project + monthly plan "January 2027", 5 videos across stages (CLIENT_REVIEW ×2 with pending versions, EDITING, DELIVERED w/ locked approved version + delivery reference, SHOOT_SCHEDULED), versions with client timestamp feedback, social content with captions. All rows real DB records via Prisma (no mock data in code).

## Deviations / notes for the orchestrator
- Added `decision: 'COMMENT'` to the review endpoint (task spec listed only APPROVED/REVISION_REQUESTED) to power the standalone timestamp-feedback form the spec required — same endpoint, no transition, documented above.
- Decisions (approve/revision) additionally require a `PENDING_CLIENT` version (the spec's "version is reviewable"): during a revision cycle with no pending version the client can still add feedback (COMMENT) — decisions return 422, which the UI mirrors by hiding the buttons.
- Real `StageBadge` cannot render custom labels (its STAGE_LABELS are internal vocabulary), so the grid uses a page-local badge with the same markup/classes + a client label/color map; the real StageBadge is used in the workspace header. Flagging per "shared file needs a change → note it instead": a `label` prop on StageBadge would remove the need for the local clone.
- dev server on :3000 was down the whole session (system-managed); verification ran against a temporary `next dev -p 3111` instance (killed afterwards). No repo files affected.
