import { NextRequest } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireStaff, audit, json, jsonError } from '@/lib/auth'
import { parseBody } from '@/lib/rbac'

const ENQUIRY_MANAGERS = [
  'OWNER', 'AGENCY_ADMIN', 'OPERATIONS_MANAGER',
  'ACCOUNT_MANAGER', 'CLIENT_MANAGER', 'PROJECT_MANAGER', 'CLIENT_SUCCESS_MANAGER',
] as const

const ENQUIRY_STATUSES = ['NEW', 'IN_PROGRESS', 'FOLLOW_UP', 'QUALIFIED', 'CONVERTED', 'CLOSED'] as const

const patchSchema = z.object({
  status: z.enum(ENQUIRY_STATUSES).optional(),
  notes: z.string().max(4000).nullable().optional(),
  nextFollowUpAt: z.string().datetime().nullable().optional(),
  lastContactedAt: z.string().datetime().nullable().optional(),
  handledById: z.string().nullable().optional(),
})

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  if (!user.roles.some(r => (ENQUIRY_MANAGERS as readonly string[]).includes(r))) {
    return jsonError('You do not have permission to view enquiries', 403)
  }
  const { id } = await ctx.params
  const enquiry = await db.siteEnquiry.findUnique({ where: { id } })
  if (!enquiry) return jsonError('Enquiry not found', 404)
  return json({ enquiry })
}

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  if (!user.roles.some(r => (ENQUIRY_MANAGERS as readonly string[]).includes(r))) {
    return jsonError('You do not have permission to update enquiries', 403)
  }
  const { id } = await ctx.params
  const { data, error: vErr } = await parseBody(req, patchSchema)
  if (vErr) return vErr

  const existing = await db.siteEnquiry.findUnique({ where: { id } })
  if (!existing) return jsonError('Enquiry not found', 404)

  const updated = await db.siteEnquiry.update({
    where: { id },
    data: {
      ...(data.status !== undefined ? { status: data.status } : {}),
      ...(data.notes !== undefined ? { notes: data.notes } : {}),
      ...(data.handledById !== undefined ? { handledById: data.handledById } : {}),
      ...(data.nextFollowUpAt !== undefined
        ? { nextFollowUpAt: data.nextFollowUpAt ? new Date(data.nextFollowUpAt) : null }
        : {}),
      ...(data.lastContactedAt !== undefined
        ? { lastContactedAt: data.lastContactedAt ? new Date(data.lastContactedAt) : null }
        : {}),
    },
  })

  await audit(
    { userType: 'EMPLOYEE', userId: user.userId, name: user.name },
    'ENQUIRY_UPDATED',
    'SiteEnquiry',
    id,
    `Updated enquiry ${existing.reference} (${updated.status})`,
  )
  return json({ enquiry: updated })
}

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  if (!user.roles.some(r => ['OWNER', 'AGENCY_ADMIN'].includes(r))) {
    return jsonError('Only Owners or Agency Admins can delete enquiries', 403)
  }
  const { id } = await ctx.params
  const existing = await db.siteEnquiry.findUnique({ where: { id } })
  if (!existing) return jsonError('Enquiry not found', 404)
  await db.siteEnquiry.delete({ where: { id } })
  await audit(
    { userType: 'EMPLOYEE', userId: user.userId, name: user.name },
    'ENQUIRY_DELETED',
    'SiteEnquiry',
    id,
    `Deleted enquiry ${existing.reference} (${existing.name})`,
  )
  return json({ deleted: true })
}
