import pg from "pg"
import { loadBimcomKnowledge } from "./bimcomKnowledge.js"

const { Client } = pg

const DB = {
  host: "127.0.0.1",
  port: 55432,
  database: "autodiagnosticlab",
  user: "diagnostic",
  password: "diagnostic_dev_password"
}

function norm(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_:-]+/gi, "_")
    .replace(/^_+|_+$/g, "")
}

function caps(entry, file) {
  const h = `${file} ${entry.key} ${entry.value}`.toLowerCase()
  const rules = {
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
  return Object.entries(rules)
    .filter(([, p]) => p.some((x) => h.includes(x)))
    .map(([k]) => k)
}

async function main() {
  console.log("[1] loading knowledge")
  const knowledge = loadBimcomKnowledge({ fresh: true })
  console.log("[2] loaded", knowledge.stats)

  const client = new Client(DB)

  console.log("[3] connecting", DB)
  await client.connect()
  console.log("[4] connected")

  const batchCode = "bimcom-pg-import-" + new Date().toISOString()

  try {
    await client.query("BEGIN")
    console.log("[5] transaction started")

    await client.query(`
      INSERT INTO diagnostic_sources (code, name, source_type, description)
      VALUES ($1, $2, $3, $4)
      ON CONFLICT (code) DO NOTHING
    `, ["BIMCOM", "BimCOM / SECONS dataset", "vendor_dataset", "Imported BimCOM knowledge, labels and capability metadata"])

    const sourceRes = await client.query(`SELECT id FROM diagnostic_sources WHERE code = $1`, ["BIMCOM"])
    const sourceId = sourceRes.rows[0].id

    const batchRes = await client.query(`
      INSERT INTO source_import_batches (source_id, batch_code, stats)
      VALUES ($1, $2, $3)
      RETURNING id
    `, [sourceId, batchCode, knowledge.stats])

    const batchId = batchRes.rows[0].id
    console.log("[6] source/batch", { sourceId, batchId, batchCode })

    await client.query(`DELETE FROM knowledge_entries WHERE source_id = $1`, [sourceId])
    await client.query(`DELETE FROM measurement_definitions WHERE source_id = $1`, [sourceId])
    await client.query(`DELETE FROM ecu_capabilities WHERE source_id = $1`, [sourceId])
    await client.query(`DELETE FROM ecu_modules WHERE source_id = $1`, [sourceId])
    await client.query(`DELETE FROM dtc_codes WHERE source_id = $1`, [sourceId])
    console.log("[7] old BIMCOM data cleared")

    let knowledgeCount = 0
    let ecuCount = 0
    let measurementCount = 0
    let capabilityCount = 0

    const insertKnowledge = async (row) => {
      await client.query(`
        INSERT INTO knowledge_entries
          (source_id, batch_id, source_file, domain, capability_types, entry_key, entry_value, normalized_key, raw)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
        ON CONFLICT (source_id, source_file, entry_key, entry_value) DO NOTHING
      `, row)
    }

    for (const item of knowledge.inventory) {
      if (item.extension !== ".lng") {
        await insertKnowledge([sourceId, batchId, item.name, item.domain, [], "__file_metadata__", item.kind, norm(item.name), item])
        knowledgeCount++
      }
    }

    console.log("[8] metadata imported", knowledgeCount)

    for (const [file, entries] of Object.entries(knowledge.files)) {
      const domain = knowledge.index.byFile[file]?.domain || "general"
      console.log("[file]", file, entries.length, domain)

      for (const entry of entries) {
        const capabilityTypes = caps(entry, file)
        const raw = { file, key: entry.key, value: entry.value, domain, capabilityTypes }

        await insertKnowledge([sourceId, batchId, file, domain, capabilityTypes, entry.key, entry.value, norm(entry.key), raw])
        knowledgeCount++

        if (domain === "ecu-types" && entry.key && entry.value) {
          const parts = String(entry.value).split("|")
          await client.query(`
            INSERT INTO ecu_modules (source_id, code, name, description, raw)
            VALUES ($1,$2,$3,$4,$5)
            ON CONFLICT (source_id, code) DO UPDATE SET
              name = EXCLUDED.name,
              description = EXCLUDED.description,
              raw = EXCLUDED.raw
          `, [sourceId, entry.key, parts[0] || entry.key, parts.slice(1).join(" | ") || entry.value, raw])
          ecuCount++
        }

        if (domain === "measurements" && entry.key) {
          await client.query(`
            INSERT INTO measurement_definitions (source_id, measurement_key, label, category, raw)
            VALUES ($1,$2,$3,$4,$5)
            ON CONFLICT (source_id, measurement_key) DO UPDATE SET
              label = EXCLUDED.label,
              raw = EXCLUDED.raw
          `, [sourceId, entry.key, entry.value, "bimcom", raw])
          measurementCount++
        }

        for (const cap of capabilityTypes) {
          await client.query(`
            INSERT INTO ecu_capabilities (source_id, capability_type, capability_key, label, safety_level, raw)
            VALUES ($1,$2,$3,$4,$5,$6)
            ON CONFLICT (source_id, capability_type, capability_key) DO UPDATE SET
              label = EXCLUDED.label,
              raw = EXCLUDED.raw
          `, [sourceId, cap, entry.key, entry.value, "knowledge_only", raw])
          capabilityCount++
        }

        if (knowledgeCount % 1000 === 0) {
          console.log("[progress]", { knowledgeCount, ecuCount, measurementCount, capabilityCount })
        }
      }
    }

    await client.query("COMMIT")

    console.log("[DONE]", JSON.stringify({
      ok: true,
      batchCode,
      knowledgeCount,
      ecuCount,
      measurementCount,
      capabilityCount
    }, null, 2))
  } catch (err) {
    console.error("[FAIL]", err)
    try { await client.query("ROLLBACK") } catch {}
    process.exitCode = 1
  } finally {
    await client.end()
    console.log("[END]")
  }
}

main().catch((err) => {
  console.error("[FATAL]", err)
  process.exitCode = 1
})
