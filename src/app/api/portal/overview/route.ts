import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { getAuthUser, json, jsonError } from '@/lib/auth'

/**
 * GET /api/portal/overview — strictly isolated read-only Client Portal data.
 * Exposes ONLY the signed-in client's own projects, video stages & invoices.
 */
export async function GET(req: NextRequest) {
  const user = await getAuthUser(req)
  if (!user) return jsonError('Authentication required', 401)
  if (user.userType !== 'CLIENT_USER' || !user.clientId) {
    return jsonError('Client portal access only', 403)
  }

  const [client, projects, invoices] = await Promise.all([
    db.client.findUnique({
      where: { id: user.clientId },
      select: { id: true, name: true, contactName: true, contactPhone: true, contactEmail: true },
    }),
    db.project.findMany({
      where: { clientId: user.clientId, isArchived: false },
      select: {
        id: true,
        reference: true,
        name: true,
        serviceType: true,
        status: true,
        targetDate: true,
        deliverables: {
          orderBy: { number: 'asc' },
          select: { id: true, number: true, title: true, status: true, deadline: true },
        },
      },
      orderBy: { updatedAt: 'desc' },
    }),
    db.invoice.findMany({
      where: { clientId: user.clientId, status: { not: 'VOID' } },
      select: {
        id: true,
        number: true,
        amount: true,
        status: true,
        dueDate: true,
        issuedAt: true,
        payments: { select: { amount: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
  ])

  const safeInvoices = invoices.map(inv => {
    const paid = inv.payments.reduce((s, p) => s + p.amount, 0)
    return {
      id: inv.id,
      number: inv.number,
      amount: inv.amount,
      paidAmount: paid,
      outstandingAmount: Math.max(0, Math.round((inv.amount - paid) * 100) / 100),
      status: inv.status,
      dueDate: inv.dueDate,
      issuedAt: inv.issuedAt,
    }
  })

  return json({ client, projects, invoices: safeInvoices })
}
