import "server-only";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { config } from "@/lib/config";
import * as schema from "./schema";

/**
 * Opens a local file or a hosted libSQL database.
 *
 * Use `db.batch` for writes that belong together, not `db.transaction`. With a
 * local file every query is synchronous, so a second writer waiting on an open
 * transaction would block the thread that has to finish it.
 */
export function openDatabase(url: string, authToken?: string) {
  if (url.startsWith("file:")) {
    const file = url.slice("file:".length).replace(/^\/\/(?=\/)/, "").split("?")[0]!;
    mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  }
  const client = createClient({ url, authToken, timeout: 5000 });
  return drizzle(client, { schema });
}

export type Database = ReturnType<typeof openDatabase>;

// Development reloads modules, so keep one connection pool across reloads.
const store = globalThis as typeof globalThis & { __database?: Database };

export function db(): Database {
  return (store.__database ??= openDatabase(config().databaseUrl, config().databaseAuthToken));
}

export async function migrateDatabase(database: Database, url: string) {
  // Write-ahead logging lets a backup read while the app writes.
  if (url.startsWith("file:")) await database.$client.execute("PRAGMA journal_mode = WAL");
  const run = () => migrate(database, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  try {
    await run();
  } catch {
    // On a cloud host, two copies of the app can start together and race to apply
    // the same change. Each change is all or nothing, so the loser finds it done.
    await run();
  }
}
