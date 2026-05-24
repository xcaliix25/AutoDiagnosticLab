import fs from "fs"
import path from "path"
import pg from "pg"

const ROOT = "D:/Ross-Tech/VCDS-SVO/Labels"

const client = new pg.Client({
  host: "127.0.0.1",
  port: 55432,
  database: "autodiagnosticlab",
  user: "diagnostic",
  password: "diagnostic_dev_password"
})

function firstHex(buf, n = 16) {
  return [...buf.slice(0, n)].map(b => b.toString(16).padStart(2, "0").toUpperCase()).join(" ")
}

await client.connect()

const files = fs.readdirSync(ROOT).filter(f => f.toLowerCase().endsWith(".clb"))

let inserted = 0

for (const file of files) {
  const full = path.join(ROOT, file)
  const buf = fs.readFileSync(full)

  const aliases = await client.query(
    "SELECT COUNT(*)::int AS total FROM vcds_redirects WHERE lower(target_file)=lower($1)",
    [file]
  )

  await client.query(`
    INSERT INTO vcds_clb_files (
      file_name,
      size_bytes,
      first_16_hex,
      referenced_aliases
    )
    VALUES ($1,$2,$3,$4)
    ON CONFLICT (file_name) DO UPDATE SET
      size_bytes = EXCLUDED.size_bytes,
      first_16_hex = EXCLUDED.first_16_hex,
      referenced_aliases = EXCLUDED.referenced_aliases
  `, [
    file,
    buf.length,
    firstHex(buf),
    aliases.rows[0].total
  ])

  inserted++
}

console.log("CLB_METADATA_IMPORTED:", inserted)

const verify = await client.query(`
  SELECT
    COUNT(*) AS total,
    SUM(size_bytes) AS total_bytes,
    COUNT(*) FILTER (WHERE referenced_aliases > 0) AS referenced_files
  FROM vcds_clb_files
`)

console.table(verify.rows)

await client.end()
