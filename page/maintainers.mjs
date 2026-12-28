// Reads MCP's public list of maintainers once, before a release, so that nobody's page has to ask for it.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const FROM = "https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/MAINTAINERS.md";
const all = (l) => (l.length > 3 ? `${l.slice(0, 2).join(", ")} and ${l.length - 2} more` : l.join(", ").replace(/, (?=[^,]*$)/, " and "));

/** { login: ["Maintainer, TypeScript SDK and Conformance", "Community moderator"] }, with the logins in small letters.
 *  Who manages a release changes with every release, so that part is left out. */
export function roles(text) {
  const people = new Map(); let group = "", of = "", past = false;
  for (const line of text.split(/\r?\n/)) {
    const h = /^(#{2,4})\s+(.+?)\s*$/.exec(line);
    if (h) { const t = h[2].replace(/\s*\([^)]*\)$/, ""); past = /\bemeritus$/i.test(t); if (h[1].length === 2) { group = t; of = ""; } else of = t.replace(/\s*emeritus$/i, ""); continue; }
    const login = /^\s*[-*]\s.*?\]\(https:\/\/github\.com\/([\w-]+)\/?\)/i.exec(line)?.[1].toLowerCase(); if (!login) continue;
    const one = /^(lead maintainer|core maintainer|community moderator)s$/i.exec(group)?.[1]; if (!one && !past && !(of && /\bmaintainers$/i.test(group))) continue;
    if (!people.has(login)) people.set(login, { one: [], now: [], once: [] }); const p = people.get(login);
    if (one) p.one.push(one[0].toUpperCase() + one.slice(1).toLowerCase()); else (past ? p.once : p.now).push(of);
  }
  return Object.fromEntries([...people].sort(([a], [b]) => (a < b ? -1 : 1)).map(([login, p]) => [login, [...p.one, p.now.length && `Maintainer, ${all(p.now)}`, p.once.length && ["Maintainer emeritus", all(p.once.filter(Boolean))].filter(Boolean).join(", ")].filter(Boolean)]));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = await fetch(FROM); if (!r.ok) throw new Error(`The list of maintainers didn't load: ${r.status}`); const list = roles(await r.text()), n = Object.keys(list).length;
  if (n < 20) throw new Error(`Only ${n} people were found, so the list may be written differently now. The old copy stays.`);
  writeFileSync(fileURLToPath(new URL("../plugin/scripts/maintainers.json", import.meta.url)), JSON.stringify(list, null, 1) + "\n"); console.log(`${n} people on MCP's list of maintainers`);
}
