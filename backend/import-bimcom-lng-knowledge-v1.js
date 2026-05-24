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

async function importLabels(filePath) {
  const rows = readLng(filePath)
  for (const row of rows) {
    await client.query(
      `
      INSERT INTO bimcom_measurement_labels (label_key, label_text)
      VALUES ($1, $2)
      ON CONFLICT (label_key)
      DO UPDATE SET label_text = EXCLUDED.label_text
      `,
      [row.key, row.value]
    )
  }
  console.log(`[OK] labels imported: ${rows.length}`)
}

async function importHints(filePath) {
  const rows = readLng(filePath)
  for (const row of rows) {
    await client.query(
      `
      INSERT INTO bimcom_measurement_hints (hint_key, hint_text)
      VALUES ($1, $2)
      ON CONFLICT (hint_key)
      DO UPDATE SET hint_text = EXCLUDED.hint_text
      `,
      [row.key, row.value]
    )
  }
  console.log(`[OK] hints imported: ${rows.length}`)
}

async function importEcuTypes(filePath) {
  const rows = readLng(filePath)
  for (const row of rows) {
    const parts = row.value.split("|")
    const ecuName = (parts[0] || "").trim()
    const ecuDescription = (parts.slice(1).join("|") || "").trim()

    await client.query(
      `
      INSERT INTO bimcom_ecu_types (ecu_key, ecu_name, ecu_description)
      VALUES ($1, $2, $3)
      ON CONFLICT (ecu_key)
      DO UPDATE SET
        ecu_name = EXCLUDED.ecu_name,
        ecu_description = EXCLUDED.ecu_description
      `,
      [row.key, ecuName, ecuDescription]
    )
  }
  console.log(`[OK] ecu types imported: ${rows.length}`)
}

async function main() {
  await client.connect()

  await importLabels("C:/Program Files (x86)/BimCom/includes/MeasVals_EN.lng")
  await importHints("C:/Program Files (x86)/BimCom/includes/MeasValsHints_EN.lng")
  await importEcuTypes("C:/Program Files (x86)/BimCom/includes/ecutypesEN.lng")

  const result = await client.query(`
    SELECT 'labels' AS type, COUNT(*) FROM bimcom_measurement_labels
    UNION ALL SELECT 'hints', COUNT(*) FROM bimcom_measurement_hints
    UNION ALL SELECT 'ecu_types', COUNT(*) FROM bimcom_ecu_types
  `)

  console.table(result.rows)
  await client.end()
}

main().catch(async err => {
  console.error("[IMPORT_FAILED]", err)
  try { await client.end() } catch {}
  process.exitCode = 1
})
