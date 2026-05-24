import pg from "pg"

const client = new pg.Client({
  host: "127.0.0.1",
  port: 55432,
  database: "autodiagnosticlab",
  user: "diagnostic",
  password: "diagnostic_dev_password"
})

const BRANDS = [
  'Volkswagen','VW','Audi','Skoda','Seat',
  'BMW','Mercedes','Ford','Renault',
  'Peugeot','Citroen','Citro','Toyota',
  'Honda','Mazda','Nissan','Hyundai',
  'Kia','Volvo','Opel','Fiat','Alfa',
  'Porsche','Jeep','Dacia','Mini',
  'Suzuki','Subaru','Lancia',
  'Chevrolet','Chrysler','Dodge',
  'Saab','Smart','Jaguar',
  'LandRover','Land Rover',
  'Mitsubishi','Lexus','Infiniti',
  'Daihatsu','SsangYong',
  'Isuzu','Cadillac','Daewoo',
  'Rover','Lada','Iveco'
]

function normalize(v) {
  return (v || '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
}

function classify(token) {

  if (BRANDS.includes(token))
    return 'BRAND'

  if (/^[PBCU][0-9A-F]{4}$/i.test(token))
    return 'DTC'

  if (/^[0-9]{2}-[0-9]{2}$/.test(token))
    return 'PRODUCTION_RANGE'

  if (/^[0-9]{3,4}ccm$/i.test(token))
    return 'ENGINE_DISPLACEMENT'

  if (/^[0-9]{2,4}kW$/i.test(token))
    return 'ENGINE_POWER'

  if (
    token === 'PETROL' ||
    token === 'DIESEL' ||
    token === 'Hybrid' ||
    token === 'Electric' ||
    token === 'LPG' ||
    token === 'CNG'
  )
    return 'FUEL'

  if (
    /^[A-Z0-9]{1,5}\/[A-Z0-9]{1,5}/.test(token) ||
    /^[A-Z][0-9]{2}/.test(token)
  )
    return 'PLATFORM'

  if (
    token.includes('UDS') ||
    token.includes('KWP') ||
    token.includes('OBD') ||
    token.includes('CAN') ||
    token.includes('TPMS') ||
    token.includes('VAG')
  )
    return 'PROTOCOL'

  if (
    token.includes('ABS') ||
    token.includes('ESP') ||
    token.includes('AIRBAG') ||
    token.includes('ECU') ||
    token.includes('DME') ||
    token.includes('EDC') ||
    token.includes('MED')
  )
    return 'ECU'

  if (
    token.length >= 3 &&
    token.length <= 60 &&
    !/^[0-9_]+t$/i.test(token) &&
    !/^[0-9]+$/.test(token)
  )
    return 'MODEL'

  return null
}

await client.connect()

console.log("== CLEAR UNIFIED EXPORT ==")

await client.query(`
  TRUNCATE unified_diagnostic_entities RESTART IDENTITY
`)

console.log("== LOAD WOW TOKENS ==")

const wow = await client.query(`
  SELECT
    token,
    token_count,
    file_name
  FROM wow_binary_tokens
  WHERE token_count >= 1
`)

console.log("WOW TOKENS:", wow.rows.length)

let inserted = 0

for (const r of wow.rows) {

  const token = (r.token || '').trim()

  if (!token)
    continue

  const type = classify(token)

  if (!type)
    continue

  const norm = normalize(token)

  if (!norm)
    continue

  await client.query(`
    INSERT INTO unified_diagnostic_entities (
      source_system,
      entity_type,
      raw_value,
      normalized_value,
      token_count,
      source_file,
      metadata
    )
    VALUES (
      $1,$2,$3,$4,$5,$6,$7
    )
    ON CONFLICT DO NOTHING
  `, [
    'WOW',
    type,
    token,
    norm,
    r.token_count,
    r.file_name,
    JSON.stringify({
      token_count: r.token_count
    })
  ])

  inserted++

  if (inserted % 10000 === 0) {
    console.log("WOW INSERTED:", inserted)
  }
}

console.log("== LOAD DTC RELATIONS ==")

const dtcs = await client.query(`
  SELECT
    dtc_code,
    protocol_family,
    ecu_family,
    vehicle_brand,
    dtc_source_file
  FROM wow_dtc_relations
`)

for (const r of dtcs.rows) {

  if (!r.dtc_code)
    continue

  await client.query(`
    INSERT INTO unified_diagnostic_entities (
      source_system,
      entity_type,
      raw_value,
      normalized_value,
      token_count,
      source_file,
      metadata
    )
    VALUES (
      $1,$2,$3,$4,$5,$6,$7
    )
    ON CONFLICT DO NOTHING
  `, [
    'WOW',
    'DTC_RELATION',
    r.dtc_code,
    normalize(r.dtc_code),
    1,
    r.dtc_source_file,
    JSON.stringify({
      protocol_family: r.protocol_family,
      ecu_family: r.ecu_family,
      vehicle_brand: r.vehicle_brand
    })
  ])

  inserted++
}

console.log("== LOAD VEHICLE EXPORTS ==")

const vehicles = await client.query(`
  SELECT
    entity_type,
    raw_value,
    token_count,
    source_file
  FROM wow_vehicle_value_exports
`)

for (const r of vehicles.rows) {

  await client.query(`
    INSERT INTO unified_diagnostic_entities (
      source_system,
      entity_type,
      raw_value,
      normalized_value,
      token_count,
      source_file,
      metadata
    )
    VALUES (
      $1,$2,$3,$4,$5,$6,$7
    )
    ON CONFLICT DO NOTHING
  `, [
    'WOW',
    r.entity_type,
    r.raw_value,
    normalize(r.raw_value),
    r.token_count,
    r.source_file,
    JSON.stringify({})
  ])

  inserted++
}

console.log("TOTAL INSERTED:", inserted)

const stats = await client.query(`
  SELECT
    entity_type,
    COUNT(*) AS rows
  FROM unified_diagnostic_entities
  GROUP BY entity_type
  ORDER BY rows DESC
`)

console.table(stats.rows)

await client.end()
