import pg from "pg"

const client = new pg.Client({
  host: "127.0.0.1",
  port: 55432,
  database: "autodiagnosticlab",
  user: "diagnostic",
  password: "diagnostic_dev_password"
})

function normalizeCapabilityKey(key) {

  const engineRegex = /([MNS][0-9]{2}[A-Z][0-9]{2})/gi
  const platformRegex = /(E|F|G)([0-9]{2})/gi
  const transmissionRegex = /(automatic|manual)/gi
  const yearRegex = /modelYear([0-9]{4})/gi

  const bodyRules = [
    'sedan',
    'touring',
    'convertible',
    'coupe',
    'roadster',
    'hatchback'
  ]

  const fuelRules = [
    'diesel',
    'petrol',
    'hybrid',
    'electric'
  ]

  const seriesRules = [
    '1Series',
    '3Series',
    '5Series',
    '6Series',
    '7Series',
    'X1',
    'X3',
    'X5',
    'X6',
    'Z4'
  ]

  return {
    engines: [...key.matchAll(engineRegex)].map(x => x[1].toUpperCase()),

    platforms: [...key.matchAll(platformRegex)]
      .map(x => (x[1] + x[2]).toUpperCase()),

    transmissions: [...key.matchAll(transmissionRegex)]
      .map(x => x[1].toLowerCase()),

    years: [...key.matchAll(yearRegex)]
      .map(x => Number(x[1])),

    bodyTypes: bodyRules.filter(v =>
      key.toLowerCase().includes(v.toLowerCase())
    ),

    fuelTypes: fuelRules.filter(v =>
      key.toLowerCase().includes(v.toLowerCase())
    ),

    series: seriesRules.filter(v =>
      key.includes(v)
    )
  }
}

await client.connect()

try {

  const sourceRes = await client.query(`
    SELECT id
    FROM diagnostic_sources
    WHERE code = 'BIMCOM'
    LIMIT 1
  `)

  const sourceId = sourceRes.rows[0].id

  console.log("[SOURCE]", sourceId)

  const capRes = await client.query(`
    SELECT
      capability_key,
      label
    FROM ecu_capabilities
    WHERE capability_key ~ '^(m|n|s|e|f|g)'
    LIMIT 20000
  `)

  console.log("[CAPABILITIES]", capRes.rows.length)

  let platformCount = 0
  let engineCount = 0
  let bindingCount = 0

  for (const row of capRes.rows) {

    const parsed = normalizeCapabilityKey(row.capability_key)

    for (const platform of parsed.platforms) {

      await client.query(`
        INSERT INTO vehicle_platforms (
          source_id,
          make,
          platform_code,
          series,
          label,
          raw
        )
        VALUES ($1,$2,$3,$4,$5,$6)
        ON CONFLICT DO NOTHING
      `, [
        sourceId,
        'BMW',
        platform,
        parsed.series[0] || null,
        row.label,
        row
      ])

      platformCount++
    }

    for (const engine of parsed.engines) {

      await client.query(`
        INSERT INTO engine_families (
          source_id,
          make,
          engine_code,
          fuel_type,
          raw
        )
        VALUES ($1,$2,$3,$4,$5)
        ON CONFLICT DO NOTHING
      `, [
        sourceId,
        'BMW',
        engine,
        parsed.fuelTypes[0] || null,
        row
      ])

      engineCount++
    }

    if (
      parsed.platforms.length ||
      parsed.engines.length
    ) {

      await client.query(`
        INSERT INTO vehicle_engine_bindings (
          source_id,
          platform_code,
          engine_code,
          series,
          body_type,
          transmission_type,
          fuel_type,
          model_year_from,
          source_capability_key,
          source_label,
          raw
        )
        VALUES (
          $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11
        )
        ON CONFLICT DO NOTHING
      `, [
        sourceId,
        parsed.platforms[0] || null,
        parsed.engines[0] || null,
        parsed.series[0] || null,
        parsed.bodyTypes[0] || null,
        parsed.transmissions[0] || null,
        parsed.fuelTypes[0] || null,
        parsed.years[0] || null,
        row.capability_key,
        row.label,
        {
          parsed,
          source: row
        }
      ])

      bindingCount++
    }

    if (bindingCount % 500 === 0 && bindingCount > 0) {
      console.log({
        platformCount,
        engineCount,
        bindingCount
      })
    }
  }

  console.log("\n== FINAL ==")

  console.log({
    platformCount,
    engineCount,
    bindingCount
  })

} finally {
  await client.end()
}
