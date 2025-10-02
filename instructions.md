
## 1) Purpose & Scope
This document is the single source of truth for the end-to-end implementation in this repo. It defines:
- The app’s architecture and guarantees (auth, RLS, caching, realtime, concurrency, migrations).
- Exact API shapes, DB schema expectations, and UI wiring conventions.
- Sequenced plan for integrations (Supabase, Plaid, Stripe, Redis) and strategy-aware recommendations.

Out-of-scope: introducing new component libraries, breaking existing public APIs, or diverging from Supabase RLS patterns already established in this project.

---

## 2) Repository Conventions & Safety Rails
- Follow AGENTS.md strictly for directory layout, API patterns, caching, locks, realtime, and migration workflow.
- Request-scoped Supabase clients only in API routes; derive user_id from session; keep RLS enabled on all user tables.
- One migration per table/concern, idempotent (IF NOT EXISTS), with RLS policies and indexes where relevant.
- Redis caches are short-lived (60–300s) and must be invalidated on writes and relevant webhooks.
- Client auth state: wrap the app Providers with a single AuthProvider (lib/providers/auth-provider.tsx) to collapse Supabase auth.getUser() storms. Client code should consume userId via lib/hooks/user.ts or lib/hooks/useUser.ts (context-backed), not by calling getUser directly.
- Devtools alias: next.config.ts configures both webpack and Turbopack resolveAlias to map Next Devtools' SegmentViewNode to lib/devtools/SegmentViewNode.tsx in dev. Keep the stub file and aliases in sync.
- Concurrency control: withLock for Plaid sync and recommendation generation; no overlapping jobs per user/item.

See AGENTS.md for the canonical, detailed conventions you must adhere to.

---

## 3) Strategy Configuration & Engine Integration
Strategy preferences influence both signals and recommendations. We reuse the existing recommendations engine; no parallel/duplicate engines.

### 3.1 Strategy Config API, Persistence, and Caching
- Endpoint: app/api/strategy/config/route.ts
  - GET returns the user’s config or sensible defaults.
  - PUT validates and upserts strategy_config for the current user.
- Database: public.strategy_config (unique user_id, RLS enabled).
- Caching: Redis key strategy:config:{uid}, TTL 300s.
- Invalidation on PUT: clear strategy:config:{uid}, recs:feed:{uid}, signals:feed:{uid}, metrics:progress:{uid}.
- Realtime: subscribe to strategy_config changes (user_id scoped) to invalidate the same React Query keys.

### 3.2 Wiring Into Recommendations & Signals
- Authority: lib/recommendations/engine.ts
- Flow:
  1) Load Strategy Config (with Redis cache) and Financial State (accounts, debts, recurring).
  2) Evaluate strategy using evaluateStrategy(state, cfg) with existing simulators (minimums/avalanche/hybrid as available).
  3) Generate signals (low buffer, high APR, upcoming recurring, anomalies) with time-decay and thresholds read from cfg.
  4) Upsert recommendations with status='pending' by default; dedupe via reco_hash when applicable.
- Locks and invalidation:
  - Wrap generation with withLock('recs:lock:{uid}').
  - Invalidate recs/signals/metrics Redis keys on success.
- TTLs: feeds cached 60s; config 300s; always respect realtime invalidation.

### 3.3 UI: Strategy Page & Realtime
- Strategy page
  - Form fields for: strategy choice (Hybrid/Avalanche/Minimums), buffer_target, high_apr_threshold, soon_window_days, vehicle/routing presets.
  - Helper tooltips with plain-English explanations that match engine behavior.
  - Submit via PUT /api/strategy/config; optimistic update with React Query v5; on success, invalidate keys and rely on realtime to fan out changes.
- Realtime invalidation
  - app/(protected)/dashboard/layout.tsx wires a single listener that invalidates ['strategy','config'], ['recommendations'], ['signals'], and ['metrics','progress'] when strategy_config changes.

### 3.4 Provenance display for threshold-driven signals
- Engine writes "provenance" into `signals.context` and recommendation body where thresholds influenced creation:
  - For low buffer: `{ available, target: cfg.risk_guardrails.buffer_target, deficit }`
  - For high APR: `{ apr_threshold: cfg.risk_guardrails.high_apr_threshold }`
  - For upcoming recurring: `{ soon_window_days: cfg.routing_prefs.soon_window_days }`
- UI surfaces a small "info" tooltip on each signal/recommendation card showing the precise threshold used.

---

## 4) Database Migrations (idempotent; one file per table)
Note: The AuthProvider and Devtools alias fixes in this revision are code-only and require no schema changes.
All SQL below must be placed under `migrations/` with sequential filenames and applied via Supabase MCP. Use `IF NOT EXISTS` guards and RLS policies per table. Keep each table in a separate migration file.

### 4.1 20251001_plaid_webhook_events.sql
```sql
-- Table to persist webhook deliveries and status
create table if not exists public.plaid_webhook_events (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  item_id text,
  webhook_type text,
  webhook_code text,
  delivery_id text unique,
  payload jsonb,
  processed_at timestamptz,
  status text check (status in ('pending','processed','error')) default 'pending',
  error text
);

alter table public.plaid_webhook_events enable row level security;

-- RLS: system or owner pattern (since webhooks are server-initiated, restrict general access)
create policy if not exists plaid_webhook_events_read on public.plaid_webhook_events
  for select using (auth.role() = 'service_role');
create policy if not exists plaid_webhook_events_write on public.plaid_webhook_events
  for insert with check (auth.role() = 'service_role');
create policy if not exists plaid_webhook_events_update on public.plaid_webhook_events
  for update using (auth.role() = 'service_role') with check (auth.role() = 'service_role');
```

### 4.2 20251001_plaid_sync_runs.sql
```sql
create table if not exists public.plaid_sync_runs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  user_id uuid references auth.users (id) on delete cascade,
  item_id text,
  run_key text unique,
  started_at timestamptz default now(),
  finished_at timestamptz,
  status text check (status in ('running','success','error')) default 'running',
  stats jsonb
);

alter table public.plaid_sync_runs enable row level security;

-- RLS: user can see own runs; service-role can write/update
create policy if not exists plaid_sync_runs_select_own on public.plaid_sync_runs
  for select using (auth.uid() = user_id or auth.role() = 'service_role');
create policy if not exists plaid_sync_runs_insert_service on public.plaid_sync_runs
  for insert with check (auth.role() = 'service_role');
create policy if not exists plaid_sync_runs_update_service on public.plaid_sync_runs
  for update using (auth.role() = 'service_role') with check (auth.role() = 'service_role');

-- helpful composite index for lookups by user and recency
create index if not exists plaid_sync_runs_user_created_idx on public.plaid_sync_runs(user_id, created_at desc);
```

### 4.3 20251001_recommendations_reco_hash.sql
```sql
-- optional dedupe for strategy summary/focus recs
alter table if exists public.recommendations
  add column if not exists reco_hash text;

create index if not exists recommendations_user_reco_hash_idx
  on public.recommendations(user_id, reco_hash);
```

### 4.4 20250930_strategy_config_policies.sql (already applied)
- Enforced: unique index on (user_id), RLS enabled with select/insert/update own, updated_at trigger.

> Apply with Supabase MCP in this order to satisfy dependencies.

---

## 5) API Endpoints — Changes/Additions
- Strategy evaluation
  - `app/api/recommendations/generate/route.ts` (exists): ensure it calls `generateRecommendations(uid)` which now branches on `routing_prefs.strategy` via `evaluateStrategy()`.
- Plaid
  - `app/api/plaid/webhook/route.ts`: add idempotency using `delivery_id`, persist to `plaid_webhook_events`, lock `plaid:sync:lock:{item_id}`, then process; update status, record errors.
  - `app/api/plaid/sync/route.ts`: wrap resync in `withLock('plaid:sync:lock:{uid}', ...)`, insert `plaid_sync_runs` row with `run_key`, set finished status and stats on completion.
- Debts minimum preview
  - `app/api/debts/compute-minimum/route.ts` (exists): keep as canonical preview endpoint; validate inputs strictly and normalize frequency.

All endpoints must:
- Use `supabaseFromRequest(req)` to respect RLS.
- Return `{ ok: true, data } | { ok: false, error }`.
- Use Redis conservatively for short TTL caches; invalidate per §7 below.

---

## 6) Client Hooks & State
- Strategy
  - `lib/hooks/strategy.ts`: ensure `useStrategyConfig`, `useSaveStrategyConfig` invalidate keys on success: `['strategy','config']`, `['recommendations']`, `['signals']`, `['metrics','progress']`.
- Realtime
  - `lib/hooks/realtime.ts`: include listener for `strategy_config` with filter `user_id=eq.${userId}`; invalidate the same keys.
- Transactions / Assets / Recurring
  - `lib/hooks/transactions.ts`, `lib/hooks/assets.ts`, `lib/hooks/recurring.ts`: fetch from their APIs, 60s staleTime; use same apiJson helper.

---

## 7) Caching & Invalidation
- Redis keys (per user):
  - strategy:config:{uid} (300s)
  - recs:feed:{uid}, signals:feed:{uid}, metrics:progress:{uid} (60s)
- Invalidate on:
  - Strategy PUT
  - Recommendation generation completion
  - Plaid sync success
- React Query invalidations via realtime and on mutation success.

---

## 8) Authentication & Session Management
- Keep existing flows: Google, GitHub, Email+Password, Magic Link via Supabase Auth.
- Client: `supabaseBrowser()`; SSR/API: `supabaseFromRequest(req)`; engines/cron: `supabaseAdmin()`.
- Client auth state is provided via a single `AuthProvider` (lib/providers/auth-provider.tsx) wrapped in app/providers. Use `lib/hooks/user.ts` or `lib/hooks/useUser.ts` (context-backed) to read `{ userId, loading }`. Do not call `sb.auth.getUser()` from multiple components.
- `lib/hooks/user.ts` remains the canonical source of `userId` for client pages; dashboard layout wires realtime using it.

---

## 9) UI/UX Enhancements (shadcn/ui + Tailwind)
- Adopt shadcn/ui components for form controls (Select, Slider, Input, Tooltip, Popover, Button, Dialog). Keep compact density.
- Tailwind: latest stable compatible with Next 15; ensure `globals.css` remains minimal and tokens are consistent.
- Debts form: dynamic sub-forms by subtype; presets popover; auto minimum preview box with interest/principal/frequency breakdown.
- Strategy page: preset chips for buffer, APR threshold, upcoming window; tooltips with short, friendly language.
- Signals/Recommendations: small provenance tooltip icon indicating thresholds that triggered the item.
- Retention: in-app notifications and optional email reminders tied to signals with rate limits (e.g., no more than 1 per 72h per signal type).

---

## 10) Sequenced Execution Plan
1) Migrations (SQL files under `migrations/`), apply via Supabase MCP:
   - plaid_webhook_events → plaid_sync_runs → recommendations_reco_hash (strategy_config was already applied).
2) Engine simulators
   - Add `lib/strategy/simulators/*`, `evaluateStrategy` in index.ts.
   - Wire in `lib/recommendations/engine.ts` to compute and surface summary/focus recs.
3) Plaid webhook and sync hardening
   - Implement idempotency + locking; persist runs and events; update logs/stats.
4) UI
   - Debts form dynamic presets + minimum preview; Strategy form presets + provenance display; lightweight badges on Debts list for strategy order.
5) Realtime & invalidations
   - Ensure `strategy_config` listener present and global.
6) Tests & verification
   - Add unit tests for simulators; integration tests for webhook idempotency; E2E smoke flow for Strategy save → Generate → UI updates.

---

## 11) Testing & Verification
- Unit: strategy simulators with sample states (revolving + amortized; deficit; 0% APR).
- API: webhook signature verification (JWKS), idempotency (duplicate delivery_id), Redis lock behavior.
- UI: form zod validation, optimistic save, minimum preview accuracy.
- E2E: Connect Plaid sandbox → sync → signals/recs update; change Strategy → regenerate → UI reflects.

---

## 12) Deployment & Rollback
- Apply migrations via Supabase MCP; verify advisors; ensure RLS policies are correct.
- Deploy app; monitor API error rates, Redis ops, realtime events rate.
- Rollback migrations by dropping added objects in reverse order when necessary (see each migration header).

---

## 13) Future Enhancements
- Sales-agent vehicle templates: configurable vehicle bundles (HELOC/IUL/Margin/Treasuries) surfaced as selectable profiles that set vehicle_prefs and routing presets.
- Backtesting visualizations: simple monthly timeline comparing hybrid vs avalanche outcomes using the simulator outputs.
- Notification digests: weekly email summarizing signals/recs; adhere to quiet hours and user preferences.

---

## 14) MCP Tooling Usage (required)
- Desktop Commander (repo ops): reading/writing files, running builds/tests, creating directories.
- Exa MCP (research): confirm best practices for Plaid webhook security and Next 15 patterns.
- Supabase MCP (DB): apply idempotent migrations, check advisors, manage RLS and indexes. Use `apply_migration` with the SQL files under `migrations/`.

This completes the end-to-end, production-grade implementation plan while preserving and extending all existing patterns and guarantees.