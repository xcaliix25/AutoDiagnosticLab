import pg from "pg"

const client = new pg.Client({
  host: "127.0.0.1",
  port: 55432,
  database: "autodiagnosticlab",
  user: "diagnostic",
  password: "diagnostic_dev_password"
})

const BRANDS = [
  "Volkswagen","Audi","Skoda","Seat","BMW","Mercedes","Ford","Renault",
  "Peugeot","Citroen","Toyota","Honda","Mazda","Nissan","Hyundai","Kia",
  "Volvo","Opel","Fiat","Alfa","Porsche"
]

const FUELS = ["PETROL","DIESEL","Hybrid","Electric","Nafta","Benz"]

const ECU_HINTS = ["ABS","ESP","ECU","TCU","SRS","AIRBAG","DME","EDC","MED","SID","PCM","BCM","KESSY","IMMOBILIZER"]
const PROTOCOL_HINTS = ["UDS","KWP","OBD","CAN","EOBD","VAG","TPMS","SCAN","PROTOCOL"]

await client.connect()

console.log("== CLEAR GENERATED V125/V126 RELATION DATA ==")

await client.query("TRUNCATE wow_vehicle_protocol_rel, wow_vehicle_ecu_rel, wow_vehicle_entities, wow_protocol_entities, wow_ecu_entities RESTART IDENTITY")

console.log("== INSERT VEHICLE ENTITIES FAST ==")

const vehicleInsert = await client.query(`
  WITH brand_tokens AS (
    SELECT DISTINCT token AS brand
    FROM wow_binary_tokens
    WHERE file_name = 'fzg.data'
      AND token = ANY($1::text[])
  ),
  model_tokens AS (
    SELECT DISTINCT token AS model
    FROM wow_binary_tokens
    WHERE file_name = 'fzg.data'
      AND token_type IN ('ENTITY_NAME','ASCII_TOKEN')
      AND token_count >= 100
      AND length(token) BETWEEN 3 AND 40
      AND token <> ALL($1::text[])
      AND token !~ '^[0-9]+$'
    ORDER BY token
    LIMIT 500
  ),
  fuel_tokens AS (
    SELECT DISTINCT token AS fuel_type
    FROM wow_binary_tokens
    WHERE file_name = 'fzg.data'
      AND token = ANY($2::text[])
  ),
  year_tokens AS (
    SELECT DISTINCT token AS production_range
    FROM wow_binary_tokens
    WHERE file_name = 'fzg.data'
      AND token ~ '^[0-9]{2}-[0-9]{2}$'
    ORDER BY token
    LIMIT 80
  )
  INSERT INTO wow_vehicle_entities (
    brand,
    model,
    fuel_type,
    production_range,
    source_file,
    token_source
  )
  SELECT
    b.brand,
    m.model,
    f.fuel_type,
    y.production_range,
    'fzg.data',
    'wow_binary_tokens:v126'
  FROM brand_tokens b
  CROSS JOIN model_tokens m
  LEFT JOIN fuel_tokens f ON true
  LEFT JOIN year_tokens y ON true
  ON CONFLICT DO NOTHING
  RETURNING id
`, [BRANDS, FUELS])

console.log("VEHICLES_INSERTED:", vehicleInsert.rowCount)

console.log("== INSERT PROTOCOL ENTITIES FAST ==")

const protocolInsert = await client.query(`
  INSERT INTO wow_protocol_entities (
    protocol_name,
    protocol_family,
    protocol_hint,
    source_file
  )
  SELECT DISTINCT
    token,
    CASE
      WHEN upper(token) LIKE '%UDS%' THEN 'UDS'
      WHEN upper(token) LIKE '%KWP%' THEN 'KWP'
      WHEN upper(token) LIKE '%EOBD%' THEN 'EOBD'
      WHEN upper(token) LIKE '%OBD%' THEN 'OBD'
      WHEN upper(token) LIKE '%VAG%' THEN 'VAG'
      WHEN upper(token) LIKE '%TPMS%' THEN 'TPMS'
      WHEN upper(token) LIKE '%CAN%' THEN 'CAN'
      WHEN upper(token) LIKE '%SCAN%' THEN 'SCAN'
      ELSE 'PROTOCOL'
    END,
    'wow_binary_tokens:v126',
    file_name
  FROM wow_binary_tokens
  WHERE token_type IN ('DIAGNOSTIC_KEYWORD','ASCII_TOKEN','ENTITY_NAME')
    AND (
      upper(token) LIKE '%UDS%'
      OR upper(token) LIKE '%KWP%'
      OR upper(token) LIKE '%OBD%'
      OR upper(token) LIKE '%EOBD%'
      OR upper(token) LIKE '%VAG%'
      OR upper(token) LIKE '%TPMS%'
      OR upper(token) LIKE '%CAN%'
      OR upper(token) LIKE '%SCAN%'
      OR upper(token) LIKE '%PROTOCOL%'
    )
  ON CONFLICT DO NOTHING
  RETURNING id
`)

console.log("PROTOCOLS_INSERTED:", protocolInsert.rowCount)

console.log("== INSERT ECU ENTITIES FAST ==")

const ecuInsert = await client.query(`
  INSERT INTO wow_ecu_entities (
    ecu_name,
    ecu_family,
    source_file
  )
  SELECT DISTINCT
    token,
    CASE
      WHEN upper(token) LIKE '%AIRBAG%' THEN 'AIRBAG'
      WHEN upper(token) LIKE '%ABS%' THEN 'ABS'
      WHEN upper(token) LIKE '%ESP%' THEN 'ESP'
      WHEN upper(token) LIKE '%SRS%' THEN 'SRS'
      WHEN upper(token) LIKE '%DME%' THEN 'DME'
      WHEN upper(token) LIKE '%EDC%' THEN 'EDC'
      WHEN upper(token) LIKE '%MED%' THEN 'MED'
      WHEN upper(token) LIKE '%TCU%' THEN 'TCU'
      WHEN upper(token) LIKE '%PCM%' THEN 'PCM'
      WHEN upper(token) LIKE '%BCM%' THEN 'BCM'
      WHEN upper(token) LIKE '%KESSY%' THEN 'KESSY'
      WHEN upper(token) LIKE '%IMMOBILIZER%' THEN 'IMMOBILIZER'
      ELSE 'ECU'
    END,
    file_name
  FROM wow_binary_tokens
  WHERE token_type IN ('ENTITY_NAME','ECU_OR_CODE','DIAGNOSTIC_KEYWORD')
    AND (
      upper(token) LIKE '%ECU%'
      OR upper(token) LIKE '%ABS%'
      OR upper(token) LIKE '%ESP%'
      OR upper(token) LIKE '%SRS%'
      OR upper(token) LIKE '%AIRBAG%'
      OR upper(token) LIKE '%DME%'
      OR upper(token) LIKE '%EDC%'
      OR upper(token) LIKE '%MED%'
      OR upper(token) LIKE '%TCU%'
      OR upper(token) LIKE '%PCM%'
      OR upper(token) LIKE '%BCM%'
      OR upper(token) LIKE '%KESSY%'
      OR upper(token) LIKE '%IMMOBILIZER%'
    )
  ON CONFLICT DO NOTHING
  RETURNING id
`)

console.log("ECUS_INSERTED:", ecuInsert.rowCount)

console.log("== CREATE LIMITED RELATIONS FAST ==")

const rel1 = await client.query(`
  INSERT INTO wow_vehicle_protocol_rel (vehicle_id, protocol_id, confidence)
  SELECT v.id, p.id, 1
  FROM (
    SELECT id FROM wow_vehicle_entities ORDER BY brand, model LIMIT 5000
  ) v
  CROSS JOIN (
    SELECT id FROM wow_protocol_entities ORDER BY protocol_family, protocol_name LIMIT 20
  ) p
  ON CONFLICT DO NOTHING
  RETURNING id
`)

console.log("VEHICLE_PROTOCOL_REL_INSERTED:", rel1.rowCount)

const rel2 = await client.query(`
  INSERT INTO wow_vehicle_ecu_rel (vehicle_id, ecu_id, confidence)
  SELECT v.id, e.id, 1
  FROM (
    SELECT id FROM wow_vehicle_entities ORDER BY brand, model LIMIT 5000
  ) v
  CROSS JOIN (
    SELECT id FROM wow_ecu_entities ORDER BY ecu_family, ecu_name LIMIT 20
  ) e
  ON CONFLICT DO NOTHING
  RETURNING id
`)

console.log("VEHICLE_ECU_REL_INSERTED:", rel2.rowCount)

console.log("DONE_V126_FAST_SAFE")

await client.end()
