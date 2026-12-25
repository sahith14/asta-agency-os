import { NextRequest } from 'next/server'
import fs from 'fs'
import path from 'path'
import { randomUUID } from 'crypto'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireStaff, audit, json, jsonError } from '@/lib/auth'
import { parseBody } from '@/lib/rbac'
import { runTransition, canTransition } from '@/lib/pipeline'
import { detectMediaSignature } from '@/lib/upload-security'

// QC decision authority — mirrors the pipeline engine's REVIEWERS gate.
const QC_DECISION_ROLES = [
  'QC_REVIEWER', 'POST_SUPERVISOR', 'LEAD_VIDEO_EDITOR', 'CREATIVE_DIRECTOR',
  'OWNER', 'OPERATIONS_MANAGER', 'AGENCY_ADMIN', 'CONTENT_MANAGER',
]
// Global readers (same set as the deliverable detail route) + QC capability
const READERS = [
  ...QC_DECISION_ROLES,
  'ACCOUNT_MANAGER', 'CLIENT_MANAGER', 'PROJECT_MANAGER', 'CLIENT_SUCCESS_MANAGER',
  'PRODUCTION_COORDINATOR', 'CONTENT_STRATEGIST', 'FINANCE_MANAGER', 'SUPPORT_FINANCE', 'ACCOUNTANT',
]
const CREW_FIELDS = ['editorId', 'writerId', 'dopId', 'photographerId', 'videographerId', 'qcReviewerId', 'socialManagerId'] as const

function safeParseJSON(raw: string | null): Record<string, unknown> | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw)
    return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : null
  } catch {
    return null
  }
}

// ── multipart file upload support (JSON contract preserved) ────────────────
// The version export file is stored under public/uploads/versions/<uuid>.<ext>
// and its public URL becomes the version's previewReference.
const VERSION_UPLOAD_DIR = 'public/uploads/versions'
const MAX_VERSION_BYTES = 64 * 1024 * 1024 // 64 MB preview exports
const EXT_BY_MIME: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

/**
 * Parse a multipart/form-data request into the same JSON shape the route
 * consumes: { previewReference, changeSummary, submitForReview }. A provided
 * `file` field is written to disk and its public URL becomes the preview
 * reference. Returns the data object, or an error Response the caller
 * returns directly.
 */
async function parseMultipartVersion(req: NextRequest): Promise<z.infer<typeof createSchema> | Response> {
  let form: FormData
  try {
    form = await req.formData()
  } catch {
    return jsonError('Expected multipart/form-data with a "file" field', 400)
  }
  const file = form.get('file')
  let previewReference = String(form.get('previewReference') ?? '').trim() || undefined
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_VERSION_BYTES) {
      return jsonError(`File is ${(file.size / 1024 / 1024).toFixed(1)} MB — the limit is ${MAX_VERSION_BYTES / 1024 / 1024} MB`, 413)
    }
    const bytes = Buffer.from(await file.arrayBuffer())
    const detected = detectMediaSignature(bytes)
    if (!detected || !EXT_BY_MIME[detected.mime]) {
      return jsonError('Unsupported or invalid file content — use MP4 / WebM / MOV video or JPG / PNG / WebP image', 415)
    }
    const dir = path.join(process.cwd(), VERSION_UPLOAD_DIR)
    fs.mkdirSync(dir, { recursive: true })
    const name = `${randomUUID()}.${detected.ext}`
    fs.writeFileSync(path.join(dir, name), bytes)
    previewReference = `/${VERSION_UPLOAD_DIR.replace(/^public\//, '')}/${name}`
  }
  if (!previewReference) return jsonError('Provide an export file or a preview reference link', 400)
  const parsed = createSchema.safeParse({
    previewReference,
    changeSummary: String(form.get('changeSummary') ?? '').trim() || undefined,
    submitForReview: String(form.get('submitForReview') ?? form.get('submitForInternalReview') ?? '') === 'true' || undefined,
  })
  if (!parsed.success) {
    const first = parsed.error.issues[0]
    return jsonError(`Invalid input: ${first?.path?.join('.') ?? 'form'} — ${first?.message ?? 'validation failed'}`, 400)
  }
  return parsed.data
}

/**
 * GET /api/video/deliverables/[id]/versions — the version history with
 * comments, plus the deliverable/project context and the latest brief the QC
 * workspace needs. QC-capable roles, global readers and assigned crew have
 * access (QC reviewers see their queue even when not pre-assigned).
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  const { id } = await ctx.params

  const deliverable = await db.videoDeliverable.findUnique({
    where: { id },
    include: {
      project: { select: { id: true, name: true, reference: true, client: { select: { id: true, name: true } } } },
      editor: { select: { id: true, name: true } },
      videographer: { select: { id: true, name: true } },
      writer: { select: { id: true, name: true } },
      dop: { select: { id: true, name: true } },
      photographer: { select: { id: true, name: true } },
      qcReviewer: { select: { id: true, name: true } },
      socialManager: { select: { id: true, name: true } },
      versions: { orderBy: { versionNumber: 'desc' }, include: { comments: { orderBy: { createdAt: 'asc' } } } },
      briefVersions: { orderBy: { versionNumber: 'desc' }, take: 1 },
    },
  })
  if (!deliverable) return jsonError('Deliverable not found', 404)

  const crewMatch = CREW_FIELDS.some(f => deliverable[f] === user.userId)
  if (!crewMatch && !user.roles.some(r => READERS.includes(r))) {
    return jsonError('You do not have access to this deliverable', 403)
  }

  const briefVersion = deliverable.briefVersions[0] ?? null
  return json({
    deliverable: {
      id: deliverable.id,
      reference: deliverable.reference,
      number: deliverable.number,
      title: deliverable.title,
      status: deliverable.status,
      priority: deliverable.priority,
      deadline: deliverable.deadline,
      targetPlatform: deliverable.targetPlatform,
      aspectRatio: deliverable.aspectRatio,
      targetDurationSec: deliverable.targetDurationSec,
      revisionCount: deliverable.revisionCount,
      revisionAllowance: deliverable.revisionAllowance,
      currentVersionNumber: deliverable.currentVersionNumber,
      updatedAt: deliverable.updatedAt,
      project: deliverable.project,
      editor: deliverable.editor,
      videographer: deliverable.videographer,
      writer: deliverable.writer,
      dop: deliverable.dop,
      photographer: deliverable.photographer,
      qcReviewer: deliverable.qcReviewer,
      socialManager: deliverable.socialManager,
    },
    versions: deliverable.versions,
    brief: briefVersion
      ? {
          id: briefVersion.id,
          versionNumber: briefVersion.versionNumber,
          approvalStatus: briefVersion.approvalStatus,
          createdAt: briefVersion.createdAt,
          content: safeParseJSON(briefVersion.content),
        }
      : null,
  })
}

const createSchema = z.object({
  previewReference: z.string().max(1000).optional(),
  changeSummary: z.string().max(2000).optional(),
  // New flag: register the version and submit it for internal QC review
  // (EDITING / EDITING_CORRECTIONS → INTERNAL_REVIEW through the engine).
  submitForReview: z.boolean().optional(),
  // Legacy flag from the previous contract — treated identically
  submitForInternalReview: z.boolean().optional(),
})

/**
 * POST /api/video/deliverables/[id]/versions — register a new edit version.
 *
 * - Uploader must be the assigned editor, a post-production lead or a manager.
 * - Increments the deliverable's currentVersionNumber, supersedes any older
 *   still-pending versions and records the changeSummary.
 * - submitForReview moves the deliverable to INTERNAL_REVIEW via runTransition
 *   (which notifies the QC reviewer / QC group automatically).
 */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  const { id } = await ctx.params

  // JSON body (existing contract) or multipart/form-data with the export file
  const contentType = req.headers.get('content-type') ?? ''
  let data: z.infer<typeof createSchema>
  if (contentType.includes('multipart/form-data')) {
    const multipart = await parseMultipartVersion(req)
    if (multipart instanceof Response) return multipart
    data = multipart
  } else {
    const parsed = await parseBody(req, createSchema)
    if (parsed.error) return parsed.error
    data = parsed.data
  }

  const deliverable = await db.videoDeliverable.findUnique({ where: { id } })
  if (!deliverable) return jsonError('Deliverable not found', 404)

  // (a) the uploader must be the assigned editor, a post lead or a manager
  const isAssignedEditor = deliverable.editorId === user.userId
  const isPostLead = user.roles.some(r => ['POST_SUPERVISOR', 'LEAD_VIDEO_EDITOR'].includes(r))
  const isManager = user.roles.some(r => [
    'OWNER', 'OPERATIONS_MANAGER', 'AGENCY_ADMIN', 'ACCOUNT_MANAGER', 'CLIENT_MANAGER',
    'PROJECT_MANAGER', 'CLIENT_SUCCESS_MANAGER', 'PRODUCTION_COORDINATOR',
    'CREATIVE_DIRECTOR', 'CONTENT_MANAGER',
  ].includes(r))
  if (!isAssignedEditor && !isPostLead && !isManager) {
    return jsonError('Only the assigned editor, a post-production lead or a manager can register edit versions', 403)
  }

  if (!['EDITING', 'EDITING_CORRECTIONS'].includes(deliverable.status)) {
    return jsonError(`Edit versions are registered while editing or in corrections (current status: ${deliverable.status})`, 422)
  }

  const submit = data.submitForReview === true || data.submitForInternalReview === true
  if (submit && !canTransition(deliverable.status, 'INTERNAL_REVIEW', user.roles)) {
    return jsonError(`You are not permitted to submit this deliverable for internal review from ${deliverable.status}`, 403)
  }

  const nextNumber = deliverable.currentVersionNumber + 1
  const version = await db.$transaction(async (tx) => {
    // Older versions still awaiting review are moot once a newer edit exists
    await tx.videoVersion.updateMany({
      where: { deliverableId: id, reviewStatus: 'PENDING_INTERNAL', versionNumber: { lt: nextNumber } },
      data: { reviewStatus: 'SUPERSEDED' },
    })
    const v = await tx.videoVersion.create({
      data: {
        deliverableId: id,
        versionNumber: nextNumber,
        previewReference: data.previewReference,
        changeSummary: data.changeSummary,
        uploadedById: user.userId,
        uploadedByName: user.name,
        reviewStatus: 'PENDING_INTERNAL',
      },
    })
    await tx.videoDeliverable.update({
      where: { id },
      data: { currentVersionNumber: nextNumber },
    })
    return v
  })

  await audit(
    { userType: 'EMPLOYEE', userId: user.userId, name: user.name },
    'VERSION_CREATED',
    'VideoVersion',
    version.id,
    `${deliverable.reference}: edit v${nextNumber} registered${submit ? ' and submitted for internal review' : ''}${data.changeSummary ? ` — ${data.changeSummary.slice(0, 80)}` : ''}`,
  )

  let moved = false
  if (submit) {
    const transition = await runTransition({
      deliverableId: id,
      to: 'INTERNAL_REVIEW',
      user: { userId: user.userId, name: user.name, roles: user.roles },
      reason: `Edit v${nextNumber} submitted for internal review`,
    })
    if (!transition.ok) {
      return jsonError(`Version v${nextNumber} registered, but the submit for review failed: ${transition.error}`, 500)
    }
    moved = true
  }

  const updatedDeliverable = await db.videoDeliverable.findUnique({ where: { id }, select: { id: true, status: true, currentVersionNumber: true } })
  return json({ version, deliverable: updatedDeliverable, submittedForReview: moved }, 201)
}
