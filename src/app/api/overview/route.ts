import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { requireStaff, json } from '@/lib/auth'
import { anyGlobalReader, can, isSuperAdmin } from '@/lib/rbac'
import { DEPARTMENT_LIST, ACTIVE_EDITING_STAGES } from '@/lib/constants'

// Pipeline stage sets (mirror the 22-stage pipeline in src/lib/pipeline.ts).
const IN_PRODUCTION_STAGES = [
  'IDEA', 'WRITING', 'CONTENT_REVIEW', 'CONTENT_APPROVED', 'READY_PRODUCTION',
  'SHOOT_SCHEDULED', 'SHOOTING', 'FOOTAGE_UPLOADING', 'FOOTAGE_READY',
  'EDITING_QUEUE', 'EDITING', 'INTERNAL_REVIEW', 'EDITING_CORRECTIONS',
  'QC_APPROVED', 'SOCIAL_PREP',
] as const
const AWAITING_CLIENT_STAGES = ['CLIENT_REVIEW', 'CLIENT_REVISION'] as const
const TERMINAL_STAGES = ['DELIVERED', 'ARCHIVED', 'CANCELLED'] as const

// GET /api/overview — staff dashboard aggregation, scoped by role.
// Founder/global readers see the whole agency; everyone else sees only the
// projects they are assigned to (manager, crew, editor, task assignee).
export async function GET(req: NextRequest) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  const globalReader = anyGlobalReader(user.roles)
  // Revenue aggregates on the overview are leadership-only (the finance team
  // manages invoice/payment records in the Finance module, not revenue cards).
  const financeVisible = isSuperAdmin(user)

  const projectWhere = {
    isArchived: false,
    status: { in: ['DISCOVERY', 'IN_PROGRESS', 'REVIEW'] as ('DISCOVERY' | 'IN_PROGRESS' | 'REVIEW')[] },
    ...(globalReader ? {} : {
      OR: [
        { managerId: user.userId },
        { deliverables: { some: { OR: [{ editorId: user.userId }, { videographerId: user.userId }] } } },
        { shoots: { some: { assignments: { some: { employeeId: user.userId } } } } },
        { tasks: { some: { assigneeId: user.userId } } },
      ],
    }),
  }

  // Deliverables of the projects the user can see (all of them for global readers).
  const deliverableWhere = globalReader
    ? {}
    : { projectId: { in: (await db.project.findMany({ where: projectWhere, select: { id: true } })).map(p => p.id) } }

  const now = new Date()
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)

  // financeVisible is derived from can(user, 'finance.read') — after the founder-only
  // capability change this is true ONLY for the founder.
  const [projects, myTasks, upcomingShoots, upcomingMeetings, activeClients, openTasks, outstanding, myTaskCount,
    activeMonthlyPlans, videosInProduction, videosAwaitingClient, videosDeliveredMonth, overdueVideos,
    monthlyRevenueSum, activeRetainersSum, sentInvoices, appliedPayments, departmentEmployees, recentActivity] = await Promise.all([
    db.project.findMany({
      where: projectWhere,
      include: {
        client: { select: { name: true } },
        _count: { select: { tasks: true, deliverables: true, shoots: true } },
      },
      orderBy: { targetDate: 'asc' },
      take: 8,
    }),
    db.task.findMany({
      where: { assigneeId: user.userId, status: { in: ['TODO', 'IN_PROGRESS', 'BLOCKED'] } },
      include: { project: { select: { name: true } } },
      orderBy: [{ dueDate: 'asc' }, { priority: 'desc' }],
      take: 8,
    }),
    db.shootSession.findMany({
      where: {
        status: { in: ['PLANNED', 'SCHEDULED'] },
        date: { gte: new Date(now.getTime() - 86400000) },
        ...(globalReader ? {} : { assignments: { some: { employeeId: user.userId } } }),
      },
      include: { project: { select: { name: true } } },
      orderBy: { date: 'asc' },
      take: 5,
    }),
    db.meeting.findMany({
      where: { startAt: { gte: now } },
      include: { client: { select: { name: true } } },
      orderBy: { startAt: 'asc' },
      take: 5,
    }),
    db.client.count({ where: { isActive: true } }),
    globalReader
      ? db.task.count({ where: { status: { in: ['TODO', 'IN_PROGRESS', 'BLOCKED'] } } })
      : db.task.count({ where: { assigneeId: user.userId, status: { in: ['TODO', 'IN_PROGRESS', 'BLOCKED'] } } }),
    financeVisible
      ? db.invoice.aggregate({ where: { status: { in: ['SENT', 'OVERDUE'] } }, _sum: { amount: true } })
      : Promise.resolve({ _sum: { amount: null as number | null } }),
    db.task.count({ where: { assigneeId: user.userId, status: { in: ['TODO', 'IN_PROGRESS', 'BLOCKED'] } } }),
    // ── Video pipeline aggregates (scoped like the projects above) ──
    db.videoProject.count({ where: { project: projectWhere } }),
    db.videoDeliverable.count({ where: { ...deliverableWhere, status: { in: [...IN_PRODUCTION_STAGES] } } }),
    db.videoDeliverable.count({ where: { ...deliverableWhere, status: { in: [...AWAITING_CLIENT_STAGES] } } }),
    db.videoDeliverable.count({ where: { ...deliverableWhere, deliveredAt: { gte: monthStart } } }),
    db.videoDeliverable.count({ where: { ...deliverableWhere, status: { notIn: [...TERMINAL_STAGES] }, deadline: { lt: now } } }),
    // ── Finance (server-side capability gate — money figures stay internal) ──
    financeVisible
      ? db.project.aggregate({
          where: { ...projectWhere, serviceType: 'VIDEO_PRODUCTION', videoProject: { isNot: null } },
          _sum: { agreedPrice: true },
        })
      : Promise.resolve({ _sum: { agreedPrice: null as number | null } }),
    financeVisible
      ? db.project.aggregate({ where: projectWhere, _sum: { agreedPrice: true } })
      : Promise.resolve({ _sum: { agreedPrice: null as number | null } }),
    financeVisible
      ? db.invoice.findMany({ where: { status: { in: ['SENT', 'OVERDUE'] } }, select: { id: true, clientId: true, amount: true } })
      : Promise.resolve([]),
    financeVisible
      ? db.payment.findMany({ select: { clientId: true, amount: true, invoiceId: true } })
      : Promise.resolve([]),
    // ── Department performance (org-wide — global readers only) ──
    globalReader
      ? db.employee.findMany({
          where: { isActive: true },
          select: {
            department: true,
            _count: {
              select: {
                deliverablesEditing: { where: { status: { in: [...ACTIVE_EDITING_STAGES] } } },
                videosWriting: { where: { status: { in: ['IDEA', 'WRITING', 'CONTENT_REVIEW'] } } },
                projectManaging: { where: { isArchived: false } },
                tasksAssigned: { where: { status: { in: ['TODO', 'IN_PROGRESS', 'BLOCKED'] } } },
              },
            },
          },
        })
      : Promise.resolve([]),
    // ── Global activity feed (last 15 pipeline transitions, scoped) ──
    db.deliverableStatusHistory.findMany({
      where: { deliverable: { ...deliverableWhere } },
      include: {
        deliverable: {
          select: {
            id: true, title: true, reference: true, number: true,
            project: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 15,
    }),
  ])

  // Outstanding payments — per client: sum(SENT/OVERDUE invoices) − payments
  // recorded against those invoices (or unallocated payments, e.g. deposits).
  let outstandingPayments = 0
  if (financeVisible) {
    const openInvoiceIds = new Set(sentInvoices.map(i => i.id))
    const invoicedPerClient = new Map<string, number>()
    for (const inv of sentInvoices) {
      invoicedPerClient.set(inv.clientId, (invoicedPerClient.get(inv.clientId) ?? 0) + inv.amount)
    }
    const paidPerClient = new Map<string, number>()
    for (const p of appliedPayments) {
      if (p.invoiceId === null || openInvoiceIds.has(p.invoiceId)) {
        paidPerClient.set(p.clientId, (paidPerClient.get(p.clientId) ?? 0) + p.amount)
      }
    }
    for (const [clientId, invoiced] of invoicedPerClient) {
      outstandingPayments += Math.max(0, invoiced - (paidPerClient.get(clientId) ?? 0))
    }
  }

  // Department breakdown: fixed department order + trailing "Unassigned" bucket.
  const departmentBreakdown = globalReader
    ? (() => {
        const byDept = new Map<string, { employeeCount: number; openWork: number }>()
        for (const e of departmentEmployees as Array<{
          department: string | null
          _count: { deliverablesEditing: number; videosWriting: number; projectManaging: number; tasksAssigned: number }
        }>) {
          const key = e.department ?? 'Unassigned'
          const agg = byDept.get(key) ?? { employeeCount: 0, openWork: 0 }
          agg.employeeCount += 1
          agg.openWork += e._count.deliverablesEditing + e._count.videosWriting + e._count.projectManaging + e._count.tasksAssigned
          byDept.set(key, agg)
        }
        return [
          ...DEPARTMENT_LIST.map(department => ({ department, ...(byDept.get(department) ?? { employeeCount: 0, openWork: 0 }) })),
          ...(byDept.has('Unassigned') ? [{ department: 'Unassigned', ...byDept.get('Unassigned')! }] : []),
        ]
      })()
    : null

  return json({
    projects,
    tasks: myTasks,
    upcomingShoots,
    upcomingMeetings,
    counts: {
      activeProjects: projects.length,
      activeClients: globalReader ? activeClients : projects.length,
      openTasks,
      // Money (outstanding invoices) — founder only; null hides it in every other dashboard.
      invoicesOutstanding: financeVisible ? (outstanding._sum.amount ?? 0) : null,
      myTasks: myTaskCount,
    },
    // New aggregate block (additive — existing consumers keep working).
    videoStats: {
      activeMonthlyPlans,
      videosInProduction,
      videosAwaitingClient,
      videosDeliveredMonth,
      overdueVideos,
    },
    finance: financeVisible
      ? {
          monthlyRevenue: monthlyRevenueSum._sum.agreedPrice ?? 0,
          outstandingPayments: Math.round(outstandingPayments * 100) / 100,
          activeRetainers: activeRetainersSum._sum.agreedPrice ?? 0,
        }
      : null,
    departmentBreakdown,
    recentActivity: recentActivity.map(h => ({
      id: h.id,
      fromStatus: h.fromStatus,
      toStatus: h.toStatus,
      changedByName: h.changedByName,
      reason: h.reason,
      createdAt: h.createdAt,
      deliverable: {
        id: h.deliverable.id,
        title: h.deliverable.title,
        reference: h.deliverable.reference,
        number: h.deliverable.number,
        projectId: h.deliverable.project.id,
        projectName: h.deliverable.project.name,
      },
    })),
  })
}
