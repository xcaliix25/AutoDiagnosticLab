CREATE TABLE IF NOT EXISTS runtime_live_telemetry (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  session_key TEXT NOT NULL,

  vin TEXT,

  ecu_code TEXT NOT NULL,

  measurement_key TEXT NOT NULL,

  measurement_value NUMERIC,

  measurement_unit TEXT,

  normalized_health_score NUMERIC,

  anomaly_detected BOOLEAN NOT NULL DEFAULT false,

  anomaly_reason TEXT,

  telemetry_timestamp TIMESTAMPTZ NOT NULL DEFAULT now(),

  metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);

INSERT INTO runtime_live_telemetry (
  session_key,
  vin,
  ecu_code,
  measurement_key,
  measurement_value,
  measurement_unit,
  normalized_health_score,
  anomaly_detected,
  anomaly_reason,
  metadata
)
VALUES

(
  'SESSION_BMW_E39_DEMO_001',
  'WBADT43452G123456',
  'DME',
  'coolant_temperature',
  118,
  '°C',
  0.12,
  true,
  'Temperature exceeds safe operating range.',
  '{"source":"live_demo"}'::jsonb
),

(
  'SESSION_BMW_E39_DEMO_001',
  'WBADT43452G123456',
  'DME',
  'battery_voltage',
  11.1,
  'V',
  0.42,
  true,
  'Voltage below expected charging range.',
  '{"source":"live_demo"}'::jsonb
),

(
  'SESSION_BMW_E39_DEMO_001',
  'WBADT43452G123456',
  'DSC',
  'wheel_speed_fl',
  0,
  'kmh',
  0.38,
  true,
  'Front-left wheel speed signal mismatch.',
  '{"source":"live_demo"}'::jsonb
),

(
  'SESSION_BMW_E39_DEMO_001',
  'WBADT43452G123456',
  'IHKA',
  'interior_temperature',
  22,
  '°C',
  0.95,
  false,
  null,
  '{"source":"live_demo"}'::jsonb
)

ON CONFLICT DO NOTHING;
