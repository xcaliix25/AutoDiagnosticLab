import fs from "fs"
import pg from "pg"

const client = new pg.Client({
  host: "127.0.0.1",
  port: 55432,
  database: "autodiagnosticlab",
  user: "diagnostic",
  password: "diagnostic_dev_password"
})

function entropy(buf) {
  if (!buf.length) return 0
  const freq = new Array(256).fill(0)
  for (const b of buf) freq[b]++
  let e = 0
  for (const c of freq) {
    if (!c) continue
    const p = c / buf.length
    e -= p * Math.log2(p)
  }
  return Number(e.toFixed(4))
}

function ratios(buf) {
  if (!buf.length) return { printable: 0, zero: 0 }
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

  return {
    printable: Number((printable / buf.length).toFixed(4)),
    zero: Number((zero / buf.length).toFixed(4))
  }
}

function likelyFormat(buf, name) {
  const hex = buf.subarray(0, 16).toString("hex")
  const ascii = buf.subarray(0, 16).toString("latin1")

  if (hex.startsWith("aced0005")) return "JAVA_SERIALIZED"
  if (hex.startsWith("504b0304")) return "ZIP_CONTAINER"
  if (hex.startsWith("1f8b08")) return "GZIP"
  if (hex.startsWith("789c") || hex.startsWith("78da") || hex.startsWith("7801")) return "ZLIB_DEFLATE"
  if (ascii.includes("PDApBlob")) return "WOW_PDAP_BLOB"
  if (name.toLowerCase().includes("index")) return "WOW_INDEX"
  if (name.toLowerCase().includes("lookup_dtc")) return "WOW_DTC_LOOKUP_PACK"
  if (name.toLowerCase().includes("eobd")) return "WOW_EOBD_PACK"
  if (name.toLowerCase().includes("srs")) return "WOW_SRS_PACK"
  return "UNKNOWN_BINARY"
}

function textSegments(buf) {
  const text = buf.toString("latin1")
  const found = text.match(/[A-Za-z0-9À-ž _.,;:()\/\\+\-\[\]{}]{12,240}/g) || []

  return [...new Set(found.map(x => x.trim()).filter(x => {
    if (x.length < 12) return false
    if (/^[A-Za-z0-9+\/=_-]{20,}$/.test(x)) return false
    if (/^[0-9 .,_:-]+$/.test(x)) return false
    return true
  }))].slice(0, 200)
}

await client.connect()

console.log("== CLEAR V130 PAYLOAD SEGMENTS ==")
await client.query("TRUNCATE wow_dtc_payload_segments RESTART IDENTITY")

const files = await client.query(`
  SELECT id, full_path, file_name, extension, size_bytes, magic_hex
  FROM wow_source_files
  WHERE size_bytes > 0
    AND size_bytes <= 70000000
    AND (
      lower(file_name) LIKE '%dtc%'
      OR lower(file_name) LIKE '%fault%'
      OR lower(file_name) LIKE '%eobd%'
      OR lower(file_name) LIKE '%srs%'
      OR lower(file_name) LIKE '%lookup%'
      OR data_role = 'DTC_KNOWLEDGE'
    )
  ORDER BY size_bytes DESC
`)

console.log("FILES_TO_SCAN:", files.rows.length)

let inserted = 0

for (const f of files.rows) {
  if (!fs.existsSync(f.full_path)) continue

  const buf = fs.readFileSync(f.full_path)
  const sample = buf.subarray(0, Math.min(buf.length, 1024 * 1024))
  const r = ratios(sample)
  const fmt = likelyFormat(sample, f.file_name)
  const e = entropy(sample)
  const segs = textSegments(sample)

  await client.query(`
    INSERT INTO wow_dtc_payload_segments (
      source_file_id,
      source_file,
      full_path,
      extension,
      size_bytes,
      magic_hex,
      entropy,
      printable_ratio,
      zero_ratio,
      likely_format,
      segment_kind,
      extracted_text
    )
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'FILE_PROFILE',NULL)
  `, [
    f.id,
    f.file_name,
    f.full_path,
    f.extension,
    f.size_bytes,
    sample.subarray(0, 16).toString("hex"),
    e,
    r.printable,
    r.zero,
    fmt
  ])

  inserted++

  for (const s of segs) {
    await client.query(`
      INSERT INTO wow_dtc_payload_segments (
        source_file_id,
        source_file,
        full_path,
        extension,
        size_bytes,
        magic_hex,
        entropy,
        printable_ratio,
        zero_ratio,
        likely_format,
        segment_kind,
        extracted_text
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'TEXT_CANDIDATE',$11)
    `, [
      f.id,
      f.file_name,
      f.full_path,
      f.extension,
      f.size_bytes,
      sample.subarray(0, 16).toString("hex"),
      e,
      r.printable,
      r.zero,
      fmt,
      s
    ])

    inserted++
  }

  console.log("SCANNED:", f.file_name, fmt, "segments:", segs.length)
}

console.log("PAYLOAD_SEGMENTS_INSERTED:", inserted)

const stats = await client.query(`
  SELECT likely_format, segment_kind, COUNT(*) AS rows
  FROM wow_dtc_payload_segments
  GROUP BY likely_format, segment_kind
  ORDER BY rows DESC
`)

console.table(stats.rows)

await client.end()
