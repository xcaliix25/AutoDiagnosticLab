import fs from "fs"
import path from "path"
import crypto from "crypto"
import pg from "pg"
import AdmZip from "adm-zip"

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
    if (b === 9 || b === 10 || b === 13 || (b >= 32 && b <= 126) || b >= 128) printable++
  }
  return {
    printable: Number((printable / buf.length).toFixed(4)),
    zero: Number((zero / buf.length).toFixed(4))
  }
}

function sha1(buf) {
  return crypto.createHash("sha1").update(buf).digest("hex")
}

async function insertExport(exportType, sourceFile, key, value, metadata = {}) {
  await client.query(`
    INSERT INTO wow_diagnostic_exports (
      export_type, source_file, entity_key, entity_value, metadata
    )
    VALUES ($1,$2,$3,$4,$5)
  `, [exportType, sourceFile, key, value, metadata])
}

await client.connect()

console.log("== CLEAR V133 GENERATED TABLES ==")
await client.query("TRUNCATE wow_diagnostic_exports RESTART IDENTITY")
await client.query("TRUNCATE wow_zip_real_inventory RESTART IDENTITY")
await client.query("TRUNCATE wow_binary_chunk_fingerprints RESTART IDENTITY")

console.log("== EXPORT DTC CODES ==")
const dtcs = await client.query(`
  SELECT dtc_code, dtc_source_file, protocol_family, ecu_family, vehicle_brand
  FROM wow_dtc_relations
  WHERE dtc_code IS NOT NULL
  ORDER BY dtc_code
`)
for (const r of dtcs.rows) {
  await insertExport("DTC_CODE", r.dtc_source_file, r.dtc_code, r.protocol_family, {
    ecu_family: r.ecu_family,
    vehicle_brand: r.vehicle_brand
  })
}
console.log("DTC_CODES_EXPORTED:", dtcs.rowCount)

console.log("== EXPORT VEHICLE TOKENS ==")
const vehicles = await client.query(`
  SELECT brand, model, fuel_type, production_range, source_file
  FROM wow_vehicle_entities
`)
for (const r of vehicles.rows) {
  const key = r.brand ? "brand" : r.model ? "model" : r.fuel_type ? "fuel" : "production_range"
  const value = r.brand || r.model || r.fuel_type || r.production_range
  if (!value) continue
  await insertExport("VEHICLE_TOKEN", r.source_file, key, value, {
    brand: r.brand,
    model: r.model,
    fuel_type: r.fuel_type,
    production_range: r.production_range
  })
}
console.log("VEHICLE_TOKENS_EXPORTED:", vehicles.rowCount)

console.log("== EXPORT PROTOCOLS ==")
const protocols = await client.query(`
  SELECT protocol_name, protocol_family, source_file
  FROM wow_protocol_entities
`)
for (const r of protocols.rows) {
  await insertExport("PROTOCOL", r.source_file, r.protocol_family, r.protocol_name)
}
console.log("PROTOCOLS_EXPORTED:", protocols.rowCount)

console.log("== EXPORT ECUS ==")
const ecus = await client.query(`
  SELECT ecu_name, ecu_family, source_file
  FROM wow_ecu_entities
`)
for (const r of ecus.rows) {
  await insertExport("ECU", r.source_file, r.ecu_family, r.ecu_name)
}
console.log("ECUS_EXPORTED:", ecus.rowCount)

console.log("== REAL ZIP INVENTORY ==")
const zips = await client.query(`
  SELECT file_name, full_path
  FROM wow_source_files
  WHERE extension = '.zip'
  ORDER BY size_bytes DESC
`)
let zipRows = 0
for (const z of zips.rows) {
  try {
    if (!fs.existsSync(z.full_path)) continue
    const zip = new AdmZip(z.full_path)
    for (const e of zip.getEntries()) {
      await client.query(`
        INSERT INTO wow_zip_real_inventory (
          zip_file,
          internal_path,
          compressed_size,
          uncompressed_size,
          is_directory,
          extension
        )
        VALUES ($1,$2,$3,$4,$5,$6)
        ON CONFLICT (zip_file, internal_path) DO NOTHING
      `, [
        z.file_name,
        e.entryName,
        e.header?.compressedSize || null,
        e.header?.size || null,
        e.isDirectory,
        path.extname(e.entryName).toLowerCase()
      ])
      zipRows++
    }
    console.log("ZIP_PARSED:", z.file_name)
  } catch (err) {
    console.warn("ZIP_SKIP:", z.file_name, err.message)
  }
}
console.log("ZIP_ROWS:", zipRows)

console.log("== CHUNK FINGERPRINTS ==")
const binFiles = await client.query(`
  SELECT file_name, full_path, size_bytes
  FROM wow_source_files
  WHERE size_bytes > 0
    AND size_bytes <= 70000000
    AND (
      lower(file_name) LIKE '%lookup%'
      OR lower(file_name) LIKE '%dtc%'
      OR lower(file_name) LIKE '%eobd%'
      OR lower(file_name) LIKE '%protocol%'
      OR lower(file_name) LIKE '%srs%'
      OR lower(file_name) LIKE '%vag%'
      OR data_role IN ('DTC_KNOWLEDGE','PROTOCOL_RUNTIME','WIRING_PINOUT','GUIDED_SERVICE','VEHICLE_COVERAGE')
    )
  ORDER BY size_bytes DESC
`)
let chunkRows = 0
for (const f of binFiles.rows) {
  try {
    if (!fs.existsSync(f.full_path)) continue
    const fd = fs.openSync(f.full_path, "r")
    const chunkSize = 4096
    const maxBytes = Math.min(Number(f.size_bytes), 1024 * 1024)
    for (let offset = 0; offset < maxBytes; offset += chunkSize) {
      const buf = Buffer.alloc(chunkSize)
      const read = fs.readSync(fd, buf, 0, chunkSize, offset)
      if (!read) break
      const slice = buf.subarray(0, read)
      const rr = ratios(slice)
      await client.query(`
        INSERT INTO wow_binary_chunk_fingerprints (
          source_file,
          full_path,
          chunk_offset,
          chunk_size,
          sha1,
          entropy,
          printable_ratio,
          zero_ratio
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
        ON CONFLICT (source_file, chunk_offset) DO NOTHING
      `, [
        f.file_name,
        f.full_path,
        offset,
        read,
        sha1(slice),
        entropy(slice),
        rr.printable,
        rr.zero
      ])
      chunkRows++
    }
    fs.closeSync(fd)
    console.log("CHUNKED:", f.file_name)
  } catch (err) {
    console.warn("CHUNK_SKIP:", f.file_name, err.message)
  }
}
console.log("CHUNK_ROWS:", chunkRows)

console.log("== PAYLOAD CORRELATION SUMMARY EXPORT ==")
const corr = await client.query(`
  SELECT shared_suffix, COUNT(*) AS relations
  FROM wow_payload_correlations
  GROUP BY shared_suffix
  ORDER BY relations DESC
`)
for (const r of corr.rows) {
  await insertExport("PAYLOAD_CORRELATION", null, r.shared_suffix, String(r.relations))
}
console.log("CORRELATIONS_EXPORTED:", corr.rowCount)

console.log("DONE_V133_CONSOLIDATED")
await client.end()
