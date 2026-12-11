import { createAdmin } from "../src/auth.mjs";
import { openDatabase } from "../src/db.mjs";

const dataDir = process.env.DATA_DIR;
const username = process.env.WTK_ADMIN_USER || "";
const password = process.env.WTK_ADMIN_PASSWORD || "";

if (!dataDir) {
  console.error("Set DATA_DIR to the database directory.");
  process.exit(1);
}

const db = openDatabase(dataDir);
try {
  createAdmin(db, username, password);
  console.log(`Saved account ${username.trim().toLowerCase()}.`);
} catch (error) {
  console.error(error instanceof Error ? error.message : "Could not save the account.");
  process.exit(1);
} finally {
  db.close();
}
