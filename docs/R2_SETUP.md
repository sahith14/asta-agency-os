# Cloudflare R2 Object Storage Setup (Stage 2)

ASTA Agency OS includes a unified S3-compatible storage adapter (`src/lib/storage.ts`) with direct presigned uploads (`/api/uploads/presign` → direct browser PUT → `/api/uploads/complete`).

Until R2 environment variables are configured, the adapter safely operates in **`local`** mode for development. **Production persistence on Render Free is NOT active until R2 is configured and verified.**

## 1. Required Server-Side Environment Variables

Add these to Render (`Dashboard → Service → Environment`):

```env
R2_ACCOUNT_ID=<cloudflare-account-id>
R2_ACCESS_KEY_ID=<r2-api-token-access-key-id>
R2_SECRET_ACCESS_KEY=<r2-api-token-secret-access-key>
R2_BUCKET_NAME=asta-agency-media
R2_PUBLIC_BASE_URL=https://media.astaportal.online
UPLOAD_SIGNING_SECRET=<random-64-hex-string>
```

Generate `UPLOAD_SIGNING_SECRET` with:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Never expose `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, or `UPLOAD_SIGNING_SECRET` with a `NEXT_PUBLIC_` prefix.

## 2. Bucket & Access Policy

1. Create an R2 bucket (e.g. `asta-agency-media`) in Cloudflare Dashboard → **R2 Object Storage**.
2. Create an R2 API Token scoped strictly to **Object Read & Write** on `asta-agency-media` only.
3. For **public portfolio media (`portfolio/*`)**:
   - Either attach a custom domain (recommended: `media.astaportal.online`) and set `R2_PUBLIC_BASE_URL=https://media.astaportal.online`, **or**
   - Restrict public access to `portfolio/*` only via a Cloudflare Transform Rule / Worker so `versions/*`, `galaxy/*`, and `media/*` remain private.
4. Keep `versions/*`, `galaxy/*`, and `media/*` **private** — never make the entire bucket world-readable.

## 3. R2 CORS Policy

In Cloudflare Dashboard → R2 → `asta-agency-media` → **Settings → CORS Policy**:

```json
[
  {
    "AllowedOrigins": [
      "https://astaportal.online",
      "https://www.astaportal.online",
      "http://localhost:3005",
      "http://localhost:3000"
    ],
    "AllowedMethods": ["GET", "HEAD", "PUT"],
    "AllowedHeaders": ["Content-Type"],
    "ExposeHeaders": ["ETag", "Content-Length", "Content-Range"],
    "MaxAgeSeconds": 3600
  }
]
```

## 4. Migrating Existing Portfolio Files

Existing local references in `db/custom.db` (`public/uploads/portfolio/*`) remain untouched until you upload them to R2 under the exact same object keys:
- `portfolio/a6238964-51bd-419d-ae88-2cf2b142f633.mp4`
- `portfolio/cafedowntown.jpg`
- `portfolio/dsplounge.jpg`
- `portfolio/oovevacafe.jpg`
- `portfolio/ovianto.jpg`
- `portfolio/papiliocafe.jpg`

After verifying each file loads from `R2_PUBLIC_BASE_URL/portfolio/<file>`, update `PortfolioItem.thumbnailUrl` / `mediaUrl` in a single backed-up migration.

## 5. Verification Checklist (Once Credentials Are Added)

1. Upload a small portfolio image via `/api/uploads/presign` → PUT → `/api/uploads/complete`.
2. Upload a large (>64 MB) portfolio video and confirm Render RAM does not spike.
3. Verify direct video `206 Partial Content` Range requests and `Content-Length` from `R2_PUBLIC_BASE_URL`.
4. Confirm fake content (HTML renamed to `.mp4`) is rejected (`415`) and automatically deleted from R2.
5. Restart / redeploy Render and confirm the uploaded image and video remain accessible.
