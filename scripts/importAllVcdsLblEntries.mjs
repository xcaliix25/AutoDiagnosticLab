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

function detectEntryType(prefix) {
  if (prefix === "A") return "adaptation"
  if (prefix === "B") return "basic_setting"
  if (prefix === "C") return "coding"
  if (prefix === "D") return "diagnostic"
  return "measurement"
}

function cleanText(value) {
  return String(value || "")
    .replace(/\\n/g, "\n")
    .trim()
}

function parseMeta(payload, key) {
  const match = payload.match(new RegExp(`${key}:\\s*([^\\n]+)`, "i"))
  return match ? cleanText(match[1]) : null
}

function parseLine(line) {
  const match = line.match(/^([ABCD]?)([0-9]{1,3}),([0-9]+),(.*)$/)
  if (!match) return null

  const prefix = match[1] || ""
  const groupCode = match[2]
  const fieldIndex = Number(match[3])
  const payload = match[4]

  const parts = payload.split(",")
  const label = cleanText(parts[0])
  const rest = cleanText(parts.slice(1).join(", "))

  let sensor = null
  const sensorMatch = payload.match(/\(([A-Z][A-Z0-9]{1,6})\)/)
  if (sensorMatch) sensor = sensorMatch[1]

  const rangeText = parseMeta(payload, "Range")
  const specificationText = parseMeta(payload, "Specification")

  let unit = null
  const unitSource = [rangeText, specificationText, rest].filter(Boolean).join(" ")
  const unitMatch = unitSource.match(/(RPM|°C|°F|km\/h|g\/s|ms|%|V)\b/)
  if (unitMatch) unit = unitMatch[1]

  return {
    prefixType: prefix || null,
    groupCode,
    fieldIndex,
    entryType: detectEntryType(prefix),
    label,
    sensor,
    unit,
    rangeText,
    specificationText,
    rawLine: line
  }
}

async function insertEntry(file, parsed) {
  await client.query(
    `
    INSERT INTO vcds_lbl_entries (
      source_file,
      prefix_type,
      group_code,
      field_index,
      entry_type,
      label,
      sensor,
      unit,
      range_text,
      specification_text,
      raw_line
    )
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
    ON CONFLICT DO NOTHING
    `,
    [
      file,
      parsed.prefixType,
      parsed.groupCode,
      parsed.fieldIndex,
      parsed.entryType,
      parsed.label,
      parsed.sensor,
      parsed.unit,
      parsed.rangeText,
      parsed.specificationText,
      parsed.rawLine
    ]
  )
}

async function run() {
  await client.connect()

  await client.query("DELETE FROM vcds_lbl_entries")

  const files = fs
    .readdirSync(ROOT)
    .filter(f => f.toLowerCase().endsWith(".lbl"))

  let inserted = 0
  let parsedFiles = 0

  for (const file of files) {
    const abs = path.join(ROOT, file)

    const lines = fs
      .readFileSync(abs, "latin1")
      .split(/\r?\n/)

    let fileInserted = 0

    for (const line of lines) {
      const clean = line.trim()

      if (
        !clean ||
        clean.startsWith(";") ||
        clean.startsWith("#") ||
        clean.startsWith("REDIRECT")
      ) continue

      const parsed = parseLine(clean)
      if (!parsed) continue

      await insertEntry(file, parsed)
      inserted++
      fileInserted++
    }

    if (fileInserted > 0) parsedFiles++
  }

  console.log("")
  console.log("FILES:", files.length)
  console.log("PARSED_FILES:", parsedFiles)
  console.log("INSERTED_ATTEMPTS:", inserted)

  const verify = await client.query(`
    SELECT entry_type, COUNT(*) AS total
    FROM vcds_lbl_entries
    GROUP BY entry_type
    ORDER BY total DESC
  `)

  console.table(verify.rows)

  await client.end()
}

run().catch(err => {
  console.error(err)
  process.exit(1)
})

