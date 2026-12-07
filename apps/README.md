# PeopleOS apps

## Prerequisites

- Node.js 20+ (Node 22+ recommended for Expo SDK 57)
- Docker Desktop running

## Quick start

```bash
# from repo root
docker compose up -d
cd apps/api
npx prisma migrate dev
npm run prisma:seed
npm run start:dev

# other terminal — web
npm run dev:web

# optional — native mobile (Expo)
npm run dev:mobile
npm run dev:mobile:web
```

Alumni Login
http://localhost:5173/alumni/login


Open http://localhost:5173/login — employees land on **ESS** (`/ess`); **Admin** lands on `/admin`; Leadership on `/exec`.  
The sidebar shows **Me** for employee personas, plus Team / HR / Admin / Leadership when roles allow. Admin and Leadership do **not** get Me / ESS (D-041).

**Postgres:** `localhost:5440`  
**Mailpit (OTP emails):** UI http://localhost:8025 · SMTP `localhost:1025`

**Forgot password:** http://localhost:5173/forgot-password (OTP arrives in Mailpit)

**Seed users (local only, password `ChangeMe123!`):**

| Email | Roles |
|-------|--------|
| `admin@peopleos.local` | `SYS` (Security Admin only — not an employee) |
| `employee@peopleos.local` | `EMP` |
| `manager@peopleos.local` | `MGR`, `EMP` |
| `hr@peopleos.local` | `HRA`, `EMP` |
| `it@peopleos.local` | `ITA`, `EMP` |

Admin role UI: http://localhost:5173/admin/roles (requires `rbac.assign`)

## Workspace layout

| App | Path | Stack |
|-----|------|--------|
| API | `apps/api` | NestJS + Prisma |
| Web | `apps/web` | Vite + React |
| Mobile | `apps/mobile` | Expo (React Native) — ESS-first, Design44 |
