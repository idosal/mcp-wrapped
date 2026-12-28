// The shortcuts that make a run quick: skipping lines by how they start, and remembering files that haven't changed.
import test from "node:test";
import assert from "node:assert/strict";
import * as zlib from "node:zlib";
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { scan } from "../plugin/scripts/collect.mjs";
import { eachLine } from "../plugin/scripts/lines.mjs";
import { at, claudeCall, claudeResult, codexCall } from "./home.mjs";

const home = mkdtempSync(join(tmpdir(), "mcp-wrapped-speed-")); test.after(() => rmSync(home, { recursive: true, force: true }));
const text = (lines) => lines.map((l) => JSON.stringify(l)).join("\n") + "\n", put = (path, body) => { const p = join(home, path); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, body); return p; };
const when = at("05-04"), keep = join(home, ".mcp-wrapped", "read.json.gz"), run = () => scan({ env: {}, home, keep });
const short = ({ calls }) => calls.map((c) => [c.id, c.server, c.tool, c.failed]).sort();

test("lines come out whole, whatever their length and wherever the pieces are cut", { skip: !zlib.zstdCompressSync }, async () => {
  const noise = (n, k) => Array.from({ length: n }, (_, i) => String.fromCharCode(97 + ((i * 7919 + k * 31 + ((i * i) % 13)) % 26))).join("");
  const lines = ["yes", "", "no", "yes" + noise(3e5, 1), "no" + noise(9e5, 2), "yes" + noise(700, 3), "yes" + noise(2.7e6, 4), "no", "yes, and no newline"], want = lines.filter((l) => l.startsWith("yes"));
  // Above 8 MB a file is read in pieces, so this one is made to look that big.
  for (const [name, body, size] of [["a.txt", Buffer.from(lines.join("\n")), 1], ["b.zst", zlib.zstdCompressSync(Buffer.from(lines.join("\n"))), 1], ["c.zst", zlib.zstdCompressSync(Buffer.from(lines.join("\n"))), 1e9]]) {
    const got = []; await eachLine(put(name, body), size, 5, (h) => h.startsWith("yes"), (l, h) => { assert.ok(l.toString().startsWith(h)); got.push(l.toString()); }); assert.deepEqual(got, want, name);
  }
  const first = []; await eachLine(join(home, "c.zst"), 1e9, 5, (h) => h.startsWith("yes"), (l) => { first.push(l.toString()); return false; }); assert.deepEqual(first, ["yes"]);
});
test("a second run reads nothing, and says the same", async () => {
  put(".claude/projects/p/a.jsonl", text([claudeCall("a1", when, "mcp__maps__find"), claudeResult("a1", when, { is_error: true })])); put(".codex/sessions/2026/05/04/b.jsonl", text([codexCall("b1", when, "charts", "draw", { result: { content: [{ type: "text", text: "SECRET-RESULT" }] } })]));
  const one = await run(), two = await run(); assert.ok(one.bytes > 0); assert.equal(two.bytes, 0); assert.deepEqual(short(two), [["a1", "maps", "find", true], ["cx:b1", "charts", "draw", false]]); assert.deepEqual(short(one), short(two)); assert.deepEqual(one.folders.sort(), two.folders.sort());
});
test("what it remembers has no results or arguments, and only the person can read it", () => { const s = zlib.gunzipSync(readFileSync(keep)).toString(); assert.match(s, /maps/); assert.doesNotMatch(s, /SECRET/); if (process.platform !== "win32") assert.equal(statSync(keep).mode & 0o777, 0o600); });
test("a file that grew is read again, a deleted one is forgotten, and the rest is left alone", async () => {
  const p = join(home, ".claude/projects/p/a.jsonl"); appendFileSync(p, text([claudeCall("a2", when, "mcp__maps__route")])); rmSync(join(home, ".codex"), { recursive: true });
  const r = await run(); assert.equal(r.bytes, statSync(p).size); assert.deepEqual(short(r).map((x) => x[0]), ["a1", "a2"]);
});
test("a session Claude Code has deleted still counts, once, and also after an update", async () => {
  const at2 = join(home, "gone.json.gz"), go = (since = 0) => scan({ env: {}, home, keep: at2, since }), p = put(".claude/projects/p/old.jsonl", text([claudeCall("g1", when, "mcp__maps__find"), claudeCall("a1", when, "mcp__maps__find")])), all = short(await go()); rmSync(p);
  assert.deepEqual(short(await go()), all); assert.ok(all.some((x) => x[0] === "g1")); const d = JSON.parse(zlib.gunzipSync(readFileSync(at2))); writeFileSync(at2, zlib.gzipSync(JSON.stringify({ ...d, v: "older" }))); assert.deepEqual(short(await go()), all); assert.deepEqual(short(await go()), all);
  assert.ok(!short(await go(Date.now() + 1e9)).length, "a session from before the year stays out"); assert.deepEqual(short(await go()), all);
  put(".claude/projects/p/old.jsonl", text([claudeCall("g1", when, "mcp__maps__find")])); assert.deepEqual(short(await go()), all.filter((x) => x[0] !== "never")); rmSync(p);
});
test("a damaged memory is ignored", async () => { writeFileSync(keep, "nonsense"); const r = await run(); assert.ok(r.bytes > 0); assert.equal(r.calls.length, 2); assert.equal((await run()).bytes, 0); });
