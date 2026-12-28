// A made-up home folder with one small history for each app that isn't in home.mjs.
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { at, claudeCall, claudeResult } from "./home.mjs";

export function makeHosts() {
  const home = mkdtempSync(join(tmpdir(), "mcp-wrapped-test-")), win = process.platform === "win32", apps = process.platform === "darwin" ? "Library/Application Support" : win ? "AppData/Roaming" : ".config";
  const path = (p) => { const f = join(home, p); mkdirSync(dirname(f), { recursive: true }); return f; };
  const lines = (p, l) => writeFileSync(path(p), l.map((x) => JSON.stringify(x)).join("\n") + "\n"), json = (p, o) => writeFileSync(path(p), JSON.stringify(o));
  const db = (p, tables, fill) => { const d = new DatabaseSync(path(p)); d.exec(tables); fill((t, ...v) => d.prepare(`INSERT INTO ${t} VALUES (${v.map(() => "?").join(",")})`).run(...v)); d.close(); };
  const time = (day, h) => Date.parse(at(day, h));

  // Cowork: the same lines as Claude Code, with its own time field. Its shell is not a server anyone added.
  const audit = ({ timestamp, sessionId, ...d }) => ({ ...d, session_id: sessionId, _audit_timestamp: timestamp });
  lines(`${apps}/Claude/local-agent-mode-sessions/a/b/local_1/audit.jsonl`, [audit(claudeCall("w1", at("04-01"), "mcp__notion__search")), audit(claudeResult("w1", at("04-01"), { is_error: true })), audit(claudeCall("w2", at("04-01"), "mcp__workspace__bash"))]);
  lines(`${apps}/Claude/local-agent-mode-sessions/a/b/agent/local_ditto_1/audit.jsonl`, [audit(claudeCall("w3", at("04-02"), "mcp__linear__list_issues", "s9"))]);

  // Cursor: chat c1 is in the database and, with one more call, in a transcript. c2 has no times of its own.
  const bubble = (id, name, server, tool, more = {}, t = at("04-03", 15)) => JSON.stringify({ ...(t && { createdAt: t }), text: "SECRET-PROMPT", toolFormerData: { toolCallId: id, name, status: "completed", params: JSON.stringify({ tools: [{ name: tool, parameters: '{"q":"SECRET-ARGUMENT"}', serverName: server }] }), result: "SECRET-RESULT", ...more } });
  const c1 = "11111111-1111-4111-8111-111111111111", c2 = "22222222-2222-4222-8222-222222222222";
  db(`${apps}/Cursor/User/globalStorage/state.vscdb`, "CREATE TABLE cursorDiskKV (key TEXT UNIQUE, value BLOB)", (add) => {
    add("cursorDiskKV", `bubbleId:${c1}:1`, bubble("k1", "mcp-posthog-query", "posthog", "query")); add("cursorDiskKV", `bubbleId:${c1}:2`, bubble("k2", "mcp-posthog-query", "posthog", "query", { status: "error" }));
    add("cursorDiskKV", `bubbleId:${c1}:3`, bubble("k3", "mcp-posthog-drop", "posthog", "drop", { userDecision: "rejected" })); add("cursorDiskKV", `bubbleId:${c1}:4`, bubble("k4", "read_file", "x", "y", { result: '{"name":"mcp_not_a_call"}' }));
    add("cursorDiskKV", `bubbleId:${c1}:5`, bubble("k5", "mcp_posthog_query", null, null, { params: "" })); add("cursorDiskKV", `bubbleId:${c2}:1`, bubble("k6", "mcp-figma-get_design", "figma", "get_design", {}, null));
    add("cursorDiskKV", `composerData:${c2}`, JSON.stringify({ createdAt: time("04-04", 9) })); add("cursorDiskKV", `bubbleId:${c2}:2`, "not json, though it says \"toolFormerData\" and \"name\":\"mcp");
  });
  const cu = (tool) => ({ role: "assistant", message: { content: [{ type: "tool_use", name: "CallMcpTool", input: { server: "plugin-posthog-posthog", toolName: tool } }] } });
  lines(`.cursor/projects/p/agent-transcripts/${c1}/${c1}.jsonl`, [cu("query"), cu("query"), cu("query"), cu("query")]);

  // VS Code: an older chat in one object, and a newer one as a log of edits that repeats and cuts its lists.
  const inv = (id, toolId, source, more = {}) => ({ kind: "toolInvocationSerialized", toolCallId: id, toolId, source, isConfirmed: { type: 1 }, isComplete: true, toolSpecificData: { rawInput: "SECRET-ARGUMENT" }, ...more }), mcp = (label) => ({ type: "mcp", label, serverLabel: "Something else" });
  json(`${apps}/Code/User/workspaceStorage/w/chatSessions/1.json`, { requests: [{ timestamp: time("04-05", 8), message: "SECRET-PROMPT", response: [{ value: "hi" }, inv("v1", "mcp_playwright_browser_click", mcp("playwright")), inv("v2", "copilot_readFile", { type: "internal" }), inv("v3", "mcp_playwright_browser_close", mcp("playwright"), { isConfirmed: { type: 0 } }), inv("v4", "mcp_stripe_list_prices", undefined, { originMessage: "stripe (MCP Server)" })] }] });
  const long = inv("v5", "mcp_io_github_git_get_me", mcp("io.github.github/github-mcp-server")), sentry = inv("v6", "mcp_sentry_find_errors", mcp("sentry"), { resultDetails: { isError: true, output: "SECRET-RESULT" } });
  lines(`${apps}/Code/User/globalStorage/emptyWindowChatSessions/2.jsonl`, [{ kind: 0, v: { requests: [] } }, { kind: 2, k: ["requests"], v: [{ timestamp: time("04-05", 9), response: [long] }] }, { kind: 2, k: ["requests", 0, "response"], i: 0, v: [long, sentry] }, { kind: 1, k: ["customTitle"], v: "SECRET-PROMPT" }]);

  json(`${apps}/Code/User/globalStorage/saoudrizwan.claude-dev/tasks/1/ui_messages.json`, [{ ts: time("04-06", 9), type: "ask", ask: "use_mcp_server", text: JSON.stringify({ type: "use_mcp_tool", serverName: "sentry", toolName: "find_errors", arguments: "SECRET-ARGUMENT" }) }, { ts: 1, type: "say", say: "text", text: "SECRET-PROMPT" }]);

  // Antigravity: an answer follows each call, in order.
  const step = (i, tool_calls) => ({ step_index: i, type: "PLANNER_RESPONSE", created_at: at("04-07", 11), tool_calls }), answer = (status, error) => ({ type: "GENERIC", status, error, content: "SECRET-RESULT" }), ag = ".gemini/antigravity-cli";
  json(`${ag}/mcp/my_docs/find.json`, {});
  lines(`${ag}/brain/z/.system_generated/logs/transcript_full.jsonl`, [step(1, [{ name: "read_file", args: { Path: "SECRET-PATH" } }, { name: "call_mcp_tool", args: { ServerName: "github", ToolName: "get_me", Arguments: { q: "SECRET-ARGUMENT" } } }]), answer("ERROR", "file does not exist"), answer("DONE"), step(4, [{ name: "mcp_my_docs_find", args: {} }]), answer("ERROR", "timed out"), step(6, [{ name: "mcp_my_docs_find", args: {} }]), answer("ERROR", "permission check failed for mcp")]);

  lines(".kiro/sessions/x/sess_1/messages.jsonl", [{ id: "1", timestamp: at("04-08"), payload: { type: "tool_result", toolCallId: "r1", success: true, content: "SECRET-RESULT", title: "@context7/query-docs", actionType: "mcp_context7_query_docs", _meta: { kiro: { serverName: "context7" } } } }, { id: "2", timestamp: at("04-08"), payload: { type: "tool_result", toolCallId: "r2", success: true, title: "Read File", _meta: { kiro: {} } } }]);

  const ask = (id, name) => ({ type: "toolRequest", id, toolCall: { status: "success", value: { name, arguments: { q: "SECRET-ARGUMENT" } } } }), reply = (id, status) => ({ type: "toolResponse", id, toolResult: { status, value: { content: "SECRET-RESULT" } } });
  db(win ? `${apps}/Block/goose/data/sessions/sessions.db` : ".local/share/goose/sessions/sessions.db", "PRAGMA journal_mode = WAL; CREATE TABLE messages (session_id TEXT, content_json TEXT, created_timestamp INTEGER)", (add) => {
    add("messages", "g", JSON.stringify([ask("1", "stripe__list_prices"), ask("2", "developer__shell"), ask("3", "todo_write")]), time("04-09", 9) / 1000); add("messages", "g", JSON.stringify([reply("1", "error")]), time("04-09", 9) / 1000); add("messages", "g", "not json", 1);
  });

  // OpenCode lists the MCP calls a program made. Older versions saved each as "server_tool".
  const ran = (id, ...toolCalls) => JSON.stringify({ type: "tool", id, name: "execute", state: { status: "completed", input: { code: "SECRET-ARGUMENT" }, metadata: { toolCalls } } });
  json(".config/opencode/opencode.json", { mcp: { "my-files": {} } });
  db(".local/share/opencode/opencode.db", "CREATE TABLE session_part (session_id TEXT, type TEXT, time_created INTEGER, data TEXT); CREATE TABLE session_message (session_id TEXT, type TEXT, time_created INTEGER, data TEXT); CREATE TABLE part (id TEXT, session_id TEXT, time_created INTEGER, data TEXT)", (add) => {
    add("session_part", "o", "tool", time("04-10", 9), ran("e1", { tool: "search", status: "completed" }, { tool: "supabase.list_tables", status: "completed", input: "SECRET-ARGUMENT" }, { tool: "supabase.execute_sql", status: "error" })); add("session_part", "o", "text", time("04-10", 9), JSON.stringify({ type: "text", text: "SECRET-PROMPT" }));
    add("session_message", "o", "assistant", time("04-10", 9), JSON.stringify({ content: [{ type: "text", text: "SECRET-PROMPT" }, JSON.parse(ran("e2", { tool: "supabase.list_tables", status: "completed" }))] }));
    add("part", "p1", "o", time("04-10", 9), JSON.stringify({ type: "tool", tool: "my-files_open", state: { status: "completed" } })); add("part", "p2", "o", time("04-10", 9), JSON.stringify({ type: "tool", tool: "apply_patch", state: { status: "completed" } }));
  });

  db(".hermes/profiles/work/state.db", "CREATE TABLE messages (id INTEGER, session_id TEXT, tool_calls TEXT, timestamp REAL)", (add) => add("messages", 1, "h", JSON.stringify([{ id: "1", function: { name: "mcp__github__get_me", arguments: "SECRET-ARGUMENT" } }, { id: "2", function: { name: "terminal", arguments: "SECRET-ARGUMENT" } }]), time("04-11", 9) / 1000));

  // The hosts whose tools are called "mcp__server__tool" or nearly so. Each also has a tool of its own and a failed call.
  const secret = { q: "SECRET-ARGUMENT" };
  lines(".gemini/tmp/p/chats/session-1.jsonl", [{ sessionId: "g1", startTime: at("04-12") }, { id: "m1", timestamp: at("04-12"), type: "user", content: "SECRET-PROMPT" },
    { id: "m2", timestamp: at("04-12"), type: "gemini", toolCalls: [{ id: "a", name: "mcp_my_docs_find_page", displayName: "find_page (my_docs MCP Server)", args: secret, status: "executing" }, { id: "b", name: "read_file", displayName: "ReadFile", args: secret, status: "success" }] },
    { $set: { messages: [{ id: "m2", timestamp: at("04-12"), type: "gemini", toolCalls: [{ id: "a", name: "mcp_my_docs_find_page", displayName: "find_page (my_docs MCP Server)", args: secret, status: "error", resultDisplay: "SECRET-RESULT" }] }] } }]);
  json(".gemini/tmp/p/chats/session-2.json", { sessionId: "g2", messages: [{ id: "m1", timestamp: at("04-12"), type: "gemini", toolCalls: [{ id: "a", name: "mcp_github_get_me", args: secret, status: "success" }, { id: "b", name: "mcp_github_delete_repo", args: secret, status: "cancelled" }] }] });
  lines(".qwen/projects/p/chats/q.jsonl", [{ uuid: "1", sessionId: "q", timestamp: at("04-13"), type: "assistant", message: { parts: [{ text: "SECRET-PROMPT" }, { functionCall: { id: "a", name: "mcp__sentry__find_errors", args: secret } }, { functionCall: { id: "b", name: "read_file", args: secret } }] } }, { uuid: "2", sessionId: "q", timestamp: at("04-13"), type: "tool_result", message: { parts: [{ functionResponse: { name: "mcp__sentry__find_errors" } }] }, toolCallResult: { callId: "a", status: "error" } }]);
  const claw = (id, name) => ({ type: "message", timestamp: at("04-14"), message: { role: "assistant", content: [{ type: "toolCall", id, name, arguments: secret }] } }), clawed = (id, isError) => ({ type: "message", timestamp: at("04-14"), message: { role: "toolResult", toolCallId: id, isError, content: "SECRET-RESULT" } });
  lines(".openclaw/agents/main/sessions/o.jsonl", [claw("a", "linear__list_issues"), clawed("a", true), claw("b", "exec")]);
  db(".openclaw/agents/main/agent/openclaw-agent.sqlite", "CREATE TABLE transcript_events (session_id TEXT, seq INTEGER, event_json TEXT, created_at INTEGER)", (add) => { [claw("a", "linear__list_issues"), clawed("a", true), claw("c", "linear__get_issue")].forEach((e, i) => add("transcript_events", "o", i, JSON.stringify(e), time("04-14", 9))); });
  json(".config/kilo/kilo.json", { mcp: { "my-files": {} } });
  db(".local/share/kilo/kilo.db", "CREATE TABLE part (id TEXT, session_id TEXT, time_created INTEGER, data TEXT)", (add) => { add("part", "p1", "o", time("04-15", 9), JSON.stringify({ type: "tool", tool: "my-files_open", state: { status: "error" } })); add("part", "p2", "o", time("04-15", 9), JSON.stringify({ type: "tool", tool: "apply_patch", state: { status: "completed" } })); });
  json(`${apps}/Code/User/globalStorage/kilocode.kilo-code/tasks/1/ui_messages.json`, [{ ts: time("04-15", 9), type: "ask", ask: "use_mcp_server", text: JSON.stringify({ type: "use_mcp_tool", serverName: "sentry", toolName: "find_errors" }) }]);
  json(win ? "AppData/Local/crush/projects.json" : ".local/share/crush/projects.json", { projects: [{ path: join(home, "work"), data_dir: ".crush" }, { path: join(home, "gone"), data_dir: join(home, "gone/.crush") }] });
  db("work/.crush/crush.db", "CREATE TABLE messages (id TEXT, session_id TEXT, role TEXT, parts TEXT, created_at INTEGER)", (add) => {
    add("messages", "1", "c", "assistant", JSON.stringify([{ type: "text", data: { text: "SECRET-PROMPT" } }, { type: "tool_call", data: { id: "a", name: "mcp__stripe__list_prices__0a1b2c", input: JSON.stringify(secret), finished: true } }, { type: "tool_call", data: { id: "b", name: "bash", input: "{}" } }, { type: "tool_call", data: { id: "d", name: "mcp_stripe_get_price", input: "{}" } }]), time("04-16", 9) / 1000);
    add("messages", "2", "c", "tool", JSON.stringify([{ type: "tool_result", data: { tool_call_id: "a", name: "x", content: "SECRET-RESULT", is_error: true } }]), time("04-16", 10) / 1000); add("messages", "3", "c", "user", "not json", 1);
  });
  const loop = (event) => ({ type: "context.append_loop_event", event, time: time("04-17", 9) });
  lines(".kimi-code/sessions/w/k1/agents/main/wire.jsonl", [{ type: "metadata" }, loop({ type: "tool.call", toolCallId: "a", name: "mcp__notion__search", args: secret }), loop({ type: "tool.result", toolCallId: "a", result: { output: "SECRET-RESULT", isError: true } }), loop({ type: "tool.call", toolCallId: "b", name: "Shell", args: secret })]);
  lines(".factory/sessions/-work/d.jsonl", [{ type: "session_start", id: "d" }, { type: "message", timestamp: at("04-18"), message: { role: "assistant", content: [{ type: "tool_use", id: "a", name: "linear___list_issues", input: secret }, { type: "tool_use", id: "b", name: "sentry__find_errors", input: secret }, { type: "tool_use", id: "c", name: "Read", input: secret }] } }, { type: "message", timestamp: at("04-18"), message: { role: "user", content: [{ type: "tool_result", tool_use_id: "b", is_error: true, content: "SECRET-RESULT" }] } }]);
  json(".local/share/amp/threads/T-1.json", { id: "T-1", created: time("04-19", 9), messages: [{ role: "user", meta: { sentAt: time("04-19", 9) }, content: [{ type: "text", text: "SECRET-PROMPT" }] }, { role: "assistant", usage: { timestamp: at("04-19", 10) }, content: [{ type: "tool_use", id: "a", name: "mcp__context7__query_docs", input: secret }, { type: "tool_use", id: "b", name: "Bash", input: secret }, { type: "tool_use", id: "c", name: "mcp__context7__drop", input: {} }] }, { role: "user", content: [{ type: "tool_result", toolUseID: "a", run: { status: "error" } }, { type: "tool_result", toolUseID: "c", run: { status: "rejected-by-user" } }] }] });
  json(".continue/sessions/c.json", { sessionId: "c", history: [{ message: { role: "assistant", content: "SECRET-PROMPT" }, toolCallStates: [{ toolCallId: "a", status: "errored", parsedArgs: secret, tool: { uri: "mcp://gh/get_me", group: "GitHub", originalFunctionName: "get_me", function: { name: "github_get_me" } } }, { toolCallId: "b", status: "done", tool: { group: "Built-In", function: { name: "read_file" } } }] }] });
  const step2 = (update, h = 9) => ({ timestamp: time("04-20", h) / 1000, method: "session/update", params: { sessionId: "x1", update, _meta: { agentTimestampMs: time("04-20", h) } } });
  lines(".grok/sessions/%2Fwork/x1/updates.jsonl", [step2({ sessionUpdate: "tool_call", toolCallId: "a", title: "use_tool", rawInput: { tool_name: "github__get_me", tool_input: secret } }), step2({ sessionUpdate: "tool_call_update", toolCallId: "a", status: "failed" }), step2({ sessionUpdate: "tool_call", toolCallId: "b", title: "run_terminal_cmd", rawInput: secret })]);
  lines(".grok/agent-host/projects/p/agent-transcripts/x2/x2.jsonl", [{ role: "assistant", message: { content: [{ type: "tool_use", name: "CallDynamicTool", input: { namespace: "cursor", toolName: "read", arguments: secret } }, { type: "tool_use", name: "CallDynamicTool", input: { namespace: "linear", toolName: "list_issues", arguments: secret } }] } }]);

  // Cursor's newer way of calling a server from a project, and a chat of its command line.
  lines(`.cursor/projects/Users-me-work-shop/agent-transcripts/33333333/33333333.jsonl`, [{ role: "assistant", message: { content: [{ type: "tool_use", name: "CallDynamicTool", input: { namespace: "project-0-work-shop-my-docs", toolName: "find", arguments: secret } }, { type: "tool_use", name: "CallDynamicTool", input: { namespace: "cursor", toolName: "read", arguments: secret } }] } }]);
  db(".cursor/chats/h/44444444/store.db", "CREATE TABLE blobs (id TEXT, data BLOB); CREATE TABLE meta (key TEXT, value TEXT)", (add) => {
    add("meta", "0", Buffer.from(JSON.stringify({ createdAt: time("04-21", 9), name: "SECRET-PROMPT" })).toString("hex"));
    add("blobs", "1", Buffer.from(JSON.stringify({ role: "assistant", content: [{ type: "tool-call", toolCallId: "a", toolName: "CallMcpTool", args: { server: "user-notion", toolName: "search", arguments: secret } }, { type: "tool-call", toolCallId: "b", toolName: "Read", args: secret }] }))); add("blobs", "2", Buffer.from([1, 2, 255, 0]));
  });
  return home;
}
