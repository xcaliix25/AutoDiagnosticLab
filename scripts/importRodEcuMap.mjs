import fs from "fs"
import path from "path"
import pg from "pg"

const ROOT = "D:/Ross-Tech/VCDS-SVO/UDS_EV"

const client = new pg.Client({
  host: "127.0.0.1",
  port: 55432,
  database: "autodiagnosticlab",
  user: "diagnostic",
  password: "diagnostic_dev_password"
})

function detectBrand(name) {

  if (/AU/i.test(name)) return "Audi"
  if (/VW/i.test(name)) return "Volkswagen"
  if (/SK/i.test(name)) return "Skoda"
  if (/SE/i.test(name)) return "Seat"

  return null
}

function detectFamily(name) {

  if (name.includes("BCM")) return "BCM"
  if (name.includes("ECM")) return "ECM"
  if (name.includes("Gatew")) return "Gateway"
  if (name.includes("PDK")) return "PDK"
  if (name.includes("ABS")) return "ABS"
  if (name.includes("Airbag")) return "Airbag"

  return null
}

await client.connect()

const files = fs.readdirSync(ROOT)
  .filter(f => f.toLowerCase().endsWith(".rod"))

let inserted = 0

for (const file of files) {

  const full = path.join(ROOT, file)

  const text = fs.readFileSync(full, "latin1")

  const hasDtc = text.includes("[DTC]")
  const hasAdp = text.includes("[ADP]")
  const hasMwb = text.includes("[MWB]")

  const platform =
    file.match(/MQB|MLB|MSB|PQ25|PQ35|PQ46/i)?.[0] || null

  const engine =
    file.match(/TDI|TFSI|TSI|FSI/i)?.[0] || null

  await client.query(`
    INSERT INTO vcds_rod_ecus (
      file_name,
      ecu_family,
      platform_hint,
      engine_hint,
      brand_hint,
      has_dtc,
      has_adp,
      has_mwb
    )
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
    ON CONFLICT (file_name) DO NOTHING
  `, [
    file,
    detectFamily(file),
    platform,
    engine,
    detectBrand(file),
    hasDtc,
    hasAdp,
    hasMwb
  ])

  inserted++
}

console.log("")
console.log("INSERTED:", inserted)

const verify = await client.query(`
  SELECT
    ecu_family,
    COUNT(*) AS total
  FROM vcds_rod_ecus
  GROUP BY ecu_family
  ORDER BY total DESC
`)

console.table(verify.rows)

await client.end()
