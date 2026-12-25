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
 *
 * There is no client portal: the Project Manager (or an authorised account /
 * client manager) collects the client's decision externally and records it
 * here. The recording is audited as an employee action, timestamped comments
 * are attached to the video version, and APPROVED / REVISION_REQUESTED
 * decisions run the same pipeline transitions the portal used to trigger.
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
      versions: { orderBy: { versionNumber: 'desc' }, take: 1 },
      project: { select: { id: true, name: true, managerId: true, client: { select: { name: true } } } },
    },
  })
  if (!deliverable) return jsonError('Deliverable not found', 404)

  const version = deliverable.versions[0]
  if (!version && data.decision !== 'COMMENT') return jsonError('This video has no versions to review yet', 400)

  // Record the timestamped feedback on the version thread, clearly marked as
  // client feedback recorded by the employee.
  if (version && (data.comment || data.decision !== 'COMMENT')) {
    const body = data.decision === 'APPROVED'
      ? (data.comment?.trim() || 'Client approved this version.')
      : data.decision === 'REVISION_REQUESTED'
        ? (data.comment?.trim() || 'Client requested changes.')
        : (data.comment?.trim() || '')
    if (body) {
      await db.versionComment.create({
        data: {
          versionId: version.id,
          authorType: 'EMPLOYEE',
          authorId: user.userId,
          authorName: user.name,
          timecode: data.timecode ?? null,
          body,
          onBehalfOfClient: true,
          recordedByName: data.clientContact?.trim() || deliverable.project.client.name,
        },
      })
    }
  }

  const label = `Video ${String(deliverable.number).padStart(2, '0')} — ${deliverable.title}`

  if (data.decision === 'APPROVED') {
    if (version) {
      await db.videoVersion.update({ where: { id: version.id }, data: { reviewStatus: 'APPROVED' } })
    }
    if (deliverable.status === 'CLIENT_REVIEW') {
      const result = await runTransition({
        deliverableId: id,
        to: 'CLIENT_APPROVED' as DeliverableStatus,
        user: { userId: user.userId, name: user.name, roles: user.roles },
        reason: `Client approval recorded by ${user.name}${data.clientContact ? ` (client contact: ${data.clientContact})` : ''}`,
      })
      if (!result.ok) return jsonError(result.error, result.status)
    }
    await audit({ userType: 'EMPLOYEE', userId: user.userId, name: user.name }, 'CLIENT_FEEDBACK_RECORDED', 'VideoDeliverable', id,
      `Client approval recorded on behalf of ${data.clientContact?.trim() || deliverable.project.client.name} — ${label}`)
    return json({ ok: true, decision: 'APPROVED' })
  }

  if (data.decision === 'REVISION_REQUESTED') {
    if (version) {
      await db.videoVersion.update({ where: { id: version.id }, data: { reviewStatus: 'CLIENT_REJECTED' } })
    }
    if (deliverable.status === 'CLIENT_REVIEW') {
      const result = await runTransition({
        deliverableId: id,
        to: 'CLIENT_REVISION' as DeliverableStatus,
        user: { userId: user.userId, name: user.name, roles: user.roles },
        reason: data.comment?.trim() || `Client changes recorded by ${user.name}`,
      })
      if (!result.ok) return jsonError(result.error, result.status)
    }
    await audit({ userType: 'EMPLOYEE', userId: user.userId, name: user.name }, 'CLIENT_FEEDBACK_RECORDED', 'VideoDeliverable', id,
      `Client revision request recorded on behalf of ${data.clientContact?.trim() || deliverable.project.client.name} — ${label}`)
    return json({ ok: true, decision: 'REVISION_REQUESTED' })
  }

  // COMMENT only — no stage change
  await audit({ userType: 'EMPLOYEE', userId: user.userId, name: user.name }, 'CLIENT_FEEDBACK_RECORDED', 'VideoDeliverable', id,
    `Client comment recorded on behalf of ${data.clientContact?.trim() || deliverable.project.client.name} — ${label}`)
  return json({ ok: true, decision: 'COMMENT' })
}
