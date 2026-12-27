import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { db } from '@/lib/db'
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'crypto'

export const SESSION_COOKIE = 'agencyos_session'
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7 // 7 days

export type UserType = 'EMPLOYEE' | 'CLIENT_USER'

export interface AuthUser {
  userType: UserType
  /** Alias of userId — older API code reads `user.id`. */
  id: string
  userId: string
  email: string
  name: string
  role: string
  /** ALL roles held (primary first, then extra role assignments). */
  roles: string[]
  clientId: string | null
  mustChangePassword: boolean
  isActive: boolean
}

// ── Password hashing (scrypt) ────────────────────────────────

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex')
  const hash = scryptSync(password, salt, 64).toString('hex')
  return `${salt}:${hash}`
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(':')
  if (!salt || !hash) return false
  const candidate = scryptSync(password, salt, 64)
  const expected = Buffer.from(hash, 'hex')
  if (candidate.length !== expected.length) return false
  return timingSafeEqual(candidate, expected)
}

export function generateToken(): string {
  return randomBytes(32).toString('hex')
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

// ── Sessions ─────────────────────────────────────────────────

export async function createSession(userType: UserType, userId: string): Promise<string> {
  const token = generateToken()
  await db.session.create({
    data: { token: hashToken(token), userType, userId, expiresAt: new Date(Date.now() + SESSION_TTL_MS) },
  })
  return token
}

export async function destroySession(token: string): Promise<void> {
  await db.session.deleteMany({ where: { token: hashToken(token) } })
}

/**
 * Extract an explicit `Authorization: Bearer <token>` token, if present.
 */
export function getBearerToken(req: NextRequest): string | null {
  const header = req.headers.get('authorization')
  if (!header?.startsWith('Bearer ')) return null
  const bearer = header.slice(7).trim()
  return bearer || null
}

/**
 * Extract the `agencyos_session` HttpOnly cookie value, if present.
 */
export function getCookieSessionToken(req: NextRequest): string | null {
  const value = req.cookies.get(SESSION_COOKIE)?.value?.trim()
  return value || null
}

/**
 * Return candidate session tokens in strict precedence order:
 *   1. HttpOnly `agencyos_session` cookie (preferred for browser requests so a
 *      stale or different localStorage Bearer token never overrides a valid cookie).
 *   2. `Authorization: Bearer <token>` header (fallback for explicit API clients
 *      or embedded contexts where cookies are withheld).
 */
export function getSessionTokens(req: NextRequest): string[] {
  const tokens: string[] = []
  const cookie = getCookieSessionToken(req)
  const bearer = getBearerToken(req)
  if (cookie) tokens.push(cookie)
  if (bearer && bearer !== cookie) tokens.push(bearer)
  return tokens
}

/**
 * Resolve the primary session token from a request (cookie first, Bearer fallback).
 */
export function getSessionToken(req: NextRequest): string | null {
  return getCookieSessionToken(req) ?? getBearerToken(req)
}

export async function getAuthUser(req: NextRequest): Promise<AuthUser | null> {
  for (const token of getSessionTokens(req)) {
    const user = await getAuthUserByToken(token)
    if (user) return user
  }
  return null
}

/** Token → session user lookup shared by request-based and cookie-based guards. */
export async function getAuthUserByToken(token: string): Promise<AuthUser | null> {
  const session = await db.session.findUnique({ where: { token: hashToken(token) } })
  if (!session || session.expiresAt < new Date()) return null

  if (session.userType === 'CLIENT_USER') {
    const cu = await db.clientUser.findUnique({ where: { id: session.userId } })
    if (!cu || !cu.isActive) return null
    return {
      userType: 'CLIENT_USER', id: cu.id, userId: cu.id, email: cu.email, name: cu.name,
      role: 'CLIENT', roles: ['CLIENT'],
      clientId: cu.clientId, mustChangePassword: cu.mustChangePassword, isActive: cu.isActive,
    }
  }
  if (session.userType !== 'EMPLOYEE') return null
  const emp = await db.employee.findUnique({ where: { id: session.userId }, include: { extraRoles: true } })
  if (!emp || !emp.isActive) return null
  return {
    userType: 'EMPLOYEE', id: emp.id, userId: emp.id, email: emp.email, name: emp.name,
    role: emp.role,
    roles: [emp.role, ...emp.extraRoles.map(er => er.role as string)].filter((r, i, arr) => arr.indexOf(r) === i),
    clientId: null, mustChangePassword: emp.mustChangePassword, isActive: emp.isActive,
  }
}

/** Session user shape used by lib/api.ts's withAuth wrapper. */
export type SessionUser = AuthUser

/**
 * Zero-argument session reader (cookie jar via next/headers) — resolves the
 * signed-in user of ANY type, or null. Used by lib/api.ts and server layouts.
 */
export async function getSessionUser(): Promise<SessionUser | null> {
  const jar = await cookies()
  const token = jar.get(SESSION_COOKIE)?.value ?? null
  if (!token) return null
  return getAuthUserByToken(token)
}

// ── API auth guards (server-side enforcement) ────────────────

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status })
}

export function jsonError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status })
}

export const STAFF_ROLES = ['OWNER', 'OPERATIONS_MANAGER', 'AGENCY_ADMIN', 'ACCOUNT_MANAGER', 'CLIENT_MANAGER', 'PROJECT_MANAGER', 'CLIENT_SUCCESS_MANAGER', 'PRODUCTION_COORDINATOR', 'CREATIVE_DIRECTOR', 'CONTENT_MANAGER', 'CONTENT_STRATEGIST', 'LEAD_SCRIPTWRITER', 'SCRIPTWRITER', 'COPYWRITER', 'DOP', 'PHOTOGRAPHER', 'VIDEOGRAPHER', 'CAMERA_OPERATOR', 'ASSISTANT_CAMERA', 'LIGHTING_TECHNICIAN', 'PRODUCTION_ASSISTANT', 'POST_SUPERVISOR', 'LEAD_VIDEO_EDITOR', 'VIDEO_EDITOR', 'ASSISTANT_VIDEO_EDITOR', 'MOTION_GRAPHICS_ARTIST', 'COLOUR_GRADING_ARTIST', 'SOUND_DESIGNER', 'QC_REVIEWER', 'SOCIAL_MEDIA_MANAGER', 'SOCIAL_MEDIA_EXECUTIVE', 'COMMUNITY_MANAGER', 'FINANCE_MANAGER', 'SUPPORT_FINANCE', 'ACCOUNTANT', 'WEB_DEVELOPER'] as const

/**
 * Accounts provisioned with a one-time temporary password must change it before
 * the API will serve anything beyond the essentials. This is enforced server-side
 * (never UI-only) while the shells route the user to the change-password page.
 */
const PASSWORD_CHANGE_ALLOWLIST: Array<{ method: string; path: RegExp }> = [
  { method: 'GET', path: /^\/api\/auth\/me$/ },
  { method: 'POST', path: /^\/api\/auth\/password$/ },
  { method: 'POST', path: /^\/api\/auth\/logout$/ },
  { method: 'GET', path: /^\/api\/notifications$/ },
]

function passwordChangeBlocked(req: NextRequest, user: AuthUser): NextResponse | null {
  if (!user.mustChangePassword) return null
  const path = req.nextUrl.pathname
  const method = req.method.toUpperCase()
  if (PASSWORD_CHANGE_ALLOWLIST.some(a => a.method === method && a.path.test(path))) return null
  return jsonError('Password change required before using the application', 403)
}

/** Requires an authenticated employee (any active staff role). Returns the user or a 401/403 response. */
export async function requireStaff(req: NextRequest): Promise<{ user: AuthUser; error: null } | { user: null; error: NextResponse }> {
  const user = await getAuthUser(req)
  if (!user) return { user: null, error: jsonError('Authentication required', 401) }
  if (user.userType !== 'EMPLOYEE') return { user: null, error: jsonError('Staff access required', 403) }
  const blocked = passwordChangeBlocked(req, user)
  if (blocked) return { user: null, error: blocked }
  return { user, error: null }
}

/** Requires the employee to hold one of the given roles (any held role counts). */
export async function requireRole(req: NextRequest, roles: readonly string[]): Promise<{ user: AuthUser; error: null } | { user: null; error: NextResponse }> {
  const res = await requireStaff(req)
  if (res.error) return res
  if (!res.user.roles.some(r => roles.includes(r))) return { user: null, error: jsonError('You do not have permission to perform this action', 403) }
  return res
}

// ── Audit logging ────────────────────────────────────────────

export async function audit(
  actor: { userType: string; userId?: string; name: string } | null,
  action: string,
  entityType: string,
  entityId: string | null,
  summary: string,
  metadata?: Record<string, unknown>,
): Promise<void> {
  await db.auditLog.create({
    data: {
      actorType: actor?.userType ?? 'SYSTEM',
      actorId: actor?.userId ?? null,
      actorName: actor?.name ?? 'System',
      action, entityType, entityId, summary,
      metadata: metadata ? JSON.stringify(metadata) : null,
    },
  })
}

// ── Notifications (with 5-minute identical-event dedup) ──────

export async function notify(
  userType: UserType,
  userId: string,
  type: string,
  title: string,
  body?: string,
  link?: string,
): Promise<void> {
  const dedupWindow = new Date(Date.now() - 5 * 60 * 1000)
  const dup = await db.notification.findFirst({
    where: { userType, userId, type, title, link: link ?? null, createdAt: { gte: dedupWindow } },
  })
  if (dup) return
  await db.notification.create({ data: { userType, userId, type, title, body, link } })
}

// ── Reference generators ─────────────────────────────────────

export function makeReference(prefix: string): string {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}${randomBytes(2).toString('hex').toUpperCase()}`
}
