# VELOOP Rewards — Work Package O: Data Pipeline Architecture & Operating Model
> **PROPOSED architecture — practical for a small team, scalable when justified**

**Document Status:** `Proposed` (Blueprint Deliverable 16 / Work Package O)  
**Target Team Profile:** Small, cross-functional developing product team (Backend, Mobile/Web, Data Analyst/Engineer, Product)  
**Companion Work Packages:** Work Package F (32-Event Tracking Plan), Work Package G (Data Dictionary), Work Package H (Logical Data Model), Work Package K & L (DQ Audit & 6-Layer Controls), Work Package M (7 Dashboard Blueprints), Work Package N (Developer Handoff), Work Package P (Privacy & Governance), Work Package Q (Change Management), Work Package S (Assumption Register)

> [!IMPORTANT]
> **Authenticity, Status & Environment Separation Notice**
> - All pipeline components, endpoints, tables, marts, and SLAs in this document are **Proposed** architectural specifications and have **not** yet been verified as running in VELOOP production (`A001`–`A008` remain *To Be Verified*).
> - Any throughput figures (such as `< 10M events/month`) are **illustrative capacity planning thresholds** used to size infrastructure appropriately, **not** actual VELOOP production traffic or user statistics.
> - Every ingested event and downstream table must carry `data_environment` (`PRODUCTION` vs `SIMULATED` / `STAGING`) to enforce **Rule 12 / DQC-03**: simulated QA datasets must never silently mix into production analytics.

---

## O0. Design Principles

VELOOP Rewards is an actively developing online rewards and engagement ecosystem spanning user accounts, earning tasks (ads, surveys, games, missions, spins, streaks), dual/multi-unit reward ledgers (`VEs`, `Gems`, `Tokens`, `XP`), wallet transactions, payout withdrawals, and multi-stage referrals. Because the product and team are still lean, the data pipeline must obey four foundational engineering principles:

1. **Keep it simple — don't over-engineer for a product still in development**
   - Avoid distributed streaming clusters (Kafka + Flink + Spark + managed enterprise warehouses) before product traffic or query latency demands them.
   - Standardize on proven, low-ops primitives (a single HTTP ingestion endpoint, one lightweight queue, PostgreSQL with partitioned tables, and version-controlled SQL/`dbt` models) that one Backend Engineer and one Data Analyst/Engineer can run and understand completely.

2. **Prioritize reliability over complexity**
   - Financial-adjacent events (`reward_credited`, `wallet_transaction_*`, `withdrawal_*`) must never be silently dropped or double-counted.
   - Prefer an **append-only raw log**, **idempotent keys** (`event_id`, `transaction_id`, `activity_id`, `withdrawal_id`), and **explicit dead-letter quarantine** over clever in-memory stream joins that lose state on container restarts.
   - Authority separation: client apps emit UX interaction events (`task_viewed`, `task_opened`), whereas Backend services and verified webhooks are the sole authority for reward credits, wallet mutations, and withdrawal state transitions.

3. **Each layer should be independently testable**
   - **Collection** can be tested via HTTP contract tests (`POST /api/v1/events`) without touching analytical marts.
   - **Raw Storage** can be inspected and replayed without side effects.
   - **Validation** rules (`DQC-02`, `DQC-04`) can be unit-tested directly against intentionally messy fixtures (such as VELOOP's `Users_Messy_Audit` and `10_Event_Data_Quality_Audit` test cases `DQ-001`..`DQ-016` and `EVQ-001`..`EVQ-010`).
   - **Transformation & Marts** can be verified via deterministic SQL assertions (`DQC-05`: zero orphan FKs, `completed_task_count <= task_count`, balanced ledger reversals) before dashboards ever read them.

4. **Data freshness SLAs should match business need**
   - VELOOP does not need sub-second real-time analytics dashboards.
   - Operational visibility (withdrawal pending queues, spike in `task_failed` after an ad-network update, DLQ surges) benefits from **5–15 minute** freshness.
   - Executive cohort trends, retention, and financial reconciliation marts are well served by **hourly** refreshes and closed daily digests by **06:00 UTC**.

---

## O1. Architecture Overview

The pipeline follows an 8-stage linear flow with an explicit dead-letter side branch at Validation so bad payloads never stall healthy events or pollute downstream BI metrics.

### Mermaid Flow Diagram

```mermaid
flowchart TD
    VELOOP_APP["VELOOP_APP — Mobile, Web, Backend, Auth, 3P Webhooks"]
    EVENT_COLLECTION["EVENT_COLLECTION — POST /api/v1/events + API Key Auth + Redis/SQS Queue"]
    RAW_STORAGE["RAW_STORAGE — PostgreSQL Append-Only raw_events (90d Hot / 2y Cold)"]
    VALIDATION["VALIDATION — Schema, User ID, UTC, Dedup, Ranges, Enums"]
    DLQ["dead_letter_events — Quarantine Table + Failure Reason + Alerting"]
    TRANSFORMATION["TRANSFORMATION — 5m Operational & Hourly Marts (SQL/dbt)"]
    ANALYTICAL_LAYER["ANALYTICAL_LAYER — Daily Summary, Task Facts, Wallet, Withdrawals, Referrals"]
    BI_DASHBOARD["BI_DASHBOARD — Metabase / Looker Studio / Redash (7 WP-M Dashboards)"]
    BUSINESS_REPORTING["BUSINESS_REPORTING — 06:00 UTC Daily Digests, Ops & Executive KPIs"]

    VELOOP_APP -->|HTTPS JSON Batch / S2S Events| EVENT_COLLECTION
    EVENT_COLLECTION -->|202 Accepted + Async Worker Drain| RAW_STORAGE
    RAW_STORAGE -->|Incremental Unprocessed Scan| VALIDATION
    VALIDATION -->|Failed Checks| DLQ
    DLQ -.->|Manual Triage & Replay after Fix| VALIDATION
    VALIDATION -->|Validated Events + PII Stripped| TRANSFORMATION
    TRANSFORMATION -->|Idempotent Upserts & DQC-05 Tests| ANALYTICAL_LAYER
    ANALYTICAL_LAYER -->|Read-Only BI Role Queries| BI_DASHBOARD
    BI_DASHBOARD -->|Scheduled Exports & SLA Banners| BUSINESS_REPORTING
```

### ASCII Architecture Diagram

```text
+------------------------------------------------------------------------------+
|  1. VELOOP_APP (Source Systems & Event Producers)                            |
|  - Mobile App (Android/iOS)   - Web App               - VELOOP Backend API   |
|  - Authentication Service     - 3P Ad Network S2S     - 3P Survey S2S        |
+--------------------------------------+---------------------------------------+
                                       | POST /api/v1/events (up to 100/batch)
                                       v
+------------------------------------------------------------------------------+
|  2. EVENT_COLLECTION (Ingestion Gateway + Buffer)                            |
|  - App API Key Header Check + TLS + Basic Envelope Check -> 202 Accepted     |
|  - Lightweight Queue: Redis Streams/List (MVP) or AWS SQS                    |
+--------------------------------------+---------------------------------------+
                                       | Async Batch Consumer
                                       v
+------------------------------------------------------------------------------+
|  3. RAW_STORAGE (Immutable Source of Record)                                 |
|  - PostgreSQL Partitioned Table: raw_events (append-only, never updated)     |
|  - Retains 90 days Hot (NVMe) + 2 years Cold (Compressed Parquet/JSONL S3)   |
+--------------------------------------+---------------------------------------+
                                       | Incremental Micro-Batch (< 5 min)
                                       v
+------------------------------------------------------------------------------+
|  4. VALIDATION (Automated Quality Gate - DQC-02 / DQC-04)                    |
|  - Schema & Types  - User ID FK  - UTC Window (not future, <=24h)            |
|  - event_id Dedup  - Ranges (>0) - Controlled Enums + Case/Trim              |
+------------------+-----------------------------------+-----------------------+
                   | PASS                              | FAIL
                   v                                   v
+------------------------------------+  +--------------------------------------+
| 5. TRANSFORMATION (SQL / dbt Core) |  | dead_letter_events (Quarantine)      |
| - 5-min Ops: users, sessions,      |  | - Stores payload + rule + severity   |
|   task_activity, rewards, wallet,  |  | - Triggers alert if > 100 events     |
|   withdrawals, referrals, events   |  | - Supports fixed-rule replay         |
| - Strips PII before analytical use |  +--------------------------------------+
+------------------+-----------------+
                   | Hourly Aggregation + DQC-05 Assertions
                   v
+------------------------------------------------------------------------------+
|  6. ANALYTICAL_LAYER (5 Governed Star/Mart Tables)                           |
|  - user_daily_summary         - task_completion_facts                        |
|  - wallet_balance_snapshots   - withdrawal_pipeline    - referral_funnel     |
+--------------------------------------+---------------------------------------+
                                       | Read-Only BI Connection (Never Raw!)
                                       v
+------------------------------------------------------------------------------+
|  7. BI_DASHBOARD (Metabase Primary / Looker Studio / Redash)                 |
|  - 7 Work Package M Dashboards + Freshness Timestamp & Env Badge (DQC-06)    |
+--------------------------------------+---------------------------------------+
                                       | Scheduled Push by 06:00 UTC
                                       v
+------------------------------------------------------------------------------+
|  8. BUSINESS_REPORTING (Decisions & Operations)                              |
|  - Daily KPI Digest  - Payout Queue Ops  - Weekly Product & Growth Reviews   |
+------------------------------------------------------------------------------+
```

---

## O2. Source Systems

VELOOP events originate across six distinct systems. To uphold **Work Package C4 (Third-Party Dependency)** and **Work Package L (DQC-01)**, client-side telemetry and server-side financial/state transitions are strictly separated.

| System | Type | Events Produced | Integration Method | Owner |
| :--- | :--- | :--- | :--- | :--- |
| **VELOOP Mobile App (Android/iOS)** | Client Application | `onboarding_started`, `task_viewed`, `task_opened`, `task_started` (UX start), `task_failed` (client abandon/timeout), `user_logged_out`, UI navigation & help-article opens | Embedded lightweight tracking SDK batching JSON to `POST /api/v1/events` (HTTPS) | Mobile Engineering |
| **VELOOP Web App** | Client Application | Same client UX events as Mobile (`onboarding_started`, `task_viewed`, `task_opened`, `task_started`, `task_failed`), plus web referral landing & `account_created_via` context | Browser JS/TS SDK batching JSON via `fetch`/`sendBeacon` to `POST /api/v1/events` | Web / Frontend Engineering |
| **VELOOP Backend API** | Core Backend Service | `task_completed`, `task_failed` (validation/system), `reward_pending`, `reward_credited`, `reward_reversed`, `daily_reward_claimed`, `streak_updated`, `mission_started`, `mission_completed`, `badge_earned`, `spin_started`, `spin_completed`, `wallet_transaction_created`, `wallet_transaction_completed`, `wallet_transaction_reversed`, `withdrawal_requested`, `withdrawal_processing`, `withdrawal_completed`, `withdrawal_rejected`, `withdrawal_reversed`, `referral_created`, `referral_activated`, `referral_converted` | Internal service emitter publishing directly to collection queue (or internal `POST /api/v1/events` with service auth) | Backend Engineering |
| **Authentication Service** | Identity & Access Service | `user_registered`, `user_logged_in`, `user_logged_out` (token revocation), `referral_registered` (signup attribution link) | Auth lifecycle hooks emitting synchronously to internal queue / collector endpoint | Backend / Auth Engineering |
| **Third-Party Ad Networks** | External Partner (S2S) | Ad view/offer completion callbacks, fraud/chargeback notifications -> translated by VELOOP backend into `task_completed`, `task_failed` (`Tracking Failed` / `Validation Failed`), `reward_credited`, or `reward_reversed` | Signed server-to-server (S2S) HTTPS webhook callbacks to VELOOP Backend Webhook Receiver (never direct from 3P to analytics DB) | Backend / Partnerships |
| **Third-Party Survey Platforms** | External Partner (S2S) | Survey completion, screen-out / quota-full, and disqualification callbacks -> translated by VELOOP backend into `task_completed`, `task_failed`, `reward_pending`, `reward_credited`, or `reward_reversed` | Signed server-to-server (S2S) HTTPS webhook callbacks to VELOOP Backend Webhook Receiver | Backend / Partnerships |

### Source Authority & Open Verification Dependencies
- **Never trust the client for money or rewards:** Mobile and Web apps must never emit `reward_credited`, `wallet_transaction_*`, or `withdrawal_*` events. Even if a client sends a spoofed payload, the validation/authorization rule rejects financial event names coming from public app API keys.
- **Third-party callback normalization (Work Package C4 & `A005`):** External ad networks and survey providers use inconsistent status codes and variable latency. VELOOP's Backend Webhook Receiver verifies partner signatures, maps partner statuses into VELOOP's standardized `failure_reason_category` (`User Abandoned`, `Task Unavailable`, `Validation Failed`, `Tracking Failed`, `Timeout`, `System Error`), and then emits standardized `object_action` events.
- **Unverified Source Hooks (`To Be Verified`):** Per Work Package S (`A001`–`A006`, `A008`), Engineering must confirm whether Auth, Wallet, Withdrawal, and Support services currently generate stable `event_id`, `session_id`, `transaction_id`, and `processing_timestamp` values before pre-launch launch gates close.

---

## O3. Event Collection Layer

### Architecture Options Evaluation (Small Developing Team)

| Option | Description | Pros | Cons | Verdict |
| :--- | :--- | :--- | :--- | :--- |
| **Option A: Segment** | Managed Customer Data Platform (CDP) SDK + routing | Zero ingestion server maintenance; pre-built mobile/web SDKs; easy future destination fan-out | Monthly Tracked User (MTU) pricing spikes unpredictably on rewards apps with high micro-event volume (`task_viewed`, spins, taps); adds external vendor lock-in; awkward for strict internal ledger reconciliation | Not recommended for MVP |
| **Option B: Custom HTTP Endpoint + Queue** | Self-hosted `POST /api/v1/events` endpoint backed by Redis/SQS | Full control over schema, `data_environment` tags, PII stripping, and idempotency; pennies-per-million cost; works uniformly for Mobile, Web, and Backend S2S events; zero vendor lock-in | Engineering owns endpoint uptime, rate limiting, and small client batching wrapper (~150 lines of code) | **Recommended** |
| **Option C: Amplitude / Mixpanel** | All-in-one SaaS product analytics & hosted dashboards | Rapid self-serve funnel/retention charts out of the box without building a warehouse | Poor fit for double-entry wallet ledger reconciliation (`related_transaction_id`), withdrawal queue SLA monitoring, and strict SQL governance (`DQC-05`); expensive as MTU/event volume grows | Not recommended as primary warehouse |

### Recommended MVP Design
Deploy a **stateless, lightweight HTTP ingestion service** (`POST /api/v1/events` behind existing API load balancer/reverse proxy) that validates the API key header and outer JSON envelope, stamps `received_at` (UTC) and `source_ip`, and immediately pushes the batch onto a **durable message queue** (`Redis` with AOF persistence / Redis Streams for single-VPS/container simplicity, or `AWS SQS` if already on AWS). A background worker drains the queue into PostgreSQL `raw_events`.

This decouples user-facing API latency from database write spikes and gives the small team a natural shock absorber during traffic bursts or database maintenance.

### Collection Endpoint Specification

| Attribute | Specification | Notes |
| :--- | :--- | :--- |
| **Endpoint** | `POST /api/v1/events` | Served over TLS 1.2+ only; versioned path `/v1/` supports non-breaking evolution (`WP-Q`). |
| **Authentication** | App API key in header (`X-VELOOP-App-Key`) | Separate scoped keys per producer class (`mobile-client`, `web-client`, `backend-internal`). Client keys **cannot** emit server-authoritative events (`reward_credited`, `wallet_transaction_*`, `withdrawal_*`). Secrets live exclusively in environment/secret manager—never committed to code or docs. |
| **Batch Support** | Up to **100 events per request** | Request body carries a top-level `events` array (`1 <= length <= 100`) and max HTTP payload limit of `512 KB`. Keeps mobile battery/network overhead low while bounding worker memory. |
| **Response** | `202 Accepted` (async processing) | Returned as soon as the envelope passes structural parsing and enters the queue. Returns `400 Bad Request` on malformed JSON / batch > 100, `401/403` on invalid key, `429 Too Many Requests` under abuse rate limits, `503` if queue is unreachable. |
| **Retry Policy** | Exponential backoff, **max 3 retries** | Client SDKs and backend emitters retry only on network errors, `429`, or `5xx` (e.g., `1s -> 4s -> 16s` + random jitter up to `500ms`). Original `event_id` and `timestamp` are preserved across retries so downstream deduplication eliminates duplicates. |

### Example Request & Response Contract (`Proposed`)

**Request:** `POST /api/v1/events` with headers `Content-Type: application/json` and `X-VELOOP-App-Key: <SCOPED_PRODUCER_KEY>`

```json
{
  "app_version": "1.4.0",
  "platform": "Android App",
  "data_environment": "PRODUCTION",
  "events": [
    {
      "event_id": "550e8400-e29b-41d4-a716-446655440001",
      "event_name": "task_started",
      "user_id": "VLUSR000142",
      "session_id": "SES_20261130_98123",
      "timestamp": "2026-11-30T14:22:08.412Z",
      "status": "Started",
      "properties": {
        "activity_id": "ACT_9900182",
        "task_id": "TASK0042",
        "task_type": "Survey"
      }
    }
  ]
}
```

**Response:** `HTTP/1.1 202 Accepted`

```json
{
  "accepted_count": 1,
  "batch_id": "bat_01JE2XYZ9876",
  "received_at": "2026-11-30T14:22:08.590Z"
}
```

---

## O4. Raw Data Storage

The Raw Layer acts as VELOOP's immutable audit and replay foundation. Once an event enters `raw_events`, **it is never edited or deleted** during normal operation (`DQC-03`).

### Raw Event Log Schema (`raw_events`)

| Column | Type | Nullable | Description & Purpose |
| :--- | :--- | :--- | :--- |
| `raw_seq_id` | `BIGSERIAL` | No | Monotonic storage sequence for fast cursor-based incremental extraction (`PK` paired with `received_at` on partitioned table). |
| `event_id` | `VARCHAR(64)` | Yes (at raw) | Extracted from envelope if present; indexed non-uniquely at raw layer so duplicate deliveries are captured visibly rather than failing queue drains silently. |
| `received_at` | `TIMESTAMPTZ` | No | Server UTC timestamp when `POST /api/v1/events` accepted the payload; partition key. |
| `payload` | `JSONB` | No | Full unmodified JSON event object exactly as received from the producer. |
| `source_ip` | `INET` / `VARCHAR(64)` | Yes | Originating client/proxy IP (or truncated `/24` / salted hash per Work Package P privacy review; restricted access only, never exposed to analytics/BI). |
| `app_version` | `VARCHAR(32)` | Yes | Producer app or service build tag (e.g., `1.4.0`, `backend-2026.11.30`) for isolating version-specific bugs. |
| `data_environment` | `VARCHAR(32)` | No | Explicit environment tag (`PRODUCTION`, `STAGING`, `SIMULATED`) to prevent test data pollution (`DQC-03`). |
| `processing_status` | `VARCHAR(24)` | No | Lifecycle cursor updated *only* as metadata: `pending`, `validated`, `failed_dlq`, `deferred_retry`. Never alters `payload`. |

```sql
-- Proposed PostgreSQL MVP Raw Storage DDL (Monthly Range Partitioned)
CREATE TABLE raw_events (
    raw_seq_id        BIGSERIAL,
    event_id          VARCHAR(64),
    received_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    payload           JSONB NOT NULL,
    source_ip         VARCHAR(64),
    app_version       VARCHAR(32),
    data_environment  VARCHAR(32) NOT NULL,
    processing_status VARCHAR(24) NOT NULL DEFAULT 'pending',
    PRIMARY KEY (raw_seq_id, received_at),
    CONSTRAINT chk_raw_status CHECK (
        processing_status IN ('pending', 'validated', 'failed_dlq', 'deferred_retry')
    )
) PARTITION BY RANGE (received_at);

CREATE INDEX idx_raw_events_status_seq
    ON raw_events (processing_status, raw_seq_id)
    WHERE processing_status IN ('pending', 'deferred_retry');
```

### Storage Engine & Scale Guidance

- **MVP (`< 10M events/month`):** **PostgreSQL 15/16** with monthly range partitions (`raw_events_YYYY_MM`).
  - *Illustrative sizing:* At ~1 KB per JSONB event + overhead, 10M events/month consumes ~10–14 GB/month—easily handled by a single modest managed Postgres instance (e.g., 4 vCPU, 16 GB RAM) shared or paired with a read replica for BI.
  - Operational benefits: zero extra data store to administer, native `JSONB` operators, ACID transactional state updates on `processing_status`, and easy `DETACH PARTITION` archival.
- **At Scale (`> 10M–50M+ events/month` or multi-terabyte scan bottlenecks):** Migrate `raw_events` and analytical tables to **BigQuery** or **Snowflake** (or land raw JSONL/Parquet directly from queue to Object Storage + cloud warehouse external/loaded tables). Keep Postgres solely for transactional app state (`OLTP`).

### Retention Policy

| Tier | Window | Storage Medium | Purpose & Pruning Rule |
| :--- | :--- | :--- | :--- |
| **Hot** | **90 days** | PostgreSQL partitioned tables (`raw_events_YYYY_MM`) | Fast incremental validation, ad-hoc engineering debugging, and immediate bug-fix replay across recent cohorts. |
| **Cold** | **2 years** | Compressed Parquet / Gzipped JSONL in Object Storage (e.g., S3 / GCS) | Long-term auditability, full historical backfills if a new metric or transformation table is introduced, and compliance trace. |
| **Archival Rule** | Monthly job | Automated export + SHA-256 checksum verification | Before running `DROP TABLE raw_events_YYYY_MM` on partitions older than 90 days, verify cold archive row counts match Postgres partition row counts 100%. |

---

## O5. Validation Layer

The Validation Layer is the automated quality gate (`DQC-02` & `DQC-04`) protecting downstream tables from the exact defect categories uncovered during VELOOP's Work Package K audit (`DQ-001`..`DQ-016` and `EVQ-001`..`EVQ-010`). Every pending row in `raw_events` is evaluated before promotion to the Transformation Layer.

### Mandatory Validation Checks

| Check | Rule | On Failure | Severity |
| :--- | :--- | :--- | :--- |
| **Schema validation** | Required top-level fields (`event_id`, `event_name`, `user_id`, `timestamp`, `data_environment`) present and non-null; `event_name` exists in approved 32-event Tracking Plan and matches `^[a-z]+_[a-z_]+$`; all event-specific required properties present with expected JSON types (string/number/boolean/ISO datetime). | Reject event to `dead_letter_events` with `failure_rule = 'SCHEMA_INVALID'` and missing/mismatched field list. | **Critical** |
| **ID validation** | `user_id` is non-empty, matches `VLUSR######` (or approved UUID format), and exists in `Users` table (`users.user_id`). Exception: `user_registered` creates the user record; if an immediate post-signup event arrives before `user_registered` commits (race condition), hold in `deferred_retry` for up to 5 minutes (max 3 attempts) before failing. Also verify producer key authority (client keys cannot emit financial events). | Defer up to 5 min for new-user race; if still missing or unauthorized producer, route to `dead_letter_events` (`INVALID_USER_ID` / `UNAUTHORIZED_PRODUCER`). | **Critical** |
| **Timestamp validation** | `timestamp` parses cleanly as valid ISO-8601 UTC (`YYYY-MM-DDTHH:MM:SSZ`, eliminating malformed dates like `'2026-14-02 12:00'` or `'N/A'` in `DQ-002`); `timestamp <= received_at + 5 minutes` (small device clock-skew buffer); `timestamp >= received_at - 24 hours`. | Reject malformed or future-dated events to `dead_letter_events` (`TIMESTAMP_INVALID`). For valid UTC events `> 24h` old (e.g., offline mobile reconnect), route to `dead_letter_events` (`STALE_EVENT_GT_24H`) for explicit late-arrival review rather than silently shifting closed daily KPIs. | **High** |
| **Duplicate detection** | `event_id` uniqueness check against `validated_events` / recent dedup index (catches `EVQ-001` duplicate retries). For financial/ledger events (`wallet_transaction_created`, `wallet_transaction_completed`, `reward_credited`), also verify `transaction_id` / `reward_id` uniqueness per state. | Mark `raw_events.processing_status = 'validated'` (or `'duplicate_ignored'`) without propagating a second copy; log duplicate count metric; route payload-conflicting duplicates (same `event_id`, different payload hash) to `dead_letter_events` (`DUPLICATE_CONFLICT`). | **Critical** |
| **Value range** | Monetary/reward fields (`reward_amount`, `amount`, `requested_amount`) must be numeric and `> 0` (unless explicit reversal/adjustment schema allows negative delta with `related_transaction_id`); `duration_sec >= 0`; `new_streak >= 0`; required string fields non-empty after `TRIM()` (catches whitespace-only strings). | Reject out-of-range or empty strings to `dead_letter_events` (`VALUE_OUT_OF_RANGE`). | **High** |
| **Status values** | Normalize casing/whitespace (`TRIM()` + canonical mapping) and validate against approved controlled enums: e.g., `task_status` (`Viewed/Started/Pending/Completed/Failed/Abandoned`), `reward_status` (`Pending/Credited/Reversed/Corrected/Rejected`), `withdrawal_status` (`Requested/Processing/Completed/Rejected/Reversed`), `reward_unit` (`VEs/Gems/Tokens/XP`), `feature_name` (preventing `EVQ-002` lowercase drift and `EVQ-003` `'success '` trailing spaces). Also verify `data_environment = 'PRODUCTION'` on prod streams. | If trimming/case-normalization fixes a known formatting variant in staging/legacy clients, log warning metric + normalize; if value is not in allowed enum list or mixes `SIMULATED` into `PRODUCTION`, route to `dead_letter_events` (`INVALID_ENUM` / `ENV_MISMATCH`). | **Medium** (High for Env/Financial Status) |

### Dead Letter Quarantine Table (`dead_letter_events`)

Failed events never disappear silently; they land in `dead_letter_events` with full diagnostic context so Data and Engineering can inspect root causes and replay corrected batches.

```sql
-- Proposed Dead Letter Table for Failed Validation Events
CREATE TABLE dead_letter_events (
    dlq_id            BIGSERIAL PRIMARY KEY,
    raw_seq_id        BIGINT NOT NULL,
    received_at       TIMESTAMPTZ NOT NULL,
    event_id          VARCHAR(64),
    event_name        VARCHAR(100),
    failure_rule      VARCHAR(64) NOT NULL,
    failure_reason    TEXT NOT NULL,
    severity          VARCHAR(16) NOT NULL CHECK (severity IN ('Critical', 'High', 'Medium', 'Low')),
    raw_payload       JSONB NOT NULL,
    failed_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    replay_status     VARCHAR(24) NOT NULL DEFAULT 'open'
                      CHECK (replay_status IN ('open', 'replayed', 'ignored_permanent')),
    replayed_at       TIMESTAMPTZ
);

CREATE INDEX idx_dlq_open_failed_at ON dead_letter_events (replay_status, failed_at DESC);
```

---

## O6. Transformation Layer

Once validated (with PII fields such as `full_name`, `email`, and `source_ip` stripped or kept strictly in the restricted Auth schema per **Work Package P** and **BL-06**), events are transformed via idempotent SQL (`dbt Core` models or versioned Postgres SQL scripts) into VELOOP's core operational/analytical entity tables from **Work Package H**.

### Event-to-Table Mapping

| Target Analytical Table | Primary Key | Source Events Consumed | Transformation Logic & Integrity Rules |
| :--- | :--- | :--- | :--- |
| **`users`** | `user_id` | `user_registered`, `user_logged_in`, `onboarding_started`, `onboarding_completed`, `streak_updated`, account status updates | Upserts user profile attributes (non-PII: `country`, `state`, `city`, `platform`, `primary_device`, `acquisition_source`, `account_status`, `onboarding_status`, `current_streak_days`, `last_login_datetime`). Enforces `last_login_datetime >= registration_datetime` and flags `DQ-013` status contradictions. |
| **`sessions`** | `session_id` | `user_logged_in`, `user_logged_out`, plus all session-scoped events (`task_*`, `spin_*`, `daily_reward_claimed`, etc.) | Pairs `user_logged_in` start with explicit `user_logged_out` or 30-minute inactivity timeout boundary. Recomputes `events_in_session`, `features_used_count`, and `exit_feature` directly from `feature_events` (`EVQ-004` fix so session metrics never drift). |
| **`task_activity`** | `activity_id` | `task_viewed`, `task_opened`, `task_started`, `task_completed`, `task_failed` | Consolidates lifecycle timestamps (`task_viewed_at`, `task_started_at`, `task_completed_at`) onto a single attempt row keyed by `activity_id`. Enforces `task_completed_at >= task_started_at >= task_viewed_at`, monotonic status progression, and requires `failure_reason_category` when `task_status IN ('Failed', 'Abandoned')`. |
| **`rewards`** | `reward_id` | `reward_pending`, `reward_credited`, `reward_reversed` | Tracks reward lifecycle (`Pending -> Credited -> Reversed`) linked via `reference_activity_id` (`task_activity` / `referral_id` / `spin_id`). Distinguishes activity completion from actual financial credit (**Work Package C3**) and preserves negative/reversal rows linked via `original_reward_id`. |
| **`wallet_transactions`** | `transaction_id` | `wallet_transaction_created`, `wallet_transaction_completed`, `wallet_transaction_reversed` | Builds immutable double-entry-style ledger rows (`transaction_type`: `reward_credit`, `redemption`, `reversal`, `adjustment`, `exchange`). Enforces `related_transaction_id` presence for all reversals/adjustments (`BL-02`) and tracks `unit` (`VEs`, `Gems`, `Tokens`) separately—never summing across different units. |
| **`withdrawals`** | `withdrawal_id` | `withdrawal_requested`, `withdrawal_processing`, `withdrawal_completed`, `withdrawal_rejected`, `withdrawal_reversed` | Maintains one row per payout request capturing the **3-timestamp SLA lifecycle** (`requested_timestamp`, `processing_timestamp`, `final_timestamp`, per `BL-04` and `A006`), `payout_method`, `withdrawal_status`, and mandatory `reason_category` on `Rejected`/`Reversed`. |
| **`referrals`** | `referral_id` | `referral_created`, `referral_registered`, `referral_activated`, `referral_converted` | Tracks all 4 conversion funnel timestamps per `referral_id` (`referral_created_at <= referral_registered_at <= referral_activated_at`). Blocks self-referrals (`referring_user_id != referred_user_id`) and prevents equating registration with conversion (**Work Package E**). |
| **`feature_events`** | `event_id` | **All 32 validated events** | Retains full granular event history (scrubbed of PII), enriched with deterministic per-session `sequence_number` (`ROW_NUMBER() OVER (PARTITION BY session_id ORDER BY event_timestamp, event_id)`, fixing `EVQ-005`), normalized `feature_name`, and `data_environment`. |

### Transformation Schedule & Execution Pattern

| Cadence | Scope | Mechanism | Why This Cadence |
| :--- | :--- | :--- | :--- |
| **Near-Real-Time (5-min lag)** | Core operational entity tables (`users`, `sessions`, `task_activity`, `rewards`, `wallet_transactions`, `withdrawals`, `referrals`, `feature_events`) | Incremental watermarks (`raw_seq_id` / `validated_at`) running SQL `INSERT ... ON CONFLICT DO UPDATE` (idempotent UPSERT) every 5 minutes | Keeps operational payout queues, task failure checks, and active session views fresh within 5–15 minutes without streaming complexity. |
| **Hourly** | Aggregated marts (`O7`) + full-day reconciliation checks | `dbt run` / scheduled SQL refreshing the current UTC day (`T`) and prior UTC day (`T-1`, capturing late arrivals), followed immediately by `dbt test` (`DQC-05`) | Ensures dashboards receive consistent, pre-tested metrics on a predictable hourly cadence while keeping DB CPU low. |

---

## O7. Analytical Data Layer

The Analytical Data Layer (schema `marts`) serves denormalized, KPI-ready tables tailored directly to **Work Package I (34 KPIs)** and **Work Package M (7 Dashboards)**. Every mart enforces `DQC-05` assertions (referential integrity, non-negative bounds, and `data_environment = 'PRODUCTION'`) prior to exposing updates.

| Mart Table | Grain | Source Tables | Key Columns & Pre-Computed Metrics | Dashboards Served (WP-M) |
| :--- | :--- | :--- | :--- | :--- |
| **`user_daily_summary`** | 1 row per `(activity_date_utc, user_id)` | `users`, `sessions`, `feature_events`, `task_activity`, `rewards` | `activity_date_utc`, `user_id`, `platform`, `acquisition_source`, `sessions_count`, `events_count`, `task_count`, `completed_task_count` (`<= task_count`, fixing `EVQ-006`), `failed_task_count`, `rewards_credited_ves`, `rewards_credited_gems`, `rewards_credited_tokens`, `xp_earned`, `is_active_day`, `is_returning_user` | Executive Overview, User Analytics, Engagement |
| **`task_completion_facts`** | 1 row per `activity_id` | `task_activity`, `tasks` (catalog), `rewards`, `users` | `activity_id`, `user_id`, `task_id`, `task_type`, `provider_name`, `platform`, `task_viewed_at`, `task_started_at`, `task_completed_at`, `duration_seconds`, `task_status`, `validation_status`, `failure_reason_category`, `reward_id`, `reward_amount`, `reward_unit`, `reward_status` | Engagement, Rewards (3P Provider & Failure Breakdown) |
| **`wallet_balance_snapshots`** | 1 row per `(snapshot_date_utc, user_id, unit)` | `wallet_transactions`, `users` | `snapshot_date_utc`, `user_id`, `unit` (`VEs`/`Gems`/`Tokens`), `opening_balance`, `daily_credits`, `daily_redemptions`, `daily_reversals`, `daily_adjustments`, `closing_balance`, `txns_completed_count`, `txns_reversed_count` | Executive Overview, Wallet |
| **`withdrawal_pipeline`** | 1 row per `withdrawal_id` | `withdrawals`, `users`, `wallet_transactions` | `withdrawal_id`, `user_id`, `payout_method`, `requested_amount`, `unit`, `withdrawal_status`, `reason_category`, `requested_timestamp`, `processing_timestamp`, `final_timestamp`, `queue_wait_minutes` (`processing - requested`), `rail_processing_minutes` (`final - processing`), `total_duration_minutes`, `current_pending_age_minutes` | Executive Overview, Withdrawals (Ops Queue & SLA) |
| **`referral_funnel`** | 1 row per `referring_user_id` (plus optional cohort date view) | `referrals`, `rewards`, `users` | `referring_user_id`, `referral_code`, `referrals_created`, `referrals_registered`, `referrals_activated`, `referrals_converted`, `referrals_invalid`, `registration_rate`, `activation_rate`, `conversion_rate`, `total_referral_reward_ves`, `median_time_to_convert_hours` | Executive Overview, Referrals |

### Mart Design Rules
- **Unit Purity:** Never aggregate `VEs`, `Gems`, `Tokens`, and `XP` into a single combined `reward_total` column; keep amounts strictly separated by `unit` / `reward_unit`.
- **Pre-Publish Test Gate (`DQC-05`):** Hourly mart builds run inside a staging swap or transaction paired with automated checks (`NOT NULL` PKs, zero orphan `user_id`s, `completed_task_count <= task_count`, zero `SIMULATED` rows). If a test fails, the previous verified mart snapshot stays live and an alert fires.

---

## O8. BI / Dashboard Layer

BI tools connect **exclusively to the Analytical Data Layer (`marts.*`) via a read-only database role (`bi_reader`)**—never directly to `raw_events` or OLTP application tables. This prevents unvalidated raw JSON scans from degrading production performance and guarantees that every chart uses standardized Work Package I KPI definitions.

### Recommended BI Tools (Small Team Comparison)

| Rank | Tool | Deployment & Cost | Strengths for VELOOP | Limitations / Trade-offs |
| :--- | :--- | :--- | :--- | :--- |
| **1 (Primary)** | **Metabase** (Open Source / Cloud) | Self-hosted Docker container on team VPS (`$0` license) or Metabase Cloud Starter | Best overall fit for a small product team: SQL-friendly for analysts, visual query builder for Product/Ops, native PostgreSQL support, built-in Slack/email pulses and threshold alerts, dashboard embedding/permissions (`WP-P`). | Self-hosted upgrades & backups require light DevOps attention (~1 hr/month). |
| **2** | **Looker Studio** (Google) | Free SaaS | Zero hosting setup; familiar Google Workspace sharing permissions; quick executive scorecards and charts. | Direct PostgreSQL connector can lag on larger tables without BigQuery/materialized extracts; weak version control for SQL metrics. |
| **3** | **Redash** (Open Source) | Self-hosted Docker | Very developer-friendly: pure SQL + parameterized Jinja filters, query-level caching, API endpoints, and webhook alerts. | Less intuitive drag-and-drop self-serve exploration for non-technical stakeholders compared to Metabase; slower community release cadence. |

### BI Governance & Freshness Standards (`DQC-06`)
- Every dashboard in the **7-Dashboard Blueprint (Work Package M)** (`Executive Overview`, `User Analytics`, `Engagement`, `Rewards`, `Wallet`, `Withdrawals`, `Referrals`) must include:
  1. A **Data Freshness Banner** showing `MAX(mart_updated_at)` in UTC and warning visually if stale (`> 1 hour`).
  2. An explicit **Environment Badge** (`PRODUCTION` vs `SIMULATED — FOR DESIGN & QA ONLY`) so simulated dashboards are never mistaken for live performance.
  3. **Zero raw PII columns** (`full_name`, `email`, `source_ip`) exposed in any BI dataset or export.

---

## O9. Refresh Cycles & SLAs

Freshness targets are calibrated to operational urgency rather than technical vanity, balancing rapid anomaly detection against low infrastructure cost.

| Data Layer | Refresh Frequency | Max Acceptable Lag | Monitoring |
| :--- | :--- | :--- | :--- |
| **Raw events (`raw_events`)** | Near-real-time (continuous queue consumer) | **< 1 minute** from accepted HTTP request to raw storage commit | Track queue depth (`Redis`/`SQS` oldest message age) + HTTP `202` vs DB insert rate every 1 min. |
| **Validated layer (`validated` / `dead_letter_events`)** | Every 1–5 minutes (micro-batch) | **< 5 minutes** from `received_at` | Monitor `COUNT(*) WHERE processing_status = 'pending'` older than 5 min + validation failure %. |
| **Transformation (`users`, `task_activity`, `wallet_transactions`, `withdrawals`, etc. + marts)** | **5-minute** incremental for operational tables; **Hourly** for aggregated marts | **< 15 minutes** for operational tables; **< 60 minutes** for aggregated marts | Log `started_at`, `finished_at`, `rows_affected`, `status` in `pipeline_run_log`; alert if `NOW() - last_success_at > 30 min` (ops) or `> 90 min` (marts). |
| **Dashboard data (BI cache & views)** | Synced to mart refresh (5–30 min cache TTL on operational boards; hourly on executive boards) | **< 30 minutes** for operational dashboards (`Withdrawals`, `Task Failures`); **< 60 minutes** for analytical boards | Dashboard header displays `mart_updated_at`; automated probe verifies `Dashboard Data Age <= 1 hour`. |
| **Daily reports (Scheduled Digests)** | Daily automated push | Delivered by **06:00 UTC** for closed prior UTC day (`T-1`) | Pre-report completeness gate at 05:30 UTC verifies prior day `00:00–23:59 UTC` partition processed cleanly with no open critical DLQ backlog before sending. |

---

## O10. Monitoring & Alerting

Monitoring is shared between Engineering and Data using lightweight scheduled health queries (e.g., running every 5 minutes via cron/Metabase Alerts/Grafana) writing metrics to a `pipeline_health_metrics` / `pipeline_run_log` table and dispatching alerts to Slack/Discord (and on-call paging for Critical severity).

### Alert Matrix

| Alert | Trigger | Severity | Action |
| :--- | :--- | :--- | :--- |
| **Event volume drop** | Hourly ingested event count drops **> 50%** below trailing 1-hour (or same-hour 7-day baseline during low-traffic MVP hours) average, sustained for 10 min | **Critical** | **Page on-call Engineer** immediately: inspect API gateway/endpoint health (`POST /api/v1/events`), Redis/SQS queue worker status, TLS cert expiry, and latest mobile/backend release rollback status. |
| **Validation failure rate spike** | `(dlq_events / total_validated_attempts) > 5%` over a 15-minute rolling window (minimum sample >= 20 events) | **High** | **Investigate immediately** (Data + Backend): query `dead_letter_events` grouped by `failure_rule` and `app_version` to catch broken client releases, enum typos, or partner webhook changes. |
| **Transformation lag** | Operational transformation job has not completed successfully in **> 30 minutes** (or mart job > 90 min) | **High** | **Check pipeline**: inspect `pipeline_run_log` error trace, PostgreSQL lock contention (`pg_stat_activity`), or failed `DQC-05` assertion blocking mart publication. |
| **Dead letter queue backlog** | Unresolved rows (`replay_status = 'open'`) in `dead_letter_events` **> 100 events** | **Medium** | **Review failures**: Data Analyst/Engineer triages failure categories during daily/twice-daily review, logs schema bug or updates enum mapping, and replays fixable rows. |
| **Dashboard data age stale** | `NOW() - MAX(mart_updated_at) > 1 hour` on any active production mart | **Medium** | **Notify data team**: post stale warning to `#data-alerts` Slack channel, surface stale banner on BI dashboards (`DQC-06`), and inspect upstream transformation/cache job. |

> [!TIP]
> **Preventing Early-Stage Alert Fatigue:** During early development when total hourly volume can be very small (e.g., < 50 events/hour at night), apply a minimum baseline floor (e.g., alert on `> 50%` drop only when baseline >= 50 events/hour, or rely on synthetic heartbeat canary events every 5 minutes to distinguish "quiet night" from "broken ingestion pipeline").

---

## O11. Failure Handling

A resilient small-team pipeline assumes components *will* fail occasionally and designs recovery to be boring, deterministic, and non-destructive.

### 1. Dead Letter Queue (`dead_letter_events`) for Failed Validation
- **Quarantine, Don't Crash:** Invalid individual events never crash the batch consumer. Healthy events in the same 100-event batch proceed normally while failing events move to `dead_letter_events` with exact `failure_rule`, `failure_reason`, and `raw_payload`.
- **Triage & Replay Workflow:**
  1. Classify the root cause: **Producer bug** (missing `task_id`, bad client deploy), **Enum drift** (`EVQ-002`/`EVQ-003` casing), **Race condition** (`user_registered` delay), or **Malformed spam/spoof**.
  2. Fix the validator mapping or upstream producer.
  3. Re-run the validation script specifically against `dead_letter_events WHERE replay_status = 'open' AND failure_rule = '...'`, marking recovered rows `replayed` (with `replayed_at`) and unrecoverable garbage `ignored_permanent`.

### 2. Failed Transformations
- **Log & Alert:** Every transformation run writes an entry to `pipeline_run_log` (`run_id`, `model_name`, `window_start`, `window_end`, `status`, `error_message`). Failures trigger immediate Slack notification (`#data-alerts`).
- **Retry Up to 3x:** Automated orchestrator retries transient failures (e.g., DB deadlock, temporary connection drop) up to **3 times** with exponential backoff (`1 min -> 3 min -> 9 min`).
- **Idempotency Guarantee:** Because all operational transformations use `ON CONFLICT (pk) DO UPDATE` and marts rebuild closed date slices atomically inside transactions, retrying a failed job 3 times produces **zero duplicate records**.

### 3. Pipeline Failures & Escalation
- **Automated Restart:** Container/process supervisors (`systemd` / Docker `restart: unless-stopped` / ECS) automatically restart crashed collector or queue worker processes within seconds.
- **Human Escalation Path:**
  - *Tier 1 (0–15 min):* Automated restart + retry (up to 3x) clears transient faults.
  - *Tier 2 (15–30 min):* High/Critical alert notifies Data On-Call / Backend On-Call with `run_id` and last successful `raw_seq_id`.
  - *Tier 3 (> 30 min outage):* On-call halts downstream mart refreshes (preserving last known-good BI snapshot + stale banner), resolves root cause, and runs catch-up watermark backfill.

### 4. Data Loss Prevention & Replayability
- **Recoverable Failures (Raw Log Retained):** Because `raw_events` is append-only and retained (**90 days hot in PostgreSQL + 2 years cold in Object Storage**), any bug in validation, transformation logic, or mart aggregation can be **100% replayed** from the raw log without losing historical data.
- **Unrecoverable Data Loss Boundary:** Data **cannot** be replayed from the raw log if it was lost *before* persistence in `raw_events` (e.g., client app dropped offline events without buffering, queue lost unpersisted memory without disk AOF/SQS durability) or if raw logs are purged past the 2-year retention horizon.
  - *Mitigation:* Enable client-side local SQLite/IndexedDB retry queue (with max 3 retries + offline cap), durable queue persistence (Redis AOF `appendfsync everysec` or AWS SQS), and automated checksum verification before dropping 90-day Postgres partitions.

---

## O12. Ownership Matrix

Because a small developing team often has overlapping roles, each pipeline layer assigns a clear **Single Accountable Owner** so alerts and schema changes never fall between teams.

| Layer | Owner | Responsibility |
| :--- | :--- | :--- |
| **Event instrumentation** | **Engineering** (Mobile, Web, Backend) | Implement tracking SDK calls and backend event emitters matching Work Package F & N payload contracts; include analytics checks in PR reviews and release QA. |
| **Collection endpoint** | **Engineering / Backend** | Maintain `POST /api/v1/events` availability, TLS, API key rotation, rate limiting, `202 Accepted` latency, and Redis/SQS queue durability. |
| **Raw storage** | **Engineering / Data** | Provision PostgreSQL partitions (`raw_events`), enforce append-only permissions and `data_environment` separation, manage 90-day hot / 2-year cold archival jobs. |
| **Validation** | **Data** | Maintain schema, ID, timestamp, range, and enum validation rules (`DQC-02`/`DQC-04`), monitor validation failure %, and triage `dead_letter_events` with Engineering. |
| **Transformation** | **Data** | Own SQL/`dbt` transformation models (`users` through `feature_events`), idempotency keys, PII stripping (`BL-06`), and 5-min / hourly job execution. |
| **Analytical layer** | **Data** | Design and maintain the 5 governed marts (`O7`), enforce `DQC-05` pre-publish assertions, and align KPI formulas strictly with Work Package I (`KPI_Catalogue`). |
| **BI/Dashboard** | **Data / Product** | Build and curate the 7 Work Package M Metabase dashboards, maintain freshness/environment banners (`DQC-06`), manage `WP-P` viewer roles, and configure 06:00 UTC digests. |
| **Monitoring** | **Engineering + Data shared** | Engineering responds to ingestion/queue availability & volume drops; Data responds to validation failure spikes, transformation lag, DLQ growth, and dashboard staleness. |

### Operating Cadence & Change Management (`Work Package Q`)
- **Weekly 20-Minute Analytics Hygiene Sync (Product + Data + Backend):** Review top `dead_letter_events` reasons, verify open items from the Assumption Register (`A001`–`A008`), and approve upcoming schema changes.
- **No Silent Schema Breakages:** Any new feature, renamed property, reward mechanic tweak, or new payout method must update the **Metric/Event Change Log (Work Package Q)** and tracking schema *before* production deployment so Validation does not unexpectedly quarantine valid new events.

---

## O13. Phase Approach

Infrastructure must grow only when measurable bottlenecks justify the cost and operational complexity.

### Phase 1: Pre-Launch (Months 0–3) — Minimal Viable Pipeline
- **Goal:** Verify end-to-end instrumentation and data quality using staging and simulated test suites (`DQ-001`..`DQ-016`, `EVQ-001`..`EVQ-010`) before public launch (`BL-01`..`BL-08`).
- **Stack:**
  - Single `POST /api/v1/events` endpoint inside existing backend service (or lightweight container) -> Redis queue -> PostgreSQL `raw_events` (`data_environment = 'STAGING'` / `'SIMULATED'`).
  - Simple SQL validation script + `dead_letter_events` table.
  - Scheduled SQL transformation scripts (run manually or via cron every 15–60 min) populating core Work Package H tables.
  - 2–3 foundational Metabase dashboards (Operational Event Stream Check, Core User/Task Funnel, Withdrawal Queue Monitor).
- **Exit Criteria to Phase 2:** Assumptions `A001`–`A008` verified; all 32 critical/high events passing Work Package N acceptance tests; zero PII leaking to analytical tables (`BL-06`).

### Phase 2: Post-Launch (Months 3–12) — Automated & Governed Analytics
- **Goal:** Reliable daily business reporting, automated SLA alerting, and full 7-dashboard self-serve visibility (`BL-09`, `BL-10`) for live production users.
- **Stack Upgrades:**
  - Migrate ad-hoc SQL transformations into version-controlled **`dbt Core`** (run via GitHub Actions / lightweight cron container) with automated `DQC-05` schema & referential tests on every build.
  - Productionize all **5 Analytical Marts** (`user_daily_summary`, `task_completion_facts`, `wallet_balance_snapshots`, `withdrawal_pipeline`, `referral_funnel`) on 5-min operational / hourly mart cadence.
  - Deploy full **7-Dashboard Metabase Suite (Work Package M)** with freshness banners (`DQC-06`) and automated 06:00 UTC daily Slack/email digests.
  - Enable automated cold archival of `raw_events` partitions older than 90 days to S3/GCS Parquet/JSONL and full **O10 Alerting** rules.

### Phase 3: Scale (12+ Months) — Warehouse & Streaming Evaluation
- **Goal:** Scale compute, storage, and ingestion cleanly *only when* Phase 2 metrics hit concrete pain thresholds.
- **Objective Migration Triggers (Upgrade Only When Hit):**
  1. Monthly volume consistently exceeds **10M–25M events/month** (Postgres storage/vacuum overhead rises noticeably).
  2. Hourly `dbt` mart builds routinely exceed **20–30 minutes** or BI analytical queries contend with OLTP database workloads even on a read replica.
  3. Multi-region app deployment or product ML/personalization features require sub-minute streaming event consumers across multiple subscribers.
- **Target Scale Upgrades:**
  - Replace PostgreSQL analytical/mart layer with a cloud analytical warehouse (**BigQuery** or **Snowflake**) while keeping PostgreSQL strictly for OLTP app state.
  - Upgrade queue/ingestion from single Redis instance to **managed streaming (`AWS SQS + Firehose` / `Google Pub/Sub` / managed `Kafka`)** landing raw events directly into Object Storage + warehouse ingestion.
  - Add CDC (Change Data Capture) replication from core transactional Wallet/Withdrawal DBs for cross-checking event-stream totals against ledger snapshots.

---

## O14. Implementation Checklist & Cross-References

| Item | Linked Deliverable / ID | Required Action Before Go-Live | Owner |
| :--- | :--- | :--- | :--- |
| **1. Event Contracts & IDs** | WP-F, WP-N, `BL-01`, `BL-02`, `BL-03`, `A001` | Confirm Auth, Task, Wallet, and Withdrawal services generate immutable `user_id`, `event_id`, `session_id`, and `transaction_id`. | Backend Engineering |
| **2. Withdrawal Timestamps** | WP-D2, `BL-04`, `A006` | Emit distinct `requested_timestamp`, `processing_timestamp`, and `final_timestamp` for `withdrawal_pipeline` SLA calculations. | Payout Engineering |
| **3. Ingestion & Raw DDL** | WP-L (`DQC-02`, `DQC-03`), `BL-05` | Stand up `POST /api/v1/events`, queue worker, `raw_events` partition table, and `dead_letter_events` quarantine table. | Backend / Data Eng |
| **4. Validation Test Harness** | WP-K (`DQ-001`..`DQ-016`, `EVQ-001`..`EVQ-010`) | Replay the messy audit fixtures from `VELoop_Rewards_Data_01.xlsx` and `VELOOP_Simulated_User_Behavior_1000.xlsx` through Validation to verify 100% catch rate before production. | Data Analyst / Eng |
| **5. Privacy & Role Boundary** | WP-P, `BL-06` | Verify `bi_reader` role accesses only `marts.*` with zero `full_name`, `email`, or `source_ip` columns exposed. | Data Eng / Security |
| **6. Partner Webhook Taxonomy** | WP-C4, `BL-08`, `A005` | Standardize 3P ad/survey failure callbacks into VELOOP's controlled `failure_reason_category` enum before emitting `task_failed`. | Backend / Partnerships |
