# AGENTS — Conventions, Patterns, and Rules

This document defines the canonical conventions for the Hybrid SaaS repo at /root/hybrid-saas. All contributors (human and AI) must follow these rules to maintain a consistent, secure, and production‑grade system.

## 1) Architecture & Directory Layout
- Framework: Next.js 15 App Router
- Key directories and files:
  - App routes (API + pages):
    - app/api/* (JSON routes, server)
      - app/api/strategy/config/route.ts
      - app/api/recommendations/generate/route.ts
      - app/api/plaid/(link-token|exchange|sync|webhook)/route.ts
      - app/api/debts/(index|[id]|compute-minimum)/route.ts
      - app/api/accounts/(index|[id])/route.ts
      - app/api/assets/(index|[id])/route.ts
      - app/api/transactions/(index|[id])/route.ts
      - app/api/recurring/(index|[id])/route.ts
      - app/api/stripe/(config|checkout/session|portal|webhook)/route.ts
    - app/(protected)/dashboard/* (client pages)
      - dashboard/layout.tsx (wires realtime)
      - dashboard/page.tsx (index)
      - dashboard/(accounts|debts|assets|transactions|recurring|strategy|signals|recommendations)/page.tsx
    - app/(public)/(login|signup)/page.tsx (auth UI)
  - Lib (shared code):
    - lib/recommendations/engine.ts (authority for signals + recs)
    - lib/strategy/(config.ts|state.ts|types.ts)
    - lib/strategy/simulators/(index.ts|hybrid.ts|avalanche.ts|miniums.ts) [planned]
    - lib/finance/minimums.ts (minimum payment computation)
    - lib/hooks/* (React Query v5 hooks)
      - hooks/{strategy,assets,transactions,recurring,metrics,realtime,user}.ts
    - lib/api.ts (apiJson helpers)
    - lib/supabase-(browser|from-request|admin).ts
    - lib/redis.ts (getRedis, withLock)
    - lib/providers/auth-provider.tsx (Auth context; collapses duplicate Supabase auth calls)
  - migrations/*.sql (one table/concern per file, idempotent)
  - docs/* and root docs: instructions.md (implementation plan), AGENTS.md (this file)

## 2) Authentication & Session
- Providers: Google, GitHub, Email/Password, Magic Link — via Supabase Auth
- Clients:
  - Browser: supabaseBrowser()
  - Request-scoped Server/API: supabaseFromRequest(req) — ALWAYS use for per‑user endpoints (RLS enforced)
  - Admin: supabaseAdmin() — internal engines, migrations, or scheduled tasks where service role is required; NEVER in request‑scoped user APIs
- Client user state: lib/hooks/user.ts returns { userId, loading }
- AuthProvider: wrap the app provider tree with lib/providers/auth-provider.tsx and consume user state via lib/hooks/user.ts or lib/hooks/useUser.ts (context-backed). Do not call sb.auth.getUser() from multiple components; rely on the single provider to avoid request storms.
- Do not accept user_id from clients; derive from session on server

## 3) Supabase RLS & DB Conventions
- Row Level Security enabled on all user data tables
- Policies follow: SELECT/INSERT/UPDATE/DELETE where auth.uid() = user_id (or item owner) unless server-only table
- Server-only tables (e.g., plaid_webhook_events) restrict to auth.role() = 'service_role'
- Migrations:
  - One file per table/concern; idempotent (IF NOT EXISTS); include RLS and indexes
  - Naming: YYYYMMDD_<table_or_concern>.sql
  - Apply via Supabase MCP: supabase_mcp.apply_migration with name and SQL
- Keep unique indexes for single-row tables per user (e.g., strategy_config(user_id) unique)

## 4) API Patterns
- All JSON APIs return shape:
  - Success: { ok: true, data }
  - Error: { ok: false, error } with appropriate HTTP status
- Use supabaseFromRequest(req) inside request‑scoped APIs; never trust client user_id
- Validate inputs (server) with minimal guards; client forms use zod schemas
- Avoid long blocking work in API: use withLock for concurrency control and quick returns; invalidate caches

## 5) Caching & Locks (Redis — Upstash)
- Keys (per user):
  - strategy:config:{uid} — TTL 300s
  - recs:feed:{uid}, signals:feed:{uid}, metrics:progress:{uid} — TTL 60s
  - Optional lists: debts:list:{uid}, accounts:list:{uid}, transactions:list:{uid} — TTL 60s
- Locks:
  - recs:lock:{uid} — protect recommendation generation
  - plaid:sync:lock:{uid} or plaid:sync:lock:{item_id} — protect Plaid sync
- Invalidation triggers:
  - After recommendations generation
  - After strategy config PUT
  - After Plaid sync success
- Graceful degradation if Redis unavailable; never block core UX

## 6) Realtime (SSE)
- Protected dashboard layout app/(protected)/dashboard/layout.tsx calls:
  - useUser() to get userId
  - useRealtimeSignalsRecommendations(userId) to invalidate React Query keys on changes to signals, recommendations, metrics, and strategy_config
- Ensure new tables that must cause UI refresh either publish via triggers or are read as part of feeds already covered

## 7) Recommendations & Signals
- Authority: lib/recommendations/engine.ts
- Inputs:
  - Strategy Config via lib/strategy/config.ts
  - State via lib/strategy/state.ts (accounts, debts, recurring)
  - Minimums via lib/finance/minimums.ts
- Strategy-sensitive branching [planned]: lib/strategy/simulators/index.ts → hybrid | avalanche | minimums
- Dedupe: optional column recommendations.reco_hash with (user_id, reco_hash) index
- Generation concurrency: wrap in withLock('recs:lock:{uid}')
- Cache invalidation: recs/signals/metrics Redis keys cleared on generation and Plaid sync
- Status model: recommendations { pending|shown|completed|dismissed }, signals { open|acknowledged|resolved }

## 8) Strategy Engine
- Config: lib/strategy/config.ts — getStrategyConfig(userId) with defaults
- State builder: lib/strategy/state.ts — produce FinancialState from DB
- Simulators (planned): lib/strategy/simulators/*
  - avalanche.ts — highest APR first
  - minimums.ts — pay minimums only
  - hybrid.ts — staged yield sweeps and routing preferences
  - index.ts — evaluateStrategy(state, cfg)
- Engine wiring: lib/recommendations/engine.ts loads cfg and evaluation, surfaces summary and focus recommendations

## 9) Minimum Payment Engine
- Canonical: lib/finance/minimums.ts
- Supports: FIXED, PERCENT_OF_BALANCE, INTEREST_ONLY, INTEREST_PLUS_PERCENT, AMORTIZED_SCHEDULE
- Frequency-aware normalization (monthly/bimonthly/biweekly/weekly)
- API: app/api/debts/compute-minimum/route.ts — for live previews in forms

## 10) Plaid Integration
- REST (fetch) client in server routes; do not expose secrets to client
- Webhook: app/api/plaid/webhook/route.ts
  - Verify ES256 via Plaid JWKS
  - Idempotent: store delivery_id in public.plaid_webhook_events (unique)
  - Lock: plaid:sync:lock:{item_id}
  - Persist a public.plaid_sync_runs row (run_key)
  - Process partial retries; record stats; update statuses
- Manual sync: app/api/plaid/sync/route.ts with plaid:sync:lock and run record
- Inserts/upserts for items/accounts/transactions honor RLS and ownership

## 11) Stripe Integration
- APIs: app/api/stripe/(config|checkout/session|portal|webhook)/route.ts
- Webhook must verify signature; update user_billing
- Do not expose secrets; use env configured in .env.local

## 12) UI/UX Standards
- Components: shadcn/ui for inputs, selects, popovers, tooltips, dialogs; compact density
- Tailwind: latest stable compatible with Next 15; keep styles in app/globals.css minimal
- Forms: react-hook-form + zod; optimistic submits where applicable
- Debts: dynamic form by subtype; auto minimum preview box; presets for common min‑pay strategies (1%, 2%, 4%, interest‑only, P+I, amortized)
- Strategy: presets for buffer target ($500/$1000/$1500), high APR threshold (15/20/24%), soon window (3/7/14 days); provenance tooltip for threshold‑driven items
- Signals/Recommendations pages: show provenance info; avoid overwhelming the user — compact tables/cards with key stats
- Notifications: respect rate limits (e.g., 1 per 72h per signal type), quiet hours

## 13) React Query v5 Data Layer
- Hooks under lib/hooks/*
- Keys are stable arrays; 60s staleTime default unless otherwise noted
- Invalidation via realtime and mutation onSuccess

## 14) Error Handling & Observability
- Server APIs always return standard JSON; log server errors with minimal detail
- Client shows concise error toasts/messages
- Track metrics via /api/metrics/progress; cache for 60s

## 15) Security
- Never trust user_id from clients
- Keep RLS on; verify policies exist for all user tables
- Webhooks: verify signatures (Plaid, Stripe)
- Functions and views: prefer security_invoker; avoid mutable search_path
- Rate limit sensitive endpoints (consider IP + user locks)

## 16) Migrations Workflow
- Place SQL in migrations/ with one table/concern per file; idempotent
- Apply with Supabase MCP: supabase_mcp.apply_migration { name, query }
- Order by dependencies (e.g., plaid_webhook_events → plaid_sync_runs → recommendations_reco_hash)
- Re-run advisors after schema changes
- Code-only fixes (e.g., AuthProvider integration, Devtools alias/stub) require no database migrations; do not create empty migrations for such changes

## 17) Tooling (MCP)
- Desktop Commander: file ops, directory creation, read/edit, run build/tests
- Exa MCP: research docs/patterns; include citations in PR descriptions where applicable
- Supabase MCP: list projects, get project, apply migrations, run advisors, generate types

## 18) Checklists
- Adding a new API:
  - [ ] Use supabaseFromRequest
  - [ ] Validate input; derive userId from session
  - [ ] Return { ok, data|error }
  - [ ] Add Redis caching if list/feed; define keys + TTL
  - [ ] Add invalidation sites (mutations, webhook handlers)
- Adding a new table:
  - [ ] Create idempotent migration with RLS + policies + indexes
  - [ ] Update types and hooks
  - [ ] Verify advisors
- Engine change:
  - [ ] Read StrategyConfig
  - [ ] Preserve withLock semantics
  - [ ] Invalidate recs/signals/metrics caches

## 19) Do & Don't
- Do use request‑scoped Supabase clients in APIs
- Do keep Redis caches short‑lived and invalidate explicitly
- Do wire realtime invalidations globally
- Don’t use supabaseAdmin in request handlers
- Don’t accept user_id from clients
- Don’t introduce new component libraries; use shadcn/ui

By contributing, you agree to follow these conventions to ensure a consistent, secure, and high‑quality product.


## References
- Development pitfalls and remedies: docs/known-issues.md (Devtools SegmentViewNode crash alias/stub, env/redirect consistency, Plaid Link token dedup + caching, webhook verification, Redis locks, Stripe redirects)

## 20) October 2025 Updates
- Strategy state (lib/strategy/state.ts): prefers public.monthly_spend_total view (last 3 months avg) to compute txMonthly expenses with 90-day tx fallback preserved.
- Forecast engine (lib/strategy/forecast.ts): avalanche now always applies surplus; hybrid enforces buffer guardrail and adds IUL spread yield boost when configured; 300-month cap for non-amortizing cases.
- Transactions: API index + item routes completed with RLS + Redis invalidations and recs regeneration; hooks added (useCreateTransaction, useUpdateTransaction, useDeleteTransaction); dashboard page uses hooks with optimistic UX.
- Debts: APR percent→fraction transforms; debounced minimum preview via /api/debts/compute-minimum; dynamic inputs by method/frequency with presets.
- Realtime & caching: React Query keys invalidate on writes, SSE subscriptions live under dashboard layout; all feeds (recs/signals/metrics/strategy) share consistent invalidation.
- Conventions: Request-scoped Supabase in APIs; no service role in user routes; short-lived Redis caches with explicit invalidation.
