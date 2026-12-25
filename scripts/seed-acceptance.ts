/**
 * ACCEPTANCE TEST SEED — the canonical spec §22 dataset.
 *
 * Part A (direct DB): wipes business data, creates the full team of ~20
 * employees across every department, the package, and a second isolation-test
 * isolation-test client (Ooveva — an internal business record, no portal account).
 * Part B (via the real API, founder session): creates Papilio Cafe + its
 * 12-video monthly project exactly like the founder would in the UI — proving
 * TEST 1 and TEST 2 end-to-end through the actual application code.
 *
 * Run: bun scripts/seed-acceptance.ts
 */
import { PrismaClient } from '@prisma/client'
import { scryptSync, randomBytes } from 'crypto'

const db = new PrismaClient()
const hash = (p: string) => { const salt = randomBytes(16).toString('hex'); return `${salt}:${scryptSync(p, salt, 64).toString('hex')}` }
const BASE = 'http://localhost:3000'
let founderToken = ''

async function api(path: string, method: string, body?: unknown, token?: string) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ?? founderToken ? { Authorization: `Bearer ${token ?? founderToken}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status}: ${JSON.stringify(data).slice(0, 200)}`)
  return data
}

const DEPTS = {
  LEAD: 'Leadership & Administration',
  CM: 'Client & Project Management',
  CONTENT: 'Content & Creative',
  PROD: 'Production',
  POST: 'Post-Production',
  SOC: 'Marketing & Social Media',
  FIN: 'Finance',
}

async function employee(email: string, name: string, role: string, department: string, title: string, extras: string[] = []) {
  const existing = await db.employee.findUnique({ where: { email } })
  if (existing) await db.employee.delete({ where: { id: existing.id } })
  const emp = await db.employee.create({
    data: {
      email, name, role: role as 'OWNER', title, department,
      employmentStatus: 'ACTIVE', joinedAt: new Date('2026-06-01'),
      passwordHash: hash('AstaTeam!2026'), mustChangePassword: false,
    },
  })
  if (extras.length) {
    await db.employeeRole.createMany({ data: extras.filter(e => e !== role).map(r => ({ employeeId: emp.id, role: r as 'OWNER' })) })
  }
  return emp
}

async function main() {
  console.log('── Part A: wipe + team ──────────────────────────────')
  // Wipe ALL business data (keep the two OWNER founders + public portfolio)
  await db.notification.deleteMany()
  await db.auditLog.deleteMany()
  await db.deliverableStatusHistory.deleteMany()
  await db.deliverableComment.deleteMany()
  await db.socialContent.deleteMany()
  await db.videoVersion.deleteMany()
  await db.creativeBriefVersion.deleteMany()
  await db.mediaAsset.deleteMany()
  await db.shootAssignment.deleteMany()
  await db.shootDeliverable.deleteMany()
  await db.equipmentReservation.deleteMany()
  await db.shootSession.deleteMany()
  await db.taskComment.deleteMany()
  await db.task.deleteMany()
  await db.projectScopeChange.deleteMany()
  await db.videoDeliverable.deleteMany()
  await db.videoProject.deleteMany()
  await db.project.deleteMany()
  await db.payment.deleteMany()
  await db.invoice.deleteMany()
  await db.meeting.deleteMany()
  await db.contact.deleteMany()
  await db.siteEnquiry.deleteMany()
  await db.client.deleteMany()
  await db.videoPackage.deleteMany()
  await db.session.deleteMany()
  // Remove every employee except the OWNER founders
  const owners = await db.employee.findMany({ where: { role: 'OWNER' } })
  await db.employee.deleteMany({ where: { id: { notIn: owners.map(o => o.id) } } })
  console.log(`wiped. kept owners: ${owners.map(o => o.email).join(', ')}`)

  // Reset the founder password to the canonical credential
  await db.employee.update({ where: { email: 'founder@astas.local' }, data: { passwordHash: hash('AstaAdmin!2026'), mustChangePassword: false } })

  // ── The team (spec §22) ──
  const pm = await employee('pm.ravi@asta-agency.test', 'Ravi Prakash', 'PROJECT_MANAGER', DEPTS.CM, 'Project Manager')
  const csm = await employee('cs.anitha@asta-agency.test', 'Anitha Rao', 'CLIENT_SUCCESS_MANAGER', DEPTS.CM, 'Client Success Manager')
  const cm = await employee('cm.chitra@asta-agency.test', 'Chitra Iyer', 'CONTENT_MANAGER', DEPTS.CONTENT, 'Content Manager')
  const writer1 = await employee('writer.farhan@asta-agency.test', 'Farhan Ali', 'SCRIPTWRITER', DEPTS.CONTENT, 'Scriptwriter')
  const writer2 = await employee('writer.divya@asta-agency.test', 'Divya Nair', 'SCRIPTWRITER', DEPTS.CONTENT, 'Scriptwriter')
  const dop = await employee('dop.dev@asta-agency.test', 'Dev Sharma', 'DOP', DEPTS.PROD, 'Director of Photography')
  const photo1 = await employee('photo.nik@asta-agency.test', 'Nikolai Rao', 'PHOTOGRAPHER', DEPTS.PROD, 'Photographer')
  const photo2 = await employee('photo.sneha@asta-agency.test', 'Sneha Kulkarni', 'PHOTOGRAPHER', DEPTS.PROD, 'Photographer')
  const leadEditor = await employee('lead.vikram@asta-agency.test', 'Vikram Bose', 'LEAD_VIDEO_EDITOR', DEPTS.POST, 'Lead Video Editor')
  const qc = await employee('qc.ravi@asta-agency.test', 'Ravi Menon', 'QC_REVIEWER', DEPTS.POST, 'Quality Control Reviewer')
  const social = await employee('social.ananya@asta-agency.test', 'Ananya Pillai', 'SOCIAL_MEDIA_MANAGER', DEPTS.SOC, 'Social Media Manager')
  const fin = await employee('fin.meera@asta-agency.test', 'Meera Joshi', 'FINANCE_MANAGER', DEPTS.FIN, 'Finance Manager')
  const editorNames = ['Aarav Reddy', 'Bhavna Shah', 'Chetan Rao', 'Deepa Menon', 'Eshan Kapoor', 'Fatima Sheikh', 'Gaurav Nair', 'Hema Iyer', 'Imran Khan', 'Jaya Prasad', 'Kiran Mehta', 'Lata Menon']
  const editors = [] as { id: string }[]
  for (let i = 0; i < 12; i++) {
    editors.push(await employee(`editor${String(i + 1).padStart(2, '0')}@asta-agency.test`, editorNames[i], 'VIDEO_EDITOR', DEPTS.POST, 'Video Editor'))
  }
  console.log(`team: ${2 + 12 + 10} employees (founders, PM, CSM, CM, 2 writers, DOP, 2 photographers, lead editor, QC, social, finance, 12 editors)`)

  // ── The package (12 videos / month, ₹65,000) ──
  const pkg = await db.videoPackage.create({
    data: {
      name: 'Papilio Monthly — 12 Social Videos',
      description: 'Monthly video production retainer: 12 platform-native social videos, 2 shoot days, one revision round per video.',
      businessCategory: 'Cafe / Coffee Shop',
      videoCount: 12,
      shootSessions: 2,
      shootDurationHours: 5,
      revisionRounds: 1,
      deliverableFormats: '9:16 reels + 1:1 feed cuts',
      turnaroundDays: 20,
      price: 65000,
      deliverableTemplate: JSON.stringify([
        { platform: 'Instagram Reels', aspectRatio: '9:16', durationSec: 30 },
        { platform: 'Instagram Reels', aspectRatio: '9:16', durationSec: 30 },
        { platform: 'Instagram Reels', aspectRatio: '9:16', durationSec: 30 },
        { platform: 'Instagram Reels', aspectRatio: '9:16', durationSec: 30 },
        { platform: 'Instagram Reels', aspectRatio: '9:16', durationSec: 30 },
        { platform: 'Instagram Reels', aspectRatio: '9:16', durationSec: 30 },
        { platform: 'Instagram Feed', aspectRatio: '1:1', durationSec: 45 },
        { platform: 'Instagram Feed', aspectRatio: '1:1', durationSec: 45 },
        { platform: 'YouTube Shorts', aspectRatio: '9:16', durationSec: 60 },
        { platform: 'YouTube Shorts', aspectRatio: '9:16', durationSec: 60 },
        { platform: 'Instagram Reels', aspectRatio: '9:16', durationSec: 30 },
        { platform: 'Instagram Reels', aspectRatio: '9:16', durationSec: 30 },
      ]),
    },
  })

  console.log('── Part B: founder creates Papilio via the real API ──')
  const login = await api('/api/auth/login', 'POST', { email: 'founder@astas.local', password: 'AstaAdmin!2026' })
  founderToken = login.sessionToken ?? login.token
  if (!founderToken) throw new Error('no founder token: ' + JSON.stringify(login).slice(0, 200))

  // TEST 1: Founder creates Papilio Cafe
  const { client } = await api('/api/clients', 'POST', {
    name: 'Papilio Cafe',
    businessCategory: 'Cafe / Coffee Shop',
    contactName: "Maria D'Souza",
    contactEmail: 'owner@papiliocafe.example',
    contactPhone: '+91 98765 43210',
    address: '12 Kakatiya Road, Hanamkonda, Telangana',
    brandColors: JSON.stringify(['#1a1a1a', '#f5f0e6', '#c9955b']),
    brandGuidelines: 'Warm minimal cafe brand — serif wordmark, coffee-brown accents.',
    socialLinks: JSON.stringify({ instagram: 'https://instagram.com/papiliocafe', youtube: 'https://youtube.com/@papiliocafe' }),
    website: 'https://papilio.space-z.ai',
    location: 'Hanamkonda, Telangana',
    billingEmail: 'accounts@papiliocafe.example',
    billingAddress: '12 Kakatiya Road, Hanamkonda',
    communicationNotes: 'Prefers WhatsApp + weekly email summary. Best reach window: after 4 PM.',
  })
  console.log('TEST 1 ✓ Papilio Cafe created via API')

  // The 12-video monthly project (TEST 1b) with the full production team
  const { project } = await api('/api/projects', 'POST', {
    name: 'Papilio Cafe — December 2026 Content Plan',
    serviceType: 'VIDEO_PRODUCTION',
    clientId: client.id,
    managerId: pm.id,
    priority: 'HIGH',
    brief: 'Monthly social video retainer — 12 videos for December 2026 covering signature dishes, barista culture and festive promotions.',
    agreedPrice: 65000,
    targetDate: '2027-01-05T00:00:00.000Z',
    video: {
      packageId: pkg.id,
      periodLabel: 'December 2026',
      periodStart: '2026-12-01T00:00:00.000Z',
      agreedVideoCount: 12,
      revisionAllowance: 1,
      contentManagerId: cm.id,
      leadDopId: dop.id,
      leadEditorId: leadEditor.id,
      socialManagerId: social.id,
      creativeDirection: 'Warm cinematic cafe storytelling — macro pours, steam, hands, slow mornings.',
      shootLocations: 'Papilio Cafe, Kakatiya Road (bar + seating + kitchen pass)',
    },
  })
  console.log('TEST 1 ✓ monthly project created:', project.reference)

  // TEST 2: verify 12 individual video tasks were auto-generated
  const vp = await db.videoProject.findUnique({ where: { projectId: project.id } })
  const count = await db.videoDeliverable.count({ where: { videoProjectId: vp!.id } })
  if (count !== 12) throw new Error(`expected 12 deliverables, got ${count}`)
  const gen = await db.videoDeliverable.findMany({ where: { videoProjectId: vp!.id }, orderBy: { number: 'asc' } })
  if (gen.some(d => d.status !== 'IDEA')) throw new Error('generated videos not at IDEA stage')
  console.log('TEST 2 ✓ 12 individual video tasks generated at IDEA, numbered 01–12')

  // Title the videos + assign crews via the real PATCH API
  const titles = [
    'Signature Coffee Pour', 'Morning Espresso Ritual', 'Latte Art Showcase',
    'Weekend Brunch Reel', 'Chef\'s Special Tasting', 'Behind the Bar — Team Story',
    'New Season Menu Teaser', 'Customer Favourites Compilation', 'Dessert Close-ups',
    'Barista Skills Feature', 'Evening Ambience Walkthrough', 'Festive Offer Promo',
  ]
  for (let i = 0; i < 12; i++) {
    const d = gen[i]
    await api(`/api/video/deliverables/${d.id}`, 'PATCH', {
      title: titles[i],
      writerId: (i % 2 === 0 ? writer1 : writer2).id,
      dopId: dop.id,
      photographerId: (i % 2 === 0 ? photo1 : photo2).id,
      videographerId: (i % 2 === 0 ? photo2 : photo1).id,
      qcReviewerId: qc.id,
      socialManagerId: social.id,
      editorId: null, // unassigned on purpose → lead editor queue until assignment
      deadline: `2026-12-${String(10 + i).padStart(2, '0')}T18:00:00.000Z`,
    })
  }
  console.log('✓ crews assigned (writers rotate, DOP, photographers, QC, social) — editors intentionally unassigned')

  // Give videos 1–3 briefs (content stage spread for a realistic planner view)
  for (const idx of [0, 1, 2]) {
    const d = gen[idx]
    await api(`/api/video/deliverables/${d.id}/brief`, 'POST', {
      title: titles[idx],
      concept: `Concept ${idx + 1}: ${titles[idx]} — a slow, warm close-up story of craft and comfort at Papilio.`,
      objective: 'Grow reach and footfall; position Papilio as the neighbourhood craft cafe.',
      targetAudience: 'Locals 20–40, coffee culture followers, weekend families',
      hook: 'A macro shot of crema settling — "This is how a Papilio morning starts."',
      script: `[HOOK 0-3s] Macro pour, crema swirl\n[3-10s] Hands, cups, steam — barista craft\n[10-20s] Smiles, seating, the space\n[20-30s] CTA — "Your table is warm."`,
      shotList: '1. Macro pour 50mm\n2. Steam backlit\n3. Hands on cups\n4. Wide interior\n5. Logo end-card',
      platform: idx === 2 ? 'Instagram Feed' : 'Instagram Reels',
      aspectRatio: idx === 2 ? '1:1' : '9:16',
      durationSec: idx === 2 ? 45 : 30,
      cta: 'Visit Papilio — open 8 AM to 11 PM',
    })
  }
  console.log('✓ briefs written for Videos 01–03')

  // Advance video 01 → WRITING (writer assigned) via the transition API as the writer
  const writerLogin = await api('/api/auth/login', 'POST', { email: 'writer.farhan@asta-agency.test', password: 'AstaTeam!2026' })
  await api(`/api/video/deliverables/${gen[0].id}/transition`, 'POST', { to: 'WRITING' }, writerLogin.sessionToken)
  console.log('✓ Video 01 → WRITING (writer session)')


  // ── Isolation-test second client (TEST 19/20) ──
  const ooveva = await db.client.create({
    data: {
      name: 'Ooveva Kitchen', businessCategory: 'Restaurant',
      contactName: 'Srinivas K', contactEmail: 'srinivas@ooveva.example',
    },
  })
  const oovProj = await db.project.create({
    data: {
      reference: `VP-${Date.now().toString(36).toUpperCase()}`, name: 'Ooveva — January 2027 Plan',
      serviceType: 'VIDEO_PRODUCTION', clientId: ooveva.id, managerId: pm.id, status: 'IN_PROGRESS', agreedPrice: 40000,
    },
  })
  const oovVp = await db.videoProject.create({
    data: { projectId: oovProj.id, agreedVideoCount: 4, periodLabel: 'January 2027', periodStart: new Date('2027-01-01'), contentManagerId: cm.id, leadDopId: dop.id, leadEditorId: leadEditor.id, socialManagerId: social.id },
  })
  const editor11 = editors[10]
  await db.videoDeliverable.create({
    data: {
      reference: `VD-${Date.now().toString(36).toUpperCase()}A`, projectId: oovProj.id, videoProjectId: oovVp.id,
      number: 1, title: 'Wood-fired Pizza Theatre', status: 'EDITING', editorId: editor11.id, writerId: writer2.id, dopId: dop.id, qcReviewerId: qc.id, socialManagerId: social.id,
      deadline: new Date('2027-01-10'),
    },
  })
  console.log('✓ isolation fixtures: Ooveva client + 1 video assigned to editor11')

  // ── Finance fixtures: invoice + payment for Papilio December ──
  const inv = await db.invoice.create({
    data: { number: `INV-${new Date().getFullYear()}-0001`, clientId: client.id, projectId: project.id, amount: 65000, status: 'SENT', issuedAt: new Date(), dueDate: new Date('2026-12-28') },
  })
  await db.payment.create({
    data: { invoiceId: inv.id, clientId: client.id, amount: 32500, method: 'BANK_TRANSFER', reference: 'NEFT-889012', notes: '50% advance', receivedAt: new Date(), recordedById: fin.id },
  })
  console.log('✓ finance fixtures: ₹65,000 invoice, ₹32,500 advance payment recorded')

  await db.$disconnect()
  console.log('\nSEED COMPLETE — ready for acceptance tests.')
}

main().catch(e => { console.error('SEED FAILED:', e); process.exit(1) })
