import fs from "fs"
import pg from "pg"

const client = new pg.Client({
  host: process.env.PGHOST || "127.0.0.1",
  port: Number(process.env.PGPORT || 55432),
  database: process.env.PGDATABASE || "autodiagnosticlab",
  user: process.env.PGUSER || "diagnostic",
  password: process.env.PGPASSWORD || "diagnostic_dev_password"
})

function normalize(v) {
  return String(v || "").trim()
}

function buildProtocol(ecuCode) {
  const upper = normalize(ecuCode).toUpperCase()

  if (
    upper.includes("CAS") ||
    upper.includes("CGW") ||
    upper.includes("FRM") ||
    upper.includes("KOMBI")
  ) {
    return "CAN"
  }

  if (
    upper.includes("DME") ||
    upper.includes("DDE")
  ) {
    return "KWP2000"
  }

  return "unknown"
}

function buildTransport(protocol) {
  if (protocol === "CAN") return "ISO-TP"
  return "unknown"
}

function buildSecurity(ecuCode) {
  const upper = normalize(ecuCode).toUpperCase()

  if (
    upper.includes("DME") ||
    upper.includes("DDE") ||
    upper.includes("CAS") ||
    upper.includes("EGS")
  ) {
    return "restricted"
  }

  return "readonly"
}

async function main() {
  await client.connect()

  const variants = await client.query(`
    SELECT
      id,
      ecu_code,
      variant_key,
      vendor,
      display_name
    FROM ecu_variants
    ORDER BY ecu_code
  `)

  let inserted = 0

  for (const row of variants.rows) {
    const protocol = buildProtocol(row.ecu_code)
    const transport = buildTransport(protocol)
    const security = buildSecurity(row.ecu_code)

    const signatureKey =
      `${row.ecu_code}:${row.variant_key}:GENERIC`

    await client.query(
      `
      INSERT INTO ecu_identification_signatures (
        ecu_variant_id,
        signature_key,
        vendor,
        protocol,
        transport,
        request_id,
        response_id,
        security_profile,
        confidence,
        source_system,
        raw
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
      ON CONFLICT (signature_key)
      DO UPDATE SET
        protocol = EXCLUDED.protocol,
        transport = EXCLUDED.transport,
        security_profile = EXCLUDED.security_profile,
        raw = EXCLUDED.raw
      `,
      [
        row.id,
        signatureKey,
        row.vendor || "unknown",
        protocol,
        transport,
        "unknown",
        "unknown",
        security,
        0.60,
        "generated:ecu_identification_signatures_v1",
        {
          ecu_code: row.ecu_code,
          variant_key: row.variant_key,
          display_name: row.display_name,
          generated: true
        }
      ]
    )

    inserted++
  }

  console.log("")
  console.log("Generated identification signatures:", inserted)

  const verify = await client.query(`
    SELECT
      s.signature_key,
      v.ecu_code,
      v.display_name,
      s.protocol,
      s.transport,
      s.security_profile
    FROM ecu_identification_signatures s
    JOIN ecu_variants v
      ON v.id = s.ecu_variant_id
    ORDER BY v.ecu_code
    LIMIT 80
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
