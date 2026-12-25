import { db } from '@/lib/db'
import {
  DEFAULT_PRICING_CATALOG,
  PRICING_SETTING_KEY,
  filterPublishedCatalog,
  pricingCatalogSchema,
  type PricingCatalog,
} from '@/lib/public-pricing'

/**
 * Server-side loader for the DB-backed public pricing catalog.
 * Reads AppSetting("publicPricingCatalog") and validates it with Zod; falls
 * back gracefully to DEFAULT_PRICING_CATALOG if unset or invalid.
 */
export async function loadPricingCatalog(includeUnpublished = false): Promise<PricingCatalog> {
  let catalog: PricingCatalog = DEFAULT_PRICING_CATALOG
  try {
    const row = await db.appSetting.findUnique({ where: { key: PRICING_SETTING_KEY } })
    if (row?.value) {
      const parsed = pricingCatalogSchema.safeParse(JSON.parse(row.value))
      if (parsed.success) {
        catalog = parsed.data
      }
    }
  } catch {
    // Fall back safely to approved defaults
  }
  return includeUnpublished ? catalog : filterPublishedCatalog(catalog)
}
