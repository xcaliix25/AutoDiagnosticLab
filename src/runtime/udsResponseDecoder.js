import pg from "pg"

const pool = new pg.Pool({
  host: process.env.PGHOST || "127.0.0.1",
  port: Number(process.env.PGPORT || 55432),
  database: process.env.PGDATABASE || "autodiagnosticlab",
  user: process.env.PGUSER || "diagnostic",
  password: "diagnostic_dev_password",
  max: 10
})

function bytesToHex(bytes) {
  return bytes
    .map(v =>
      v.toString(16)
        .toUpperCase()
        .padStart(2, "0")
    )
    .join(" ")
}

function ascii(bytes) {
  return Buffer.from(bytes)
    .toString("ascii")
    .replace(/[^\x20-\x7E]/g, "")
}

function uint(bytes) {
  let value = 0

  for (const b of bytes) {
    value = (value << 8) | b
  }

  return value
}

async function resolveProfile(
  canonicalKey
) {
  const client = await pool.connect()

  try {
    const q = await client.query(
      `
      SELECT *
      FROM telemetry_measurement_profiles
      WHERE canonical_key = $1
      LIMIT 1
      `,
      [canonicalKey]
    )

    return q.rows[0] || null
  }
  finally {
    client.release()
  }
}

function applyScaling(
  raw,
  profile
) {
  const scale =
    Number(profile.scale || 1)

  const offset =
    Number(profile.offset_value || 0)

  return Number(
    (
      raw * scale + offset
    ).toFixed(3)
  )
}

async function decodeBoost(
  payload
) {
  const profile =
    await resolveProfile("boost")

  const raw =
    uint(payload)

  const scaled =
    applyScaling(
      raw,
      profile
    )

  return {
    type: "boost_pressure",
    raw,
    value: scaled,
    unit: profile?.unit || "bar",
    profile
  }
}

async function decodeVin(
  payload
) {
  return {
    type: "vin",
    value: ascii(payload)
  }
}

export async function decodeUdsResponse({
  service_code,
  did,
  payload
}) {
  if (
    !Array.isArray(payload)
  ) {
    return {
      ok: false,
      error: "INVALID_PAYLOAD"
    }
  }

  const didKey =
    `0x${String(did || "")
      .replace(/^0x/i, "")
      .toUpperCase()}`

  if (didKey === "0xF190") {
    return {
      ok: true,
      decoder: "VIN",
      decoded:
        await decodeVin(payload)
    }
  }

  if (
    didKey === "0x010B"
    || didKey === "0x116B"
  ) {
    return {
      ok: true,
      decoder: "BOOST",
      decoded:
        await decodeBoost(payload)
    }
  }

  if (
    payload.every(v =>
      v >= 0x20 &&
      v <= 0x7E
    )
  ) {
    return {
      ok: true,
      decoder: "ASCII",
      decoded: {
        type: "ascii",
        value: ascii(payload)
      }
    }
  }

  return {
    ok: true,
    decoder: "RAW_HEX",
    decoded: {
      hex:
        bytesToHex(payload),
      bytes: payload
    }
  }
}

async function main() {
  const boost =
    await decodeUdsResponse({
      service_code: "0x22",
      did: "0x010B",
      payload: [0x01,0x7C]
    })

  console.log("")
  console.dir(boost, {
    depth: null
  })

  await pool.end()
}

main().catch(async (err) => {
  console.error("[FAIL]", err)

  try {
    await pool.end()
  } catch {}

  process.exitCode = 1
})
