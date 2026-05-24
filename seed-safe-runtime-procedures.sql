INSERT INTO runtime_procedures (
  procedure_key,
  title,
  description,
  procedure_type,
  protocol,
  execution_mode,
  safety_level,
  requires_security_access,
  requires_oem_validation,
  enabled,
  read_only,
  metadata
)
VALUES

(
  'READ_DTC_GENERIC',
  'Read Diagnostic Trouble Codes',
  'Safe generic DTC read procedure placeholder.',
  'read_dtc',
  'unknown',
  'read_only',
  'safe_read_only',
  false,
  true,
  true,
  true,
  '{"scope":"generic","write":false}'::jsonb
),

(
  'READ_ECU_INFO',
  'Read ECU Identification',
  'Safe ECU information read placeholder.',
  'read_measurement',
  'unknown',
  'read_only',
  'safe_read_only',
  false,
  true,
  true,
  true,
  '{"scope":"ecu_identity","write":false}'::jsonb
),

(
  'READ_MEASUREMENTS_GENERIC',
  'Read Live Measurements',
  'Safe live measurement read placeholder.',
  'read_measurement',
  'unknown',
  'read_only',
  'safe_read_only',
  false,
  true,
  true,
  true,
  '{"scope":"measurements","write":false}'::jsonb
),

(
  'READ_VIN_GENERIC',
  'Read VIN',
  'Safe VIN read placeholder.',
  'read_measurement',
  'unknown',
  'read_only',
  'safe_read_only',
  false,
  true,
  true,
  true,
  '{"scope":"vin","write":false}'::jsonb
)

ON CONFLICT (procedure_key) DO NOTHING;

INSERT INTO ecu_runtime_bindings (
  ecu_code,
  runtime_procedure_id,
  relation_type,
  confidence,
  enabled
)
SELECT
  ecu.code,
  rp.id,
  'safe_generic_binding',
  0.90,
  true
FROM runtime_procedures rp
CROSS JOIN ecu_modules ecu
WHERE
  rp.procedure_key IN (
    'READ_DTC_GENERIC',
    'READ_ECU_INFO',
    'READ_MEASUREMENTS_GENERIC',
    'READ_VIN_GENERIC'
  )
  AND ecu.code IN (
    'DME',
    'DDE',
    'DSC',
    'CAS',
    'EWS',
    'IHKA',
    'KOMBI',
    'FRM',
    'ABS'
  )
ON CONFLICT DO NOTHING;
