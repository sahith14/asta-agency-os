import { NextRequest } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireStaff, audit, hashPassword, generateToken, json, jsonError } from '@/lib/auth'
import { can, anyGlobalReader, getPagination, parseBody } from '@/lib/rbac'
import { publicOrigin } from '@/lib/public-origin'
import { buildWaMeLink, normalizeWhatsAppNumber } from '@/lib/whatsapp'

export async function GET(req: NextRequest) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  // Client directory restricted to client-facing / management / finance roles
  // (delivery roles see client names via their assigned projects only).
  // Multi-role aware: any held role that manages clients or reads globally grants access.
  if (!anyGlobalReader(user.roles) && !can(user, 'clients.manage')) {
    return jsonError('You do not have permission to view the client directory', 403)
  }
  const url = new URL(req.url)
  const { skip, take } = getPagination(url)
  const search = url.searchParams.get('q')?.trim()
  const where = {
    isActive: true,
    ...(search ? { OR: [
      { name: { contains: search, mode: 'insensitive' as const } },
      { contactName: { contains: search, mode: 'insensitive' as const } },
      { contactEmail: { contains: search, mode: 'insensitive' as const } },
    ] } : {}),
  }
  const [total, clients] = await Promise.all([
    db.client.count({ where }),
    db.client.findMany({
      where, skip, take,
      include: { _count: { select: { projects: true, invoices: true } } },
      orderBy: { name: 'asc' },
    }),
  ])
  return json({ total, clients })
}

const createSchema = z.object({
  name: z.string().min(1).max(160),
  businessCategory: z.enum(['Restaurant', 'Cafe / Coffee Shop', 'Food and Beverage', 'Real Estate / Property', 'Retail', 'Hospitality', 'Corporate', 'Events', 'Personal Brand', 'Automotive', 'Healthcare / Professional Services', 'Other']).default('Other'),
  contactName: z.string().max(120).optional(),
  contactEmail: z.string().email().max(200).optional(),
  contactPhone: z.string().max(60).optional(),
  address: z.string().max(400).optional(),
  logoUrl: z.string().max(500).optional(),
  brandColors: z.string().max(500).optional(), // JSON array of hex colours
  brandGuidelines: z.string().max(2000).optional(),
  socialLinks: z.string().max(2000).optional(), // JSON { instagram, youtube, ... }
  website: z.string().max(300).optional(),
  location: z.string().max(200).optional(),
  communicationNotes: z.string().max(2000).optional(),
  billingEmail: z.string().max(200).optional(),
  billingAddress: z.string().max(400).optional(),
  notes: z.string().max(4000).optional(),
})

export async function POST(req: NextRequest) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  if (!can(user, 'clients.manage')) return json({ error: 'You do not have permission to create clients' }, 403)
  const { data, error: vErr } = await parseBody(req, createSchema)
  if (vErr) return vErr

  const client = await db.client.create({ data })

  // Auto-generate Client Portal login details (random temporary password shown ONCE)
  const slug = client.name.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 18) || 'client'
  const phoneDigits = normalizeWhatsAppNumber(client.contactPhone)
  const baseEmail = (client.contactEmail?.trim().toLowerCase()) || `${slug}.${client.id.slice(-4)}@client.asta.local`
  let loginEmail = baseEmail
  const emailTaken = await db.clientUser.findUnique({ where: { email: loginEmail } })
  if (emailTaken) loginEmail = `${slug}.${client.id.slice(-5)}@client.asta.local`

  const temporaryPassword = generateToken().slice(0, 12)
  await db.clientUser.create({
    data: {
      clientId: client.id,
      name: client.contactName?.trim() || client.name,
      email: loginEmail,
      phone: client.contactPhone ?? null,
      passwordHash: hashPassword(temporaryPassword),
      mustChangePassword: true,
      isActive: true,
    },
  })

  const portalUrl = `${publicOrigin(req)}/login`
  const welcomeMsg =
    `Hi ${client.contactName?.trim() || client.name},\n\n` +
    `Welcome to *ASTA Agency*! Your client portal login is ready:\n\n` +
    `Link: ${portalUrl}\n` +
    `Email: ${loginEmail}\n` +
    `Temporary Password: ${temporaryPassword}\n\n` +
    `You can track your reels, videos, and payments anytime. Please keep these details safe!`
  const waLink = phoneDigits ? buildWaMeLink(phoneDigits, welcomeMsg) : null

  await audit(
    { userType: 'EMPLOYEE', userId: user.userId, name: user.name },
    'CLIENT_CREATED',
    'Client',
    client.id,
    `Created client ${client.name} with auto-generated portal login (${loginEmail})`,
  )
  return json({
    client,
    clientLogin: {
      email: loginEmail,
      phone: client.contactPhone ?? null,
      temporaryPassword,
      portalUrl,
      waLink,
    },
  }, 201)
}
