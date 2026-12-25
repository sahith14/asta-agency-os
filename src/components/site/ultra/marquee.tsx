/**
 * ULTRA MARQUEE — the hero's closing white edge (task ULTRA-1)
 * ─────────────────────────────────────────────────────────────────────────────
 * A pure-CSS service ticker: black Dharma words on a hard white strip,
 * separated by 8px squares, looping seamlessly (track duplicated 2x and
 * translated -50%). It renders as the LAST child of the hero section, so
 * the page order stays hero → Selected Work with nothing in between —
 * the strip is the hero's bottom edge, not a content section.
 * Screen readers get the services as one static sentence instead.
 */
const ITEMS = [
  'WEBSITES',
  'E-COMMERCE',
  'WEB APPS & PORTALS',
  'BRAND FILMS',
  'SOCIAL REELS',
  'PROPERTY VIDEO',
  'FOOD & PRODUCT CONTENT',
  'PHOTOGRAPHY',
  'VIDEO EDITING',
  'COLOUR & SOUND',
  'HOSTING & CARE',
] as const

function Strip({ hidden }: { hidden?: boolean }) {
  return (
    <ul aria-hidden={hidden || undefined} className="flex shrink-0 select-none items-center">
      {ITEMS.map(item => (
        <li key={item} className="flex items-center">
          <span className="font-dharma whitespace-nowrap text-[clamp(1.05rem,1.9vw,1.7rem)] leading-none">
            {item}
          </span>
          <span aria-hidden="true" className="mx-6 block h-2 w-2 shrink-0 bg-black sm:mx-9" />
        </li>
      ))}
    </ul>
  )
}

export function UltraMarquee() {
  return (
    <div aria-label="ASTA AGENCY services" className="relative z-10 border-t-2 border-black bg-white text-black">
      <p className="sr-only">
        Websites, e-commerce, web apps and portals, brand films, social reels, property
        videos, food and product content, photography, video editing, colour and
        sound finishing, hosting and care.
      </p>
      <div className="overflow-hidden py-3.5 sm:py-4">
        <div className="ultra-marquee-track flex w-max">
          <Strip />
          <Strip hidden />
        </div>
      </div>
    </div>
  )
}
