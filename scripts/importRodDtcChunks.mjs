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

function findNextChunk(text, from) {
  const re = /\[[A-Z0-9_]+\]/g
  re.lastIndex = from

  const match = re.exec(text)
  return match ? match.index : -1
}

await client.connect()

await client.query("TRUNCATE vcds_rod_dtc_chunks")

const files = fs.readdirSync(ROOT)
  .filter(f => f.toLowerCase().endsWith(".rod"))

let inserted = 0

for (const file of files) {
  const full = path.join(ROOT, file)
  const text = fs.readFileSync(full, "latin1")

  const dtcOffset = text.indexOf("[DTC]")
  if (dtcOffset < 0) continue

  const payloadStart = dtcOffset + "[DTC]".length
  const nextOffset = findNextChunk(text, payloadStart)
  const end = nextOffset >= 0 ? nextOffset : text.length

  const size = end - payloadStart

  await client.query(`
    INSERT INTO vcds_rod_dtc_chunks (
      source_file,
      dtc_offset,
      next_chunk_offset,
      dtc_chunk_size
    )
    VALUES ($1,$2,$3,$4)
    ON CONFLICT (source_file) DO UPDATE SET
      dtc_offset = EXCLUDED.dtc_offset,
      next_chunk_offset = EXCLUDED.next_chunk_offset,
      dtc_chunk_size = EXCLUDED.dtc_chunk_size
  `, [
    file,
    dtcOffset,
    nextOffset >= 0 ? nextOffset : null,
    size
  ])

  inserted++
}

console.log("DTC_CHUNKS_INDEXED:", inserted)

const verify = await client.query(`
  SELECT
    COUNT(*) AS files,
    MIN(dtc_chunk_size) AS min_size,
    MAX(dtc_chunk_size) AS max_size,
    ROUND(AVG(dtc_chunk_size)) AS avg_size
  FROM vcds_rod_dtc_chunks
`)

console.table(verify.rows)

await client.end()
