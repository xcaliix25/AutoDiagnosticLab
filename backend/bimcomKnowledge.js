import fs from "fs"
import path from "path"

const ROOT = path.resolve("../bimcom-data")

function readTextFileAuto(file) {
  const buf = fs.readFileSync(file)

  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
    return buf.toString("utf16le").replace(/^\uFEFF/, "")
  }

  if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) {
    throw new Error("UTF-16BE is not supported yet: " + file)
  }

  return buf.toString("utf8").replace(/^\uFEFF/, "")
}

let CACHE = null

const CAPABILITY_RULES = [
  { type: "coding", patterns: ["coding", "programming", "codage", "codierung", "kódování"] },
  { type: "configuration", patterns: ["configuration", "konfigurace", "konfiguration"] },
  { type: "actuator", patterns: ["actuator", "activation", "aktivace", "stellglied"] },
  { type: "immobilizer", patterns: ["immo", "immobilizer", "ews", "cas", "car access", "key"] },
  { type: "injector_coding", patterns: ["injector", "inject", "vstřik", "injektor"] },
  { type: "service_reset", patterns: ["service", "cbs", "oil", "reset"] },
  { type: "calibration", patterns: ["calibration", "calib", "kalibrace", "steering angle"] },
  { type: "adaptation", patterns: ["adaptation", "adaption", "adapt", "egr", "dpf"] },
  { type: "security", patterns: ["security", "access denied", "ecu locked", "locked"] },
  { type: "vin", patterns: ["vin"] },
  { type: "dtc", patterns: ["dtc", "fault", "trouble code"] },
  { type: "measurement", patterns: ["meas", "actual", "sensor", "voltage", "temperature", "pressure"] }
]

function walkFiles(dir) {
  const out = []

  if (!fs.existsSync(dir)) return out

  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, item.name)

    if (item.isDirectory()) out.push(...walkFiles(full))
    else out.push(full)
  }

  return out
}

function parseLngFile(content) {
  return content
    .split(/\r?\n/)
    .filter((line) => line.trim() && !line.trim().startsWith(";"))
    .map((line) => {
      const [left = "", ...rest] = line.split("=")

      return {
        key: left.trim(),
        value: rest.join("=").trim()
      }
    })
    .filter((row) => row.key || row.value)
}

function getKind(relative) {
  const lower = relative.toLowerCase()

  if (lower.endsWith(".lng")) return "language-map"
  if (lower.endsWith(".dat")) return "binary-database"
  if (lower.endsWith(".url")) return "web-reference"
  if (lower.endsWith(".json")) return "inventory"
  return "unknown"
}

function getFileDomain(relative) {
  const lower = relative.toLowerCase()

  if (lower.includes("ecutype")) return "ecu-types"
  if (lower.includes("measvals")) return "measurements"
  if (lower.includes("actuator")) return "actuators"
  if (lower.includes("freezeframe")) return "freeze-frame"
  if (lower.includes("identification")) return "identification"
  if (lower.includes("configuration")) return "configuration"
  if (lower.includes("coding")) return "coding"
  if (lower.includes("dtc")) return "dtc"
  if (lower.includes("didi")) return "dtc"
  return "general"
}

function classifyEntry(entry, file) {
  const haystack = `${file} ${entry.key} ${entry.value}`.toLowerCase()
  const types = []

  for (const rule of CAPABILITY_RULES) {
    if (rule.patterns.some((pattern) => haystack.includes(pattern))) {
      types.push(rule.type)
    }
  }

  return [...new Set(types)]
}

function buildCapabilityIndex(files) {
  const capabilities = {}
  const byFile = {}
  const byDomain = {}

  for (const [file, entries] of Object.entries(files)) {
    const domain = getFileDomain(file)

    byFile[file] = {
      file,
      domain,
      entries: entries.length,
      capabilities: {}
    }

    if (!byDomain[domain]) {
      byDomain[domain] = {
        domain,
        files: 0,
        entries: 0,
        capabilities: {}
      }
    }

    byDomain[domain].files++
    byDomain[domain].entries += entries.length

    for (const entry of entries) {
      const types = classifyEntry(entry, file)

      for (const type of types) {
        if (!capabilities[type]) {
          capabilities[type] = {
            type,
            entries: 0,
            files: new Set(),
            samples: []
          }
        }

        capabilities[type].entries++
        capabilities[type].files.add(file)

        if (capabilities[type].samples.length < 25) {
          capabilities[type].samples.push({
            file,
            key: entry.key,
            value: entry.value
          })
        }

        byFile[file].capabilities[type] = (byFile[file].capabilities[type] || 0) + 1
        byDomain[domain].capabilities[type] = (byDomain[domain].capabilities[type] || 0) + 1
      }
    }
  }

  return {
    capabilities: Object.fromEntries(
      Object.entries(capabilities).map(([key, value]) => [
        key,
        {
          ...value,
          files: [...value.files]
        }
      ])
    ),
    byFile,
    byDomain
  }
}

export function loadBimcomKnowledge(options = {}) {
  if (CACHE && !options.fresh) return CACHE

  const allFiles = walkFiles(ROOT)
  const files = {}
  const inventory = []

  const stats = {
    root: ROOT,
    totalFiles: 0,
    totalEntries: 0,
    lngFiles: 0,
    datFiles: 0,
    urlFiles: 0,
    jsonFiles: 0,
    unknownFiles: 0
  }

  for (const full of allFiles) {
    const relative = path.relative(ROOT, full).replaceAll("\\", "/")
    const ext = path.extname(full).toLowerCase()
    const stat = fs.statSync(full)

    stats.totalFiles++

    if (ext === ".lng") stats.lngFiles++
    else if (ext === ".dat") stats.datFiles++
    else if (ext === ".url") stats.urlFiles++
    else if (ext === ".json") stats.jsonFiles++
    else stats.unknownFiles++

    const item = {
      name: relative,
      extension: ext,
      kind: getKind(relative),
      domain: getFileDomain(relative),
      bytes: stat.size,
      modifiedAt: stat.mtime.toISOString(),
      entries: 0
    }

    if (ext === ".lng") {
      try {
        const raw = readTextFileAuto(full)
        const parsed = parseLngFile(raw)

        files[relative] = parsed
        item.entries = parsed.length
        stats.totalEntries += parsed.length
      } catch (err) {
        item.error = err.message
      }
    }

    inventory.push(item)
  }

  const index = buildCapabilityIndex(files)

  CACHE = {
    generatedAt: new Date().toISOString(),
    stats,
    inventory,
    files,
    index
  }

  return CACHE
}

export function getBimcomCapabilityIndex() {
  const knowledge = loadBimcomKnowledge()

  return {
    generatedAt: knowledge.generatedAt,
    stats: knowledge.stats,
    index: knowledge.index
  }
}

export function searchBimcomKnowledge(query = "", options = {}) {
  const q = String(query || "").trim().toLowerCase()
  const limit = Math.max(1, Math.min(Number(options.limit || 250), 1000))
  const knowledge = loadBimcomKnowledge()

  if (!q) {
    return {
      query: q,
      count: 0,
      results: []
    }
  }

  const results = []

  for (const [file, entries] of Object.entries(knowledge.files)) {
    const domain = getFileDomain(file)

    for (const entry of entries) {
      const haystack = `${entry.key} ${entry.value}`.toLowerCase()

      if (haystack.includes(q)) {
        results.push({
          file,
          domain,
          capabilities: classifyEntry(entry, file),
          key: entry.key,
          value: entry.value
        })
      }

      if (results.length >= limit) break
    }

    if (results.length >= limit) break
  }

  return {
    query: q,
    count: results.length,
    results
  }
}

