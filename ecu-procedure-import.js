import pg from "pg"

const client = new pg.Client({
  host: "127.0.0.1",
  port: 55432,
  database: "autodiagnosticlab",
  user: "diagnostic",
  password: "diagnostic_dev_password"
})

await client.connect()

try {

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
  `)

  const groupRes = await client.query(`
    SELECT
      id,
      source_capability_key,
      source_label
    FROM procedure_groups
  `)

  console.log('[ECU COUNT]', ecuRes.rows.length)
  console.log('[GROUP COUNT]', groupRes.rows.length)

  let relationCount = 0

  for (const group of groupRes.rows) {

    const haystack = `
      ${group.source_capability_key || ''}
      ${group.source_label || ''}
    `.toLowerCase()

    for (const ecu of ecuRes.rows) {

      const ecuCode = String(ecu.code || '').toLowerCase()

      if (!ecuCode || ecuCode.length < 2) {
        continue
      }

      let confidence = 0

      if (haystack.includes(ecuCode)) {
        confidence = 0.95
      }
      else if (
        ecu.name &&
        haystack.includes(
          String(ecu.name).toLowerCase()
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
            group
          }
        ])

        relationCount++
      }
    }

    if (relationCount % 500 === 0 && relationCount > 0) {
      console.log({
        relationCount
      })
    }
  }

  console.log('\n== FINAL ==')

  console.log({
    relationCount
  })

} finally {
  await client.end()
}
