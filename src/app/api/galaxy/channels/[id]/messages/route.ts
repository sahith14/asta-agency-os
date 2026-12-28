import { NextRequest } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireStaff, json, jsonError } from '@/lib/auth'
import { parseBody } from '@/lib/rbac'
import { rateLimitAll } from '@/lib/rate-limit'
import { canAccessChannel, galaxyRoleLabel } from '@/lib/galaxy'

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  const { id } = await ctx.params
  const access = await canAccessChannel(id, user.userId, user.roles)
  if (!access.ok) return jsonError('Channel not found or access denied', 403)

  const url = new URL(req.url)
  const q = url.searchParams.get('q')?.trim()
  const pinnedOnly = url.searchParams.get('pinned') === '1'

  const rows = await db.galaxyMessage.findMany({
    where: {
      channelId: id,
      deletedAt: null,
      ...(pinnedOnly ? { pinned: true } : {}),
      ...(q ? { body: { contains: q, mode: 'insensitive' as const } } : {}),
    },
    include: { reactions: { select: { emoji: true, employeeId: true } } },
    orderBy: { createdAt: 'asc' },
    take: 150,
  })

  // Also refresh online heartbeat quietly
  await db.galaxyPresence.upsert({
    where: { employeeId: user.userId },
    create: { employeeId: user.userId, status: 'ONLINE', lastSeenAt: new Date() },
    update: { lastSeenAt: new Date() },
  }).catch(() => {})

  const mapById = new Map(rows.map(r => [r.id, r]))
  const messages = rows.map(m => {
    const reactMap = new Map<string, { emoji: string; count: number; mine: boolean }>()
    for (const r of m.reactions) {
      const cur = reactMap.get(r.emoji) ?? { emoji: r.emoji, count: 0, mine: false }
      cur.count += 1
      if (r.employeeId === user.userId) cur.mine = true
      reactMap.set(r.emoji, cur)
    }
    const parent = m.replyToId ? mapById.get(m.replyToId) : null
    return {
      id: m.id,
      channelId: m.channelId,
      authorId: m.authorId,
      authorName: m.authorName,
      authorRole: m.authorRole,
      body: m.body,
      replyTo: parent ? { id: parent.id, authorName: parent.authorName, body: parent.body.slice(0, 90) } : null,
      attachmentUrl: m.attachmentUrl,
      attachmentName: m.attachmentName,
      pinned: m.pinned,
      editedAt: m.editedAt,
      createdAt: m.createdAt,
      reactions: [...reactMap.values()],
    }
  })

  return json({ messages })
}

const sendSchema = z.object({
  body: z.string().trim().min(1).max(4000),
  replyToId: z.string().optional().nullable(),
  attachmentUrl: z.string().trim().max(1000).optional().nullable(),
  attachmentName: z.string().trim().max(160).optional().nullable(),
})

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  const rl = rateLimitAll(`galaxy-msg:${user.userId}`, [{ limit: 40, windowMs: 30_000 }])
  if (!rl.ok) return jsonError('Slow down — too many messages sent', 429)

  const { id } = await ctx.params
  const access = await canAccessChannel(id, user.userId, user.roles)
  if (!access.ok) return jsonError('Channel not found or access denied', 403)

  const { data, error: vErr } = await parseBody(req, sendSchema)
  if (vErr) return vErr

  const safeAttachment =
    data.attachmentUrl && /^\/api\/uploads\/galaxy\/[a-zA-Z0-9._-]+$/.test(data.attachmentUrl)
      ? data.attachmentUrl
      : null

  if (data.attachmentUrl && !safeAttachment) {
    return jsonError('Only uploaded Galaxy files can be attached', 400)
  }

  const msg = await db.galaxyMessage.create({
    data: {
      channelId: id,
      authorId: user.userId,
      authorName: user.name,
      authorRole: galaxyRoleLabel(user.role),
      body: data.body,
      replyToId: data.replyToId || null,
      attachmentUrl: safeAttachment,
      attachmentName: safeAttachment ? (data.attachmentName || 'Attachment') : null,
    },
  })

  return json({ message: { ...msg, reactions: [], replyTo: null } }, 201)
}
