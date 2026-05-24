CREATE TABLE IF NOT EXISTS runtime_predictive_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  session_key TEXT NOT NULL,

  vin TEXT,

  ecu_code TEXT NOT NULL,

  prediction_key TEXT NOT NULL,

  severity_score NUMERIC NOT NULL,

  predicted_issue TEXT NOT NULL,

  confidence_score NUMERIC NOT NULL,

  estimated_time_to_failure TEXT,

  recommendation TEXT,

  telemetry_patterns JSONB NOT NULL DEFAULT '[]'::jsonb,

  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,

  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO runtime_predictive_alerts (
  session_key,
  vin,
  ecu_code,
  prediction_key,
  severity_score,
  predicted_issue,
  confidence_score,
  estimated_time_to_failure,
  recommendation,
  telemetry_patterns,
  metadata
)
VALUES

(
  'SESSION_BMW_E39_DEMO_001',

  'WBADT43452G123456',

  'DME',

  'COOLING_SYSTEM_DEGRADATION',

  0.94,

  'Possible cooling system failure progression detected.',

  0.91,

  'Short-term risk',

  'Inspect thermostat, water pump and radiator fan immediately.',

  '[
    "coolant_temperature_rising",
    "cooling_efficiency_drop",
    "fan_response_inconsistent"
  ]'::jsonb,

  '{"category":"cooling"}'::jsonb
),

(
  'SESSION_BMW_E39_DEMO_001',

  'WBADT43452G123456',

  'DME',

  'BATTERY_CHARGING_DEGRADATION',

  0.73,

  'Charging system efficiency degradation detected.',

  0.79,

  'Medium-term risk',

  'Inspect alternator output and battery internal resistance.',

  '[
    "voltage_drop_pattern",
    "unstable_charging_curve"
  ]'::jsonb,

  '{"category":"electrical"}'::jsonb
),

(
  'SESSION_BMW_E39_DEMO_001',

  'WBADT43452G123456',

  'DSC',

  'ABS_SENSOR_SIGNAL_DEGRADATION',

  0.77,

  'Wheel speed signal instability detected.',

  0.82,

  'Medium-term risk',

  'Inspect ABS sensor contamination and wheel bearing play.',

  '[
    "intermittent_signal_loss",
    "wheel_speed_delta"
  ]'::jsonb,

  '{"category":"stability"}'::jsonb
)

ON CONFLICT DO NOTHING;
