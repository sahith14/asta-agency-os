import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole, audit, jsonError } from '@/lib/auth'
import { parseBody } from '@/lib/rbac'
import { PRICING_SETTING_KEY, pricingCatalogSchema } from '@/lib/public-pricing'
import { loadPricingCatalog } from '@/lib/public-pricing-server'

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, max-age=0' }

function jsonNoStore(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: NO_STORE_HEADERS })
}

/**
 * GET /api/pricing
 * - Public: returns published categories & items (independent INR & GBP), uncached.
 * - `?all=1`: requires OWNER or AGENCY_ADMIN and returns hidden/unavailable items too.
 */
export async function GET(req: NextRequest) {
  const url = new URL(req.url)
  const wantAll = url.searchParams.get('all') === '1'
  if (wantAll) {
    const { error } = await requireRole(req, ['OWNER', 'AGENCY_ADMIN'])
    if (error) return error
  }
  const catalog = await loadPricingCatalog(wantAll)
  return jsonNoStore({ catalog })
}

/**
 * PUT /api/pricing — OWNER / AGENCY_ADMIN only.
 * Persists the validated public pricing catalogue in AppSetting.
 */
export async function PUT(req: NextRequest) {
  const { user, error } = await requireRole(req, ['OWNER', 'AGENCY_ADMIN'])
  if (error) return error

  const { data, error: vErr } = await parseBody(req, pricingCatalogSchema)
  if (vErr) return vErr

  // Ensure unique category and item IDs
  const catIds = new Set<string>()
  const itemIds = new Set<string>()
  for (const cat of data.categories) {
    if (catIds.has(cat.id)) return jsonError(`Duplicate category id: ${cat.id}`, 400)
    catIds.add(cat.id)
    for (const item of cat.items) {
      if (itemIds.has(item.id)) return jsonError(`Duplicate service item id: ${item.id}`, 400)
      itemIds.add(item.id)
    }
  }

  await db.appSetting.upsert({
    where: { key: PRICING_SETTING_KEY },
    create: { key: PRICING_SETTING_KEY, value: JSON.stringify(data) },
    update: { value: JSON.stringify(data) },
  })

  const totalItems = data.categories.reduce((s, c) => s + c.items.length, 0)
  await audit(
    { userType: 'EMPLOYEE', userId: user.userId, name: user.name },
    'PRICING_CATALOG_UPDATED',
    'AppSetting',
    PRICING_SETTING_KEY,
    `Updated public starting-from pricing (${data.categories.length} categories, ${totalItems} services)`,
  )

  return jsonNoStore({ catalog: data })
}
