-- RUNTIME ADAPTER REGISTRY V1

CREATE TABLE IF NOT EXISTS runtime_adapters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  adapter_key text UNIQUE NOT NULL,
  adapter_name text NOT NULL,
  adapter_type text NOT NULL,

  transport_family text NOT NULL,
  default_interface text,

  supports_can boolean NOT NULL DEFAULT false,
  supports_isotp boolean NOT NULL DEFAULT false,
  supports_uds boolean NOT NULL DEFAULT false,
  supports_kwp boolean NOT NULL DEFAULT false,
  supports_kline boolean NOT NULL DEFAULT false,
  supports_j2534 boolean NOT NULL DEFAULT false,

  live_enabled boolean NOT NULL DEFAULT false,
  dry_run_default boolean NOT NULL DEFAULT true,

  safety_level text NOT NULL DEFAULT 'readonly',

  raw jsonb NOT NULL DEFAULT '{}'::jsonb,

  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_runtime_adapters_type
  ON runtime_adapters(adapter_type);

CREATE INDEX IF NOT EXISTS idx_runtime_adapters_transport
  ON runtime_adapters(transport_family);
