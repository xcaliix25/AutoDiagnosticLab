const rules = [
  {
    match: ["2A87", "VANOS"],
    severity: "high",
    system: "Engine timing / VANOS",
    riskScore: 87,
    description:
      "Exhaust VANOS mechanism failure or timing issue.",
    possibleCauses: [
      "Vadný VANOS solenoid",
      "Nízký tlak oleje",
      "Zanesený olejový systém",
      "Problém s časováním motoru"
    ],
    recommendations: [
      "Zkontrolovat tlak oleje",
      "Otestovat VANOS solenoid",
      "Provést diagnostiku časování",
      "Nezatěžovat motor při vyšších otáčkách"
    ]
  },

  {
    match: ["ABS", "pressure"],
    severity: "medium",
    system: "ABS / DSC braking",
    riskScore: 62,
    description:
      "Brake pressure plausibility issue detected.",
    possibleCauses: [
      "Vadný tlakový snímač",
      "Nízká hladina kapaliny",
      "ABS modul",
      "Elektrický problém"
    ],
    recommendations: [
      "Zkontrolovat brzdovou kapalinu",
      "Otestovat ABS snímače",
      "Provést brake pressure calibration"
    ]
  },

  {
    match: ["battery", "voltage"],
    severity: "medium",
    system: "Power management",
    riskScore: 58,
    description:
      "Battery voltage or charging instability.",
    possibleCauses: [
      "Slabá baterie",
      "Alternátor",
      "IBS senzor",
      "Špatné uzemnění"
    ],
    recommendations: [
      "Změřit napětí baterie",
      "Otestovat alternátor",
      "Prověřit IBS senzor"
    ]
  }
]

export function analyzeDtc(payload = {}) {
  const code = String(payload.code || "").toUpperCase()
  const ecu = String(payload.ecu || "")
  const text = `${code} ${ecu}`.toLowerCase()

  for (const rule of rules) {
    const matched = rule.match.some((m) =>
      text.includes(String(m).toLowerCase())
    )

    if (matched) {
      return {
        ok: true,
        input: payload,
        severity: rule.severity,
        system: rule.system,
        riskScore: rule.riskScore,
        description: rule.description,
        possibleCauses: rule.possibleCauses,
        recommendations: rule.recommendations
      }
    }
  }

  return {
    ok: true,
    input: payload,
    severity: "unknown",
    system: "Unknown system",
    riskScore: 20,
    description: "No advanced rule matched.",
    possibleCauses: [
      "Unknown fault",
      "Need deeper diagnostics"
    ],
    recommendations: [
      "Perform full diagnostic scan",
      "Check freeze frame data"
    ]
  }
}
