import { NextRequest } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireStaff, audit, json, jsonError } from '@/lib/auth'
import { parseBody } from '@/lib/rbac'
import { REVIEW_MANAGER_ROLES } from '@/lib/share-tokens'

const patchSchema = z.object({
  action: z.enum(['revoke', 'unlockDownload', 'lockDownload']),
  reason: z.string().trim().min(3).max(500).optional(),
})

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  const { id } = await ctx.params
  const { data, error: vErr } = await parseBody(req, patchSchema)
  if (vErr) return vErr

  const link = await db.reviewShareToken.findUnique({ where: { id } })
  if (!link) return jsonError('Review link not found', 404)

  if (data.action === 'revoke') {
    if (!user.roles.some(r => (REVIEW_MANAGER_ROLES as readonly string[]).includes(r))) {
      return jsonError('Only managers can revoke review links', 403)
    }
    const updated = await db.reviewShareToken.update({
      where: { id },
      data: { status: 'REVOKED', revokedAt: new Date() },
      select: { id: true, status: true, revokedAt: true, allowDownload: true },
    })
    await audit({ userType: 'EMPLOYEE', userId: user.userId, name: user.name }, 'REVIEW_LINK_REVOKED', 'ReviewShareToken', id, `Revoked review link ${id}`)
    return json({ link: updated })
  }

  // Explicit download override: strictly OWNER only + required audited reason
  if (!user.roles.includes('OWNER')) {
    return jsonError('Only the Founder can override raw draft download locks', 403)
  }

  if (data.action === 'unlockDownload') {
    if (!data.reason) return jsonError('A reason is required to override download lock', 400)
    const updated = await db.reviewShareToken.update({
      where: { id },
      data: {
        allowDownload: true,
        downloadUnlockedById: user.userId,
        downloadUnlockedAt: new Date(),
        downloadUnlockReason: data.reason,
      },
      select: { id: true, status: true, allowDownload: true, downloadUnlockedAt: true, downloadUnlockReason: true },
    })
    await audit(
      { userType: 'EMPLOYEE', userId: user.userId, name: user.name },
      'REVIEW_DOWNLOAD_OVERRIDE',
      'ReviewShareToken',
      id,
      `Founder unlocked raw download on review link ${id}: ${data.reason}`,
    )
    return json({ link: updated })
  }

  const updated = await db.reviewShareToken.update({
    where: { id },
    data: { allowDownload: false, downloadUnlockedAt: null, downloadUnlockedById: null, downloadUnlockReason: null },
    select: { id: true, status: true, allowDownload: true },
  })
  await audit({ userType: 'EMPLOYEE', userId: user.userId, name: user.name }, 'REVIEW_DOWNLOAD_LOCKED', 'ReviewShareToken', id, `Re-locked raw download on review link ${id}`)
  return json({ link: updated })
}
