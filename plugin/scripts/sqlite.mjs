// Reads another app's SQLite database without changing it or leaving files next to it.
import { spawnSync } from "node:child_process";
import { statSync } from "node:fs";
import { pathToFileURL } from "node:url";

let Database = null;
const warn = process.emitWarning; process.emitWarning = () => {};
try { ({ DatabaseSync: Database } = await import("node:sqlite")); } catch {}
process.emitWarning = warn;

const size = (p) => { try { return statSync(p).size; } catch { return 0; } };

/** Runs one query and returns its rows. Node 22.13 and newer can do this alone; older versions use the sqlite3 command. */
export function rows(path, sql) {
  // With no write-ahead log there is no writer, and "immutable" stops SQLite from creating one.
  const uri = pathToFileURL(path).href + (size(path + "-wal") ? "?mode=ro" : "?immutable=1");
  if (Database) {
    const db = new Database(uri, { readOnly: true });
    try { db.exec("PRAGMA temp_store = MEMORY; PRAGMA busy_timeout = 2000"); return db.prepare(sql).all(); } finally { db.close(); }
  }
  const r = spawnSync("sqlite3", ["-readonly", "-json", uri, sql], { encoding: "utf8", maxBuffer: 1 << 29 });
  if (r.error || r.status !== 0) throw new Error("could not open the database");
  return r.stdout.trim() ? JSON.parse(r.stdout) : [];
}
export const tables = (path) => new Set(rows(path, "SELECT name FROM sqlite_master WHERE type = 'table'").map((r) => r.name));
