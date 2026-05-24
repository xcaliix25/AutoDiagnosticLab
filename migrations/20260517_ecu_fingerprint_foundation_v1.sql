CREATE TABLE IF NOT EXISTS ecu_fingerprints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  ecu_variant_id uuid,

  ecu_code text NOT NULL,

  supplier_name text,
  hardware_number text,
  software_number text,
  software_version text,
  coding text,
  component_name text,

  protocol text,
  transport text,

  make_key text,
  platform_code text,
  engine_code text,

  confidence numeric NOT NULL DEFAULT 0.85,

  source_system text NOT NULL,
  raw jsonb NOT NULL DEFAULT '{}'::jsonb,

  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ecu_fingerprints_ecu
  ON ecu_fingerprints(ecu_code);

CREATE INDEX IF NOT EXISTS idx_ecu_fingerprints_hw
  ON ecu_fingerprints(hardware_number);

CREATE INDEX IF NOT EXISTS idx_ecu_fingerprints_sw
  ON ecu_fingerprints(software_number);
