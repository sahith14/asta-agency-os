/**
 * RBAC capability matrix — the single source of truth for what each staff role may do.
 *
 * This module is CLIENT-SAFE: it must never import server-only code (auth, db,
 * next/server) so that client components can gate UI by role without pulling
 * the server bundle into the browser.
 *
 * All enforcement happens server-side in API handlers via `can()`.
 *
 * ACCESS MODEL (internal-only application — no client portal, no public
 * registration): every employee receives access strictly according to the
 * roles assigned by the Founder / Super Admin. Role assignment is
 * centralised: only OWNER and AGENCY_ADMIN (the authorised Super Admin)
 * hold `team.manage` — no manager can grant roles or extra access.
 *
 * MONEY: revenue/profit aggregates and the audit trail are leadership-only
 * (`finance.read` is held by the finance team for invoice/payment/expense
 * operations; profit & revenue summaries and the audit log are restricted to
 * OWNER / AGENCY_ADMIN).
 *
 * MULTI-ROLE: an employee holds a primary role plus any number of extra roles
 * (EmployeeRole join table). `can()` accepts either a single-role shape
 * (legacy) or the multi-role shape and grants a capability when ANY held role
 * has it. Role groups below are shared by nav filtering and dashboards.
 */
import { ROLES } from './constants'

export type Capability =
  // clients & projects
  | 'clients.manage'
  | 'clients.read'
  | 'clients.billing'          // manage client billing details (finance team)
  | 'team.manage'              // create/invite staff, assign & change roles, deactivate, reset passwords
  | 'projects.manage'          // create/update/archive projects + monthly plans
  | 'projects.read'
  | 'packages.manage'
  | 'packages.read'
  | 'deliverables.manage'      // create/assign/cancel videos, set deadlines
  | 'deliverables.read'
  | 'deliverables.markShot'
  | 'deliverables.markFootage'
  | 'deliverables.edit'        // work editing state, register versions
  | 'deliverables.internalReview'
  | 'deliverables.deliver'
  // content
  | 'briefs.edit'              // write briefs/scripts (writers + content team)
  | 'briefs.approve'            // approve/reject content stage (content manager/CD)
  // post-production
  | 'qc.review'                 // approve/reject internal reviews (QC + leads + CD)
  | 'versions.upload'           // upload edit versions (editors)
  // social
  | 'social.manage'             // captions/scheduling per video
  // production
  | 'shoots.manage'
  | 'shoots.markComplete'
  | 'equipment.manage'
  | 'media.upload'              // upload footage/photos/assets
  | 'tasks.manage'
  | 'tasks.work'
  | 'meetings.manage'
  | 'contacts.manage'
  | 'portfolio.manage'
  | 'finance.manage'            // invoices/payments/expenses CRUD
  | 'finance.read'              // view invoice/payment/expense records
  | 'payments.record'
  | 'reports.read'
  | 'audit.read'
  | 'settings.manage'
  | 'search.global'

// ── Role group shorthands ────────────────────────────────────────
const LEADERSHIP = [ROLES.OWNER, ROLES.OPERATIONS_MANAGER, ROLES.AGENCY_ADMIN]
const MANAGEMENT = [ROLES.ACCOUNT_MANAGER, ROLES.CLIENT_MANAGER, ROLES.PROJECT_MANAGER, ROLES.CLIENT_SUCCESS_MANAGER, ROLES.PRODUCTION_COORDINATOR]
const CONTENT_TEAM = [ROLES.CREATIVE_DIRECTOR, ROLES.CONTENT_MANAGER, ROLES.CONTENT_STRATEGIST, ROLES.LEAD_SCRIPTWRITER, ROLES.SCRIPTWRITER, ROLES.COPYWRITER]
const PRODUCTION_TEAM = [ROLES.DOP, ROLES.PHOTOGRAPHER, ROLES.VIDEOGRAPHER, ROLES.CAMERA_OPERATOR, ROLES.ASSISTANT_CAMERA, ROLES.LIGHTING_TECHNICIAN, ROLES.PRODUCTION_ASSISTANT, ROLES.PRODUCTION_COORDINATOR]
const POST_TEAM = [ROLES.POST_SUPERVISOR, ROLES.LEAD_VIDEO_EDITOR, ROLES.VIDEO_EDITOR, ROLES.ASSISTANT_VIDEO_EDITOR, ROLES.MOTION_GRAPHICS_ARTIST, ROLES.COLOUR_GRADING_ARTIST, ROLES.SOUND_DESIGNER]
const QC_TEAM = [ROLES.QC_REVIEWER]
const SOCIAL_TEAM = [ROLES.SOCIAL_MEDIA_MANAGER, ROLES.SOCIAL_MEDIA_EXECUTIVE, ROLES.COMMUNITY_MANAGER]
const FINANCE_TEAM = [ROLES.FINANCE_MANAGER, ROLES.SUPPORT_FINANCE, ROLES.ACCOUNTANT]

const R = ROLES

// ── Capability sets ──────────────────────────────────────────────
//
// LEADERSHIP-ONLY CAPS — employee accounts, role assignment, system settings,
// the audit trail and revenue summaries. `team.manage` is the security
// boundary: only the Founder and the authorised Super Admin (AGENCY_ADMIN)
// may create, invite, deactivate, assign or change employee roles. No manager
// holds it, so role administration is impossible for anyone else.
const FOUNDER_ONLY_CAPS: Capability[] = ['audit.read', 'settings.manage']

const EVERYTHING: Capability[] = [
  'clients.manage', 'clients.read', 'team.manage', 'projects.manage', 'projects.read',
  'packages.manage', 'packages.read', 'deliverables.manage', 'deliverables.read',
  'deliverables.markShot', 'deliverables.markFootage', 'deliverables.edit',
  'deliverables.internalReview', 'deliverables.deliver', 'briefs.edit', 'briefs.approve',
  'qc.review', 'versions.upload', 'social.manage',
  'shoots.manage', 'shoots.markComplete', 'equipment.manage', 'media.upload',
  'tasks.manage', 'tasks.work', 'meetings.manage', 'contacts.manage',
  'portfolio.manage',
  'finance.manage', 'finance.read', 'payments.record', 'reports.read', 'audit.read',
  'settings.manage', 'search.global', 'clients.billing',
]

const CAPABILITIES: Record<string, Capability[]> = {
  // Founder — everything
  [R.OWNER]: EVERYTHING,

  // Authorised Super Admin — the founder's administrative powers (employee
  // accounts, role assignment, financial reports, audit, configuration).
  [R.AGENCY_ADMIN]: EVERYTHING,

  // Operations Manager — operational visibility and coordination only:
  // projects, progress, deadlines and workloads. No account creation, no role
  // assignment, no system settings, no finance.
  [R.OPERATIONS_MANAGER]: [
    'clients.read', 'projects.read', 'packages.read', 'deliverables.read',
    'tasks.manage', 'tasks.work', 'meetings.manage', 'reports.read', 'search.global',
  ],

  // Account / client / project / client-success managers — manage assigned
  // clients and projects, coordinate the pipeline, record client feedback.
  [R.ACCOUNT_MANAGER]: baseManager(),
  [R.CLIENT_MANAGER]: baseManager(),
  [R.PROJECT_MANAGER]: baseManager(),
  [R.CLIENT_SUCCESS_MANAGER]: [
    ...baseManager().filter(c => c !== 'portfolio.manage'),
  ],
  [R.PRODUCTION_COORDINATOR]: [
    'clients.read', 'projects.read', 'packages.read', 'deliverables.read',
    'deliverables.markShot', 'deliverables.markFootage', 'media.upload',
    'shoots.manage', 'shoots.markComplete', 'tasks.work', 'tasks.manage',
    'meetings.manage', 'contacts.manage', 'search.global',
  ],

  // Content & creative — plan, write, approve content
  [R.CREATIVE_DIRECTOR]: [
    'clients.read', 'projects.read', 'packages.read', 'deliverables.read', 'deliverables.manage',
    'briefs.edit', 'briefs.approve', 'qc.review', 'deliverables.internalReview',
    'tasks.work', 'tasks.manage', 'meetings.manage', 'portfolio.manage',
    'reports.read', 'search.global',
  ],
  [R.CONTENT_MANAGER]: [
    'clients.read', 'projects.read', 'packages.read', 'deliverables.read',
    'briefs.edit', 'briefs.approve', 'deliverables.manage',
    'tasks.work', 'tasks.manage', 'meetings.manage', 'contacts.manage', 'search.global',
  ],
  [R.CONTENT_STRATEGIST]: [
    'clients.read', 'projects.read', 'packages.read', 'deliverables.read',
    'briefs.edit', 'tasks.work', 'search.global',
  ],
  [R.LEAD_SCRIPTWRITER]: [
    'clients.read', 'projects.read', 'deliverables.read', 'briefs.edit',
    'tasks.work', 'search.global',
  ],
  [R.SCRIPTWRITER]: [
    'clients.read', 'projects.read', 'deliverables.read', 'briefs.edit',
    'tasks.work', 'search.global',
  ],
  [R.COPYWRITER]: [
    'clients.read', 'projects.read', 'deliverables.read', 'briefs.edit',
    'tasks.work', 'search.global',
  ],

  // Production — shoot, upload footage
  [R.DOP]: [
    'clients.read', 'projects.read', 'packages.read', 'deliverables.read', 'deliverables.manage',
    'deliverables.markShot', 'deliverables.markFootage', 'media.upload',
    'shoots.manage', 'shoots.markComplete', 'equipment.manage',
    'tasks.work', 'search.global',
  ],
  [R.PHOTOGRAPHER]: [
    'clients.read', 'projects.read', 'deliverables.read',
    'deliverables.markShot', 'deliverables.markFootage', 'media.upload',
    'shoots.markComplete', 'tasks.work', 'search.global',
  ],
  [R.VIDEOGRAPHER]: [
    'clients.read', 'projects.read', 'deliverables.read',
    'deliverables.markShot', 'deliverables.markFootage', 'media.upload',
    'shoots.markComplete', 'tasks.work', 'search.global',
  ],
  [R.CAMERA_OPERATOR]: [
    'clients.read', 'projects.read', 'deliverables.read',
    'deliverables.markShot', 'deliverables.markFootage', 'media.upload',
    'tasks.work', 'search.global',
  ],
  [R.ASSISTANT_CAMERA]: [
    'clients.read', 'projects.read', 'deliverables.read', 'media.upload', 'tasks.work', 'search.global',
  ],
  [R.LIGHTING_TECHNICIAN]: [
    'clients.read', 'projects.read', 'deliverables.read', 'media.upload', 'tasks.work', 'search.global',
  ],
  [R.PRODUCTION_ASSISTANT]: [
    'clients.read', 'projects.read', 'deliverables.read', 'media.upload', 'tasks.work', 'search.global',
  ],

  // Post-production — versions, editing
  [R.POST_SUPERVISOR]: [
    'clients.read', 'projects.read', 'packages.read', 'deliverables.read', 'deliverables.manage',
    'deliverables.edit', 'deliverables.markFootage', 'versions.upload', 'qc.review',
    'briefs.edit', 'tasks.work', 'tasks.manage', 'search.global',
  ],
  [R.LEAD_VIDEO_EDITOR]: [
    'clients.read', 'projects.read', 'packages.read', 'deliverables.read', 'deliverables.manage',
    'deliverables.edit', 'versions.upload', 'qc.review', 'media.upload',
    'briefs.edit', 'tasks.work', 'tasks.manage', 'search.global',
  ],
  [R.VIDEO_EDITOR]: [
    'clients.read', 'projects.read', 'deliverables.read', 'deliverables.edit',
    'versions.upload', 'media.upload', 'briefs.edit', 'tasks.work', 'search.global',
  ],
  [R.ASSISTANT_VIDEO_EDITOR]: [
    'clients.read', 'projects.read', 'deliverables.read', 'deliverables.edit',
    'versions.upload', 'media.upload', 'tasks.work', 'search.global',
  ],
  [R.MOTION_GRAPHICS_ARTIST]: [
    'clients.read', 'projects.read', 'deliverables.read', 'deliverables.edit',
    'versions.upload', 'media.upload', 'tasks.work', 'search.global',
  ],
  [R.COLOUR_GRADING_ARTIST]: [
    'clients.read', 'projects.read', 'deliverables.read', 'deliverables.edit',
    'versions.upload', 'tasks.work', 'search.global',
  ],
  [R.SOUND_DESIGNER]: [
    'clients.read', 'projects.read', 'deliverables.read', 'deliverables.edit',
    'versions.upload', 'media.upload', 'tasks.work', 'search.global',
  ],

  // Quality control
  [R.QC_REVIEWER]: [
    'clients.read', 'projects.read', 'deliverables.read',
    'qc.review', 'deliverables.internalReview', 'tasks.work', 'search.global',
  ],

  // Marketing & social
  [R.SOCIAL_MEDIA_MANAGER]: [
    'clients.read', 'projects.read', 'deliverables.read',
    'social.manage', 'tasks.work', 'tasks.manage', 'meetings.manage', 'search.global',
  ],
  [R.SOCIAL_MEDIA_EXECUTIVE]: [
    'clients.read', 'projects.read', 'deliverables.read',
    'social.manage', 'tasks.work', 'search.global',
  ],
  [R.COMMUNITY_MANAGER]: [
    'clients.read', 'projects.read', 'deliverables.read',
    'social.manage', 'tasks.work', 'search.global',
  ],

  // Finance — manage invoices, payments, expenses and client billing.
  // Revenue/profit summaries and the audit trail remain leadership-only.
  [R.FINANCE_MANAGER]: [
    'clients.read', 'clients.billing', 'projects.read', 'packages.read', 'deliverables.read',
    'finance.manage', 'finance.read', 'payments.record',
    'tasks.manage', 'tasks.work', 'contacts.manage', 'reports.read', 'search.global',
  ],
  [R.SUPPORT_FINANCE]: [
    'clients.read', 'clients.billing', 'projects.read', 'packages.read', 'deliverables.read',
    'finance.manage', 'finance.read', 'payments.record',
    'tasks.manage', 'tasks.work', 'contacts.manage', 'search.global',
  ],
  [R.ACCOUNTANT]: [
    'clients.read', 'clients.billing', 'projects.read', 'packages.read', 'deliverables.read',
    'finance.manage', 'finance.read', 'payments.record',
    'tasks.work', 'reports.read', 'search.global',
  ],

  // Web division
  [R.WEB_DEVELOPER]: [
    'projects.read', 'packages.read', 'deliverables.read', 'tasks.work', 'meetings.manage',
    'search.global', 'deliverables.markShot', 'deliverables.markFootage', 'deliverables.edit',
  ],
}

function baseManager(): Capability[] {
  return [
    'clients.manage', 'clients.read', 'projects.manage', 'projects.read',
    'packages.manage', 'packages.read', 'deliverables.manage', 'deliverables.read',
    'deliverables.deliver', 'briefs.edit',
    'shoots.manage', 'shoots.markComplete', 'equipment.manage',
    'tasks.manage', 'tasks.work', 'meetings.manage', 'contacts.manage',
    'portfolio.manage',
    'reports.read', 'search.global',
  ]
}

/** Minimal shape `can()` needs — structurally compatible with the server AuthUser. */
export interface AuthUserLike {
  userType: string
  role: string
  /** All roles held (primary + extra). Optional for legacy single-role callers. */
  roles?: string[]
}

function rolesOf(user: AuthUserLike): string[] {
  if (user.roles && user.roles.length > 0) return user.roles
  return [user.role]
}

export function can(user: AuthUserLike, capability: Capability): boolean {
  if (user.userType !== 'EMPLOYEE') return false
  return rolesOf(user).some(r => CAPABILITIES[r]?.includes(capability) ?? false)
}

/** Capability check for a raw staff role string (client-side UI gating). */
export function roleCan(role: string, capability: Capability): boolean {
  return CAPABILITIES[role]?.includes(capability) ?? false
}

/** True when ANY of the held roles grants the capability. */
export function anyRoleCan(roles: string[], capability: Capability): boolean {
  return roles.some(r => CAPABILITIES[r]?.includes(capability) ?? false)
}

/** True when the user holds any of the listed roles (multi-role aware). */
export function hasAnyRole(user: AuthUserLike, roles: readonly string[]): boolean {
  return rolesOf(user).some(r => roles.includes(r))
}

/** Founder / authorised Super Admin — the only roles that administer accounts. */
export function isSuperAdmin(user: AuthUserLike): boolean {
  return rolesOf(user).some(r => r === ROLES.OWNER || r === ROLES.AGENCY_ADMIN)
}

/**
 * Staff visibility scope for reads:
 * - Leadership / management / content-lead / finance: all records
 * - Delivery roles (production/post/social): only records where they are
 *   assigned (manager, crew, editor, writer, task assignee)
 */
export function isGlobalReader(role: string): boolean {
  const readers: string[] = [...LEADERSHIP, ...MANAGEMENT, R.CREATIVE_DIRECTOR, R.CONTENT_MANAGER, R.POST_SUPERVISOR, R.LEAD_VIDEO_EDITOR, ...FINANCE_TEAM]
  return readers.includes(role)
}

/** True when ANY held role is a global reader (multi-role aware). */
export function anyGlobalReader(roles: string[]): boolean {
  return roles.some(isGlobalReader)
}

/** Exported role groups for nav/dashboards/UI. */
export const ROLE_GROUPS = {
  LEADERSHIP, MANAGEMENT, CONTENT_TEAM, PRODUCTION_TEAM, POST_TEAM, QC_TEAM, SOCIAL_TEAM, FINANCE_TEAM,
}

export { CAPABILITIES }
