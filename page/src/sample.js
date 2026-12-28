// Made-up numbers for the example page and the front page. Always the same, always marked as an example.
export function sample(year) {
  const calls = 8412, from = `${year}-02-03`, to = `${year}-12-22`, start = Date.parse(from), span = (Date.parse(to) - start) / 864e5 + 1;
  let seed = 9; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const spread = (w, total) => { const s = w.reduce((a, b) => a + b, 0), o = w.map((x) => Math.floor((x / s) * total)); let left = total - o.reduce((a, b) => a + b, 0); const top = o.indexOf(Math.max(...o)); o[top] += left; return o; };
  const days = spread(Array.from({ length: span }, (_, i) => { const wd = new Date(start + i * 864e5).getUTCDay(); return wd === 0 || wd === 6 ? (r() < 0.25 ? 1 : 0) : r() < 0.12 ? 0 : (0.4 + i / span) * (0.4 + r() * (r() < 0.06 ? 6 : 1.6)); }), calls);
  const hours = spread([2, 1, 0.4, 0.2, 0.1, 0.2, 0.6, 2, 5, 9, 11, 10, 6, 8, 11, 12, 10, 7, 4, 4, 6, 8, 6, 4], calls);
  const servers = [["github", 2610], ["playwright", 1744], ["linear", 1130], ["context7", 806], ["figma", 612], ["sentry", 540], ["notion", 331], ["postgres", 246]].map(([s, n]) => ({ s, n }));
  let run = 0, streak = 0; for (const d of days) { run = d ? run + 1 : 0; streak = Math.max(streak, run); }
  const most = Math.max(...days);
  return { v: 1, year, from, to, calls, failed: 311, sessions: 684, tools: 97, serverCount: 14, activeDays: days.filter(Boolean).length, streak, once: 2, servers, days, hours,
    busiest: { d: new Date(start + days.indexOf(most) * 864e5).toISOString().slice(0, 10), n: most },
    actions: [["look", 3620], ["drive", 1590], ["search", 1408], ["make", 802], ["run", 540], ["change", 361], ["talk", 70], ["remove", 21]].map(([a, n]) => ({ a, n })),
    features: [["apps", 214], ["files", 61], ["resources", 38], ["events", 17], ["skills", 9], ["elicitation", 6], ["prompts", 5], ["tasks", 3]].map(([f, n]) => ({ f, n })), apps: 6, contributor: false,
    agents: ["claude-code", "codex"], first: { s: "github", d: from }, newest: { s: "postgres", d: `${year}-11-18` }, pair: { a: "github", b: "linear", n: 141 } };
}
