import { NextRequest } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireStaff, audit, notify, json, jsonError } from '@/lib/auth'
import { can, anyGlobalReader, parseBody } from '@/lib/rbac'
import { allowedTransitions as computeAllowedTransitions } from '@/lib/pipeline'

async function loadForUser(id: string, user: { userId: string; roles: string[] }) {
  const d = await db.videoDeliverable.findUnique({
    where: { id },
    include: {
      project: { select: { id: true, name: true, reference: true, clientId: true, managerId: true, client: { select: { id: true, name: true, contactPhone: true, contactEmail: true } } } },
      videoProject: { select: { id: true, periodLabel: true, agreedVideoCount: true, contentManagerId: true, leadDopId: true, leadEditorId: true, socialManagerId: true } },
      videographer: { select: { id: true, name: true } },
      editor: { select: { id: true, name: true } },
      writer: { select: { id: true, name: true } },
      dop: { select: { id: true, name: true } },
      photographer: { select: { id: true, name: true } },
      qcReviewer: { select: { id: true, name: true } },
      socialManager: { select: { id: true, name: true } },
      replaces: { select: { id: true, reference: true, title: true } },
      replacedBy: { select: { id: true, reference: true, title: true } },
      versions: { orderBy: { versionNumber: 'desc' }, include: { comments: { orderBy: { createdAt: 'asc' } } } },
      briefVersions: { orderBy: { versionNumber: 'desc' } },
      mediaAssets: { orderBy: { createdAt: 'desc' } },
      socialContent: true,
      comments: { orderBy: [{ isPinned: 'desc' }, { createdAt: 'asc' }], include: {} },
      statusHistory: { orderBy: { createdAt: 'desc' }, take: 50 },
      shootLinks: { include: { session: { select: { id: true, reference: true, title: true, date: true, status: true } } } },
    },
  })
  if (!d) return { deliverable: null, forbidden: false }
  const globalReader = anyGlobalReader(user.roles)
  if (globalReader) return { deliverable: d, forbidden: false }
  const crewFields = ['editorId', 'writerId', 'dopId', 'photographerId', 'videographerId', 'qcReviewerId', 'socialManagerId'] as const
  if (crewFields.some(f => d[f] === user.userId)) return { deliverable: d, forbidden: false }
  return { deliverable: null, forbidden: true }
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  const { id } = await ctx.params
  const { deliverable, forbidden } = await loadForUser(id, user)
  if (forbidden) return jsonError('You do not have access to this deliverable', 403)
  if (!deliverable) return jsonError('Deliverable not found', 404)
  // Role-filtered transition targets for the requesting user (the state-machine
  // role rules live server-side in lib/pipeline — the client only renders these).
  const allowedTransitions = computeAllowedTransitions(deliverable.status, user.roles)
  return json({ deliverable, allowedTransitions })
}

const updateSchema = z.object({
  title: z.string().min(1).max(160).optional(),
  description: z.string().max(4000).optional(),
  category: z.enum(['FOOD_SOCIAL_REEL', 'RESTAURANT_PROMO', 'BUSINESS_PROMO', 'PROPERTY_WALKTHROUGH', 'PRODUCT_AD', 'CORPORATE_BRAND_FILM', 'EVENT_COVERAGE', 'PERSONAL_BRAND', 'TESTIMONIAL', 'OTHER']).optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional(),
  targetPlatform: z.string().max(80).optional(),
  aspectRatio: z.string().max(20).optional(),
  targetDurationSec: z.number().int().min(1).max(3600).optional(),
  videographerId: z.string().nullable().optional(),
  editorId: z.string().nullable().optional(),
  writerId: z.string().nullable().optional(),
  dopId: z.string().nullable().optional(),
  photographerId: z.string().nullable().optional(),
  qcReviewerId: z.string().nullable().optional(),
  socialManagerId: z.string().nullable().optional(),
  plannedShootDate: z.string().datetime().nullable().optional(),
  deadline: z.string().datetime().nullable().optional(),
  revisionAllowance: z.number().int().min(0).max(20).optional(),
  blockers: z.string().max(2000).optional(),
  internalNotes: z.string().max(4000).optional(),
  clientNotes: z.string().max(4000).optional(),
  footageBackupVerified: z.boolean().optional(),
})

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  const { id } = await ctx.params
  const { deliverable, forbidden } = await loadForUser(id, user)
  if (forbidden || !deliverable) return jsonError('Deliverable not found or access denied', forbidden ? 403 : 404)
  const { data, error: vErr } = await parseBody(req, updateSchema)
  if (vErr) return vErr

  // Permission rules for field edits
  const isManager = user.roles.some(r => ['OWNER', 'OPERATIONS_MANAGER', 'AGENCY_ADMIN', 'ACCOUNT_MANAGER', 'CLIENT_MANAGER', 'PROJECT_MANAGER', 'CLIENT_SUCCESS_MANAGER', 'CREATIVE_DIRECTOR', 'CONTENT_MANAGER', 'POST_SUPERVISOR', 'LEAD_VIDEO_EDITOR', 'DOP'].includes(r))
  const isAssigned = ['editorId', 'writerId', 'dopId', 'photographerId', 'videographerId', 'qcReviewerId', 'socialManagerId'].some(f => (deliverable as Record<string, unknown>)[f] === user.userId)
  if (!isManager && !isAssigned) {
    return jsonError('You do not have permission to update this deliverable', 403)
  }
  // Assignment + admin fields only for managers (lead editor may assign editors)
  const assigner = isManager || user.roles.includes('LEAD_VIDEO_EDITOR')
  const updateData: Record<string, unknown> = {}
  const managerFields = ['videographerId', 'editorId', 'writerId', 'dopId', 'photographerId', 'qcReviewerId', 'socialManagerId', 'revisionAllowance', 'deadline', 'priority', 'internalNotes', 'clientNotes']
  for (const [k, v] of Object.entries(data)) {
    if (managerFields.includes(k) && !assigner) continue
    if (k === 'footageBackupVerified' && !isManager && !['DOP', 'VIDEOGRAPHER', 'PHOTOGRAPHER'].some(r => user.roles.includes(r))) continue
    updateData[k] = v
  }
  if (data.plannedShootDate !== undefined && !isManager && !user.roles.includes('DOP')) delete updateData.plannedShootDate

  const employeeFields: Array<[string, string, string]> = [
    ['editorId', 'editor', 'editing'],
    ['writerId', 'writer', 'writing'],
    ['dopId', 'DOP', 'shoot direction'],
    ['photographerId', 'photographer', 'photography'],
    ['videographerId', 'videographer', 'videography'],
    ['qcReviewerId', 'QC reviewer', 'quality control'],
    ['socialManagerId', 'social media manager', 'social copy'],
  ]
  for (const [field, label] of employeeFields) {
    const val = updateData[field]
    if (typeof val === 'string' && val) {
      const emp = await db.employee.findUnique({ where: { id: val } })
      if (!emp || !emp.isActive) return jsonError(`Selected ${label} not found`, 404)
    }
  }

  const updated = await db.videoDeliverable.update({
    where: { id },
    data: {
      ...updateData,
      plannedShootDate: data.plannedShootDate === undefined ? undefined : data.plannedShootDate ? new Date(data.plannedShootDate) : null,
      deadline: data.deadline === undefined ? undefined : data.deadline ? new Date(data.deadline) : null,
    },
  })

  await audit({ userType: 'EMPLOYEE', userId: user.userId, name: user.name }, 'DELIVERABLE_UPDATED', 'VideoDeliverable', id, `Updated deliverable ${updated.title} (${updated.reference})`)
  // Only notify newly assigned crew (skip unchanged)
  const assignmentLabels: Record<string, string> = {
    editorId: 'editor', writerId: 'writer', dopId: 'DOP', photographerId: 'photographer',
    videographerId: 'videographer', qcReviewerId: 'QC reviewer', socialManagerId: 'social media manager',
  }
  for (const [field, label] of Object.entries(assignmentLabels)) {
    const val = updateData[field]
    const prevVal = (deliverable as Record<string, unknown>)[field]
    if (typeof val === 'string' && val && val !== prevVal && val !== user.userId) {
      await notify('EMPLOYEE', val, 'DELIVERABLE_ASSIGNED', `You were assigned as ${label}: ${updated.title}`, undefined, `/app/video/deliverables/${updated.id}`)
    }
  }
  return json({ deliverable: updated })
}

// DELETE — removes the deliverable with its versions, comments and briefs;
// media assets stay on the project (detached), replacement links are cleared
export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  const { id } = await ctx.params
  const { deliverable, forbidden } = await loadForUser(id, user)
  if (forbidden) return jsonError('Deliverable not found or access denied', 403)
  if (!deliverable) return jsonError('Deliverable not found', 404)
  const isManager = user.roles.some(r => ['OWNER', 'OPERATIONS_MANAGER', 'AGENCY_ADMIN', 'ACCOUNT_MANAGER', 'CLIENT_MANAGER', 'PROJECT_MANAGER', 'CLIENT_SUCCESS_MANAGER', 'CREATIVE_DIRECTOR', 'CONTENT_MANAGER', 'POST_SUPERVISOR'].includes(r))
  if (!isManager) return jsonError('Only managers can delete deliverables', 403)
  if (deliverable.lockedAt && !user.roles.includes('OWNER')) {
    return jsonError('This deliverable is client-approved and locked. Only the Founder can delete it.', 403)
  }

  await db.mediaAsset.updateMany({ where: { deliverableId: id }, data: { deliverableId: null } })
  await db.videoDeliverable.updateMany({ where: { replacesId: id }, data: { replacesId: null } })
  await db.videoDeliverable.delete({ where: { id } })
  await audit({ userType: 'EMPLOYEE', userId: user.userId, name: user.name }, 'DELIVERABLE_DELETED', 'VideoDeliverable', id, `Deleted deliverable ${deliverable.title} (${deliverable.reference})`)
  return json({ deleted: true })
}
