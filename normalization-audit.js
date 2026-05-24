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
  SELECT capability_key
  FROM ecu_capabilities
  WHERE capability_key ~ '^(m|n|s)[0-9]{2}[a-z][0-9]{2}'
  LIMIT 500
`)

const engineRegex = /([MNS][0-9]{2}[A-Z][0-9]{2})/gi
const platformRegex = /\b(E|F|G)[0-9]{2}\b/g
const transmissionRegex = /\b(automatic|manual)\b/gi
const yearRegex = /modelYear([0-9]{4})/gi

for (const row of res.rows.slice(0, 80)) {
  const key = row.capability_key

  const engines = [...key.matchAll(engineRegex)].map(x => x[1])
  const platforms = [...key.matchAll(platformRegex)].map(x => x[0])
  const transmissions = [...key.matchAll(transmissionRegex)].map(x => x[0])
  const years = [...key.matchAll(yearRegex)].map(x => x[1])

  console.log("\n================================")
  console.log(key)

  console.log({
    engines,
    platforms,
    transmissions,
    years
  })
}

await client.end()
