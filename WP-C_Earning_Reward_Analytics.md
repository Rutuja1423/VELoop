# VELOOP Rewards — Work Package C: Earning & Reward Analytics Specification

> SIMULATED/PROPOSED DESIGN — Not confirmed VELOOP production schema

**Document ID:** `VELOOP-WP-C-SPEC-v1.0`  
**Work Package:** Work Package C — Earning & Reward Analytics (Deliverable `05 — Earning & Reward Analytics Specification`)  
**Ecosystem Context:** VELOOP Rewards Product Analytics, Data Readiness & Data Management Blueprint  
**Authoring Basis:** Task 01 Brief (`Data_Analyst_01 (4) (1).pdf`, Section 9 / Work Package C), aligned with workspace schemas in `VELoop_Rewards_Data_01.xlsx`, `VELOOP_Simulated_User_Behavior_1000.xlsx`, and `data.json`  
**Last Updated:** 2026-11-30  
**Classification Status:** **PROPOSED** (All events, schemas, status enums, failure codes, and validation controls in this specification are proposed analytical designs unless explicitly marked otherwise; they do not represent confirmed VELOOP production telemetry.)

> [!IMPORTANT]
> **Data Authenticity & Evidence Discipline Policy**
> 1. VELOOP Rewards is a developing online rewards and engagement ecosystem; no confirmed production telemetry or performance statistics exist in this specification.
> 2. **All fields, schemas, event names, and failure codes in this document are marked `Proposed`** unless explicitly noted as verified in the supplied simulated data schema.
> 3. **Zero fictional VELOOP performance statistics** (e.g., fabricated DAU, completion rates, ad fill rates, payout volumes, or fraud rates) appear anywhere in this document. All examples in tables and JSON payloads are strictly illustrative single-record structural samples.
> 4. **No confidential security or anti-fraud thresholds are invented.** Where anomaly detection flags require numerical thresholds, they are explicitly documented as `[Configurable Parameter — Owned by Engineering/Product]`.

---

## Overview

### Purpose of This Document
Work Package C defines the end-to-end analytical blueprint for measuring **earning activities and reward issuance** across the VELOOP Rewards ecosystem. While Work Package A (`Data_Coverage_Matrix`) inventories product areas and analytics gaps and Work Package B (`User_Analytics_Spec`) establishes user identity and account lifecycle tracking, Work Package C establishes the instrumentation, data contracts, state machines, failure taxonomies, third-party integration safeguards, and data quality controls required to answer VELOOP's core earning and unit-economics questions accurately.

Specifically, this specification resolves four critical analytical risks identified during the workspace readiness audit:
1. **Conflation of User Activity with Financial Payout (`GAP-03`):** Preventing client-side or unvalidated task attempts from being reported as confirmed reward payouts by strictly separating activity events (`task_completed`) from ledger-backed reward events (`reward_pending`, `reward_credited`, `reward_reversed`, `reward_corrected`).
2. **Opaque Failure & Drop-off Diagnostics (`GAP-06`):** Distinguishing genuine user abandonment from technical bugs, third-party callback failures, validation rejections, timeouts, and duplicate suppression.
3. **Third-Party Dependency Blindness (`A005`):** Establishing server-to-server (S2S) validation rules so VELOOP never trusts client signals alone to credit rewards or report third-party conversion accuracy.
4. **Telemetry Quality & Reconciliation Drift (`GAP-07`, `GAP-08`, `GAP-09`, `GAP-11`):** Enforcing deduplication windows, canonical enums, UTC timestamp ordering, and `data_environment` isolation prior to production rollout.

### Relationship to Other Work Packages
| Related Work Package | Dependency / Integration Point with WP-C | Status |
| :--- | :--- | :--- |
| **WP-A (Product Data Audit)** | Supplies product area inventory (`Watch Ads`, `Tasks`, `Tap & Earn`, `Daily Rewards`, `Spin`, `Missions`, `Referrals`) and gaps `GAP-03`, `GAP-06`, `GAP-07`, `GAP-08`, `GAP-09`. | Proposed / Audit |
| **WP-B (User Analytics)** | Provides stable `user_id`, `session_id`, `device`, and `platform` attribution keys required across every WP-C task and reward event. | Proposed |
| **WP-D (Wallet & Withdrawals)** | Consumes `reward_credited`, `reward_reversed`, and `reward_corrected` outputs via `transaction_id` to reconcile Wallet Ledger credits against earning activity. | Proposed |
| **WP-E (Referrals & Engagement)** | Links `referral_task` completion and qualifying earning milestones to `referral_activated` and `referral_converted` attribution. | Proposed |
| **WP-F (Event Tracking Plan)** | Registers standardized `object_action` earning and reward events (`task_viewed`, `task_started`, `task_completed`, `task_failed`, `reward_pending`, `reward_credited`, `reward_reversed`, `reward_corrected`). | Proposed |
| **WP-G / WP-H (Data Dictionary & LDM)** | Defines canonical field contracts (`Tasks`, `Task Activity`, `Rewards`, `Feature Events`) and foreign-key integrity (`user_id`, `task_id`, `activity_id`, `reward_id`). | Proposed |
| **WP-L / WP-N (DQ Controls & Dev Handoff)** | Operationalizes WP-C ingestion guards, deduplication windows, and engineering acceptance tests. | Proposed |

### Status Classification Legend
| Label | Meaning in This Specification |
| :--- | :--- |
| **Proposed** | Recommended analytical field, event, enum, or rule designed for VELOOP; not yet confirmed as implemented in production. |
| **Proposed (Aligned w/ Sim Schema)** | Proposed for production and aligned with field/enum structures tested in `VELOOP_Simulated_User_Behavior_1000.xlsx` (`05_Task_Activity`) or `VELoop_Rewards_Data_01.xlsx`. |
| **To Be Verified** | Unknown dependency requiring sign-off from Product, Backend Engineering, or Third-Party Partnerships (`Assumption_Verification_Reg`). |

---

## C0. Analytical Lifecycle

Every earning opportunity in VELOOP—whether internal (e.g., `daily_check_in`, `tap_earn`, `spin`, `mission`) or externally fulfilled (e.g., `watch_ad`, `complete_survey`, offerwall task)—must be modeled across a five-stage analytical lifecycle rather than as a single binary "earned" event.

### End-to-End Lifecycle Flow

```text
  [1. DISCOVERY] ──► [2. START] ──► [3. COMPLETION] ──► [4. VALIDATION] ──► [5. REWARD]
    (Impression /     (Attempt       (Execution          (Internal or 3P     (Ledger Outcome:
     Intent)           Initiated)     Submitted)          Verification)       Pending / Credited)
         │                 │               │                    │                   │
         ▼                 ▼               ▼                    ▼                   ▼
   User exits         USER_ABANDONED  TRACKING_FAILED    VALIDATION_FAILED   reward_pending
   without tap        TASK_FAILED     TIMEOUT            DUPLICATE_DETECTED  reward_credited
   (no failure)       SYSTEM_ERROR    THIRD_PARTY_ERROR  TIMEOUT             reward_reversed
                                                                             reward_corrected
```

```mermaid
flowchart LR
    D["1. Discovery (task_viewed / task_opened)"] --> S["2. Start (task_started)"]
    S --> C["3. Completion (task_completed_submitted / feature complete)"]
    C --> V["4. Validation (Server / 3P Verification)"]
    V -->|"Validation Passed"| R["5. Reward (reward_credited)"]
    V -->|"Async Hold / 3P Delay"| P["5a. Pending (reward_pending)"]
    P -->|"Confirmed"| R
    P -->|"Rejected / Expired"| F["Terminal Failure (task_failed)"]
    S -->|"Drop-off / Error"| F
    C -->|"Tracking Loss / 3P Error"| F
    V -->|"Validation Failed / Duplicate"| F
    R -->|"Post-Credit Clawback"| RV["reward_reversed"]
    R -->|"Amount Adjustment"| RC["reward_corrected"]
```

> [!NOTE]
> **Lifecycle Architectural Principle (`Proposed`):** Stages 1–3 capture **user behavior and intent**, Stage 4 captures **technical and compliance eligibility**, and Stage 5 captures **financial/ledger truth**. Never skip Stage 4 in reporting pipelines or treat Stage 3 as Stage 5.

### Stage-by-Stage Measurement Requirements

#### Stage 1: Discovery
* **Analytical Definition:** The user is exposed to an earning opportunity in the VELOOP interface (feed card, offerwall slot, daily reward modal, spin banner, mission card) and optionally inspects its details before deciding whether to start.
* **Why Measure:** Separates **supply visibility and UI discoverability** from task execution problems. Low starts on a task with high `task_viewed` indicates weak reward attractiveness, poor UX placement, or eligibility friction rather than technical failure.
* **Standardized Events (`Proposed`):**
  * `task_viewed` — Fires when an earning card or offer enters the user's viewport for a minimum dwell threshold (recommended client impression rule: >= 50% visibility for >= 1 second, deduplicated per session/card render).
  * `task_opened` — Fires when the user taps/clicks the earning card to inspect requirements, instructions, or reward payout details before starting.
  * Feature-entry equivalents (`Proposed`): `mission_viewed`, `spin_wheel_viewed`, `daily_reward_viewed` (or unified via `task_viewed` with `feature` and `task_type` properties).
* **Required Measurement Fields (`Proposed`):**
  * Identity & Context: `user_id`, `session_id`, `event_id`, `event_timestamp` (UTC), `platform`, `source`, `data_environment`
  * Task Metadata: `task_id`, `task_type`, `feature`, `provider_name`, `expected_reward_amount`, `reward_unit`, `position_index` (feed rank)
* **Key Metrics Enabled:** Discovery Reach, View-to-Open CTR (`task_opened / task_viewed`), Open-to-Start Intent Rate (`task_started / task_opened`).

#### Stage 2: Start
* **Analytical Definition:** The user explicitly commits to attempting the earning action (e.g., taps "Watch Ad", launches external survey URL, initiates Spin, starts Mission, initiates Tap & Earn burst, or clicks "Claim Daily Reward").
* **Why Measure:** Establishes the **denominator** for Task Completion Rate, Failure Rate, and Abandonment Rate. Every attempt should generate a unique **`activity_id`** (attempt correlation key) so multiple attempts of the same `task_id` by one `user_id` never collide.
* **Standardized Events (`Proposed`):**
  * `task_started` — Primary cross-feature initiation event emitted when the backend (or client + backend handshake) registers the attempt.
  * Feature-specific companion events (`Proposed`, per WP-F): `ad_started`, `spin_started`, `mission_started`, `mining_started`, `survey_started`.
* **Required Measurement Fields (`Proposed`):**
  * Attempt & Identity Keys: `activity_id` (unique per attempt), `task_id`, `user_id`, `session_id`, `event_id`, `start_time` (UTC)
  * Attribution & Context: `task_type`, `feature`, `provider_name`, `source`, `platform`, `status = "started"`, `expected_reward_amount`, `reward_unit`, `retry_count`
* **Key Metrics Enabled:** Task Starts, Active Earners, Start-to-Completion Conversion, Average Retries per Attempt.

#### Stage 3: Completion (Activity Execution Submitted)
* **Analytical Definition:** The user finishes the required surface interaction (e.g., finishes watching video ad to end, submits survey form, completes spin animation, hits mission objective, finishes tap batch), or the attempt terminates unsuccessfully prior to completion.
* **Why Measure:** Distinguishes **user execution success** from **backend/3P validation acceptance**. If users frequently complete the UI flow (`activity_occurred`) yet fail Stage 4, VELOOP has a tracking/partner/validation integration bug rather than a UX drop-off issue.
* **Standardized Events (`Proposed`):**
  * `task_execution_submitted` *(Optional granular intermediate event for async 3P flows)* — Client or partner signals that the user finished the interaction, entering `pending_validation`.
  * `task_completed` — Fires **only** after the completion signal has passed applicable validation (see Stage 4). For synchronous internal tasks (`spin`, `daily_check_in`), Stage 3 and Stage 4 execute atomically on the backend before emitting `task_completed`.
  * `task_failed` — Fires when an attempt terminates in any non-completion outcome (`failed`, `abandoned`, `TIMEOUT`, `THIRD_PARTY_ERROR`, etc.).
  * Feature-specific companion events (`Proposed`): `ad_completed`, `spin_completed`, `mission_completed`, `daily_reward_claimed`, `tap_completed`.
* **Required Measurement Fields (`Proposed`):**
  * Timing & Duration: `start_time`, `completion_time` (null if failed/abandoned prior to finish), `duration_seconds`
  * Outcome Classification: `status`, `error_code` (if non-completion), `failure_reason_category` (if non-completion), `retry_count`
  * Correlation: `activity_id`, `task_id`, `user_id`, `session_id`, `event_id`
* **Key Metrics Enabled:** Raw Submission Rate, Median Task Duration (`duration_seconds`), Abandonment vs Failure Split.

#### Stage 4: Validation
* **Analytical Definition:** VELOOP's backend (and/or external partner webhook/S2S API) verifies eligibility, completion integrity, deduplication rules, rate limits, and third-party payout confirmation.
* **Why Measure:** Protects reward ledger integrity (`GAP-03`, `GAP-06`) and surfaces third-party discrepancy rates, webhook latency, and duplicate suppression volume.
* **Standardized Events (`Proposed`):**
  * `task_validation_updated` *(Proposed backend audit event for multi-step/async validation transitions)* — Captures transition from `pending` → `passed` / `failed` / `timed_out`.
  * Downstream outcome triggers: On `validation_status = "passed"`, backend sets task `status = "validated"`, emits `task_completed`, and invokes the Reward Engine; on `validation_status = "failed"` or `"timed_out"`, backend sets `status = "failed"` and emits `task_failed` with `VALIDATION_FAILED` or `TIMEOUT`.
* **Required Measurement Fields (`Proposed`):**
  * Validation Audit: `activity_id`, `task_id`, `user_id`, `validation_status`, `validation_method` (`internal_sync`, `internal_async`, `s2s_webhook`, `manual_review`), `provider_name`, `provider_transaction_id` (external reference, non-credential), `validated_at` (UTC), `error_code` (if failed)
* **Key Metrics Enabled:** Validation Pass Rate, Partner Discrepancy Rate, Validation SLA Latency (`validated_at - completion_time`).

#### Stage 5: Reward
* **Analytical Definition:** The Reward Engine creates an immutable financial/virtual-currency state transition in the Rewards / Wallet subsystem (`reward_pending`, `reward_credited`, `reward_reversed`, `reward_corrected`).
* **Why Measure:** Ensures finance, product, and analytics measure **actual net credited value** rather than attempted or pending activity. Maintains full bidirectional traceability between `Rewards.reward_id`, `Task Activity.activity_id` / `task_id`, and `Wallet Transactions.transaction_id`.
* **Standardized Events (`Proposed`):**
  * `reward_pending` — Emitted when a task passes initial surface execution or awaits external S2S confirmation / review hold.
  * `reward_credited` — Emitted **only** when the user's ledger balance is actually incremented after validation succeeds.
  * `reward_reversed` — Emitted when a previously credited reward is clawed back in full (e.g., partner chargeback, post-credit invalidation).
  * `reward_corrected` — Emitted when a credited reward amount requires partial positive or negative adjustment.
* **Required Measurement Fields (`Proposed`):**
  * Ledger & Traceability: `reward_id`, `user_id`, `task_id`, `activity_id`, `trigger_event_id`, `transaction_id`, `reward_amount`, `reward_unit`, `reward_type`, `status`, `credited_at`, `reversal_reason`, `correction_note`
* **Key Metrics Enabled:** Credited Reward Volume by Unit/Feature, Pending Backlog Volume & Aging, Reward Reversal Rate, Net Reward Liability (`Credited + Positive Corrections - Reversals - Negative Corrections`).

---

## C1. Task-Level Analytics

To standardize task tracking across all VELOOP earning surfaces, task execution telemetry must capture both **task catalog attributes** (what was offered) and **attempt-level activity attributes** (what happened during a specific user attempt).

### C1.1 Task Tracking Field Specification

> [!NOTE]
> **Schema Note (`Proposed`):** The primary key for an individual attempt record in the `Task Activity` analytical table is `activity_id` (`ACT########`), while `task_id` (`TASK####`) identifies the task/offer definition. Including `task_id` on every attempt enables catalog-level performance joins (`Tasks` ↔ `Task Activity`). All fields below are marked **Proposed** (with simulated schema alignment noted where present in `VELOOP_Simulated_User_Behavior_1000.xlsx`).

| Field | Data Type | Required | Description | Example | Validation | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `task_id` | String | Yes | Unique identifier of the earning task, offer, mission step, or check-in template being attempted (joins to `Tasks` catalog). | `TASK0039` | Non-null; matches pattern `^TASK[0-9]{4,}$` or UUID; must exist in `Tasks` dimension table. | Proposed (Aligned w/ Sim Schema) |
| `task_type` | String (Enum) | Yes | Standardized earning task mechanic classification governing execution flow and validation rules. | `watch_ad` | Must match approved enum: `watch_ad`, `complete_survey`, `tap_earn`, `spin`, `mission`, `daily_check_in`, `referral_task`. | Proposed |
| `feature` | String (Enum) | Yes | VELOOP product module/surface where the task occurred (normalized Title Case or snake_case catalog value). | `Watch Ads` | Non-null; must match canonical `Feature` lookup (`Watch Ads`, `Surveys`, `Tap & Earn`, `Spin the Wheel`, `Missions`, `Daily Reward`, `Referrals`); trim whitespace. | Proposed (Aligned w/ Sim Schema) |
| `user_id` | String | Yes | Stable, pseudonymous VELOOP user identifier (no PII such as email/name). Foreign key to `Users.user_id`. | `VLUSR000980` | Non-null; matches `^VLUSR[0-9]{6,}$` or canonical Auth UUID; referential integrity check against `Users`. | Proposed (Aligned w/ Sim Schema) |
| `start_time` | Datetime (UTC) | Yes | Exact ISO-8601 UTC timestamp when the user initiated the task attempt (`task_started`). | `2026-11-30T14:20:05Z` | Non-null; valid ISO-8601 UTC format (`YYYY-MM-DDTHH:MM:SSZ`); cannot be in future (> ingestion time + clock skew buffer). | Proposed |
| `completion_time` | Datetime (UTC) | Conditional | Exact ISO-8601 UTC timestamp when task execution completed (`completed` / `validated` / `reward_credited`). Null for unfinished/failed/abandoned attempts unless failed after execution submission. | `2026-11-30T14:20:38Z` | Required when `status` in (`completed`, `validated`, `reward_credited`, `reward_reversed`); must satisfy `completion_time >= start_time`. | Proposed |
| `duration_seconds` | Integer / Decimal | Conditional | Elapsed execution duration in seconds, calculated server-side or verified as `(completion_time - start_time)` (or abandonment duration for drop-off analysis). | `33` | Numeric `>= 0`; must reconcile with `completion_time - start_time` within +/-1s when `completion_time` is non-null; flag negative or implausible outliers. | Proposed |
| `status` | String (Enum) | Yes | Current or terminal lifecycle state of the task attempt (`started`, `completed`, `failed`, `abandoned`, `pending_validation`, `validated`, `reward_credited`, `reward_reversed`). | `reward_credited` | Non-null; lowercase enum only; must follow valid state machine transitions defined in Section C1.3. | Proposed |
| `reward_amount` | Decimal(18,4) | Conditional | Numeric quantity of reward units associated with the task attempt (expected payout prior to credit; actual validated/credited amount once settled). | `25.00` | Numeric `>= 0`; required `> 0` when `status` in (`validated`, `reward_credited`, `reward_reversed`); must match task catalog or RNG prize table. | Proposed |
| `reward_unit` | String (Enum) | Yes | Unit/currency in which the task reward is denominated. | `VE` | Non-null; controlled enum: `VE`, `XP`, `Gem`, `Token`, `Spin` (maps cleanly to plural UI labels `VEs`, `XP`, `Gems`, `Tokens`, `Spins`). | Proposed |
| `validation_status` | String (Enum) | Yes | Outcome of internal rule checks or third-party completion verification prior to reward issuance. | `passed` | Non-null; controlled enum: `not_required`, `pending`, `passed`, `failed`, `timed_out`, `manual_review`, `rejected_duplicate`. | Proposed |
| `source` | String (Enum) | Yes | Origin/entry surface or telemetry emitter for the task attempt (e.g., `home_feed`, `earn_tab`, `offerwall_3p`, `push_notification`, `backend_webhook`). | `earn_tab` | Non-null; validated against approved source catalog; distinguishes UI placement from backend callback source. | Proposed |
| `platform` | String (Enum) | Yes | Client operating environment or execution runtime from which the user initiated the attempt. | `android` | Non-null; controlled lowercase enum: `android`, `ios`, `web`, `mobile_web`, `backend` (for automated/webhook system updates). | Proposed |
| `session_id` | String | Conditional | Identifier linking the task attempt to a continuous user app/web session (`Sessions.session_id`). | `SESS0007786` | Required for all client-initiated stages (`Discovery`, `Start`); nullable only for asynchronous backend/S2S webhook completion updates where no active session exists. | Proposed (Aligned w/ Sim Schema) |
| `error_code` | String (Enum) | Conditional | Standardized failure classification code explaining why an attempt did not result in a valid reward credit. | `THIRD_PARTY_ERROR` | Required when `status` in (`failed`, `abandoned`) or `validation_status` in (`failed`, `timed_out`, `rejected_duplicate`); must be `NULL` when `status` in (`validated`, `reward_credited`); controlled WP-C enum. | Proposed |
| `retry_count` | Integer | Yes | Zero-based counter of retry attempts by the user or system for this logical task attempt or failed validation callback. | `0` | Non-null integer `>= 0`; defaults to `0` on initial `task_started`; capped by feature-specific max retry policy (`[Configurable Parameter]`). | Proposed |

#### Recommended Extended Correlation & Governance Fields (`Proposed`)
To link the 16 required task-tracking fields cleanly to WP-G (`Data_Dictionary`), WP-H (`Logical Data Model`), and WP-L (`Data Quality Controls`), the following three companion fields should accompany every `Task Activity` record:

| Field | Data Type | Required | Description | Example | Validation | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `activity_id` | String | Yes | Globally unique identifier for a single task attempt instance (primary key of `Task Activity`; prevents collisions when a user repeats a `task_id`). | `ACT0000001` | Unique; non-null; UUIDv4 or `ACT#######` pattern. | Proposed (Aligned w/ Sim Schema) |
| `provider_name` | String | Yes | Internal service or external third-party partner supplying/validating the task (`Internal`, or approved ad/survey/offerwall partner). | `Internal` | Non-null; validated against approved Partner Registry (`A005`). | Proposed (Aligned w/ Sim Schema) |
| `data_environment` | String (Enum) | Yes | Explicit isolation tag separating production telemetry from simulated/QA/staging data (`GAP-11`). | `production` | Non-null; enum: `production`, `staging`, `qa`, `simulated`. | Proposed (Aligned w/ Sim Schema) |

---

### C1.2 Task Types Specification (`Proposed`)

Every task tracked under WP-C must map to one of the seven standardized `task_type` values below. Where the existing simulated workbook (`VELOOP_Simulated_User_Behavior_1000.xlsx`) used broader `task_category` labels (`Advertisement`, `Survey`, `Mission`, `App Task`, `Game`, `Social Activity`, `CAPTCHA`, `Promotional Task`), the mapping below standardizes production taxonomy without losing backward compatibility.

| `task_type` (`Proposed`) | Product Description | Execution Mode | Primary Validation Owner | Typical `reward_unit` | Mapping to Simulated `task_category` | Key Analytical & Fraud Considerations |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `watch_ad` | User opts in to view a rewarded video or interstitial advertisement and watches to required completion threshold. | Asynchronous / 3P SDK + S2S Callback | Third-Party Ad Network + VELOOP S2S Verifier | `VE`, `XP` | `Advertisement` | High sensitivity to `TRACKING_FAILED`, SDK fill failures, ad blockers, and delayed/duplicate S2S callbacks. Must never credit on client `onAdClosed` alone. |
| `complete_survey` | User qualifies for and completes an external market-research or partner questionnaire. | Asynchronous / External WebView + S2S Postback | Third-Party Survey Router + VELOOP Backend | `VE`, `Gem`, `Token` | `Survey` | Frequently incurs mid-survey screen-outs (distinguish legitimate disqualification from `TASK_FAILED`) and long callback delays (minutes to hours). |
| `tap_earn` | User engages in active tapping or periodic micro-claim loops inside the Tap & Earn module. | Synchronous / Batched Client → Backend Sync | VELOOP Backend Rate-Limit & Session Verifier | `VE`, `XP` | *Not in WB2 `05_Task_Activity`; tracked in `03_Feature_Events`* | Individual taps must be aggregated/batched (e.g., per tap session or claim batch) to avoid event-pipeline flooding; requires strict velocity/rate anomaly flags. |
| `spin` | User spends a spin entitlement (or eligible free daily spin) to trigger RNG wheel prize selection. | Synchronous / Server-Authoritative RNG | VELOOP Backend RNG Engine | `VE`, `XP`, `Gem`, `Token`, `Spin` | *Tracked via `spin_started` / `spin_completed` in WB2* | Outcome must be determined server-side (`spin_started` → RNG lock → `spin_completed`) before UI animation begins so client disconnects never lose or duplicate spins. |
| `mission` | Multi-step or milestone-based objective (e.g., "Complete 3 tasks today", "Maintain 5-day streak", "Reach Level 3"). | Stateful / Event-Driven Aggregation | VELOOP Gamification / Mission Engine | `VE`, `XP`, `Gem`, `Badge` | `Mission` | Requires tracking `mission_started` / progress milestones separately from `mission_completed` so partial progress is measurable and repeatable cycles are keyed by `(user_id, mission_id, cycle_id)`. |
| `daily_check_in` | User claims a recurring 24-hour / UTC-day attendance or streak bonus. | Synchronous / Single-Click Server Check | VELOOP Backend Streak & Calendar Service | `VE`, `XP`, `Spin` | *Tracked via `daily_reward_claimed` in WB2* | Strictly enforces max 1 successful claim per user per UTC day (or defined streak window). Note from `Data_Coverage_Matrix`: separate `daily_reward_claimed` from `streak_updated` break events so broken streaks are never flagged `status='success'`. |
| `referral_task` | Qualifying earning task tied to referring an invitee or completing a referee activation milestone. | Asynchronous / Multi-User Funnel Link | VELOOP Referral Service | `VE`, `Gem`, `Token`, `XP` | `Social Activity` / `Promotional Task` | Must distinguish `referral_created` → `referral_registered` → `referral_activated` → `referral_converted` (WP-E); reward credits only on verified activation/conversion, never raw link share. |

> [!TIP]
> **Handling Auxiliary External Tasks (`App Task`, `Game`, `Promotional Task`):** If VELOOP expands offerwall partnerships for third-party app installs or mobile games (`A005`), either add explicit `task_type` enums (`app_offer`, `game_offer`) via WP-Q Change Management or pass `task_type` extensions only after formal Data Dictionary (`WP-G`) sign-off. Never allow unapproved ad-hoc strings to enter production `task_type`.

---

### C1.3 Task Status Values & State Machine (`Proposed`)

Every task attempt progresses through a strict lifecycle state machine. Allowing arbitrary status strings or backward/impossible transitions was a major defect source (`GAP-08`, `GAP-09`) in the simulated audit; therefore, all statuses below must be enforced as a strict lowercase enum at ingestion and warehouse transformation layers.

| `status` (`Proposed`) | Lifecycle Stage | Terminal? | Exact Analytical Meaning | Allowed Predecessor Status(es) | Triggering System / Event |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `started` | Stage 2 (Start) | No | User initiated the task attempt; `activity_id` created and `start_time` recorded. | *Initial state* (or post-`task_opened`) | Client + Backend (`task_started`) |
| `pending_validation` | Stage 3 → 4 | No | Surface execution finished (or client/3P notified completion), awaiting internal anti-abuse check, manual review, or third-party S2S callback confirmation. | `started` | Backend / 3P Receiver (`task_execution_submitted` + `reward_pending`) |
| `completed` | Stage 3 (Completion) | Conditional* | User completed task requirements and primary execution is confirmed (used when validation passes synchronously or prior to asynchronous reward settlement). | `started`, `pending_validation` | Backend Validator (`task_completed`) |
| `validated` | Stage 4 (Validation) | No | Verification explicitly passed (`validation_status = "passed"`); attempt is cleared for Reward Engine payout. | `started`, `pending_validation`, `completed` | Validation Service (`task_validation_updated` / `task_completed`) |
| `reward_credited` | Stage 5 (Reward) | Yes (unless reversed) | Associated reward has been officially credited to user's balance (`reward_credited` fired and Wallet `transaction_id` committed). | `validated`, `completed` | Reward Engine (`reward_credited`) |
| `reward_reversed` | Stage 5 (Post-Credit) | Yes | Previously credited reward for this task attempt was clawed back due to 3P chargeback, duplicate discovery, or post-credit invalidation. | `reward_credited` | Reward Engine (`reward_reversed`) |
| `failed` | Stage 2–4 Exit | Yes | Attempt terminated due to technical error, third-party rejection, validation failure, duplicate block, or timeout (`error_code` required). | `started`, `pending_validation`, `completed` | Backend / Client (`task_failed`) |
| `abandoned` | Stage 2–3 Exit | Yes | User voluntarily exited, closed, or stopped responding before finishing task requirements (`error_code = "USER_ABANDONED"`). | `started` | Client / Session Timeout (`task_failed` w/ `USER_ABANDONED`) |

*\*Note: In synchronous internal flows (`daily_check_in`, `spin`), `started` → `validated` → `reward_credited` may resolve within milliseconds; the analytical `Task Activity` record should persist the final resolved state (`reward_credited`) along with immutable milestone timestamps (`start_time`, `completion_time`, `credited_at`) rather than losing intermediate transitions.*

#### Impossible State Transitions (Must Be Blocked / Flagged in WP-L)
* `abandoned` → `reward_credited` (Abandoned tasks cannot yield payouts)
* `failed` → `reward_credited` (Failed attempts must initiate a new `activity_id` or explicit retry cycle before qualifying)
* `started` → `reward_reversed` (Cannot reverse a reward that was never credited)
* Any `status` where `completion_time < start_time` or `reward_credited` occurs while `validation_status != "passed"`

---

### C1.4 Validation Status Values and Meanings (`Proposed`)

`validation_status` answers **"Did VELOOP or its external partner verify that this attempt legitimately met all completion rules?"** Separating `validation_status` from `status` prevents reporting systems from misclassifying pending 3P verifications as user failures.

| `validation_status` (`Proposed`) | Meaning | Typical Trigger / Source | Effect on `status` & Reward Eligibility | SLA / Timeout Handling |
| :--- | :--- | :--- | :--- | :--- |
| `not_required` | Validation step not applicable yet (attempt still active in `started` or exited early as `abandoned` before completion). | Set at `task_started`; retained if user abandons before completion check. | Reward NOT eligible. | N/A |
| `pending` | Execution submitted; awaiting external S2S callback, asynchronous backend job, or queue verification. | Client completion ping or 3P redirect return before S2S webhook arrives. | Task `status` = `pending_validation`; emits `reward_pending`; **excluded from credited revenue/payout KPIs**. | Escalates to `timed_out` if S2S callback does not arrive within partner-specific SLA window (`[Configurable Parameter]`). |
| `passed` | All internal eligibility rules, deduplication checks, and/or signed 3P S2S verifications succeeded. | Synchronous backend validator or verified 3P S2S postback. | Task `status` transitions to `validated` → `reward_credited`; eligible for Reward Engine credit. | Transitions immediately to Reward Engine queue. |
| `failed` | Verification explicitly rejected the attempt (e.g., invalid HMAC signature, partner flagged screen-out/non-completion, missing proof, rate-limit violation). | Backend validation failure or explicit 3P rejection webhook. | Task `status` = `failed`; emits `task_failed` with `VALIDATION_FAILED` or `THIRD_PARTY_ERROR`; if `reward_pending` existed, cancels pending state. | Terminal unless user starts a new attempt. |
| `timed_out` | Expected verification callback or internal validation job did not complete within the configured SLA window. | Scheduled reconciliation sweep (`now() - start_time > sla_window`). | Task `status` = `failed`; emits `task_failed` with `TIMEOUT`; pending reward cancelled/expired. | Eligible for late-arrival reconciliation audit if 3P webhook arrives post-timeout. |
| `manual_review` | Attempt triggered an anomaly flag or high-value payout review queue requiring operational verification (`Proposed` for high-value offers). | Automated rule engine places hold prior to ledger credit. | Task `status` = `pending_validation`; emits `reward_pending` with review reason; **cannot credit until reviewer approves (`passed`)**. | Governed by Operations review SLA. |
| `rejected_duplicate` | Attempt matched an already-processed `activity_id`, `provider_transaction_id`, or active deduplication window. | Idempotency guard or deduplication filter. | Task `status` = `failed`; emits `task_failed` with `DUPLICATE_DETECTED`; payout strictly blocked. | Logged in DQ/Deduplication audit table. |

---

## C2. Failed Activity Classification

> [!WARNING]
> **Proposed Classification Notice:** All eight failure codes below are **PROPOSED** analytical classifications designed for Work Package C. They are **not confirmed VELOOP internal production error codes** (`Data_Analyst_01` Section 9 / C2: *"Do not invent internal failure codes if they do not exist. Instead, propose a structured classification and mark it Proposed."*).

### C2.1 Failure Taxonomy Overview

| Failure Code | Category | Description | Likely Cause | Analytics Use | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `TASK_FAILED` | Execution / Task Logic | The user engaged with the task, but the task mechanics or eligibility criteria failed during execution (e.g., survey screen-out, mission goal unmet before expiry, invalid game condition). | User did not meet survey demographic criteria, insufficient balance/spin ticket, mission timer expired before completion, or offer exhausted daily cap. | Measures **task-design friction and eligibility mismatch** (distinguishes product/offer fit issues from technical bugs). | Proposed (Not confirmed VELOOP implementation) |
| `TRACKING_FAILED` | Telemetry / Attribution | User likely interacted with or completed the activity, but required client telemetry, tracking pixel, or attribution token was lost or malformed before reaching VELOOP servers. | Ad blocker / DNS blocker, browser/WebView killed immediately after completion, missing `activity_id` / `click_id` parameter, offline network drop at submit. | Quantifies **observability blind spots and lost revenue attribution**; drives SDK/S2S tracking engineering fixes. | Proposed (Not confirmed VELOOP implementation) |
| `VALIDATION_FAILED` | Verification / Rule Check | A completion signal arrived, but VELOOP's backend validation rules rejected it (failed checksum, missing prerequisite, rate limit breach, invalid state, or unverified payload). | Tampered client payload, expired session token, elapsed duration impossibly short (`< min_duration`), or unverified postback signature. | Monitors **pipeline integrity, validation rejection volume, and suspicious/malformed submissions**. | Proposed (Not confirmed VELOOP implementation) |
| `USER_ABANDONED` | User Behavior / Drop-off | User actively exited, closed the view, navigated away, or stopped interacting before completing the task without any technical or validation fault. | Loss of interest, task perceived as too long/low reward, UX confusion, accidental tap (`task_started` then immediate close). | Measures **UX friction, reward-to-effort elasticity, and funnel drop-off** by feature and task type. | Proposed (Not confirmed VELOOP implementation) |
| `SYSTEM_ERROR` | Internal Platform Failure | VELOOP's own client app, API gateway, database, RNG service, or Reward Engine threw an unhandled exception or HTTP 5xx failure. | Backend service crash, database lock/timeout, unhandled null exception in client UI, misconfigured reward catalog entry. | Drives **engineering reliability alerts (SLA/MTTR)** and quantifies internal technical loss of earning volume. | Proposed (Not confirmed VELOOP implementation) |
| `THIRD_PARTY_ERROR` | External Partner Failure | An external ad network, survey router, offerwall, or game partner returned an explicit error, failed to load inventory, or rejected the session/postback. | Ad inventory no-fill, external survey partner HTTP 5xx/down, broken offer redirect URL, partner rejected user session ID. | Separates **partner reliability issues from VELOOP bugs** (`GAP-06`); informs ad/survey vendor routing and SLA reviews. | Proposed (Not confirmed VELOOP implementation) |
| `TIMEOUT` | Latency / SLA Expiry | The attempt or its validation callback failed to conclude within the maximum permitted execution or S2S waiting window. | Extremely slow partner webhook (> SLA window), stalled network connection mid-load, orphaned `started` session where user closed app without `abandoned` beacon. | Tracks **partner callback latency tails** and sweeps orphaned `started` / `pending_validation` records out of active queues. | Proposed (Not confirmed VELOOP implementation) |
| `DUPLICATE_DETECTED` | Idempotency / Replay | The submitted completion, webhook, or claim matches a previously recorded attempt, unique `activity_id`, or active cooldown window. | User double-tapped claim button, unstable network triggered client retry, partner replayed S2S webhook, or user attempted a 1-per-day task twice. | Prevents **reward double-crediting and KPI inflation** (`GAP-07`); tracks retry/replay frequency per source. | Proposed (Not confirmed VELOOP implementation) |

---

### C2.2 Detailed Failure Detection, Instrumentation & Disambiguation Rules (`Proposed`)

#### 1. `TASK_FAILED` (Proposed)
* **How to Detect:**
  * External partner webhook returns a recognized business disqualification/non-qualifying code (e.g., survey screen-out / quota full), OR
  * Internal backend confirms precondition/rule failure during execution (e.g., mission deadline elapsed with partial progress, spin attempted with `0` spins available, ad closed cleanly prior to minimum watch threshold *reported by SDK as incomplete rather than crash*).
* **Event to Fire:** `task_failed` (plus feature-specific context if applicable, e.g., `mission_expired` or `spin_failed` mapped cleanly under `task_failed` taxonomy).
* **Fields to Populate:**
  * `status = "failed"`, `error_code = "TASK_FAILED"`, `validation_status = "failed"` (or `"not_required"` if pre-execution rule failure)
  * `activity_id`, `task_id`, `task_type`, `feature`, `user_id`, `session_id`, `start_time`, `completion_time` (timestamp of failure termination), `duration_seconds`, `provider_name`, `retry_count`, plus optional `sub_reason` (e.g., `survey_quota_full`, `disqualified`, `expired`).
* **Distinguishing from Non-Failure States:**
  * **vs `USER_ABANDONED`:** In `TASK_FAILED`, the user reached a deterministic system/partner boundary (e.g., submitted demographic screener and was screened out, or hit an expired offer). In `USER_ABANDONED`, the user exited voluntarily mid-flow before reaching any completion or partner disqualification endpoint.
  * **vs `VALIDATION_FAILED`:** In `TASK_FAILED`, the user legitimately did not qualify or meet task objectives; in `VALIDATION_FAILED`, completion was claimed/submitted but failed integrity or technical checks.

#### 2. `TRACKING_FAILED` (Proposed)
* **How to Detect:**
  * Backend creates `task_started` with `activity_id` and issues an external redirect/SDK token, then detects one of: (a) a user returns to the app (`task_returned` / client resume) reporting completion in UI or partner portal, yet no `activity_id` / tracking token was attached; (b) pixel/beacon payload fails schema check (missing `activity_id` or `task_id`); or (c) reconciliation batch detects partner payout report rows with missing or unparseable VELOOP `activity_id` sub-IDs.
* **Event to Fire:** `task_failed` (and a companion DQ alert event `telemetry_tracking_lost` in pipeline monitoring logs if `user_id` or `activity_id` is recoverable; if unrecoverable at attempt level, log to ingestion Dead-Letter Queue).
* **Fields to Populate:**
  * `status = "failed"`, `error_code = "TRACKING_FAILED"`, `validation_status = "failed"`
  * `activity_id` (if known), `task_id`, `task_type`, `feature`, `user_id`, `session_id`, `start_time`, `completion_time = NULL`, `duration_seconds = NULL`, `source`, `platform`, `provider_name`, `retry_count`.
* **Distinguishing from Non-Failure States:**
  * **vs `pending_validation` (`reward_pending`):** If tracking tokens are intact and VELOOP is simply waiting within SLA for an async S2S webhook, the state is **not** `TRACKING_FAILED`; it is `pending_validation` (`validation_status = "pending"`). `TRACKING_FAILED` is assigned only when attribution correlation keys/pixels are demonstrably broken, stripped, or lost.

#### 3. `VALIDATION_FAILED` (Proposed)
* **How to Detect:**
  * Backend validator receives a completion trigger (`task_execution_submitted` or 3P postback) and rejects it because: HMAC/signature verification failed, `task_id` is inactive/expired, `user_id` is suspended/ineligible, `duration_seconds` violates physical impossibility checks, or server state does not match expected prerequisite (`started` / `pending_validation`).
* **Event to Fire:** `task_failed` (and if `reward_pending` was previously emitted, emit `reward_pending_cancelled` / update reward status to `rejected` so pending queues stay clean).
* **Fields to Populate:**
  * `status = "failed"`, `error_code = "VALIDATION_FAILED"`, `validation_status = "failed"`
  * `activity_id`, `task_id`, `task_type`, `feature`, `user_id`, `session_id` (nullable if async), `start_time`, `completion_time` (validation failure timestamp), `duration_seconds`, `source = "backend_validator"`, `platform`, `retry_count`.
* **Distinguishing from Non-Failure States:**
  * **vs `reward_pending` / `manual_review`:** A task placed on temporary hold for asynchronous verification or manual check has `validation_status = "pending"` or `"manual_review"` and `status = "pending_validation"`—it is **not** a failure until an explicit rejection occurs.
  * **vs `DUPLICATE_DETECTED`:** Valid replay/double-submit attempts are classified specifically as `DUPLICATE_DETECTED`, not generic `VALIDATION_FAILED`, so duplicate noise does not inflate suspicious-payload metrics.

#### 4. `USER_ABANDONED` (Proposed)
* **How to Detect:**
  * Client captures explicit back/close/dismiss interaction (`ad_dismissed_early`, WebView closed before completion callback, modal closed after `task_started`), OR
  * Client app goes inactive and session ends cleanly without completion or error signals before the inactivity cutoff.
* **Event to Fire:** `task_failed` (with `status = "abandoned"` and `error_code = "USER_ABANDONED"` — maintaining unified failure event ingestion while preserving distinct `abandoned` vs `failed` statuses!).
* **Fields to Populate:**
  * `status = "abandoned"`, `error_code = "USER_ABANDONED"`, `validation_status = "not_required"`
  * `activity_id`, `task_id`, `task_type`, `feature`, `user_id`, `session_id`, `start_time`, `completion_time = NULL` (since task was not completed; record `abandoned_at` or derive engagement time in `duration_seconds` up to exit), `duration_seconds`, `source`, `platform`, `retry_count`.
* **Distinguishing from Non-Failure States:**
  * **vs `Discovery` (`task_viewed` / `task_opened` without `task_started`):** A user who views or opens a task card and closes it *before* clicking Start is **normal non-conversion in Discovery**, NOT `USER_ABANDONED`. `USER_ABANDONED` applies strictly **after** `task_started`.
  * **vs `TIMEOUT`:** If the user explicitly taps Close/Cancel (`ad_closed_early`, WebView back button), record `USER_ABANDONED`. If the user vanishes mid-task and no exit event fires until the server sweeps the stale `started` record after SLA expiry, classify as `TIMEOUT`.

#### 5. `SYSTEM_ERROR` (Proposed)
* **How to Detect:**
  * VELOOP internal services return HTTP 5xx, unhandled client runtime exceptions occur during task rendering/submission, RNG/Streak/Mission database transaction rolls back, or Reward Engine fails to enqueue an already-validated completion.
* **Event to Fire:** `task_failed` (paired with internal APM/error-log trace ID—never exposing stack traces or credentials to analytics tables).
* **Fields to Populate:**
  * `status = "failed"`, `error_code = "SYSTEM_ERROR"`, `validation_status = "failed"` (or `"not_required"` if crashed before execution)
  * `activity_id`, `task_id`, `task_type`, `feature`, `user_id`, `session_id`, `start_time`, `completion_time = NULL`, `duration_seconds`, `source`, `platform`, `provider_name = "Internal"`, `retry_count`.
* **Distinguishing from Non-Failure States:**
  * **vs `THIRD_PARTY_ERROR`:** Only errors originating inside VELOOP-controlled code, APIs, databases, or internal services are `SYSTEM_ERROR`. Errors returned by external SDKs, ad networks, or survey routers belong to `THIRD_PARTY_ERROR`.
  * **vs `reward_corrected` / retry success:** If an internal transient error triggers an automated retry (`retry_count = 1`) that succeeds within the same request flow, only emit `SYSTEM_ERROR` if the final attempt fails; otherwise record `retry_count > 0` on the successful `task_completed` record!

#### 6. `THIRD_PARTY_ERROR` (Proposed)
* **How to Detect:**
  * External Ad SDK reports no-fill / load failure / playback error after `task_started` (note: pre-start ad preload failures before user taps Start should log an infrastructure metric `ad_inventory_unavailable`, not `task_failed`), OR
  * External Survey/Offerwall partner returns HTTP 4xx/5xx, dead redirect, or explicit error callback payload.
* **Event to Fire:** `task_failed` (with `provider_name` mandatory).
* **Fields to Populate:**
  * `status = "failed"`, `error_code = "THIRD_PARTY_ERROR"`, `validation_status = "failed"`
  * `activity_id`, `task_id`, `task_type`, `feature`, `user_id`, `session_id`, `start_time`, `completion_time = NULL`, `duration_seconds`, `source`, `platform`, `provider_name` (specific external partner name), `retry_count`.
* **Distinguishing from Non-Failure States:**
  * **vs `Discovery` inventory unavailability:** If no ads are available to show on the home screen *before* the user starts a task, the user never entered Stage 2 (`Start`). Do not log `task_failed` without a preceding `task_started` (`GAP-09`).
  * **vs `TASK_FAILED`:** Survey quota-full / user didn't match target audience is `TASK_FAILED` (expected business qualification behavior); partner server outage or malformed SDK response is `THIRD_PARTY_ERROR`.

#### 7. `TIMEOUT` (Proposed)
* **How to Detect:**
  * Automated server sweep detects `started` or `pending_validation` attempts whose elapsed age `(now_utc - start_time)` exceeds the configured SLA expiration window for that `task_type` / `provider_name`, with no completion, abandonment, or S2S webhook received.
* **Event to Fire:** `task_failed` (emitted by backend reconciliation/expiry job; if `reward_pending` was active, close pending reward state as `expired` / `rejected`).
* **Fields to Populate:**
  * `status = "failed"`, `error_code = "TIMEOUT"`, `validation_status = "timed_out"`
  * `activity_id`, `task_id`, `task_type`, `feature`, `user_id`, `session_id` (original `session_id` from `started` record), `start_time`, `completion_time = NULL`, `duration_seconds` (elapsed window at timeout expiry), `source = "backend_timeout_sweep"`, `platform`, `provider_name`, `retry_count`.
* **Distinguishing from Non-Failure States:**
  * **vs `pending_validation` (`reward_pending`):** While inside the partner's valid callback window (e.g., async survey approval SLA), the task is legitimately `pending_validation`—not `TIMEOUT`. Only once the SLA window expires without confirmation does it transition to `TIMEOUT`.
  * **vs `USER_ABANDONED`:** Explicit user cancellation/back-press fires `USER_ABANDONED`; silent disappearance without an exit signal falls back to `TIMEOUT` on sweep.

#### 8. `DUPLICATE_DETECTED` (Proposed)
* **How to Detect:**
  * Ingestion or Backend Reward Engine detects a repeat submission matching any active idempotency key:
    1. Duplicate `event_id` (`EVT########`)
    2. Duplicate `activity_id` (`ACT########`) already in `completed` / `validated` / `reward_credited`
    3. Duplicate `provider_transaction_id` on an external S2S callback
    4. Repeat `user_id + task_id` claim within a non-repeatable task's active cooldown window (e.g., second `daily_check_in` in the same UTC day).
* **Event to Fire:** `task_failed` (or `duplicate_submission_blocked` audit record if the duplicate arrives on an already-finalized `activity_id`, ensuring the original valid `activity_id` record is **never overwritten** to `failed`!).
* **Fields to Populate:**
  * On a *new* duplicate attempt (`activity_id` B attempting a once-per-day `task_id`): `status = "failed"`, `error_code = "DUPLICATE_DETECTED"`, `validation_status = "rejected_duplicate"`, `retry_count`, `original_activity_id` (reference to valid attempt A).
  * On a *replayed webhook/double-tap* sharing the *same* `activity_id` A: suppress mutation of `Task Activity` A (`status` remains `reward_credited`), and write an ingestion/idempotency log row tagged `DUPLICATE_DETECTED`.
* **Distinguishing from Non-Failure States:**
  * **vs Legitimate `retry_count > 0`:** If a user previously failed (`TASK_FAILED` or `THIRD_PARTY_ERROR`) on a retryable task and initiates a *new* valid attempt, that new attempt is allowed and succeeds normally with incremented `retry_count`. `DUPLICATE_DETECTED` applies only when attempting to repeat an **already completed/credited** claim or replaying an identical payload.
  * **vs Legitimate Recurring Tasks:** Daily check-ins or repeatable tasks on *new* UTC days / new `cycle_id` windows are distinct valid opportunities, not duplicates.

---

## C3. Reward Events Specification

### Critical Architectural Distinction: `activity_occurred ≠ reward_actually_credited`

> [!CAUTION]
> **CRITICAL ANALYTICAL RULE (`GAP-03`):**
> **`activity_occurred ≠ reward_actually_credited`**
>
> A user finishing a video ad, submitting a survey, tapping the screen, or receiving a client-side "Congratulations!" popup (`activity_occurred`) **does NOT guarantee that VELOOP actually issued a spendable reward to the user's ledger (`reward_actually_credited`)**.
>
> Between activity occurrence and reward settlement stand validation checks, third-party S2S postbacks, duplicate suppression, rate limits, and manual/anti-abuse reviews. Furthermore, rewards credited today may later be clawed back (`reward_reversed`) or adjusted (`reward_corrected`).
>
> **Consequence of Mixing Them:** Reporting `task_completed` counts or `expected_reward_amount` as "Rewards Earned" inflates platform payouts, breaks reconciliation with the Wallet Ledger (`WP-D`), overstates unit economics, and hides third-party non-payment/chargeback losses.

```text
  [activity_occurred]  ──►  Validates?  ──►  YES (Async/Hold) ──►  reward_pending (Not Spendable)
     (task_started /                            │                         │
      3P click /                                │ (Sync Pass)             ▼ (Confirmed)
      UI finish)                                └──────────────────►  reward_credited (Spendable Ledger +)
                                                                          │
                                                    ┌─────────────────────┴─────────────────────┐
                                                    ▼ (Full Clawback)                           ▼ (Amount Delta)
                                            reward_reversed (Ledger -)                  reward_corrected (Ledger +/-)
```

### Reward Units & Types Reference (`Proposed`)
Per VELOOP Product Context (`Data_Analyst_01` Section 5 & `Data_Dictionary`), all reward events support VELOOP's multi-unit reward architecture:
* **`reward_unit` (`Proposed`):** `VE` | `XP` | `Gem` | `Token` | `Spin`
  * `VE`: Primary virtual earning unit (aligned with `VEs` in simulated data).
  * `XP`: Experience points driving user level progression (`Levels`, `Badges`).
  * `Gem`: Secondary/premium gamification currency (`Gems`).
  * `Token`: Exchangeable/promotional token unit (`Tokens`).
  * `Spin`: Wheel-spin entitlement unit (`Spins`).
* **`reward_type` (`Proposed`):** `task_payout` | `ad_reward` | `survey_reward` | `daily_bonus` | `streak_bonus` | `spin_prize` | `tap_reward` | `mission_bonus` | `referral_bonus` | `correction_adjustment`

> [!NOTE]
> **Unified Payload Design:** Every reward event payload below includes the full set of requested governance and reconciliation fields (`reward_id`, `user_id`, `task_id`, `reward_amount`, `reward_unit`, `reward_type`, `trigger_event_id`, `credited_at`, `status`, `reversal_reason`, `correction_note`) alongside `event_id` and `event_timestamp` (per WP-F). Conditional fields (`credited_at`, `reversal_reason`, `correction_note`) are explicitly retained in the schema with `Conditional` / `NULL` rules so all four events can feed a single unified `Rewards` fact table (`WP-H`) without schema drift.

---

### C3.1 Event 1: `reward_credited` (`Proposed`)

* **Trigger:** Reward Engine successfully validates eligibility (`validation_status = "passed"`), applies idempotency check (`reward_id` / `trigger_event_id`), and commits an atomic credit entry (`transaction_id`) to the user's Wallet Ledger (`WP-D`).
* **Validation Rules:**
  * Must reference a valid `trigger_event_id` (e.g., `task_completed`, `daily_reward_claimed`, `spin_completed`, `mission_completed`, `referral_converted`) or resolved `reward_pending` ID.
  * `reward_amount` must be strictly `> 0`.
  * `credited_at` must be non-null UTC timestamp `>= start_time` of underlying task (if task-linked).
  * Exactly **one** `reward_credited` record may exist per `activity_id` + `reward_unit` (unless explicitly issued as a separate `reward_corrected` adjustment).

| Field | Type | Required | Description | Example |
| :--- | :--- | :--- | :--- | :--- |
| `event_id` | String | Yes | Globally unique telemetry event identifier for ingestion deduplication. | `EVT00004512` |
| `event_timestamp` | Datetime (UTC) | Yes | ISO-8601 UTC timestamp when the `reward_credited` event was emitted. | `2026-11-30T14:21:02Z` |
| `reward_id` | String | Yes | Unique primary identifier of the reward issuance record (`Rewards.reward_id`). | `REW0000841` |
| `user_id` | String | Yes | Stable VELOOP user identifier receiving the credit (`Users.user_id`). | `VLUSR000138` |
| `task_id` | String | Conditional | Task definition identifier (`Tasks.task_id`) if earned from a task; `NULL` (or feature-template ID) for non-task rewards such as `referral_bonus`. | `TASK0039` |
| `activity_id` | String | Conditional | Specific user attempt key (`Task Activity.activity_id`) linking 1-to-1 to the originating attempt. | `ACT0000003` |
| `reward_amount` | Decimal(18,4) | Yes | Exact positive quantity of units credited to the user's balance (`> 0`). | `25.0000` |
| `reward_unit` | String (Enum) | Yes | Reward currency/unit (`VE`, `XP`, `Gem`, `Token`, `Spin`). | `VE` |
| `reward_type` | String (Enum) | Yes | Classification of earning mechanism (`task_payout`, `ad_reward`, `survey_reward`, `daily_bonus`, `streak_bonus`, `spin_prize`, `tap_reward`, `mission_bonus`, `referral_bonus`). | `ad_reward` |
| `trigger_event_id` | String | Yes | `event_id` of the upstream validated event (`task_completed`, `spin_completed`, etc.) or `reward_pending` transition that authorized this credit. | `EVT00004510` |
| `transaction_id` | String | Yes | Foreign key to immutable `Wallet Transactions.transaction_id` (`WP-D`) proving ledger commitment. | `TXN00019204` |
| `credited_at` | Datetime (UTC) | Yes | Official ISO-8601 UTC timestamp when balance credit became spendable in Wallet Ledger. | `2026-11-30T14:21:02Z` |
| `status` | String (Enum) | Yes | Reward lifecycle status; always `credited` on this event. | `credited` |
| `reversal_reason` | String (Enum) | No | Always `NULL` on `reward_credited` (retained for unified `Rewards` schema consistency). | `NULL` |
| `correction_note` | String | No | Always `NULL` on `reward_credited` (retained for unified `Rewards` schema consistency). | `NULL` |

---

### C3.2 Event 2: `reward_pending` (`Proposed`)

* **Trigger:** A user completes a surface action or partner redirect (`task_execution_submitted`), or an internal check places the reward in an asynchronous waiting queue awaiting third-party S2S verification or operational review (`validation_status` in `pending`, `manual_review`).
* **Validation Rules:**
  * `reward_amount` must be `> 0` (represents **expected/held** amount, NOT spendable balance).
  * `credited_at` **must be `NULL`** (critical safeguard preventing pending holds from entering credited sums).
  * `transaction_id` is `NULL` (or references a non-spendable pending ledger hold if WP-D uses pending ledger entries, clearly flagged non-spendable).
  * Must transition deterministically to `reward_credited` or terminal rejection (`task_failed`) before SLA expiry.

| Field | Type | Required | Description | Example |
| :--- | :--- | :--- | :--- | :--- |
| `event_id` | String | Yes | Globally unique telemetry event identifier for ingestion deduplication. | `EVT00004601` |
| `event_timestamp` | Datetime (UTC) | Yes | ISO-8601 UTC timestamp when reward entered the pending queue. | `2026-11-30T14:25:18Z` |
| `reward_id` | String | Yes | Unique reward record identifier (`Rewards.reward_id`); reused/linked when settling to `reward_credited`. | `REW0000842` |
| `user_id` | String | Yes | Stable VELOOP user identifier (`Users.user_id`). | `VLUSR000412` |
| `task_id` | String | Conditional | Task definition identifier (`Tasks.task_id`) awaiting confirmation. | `TASK0112` |
| `activity_id` | String | Conditional | Specific attempt key (`Task Activity.activity_id`) in `pending_validation` state. | `ACT0000194` |
| `reward_amount` | Decimal(18,4) | Yes | Expected/held reward units pending confirmation (`> 0`). Excluded from spendable totals. | `150.0000` |
| `reward_unit` | String (Enum) | Yes | Reward currency/unit (`VE`, `XP`, `Gem`, `Token`, `Spin`). | `VE` |
| `reward_type` | String (Enum) | Yes | Classification of earning mechanism (`survey_reward`, `task_payout`, `referral_bonus`, etc.). | `survey_reward` |
| `trigger_event_id` | String | Yes | `event_id` of the submission/hold event (`task_execution_submitted` or `task_started` + partner redirect) that created the pending hold. | `EVT00004599` |
| `transaction_id` | String | No | `NULL` while awaiting validation (no confirmed wallet credit committed yet). | `NULL` |
| `credited_at` | Datetime (UTC) | No | Strictly `NULL` on `reward_pending` (reward has NOT yet been credited). | `NULL` |
| `status` | String (Enum) | Yes | Reward lifecycle status; always `pending` on this event. | `pending` |
| `reversal_reason` | String (Enum) | No | Always `NULL` on `reward_pending`. | `NULL` |
| `correction_note` | String | No | Optional internal hold note (e.g., `"awaiting_3p_postback"`); `NULL` for standard sync/async queues. | `awaiting_3p_postback` |

---

### C3.3 Event 3: `reward_reversed` (`Proposed`)

* **Trigger:** A previously **credited** reward is clawed back in full by the Reward Engine due to a third-party chargeback/reconciliation rejection, verified post-credit duplicate payout, or confirmed rule violation.
* **Validation Rules:**
  * Must reference an existing prior `reward_credited` record (`original_reward_id` / `reward_id`) and generate an offsetting negative/reversal `Wallet Transactions` entry (`WP-D`).
  * `reversal_reason` is **strictly required** from a controlled taxonomy (`third_party_chargeback`, `duplicate_payout_detected`, `post_credit_validation_failed`, `system_error_rollback`, `compliance_invalidation`).
  * Cannot occur on a `reward_pending` record (pending rejections close without credit, rather than reversing a credit).
  * `reward_amount` sign convention must be documented unambiguously: **store positive magnitude (`> 0`) paired with `status = "reversed"`** in the `Rewards` event stream while the Wallet Ledger posts the signed negative delta (`-reward_amount`), OR store signed negative—**chosen standard (`Proposed`): store positive magnitude on `reward_reversed` (`> 0`) and compute Net Rewards via `CASE` on `status`**, ensuring consistency across KPIs (`Reward Reversal Rate`).

| Field | Type | Required | Description | Example |
| :--- | :--- | :--- | :--- | :--- |
| `event_id` | String | Yes | Globally unique telemetry event identifier for ingestion deduplication. | `EVT00005120` |
| `event_timestamp` | Datetime (UTC) | Yes | ISO-8601 UTC timestamp when the reversal was executed. | `2026-12-01T09:14:44Z` |
| `reward_id` | String | Yes | Unique identifier for this reversal event record (or paired with `original_reward_id` referencing the credited row). | `REW0000991` |
| `original_reward_id` | String | Yes | Foreign key pointing directly to the prior `reward_credited.reward_id` being clawed back. | `REW0000841` |
| `user_id` | String | Yes | Stable VELOOP user identifier (`Users.user_id`) whose balance is debited by the reversal. | `VLUSR000138` |
| `task_id` | String | Conditional | Original `Tasks.task_id` associated with the reversed reward. | `TASK0039` |
| `activity_id` | String | Conditional | Original `Task Activity.activity_id` transitioned to `reward_reversed`. | `ACT0000003` |
| `reward_amount` | Decimal(18,4) | Yes | Positive magnitude (`> 0`) of reward units reversed (offsetting the original credit in full). | `25.0000` |
| `reward_unit` | String (Enum) | Yes | Reward currency/unit matching the original `reward_credited` unit (`VE`, `XP`, `Gem`, `Token`, `Spin`). | `VE` |
| `reward_type` | String (Enum) | Yes | Reward type matching the original credited record (`ad_reward`, `survey_reward`, etc.). | `ad_reward` |
| `trigger_event_id` | String | Yes | `event_id` or batch reconciliation job ID / webhook ID that triggered the reversal. | `EVT00005118` |
| `transaction_id` | String | Yes | New Wallet Ledger reversal `transaction_id` linked via `related_transaction_id` to original credit (`WP-D`). | `TXN00020411` |
| `credited_at` | Datetime (UTC) | Conditional | Original `credited_at` timestamp of `original_reward_id` (or `NULL` with `reversed_at` = `event_timestamp`; preserve original `credited_at` if used for cohort attribution). | `2026-11-30T14:21:02Z` |
| `status` | String (Enum) | Yes | Reward lifecycle status; always `reversed` on this event. | `reversed` |
| `reversal_reason` | String (Enum) | Yes | Controlled reason explaining why the credited reward was taken back. | `third_party_chargeback` |
| `correction_note` | String | No | Optional operational or partner reference note (never contains PII or secrets). | `Partner batch #884 invalidated completion` |

---

### C3.4 Event 4: `reward_corrected` (`Proposed`)

* **Trigger:** An already-credited reward requires a **partial positive or negative amount adjustment** rather than a full cancellation—for example, a partner reported a lower/higher final payout value during settlement, a promotional multiplier failed to apply at initial credit time, or a rounding/currency-tier bug caused an under-credit or over-credit.
* **Validation Rules:**
  * Must reference `original_reward_id` and `trigger_event_id`.
  * `reward_amount` represents the **signed adjustment delta** (`!= 0`; positive `+` for top-up, negative `-` for partial clawback) so summing `reward_credited` + `reward_corrected` yields exact net payout! *(Note: `reward_corrected` is the only reward event permitting negative `reward_amount`.)*
  * `correction_note` is **strictly required** to preserve full financial auditability (`WP-D`).

| Field | Type | Required | Description | Example |
| :--- | :--- | :--- | :--- | :--- |
| `event_id` | String | Yes | Globally unique telemetry event identifier for ingestion deduplication. | `EVT00005302` |
| `event_timestamp` | Datetime (UTC) | Yes | ISO-8601 UTC timestamp when the adjustment was committed. | `2026-12-01T11:05:19Z` |
| `reward_id` | String | Yes | Unique identifier for this adjustment event record. | `REW0001024` |
| `original_reward_id` | String | Yes | Foreign key referencing the original `reward_credited.reward_id` being adjusted. | `REW0000845` |
| `user_id` | String | Yes | Stable VELOOP user identifier (`Users.user_id`). | `VLUSR000509` |
| `task_id` | String | Conditional | Original `Tasks.task_id` if task-related; `NULL` for global/manual promo adjustments. | `TASK0112` |
| `activity_id` | String | Conditional | Original `Task Activity.activity_id` if applicable. | `ACT0000210` |
| `reward_amount` | Decimal(18,4) | Yes | **Signed adjustment delta** (`!= 0`): positive (`+10.0000`) for under-credit top-up, negative (`-10.0000`) for partial over-credit reduction. | `10.0000` |
| `reward_unit` | String (Enum) | Yes | Reward currency/unit matching the original credit (`VE`, `XP`, `Gem`, `Token`, `Spin`). | `VE` |
| `reward_type` | String (Enum) | Yes | Always `correction_adjustment` (or carries original type + `is_correction = true`). | `correction_adjustment` |
| `trigger_event_id` | String | Yes | `event_id` or reconciliation ticket/job ID authorizing the adjustment. | `RECON_JOB_20261201` |
| `transaction_id` | String | Yes | New Wallet Ledger adjustment `transaction_id` linked to original credit (`WP-D`). | `TXN00020890` |
| `credited_at` | Datetime (UTC) | Conditional | Timestamp when the adjustment posted to Wallet Ledger (`event_timestamp` if positive credit posted; `NULL` if negative reduction, paired with `adjusted_at`). | `2026-12-01T11:05:19Z` |
| `status` | String (Enum) | Yes | Reward lifecycle status; always `corrected` on this event. | `corrected` |
| `reversal_reason` | String (Enum) | Conditional | Required if `reward_amount < 0` (partial reduction reason, e.g., `partner_payout_revision`); `NULL` when `reward_amount > 0`. | `NULL` |
| `correction_note` | String | Yes | Mandatory concise audit explanation of the adjustment calculation (non-PII). | `Applied missing 2x weekend mission promo delta` |

### C3.5 Illustrative JSON Payloads & Net Reconciliation Rule (`Proposed`)

```json
// Example 1: reward_credited (Illustrative single-record payload — PROPOSED)
{
  "event_id": "EVT00004512",
  "event_timestamp": "2026-11-30T14:21:02Z",
  "reward_id": "REW0000841",
  "user_id": "VLUSR000138",
  "task_id": "TASK0039",
  "activity_id": "ACT0000003",
  "reward_amount": 25.0000,
  "reward_unit": "VE",
  "reward_type": "ad_reward",
  "trigger_event_id": "EVT00004510",
  "transaction_id": "TXN00019204",
  "credited_at": "2026-11-30T14:21:02Z",
  "status": "credited",
  "reversal_reason": null,
  "correction_note": null,
  "data_environment": "production"
}
```

```sql
-- Proposed Net Credited Reward Calculation (Warehouse Analytical Mart Rule)
-- Strictly excludes 'pending' and 'rejected' rows from spendable reward volume.
SELECT
  user_id,
  reward_unit,
  SUM(CASE WHEN status = 'credited'  THEN reward_amount ELSE 0 END) AS gross_credited_amount,
  SUM(CASE WHEN status = 'reversed'  THEN reward_amount ELSE 0 END) AS reversed_amount,
  SUM(CASE WHEN status = 'corrected' THEN reward_amount ELSE 0 END) AS net_correction_amount,
  SUM(CASE
        WHEN status = 'credited'  THEN reward_amount
        WHEN status = 'reversed'  THEN -reward_amount
        WHEN status = 'corrected' THEN reward_amount
        ELSE 0
      END) AS net_credited_reward_amount,
  SUM(CASE WHEN status = 'pending'   THEN reward_amount ELSE 0 END) AS pending_unsettled_amount
FROM analytics.fct_rewards
WHERE data_environment = 'production'
GROUP BY user_id, reward_unit;
```

---

## C4. Third-Party Dependency Considerations

VELOOP's earning features—particularly **Watch Ads**, **Surveys**, **Offerwalls / App Tasks**, and **External Games**—depend on external partner SDKs, hosted WebViews, redirect flows, and asynchronous callback infrastructure outside VELOOP's direct operational control (`Data_Analyst_01` Section 9 / C4; `GAP-06`; `A005`). Analytics must **never** assume 100% visibility or synchronous truth across external boundaries.

### C4.1 Core Third-Party Failure & Distortion Modes

1. **Tracking Pixel & Client Telemetry Failures**
   * External offerwalls and surveys execute inside partner web pages, mobile WebViews, or third-party SDK containers. Network drops, OS-level privacy/tracking restrictions, aggressive browser ad-blockers, or users force-closing the app right after finishing a partner step routinely prevent client-side tracking pixels and completion beacons from firing.
   * **Analytical Impact:** Understates true partner-side completions if measured solely via client completion events, or creates orphaned `started` sessions classified as `TIMEOUT` / `TRACKING_FAILED` even if an S2S postback later arrives.
2. **Callback (Postback) Delays**
   * While rewarded video ad callbacks typically return within seconds, survey routers, app-install offers, and external game milestone offers often take **minutes, hours, or days** to validate advertiser attribution and dispatch an S2S callback to VELOOP.
   * **Analytical Impact:** Same-day cohort completion rates appear artificially depressed if `pending_validation` (`reward_pending`) records are omitted or misinterpreted as `failed`. Dashboards must separate **Date of Task Start** from **Date of Validation / Credit** and monitor pending backlog aging (`now() - start_time`).
3. **Duplicate Callbacks & Webhook Retries**
   * External partners implement at-least-once webhook delivery: if VELOOP's webhook endpoint takes too long to respond or briefly returns HTTP 5xx, partners automatically retry the identical postback multiple times.
   * **Analytical Impact:** Without strict idempotency keyed on `(provider_name, provider_transaction_id)` and `activity_id`, duplicate S2S callbacks will emit multiple `task_completed` and `reward_credited` events—inflating engagement KPIs and over-crediting user wallets (`GAP-07`).
4. **Partner Reconciliation & Retroactive Chargebacks**
   * External ad networks and offerwall partners perform end-of-month or post-hoc quality audits. Conversions initially approved via S2S callback can later be rejected in partner settlement reports, requiring VELOOP to trigger `reward_reversed` or `reward_corrected`.

### C4.2 Server-to-Server (S2S) vs. Client-Side Tracking Comparison (`Proposed`)

| Dimension | Client-Side Tracking Only (SDK / WebView / Pixel) | Server-to-Server (S2S) Callback + Signed Token (`Recommended`) |
| :--- | :--- | :--- |
| **Trust Boundary** | **Untrusted.** Runs on user device; vulnerable to proxy interception, payload tampering, emulator spoofing, and client clock skew. | **Trusted (when authenticated).** Runs directly between Partner Server and VELOOP Backend over TLS with HMAC/signature/IP verification. |
| **Network & Ad-Blocker Resilience** | Low. Blocked by DNS/ad blockers, background app kills, or offline handoffs. | High. Partner server retries delivery until VELOOP returns HTTP `200 OK`. |
| **Latency Profile** | Immediate UI signal (`0–2s`), but decoupled from true partner payout confirmation. | Variable (`1s` for ads up to hours/days for offers/surveys); requires `reward_pending` state. |
| **Deduplication Control** | Weak; users can replay client API calls across retries or multiple devices. | Strong; backend enforces unique constraint on `(provider_name, provider_transaction_id)` and `activity_id`. |
| **Recommended Analytical Role** | Use **exclusively** for UX funnel visibility (`task_viewed`, `task_opened`, `task_started`, `USER_ABANDONED`, UI duration). | Use as **authoritative trigger** for `validation_status = "passed"`, `task_completed`, and `reward_credited`. |

### C4.3 Mandatory Validation Policy (`Proposed`)

> [!CAUTION]
> **NON-NEGOTIABLE REWARD SECURITY & ANALYTICS PRINCIPLE (`Proposed`):**
> **Never credit a reward based solely on a client signal.**
>
> * For **third-party tasks** (`watch_ad`, `complete_survey`, external offers/games): Client SDK callbacks (`onRewarded`, WebView return URL) may **only** transition UI state to *"Verifying / Pending"* (`status = "pending_validation"`, `reward_pending`) and refresh pending status. Actual `reward_credited` **must wait for a verified S2S postback** (or authenticated server-side partner verification API call) validated via signature/token checks, active `activity_id` lookup, and idempotency lock.
> * For **internal tasks** (`spin`, `daily_check_in`, `tap_earn`, `mission`, `referral_task`): Client sends an *intent/action request* (`spin_started`, claim request, tap batch); **all eligibility rules, RNG generation, cooldown checks, rate validations, and balance increments execute exclusively on VELOOP's backend** before emitting `task_completed` and `reward_credited`.

```text
  [User Device / Client]                 [VELOOP Backend]                 [3P Ad / Survey Partner]
           │                                     │                                   │
           │── 1. task_started ─────────────────►│── Create activity_id + token ────►│
           │◄─ 2. Launch 3P w/ activity_id ──────│                                   │
           │                                     │                                   │
           │── 3. Client finishes UI ───────────►│── Set status='pending_validation' │
           │   (DO NOT CREDIT REWARD HERE!)      │── Emit reward_pending             │
           │                                     │                                   │
           │                                     │◄─ 4. S2S Callback (signed + ──────│
           │                                     │      provider_tx_id + activity_id)│
           │                                     │── Verify HMAC + Idempotency       │
           │                                     │── Set validation_status='passed'  │
           │                                     │── Emit task_completed             │
           │◄─ 5. Push/Poll Updated Balance ─────│── Emit reward_credited + TXN      │
```

### C4.4 Third-Party Data Quality Risks Matrix (`Proposed`)

| Risk ID | Risk Category | Affected Features | Symptom in Raw Telemetry | Analytical & Business Impact | Proposed Mitigation & Verification Owner | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `3P-DQ-01` | **Missing Attribution Key (`click_id` / `activity_id`)** | Surveys, External Offers, Games | S2S callback arrives without matching VELOOP `activity_id`, or lands as `TRACKING_FAILED`. | Valid completions cannot link to `task_started` or `user_id`; unpaid users trigger support tickets (`GAP-12`). | Enforce mandatory `activity_id` pass-through in every outbound partner URL; reject unsigned/unmatched callbacks to Quarantine log (`Backend + Partnerships`). | Proposed |
| `3P-DQ-02` | **Duplicate S2S Webhook Delivery** | Watch Ads, Surveys, Offers | Two or more `task_completed` / `reward_credited` rows share identical `(provider_name, provider_transaction_id)` within seconds. | Inflated completion counts, double-credited wallet liability (`GAP-07`). | Enforce DB unique index on `(provider_name, provider_transaction_id)` and return idempotent `200 OK` on repeats without re-crediting (`Backend`). | Proposed |
| `3P-DQ-03` | **Client-Credited Phantom Rewards** | Watch Ads, Tap & Earn, Games | `reward_credited` appears without corresponding S2S confirmation or server validation record. | High discrepancy between VELOOP payout liability and partner billing statements. | Prohibit client-triggered credit endpoints (`Section C4.3`); require server-side verification gate (`Backend`). | Proposed |
| `3P-DQ-04` | **Silent Partner Downtime / No-Fill** | Watch Ads, Surveys | Sudden drop in `task_started` or spike in `THIRD_PARTY_ERROR` for a single `provider_name`. | Misdiagnosed as VELOOP product drop-off if `provider_name` and `error_code` are omitted (`GAP-06`). | Require `provider_name` on all 3P attempts and alert on `THIRD_PARTY_ERROR` spikes by vendor (`Backend + Analytics`). | Proposed |
| `3P-DQ-05` | **Asynchronous Callback Aging & Orphaned Pending Rows** | Surveys, App/Game Offers | High share of records stuck indefinitely in `pending_validation` (`validation_status = "pending"`). | Distorts Completion Rate and Pending Reward Liability reporting. | Run scheduled `TIMEOUT` sweep at partner SLA boundary and track `Pending Aging` buckets (`0-1h`, `1-24h`, `>24h`) (`Backend + Analytics`). | Proposed |
| `3P-DQ-06` | **Unreconciled Partner Payout Discrepancy** | Surveys, Dynamic-Payout Offers | S2S callback payout differs from catalog `default_reward_amount` or partner monthly invoice triggers chargebacks. | Wallet payout mismatch against partner revenue settlement. | Persist `provider_payout_amount` alongside VELOOP `reward_amount`; emit `reward_corrected` / `reward_reversed` on reconciliation (`Finance + Backend`). | Proposed |
| `3P-DQ-07` | **Clock Skew Between Partner & VELOOP** | All 3P Features | Partner timestamp appears earlier than VELOOP `start_time`, producing negative `duration_seconds`. | Violates `completion_time >= start_time` quality check (`GAP-09`). | Record VELOOP server `received_at` UTC as authoritative `completion_time` / `validated_at`; store partner timestamp separately as `provider_event_time` (`Backend`). | Proposed |

---

## C5. Earning Feature Coverage Matrix

The matrix below maps all seven core VELOOP earning features to their required user actions, system validation controls, reward units, and known analytics gaps (`Data_Coverage_Matrix`, `VELoop_Rewards_Data_01.xlsx`).

| Feature | User Action | System Validation | Reward Type | Analytics Gaps | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Watch Ad** | Views ad unit availability, taps "Watch Ad" (`task_started`), and watches rewarded video ad to end (`ad_completed`). | Client SDK reports ad finish, **followed by mandatory 3P Ad Network S2S callback verification**, daily/hourly ad-cap check, and `activity_id` idempotency check prior to credit. | `VE`, `XP` (`ad_reward`) | No confirmed 3P S2S callback error taxonomy (`A005`, `GAP-06`); risk of client-only crediting if S2S isn't enforced; pre-start no-fill vs post-start `THIRD_PARTY_ERROR` currently unseparated. | Proposed |
| **Daily Reward** | Opens Daily Reward panel (`task_viewed`), taps "Claim" (`task_started` / `daily_reward_claimed`) once per day to collect progressive streak reward. | Backend validates user eligibility (`max 1 claim per UTC calendar day`), checks continuity of previous claim date for streak increment/reset, and locks claim atomically. | `VE`, `XP`, `Spin` (`daily_bonus`, `streak_bonus`) | Simulated behavioral audit showed `streak_broken` logged with `status='Success'`, conflating positive claim with broken streak (`Data_Coverage_Matrix`); timezone vs UTC day boundary rules unconfirmed (`To Be Verified`). | Proposed |
| **Spin** | Opens Spin the Wheel, spends spin ticket/entitlement (`spin_started`), and triggers wheel spin animation. | Backend verifies spin balance (`>= 1` spin available), debits spin entitlement atomically, executes **server-side RNG** prize selection, and credits prize (`spin_completed` + `reward_credited`). | `VE`, `XP`, `Gem`, `Token`, `Spin` (`spin_prize`) | Prize probability/payout configuration table not supplied in current data pack; `spin_cost_unit` / `spin_cost_amount` (free vs paid/earned spin) missing from basic task table. | Proposed |
| **Tap & Earn** | Performs repeated tap actions or session tap bursts within the Tap & Earn module. | Client batches tap counts locally and submits periodic sync packets; backend enforces per-second/per-session rate limits, energy/cap balance, and human-timing plausibility before crediting (`tap_completed`). | `VE`, `XP` (`tap_reward`) | Completely absent from `05_Task_Activity` in simulated behavior workbook (only coarse feature events exist); no documented batch-aggregation interval or rate-limit payload schema (`Data_Coverage_Matrix`). | Proposed |
| **Mission** | Views mission criteria, opts in or begins qualifying actions (`mission_started`), completes all sub-steps, and triggers/receives completion (`mission_completed`). | Backend evaluates multi-event completion rules across qualifying activities (`COUNT` / `SUM` thresholds), verifies mission window active, and enforces once-per-cycle idempotency (`(user_id, mission_id, cycle_id)`). | `VE`, `XP`, `Gem`, `Badge` (`mission_bonus`) | Simulated `06_Milestones` table initially contained mismatched `source_event` mappings before remediation; step-level mission progress tracking (`mission_progress_updated`) not yet modeled separately from final completion. | Proposed |
| **Referral Task** | Shares referral link/code (`referral_created`); invitee signs up (`referral_registered`) and completes qualifying earning/activation requirement (`referral_activated`). | Backend verifies distinct `referring_user_id != referred_user_id`, confirms device/account uniqueness and qualifying activation rule (`A004`), then unlocks referral payout (`referral_converted`). | `VE`, `Gem`, `Token`, `XP` (`referral_bonus`) | **Critical (`GAP-04`):** Current simulated Users file contains only static `referral_code` and `acquisition_source`; no `Referrals` funnel table or agreed activation threshold (`A004`) exists to link referrer to referee. | Proposed |
| **Survey** | Browses survey wall (`task_viewed`), selects survey (`task_opened`), starts external router (`task_started`), and completes questionnaire or exits via screen-out. | External Survey Router sends signed S2S postback (`status = complete` vs `screenout` / `quota_full`); VELOOP validates HMAC signature, `activity_id`, and payout tier before moving `reward_pending` → `reward_credited`. | `VE`, `Gem`, `Token` (`survey_reward`) | Partner failure/screen-out code mapping unconfirmed (`A005`); high `reward_pending` delay and partial/disputed survey payout adjustments (`reward_corrected`) not yet supported in existing simulated schemas (`GAP-03`, `GAP-06`). | Proposed |

### Feature-Specific Instrumentation Notes (`Proposed`)
* **Tap & Earn Telemetry Volume Control:** Never emit one analytics event per individual screen tap. Emit `tap_session_started`, periodic or exit-time `tap_batch_submitted` (carrying `tap_count` and `session_id`), and `reward_credited` per validated server sync batch.
* **Daily Reward Semantic Clarity:** Use `daily_reward_claimed` strictly for successful daily claims and `streak_updated` (with explicit `streak_action` enum: `incremented` | `maintained` | `broken`) for streak changes, eliminating the simulated audit ambiguity where broken streaks carried `status = 'success'`.
* **Spin Net Economics:** Track both **spin cost** (e.g., `1 Spin` debited) and **spin prize** (`reward_credited`) linked by `spin_id` / `activity_id` so analysts can compute net unit yield per spin.

---

## C6. Data Quality Considerations

Reliable earning and reward analytics depend on proactive prevention at ingestion and transformation (`WP-L` 6-layer pipeline controls) rather than manual spreadsheet cleanup. In the workspace audit (`10_Event_Data_Quality_Audit`, `Users_Messy_Audit`), defects such as duplicate `event_id`s (`EVQ-001`), casing inconsistencies (`missions` vs `Missions`), trailing whitespace (`'success '`), malformed dates, and impossible aggregate counts (`completed > total`) were directly observed in the simulated QA inputs (`GAP-07`, `GAP-08`, `GAP-09`).

### C6.1 Duplicate Task Completion Detection

Duplicate completions corrupt both engagement KPIs (inflating Completion Rate > 100%) and financial ledgers (double-paying rewards). VELOOP must enforce **three complementary layers of duplicate detection** (`Proposed`):

| Layer | Detection Key / Mechanism | What It Catches | Action Taken |
| :--- | :--- | :--- | :--- |
| **1. Event-Level Idempotency (Ingestion Gateway)** | Unique `event_id` (UUIDv4 / `EVT########`) within rolling ingestion deduplication store + warehouse merge key. | Network SDK retries, Kafka/webhook at-least-once redelivery, identical client payload bursts (`EVQ-001`). | Drop duplicate telemetry from fact metrics while incrementing `duplicate_event_dropped_count` monitoring counter. |
| **2. Attempt-Level Idempotency (Backend & Reward Engine)** | Unique DB constraint on `(activity_id, terminal_outcome)` and `(provider_name, provider_transaction_id)` on `Task Activity` and `Rewards`. | User double-tapping "Claim", 3P partner retrying S2S postback after timeout, race conditions between concurrent workers. | Lock first committed transaction (`reward_credited`); reject subsequent attempts with `DUPLICATE_DETECTED` and return HTTP `200 OK` (idempotent) to partner webhook without re-crediting. |
| **3. Business-Rule Uniqueness (Domain Logic)** | Composite uniqueness on `(user_id, task_id)` for one-time tasks, `(user_id, mission_id, cycle_id)` for missions, and `(user_id, utc_claim_date)` for `daily_check_in`. | Users attempting to replay one-time onboarding tasks, repeat daily check-in within the same UTC day, or claim the same badge twice. | Block execution prior to Reward Engine, emit `task_failed` with `error_code = "DUPLICATE_DETECTED"`, and preserve original valid record. |

### C6.2 Time-Window Based Deduplication (`Proposed`)

Not all duplicate submissions share the exact same `event_id` or `activity_id`—for example, a user rapidly tapping a button twice may generate two distinct `event_id`s 300ms apart, or a client bug may re-initialize `task_started` immediately after completion. Time-window deduplication handles these edge cases cleanly:

| Window Scope (`Proposed`) | Applies To | Window Length (`Proposed / Configurable`) | Deduplication Rule & Warehouse SQL Pattern |
| :--- | :--- | :--- | :--- |
| **Client Double-Tap / Debounce Window** | `task_started`, `spin_started`, `daily_reward_claimed` | `[Configurable: e.g., 2–5 seconds]` per `(user_id, task_id)` | Client disables CTA on first tap; Backend rejects second request for same `(user_id, task_id)` within debounce window as `DUPLICATE_DETECTED`. |
| **Task Cooldown / Repeatability Window** | `daily_check_in`, cooldown-gated `watch_ad`, recurring `mission` | Feature-specific (e.g., `1 UTC Calendar Day` for `daily_check_in`; `[Configurable Cooldown]` for ads/taps) | Enforce server-side `last_credited_at` check before issuing new `activity_id` or crediting reward. |
| **Ingestion Late-Arrival Deduplication Window** | Raw → Silver ETL / Streaming Pipeline (`event_id`) | `[Configurable: e.g., 7–30 days]` lookback window on `event_id` | Partitioned `MERGE` / `QUALIFY ROW_NUMBER() OVER (PARTITION BY event_id ORDER BY ingested_at ASC) = 1` keeps first valid event and quarantines duplicates. |
| **3P S2S Callback Replay Window** | `watch_ad`, `complete_survey`, external offers | Indefinite / lifetime per `(provider_name, provider_transaction_id)` | External transaction IDs must never expire out of deduplication memory while the offer remains reconcilable; persist in indexed lookup store. |

```sql
-- Proposed Silver-Layer Time-Window Deduplication Example (Analytical Transformation)
-- Removes identical event_id replays and rapid-fire same-(user_id, task_id) duplicate completions
-- within a configurable window (e.g., 5 seconds) when not governed by distinct valid attempts.
WITH dedup_by_event AS (
  SELECT *,
         ROW_NUMBER() OVER (
           PARTITION BY event_id
           ORDER BY ingested_at ASC
         ) AS rn_event
  FROM raw.task_events
  WHERE data_environment = 'production'
),
window_checked AS (
  SELECT *,
         LAG(completion_time) OVER (
           PARTITION BY user_id, task_id, status
           ORDER BY completion_time ASC
         ) AS prev_completion_time
  FROM dedup_by_event
  WHERE rn_event = 1
    AND status IN ('completed', 'reward_credited')
)
SELECT *,
       CASE
         WHEN prev_completion_time IS NOT NULL
          AND TIMESTAMP_DIFF(completion_time, prev_completion_time, SECOND) < 5
         THEN TRUE
         ELSE FALSE
       END AS dq_time_window_duplicate_flag
FROM window_checked;
```

### C6.3 Anomaly Detection Flags (`Proposed` — Non-Confidential Analytical Quality Checks)

> [!IMPORTANT]
> **Compliance with Integrity Rule 4:** VELOOP does **not** expose or invent confidential anti-fraud security thresholds in this analytics specification. The flags below are **analytical data-quality and operational review indicators** using explicit `[Configurable Parameter]` thresholds to be calibrated by Engineering, Product, and Operations against live production baselines.

| Anomaly Flag (`Proposed`) | Detection Logic | Why It Matters Analytically | Recommended Pipeline Action |
| :--- | :--- | :--- | :--- |
| `dq_flag_excessive_daily_completions` | `COUNT(completed/reward_credited tasks per user_id per UTC day) > [Configurable Daily Cap per task_type]` | High daily completion spikes for one `user_id` indicate either automated/bot scripting, broken cooldown enforcement, or client loop bugs inflating DAU/task volume. | Tag user-day rows for Data Quality / Ops review; isolate flagged volume in "Verified vs Flagged" dashboard view; do not silently delete ledger history. |
| `dq_flag_impossible_duration` | `duration_seconds < 0` OR `completion_time < start_time` OR (`task_type = 'watch_ad'` AND `duration_seconds < [Min Configured Ad Media Duration]`) | Negative durations indicate clock skew or logging bugs (`GAP-09`); sub-minimum durations indicate skipped video/validation bypass. | Reject `duration_seconds < 0` at ingestion/Silver validation; route sub-minimum durations to `VALIDATION_FAILED` investigation. |
| `dq_flag_burst_velocity` | Same `user_id` records `> [Configurable N]` distinct `task_started` or `tap_batch_submitted` events within `[Configurable T seconds]` across overlapping timestamps. | Concurrent overlapping task completions by a single human user are typically physically impossible (e.g., completing two 30s ads in parallel within 10s). | Mark attempts with `dq_flag_burst_velocity = TRUE`; alert Engineering if caused by client retry storm. |
| `dq_flag_high_reversal_ratio` | `COUNT(reward_reversed) / COUNT(reward_credited) > [Configurable Alert Threshold]` grouped by `provider_name`, `task_id`, or `user_id`. | Sudden spike in reversals signals a broken third-party integration, invalid offer configuration, or concentrated abuse pocket. | Trigger Product/Partnerships alert on `provider_name` or `task_id`; surface Net vs Gross discrepancy on Rewards Dashboard (`WP-M`). |
| `dq_flag_reward_without_task_link` | `reward_credited` exists with `task_type` requiring an attempt, yet `activity_id` is `NULL` or orphaned from `Task Activity`. | Breaks end-to-end funnel conversion (`Start → Reward`) and creates unreconciled financial credits (`GAP-03`). | Enforce foreign-key check in `WP-L` Transformation Layer; block release of orphan credits to executive KPIs until reconciled. |
| `dq_flag_completion_gt_starts` | Daily/cohort aggregate shows `completed_count > started_count` for a `user_id` or `task_id` (`GAP-09` observed in WB2 prior to deterministic rebuild). | Proves missing `task_started` telemetry or broken summary aggregation pipeline. | Enforce atomic event-derived tables (`04_Daily_Activity` rebuilt strictly from `05_Task_Activity`) and fail dbt/SQL build test if `completed > started`. |

### C6.4 Additional Structural Quality Controls (`WP-L` Alignment)

1. **Canonical Enum & Whitespace Normalization (`GAP-08`):** Trim leading/trailing spaces and enforce exact case enums at the API ingestion schema validator (`task_type`, `status`, `validation_status`, `reward_unit`, `error_code`, `platform`). Reject malformed values to a Dead-Letter Queue rather than polluting analytics tables with `'success '` or mixed-case `'missions'`.
2. **Environment Isolation (`GAP-11`):** Every table (`Task Activity`, `Rewards`, `Feature Events`) must carry a non-null `data_environment` column (`production` | `staging` | `qa` | `simulated`). All production BI queries and KPI views must filter `WHERE data_environment = 'production'`.
3. **Referential Integrity Enforcement (`WP-H` / `WP-J`):** Validate `user_id` against `Users`, `task_id` against `Tasks`, `activity_id` across `Task Activity` ↔ `Rewards`, and `transaction_id` across `Rewards` ↔ `Wallet Transactions`.
4. **No PII in Earning Telemetry (`GAP-10`):** Task and reward events must **never** include email, full name, phone number, raw IP address, authentication tokens, or payment credentials—use pseudonymous `user_id`, `session_id`, and `platform` only.

---

## C7. Core Earning & Reward KPIs (Cross-Reference to WP-I)

All KPIs below rely strictly on the WP-C fields and events defined above. Consistent with VELOOP Integrity Rules (`Data_Analyst_01` Section 15 / Section 30), **no fictional numeric targets are included**.

| KPI Name | Exact Formula (`Proposed`) | Required Fields / Events | Interpretation & Caution | Status |
| :--- | :--- | :--- | :--- | :--- |
| **Task Discovery-to-Start Rate** | `COUNT(DISTINCT started.activity_id) / COUNT(DISTINCT task_viewed.event_id)` *(or session-deduped views)* | `task_viewed`, `task_started`, `task_id`, `session_id` | Measures attractiveness & UI discoverability of task cards; must deduplicate repeated viewport scrolls within one session. | Proposed |
| **Task Completion Rate** | `COUNT(DISTINCT activity_id WHERE status IN ('completed','validated','reward_credited')) / COUNT(DISTINCT activity_id WHERE status IS NOT NULL)` | `activity_id`, `status`, `start_time` | Denominator is all started attempts (`Start`); excludes pre-start `task_viewed` / `task_opened`. Always slice by `task_type` and `provider_name`. | Proposed |
| **Task Failure & Abandonment Mix** | `COUNT(DISTINCT activity_id WHERE error_code = X) / COUNT(DISTINCT started activity_id)` | `activity_id`, `status`, `error_code` | Separates user drop-off (`USER_ABANDONED`) from VELOOP bugs (`SYSTEM_ERROR`) and partner issues (`THIRD_PARTY_ERROR`, `TRACKING_FAILED`). | Proposed |
| **Pending Validation Backlog & Aging** | `COUNT(DISTINCT reward_id WHERE status = 'pending')` & `PERCENTILE_CONT(0.95)(now() - event_timestamp)` | `reward_pending`, `reward_id`, `status`, `event_timestamp` | Tracks unsettled 3P obligations; aging past partner SLA flags broken callbacks or stuck review queues. | Proposed |
| **Gross vs. Net Credited Reward Volume** | `Gross = SUM(reward_amount WHERE status = 'credited')`; `Net = Gross - SUM(reversed) + SUM(corrected)` | `reward_credited`, `reward_reversed`, `reward_corrected`, `reward_unit`, `reward_amount` | **Always group by `reward_unit`** (`VE`, `XP`, `Gem`, `Token`, `Spin`)—never sum across dissimilar currency units! | Proposed |
| **Reward Reversal Rate** | `COUNT(DISTINCT original_reward_id WHERE status = 'reversed') / COUNT(DISTINCT reward_id WHERE status = 'credited')` | `reward_credited`, `reward_reversed`, `original_reward_id` | Primary indicator of post-credit quality/partner chargeback health; monitor both count ratio and unit-volume ratio. | Proposed |
| **Validation-to-Credit Conversion Rate** | `COUNT(DISTINCT reward_id WHERE status = 'credited') / COUNT(DISTINCT activity_id WHERE status IN ('completed','pending_validation','validated','reward_credited'))` | `Task Activity`, `Rewards`, `activity_id`, `status` | Directly exposes leakage between `activity_occurred` and `reward_actually_credited`. | Proposed |

---

## C8. Engineering Acceptance Tests (`WP-N` Handoff Readiness)

Before declaring WP-C telemetry production-ready, Engineering and QA should pass the following testable verification scenarios (`Data_Analyst_01` Section 20):

1. **AT-C01 — Full Lifecycle Correlation:** Given a user views, opens, starts, and completes an internal task, `task_viewed`, `task_opened`, `task_started`, `task_completed`, and `reward_credited` share valid `user_id`, `task_id`, `session_id`, and `activity_id` (on execution/reward events), with `start_time <= completion_time <= credited_at`.
2. **AT-C02 — Client-Signal Rejection for 3P Tasks:** Given an external `watch_ad` or `complete_survey` flow receives only a client completion signal without an authenticated S2S callback, the Reward Engine **must NOT** emit `reward_credited` and **must** hold the record in `pending_validation` / `reward_pending` with `credited_at = NULL`.
3. **AT-C03 — Webhook Retry Idempotency:** Given an external partner replays an identical S2S postback with the same `provider_transaction_id` three times, exactly **one** `task_completed` and **one** `reward_credited` (and one Wallet `transaction_id`) are committed; subsequent retries log `DUPLICATE_DETECTED` and return HTTP `200 OK` without modifying balances.
4. **AT-C04 — Voluntary Exit vs. Error Classification:** Given a user taps "Watch Ad" (`task_started`) and closes the ad prior to completion threshold, `task_failed` fires with `status = "abandoned"`, `error_code = "USER_ABANDONED"`, `completion_time = NULL`, and `reward_credited` does not fire.
5. **AT-C05 — Reward Reversal Linkage:** Given a previously credited reward (`REW0000841`) is clawed back via partner chargeback, `reward_reversed` fires with `original_reward_id = "REW0000841"`, non-null `reversal_reason = "third_party_chargeback"`, a valid negative offsetting Wallet `transaction_id`, and `Task Activity.status` updates to `reward_reversed`.
6. **AT-C06 — Reward Correction Audit Trail:** Given a credited reward requires a `+10 VE` promo delta, `reward_corrected` fires with `original_reward_id`, `reward_amount = 10.0000`, non-null `correction_note`, and linked Wallet `transaction_id`; net SQL reconciliation equals original credit `+ 10 VE`.
7. **AT-C07 — Strict Enum & Environment Isolation:** Given an incoming event contains `status = "success "` (trailing space) or missing `data_environment`, the ingestion validator rejects the payload to the DQ Quarantine table before it enters analytical tables.

---

## C9. Source, Assumption & Verification Register (WP-C Extract)

| Register ID | Item / Unknown | Classification | Source Reference | Risk | Verification Owner | Required Action Before Production Lock |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `S001 / S002` | Simulated workbooks contain synthetic user & behavioral task records (`05_Task_Activity`) used strictly for schema & DQ blueprint testing. | **Confirmed (Simulated Only)** | `VELoop_Rewards_Data_01.xlsx`, `VELOOP_Simulated_User_Behavior_1000.xlsx` | Low | Data Analyst | Never cite simulated counts as live VELOOP stats; replace cleanly with governed `data_environment = 'production'` feeds at launch. |
| `A003` | Are `Tasks`, `Rewards`, and `Wallet Transactions` tables currently deployed in VELOOP production DB? | **To Be Verified** | `Assumption_Verification_Reg` (`data.json`) | Critical | Product / Backend | Backend Engineering to confirm existing table schemas and close `GAP-03`. |
| `A004` | What exact qualifying milestone defines `referral_task` / `referral_activated` vs `referral_converted`? | **To Be Verified** | `Assumption_Verification_Reg` (`WP-E`) | High | Product / Growth | Product & Growth to sign off on activation rule prior to `referral_task` payout instrumentation. |
| `A005` | Which external ad, survey, and offerwall partners support signed S2S postbacks, failure codes, and chargeback webhooks? | **To Be Verified** | `Assumption_Verification_Reg` (`WP-C4`) | High | Backend / Partnerships | Audit each partner's webhook payload contract and SLA timeout window. |
| `A-WPC-01` | Exact UTC calendar reset boundary (global UTC vs user-local timezone) for `daily_check_in` and daily streak calculation. | **To Be Verified** | WP-C Section C1.2 & C5 | High | Product / Backend | Confirm UTC vs localized day boundary so `DUPLICATE_DETECTED` and streak resets match user UI expectations. |
| `A-WPC-02` | Exact client batching cadence and server rate-limit thresholds for `tap_earn` sync packets. | **To Be Verified** | WP-C Section C1.2 & C5 | Medium | Mobile / Backend | Define `tap_batch_submitted` sync interval without exposing confidential anti-abuse thresholds. |
| `A-WPC-03` | Configurable SLA expiration durations (`TIMEOUT` sweep thresholds) per `task_type` and external partner. | **To Be Verified** | WP-C Section C1.4 & C2.2 | Medium | Backend / Ops | Configure per-partner `pending_validation` expiry timers and late-arrival reconciliation handling. |
