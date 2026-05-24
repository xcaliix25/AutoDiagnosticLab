import pg from "pg"
import { decodeUdsResponse } from "./udsResponseDecoder.js"

const pool = new pg.Pool({
  host: process.env.PGHOST || "127.0.0.1",
  port: Number(process.env.PGPORT || 55432),
  database: process.env.PGDATABASE || "autodiagnosticlab",
  user: process.env.PGUSER || "diagnostic",
  password: "diagnostic_dev_password",
  max: 10
})

async function lockNextJob(client) {
  const q = await client.query(`
    UPDATE runtime_transport_jobs
    SET
      status = 'executing',
      executed_at = now()
    WHERE id = (
      SELECT id
      FROM runtime_transport_jobs
      WHERE status = 'scheduled'
      ORDER BY created_at
      LIMIT 1
      FOR UPDATE SKIP LOCKED
    )
    RETURNING *
  `)

  return q.rows[0] || null
}

async function completeJob(
  client,
  jobId,
  responsePayload
) {
  await client.query(
    `
    UPDATE runtime_transport_jobs
    SET
      status = 'completed',
      response_payload = $1
    WHERE id = $2
    `,
    [
      responsePayload,
      jobId
    ]
  )
}

async function failJob(
  client,
  jobId,
  reason
) {
  await client.query(
    `
    UPDATE runtime_transport_jobs
    SET
      status = 'failed',
      blocked_reason = $1
    WHERE id = $2
    `,
    [
      reason,
      jobId
    ]
  )
}

async function simulateExecution(job) {
  return {
    ok: true,
    rx_can_id: "0x7E8",
    response_bytes: [
      0x04,
      0x62,
      0x01,
      0x0B,
      0x7F
    ],
    latency_ms: 12
  }
}

async function main() {
  const client = await pool.connect()

  try {
    const job =
      await lockNextJob(client)

    if (!job) {
      console.log("")
      console.log(
        "No scheduled runtime jobs."
      )

      return
    }

    console.log("")
    console.log("EXECUTING:")
    console.dir({
      id: job.id,
      ecu_code: job.ecu_code,
      service_code: job.service_code
    })

    const result =
      await simulateExecution(job)

    if (!result.ok) {
      await failJob(
        client,
        job.id,
        "EXECUTION_FAILED"
      )

      console.log("")
      console.log("FAILED")

      return
    }

    const runtimeRequest =
      job.runtime_request || {}

    const responseBytes =
      result.response_bytes || []

    const udsPayload =
      responseBytes[0] !== undefined
        ? responseBytes.slice(1)
        : []

    const decoded =
      decodeUdsResponse({
        service_code: job.service_code,
        did: job.did,
        payload: udsPayload.slice(2)
      })

    await completeJob(
      client,
      job.id,
      {
        ...result,
        uds_payload: udsPayload,
        decoded
      }
    )

    console.log("")
    console.log("COMPLETED:")
    console.dir(result, {
      depth: null
    })

    const verify =
      await client.query(`
        SELECT
          id,
          status,
          ecu_code,
          response_payload,
          executed_at
        FROM runtime_transport_jobs
        ORDER BY created_at DESC
        LIMIT 10
      `)

    console.log("")
    console.table(
      verify.rows
    )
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


