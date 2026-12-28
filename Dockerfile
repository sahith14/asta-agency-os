# syntax=docker/dockerfile:1
# ─────────────────────────────────────────────────────────────────────────────
# AgencyOS production image — Next.js 16 standalone + Prisma + Neon PostgreSQL.
#
# Database lives in managed Neon PostgreSQL (DATABASE_URL pooled runtime,
# DIRECT_URL unpooled migrations). Uploaded media lives in Cloudflare R2.
# Secrets are NEVER baked into the image — supplied at runtime via env vars.
# ─────────────────────────────────────────────────────────────────────────────

# ── 1. Install dependencies ─────────────────────────────────────────────────
FROM oven/bun:1 AS deps
WORKDIR /app
COPY package.json bun.lock ./
COPY prisma ./prisma
RUN bun install --frozen-lockfile

# ── 2. Build the standalone bundle ──────────────────────────────────────────
FROM oven/bun:1 AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Safe non-secret placeholder URLs satisfy build-time Prisma & db.ts validation;
# no real database is contacted during build.
ENV DATABASE_URL="postgresql://placeholder:placeholder@localhost:5432/neondb?sslmode=require"
ENV DIRECT_URL="postgresql://placeholder:placeholder@localhost:5432/neondb?sslmode=require"
RUN bunx prisma generate
RUN bun run build

# ── 3. Runtime image ────────────────────────────────────────────────────────
FROM oven/bun:1 AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

RUN mkdir -p /app/public/uploads/portfolio /app/public/uploads/versions /app/public/uploads/galaxy /app/public/uploads/media

# Full node_modules first (gives the entrypoint the Prisma CLI for
# `prisma migrate deploy`), then the standalone bundle on top.
COPY --from=deps /app/node_modules ./node_modules
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/scripts/seed-production.mjs ./scripts/seed-production.mjs
COPY docker-entrypoint.sh ./
RUN chmod +x docker-entrypoint.sh

EXPOSE 3000
ENTRYPOINT ["./docker-entrypoint.sh"]
