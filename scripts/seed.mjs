import { readFile } from "node:fs/promises";
import pg from "pg";

const url = process.env.DATABASE_URL?.trim() ?? "";
if (url === "") {
  console.log("seed: bez DATABASE_URL sale demonstracyjne wstawia migracja przy starcie lokalnej bazy PGlite");
  process.exit(0);
}

const sql = await readFile("migrations/002_seed_demo_rooms.sql", "utf8");
const client = new pg.Client({ connectionString: process.env.DATABASE_URL_UNPOOLED?.trim() || url });
await client.connect();
try {
  await client.query(sql);
  console.log("seed: sale demonstracyjne są w bazie");
} finally {
  await client.end();
}
