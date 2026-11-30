# VELOOP Rewards — Task 01: Validation Evidence Report
> Evidence of data quality checks, formula validation and cross-sheet relationship testing

**Validation Date:** 2026-11-30  
**Environment Notice:** `SIMULATED — NOT ACTUAL VELOOP DATA`  
**Workbooks Validated:**
- Workbook 1: [`VELoop_Rewards_Data_01.xlsx`](file:///C:/projects/Veloop/VELoop_Rewards_Data_01.xlsx) (13 sheets)
- Workbook 2: [`VELOOP_Simulated_User_Behavior_1000.xlsx`](file:///C:/projects/Veloop/VELOOP_Simulated_User_Behavior_1000.xlsx) (12 sheets)

> [!IMPORTANT]
> **Data Authenticity Qualification**
> All quantitative figures reported below were observed directly within the provided simulated datasets (`VELoop_Rewards_Data_01.xlsx` and `VELOOP_Simulated_User_Behavior_1000.xlsx`) via programmatic XML/spreadsheet verification on `2026-11-30`. They represent synthetic QA/blueprint test data only and must never be cited as actual VELOOP production users, engagement, payouts, or company performance metrics.

---

## V1. Workbook 1 Validation (`VELoop_Rewards_Data_01.xlsx`)

### V1.1 Sheet Inventory

All 13 sheets in `VELoop_Rewards_Data_01.xlsx` were inspected for structural completeness, header integrity, row/column dimensions, and simulation governance labels.

| # | Sheet Name | Purpose | Total Populated Rows | Data / Content Rows | Column Count | Last Validated |
| :-: | :--- | :--- | :---: | :---: | :---: | :---: |
| 1 | `Users_1000_Clean` | Clean simulated user master sample (`01 Apr 2026 – 15 Sep 2026` registrations) | 1,001 | 1,000 | 28 | 2026-11-30 |
| 2 | `Users_Messy_Audit` | Intentionally defective audit dataset for Work Package K DQ testing | 1,009 | 1,008 | 28 | 2026-11-30 |
| 3 | `Synthetic_Summary` | Live formula-driven (`COUNTA`/`COUNTIF`) summary over `Users_1000_Clean` | 11 | 10 | 4 | 2026-11-30 |
| 4 | `README_Data_Status` | Dataset scope, authenticity policy, cross-workbook notice, remediation log | 9 | 8 | 2 | 2026-11-30 |
| 5 | `Data_Profiling_Audit` | Work Package J1/J2/J3 live profiling formulas, relationship checks, KPI feasibility | 35 (span 37) | 28 check rows | 6 | 2026-11-30 |
| 6 | `Data_Quality_Report` | Work Package K issue log (`DQ-001`–`DQ-016`) + Work Package L 6-layer controls | 25 (span 26) | 16 DQ + 6 DQC | 12 | 2026-11-30 |
| 7 | `Assumption_Verification_Reg` | Work Package S source/unknowns register + Work Package Q metric/event change log | 16 (span 17) | 15 | 10 | 2026-11-30 |
| 8 | `Implementation_Backlog` | Section 26 prioritized pre-launch & post-launch engineering/analytics backlog | 11 | 10 | 8 | 2026-11-30 |
| 9 | `Data_Dictionary` | Work Package G 12-column schema dictionary across all VELOOP entities | 90 | 88 fields | 12 | 2026-11-30 |
| 10 | `Data_Coverage_Matrix` | Work Package A1/A4 product area mapping (13 areas) + 12 prioritized gaps | 29 (span 30) | 13 areas + 12 gaps | 12 | 2026-11-30 |
| 11 | `User_Analytics_Spec` | Work Package B1/B2 identity keys (`user_id`, `event_id`, `session_id`, `transaction_id`) & PII rules | 17 | 15 | 8 | 2026-11-30 |
| 12 | `Event_Tracking_Plan` | Work Package F production event tracking standard (`object_action`) | 34 | 32 events | 17 | 2026-11-30 |
| 13 | `KPI_Catalogue` | Work Package I governed KPI catalogue across 7 product domains | 36 | 34 KPIs | 12 | 2026-11-30 |

---

### V1.2 `Users_1000_Clean` — Validation Results

Direct row-by-row inspection of all `1,000` data rows (`28` columns) in `Users_1000_Clean`:

| Check | Rule | Result | Records Affected | Notes |
| :--- | :--- | :---: | :---: | :--- |
| `user_id` uniqueness | 1,000 unique IDs expected; 0 duplicates | **PASS** | 0 duplicates | Exactly 1,000 unique `user_id`s across 1,000 rows (`Users_Messy_Audit` retains 8 intentional duplicates per `DQ-001`). |
| `user_id` format | Sequential pattern `VLUSR000001` to `VLUSR001000` | **PASS** | 0 invalid | 100% exact sequential match (`^VLUSR00(0[0-9]{3}\|1000)$`) from row 2 to row 1001. |
| No NULL `user_id`s | `user_id` must be non-null and non-blank | **PASS** | 0 nulls | All 1,000 records populated. |
| `data_environment` label | Must equal `"SIMULATED — NOT ACTUAL VELOOP DATA"` for all 1,000 rows | **PASS** | 1,000 compliant | Remediated from originally blank Column `AB` (`DQ-012`); 0 nulls, 0 non-conforming values. |
| `registration_datetime` range validity | Valid timestamps within `2026-04-01` to `2026-09-15`; no out-of-scope future dates | **PASS** *(Note on `last_login_datetime`)* | 0 registration violations (4 login drift rows) | In the simulated dataset, `registration_datetime` spans `2026-04-01 02:10:00` to `2026-09-15 19:47:00` (0 invalid strings; 0 rows after `2026-09-15`). However, `last_login_datetime` has **4** rows on `2026-09-16`–`2026-09-17` (`VLUSR000116`, `VLUSR000617`, `VLUSR000637`, `VLUSR000654`, max `2026-09-17 10:08:00`; documented as `DQ-014`). Note: `README_Data_Status` Row 5 erroneously states *"50 clean rows"*, whereas actual file inspection confirms 4 rows > `2026-09-15 23:59:59`. 0 rows have `last_login_datetime < registration_datetime`. |
| `account_status` distribution | Controlled lifecycle statuses (`Active`, `Inactive`, `Suspended`, `Pending Verification`) | **WARNING** | 31 logic mismatches (`DQ-013`) | Within the synthetic sample: `Active` = `568`, `Inactive` = `283`, `Suspended` = `77`, `Pending Verification` = `72` (sum = `1,000`, 0 nulls). Cross-field check confirms `DQ-013`: 22 `Inactive` and 9 `Suspended` users have `is_active_7d = "Yes"`, and 73 non-pending accounts (`42` Active, `24` Inactive, `7` Suspended) have `email_verification_status = "Pending"`. All `72` null `last_login_datetime` values belong exclusively to `Pending Verification` accounts. |
| `platform` distribution | Check delivery platform distribution (`Android`, `iOS`, `Web`) | **WARNING** | 1,000 `Web`-only | In the simulated dataset, `platform` = `"Web"` for **1,000 / 1,000 (100%)** rows; no `"Android App"` or `"iOS App"` records appear in `platform`. Device OS diversity is captured separately in `primary_device`: `Android` = `659`, `Windows` = `155`, `iOS` = `140`, `macOS` = `46`. |
| `acquisition_source` populated | 0 unexpected nulls; controlled channel enum | **PASS** | 0 nulls | Within the synthetic sample: `Organic Search` = `244`, `Direct` = `217`, `Social Media` = `160`, `Referral` = `119`, `WhatsApp` = `103`, `Other` = `102`, `Telegram` = `55`. Conditional `referral_source_detail` is populated (`"Friend/Family"`) for all `119` `Referral` users and null for all `881` non-referral users. |

**Additional Workbook 1 Profiling & Audit Checks:**
- `Users_Messy_Audit` (`1,008` rows): verified intact with `8` duplicate `user_id`s (`VLUSR000095`, `217`, `272`, `335`, `409`, `779`, `803`, `813`), `2` malformed string dates (`'N/A'` on row 24, `'2026-14-02 12:00'` on row 25), `2` shifted `registration_datetime` rows (rows 22–23), and `8` single-field injected nulls (`city`, `acquisition_source`, `primary_device`, `onboarding_status`, `last_login_datetime`, `email_verification_status`, `age`, `gender`).
- Consistency rule `is_active_7d = "Yes" => is_active_30d = "Yes"`: **PASS** (`0` violations across 1,000 rows).

---

### V1.3 `Synthetic_Summary` — Formula Validation

XML inspection of `Synthetic_Summary` confirms that all 10 metric cells (`B2:B11`) contain **live Excel `<f>` formulas** (0 hardcoded numbers; cached `<v>` values are empty until Excel recalculates on open, which is standard for programmatically generated `.xlsx` files). All cross-sheet references target valid columns in `Users_1000_Clean`:

| Cell | Metric Label | Live Excel Formula | Target Column in `Users_1000_Clean` | Ref Valid? | Expected Result Range | Verified Evaluated Value (Simulated) |
| :-: | :--- | :--- | :--- | :---: | :---: | :---: |
| `B2` | Users (Simulated Sample) | `=COUNTA(Users_1000_Clean!A2:A1001)` | Col `A` (`user_id`) | **PASS** | `1,000` (exact user count) | `1,000` |
| `B3` | Active 7d (Simulated) | `=COUNTIF(Users_1000_Clean!V2:V1001,"Yes")` | Col `V` (`is_active_7d`) | **PASS** | `0–1,000` (<= Active 30d) | `78` |
| `B4` | Active 30d (Simulated) | `=COUNTIF(Users_1000_Clean!W2:W1001,"Yes")` | Col `W` (`is_active_30d`) | **PASS** | `0–1,000` (>= Active 7d) | `325` |
| `B5` | Verified email (Simulated) | `=COUNTIF(Users_1000_Clean!N2:N1001,"Verified")` | Col `N` (`email_verification_status`) | **PASS** | `0–1,000` | `855` |
| `B6` | Onboarding completed (Simulated) | `=COUNTIF(Users_1000_Clean!O2:O1001,"Completed")` | Col `O` (`onboarding_status`) | **PASS** | `0–1,000` | `722` |
| `B7` | Google Sign-In (Simulated) | `=COUNTIF(Users_1000_Clean!Z2:Z1001,"Google Sign-In")` | Col `Z` (`account_created_via`) | **PASS** | `0–1,000` | `339` |
| `B8` | Referral acquisition (Simulated) | `=COUNTIF(Users_1000_Clean!I2:I1001,"Referral")` | Col `I` (`acquisition_source`) | **PASS** | `0–1,000` | `119` |
| `B9` | Suspended accounts (Simulated) | `=COUNTIF(Users_1000_Clean!M2:M1001,"Suspended")` | Col `M` (`account_status`) | **PASS** | `0–1,000` (status partition) | `77` |
| `B10` | Inactive accounts (Simulated) | `=COUNTIF(Users_1000_Clean!M2:M1001,"Inactive")` | Col `M` (`account_status`) | **PASS** | `0–1,000` (status partition) | `283` |
| `B11` | Pending Verification accounts (Simulated) | `=COUNTIF(Users_1000_Clean!M2:M1001,"Pending Verification")` | Col `M` (`account_status`) | **PASS** | `0–1,000` (status partition) | `72` |

**`Data_Profiling_Audit` Formula Note:** Cells `B4:B20` and `C4:C20` also use live `COUNTA`, `MIN`, `MAX`, `COUNTBLANK`, `AVERAGE`, and `COUNTIF` formulas across `Users_1000_Clean` and `Users_Messy_Audit`. Independent evaluation caught three stale static text annotations in Column `D` (`Notes / Findings`) of `Data_Profiling_Audit`: actual `Users_1000_Clean` `age` ranges `18–38` (note says Max Age `45`) and `xp_balance` ranges `5–1,156` (note says `0–1,115`). The live formulas themselves evaluate accurately (`18`, `38`, `5`, `1156`, average `lifetime_sessions = 12.87`).

---

### V1.4 `Data_Dictionary` — Coverage Check

| Validation Criterion | Rule | Result | Observed Evidence |
| :--- | :--- | :---: | :--- |
| Field count coverage | >= 75 fields required; 88 expected (28 Confirmed + 60 Proposed) | **PASS** | **88 fields** documented across 10 entities: `Users (Simulated)` (28), `Users (Proposed)` (3), `Tasks` (7), `Task Activity` (10), `Rewards` (8), `Wallet Transactions` (9), `Withdrawals` (9), `Referrals` (7), `Feature Events` (4), `Support / Content` (3). |
| 12-column completeness | All 12 Work Package G columns populated per row | **PASS** | Columns `Entity`, `Field Name`, `Data Type`, `Definition`, `Example`, `Required`, `Allowed Values`, `Validation`, `Source`, `Sensitivity`, `Analytical Use`, `Status` have **0 blank cells** across all `1,056` cells (`88 × 12`). |
| Duplicate field names | No duplicate definitions within an entity | **PASS** | **0 duplicate `(Entity, Field Name)` pairs**. Cross-entity occurrences (`user_id` in 5 entities, `task_id` in 2, `session_id` in 2) represent normalized foreign-key relationships. |
| Status taxonomy | Only Confirmed / Proposed / To Be Verified classification | **PASS** | Status values observed: `"Confirmed (Simulated Schema)"` (`28` fields) and `"Proposed"` (`60` fields); `0` unclassified or blank statuses. (`To Be Verified` unknowns are tracked in `Assumption_Verification_Reg`.) |

---

### V1.5 `KPI_Catalogue` — Validation

| Validation Criterion | Rule | Result | Observed Evidence |
| :--- | :--- | :---: | :--- |
| KPI count & domain spread | >= 30 KPIs across all 7 domains (34 expected) | **PASS** | **34 KPIs** across all 7 domains: `User` (8), `Engagement` (7), `Reward` (4), `Wallet` (4), `Withdrawal` (7), `Referral` (3), `Support/Content` (1). All `12` columns populated (`0` empty cells). |
| No fictional targets | Zero fabricated company targets or benchmarks | **PASS** | **0 target columns** and **0 fictional numeric targets/SLAs** across all 34 KPI definitions, formulas, and interpretations. |
| Formula field references | All formulas reference defined schema fields | **PASS (with 8 cross-ref notes)** | **26 / 34 KPIs** match literal WB1 `Data_Dictionary` field names; **8 / 34** reference WB2 behavioral fields defined in `08_Data_Dictionary` (`activity_date`, `feature_name`) or shorthand aliases (`failure_reason` for `failure_reason_category`; `status` for `transaction_status`/`withdrawal_status`). |
| Stakeholder assignment | Every KPI assigned a business/product owner | **PASS** | **34 / 34 KPIs** have a populated `Stakeholder` (`Executive`, `Product`, `Growth`, `Operations`, `Finance`, `Engineering`, `Support`, `CRM`, `Risk`, `Auth`). |

---

### V1.6 `Data_Quality_Report` — Validation

- **Issue Log (`DQ-001` through `DQ-016`):** All **16 issues** are populated across all **12 columns** (`Issue ID`, `Dataset`, `Field`, `Issue Type`, `Records Affected`, `Severity`, `Detection Logic`, `Likely Cause`, `Correction`, `Prevention`, `Owner`, `Status`) with **0 empty cells**.
  - **Severity Mix:** `Critical` (`2`: `DQ-001`, `DQ-002`), `High` (`6`), `Medium` (`5`), `Low` (`3`).
  - **Status Mix:** `Open` (`12`: `DQ-001`–`DQ-011` preserved intact in `Users_Messy_Audit` + `DQ-014` window drift), `Resolved` (`3`: `DQ-012` `data_environment`, `DQ-015` `Data_Dictionary`, `DQ-016` `Synthetic_Summary`), `Proposed` (`1`: `DQ-013` account status vs 7d activity rule).
- **6-Layer Control Framework (Work Package L):** Rows 20–26 document controls `DQC-01` through `DQC-06` across all 6 required layers (`Application` → `Data Collection` → `Raw Data` → `Transformation` → `Analytics Layer` → `Dashboard`), including `Control ID`, `Pipeline Layer`, `Control Rule`, `Target Fields`, `Failure Action`, `Owner`, and `Status` (`Proposed`).

---

## V2. Workbook 2 Validation (`VELOOP_Simulated_User_Behavior_1000.xlsx`)

### V2.1 Sheet Inventory

All 12 sheets in `VELOOP_Simulated_User_Behavior_1000.xlsx` were read and verified programmatically:

| # | Sheet Name | Purpose | Total Populated Rows | Data Rows | Column Count | Last Validated |
| :-: | :--- | :--- | :---: | :---: | :---: | :---: |
| 1 | `01_Users_1000` | Simulated user cohort (`VLUSR000001`–`VLUSR001000`, separate from WB1) | 1,001 | 1,000 | 17 | 2026-11-30 |
| 2 | `02_Sessions` | Remediated user session logs reconciled with `03_Feature_Events` | 7,914 | 7,913 | 12 | 2026-11-30 |
| 3 | `03_Feature_Events` | Chronologically sequenced telemetry events across 15 features | 35,705 | 35,704 | 13 | 2026-11-30 |
| 4 | `04_Daily_Activity` | User-day rollup rebuilt deterministically from `02`/`03`/`05` | 6,917 | 6,916 | 17 | 2026-11-30 |
| 5 | `05_Task_Activity` | Simulated task attempts (`task_viewed_at` → `started` → `completed`, status/reward) | 9,847 | 9,846 | 12 | 2026-11-30 |
| 6 | `06_Milestones` | Deterministically rebuilt user lifecycle milestones | 9,896 | 9,895 | 6 | 2026-11-30 |
| 7 | `07_Feature_Usage` | 15-feature aggregation table with live `COUNTIF`/`ROUND` formulas | 16 | 15 | 8 | 2026-11-30 |
| 8 | `08_Data_Dictionary` | Work Package G 12-column schema dictionary covering sheets `01`–`07` | 86 | 85 fields | 12 | 2026-11-30 |
| 9 | `09_README_Status` | Dataset metadata, simulated data policy, and remediation summary | 16 | 15 | 2 | 2026-11-30 |
| 10 | `10_Event_Data_Quality_Audit` | Preserved audit input containing 19 intentional DQ defects | 35,715 | 35,714 | 13 | 2026-11-30 |
| 11 | `11_Data_Profiling_Audit` | Work Package J profiling formulas (`COUNTA`), join integrity, KPI feasibility | 18 (span 19) | 13 check rows | 6 | 2026-11-30 |
| 12 | `12_Event_Quality_Report` | Work Package K 12-column quality log (`EVQ-001`–`EVQ-010`) | 11 | 10 issues | 12 | 2026-11-30 |

---

### V2.2 `02_Sessions` — Critical Validation

Cross-table reconciliation of all `7,913` sessions in `02_Sessions` against all `35,704` rows in `03_Feature_Events`:

| Metric | Before Fix *(per `EVQ-004` / `09_README_Status`)* | After Fix *(Verified Directly)* | Status |
| :--- | :---: | :---: | :---: |
| `exit_feature` NULL / mismatch count | `302` zero-event sessions unaligned (`7,611` total `exit_feature` mismatches) | `0` blank/NULLs (`302` zero-event sessions explicitly `"None"`; `0` mismatches across `7,611` active sessions) | **FIXED (PASS)** |
| `events_in_session` mismatch | `7,537` mismatched sessions | `0` mismatches across all `7,913` sessions | **FIXED (PASS)** |
| `features_used_count` mismatch | `6,750` mismatched sessions | `0` mismatches across all `7,913` sessions | **FIXED (PASS)** |
| `session_id` uniqueness & timing | — | `7,913` unique IDs (`0` dupes); `0` rows with `session_end < session_start` | **PASS** |

---

### V2.3 `03_Feature_Events` — Sequence Validation

- **`sequence_number` `1..N` per session:** Before fix (`EVQ-005`), `7,322` of `7,611` sessions had duplicate or out-of-order `sequence_number`s. Direct validation of `03_Feature_Events` confirms **0 sequence errors** (`1..N` contiguous integers per `session_id`) and **0 timestamp inversions** (`event_datetime` monotonically non-decreasing across `sequence_number` within every session).
- **Referential Integrity & Deduplication:** **0** orphan `session_id`s (`7,611` session IDs all exist in `02_Sessions`), **0** `event.user_id != session.user_id` mismatches, **0** duplicate `event_id`s (`35,704` unique), and **0** null cells across all 13 columns.
- **Controlled Values Check (`feature_name`, `event_name`, `event_status`):**
  - `03_Feature_Events` does not have a column named `event_type`; event taxonomy is governed by `feature_name`, `event_name`, and `event_status`.
  - `feature_name`: All `35,704` rows fall within the **15** canonical Title Case features (`Watch Ads` `3,126` down to `Follow & Earn` `1,659`).
  - `event_name`: **35** distinct `snake_case` `object_action` event names (note: `08_Data_Dictionary` states *"34 controlled event names"* while `35` distinct names appear in `03_Feature_Events`).
  - `event_status`: All values belong to the 4-state enum (`Started`: `18,628`, `Success`: `14,428`, `Abandoned`: `1,764`, `Failed`: `884`) with `0` lowercase or trailing-space defects (`10_Event_Data_Quality_Audit` preserves the `19` intentional audit defects: `10` duplicate `event_id`s, `5` lowercase `feature_name`s, and `4` `'success '` trailing-space statuses). Note `EVQ-009`: `752` `streak_broken` events carry `event_status = "Success"`.

---

### V2.4 `04_Daily_Activity` — Validation

- **Deterministic Rebuild:** Confirmed **`6,916` rows** spanning `984` distinct users (`6,911` session user-dates plus `5` user-dates from post-midnight event/task activity: `VLUSR000028` `2026-08-11`, `VLUSR000116` `2026-08-13`, `VLUSR000736` `2026-09-12`, `VLUSR000755` `2026-09-13`, `VLUSR000767` `2026-09-11`).
- **Impossible `completed_task_count > task_count` Cases:** Reduced from **`423` → `0`** (**FIXED**).
- **Exact Cross-Table Reconciliation:**
  - `session_count` vs `02_Sessions`: **0 mismatches**
  - `event_count` vs `03_Feature_Events`: **0 mismatches**
  - `task_count` and `completed_task_count` vs `05_Task_Activity` (grouped by `task_viewed_at` date): **0 mismatches** (note: grouping by `task_started_at` differs on `11` rows due to midnight crossings between view and start)
- **Date Range & `user_id` Scope:** `activity_date` spans `2026-04-02` to `2026-09-15` (`164` unique active calendar days within the `2026-04-01`–`2026-09-15` simulation window). All `984` `user_id`s lie within `VLUSR000001`–`VLUSR001000` (`16` users in `01_Users_1000` had zero sessions/activity).

---

### V2.5 `06_Milestones` — Validation

- **Rebuilt Volume:** Confirmed **`9,895` rows** across `984` unique users.
- **Orphan `session_id`s:** Reduced from **`40` → `0`** (**FIXED**; `0` null `session_id`s, `0` unmatched `session_id`s against `02_Sessions`).
- **`milestone_type` Distribution:** All `9,895` rows fall within the 12 controlled milestone types: `first_login` (`984`), `first_feature_use` (`984`), `first_task_start` (`984`), `first_reward_activity` (`984`), `first_task_completion` (`981`), `first_streak` (`832`), `first_referral_activity` (`811`), `first_mission` (`771`), `first_spin` (`763`), `third_active_day` (`746`), `level_up` (`615`), `seventh_active_day` (`440`).

---

### V2.6 Cross-Sheet Relationship Tests

| Test | Relationship | Expected | Actual | Status |
| :--- | :--- | :--- | :--- | :---: |
| `REL-01` | `02_Sessions.user_id` → `01_Users_1000.user_id` (`VLUSR000001`–`VLUSR001000`) | 100% FK match; 0 orphans | `984` distinct `user_id`s in `02_Sessions`; `100%` in `01_Users_1000`; `0` orphans (`16` users inactive) | **PASS** |
| `REL-02` | `03_Feature_Events.session_id` → `02_Sessions.session_id` | 100% FK match; 0 orphans | `7,611` distinct `session_id`s in `03_Feature_Events`; `100%` in `02_Sessions`; `0` orphans; `0` user mismatches (`302` sessions have `0` events) | **PASS** |
| `REL-03` | `06_Milestones.session_id` → `02_Sessions.session_id` | 100% FK match; 0 orphans | `9,895` rows; `0` nulls; `0` orphan `session_id`s | **PASS** |
| `REL-04` | `04_Daily_Activity.user_id` → `02_Sessions.user_id` | Exact active user population match | Exact set equality (`984` == `984`); `0` unmatched users in either direction | **PASS** |
| `REL-05` | `05_Task_Activity.session_id` → `02_Sessions.session_id` | 100% FK match; 0 orphans | `9,846` rows; `0` orphan `session_id`s (`9,069` rows extend past `session_end`, documented `EVQ-008`) | **PASS** |
| `REL-06` | `07_Feature_Usage` → `03_Feature_Events` | Live `COUNTIF`/`ROUND` parity across 15 features | `15 / 15` features match `unique_users`, `total_events` (live formula), `sessions_with_feature`, `users_with_success_event` 100% | **PASS** |
| `REL-07` | WB1 `Users_1000_Clean` vs WB2 `01_Users_1000` | Check whether IDs join across workbooks | `0 / 1,000` matching `full_name`s (e.g., `VLUSR000001` = *Sanjay Singh* in WB1 vs *Aditya Patel* in WB2) | **INCOMPATIBLE COHORTS (Do Not Join)** |

---

### V2.7 KPI Calculability Tests

Testing 10 core KPIs against the actual schemas and populated fields of Workbook 1 and Workbook 2:

| # | KPI | Can Calculate? | Required Fields | Available? | Gap / Empirical Validation Note |
| :-: | :--- | :---: | :--- | :---: | :--- |
| 1 | **DAU** | **Yes** | `user_id`, `activity_date`, `active_flag` (`04_Daily_Activity`) | **Yes** | Calculable from `04_Daily_Activity`. *In the simulated dataset:* `164` days, avg `42.17` DAU (min `1`, max `169`). |
| 2 | **Task Completion Rate** | **Yes** | `activity_id`, `task_status` (`05_Task_Activity`) or `completed_task_count / task_count` (`04_Daily_Activity`) | **Yes** | Calculable from `05_Task_Activity`. *In the simulated dataset:* `5,627 / 9,846 = 57.15%` (`Failed`: `1,520`, `Abandoned`: `2,051`, `Pending`: `648`). |
| 3 | **Feature Usage Rank** | **Yes** | `feature_name`, `user_id`, `event_id` (`03_Feature_Events` / `07_Feature_Usage`) | **Yes** | Calculable via live `COUNTIF` in `07_Feature_Usage`. *In the simulated dataset:* #1 `Watch Ads` (`3,126` events / `836` users), #2 `Missions` (`2,780` events / `771` users). |
| 4 | **Session Duration Avg** | **Yes** | `session_id`, `session_duration_seconds` (`02_Sessions`) | **Yes** | Calculable from `02_Sessions`. *In the simulated dataset:* mean `51.81 s` (`0.86 min`), median `42 s`, range `20–470 s` across `7,913` sessions. |
| 5 | **Streak Distribution** | **Partial (Derived)** | `current_streak` (`02_Sessions`) OR `activity_date` (`04_Daily_Activity`), `streak_activity`, `06_Milestones` | **Partial** | **Schema Finding:** `02_Sessions.current_streak` does **not** exist in WB2 (`current_streak_days` is a `Proposed` field in WB1 `Data_Dictionary`). Consecutive active-day streaks *can* be derived from `04_Daily_Activity.activity_date` (*simulated max consecutive days:* 0d=`16`, 1d=`537`, 2d=`278`, 3d=`92`, 4d=`35`, 5d=`23`, 6d=`10`, 7d=`5`, 8d=`2`, 9d=`1`, 12d=`1`), alongside `streak_activity` (`2,064 / 6,916` user-days), `03_Feature_Events` (`streak_claimed` `922`, `streak_broken` `919`), and `06_Milestones` (`first_streak` `832`). |
| 6 | **Wallet Transaction Volume** | **No** | `transaction_id`, `transaction_type`, `transaction_status`, `amount`, `unit` | **No** | `Wallet Transactions` ledger table is absent from both workbooks (only UI `wallet_viewed` events / `wallet_activity` flag exist). |
| 7 | **Withdrawal Completion Rate** | **No** | `withdrawal_id`, `withdrawal_status`, `requested_amount`, `payout_method`, timestamps | **No** | `Withdrawals` table is absent from both workbooks; cannot compute completion rate, rejection rate, or SLA times. |
| 8 | **Referral Conversion Rate** | **No** | `referral_id`, `referring_user_id`, `referred_user_id`, `referral_status`, 4 stage timestamps | **No** | `Referrals` funnel table is absent; WB1 only shows `acquisition_source = "Referral"` (`119` users) and WB2 only tracks `referral_created`/`referral_shared`/`referral_page_viewed` UI events. |
| 9 | **Reward Reversal Rate** | **Partial / No** | `reward_id`, `reward_status`, `reward_amount`, `reward_unit`, `original_reward_id` | **Partial** | **Schema Finding:** `reward_status` resides in `05_Task_Activity` (**not** `07_Feature_Usage`, which only aggregates event counts), with `Credited` (`5,627`), `Not Credited` (`3,571`), `Pending` (`648`), and **`0` `Reversed` rows**. A dedicated `Rewards` ledger with `reward_amount`, `reward_unit`, and reversal linkage is absent. |
| 10 | **User Retention (Day 7)** | **Yes** | `registration_datetime` (`01_Users_1000`), `activity_date` (`04_Daily_Activity`) | **Yes** | Calculable for users registered `<= 2026-09-08` (`n = 953`). *In the simulated dataset:* exact Day+7 retention from registration = `131 / 953 = 13.75%` (Day+1 = `157 / 953 = 16.47%`); Day+7 from first activity date (`n = 910`) = `139 / 910 = 15.27%`. |

---

## V3. Analytics Gap Summary

Top structural, data-coverage, and integrity gaps identified across both workbooks (aligned with the 12 prioritized gaps in WB1 `Data_Coverage_Matrix`):

1. **Wallet Transaction Data Absent (`GAP-01`):** Neither workbook contains a `Wallet Transactions` ledger (`transaction_id`, `transaction_type`, `amount`, `unit`, `transaction_status`, `source_reference_id`, `related_transaction_id`). Blocks all liability, credit-vs-redemption parity, and reversal financial reporting.
2. **Withdrawal Data Absent (`GAP-02`):** Neither workbook contains a `Withdrawals` table (`withdrawal_id`, `requested_amount`, `payout_method`, `requested_timestamp`, `processing_timestamp`, `final_timestamp`, `withdrawal_status`, `reason_category`). Blocks payout completion rate, pending SLA backlog, and rail failure reporting.
3. **Referral Funnel Data Absent (`GAP-04`):** Neither workbook contains a `Referrals` lifecycle table linking `referring_user_id` to `referred_user_id` across `Created → Registered → Activated → Converted`. Blocks viral K-factor and conversion quality analysis.
4. **Incompatible Cross-Workbook Cohorts (`REL-03` / `REL-07`):** `Users_1000_Clean` (WB1) and `01_Users_1000` (WB2) both allocate `VLUSR000001`–`VLUSR001000`, yet `0 / 1,000` `full_name` profiles match (`VLUSR000001` is *Sanjay Singh* in WB1 vs *Aditya Patel* in WB2). Joining across workbooks produces invalid correlations and is strictly prohibited.
5. **`last_login_datetime` Window Drift (`DQ-014`):** `4` rows in WB1 `Users_1000_Clean` (`VLUSR000116`, `VLUSR000617`, `VLUSR000637`, `VLUSR000654`) contain `last_login_datetime` values on `2026-09-16`–`2026-09-17`, extending `2` days past the `2026-09-15` registration cutoff. *(Documentation correction noted: WB1 `README_Data_Status` Row 5 inaccurately states "50 clean rows" instead of 4).*
6. **Additional Supporting Gaps Observed:**
   - **Rewards Ledger Absent (`GAP-03`):** `05_Task_Activity` carries `reward_status` for task completions only, with no `reward_amount`, `reward_unit`, or reversal rows.
   - **Missing `current_streak` Attribute (`02_Sessions`):** `current_streak_days` remains `Proposed` in WB1 `Data_Dictionary` and is not populated in WB2 `02_Sessions`.
   - **Async Task Timestamps (`EVQ-008`):** `9,069` of `9,846` rows in `05_Task_Activity` have `task_started_at` or `task_completed_at` extending past `02_Sessions.session_end` on the same session.
   - **Status vs Activity Flag Mismatch (`DQ-013`) & Single-Platform Sample:** `31` `Inactive`/`Suspended` users in WB1 have `is_active_7d = "Yes"`, and `platform` is `100% Web` across both simulated user tables despite `Android`/`iOS` appearing in `primary_device`.

---

## V4. Validation Sign-Off

**Validation Status:** `PASSED WITH DOCUMENTED GAPS`  
**Validated On:** `2026-11-30`

- [x] `1,000` users in both workbooks with valid IDs (`VLUSR000001`–`VLUSR001000`, 0 duplicates, 0 nulls; maintained as separate synthetic cohorts) ✓
- [x] `0` impossible `completed_task_count > task_count` rows in `04_Daily_Activity` (remediated from `423` → `0`) ✓
- [x] `0` orphan `session_id`s in `06_Milestones` (remediated from `40` → `0`) ✓
- [x] `0` `events_in_session` mismatches in `02_Sessions` (remediated from `7,537` → `0`, alongside `0` `features_used_count` and `0` `exit_feature` mismatches) ✓
- [x] All `data_environment` columns populated (`"SIMULATED — NOT ACTUAL VELOOP DATA"` across 1,000/1,000 rows in `Users_1000_Clean`, 1,000/1,000 in `01_Users_1000`, and 15/15 in `07_Feature_Usage`) ✓
- [x] No PII fields unnecessarily exposed (`User_Analytics_Spec` prohibits unnecessary PII/credentials in analytics marts; sample PII fields in simulated tables are marked `Restricted` in both Data Dictionaries) ✓
- [x] No fictional VELOOP production statistics claimed (`0` fictional KPI targets in `KPI_Catalogue`; all observed figures explicitly qualified as simulated) ✓
- [x] All schemas labelled `SIMULATED` or `PROPOSED` (all `88` fields in WB1 `Data_Dictionary`, `85` fields in WB2 `08_Data_Dictionary`, and `34` KPIs in `KPI_Catalogue` explicitly tagged) ✓
