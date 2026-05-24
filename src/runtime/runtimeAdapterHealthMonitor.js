import pg from "pg"

const pool = new pg.Pool({
  host: process.env.PGHOST || "127.0.0.1",
  port: Number(process.env.PGPORT || 55432),
  database: process.env.PGDATABASE || "autodiagnosticlab",
  user: process.env.PGUSER || "diagnostic",
  password: "diagnostic_dev_password",
  max: 10
})

function simulateHealth(adapter) {
  const latency =
    Math.floor(Math.random() * 20) + 2

  return {
    online: true,
    latency_ms: latency,
    timeout_count: 0,
    dropped_frame_count: 0,
    bus_load_percent:
      Math.floor(Math.random() * 35) + 5,
    status:
      latency > 15
        ? "degraded"
        : "healthy"
  }
}

async function main() {
  const client = await pool.connect()

  try {
    const adapters = await client.query(`
      SELECT
        adapter_key,
        adapter_type,
        transport_family
      FROM runtime_adapters
      ORDER BY adapter_key
    `)

    for (const adapter of adapters.rows) {
      const health =
        simulateHealth(adapter)

      await client.query(
        `
        INSERT INTO runtime_adapter_health (
          adapter_key,
          online,
          last_seen_at,
          latency_ms,
          timeout_count,
          dropped_frame_count,
          bus_load_percent,
          status,
          raw
        )
        VALUES (
          $1,$2,now(),$3,$4,$5,$6,$7,$8
        )
        `,
        [
          adapter.adapter_key,
          health.online,
          health.latency_ms,
          health.timeout_count,
          health.dropped_frame_count,
          health.bus_load_percent,
          health.status,
          {
            adapter,
            health
          }
        ]
      )
    }

    const verify = await client.query(`
      SELECT
        adapter_key,
        online,
        latency_ms,
        timeout_count,
        dropped_frame_count,
        bus_load_percent,
        status,
        created_at
      FROM runtime_adapter_health
      ORDER BY created_at DESC
      LIMIT 20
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

  try {
    await pool.end()
  } catch {}

  process.exitCode = 1
})
