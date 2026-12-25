# ASTA AGENCY (AgencyOS) — Complete Feature, Option & Behavior Report

> **STATUS UPDATE (2026-12-19):** This report is a historical audit. Following the "simple, real-time working, no demos" directive, every dormant module catalogued below (billing stack, websites/monitoring/incidents/maintenance/deployments, Gmail/email stack, tickets v1/v3, AI/assistant/telephony, portal briefs/demos/change-requests, the agency SPA, demo/sample machinery) has been **deleted from the codebase**. Only the working stack — public site, auth, CRM/enquiries, projects/tasks/meetings, the full video division, legacy invoices/finance, support tickets (portal), notifications, portfolio, settings, audit — remains. `tsc --noEmit` and ESLint are both clean.

Generated from a full codebase audit (every route, lib, view, script, doc read). This is the single most detailed inventory of what the project contains, what each option does, and how everything behaves.

---

## 0. CRITICAL ARCHITECTURE FINDING (read first)

The repo contains **multiple code generations sharing one Prisma schema**:

- The active `prisma/schema.prisma` (33 models, SQLite `db/custom.db`) powers the **working** stack: auth/sessions, staff/clients/portal users, projects, tasks+comments, meetings, contacts, tickets+replies, notifications, audit log, enquiries, portfolio, the **entire video division**, invoices (legacy shape), expenses, media registry.
- A large **"Phase 2–5 / Stage-2 / AgencyOS"** layer (`/api/billing/**`, `/api/websites/**`, `/api/monitoring/**`, `/api/incidents/**`, `/api/maintenance/**`, `/api/deployments/**`, `/api/documents/**`, `/api/emails/**`, `/api/gmail/**`, `/api/integrations/**`, `/api/jobs/**`, `/api/dashboard`, `/api/users/**`, `/api/ai/**`, `/api/assistant/**`, `/api/telephony/**`, `/api/tickets/**` messaging, portal briefs/demos/billing/change-requests, `src/components/agency/**` SPA) is **code-complete but written against Prisma models that do not exist in the schema** (`User`, `Website`, `Domain`, `Quote`, `ServicePlan`, `Payment`, `Subscription`, `MonitorConfig`, `Incident`, `MaintenanceRun`, `Deployment`, `Document`, `Activity`, `BackgroundJobRun`, `Brief`, `Demo`, `ChangeRequest`, `EmailMessage`, `EmailAccount`, `AiConversation`, `AiMessage`, `AiMemory`, `AssistantProfile`, `DayItem`, `ScheduleChange`, `JobRecord`, `CallRecord`, …). `tsc --noEmit` shows ~1,400 errors; `src/instrumentation.ts` is a documented no-op ("LAUNCH-VERIFY" removed scheduler boots).
- **Practical consequence:** public site, auth, enquiries, video division, core portal, team/clients/tasks/notifications/search/reports/audit run correctly today. The Phase 2–5 modules describe *intended* behavior below and are flagged as dormant.

---

## 1. PUBLIC MARKETING SITE (`/` route group `(site)`)

Live design system: **"Monochrome Cinematic" (MONO)** — pure black/white, Dharma Gothic E headings + Manrope labels, Space Grotesk forms. Idle/legacy systems kept on disk: "Gallery & Oxblood" (`.site-scope`), "Neo-Future / Ember Glow" (`.site-future .night`), chapters/, studio/, 3D stack, buttons.tsx.

### 1.1 Pages & sections (fixed order on home)
- **Home `/`** — MonoHero → **Selected Work (immediately after hero)** → Services & Packages (`#packages` deep-link) → About → Process (5 phases: Discover/Design/Build/Launch/Grow; server-rendered, zero JS) → Configurator section → Contact (live EnquiryForm) → Footer.
  - Hero: masked-reveal headline "Design. Build. Grow.", CTA **"Work With Us"** opens the configurator drawer; **"Our Work"** smooth-scrolls to `#work`; CSS/SVG monolith artwork with halo/beam/fog/wave animations, pointer + scroll parallax (disabled under `prefers-reduced-motion`/touch).
  - Work grid: DB-backed (published PortfolioItems, take 9), **category filter chips** (All Work + only categories present in data), every 5th card is a wide feature card, grayscale thumbnails w/ hover zoom, "Video"/"Sample" badges, per-category fallback images, whole card is a real link only when `projectUrl`/`mediaUrl` exists, empty state "Start a project" opens configurator.
  - Services: two division panels (Web & Digital, Video & Creative) each with full service list + CTA that opens the configurator; **Packages block** lists all 8 packages (4 web + 4 video) with exact price strings ("Custom quote" dimmed; only verified price **"From £720 / month"** is accent-eligible).
- **About `/about`** — story, mission, values ×4, approach, why-us ×4, CTAs to /contact and /portfolio, studio photo with fallback.
- **Services `/services`** — alternating division sections + closing CTA.
- **Division pages `/services/web-development`, `/services/video-production`** — hero, "What we offer" (all services), deliverables checklist (6 each), **package cards** (name, forWhom, includes, price, recurring line), CTA band.
- **Portfolio `/portfolio`** — server-side `?category=` filtering (5 chips: Websites, Restaurant & food, Real estate, Product content, Brand films), featured badge, Sample badge, "View project"/"Watch video" links, honest empty/error states, closing CTA.
- **Contact `/contact`** — EnquiryForm + "What happens next" 4-step spine + direct-contact rows (hidden while placeholders; `CONTACT_PLACEHOLDERS` flags) + **privacy notice section `#privacy`** deep-linked from footer.
- **Privacy `/privacy`** (7 sections) & **Terms `/terms`** (8 sections) — legal pages, Dharma voice, last-updated stamps.

### 1.2 Header & footer
- Desktop fixed header: transparent → `bg-black/55 backdrop-blur-md` past 24px scroll; nav **Home / About / Services / Work / Contact** with active dot; "Open ASTA Portal ↗" → /login.
- Mobile: fullscreen `#050505` dialog menu, mono indices 01–05, body scroll lock, Escape/link-click closes.
- Footer: ghost wordmark, 5 columns (Navigation / Services / Contact / Portal: Client + Staff login / Social "coming soon"), bottom bar © + Privacy + Terms. Skip-to-content link.

### 1.3 Enquiry form (contact + configurator backend: `POST /api/enquiries`)
Fields: Name (≥2), Business name (opt), Email / Phone (≥1 required; email regex), Interested service (**11 canonical values**: Website design & development · E-commerce website · Custom web app / portal · Website redesign / performance · Hosting & maintenance · Video — brand film · Video — restaurant / café promo · Video — social reels package · Video — property walkthrough · Product & food photography/video · Something else / not sure yet), Description (20–4000 chars, live counter), Preferred contact method (EMAIL / PHONE / NO_PREFERENCE), Consent checkbox.
Anti-spam: hidden honeypot `website`, `formAgeMs` speed trap (<1.5s → **fake success, nothing stored**), >8 links → 400, rate limits **5/hour + 12/day per hashed IP + 150/day global** → 429.
Server: zod, creates `SiteEnquiry` with `ENQ-…` reference + salted SHA-256 `ipHash` (raw IP never stored) + truncated UA, audits `PUBLIC_ENQUIRY_RECEIVED`, notifies all active OWNERs (link `/app/enquiries`). Success shows reference + "no automated email is sent" + reset-and-again button.

### 1.4 Project Configurator (global drawer, zustand; opened from ~10 places)
7 steps, progress bar, Escape/backdrop close, per-step validation, Review step with per-row **Edit** jumps:
1. **Service** (single select, 8 options): web-website · web-ecommerce · web-app · video-brand · video-social · video-product · video-property · other + **"Also interested in"** multi-chips (all other services).
2. **Goal** (branch by category): web → New website / Redesign / Online store / Booking or enquiry system / Custom platform or portal / Ongoing maintenance & care; video → Single commercial / Monthly reels package / Product or food shoot / Property walkthrough / Brand film / Ongoing content package; other → From scratch / Improve something / Not sure.
3. **Scope** (branch): web → Pages (1–3 · 4–8 · 9+ · Not sure) + Features multi-chips (Booking & scheduling · Payments · Blog or news · Client login area · Third-party integrations · Multilingual); video → Deliverables (1–2 · 3–6 · Monthly package) + Locations (Studio · On location · Both) + Platforms multi-chips (Instagram · TikTok · YouTube · Website · In-store/venue); other → Focus chips (Website · Video · Photography · Strategy / consulting · Not sure).
4. **Budget & timing**: Under £2,000 · £2,000–£5,000 · £5,000–£10,000 · £10,000+ · Not sure; ASAP · 1–3 months · 3–6 months · Just exploring. (Labels only — **no price math anywhere**.)
5. **Project info**: description ≥20 chars (≤3000, live counter), optional URL.
6. **Contact**: name/email/phone (≥1 contact), method chips, consent.
7. **Review**: rows + Edit buttons → Submit enquiry. Submits to `/api/enquiries` with a structured staff-readable brief message; success panel shows the **real `ENQ-…` reference**.
Store: `openConfigurator(presetServiceId?)` always resets answers; timing trap uses `openedAt`.

### 1.5 Themes / SEO / assets
- `globals.css` token systems: shadcn light/dark; `.site-scope` (Oxblood, slab keycap buttons, grain, ambient washes, ribbon); `.night`; `.site-future` (Unbounded, glass, ember, scanlines, orbit rings); **`.site-mono`** (live: neutral flip, `--electric` forced white, halo/wave/fog/beam keyframes, `.mono-img` grayscale); MONO-3 typography overlay (Dharma for h1–h3/buttons/nav/pills, Manrope labels).
- SEO: metadataBase `https://astaportal.online`, title template `%s · ASTA AGENCY`, OG/Twitter cards, per-page canonicals (legal pages lack canonical — known gap), **sitemap.ts** 9 URLs with priorities, **robots.txt** disallowing `/app /portal /api /login /signup /request-access /forgot-password /reset-password /change-password` per bot, `force-dynamic` on home/portfolio.
- Content source of truth `site-content.ts`: 2 divisions × (6–7 services + 6 deliverables), 7-step process (web/video copy variants), 8 packages, about copy, 11 contact services, portfolio categories, ticker copy, **placeholder email/phone with auto-hide flags**. No invented testimonials/numbers anywhere.
- Idle 3D stack (documented): WebGL capability probe (`?webgl=off` escape hatch), quality tiers (hardwareConcurrency/deviceMemory), chrome monolith + fresnel ember shader + blade ring + camera rig through 4 chapter keyframes, material-lab sliders (roughness/metalness/key-light color Oxblood·White·Steel, Spinning toggle), CSS StaticMonolith fallback.

---

## 2. AUTH, ACCOUNTS & TEAM

### 2.1 Sessions & passwords
- Cookie `agencyos_session` (HttpOnly, SameSite=Lax, 7 days); token = 32 random bytes, stored **SHA-256-hashed** in `Session {userType: EMPLOYEE|CLIENT_USER, userId, expiresAt}`. Bearer fallback honored; browser caches token in `localStorage['agencyos_session_token']` (cleared on 401).
- Passwords: **salted scrypt** (16-byte salt, 64-byte key, `timingSafeEqual`). Policy: signup ≥10 chars + letter + number; self-change ≥10 (≤200).
- **mustChangePassword server gate**: only `GET /api/auth/me`, `POST /api/auth/password`, `POST /api/auth/logout`, `GET /api/notifications` pass; all else → 403 `PASSWORD_CHANGE_REQUIRED`.
- Middleware: cookie-presence gate on `/app/**` and `/portal/**` → `/login?from=…` (real authz re-verified server-side).

### 2.2 Flows
- **Login** `POST /api/auth/login` — Employee → ClientUser lookup (case-insensitive), inactive rejected, audit `AUTH_LOGIN` / `AUTH_LOGIN_FAILED` (email masked `abc***`); returns user + one-time `sessionToken`; UI deep-links `?from`, 1200ms failsafe redirect. No login rate limit exists despite copy claiming one (audit-verified).
- **Signup** `POST /api/auth/signup` (public) — name/email/company/passwords/terms; rate limit **5/h per IP-hash**; duplicate across both tables → 409; reuses/creates Client; **auto sign-in, no email verification**; notifies OWNERs (`SIGNUP`).
- **Request access** — `/request-access` page → `POST /api/signup-requests` (public, 5/h IP, PENDING dedupe, uniform 201) and legacy `POST /api/public/signup-requests` (honeypot, 5/10min, uniform 202, founder notification `SIGNUP_REQUEST`). Business categories (request form): Restaurant, Cafe / Coffee Shop, Food and Beverage, Real Estate / Property, Retail, Hospitality, Corporate, Events, Personal Brand, Automotive, Healthcare / Professional Services, Other.
- **SignupRequest statuses**: `PENDING → APPROVED | REJECTED`. Approve (OWNER): STAFF → `Employee` (role default CLIENT_MANAGER; temp password `generateToken().slice(0,16)`, `mustChangePassword=true`, **returned once**) or CLIENT_PORTAL → Client + `ClientUser`; 409 if email exists; audits `SIGNUP_APPROVED_STAFF/CLIENT`, `SIGNUP_REJECTED`.
- **Forgot password** — creates hashed single-use `PasswordResetToken` (1h); **no email delivery**; generic response (no enumeration); reset via `POST /api/auth/reset-password` (token regex, policy check, all sessions revoked, audit) or founder-mediated team reset.
- **Change password** — verifies current, sets `mustChangePassword=false`, **revokes ALL sessions**, clears cookie, audits.
- **Test accounts** `GET /api/auth/test-accounts` — 404 unless `ENABLE_TEST_ACCOUNTS=true` (must be false in prod).

### 2.3 Team management
- `GET /api/team` — any staff; active employees, paginated. `POST /api/team` (OWNER) — role enum `OWNER, CLIENT_MANAGER, WEB_DEVELOPER, SUPPORT_FINANCE, VIDEOGRAPHER, VIDEO_EDITOR, CREATIVE_DIRECTOR`; temp password returned once; welcome notification `TEAM_WELCOME`; audits `TEAM_CREATED`.
- `PATCH /api/team/[id]` (OWNER) — name/role/title/phone/isActive; **cannot demote/deactivate the last active OWNER**; audit `TEAM_UPDATED`.
- `POST /api/team/[id]/reset-password` (OWNER) — new hash + `mustChangePassword=true`, all sessions deleted, temp password returned once, audit `TEAM_PASSWORD_RESET`.
- Legacy `/api/users/**` (dormant): role set `OWNER, CLIENT_MANAGER, WEB_DEVELOPER, SUPPORT_FINANCE, STAFF`; founder-only; no self role change, no granting OWNER, last-founder suspension guard, `ACCOUNT_UPDATED` notification.

### 2.4 RBAC (server-enforced, `rbac-shared.ts`)
Roles: **OWNER** (alias FOUNDER), CLIENT_MANAGER, WEB_DEVELOPER, SUPPORT_FINANCE, VIDEOGRAPHER, VIDEO_EDITOR, CREATIVE_DIRECTOR, CLIENT.
31 capabilities: clients.manage/read, team.manage, projects.manage/read, packages.manage/read, deliverables.manage/markShot/markFootage/edit/internalReview/deliver, briefs.edit, shoots.manage/markComplete, equipment.manage, tasks.manage/work, meetings.manage, contacts.manage, enquiries.read/manage, portfolio.manage, finance.manage/read, reports.read, audit.read, settings.manage, signup.approve, search.global.
- Global readers (see everything): OWNER, CLIENT_MANAGER, SUPPORT_FINANCE, CREATIVE_DIRECTOR. Others see only assigned records.
- Module gates: billing → OWNER/CM/SUPPORT_FINANCE; reports → +CREATIVE_DIRECTOR; settings → OWNER; portfolio → OWNER/CM/CREATIVE_DIRECTOR; unknown module → OWNER fallback.
- Isolation invariants (tested): anon → 401; client on staff endpoint → 403; staff on portal → 403; **cross-client → 404 (never 403, no existence leaks)**; every mutation audited.

---

## 3. NOTIFICATIONS & SEARCH

### 3.1 Notifications (in-app only — email/SMS/push honestly "not configured")
- `Notification {userType, userId, type, title, body?, link?, readAt}`; list = latest 50, `?unread=true` filter, unreadCount; mark one read (ownership-checked), mark all read.
- Creation helpers: `notify()` with **5-minute identical-event dedup**; `notifyUsers` with `dedupeKey` (dormant — column missing).
- **Every notification type (literal)**: SIGNUP, SIGNUP_REQUEST, TEAM_WELCOME, TASK_ASSIGNED, TASK_COMMENT, TASK_OVERDUE, TASK_REMINDER, TASK_DUE_SOON, PROJECT_ASSIGNED, PROJECT_UNASSIGNED, DELIVERABLE_ASSIGNED, DELIVERABLE_SCHEDULED, DELIVERABLE_STATE, DELIVERABLE_CANCELLED, EDITING_ACTION, INTERNAL_REVIEW_REQUESTED, INTERNAL_REVIEW_PASSED, INTERNAL_REVIEW_FAILED, VERSION_READY_FOR_REVIEW, SHOOT_SCHEDULED, SHOOT_RESCHEDULED, SHOOT_CANCELLED, TICKET_CREATED, TICKET_REPLY, TICKET_UPDATE, TICKET_SLA_BREACH, CLIENT_APPROVED, REVISION_REQUESTED, PORTAL_PASSWORD_RESET, ENQUIRY, INVOICE_OVERDUE, INVOICE_ISSUED, MISSED_START, AI_INSIGHT, BRIEF_SUBMITTED, BRIEF_REVIEWED, BRIEF_MISSING_INFO, BRIEF_READY_FOR_REVIEW, HANDOVER_CREATED, MEETING_CANCELLED, MEETING_OUTCOME_RECORDED, REFUND_REQUESTED, PAYMENT_FAILED, PAYMENT_CONFIRMED, MAINTENANCE_DUE, MAINTENANCE_REPORT, REFUND_ISSUED, SUBSCRIPTION_UPDATED, SUBSCRIPTION_RENEWING, BILLING_QUESTION_RESOLVED, ASSET_UPLOADED, DEPLOYMENT_REQUESTED, DEPLOYMENT_APPROVED, DEMO_READY_FOR_REVIEW, DEMO_AUTHORIZED, DEMO_APPROVED, DEMO_CHANGE_REQUESTED, CHANGE_REQUEST, CHANGE_REQUEST_APPROVED, CHANGE_REQUEST_REJECTED, CHANGE_REQUEST_CONVERTED, ACCOUNT_UPDATED.
- **Sweep job** sections (idempotent, dedupKey-guarded): ticket SLA breach → founders+assignee; maintenance due ≤3 days → assignee; overdue invoices → founders; failed payments ≤7d → founders; subscriptions renewing ≤7d → founders; tasks due ≤48h → assignee.
- UI: header bell with unread badge (refresh on route change), `/app/notifications` full list (mark one/all read, click navigates + auto-marks), portal notifications page.

### 3.2 Global search `GET /api/search` (staff)
- `q` <2 chars → empty; >100 → 400. Case-sensitive `contains`.
- Entities: **Client** (name/contactName; global readers + SUPPORT_FINANCE), **Project** (name/reference; non-global readers scoped to manager/editor/videographer/crew/assignee), **Deliverable** (title/reference; scoped to own editor/videographer), **Task** (title; scoped to assignee). Flat `{results:[{type,id,title,subtitle,href}]}`; UI: header search box with 250ms debounce (legacy grouped-contract command palette is dormant).

---

## 4. INTERNAL APP (`/app/**`)

### 4.1 Shell & navigation (role allow-listed, exact)
- General: Overview `/app` (all 7 staff roles) · Clients (OWNER, CM, SUPPORT_FINANCE) · Contacts (same 3) · Website Enquiries (same 3) · Team (OWNER, CM) · Calendar (all 7) · Tasks (all 7).
- Website Agency: Website Projects `/app/projects` (OWNER, CM, WEB_DEVELOPER, SUPPORT_FINANCE).
- Video Production: Video Dashboard / Video Projects / Packages / Deliverables / Shoot Calendar (all 7); Editing Queue (OWNER, CM, VIDEO_EDITOR, CREATIVE_DIRECTOR); Equipment (OWNER, CM, VIDEOGRAPHER); Media Library (OWNER, CM, VIDEO_EDITOR, CREATIVE_DIRECTOR, VIDEOGRAPHER).
- Business: Finance (OWNER, CM, SUPPORT_FINANCE) · Reports (OWNER, CM, SUPPORT_FINANCE, CREATIVE_DIRECTOR) · Notifications (all) · Audit Log (OWNER, CM) · Site Portfolio (OWNER, CM, CREATIVE_DIRECTOR) · Settings (OWNER).
- Header: hamburger mobile sheet, role label, global search, notification bell, user dropdown (Change password → `/app/account`, Sign out). Guards: CLIENT_USER → `/portal`; mustChangePassword → `/app/account`.

### 4.2 Dashboards
- **Working `/api/overview`** (role-scoped): active projects (top 8 by targetDate w/ counts), my tasks (top 8), upcoming shoots (top 5), upcoming meetings (top 5), counts `activeProjects/activeClients/openTasks/invoicesOutstanding (OWNER & SUPPORT_FINANCE only)/myTasks`. `/app` page renders 4 stat cards + Active projects + My tasks + Upcoming (shoots+meetings merged) + assigned-tasks alert + welcome header.
- **Dormant role dashboard `/api/dashboard`**: manager block (7 KPIs: newEnquiries30d, assignedLeads, followUpsDue, upcomingMeetings, incompleteBriefs, briefsAwaitingReview, qualifiedLeads + 4 queue cards), developer block (8 KPIs + my tasks/blocked/maintenance/releases/incidents), finance block (8 KPIs + reconciliation queue/failed payments/overdue invoices/renewals), founder aggregate (13 core KPIs incl. MRR + operations KPIs incl. incidentsBySeverity sev1–4 + pipeline KPIs; priority queue top 12 kinds TASK_OVERDUE, TASK_TODAY, PROJECT_DUE, DOMAIN_RENEWAL, SSL_EXPIRY, MILESTONE_DUE; deadlines top 8; recent activity 10; quick actions: New client / New website / New project / New task / Open global search / Load sample data).

---

## 5. CLIENTS, CONTACTS, ENQUIRIES (CRM)

### 5.1 Clients
- Fields (working stack): `name`, `businessCategory` (12 values, default "Other"), contactName/contactEmail/contactPhone/address/notes, `isActive`.
- Dormant extended shape: businessName, clientType (RESTAURANT_CAFE, BARBER_SALON, MECHANIC_GARAGE, PLUMBER_ELECTRICIAN, CLEANING, RETAIL, OTHER), status (PROSPECT, ACTIVE, INACTIVE), billingAddress, country, currency (GBP/EUR/USD), timezone, leadSource, outreachStatus (UNSPECIFIED, ELIGIBLE, CONTACTED, FOLLOW_UP, OPTED_OUT), followUpAt, qualifiedAt, assignedManagerId, archivedAt, isSample.
- Actions: create (audit `CLIENT_CREATED`), edit (`CLIENT_UPDATED`), archive (soft; `isActive=false`/`archivedAt`), restore (OWNER-only; `CLIENT_RESTORED`), portal user create (temp password once, `PORTAL_USER_CREATED`), portal password reset (revokes sessions, notifies `PORTAL_PASSWORD_RESET`), portal user edit (rename, email change w/ uniqueness + session revoke, activate/deactivate), notes quick-edit.
- List filters: search, status, type, archived toggle, sort Newest/Oldest/Name A–Z/Name Z–A, pagination 20. Detail tabs: Overview (Details, Contacts, Lead management, Notes) / Websites / Projects / Tasks / Documents / Billing / Activity.

### 5.2 Contacts
- Per-client contacts: name/email/phone/jobTitle/`isPrimary` (first forced primary; new primary transactionally unsets previous).
- Legacy CRM contacts: name/email/phone/company/jobTitle/clientId/notes; create/update (OWNER/CM/SF), delete (OWNER/CM); `/app/contacts` page with search + New contact dialog.

### 5.3 Enquiries pipeline (`/app/enquiries`)
- Statuses: **NEW → IN_PROGRESS → FOLLOW_UP → QUALIFIED → CONVERTED → CLOSED**. Fields incl. handledById, lastContactedAt, nextFollowUpAt, notes, convertedContactId.
- Staff (OWNER/CM/SF): filters status/service/assignee/q/date-range; actions per card — Mark in review / Follow up / Mark qualified / Convert to contact / Close, Record contact attempt (stamps lastContactedAt), assignment select (status change claims ownership only when unassigned), next follow-up date, internal notes.
- **Convert** → CRM Contact (duplicate-safe 409; match by exact email then phone last-9-digits; existing → LINK + append notes; new → CREATE with provenance note), then "Add as client" → Client → project via normal flow. Audits `ENQUIRY_UPDATED`, `ENQUIRY_CONVERTED`.

---

## 6. PROJECTS (shared web+video backbone)

- Working model: `reference` (WEB-/VP-), `serviceType` (WEBSITE | VIDEO_PRODUCTION), client, manager, status **DISCOVERY | IN_PROGRESS | REVIEW | COMPLETED | ON_HOLD | CANCELLED**, priority LOW/MEDIUM/HIGH/URGENT, brief, notes, dates, agreedPrice, budget, `isArchived`.
- Dormant extended pipeline statuses: LEAD → QUOTED → DEPOSIT_PAID → IN_DEVELOPMENT → CLIENT_REVIEW → REVISIONS → READY_TO_LAUNCH → LIVE → COMPLETED (+ ON_HOLD, CANCELLED, AWAITING_CLIENT) with a **validated transition matrix** (LIVE→COMPLETED only; terminal COMPLETED/CANCELLED).
- Actions: create (video projects also create VideoProject + N contracted deliverables from package template; notify manager `PROJECT_ASSIGNED`), edit, status transition (validates matrix; stamps completedAt; returns allowedTransitions; kanban drag = optimistic move w/ revert on 400), history (audit entries + scope changes, take 80).
- **Team assignments** (dormant): Employee/ClientUser/external members; PROJECT_ROLES = CLIENT_REP, PROJECT_MANAGER, DESIGNER, DEVELOPER, CONTENT_CREATOR, VIDEOGRAPHER, EDITOR, TEAM_MEMBER; ACCESS_LEVELS = VIEW, EDIT, MANAGE; REMOVED/DELETE revokes portal access; notify `PROJECT_ASSIGNED/UNASSIGNED`.
- **Portal access**: GET/PUT explicit list (empty ⇒ default-open to org in OPEN mode); "invite by email" creates portal user + grant, one-time temp password.
- **Deploy workflow** (dormant): request → stamps deployRequestedAt + ApprovalEvent `DEPLOYMENT_REQUESTED` + notify founders; approve (FOUNDER only) → status **LAUNCH**, notify managers + portal users.
- Milestones (dormant): PENDING → IN_PROGRESS → DELIVERED → APPROVED; clientVisible flag; toggle/delete founder-only. Deliverables (P6): PLANNED → IN_BUILD → READY_FOR_REVIEW → AUTHORIZED → APPROVED / CHANGES_REQUESTED.
- UI: Table ⇄ Board (9-column kanban, dnd-kit), filters search/status/client/sort, detail tabs Overview / Milestones / Tasks / Websites / Documents / Activity; StatusController buttons generated from allowedTransitions.

---

## 7. TASKS & MY DAY

- Working statuses **TODO | IN_PROGRESS | BLOCKED | DONE**; dormant 12-value workflow BACKLOG → READY → IN_PROGRESS → BLOCKED → IN_REVIEW → APPROVAL_REQUIRED → APPROVED → DEPLOYED → COMPLETED / CANCELLED (+ legacy TODO/WAITING) with full transition matrix; **COMPLETED requires completion evidence** (note or document); APPROVED transition founder-only; cancel = soft CANCELLED.
- Priorities: LOW/MEDIUM/HIGH/URGENT (legacy) · LOW/NORMAL/HIGH/CRITICAL (Phase 5). Sources: FOUNDER_REQUEST, CLIENT_CHANGE, SUPPORT_TICKET, SCHEDULED_MAINTENANCE. Scope: IN_SCOPE/OUT_OF_SCOPE/ESCALATED. Release: NOT_APPLICABLE/PENDING_RELEASE/RELEASED.
- Actions: create (notify assignee `TASK_ASSIGNED`), edit (managers all fields; assignee only status+description), comment (notify `TASK_COMMENT` w/ 120-char preview; comments cascade on task delete), complete/reopen, test checklist JSON items, evidence note auto-save.
- UI: **Board ⇄ List**; filters search/priority/due (Overdue · Today · Next 7 days · None)/client/status chips (all 12+2 values); board 8 columns max 12 cards + "+N more"; detail drawer with Workflow panel (transition buttons, founder-only badges), test checklist, comments, links meta; `/app/tasks` legacy page with "Only mine" toggle.
- **Day planner** (assistant, dormant schema): item kinds TASK | MEETING | BREAK | BUFFER; statuses PLANNED | IN_PROGRESS | DONE | SKIPPED | CANCELLED; `buildDayPlan` anchors meetings (+15-min travel buffer when location set), inserts 45-min lunch ~13:00 when workday ≥7h, schedules open tasks 60-min slots ordered overdue → due date → priority, flags unscheduled; `rearrangeDay("I'm out until…")` moves flexible items, suggests tomorrow slots, warns on HIGH/URGENT deadline moves; missed-start watch with grace (default 15 min) + escalation stages; UI auto-refresh 60s.

---

## 8. VIDEO DIVISION (fully working)

### 8.1 Packages
- Fields: name, description, businessCategory (12 values), videoCount (0–500), photoDeliverables, shootSessions (0–100), shootDurationHours (0–24), revisionRounds (0–20), deliverableFormats, turnaroundDays (0–365), licensingTerms, additionalWorkTerms, price (0–10M), `isActive`, **deliverableTemplate** (JSON ≤200 items: title, category, platform, aspectRatio, durationSec).
- **Contract snapshot rule**: VideoProject stores packageNameSnapshot/agreedVideoCount/revisionAllowance at attach time — later package edits never rewrite agreements.
- Seed example: "Restaurant Monthly Reels — 6 Videos", £720.

### 8.2 Video projects
- 1:1 Project extension: creativeDirection, campaignObjective, targetAudience, distributionPlatforms, targetFormats, shootLocations + contract snapshot + clientVisibleNotes. Creation dialog prefills quantity/price/revision rounds from chosen package; `createDeliverables:true` auto-creates N PLANNED deliverables from the template.

### 8.3 Deliverables & the state machine (server-enforced, invalid → 422)
Reference `VD-…`; category (10 values: FOOD_SOCIAL_REEL, RESTAURANT_PROMO, BUSINESS_PROMO, PROPERTY_WALKTHROUGH, PRODUCT_AD, CORPORATE_BRAND_FILM, EVENT_COVERAGE, PERSONAL_BRAND, TESTIMONIAL, OTHER); priority; targetPlatform/aspectRatio/targetDurationSec; videographer/editor assignment; lifecycle timestamps; **footageBackupVerified gate**; revisionCount/revisionAllowance (0–20); blockers/internalNotes/clientNotes; **DELIVERED requires deliveryReference**; replacement linkage (`replacesId` must reference a CANCELLED deliverable; `isReplacement`; `cancelReason`).

| From → To | Allowed roles | Extra requirement |
|---|---|---|
| PLANNED→SCHEDULED | OWNER, CLIENT_MANAGER, CREATIVE_DIRECTOR | — |
| SCHEDULED→SHOT | OWNER, CM, VIDEOGRAPHER | — |
| SHOT→FOOTAGE_READY | OWNER, CM, VIDEOGRAPHER | footageBackupVerified=true |
| FOOTAGE_READY→EDITING | OWNER, CM, VIDEO_EDITOR, CREATIVE_DIRECTOR | — |
| EDITING→INTERNAL_REVIEW | OWNER, CM, VIDEO_EDITOR, CREATIVE_DIRECTOR | — |
| INTERNAL_REVIEW→EDITING (reject) | OWNER, CM, CREATIVE_DIRECTOR | — |
| REVISION_REQUIRED→EDITING | OWNER, CM, VIDEO_EDITOR, CREATIVE_DIRECTOR | — |
| APPROVED→DELIVERED | OWNER, CM | deliveryReference |
| *→CANCELLED | OWNER/CM (INTERNAL_REVIEW & APPROVED & CLIENT_REVIEW: OWNER only) | reason required |
| DELIVERED / CANCELLED | terminal | — |

Nothing auto-advances by time. Assignment gate: non-global roles must be the assigned editor/videographer. Notifications fire on every transition (SCHEDULED→videographer; INTERNAL_REVIEW→OWNER+CD reviewers; APPROVED/DELIVERED→editor; CANCELLED→editor+videographer). UI "Next actions" bar maps each status to its button.

### 8.4 Creative briefs
Structured JSON versions (objective, audience, keyMessage, hook, script, scenes, shotList, voiceover, dialogue, musicDirection, branding, onScreenText, captions, callToAction, referenceLinks, requiredAssets, aspectRatio, durationSec, deliveryPlatform); `versionNumber` unique per deliverable; approval chain **DRAFT → INTERNAL_APPROVED → CLIENT_APPROVED**; history newest-first; permission `briefs.edit` + assigned/manager/CD.

### 8.5 Edit versions & review pipeline
`VideoVersion {versionNumber, previewReference, changeSummary, reviewStatus}`; review statuses **PENDING_INTERNAL, INTERNAL_REJECTED, PENDING_CLIENT, CLIENT_REJECTED, APPROVED, SUPERSEDED**. Register versions only while EDITING/REVISION_REQUIRED (else 422); increments currentVersionNumber. **Internal review** (OWNER/CD/CM; self-approval blocked): approve → version PENDING_CLIENT + deliverable CLIENT_REVIEW + notify uploader + client portal users (`VERSION_READY_FOR_REVIEW`); reject → back to EDITING with feedback. **Client review via portal**: APPROVED → version+deliverable APPROVED; REVISION_REQUESTED → version CLIENT_REJECTED + deliverable REVISION_REQUIRED + revisionCount++ (within allowance). **VersionComment** with optional timecode; clients only ever see their own comments + PENDING_CLIENT/APPROVED versions.

### 8.6 Shoots
Reference `SH-…`; date, start/end "HH:mm", timezone (default Europe/London), address/locationNotes, manager, clientContact/accessArrangements/callSheetNotes/transportNotes, budgetedTravelCost/actualCost, attendance/completion/incident notes, reschedule/cancel reasons. Statuses **PLANNED, SCHEDULED, COMPLETED, CANCELLED, RESCHEDULED**.
- Schedule: crew roles MANAGER | VIDEOGRAPHER | ASSISTANT (unique per session); linked PLANNED deliverables → SCHEDULED (+ plannedShootDate); full-day equipment reservations auto-created; **conflict detection (non-blocking flags)**: invalid time, end ≤ start, crew double-booking (overlap on same day), equipment double-booking; notify crew + client portal users.
- Edit/reschedule: blocked when COMPLETED/CANCELLED; date/time change → back to SCHEDULED, re-detect conflicts excluding self, notify crew + clients.
- Complete: **manual only** (`shoots.markComplete` or the shoot's manager; never time-based), records attendance/completion/incident notes + actualCost. Cancel: reason required; linked SCHEDULED deliverables revert to PLANNED.
- **Call sheet page**: print-optimized — location, access, contacts, crew table w/ phones, shot list (platform/aspect/duration + brief keyMessage/hook), equipment list; **excludes internal notes and costs by design**.

### 8.7 Editing queue, equipment, media, scope changes, expenses
- **Editing queue**: deliverables in FOOTAGE_READY/EDITING/REVISION_REQUIRED/INTERNAL_REVIEW; VIDEO_EDITOR sees own only; ordered deadline asc, priority desc; rows carry currentVersion, reviewStatus, revision x/allowance, blockers, waitingSince.
- **Equipment**: items w/ status **AVAILABLE | RESERVED | MAINTENANCE | RETIRED** (retired rejected at scheduling), reservations list, create/edit/status transitions (Mark available / Maintenance / Retire).
- **Media registry**: metadata + external URLs only ("storage not configured" honest flag, `storageConfigured:false`); kinds **ORIGINAL_FOOTAGE, PROXY, MUSIC, IMAGE, SCRIPT, PREVIEW_EXPORT, FINAL_EXPORT, CLIENT_REFERENCE**; accessScope INTERNAL | CLIENT; status REGISTERED | VERIFIED | FAILED; licenseExpiry; ≤200 newest; delivery-role scoping.
- **Scope changes**: types **ADDITIONAL_DELIVERABLES, PACKAGE_CHANGE, OTHER**; statuses **PROPOSED → APPROVED | REJECTED**; approval is transactional: agreedVideoCount++, project agreedPrice & budget += priceImpact, N PLANNED "Additional video…" deliverables auto-created.
- **Expenses**: categories **VIDEOGRAPHER, EDITOR_FREELANCER, TRAVEL_FUEL, EQUIPMENT_RENTAL, LOCATION_FEE, MUSIC_LICENCE, OTHER**; amount 0.01–1,000,000; feeds profitability.

### 8.8 Video dashboard & finance
Dashboard (role-scoped): contracted (non-cancelled), delivered, cancelled, remaining, overdue, completion % (zero-safe "—"), activeProjects, awaitingInternalReview/awaitingClientReview, stageCounts per status (pipeline bars), upcomingShoots (6), recentDeliverables (8). Finance profitability (`/api/finance/summary`): budget, actual (Σ expenses), contribution, margin %, invoiced, collected, outstanding per project + totals; service filter WEBSITE|VIDEO_PRODUCTION; reports page tabs All services | Website | Video with 9-stage pipeline bars + KPI cards + team workload by role.

---

## 9. BILLING & FINANCE (two stacks — Stack A dormant-rich, Stack B working-legacy)

### 9.1 Stack A entities & states (Phase 3, dormant)
- **ServicePlan**: MONTHLY | QUARTERLY | YEARLY, priceMinor, allowanceHours, includedServices ≤20, terms, autoRenew, isActive, isSample. Example seeds: Care £29/mo (2h), Business Care £49/mo (4h), Growth Care £79/mo (6h).
- **Quote**: statuses **DRAFT, SENT, ACCEPTED, REJECTED, EXPIRED, CANCELLED** (EXPIRED entered only by job; ACCEPTED/REJECTED/EXPIRED/CANCELLED terminal). Lines: description ≤300, quantity ≥1, unitPriceMinor, discountMinor (absolute per-line, capped), taxRateBps 0–10000. `accept` writes an **immutable snapshot** (lines+totals+acceptedByName); send requires ≥1 line & total>0; **"AgencyOS does not email the client"**.
- **Invoice**: statuses **DRAFT, ISSUED, PARTIALLY_PAID, PAID, OVERDUE, REFUNDED, VOID**; kinds ONE_OFF | RENEWAL; DRAFT-only editing ("issued invoices are corrected by voiding and replacing"); issue rate-limited 30/min; void requires reason (3–500) and is blocked when verified paid >0 or PENDING allocations exist; **paid/pending/outstanding are server-derived caches**, never client input.
- **Payment**: statuses **PENDING, VERIFIED, FAILED, REFUNDED**; methods **BANK_TRANSFER, CASH, CARD_MANUAL, CHEQUE, OTHER**; allocation validation (Σ ≤ amount, one per invoice per payment, invoice unpaid, ≤ outstanding); **verify is the moment money becomes real** (recompute paid cache → PARTIALLY_PAID/PAID); fail keeps allocations for audit; **refund founder-only**, FIFO reduction via effectiveAllocations (oldest-first), fully-refunded → invoice REFUNDED (terminal); flag-refund (SUPPORT_FINANCE; categories REFUND | CHARGEBACK | DISPUTE) only notifies founders.
- **Subscription**: statuses **PENDING, ACTIVE, PAST_DUE, PAUSED, CANCELLED, ENDED**; currency immutable; plan/price/interval changes write events (PLAN_CHANGED, PRICE_CHANGED, STATUS_CHANGED, RENEWAL_INVOICED, PAUSED, RESUMED, CANCELLED, ENDED, NOTE); `cancelAtPeriodEnd` flags cancellation (serves out the period); manual renew founder-only (409 on duplicate period invoice).
- **Invoice math** (integer minor units only): tax-exclusive default vs tax-inclusive; totals = server-recomputed sum of per-line figures; MRR = ACTIVE+PAST_DUE only (MONTHLY/÷3/÷12); periods calendar-clamped month-end; **no proration**; numbering `max+1` with 5 P2002 retries, prefixes configurable (INV-/QT-/PAY-).
- **Billing settings** (founder-only, 15 fields): businessName, businessAddress, businessEmail, businessPhone, vatNumber, invoicePrefix, quotePrefix, paymentRefPrefix, defaultTaxRateBps, taxInclusiveDefault, defaultPaymentTermsDays (14), defaultQuoteExpiryDays (30), defaultInvoiceTerms, defaultQuoteTerms, defaultInvoiceNotes.
- **Gateway**: adapter registry [stripeAdapter, manualAdapter]; Stripe **never reports configured=true** in this build ("scaffolded but not activated"); honest "record payments manually".
- **Billing jobs** (`runBillingTasks`): EXPIRE_QUOTES · FLAG_OVERDUE · SUBSCRIPTION_PAST_DUE (hard rule: never touches Website.lifecycleStatus — late payer's site never suspended) · RENEWAL_INVOICES (duplicate-guarded, atomic period advance). Manual `POST /api/billing/jobs/run` (5/min); scheduled tick disabled (schema gap).
- **UI**: tabs Overview | Invoices | Quotes | Subscriptions | Payments | Plans; 8 KPI cards + definitions panel + renewals + recent payments + gateway alert; list filters per tab; invoice detail with print window (net/tax/gross table, balance sidebar), payment allocations w/ FIFO-effective display; subscription detail with inline autoInvoice/autoRenew switches, "Cancel now vs at period end"; payment dialog with allocation editor; plans CRUD (delete blocked when subscriptions exist).

### 9.2 Stack B (working legacy finance)
- Invoice `INV-<year>-<seq>`; statuses DRAFT, ISSUED, PAID, OVERDUE, CANCELLED (legacy constants variant DRAFT/SENT/PAID/OVERDUE/VOID in schema enum); payments PENDING/VERIFIED/REJECTED (verify requires **evidenceNote ≥10 chars**; refund = founder-only new VERIFIED REFUND payment); subscriptions planName + scopeJson ≤30 + monthlyPriceCents; `/app/finance` tabs **Invoices** (Send / Mark paid / Void by status) and **Project profitability** (Budget/Actual/Invoiced/Collected/Outstanding, margin %).
- **Billing questions**: types **QUESTION | CANCELLATION_REQUEST**; statuses **OPEN → IN_REVIEW → RESOLVED | REJECTED | ACCEPTED**; client submits via portal (notifies SUPPORT_FINANCE+founder; audit; never changes billing records); staff respond w/ written response → terminal stamps resolvedAt + notifies portal users. Portal billing surface strictly **read-only** ("No card data exists anywhere in the system"); payment instructions = PAYMENT_GATEWAY_URL env or honest bank-transfer message.

---

## 10. WEBSITES, DEPLOYMENTS, MAINTENANCE, MONITORING, INCIDENTS (dormant stack, code-complete)

### 10.1 Websites & domains
- Website: clientId, name, primaryDomain, lifecycle **PLANNED, IN_DEVELOPMENT, STAGING, LIVE, SUSPENDED, RETIRED**, environment PRODUCTION/STAGING/DEVELOPMENT, websiteType (BROCHURE, ECOMMERCE, BOOKING, LANDING, PORTFOLIO, OTHER), framework, repositoryUrl, hostingProvider, productionUrl/stagingUrl, domainRenewalDate, sslExpiryDate, maintenanceCoverage **NONE/BASIC/STANDARD/PREMIUM**, launchDate, technicalNotes ≤20,000, archivedAt, isSample. Duplicate primaryDomain per client → 409. Archive/restore; detail tabs Overview / Technical / Domains / Tasks / Projects / Documents / **Operations** (monitoring config + run-check-now + incidents + maintenance + deployments) / Billing / Activity.
- Domains: registrar, renewalDate, autoRenew (default true), certNotAfter/certCheckedAt, rdapExpiryDate/rdapCheckedAt, errors; add/remove (renewal tracking stops); renewal colouring (<30 days red).

### 10.2 Deployments
- Record-only (nothing auto-deploys): `DEP-xxxxxxxx` refs; environments PRODUCTION/STAGING/DEVELOPMENT; statuses **QUEUED, BUILDING, DEPLOYING, SUCCESSFUL, FAILED, CANCELLED, ROLLED_BACK** with transition matrix (FAILED requires errorSummary; SUCCESSFUL→ROLLED_BACK only); post-deployment health PASSED/FAILED/NOT_CHECKED + note editable after completion; rollback linkage; commitSha 7–40 hex validation.

### 10.3 Maintenance
- Schedules: frequency **WEEKLY, MONTHLY, QUARTERLY, YEARLY** (7/30/91/365 days), nextDueDate, assignee, checklist template ≤30 items, isActive toggle stops generation; delete keeps runs.
- Runs: statuses **PLANNED, IN_PROGRESS, COMPLETED, SKIPPED, CANCELLED** (validated transitions; **COMPLETED requires every item ≠ PENDING**; completing a scheduled run auto-advances schedule nextDueDate); checklist categories AVAILABILITY, FORMS, LINKS, SSL_DOMAIN, BACKUP, SECURITY, PERFORMANCE, UPDATES, SUMMARY, GENERAL; results **PENDING, PASSED, FAILED, ATTEMPTED, SKIPPED, NOT_APPLICABLE** ("PASSED/FAILED mean a real attempt was made"); per-item notes + evidence document (must belong to same website); **monthly report assembled only from recorded evidence** (honesty rule); duplicate run guard 409.
- Legacy SOP reports: checks UPTIME, SSL, BACKUPS, LINKS, UPDATES, CONTENT, MOBILE; PASS/FAIL/SKIPPED **each requires ≥5-char evidence**; DRAFT → COMPLETED notifies portal users exactly once.

### 10.4 Monitoring
- MonitorConfig: enabled, check URL (**SSRF-guarded**), acceptedStatuses ("200-299" canonical), intervalMinutes 1–1440 (default 15), timeoutSeconds 1–60 (10), failureThreshold 1–20 (3), recoveryThreshold 1–20 (2), degradedAfterMs 100–60000 (5000); health states **UNKNOWN, HEALTHY, DEGRADED, DOWN** (+ derived DISABLED); error categories DNS, CONNECTION, TIMEOUT, TLS, HTTP_STATUS, REDIRECT, BLOCKED_URL, UNKNOWN; material config change resets counters.
- Checks: real HTTP fetches (batches of 3, 30s overlap guard), TLS certificate + RDAP domain lookups; jobs **WEBSITE_HEALTH_CHECKS** and **DOMAIN_SSL_CHECKS** (manual or scheduled; default cadence 6h via `MONITORING_DOMAIN_CHECK_HOURS`).
- Summary KPIs: websitesMonitored/healthy/degraded/down/unknown/disabled, activeIncidents, openIncidentsBySeverity, checksToday/failuresToday, domainsExpiringSoon, certsExpiringSoon, schedulerRunning, last job runs. UI tabs **Overview | Websites | Checks | Domains | Jobs**; per-site Run check with honest skipped reasons; config dialog; job history with Run-now buttons (founder).

### 10.5 Incidents
- `INC-####` numbering; severities **SEV1–SEV4**; statuses **DETECTED, INVESTIGATING, IDENTIFIED, MITIGATING, MONITORING_RECOVERY, RESOLVED, CLOSED** (transition matrix; RESOLVED requires resolution text; reopen requires reason and clears resolution stamps); detection sources MONITORING, MANUAL, DOMAIN_SSL, DEPLOYMENT; ≤10 websites per incident; timeline event kinds CREATED, STATUS_CHANGED, OBSERVATION, NOTE, RECOVERY, REOPENED, TICKET_LINKED, TICKET_UNLINKED.
- **Incident engine (automatic)**: on DOWN → attach evidence to open incident or auto-create SEV3 DETECTED incident ("Website down: {name}"); on confirmed recovery → RECOVERY event; **all-websites-recovered auto-resolves untouched auto-incidents**; human-touched get NOTE; **linked tickets never auto-closed**. Ticket link: one incident per ticket.

---

## 11. DOCUMENTS & ASSETS

- Documents: upload (multipart; client/website/project links + note), edit links/note, delete (best-effort disk removal), download (streams attachment; honest 404 "File is missing from storage (metadata only)"). Storage rules: `./uploads` **outside /public**, MIME allowlist (jpeg/png/webp/gif, pdf, txt, csv, zip, doc(x), xls(x), mp4, mp3; **SVG deliberately excluded** — stored XSS), **10 MB cap**, UUID names, path-traversal guard.
- Portal assets: visibility CLIENT | INTERNAL; download matrix (founder / own-client CLIENT-visibility / assigned developer / CM / SUPPORT_FINANCE); denied → **404 + DENIED audit**; upload rate limit 20/min.

---

## 12. COMMUNICATIONS (dormant stack, code-complete)

### 12.1 Gmail inbox
- OAuth: scopes openid, email, profile, gmail.readonly, gmail.send; state cookie 10-min TTL; connect/disconnect/reconnect; tokens **AES-256-GCM encrypted** (secret-box, HKDF key from `AGENCYOS_TOKEN_SECRET` or DB-persisted fallback); refresh <120s TTL; `invalid_grant` → REAUTH_REQUIRED; fetch retries w/ bounded backoff.
- Connection states: **NOT_CONFIGURED, DISCONNECTED, AWAITING_AUTHORISATION, CONNECTED, SYNCING, ERROR, REAUTH_REQUIRED**. Sync: INITIAL (full INBOX) / INCREMENTAL (history.list) / RECOVERY; cap `GMAIL_MAX_MESSAGES_PER_SYNC` (default 50); worker pool 3; sync runs IN_PROGRESS/SUCCESS/PARTIAL/FAILED; scheduler disabled (would be 5-min interval, `GMAIL_SYNC_INTERVAL_MINUTES=0` kill-switch); manual sync 1/15s.
- Parsing → threads; **HTML sanitisation**: strict allowlist (28 tags; script/style/iframe discarded with content; only http/https/mailto schemes; links forced `target=_blank rel=noopener`); raw HTML never rendered — sanitised version in sandboxed iframe.
- **Matching rules (decision order)**: exact EmailMatchRule hit → CONFIRMED; exact Contact.email → CONFIRMED; exact Client.email → CONFIRMED; unique domain across contacts → SUGGESTED (never auto-confirms); else NEEDS_REVIEW; NO_MATCH is operator-only terminal; thread inheritance (already-linked ticket ⇒ CONFIRMED w/o matcher).
- Match decisions (founder-only): CONFIRM (client/website/ticket/createTicket; upserts match rule) / UNRELATED / LINK_TICKET; cross-client guards; audits.
- UI: tabs All / Needs review / Matched / Unrelated; search, client, direction filters; EmailDrawer (plain text default, formatted view sandboxed, thread list, attachments); MatchPanel (Save match, Link to ticket, Create ticket from email, Mark unrelated).
- Attachments: streamed via Gmail, 10 MB cap + MIME allowlist, no-store.

### 12.2 Support tickets (3 generations: Gen A broken; Gen B portal working; Gen C Gmail messaging dormant)
- Gen C statuses: **NEW, OPEN, IN_PROGRESS, WAITING_CLIENT, WAITING_THIRD_PARTY, RESOLVED, CLOSED** (full transition matrix incl. CLOSED→OPEN reopen); sources EMAIL | MANUAL; message kinds **CUSTOMER_MESSAGE, REPLY, INTERNAL_NOTE**; delivery statuses **DRAFT, PENDING_SEND, SENT_ACCEPTED, FAILED, UNCERTAIN**; priorities LOW/NORMAL/HIGH/CRITICAL; numbering `TKT-####` (max+1, 3 retries).
- Reply flow: REPLY always creates a **DRAFT**; send exclusively via `/send` (SUPPORT_FINANCE; Gmail-only channel — no SMTP/WhatsApp/SMS anywhere); **crash-safe PENDING_SEND persisted before network**; timeout → UNCERTAIN; **reconcile** searches Gmail by Message-ID (found → SENT_ACCEPTED, not found → stays UNCERTAIN, never fabricated); PATCH mark-FAILED acknowledges risk; INTERNAL_NOTE immutable + **leak-guarded** (content never leaves workspace).
- SLA: `slaTargetMinutes` + firstResponseAt feed the sweep's TICKET_SLA_BREACH.
- UI: list filters status ("Open (active)" CSV), priority, client→website cascade, assignee, awaiting-reply toggle, sorts; detail with transition-restricted status Select, dedicated Resolve dialog (resolution summary required), Reopen, conversation card visuals per kind (customer left, reply right w/ delivery badge, internal amber + Lock), ReplyComposer (To prefill, CC reveal, quote block, **two-step send confirmation**, Gmail gate with explanation), RelatedTasksCard (link/unlink/create pre-seeded task).
- Portal tickets (working): create (subject ≤200, body ≤8000, project, priority LOW/MEDIUM/HIGH/URGENT), reply (reopens RESOLVED/CLOSED → OPEN), staff notified; internal replies filtered `isInternal:false`; legacy replies visibility CLIENT | INTERNAL.

---

## 13. AI ASSISTANT, VOICE & TELEPHONY (dormant schema, code-complete)

### 13.1 AI chat (`POST /api/ai/chat`)
- Access OWNER/CM/SUPPORT_FINANCE/CREATIVE_DIRECTOR; rate limit **40 msgs/10 min**; z-ai SDK `chat.completions.create` with thinking disabled; 12-message history, **6 tool rounds max**; conversations persisted (title = first 60 chars); **conversation context** (12 recent events) enables "move it" resolution.
- Two personas: OWNER → "personal AI chief of staff" (timezone offset rules, intent classification, **honesty guard**, day-planning shortcuts); non-OWNER → "private operations assistant" (owner-only tools filtered; reminders in-app only).
- Tool protocol: model replies `{"action","args"}` JSON; robust parser (fenced → whole → substring); same-turn duplicate execution guard; TOOL_RESULT feedback; **server-side honesty guard**: success-claim regex without a mutating tool ⇒ appends correction + audits `AI_UNBACKED_CLAIM_CORRECTED`.
- **Memories**: kinds FACT | PREFERENCE | COMMITMENT | DEADLINE | PROCESS | NOTE; content ≤2000; pinned; client/project links; CRUD + search UI ("nothing is invented… survives refresh and sign-out").
- **All 25 tools**: shared — memory_save, memory_search, tasks_create (recurrence DAILY/WEEKLY/MONTHLY with auto-spawn on completion), tasks_list, tasks_update, tasks_complete, meetings_create (duplicate guard ±2min/10min, conflict check w/ force), meetings_update (EDIT-only via resolveMeetingReference; identity preserved; un-cancels), meetings_cancel (**confirmed must be true**), meetings_find, meetings_complete, today_agenda, deadlines_week, projects_list, clients_list, leads_needing_followup, enquiries_list, incidents_list, health_summary; OWNER-only — day_plan_create, day_view, day_now, day_schedule_item (edit-before-create), day_move_item, day_complete_item, day_cancel_item (meeting needs confirmation), day_rearrange (unavailableUntil, apply=false proposal-first), profile_read (masked phone).

### 13.2 Voice endpoints
- `POST /api/ai/voice/transcribe` — base64 audio ≤6 MB, formats webm/wav/mp3/ogg/m4a; SDK ASR; rate 20/5min.
- `POST /api/ai/voice/speak` — text ≤1000, speed 0.5–2, **fixed voice `tongtong`**, WAV; rate 30/5min. UI: mic button records → transcribe → auto-send; speaker toggle plays WAV replies with graceful text fallback.

### 13.3 Assistant (OWNER-only chief of staff)
- Profile: preferredName, communicationStyle **WARM_DIRECT | CONCISE | FORMAL**, timezone (12 supported), workday start/end, callWindow, quietHours, maxCallsPerDay 1–20, callRetryLimit 1–5, retryIntervalMin 5–120, call triggers callOnMissedStart/callOnDeadlineRisk/callOnSystemCritical, fallbackChannels IN_APP | EMAIL, autoApplyRoutine, graceMinutes 1–240 (default 15), escalationIntervalMin, callingEnabled + **explicit consent required** (server-enforced).
- Phone verification: normalize E.164, 6-digit code (SHA-256 stored, 15-min expiry), Twilio SMS when configured else **honest local mode** (code shown in response with disclosure); number change resets verification + disables calling; verify endpoint timing-safe.
- Calls page: provider state, calling state, last 50 CallRecords (reason, status, **masked phone**, transcript turns — only when consent exists, last 40 kept), last 50 JobRecords, failed count; auto-refresh 30s; honest SKIPPED_NO_PROVIDER banner.
- **Call reasons**: MISSED_START, DEADLINE_RISK, SYSTEM_CRITICAL, TEST. Statuses: COMPLETED, RINGING, IN_PROGRESS, QUEUED, NO_ANSWER, BUSY, FAILED, FAILED_PROVIDER, SKIPPED_NO_PROVIDER, CANCELLED, SUPPRESSED.
- **Channel decision (ordered fallback reasons)**: calling disabled → consent missing → phone unverified → provider unconfigured → event toggle off → quiet hours → outside calling hours → daily limit reached → else CALL. Baseline in-app MISSED_START notification always sent with the honest decision reason.
- **Only MISSED_START places calls today**; DEADLINE_RISK/SYSTEM_CRITICAL/TEST are modeled but insight jobs deliver in-app only; `/api/assistant/calls/test` route **does not exist** (buildTestCallTwiml unused).

### 13.4 Twilio telephony
- Config: TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER, PUBLIC_BASE_URL (https) — missing[] reported honestly; **a call is never simulated**.
- Webhook security: HMAC-SHA1 signature validation (timing-safe) rebuilt from PUBLIC_BASE_URL; status callback updates CallRecord (duration/endedAt) and notifies CALL_FAILED on NO_ANSWER/BUSY/FAILED; voice webhook re-verifies active OWNER + consent **every turn**.
- Call conversation: deterministic opening line per reason (no LLM latency); live-phone LLM persona with 9 whitelisted call tools, max 3 tool rounds, **14-turn hard cap**; `<END/>` marker → polite goodbye (CONVERSATION_ENDED); 2 silent gathers → NO_INPUT goodbye; LLM failure → honest apology; **no call recording** (text transcript only, consent-gated); no inbound call handling (outbound-only).
- Trial-account limits (error 21219) are **not encoded** — operator must verify the destination number in Twilio Console.

---

## 14. MEETINGS & CALENDAR

- Working stack: `GET/POST /api/meetings` (any staff; title ≤160, client/project, start/end ISO, location ≤200, notes ≤2000), PATCH (end>start), DELETE (`meetings.manage` = OWNER/CM/WEB_DEVELOPER/CREATIVE_DIRECTOR). `/app/calendar` page: meetings + shoots unified list (−7d…+60d), "Schedule meeting" dialog (client, project, date, local times, location).
- Dormant AgencyOS meetings: working hours 09:00–17:30, 30-min slots, availability endpoint, conflict confirm ("Book anyway"), durations 30/45/60/90/120, 13-timezone picker, cancel (creator or OWNER; reason ≤1000), outcome recording (free text, markCompleted default true), "Internal scheduling only — external calendar sync is not connected" honesty notes.
- AI scheduling: resolveMeetingReference (id → context → strict title match ±30 days; AMBIGUOUS with ≤4 candidates, never silent pick), natural date parser (today/tomorrow/weekdays/"5 november"/bare times), conflict surfacing with force-gated override.

---

## 15. CLIENT PORTAL (`/portal/**`)

### 15.1 Scoping & security
- Single portal role: CLIENT (multiple users per org). Founder may view-as client (`?clientId=` required + audited `PORTAL_VIEW_AS_FOUNDER`); clients cannot specify clientId (403). Project visibility = explicit `ProjectPortalAccess` row OR no rows + org mode **OPEN** (default) vs **RESTRICTED**. Foreign resources → uniform 404.

### 15.2 Pages (working set)
- **Overview**: welcome header; 3 KPI cards (Videos awaiting your review → /portal/deliverables; Active projects; Open support requests); Upcoming filming days (max 5); Your projects list; Recent invoices (first 4).
- **My projects**: per-project card (icon by serviceType, reference · manager · target date, StatusBadge from DISCOVERY/IN_PROGRESS/REVIEW/COMPLETED/ON_HOLD/CANCELLED), **video contract snapshot** (N contracted videos · package · clientVisibleNotes), filming days, videos-in-project list with per-deliverable status.
- **Video reviews**: deliverable cards (reference · project · platform · aspect · duration; clientNotes box), **pending-review box** (version n, changeSummary, Open preview link, ReviewDialog → feedback required-for-revision + timecode + Cancel / Request revision / **Approve version** — "Approving locks this version"), past versions w/ own comments + timecode, footer count. Approval/revision POST binds to PENDING_CLIENT version only; side effects §8.5.
- **Deliveries**: DELIVERED only; external delivery-reference link or "Ref: …" text; honest empty states.
- **Invoices**: read-only table (Number | Project | Amount | Issued | Due | Status from DRAFT/SENT/PAID/OVERDUE/VOID); "Payment collection is handled directly with your account manager."
- **Support**: New request dialog (Subject ≤200, Related project, Priority, Description ≤8000); ticket cards with reply thread bubbles; Reply on any non-CLOSED ticket (≤4000) → reopens if resolved; staff notified.
- **Notifications** (not in nav; bell/avatar): mark all/one read, click-through links, in-app-only copy.
- **Account**: change password (min 10; revokes all sessions; auto-redirect to /login); temporary-password alert.

### 15.3 Dormant portal features (APIs coded, pages missing, schema gap)
Briefs (DRAFT → SUBMITTED → IN_REVIEW → ACCEPTED | REJECTED; edit locked after submit; review notes agency-owned); Demos (PREPARING → READY_FOR_FOUNDER → AUTHORIZED_FOR_PREVIEW → SENT_TO_CLIENT → APPROVED | CHANGES_REQUESTED; founder-only authorize; client approve → ApprovalEvent "…no billing, publishing or extra work authorized by this approval"; request-changes → auto-creates ChangeRequest); Change requests (SUBMITTED → UNDER_FOUNDER_REVIEW → SCOPE_REVIEWED → APPROVED | REJECTED → CONVERTED_TO_TASK; convert creates HIGH/BACKLOG task — **the only path from client request to developer work**); read-only billing detail; read-only meetings; project detail with clientVisible milestones + maintenance reports.

---

## 16. INTEGRATIONS & JOBS

### 16.1 Integrations (dormant)
- Provider registry (honest): **GITHUB** (implemented:false; capabilities "repository metadata (read)", "signed webhook receipt"), VERCEL, NETLIFY, CLOUDFLARE_PAGES (empty).
- Connections CRUD: config JSON AES-256-GCM encrypted, never returned; statuses **NOT_CONFIGURED, CONNECTED, ERROR, DISABLED**; provider unique 409; delete destroys encrypted credentials.
- **GitHub webhook**: no session auth; HMAC SHA-256 over raw body vs x-hub-signature-256; idempotent per delivery; only `deployment_status` acts (pending→BUILDING, in_progress→DEPLOYING, success→SUCCESSFUL, failure|error→FAILED); **never creates deployments or invents outcomes**; malformed JSON recorded FAILED with 200.
- Repo link: `GET /api/integrations/github/repo?url=…` (requires GITHUB_TOKEN; returns fullName/description/defaultBranch/pushedAt/private/htmlUrl).
- Status endpoint: github env flags + connections + recent webhook events + provider support matrix.

### 16.2 Jobs & schedulers
- **Job keys**: WEBSITE_HEALTH_CHECKS · DOMAIN_SSL_CHECKS · MAINTENANCE_REMINDERS · DEPLOYMENT_RECONCILIATION · BILLING_TASKS · NOTIFICATION_SWEEP. Run statuses RUNNING/SUCCESS/PARTIAL/FAILED; triggers SCHEDULED/MANUAL; manual runs always record, scheduled no-ops don't.
- `POST /api/jobs/run {jobKey}` founder-only (10/min); `GET /api/jobs` founder-only history w/ filters; monitoring Jobs tab UI.
- Scheduler v2 (dormant): 60s ticks — heartbeat, persistent JobRecord queue (8/tick, stale-RUNNING recovery 5 min, backoff 1/2/4 min, max attempts → FAILED + incident), missed-start contact jobs (idempotency keys, suppression rules incl. "admin replied since last contact"), task reminders (one-shot `remindedAt`), every 5th tick health checks + 4 daily insight jobs (INSIGHT_DAY_OVERLOAD, INSIGHT_DEADLINE_RISK, INSIGHT_DELIVERY_FAILURES, INSIGHT_FOLLOWUPS) keyed by Asia/Kolkata date.
- Process schedulers (all dormant, env kill-switches): Gmail 60s (`GMAIL_SYNC_INTERVAL_MINUTES`), Monitoring 60s (`MONITORING_SCHEDULER_DISABLED=1`), Billing 10min (`BILLING_JOBS_INTERVAL_HOURS=0` disables). Multi-instance guidance: disable in-process, drive via external cron → manual endpoints.

---

## 17. SECURITY, AUDIT & RATE LIMITS

- **Audit**: `AuditLog {actorType EMPLOYEE|CLIENT_USER|SYSTEM, actorName, action, entityType, entityId, summary, metadata}` append-only; auth actions (AUTH_LOGIN, AUTH_LOGIN_FAILED, AUTH_PASSWORD_CHANGED, AUTH_RESET_REQUESTED, AUTH_PASSWORD_RESET, SIGNUP_*, TEAM_*, HEALTH_CHECK_RUN, PORTAL_*, PROJECT_*, DELIVERABLE_TRANSITION, CLIENT_VERSION_APPROVED, CLIENT_REVISION_REQUESTED, PUBLIC_ENQUIRY_RECEIVED, GMAIL_*, TICKET_*, INVOICE_*, PAYMENT_*, QUOTE_*, SUBSCRIPTION_*, BILLING_SETTINGS_UPDATED, AI_* …); legacy `logAudit` (result ALLOWED/DENIED/SUCCESS/FAILURE + ip) and `logActivity` (27 entity types) are schema-gap writers that never throw; sanitized `/api/activity` feed hides ip/detail/DENIED rows; `/app/audit` (OWNER, CM) shows latest 100.
- **Rate limits (in-memory, per-process; documented limitation)**: enquiries 5/h + 12/day per hashed IP + 150/day global; signup 5/h; signup-requests 5/h and 5/10min; invoice issue 30/min; payment create/verify 60/min; refund 30/min; billing settings 20/min; billing jobs 5/min; jobs run 10/min; portal asset upload 20/min; gmail OAuth start 5/min; gmail sync 1/15s; gmail send 10/min; monitoring checks 10/min; **AI chat 40/10min, speak 30/5min, transcribe 20/5min**.
- **Secrets**: AES-256-GCM (secret-box) for OAuth tokens; scrypt passwords; hashed session/reset tokens; hashed IPs (`enquiry-v1:` / `signup:` salts); secrets never logged/returned.
- **Uploads**: outside /public, 10 MB, MIME allowlist, SVG excluded, UUID names, traversal guard, single authorized download path.
- **Headers** (next.config): X-Content-Type-Options nosniff, X-Frame-Options DENY, Referrer-Policy strict-origin-when-cross-origin, Permissions-Policy camera/microphone/geolocation denied; CSP deliberately unset (documented).
- **Health**: `GET /api/health` (public; DB ping; 500 when down); `GET /api/system/health` (OWNER/CM/SF; incidents, health checks DATABASE/HTTP/AUTH/SCHEDULER/REMINDERS with OK/DEGRADED/FAIL, scheduler heartbeat honesty, business signals, job stats, channels inApp active / email+push not-configured); `POST /api/system/health` OWNER-only run-now.

---

## 18. DEVOPS, SCRIPTS, TESTS, DOCS

### 18.1 Scripts (package.json)
`dev` (bootstrap-if-empty → next dev :3000 → tee dev.log) · `build` (next build + copy static/public into standalone) · `start` (NODE_ENV=production bun standalone server → server.log) · `lint` · `db:push` / `db:generate` / `db:migrate` / `db:reset`.

### 18.2 Tool scripts (scripts/)
- `bootstrap-if-empty.ts` — dev-only boot guarantee: self-heals schema via db push when table unreachable; creates exactly ONE OWNER `founder@astas.local` with random password written to gitignored `.seed-credentials` when 0 accounts; never touches .env or demo data.
- `seed.ts` — demo-era full seed (7 staff across all roles, 2 clients + portal users, website project + tasks, video package £720 + video project + 6 deliverables across the state machine + versions, 5 equipment items, scheduled shoot + crew + reservation, expenses, invoices, meeting, contacts, portfolio samples, AppSettings incl. 10-item internal QC checklist). **Exists but NODEMO-1 declared demo machinery removed — running it would re-introduce demo data.**
- `seed-portfolio.ts` — 4 labelled `isDemo:true` public samples, idempotent upsert.
- `provision-accounts.ts` — syncs the 7-person roster, `--reset` rotates ALL staff passwords + deletes sessions, writes ACCOUNTS.md handover doc.
- `inspect-accounts.ts` — read-only account/table inspector (never prints hashes).
- `set-test-credentials.ts` — rotates known passwords for all accounts, deletes sessions, writes canonical `.seed-credentials` + ENABLE_TEST_ACCOUNTS env, audits TEST_CREDENTIALS_ROTATED.
- `backfill-assignments.ts` — one-time ProjectAssignment backfill from implicit relations (idempotent).
- `backup-db.ts` — VACUUM INTO snapshot + per-table row-count verification + sha256; trustworthy only on `RESULT: VERIFIED`.
- `cleanup-audit-records.ts` — removes only named 2026-10-24 audit fixtures (AuditLog intentionally kept).
- `verify-video-tracking.ts` — 67-check video state-machine acceptance audit against a running server (contract quantity, backup gate 422→PATCH→200, versioning rules, client revision loop, delivery metadata, dashboard math parity, cancel+replacement counting, shoot conflicts).
- `regression-tests.ts` — scheduling S1–S14 via executeAiTool + projects P1–P8 via HTTP (legacy-era passwords caveat).

### 18.3 Test suites (tests/)
- `api-security-suite.sh` — **51 checks** (auth, role gates, portal isolation per client, deliverable state machine 422s, cross-client review 404, finance rules, signup flow, shoot conflicts, notifications, search scope). Endorsed battery.
- `phase6-security.ts` — **124 checks** (cross-client manipulation, 16 staff endpoints × 2 clients denial matrix, role restrictions, founder unrestricted, demo/CR workflow incl. approval-doesn't-touch-billing, private demo URLs, billing truth from 5 attack angles, privilege escalation, login rate limiting last).
- `stage2-security.ts` — ~120+ assertions across 10 modules (notifications, activity sanitization, comments, contacts, meetings + portal isolation, briefs lifecycle, search, settings whitelist rendered live, signup-requests incl. one-time password never audited, Phase-6 regression).
- `legacy-route-inventory.ts`, `checkpoint-db-inspect.ts` — read-only analyzers; `python-runtime-*.sh`, `database-runtime-build.sh` — platform-sandbox tests (not app code).

### 18.4 Deployment
- Dockerfile 3-stage (oven/bun), volume `/app/db`, entrypoint = non-destructive `prisma db push` + exec server; deploy targets documented (Fly.io / Railway / Render / VPS); `.dockerignore` keeps secrets out of image; `.env.production.example` = exactly DATABASE_URL (required, must be `file:`) + ENABLE_TEST_ACCOUNTS=false + TEST_ACCOUNTS_JSON unset.
- **Honest deployment status: NOT deployed** — artifacts prepared; no CI, no domain, no email provider, no payment gateway connected; go-live checklist documented (backup → tsc → lint → suites → build → smoke test public page → enquiry → staff login → enquiries visible).
- Caddyfile: sandbox gateway `:81`, `XTransformPort` query → localhost:{port}, default → :3000.

### 18.5 Docs (what each commits to)
PRODUCTION-READINESS.md (per-area PASS/PARTIAL audit + 10 known limitations) · RECONCILIATION-REPORT.md (lineage forensics, 102 legacy routes inventory, safe-to-restore priority table, staged restoration plan) · PHASE6-REPORT.md + TEST-RESULTS (124/124 verbatim) · STAGE2-PLAN.md (M1–M9 module records + safe-key settings whitelist) · API-AUTHORIZATION.md (route-by-route role matrix + isolation invariants) · VIDEO-DIVISION-PLAN.md / REPORT.md (state machine, counting rules, finance formulas, honesty rules) · worklog.md (M0→NODEMO-1 stream history incl. LAUNCH-VERIFY 400-file surgery) · INSTALL.md (one-click local installer, setup.sh/.bat).

---

## 19. HONEST "NOT CONNECTED" REGISTER (by design, surfaced in UI)

| Capability | State |
|---|---|
| Email delivery (any transactional email) | Not configured — all notifications in-app only |
| Payment gateway / online collection | Not connected — manual recording only; Stripe adapter scaffolded but never active |
| Binary media/video file storage | Not configured — metadata + external URLs only |
| External calendar sync | Not connected — internal scheduling only |
| Push/SMS notifications | Not configured (SMS used solely for assistant phone verification codes) |
| Telephony provider | Configured via env (Twilio); trial limits apply; never simulated when absent |
| Gmail integration | Coded + encrypted token vault; dormant (schema gap) |
| Uptime/external alerting | None — internal monitoring only |
| CSP header | Deliberately unset (documented nonce strategy needed) |

## 20. TOP RECONCILIATION ACTIONS (as recorded in code/docs)

1. Restore the missing Prisma models (billing suite, websites/monitoring/incidents/maintenance/deployments/documents/activity, Gmail email stack, Ticket v2 + TicketMessage, AI/assistant/telephony models, portal Brief/Demo/ChangeRequest/Milestone/ProjectPortalAccess + `Client.portalAccessMode`) via additive `db push` — or archive the dormant trees as LAUNCH-VERIFY did.
2. Add missing lib exports: `requireModuleWrite`, `requireRoles`, `assertTicketAccess`, `assertMeetingAccess`, `assertClientAccess`, `assertWebsiteAccess`, `asRole`, `notifyFounders`, `generatePassword`, storage `ALLOWED_MIME/ALLOWED_MIME_LABEL/MAX_SIZE`; fix `db.supportTicket` → `db.ticket`; fix `_portal.ts` duplicate `notFound` export; fix `/api/public/signup-requests` founder lookup (`db.user`→`db.employee`).
3. Decide single vocabularies: OWNER/FOUNDER alias (exists), project pipeline (DISCOVERY-set vs LEAD-set), task statuses (4 vs 12), ticket generations, two UI helper generations (`lib/client.ts` vs `portal/api.ts`).
4. Mount or remove: agency SPA (`components/agency/**`), command palette, dormant schedulers, `/app/ai`, `/app/my-day`, `/app/assistant/*` nav links, missing portal pages (briefs/meetings/billing/demos), `/api/assistant/calls/test`.
5. Remove `next-auth` dependency (declared, unused — custom scrypt sessions are authoritative).
