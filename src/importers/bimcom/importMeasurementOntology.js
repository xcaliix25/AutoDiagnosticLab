import fs from "fs"
import pg from "pg"

const INPUT = "./data/bimcom-lng-normalized.json"

const pool = new pg.Pool({
  host: process.env.PGHOST || "127.0.0.1",
  port: Number(process.env.PGPORT || 55432),
  database: process.env.PGDATABASE || "autodiagnosticlab",
  user: process.env.PGUSER || "diagnostic",
  password: "diagnostic_dev_password",
  max: 10
})

function canonicalize(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[%°()[\]/\\.-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

function buildCanonicalKey(text) {
  return canonicalize(text)
    .replace(/\s/g, "_")
    .slice(0, 120)
}

function detectUnit(text) {
  const units = [
    "bar",
    "mbar",
    "psi",
    "rpm",
    "°c",
    "c",
    "v",
    "a",
    "%",
    "ms",
    "km/h",
    "mg",
    "nm"
  ]

  const lower = text.toLowerCase()

  for (const unit of units) {
    if (lower.includes(unit)) {
      return unit
    }
  }

  return null
}

function detectMeasurementGroup(text) {
  const lower = text.toLowerCase()

  if (lower.includes("lambda")) return "lambda"
  if (lower.includes("boost")) return "boost"
  if (lower.includes("turbo")) return "turbo"
  if (lower.includes("fuel")) return "fuel"
  if (lower.includes("inject")) return "injector"
  if (lower.includes("rail")) return "fuel_rail"
  if (lower.includes("coolant")) return "cooling"
  if (lower.includes("oil")) return "oil"
  if (lower.includes("dpf")) return "dpf"
  if (lower.includes("nox")) return "emissions"
  if (lower.includes("egt")) return "exhaust"
  if (lower.includes("gear")) return "gearbox"
  if (lower.includes("brake")) return "brakes"

  return "generic"
}

async function ensureTables(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS telemetry_measurement_ontology (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

      canonical_key text UNIQUE NOT NULL,
      display_name text NOT NULL,

      measurement_group text,
      detected_unit text,

      source_system text NOT NULL,
      confidence numeric NOT NULL DEFAULT 0.70,

      raw jsonb NOT NULL DEFAULT '{}'::jsonb,

      created_at timestamptz NOT NULL DEFAULT now()
    )
  `)

  await client.query(`
    CREATE TABLE IF NOT EXISTS telemetry_measurement_aliases (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

      canonical_key text NOT NULL,
      alias text NOT NULL,

      source_system text NOT NULL,

      raw jsonb NOT NULL DEFAULT '{}'::jsonb,

      created_at timestamptz NOT NULL DEFAULT now(),

      UNIQUE(canonical_key, alias)
    )
  `)
}

async function main() {
  const client = await pool.connect()

  try {
    await ensureTables(client)

    const rows = JSON.parse(
      fs.readFileSync(INPUT, "utf8")
    )

    let imported = 0

    for (const row of rows) {
      if (row.domain !== "MeasVals") {
        continue
      }

      const value = String(row.value || "").trim()

      if (!value || value.length < 3) {
        continue
      }

      const canonicalKey =
        buildCanonicalKey(value)

      const measurementGroup =
        detectMeasurementGroup(value)

      const detectedUnit =
        detectUnit(value)

      await client.query(
        `
        INSERT INTO telemetry_measurement_ontology (
          canonical_key,
          display_name,
          measurement_group,
          detected_unit,
          source_system,
          confidence,
          raw
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7)
        ON CONFLICT (canonical_key)
        DO NOTHING
        `,
        [
          canonicalKey,
          value,
          measurementGroup,
          detectedUnit,
          "bimcom:MeasVals",
          0.80,
          row
        ]
      )

      await client.query(
        `
        INSERT INTO telemetry_measurement_aliases (
          canonical_key,
          alias,
          source_system,
          raw
        )
        VALUES ($1,$2,$3,$4)
        ON CONFLICT (
          canonical_key,
          alias
        )
        DO NOTHING
        `,
        [
          canonicalKey,
          value,
          "bimcom:MeasVals",
          row
        ]
      )

      imported++
    }

    console.log("")
    console.log("Imported telemetry ontology:", imported)

    const verify = await client.query(`
      SELECT
        canonical_key,
        display_name,
        measurement_group,
        detected_unit
      FROM telemetry_measurement_ontology
      ORDER BY canonical_key
      LIMIT 120
    `)

    console.log("")
    console.table(verify.rows)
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
