CREATE TABLE IF NOT EXISTS vehicle_ecu_topologies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  manufacturer text NOT NULL,
  platform_code text NOT NULL,

  ecu_code text NOT NULL,
  ecu_family text,

  mandatory_module boolean NOT NULL DEFAULT true,

  protocol text,
  transport text,

  diagnostic_role text,

  confidence numeric NOT NULL DEFAULT 0.85,

  source_system text NOT NULL,
  raw jsonb NOT NULL DEFAULT '{}'::jsonb,

  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_vehicle_ecu_topologies_platform
  ON vehicle_ecu_topologies(platform_code);

CREATE INDEX IF NOT EXISTS idx_vehicle_ecu_topologies_ecu
  ON vehicle_ecu_topologies(ecu_code);
