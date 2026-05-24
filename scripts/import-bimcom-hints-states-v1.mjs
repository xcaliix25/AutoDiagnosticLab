import fs from "fs"
import pg from "pg"

const client = new pg.Client({
  host: "127.0.0.1",
  port: 55432,
  database: "autodiagnosticlab",
  user: "diagnostic",
  password: "diagnostic_dev_password"
})

const SOURCES = [
  {
    file: "C:/Program Files (x86)/BimCom/includes/MeasValsHints_EN.lng",
    table: "bimcom_measurement_hints",
    keyColumn: "hint_key",
    labelColumn: "hint_label"
  },
  {
    file: "C:/Program Files (x86)/BimCom/includes/FreezeFrame_EN.lng",
    table: "bimcom_freeze_frame_keys",
    keyColumn: "freeze_key",
    labelColumn: "freeze_label"
  },
  {
    file: "C:/Program Files (x86)/BimCom/includes/ActuatorsHints_EN.lng",
    table: "bimcom_actuator_hints",
    keyColumn: "hint_key",
    labelColumn: "hint_label"
  }
]

function detectEncoding(filePath) {
  const b = fs.readFileSync(filePath)
  if (b.length >= 2 && b[0] === 0xff && b[1] === 0xfe) return "utf16le"
  return "utf8"
}

function parseLng(filePath) {
  const enc = detectEncoding(filePath)
  return fs.readFileSync(filePath, enc)
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map(x => x.trim())
    .filter(Boolean)
    .filter(x => !x.startsWith("#"))
}

async function importSource(src) {
  const lines = parseLng(src.file)
  let imported = 0

  for (const line of lines) {
    const idx = line.indexOf("=")
    if (idx === -1) continue

    const key = line.slice(0, idx).trim()
    const val = line.slice(idx + 1).trim()

    await client.query(`
      INSERT INTO ${src.table} (
        ${src.keyColumn},
        ${src.labelColumn},
        source_file
      )
      VALUES ($1,$2,$3)
      ON CONFLICT (${src.keyColumn})
      DO NOTHING
    `, [key, val, src.file])

    imported++
  }

  console.log(`${src.table}: ${imported}`)
}

async function main() {
  await client.connect()

  for (const src of SOURCES) {
    await importSource(src)
  }

  await client.end()
}

main().catch(async err => {
  console.error(err)
  try { await client.end() } catch {}
  process.exitCode = 1
})
