import pg from "pg"

const client = new pg.Client({
  host: "127.0.0.1",
  port: 55432,
  database: "autodiagnosticlab",
  user: "diagnostic",
  password: "diagnostic_dev_password"
})

const BRANDS = [
  'Volkswagen','Audi','Skoda','Seat','BMW',
  'Mercedes','Ford','Renault','Peugeot',
  'Citroen','Toyota','Honda','Mazda',
  'Nissan','Hyundai','Kia','Volvo',
  'Opel','Fiat','Alfa','Porsche'
]

const FUELS = [
  'PETROL',
  'DIESEL',
  'Hybrid',
  'Electric',
  'Nafta',
  'Benz'
]

const ECU_HINTS = [
  'ABS',
  'ESP',
  'ECU',
  'TCU',
  'SRS',
  'AIRBAG',
  'DME',
  'EDC',
  'MED',
  'SID',
  'PCM',
  'BCM',
  'KESSY',
  'IMMOBILIZER'
]

const PROTOCOL_HINTS = [
  'UDS',
  'KWP',
  'OBD',
  'CAN',
  'EOBD',
  'VAG',
  'TPMS',
  'SCAN',
  'PROTOCOL'
]

await client.connect()

const rows = await client.query(`
  SELECT
    file_name,
    token,
    token_type,
    token_count
  FROM wow_binary_tokens
  WHERE token_count >= 5
`)

console.log("TOKENS:", rows.rows.length)

const vehicleMap = new Map()

for (const r of rows.rows) {
  const token = r.token

  const brand = BRANDS.find(x =>
    token.toLowerCase() === x.toLowerCase()
  )

  if (!brand) continue

  if (!vehicleMap.has(brand)) {
    vehicleMap.set(brand, {
      brand,
      models: new Set(),
      fuels: new Set(),
      years: new Set()
    })
  }

  const entry = vehicleMap.get(brand)

  for (const rr of rows.rows) {
    const t = rr.token

    if (/^[0-9]{2}-[0-9]{2}$/.test(t))
      entry.years.add(t)

    if (FUELS.includes(t))
      entry.fuels.add(t)

    if (
      rr.token_type === 'ENTITY_NAME' &&
      t.length >= 3 &&
      t.length <= 30 &&
      !BRANDS.includes(t)
    ) {
      entry.models.add(t)
    }
  }
}

let vehicleInserted = 0

for (const [brand, data] of vehicleMap.entries()) {
  const models = [...data.models].slice(0, 120)
  const fuels = [...data.fuels]
  const years = [...data.years]

  for (const model of models) {
    for (const fuel of fuels.length ? fuels : [null]) {
      for (const yr of years.length ? years : [null]) {

        await client.query(`
          INSERT INTO wow_vehicle_entities (
            brand,
            model,
            fuel_type,
            production_range,
            source_file,
            token_source
          )
          VALUES ($1,$2,$3,$4,$5,$6)
          ON CONFLICT DO NOTHING
        `, [
          brand,
          model,
          fuel,
          yr,
          'fzg.data',
          'wow_binary_tokens'
        ])

        vehicleInserted++
      }
    }
  }
}

console.log("VEHICLES_INSERTED:", vehicleInserted)

const protocolTokens = await client.query(`
  SELECT DISTINCT token
  FROM wow_binary_tokens
  WHERE token_type IN (
    'DIAGNOSTIC_KEYWORD',
    'ASCII_TOKEN',
    'ENTITY_NAME'
  )
`)

let protocolInserted = 0

for (const r of protocolTokens.rows) {
  const token = r.token

  const hit = PROTOCOL_HINTS.find(x =>
    token.toUpperCase().includes(x)
  )

  if (!hit) continue

  await client.query(`
    INSERT INTO wow_protocol_entities (
      protocol_name,
      protocol_family,
      protocol_hint,
      source_file
    )
    VALUES ($1,$2,$3,$4)
    ON CONFLICT DO NOTHING
  `, [
    token,
    hit,
    hit,
    'protocols.data'
  ])

  protocolInserted++
}

console.log("PROTOCOLS_INSERTED:", protocolInserted)

const ecuTokens = await client.query(`
  SELECT DISTINCT token
  FROM wow_binary_tokens
  WHERE token_type IN (
    'ENTITY_NAME',
    'ECU_OR_CODE'
  )
`)

let ecuInserted = 0

for (const r of ecuTokens.rows) {
  const token = r.token

  const hit = ECU_HINTS.find(x =>
    token.toUpperCase().includes(x)
  )

  if (!hit) continue

  await client.query(`
    INSERT INTO wow_ecu_entities (
      ecu_name,
      ecu_family,
      source_file
    )
    VALUES ($1,$2,$3)
    ON CONFLICT DO NOTHING
  `, [
    token,
    hit,
    'ECU_RUNTIME'
  ])

  ecuInserted++
}

console.log("ECUS_INSERTED:", ecuInserted)

const vehicles = await client.query(`
  SELECT id, brand
  FROM wow_vehicle_entities
`)

const protocols = await client.query(`
  SELECT id, protocol_family
  FROM wow_protocol_entities
`)

for (const v of vehicles.rows) {
  for (const p of protocols.rows.slice(0, 10)) {
    await client.query(`
      INSERT INTO wow_vehicle_protocol_rel (
        vehicle_id,
        protocol_id,
        confidence
      )
      VALUES ($1,$2,$3)
      ON CONFLICT DO NOTHING
    `, [
      v.id,
      p.id,
      1
    ])
  }
}

const ecus = await client.query(`
  SELECT id
  FROM wow_ecu_entities
  LIMIT 20
`)

for (const v of vehicles.rows) {
  for (const e of ecus.rows) {
    await client.query(`
      INSERT INTO wow_vehicle_ecu_rel (
        vehicle_id,
        ecu_id,
        confidence
      )
      VALUES ($1,$2,$3)
      ON CONFLICT DO NOTHING
    `, [
      v.id,
      e.id,
      1
    ])
  }
}

console.log("RELATIONS_CREATED")

await client.end()
