CREATE TABLE IF NOT EXISTS runtime_measurement_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ecu_code TEXT NOT NULL,
  profile_key TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  measurements JSONB NOT NULL DEFAULT '[]'::jsonb,
  enabled BOOLEAN NOT NULL DEFAULT true,
  read_only BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO runtime_measurement_profiles (
  ecu_code,
  profile_key,
  title,
  measurements
)
VALUES

(
  'DME',
  'DME_BASIC_ENGINE',
  'Basic Engine Measurements',
  '[
    "engine_rpm",
    "coolant_temperature",
    "battery_voltage",
    "air_mass",
    "throttle_position",
    "lambda_status"
  ]'::jsonb
),

(
  'DSC',
  'DSC_BASIC_STABILITY',
  'Basic Stability Measurements',
  '[
    "wheel_speed_fl",
    "wheel_speed_fr",
    "wheel_speed_rl",
    "wheel_speed_rr",
    "brake_pressure",
    "yaw_rate"
  ]'::jsonb
),

(
  'IHKA',
  'IHKA_BASIC_CLIMATE',
  'Basic Climate Measurements',
  '[
    "interior_temperature",
    "evaporator_temperature",
    "blower_speed",
    "ac_request",
    "sun_sensor"
  ]'::jsonb
),

(
  'KOMBI',
  'KOMBI_BASIC_CLUSTER',
  'Basic Instrument Cluster Measurements',
  '[
    "vehicle_speed",
    "fuel_level",
    "odometer",
    "outside_temperature"
  ]'::jsonb
)

ON CONFLICT (profile_key) DO NOTHING;
