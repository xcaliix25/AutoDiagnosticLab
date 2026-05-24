import express from "express"
import diagnosticsRoutes from "./routes/diagnosticsRoutes.js"
import cors from "cors"
import dotenv from "dotenv"

import {
  loadBimcomKnowledge,
  searchBimcomKnowledge
} from "./bimcomKnowledge.js"

import { analyzeDtc } from "./dtcAnalysis.js"
import { analyzeVehicleHealth } from "./vehicleHealth.js"

import {
  createScanSession,
  listScanSessions,
  getScanSession
} from "./scanSessions.js"

import { getVehicleProfile } from "./vehicleProfiles.js"
import { listDiagnosticSources } from "./diagnosticSources.js"

import {
  searchKnowledgeDb,
  listCapabilities,
  listEcuModules,
  listMeasurements,
  getKnowledgeStats,
  searchKnowledgeDbAdvanced,
  getEcuModuleByCode,
  listDtcKnowledge,
  listEngineEntities,
  getEngineEntityGraph,
  listEngineDependencies
} from "./knowledgeDb.js"

dotenv.config()

const app = express()
const PORT = process.env.PORT || 4100

app.use(cors())
app.use(express.json())

app.use("/api/diagnostics", diagnosticsRoutes)

app.get("/api/sources", (req, res) => {
  res.json({
    ok: true,
    sources: listDiagnosticSources()
  })
})

app.get("/api/health", (req, res) => {
  res.json({
    ok: true,
    app: "Auto Diagnostic Lab"
  })
})

app.get("/api/bimcom/knowledge", (req, res) => {
  const knowledge = loadBimcomKnowledge()

  res.json({
    ok: true,
    stats: knowledge.stats,
    fileNames: Object.keys(knowledge.files)
  })
})

app.get("/api/bimcom/inventory", (req, res) => {
  const knowledge = loadBimcomKnowledge()

  res.json({
    ok: true,
    inventory: knowledge.inventory
  })
})

app.get("/api/bimcom/files", (req, res) => {
  const knowledge = loadBimcomKnowledge()

  res.json({
    ok: true,
    files: knowledge.inventory
  })
})

app.get("/api/bimcom/search", (req, res) => {
  const result = searchBimcomKnowledge(req.query.q || "")

  res.json({
    ok: true,
    ...result
  })
})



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

app.get("/api/db/engine/dependencies", async (req, res) => {
  try {
    res.json({ ok: true, type: req.query.type || "", dependencies: await listEngineDependencies(req.query.type || "", Number(req.query.limit || 300)) })
  } catch (err) {
    res.status(500).json({ ok: false, message: err.message })
  }
})

app.get("/api/db/engine/entities", async (req, res) => {
  try {
    res.json({ ok: true, entities: await listEngineEntities() })
  } catch (err) {
    res.status(500).json({ ok: false, message: err.message })
  }
})

app.get("/api/db/engine/entities/:entityKey", async (req, res) => {
  try {
    res.json({ ok: true, entityKey: req.params.entityKey, graph: await getEngineEntityGraph(req.params.entityKey, Number(req.query.limit || 500)) })
  } catch (err) {
    res.status(500).json({ ok: false, message: err.message })
  }
})

app.post("/api/dtc/analyze", (req, res) => {
  res.json(analyzeDtc(req.body))
})

app.post("/api/vehicle/health", (req, res) => {
  const faults = Array.isArray(req.body)
    ? req.body
    : req.body.faults || []

  res.json(analyzeVehicleHealth(faults))
})

app.get("/api/vehicle/:vin", (req, res) => {
  const profile = getVehicleProfile(req.params.vin)

  if (!profile) {
    return res.status(404).json({
      ok: false,
      message: "Vehicle profile not found"
    })
  }

  res.json({
    ok: true,
    profile
  })
})

app.post("/api/scan/start", (req, res) => {
  try {
    res.status(201).json({
      ok: true,
      scan: createScanSession(req.body)
    })
  } catch (err) {
    res.status(400).json({
      ok: false,
      message: err.message
    })
  }
})

app.get("/api/scan/history", (req, res) => {
  res.json({
    ok: true,
    scans: listScanSessions()
  })
})

app.get("/api/scan/:id", (req, res) => {
  const scan = getScanSession(req.params.id)

  if (!scan) {
    return res.status(404).json({
      ok: false,
      message: "Scan session not found"
    })
  }

  res.json({
    ok: true,
    scan
  })
})

app.listen(PORT, () => {
  console.log(`API běží na http://localhost:${PORT}`)
})








