CREATE TABLE IF NOT EXISTS runtime_vehicle_health_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scan_session_id TEXT NOT NULL UNIQUE,
  vin TEXT,
  overall_health_score NUMERIC NOT NULL,
  critical_systems JSONB NOT NULL DEFAULT '[]'::jsonb,
  warning_systems JSONB NOT NULL DEFAULT '[]'::jsonb,
  healthy_systems JSONB NOT NULL DEFAULT '[]'::jsonb,
  summary TEXT,
  recommendation TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO runtime_vehicle_health_reports (
  scan_session_id,
  vin,
  overall_health_score,
  critical_systems,
  warning_systems,
  healthy_systems,
  summary,
  recommendation,
  metadata
)
VALUES

(
  'SCAN_DEMO_001',
  'WBADT43452G123456',
  0.33,

  '[
    "DME cooling system",
    "DSC wheel speed monitoring"
  ]'::jsonb,

  '[
    "Battery charging system"
  ]'::jsonb,

  '[
    "KOMBI communication",
    "IHKA climate control"
  ]'::jsonb,

  'Vehicle contains critical engine cooling issue and DSC anomaly.',

  'Inspect cooling system immediately. Verify ABS sensor integrity and charging system health.',

  '{"source":"aggregated_runtime"}'::jsonb
)

ON CONFLICT (scan_session_id) DO NOTHING;
