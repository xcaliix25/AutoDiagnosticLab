import pg from "pg"

const client = new pg.Client({
  host: "127.0.0.1",
  port: 55432,
  database: "autodiagnosticlab",
  user: "diagnostic",
  password: "diagnostic_dev_password"
})

await client.connect()

const res = await client.query(`
  SELECT source_capability_key
  FROM vehicle_engine_bindings
  WHERE
    source_capability_key ~ 'M[0-9]{2}'
  LIMIT 120
`)

function splitVehicleChains(str) {

  return str.split(
    /(?=[MNS][0-9]{2}[A-Za-z][0-9]{2})/g
  ).filter(Boolean)
}

for (const row of res.rows) {

  const parts = splitVehicleChains(
    row.source_capability_key
  )

  if (parts.length > 1) {

    console.log('\n==============================')
    console.log('RAW:')
    console.log(row.source_capability_key)

    console.log('\nSEGMENTS:')
    console.dir(parts, { depth: null })
  }
}

await client.end()
