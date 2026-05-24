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

const roots = [
  "C:/Program Files (x86)/BimCom",
  "C:/Program Files (x86)/BimCom/includes"
]

function inferGroup(fileName) {
  const n = fileName.toLowerCase()

  if (n.includes("ecutypes")) return "ecu_types"
  if (n.includes("measvalsstates")) return "measured_value_states"
  if (n.includes("measvalshints")) return "measured_value_hints"
  if (n.includes("measvals")) return "measured_values"
  if (n.includes("actuatorshints")) return "actuator_hints"
  if (n.includes("actuators")) return "actuators"
  if (n.includes("configurationstates")) return "configuration_states"
  if (n.includes("configuration")) return "configuration"
  if (n.includes("identificationstates")) return "identification_states"
  if (n.includes("identification")) return "identification"
  if (n.includes("freezeframestates")) return "freeze_frame_states"
  if (n.includes("freezeframe")) return "freeze_frame"
  if (n.includes("_didi")) return "didi"
  return "ui_workflow"
}

function inferLanguage(fileName) {
  const base = path.basename(fileName, path.extname(fileName))
  const m1 = base.match(/(?:_|^)(CZ|EN|DE|FR|DA|NL|JP|RU|ES|GR|HR|HU|IT|PL|TR)$/i)
  if (m1) return m1[1].toUpperCase()

  const m2 = base.match(/^(CZ|EN|DE|FR|DA|NL|JP|RU)$/i)
  if (m2) return m2[1].toUpperCase()

  return "UNK"
}

function cleanText(v) {
  return String(v || "")
    .replace(/\u0000/g, "")
    .replace(/\r/g, "")
    .trim()
}

function parseLine(line) {
  const raw = cleanText(line)
  if (!raw || raw.startsWith("#") || raw.startsWith("[") || raw.startsWith("@include")) return null

  const idx = raw.indexOf("=")
  if (idx <= 0) return null

  const key = cleanText(raw.slice(0, idx))
  const value = cleanText(raw.slice(idx + 1))
  if (!key || !value) return null

  let short_label = null
  let description = value

  if (value.includes("|")) {
    const parts = value.split("|")
    short_label = cleanText(parts[0]) || null
    description = cleanText(parts.slice(1).join("|"))
  }

  return { key, value, short_label, description }
}

function collectLngFiles() {
  const out = []

  for (const root of roots) {
    if (!fs.existsSync(root)) continue

    for (const name of fs.readdirSync(root)) {
      const full = path.join(root, name)
      if (!fs.statSync(full).isFile()) continue
      if (!/\.lng$/i.test(name)) continue

      out.push({
        file: full.replace(/\\/g, "/"),
        sourceFile: name,
        group: inferGroup(name),
        language: inferLanguage(name)
      })
    }
  }

  return out.sort((a, b) => a.sourceFile.localeCompare(b.sourceFile))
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

  const files = collectLngFiles()
  console.log("[FILES]", files.length)

  for (const item of files) {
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
          item.sourceFile,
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

    console.log("[IMPORTED]", item.language, item.group, item.sourceFile, "parsed=", parsed, "upserted=", upserted)
  }

  const res = await client.query(`
    SELECT entry_group, language, COUNT(*)::int AS count
    FROM bimcom_raw_lng_entries
    GROUP BY entry_group, language
    ORDER BY entry_group, language;
  `)

  console.table(res.rows)
  await client.end()
}

main().catch(async (err) => {
  console.error(err)
  try { await client.end() } catch {}
  process.exitCode = 1
})
