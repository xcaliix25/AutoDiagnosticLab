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

const ROOT = "C:\\Program Files (x86)\\BimCom\\includes"

const files = [
  { file: "ecutypesEN.lng", lang: "EN", type: "ecu" },
  { file: "Identification_EN.lng", lang: "EN", type: "identification" },
  { file: "MeasVals_EN.lng", lang: "EN", type: "measured_value" },
  { file: "SimpleCoding_EN.lng", lang: "EN", type: "service_function" }
]

function parseLng(content) {
  return content
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => line && !line.startsWith("#") && line.includes("="))
    .map(line => {
      const idx = line.indexOf("=")
      const key = line.slice(0, idx).trim()
      const value = line.slice(idx + 1).trim()
      return { key, value }
    })
}

function parseEcuValue(value) {
  const parts = value.split("|")
  return {
    ecuCode: parts[0]?.trim() || null,
    ecuAlias: parts[0]?.trim() || null,
    label: parts.slice(1).join("|").trim() || value
  }
}

await client.connect()

for (const item of files) {
  const fullPath = path.join(ROOT, item.file)
  if (!fs.existsSync(fullPath)) {
    console.log(`[SKIP] Missing ${fullPath}`)
    continue
  }

  let content = fs.readFileSync(fullPath, "utf8")

  content = content
    .replace(/\u0000/g, "")
    .replace(/\x00/g, "")
    .replace(/\r/g, "")
  const rows = parseLng(content)

  await client.query(
    `
    INSERT INTO diagnostic_source_files(source_vendor, source_path, source_type, language)
    VALUES($1,$2,$3,$4)
    ON CONFLICT(source_path) DO UPDATE SET imported_at = now()
    `,
    ["BIMCOM", fullPath, item.type, item.lang]
  )

  console.log(`[IMPORT] ${item.file} rows=${rows.length}`)

  for (const row of rows) {
    if (item.type === "ecu") {
      const parsed = parseEcuValue(row.value)
      await client.query(
        `
        INSERT INTO diagnostic_ecu_types(source_file, language, raw_key, ecu_code, ecu_alias, label)
        VALUES($1,$2,$3,$4,$5,$6)
        ON CONFLICT(source_file, language, raw_key)
        DO UPDATE SET ecu_code = EXCLUDED.ecu_code, ecu_alias = EXCLUDED.ecu_alias, label = EXCLUDED.label
        `,
        [item.file, item.lang, row.key, parsed.ecuCode, parsed.ecuAlias, parsed.label]
      )
    }

    if (item.type === "identification") {
      await client.query(
        `
        INSERT INTO diagnostic_identification_keys(source_file, language, raw_key, label)
        VALUES($1,$2,$3,$4)
        ON CONFLICT(source_file, language, raw_key)
        DO UPDATE SET label = EXCLUDED.label
        `,
        [item.file, item.lang, row.key, row.value]
      )
    }

    if (item.type === "measured_value") {
      await client.query(
        `
        INSERT INTO diagnostic_measured_values(source_file, language, raw_key, label)
        VALUES($1,$2,$3,$4)
        ON CONFLICT(source_file, language, raw_key)
        DO UPDATE SET label = EXCLUDED.label
        `,
        [item.file, item.lang, row.key, row.value]
      )
    }

    if (item.type === "service_function") {
      await client.query(
        `
        INSERT INTO diagnostic_service_functions(source_file, language, raw_key, label)
        VALUES($1,$2,$3,$4)
        ON CONFLICT(source_file, language, raw_key)
        DO UPDATE SET label = EXCLUDED.label
        `,
        [item.file, item.lang, row.key, row.value]
      )
    }
  }
}

await client.end()
console.log("[DONE] BIMCOM LNG canonical import complete")

