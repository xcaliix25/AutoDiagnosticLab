import express from "express"

import {
  getRealDashboard,
  getRealLiveData,
  getRealScanStatus,
  listRealDtcs,
  listRealEcus,
  listRealMeasurements,
  listRealVehicles,
  listVehicleBrands,
  listVehicleModels,
  getRealEcuDetail,
  startRealScan,
} from "../services/realDiagnosticDataService.js"

const router = express.Router()

router.get("/health", async (_req, res) => {
  res.json({
    ok: true,
    service: "booster-diagnostics",
    status: "online",
    mode: "real-data",
    timestamp: new Date().toISOString(),
  })
})

router.get("/dashboard", async (_req, res) => {
  try {
    res.json({
      ok: true,
      data: await getRealDashboard(),
    })
  } catch (err) {
    res.status(500).json({ ok: false, message: err.message })
  }
})

router.get("/vehicles/brands", async (_req, res) => {
  try {
    res.json({
      ok: true,
      data: await listVehicleBrands(),
    })
  } catch (err) {
    res.status(500).json({ ok: false, message: err.message })
  }
})

router.get("/vehicles/models", async (req, res) => {
  try {
    res.json({
      ok: true,
      data: await listVehicleModels({
        brand: req.query.brand || "",
        q: req.query.q || "",
        limit: req.query.limit || 500,
      }),
    })
  } catch (err) {
    res.status(500).json({ ok: false, message: err.message })
  }
})

router.get("/vehicles", async (req, res) => {
  try {
    res.json({
      ok: true,
      data: await listRealVehicles({
        limit: req.query.limit || 100,
        brand: req.query.brand || "",
        q: req.query.q || "",
      }),
    })
  } catch (err) {
    res.status(500).json({ ok: false, message: err.message })
  }
})

router.get("/ecu", async (req, res) => {
  try {
    res.json({
      ok: true,
      data: await listRealEcus(Number(req.query.limit || 200)),
    })
  } catch (err) {
    res.status(500).json({ ok: false, message: err.message })
  }
})


router.get("/ecu/:ecuKey", async (req, res) => {
  try {
    res.json({
      ok: true,
      data: await getRealEcuDetail(req.params.ecuKey),
    })
  } catch (err) {
    res.status(500).json({
      ok: false,
      message: err.message,
    })
  }
})
router.get("/dtc", async (req, res) => {
  try {
    res.json({
      ok: true,
      data: await listRealDtcs(Number(req.query.limit || 200)),
    })
  } catch (err) {
    res.status(500).json({ ok: false, message: err.message })
  }
})

router.get("/measurements", async (req, res) => {
  try {
    res.json({
      ok: true,
      data: await listRealMeasurements(Number(req.query.limit || 200)),
    })
  } catch (err) {
    res.status(500).json({ ok: false, message: err.message })
  }
})

router.get("/live-data", async (_req, res) => {
  res.json({
    ok: true,
    data: await getRealLiveData(),
  })
})

router.get("/scan/status", async (_req, res) => {
  res.json({
    ok: true,
    data: await getRealScanStatus(),
  })
})

router.post("/scan/start", async (_req, res) => {
  res.json({
    ok: true,
    data: await startRealScan(),
  })
})

export default router


