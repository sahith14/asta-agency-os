import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { requireRole, audit, json, jsonError } from '@/lib/auth'
import { parseBody } from '@/lib/rbac'
import { portfolioUpdateSchema, probeEmbeddable } from '@/lib/portfolio-schema'
import { reindexPortfolioOrder } from '@/lib/portfolio-order'
import { normalizeMediaUrl, normalizeProjectUrl } from '@/lib/embeds'
import { deleteOwnedStorageAsset } from '@/lib/storage'

/** Delete an owned portfolio asset only if no other PortfolioItem references it. */
async function removeUnusedPortfolioAsset(url: string | null | undefined, excludeId: string): Promise<void> {
  const trimmed = url?.trim()
  if (!trimmed) return
  const sharedCount = await db.portfolioItem.count({
    where: {
      id: { not: excludeId },
      OR: [{ mediaUrl: trimmed }, { thumbnailUrl: trimmed }],
    },
  })
  if (sharedCount > 0) return
  await deleteOwnedStorageAsset('portfolio', trimmed)
}

const updateSchema = portfolioUpdateSchema

/** Update a portfolio item (publish/feature toggles, edits, explicit null clears). */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireRole(req, ['OWNER', 'AGENCY_ADMIN', 'ACCOUNT_MANAGER', 'CLIENT_MANAGER', 'CREATIVE_DIRECTOR'])
  if (error) return error
  const { id } = await params

  const item = await db.portfolioItem.findUnique({ where: { id } })
  if (!item) return jsonError('Portfolio item not found', 404)

  const { data, error: vErr } = await parseBody(req, updateSchema)
  if (vErr) return vErr

  // Distinguish omitted (preserve), null/empty (clear), and valid value (update).
  const patch: Record<string, unknown> = { ...data }
  for (const key of ['description', 'thumbnailUrl', 'mediaUrl', 'projectUrl'] as const) {
    if (!(key in data)) continue
    const val = data[key]
    if (val === null || val === '') {
      patch[key] = null
    } else if (typeof val === 'string') {
      if (key === 'mediaUrl') patch[key] = normalizeMediaUrl(val)
      else if (key === 'projectUrl') patch[key] = normalizeProjectUrl(val)
      else patch[key] = val
    }
  }

  // Re-probe embeddability whenever projectUrl is explicitly changed.
  if ('projectUrl' in patch) {
    const nextProjectUrl = patch.projectUrl
    patch.embeddable =
      typeof nextProjectUrl === 'string' && /^https?:\/\//i.test(nextProjectUrl)
        ? await probeEmbeddable(nextProjectUrl)
        : false
  }

  const requestedOrder = typeof data.sortOrder === 'number' ? data.sortOrder : undefined
  if (requestedOrder !== undefined) delete patch.sortOrder

  const updated = await db.$transaction(async tx => {
    if (Object.keys(patch).length > 0) {
      await tx.portfolioItem.update({ where: { id }, data: patch })
    }
    if (requestedOrder !== undefined) {
      await reindexPortfolioOrder(tx, { moveId: id, requestedPosition: requestedOrder })
    }
    return tx.portfolioItem.findUniqueOrThrow({ where: { id } })
  })
  await audit(
    { userType: 'EMPLOYEE', userId: user.userId, name: user.name },
    'PORTFOLIO_UPDATED',
    'PortfolioItem',
    id,
    `Updated portfolio item "${updated.title}"`
  )
  return json({ item: updated })
}

/** Delete a portfolio item and remove owned unshared media via central storage. */
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireRole(req, ['OWNER', 'AGENCY_ADMIN', 'ACCOUNT_MANAGER', 'CLIENT_MANAGER', 'CREATIVE_DIRECTOR'])
  if (error) return error
  const { id } = await params

  const item = await db.portfolioItem.findUnique({ where: { id } })
  if (!item) return jsonError('Portfolio item not found', 404)

  await db.$transaction(async tx => {
    await tx.portfolioItem.delete({ where: { id } })
    await reindexPortfolioOrder(tx)
  })
  await removeUnusedPortfolioAsset(item.mediaUrl, id)
  await removeUnusedPortfolioAsset(item.thumbnailUrl, id)
  await audit(
    { userType: 'EMPLOYEE', userId: user.userId, name: user.name },
    'PORTFOLIO_DELETED',
    'PortfolioItem',
    id,
    `Deleted portfolio item "${item.title}"`
  )
  return json({ ok: true })
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { error } = await requireRole(req, ['OWNER', 'AGENCY_ADMIN', 'ACCOUNT_MANAGER', 'CLIENT_MANAGER', 'CREATIVE_DIRECTOR'])
  if (error) return error
  const { id } = await params
  const item = await db.portfolioItem.findUnique({ where: { id } })
  if (!item) return jsonError('Portfolio item not found', 404)
  return json({ item })
}
