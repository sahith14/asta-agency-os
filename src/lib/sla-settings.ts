import { z } from 'zod'

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * ASTA AGENCY OS — SLA RADAR SETTINGS (stored in AppSetting: "slaRadarSettings")
 * ─────────────────────────────────────────────────────────────────────────────
 * Central configuration for all dashboard alert thresholds and toggles.
 */
export const SLA_SETTING_KEY = 'slaRadarSettings'

export const slaSettingsSchema = z.object({
  shootAlertHours: z.number().int().min(1).max(336).default(48),
  editingDelayHours: z.number().int().min(1).max(336).default(48),
  internalReviewHours: z.number().int().min(1).max(336).default(48),
  clientReviewDays: z.number().int().min(1).max(60).default(3),
  invoiceUpcomingDays: z.number().int().min(1).max(60).default(3),
  invoiceOverdueGraceDays: z.number().int().min(0).max(30).default(0),
  enableShoots: z.boolean().default(true),
  enableEditing: z.boolean().default(true),
  enableClientReview: z.boolean().default(true),
  enableInvoices: z.boolean().default(true),
})

export type SlaSettings = z.infer<typeof slaSettingsSchema>

export const DEFAULT_SLA_SETTINGS: SlaSettings = {
  shootAlertHours: 48,
  editingDelayHours: 48,
  internalReviewHours: 48,
  clientReviewDays: 3,
  invoiceUpcomingDays: 3,
  invoiceOverdueGraceDays: 0,
  enableShoots: true,
  enableEditing: true,
  enableClientReview: true,
  enableInvoices: true,
}

export function formatDurationHours(hours: number): string {
  if (hours < 24) return `${Math.max(1, Math.round(hours))}h`
  const days = Math.floor(hours / 24)
  const rem = Math.round(hours % 24)
  return rem > 0 ? `${days}d ${rem}h` : `${days}d`
}
