import fs from "fs"
import path from "path"
import pg from "pg"

const ROOTS = [
  "D:/wow5.00.8R2CZECH",
  "D:/wow"
]

const client = new pg.Client({
  host: "127.0.0.1",
  port: 55432,
  database: "autodiagnosticlab",
  user: "diagnostic",
  password: "diagnostic_dev_password"
})

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)

    try {
      if (entry.isDirectory()) {
        walk(full, out)
      } else {
        out.push(full)
      }
    } catch {}
  }

  return out
}

function asciiText(buf) {
  return [...buf]
    .map(b => b >= 32 && b <= 126 ? String.fromCharCode(b) : "\n")
    .join("")
}

function inferBrand(line) {
  const brands = [
    "Audi",
    "Volkswagen",
    "VW",
    "Skoda",
    "Seat",
    "Porsche",
    "Bentley",
    "Lamborghini",
    "BMW",
    "Mercedes",
    "Opel",
    "Ford",
    "Peugeot",
    "Citroen",
    "Renault",
    "Toyota"
  ]

  for (const b of brands) {
    if (line.toLowerCase().includes(b.toLowerCase())) {
      return b
    }
  }

  return null
}

function inferPlatform(line) {
  const m = line.match(/\b(MQB|MLB|PQ25|PQ35|PQ46|MEB|EVO|MSB|Typ[0-9A-Z]+)\b/i)
  return m ? m[1] : null
}

function inferDrivetrain(line) {
  if (/AWD|4x4|Quattro|4Motion/i.test(line)) return "AWD"
  if (/FWD/i.test(line)) return "FWD"
  if (/RWD/i.test(line)) return "RWD"
  return null
}

function inferFuel(line) {
  if (/TDI|Diesel|CDI|HDi/i.test(line)) return "DIESEL"
  if (/TSI|TFSI|FSI|MPI|Gasoline/i.test(line)) return "GASOLINE"
  if (/Hybrid/i.test(line)) return "HYBRID"
  if (/EV|Electric/i.test(line)) return "EV"
  return null
}

function inferTransmission(line) {
  if (/DSG/i.test(line)) return "DSG"
  if (/Tiptronic/i.test(line)) return "TIPTRONIC"
  if (/Manual/i.test(line)) return "MANUAL"
  if (/Automatic/i.test(line)) return "AUTOMATIC"
  return null
}

function inferEngine(line) {
  const m = line.match(/\b([0-9]\.[0-9]\s?(TDI|TSI|TFSI|FSI|MPI|HDi|CDI))\b/i)
  return m ? m[1] : null
}

await client.connect()

const files = ROOTS.flatMap(r => walk(r))

console.log("FILES:", files.length)

let inserted = 0
let scanned = 0

for (const file of files) {

  scanned++

  if (scanned % 250 === 0) {
    console.log("SCANNED:", scanned, "INSERTED:", inserted)
  }

  try {
    const stat = fs.statSync(file)

    if (stat.size > 15 * 1024 * 1024) continue

    const text = asciiText(fs.readFileSync(file))

    const lines = text
      .split(/\n+/)
      .map(v => v.trim())
      .filter(v => v.length >= 6)

    const batch = []

    for (const line of lines) {

      const brand = inferBrand(line)

      if (!brand) continue

      batch.push([
        file,
        brand,
        line.slice(0, 180),
        inferPlatform(line),
        inferEngine(line),
        inferDrivetrain(line),
        inferFuel(line),
        inferTransmission(line),
        line.slice(0, 1200)
      ])

      inserted++

      if (batch.length >= 250) {

        const values = []
        const params = []

        let p = 1

        for (const row of batch) {
          values.push(
            `($${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++})`
          )

          params.push(...row)
        }

        await client.query(`
          INSERT INTO wow_vehicle_registry (
            source_file,
            brand,
            model,
            platform_code,
            engine_code,
            drivetrain,
            fuel_type,
            transmission,
            raw_line
          )
          VALUES ${values.join(",")}
        `, params)

        batch.length = 0
      }
    }

    if (batch.length > 0) {

      const values = []
      const params = []

      let p = 1

      for (const row of batch) {
        values.push(
          `($${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++})`
        )

        params.push(...row)
      }

      await client.query(`
        INSERT INTO wow_vehicle_registry (
          source_file,
          brand,
          model,
          platform_code,
          engine_code,
          drivetrain,
          fuel_type,
          transmission,
          raw_line
        )
        VALUES ${values.join(",")}
      `, params)
    }

  } catch {}
}

console.log("")
console.log("TOTAL_IMPORTED:", inserted)

const stats = await client.query(`
  SELECT
    brand,
    COUNT(*) AS vehicles
  FROM wow_vehicle_registry
  GROUP BY brand
  ORDER BY vehicles DESC
`)

console.log("")
console.log("== BRANDS ==")
console.table(stats.rows)

const drivetrains = await client.query(`
  SELECT
    drivetrain,
    COUNT(*) AS total
  FROM wow_vehicle_registry
  WHERE drivetrain IS NOT NULL
  GROUP BY drivetrain
  ORDER BY total DESC
`)

console.log("")
console.log("== DRIVETRAINS ==")
console.table(drivetrains.rows)

const fuels = await client.query(`
  SELECT
    fuel_type,
    COUNT(*) AS total
  FROM wow_vehicle_registry
  WHERE fuel_type IS NOT NULL
  GROUP BY fuel_type
  ORDER BY total DESC
`)

console.log("")
console.log("== FUELS ==")
console.table(fuels.rows)

await client.end()
