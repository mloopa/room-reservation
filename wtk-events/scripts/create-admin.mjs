import { createAdmin } from "../src/auth.mjs";
import { openDatabase } from "../src/db.mjs";

const dataDir = process.env.DATA_DIR;
const username = process.env.WTK_ADMIN_USER || "";
const password = process.env.WTK_ADMIN_PASSWORD || "";

if (!dataDir) {
  console.error("Ustaw DATA_DIR na katalog bazy.");
  process.exit(1);
}

const db = openDatabase(dataDir);
try {
  createAdmin(db, username, password);
  console.log(`Zapisano konto ${username.trim().toLowerCase()}.`);
} catch (error) {
  console.error(error instanceof Error ? error.message : "Nie udało się zapisać konta.");
  process.exit(1);
} finally {
  db.close();
}
