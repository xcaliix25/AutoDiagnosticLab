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

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(full, out)
    else out.push(full)
  }
  return out
}

function ratio(buf, fn) {
  if (!buf.length) return 0
  let n = 0
  for (const b of buf) if (fn(b)) n++
  return Number((n / buf.length).toFixed(4))
}

function asciiPreview(buf) {
  return [...buf].map(b => b >= 32 && b <= 126 ? String.fromCharCode(b) : ".").join("")
}

await client.connect()

const files = walk(ROOT).filter(f =>
  /\.(blob|data|csv|xml|json|txt|zip)$/i.test(f)
)

let inserted = 0

for (const full of files) {
  const stat = fs.statSync(full)
  const buf = fs.readFileSync(full)
  const header = buf.subarray(0, Math.min(256, buf.length))
  const ascii = asciiPreview(header)

  const rel = full.replaceAll("\\", "/").replace(ROOT.replaceAll("\\", "/") + "/", "")
  const moduleName = rel.split("/")[0] || null

  const magic8 = header.subarray(0, 16).toString("latin1")
  const magic = asciiPreview(header.subarray(0, 16))

  const isPdappBlob = magic8.startsWith("PDAppBlob")
  const isZip = header[0] === 0x50 && header[1] === 0x4B
  const isSqlite = magic8.startsWith("SQLite format")
  const trimmed = buf.subarray(0, Math.min(buf.length, 4096)).toString("latin1").trimStart()
  const isXmlLike = trimmed.startsWith("<")
  const isJsonLike = trimmed.startsWith("{") || trimmed.startsWith("[")

  const sample = buf.subarray(0, Math.min(buf.length, 8192))
  const printableRatio = ratio(sample, b => b === 9 || b === 10 || b === 13 || (b >= 32 && b <= 126))
  const nullRatio = ratio(sample, b => b === 0)

  await client.query(`
    INSERT INTO wow_blob_classifier (
      full_path,
      file_name,
      module_name,
      extension,
      size_bytes,
      magic,
      is_pdapp_blob,
      is_zip,
      is_sqlite,
      is_xml_like,
      is_json_like,
      printable_ratio,
      null_ratio,
      header_hex,
      ascii_preview
    )
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
    ON CONFLICT (full_path) DO UPDATE SET
      file_name = EXCLUDED.file_name,
      module_name = EXCLUDED.module_name,
      extension = EXCLUDED.extension,
      size_bytes = EXCLUDED.size_bytes,
      magic = EXCLUDED.magic,
      is_pdapp_blob = EXCLUDED.is_pdapp_blob,
      is_zip = EXCLUDED.is_zip,
      is_sqlite = EXCLUDED.is_sqlite,
      is_xml_like = EXCLUDED.is_xml_like,
      is_json_like = EXCLUDED.is_json_like,
      printable_ratio = EXCLUDED.printable_ratio,
      null_ratio = EXCLUDED.null_ratio,
      header_hex = EXCLUDED.header_hex,
      ascii_preview = EXCLUDED.ascii_preview
  `, [
    full.replaceAll("\\", "/"),
    path.basename(full),
    moduleName,
    path.extname(full).toLowerCase(),
    stat.size,
    magic,
    isPdappBlob,
    isZip,
    isSqlite,
    isXmlLike,
    isJsonLike,
    printableRatio,
    nullRatio,
    header.toString("hex").match(/.{1,2}/g)?.join(" ") || "",
    ascii
  ])

  inserted++
}

console.log("WOW_BLOBS_CLASSIFIED:", inserted)

const stats = await client.query(`
  SELECT
    module_name,
    extension,
    COUNT(*) AS files,
    SUM(size_bytes) AS total_bytes,
    SUM(CASE WHEN is_pdapp_blob THEN 1 ELSE 0 END) AS pdapp,
    SUM(CASE WHEN is_zip THEN 1 ELSE 0 END) AS zip,
    SUM(CASE WHEN is_sqlite THEN 1 ELSE 0 END) AS sqlite,
    SUM(CASE WHEN is_xml_like THEN 1 ELSE 0 END) AS xml_like,
    SUM(CASE WHEN is_json_like THEN 1 ELSE 0 END) AS json_like,
    ROUND(AVG(printable_ratio), 4) AS avg_printable
  FROM wow_blob_classifier
  GROUP BY module_name, extension
  ORDER BY total_bytes DESC
  LIMIT 80
`)

console.table(stats.rows)

const pdapp = await client.query(`
  SELECT file_name, module_name, size_bytes, magic, printable_ratio, null_ratio
  FROM wow_blob_classifier
  WHERE is_pdapp_blob = true
  ORDER BY size_bytes DESC
  LIMIT 40
`)

console.log("")
console.log("== PDAPP BLOBS ==")
console.table(pdapp.rows)

await client.end()
