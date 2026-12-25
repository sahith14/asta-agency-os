import { NextRequest } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireStaff, audit, json, jsonError } from '@/lib/auth'
import { parseBody } from '@/lib/rbac'
import { runTransition, canTransition } from '@/lib/pipeline'

// QC decision authority — mirrors the pipeline engine's REVIEWERS gate for
// INTERNAL_REVIEW → QC_APPROVED / EDITING_CORRECTIONS.
const QC_DECISION_ROLES = [
  'QC_REVIEWER', 'POST_SUPERVISOR', 'LEAD_VIDEO_EDITOR', 'CREATIVE_DIRECTOR',
  'OWNER', 'OPERATIONS_MANAGER', 'AGENCY_ADMIN', 'CONTENT_MANAGER',
]
// Global readers (same set as the deliverable detail route) + QC capability
const READERS = [
  ...QC_DECISION_ROLES,
  'ACCOUNT_MANAGER', 'CLIENT_MANAGER', 'PROJECT_MANAGER', 'CLIENT_SUCCESS_MANAGER',
  'PRODUCTION_COORDINATOR', 'CONTENT_STRATEGIST', 'FINANCE_MANAGER', 'SUPPORT_FINANCE', 'ACCOUNTANT',
]
const CREW_FIELDS = ['editorId', 'writerId', 'dopId', 'photographerId', 'videographerId', 'qcReviewerId', 'socialManagerId'] as const

// Timestamp feedback timecode — mm:ss (e.g. 00:07) or h:mm:ss
const TIMECODE_RE = /^(\d{1,2}):([0-5]\d)(?::([0-5]\d))?$/

async function loadVersion(id: string) {
  return db.videoVersion.findUnique({
    where: { id },
    include: {
      deliverable: {
        select: {
          id: true, reference: true, title: true, status: true, projectId: true,
          ...Object.fromEntries(CREW_FIELDS.map(f => [f, true])),
        },
      },
      comments: { orderBy: { createdAt: 'asc' } },
    },
  })
}

function canAccess(
  version: { deliverable: Record<string, string | null> },
  user: { userId: string; roles: string[] },
): boolean {
  if (user.roles.some(r => READERS.includes(r))) return true
  return CREW_FIELDS.some(f => version.deliverable[f] === user.userId)
}

// GET /api/video/versions/[id] — one version with its comments + deliverable context
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  const { id } = await ctx.params
  const version = await loadVersion(id)
  if (!version) return jsonError('Version not found', 404)
  if (!canAccess(version, user)) return jsonError('You do not have access to this version', 403)
  return json({ version, deliverable: version.deliverable })
}

const commentSchema = z.object({
  body: z.string().min(1).max(4000),
  timecode: z.string().regex(TIMECODE_RE, 'Timecode must be mm:ss (e.g. 00:07) or h:mm:ss').max(20).optional(),
})

// PUT /api/video/versions/[id] — add a timestamped review comment (staff)
export async function PUT(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  const { id } = await ctx.params
  const { data, error: vErr } = await parseBody(req, commentSchema)
  if (vErr) return vErr

  const version = await loadVersion(id)
  if (!version) return jsonError('Version not found', 404)
  if (!canAccess(version, user)) return jsonError('You do not have access to this version', 403)

  const comment = await db.versionComment.create({
    data: {
      versionId: id,
      authorType: 'EMPLOYEE',
      authorId: user.userId,
      authorName: user.name,
      body: data.body,
      timecode: data.timecode ?? null,
    },
  })
  await audit(
    { userType: 'EMPLOYEE', userId: user.userId, name: user.name },
    'VERSION_COMMENT',
    'VideoVersion',
    id,
    `Comment added to ${version.deliverable.reference} v${version.versionNumber}${data.timecode ? ` at ${data.timecode}` : ''}`,
  )
  return json({ comment }, 201)
}

const legacyReviewSchema = z.object({
  decision: z.enum(['INTERNAL_APPROVED', 'INTERNAL_REJECTED']),
  feedback: z.string().max(4000).optional(),
})

// POST /api/video/versions/[id] — legacy review-decision entry point, kept
// for the existing deliverable workspace. Maps onto the same engine semantics
// as POST /api/video/versions/[id]/review: approve → QC_APPROVED, reject →
// EDITING_CORRECTIONS with the feedback as correction notes.
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  if (!user.roles.some(r => QC_DECISION_ROLES.includes(r))) {
    return jsonError('Only QC-capable roles can decide on versions', 403)
  }
  const { id } = await ctx.params
  const { data, error: vErr } = await parseBody(req, legacyReviewSchema)
  if (vErr) return vErr

  const version = await loadVersion(id)
  if (!version) return jsonError('Version not found', 404)
  if (version.reviewStatus !== 'PENDING_INTERNAL') {
    return jsonError(`This version is not awaiting internal review (current: ${version.reviewStatus})`, 422)
  }
  if (version.uploadedById === user.userId && !user.roles.includes('OWNER')) {
    return jsonError('Reviewers cannot decide on their own upload', 403)
  }
  if (data.decision === 'INTERNAL_REJECTED' && !data.feedback?.trim()) {
    return jsonError('Rejection must include correction notes (feedback) for the editor', 400)
  }
  if (version.deliverable.status !== 'INTERNAL_REVIEW') {
    return jsonError(`QC decisions apply while the deliverable is in internal review (currently: ${version.deliverable.status})`, 422)
  }

  const approved = data.decision === 'INTERNAL_APPROVED'
  const target = approved ? 'QC_APPROVED' as const : 'EDITING_CORRECTIONS' as const
  if (!canTransition(version.deliverable.status, target, user.roles)) {
    return jsonError(`You are not permitted to move this deliverable to ${target}`, 403)
  }
  const reason = data.feedback?.trim() || null

  await db.$transaction(async (tx) => {
    await tx.videoVersion.update({
      where: { id },
      data: {
        reviewStatus: approved ? 'APPROVED' : 'INTERNAL_REJECTED',
        internalReviewerId: user.userId,
        internalFeedback: reason,
        approvedAt: approved ? new Date() : null,
      },
    })
  })

  await audit(
    { userType: 'EMPLOYEE', userId: user.userId, name: user.name },
    'VERSION_QC_DECISION',
    'VideoVersion',
    id,
    `${version.deliverable.reference} v${version.versionNumber}: ${approved ? 'QC approved' : 'rejected for corrections'}${reason ? ` — ${reason.slice(0, 80)}` : ''}`,
  )

  const transition = await runTransition({
    deliverableId: version.deliverable.id,
    to: target,
    user: { userId: user.userId, name: user.name, roles: user.roles },
    reason: reason ?? undefined,
  })
  if (!transition.ok) {
    return jsonError(`Version ${approved ? 'approved' : 'rejected'}, but the stage move failed: ${transition.error}`, 500)
  }

  const updated = await db.videoVersion.findUnique({ where: { id } })
  return json({ version: updated, deliverable: transition.deliverable })
}
