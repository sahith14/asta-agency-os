import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { requireStaff, json } from '@/lib/auth'
import { anyGlobalReader } from '@/lib/rbac'

// The full 22-stage pipeline (+ CANCELLED) — see src/lib/pipeline.ts.
const ALL_STAGES = [
  'IDEA', 'WRITING', 'CONTENT_REVIEW', 'CONTENT_APPROVED', 'READY_PRODUCTION',
  'SHOOT_SCHEDULED', 'SHOOTING', 'FOOTAGE_UPLOADING', 'FOOTAGE_READY',
  'EDITING_QUEUE', 'EDITING', 'INTERNAL_REVIEW', 'EDITING_CORRECTIONS',
  'QC_APPROVED', 'SOCIAL_PREP', 'CLIENT_REVIEW', 'CLIENT_REVISION',
  'CLIENT_APPROVED', 'SCHEDULED', 'PUBLISHED', 'DELIVERED', 'ARCHIVED',
  'CANCELLED',
] as const
const DONE_STAGES = ['CLIENT_APPROVED', 'SCHEDULED', 'PUBLISHED', 'DELIVERED', 'ARCHIVED'] as const
const IN_PRODUCTION_STAGES = [
  'IDEA', 'WRITING', 'CONTENT_REVIEW', 'CONTENT_APPROVED', 'READY_PRODUCTION',
  'SHOOT_SCHEDULED', 'SHOOTING', 'FOOTAGE_UPLOADING', 'FOOTAGE_READY',
  'EDITING_QUEUE', 'EDITING', 'INTERNAL_REVIEW', 'EDITING_CORRECTIONS',
  'QC_APPROVED', 'SOCIAL_PREP',
] as const
const AWAITING_CLIENT_STAGES = ['CLIENT_REVIEW', 'CLIENT_REVISION'] as const
const POST_SHOOT_STAGES = [
  'FOOTAGE_READY', 'EDITING_QUEUE', 'EDITING', 'INTERNAL_REVIEW',
  'EDITING_CORRECTIONS', 'QC_APPROVED', 'SOCIAL_PREP',
] as const
const MISSING_FOOTAGE_STAGES = ['SHOOTING', 'FOOTAGE_UPLOADING'] as const

const FOOTAGE_STALE_DAYS = 3
const SHOOT_HORIZON_DAYS = 14

// GET /api/video/dashboard — production funnel, plan progress, shoot schedule,
// missing footage and overdue edits. All counts are real DB aggregates scoped
// to the caller (global readers see every active project; delivery roles see
// only the projects they are assigned to).
export async function GET(req: NextRequest) {
  const { user, error } = await requireStaff(req)
  if (error) return error

  // Assigned-only scope mirrors the project list
  let projectIdFilter: { in: string[] } | undefined = undefined
  if (!anyGlobalReader(user.roles)) {
    const projects = await db.project.findMany({
      where: {
        serviceType: 'VIDEO_PRODUCTION',
        OR: [
          { managerId: user.userId },
          { deliverables: { some: { OR: [{ editorId: user.userId }, { videographerId: user.userId }, { writerId: user.userId }, { dopId: user.userId }, { qcReviewerId: user.userId }, { socialManagerId: user.userId }, { photographerId: user.userId }] } } },
          { shoots: { some: { assignments: { some: { employeeId: user.userId } } } } },
          { tasks: { some: { assigneeId: user.userId } } },
        ],
      },
      select: { id: true },
    })
    projectIdFilter = { in: projects.map(p => p.id) }
  }

  const now = new Date()
  // Deliverables live on ACTIVE projects only — completed/archived plans drop
  // off the live funnel.
  const activeProject = {
    isArchived: false,
    status: { in: ['DISCOVERY', 'IN_PROGRESS', 'REVIEW'] as ('DISCOVERY' | 'IN_PROGRESS' | 'REVIEW')[] },
    ...(projectIdFilter ? { id: projectIdFilter } : {}),
  }
  const where = { project: activeProject }

  const [statusGroups, contracted, overdue, upcomingShoots, activeProjects, awaitingInternal, awaitingClient, recentDeliverables, plans, missingFootage, overdueEdits] = await Promise.all([
    db.videoDeliverable.groupBy({ by: ['status'], _count: { _all: true }, where }),
    db.videoDeliverable.count({ where: { ...where, status: { not: 'CANCELLED' } } }),
    db.videoDeliverable.count({ where: { ...where, status: { notIn: ['DELIVERED', 'ARCHIVED', 'CANCELLED'] }, deadline: { lt: now } } }),
    db.shootSession.findMany({
      where: {
        status: { in: ['PLANNED', 'SCHEDULED'] },
        date: {
          gte: new Date(now.getTime() - 86400000),
          lte: new Date(now.getTime() + SHOOT_HORIZON_DAYS * 86400000),
        },
        ...(projectIdFilter ? { projectId: projectIdFilter } : {}),
      },
      include: { project: { select: { id: true, name: true, reference: true } } },
      orderBy: { date: 'asc' },
      take: 10,
    }),
    db.project.count({ where: { serviceType: 'VIDEO_PRODUCTION', ...activeProject } }),
    db.videoDeliverable.count({ where: { ...where, status: 'INTERNAL_REVIEW' } }),
    db.videoDeliverable.count({ where: { ...where, status: { in: [...AWAITING_CLIENT_STAGES] } } }),
    db.videoDeliverable.findMany({
      where: { ...where, status: { not: 'CANCELLED' } },
      include: { project: { select: { name: true, reference: true } } },
      orderBy: { updatedAt: 'desc' },
      take: 8,
    }),
    // ── Per-monthly-plan progress (agreed count vs stage buckets) ──
    db.videoProject.findMany({
      where: { project: activeProject },
      select: {
        id: true, agreedVideoCount: true, periodLabel: true, periodStart: true,
        project: {
          select: { id: true, name: true, reference: true, client: { select: { name: true } } },
        },
        deliverables: { select: { status: true } },
      },
      orderBy: [{ periodStart: 'desc' }, { createdAt: 'desc' }],
      take: 12,
    }),
    // ── Missing footage: shot/uploading but stuck for FOOTAGE_STALE_DAYS ──
    db.videoDeliverable.findMany({
      where: { ...where, status: { in: [...MISSING_FOOTAGE_STAGES] }, updatedAt: { lt: new Date(now.getTime() - FOOTAGE_STALE_DAYS * 86400000) } },
      include: { project: { select: { name: true, client: { select: { name: true } } } } },
      orderBy: { updatedAt: 'asc' },
      take: 10,
    }),
    // ── Overdue edits: past deadline, still in the post-production chain ──
    db.videoDeliverable.findMany({
      where: { ...where, status: { in: [...POST_SHOOT_STAGES] }, deadline: { lt: now } },
      include: {
        project: { select: { name: true, client: { select: { name: true } } } },
        editor: { select: { name: true } },
      },
      orderBy: { deadline: 'asc' },
      take: 10,
    }),
  ])

  // Zero-filled counts for every stage — the funnel renders a stable shape.
  const stageCounts: Record<string, number> = {}
  for (const stage of ALL_STAGES) stageCounts[stage] = 0
  for (const g of statusGroups) stageCounts[g.status] = g._count._all

  const delivered = stageCounts['DELIVERED'] ?? 0
  const cancelled = stageCounts['CANCELLED'] ?? 0
  const completion = contracted > 0 ? Math.round((delivered / contracted) * 100) : null

  return json({
    totals: {
      contracted,
      delivered,
      cancelled,
      remaining: Math.max(0, contracted - delivered),
      overdue,
      completion, // null => meaningful zero state
      activeProjects,
      awaitingInternalReview: awaitingInternal,
      awaitingClientReview: awaitingClient,
    },
    stageCounts,
    upcomingShoots,
    recentDeliverables,
    planProgress: plans.map(p => {
      const buckets = { done: 0, inProduction: 0, awaitingClient: 0, cancelled: 0 }
      for (const d of p.deliverables) {
        if ((DONE_STAGES as readonly string[]).includes(d.status)) buckets.done += 1
        else if ((AWAITING_CLIENT_STAGES as readonly string[]).includes(d.status)) buckets.awaitingClient += 1
        else if (d.status === 'CANCELLED') buckets.cancelled += 1
        else buckets.inProduction += 1
      }
      return {
        id: p.id,
        projectId: p.project.id,
        projectName: p.project.name,
        projectReference: p.project.reference,
        client: p.project.client.name,
        periodLabel: p.periodLabel,
        periodStart: p.periodStart,
        agreed: p.agreedVideoCount,
        total: p.deliverables.length,
        ...buckets,
      }
    }),
    missingFootage: missingFootage.map(d => ({
      id: d.id,
      title: d.title,
      reference: d.reference,
      status: d.status,
      updatedAt: d.updatedAt,
      deadline: d.deadline,
      projectName: d.project.name,
      clientName: d.project.client.name,
    })),
    overdueEdits: overdueEdits.map(d => ({
      id: d.id,
      title: d.title,
      reference: d.reference,
      status: d.status,
      deadline: d.deadline,
      editorName: d.editor?.name ?? null,
      projectName: d.project.name,
      clientName: d.project.client.name,
    })),
  })
}
