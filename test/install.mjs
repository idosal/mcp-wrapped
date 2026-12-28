// Runs the installed command on a made-up home folder, the way a person would, and looks at the page it leaves there.
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { makeHome } from "./home.mjs";

const made = makeHome(), home = typeof made === "string" ? made : made.home, page = join(home, "mcp-wrapped-2026.html");
const r = spawnSync(...(process.platform === "win32" ? ["mcp-wrapped --year 2026 --no-open"] : ["mcp-wrapped", ["--year", "2026", "--no-open"]]), { encoding: "utf8", shell: process.platform === "win32", env: { ...process.env, HOME: home, USERPROFILE: home, APPDATA: join(home, "AppData", "Roaming"), LOCALAPPDATA: join(home, "AppData", "Local"), XDG_CONFIG_HOME: "", XDG_DATA_HOME: "", XDG_CACHE_HOME: "" } });
console.log(r.stdout, r.stderr); assert.equal(r.status, 0); assert.ok(existsSync(page), "no page"); assert.match(readFileSync(page, "utf8"), /"mode":"local"/); rmSync(home, { recursive: true, force: true });
