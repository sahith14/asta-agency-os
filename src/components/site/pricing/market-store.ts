'use client'

import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { MarketCode } from '@/lib/public-pricing'

interface MarketState {
  market: MarketCode
  hasManualChoice: boolean
  suggestedMarket: MarketCode | null
  dismissedSuggestion: boolean
  setMarket: (market: MarketCode) => void
  applyDefaultMarket: (defaultMarket: MarketCode) => void
  detectSuggestion: () => void
  dismissSuggestion: () => void
}

export const useMarket = create<MarketState>()(
  persist(
    (set, get) => ({
      market: 'GB',
      hasManualChoice: false,
      suggestedMarket: null,
      dismissedSuggestion: false,
      setMarket: (market) => set({ market, hasManualChoice: true, dismissedSuggestion: true }),
      applyDefaultMarket: (defaultMarket) => {
        if (get().hasManualChoice) return
        if (get().market !== defaultMarket) set({ market: defaultMarket })
      },
      detectSuggestion: () => {
        if (get().hasManualChoice || get().dismissedSuggestion) return
        if (typeof Intl === 'undefined') return
        try {
          const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''
          const suggested: MarketCode = /kolkata|calcutta|india/i.test(tz) ? 'IN' : 'GB'
          if (suggested !== get().market) {
            set({ suggestedMarket: suggested })
          }
        } catch {
          // Ignore timezone detection failure
        }
      },
      dismissSuggestion: () => set({ dismissedSuggestion: true, suggestedMarket: null }),
    }),
    {
      name: 'asta_public_market_v1',
      partialize: (s) => ({
        market: s.market,
        hasManualChoice: s.hasManualChoice,
        dismissedSuggestion: s.dismissedSuggestion,
      }),
    },
  ),
)
