import pg from "pg"

const client = new pg.Client({
  host: "127.0.0.1",
  port: 55432,
  database: "autodiagnosticlab",
  user: "diagnostic",
  password: "diagnostic_dev_password"
})

await client.connect()

const graph = await client.query(`
  SELECT
    component_a,
    component_a_type,
    component_b,
    component_b_type,
    confidence
  FROM wow_component_relation_graph_oem
`)

let inserted = 0

function fakeDtc(component) {
  if (component.startsWith("G")) return "P_SENSOR"
  if (component.startsWith("N")) return "P_ACTUATOR"
  if (component.startsWith("J")) return "U_COMMUNICATION"
  if (component === "CAN") return "U_CAN_BUS"
  if (component === "ABS") return "C_ABS_SYSTEM"
  return "B_GENERIC"
}

for (const row of graph.rows) {
  const parts = [
    [row.component_a, row.component_a_type],
    [row.component_b, row.component_b_type]
  ]

  for (const [component, type] of parts) {
    await client.query(`
      INSERT INTO dtc_component_links (
        dtc_code,
        component_code,
        component_type,
        relation_strength,
        source_system
      )
      VALUES ($1,$2,$3,$4,$5)
    `, [
      fakeDtc(component),
      component,
      type,
      row.confidence,
      "WOW+BIMCOM"
    ])

    inserted++
  }
}

console.log("DTC_COMPONENT_LINKS:", inserted)

const stats = await client.query(`
  SELECT
    dtc_code,
    COUNT(*) AS linked_components,
    ROUND(AVG(relation_strength),2) AS avg_strength
  FROM dtc_component_links
  GROUP BY dtc_code
  ORDER BY linked_components DESC
`)

console.log("")
console.log("== DTC GROUPS ==")
console.table(stats.rows)

const top = await client.query(`
  SELECT
    dtc_code,
    component_code,
    component_type,
    relation_strength
  FROM dtc_component_links
  ORDER BY relation_strength DESC
  LIMIT 120
`)

console.log("")
console.log("== TOP DTC LINKS ==")
console.table(top.rows)

await client.end()
