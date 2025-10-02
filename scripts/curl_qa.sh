#!/usr/bin/env bash
set -euo pipefail

# Base configuration (override via env)
BASE=${BASE:-http://localhost:3000}
SUPA_URL=${SUPA_URL:-https://rocdmuvqzdxjjwhyancx.supabase.co}
SUPA_ANON=${SUPA_ANON:-eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJvY2RtdXZxemR4amp3aHlhbmN4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTkxMDQ4MTksImV4cCI6MjA3NDY4MDgxOX0.RdGsq8AMBWoyCqaHD5oZULs7aAfGbinDAnLxuD0A8vY}
EMAIL=${EMAIL:-daunte.dev@gmail.com}
PASS=${PASS:-Qawsedrf1234!}

get_token() {
  curl -sS -X POST "$SUPA_URL/auth/v1/token?grant_type=password" \
    -H "apikey: $SUPA_ANON" -H "Content-Type: application/json" \
    -d "{\"email\":\"$EMAIL\",\"password\":\"$PASS\"}" | jq -r .access_token
}

TOKEN=${TOKEN:-$(get_token)}
if [ -z "${TOKEN}" ] || [ "${TOKEN}" = "null" ]; then
  echo "ERROR: Failed to obtain Supabase access_token" >&2; exit 1
fi

auth_header() { printf "Authorization: Bearer %s" "$TOKEN"; }

call() {
  local method="$1"; shift; local path="$1"; shift; local body="${1:-}"
  if [ -n "$body" ]; then
    curl -sS -X "$method" "$BASE$path" -H "$(auth_header)" -H "Content-Type: application/json" -d "$body"; echo
  else
    curl -sS -X "$method" "$BASE$path" -H "$(auth_header)"; echo
  fi
}
