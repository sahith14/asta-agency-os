import { NextRequest } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireStaff, audit, json, jsonError } from '@/lib/auth'
import { parseBody } from '@/lib/rbac'
import { runTransition } from '@/lib/pipeline'
import type { DeliverableStatus } from '@prisma/client'

/**
 * POST /api/video/deliverables/[id]/client-review
 *
 * Client feedback & approval — recorded on the client's behalf.
 * Validates the transition BEFORE mutating version status, respects explicit
 * versionNumber, and locks the approved version on VideoDeliverable.
 */
const REVIEWER_ROLES = [
  'OWNER', 'AGENCY_ADMIN', 'OPERATIONS_MANAGER',
  'PROJECT_MANAGER', 'ACCOUNT_MANAGER', 'CLIENT_MANAGER', 'CLIENT_SUCCESS_MANAGER',
] as const

const schema = z.object({
  decision: z.enum(['APPROVED', 'REVISION_REQUESTED', 'COMMENT']),
  comment: z.string().max(4000).optional(),
  timecode: z.string().regex(/^\d{2}:\d{2}$/, 'Timecode must be MM:SS').optional(),
  clientContact: z.string().max(120).optional(),
  versionNumber: z.number().int().min(1).optional(),
})

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  if (!user.roles.some(r => (REVIEWER_ROLES as readonly string[]).includes(r))) {
    return jsonError('Only the Project Manager or an authorised account manager can record client feedback', 403)
  }
  const { id } = await ctx.params
  const { data, error: vErr } = await parseBody(req, schema)
  if (vErr) return vErr

  const deliverable = await db.videoDeliverable.findUnique({
    where: { id },
    include: {
      versions: { orderBy: { versionNumber: 'desc' } },
      project: { select: { id: true, name: true, managerId: true, client: { select: { name: true } } } },
    },
  })
  if (!deliverable) return jsonError('Deliverable not found', 404)

  const version = data.versionNumber
    ? deliverable.versions.find(v => v.versionNumber === data.versionNumber)
    : deliverable.versions[0]
  if (data.versionNumber && !version) {
    return jsonError(`Version v${data.versionNumber} not found for this deliverable`, 404)
  }
  if (!version && data.decision !== 'COMMENT') {
    return jsonError('This video has no versions to review yet', 400)
  }

  const label = `Video ${String(deliverable.number).padStart(2, '0')} — ${deliverable.title}`
  const clientLabel = data.clientContact?.trim() || deliverable.project.client.name

  if (data.decision === 'APPROVED') {
    if (deliverable.status !== 'CLIENT_REVIEW') {
      return jsonError(`Client approval can only be recorded while in CLIENT_REVIEW (current status: ${deliverable.status})`, 422)
    }
    const result = await runTransition({
      deliverableId: id,
      to: 'CLIENT_APPROVED' as DeliverableStatus,
      user: { userId: user.userId, name: user.name, roles: user.roles },
      reason: `Client approval recorded by ${user.name}${data.clientContact ? ` (client contact: ${data.clientContact})` : ''}`,
    })
    if (!result.ok) return jsonError(result.error, result.status)

    const now = new Date()
    if (version) {
      await db.$transaction([
        db.videoVersion.update({
          where: { id: version.id },
          data: { reviewStatus: 'APPROVED', approvedAt: now },
        }),
        db.videoDeliverable.update({
          where: { id },
          data: {
            lockedAt: now,
            lockedVersionId: version.id,
            lockedReason: `Client approved v${version.versionNumber} (${clientLabel})`,
          },
        }),
        ...(data.comment?.trim()
          ? [db.versionComment.create({
              data: {
                versionId: version.id,
                authorType: 'EMPLOYEE',
                authorId: user.userId,
                authorName: user.name,
                timecode: data.timecode ?? null,
                body: data.comment.trim(),
                onBehalfOfClient: true,
                recordedByName: clientLabel,
              },
            })]
          : [db.versionComment.create({
              data: {
                versionId: version.id,
                authorType: 'EMPLOYEE',
                authorId: user.userId,
                authorName: user.name,
                timecode: data.timecode ?? null,
                body: 'Client approved this version.',
                onBehalfOfClient: true,
                recordedByName: clientLabel,
              },
            })]),
      ])
    }

    await audit({ userType: 'EMPLOYEE', userId: user.userId, name: user.name }, 'CLIENT_FEEDBACK_RECORDED', 'VideoDeliverable', id,
      `Client approval recorded on behalf of ${clientLabel} — ${label} (locked v${version?.versionNumber ?? '?'})`)
    return json({ ok: true, decision: 'APPROVED', lockedVersionId: version?.id ?? null })
  }

  if (data.decision === 'REVISION_REQUESTED') {
    if (deliverable.status !== 'CLIENT_REVIEW') {
      return jsonError(`Client revision requests can only be recorded while in CLIENT_REVIEW (current status: ${deliverable.status})`, 422)
    }
    const result = await runTransition({
      deliverableId: id,
      to: 'CLIENT_REVISION' as DeliverableStatus,
      user: { userId: user.userId, name: user.name, roles: user.roles },
      reason: data.comment?.trim() || `Client changes recorded by ${user.name}`,
    })
    if (!result.ok) return jsonError(result.error, result.status)

    if (version) {
      await db.$transaction([
        db.videoVersion.update({
          where: { id: version.id },
          data: { reviewStatus: 'CLIENT_REJECTED' },
        }),
        db.versionComment.create({
          data: {
            versionId: version.id,
            authorType: 'EMPLOYEE',
            authorId: user.userId,
            authorName: user.name,
            timecode: data.timecode ?? null,
            body: data.comment?.trim() || 'Client requested changes.',
            onBehalfOfClient: true,
            recordedByName: clientLabel,
          },
        }),
      ])
    }

    await audit({ userType: 'EMPLOYEE', userId: user.userId, name: user.name }, 'CLIENT_FEEDBACK_RECORDED', 'VideoDeliverable', id,
      `Client revision request recorded on behalf of ${clientLabel} — ${label}`)
    return json({ ok: true, decision: 'REVISION_REQUESTED' })
  }

  // COMMENT only — no stage change
  if (version && data.comment?.trim()) {
    await db.versionComment.create({
      data: {
        versionId: version.id,
        authorType: 'EMPLOYEE',
        authorId: user.userId,
        authorName: user.name,
        timecode: data.timecode ?? null,
        body: data.comment.trim(),
        onBehalfOfClient: true,
        recordedByName: clientLabel,
      },
    })
  }
  await audit({ userType: 'EMPLOYEE', userId: user.userId, name: user.name }, 'CLIENT_FEEDBACK_RECORDED', 'VideoDeliverable', id,
    `Client comment recorded on behalf of ${clientLabel} — ${label}`)
  return json({ ok: true, decision: 'COMMENT' })
}
