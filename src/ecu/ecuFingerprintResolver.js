import pg from "pg"

const client = new pg.Client({
  host: process.env.PGHOST || "127.0.0.1",
  port: Number(process.env.PGPORT || 55432),
  database: process.env.PGDATABASE || "autodiagnosticlab",
  user: process.env.PGUSER || "diagnostic",
  password: process.env.PGPASSWORD || "diagnostic_dev_password"
})

function normalize(v) {
  return String(v || "").trim().toUpperCase()
}

export async function resolveEcuFingerprint(payload) {
  await client.connect()

  const protocol = normalize(payload.protocol)
  const ecuCode = normalize(payload.ecu_code)

  const query = await client.query(
    `
    SELECT
      s.signature_key,
      s.protocol,
      s.transport,
      s.security_profile,

      v.ecu_code,
      v.variant_key,
      v.display_name,
      v.vendor,

      p.default_read_only,
      p.requires_security_access

    FROM ecu_identification_signatures s

    JOIN ecu_variants v
      ON v.id = s.ecu_variant_id

    LEFT JOIN ecu_protocol_profiles p
      ON p.ecu_variant_id = v.id

    WHERE v.ecu_code = $1
    `,
    [ecuCode]
  )

  const candidates = query.rows.map((row) => {
    let score = 0.50

    if (normalize(row.protocol) === protocol) {
      score += 0.30
    }

    return {
      ...row,
      resolver_score: Number(score.toFixed(2))
    }
  })

  candidates.sort((a, b) => b.resolver_score - a.resolver_score)

  await client.end()

  return {
    input: payload,
    best_match: candidates[0] || null,
    candidates
  }
}

async function demo() {
  const result = await resolveEcuFingerprint({
    ecu_code: "CAS",
    protocol: "CAN"
  })

  console.dir(result, { depth: null })
}

if (process.argv.includes("--demo")) {
  demo().catch((err) => {
    console.error("[FAIL]", err)
    process.exitCode = 1
  })
}
