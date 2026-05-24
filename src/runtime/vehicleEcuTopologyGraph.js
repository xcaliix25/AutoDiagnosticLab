import pg from "pg"

const pool = new pg.Pool({
  host: process.env.PGHOST || "127.0.0.1",
  port: Number(process.env.PGPORT || 55432),
  database: process.env.PGDATABASE || "autodiagnosticlab",
  user: process.env.PGUSER || "diagnostic",
  password: "diagnostic_dev_password",
  max: 10
})

const TOPOLOGIES = [
  {
    manufacturer: "BMW",
    platform_code: "BMW_E",
    ecu_code: "DME",
    ecu_family: "BOSCH_ME",
    diagnostic_role: "engine_management"
  },
  {
    manufacturer: "BMW",
    platform_code: "BMW_E",
    ecu_code: "CAS",
    ecu_family: "BMW_BODY",
    diagnostic_role: "immobilizer"
  },
  {
    manufacturer: "BMW",
    platform_code: "BMW_E",
    ecu_code: "FRM",
    ecu_family: "BMW_BODY",
    diagnostic_role: "lighting_control"
  },
  {
    manufacturer: "BMW",
    platform_code: "BMW_E",
    ecu_code: "KOMBI",
    ecu_family: "BMW_CLUSTER",
    diagnostic_role: "instrument_cluster"
  },
  {
    manufacturer: "BMW",
    platform_code: "BMW_E",
    ecu_code: "ABS",
    ecu_family: "BOSCH_ABS",
    diagnostic_role: "brake_control"
  },
  {
    manufacturer: "Volkswagen",
    platform_code: "VAG_MQB",
    ecu_code: "MED17",
    ecu_family: "BOSCH_MED",
    diagnostic_role: "engine_management"
  },
  {
    manufacturer: "Volkswagen",
    platform_code: "VAG_MQB",
    ecu_code: "BCM",
    ecu_family: "VAG_BODY",
    diagnostic_role: "body_control"
  },
  {
    manufacturer: "Volkswagen",
    platform_code: "VAG_MQB",
    ecu_code: "GATEWAY",
    ecu_family: "VAG_GATEWAY",
    diagnostic_role: "network_gateway"
  }
]

async function main() {

  const client =
    await pool.connect()

  try {

    for (const t of TOPOLOGIES) {

      await client.query(
        `
        INSERT INTO vehicle_ecu_topologies (
          manufacturer,
          platform_code,
          ecu_code,
          ecu_family,
          mandatory_module,
          protocol,
          transport,
          diagnostic_role,
          confidence,
          source_system,
          raw
        )
        VALUES (
          $1,$2,$3,$4,$5,
          $6,$7,$8,$9,$10,$11
        )
        `,
        [
          t.manufacturer,
          t.platform_code,
          t.ecu_code,
          t.ecu_family,
          true,
          "UDS",
          "CAN",
          t.diagnostic_role,
          0.90,
          "runtime:vehicle_ecu_topology_v1",
          t
        ]
      )
    }

    const q =
      await client.query(`
        SELECT
          manufacturer,
          platform_code,
          ecu_code,
          ecu_family,
          diagnostic_role,
          protocol,
          transport,
          confidence
        FROM vehicle_ecu_topologies
        ORDER BY manufacturer, platform_code
      `)

    console.log("")
    console.table(q.rows)
  }
  finally {
    client.release()
    await pool.end()
  }
}

main().catch(async (err) => {
  console.error("[FAIL]", err)

  try {
    await pool.end()
  } catch {}

  process.exitCode = 1
})
