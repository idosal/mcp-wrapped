// What a call was asked to do: "read" when it only looked, "change" when it changed something, "act" when it worked a screen, by
// opening a page, clicking or typing, where only the screen knows what that did, and null when there is no telling. It goes by fixed rules, on this computer.
// Only the verdict is kept, never what the call was given. When a rule could be wrong either way, there is no verdict.
const set = (s) => new Set(s.split(" "));
const READ = set("get list read fetch view show search find query lookup look describe inspect check whoami count retrieve explore analyze analyse resolve suggest discover preview validate verify wait download export compare diff summarize explain ask browse scan estimate calculate poll peek test"), THINGS = set("status screenshot snapshot logs info schema docs messages requests values keys summary details results metrics history state context"), CHANGE = set("create add update edit delete remove set write insert upload publish send post reply patch replace move rename apply merge assign unassign enable disable archive unarchive restore cancel close reopen submit save copy duplicate import register clear trash destroy drop revoke grant invite share unshare subscribe unsubscribe pause resume launch deploy install uninstall reset mark star unstar lock unlock approve reject dismiss snooze start stop generate make append attach link unlink connect disconnect schedule rotate purge mute unmute react forward comment respond book order pay buy transfer draft record claim sync refresh rebuild rerun retry trigger ship convert enqueue ack complete finish transition bulk materialize");
const ACT = set("click type press key fill drag drop select tap swipe hold check uncheck handle navigate hover resize tabs back focus emulate close new launch evaluate"), LOOK = set("scroll zoom wait");
// These are also names of things, so at the end of a name they say nothing.
const ALSO = set("link patch order book record set post draft comment schedule copy mark star import transition claim make share test preview check scan look view query export diff");
// "text_to_image" makes something, whatever comes after it.
const MAKES = /^(text|image|multi_image|video|audio|speech)[-_]to[-_]|[-_](text|image|video|audio)[-_]to[-_]/;
export const words = (name) => name.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z]+/).filter(Boolean);

/** By name alone. A verb at the start decides, then one at the end ("insight-create"), then the only kind of verb there is in between. */
export function byName(name) {
  const w = words(name); if (!w.length) return null; if (MAKES.test(name)) return "change"; const kind = (x) => (READ.has(x) ? "read" : CHANGE.has(x) ? "change" : null);
  if (/^generate\b.*\b(url|link)$/.test(w.join(" "))) return "read"; if (/^watch$|^unwatch$/.test(w[0])) return "change"; if (kind(w[0]) && !(w[0] === "preview" && /^(start|stop)$/.test(w[1]))) return kind(w[0]);
  const last = w.at(-1); if (kind(last) && !ALSO.has(last)) return kind(last); const found = [...new Set(w.map(kind).filter(Boolean))]; if (found.length === 1) return found[0]; return !found.length && THINGS.has(last) ? "read" : null;
}

const SQL_READ = /^[(\s]*(select|with|show|describe|desc|explain|pragma\s+\w+\s*(?:\(|;|$)|values)\b/i, SQL_CHANGE = /(?:^|;|\)|\s)(insert\s+into|update\s+[\w."`]+\s+set|delete\s+from|create\s+(?:or\s+replace\s+)?(?:temp\w*\s+)?(?:unique\s+)?(?:table|index|view|schema|function|trigger|extension|policy)|alter\s+\w+|drop\s+\w+|truncate\s|replace\s+into|grant\s|revoke\s|merge\s+into)/i;
export const sql = (q) => { const bare = q.replace(/'(?:[^']|'')*'/g, "''").replace(/--[^\n]*|\/\*[^]*?\*\//g, " "); return SQL_CHANGE.test(bare) ? "change" : SQL_READ.test(bare) ? "read" : null; };

/** Code that calls a web API. Asking for something is reading; anything else changes it, but for the questions that are sent as a POST. */
function requests(code) {
  const how = [...code.matchAll(/\bmethod["']?\s*:\s*["'`](\w+)/gi)].map((m) => m[1].toUpperCase()); if (!how.length) return null; if (how.every((m) => m === "GET" || m === "HEAD" || m === "OPTIONS")) return "read"; if (how.some((m) => /^(PUT|PATCH|DELETE)$/.test(m))) return "change";
  const asks = /graphql/i.test(code) ? !/\bmutation\b/i.test(code) : null; if (asks !== null) return asks ? "read" : "change"; const q = [...code.matchAll(/\bsql["']?\s*:\s*(["'`])([^]*?)\1/g)].map((m) => sql(m[2])); if (q.length) return q.includes("change") ? "change" : q.includes(null) ? null : "read";
  // A database takes both through the same address, so without the question itself there is no telling.
  return /\/d1\/|\/(raw|import|export)\b/.test(code) && /\/(query|raw)\b/.test(code) ? null : /\/(query|search|telemetry\/\w+|values|keys|explain|preview|validate|bulk\/get|ai\/(run|websearch|tomarkdown))\b/.test(code) ? "read" : "change";
}

const TOUCHES = /\.(click|fill|type|press|check|uncheck|selectOption|setInputFiles|dragTo|tap|submit|requestSubmit|dispatchEvent|pressSequentially|setValue)\s*\(|\.(value|checked|innerHTML|textContent|innerText)\s*=[^=]|\b(?:localStorage|sessionStorage)\.(?:setItem|removeItem|clear)|execCommand|\.(?:goto|reload|goBack|newPage|newContext|setViewportSize)\s*\(|location(?:\.href)?\s*=[^=]|keyboard\.|mouse\.(?:down|up|click)/, SENDS = /\bmethod["']?\s*:\s*["'`](POST|PUT|PATCH|DELETE)/i;
const OWN = /\bwindow\.(?!(?:fetch|getComputedStyle|matchMedia|getSelection|scroll(?:To|By)?|setTimeout|requestAnimationFrame|atob|btoa|String|Number|Array|Object|JSON|Math|Date|performance|document|navigator|localStorage|sessionStorage|location)\b)[\w$]{1,60}(?:\??\.[\w$]{1,60}){0,6}\s{0,9}\(/;
/** Code that runs in a page. What the page's own functions do can't be seen from here. */
const script = (code) => (TOUCHES.test(code) || SENDS.test(code) ? "act" : OWN.test(code.replace(/\.(map|filter|find|some|every|slice|join|keys|values|entries|get|has|includes|at|sort|reduce|flatMap|forEach|toFixed|toString|concat|indexOf|getBoundingClientRect)\s*\(/g, " ")) ? null : "read");

const LOOKS = set("ls cat head tail grep rg find pwd wc file stat du df tree which whoami date env printenv ps uname sort uniq cut jq diff cmp basename dirname realpath readlink true test nl od xxd hexdump strings md5 md5sum shasum sha256sum column tr id hostname echo printf cd sleep"), GIT = set("status log diff show branch blame rev-parse ls-files remote describe grep shortlog cat-file ls-tree");
/** A shell command only reads when every part of it does. Whether another one changes something can't be told from here. */
function shell(line) {
  const plain = line.replace(/'[^']*'|"(?:[^"\\]|\\.)*"/g, "x"); if (/\$\(|`|<</.test(plain) || />(?!\s*(?:\/dev\/null|&\d))/.test(plain.replace(/\d?>&\d/g, ""))) return null;
  return plain.split(/&&|\|\||[;|\n]/).map((s) => s.trim().split(/\s+/).filter((w) => !/^\w+=/.test(w))).filter((w) => w[0]).every(([c, ...a]) => (c === "git" ? GIT.has(a.find((x) => !x.startsWith("-"))) : c === "sed" ? a.includes("-n") && !a.some((x) => /^-i/.test(x)) : LOOKS.has(c) && !(c === "find" && a.some((x) => /^-(delete|exec|ok)/.test(x))))) ? "read" : null;
}

const worst = (l) => (l.includes("change") ? "change" : l.includes("act") ? "act" : l.includes(null) ? null : l.length ? "read" : null);
const SCREEN = { screenshot: "read", scroll: "read", scroll_to: "read", zoom: "read", cursor_position: "read", wait: "read", inspect: "read", attach: "read", detach: "read", posture: "read", appearance: "read" };
const PRESS = /^(hover|mouse_move|left_click|right_click|middle_click|double_click|triple_click|left_click_drag|left_mouse_\w+|click|type|key|hold_key|press_key|tap|swipe|touch_path|touch2_path|text|button|drag|launch|open_url|rotate|set_\w+)$/;

// Longer than this is hardly ever an instruction. What is cut off could still change something, so then nothing only reads.
const LONG = 20_000;
/** What the input says: a verdict, null when it runs something that could be either, and undefined when the input has no say. */
export function byInput(tool, args) {
  let a = args; if (typeof a === "string") try { a = JSON.parse(a); } catch { return; } if (!a || typeof a !== "object" || Array.isArray(a)) return;
  // Cursor wraps what a tool is given in the call it was part of.
  if (typeof a.name === "string" && a.toolCallId && a.args && typeof a.args === "object") a = a.args;
  if (a.dry_run === true || a.dryRun === true) return "read"; let cut = false; const str = (...k) => { const x = k.map((x) => a[x]).find((x) => typeof x === "string" && x); if (x?.length > LONG) cut = true; return x?.slice(0, LONG); }, sure = (v) => (cut && v === "read" ? null : v);
  // Several steps in one call, each with a name or an action of its own.
  const steps = a.actions ?? a.steps ?? a.calls; if (/batch/.test(tool) && Array.isArray(steps)) return worst(steps.map((s) => (s?.name ? effect(s.name, s.input ?? s.arguments ?? {}) : effect("computer", s))));
  if (/^(computer|control)$/.test(tool) && typeof a.action === "string") return SCREEN[a.action] ?? (PRESS.test(a.action) ? "act" : null);
  if (/(^|_)tabs$/.test(tool) && typeof a.action === "string") return a.action === "list" ? "read" : "act";
  const code = str("code", "function", "script", "text", "expression", "javascript");
  if (code && /(evaluate|javascript|run_code|_script|^execute$|^exec$|^js$)/.test(tool)) return sure(/^(execute|exec|js)$/.test(tool) ? requests(code) : script(code));
  const q = str("sql", "query"); if (q && (/sql/.test(tool) || (/^query$|_query$/.test(tool) && sql(q)))) return sure(sql(q));
  const line = str("command", "cmd"); if (!line) return;
  if (/^(exec|call|run|cli)$/.test(tool)) { let [, verb, rest = ""] = /^\s*(\S+)\s*([^]*)$/.exec(line) ?? []; if (/^(info|schema|tools|learn|help|search|read|read[-_]skill|docs-search)$/.test(verb)) return "read"; if (verb === "call") [, verb, rest = ""] = /^(?:--?\w+\s+)*([\w.-]+)\s*([^]*)$/.exec(rest) ?? []; if (!verb) return null;
    // What it is given is JSON, with options before or after it, or else the text itself.
    const from = rest.indexOf("{"), given = from < 0 ? rest : rest.slice(from, rest.lastIndexOf("}") + 1); return /sql/.test(verb) && !/^\{/.test(given) ? sure(sql(rest.replace(/^(?:--?\w+\s+)*["']?/, ""))) : sure(effect(verb, given)); }
  if (/terminal|shell|bash|command|exec/.test(tool)) return sure(shell(line));
}
/** What the tool itself says: its maker's mark, true when it only reads, and its name. When those two don't agree there is no verdict. */
export function byTool(tool, mark) {
  if (mark === true) return "read"; const w = words(tool), screen = w[0] === "browser" || w[0] === "app", first = screen ? w[1] : w[0];
  if (/^(form_input|file_upload|upload_image|browser_file_upload|browser_install|handle_dialog|select_option)$|^(preview|screencast|performance)_(start|stop)/.test(tool)) return "act"; if (/^tabs_context|network_request$/.test(tool)) return "read";
  // Opening something shows it, but for what is opened by making it.
  if (first === "open" && !/^(issue|pr|pull|ticket|request|case)$/.test(w[screen ? 2 : 1] ?? "")) return mark === undefined && w.length > 4 ? null : "act"; if (screen ? ACT.has(first) : w.length <= 3 && (/^(navigate|new|close|select|resize)[-_]page$/.test(tool) || (ACT.has(first) && !/^(check|close|new|select|back|launch|evaluate|handle|drop|hold)$/.test(first)) )) return "act"; if (LOOK.has(first)) return "read";
  const named = byName(tool); return mark === false ? (named === "read" ? null : "change") : named;
}
/** A tool its maker marked as read-only only reads, whatever it was given. Then what the input said counts, and then the tool itself. */
export const verdict = (tool, said, mark) => (mark === true ? "read" : said === undefined ? byTool(tool, mark) : said);
export const effect = (tool, args, mark) => verdict(tool, byInput(tool, args), mark);
