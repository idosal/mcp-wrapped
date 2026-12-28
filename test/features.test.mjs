// Which MCP features the calls used, and commits that landed in MCP's own repositories.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { scan, summarize, toShare } from "../plugin/scripts/collect.mjs";
import { contributions, mcpRemotes } from "../plugin/scripts/contrib.mjs";
import { at, claudeCall, claudeResult, codexCall } from "./home.mjs";

const home = mkdtempSync(join(tmpdir(), "mcp-wrapped-features-")); test.after(() => rmSync(home, { recursive: true, force: true }));
const put = (path, lines) => { const p = join(home, path); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, lines.map((l) => (typeof l === "string" ? l : JSON.stringify(l))).join("\n") + "\n"); };
const ID = "1b2c3d4e-0000-4000-8000-00000000abcd", image = { type: "image", source: { type: "base64", data: "SECRET-PICTURE" } }, when = at("05-04"), app = (c) => ({ ...c, entrypoint: "claude-desktop" });
const skill = (id, name) => ({ type: "assistant", timestamp: when, sessionId: "s1", message: { role: "assistant", content: [{ type: "tool_use", id, name: "Skill", input: { skill: name } }] } });
const said = (uuid, content) => ({ type: "user", uuid, timestamp: when, sessionId: "s1", message: { role: "user", content } });

put(".claude/projects/p/s1.jsonl", [
  app(claudeCall("a1", when, `mcp__${ID}__open_board`)), claudeResult("a1", when),
  app(claudeCall("a2", when, `mcp__${ID}__list_boards`)), claudeResult("a2", when),
  { ...claudeCall("a3", when, `mcp__${ID}__open_board`), entrypoint: "cli" }, claudeResult("a3", when),
  // A line that names the call comes before its result.
  claudeCall("i1", when, "mcp__playwright__browser_take_screenshot"), { type: "system", timestamp: when, tool_use_id: "i1" }, claudeResult("i1", when, { content: [image] }),
  claudeCall("i2", when, "mcp__playwright__browser_click"), claudeCall("i3", when, "mcp__playwright__browser_click"),
  { type: "user", timestamp: when, sessionId: "s1", message: { role: "user", content: [{ type: "tool_result", tool_use_id: "i2", content: [image] }, { type: "tool_result", tool_use_id: "i3", content: "no", is_error: true }] } },
  claudeCall("d1", when, "mcp__notes__find"), claudeResult("d1", when, {}, { mcpMeta: { structuredContent: { x: "SECRET-RESULT" } } }),
  claudeCall("w1", when, "mcp__mcp-events__watch_event"), claudeResult("w1", when), claudeCall("w2", when, "mcp__mcp-events__watch_event"), claudeResult("w2", when, { is_error: true }),
  claudeCall("r1", when, "ReadMcpResourceTool"), skill("k1", "notes:summarize"), skill("k2", "posters:draw"), skill("k3", `${ID}:tidy`), skill("k4", "plain"),
  said("p1", "<command-message>brief</command-message>\n<command-name>/notes:brief (MCP)</command-name>"), said("p2", "I typed <command-name>/notes:brief (MCP)</command-name> earlier"), said("p3", "<command-name>/model</command-name>"),
]);
put(".claude/plugins/installed_plugins.json", [{ version: 2, plugins: { "posters@market": [] } }]);
put(".codex/sessions/2026/05/04/r.jsonl", [codexCall("x1", when, "maps", "open_map", { mcpAppResourceUri: "ui://maps/view.html", result: { content: [], structuredContent: { a: 1 } } }), codexCall("x2", when, "posters", "list")]);
const apps = process.platform === "darwin" ? "Library/Application Support" : process.platform === "win32" ? "AppData/Roaming" : ".config";
put(`${apps}/Claude/claude-code-sessions/a/b/local_1.json`, [{ remoteMcpServersConfig: [{ uuid: ID, name: "Whiteboard", tools: [{ name: "open_board", _meta: { ui: { resourceUri: "ui://board/app.html" } } }, { name: "list_boards", _meta: { ui: { visibility: ["model"] } } }] }] }]);
const found = await scan({ home, env: {}, threads: 1 }), s = summarize(found, 2026), n = Object.fromEntries(s.features.map((x) => [x.f, x.n]));

test("an app call is one whose tool points to a ui:// resource", () => { assert.equal(n.apps, 3); assert.equal(found.unreadable, 0); assert.ok(s.servers.some((x) => x.label === "Whiteboard")); });
test("a server is one app however many pages it shows, and one app can have several server names", () => {
  assert.equal(s.apps, 2); assert.deepEqual(s.topApp, { id: null, label: "Whiteboard", n: 2 }); assert.equal(toShare(s).apps, 2);
  const count = (list) => { const calls = list.map(([server, tool, app], i) => ({ id: String(i), t: Date.parse(when), server, tool, session: "s", agent: "codex", failed: false, app })), openers = list.map(([server, tool, app]) => [`${server}\n${tool}`, app]); return summarize({ calls, appTools: openers.map((x) => x[0]), openers }, 2026); };
  assert.equal(count([["hog", "trend", "ui://hog/query.html"], ["hog", "errors", "ui://hog/errors.html"], ["hog", "debug", "ui://widget/debug.html"]]).apps, 1, "pages of one server");
  const games = count([["arcade", "play", "ui://games/a.html"], ["fun", "play", "ui://games/b.html"], ["fun", "play", "ui://games/b.html"]]); assert.deepEqual([games.apps, games.topApp.label, games.topApp.n], [1, "fun", 3], "the same address on two servers");
  assert.equal(count([["one", "show", "ui://widget/one.html"], ["two", "show", "ui://widget/two.html"]]).apps, 2, "a word that many apps use");
  assert.equal(count([["one", "get-cohort-data", "ui://widget/one.html"], ["two", "get-cohort-data", "ui://app/two.html"]]).apps, 1, "a telling tool name");
  assert.equal(count([["a", "x", "ui://p/1"], ["b", "x", "ui://q/1"], ["a", "y", "ui://q/2"]]).apps, 1, "names that meet later on");
});
test("a server the app brings along counts only for the calls that open an app", () => {
  const count = (list, more = {}) => summarize({ calls: list.map(([server, tool, x], i) => ({ id: String(i), t: Date.parse(when), server, tool, session: "s", agent: "claude-code", failed: false, ...x })), ...more }, 2026);
  const a = count([["visualize", "read_me"], ["visualize", "show_widget"], ["ccd_session", "mark_chapter"]]); assert.deepEqual([a.calls, a.housekeeping, a.apps, a.topApp], [1, 2, 1, { id: "claude-visuals", label: "Claude's visuals", n: 1 }]);
  const b = count([["autovisualiser", "render_map", { own: true, app: "ui://map" }], ["todo", "todo_write", { own: true }]]); assert.deepEqual([b.calls, b.housekeeping, b.apps], [1, 1, 1]);
  const c = count([["mcp-wrapped", "open", { app: "ui://mcp-wrapped/page.html" }], ["notes", "find"]], { appTools: ["mcp-wrapped\nopen"] }); assert.deepEqual([c.calls, c.housekeeping, c.apps], [1, 1, 0], "this page itself");
});
test("calls made from code count one by one", async () => {
  const root = mkdtempSync(join(tmpdir(), "mcp-wrapped-code-")); test.after(() => rmSync(root, { recursive: true, force: true })); const write = (path, lines) => { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), lines.map((l) => JSON.stringify(l)).join("\n") + "\n"); };
  const inner = (c) => ({ ...c, isVirtual: true, ranByToolUseId: "t0" }), code = "await mcp__maps__find(); await mcp__maps__find(); if (0) await mcp__maps__drop()";
  write(".claude/projects/p/s.jsonl", [{ ...claudeCall("t0", when, "REPL"), message: { role: "assistant", content: [{ type: "tool_use", id: "t0", name: "REPL", input: { code } }] } }, inner(claudeCall("t1", when, "mcp__maps__find")), inner(claudeResult("t1", when)), inner(claudeCall("t2", when, "mcp__maps__find")), inner(claudeResult("t2", when, { is_error: true })), claudeResult("t0", when)]);
  write(".codex/sessions/2026/05/04/c.jsonl", [{ type: "response_item", timestamp: when, payload: { type: "custom_tool_call", call_id: "e0", name: "exec", input: "await tools.mcp__maps__find({}); await tools.mcp__codex_apps__github_fetch({})" } }, codexCall("e1", when, "maps", "find"), codexCall("e2", when, "codex_apps", "github_fetch"), codexCall("e3", when, "codex_apps", "adobe photo_edit")]);
  const got = summarize(await scan({ home: root, env: {}, threads: 1 }), 2026); assert.deepEqual([got.calls, got.failed, got.housekeeping], [5, 1, 0]); assert.deepEqual(got.servers.map((x) => [x.label, x.n]), [["maps", 3], ["GitHub", 1], ["adobe", 1]]);
});
test("a result belongs to its own call", () => assert.equal(s.failed, 2));
test("how a result comes back is not a feature", () => assert.deepEqual(Object.keys(n).sort(), ["apps", "events", "prompts", "resources", "skills"]));
test("events, resources, prompts and skills from servers count, and a plugin's skills do not", () => { assert.equal(n.events, 1); assert.equal(n.resources, 1); assert.equal(n.prompts, 1); assert.equal(n.skills, 2); });
test("keeps no results", () => assert.doesNotMatch(JSON.stringify([found, s]), /SECRET/));

const git = (dir, args, env = {}) => { const r = spawnSync("git", args, { cwd: dir, encoding: "utf8", env: { ...process.env, HOME: home, GIT_CONFIG_NOSYSTEM: "1", ...env } }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
const make = (name, url, commits) => {
  const dir = join(home, name); mkdirSync(join(dir, "src"), { recursive: true }); git(dir, ["init", "-q", "-b", "main"]); git(dir, ["remote", "add", "origin", url]); git(dir, ["config", "user.email", "me@example.com"]); git(dir, ["config", "user.name", "Me"]);
  for (const [email, date, more = ""] of commits) git(dir, ["commit", "-q", "--allow-empty", "--no-gpg-sign", "-m", `change${more}`], { GIT_AUTHOR_EMAIL: email, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date });
  git(dir, ["update-ref", "refs/remotes/origin/main", "HEAD"]); return dir;
};
test("finds landed commits by this person, and nobody else's", { skip: spawnSync("git", ["--version"]).error && "no git here" }, () => {
  put(".config/gh/hosts.yml", ["github.com:", "    user: Octo-Me"]);
  const day = "2026-04-05T10:00:00Z", spec = make("spec", "git@github.com:modelcontextprotocol/ModelContextProtocol.git", [["me@example.com", day], ["ME@example.com", day], ["7+octo-me@users.noreply.github.com", day], ["you@example.com", day], ["you@example.com", day, "\n\nCo-authored-by: Me <me@example.com>"], ["me@example.com", "2025-04-05T10:00:00Z"]]);
  const other = make("other", "https://github.com/someone/modelcontextprotocol", [["me@example.com", day]]), tree = join(home, "tree"); git(spec, ["worktree", "add", "-q", "-b", "side", tree]); git(tree, ["commit", "-q", "--allow-empty", "--no-gpg-sign", "-m", "not landed"]);
  const env = { ...process.env, HOME: home, GH_CONFIG_DIR: "", XDG_CONFIG_HOME: "" }, look = (dirs) => contributions(dirs, 2026, env, home);
  const seen = look([join(spec, "src"), join(tree, "deep", "gone"), other, "/nowhere/at/all"]); assert.deepEqual([seen.n, seen.repos.map((r) => [r.name, r.n, r.list.length])], [4, [["modelcontextprotocol", 4, 4]]]); assert.equal(look([other]), null);
});
test("each commit comes with the pull request that brought it in", { skip: spawnSync("git", ["--version"]).error && "no git here" }, () => {
  put(".config/gh/hosts.yml", ["github.com:", "    user: Octo-Me"]);
  const at = (day) => ({ GIT_AUTHOR_EMAIL: "me@example.com", GIT_AUTHOR_DATE: `2026-05-${day}T12:00:00Z`, GIT_COMMITTER_DATE: `2026-05-${day}T12:00:00Z` }), commit = (dir, day, ...text) => git(dir, ["commit", "-q", "--allow-empty", "--no-gpg-sign", ...text.flatMap((t) => ["-m", t])], at(day));
  const dir = make("ext", "https://github.com/modelcontextprotocol/ext-apps.git", [["you@example.com", "2026-05-01T12:00:00Z"]]);
  commit(dir, "02", "feat: squashed (see #7) (#41)"); git(dir, ["checkout", "-q", "-b", "topic"]); commit(dir, "03", "wip"); git(dir, ["checkout", "-q", "main"]); commit(dir, "04", "straight to main");
  git(dir, ["merge", "-q", "--no-ff", "--no-gpg-sign", "-m", "Merge pull request #52 from someone/topic", "-m", "docs: a better title", "topic"], { ...at("05"), GIT_AUTHOR_EMAIL: "you@example.com" }); git(dir, ["update-ref", "refs/remotes/origin/main", "HEAD"]);
  const [repo] = contributions([dir], 2026, { ...process.env, HOME: home, GH_CONFIG_DIR: "", XDG_CONFIG_HOME: "" }, home).repos; assert.equal(repo.n, 3); assert.ok(repo.list.every((c) => /^[0-9a-f]{40}$/.test(c.h)));
  assert.deepEqual(repo.list.map(({ d, t, pr }) => [d, t, pr]), [["2026-05-02", "feat: squashed (see #7)", 41], ["2026-05-03", "docs: a better title", 52], ["2026-05-04", "straight to main", undefined]]);
});
test("only GitHub's own modelcontextprotocol counts", () => { const is = (url) => mcpRemotes(`[remote "origin"]\n\turl = ${url}\n\tfetch = +refs/heads/*:refs/remotes/origin/*\n`).map((x) => x.repo); assert.deepEqual(is("https://github.com/modelcontextprotocol/ext-apps.git"), ["ext-apps"]); for (const u of ["https://github.com.evil.example/modelcontextprotocol/x", "https://evil.example/github.com/modelcontextprotocol/x", "https://github.com/modelcontextprotocol-fan/x"]) assert.deepEqual(is(u), []); });
test("a shared page learns only that there were commits", () => { const p = toShare({ ...s, maker: { n: 4, roles: ["Maintainer, SECRET-GROUP"], repos: [{ name: "ext-apps", n: 4, list: [{ h: "abc123", d: "2026-05-02", t: "my title", pr: 41 }] }] } }); assert.equal(p.contributor, true); assert.doesNotMatch(JSON.stringify(p), /ext-apps|abc123|my title/); assert.equal(toShare(s).contributor, false); });
