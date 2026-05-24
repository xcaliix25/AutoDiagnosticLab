CREATE TABLE IF NOT EXISTS telemetry_measurement_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  canonical_key text UNIQUE NOT NULL,

  decoder_key text NOT NULL,
  unit text,
  scale numeric NOT NULL DEFAULT 1,
  offset_value numeric NOT NULL DEFAULT 0,
  byte_order text NOT NULL DEFAULT 'big_endian',
  signed_value boolean NOT NULL DEFAULT false,

  min_plausible numeric,
  max_plausible numeric,

  source_system text NOT NULL DEFAULT 'manual:ssot',
  confidence numeric NOT NULL DEFAULT 0.80,

  raw jsonb NOT NULL DEFAULT '{}'::jsonb,

  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_telemetry_measurement_profiles_decoder
  ON telemetry_measurement_profiles(decoder_key);
