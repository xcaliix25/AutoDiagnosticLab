import fs from "fs"
import pg from "pg"

const FILES = [
  "D:/wow5.00.8R2CZECH/ac_diagnosis_module/data/VAG_PROT.blob",
  "D:/wow5.00.8R2CZECH/ac_diagnosis_module/data/lookup_dtc.data.25",
  "D:/wow5.00.8R2CZECH/ad_data_module/data/DTC.blob",
  "D:/wow5.00.8R2CZECH/ad_data_module/data/PINOUT.blob",
  "D:/wow5.00.8R2CZECH/ad_data_module/data/SG_OPERATIONS.blob"
]

const client = new pg.Client({
  host: "127.0.0.1",
  port: 55432,
  database: "autodiagnosticlab",
  user: "diagnostic",
  password: "diagnostic_dev_password"
})

function asciiText(buf) {
  return [...buf].map(b => b >= 32 && b <= 126 ? String.fromCharCode(b) : "\n").join("")
}

function componentType(code) {
  if (/^G[0-9]+$/i.test(code)) return "SENSOR"
  if (/^J[0-9]+$/i.test(code)) return "CONTROL_MODULE"
  if (/^N[0-9]+$/i.test(code)) return "ACTUATOR"
  if (/^V[0-9]+$/i.test(code)) return "MOTOR_OR_VALVE"
  if (/^E[0-9]+$/i.test(code)) return "BUTTON_OR_SWITCH"
  if (/^F[0-9]+$/i.test(code)) return "SWITCH_OR_FUSE"
  if (/^(CAN|TPMS|AWD|FWD|ABS|ESP)$/i.test(code)) return "SYSTEM"
  return "UNKNOWN"
}

function inferRelation(aType, bType, line) {
  const l = line.toLowerCase()

  if (l.includes("via can") || l.includes("can-databus") || l.includes("can bus")) {
    return "CAN_MESSAGE_DEPENDENCY"
  }

  if (aType === "SENSOR" && bType === "CONTROL_MODULE") return "SENSOR_TO_ECU"
  if (aType === "ACTUATOR" && bType === "CONTROL_MODULE") return "ACTUATOR_CONTROLLED_BY_ECU"
  if (aType === "MOTOR_OR_VALVE" && bType === "CONTROL_MODULE") return "MOTOR_CONTROLLED_BY_ECU"
  if (aType === "BUTTON_OR_SWITCH" && bType === "CONTROL_MODULE") return "SWITCH_INPUT_TO_ECU"
  if (aType === "CONTROL_MODULE" && bType === "CONTROL_MODULE") return "ECU_TO_ECU_DEPENDENCY"

  return "CO_OCCURRENCE"
}

function confidenceFor(line, relation) {
  const l = line.toLowerCase()
  let score = 0.45

  if (relation !== "CO_OCCURRENCE") score += 0.20
  if (l.includes("via can") || l.includes("can-databus") || l.includes("can bus")) score += 0.20
  if (l.includes("signal")) score += 0.10
  if (l.includes("control module")) score += 0.10
  if (l.includes("sensor")) score += 0.10
  if (l.includes("short") || l.includes("open circuit") || l.includes("timeout")) score += 0.10

  return Math.min(0.95, Number(score.toFixed(2)))
}

await client.connect()
await client.query("TRUNCATE wow_component_relation_graph")

let inserted = 0

for (const file of FILES) {
  if (!fs.existsSync(file)) continue

  const text = asciiText(fs.readFileSync(file))

  const lines = text
    .split(/\n+/)
    .map(v => v.trim())
    .filter(v => v.length >= 8)

  for (const line of lines) {
    const matches = [...line.matchAll(/\b[GFJNEV][0-9]{1,4}\b|\bCAN\b|\bTPMS\b|\bAWD\b|\bFWD\b|\bABS\b|\bESP\b/gi)]
      .map(m => m[0].toUpperCase())

    const unique = [...new Set(matches)]

    if (unique.length < 2) continue

    for (let i = 0; i < unique.length; i++) {
      for (let j = i + 1; j < unique.length; j++) {
        const a = unique[i]
        const b = unique[j]
        const aType = componentType(a)
        const bType = componentType(b)
        const relation = inferRelation(aType, bType, line)
        const confidence = confidenceFor(line, relation)

        await client.query(`
          INSERT INTO wow_component_relation_graph (
            source_file,
            line_text,
            component_a,
            component_a_type,
            component_b,
            component_b_type,
            relation_type,
            confidence
          )
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
        `, [
          file,
          line.slice(0, 1000),
          a,
          aType,
          b,
          bType,
          relation,
          confidence
        ])

        inserted++
      }
    }
  }
}

console.log("WOW_COMPONENT_RELATIONS:", inserted)

const relStats = await client.query(`
  SELECT relation_type, COUNT(*) AS relations, ROUND(AVG(confidence), 2) AS avg_confidence
  FROM wow_component_relation_graph
  GROUP BY relation_type
  ORDER BY relations DESC
`)

console.log("")
console.log("== RELATION TYPES ==")
console.table(relStats.rows)

const topComponents = await client.query(`
  SELECT component_a AS component, component_a_type AS type, COUNT(*) AS refs
  FROM wow_component_relation_graph
  GROUP BY component_a, component_a_type
  UNION ALL
  SELECT component_b AS component, component_b_type AS type, COUNT(*) AS refs
  FROM wow_component_relation_graph
  GROUP BY component_b, component_b_type
  ORDER BY refs DESC
  LIMIT 80
`)

console.log("")
console.log("== TOP GRAPH COMPONENTS ==")
console.table(topComponents.rows)

const topPairs = await client.query(`
  SELECT component_a, component_a_type, component_b, component_b_type, relation_type, COUNT(*) AS refs, ROUND(AVG(confidence), 2) AS confidence
  FROM wow_component_relation_graph
  GROUP BY component_a, component_a_type, component_b, component_b_type, relation_type
  ORDER BY refs DESC, confidence DESC
  LIMIT 120
`)

console.log("")
console.log("== TOP COMPONENT PAIRS ==")
console.table(topPairs.rows)

await client.end()
