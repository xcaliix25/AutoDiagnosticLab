import fs from "fs"
import pg from "pg"

const INPUT = "./data/generated-ecu-variants.json"

const client = new pg.Client({
  host: process.env.PGHOST || "127.0.0.1",
  port: Number(process.env.PGPORT || 55432),
  database: process.env.PGDATABASE || "autodiagnosticlab",
  user: process.env.PGUSER || "diagnostic",
  password: process.env.PGPASSWORD || "diagnostic_dev_password"
})

const raw = JSON.parse(fs.readFileSync(INPUT, "utf8"))

async function main() {
  await client.connect()

  let inserted = 0

  for (const row of raw) {
    const variant = await client.query(
      `
      INSERT INTO ecu_variants (
        ecu_code,
        variant_key,
        vendor,
        family,
        display_name,
        description,
        source_system,
        confidence,
        raw
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
      ON CONFLICT (ecu_code, variant_key)
      DO UPDATE SET
        display_name = EXCLUDED.display_name,
        description = EXCLUDED.description,
        raw = EXCLUDED.raw
      RETURNING id
      `,
      [
        row.ecu_code,
        row.variant_key,
        row.vendor || "unknown",
        "bimcom_taxonomy",
        row.display_name,
        row.description,
        row.source,
        0.65,
        row
      ]
    )

    const variantId = variant.rows[0].id

    await client.query(
      `
      INSERT INTO ecu_protocol_profiles (
        ecu_variant_id,
        protocol,
        transport,
        diagnostic_stack,
        requires_security_access,
        default_read_only,
        notes,
        raw
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
      ON CONFLICT (ecu_variant_id, protocol, transport)
      DO NOTHING
      `,
      [
        variantId,
        row.protocol || "unknown",
        row.protocol === "CAN" ? "CAN" : "unknown",
        "bimcom-taxonomy",
        true,
        true,
        "Generated from BIMCOM ECU taxonomy",
        row
      ]
    )

    inserted++
  }

  console.log("")
  console.log("Imported variants:", inserted)

  const verify = await client.query(`
    SELECT
      ecu_code,
      variant_key,
      vendor,
      display_name
    FROM ecu_variants
    ORDER BY ecu_code
    LIMIT 40
  `)

  console.log("")
  console.table(verify.rows)

  await client.end()
}

main().catch(async (err) => {
  console.error("[FAIL]", err)
  try { await client.end() } catch {}
  process.exitCode = 1
})
