import { cpSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

const dataDir = process.env.DATA_DIR;
const destRoot = process.argv[2];

if (!dataDir || !destRoot || destRoot.includes("'")) {
  console.error("Użycie: DATA_DIR=/var/lib/wtk-events node scripts/backup.mjs /var/backups/wtk-events");
  process.exit(1);
}

const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const dest = join(destRoot, stamp);
mkdirSync(dest, { recursive: true });
const database = new DatabaseSync(join(dataDir, "events.db"));
const target = join(dest, "events.db").replaceAll("'", "''");
database.exec(`vacuum into '${target}'`);
database.close();
cpSync(join(dataDir, "uploads"), join(dest, "uploads"), { recursive: true });
console.log(dest);
