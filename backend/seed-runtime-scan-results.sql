CREATE TABLE IF NOT EXISTS runtime_scan_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scan_session_id TEXT NOT NULL,
  vin TEXT,
  ecu_code TEXT NOT NULL,
  measurement_key TEXT NOT NULL,
  raw_value NUMERIC,
  evaluated_status TEXT,
  severity_score NUMERIC,
  health_score NUMERIC,
  recommendation TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO runtime_scan_results (
  scan_session_id,
  vin,
  ecu_code,
  measurement_key,
  raw_value,
  evaluated_status,
  severity_score,
  health_score,
  recommendation,
  metadata
)
VALUES

(
  'SCAN_DEMO_001',
  'WBADT43452G123456',
  'DME',
  'coolant_temperature',
  118,
  'critical_overheat',
  0.95,
  0.15,
  'Inspect cooling system immediately.',
  '{"source":"demo_runtime"}'::jsonb
),

(
  'SCAN_DEMO_001',
  'WBADT43452G123456',
  'DME',
  'battery_voltage',
  11.2,
  'warning_low_voltage',
  0.70,
  0.45,
  'Check battery and charging system.',
  '{"source":"demo_runtime"}'::jsonb
),

(
  'SCAN_DEMO_001',
  'WBADT43452G123456',
  'DSC',
  'wheel_speed_fl',
  0,
  'wheel_speed_mismatch',
  0.75,
  0.40,
  'Inspect front-left ABS sensor.',
  '{"source":"demo_runtime"}'::jsonb
)

ON CONFLICT DO NOTHING;
