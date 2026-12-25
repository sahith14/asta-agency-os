import { NextRequest } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireStaff, audit, notify, json, jsonError } from '@/lib/auth'
import { can, parseBody } from '@/lib/rbac'
import { briefSchema } from '@/lib/brief-schema'

/**
 * /api/video/deliverables/[id]/brief — the versioned creative brief of one video.
 *
 *  · GET  → { brief: <latest parsed brief or null>, briefs: [history, newest first] }
 *  · POST → body = briefSchema fields (+ optional `approve: true`):
 *      - with content fields → saves a NEW CreativeBriefVersion v(n+1) (history is
 *        never overwritten); `approve` marks it INTERNAL_APPROVED immediately.
 *      - `{ approve: true }` alone → approves the latest existing version.
 *
 * Permissions: manager roles or any crew member of the video may read;
 * writing requires briefs.edit capability or crew assignment; approving
 * requires briefs.approve (content manager / creative director / leadership).
 * Briefs are frozen while the deliverable is locked (client-approved version).
 */

const MANAGER_ROLES = ['OWNER', 'OPERATIONS_MANAGER', 'AGENCY_ADMIN', 'ACCOUNT_MANAGER', 'CLIENT_MANAGER', 'PROJECT_MANAGER', 'CLIENT_SUCCESS_MANAGER', 'CREATIVE_DIRECTOR', 'CONTENT_MANAGER', 'POST_SUPERVISOR']
const CREW_FIELDS = ['editorId', 'writerId', 'dopId', 'photographerId', 'videographerId', 'qcReviewerId', 'socialManagerId'] as const

async function loadDeliverable(id: string) {
  return db.videoDeliverable.findUnique({
    where: { id },
    select: {
      id: true, reference: true, title: true, number: true, lockedAt: true,
      videoProjectId: true,
      editorId: true, writerId: true, dopId: true, photographerId: true,
      videographerId: true, qcReviewerId: true, socialManagerId: true,
    },
  })
}

function hasCrewAccess(d: Record<string, unknown>, userId: string): boolean {
  return CREW_FIELDS.some(f => d[f] === userId)
}

function parseBriefContent(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  const { id } = await ctx.params
  const deliverable = await loadDeliverable(id)
  if (!deliverable) return jsonError('Deliverable not found', 404)
  const isManager = user.roles.some(r => MANAGER_ROLES.includes(r))
  if (!isManager && !hasCrewAccess(deliverable, user.userId)) {
    return jsonError('You do not have access to this deliverable', 403)
  }
  const rows = await db.creativeBriefVersion.findMany({
    where: { deliverableId: id },
    orderBy: { versionNumber: 'desc' },
  })
  const briefs = rows.map(b => ({ ...b, content: parseBriefContent(b.content) }))
  return json({ brief: briefs[0] ?? null, briefs })
}

const saveSchema = briefSchema.extend({ approve: z.boolean().optional() })

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  const { id } = await ctx.params
  const { data, error: vErr } = await parseBody(req, saveSchema)
  if (vErr) return vErr

  const deliverable = await loadDeliverable(id)
  if (!deliverable) return jsonError('Deliverable not found', 404)

  const isManager = user.roles.some(r => MANAGER_ROLES.includes(r))
  const isCrew = hasCrewAccess(deliverable, user.userId)
  if (!isManager && !isCrew) return jsonError('You do not have access to this deliverable', 403)

  // Locked approved videos: the brief is frozen until a manager reopens the video
  if (deliverable.lockedAt) {
    return jsonError('This approved version is locked — the brief cannot be edited', 403)
  }

  const { approve, ...briefContent } = data
  const contentKeys = Object.keys(briefContent).filter(k => (briefContent as Record<string, unknown>)[k] !== undefined)
  const hasContent = contentKeys.length > 0
  if (!hasContent && !approve) return jsonError('Nothing to save — provide brief fields or an approve action', 400)

  // Approve action — content approvers only (content manager / CD / leadership)
  if (approve && !can(user, 'briefs.approve')) {
    return jsonError('You do not have permission to approve briefs', 403)
  }

  // Approving the latest version without new content
  if (!hasContent) {
    const latest = await db.creativeBriefVersion.findFirst({ where: { deliverableId: id }, orderBy: { versionNumber: 'desc' } })
    if (!latest) return jsonError('There is no brief version to approve yet', 404)
    if (latest.approvalStatus === 'INTERNAL_APPROVED') return jsonError(`Brief v${latest.versionNumber} is already approved`, 409)
    const updated = await db.creativeBriefVersion.update({
      where: { id: latest.id },
      data: { approvalStatus: 'INTERNAL_APPROVED' },
    })
    await audit(
      { userType: 'EMPLOYEE', userId: user.userId, name: user.name },
      'BRIEF_APPROVAL', 'CreativeBriefVersion', updated.id,
      `${deliverable.reference}: brief v${updated.versionNumber} internally approved`,
    )
    // Tell the assigned writer their script made it through content review
    if (deliverable.writerId && deliverable.writerId !== user.userId) {
      await notify('EMPLOYEE', deliverable.writerId, 'BRIEF_APPROVED', `Brief approved: Video ${String(deliverable.number).padStart(2, '0')} — ${deliverable.title}`, undefined, `/app/video/deliverables/${deliverable.id}`)
    }
    return json({ brief: { ...updated, content: parseBriefContent(updated.content) } })
  }

  // Writing a new brief version (writers + content team, or any crew member of this video)
  if (!can(user, 'briefs.edit') && !isCrew) {
    return jsonError('You do not have permission to edit creative briefs', 403)
  }

  const latest = await db.creativeBriefVersion.findFirst({ where: { deliverableId: id }, orderBy: { versionNumber: 'desc' } })
  const nextVersion = (latest?.versionNumber ?? 0) + 1

  // Clean payload: drop keys the caller left undefined so the stored JSON only
  // contains the fields actually provided.
  const clean: Record<string, unknown> = {}
  for (const k of contentKeys) clean[k] = (briefContent as Record<string, unknown>)[k]

  const brief = await db.creativeBriefVersion.create({
    data: {
      deliverableId: id,
      versionNumber: nextVersion,
      content: JSON.stringify(clean),
      approvalStatus: approve ? 'INTERNAL_APPROVED' : 'DRAFT',
      createdById: user.userId,
    },
  })
  await audit(
    { userType: 'EMPLOYEE', userId: user.userId, name: user.name },
    'BRIEF_VERSION_CREATED', 'CreativeBriefVersion', brief.id,
    `${deliverable.reference}: brief v${nextVersion} saved${approve ? ' and internally approved' : ''}`,
  )
  if (approve) {
    await audit(
      { userType: 'EMPLOYEE', userId: user.userId, name: user.name },
      'BRIEF_APPROVAL', 'CreativeBriefVersion', brief.id,
      `${deliverable.reference}: brief v${nextVersion} internally approved`,
    )
  }
  return json({ brief: { ...brief, content: parseBriefContent(brief.content) } }, 201)
}
