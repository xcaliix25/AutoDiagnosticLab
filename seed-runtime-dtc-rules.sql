CREATE TABLE IF NOT EXISTS runtime_dtc_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dtc_code TEXT NOT NULL UNIQUE,
  ecu_code TEXT NOT NULL,
  severity TEXT NOT NULL,
  severity_score NUMERIC NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  probable_causes JSONB NOT NULL DEFAULT '[]'::jsonb,
  recommended_actions JSONB NOT NULL DEFAULT '[]'::jsonb,
  safe_to_drive BOOLEAN NOT NULL DEFAULT true,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO runtime_dtc_rules (
  dtc_code,
  ecu_code,
  severity,
  severity_score,
  title,
  description,
  probable_causes,
  recommended_actions,
  safe_to_drive,
  metadata
)
VALUES

(
  'P0117',
  'DME',
  'critical',
  0.95,
  'Engine Coolant Temperature Sensor Low Input',
  'Coolant temperature signal is below expected range.',
  '[
    "faulty coolant sensor",
    "short to ground",
    "damaged wiring",
    "ECU sensor input issue"
  ]'::jsonb,
  '[
    "inspect coolant sensor",
    "verify wiring integrity",
    "check ECU connector",
    "verify coolant system operation"
  ]'::jsonb,
  false,
  '{"category":"cooling"}'::jsonb
),

(
  'C0035',
  'DSC',
  'warning',
  0.72,
  'Front Left Wheel Speed Sensor',
  'Wheel speed signal missing or implausible.',
  '[
    "ABS sensor failure",
    "damaged wheel bearing",
    "wiring issue",
    "corrosion"
  ]'::jsonb,
  '[
    "inspect ABS sensor",
    "inspect wheel bearing",
    "verify wheel speed signal",
    "inspect harness"
  ]'::jsonb,
  true,
  '{"category":"stability"}'::jsonb
),

(
  'P0562',
  'DME',
  'warning',
  0.68,
  'System Voltage Low',
  'Vehicle voltage below acceptable operating range.',
  '[
    "weak battery",
    "alternator issue",
    "bad ground",
    "charging failure"
  ]'::jsonb,
  '[
    "test battery",
    "measure alternator output",
    "inspect grounds",
    "inspect charging system"
  ]'::jsonb,
  true,
  '{"category":"electrical"}'::jsonb
)

ON CONFLICT (dtc_code) DO NOTHING;
