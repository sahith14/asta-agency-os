import { NextRequest } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireStaff, json, jsonError } from '@/lib/auth'
import { parseBody } from '@/lib/rbac'
import { CORE_ROLES } from '@/lib/constants'
import {
  ONLINE_THRESHOLD_MS,
  ensureMemberOfDefault,
  galaxyRoleLabel,
  makeInviteCode,
  pruneStaleVoiceAndSignals,
} from '@/lib/galaxy'

/**
 * GET /api/galaxy/bootstrap
 * Loads all servers the user belongs to (plus joinable public servers),
 * channels with live voice participant lists, DM conversations, team directory
 * (core 5 roles + any members), and live online presence.
 */
export async function GET(req: NextRequest) {
  const { user, error } = await requireStaff(req)
  if (error) return error

  await Promise.all([
    ensureMemberOfDefault(user.userId),
    pruneStaleVoiceAndSignals(),
    db.galaxyPresence.upsert({
      where: { employeeId: user.userId },
      create: { employeeId: user.userId, status: 'ONLINE', lastSeenAt: new Date() },
      update: { lastSeenAt: new Date() },
    }),
  ])

  const isOwner = user.roles.includes('OWNER')
  const [allServers, memberships, dmChannels, staffRows, presences] = await Promise.all([
    db.galaxyServer.findMany({
      include: {
        channels: {
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
          include: {
            participants: {
              orderBy: { joinedAt: 'asc' },
              select: {
                id: true, employeeId: true, employeeName: true, employeeRole: true,
                muted: true, deafened: true, videoOn: true, screenSharing: true, joinedAt: true,
              },
            },
          },
        },
        _count: { select: { members: true } },
      },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
    }),
    db.galaxyMember.findMany({ where: { employeeId: user.userId }, select: { serverId: true } }),
    db.galaxyChannel.findMany({
      where: { kind: 'DM', dmKey: { contains: user.userId } },
      orderBy: { createdAt: 'desc' },
    }),
    db.employee.findMany({
      where: { isActive: true },
      select: { id: true, name: true, role: true, extraRoles: { select: { role: true } } },
      orderBy: { name: 'asc' },
    }),
    db.galaxyPresence.findMany(),
  ])

  const memberSet = new Set(memberships.map(m => m.serverId))
  const joinedServers = allServers.filter(s => isOwner || memberSet.has(s.id))
  const discoverServers = allServers
    .filter(s => !isOwner && !memberSet.has(s.id) && s.isPublic)
    .map(s => ({ id: s.id, name: s.name, description: s.description, icon: s.icon, memberCount: s._count.members }))

  const presenceMap = new Map(presences.map(p => [p.employeeId, p]))
  const onlineCutoff = Date.now() - ONLINE_THRESHOLD_MS

  const members = staffRows
    .filter(s => s.role && ((CORE_ROLES as readonly string[]).includes(s.role) || s.extraRoles.some(er => (CORE_ROLES as readonly string[]).includes(er.role))))
    .map(s => {
      const p = presenceMap.get(s.id)
      const isOnline = Boolean(p && p.lastSeenAt.getTime() >= onlineCutoff)
      return {
        id: s.id,
        name: s.name,
        role: s.role,
        roleLabel: galaxyRoleLabel(s.role),
        roles: [s.role, ...s.extraRoles.map(er => er.role)],
        status: isOnline ? (p?.status ?? 'ONLINE') : 'OFFLINE',
        customStatus: p?.customStatus ?? null,
      }
    })

  // Keep only true DM pairs matching the userId segment
  const myDms = dmChannels
    .filter(c => (c.dmKey ?? '').split(':').includes(user.userId))
    .map(c => {
      const otherId = (c.dmKey ?? '').split(':').find(id => id !== user.userId) ?? user.userId
      const other = staffRows.find(s => s.id === otherId)
      const p = presenceMap.get(otherId)
      const isOnline = Boolean(p && p.lastSeenAt.getTime() >= onlineCutoff)
      return {
        id: c.id,
        otherId,
        otherName: other?.name ?? 'Team Member',
        otherRole: other ? galaxyRoleLabel(other.role) : '',
        online: isOnline,
      }
    })

  return json({
    me: { id: user.userId, name: user.name, role: user.role, roleLabel: galaxyRoleLabel(user.role), isOwner },
    servers: joinedServers,
    discoverServers,
    dms: myDms,
    members,
  })
}

const createServerSchema = z.object({
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(240).optional(),
  icon: z.string().trim().max(4).optional(),
  isPublic: z.boolean().default(true),
})

/**
 * POST /api/galaxy/servers — Create a new Galaxy server with starter channels.
 */
export async function POST(req: NextRequest) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  const { data, error: vErr } = await parseBody(req, createServerSchema)
  if (vErr) return vErr

  const icon = (data.icon?.trim() || data.name.split(' ').map(w => w[0]).join('')).slice(0, 3).toUpperCase()
  const server = await db.galaxyServer.create({
    data: {
      name: data.name,
      description: data.description ?? null,
      icon,
      inviteCode: makeInviteCode(),
      isPublic: data.isPublic,
      createdById: user.userId,
      members: { create: { employeeId: user.userId } },
      channels: {
        create: [
          { name: 'general', topic: `Welcome to ${data.name}`, kind: 'TEXT', sortOrder: 1 },
          { name: 'Voice Room', topic: 'Audio & hangout room', kind: 'VOICE', sortOrder: 2 },
          { name: 'Video & Screen Share', topic: 'HD video call & screen sharing', kind: 'VIDEO', sortOrder: 3 },
        ],
      },
    },
    include: {
      channels: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }], include: { participants: true } },
    },
  })

  return json({ server }, 201)
}
