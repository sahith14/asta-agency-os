import { NextRequest } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireStaff, audit, json, jsonError } from '@/lib/auth'
import { parseBody } from '@/lib/rbac'
import { publicOrigin } from '@/lib/public-origin'
import { generateShareToken, hashShareToken, REVIEW_MANAGER_ROLES } from '@/lib/share-tokens'

export async function GET(req: NextRequest) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  if (!user.roles.some(r => (REVIEW_MANAGER_ROLES as readonly string[]).includes(r))) {
    return jsonError('You do not have permission to view review links', 403)
  }

  const deliverableId = new URL(req.url).searchParams.get('deliverableId')
  const where = deliverableId ? { deliverableId } : {}
  const links = await db.reviewShareToken.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: 50,
    select: {
      id: true,
      deliverableId: true,
      versionId: true,
      status: true,
      expiresAt: true,
      revokedAt: true,
      allowDownload: true,
      downloadUnlockedAt: true,
      downloadUnlockReason: true,
      lastAccessedAt: true,
      createdAt: true,
    },
  })
  return json({ links })
}

const createSchema = z.object({
  deliverableId: z.string().min(1),
  versionId: z.string().min(1).optional(),
  expiresInDays: z.number().int().min(1).max(90).default(14),
  supersedePrevious: z.boolean().default(true),
})

export async function POST(req: NextRequest) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  if (!user.roles.some(r => (REVIEW_MANAGER_ROLES as readonly string[]).includes(r))) {
    return jsonError('Only managers can create client review links', 403)
  }

  const { data, error: vErr } = await parseBody(req, createSchema)
  if (vErr) return vErr

  const deliverable = await db.videoDeliverable.findUnique({
    where: { id: data.deliverableId },
    include: { versions: { orderBy: { versionNumber: 'desc' } } },
  })
  if (!deliverable) return jsonError('Deliverable not found', 404)

  const version = data.versionId
    ? deliverable.versions.find(v => v.id === data.versionId)
    : deliverable.versions[0]
  if (!version) return jsonError('This deliverable has no video version to review yet', 400)

  const rawToken = generateShareToken()
  const tokenHash = hashShareToken(rawToken)
  const expiresAt = new Date(Date.now() + data.expiresInDays * 86400_000)

  const created = await db.$transaction(async (tx) => {
    const share = await tx.reviewShareToken.create({
      data: {
        deliverableId: deliverable.id,
        versionId: version.id,
        tokenHash,
        status: 'ACTIVE',
        expiresAt,
        createdById: user.userId,
      },
      select: {
        id: true,
        deliverableId: true,
        versionId: true,
        status: true,
        expiresAt: true,
        allowDownload: true,
        createdAt: true,
      },
    })
    if (data.supersedePrevious) {
      await tx.reviewShareToken.updateMany({
        where: {
          deliverableId: deliverable.id,
          id: { not: share.id },
          status: 'ACTIVE',
        },
        data: { status: 'SUPERSEDED', supersededById: share.id },
      })
    }
    return share
  })

  await audit(
    { userType: 'EMPLOYEE', userId: user.userId, name: user.name },
    'REVIEW_LINK_CREATED',
    'ReviewShareToken',
    created.id,
    `Created client review link for ${deliverable.reference} v${version.versionNumber} (expires ${expiresAt.toISOString().slice(0, 10)})`,
  )

  const url = `${publicOrigin(req)}/review/${rawToken}`
  return json({ share: created, token: rawToken, url, versionNumber: version.versionNumber }, 201)
}
