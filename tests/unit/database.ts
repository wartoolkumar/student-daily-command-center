import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { migrateDatabase, openDatabase } from "@/db";

/**
 * An empty, migrated database for one test. Set TEST_DATABASE_URL to use a libSQL
 * server instead of a file. Everything in it is erased.
 */
export async function emptyDatabase() {
  const folder = mkdtempSync(path.join(tmpdir(), "sdcc-"));
  const shared = process.env.TEST_DATABASE_URL;
  const url = shared ?? `file:${folder}/nested/app.db`;
  const db = openDatabase(url);
  if (shared) {
    const { rows } = await db.$client.execute(
      "select name from sqlite_master where type = 'table' and name not like 'sqlite_%' and name not like 'libsql_%'",
    );
    await db.$client.migrate(rows.map((row) => `drop table "${row.name}"`));
  }
  await migrateDatabase(db, url);
  return {
    db,
    url,
    close() {
      db.$client.close();
      rmSync(folder, { recursive: true });
    },
  };
}
