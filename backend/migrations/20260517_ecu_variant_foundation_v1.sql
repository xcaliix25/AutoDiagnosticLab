-- ECU VARIANT FOUNDATION V1
-- SSoT vrstva pro ECU varianty, protokoly, adresy a bezpečné mapování runtime procedur.

CREATE TABLE IF NOT EXISTS ecu_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ecu_code text NOT NULL,
  variant_key text NOT NULL,
  vendor text,
  family text,
  display_name text NOT NULL,
  description text,
  source_system text NOT NULL DEFAULT 'manual:ssot',
  confidence numeric NOT NULL DEFAULT 0.70,
  raw jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (ecu_code, variant_key)
);

CREATE TABLE IF NOT EXISTS ecu_protocol_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ecu_variant_id uuid NOT NULL REFERENCES ecu_variants(id) ON DELETE CASCADE,
  protocol text NOT NULL,
  transport text,
  diagnostic_stack text,
  requires_security_access boolean NOT NULL DEFAULT false,
  default_read_only boolean NOT NULL DEFAULT true,
  notes text,
  raw jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (ecu_variant_id, protocol, transport)
);

CREATE TABLE IF NOT EXISTS ecu_address_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ecu_variant_id uuid NOT NULL REFERENCES ecu_variants(id) ON DELETE CASCADE,
  request_address text,
  response_address text,
  functional_address text,
  bus text,
  raw jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (ecu_variant_id, request_address, response_address, bus)
);

CREATE TABLE IF NOT EXISTS ecu_variant_identifiers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ecu_variant_id uuid NOT NULL REFERENCES ecu_variants(id) ON DELETE CASCADE,
  identifier_type text NOT NULL,
  identifier_value text NOT NULL,
  confidence numeric NOT NULL DEFAULT 0.70,
  source_system text NOT NULL DEFAULT 'manual:ssot',
  raw jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (ecu_variant_id, identifier_type, identifier_value)
);

CREATE TABLE IF NOT EXISTS ecu_variant_fitments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ecu_variant_id uuid NOT NULL REFERENCES ecu_variants(id) ON DELETE CASCADE,
  make_key text NOT NULL,
  platform_code text,
  engine_code text,
  series_key text,
  body_type text,
  transmission_type text,
  fuel_type text,
  model_year_from integer,
  model_year_to integer,
  vehicle_domain text NOT NULL DEFAULT 'passenger_car',
  confidence numeric NOT NULL DEFAULT 0.60,
  source_system text NOT NULL DEFAULT 'manual:ssot',
  raw jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ecu_variants_ecu_code
  ON ecu_variants(ecu_code);

CREATE INDEX IF NOT EXISTS idx_ecu_variant_fitments_lookup
  ON ecu_variant_fitments(make_key, platform_code, engine_code, ecu_variant_id);

CREATE INDEX IF NOT EXISTS idx_ecu_variant_identifiers_lookup
  ON ecu_variant_identifiers(identifier_type, identifier_value);
