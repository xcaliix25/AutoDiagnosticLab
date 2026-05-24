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
  "C:/Program Files (x86)/BimCom/includes/Actuators_EN.lng"

function parseLng(filePath) {
  return fs.readFileSync(filePath, "utf8")
    .split(/\r?\n/)
    .map(x => x.trim())
    .filter(Boolean)
    .filter(x => !x.startsWith("#"))
}

function classifyRisk(key, label) {
  const s = `${key} ${label}`.toLowerCase()

  if (
    s.includes("injector") ||
    s.includes("immobilizer") ||
    s.includes("throttle") ||
    s.includes("gearbox") ||
    s.includes("parking brake") ||
    s.includes("brake")
  ) return "high"

  if (
    s.includes("light") ||
    s.includes("led") ||
    s.includes("lamp") ||
    s.includes("mirror") ||
    s.includes("wlan") ||
    s.includes("bluetooth")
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
    const risk = classifyRisk(key, val)

    await client.query(`
      INSERT INTO bimcom_actuator_keys (
        actuator_key,
        actuator_label,
        risk_level,
        source_file
      )
      VALUES ($1,$2,$3,$4)
      ON CONFLICT (actuator_key)
      DO NOTHING
    `, [key, val, risk, FILE])

    imported++
  }

  console.log("ACTUATORS:", imported)
  await client.end()
}

main().catch(async err => {
  console.error(err)
  try { await client.end() } catch {}
  process.exitCode = 1
})
