export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY,
  api_key_hash text NOT NULL UNIQUE,
  wallet_address text,
  label text,
  created_at timestamptz NOT NULL,
  last_seen_at timestamptz NOT NULL,
  last_daily_summary_at timestamptz
);

CREATE TABLE IF NOT EXISTS devices (
  token text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  platform text,
  created_at timestamptz NOT NULL,
  last_seen_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS devices_user_id_idx ON devices(user_id);

CREATE TABLE IF NOT EXISTS watchlist (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  network text NOT NULL,
  address text NOT NULL,
  symbol text,
  name text,
  note text,
  created_at timestamptz NOT NULL,
  UNIQUE(user_id, network, address)
);
CREATE INDEX IF NOT EXISTS watchlist_user_id_idx ON watchlist(user_id);

CREATE TABLE IF NOT EXISTS alerts (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  network text NOT NULL,
  address text NOT NULL,
  type text NOT NULL,
  threshold double precision,
  device_token text NOT NULL,
  symbol text,
  name text,
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  last_triggered_at timestamptz
);
CREATE INDEX IF NOT EXISTS alerts_user_id_idx ON alerts(user_id);
CREATE INDEX IF NOT EXISTS alerts_token_idx ON alerts(network, address);

CREATE TABLE IF NOT EXISTS wallets (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device_token text,
  network text NOT NULL,
  address text NOT NULL,
  label text,
  created_at timestamptz NOT NULL,
  last_refreshed_at timestamptz,
  last_activity_alert_at timestamptz,
  UNIQUE(user_id, network, address)
);
CREATE INDEX IF NOT EXISTS wallets_user_id_idx ON wallets(user_id);

-- Primary key wallet_id gives Realtime a stable replica identity.
CREATE TABLE IF NOT EXISTS wallet_snapshots (
  wallet_id uuid PRIMARY KEY REFERENCES wallets(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  network text NOT NULL,
  address text NOT NULL,
  total_value_usd double precision NOT NULL,
  change_24h_usd double precision NOT NULL,
  change_24h_pct double precision NOT NULL,
  holdings_count integer NOT NULL,
  realized_pnl_usd double precision NOT NULL DEFAULT 0,
  unrealized_pnl_usd double precision NOT NULL DEFAULT 0,
  tokens jsonb NOT NULL DEFAULT '[]'::jsonb,
  recent_trades jsonb NOT NULL DEFAULT '[]'::jsonb,
  at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS wallet_snapshots_user_id_idx ON wallet_snapshots(user_id);

CREATE TABLE IF NOT EXISTS token_snapshots (
  key text PRIMARY KEY,
  network text NOT NULL,
  address text NOT NULL,
  mint_authority boolean NOT NULL,
  freeze_authority boolean NOT NULL,
  top10_pct double precision NOT NULL,
  liquidity_usd double precision NOT NULL,
  price_usd double precision NOT NULL,
  holders_count integer NOT NULL,
  at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS history_series (
  key text PRIMARY KEY,
  kind text NOT NULL,
  network text NOT NULL,
  subject text NOT NULL,
  interval text NOT NULL,
  fields jsonb NOT NULL DEFAULT '[]'::jsonb,
  points jsonb NOT NULL DEFAULT '[]'::jsonb,
  segments jsonb NOT NULL DEFAULT '[]'::jsonb,
  source_endpoint text,
  updated_at timestamptz NOT NULL
);

-- Brief domain. briefs.payload is the canonical Brief JSON; the normalized
-- tables make citations/items queryable and deliveries auditable.
CREATE TABLE IF NOT EXISTS briefs (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  wallet_id uuid REFERENCES wallets(id) ON DELETE SET NULL,
  kind text NOT NULL DEFAULT 'on_demand',
  status text NOT NULL DEFAULT 'queued',
  as_of timestamptz NOT NULL,
  generated_at timestamptz NOT NULL DEFAULT now(),
  summary text NOT NULL DEFAULT '',
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  share_slug text UNIQUE,
  visibility text NOT NULL DEFAULT 'private',
  model text,
  prompt_version text,
  cost_usd numeric(12,6) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS briefs_user_created_idx ON briefs(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS briefs_wallet_idx ON briefs(wallet_id);
CREATE INDEX IF NOT EXISTS briefs_status_idx ON briefs(status);

CREATE TABLE IF NOT EXISTS brief_items (
  id uuid PRIMARY KEY,
  brief_id uuid NOT NULL REFERENCES briefs(id) ON DELETE CASCADE,
  section text NOT NULL,
  rank integer NOT NULL,
  symbol text,
  address text,
  name text,
  title text NOT NULL,
  why text,
  metric_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  citation_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  materiality double precision,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(brief_id, section, rank)
);
CREATE INDEX IF NOT EXISTS brief_items_brief_idx ON brief_items(brief_id);

CREATE TABLE IF NOT EXISTS citations (
  brief_id uuid NOT NULL REFERENCES briefs(id) ON DELETE CASCADE,
  citation_key text NOT NULL,
  endpoint text NOT NULL,
  params jsonb NOT NULL DEFAULT '{}'::jsonb,
  fetched_at timestamptz NOT NULL,
  source_url text,
  response_hash text,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (brief_id, citation_key)
);
CREATE INDEX IF NOT EXISTS citations_brief_idx ON citations(brief_id);

CREATE TABLE IF NOT EXISTS deliveries (
  id uuid PRIMARY KEY,
  brief_id uuid NOT NULL REFERENCES briefs(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  channel text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  external_id text,
  error text,
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS deliveries_brief_idx ON deliveries(brief_id);
CREATE INDEX IF NOT EXISTS deliveries_status_idx ON deliveries(status, created_at);

CREATE TABLE IF NOT EXISTS ai_runs (
  id uuid PRIMARY KEY,
  brief_id uuid REFERENCES briefs(id) ON DELETE CASCADE,
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  provider text NOT NULL,
  model text NOT NULL,
  prompt_version text,
  status text NOT NULL DEFAULT 'pending',
  input_tokens integer,
  output_tokens integer,
  cost_usd numeric(12,6),
  latency_ms integer,
  error text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_runs_brief_idx ON ai_runs(brief_id);
CREATE INDEX IF NOT EXISTS ai_runs_created_idx ON ai_runs(created_at DESC);

-- Personalization. Users declare interests beyond their wallet and watchlist;
-- the collector uses this to build the relevance universe.
CREATE TABLE IF NOT EXISTS user_profiles (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  timezone text NOT NULL DEFAULT 'UTC',
  language text NOT NULL DEFAULT 'en',
  brief_frequency text NOT NULL DEFAULT 'daily',
  max_items integer NOT NULL DEFAULT 8,
  risk_appetite text NOT NULL DEFAULT 'balanced',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS interest_tags (
  id text PRIMARY KEY,
  kind text NOT NULL,
  label text NOT NULL,
  parent_id text REFERENCES interest_tags(id) ON DELETE SET NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS interest_tags_kind_idx ON interest_tags(kind);

INSERT INTO interest_tags (id, kind, label) VALUES
  ('asset_class:memecoin', 'asset_class', 'Memecoins'),
  ('asset_class:rwa-stock', 'asset_class', 'Tokenized stocks'),
  ('asset_class:etf', 'asset_class', 'ETFs'),
  ('asset_class:stablecoin', 'asset_class', 'Stablecoins'),
  ('asset_class:layer1', 'asset_class', 'Layer 1'),
  ('asset_class:defi', 'asset_class', 'DeFi'),
  ('ecosystem:solana', 'ecosystem', 'Solana'),
  ('ecosystem:ethereum', 'ecosystem', 'Ethereum'),
  ('ecosystem:base', 'ecosystem', 'Base'),
  ('sector:tech', 'sector', 'Technology'),
  ('sector:ecommerce', 'sector', 'E-commerce'),
  ('sector:ai', 'sector', 'AI'),
  ('sector:energy', 'sector', 'Energy'),
  ('sector:healthcare', 'sector', 'Healthcare'),
  ('sector:finance', 'sector', 'Finance'),
  ('theme:rwa', 'theme', 'RWA'),
  ('theme:long-tail', 'theme', 'Long tail'),
  ('theme:memes', 'theme', 'Memes')
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS user_interests (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tag_id text NOT NULL REFERENCES interest_tags(id) ON DELETE CASCADE,
  weight double precision NOT NULL DEFAULT 1 CHECK (weight >= 0 AND weight <= 1),
  source text NOT NULL DEFAULT 'declared',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, tag_id)
);
CREATE INDEX IF NOT EXISTS user_interests_user_idx ON user_interests(user_id);

CREATE TABLE IF NOT EXISTS user_token_interests (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  network text NOT NULL DEFAULT 'solana',
  address text NOT NULL,
  coin_id text,
  symbol text,
  name text,
  weight double precision NOT NULL DEFAULT 1 CHECK (weight >= 0 AND weight <= 1),
  source text NOT NULL DEFAULT 'declared',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, network, address)
);
CREATE INDEX IF NOT EXISTS user_token_interests_user_idx ON user_token_interests(user_id);

CREATE TABLE IF NOT EXISTS user_exclusions (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL,
  value text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, kind, value)
);
CREATE INDEX IF NOT EXISTS user_exclusions_user_idx ON user_exclusions(user_id);

CREATE TABLE IF NOT EXISTS subscriptions (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  plan text NOT NULL DEFAULT 'free',
  status text NOT NULL DEFAULT 'active',
  provider text,
  period_start timestamptz,
  period_end timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS credit_accounts (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  balance integer NOT NULL DEFAULT 0 CHECK (balance >= 0),
  lifetime_granted integer NOT NULL DEFAULT 0 CHECK (lifetime_granted >= 0),
  lifetime_used integer NOT NULL DEFAULT 0 CHECK (lifetime_used >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS credit_ledger (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  delta integer NOT NULL CHECK (delta <> 0),
  reason text NOT NULL,
  reference text,
  idempotency_key text,
  balance_after integer NOT NULL CHECK (balance_after >= 0),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS credit_ledger_user_created_idx ON credit_ledger(user_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS credit_ledger_idempotency_idx
  ON credit_ledger(user_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS payments (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider text NOT NULL DEFAULT 'solana_usdc',
  tx_signature text UNIQUE,
  reference text UNIQUE,
  amount_usd numeric(12,6) NOT NULL,
  credits integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'pending',
  raw jsonb NOT NULL DEFAULT '{}'::jsonb,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS payments_user_created_idx ON payments(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS payments_status_idx ON payments(status);

-- Deterministic analytics results are cached by canonical request hash.
CREATE TABLE IF NOT EXISTS analytics_cache (
  cache_key text PRIMARY KEY,
  kind text NOT NULL,
  engine_version text NOT NULL,
  request jsonb NOT NULL,
  result jsonb NOT NULL,
  range_closed boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  hit_count integer NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS analytics_cache_expires_idx ON analytics_cache(expires_at);

CREATE TABLE IF NOT EXISTS saved_analyses (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  wallet_id uuid REFERENCES wallets(id) ON DELETE SET NULL,
  name text NOT NULL,
  kind text NOT NULL,
  request jsonb NOT NULL,
  result_id text,
  visibility text NOT NULL DEFAULT 'private',
  share_slug text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS saved_analyses_user_idx ON saved_analyses(user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS saved_strategies (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  wallet_id uuid REFERENCES wallets(id) ON DELETE SET NULL,
  name text NOT NULL,
  rule jsonb NOT NULL,
  last_result_id text,
  last_run_at timestamptz,
  visibility text NOT NULL DEFAULT 'private',
  share_slug text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS saved_strategies_user_idx ON saved_strategies(user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS analytics_runs (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL,
  result_id text NOT NULL,
  request jsonb NOT NULL,
  result jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS analytics_runs_user_idx ON analytics_runs(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS agent_runs (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  prompt text NOT NULL,
  status text NOT NULL,
  prose text NOT NULL DEFAULT '',
  ui jsonb NOT NULL DEFAULT '{"version":"coindaytime.ui.v1","nodes":[]}'::jsonb,
  proposals jsonb NOT NULL DEFAULT '[]'::jsonb,
  steps jsonb NOT NULL DEFAULT '[]'::jsonb,
  citations jsonb NOT NULL DEFAULT '[]'::jsonb,
  tool_calls integer NOT NULL DEFAULT 0,
  cached integer NOT NULL DEFAULT 0,
  input_tokens integer,
  output_tokens integer,
  cost_usd numeric,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS agent_runs_user_idx ON agent_runs(user_id, created_at DESC);
`;
