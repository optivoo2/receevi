# PRD — Optivoo WhatsApp Receptionist (Receevi Fork) + Calling — v1 (Brazil)

## 0) Plan Validation (August 2025)

**Decision:** Ship **MT‑Core now**: one instance serving **two tenants (Optivoo + Client\_1)** with **Postgres Row‑Level Security (RLS) ON**. Keep the UI single‑workspace (no tenant switcher) and skip billing/org admin for MVP. This adds \~**1 day** but avoids a second Meta app or webhook router and keeps us **SaaS‑ready**.

**Why:** Meta apps use **one** webhook callback URL across WABAs; a single instance with tenant routing is simpler and safer. The critical path remains **webhook reliability**, **media pipeline**, **inbox + human takeover**, and **Calling**.

---

## 1) Executive Summary

Build a **lightweight, brandable WhatsApp inbox** (Receevi fork) with **multi‑tenant security** (RLS), **AI agent orchestration via n8n**, **one‑click human takeover**, and **WhatsApp Calling (basic)**. Host on EasyPanel VPS with managed Postgres and S3/Supabase. Ship MVP in **≤ 14 days**; architecture is **SaaS‑ready**.

---

## 2) Goals & Non‑Goals

**Goals (MVP)**

- Clients can **see conversations** (messages + media) per number.
- **Pause Bot / Take Over**: stop AI instantly and allow human replies.
- **Reliable storage** of all messages and media; **download media immediately** on receipt.
- **WhatsApp Calling (basic)**: log inbound (user‑initiated) and outbound (business‑initiated) calls; show call history in UI.
- **Multi‑tenant core:** schema has `tenant_id`; **RLS enabled**; S3 paths include tenant prefix.
- **Cost tagging**: tag every send by **category** (Marketing/Utility/Auth/Service) and **origin** (e.g., C2W/free window) for cost reporting.

**Non‑Goals (MVP)**

- Full helpdesk (SLAs, macros, CSAT) — later.
- PBX/IVR/recording — **Phase 2** via SIP + Fonoster.
- Instagram DM — **Phase 2**.

---

## 3) Success Metrics (90 days)

- **Time‑to‑First‑Value:** ≤ 10 days from contract → first messages visible.
- **Adoption:** ≥ 5 paying tenants using the inbox weekly.
- **Reliability:** ≥ 99.5% message ingest success; ≥ 99% media download success.
- **Human takeover:** ≥ 90% of takeover actions block AI replies within **1 s**.
- **Cost control:** ≥ 60% of outbound messages sent inside **72 h** free windows for C2W/Page CTA leads (where applicable).

---

## 4) Users & Primary Use Cases

- **Owner/Manager (client):** review conversations, export/delete (LGPD), monitor costs.
- **Agent/Attendant:** reply, upload media, trigger call, pause bot.
- **Optivoo Admin:** setup numbers, templates, quality/limits, pricing.

**Key use cases**

1. View chat history (search/filter by contact/date/tag; preview media).
2. Pause AI and take over; resume AI later.
3. Send a template or free reply within the **72 h** window.
4. Customer calls on WhatsApp; system logs start/end/outcome.
5. Export a conversation (DSR) or delete on request (LGPD).

---

## 5) Scope (MVP → Phase 2)

**MVP (this PRD)**

- Receevi fork + UI polish; Postgres (**RLS ON**), S3/Supabase; n8n.
- WhatsApp Calling (basic) with call logs; **click‑to‑call** deep link.

**Phase 2**

- SIP mode + **Fonoster/Routr** (queues, IVR, recording).
- Instagram DM in same inbox; SLA/multi‑team features.

---

## 6) Architecture Overview

```
WhatsApp Client (user)
   |  messages, media, calls (VoIP)
   v
Meta WhatsApp Cloud API  ── Webhooks (messages, statuses, calls) ──> Ingestion API (Node/TS)
                                                              |         └─ HMAC verify, ACK fast, enqueue
                                                              v
                                                    Queue (Redis/Rabbit)
                                                              v
                                                   Workers (Node/TS)
                                                              ├─ Persist to Postgres (schema has tenant_id; **RLS ON**)
                                                              ├─ Download media → S3/Supabase (immediate, /{tenant_id}/…)
                                                              └─ Emit events → n8n Agent Hook (if bot enabled)

Sender Service (Node/TS) ──> Graph API /{PHONE_NUMBER_ID}/messages

n8n (Agent Flows) <──────> Agent Orchestrator (REST hook; pause/resume)

Client Portal (Receevi fork UI)
  ├─ Inbox (threads, messages, media)
  ├─ Pause Bot / Take Over
  ├─ Calls tab (start/end/outcome)
  ├─ Search/filter; export/delete (LGPD)
  └─ Settings: numbers, templates, roles
```

**Non‑functional notes**

- Idempotency by `message.wamid` and `call_id`.
- Download media **within 60 s** of webhook receipt (URLs are short‑lived).
- Webhooks retry → **DLQ + replay** tool.

---

## 7) Functional Requirements (MVP)

### 7.1 Messaging Ingestion

- Validate `X‑Hub‑Signature‑256` (HMAC‑SHA256 with App Secret) on POST.
- ACK **200** within **2 s**; enqueue; workers persist safely.
- Parse events: `messages`, `statuses`, `user_preferences`, `calls`.

### 7.2 Media Handling

- For `image|audio|video|document` with `media.id`: resolve URL, **download immediately**, store in S3/Supabase with checksum.
- Persist `mime`, `sha256`, `size`, `storage_url`; serve via presigned URLs.

### 7.3 Outbound Sending

- Use `/{PHONE_NUMBER_ID}/messages` for text/interactive/templates; store returned `message_id` and reconcile with statuses.
- Tag each send with **category** and **origin** (e.g., C2W, Page CTA) for cost.

### 7.4 Inbox UI (Receevi fork)

- Threads list (unread, latest, tags) and conversation view with media.
- **Pause Bot / Take Over** toggle at thread level with visible badge.
- Search by name/number/text; filters (date, category, tag).
- Export (JSON/CSV) per thread; delete (tombstone) with audit log.

### 7.5 Human Takeover Logic

- Thread state `bot_enabled:boolean` (default **true**). If **false**, inbound events are **not** forwarded to the Agent Hook; only human replies are enabled.
- Manual resume sets state to **true**; optional backlog fan‑in to the agent.

### 7.6 Calling (Basic)

- Enable Calling; subscribe to `calls` webhooks.
- UI: Calls tab per contact (direction, start/end, duration, outcome, reason, cost if outbound).
- **Call** button (deep link) from the conversation view.

### 7.7 Multi‑Tenant Core (RLS ON)

- `tenant_id` on all rows; Postgres **RLS enabled** with policy: `USING (tenant_id = current_setting('app.tenant_id')::uuid)`.
- Webhook edge sets `app.tenant_id` via `set_config()` based on **incoming **`` mapping.
- S3 path schema: `/{tenant_id}/{yyyy-mm}/{…}`.

### 7.8 Cost & Pricing Metadata

- Persist message **category** + recipient **country code** for pricing.
- Mark messages inside **72 h free entry** windows (Ads/Page CTA).

### 7.9 Reliability & Retries

- Webhook **DLQ** (failed signatures/timeouts) with replay.
- Sender retry with exponential backoff; status reconciliation job.

---

## 8) Non‑Functional Requirements

- **Performance:** ingest ≥ **50 msg/s** burst; p95 webhook ACK < **1 s**.
- **Availability:** **99.5%** monthly for ingest and UI.
- **Security:** TLS; HMAC validation; least‑privilege tokens; secrets in vault.
- **Privacy (LGPD):** consent tracking; export/delete tools; per‑tenant retention policies (default **12 months**); audit log for access and deletes.
- **Observability:** structured logs; metrics (ingest rate, media failures, queue lag); alerts on errors/latency.

---

## 9) Data Model (key tables)

- `tenants(id, name, …)`
- `users(id, tenant_id, role, …)`
- `phone_numbers(id, tenant_id, waba_id, phone_number_id, settings)`
- `contacts(id, tenant_id, wa_id, name, opt_in, locale, country_code)`
- `threads(id, tenant_id, contact_id, last_msg_at, bot_enabled, tags)`
- `messages(id, tenant_id, thread_id, wamid, direction, type, text_json, template_name, category, origin, ts)`
- `message_status(id, tenant_id, message_id, status, ts, error_code)`
- `attachments(id, tenant_id, message_id, media_id, mime, size, sha256, storage_url)`
- `call_logs(id, tenant_id, contact_id, direction, start_ts, end_ts, outcome, reason, duration_s, cost_minor_units)`
- `event_journal(id, tenant_id, type, payload, ts)` (immutable)
- `webhooks_dlq(id, payload, reason, ts, replayed_at)`

**Indexes:** by `tenant_id`, `wamid`, `contact_id`, `ts`.

---

## 10) External & Internal APIs

**External (Meta Graph)**

- Webhooks (messages/statuses/calls); `/{PHONE_NUMBER_ID}/messages` send; Media GET; Calling endpoints.

**Internal (Optivoo)**

- **Ingestion:** `POST /webhooks/whatsapp` (raw body validation; number→tenant routing).
- **Agent Hook:** `POST /agents/:tenant/:thread/reply` (n8n → Sender).
- **Takeover:** `POST /threads/:id/pause` | `POST /threads/:id/resume`.
- **Export/Delete:** `GET /threads/:id/export` | `DELETE /threads/:id`.
- **DLQ:** `POST /dlq/:id/replay`.

---

## 11) Orchestration (n8n) Contract

- When `bot_enabled = true`, forward normalized events to n8n via HTTP with `{tenant_id, thread_id, contact, payload}`.
- n8n replies to **Agent Hook** with content + category; Sender dispatches; statuses update `message_status`.
- Rate‑limit per tenant; circuit breaker if failures exceed threshold.

---

## 12) Pricing & Unit Economics (Brazil)

- **Messages (Jul/2025+):** charged **per message delivered** by **category + country**; **72 h free entry** after Click‑to‑WhatsApp or Page CTA (templates included). Use the official pricing selector for **BRL**. Track category/origin on every send to compute COGS.
- **Calls:** **Inbound (user‑initiated) free**; **Outbound (business‑initiated)** billed **per 6‑second pulses** by destination country (see Calling rate card). Store duration + destination to compute costs.

**Packaging guideline**

- **Setup:** R\$ 2–5k (WABA, webhooks, inbox brand, templates).
- **Monthly:** R\$ /seat + passthrough **Meta** costs + margin on services.
- **Add‑ons:** Calling, C2W ads setup, SIP/PBX (Phase 2), IG DM.

---

## 13) Security, Privacy & Policy (LGPD/Meta)

- Validate HMAC signatures; rotate tokens; least‑privilege access.
- Track consent/opt‑in; purpose limitation; minimize personal data.
- Data Subject Rights: export/delete; audit trail; per‑tenant retention; encryption at rest (DB + S3).
- Consider **Local Storage** per number if required for data‑at‑rest region.

---

## 14) Observability & SRE

- **Dashboards:** ingest rate, queue depth, media download success, send failures, webhook latency, call outcomes.
- **Alerts:** signature failures, DLQ growth, media 4xx/5xx, send error spikes, API rate‑limit proximity.
- **Runbooks:** DLQ replay, token refresh, webhook rotate, sender backlog drain.

---

## 15) Rollout Plan & Timeline (14 days)

**D1–2**  Finalize choices: Receevi fork; Node/TS; Postgres + **RLS ON**; S3; n8n. Bootstrap **two tenants**; map numbers → tenants.

**D3–5**  Ingestion + storage + media download + minimal admin.

**D6–7**  Inbox MVP: threads, conversation, media, search, **Pause Bot**.

**D8–9**  Agent Hook + Sender + statuses; cost tagging.

**D10–11** Calling basic: webhooks, Calls tab, deep‑link button.

**D12**   Templates `pt_BR` (Utility/Service/Marketing) + tests.

**D13**   LGPD tools (export/delete) + audit log.

**D14**   Pilot both tenants (Optivoo + Client\_1), load test, playbook, handover.

---

## 16) Acceptance Criteria (MVP)

- Webhook signature verified; DLQ visible; replay works.
- Messages appear in the UI **≤ 2 s** after webhook; media thumbnails load.
- **Pause Bot** stops AI replies immediately; resume works.
- Outbound template sends reconcile to **delivered/read** where applicable.
- Calls tab lists inbound/outbound with correct timestamps/outcome.
- Export JSON/CSV; delete hides thread and tombstones records; audit log written.
- **RLS enabled**: cross‑tenant access attempts **fail** in integration and E2E tests; each user only sees their tenant’s data.

---

## 17) Risks & Mitigations

- **Webhook failures** → DLQ + replay; ACK fast; autoscale workers.
- **Media URL expiry** → download immediately; retry on 401; store checksum.
- **Pricing drift** → nightly job syncs pricing table; show last‑synced timestamp.
- **Template rejections** → naming conventions; `pt_BR` review checklist.
- **Quality rating drops** → monitor quality webhooks; auto‑throttle sends.

---

## 18) Open Questions

- Which S3 provider (Supabase vs Wasabi vs AWS) best balances cost/perf?
- Multi‑language UI now or later? (default **pt‑BR**)
- Expose per‑tenant retention options (3/6/12/24 months)?

---

## 19) Phase 2 Outline (SaaS Scale)

- Tenant switcher; invite flow; billing webhooks; per‑tenant usage dashboards.
- SIP integration with **Fonoster/Routr** (queues, recording, compliance banners).
- Instagram DM + Messenger channels in the same inbox.
- SLA views, agent performance, CSAT/NPS.

---

## 20) Appendix — Implementation Notes

- Keep the **raw webhook body** for signature; parse **after** validation.
- Idempotent upserts by `wamid` and `call_id`.
- Per‑number rate limits; backpressure to n8n when paused.
- Message schema stores both simple `text` and full `interactive` JSON.
- Use feature flags for Calling and Flows per tenant.

---

## 21) Engineering Best Practices (2025)

**Language/Tooling**

- **Node/TS** runtime; **pnpm** workspaces; **TypeScript strict**.
- **ESLint** (typescript‑eslint) + **Prettier**; **lint‑staged** for staged files.
- **Supabase CLI SQL migrations**; migrations reviewed in PR.

**Branching & Commits**

- **Trunk‑based** with short‑lived feature branches; **branch protection** on `main`.
- **Conventional Commits**; auto‑changelog.
- Require PR reviews; **CODEOWNERS** for critical dirs.

**Security & Supply Chain**

- **Dependabot** (weekly) + `pnpm audit` in CI.
- **CodeQL** (GitHub) + **Trivy** image scan; **SBOM** via **Syft** (stored as artifact).
- Secrets via EasyPanel env + `.env.example`; no secrets in repo.

**Documentation**

- `/docs` with quickstart + env var reference.
- PR template: scope, risks, test evidence, rollback.

---

## 22) Testing Strategy (pyramid)

**Unit (Vitest/Jest)**

- Utils, parsers (webhook normalization), cost‑tagging, takeover state machine.

**Integration**

- Ingestion → Queue → Worker → DB → S3 (use localstack/minio for CI).
- Sender → mocked Graph API (MSW/Nock).
- **RLS negative tests:** cross‑tenant reads/writes **must fail**.

**Contract**

- Validate payload shapes against Meta examples; snapshot tests for webhook fixtures.

**E2E (Playwright)**

- Inbox flows: view thread, pause bot, send reply, export/delete.
- Calls tab rendering from seeded call logs.
- **Multi‑tenant E2E:** login as client vs. Optivoo; verify isolation.

**Quality Gates**

- Coverage **≥ 70%** (MVP), target **80%** post‑Phase 2.
- p95 webhook ACK **< 1 s** in integration CI.

---

## 23) CI/CD & Quality Gates

**CI (GitHub Actions)**

- Jobs: `lint`, `typecheck`, `unit`, `integration`, `e2e‑ui` (on PR), `docker‑build`.
- **Required to merge**: lint + typecheck + unit + integration + **RLS tests**.
- **Code scanning**: CodeQL weekly; Trivy on container builds.

**Pre‑commit / Pre‑push (Husky)**

- **pre‑commit:** lint‑staged (ESLint + Prettier) + `tsc --noEmit`.
- **pre‑push:** unit tests quick suite.

**Release**

- **semantic‑release** (tag + changelog) on main after required checks.
- Docker images built and pushed; EasyPanel deploy via image tag.

**Health Checks**

- `/healthz` (process + DB) and `/readyz` (queue + S3) endpoints; CI smoke test after deploy.

---

## 24) Definition of Done (per major feature)

1. Code merged with green CI (lint, typecheck, unit, integration, **RLS tests**).
2. E2E happy path updated (where applicable).
3. Observability: logs/metrics added; alerts if needed.
4. Docs updated (README/quickstart or `/docs`).
5. Feature flag/defaults set; rollout/rollback plan noted in PR.
6. Version bump and changelog via semantic‑release.

---

## 25) Risk Burndown Checkpoints

- **End of D5:** webhook ingestion stable (ACK <1 s), media downloads succeed in CI.
- **End of D7:** inbox usable end‑to‑end; Pause Bot works.
- **End of D11:** Calling logs visible; no UI blockers.
- **End of D14:** LGPD export/delete verified; pilot green.

---

## 26) Data Model (DDL + RLS)

**Core tables (all have `tenant_id UUID`, `created_at TIMESTAMPTZ DEFAULT now()`)**

- `tenants` — `id UUID PK`, `name TEXT`, `slug TEXT UNIQUE`.
- `phone_numbers` — `id UUID PK`, `tenant_id`, `waba_phone_number_id TEXT UNIQUE`, `display TEXT`, `status TEXT`, `quality TEXT`.
- `contacts` — `id UUID PK`, `tenant_id`, `wa_id TEXT` (E.164), `name TEXT`, `profile_name TEXT`, `blocked BOOLEAN DEFAULT false`.
  - Unique: `(tenant_id, wa_id)`.
- `threads` — `id UUID PK`, `tenant_id`, `contact_id UUID FK`, `phone_number_id UUID FK`, `bot_enabled BOOLEAN DEFAULT true`, `status TEXT DEFAULT 'open'`, `last_message_at TIMESTAMPTZ`, `tags TEXT[]`.
  - Unique: `(tenant_id, contact_id, phone_number_id)`.
- `messages` — `id UUID PK`, `tenant_id`, `thread_id UUID FK`, `wamid TEXT UNIQUE`, `direction TEXT` (inbound|outbound), `type TEXT` (text|image|document|audio|video|sticker|interactive|system), `text TEXT`, `interactive JSONB`, `status TEXT` (ack|delivered|read|failed|pending), `error_code TEXT`, `sent_at TIMESTAMPTZ`, `cost_category TEXT` (Marketing|Utility|Auth|Service), `cost_origin TEXT` (C2W|FreeWindow|Template|Service|Unknown).
- `media` — `id UUID PK`, `tenant_id`, `message_id UUID FK`, `graph_media_id TEXT`, `mime_type TEXT`, `bytes BIGINT`, `sha256 TEXT`, `s3_key TEXT`, `downloaded_at TIMESTAMPTZ`.
- `calls` — `id UUID PK`, `tenant_id`, `thread_id UUID FK`, `phone_number_id UUID FK`, `call_id TEXT UNIQUE`, `direction TEXT` (inbound|outbound), `started_at TIMESTAMPTZ`, `ended_at TIMESTAMPTZ`, `duration_seconds INT`, `outcome TEXT` (completed|missed|failed|rejected), `via TEXT DEFAULT 'whatsapp'`.
- `agents` — `id UUID PK`, `tenant_id`, `user_id UUID`, `name TEXT`, `role TEXT` (admin|agent), `active BOOLEAN DEFAULT true`.
- `audit_log` — `id UUID PK`, `tenant_id`, `actor_type TEXT` (system|agent), `actor_id UUID NULL`, `action TEXT`, `target_type TEXT`, `target_id UUID NULL`, `meta JSONB`, `created_at TIMESTAMPTZ DEFAULT now()`.
- `dlq_events` — `id UUID PK`, `tenant_id`, `event_type TEXT`, `payload JSONB`, `error TEXT`, `status TEXT` (pending|failed|replayed), `last_attempt_at TIMESTAMPTZ`.

**Indexes (partial list)**

- `messages(tenant_id, thread_id, sent_at DESC)`; `messages(wamid UNIQUE)`.
- `calls(tenant_id, thread_id, started_at DESC)`.
- `media(tenant_id, message_id)`.
- `contacts(tenant_id, wa_id UNIQUE)`.
- `threads(tenant_id, last_message_at DESC)`.

**RLS (enable on all tables)**

```sql
-- Set on session after auth
-- SELECT set_config('app.tenant_id', '<uuid>', true);
-- SELECT set_config('app.role', 'admin'|'agent'|'system', true);

ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY messages_tenant_isolation
  ON messages USING (tenant_id = current_setting('app.tenant_id')::uuid)
  WITH CHECK (tenant_id = current_setting('app.tenant_id')::uuid);

-- Repeat for threads, media, calls, contacts, etc.

-- Optional stricter write policy (admins only)
CREATE POLICY admin_writes ON messages FOR UPDATE TO PUBLIC USING (
  current_setting('app.role', true) = 'admin'
);
```

**S3 object layout**

- `s3://<bucket>/<tenant_id>/media/<message_id>/<sha256>.<ext>`.
- Store original filename and MIME in `media`.

**Retention**

- Default 12 months per tenant. Add optional `expires_at` on `messages`/`media` for purge jobs.

---

## 27) API Contract (MVP)

All endpoints require auth (JWT) with `tenant_id` claim. Backend sets `app.tenant_id` and `app.role` via middleware. JSON unless noted.

**Inbound Webhook**

- `POST /webhooks/whatsapp` — raw body, header `X-Hub-Signature-256`.
  - 200 OK on accept (enqueue); 401 if signature invalid.

**Inbox**

- `GET /threads?query=&status=&from=&to=&phone_number_id=`
  - 200 → `{ items: Thread[], nextCursor }`.
- `GET /threads/:id` → Thread + last N messages.
- `GET /threads/:id/messages?cursor=` → `{ items: Message[], nextCursor }`.
- `POST /threads/:id/messages` (human reply)
  - Body: `{ text?: string, attachments?: Array<{ upload_id: string }> }`.
  - 201 → Message; enqueues send via Sender Service.
- `POST /threads/:id/pause` | `POST /threads/:id/resume`
  - 200 → `{ bot_enabled: boolean }`.
- `GET /media/:id` → 302 redirect to signed S3 URL.
- `GET /threads/:id/export?format=json|csv` → stream or signed URL.
- `DELETE /threads/:id` → tombstone + audit log.

**Sending (templates and freeform)**

- `POST /send`
  - Body (template):
    ```json
    {
      "to": "+5511999999999",
      "from_phone_number_id": "<meta_phone_number_id>",
      "template": { "name": "order_update", "lang": "pt_BR", "components": [/*...*/] },
      "category": "Utility",
      "origin": "Template"
    }
    ```
  - Body (freeform inside window): `{ to, from_phone_number_id, text }`.
  - 202 → `{ job_id, message_id }`.

**Calls**

- `GET /calls?thread_id=&from=&to=&direction=` → `{ items: Call[] }`.

**Errors (standard shape)**

```json
{ "error": { "code": "BAD_REQUEST", "message": "...", "details": { } } }
```

---

## 28) Next Steps

- Create Supabase SQL migrations (via Supabase CLI) for tables and RLS policies above.
- Implement middleware to set `app.tenant_id`/`app.role` from JWT.
- Wire Sender Service to Graph API; add cost tagging fields on send.
- Add Playwright E2E for pause/resume and media proxy.

## 29) Implementation Plan

- Backend
  - Scaffold services: Ingestion API, Queue, Worker, Sender.
  - Webhook HMAC verify → enqueue; idempotent upserts by `wamid`/`call_id`.
  - Media pipeline: download to S3 (`<tenant_id>/media/...`), store metadata.
  - Auth middleware: set Postgres GUC `app.tenant_id`, `app.role` from JWT.
  - Calls: capture inbound/outbound from webhooks; expose `GET /calls`.
  - Cost tagging on send; categorize origin/category.
- Frontend (Receevi fork)
  - Inbox: threads/messages, search/filter, media preview.
  - Pause/Resume toggle at thread; badges; disable agent hook when paused.
  - Calls tab: list, filters, deep link click-to-call.
  - Export/Delete (LGPD) + audit log surfaces.
- Infra/DevEx
  - DB migrations (Supabase SQL via Supabase CLI), RLS policies on all tables.
  - Observability: logs, metrics; alarms for webhook 5xx/latency.
  - E2E (Playwright): inbox, pause/resume, media, export/delete, calls.

## 30) Work Items

1. DB: tables, indexes, RLS; seeds for demo tenant.
2. Ingestion API: signature verify, fast ACK, routing number→tenant.
3. Worker: persist threads/messages/media/calls; DLQ with replay.
4. Sender: template and freeform; reconcile statuses.
5. Media proxy route `GET /media/:id` → signed S3 URL.
6. Pause/Resume endpoints; enforce in Agent Hook.
7. UI: inbox, calls, settings; branding.
8. Tests: unit (contracts/fixtures), RLS negative, E2E.
9. Docs: README/quickstart; runbook; API contract.

## 31) Open Questions

- WhatsApp Calling webhooks coverage: confirm fields for start/end/outcome.
- Phone number management: single WABA vs per-tenant mapping in MVP?
- Media retention defaults per tenant; opt-in overrides?
- S3 provider choice for production (Supabase vs native S3) and region.
- Rate limits per number; backpressure strategy to n8n when paused.

## 32) Ops Runbook (MVP)

- Env: Meta App secrets, WABA `phone_number_id`, S3 creds/bucket, JWT keys.
- Deploy: build services, run migrations, set webhook URL, rotate tokens.
- Health: `/healthz` for API/Worker; queue depth alarm; DLQ visibility.
- On-call: alert if webhook p95 ACK > 1s or media download failures spike.
- Recovery: DLQ replay via `POST /dlq/:id/replay`; idempotent writes.
- Security: HMAC validation on all webhooks; RLS enforced; audit log writes.

## 33) Definition of Done

- Ingestion stable (p95 < 1s), media stored and previewed.
- Inbox usable end-to-end; Pause Bot blocks AI replies immediately.
- Calls tab shows inbound/outbound with correct timestamps/outcome.
- Sending (template/freeform) works with cost tagging; statuses reconciled.
- E2E and RLS negative tests passing; docs/runbook updated; feature flags set.
- Wire Sender Service to Graph API; add cost tagging fields on send.
- Add Playwright E2E for pause/resume and media proxy.
