# Budgefy UI Functional Requirements

Last updated: 2025-10-01
Scope: Dashboard surfaces (Overview, Accounts, Transactions, Recurring, Assets, Debts, Strategy, Recommendations, Signals), API contracts, caching, RLS, UX/Tailwind, and E2E verification.

## Context
- App: a0-budgefy-4.0 (Next.js)
- Auth: Supabase Auth (JWT), client: supabaseBrowser, server: supabaseFromRequest
- Data: Supabase Postgres (public schema); Redis caching (Upstash)
- Integrations: Plaid (Sandbox), Stripe (Billing)

## High-Level QA Summary
- Transactions page previously 404/redirected; now implemented with filters, robust states
- Plaid Link: link-token route hardened; duplicate CTA removed; demo banner added on Dashboard
- Recommendations/Signals: routes wired; status mapping UI↔DB aligned; metrics v2 aggregates
- Recurring: API/DTO aligned (amount_estimate↔amount, next_due_date↔next_due_at); candidates endpoint added
- Strategy: summary API wired to forecast; Dashboard CTA injected showing months and interest

## Environment & Auth Requirements
- NEXT_PUBLIC_SUPABASE_URL/ANON set; server-side uses SUPABASE_URL/ANON
- Authorization: Bearer <access_token> accepted on server routes via supabaseFromRequest
- Cookies: sb-*-auth-token JSON cookie also supported; client fetch uses apiJson with token injection
## Dashboard Requirements
- Show Net Worth snapshot: Accounts + Assets − Debts with currency formatting
- Demo banner when no Plaid accounts: CTA to Connect via Plaid and Add Recurring
- Actions: Connect bank (Plaid Link) + Resync (POST /api/plaid/sync)
- Automation Health: counts from /api/metrics/progress (signals open/resolved; recs pending/completed)
- Workspace shortcuts show counts for Accounts/Assets/Debts/Recurring

### Strategy CTA (Debt Freedom Forecast)
- Client fetch: GET /api/strategy/summary via apiJson; cache via Redis server-side
- Display months to debt freedom and total interest for: minimums, avalanche, hybrid
- Link to Strategy page
- Loading state: "Computing strategy forecast…"

### UX & Tailwind (Dashboard)
- Use bg-primary/5 accents for CTA cards; Badge variant="secondary" for experimental labels
- Ensure mobile-friendly grid (lg:grid-cols-3, responsive gaps)
- Error states should display a concise message with destructive color
## Accounts & Plaid
- Single CTA to Connect via Plaid (no duplicates). Button disabled until Plaid script ready
- Link flow (client):
  1) POST /api/plaid/link-token → { ok, link_token } (accept body.data.link_token as fallback)
  2) Plaid Link onSuccess(public_token) → POST /api/plaid/exchange
  3) Then POST /api/plaid/sync, refetch accounts
- Manual accounts: create(name, class, currency, balance), update(name), delete (Plaid-sourced read-only)
- Empty state: one CTA cluster to Connect or Add manual
- Error handling: toast/message for link token failures and exchange/sync failures
- Balances: currency formatting; badges indicate source (plaid/manual)

### Plaid Sandbox (Dev)
- /api/plaid/sandbox/connect: optional dev helper to generate sandbox items and trigger sync
- Environment: PLAID_CLIENT_ID, PLAID_SECRET, PLAID_ENV, PLAID_PRODUCTS, PLAID_COUNTRY_CODES, PLAID_WEBHOOK_URL
- After link/exchange/sync: invalidate caches (accounts:list, tx:list:default, recs:feed, signals:feed, metrics:v2, strategy:summary)
## Transactions
- List: GET /api/transactions with filters: limit, offset, since, until, category, account_id, source, q
- Default page cached (tx:list:<user>:default); invalidate on any write affecting tx/accounts
- Client: useTransactions(params) reads { ok, data } and shows loading/error/empty states
- Deletions: only manual tx; Plaid-synced read-only (button disabled with tooltip)
- Create (manual): POST /api/transactions (account must be manual); non-pending updates account balance/available
- Filters: search q on description/merchant; source filter (all/manual/plaid)
- Sorting: occurred_at desc, then created_at desc
- UX: currency formatting, Badge for source, responsive table; clear empty-state with CTA to Accounts
- Errors: parse server error JSON; display concise destructive message
## Recurring
- List: GET /api/recurring → { ok, data: Array<{ id, name, type, amount, cadence, next_due_at }> }
- Create: POST /api/recurring with { name, type, amount, cadence, next_due_at? }
  - Server maps to DB fields: amount_estimate, next_due_date, type/direction
  - On success: invalidate caches (recurring, metrics v2, recs, signals, strategy) and trigger recommendation regeneration
- Update/Delete: PATCH/DELETE /api/recurring/[id]
  - PATCH payload maps UI fields to DB as above; postpone action updates next_due_at (+30d)
- Suggestions: GET /api/recurring/candidates → { ok, data: { items: Candidate[] } }
  - Infers cadence from recent transactions; returns normalized labels and next_due_at estimate
- UX: loading, error, empty states; currency formatting; type badges; uppercase cadence
- Optimistic UI: create/update/delete mutate with immediate cache update and server reconciliation
## Assets & Debts
### Assets
- List: GET /api/assets (existing hooks: useAssets); fields: { id, name, type, value, source }
- Create/Update/Delete manual assets; Plaid-sourced read-only
- Currency formatting for value; totals feed Net Worth panel
- Invalidate caches on write: assets, metrics v2, strategy summary, recs/signals when applicable
- Realtime: subscribe to assets table changes and invalidate useQuery(['assets'])

### Debts
- List: GET /api/debts (useDebts); fields: { id, name, balance, apr, min_payment_method, min_payment_amount?, term_months?, source }
- APR stored as fraction (0-1). UI that captures percent must convert to fraction when saving; display as percent if desired
- Create/Update/Delete manual debts; Plaid-sourced read-only
- Minimums: computeMinimumPayment used server-side (AMORTIZED_SCHEDULE default). Validate fields accordingly
- On write: invalidate debts, metrics v2, strategy summary, recs/signals; trigger recommendation regeneration
- Realtime: subscribe to debts changes; invalidate useQuery(['debts'])
- UX: inputs with numeric validation (step, min/max). Destructive color for errors. Responsive table layout
## Recommendations & Signals
### Recommendations
- List: GET /api/recommendations → { ok, data: Recommendation[] } cached key recs:feed:<user>
- Generate: POST /api/recommendations/generate triggers engine; invalidates recs/signals/metrics/strategy caches
- Update: PATCH /api/recommendations/[id] with { status, body?, priority?, snooze_until? }
  - UI→DB status mapping: completed→accepted, snoozed→expired, others pass-through (pending/shown/dismissed)
  - When status accepted, set completed_at; auto-resolve linked signal if present
- UX: Pending/Completed counts shown on Dashboard via metrics v2; list surfaces clear action affordances

### Signals
- List: GET /api/signals → { ok, data: Signal[] } cached key signals:feed:<user>
- Update: PATCH /api/signals/[id] with { status: 'open'|'acknowledged'|'resolved' }
- Auto-resolution: recommendation acceptance resolves linked signal (server-side)
- UX: Empty-state for no active signals; counts (open/resolved) displayed in Automation Health
- Realtime: subscribe to signals and recommendations tables to invalidate client queries on change
## Strategy & IUL
- Config shape (StrategyConfig):
  - routing_prefs: { strategy: 'hybrid'|'avalanche'|'minimums', soon_window_days: 1-60, cycle: { start_day: 1-28, frequency: 'monthly'|'biweekly'|'weekly' } }
  - risk_guardrails: { buffer_target: $ (0..1e6), high_apr_threshold: 0..1 }
  - vehicle_prefs: { use_yield_sweeps: bool, iul?: { enabled: bool, crediting_rate: 0..1, borrow_rate: 0..1, auto_route_income: bool, spread_min: 0..1 } }
- Strategy summary (GET /api/strategy/summary): builds FinancialState, runs forecastAll → { minimums, avalanche, hybrid }
  - Hybrid: adds monthly yield estimate when iul.enabled and (crediting_rate - borrow_rate) ≥ spread_min
  - Guardrail: if available cash < buffer_target, extra allocation = 0 until buffer met
- UI (Dashboard CTA): display months and total interest for minimums/avalanche/hybrid; link to Strategy page
- Strategy page:
  - Form backed by useStrategyConfig/useSaveStrategyConfig; zod-validated
  - RegenerateButton calls POST /api/recommendations/generate and reflects status
- UX: numeric inputs with step and ranges; toggles for switches; responsive layout
## Caching, Realtime, Locks
- Redis keys (TTL≈60s unless noted):
  - accounts:list:<user>, tx:list:<user>:default, recurring:list:<user>
  - recs:feed:<user>, signals:feed:<user>
  - metrics:progress:v2:<user>
  - strategy:summary:<user>
- Invalidation on writes (create/update/delete, plaid exchange/sync):
  - Always clear affected keys above; also re-run generateRecommendations(userId) where relevant
- Client-side: react-query caches per hook; invalidate on Supabase Realtime events (transactions, assets, debts, recurring, signals, recommendations)
- SSE/Realtime: Implemented via Supabase channels (postgres_changes) in hooks to keep UI fresh
- Locks: Recommendation engine uses withLock (noted in code) to prevent duplicate runs; ensure idempotent upserts (reco_hash) in engine
- API patterns: server-only supabaseFromRequest attaches Bearer token or sb auth cookie; responses are { ok, data?, error? } with JSON content-type