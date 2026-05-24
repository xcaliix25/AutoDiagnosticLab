import fs from "fs"
import path from "path"
import pg from "pg"

const ROOTS = [
  "D:/wow5.00.8R2CZECH",
  "D:/Ross-Tech",
  "C:/Program Files (x86)/BimCom"
]

const MAX_FILE_SIZE = 25 * 1024 * 1024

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
        const stat = fs.statSync(full)

        if (stat.size <= MAX_FILE_SIZE) {
          out.push(full)
        }
      }
    } catch {}
  }

  return out
}

function isPrintable(b) {
  return b >= 32 && b <= 126
}

await client.connect()

const files = ROOTS.flatMap(r => walk(r))

console.log("FILES_TO_SCAN:", files.length)

let inserted = 0
let scanned = 0

for (const file of files) {
  scanned++

  if (scanned % 100 === 0) {
    console.log("SCANNED_FILES:", scanned, "INSERTED:", inserted)
  }

  try {
    const buf = fs.readFileSync(file)

    const batch = []

    for (let i = 0; i < buf.length - 6; i++) {

      const c0 = buf[i]

      if (
        c0 !== 80 &&
        c0 !== 66 &&
        c0 !== 67 &&
        c0 !== 85
      ) continue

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

      batch.push([
        file,
        dtc,
        Buffer.from(dtc).toString("hex"),
        i,
        ctx
      ])

      inserted++

      if (batch.length >= 250) {
        const values = []
        const params = []

        let p = 1

        for (const row of batch) {
          values.push(
            `($${p++},$${p++},$${p++},$${p++},$${p++})`
          )

          params.push(...row)
        }

        await client.query(`
          INSERT INTO binary_dtc_patterns (
            source_file,
            dtc_ascii,
            dtc_hex,
            byte_offset,
            context_hex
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
          `($${p++},$${p++},$${p++},$${p++},$${p++})`
        )

        params.push(...row)
      }

      await client.query(`
        INSERT INTO binary_dtc_patterns (
          source_file,
          dtc_ascii,
          dtc_hex,
          byte_offset,
          context_hex
        )
        VALUES ${values.join(",")}
      `, params)
    }

  } catch {}
}

console.log("")
console.log("FINAL_INSERTED:", inserted)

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
console.log("== TOP DTC ==")
console.table(stats.rows)

await client.end()
