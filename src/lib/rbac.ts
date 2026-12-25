import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { AsyncLocalStorage } from 'node:async_hooks'
import { ZodSchema, ZodError } from 'zod'
import { jsonError, SESSION_COOKIE, getAuthUserByToken, type AuthUser } from '@/lib/auth'
import { ROLES } from '@/lib/constants'

// Server re-export of the client-safe capability matrix so existing server
// imports keep working. Client components must import from './rbac-shared'.
export {
  can,
  roleCan,
  isGlobalReader,
  anyGlobalReader,
  isSuperAdmin,
  type Capability,
  type AuthUserLike,
} from './rbac-shared'

// ── Validation helper ────────────────────────────────────────

/**
 * Parse a JSON request body against a zod schema. Returns a 400 json response
 * on invalid JSON or validation failure — handlers can early-return the error.
 */
export async function parseBody<T>(req: NextRequest, schema: ZodSchema<T>): Promise<{ data: T; error: null } | { data: null; error: ReturnType<typeof jsonError> }> {
  let raw: unknown
  try {
    raw = await req.json()
  } catch {
    return { data: null, error: jsonError('Invalid JSON body', 400) }
  }
  const parsed = schema.safeParse(raw)
  if (!parsed.success) {
    const first = parsed.error.issues[0]
    const path = first?.path?.join('.') ?? 'body'
    return { data: null, error: jsonError(`Invalid input: ${path} — ${first?.message ?? 'validation failed'}`, 400) }
  }
  return { data: parsed.data, error: null }
}

// ── Pagination helper ────────────────────────────────────────

/** Pagination helper: page (1-based), pageSize (max 100). */
export function getPagination(url: URL): { skip: number; take: number; page: number; pageSize: number } {
  const page = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1)
  const pageSize = Math.min(100, Math.max(1, Number(url.searchParams.get('pageSize') ?? 25) || 25))
  return { skip: (page - 1) * pageSize, take: pageSize, page, pageSize }
}

// ── Throw-style API toolkit (restored — task MONO-2 backend repair) ──────────
//
// Roughly fifty API routes (all /api/portal/**, tickets, change-requests,
// assets, activity …) import a THROW-STYLE toolkit from '@/lib/rbac':
// withApi/ok/ApiError/requireUser/requireEmployee/requireRole/…
// These helpers were lost from this module at some point, leaving those routes
// crashing at runtime (verified: /api/activity returned 500). The
// implementations below restore the exact contracts the call sites use.

/** Error class thrown inside withApi handlers — mapped to a JSON response. */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

/** Success response — JSON 200. */
export function ok(data: unknown, status = 200) {
  return NextResponse.json(data, { status })
}

/** Throw a 404 — used as `if (!record) notFound()` inside withApi handlers. */
export function notFound(): never {
  throw new ApiError(404, 'Not found', 'NOT_FOUND')
}

/** Assert a record/permission was found — otherwise a uniform 404 (no existence leak). */
export function assertOwnershipOrNotFound(found: boolean): asserts found {
  if (!found) throw new ApiError(404, 'Not found', 'NOT_FOUND')
}

/** Extract the caller IP for rate limiting / audit metadata (never stored raw). */
export function getIp(req: NextRequest): string {
  const fwd = req.headers.get('x-forwarded-for') ?? ''
  return fwd.split(',')[0].trim() || req.headers.get('x-real-ip') || 'unknown'
}

/**
 * Request-scoped storage so the zero-argument guards (requireUser() etc.)
 * can read the original NextRequest inside a withApi handler — including
 * the Bearer-header path and the password-change gate which need req context.
 */
const requestStore = new AsyncLocalStorage<NextRequest>()

/** Resolve the authenticated user from the ALS request, or cookies() fallback. */
async function loadAuthUser(): Promise<{ user: AuthUser | null; req: NextRequest | null }> {
  const req = requestStore.getStore() ?? null
  if (req) {
    const header = req.headers.get('authorization')
    const bearer = header?.startsWith('Bearer ') ? header.slice(7).trim() : null
    const token = bearer ?? req.cookies.get(SESSION_COOKIE)?.value ?? null
    if (!token) return { user: null, req }
    return { user: await getAuthUserByToken(token), req }
  }
  // Fallback (no ALS context): cookie jar from next/headers.
  const jar = await cookies()
  const token = jar.get(SESSION_COOKIE)?.value ?? null
  if (!token) return { user: null, req }
  return { user: await getAuthUserByToken(token), req }
}

/**
 * Authenticated user of ANY type (employee or client) — 401 when missing.
 * Mirrors auth.requireStaff's server-side password-change gate.
 */
export async function requireUser(): Promise<AuthUser> {
  const { user, req } = await loadAuthUser()
  if (!user) throw new ApiError(401, 'Authentication required', 'UNAUTHENTICATED')
  if (user.mustChangePassword && req) {
    const path = req.nextUrl.pathname
    const method = req.method.toUpperCase()
    const allowlisted =
      (method === 'GET' && /^\/api\/auth\/me$/.test(path)) ||
      (method === 'POST' && /^\/api\/auth\/password$/.test(path)) ||
      (method === 'POST' && /^\/api\/auth\/logout$/.test(path)) ||
      (method === 'GET' && /^\/api\/notifications$/.test(path))
    if (!allowlisted) {
      throw new ApiError(403, 'Password change required before using the application', 'PASSWORD_CHANGE_REQUIRED')
    }
  }
  return user
}

/** Staff-only guard (internal-only application — every session resolves to an employee). */
export async function requireEmployee(): Promise<AuthUser> {
  const user = await requireUser()
  if (user.userType !== 'EMPLOYEE') {
    throw new ApiError(403, 'Staff access required', 'FORBIDDEN')
  }
  return user
}

/** Throw-style role guard: `const user = await requireRole([ROLES.FOUNDER])`. */
export async function requireRole(roles: readonly string[]): Promise<AuthUser> {
  const user = await requireEmployee()
  if (!user.roles.some(r => roles.includes(r))) {
    throw new ApiError(403, 'You do not have permission to perform this action', 'FORBIDDEN')
  }
  return user
}

/** True when the caller is the FOUNDER (OWNER) — unrestricted, audited super-user. */
export function isFounder(user: AuthUser): boolean {
  return user.roles.includes(ROLES.FOUNDER)
}

/** True when the caller is the Founder or the authorised Super Admin (AGENCY_ADMIN). */
export function isFounderOrSuperAdmin(user: AuthUser): boolean {
  return user.roles.includes(ROLES.FOUNDER) || user.roles.includes(ROLES.AGENCY_ADMIN)
}

/**
 * Synchronous RBAC asserts used INSIDE handlers that already resolved a user
 * (e.g. withAuth-style wrappers): `requireFounder(user); requireModule(user, 'billing')`.
 * They throw ApiError so the surrounding wrapper maps them to JSON responses.
 */
export function requireFounder(user: AuthUser): void {
  if (!isFounder(user)) {
    throw new ApiError(403, 'Founder access required', 'FORBIDDEN')
  }
}

/**
 * Module-level gate for restricted feature areas. Revenue summaries, the
 * audit trail and system settings are founder/super-admin only; finance
 * records (invoices/payments/expenses) additionally open to the finance team.
 */
const MODULE_ROLES: Record<string, readonly string[]> = {
  billing: [ROLES.FOUNDER, ROLES.AGENCY_ADMIN, ROLES.FINANCE_MANAGER, ROLES.SUPPORT_FINANCE, ROLES.ACCOUNTANT],
  reports: [ROLES.FOUNDER, ROLES.AGENCY_ADMIN, ROLES.OPERATIONS_MANAGER, ROLES.CLIENT_MANAGER, ROLES.PROJECT_MANAGER, ROLES.ACCOUNT_MANAGER, ROLES.SUPPORT_FINANCE, ROLES.ACCOUNTANT, ROLES.CREATIVE_DIRECTOR, ROLES.CONTENT_MANAGER],
  settings: [ROLES.FOUNDER, ROLES.AGENCY_ADMIN],
  portfolio: [ROLES.FOUNDER, ROLES.AGENCY_ADMIN, ROLES.CLIENT_MANAGER, ROLES.CREATIVE_DIRECTOR, ROLES.ACCOUNT_MANAGER],
}

export function requireModule(user: AuthUser, moduleKey: string): void {
  const allowed = MODULE_ROLES[moduleKey] ?? [ROLES.FOUNDER]
  if (!user.roles.some(r => allowed.includes(r))) {
    throw new ApiError(403, `You do not have access to the ${moduleKey} module`, 'FORBIDDEN')
  }
}

/**
 * Internal project-read scoping (used by scopedProjectOr404):
 *  - FOUNDER / global readers: always.
 *  - WEB_DEVELOPER (only if no global read role): only projects they manage.
 *  - Other staff roles: allowed.
 */
export async function canReadProject(
  user: AuthUser,
  project: { id: string; clientId: string | null; managerId?: string | null; assignedToId?: string | null },
): Promise<boolean> {
  if (isFounder(user)) return true
  const ownerId = project.managerId ?? project.assignedToId ?? null
  if (user.roles.includes(ROLES.WEB_DEVELOPER) && !user.roles.some(r => r !== ROLES.WEB_DEVELOPER)) {
    return ownerId === user.userId
  }
  return true
}

/**
 * Wrap a route handler: runs it inside the request-scoped ALS, passes
 * NextResponse values through, wraps plain data in ok(), and maps ApiError /
 * Zod issues / unexpected failures onto uniform JSON responses.
 */
export function withApi<Ctx = unknown>(
  handler: (req: NextRequest, ctx: Ctx) => Promise<Response | unknown> | Response | unknown,
) {
  return async (req: NextRequest, ctx: Ctx): Promise<NextResponse> => {
    return requestStore.run(req, async () => {
      try {
        const result = await handler(req, ctx)
        if (result instanceof Response) return result as NextResponse
        return ok(result)
      } catch (err) {
        if (err instanceof ApiError) {
          return NextResponse.json(
            { error: err.message, ...(err.code ? { code: err.code } : {}) },
            { status: err.status },
          )
        }
        if (err instanceof ZodError) {
          const first = err.issues[0]
          const path = first?.path?.join('.') ?? 'body'
          return NextResponse.json(
            { error: `Invalid input: ${path} — ${first?.message ?? 'validation failed'}`, code: 'VALIDATION' },
            { status: 400 },
          )
        }
        console.error('[api] unhandled error:', err)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
      }
    })
  }
}
