# 37 — Salary UI Guide: Joining → Releasing Salary

**Purpose:** Step-by-step UI walkthrough to verify the end-to-end salary flow — employee joining, salary structure, attendance/leave, monthly calculation, approval, and salary disbursement (bank file or direct transfer).

**Related:** [06-srs-functional.md](06-srs-functional.md) · [34-feature-catalog.md](34-feature-catalog.md) · `apps/api/src/salary/salary-calc.spec.ts` (golden test case)

---

## 1. Before you start

### 1.1 Environment warning

Local Vite (`http://localhost:5173`) proxies `/api` to the **local** Nest API (`http://127.0.0.1:3000` —
see `apps/web/vite.config.ts`). Deployed web apps talk to their paired API host; see
[38-vercel-dual-deploy.md](38-vercel-dual-deploy.md). Do not point a local session at production
unless you intentionally set `VITE_API_BASE_URL`.

### 1.2 Logins and roles

Seed logins (password `ChangeMe123!` unless `SEED_ADMIN_PASSWORD` overrides it):

| Persona | Login | Used for |
|---|---|---|
| Admin (all roles) | `admin@peopleos.local` | Everything below |
| HR | `hr@peopleos.local` (role `HRA`) | Creating employees, salary calc, Generate month |
| HR Head | assign role `HRH` via Users & Roles | **Approve for bank transfer** (HRA is blocked at `salary.service.ts:163-168`) |
| Finance / Payroll | assign role `FIN`, `ACC`, or `PAY` | Payout pages, authorising direct transfers |
| Employee | the account created in Step 2 | Punch, leave, payslip download |

### 1.3 Test data used in this guide

| Field | Value |
|---|---|
| Name | Test Salary |
| Basic | ₹60,000 |
| HRA | ₹30,000 |
| Special allowance | ₹30,000 |
| Monthly gross (auto) | ₹1,20,000 |
| Bank | HDFC, IFSC `HDFC0000001`, any 9–18 digit account |
| Payroll month | `2026-11` (financial-year month 8) |
| Tax regime | New |
| Professional tax | ₹200/month |

---

## 2. Step 1 — Joining: create the employee

**Screen:** `/hr/employees` → **Add Employee**

The wizard has 6 steps: **Person → Placement → Bank → Salary → Access → Review**
(`apps/web/src/workspace/HrEmployeesPage.tsx`).

1. **Person** — first name, last name, work email, password (≥ 8 characters).
2. **Placement** — designation, department, location, team, manager (optional in the UI).
3. **Bank** *(required)* — bank name, IFSC code, account number.
   - Validation: IFSC must match `^[A-Z]{4}0[A-Z0-9]{6}$`; account must be 9–18 digits.
   - *Check:* an invalid IFSC is rejected inline.
4. **Salary** *(Basic required, other amounts can be 0)* — Basic, HRA, Special allowance, Statutory bonus, Daily allowance, Gratuity, Leave encashment.
   - Monthly gross is auto-summed: Basic + HRA + Special + Statutory bonus + Daily allowance. Gratuity and leave encashment are **not** added to gross.
5. **Access** — role `EMP` (default), Account = Active.
6. **Review → Create.**

**Expected:** toast *"Account created for … Employee code XXXX"*.
**Verify:** search the directory by name/email/code; the record shows bank details and salary components.

> ⚠️ **Known gap:** there is **no Joining Date field** in this wizard. The system cannot prorate a mid-month joiner's first salary — flag this in UAT if the test case includes one.

---

## 3. Step 2 — Verify the salary structure

**Screen:** `/hr/salary`

1. Select the test employee in the roster.
2. The form shows what Step 1 saved, plus fields the wizard did *not* set — set these now:
   - **Tax regime:** New
   - **Professional tax / month:** `200`
   - **Brought-forward YTD** (taxable pay / TDS / PT): `0` for a fresh joiner in April; only fill for a mid-year joiner
3. **Special allowance** is read-only and computed
   (Gross − Basic − HRA − DA − Other allowances − Statutory bonus − Daily allowance).
   *Check:* it shows ₹30,000 for the test employee.
4. Click **Save structure**.

**Expected:** toast *"Salary structure saved"*; roster Gross = ₹1,20,000.

> ⚠️ Component sum exceeding gross is rejected (*"Special allowance would be negative"*).
> Bulk alternative: the CSV dropdown + **Download template** → upload structure CSV.
> Note: the CSV template omits statutory bonus, daily allowance, gratuity, and leave-encashment columns.

---

## 4. Step 3 — Attendance & leave during the month

**Screen (employee login):** `/ess/attendance` and `/ess/leave`

1. **Punch in / Punch out** each working day (Home widget on `/ess` works too).
   Punching is only enabled if the attendance policy allows web punch.
2. **Leave:** `/ess/leave` → Apply → manager approves in `/manager/inbox`.
   Approved paid leave counts as payable; LOP leave does not.

> ⚠️ **Watch for this while testing:** a day with **no attendance row counts as present**,
> and **pending leave counts as paid** (`apps/api/src/salary/pay-attendance.ts`).
> Verify attendance exceptions under `/hr/attendance` are clean before calculating, or you will overpay.

---

## 5. Step 4 — Monthly calculation

**Screen:** `/hr/salary`

1. Set **Month** to `2026-11`.
2. Select the test employee. The attendance panel shows:
   Total working days · Present · Paid leave · Unpaid leave · **Total payable days**.
   *Check:* payable = present + paid leave.
3. Fill **This month**: Bonus / Overtime / Incentive / Arrears / Loan recovery / Advance recovery / Other deduction
   (leave all 0 for the base test).
4. Click **Calculate this employee**.

**Expected:** toast *"Salary calculated"*. Verify the Salary Sheet below the form and the roster row:

| Component | Expected (Nov 2026, full month, no extras) |
|---|---|
| PF wages (capped) | ₹25,000 |
| Employee PF (12%) | ₹3,000 |
| Employer EPS / EPF / EDLI / Admin | ₹2,083 / ₹917 / ₹125 / ₹125 |
| ESI | ₹0 (gross > ₹21,000) |
| Professional tax | ₹200 |
| TDS | ₹0 (projected annual tax is ₹0 under the new regime) |
| **Net pay** | **₹1,16,800** |
| Checks row | *"…checks V-02 through V-09 and the YTD roll-forward passed."* |

### 5.1 Golden test case (regression check)

From `apps/api/src/salary/salary-calc.spec.ts` — set Brought-forward taxable **₹8,40,000**, TDS **₹51,415**, PT **₹1,400**,
and Bonus **₹2,00,000** in Nov 2026:

| Component | Expected |
|---|---|
| Gross | ₹3,20,000 |
| PF wages / Employee PF | ₹25,000 / ₹3,000 |
| TDS total | ₹38,545 (₹7,345 regular + ₹31,200 extra) |
| Gratuity accrual | ₹2,885 |
| Employer cost | ₹3,26,135 |
| **Net pay** | **₹2,78,255** |

If your run doesn't match this, the calculation engine has regressed.

> ⚠️ **Known gaps on this screen:**
> - There is **no LOP input** — loss of pay comes only from attendance. `lopDays` exists in the form state but no field is rendered.
> - **Leave encashment** entered here is **not added to gross** (accrual only) — verify before relying on it.

---

## 6. Step 5 — Generate & approve

**Screen:** `/hr/salary` (HR), then HR Head login

1. **Generate month** (HR).
   **Expected:** toast *"Sent 1 salary line to Finance"*. Roster status changes to **with finance**.
   *Check:* the line is now `submittedToFinance` — the employee still cannot see a payslip.
2. Log in as **HR Head** → **Approve for bank transfer**.
   **Expected:** approval recorded with timestamp; Finance page shows *Approved*.
   *Check:* the HRA login gets `403 "HR Head has to approve this payroll."`
3. *(Optional)* **Lock month** to freeze editing.

> ⚠️ Re-running **Generate month** after approval silently **resets approval to false**
> (`salary.service.ts` `generate()` upserts `PayrollMonth` with `approved: false`) — Finance must re-approve.
> Also note: unlocking a **paid** month resets line status to `draft`.

---

## 7. Step 6A — Release via bank file (Finance login)

**Screen:** `/finance/payout`, method = **Bank file**

1. Tabs: **Ready / Missing bank / Paid / Failed**.
   *Check:* the test employee appears under **Ready** with net pay ₹1,16,800 (or ₹2,78,255 for the golden case).
2. Tick the employee → choose template (HDFC / ICICI / SBI / Axis) → **Download bank file**.
   The CSV downloads; **salary is not transferred yet** (the toast says so).
3. Upload the CSV to the bank's portal — this is an external manual step.
4. Back in PeopleOS:
   - **Upload statement** (bank CSV with `code,status,utr` columns), **or**
   - enter the **UTR** per row → **Mark paid**.
   - **Expected:** status → **Paid**, UTR recorded.
   - **Mark failed** then **Retry** cover the failure path.

> ⚠️ Full bank account numbers are displayed in this table. The statement parser assumes a
> header row and `code,status,utr` order and silently ignores unmatched employee codes.

---

## 8. Step 6B — Release via direct transfer (RazorpayX)

**Screen:** `/finance/payout`, method = **Direct transfer**

1. **Connect RazorpayX** — requires server env vars:
   `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAYX_ACCOUNT_NUMBER`
   (plus `RAZORPAY_WEBHOOK_SECRET` for webhook updates).
   *"Test mode does not move real money"* until a live (`rzp_live_`) key is used.
2. Tick employees → **Create batch for selected** (batch reference `PAY001`).
3. **Get confirmation code** → type the 6-digit code → **Confirm batch**.
4. **Authorise on RazorpayX** — requires role `FIN` / `ACC` / `PAY` / `SYS` / `SECURITY_ADMIN`.
   Status changes to *Sent to RazorpayX*.
5. **Refresh RazorpayX status** repeatedly.
   Salary is marked **Paid only when a UTR arrives** — queued/processing stays unpaid.
   Webhook updates also arrive automatically if the webhook is registered in the RazorpayX dashboard.

> ⚠️ **Known gaps before using this in production:**
> - The confirmation code is displayed on screen, not sent out-of-band (email/SMS).
> - The maker can also authorise their own batch (maker ≠ checker is not enforced).
> - No account-balance check before authorising (`queue_if_low_balance: true` queues silently).
> Treat the **bank-file path as the default** until these are fixed.

---

## 9. Step 7 — Employee verification

**Screen (employee login):** `/ess/salary`

1. **Payroll** tab — payslip for the month is now downloadable (**Download payslip**).
   It appears **only after** the salary is marked paid.
2. **YTD Reports** tab — the month row matches the Salary Sheet gross / deductions / net / PF / TDS.
3. **IT Statement** tab — Form 130 preview (paid-to-date; explicitly *not* the March certificate).
4. **Mobile app** — only legacy uploaded PDFs are visible; generated payslips are web-only today.

> Note: the *Payslip PDFs* section on this page lists separately uploaded PDFs
> (Document Center). They are independent of the generated payroll above.

---

## 10. End-to-end acceptance checklist

| # | Check | Pass criteria |
|---|---|---|
| 1 | Employee creation | Toast + employee code; bank/salary visible in directory |
| 2 | Structure validation | Invalid IFSC rejected; components exceeding gross rejected |
| 3 | Attendance → payable days | Payable = present + paid leave; unmarked day is flagged in the note |
| 4 | Calculation | Golden case Net = ₹2,78,255; Salary Sheet checks all pass |
| 5 | Generate + approve | Status → *with finance* → approved; HRA login gets 403 on approve |
| 6 | Bank file | CSV amount = net pay; *Mark paid* requires a UTR |
| 7 | Direct transfer | Paid only with UTR; double-pay blocked; failed → retry works |
| 8 | Employee view | Payslip downloadable only after paid; YTD matches the HR sheet |
| 9 | Negative tests | Locked month cannot be edited; paid line cannot regenerate; missing bank details block payout |

---

## 11. Known limitations to watch during UAT

| # | Limitation | Where |
|---|---|---|
| 1 | No joining date in the employee wizard → no mid-month joiner proration | `/hr/employees` |
| 2 | No LOP input on the salary screen; LOP is attendance-driven only | `/hr/salary` |
| 3 | Unmarked attendance days count as present; pending leave counts as paid | `pay-attendance.ts` |
| 4 | Leave encashment is accrual-only, never added to gross | `salary-calc.ts` |
| 5 | Re-generating a month resets HR-Head approval | `salary.service.ts` |
| 6 | Confirmation OTP shown on screen; maker can self-authorise | `DirectTransferPanel.tsx`, `bank-transfer.service.ts` |
| 7 | No RazorpayX balance check; no scheduled status polling (manual refresh or webhook) | `bank-transfer.service.ts` |
| 8 | Full bank account numbers visible on the Finance payout table | `FinancePayoutPage.tsx` |
| 9 | No PF/ESI/PT/TDS challans, Form 16, or 26Q — only a Form 130 preview | `salary-statement.ts` |
| 10 | Salary tables are created by raw `ensureTables()` SQL — no Prisma migration yet | `salary.service.ts`, `bank-transfer.service.ts` |
| 11 | No audit events or employee notifications from salary actions | `salary.service.ts` |
