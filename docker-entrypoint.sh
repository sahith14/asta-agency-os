#!/bin/sh
# AgencyOS container entrypoint (Neon PostgreSQL + Cloudflare R2).
# 1. Apply reviewed Prisma migrations via DIRECT_URL (never destructive db push).
#    - Idempotent: no-op when all migrations are already applied.
# 2. Run idempotent bootstrap seed (initial portfolio + Founder only once;
#    never overwrites existing Founder changes or deleted portfolio items).
# 3. Hand off to the Next.js standalone server (runtime uses pooled DATABASE_URL).
set -e

echo "[entrypoint] Applying reviewed Prisma migrations (prisma migrate deploy)..."
bunx prisma migrate deploy

echo "[entrypoint] Running idempotent production bootstrap seed..."
bun scripts/seed-production.mjs

echo "[entrypoint] Starting AgencyOS on port ${PORT:-3000}..."
exec bun server.js
