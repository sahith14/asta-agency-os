import { NextRequest } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireStaff, audit, json, jsonError } from '@/lib/auth'
import { can, parseBody } from '@/lib/rbac'

const updateSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  email: z.string().email().max(200).or(z.literal('')).nullable().optional(),
  phone: z.string().max(60).nullable().optional(),
  company: z.string().max(160).nullable().optional(),
  jobTitle: z.string().max(120).nullable().optional(),
  clientId: z.string().nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
})

/** Staff fetch of a single CRM contact. */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  if (!can(user, 'contacts.manage')) return jsonError('You do not have access to contacts', 403)
  const { id } = await ctx.params
  const contact = await db.contact.findUnique({ where: { id } })
  if (!contact) return jsonError('Contact not found', 404)
  return json({ contact })
}

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  if (!can(user, 'contacts.manage')) return jsonError('You do not have permission to update contacts', 403)
  const { id } = await ctx.params
  const { data, error: vErr } = await parseBody(req, updateSchema)
  if (vErr) return vErr
  const contact = await db.contact.findUnique({ where: { id } })
  if (!contact) return jsonError('Contact not found', 404)
  const patch: Record<string, unknown> = { ...data }
  for (const [k, v] of Object.entries(data)) {
    if (v === '') patch[k] = null
  }
  const updated = await db.contact.update({ where: { id }, data: patch })
  await audit({ userType: 'EMPLOYEE', userId: user.userId, name: user.name }, 'CONTACT_UPDATED', 'Contact', id, `Updated contact ${updated.name}`)
  return json({ contact: updated })
}

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  if (!can(user, 'contacts.manage')) return jsonError('You do not have permission to delete contacts', 403)
  const { id } = await ctx.params
  const contact = await db.contact.findUnique({ where: { id } })
  if (!contact) return jsonError('Contact not found', 404)
  await db.contact.delete({ where: { id } })
  await audit({ userType: 'EMPLOYEE', userId: user.userId, name: user.name }, 'CONTACT_DELETED', 'Contact', id, `Deleted contact ${contact.name}`)
  return json({ ok: true })
}
