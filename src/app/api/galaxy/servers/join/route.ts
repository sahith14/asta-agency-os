import { NextRequest } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireStaff, json, jsonError } from '@/lib/auth'
import { parseBody } from '@/lib/rbac'

const joinSchema = z.object({
  inviteCode: z.string().trim().min(4).max(32).optional(),
  serverId: z.string().min(1).optional(),
})

/** POST /api/galaxy/servers/join — join a public server or join via invite code. */
export async function POST(req: NextRequest) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  const { data, error: vErr } = await parseBody(req, joinSchema)
  if (vErr) return vErr

  const server = data.inviteCode
    ? await db.galaxyServer.findUnique({ where: { inviteCode: data.inviteCode.toUpperCase() } })
    : data.serverId
      ? await db.galaxyServer.findFirst({ where: { id: data.serverId, isPublic: true } })
      : null

  if (!server) return jsonError('Server not found or invite code invalid', 404)

  await db.galaxyMember.upsert({
    where: { serverId_employeeId: { serverId: server.id, employeeId: user.userId } },
    create: { serverId: server.id, employeeId: user.userId },
    update: {},
  })

  return json({ ok: true, serverId: server.id, name: server.name })
}
