import { DeliverableStatus } from '@prisma/client'
import { db } from '@/lib/db'
import { audit, notify } from '@/lib/auth'
import { PIPELINE_STAGE_LABELS } from '@/lib/constants'

// Role shorthands used in the transition table ("*" = any authenticated staff)
const ALL_STAFF = ['*']
const MANAGERS = ['OWNER', 'OPERATIONS_MANAGER', 'AGENCY_ADMIN', 'ACCOUNT_MANAGER', 'CLIENT_MANAGER', 'PROJECT_MANAGER', 'CLIENT_SUCCESS_MANAGER', 'CREATIVE_DIRECTOR', 'CONTENT_MANAGER', 'POST_SUPERVISOR']
const EDITORS = ['LEAD_VIDEO_EDITOR', 'VIDEO_EDITOR', 'ASSISTANT_VIDEO_EDITOR', 'MOTION_GRAPHICS_ARTIST', 'COLOUR_GRADING_ARTIST', 'SOUND_DESIGNER']
const REVIEWERS = ['OWNER', 'OPERATIONS_MANAGER', 'AGENCY_ADMIN', 'CREATIVE_DIRECTOR', 'CONTENT_MANAGER', 'QC_REVIEWER', 'POST_SUPERVISOR', 'LEAD_VIDEO_EDITOR']
const CONTENT_APPROVERS = ['OWNER', 'OPERATIONS_MANAGER', 'AGENCY_ADMIN', 'CONTENT_MANAGER', 'CREATIVE_DIRECTOR']
const SOCIAL = ['SOCIAL_MEDIA_MANAGER', 'SOCIAL_MEDIA_EXECUTIVE', 'COMMUNITY_MANAGER']

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * COMPLETE AUTOMATED WORKFLOW ENGINE
 * ─────────────────────────────────────────────────────────────────────────────
 * The default video pipeline (22 stages + CANCELLED). Transitions list the
 * allowed target statuses from each source, with the roles permitted to
 * perform them and optional requirements.
 *
 * Client transitions (approve / revision) happen via portal endpoints with
 * their own gates — never through this staff-only table.
 */
export const TRANSITIONS: Record<DeliverableStatus, Array<{
  to: DeliverableStatus
  roles: string[]
  requires?: { reason?: boolean; footageBackupVerified?: boolean; deliveryMetadata?: boolean; locked?: boolean }
}>> = {
  IDEA: [
    { to: 'WRITING', roles: ALL_STAFF },
    { to: 'CANCELLED', roles: MANAGERS, requires: { reason: true } },
  ],
  WRITING: [
    { to: 'CONTENT_REVIEW', roles: ALL_STAFF },
    { to: 'CANCELLED', roles: MANAGERS, requires: { reason: true } },
  ],
  CONTENT_REVIEW: [
    // Content manager / CD approves or rejects the script
    { to: 'CONTENT_APPROVED', roles: CONTENT_APPROVERS },
    // Rejected → back to the writer
    { to: 'WRITING', roles: CONTENT_APPROVERS },
    { to: 'CANCELLED', roles: MANAGERS, requires: { reason: true } },
  ],
  CONTENT_APPROVED: [
    { to: 'READY_PRODUCTION', roles: ALL_STAFF },
    { to: 'CANCELLED', roles: MANAGERS, requires: { reason: true } },
  ],
  READY_PRODUCTION: [
    { to: 'SHOOT_SCHEDULED', roles: [...MANAGERS, 'DOP', 'VIDEOGRAPHER', 'PHOTOGRAPHER'] },
    { to: 'CANCELLED', roles: MANAGERS, requires: { reason: true } },
  ],
  SHOOT_SCHEDULED: [
    { to: 'SHOOTING', roles: [...MANAGERS, 'DOP', 'PHOTOGRAPHER', 'VIDEOGRAPHER', 'CAMERA_OPERATOR', 'PRODUCTION_COORDINATOR'] },
    { to: 'CANCELLED', roles: MANAGERS, requires: { reason: true } },
  ],
  SHOOTING: [
    { to: 'FOOTAGE_UPLOADING', roles: [...MANAGERS, 'DOP', 'PHOTOGRAPHER', 'VIDEOGRAPHER', 'CAMERA_OPERATOR', 'ASSISTANT_CAMERA', 'PRODUCTION_COORDINATOR'] },
    { to: 'CANCELLED', roles: MANAGERS, requires: { reason: true } },
  ],
  FOOTAGE_UPLOADING: [
    { to: 'FOOTAGE_READY', roles: [...MANAGERS, 'DOP', 'VIDEOGRAPHER', 'PHOTOGRAPHER'], requires: { footageBackupVerified: true } },
    { to: 'CANCELLED', roles: MANAGERS, requires: { reason: true } },
  ],
  FOOTAGE_READY: [
    // Auto-handoff stage: editor (or lead editor queue) is notified by the
    // transition itself; the queue move is what marks EDITING_QUEUE.
    { to: 'EDITING_QUEUE', roles: ALL_STAFF },
    { to: 'CANCELLED', roles: MANAGERS, requires: { reason: true } },
  ],
  EDITING_QUEUE: [
    { to: 'EDITING', roles: [...MANAGERS, ...EDITORS] },
    { to: 'CANCELLED', roles: MANAGERS, requires: { reason: true } },
  ],
  EDITING: [
    // Editor submits for internal review
    { to: 'INTERNAL_REVIEW', roles: ALL_STAFF },
    { to: 'CANCELLED', roles: MANAGERS, requires: { reason: true } },
  ],
  INTERNAL_REVIEW: [
    // QC approve / reject happens on the version itself (qc endpoint);
    // the stage moves are the side effect.
    { to: 'EDITING_CORRECTIONS', roles: REVIEWERS },
    { to: 'QC_APPROVED', roles: REVIEWERS },
    { to: 'EDITING', roles: REVIEWERS },
    { to: 'CANCELLED', roles: MANAGERS, requires: { reason: true } },
  ],
  EDITING_CORRECTIONS: [
    { to: 'INTERNAL_REVIEW', roles: ALL_STAFF },
    { to: 'CANCELLED', roles: MANAGERS, requires: { reason: true } },
  ],
  QC_APPROVED: [
    // Automatically moves to SOCIAL_PREP; the social team is notified.
    { to: 'SOCIAL_PREP', roles: ALL_STAFF },
    { to: 'CANCELLED', roles: MANAGERS, requires: { reason: true } },
  ],
  SOCIAL_PREP: [
    // Social manager submits the complete deliverable to client review
    { to: 'CLIENT_REVIEW', roles: [...MANAGERS, ...SOCIAL] },
    { to: 'CANCELLED', roles: MANAGERS, requires: { reason: true } },
  ],
  CLIENT_REVIEW: [
    // Approve/revision requests arrive from the client portal endpoints —
    // managers may also record them on the client's behalf.
    { to: 'CLIENT_REVISION', roles: MANAGERS },
    { to: 'CLIENT_APPROVED', roles: MANAGERS },
    { to: 'CANCELLED', roles: MANAGERS, requires: { reason: true } },
  ],
  CLIENT_REVISION: [
    // The assigned editor resumes the edit (route-level crew gate applies)
    { to: 'EDITING', roles: [...MANAGERS, ...EDITORS] },
    // Copy-only revisions return to the social team (route-level crew gate applies)
    { to: 'SOCIAL_PREP', roles: [...MANAGERS, ...SOCIAL] },
    { to: 'CANCELLED', roles: MANAGERS, requires: { reason: true } },
  ],
  CLIENT_APPROVED: [
    { to: 'SCHEDULED', roles: [...MANAGERS, ...SOCIAL] },
    { to: 'DELIVERED', roles: MANAGERS, requires: { deliveryMetadata: true } },
    { to: 'CANCELLED', roles: ['OWNER'], requires: { reason: true } },
  ],
  SCHEDULED: [
    { to: 'PUBLISHED', roles: [...MANAGERS, ...SOCIAL] },
    { to: 'DELIVERED', roles: MANAGERS, requires: { deliveryMetadata: true } },
    { to: 'CANCELLED', roles: ['OWNER'], requires: { reason: true } },
  ],
  PUBLISHED: [
    { to: 'DELIVERED', roles: MANAGERS, requires: { deliveryMetadata: true } },
    { to: 'ARCHIVED', roles: MANAGERS },
  ],
  DELIVERED: [
    { to: 'ARCHIVED', roles: MANAGERS },
  ],
  ARCHIVED: [],
  CANCELLED: [],
}

/** Editors/videographers/etc. must be assigned to the deliverable to act on it (delivery roles). */
export const DELIVERY_ROLES = ['OWNER', 'OPERATIONS_MANAGER', 'AGENCY_ADMIN', 'ACCOUNT_MANAGER', 'CLIENT_MANAGER', 'PROJECT_MANAGER', 'CLIENT_SUCCESS_MANAGER', 'PRODUCTION_COORDINATOR', 'CREATIVE_DIRECTOR', 'CONTENT_MANAGER', 'POST_SUPERVISOR', 'LEAD_VIDEO_EDITOR', 'DOP', 'VIDEOGRAPHER', 'PHOTOGRAPHER', 'CAMERA_OPERATOR', 'LEAD_SCRIPTWRITER', 'SCRIPTWRITER', 'COPYWRITER', 'VIDEO_EDITOR', 'ASSISTANT_VIDEO_EDITOR', 'MOTION_GRAPHICS_ARTIST', 'COLOUR_GRADING_ARTIST', 'SOUND_DESIGNER', 'QC_REVIEWER', 'SOCIAL_MEDIA_MANAGER', 'SOCIAL_MEDIA_EXECUTIVE', 'COMMUNITY_MANAGER', 'WEB_DEVELOPER']

export function canTransition(from: DeliverableStatus, to: DeliverableStatus, roles: string[]): boolean {
  const allowed = TRANSITIONS[from] ?? []
  return allowed.some(t => t.to === to && (t.roles.includes('*') || t.roles.some(r => roles.includes(r))))
}

export function allowedTransitions(from: DeliverableStatus, roles: string[]): DeliverableStatus[] {
  return (TRANSITIONS[from] ?? []).filter(t => t.roles.includes('*') || t.roles.some(r => roles.includes(r))).map(t => t.to)
}

// ─────────────────────────────────────────────────────────────
// AUTOMATIC HANDOFFS — who is notified when a video enters a stage
// ─────────────────────────────────────────────────────────────

interface TransitionContext {
  deliverableId: string
  link: string
}

/** Notify an employee unless they are the actor (self-actions are silent). */
async function notifyEmployee(employeeId: string | null | undefined, actorId: string, type: string, title: string, body?: string, ctx?: TransitionContext) {
  if (!employeeId || employeeId === actorId) return
  await notify('EMPLOYEE', employeeId, type, title, body, ctx?.link)
}

/** Notify every active employee holding any of the given roles (fallback queues). */
async function notifyRoleGroup(roles: string[], actorId: string, type: string, title: string, body?: string, ctx?: TransitionContext) {
  const employees = await db.employee.findMany({
    where: { isActive: true, OR: [{ role: { in: roles as never[] } }, { extraRoles: { some: { role: { in: roles as never[] } } } }] },
    select: { id: true },
  })
  await Promise.all(employees.map(e => notifyEmployee(e.id, actorId, type, title, body, ctx)))
}

/**
 * Side effects of entering each stage: automatic notifications routed to the
 * correct assigned employee — or, when nobody is assigned, to the relevant
 * manager/lead queue so a task never silently disappears.
 */
export async function dispatchStageNotifications(params: {
  deliverable: {
    id: string
    title: string
    number: number
    status: DeliverableStatus
    editorId: string | null
    writerId: string | null
    dopId: string | null
    photographerId: string | null
    videographerId: string | null
    qcReviewerId: string | null
    socialManagerId: string | null
    projectId: string
    videoProjectId: string
  }
  clientName: string
  actorId: string
  actorName: string
  reason?: string | null
}) {
  const { deliverable: d, actorId, reason } = params
  const ctx: TransitionContext = { deliverableId: d.id, link: `/app/video/deliverables/${d.id}` }
  const label = `Video ${String(d.number).padStart(2, '0')} — ${d.title}`

  switch (d.status) {
    case 'WRITING':
      // Writer received a writing task
      if (d.writerId) await notifyEmployee(d.writerId, actorId, 'WRITING_ASSIGNED', `Script writing assigned: ${label}`, 'The brief is ready — write the script and submit for content review.', ctx)
      break
    case 'CONTENT_REVIEW':
      // Writer submitted → content manager reviews
      await notifyEmployee(await projectField(d.videoProjectId, 'contentManagerId'), actorId, 'CONTENT_REVIEW', `Script submitted for review: ${label}`, reason ?? undefined, ctx)
      await notifyRoleGroup(['CONTENT_MANAGER', 'CREATIVE_DIRECTOR'], actorId, 'CONTENT_REVIEW', `Script submitted for review: ${label}`, undefined, ctx)
      break
    case 'CONTENT_APPROVED':
      await notifyEmployee(d.writerId, actorId, 'CONTENT_APPROVED', `Content approved: ${label}`, undefined, ctx)
      break
    case 'READY_PRODUCTION':
      // Approved content → camera department (videographer) notified
      if (d.dopId || d.videographerId) {
        await notifyEmployee(d.dopId ?? d.videographerId, actorId, 'READY_PRODUCTION', `Ready for shoot: ${label}`, 'The script is done and automatically handed off to the camera department.', ctx)
      } else {
        await notifyRoleGroup(['VIDEOGRAPHER', 'DOP', 'PRODUCTION_COORDINATOR'], actorId, 'READY_PRODUCTION', `Ready for shoot: ${label}`, 'The script is done — ready for the camera department.', ctx)
      }
      await notifyRoleGroup(['OWNER'], actorId, 'READY_PRODUCTION', `Handed to camera department: ${label}`, undefined, ctx)
      break
    case 'SHOOT_SCHEDULED':
      await notifyEmployee(d.dopId, actorId, 'SHOOT_SCHEDULED', `Shoot scheduled: ${label}`, reason ?? undefined, ctx)
      await notifyEmployee(d.photographerId, actorId, 'SHOOT_SCHEDULED', `Shoot scheduled: ${label}`, reason ?? undefined, ctx)
      await notifyEmployee(d.videographerId, actorId, 'SHOOT_SCHEDULED', `Shoot scheduled: ${label}`, reason ?? undefined, ctx)
      break
    case 'FOOTAGE_UPLOADING':
      await notifyEmployee(d.dopId, actorId, 'FOOTAGE_UPLOADING', `Footage upload started: ${label}`, undefined, ctx)
      break
    case 'FOOTAGE_READY':
      // The critical handoff: footage ready → editing queue + editor notified.
      if (d.editorId) {
        await notifyEmployee(d.editorId, actorId, 'FOOTAGE_READY', `New footage received: ${label}`, 'The footage, script and shoot notes are in your editing workspace.', ctx)
      } else {
        await notifyRoleGroup(['VIDEO_EDITOR', 'LEAD_VIDEO_EDITOR', 'POST_SUPERVISOR'], actorId, 'FOOTAGE_UNASSIGNED', `Footage ready: ${label}`, 'Footage is ready for editing.', ctx)
        await notifyEmployee(await projectManagerId(d.projectId), actorId, 'FOOTAGE_UNASSIGNED', `Footage ready, no editor assigned: ${label}`, undefined, ctx)
      }
      break
    case 'EDITING_QUEUE':
      if (d.editorId) await notifyEmployee(d.editorId, actorId, 'EDITING_QUEUE', `Added to your editing queue: ${label}`, 'Shoot footage is ready — start editing.', ctx)
      else await notifyRoleGroup(['VIDEO_EDITOR', 'LEAD_VIDEO_EDITOR', 'POST_SUPERVISOR'], actorId, 'EDITING_QUEUE', `Video in editing queue: ${label}`, 'Shoot footage is ready for editing.', ctx)
      await notifyRoleGroup(['OWNER'], actorId, 'EDITING_QUEUE', `Handed to editor: ${label}`, undefined, ctx)
      break
    case 'EDITING':
      await notifyEmployee(d.editorId, actorId, 'EDITING_ASSIGNED', `Editing in progress: ${label}`, undefined, ctx)
      break
    case 'INTERNAL_REVIEW':
      // Editor submitted an edit → QC reviewer (or QC group + leads)
      if (d.qcReviewerId) await notifyEmployee(d.qcReviewerId, actorId, 'INTERNAL_REVIEW', `Internal review requested: ${label}`, 'A new edit version is ready for QC.', ctx)
      else await notifyRoleGroup(['QC_REVIEWER', 'LEAD_VIDEO_EDITOR', 'CREATIVE_DIRECTOR'], actorId, 'INTERNAL_REVIEW', `Internal review requested: ${label}`, 'No dedicated QC reviewer assigned — this is in the QC queue.', ctx)
      break
    case 'EDITING_CORRECTIONS':
      await notifyEmployee(d.editorId, actorId, 'EDITING_CORRECTIONS', `Corrections requested: ${label}`, reason ?? 'Review the feedback and upload a new version.', ctx)
      break
    case 'QC_APPROVED':
      await notifyEmployee(d.editorId, actorId, 'QC_APPROVED', `QC approved: ${label}`, undefined, ctx)
      // QC approval hands the video to the social media team
      if (d.socialManagerId) await notifyEmployee(d.socialManagerId, actorId, 'SOCIAL_PREP', `New video for social copy: ${label}`, 'Prepare captions, hashtags and posting details.', ctx)
      await notifyRoleGroup(['SOCIAL_MEDIA_MANAGER'], actorId, 'SOCIAL_PREP', `New video for social copy: ${label}`, undefined, ctx)
      break
    case 'SOCIAL_PREP':
      // Edit complete → social media manager receives the video automatically
      if (d.socialManagerId) await notifyEmployee(d.socialManagerId, actorId, 'SOCIAL_PREP', `New video for social media: ${label}`, 'Edit is done — prepare captions, hashtags and posting schedule.', ctx)
      else await notifyRoleGroup(['SOCIAL_MEDIA_MANAGER'], actorId, 'SOCIAL_PREP', `New video for social media: ${label}`, 'Edit is done — ready for social media.', ctx)
      await notifyRoleGroup(['OWNER'], actorId, 'SOCIAL_PREP', `Handed to social media: ${label}`, undefined, ctx)
      break
    case 'CLIENT_REVIEW':
      // Social copy ready — the PM coordinates the external review with the
      // client and records the outcome on their behalf (no client portal).
      await notifyEmployee(await projectManagerId(d.projectId), actorId, 'CLIENT_REVIEW', `Sent to client review: ${label}`, 'Coordinate the review with the client and record their approval or revision request.', ctx)
      break
    case 'CLIENT_REVISION':
      await notifyEmployee(d.editorId, actorId, 'CLIENT_REVISION', `Client requested a revision: ${label}`, reason ?? undefined, ctx)
      await notifyEmployee(d.socialManagerId, actorId, 'CLIENT_REVISION', `Client requested a revision: ${label}`, reason ?? undefined, ctx)
      await notifyEmployee(await projectManagerId(d.projectId), actorId, 'CLIENT_REVISION', `Client requested a revision: ${label}`, reason ?? undefined, ctx)
      break
    case 'CLIENT_APPROVED':
      await notifyEmployee(await projectManagerId(d.projectId), actorId, 'CLIENT_APPROVED', `Client approved: ${label}`, 'The approved version is locked.', ctx)
      await notifyEmployee(d.socialManagerId, actorId, 'CLIENT_APPROVED', `Client approved: ${label}`, 'Ready for scheduling.', ctx)
      await notifyEmployee(d.editorId, actorId, 'CLIENT_APPROVED', `Client approved: ${label}`, undefined, ctx)
      break
    case 'SCHEDULED':
      await notifyEmployee(await projectManagerId(d.projectId), actorId, 'SCHEDULED', `Scheduled for publishing: ${label}`, reason ?? undefined, ctx)
      break
    case 'PUBLISHED':
      await notifyEmployee(await projectManagerId(d.projectId), actorId, 'PUBLISHED', `Published: ${label}`, reason ?? undefined, ctx)
      break
    case 'DELIVERED':
      await notifyEmployee(await projectManagerId(d.projectId), actorId, 'DELIVERED', `Delivered: ${label}`, 'Share the delivery with the client and record the confirmation.', ctx)
      break
    case 'CANCELLED':
      await notifyEmployee(d.editorId, actorId, 'CANCELLED', `Cancelled: ${label}`, reason ?? undefined, ctx)
      await notifyEmployee(d.writerId, actorId, 'CANCELLED', `Cancelled: ${label}`, reason ?? undefined, ctx)
      break
    default:
      break
  }
}

// ── lookup helpers ────────────────────────────────────────────

async function projectField(videoProjectId: string, field: 'contentManagerId' | 'leadEditorId' | 'socialManagerId' | 'leadDopId'): Promise<string | null> {
  const vp = await db.videoProject.findUnique({ where: { id: videoProjectId }, select: { [field]: true } })
  return (vp as Record<string, string | null> | null)?.[field as string] ?? null
}

async function projectManagerId(projectId: string): Promise<string | null> {
  const p = await db.project.findUnique({ where: { id: projectId }, select: { managerId: true } })
  return p?.managerId ?? null
}

// ── the transition executor ───────────────────────────────────

/**
 * Run a workflow transition server-side: validate it against the state
 * machine, write the status, record timeline history + audit log, then
 * dispatch the stage's automatic notifications. Returns the updated
 * deliverable or an error string (caller maps it to a 4xx response).
 */
export async function runTransition(params: {
  deliverableId: string
  to: DeliverableStatus
  user: { userId: string; name: string; roles: string[] }
  reason?: string | null
  actorType?: string // 'EMPLOYEE' | 'CLIENT_USER' | 'SYSTEM'
  extraUpdates?: Record<string, unknown>
  autoRelay?: boolean
}): Promise<{ ok: true; deliverable: Awaited<ReturnType<typeof db.videoDeliverable.findUnique>> } | { ok: false; error: string; status: number }> {
  const { deliverableId, to, user, reason } = params
  const d = await db.videoDeliverable.findUnique({
    where: { id: deliverableId },
    include: { project: { select: { id: true, managerId: true, client: { select: { name: true } } } } },
  })
  if (!d) return { ok: false, error: 'Deliverable not found', status: 404 }

  // Client-side approvals must use the portal endpoints; staff may record
  // them via transition, but only managers (guard below).

  const from = d.status
  if (!canTransition(from, to, user.roles)) {
    const allowed = allowedTransitions(from, user.roles)
    return {
      ok: false,
      error: `Invalid transition: ${PIPELINE_STAGE_LABELS[from] ?? from} → ${PIPELINE_STAGE_LABELS[to] ?? to} is not permitted for your role. Allowed: ${allowed.join(', ') || 'none'}`,
      status: 422,
    }
  }

  const rule = (TRANSITIONS[from] ?? []).find(t => t.to === to)!
  if (rule.requires?.reason && !reason?.trim()) {
    return { ok: false, error: 'A reason is required for this transition', status: 400 }
  }
  if (rule.requires?.footageBackupVerified && !d.footageBackupVerified) {
    return { ok: false, error: 'Footage backup must be verified before footage can be marked ready', status: 422 }
  }
  if (rule.requires?.deliveryMetadata && !reason?.trim()) {
    return { ok: false, error: 'A delivery reference is required when marking as delivered', status: 400 }
  }
  // Locked approved versions: only managers with a recorded reason may reopen
  if (d.lockedAt && from === 'CLIENT_APPROVED' && to !== 'SCHEDULED' && to !== 'DELIVERED') {
    const reopeningRoles = ['OWNER', 'OPERATIONS_MANAGER', 'AGENCY_ADMIN']
    if (!user.roles.some(r => reopeningRoles.includes(r))) {
      return { ok: false, error: 'This approved version is locked. Only leadership can reopen it, with a recorded reason.', status: 422 }
    }
    if (!reason?.trim()) return { ok: false, error: 'A reopen reason is required to unlock an approved video', status: 400 }
  }

  const now = new Date()
  const updateData: Record<string, unknown> = { status: to, ...(params.extraUpdates ?? {}) }
  if (to === 'SHOOTING') { updateData.actualShootDate = now; updateData.shootCompletedAt = null }
  if (to === 'FOOTAGE_READY') updateData.footageReceivedAt = now
  if (to === 'DELIVERED') {
    updateData.deliveredAt = now
    updateData.deliveredById = user.userId
    updateData.deliveryReference = reason?.trim() ?? null
  }
  if (to === 'CANCELLED') updateData.cancelReason = reason?.trim() ?? null
  if (to === 'CLIENT_REVISION') updateData.revisionCount = { increment: 1 }
  if (d.lockedAt && from === 'CLIENT_APPROVED' && to !== 'SCHEDULED' && to !== 'DELIVERED') {
    updateData.reopenedAt = now
    updateData.reopenReason = reason?.trim() ?? null
  }

  const updated = await db.videoDeliverable.update({ where: { id: deliverableId }, data: updateData })

  // Timeline + audit
  await db.deliverableStatusHistory.create({
    data: {
      deliverableId, fromStatus: from, toStatus: to,
      changedById: user.userId, changedByName: user.name,
      reason: reason?.trim() ?? null,
    },
  })
  await audit(
    { userType: params.actorType ?? 'EMPLOYEE', userId: user.userId, name: user.name },
    'DELIVERABLE_TRANSITION',
    'VideoDeliverable',
    deliverableId,
    `${d.reference}: ${from} → ${to}${reason ? ` (${reason.slice(0, 80)})` : ''}`,
  )

  // Automatic handoffs
  await dispatchStageNotifications({
    deliverable: {
      id: updated.id, title: updated.title, number: updated.number, status: to,
      editorId: updated.editorId, writerId: updated.writerId, dopId: updated.dopId,
      photographerId: updated.photographerId, videographerId: updated.videographerId,
      qcReviewerId: updated.qcReviewerId, socialManagerId: updated.socialManagerId,
      projectId: updated.projectId, videoProjectId: updated.videoProjectId,
    },
    clientName: d.project.client.name,
    actorId: user.userId,
    actorName: user.name,
    reason,
  })

  // ── AUTOMATED STREAMLINED RELAY (Content → Camera → Editor → Social Media) ──
  // Enabled by default for smooth handoffs in the 5-role workflow:
  //   1. Content Writer submits (CONTENT_REVIEW) → Camera Department (READY_PRODUCTION)
  //   2. Videographer finishes shoot (FOOTAGE_READY) → Video Editor (EDITING_QUEUE)
  //   3. Editor submits cut (INTERNAL_REVIEW) → Social Media Manager (SOCIAL_PREP)
  if (params.autoRelay !== false && params.actorType !== 'SYSTEM') {
    const relayUser = { userId: user.userId, name: 'Auto-Handoff', roles: ['OWNER'] }
    if (to === 'CONTENT_REVIEW') {
      const r1 = await runTransition({
        deliverableId, to: 'CONTENT_APPROVED', user: relayUser, actorType: 'SYSTEM', autoRelay: false,
        reason: 'Auto-handoff: script completed by content writer',
      })
      if (r1.ok) {
        const r2 = await runTransition({
          deliverableId, to: 'READY_PRODUCTION', user: relayUser, actorType: 'SYSTEM', autoRelay: false,
          reason: 'Auto-handoff to camera department',
        })
        if (r2.ok) return { ok: true, deliverable: r2.deliverable }
      }
    } else if (to === 'FOOTAGE_READY') {
      const r1 = await runTransition({
        deliverableId, to: 'EDITING_QUEUE', user: relayUser, actorType: 'SYSTEM', autoRelay: false,
        reason: 'Auto-handoff to video editor after shoot',
      })
      if (r1.ok) return { ok: true, deliverable: r1.deliverable }
    } else if (to === 'INTERNAL_REVIEW') {
      // Mark latest pending version ready for downstream social/client review
      await db.videoVersion.updateMany({
        where: { deliverableId, reviewStatus: 'PENDING_INTERNAL' },
        data: { reviewStatus: 'PENDING_CLIENT' },
      })
      const r1 = await runTransition({
        deliverableId, to: 'QC_APPROVED', user: relayUser, actorType: 'SYSTEM', autoRelay: false,
        reason: 'Auto-handoff: edit completed by video editor',
      })
      if (r1.ok) {
        const r2 = await runTransition({
          deliverableId, to: 'SOCIAL_PREP', user: relayUser, actorType: 'SYSTEM', autoRelay: false,
          reason: 'Auto-handoff to social media manager',
        })
        if (r2.ok) return { ok: true, deliverable: r2.deliverable }
      }
    }
  }

  return { ok: true, deliverable: updated }
}
