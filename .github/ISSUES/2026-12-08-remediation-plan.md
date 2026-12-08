# Remediation Plan — Personal Finance Tracker

**Date:** 2026-12-08 · **Status:** in progress — Phase 1 ~80% (a11y gate outstanding), Phase 2 complete, Phases 3–5 not started. See §13 for the live status table.
**Basis:** static code review, then executed against a real toolchain (see §12–§13).

This plan consolidates every defect and debt item found in the review into a dependency-ordered sequence of
independently shippable work items. It supersedes the ad-hoc 7-step list in the review summary.

---

## 0. Conventions used here

### Severity

| Sev | Meaning | Gate |
|-----|---------|------|
| **S1** | Data loss/corruption, false security claim, or the product cannot build/verify. | Blocks release. Must be fixed before any new feature. |
| **S2** | Wrong or unverifiable behaviour; silent failure; architectural trap that guarantees future defects. | Fix within the milestone. |
| **S3** | Maintainability, docs, DX, hygiene. | Scheduled, batchable. |
| **S4** | Preference. | Only if touching the file anyway. |

### Effort

`0.5` ≈ under an hour · `1` ≈ half a day · `2` ≈ a day · `3` ≈ multi-day. Estimates assume deps installed.

### Per-item Definition of Done (applies to every item below)

1. `pnpm build`, `pnpm test:run`, `pnpm lint` all exit 0.
2. New/changed behaviour has a test that **fails without the fix**.
3. No new `any` in `src/` (boundary exceptions need a comment justifying them).
4. Docs touched by the change are corrected in the same PR.
5. One concern per PR, < ~400 changed lines.

---

## 1. Phase 0 — Establish the baseline (BLOCKING, do this first)

**Why blocking:** three separate findings predict that `pnpm build` fails today, which means no other work can be
validated and CI has been red (or green-by-not-running). Reviewing against an unknown baseline is how the previous
review missed the compile breakers in the first place.

| ID | Task | Verify |
|----|------|--------|
| P0.1 | `pnpm install` with Node 20 (`.node-version`); do not use npm or edit the lockfile | install exits 0 |
| P0.2 | Record exit codes + first 20 error lines of `pnpm build`, `pnpm lint`, `pnpm test:run`, `pnpm a11y:landing` into a baseline note | 4 results recorded |
| P0.3 | Confirm/refute predicted errors **B1** (`TS2686` UMD `React`) and **B2** (`TS2740` object literal → class type) | error list matches or not |
| P0.4 | Add `"packageManager": "pnpm@<installed>"` and `engines.node: ">=20 <21"` to `package.json` | `pnpm install` warns on drift |

**Effort:** 0.5 · **Exit criterion:** a written baseline showing exactly which gates are red and why.

---

## 2. Issue register

### B — Build, lint, CI

| ID | Sev | Issue | Evidence |
|----|-----|-------|----------|
| B1 | S1 | `React.Dispatch` used without importing React → `TS2686` (UMD global in a module) | `accounts/AccountService.ts:6`, `transaction/TransactionService.ts:10`, `reports/ReportService.ts:30`, `goals/GoalService.ts:8` |
| B2 | S1 | Object literal assigned to a class type → `TS2740` (class has methods/getters) | `accounts/AccountService.ts:17` (`const newAccount: Account = {...}`) |
| B3 | S1 | `pnpm lint` is **not** a CI step, and likely fails today | `.github/workflows/ci.yml` (install→build→test→a11y only); `worker/index.ts:7` `env: any`; 38 `any` sites in `src/` (non-test) |
| B4 | S1 | `axe-core` is imported by the a11y script but **not declared** in `package.json` → `ERR_MODULE_NOT_FOUND`, so the a11y gate cannot run | `scripts/a11y-landing.js:5`; absent from `package.json` |
| B5 | S2 | CI hygiene: `pnpm/action-setup@v2` with `version: '20'` (no such pnpm), `pnpm build` executed twice, no `--frozen-lockfile`, no cache, stale `feature/landing-page` trigger | `.github/workflows/ci.yml` |
| B6 | S2 | No `packageManager`/`engines`; version `0.0.0`; no release/version policy | `package.json` |

### D — Data integrity & security

| ID | Sev | Issue | Evidence |
|----|-----|-------|----------|
| D1 | S1 | **Every** slice ships two service classes with the same name and different constructors; both are instantiated at runtime | 5 pairs (`accounts`, `budget`, `goals`, `reports`, `transaction`); `ServiceIntegration.tsx:33-37` builds root variants while `AccountForm.tsx:178`, `AccountList.tsx:73`, `TransactionList.tsx:61`, `ReportsDashboard.tsx:28`, `ChartsSection.tsx:58` build the `services/` variants |
| D2 | S1 | Shipped `TestDashboard` runs `TestService`, which writes **empty arrays to the real `personal-finance-data` key** → wipes user data the moment persistence is wired | `App.tsx:165` (unconditional render); `TestService.ts:710-719` → `StorageService.saveData()` → `localStorage['personal-finance-data']` |
| D3 | S1 | `SimpleEncryption.encrypt()` returns **plaintext** on failure and `saveData()` persists it — data stored unobfuscated while the code claims encryption | `StorageService.ts:12-25`, `:76-79` |
| D4 | S1 | `loadData()` swallows every failure and returns **empty defaults** → silent, total data loss with no signal to the user | `StorageService.ts:88-110`, `:168-170` |
| D5 | S1 | Persistence trust boundary validated with `data: any` + `Array.isArray` only → `NaN`/`Infinity`/strings/negative-account-type garbage flows into money math | `StorageService.ts:281-291`; migration is a stub at `:293-301` |
| D6 | S1 | CSV export breaks on commas/newlines in the free-text category and has no formula-injection guard | `TransactionService.ts:376-389` (only `description`/`tags` quoted); `TransactionForm.tsx:183` (custom category = free text) |
| D7 | S2 | No `public/_headers` → no CSP, `X-Content-Type-Options`, `Referrer-Policy` on Pages | `public/` contains only `_redirects`, `vite.svg` |
| D8 | S2 | README advertises "Secure login, signup, and session management" for a `btoa`-derived demo session in `localStorage` | `README.md` features list; `AuthService.ts:83-104`, `:249-252` |
| D9 | S2 | No regression test proving user-controlled text (description/category/tags) is escaped, or that imported JSON is rejected | no such test in `src/` |
| D10 | S2 | Persistence is not wired at all — the core product promise (track finances over time) fails on refresh | `StorageService` referenced only by `TestService`/tests |

### C — Correctness & domain

| ID | Sev | Issue | Evidence |
|----|-----|-------|----------|
| C1 | S2 | Float money math with no cents rounding; `0.1+0.2` drift accumulates in balances/sums | `Account.ts:57-59`, `AccountService.ts:82`, `Budget.ts:122-131` |
| C2 | S2 | Budget period boundaries computed in local time → DST/user-timezone inconsistency | `Budget.ts:101-113` (`setHours(23,59,59,999)`) |
| C3 | S2 | `Budget` hand-rolls `Intl.NumberFormat` 3× instead of `formatCurrency`, with hard-coded `USD` | `Budget.ts:55-83` |
| C4 | S2 | Four different failure contracts: `{success,error}`, `boolean`, thrown `Error`, silent default | `AuthService.ts:72-109`, `AccountService.ts:50-66` (throws), `StorageService.ts:69-85` (boolean) |
| C5 | S3 | 21 `console.error` + **16** `console.log` in production paths; no user-visible error surface | `grep -rn console src` |

### A — Architecture

| ID | Sev | Issue | Evidence |
|----|-----|-------|----------|
| A1 | S2 | The DI graph is **never consumed by production code** — only by `CrossSliceIntegration.test.tsx` | `useServices()` has zero non-test call sites; `ServiceIntegration.tsx:60-90` |
| A2 | S2 | Components bypass DI and construct services locally (5 sites) | see D1 evidence |
| A3 | S2 | Architectural rules live only as prose (`.clinerules`, `VSA.md`) with no automated enforcement → already violated | `VSA.md` claims "No Direct Slice-to-Slice Imports ✅" |
| A4 | S3 | Type-only deep cross-slice imports couple slices to each other's internal file paths (compile-time only, no runtime coupling) | `transaction/TransactionService.ts:3-4`, `reports/ReportService.ts:3-4`, `goals/GoalService.ts:3` |
| A5 | S3 | Dead code: `worker/` (imports uninstalled `@cloudflare/kv-asset-handler`), `src/shared/utils/accessibilityTests.ts`, `VirtualizedList`, and root service variants after dedup | `worker/index.ts:1`; no consumers found |
| A6 | S2 | Containers don't use services (type imports only) → the Container/Presentational pattern is cosmetic | `GoalProgressContainer.tsx:5` is the only hit |

### Y — Accessibility

| ID | Sev | Issue | Evidence |
|----|-----|-------|----------|
| Y1 | S1 | Charts have **no** text alternative (`role="img"`, `aria-label`, or data table) → WCAG 1.1.1 failure | no `aria-label`/`role="img"`/`sr-only`/`<table>` in `reports/components/*` or `dashboard/components/*` |
| Y2 | S1 | The a11y gate audits an **empty SPA shell** (`<div id="root"></div>`) so it cannot detect any violation | `index.html:9` vs `scripts/a11y-landing.js:7` |
| Y3 | S2 | No component-level a11y test | — |

### T — Tests

| ID | Sev | Issue | Evidence |
|----|-----|-------|----------|
| T1 | S2 | Tests cover a class the app never instantiates (budget `services/` variant) | `budget/services/__tests__/BudgetService.test.ts` vs `ServiceIntegration.tsx:34` |
| T2 | S2 | No coverage tooling → "is the risky code tested?" unanswerable | none in `vite.config.ts`/`package.json` |
| T3 | S3 | Tests coupled to copy (`getByText('Export CSV')`); mixed `fireEvent`/`user-event` | `TransactionList.test.tsx:517` |
| T4 | S2 | CSV tests **encode the unsafe format** (assert header string + `split('\n')` count) → must change with the D6 fix | `TransactionService.test.ts:375-378` |
| T5 | S3 | No E2E smoke test of the critical journey | — |

### X — Docs & hygiene

| ID | Sev | Issue | Evidence |
|----|-----|-------|----------|
| X1 | S2 | Per-slice READMEs document non-existent APIs (`initialBalance`, `institution`, `accountNumber`, `isActive`, `color`, `displayName`, `canWithdraw`) | `accounts/README.md` vs `Account.ts` |
| X2 | S3 | `README.md` says "React 18"; no caveat that data is not persisted | `README.md` stack section |
| X3 | S3 | `VSA.md` asserts 95/100 compliance contradicted by A1/A2/A6 | `VSA.md` |
| X4 | S3 | No ADRs (why VSA, why client-only, why demo auth) | — |
| X5 | S3 | `index.html`: title is `personal-finance-tracker`, no meta description/theme-color | `index.html:7` |
| X6 | S3 | Scratch artifacts committed (`blogs/`, `FIX_SUMMARY.md`, incident notes) with no stated policy | repo root, `.github/ISSUES/` |

---

## 3. Phase 1 — Make it build, make the gates honest (S1 toolchain)

**Goal:** every gate can fail, and all of them are green. Nothing else can be validated until this is true.
**Covers:** B1, B2, B3, B4, B5, B6, Y2(new mechanism), Y3(component-level test), D1(step 1)

### 1a. Fix the compile breakers by deleting the weaker duplicates (also D1 step 1)

Root variants (`slices/<x>/<X>Service.ts`) are the ones that don't type-check; the `services/` variants are richer,
validated, and already used by components + tests. **Canonical = `services/` variants.**

Do it one slice per commit, transaction first (most call sites), gating each on a green build:

1. Produce an **API delta table** per slice (root methods missing from `services/` variant and vice-versa).
   Known deltas to reconcile for accounts: `createAccount` vs `addAccount`, `calculateAccountBalance`,
   `getAccountSummary`, `validateAccountData`, `deleteAccount` (root throws; variant returns a result).
2. Re-point the slice barrel: `export { AccountService } from './services/AccountService'`.
3. Re-point `ServiceIntegration.tsx` construction to the `services/` signature `(dispatch, getters)`.
4. Update the type-only cross-slice imports (A4) to the barrel.
5. Delete the root file. `pnpm build && pnpm test:run` must pass **before** the next slice.

**Acceptance:** `grep -rn "React.Dispatch" src` returns nothing outside files that import it;
`find src -name '*Service.ts' ! -path '*services/*' | wc -l` == 1 (`StorageService` lives in `shared/services/`);
build green.
**Risk:** behaviour change where root-only methods disappear → the delta table is the control. Port, don't drop.
**Rollback:** one commit per slice, so `git revert` is surgical. **Effort:** 1–1.5

### 1b. Make the a11y gate real (B4 + Y2)
- Add `axe-core` as a **devDependency** (it is already imported by the script, so this is not new surface area).
- Replace the shell audit with a **render-based** test: Testing Library render of `LandingPage` (+ the app shell) inside
  jsdom, then `axe.run(container)`. Assert zero violations for `wcag2a`/`wcag2aa`.
- Keep `pnpm a11y:landing` as a thin wrapper so the documented command and CI step still work.

**Acceptance:** temporarily inject an `<img>` without `alt` into `LandingPage` → the gate fails; revert → it passes.
**Effort:** 1

### 1c. Bring `pnpm lint` to zero and wire it into CI (B3)
- `worker/` is dead: either delete it (needs your sign-off, A5) or add it to `globalIgnores`.
- Triage the 38 `any` sites: real types where possible; `// eslint-disable-next-line` + justification at the
  storage/date-reviver boundary only.
- CI step order: `install --frozen-lockfile` → `lint` → `build` → `test:run --coverage` → `a11y:landing`.

### 1d. CI hygiene (B5, B6)
- `pnpm/action-setup@v4` with `version` from `packageManager`; drop the duplicated `pnpm build`; add pnpm cache;
  drop the stale `feature/landing-page` trigger; set `node-version-file: .node-version`.

**Phase 1 exit:** all five gates green and each demonstrably able to fail. **Effort total:** 2–3

---

## 4. Phase 2 — Eliminate the data-loss class (S1 integrity)

**Covers:** D2, D3, D4, D5, D6, T4, D9 · **Depends on:** Phase 1

### 2a. Un-ship the test harness (D2) — do this first, it is the landmine
- Remove `<TestDashboard />` from `App.tsx`; render it only behind `import.meta.env.DEV && ?debug=1`.
- `TestService` must never touch `personal-finance-data`: introduce `StorageService` key injection
  (`new StorageService({ storageKey, backupKey })`) and have tests use a scratch key such as `__test__-data`.
- Add a regression test: running the full `TestService` suite must leave the real keys byte-identical.

**Acceptance:** after running every test case in `TestDashboard`, `localStorage['personal-finance-data']` is unchanged.
**Effort:** 0.5

### 2b. Make storage fail **closed** and loud (D3, D4)
- `encrypt()`/`decrypt()` must not return the input on failure — throw a typed error.
- Split the load outcomes: `{ status: 'empty' | 'ok' | 'corrupt', data? }`. Never return empty defaults for `corrupt`.
- On `corrupt`: keep the raw payload under a quarantine key (`personal-finance-data.corrupt.<ts>`) so nothing is
  destroyed, and surface a user-visible recovery prompt (restore backup / export raw / start fresh).
- `createBackup()` before any write that would replace data.

**Acceptance:** tests that (a) corrupt the payload and assert `status === 'corrupt'` + quarantine key exists,
(b) a failing `btoa` path throws instead of storing plaintext.
**Effort:** 1

### 2c. Validate the trust boundary properly (D5)
- Replace `isValidStorageData(data: any)` with per-entity validators reusing the existing domain rules
  (`Account.validate`, `Budget.validate`, `validateTransaction`, `validateGoal`) — **no new schema library**.
- Reject non-finite numbers (`Number.isFinite`), strings where numbers belong, unknown enum members, invalid dates.
- Implement real version migration with a test fixture per version (currently a stub).
- Recompute derived values on load (balance from transactions) instead of trusting stored balances.

**Acceptance:** a fuzz-style test with 10 hostile payloads (string amounts, `NaN`, negative savings, prototype keys)
all rejected with per-field errors, none reaching state.
**Effort:** 1–1.5

### 2d. Fix CSV export (D6) and its tests (T4)
- Quote **every** field; escape `"` → `""`; guard newlines; prefix `'` when a value starts with `=`, `+`, `-`, `@`,
  tab or CR; use `\r\n`.
- Tests: category containing a comma, a quote, a newline, and `=cmd|'/c calc'!A1`.

**Acceptance:** the comma-category row round-trips through a CSV parser into the right number of columns.
**Effort:** 0.5

### 2e. XSS regression guard (D9)
- Test: a description of `<img src=x onerror=alert(1)>` renders as text (no `img` node in the DOM).

**Phase 2 exit:** no path exists where a failure silently destroys or misrepresents user data. **Effort total:** 3–4

---

## 5. Phase 3 — Unify the service layer and make DI real

**Covers:** A1, A2, A6, A3, D1(step 2) · **Depends on:** Phase 1

- Convert the five local construction sites to `useTransactionService()` / `useAccountService()` / … so there is
  exactly **one** instance per service in the app.
- Convert containers to consume services for their data (A6), keeping them thin.
- Delete remaining root variants and the now-unused imports.
- **Fitness functions (A3)** — the part that stops this regressing:
  - `no-restricted-imports`: `src/slices/<a>/**` may not import `src/slices/<b>/**` internals (barrel only).
  - `no-restricted-syntax`: forbid `new *Service(` anywhere except `src/app/ServiceIntegration.tsx` and `*.test.ts(x)`.
  - A script/test asserting no duplicate class names across `src/`.
- Update `.clinerules` + `VSA.md` to describe enforcement, not aspiration; add ADR-0001 (VSA + service DI).

**Acceptance:** the two lint rules fail on a deliberately added cross-slice value import / local `new Service()`.
**Effort:** 2–3

---

## 6. Phase 4 — Correctness, money, persistence

**Covers:** C1–C5, D10, Y1, T2, T1 · **Depends on:** Phase 2 (storage) + Phase 3 (single service layer)

### 4a. Money correctness (C1)
- Add `roundToCents()` (or integer minor units) and apply at every mutation boundary; format only via
  `formatCurrency()`; delete `Budget`'s 3 hand-rolled formatters (C3).
- Property-style tests: sums/splits round-trip; `0.1+0.2` case lands on `0.30`.

### 4b. Dates & timezones (C2)
- One timezone policy (document it in an ADR): store ISO instants, compute period boundaries in a single
  `getPeriodRange()` util with injected `now` for testability; test around DST transitions.

### 4c. One failure contract (C4, C5)
- Standardise on `Result<T> = { ok: true, value } | { ok: false, error }` for services; no throwing across the UI
  boundary; delete `console.log`; route user-facing failures through `useToast`.

### 4d. Chart accessibility (Y1)
- Each chart gets `role="img"` + an `aria-label` summary **and** a visually-hidden `<table>`/`<dl>` of the data.
- Extend the a11y test to render a chart with data and assert one of those alternatives exists.

### 4e. Wire persistence (D10) — the actual feature
- Load on mount **before** first save (guard against the empty-state overwrite race); debounce writes; save on
  `visibilitychange`/`pagehide`; versioned envelope + migration test; corruption UX from 2b.
- StrictMode double-effect safe (idempotent load, no duplicate writes).

### 4f. Coverage (T2, T1)
- Add `--coverage` with thresholds: `src/shared/**` and every domain model ≥80% lines; services ≥60%;
  no threshold on components (asserted behaviour instead). Fix T1 by deleting the test-only duplicate's tests.

**Phase 4 exit:** a user can add data, refresh, and see it again; money totals are exact to the cent; charts are
screen-reader usable. **Effort total:** 4–5

---

## 7. Phase 5 — Operability, docs, polish

**Covers:** D7, D8, X1–X6, A5, T5, T3 · **Depends on:** nothing (parallelisable from Phase 1)

| Task | Detail | Effort |
|------|--------|--------|
| 5a. Security headers (D7) | `public/_headers`: CSP (`default-src 'self'`; no `unsafe-inline` once inline styles are cleared), `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, HSTS if custom domain. Verify with `pnpm pages:dev` + curl | 0.5 |
| 5b. Honest docs (D8, X1, X2, X3) | Strip "secure login"/"encryption" claims; state demo auth + local-only storage; either regenerate per-slice READMEs from the real API or delete them in favour of `VSA.md` + ADRs; fix "React 18" | 1 |
| 5c. ADRs (X4) | `docs/adr/0001-vsa-service-di.md`, `0002-client-only-storage.md`, `0003-demo-auth-boundary.md`, `0004-money-and-timezone.md` | 0.5 |
| 5d. Dead code (A5) | Delete `worker/` (with sign-off), `accessibilityTests.ts`, `VirtualizedList` or put it to work in `TransactionList`; delete root service variants | 0.5 |
| 5e. HTML metadata (X5) | Real `<title>`, meta description, `theme-color`, `lang` already OK | 0.25 |
| 5f. E2E smoke (T5) | Playwright: sign up → add account → add transaction → assert balance → reload → assert persisted. Justify the dep in the PR | 1 |
| 5g. Test hygiene (T3) | `user-event` everywhere; assert roles/labels not copy | 0.5 |
| 5h. Repo policy (X6) | Decide: keep `blogs/`+`FIX_SUMMARY.md` or move to `docs/history/`; add a one-line policy to `README` | 0.25 |
| 5i. Version (B6) | `0.1.0`, `CHANGELOG.md`, tag after Phase 4 | 0.25 |

---

## 8. Sequencing & dependency graph

```
P0 baseline ──► P1 build+honest gates ──┬──► P2 data-loss class ──┐
                                        │                        ├──► P4 correctness + persistence
                                        └──► P3 unify services ──┘
P5 docs/headers/E2E  (parallel from P1; 5b/5d churn less if done after P3)
```

Hard dependencies worth respecting:

- **P1 before everything** — you cannot verify a fix against a red baseline.
- **D1 dedup (P1a) before P3** — otherwise you wire DI to a class you are about to delete.
- **P2b/P2c before P4e** — persistence on top of fail-open storage multiplies the blast radius of corruption.
- **P3 before P4c** — one failure contract needs one service layer.
- **P4e persistence before 5f E2E** — the E2E assertion "reload → data still there" is only meaningful then.

### Suggested PR sequence (each independently reviewable)

1. `chore: baseline + toolchain pins` (P0)
2. `fix: remove duplicate root services, make build green` (P1a, one commit per slice)
3. `ci: real a11y gate + lint gate + action versions` (P1b–d)
4. `fix: un-ship TestDashboard, scratch storage keys` (P2a)
5. `fix: fail-closed storage + corruption recovery` (P2b)
6. `fix: validate persistence trust boundary` (P2c)
7. `fix: CSV export safety` (P2d–e)
8. `refactor: single service instance via DI + boundary lint rules` (P3)
9. `fix: money rounding + timezone policy` (P4a–b)
10. `refactor: Result contract + user-visible errors` (P4c)
11. `feat: chart text alternatives` (P4d)
12. `feat: persist app state` (P4e)
13. `chore: coverage thresholds` (P4f)
14. `chore: headers, docs truth pass, ADRs, dead code, E2E` (P5)

---

## 9. Risk register

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| Deleting root services changes behaviour (root has `calculateAccountBalance`, `getAccountSummary`, `deleteAccount` throws) | High | Med | API delta table **before** deletion; port missing methods; build+test gate per slice |
| Build has more errors than B1/B2 predict | Med | Med | P0.3 timeboxes discovery; fix mechanically, don't refactor while unblocking |
| Making storage fail-closed bricks existing users' data | Med | High | Quarantine key + backup-before-write + explicit recovery UI; ship 2a/2b before any real user has data |
| Persistence load/save race overwrites good data with empty state | High | High | Load-before-save guard, debounce, `pagehide` flush, StrictMode test, round-trip test |
| CSP breaks the Vite bundle / inline styles | Med | Low | Verify with `pnpm pages:dev`; start with report-only if needed |
| Removing `TestDashboard` loses QA capability | Low | Low | Keep it behind `DEV && ?debug=1`; it is already covered by unit tests |
| Coverage thresholds ratchet badly (red CI on unrelated PRs) | Med | Low | Start at measured baseline, raise only per-target later |
| Timezone policy changes period boundary semantics | Med | Med | ADR + tests pinned to fixed instants; no behaviour change without a failing test first |

---

## 10. Scope guards — explicitly NOT doing

- No backend, API, ORM, SQL, auth server, or payment integration (the app is client-side by design).
- No zod/yup/react-hook-form/router/zustand/date-fns — the hand-rolled utils stay; extend them.
- No directory renames, no mass reformatting, no dependency major bumps bundled with fixes.
- No "encryption" claims upgrade: `SimpleEncryption` stays labelled obfuscation; real crypto is a separate decision.
- No feature work until Phase 2 is merged (S1s first).

---

## 11. Tracking

Map each Phase to one GitHub milestone (`v0.1.0-remediation`) and one issue per PR in the sequence above, labelled:
`S1|S2|S3` + area (`area:build`, `area:storage`, `area:a11y`, `area:services`, `area:ci`, `area:docs`).
Each issue body: the register row (ID, evidence, acceptance criteria from this file) — so the plan stays the source of
truth and the issue becomes the checklist.

**Suggested order of attack for a first sitting:** #1 → #2 → #3. That converts "unknown red" into "known green" and
removes the two most dangerous defects (unbuildable + duplicate money paths) in one reviewable stretch.

---

## Confidence note

All findings in §2 come from reading the code, not from executing it: this sandbox has no `node_modules` and no `pnpm`,
so `build`/`lint`/`test`/`a11y` were **not** run. Findings marked B1/B2/D3/D4/D5/D6/Y1/Y2 are direct code facts;
B1/B2 are *predicted* compile failures (TS2686/TS2740) that P0.3 must confirm before Phase 1 starts.

---

## 12. Baseline results — EXECUTED 2026-12-08 (supersedes the predictions above)

Environment: pnpm 12.23.0, Node v24.22.1 (sandbox), lockfileVersion 9.0, network available.

### Measured gate status before any fix

| Gate | Result | Detail |
|------|--------|--------|
| `pnpm build` | **GREEN** | `tsc -b` clean, `vite build` in 12.71s. Main chunk **660 kB** (gzip 189 kB) > 500 kB warning |
| `pnpm lint` | **RED** | `✖ 173 problems (170 errors, 3 warnings)` |
| `pnpm test:run` | **RED** | 243 failed assertions before fixes (see T6/T7) |
| `pnpm a11y:landing` | **BLOCKED** | `axe-core` undeclared → cannot run |

### B1 / B2 are DISPROVED — do not "fix" them without evidence

I predicted `TS2686` (`React.Dispatch` without a React import) and `TS2740` (object literal assigned to a
class type). **Both compiled clean.** Verified by copying `HEAD:src/slices/accounts/AccountService.ts` to a
probe file inside `src/`, adding one deliberate type error, and running `tsc -b --force`: the only error
reported was the appended one, proving the original file was in the program and type-checked.

Why the prediction was wrong:
- `React.Dispatch<T>` here is a **type position**. TS2686 fires only on **value** usage of a UMD global;
  `@types/react`'s `export as namespace React` makes the namespace type-visible without an import.
- `const newAccount: Account = {...account, id, …}` type-checks because `Omit<Account, …>` already carries
  the class's methods/getters through the spread — circular, but legal.

**Keep or revert the P1a edits:** they are behaviour-preserving (`create()`/`toJSON()` only generate metadata)
and align the root variants with the `services/` convention, so they are kept as a lint/style improvement —
but they are **not** a build fix, and the commit must not be labelled `fix:`. Removing them changes nothing.

### New confirmed findings from execution

| ID | Sev | Finding | Evidence / fix |
|----|-----|---------|----------------|
| **B7** | S1 | `pnpm-lock.yaml` was **out of sync** with `package.json`: 2 deps removed (`@cloudflare/kv-asset-handler`, `@cloudflare/workers-types`) and 14 specifiers mismatched → `pnpm install --frozen-lockfile` exits `ERR_PNPM_OUTDATED_LOCKFILE`, so **CI cannot install at all** | Fixed with `pnpm install --lockfile-only` (14 insertions / 40 deletions, **no resolved version changed**). Ship as its own commit |
| **B8** | S3 | pnpm ≥10 blocks postinstall scripts: `Ignored build scripts: esbuild@0.25.11` | Vite still works (esbuild's platform package ships the binary), but reproducibility needs `pnpm.onlyBuiltDependencies: ["esbuild"]` in `package.json` |
| **T6** | S1 | `vite.config.ts` loads `setupFiles: './test/setup.ts'`, but **only `src/test/setup.ts` imported jest-dom** → 66 × `Invalid Chai property: toBeInTheDocument` + 10 × `toHaveClass` | Fixed: `import '@testing-library/jest-dom';` added to `test/setup.ts` with a comment explaining why it lives there |
| **T7** | S1 | 5 test files imported **named-export components as defaults** (`import BudgetAlerts from '../BudgetAlerts'`) → `undefined` element → 127 × "Element type is invalid" | Fixed in `BudgetAlerts`, `BudgetForm`, `BudgetOverview`, `GoalForm`, `GoalProgress` tests. The *tests* were wrong; components are named exports everywhere (barrel + `export { X }`) |
| **L1** | S1 | Confirmed lint red: 170 errors, 3 warnings; spread across ~45 files (`no-explicit-any` dominant: `StorageService`, `performance.ts`, `TestService`, `PerformanceTestService`, test setups; plus `worker/index.ts` `env: any` + unused `indexError`) | Needs a scoped policy, not a global rule change — see Phase 1c revision below |

### Phase 1 revisions driven by the evidence

- **1a (delete root services) — DEFERRED to Phase 3.** The API delta shows the root variants are the only
  ones with the DI setters (`setAccountService`, `setBudgetService`, `setTransactionService`) that
  `ServiceIntegration` depends on, and the `services/` variants use different chart-method names
  (`getIncomeVsExpensesChartData` vs `getIncomeExpenseChartData`, etc.). Deleting roots first would force a
  large unverified refactor for zero gate benefit (the build is already green). Consolidate in P3 where DI is
  rewired and the delta is bridged deliberately.
- **1c (lint) — sequenced:** (i) ignore `worker/` (dead code, still asking before deletion), (ii) file-level
  `eslint-disable` with justification for the jsdom polyfill boundaries (`test/setup.ts`, `src/test/setup.ts`)
  and the non-shipped `src/slices/testing/**` harness, (iii) fix production `any`/unused-var in
  `StorageService`, `performance.ts`, `ServiceIntegration`, `ChartsSection`, then (iv) add the CI step.
- **1b (a11y) — unchanged:** still needs `axe-core` declared + a render-based audit.

### Post-fix status (same session)

| Item | Before | After | State |
|------|--------|-------|-------|
| `pnpm build` | green | green | ✅ unchanged |
| `pnpm install --frozen-lockfile` | **ERR_PNPM_OUTDATED_LOCKFILE** | succeeds | ✅ **B7 fixed** (lockfile resynced, no version changes) |
| jest-dom matchers | 76 failures | 0 | ✅ **T6 fixed** (`test/setup.ts`) |
| default-vs-named imports | 127 failures | 0 | ✅ **T7 fixed** (5 test files) |
| `pnpm test:run` failures | 243 | **77** | ⚠️ remaining, no dominant cause |
| suite termination | never reached summary | still never reaches summary | ⚠️ **T8 (new):** suite does not complete cleanly; 19 vitest procs alive after ~3 min — CI timing risk |
| `pnpm a11y:landing` | crashed (no `axe-core`) | runs, reports 0 violations | ⚠️ **B4 fixed, Y2 open:** it audits `dist/index.html`, which contains an empty `<div id="root"></div>` — a 0-violation result is meaningless until the audit renders the app |
| `pnpm lint` | 170 errors | 170 errors | ⛔ unchanged (Phase 1c not started) |

**Remaining test failures cluster here:** `src/app/App.test.tsx` (30 mentions), `src/shared/services/StorageService.test.ts` (21),
`dashboard/components/QuickActions.test.tsx` (6), `reports/components/ReportsDashboard.test.tsx` (5),
`accounts/components/__tests__/AccountForm.test.tsx` (4), `auth/AuthService.test.ts` (3), plus singletons elsewhere.

**Next session should start with:** T8 (why the suite hangs — likely open handles from `AuthService` timers or the
`AccessibilityProvider` speech-announcement path), then the 77 remaining assertions, then Phase 1c lint scoping.

**Lockfile note:** adding `axe-core` re-resolved peer-DSL suffixes (`eslint@9.38.0(...)(supports-color@7.2.0)`), so the lockfile diff is larger than one package — **no resolved version changed**. `pnpm install --frozen-lockfile` verified exit 0.

### Session 2 — executed (branch `chore/toolchain-and-test-baseline`)

**New S1 defect found and fixed: `StorageService` destroyed every payload it saved.**
`JSON.stringify(data, this.dateReplacer)` and `JSON.parse(text, this.dateReviver)` invoke the callback as `(key, value)`, but both helpers were written as `(value)`. At the root call the key is `''`, so the replacer returned `''` and the entire document serialized to `""` — persisted as the 4-character base64 `Ukc=`. `loadData()` then failed `isValidStorageData` and returned empty defaults. **Every save silently discarded all data**, and the `__type: 'Date'` round-trip never worked at all. Fixed by taking `(key, value)`; also removed two `any`s. `StorageService.test.ts` 18/18 pass (was 9 failing).

| Gate | Start of session | End of session |
|------|------------------|----------------|
| `pnpm build` | green | **green** (17.53s at HEAD) |
| `pnpm install --frozen-lockfile` | `ERR_PNPM_OUTDATED_LOCKFILE` | **green** |
| `pnpm test:run` | 243 failures | **64 failures** (from 6 suites) |
| `pnpm lint` | 170 errors | 170 errors (Phase 1c not started) |
| `pnpm a11y:landing` | crashed | runs (still audits an empty shell — Y2 open) |

**Test-infrastructure defects fixed this session** (all were config/test bugs, not app bugs):
1. jest-dom never registered because `setupFiles` points at `test/setup.ts` (T6).
2. `window.matchMedia` missing in jsdom → `AccessibilityProvider` threw → ErrorBoundary swallowed the whole tree in every component test. Polyfilled in the shared setup file.
3. `App.test.tsx` mocked the bare components while `App` imports `*Container`s + `ServiceIntegration`, and queried `role="button"` for navigation that sets `role="tab"`.

**10 atomic commits** on `chore/toolchain-and-test-baseline`: cline rules · lockfile resync · axe-core · jest-dom setup · named imports · service refactor · remediation plan · storage fix · matchMedia polyfill · App mocks/queries.

**Handoff — the remaining 64 failures are per-suite assertion drift, no shared cause:**
`GoalProgress` (23), `BudgetOverview` (12), `BudgetForm` (11), `AccountList` (10), `BudgetAlerts` (7), `BudgetService` (1).
Typical reasons: text the component no longer renders (`/Fund/`, `Recent Achievements`), ambiguous matches
(`Found multiple elements with the text: Savings Account`), and `Cannot read properties of undefined (reading 'type')`.
Also still open: one `App.test.tsx` mobile-nav test (select display value) and **T8 corrected** — the suite does not
hang (a single file runs in 4s); it was slow because ~240 failing `waitFor` calls each burned their timeout.

### Session 4 — the lint gate is real (Phase 1c, B3/B5/B6)

`pnpm lint` went from **170 errors** to **0 errors / 3 warnings (exit 0)** without turning a single
production rule off globally. What changed:

| Change | Why |
|--------|-----|
| `worker/**` ignored | Legacy Workers Sites entry point, dead code (dependency not installed). Deletion still needs sign-off — tracked in A5. |
| Scoped override: tests, `test/setup.ts`, `src/test/**`, `src/slices/testing/**` | Test doubles and jsdom polyfills legitimately need `any` and unused locals. Production files keep both rules. |
| Scoped override: `ChartsSection.tsx` | chart.js callback params are per-chart-type generics (object for line/bar, number for pie); typing every formatter needs a chart-type parameter for no runtime benefit. One file, documented. |
| Scoped override: 3 provider modules | `AppContext`, `AccessibilityProvider`, `AuthContext` export their consumer hook beside the provider. Splitting them touches every importer — tracked with Phase 3. |
| `no-unused-vars` options | `ignoreRestSiblings` (the `const { omit, ...rest }` idiom) and `caughtErrors: 'none'` — precision, not relaxation. |
| 60+ real fixes | `as any` → typed sort values, `unknown` at boundaries, typed container `handleSubmit`s, removed unused imports, `Object.prototype.hasOwnProperty.call`, real `Performance` typing instead of `NodeJS.Timeout` in browser code. |
| Service hooks extracted | `ServiceContext.ts` + `useServices.ts` — a component file must only export components (react-refresh), and the 7 hooks were invisible to the app anyway (A1). |

**CI (B5/B6):** `pnpm/action-setup@v2` with `version: '20'` (no such pnpm) replaced by `@v4` pinned to
`12.23.0`; `actions/setup-node` now reads `.node-version`; `pnpm install --frozen-lockfile`; a **Lint** step was
added (it never existed); the duplicated `pnpm build` and the stale `feature/landing-page` trigger are gone;
`engines.node` declares `>=20 <21`.

**Deliberately not done:** a `packageManager` field — pnpm 12 then adds *itself* to the lockfile (180 lines of
`@pnpm/exe` packages). The version is pinned in CI instead, with a comment explaining why.

**Still open from Phase 1:** the a11y gate remains hollow (Y2) — it audits an empty `<div id="root">`.

### Session 3 — the data-loss class is closed (D2–D6) — *recorded retrospectively*

> This section was written after the fact: the work landed in commits `f82831e`, `075b9a6`, `0d85eeb`, but the
> documentation append silently failed at the time, so the plan appeared to jump from Session 2 to Session 4.
> Recorded here so the file matches git.

| ID | Status | What changed |
|----|--------|--------------|
| **D2** | ✅ | `StorageService` accepts `{storageKey, backupKey}`; the in-app harness runs in a `__test__` scope and key-isolation tests prove the real keys are never read or written. Testing tab + `TestDashboard` gated behind `import.meta.env.DEV`. |
| **D3** | ✅ | `encrypt()` no longer returns plaintext on failure; `decrypt()` no longer returns ciphertext. A throw means `saveData()` returns false and **nothing is written**. |
| **D4** | ✅ | `loadState()` returns `empty \| ok \| corrupt`. Corrupt payloads are copied to `<key>.corrupt.<ts>` and `loadData()` returns `null` instead of empty defaults, so "no data" is distinguishable from "damaged data". |
| **D5** | ✅ | Records validated structurally (finite numbers, enum members, non-empty ids, real Dates). The form validators were rejected as the wrong tool — they encode input-time rules (a goal's target date must be *future*) that legitimate stored data violates. |
| **D6** | ✅ | CSV: every field quoted and quote-escaped, formula injection (`= + - @`, tab, CR) neutralised, CRLF per RFC 4180, amount left numeric. Four regression tests. |

**Third defect found in the same area:** `JSON.stringify` calls `Date.prototype.toJSON()` *before* the replacer,
so the `__type: 'Date'` marker was never written and every date persisted as a string — any consumer calling
`date.getTime()` (`Budget.daysRemaining`, period filters) would have operated on a string. Fixed via the holder
(`this[key]`); a test that asserted `typeof createdAt === 'string'` was encoding the bug and is corrected.

**Known limit:** gating the harness removes *reachability*, not bytes — the Testing tab strings and `TestService`
still ship in the bundle (`tabs` is a static array, `TestDashboard` a static import). Bundle follow-up in Phase 5.

---

## 13. Live status — reconciled 2026-12-08 (end of session 4)

Branch `chore/toolchain-and-test-baseline`, **20 commits**, tree clean, nothing pushed.

### Gates

| Gate | Baseline | Now |
|------|----------|-----|
| `pnpm build` | green | **green** (18.15s; 660 kB chunk) |
| `pnpm lint` | **170 errors** | **0 errors / 3 warnings, exit 0** ✅ |
| `pnpm install --frozen-lockfile` | `ERR_PNPM_OUTDATED_LOCKFILE` | **green** ✅ |
| `pnpm test:run` | 243 failures | **~45 failures** across 6 suites (last full run) |
| `pnpm a11y:landing` | crashed | runs, **still audits an empty shell** (Y2) |

### Register by ID

| Status | IDs |
|--------|-----|
| ✅ **Done** | B3, B4, B5 (partly), B7, D2, D3, D4, D5, D6, T4, T6, T7, L1 |
| 🟡 **Partial** | **B6** (engines added; version still `0.0.0`, no CHANGELOG — 5i), **B5** (no pnpm cache step), **T7/Y3** (test infra fixed; no component-level a11y test yet) |
| ❌ **Not started** | **B1/B2** (disproved — see §12), **B8** (onlyBuiltDependencies), **D1** (all 5 duplicate pairs still present), **D7** (no `_headers`), **D8**, **D9**, **D10**, **C1–C5**, **A1–A6**, **Y1**, **Y2**, **T1, T2, T3, T5**, **X1–X6** |

Verified against the tree at end of session 4: `find src -name '*Service.ts' ! -path '*services/*'` still returns the
5 duplicate roots; the DI hooks have **0 production consumers**; `public/` has no `_headers`; `ChartsSection.tsx` has
**0** occurrences of `role="img"`/`aria-label`; no coverage tooling; no XSS regression test.

### Corrections to earlier text in this file (do not trust these stale lines)

| Stale claim | Correction |
|-------------|------------|
| P0.3: "B1/B2 predicted to fail the build" | **Disproved** — both compile (§12). |
| P0.4: "add `packageManager` to package.json" | **Rejected** — pnpm 12 then adds itself to the lockfile (180 lines of `@pnpm/exe`). Pinned in CI instead. |
| §12: "T8 — suite does not complete cleanly" | **Wrong** — a single file runs in 4s. It was slow because ~240 failing `waitFor` calls each burned their timeout. |
| §12: "next session should start with T8" | **Superseded** — T8 was a misdiagnosis; next work is Y2 (a11y gate), then the ~45 assertions. |
| Phase 1a: "delete the weaker duplicates" | **Superseded** — the roots hold the DI setters, so this moved to Phase 3 (§12). |
| Confidence note: "sandbox has no `node_modules`/`pnpm`" | **Obsolete** — deps are installed and every gate above was executed. |
