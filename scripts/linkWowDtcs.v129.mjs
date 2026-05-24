import pg from "pg"

const client = new pg.Client({
  host: "127.0.0.1",
  port: 55432,
  database: "autodiagnosticlab",
  user: "diagnostic",
  password: "diagnostic_dev_password"
})

await client.connect()

console.log("== CLEAR OLD V129 RELATIONS ==")

await client.query(`
  TRUNCATE wow_dtc_relations RESTART IDENTITY
`)

console.log("== LOAD SOURCE TABLES ==")

const dtcs = await client.query(`
  SELECT
    dtc_code,
    dtc_text,
    source_file,
    token_count
  FROM wow_dtc_entities
  WHERE dtc_code IS NOT NULL
`)

const protocols = await client.query(`
  SELECT
    protocol_family,
    protocol_name,
    source_file
  FROM wow_protocol_entities
`)

const ecus = await client.query(`
  SELECT
    ecu_family,
    ecu_name,
    source_file
  FROM wow_ecu_entities
`)

const vehicles = await client.query(`
  SELECT DISTINCT
    brand
  FROM wow_vehicle_entities
  WHERE brand IS NOT NULL
`)

console.log("DTCS:", dtcs.rows.length)
console.log("PROTOCOLS:", protocols.rows.length)
console.log("ECUS:", ecus.rows.length)
console.log("VEHICLES:", vehicles.rows.length)

let inserted = 0

for (const d of dtcs.rows) {

  let protocolFamily = null
  let protocolSource = null

  let ecuFamily = null
  let ecuSource = null

  let vehicleBrand = null

  const src = (d.source_file || "").toUpperCase()

  if (src.includes("EOBD")) {
    protocolFamily = "EOBD"
  }
  else if (src.includes("VAG")) {
    protocolFamily = "VAG"
  }
  else if (src.includes("CAN")) {
    protocolFamily = "CAN"
  }
  else {
    protocolFamily = "GENERIC"
  }

  const protocolHit = protocols.rows.find(p =>
    src.includes((p.protocol_family || "").toUpperCase())
  )

  if (protocolHit) {
    protocolFamily = protocolHit.protocol_family
    protocolSource = protocolHit.source_file
  }

  const ecuHit = ecus.rows.find(e =>
    src.includes((e.ecu_family || "").toUpperCase())
  )

  if (ecuHit) {
    ecuFamily = ecuHit.ecu_family
    ecuSource = ecuHit.source_file
  }

  if (d.dtc_code?.startsWith("P0")) {
    vehicleBrand = "GENERIC_OBD"
  }

  if (d.source_file?.includes("SRS")) {
    ecuFamily = "SRS"
  }

  if (d.source_file?.includes("ABS")) {
    ecuFamily = "ABS"
  }

  if (d.source_file?.includes("AIRBAG")) {
    ecuFamily = "AIRBAG"
  }

  await client.query(`
    INSERT INTO wow_dtc_relations (
      dtc_code,
      dtc_source_file,
      dtc_text,
      protocol_family,
      protocol_source,
      ecu_family,
      ecu_source,
      vehicle_brand,
      confidence
    )
    VALUES (
      $1,$2,$3,$4,$5,$6,$7,$8,$9
    )
  `, [
    d.dtc_code,
    d.source_file,
    d.dtc_text,
    protocolFamily,
    protocolSource,
    ecuFamily,
    ecuSource,
    vehicleBrand,
    1
  ])

  inserted++

  if (inserted % 500 === 0) {
    console.log("LINKED:", inserted)
  }
}

console.log("TOTAL_LINKED:", inserted)

const stats = await client.query(`
  SELECT
    protocol_family,
    ecu_family,
    COUNT(*) AS dtcs
  FROM wow_dtc_relations
  GROUP BY protocol_family, ecu_family
  ORDER BY dtcs DESC
  LIMIT 40
`)

console.table(stats.rows)

await client.end()
