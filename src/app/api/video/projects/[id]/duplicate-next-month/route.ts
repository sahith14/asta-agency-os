import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { requireStaff, audit, notify, makeReference, json, jsonError } from '@/lib/auth'
import { can } from '@/lib/rbac'

/**
 * POST /api/video/projects/[id]/duplicate-next-month
 *
 * Clones a monthly video plan into the FOLLOWING month: a brand-new Project +
 * VideoProject (periodStart + 1 month, periodLabel recomputed — e.g. "January
 * 2027"), carrying over the client, the package snapshot, the monthly team and
 * the same number of numbered deliverables, each starting fresh at IDEA.
 * Progress, versions, briefs and comments of the source month are never copied.
 *
 * Permission: projects.manage (managers). Audit + notify the new team.
 */

function firstOfNextMonth(base: Date): Date {
  return new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 1))
}

function monthLabel(d: Date): string {
  return d.toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  if (!can(user, 'projects.manage')) return jsonError('You do not have permission to manage monthly plans', 403)
  const { id } = await ctx.params

  const source = await db.project.findUnique({
    where: { id },
    include: { videoProject: true, client: { select: { id: true, name: true } } },
  })
  if (!source) return jsonError('Project not found', 404)
  if (source.serviceType !== 'VIDEO_PRODUCTION' || !source.videoProject) {
    return jsonError('This project is not a monthly video plan', 422)
  }
  const vp = source.videoProject

  // Following month anchors on the plan's own periodStart (fallbacks keep the
  // duplicate predictable when a plan was created without one).
  const anchor = vp.periodStart ?? source.startDate ?? new Date()
  const nextStart = firstOfNextMonth(anchor)
  const newLabel = monthLabel(nextStart)

  // Package snapshot (template included) — later package edits never rewrite it
  let template: Array<{ title?: string; category?: string; platform?: string; aspectRatio?: string; durationSec?: number }> = []
  if (vp.packageId) {
    const pkg = await db.videoPackage.findUnique({ where: { id: vp.packageId } })
    if (pkg?.deliverableTemplate) {
      try {
        const parsed = JSON.parse(pkg.deliverableTemplate)
        if (Array.isArray(parsed)) template = parsed
      } catch { /* malformed template — fall back to plain numbered videos */ }
    }
  }

  // Plan name: swap the old period label if present, otherwise append the new one
  const oldLabel = vp.periodLabel
  const newName = oldLabel && source.name.includes(oldLabel)
    ? source.name.replace(oldLabel, newLabel)
    : `${source.name} — ${newLabel}`

  const created = await db.$transaction(async (tx) => {
    const project = await tx.project.create({
      data: {
        reference: makeReference('VP'),
        name: newName,
        serviceType: 'VIDEO_PRODUCTION',
        clientId: source.clientId,
        managerId: source.managerId,
        priority: source.priority,
        status: 'DISCOVERY',
        brief: source.brief,
        notes: source.notes,
        startDate: nextStart,
        targetDate: null,
        agreedPrice: source.agreedPrice,
        budget: source.budget,
      },
    })
    const videoProject = await tx.videoProject.create({
      data: {
        projectId: project.id,
        businessCategory: vp.businessCategory,
        creativeDirection: vp.creativeDirection,
        campaignObjective: vp.campaignObjective,
        targetAudience: vp.targetAudience,
        distributionPlatforms: vp.distributionPlatforms,
        targetFormats: vp.targetFormats,
        shootLocations: vp.shootLocations,
        packageId: vp.packageId,
        packageNameSnapshot: vp.packageNameSnapshot,
        agreedVideoCount: vp.agreedVideoCount,
        revisionAllowance: vp.revisionAllowance,
        contractNotes: vp.contractNotes,
        clientVisibleNotes: vp.clientVisibleNotes,
        periodLabel: newLabel,
        periodStart: nextStart,
        duplicatedFromId: vp.id,
        contentManagerId: vp.contentManagerId,
        leadDopId: vp.leadDopId,
        leadEditorId: vp.leadEditorId,
        socialManagerId: vp.socialManagerId,
      },
    })
    // The same number of numbered deliverables, each entering the pipeline at
    // IDEA with the plan's lead crew pre-assigned (mirrors /api/projects POST)
    for (let i = 0; i < vp.agreedVideoCount; i++) {
      const t = template[i] ?? {}
      await tx.videoDeliverable.create({
        data: {
          reference: makeReference('VD'),
          projectId: project.id,
          videoProjectId: videoProject.id,
          number: i + 1,
          title: t.title ?? `Video ${String(i + 1).padStart(2, '0')}`,
          category: (t.category as 'OTHER' | undefined) ?? 'OTHER',
          targetPlatform: t.platform ?? null,
          aspectRatio: t.aspectRatio ?? null,
          targetDurationSec: t.durationSec ?? null,
          revisionAllowance: vp.revisionAllowance,
          dopId: vp.leadDopId ?? null,
          editorId: vp.leadEditorId ?? null,
          socialManagerId: vp.socialManagerId ?? null,
          status: 'IDEA',
        },
      })
    }
    return { project, videoProject }
  })

  await audit(
    { userType: 'EMPLOYEE', userId: user.userId, name: user.name },
    'PROJECT_DUPLICATED', 'Project', created.project.id,
    `Duplicated monthly plan ${source.name} (${source.reference}${vp.periodLabel ? ` — ${vp.periodLabel}` : ''}) into ${created.project.name} (${created.project.reference}, ${newLabel}, ${vp.agreedVideoCount} videos)`,
    { sourceProjectId: source.id, sourceVideoProjectId: vp.id },
  )

  // Notify the new month's team (self-actions are skipped by notify dedup logic
  // only for identical events — check actor explicitly like the projects POST)
  if (source.managerId && source.managerId !== user.userId) {
    await notify('EMPLOYEE', source.managerId, 'PROJECT_ASSIGNED', `You are the project manager for ${created.project.name}`, undefined, `/app/video/projects/${created.project.id}`)
  }
  const team = [vp.contentManagerId, vp.leadDopId, vp.leadEditorId, vp.socialManagerId].filter(Boolean) as string[]
  for (const memberId of team) {
    if (memberId !== user.userId) {
      await notify('EMPLOYEE', memberId, 'PROJECT_TEAM_ASSIGNED', `You are on the production team for ${created.project.name}`, undefined, `/app/video/projects/${created.project.id}`)
    }
  }

  return json({ project: created.project, videoProject: created.videoProject, periodLabel: newLabel }, 201)
}
