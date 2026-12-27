'use client'

import { Badge } from '@/components/ui/badge'
import { STATUS_COLORS } from '@/lib/client'
import { cn } from '@/lib/utils'

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  return (
    <Badge variant="outline" className={cn('font-medium', STATUS_COLORS[status] ?? 'bg-[#181818] text-[#A3A3A3] border-[#292929]', className)}>
      {status.replaceAll('_', ' ')}
    </Badge>
  )
}

export function PriorityBadge({ priority }: { priority: string }) {
  const colors: Record<string, string> = {
    URGENT: 'bg-rose-500/20 text-rose-300 border-rose-500/35',
    HIGH: 'bg-orange-500/15 text-orange-300 border-orange-500/25',
    MEDIUM: 'bg-[#181818] text-[#A3A3A3] border-[#292929]',
    LOW: 'bg-[#141414] text-[#737373] border-[#292929]',
  }
  return (
    <Badge variant="outline" className={cn('font-medium', colors[priority] ?? colors.MEDIUM)}>
      {priority}
    </Badge>
  )
}
