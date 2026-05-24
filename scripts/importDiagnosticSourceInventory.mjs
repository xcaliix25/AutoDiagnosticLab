import fs from "fs"
import path from "path"
import pg from "pg"

const SOURCES = [
  { system: "WOW_WURTH", root: "D:/wow5.00.8R2CZECH" },
  { system: "WOW_GENERIC", root: "D:/wow" },
  { system: "VCDS", root: "D:/Ross-Tech" },
  { system: "BIMCOM", root: "C:/Program Files (x86)/BimCom" },
  { system: "AUTOCOM", root: "C:/Program Files (x86)/Autocom" },
  { system: "AUTOCOM_D", root: "D:/Autocom" },
  { system: "DELPHI", root: "C:/Program Files (x86)/Delphi Diagnostics" },
  { system: "DELPHI_D", root: "D:/Delphi" }
]

const client = new pg.Client({
  host: "127.0.0.1",
  port: 55432,
  database: "autodiagnosticlab",
  user: "diagnostic",
  password: "diagnostic_dev_password"
})

function walk(root, out = []) {
  if (!fs.existsSync(root)) return out

  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    const full = path.join(root, entry.name)

    try {
      if (entry.isDirectory()) walk(full, out)
      else out.push(full)
    } catch {}
  }

  return out
}

function roleFor(file) {
  const f = file.toLowerCase()

  if (f.includes("dtc")) return "DTC_KNOWLEDGE"
  if (f.includes("protocol") || f.includes("prot")) return "PROTOCOL_RUNTIME"
  if (f.includes("pinout") || f.includes("wiring")) return "WIRING_PINOUT"
  if (f.includes("operation") || f.includes("service")) return "GUIDED_SERVICE"
  if (f.includes("model") || f.includes("vehicle")) return "VEHICLE_COVERAGE"
  if (f.includes("lang") || f.includes("lng") || f.includes("translation")) return "LANGUAGE_TRANSLATION"
  if (f.endsWith(".rod")) return "VCDS_ROD"
  if (f.endsWith(".lbl")) return "VCDS_LABEL"
  if (f.endsWith(".blob")) return "BINARY_BLOB"
  if (f.endsWith(".data")) return "DATA_PACK"

  return "UNKNOWN"
}

await client.connect()
await client.query("TRUNCATE diagnostic_source_inventory")

let inserted = 0

for (const src of SOURCES) {
  const files = walk(src.root)

  console.log("SOURCE:", src.system, "FILES:", files.length)

  const batch = []

  for (const full of files) {
    try {
      const stat = fs.statSync(full)
      const fileName = path.basename(full)
      const rel = full.replaceAll("\\", "/").replace(src.root.replaceAll("\\", "/") + "/", "")
      const moduleHint = rel.split("/")[0] || null

      batch.push([
        src.system,
        src.root,
        full.replaceAll("\\", "/"),
        fileName,
        path.extname(full).toLowerCase(),
        stat.size,
        moduleHint,
        roleFor(full)
      ])

      inserted++

      if (batch.length >= 500) {
        await insertBatch(batch)
        batch.length = 0
      }
    } catch {}
  }

  if (batch.length) await insertBatch(batch)
}

async function insertBatch(rows) {
  const values = []
  const params = []
  let p = 1

  for (const row of rows) {
    values.push(`($${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++})`)
    params.push(...row)
  }

  await client.query(`
    INSERT INTO diagnostic_source_inventory (
      source_system,
      root_path,
      full_path,
      file_name,
      extension,
      size_bytes,
      module_hint,
      data_role
    )
    VALUES ${values.join(",")}
    ON CONFLICT (full_path) DO NOTHING
  `, params)
}

console.log("INVENTORY_IMPORTED:", inserted)

const stats = await client.query(`
  SELECT source_system, data_role, COUNT(*) AS files, SUM(size_bytes) AS bytes
  FROM diagnostic_source_inventory
  GROUP BY source_system, data_role
  ORDER BY source_system, bytes DESC
`)

console.table(stats.rows)

await client.end()
