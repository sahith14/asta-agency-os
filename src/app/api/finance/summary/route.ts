import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { requireStaff, json } from '@/lib/auth'
import { isSuperAdmin } from '@/lib/rbac-shared'

// GET /api/finance/summary — budget vs actual, revenue, margins (real aggregation)
// MONEY VISIBILITY: revenue & profit figures are the Founder / Super Admin's
// eyes only. The finance team manages invoices, payments and expenses, but
// agency-wide revenue summaries stay with leadership.
export async function GET(req: NextRequest) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  if (!isSuperAdmin(user)) return json({ error: 'Revenue figures are visible to the founder only' }, 403)

  const serviceType = new URL(req.url).searchParams.get('serviceType')
  const projectWhere = { isArchived: false, ...(serviceType === 'WEBSITE' || serviceType === 'VIDEO_PRODUCTION' ? { serviceType: serviceType as 'WEBSITE' | 'VIDEO_PRODUCTION' } : {}) }

  const projects = await db.project.findMany({
    where: projectWhere,
    select: {
      id: true, name: true, reference: true, serviceType: true, agreedPrice: true, budget: true, status: true,
      client: { select: { name: true } },
      expenses: { select: { amount: true } },
      invoices: { select: { id: true, amount: true, status: true, payments: { select: { amount: true } } } },
      _count: { select: { deliverables: true } },
    },
  })

  const rows = projects.map(p => {
    const agreedPrice = p.agreedPrice ?? 0
    const budget = p.budget ?? agreedPrice
    const actual = p.expenses.reduce((s, e) => s + e.amount, 0)
    const revenueBase = agreedPrice > 0 ? agreedPrice : budget
    const contribution = revenueBase - actual
    const marginPct = revenueBase > 0 ? Math.round((contribution / revenueBase) * 100) : null
    const billableInvoices = p.invoices.filter(i => ['SENT', 'PAID', 'OVERDUE'].includes(i.status))
    const invoiced = billableInvoices.reduce((s, i) => s + i.amount, 0)
    const collected = billableInvoices.reduce((s, i) => {
      const paidSum = i.payments.reduce((ps, pay) => ps + pay.amount, 0)
      return s + (i.status === 'PAID' ? Math.max(i.amount, paidSum) : paidSum)
    }, 0)
    const outstanding = Math.max(0, invoiced - collected)
    return {
      id: p.id, name: p.name, reference: p.reference, serviceType: p.serviceType,
      client: p.client.name, status: p.status, deliverables: p._count.deliverables,
      agreedPrice, budget, actual, contribution, marginPct, invoiced, collected, outstanding,
    }
  })

  const totals = {
    budget: rows.reduce((s, r) => s + r.budget, 0),
    actual: rows.reduce((s, r) => s + r.actual, 0),
    invoiced: rows.reduce((s, r) => s + r.invoiced, 0),
    collected: rows.reduce((s, r) => s + r.collected, 0),
    outstanding: rows.reduce((s, r) => s + r.outstanding, 0),
    contribution: rows.reduce((s, r) => s + r.contribution, 0),
  }

  return json({ projects: rows, totals })
}
