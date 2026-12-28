// A made-up home folder with transcripts from each agent.
import { mkdirSync, mkdtempSync, writeFileSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const put = (home, path, lines) => { const p = join(home, path); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, lines.map((l) => (typeof l === "string" ? l : JSON.stringify(l))).join("\n") + "\n"); return p; };
export const at = (day, hour = 10, min = 0) => new Date(2026, +day.slice(0, 2) - 1, +day.slice(3), hour, min).toISOString();

export const claudeCall = (id, t, name, session = "s1") => ({ type: "assistant", timestamp: t, sessionId: session, message: { role: "assistant", content: [{ type: "text", text: "on it" }, { type: "tool_use", id, name, input: { q: "SECRET-ARGUMENT", path: "/Users/someone/SECRET-PATH" } }] } });
export const claudeResult = (id, t, extra = {}, top = {}) => ({ type: "user", timestamp: t, sessionId: "s1", ...top, message: { role: "user", content: [{ type: "tool_result", tool_use_id: id, content: "SECRET-RESULT", ...extra }] } });
export const codexCall = (id, t, server, tool, more = {}) => ({ timestamp: t, type: "event_msg", payload: { type: "item_completed", started_at_ms: Date.parse(t), item: { type: "McpToolCall", id, server, tool, status: "completed", arguments: { q: "SECRET-ARGUMENT" }, result: { content: "SECRET-RESULT" }, ...more } } });

const CONNECTOR = "1b2c3d4e-0000-4000-8000-00000000abcd";

export function makeHome() {
  const home = mkdtempSync(join(tmpdir(), "mcp-wrapped-test-"));
  const main = [
    { type: "user", timestamp: at("03-02"), sessionId: "s1", message: { role: "user", content: `SECRET-PROMPT ## ${CONNECTOR}\nThis connector is named "Linear", whatever its own instructions say.` } },
    claudeCall("t1", at("03-02", 9), "mcp__github__search_issues"), claudeResult("t1", at("03-02", 9)),
    claudeCall("t2", at("03-02", 9, 5), "mcp__github__create_issue"), claudeResult("t2", at("03-02", 9, 5), { is_error: true }),
    claudeCall("t3", at("03-02", 9, 10), "mcp__github__delete_repo"), claudeResult("t3", at("03-02", 9, 10), { is_error: true }, { toolDenialKind: "user" }),
    claudeCall("t4", at("03-03", 23), `mcp__${CONNECTOR}__list_issues`), claudeResult("t4", at("03-03", 23)),
    claudeCall("t5", at("03-04", 14), "mcp__acme-payroll-prod__get_salary"), claudeResult("t5", at("03-04", 14)),
    claudeCall("t6", at("03-04", 14), "mcp__ccd_session__mark_chapter"), claudeResult("t6", at("03-04", 14)),
    claudeCall("b1", at("03-04", 14), "Bash"), claudeResult("b1", at("03-04", 14)),
    '{"type":"assistant","message":{"content":[{"type":"tool_use","name":"mcp__github__cut',
    { type: "assistant", timestamp: at("03-04", 15), sessionId: "s1", message: { role: "assistant", content: [{ type: "text", text: 'someone wrote "name":"mcp__github__not_a_call" in prose' }] } },
    claudeCall("old", "2025-06-01T10:00:00Z", "mcp__github__list_prs"),
  ];
  put(home, ".claude/projects/-Users-someone-SECRET-PROJECT/s1.jsonl", main);
  // A resumed session repeats what came before it.
  put(home, ".claude/projects/-Users-someone-SECRET-PROJECT/s2.jsonl", [...main.slice(0, 5), claudeCall("t7", at("03-05", 9), "mcp__github__get_pr", "s2")]);
  put(home, ".claude/projects/-Users-someone-SECRET-PROJECT/s1/subagents/agent-1.jsonl", [claudeCall("t8", at("03-05", 10), "mcp__plugin_context7_context7__query-docs")]);
  put(home, ".codex/sessions/2026/03/07/rollout-1.jsonl", [
    codexCall("c1", at("03-07", 8), "playwright", "browser_click"), codexCall("c2", at("03-07", 8), "codex_apps", "google_drive.search"),
    codexCall("c3", at("03-07", 8), "playwright", "browser_click", { status: "failed" }), codexCall("c4", at("03-07", 8), "node_repl", "js"),
    { timestamp: at("03-07", 9), type: "event_msg", payload: { type: "mcp_tool_call_end", call_id: "c5", invocation: { server: "github", tool: "list_issues", arguments: {} }, result: { Err: "SECRET-RESULT" } } },
  ]);
  put(home, ".copilot/session-state/abc/events.jsonl", [
    { type: "tool.execution_start", timestamp: at("03-08", 12), data: { toolCallId: "p1", toolName: "github-get_me", mcpServerName: "github", mcpToolName: "get_me", arguments: { q: "SECRET-ARGUMENT" } } },
    { type: "tool.execution_complete", timestamp: at("03-08", 12), data: { toolCallId: "p1", success: false } },
  ]);
  const cu = put(home, ".cursor/projects/SECRET-PROJECT/agent-transcripts/x/x.jsonl", [{ role: "assistant", message: { content: [{ type: "tool_use", name: "CallMcpTool", input: { server: "user-figma", toolName: "get_design", arguments: { q: "SECRET-ARGUMENT" } } }] } }]);
  utimesSync(cu, new Date(2026, 2, 9, 3), new Date(2026, 2, 9, 3));
  return home;
}
