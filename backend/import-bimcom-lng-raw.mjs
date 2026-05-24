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

const files = [
  { file: "C:/Program Files (x86)/BimCom/includes/ecutypesEN.lng", group: "ecu_types", language: "EN" },
  { file: "C:/Program Files (x86)/BimCom/includes/MeasVals_EN.lng", group: "measured_values", language: "EN" },
  { file: "C:/Program Files (x86)/BimCom/includes/Actuators_EN.lng", group: "actuators", language: "EN" },
  { file: "C:/Program Files (x86)/BimCom/includes/Configuration_EN.lng", group: "configuration", language: "EN" },
  { file: "C:/Program Files (x86)/BimCom/includes/Identification_EN.lng", group: "identification", language: "EN" },
  { file: "C:/Program Files (x86)/BimCom/includes/FreezeFrame_EN.lng", group: "freeze_frame", language: "EN" },
  { file: "C:/Program Files (x86)/BimCom/EN.lng", group: "ui_workflow", language: "EN" }
]

function parseLine(line) {
  const raw = String(line || "")
  .replace(/\u0000/g, "")
  .trim()
  if (!raw || raw.startsWith("#") || raw.startsWith("[") || raw.startsWith("@include")) return null

  const idx = raw.indexOf("=")
  if (idx <= 0) return null

  const key = raw.slice(0, idx).trim()
  const value = raw.slice(idx + 1).trim()
  if (!key || !value) return null

  let short_label = null
  let description = value

  if (value.includes("|")) {
    const parts = value.split("|")
    short_label = parts[0]?.trim() || null
    description = parts.slice(1).join("|").trim()
  }

  return { key, value, short_label, description }
}

async function main() {
  await client.connect()

  await client.query(`
    CREATE TABLE IF NOT EXISTS bimcom_raw_lng_entries (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      source_file text NOT NULL,
      entry_group text NOT NULL,
      language text NOT NULL,
      entry_key text NOT NULL,
      entry_value text NOT NULL,
      short_label text,
      description text,
      imported_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE(source_file, entry_group, language, entry_key)
    );
  `)

  for (const item of files) {
    if (!fs.existsSync(item.file)) {
      console.log("[SKIP missing]", item.file)
      continue
    }

    const sourceFile = path.basename(item.file)
    const content = fs.readFileSync(item.file, "latin1")
    const lines = content.split(/\r?\n/)

    let parsed = 0
    let upserted = 0

    for (const line of lines) {
      const parsedLine = parseLine(line)
      if (!parsedLine) continue

      parsed++

      await client.query(
        `
        INSERT INTO bimcom_raw_lng_entries (
          source_file,
          entry_group,
          language,
          entry_key,
          entry_value,
          short_label,
          description
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7)
        ON CONFLICT (source_file, entry_group, language, entry_key)
        DO UPDATE SET
          entry_value = EXCLUDED.entry_value,
          short_label = EXCLUDED.short_label,
          description = EXCLUDED.description,
          imported_at = now()
        `,
        [
          sourceFile,
          item.group,
          item.language,
          parsedLine.key,
          parsedLine.value,
          parsedLine.short_label,
          parsedLine.description
        ]
      )

      upserted++
    }

    console.log("[IMPORTED]", item.group, sourceFile, "parsed=", parsed, "upserted=", upserted)
  }

  const res = await client.query(`
    SELECT entry_group, COUNT(*)::int AS count
    FROM bimcom_raw_lng_entries
    GROUP BY entry_group
    ORDER BY entry_group;
  `)

  console.table(res.rows)

  await client.end()
}

main().catch(async (err) => {
  console.error(err)
  try { await client.end() } catch {}
  process.exitCode = 1
})

