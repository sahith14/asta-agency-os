import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { requireStaff, json, jsonError } from '@/lib/auth'
import { DeliverableStatus } from '@prisma/client'

// QC decision authority — mirrors the pipeline engine's REVIEWERS gate. These
// roles see the full QC queue; other staff see only their own assignments.
const QC_DECISION_ROLES = [
  'QC_REVIEWER', 'POST_SUPERVISOR', 'LEAD_VIDEO_EDITOR', 'CREATIVE_DIRECTOR',
  'OWNER', 'OPERATIONS_MANAGER', 'AGENCY_ADMIN', 'CONTENT_MANAGER',
]

const CREW_OR_FIELDS = ['editorId', 'writerId', 'dopId', 'photographerId', 'videographerId', 'qcReviewerId', 'socialManagerId'] as const

/**
 * GET /api/video/versions?status=INTERNAL_REVIEW — the QC review queue:
 * deliverables at the given review stage with their latest version, crew and
 * counts. The deliverables list API is assignment-scoped for pure QC
 * reviewers / lead editors, so this endpoint is the authoritative queue for
 * QC-capable roles.
 */
export async function GET(req: NextRequest) {
  const { user, error } = await requireStaff(req)
  if (error) return error

  const url = new URL(req.url)
  const statusParam = url.searchParams.get('status') ?? 'INTERNAL_REVIEW'
  if (!['INTERNAL_REVIEW', 'EDITING_CORRECTIONS'].includes(statusParam)) {
    return jsonError('Unsupported queue stage — use INTERNAL_REVIEW or EDITING_CORRECTIONS', 400)
  }

  const qcCapable = user.roles.some(r => QC_DECISION_ROLES.includes(r))
  const where: Record<string, unknown> = {
    status: statusParam as DeliverableStatus,
    ...(qcCapable ? {} : { OR: CREW_OR_FIELDS.map(f => ({ [f]: user.userId })) }),
  }

  const deliverables = await db.videoDeliverable.findMany({
    where,
    include: {
      project: { select: { id: true, name: true, reference: true, client: { select: { id: true, name: true } } } },
      editor: { select: { id: true, name: true } },
      qcReviewer: { select: { id: true, name: true } },
      versions: { orderBy: { versionNumber: 'desc' }, take: 1 },
      _count: { select: { versions: true } },
    },
    orderBy: [{ deadline: 'asc' }, { priority: 'desc' }],
    take: 100,
  })

  const queue = deliverables.map(d => {
    const latest = d.versions[0] ?? null
    return {
      id: d.id,
      reference: d.reference,
      number: d.number,
      title: d.title,
      status: d.status,
      priority: d.priority,
      deadline: d.deadline,
      updatedAt: d.updatedAt,
      revisionCount: d.revisionCount,
      revisionAllowance: d.revisionAllowance,
      project: d.project,
      editor: d.editor,
      qcReviewer: d.qcReviewer,
      currentVersion: latest
        ? {
            id: latest.id,
            versionNumber: latest.versionNumber,
            reviewStatus: latest.reviewStatus,
            previewReference: latest.previewReference,
            changeSummary: latest.changeSummary,
            uploadedByName: latest.uploadedByName,
            createdAt: latest.createdAt,
          }
        : null,
      versionCount: d._count.versions,
    }
  })

  return json({ queue })
}
