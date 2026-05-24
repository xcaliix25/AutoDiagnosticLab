CREATE TABLE IF NOT EXISTS oem_dtc_dictionary (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  oem text NOT NULL,
  dtc_code text NOT NULL,

  title text,
  description text,

  severity text,
  subsystem text,

  source_system text NOT NULL,
  raw jsonb NOT NULL DEFAULT '{}'::jsonb,

  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_oem_dtc_unique
  ON oem_dtc_dictionary(oem, dtc_code);

CREATE INDEX IF NOT EXISTS idx_oem_dtc_code
  ON oem_dtc_dictionary(dtc_code);
