# ASTA AGENCY OS — Architecture Context for Module Builders

Read this fully before writing any code. You are building ONE vertical module of a connected agency OS. The foundation (schema, auth, RBAC, pipeline engine) is already built and TypeScript-clean — do not modify shared files outside your ownership list.

## Project facts
- Next.js 16 App Router + TypeScript strict + Tailwind 4 + shadcn/ui (components in `src/components/ui` — Button, Card, Badge, Input, Select, Dialog, Sheet, Table, Tabs, Textarea, Label, DropdownMenu, Progress, ScrollArea, Separator, Switch, Toast via `use-toast`? — check existing pages for the exact set used).
- Prisma + SQLite via `import { db } from '@/lib/db'`. DATABASE_URL=file:./db/custom.db. `bunx prisma db push` after schema edits (do NOT edit the schema — it is final for this phase).
- Dev server runs on :3000 with hot reload (background). NEVER run `bun run build`. Check `/home/z/my-project/dev.log` tail for compile errors after your edits.
- Lint: `cd /home/z/my-project && bun run lint` (ESLint). Also `bunx tsc --noEmit` must be clean.
- NO emojis in UI code. NO blue/indigo primary accents — the app design is premium white/neutral/black.

## Auth & API conventions (existing, follow exactly)
- API routes: `src/app/api/**/route.ts`, server-only.
- Guards: `import { requireStaff, requireClientUser, requireRole, audit, notify, json, jsonError, makeReference } from '@/lib/auth'` — returns `{ user, error }` destructure, `if (error) return error`.
- Multi-role: `user.roles: string[]` (primary first). Check `user.roles.includes('X')` or `user.roles.some(r => [...].includes(r))`.
- Capabilities: `import { can } from '@/lib/rbac'` then `if (!can(user, 'capability')) return jsonError('...', 403)`.
- Body parse: `import { parseBody } from '@/lib/rbac'` with zod schema.
- Client fetch helper: `import { api } from '@/lib/client'` — `api<T>(path, { method, body })`, throws `ApiError`. File upload: `uploadFile` from same module.
- Frontend pages: `'use client'`, data via `api()` in `useEffect`, loading skeletons, empty states, error states — follow existing pages' style.
- Pagination: `getPagination(url)` returns `{ skip, take, page, pageSize }`.

## Role universe (src/lib/constants.ts ROLES + ROLE_LABELS)
OWNER(Founder) OPERATIONS_MANAGER AGENCY_ADMIN | ACCOUNT_MANAGER CLIENT_MANAGER PROJECT_MANAGER CLIENT_SUCCESS_MANAGER PRODUCTION_COORDINATOR | CREATIVE_DIRECTOR CONTENT_MANAGER CONTENT_STRATEGIST LEAD_SCRIPTWRITER SCRIPTWRITER COPYWRITER | DOP PHOTOGRAPHER VIDEOGRAPHER CAMERA_OPERATOR ASSISTANT_CAMERA LIGHTING_TECHNICIAN PRODUCTION_ASSISTANT | POST_SUPERVISOR LEAD_VIDEO_EDITOR VIDEO_EDITOR ASSISTANT_VIDEO_EDITOR MOTION_GRAPHICS_ARTIST COLOUR_GRADING_ARTIST SOUND_DESIGNER QC_REVIEWER | SOCIAL_MEDIA_MANAGER SOCIAL_MEDIA_EXECUTIVE COMMUNITY_MANAGER | FINANCE_MANAGER SUPPORT_FINANCE ACCOUNTANT | WEB_DEVELOPER | CLIENT (client-portal users only)

Employee may hold multiple roles: primary `role` + `extraRoles` join (EmployeeRole). Directory: `GET /api/team` returns `{ employees: [{ id, name, email, role, roles[], department, workload: { editing, writing, projects, tasks } }], departments }`.

## The 22-stage pipeline (VideoDeliverable.status)
IDEA → WRITING → CONTENT_REVIEW → CONTENT_APPROVED → READY_PRODUCTION → SHOOT_SCHEDULED → SHOOTING → FOOTAGE_UPLOADING → FOOTAGE_READY → EDITING_QUEUE → EDITING → INTERNAL_REVIEW → EDITING_CORRECTIONS → QC_APPROVED → SOCIAL_PREP → CLIENT_REVIEW → CLIENT_REVISION → CLIENT_APPROVED → SCHEDULED → PUBLISHED → DELIVERED → ARCHIVED (+ CANCELLED terminal).

**NEVER write status transitions by hand** — use the engine:
```ts
import { runTransition, allowedTransitions, TRANSITIONS } from '@/lib/pipeline'
const res = await runTransition({ deliverableId, to: 'WRITING', user: { userId, name, roles }, reason })
if (!res.ok) return jsonError(res.error, res.status)
```
`runTransition` validates role rules, writes DeliverableStatusHistory, audit-logs, and fires automatic handoff notifications (editor queue on FOOTAGE_READY, QC on INTERNAL_REVIEW, social team on SOCIAL_PREP, client users on CLIENT_REVIEW, etc.). Client approvals/revisions from the PORTAL must go through their own portal endpoint which calls runTransition with `actorType: 'CLIENT_USER'`.

Stage display: `import { StageBadge, STAGE_LABELS, STAGE_ORDER, stageProgress, SOCIAL_STATUS_LABELS } from '@/components/pipeline-status'`.

## Key models (prisma/schema.prisma — read it for full detail)
- `VideoDeliverable` (the video): projectId, videoProjectId, **number** (1..12), title, status, priority, targetPlatform, aspectRatio, targetDurationSec, deadline, revisionCount/Allowance, lockedAt/lockedReason/lockedVersionId, currentVersionNumber. **Crew fields: editorId, writerId, dopId, photographerId, videographerId, qcReviewerId, socialManagerId.** Relations: versions (VideoVersion[]), briefVersions (CreativeBriefVersion[]), mediaAssets, socialContent (1:1), comments (DeliverableComment[]), statusHistory (DeliverableStatusHistory[]), shootLinks.
- `VideoProject` (monthly plan): projectId unique, agreedVideoCount, revisionAllowance, periodLabel ("December 2026"), periodStart, duplicatedFromId, contentManagerId, leadDopId, leadEditorId, socialManagerId.
- `VideoVersion`: deliverableId, versionNumber, previewReference (media url), uploadedById/Name, changeSummary, reviewStatus (PENDING_INTERNAL|INTERNAL_REJECTED|PENDING_CLIENT|CLIENT_REJECTED|APPROVED|SUPERSEDED), internalReviewerId, approvedAt; comments → VersionComment (authorType EMPLOYEE|CLIENT_USER, **timecode**, body).
- `CreativeBriefVersion`: deliverableId, versionNumber, content (JSON of briefSchema fields), approvalStatus (DRAFT|INTERNAL_APPROVED|CLIENT_APPROVED). Brief shape: `import { briefSchema, BRIEF_FIELDS } from '@/lib/brief-schema'`.
- `SocialContent`: deliverableId unique, instagramCaption, youtubeDescription, facebookCaption, hashtags, cta, locationTags, mentions, thumbnailUrl, suggestedPostDate, suggestedPostTime, campaignName, platformNotes, status (AWAITING_COPY|COPY_IN_PROGRESS|READY_CLIENT_REVIEW|CLIENT_APPROVED|SCHEDULED|PUBLISHED|PUBLISHING_ISSUE), publishedUrl, publishedAt, preparedById.
- `DeliverableComment`: deliverableId, authorId/Name/Type/Role, body, isPinned.
- `DeliverableStatusHistory`: deliverableId, fromStatus, toStatus, changedByName, reason, createdAt.
- `MediaAsset`: projectId, deliverableId?, kind (ORIGINAL_FOOTAGE|PROXY|MUSIC|IMAGE|SCRIPT|PREVIEW_EXPORT|FINAL_EXPORT|CLIENT_REFERENCE), title, externalUrl/storageKey, uploadedById, accessScope INTERNAL|CLIENT.
- `Payment`: invoiceId?, clientId, amount, method, reference, notes, receivedAt, recordedById. Invoice has `payments Payment[]`.
- `Client`: brand fields (logoUrl, brandColors JSON, brandGuidelines, socialLinks JSON, website, location, communicationNotes, billingEmail, billingAddress).
- `Employee`: department, employmentStatus, joinedAt, avatarUrl, teamLeadId, extraRoles.

## File upload
Uploads go through `POST /api/media` (existing — returns `{ asset }` with `externalUrl`) or the upload helper in `src/lib/client.ts` (`uploadFile(path, file, onProgress)`), writing to `public/uploads/**`. Version files use the existing `uploadFile` + `/api/video/deliverables/[id]/versions` POST pattern. Verify the existing version upload route before rewriting it (SA2).

## Modules & ownership (STRICT — do not touch files outside yours)
- **SA1 Planner & Deliverable workspace** — `src/app/app/video/planner/page.tsx` (NEW), `src/app/app/video/deliverables/[id]/page.tsx` (REBUILD), `src/app/app/video/deliverables/page.tsx` (update list for new statuses/crew), `src/app/app/video/projects/page.tsx` (update: periodLabel, monthly team, duplicate-next-month button), API: `src/app/api/video/deliverables/[id]/brief/route.ts` (REWRITE with briefSchema), `src/app/api/video/deliverables/[id]/comments/route.ts` (NEW GET/POST), `src/app/api/video/projects/[id]/duplicate-next-month/route.ts` (NEW POST).
- **SA2 QC & versions** — `src/app/app/video/qc/page.tsx` (NEW QC workspace), `src/app/app/video/editing-queue/page.tsx` (update for new stages + lead-editor assignment), APIs: `src/app/api/video/versions/[id]/review/route.ts` (NEW — QC approve/reject with timecode comments), `src/app/api/video/deliverables/[id]/versions/route.ts` (extend: version upload, notes, submit-for-review), `src/app/api/video/versions/[id]/route.ts` (keep compatible).
- **SA3 Social workspace** — `src/app/app/social/page.tsx` (NEW: queue + calendar + caption forms), APIs: `src/app/api/video/social/route.ts` (NEW GET queue), `src/app/api/video/social/[id]/route.ts` (NEW GET/PATCH by deliverable id; submit-for-client-review; publish).
- **SA4 Client portal review** — `src/app/portal/deliverables/page.tsx` (REBUILD: monthly progress grid, watch, timestamp feedback, approve/revision, download), API: `src/app/api/portal/deliverables/[id]/review/route.ts` (NEW POST approve/revision). Update `src/app/portal/page.tsx` only if it links deliverables (keep changes minimal).
- **SA5 Dashboards & team** — `src/app/app/page.tsx` (founder/global dashboard upgrade), `src/app/app/video/page.tsx` (video dashboard: pipeline funnel), `src/app/app/team/page.tsx` (departments, multi-role, workload), APIs: `src/app/api/overview/route.ts` (extend aggregates), `src/app/api/video/dashboard/route.ts` (update for new stages).

## Cross-module API contracts
- Deliverable detail GET `/api/video/deliverables/[id]` returns full include (crew, versions+comments, briefVersions, mediaAssets, socialContent, comments, statusHistory, shootLinks) — already built. `allowedTransitions` for the current user are NOT included; compute client-side allowed buttons by role using TRANSITIONS from `@/lib/pipeline`… ⚠ pipeline.ts imports db — NOT client-safe. Instead: hard-code the same allowed transition map in the page OR add the allowed list into the GET response (SA1 may extend the GET route to add `allowedTransitions: string[]` — it owns nothing shared; the route file is SA1's to touch).
- Team directory for assignment dropdowns: `GET /api/team?pageSize=100`.
- Transition POST: `/api/video/deliverables/[id]/transition` body `{ to, reason }`.
- Video list: `GET /api/video/deliverables?projectId=…&videoProjectId=…&status=…` returns crew + socialContent status + counts.
- Portal deliverables GET `/api/portal/deliverables` (SA4 rebuild UI against the response shape already implemented there — read it).

## Non-negotiables
1. Real DB behavior only — no mock data, no fake buttons, no placeholder "coming soon".
2. Server-side permission enforcement in EVERY route (can()/role checks) — never UI-only hiding.
3. Use runTransition for stage moves. Status changes NOT via transitions (e.g. version reviewStatus) are allowed on the version record itself.
4. Client portal users may never see internal notes, crew, internal discussions, other clients' data. Scope EVERY query by clientId.
5. Loading/error/empty states everywhere; forms disabled while saving; toasts on success/failure.
6. Responsive: mobile-first, sidebar collapses (existing shell handles nav).
7. No changes to: app-shell.tsx, pipeline.ts, rbac-shared.ts, auth.ts, constants.ts, prisma schema, app/portal shell, public site ((site) routes), login. If you believe a shared file needs a change, note it in your final report instead.
8. After finishing: run `bunx tsc --noEmit` (must be clean), `bun run lint`, then check `tail -30 dev.log`. Fix what you broke. Report what you built + any deviations.
