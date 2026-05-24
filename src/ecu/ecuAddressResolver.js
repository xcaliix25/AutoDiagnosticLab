import pg from "pg"

const client = new pg.Client({
  host: process.env.PGHOST || "127.0.0.1",
  port: Number(process.env.PGPORT || 55432),
  database: process.env.PGDATABASE || "autodiagnosticlab",
  user: process.env.PGUSER || "diagnostic",
  password: "diagnostic_dev_password"
})

function normalize(v) {
  return String(v || "").trim().toUpperCase()
}

function buildDefaultAddress(ecuCode) {
  const code = normalize(ecuCode)

  const map = {
    DME: {
      request_id: "0x7E0",
      response_id: "0x7E8",
      functional_id: "0x7DF"
    },

    DDE: {
      request_id: "0x7E0",
      response_id: "0x7E8",
      functional_id: "0x7DF"
    },

    EGS: {
      request_id: "0x7E1",
      response_id: "0x7E9",
      functional_id: "0x7DF"
    },

    ABS: {
      request_id: "0x760",
      response_id: "0x768",
      functional_id: "0x7DF"
    },

    DSC: {
      request_id: "0x760",
      response_id: "0x768",
      functional_id: "0x7DF"
    },

    CAS: {
      request_id: "0x700",
      response_id: "0x708",
      functional_id: "0x7DF"
    },

    KOMBI: {
      request_id: "0x720",
      response_id: "0x728",
      functional_id: "0x7DF"
    },

    IHKA: {
      request_id: "0x5C0",
      response_id: "0x5C8",
      functional_id: "0x7DF"
    }
  }

  return map[code] || {
    request_id: "unknown",
    response_id: "unknown",
    functional_id: "0x7DF"
  }
}

async function main() {
  await client.connect()

  const variants = await client.query(`
    SELECT
      id,
      ecu_code,
      variant_key,
      display_name
    FROM ecu_variants
    ORDER BY ecu_code
  `)

  let inserted = 0

  for (const row of variants.rows) {
    const addr = buildDefaultAddress(row.ecu_code)

    await client.query(
      `
      INSERT INTO ecu_address_profiles (
        ecu_variant_id,
        request_address,
        response_address,
        functional_address,
        bus,
        raw
      )
      VALUES ($1,$2,$3,$4,$5,$6)
      ON CONFLICT (
        ecu_variant_id,
        request_address,
        response_address,
        bus
      )
      DO NOTHING
      `,
      [
        row.id,
        addr.request_id,
        addr.response_id,
        addr.functional_id,
        "CAN",
        {
          generated: true,
          ecu_code: row.ecu_code,
          variant_key: row.variant_key
        }
      ]
    )

    inserted++
  }

  console.log("")
  console.log("Generated address profiles:", inserted)

  const verify = await client.query(`
    SELECT
      v.ecu_code,
      v.display_name,
      a.request_address,
      a.response_address,
      a.functional_address,
      a.bus
    FROM ecu_address_profiles a
    JOIN ecu_variants v
      ON v.id = a.ecu_variant_id
    ORDER BY v.ecu_code
    LIMIT 80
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
