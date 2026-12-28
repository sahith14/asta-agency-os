import { db } from '@/lib/db'
import { site } from '@/lib/site-content'
import type { MarketCode } from '@/lib/public-pricing'

export const PUBLIC_SETTING_KEYS = ['agencyName', 'supportEmail', 'defaultMarket'] as const

export interface PublicSiteSettings {
  agencyName: string
  supportEmail: string | null
  defaultMarket: MarketCode
}

const DEFAULT_PUBLIC_SETTINGS: PublicSiteSettings = {
  agencyName: site.company.name,
  supportEmail: null,
  defaultMarket: 'GB',
}

/**
 * Central server-side loader for WHITELISTED public website settings only.
 * Never returns internal settings (`internalQcChecklist`, `clientOnboardingNotes`,
 * `slaSettings`, pricing drafts, or secrets). Falls back safely when unset.
 */
export async function loadPublicSettings(): Promise<PublicSiteSettings> {
  try {
    const rows = await db.appSetting.findMany({
      where: { key: { in: [...PUBLIC_SETTING_KEYS] } },
      select: { key: true, value: true },
    })
    const map = new Map(rows.map(r => [r.key, r.value.trim()]))
    const rawName = map.get('agencyName')
    const rawEmail = map.get('supportEmail')
    const rawMarket = map.get('defaultMarket')

    const validEmail =
      rawEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail) ? rawEmail : null
    const defaultMarket: MarketCode =
      rawMarket === 'IN' || rawMarket === 'GB' ? rawMarket : DEFAULT_PUBLIC_SETTINGS.defaultMarket

    return {
      agencyName: rawName && rawName.length >= 1 ? rawName.slice(0, 120) : DEFAULT_PUBLIC_SETTINGS.agencyName,
      supportEmail: validEmail,
      defaultMarket,
    }
  } catch {
    return DEFAULT_PUBLIC_SETTINGS
  }
}
