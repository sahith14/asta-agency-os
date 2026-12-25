/**
 * Stage 4 Non-Destructive Regression & Security Test Suite
 * Tests live HTTP endpoints at http://localhost:3005 and local DB integrity
 * WITHOUT mutating, deleting, or resetting any business records.
 */
import { createRequire } from 'module'
import fs from 'fs'
import path from 'path'

const ROOT = process.cwd()
const BASE = process.env.TEST_BASE_URL || 'http://localhost:3005'
const require = createRequire(path.join(ROOT, 'package.json'))
const { PrismaClient } = require('@prisma/client')

let passed = 0
let failed = 0

function assert(cond, label, detail = '') {
  if (cond) {
    passed++
    console.log(`PASS: ${label}`)
  } else {
    failed++
    console.error(`FAIL: ${label}${detail ? ` — ${detail}` : ''}`)
  }
}

async function run() {
  console.log(`\n=== Running Stage 4 Regression Tests against ${BASE} ===\n`)

  // 1. Public site routes return 200 and no source zip / hardcoded passwords
  for (const p of ['/', '/about', '/services', '/portfolio', '/contact', '/privacy', '/terms', '/login']) {
    const res = await fetch(`${BASE}${p}`)
    assert(res.status === 200, `GET ${p} returns 200`, `got ${res.status}`)
    const html = await res.text()
    if (p === '/') {
      assert(!html.includes('/asta-agency-os.zip'), 'Home footer has no /asta-agency-os.zip link')
      assert(!html.includes('Download source'), 'Home footer has no Download source link')
    }
    if (p === '/login') {
      assert(!html.includes('AstaAdmin!2026'), '/login HTML does not expose Founder password')
      assert(!html.includes('AstaTeam!2026'), '/login HTML does not expose Team password')
      assert(!html.includes('Demo access'), '/login HTML has no Demo access dropdown')
    }
  }

  // Also check client JS chunks referenced by /login do not contain leaked passwords
  const loginHtml = await (await fetch(`${BASE}/login`)).text()
  const scriptPaths = [...loginHtml.matchAll(/src="(\/_next\/static\/chunks\/[^"]+\.js)"/g)].map(m => m[1])
  const uniqueChunks = [...new Set(scriptPaths)]
  let leakFound = false
  for (const chunk of uniqueChunks) {
    const js = await (await fetch(`${BASE}${chunk}`)).text()
    if (js.includes('AstaAdmin!2026') || js.includes('AstaTeam!2026')) {
      leakFound = true
      console.error(`LEAK IN CHUNK: ${chunk}`)
    }
  }
  assert(!leakFound && uniqueChunks.length > 0, `Scanned ${uniqueChunks.length} /login JS chunks: 0 leaked passwords`)

  // 2. Unauthenticated API protection (must return 401)
  const protectedGets = [
    '/api/auth/me',
    '/api/enquiries',
    '/api/clients',
    '/api/contacts',
    '/api/team',
    '/api/meetings',
    '/api/tasks',
    '/api/projects',
    '/api/invoices',
    '/api/payments',
    '/api/finance/summary',
    '/api/reports/overview',
    '/api/search?q=test',
    '/api/video/deliverables',
    '/api/video/editing-queue',
    '/api/uploads/versions/test.mp4',
  ]
  for (const ep of protectedGets) {
    const res = await fetch(`${BASE}${ep}`)
    assert(res.status === 401, `Unauthenticated GET ${ep} returns 401`, `got ${res.status}`)
  }

  // 3. Path traversal & invalid bucket checks on runtime upload server
  const badUploads = [
    '/api/uploads/portfolio/..%2F..%2F.env',
    '/api/uploads/unknown/file.jpg',
    '/api/uploads/portfolio/missing-file.jpg',
  ]
  for (const ep of badUploads) {
    const res = await fetch(`${BASE}${ep}`)
    assert([400, 403, 404].includes(res.status), `Upload guard rejects ${ep}`, `got ${res.status}`)
  }

  // 4. Existing portfolio upload file is served cleanly via /api/uploads/portfolio/<name>
  const portfolioDir = path.join(ROOT, 'public', 'uploads', 'portfolio')
  if (fs.existsSync(portfolioDir)) {
    const files = fs.readdirSync(portfolioDir).filter(f => /\.(jpg|jpeg|png|webp|mp4|webm|mov)$/i.test(f))
    if (files.length > 0) {
      const res = await fetch(`${BASE}/api/uploads/portfolio/${files[0]}`)
      assert(res.status === 200, `Runtime upload server serves /api/uploads/portfolio/${files[0]}`, `got ${res.status}`)
      assert(res.headers.get('x-content-type-options') === 'nosniff', 'Upload response sets X-Content-Type-Options: nosniff')
    }
  }

  // 5. Security headers present on responses
  const homeRes = await fetch(`${BASE}/`)
  assert(homeRes.headers.get('x-frame-options') === 'DENY', 'X-Frame-Options: DENY header set')
  assert(homeRes.headers.get('x-content-type-options') === 'nosniff', 'X-Content-Type-Options: nosniff header set')

  // 6. Database integrity check (exact read-only counts match pre-repair backup)
  const db = new PrismaClient()
  try {
    const counts = {
      employees: await db.employee.count(),
      activeEmployees: await db.employee.count({ where: { isActive: true } }),
      portfolio: await db.portfolioItem.count(),
      enquiries: await db.siteEnquiry.count(),
    }
    assert(counts.employees === 36, 'DB preserved: 36 employees intact', JSON.stringify(counts))
    assert(counts.activeEmployees === 36, 'DB preserved: 36 active employees intact')
    assert(counts.portfolio === 6, 'DB preserved: 6 portfolio items intact')
    assert(counts.enquiries === 3, 'DB preserved: 3 enquiries intact')
    assert(!fs.existsSync(path.join(ROOT, 'prisma', 'custom.db')), '0-byte decoy prisma/custom.db removed')
  } finally {
    await db.$disconnect()
  }

  // 7. Static source regression checks for P0/P1 fixes
  const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8')
  assert(read('src/app/api/auth/me/route.ts').includes('userId: user.userId'), 'GET /api/auth/me includes userId')
  assert(read('src/app/app/video/projects/page.tsx').includes('name="agreedPrice"'), 'Monthly Plan Edit input uses name="agreedPrice"')
  assert(!read('src/app/app/video/shoots/[id]/call-sheet/page.tsx').includes('hidden print:hidden'), 'Call sheet buttons visible on screen')
  assert(read('src/app/api/overview/route.ts').includes('select: { id: true, clientId: true, amount: true }'), 'Overview selects invoice id for partial payments')
  assert(read('src/app/api/video/deliverables/[id]/client-review/route.ts').includes('lockedVersionId: version.id'), 'Client approval locks approved version')
  const delRoute = read('src/app/api/video/deliverables/[id]/route.ts')
  const delHandler = delRoute.slice(delRoute.indexOf('export async function DELETE'))
  assert(!delHandler.includes('!isAssigned') && delHandler.includes('Only managers can delete deliverables'), 'DELETE /api/video/deliverables/[id] restricts deletion to managers only')
  assert(read('src/app/api/search/route.ts').includes('AND: ['), 'Search route uses AND instead of duplicate OR')
  assert(read('src/app/api/video/deliverables/route.ts').includes('andConditions'), 'Deliverables route avoids duplicate OR')
  assert(read('src/app/api/team/[id]/route.ts').includes("Only an Owner can grant the Owner role"), 'Team PATCH blocks AGENCY_ADMIN -> OWNER escalation')
  assert(read('src/lib/portfolio-schema.ts').includes('isPrivateOrBlockedIp'), 'probeEmbeddable blocks private/SSRF IPs')
  assert(read('next.config.ts').includes('ignoreBuildErrors: false'), 'next.config.ts enforces TypeScript build errors')
  assert(read('src/app/app/enquiries/page.tsx').includes('/api/enquiries'), 'Enquiries CRM admin page exists')

  console.log(`\n=== SUMMARY: ${passed} PASSED, ${failed} FAILED ===\n`)
  process.exit(failed > 0 ? 1 : 0)
}

run().catch(err => {
  console.error(err)
  process.exit(1)
})
