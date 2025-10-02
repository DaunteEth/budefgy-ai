#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
BASE="${BASE:-http://localhost:3000}"
EMAIL="${EMAIL:-daunte.dev@gmail.com}"
PASS="${PASS:-Qawsedrf1234!}"
ENV_FILE=".env.local"
SUPA_URL="${SUPA_URL:-$(grep -E '^NEXT_PUBLIC_SUPABASE_URL=' "$ENV_FILE" | sed 's/.*=//')}"
SUPA_ANON="${SUPA_ANON:-$(grep -E '^NEXT_PUBLIC_SUPABASE_ANON_KEY=' "$ENV_FILE" | sed 's/.*=//')}"
[ -z "$SUPA_URL" ] && { echo "Missing SUPA_URL from .env.local" >&2; exit 1; }
[ -z "$SUPA_ANON" ] && { echo "Missing SUPA_ANON from .env.local" >&2; exit 1; }
echo "Auth against $SUPA_URL as $EMAIL"
TOKEN="$(curl -sS -X POST "$SUPA_URL/auth/v1/token?grant_type=password" \
  -H "apikey: $SUPA_ANON" -H "Content-Type: application/json" \
  -d "{\"email\":\"$EMAIL\",\"password\":\"$PASS\"}" | python3 - <<'PY'
import sys, json
try:
    print(json.load(sys.stdin).get('access_token',''))
except Exception:
    print('')
PY
)"
[ -z "$TOKEN" ] && { echo "Failed to get access_token" >&2; exit 1; }
if command -v jq >/dev/null 2>&1; then JQ="jq -r ."; else JQ="cat"; fi

AUTH="Authorization: Bearer $TOKEN"
req() {
  local method="$1" path="$2" body="${3:-}"
  echo; echo "### $method $path"
  if [ -n "$body" ]; then
    curl -sS -X "$method" "$BASE$path" -H "$AUTH" -H "Content-Type: application/json" -d "$body" | $JQ
  else
    curl -sS -X "$method" "$BASE$path" -H "$AUTH" | $JQ
  fi
}

# Core endpoints sweep (unaudited execution until user runs the script)
req GET  /api/overview
req GET  /api/metrics/progress
req POST /api/recommendations/generate
req GET  /api/recommendations
req GET  /api/signals
req GET  /api/recurring
req POST /api/recurring '{"name":"Monthly Rent","direction":"debit","amount":2200,"cadence":"monthly","next_due_at":"2025-10-05"}'
req POST /api/recurring '{"name":"Salary","direction":"credit","amount":7000,"cadence":"monthly","next_due_at":"2025-10-06"}'
req GET  /api/transactions
req POST /api/plaid/link-token
req POST /api/plaid/sandbox/connect
req GET  /api/strategy/summary
