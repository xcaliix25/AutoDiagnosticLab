import pg from "pg"

const client = new pg.Client({
  host: "127.0.0.1",
  port: 55432,
  database: "autodiagnosticlab",
  user: "diagnostic",
  password: "diagnostic_dev_password"
})

const OEM_WHITELIST = [
  'DME',
  'DDE',
  'CAS',
  'EWS',
  'DSC',
  'FRM',
  'IHKA',
  'KOMBI',
  'EKPS',
  'EGS',
  'JBE',
  'SZL',
  'ZGM',
  'ZGW',
  'HKL',
  'RDC',
  'PDC',
  'FZD',
  'REM',
  'EPS',
  'EMF'
]

function buildRegex(ecu) {

  return new RegExp(
    `(^|[^A-Z0-9])${ecu}([^A-Z0-9]|$)`,
    'i'
  )
}

await client.connect()

try {

  console.log('== CLEAN OLD RELATIONS ==')

  await client.query(`
    DELETE FROM ecu_procedure_relations
  `)

  const sourceRes = await client.query(`
    SELECT id
    FROM diagnostic_sources
    WHERE code = 'BIMCOM'
    LIMIT 1
  `)

  const sourceId = sourceRes.rows[0].id

  const ecuRes = await client.query(`
    SELECT code, name
    FROM ecu_modules
    WHERE code = ANY($1)
  `, [OEM_WHITELIST])

  const groupRes = await client.query(`
    SELECT
      id,
      source_capability_key,
      source_label
    FROM procedure_groups
  `)

  console.log({
    ecuWhitelist: ecuRes.rows.length,
    groups: groupRes.rows.length
  })

  let relationCount = 0

  for (const group of groupRes.rows) {

    const haystack = `
      ${group.source_capability_key || ''}
      ${group.source_label || ''}
    `

    for (const ecu of ecuRes.rows) {

      const regex = buildRegex(ecu.code)

      let confidence = 0

      if (regex.test(haystack)) {
        confidence = 0.95
      }
      else if (
        ecu.name &&
        haystack.toLowerCase().includes(
          ecu.name.toLowerCase()
        )
      ) {
        confidence = 0.75
      }

      if (confidence > 0) {

        await client.query(`
          INSERT INTO ecu_procedure_relations (
            source_id,
            ecu_code,
            procedure_group_id,
            relation_type,
            confidence,
            raw
          )
          VALUES ($1,$2,$3,$4,$5,$6)
          ON CONFLICT DO NOTHING
        `, [
          sourceId,
          ecu.code,
          group.id,
          'procedure_support',
          confidence,
          {
            ecu,
            group,
            matcher: 'ecu_linker_v2'
          }
        ])

        relationCount++
      }
    }
  }

  console.log('\n== FINAL ==')

  console.log({
    relationCount
  })

} finally {
  await client.end()
}
