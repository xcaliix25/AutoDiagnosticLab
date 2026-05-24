import fs from "fs"

const f = "./knowledgeDb.js"
let s = fs.readFileSync(f, "utf8")

if (!s.includes("export async function getKnowledgeStats")) {
  s += `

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

  const rows = await dbQuery(\`
    SELECT source_file, domain, capability_types, entry_key, entry_value
    FROM knowledge_entries
    \${where.length ? "WHERE " + where.join(" AND ") : ""}
    ORDER BY domain ASC, source_file ASC
    LIMIT $\${params.length}
  \`, params)

  return { query: q, domain, capability, count: rows.length, results: rows }
}

export async function getEcuModuleByCode(code = "") {
  const rows = await dbQuery(\`
    SELECT code, name, description, raw
    FROM ecu_modules
    WHERE lower(code) = lower($1)
    LIMIT 1
  \`, [code])

  return rows[0] || null
}

export async function listDtcKnowledge(limit = 200) {
  return dbQuery(\`
    SELECT source_file, entry_key, entry_value, raw
    FROM knowledge_entries
    WHERE domain = 'dtc'
    ORDER BY source_file ASC, entry_key ASC
    LIMIT $1
  \`, [Math.max(1, Math.min(Number(limit || 200), 500))])
}
`
}

fs.writeFileSync(f, s)
