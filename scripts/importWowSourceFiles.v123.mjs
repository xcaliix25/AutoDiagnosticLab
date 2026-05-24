import fs from "fs"
import path from "path"
import crypto from "crypto"
import pg from "pg"

const ROOT = "D:/wow5.00.8R2CZECH"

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
  if (f.endsWith(".blob")) return "BINARY_BLOB"
  if (f.endsWith(".data")) return "DATA_PACK"

  return "UNKNOWN"
}

function isProbablyText(buf) {
  if (!buf || !buf.length) return false

  let printable = 0
  let zero = 0

  for (const b of buf) {
    if (b === 0) zero++
    if (
      b === 9 ||
      b === 10 ||
      b === 13 ||
      (b >= 32 && b <= 126) ||
      b >= 128
    ) printable++
  }

  if (zero > 4) return false
  return printable / buf.length > 0.85
}

function safePreview(file) {
  const fd = fs.openSync(file, "r")
  const buf = Buffer.alloc(4096)
  const read = fs.readSync(fd, buf, 0, buf.length, 0)
  fs.closeSync(fd)

  const slice = buf.subarray(0, read)
  const magicHex = slice.subarray(0, 16).toString("hex")
  const text = isProbablyText(slice)

  return {
    magicHex,
    isText: text,
    preview: text ? slice.toString("utf8").replace(/\u0000/g, "").slice(0, 2000) : null
  }
}

function sha256File(file) {
  const hash = crypto.createHash("sha256")
  const data = fs.readFileSync(file)
  hash.update(data)
  return hash.digest("hex")
}

await client.connect()

const files = walk(ROOT)
let imported = 0
let skipped = 0

console.log("WOW_ROOT:", ROOT)
console.log("WOW_FILES_FOUND:", files.length)

for (const full of files) {
  try {
    const stat = fs.statSync(full)
    const fileName = path.basename(full)
    const normalized = full.replaceAll("\\", "/")
    const rel = normalized.replace(ROOT.replaceAll("\\", "/") + "/", "")
    const moduleHint = rel.split("/")[0] || null
    const extension = path.extname(full).toLowerCase()
    const dataRole = roleFor(full)
    const preview = safePreview(full)

    const sha256 = stat.size <= 50 * 1024 * 1024
      ? sha256File(full)
      : null

    await client.query(`
      INSERT INTO wow_source_files (
        source_system,
        full_path,
        file_name,
        extension,
        size_bytes,
        module_hint,
        data_role,
        magic_hex,
        sha256,
        is_probably_text,
        text_preview
      )
      VALUES (
        'WOW_WURTH',
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10
      )
      ON CONFLICT (full_path) DO UPDATE SET
        file_name = EXCLUDED.file_name,
        extension = EXCLUDED.extension,
        size_bytes = EXCLUDED.size_bytes,
        module_hint = EXCLUDED.module_hint,
        data_role = EXCLUDED.data_role,
        magic_hex = EXCLUDED.magic_hex,
        sha256 = EXCLUDED.sha256,
        is_probably_text = EXCLUDED.is_probably_text,
        text_preview = EXCLUDED.text_preview,
        imported_at = now()
    `, [
      normalized,
      fileName,
      extension,
      stat.size,
      moduleHint,
      dataRole,
      preview.magicHex,
      sha256,
      preview.isText,
      preview.preview
    ])

    imported++
  } catch (err) {
    skipped++
    console.warn("SKIPPED:", full, err.message)
  }
}

await client.query(
  "INSERT INTO wow_import_audit (imported_files, skipped_files, source_root) VALUES ($1,$2,$3)",
  [imported, skipped, ROOT]
)

console.log("WOW_IMPORTED:", imported)
console.log("WOW_SKIPPED:", skipped)

const stats = await client.query(`
  SELECT
    data_role,
    extension,
    COUNT(*) AS files,
    SUM(size_bytes) AS bytes,
    COUNT(*) FILTER (WHERE is_probably_text) AS text_files,
    COUNT(*) FILTER (WHERE sha256 IS NOT NULL) AS hashed_files
  FROM wow_source_files
  GROUP BY data_role, extension
  ORDER BY bytes DESC
`)

console.table(stats.rows)

await client.end()
