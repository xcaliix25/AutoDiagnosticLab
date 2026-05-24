import pg from "pg"

const pool = new pg.Pool({
  host: process.env.PGHOST || "127.0.0.1",
  port: Number(process.env.PGPORT || 55432),
  database: process.env.PGDATABASE || "autodiagnosticlab",
  user: process.env.PGUSER || "diagnostic",
  password: "diagnostic_dev_password",
  max: 10
})

function inferEcuCode(text) {
  const t = String(text || "").toUpperCase()

  if (t.includes("ENGINE") || t.includes("01-")) return "ENGINE"
  if (t.includes("ABS") || t.includes("03-")) return "ABS"
  if (t.includes("AIRBAG") || t.includes("15-")) return "SRS"
  if (t.includes("AUTO HVAC") || t.includes("08-")) return "HVAC"
  if (t.includes("INSTRUMENT") || t.includes("17-")) return "KOMBI"
  if (t.includes("CENTRAL ELECT") || t.includes("09-")) return "BCM"
  if (t.includes("TRANSMISSION") || t.includes("02-")) return "TCM"

  return "UNKNOWN"
}

function inferProtocol(text) {
  const t = String(text || "").toUpperCase()

  if (t.includes("UDS")) return "UDS"
  if (t.includes("CAN")) return "CAN"
  if (t.includes("KWP")) return "KWP2000"

  return "unknown"
}

function extractPartNumber(text) {
  const match = String(text || "").match(/\b\d{3}\s?\d{3}\s?\d{3}[A-Z]{0,2}\b/i)
  return match ? match[0].replace(/\s+/g, "") : null
}

async function main() {
  const client = await pool.connect()

  try {
    const rows = await client.query(`
      SELECT
        f.file_path,
        f.file_name,
        r.ecu_identifier,
        r.target_file,
        r.note
      FROM vcds_label_files f
      LEFT JOIN vcds_label_redirects r
        ON r.file_path = f.file_path
      ORDER BY f.file_path
    `)

    let inserted = 0

    for (const row of rows.rows) {
      const text = [
        row.file_path,
        row.file_name,
        row.ecu_identifier,
        row.target_file,
        row.note
      ].filter(Boolean).join(" ")

      const ecuCode = inferEcuCode(text)
      const protocol = inferProtocol(text)
      const partNumber = extractPartNumber(text)

      await client.query(
        `
        INSERT INTO ecu_fingerprints (
          ecu_code,
          supplier_name,
          hardware_number,
          software_number,
          component_name,
          protocol,
          transport,
          make_key,
          confidence,
          source_system,
          raw
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
        `,
        [
          ecuCode,
          null,
          partNumber,
          null,
          row.file_name,
          protocol,
          protocol === "UDS" || protocol === "CAN" ? "CAN" : "unknown",
          "VAG",
          partNumber ? 0.80 : 0.55,
          "vcds:label_files",
          row
        ]
      )

      inserted++
    }

    console.log("")
    console.log("Imported VCDS ECU fingerprints:", inserted)

    const verify = await client.query(`
      SELECT
        ecu_code,
        hardware_number,
        component_name,
        protocol,
        transport,
        make_key,
        confidence,
        source_system
      FROM ecu_fingerprints
      ORDER BY created_at DESC
      LIMIT 80
    `)

    console.log("")
    console.table(verify.rows)
  }
  finally {
    client.release()
    await pool.end()
  }
}

main().catch(async (err) => {
  console.error("[FAIL]", err)
  try { await pool.end() } catch {}
  process.exitCode = 1
})
