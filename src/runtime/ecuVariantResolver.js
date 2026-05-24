import pg from "pg"

const pool = new pg.Pool({
  host: process.env.PGHOST || "127.0.0.1",
  port: Number(process.env.PGPORT || 55432),
  database: process.env.PGDATABASE || "autodiagnosticlab",
  user: process.env.PGUSER || "diagnostic",
  password: "diagnostic_dev_password",
  max: 10
})

function resolveFamily({
  supplier_name,
  ecu_name
}) {
  const s =
    String(supplier_name || "")
      .toUpperCase()

  const e =
    String(ecu_name || "")
      .toUpperCase()

  if (
    s.includes("BOSCH") &&
    e.includes("ME")
  ) {
    return {
      family: "BOSCH_ME",
      variant: "ME_SERIES"
    }
  }

  if (
    s.includes("SIEMENS")
  ) {
    return {
      family: "SIEMENS",
      variant: "SIEMENS_SERIES"
    }
  }

  if (
    e.includes("EDC")
  ) {
    return {
      family: "BOSCH_EDC",
      variant: "EDC_SERIES"
    }
  }

  return {
    family: "UNKNOWN",
    variant: "GENERIC"
  }
}

async function main() {

  const client =
    await pool.connect()

  try {

    const sample = {
      ecu_code: "DME",
      supplier_name: "BOSCH",
      hardware_number: "0281012345",
      software_number: "1037390907",
      ecu_name: "ME9.2"
    }

    const resolved =
      resolveFamily(sample)

    await client.query(
      `
      INSERT INTO ecu_variant_resolutions (
        ecu_code,
        supplier_name,
        hardware_number,
        software_number,
        ecu_name,
        resolved_variant,
        oem_family,
        protocol,
        transport,
        confidence,
        source_system,
        raw
      )
      VALUES (
        $1,$2,$3,$4,$5,
        $6,$7,$8,$9,
        $10,$11,$12
      )
      `,
      [
        sample.ecu_code,
        sample.supplier_name,
        sample.hardware_number,
        sample.software_number,
        sample.ecu_name,
        resolved.variant,
        resolved.family,
        "UDS",
        "CAN",
        0.88,
        "runtime:ecu_variant_resolver_v1",
        {
          sample,
          resolved
        }
      ]
    )

    const q =
      await client.query(`
        SELECT
          ecu_code,
          supplier_name,
          hardware_number,
          software_number,
          ecu_name,
          resolved_variant,
          oem_family,
          protocol,
          transport,
          confidence
        FROM ecu_variant_resolutions
        ORDER BY created_at DESC
        LIMIT 20
      `)

    console.log("")
    console.table(q.rows)
  }
  finally {
    client.release()
    await pool.end()
  }
}

main().catch(async (err) => {
  console.error("[FAIL]", err)

  try {
    await pool.end()
  } catch {}

  process.exitCode = 1
})
