import fs from "fs"
import pg from "pg"

const client = new pg.Client({
  host: "127.0.0.1",
  port: 55432,
  database: "autodiagnosticlab",
  user: "diagnostic",
  password: "diagnostic_dev_password"
})

const FILE =
  "C:/Program Files (x86)/BimCom/includes/MeasVals_EN.lng"

function parseLng(filePath) {
  return fs.readFileSync(filePath, "utf8")
    .split(/\r?\n/)
    .map(x => x.trim())
    .filter(Boolean)
    .filter(x => !x.startsWith("#"))
}

async function main() {

  await client.connect()

  const lines = parseLng(FILE)

  let imported = 0

  for (const line of lines) {

    const idx = line.indexOf("=")

    if (idx === -1) continue

    const key = line.slice(0, idx).trim()
    const val = line.slice(idx + 1).trim()

    await client.query(`
      INSERT INTO bimcom_measurement_keys (
        measurement_key,
        measurement_label,
        source_file
      )
      VALUES ($1,$2,$3)
      ON CONFLICT (measurement_key)
      DO NOTHING
    `, [
      key,
      val,
      FILE
    ])

    imported++
  }

  console.log("")
  console.log("MEASUREMENTS:", imported)

  await client.end()
}

main().catch(async err => {
  console.error(err)
  try { await client.end() } catch {}
  process.exitCode = 1
})
