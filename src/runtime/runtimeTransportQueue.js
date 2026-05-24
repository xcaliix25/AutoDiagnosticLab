import pg from "pg"
import { buildSafeCanRuntimeJob } from "./transport/canSocketTransport.js"
import { closeIsotpRuntimePool } from "./can/isotpRuntime.js"

const pool = new pg.Pool({
  host: process.env.PGHOST || "127.0.0.1",
  port: Number(process.env.PGPORT || 55432),
  database: process.env.PGDATABASE || "autodiagnosticlab",
  user: process.env.PGUSER || "diagnostic",
  password: "diagnostic_dev_password",
  max: 10
})

export async function createRuntimeTransportJob(payload, options = {}) {
  const client = await pool.connect()

  try {
    const result = await buildSafeCanRuntimeJob(payload, {
      dryRun: true,
      interfaceName: options.interfaceName || "can0"
    })

    const status = result.ok
      ? "ready"
      : "blocked"

    const blockedReason = result.ok
      ? null
      : result.reason || result.detail?.reason || "BLOCKED"

    const inserted = await client.query(
      `
      INSERT INTO runtime_transport_jobs (
        status,
        ecu_code,
        canonical_key,
        service_code,
        did,
        dry_run,
        request_payload,
        runtime_request,
        safety_result,
        tx_frame,
        expected_rx,
        blocked_reason
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
      RETURNING id, status, blocked_reason
      `,
      [
        status,
        payload.ecu_code || null,
        payload.canonical_key || null,
        payload.service_code || null,
        payload.did || null,
        true,
        payload,
        result,
        result.safety || result.detail?.safety || {},
        result.tx_frame || {},
        result.expected_rx || {},
        blockedReason
      ]
    )

    return inserted.rows[0]
  } finally {
    client.release()
  }
}

async function main() {
  const safe = await createRuntimeTransportJob({
    ecu_code: "DME",
    canonical_key: "boost",
    service_code: "0x22",
    did: "0x010B"
  })

  const blocked = await createRuntimeTransportJob({
    ecu_code: "SRS",
    canonical_key: "airbag_driver_stage_1",
    service_code: "0x2E",
    did: "0xF190"
  })

  console.log("")
  console.table([safe, blocked])

  await pool.end()
  await closeIsotpRuntimePool()
}

main().catch(async (err) => {
  console.error("[FAIL]", err)

  try { await pool.end() } catch {}
  try { await closeIsotpRuntimePool() } catch {}

  process.exitCode = 1
})
