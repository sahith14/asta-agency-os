import { NextRequest } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireStaff, audit, json, jsonError } from '@/lib/auth'
import { parseBody } from '@/lib/rbac'

/**
 * /api/video/deliverables/[id]/comments — the internal team discussion thread
 * of one video (DeliverableComment). Pinned comments surface first.
 *
 * Permissions (server-enforced on every request): manager roles OR a crew
 * member of this video (validated through the deliverable's crew fields).
 * Client portal users never reach this endpoint.
 */

const MANAGER_ROLES = ['OWNER', 'OPERATIONS_MANAGER', 'AGENCY_ADMIN', 'ACCOUNT_MANAGER', 'CLIENT_MANAGER', 'PROJECT_MANAGER', 'CLIENT_SUCCESS_MANAGER', 'PRODUCTION_COORDINATOR', 'CREATIVE_DIRECTOR', 'CONTENT_MANAGER', 'POST_SUPERVISOR']
const CREW_FIELDS = ['editorId', 'writerId', 'dopId', 'photographerId', 'videographerId', 'qcReviewerId', 'socialManagerId'] as const

async function loadDeliverable(id: string) {
  return db.videoDeliverable.findUnique({
    where: { id },
    select: {
      id: true, reference: true, title: true, number: true,
      editorId: true, writerId: true, dopId: true, photographerId: true,
      videographerId: true, qcReviewerId: true, socialManagerId: true,
    },
  })
}

function canAccess(d: Record<string, unknown>, user: { userId: string; roles: string[] }): boolean {
  if (user.roles.some(r => MANAGER_ROLES.includes(r))) return true
  return CREW_FIELDS.some(f => d[f] === user.userId)
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  const { id } = await ctx.params
  const deliverable = await loadDeliverable(id)
  if (!deliverable) return jsonError('Deliverable not found', 404)
  if (!canAccess(deliverable, user)) return jsonError('You do not have access to this deliverable', 403)
  const comments = await db.deliverableComment.findMany({
    where: { deliverableId: id },
    orderBy: [{ isPinned: 'desc' }, { createdAt: 'asc' }],
  })
  return json({ comments })
}

const createSchema = z.object({
  body: z.string().min(1).max(4000),
  isPinned: z.boolean().optional(),
})

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  const { id } = await ctx.params
  const { data, error: vErr } = await parseBody(req, createSchema)
  if (vErr) return vErr

  const deliverable = await loadDeliverable(id)
  if (!deliverable) return jsonError('Deliverable not found', 404)
  if (!canAccess(deliverable, user)) return jsonError('You do not have access to this deliverable', 403)

  const body = data.body.trim()
  if (!body) return jsonError('Comment body cannot be empty', 400)

  // Only managers may pin a note to the top of the thread
  const isManager = user.roles.some(r => MANAGER_ROLES.includes(r))
  const comment = await db.deliverableComment.create({
    data: {
      deliverableId: id,
      authorId: user.userId,
      authorName: user.name,
      authorType: 'EMPLOYEE',
      authorRole: user.role,
      body,
      isPinned: data.isPinned === true && isManager,
    },
  })
  await audit(
    { userType: 'EMPLOYEE', userId: user.userId, name: user.name },
    'COMMENT_CREATED', 'DeliverableComment', comment.id,
    `${deliverable.reference}: internal comment${comment.isPinned ? ' (pinned)' : ''} — "${body.slice(0, 80)}"`,
  )
  return json({ comment }, 201)
}
