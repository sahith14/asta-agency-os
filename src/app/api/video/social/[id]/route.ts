import { NextRequest } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireStaff, audit, json, jsonError, type AuthUser } from '@/lib/auth'
import { can, isGlobalReader, parseBody } from '@/lib/rbac'
import { runTransition } from '@/lib/pipeline'
import { PIPELINE_STAGE_LABELS } from '@/lib/constants'

/**
 * /api/video/social/[id] — id is the DELIVERABLE id.
 *
 *  GET    one deliverable from the social workspace view (copy, versions,
 *         recent timeline) for the caption editor.
 *  PATCH   upsert the SocialContent fields (creates the row when missing;
 *          AWAITING_COPY → COPY_IN_PROGRESS on first save).
 *  POST   workflow actions — each performs the SocialContent status write AND
 *         the pipeline stage move via runTransition (so notifications fire):
 *           { action: 'submit_for_client_review' }
 *           { action: 'schedule', when }
 *           { action: 'publish', url }
 *
 * Permission: social team ('social.manage' capability) for everything, plus
 * manager roles (which are global readers and may record moves themselves).
 */

// Matches the engine's MANAGERS shorthand — the roles permitted on the
// SOCIAL_PREP/CLIENT_APPROVED/SCHEDULED transitions the actions perform.
const PIPELINE_MANAGERS = ['OWNER', 'OPERATIONS_MANAGER', 'AGENCY_ADMIN', 'ACCOUNT_MANAGER', 'CLIENT_MANAGER', 'PROJECT_MANAGER', 'CLIENT_SUCCESS_MANAGER', 'CREATIVE_DIRECTOR', 'CONTENT_MANAGER', 'POST_SUPERVISOR']

type StaffUser = AuthUser

function canRead(user: StaffUser): boolean {
  return can(user, 'social.manage') || user.roles.some(r => isGlobalReader(r))
}

function canWrite(user: StaffUser): boolean {
  return can(user, 'social.manage') || user.roles.some(r => PIPELINE_MANAGERS.includes(r))
}

/** Safely read the title out of the latest CreativeBriefVersion content JSON. */
function briefTitleOf(content: string | null): string | null {
  if (!content) return null
  try {
    const parsed = JSON.parse(content) as { title?: unknown }
    if (typeof parsed.title === 'string' && parsed.title.trim()) return parsed.title.trim()
    return null
  } catch {
    return null
  }
}

function transitionUser(user: StaffUser): { userId: string; name: string; roles: string[] } {
  return { userId: user.userId, name: user.name, roles: user.roles }
}

// ── GET one ─────────────────────────────────────────────────

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  if (!canRead(user)) return jsonError('You do not have permission to view this social workspace item', 403)
  const { id } = await ctx.params

  const d = await db.videoDeliverable.findUnique({
    where: { id },
    include: {
      project: { select: { id: true, name: true, reference: true, client: { select: { id: true, name: true } } } },
      videoProject: { select: { id: true, periodLabel: true } },
      socialManager: { select: { id: true, name: true } },
      socialContent: true,
      briefVersions: { orderBy: { versionNumber: 'desc' }, take: 1, select: { content: true } },
      versions: {
        orderBy: { versionNumber: 'desc' },
        take: 5,
        select: { id: true, versionNumber: true, previewReference: true, reviewStatus: true, approvedAt: true, createdAt: true },
      },
      statusHistory: { orderBy: { createdAt: 'desc' }, take: 12 },
      _count: { select: { versions: true } },
    },
  })
  if (!d) return jsonError('Deliverable not found', 404)

  return json({
    deliverable: {
      id: d.id,
      reference: d.reference,
      number: d.number,
      title: d.title,
      status: d.status,
      priority: d.priority,
      deadline: d.deadline,
      targetPlatform: d.targetPlatform,
      aspectRatio: d.aspectRatio,
      revisionCount: d.revisionCount,
      revisionAllowance: d.revisionAllowance,
      updatedAt: d.updatedAt,
      project: d.project,
      videoProject: d.videoProject,
      socialManager: d.socialManager,
      socialContent: d.socialContent,
      briefTitle: briefTitleOf(d.briefVersions[0]?.content ?? null) ?? d.title,
      versionsCount: d._count.versions,
      versions: d.versions,
      statusHistory: d.statusHistory,
    },
  })
}

// ── PATCH — upsert SocialContent fields ──────────────────────

const isoDate = z
  .string()
  .max(40)
  .refine(v => !Number.isNaN(Date.parse(v)), 'Invalid date')
  .nullable()

const patchSchema = z.object({
  instagramCaption: z.string().max(4000).optional(),
  youtubeDescription: z.string().max(4000).optional(),
  facebookCaption: z.string().max(4000).optional(),
  hashtags: z.string().max(4000).optional(),
  cta: z.string().max(4000).optional(),
  locationTags: z.string().max(4000).optional(),
  mentions: z.string().max(4000).optional(),
  thumbnailUrl: z.string().max(2000).optional(),
  suggestedPostDate: isoDate.optional(),
  suggestedPostTime: z
    .string()
    .max(10)
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:mm')
    .nullable()
    .optional(),
  campaignName: z.string().max(4000).optional(),
  platformNotes: z.string().max(4000).optional(),
})

const TEXT_FIELDS = ['instagramCaption', 'youtubeDescription', 'facebookCaption', 'hashtags', 'cta', 'locationTags', 'mentions', 'thumbnailUrl', 'campaignName', 'platformNotes'] as const

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  if (!canWrite(user)) return jsonError('Only the social team and managers may edit social copy', 403)
  const { id } = await ctx.params

  const d = await db.videoDeliverable.findUnique({ where: { id }, select: { id: true, title: true, reference: true } })
  if (!d) return jsonError('Deliverable not found', 404)

  const { data, error: vErr } = await parseBody(req, patchSchema)
  if (vErr) return vErr

  // Build the update: empty strings clear a field, absent keys stay untouched.
  const updateData: Record<string, unknown> = {}
  for (const k of TEXT_FIELDS) {
    const v = data[k]
    if (v === undefined) continue
    updateData[k] = v.trim() === '' ? null : v
  }
  if (data.suggestedPostTime !== undefined) updateData.suggestedPostTime = data.suggestedPostTime?.trim() === '' ? null : data.suggestedPostTime
  if (data.suggestedPostDate !== undefined) {
    const raw = data.suggestedPostDate?.trim() ?? ''
    updateData.suggestedPostDate = raw === '' ? null : new Date(raw)
  }

  const existing = await db.socialContent.findUnique({ where: { deliverableId: id } })
  let socialContent
  if (!existing) {
    socialContent = await db.socialContent.create({
      data: {
        deliverableId: id,
        ...updateData,
        status: 'COPY_IN_PROGRESS', // first save = copy work started
        preparedById: user.userId,
      },
    })
  } else {
    const next: Record<string, unknown> = { ...updateData }
    if (existing.status === 'AWAITING_COPY') next.status = 'COPY_IN_PROGRESS'
    if (!existing.preparedById) next.preparedById = user.userId
    socialContent = await db.socialContent.update({ where: { deliverableId: id }, data: next })
  }

  await audit(
    { userType: 'EMPLOYEE', userId: user.userId, name: user.name },
    'SOCIAL_CONTENT_SAVED',
    'SocialContent',
    socialContent.id,
    `Saved social copy for ${d.title} (${d.reference})`,
    { deliverableId: id, status: socialContent.status },
  )
  return json({ socialContent })
}

// ── POST — workflow actions ──────────────────────────────────

const actionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('submit_for_client_review') }),
  z.object({ action: z.literal('schedule'), when: z.string().min(8).max(40).refine(v => !Number.isNaN(Date.parse(v)), 'Invalid schedule date/time') }),
  z.object({ action: z.literal('publish'), url: z.string().min(8).max(2000).refine(v => /^https?:\/\/\S+$/i.test(v), 'Enter the published link (http/https)') }),
])

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

function formatWhen(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  if (!canWrite(user)) return jsonError('Only the social team and managers may perform social workflow actions', 403)
  const { id } = await ctx.params

  const { data, error: vErr } = await parseBody(req, actionSchema)
  if (vErr) return vErr

  const d = await db.videoDeliverable.findUnique({
    where: { id },
    select: { id: true, title: true, reference: true, status: true },
  })
  if (!d) return jsonError('Deliverable not found', 404)

  const existing = await db.socialContent.findUnique({ where: { deliverableId: id } })

  // Friendly stage pre-checks (runTransition re-validates authoritatively).
  if (data.action === 'submit_for_client_review' && d.status !== 'SOCIAL_PREP') {
    return jsonError(`Submissions for client review happen from Social Prep — this video is currently "${PIPELINE_STAGE_LABELS[d.status] ?? d.status}"`, 422)
  }
  if (data.action === 'schedule' && d.status !== 'CLIENT_APPROVED') {
    return jsonError(`Scheduling happens after client approval — this video is currently "${PIPELINE_STAGE_LABELS[d.status] ?? d.status}"`, 422)
  }
  if (data.action === 'publish' && d.status !== 'SCHEDULED') {
    return jsonError(`Publishing is recorded from the Scheduled stage — this video is currently "${PIPELINE_STAGE_LABELS[d.status] ?? d.status}"`, 422)
  }

  // ── submit_for_client_review ───────────────────────────────
  if (data.action === 'submit_for_client_review') {
    if (!existing) {
      return jsonError('Save the social copy first — there is nothing to submit for client review yet', 422)
    }
    const prevStatus = existing.status
    const socialContent = await db.socialContent.update({
      where: { deliverableId: id },
      data: { status: 'READY_CLIENT_REVIEW' },
    })
    const res = await runTransition({
      deliverableId: id,
      to: 'CLIENT_REVIEW',
      user: transitionUser(user),
      reason: 'Social copy ready for client review',
    })
    if (!res.ok) {
      await db.socialContent.update({ where: { deliverableId: id }, data: { status: prevStatus } }).catch(() => {})
      return jsonError(res.error, res.status)
    }
    return json({ deliverable: res.deliverable, socialContent })
  }

  // ── schedule ───────────────────────────────────────────────
  if (data.action === 'schedule') {
    const whenDate = new Date(data.when)
    const hhmm = `${pad(whenDate.getHours())}:${pad(whenDate.getMinutes())}`
    const fields: Record<string, unknown> = {
      status: 'SCHEDULED',
      suggestedPostDate: whenDate,
      suggestedPostTime: hhmm,
    }
    let socialContent
    if (existing) {
      socialContent = await db.socialContent.update({
        where: { deliverableId: id },
        data: { ...fields, ...(existing.preparedById ? {} : { preparedById: user.userId }) },
      })
    } else {
      socialContent = await db.socialContent.create({
        data: { deliverableId: id, ...fields, preparedById: user.userId },
      })
    }
    const res = await runTransition({
      deliverableId: id,
      to: 'SCHEDULED',
      user: transitionUser(user),
      reason: `Scheduled for ${formatWhen(whenDate)}`,
    })
    if (!res.ok) {
      // Roll the SocialContent row back to its pre-action state.
      await db.socialContent
        .update({
          where: { deliverableId: id },
          data: existing
            ? { status: existing.status, suggestedPostDate: existing.suggestedPostDate, suggestedPostTime: existing.suggestedPostTime }
            : { status: 'AWAITING_COPY', suggestedPostDate: null, suggestedPostTime: null, preparedById: null },
        })
        .catch(() => {})
      return jsonError(res.error, res.status)
    }
    return json({ deliverable: res.deliverable, socialContent })
  }

  // ── publish (manual record — no automatic platform integration) ──
  const now = new Date()
  const fields: Record<string, unknown> = {
    status: 'PUBLISHED',
    publishedUrl: data.url,
    publishedAt: now,
  }
  let socialContent
  if (existing) {
    socialContent = await db.socialContent.update({
      where: { deliverableId: id },
      data: { ...fields, ...(existing.preparedById ? {} : { preparedById: user.userId }) },
    })
  } else {
    socialContent = await db.socialContent.create({
      data: { deliverableId: id, ...fields, preparedById: user.userId },
    })
  }
  const res = await runTransition({
    deliverableId: id,
    to: 'PUBLISHED',
    user: transitionUser(user),
    reason: `Published at ${data.url}`,
  })
  if (!res.ok) {
    await db.socialContent
      .update({
        where: { deliverableId: id },
        data: existing
          ? { status: existing.status, publishedUrl: existing.publishedUrl, publishedAt: existing.publishedAt }
          : { status: 'AWAITING_COPY', publishedUrl: null, publishedAt: null, preparedById: null },
      })
      .catch(() => {})
    return jsonError(res.error, res.status)
  }
  return json({ deliverable: res.deliverable, socialContent })
}
