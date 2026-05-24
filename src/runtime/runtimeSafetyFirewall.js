import pg from "pg"

const pool = new pg.Pool({
  host: process.env.PGHOST || "127.0.0.1",
  port: Number(process.env.PGPORT || 55432),
  database: process.env.PGDATABASE || "autodiagnosticlab",
  user: process.env.PGUSER || "diagnostic",
  password: "diagnostic_dev_password",
  max: 10
})

const HARD_BLOCK_DOMAINS = [
  "safety"
]

const HARD_BLOCK_TERMS = [
  "squib",
  "pretensioner",
  "airbag",
  "pyro",
  "seatbelt",
  "restraint"
]

const UNSAFE_UDS_SERVICES = [
  "0x2E",
  "0x31",
  "0x34",
  "0x36",
  "0x37"
]

function containsBlockedTerm(text) {
  const lower = String(text || "").toLowerCase()

  return HARD_BLOCK_TERMS.some(term =>
    lower.includes(term)
  )
}

export async function evaluateRuntimeSafety(payload) {
  const client = await pool.connect()

  try {
    const ontology = await client.query(
      `
      SELECT
        display_name,
        diagnostic_domain,
        safety_level,
        severity
      FROM telemetry_measurement_ontology
      WHERE canonical_key = $1
      LIMIT 1
      `,
      [
        payload.canonical_key
      ]
    )

    const uds = await client.query(
      `
      SELECT
        service_code,
        service_name,
        readonly_safe,
        risk_level
      FROM ecu_service_profiles
      WHERE service_code = $1
      LIMIT 1
      `,
      [
        payload.service_code
      ]
    )

    const ontologyRow =
      ontology.rows[0] || null

    const udsRow =
      uds.rows[0] || null

    const blockedReasons = []

    if (
      ontologyRow &&
      HARD_BLOCK_DOMAINS.includes(
        ontologyRow.diagnostic_domain
      )
    ) {
      blockedReasons.push(
        "CRITICAL_DOMAIN_BLOCK"
      )
    }

    if (
      ontologyRow &&
      containsBlockedTerm(
        ontologyRow.display_name
      )
    ) {
      blockedReasons.push(
        "PYROTECHNIC_SYSTEM_BLOCK"
      )
    }

    if (
      udsRow &&
      UNSAFE_UDS_SERVICES.includes(
        udsRow.service_code
      )
    ) {
      blockedReasons.push(
        "UNSAFE_UDS_SERVICE"
      )
    }

    if (
      udsRow &&
      udsRow.readonly_safe === false
    ) {
      blockedReasons.push(
        "READONLY_POLICY_BLOCK"
      )
    }

    return {
      ok: blockedReasons.length === 0,

      blocked: blockedReasons.length > 0,

      reasons: blockedReasons,

      ontology: ontologyRow,
      uds_service: udsRow
    }
  }
  finally {
    client.release()
  }
}

async function demo() {
  const safe = await evaluateRuntimeSafety({
    canonical_key: "boost",
    service_code: "0x22"
  })

  console.log("")
  console.log("SAFE:")
  console.dir(safe, { depth: null })

  const blocked = await evaluateRuntimeSafety({
    canonical_key:
      "airbag_driver_stage_1",
    service_code: "0x2E"
  })

  console.log("")
  console.log("BLOCKED:")
  console.dir(blocked, { depth: null })

  await pool.end()
}

if (process.argv.includes("--demo")) {
  demo().catch(async (err) => {
    console.error("[FAIL]", err)

    try {
      await pool.end()
    } catch {}

    process.exitCode = 1
  })
}
