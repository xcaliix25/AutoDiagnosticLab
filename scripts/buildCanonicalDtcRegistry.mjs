import fs from "fs"
import path from "path"
import pg from "pg"

const ROOTS = [
  "D:/wow5.00.8R2CZECH",
  "D:/Ross-Tech",
  "C:/Program Files (x86)/BimCom"
]

const client = new pg.Client({
  host: "127.0.0.1",
  port: 55432,
  database: "autodiagnosticlab",
  user: "diagnostic",
  password: "diagnostic_dev_password"
})

function severityFor(text) {
  const t = text.toLowerCase()

  if (t.includes("short to ground")) return "HIGH"
  if (t.includes("open circuit")) return "HIGH"
  if (t.includes("no communication")) return "HIGH"
  if (t.includes("implausible")) return "MEDIUM"
  if (t.includes("sporadic")) return "LOW"

  return "UNKNOWN"
}

function subsystemFor(code) {
  if (code.startsWith("P")) return "POWERTRAIN"
  if (code.startsWith("B")) return "BODY"
  if (code.startsWith("C")) return "CHASSIS"
  if (code.startsWith("U")) return "NETWORK"

  return "UNKNOWN"
}

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)

    if (entry.isDirectory()) {
      walk(full, out)
    } else {
      out.push(full)
    }
  }

  return out
}

await client.connect()

const files = ROOTS.flatMap(r => walk(r))

let inserted = 0

for (const file of files) {
  try {
    const buf = fs.readFileSync(file)

    const text =
      [...buf]
        .map(b => b >= 32 && b <= 126 ? String.fromCharCode(b) : " ")
        .join(" ")

    const matches =
      [...text.matchAll(/\b[PBCU][0-9]{4,5}\b/g)]

    for (const m of matches) {
      const dtc = m[0]

      const idx = m.index || 0

      const snippet =
        text.slice(
          Math.max(0, idx - 120),
          Math.min(text.length, idx + 220)
        )

      await client.query(`
        INSERT INTO canonical_dtc_registry (
          dtc_code,
          dtc_family,
          source_file,
          raw_text,
          severity,
          subsystem
        )
        VALUES ($1,$2,$3,$4,$5,$6)
      `, [
        dtc,
        dtc[0],
        file,
        snippet,
        severityFor(snippet),
        subsystemFor(dtc)
      ])

      inserted++
    }
  } catch {}
}

console.log("REAL_DTC_IMPORTED:", inserted)

const stats = await client.query(`
  SELECT
    subsystem,
    COUNT(*) AS total
  FROM canonical_dtc_registry
  GROUP BY subsystem
  ORDER BY total DESC
`)

console.log("")
console.log("== DTC SUBSYSTEMS ==")
console.table(stats.rows)

const top = await client.query(`
  SELECT
    dtc_code,
    subsystem,
    severity,
    COUNT(*) AS refs
  FROM canonical_dtc_registry
  GROUP BY dtc_code, subsystem, severity
  ORDER BY refs DESC
  LIMIT 120
`)

console.log("")
console.log("== TOP OEM DTC ==")
console.table(top.rows)

await client.end()
