import pg from "pg"

const { Pool } = pg

export const db = new Pool({
  host: "127.0.0.1",
  port: 55432,
  database: "autodiagnosticlab",
  user: "diagnostic",
  password: "diagnostic_dev_password",
  max: 10
})

export async function dbQuery(query, params = []) {
  const result = await db.query(query, params)
  return result.rows
}
