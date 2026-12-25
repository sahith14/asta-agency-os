import { NextRequest } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireStaff, audit, json, jsonError } from '@/lib/auth'
import { can, parseBody } from '@/lib/rbac'

const updateSchema = z.object({
  category: z.enum(['VIDEOGRAPHER', 'EDITOR_FREELANCER', 'TRAVEL_FUEL', 'EQUIPMENT_RENTAL', 'LOCATION_FEE', 'MUSIC_LICENCE', 'OTHER']).optional(),
  description: z.string().min(1).max(500).optional(),
  amount: z.number().min(0.01).max(1_000_000).optional(),
  incurredAt: z.string().datetime().optional(),
})

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  if (!can(user, 'finance.manage')) return jsonError('You do not have permission to update expenses', 403)
  const { id } = await ctx.params
  const { data, error: vErr } = await parseBody(req, updateSchema)
  if (vErr) return vErr

  const expense = await db.productionExpense.findUnique({ where: { id } })
  if (!expense) return jsonError('Expense not found', 404)

  const updated = await db.productionExpense.update({
    where: { id },
    data: {
      ...data,
      incurredAt: data.incurredAt ? new Date(data.incurredAt) : undefined,
    },
  })
  await audit({ userType: 'EMPLOYEE', userId: user.userId, name: user.name }, 'EXPENSE_UPDATED', 'ProductionExpense', id, `Updated ${updated.category} expense ${updated.amount} — ${updated.description.slice(0, 60)}`)
  return json({ expense: updated })
}

// DELETE — removes the expense record (recording mistakes, duplicates)
export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  if (!can(user, 'finance.manage')) return jsonError('You do not have permission to delete expenses', 403)
  const { id } = await ctx.params
  const expense = await db.productionExpense.findUnique({ where: { id } })
  if (!expense) return jsonError('Expense not found', 404)
  await db.productionExpense.delete({ where: { id } })
  await audit({ userType: 'EMPLOYEE', userId: user.userId, name: user.name }, 'EXPENSE_DELETED', 'ProductionExpense', id, `Deleted ${expense.category} expense ${expense.amount} — ${expense.description.slice(0, 60)}`)
  return json({ deleted: true })
}
