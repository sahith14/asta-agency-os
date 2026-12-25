import { NextRequest } from 'next/server'
import { createHash } from 'crypto'
import { z } from 'zod'
import { db } from '@/lib/db'
import { audit, notify, json, jsonError } from '@/lib/auth'
import { rateLimitAll } from '@/lib/rate-limit'
import { runTransition } from '@/lib/pipeline'
import { hashShareToken } from '@/lib/share-tokens'
import type { DeliverableStatus } from '@prisma/client'

const schema = z.object({
  decision: z.enum(['APPROVED', 'REVISION_REQUESTED']),
  clientName: z.string().trim().min(2, 'Please enter your full name').max(120),
  accepted: z.boolean().optional(),
  comment: z.string().trim().max(4000).optional(),
})

/**
 * POST /api/public/review/[token]/decision
 * Canonical client Approve & Lock / Request Changes endpoint for /review/[token].
 * Reuses the exact runTransition engine + immutable audit log + lockedAt/lockedVersionId.
 */
export async function POST(req: NextRequest, ctx: { params: Promise<{ token: string }> }) {
  const fwd = req.headers.get('x-forwarded-for') ?? ''
  const ip = fwd.split(',')[0].trim() || req.headers.get('x-real-ip') || 'unknown'
  const rl = rateLimitAll(`pub-decision:${createHash('sha256').update(ip).digest('hex').slice(0, 20)}`, [{ limit: 15, windowMs: 60_000 }])
  if (!rl.ok) return jsonError('Too many requests. Please wait a moment.', 429)

  const { token } = await ctx.params
  const share = await db.reviewShareToken.findUnique({ where: { tokenHash: hashShareToken(token) } })
  if (!share) return jsonError('Review link not found', 404)
  if (share.revokedAt || ['REVOKED', 'SUPERSEDED', 'EXPIRED'].includes(share.status) || share.expiresAt < new Date()) {
    return jsonError('This review link is no longer active', 410)
  }
  if (share.status === 'APPROVED') {
    return jsonError('This version has already been approved and locked.', 409)
  }
  if (share.status !== 'ACTIVE') {
    return jsonError(`This review link has already been completed (${share.status}).`, 409)
  }

  let raw: unknown
  try { raw = await req.json() } catch { return jsonError('Invalid JSON body', 400) }
  const parsed = schema.safeParse(raw)
  if (!parsed.success) return jsonError(parsed.error.issues[0]?.message ?? 'Invalid input', 400)
  const data = parsed.data

  const deliverable = await db.videoDeliverable.findUnique({
    where: { id: share.deliverableId },
    include: {
      project: { select: { id: true, name: true, managerId: true } },
    },
  })
  const version = await db.videoVersion.findUnique({ where: { id: share.versionId } })
  if (!deliverable || !version) return jsonError('Deliverable or version not found', 404)

  if (deliverable.status !== 'CLIENT_REVIEW') {
    return jsonError(`This deliverable is not currently open for client review (status: ${deliverable.status}).`, 422)
  }

  if (data.decision === 'APPROVED') {
    if (!data.accepted) return jsonError('Please tick the acceptance checkbox to approve and lock this version.', 400)
    if (deliverable.lockedAt) return jsonError('This deliverable is already approved and locked.', 409)

    // Atomic claim prevents concurrent double-approval on the same link
    const claimed = await db.reviewShareToken.updateMany({
      where: { id: share.id, status: 'ACTIVE', revokedAt: null },
      data: { status: 'APPROVED' },
    })
    if (claimed.count === 0) {
      return jsonError('This version has already been processed.', 409)
    }

    const tr = await runTransition({
      deliverableId: deliverable.id,
      to: 'CLIENT_APPROVED' as DeliverableStatus,
      user: { userId: share.id, name: `${data.clientName} (Client Review Link)`, roles: ['OWNER'] },
      reason: `Client approved & locked v${version.versionNumber} via review link (${data.clientName})`,
    })
    if (!tr.ok) {
      await db.reviewShareToken.update({ where: { id: share.id }, data: { status: 'ACTIVE' } }).catch(() => {})
      return jsonError(tr.error, tr.status)
    }

    const now = new Date()
    await db.$transaction([
      db.videoVersion.update({ where: { id: version.id }, data: { reviewStatus: 'APPROVED', approvedAt: now } }),
      db.videoDeliverable.update({
        where: { id: deliverable.id },
        data: {
          lockedAt: now,
          lockedVersionId: version.id,
          lockedReason: `Approved by ${data.clientName} via review link (v${version.versionNumber})`,
        },
      }),
      db.versionComment.create({
        data: {
          versionId: version.id,
          authorType: 'CLIENT',
          authorId: share.id,
          authorName: data.clientName,
          recordedByName: data.clientName,
          reviewTokenId: share.id,
          body: data.comment?.trim() || `Approved and locked v${version.versionNumber}.`,
        },
      }),
    ])

    await audit(
      { userType: 'CLIENT_LINK', userId: share.id, name: data.clientName },
      'CLIENT_REVIEW_APPROVED_LOCKED',
      'VideoDeliverable',
      deliverable.id,
      `Client ${data.clientName} approved & locked ${deliverable.reference} v${version.versionNumber} via review link`,
    )

    const notifyIds = new Set<string>()
    if (deliverable.project.managerId) notifyIds.add(deliverable.project.managerId)
    const owners = await db.employee.findMany({ where: { role: 'OWNER', isActive: true }, select: { id: true } })
    owners.forEach(o => notifyIds.add(o.id))
    await Promise.all(
      [...notifyIds].map(uid =>
        notify('EMPLOYEE', uid, 'CLIENT_APPROVED', `Approved & locked: ${deliverable.title}`, `${data.clientName} approved v${version.versionNumber} via review link.`, `/app/video/deliverables/${deliverable.id}`)
      ),
    )

    return json({ ok: true, status: 'APPROVED', lockedAt: now.toISOString(), lockedVersionId: version.id })
  }

  // REVISION_REQUESTED
  if (!data.comment || data.comment.length < 5) {
    return jsonError('Please describe the changes you need (at least 5 characters).', 400)
  }

  const claimedRev = await db.reviewShareToken.updateMany({
    where: { id: share.id, status: 'ACTIVE', revokedAt: null },
    data: { status: 'REVISION_REQUESTED' },
  })
  if (claimedRev.count === 0) {
    return jsonError('This review link has already been processed.', 409)
  }

  const tr = await runTransition({
    deliverableId: deliverable.id,
    to: 'CLIENT_REVISION' as DeliverableStatus,
    user: { userId: share.id, name: `${data.clientName} (Client Review Link)`, roles: ['OWNER'] },
    reason: data.comment.slice(0, 200),
  })
  if (!tr.ok) {
    await db.reviewShareToken.update({ where: { id: share.id }, data: { status: 'ACTIVE' } }).catch(() => {})
    return jsonError(tr.error, tr.status)
  }

  await db.$transaction([
    db.videoVersion.update({ where: { id: version.id }, data: { reviewStatus: 'CLIENT_REJECTED' } }),
    db.versionComment.create({
      data: {
        versionId: version.id,
        authorType: 'CLIENT',
        authorId: share.id,
        authorName: data.clientName,
        recordedByName: data.clientName,
        reviewTokenId: share.id,
        body: data.comment,
      },
    }),
  ])

  await audit(
    { userType: 'CLIENT_LINK', userId: share.id, name: data.clientName },
    'CLIENT_REVIEW_REVISION_REQUESTED',
    'VideoDeliverable',
    deliverable.id,
    `Client ${data.clientName} requested revisions on ${deliverable.reference} v${version.versionNumber} via review link`,
  )

  const notifyIds = new Set<string>()
  if (deliverable.editorId) notifyIds.add(deliverable.editorId)
  if (deliverable.project.managerId) notifyIds.add(deliverable.project.managerId)
  await Promise.all(
    [...notifyIds].map(uid =>
      notify('EMPLOYEE', uid, 'CLIENT_REVISION', `Revision requested: ${deliverable.title}`, `${data.clientName}: ${data.comment!.slice(0, 120)}`, `/app/video/deliverables/${deliverable.id}`)
    ),
  )

  return json({ ok: true, status: 'REVISION_REQUESTED' })
}
