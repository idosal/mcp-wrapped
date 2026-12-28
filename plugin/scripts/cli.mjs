#!/usr/bin/env node
// mcp-wrapped: reads this computer's agent transcripts and writes one self-contained page.
import { mkdirSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { AGENTS } from "./catalog.mjs";
import { finished, livePage, make, open, summary } from "./make.mjs";

const names = Object.values(AGENTS), HOSTS = `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

const HELP = `Usage: mcp-wrapped [options]

  --year <yyyy>   the year to sum up (default: this year, or last year in January)
  --out <file>    where to write the page (default: ~/mcp-wrapped-<year>.html)
  --no-open       write the page without opening it
  --no-apps       leave out the MCP Apps it can show again, and what they showed you
  --ask-github    ask GitHub for your own work in MCP's repositories and your role there, with the gh command you are signed in to
  --ask-servers   ask the MCP servers in your settings for the pages of apps it is missing
  --server <url>  ask this MCP server too
  --json          print the numbers instead of writing a page
  --mcp           run as an MCP server, for apps that show MCP Apps in the chat
  --help

Reads what these apps keep on this computer:
${HOSTS}.
It also looks for your commits in local copies of MCP's own repositories.
Your numbers aren't sent anywhere. With --ask-github, it asks GitHub about your own work there. With --ask-servers or --server, it asks a server for the page of its own app,
and says nothing else to it.`;

async function main() {
  let o;
  try { ({ values: o } = parseArgs({ options: { year: { type: "string" }, out: { type: "string" }, "no-open": { type: "boolean" }, "no-apps": { type: "boolean" }, "ask-servers": { type: "boolean" }, "ask-github": { type: "boolean" }, server: { type: "string", multiple: true }, json: { type: "boolean" }, mcp: { type: "boolean" }, help: { type: "boolean", short: "h" } } })); }
  catch (e) { console.error(`${e.message}\n\n${HELP}`); return 2; }
  if (o.help) { console.log(HELP); return 0; }
  if (o.mcp) { await import("./server.mjs"); return; }
  const now = new Date(), year = o.year ? Number(o.year) : now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
  if (!Number.isInteger(year) || year < 2024 || year > now.getFullYear()) { console.error(`--year needs a year from 2024 to ${now.getFullYear()}.`); return 2; }

  const extra = o.server ?? []; for (const u of extra) if (!/^https?:\/\/[^/]/.test(u)) { console.error(`--server needs the address of an MCP server, such as http://localhost:3001/mcp.`); return 2; }

  const tty = process.stderr.isTTY && !o.json, stop = new AbortController(), wanted = o.out ? resolve(o.out) : join(homedir(), `mcp-wrapped-${year}.html`);
  process.once("SIGINT", () => stop.abort(new Error("stopped")));
  // The page opens at once, and fills in while the reading goes on.
  let live = null; if (!o["no-open"] && !o.json) try { live = livePage(wanted, { year }); open(live.file); } catch {}
  let result;
  try {
    result = await make({ year, apps: !o["no-apps"] && !o.json, askServers: Boolean(o["ask-servers"]), askGithub: Boolean(o["ask-github"]), extra, signal: stop.signal, onProgress: (f) => tty && process.stderr.write(`\rReading transcripts ${String(Math.round(f * 100)).padStart(3)}%`), onUpdate: live?.write });
  } catch (e) { live?.write({ stopped: true }); if (!stop.signal.aborted) throw e; console.error("\nStopped. What it has read so far is saved, so the next run carries on from there."); return 130; }
  finally { if (tty) process.stderr.write("\r\x1b[K"); }
  const { stats, data, unreadable } = result;
  if (o.json) { console.log(JSON.stringify({ ...stats, unreadable }, null, 2)); return 0; }
  if (!data) {
    live?.write({ empty: true, year });
    console.log(`No MCP calls from ${year} in the transcripts on this computer, so there is no page to make.\nIt looks in ${HOSTS}. Chats on claude.ai and chatgpt.com are not stored here.`);
    return 0;
  }
  let out = wanted; const page = finished(data);
  try { writeFileSync(out, page, { mode: 0o600 }); }
  catch (e) { if (o.out) throw e; mkdirSync(join(tmpdir(), "mcp-wrapped"), { recursive: true }); out = join(tmpdir(), "mcp-wrapped", `mcp-wrapped-${year}.html`); writeFileSync(out, page, { mode: 0o600 }); }
  if (live) live.finish(out, data); else if (!o["no-open"]) open(out);

  console.log(summary(result, { page: out, hint: !o["ask-servers"] }));
  return 0;
}
main().then((code) => { process.exitCode = code; }, (e) => { console.error(`mcp-wrapped stopped: ${e.message}`); process.exitCode = 1; });
