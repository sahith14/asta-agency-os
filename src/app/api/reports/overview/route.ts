import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { requireStaff, json } from '@/lib/auth'
import { can, isSuperAdmin } from '@/lib/rbac'

// GET /api/reports/overview — combined agency reporting with service filter (real aggregations)
export async function GET(req: NextRequest) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  if (!can(user, 'reports.read')) return json({ error: 'You do not have permission to view reports' }, 403)
  // Reports stay accessible to authorised roles, but the finance block
  // (invoiced / collected revenue) is leadership-only.
  const financeAllowed = isSuperAdmin(user)
  const serviceType = new URL(req.url).searchParams.get('serviceType')
  const serviceFilter = serviceType === 'WEBSITE' || serviceType === 'VIDEO_PRODUCTION'
    ? (serviceType as 'WEBSITE' | 'VIDEO_PRODUCTION')
    : null
  const where = {
    isArchived: false,
    ...(serviceFilter ? { serviceType: serviceFilter } : {}),
  }
  const invoiceWhere = {
    status: { in: ['SENT', 'PAID', 'OVERDUE'] as ('SENT' | 'PAID' | 'OVERDUE')[] },
    ...(serviceFilter ? { project: { serviceType: serviceFilter } } : {}),
  }
  const videoOnlyFilter = serviceFilter === 'WEBSITE' ? { projectId: '__none__' } : {}
  const paymentWhere = serviceFilter
    ? { invoice: { project: { serviceType: serviceFilter }, status: { not: 'VOID' as const } } }
    : { OR: [{ invoiceId: null }, { invoice: { status: { not: 'VOID' as const } } }] }
  const now = new Date()

  const [clients, projectsByStatus, overdueProjects, videoCounts, invoicedAgg, collectedAgg, websiteCount, videoCount, teamWorkload, upcoming, overdueShoots, overdueDeliverables] = await Promise.all([
    db.client.count({ where: { isActive: true } }),
    db.project.groupBy({ by: ['status'], _count: { _all: true }, where }),
    db.project.count({ where: { ...where, status: { in: ['DISCOVERY', 'IN_PROGRESS', 'REVIEW'] }, targetDate: { lt: now } } }),
    db.videoDeliverable.groupBy({ by: ['status'], _count: { _all: true }, where: videoOnlyFilter }),
    db.invoice.aggregate({ where: invoiceWhere, _sum: { amount: true } }),
    db.payment.aggregate({ where: paymentWhere, _sum: { amount: true } }),
    db.project.count({ where: { ...where, serviceType: 'WEBSITE' } }),
    db.project.count({ where: { ...where, serviceType: 'VIDEO_PRODUCTION' } }),
    db.employee.groupBy({ by: ['role'], _count: { _all: true }, where: { isActive: true } }),
    db.meeting.findMany({ where: { startAt: { gte: now } }, orderBy: { startAt: 'asc' }, take: 5, include: { client: { select: { name: true } } } }),
    db.shootSession.count({ where: { ...videoOnlyFilter, status: { in: ['PLANNED', 'SCHEDULED'] }, date: { lt: now } } }),
    db.videoDeliverable.count({ where: { ...videoOnlyFilter, status: { notIn: ['DELIVERED', 'CANCELLED'] }, deadline: { lt: now } } }),
  ])

  const stageCounts: Record<string, number> = {}
  for (const g of videoCounts) stageCounts[g.status] = g._count._all
  const contracted = Object.entries(stageCounts).filter(([k]) => k !== 'CANCELLED').reduce((s, [, v]) => s + v, 0)
  const delivered = stageCounts['DELIVERED'] ?? 0

  return json({
    serviceFilter: serviceType ?? 'ALL',
    clients,
    activeProjects: projectsByStatus.filter(s => ['DISCOVERY', 'IN_PROGRESS', 'REVIEW'].includes(s.status)).reduce((s, x) => s + x._count._all, 0),
    projectsByStatus: Object.fromEntries(projectsByStatus.map(s => [s.status, s._count._all])),
    overdueProjects,
    overdueDeliverables,
    overdueShoots,
    websiteProjects: websiteCount,
    videoProjects: videoCount,
    videoDeliverables: { contracted, delivered, stageCounts, completion: contracted > 0 ? Math.round((delivered / contracted) * 100) : null },
    finance: financeAllowed ? { invoiced: invoicedAgg._sum.amount ?? 0, collected: collectedAgg._sum.amount ?? 0 } : null,
    teamWorkload: Object.fromEntries(teamWorkload.map(t => [t.role, t._count._all])),
    upcoming,
  })
}
