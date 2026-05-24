CREATE TABLE IF NOT EXISTS runtime_execution_policies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  canonical_key TEXT NOT NULL UNIQUE,

  domain TEXT NOT NULL,

  risk_level TEXT NOT NULL,

  execution_mode TEXT NOT NULL,

  requires_vehicle_stopped BOOLEAN NOT NULL DEFAULT false,

  requires_engine_off BOOLEAN NOT NULL DEFAULT false,

  requires_external_power BOOLEAN NOT NULL DEFAULT false,

  requires_security_access BOOLEAN NOT NULL DEFAULT false,

  requires_user_confirmation BOOLEAN NOT NULL DEFAULT true,

  safe_in_live_session BOOLEAN NOT NULL DEFAULT false,

  allowed_in_safe_mode BOOLEAN NOT NULL DEFAULT false,

  blocked_reason TEXT,

  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,

  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO runtime_execution_policies (
  canonical_key,
  domain,
  risk_level,
  execution_mode,
  requires_vehicle_stopped,
  requires_engine_off,
  requires_external_power,
  requires_security_access,
  requires_user_confirmation,
  safe_in_live_session,
  allowed_in_safe_mode,
  blocked_reason,
  metadata
)
VALUES

(
  'read_dtc_generic',
  'diagnostic',
  'read_only',
  'allow',
  false,
  false,
  false,
  false,
  false,
  true,
  true,
  null,
  '{"category":"safe_read"}'::jsonb
),

(
  'read_measurements_generic',
  'measurement',
  'read_only',
  'allow',
  false,
  false,
  false,
  false,
  false,
  true,
  true,
  null,
  '{"category":"live_runtime"}'::jsonb
),

(
  'throttle_adaptation_reset',
  'adaptation',
  'critical_protected',
  'restricted',
  true,
  true,
  true,
  true,
  true,
  false,
  false,
  'Throttle adaptations may destabilize idle and engine behavior.',
  '{"category":"adaptation"}'::jsonb
),

(
  'injector_coding',
  'coding',
  'critical_protected',
  'blocked',
  true,
  true,
  true,
  true,
  true,
  false,
  false,
  'Injector coding can damage engine operation if invalid values are written.',
  '{"category":"coding"}'::jsonb
),

(
  'dpf_regeneration',
  'service',
  'dangerous_action',
  'restricted',
  true,
  false,
  false,
  true,
  true,
  false,
  false,
  'DPF regeneration requires thermal safety conditions.',
  '{"category":"service"}'::jsonb
),

(
  'battery_registration',
  'configuration',
  'dangerous_write',
  'restricted',
  true,
  true,
  false,
  true,
  true,
  false,
  false,
  'Battery registration modifies charging behavior.',
  '{"category":"electrical"}'::jsonb
)

ON CONFLICT (canonical_key) DO NOTHING;
