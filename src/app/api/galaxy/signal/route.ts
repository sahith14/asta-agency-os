import { NextRequest } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireStaff, json, jsonError } from '@/lib/auth'
import { parseBody } from '@/lib/rbac'
import { canAccessChannel } from '@/lib/galaxy'

const signalSchema = z.object({
  channelId: z.string().min(1),
  toId: z.string().min(1),
  kind: z.enum(['offer', 'answer', 'ice']),
  payload: z.string().min(1).max(32_000),
})

/** POST /api/galaxy/signal — send an SDP offer/answer or ICE candidate to a peer. */
export async function POST(req: NextRequest) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  const { data, error: vErr } = await parseBody(req, signalSchema)
  if (vErr) return vErr
  const access = await canAccessChannel(data.channelId, user.userId, user.roles)
  if (!access.ok) return jsonError('Access denied', 403)

  await db.galaxySignal.create({
    data: {
      channelId: data.channelId,
      fromId: user.userId,
      toId: data.toId,
      kind: data.kind,
      payload: data.payload,
    },
  })
  return json({ ok: true })
}

/** GET /api/galaxy/signal?channelId=... — drain pending WebRTC signals for this user. */
export async function GET(req: NextRequest) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  const channelId = new URL(req.url).searchParams.get('channelId')
  if (!channelId) return jsonError('channelId required', 400)
  const access = await canAccessChannel(channelId, user.userId, user.roles)
  if (!access.ok) return jsonError('Access denied', 403)

  const pending = await db.galaxySignal.findMany({
    where: { channelId, toId: user.userId },
    orderBy: { createdAt: 'asc' },
    take: 100,
  })
  if (pending.length > 0) {
    await db.galaxySignal.deleteMany({ where: { id: { in: pending.map(p => p.id) } } })
  }
  return json({
    signals: pending.map(s => ({ id: s.id, fromId: s.fromId, kind: s.kind, payload: s.payload })),
  })
}
