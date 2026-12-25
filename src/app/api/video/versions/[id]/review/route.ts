import { NextRequest } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireStaff, audit, json, jsonError } from '@/lib/auth'
import { parseBody } from '@/lib/rbac'
import { runTransition, canTransition } from '@/lib/pipeline'

// Roles trusted to make the internal QC decision on a version. Mirrors the
// pipeline engine's REVIEWERS gate for INTERNAL_REVIEW → QC_APPROVED /
// EDITING_CORRECTIONS — server-side enforcement only, never UI hiding.
const QC_DECISION_ROLES = [
  'QC_REVIEWER', 'POST_SUPERVISOR', 'LEAD_VIDEO_EDITOR', 'CREATIVE_DIRECTOR',
  'OWNER', 'OPERATIONS_MANAGER', 'AGENCY_ADMIN', 'CONTENT_MANAGER',
]

// Timestamp feedback timecode — mm:ss (e.g. 00:07) or h:mm:ss
const TIMECODE_RE = /^(\d{1,2}):([0-5]\d)(?::([0-5]\d))?$/

const commentSchema = z.object({
  timecode: z.string().regex(TIMECODE_RE, 'Timecode must be mm:ss (e.g. 00:07) or h:mm:ss').max(20).optional(),
  body: z.string().min(1).max(4000),
})

const reviewSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
  reason: z.string().max(4000).optional(),
  comments: z.array(commentSchema).max(50).optional(),
})

/**
 * POST /api/video/versions/[id]/review — the QC decision on one version.
 *
 * Writes the version reviewStatus (+ internalReviewerId, approvedAt), the
 * timestamped VersionComments and an audit log entry, then performs the stage
 * move through the pipeline engine (INTERNAL_REVIEW → QC_APPROVED on approve,
 * INTERNAL_REVIEW → EDITING_CORRECTIONS with the correction notes on reject).
 * The engine notifies the assigned editor automatically.
 */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  if (!user.roles.some(r => QC_DECISION_ROLES.includes(r))) {
    return jsonError('Only QC-capable roles (QC reviewer, post supervisor, lead editor, creative director, content manager or leadership) can decide internal reviews', 403)
  }
  const { id } = await ctx.params
  const { data, error: vErr } = await parseBody(req, reviewSchema)
  if (vErr) return vErr

  const version = await db.videoVersion.findUnique({
    where: { id },
    include: {
      deliverable: {
        select: { id: true, reference: true, title: true, status: true },
      },
    },
  })
  if (!version) return jsonError('Version not found', 404)
  if (version.reviewStatus !== 'PENDING_INTERNAL') {
    return jsonError(`This version is not awaiting internal review (current: ${version.reviewStatus})`, 422)
  }
  // A reviewer never signs off their own upload (ownership may override)
  if (version.uploadedById === user.userId && !user.roles.includes('OWNER')) {
    return jsonError('Reviewers cannot decide on a version they uploaded themselves', 403)
  }
  // Rejection carries the correction notes the editor works from
  if (data.decision === 'REJECTED' && !data.reason?.trim()) {
    return jsonError('Rejection must include correction notes for the editor', 400)
  }
  if (version.deliverable.status !== 'INTERNAL_REVIEW') {
    return jsonError(`QC decisions apply while the deliverable is in internal review (currently: ${version.deliverable.status})`, 422)
  }

  const target = data.decision === 'APPROVED' ? 'QC_APPROVED' as const : 'EDITING_CORRECTIONS' as const
  if (!canTransition(version.deliverable.status, target, user.roles)) {
    return jsonError(`You are not permitted to move this deliverable to ${target}`, 403)
  }

  const reason = data.reason?.trim() || null

  // Version decision + timestamped comments, atomically
  await db.$transaction(async (tx) => {
    await tx.videoVersion.update({
      where: { id },
      data: {
        reviewStatus: data.decision === 'APPROVED' ? 'PENDING_CLIENT' : 'INTERNAL_REJECTED',
        internalReviewerId: user.userId,
        internalFeedback: reason,
        approvedAt: null,
      },
    })
    if (data.comments && data.comments.length > 0) {
      await tx.versionComment.createMany({
        data: data.comments.map(c => ({
          versionId: id,
          authorType: 'EMPLOYEE',
          authorId: user.userId,
          authorName: user.name,
          timecode: c.timecode ?? null,
          body: c.body,
        })),
      })
    }
  })

  await audit(
    { userType: 'EMPLOYEE', userId: user.userId, name: user.name },
    'VERSION_QC_DECISION',
    'VideoVersion',
    id,
    `${version.deliverable.reference} v${version.versionNumber}: ${data.decision === 'APPROVED' ? 'QC approved' : 'rejected for corrections'}${reason ? ` — ${reason.slice(0, 80)}` : ''}`,
    { decision: data.decision, comments: (data.comments ?? []).length },
  )

  // Stage move through the engine (history + audit + editor notification)
  const transition = await runTransition({
    deliverableId: version.deliverable.id,
    to: target,
    user: { userId: user.userId, name: user.name, roles: user.roles },
    reason: reason ?? undefined,
  })
  if (!transition.ok) {
    return jsonError(`Version ${data.decision === 'APPROVED' ? 'approved' : 'rejected'}, but the stage move failed: ${transition.error}`, 500)
  }

  const [updatedVersion, comments] = await Promise.all([
    db.videoVersion.findUnique({ where: { id } }),
    db.versionComment.findMany({ where: { versionId: id }, orderBy: { createdAt: 'asc' } }),
  ])
  return json({ version: updatedVersion, comments, deliverable: transition.deliverable })
}
