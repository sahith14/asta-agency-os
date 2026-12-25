import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { requireStaff, json, jsonError } from '@/lib/auth'
import { findDueWhatsAppReminders, isWhatsAppApiConfigured, runPaymentReminders } from '@/lib/whatsapp'

const WA_ROLES = ['OWNER', 'AGENCY_ADMIN', 'FINANCE_MANAGER'] as const

/**
 * GET /api/whatsapp/reminders?days=3
 * Shows upcoming 3-day monthly reels/invoice WhatsApp reminders + delivery logs.
 */
export async function GET(req: NextRequest) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  if (!user.roles.some(r => (WA_ROLES as readonly string[]).includes(r))) {
    return jsonError('Only the Founder or Finance team can manage WhatsApp reminders', 403)
  }

  const daysParam = Number(new URL(req.url).searchParams.get('days') ?? '3')
  const windowDays = Number.isFinite(daysParam) && daysParam >= 0 && daysParam <= 30 ? Math.floor(daysParam) : 3

  const [upcoming, logs] = await Promise.all([
    findDueWhatsAppReminders(windowDays),
    db.whatsAppLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
    }),
  ])

  return json({
    apiConfigured: isWhatsAppApiConfigured(),
    windowDays,
    upcoming,
    logs,
  })
}

/**
 * POST /api/whatsapp/reminders
 * Runs the automatic 3-day WhatsApp payment reminder job.
 * Authorised by EITHER:
 *   1. Authenticated Founder (`OWNER`) session, OR
 *   2. `Authorization: Bearer <CRON_SECRET>` header for daily cron scheduling.
 */
export async function POST(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET
  const authHeader = req.headers.get('authorization') ?? ''
  const isCron = Boolean(cronSecret && authHeader === `Bearer ${cronSecret}`)

  if (!isCron) {
    const { user, error } = await requireStaff(req)
    if (error) return error
    if (!user.roles.includes('OWNER') && !user.roles.includes('FINANCE_MANAGER')) {
      return jsonError('Only the Founder can trigger automatic WhatsApp reminders', 403)
    }
  }

  let body: { windowDays?: number } = {}
  try { body = await req.json() } catch { /* default body */ }
  const windowDays = typeof body.windowDays === 'number' && body.windowDays >= 0 && body.windowDays <= 30
    ? Math.floor(body.windowDays)
    : 3

  const summary = await runPaymentReminders(windowDays)
  return json(summary)
}
