import fs from "fs"
import path from "path"

const ROOT = "./data"

function walk(dir, out = []) {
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

function safeReadJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"))
  }
  catch {
    return null
  }
}

function normalize(v) {
  return String(v || "").trim()
}

function extractEcuObjects(obj, out = []) {
  if (Array.isArray(obj)) {
    for (const item of obj) {
      extractEcuObjects(item, out)
    }

    return out
  }

  if (!obj || typeof obj !== "object") {
    return out
  }

  const keys = Object.keys(obj)

  const joined = JSON.stringify(obj).toUpperCase()

  const hasEcuHint =
    joined.includes("DME")
    || joined.includes("DDE")
    || joined.includes("ABS")
    || joined.includes("DSC")
    || joined.includes("KOMBI")
    || joined.includes("IHKA")
    || joined.includes("CAS")

  if (hasEcuHint) {
    out.push(obj)
  }

  for (const key of keys) {
    extractEcuObjects(obj[key], out)
  }

  return out
}

function detectProtocol(text) {
  const lower = text.toLowerCase()

  if (lower.includes("uds")) return "UDS"
  if (lower.includes("kwp")) return "KWP2000"
  if (lower.includes("can")) return "CAN"

  return "unknown"
}

function detectVendor(text) {
  const vendors = [
    "bosch",
    "siemens",
    "delphi",
    "teves",
    "trw",
    "denso"
  ]

  const lower = text.toLowerCase()

  for (const v of vendors) {
    if (lower.includes(v)) {
      return v
    }
  }

  return "unknown"
}

function detectEcuCode(text) {
  const patterns = [
    "DME",
    "DDE",
    "DSC",
    "ABS",
    "EGS",
    "CAS",
    "FRM",
    "KOMBI",
    "IHKA"
  ]

  const upper = text.toUpperCase()

  for (const p of patterns) {
    if (upper.includes(p)) {
      return p
    }
  }

  return null
}

const files = walk(ROOT)

const extracted = []

for (const file of files) {
  if (!file.endsWith(".json")) {
    continue
  }

  const json = safeReadJson(file)

  if (!json) {
    continue
  }

  const objects = extractEcuObjects(json)

  for (const obj of objects) {
    const raw = JSON.stringify(obj)

    const ecuCode = detectEcuCode(raw)

    if (!ecuCode) {
      continue
    }

    extracted.push({
      source_file: path.basename(file),
      ecu_code: ecuCode,
      vendor: detectVendor(raw),
      protocol: detectProtocol(raw),
      raw_object: obj
    })
  }
}

fs.writeFileSync(
  "./data/bimcom-structured-ecu-extract.json",
  JSON.stringify(extracted, null, 2)
)

console.log("")
console.log("Structured ECU objects:", extracted.length)

console.log("")
console.log("Sample:")
console.dir(extracted.slice(0, 20), {
  depth: null
})
