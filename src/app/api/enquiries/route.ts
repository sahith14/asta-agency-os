import { NextRequest } from 'next/server'
import { z } from 'zod'
import { createHash } from 'crypto'
import { db } from '@/lib/db'
import { audit, json, jsonError, makeReference, notify, requireStaff } from '@/lib/auth'
import { getPagination } from '@/lib/rbac'
import { rateLimitAll, rateLimit } from '@/lib/rate-limit'
import { site } from '@/lib/site-content'
import { deliverEnquiryEmail } from '@/lib/enquiry-email'

const ENQUIRY_MANAGERS = [
  'OWNER', 'AGENCY_ADMIN', 'OPERATIONS_MANAGER',
  'ACCOUNT_MANAGER', 'CLIENT_MANAGER', 'PROJECT_MANAGER', 'CLIENT_SUCCESS_MANAGER',
] as const

const ENQUIRY_STATUSES = ['NEW', 'IN_PROGRESS', 'FOLLOW_UP', 'QUALIFIED', 'CONVERTED', 'CLOSED'] as const

/**
 * GET /api/enquiries — authenticated staff read of website enquiries.
 * Supports ?status=<STATUS>&q=<search>&page=<n>&pageSize=<n>.
 */
export async function GET(req: NextRequest) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  if (!user.roles.some(r => (ENQUIRY_MANAGERS as readonly string[]).includes(r))) {
    return jsonError('You do not have permission to view website enquiries', 403)
  }

  const url = new URL(req.url)
  const { skip, take, page, pageSize } = getPagination(url)
  const status = url.searchParams.get('status')
  if (status && !(ENQUIRY_STATUSES as readonly string[]).includes(status)) {
    return jsonError(`Invalid enquiry status: ${status}`, 400)
  }
  const q = url.searchParams.get('q')?.trim()

  const where = {
    ...(status ? { status } : {}),
    ...(q
      ? {
          OR: [
            { name: { contains: q, mode: 'insensitive' as const } },
            { email: { contains: q, mode: 'insensitive' as const } },
            { phone: { contains: q, mode: 'insensitive' as const } },
            { companyName: { contains: q, mode: 'insensitive' as const } },
            { reference: { contains: q, mode: 'insensitive' as const } },
            { service: { contains: q, mode: 'insensitive' as const } },
          ],
        }
      : {}),
  }

  const [total, enquiries, grouped] = await Promise.all([
    db.siteEnquiry.count({ where }),
    db.siteEnquiry.findMany({
      where,
      skip,
      take,
      orderBy: { createdAt: 'desc' },
    }),
    db.siteEnquiry.groupBy({ by: ['status'], _count: { _all: true } }),
  ])

  const countsByStatus: Record<string, number> = {}
  for (const g of grouped) countsByStatus[g.status] = g._count._all

  return json({ total, page, pageSize, enquiries, countsByStatus })
}

/**
 * PUBLIC endpoint — website enquiry submission. No authentication.
 * Protections: sliding-window rate limits (per hashed IP + global),
 * honeypot field, submit-speed trap, message heuristics, strict zod validation.
 * Raw visitor IPs are never stored — only a salted-sha256 digest used for abuse tracking.
 */

const SERVICE_VALUES = site.contact.services as unknown as string[]

const enquirySchema = z
  .object({
    name: z.string().trim().min(2, 'Please enter your name').max(120),
    email: z.string().trim().email('Enter a valid email address').max(200).optional(),
    phone: z.string().trim().min(5).max(40).optional(),
    companyName: z.string().trim().max(160).optional(),
    service: z.string().refine(v => SERVICE_VALUES.includes(v), 'Choose a service from the list'),
    market: z.enum(['IN', 'GB']).optional(),
    budget: z.string().trim().max(120).optional(),
    timeline: z.string().trim().max(120).optional(),
    message: z.string().trim().min(20, 'Please describe your project (at least 20 characters)').max(4000),
    contactMethod: z.enum(['EMAIL', 'PHONE', 'NO_PREFERENCE']).default('NO_PREFERENCE'),
    consent: z.literal(true, { error: 'We need your consent to store this enquiry' }),
    // Honeypot + timing — see handler
    website: z.string().max(200).optional().default(''),
    formAgeMs: z.number().int().min(0).max(24 * 3600 * 1000).default(0),
  })
  .refine(d => !!d.email || !!d.phone, { error: 'Provide an email address or a phone number', path: ['email'] })
  .refine(d => (d.contactMethod === 'EMAIL' ? !!d.email : true), { error: 'Email required when email is the preferred contact method', path: ['email'] })
  .refine(d => (d.contactMethod === 'PHONE' ? !!d.phone : true), { error: 'Phone required when phone is the preferred contact method', path: ['phone'] })

function clientIpHash(req: NextRequest): string {
  const fwd = req.headers.get('x-forwarded-for') ?? ''
  const ip = fwd.split(',')[0].trim() || req.headers.get('x-real-ip') || 'unknown'
  return createHash('sha256').update(`enquiry-v1:${ip}`).digest('hex')
}

export async function POST(req: NextRequest) {
  const ipHash = clientIpHash(req)

  // 1) Rate limits — 5/hour and 12/day per hashed IP; 150/day global circuit breaker.
  const rl = rateLimitAll(ipHash, [
    { limit: 5, windowMs: 3600_000 },
    { limit: 12, windowMs: 24 * 3600_000 },
  ])
  const globalRl = rateLimit('enq-global-circuit', 150, 24 * 3600_000)
  if (!rl.ok || !globalRl.ok) {
    const retry = Math.max(rl.retryAfterSec, globalRl.retryAfterSec)
    return jsonError(`Too many enquiries submitted. Please try again later (${Math.ceil(retry / 60)} minutes).`, 429)
  }

  // 2) Validation
  const { data, error: vErr } = await (async () => {
    let raw: unknown
    try {
      raw = await req.json()
    } catch {
      return { data: null, error: 'Invalid request body' as const }
    }
    const parsed = enquirySchema.safeParse(raw)
    if (!parsed.success) {
      const first = parsed.error.issues[0]
      return { data: null, error: `${first?.path?.join('.') ?? 'form'} — ${first?.message ?? 'validation failed'}` as const }
    }
    return { data: parsed.data, error: null }
  })()
  if (vErr) return jsonError(vErr, 400)

  // 3) Spam traps — honeypot filled or submitted inhumanly fast.
  //    Reply with a normal success so bots learn nothing; nothing is stored.
  if (data.website.trim() !== '' || data.formAgeMs < 1500) {
    return json({ ok: true, reference: null })
  }

  // 4) Cheap message heuristic: excessive links are characteristic of spam.
  const linkCount = (data.message.match(/https?:\/\//g) ?? []).length
  if (linkCount > 8) {
    return jsonError('Your message contains too many links. Please summarise and send fewer references.', 400)
  }

  // 5) Duplicate-submission guard (same service + contact + message within 2 minutes)
  const dupWindow = new Date(Date.now() - 2 * 60 * 1000)
  const dupWhere = data.email
    ? { email: data.email, service: data.service, message: data.message, createdAt: { gte: dupWindow } }
    : data.phone
      ? { phone: data.phone, service: data.service, message: data.message, createdAt: { gte: dupWindow } }
      : null
  if (dupWhere) {
    const existing = await db.siteEnquiry.findFirst({ where: dupWhere, select: { reference: true, emailStatus: true } })
    if (existing) {
      return json({ ok: true, reference: existing.reference, duplicate: true }, 200)
    }
  }

  const reference = makeReference('ENQ')
  const enquiry = await db.siteEnquiry.create({
    data: {
      reference,
      name: data.name,
      email: data.email ?? null,
      phone: data.phone ?? null,
      companyName: data.companyName ?? null,
      service: data.service,
      market: data.market ?? null,
      budget: data.budget || null,
      timeline: data.timeline || null,
      message: data.message,
      contactMethod: data.contactMethod,
      emailStatus: 'PENDING',
      ipHash,
      userAgent: (req.headers.get('user-agent') ?? '').slice(0, 300) || null,
    },
  })

  // Record in audit log (visitor actions are attributed to SYSTEM, never to a staff actor)
  await audit(null, 'PUBLIC_ENQUIRY_RECEIVED', 'SiteEnquiry', enquiry.id, `New website enquiry ${reference} — ${data.service}`)

  // Alert active owners & agency admins (including multi-role extra assignments)
  const recipients = await db.employee.findMany({
    where: {
      isActive: true,
      OR: [
        { role: { in: ['OWNER', 'AGENCY_ADMIN'] } },
        { extraRoles: { some: { role: { in: ['OWNER', 'AGENCY_ADMIN'] } } } },
      ],
    },
    select: { id: true },
  })
  await Promise.all(
    recipients.map(o =>
      notify('EMPLOYEE', o.id, 'ENQUIRY', 'New website enquiry', `${data.name} — ${data.service}`, '/app/enquiries')
    )
  )

  // Deliver email notification server-side — failure never drops or blocks the saved enquiry.
  let emailStatus: 'SENT' | 'FAILED' | 'NOT_CONFIGURED' = 'FAILED'
  try {
    const outcome = await deliverEnquiryEmail(enquiry.id, null)
    emailStatus = outcome.status
  } catch (err) {
    console.error('[enquiries] email delivery error:', err instanceof Error ? err.message : 'unknown')
  }

  // Do NOT expose internal email provider errors or credentials to public visitors.
  return json({ ok: true, reference, emailStatus }, 201)
}
