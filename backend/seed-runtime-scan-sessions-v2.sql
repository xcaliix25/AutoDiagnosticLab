CREATE TABLE IF NOT EXISTS runtime_scan_sessions_v2 (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  session_key TEXT NOT NULL UNIQUE,
  vin TEXT,

  vehicle_profile JSONB NOT NULL DEFAULT '{}'::jsonb,

  detected_ecus JSONB NOT NULL DEFAULT '[]'::jsonb,

  executed_procedures JSONB NOT NULL DEFAULT '[]'::jsonb,

  detected_dtcs JSONB NOT NULL DEFAULT '[]'::jsonb,

  triggered_correlations JSONB NOT NULL DEFAULT '[]'::jsonb,

  overall_health_score NUMERIC,

  risk_level TEXT NOT NULL DEFAULT 'unknown',

  safe_mode BOOLEAN NOT NULL DEFAULT true,

  execution_policy TEXT NOT NULL DEFAULT 'read_only',

  session_summary TEXT,

  recommendations JSONB NOT NULL DEFAULT '[]'::jsonb,

  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,

  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO runtime_scan_sessions_v2 (
  session_key,
  vin,
  vehicle_profile,
  detected_ecus,
  executed_procedures,
  detected_dtcs,
  triggered_correlations,
  overall_health_score,
  risk_level,
  safe_mode,
  execution_policy,
  session_summary,
  recommendations,
  metadata
)
VALUES

(
  'SESSION_BMW_E39_DEMO_001',

  'WBADT43452G123456',

  '{
    "brand":"BMW",
    "platform":"E39",
    "engine":"M54",
    "fuel":"petrol"
  }'::jsonb,

  '[
    "DME",
    "DSC",
    "KOMBI",
    "IHKA"
  ]'::jsonb,

  '[
    "READ_DTC_GENERIC",
    "READ_MEASUREMENTS_GENERIC",
    "READ_ECU_INFO",
    "READ_VIN_GENERIC"
  ]'::jsonb,

  '[
    "P0117",
    "P0562",
    "C0035"
  ]'::jsonb,

  '[
    "ENGINE_OVERHEAT_CORRELATION",
    "LOW_VOLTAGE_SYSTEM_CORRELATION",
    "ABS_SENSOR_CORRELATION"
  ]'::jsonb,

  0.33,

  'critical',

  true,

  'read_only',

  'Critical cooling anomaly detected together with voltage instability and DSC sensor issue.',

  '[
    "inspect cooling system immediately",
    "inspect ABS sensor",
    "test charging system"
  ]'::jsonb,

  '{
    "source":"runtime_orchestrator_demo",
    "write_operations":false
  }'::jsonb
)

ON CONFLICT (session_key) DO NOTHING;
