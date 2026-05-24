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

await client.connect()

await client.query(`TRUNCATE vcds_rod_chunks`)

const files = fs.readdirSync(ROOT)
  .filter(f => f.toLowerCase().endsWith(".rod"))

let inserted = 0

for (const file of files) {

  const full = path.join(ROOT, file)

  const text = fs.readFileSync(full, "latin1")

  const matches = [
    ...text.matchAll(/\[([A-Z0-9_]+)\]/g)
  ]

  const counts = new Map()

  for (const m of matches) {
    const chunk = m[1]

    counts.set(
      chunk,
      (counts.get(chunk) || 0) + 1
    )
  }

  for (const [chunk, total] of counts.entries()) {

    await client.query(`
      INSERT INTO vcds_rod_chunks (
        source_file,
        chunk_type,
        occurrences
      )
      VALUES ($1,$2,$3)
    `, [
      file,
      chunk,
      total
    ])

    inserted++
  }
}

console.log("")
console.log("INSERTED:", inserted)

const verify = await client.query(`
  SELECT
    chunk_type,
    COUNT(*) AS files,
    SUM(occurrences) AS total_occurrences
  FROM vcds_rod_chunks
  GROUP BY chunk_type
  ORDER BY files DESC
  LIMIT 80
`)

console.table(verify.rows)

await client.end()
