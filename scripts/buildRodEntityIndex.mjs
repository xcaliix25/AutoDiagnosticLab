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

function normalizeName(name) {
  return name
    .replace(/^EV_/i, "")
    .replace(/\.rod$/i, "")
}

function detectProtocol(name) {
  if (name.includes("UDS")) return "UDS"
  return null
}

function detectSupplier(name) {
  const known = [
    "BOSCH",
    "CONTI",
    "TRW",
    "HITAC",
    "VALEO",
    "SIEMENS",
    "ZF",
    "BROSE",
    "PANASONIC",
    "LEAR",
    "KOSTAL",
    "HELLA"
  ]

  for (const k of known) {
    if (name.toUpperCase().includes(k)) {
      return k
    }
  }

  return null
}

function detectPlatform(name) {
  const match = name.match(/_(VW\d+|AU\d+|SK\d+|SE\d+|VN\d+|BY\d+|LB\d+)/i)
  return match ? match[1].toUpperCase() : null
}

function detectVariant(name) {
  const match = name.match(/_(\d{3})(?:_|\.rod)/i)
  return match ? match[1] : null
}

function detectDomain(name) {
  const cleaned = normalizeName(name)

  const token = cleaned.split(/[_0-9]/)[0]

  return token || null
}

await client.connect()

const files = fs.readdirSync(ROOT)
  .filter(f => f.toLowerCase().endsWith(".rod"))

let inserted = 0

for (const file of files) {
  const full = path.join(ROOT, file)

  const stat = fs.statSync(full)

  const normalized = normalizeName(file)

  await client.query(`
    INSERT INTO vcds_rod_entities (
      source_file,
      domain_name,
      protocol,
      supplier,
      platform_code,
      variant_code,
      normalized_name,
      size_bytes
    )
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
    ON CONFLICT (source_file) DO UPDATE SET
      domain_name = EXCLUDED.domain_name,
      protocol = EXCLUDED.protocol,
      supplier = EXCLUDED.supplier,
      platform_code = EXCLUDED.platform_code,
      variant_code = EXCLUDED.variant_code,
      normalized_name = EXCLUDED.normalized_name,
      size_bytes = EXCLUDED.size_bytes
  `, [
    file,
    detectDomain(file),
    detectProtocol(file),
    detectSupplier(file),
    detectPlatform(file),
    detectVariant(file),
    normalized,
    stat.size
  ])

  inserted++
}

console.log("ROD_ENTITY_INDEXED:", inserted)

const stats = await client.query(`
  SELECT
    COUNT(*) AS total,
    COUNT(DISTINCT supplier) AS suppliers,
    COUNT(DISTINCT platform_code) AS platforms,
    COUNT(DISTINCT protocol) AS protocols
  FROM vcds_rod_entities
`)

console.table(stats.rows)

const topDomains = await client.query(`
  SELECT
    domain_name,
    COUNT(*) AS total
  FROM vcds_rod_entities
  GROUP BY domain_name
  ORDER BY total DESC
  LIMIT 30
`)

console.log("")
console.log("== TOP DOMAINS ==")
console.table(topDomains.rows)

await client.end()
