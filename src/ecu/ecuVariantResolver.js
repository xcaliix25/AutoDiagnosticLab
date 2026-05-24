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

export async function resolveEcuVariants(scanSession) {
  await client.connect()

  const profile = scanSession.vehicle_profile || {}
  const detected = scanSession.detected_ecus || []

  const results = []

  for (const ecuCodeRaw of detected) {
    const ecuCode = normalize(ecuCodeRaw)

    const query = await client.query(
      `
      SELECT
        v.id,
        v.ecu_code,
        v.variant_key,
        v.vendor,
        v.family,
        v.display_name,
        v.confidence,
        p.protocol,
        p.transport,
        p.requires_security_access,
        p.default_read_only,
        f.make_key,
        f.platform_code,
        f.engine_code,
        f.vehicle_domain
      FROM ecu_variants v
      LEFT JOIN ecu_protocol_profiles p
        ON p.ecu_variant_id = v.id
      LEFT JOIN ecu_variant_fitments f
        ON f.ecu_variant_id = v.id
      WHERE v.ecu_code = $1
      ORDER BY v.confidence DESC
      LIMIT 10
      `,
      [ecuCode]
    )

    const candidates = query.rows.map((row) => {
      let score = Number(row.confidence || 0)

      if (normalize(row.platform_code) === normalize(profile.platform)) {
        score += 0.25
      }

      if (normalize(row.engine_code) === normalize(profile.engine)) {
        score += 0.25
      }

      if (normalize(row.make_key) === normalize(profile.brand)) {
        score += 0.15
      }

      return {
        ...row,
        resolver_score: Number(score.toFixed(2))
      }
    })

    candidates.sort((a, b) => b.resolver_score - a.resolver_score)

    results.push({
      ecu_code: ecuCode,
      best_match: candidates[0] || null,
      candidates
    })
  }

  await client.end()

  return {
    vin: scanSession.vin,
    vehicle_profile: profile,
    resolved_ecus: results
  }
}

async function demo() {
  const session = {
    vin: "WBADT43452G123456",
    vehicle_profile: {
      brand: "BMW",
      platform: "E39",
      engine: "M54",
      fuel: "petrol"
    },
    detected_ecus: ["DME", "DSC", "KOMBI", "IHKA"]
  }

  const resolved = await resolveEcuVariants(session)

  console.dir(resolved, { depth: null })
}

if (process.argv.includes("--demo")) {
  demo().catch((err) => {
    console.error("[FAIL]", err)
    process.exitCode = 1
  })
}
