-- UDS SERVICE PROFILE SYSTEM V1

CREATE TABLE IF NOT EXISTS ecu_service_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  ecu_variant_id uuid NOT NULL
    REFERENCES ecu_variants(id)
    ON DELETE CASCADE,

  service_code text NOT NULL,
  service_name text NOT NULL,

  protocol text,
  session_type text,

  requires_security_access boolean NOT NULL DEFAULT false,
  readonly_safe boolean NOT NULL DEFAULT true,

  risk_level text NOT NULL DEFAULT 'low',

  source_system text NOT NULL DEFAULT 'generated',

  raw jsonb NOT NULL DEFAULT '{}'::jsonb,

  created_at timestamptz NOT NULL DEFAULT now(),

  UNIQUE (
    ecu_variant_id,
    service_code,
    session_type
  )
);

CREATE INDEX IF NOT EXISTS idx_ecu_service_profiles_variant
  ON ecu_service_profiles(ecu_variant_id);

CREATE INDEX IF NOT EXISTS idx_ecu_service_profiles_service
  ON ecu_service_profiles(service_code);

CREATE INDEX IF NOT EXISTS idx_ecu_service_profiles_protocol
  ON ecu_service_profiles(protocol);
