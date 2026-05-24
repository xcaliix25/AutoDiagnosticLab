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

const BIMCOM_ROOT = "C:/Program Files (x86)/BimCom"

const allowedExt = new Set([
  ".lng", ".txt", ".ini", ".cfg", ".csv", ".xml", ".url", ".inf", ".sh"
])

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out

  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name)
    const st = fs.statSync(full)

    if (st.isDirectory()) {
      walk(full, out)
      continue
    }

    const ext = path.extname(name).toLowerCase()
    if (allowedExt.has(ext)) {
      out.push(full)
    }
  }

  return out
}

function cleanText(v) {
  return String(v || "")
    .replace(/\u0000/g, "")
    .replace(/\r/g, "")
    .trim()
}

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
  if (n.includes("simplecoding")) return "simple_coding"
  if (n.includes("_didi")) return "didi"
  if (n.endsWith(".url")) return "external_reference"
  if (n.endsWith(".inf")) return "driver_metadata"
  return "raw_text"
}

function inferLanguage(fileName) {
  const base = path.basename(fileName, path.extname(fileName))
  const m1 = base.match(/(?:_|^)(CZ|EN|DE|FR|DA|NL|JP|RU|ES|GR|HR|HU|IT|PL|TR)$/i)
  if (m1) return m1[1].toUpperCase()

  const m2 = base.match(/^(CZ|EN|DE|FR|DA|NL|JP|RU)$/i)
  if (m2) return m2[1].toUpperCase()

  return "UNK"
}

function parseLines(content) {
  const lines = content.split(/\r?\n/)
  const out = []

  for (let i = 0; i < lines.length; i++) {
    const line = cleanText(lines[i])
    if (!line || line.startsWith("#")) continue

    const idx = line.indexOf("=")

    if (idx > 0) {
      const entryKey = cleanText(line.slice(0, idx))
      const entryValue = cleanText(line.slice(idx + 1))
      if (entryKey && entryValue) {
        out.push({
          lineNumber: i + 1,
          entryKey,
          entryValue,
          rawLine: line
        })
      }
      continue
    }

    if (line.length >= 3) {
      out.push({
        lineNumber: i + 1,
        entryKey: null,
        entryValue: line,
        rawLine: line
      })
    }
  }

  return out
}

async function main() {
  await client.connect()

  await client.query(`
    CREATE TABLE IF NOT EXISTS diagnostic_raw_source_files (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      source_system text NOT NULL,
      source_path text UNIQUE NOT NULL,
      source_file text NOT NULL,
      source_ext text,
      source_group text,
      language text,
      size_bytes integer,
      imported_at timestamptz NOT NULL DEFAULT now()
    );
  `)

  await client.query(`
    CREATE TABLE IF NOT EXISTS diagnostic_raw_source_entries (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      source_system text NOT NULL,
      source_path text NOT NULL,
      source_file text NOT NULL,
      source_group text,
      language text,
      line_number integer,
      entry_key text,
      entry_value text,
      raw_line text,
      imported_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE(source_system, source_path, line_number, raw_line)
    );
  `)

  const files = walk(BIMCOM_ROOT)
  console.log("[FILES]", files.length)

  for (const file of files) {
    const normalized = file.replace(/\\/g, "/")
    const sourceFile = path.basename(file)
    const ext = path.extname(file).toLowerCase()
    const group = inferGroup(sourceFile)
    const language = inferLanguage(sourceFile)
    const st = fs.statSync(file)

    const content = fs.readFileSync(file, "latin1")
    const entries = parseLines(content)

    await client.query(
      `
      INSERT INTO diagnostic_raw_source_files (
        source_system,
        source_path,
        source_file,
        source_ext,
        source_group,
        language,
        size_bytes
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7)
      ON CONFLICT (source_path)
      DO UPDATE SET
        source_group = EXCLUDED.source_group,
        language = EXCLUDED.language,
        size_bytes = EXCLUDED.size_bytes,
        imported_at = now()
      `,
      ["BIMCOM", normalized, sourceFile, ext, group, language, st.size]
    )

    let count = 0

    for (const e of entries) {
      await client.query(
        `
        INSERT INTO diagnostic_raw_source_entries (
          source_system,
          source_path,
          source_file,
          source_group,
          language,
          line_number,
          entry_key,
          entry_value,
          raw_line
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
        ON CONFLICT DO NOTHING
        `,
        [
          "BIMCOM",
          normalized,
          sourceFile,
          group,
          language,
          e.lineNumber,
          e.entryKey,
          e.entryValue,
          e.rawLine
        ]
      )

      count++
    }

    console.log("[IMPORTED]", group, language, sourceFile, "entries=", count)
  }

  const summary = await client.query(`
    SELECT source_group, language, COUNT(*)::int AS entries
    FROM diagnostic_raw_source_entries
    WHERE source_system = 'BIMCOM'
    GROUP BY source_group, language
    ORDER BY source_group, language
  `)

  console.table(summary.rows)

  await client.end()
}

main().catch(async (err) => {
  console.error(err)
  try { await client.end() } catch {}
  process.exitCode = 1
})
