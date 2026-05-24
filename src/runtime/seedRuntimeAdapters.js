import pg from "pg"

const pool = new pg.Pool({
  host: process.env.PGHOST || "127.0.0.1",
  port: Number(process.env.PGPORT || 55432),
  database: process.env.PGDATABASE || "autodiagnosticlab",
  user: process.env.PGUSER || "diagnostic",
  password: "diagnostic_dev_password",
  max: 10
})

const adapters = [
  {
    adapter_key: "socketcan_can0",
    adapter_name: "SocketCAN can0",
    adapter_type: "socketcan",
    transport_family: "can",
    default_interface: "can0",
    supports_can: true,
    supports_isotp: true,
    supports_uds: true,
    supports_kwp: false,
    supports_kline: false,
    supports_j2534: false
  },
  {
    adapter_key: "elm327_serial",
    adapter_name: "ELM327 Serial",
    adapter_type: "elm327",
    transport_family: "serial_obd",
    default_interface: "COM_AUTO",
    supports_can: true,
    supports_isotp: false,
    supports_uds: false,
    supports_kwp: true,
    supports_kline: true,
    supports_j2534: false
  },
  {
    adapter_key: "stn_serial",
    adapter_name: "STN Enhanced Serial",
    adapter_type: "stn",
    transport_family: "serial_obd",
    default_interface: "COM_AUTO",
    supports_can: true,
    supports_isotp: true,
    supports_uds: true,
    supports_kwp: true,
    supports_kline: true,
    supports_j2534: false
  },
  {
    adapter_key: "j2534_passthru",
    adapter_name: "J2534 PassThru",
    adapter_type: "j2534",
    transport_family: "passthru",
    default_interface: "PASSTHRU_AUTO",
    supports_can: true,
    supports_isotp: true,
    supports_uds: true,
    supports_kwp: true,
    supports_kline: true,
    supports_j2534: true
  },
  {
    adapter_key: "canable_usb",
    adapter_name: "CANable USB CAN",
    adapter_type: "usb_can",
    transport_family: "can",
    default_interface: "slcan0",
    supports_can: true,
    supports_isotp: true,
    supports_uds: true,
    supports_kwp: false,
    supports_kline: false,
    supports_j2534: false
  }
]

async function main() {
  const client = await pool.connect()

  try {
    for (const a of adapters) {
      await client.query(
        `
        INSERT INTO runtime_adapters (
          adapter_key,
          adapter_name,
          adapter_type,
          transport_family,
          default_interface,
          supports_can,
          supports_isotp,
          supports_uds,
          supports_kwp,
          supports_kline,
          supports_j2534,
          live_enabled,
          dry_run_default,
          safety_level,
          raw
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
        ON CONFLICT (adapter_key)
        DO UPDATE SET
          adapter_name = EXCLUDED.adapter_name,
          adapter_type = EXCLUDED.adapter_type,
          transport_family = EXCLUDED.transport_family,
          default_interface = EXCLUDED.default_interface,
          supports_can = EXCLUDED.supports_can,
          supports_isotp = EXCLUDED.supports_isotp,
          supports_uds = EXCLUDED.supports_uds,
          supports_kwp = EXCLUDED.supports_kwp,
          supports_kline = EXCLUDED.supports_kline,
          supports_j2534 = EXCLUDED.supports_j2534,
          raw = EXCLUDED.raw
        `,
        [
          a.adapter_key,
          a.adapter_name,
          a.adapter_type,
          a.transport_family,
          a.default_interface,
          a.supports_can,
          a.supports_isotp,
          a.supports_uds,
          a.supports_kwp,
          a.supports_kline,
          a.supports_j2534,
          false,
          true,
          "readonly",
          a
        ]
      )
    }

    const verify = await client.query(`
      SELECT
        adapter_key,
        adapter_type,
        transport_family,
        supports_can,
        supports_isotp,
        supports_uds,
        supports_kwp,
        supports_kline,
        supports_j2534,
        live_enabled,
        dry_run_default,
        safety_level
      FROM runtime_adapters
      ORDER BY adapter_key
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
  try { await pool.end() } catch {}
  process.exitCode = 1
})
