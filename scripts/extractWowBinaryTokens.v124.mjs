import fs from "fs"
import pg from "pg"

const client = new pg.Client({
  host: "127.0.0.1",
  port: 55432,
  database: "autodiagnosticlab",
  user: "diagnostic",
  password: "diagnostic_dev_password"
})

function asciiTokens(buf) {
  const text = buf.toString("latin1")
  const matches = text.match(/[A-Za-z0-9_.$:/\\-]{4,120}/g) || []
  return matches
}

function tokenType(t) {
  if (/^[a-z][a-z0-9_]*(\.[a-zA-Z_$][a-zA-Z0-9_$]*){2,}$/.test(t)) return "JAVA_CLASS_OR_PACKAGE"
  if (/^[A-Z0-9]{2,6}[-_ ]?[A-Z0-9]{2,10}$/.test(t)) return "ECU_OR_CODE"
  if (/dtc|fault|error|diagnos|protocol|vehicle|model|ecu|can|uds|kwp|obd/i.test(t)) return "DIAGNOSTIC_KEYWORD"
  if (/^[A-Z][A-Za-z0-9_]+$/.test(t)) return "ENTITY_NAME"
  return "ASCII_TOKEN"
}

await client.connect()

const files = await client.query(`
  SELECT id, full_path, file_name, extension, data_role, size_bytes
  FROM wow_source_files
  WHERE size_bytes > 0
    AND size_bytes <= 60000000
    AND (
      extension IN ('.data','.blob','.index','.25','.26','.28','.30','.31','.34','.35','.36','.37','.38')
      OR file_name ILIKE '%dtc%'
      OR file_name ILIKE '%protocol%'
      OR file_name ILIKE '%model%'
      OR file_name ILIKE '%vehicle%'
      OR file_name ILIKE '%fzg%'
    )
  ORDER BY size_bytes DESC
`)

console.log("WOW_FILES_FOR_TOKEN_EXTRACTION:", files.rows.length)

let inserted = 0
let skipped = 0

for (const f of files.rows) {
  try {
    if (!fs.existsSync(f.full_path)) {
      skipped++
      continue
    }

    const buf = fs.readFileSync(f.full_path)
    const counts = new Map()

    for (const raw of asciiTokens(buf)) {
      const t = raw.trim()
      if (t.length < 4) continue
      if (/^[0-9]+$/.test(t)) continue

      counts.set(t, (counts.get(t) || 0) + 1)
    }

    const limited = [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2000)

    for (const [token, count] of limited) {
      await client.query(`
        INSERT INTO wow_binary_tokens (
          source_file_id,
          full_path,
          file_name,
          data_role,
          extension,
          token_type,
          token,
          token_count
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
        ON CONFLICT (full_path, token_type, token) DO UPDATE SET
          token_count = EXCLUDED.token_count
      `, [
        f.id,
        f.full_path,
        f.file_name,
        f.data_role,
        f.extension,
        tokenType(token),
        token,
        count
      ])

      inserted++
    }

    console.log("EXTRACTED:", f.file_name, limited.length)
  } catch (err) {
    skipped++
    console.warn("SKIPPED:", f.file_name, err.message)
  }
}

console.log("TOKENS_UPSERTED:", inserted)
console.log("FILES_SKIPPED:", skipped)

const stats = await client.query(`
  SELECT token_type, COUNT(*) AS tokens, SUM(token_count) AS total_hits
  FROM wow_binary_tokens
  GROUP BY token_type
  ORDER BY total_hits DESC
`)

console.table(stats.rows)

await client.end()
