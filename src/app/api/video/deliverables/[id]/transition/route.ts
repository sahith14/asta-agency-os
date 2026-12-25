import { NextRequest } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireStaff, json, jsonError } from '@/lib/auth'
import { parseBody } from '@/lib/rbac'
import { runTransition } from '@/lib/pipeline'
import { PIPELINE_STAGES } from '@/lib/constants'
import { DeliverableStatus } from '@prisma/client'

const stageEnum = z.enum(PIPELINE_STAGES as unknown as [DeliverableStatus, ...DeliverableStatus[]])

const schema = z.object({
  to: stageEnum,
  reason: z.string().max(2000).optional(),
})

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  const { id } = await ctx.params
  const { data, error: vErr } = await parseBody(req, schema)
  if (vErr) return vErr

  const d = await db.videoDeliverable.findUnique({
    where: { id },
    select: { id: true, editorId: true, writerId: true, dopId: true, photographerId: true, videographerId: true, qcReviewerId: true, socialManagerId: true },
  })
  if (!d) return jsonError('Deliverable not found', 404)

  // Assignment gate for non-manager staff: the user must be part of this
  // video's crew (any assignment) to move it through the pipeline.
  const crewFields = ['editorId', 'writerId', 'dopId', 'photographerId', 'videographerId', 'qcReviewerId', 'socialManagerId'] as const
  const isCrew = crewFields.some(f => d[f as keyof typeof d] === user.userId)
  const isManager = user.roles.some(r =>
    ['OWNER', 'OPERATIONS_MANAGER', 'AGENCY_ADMIN', 'ACCOUNT_MANAGER', 'CLIENT_MANAGER', 'PROJECT_MANAGER', 'CLIENT_SUCCESS_MANAGER', 'CREATIVE_DIRECTOR', 'CONTENT_MANAGER', 'POST_SUPERVISOR', 'LEAD_VIDEO_EDITOR', 'DOP'].includes(r)
  )
  if (!isManager && !isCrew) return jsonError('You are not assigned to this deliverable', 403)

  const result = await runTransition({
    deliverableId: id,
    to: data.to as DeliverableStatus,
    user: { userId: user.userId, name: user.name, roles: user.roles },
    reason: data.reason,
  })
  if (!result.ok) return jsonError(result.error, result.status)
  return json({ deliverable: result.deliverable })
}
