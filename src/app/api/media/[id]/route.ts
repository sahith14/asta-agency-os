import { NextRequest } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireStaff, audit, json, jsonError } from '@/lib/auth'
import { parseBody } from '@/lib/rbac'

// Roles mirror the collection route's POST guard (media asset registration)
const MEDIA_ROLES = ['OWNER', 'CLIENT_MANAGER', 'VIDEOGRAPHER', 'VIDEO_EDITOR', 'CREATIVE_DIRECTOR']

const updateSchema = z.object({
  title: z.string().min(1).max(160).optional(),
  notes: z.string().max(2000).optional(),
  accessScope: z.enum(['INTERNAL', 'CLIENT']).optional(),
  externalUrl: z.string().url().max(1000).nullable().optional(),
})

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  if (!MEDIA_ROLES.includes(user.role)) return jsonError('You do not have permission to update media assets', 403)
  const { id } = await ctx.params
  const { data, error: vErr } = await parseBody(req, updateSchema)
  if (vErr) return vErr

  const asset = await db.mediaAsset.findUnique({ where: { id } })
  if (!asset) return jsonError('Media asset not found', 404)

  const updated = await db.mediaAsset.update({
    where: { id },
    data: {
      ...data,
      // An asset with an external reference is verifiable; without one it stays metadata-only
      ...(data.externalUrl !== undefined ? { status: data.externalUrl ? 'VERIFIED' : 'REGISTERED' } : {}),
    },
  })
  await audit({ userType: 'EMPLOYEE', userId: user.userId, name: user.name }, 'MEDIA_UPDATED', 'MediaAsset', id, `Updated ${asset.kind} asset "${updated.title}"`)
  return json({ asset: updated })
}

// DELETE — removes the asset registration (metadata only; no binary storage involved)
export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  if (!MEDIA_ROLES.includes(user.role)) return jsonError('You do not have permission to delete media assets', 403)
  const { id } = await ctx.params
  const asset = await db.mediaAsset.findUnique({ where: { id } })
  if (!asset) return jsonError('Media asset not found', 404)
  await db.mediaAsset.delete({ where: { id } })
  await audit({ userType: 'EMPLOYEE', userId: user.userId, name: user.name }, 'MEDIA_DELETED', 'MediaAsset', id, `Deleted ${asset.kind} asset "${asset.title}"`)
  return json({ deleted: true })
}
