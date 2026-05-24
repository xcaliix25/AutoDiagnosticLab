import pg from "pg"

const pool = new pg.Pool({
  host: process.env.PGHOST || "127.0.0.1",
  port: Number(process.env.PGPORT || 55432),
  database: process.env.PGDATABASE || "autodiagnosticlab",
  user: process.env.PGUSER || "diagnostic",
  password: "diagnostic_dev_password",
  max: 10
})

const profiles = [
  {
    canonical_key: "boost",
    decoder_key: "BOOST",
    unit: "bar",
    scale: 0.01,
    offset_value: 0,
    min_plausible: 0,
    max_plausible: 4.5
  },
  {
    canonical_key: "coolant_temperature",
    decoder_key: "COOLANT_TEMP",
    unit: "°C",
    scale: 1,
    offset_value: -40,
    min_plausible: -40,
    max_plausible: 140
  },
  {
    canonical_key: "engine_rpm",
    decoder_key: "RPM",
    unit: "rpm",
    scale: 0.25,
    offset_value: 0,
    min_plausible: 0,
    max_plausible: 9000
  },
  {
    canonical_key: "battery_voltage",
    decoder_key: "VOLTAGE",
    unit: "V",
    scale: 0.001,
    offset_value: 0,
    min_plausible: 0,
    max_plausible: 18
  }
]

async function main() {
  const client = await pool.connect()

  try {
    for (const p of profiles) {
      await client.query(
        `
        INSERT INTO telemetry_measurement_profiles (
          canonical_key,
          decoder_key,
          unit,
          scale,
          offset_value,
          byte_order,
          signed_value,
          min_plausible,
          max_plausible,
          source_system,
          confidence,
          raw
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
        ON CONFLICT (canonical_key)
        DO UPDATE SET
          decoder_key = EXCLUDED.decoder_key,
          unit = EXCLUDED.unit,
          scale = EXCLUDED.scale,
          offset_value = EXCLUDED.offset_value,
          min_plausible = EXCLUDED.min_plausible,
          max_plausible = EXCLUDED.max_plausible,
          raw = EXCLUDED.raw
        `,
        [
          p.canonical_key,
          p.decoder_key,
          p.unit,
          p.scale,
          p.offset_value,
          "big_endian",
          false,
          p.min_plausible,
          p.max_plausible,
          "seed:telemetry_measurement_profiles_v1",
          0.90,
          p
        ]
      )
    }

    const verify = await client.query(`
      SELECT
        canonical_key,
        decoder_key,
        unit,
        scale,
        offset_value,
        min_plausible,
        max_plausible
      FROM telemetry_measurement_profiles
      ORDER BY canonical_key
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
  try { await pool.end() } catch {}
  process.exitCode = 1
})
