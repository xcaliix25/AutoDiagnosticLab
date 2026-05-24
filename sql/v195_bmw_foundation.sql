INSERT INTO vehicle_brands(brand_key, display_name, country)
VALUES ('BMW','BMW','Germany')
ON CONFLICT(brand_key) DO NOTHING;

INSERT INTO vehicle_platforms(make, platform_code, series, label, raw)
VALUES (
  'BMW',
  'E9X',
  '3 Series',
  'BMW 3 Series E90/E91/E92/E93',
  '{"source":"BoosterDiagnostics","generation":"E90_E91_E92_E93"}'::jsonb
)
ON CONFLICT DO NOTHING;

WITH p AS (
  SELECT id FROM vehicle_platforms
  WHERE make='BMW' AND platform_code='E9X'
  LIMIT 1
)
INSERT INTO vehicle_generations(platform_id, generation_key, display_name, year_from, year_to)
SELECT p.id, 'E90_E91_E92_E93', 'BMW 3 Series E90/E91/E92/E93', 2005, 2013
FROM p
ON CONFLICT(platform_id, generation_key) DO NOTHING;

WITH g AS (
  SELECT vg.id
  FROM vehicle_generations vg
  JOIN vehicle_platforms vp ON vp.id = vg.platform_id
  WHERE vp.make='BMW' AND vp.platform_code='E9X'
  LIMIT 1
)
INSERT INTO vehicle_engines(
  generation_id, engine_code, display_name, fuel_type,
  displacement_cc, cylinders, turbo, horsepower
)
SELECT g.id, 'N54B30', 'BMW N54 3.0 Twin Turbo', 'PETROL', 2979, 6, true, 306
FROM g
ON CONFLICT(generation_id, engine_code) DO NOTHING;

WITH e AS (
  SELECT ve.id
  FROM vehicle_engines ve
  JOIN vehicle_generations vg ON vg.id = ve.generation_id
  JOIN vehicle_platforms vp ON vp.id = vg.platform_id
  WHERE vp.make='BMW'
    AND vp.platform_code='E9X'
    AND ve.engine_code='N54B30'
  LIMIT 1
)
INSERT INTO vehicle_ecu_topology(engine_id, ecu_key, ecu_role, diagnostic_protocol)
SELECT e.id, x.ecu_key, x.ecu_role, x.protocol
FROM e,
(
  VALUES
    ('DME','Engine control','CAN'),
    ('EGS','Transmission','CAN'),
    ('CAS','Immobilizer','KCAN'),
    ('ABS','Brake control','CAN'),
    ('FRM','Lighting/body','KCAN'),
    ('EKPS','Fuel pump','KCAN'),
    ('JBBF','Junction box','KCAN'),
    ('CID','Central display','MOST'),
    ('CCC','Infotainment','MOST')
) AS x(ecu_key, ecu_role, protocol)
WHERE NOT EXISTS (
  SELECT 1
  FROM vehicle_ecu_topology vet
  WHERE vet.engine_id = e.id
    AND vet.ecu_key = x.ecu_key
);

INSERT INTO vehicle_vin_patterns(brand_id, wmi, manufacturer, region)
SELECT id, 'WBA', 'BMW AG', 'Germany'
FROM vehicle_brands
WHERE brand_key='BMW'
ON CONFLICT(wmi) DO NOTHING;
