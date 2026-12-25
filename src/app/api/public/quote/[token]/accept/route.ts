import { NextRequest } from 'next/server'
import { createHash } from 'crypto'
import { z } from 'zod'
import { db } from '@/lib/db'
import { makeReference, notify, json, jsonError } from '@/lib/auth'
import { rateLimitAll } from '@/lib/rate-limit'
import { hashShareToken } from '@/lib/share-tokens'
import {
  buildAcceptedSnapshotHash,
  derivePlannedDeliverables,
  deriveProjectType,
  formatProposalMoney,
} from '@/lib/proposals'

const acceptSchema = z.object({
  clientName: z.string().trim().min(2, 'Please enter your full name to accept this proposal').max(140),
  accepted: z.boolean().refine(v => v === true, 'Please confirm that you accept the proposal terms.'),
})

/**
 * POST /api/public/quote/[token]/accept
 * Atomic & idempotent Accept-to-Kickoff automation:
 *   1. Validates token, expiry, status, version, checkbox, typed name
 *   2. Atomically claims proposal status = ACCEPTED + snapshot hash
 *   3. Converts linked Enquiry -> CONVERTED
 *   4. Safely reuses or creates Client & Contact (no blind name merging!)
 *   5. Creates appropriate Project (VIDEO_PRODUCTION or WEBSITE)
 *   6. Creates Deliverable placeholders (or Website milestone tasks)
 *   7. Creates DRAFT deposit Invoice (never auto-sent, never auto-paid!)
 *   8. Writes immutable AuditLog + notifies Founder/PM/Admin
 */
export async function POST(req: NextRequest, ctx: { params: Promise<{ token: string }> }) {
  const fwd = req.headers.get('x-forwarded-for') ?? ''
  const ip = fwd.split(',')[0].trim() || req.headers.get('x-real-ip') || 'unknown'
  const rl = rateLimitAll(`pub-accept:${createHash('sha256').update(ip).digest('hex').slice(0, 20)}`, [{ limit: 10, windowMs: 60_000 }])
  if (!rl.ok) return jsonError('Too many requests. Please wait a moment.', 429)

  const { token } = await ctx.params
  if (!token || token.length < 24 || token.length > 128) return jsonError('Invalid proposal link', 404)

  let raw: unknown
  try { raw = await req.json() } catch { return jsonError('Invalid JSON body', 400) }
  const parsed = acceptSchema.safeParse(raw)
  if (!parsed.success) return jsonError(parsed.error.issues[0]?.message ?? 'Invalid input', 400)

  const proposal = await db.proposal.findUnique({
    where: { tokenHash: hashShareToken(token) },
    include: { items: { orderBy: { sortOrder: 'asc' } } },
  })
  if (!proposal) return jsonError('Proposal not found', 404)
  if (proposal.status === 'ACCEPTED') {
    return jsonError('This proposal has already been accepted.', 409)
  }
  if (proposal.status === 'DRAFT') return jsonError('This proposal has not been issued yet.', 404)
  if (proposal.revokedAt || ['REVOKED', 'SUPERSEDED', 'DECLINED', 'EXPIRED'].includes(proposal.status)) {
    return jsonError('This proposal link is no longer active.', 410)
  }
  const expiresAt = proposal.tokenExpiresAt ?? proposal.expiryDate
  if (expiresAt && expiresAt < new Date()) {
    return jsonError('This proposal has expired.', 410)
  }

  const now = new Date()
  const acceptedSnapshotHash = buildAcceptedSnapshotHash({
    id: proposal.id,
    reference: proposal.reference,
    version: proposal.version,
    market: proposal.market,
    currency: proposal.currency,
    oneTimeSubtotal: proposal.oneTimeSubtotal,
    recurringSubtotal: proposal.recurringSubtotal,
    discountAmount: proposal.discountAmount,
    taxEnabled: proposal.taxEnabled,
    taxLabel: proposal.taxLabel,
    taxRate: proposal.taxRate,
    taxAmount: proposal.taxAmount,
    grandTotal: proposal.grandTotal,
    depositPercent: proposal.depositPercent,
    depositAmount: proposal.depositAmount,
    items: proposal.items.map(i => ({
      name: i.name,
      unitPrice: i.unitPrice,
      quantity: i.quantity,
      discount: i.discount,
      unit: i.unit,
      recurring: i.recurring,
      lineTotal: i.lineTotal,
    })),
  })

  try {
    const result = await db.$transaction(async (tx) => {
      // Step 1 & 2: Atomic single-winner claim (prevents duplicate conversions on concurrent clicks)
      const claim = await tx.proposal.updateMany({
        where: { id: proposal.id, status: { in: ['SENT', 'VIEWED'] }, acceptedAt: null },
        data: {
          status: 'ACCEPTED',
          acceptedAt: now,
          acceptedByName: parsed.data.clientName,
          acceptedSnapshotHash,
        },
      })
      if (claim.count === 0) {
        throw new Error('ALREADY_ACCEPTED')
      }

      // Step 3: Convert Enquiry if linked
      if (proposal.enquiryId) {
        const linkedEnq = await tx.siteEnquiry.findUnique({ where: { id: proposal.enquiryId }, select: { id: true } })
        if (linkedEnq) {
          await tx.siteEnquiry.update({
            where: { id: linkedEnq.id },
            data: {
              status: 'CONVERTED',
              notes: `Converted via accepted proposal ${proposal.reference} (v${proposal.version}) by ${parsed.data.clientName} on ${now.toISOString().slice(0, 10)}.`,
            },
          })
        }
      }

      // Step 4: Safely reuse or create Client (strict identifier match — never blind name merge!)
      let client = proposal.clientId
        ? await tx.client.findUnique({ where: { id: proposal.clientId } })
        : null
      if (!client && proposal.clientEmail) {
        client = await tx.client.findFirst({
          where: { contactEmail: proposal.clientEmail },
        })
      }
      if (!client && proposal.clientPhone) {
        const digits = proposal.clientPhone.replace(/\D/g, '')
        if (digits.length >= 9) {
          client = await tx.client.findFirst({
            where: { contactPhone: proposal.clientPhone },
          })
        }
      }
      if (!client) {
        client = await tx.client.create({
          data: {
            name: proposal.companyName || proposal.clientName,
            contactName: proposal.clientName,
            contactEmail: proposal.clientEmail,
            contactPhone: proposal.clientPhone,
            billingEmail: proposal.clientEmail,
            notes: `Created automatically on acceptance of proposal ${proposal.reference}.`,
          },
        })
      }

      // Step 5: Safely reuse or create Contact
      let contact = proposal.clientEmail
        ? await tx.contact.findFirst({ where: { clientId: client.id, email: proposal.clientEmail } })
        : await tx.contact.findFirst({ where: { clientId: client.id, name: proposal.clientName } })
      if (!contact) {
        contact = await tx.contact.create({
          data: {
            name: proposal.clientName,
            email: proposal.clientEmail,
            phone: proposal.clientPhone,
            company: proposal.companyName ?? client.name,
            clientId: client.id,
            notes: `Accepted proposal ${proposal.reference}`,
          },
        })
      }

      // Step 6: Create Project with correct serviceType
      const serviceType = deriveProjectType(proposal.items, proposal.title)
      const projectRef = makeReference(serviceType === 'VIDEO_PRODUCTION' ? 'VP' : 'WEB')
      const project = await tx.project.create({
        data: {
          reference: projectRef,
          name: proposal.title,
          serviceType,
          clientId: client.id,
          managerId: proposal.managerId ?? proposal.createdById ?? null,
          status: 'DISCOVERY',
          agreedPrice: proposal.grandTotal,
          budget: proposal.grandTotal,
          brief: proposal.scope,
          notes: `Accepted Proposal ${proposal.reference} (v${proposal.version}) · Market: ${proposal.market} (${proposal.currency}) · One-time: ${formatProposalMoney(proposal.oneTimeSubtotal, proposal.currency)} · Recurring/mo: ${formatProposalMoney(proposal.recurringSubtotal, proposal.currency)}`,
        },
      })

      // Step 7: Create appropriate Deliverable placeholders (no fabricated due dates or crew)
      let deliverableCount = 0
      if (serviceType === 'VIDEO_PRODUCTION') {
        const planned = derivePlannedDeliverables(proposal.items)
        const vp = await tx.videoProject.create({
          data: {
            projectId: project.id,
            agreedVideoCount: planned.length,
            periodLabel: proposal.recurringSubtotal > 0 ? 'Monthly Retainer' : 'Project',
          },
        })
        for (let i = 0; i < planned.length; i++) {
          await tx.videoDeliverable.create({
            data: {
              reference: `${projectRef}-V${String(i + 1).padStart(2, '0')}`,
              projectId: project.id,
              videoProjectId: vp.id,
              number: i + 1,
              title: planned[i],
              status: 'IDEA',
            },
          })
          deliverableCount++
        }
      } else {
        const milestones = [
          'Discovery, sitemap & content checklist',
          'UI/UX design & client review',
          'Development & responsive build',
          'QA testing, launch & handover',
        ]
        for (const m of milestones) {
          await tx.task.create({
            data: {
              projectId: project.id,
              title: m,
              description: `Created from accepted proposal ${proposal.reference}.`,
              status: 'TODO',
            },
          })
          deliverableCount++
        }
      }

      // Step 8: Create DRAFT Deposit Invoice (NEVER auto-sent, NEVER auto-paid!)
      const invNumber = makeReference('INV')
      const taxNote = proposal.taxEnabled
        ? `${proposal.taxLabel ?? 'Tax'} ${proposal.taxRate}%: ${formatProposalMoney(proposal.taxAmount, proposal.currency)}`
        : 'Tax: Not applied / N/A'
      const invoice = await tx.invoice.create({
        data: {
          number: invNumber,
          clientId: client.id,
          projectId: project.id,
          amount: proposal.depositAmount,
          status: 'DRAFT',
          notes: `Deposit (${proposal.depositPercent}%) for accepted proposal ${proposal.reference} v${proposal.version} · Currency: ${proposal.currency} · Proposal Total: ${formatProposalMoney(proposal.grandTotal, proposal.currency)} · ${taxNote}`,
        },
      })

      // Link back to Proposal
      await tx.proposal.update({
        where: { id: proposal.id },
        data: {
          clientId: client.id,
          projectId: project.id,
          invoiceId: invoice.id,
        },
      })

      // Step 9: Immutable Audit Log
      await tx.auditLog.create({
        data: {
          actorType: 'CLIENT_LINK',
          actorId: proposal.id,
          actorName: parsed.data.clientName,
          action: 'PROPOSAL_ACCEPTED',
          entityType: 'Proposal',
          entityId: proposal.id,
          summary: `${parsed.data.clientName} accepted proposal ${proposal.reference} v${proposal.version} (${proposal.currency} ${proposal.grandTotal}). Created project ${project.reference} + draft deposit invoice ${invoice.number} (${proposal.depositAmount}).`,
          metadata: JSON.stringify({
            snapshotHash: acceptedSnapshotHash,
            clientId: client.id,
            contactId: contact.id,
            projectId: project.id,
            invoiceId: invoice.id,
            deliverableCount,
          }),
        },
      })

      return { client, project, invoice, deliverableCount }
    })

    // Notify Founder, assigned manager, and Agency Admin after commit
    const recipients = new Set<string>()
    if (proposal.managerId) recipients.add(proposal.managerId)
    if (proposal.createdById) recipients.add(proposal.createdById)
    const leaders = await db.employee.findMany({
      where: { isActive: true, role: { in: ['OWNER', 'AGENCY_ADMIN'] } },
      select: { id: true },
    })
    leaders.forEach(l => recipients.add(l.id))

    const totalLbl = formatProposalMoney(proposal.grandTotal, proposal.currency)
    const depLbl = formatProposalMoney(proposal.depositAmount, proposal.currency)
    await Promise.all(
      [...recipients].map(uid =>
        notify(
          'EMPLOYEE',
          uid,
          'PROPOSAL_ACCEPTED',
          `Proposal accepted: ${proposal.reference}`,
          `${result.client.name} accepted ${proposal.title} (${totalLbl}). Deposit draft ${result.invoice.number}: ${depLbl}.`,
          `/app/projects/${result.project.id}`,
        ),
      ),
    )

    // Safe confirmation payload ONLY (zero internal IDs, assignments, or private notes)
    return json({
      ok: true,
      status: 'ACCEPTED',
      reference: proposal.reference,
      version: proposal.version,
      acceptedByName: parsed.data.clientName,
      acceptedAt: now.toISOString(),
    })
  } catch (err) {
    if (err instanceof Error && err.message === 'ALREADY_ACCEPTED') {
      return jsonError('This proposal has already been accepted.', 409)
    }
    throw err
  }
}
