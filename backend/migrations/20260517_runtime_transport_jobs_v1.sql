-- RUNTIME JOB QUEUE V1

CREATE TABLE IF NOT EXISTS runtime_transport_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  job_type text NOT NULL DEFAULT 'uds_can_isotp',
  status text NOT NULL DEFAULT 'created',

  ecu_code text,
  canonical_key text,
  service_code text,
  did text,

  dry_run boolean NOT NULL DEFAULT true,

  request_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  runtime_request jsonb NOT NULL DEFAULT '{}'::jsonb,
  safety_result jsonb NOT NULL DEFAULT '{}'::jsonb,

  tx_frame jsonb NOT NULL DEFAULT '{}'::jsonb,
  expected_rx jsonb NOT NULL DEFAULT '{}'::jsonb,
  response_payload jsonb NOT NULL DEFAULT '{}'::jsonb,

  blocked_reason text,

  created_at timestamptz NOT NULL DEFAULT now(),
  executed_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_runtime_transport_jobs_status
  ON runtime_transport_jobs(status);

CREATE INDEX IF NOT EXISTS idx_runtime_transport_jobs_ecu
  ON runtime_transport_jobs(ecu_code);

CREATE INDEX IF NOT EXISTS idx_runtime_transport_jobs_created
  ON runtime_transport_jobs(created_at DESC);
