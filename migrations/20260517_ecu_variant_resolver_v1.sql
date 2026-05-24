CREATE TABLE IF NOT EXISTS ecu_variant_resolutions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  ecu_code text NOT NULL,

  supplier_name text,
  hardware_number text,
  software_number text,
  ecu_name text,

  resolved_variant text,
  oem_family text,

  protocol text,
  transport text,

  confidence numeric NOT NULL DEFAULT 0.80,

  source_system text NOT NULL,
  raw jsonb NOT NULL DEFAULT '{}'::jsonb,

  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ecu_variant_resolutions_ecu
  ON ecu_variant_resolutions(ecu_code);

CREATE INDEX IF NOT EXISTS idx_ecu_variant_resolutions_hw
  ON ecu_variant_resolutions(hardware_number);
