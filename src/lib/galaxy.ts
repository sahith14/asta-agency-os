import { randomBytes } from 'crypto'
import { db } from '@/lib/db'
import { CORE_ROLES, ROLE_LABELS } from '@/lib/constants'

export function makeInviteCode(): string {
  return `AST-${randomBytes(4).toString('hex').toUpperCase()}`
}

export function makeDmKey(a: string, b: string): string {
  return [a, b].sort().join(':')
}

export const STALE_VOICE_MS = 35_000
export const ONLINE_THRESHOLD_MS = 90_000

/**
 * Ensures the default agency server ("ASTA HQ") exists with clean channels
 * tailored to the 5 core roles. Idempotent and safe on concurrent calls.
 */
export async function ensureDefaultGalaxyServers(creatorId: string) {
  const existing = await db.galaxyServer.findFirst({ where: { isDefault: true } })
  if (existing) return existing

  const hq = await db.galaxyServer.create({
    data: {
      name: 'ASTA HQ',
      description: 'Main studio hub for Founder, Content, Camera, Editing & Social teams.',
      icon: 'AG',
      inviteCode: makeInviteCode(),
      isPublic: true,
      isDefault: true,
      createdById: creatorId,
      channels: {
        create: [
          { name: 'announcements', topic: 'Studio updates and important notices from the Founder.', kind: 'TEXT', sortOrder: 1 },
          { name: 'general', topic: 'Daily team conversation and quick check-ins.', kind: 'TEXT', sortOrder: 2 },
          { name: 'content-room', topic: 'Scripts, hooks, ideas, and briefs.', kind: 'TEXT', sortOrder: 3 },
          { name: 'camera-dept', topic: 'Shoots, gear, call sheets, and footage handoffs.', kind: 'TEXT', sortOrder: 4 },
          { name: 'editing-suite', topic: 'Cuts, feedback, colour, sound, and exports.', kind: 'TEXT', sortOrder: 5 },
          { name: 'social-hub', topic: 'Captions, hashtags, scheduling, and launches.', kind: 'TEXT', sortOrder: 6 },
          { name: 'Lounge', topic: 'Drop-in voice chat anytime.', kind: 'VOICE', sortOrder: 10 },
          { name: 'Shoot Sync', topic: 'Pre-shoot briefing and live location calls.', kind: 'VOICE', sortOrder: 11 },
          { name: 'Edit Review Room', topic: 'HD video call & 1080p60 screen sharing for live cut reviews.', kind: 'VIDEO', sortOrder: 12 },
        ],
      },
    },
  })

  // Add active core-role employees into ASTA HQ automatically
  const staff = await db.employee.findMany({
    where: { isActive: true, role: { in: CORE_ROLES as unknown as never[] } },
    select: { id: true },
  })
  if (staff.length > 0) {
    await db.galaxyMember.createMany({
      data: staff.map(s => ({ serverId: hq.id, employeeId: s.id })),
      skipDuplicates: true,
    })
  }

  return hq
}

/**
 * Ensures the requesting user is a member of the default server.
 */
export async function ensureMemberOfDefault(employeeId: string) {
  const hq = await ensureDefaultGalaxyServers(employeeId)
  const mem = await db.galaxyMember.findUnique({
    where: { serverId_employeeId: { serverId: hq.id, employeeId } },
  })
  if (!mem) {
    await db.galaxyMember.create({ data: { serverId: hq.id, employeeId } }).catch(() => {})
  }
  return hq
}

export async function canAccessChannel(channelId: string, employeeId: string, roles: string[]): Promise<{
  ok: boolean
  channel: { id: string; serverId: string | null; kind: string; dmKey: string | null; name: string; topic: string | null } | null
}> {
  const channel = await db.galaxyChannel.findUnique({
    where: { id: channelId },
    select: { id: true, serverId: true, kind: true, dmKey: true, name: true, topic: true },
  })
  if (!channel) return { ok: false, channel: null }
  if (channel.kind === 'DM') {
    const allowed = channel.dmKey?.split(':').includes(employeeId) ?? false
    return { ok: allowed, channel }
  }
  if (!channel.serverId) return { ok: false, channel }
  if (roles.includes('OWNER')) return { ok: true, channel }
  const mem = await db.galaxyMember.findUnique({
    where: { serverId_employeeId: { serverId: channel.serverId, employeeId } },
  })
  return { ok: Boolean(mem), channel }
}

export function galaxyRoleLabel(role: string): string {
  return ROLE_LABELS[role] ?? role.replaceAll('_', ' ')
}

export async function pruneStaleVoiceAndSignals() {
  const voiceCutoff = new Date(Date.now() - STALE_VOICE_MS)
  const sigCutoff = new Date(Date.now() - 120_000)
  await Promise.all([
    db.galaxyVoiceParticipant.deleteMany({ where: { lastHeartbeatAt: { lt: voiceCutoff } } }).catch(() => {}),
    db.galaxySignal.deleteMany({ where: { createdAt: { lt: sigCutoff } } }).catch(() => {}),
  ])
}
