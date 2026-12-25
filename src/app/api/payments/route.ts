import { NextRequest } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireStaff, audit, json, jsonError } from '@/lib/auth'
import { can, getPagination, parseBody } from '@/lib/rbac'

// GET /api/payments — payment records (finance visibility)
export async function GET(req: NextRequest) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  if (!can(user, 'finance.read')) return jsonError('You do not have permission to view payments', 403)
  const url = new URL(req.url)
  const { skip, take } = getPagination(url)
  const clientId = url.searchParams.get('clientId')
  const invoiceId = url.searchParams.get('invoiceId')

  const where = {
    ...(clientId ? { clientId } : {}),
    ...(invoiceId ? { invoiceId } : {}),
  }
  const [total, payments] = await Promise.all([
    db.payment.count({ where }),
    db.payment.findMany({
      where, skip, take,
      include: {
        client: { select: { id: true, name: true } },
        invoice: { select: { id: true, number: true, status: true, amount: true } },
      },
      orderBy: { receivedAt: 'desc' },
    }),
  ])
  return json({ total, payments })
}

const createSchema = z.object({
  clientId: z.string().min(1),
  invoiceId: z.string().optional(),
  amount: z.number().min(0.01).max(10_000_000),
  method: z.enum(['BANK_TRANSFER', 'CARD_ONLINE', 'CASH', 'UPI', 'OTHER']).default('BANK_TRANSFER'),
  reference: z.string().max(200).optional(),
  notes: z.string().max(2000).optional(),
  receivedAt: z.string().datetime().optional(),
})

// POST /api/payments — record a payment against a client / invoice.
// When the linked invoice becomes fully paid, its status moves to PAID.
export async function POST(req: NextRequest) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  if (!can(user, 'payments.record')) return jsonError('You do not have permission to record payments', 403)
  const { data, error: vErr } = await parseBody(req, createSchema)
  if (vErr) return vErr

  const client = await db.client.findUnique({ where: { id: data.clientId } })
  if (!client) return jsonError('Client not found', 404)

  type InvoiceRow = { id: string; clientId: string; status: string; number: string; amount: number }
  let invoice: InvoiceRow | null = null
  if (data.invoiceId) {
    const found = await db.invoice.findUnique({ where: { id: data.invoiceId }, select: { id: true, clientId: true, status: true, number: true, amount: true } })
    if (!found || found.clientId !== data.clientId) return jsonError('Invoice not found for this client', 404)
    if (found.status === 'VOID') return jsonError('Cannot record a payment against a void invoice', 422)
    invoice = found
  }

  const payment = await db.$transaction(async (tx) => {
    const created = await tx.payment.create({
      data: {
        clientId: data.clientId,
        invoiceId: data.invoiceId ?? null,
        amount: data.amount,
        method: data.method,
        reference: data.reference,
        notes: data.notes,
        receivedAt: data.receivedAt ? new Date(data.receivedAt) : new Date(),
        recordedById: user.userId,
      },
    })

    // Only transition issued (SENT/OVERDUE) invoices to PAID when fully settled
    if (invoice && ['SENT', 'OVERDUE'].includes(invoice.status)) {
      const paid = await tx.payment.aggregate({ where: { invoiceId: invoice.id }, _sum: { amount: true } })
      const paidSum = paid._sum.amount ?? 0
      if (paidSum >= invoice.amount - 0.005) {
        await tx.invoice.update({ where: { id: invoice.id }, data: { status: 'PAID', paidAt: new Date() } })
      }
    }
    return created
  })

  await audit({ userType: 'EMPLOYEE', userId: user.userId, name: user.name }, 'PAYMENT_RECORDED', 'Payment', payment.id, `Recorded payment of ${data.amount} for ${client.name}${invoice ? ` (invoice ${invoice.number})` : ''}`)
  return json({ payment }, 201)
}
