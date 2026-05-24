import fs from "fs"
import crypto from "crypto"
import path from "path"
import pg from "pg"
import zlib from "zlib"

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

function printableRatio(buf) {
  if (!buf.length) return 0
  let printable = 0
  for (const b of buf) {
    if (
      b === 9 ||
      b === 10 ||
      b === 13 ||
      (b >= 32 && b <= 126) ||
      b >= 128
    ) printable++
  }
  return Number((printable / buf.length).toFixed(4))
}

function sha1(buf) {
  return crypto.createHash("sha1").update(buf).digest("hex")
}

await client.connect()

console.log("== CLEAR OLD TABLES ==")

await client.query("TRUNCATE wow_payload_correlations RESTART IDENTITY")
await client.query("TRUNCATE wow_zip_inventory RESTART IDENTITY")
await client.query("TRUNCATE wow_chunk_fingerprints RESTART IDENTITY")

console.log("== LOAD PAYLOAD FILES ==")

const files = await client.query(`
  SELECT
    file_name,
    full_path,
    size_bytes,
    extension
  FROM wow_source_files
  WHERE
    lower(file_name) LIKE '%lookup%'
    OR lower(file_name) LIKE '%dtc%'
    OR lower(file_name) LIKE '%eobd%'
    OR extension = '.zip'
`)

console.log("FILES:", files.rows.length)

const profiles = await client.query(`
  SELECT
    source_file,
    entropy,
    printable_ratio
  FROM wow_dtc_payload_segments
  WHERE segment_kind = 'FILE_PROFILE'
`)

const profileMap = new Map()

for (const p of profiles.rows) {
  profileMap.set(p.source_file, p)
}

console.log("== BUILD INDEX/PAYLOAD CORRELATIONS ==")

for (const a of files.rows) {

  const suffixA =
    a.file_name
      .replace(/^lookup_/, "")
      .replace(/^eobd_/i, "")
      .replace(/^dtc/i, "")
      .replace(/\.(data|index|blob|dir|zip|25|26|28|29|30|31|32|34|35|36|37|38)$/i, "")

  for (const b of files.rows) {

    if (a.file_name === b.file_name)
      continue

    const suffixB =
      b.file_name
        .replace(/^lookup_/, "")
        .replace(/^eobd_/i, "")
        .replace(/^dtc/i, "")
        .replace(/\.(data|index|blob|dir|zip|25|26|28|29|30|31|32|34|35|36|37|38)$/i, "")

    if (!suffixA || !suffixB)
      continue

    if (suffixA !== suffixB)
      continue

    const pa = profileMap.get(a.file_name)
    const pb = profileMap.get(b.file_name)

    await client.query(`
      INSERT INTO wow_payload_correlations (
        index_file,
        payload_file,
        shared_suffix,
        index_size,
        payload_size,
        index_entropy,
        payload_entropy,
        correlation_type
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
    `, [
      a.file_name,
      b.file_name,
      suffixA,
      a.size_bytes,
      b.size_bytes,
      pa?.entropy || null,
      pb?.entropy || null,
      'NAME_SUFFIX_CORRELATION'
    ])
  }
}

console.log("== ZIP INVENTORY ==")

for (const f of files.rows.filter(x => x.extension === '.zip')) {

  if (!fs.existsSync(f.full_path))
    continue

  const buf = fs.readFileSync(f.full_path)

  const txt = buf.toString("latin1")

  const matches = txt.match(/[A-Za-z0-9_\-\/\.]{4,120}/g) || []

  for (const m of [...new Set(matches)].slice(0, 500)) {

    await client.query(`
      INSERT INTO wow_zip_inventory (
        zip_file,
        internal_path,
        compressed_size,
        uncompressed_size,
        detected_type
      )
      VALUES ($1,$2,$3,$4,$5)
    `, [
      f.file_name,
      m,
      f.size_bytes,
      null,
      path.extname(m) || 'UNKNOWN'
    ])
  }
}

console.log("== CHUNK FINGERPRINTS ==")

for (const f of files.rows) {

  if (!fs.existsSync(f.full_path))
    continue

  const fd = fs.openSync(f.full_path, "r")

  const chunkSize = 4096

  for (let offset = 0; offset < Math.min(f.size_bytes, 1024 * 1024); offset += chunkSize) {

    const buf = Buffer.alloc(chunkSize)

    const read = fs.readSync(fd, buf, 0, chunkSize, offset)

    if (!read)
      break

    const slice = buf.subarray(0, read)

    await client.query(`
      INSERT INTO wow_chunk_fingerprints (
        source_file,
        chunk_offset,
        chunk_size,
        chunk_sha1,
        printable_ratio,
        entropy
      )
      VALUES ($1,$2,$3,$4,$5,$6)
    `, [
      f.file_name,
      offset,
      read,
      sha1(slice),
      printableRatio(slice),
      entropy(slice)
    ])
  }

  fs.closeSync(fd)

  console.log("FINGERPRINTED:", f.file_name)
}

console.log("DONE_V131_V132")

await client.end()
