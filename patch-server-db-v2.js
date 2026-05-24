import fs from "fs"

const f = "./server.js"
let s = fs.readFileSync(f, "utf8")

s = s.replace(
  `listMeasurements
} from "./knowledgeDb.js"`,
  `listMeasurements,
  getKnowledgeStats,
  searchKnowledgeDbAdvanced,
  getEcuModuleByCode,
  listDtcKnowledge
} from "./knowledgeDb.js"`
)

const routes = `
app.get("/api/db/knowledge/stats", async (req, res) => {
  try {
    res.json({ ok: true, stats: await getKnowledgeStats() })
  } catch (err) {
    res.status(500).json({ ok: false, message: err.message })
  }
})

app.get("/api/db/knowledge/search-advanced", async (req, res) => {
  try {
    res.json({
      ok: true,
      ...(await searchKnowledgeDbAdvanced({
        q: req.query.q || "",
        domain: req.query.domain || "",
        capability: req.query.capability || "",
        limit: Number(req.query.limit || 50)
      }))
    })
  } catch (err) {
    res.status(500).json({ ok: false, message: err.message })
  }
})

app.get("/api/db/knowledge/ecu/:code", async (req, res) => {
  try {
    const ecu = await getEcuModuleByCode(req.params.code)
    if (!ecu) return res.status(404).json({ ok: false, message: "ECU not found" })
    res.json({ ok: true, ecu })
  } catch (err) {
    res.status(500).json({ ok: false, message: err.message })
  }
})

app.get("/api/db/knowledge/dtc", async (req, res) => {
  try {
    res.json({ ok: true, dtc: await listDtcKnowledge(Number(req.query.limit || 200)) })
  } catch (err) {
    res.status(500).json({ ok: false, message: err.message })
  }
})
`

if (!s.includes('/api/db/knowledge/stats')) {
  s = s.replace('app.get("/api/db/knowledge/search"', routes + '\napp.get("/api/db/knowledge/search"')
}

fs.writeFileSync(f, s)
