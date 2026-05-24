import fs from "fs"

const file = "./server.js"
let s = fs.readFileSync(file, "utf8")

if (!s.includes('from "./knowledgeDb.js"')) {
  s = s.replace(
    'import { listDiagnosticSources } from "./diagnosticSources.js"',
    `import { listDiagnosticSources } from "./diagnosticSources.js"

import {
  searchKnowledgeDb,
  listCapabilities,
  listEcuModules,
  listMeasurements
} from "./knowledgeDb.js"`
  )
}

const routes = `
app.get("/api/db/knowledge/search", async (req, res) => {
  try {
    const result = await searchKnowledgeDb(req.query.q || "", Number(req.query.limit || 50))
    res.json({ ok: true, ...result })
  } catch (err) {
    res.status(500).json({ ok: false, message: err.message })
  }
})

app.get("/api/db/knowledge/capabilities", async (req, res) => {
  try {
    res.json({ ok: true, capabilities: await listCapabilities(Number(req.query.limit || 200)) })
  } catch (err) {
    res.status(500).json({ ok: false, message: err.message })
  }
})

app.get("/api/db/knowledge/ecu", async (req, res) => {
  try {
    res.json({ ok: true, ecu: await listEcuModules(Number(req.query.limit || 200)) })
  } catch (err) {
    res.status(500).json({ ok: false, message: err.message })
  }
})

app.get("/api/db/knowledge/measurements", async (req, res) => {
  try {
    res.json({ ok: true, measurements: await listMeasurements(Number(req.query.limit || 200)) })
  } catch (err) {
    res.status(500).json({ ok: false, message: err.message })
  }
})
`

if (!s.includes('/api/db/knowledge/search')) {
  s = s.replace('app.post("/api/dtc/analyze"', routes + '\napp.post("/api/dtc/analyze"')
}

fs.writeFileSync(file, s)
