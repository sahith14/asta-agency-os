import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { requireStaff, json } from '@/lib/auth'
import { isGlobalReader } from '@/lib/rbac-shared'

// GET /api/video/editing-queue — the editing department's work queue:
// footage received (EDITING_QUEUE), in progress (EDITING), internal review
// and corrections (EDITING_CORRECTIONS).
export async function GET(req: NextRequest) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  const url = new URL(req.url)
  const status = url.searchParams.get('status')

  const globalReader = user.roles.some(r => isGlobalReader(r))
  const editorFilter = globalReader
    ? {}
    : { OR: [{ editorId: user.userId }, { dopId: user.userId }, { videographerId: user.userId }] }

  const ACTIVE = ['FOOTAGE_READY', 'EDITING_QUEUE', 'EDITING', 'INTERNAL_REVIEW', 'EDITING_CORRECTIONS'] as const
  if (status && !(ACTIVE as readonly string[]).includes(status)) {
    return json({ error: `Invalid editing-queue status: ${status}` }, 400)
  }
  const statusFilter = status
    ? { status: status as (typeof ACTIVE)[number] }
    : { status: { in: ACTIVE as unknown as (typeof ACTIVE)[number][] } }
  const where = { ...editorFilter, ...statusFilter }

  const deliverables = await db.videoDeliverable.findMany({
    where,
    include: {
      project: { select: { id: true, name: true, reference: true, client: { select: { name: true } } } },
      editor: { select: { id: true, name: true } },
      versions: { orderBy: { versionNumber: 'desc' }, take: 1 },
      _count: { select: { mediaAssets: true } },
    },
    orderBy: [{ deadline: 'asc' }, { priority: 'desc' }],
  })

  const queue = deliverables.map(d => ({
    id: d.id,
    reference: d.reference,
    number: d.number,
    title: d.title,
    status: d.status,
    priority: d.priority,
    project: d.project,
    deadline: d.deadline,
    editor: d.editor?.name ?? null,
    currentVersion: d.versions[0]?.versionNumber ?? 0,
    reviewStatus: d.versions[0]?.reviewStatus ?? null,
    revisionCount: d.revisionCount,
    revisionAllowance: d.revisionAllowance,
    blockers: d.blockers,
    waitingSince: d.status === 'FOOTAGE_READY' || d.status === 'EDITING_QUEUE' ? d.updatedAt : null,
  }))

  return json({ queue })
}
