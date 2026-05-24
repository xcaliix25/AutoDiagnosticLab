CREATE TABLE IF NOT EXISTS runtime_measurement_evaluations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  measurement_key TEXT NOT NULL,
  status TEXT NOT NULL,
  severity_score NUMERIC NOT NULL,
  explanation TEXT NOT NULL,
  recommendation TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO runtime_measurement_evaluations (
  measurement_key,
  status,
  severity_score,
  explanation,
  recommendation,
  metadata
)
VALUES

(
  'battery_voltage',
  'warning_low_voltage',
  0.70,
  'Battery voltage is below optimal operating range.',
  'Check battery condition and alternator charging.',
  '{"threshold":"warning_min"}'::jsonb
),

(
  'coolant_temperature',
  'critical_overheat',
  0.95,
  'Coolant temperature exceeds safe operating range.',
  'Stop engine and inspect cooling system immediately.',
  '{"threshold":"critical_max"}'::jsonb
),

(
  'engine_rpm',
  'unstable_idle',
  0.60,
  'Engine idle RPM appears unstable.',
  'Inspect vacuum leaks, ignition and fuel delivery.',
  '{"pattern":"idle_instability"}'::jsonb
),

(
  'wheel_speed_fl',
  'wheel_speed_mismatch',
  0.75,
  'Front-left wheel speed differs from expected range.',
  'Inspect ABS sensor and wheel bearing.',
  '{"pattern":"abs_delta"}'::jsonb
),

(
  'fuel_level',
  'low_fuel',
  0.20,
  'Fuel level is low.',
  'Refuel vehicle soon.',
  '{"threshold":"safe_min"}'::jsonb
)

ON CONFLICT DO NOTHING;
