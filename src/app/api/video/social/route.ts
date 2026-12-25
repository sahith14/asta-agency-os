import { NextRequest } from 'next/server'
import { DeliverableStatus } from '@prisma/client'
import { db } from '@/lib/db'
import { requireStaff, json, jsonError, type AuthUser } from '@/lib/auth'
import { can, isGlobalReader } from '@/lib/rbac'

/**
 * GET /api/video/social — the social media team's work queue.
 *
 * Every video that has passed QC (QC_APPROVED onwards, until PUBLISHED) with
 * the client name, the assigned social manager, the social content row and
 * the latest brief title for context.
 *
 * Permission: staff holding the 'social.manage' capability (social team) OR
 * global reader roles (leadership / management / leads / finance).
 */
const QUEUE_STAGES: DeliverableStatus[] = ['QC_APPROVED', 'SOCIAL_PREP', 'CLIENT_REVIEW', 'CLIENT_REVISION', 'CLIENT_APPROVED', 'SCHEDULED', 'PUBLISHED']

/** Order the queue by pipeline progress (work to do first), then plan/number. */
const STAGE_RANK: Record<string, number> = {
  QC_APPROVED: 0,
  SOCIAL_PREP: 1,
  CLIENT_REVIEW: 2,
  CLIENT_REVISION: 3,
  CLIENT_APPROVED: 4,
  SCHEDULED: 5,
  PUBLISHED: 6,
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

export async function GET(req: NextRequest) {
  const { user, error } = await requireStaff(req)
  if (error) return error

  const allowed = can(user, 'social.manage') || user.roles.some(r => isGlobalReader(r))
  if (!allowed) return jsonError('You do not have permission to view the social queue', 403)

  const deliverables = await db.videoDeliverable.findMany({
    where: { status: { in: QUEUE_STAGES } },
    include: {
      project: { select: { id: true, name: true, reference: true, client: { select: { id: true, name: true } } } },
      videoProject: { select: { id: true, periodLabel: true } },
      socialManager: { select: { id: true, name: true } },
      socialContent: true,
      briefVersions: { orderBy: { versionNumber: 'desc' }, take: 1, select: { content: true } },
      versions: {
        orderBy: { versionNumber: 'desc' },
        take: 1,
        select: { id: true, versionNumber: true, previewReference: true, reviewStatus: true },
      },
      _count: { select: { versions: true } },
    },
    orderBy: [{ videoProjectId: 'asc' }, { number: 'asc' }],
  })

  const queue = deliverables
    .map(d => ({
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
      latestVersion: d.versions[0] ?? null,
    }))
    .sort((a, b) => (STAGE_RANK[a.status] ?? 99) - (STAGE_RANK[b.status] ?? 99) || String(a.videoProject.id).localeCompare(String(b.videoProject.id)) || a.number - b.number)

  return json({ queue })
}
