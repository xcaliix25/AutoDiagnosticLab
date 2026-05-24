CREATE TABLE IF NOT EXISTS vin_vehicle_resolutions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  vin text NOT NULL,

  wmi text,
  manufacturer text,
  country text,

  platform_code text,
  generation text,
  engine_family text,

  probable_make text,
  probable_model text,

  confidence numeric NOT NULL DEFAULT 0.80,

  source_system text NOT NULL,
  raw jsonb NOT NULL DEFAULT '{}'::jsonb,

  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_vin_vehicle_resolutions_vin
  ON vin_vehicle_resolutions(vin);

CREATE INDEX IF NOT EXISTS idx_vin_vehicle_resolutions_wmi
  ON vin_vehicle_resolutions(wmi);
