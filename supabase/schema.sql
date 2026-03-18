create table if not exists workspaces (
  id text primary key,
  mode text not null,
  name text not null,
  story text not null,
  owner_email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists workspace_members (
  workspace_id text not null references workspaces(id) on delete cascade,
  user_email text not null,
  role text not null default 'owner',
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_email)
);

create table if not exists oauth_accounts (
  id text primary key,
  workspace_id text not null references workspaces(id) on delete cascade,
  provider text not null,
  auth_mode text not null,
  external_user_id text,
  access_token text,
  refresh_token text,
  expires_at timestamptz,
  scopes text[] not null default '{}',
  metadata jsonb not null default '{}'::jsonb
);

create table if not exists connector_state (
  workspace_id text not null references workspaces(id) on delete cascade,
  provider text not null,
  status text not null,
  auth_mode text not null,
  connected_at timestamptz,
  last_synced_at timestamptz,
  cursor text,
  last_error text,
  source_count integer not null default 0,
  label text not null,
  primary key (workspace_id, provider)
);

create table if not exists sync_jobs (
  id text primary key,
  workspace_id text not null references workspaces(id) on delete cascade,
  provider text not null,
  kind text not null,
  status text not null,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  completed_at timestamptz,
  message text not null
);

create table if not exists source_events (
  id text primary key,
  workspace_id text not null references workspaces(id) on delete cascade,
  provider text not null,
  external_id text not null,
  event_type text not null,
  actor_id text,
  source_timestamp timestamptz not null,
  raw_ref text,
  thread_ref text,
  entity_refs text[],
  checksum text,
  payload jsonb not null default '{}'::jsonb
);

create table if not exists workspace_snapshots (
  workspace_id text primary key references workspaces(id) on delete cascade,
  snapshot jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists agent_runs (
  id text primary key,
  workspace_id text not null references workspaces(id) on delete cascade,
  role text not null,
  provider text not null,
  status text not null,
  started_at timestamptz not null,
  completed_at timestamptz not null,
  duration_ms integer not null,
  headline text not null,
  summary text not null,
  notes jsonb not null default '[]'::jsonb,
  artifacts jsonb not null default '[]'::jsonb
);

create table if not exists action_proposals (
  id text primary key,
  workspace_id text not null references workspaces(id) on delete cascade,
  provider text not null,
  type text not null,
  title text not null,
  rationale jsonb not null default '[]'::jsonb,
  preview_payload jsonb not null default '{}'::jsonb,
  execute_payload jsonb not null default '{}'::jsonb,
  risk_level text not null,
  requires_human_approval boolean not null default true,
  target text not null,
  status text not null,
  source_refs text[] not null default '{}',
  provider_response jsonb,
  approved_by text,
  approved_at timestamptz,
  executed_at timestamptz
);

create table if not exists action_executions (
  id text primary key,
  workspace_id text not null references workspaces(id) on delete cascade,
  action_id text not null,
  provider text not null,
  status text not null,
  created_at timestamptz not null,
  message text not null,
  provider_response jsonb
);

create table if not exists webhook_deliveries (
  id text primary key,
  workspace_id text,
  provider text not null,
  payload jsonb not null default '{}'::jsonb,
  headers jsonb not null default '{}'::jsonb,
  received_at timestamptz not null default now(),
  processed_at timestamptz
);
