import pg from "pg"

const client = new pg.Client({
  host: "127.0.0.1",
  port: 55432,
  database: "autodiagnosticlab",
  user: "diagnostic",
  password: "diagnostic_dev_password"
})

await client.connect()

console.log("== VEHICLES: REAL TOKENS ONLY ==")

const vehicles = await client.query(`
  INSERT INTO wow_vehicle_entities (
    brand,
    model,
    fuel_type,
    production_range,
    source_file,
    token_source
  )
  SELECT
    CASE
      WHEN token IN ('Volkswagen','Audi','Skoda','Seat','BMW','Mercedes','Ford','Renault','Peugeot','Citro','Citroen','Toyota','Honda','Mazda','Nissan','Hyundai','Kia','Volvo','Opel','Fiat','Porsche') THEN token
      ELSE NULL
    END AS brand,
    CASE
      WHEN token NOT IN ('Benz','Nafta','PETROL','DIESEL')
       AND token !~ '^[0-9]{2}-[0-9]{2}$'
       AND length(token) BETWEEN 3 AND 40
      THEN token ELSE NULL END AS model,
    CASE WHEN token IN ('Benz','Nafta','PETROL','DIESEL') THEN token ELSE NULL END AS fuel_type,
    CASE WHEN token ~ '^[0-9]{2}-[0-9]{2}$' THEN token ELSE NULL END AS production_range,
    file_name,
    'wow_binary_tokens:v127'
  FROM wow_binary_tokens
  WHERE file_name = 'fzg.data'
    AND token_count >= 100
    AND (
      token IN ('Volkswagen','Audi','Skoda','Seat','BMW','Mercedes','Ford','Renault','Peugeot','Citro','Citroen','Toyota','Honda','Mazda','Nissan','Hyundai','Kia','Volvo','Opel','Fiat','Porsche','Benz','Nafta','PETROL','DIESEL')
      OR token ~ '^[0-9]{2}-[0-9]{2}$'
      OR token_type IN ('ENTITY_NAME','ASCII_TOKEN')
    )
  ORDER BY token_count DESC
  LIMIT 2000
  ON CONFLICT DO NOTHING
  RETURNING id
`)

console.log("VEHICLE_TOKEN_ENTITIES:", vehicles.rowCount)

console.log("== PROTOCOLS ==")

const protocols = await client.query(`
  INSERT INTO wow_protocol_entities (protocol_name, protocol_family, protocol_hint, source_file)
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
    'wow_binary_tokens:v127',
    file_name
  FROM wow_binary_tokens
  WHERE token_count >= 1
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
  LIMIT 1000
  ON CONFLICT DO NOTHING
  RETURNING id
`)

console.log("PROTOCOL_ENTITIES:", protocols.rowCount)

console.log("== ECU ==")

const ecus = await client.query(`
  INSERT INTO wow_ecu_entities (ecu_name, ecu_family, source_file)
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
      ELSE 'ECU'
    END,
    file_name
  FROM wow_binary_tokens
  WHERE token_count >= 1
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
    )
  LIMIT 1000
  ON CONFLICT DO NOTHING
  RETURNING id
`)

console.log("ECU_ENTITIES:", ecus.rowCount)

console.log("DONE_V127_NO_CROSS_JOIN")
await client.end()
