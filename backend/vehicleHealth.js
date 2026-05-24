import { analyzeDtc } from "./dtcAnalysis.js"

function severityPenalty(level) {
  if (level === "high") return 35
  if (level === "medium") return 18
  if (level === "low") return 8
  return 3
}

export function analyzeVehicleHealth(faults = []) {
  const analyzed = faults.map((fault) => {
    return analyzeDtc(fault)
  })

  let score = 100

  for (const item of analyzed) {
    score -= severityPenalty(item.severity)
  }

  if (score < 0) score = 0

  const criticalFaults = analyzed.filter(
    (x) => x.severity === "high"
  ).length

  const warnings = analyzed.filter(
    (x) => x.severity === "medium"
  ).length

  const info = analyzed.filter(
    (x) => x.severity === "low"
  ).length

  return {
    ok: true,

    vehicleHealth: {
      score,
      status:
        score >= 80
          ? "healthy"
          : score >= 50
          ? "warning"
          : "critical",

      safeToDrive: criticalFaults === 0
    },

    summary: {
      totalFaults: analyzed.length,
      criticalFaults,
      warnings,
      info
    },

    systems: analyzed.map((item) => ({
      ecu: item.input.ecu,
      code: item.input.code,
      severity: item.severity,
      system: item.system,
      riskScore: item.riskScore
    })),

    recommendations: analyzed.flatMap(
      (item) => item.recommendations || []
    )
  }
}
