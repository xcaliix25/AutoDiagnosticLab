import pg from "pg"

const pool = new pg.Pool({
  host: process.env.PGHOST || "127.0.0.1",
  port: Number(process.env.PGPORT || 55432),
  database: process.env.PGDATABASE || "autodiagnosticlab",
  user: process.env.PGUSER || "diagnostic",
  password: "diagnostic_dev_password",
  max: 10
})

function protocolFlags(protocol) {
  const p = String(protocol || "").toLowerCase()

  return {
    requires_can:
      p.includes("can")
      || p.includes("isotp")
      || p.includes("uds"),

    requires_isotp:
      p.includes("isotp")
      || p.includes("uds"),

    requires_uds:
      p.includes("uds"),

    requires_kwp:
      p.includes("kwp"),

    requires_kline:
      p.includes("kline")
  }
}

function adapterSupports(adapter, req) {
  if (req.requires_can && !adapter.supports_can) {
    return false
  }

  if (req.requires_isotp && !adapter.supports_isotp) {
    return false
  }

  if (req.requires_uds && !adapter.supports_uds) {
    return false
  }

  if (req.requires_kwp && !adapter.supports_kwp) {
    return false
  }

  if (req.requires_kline && !adapter.supports_kline) {
    return false
  }

  return true
}

export async function resolveRuntimeAdapter({
  protocol = "uds_isotp_can",
  preferredAdapter = null,
  readonlyRequired = true
} = {}) {
  const client = await pool.connect()

  try {
    const requirements =
      protocolFlags(protocol)

    const q = await client.query(`
      SELECT *
      FROM runtime_adapters
      ORDER BY
        supports_uds DESC,
        supports_isotp DESC,
        supports_can DESC,
        adapter_key
    `)

    const adapters = q.rows

    let candidates =
      adapters.filter(a =>
        adapterSupports(a, requirements)
      )

    if (readonlyRequired) {
      candidates =
        candidates.filter(a =>
          a.safety_level === "readonly"
        )
    }

    if (preferredAdapter) {
      const preferred =
        candidates.find(a =>
          a.adapter_key === preferredAdapter
        )

      if (preferred) {
        return {
          ok: true,
          selected: preferred,
          fallback_used: false,
          requirements
        }
      }
    }

    const selected =
      candidates[0] || null

    if (!selected) {
      return {
        ok: false,
        blocked: true,
        reason: "NO_COMPATIBLE_RUNTIME_ADAPTER",
        requirements
      }
    }

    return {
      ok: true,
      selected,
      fallback_used: true,
      requirements
    }
  }
  finally {
    client.release()
  }
}

async function main() {
  const uds = await resolveRuntimeAdapter({
    protocol: "uds_isotp_can"
  })

  const kwp = await resolveRuntimeAdapter({
    protocol: "kwp_kline"
  })

  console.log("")
  console.log("UDS:")
  console.dir(uds, { depth: null })

  console.log("")
  console.log("KWP:")
  console.dir(kwp, { depth: null })

  await pool.end()
}

main().catch(async (err) => {
  console.error("[FAIL]", err)

  try {
    await pool.end()
  } catch {}

  process.exitCode = 1
})
