import fs from "fs"
import pg from "pg"

const FILE = "D:/wow5.00.8R2CZECH/ac_diagnosis_module/data/VAG_PROT.blob"

const client = new pg.Client({
  host: "127.0.0.1",
  port: 55432,
  database: "autodiagnosticlab",
  user: "diagnostic",
  password: "diagnostic_dev_password"
})

function asciiText(buf) {
  return [...buf].map(b => b >= 32 && b <= 126 ? String.fromCharCode(b) : "\n").join("")
}

function familyFromHandler(handler) {
  const m = handler.match(/wow_9vag_([a-z0-9]+)\.protocol/i)
  return m ? m[1].toLowerCase() : null
}

await client.connect()

const bytes = fs.readFileSync(FILE)
const text = asciiText(bytes)

const lines = text
  .split(/\n+/)
  .map(v => v.trim())
  .filter(Boolean)

const re = /^([0-9a-z]{6,20})=(wow_9vag_[0-9a-z]+\.protocol)$/i

let inserted = 0

for (const line of lines) {
  const m = line.match(re)
  if (!m) continue

  const ecuNumber = m[1].toLowerCase()
  const handler = m[2].toLowerCase()
  const family = familyFromHandler(handler)

  await client.query(`
    INSERT INTO wow_vag_protocol_registry (
      ecu_number,
      protocol_handler,
      source_file,
      source_family,
      protocol_family
    )
    VALUES ($1,$2,$3,$4,$5)
    ON CONFLICT (ecu_number, protocol_handler) DO UPDATE SET
      source_file = EXCLUDED.source_file,
      source_family = EXCLUDED.source_family,
      protocol_family = EXCLUDED.protocol_family
  `, [
    ecuNumber,
    handler,
    FILE,
    ecuNumber.slice(0, 6),
    family
  ])

  inserted++
}

console.log("WOW_VAG_PROTOCOL_MAPPINGS:", inserted)

const stats = await client.query(`
  SELECT
    protocol_family,
    COUNT(*) AS ecu_variants
  FROM wow_vag_protocol_registry
  GROUP BY protocol_family
  ORDER BY ecu_variants DESC
  LIMIT 50
`)

console.log("")
console.log("== TOP PROTOCOL FAMILIES ==")
console.table(stats.rows)

const prefixes = await client.query(`
  SELECT
    source_family,
    COUNT(*) AS ecu_variants,
    COUNT(DISTINCT protocol_family) AS protocol_families
  FROM wow_vag_protocol_registry
  GROUP BY source_family
  ORDER BY ecu_variants DESC
  LIMIT 50
`)

console.log("")
console.log("== TOP ECU PREFIXES ==")
console.table(prefixes.rows)

await client.end()
