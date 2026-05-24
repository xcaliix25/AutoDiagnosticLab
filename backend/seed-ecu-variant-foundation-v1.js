import pg from "pg"

const client = new pg.Client({
  host: process.env.PGHOST || "127.0.0.1",
  port: Number(process.env.PGPORT || 55432),
  database: process.env.PGDATABASE || "autodiagnosticlab",
  user: process.env.PGUSER || "diagnostic",
  password: process.env.PGPASSWORD || "diagnostic_dev_password"
})

const seedVariants = [
  {
    ecu_code: "DME",
    variant_key: "GENERIC_DME_SAFE",
    vendor: "unknown",
    family: "engine_control",
    display_name: "Generic DME safe profile",
    protocol: "unknown",
    transport: "unknown",
    requires_security_access: true
  },
  {
    ecu_code: "DDE",
    variant_key: "GENERIC_DDE_SAFE",
    vendor: "unknown",
    family: "diesel_engine_control",
    display_name: "Generic DDE safe profile",
    protocol: "unknown",
    transport: "unknown",
    requires_security_access: true
  },
  {
    ecu_code: "DSC",
    variant_key: "GENERIC_DSC_SAFE",
    vendor: "unknown",
    family: "brake_stability_control",
    display_name: "Generic DSC safe profile",
    protocol: "unknown",
    transport: "unknown",
    requires_security_access: true
  },
  {
    ecu_code: "KOMBI",
    variant_key: "GENERIC_KOMBI_SAFE",
    vendor: "unknown",
    family: "instrument_cluster",
    display_name: "Generic KOMBI safe profile",
    protocol: "unknown",
    transport: "unknown",
    requires_security_access: false
  },
  {
    ecu_code: "IHKA",
    variant_key: "GENERIC_IHKA_SAFE",
    vendor: "unknown",
    family: "climate_control",
    display_name: "Generic IHKA safe profile",
    protocol: "unknown",
    transport: "unknown",
    requires_security_access: false
  }
]

async function main() {
  await client.connect()

  for (const item of seedVariants) {
    const variant = await client.query(
      `
      INSERT INTO ecu_variants (
        ecu_code, variant_key, vendor, family, display_name, description,
        source_system, confidence, raw
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
      ON CONFLICT (ecu_code, variant_key)
      DO UPDATE SET
        vendor = EXCLUDED.vendor,
        family = EXCLUDED.family,
        display_name = EXCLUDED.display_name,
        description = EXCLUDED.description,
        raw = EXCLUDED.raw
      RETURNING id
      `,
      [
        item.ecu_code,
        item.variant_key,
        item.vendor,
        item.family,
        item.display_name,
        "Safe placeholder variant. Must be refined by real ECU identification data before write/coding/flash operations.",
        "seed:ecu_variant_foundation_v1",
        0.40,
        item
      ]
    )

    const variantId = variant.rows[0].id

    await client.query(
      `
      INSERT INTO ecu_protocol_profiles (
        ecu_variant_id, protocol, transport, diagnostic_stack,
        requires_security_access, default_read_only, notes, raw
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
      ON CONFLICT (ecu_variant_id, protocol, transport)
      DO UPDATE SET
        requires_security_access = EXCLUDED.requires_security_access,
        default_read_only = EXCLUDED.default_read_only,
        notes = EXCLUDED.notes,
        raw = EXCLUDED.raw
      `,
      [
        variantId,
        item.protocol,
        item.transport,
        "unresolved",
        item.requires_security_access,
        true,
        "Read-only until real protocol/address/fingerprint is resolved.",
        item
      ]
    )
  }

  const verify = await client.query(`
    SELECT
      v.ecu_code,
      v.variant_key,
      p.protocol,
      p.default_read_only,
      p.requires_security_access
    FROM ecu_variants v
    JOIN ecu_protocol_profiles p ON p.ecu_variant_id = v.id
    ORDER BY v.ecu_code, v.variant_key
  `)

  console.table(verify.rows)
  await client.end()
}

main().catch(async (err) => {
  console.error("[FAIL]", err)
  try { await client.end() } catch {}
  process.exitCode = 1
})
