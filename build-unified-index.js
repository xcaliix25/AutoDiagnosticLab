import fs from "fs"
import path from "path"

const CACHE_DIR = path.resolve("./data/cache")
const OUT_FILE = path.resolve("./data/unified-index.json")

const files = fs.readdirSync(CACHE_DIR)

const index = {
  ecus: [],
  measurements: [],
  dtc: [],
  raw: []
}

for (const file of files) {

  const full = path.join(CACHE_DIR, file)

  const json = JSON.parse(
    fs.readFileSync(full, "utf8")
  )

  for (const row of json) {

    const normalized = {
      source: file,
      key: row.key || "",
      value: row.value || ""
    }

    index.raw.push(normalized)

    const text =
      `${normalized.key} ${normalized.value}`.toLowerCase()

    if (
      text.includes("engine") ||
      text.includes("ecu") ||
      text.includes("control unit") ||
      text.includes("abs") ||
      text.includes("dme")
    ) {
      index.ecus.push(normalized)
    }

    if (
      text.includes("voltage") ||
      text.includes("temperature") ||
      text.includes("pressure") ||
      text.includes("rpm") ||
      text.includes("sensor")
    ) {
      index.measurements.push(normalized)
    }

    if (
      /^[A-Z0-9]{3,8}$/.test(normalized.key)
    ) {
      index.dtc.push(normalized)
    }
  }
}

fs.writeFileSync(
  OUT_FILE,
  JSON.stringify(index, null, 2),
  "utf8"
)

console.log("")
console.log("== UNIFIED INDEX READY ==")
console.log("RAW:", index.raw.length)
console.log("ECUS:", index.ecus.length)
console.log("MEASUREMENTS:", index.measurements.length)
console.log("DTC:", index.dtc.length)
console.log("FILE:", OUT_FILE)
console.log("")
