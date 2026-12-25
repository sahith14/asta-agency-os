import { NextRequest } from 'next/server'
import fs from 'fs'
import path from 'path'
import { db } from '@/lib/db'
import { requireRole, audit, json, jsonError } from '@/lib/auth'
import { parseBody } from '@/lib/rbac'
import { portfolioSchema, portfolioUpdateSchema, probeEmbeddable, UPLOAD_DIR } from '@/lib/portfolio-schema'
import { normalizeMediaUrl, normalizeProjectUrl } from '@/lib/embeds'

/** Remove a locally-uploaded media/thumbnail file from disk (uploads we own). */
function removeLocalUpload(url: string | null | undefined): void {
  if (!url) return
  const prefix = `/${UPLOAD_DIR.replace(/^public\//, '')}/` // /uploads/portfolio/
  if (!url.startsWith(prefix)) return // external URL or sample image — never touch
  const abs = path.join(process.cwd(), 'public', url.slice(1))
  // Defend against path traversal: the resolved path must stay inside the upload dir
  const dir = path.join(process.cwd(), 'public', prefix)
  if (!abs.startsWith(dir)) return
  try { fs.rmSync(abs, { force: true }) } catch { /* best-effort cleanup */ }
}

const updateSchema = portfolioUpdateSchema

/** Update a portfolio item (publish/feature toggles, edits). */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireRole(req, ['OWNER', 'AGENCY_ADMIN', 'ACCOUNT_MANAGER', 'CLIENT_MANAGER', 'CREATIVE_DIRECTOR'])
  if (error) return error
  const { id } = await params

  const item = await db.portfolioItem.findUnique({ where: { id } })
  if (!item) return jsonError('Portfolio item not found', 404)

  const { data, error: vErr } = await parseBody(req, updateSchema)
  if (vErr) return vErr

  // Re-probe embeddability when the project URL changes (explicit override wins).
  const patch = { ...data }
  if (typeof patch.mediaUrl === 'string' && patch.mediaUrl) patch.mediaUrl = normalizeMediaUrl(patch.mediaUrl)
  if (typeof patch.projectUrl === 'string' && patch.projectUrl) patch.projectUrl = normalizeProjectUrl(patch.projectUrl)
  if (typeof patch.projectUrl === 'string') {
    patch.embeddable =
      patch.projectUrl && /^https?:\/\//i.test(patch.projectUrl)
        ? await probeEmbeddable(patch.projectUrl)
        : false
  }

  const updated = await db.portfolioItem.update({ where: { id }, data: patch })
  await audit(
    { userType: 'EMPLOYEE', userId: user.userId, name: user.name },
    'PORTFOLIO_UPDATED',
    'PortfolioItem',
    id,
    `Updated portfolio item "${updated.title}"`
  )
  return json({ item: updated })
}

/** Delete a portfolio item. */
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireRole(req, ['OWNER', 'AGENCY_ADMIN', 'ACCOUNT_MANAGER', 'CLIENT_MANAGER', 'CREATIVE_DIRECTOR'])
  if (error) return error
  const { id } = await params

  const item = await db.portfolioItem.findUnique({ where: { id } })
  if (!item) return jsonError('Portfolio item not found', 404)

  await db.portfolioItem.delete({ where: { id } })
  // Reclaim disk space: drop the uploaded video/thumbnail files we served for
  // this item (best-effort — DB deletion already succeeded, files are replaceable).
  removeLocalUpload(item.mediaUrl)
  removeLocalUpload(item.thumbnailUrl)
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
