'use client'

import { ArrowUpRight } from 'lucide-react'
import { useConfigurator } from '@/components/site/configurator/configurator-store'

export function ServicesStartBriefButton({ className }: { className?: string }) {
  const openConfigurator = useConfigurator(s => s.openConfigurator)

  return (
    <button
      type="button"
      onClick={() => openConfigurator()}
      className={
        className ??
        'inline-flex min-h-10 items-center gap-1.5 text-[0.72rem] font-semibold uppercase tracking-[0.15em] text-[#A3A3A3] transition-colors duration-200 hover:text-white'
      }
    >
      Start a brief
      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
    </button>
  )
}
