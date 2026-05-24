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

function indexOfAscii(buf, token, from = 0) {
  return buf.indexOf(Buffer.from(token, "ascii"), from)
}

function extractSectionBuffer(buf, name) {
  const open = `[${name}]`
  const close = `[/${name}]`

  const start = indexOfAscii(buf, open)
  if (start < 0) return null

  const payloadStart = start + Buffer.byteLength(open, "ascii")

  const end = indexOfAscii(buf, close, payloadStart)
  if (end < 0) return null

  return buf.subarray(payloadStart, end)
}

await client.connect()

const files = fs.readdirSync(ROOT)
  .filter(f => f.toLowerCase().endsWith(".rod"))

let inserted = 0

for (const file of files) {
  const full = path.join(ROOT, file)

  const buf = fs.readFileSync(full)

  const sot = extractSectionBuffer(buf, "SOT")

  if (!sot || sot.length === 0) continue

  await client.query(`
    INSERT INTO vcds_sot_payloads (
      source_file,
      sot_payload,
      payload_size
    )
    VALUES ($1,$2,$3)
    ON CONFLICT (source_file) DO UPDATE SET
      sot_payload = EXCLUDED.sot_payload,
      payload_size = EXCLUDED.payload_size
  `, [
    file,
    sot,
    sot.length
  ])

  inserted++
}

console.log("SOT_PAYLOADS:", inserted)

const stats = await client.query(`
  SELECT
    COUNT(*) AS total,
    MIN(payload_size) AS min_size,
    MAX(payload_size) AS max_size,
    ROUND(AVG(payload_size)) AS avg_size
  FROM vcds_sot_payloads
`)

console.table(stats.rows)

const largest = await client.query(`
  SELECT
    source_file,
    payload_size
  FROM vcds_sot_payloads
  ORDER BY payload_size DESC
  LIMIT 50
`)

console.log("")
console.log("== LARGEST SOT PAYLOADS ==")
console.table(largest.rows)

await client.end()
