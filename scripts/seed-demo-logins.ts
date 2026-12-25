/**
 * DEMO LOGINS — one working login for EVERY role in the Role enum.
 *
 * Ensures each of the 36 employee roles has exactly one demo account
 * (reusing the acceptance-test team where it already exists), resets every
 * demo password to the canonical team password, and creates accounts for the
 * roles that had none. Founder/OWNER keeps its own canonical credential.
 *
 * Run: bun scripts/seed-demo-logins.ts
 */
import { PrismaClient } from '@prisma/client'
import { scryptSync, randomBytes } from 'crypto'

const db = new PrismaClient()
const hash = (p: string) => { const salt = randomBytes(16).toString('hex'); return `${salt}:${scryptSync(p, salt, 64).toString('hex')}` }
const verify = (p: string, stored: string) => {
  const [salt, h] = stored.split(':')
  if (!salt || !h) return false
  const candidate = scryptSync(p, salt, 64)
  const expected = Buffer.from(h, 'hex')
  return candidate.length === expected.length && candidate.equals(expected)
}

export const TEAM_PASSWORD = 'AstaTeam!2026'
export const FOUNDER_PASSWORD = 'AstaAdmin!2026'

const DEPT = {
  LEAD: 'Leadership & Administration',
  CM: 'Client & Project Management',
  CONTENT: 'Content & Creative',
  PROD: 'Production',
  POST: 'Post-Production',
  SOC: 'Marketing & Social Media',
  FIN: 'Finance',
  WEB: 'Web',
} as const

export interface DemoLogin { role: string; email: string; name: string; title: string; department: string; password: string }

// One demo login per employee role. Existing acceptance-team members are
// reused; new accounts fill the gaps.
export const DEMO_LOGINS: DemoLogin[] = [
  // ─ Leadership & Administration ─
  { role: 'OWNER', email: 'founder@astas.local', name: 'Founder', title: 'Founder', department: DEPT.LEAD, password: FOUNDER_PASSWORD },
  { role: 'OPERATIONS_MANAGER', email: 'ops.kiran@asta-agency.test', name: 'Kiran Desai', title: 'Operations Manager', department: DEPT.LEAD, password: TEAM_PASSWORD },
  { role: 'AGENCY_ADMIN', email: 'admin.roja@asta-agency.test', name: 'Roja Menon', title: 'Agency Administrator', department: DEPT.LEAD, password: TEAM_PASSWORD },
  // ─ Client & Project Management ─
  { role: 'ACCOUNT_MANAGER', email: 'am.arjun@asta-agency.test', name: 'Arjun Pillai', title: 'Account Manager', department: DEPT.CM, password: TEAM_PASSWORD },
  { role: 'CLIENT_MANAGER', email: 'cm.lakshmi@asta-agency.test', name: 'Lakshmi Rao', title: 'Client Manager', department: DEPT.CM, password: TEAM_PASSWORD },
  { role: 'PROJECT_MANAGER', email: 'pm.ravi@asta-agency.test', name: 'Ravi Prakash', title: 'Project Manager', department: DEPT.CM, password: TEAM_PASSWORD },
  { role: 'CLIENT_SUCCESS_MANAGER', email: 'cs.anitha@asta-agency.test', name: 'Anitha Rao', title: 'Client Success Manager', department: DEPT.CM, password: TEAM_PASSWORD },
  { role: 'PRODUCTION_COORDINATOR', email: 'pc.manav@asta-agency.test', name: 'Manav Gupta', title: 'Production Coordinator', department: DEPT.PROD, password: TEAM_PASSWORD },
  // ─ Content & Creative ─
  { role: 'CREATIVE_DIRECTOR', email: 'cd.zoya@asta-agency.test', name: 'Zoya Fernandes', title: 'Creative Director', department: DEPT.CONTENT, password: TEAM_PASSWORD },
  { role: 'CONTENT_MANAGER', email: 'cm.chitra@asta-agency.test', name: 'Chitra Iyer', title: 'Content Manager', department: DEPT.CONTENT, password: TEAM_PASSWORD },
  { role: 'CONTENT_STRATEGIST', email: 'strategist.ishaan@asta-agency.test', name: 'Ishaan Malhotra', title: 'Content Strategist', department: DEPT.CONTENT, password: TEAM_PASSWORD },
  { role: 'LEAD_SCRIPTWRITER', email: 'lead.mira@asta-agency.test', name: 'Mira Joshi', title: 'Lead Scriptwriter', department: DEPT.CONTENT, password: TEAM_PASSWORD },
  { role: 'SCRIPTWRITER', email: 'writer.farhan@asta-agency.test', name: 'Farhan Ali', title: 'Scriptwriter', department: DEPT.CONTENT, password: TEAM_PASSWORD },
  { role: 'COPYWRITER', email: 'copy.tara@asta-agency.test', name: 'Tara Singh', title: 'Copywriter', department: DEPT.CONTENT, password: TEAM_PASSWORD },
  // ─ Production ─
  { role: 'DOP', email: 'dop.dev@asta-agency.test', name: 'Dev Sharma', title: 'Director of Photography', department: DEPT.PROD, password: TEAM_PASSWORD },
  { role: 'PHOTOGRAPHER', email: 'photo.nik@asta-agency.test', name: 'Nikolai Rao', title: 'Photographer', department: DEPT.PROD, password: TEAM_PASSWORD },
  { role: 'VIDEOGRAPHER', email: 'video.om@asta-agency.test', name: 'Om Prakash', title: 'Videographer', department: DEPT.PROD, password: TEAM_PASSWORD },
  { role: 'CAMERA_OPERATOR', email: 'cam.rithvik@asta-agency.test', name: 'Rithvik Shetty', title: 'Camera Operator', department: DEPT.PROD, password: TEAM_PASSWORD },
  { role: 'ASSISTANT_CAMERA', email: 'acam.sana@asta-agency.test', name: 'Sana Qureshi', title: 'Assistant Camera', department: DEPT.PROD, password: TEAM_PASSWORD },
  { role: 'LIGHTING_TECHNICIAN', email: 'light.balu@asta-agency.test', name: 'Balu Krishnan', title: 'Lighting Technician', department: DEPT.PROD, password: TEAM_PASSWORD },
  { role: 'PRODUCTION_ASSISTANT', email: 'pa.nikhil@asta-agency.test', name: 'Nikhil Varma', title: 'Production Assistant', department: DEPT.PROD, password: TEAM_PASSWORD },
  // ─ Post-Production ─
  { role: 'POST_SUPERVISOR', email: 'post.shekar@asta-agency.test', name: 'Shekar Naik', title: 'Post-Production Supervisor', department: DEPT.POST, password: TEAM_PASSWORD },
  { role: 'LEAD_VIDEO_EDITOR', email: 'lead.vikram@asta-agency.test', name: 'Vikram Bose', title: 'Lead Video Editor', department: DEPT.POST, password: TEAM_PASSWORD },
  { role: 'VIDEO_EDITOR', email: 'editor01@asta-agency.test', name: 'Aarav Reddy', title: 'Video Editor', department: DEPT.POST, password: TEAM_PASSWORD },
  { role: 'ASSISTANT_VIDEO_EDITOR', email: 'aeditor.priya@asta-agency.test', name: 'Priya Das', title: 'Assistant Video Editor', department: DEPT.POST, password: TEAM_PASSWORD },
  { role: 'MOTION_GRAPHICS_ARTIST', email: 'motion.abhay@asta-agency.test', name: 'Abhay Sinha', title: 'Motion Graphics Artist', department: DEPT.POST, password: TEAM_PASSWORD },
  { role: 'COLOUR_GRADING_ARTIST', email: 'colour.geetha@asta-agency.test', name: 'Geetha Reddy', title: 'Colour Grading Artist', department: DEPT.POST, password: TEAM_PASSWORD },
  { role: 'SOUND_DESIGNER', email: 'sound.kabir@asta-agency.test', name: 'Kabir Anand', title: 'Sound Designer', department: DEPT.POST, password: TEAM_PASSWORD },
  { role: 'QC_REVIEWER', email: 'qc.ravi@asta-agency.test', name: 'Ravi Menon', title: 'QC Reviewer', department: DEPT.POST, password: TEAM_PASSWORD },
  // ─ Marketing & Social Media ─
  { role: 'SOCIAL_MEDIA_MANAGER', email: 'social.ananya@asta-agency.test', name: 'Ananya Pillai', title: 'Social Media Manager', department: DEPT.SOC, password: TEAM_PASSWORD },
  { role: 'SOCIAL_MEDIA_EXECUTIVE', email: 'sme.riya@asta-agency.test', name: 'Riya Chandra', title: 'Social Media Executive', department: DEPT.SOC, password: TEAM_PASSWORD },
  { role: 'COMMUNITY_MANAGER', email: 'community.veer@asta-agency.test', name: 'Veer Bhatt', title: 'Community Manager', department: DEPT.SOC, password: TEAM_PASSWORD },
  // ─ Finance ─
  { role: 'FINANCE_MANAGER', email: 'fin.meera@asta-agency.test', name: 'Meera Joshi', title: 'Finance Manager', department: DEPT.FIN, password: TEAM_PASSWORD },
  { role: 'SUPPORT_FINANCE', email: 'fin.support@asta-agency.test', name: 'Padma Iyer', title: 'Finance Support', department: DEPT.FIN, password: TEAM_PASSWORD },
  { role: 'ACCOUNTANT', email: 'acct.sunil@asta-agency.test', name: 'Sunil Grover', title: 'Accountant', department: DEPT.FIN, password: TEAM_PASSWORD },
  // ─ Web ─
  { role: 'WEB_DEVELOPER', email: 'web.dinesh@asta-agency.test', name: 'Dinesh Kulkarni', title: 'Web Developer', department: DEPT.WEB, password: TEAM_PASSWORD },
]

async function main() {
  console.log('Seeding demo logins for every role…\n')

  for (const d of DEMO_LOGINS) {
    const existing = await db.employee.findUnique({ where: { email: d.email } })
    if (existing) {
      // Refresh role/title/department + canonical password so the login is guaranteed to work.
      const needsReset = !verify(d.password, existing.passwordHash) || existing.mustChangePassword || !existing.isActive
      await db.employee.update({
        where: { id: existing.id },
        data: {
          role: d.role as never,
          name: existing.email === 'founder@astas.local' ? existing.name : d.name,
          title: d.title,
          department: d.department,
          isActive: true,
          mustChangePassword: false,
          ...(needsReset || true ? { passwordHash: hash(d.password) } : {}),
        },
      })
      console.log(`✓ refreshed ${d.role.padEnd(24)} ${d.email}`)
    } else {
      await db.employee.create({
        data: {
          email: d.email,
          name: d.name,
          role: d.role as never,
          title: d.title,
          department: d.department,
          employmentStatus: 'ACTIVE',
          joinedAt: new Date('2026-06-01'),
          passwordHash: hash(d.password),
          mustChangePassword: false,
        },
      })
      console.log(`✓ created  ${d.role.padEnd(24)} ${d.email}`)
    }
  }

  // Also normalise the other acceptance-team members (editors 02-12, 2nd writer,
  // 2nd photographer) so their passwords are the same canonical value.
  const extras = [
    'editor02@asta-agency.test', 'editor03@asta-agency.test', 'editor04@asta-agency.test',
    'editor05@asta-agency.test', 'editor06@asta-agency.test', 'editor07@asta-agency.test',
    'editor08@asta-agency.test', 'editor09@asta-agency.test', 'editor10@asta-agency.test',
    'editor11@asta-agency.test', 'editor12@asta-agency.test',
    'writer.divya@asta-agency.test', 'photo.sneha@asta-agency.test',
  ]
  for (const email of extras) {
    const existing = await db.employee.findUnique({ where: { email } })
    if (existing && !verify(TEAM_PASSWORD, existing.passwordHash)) {
      await db.employee.update({ where: { id: existing.id }, data: { passwordHash: hash(TEAM_PASSWORD), mustChangePassword: false, isActive: true } })
      console.log(`✓ reset    ${'VIDEO_EDITOR'.padEnd(24)} ${email}`)
    }
  }

  // Final in-DB verification that every demo login's password verifies.
  console.log('\nVerifying stored hashes…')
  let fails = 0
  for (const d of DEMO_LOGINS) {
    const e = await db.employee.findUnique({ where: { email: d.email } })
    if (!e || !verify(d.password, e.passwordHash)) { console.error(`✗ FAIL ${d.role} ${d.email}`); fails++ }
  }
  if (fails) { console.error(`${fails} demo logins failed verification`); process.exit(1) }
  console.log(`All ${DEMO_LOGINS.length} employee demo logins verify against the DB.\n`)

  console.log('DEMO LOGINS')
  console.log('───────────')
  for (const d of DEMO_LOGINS) {
    console.log(`${d.role.padEnd(24)} ${d.email.padEnd(34)} ${d.password}`)
  }
  console.log(`${'CLIENT'.padEnd(24)} owner@papiliocafe.example          Papilio-2026!  (Papilio Cafe portal)`)
  console.log(`${'CLIENT'.padEnd(24)} owner@ooveva.example               Ooveva-2026!   (Ooveva Kitchen portal)`)
}

main().catch(e => { console.error(e); process.exit(1) }).finally(() => db.$disconnect())
