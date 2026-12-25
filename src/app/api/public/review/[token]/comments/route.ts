import { NextRequest } from 'next/server'
import { createHash } from 'crypto'
import { z } from 'zod'
import { db } from '@/lib/db'
import { json, jsonError } from '@/lib/auth'
import { rateLimitAll } from '@/lib/rate-limit'
import { hashShareToken } from '@/lib/share-tokens'

const schema = z.object({
  clientName: z.string().trim().min(2).max(120),
  timecode: z.string().regex(/^\d{2}:\d{2}$/, 'Timecode must be MM:SS').optional(),
  body: z.string().trim().min(2).max(2000),
})

export async function POST(req: NextRequest, ctx: { params: Promise<{ token: string }> }) {
  const fwd = req.headers.get('x-forwarded-for') ?? ''
  const ip = fwd.split(',')[0].trim() || req.headers.get('x-real-ip') || 'unknown'
  const rl = rateLimitAll(`pub-comment:${createHash('sha256').update(ip).digest('hex').slice(0, 20)}`, [{ limit: 25, windowMs: 60_000 }])
  if (!rl.ok) return jsonError('Too many comments submitted. Please wait a moment.', 429)

  const { token } = await ctx.params
  const share = await db.reviewShareToken.findUnique({ where: { tokenHash: hashShareToken(token) } })
  if (!share || share.revokedAt || ['REVOKED', 'SUPERSEDED', 'EXPIRED'].includes(share.status) || share.expiresAt < new Date()) {
    return jsonError('This review link is no longer active', 410)
  }

  let raw: unknown
  try { raw = await req.json() } catch { return jsonError('Invalid JSON body', 400) }
  const parsed = schema.safeParse(raw)
  if (!parsed.success) return jsonError(parsed.error.issues[0]?.message ?? 'Invalid comment', 400)

  const comment = await db.versionComment.create({
    data: {
      versionId: share.versionId,
      authorType: 'CLIENT',
      authorId: share.id,
      authorName: parsed.data.clientName,
      recordedByName: parsed.data.clientName,
      onBehalfOfClient: false,
      reviewTokenId: share.id,
      timecode: parsed.data.timecode ?? null,
      body: parsed.data.body,
    },
    select: {
      id: true,
      authorName: true,
      timecode: true,
      body: true,
      createdAt: true,
    },
  })
  return json({ comment }, 201)
}
