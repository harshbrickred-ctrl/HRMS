// Access matrix: logs in as each seed persona and records the HTTP status of read-only
// probes. Used to prove the admin cutover changes only what it should.
//
//   node scripts/access-matrix.mjs                 print the matrix
//   node scripts/access-matrix.mjs --save base.json  write a snapshot
//   node scripts/access-matrix.mjs --diff base.json  compare with a snapshot
//
// Login is throttled (10/min), so this logs in five times and then waits for nothing.
import { readFileSync, writeFileSync } from 'node:fs';

const BASE = process.env.API_URL ?? 'http://localhost:3000/api/v1';
const PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? 'ChangeMe123!';
const YEAR = new Date().getFullYear();
const MONTH = String(new Date().getMonth() + 1).padStart(2, '0');

const USERS = {
  sys: 'admin@peopleos.local',
  hr: 'hr@peopleos.local',
  it: 'it@peopleos.local',
  mgr: 'manager@peopleos.local',
  emp: 'employee@peopleos.local',
};

/** Endpoints owned by other roles. After the cutover SYS must get 403 on all of them. */
export const NON_ADMIN = [
  '/hr/org',
  '/hr/employees',
  '/hr/roles',
  '/attendance/shifts',
  '/attendance/holidays',
  '/attendance/devices',
  '/attendance/exceptions',
  `/attendance/register/${YEAR}/${Number(MONTH)}`,
  `/salary/month?month=${YEAR}-${MONTH}`,
  '/salary/payout',
  '/assets',
  '/assets/summary',
  '/assets/categories/all',
  '/assets/tickets',
  '/assets/dashboard',
  '/assets/requests',
  '/assets/maintenance',
  '/alumni/admin/overview',
  '/alumni/admin/records',
  '/alumni/admin/events',
  '/reports/summary',
  '/reports/workflows',
  '/leave/company',
  '/leave/team',
];

/** Admin-owned endpoints. SYS must always get a non-403 on these. */
export const ADMIN_OWNED = [
  '/leave/admin/types',
  '/leave/admin/overview',
  '/leave/admin/requests',
  '/roles',
  '/users',
  '/rbac/me/permissions',
  '/admin/hr/org',
  '/admin/hr/employees',
  '/admin/hr/roles',
  '/admin/attendance/shifts',
  '/admin/attendance/holidays',
  '/admin/attendance/devices',
  '/admin/attendance/exceptions',
  `/admin/attendance/register/${YEAR}/${Number(MONTH)}`,
  `/admin/payroll/month?month=${YEAR}-${MONTH}`,
  '/admin/payroll/payout',
  '/admin/assets',
  '/admin/assets/summary',
  '/admin/assets/categories/all',
  '/admin/assets/tickets',
  '/admin/assets/dashboard',
  '/admin/assets/requests',
  '/admin/assets/maintenance',
  '/admin/alumni/overview',
  '/admin/alumni/records',
  '/admin/alumni/events',
  '/admin/reports/summary',
  '/admin/reports/workflows',
  '/admin/audit',
];

/** HR-owned leave endpoints added in phase 4. */
export const HR_LEAVE = ['/leave/hr/requests', '/leave/hr/balances'];

const PROBES = [...NON_ADMIN, ...ADMIN_OWNED, ...HR_LEAVE];

async function login(email) {
  const response = await fetch(`${BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  if (!response.ok) throw new Error(`login ${email} -> ${response.status}`);
  return (await response.json()).accessToken;
}

async function probe(path, token) {
  try {
    const response = await fetch(`${BASE}${path}`, { headers: { Authorization: `Bearer ${token}` } });
    return response.status;
  } catch {
    return 0;
  }
}

const matrix = {};
for (const [name, email] of Object.entries(USERS)) {
  const token = await login(email);
  for (const path of PROBES) {
    matrix[path] ??= {};
    matrix[path][name] = await probe(path, token);
  }
}

const args = process.argv.slice(2);
const save = args.indexOf('--save');
const diff = args.indexOf('--diff');

if (save >= 0) {
  writeFileSync(args[save + 1], JSON.stringify(matrix, null, 2));
  console.log(`saved ${PROBES.length} probes to ${args[save + 1]}`);
} else if (diff >= 0) {
  const before = JSON.parse(readFileSync(args[diff + 1], 'utf8'));
  let changed = 0;
  for (const path of PROBES) {
    for (const name of Object.keys(USERS)) {
      const a = before[path]?.[name];
      const b = matrix[path][name];
      if (a !== b) {
        changed += 1;
        console.log(`${path}  ${name}: ${a ?? '-'} -> ${b}`);
      }
    }
  }
  console.log(changed === 0 ? 'no changes' : `${changed} change(s)`);
} else {
  const pad = (value, size) => String(value).padEnd(size);
  console.log(pad('endpoint', 52) + Object.keys(USERS).map((name) => pad(name, 6)).join(''));
  for (const path of PROBES) {
    console.log(pad(path, 52) + Object.keys(USERS).map((name) => pad(matrix[path][name], 6)).join(''));
  }
}
