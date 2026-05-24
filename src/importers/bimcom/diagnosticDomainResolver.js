import pg from "pg"

const pool = new pg.Pool({
  host: process.env.PGHOST || "127.0.0.1",
  port: Number(process.env.PGPORT || 55432),
  database: process.env.PGDATABASE || "autodiagnosticlab",
  user: process.env.PGUSER || "diagnostic",
  password: "diagnostic_dev_password",
  max: 10
})

function classify(textRaw) {
  const text =
    String(textRaw || "").toLowerCase()

  const result = {
    domain: "generic",
    subdomain: null,
    execution_class: "readonly",
    safety_level: "low",
    severity: "info"
  }

  if (
    text.includes("airbag")
    || text.includes("restraint")
    || text.includes("seatbelt")
  ) {
    result.domain = "safety"
    result.subdomain = "restraint_system"

    result.safety_level = "critical"

    return result
  }

  if (
    text.includes("lambda")
    || text.includes("dpf")
    || text.includes("nox")
    || text.includes("catalyst")
    || text.includes("emission")
  ) {
    result.domain = "emissions"
    result.subdomain = "engine_emissions"

    return result
  }

  if (
    text.includes("gear")
    || text.includes("clutch")
    || text.includes("transmission")
  ) {
    result.domain = "gearbox"
    result.subdomain = "transmission"

    return result
  }

  if (
    text.includes("air quality")
    || text.includes("ihka")
    || text.includes("climate")
    || text.includes("cooling")
  ) {
    result.domain = "hvac"
    result.subdomain = "climate"

    return result
  }

  if (
    text.includes("voltage")
    || text.includes("battery")
    || text.includes("alternator")
  ) {
    result.domain = "electrical"
    result.subdomain = "power_supply"

    return result
  }

  if (
    text.includes("boost")
    || text.includes("turbo")
    || text.includes("fuel")
    || text.includes("inject")
    || text.includes("rpm")
  ) {
    result.domain = "powertrain"
    result.subdomain = "engine"

    return result
  }

  if (
    text.includes("pressure")
  ) {
    result.domain = "pressure_system"

    return result
  }

  if (
    text.includes("overvoltage")
    || text.includes("undervoltage")
    || text.includes("error")
    || text.includes("fault")
  ) {
    result.domain = "dtc_state"
    result.subdomain = "fault_state"

    result.severity = "warning"

    return result
  }

  return result
}

async function ensureColumns(client) {
  await client.query(`
    ALTER TABLE telemetry_measurement_ontology
    ADD COLUMN IF NOT EXISTS diagnostic_domain text
  `)

  await client.query(`
    ALTER TABLE telemetry_measurement_ontology
    ADD COLUMN IF NOT EXISTS diagnostic_subdomain text
  `)

  await client.query(`
    ALTER TABLE telemetry_measurement_ontology
    ADD COLUMN IF NOT EXISTS execution_class text
  `)

  await client.query(`
    ALTER TABLE telemetry_measurement_ontology
    ADD COLUMN IF NOT EXISTS safety_level text
  `)

  await client.query(`
    ALTER TABLE telemetry_measurement_ontology
    ADD COLUMN IF NOT EXISTS severity text
  `)
}

async function main() {
  const client = await pool.connect()

  try {
    await ensureColumns(client)

    const rows = await client.query(`
      SELECT
        id,
        display_name
      FROM telemetry_measurement_ontology
    `)

    let updated = 0

    for (const row of rows.rows) {
      const resolved =
        classify(row.display_name)

      await client.query(
        `
        UPDATE telemetry_measurement_ontology
        SET
          diagnostic_domain = $1,
          diagnostic_subdomain = $2,
          execution_class = $3,
          safety_level = $4,
          severity = $5
        WHERE id = $6
        `,
        [
          resolved.domain,
          resolved.subdomain,
          resolved.execution_class,
          resolved.safety_level,
          resolved.severity,
          row.id
        ]
      )

      updated++
    }

    console.log("")
    console.log("Resolved domains:", updated)

    const summary = await client.query(`
      SELECT
        diagnostic_domain,
        COUNT(*)::integer AS rows
      FROM telemetry_measurement_ontology
      GROUP BY diagnostic_domain
      ORDER BY rows DESC
    `)

    console.log("")
    console.table(summary.rows)

    const safety = await client.query(`
      SELECT
        canonical_key,
        display_name,
        diagnostic_domain,
        safety_level
      FROM telemetry_measurement_ontology
      WHERE safety_level = 'critical'
      LIMIT 120
    `)

    console.log("")
    console.log("CRITICAL SAFETY DOMAINS:")
    console.table(safety.rows)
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
