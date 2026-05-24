import fs from "fs"
import pg from "pg"

const client = new pg.Client({
  host: "127.0.0.1",
  port: 55432,
  database: "autodiagnosticlab",
  user: "diagnostic",
  password: "diagnostic_dev_password"
})

function readLng(filePath) {
  const raw = fs.readFileSync(filePath, "utf8")
  return raw
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => line && !line.startsWith("#") && line.includes("="))
    .map(line => {
      const idx = line.indexOf("=")
      return {
        key: line.slice(0, idx).trim(),
        value: line.slice(idx + 1).trim()
      }
    })
    .filter(row => row.key && row.value)
}

async function main() {
  await client.connect()

  const rows = readLng("C:/Program Files (x86)/BimCom/includes/MeasValsStates_EN.lng")

  for (const row of rows) {
    await client.query(
      `
      INSERT INTO bimcom_measurement_states (state_key, state_text)
      VALUES ($1, $2)
      ON CONFLICT (state_key)
      DO UPDATE SET state_text = EXCLUDED.state_text
      `,
      [row.key, row.value]
    )
  }

  console.log(`[OK] states imported: ${rows.length}`)

  const result = await client.query(`
    SELECT COUNT(*) AS states_count
    FROM bimcom_measurement_states
  `)

  console.table(result.rows)

  await client.end()
}

main().catch(async err => {
  console.error("[IMPORT_FAILED]", err)
  try { await client.end() } catch {}
  process.exitCode = 1
})
