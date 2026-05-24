import pg from "pg"

const client = new pg.Client({
  host: process.env.PGHOST || "127.0.0.1",
  port: Number(process.env.PGPORT || 55432),
  database: process.env.PGDATABASE || "autodiagnosticlab",
  user: process.env.PGUSER || "diagnostic",
  password: "diagnostic_dev_password"
})

const baseServices = [
  {
    service_code: "0x10",
    service_name: "Diagnostic Session Control",
    session_type: "default",
    readonly_safe: true,
    risk_level: "low"
  },

  {
    service_code: "0x11",
    service_name: "ECU Reset",
    session_type: "extended",
    readonly_safe: false,
    risk_level: "high"
  },

  {
    service_code: "0x19",
    service_name: "Read DTC Information",
    session_type: "default",
    readonly_safe: true,
    risk_level: "low"
  },

  {
    service_code: "0x22",
    service_name: "Read Data By Identifier",
    session_type: "default",
    readonly_safe: true,
    risk_level: "low"
  },

  {
    service_code: "0x23",
    service_name: "Read Memory By Address",
    session_type: "extended",
    readonly_safe: true,
    risk_level: "medium"
  },

  {
    service_code: "0x27",
    service_name: "Security Access",
    session_type: "extended",
    readonly_safe: false,
    risk_level: "high"
  },

  {
    service_code: "0x2E",
    service_name: "Write Data By Identifier",
    session_type: "programming",
    readonly_safe: false,
    risk_level: "critical"
  },

  {
    service_code: "0x31",
    service_name: "Routine Control",
    session_type: "extended",
    readonly_safe: false,
    risk_level: "high"
  },

  {
    service_code: "0x34",
    service_name: "Request Download",
    session_type: "programming",
    readonly_safe: false,
    risk_level: "critical"
  },

  {
    service_code: "0x36",
    service_name: "Transfer Data",
    session_type: "programming",
    readonly_safe: false,
    risk_level: "critical"
  }
]

async function main() {
  await client.connect()

  const variants = await client.query(`
    SELECT
      v.id,
      v.ecu_code,
      v.display_name,
      s.protocol,
      s.security_profile
    FROM ecu_variants v
    LEFT JOIN ecu_identification_signatures s
      ON s.ecu_variant_id = v.id
    ORDER BY v.ecu_code
  `)

  let inserted = 0

  for (const variant of variants.rows) {
    for (const svc of baseServices) {
      await client.query(
        `
        INSERT INTO ecu_service_profiles (
          ecu_variant_id,
          service_code,
          service_name,
          protocol,
          session_type,
          requires_security_access,
          readonly_safe,
          risk_level,
          source_system,
          raw
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
        ON CONFLICT (
          ecu_variant_id,
          service_code,
          session_type
        )
        DO NOTHING
        `,
        [
          variant.id,
          svc.service_code,
          svc.service_name,
          variant.protocol || "unknown",
          svc.session_type,
          svc.risk_level !== "low",
          svc.readonly_safe,
          svc.risk_level,
          "generated:uds_service_profiles_v1",
          {
            ecu_code: variant.ecu_code,
            display_name: variant.display_name,
            protocol: variant.protocol
          }
        ]
      )

      inserted++
    }
  }

  console.log("")
  console.log("Generated service profiles:", inserted)

  const verify = await client.query(`
    SELECT
      v.ecu_code,
      v.display_name,
      s.service_code,
      s.service_name,
      s.session_type,
      s.readonly_safe,
      s.risk_level
    FROM ecu_service_profiles s
    JOIN ecu_variants v
      ON v.id = s.ecu_variant_id
    ORDER BY v.ecu_code, s.service_code
    LIMIT 120
  `)

  console.log("")
  console.table(verify.rows)

  await client.end()
}

main().catch(async (err) => {
  console.error("[FAIL]", err)
  try { await client.end() } catch {}
  process.exitCode = 1
})
