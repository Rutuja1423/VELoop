# VELOOP Rewards — Work Package N: Developer Analytics Handoff

> **PROPOSED implementation specification — requires engineering review and approval.**
>
> **Document ID:** `WP-N-DEV-HANDOFF` | **Version:** `1.0.0-proposed` | **Target Product:** VELOOP Rewards Ecosystem
> **Alignment:** Work Package F (`Event_Tracking_Plan`), Work Package G (`Data_Dictionary`), Work Package I (`KPI_Catalogue`), Work Package L (`DQ_Controls`), Work Package S (`Assumption_Verification_Reg`)
> **Data Policy Notice:** All current VELOOP data workbooks (`VELoop_Rewards_Data_01.xlsx`, `VELOOP_Simulated_User_Behavior_1000.xlsx`) are **strictly simulated**. No event defined in this specification may be claimed as already instrumented in production until verified by Engineering (`A001`–`A008`).

---

## N0. How to Use This Document

This specification is the **engineering contract** between Product Analytics and Full-Stack / Mobile / Data Engineering for VELOOP Rewards telemetry. It translates analytical requirements from Work Packages A–M into implementable JSON payloads, schema validation constraints, deduplication keys, dead-letter routing rules, and testable QA acceptance criteria.

### Audience & Responsibilities

| Engineering Team | Primary Sections | Core Implementation Responsibility |
| :--- | :--- | :--- |
| **Frontend / Mobile (Web, Android, iOS)** | N1, N2, N4 (`frontend` events), N5 | Generate client `event_id` (UUID v4), maintain `session_id` and monotonic `event_sequence`, emit UI discovery/intent events (`task_viewed`, `task_opened`, `onboarding_started`), and forward `platform` + `app_version` headers on API calls. |
| **Backend Services (Auth, Tasks, Rewards, Wallet, Payouts, Referrals)** | N1, N3, N4 (`backend`/`system` events), N5 | Emit authoritative state-transition events only **after** database commit or validated callback; generate deterministic/unique IDs (`user_id`, `activity_id`, `reward_id`, `transaction_id`, `withdrawal_id`, `referral_id`); never trust client-submitted reward amounts or ledger states. |
| **Data / Platform Engineering** | N1, N3, N5, N6 | Enforce ingestion schema validation, operate two-tier deduplication (hot-path idempotency + warehouse `MERGE`), route failures/duplicates to the Dead Letter Queue (DLQ), isolate `data_environment` (`production` vs `simulated`), and strip/block PII. |
| **QA / SDET** | N4, N5, N6 | Execute automated schema, idempotency, state-machine, and negative/DLQ tests against staging endpoints prior to production release. |

### Implementation Principles (Non-Negotiable)

1. **Authoritative Source Rule:** Money, rewards, withdrawals, referrals, and validated completions **must** be emitted server-side (`backend` or `system`) after persistence—never solely from the client UI.
2. **Environment Isolation (`DQC-03` / `GAP-11`):** Every payload/record ingested into the raw pipeline must tag `data_environment` (`"production"` vs `"simulated"`). Simulated QA test runs must never mix into production analytical marts.
3. **Zero Unnecessary PII (`B2 Privacy Guard` / `GAP-10`):** Never transmit `email`, `full_name`, `phone_number`, `password`, `auth_token`, `api_key`, `upi_vpa`, `bank_account_number`, `card_number`, or raw IP addresses inside analytics event payloads.
4. **Proposed Status & Open Engineering Verifications:** Every event and taxonomy marked **Proposed** requires Engineering sign-off. Specifically resolve open assumptions **`A001`** (`event_id`/`session_id` generation), **`A002`** (Wallet `transaction_id`/`related_transaction_id`), **`A003`** (Rewards/Withdrawals/Referrals DB tables), **`A004`** (Referral Activation definition), **`A005`** (3P partner webhook failure codes), and **`A006`** (Withdrawal `processing_timestamp`) during design review.
5. **Scope Note (31 Prompt Events + 1 Tracking Plan Parity Event):** Section N4 specifies all **31 explicitly named events** across the 7 product domains (`REQ-N-001` through `REQ-N-031`), plus **`withdrawal_reversed` (`REQ-N-032`)** for 100% parity with the 32-event `Event_Tracking_Plan` (Work Package F) and KPI #28 (`Withdrawal Rejection & Reversal Rate`).

### Quick-Reference Event Index

| Req ID | Event Name | Domain | Source | Priority | `session_id` Requirement |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `REQ-N-001` | `user_registered` | Account | `backend` | Critical | Required (if interactive) / Nullable (async OAuth) |
| `REQ-N-002` | `user_logged_in` | Account | `backend` | Critical | Required |
| `REQ-N-003` | `user_logged_out` | Account | `backend` / `frontend` | Medium | Required |
| `REQ-N-004` | `onboarding_started` | Account | `frontend` | High | Required |
| `REQ-N-005` | `onboarding_completed` | Account | `backend` / `frontend` | High | Required |
| `REQ-N-006` | `task_viewed` | Tasks | `frontend` | Medium | Required |
| `REQ-N-007` | `task_opened` | Tasks | `frontend` | Medium | Required |
| `REQ-N-008` | `task_started` | Tasks | `backend` | High | Required |
| `REQ-N-009` | `task_completed` | Tasks | `backend` | Critical | Required (propagated from `task_started` context) |
| `REQ-N-010` | `task_failed` | Tasks | `backend` / `frontend` | High | Required (propagated from `task_started` context) |
| `REQ-N-011` | `reward_credited` | Rewards | `system` | Critical | Nullable (async reward engine / 3P callback) |
| `REQ-N-012` | `reward_pending` | Rewards | `system` | High | Nullable (async reward engine / 3P callback) |
| `REQ-N-013` | `reward_reversed` | Rewards | `system` | Critical | Nullable (async audit / clawback) |
| `REQ-N-014` | `daily_reward_claimed` | Engagement | `backend` | High | Required |
| `REQ-N-015` | `streak_updated` | Engagement | `system` | High | Nullable (daily UTC cron resets may lack session) |
| `REQ-N-016` | `mission_started` | Engagement | `backend` | Medium | Required |
| `REQ-N-017` | `mission_completed` | Engagement | `system` | High | Nullable (async task completion trigger) |
| `REQ-N-018` | `badge_earned` | Engagement | `system` | Medium | Nullable (async rule evaluation) |
| `REQ-N-019` | `spin_started` | Engagement | `backend` | High | Required |
| `REQ-N-020` | `spin_completed` | Engagement | `backend` | High | Required |
| `REQ-N-021` | `referral_created` | Referrals | `backend` | High | Required |
| `REQ-N-022` | `referral_registered` | Referrals | `backend` | Critical | Nullable (referrer is not in invitee's session) |
| `REQ-N-023` | `referral_activated` | Referrals | `system` | Critical | Nullable (triggered by invitee action) |
| `REQ-N-024` | `referral_converted` | Referrals | `system` | Critical | Nullable (triggered by referrer bonus credit) |
| `REQ-N-025` | `wallet_transaction_created` | Wallet | `backend` | Critical | Nullable (async reward/payout ledger entries) |
| `REQ-N-026` | `wallet_transaction_completed` | Wallet | `backend` | Critical | Nullable (async settlement) |
| `REQ-N-027` | `wallet_transaction_reversed` | Wallet | `backend` | Critical | Nullable (async reversal/adjustment) |
| `REQ-N-028` | `withdrawal_requested` | Withdrawals | `backend` | Critical | Required |
| `REQ-N-029` | `withdrawal_processing` | Withdrawals | `system` | High | Nullable (ops batch / payout queue worker) |
| `REQ-N-030` | `withdrawal_completed` | Withdrawals | `system` | Critical | Nullable (payment rail webhook) |
| `REQ-N-031` | `withdrawal_rejected` | Withdrawals | `system` | Critical | Nullable (ops / compliance / rail rejection) |
| `REQ-N-032` | `withdrawal_reversed` | Withdrawals | `system` | Critical | Nullable (post-processing rail rollback) |

---

## N1. Global Event Standards

Every single telemetry event emitted by any VELOOP client SDK, backend microservice, or asynchronous system worker **MUST** conform to the global envelope schema below. Events missing required base fields or failing field validation must be rejected at the ingestion gateway (`DQC-02`) and routed to the Dead Letter Queue.

### Mandatory Base Fields

| Field | Type | Required | Description | Example | Validation |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `event_id` | `string` (UUID v4) | **Yes** | Globally unique immutable identifier for this specific event emission, generated at event creation time by the emitting client or backend service. Used as the primary idempotency key (`A001`). | `"550e8400-e29b-41d4-a716-446655440000"` | Non-null; exact UUID v4 regex `^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$` (case-insensitive normalized to lowercase). |
| `event_name` | `string` | **Yes** | Standardized event identifier following the `object_action` naming convention (`N2`). | `"task_completed"` | Non-null; lowercase `snake_case` regex `^[a-z]+(?:_[a-z]+)*_[a-z]+$`; must exist in the approved `Event_Tracking_Plan` registry (`DQC-02`); trimmed of leading/trailing whitespace. |
| `user_id` | `string` | **Yes** | Stable, immutable, non-PII user primary key persisted by Auth Service (`Users.user_id`). Never reuse across deleted accounts and never substitute email, phone, or display name. | `"VLUSR000001"` or `"usr_01J9X7K2M8P4Q"` | Non-null; length `6–64`; trimmed; regex `^[A-Za-z0-9_-]{6,64}$`; must not match email pattern (`@`). |
| `session_id` | `string` (UUID v4) \| `null` | **Conditional (Yes on interactive events)** | Identifier grouping continuous user activity within a single app/web session. Generated at login/session start and rotated on explicit logout or inactivity timeout (recommended 30 min idle). Nullable **only** for asynchronous backend/system events where no interactive client session exists. | `"7c9e6679-7425-40de-944b-e07fc1f90ae7"` | Required non-null UUID v4 (or `SESS#######` in simulated harness) for all `frontend` and interactive `backend` events; if `null` on async `system` events, must be explicitly serialized as JSON `null` (never `""` or `"N/A"`). |
| `timestamp` | `string` (ISO 8601 UTC) | **Yes** | Exact UTC wall-clock timestamp when the event occurred at its authoritative source. Always UTC (`Z`); never local device timezone offsets without normalization. | `"2024-01-15T10:30:00.000Z"` | Non-null; strict ISO 8601 UTC regex `^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$`; valid calendar date/time (rejects `"N/A"`, `"2026-14-02 12:00"` per `DQ-002`); drift check `<= ingested_at + 300s`. |
| `platform` | `enum` | **Yes** | Originating client platform of the user action or triggering request context. For async `system` jobs, propagate the platform recorded on the originating entity (`task_activity`, `withdrawal`, etc.) or user's latest authenticated session. | `"android"` | Non-null; lowercase exact enum `["android", "ios", "web"]`. Reject/normalize display labels like `"Android App"` or `"Web"` at SDK/gateway boundary (`DQC-01`). |
| `app_version` | `string` (SemVer) | **Yes** | Semantic version of the VELOOP client application (`MAJOR.MINOR.PATCH`). Backend/system workers without a live client request propagate the originating entity's client `app_version` or `"0.0.0-server"` when system-initiated (e.g. midnight cron). | `"1.4.2"` | Non-null; regex `^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$`. |
| `event_sequence` | `integer` | **Yes** | Monotonically increasing per-session counter (`1, 2, 3, ...`) incremented for every event emitted within a `session_id` to preserve deterministic ordering during sub-millisecond bursts (`WB2` `sequence_number` rule). Set to `0` when `session_id` is `null` on async system events. | `14` | Non-null integer `>= 0`; strictly `>= 1` whenever `session_id` is non-null; per-session uniqueness recommended when generated by single client/session sequencer. |

### Recommended Global Context Metadata (Pipeline Governance Fields)

While the 8 base fields above are mandatory on **every** event, engineering should include two lightweight governance attributes on the ingestion envelope so `DQC-03` and `DQC-06` function cleanly:

| Field | Type | Required | Description | Example | Validation |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `data_environment` | `enum` | **Yes (at Ingestion)** | Isolates production telemetry from staging/QA/simulated datasets (`GAP-11`, `DQC-03`). | `"production"` | Enum `["production", "staging", "simulated"]`; warehouse tables enforce `WHERE data_environment = 'production'` for live BI. |
| `schema_version` | `string` | **Recommended** | Contract version of the event payload for backwards-compatible evolution (Work Package Q). | `"1.0.0"` | SemVer string; defaults to `"1.0.0"`. |

### Canonical JSON Event Wire Format

Engineers should transmit events as a flat JSON object (or an envelope with `properties` flattened at ingestion) so SQL/JSON-schema validators can evaluate required base fields and event-specific fields uniformly:

```json
{
  "event_id": "550e8400-e29b-41d4-a716-446655440000",
  "event_name": "task_completed",
  "user_id": "VLUSR000138",
  "session_id": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  "timestamp": "2026-08-30T19:11:45.120Z",
  "platform": "android",
  "app_version": "1.4.2",
  "event_sequence": 12,
  "data_environment": "production",
  "activity_id": "ACT0000003",
  "task_id": "TASK0039",
  "task_type": "advertisement",
  "provider_name": "internal",
  "reward_amount": 25.00,
  "reward_unit": "VEs",
  "duration_seconds": 42,
  "validation_status": "passed"
}
```

### Cross-Cutting Validation & Normalization Rules (`DQC-01` – `DQC-05`)

1. **String Hygiene:** Trim leading and trailing whitespace on all string values before schema validation (`EVQ` lesson: `'success '` with a trailing space broke downstream exact-match aggregations in simulated audit data).
2. **Case Normalization:** Lowercase all `event_name`, `platform`, `event_id` (UUID), and enum slug fields (`task_type`, `validation_status`, `failure_category`, `method`, etc.) prior to validation/storage (`GAP-08`: `'missions'` vs `'Missions'`). Currency unit display codes (`VEs`, `Gems`, `Tokens`, `XP`) preserve canonical casing defined in `Data_Dictionary`.
3. **Timestamp Immutability:** `timestamp` represents when the event occurred, not when an ETL batch processed it. Capture `ingested_at` separately in the raw landing table for latency monitoring.
4. **Numeric Precision:** Monetary/reward quantities (`amount`, `reward_amount`) must be represented as non-negative decimals (`>= 0`, `DECIMAL(18, 6)` in SQL; avoid binary floating-point rounding drift) unless explicitly specified as a signed delta. Durations (`duration_seconds`, `session_duration_seconds`, `processing_duration_seconds`) must be `>= 0`.

---

## N2. Event Naming Convention

### Pattern: `object_action`

All VELOOP analytics events follow the strict two-part **`object_action`** pattern in lowercase `snake_case`:

- **`object`** — The primary VELOOP domain entity or sub-entity being acted upon or transitioning state:
  - Core entities: `user`, `onboarding`, `task`, `reward`, `daily_reward`, `streak`, `mission`, `badge`, `spin`, `referral`, `wallet_transaction`, `withdrawal`
- **`action`** — A past-tense (or active-progressive state) verb describing the discrete event that occurred:
  - Lifecycle verbs: `registered`, `logged_in`, `logged_out`, `viewed`, `opened`, `started`, `completed`, `failed`, `pending`, `credited`, `reversed`, `claimed`, `updated`, `earned`, `created`, `activated`, `converted`, `requested`, `processing`, `rejected`

### Concrete Examples

| `object` | `action` | Resulting `event_name` | Meaning |
| :--- | :--- | :--- | :--- |
| `task` | `completed` | `task_completed` | A task attempt passed validation and completed. |
| `reward` | `credited` | `reward_credited` | A validated reward was officially credited to the user's wallet. |
| `withdrawal` | `requested` | `withdrawal_requested` | A user submitted a new payout request. |
| `wallet_transaction` | `reversed` | `wallet_transaction_reversed` | A settled/pending wallet ledger entry was negated by a reversal transaction. |
| `referral` | `activated` | `referral_activated` | A referred user met the qualifying product activation rule. |

### Why `object_action` Is Mandatory

1. **Consistent:** Eliminates ad-hoc mixtures of verbs-first (`click_task`), nouns-only (`withdrawal`), and camelCase (`rewardCredited`) across web, Android, iOS, and backend repositories.
2. **Grep-able & Prefix-Searchable:** Searching codebase telemetry or SQL logs for `task_` immediately surfaces the full funnel (`task_viewed`, `task_opened`, `task_started`, `task_completed`, `task_failed`); searching `_reversed` surfaces all clawbacks/rollbacks across domains (`reward_reversed`, `wallet_transaction_reversed`, `withdrawal_reversed`).
3. **Self-Documenting:** Engineers, analysts, and PMs immediately understand *which table/entity* owns the event and *which state transition* triggered it without inspecting SDK source code.
4. **Regex-Enforceable at CI/CD & Ingestion:** Enforced by `^[a-z]+(?:_[a-z]+)*_[a-z]+$` plus allow-list check against the `Event_Tracking_Plan`.

### Naming Anti-Patterns (Prohibited)

| Rejected Name | Violation | Approved Replacement |
| :--- | :--- | :--- |
| `TaskCompleted` / `taskCompleted` | PascalCase / camelCase breaks case-sensitive SQL & `snake_case` contract | `task_completed` |
| `complete_task` / `start_spin` | `action_object` ordering prevents entity-prefix grouping | `task_completed`, `spin_started` |
| `task_complete_success` / `task_fail_timeout` | Encodes status/reason inside `event_name` instead of payload fields (`validation_status`, `failure_category`) | `task_completed`, `task_failed` |
| `earn_reward` / `get_money` | Ambiguous entity; conflates earning activity with ledger settlement | `reward_credited` |
| `withdrawal_status_change` | Generic catch-all event obscures state transitions in funnel queries | `withdrawal_processing`, `withdrawal_completed`, `withdrawal_rejected` |

---

## N3. Deduplication Strategy

Simulated audit testing (`DQ-001` in `Users_Messy_Audit` and `10_Event_Data_Quality_Audit` in WB2) demonstrated that mobile network retries, webhook redeliveries, and double-taps introduce duplicate `event_id`s and duplicate business events unless enforced both at ingestion and at business-key grain.

### 1. Three-Layer Idempotency Model

1. **Global Transport Idempotency (`event_id`):**
   - Every event carries a client/server-generated UUID v4 `event_id`.
   - If the exact same `event_id` is delivered multiple times (e.g., mobile SDK offline queue retry after timeout, Kafka/SQS at-least-once redelivery, webhook retry), **only the first valid occurrence is persisted** to the canonical raw event table.
   - The ingestion API must still return HTTP `200 OK` / `202 Accepted` with `"status": "duplicate_ignored"` to stop client retry loops, while asynchronously logging the suppressed duplicate to the DLQ audit stream (or duplicate-audit counter) for observability.

2. **Business-Key Semantic Deduplication (Preventing Double Counting Across Distinct `event_id`s):**
   - Network retries on client forms or double-submitted API requests can sometimes mint a **new** `event_id` for the **same** business action. Semantic dedup keys prevent KPI inflation:
   - **`task_completed`:** Deduplicate on composite key **`(user_id, task_id, session_id)` within a 24-hour rolling window** (and additionally enforce `1:1` uniqueness on `activity_id` when `activity_id` is supplied by `task_started`). If a user repeats the same task across a *new* `session_id` after cooldown, it produces a distinct `(user_id, task_id, session_id)` tuple; within the same session (or duplicate webhook callbacks for the same attempt within 24h), only the **first** `task_completed` is retained.
   - **`reward_credited`:** Deduplicate strictly on **`(user_id, source_activity_id)`** (in addition to `event_id` and `reward_id`). **Invariant:** Exactly **one** `reward_credited` record may ever exist per `(user_id, source_activity_id)` so a user is never double-credited and Finance never double-counts gross reward issuance.
   - **Domain-Specific Business Dedup Keys (Summary):**

| Event Group | Primary Semantic Deduplication Key | Window / Constraint |
| :--- | :--- | :--- |
| `user_registered` | `(user_id)` | Permanent (1 registration per user) |
| `user_logged_in`, `user_logged_out` | `(user_id, session_id, event_name)` | Per session |
| `onboarding_started`, `onboarding_completed` | `(user_id, event_name)` | Permanent (1 per user lifecycle, or per onboarding version) |
| `task_viewed`, `task_opened` | `(user_id, task_id, session_id, event_name)` | Per session (prevents scroll-bounce inflation) |
| `task_started`, `task_failed` | `(user_id, activity_id, event_name)` | Permanent per `activity_id` |
| `task_completed` | `(user_id, task_id, session_id)` **+ 24h window** (and unique `activity_id`) | 24-hour rolling window / per `activity_id` |
| `reward_pending`, `reward_credited` | `(user_id, source_activity_id, event_name)` (plus `reward_id`) | Permanent (1 reward per activity) |
| `reward_reversed` | `(original_reward_id)` (or `(reward_id)`) | Permanent per reversal entry |
| `daily_reward_claimed` | `(user_id, UTC_DATE(timestamp))` | 1 claim per UTC calendar day |
| `streak_updated` | `(user_id, streak_type, UTC_DATE(timestamp), new_streak)` | 1 state transition per streak change |
| `mission_started`, `mission_completed` | `(user_id, mission_id, mission_cycle_id, event_name)` | 1 per mission cycle |
| `badge_earned` | `(user_id, badge_id)` | Permanent (1 award per badge per user) |
| `spin_started`, `spin_completed` | `(spin_id, event_name)` | Permanent per `spin_id` |
| `referral_created` | `(referral_id)` | Permanent per `referral_id` |
| `referral_registered`, `referral_activated`, `referral_converted` | `(referral_id, event_name)` and `(referred_user_id, event_name)` | Permanent (1 referral funnel lifecycle per referred user) |
| `wallet_transaction_created`, `_completed`, `_reversed` | `(transaction_id, event_name)` | Permanent per ledger `transaction_id` |
| `withdrawal_requested`, `_processing`, `_completed`, `_rejected`, `_reversed` | `(withdrawal_id, event_name)` | Permanent per `withdrawal_id` state transition |

### 3. Two-Tier Deduplication Architecture

```mermaid
flowchart LR
    P["Client / Backend Producer"] -->|"POST /v1/events (JSON)"| GW["Ingestion API & Schema Validator (DQC-02)"]
    GW -->|"Invalid JSON / Missing Base Field / PII Detected"| DLQ["Dead Letter Queue (DLQ)"]
    GW -->|"Schema Valid"| R1{"Redis / Fast Store: event_id exists?"}
    R1 -->|"Yes (Transport Duplicate)"| DLQ
    R1 -->|"No"| R2{"Semantic Dedup Cache (e.g. task_completed 24h / reward_credited activity)"}
    R2 -->|"Hit (Semantic Duplicate)"| DLQ
    R2 -->|"Miss (New Canonical Event)"| RAW["Raw Append-Only Event Store (tagged data_environment)"]
    RAW -->|"Batch / Stream MERGE (DQC-04)"| WH["Analytical Warehouse (Unique Key Constraints)"]
    DLQ -->|"Monitoring & Alerts"| OPS["Data / Backend Eng Triage & Replay"]
```

### 4. Reference Implementation (Redis Hot-Path + Warehouse SQL `MERGE`)

```sql
-- Analytical Warehouse Dedup View / Materialization Pattern (PostgreSQL / BigQuery / Snowflake equivalent)
-- 1. Transport-level dedup by event_id
-- 2. Business-key semantic dedup for task_completed (24h window) & reward_credited (1 per activity)

WITH ranked_events AS (
    SELECT
        *,
        ROW_NUMBER() OVER (
            PARTITION BY event_id
            ORDER BY ingested_at ASC
        ) AS rn_event_id
    FROM raw_events
    WHERE data_environment = 'production'
),
valid_unique_events AS (
    SELECT * FROM ranked_events WHERE rn_event_id = 1
),
dedup_task_completed AS (
    SELECT
        *,
        LAG(event_timestamp) OVER (
            PARTITION BY user_id, task_id, session_id
            ORDER BY event_timestamp ASC
        ) AS prev_session_task_ts
    FROM valid_unique_events
    WHERE event_name = 'task_completed'
)
SELECT *
FROM dedup_task_completed
WHERE prev_session_task_ts IS NULL
   OR event_timestamp >= prev_session_task_ts + INTERVAL '24 hours';
```

### 5. Dead Letter Queue (DLQ) Specification

Every event rejected by **schema validation** or **duplicate detection** must be written to an isolated DLQ store (e.g., `veloop_analytics_dlq` topic/table) so engineering can audit client bugs without corrupting analytical metrics.

| DLQ Field | Type | Description |
| :--- | :--- | :--- |
| `dlq_id` | `string` (UUID v4) | Unique identifier for the DLQ entry. |
| `rejected_at` | `string` (ISO 8601 UTC) | Timestamp when ingestion rejected the payload. |
| `rejection_stage` | `enum` | `schema_validation` \| `pii_guard` \| `event_id_duplicate` \| `semantic_duplicate` \| `state_transition_error` |
| `rejection_code` | `string` | Machine-readable error code (e.g., `ERR_MISSING_BASE_FIELD`, `ERR_INVALID_UTC_TIMESTAMP`, `ERR_DUP_EVENT_ID`, `ERR_DUP_TASK_24H`, `ERR_DUP_REWARD_ACTIVITY`). |
| `dedup_key` | `string` \| `null` | Exact conflicting key string (e.g., `reward:VLUSR000138:ACT0000003`) if rejected as duplicate. |
| `event_name` | `string` \| `null` | Extracted `event_name` (if parseable) for dashboard grouping. |
| `source_service` | `string` | Emitting service or SDK platform (`android`, `ios`, `web`, `reward-engine`, etc.). |
| `raw_payload` | `jsonb` | Original rejected JSON payload (with any accidentally matched PII fields redacted before persistence). |

**DLQ Operational Policy:**
- **Retention:** 30 days hot queryable storage, 90 days cold archive.
- **Alerting:** Page on-call Engineering if `schema_validation` DLQ rate exceeds **1% of total ingestion volume** in any 15-minute window, or if any `pii_guard` violation fires (zero tolerance).
- **Replay:** Schema-fixed payloads from bug-fix deployments may only be replayed after fixing the root producer bug and preserving the original `event_id` so idempotency prevents re-duplication.

---

## N4. Full Event Specifications

> **Global Field Inheritance Note:** Every event specification below **inherits all 8 Global Base Fields defined in Section N1** (`event_id`, `event_name`, `user_id`, `session_id`, `timestamp`, `platform`, `app_version`, `event_sequence`) plus `data_environment`. Event payload tables below explicitly list event-specific fields AND re-list any base fields specifically mandated in the event contract for clarity.

### Domain 1: Account & Onboarding Events (5 Events)

---
### EVENT: user_registered
**REQ-N-001**
- **Trigger:** Fired by the Authentication Service immediately after a new user account row is committed to the Auth DB (whether via email/password registration or OAuth such as Google Sign-In).
- **Source:** `backend`
- **Priority:** Critical
- **Why Needed:** Establishes the authoritative cohort start date (`registration_datetime`), links acquisition channels (`registration_source`) and referral attribution (`referral_code`), and anchors all retention, verification, and activation funnels (`GAP-05`, `BL-01`).
- **KPI Dependencies:** Total Registered Users, New Registrations, Email Verification Rate, Onboarding Completion Rate, Referral Registrations.

**Payload:**
| Field | Type | Required | Example | Validation Rule |
| :--- | :--- | :--- | :--- | :--- |
| `user_id` | `string` | Yes | `"VLUSR000001"` | Global base field; immutable Auth primary key; must be unique across all `user_registered` events. |
| `timestamp` | `string` (ISO 8601 UTC) | Yes | `"2026-06-10T07:14:00.000Z"` | Global base field; UTC registration commit time; immutable once persisted (`DQ-003`). |
| `platform` | `enum` | Yes | `"web"` | Global base field; `["android", "ios", "web"]`. |
| `registration_source` | `enum` | Yes | `"organic_search"` | Non-null normalized enum: `["organic_search", "direct", "social_media", "referral", "whatsapp", "telegram", "other"]` (fallback to `"direct"` if UTM absent, `DQ-005`). |
| `account_created_via` | `enum` | Yes | `"web_registration"` | Non-null enum: `["web_registration", "google_sign_in", "apple_sign_in", "mobile_otp"]` (`Proposed`). |
| `referral_code` | `string` \| `null` | No (Nullable) | `"VL850800"` | Nullable; if present, regex `^VL[0-9]{6}$` (or system referral token), trimmed, and must not belong to the registering user (`referrer != user_id`). |
| `email_verification_status` | `enum` | Yes | `"pending"` | Non-null initial state: `["pending", "verified"]` (OAuth providers typically start `"verified"`). |
| `country` | `string` | No | `"IN"` | ISO 3166-1 alpha-2 country code (e.g., `"IN"`), derived via GeoIP at signup without storing raw IP. |

**Deduplication Rule:** Deduplicate on `event_id` at ingestion AND enforce permanent 1:1 uniqueness on **`user_id`** (`1 user_registered event per user_id`). Reject subsequent attempts to DLQ (`DQ-001`).

**Acceptance Tests:**
- Given a brand-new user completes signup via Google Sign-In on Android with a valid invite code `VL850800` When the Auth Service commits the user record to PostgreSQL Then exactly one `user_registered` event with `user_id`, `registration_source="referral"`, `account_created_via="google_sign_in"`, `platform="android"`, `referral_code="VL850800"`, a valid UTC `timestamp`, and zero PII fields (`email`, `full_name` excluded) should be recorded.

---
### EVENT: user_logged_in
**REQ-N-002**
- **Trigger:** Fired by the Authentication Service immediately when a valid session/access token is issued upon successful user authentication (password, OTP, or OAuth refresh/sign-in).
- **Source:** `backend`
- **Priority:** Critical
- **Why Needed:** Drives DAU/MAU, returning user retention, session duration boundaries, device/OS segmentation, and fixes stale-login gaps (`DQ-008`, `A007`).
- **KPI Dependencies:** Daily Active Users (DAU), Monthly Active Users (MAU), Returning Users, Inactive Users (30d), Repeat Usage Rate (7d).

**Payload:**
| Field | Type | Required | Example | Validation Rule |
| :--- | :--- | :--- | :--- | :--- |
| `user_id` | `string` | Yes | `"VLUSR000001"` | Global base field; must exist in `Users` table (`DQC-05`). |
| `session_id` | `string` (UUID v4) | Yes | `"7c9e6679-7425-40de-944b-e07fc1f90ae7"` | Global base field; newly minted session UUID v4; non-null. |
| `platform` | `enum` | Yes | `"android"` | Global base field; `["android", "ios", "web"]`. |
| `login_method` | `enum` | Yes | `"google_sign_in"` | Non-null enum: `["email_password", "google_sign_in", "apple_sign_in", "mobile_otp", "biometric", "session_refresh"]` (`Proposed`). |
| `device_type` | `enum` | Yes | `"android"` | Non-null normalized enum: `["android", "ios", "windows", "macos", "linux"]`. |
| `is_first_login` | `boolean` | No | `false` | `true` if this is the user's first login after `user_registered`; `false` otherwise. |

**Deduplication Rule:** Deduplicate on `event_id` at ingestion AND semantic key **`(user_id, session_id, "user_logged_in")`** so token reissue within the same `session_id` does not inflate login counts.

**Acceptance Tests:**
- Given an existing verified user authenticates with Google Sign-In on iOS When the Auth Service mints a new session token Then exactly one `user_logged_in` event with non-null `user_id`, newly generated `session_id`, `login_method="google_sign_in"`, `platform="ios"`, `event_sequence=1`, and UTC `timestamp >= registration_datetime` should be recorded.

---
### EVENT: user_logged_out
**REQ-N-003**
- **Trigger:** Fired when the user explicitly clicks "Log Out" in the UI OR when the Auth Service explicitly revokes/terminates an active session token (including explicit idle timeout sweep if tracked).
- **Source:** `backend` / `frontend` (prefer `backend` on `/auth/logout` endpoint; fallback `frontend` flush before local storage clear)
- **Priority:** Medium
- **Why Needed:** Establishes explicit session termination timestamps and accurate `session_duration_seconds` instead of relying purely on inferred last-event heuristics.
- **KPI Dependencies:** Session Duration Accuracy (supporting User Engagement & Feature Session Density).

**Payload:**
| Field | Type | Required | Example | Validation Rule |
| :--- | :--- | :--- | :--- | :--- |
| `user_id` | `string` | Yes | `"VLUSR000001"` | Global base field; non-null. |
| `session_id` | `string` (UUID v4) | Yes | `"7c9e6679-7425-40de-944b-e07fc1f90ae7"` | Global base field; must match the active `session_id` created at `user_logged_in`. |
| `session_duration_seconds` | `integer` | Yes | `845` | Non-null integer `>= 0` (computed as `logout_timestamp - session_start_timestamp` in seconds; capped/flagged if > 86,400s). |
| `logout_reason` | `enum` | No | `"user_initiated"` | Enum: `["user_initiated", "idle_timeout", "token_revoked", "security_reset"]` (`Proposed`). Defaults to `"user_initiated"`. |

**Deduplication Rule:** Deduplicate on `event_id` AND semantic key **`(user_id, session_id, "user_logged_out")`** (at most 1 logout event per session).

**Acceptance Tests:**
- Given an authenticated user has been active in session `7c9e6679-...` for 845 seconds When the user taps "Log Out" and `/auth/logout` invalidates the refresh token Then exactly one `user_logged_out` event with `user_id`, `session_id="7c9e6679-..."`, `session_duration_seconds=845`, and `logout_reason="user_initiated"` should be recorded.

---
### EVENT: onboarding_started
**REQ-N-004**
- **Trigger:** Fired once when a newly registered user lands on and renders Step 1 of the VELOOP onboarding flow during their first login after registration (`onboarding_status` transitions from `Not Started` to `Started`).
- **Source:** `frontend` (confirmed via initial state update on `backend` if synced)
- **Priority:** High
- **Why Needed:** Separates newly registered users who never reach the product experience (auth/verification drop-off) from users who enter onboarding (`B2 Onboarding`).
- **KPI Dependencies:** Onboarding Completion Rate (funnel denominator / step drop-off), Email Verification Rate (post-verify entry).

**Payload:**
| Field | Type | Required | Example | Validation Rule |
| :--- | :--- | :--- | :--- | :--- |
| `session_id` | `string` (UUID v4) | Yes | `"7c9e6679-7425-40de-944b-e07fc1f90ae7"` | Global base field; non-null. |
| `onboarding_version` | `string` | Yes | `"v2.1"` | Non-empty string matching active onboarding flow config (e.g., `^v\d+(\.\d+)?$`). |
| `entry_step` | `string` | Yes | `"welcome_tour"` | Non-empty lowercase `snake_case` identifier of the first rendered onboarding step. |
| `total_steps` | `integer` | No | `4` | Integer `>= 1`. |

**Deduplication Rule:** Deduplicate on `event_id` AND semantic key **`(user_id, onboarding_version, "onboarding_started")`** (or `(user_id, session_id, "onboarding_started")` if re-entry across sessions is permitted) so back-button navigation inside Step 1 does not emit duplicate starts.

**Acceptance Tests:**
- Given a newly registered user logs in for the first time with `onboarding_status="Not Started"` When Step 1 (`welcome_tour`) of onboarding v2.1 renders on Web Then exactly one `onboarding_started` event with `platform="web"`, `onboarding_version="v2.1"`, `entry_step="welcome_tour"`, and valid `session_id` should be recorded.

---
### EVENT: onboarding_completed
**REQ-N-005**
- **Trigger:** Fired when the user submits the final required step of the onboarding flow and the backend updates `Users.onboarding_status = 'Completed'`.
- **Source:** `backend` / `frontend` (prefer `backend` upon `POST /onboarding/complete` commit)
- **Priority:** High
- **Why Needed:** Measures activation readiness, onboarding completion rate, and time-to-complete (`B2 Onboarding`), diagnosing UX friction before a user earns their first reward.
- **KPI Dependencies:** Onboarding Completion Rate.

**Payload:**
| Field | Type | Required | Example | Validation Rule |
| :--- | :--- | :--- | :--- | :--- |
| `session_id` | `string` (UUID v4) | Yes | `"7c9e6679-7425-40de-944b-e07fc1f90ae7"` | Global base field; non-null. |
| `onboarding_version` | `string` | Yes | `"v2.1"` | Must match the `onboarding_version` started in `onboarding_started`. |
| `steps_completed` | `integer` | Yes | `4` | Integer `>= 1` and `<= total_steps`. |
| `total_steps` | `integer` | Yes | `4` | Integer `>= 1`. |
| `duration_seconds` | `integer` | Yes | `118` | Integer `>= 0` (elapsed seconds from `onboarding_started` to completion). |
| `skipped_optional_steps` | `integer` | No | `0` | Integer `>= 0`. |

**Deduplication Rule:** Deduplicate on `event_id` AND permanently on **`(user_id, onboarding_version, "onboarding_completed")`** (a user can only complete a given onboarding version once).

**Acceptance Tests:**
- Given a user in `onboarding_status="Started"` finishes the 4th and final step of onboarding v2.1 after 118 seconds When the backend persists `onboarding_status="Completed"` Then exactly one `onboarding_completed` event with `steps_completed=4`, `total_steps=4`, and `duration_seconds=118` should be recorded.

---

### Domain 2: Tasks & Earning Activity Events (5 Events)

---
### EVENT: task_viewed
**REQ-N-006**
- **Trigger:** Fired when an earning task card becomes visibly rendered within the user's viewport (`>= 50%` card area visible for `>= 500ms`) on the Tasks / Earn feed.
- **Source:** `frontend`
- **Priority:** Medium
- **Why Needed:** Establishes top-of-funnel task discovery (`C1`: Discovery -> Start -> Completion), measures catalog visibility by feed position, and distinguishes low demand from low inventory (`Task Discovery-to-Start Rate`).
- **KPI Dependencies:** Task Discovery-to-Start Rate, Feature Adoption Rate, Feature Usage Frequency.

**Payload:**
| Field | Type | Required | Example | Validation Rule |
| :--- | :--- | :--- | :--- | :--- |
| `session_id` | `string` (UUID v4) | Yes | `"7c9e6679-7425-40de-944b-e07fc1f90ae7"` | Global base field; non-null. |
| `task_id` | `string` | Yes | `"TASK0039"` | Non-null identifier matching `Tasks.task_id`. |
| `task_type` | `enum` | Yes | `"advertisement"` | Non-null normalized enum: `["advertisement", "survey", "app_task", "game", "mission", "social_activity", "promotional_task", "captcha"]`. |
| `provider_name` | `string` | No | `"internal"` | Lowercase string (`"internal"` or approved 3P partner slug). |
| `position_index` | `integer` | No | `2` | Zero-based or one-based integer `>= 0` representing rank in feed. |
| `surface_area` | `enum` | No | `"earn_feed"` | Enum: `["earn_feed", "home_carousel", "mission_detail", "notification_deep_link"]` (`Proposed`). |

**Deduplication Rule:** Deduplicate on `event_id` AND per-session view key **`(user_id, task_id, session_id, "task_viewed")`** so scrolling up and down past the same task card within one session does not multiply impressions.

**Acceptance Tests:**
- Given an active user scrolls the Earn Feed and task card `TASK0039` stays `>= 50%` visible for `500ms` at slot 2 When the client intersection observer triggers Then exactly one `task_viewed` event for `(user_id, TASK0039, session_id)` with `position_index=2` should be recorded, even if the user scrolls away and back in the same session.

---
### EVENT: task_opened
**REQ-N-007**
- **Trigger:** Fired when the user taps/clicks a task card to open the task detail/instructions modal or screen before beginning execution.
- **Source:** `frontend`
- **Priority:** Medium
- **Why Needed:** Separates passive feed scrolling (`task_viewed`) from active earning intent (`task_opened`) and pre-start drop-off (e.g., users declining tasks once they read requirements or payout terms).
- **KPI Dependencies:** Task Open-to-Start Rate, Feature Adoption Rate.

**Payload:**
| Field | Type | Required | Example | Validation Rule |
| :--- | :--- | :--- | :--- | :--- |
| `session_id` | `string` (UUID v4) | Yes | `"7c9e6679-7425-40de-944b-e07fc1f90ae7"` | Global base field; non-null. |
| `task_id` | `string` | Yes | `"TASK0039"` | Non-null identifier matching `Tasks.task_id`. |
| `task_type` | `enum` | Yes | `"survey"` | Non-null normalized enum (`advertisement`, `survey`, `app_task`, `game`, `mission`, `social_activity`, `promotional_task`, `captcha`). |
| `provider_name` | `string` | No | `"partner_survey_a"` | Lowercase string (`"internal"` or approved 3P partner slug). |
| `expected_reward_amount` | `decimal` | No | `50.00` | Numeric `>= 0`. |
| `expected_reward_unit` | `enum` | No | `"VEs"` | Enum: `["VEs", "Gems", "Tokens", "XP"]`. |

**Deduplication Rule:** Deduplicate on `event_id` AND **`(user_id, task_id, session_id, "task_opened")`** (or allow multiple opens only if separated by a distinct `task_started`/`task_failed` cycle).

**Acceptance Tests:**
- Given a user sees `TASK0039` on the Earn Feed When the user taps the card and the task instruction modal renders Then exactly one `task_opened` event with `task_id="TASK0039"`, `task_type`, and `session_id` should be recorded.

---
### EVENT: task_started
**REQ-N-008**
- **Trigger:** Fired by the Task Execution Service when the user clicks "Start Task" and the backend issues a new `activity_id` representing a discrete task attempt (prior to launching internal task UI or redirecting to a 3P partner URL).
- **Source:** `backend` (with client request context)
- **Priority:** High
- **Why Needed:** Mints the immutable `activity_id` key used to join attempts to completions, failures, and rewards (`C1`, `C4`), forming the true denominator for `Task Completion Rate` and `Task Failure Rate`.
- **KPI Dependencies:** Task Starts, Task Completion Rate, Task Failure & Abandonment Rate, Daily Active Users (DAU).

**Payload:**
| Field | Type | Required | Example | Validation Rule |
| :--- | :--- | :--- | :--- | :--- |
| `session_id` | `string` (UUID v4) | Yes | `"7c9e6679-7425-40de-944b-e07fc1f90ae7"` | Global base field; non-null. |
| `activity_id` | `string` (UUID / `ACT#######`) | Yes | `"ACT0000003"` | Globally unique, non-null attempt identifier generated by backend Task Execution Service. |
| `task_id` | `string` | Yes | `"TASK0071"` | Non-null identifier matching `Tasks.task_id`. |
| `task_type` | `enum` | Yes | `"app_task"` | Non-null normalized enum (`advertisement`, `survey`, `app_task`, `game`, `mission`, `social_activity`, `promotional_task`, `captcha`). |
| `provider_name` | `string` | Yes | `"internal"` | Non-null lowercase string (`"internal"` or approved 3P partner slug; `GAP-06`). |
| `expected_reward_amount` | `decimal` | Yes | `25.00` | Numeric `>= 0`. |
| `expected_reward_unit` | `enum` | Yes | `"VEs"` | Enum: `["VEs", "Gems", "Tokens", "XP"]`. |

**Deduplication Rule:** Deduplicate on `event_id` AND **`(activity_id, "task_started")`** (strictly 1 start event per `activity_id`). Double-clicks on "Start Task" within 5 seconds must return the existing active `activity_id` rather than minting duplicate attempts.

**Acceptance Tests:**
- Given a user opens `TASK0071` and clicks "Start Task" When the backend Task Execution Service creates a `Task_Activity` record with `activity_id="ACT0000003"` and `status="Started"` Then exactly one `task_started` event with `activity_id="ACT0000003"`, `task_id="TASK0071"`, `provider_name`, and `expected_reward_amount` should be recorded.

---
### EVENT: task_completed
**REQ-N-009**
- **Trigger:** Fired by Backend Validation Service only after a task attempt passes the applicable validation process (internal completion check or verified third-party S2S postback callback). Note: `task_completed` indicates valid **task completion**, which is analytically distinct from `reward_credited` (`C3`).
- **Source:** `backend`
- **Priority:** Critical
- **Why Needed:** Measures verified earning fulfillment without trusting client-side completion signals, links execution duration (`duration_seconds`), and isolates third-party validation quality (`A005`, `GAP-03`).
- **KPI Dependencies:** Task Completions, Task Completion Rate, Daily Active Users (DAU), Repeat Usage Rate (7d).

**Payload:**
| Field | Type | Required | Example | Validation Rule |
| :--- | :--- | :--- | :--- | :--- |
| `activity_id` | `string` | Yes | `"ACT0000003"` | Non-null unique attempt ID matching prior `task_started.activity_id`. |
| `task_id` | `string` | Yes | `"TASK0071"` | Non-null identifier matching `Tasks.task_id`. |
| `task_type` | `enum` | Yes | `"survey"` | Non-null normalized enum (`advertisement`, `survey`, `app_task`, `game`, `mission`, `social_activity`, `promotional_task`, `captcha`). |
| `reward_amount` | `decimal` | Yes | `25.00` | Numeric `>= 0`; up to 6 decimal places. |
| `reward_unit` | `enum` | Yes | `"VEs"` | Non-null enum: `["VEs", "Gems", "Tokens", "XP"]`. |
| `duration_seconds` | `integer` | Yes | `140` | Non-null integer `>= 0` (`completed_at - started_at`). |
| `validation_status` | `enum` | Yes | `"passed"` | Non-null normalized enum: `["passed"]` (only `passed` tasks emit `task_completed`; pending 3P confirmation emits `reward_pending`, failed emits `task_failed`). |
| `provider_name` | `string` | Yes | `"partner_survey_a"` | Non-null lowercase string (`"internal"` or approved 3P partner slug). |
| `session_id` | `string` (UUID v4) | Yes | `"7c9e6679-7425-40de-944b-e07fc1f90ae7"` | Propagated from the originating `task_started.session_id` so 24h session-scoped deduplication succeeds even on async S2S callbacks. |

**Deduplication Rule:** Deduplicate on `event_id` AND **`(user_id, task_id, session_id)` within a 24-hour window** (as well as unique `activity_id`). Repeated completion callbacks for the same `(user_id, task_id, session_id)` within 24 hours are routed to DLQ (`ERR_DUP_TASK_24H`).

**Acceptance Tests:**
- Given user `VLUSR000980` started `TASK0071` (`activity_id="ACT0000003"`) in `session_id="7c9e6679-..."` When the Validation Service confirms `validation_status="passed"` after 140 seconds Then exactly one `task_completed` event with `task_id="TASK0071"`, `task_type="survey"`, `reward_amount=25.00`, `reward_unit="VEs"`, `duration_seconds=140`, and `validation_status="passed"` should be recorded, and a second duplicate submission within 24 hours for the same `(user_id, task_id, session_id)` is rejected to DLQ.

---
### EVENT: task_failed
**REQ-N-010**
- **Trigger:** Fired when an active task attempt (`task_started`) terminates unsuccessfully due to internal/3P validation failure, partner callback error, task timeout, unavailability, or explicit user abandonment (`C2`).
- **Source:** `backend` / `frontend` (backend for validation/timeout/3P errors; frontend/backend timeout sweep for user abandonment)
- **Priority:** High
- **Why Needed:** Diagnoses whether drop-offs stem from broken 3P tracking webhooks (`tracking_failed`), user drop-off (`user_abandoned`), or product bugs (`system_error`) (`BL-08`, `A005`).
- **KPI Dependencies:** Task Failure & Abandonment Rate, Task Completion Rate.

**Payload:**
| Field | Type | Required | Example | Validation Rule |
| :--- | :--- | :--- | :--- | :--- |
| `activity_id` | `string` | Yes | `"ACT0000004"` | Non-null attempt ID matching prior `task_started.activity_id`. |
| `task_id` | `string` | Yes | `"TASK0071"` | Non-null identifier matching `Tasks.task_id`. |
| `task_type` | `enum` | Yes | `"survey"` | Non-null normalized enum (`advertisement`, `survey`, `app_task`, `game`, `mission`, `social_activity`, `promotional_task`, `captcha`). |
| `failure_code` | `string` | Yes | `"ERR_3P_CALLBACK_TIMEOUT"` | Non-null uppercase machine code (`^[A-Z0-9_]{3,64}$`). **`[PROPOSED]`** — standardize with Backend/Partner Eng (`C2`: do not fabricate non-existent partner codes). |
| `failure_category` | `enum` | Yes | `"tracking_failed"` | Non-null normalized enum **`[PROPOSED]`**: `["user_abandoned", "task_unavailable", "validation_failed", "tracking_failed", "timeout", "system_error"]`. |
| `provider_name` | `string` | Yes | `"partner_survey_a"` | Non-null lowercase string (`"internal"` or approved 3P partner slug). |
| `duration_seconds` | `integer` | No | `35` | Integer `>= 0` from `task_started` to failure/abandonment. |
| `provider_error_flag` | `boolean` | No | `true` | `true` if caused by external partner/network failure; `false` if user/internal. |

**Deduplication Rule:** Deduplicate on `event_id` AND **`(activity_id, "task_failed")`** (and mutually exclusive with `task_completed`: if `task_completed` already settled for `activity_id`, reject late `task_failed` to DLQ unless a reversal/clawback workflow applies).

**Acceptance Tests:**
- Given user `VLUSR000980` started `TASK0071` (`activity_id="ACT0000004"`) and a third-party survey callback times out after 300s When the Validation Service marks the attempt failed Then exactly one `task_failed` event with `activity_id="ACT0000004"`, `failure_category="tracking_failed"`, and `failure_code="ERR_3P_CALLBACK_TIMEOUT"` should be recorded.

---

### Domain 3: Rewards Engine Events (3 Events)

---
### EVENT: reward_credited
**REQ-N-011**
- **Trigger:** Fired by the Reward Engine strictly after a reward is confirmed, committed, and posted to the user's wallet balance (either immediately upon internal validation or upon transition from `reward_pending` once 3P confirmation clears).
- **Source:** `system` (Reward Engine)
- **Priority:** Critical
- **Why Needed:** Enforces the separation between "user completed an activity" (`task_completed`) and "VELOOP officially owes/credited the reward" (`C3`, `GAP-03`), ensuring accurate financial liability reporting across multi-unit rewards (`VEs`, `Gems`, `Tokens`, `XP`).
- **KPI Dependencies:** Reward Credits Count & Volume, Reward Transactions Count, Reward Activity by Feature, Wallet Credit Volume.

**Payload:**
| Field | Type | Required | Example | Validation Rule |
| :--- | :--- | :--- | :--- | :--- |
| `reward_id` | `string` | Yes | `"REW0000001"` | Globally unique, non-null reward record ID (`Rewards.reward_id`). |
| `amount` | `decimal` | Yes | `25.00` | Numeric strictly `> 0` (`DECIMAL(18, 6)`). Never negative (`reward_reversed` handles clawbacks). |
| `unit` | `enum` | Yes | `"VEs"` | Non-null enum: `["VEs", "Gems", "Tokens", "XP"]`. (Note: BI must never sum across distinct `unit` values.) |
| `source_activity_id` | `string` | Yes | `"ACT0000003"` | Non-null reference to the originating `activity_id`, `claim_id`, `mission_id`, `spin_id`, or `referral_id`. |
| `source_feature` | `enum` | Yes | `"Watch Ads"` | Non-null canonical feature name from `Feature_Usage`: `["Watch Ads", "Tasks", "Tap & Earn", "Mining Rewards", "Daily Reward", "Streak Rewards", "Spin the Wheel", "Missions", "Badges", "Level System", "Referral", "Follow & Earn", "CAPTCHA"]`. |
| `transaction_id` | `string` | Conditional | `"TXN0000001"` | Required non-null `Wallet_Transactions.transaction_id` when `unit` is a wallet currency (`VEs`, `Gems`, `Tokens`); nullable for `XP`. |

**Deduplication Rule:** Deduplicate on `event_id` AND **`reward_id`** AND strictly on **`(user_id, source_activity_id)`** — **exactly one `reward_credited` event per `(user_id, source_activity_id)`**. Any second credit attempt for the same `(user_id, source_activity_id)` must be blocked by a DB unique constraint and routed to the DLQ (`ERR_DUP_REWARD_ACTIVITY`).

**Acceptance Tests:**
- Given user `VLUSR000138` passes validation for `source_activity_id="ACT0000003"` (`Watch Ads`, 25.00 `VEs`) When the Reward Engine confirms and credits the wallet ledger (`TXN0000001`) Then exactly one `reward_credited` event with `reward_id="REW0000001"`, `amount=25.00`, `unit="VEs"`, `source_activity_id="ACT0000003"`, and `transaction_id="TXN0000001"` should be recorded, and a retry for `(VLUSR000138, ACT0000003)` is suppressed to DLQ.

---
### EVENT: reward_pending
**REQ-N-012**
- **Trigger:** Fired by the Reward Engine when a user finishes an activity that requires asynchronous third-party validation, partner postback settlement, or manual eligibility review before funds can be credited to the wallet.
- **Source:** `system` (Reward Engine)
- **Priority:** High
- **Why Needed:** Prevents inflating earned balances with unconfirmed rewards while enabling Ops/Finance to track pending liability queues and third-party callback latency (`C3`, `C4`).
- **KPI Dependencies:** Reward Transactions Count, Pending Reward Volume (supporting Rewards Dashboard 4).

**Payload:**
| Field | Type | Required | Example | Validation Rule |
| :--- | :--- | :--- | :--- | :--- |
| `reward_id` | `string` | Yes | `"REW0000002"` | Unique reward record ID (`Rewards.reward_id`). |
| `amount` | `decimal` | Yes | `120.00` | Numeric strictly `> 0`. |
| `unit` | `enum` | Yes | `"VEs"` | Non-null enum: `["VEs", "Gems", "Tokens", "XP"]`. |
| `source_activity_id` | `string` | Yes | `"ACT0000099"` | Non-null reference to the originating `activity_id` or `referral_id`. |
| `source_feature` | `enum` | Yes | `"Tasks"` | Non-null canonical `source_feature` enum. |
| `provider_name` | `string` | Yes | `"partner_offerwall_b"` | Non-null lowercase partner identifier or `"internal"`. |
| `pending_reason` | `enum` | No | `"awaiting_3p_callback"` | Enum **`[PROPOSED]`**: `["awaiting_3p_callback", "manual_review", "cooldown_hold"]`. |

**Deduplication Rule:** Deduplicate on `event_id` AND **`(user_id, source_activity_id, "reward_pending")`** (and `reward_id`).

**Acceptance Tests:**
- Given user `VLUSR000138` finishes an external offerwall task (`ACT0000099`) whose partner callback takes up to 24 hours When the Reward Engine places the 120.00 `VEs` payout into Pending hold Then exactly one `reward_pending` event with `reward_id="REW0000002"`, `amount=120.00`, `unit="VEs"`, `source_activity_id="ACT0000099"`, and `provider_name="partner_offerwall_b"` should be recorded.

---
### EVENT: reward_reversed
**REQ-N-013**
- **Trigger:** Fired by the Reward Engine when a previously credited reward is clawed back, invalidated by a third-party partner chargeback/reversal callback, or corrected by an administrative adjustment (`C3`).
- **Source:** `system` (Reward Engine)
- **Priority:** Critical
- **Why Needed:** Enables accurate net reward liability (`Gross Credits - Reversals`), quantifies third-party partner quality/chargeback leakage, and preserves an immutable audit trail without deleting historical `reward_credited` rows.
- **KPI Dependencies:** Reward Reversal Rate, Reward Transactions Count, Wallet Reversal Volume.

**Payload:**
| Field | Type | Required | Example | Validation Rule |
| :--- | :--- | :--- | :--- | :--- |
| `reward_id` | `string` | Yes | `"REW0000003"` | Unique ID of this new reversal record (distinct from `original_reward_id`). |
| `original_reward_id` | `string` | Yes | `"REW0000001"` | Non-null foreign key referencing an existing `reward_credited.reward_id`. |
| `amount` | `decimal` | Yes | `25.00` | Positive magnitude `> 0` representing the reversed quantity (direction is defined by `reward_reversed` event semantics). |
| `unit` | `enum` | Yes | `"VEs"` | Must match `original_reward_id.unit`: `["VEs", "Gems", "Tokens", "XP"]`. |
| `source_activity_id` | `string` | Yes | `"ACT0000003"` | Reference to the original activity ID. |
| `transaction_id` | `string` | Conditional | `"TXN0000009"` | Required non-null linked wallet reversal `transaction_id` when `unit` is a wallet currency (`VEs`, `Gems`, `Tokens`). |
| `reversal_reason` | `enum` | Yes | `"partner_chargeback"` | Non-null structured category **`[PROPOSED]`**: `["partner_chargeback", "validation_revoked", "duplicate_credit_correction", "policy_violation", "system_adjustment"]` (never invent confidential security thresholds). |

**Deduplication Rule:** Deduplicate on `event_id` AND **`(original_reward_id, "reward_reversed")`** (unless partial adjustments are explicitly supported, in which case deduplicate on `reward_id` and validate cumulative reversed `amount <= original_reward.amount`).

**Acceptance Tests:**
- Given reward `REW0000001` (25.00 `VEs` for `ACT0000003`) was previously credited and the 3P offerwall sends an invalidation webhook When the Reward Engine posts the reversal and linked wallet debit `TXN0000009` Then exactly one `reward_reversed` event with `original_reward_id="REW0000001"`, `amount=25.00`, `unit="VEs"`, `transaction_id="TXN0000009"`, and `reversal_reason="partner_chargeback"` should be recorded.
