/**
 * Central seasonal homepage configuration.
 *
 * Only affects the public homepage (`/`). All other public pages, portfolio
 * previews, the client portal, and the internal Agency OS stay untouched.
 *
 * Controls:
 *  - Set `enabled: false` to turn the seasonal theme off immediately.
 *  - Adjust `start` / `end` (in `timeZone`) for future seasons.
 *  - Optional runtime env override: `NEXT_PUBLIC_FESTIVE_HOME=on` or `off`.
 */
export const FESTIVE_CONFIG = {
  enabled: true,
  start: '2026-12-27T00:00',
  end: '2027-01-03T00:00',
  timeZone: 'Asia/Kolkata',
  greetingTop: 'Merry Christmas',
  greetingBottom: '& Happy New Year',
} as const

/** Format a Date into `YYYY-MM-DDTHH:mm` in the configured timezone. */
function formatLocalKey(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)

  const v: Record<string, string> = {}
  for (const p of parts) {
    if (p.type !== 'literal') v[p.type] = p.value
  }
  return `${v.year}-${v.month}-${v.day}T${v.hour}:${v.minute}`
}

/**
 * Runtime check whether the seasonal homepage theme should be active.
 * Evaluated in the browser and at request time — never frozen at build time.
 */
export function isFestiveActive(now: Date = new Date()): boolean {
  const envOverride = process.env.NEXT_PUBLIC_FESTIVE_HOME?.trim().toLowerCase()
  if (envOverride === 'off' || envOverride === 'false' || envOverride === '0') return false
  if (envOverride === 'on' || envOverride === 'true' || envOverride === '1') return true
  if (!FESTIVE_CONFIG.enabled) return false

  const current = formatLocalKey(now, FESTIVE_CONFIG.timeZone)
  return current >= FESTIVE_CONFIG.start && current < FESTIVE_CONFIG.end
}
