import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";

export type QueryFn = <T = Record<string, unknown>>(
  text: string,
  params?: unknown[],
) => Promise<T[]>;

type Cache = {
  dbPool?: pg.Pool;
  dbLocal?: Promise<PGlite>;
  ready?: Promise<void>;
};

const cache = globalThis as unknown as { roomReservationDb?: Cache };

function state(): Cache {
  cache.roomReservationDb ??= {};
  return cache.roomReservationDb;
}

function databaseUrl(): string {
  return process.env.DATABASE_URL?.trim() ?? "";
}

function pglitePath(): string | undefined {
  if (process.env.PGLITE_DIR === "memory") return undefined;
  if (process.env.PGLITE_DIR) return process.env.PGLITE_DIR;
  if (process.env.NODE_ENV === "production") return undefined;
  return ".pglite";
}

export async function sql<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  await ensureReady();
  if (databaseUrl() !== "") {
    const pool = postgresPool();
    const result = await pool.query(text, params);
    return result.rows as T[];
  }
  const db = await localDb();
  const result = await db.query<T>(text, params);
  return result.rows;
}

export async function withTransaction<T>(fn: (query: QueryFn) => Promise<T>): Promise<T> {
  await ensureReady();
  if (databaseUrl() !== "") {
    const client = await postgresPool().connect();
    try {
      await client.query("begin");
      const query: QueryFn = async (text, params = []) => {
        const result = await client.query(text, params);
        return result.rows as never[];
      };
      const value = await fn(query);
      await client.query("commit");
      return value;
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  }

  const db = await localDb();
  return db.transaction(async (tx) => {
    const query: QueryFn = async (text, params = []) => {
      const result = await tx.query(text, params);
      return result.rows as never[];
    };
    return fn(query);
  });
}

function postgresPool(): pg.Pool {
  const current = state();
  current.dbPool ??= new pg.Pool({ connectionString: databaseUrl(), max: 5 });
  return current.dbPool;
}

async function localDb(): Promise<PGlite> {
  const current = state();
  current.dbLocal ??= startLocal().catch((error: unknown) => {
    current.dbLocal = undefined;
    throw error;
  });
  return current.dbLocal;
}

async function startLocal(): Promise<PGlite> {
  const db = new PGlite(pglitePath());
  try {
    await migratePglite(db);
    return db;
  } catch (error) {
    await db.close().catch(() => undefined);
    throw error;
  }
}

async function migratePglite(db: PGlite): Promise<void> {
  await db.exec("create table if not exists schema_migrations (name text primary key)");
  const done = new Set(
    (await db.query<{ name: string }>("select name from schema_migrations")).rows.map((row) => row.name),
  );
  const files = await migrationFiles();
  for (const file of files.filter((name) => !done.has(name))) {
    const migration = await readFile(`migrations/${file}`, "utf8");
    await db.transaction(async (tx) => {
      await tx.exec(migration);
      await tx.query("insert into schema_migrations (name) values ($1)", [file]);
    });
  }
}

async function ensureReady(): Promise<void> {
  const current = state();
  if (databaseUrl() === "") {
    await localDb();
    return;
  }
  current.ready ??= migratePostgres().catch((error: unknown) => {
    current.ready = undefined;
    throw error;
  });
  await current.ready;
}

async function migratePostgres(): Promise<void> {
  const client = new pg.Client({
    connectionString: process.env.DATABASE_URL_UNPOOLED?.trim() || databaseUrl(),
  });
  await client.connect();
  try {
    await client.query("set lock_timeout = '60s'");
    await client.query("select pg_advisory_lock(7272741)");
    await client.query(
      "create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())",
    );
    const done = new Set(
      (await client.query<{ name: string }>("select name from schema_migrations")).rows.map((row) => row.name),
    );
    for (const file of (await migrationFiles()).filter((name) => !done.has(name))) {
      await client.query("begin");
      try {
        await client.query(await readFile(`migrations/${file}`, "utf8"));
        await client.query("insert into schema_migrations (name) values ($1)", [file]);
        await client.query("commit");
      } catch (error) {
        await client.query("rollback");
        throw error;
      }
    }
  } finally {
    await client.query("select pg_advisory_unlock(7272741)").catch(() => undefined);
    await client.end();
  }
}

async function migrationFiles(): Promise<string[]> {
  return (await readdir("migrations").catch(() => [])).filter((file) => file.endsWith(".sql")).sort();
}
