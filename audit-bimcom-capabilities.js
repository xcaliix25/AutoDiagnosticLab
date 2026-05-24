import fs from "fs"
import path from "path"
import { loadBimcomKnowledge } from "./bimcomKnowledge.js"

const knowledge = loadBimcomKnowledge()

const groups = {
  ecuDefinitions: [],
  measurements: [],
  freezeFrame: [],
  identification: [],
  actuators: [],
  configuration: [],
  coding: [],
  dtcText: [],
  serviceReset: [],
  unknown: []
}

for (const [file, entries] of Object.entries(knowledge.files)) {
  const lower = file.toLowerCase()

  const item = {
    file,
    entries: entries.length,
    sample: entries.slice(0, 5)
  }

  if (lower.includes("ecutype")) groups.ecuDefinitions.push(item)
  else if (lower.includes("measvals")) groups.measurements.push(item)
  else if (lower.includes("freezeframe")) groups.freezeFrame.push(item)
  else if (lower.includes("identification")) groups.identification.push(item)
  else if (lower.includes("actuator")) groups.actuators.push(item)
  else if (lower.includes("configuration")) groups.configuration.push(item)
  else if (lower.includes("simplecoding")) groups.coding.push(item)
  else if (lower.includes("didi") || lower.includes("dtc")) groups.dtcText.push(item)
  else if (lower.includes("service") || lower.includes("reset")) groups.serviceReset.push(item)
  else groups.unknown.push(item)
}

const report = {
  generatedAt: new Date().toISOString(),
  totals: knowledge.stats,
  groups
}

fs.writeFileSync(
  "./data/bimcom-capability-audit.json",
  JSON.stringify(report, null, 2),
  "utf8"
)

console.log("== BIMCOM CAPABILITY AUDIT ==")
console.log("TOTAL FILES:", knowledge.stats.totalFiles)
console.log("TOTAL ENTRIES:", knowledge.stats.totalEntries)

for (const [name, items] of Object.entries(groups)) {
  const count = items.reduce((sum, x) => sum + x.entries, 0)
  console.log(name + ":", items.length + " files / " + count + " entries")
}

console.log("REPORT: backend/data/bimcom-capability-audit.json")
