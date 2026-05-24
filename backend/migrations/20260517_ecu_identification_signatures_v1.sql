-- ECU IDENTIFICATION SIGNATURE SYSTEM V1

CREATE TABLE IF NOT EXISTS ecu_identification_signatures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  ecu_variant_id uuid NOT NULL
    REFERENCES ecu_variants(id)
    ON DELETE CASCADE,

  signature_key text NOT NULL,

  vendor text,
  hardware_number text,
  software_number text,
  part_number text,

  protocol text,
  transport text,

  request_id text,
  response_id text,
  functional_id text,

  kwp_header text,
  uds_session text,

  security_profile text,

  confidence numeric NOT NULL DEFAULT 0.70,

  source_system text NOT NULL DEFAULT 'ssot',

  raw jsonb NOT NULL DEFAULT '{}'::jsonb,

  created_at timestamptz NOT NULL DEFAULT now(),

  UNIQUE(signature_key)
);

CREATE INDEX IF NOT EXISTS idx_ecu_identification_variant
  ON ecu_identification_signatures(ecu_variant_id);

CREATE INDEX IF NOT EXISTS idx_ecu_identification_hw
  ON ecu_identification_signatures(hardware_number);

CREATE INDEX IF NOT EXISTS idx_ecu_identification_sw
  ON ecu_identification_signatures(software_number);

CREATE INDEX IF NOT EXISTS idx_ecu_identification_part
  ON ecu_identification_signatures(part_number);

CREATE INDEX IF NOT EXISTS idx_ecu_identification_protocol
  ON ecu_identification_signatures(protocol);

CREATE INDEX IF NOT EXISTS idx_ecu_identification_request
  ON ecu_identification_signatures(request_id);
