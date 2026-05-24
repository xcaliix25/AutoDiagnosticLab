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
  'Daihatsu','SsangYong'
]

const FUELS = [
  'PETROL',
  'DIESEL',
  'Benz',
  'Nafta',
  'Electric',
  'Hybrid',
  'LPG',
  'CNG'
]

function classify(token) {

  if (BRANDS.includes(token))
    return 'BRAND'

  if (/^[0-9]{2}-[0-9]{2}$/.test(token))
    return 'PRODUCTION_RANGE'

  if (/^[0-9]{3,4}ccm$/i.test(token))
    return 'ENGINE_DISPLACEMENT'

  if (/^[0-9]{2,4}kW$/i.test(token))
    return 'ENGINE_POWER'

  if (FUELS.includes(token))
    return 'FUEL'

  if (
    /^[A-Z0-9]{1,4}\/[A-Z0-9]{1,4}/.test(token) ||
    /^[A-Z][0-9]{2}/.test(token)
  )
    return 'PLATFORM_CODE'

  if (
    token.length >= 3 &&
    token.length <= 40 &&
    !/^[0-9_]+t$/i.test(token) &&
    !/^[0-9]+$/.test(token)
  )
    return 'MODEL'

  return null
}

await client.connect()

console.log("== CLEAR OLD V134 EXPORT ==")

await client.query(`
  TRUNCATE wow_vehicle_value_exports RESTART IDENTITY
`)

console.log("== LOAD VEHICLE TOKENS ==")

const rows = await client.query(`
  SELECT
    file_name,
    token,
    token_count,
    token_type
  FROM wow_binary_tokens
  WHERE
    file_name IN (
      'fzg.data',
      'supported_models.data',
      'MODEL_CODES.data',
      'ENGINES_MODEL.data',
      'MODEL_CODES_MAPPER.data'
    )
    AND token_count >= 1
  ORDER BY token_count DESC
`)

console.log("TOKENS:", rows.rows.length)

let inserted = 0

for (const r of rows.rows) {

  const token = (r.token || '').trim()

  if (!token)
    continue

  const type = classify(token)

  if (!type)
    continue

  let brand = null
  let model = null
  let engine = null
  let fuel = null
  let year = null

  if (type === 'BRAND')
    brand = token

  if (
    type === 'MODEL' ||
    type === 'PLATFORM_CODE'
  )
    model = token

  if (
    type === 'ENGINE_DISPLACEMENT' ||
    type === 'ENGINE_POWER'
  )
    engine = token

  if (type === 'FUEL')
    fuel = token

  if (type === 'PRODUCTION_RANGE')
    year = token

  await client.query(`
    INSERT INTO wow_vehicle_value_exports (
      source_file,
      entity_type,
      brand,
      model,
      engine,
      fuel_type,
      production_year,
      raw_value,
      token_count
    )
    VALUES (
      $1,$2,$3,$4,$5,$6,$7,$8,$9
    )
    ON CONFLICT DO NOTHING
  `, [
    r.file_name,
    type,
    brand,
    model,
    engine,
    fuel,
    year,
    token,
    r.token_count
  ])

  inserted++

  if (inserted % 5000 === 0) {
    console.log("INSERTED:", inserted)
  }
}

console.log("TOTAL_INSERTED:", inserted)

const stats = await client.query(`
  SELECT
    entity_type,
    COUNT(*) AS rows
  FROM wow_vehicle_value_exports
  GROUP BY entity_type
  ORDER BY rows DESC
`)

console.table(stats.rows)

await client.end()
