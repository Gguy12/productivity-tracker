/// <reference types="node" />
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync, type StatementSync } from "node:sqlite";
import type { SqlDatabase, SqlStatement, SqlValue } from "../db/sql";

const MIGRATIONS_DIR = join(import.meta.dirname, "../../../migrations");

class LocalStatement implements SqlStatement {
  constructor(
    private readonly statement: StatementSync,
    private readonly values: SqlValue[] = [],
  ) {}

  bind(...values: SqlValue[]): SqlStatement {
    return new LocalStatement(this.statement, values);
  }

  all(): Promise<{ results: Record<string, unknown>[] }> {
    return Promise.resolve({ results: this.statement.all(...this.values) });
  }

  first(): Promise<Record<string, unknown> | null> {
    return Promise.resolve(this.statement.get(...this.values) ?? null);
  }

  run(): Promise<unknown> {
    return Promise.resolve(this.statement.run(...this.values));
  }
}

/** A fresh in-memory SQLite database with every migration applied, shaped like D1. */
export function createTestDatabase(): SqlDatabase & { sqlite: DatabaseSync } {
  const sqlite = new DatabaseSync(":memory:");
  for (const file of readdirSync(MIGRATIONS_DIR)
    .filter((name) => name.endsWith(".sql"))
    .sort()) {
    sqlite.exec(readFileSync(join(MIGRATIONS_DIR, file), "utf8"));
  }
  return {
    sqlite,
    prepare: (query) => new LocalStatement(sqlite.prepare(query)),
    // D1 runs a batch as one transaction.
    batch: async (statements) => {
      sqlite.exec("BEGIN");
      try {
        const results: unknown[] = [];
        for (const statement of statements) results.push(await statement.run());
        sqlite.exec("COMMIT");
        return results;
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    },
  };
}
