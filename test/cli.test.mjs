import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { makeHome } from "./home.mjs";

const cli = fileURLToPath(new URL("../plugin/scripts/cli.mjs", import.meta.url)), home = makeHome(), empty = mkdtempSync(join(tmpdir(), "mcp-wrapped-test-"));
test.after(() => { for (const d of [home, empty]) rmSync(d, { recursive: true, force: true }); });
const run = (h, args, env = {}) => spawnSync(process.execPath, [cli, ...args], { encoding: "utf8", env: { PATH: process.env.PATH, HOME: h, USERPROFILE: h, ...env } });

test("writes one page only the owner can read", () => {
  const r = run(home, ["--year", "2026", "--no-open"]), file = join(home, "mcp-wrapped-2026.html"); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /12 calls to 7 MCP servers/);
  if (process.platform !== "win32") assert.equal(statSync(file).mode & 0o777, 0o600);
  const page = readFileSync(file, "utf8"); assert.doesNotMatch(page, /SECRET/); assert.match(page, /default-src 'none'/); assert.deepEqual(page.match(/Content-Security-Policy" content="([^"]*)"/)[1].match(/[\w-]+ https?:[^;]*/g), ["connect-src https://mcpwrapped.dev/api/compare https://mcpwrapped.dev/api/totals"], "the public totals are all it can ask for");
  const data = JSON.parse(page.match(/<script id="data" type="application\/json">(.*?)<\/script>/s)[1]); assert.equal(data.local.calls, 12); assert.doesNotMatch(JSON.stringify(data.share), /acme/);
});
test("sharing can be turned off or moved", () => {
  const site = (v) => { const out = join(home, "p.html"); run(home, ["--year", "2026", "--no-open", "--out", out], { MCP_WRAPPED_SITE: v }); return JSON.parse(readFileSync(out, "utf8").match(/type="application\/json">(.*?)<\/script>/s)[1]).site; };
  assert.equal(site("none"), null); assert.equal(site("https://example.org/"), "https://example.org");
});
test("says so when there is nothing to show", () => { const r = run(empty, ["--no-open"]); assert.equal(r.status, 0); assert.match(r.stdout, /No MCP calls/); assert.equal(existsSync(join(empty, `mcp-wrapped-${new Date().getFullYear()}.html`)), false); });
test("prints numbers with --json", () => assert.equal(JSON.parse(run(home, ["--year", "2026", "--json"]).stdout).calls, 12));
test("refuses a year it cannot do", () => { for (const y of ["1999", "abc", "2999"]) assert.equal(run(home, ["--year", y]).status, 2); assert.equal(run(home, ["--nope"]).status, 2); });
