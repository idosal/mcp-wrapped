// What the transcripts say about time and about the other tools, and what is missing from them.
import test from "node:test"; import assert from "node:assert/strict"; import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"; import { tmpdir } from "node:os"; import { dirname, join } from "node:path";
import { scan, summarize, toShare } from "../plugin/scripts/collect.mjs"; import { guessed, missing, portionOf, roughly, spans } from "../page/src/story.js";

const home = mkdtempSync(join(tmpdir(), "wrapped-")), put = (path, rows) => { const f = join(home, path); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, Array.isArray(rows) ? rows.map((x) => JSON.stringify(x)).join("\n") + "\n" : JSON.stringify(rows)); };
const at = (m, d, h = 12) => new Date(2026, m - 1, d, h).toISOString(), use = (id, name, when, more) => ({ type: "assistant", message: { role: "assistant", content: [{ type: "tool_use", id, name, input: {} }] }, uuid: id, timestamp: when, sessionId: "a", ...more });
const day = (m, k, n, name = "Bash") => Array.from({ length: n }, (_, i) => use(`t${m}-${k}-${i}`, i ? name : "mcp__github__search_issues", at(m, k)));
const first = [...day(5, 1, 70), ...day(5, 2, 50)], later = day(5, 2, 80), days = (m, n, calls) => Array.from({ length: n }, (_, i) => ({ date: `2026-0${m}-0${i + 1}`, messageCount: 9, sessionCount: 1, toolCallCount: calls }));
put(".claude/projects/p/a.jsonl", first);
// A resumed session starts with a copy of what came before, and goes on. A subagent's progress repeats its calls too.
put(".claude/projects/p/b.jsonl", [...first, ...later.slice(50), { type: "progress", data: { message: use("t5-2-1", "Bash", at(5, 2)) }, timestamp: at(5, 2) }, { type: "user", message: { role: "user", content: 'a quote: "type":"tool_use","id":"no"' }, timestamp: at(5, 2) }]);
// What was typed in the terminal. Some of those conversations are gone, and the list is all that is left of them.
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`, ask = (n, m, display = "fix the bug", d = 3) => ({ display, pastedContents: {}, project: "/p", sessionId: uuid(n), timestamp: new Date(2026, m - 1, d, 12).getTime() });
const NOW = new Date(2026, 6, 1, 12).getTime(), clock = Date.now; Date.now = () => NOW; test.after(() => { Date.now = clock; });
put(".claude/projects/p/" + uuid(1) + ".jsonl", [use("k1", "Read", at(5, 1))]);
put(".claude/history.jsonl", [ask(1, 5), ask(2, 5, "/clear"), ask(3, 5, "  "), ask(4, 6, "hello", 20), ...Array.from({ length: 12 }, (_, i) => ask(100 + i, 2)), ask(100, 4), ...Array.from({ length: 9 }, (_, i) => ask(200 + i, 3)), ask(300, 4), { display: "no session", timestamp: 5 }, { ...ask(400, 2), timestamp: new Date(2025, 1, 3).getTime() }]);
put(".claude/projects/p/built-in.jsonl", [use("x1", "Read", at(6, 1)), use("x2", "Read", at(6, 1))]);
put(".claude/stats-cache.json", { version: 3, dailyActivity: [...days(2, 4, 90), ...days(3, 2, 900), ...days(4, 3, 20), ...days(5, 5, 90), ...days(6, 5, 90), { date: "2025-02-01", toolCallCount: 900 }, { date: "bad", toolCallCount: 5 }] });
const codex = (id) => ({ timestamp: at(5, 3), type: "event_msg", payload: { type: "mcp_tool_call_end", call_id: id, invocation: { server: id < "c3" ? "notion" : "github", tool: "search" }, result: { Ok: {} } } });
put(".codex/sessions/2026/05/03/rollout-1.jsonl", ["c1", "c2", "c3", "c4"].map(codex));
test.after(() => rmSync(home, { recursive: true, force: true }));

const partial = [], found = await scan({ env: {}, home, onPartial: (x) => partial.push(x), every: 0 }), s = summarize(found, 2026);
test("a tool call counts once for the share, however often it was saved", () => { assert.deepEqual(s.share, { n: 2, of: 70 + 80 + 2 + 1, months: [5, 6] }); });
test("a month is missing when Claude Code was used and nothing of it is left", () => {
  assert.deepEqual(s.lost, [2], "March had two days, April hardly any calls, and May and June are still there"); assert.deepEqual(summarize(found, 2025).lost, []);
  // A month with calls from a transcript that is gone by now isn't missing.
  assert.deepEqual(summarize({ ...found, calls: [...found.calls, { id: "g", t: Date.parse(at(2, 2)), server: "github", tool: "x", session: "g", agent: "claude-code" }] }, 2026).lost, []);
});
test("nothing is called missing while the reading goes on", () => { assert.ok(partial.length); for (const x of partial) { const p = summarize(x, 2026); assert.deepEqual([p.lost, p.gone, p.guess], [[], null, null]); } });
test("the terminal's conversations that are gone", () => {
  assert.deepEqual(s.gone, { n: 22, months: [2, 3], all: false }, "not the one that is still here, a lone command, an empty prompt, last week's or last year's"); assert.equal(summarize(found, 2025).gone, null, "one alone isn't worth a mention");
  assert.equal(missing(s), "22 conversations from Claude Code's terminal are no longer on this computer, mostly from February and March.");
  assert.equal(missing({ gone: { n: 1706, months: [2], all: true }, lost: [] }), "About 1,700 conversations from Claude Code's terminal are no longer on this computer, from February.");
  assert.equal(missing({ gone: null, lost: [2, 3] }), "Claude Code's conversations from February and March are no longer on this computer."); assert.equal(missing({ gone: null, lost: [] }), "");
});
test("a guess of the missing calls takes three months to go by", () => {
  const month = (m, tools, mcp) => ({ work: [[`2026-0${m}-10`, tools]], calls: Array.from({ length: mcp }, (_, i) => ({ id: `g${m}-${i}`, t: Date.parse(at(m, 10)), server: "github", tool: "x", session: "s" + m, agent: "claude-code", w: true })) }), of = (l) => ({ work: l.flatMap((x) => x.work), calls: l.flatMap((x) => x.calls), tally: [1, 2, 3].map((d) => [`2026-02-0${d}`, 1000]) });
  const three = [month(4, 1000, 100), month(5, 2000, 100), month(6, 4000, 600)], g = summarize(of(three), 2026); assert.deepEqual(g.lost, [2]); assert.ok(Math.abs(g.guess.n - 300) < 1e-6); assert.equal(g.guess.of, 3000); assert.equal(g.calls, 800, "it isn't added to the calls");
  assert.equal(guessed(g), "Estimated 300 more from Claude Code.");
  assert.equal(summarize(of(three.slice(1)), 2026).guess, null); assert.equal(summarize(of([...three.slice(1), month(4, 900, 90)]), 2026).guess, null, "a month with little in it says little"); assert.equal(guessed({ guess: null, lost: [] }), "");
  assert.deepEqual([7, 94, 105, 1706, 4163, 16652].map(roughly), ["7", "94", "110", "1,700", "4,200", "17,000"]);
});
test("a shared page has none of it", () => { assert.doesNotMatch(Object.keys(toShare(s)).join(), /share|lost|guess|gone/); });
test("without any of it, the page says nothing about it", () => { const e = summarize({ calls: [{ id: "1", t: Date.parse(at(5, 1)), server: "github", tool: "x", session: "s", agent: "cursor" }] }, 2026); assert.equal(e.share, null); assert.deepEqual(e.lost, []); });
test("months and shares in words", () => {
  assert.equal(spans([1, 7, 8, 9]), "January and July to September"); assert.equal(spans([2, 3]), "February and March"); assert.equal(spans([12]), "December"); assert.equal(spans([1, 3, 5]), "January, March and May");
  assert.deepEqual([{ n: 32654, of: 444579 }, { n: 50, of: 100 }, { n: 90, of: 100 }, { n: 0, of: 500 }, { n: 3, of: 9 }, null].map(portionOf), ["1 in 14", "1 in 2", "90%", null, null, null]);
});
