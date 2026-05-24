import pg from "pg"

const client = new pg.Client({
  host: "127.0.0.1",
  port: 55432,
  database: "autodiagnosticlab",
  user: "diagnostic",
  password: "diagnostic_dev_password"
})

function splitVehicleChains(str) {
  return String(str || "")
    .split(/(?=[MNS][0-9]{2}[A-Za-z][0-9]{2})/g)
    .filter(Boolean)
}

function normalizeSegment(segment) {
  const engineRegex = /([MNS][0-9]{2}[A-Z][0-9]{2})/gi
  const platformRegex = /(E|F|G)([0-9]{2})/gi
  const transmissionRegex = /(automatic|manual)/gi
  const yearRegex = /modelYear([0-9]{4})/gi
  const optionRegex = /WithSa([0-9A-Za-z]+)/gi

  const bodyRules = ["sedan", "touring", "convertible", "coupe", "roadster", "hatchback"]
  const fuelRules = ["diesel", "petrol", "hybrid", "electric"]
  const seriesRules = ["1Series", "3Series", "5Series", "6Series", "7Series", "X1", "X3", "X5", "X6", "Z4"]

  return {
    engine: [...segment.matchAll(engineRegex)][0]?.[1]?.toUpperCase() || null,
    platform: [...segment.matchAll(platformRegex)][0]
      ? ([...segment.matchAll(platformRegex)][0][1] + [...segment.matchAll(platformRegex)][0][2]).toUpperCase()
      : null,
    transmission: [...segment.matchAll(transmissionRegex)][0]?.[1]?.toLowerCase() || null,
    year: [...segment.matchAll(yearRegex)][0]?.[1] ? Number([...segment.matchAll(yearRegex)][0][1]) : null,
    option: [...segment.matchAll(optionRegex)][0]?.[1] ? "SA" + [...segment.matchAll(optionRegex)][0][1].toUpperCase() : null,
    body: bodyRules.find(v => segment.toLowerCase().includes(v)) || null,
    fuel: fuelRules.find(v => segment.toLowerCase().includes(v)) || null,
    series: seriesRules.find(v => segment.includes(v)) || null
  }
}

await client.connect()

try {
  const sourceRes = await client.query("SELECT id FROM diagnostic_sources WHERE code = 'BIMCOM' LIMIT 1")
  const sourceId = sourceRes.rows[0].id

  const rows = await client.query(`
    SELECT DISTINCT
      capability_key,
      label
    FROM ecu_capabilities
    WHERE capability_key ~ '^[mMnNsS][0-9]{2}'
    LIMIT 20000
  `)

  let groupCount = 0
  let memberCount = 0

  for (const row of rows.rows) {
    const segments = splitVehicleChains(row.capability_key)

    if (segments.length === 0) continue

    const groupRes = await client.query(`
      INSERT INTO procedure_groups (
        source_id,
        source_capability_key,
        source_label,
        raw
      )
      VALUES ($1,$2,$3,$4)
      ON CONFLICT (source_id, source_capability_key)
      DO UPDATE SET source_label = EXCLUDED.source_label
      RETURNING id
    `, [
      sourceId,
      row.capability_key,
      row.label,
      { segmentCount: segments.length, source: row }
    ])

    const groupId = groupRes.rows[0].id
    groupCount++

    for (const segment of segments) {
      const p = normalizeSegment(segment)

      await client.query(`
        INSERT INTO procedure_group_members (
          procedure_group_id,
          source_id,
          engine_code,
          platform_code,
          series,
          body_type,
          transmission_type,
          fuel_type,
          model_year_from,
          option_code,
          segment_text,
          raw
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
        ON CONFLICT DO NOTHING
      `, [
        groupId,
        sourceId,
        p.engine,
        p.platform,
        p.series,
        p.body,
        p.transmission,
        p.fuel,
        p.year,
        p.option,
        segment,
        p
      ])

      memberCount++
    }
  }

  console.log({
    groupCount,
    memberCount
  })
} finally {
  await client.end()
}
