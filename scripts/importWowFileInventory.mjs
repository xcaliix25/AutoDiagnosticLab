import fs from "fs"
import path from "path"
import pg from "pg"

const ROOT = "D:/wow5.00.8R2CZECH"

const client = new pg.Client({
  host: "127.0.0.1",
  port: 55432,
  database: "autodiagnosticlab",
  user: "diagnostic",
  password: "diagnostic_dev_password"
})

function asciiPreview(buf) {
  return [...buf].map(b => b >= 32 && b <= 126 ? String.fromCharCode(b) : ".").join("")
}

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(full, out)
    else out.push(full)
  }
  return out
}

await client.connect()

const files = walk(ROOT).filter(f =>
  /\.(blob|data|csv|xml|json|txt|zip)$/i.test(f)
)

let inserted = 0

for (const full of files) {
  const stat = fs.statSync(full)
  const header = fs.readFileSync(full).subarray(0, 128)
  const rel = full.replaceAll("\\", "/").replace(ROOT.replaceAll("\\", "/") + "/", "")
  const moduleName = rel.split("/")[0] || null

  await client.query(`
    INSERT INTO wow_file_inventory (
      full_path,
      file_name,
      extension,
      module_name,
      size_bytes,
      header_hex,
      ascii_header
    )
    VALUES ($1,$2,$3,$4,$5,$6,$7)
    ON CONFLICT (full_path) DO UPDATE SET
      file_name = EXCLUDED.file_name,
      extension = EXCLUDED.extension,
      module_name = EXCLUDED.module_name,
      size_bytes = EXCLUDED.size_bytes,
      header_hex = EXCLUDED.header_hex,
      ascii_header = EXCLUDED.ascii_header
  `, [
    full.replaceAll("\\", "/"),
    path.basename(full),
    path.extname(full).toLowerCase(),
    moduleName,
    stat.size,
    header.toString("hex").match(/.{1,2}/g)?.join(" ") || "",
    asciiPreview(header)
  ])

  inserted++
}

console.log("WOW_FILES_INDEXED:", inserted)

const stats = await client.query(`
  SELECT module_name, extension, COUNT(*) AS files, SUM(size_bytes) AS total_bytes
  FROM wow_file_inventory
  GROUP BY module_name, extension
  ORDER BY total_bytes DESC
  LIMIT 80
`)

console.table(stats.rows)

await client.end()
