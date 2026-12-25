import { NextRequest } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireStaff, json, jsonError } from '@/lib/auth'
import { parseBody } from '@/lib/rbac'
import { makeDmKey } from '@/lib/galaxy'

const channelSchema = z.object({
  mode: z.enum(['channel', 'dm']).default('channel'),
  serverId: z.string().min(1).optional(),
  name: z.string().trim().min(1).max(60).optional(),
  topic: z.string().trim().max(240).optional(),
  kind: z.enum(['TEXT', 'VOICE', 'VIDEO']).default('TEXT'),
  targetEmployeeId: z.string().min(1).optional(),
})

/** POST /api/galaxy/channels — create a text/voice/video channel OR open a 1:1 DM. */
export async function POST(req: NextRequest) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  const { data, error: vErr } = await parseBody(req, channelSchema)
  if (vErr) return vErr

  if (data.mode === 'dm') {
    if (!data.targetEmployeeId) return jsonError('Target member required', 400)
    const target = await db.employee.findUnique({ where: { id: data.targetEmployeeId }, select: { id: true, name: true, isActive: true } })
    if (!target || !target.isActive) return jsonError('Team member not found', 404)
    const dmKey = makeDmKey(user.userId, target.id)
    let channel = await db.galaxyChannel.findUnique({ where: { dmKey } })
    if (!channel) {
      channel = await db.galaxyChannel.create({
        data: { name: target.name, kind: 'DM', dmKey, sortOrder: 0 },
      })
    }
    return json({ channel }, 201)
  }

  if (!data.serverId || !data.name) return jsonError('Server and channel name required', 400)
  const server = await db.galaxyServer.findUnique({ where: { id: data.serverId } })
  if (!server) return jsonError('Server not found', 404)
  const isMember = user.roles.includes('OWNER') || server.createdById === user.userId ||
    Boolean(await db.galaxyMember.findUnique({ where: { serverId_employeeId: { serverId: server.id, employeeId: user.userId } } }))
  if (!isMember) return jsonError('Join this server first', 403)

  const cleanName = data.kind === 'TEXT'
    ? data.name.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'channel'
    : data.name

  const count = await db.galaxyChannel.count({ where: { serverId: server.id } })
  const channel = await db.galaxyChannel.create({
    data: {
      serverId: server.id,
      name: cleanName,
      topic: data.topic ?? null,
      kind: data.kind,
      sortOrder: count + 1,
    },
    include: { participants: true },
  })
  return json({ channel }, 201)
}
