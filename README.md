# VELOOP Rewards — Data Analyst Internship (Task 01)

**Product Analytics, Data Readiness & Data Management Blueprint**

> [!IMPORTANT]
> **Mandatory Data Authenticity Policy**
> VELOOP is a developing online rewards and engagement ecosystem, and **all datasets in this folder are fictional/simulated** for analytical blueprint design and QA testing.
> Simulated metrics in these workbooks must **never** be presented as actual VELOOP users, earnings, withdrawals, revenue, retention, conversion rates, or company performance statistics. Always qualify observed numbers with *"In the provided simulated dataset..."* or *"Within the synthetic sample..."*.

---

## 1. Project Overview

Based on [Data_Analyst_01 (4) (1).pdf](Data_Analyst_01%20(4)%20(1).pdf) (full text extract in [pdf_text_full.txt](pdf_text_full.txt)):

- **Project Type:** Product Development / Data Analytics
- **Duration:** 22–24 Days (22–25 Day Recommended Working Schedule)
- **Task Dependency:** Completely Independent
- **Working Environment:** Simulated VELOOP dataset + official/public product context + documented assumptions
- **Core Objective:** Build a reliable, traceable, and reusable analytics foundation for VELOOP—defining what should be collected, how it should be structured, how data quality is verified and controlled, what management should measure, and what engineering should implement once production activity scales.

### Source & Evidence Discipline
Every product fact, field, or assumption must be tracked in a **Source & Verification Register** and explicitly classified as:
- **Confirmed** (verified in official/supplied documentation or simulated schema)
- **Proposed** (recommended analytical design not yet verified in production)
- **To Be Verified** (unknown requiring engineering, product, or operations sign-off)

---

## 2. Folder Contents & Workbooks

| File | Description |
| :--- | :--- |
| [Data_Analyst_01 (4) (1).pdf](Data_Analyst_01%20(4)%20(1).pdf) | Official 44-page Task 01 brief detailing Work Packages A–S, Section 26 Implementation Backlog, Section 27 Deliverables (01–21), and Integrity Rules. |
| [pdf_text_full.txt](pdf_text_full.txt) | Full text extract (pages 1–44) of the Task 01 PDF brief. |
| [VELoop_Rewards_Data_01.xlsx](VELoop_Rewards_Data_01.xlsx) | Task 01 standalone simulated Users dataset (`1,000` clean users, `1,008` audit rows) plus completed Task 01 spreadsheet deliverables (13 sheets total). |
| [VELOOP_Simulated_User_Behavior_1000.xlsx](VELOOP_Simulated_User_Behavior_1000.xlsx) | Paired simulated behavioral workbook (`1,000` users, `7,913` sessions, `35,704` feature events, `6,916` daily activity rows, `9,846` task attempts, `9,895` milestones, `35,714` audit events) with cross-sheet integrity fixes and profiling/DQ reports (12 sheets total). |
| [README.md](README.md) | This project overview and workbook guide. |

> [!NOTE]
> `Users_1000_Clean` in `VELoop_Rewards_Data_01.xlsx` and `01_Users_1000` in `VELOOP_Simulated_User_Behavior_1000.xlsx` both use IDs `VLUSR000001`–`VLUSR001000`, but represent **two separate simulated cohorts** (different names/profiles) and must not be joined across workbooks.

---

## 3. Workbook Sheet Breakdown

### A. `VELoop_Rewards_Data_01.xlsx` (13 Sheets)

1. **`Users_1000_Clean`** — `1,000` simulated user records across `28` columns (`01 Apr 2026 – 15 Sep 2026` registrations), including explicit `data_environment = "SIMULATED — NOT ACTUAL VELOOP DATA"` in Column `AB`.
2. **`Users_Messy_Audit`** — `1,008` audit rows preserved intact with intentional defects (8 duplicate `user_id` rows, 2 malformed/invalid registration dates `'N/A'` and `'2026-14-02 12:00'`, 2 shifted registration timestamps, and 8 single-field nulls) for Work Package K testing.
3. **`Synthetic_Summary`** — Live Excel formula (`COUNTA`/`COUNTIF`) summary over `Users_1000_Clean`, explicitly labelled as simulated.
4. **`README_Data_Status`** — Dataset scope, status, cross-workbook notice, and remediation summary.
5. **`Data_Dictionary`** — Work Package G 12-column dictionary covering **88 meaningful fields** (exceeding the 75+ target): 28 Confirmed Simulated Schema fields + 60 Proposed fields across Tasks, Task Activity, Rewards, Wallet Transactions, Withdrawals, Referrals, Feature Events, and Support/Content.
6. **`Data_Coverage_Matrix`** — Work Package A1/A4 mapping across VELOOP product areas (`Registration`, `Login`, `Onboarding`, `Watch Ads`, `Tasks`, `Tap & Earn`, `Mining`, `Daily Rewards & Streaks`, `Spin the Wheel`, `Missions/Badges/Levels`, `Referrals`, `Wallet & Exchange`, `Withdrawals`, `Help Center`) plus **12 prioritized analytics gaps**.
7. **`User_Analytics_Spec`** — Work Package B1/B2 identity (`user_id`, `event_id`, `session_id`, `transaction_id`) and lifecycle attribute requirements, excluding unnecessary PII.
8. **`Event_Tracking_Plan`** — Work Package F specification with **32 standardized events** using the `object_action` naming convention across all 17 required columns.
9. **`KPI_Catalogue`** — Work Package I catalogue with **34 KPIs** across all 7 domains (`User`, `Engagement`, `Reward`, `Wallet`, `Withdrawal`, `Referral`, `Support/Content`) and zero fictional targets.
10. **`Data_Profiling_Audit`** — Work Package J1/J2/J3 profiling (live Excel formulas), relationship checks, and KPI feasibility tests.
11. **`Data_Quality_Report`** — Work Package K 12-column issue log (`DQ-001`–`DQ-016`) plus Work Package L 6-layer prevention control framework (`Application` → `Data Collection` → `Raw Data` → `Transformation` → `Analytics Layer` → `Dashboard`).
12. **`Assumption_Verification_Reg`** — Work Package S & Section 6 source/unknowns register plus Work Package Q Metric/Event Change Log.
13. **`Implementation_Backlog`** — Section 26 prioritized pre-launch and post-launch engineering/analytics backlog.

### B. `VELOOP_Simulated_User_Behavior_1000.xlsx` (12 Sheets)

1. **`01_Users_1000`** — `1,000` simulated user profiles (`17` columns, including `data_environment`).
2. **`02_Sessions`** — `7,913` simulated sessions with `events_in_session`, `features_used_count`, and `exit_feature` reconciled 100% against `03_Feature_Events`.
3. **`03_Feature_Events`** — `35,704` simulated events across 15 features with chronological `1..N` `sequence_number` per session.
4. **`04_Daily_Activity`** — `6,916` user-day records rebuilt deterministically from `02_Sessions`, `03_Feature_Events`, and `05_Task_Activity` (`completed_task_count <= task_count` enforced on all rows).
5. **`05_Task_Activity`** — `9,846` simulated task attempts with view/start/completion timestamps, `task_status`, `failure_reason`, and `reward_status`.
6. **`06_Milestones`** — `9,895` milestone records rebuilt deterministically from actual earliest user records (`0` orphan `session_id`s, aligned `source_event` and timestamps).
7. **`07_Feature_Usage`** — Feature-level aggregation matching `03_Feature_Events` with live Excel formulas (`COUNTIF`, `ROUND`).
8. **`08_Data_Dictionary`** — 12-column Work Package G dictionary covering **85 fields** across sheets `01`–`07`.
9. **`09_README_Status`** — Dataset metadata, simulated-data rules, and remediation log.
10. **`10_Event_Data_Quality_Audit`** — `35,714` event rows preserved intact as an audit test input containing 19 intentional defects (10 duplicate `event_id`s, 5 lowercase `feature_name`s, 4 trailing-space `'success '` `event_status` values).
11. **`11_Data_Profiling_Audit`** — Work Package J profiling formulas, cross-sheet integrity checks, and KPI feasibility summary.
12. **`12_Event_Quality_Report`** — Work Package K 12-column report documenting `EVQ-001`–`EVQ-010` across `10_Event_Data_Quality_Audit` and the remediated behavioral sheets.

---

## 4. Scope of Work Packages (PDF Sections 7–26)

| Work Package | Topic | Status in Workspace |
| :--- | :--- | :--- |
| **A** | Product Data Readiness Audit & Coverage Matrix (10+ gaps) | Covered in `VELoop_Rewards_Data_01.xlsx` (`Data_Coverage_Matrix`) |
| **B** | User & Account Analytics Specification | Covered in `VELoop_Rewards_Data_01.xlsx` (`User_Analytics_Spec`) |
| **C** | Earning & Reward Analytics (Task lifecycle, failures, 3P dependencies) | Schema/events/KPIs in Excel; standalone narrative spec doc pending |
| **D** | Wallet & Withdrawal Analytics (Transaction model, lifecycle, KPIs) | Schema/events/KPIs in Excel; no Wallet/Withdrawal simulated data supplied |
| **E** | Referral & Engagement Analytics | Schema/events/KPIs in Excel; no Referrals funnel table supplied |
| **F** | Production Event Tracking Plan (25+ events, 17 fields, naming standard) | Covered in `VELoop_Rewards_Data_01.xlsx` (`Event_Tracking_Plan`, 32 events) |
| **G** | VELOOP Data Dictionary (75+ fields, 12 columns) | Covered in both workbooks (`88` fields in WB1; `85` fields in WB2) |
| **H** | Logical Data Model (Keys, relationships, ER diagram) | Pending standalone ER diagram + explanation document |
| **I** | KPI Catalogue (30+ KPIs, 11 fields, no fictional targets) | Covered in `VELoop_Rewards_Data_01.xlsx` (`KPI_Catalogue`, 34 KPIs) |
| **J** | Simulated Data Profiling, Relationship Tests & KPI Feasibility | Covered in `Data_Profiling_Audit` (WB1) & `11_Data_Profiling_Audit` (WB2) |
| **K** | Data Quality Audit (Messy data defects & 12-col report) | Covered in `Data_Quality_Report` (WB1) & `12_Event_Quality_Report` (WB2) |
| **L** | Data Quality Control Framework (6-layer pipeline controls) | Covered in `VELoop_Rewards_Data_01.xlsx` (`Data_Quality_Report`) |
| **M** | Analytics Dashboard Blueprint (7 dashboards) | Pending standalone wireframes + visual specifications document |
| **N** | Developer Analytics Handoff (Acceptance tests, deduplication, payloads) | Pending standalone engineering handoff document |
| **O** | Data Pipeline & Operating Model (Practical flow & ownership) | Pending standalone architecture diagram + documentation |
| **P** | Data Access, Privacy & Governance (Role access, no credentials/PII) | Pending standalone governance document |
| **Q** | Analytics Change Management (Metric/Event Change Log) | Covered in `VELoop_Rewards_Data_01.xlsx` (`Assumption_Verification_Reg`) |
| **R** | Analytics Gap Assessment (Prioritized gaps with rationale) | Covered in `VELoop_Rewards_Data_01.xlsx` (`Data_Coverage_Matrix`) |
| **S & Sec 26** | Assumption & Verification Register + Final Implementation Backlog | Covered in `VELoop_Rewards_Data_01.xlsx` (`Assumption_Verification_Reg`, `Implementation_Backlog`) |

---

## 5. Non-Negotiable Integrity Rules & Evaluation Criteria

### 12 Non-Negotiable Rules (PDF Section 34)
1. Never fabricate production data.
2. Never represent simulated data as actual VELOOP statistics.
3. Never create fake company performance claims from the dataset.
4. Never invent confidential security mechanisms or fraud thresholds.
5. Never request passwords, API keys, payment credentials, or authentication secrets.
6. Never claim a proposed analytics event already exists.
7. Never hide uncertainty.
8. Never convert an assumption into a fact.
9. Never add unnecessary personal-data fields.
10. Never optimize the project for appearance instead of accuracy.
11. Trace every analytical conclusion to a defined dataset, source, or documented assumption.
12. Replace simulated datasets with governed production data when available—never mix them silently.

### Evaluation Rubric (PDF Section 33)
- **Business / Product Value:** 25%
- **Analytical Design:** 20%
- **Data Integrity & Trust:** 20%
- **Engineering Usefulness:** 15%
- **Data Quality & Governance:** 10%
- **Documentation & Presentation:** 10%
