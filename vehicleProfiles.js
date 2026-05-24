import { listScanSessions } from "./scanSessions.js"

export function getVehicleProfile(vin = "") {
  const targetVin = String(vin || "").trim()

  const scans = listScanSessions()
    .filter((scan) => scan.vin === targetVin)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))

  if (!scans.length) {
    return null
  }

  const latest = scans[0]

  const faultCounts = {}

  for (const scan of scans) {
    for (const fault of scan.faults || []) {
      const key = `${fault.code || "UNKNOWN"}|${fault.ecu || "UNKNOWN"}`
      faultCounts[key] = (faultCounts[key] || 0) + 1
    }
  }

  const repeatedFaults = Object.entries(faultCounts)
    .filter(([, count]) => count > 1)
    .map(([key, count]) => {
      const [code, ecu] = key.split("|")

      return {
        code,
        ecu,
        count
      }
    })

  const healthTimeline = scans
    .slice()
    .reverse()
    .map((scan) => ({
      scanId: scan.id,
      createdAt: scan.createdAt,
      score: scan.health?.vehicleHealth?.score ?? null,
      status: scan.health?.vehicleHealth?.status ?? "unknown",
      safeToDrive: scan.health?.vehicleHealth?.safeToDrive ?? null
    }))

  return {
    vin: targetVin,
    vehicle: latest.vehicle,
    latestScan: latest,
    stats: {
      totalScans: scans.length,
      repeatedFaults: repeatedFaults.length,
      latestScore: latest.health?.vehicleHealth?.score ?? null,
      latestStatus: latest.health?.vehicleHealth?.status ?? "unknown",
      safeToDrive: latest.health?.vehicleHealth?.safeToDrive ?? null
    },
    repeatedFaults,
    healthTimeline
  }
}
