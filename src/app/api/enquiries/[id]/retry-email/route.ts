import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { requireStaff, json, jsonError } from '@/lib/auth'
import { deliverEnquiryEmail } from '@/lib/enquiry-email'

const RETRY_ROLES = ['OWNER', 'AGENCY_ADMIN', 'OPERATIONS_MANAGER'] as const

/**
 * POST /api/enquiries/[id]/retry-email — authorised administrators retry
 * delivering the notification email for an existing enquiry without creating
 * a duplicate database row.
 */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  if (!user.roles.some(r => (RETRY_ROLES as readonly string[]).includes(r))) {
    return jsonError('Only Owners, Agency Admins, or Operations Managers can retry enquiry emails', 403)
  }

  const { id } = await ctx.params
  const exists = await db.siteEnquiry.findUnique({ where: { id }, select: { id: true, emailStatus: true } })
  if (!exists) return jsonError('Enquiry not found', 404)

  const outcome = await deliverEnquiryEmail(id, {
    userType: 'EMPLOYEE',
    userId: user.userId,
    name: user.name,
  })
  const updated = await db.siteEnquiry.findUnique({ where: { id } })

  return json({
    ok: outcome.sent,
    status: outcome.status,
    provider: outcome.provider,
    error: outcome.error ?? null,
    enquiry: updated,
  }, outcome.sent ? 200 : 200)
}
