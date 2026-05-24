import fs from "fs"
import path from "path"
import { loadBimcomKnowledge } from "./bimcomKnowledge.js"

const outDir = path.resolve("./data/cache")

if (!fs.existsSync(outDir)) {
  fs.mkdirSync(outDir, { recursive: true })
}

const knowledge = loadBimcomKnowledge()

for (const [file, entries] of Object.entries(knowledge.files)) {

  const safe = file
    .replaceAll("/", "__")
    .replace(".lng", ".json")

  fs.writeFileSync(
    path.join(outDir, safe),
    JSON.stringify(entries, null, 2),
    "utf8"
  )
}

console.log("")
console.log("== CACHE COMPLETE ==")
console.log("FILES:", Object.keys(knowledge.files).length)
console.log("ENTRIES:", knowledge.stats.totalEntries)
console.log("CACHE:", outDir)
console.log("")
