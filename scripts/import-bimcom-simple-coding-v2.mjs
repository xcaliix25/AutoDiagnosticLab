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
  "C:/Program Files (x86)/BimCom/includes/SimpleCoding_EN.lng"

function parseLng(filePath) {
  return fs.readFileSync(filePath, "utf16le")
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map(x => x.trim())
    .filter(Boolean)
    .filter(x => !x.startsWith("#"))
}

function classifyCategory(key, label) {
  const s = `${key} ${label}`.toLowerCase()
  if (s.includes("reset")) return "reset"
  if (s.includes("adapt")) return "adaptation"
  if (s.includes("calib")) return "calibration"
  if (s.includes("register") || s.includes("battery replacement")) return "registration"
  if (s.includes("coding") || s.includes("fitted") || s.includes("not fitted")) return "coding"
  if (s.includes("service") || s.includes("inspection") || s.includes("oil")) return "service"
  if (s.includes("vin")) return "identity"
  return "coding_or_function"
}

function classifyRisk(key, label) {
  const s = `${key} ${label}`.toLowerCase()
  if (
    s.includes("ecu reset") ||
    s.includes("ews") ||
    s.includes("immobilizer") ||
    s.includes("vin") ||
    s.includes("variant") ||
    s.includes("gearbox") ||
    s.includes("throttle") ||
    s.includes("lambda") ||
    s.includes("injection") ||
    s.includes("vvt") ||
    s.includes("vanos")
  ) return "high"

  if (
    s.includes("service") ||
    s.includes("inspection") ||
    s.includes("oil") ||
    s.includes("sound") ||
    s.includes("bluetooth") ||
    s.includes("dvd")
  ) return "low"

  return "medium"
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
      INSERT INTO bimcom_simple_coding_keys (
        coding_key,
        coding_label,
        category,
        risk_level,
        source_file
      )
      VALUES ($1,$2,$3,$4,$5)
      ON CONFLICT (coding_key)
      DO NOTHING
    `, [
      key,
      val,
      classifyCategory(key, val),
      classifyRisk(key, val),
      FILE
    ])

    imported++
  }

  console.log("SIMPLE CODING:", imported)
  await client.end()
}

main().catch(async err => {
  console.error(err)
  try { await client.end() } catch {}
  process.exitCode = 1
})
