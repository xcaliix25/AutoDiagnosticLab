INSERT INTO canonical_vehicle_platforms (
  make_key,
  platform_code,
  series_key,
  display_name,
  vehicle_domain,
  source_system,
  raw
)
VALUES
(
  'MINI',
  'MINI_3_DOORS',
  'MINI_HATCH',
  'MINI 3-doors',
  'passenger_car',
  'BIMCOM:MeasValsStates_EN',
  '{"state_key":"mini3Doors"}'::jsonb
),
(
  'MINI',
  'MINI_5_DOORS',
  'MINI_HATCH',
  'MINI 5-doors',
  'passenger_car',
  'BIMCOM:MeasValsStates_EN',
  '{"state_key":"mini5Doors"}'::jsonb
),
(
  'MINI',
  'MINI_CABRIO',
  'MINI_CABRIO',
  'MINI Cabrio',
  'passenger_car',
  'BIMCOM:MeasValsStates_EN',
  '{"state_key":"miniCabrio"}'::jsonb
),
(
  'MINI',
  'MINI_CLUBMAN',
  'MINI_CLUBMAN',
  'MINI Clubman',
  'passenger_car',
  'BIMCOM:MeasValsStates_EN',
  '{"state_key":"miniClubman"}'::jsonb
),
(
  'MINI',
  'MINI_SAV',
  'MINI_SAV',
  'MINI SAV',
  'passenger_car',
  'BIMCOM:MeasValsStates_EN',
  '{"state_key":"miniSav"}'::jsonb
),

(
  'ROLLS_ROYCE',
  'RR_GHOST_WRAITH_DROPHEAD',
  'ROLLS_ROYCE_LUXURY',
  'Rolls-Royce Ghost/Wraith/Ghost Drophead Coupe',
  'passenger_car',
  'BIMCOM:MeasValsStates_EN',
  '{"state_key":"rollsRoyceGhostWraithGhostDropheadCoupe"}'::jsonb
),
(
  'ROLLS_ROYCE',
  'RR_PHANTOM_SERIES_II',
  'ROLLS_ROYCE_PHANTOM',
  'Rolls-Royce Phantom Sedan series II',
  'passenger_car',
  'BIMCOM:MeasValsStates_EN',
  '{"state_key":"rollsRoycePhantomSedanSeriesIi"}'::jsonb
)

ON CONFLICT (make_key, platform_code, vehicle_domain)
DO UPDATE SET
  series_key = EXCLUDED.series_key,
  display_name = EXCLUDED.display_name,
  source_system = EXCLUDED.source_system,
  raw = EXCLUDED.raw;
