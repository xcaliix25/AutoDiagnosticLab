import pg from "pg"

const pool = new pg.Pool({
  host: process.env.PGHOST || "127.0.0.1",
  port: Number(process.env.PGPORT || 55432),
  database: process.env.PGDATABASE || "autodiagnosticlab",
  user: process.env.PGUSER || "diagnostic",
  password: process.env.PGPASSWORD || "diagnostic_dev_password",
})

async function rows(sql, params = []) {
  const result = await pool.query(sql, params)
  return result.rows
}

async function scalar(sql, params = []) {
  const result = await pool.query(sql, params)
  return Number(result.rows?.[0]?.count || 0)
}

async function tableColumns(tableName) {
  return rows(
    `
    SELECT column_name
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = $1
    ORDER BY ordinal_position
    `,
    [tableName],
  )
}

function pickColumn(columns, candidates) {
  const set = new Set(columns.map((item) => item.column_name))
  return candidates.find((name) => set.has(name)) || null
}

async function countTable(tableName) {
  return scalar(`SELECT count(*) FROM ${tableName}`)
}

export async function getRealDashboard() {
  const [
    vehicleCount,
    ecuCount,
    measurementCount,
    dtcCount,
    serviceFunctionCount,
    wowVehicleCount,
  ] = await Promise.all([
    countTable("diagnostic_vehicle_catalog"),
    countTable("diagnostic_ecu_catalog"),
    countTable("diagnostic_measured_values"),
    countTable("canonical_dtc_normalized"),
    countTable("diagnostic_service_functions"),
    countTable("wow_vehicle_registry"),
  ])

  const vehicle = await rows(`
    SELECT brand, platform_code, model_name, vehicle_type, source_system
    FROM diagnostic_vehicle_catalog
    WHERE brand IS NOT NULL
      AND model_name IS NOT NULL
      AND length(model_name) BETWEEN 3 AND 80
    ORDER BY created_at DESC
    LIMIT 1
  `)

  return {
    systemStatus: "REAL_DATA_READY",
    adapterConnected: false,
    runtimeMode: "NO_OBD_ADAPTER_CONNECTED",
    vehicleCount,
    ecuCount,
    measurementCount,
    dtcCount,
    serviceFunctionCount,
    wowVehicleCount,
    activeErrors: 0,
    batteryVoltage: null,
    vehicle: vehicle[0] || null,
  }
}

export async function listVehicleBrands() {
  return rows(`
    SELECT canonical_brand AS brand, count(*)::int AS count
    FROM canonical_vehicle_catalog
    GROUP BY canonical_brand
    ORDER BY canonical_brand
  `)
}

export async function listRealVehicles({ limit = 100, brand = "", q = "" } = {}) {
  const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), 1000)

  return rows(
    `
    SELECT
      id::text AS id,
      canonical_brand AS brand,
      platform_code,
      canonical_model AS model_name,
      production_years AS vehicle_type,
      source_system,
      raw_model AS source_entry_key,
      source_table
    FROM canonical_vehicle_catalog
    WHERE ($1 = '' OR canonical_brand ILIKE $1)
      AND (
        $2 = ''
        OR canonical_brand ILIKE $2
        OR canonical_model ILIKE $2
        OR platform_code ILIKE $2
        OR production_years ILIKE $2
      )
    ORDER BY canonical_brand, canonical_model, platform_code
    LIMIT $3
    `,
    [
      brand ? brand : "",
      q ? `%${q}%` : "",
      safeLimit,
    ],
  )
}

export async function listVehicleModels({ brand = "", q = "", limit = 500 } = {}) {
  const safeLimit = Math.min(Math.max(Number(limit) || 500, 1), 2000)

  return rows(
    `
    SELECT
      canonical_brand AS brand,
      canonical_model AS model_name,
      platform_code,
      production_years AS vehicle_type,
      source_system
    FROM canonical_vehicle_catalog
    WHERE ($1 = '' OR canonical_brand ILIKE $1)
      AND (
        $2 = ''
        OR canonical_model ILIKE $2
        OR platform_code ILIKE $2
        OR production_years ILIKE $2
      )
    ORDER BY canonical_brand, canonical_model, platform_code
    LIMIT $3
    `,
    [
      brand ? brand : "",
      q ? `%${q}%` : "",
      safeLimit,
    ],
  )
}

export async function listRealEcus(limit = 200) {
  return rows(
    `
    SELECT
      id,
      ecu_key,
      canonical_name,
      short_label,
      subsystem,
      protocol_family,
      has_measured_values,
      has_actuators,
      has_configuration,
      has_identification,
      source_system
    FROM diagnostic_ecu_catalog
    ORDER BY ecu_key
    LIMIT $1
    `,
    [limit],
  )
}

export async function listRealMeasurements(limit = 200) {
  return rows(
    `
    SELECT id, source_file, language, raw_key, label, normalized_label
    FROM diagnostic_measured_values
    WHERE label IS NOT NULL
      AND length(label) BETWEEN 2 AND 120
    ORDER BY language, label
    LIMIT $1
    `,
    [limit],
  )
}

export async function listRealDtcs(limit = 200) {
  const columns = await tableColumns("canonical_dtc_normalized")

  const codeCol = pickColumn(columns, ["dtc_code", "code", "fault_code", "dtc"])
  const titleCol = pickColumn(columns, ["title", "message", "description", "text", "label", "raw_text"])
  const sourceCol = pickColumn(columns, ["source_system", "source_file", "source"])

  if (!codeCol) {
    return []
  }

  const titleExpr = titleCol ? `"${titleCol}"` : "NULL"
  const sourceExpr = sourceCol ? `"${sourceCol}"` : "NULL"

  return rows(
    `
    SELECT
      "${codeCol}" AS code,
      ${titleExpr} AS message,
      ${sourceExpr} AS source
    FROM canonical_dtc_normalized
    WHERE "${codeCol}" IS NOT NULL
      AND "${codeCol}"::text ~ '^[A-Z0-9]{4,8}$'
    ORDER BY "${codeCol}"
    LIMIT $1
    `,
    [limit],
  )
}

export async function getRealLiveData() {
  return {
    connected: false,
    adapter: null,
    source: "NO_OBD_ADAPTER_CONNECTED",
    rpm: null,
    coolantTemp: null,
    batteryVoltage: null,
    fuelPressure: null,
    throttle: null,
  }
}

export async function getRealScanStatus() {
  return {
    active: false,
    progress: 0,
    currentEcu: null,
    startedAt: null,
    completedAt: null,
    detectedEcus: [],
    blocked: true,
    reason: "NO_OBD_ADAPTER_CONNECTED",
  }
}

export async function startRealScan() {
  return {
    started: false,
    status: "blocked",
    reason: "NO_OBD_ADAPTER_CONNECTED",
  }
}



export async function getRealEcuDetail(ecuKey = "") {
  return row(
    `
    SELECT
      raw_ecu_family,
      canonical_family,
      canonical_type,
      supplier,
      inferred_brand,
      platform_tokens,
      vehicle_family_tokens,
      runtime_risk,
      supports_coding,
      supports_flash,
      supports_adaptation,
      supports_live_data,
      source_system
    FROM canonical_ecu_variants
    WHERE canonical_family ILIKE $1
       OR raw_ecu_family ILIKE $1
    ORDER BY
      supports_flash DESC,
      supports_coding DESC,
      runtime_risk DESC
    LIMIT 1
    `,
    [`%${ecuKey}%`],
  )
}
