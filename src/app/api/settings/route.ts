import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireRole, audit } from '@/lib/auth'
import { parseBody } from '@/lib/rbac'

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, max-age=0' }

function jsonNoStore(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: NO_STORE_HEADERS })
}

// GET /api/settings — app settings (OWNER / AGENCY_ADMIN only)
export async function GET(req: NextRequest) {
  const { error } = await requireRole(req, ['OWNER', 'AGENCY_ADMIN'])
  if (error) return error
  const settings = await db.appSetting.findMany()
  const map: Record<string, string> = {}
  for (const s of settings) map[s.key] = s.value
  return jsonNoStore({ settings: map })
}

const putSchema = z.object({
  agencyName: z.string().trim().min(1).max(120).optional(),
  supportEmail: z.string().trim().email().max(200).or(z.literal('')).nullable().optional(),
  defaultMarket: z.enum(['IN', 'GB']).optional(),
  internalQcChecklist: z.string().max(4000).nullable().optional(),
  clientOnboardingNotes: z.string().max(4000).nullable().optional(),
})

export async function PUT(req: NextRequest) {
  const { user, error } = await requireRole(req, ['OWNER', 'AGENCY_ADMIN'])
  if (error) return error
  const { data, error: vErr } = await parseBody(req, putSchema)
  if (vErr) return vErr
  const touched: string[] = []
  for (const [key, value] of Object.entries(data)) {
    if (value === undefined) continue
    touched.push(key)
    if (value === null || value === '') {
      await db.appSetting.deleteMany({ where: { key } })
    } else {
      await db.appSetting.upsert({ where: { key }, create: { key, value }, update: { value } })
    }
  }
  await audit(
    { userType: 'EMPLOYEE', userId: user.userId, name: user.name },
    'SETTINGS_UPDATED',
    'AppSetting',
    null,
    `Updated settings: ${touched.join(', ') || 'none'}`,
  )
  const settings = await db.appSetting.findMany()
  const map: Record<string, string> = {}
  for (const s of settings) map[s.key] = s.value
  return jsonNoStore({ settings: map })
}
