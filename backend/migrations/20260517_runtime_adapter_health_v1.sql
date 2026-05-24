CREATE TABLE IF NOT EXISTS runtime_adapter_health (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  adapter_key text NOT NULL,

  online boolean NOT NULL DEFAULT false,

  last_seen_at timestamptz,
  last_error_at timestamptz,

  latency_ms numeric,
  timeout_count integer NOT NULL DEFAULT 0,
  dropped_frame_count integer NOT NULL DEFAULT 0,

  bus_load_percent numeric,

  status text NOT NULL DEFAULT 'unknown',

  raw jsonb NOT NULL DEFAULT '{}'::jsonb,

  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_runtime_adapter_health_adapter
  ON runtime_adapter_health(adapter_key);

CREATE INDEX IF NOT EXISTS idx_runtime_adapter_health_created
  ON runtime_adapter_health(created_at DESC);
