import pg from "pg"
import { resolveRuntimeAdapter } from "./runtimeAdapterResolver.js"

const pool = new pg.Pool({
  host: process.env.PGHOST || "127.0.0.1",
  port: Number(process.env.PGPORT || 55432),
  database: process.env.PGDATABASE || "autodiagnosticlab",
  user: process.env.PGUSER || "diagnostic",
  password: "diagnostic_dev_password",
  max: 10
})

async function getAdapterHealth(client, adapterKey) {
  const q = await client.query(
    `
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
    WHERE adapter_key = $1
    ORDER BY created_at DESC
    LIMIT 1
    `,
    [adapterKey]
  )

  return q.rows[0] || null
}

function scoreHealth(health) {
  if (!health) return -999

  let score = 100

  if (!health.online) {
    score -= 100
  }

  score -= Number(health.latency_ms || 0)

  score -= Number(health.bus_load_percent || 0) * 0.3

  score -= Number(health.timeout_count || 0) * 10

  score -= Number(health.dropped_frame_count || 0) * 5

  if (health.status === "degraded") {
    score -= 15
  }

  return score
}

async function pickBestAdapter(client, protocol) {
  const resolved =
    await resolveRuntimeAdapter({
      protocol
    })

  if (!resolved.ok) {
    return resolved
  }

  const candidates = await client.query(`
    SELECT
      adapter_key
    FROM runtime_adapters
    WHERE safety_level = 'readonly'
  `)

  const scored = []

  for (const row of candidates.rows) {
    const health =
      await getAdapterHealth(
        client,
        row.adapter_key
      )

    scored.push({
      adapter_key: row.adapter_key,
      health,
      score: scoreHealth(health)
    })
  }

  scored.sort((a, b) =>
    b.score - a.score
  )

  return {
    ok: true,
    selected:
      scored[0] || null,
    scored
  }
}

async function main() {
  const client = await pool.connect()

  try {
    const jobs = await client.query(`
      SELECT
        id,
        ecu_code,
        canonical_key,
        service_code,
        status
      FROM runtime_transport_jobs
      WHERE status = 'ready'
      ORDER BY created_at
      LIMIT 25
    `)

    const scheduled = []

    for (const job of jobs.rows) {
      const adapter =
        await pickBestAdapter(
          client,
          "uds_isotp_can"
        )

      const selected =
        adapter.selected

      await client.query(
        `
        UPDATE runtime_transport_jobs
        SET
          status = 'scheduled',
          runtime_request =
            runtime_request ||
            jsonb_build_object(
              'scheduler',
              jsonb_build_object(
                'adapter_key', $1::text,
                'health_score', $2::numeric
              )
            )
        WHERE id = $3
        `,
        [
          selected?.adapter_key || null,
          selected?.score || null,
          job.id
        ]
      )

      scheduled.push({
        job_id: job.id,
        ecu_code: job.ecu_code,
        adapter: selected?.adapter_key,
        health_score: selected?.score
      })
    }

    console.log("")
    console.table(scheduled)

    const verify = await client.query(`
      SELECT
        id,
        status,
        ecu_code,
        runtime_request -> 'scheduler' AS scheduler
      FROM runtime_transport_jobs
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

