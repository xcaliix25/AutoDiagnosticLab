CREATE TABLE IF NOT EXISTS runtime_correlation_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  correlation_key TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  severity_score NUMERIC NOT NULL,
  trigger_conditions JSONB NOT NULL DEFAULT '[]'::jsonb,
  probable_root_cause TEXT NOT NULL,
  recommendation TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO runtime_correlation_rules (
  correlation_key,
  title,
  severity_score,
  trigger_conditions,
  probable_root_cause,
  recommendation,
  metadata
)
VALUES

(
  'LOW_VOLTAGE_SYSTEM_CORRELATION',
  'Low Voltage Cross-System Correlation',
  0.82,
  '[
    "battery_voltage_low",
    "multiple_ecu_warnings",
    "communication_instability"
  ]'::jsonb,
  'Possible weak battery or charging system failure.',
  'Inspect battery condition, alternator output and vehicle grounds.',
  '{"category":"electrical"}'::jsonb
),

(
  'ENGINE_OVERHEAT_CORRELATION',
  'Engine Cooling System Correlation',
  0.96,
  '[
    "coolant_temperature_high",
    "fan_inactive",
    "cooling_dtc_present"
  ]'::jsonb,
  'Cooling system malfunction or coolant circulation issue.',
  'Inspect water pump, thermostat, radiator fan and coolant flow.',
  '{"category":"cooling"}'::jsonb
),

(
  'ABS_SENSOR_CORRELATION',
  'ABS Wheel Speed Correlation',
  0.76,
  '[
    "wheel_speed_mismatch",
    "abs_dtc_present",
    "dsc_warning"
  ]'::jsonb,
  'Likely ABS wheel speed sensor or wheel bearing issue.',
  'Inspect wheel speed sensor signal and wheel bearing condition.',
  '{"category":"stability"}'::jsonb
)

ON CONFLICT (correlation_key) DO NOTHING;
