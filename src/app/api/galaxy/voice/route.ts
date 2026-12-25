import { NextRequest } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireStaff, json, jsonError } from '@/lib/auth'
import { parseBody } from '@/lib/rbac'
import { canAccessChannel, galaxyRoleLabel, pruneStaleVoiceAndSignals } from '@/lib/galaxy'

const voiceSchema = z.object({
  action: z.enum(['join', 'heartbeat', 'leave', 'state']),
  channelId: z.string().min(1),
  muted: z.boolean().optional(),
  deafened: z.boolean().optional(),
  videoOn: z.boolean().optional(),
  screenSharing: z.boolean().optional(),
})

/**
 * POST /api/galaxy/voice — manage active WebRTC voice/video/screen-share rooms.
 */
export async function POST(req: NextRequest) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  const { data, error: vErr } = await parseBody(req, voiceSchema)
  if (vErr) return vErr

  const access = await canAccessChannel(data.channelId, user.userId, user.roles)
  if (!access.ok) return jsonError('Room not found or access denied', 403)

  await pruneStaleVoiceAndSignals()

  if (data.action === 'leave') {
    await db.galaxyVoiceParticipant.deleteMany({
      where: { channelId: data.channelId, employeeId: user.userId },
    })
    await db.galaxyPresence.updateMany({
      where: { employeeId: user.userId },
      data: { customStatus: null },
    }).catch(() => {})
    return json({ ok: true, participants: [] })
  }

  if (data.action === 'join') {
    // Leave any other voice rooms first so a user sits in one room at a time
    await db.galaxyVoiceParticipant.deleteMany({
      where: { employeeId: user.userId, channelId: { not: data.channelId } },
    })
  }

  await db.galaxyVoiceParticipant.upsert({
    where: { channelId_employeeId: { channelId: data.channelId, employeeId: user.userId } },
    create: {
      channelId: data.channelId,
      employeeId: user.userId,
      employeeName: user.name,
      employeeRole: galaxyRoleLabel(user.role),
      muted: data.muted ?? false,
      deafened: data.deafened ?? false,
      videoOn: data.videoOn ?? false,
      screenSharing: data.screenSharing ?? false,
      lastHeartbeatAt: new Date(),
    },
    update: {
      employeeName: user.name,
      employeeRole: galaxyRoleLabel(user.role),
      ...(data.muted !== undefined ? { muted: data.muted } : {}),
      ...(data.deafened !== undefined ? { deafened: data.deafened } : {}),
      ...(data.videoOn !== undefined ? { videoOn: data.videoOn } : {}),
      ...(data.screenSharing !== undefined ? { screenSharing: data.screenSharing } : {}),
      lastHeartbeatAt: new Date(),
    },
  })

  await db.galaxyPresence.upsert({
    where: { employeeId: user.userId },
    create: { employeeId: user.userId, status: 'ONLINE', customStatus: `In ${access.channel?.name ?? 'Call'}`, lastSeenAt: new Date() },
    update: { lastSeenAt: new Date(), customStatus: `In ${access.channel?.name ?? 'Call'}` },
  }).catch(() => {})

  const participants = await db.galaxyVoiceParticipant.findMany({
    where: { channelId: data.channelId },
    orderBy: { joinedAt: 'asc' },
    select: {
      id: true, employeeId: true, employeeName: true, employeeRole: true,
      muted: true, deafened: true, videoOn: true, screenSharing: true, joinedAt: true,
    },
  })

  return json({ ok: true, participants })
}
