import pg from "pg"

const client = new pg.Client({
  host: "127.0.0.1",
  port: 55432,
  database: "autodiagnosticlab",
  user: "diagnostic",
  password: "diagnostic_dev_password"
})

await client.connect()

console.log("== CLEAR V128 DTC DATA ==")

await client.query("TRUNCATE wow_dtc_entities RESTART IDENTITY")

console.log("== INSERT DTC CODES/TEXT TOKENS ==")

const inserted = await client.query(`
  INSERT INTO wow_dtc_entities (
    dtc_code,
    dtc_text,
    source_file,
    data_role,
    token_type,
    token_count
  )
  SELECT DISTINCT
    CASE
      WHEN token ~ '^[PBCU][0-9A-F]{4}$' THEN token
      WHEN token ~ '^[0-9]{4,5}$' THEN token
      ELSE NULL
    END AS dtc_code,
    CASE
      WHEN token !~ '^[PBCU][0-9A-F]{4}$'
       AND token !~ '^[0-9]{4,5}$'
      THEN token
      ELSE NULL
    END AS dtc_text,
    file_name,
    data_role,
    token_type,
    token_count
  FROM wow_binary_tokens
  WHERE (
      lower(file_name) LIKE '%dtc%'
      OR lower(file_name) LIKE '%fault%'
      OR lower(file_name) LIKE '%eobd%'
      OR data_role = 'DTC_KNOWLEDGE'
    )
    AND token_count >= 1
    AND length(token) BETWEEN 3 AND 160
    AND token !~ '^[[:punct:]]+$'
  ON CONFLICT DO NOTHING
  RETURNING id
`)

console.log("DTC_ENTITIES_INSERTED:", inserted.rowCount)

const stats = await client.query(`
  SELECT
    source_file,
    COUNT(*) AS rows,
    COUNT(*) FILTER (WHERE dtc_code IS NOT NULL) AS codes,
    COUNT(*) FILTER (WHERE dtc_text IS NOT NULL) AS texts
  FROM wow_dtc_entities
  GROUP BY source_file
  ORDER BY rows DESC
  LIMIT 40
`)

console.table(stats.rows)

await client.end()
