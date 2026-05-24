CREATE TABLE IF NOT EXISTS runtime_measurement_catalog (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  measurement_key TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  unit TEXT,
  data_type TEXT NOT NULL DEFAULT 'number',
  category TEXT NOT NULL,
  safe_min NUMERIC,
  safe_max NUMERIC,
  warning_min NUMERIC,
  warning_max NUMERIC,
  critical_min NUMERIC,
  critical_max NUMERIC,
  read_only BOOLEAN NOT NULL DEFAULT true,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO runtime_measurement_catalog (
  measurement_key,
  title,
  unit,
  data_type,
  category,
  safe_min,
  safe_max,
  warning_min,
  warning_max,
  critical_min,
  critical_max,
  metadata
)
VALUES

(
  'engine_rpm',
  'Engine RPM',
  'rpm',
  'number',
  'engine',
  650,
  4500,
  500,
  5500,
  300,
  7000,
  '{"sensor":"virtual_generic"}'::jsonb
),

(
  'coolant_temperature',
  'Coolant Temperature',
  '°C',
  'number',
  'engine',
  75,
  105,
  60,
  115,
  40,
  125,
  '{"sensor":"coolant"}'::jsonb
),

(
  'battery_voltage',
  'Battery Voltage',
  'V',
  'number',
  'electrical',
  12.0,
  14.8,
  11.5,
  15.2,
  10.5,
  16.0,
  '{"sensor":"battery"}'::jsonb
),

(
  'wheel_speed_fl',
  'Wheel Speed Front Left',
  'kmh',
  'number',
  'stability',
  0,
  250,
  0,
  280,
  0,
  350,
  '{"sensor":"abs_fl"}'::jsonb
),

(
  'fuel_level',
  'Fuel Level',
  '%',
  'number',
  'fuel',
  5,
  100,
  2,
  100,
  0,
  100,
  '{"sensor":"fuel_tank"}'::jsonb
)

ON CONFLICT (measurement_key) DO NOTHING;
