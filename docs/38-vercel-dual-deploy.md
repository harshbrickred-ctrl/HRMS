# 38 — Vercel dual deploy (Option B)

**Purpose:** Run two live environments from four Vercel projects — production from `main`, development staging from `dev` — without cross-wiring APIs or databases.

**Related:** [22-deployment-guide.md](22-deployment-guide.md) · [37-salary-ui-guide.md](37-salary-ui-guide.md)

---

## 1. Topology

| Vercel project | Git production branch | Root directory | Live URL |
|----------------|----------------------|----------------|----------|
| `peopleos` | `main` only | `apps/web` | `https://peopleos.vercel.app` |
| `peopleos-api` | `main` only | `apps/api` | `https://peopleos-api.vercel.app` |
| `peopleos-dev` | `dev` only | `apps/web` | `https://peopleos-dev.vercel.app` |
| `peopleos-api-dev` | `dev` only | `apps/api` | `https://peopleos-api-dev.vercel.app` |

```
main  → peopleos          → peopleos-api          → Neon production
dev   → peopleos-dev      → peopleos-api-dev      → Neon development
```

**Rule:** Never reuse the production Neon `DATABASE_URL` on `peopleos-api-dev`.

---

## 2. Git workflow

1. Developers push / open PRs against **`dev`**. Staging pair redeploys automatically.
2. When a change is correct and ready, merge **`dev` → `main`** (PR preferred).
3. Production pair redeploys from **`main`** only.
4. Do not force-push `main`. Treat it as the release branch.

---

## 3. Create the four Vercel projects

For each project:

1. Import GitHub repo `harshbrickred-ctrl/HRMS`.
2. Set **Root Directory** to `apps/web` or `apps/api` as in the table above.
3. Set **Production Branch**:
   - Prod pair → `main`
   - Staging pair → `dev`
4. Disable auto-deploy of the other branch (project setting: ignore non-production branches, or an Ignored Build Step that exits when `VERCEL_GIT_COMMIT_REF` is wrong).
5. Assign the project domains listed in the table (`peopleos.vercel.app`, etc.).

Framework presets:

- Web: Vite / static build from `apps/web`
- API: use existing [`apps/api/vercel.json`](../apps/api/vercel.json) (Nest serverless + Prisma)

---

## 4. Environment variables

### Web — `peopleos` (main)

| Variable | Value |
|----------|--------|
| `VITE_API_BASE_URL` | `https://peopleos-api.vercel.app` |

### Web — `peopleos-dev` (dev)

| Variable | Value |
|----------|--------|
| `VITE_API_BASE_URL` | `https://peopleos-api-dev.vercel.app` |

Redeploy after changing `VITE_*` (they are baked in at build time).

### API — both `peopleos-api` and `peopleos-api-dev`

| Variable | Notes |
|----------|--------|
| `DATABASE_URL` | Own Neon DB (prod vs dev). Must include Neon host for the serverless adapter. |
| `JWT_SECRET` | Distinct secrets per environment. |
| `WEB_ORIGIN` | Matching frontend origin, e.g. `https://peopleos.vercel.app` or `https://peopleos-dev.vercel.app`. |
| Mail / SMTP | Prefer a non-prod mailbox on staging. |
| Payment / Razorpay | Use test keys on staging. |
| `CRON_SECRET` | Shared secret for the accrual cron Authorization header (if used). |

### API — `peopleos-api` (main) only

| Variable | Value |
|----------|--------|
| `ALLOW_CRON` | `true` |

Leave accrual cron is declared in `apps/api/vercel.json` for both API projects; the handler no-ops unless `ALLOW_CRON=true`. Do **not** set this on `peopleos-api-dev`.

CORS also allows `peopleos.vercel.app` and `peopleos-dev.vercel.app` when `WEB_ORIGIN` is set to a specific origin (see `apps/api/src/main.ts`).

---

## 5. Neon databases

1. Keep the existing production Neon database for `peopleos-api`.
2. Create a second Neon database (or Neon branch) for development.
3. Put that connection string only on `peopleos-api-dev` as `DATABASE_URL`.
4. Run migrations against the **dev** DB before relying on staging:

```bash
# From repo root, with the DEV DATABASE_URL exported
cd apps/api
npx prisma migrate deploy
# Seed only if you want demo users on staging
# npx prisma db seed
```

5. Repeat `migrate deploy` on production after releasing schema changes via `main`.

---

## 6. How the web finds its API

1. Prefer `VITE_API_BASE_URL` (set per Vercel web project).
2. Fallback host map in `apps/web/src/lib/api.ts`:
   - `peopleos.vercel.app` → `https://peopleos-api.vercel.app`
   - `peopleos-dev.vercel.app` → `https://peopleos-api-dev.vercel.app`
3. Localhost uses the Vite proxy to `http://127.0.0.1:3000` (empty API base).

`apps/web/vercel.json` is SPA-only (no hardcoded rewrite to production API).

Mobile continues to default to the production API (`apps/mobile/src/lib/api.ts`) unless you add a separate staging mobile build later.

---

## 7. Smoke checks after first dual deploy

**Production**

1. Open `https://peopleos.vercel.app` and sign in.
2. In DevTools → Network, confirm API calls go to `https://peopleos-api.vercel.app` (not `-dev`).
3. Hit a known page (Employees / Organization). Confirm data and no CORS errors.

**Staging**

1. Open `https://peopleos-dev.vercel.app` and sign in (dev DB users).
2. Confirm API calls go to `https://peopleos-api-dev.vercel.app`.
3. Create a harmless test record on staging; confirm it does **not** appear on production.

**Cron**

1. Staging cron invocation should return `{ skipped: true, ... }` without `ALLOW_CRON`.
2. Production with `ALLOW_CRON=true` and valid `CRON_SECRET` bearer should run accrual.

---

## 8. Checklist (first-time setup)

- [ ] `peopleos` + `peopleos-api` exist, Production Branch = `main`, roots set
- [ ] `peopleos-dev` + `peopleos-api-dev` exist, Production Branch = `dev`, roots set
- [ ] Other branch auto-deploys disabled on each project
- [ ] Domains assigned as in the topology table
- [ ] Web env `VITE_API_BASE_URL` set on both web projects; redeployed
- [ ] Separate Neon DBs; migrate (and optionally seed) on both
- [ ] API env vars set; `ALLOW_CRON=true` only on production API
- [ ] Smoke checks in §7 pass
