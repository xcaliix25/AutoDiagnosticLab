import fs from "fs"
import path from "path"
import { parseLngKeyValues } from "../shared/decodeLngBuffer.js"

const ROOTS = [
  "C:/Program Files (x86)/BimCom/includes",
  "./data",
  "./data/cache"
]

const TARGETS = [
  "ecutypes",
  "Identification",
  "MeasVals",
  "MeasValsStates",
  "MeasValsHints",
  "Actuators",
  "ActuatorsHints",
  "Configuration",
  "ConfigurationStates",
  "FreezeFrame",
  "FreezeFrameStates"
]

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out

  const entries = fs.readdirSync(dir, { withFileTypes: true })

  for (const entry of entries) {
    const full = path.join(dir, entry.name)

    if (entry.isDirectory()) {
      walk(full, out)
      continue
    }

    out.push(full)
  }

  return out
}

function classify(file) {
  const base = path.basename(file).toLowerCase()

  for (const t of TARGETS) {
    if (base.includes(t.toLowerCase())) {
      return t
    }
  }

  return "other"
}

const extracted = []

for (const root of ROOTS) {
  const files = walk(root)

  for (const file of files) {
    if (!/\.(lng|LNG)$/i.test(file)) continue

    const domain = classify(file)

    if (domain === "other") continue

    let rows = []

    try {
      rows = parseLngKeyValues(file)
    } catch {
      continue
    }

    for (const row of rows) {
      extracted.push({
        source_file: file,
        source_name: path.basename(file),
        domain,
        key: row.key,
        value: row.value
      })
    }
  }
}

fs.writeFileSync(
  "./data/bimcom-lng-normalized.json",
  JSON.stringify(extracted, null, 2)
)

const summary = extracted.reduce((acc, row) => {
  acc[row.domain] = (acc[row.domain] || 0) + 1
  return acc
}, {})

console.log("")
console.log("Normalized LNG rows:", extracted.length)

console.log("")
console.table(
  Object.entries(summary)
    .map(([domain, rows]) => ({ domain, rows }))
    .sort((a, b) => a.domain.localeCompare(b.domain))
)

console.log("")
console.log("Output: data/bimcom-lng-normalized.json")
