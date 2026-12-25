import { NextRequest } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireStaff, audit, json, jsonError } from '@/lib/auth'
import { can, parseBody } from '@/lib/rbac'

const transitionSchema = z.object({
  action: z.enum(['send', 'markPaid', 'void']),
  paidReference: z.string().max(200).optional(),
})

const updateSchema = z.object({
  amount: z.number().min(0.01).max(10_000_000).optional(),
  dueDate: z.string().datetime().nullable().optional(),
  notes: z.string().max(2000).optional(),
})

// PATCH — draft invoices only: correct the amount / due date / notes before sending.
// Once an invoice is sent (or beyond) the issued record is accounting history and
// can no longer be edited — void it instead.
export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  if (!can(user, 'finance.manage')) return jsonError('You do not have permission to edit invoices', 403)
  const { id } = await ctx.params
  const { data, error: vErr } = await parseBody(req, updateSchema)
  if (vErr) return vErr

  const invoice = await db.invoice.findUnique({ where: { id } })
  if (!invoice) return jsonError('Invoice not found', 404)
  if (invoice.status !== 'DRAFT') {
    return jsonError(`Only draft invoices can be edited (current: ${invoice.status}) — void this invoice and issue a new one instead`, 422)
  }

  const updated = await db.invoice.update({
    where: { id },
    data: {
      ...(data.amount !== undefined ? { amount: data.amount } : {}),
      ...(data.dueDate !== undefined ? { dueDate: data.dueDate ? new Date(data.dueDate) : null } : {}),
      ...(data.notes !== undefined ? { notes: data.notes } : {}),
    },
  })
  await audit({ userType: 'EMPLOYEE', userId: user.userId, name: user.name }, 'INVOICE_UPDATED', 'Invoice', id, `Updated draft invoice ${invoice.number}`)
  return json({ invoice: updated })
}

// DELETE — draft or voided invoices only. Sent / paid / overdue invoices are
// accounting records: they must be voided (with an audit trail), never deleted.
export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  if (!can(user, 'finance.manage')) return jsonError('You do not have permission to delete invoices', 403)
  const { id } = await ctx.params

  const invoice = await db.invoice.findUnique({ where: { id }, include: { client: { select: { name: true } } } })
  if (!invoice) return jsonError('Invoice not found', 404)
  if (!['DRAFT', 'VOID'].includes(invoice.status)) {
    return jsonError(`Cannot delete a ${invoice.status.toLowerCase()} invoice — accounting records are kept. Void it instead so the audit trail stays intact`, 403)
  }

  await db.invoice.delete({ where: { id } })
  await audit({ userType: 'EMPLOYEE', userId: user.userId, name: user.name }, 'INVOICE_DELETED', 'Invoice', id, `Deleted ${invoice.status.toLowerCase()} invoice ${invoice.number} for ${invoice.client.name}`)
  return json({ deleted: true })
}

// POST /api/invoices/[id] — explicit invoice state transitions only (never auto-paid)
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  if (!can(user, 'finance.manage')) return jsonError('You do not have permission to change invoice state', 403)
  const { id } = await ctx.params
  const { data, error: vErr } = await parseBody(req, transitionSchema)
  if (vErr) return vErr

  const invoice = await db.invoice.findUnique({ where: { id }, include: { client: { select: { name: true } } } })
  if (!invoice) return jsonError('Invoice not found', 404)

  const now = new Date()
  const updates: Record<string, unknown> = {}
  let summary = ''
  if (data.action === 'send') {
    if (invoice.status !== 'DRAFT') return jsonError(`Only draft invoices can be sent (current: ${invoice.status})`, 422)
    updates.status = 'SENT'; updates.issuedAt = now
    summary = `Sent invoice ${invoice.number}`
  } else if (data.action === 'markPaid') {
    if (!['SENT', 'OVERDUE'].includes(invoice.status)) return jsonError(`Only sent or overdue invoices can be marked paid (current: ${invoice.status})`, 422)
    updates.status = 'PAID'; updates.paidAt = now
    summary = `Marked invoice ${invoice.number} as paid${data.paidReference ? ` (ref: ${data.paidReference.slice(0, 40)})` : ''}`
  } else {
    if (['PAID', 'VOID'].includes(invoice.status)) return jsonError(`Cannot void a ${invoice.status.toLowerCase()} invoice`, 422)
    updates.status = 'VOID'
    summary = `Voided invoice ${invoice.number}`
  }

  const updated = await db.$transaction(async (tx) => {
    if (data.action === 'markPaid') {
      const paidAgg = await tx.payment.aggregate({ where: { invoiceId: id }, _sum: { amount: true } })
      const remaining = Math.round((invoice.amount - (paidAgg._sum.amount ?? 0)) * 100) / 100
      if (remaining > 0.005) {
        await tx.payment.create({
          data: {
            clientId: invoice.clientId,
            invoiceId: id,
            amount: remaining,
            method: 'BANK_TRANSFER',
            reference: data.paidReference?.trim() || `MARKED-PAID-${invoice.number}`,
            notes: 'Recorded automatically when invoice was marked paid',
            receivedAt: now,
            recordedById: user.userId,
          },
        })
      }
    }
    return tx.invoice.update({ where: { id }, data: updates })
  })
  await audit({ userType: 'EMPLOYEE', userId: user.userId, name: user.name }, 'INVOICE_STATE', 'Invoice', id, summary)
  return json({ invoice: updated })
}
