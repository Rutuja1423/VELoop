# VELOOP Rewards — Work Package H: Logical Data Model & ER Diagram

> PROPOSED analytical model — requires engineering verification

**Document Status:** Proposed Blueprint (Analytical Architecture)  
**Project:** VELOOP Rewards — Data Analyst Internship (Task 01, Work Package H)  
**Target Audience:** Backend Engineering, Data Engineering, Analytics Engineering, Product Management  
**Cross-Referenced Artifacts:**
- [README.md](file:///C:/projects/Veloop/README.md) — Project overview and integrity policy
- [VELoop_Rewards_Data_01.xlsx](file:///C:/projects/Veloop/VELoop_Rewards_Data_01.xlsx) — `Data_Dictionary` (88 fields), `Event_Tracking_Plan` (32 events), `KPI_Catalogue` (34 KPIs), `Assumption_Verification_Reg`
- [VELOOP_Simulated_User_Behavior_1000.xlsx](file:///C:/projects/Veloop/VELOOP_Simulated_User_Behavior_1000.xlsx) — `01_Users_1000` through `08_Data_Dictionary` (85 behavioral fields)

> [!IMPORTANT]
> **Mandatory Data Authenticity & Schema Verification Notice**  
> 1. All datasets supplied in the workspace (`VELoop_Rewards_Data_01.xlsx` and `VELOOP_Simulated_User_Behavior_1000.xlsx`) are **fictional/simulated** test artifacts labeled `SIMULATED — NOT ACTUAL VELOOP DATA`.  
> 2. Record counts cited from those workbooks or from Section 28 of the Task 01 brief describe **simulated working-pack baselines only**, never actual VELOOP users, earnings, payouts, or production volume.  
> 3. Entities and foreign keys marked `PROPOSED` represent recommended analytical structure and **have not yet been verified against VELOOP production database schemas**. Engineering sign-off is required before production DDL implementation.

---

## H1. Entity Inventory & Primary Keys

The VELOOP Rewards logical data model is organized into **15 core entities** spanning five functional domains:
1. **Identity & Telemetry:** `Users`, `Sessions`, `Feature_Events`
2. **Earning & Task Execution:** `Tasks`, `Task_Activity`
3. **Financial Ledger & Payouts:** `Rewards`, `Wallet_Transactions`, `Withdrawals`
4. **Growth & Attribution:** `Referrals`
5. **Gamification & Progression:** `Missions`, `Mission_Activity`, `Badges`, `User_Badges`, `Levels`, `XP_Activity`

### H1.1 Core Entity Inventory Table

| # | Entity Name | Primary Key | PK Type & Identifier Pattern | Domain | Description | Approximate Record Scale *(Simulated Baseline / Production Ratio — Not Actual VELOOP Stats)* |
| :- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `Users` | `user_id` | `VARCHAR(36)` (Prod UUIDv4/v7) / `VLUSR######` (Sim) | Identity | Master account entity storing stable identity, registration metadata, acquisition attribution, device/platform profile, lifecycle status, and current progression state. | **Sim WB1/WB2:** `1,000` users per cohort *(distinct cohorts)*<br>**PDF Sec 28 Pack:** `~1,000`<br>**Prod Ratio:** `1x` base user population (`10k–1M+` at scale) |
| 2 | `Sessions` | `session_id` | `VARCHAR(36)` (Prod UUID) / `SESS#######` (Sim) | Identity & Telemetry | Continuous authenticated or tracked visit window grouping user telemetry events, entry/exit features, device context, and session duration. | **Sim WB2:** `7,913` sessions (`~7.91` / user)<br>**Prod Ratio:** `~5x–30x` active user count per month |
| 3 | `Tasks` | `task_id` | `VARCHAR(36)` (Prod UUID) / `TASK####` (Sim) | Earning Catalog | Reference catalog defining available earning tasks/offers (Watch Ads, Surveys, App Tasks, CAPTCHAs, Games, Social, Promotional), partner/provider, default reward unit/amount, and active status. | **Sim WB2 ref:** `~75–100` task definitions<br>**Prod Ratio:** Low-churn slowly changing catalog (`100s–10,000s` rows over time) |
| 4 | `Task_Activity` | `activity_id` | `VARCHAR(36)` (Prod UUID) / `ACT#######` (Sim) | Earning Execution | Transactional log capturing every individual user attempt at a `Tasks` catalog item—from view/start through completion, abandonment, failure, and validation outcome. | **Sim WB2:** `9,846` attempts (`~9.85` / user)<br>**PDF Sec 28 Pack:** `~6,000`<br>**Prod Ratio:** `~5x–50x` user count |
| 5 | `Rewards` | `reward_id` | `VARCHAR(36)` (Prod UUID) / `REW#######` (Sim) | Financial & Rewards | Authoritative reward-grant entity separating *task/activity completion* from *actual financial/unit credit* (`Pending`, `Credited`, `Reversed`, `Corrected`) across units (`VEs`, `Gems`, `Tokens`, `Spins`). | **PDF Sec 28 Pack:** `~5,000` (`~5.0` / user)<br>**Prod Ratio:** `~0.5x–0.9x` of completed `Task_Activity` + non-task reward triggers |
| 6 | `Wallet_Transactions` | `transaction_id` | `VARCHAR(36)` (Prod UUID) / `TXN#######` (Sim) | Financial Ledger | Append-only immutable ledger recording every balance movement (`reward_credit`, `redemption`, `exchange`, `reversal`, `adjustment`) per user and currency unit (`VEs`, `Gems`, `Tokens`, `Spins`). | **PDF Sec 28 Pack:** `~3,500` (`~3.5` / user)<br>**Prod Ratio:** `>= 1x` credited `Rewards` + `Withdrawals` + exchanges + reversals |
| 7 | `Withdrawals` | `withdrawal_id` | `VARCHAR(36)` (Prod UUID) / `WDR#######` (Sim) | Payout Operations | Payout request entity tracking user-initiated redemptions from `Requested` through `Processing` to terminal states (`Completed`, `Rejected`, `Reversed`) without storing raw payment credentials. | **PDF Sec 28 Pack:** `~1,200` (`~1.2` / user)<br>**Prod Ratio:** `~0.1x–0.5x` of transacting users per cycle |
| 8 | `Referrals` | `referral_id` | `VARCHAR(36)` (Prod UUID) / `REF#######` (Sim) | Growth & Attribution | Referral invitation and conversion funnel entity linking a `referring_user_id` to a `referred_user_id` across `Created -> Registered -> Activated -> Converted` (or `Expired`/`Rejected`). | **PDF Sec 28 Pack:** `~900`<br>**Prod Ratio:** `~0.2x–2.0x` active user count depending on invite virality |
| 9 | `Feature_Events` | `event_id` | `VARCHAR(36)` (Prod UUID) / `EVT########` (Sim) | Telemetry Stream | High-volume behavioral event log capturing standardized `object_action` interactions across all 15+ VELOOP features (e.g., `task_viewed`, `daily_reward_claimed`, `spin_started`, `wallet_transaction_created`). | **Sim WB2:** `35,704` events (`~35.7` / user)<br>**PDF Sec 28 Pack:** `~12,000`<br>**Prod Ratio:** Highest-volume entity (`~5x–20x` `Sessions` count) |
| 10 | `Missions` | `mission_id` | `VARCHAR(36)` (Prod UUID) / `MIS####` (Sim) | Gamification Catalog | Reference catalog defining multi-step or goal-based engagement missions (daily, weekly, onboarding, seasonal), target thresholds, status, and configured reward rules. | **Catalog Scale:** `~20–200` active/historical mission definitions (`Slowly Changing Dimension`) |
| 11 | `Mission_Activity` | `mission_activity_id` | `VARCHAR(36)` (Prod UUID) / `MACT#######` (Sim) | Gamification Junction | Associative/transactional entity tracking each user's enrollment, progress, and completion state for a specific `Missions` instance (supports repeatable daily/weekly cycles). | **Sim WB2 ref:** `~2,780` mission events across `771` users<br>**Prod Ratio:** `~2x–15x` active user count |
| 12 | `Badges` | `badge_id` | `VARCHAR(36)` (Prod UUID) / `BDG####` (Sim) | Gamification Catalog | Reference catalog of achievement badges (streak milestones, referral tiers, task mastery, early adopter), badge type/category, and unlock rule metadata. | **Catalog Scale:** `~20–150` badge definitions (`Reference Dimension`) |
| 13 | `User_Badges` | `user_badge_id` | `VARCHAR(36)` (Prod UUID) / `UBDG#######` (Sim) | Gamification Junction | Associative award table recording each badge earned by a user, exact `earned_at` timestamp, and awarding trigger/context. | **Sim WB2 ref:** `506` users with badge success events<br>**Prod Ratio:** `~1x–10x` active user count |
| 14 | `Levels` | `level_id` | `VARCHAR(36)` (Prod UUID) / `LVL###` (Sim) | Gamification Catalog | Reference progression table defining ordered VELOOP user levels (`level_number`), display tier names, minimum cumulative XP thresholds (`min_xp_required`), and tier perks. | **Catalog Scale:** `~10–100` level definitions (`Static / Low-Churn Reference`) |
| 15 | `XP_Activity` | `xp_activity_id` | `VARCHAR(36)` (Prod UUID) / `XPA#######` (Sim) | Gamification Ledger | Append-only experience point (`XP`) ledger tracking every positive or corrective XP delta by `source_type` (task, streak, daily reward, mission, badge, referral) and `occurred_at`. | **Sim WB2 ref:** Derived across `9,895` milestone / XP-flagged events<br>**Prod Ratio:** `~5x–40x` active user count |

### H1.2 Primary Key & Identifier Engineering Standards (`PROPOSED`)

1. **Production UUID Strategy vs. Simulated Prefixed IDs:**
   - In the simulated working packs, human-readable prefixed IDs (`VLUSR000001`, `SESS0000001`, `ACT0000001`, `EVT00000001`) are used for QA readability.
   - For production implementation, **UUIDv7** (time-ordered 128-bit UUID stored as `UUID` native type or `VARCHAR(36)`) is recommended over random UUIDv4 for high-volume append tables (`Feature_Events`, `Task_Activity`, `Wallet_Transactions`, `XP_Activity`) to avoid B-tree index page fragmentation while preserving global uniqueness and idempotency.
2. **Immutability & Non-Reuse:**
   - Primary keys must never be reassigned or recycled after account deletion, reversal, or deduplication.
   - `Users.user_id` must be decoupled from mutable PII (`email`, `username`, `phone`). Never use `email` as a natural primary key.
3. **Environment Isolation Attribute (`data_environment`):**
   - Per VELOOP Integrity Rule 12, `Users` and downstream mart tables should carry `data_environment` (`'PRODUCTION'` vs `'SIMULATED — NOT ACTUAL VELOOP DATA'`) or reside in physically isolated schemas (`prod_analytics` vs `sim_qa`) so simulated rows can never contaminate production KPIs.

---

## H2. Foreign Key Relationships

Every foreign key below links a **Child Entity** (holding the FK column) to a **Parent Entity** (holding the referenced PK). Cardinality is expressed in `Parent : Child` notation from the parent entity to the child entity.

### H2.1 Core Foreign Key Matrix (19 Mandatory Analytical Links)

| # | Child Entity | FK Field | References | Parent Entity | PK Field | Cardinality (Parent : Child) | Nullability (Child FK) | Notes / Engineering Rule |
| :- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `Sessions` | `user_id` | `→` | `Users` | `user_id` | `1 : N` | `NOT NULL` | Every tracked session belongs to one registered user. Pre-auth anonymous landing visits (if tracked later) must map either to a separate `anonymous_visits` table or use a pre-auth `anonymous_id` until `user_id` resolves. |
| 2 | `Task_Activity` | `user_id` | `→` | `Users` | `user_id` | `1 : N` | `NOT NULL` | Identifies the user attempting the task; mandatory for user retention, cohort LTV, and task completion rate. |
| 3 | `Task_Activity` | `task_id` | `→` | `Tasks` | `task_id` | `1 : N` | `NOT NULL` | Links each attempt to its catalog definition (`task_type`, `feature`, `provider_name`, `reward_unit`) so historical attempts retain catalog lineage. |
| 4 | `Task_Activity` | `session_id` | `→` | `Sessions` | `session_id` | `1 : N` | `NULLABLE` | Links attempt to the originating session; nullable because asynchronous 3P offerwall/survey callbacks or offline retries may resolve outside an active UI session. |
| 5 | `Rewards` | `user_id` | `→` | `Users` | `user_id` | `1 : N` | `NOT NULL` | Identifies the beneficiary account credited (or debited on reversal). |
| 6 | `Rewards` | `activity_id` | `→` | `Task_Activity` | `activity_id` | `1 : 0..1` *(or `1 : N`)* | `NULLABLE` | Links task-derived rewards to the exact `Task_Activity` attempt. **Nullable** because non-task rewards (`Daily Reward`, `Streak`, `Spin`, `Mission`, `Referral`) do not originate from `Task_Activity`. *(See H3.5 for `1:0..1` vs `1:N` rule.)* |
| 7 | `Wallet_Transactions` | `user_id` | `→` | `Users` | `user_id` | `1 : N` | `NOT NULL` | Identifies the wallet owner; supports multi-currency balances (`VEs`, `Gems`, `Tokens`, `Spins`) scoped by `(user_id, unit)`. |
| 8 | `Wallet_Transactions` | `reward_id` | `→` | `Rewards` | `reward_id` | `1 : 0..1` | `NULLABLE` | Populated when `transaction_type = 'reward_credit'` (or a reward-linked reversal); **`NULL`** for `redemption` (withdrawals), `exchange`, and manual `adjustment` transactions. |
| 9 | `Withdrawals` | `user_id` | `→` | `Users` | `user_id` | `1 : N` | `NOT NULL` | Identifies the user requesting payout; enables payout frequency, eligibility, and per-user withdrawal volume reporting. |
| 10 | `Withdrawals` | `transaction_id` | `→` | `Wallet_Transactions` | `transaction_id` | `1 : 0..1` *(Anchor)* | `NOT NULL` *(or `NULLABLE` if pre-debit)* | Links the withdrawal request to the primary debit/redemption ledger transaction in `Wallet_Transactions`. *(See H3.7 for `N:1` refund/reversal lifecycle handling.)* |
| 11 | `Referrals` | `referring_user_id` | `→` | `Users` | `user_id` | `1 : N` | `NOT NULL` | Identifies the existing user who generated/shared the invite code; one referrer can invite many friends. |
| 12 | `Referrals` | `referred_user_id` | `→` | `Users` | `user_id` | `1 : 0..1` | `NULLABLE` | **`NULL`** while referral status is `Created` (link generated/shared, not yet registered). Once registered, populated and constrained `UNIQUE` + `referred_user_id <> referring_user_id`. |
| 13 | `Feature_Events` | `user_id` | `→` | `Users` | `user_id` | `1 : N` | `NOT NULL` | Every product telemetry event emitted after authentication must carry a valid `user_id`. |
| 14 | `Feature_Events` | `session_id` | `→` | `Sessions` | `session_id` | `1 : N` | `NULLABLE` | Mandatory for client UI interactions (`sequence_number` ordering within session); nullable only for backend-emitted asynchronous webhook/system events (`reward_credited`, `withdrawal_completed`). |
| 15 | `Mission_Activity` | `user_id` | `→` | `Users` | `user_id` | `1 : N` | `NOT NULL` | User side of the `Users ↔ Missions` many-to-many junction table. |
| 16 | `Mission_Activity` | `mission_id` | `→` | `Missions` | `mission_id` | `1 : N` | `NOT NULL` | Mission catalog side of the `Users ↔ Missions` many-to-many junction table. |
| 17 | `User_Badges` | `user_id` | `→` | `Users` | `user_id` | `1 : N` | `NOT NULL` | User side of the `Users ↔ Badges` many-to-many junction table. |
| 18 | `User_Badges` | `badge_id` | `→` | `Badges` | `badge_id` | `1 : N` | `NOT NULL` | Badge catalog side of the `Users ↔ Badges` many-to-many junction table. |
| 19 | `XP_Activity` | `user_id` | `→` | `Users` | `user_id` | `1 : N` | `NOT NULL` | Links every XP gain or adjustment event to the earning user for level progression reconciliation. |

### H2.2 Supplementary Proposed Foreign Keys (`PROPOSED` Extensions)

| # | Child Entity | FK Field | References | Parent Entity | PK Field | Cardinality | Nullability | Notes / Engineering Rule |
| :- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| S1 | `Wallet_Transactions` | `related_transaction_id` | `→` | `Wallet_Transactions` | `transaction_id` | `1 : N` *(Self-FK)* | `NULLABLE` | Confirmed in `Data_Dictionary`: links `reversal` or `adjustment` entries back to the original credit or debit transaction for full ledger auditability. |
| S2 | `Users` | `current_level_id` | `→` | `Levels` | `level_id` | `1 : N` *(Catalog : Users)* | `NOT NULL` *(Default Level 1)* | Connects the `Levels` catalog (`H1 #14`) to `Users` without duplicating level labels; updated atomically when `SUM(xp_amount)` crosses a `Levels.min_xp_required` boundary. |
| S3 | `Rewards` | `mission_activity_id` | `→` | `Mission_Activity` | `mission_activity_id` | `1 : 0..1` | `NULLABLE` | Optional explicit FK (alternative to polymorphic `reference_activity_id`) when a reward is granted specifically by completing a mission. |

---

## H3. Relationship Documentation

This section defines the business semantics, cardinality guarantees, nullability rules, and referential integrity constraints required for engineering implementation.

### H3.1 `Users ↔ Sessions` (`1:N`)
- **Cardinality:** One-to-Many (`1` User has `0..N` Sessions).
- **Business Meaning:** Represents every discrete engagement visit initiated by a registered user. Grouping activity by `session_id` allows VELOOP to compute session duration (`ended_at - started_at`), entry/exit features, events per session, and bounce/depth behavior without heuristic timestamp clustering.
- **Referential Integrity Requirements:**
  - `Sessions.user_id` must reference an existing `Users.user_id` (`ON DELETE RESTRICT`).
  - Orphan sessions (`session.user_id` missing from `Users`) must be rejected or routed to a dead-letter quarantine table during ingestion.
  - Note from WB1/WB2 audit (`Assumption A007`): Engineering must clarify whether `Suspended` or `Pending Verification` accounts are blocked from creating new `Sessions` or if login/session telemetry can still fire prior to enforcement.
- **Nullable or Mandatory:** `Sessions.user_id` is **Mandatory (`NOT NULL`)**.

### H3.2 `Users ↔ Task_Activity` (`1:N`)
- **Cardinality:** One-to-Many (`1` User performs `0..N` Task Activity attempts).
- **Business Meaning:** Captures all earning attempts made by a user over their lifetime—including viewed-only, started, completed, abandoned, failed, and pending-validation attempts. Distinguishes passive browsers from active earners and supports user-level task completion funnel metrics.
- **Referential Integrity Requirements:**
  - `Task_Activity.user_id` must reference `Users.user_id` (`ON DELETE RESTRICT`).
  - Historical task attempts must never be hard-deleted if a user deactivates their account; use account status flags or anonymization if erasure is requested while retaining aggregate audit integrity.
- **Nullable or Mandatory:** `Task_Activity.user_id` is **Mandatory (`NOT NULL`)**.

### H3.3 `Tasks ↔ Task_Activity` (`1:N`)
- **Cardinality:** One-to-Many (`1` Task catalog definition can have `0..N` Task Activity attempts).
- **Business Meaning:** Separates *what a task is* (`Tasks` catalog: `task_type`, `feature`, `provider_name`, `default_reward_amount`, `reward_unit`) from *what a user did* (`Task_Activity` event log). Allows product managers to deactivate tasks (`Tasks.status = 'Inactive'`) or change future payouts without corrupting historical attempt records.
- **Referential Integrity Requirements:**
  - `Task_Activity.task_id` must reference `Tasks.task_id` (`ON DELETE RESTRICT` — tasks with historical attempts must be soft-deprecated via `status`, never deleted).
  - Recommended practice: snapshot `expected_reward_amount` / `reward_unit` onto `Task_Activity` or `Rewards` at start time so catalog edits do not retroactively alter historical expected payouts.
- **Nullable or Mandatory:** `Task_Activity.task_id` is **Mandatory (`NOT NULL`)**.

### H3.4 `Sessions ↔ Task_Activity` (`1:N`)
- **Cardinality:** One-to-Many (`1` Session contains `0..N` Task Activity attempts).
- **Business Meaning:** Ties task discovery and execution back to the exact visit context (`platform`, `device`, `entry_point`). Enables conversion funnels such as *"percent of sessions with >= 1 task start"* and *"tasks completed per session"*.
- **Referential Integrity Requirements:**
  - When present, `Task_Activity.session_id` must exist in `Sessions.session_id` (`0` orphan `session_id` rule, verified in WB2 cleanup).
  - Timestamp sanity check: `Task_Activity.started_at` should fall within `[Sessions.started_at, Sessions.ended_at]` (or within a configured post-session callback grace window for 3P completion events).
- **Nullable or Mandatory:** `Task_Activity.session_id` is **Nullable (`NULLABLE`)** for asynchronous server-to-server validation updates, though **Mandatory on client-initiated start** (`task_started`).

### H3.5 `Task_Activity ↔ Rewards` (`1:0..1` vs `1:N` — Explain Which & Why)
- **Cardinality:** **`1 : 0..1` (Optional One-to-One) in the Base Logical Model** — with a documented **`1 : N` architectural boundary condition** if multi-unit payouts or append-only reward rows are adopted.
- **Why `1:0..1` (represented as `TASK_ACTIVITY ||--o| REWARDS` in H4):**
  1. **Zero side (`0`):** Not every `Task_Activity` yields a reward. Attempts ending in `Abandoned`, `Failed`, or `Validation Failed` produce **zero** rows in `Rewards` (e.g., in simulated WB2, `3,571` of `9,846` attempts are `Failed` or `Abandoned`). Separating `Task_Activity` from `Rewards` directly satisfies Work Package C3: *"distinguish activity occurred from reward was actually credited."*
  2. **One side (`1`):** Under normal single-currency task execution (e.g., Watch Ad pays `25 VEs`), one validated `Task_Activity` record generates **at most one** authoritative `Rewards` record whose `status` tracks its payout lifecycle (`Pending -> Credited -> Reversed` or `Corrected`). Enforcing a partial unique index `UNIQUE (activity_id) WHERE activity_id IS NOT NULL` guarantees a user cannot be double-rewarded for the same task attempt due to retry race conditions.
- **When `1:N` Would Apply Instead (Engineering Decision Gate):**
  - If VELOOP allows a **single task attempt** to simultaneously grant **two distinct reward units** as separate `Rewards` rows (e.g., `25 VEs` + `1 Spin`), **OR** if engineering implements `Rewards` as an append-only event log (inserting a new row for `Pending`, a second row for `Credited`, and a third row for `Reversed` all pointing to the same `activity_id`), the cardinality becomes **`1 : N`**. In that case, uniqueness must shift from `UNIQUE(activity_id)` to `UNIQUE(activity_id, reward_unit, status)` (or `Wallet_Transactions` absorbs the append-only reversals while `Rewards` stays `1:0..1`).
- **Business Meaning & Integrity:**
  - `Rewards.activity_id` references `Task_Activity.activity_id` (`ON DELETE RESTRICT`).
  - Only `Task_Activity` rows with `validation_status IN ('Passed', 'Pending 3P Verification')` should spawn a `Rewards` row.
- **Nullable or Mandatory:** `Rewards.activity_id` is **Nullable (`NULLABLE`)** because `Rewards` also records grants from non-task features (`Daily Reward`, `Streak Rewards`, `Spin the Wheel`, `Missions`, `Referrals`). When `source_feature` is a task feature (`Tasks` / `Watch Ads` / `Surveys`), `activity_id` must be enforced as conditionally `NOT NULL`.

### H3.6 `Rewards ↔ Wallet_Transactions` (`1:0..1` Credit Linkage)
- **Cardinality:** **One-to-One Optional (`1 : 0..1` from `Rewards` to `Wallet_Transactions`)** for the initial credit entry.
- **Business Meaning:** Bridges the **Reward Domain** (*why and from which feature a reward was earned*) with the **Financial Ledger Domain** (*immutable balance accounting per currency unit*).
  - A `Rewards` record in `Pending` status has **0** corresponding rows in `Wallet_Transactions` (it has not hit the user's spendable balance yet).
  - Once `Rewards.status` transitions to `Credited`, the backend atomically inserts **1** `Wallet_Transactions` row with `transaction_type = 'reward_credit'`, matching `amount` and `unit`, and `reward_id = Rewards.reward_id`.
  - If that credited reward is later clawed back (`Rewards.status = 'Reversed'`), the original `Wallet_Transactions` credit row is **never deleted or mutated**; instead, a **new** `Wallet_Transactions` row is inserted with `transaction_type = 'reversal'`, negative/debit delta, and `related_transaction_id` pointing to the original credit `transaction_id` (and optionally `reward_id` referencing the reversed `Rewards` record, in which case `UNIQUE (reward_id, transaction_type)` allows one `reward_credit` and at most one `reversal` per `reward_id`).
- **Referential Integrity Requirements:**
  - `Wallet_Transactions.reward_id` references `Rewards.reward_id` (`ON DELETE RESTRICT`).
  - Partial unique constraint `UNIQUE (reward_id) WHERE transaction_type = 'reward_credit'` prevents duplicate wallet credits for the same reward (Work Package L deduplication control).
  - Cross-table reconciliation check: `Wallet_Transactions.user_id` **must equal** `Rewards.user_id`, and `Wallet_Transactions.unit` **must equal** `Rewards.reward_unit`.
- **Nullable or Mandatory:** `Wallet_Transactions.reward_id` is **Nullable (`NULLABLE`)**. It is **mandatory** when `transaction_type = 'reward_credit'`, and **`NULL`** for `redemption` (withdrawals), `exchange` (e.g., `Gems -> VEs`), and administrative `adjustment` transactions.

### H3.7 `Wallet_Transactions ↔ Withdrawals` (`1:0..1` Anchor vs `N:1` Full Ledger Lifecycle)
- **Cardinality:** Shown in H4 as **`WALLET_TRANSACTIONS ||--o| WITHDRAWALS` (`1 : 0..1` anchor linkage)**, with an explicit **`N : 1` (`Wallet_Transactions` : `Withdrawals`) lifecycle extension** explained below.
- **Why Both Perspectives Matter to Engineers:**
  1. **Anchor Debit Linkage (`1 : 0..1`, shown in H4 ER Diagram):**
     - `Withdrawals.transaction_id` holds a `NOT NULL`, `UNIQUE` FK pointing to the exact `Wallet_Transactions` row (`transaction_type = 'redemption'`) that debited/locked the user's wallet funds at the moment the payout was requested.
     - From `Wallet_Transactions`, most rows (credits, exchanges, adjustments) are not withdrawals (`0`), while a `redemption` row funds **at most 1** `Withdrawals` record (`o|`). This guarantees every payout request has a verifiable, immutable wallet debit backing it—preventing "ghost payouts" without balance deductions.
  2. **Multi-Transaction Lifecycle (`N : 1`, Operational Ledger Reality):**
     - When a withdrawal is **Rejected** or **Reversed** after the initial debit, an immutable ledger cannot delete the original `redemption` row. Instead, the backend creates a **second** `Wallet_Transactions` row (`transaction_type = 'reversal'`, `related_transaction_id = Withdrawals.transaction_id`) that refunds the user's wallet balance. Similarly, if payout fees are booked separately, a withdrawal generates multiple ledger entries.
     - Therefore, **at the full ledger level, multiple `Wallet_Transactions` rows (`N`) can relate to `1` `Withdrawals` record** (via `related_transaction_id` or a nullable `Wallet_Transactions.withdrawal_id` / `source_reference_id`), while `Withdrawals.transaction_id` remains the **`1:1` anchor pointer** to the original debit transaction.
- **Referential Integrity Requirements:**
  - `Withdrawals.transaction_id` → `Wallet_Transactions.transaction_id` (`ON DELETE RESTRICT`, `UNIQUE`).
  - `Withdrawals.user_id` must match the referenced `Wallet_Transactions.user_id`.
  - Balance invariant: `requested_amount` must be `> 0` and match the absolute value of the linked `redemption` transaction (plus configured fee if any).
- **Nullable or Mandatory:** `Withdrawals.transaction_id` is **Mandatory (`NOT NULL`)** once a withdrawal triggers an immediate hold/debit on request (recommended). *(If VELOOP defers wallet debit until approval, `transaction_id` is `NULLABLE` during `Requested` and becomes `NOT NULL` upon `Processing`/`Completed`—marked `To Be Verified` per `Assumption A006`.)*

### H3.8 `Users ↔ Referrals` (Dual-Role Self-Association: `1:N` as Referrer, `1:0..1` as Referred)
- **Cardinality:**
  - **As Referrer (`referring_user_id`):** **`1 : N`** (`1` User can create `0..N` referral invitations).
  - **As Referred User (`referred_user_id`):** **`1 : 0..1`** (`1` User can be the attributed invitee in **at most 1** referral record).
- **Business Meaning:** Models the entire referral attribution funnel (`Created -> Registered -> Activated -> Converted`) independently of `Users.acquisition_source`. Crucial for Work Package E: distinguishing raw invite shares (`referral_created`) from actual signups (`referral_registered`), qualifying product usage (`referral_activated`), and bonus payout eligibility (`referral_converted`).
- **Referential Integrity Requirements:**
  - Both `referring_user_id` and `referred_user_id` reference `Users.user_id` (`ON DELETE RESTRICT`).
  - **Anti-Self-Referral Check:** `CHECK (referred_user_id IS NULL OR referring_user_id <> referred_user_id)`.
  - **Single-Attribution Uniqueness:** Partial unique index `UNIQUE (referred_user_id) WHERE referred_user_id IS NOT NULL` prevents a single new user from generating multiple referral rewards for multiple referrers.
  - **Funnel Timestamp Monotonicity:** `created_at <= registered_at <= activated_at`.
- **Nullable or Mandatory:**
  - `referring_user_id`: **Mandatory (`NOT NULL`)**.
  - `referred_user_id`: **Nullable (`NULLABLE`)** at invite creation (`status = 'Created'`); becomes **Mandatory** once `status IN ('Registered', 'Activated', 'Converted')`.

### H3.9 `Users` & `Sessions` ↔ `Feature_Events` (`1:N`)
- **Cardinality:** `Users (1) : Feature_Events (N)` and `Sessions (1) : Feature_Events (N)`.
- **Business Meaning:** `Feature_Events` is the granular clickstream/telemetry spine powering feature adoption, repeat usage, funnel drop-off, and `sequence_number` session pathing across all 15 VELOOP modules (`Watch Ads`, `Tap & Earn`, `Mining Rewards`, `Daily Reward`, `Streak Rewards`, `Spin the Wheel`, `Missions`, `Badges`, `Level System`, `Leaderboard`, `CAPTCHA`, `Follow & Earn`, `Referral`, `Wallet`, `Exchange Center`).
- **Referential Integrity Requirements:**
  - `event_id` must be globally unique (`PRIMARY KEY`) to enforce ingestion deduplication (`EVQ-001` in WB2 audit).
  - `(session_id, sequence_number)` should be monotonic/unique within an interactive session when `session_id IS NOT NULL`.
  - Event names must adhere to the standardized lowercase `object_action` convention (`Work Package F`).
- **Nullable or Mandatory:** `Feature_Events.user_id` is **Mandatory (`NOT NULL`)**; `Feature_Events.session_id` is **Mandatory** for client UI events and **Nullable** only for asynchronous backend system events.

### H3.10 Many-to-Many (`M:N`) Relationships via Junction Tables
Two true `M:N` relationships in VELOOP are decomposed into explicit associative entities with surrogate PKs:

1. **`Users ↔ Missions` via `Mission_Activity` (`Users 1:N Mission_Activity N:1 Missions`)**
   - **Business Meaning:** A single mission in `Missions` (e.g., *"Complete 3 Tasks Today"*) can be attempted by thousands of users, and one user can participate in many different missions—or repeat the same daily/weekly mission across multiple calendar cycles.
   - **Why Surrogate PK (`mission_activity_id`) instead of Composite `(user_id, mission_id)`:** Because daily/weekly repeatable missions allow the same `(user_id, mission_id)` pair to recur across dates (`cycle_key`). Using `mission_activity_id` as PK enables repeatable participation while supporting `UNIQUE (user_id, mission_id, cycle_key)` to prevent duplicate active enrollments in the same cycle.
   - **Referential Integrity:** Both `user_id` and `mission_id` are **Mandatory (`NOT NULL`)** with `ON DELETE RESTRICT`.

2. **`Users ↔ Badges` via `User_Badges` (`Users 1:N User_Badges N:1 Badges`)**
   - **Business Meaning:** One achievement badge in `Badges` can be awarded to many users, and one user can unlock many badges over their lifetime.
   - **Referential Integrity:** Both `user_id` and `badge_id` are **Mandatory (`NOT NULL`)** with `ON DELETE RESTRICT`. For non-repeatable lifetime badges, enforce `UNIQUE (user_id, badge_id)` so duplicate `badge_earned` triggers cannot grant duplicate badge rows.

### H3.11 Gamification Progression: `Users ↔ XP_Activity` (`1:N`) & `Levels` Catalog (`1:N`)
- **Cardinality:**
  - `Users (1) : XP_Activity (N)` — every XP grant or correction appends one row to `XP_Activity`.
  - `Levels (1) : Users (N)` — `Users.current_level_id` references the user's active tier in `Levels`.
- **Business Meaning:** Separates the immutable XP audit trail (`XP_Activity`) from the current cached tier (`Users.current_level_id`) and the static tier rules (`Levels`: `min_xp_required`). Enables analytics to reconstruct historical level-ups (`level_up` milestone date) without relying solely on a mutable counter on `Users`.
- **Referential Integrity:** `XP_Activity.user_id` is **Mandatory (`NOT NULL`)** (`ON DELETE RESTRICT`). `XP_Activity.xp_amount` is signed integer (normally `> 0`, negative only for documented clawback/reversal). `Levels.min_xp_required` must be strictly increasing (`level_number` unique).

---

## H4. Mermaid ER Diagram

The diagram below models all **15 entities**, their primary keys (`PK`), foreign keys (`FK`), core attributes, and Crow's Foot cardinalities.  
*(Note: `LEVELS` and its `current_level_id` link on `USERS` are included alongside the 14 core transactional/catalog entities so the diagram reflects the complete 15-entity inventory in H1.)*

```mermaid
erDiagram
    USERS {
        string user_id PK
        string username
        string email
        datetime registered_at
        string status
        string platform
        string acquisition_source
        string current_level_id FK
    }
    SESSIONS {
        string session_id PK
        string user_id FK
        datetime started_at
        datetime ended_at
        string platform
    }
    TASKS {
        string task_id PK
        string task_type
        string feature
        string reward_unit
        decimal reward_amount
        string status
    }
    TASK_ACTIVITY {
        string activity_id PK
        string user_id FK
        string task_id FK
        string session_id FK
        datetime started_at
        datetime completed_at
        string status
        string validation_status
    }
    REWARDS {
        string reward_id PK
        string user_id FK
        string activity_id FK
        string reward_unit
        decimal reward_amount
        string status
        datetime credited_at
    }
    WALLET_TRANSACTIONS {
        string transaction_id PK
        string user_id FK
        string reward_id FK
        string transaction_type
        decimal amount
        string unit
        string status
        datetime created_at
    }
    WITHDRAWALS {
        string withdrawal_id PK
        string user_id FK
        string transaction_id FK
        decimal requested_amount
        string method
        string status
        datetime requested_at
        datetime processed_at
    }
    REFERRALS {
        string referral_id PK
        string referring_user_id FK
        string referred_user_id FK
        string status
        datetime created_at
        datetime activated_at
    }
    FEATURE_EVENTS {
        string event_id PK
        string user_id FK
        string session_id FK
        string event_name
        string feature
        datetime occurred_at
        json properties
    }
    MISSIONS {
        string mission_id PK
        string mission_type
        string status
    }
    MISSION_ACTIVITY {
        string mission_activity_id PK
        string user_id FK
        string mission_id FK
        string status
        datetime completed_at
    }
    BADGES {
        string badge_id PK
        string badge_name
        string badge_type
    }
    USER_BADGES {
        string user_badge_id PK
        string user_id FK
        string badge_id FK
        datetime earned_at
    }
    LEVELS {
        string level_id PK
        int level_number
        string level_name
        int min_xp_required
        string status
    }
    XP_ACTIVITY {
        string xp_activity_id PK
        string user_id FK
        string source_type
        int xp_amount
        datetime occurred_at
    }

    USERS ||--o{ SESSIONS : "has"
    USERS ||--o{ TASK_ACTIVITY : "performs"
    TASKS ||--o{ TASK_ACTIVITY : "defines"
    SESSIONS ||--o{ TASK_ACTIVITY : "contains"
    TASK_ACTIVITY ||--o| REWARDS : "generates"
    USERS ||--o{ REWARDS : "earns"
    REWARDS ||--o| WALLET_TRANSACTIONS : "creates"
    USERS ||--o{ WALLET_TRANSACTIONS : "owns"
    WALLET_TRANSACTIONS ||--o| WITHDRAWALS : "funds"
    USERS ||--o{ WITHDRAWALS : "requests"
    USERS ||--o{ REFERRALS : "creates as referrer"
    USERS ||--o| REFERRALS : "is referred user"
    USERS ||--o{ FEATURE_EVENTS : "generates"
    SESSIONS ||--o{ FEATURE_EVENTS : "within"
    USERS ||--o{ MISSION_ACTIVITY : "participates"
    MISSIONS ||--o{ MISSION_ACTIVITY : "has"
    USERS ||--o{ USER_BADGES : "earns"
    BADGES ||--o{ USER_BADGES : "awarded via"
    LEVELS ||--o{ USERS : "defines tier for"
    USERS ||--o{ XP_ACTIVITY : "accumulates"
```

### H4.1 Mermaid Crow's Foot Notation Reference

| Symbol | Meaning | Example in VELOOP Model |
| :--- | :--- | :--- |
| `||--o{` | One (mandatory) to Zero-or-Many | `USERS \|\|--o{ SESSIONS` — A user exists independently and may log `0` to `N` sessions. |
| `||--o|` | One (mandatory) to Zero-or-One | `TASK_ACTIVITY \|\|--o\| REWARDS` — A task attempt creates `0` (failed/abandoned) or `1` reward record. |

---

## H5. ASCII ER Overview

The simplified ASCII architecture diagram below illustrates how `Users` sits at the relational hub, connecting operational telemetry, the earning-to-payout financial pipeline, referral attribution, gamification catalogs, and downstream proposed analytics marts.

```text
+---------------------------------------------------------------------------------------------------+
|                                VELOOP REWARDS — LOGICAL ER OVERVIEW                               |
|                          [PROPOSED ANALYTICAL MODEL — VERIFICATION PENDING]                       |
+---------------------------------------------------------------------------------------------------+

  [GAMIFICATION & PROGRESSION]                              [CATALOGS]
  +------------+        1:N        +---------------+        +-------------+
  |   Levels   |------------------>|     Users     |<-------|  Referrals  | (1:N as referring_user_id)
  | (level_id) |  current_level_id |   (user_id)   |<--o|---|(referral_id)| (1:0..1 as referred_user_id)
  +------------+                   +---------------+        +-------------+
                                     |   |   |   |
        +----------------------------+   |   |   +----------------------------+
        | 1:N                            |   |                                | 1:N
        v                                |   |                                v
  +-------------+                        |   |                         +---------------+
  | XP_Activity |                        |   |                         |   Sessions    |
  |(xp_act_id)  |                        |   |                         | (session_id)  |
  +-------------+                        |   |                         +---------------+
                                         |   |                           |           |
   +-------------------------------------+   |                           | 1:N       | 1:N
   | 1:N (M:N junctions)                     |                           v           v
   |                                         |                    +------------+  +----------------+
   +--> +------------------+  N:1  +----------+                   |Feature_Evts|  | Task_Activity  |<-+
   |    | Mission_Activity |<------| Missions |                   | (event_id) |  | (activity_id)  |  |
   |    |(mission_act_id)  |       |(mission) |                   +------------+  +----------------+  |
   |    +------------------+       +----------+                                      |         ^      |
   |                                                                          1:0..1 |         | 1:N  |
   +--> +------------------+  N:1  +----------+                                      v         |      |
        |   User_Badges    |<------|  Badges  |                               +---------+   +-------+ |
        | (user_badge_id)  |       |(badge_id)|  [EARNING -> PAYOUT PIPELINE] | Rewards |   | Tasks |-+
        +------------------+       +----------+                               |(reward) |   |(task) |
                                                                              +---------+   +-------+
                                                                                   |
                                                                                   | 1:0..1 (credit)
                                                                                   v
  +--------------------------------------------------------------------+      +---------------------+
  |                     H7. PROPOSED ANALYTICS MARTS                   |      | Wallet_Transactions |
  |  (Derived Daily / Fact / Snapshot Layer — PII Excluded)            |<-----|  (transaction_id)   |<--+
  |                                                                    |      +---------------------+   |
  |  * user_summary_daily      (from Users, Sessions, Events, Tasks)   |                 |              |
  |  * task_completion_facts   (from Tasks, Task_Activity, Rewards)    |          1:0..1 | (anchor)     |
  |  * reward_ledger           (from Rewards, Wallet_Transactions)     |          (N:1 lifecycle)       |
  |  * wallet_balance_snapshot (from Wallet_Transactions, Withdrawals) |                 v              |
  +--------------------------------------------------------------------+      +---------------------+   |
                                                                              |     Withdrawals     |---+
                                                                              |   (withdrawal_id)   | (refund/
                                                                              +---------------------+  reversal)
```

---

## H6. Entity Descriptions

Each entity below includes its analytical grain, schema confirmation status (`Confirmed Simulated` vs `Proposed`), analytical purpose, key attributes, and data-quality guardrails.

### 1. `Users` (`PK: user_id`)
- **Grain:** One row per registered user account.
- **Schema Status:** `28` fields Confirmed in Simulated WB1 (`Users_1000_Clean`); `3` additional fields (`current_level`, `current_streak_days`, `account_status_updated_at`) + `current_level_id` Proposed.
- **Analytical Purpose:** Master dimension for cohort analysis (by `registered_at`), acquisition channel ROI (`acquisition_source`, `account_created_via`), device/platform segmentation (`primary_device`, `platform`), lifecycle funnel (`Pending Verification -> Active -> Inactive / Suspended`), and PII isolation.
- **Guardrails:** Restrict raw `email`, `full_name`, and exact `age` to restricted identity tables; expose only `user_id`, `age_band`, `country`/`state`, and `data_environment` in analytics marts.

### 2. `Sessions` (`PK: session_id`)
- **Grain:** One row per continuous user session (`started_at` to `ended_at`).
- **Schema Status:** Confirmed in Simulated WB2 (`02_Sessions`, 12 columns); Proposed for production verification (`Assumption A001`).
- **Analytical Purpose:** Computes active time-in-app, session depth (`events_in_session`, `features_used_count`), entry/exit feature attribution, and true returning-visit frequency (`DAU`/`WAU`/`MAU`).
- **Guardrails:** Enforce `ended_at >= started_at` and reconcile session counts directly against `Feature_Events` (`0` orphan `session_id`s).

### 3. `Tasks` (`PK: task_id`)
- **Grain:** One row per task/offer definition in the VELOOP catalog.
- **Schema Status:** Proposed (7 fields in `Data_Dictionary`).
- **Analytical Purpose:** Provides standardized classification (`task_type`: `Advertisement`, `App Task`, `Survey`, `CAPTCHA`, `Social Activity`, `Game`, `Mission`, `Promotional Task`), third-party dependency tracking (`provider_name`: `Internal` vs external offerwall/ad network), and configured payout benchmark (`reward_unit`, `reward_amount`).
- **Guardrails:** Soft-deprecate retired tasks via `status` (`Active`/`Paused`/`Archived`) rather than deleting rows, preserving historical join integrity for `Task_Activity`.

### 4. `Task_Activity` (`PK: activity_id`)
- **Grain:** One row per individual user attempt at a task.
- **Schema Status:** Confirmed in Simulated WB2 (`05_Task_Activity`, 12 columns); Proposed production verification (`10` fields in WB1 `Data_Dictionary`).
- **Analytical Purpose:** Powers the complete earning funnel (`task_viewed_at -> started_at -> completed_at`), completion rates, failure/abandonment diagnostics (`failure_reason_category`: `Validation Failed`, `Tracking Failed`, `Task Unavailable`, `User Abandoned`, `System Error`), and 3rd-party provider SLA monitoring (`validation_status`).
- **Guardrails:** Never infer reward payout from `Task_Activity.status = 'Completed'` alone—always verify against `Rewards` (`Work Package C3`).

### 5. `Rewards` (`PK: reward_id`)
- **Grain:** One row per reward grant lifecycle record.
- **Schema Status:** Proposed (`8` fields in WB1 `Data_Dictionary`, `Assumption A003`).
- **Analytical Purpose:** Isolates earning confirmation from wallet posting, enabling measurement of pending validation queues, credited reward volume by `source_feature` and `reward_unit` (`VEs`, `Gems`, `Tokens`, `Spins`), and clawbacks/reversals (`reward_reversed`).
- **Guardrails:** Enforce non-negative `reward_amount` on base grants (or signed offsets paired with explicit `status = 'Reversed'`), and prevent duplicate grants per `activity_id`.

### 6. `Wallet_Transactions` (`PK: transaction_id`)
- **Grain:** One row per immutable wallet ledger movement.
- **Schema Status:** Proposed (`9` fields in WB1 `Data_Dictionary`, `Assumption A002`).
- **Analytical Purpose:** Single source of truth for user wallet balances, gross credits (`reward_credit`), payout outflows (`redemption`), currency conversions (`exchange`), and reversals/adjustments (`reversal`, `adjustment` linked via `related_transaction_id`).
- **Guardrails:** **Append-only immutability.** Never `UPDATE` or `DELETE` posted financial rows; record reversals as linked counter-entries so historical point-in-time wallet balances are deterministically reproducible.

### 7. `Withdrawals` (`PK: withdrawal_id`)
- **Grain:** One row per user withdrawal/payout request.
- **Schema Status:** Proposed (`9` fields in WB1 `Data_Dictionary`, `Assumptions A003, A006`).
- **Analytical Purpose:** Tracks operational payout funnel (`Requested -> Processing -> Completed / Rejected / Reversed`), queue backlog, payout method mix (`payout_method`, e.g., UPI/voucher/bank rail—never raw account credentials), processing SLA durations (`final_timestamp - requested_timestamp`), and rejection `reason_category`.
- **Guardrails:** Require `requested_amount > 0`, valid `transaction_id` anchor, and strict state-transition validation (no `Completed -> Requested` regressions).

### 8. `Referrals` (`PK: referral_id`)
- **Grain:** One row per referral invite/attribution lifecycle record.
- **Schema Status:** Proposed (`7` fields in WB1 `Data_Dictionary`, `Assumptions A003, A004`).
- **Analytical Purpose:** Measures viral acquisition quality by separating `Created` invites from `Registered` signups, `Activated` new users (meeting qualifying action rules), and `Converted` bonus-eligible referrals (`Work Package E`).
- **Guardrails:** Enforce `referring_user_id <> referred_user_id` and `UNIQUE(referred_user_id)` so one new user cannot credit multiple referrers.

### 9. `Feature_Events` (`PK: event_id`)
- **Grain:** One row per discrete telemetry event emitted by a user action or key system state change.
- **Schema Status:** Confirmed in Simulated WB2 (`03_Feature_Events`, 13 columns, `35,704` rows across `15` features); `32` standardized events defined in `Event_Tracking_Plan` (`Assumption A001`).
- **Analytical Purpose:** High-resolution behavioral spine enabling feature adoption, cross-feature session pathing (`sequence_number`), funnel drop-off, and reward/XP-trigger attribution (`reward_related_flag`, `xp_related_flag`).
- **Guardrails:** Enforce `event_id` deduplication at ingestion (`EVQ-001`), trim trailing whitespace on statuses (`EVQ-003`), normalize `feature_name` casing (`EVQ-002`), and store timestamps in UTC.

### 10. `Missions` (`PK: mission_id`)
- **Grain:** One row per mission definition in the gamification catalog.
- **Schema Status:** Proposed (`Work Package H` optional entity; `Missions` events confirmed in WB2 `03_Feature_Events`).
- **Analytical Purpose:** Standardizes mission mechanics (`mission_type`: daily, weekly, streak-based, onboarding, promotional), target criteria, and active windows so `Mission_Activity` participation can be grouped and compared by mission format.
- **Guardrails:** Changes to mission criteria should generate a new `mission_id` or versioned rule rather than overwriting active definitions mid-cycle.

### 11. `Mission_Activity` (`PK: mission_activity_id`)
- **Grain:** One row per user participation instance in a mission (per cycle).
- **Schema Status:** Proposed associative junction entity (`mission_started` / `mission_completed` in `Event_Tracking_Plan`).
- **Analytical Purpose:** Measures mission opt-in rate, completion rate, time-to-complete, and incremental engagement uplift across user segments.
- **Guardrails:** Prevent duplicate concurrent enrollments via `(user_id, mission_id, cycle_key)` uniqueness and verify `completed_at >= started_at`.

### 12. `Badges` (`PK: badge_id`)
- **Grain:** One row per achievement badge definition in the catalog.
- **Schema Status:** Proposed (`Work Package H` optional entity; `Badges` feature tracked in WB2 `07_Feature_Usage`).
- **Analytical Purpose:** Categorizes achievement badges (`badge_type`: milestone, streak, referral, skill, seasonal) and preserves human-readable `badge_name` metadata for reporting.
- **Guardrails:** Keep `badge_id` immutable even if marketing renames `badge_name` in the UI.

### 13. `User_Badges` (`PK: user_badge_id`)
- **Grain:** One row per badge unlocked/awarded to a specific user.
- **Schema Status:** Proposed associative junction entity (`badge_earned` in `Event_Tracking_Plan`).
- **Analytical Purpose:** Tracks badge unlock velocity, share of active users earning key retention badges, and correlation between early badge achievement and Day-7 / Day-30 retention.
- **Guardrails:** Enforce `UNIQUE(user_id, badge_id)` for one-time lifetime badges and require non-null UTC `earned_at`.

### 14. `Levels` (`PK: level_id`)
- **Grain:** One row per progression tier in the VELOOP leveling curve.
- **Schema Status:** Proposed reference catalog (`Work Package H`; `Level System` tracked in WB2 `07_Feature_Usage`).
- **Analytical Purpose:** Maps raw cumulative XP (`min_xp_required`) to structured user tiers (`level_number`, `level_name`), enabling level-distribution reporting and progression bottleneck detection.
- **Guardrails:** Maintain contiguous, non-overlapping XP ranges (`min_xp_required` strictly monotonic by `level_number`).

### 15. `XP_Activity` (`PK: xp_activity_id`)
- **Grain:** One row per XP credit or adjustment event for a user.
- **Schema Status:** Proposed ledger entity (`xp_balance` in WB1 `Users_1000_Clean`; `xp_related_flag` & `xp_activity_count` in WB2 `03_Feature_Events` / `04_Daily_Activity`).
- **Analytical Purpose:** Audits how users earn progression XP across features (`source_type`: task completion, daily check-in, streak bonus, mission, badge, referral) and reconciles point-in-time `xp_balance` without relying on a single overwritable counter.
- **Guardrails:** `SUM(xp_amount)` per `user_id` in `XP_Activity` must reconcile with `Users.xp_balance`; negative adjustments require an explicit reversal/correction `source_type`.

---

## H7. Analytics Mart Tables (derived)

> **All tables in Section H7 are `PROPOSED` analytical mart models.** They are derived transformations built in the Analytics Layer (Work Package O) from the 15 normalized entities above. They **exclude unnecessary PII** (`full_name`, `email`, raw credentials) and enforce strict `data_environment` separation.

### H7.1 `user_summary_daily` (`PROPOSED`)
- **Status:** `PROPOSED` *(aligns conceptually with simulated `04_Daily_Activity` in WB2, extended with financial & progression metrics)*
- **Grain:** One row per `(user_id, activity_date_utc)` for every active user-day *(or dense spine for active cohort retention tables)*.
- **Primary Key:** Composite `(user_id, activity_date_utc)`
- **Source Entities:** `Users`, `Sessions`, `Feature_Events`, `Task_Activity`, `Rewards`, `Wallet_Transactions`, `Withdrawals`, `Mission_Activity`, `XP_Activity`
- **Refresh Cadence:** Daily incremental batch (`T+1` UTC) with a rolling `3-day` lookback re-merge to capture late-arriving mobile/3P events.

| Column Name | Data Type | Nullable | Derivation / Aggregation Rule | Analytical Purpose / KPIs Supported |
| :--- | :--- | :--- | :--- | :--- |
| `user_id` | `VARCHAR(36)` | `No` | FK from `Users.user_id` | Primary user slice key (no PII) |
| `activity_date_utc` | `DATE` | `No` | Calendar UTC date of activity | Time-series alignment for DAU/WAU/MAU |
| `data_environment` | `VARCHAR(40)` | `No` | Inherited from `Users.data_environment` | Isolates `PRODUCTION` vs `SIMULATED` |
| `platform` | `VARCHAR(20)` | `No` | Dominant session platform on date (fallback `Users.platform`) | Web vs Mobile segmentation |
| `acquisition_source` | `VARCHAR(30)` | `No` | Snapshot from `Users.acquisition_source` | Channel cohort retention |
| `session_count` | `INT` | `No` | `COUNT(DISTINCT session_id)` from `Sessions` where `started_at::date = activity_date_utc` | Session frequency |
| `total_session_seconds` | `INT` | `No` | `SUM(ended_at - started_at)` in seconds from `Sessions` | Engagement duration |
| `event_count` | `INT` | `No` | `COUNT(DISTINCT event_id)` from `Feature_Events` | Activity intensity |
| `distinct_features_used` | `INT` | `No` | `COUNT(DISTINCT feature)` from `Feature_Events` | Feature breadth / adoption |
| `tasks_started_count` | `INT` | `No` | `COUNT(DISTINCT activity_id)` from `Task_Activity` where `started_at::date = activity_date_utc` | Task Starts KPI |
| `tasks_completed_count` | `INT` | `No` | `COUNT(DISTINCT activity_id)` where `status = 'Completed'` *(invariant: `<= tasks_started_count`)* | Task Completions & Completion Rate |
| `rewards_credited_ves` | `DECIMAL(18,4)` | `No` | `COALESCE(SUM(reward_amount), 0)` from `Rewards` where `status = 'Credited'` and `reward_unit = 'VEs'` | Daily VEs earning velocity |
| `xp_earned_total` | `INT` | `No` | `COALESCE(SUM(xp_amount), 0)` from `XP_Activity` on date | Daily progression velocity |
| `missions_completed_count` | `INT` | `No` | `COUNT(DISTINCT mission_activity_id)` where `completed_at::date = activity_date_utc` | Gamification engagement |
| `withdrawal_requested_count` | `INT` | `No` | `COUNT(DISTINCT withdrawal_id)` where `requested_at::date = activity_date_utc` | Payout demand |
| `is_active_day` | `BOOLEAN` | `No` | `TRUE` if `session_count > 0 OR event_count > 0 OR tasks_started_count > 0` | DAU, WAU, MAU, Repeat Usage Rate (7d) |

---

### H7.2 `task_completion_facts` (`PROPOSED`)
- **Status:** `PROPOSED`
- **Grain:** One row per task attempt (`activity_id`), denormalized with catalog (`Tasks`), visit (`Sessions`), user cohort (`Users`), and realized reward (`Rewards`) attributes for fast BI slicing.
- **Primary Key:** `activity_id`
- **Source Entities:** `Task_Activity` (driving fact), `Tasks`, `Users`, `Sessions`, `Rewards`
- **Refresh Cadence:** Hourly or daily incremental upsert keyed on `activity_id` (required because `validation_status` and linked `Rewards.status` can transition asynchronously days after `started_at`).

| Column Name | Data Type | Nullable | Derivation / Aggregation Rule | Analytical Purpose / KPIs Supported |
| :--- | :--- | :--- | :--- | :--- |
| `activity_id` | `VARCHAR(36)` | `No` | PK from `Task_Activity.activity_id` | Attempt grain key |
| `user_id` | `VARCHAR(36)` | `No` | From `Task_Activity.user_id` | User cohort slicing |
| `task_id` | `VARCHAR(36)` | `No` | From `Task_Activity.task_id` | Catalog slicing |
| `session_id` | `VARCHAR(36)` | `Yes` | From `Task_Activity.session_id` | Session funnel attribution |
| `task_type` | `VARCHAR(40)` | `No` | Joined from `Tasks.task_type` | Category completion rates (Ads, Surveys, Games, etc.) |
| `provider_name` | `VARCHAR(60)` | `No` | Joined from `Tasks.provider_name` | 3P partner reliability & tracking-failure SLA |
| `platform` | `VARCHAR(20)` | `No` | `COALESCE(Sessions.platform, Users.platform)` | Device/platform failure diagnosis |
| `started_at` | `TIMESTAMP` | `No` | `Task_Activity.started_at` (UTC) | Partition key & start cohort |
| `completed_at` | `TIMESTAMP` | `Yes` | `Task_Activity.completed_at` (UTC) | Completion timing |
| `duration_seconds` | `INT` | `Yes` | `EXTRACT(EPOCH FROM completed_at - started_at)` when `completed_at IS NOT NULL` | Median time-to-complete / fraud anomaly signals |
| `task_status` | `VARCHAR(20)` | `No` | `Completed`, `Abandoned`, `Failed`, `Pending` | Funnel outcome |
| `validation_status` | `VARCHAR(30)` | `No` | `Passed`, `Pending`, `Validation Failed`, `Tracking Failed` | Distinguishes user drop-off from validation loss |
| `failure_reason_category` | `VARCHAR(50)` | `Yes` | From `Task_Activity.failure_reason_category` | Root-cause breakdown for Task Failure & Abandonment Rate |
| `reward_id` | `VARCHAR(36)` | `Yes` | Left-joined from `Rewards.reward_id` on `activity_id` | Audit link to payout |
| `reward_status` | `VARCHAR(20)` | `No` | `COALESCE(Rewards.status, 'Not Credited')` | Ensures uncredited completions are visible |
| `realized_reward_amount` | `DECIMAL(18,4)` | `No` | `Rewards.reward_amount` when `Rewards.status = 'Credited'` else `0` | Actual vs expected reward realization |
| `reward_unit` | `VARCHAR(16)` | `No` | `COALESCE(Rewards.reward_unit, Tasks.reward_unit)` | Multi-currency unit separation |

---

### H7.3 `reward_ledger` (`PROPOSED`)
- **Status:** `PROPOSED`
- **Grain:** One row per financial reward or wallet ledger event (`transaction_id` / `reward_id` unified analytical ledger view) capturing credits, pending rewards, exchanges, redemptions, and reversals.
- **Primary Key:** `ledger_entry_id` (`transaction_id` for posted wallet rows; `CONCAT('PEND_', reward_id)` for unposted `Pending`/`Rejected` `Rewards` rows when exposing pre-credit pipeline) — *recommended engineering split: keep `reward_ledger` strictly at `Wallet_Transactions` grain (`transaction_id` PK) joined to `Rewards` and `Withdrawals` metadata, plus an optional `reward_status` pipeline flag.*
- **Source Entities:** `Wallet_Transactions` (primary ledger spine), `Rewards`, `Withdrawals`, `Task_Activity`, `Tasks`, `Users`
- **Refresh Cadence:** Hourly incremental append + status check (immutable rows make incremental loading deterministic).

| Column Name | Data Type | Nullable | Derivation / Aggregation Rule | Analytical Purpose / KPIs Supported |
| :--- | :--- | :--- | :--- | :--- |
| `transaction_id` | `VARCHAR(36)` | `No` | PK from `Wallet_Transactions.transaction_id` | Exact-once ledger grain |
| `user_id` | `VARCHAR(36)` | `No` | From `Wallet_Transactions.user_id` | User LTV & unit economics |
| `reward_id` | `VARCHAR(36)` | `Yes` | From `Wallet_Transactions.reward_id` | Links wallet credit back to earning trigger |
| `withdrawal_id` | `VARCHAR(36)` | `Yes` | Left-joined from `Withdrawals.withdrawal_id` on `transaction_id` | Links redemptions to payout outcomes |
| `related_transaction_id` | `VARCHAR(36)` | `Yes` | From `Wallet_Transactions.related_transaction_id` | Links reversals/refunds to original entry |
| `transaction_timestamp` | `TIMESTAMP` | `No` | `Wallet_Transactions.created_at` (UTC) | Partition key & period slicing |
| `transaction_type` | `VARCHAR(30)` | `No` | `reward_credit`, `redemption`, `exchange`, `reversal`, `adjustment` | Wallet Transaction Volume by type |
| `source_feature` | `VARCHAR(40)` | `No` | `COALESCE(Rewards.source_feature, Tasks.feature, 'Wallet/Withdrawal')` | Reward Activity by Feature KPI |
| `unit` | `VARCHAR(16)` | `No` | `VEs`, `Gems`, `Tokens`, `Spins` | Strict currency isolation (never sum across different units) |
| `signed_amount` | `DECIMAL(18,4)` | `No` | `+amount` for credits/refund reversals; `-amount` for redemptions/credit reversals | Net ledger balance delta |
| `gross_credit_amount` | `DECIMAL(18,4)` | `No` | `amount` where `transaction_type = 'reward_credit'` and `status = 'Completed'`, else `0` | Wallet Credit Volume KPI |
| `gross_redemption_amount` | `DECIMAL(18,4)` | `No` | `amount` where `transaction_type = 'redemption'` and `status = 'Completed'`, else `0` | Wallet Redemption Volume KPI |
| `reversal_flag` | `BOOLEAN` | `No` | `TRUE` if `transaction_type = 'reversal'` or referenced by a child reversal row | Reward Reversal Rate & Reversal Volume KPIs |
| `transaction_status` | `VARCHAR(20)` | `No` | `Pending`, `Completed`, `Failed`, `Reversed` | Settlement reconciliation |

---

### H7.4 `wallet_balance_snapshot` (`PROPOSED`)
- **Status:** `PROPOSED`
- **Grain:** One row per `(snapshot_date_utc, user_id, unit)` representing end-of-day settled, pending-payout, and lifetime cumulative balances per currency unit (`VEs`, `Gems`, `Tokens`, `Spins`).
- **Primary Key:** Composite `(snapshot_date_utc, user_id, unit)`
- **Source Entities:** `Wallet_Transactions` (`reward_ledger`), `Withdrawals`, `Rewards`, `Users`
- **Refresh Cadence:** Daily batch snapshot at `00:15 UTC` for the prior closed UTC day (partitioned by `snapshot_date_utc`).

| Column Name | Data Type | Nullable | Derivation / Aggregation Rule | Analytical Purpose / KPIs Supported |
| :--- | :--- | :--- | :--- | :--- |
| `snapshot_date_utc` | `DATE` | `No` | End-of-day UTC cutoff date (`23:59:59.999Z`) | Point-in-time balance trending |
| `user_id` | `VARCHAR(36)` | `No` | From `Users.user_id` | User-level liability reporting |
| `unit` | `VARCHAR(16)` | `No` | `VEs`, `Gems`, `Tokens`, `Spins` | Prevents illegal cross-currency aggregation |
| `account_status` | `VARCHAR(30)` | `No` | Point-in-time or latest `Users.status` | Separates active user liability from suspended/dormant balances |
| `cumulative_credits` | `DECIMAL(18,4)` | `No` | `SUM(amount)` for completed `reward_credit` / positive adjustments `<= snapshot_date_utc` | Lifetime gross earned per unit |
| `cumulative_redemptions` | `DECIMAL(18,4)` | `No` | `SUM(amount)` for completed `redemption` outflows `<= snapshot_date_utc` | Lifetime redeemed value |
| `cumulative_reversals_net` | `DECIMAL(18,4)` | `No` | Net `SUM(signed_amount)` of `reversal` / `adjustment` entries `<= snapshot_date_utc` | Net clawbacks & refunds |
| `available_balance` | `DECIMAL(18,4)` | `No` | `cumulative_credits - cumulative_redemptions + cumulative_reversals_net` *(must satisfy `>= 0`)* | Outstanding platform liability & withdrawal eligibility cohorts |
| `pending_reward_balance` | `DECIMAL(18,4)` | `No` | `SUM(Rewards.reward_amount)` where `status = 'Pending'` as of cutoff | Unsettled reward overhang |
| `pending_withdrawal_amount` | `DECIMAL(18,4)` | `No` | `SUM(Withdrawals.requested_amount)` where `status IN ('Requested', 'Processing')` as of cutoff | Pending Withdrawals Queue exposure |
| `last_transaction_at` | `TIMESTAMP` | `Yes` | `MAX(created_at)` in `Wallet_Transactions` `<= snapshot_date_utc` | Dormant balance / breakage analysis |

---

## H8. Physical Implementation, Indexing & Verification Notes (`PROPOSED`)

### H8.1 Recommended Physical Constraints & Indexes
To operationalize Work Package L (Data Quality Control Framework) and Work Package N (Developer Handoff) at the database layer:
- **Unique & Idempotency Constraints:**
  - `Feature_Events`: `PRIMARY KEY (event_id)`, composite index `(user_id, occurred_at DESC)` and `(session_id, sequence_number)`.
  - `Referrals`: `UNIQUE (referred_user_id) WHERE referred_user_id IS NOT NULL`, `CHECK (referred_user_id IS NULL OR referring_user_id <> referred_user_id)`.
  - `Wallet_Transactions`: `UNIQUE (reward_id) WHERE transaction_type = 'reward_credit' AND reward_id IS NOT NULL`.
  - `Withdrawals`: `UNIQUE (transaction_id)` on the anchor debit entry; `CHECK (requested_amount > 0)`.
  - `User_Badges`: `UNIQUE (user_id, badge_id)` (for non-repeatable badges).
  - `Mission_Activity`: `UNIQUE (user_id, mission_id, cycle_key)` (when repeatable cycles are used).
- **Timestamp & Numeric Guards:**
  - Store all timestamps as timezone-aware UTC (`TIMESTAMPTZ`) to prevent local-timezone drift across Android/iOS/Web clients.
  - Enforce `CHECK (reward_amount >= 0)` on `Rewards` and `CHECK (amount >= 0)` on `Wallet_Transactions` (using `transaction_type` to govern sign direction in `reward_ledger`).

### H8.2 Engineering Verification Gates (Traceable to `Assumption_Verification_Reg`)
Before converting any `PROPOSED` table or FK into production migrations, engineering must verify:
1. **`A001` (Telemetry Keys):** Confirm whether client/backend services currently emit immutable `event_id` and `session_id` across all 15 features.
2. **`A002` (Ledger Immutability):** Confirm whether `Wallet_Transactions` enforces append-only rows with `related_transaction_id` rather than in-place status overwrites.
3. **`A003` (Core Table Existence):** Verify current production implementation status of `Rewards`, `Withdrawals`, `Referrals`, `Missions`, `Badges`, and `Levels`.
4. **`A004` (Referral Conversion Rule):** Lock the exact business event(s) that transition `Referrals.status` from `Registered` to `Activated` and `Converted`.
5. **`A005` (3P Callback Granularity):** Confirm which ad/survey/offerwall partners provide webhook failure codes to populate `Task_Activity.failure_reason_category`.
6. **`A006` (Withdrawal Debit Timing & Intermediate Timestamps):** Verify whether wallet debit occurs on `withdrawal_requested` (making `Withdrawals.transaction_id` `NOT NULL`) or upon `withdrawal_processing`/`completed`, and confirm separate `processed_at` tracking.
7. **`A007` (Account Status Enforcement):** Clarify whether `Suspended` / `Inactive` accounts are blocked from `Sessions` creation at auth middleware or updated asynchronously.
8. **`A008` (Support Integration):** Determine if Help Center / Support tickets (`Work Package G` candidate entity) share `Users.user_id` for joining withdrawal delays to support volume.
