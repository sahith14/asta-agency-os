import type { Prisma } from '@prisma/client'

type TxClient = Prisma.TransactionClient

/**
 * Re-index all portfolio items to consecutive 1-based positions (1, 2, ..., N).
 * Optionally moves `moveId` to 1-based `requestedPosition` (clamped to 1..N).
 * Only updates rows whose sortOrder actually changes.
 */
export async function reindexPortfolioOrder(
  tx: TxClient,
  opts?: { moveId?: string; requestedPosition?: number },
): Promise<void> {
  const rows = await tx.portfolioItem.findMany({
    select: { id: true, sortOrder: true },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
  })
  if (rows.length === 0) return

  const ordered = [...rows]
  if (opts?.moveId && typeof opts.requestedPosition === 'number') {
    const curIdx = ordered.findIndex(r => r.id === opts.moveId)
    if (curIdx >= 0) {
      const [moved] = ordered.splice(curIdx, 1)
      const clampedIdx = Math.max(0, Math.min(ordered.length, Math.round(opts.requestedPosition) - 1))
      ordered.splice(clampedIdx, 0, moved)
    }
  }

  for (let i = 0; i < ordered.length; i++) {
    const nextOrder = i + 1
    if (ordered[i].sortOrder !== nextOrder) {
      await tx.portfolioItem.update({
        where: { id: ordered[i].id },
        data: { sortOrder: nextOrder },
      })
    }
  }
}
