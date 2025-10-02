-- 20251001_recommendations_reco_hash.sql
-- Purpose: Add optional dedupe hash for recommendations and supporting index

alter table if exists public.recommendations
  add column if not exists reco_hash text;

create index if not exists recommendations_user_reco_hash_idx
  on public.recommendations(user_id, reco_hash);
