import pg from "pg"

const client = new pg.Client({
  host: "127.0.0.1",
  port: 55432,
  database: "autodiagnosticlab",
  user: "diagnostic",
  password: "diagnostic_dev_password"
})

function norm(v) {
  return String(v || "")
    .replace(/^\$+/, "")
    .replace(/^[._-]+/, "")
    .replace(/[^\p{L}\p{N}/+\-. ]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
}

function isGarbage(v, type) {
  if (!v) return true
  if (v.length < 2) return true
  if (/^PDBE$/i.test(v)) return true
  if (/^[a-zA-Z0-9_$./\\-]{3,8}$/.test(v) && /[a-z]/.test(v) && /[A-Z]/.test(v) && type === "MODEL") return true
  if (/^[._$\\/-]*[a-zA-Z0-9]{2,8}[._$\\/-]*$/.test(v) && type === "MODEL" && !/[ -]/.test(v)) return true
  if (/^(display|status|control|test|sensor|engine|speed|bank|idle|rear|front|left|right|value|possible|specified|installed|service|voltage|temperature|pressure|signal|switch|load)$/i.test(v) && type === "MODEL") return true
  return false
}

function confidence(type, value, hits, sources) {
  let c = 1
  if (hits >= 100) c += 2
  if (hits >= 1000) c += 2
  if (sources >= 2) c += 1
  if (type === "BRAND") c += 5
  if (type === "DTC_RELATION") c += 4
  if (type === "DTC" && /^[PBCU][0-9A-F]{4}$/i.test(value)) c += 4
  if (type === "ENGINE_DISPLACEMENT" || type === "ENGINE_POWER") c += 4
  if (type === "PLATFORM" && value.includes("/")) c += 3
  return Math.min(c, 10)
}

await client.connect()

console.log("== CLEAR CANONICAL ==")
await client.query("TRUNCATE canonical_diagnostic_entities RESTART IDENTITY")

console.log("== LOAD UNIFIED ENTITIES ==")

const rows = await client.query(`
  SELECT
    entity_type,
    raw_value,
    normalized_value,
    source_file,
    COALESCE(token_count, 1) AS token_count
  FROM unified_diagnostic_entities
  WHERE raw_value IS NOT NULL
`)

console.log("RAW:", rows.rowCount)

const map = new Map()

for (const r of rows.rows) {
  const raw = String(r.raw_value || "").trim()
  const type = r.entity_type

  if (isGarbage(raw, type)) continue

  const key = `${type}::${norm(raw)}`
  if (!key.endsWith("::")) {
    if (!map.has(key)) {
      map.set(key, {
        type,
        canonical: norm(raw),
        display: raw.replace(/^\$+/, "").trim(),
        hits: 0,
        sources: new Set(),
        examples: new Map()
      })
    }

    const item = map.get(key)
    item.hits += Number(r.token_count || 1)
    if (r.source_file) item.sources.add(r.source_file)
    item.examples.set(raw, (item.examples.get(raw) || 0) + Number(r.token_count || 1))
  }
}

console.log("CANONICAL_CANDIDATES:", map.size)

let inserted = 0

for (const item of map.values()) {
  const sortedExamples = [...item.examples.entries()].sort((a, b) => b[1] - a[1])
  const display = sortedExamples[0]?.[0] || item.display
  const sourceCount = item.sources.size
  const conf = confidence(item.type, display, item.hits, sourceCount)

  await client.query(`
    INSERT INTO canonical_diagnostic_entities (
      entity_type,
      canonical_value,
      display_value,
      source_count,
      total_hits,
      confidence,
      metadata
    )
    VALUES ($1,$2,$3,$4,$5,$6,$7)
    ON CONFLICT (entity_type, canonical_value) DO UPDATE SET
      display_value = EXCLUDED.display_value,
      source_count = EXCLUDED.source_count,
      total_hits = EXCLUDED.total_hits,
      confidence = EXCLUDED.confidence,
      metadata = EXCLUDED.metadata
  `, [
    item.type,
    item.canonical,
    display,
    sourceCount,
    item.hits,
    conf,
    JSON.stringify({
      examples: sortedExamples.slice(0, 5).map(([value, hits]) => ({ value, hits })),
      sources: [...item.sources].slice(0, 20)
    })
  ])

  inserted++
  if (inserted % 10000 === 0) console.log("INSERTED:", inserted)
}

console.log("TOTAL_CANONICAL_INSERTED:", inserted)

const stats = await client.query(`
  SELECT entity_type, COUNT(*) AS rows, AVG(confidence) AS avg_confidence
  FROM canonical_diagnostic_entities
  GROUP BY entity_type
  ORDER BY rows DESC
`)

console.table(stats.rows)

await client.end()
