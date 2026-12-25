import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { requireRole, audit, json } from '@/lib/auth'
import { parseBody } from '@/lib/rbac'
import { DEFAULT_SLA_SETTINGS, SLA_SETTING_KEY, slaSettingsSchema, type SlaSettings } from '@/lib/sla-settings'

export async function loadSlaSettings(): Promise<SlaSettings> {
  try {
    const row = await db.appSetting.findUnique({ where: { key: SLA_SETTING_KEY } })
    if (row?.value) {
      const parsed = slaSettingsSchema.safeParse(JSON.parse(row.value))
      if (parsed.success) return parsed.data
    }
  } catch {
    // safe fallback to defaults
  }
  return DEFAULT_SLA_SETTINGS
}

export async function GET(req: NextRequest) {
  const { error } = await requireRole(req, ['OWNER', 'AGENCY_ADMIN'])
  if (error) return error
  const settings = await loadSlaSettings()
  return json({ settings })
}

export async function PUT(req: NextRequest) {
  const { user, error } = await requireRole(req, ['OWNER', 'AGENCY_ADMIN'])
  if (error) return error
  const { data, error: vErr } = await parseBody(req, slaSettingsSchema)
  if (vErr) return vErr
  await db.appSetting.upsert({
    where: { key: SLA_SETTING_KEY },
    create: { key: SLA_SETTING_KEY, value: JSON.stringify(data) },
    update: { value: JSON.stringify(data) },
  })
  await audit(
    { userType: 'EMPLOYEE', userId: user.userId, name: user.name },
    'SLA_SETTINGS_UPDATED',
    'AppSetting',
    SLA_SETTING_KEY,
    `Updated SLA Radar thresholds (shoots ${data.shootAlertHours}h, editing ${data.editingDelayHours}h, client review ${data.clientReviewDays}d)`,
  )
  return json({ settings: data })
}
