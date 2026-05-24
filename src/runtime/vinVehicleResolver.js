import pg from "pg"

const pool = new pg.Pool({
  host: process.env.PGHOST || "127.0.0.1",
  port: Number(process.env.PGPORT || 55432),
  database: process.env.PGDATABASE || "autodiagnosticlab",
  user: process.env.PGUSER || "diagnostic",
  password: "diagnostic_dev_password",
  max: 10
})

function resolveVin(vin) {

  const clean =
    String(vin || "")
      .trim()
      .toUpperCase()

  const wmi =
    clean.slice(0, 3)

  if (
    wmi === "WBA" ||
    wmi === "WBS"
  ) {
    return {
      manufacturer: "BMW",
      country: "Germany",
      platform_code: "BMW_E",
      generation: "E_SERIES",
      engine_family: "BMW_INLINE",
      probable_make: "BMW",
      probable_model: "3 Series"
    }
  }

  if (
    wmi === "WVW"
  ) {
    return {
      manufacturer: "Volkswagen",
      country: "Germany",
      platform_code: "VAG_MQB",
      generation: "MQB",
      engine_family: "TSI_TDI",
      probable_make: "Volkswagen",
      probable_model: "Golf"
    }
  }

  return {
    manufacturer: "UNKNOWN",
    country: "UNKNOWN",
    platform_code: "GENERIC",
    generation: "UNKNOWN",
    engine_family: "UNKNOWN",
    probable_make: "UNKNOWN",
    probable_model: "UNKNOWN"
  }
}

async function main() {

  const client =
    await pool.connect()

  try {

    const sampleVin =
      "WBA12345678901234"

    const resolved =
      resolveVin(sampleVin)

    await client.query(
      `
      INSERT INTO vin_vehicle_resolutions (
        vin,
        wmi,
        manufacturer,
        country,
        platform_code,
        generation,
        engine_family,
        probable_make,
        probable_model,
        confidence,
        source_system,
        raw
      )
      VALUES (
        $1,$2,$3,$4,$5,$6,
        $7,$8,$9,$10,$11,$12
      )
      `,
      [
        sampleVin,
        sampleVin.slice(0,3),
        resolved.manufacturer,
        resolved.country,
        resolved.platform_code,
        resolved.generation,
        resolved.engine_family,
        resolved.probable_make,
        resolved.probable_model,
        0.87,
        "runtime:vin_vehicle_resolver_v1",
        {
          vin: sampleVin,
          resolved
        }
      ]
    )

    const q =
      await client.query(`
        SELECT
          vin,
          manufacturer,
          country,
          platform_code,
          generation,
          engine_family,
          probable_make,
          probable_model,
          confidence
        FROM vin_vehicle_resolutions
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
