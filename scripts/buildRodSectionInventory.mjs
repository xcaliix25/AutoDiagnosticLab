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

const sectionRegex = /\[([A-Z0-9_]+)\]/g

await client.connect()

const files = fs.readdirSync(ROOT)
  .filter(f => f.toLowerCase().endsWith(".rod"))

let inserted = 0

for (const file of files) {
  const full = path.join(ROOT, file)

  const text = fs.readFileSync(full, "latin1")

  const found = new Set()

  let match

  while ((match = sectionRegex.exec(text)) !== null) {
    const section = match[1]

    if (section.startsWith("/")) continue

    found.add(section)
  }

  for (const section of found) {
    await client.query(`
      INSERT INTO vcds_rod_sections (
        source_file,
        section_name
      )
      VALUES ($1,$2)
    `, [
      file,
      section
    ])

    inserted++
  }
}

console.log("ROD_SECTIONS_INDEXED:", inserted)

const top = await client.query(`
  SELECT
    section_name,
    COUNT(*) AS total
  FROM vcds_rod_sections
  GROUP BY section_name
  ORDER BY total DESC
  LIMIT 100
`)

console.log("")
console.log("== TOP ROD SECTIONS ==")
console.table(top.rows)

await client.end()
