import fs from "fs"
import path from "path"
import pg from "pg"

const ROOT = "./data"

const pool = new pg.Pool({
  host: process.env.PGHOST || "127.0.0.1",
  port: Number(process.env.PGPORT || 55432),
  database: process.env.PGDATABASE || "autodiagnosticlab",
  user: process.env.PGUSER || "diagnostic",
  password: "diagnostic_dev_password",
  max: 10
})

const fingerprintPatterns = [
  /bosch/ig,
  /siemens/ig,
  /delphi/ig,
  /teves/ig,
  /trw/ig,
  /denso/ig,
  /med\d+/ig,
  /edc\d+/ig,
  /me7\.\d+/ig,
  /ms\d+/ig,
  /kwp/ig,
  /uds/ig,
  /isotp/ig,
  /0x7e0/ig,
  /0x7e8/ig
]

function walk(dir, out = []) {
  const entries = fs.readdirSync(dir, { withFileTypes: true })

  for (const entry of entries) {
    const full = path.join(dir, entry.name)

    if (entry.isDirectory()) {
      walk(full, out)
      continue
    }

    out.push(full)
  }

  return out
}

function detectProtocol(text) {
  const lower = text.toLowerCase()

  if (lower.includes("uds")) return "UDS"
  if (lower.includes("kwp")) return "KWP2000"
  if (lower.includes("can")) return "CAN"

  return "unknown"
}

function detectVendor(text) {
  const vendors = [
    "bosch",
    "siemens",
    "delphi",
    "teves",
    "trw",
    "denso",
    "continental"
  ]

  const lower = text.toLowerCase()

  for (const v of vendors) {
    if (lower.includes(v)) {
      return v
    }
  }

  return "unknown"
}

function detectEcuCode(text) {
  const patterns = [
    "DME",
    "DDE",
    "DSC",
    "ABS",
    "EGS",
    "CAS",
    "FRM",
    "KOMBI",
    "IHKA"
  ]

  for (const p of patterns) {
    if (text.toUpperCase().includes(p)) {
      return p
    }
  }

  return null
}

async function importFingerprint(row) {
  const client = await pool.connect()

  try {
    const variant = await client.query(
      `
      SELECT id
      FROM ecu_variants
      WHERE ecu_code = $1
      LIMIT 1
      `,
      [row.ecu_code]
    )

    if (!variant.rows.length) {
      return false
    }

    const variantId = variant.rows[0].id

    await client.query(
      `
      INSERT INTO ecu_identification_signatures (
        ecu_variant_id,
        signature_key,
        vendor,
        hardware_number,
        software_number,
        part_number,
        protocol,
        transport,
        request_id,
        response_id,
        security_profile,
        confidence,
        source_system,
        raw
      )
      VALUES (
        $1,$2,$3,$4,$5,$6,
        $7,$8,$9,$10,$11,
        $12,$13,$14
      )
      ON CONFLICT (signature_key)
      DO NOTHING
      `,
      [
        variantId,
        row.signature_key,
        row.vendor,
        row.hardware_number,
        row.software_number,
        row.part_number,
        row.protocol,
        row.transport,
        row.request_id,
        row.response_id,
        row.security_profile,
        row.confidence,
        row.source_system,
        row.raw
      ]
    )

    return true
  }
  finally {
    client.release()
  }
}

async function main() {
  const files = walk(ROOT)

  let inserted = 0

  for (const file of files) {
    if (
      file.includes("node_modules")
      || file.includes(".git")
    ) {
      continue
    }

    let content = ""

    try {
      content = fs.readFileSync(file, "utf8")
    }
    catch {
      continue
    }

    const ecuCode = detectEcuCode(content)

    if (!ecuCode) {
      continue
    }

    const vendor = detectVendor(content)
    const protocol = detectProtocol(content)

    const matches = []

    for (const pattern of fingerprintPatterns) {
      const found = content.match(pattern)

      if (found) {
        matches.push(...found)
      }
    }

    const signatureKey =
      `${ecuCode}:${vendor}:${protocol}:${path.basename(file)}`

    const ok = await importFingerprint({
      ecu_code: ecuCode,
      signature_key: signatureKey,
      vendor,
      hardware_number: matches.find(v => /me|edc|ms/i.test(v)) || null,
      software_number: null,
      part_number: null,
      protocol,
      transport: protocol === "CAN" ? "ISO-TP" : "unknown",
      request_id: content.match(/0x7e0/i)?.[0] || null,
      response_id: content.match(/0x7e8/i)?.[0] || null,
      security_profile: "restricted",
      confidence: 0.75,
      source_system: `scan:${path.basename(file)}`,
      raw: {
        file,
        sample_matches: matches.slice(0, 20)
      }
    })

    if (ok) {
      inserted++
    }
  }

  console.log("")
  console.log("Imported real fingerprints:", inserted)

  const client = await pool.connect()

  try {
    const verify = await client.query(`
      SELECT
        v.ecu_code,
        v.display_name,
        s.vendor,
        s.hardware_number,
        s.protocol,
        s.request_id,
        s.response_id,
        s.source_system
      FROM ecu_identification_signatures s
      JOIN ecu_variants v
        ON v.id = s.ecu_variant_id
      ORDER BY s.created_at DESC
      LIMIT 120
    `)

    console.log("")
    console.table(verify.rows)
  }
  finally {
    client.release()
  }

  await pool.end()
}

main().catch(async (err) => {
  console.error("[FAIL]", err)

  try {
    await pool.end()
  } catch {}

  process.exitCode = 1
})
