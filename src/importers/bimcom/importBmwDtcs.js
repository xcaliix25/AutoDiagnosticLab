import fs from "fs"
import readline from "readline"
import pg from "pg"

const pool = new pg.Pool({
  host: process.env.PGHOST || "127.0.0.1",
  port: Number(process.env.PGPORT || 55432),
  database: process.env.PGDATABASE || "autodiagnosticlab",
  user: process.env.PGUSER || "diagnostic",
  password: "diagnostic_dev_password",
  max: 10
})

const FILES = [
  "C:/Program Files (x86)/BimCom/BMWDTC.dat",
  "C:/Users/Dell/projects/auto-diagnostic-lab/bimcom-data/BMWDTC.dat"
]

function normalizeLine(line) {
  return String(line || "")
    .replace(/\0/g, "")
    .trim()
}

function inferSeverity(text) {
  const t = String(text || "").toLowerCase()

  if (
    t.includes("airbag") ||
    t.includes("brake") ||
    t.includes("abs")
  ) return "critical"

  if (
    t.includes("misfire") ||
    t.includes("boost") ||
    t.includes("sensor")
  ) return "medium"

  return "info"
}

function inferSubsystem(text) {
  const t = String(text || "").toLowerCase()

  if (t.includes("airbag")) return "srs"
  if (t.includes("abs")) return "abs"
  if (t.includes("engine")) return "engine"
  if (t.includes("boost")) return "turbo"

  return "generic"
}

async function importFile(filePath) {
  if (!fs.existsSync(filePath)) {
    console.log("[SKIP]", filePath)
    return
  }

  console.log("")
  console.log("IMPORT:", filePath)

  const client = await pool.connect()

  try {
    const stream = fs.createReadStream(
      filePath,
      {
        encoding: "latin1"
      }
    )

    const rl = readline.createInterface({
      input: stream,
      crlfDelay: Infinity
    })

    let inserted = 0

    for await (const rawLine of rl) {
      const line =
        normalizeLine(rawLine)

      if (!line) continue

      const match =
        line.match(/\b([PCBU][0-9A-F]{4})\b/i)

      if (!match) continue

      const dtc =
        match[1].toUpperCase()

      const description =
        line.substring(
          match.index + dtc.length
        ).trim()

      await client.query(
        `
        INSERT INTO oem_dtc_dictionary (
          oem,
          dtc_code,
          title,
          description,
          severity,
          subsystem,
          source_system,
          raw
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
        ON CONFLICT (oem, dtc_code)
        DO NOTHING
        `,
        [
          "BMW",
          dtc,
          description.slice(0,120),
          description,
          inferSeverity(description),
          inferSubsystem(description),
          "bimcom:BMWDTC.dat",
          {
            line
          }
        ]
      )

      inserted++
    }

    console.log("Imported:", inserted)
  }
  finally {
    client.release()
  }
}

async function main() {
  for (const f of FILES) {
    await importFile(f)
  }

  const client = await pool.connect()

  try {
    const q = await client.query(`
      SELECT
        oem,
        dtc_code,
        severity,
        subsystem,
        LEFT(description, 80) AS description
      FROM oem_dtc_dictionary
      ORDER BY created_at DESC
      LIMIT 40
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
