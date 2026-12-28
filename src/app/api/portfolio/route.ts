import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { requireRole, audit, json, jsonError } from '@/lib/auth'
import { parseBody } from '@/lib/rbac'
import { portfolioSchema, probeEmbeddable } from '@/lib/portfolio-schema'
import { reindexPortfolioOrder } from '@/lib/portfolio-order'
import { normalizeMediaUrl, normalizeProjectUrl } from '@/lib/embeds'

/** Portfolio content management — staff only (portfolio.manage capability). */

/** Staff list — includes unpublished items. */
export async function GET(req: NextRequest) {
  const { error } = await requireRole(req, ['OWNER', 'AGENCY_ADMIN', 'ACCOUNT_MANAGER', 'CLIENT_MANAGER', 'CREATIVE_DIRECTOR'])
  if (error) return error
  const items = await db.portfolioItem.findMany({
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
  })
  return json({ items })
}

/** Create a portfolio item. */
export async function POST(req: NextRequest) {
  const { user, error } = await requireRole(req, ['OWNER', 'AGENCY_ADMIN', 'ACCOUNT_MANAGER', 'CLIENT_MANAGER', 'CREATIVE_DIRECTOR'])
  if (error) return error
  const { data, error: vErr } = await parseBody(req, portfolioSchema)
  if (vErr) return vErr

  // Social video/site links (YouTube watch, Instagram reels, Vimeo) are stored
  // as their official embed player URLs so they render inline on the public site.
  if (typeof data.mediaUrl === 'string' && data.mediaUrl) data.mediaUrl = normalizeMediaUrl(data.mediaUrl)
  if (typeof data.projectUrl === 'string' && data.projectUrl) data.projectUrl = normalizeProjectUrl(data.projectUrl)

  // Auto-detect whether the live site allows iframe embedding (WORK preview).
  const embeddable = data.projectUrl && /^https?:\/\//i.test(data.projectUrl)
    ? await probeEmbeddable(data.projectUrl)
    : false

  const item = await db.$transaction(async tx => {
    const existingCount = await tx.portfolioItem.count()
    const requestedOrder = typeof data.sortOrder === 'number' && data.sortOrder > 0
      ? data.sortOrder
      : existingCount + 1
    const created = await tx.portfolioItem.create({
      data: { ...data, sortOrder: existingCount + 1, embeddable, createdById: user.userId },
    })
    await reindexPortfolioOrder(tx, { moveId: created.id, requestedPosition: requestedOrder })
    return tx.portfolioItem.findUniqueOrThrow({ where: { id: created.id } })
  })
  await audit(
    { userType: 'EMPLOYEE', userId: user.userId, name: user.name },
    'PORTFOLIO_CREATED',
    'PortfolioItem',
    item.id,
    `Created portfolio item "${item.title}" (${data.published ? 'published' : 'draft'})`
  )
  return json({ item }, 201)
}

export async function PUT() {
  return jsonError('Method not allowed — use /api/portfolio/[id]', 405)
}
