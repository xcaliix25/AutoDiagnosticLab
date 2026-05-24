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

function parseRedirect(line) {
  const match = line.match(
    /^REDIRECT,([^,]+),([^;]+)(?:;(.*))?$/i
  )

  if (!match) return null

  const targetFile = match[1].trim()
  const targetEcu = match[2].trim()
  const comment = (match[3] || "").trim()

  return {
    targetFile,
    targetEcu,
    comment,
    isClb: targetFile.toLowerCase().endsWith(".clb"),
    isLbl: targetFile.toLowerCase().endsWith(".lbl"),
    isTuning: /tuning|abt/i.test(comment)
  }
}

async function run() {
  await client.connect()

  const files = fs
    .readdirSync(ROOT)
    .filter(f => f.toLowerCase().endsWith(".lbl"))

  let inserted = 0

  for (const file of files) {
    const abs = path.join(ROOT, file)

    const lines = fs
      .readFileSync(abs, "latin1")
      .split(/\r?\n/)

    for (const line of lines) {
      if (!line.startsWith("REDIRECT,")) {
        continue
      }

      const parsed = parseRedirect(line)

      if (!parsed) {
        continue
      }

      await client.query(
        `
        INSERT INTO vcds_redirects (
          source_file,
          target_file,
          target_ecu,
          comment,
          source_type,
          is_clb,
          is_lbl,
          is_tuning
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
        `,
        [
          file,
          parsed.targetFile,
          parsed.targetEcu,
          parsed.comment,
          "vcds_lbl",
          parsed.isClb,
          parsed.isLbl,
          parsed.isTuning
        ]
      )

      inserted++
    }
  }

  console.log("")
  console.log("INSERTED:", inserted)

  const verify = await client.query(`
    SELECT
      COUNT(*) AS total,
      COUNT(*) FILTER (WHERE is_clb=true) AS clb,
      COUNT(*) FILTER (WHERE is_lbl=true) AS lbl,
      COUNT(*) FILTER (WHERE is_tuning=true) AS tuning
    FROM vcds_redirects
  `)

  console.table(verify.rows)

  await client.end()
}

run().catch(err => {
  console.error(err)
  process.exit(1)
})
