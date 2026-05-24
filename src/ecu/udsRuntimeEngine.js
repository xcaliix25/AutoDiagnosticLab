import pg from "pg"

const pool = new pg.Pool({
  host: process.env.PGHOST || "127.0.0.1",
  port: Number(process.env.PGPORT || 55432),
  database: process.env.PGDATABASE || "autodiagnosticlab",
  user: process.env.PGUSER || "diagnostic",
  password: "diagnostic_dev_password",
  max: 10
})

function hexToBytes(hex) {
  return hex
    .replace(/^0x/i, "")
    .match(/.{1,2}/g)
    ?.map(v => parseInt(v, 16)) || []
}

function buildUdsFrame(serviceCode) {
  return [hexToBytes(serviceCode)[0]]
}

function buildSessionFrame(sessionType) {
  const map = {
    default: 0x01,
    extended: 0x03,
    programming: 0x02
  }

  return [0x10, map[sessionType] || 0x01]
}

export async function buildRuntimeRequest(payload) {
  const client = await pool.connect()

  try {
    const query = await client.query(
      `
      SELECT
        v.ecu_code,
        v.display_name,

        s.service_code,
        s.service_name,
        s.session_type,
        s.readonly_safe,
        s.risk_level,

        i.protocol,
        i.transport,
        i.security_profile,

        a.request_address,
        a.response_address,
        a.functional_address

      FROM ecu_service_profiles s

      JOIN ecu_variants v
        ON v.id = s.ecu_variant_id

      LEFT JOIN ecu_identification_signatures i
        ON i.ecu_variant_id = v.id

      LEFT JOIN ecu_address_profiles a
        ON a.ecu_variant_id = v.id

      WHERE v.ecu_code = $1
      AND s.service_code = $2

      LIMIT 1
      `,
      [
        payload.ecu_code,
        payload.service_code
      ]
    )

    if (!query.rows.length) {
      return {
        ok: false,
        error: "SERVICE_PROFILE_NOT_FOUND"
      }
    }

    const row = query.rows[0]

    if (
      payload.mode !== "unsafe"
      && row.readonly_safe === false
    ) {
      return {
        ok: false,
        blocked: true,
        reason: "UNSAFE_SERVICE_BLOCKED",
        risk_level: row.risk_level,
        service: row.service_name
      }
    }

    const sessionFrame =
      buildSessionFrame(row.session_type)

    const udsFrame =
      buildUdsFrame(row.service_code)

    return {
      ok: true,

      runtime: {
        ecu_code: row.ecu_code,
        display_name: row.display_name,

        protocol: row.protocol,
        transport: row.transport,

        request_address: row.request_address,
        response_address: row.response_address,
        functional_address: row.functional_address,

        security_profile: row.security_profile,

        service_code: row.service_code,
        service_name: row.service_name,

        session_type: row.session_type,
        readonly_safe: row.readonly_safe,
        risk_level: row.risk_level,

        session_frame: sessionFrame,
        uds_frame: udsFrame
      }
    }
  }
  finally {
    client.release()
  }
}

async function demo() {
  const safeRead = await buildRuntimeRequest({
    ecu_code: "DME",
    service_code: "0x22"
  })

  console.log("")
  console.log("SAFE READ:")
  console.dir(safeRead, { depth: null })

  const blockedWrite = await buildRuntimeRequest({
    ecu_code: "DME",
    service_code: "0x2E"
  })

  console.log("")
  console.log("BLOCKED WRITE:")
  console.dir(blockedWrite, { depth: null })

  const unsafeWrite = await buildRuntimeRequest({
    ecu_code: "DME",
    service_code: "0x2E",
    mode: "unsafe"
  })

  console.log("")
  console.log("UNSAFE MODE:")
  console.dir(unsafeWrite, { depth: null })

  await pool.end()
}

if (process.argv.includes("--demo")) {
  demo().catch(async (err) => {
    console.error("[FAIL]", err)

    try {
      await pool.end()
    } catch {}

    process.exitCode = 1
  })
}
