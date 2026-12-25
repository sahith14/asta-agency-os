# ASTA AGENCY OS — Demo Logins (every role)

One working login per staff role. All verified against `POST /api/auth/login`.
Sign in at **`/login`** — internal application only (no client portal; client logins were removed).

Team password for all staff demo accounts: **`AstaTeam!2026`**
Founder: **`AstaAdmin!2026`**

## Leadership & Administration

| Role | Email | Password |
|---|---|---|
| OWNER (Founder) | `founder@astas.local` | `AstaAdmin!2026` |
| OPERATIONS_MANAGER | `ops.kiran@asta-agency.test` | `AstaTeam!2026` |
| AGENCY_ADMIN | `admin.roja@asta-agency.test` | `AstaTeam!2026` |

## Client & Project Management

| Role | Email | Password |
|---|---|---|
| ACCOUNT_MANAGER | `am.arjun@asta-agency.test` | `AstaTeam!2026` |
| CLIENT_MANAGER (legacy) | `cm.lakshmi@asta-agency.test` | `AstaTeam!2026` |
| PROJECT_MANAGER | `pm.ravi@asta-agency.test` | `AstaTeam!2026` |
| CLIENT_SUCCESS_MANAGER | `cs.anitha@asta-agency.test` | `AstaTeam!2026` |
| PRODUCTION_COORDINATOR | `pc.manav@asta-agency.test` | `AstaTeam!2026` |

## Content & Creative

| Role | Email | Password |
|---|---|---|
| CREATIVE_DIRECTOR | `cd.zoya@asta-agency.test` | `AstaTeam!2026` |
| CONTENT_MANAGER | `cm.chitra@asta-agency.test` | `AstaTeam!2026` |
| CONTENT_STRATEGIST | `strategist.ishaan@asta-agency.test` | `AstaTeam!2026` |
| LEAD_SCRIPTWRITER | `lead.mira@asta-agency.test` | `AstaTeam!2026` |
| SCRIPTWRITER | `writer.farhan@asta-agency.test` | `AstaTeam!2026` |
| SCRIPTWRITER (2nd) | `writer.divya@asta-agency.test` | `AstaTeam!2026` |
| COPYWRITER | `copy.tara@asta-agency.test` | `AstaTeam!2026` |

## Production

| Role | Email | Password |
|---|---|---|
| DOP | `dop.dev@asta-agency.test` | `AstaTeam!2026` |
| PHOTOGRAPHER | `photo.nik@asta-agency.test` | `AstaTeam!2026` |
| PHOTOGRAPHER (2nd) | `photo.sneha@asta-agency.test` | `AstaTeam!2026` |
| VIDEOGRAPHER | `video.om@asta-agency.test` | `AstaTeam!2026` |
| CAMERA_OPERATOR | `cam.rithvik@asta-agency.test` | `AstaTeam!2026` |
| ASSISTANT_CAMERA | `acam.sana@asta-agency.test` | `AstaTeam!2026` |
| LIGHTING_TECHNICIAN | `light.balu@asta-agency.test` | `AstaTeam!2026` |
| PRODUCTION_ASSISTANT | `pa.nikhil@asta-agency.test` | `AstaTeam!2026` |

## Post-Production

| Role | Email | Password |
|---|---|---|
| POST_SUPERVISOR | `post.shekar@asta-agency.test` | `AstaTeam!2026` |
| LEAD_VIDEO_EDITOR | `lead.vikram@asta-agency.test` | `AstaTeam!2026` |
| VIDEO_EDITOR | `editor01@asta-agency.test` | `AstaTeam!2026` |
| VIDEO_EDITOR (02–12) | `editor02…editor12@asta-agency.test` | `AstaTeam!2026` |
| ASSISTANT_VIDEO_EDITOR | `aeditor.priya@asta-agency.test` | `AstaTeam!2026` |
| MOTION_GRAPHICS_ARTIST | `motion.abhay@asta-agency.test` | `AstaTeam!2026` |
| COLOUR_GRADING_ARTIST | `colour.geetha@asta-agency.test` | `AstaTeam!2026` |
| SOUND_DESIGNER | `sound.kabir@asta-agency.test` | `AstaTeam!2026` |
| QC_REVIEWER | `qc.ravi@asta-agency.test` | `AstaTeam!2026` |

## Marketing & Social Media

| Role | Email | Password |
|---|---|---|
| SOCIAL_MEDIA_MANAGER | `social.ananya@asta-agency.test` | `AstaTeam!2026` |
| SOCIAL_MEDIA_EXECUTIVE | `sme.riya@asta-agency.test` | `AstaTeam!2026` |
| COMMUNITY_MANAGER | `community.veer@asta-agency.test` | `AstaTeam!2026` |

## Finance

| Role | Email | Password |
|---|---|---|
| FINANCE_MANAGER | `fin.meera@asta-agency.test` | `AstaTeam!2026` |
| SUPPORT_FINANCE (legacy) | `fin.support@asta-agency.test` | `AstaTeam!2026` |
| ACCOUNTANT | `acct.sunil@asta-agency.test` | `AstaTeam!2026` |

## Web

| Role | Email | Password |
|---|---|---|
| WEB_DEVELOPER | `web.dinesh@asta-agency.test` | `AstaTeam!2026` |

## Google sign-in

- `founder@astas.local` — password login above
- `sahithreddy601@gmail.com` — Google OAuth (works on localhost/real domain only, not the sandbox preview URL)

Re-run the seed any time (idempotent): `bun scripts/seed-demo-logins.ts`
