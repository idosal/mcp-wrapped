// Reads transcript files and returns one small record per MCP call. It keeps the server name,
// tool name, time, session, whether the call failed, and which MCP features it used. Arguments,
// results and prompts are never copied out of the buffer. The one text it keeps is the page of an MCP App, which is the same for everybody. From logs it takes how a server signs in, never the key. Folder names are used to
// find local copies of MCP's own repositories, and never reach the page.
import { parentPort } from "node:worker_threads";
import { readFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { basename, dirname, join } from "node:path";
import { homedir } from "node:os";
import { byInput } from "./effect.mjs";
import { NL, b, eachChunk, eachHead, eachHit, eachLine, eachRow, parse, text } from "./lines.mjs";
import { rows, tables } from "./sqlite.mjs";

const ms = (t) => (typeof t === "string" ? Date.parse(t) : t < 1e11 ? t * 1000 : t);
/** Splits "server_tool" where the server is one of the known names. Null when none fits. */
const splitKnown = (name, servers, sep = "_") => { const s = servers.filter((x) => name.startsWith(x + sep)).sort((a, b) => b.length - a.length)[0]; return s ? [s, name.slice(s.length + sep.length)] : null; };

/** Notes the first and last folder a stretch of transcript was written in. */
const CWD = b('"cwd":"');
function folders(buf, end, out) {
  const region = buf.subarray(0, end);
  for (const i of new Set([region.indexOf(CWD), region.lastIndexOf(CWD)])) if (i >= 0) { const s = i + CWD.length, e = region.indexOf(34, s); if (e > s && e - s < 2000) { const f = parse(region.subarray(s - 1, e + 1)); if (f) out.folders.add(f); } }
}

const CC_RESULT = b('"type":"tool_result"'), CC_TASK = text('"mcpTask":{', 'Task":'), CC_READ = text('"name":"ReadMcpResource', "McpR"), CC_SKILL = text('"name":"Skill"', "Skill"), CC_PROMPTS = [text("(MCP)</command-name>", "(MCP)<"), text("<command-name>/mcp__", ">/mcp")];
/** Keeps the pages of MCP Apps found in the answer to reading a server's resource. */
function keepPages(answer, t, out) {
  if (typeof answer === "string") answer = answer.startsWith('{"contents"') && parse(b(answer));
  for (const c of Array.isArray(answer?.contents) ? answer.contents : []) keepPage(c, t, out);
}
/** What a call was asked to do, when its input says so. The input itself is not kept. */
const did = (tool, args) => { try { const v = byInput(tool, args); return v === undefined ? {} : { e: v }; } catch { return {}; } };
const keepPage = (c, t, out) => { if (typeof c?.uri === "string" && c.uri.startsWith("ui://") && /profile=mcp-app/.test(c.mimeType) && typeof c.text === "string" && c.text.length < 5e6 && /<(html|body|script|div)/i.test(c.text)) out.pages.push({ uri: c.uri, html: c.text, t }); };
const CC_PAGE = b("text/html;profile=mcp-app");
const CC_USE = b('"type":"tool_use","id":"'), CC_WHEN = b('"timestamp":"');
const CC_CALL = text('"name":"mcp__', ':"mcp__'), CC_ANSWER = text('"tool_use_id":"', '_id":"'), CC_RES = b('"tool_use_id":"'), CC_ERR = b('"is_error":true'), CC_DENY = b('"toolDenialKind":"'), CC_CONN = text("This connector is named ", "This c");
// Servers Cowork runs for itself: its shell, its panes, handing work to other sessions.
const COWORK_OWN = new Set(["workspace", "cowork", "session_info", "dispatch", "scheduled-tasks", "mcp-registry", "plugins", "skills", "visualize"]);
function claude(path, out, file) {
  const cowork = file.agent === "cowork", open = new Map(), days = new Map(), counted = new Set();
  /** Counts every tool call by day, the built-in tools' too. A resumed session repeats earlier lines, so each day also has the id of its first call. */
  const work = (line, head) => {
    let at = line.indexOf(CC_USE); if (at < 0 || head.includes('"type":"progress"')) return;
    const w = line.lastIndexOf(CC_WHEN) + CC_WHEN.length, t = new Date(line.latin1Slice(w, line.indexOf(34, w))); if (w < CC_WHEN.length || !(t > 0)) return;
    const day = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
    for (; at >= 0; at = line.indexOf(CC_USE, at + 1)) { const s = at + CC_USE.length, id = line.latin1Slice(s, Math.min(s + 100, line.indexOf(34, s))); if (counted.has(id)) continue; counted.add(id); const d = days.get(day); if (d) d[1]++; else days.set(day, [day, 1, id]); }
  };
  const asked = (d) => {
    const t = Date.parse(d?._audit_timestamp ?? d?.timestamp); if (d?.type !== "assistant" || !Array.isArray(d.message?.content) || !t) return;
    for (const c of d.message.content) {
      if (c?.type !== "tool_use" || !c.id || typeof c.name !== "string") continue;
      const add = (x) => { const e = { id: c.id, t, ...x }; open.set(c.id, e); out.extras.push(e); }, cut = c.name.startsWith("mcp__") ? c.name.indexOf("__", 5) : -1;
      if (cut >= 0) {
        const server = c.name.slice(5, cut), call = { id: c.id, t, server, tool: c.name.slice(cut + 2), session: d.sessionId ?? d.session_id ?? path, agent: file.agent, failed: false, path, ...did(c.name.slice(cut + 2), c.input) };
        if (cowork && COWORK_OWN.has(server)) call.own = true;
        open.set(c.id, call); out.calls.push(call);
      }
      // Fetching an app's page is part of showing the app.
      else if (/^ReadMcpResource/.test(c.name)) { if (c.input?.uri?.startsWith?.("ui://")) open.set(c.id, { page: true }); else add({ f: /^ReadMcpResourceDir/.test(c.name) ? "filesystem" : "resources" }); }
      // A skill from a server is named "server:skill". So is one from a plugin, which is sorted out later.
      else if (c.name === "Skill" && /^[^:]+:/.test(c.input?.skill)) add({ f: "skills", server: c.input.skill.split(":")[0] });
    }
  };
  const close = (id, denied, failed) => { const call = open.get(id); if (!call) return; open.delete(id); if (denied) call.denied = true; else if (failed) call.failed = true; };
  const answered = (line) => {
    let at = line.indexOf(CC_RES); if (at < 0) return;
    const idAt = (i) => { const s = i + CC_RES.length, e = line.indexOf(34, s); return e > 0 && e - s < 100 ? line.toString("latin1", s, e) : ""; }, ids = [];
    for (; at >= 0; at = line.indexOf(CC_RES, at + 1)) ids.push(idAt(at));
    // Other lines can name a call too, so only a result counts as its answer.
    if (!ids.some((id) => open.has(id)) || !line.includes(CC_RESULT)) return;
    if (ids.some((id) => open.get(id)?.page)) {
      const d = parse(line), t = Date.parse(d?.timestamp); if (d?.type === "user" && t) { keepPages(d.toolUseResult, t, out); for (const c of Array.isArray(d.message?.content) ? d.message.content : []) if (c?.type === "tool_result") keepPages(typeof c.content === "string" ? c.content : c.content?.[0]?.text, t, out); }
    }
    if (ids.length === 1) return close(ids[0], line.includes(CC_DENY), line.includes(CC_ERR));
    const d = parse(line); for (const c of Array.isArray(d?.message?.content) ? d.message.content : []) if (c?.type === "tool_result") close(c.tool_use_id, d.toolDenialKind, c.is_error === true);
  };
  eachChunk(path, (buf, end) => {
    folders(buf, end, out);
    eachHead(buf, end, 1000, (start, stop, head) => {
      const line = buf.subarray(start, stop), has = (x) => x(line);
      if (head.includes('"tool_use_id":"')) { if (open.size) answered(line); return; }
      const said = head.includes('"role":"assistant"'); if (said && !cowork) work(line, head);
      if (has(CC_CALL) || has(CC_READ) || has(CC_SKILL)) asked(parse(line));
      if (said) return;
      if (open.size && has(CC_ANSWER)) answered(line);
      if (has(CC_CONN)) for (const m of line.toString("utf8").matchAll(/## ([0-9a-f]{8}-[0-9a-f-]{27})(?:\\+n)+This connector is named \\*"([^"\\]{1,80})/g)) out.connectors[m[1]] = m[2];
      // The note Claude Code leaves when a server's task has news.
      if (has(CC_TASK)) { const d = parse(line); if (d?.type === "attachment" && d.attachment?.origin?.mcpTask) out.extras.push({ id: d.uuid, t: Date.parse(d.timestamp), f: "tasks" }); }
      if (CC_PROMPTS.some(has)) { const d = parse(line), text = d?.message?.content; if (d?.type === "user" && typeof text === "string" && /^\s*(<command-message>[^<]*<\/command-message>\s*)?<command-name>\/([^<]* \(MCP\)|mcp__[^<]*)<\/command-name>/.test(text)) out.extras.push({ id: d.uuid, t: Date.parse(d.timestamp), f: "prompts" }); }
    });
  });
  out.work = [...days.values()];
}

/** The Claude app keeps each session's connector tools. One that opens an app points to the ui:// resource with its interface. */
/** The address of the interface a tool comes with: the MCP Apps field, its older spelling, or the one ChatGPT apps used before it. */
const appOf = (meta) => [meta?.ui?.resourceUri, meta?.["ui/resourceUri"], meta?.["openai/outputTemplate"]].find((u) => typeof u === "string" && u.startsWith("ui://"));
/** Whether a tool can't be called without a file: its input has the mark of MCP's file upload extension. */
const takesFile = (t) => { const s = t?.inputSchema; return Array.isArray(s?.required) && s.required.some((k) => s.properties?.[k] && JSON.stringify(s.properties[k]).includes('"x-mcp-file"')); };
function claudeTools(path, out) {
  for (const s of JSON.parse(readFileSync(path, "utf8"))?.remoteMcpServersConfig ?? []) {
    if (!s?.name) continue; if (s.uuid) out.connectors[s.uuid] ??= s.name;
    for (const t of s.tools ?? []) { if (typeof t?.annotations?.readOnlyHint === "boolean") out.marks.push([s.name + "\n" + t.name, t.annotations.readOnlyHint]); if (appOf(t?._meta)) out.apps.push([s.name + "\n" + t.name, appOf(t._meta)]); if (takesFile(t)) out.files.add(s.name + "\n" + t.name); }
  }
}

const CX_READ = b('"name":"read_mcp_resource"');
const CX_KIND = /"type":"(session_meta|turn_context|function_call|item_completed|mcp_tool_call_end)"/, CX_NAMES = [b('"name":"mcp__'), b('"namespace":"mcp__')];
// Codex routes ChatGPT connectors through one server and prefixes the tool: "google_drive.search".
const codexName = (server, tool) => { const dot = tool.indexOf("."); return server === "codex_apps" && dot > 0 ? [tool.slice(0, dot), tool.slice(dot + 1)] : [server, tool]; };
function codexTools(path, out) { for (const t of JSON.parse(readFileSync(path, "utf8"))?.tools ?? []) if (t?.tool?.name) { const k = codexName(t.server_name, t.tool.name).join("\n"); if (typeof t.tool.annotations?.readOnlyHint === "boolean") out.marks.push([k, t.tool.annotations.readOnlyHint]); if (appOf(t.tool._meta)) out.apps.push([k, appOf(t.tool._meta)]); if (takesFile(t.tool)) out.files.add(k); } }
async function codex(path, out, { size }) {
  // Codex compresses a session once it has not been used for a while.
  const packed = path.endsWith(".zst"), session = packed ? path.slice(0, -4) : path, asked = new Map(); let logged = false;
  const push = (id, t, server, tool, failed, app, args) => {
    logged = true;
    // Codex's own tools for reading a server's resources are logged as if they were the server's.
    if (/^(read|list)_mcp_resource/.test(tool)) { if (tool === "read_mcp_resource" && !JSON.stringify(args ?? "").includes("ui://")) out.extras.push({ id: "cx:" + id, t, f: "resources", failed }); return; }
    const linked = server === "codex_apps"; [server, tool] = codexName(server, tool);
    out.calls.push({ id: "cx:" + id, t, server, tool, session, agent: "codex", failed, path, ...did(tool, args), ...(app && { app }), ...(linked && { linked: true }) });
  };
  // Sessions are mostly pictures and long outputs. A line says what it is in its first bytes, so only the ones that matter are read.
  const want = (head) => { const kind = CX_KIND.exec(head)?.[1]; return kind && (kind !== "item_completed" || head.includes('"type":"McpToolCall"')); };
  await eachLine(path, size, 700, want, (line, head) => {
    const kind = CX_KIND.exec(head)[1]; if (kind === "session_meta" || kind === "turn_context") return void folders(line, line.length, out);
    if (kind === "function_call") {
      const read = line.includes(CX_READ); if (!read && (logged || !CX_NAMES.some((x) => line.includes(x)))) return;
      const d = parse(line), p = d?.payload; if (p?.type !== "function_call" || !p.call_id) return;
      if (p.name === "read_mcp_resource") { if (!String(p.arguments).includes("ui://")) out.extras.push({ id: "cx:" + p.call_id, t: Date.parse(d.timestamp), f: "resources" }); return; }
      if (logged || !(p.namespace ?? p.name)?.startsWith?.("mcp__")) return;
      const [server, tool] = p.namespace ? [p.namespace.replace(/^mcp__|__$/g, ""), p.name] : p.name.slice(5).split(/__(.*)/s); if (server && tool) asked.set(p.call_id, [Date.parse(d.timestamp), server, tool, p.arguments]);
    } else if (kind === "item_completed") {
      const d = parse(line), i = d?.payload?.item;
      if (i?.type !== "McpToolCall" || !i.server || !i.tool) return;
      push(i.id, d.payload.started_at_ms ?? Date.parse(d.timestamp), i.server, i.tool, i.status === "failed" || i.result?.isError === true, i.mcpAppResourceUri, i.arguments);
      if (i.tool === "read_mcp_resource" && line.includes(CC_PAGE)) keepPages(i.result?.content?.[0]?.text, Date.parse(d.timestamp), out);
    } else {
      const d = parse(line), p = d?.payload; if (!p?.invocation?.server) return;
      push(p.call_id, Date.parse(d.timestamp), p.invocation.server, p.invocation.tool, Boolean(p.result?.Err || p.result?.Ok?.isError || p.result?.Ok?.is_error), p.mcp_app_resource_uri, p.invocation.arguments);
    }
  });
  // The first versions noted only that the agent asked for a call.
  if (!logged) for (const [id, [t, server, tool, args]] of asked) push(id, t, server, tool, false, undefined, args);
}

const CP_START = b('"mcpServerName":"'), CP_END = b('"tool.execution_complete"');
function copilot(path, out) {
  const open = new Map();
  eachChunk(path, (buf, end) => {
    eachHit(buf, end, CP_START, (line) => {
      const d = parse(line), x = d?.data;
      if (d?.type !== "tool.execution_start" || !x?.mcpServerName) return;
      const call = { id: "cp:" + x.toolCallId, t: Date.parse(d.timestamp), server: x.mcpConfigServerName ?? x.mcpServerName, tool: x.mcpToolName ?? x.toolName, session: path, agent: "copilot", failed: false, ...did(x.mcpToolName ?? x.toolName, x.arguments) };
      if (call.t) { open.set(x.toolCallId, call); out.calls.push(call); }
    });
    if (open.size) eachHit(buf, end, CP_END, (line) => {
      const d = parse(line), call = open.get(d?.data?.toolCallId);
      if (call && d.data.success === false) call.failed = true;
    });
  });
}

// Newer versions call every tool the same way, and name their own "cursor" too.
const CU_CALL = b('"name":"CallMcpTool"'), CU_ANY = b('"name":"CallDynamicTool"');
/** A server from a project is called "project-0-<folder>-<server>". The folder is the end of the name of the folder the transcript is in. */
function cursorServer(name, path) {
  const rest = /^project-\d+-(.+)$/.exec(name)?.[1]; if (!rest) return name.replace(/^user-/, "");
  const folder = "-" + (/[\\/]projects[\\/]([^\\/]+)/.exec(path)?.[1] ?? "").toLowerCase();
  for (let i = rest.lastIndexOf("-"); i > 0; i = rest.lastIndexOf("-", i - 1)) if (folder.endsWith("-" + rest.slice(0, i).toLowerCase())) return rest.slice(i + 1);
  return rest;
}
function cursor(path, out, { mtime, agent }) {
  // Cursor puts "user-" before servers a person added. Its transcripts carry no times. The file's last change dates the session; the hour stays unknown.
  let n = 0;
  const take = (line) => {
    for (const c of parse(line)?.message?.content ?? []) {
      const server = c?.type === "tool_use" && (c.name === "CallMcpTool" ? c.input?.server : c.name === "CallDynamicTool" && !/^(cursor|grok)$/.test(c.input?.namespace) && c.input?.namespace); if (!server || !c.input.toolName) continue;
      out.calls.push({ id: `cu:${path}:${n++}`, t: mtime, server: cursorServer(server, path), tool: c.input.toolName, session: "cu:" + basename(path, ".jsonl"), agent, failed: false, dayOnly: true, ...did(c.input.toolName, c.input.arguments) });
    }
  };
  eachChunk(path, (buf, end) => { eachHit(buf, end, CU_CALL, take); eachHit(buf, end, CU_ANY, take); });
}
/** Cursor's command line kept each chat in a database of its own before it wrote transcripts. */
function cursorChat(path, out, { mtime }) {
  const chat = basename(dirname(path)); let t = mtime; try { t = JSON.parse(Buffer.from(rows(path, "SELECT value FROM meta LIMIT 1")[0].value, "hex")).createdAt ?? t; } catch {}
  for (const { v } of rows(path, `SELECT CAST(data AS TEXT) AS v FROM blobs WHERE instr(data, '"tool-call"') > 0 AND (instr(data, '"CallMcpTool"') > 0 OR instr(data, '"CallDynamicTool"') > 0)`)) for (const c of parse(b(v))?.content ?? []) {
    const a = c?.args ?? c?.input, server = c?.type === "tool-call" && (c.toolName === "CallMcpTool" ? a?.server : c.toolName === "CallDynamicTool" && a?.namespace !== "cursor" && a?.namespace); if (!server || !a.toolName) continue;
    out.calls.push({ id: `cs:${chat}:${c.toolCallId}`, t, server: cursorServer(server, path), tool: a.toolName, session: "cu:" + chat, agent: "cursor", failed: false, dayOnly: true, ...did(a.toolName, a.arguments) });
  }
}
function cursorDb(path, out) {
  const f = (k) => `json_extract(v, '$.toolFormerData.${k}')`, first = (k) => `CASE WHEN json_valid(${f("params")}) THEN json_extract(${f("params")}, '$.tools[0].${k}') END`;
  const list = rows(path, `SELECT substr(key, 10, 36) AS chat, json_extract(v, '$.createdAt') AS t, ${f("toolCallId")} AS id, ${f("name")} AS name, ${f("status")} AS status, ${f("userDecision")} AS decision, ${first("serverName")} AS server, ${first("name")} AS tool, ${f("rawArgs")} AS args
    FROM (SELECT key, CAST(value AS TEXT) AS v FROM cursorDiskKV WHERE key >= 'bubbleId:' AND key < 'bubbleId;' AND instr(value, '"toolFormerData"') > 0 AND instr(value, '"name":"mcp') > 0) WHERE json_valid(v)`)
    .filter((r) => r.name?.startsWith("mcp") && r.id);
  const known = [...new Set(list.map((r) => r.server).filter(Boolean))];
  // Older messages have no time of their own, so the chat's last change dates them.
  const undated = [...new Set(list.filter((r) => !r.t).map((r) => r.chat))].filter((c) => /^[\w-]+$/.test(c)), chats = new Map();
  if (undated.length) for (const r of rows(path, `SELECT substr(key, 14) AS chat, coalesce(json_extract(CAST(value AS TEXT), '$.lastUpdatedAt'), json_extract(CAST(value AS TEXT), '$.createdAt')) AS t FROM cursorDiskKV WHERE key IN (${undated.map((c) => `'composerData:${c}'`).join(",")}) AND json_valid(CAST(value AS TEXT))`)) chats.set(r.chat, r.t);
  for (const r of list) {
    const [server, tool] = r.server && r.tool ? [r.server, r.tool] : splitKnown(r.name.slice(4), known) ?? [];
    const t = ms(r.t ?? chats.get(r.chat));
    if (server && t) out.calls.push({ id: "cd:" + r.id, t, server: server.replace(/^user-/, ""), tool, session: "cu:" + r.chat, agent: "cursor", failed: r.status === "error", ...did(tool, r.args), ...(r.decision === "rejected" && { denied: true }), ...(!r.t && { dayOnly: true }) });
  }
}

function vscode(path, out) {
  const times = [], plain = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "_");
  const take = (parts, t) => {
    for (const p of Array.isArray(parts) ? parts : []) {
      const id = p?.toolId ?? "", src = p?.source;
      // VS Code asks questions of its own the same way. One from a server says so.
      if (p?.kind === "elicitationSerialized" && t && / \(MCP Server\)$/.test(p.subtitle?.value ?? p.subtitle ?? "")) out.extras.push({ id: "vs:" + createHash("sha256").update([path, t, JSON.stringify([p.subtitle, p.message])].join("\n")).digest("base64"), t, f: "elicitation" });
      if (p?.kind !== "toolInvocationSerialized" || !t || !(src ? src.type === "mcp" : id.startsWith("mcp_"))) continue;
      const origin = /^(.+) \(MCP Server\)$/.exec(p.originMessage?.value ?? p.originMessage ?? "")?.[1], rest = id.replace(/^mcp_/, "");
      let server = src?.label ?? src?.serverLabel ?? origin, tool = rest;
      if (server) { // The id holds the server's name, cut short when it is long.
        for (let k = plain(server); k; k = k.slice(0, -1)) if (plain(rest).startsWith(k + "_")) { tool = rest.slice(k.length + 1); break; }
        server = server.split("/").at(-1);
      } else { const cut = rest.indexOf("_"); if (cut < 1) continue; server = rest.slice(0, cut); tool = rest.slice(cut + 1); }
      const said = typeof p.isConfirmed === "object" ? p.isConfirmed?.type : p.isConfirmed;
      out.calls.push({ id: "vs:" + p.toolCallId, t, server, tool, session: path, agent: "vscode", failed: p.resultDetails?.isError === true, ...did(tool, p.toolSpecificData?.rawInput), ...(appOf({ ui: p.toolSpecificData?.mcpAppData }) && { app: appOf({ ui: p.toolSpecificData.mcpAppData }) }), ...((said === false || said === 0 || said === 5) && { denied: true }) });
    }
  };
  const add = (list) => { for (const r of list ?? []) { times.push(r?.timestamp); take(r?.response, r?.timestamp); } };
  if (path.endsWith(".json")) return add(JSON.parse(readFileSync(path, "utf8")).requests);
  // Newer chats are a log of edits to one object: 0 sets it, 1 sets a field, 2 adds to a list, first cutting it to length i.
  eachRow(path, ({ kind, k = [], v, i }) => {
    if (kind === 0) { times.length = 0; add(v?.requests); }
    else if (k[0] !== "requests") return;
    else if (k.length === 1) { if (kind === 1) times.length = 0; else if (kind === 2 && i !== undefined) times.length = i; add(v); }
    else if (k[2] === "response" && k.length === 3) take(v, times[k[1]]);
  });
}

function cline(path, out, { agent }) {
  for (const m of JSON.parse(readFileSync(path, "utf8"))) {
    if (m?.ask !== "use_mcp_server" && m?.say !== "use_mcp_server") continue;
    const x = parse(Buffer.from(m.text ?? ""));
    if (x?.type === "use_mcp_tool" && x.serverName && x.toolName) out.calls.push({ id: `cl:${path}:${m.ts}`, t: m.ts, server: x.serverName, tool: x.toolName, session: path, agent, failed: false, ...did(x.toolName, x.arguments) });
  }
}

function antigravity(path, out) {
  const [root, rest] = path.split(/[\\/]brain[\\/]/), session = "ag:" + rest.split(/[\\/]/)[0], waiting = [];
  let known = []; try { known = readdirSync(join(root, "mcp")); } catch {}
  eachRow(path, (d) => {
    (d.tool_calls ?? []).forEach((c, i) => {
      let call = null;
      const [server, tool] = c.name === "call_mcp_tool" ? [c.args?.ServerName, c.args?.ToolName] : c.name?.startsWith("mcp_") ? splitKnown(c.name.slice(4), known) ?? [/^[^_]+/.exec(c.name.slice(4))?.[0], c.name.slice(4).replace(/^[^_]+_/, "")] : [];
      if (server && tool) out.calls.push((call = { id: `${session}:${d.step_index}:${i}`, t: Date.parse(d.created_at), server, tool, session, agent: "antigravity", failed: false, ...did(tool, c.name === "call_mcp_tool" ? c.args?.Arguments : c.args) }));
      waiting.push(call);
    });
    // Each tool call is answered by one later step, in order.
    if (d.type === "GENERIC") { const call = waiting.shift(); if (call && d.status === "ERROR") { if (/^permission check failed/.test(d.error)) call.denied = true; else call.failed = true; } }
  });
}

function kiro(path, out) {
  eachRow(path, ({ timestamp, payload: p }) => {
    const server = p?._meta?.kiro?.serverName;
    if (p?.type === "tool_result" && server) out.calls.push({ id: "ki:" + p.toolCallId, t: Date.parse(timestamp), server, tool: p.title?.startsWith(`@${server}/`) ? p.title.slice(server.length + 2) : p.actionType ?? "tool", session: path, agent: "kiro", failed: p.success === false, path, ...(p._meta.kiro.mcpApp && { app: p._meta.kiro.mcpApp.resourceUri ?? true }) });
  });
}

// Extensions that come with Goose.
const GOOSE_OWN = new Set(["developer", "computercontroller", "platform", "extensionmanager", "todo", "chatrecall", "skills", "apps", "summon", "memory", "autovisualiser", "tutorial", "code_execution", "summarize", "analyze", "tom", "orchestrator"]);
function goose(path, out) {
  const open = new Map();
  for (const r of rows(path, `SELECT m.session_id AS s, m.created_timestamp AS t, json_extract(j.value, '$.type') AS type, json_extract(j.value, '$.id') AS id, json_extract(j.value, '$.toolCall.value.name') AS name, json_extract(j.value, '$.toolCall.value.arguments') AS args, json_extract(j.value, '$.toolResult.status') AS status, json_extract(j.value, '$.toolResult.value.isError') AS bad, json_extract(j.value, '$._meta.ui.resourceUri') AS ui
    FROM messages m, json_each(CASE WHEN json_valid(m.content_json) THEN m.content_json ELSE '[]' END) j WHERE json_extract(j.value, '$.type') IN ('toolRequest', 'toolResponse')`)) {
    const key = r.s + ":" + r.id;
    if (r.type === "toolResponse") { const c = open.get(key); if (c) { if (r.status === "error" || r.bad) c.failed = true; } continue; }
    const m = /([\w-]+?)__([\w-]+)$/.exec(r.name ?? "");
    if (!m) continue;
    const call = { id: "go:" + key, t: ms(r.t), server: m[1], tool: m[2], session: "go:" + r.s, agent: "goose", failed: false, path, ...did(m[2], r.args), ...(appOf({ ui: { resourceUri: r.ui } }) && { app: r.ui }), ...(GOOSE_OWN.has(m[1]) && { own: true }) };
    open.set(key, call); out.calls.push(call);
  }
}

/** Goose keeps the page of every app it has shown. */
function appPages(path, out, { mtime }) { keepPage(JSON.parse(readFileSync(path, "utf8")), mtime, out); }

/** OpenCode, and Kilo Code, which is made from it. */
function opencode(path, out, { agent }) {
  // MCP tools run inside an "execute" call, which lists them as "server.tool".
  const own = agent === "kilo" ? "kl" : "oc", folder = agent === "kilo" ? "kilo" : "opencode", has = tables(path), push = (r) => { const dot = r.name?.indexOf(".") ?? -1; if (dot > 0) out.calls.push({ id: `${own}:${r.id}:${r.k}`, t: ms(r.t), server: r.name.slice(0, dot), tool: r.name.slice(dot + 1), session: `${own}:${r.s}`, agent, failed: r.status === "error", ...did(r.name.slice(dot + 1), r.args) }); };
  const calls = "json_extract(j.value, '$.tool') AS name, json_extract(j.value, '$.status') AS status, json_extract(j.value, '$.input') AS args, j.key AS k";
  if (has.has("session_part")) rows(path, `SELECT p.session_id AS s, p.time_created AS t, json_extract(p.data, '$.id') AS id, ${calls} FROM session_part p, json_each(p.data, '$.state.metadata.toolCalls') j WHERE p.type = 'tool'`).forEach(push);
  if (has.has("session_message")) rows(path, `SELECT m.session_id AS s, m.time_created AS t, json_extract(c.value, '$.id') AS id, ${calls} FROM session_message m, json_each(m.data, '$.content') c, json_each(CASE WHEN c.type = 'object' THEN c.value ELSE '{}' END, '$.state.metadata.toolCalls') j WHERE m.type = 'assistant'`).forEach(push);
  // Before that, every MCP tool was its own call named "server_tool". The settings file says which names are servers.
  if (!has.has("part")) return;
  const known = [];
  for (const f of [`${folder}.json`, `${folder}.jsonc`, ...(agent === "kilo" ? ["opencode.json", "opencode.jsonc"] : [])]) try { known.push(...Object.keys(JSON.parse(readFileSync(join(process.env.XDG_CONFIG_HOME || join(homedir(), ".config"), folder, f), "utf8").replace(/^\s*\/\/.*$/gm, "")).mcp ?? {}).map((s) => s.replace(/[^\w-]/g, "_"))); } catch {}
  if (known.length) for (const r of rows(path, "SELECT id, session_id AS s, time_created AS t, json_extract(data, '$.tool') AS name, json_extract(data, '$.state.status') AS status, json_extract(data, '$.state.input') AS args FROM part WHERE json_extract(data, '$.type') = 'tool'")) {
    const [server, tool] = splitKnown(r.name ?? "", known) ?? [];
    if (server) out.calls.push({ id: `${own}:${r.id}`, t: ms(r.t), server, tool, session: `${own}:${r.s}`, agent, failed: r.status === "error", ...did(tool, r.args) });
  }
}

function hermes(path, out) {
  for (const r of rows(path, `SELECT m.id AS n, m.session_id AS s, m.timestamp AS t, j.key AS k, json_extract(j.value, '$.function.name') AS name, json_extract(j.value, '$.function.arguments') AS args FROM messages m, json_each(CASE WHEN json_valid(m.tool_calls) THEN m.tool_calls ELSE '[]' END) j WHERE m.tool_calls IS NOT NULL`)) {
    const m = /^mcp__(.+?)__(.+)$/.exec(r.name ?? "");
    if (m) out.calls.push({ id: `he:${path}:${r.n}:${r.k}`, t: ms(r.t), server: m[1], tool: m[2], session: `he:${path}:${r.s}`, agent: "hermes", failed: false, ...did(m[2], r.args) });
  }
}

/** The server and tool in a name like "mcp__server__tool", or null when it isn't one. */
const named = (name, form = /^mcp__(.+?)__(.+)$/) => { const m = typeof name === "string" && form.exec(name); return m ? [m[1], m[2]] : null; };
const NAMED = b('"mcp__');

/** Gemini CLI writes a message again each time it changes, so the last one counts. */
function gemini(path, out, { agent }) {
  let session = path; const calls = new Map();
  const take = (m) => { for (const c of Array.isArray(m?.toolCalls) ? m.toolCalls : []) {
    const shown = /^(.+) \((.+) MCP Server\)$/.exec(c?.displayName ?? ""), [server, tool] = shown ? [shown[2], shown[1]] : named(c?.name) ?? named(c?.name, /^mcp_([^_]+)_(.+)$/) ?? [], t = Date.parse(c?.timestamp ?? m.timestamp);
    if (server && t) calls.set(c.id, { t, server, tool, agent, failed: c.status === "error", ...did(tool, c.args), ...(c.status === "cancelled" && { denied: true }) });
  } };
  const all = (d) => { if (d?.sessionId) session = d.sessionId; for (const m of d?.messages ?? d?.$set?.messages ?? []) take(m); take(d); };
  if (path.endsWith(".json")) all(JSON.parse(readFileSync(path, "utf8"))); else eachRow(path, all);
  for (const [id, c] of calls) out.calls.push({ id: `ge:${session}:${id}`, session: "ge:" + session, ...c });
}

function qwen(path, out) {
  const open = new Map();
  eachChunk(path, (buf, end) => eachHit(buf, end, NAMED, (line) => {
    const d = parse(line), t = Date.parse(d?.timestamp); if (!t) return;
    if (d.type === "tool_result") { const r = d.toolCallResult, call = open.get(r?.callId); if (call && r.status === "error") call.failed = true; if (call && r.status === "cancelled") call.denied = true; return; }
    for (const { functionCall: c } of Array.isArray(d.message?.parts) ? d.message.parts : []) {
      const [server, tool] = named(c?.name) ?? []; if (!server) continue;
      const call = { id: `qw:${t}:${c.id}`, t, server, tool, session: "qw:" + d.sessionId, agent: "qwen", failed: false, ...did(tool, c.args) }; open.set(c.id, call); out.calls.push(call);
    }
  }));
}

/** OpenClaw calls them "server__tool". It kept transcripts in files before it had a database, and a call that is in both is the same call. */
function openclawRows(session, out) {
  const open = new Map();
  return (d, when) => {
    const m = d?.message, t = Date.parse(d?.timestamp) || ms(m?.timestamp ?? when); if (d?.type !== "message" || !t) return;
    if (m?.role === "toolResult") { const call = open.get(m.toolCallId); if (call && m.isError) call.failed = true; return; }
    for (const c of m?.role === "assistant" && Array.isArray(m.content) ? m.content : []) {
      const [server, tool] = (c?.type === "toolCall" && named(c.name, /^(?:mcp__)?(.+?)__(.+)$/)) || []; if (!server) continue;
      const call = { id: `ow:${t}:${c.id}`, t, server, tool, session: "ow:" + session, agent: "openclaw", failed: false, ...did(tool, c.arguments) }; open.set(c.id, call); out.calls.push(call);
    }
  };
}
const OW_CALL = b('"toolCall"'), OW_BAD = b('"isError":true');
function openclaw(path, out) {
  const row = openclawRows(basename(path).split(".jsonl")[0], out);
  eachChunk(path, (buf, end) => { eachHit(buf, end, OW_CALL, (l) => row(parse(l))); eachHit(buf, end, OW_BAD, (l) => row(parse(l))); });
}
function openclawDb(path, out) {
  if (!tables(path).has("transcript_events")) return;
  const chats = new Map(); for (const r of rows(path, `SELECT session_id AS s, event_json AS v, created_at AS t FROM transcript_events WHERE instr(event_json, '"toolCall"') > 0 OR instr(event_json, '"isError":true') > 0 ORDER BY session_id, seq`)) { if (!chats.has(r.s)) chats.set(r.s, openclawRows(r.s, out)); chats.get(r.s)(parse(b(r.v)), r.t); }
}

function crush(path, out) {
  const open = new Map();
  for (const r of rows(path, `SELECT m.session_id AS s, m.created_at AS t, json_extract(j.value, '$.type') AS type, json_extract(j.value, '$.data.id') AS id, json_extract(j.value, '$.data.name') AS name, json_extract(j.value, '$.data.input') AS args, json_extract(j.value, '$.data.tool_call_id') AS of, json_extract(j.value, '$.data.is_error') AS bad
    FROM messages m, json_each(CASE WHEN json_valid(m.parts) THEN m.parts ELSE '[]' END) j WHERE json_extract(j.value, '$.type') IN ('tool_call', 'tool_result') ORDER BY m.created_at`)) {
    if (r.type === "tool_result") { const call = open.get(`${r.s}:${r.of}`); if (call && r.bad) call.failed = true; continue; }
    // A name that was too long or had other characters ends with a short code. Older versions wrote "mcp_server_tool".
    const [server, tool] = named(r.name?.replace(/^(mcp__.+__.+)__[0-9a-f]{6}$/, "$1")) ?? named(r.name, /^mcp_([^_]+)_(.+)$/) ?? []; if (!server) continue;
    const call = { id: `cr:${r.s}:${r.id}`, t: ms(r.t), server, tool, session: "cr:" + r.s, agent: "crush", failed: false, ...did(tool, r.args) }; open.set(`${r.s}:${r.id}`, call); out.calls.push(call);
  }
}

const KI_CALL = b('"tool.call"'), KI_BAD = b('"isError":true');
function kimi(path, out) {
  const open = new Map(), session = "ko:" + path.split(/[\\/]/).at(-4);
  eachChunk(path, (buf, end) => {
    eachHit(buf, end, KI_CALL, (line) => {
      const d = parse(line), c = d?.event, t = typeof d?.time === "string" ? Date.parse(d.time) : ms(d?.time), [server, tool] = (c?.type === "tool.call" && named(c.name)) || []; if (!server || !t) return;
      const call = { id: `ko:${t}:${c.toolCallId}`, t, server, tool, session, agent: "kimi", failed: false, ...did(tool, c.args) }; open.set(c.toolCallId, call); out.calls.push(call);
    });
    if (open.size) eachHit(buf, end, KI_BAD, (line) => { const c = parse(line)?.event, call = c?.type === "tool.result" && open.get(c.toolCallId); if (call && c.result?.isError) call.failed = true; });
  });
}

const FD_CALL = b('"tool_use"');
/** Droid's lines are like Claude Code's. Its tools were "server___tool" and are "server__tool" now. */
function droid(path, out) {
  const open = new Map();
  eachChunk(path, (buf, end) => {
    eachHit(buf, end, FD_CALL, (line) => {
      const d = parse(line), t = Date.parse(d?.timestamp); if (!t || !Array.isArray(d.message?.content)) return;
      for (const c of d.message.content) {
        const [server, tool] = (c?.type === "tool_use" && named(c.name, /^(?:mcp__)?(.+?)_{2,3}(.+)$/)) || []; if (!server) continue;
        const call = { id: `fd:${c.id}`, t, server, tool, session: "fd:" + basename(path, ".jsonl"), agent: "droid", failed: false, ...did(tool, c.input) }; open.set(c.id, call); out.calls.push(call);
      }
    });
    if (open.size) eachHit(buf, end, CC_ERR, (line) => { for (const c of parse(line)?.message?.content ?? []) if (c?.type === "tool_result" && c.is_error) { const call = open.get(c.tool_use_id); if (call) call.failed = true; } });
  });
}

function amp(path, out, { mtime }) {
  const d = JSON.parse(readFileSync(path, "utf8")), open = new Map(), when = (x) => (typeof x === "string" ? Date.parse(x) : x > 0 ? ms(x) : 0); let last = 0;
  for (const m of d.messages ?? []) {
    const t = when(m?.usage?.timestamp ?? m?.timestamp ?? m?.meta?.sentAt); if (t) last = t;
    for (const c of Array.isArray(m?.content) ? m.content : []) {
      if (c?.type === "tool_result") { const call = open.get(c.toolUseID), said = c.run?.status; if (call && said === "error") call.failed = true; if (call && /^(rejected|cancelled)/.test(said)) call.denied = true; continue; }
      const [server, tool] = (c?.type === "tool_use" && named(c.name)) || []; if (!server) continue;
      const call = { id: `am:${c.id}`, t: last || when(d.created) || mtime, server, tool, session: "am:" + (d.id ?? path), agent: "amp", failed: false, ...(!last && { dayOnly: true }), ...did(tool, c.input) }; open.set(c.id, call); out.calls.push(call);
    }
  }
}

/** Continue saves no times, so the file's last change dates the session. */
function continued(path, out, { mtime }) {
  const d = JSON.parse(readFileSync(path, "utf8"));
  for (const h of d?.history ?? []) for (const c of h?.toolCallStates ?? []) {
    if (!c?.tool?.uri?.startsWith?.("mcp://")) continue;
    const tool = c.tool.originalFunctionName ?? c.tool.function?.name, app = appOf(c.tool.mcpMeta);
    if (c.tool.group && tool) out.calls.push({ id: `cn:${d.sessionId}:${c.toolCallId}`, t: mtime, server: c.tool.group, tool, session: "cn:" + d.sessionId, agent: "continue", failed: c.status === "errored", dayOnly: true, ...did(tool, c.parsedArgs), ...(app && { app }), ...(c.status === "canceled" && { denied: true }) });
  }
}

const GK_CALL = b('"tool_call"'), GK_BAD = b('"status":"failed"');
/** Grok reaches MCP through a tool of its own, use_tool, which is given "server__tool". */
function grok(path, out) {
  const open = new Map(), session = "gk:" + basename(dirname(path));
  eachChunk(path, (buf, end) => {
    eachHit(buf, end, GK_CALL, (line) => {
      const d = parse(line), u = d?.params?.update ?? d?.update, t = ms(d?.params?._meta?.agentTimestampMs ?? u?._meta?.agentTimestampMs ?? d?.timestamp ?? NaN); if (u?.sessionUpdate !== "tool_call" || !t) return;
      const via = typeof u.rawInput?.tool_name === "string", [server, tool] = named(via ? u.rawInput.tool_name : u.title, /^(?:mcp__)?([\w.-]+?)__([\w.-]+)$/) ?? []; if (!server || open.has(u.toolCallId)) return;
      const call = { id: `gk:${u.toolCallId}`, t, server, tool, session, agent: "grok", failed: false, ...did(tool, via ? u.rawInput.tool_input : u.rawInput) }; open.set(u.toolCallId, call); out.calls.push(call);
    });
    if (open.size) eachHit(buf, end, GK_BAD, (line) => { const d = parse(line), u = d?.params?.update ?? d?.update, call = open.get(u?.toolCallId); if (call && u.status === "failed") call.failed = true; });
  });
}

const LOG_VIA = /Successfully connected \(transport: ([\w-]+)\)/, LOG_OAUTH = /"debug":"(Returning tokens|Saving tokens|Token refresh successful)/, LOG_KEY = /\\"(authorization|[\w-]*(api-?key|token|secret))\\":\\"\[REDACTED\]/i;
/** Claude Code's log of one connection. It hides the keys itself. */
function claudeLogs(path, out) {
  const text = readFileSync(path, "latin1"), server = basename(dirname(path)).slice("mcp-logs-".length).replace(/^claude-ai-/, "claude_ai_"), via = LOG_VIA.exec(text)?.[1];
  const kind = LOG_OAUTH.test(text) ? "oauth" : LOG_KEY.test(text) ? "key" : via === "claudeai-proxy" ? "account" : via === "stdio" ? "local" : via ? "none" : null;
  if (kind) out.signIns.push([server, kind]);
}

/** Answers to questions a server asked in Codex. Codex asks to approve a call the same way, under another kind of id. */
function codexLogs(path, out) {
  if (tables(path).has("logs")) for (const r of rows(path, `SELECT id, ts, ts_nanos AS n FROM logs WHERE target = 'codex_core::session::handlers' AND feedback_log_body LIKE '%operation="resolve_elicitation"%"codex-mcp-elicitation-%'`)) out.extras.push({ id: `cl:${path}:${r.id}`, t: r.ts * 1000 + Math.round(r.n / 1e6), f: "elicitation" });
}
const CD_ASKED = b("method=mcpServer/elicitation/request response={");
function codexDesktop(path, out) {
  eachChunk(path, (buf, end) => eachHit(buf, end, CD_ASKED, (line) => { const s = line.toString("utf8"), t = Date.parse(s.slice(0, 24)); if (t && /"content":\{"/.test(s)) out.extras.push({ id: `ca:${path}:${t}`, t, f: "elicitation" }); }));
}

const READERS = { "claude-logs": claudeLogs, "codex-logs": codexLogs, "codex-desktop": codexDesktop, "claude-code": claude, cowork: claude, "claude-tools": claudeTools, codex, "codex-tools": codexTools, copilot, cursor, "cursor-db": cursorDb, vscode, cline, roo: cline, antigravity, kiro, goose, "app-pages": appPages, opencode, kilo: opencode, "kilo-tasks": cline, hermes, "cursor-chat": cursorChat, gemini, qwen, openclaw, "openclaw-db": openclawDb, crush, kimi, droid, amp, continue: continued, grok };
const next = () => parentPort.postMessage({ ready: true });
parentPort.on("message", async (files) => {
  if (!files) return parentPort.close();
  const done = [];
  for (const f of files) {
    const out = { calls: [], extras: [], apps: [], marks: [], pages: [], files: new Set(), signIns: [], folders: new Set(), connectors: {} };
    try { await READERS[f.reader ?? f.agent](f.path, out, f); done.push([f, { ...out, files: [...out.files], folders: [...out.folders] }]); } catch { done.push([f, null]); }
  }
  parentPort.postMessage({ done });
  next();
});
next();
