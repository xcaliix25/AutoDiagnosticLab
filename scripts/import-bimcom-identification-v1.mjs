import fs from "fs"
import pg from "pg"

const client = new pg.Client({
  host: "127.0.0.1",
  port: 55432,
  database: "autodiagnosticlab",
  user: "diagnostic",
  password: "diagnostic_dev_password"
})

const IDENT_FILE =
  "C:/Program Files (x86)/BimCom/includes/Identification_EN.lng"

function parseLng(filePath) {
  return fs.readFileSync(filePath, "utf8")
    .split(/\r?\n/)
    .map(x => x.trim())
    .filter(Boolean)
    .filter(x => !x.startsWith("#"))
}

async function main() {
  await client.connect()

  const lines = parseLng(IDENT_FILE)

  let imported = 0

  for (const line of lines) {
    const idx = line.indexOf("=")
    if (idx === -1) continue

    const key = line.slice(0, idx).trim()
    const val = line.slice(idx + 1).trim()

    await client.query(`
      INSERT INTO bimcom_identification_keys (
        ident_key,
        ident_label,
        source_file
      )
      VALUES ($1,$2,$3)
      ON CONFLICT (ident_key)
      DO NOTHING
    `, [key, val, IDENT_FILE])

    imported++
  }

  console.log("IDENT KEYS:", imported)
  await client.end()
}

main().catch(async err => {
  console.error(err)
  try { await client.end() } catch {}
  process.exitCode = 1
})
