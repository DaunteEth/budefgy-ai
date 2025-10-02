# Known Issues & Pitfalls

This project uses Next.js App Router, Supabase, Plaid, Stripe, and Upstash Redis. Below are recurring integration pitfalls and their remedies.

1) Next Devtools SegmentViewNode crash in dev
- Symptom: Visiting certain dashboard pages in development throws: "Could not find … segment-explorer-node.js#SegmentViewNode" and halts rendering.
- Cause: Next Devtools userspace module resolution mismatch in some environments.
- Fix implemented: A no-op stub at lib/devtools/SegmentViewNode.tsx with a webpack alias in next.config.ts for development:
  - Aliases:
    • next/dist/next-devtools/userspace/app/segment-explorer-node → lib/devtools/SegmentViewNode.tsx
    • next/dist/esm/next-devtools/userspace/app/segment-explorer-node → lib/devtools/SegmentViewNode.tsx
  - Duplicate Next config removed (next.config.mjs → .bak) to avoid conflicts.
- Alternative (if desired): Disable Devtools entirely when Next exposes a stable flag; current alias approach is minimal and safe.

2) Duplicate Next.js config files
- Symptom: Conflicting .mjs and .ts configs lead to unpredictable behavior.
- Fix implemented: Consolidated into next.config.ts and moved next.config.mjs to next.config.mjs.bak.

3) Mixed base URL envs (NEXT_PUBLIC_BASE_URL vs NEXT_PUBLIC_APP_URL)
- Risk: Inconsistent redirects and internal calls.
- Fix implemented: Standardized to NEXT_PUBLIC_APP_URL across APIs (Plaid sync trigger, Stripe, Plaid Link token redirects).
- Action: Update .env.local accordingly.

4) Group route segments leaking into URLs
- Symptom: Redirects using /(protected)/dashboard cause broken external redirects.
- Fix implemented: All server-side redirects now use /dashboard (no group segments):
  - Stripe checkout success/cancel
  - Stripe portal return_url
  - Plaid link-token redirect_uri

5) Supabase client duplication on the client
- Risk: Multiple Supabase browser instances increase overhead and cause subtle auth state drift.
- Fix implemented: lib/supabase-browser.ts memoizes a singleton Supabase client used across client code.

6) Plaid Link token duplication and inconsistent caching
- Risk: Multiple endpoints with divergent behavior; unnecessary token churn; missing caching.
- Fix implemented:
  - Shared helper lib/plaid/link-token.ts handles Redis caching and creation with redirect_uri/webhook.
  - Both app/api/plaid/link-token and app/api/plaid/link/token/create now use the shared helper.
  - Client-side Plaid Link singleton: lib/plaid/link.ts provides openPlaidLink that fetches a link token, initializes Link, exchanges public_token via /api/plaid/exchange, and handles success/exit.

7) Plaid webhook verification requirements
- Requirement: Verify ES256 JWT from Plaid-Verification header; match request_body_sha256 to raw body.
- Fix implemented: app/api/plaid/webhook/route.ts uses jose to verify JWKS by kid and compares SHA-256 hex of raw body. Runtime forced to nodejs to access raw body.

8) Redis locks for Plaid sync
- Risk: Concurrent syncs per item cause races/duplicate upserts.
- Fix implemented: withLock in lib/redis.ts (SET NX EX + guarded release) ensures one sync per item.

9) Stripe redirects and webhook runtime
- Fixes:
  - Checkout success/cancel and Portal return_url standardized to /dashboard.
  - Stripe webhook route uses runtime='nodejs' to verify raw body signature.

Checklist for local dev
- Ensure .env.local defines:
  - NEXT_PUBLIC_APP_URL
  - NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, (and server SUPABASE_URL/ANON if different)
  - UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN (optional: Redis is graceful if absent)
  - PLAID_CLIENT_ID, PLAID_SECRET, PLAID_ENV, PLAID_WEBHOOK_URL (optional)
  - STRIPE_PUBLISHABLE_KEY, STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, STRIPE_PRICE_ID, STRIPE_ANNUAL_PRICE_ID
  - CRON_SECRET (for internal plaid sync calls from webhook)

Operational notes
- API calls should use lib/api.ts apiJson to automatically attach Supabase Bearer token.
- After Plaid sync completes, caches for recs/signals/metrics are invalidated and recommendations regenerate.
- The Devtools alias is only active in development; production builds are unaffected.
