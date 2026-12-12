# EduAssist (`edu-app`)

Role-based online exam and study-material platform built with Next.js 16 (App Router), NextAuth, Prisma 7, and PostgreSQL.

## Stack

- **Framework:** Next.js 16.2 (React 19 + React Compiler, Turbopack, `src/proxy.ts`)
- **Auth:** NextAuth v4 (`CredentialsProvider` with role-scoped Student, Teacher, Admin login & JWT sessions)
- **Database:** PostgreSQL + Prisma 7 (`@prisma/adapter-pg` + `pg`)
- **Data Fetching & Validation:** SWR + Zod v4 + Tailwind CSS v4

## Local Quickstart

1. Copy environment variables:
   ```bash
   cp .env.example .env
   ```
2. Start PostgreSQL (via Docker Compose or local Postgres):
   ```bash
   docker compose up -d db
   ```
3. Install dependencies, apply migrations, and optionally seed sample data:
   ```bash
   npm ci
   npx prisma migrate deploy
   npm run db:seed
   ```
4. Create an admin account anytime via CLI:
   ```bash
   npm run create-admin admin@example.com strong-password
   ```
5. Start the development server:
   ```bash
   npm run dev
   ```

## Scripts

- `npm run dev` — Start Next.js development server
- `npm run typecheck` — Run TypeScript (`tsc --noEmit`)
- `npm run lint` — Run ESLint across the repository
- `npm test` — Run Vitest unit tests
- `npm run test:e2e:api` — Run API end-to-end suite (`tests/e2e-api.mjs`) against a running server + DB
- `npm run test:e2e` — Run Playwright browser E2E suite (`e2e/edu-app.spec.ts`)
- `npm run build` — Generate Prisma client and build Next.js for production
- `npm run db:migrate:deploy` — Apply Prisma migrations in production
- `npm run db:seed` — Run idempotent seed script (`prisma/seed.mjs`)
- `npm run create-admin` — Provision an Admin user via `scripts/create-admin.js`

## Deployment

### Vercel
- Configured via `vercel.json` and `.github/workflows/deploy-vercel.yml`.
- Set `DATABASE_URL` (pooled connection string, e.g. Neon/Supabase Transaction Pooler), `DIRECT_URL` (unpooled URL for Prisma migrations), `NEXTAUTH_SECRET`, and `NEXTAUTH_URL` in Vercel project environment variables.
- Optionally set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` for distributed multi-instance rate limiting (falls back automatically to in-memory rate limiting when unset).
- For GitHub Actions production deploys on `main`, configure `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, and `DATABASE_URL` repository secrets.

### Docker
- Multi-stage production build (`Dockerfile`) using `output: "standalone"` (`DOCKER_BUILD=1`) and `/api/health` healthcheck.
- Run the full stack locally with:
  ```bash
  docker compose up --build
  ```
