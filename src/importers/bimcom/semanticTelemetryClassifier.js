import pg from "pg"

const pool = new pg.Pool({
  host: process.env.PGHOST || "127.0.0.1",
  port: Number(process.env.PGPORT || 55432),
  database: process.env.PGDATABASE || "autodiagnosticlab",
  user: process.env.PGUSER || "diagnostic",
  password: "diagnostic_dev_password",
  max: 10
})

function classify(displayName) {
  const text =
    String(displayName || "").toLowerCase()

  if (
    /^\d+([.,]\d+)?$/.test(text)
  ) {
    return "RANGE_VALUE"
  }

  if (
    text.includes("button")
    || text.includes("satellite")
    || text.includes("speaker")
    || text.includes("led")
    || text.includes("program")
  ) {
    return "UI_TEXT"
  }

  if (
    text.includes("max")
    || text.includes("off")
    || text.includes("on")
    || text.includes("enabled")
    || text.includes("disabled")
  ) {
    return "ENUM_STATE"
  }

  if (
    text.includes("gear")
    || text.includes("position")
  ) {
    return "ACTUATOR_STATE"
  }

  if (
    text.includes("pressure")
    || text.includes("lambda")
    || text.includes("boost")
    || text.includes("fuel")
    || text.includes("temperature")
    || text.includes("coolant")
    || text.includes("rpm")
    || text.includes("voltage")
    || text.includes("torque")
    || text.includes("air")
  ) {
    return "REAL_TELEMETRY"
  }

  return "UNCLASSIFIED"
}

async function ensureColumn(client) {
  await client.query(`
    ALTER TABLE telemetry_measurement_ontology
    ADD COLUMN IF NOT EXISTS semantic_type text
  `)
}

async function main() {
  const client = await pool.connect()

  try {
    await ensureColumn(client)

    const rows = await client.query(`
      SELECT
        id,
        display_name
      FROM telemetry_measurement_ontology
    `)

    let updated = 0

    for (const row of rows.rows) {
      const semanticType =
        classify(row.display_name)

      await client.query(
        `
        UPDATE telemetry_measurement_ontology
        SET semantic_type = $1
        WHERE id = $2
        `,
        [
          semanticType,
          row.id
        ]
      )

      updated++
    }

    console.log("")
    console.log("Semantic classified:", updated)

    const verify = await client.query(`
      SELECT
        semantic_type,
        COUNT(*)::integer AS rows
      FROM telemetry_measurement_ontology
      GROUP BY semantic_type
      ORDER BY rows DESC
    `)

    console.log("")
    console.table(verify.rows)

    const telemetry = await client.query(`
      SELECT
        canonical_key,
        display_name,
        measurement_group,
        semantic_type
      FROM telemetry_measurement_ontology
      WHERE semantic_type = 'REAL_TELEMETRY'
      LIMIT 120
    `)

    console.log("")
    console.log("REAL TELEMETRY SAMPLE:")
    console.table(telemetry.rows)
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
