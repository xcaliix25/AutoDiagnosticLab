import fs from "fs"
import path from "path"
import pg from "pg"

const client = new pg.Client({
  host: "127.0.0.1",
  port: 55432,
  database: "autodiagnosticlab",
  user: "diagnostic",
  password: "diagnostic_dev_password"
})

const ROOT = "D:/Ross-Tech/VCDS-SVO/Labels"

function parseBitLine(line) {
  const clean = line.trim()

  if (!clean.startsWith(";")) {
    return null
  }

  const body = clean.replace(/^;\s*/, "")

  const binaryMatch = body.match(/^([01xX\?]{2,})\s+(.+)$/)

  if (binaryMatch) {
    return {
      bitPattern: binaryMatch[1],
      bitMeaning: binaryMatch[2].trim()
    }
  }

  const flagMatch = body.match(/^([01])\s+(.+)$/)

  if (flagMatch) {
    return {
      bitPattern: flagMatch[1],
      bitMeaning: flagMatch[2].trim()
    }
  }

  return null
}

async function run() {
  await client.connect()

  await client.query(`
    TRUNCATE vcds_lbl_bitfields
  `)

  const files = fs
    .readdirSync(ROOT)
    .filter(f => f.toLowerCase().endsWith(".lbl"))

  let inserted = 0

  for (const FILE of files) {
    const abs = path.join(ROOT, FILE)

    const lines = fs
      .readFileSync(abs, "latin1")
      .split(/\r?\n/)

    let currentGroup = null
    let currentField = null

    for (const line of lines) {
      const groupMatch = line.match(
        /^([ABCD]?)([0-9]{1,3}),([0-9]+),(.*)$/
      )

      if (groupMatch) {
        currentGroup = groupMatch[2]
        currentField = Number(groupMatch[3])
      }

      const parsed = parseBitLine(line)

      if (!parsed) {
        continue
      }

      await client.query(`
        INSERT INTO vcds_lbl_bitfields (
          source_file,
          group_code,
          field_index,
          bit_pattern,
          bit_meaning,
          raw_line
        )
        VALUES ($1,$2,$3,$4,$5,$6)
      `, [
        FILE,
        currentGroup,
        currentField,
        parsed.bitPattern,
        parsed.bitMeaning,
        line
      ])

      inserted++
    }
  }

  console.log("")
  console.log("INSERTED:", inserted)

  const verify = await client.query(`
    SELECT
      COUNT(*) AS total,
      COUNT(DISTINCT source_file) AS files
    FROM vcds_lbl_bitfields
  `)

  console.table(verify.rows)

  await client.end()
}

run().catch(err => {
  console.error(err)
  process.exit(1)
})
