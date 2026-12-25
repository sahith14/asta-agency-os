import { NextRequest } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireStaff, json, jsonError } from '@/lib/auth'
import { parseBody } from '@/lib/rbac'
import { canAccessChannel } from '@/lib/galaxy'

const patchSchema = z.object({
  action: z.enum(['edit', 'pin', 'react']),
  body: z.string().trim().min(1).max(4000).optional(),
  emoji: z.string().trim().min(1).max(16).optional(),
})

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  const { id } = await ctx.params
  const msg = await db.galaxyMessage.findUnique({ where: { id } })
  if (!msg || msg.deletedAt) return jsonError('Message not found', 404)
  const access = await canAccessChannel(msg.channelId, user.userId, user.roles)
  if (!access.ok) return jsonError('Access denied', 403)

  const { data, error: vErr } = await parseBody(req, patchSchema)
  if (vErr) return vErr

  if (data.action === 'react') {
    if (!data.emoji) return jsonError('Emoji required', 400)
    const existing = await db.galaxyReaction.findUnique({
      where: { messageId_employeeId_emoji: { messageId: id, employeeId: user.userId, emoji: data.emoji } },
    })
    if (existing) {
      await db.galaxyReaction.delete({ where: { id: existing.id } })
      return json({ reacted: false })
    }
    await db.galaxyReaction.create({ data: { messageId: id, employeeId: user.userId, emoji: data.emoji } })
    return json({ reacted: true })
  }

  if (data.action === 'pin') {
    const updated = await db.galaxyMessage.update({ where: { id }, data: { pinned: !msg.pinned } })
    return json({ pinned: updated.pinned })
  }

  // edit — author only
  if (msg.authorId !== user.userId) return jsonError('You can only edit your own messages', 403)
  if (!data.body) return jsonError('Message text required', 400)
  const updated = await db.galaxyMessage.update({
    where: { id },
    data: { body: data.body, editedAt: new Date() },
  })
  return json({ message: updated })
}

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  const { id } = await ctx.params
  const msg = await db.galaxyMessage.findUnique({ where: { id } })
  if (!msg || msg.deletedAt) return jsonError('Message not found', 404)
  const isOwner = user.roles.includes('OWNER')
  if (msg.authorId !== user.userId && !isOwner) {
    return jsonError('Only the author or Founder can delete this message', 403)
  }
  await db.galaxyMessage.update({ where: { id }, data: { deletedAt: new Date(), body: '' } })
  return json({ ok: true })
}
