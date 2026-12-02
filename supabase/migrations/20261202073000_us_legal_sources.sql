begin;

create table banglog_plus.us_legal_sources (
  source_id text not null check (length(source_id) > 0),
  version text not null check (length(version) > 0),
  jurisdiction text not null check (jurisdiction ~ '^US-([A-Z]{2}|FED)$'),
  metadata jsonb not null check (jsonb_typeof(metadata) = 'object'),
  chunk jsonb not null check (jsonb_typeof(chunk) = 'object'),
  checked_at timestamptz not null,
  expires_at timestamptz not null check (expires_at > checked_at),
  revoked_at timestamptz,
  approval_sha256 text check (approval_sha256 ~ '^[0-9a-f]{64}$'),
  external_llm_allowed boolean not null default false,
  primary key (source_id, version),
  check (metadata ?& array['id','version','jurisdiction','url'] and
    metadata->>'id' = source_id and metadata->>'version' = version and
    metadata->>'jurisdiction' = jurisdiction and metadata->>'url' like 'https://%'),
  check (chunk ?& array['sourceId','sourceVersion'] and
    chunk->>'sourceId' = source_id and chunk->>'sourceVersion' = version),
  check (not external_llm_allowed or approval_sha256 is not null)
);

create trigger immutable_us_legal_text
  before update of source_id,version,jurisdiction,metadata,chunk or delete
  on banglog_plus.us_legal_sources
  for each row execute function banglog_plus.reject_source_change();

alter table banglog_plus.us_legal_sources enable row level security;
alter table banglog_plus.us_legal_sources force row level security;
revoke all on table banglog_plus.us_legal_sources from public;
grant select on table banglog_plus.us_legal_sources to banglog_plus_server;
create policy read_current_us_law on banglog_plus.us_legal_sources
  for select to banglog_plus_server
  using (approval_sha256 is not null and revoked_at is null
    and checked_at <= now() and expires_at > now());

commit;
