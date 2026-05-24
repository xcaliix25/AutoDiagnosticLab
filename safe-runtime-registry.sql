CREATE TABLE IF NOT EXISTS runtime_procedures (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  procedure_key TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT,
  procedure_type TEXT NOT NULL,
  protocol TEXT NOT NULL DEFAULT 'unknown',
  execution_mode TEXT NOT NULL DEFAULT 'read_only',
  safety_level TEXT NOT NULL DEFAULT 'safe_read_only',
  requires_security_access BOOLEAN NOT NULL DEFAULT false,
  requires_oem_validation BOOLEAN NOT NULL DEFAULT true,
  enabled BOOLEAN NOT NULL DEFAULT false,
  read_only BOOLEAN NOT NULL DEFAULT true,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ecu_runtime_bindings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ecu_code TEXT NOT NULL,
  runtime_procedure_id UUID NOT NULL REFERENCES runtime_procedures(id) ON DELETE CASCADE,
  relation_type TEXT NOT NULL DEFAULT 'supported_candidate',
  confidence NUMERIC NOT NULL DEFAULT 0.50,
  enabled BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(ecu_code, runtime_procedure_id)
);

CREATE TABLE IF NOT EXISTS runtime_execution_policies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  procedure_type TEXT NOT NULL UNIQUE,
  default_execution_mode TEXT NOT NULL,
  default_enabled BOOLEAN NOT NULL DEFAULT false,
  default_read_only BOOLEAN NOT NULL DEFAULT true,
  block_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO runtime_execution_policies
  (procedure_type, default_execution_mode, default_enabled, default_read_only, block_reason)
VALUES
  ('read_dtc', 'read_only', true, true, null),
  ('read_measurement', 'read_only', true, true, null),
  ('clear_dtc', 'restricted', false, true, 'Requires verified OEM runtime procedure.'),
  ('actuator_test', 'restricted', false, true, 'Write/action procedure blocked until OEM validation.'),
  ('adaptation', 'oem_verified_only', false, true, 'Adaptation write blocked until OEM validation.'),
  ('coding', 'oem_verified_only', false, true, 'Coding blocked until OEM validation.'),
  ('immobilizer', 'oem_verified_only', false, true, 'Immobilizer operations blocked until OEM validation.'),
  ('flash', 'oem_verified_only', false, true, 'Flash operations blocked until OEM validation.')
ON CONFLICT (procedure_type) DO NOTHING;
