import fs from "fs"
import path from "path"

const BIMCOM_DIR = "C:\\Program Files (x86)\\BimCom\\includes"
const OUT_DIR = path.resolve("./data/bimcom-taxonomy")
fs.mkdirSync(OUT_DIR, { recursive: true })

const SOURCES = [
  { file: "MeasVals_EN.lng", domain: "measurement", defaultRisk: "read_only" },
  { file: "MeasValsStates_EN.lng", domain: "measurement_state", defaultRisk: "read_only" },
  { file: "Actuators_EN.lng", domain: "actuator", defaultRisk: "dangerous_action" },
  { file: "Configuration_EN.lng", domain: "configuration", defaultRisk: "dangerous_write" },
  { file: "ConfigurationStates_EN.lng", domain: "configuration_state", defaultRisk: "read_only" },
  { file: "SimpleCoding_EN.lng", domain: "simple_coding", defaultRisk: "dangerous_write" },
  { file: "Identification_EN.lng", domain: "identification", defaultRisk: "read_only" },
  { file: "IdentificationStates_EN.lng", domain: "identification_state", defaultRisk: "read_only" },
  { file: "ecutypesEN.lng", domain: "ecu_type", defaultRisk: "read_only" }
]

function canonicalKey(key) {
  return String(key)
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toLowerCase()
}

function classifyRisk(domain, key, label, fallback) {
  const text = `${key} ${label}`.toLowerCase()

  if (domain === "measurement" || domain === "measurement_state" || domain === "identification" || domain === "identification_state" || domain === "ecu_type") {
    return "read_only"
  }

  if (text.match(/flash|program|coding|write|vin|ews|cas|immobilizer|reset ecu|ecu reset|variant|calibration|adaptation|adaption|register|battery replacement|short circuit counter|scr|egr|vanos|injector|gearbox|throttle|transport mode|service reset|oil service|inspection/)) {
    return "critical_protected"
  }

  if (domain === "actuator") {
    return "dangerous_action"
  }

  return fallback
}

function parseLng(filePath, source) {
  const raw = fs.readFileSync(filePath, "utf8")
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#") && line.includes("="))
    .map((line) => {
      const idx = line.indexOf("=")
      const key = line.slice(0, idx).trim()
      const label = line.slice(idx + 1).trim()
      return {
        raw_key: key,
        canonical_key: canonicalKey(key),
        label,
        domain: source.domain,
        risk_level: classifyRisk(source.domain, key, label, source.defaultRisk),
        safe_mode_allowed: ["measurement", "measurement_state", "identification", "identification_state", "ecu_type"].includes(source.domain),
        source_file: source.file
      }
    })
}

const all = []

for (const source of SOURCES) {
  const filePath = path.join(BIMCOM_DIR, source.file)

  if (!fs.existsSync(filePath)) {
    console.warn(`[SKIP] Missing ${source.file}`)
    continue
  }

  const rows = parseLng(filePath, source)
  all.push(...rows)

  fs.writeFileSync(
    path.join(OUT_DIR, `${source.domain}.json`),
    JSON.stringify(rows, null, 2),
    "utf8"
  )

  console.log(`[OK] ${source.file}: ${rows.length} rows`)
}

const summary = all.reduce((acc, row) => {
  acc.total++
  acc.by_domain[row.domain] = (acc.by_domain[row.domain] || 0) + 1
  acc.by_risk[row.risk_level] = (acc.by_risk[row.risk_level] || 0) + 1
  return acc
}, { total: 0, by_domain: {}, by_risk: {} })

fs.writeFileSync(path.join(OUT_DIR, "all.json"), JSON.stringify(all, null, 2), "utf8")
fs.writeFileSync(path.join(OUT_DIR, "summary.json"), JSON.stringify(summary, null, 2), "utf8")

console.log("")
console.log("== BIMCOM TAXONOMY SUMMARY ==")
console.log(JSON.stringify(summary, null, 2))
