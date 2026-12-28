'use client'

import { useEffect } from 'react'
import type { MarketCode } from '@/lib/public-pricing'
import { useMarket } from './market-store'

/**
 * Applies the Founder-configured default market (IN / GB) for NEW visitors only.
 * Never overrides a visitor's own saved manual selection in localStorage.
 */
export function MarketDefaultHydrator({ defaultMarket }: { defaultMarket: MarketCode }) {
  const applyDefaultMarket = useMarket(s => s.applyDefaultMarket)

  useEffect(() => {
    applyDefaultMarket(defaultMarket)
  }, [applyDefaultMarket, defaultMarket])

  return null
}
