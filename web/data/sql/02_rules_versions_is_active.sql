-- Track which rules snapshot is currently applied / live.
alter table public.rules_versions
  add column if not exists is_active boolean not null default false;

create index if not exists rules_versions_is_active_idx
  on public.rules_versions (is_active)
  where is_active = true;
