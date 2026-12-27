'use client'

/**
 * Shared pipeline status display — used by planner cards, deliverable lists,
 * QC queue, social workspace, dashboards and the client portal progress.
 * Single source of truth for stage labels + badge styling.
 */
import { cn } from '@/lib/utils'

export const STAGE_LABELS: Record<string, string> = {
  IDEA: 'Content Idea',
  WRITING: 'Writing',
  CONTENT_REVIEW: 'Content Review',
  CONTENT_APPROVED: 'Content Approved',
  READY_PRODUCTION: 'Ready for Production',
  SHOOT_SCHEDULED: 'Shoot Scheduled',
  SHOOTING: 'Shooting',
  FOOTAGE_UPLOADING: 'Footage Uploading',
  FOOTAGE_READY: 'Footage Ready',
  EDITING_QUEUE: 'Editing Queue',
  EDITING: 'Editing',
  INTERNAL_REVIEW: 'Internal Review',
  EDITING_CORRECTIONS: 'Corrections',
  QC_APPROVED: 'QC Approved',
  SOCIAL_PREP: 'Social Prep',
  CLIENT_REVIEW: 'Client Review',
  CLIENT_REVISION: 'Client Revision',
  CLIENT_APPROVED: 'Client Approved',
  SCHEDULED: 'Scheduled',
  PUBLISHED: 'Published',
  DELIVERED: 'Delivered',
  ARCHIVED: 'Archived',
  CANCELLED: 'Cancelled',
}

export const STAGE_ORDER = [
  'IDEA', 'WRITING', 'CONTENT_REVIEW', 'CONTENT_APPROVED', 'READY_PRODUCTION',
  'SHOOT_SCHEDULED', 'SHOOTING', 'FOOTAGE_UPLOADING', 'FOOTAGE_READY',
  'EDITING_QUEUE', 'EDITING', 'INTERNAL_REVIEW', 'EDITING_CORRECTIONS',
  'QC_APPROVED', 'SOCIAL_PREP', 'CLIENT_REVIEW', 'CLIENT_REVISION',
  'CLIENT_APPROVED', 'SCHEDULED', 'PUBLISHED', 'DELIVERED', 'ARCHIVED',
] as const

const STAGE_STYLES: Record<string, string> = {
  IDEA: 'bg-[#181818] text-[#A3A3A3] border-[#292929]',
  WRITING: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
  CONTENT_REVIEW: 'bg-amber-500/20 text-amber-200 border-amber-500/35',
  CONTENT_APPROVED: 'bg-lime-500/15 text-lime-300 border-lime-500/25',
  READY_PRODUCTION: 'bg-orange-500/15 text-orange-300 border-orange-500/25',
  SHOOT_SCHEDULED: 'bg-orange-500/20 text-orange-200 border-orange-500/30',
  SHOOTING: 'bg-orange-500/25 text-orange-200 border-orange-500/40',
  FOOTAGE_UPLOADING: 'bg-yellow-500/15 text-yellow-300 border-yellow-500/25',
  FOOTAGE_READY: 'bg-teal-500/15 text-teal-300 border-teal-500/25',
  EDITING_QUEUE: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/25',
  EDITING: 'bg-cyan-500/20 text-cyan-200 border-cyan-500/35',
  INTERNAL_REVIEW: 'bg-violet-500/15 text-violet-300 border-violet-500/25',
  EDITING_CORRECTIONS: 'bg-rose-500/15 text-rose-300 border-rose-500/25',
  QC_APPROVED: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25',
  SOCIAL_PREP: 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/25',
  CLIENT_REVIEW: 'bg-blue-500/15 text-blue-300 border-blue-500/25',
  CLIENT_REVISION: 'bg-rose-500/20 text-rose-200 border-rose-500/35',
  CLIENT_APPROVED: 'bg-emerald-500/20 text-emerald-200 border-emerald-500/35',
  SCHEDULED: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/25',
  PUBLISHED: 'bg-emerald-500/20 text-emerald-200 border-emerald-500/35',
  DELIVERED: 'bg-white text-black border-white font-semibold',
  ARCHIVED: 'bg-[#141414] text-[#737373] border-[#292929]',
  CANCELLED: 'bg-rose-500/15 text-rose-300 border-rose-500/25 line-through',
}

export function StageBadge({ status, className, compact }: { status: string; className?: string; compact?: boolean }) {
  const label = STAGE_LABELS[status] ?? status
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        STAGE_STYLES[status] ?? 'bg-[#181818] text-[#A3A3A3] border-[#292929]',
        className,
      )}
      title={label}
    >
      {compact ? label.slice(0, 12) + (label.length > 12 ? '…' : '') : label}
    </span>
  )
}

/** Progress fraction of the 21 live stages (CANCELLED excluded). */
export function stageProgress(status: string): number {
  const idx = STAGE_ORDER.indexOf(status as (typeof STAGE_ORDER)[number])
  if (idx === -1) return 0
  return Math.round(((idx + 1) / STAGE_ORDER.length) * 100)
}

export const SOCIAL_STATUS_LABELS: Record<string, string> = {
  AWAITING_COPY: 'Awaiting social copy',
  COPY_IN_PROGRESS: 'Copy in progress',
  READY_CLIENT_REVIEW: 'Ready for client review',
  CLIENT_APPROVED: 'Client approved',
  SCHEDULED: 'Scheduled',
  PUBLISHED: 'Published',
  PUBLISHING_ISSUE: 'Publishing issue',
}

export const REVIEW_STATUS_LABELS: Record<string, string> = {
  PENDING_INTERNAL: 'Pending internal review',
  INTERNAL_REJECTED: 'Rejected internally',
  PENDING_CLIENT: 'Pending client review',
  CLIENT_REJECTED: 'Rejected by client',
  APPROVED: 'Approved',
  SUPERSEDED: 'Superseded',
}
