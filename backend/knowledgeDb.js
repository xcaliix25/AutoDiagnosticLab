import { dbQuery } from "./db.js"

export async function searchKnowledgeDb(q = "", limit = 50) {
  const rows = await dbQuery(`
    SELECT
      source_file,
      domain,
      capability_types,
      entry_key,
      entry_value
    FROM knowledge_entries
    WHERE
      to_tsvector(
        'simple',
        coalesce(entry_key,'') || ' ' || coalesce(entry_value,'')
      ) @@ plainto_tsquery('simple', $1)
    ORDER BY domain ASC
    LIMIT $2
  `, [q, limit])

  return {
    query: q,
    count: rows.length,
    results: rows
  }
}

export async function listCapabilities(limit = 200) {
  return dbQuery(`
    SELECT
      capability_type,
      capability_key,
      label,
      safety_level
    FROM ecu_capabilities
    ORDER BY capability_type ASC
    LIMIT $1
  `, [limit])
}

export async function listEcuModules(limit = 200) {
  return dbQuery(`
    SELECT
      code,
      name,
      description
    FROM ecu_modules
    ORDER BY code ASC
    LIMIT $1
  `, [limit])
}

export async function listMeasurements(limit = 200) {
  return dbQuery(`
    SELECT
      measurement_key,
      label,
      category
    FROM measurement_definitions
    ORDER BY measurement_key ASC
    LIMIT $1
  `, [limit])
}


export async function getKnowledgeStats() {
  const [entries, domains, capabilities, ecu, measurements] = await Promise.all([
    dbQuery("SELECT COUNT(*)::int AS count FROM knowledge_entries"),
    dbQuery("SELECT domain, COUNT(*)::int AS count FROM knowledge_entries GROUP BY domain ORDER BY count DESC"),
    dbQuery("SELECT capability_type, COUNT(*)::int AS count FROM ecu_capabilities GROUP BY capability_type ORDER BY count DESC"),
    dbQuery("SELECT COUNT(*)::int AS count FROM ecu_modules"),
    dbQuery("SELECT COUNT(*)::int AS count FROM measurement_definitions")
  ])

  return {
    entries: entries[0]?.count || 0,
    ecuModules: ecu[0]?.count || 0,
    measurements: measurements[0]?.count || 0,
    domains,
    capabilities
  }
}

export async function searchKnowledgeDbAdvanced({ q = "", domain = "", capability = "", limit = 50 } = {}) {
  const params = []
  const where = []

  if (q) {
    params.push(q)
    where.push("to_tsvector('simple', coalesce(entry_key,'') || ' ' || coalesce(entry_value,'')) @@ plainto_tsquery('simple', $" + params.length + ")")
  }

  if (domain) {
    params.push(domain)
    where.push("domain = $" + params.length)
  }

  if (capability) {
    params.push(capability)
    where.push("$" + params.length + " = ANY(capability_types)")
  }

  params.push(Math.max(1, Math.min(Number(limit || 50), 500)))

  const rows = await dbQuery(`
    SELECT source_file, domain, capability_types, entry_key, entry_value
    FROM knowledge_entries
    ${where.length ? "WHERE " + where.join(" AND ") : ""}
    ORDER BY domain ASC, source_file ASC
    LIMIT $${params.length}
  `, params)

  return { query: q, domain, capability, count: rows.length, results: rows }
}

export async function getEcuModuleByCode(code = "") {
  const rows = await dbQuery(`
    SELECT code, name, description, raw
    FROM ecu_modules
    WHERE lower(code) = lower($1)
    LIMIT 1
  `, [code])

  return rows[0] || null
}

export async function listDtcKnowledge(limit = 200) {
  return dbQuery(`
    SELECT source_file, entry_key, entry_value, raw
    FROM knowledge_entries
    WHERE domain = 'dtc'
    ORDER BY source_file ASC, entry_key ASC
    LIMIT $1
  `, [Math.max(1, Math.min(Number(limit || 200), 500))])
}

export async function listEngineEntities() {
  return dbQuery(
    "SELECT entity_key,title,description,safety_level,runtime_allowed FROM engine_entities ORDER BY entity_key ASC"
  )
}

export async function getEngineEntityGraph(entityKey = "", limit = 500) {
  return dbQuery(
    "SELECT entity_key,title,description,safety_level,runtime_allowed,semantic_role,capability_type,capability_key,label,capability_safety_level,confidence FROM engine_entity_read_model WHERE entity_key = $1 ORDER BY semantic_role ASC, capability_key ASC LIMIT $2",
    [entityKey, Math.max(1, Math.min(Number(limit || 500), 1000))]
  )
}


export async function listEngineDependencies(type = "", limit = 300) {
  const params = []
  const where = []
  if (type) {
    params.push(type)
    where.push("dependency_type = $1")
  }
  params.push(Math.max(1, Math.min(Number(limit || 300), 1000)))
  return dbQuery(
    "SELECT dependency_type,confidence,reason,source_key,source_label,source_type,target_key,target_label,target_type FROM engine_dependency_read_model " +
    (where.length ? "WHERE " + where.join(" AND ") + " " : "") +
    "ORDER BY dependency_type ASC, source_key ASC, target_key ASC LIMIT $" + params.length,
    params
  )
}

