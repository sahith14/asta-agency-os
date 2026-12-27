import { NextRequest } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireStaff, audit, json, jsonError } from '@/lib/auth'
import { anyGlobalReader, parseBody } from '@/lib/rbac'

const patchSchema = z.object({
  resolved: z.boolean(),
})

const CREW_FIELDS = [
  'editorId',
  'writerId',
  'dopId',
  'photographerId',
  'videographerId',
  'qcReviewerId',
  'socialManagerId',
] as const

/**
 * PATCH /api/video/versions/comments/[commentId]
 * Toggle resolved/reopened state on a timestamped video version comment
 * (including client feedback submitted via /review/[token]).
 */
export async function PATCH(req: NextRequest, ctx: { params: Promise<{ commentId: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error

  const { commentId } = await ctx.params
  const { data, error: vErr } = await parseBody(req, patchSchema)
  if (vErr) return vErr

  const comment = await db.versionComment.findUnique({
    where: { id: commentId },
    include: {
      version: {
        include: {
          deliverable: {
            select: {
              id: true,
              reference: true,
              editorId: true,
              writerId: true,
              dopId: true,
              photographerId: true,
              videographerId: true,
              qcReviewerId: true,
              socialManagerId: true,
              project: { select: { managerId: true } },
            },
          },
        },
      },
    },
  })
  if (!comment) return jsonError('Comment not found', 404)

  const d = comment.version.deliverable
  const isGlobal = anyGlobalReader(user.roles)
  const isProjectManager = d.project.managerId === user.userId
  const isCrew = CREW_FIELDS.some(f => d[f] === user.userId)
  if (!isGlobal && !isProjectManager && !isCrew) {
    return jsonError('You do not have permission to update this comment', 403)
  }

  const updated = await db.versionComment.update({
    where: { id: commentId },
    data: {
      resolvedAt: data.resolved ? new Date() : null,
      resolvedById: data.resolved ? user.userId : null,
    },
    select: {
      id: true,
      versionId: true,
      resolvedAt: true,
      resolvedById: true,
    },
  })

  await audit(
    { userType: 'EMPLOYEE', userId: user.userId, name: user.name },
    data.resolved ? 'VERSION_COMMENT_RESOLVED' : 'VERSION_COMMENT_REOPENED',
    'VersionComment',
    commentId,
    `${data.resolved ? 'Resolved' : 'Reopened'} comment on ${d.reference} v${comment.version.versionNumber}`,
  )

  return json({ comment: updated })
}
