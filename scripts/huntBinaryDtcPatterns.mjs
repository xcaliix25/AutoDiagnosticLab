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

function isPrintable(b) {
  return b >= 32 && b <= 126
}

await client.connect()

const files = ROOTS.flatMap(r => walk(r))

let inserted = 0

for (const file of files) {
  try {
    const buf = fs.readFileSync(file)

    for (let i = 0; i < buf.length - 6; i++) {

      const slice = buf.subarray(i, i + 6)

      const ascii =
        [...slice]
          .map(v => isPrintable(v) ? String.fromCharCode(v) : ".")
          .join("")

      const m = ascii.match(/^([PBCU][0-9A-F]{4,5})/)

      if (!m) continue

      const dtc = m[1]

      const ctxStart = Math.max(0, i - 32)
      const ctxEnd = Math.min(buf.length, i + 64)

      const ctx =
        buf.subarray(ctxStart, ctxEnd)
           .toString("hex")

      await client.query(`
        INSERT INTO binary_dtc_patterns (
          source_file,
          dtc_ascii,
          dtc_hex,
          byte_offset,
          context_hex
        )
        VALUES ($1,$2,$3,$4,$5)
      `, [
        file,
        dtc,
        Buffer.from(dtc).toString("hex"),
        i,
        ctx
      ])

      inserted++
    }
  } catch {}
}

console.log("BINARY_DTC_PATTERNS:", inserted)

const stats = await client.query(`
  SELECT
    dtc_ascii,
    COUNT(*) AS refs
  FROM binary_dtc_patterns
  GROUP BY dtc_ascii
  ORDER BY refs DESC
  LIMIT 120
`)

console.log("")
console.log("== TOP BINARY DTC ==")
console.table(stats.rows)

await client.end()
