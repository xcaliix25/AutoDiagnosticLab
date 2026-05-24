import fs from "fs"
import path from "path"
import { loadBimcomKnowledge } from "./bimcomKnowledge.js"

const OUT = path.resolve("./data/bimcom-import.sql")

function sqlText(value) {
  return "'" + String(value ?? "").replaceAll("'", "''") + "'"
}

function sqlJson(value) {
  return sqlText(JSON.stringify(value ?? {})) + "::jsonb"
}

function sqlTextArray(values = []) {
  if (!Array.isArray(values) || values.length === 0) return "'{}'::text[]"
  return "ARRAY[" + values.map(sqlText).join(",") + "]::text[]"
}

function normalizedKey(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_:-]+/gi, "_")
    .replace(/^_+|_+$/g, "")
}

const knowledge = loadBimcomKnowledge({ fresh: true })
const batchCode = "bimcom-import-" + new Date().toISOString().replace(/[:.]/g, "-")

const lines = []

lines.push("BEGIN;")
lines.push(`
INSERT INTO diagnostic_sources (code, name, source_type, description)
VALUES ('BIMCOM', 'BimCOM / SECONS dataset', 'vendor_dataset', 'Imported BimCOM knowledge, labels and capability metadata')
ON CONFLICT (code) DO NOTHING;
`)

lines.push(`
WITH src AS (
  SELECT id FROM diagnostic_sources WHERE code = 'BIMCOM'
)
INSERT INTO source_import_batches (source_id, batch_code, stats)
SELECT id, ${sqlText(batchCode)}, ${sqlJson(knowledge.stats)}
FROM src
ON CONFLICT (source_id, batch_code) DO NOTHING;
`)

lines.push(`
DELETE FROM knowledge_entries
WHERE source_id = (SELECT id FROM diagnostic_sources WHERE code = 'BIMCOM');

DELETE FROM measurement_definitions
WHERE source_id = (SELECT id FROM diagnostic_sources WHERE code = 'BIMCOM');

DELETE FROM ecu_capabilities
WHERE source_id = (SELECT id FROM diagnostic_sources WHERE code = 'BIMCOM');

DELETE FROM ecu_modules
WHERE source_id = (SELECT id FROM diagnostic_sources WHERE code = 'BIMCOM');

DELETE FROM dtc_codes
WHERE source_id = (SELECT id FROM diagnostic_sources WHERE code = 'BIMCOM');
`)

for (const item of knowledge.inventory) {
  if (item.extension !== ".lng") {
    lines.push(`
INSERT INTO knowledge_entries (
  source_id, batch_id, source_file, domain, capability_types, entry_key, entry_value, normalized_key, raw
)
SELECT
  s.id,
  b.id,
  ${sqlText(item.name)},
  ${sqlText(item.domain)},
  '{}'::text[],
  '__file_metadata__',
  ${sqlText(item.kind)},
  ${sqlText(normalizedKey(item.name))},
  ${sqlJson(item)}
FROM diagnostic_sources s
JOIN source_import_batches b ON b.source_id = s.id AND b.batch_code = ${sqlText(batchCode)}
WHERE s.code = 'BIMCOM'
ON CONFLICT (source_id, source_file, entry_key, entry_value) DO NOTHING;
`)
  }
}

for (const [file, entries] of Object.entries(knowledge.files)) {
  const meta = knowledge.index.byFile[file]
  const domain = meta?.domain || "general"

  for (const entry of entries) {
    const capabilityTypes = []
    const haystack = `${file} ${entry.key} ${entry.value}`.toLowerCase()

    for (const [type, cap] of Object.entries(knowledge.index.capabilities)) {
      if (cap.samples.some((s) => s.file === file && s.key === entry.key && s.value === entry.value)) {
        capabilityTypes.push(type)
      }
    }

    // fallback classification for entries beyond sample limits
    const fallbackRules = {
      coding: ["coding", "programming", "codage", "codierung", "kódování"],
      configuration: ["configuration", "konfigurace", "konfiguration"],
      actuator: ["actuator", "activation", "aktivace", "stellglied"],
      immobilizer: ["immo", "immobilizer", "ews", "cas", "car access", "key"],
      injector_coding: ["injector", "inject", "vstřik", "injektor"],
      service_reset: ["service", "cbs", "oil", "reset"],
      calibration: ["calibration", "calib", "kalibrace", "steering angle"],
      adaptation: ["adaptation", "adaption", "adapt", "egr", "dpf"],
      security: ["security", "access denied", "ecu locked", "locked"],
      vin: ["vin"],
      dtc: ["dtc", "fault", "trouble code"],
      measurement: ["meas", "actual", "sensor", "voltage", "temperature", "pressure"]
    }

    for (const [type, patterns] of Object.entries(fallbackRules)) {
      if (patterns.some((p) => haystack.includes(p)) && !capabilityTypes.includes(type)) {
        capabilityTypes.push(type)
      }
    }

    const raw = {
      file,
      key: entry.key,
      value: entry.value,
      domain,
      capabilityTypes
    }

    lines.push(`
INSERT INTO knowledge_entries (
  source_id, batch_id, source_file, domain, capability_types, entry_key, entry_value, normalized_key, raw
)
SELECT
  s.id,
  b.id,
  ${sqlText(file)},
  ${sqlText(domain)},
  ${sqlTextArray(capabilityTypes)},
  ${sqlText(entry.key)},
  ${sqlText(entry.value)},
  ${sqlText(normalizedKey(entry.key))},
  ${sqlJson(raw)}
FROM diagnostic_sources s
JOIN source_import_batches b ON b.source_id = s.id AND b.batch_code = ${sqlText(batchCode)}
WHERE s.code = 'BIMCOM'
ON CONFLICT (source_id, source_file, entry_key, entry_value) DO NOTHING;
`)

    if (domain === "ecu-types" && entry.key && entry.value) {
      const parts = String(entry.value).split("|")
      lines.push(`
INSERT INTO ecu_modules (source_id, code, name, description, raw)
SELECT
  s.id,
  ${sqlText(entry.key)},
  ${sqlText(parts[0] || entry.key)},
  ${sqlText(parts.slice(1).join(" | ") || entry.value)},
  ${sqlJson(raw)}
FROM diagnostic_sources s
WHERE s.code = 'BIMCOM'
ON CONFLICT (source_id, code) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  raw = EXCLUDED.raw;
`)
    }

    if (domain === "measurements") {
      lines.push(`
INSERT INTO measurement_definitions (source_id, measurement_key, label, category, raw)
SELECT
  s.id,
  ${sqlText(entry.key)},
  ${sqlText(entry.value)},
  ${sqlText("bimcom")},
  ${sqlJson(raw)}
FROM diagnostic_sources s
WHERE s.code = 'BIMCOM'
ON CONFLICT (source_id, measurement_key) DO UPDATE SET
  label = EXCLUDED.label,
  raw = EXCLUDED.raw;
`)
    }

    for (const capType of capabilityTypes) {
      lines.push(`
INSERT INTO ecu_capabilities (source_id, capability_type, capability_key, label, safety_level, raw)
SELECT
  s.id,
  ${sqlText(capType)},
  ${sqlText(entry.key)},
  ${sqlText(entry.value)},
  'knowledge_only',
  ${sqlJson(raw)}
FROM diagnostic_sources s
WHERE s.code = 'BIMCOM'
ON CONFLICT (source_id, capability_type, capability_key) DO UPDATE SET
  label = EXCLUDED.label,
  raw = EXCLUDED.raw;
`)
    }
  }
}

lines.push("COMMIT;")

fs.writeFileSync(OUT, lines.join("\n"), "utf8")

console.log("SQL:", OUT)
console.log("batch:", batchCode)
console.log("files:", knowledge.stats.totalFiles)
console.log("entries:", knowledge.stats.totalEntries)
