import fs from "fs"
import path from "path"
import { analyzeVehicleHealth } from "./vehicleHealth.js"

const DATA_DIR = path.resolve("./data")
const SCANS_FILE = path.join(DATA_DIR, "scan-sessions.json")

function ensureStore() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true })
  if (!fs.existsSync(SCANS_FILE)) fs.writeFileSync(SCANS_FILE, "[]", "utf8")
}

function readScans() {
  ensureStore()
  return JSON.parse(fs.readFileSync(SCANS_FILE, "utf8"))
}

function writeScans(scans) {
  ensureStore()
  fs.writeFileSync(SCANS_FILE, JSON.stringify(scans, null, 2), "utf8")
}

export function createScanSession(payload = {}) {
  if (payload.source !== "BimCOM") {
    throw new Error("Only real BimCOM scan source is allowed")
  }

  if (!payload.rawSource) {
    throw new Error("Missing rawSource from diagnostic import")
  }

  const scans = readScans()
  const faults = Array.isArray(payload.faults) ? payload.faults : []
  const health = analyzeVehicleHealth(faults)

  const session = {
    id: `scan_${Date.now()}`,
    createdAt: new Date().toISOString(),
    source: "BimCOM",
    rawSource: payload.rawSource,
    vin: payload.vin || null,
    vehicle: payload.vehicle || null,
    faults,
    health
  }

  scans.unshift(session)
  writeScans(scans)

  return session
}

export function listScanSessions() {
  return readScans()
}

export function getScanSession(id) {
  return readScans().find((scan) => scan.id === id) || null
}
