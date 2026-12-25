import { NextRequest } from 'next/server'
import { createHash } from 'crypto'
import { db } from '@/lib/db'
import { json, jsonError } from '@/lib/auth'
import { rateLimitAll } from '@/lib/rate-limit'
import { hashShareToken, checkDownloadEligibility } from '@/lib/share-tokens'
import { toEmbed } from '@/lib/embeds'

function ipKey(req: NextRequest): string {
  const fwd = req.headers.get('x-forwarded-for') ?? ''
  const ip = fwd.split(',')[0].trim() || req.headers.get('x-real-ip') || 'unknown'
  return `pub-review:${createHash('sha256').update(ip).digest('hex').slice(0, 20)}`
}

/**
 * GET /api/public/review/[token] — public client review view (no login required).
 * Exposes ONLY the exact deliverable version, safe labels, and client-visible comments.
 * Zero internal notes, financials, staff emails, or raw storage paths.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ token: string }> }) {
  const rl = rateLimitAll(ipKey(req), [{ limit: 60, windowMs: 60_000 }])
  if (!rl.ok) return jsonError('Too many requests. Please wait a moment.', 429)

  const { token } = await ctx.params
  if (!token || token.length < 24 || token.length > 128) {
    return jsonError('Invalid review link', 404)
  }

  const share = await db.reviewShareToken.findUnique({ where: { tokenHash: hashShareToken(token) } })
  if (!share) return jsonError('Review link not found', 404)
  if (share.revokedAt || share.status === 'REVOKED') {
    return json({ state: 'REVOKED', message: 'This review link has been revoked by the studio.' }, 410)
  }
  if (share.status === 'SUPERSEDED') {
    return json({ state: 'SUPERSEDED', message: 'A newer version has been prepared. Please ask your project manager for the updated review link.' }, 410)
  }
  if (share.expiresAt < new Date() || share.status === 'EXPIRED') {
    return json({ state: 'EXPIRED', message: 'This review link has expired. Please request a fresh link from your project manager.' }, 410)
  }

  const deliverable = await db.videoDeliverable.findUnique({
    where: { id: share.deliverableId },
    select: {
      id: true,
      reference: true,
      number: true,
      title: true,
      status: true,
      lockedAt: true,
      lockedVersionId: true,
      projectId: true,
      project: { select: { name: true, client: { select: { name: true } } } },
    },
  })
  const version = await db.videoVersion.findUnique({
    where: { id: share.versionId },
    select: {
      id: true,
      versionNumber: true,
      previewReference: true,
      changeSummary: true,
      reviewStatus: true,
      createdAt: true,
      comments: {
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          authorName: true,
          timecode: true,
          body: true,
          onBehalfOfClient: true,
          recordedByName: true,
          resolvedAt: true,
          createdAt: true,
        },
      },
    },
  })

  if (!deliverable || !version || !version.id) {
    return jsonError('Review content not found', 404)
  }

  await db.reviewShareToken.update({ where: { id: share.id }, data: { lastAccessedAt: new Date() } }).catch(() => {})

  const rawRef = version.previewReference ?? ''
  const isLocalUpload = rawRef.startsWith('/uploads/versions/')
  const embedUrl = !isLocalUpload && rawRef ? toEmbed(rawRef) : null
  const downloadInfo = await checkDownloadEligibility(deliverable.projectId, share)

  return json({
    state: share.status,
    expiresAt: share.expiresAt,
    deliverable: {
      reference: deliverable.reference,
      number: deliverable.number,
      title: deliverable.title,
      status: deliverable.status,
      lockedAt: deliverable.lockedAt,
      projectName: deliverable.project.name,
      clientName: deliverable.project.client.name,
    },
    version: {
      versionNumber: version.versionNumber,
      changeSummary: version.changeSummary,
      reviewStatus: version.reviewStatus,
      createdAt: version.createdAt,
      playbackKind: isLocalUpload ? 'stream' : embedUrl ? 'embed' : 'link',
      playbackUrl: isLocalUpload ? `/api/public/review/${token}/media` : embedUrl ?? rawRef,
      comments: version.comments,
    },
    canApprove: deliverable.status === 'CLIENT_REVIEW' && share.status === 'ACTIVE' && !deliverable.lockedAt,
    download: {
      allowed: downloadInfo.allowed && isLocalUpload,
      reason: downloadInfo.reason,
      url: downloadInfo.allowed && isLocalUpload ? `/api/public/review/${token}/media?download=1` : null,
    },
  })
}
