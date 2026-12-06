/**
 * An in-memory D1 for tests: Node's built-in SQLite behind the slice of the D1 API the relay uses
 * (prepare / bind / first / run / all), loaded with the real schema/d1.sql so the SQL under test is the SQL
 * that ships.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { fileURLToPath } from "node:url";

const SCHEMA = join(dirname(fileURLToPath(import.meta.url)), "..", "schema", "d1.sql");

export interface TestD1 {
  readonly db: D1Database;
  readonly raw: DatabaseSync;
}

export function makeD1(): TestD1 {
  const raw = new DatabaseSync(":memory:");
  raw.exec("PRAGMA foreign_keys = ON");
  raw.exec(readFileSync(SCHEMA, "utf8"));

  const prepare = (sql: string) => {
    let params: SQLInputValue[] = [];
    const statement = {
      bind(...values: unknown[]) {
        params = values as SQLInputValue[];
        return statement;
      },
      async first<T>(): Promise<T | null> {
        return (raw.prepare(sql).get(...params) as T | undefined) ?? null;
      },
      async all<T>(): Promise<{ results: T[] }> {
        return { results: raw.prepare(sql).all(...params) as T[] };
      },
      async run() {
        const info = raw.prepare(sql).run(...params);
        return { success: true, results: [], meta: { changes: Number(info.changes) } };
      },
    };
    return statement;
  };

  return { db: { prepare } as unknown as D1Database, raw };
}
