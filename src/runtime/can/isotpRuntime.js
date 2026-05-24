import pg from "pg"
import { evaluateRuntimeSafety } from "../runtimeSafetyFirewall.js"
import { parseIsoTpFrame, reassembleIsoTpFrames } from "./isotpMultiframe.js"

const pool = new pg.Pool({

  host: process.env.PGHOST || "127.0.0.1",
  port: Number(process.env.PGPORT || 55432),
  database: process.env.PGDATABASE || "autodiagnosticlab",
  user: process.env.PGUSER || "diagnostic",
  password: "diagnostic_dev_password",
  max: 10
})

function hexByte(v) {
  return Number.parseInt(String(v).replace(/^0x/i, ""), 16)
}

function normalizeHex(v) {
  const raw = String(v || "").trim()
  if (!raw || raw === "unknown") return null
  return raw.startsWith("0x") ? raw.toUpperCase() : `0x${raw.toUpperCase()}`
}

function buildSingleFrame(payloadBytes) {
  if (!Array.isArray(payloadBytes)) {
    throw new Error("payloadBytes must be an array")
  }

  if (payloadBytes.length > 7) {
    throw new Error("Only ISO-TP single frame supported in V1")
  }

  return [
    payloadBytes.length,
    ...payloadBytes,
    ...Array(Math.max(0, 7 - payloadBytes.length)).fill(0)
  ]
}

function buildUdsPayload(serviceCode, did = null) {
  const payload = [hexByte(serviceCode)]

  if (did) {
    const clean = String(did).replace(/^0x/i, "").padStart(4, "0")
    payload.push(
      Number.parseInt(clean.slice(0, 2), 16),
      Number.parseInt(clean.slice(2, 4), 16)
    )
  }

  return payload
}

function parseNegativeResponse(bytes) {
  if (!Array.isArray(bytes) || bytes.length < 3) return null

  if (bytes[0] !== 0x7f) return null

  return {
    negative: true,
    service_code: `0x${bytes[1].toString(16).toUpperCase().padStart(2, "0")}`,
    nrc: `0x${bytes[2].toString(16).toUpperCase().padStart(2, "0")}`
  }
}

async function resolveRoute(client, ecuCode, serviceCode) {
  const q = await client.query(
    `
    SELECT
      v.ecu_code,
      v.display_name,
      s.service_code,
      s.service_name,
      s.readonly_safe,
      s.risk_level,
      a.request_address,
      a.response_address,
      a.functional_address,
      a.bus
    FROM ecu_variants v
    JOIN ecu_service_profiles s
      ON s.ecu_variant_id = v.id
    LEFT JOIN ecu_address_profiles a
      ON a.ecu_variant_id = v.id
    WHERE v.ecu_code = $1
      AND s.service_code = $2
    ORDER BY
      CASE WHEN a.request_address IS NULL OR a.request_address = 'unknown' THEN 1 ELSE 0 END,
      v.confidence DESC
    LIMIT 1
    `,
    [ecuCode, serviceCode]
  )

  return q.rows[0] || null
}

export async function buildIsotpRuntimeRequest(payload) {
  const client = await pool.connect()

  try {
    const route = await resolveRoute(
      client,
      payload.ecu_code,
      payload.service_code
    )

    if (!route) {
      return {
        ok: false,
        blocked: true,
        reason: "ECU_ROUTE_OR_SERVICE_NOT_FOUND"
      }
    }

    const safety = await evaluateRuntimeSafety({
      canonical_key: payload.canonical_key,
      service_code: payload.service_code
    })

    if (safety.blocked && payload.mode !== "unsafe") {
      return {
        ok: false,
        blocked: true,
        reason: "RUNTIME_SAFETY_FIREWALL_BLOCK",
        safety
      }
    }

    const requestId = normalizeHex(route.request_address)
    const responseId = normalizeHex(route.response_address)

    if (!requestId || !responseId) {
      return {
        ok: false,
        blocked: true,
        reason: "ECU_ADDRESS_UNRESOLVED",
        route
      }
    }

    const udsPayload = buildUdsPayload(
      payload.service_code,
      payload.did || null
    )

    const isotpFrame = buildSingleFrame(udsPayload)

    return {
      ok: true,
      blocked: false,
      transport: {
        bus: route.bus || "CAN",
        protocol: "ISO-TP",
        request_id: requestId,
        response_id: responseId,
        functional_id: normalizeHex(route.functional_address),
        timeout_ms: payload.timeout_ms || 1500,
        retries: payload.retries || 1
      },
      uds: {
        ecu_code: route.ecu_code,
        ecu_name: route.display_name,
        service_code: route.service_code,
        service_name: route.service_name,
        did: payload.did || null,
        payload_bytes: udsPayload,
        isotp_single_frame: isotpFrame
      },
      safety
    }
  } finally {
    client.release()
  }
}

export function parseIsotpUdsResponse(frameBytes) {
  const parsed = parseIsoTpFrame(frameBytes)

  if (!parsed.ok) {
    return parsed
  }

  if (parsed.type === "SINGLE_FRAME") {
    const negative = parseNegativeResponse(parsed.payload)

    if (negative) {
      return {
        ok: false,
        negative_response: negative,
        raw_payload: parsed.payload
      }
    }

    return {
      ok: true,
      frame_type: parsed.type,
      payload: parsed.payload,
      positive_service: parsed.payload[0]
        ? `0x${parsed.payload[0].toString(16).toUpperCase().padStart(2, "0")}`
        : null
    }
  }

  return {
    ok: true,
    frame_type: parsed.type,
    parsed
  }
}

export function parseIsotpUdsFrames(frames) {
  const assembled = reassembleIsoTpFrames(frames)

  if (!assembled.ok) {
    return assembled
  }

  const negative = parseNegativeResponse(assembled.payload)

  if (negative) {
    return {
      ok: false,
      negative_response: negative,
      raw_payload: assembled.payload
    }
  }

  return {
    ok: true,
    frame_type: "MULTIFRAME",
    total_length: assembled.total_length,
    payload: assembled.payload,
    positive_service: assembled.payload[0]
      ? `0x${assembled.payload[0].toString(16).toUpperCase().padStart(2, "0")}`
      : null
  }
}

export async function closeIsotpRuntimePool() {
  await pool.end()
}

