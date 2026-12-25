import { NextRequest } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireStaff, audit, json, jsonError } from '@/lib/auth'
import { can, anyGlobalReader, parseBody } from '@/lib/rbac'

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  const { id } = await ctx.params
  const hasGlobal = anyGlobalReader(user.roles) || can(user, 'clients.read') || can(user, 'clients.manage') || can(user, 'clients.billing')
  if (!hasGlobal) {
    const assigned = await db.project.findFirst({
      where: {
        clientId: id,
        OR: [
          { managerId: user.userId },
          { tasks: { some: { assigneeId: user.userId } } },
          { deliverables: { some: { OR: [
            { editorId: user.userId }, { videographerId: user.userId }, { writerId: user.userId },
            { dopId: user.userId }, { photographerId: user.userId }, { qcReviewerId: user.userId }, { socialManagerId: user.userId },
          ] } } },
        ],
      },
      select: { id: true },
    })
    if (!assigned) return jsonError('You do not have access to this client', 403)
  }
  const client = await db.client.findUnique({
    where: { id },
    include: {
      projects: { select: { id: true, name: true, reference: true, serviceType: true, status: true, targetDate: true } },
      _count: { select: { invoices: true } },
    },
  })
  if (!client) return jsonError('Client not found', 404)
  if (!can(user, 'clients.billing') && !can(user, 'clients.manage') && !can(user, 'finance.read')) {
    return json({ client: { ...client, billingEmail: null, billingAddress: null, _count: { invoices: 0 } } })
  }
  return json({ client })
}

const updateSchema = z.object({
  name: z.string().min(1).max(160).optional(),
  businessCategory: z.string().max(80).optional(),
  contactName: z.string().max(120).optional(),
  contactEmail: z.string().email().max(200).optional(),
  contactPhone: z.string().max(60).optional(),
  address: z.string().max(400).optional(),
  logoUrl: z.string().max(500).optional(),
  brandColors: z.string().max(500).optional(), // JSON array of hex colours
  brandGuidelines: z.string().max(2000).optional(),
  socialLinks: z.string().max(2000).optional(), // JSON { instagram, youtube, ... }
  website: z.string().max(300).optional(),
  location: z.string().max(200).optional(),
  communicationNotes: z.string().max(2000).optional(),
  billingEmail: z.string().max(200).optional(),
  billingAddress: z.string().max(400).optional(),
  notes: z.string().max(4000).optional(),
  isActive: z.boolean().optional(),
})

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  if (!can(user, 'clients.manage')) return jsonError('You do not have permission to update clients', 403)
  const { id } = await ctx.params
  const { data, error: vErr } = await parseBody(req, updateSchema)
  if (vErr) return vErr
  const client = await db.client.findUnique({ where: { id } })
  if (!client) return jsonError('Client not found', 404)
  const updated = await db.client.update({ where: { id }, data })
  await audit({ userType: 'EMPLOYEE', userId: user.userId, name: user.name }, 'CLIENT_UPDATED', 'Client', id, `Updated client ${updated.name}`)
  return json({ client: updated })
}

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  // Archive (soft) — never hard-delete commercial records
  const { user, error } = await requireStaff(req)
  if (error) return error
  if (!can(user, 'clients.manage')) return jsonError('You do not have permission to archive clients', 403)
  const { id } = await ctx.params
  const client = await db.client.findUnique({ where: { id } })
  if (!client) return jsonError('Client not found', 404)
  await db.client.update({ where: { id }, data: { isActive: false } })
  await audit({ userType: 'EMPLOYEE', userId: user.userId, name: user.name }, 'CLIENT_ARCHIVED', 'Client', id, `Archived client ${client.name}`)
  return json({ ok: true })
}
