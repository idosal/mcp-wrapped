import { Dots } from "./dots.js";
import * as L from "./layouts.js";
import * as T from "./toys.js";
import { hands } from "./hands.js";
import { Sound, along, pitch } from "./sound.js";
import { MOVES } from "./moves.js";
import { pace } from "./pace.js";
import { tree } from "./tree.js";
import { ask } from "./ask.js";
import { AGENTS, COLORS, EXTENSIONS, FEATURE_TEXT, SETS, archetype, badge, date, dotCount, guessed, headline, hour, list, longestRun, missing, nextSet, num, percent, period, plural, portionOf, serverName, spans, weekend } from "./story.js";
import { drawCard } from "./card.js";
import { screen } from "./replay.js";
import { reel } from "./reel.js";

export const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (v == null || v === false) continue; if (k === "class") n.className = v; else if (k.startsWith("on")) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? "" : v); }
  n.append(...kids.flat(Infinity).filter((k) => k != null && k !== false)); return n;
};
const MONTH = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
/** A two-word label cut near its middle. */
export const halves = (t) => { const w = t.split(" "); let best = [t]; for (let i = 1; i < w.length; i++) { const h = [w.slice(0, i).join(" "), w.slice(i).join(" ")]; if (Math.max(...h.map((x) => x.length)) < Math.max(...best.map((x) => x.length))) best = h; } return best; };
const FONT = '"Mona Sans", sans-serif';
export const heavy = (size) => `900 ${size}px ${FONT}`;

/** Names come from this computer when the page is local, and from the public catalog when it is shared. */
function names(data) {
  const s = data.share, l = data.local;
  if (l) return { servers: l.servers.map((x) => ({ label: x.label, n: x.n, count: x.tools, top: x.top, by: x.by })), first: l.first?.label, newest: l.newest?.label, pair: l.pair && [l.pair.a.label, l.pair.b.label] };
  let hidden = 0;
  const shown = s.servers.map((x) => ({ label: x.s ? serverName(x.s) : `Private server ${++hidden}`, n: x.n }));
  // The servers past the first eight are only known as a count and a remainder.
  const rest = s.calls - shown.reduce((a, x) => a + x.n, 0), more = s.serverCount - shown.length;
  for (let i = 0, left = rest; i < more; i++) { const n = i === more - 1 ? left : Math.max(1, Math.min(left - (more - i - 1), Math.round(left * 0.3))); left -= n; shown.push({ label: null, n }); }
  return { servers: shown, first: s.first && serverName(s.first.s), newest: s.newest && serverName(s.newest.s), pair: s.pair && [serverName(s.pair.a), serverName(s.pair.b)] };
}

/** The two servers that were used together most, and how often. What can be shared leaves out a pair with a private server, so the page on this computer has its own count. */
export function together(data) { const { pair } = names(data); return pair && [`${pair[0]} + ${pair[1]}`, `Most often together, in ${plural((data.local ?? data.share).pair.n, "session")}`]; }

/** What the video shows. It is made to be posted, so it only has names from the public list, and nothing about single contributions or apps. */
export function forFilm(data, looks = {}) {
  const s = data.share, l = data.local, known = new Map(); let hidden = 0, others = 0; const hide = () => `Private server\u00a0${++hidden}`;
  l?.servers.slice(0, 8).forEach((x, i) => known.set(x.label, s.servers[i]?.s && s.servers[i].n === x.n ? serverName(s.servers[i].s) : hide()));
  const name = (label) => { if (label && !known.has(label)) known.set(label, `Another server${++others > 1 ? `\u00a0${others}` : ""}`); return label && known.get(label); }, r = l?.race;
  return { mode: "film", mine: data.mode === "local", share: s, apps: (data.apps ?? l?.agents ?? []).map(({ a, n }) => ({ a, n })), race: r && { by: r.by, steps: r.steps, lead: r.lead, rest: r.rest, others: r.others, rows: r.rows.map((x) => ({ label: name(x.label), n: x.n })) }, longest: l?.longest && { a: l.longest.a, n: l.longest.n, of: 0 }, ...looks };
}

export const chapter = (id, copy, extra) => {
  const stage = el("div", { class: "stage" }), marks = el("div", { class: "marks" });
  const front = el("span", { class: "mark plate front", "aria-hidden": "true" }), node = el("section", { class: "chapter", id, "aria-labelledby": `${id}-h` }, el("div", { class: "copy" }, copy), stage, marks, front, extra);
  return { id, node, stage, marks, front };
};
export const head = (id, text, tag = "h2") => el(tag, { id: `${id}-h` }, text);
/** What there is to do in a chapter that you wouldn't find by moving the pointer. The words differ for a finger. */
export const hint = (text, cls = "", more) => el("p", { class: `hint ${cls}` }, text, more), touching = () => { const finger = matchMedia("(pointer: coarse)").matches; return { finger, click: finger ? "Tap" : "Click" }; };
/** A dot in the color of the ones that stand out, since a chapter can change its colors. */
export const lit = () => el("i", { class: "swatch", role: "img", "aria-label": "highlighted" });
/** Words that a phone has no room for next to the picture. */
export const wide = (text) => el("span", { class: "wide" }, text);
export const mark = (ch, x, y, cls, ...kids) => { const node = el("span", { class: `mark ${cls}`, style: `left:${x.toFixed(1)}px;top:${y.toFixed(1)}px` }, kids); ch.marks.append(node); return node; };

const SKINS = ["cover", "apps", "servers", "total", "features", "year", "clock", "extras", "river"];
/** The colors a card goes through when it is clicked. They spread from where the click was. */
export function wardrobe(card, at = 0) {
  const set = () => COLORS[SKINS[at]], worn = () => ({ ...COLORS.card, dot: set().dot, hot: set().hot });
  if (at) { card.querySelector(".card-ground").style.background = set().ground; card.style.color = set().text; }
  return { get at() { return at; }, colors: set, worn, toy: (kit, { dots, sound } = kit) => ({ ...T.swept(kit), press(x, y) {
    for (const k of [0, 2, 4]) kit.later(() => sound.play(pitch(at + k - 1), 0.5, "chime"), k * 34);
    at = (at + 1) % SKINS.length; const old = card.querySelector(".card-ground:last-of-type") ?? card.querySelector(".card-ground"), next = el("div", { class: "card-ground", style: `background:${set().ground}` }); old.after(next); card.style.color = set().text; dots.paint(worn());
    const r = card.getBoundingClientRect(), from = `${(x - r.left).toFixed(0)}px ${(y - r.top).toFixed(0)}px`; if (dots.still.matches) return old.remove(); next.animate([{ clipPath: `circle(0 at ${from})` }, { clipPath: `circle(${Math.ceil(Math.hypot(r.width, r.height))}px at ${from})` }], { duration: 620, easing: "cubic-bezier(.2,.8,.2,1)" }).finished.finally(() => old.remove()); dots.splash(x, y, 1100);
  } }) };
}
/** The card opens around its logo. While it does, the clip follows the move. */
export const opening = (ch, card) => ({
  get card() { const a = card.getBoundingClientRect(), b = ch.node.getBoundingClientRect(); return { x: a.left - b.left, y: a.top - b.top, w: a.width, h: a.height }; },
  show(r) { const a = card.getBoundingClientRect(), b = card.querySelector(".card-disc").getBoundingClientRect(); card.style.clipPath = r === null ? "" : `circle(${r.toFixed(1)}px at ${(b.left + b.width / 2 - a.left).toFixed(1)}px ${(b.top + b.height / 2 - a.top).toFixed(1)}px)`; },
});

/** Builds one chapter. When something in it breaks, the page goes on without it. */
export function apart(chapters, build) { const had = chapters.length; try { build(); } catch (e) { for (const c of chapters.splice(had)) c.node.remove(); console.error(e); } }

/** Puts the page together. from: the dots on screen, when there are some already. */
export function mount(data, root = document.getElementById("app"), from, { worn, sound } = {}) {
  const s = data.share, who = names(data), apps = data.apps ?? data.local?.agents ?? [], local = data.mode === "local", filmed = data.mode === "film", mine = filmed && data.mine, { per, n } = dotCount(s), spelled = n >= 250;
  const dotIs = s.calls === 1 ? "This dot is the one." : per === 1 ? "Every dot is one of them." : `Every dot is ${per} of them.`;
  const timed = s.hours.reduce((a, b) => a + b, 0), span = period(s);
  // In the video the person speaks for themselves.
  const own = (t) => (mine ? t.replace(/\b(y|Y)our\b/g, (_, y) => (y === "Y" ? "My" : "my")) : t), type = { ...archetype(s) }, chapters = [], late = {};
  type.why = own(type.why);
  const add = (ch, plan, play) => { chapters.push({ ...ch, plan, play }); root.append(ch.node); }, part = (build) => apart(chapters, build);
  /** The label that rides along with a move: a date, and how many calls there were by then. */
  const ride = (ch) => { let was, half = 0; return (x, y, day, part) => { ch.front.classList.toggle("on", x !== null); if (x === null) return; if (day !== was) { was = day; ch.front.replaceChildren(el("b", {}, date(new Date(Date.parse(s.from) + day * 864e5).toISOString().slice(0, 10))), ...(part === undefined ? [] : [` ${num(Math.round(part * s.calls))}`])); half = ch.front.offsetWidth / 2 + 12; } const at = Math.max(half, Math.min(innerWidth - half, x)); ch.front.style.transform = `translate(${at.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`; }; };
  /** Pointing at a line of a list lights up its dots. With press, a line is also a button. */
  const ranks = (rows, cls = "", press) => el("ol", { class: `ranks ${cls} ${rows.length > 4 ? "pairs" : ""}`, style: `--half:${Math.ceil(rows.length / 2)}` }, rows.map((x, i) => { const parts = [el("span", {}, x.label), el("b", {}, num(x.n))]; return el("li", { style: `--w:${Math.round(75 + 50 * Math.sqrt(x.n / Math.max(...rows.map((r) => r.n))))}%`, "data-group": x.g === undefined ? i : x.g }, press && x.top ? el("button", { type: "button", class: "line-button", "aria-pressed": "false", onclick: () => press(i) }, parts) : parts); }));
  const { finger, click } = touching(), calls = (x) => plural(x, "call");

  part(() => { // Cover
    const lead = local ? made(data) : data.mode === "example" ? "An example with made-up numbers. Yours is made on your own computer." : "Shared with MCP Wrapped. Numbers and server names only: no prompts, results or file names.";
    const covers = s.from === s.to ? `It covers ${date(s.from)}.` : `It covers ${date(s.from)}${span.late ? ", which has the oldest MCP call " + (local ? "still on this computer," : "on record,") : ""} to ${date(s.to)}.`;
    // The apps keep their history for different lengths of time, so the big ones that start late say so.
    const late = local ? data.local.agents.filter((x) => x.n >= s.calls / 10 && x.from.slice(5) > "01-15" && Date.parse(x.from) - Date.parse(s.from) > 30 * 864e5) : [];
    const starts = late.length ? ` ${list(late.map((x, i) => `${AGENTS[x.a]}'s ${i ? "" : "part starts "}on ${date(x.from)}`))}.` : "";
    // Claude Code deletes old conversations, and its own count of the days it was used shows when.
    const lost = local && missing(data.local) ? ` ${missing(data.local)}` : "";
    // A shared page only names a server that everybody knows.
    const began = s.first && (local ? !filmed || s.first.s : s.first.s) && [span.late ? " The first server called in that time was " : " The first server called was ", el("b", {}, who.first), s.first.d === s.from ? "." : `, on ${date(s.first.d)}.`];
    const ch = chapter("cover", [head("cover", local ? `Your ${span.title}` : mine ? `My ${span.title}` : span.titled.replace(/^a /, "A "), "h1"), !filmed && el("p", {}, lead), el("div", {}, el("p", {}, covers + starts + lost, began), data.compare && el("div", { class: "row" }, data.compare("quiet")), hint(finger ? "Swipe up to go on. Tap anywhere to change the colors, or hold to gather the dots." : `${click} anywhere to change the colors. Press and hold to gather the dots.`))], !spelled && el("div", { class: "numeral", "aria-hidden": "true" }, span.big));
    ch.node.classList.toggle("brief", !spelled); add(ch, (box) => T.loose(spelled ? L.word(n, box, box.h > box.w && span.big.length > 3 ? [span.big.slice(0, 2), span.big.slice(2)] : [span.big], heavy) : L.disc(n, box)), { days: s.days, front: ride(ch) });
  });
  part(() => { // Total
    const holds = n > L.PARTICLES ? Math.round(s.calls / L.PARTICLES) : 1;
    const ch = chapter("total", [el("h2", { id: "total-h", "aria-label": `${num(s.calls)} ${s.calls === 1 ? "call to an MCP server" : "calls to MCP servers"}` }, el("span", { class: "huge", "data-full": num(s.calls) }, num(s.calls)), " ", el("span", { class: "after" }, s.calls === 1 ? "call to an MCP server" : "calls to MCP servers")),
      el("p", {}, holds > 1 ? `Each dot is about ${num(holds)} of them.` : dotIs, wide(` ${s.calls === 1 ? "It" : "They"} came from ${plural(s.sessions, "session")} in ${list(s.agents.map((a) => AGENTS[a]))}.`)), s.failed ? el("p", {}, `${s.failed === 1 ? "One" : num(s.failed)} came back with an error, shown `, el("span", { class: "whole" }, "as ", lit(), ".")) : s.calls > 1 && el("p", {}, "Not one came back with an error."), local && !filmed && guessed(data.local) && el("p", {}, guessed(data.local)), s.calls > 40 && hint(`${finger ? "Swipe sideways" : "Swipe"} across the logo to spin it.`, "", wide(` The dots burst apart${s.failed && s.failed < s.calls ? ", and the errors fly to the rim" : ""}.`))]);
    const huge = ch.node.querySelector(".huge");
    add(ch, (box) => T.centrifuge({ ...L.emblem(n, box, s.failed ? Math.max(1, Math.round(s.failed / per)) : 0), big: n > 400 ? 1.9 : 1 }, n, box, { failed: calls(s.failed), worked: calls(s.calls - s.failed) }), { count: (p) => (huge.textContent = num(Math.round(p * s.calls))) });
  });
  if (apps.length > 1) part(() => { // Agents: a band of the twister each. Only the page on your own computer knows how many calls each one made.
    const rows = apps.map((x) => ({ ...x, label: AGENTS[x.a] })), lead = headline.agents(rows, s.calls);
    const ch = chapter("apps", [head("apps", lead.text), ranks(rows, rows.length > 7 ? "many" : ""), el("p", { class: "wide" }, `${lead.close ? `By ${calls(lead.close)}. ` : ""}The more calls an agent made, the higher up it spins.`)]);
    add(ch, (box) => {
      return T.whirl(L.twister(n, box, rows.map((x) => x.n)), n, (g, x, y) => ({ g, x, y: y - 26, from: box.x, text: [rows[g].label, calls(rows[g].n)] }));
    });
  });
  part(() => { // Servers
    const top = who.servers.filter((x) => x.label).slice(0, 8), lead = headline.servers(s, who.servers[0].label && who.servers[0]), most = 120, many = who.servers.length - most + 1;
    // Packing gets slow with hundreds of clusters, so the smallest servers share one.
    const packs = many > 1 ? [...who.servers.slice(0, most - 1), { label: null, many, n: who.servers.slice(most - 1).reduce((a, x) => a + x.n, 0) }] : who.servers;
    const ch = chapter("servers", [head("servers", lead.text), ranks(top, "", (g) => page.ask((kit) => kit.open?.(top[g] && who.servers.indexOf(top[g])))), el("p", { class: "wide" }, `${s.serverCount > 1 ? (lead.big ? `${plural(s.serverCount, "server")} answered in all. Between them, ` : "Between them, ") : ""}${local ? "your" : "the"} agents used ${plural(s.tools, "different tool").replace(/^1 different/, "one")}.`.replace(/^./, (c) => c.toUpperCase())), who.servers[0].top && hint(`${click} one to see its tools, or throw it.`)]);
    const pressed = (g) => ch.node.querySelectorAll(".line-button").forEach((b) => { const on = who.servers.indexOf(top[+b.closest("li").dataset.group]) === g; b.setAttribute("aria-pressed", String(on)); ch.node.classList.toggle("opened", g !== null); });
    /** One server fills the picture, with a ball for each of its tools. */
    const inside = (p, box, g, kit) => kit.swap(() => {
      const x = packs[g], more = x.n - x.top.reduce((a, t) => a + t[1], 0), list = [...x.top.map(([label, n]) => ({ label, n })), ...(more > 0 ? [{ label: `${num(x.count - x.top.length)} more tools`, n: more }] : [])], v = T.tools(p, n, box, g, list.map((t) => t.n)); pressed(g);
      for (const c of v.circles) { const t = list[c.i].label; if (c.r > 12 && t.length * 7.7 + 20 < c.r * 2) mark(ch, c.x, c.y, "plate", t); }
      mark(ch, box.x, v.ball.y, "plate opened-name", x.label, el("b", {}, plural(x.count, "tool")));
      const back = el("button", { type: "button", class: "small back", style: `left:${(v.ball.x - v.ball.r - 10).toFixed(1)}px;top:${v.ball.y.toFixed(1)}px`, onclick: () => kit.again() }, "All servers"); ch.marks.append(back);
      const hit = (x1, y1) => { if (Math.hypot(x1 - v.ball.x, y1 - v.ball.y) < v.ball.r + 8) return { g: -2, back: true }; const c = v.circles.find((o) => Math.hypot(o.x - x1, o.y - y1) < o.r + 5); return c ? { g: c.i, x: c.x, y: c.y - c.r - 18, text: [list[c.i].label, calls(list[c.i].n)] } : null; };
      return { ...v, at: hit, toy: () => ({ close: () => kit.again(), open: (o) => o !== g && packs[o]?.top ? inside(p, box, o, kit) : kit.again(), tap: (h) => (h.back ? kit.again() : kit.point(h)) }) };
    });
    add(ch, (box) => {
      pressed(null); const plates = {};
      const p = L.clusters(n, box, packs.map((x) => x.n));
      for (const c of p.circles) { const x = packs[c.i]; if (!x.label || n < 100) continue; const lines = [[x.label], halves(x.label)].find((l) => Math.max(...l.map((t) => t.length)) * (box.w < 520 ? 7 : 8.4) + 18 < c.r * 2); if (lines && c.r > 14) plates[c.i] = mark(ch, c.x, c.y, "plate", lines.flatMap((t, i) => (i ? [el("br"), t] : [t]))); }
      const at = (x, y) => { const c = p.circles.find((o) => Math.hypot(o.x - x, o.y - y) < o.r + 5); return c ? { g: c.i, x: c.x, y: c.y - c.r - 18, text: [packs[c.i].label ?? (packs[c.i].many ? `${num(packs[c.i].many)} more servers` : "Another server"), calls(packs[c.i].n)] } : null; };
      const thrown = T.balls({ ...p, at }, n, { plates, open: (g, kit) => (packs[g].top && kit ? inside(p, box, g, kit) : kit?.point(at(p.circles.find((c) => c.i === g).x, p.circles.find((c) => c.i === g).y))), walls: () => ({ x: 0, y: 0, w: innerWidth, h: ch.node.offsetHeight }) });
      return { ...thrown, toy: (kit) => ({ ...thrown.toy(kit), open: (g) => packs[g]?.top && inside(p, box, g, kit) }) };
    });
  });
  part(() => { // Calendar: a column per day when there are few enough of them, else a column per week.
    const lead1 = headline.year(s), [ra, rb] = longestRun(s.days), run = s.streak > 2 && !lead1.run ? `, ${s.streak} of them in a row` : "", you = local ? "You used MCP on" : mine ? "I used MCP on" : "MCP was in use on";
    const daily = s.days.length <= 120, size = daily ? 1 : 7, start = Date.parse(s.from), hot = lead1.run ? Math.floor(rb / size) : Math.floor((Date.parse(s.busiest.d) - start) / 864e5 / size), first = lead1.run ? Math.floor(ra / size) : hot, unit = daily ? "day" : "week";
    const day = (i) => new Date(Math.min(Date.parse(s.to), start + i * 864e5)).toISOString().slice(0, 10), bars = Array(Math.ceil(s.days.length / size)).fill(0); s.days.forEach((c, i) => (bars[Math.floor(i / size)] += c));
    const ch = chapter("year", [head("year", lead1.text), el("div", {}, el("p", {}, filmed ? `${plural(s.activeDays, "day")} with MCP in all. Each column is a ${unit}.` : lead1.run ? `${you} every single day from ${date(day(ra))} to ${date(day(rb))}${s.activeDays > s.streak ? `, and on ${plural(s.activeDays, "day")} in all` : ""}. The biggest was ${date(s.busiest.d)}, with ${plural(s.busiest.n, "call")}. Each column is a ${unit}.` : `${plural(s.busiest.n, "call")} in one day. ${you} ${plural(s.activeDays, "day")}${run}. Each column is a ${unit}`, !filmed && !lead1.run && (daily ? "." : [", and the ", lit(), " one has that day in it."])), hint(`${click} a ${daily ? "day" : "week"} to play ${span.short ? "the days" : "the year"} from there. Drag across it to add up a stretch.`, "calm"))]);
    /** Who was called most from one column to another. Only the page on your own computer knows. */
    const lead = (a, b) => who.servers.reduce((best, x) => { const m = x.by ? x.by.slice(a, b + 1).reduce((u, v) => u + v, 0) : 0; return m > (best?.n ?? 0) ? { label: x.label, n: m } : best; }, null);
    const ride1 = ride(ch);
    add(ch, (box) => {
      const base = { ...box, y: box.y + 26, h: box.h - 60 }, p = L.columns(n, base, bars, first, hot);
      let free = -1; const at = (t) => box.x + ((t - start) / 864e5 / size) * p.slot;
      for (let t = start, first = true; t < start + s.days.length * 864e5; t += 864e5, first = false) {
        const d = new Date(t), day = d.getUTCDate(); if (!first && day !== 1 && !(s.days.length <= 45 && day % 7 === 1 && day < 29)) continue;
        const x = first ? Math.max(at(t), box.x + 24) : at(t); if (x < free || x > box.x + box.w - 40) continue; free = x + 62;
        mark(ch, x, box.y + box.h - 24, "month", first || day !== 1 ? `${day} ${MONTH[d.getUTCMonth()]}` : MONTH[d.getUTCMonth()]);
      }
      const x = Math.max(box.x + 40, Math.min(box.x + box.w - 40, box.x + ((first + hot + 1) / 2) * p.slot)); mark(ch, x, p.peak - 16, "plate flag", lead1.run ? plural(s.streak, "day") : date(s.busiest.d));
      const under = (px, y) => { const g = Math.floor((px - box.x) / p.slot); return y < base.y || g < 0 || g >= bars.length ? null : { g, x: box.x + (g + 0.5) * p.slot, y: p.tops[g] - 18, text: [`${daily ? "" : "Week of "}${date(new Date(start + g * size * 864e5).toISOString().slice(0, 10))}`, calls(bars[g])] }; };
      return T.calendar({ ...p, at: under }, bars, {
        one: (g) => under(box.x + (g + 0.5) * p.slot, base.y + 1), monthOf: (g) => new Date(start + g * size * 864e5).getUTCMonth(),
        stretch: (a, b) => { const m = bars.slice(a, b + 1).reduce((u, v) => u + v, 0), best = m && lead(a, b), from = date(day(a * size)), to = date(day((b + 1) * size - 1)); return { x: box.x + ((a + b + 1) / 2) * p.slot, y: Math.max(base.y - 6, Math.min(...p.tops.slice(a, b + 1)) - 18), text: [from === to ? from : `${from} to ${to}`, `${calls(m)}${best && best.n < m ? `, ${num(best.n)} of them to ${best.label}` : best ? `, all to ${best.label}` : ""}`] }; },
      });
    }, { front: (x, y, part) => ride1(x, y, part === undefined ? 0 : Math.min(s.days.length - 1, Math.floor(part * bars.length) * size)) });
  });
  if (timed) part(() => { // Clock
    const lead = headline.clock(s), { peak } = lead;
    const ch = chapter("clock", [head("clock", lead.text), el("p", {}, filmed ? (lead.night ? `The busiest hour was ${hour(peak)}, with ${plural(s.hours[peak], "call")}.` : `${plural(s.hours[peak], "call")} started between ${hour(peak)} and ${hour((peak + 1) % 24)}.`) : lead.night ? `${plural(lead.late, "call")} started between midnight and 6 am, local time. The busiest hour was ${hour(peak)}, with ${num(s.hours[peak])}.` : `${plural(s.hours[peak], "call")} started between ${hour(peak)} and ${hour((peak + 1) % 24)}, local time. ${lead.late ? percent(lead.late, timed) : "None"} came between midnight and 6 am.`), hint("Drag it around to hear your day.")]);
    add(ch, (box) => {
      const p = L.clock(n, box, s.hours, ...(lead.night ? [0, 5] : [peak])), text = (g) => [`${hour(g)} to ${hour((g + 1) % 24)}`, calls(s.hours[g])];
      const ticks = [[0, "12 am"], [6, "6 am"], [12, "12 pm"], [18, "6 pm"]].map(([h, t]) => { const a = (h / 24) * Math.PI * 2 - Math.PI / 2; return { h, node: mark(ch, p.cx + Math.cos(a) * p.r0 * 0.66, p.cy + Math.sin(a) * p.r0 * 0.72, "tick", t) }; });
      mark(ch, p.cx, p.cy - p.R - 11, "comb"); const box1 = T.musicBox(p, n, { hours: s.hours, ticks, text });
      return { ...box1, at: (x, y) => { const r = Math.hypot(x - p.cx, y - p.cy); if (r > p.R + 10 || r < p.r0 * 0.3) return null; const g = box1.hourAt(x, y); return { g, x: p.cx, y: p.cy, text: text(g) }; } };
    });
  });
  const race = data.race ?? (local && data.local.race); if (race && s.calls >= 200) part(() => { // Who led when: a river with a band for each server. Only the page on your own computer knows, and the video made from it.
    const r = race, led = [...new Set(r.lead.filter((x) => x >= 0))].map((x) => r.rows[x].label), when = (i) => (r.by === "month" ? MONTH[+r.steps[i].slice(5) - 1] : `${+r.steps[i].slice(8)} ${MONTH[+r.steps[i].slice(5, 7) - 1]}`), said = (i) => (r.by === "month" ? when(i) : `week of ${when(i)}`);
    const ch = chapter("river", [head("river", own(headline.race(r))), el("div", {}, el("p", {}, `${filmed ? "" : led.length > 1 ? `${led.length > 6 ? `${led.length} servers` : list(led)} each had the most calls in at least one ${r.by}. ` : ""}Each band is a server, and `, lit(), ` marks the one with the most calls that ${r.by}.`))]);
    add(ch, (box) => {
      const inner = { ...box, y: box.y + 8, h: box.h - 46 }, p = L.river(n, inner, r), mid = (i) => p.left + (i + 0.5) * p.slot, spot = (g, i) => (p.deep(g, 0, mid(i)) + p.deep(g, 1, mid(i))) / 2;
      const every = Math.max(1, Math.ceil(44 / p.slot)); r.steps.forEach((_, i) => { if (i % every === 0) mark(ch, Math.max(mid(i), 36), box.y + box.h - 16, "month middle", when(i)); });
      // A name on the widest place of each time a server led, the biggest first, wherever there is room for one.
      const runs = []; r.lead.forEach((g, i) => { if (g < 0) return; const n = r.rows[g].n[i], was = runs.at(-1); if (was?.g === g && was.to === i - 1) { was.to = i; if (n > was.n) Object.assign(was, { i, n }); } else runs.push({ g, i, n, to: i }); });
      const last = p.bands.length - 1, crowd = p.bands[last].label ? -1 : r.rest.indexOf(Math.max(...r.rest)), names = runs.sort((a, b) => b.n - a.n).map(({ g, i }) => ({ g, i, label: r.rows[g].label })); if (crowd >= 0 && r.others > 1 && p.deep(last, 1, mid(crowd)) - p.deep(last, 0, mid(crowd)) > 34) names.push({ g: last, i: crowd, label: `${num(r.others)} more servers` });
      const taken = []; for (const { g, i, label } of names) { const w = label.length * 8.6 + 26, x = Math.max(w / 2 + 6, Math.min(p.left + p.wide - w / 2 - 6, mid(i))), y = spot(g, i); if (taken.some((t) => Math.abs(t.x - x) < (t.w + w) / 2 && Math.abs(t.y - y) < 32)) continue; taken.push({ x, y, w }); mark(ch, x, y, "plate", label); }
      return T.currents({ ...p, at: (x, y) => { const g = p.bandAt(x, y), i = Math.max(0, Math.min(p.steps - 1, Math.floor((x - p.left) / p.slot))); return g < 0 || !p.bands[g].n[i] ? null : { g, x: Math.max(90, Math.min(p.left + p.wide - 90, x)), y: p.deep(g, 0, x) - 22, text: [`${p.bands[g].label ?? `${num(r.others)} more servers`}, ${said(i)}`, calls(p.bands[g].n[i])] }; } }, n);
    });
  });
  if (s.features.length) part(() => { // MCP features: calls that used an app are the big dots in a window made of all the others.
    const opened = s.features.find((x) => x.f === "apps")?.n ?? 0, top = local && data.local.topApp, extensions = s.features.filter((x) => EXTENSIONS.includes(x.f)), core = s.features.filter((x) => !extensions.includes(x)), rows = (extensions.length ? extensions : core).map((x) => ({ label: FEATURE_TEXT[x.f], n: x.n, g: x.f === "apps" ? 1 : null }));
    const times = (x) => (x === 1 ? "once" : `${num(x)} times`), me = local ? "You" : mine ? "I" : "", use = (what) => (me ? `${me} used ${what}` : `${what} in use`), many = plural(extensions.length, "MCP Extension");
    // Only the page on this computer knows which app each of those calls opened.
    const skin = { ...COLORS.features }, groups = (local && data.local.opened) || [], heard = (up) => page.ask(({ sound }) => sound.play(pitch(Math.round(11 * up)), 0.5, "chime")), real = groups.length ? screen(groups, el, date, { reload: data.reload ?? data.host?.browser, hosted: Boolean(data.host), colors: skin, heard, share: L.share, font: '"Mona Sans", sans-serif' }) : null;
    const ch = chapter("features", [head("features", opened ? `${me && `${me} used `}${plural(s.apps, "app").replace(" ", "\u00a0")}${me ? "," : " used"} ${times(opened).replace(" ", "\u00a0")}` : extensions.length ? use(many) : "More than tool calls"), extensions.length > 0 && el("p", {}, opened ? (extensions.length > 1 ? `MCP Apps is one of the ${num(extensions.length)} MCP Extensions ${me ? `${me.replace("Y", "y")} used` : "in use"}. ` : "MCP Apps is an MCP Extension. ") : "", !filmed && `Extensions are optional additions to the protocol.`), opened > 0 && el("p", { class: real ? "wide" : "" }, top && s.apps > 1 && `${top.label} came up most, ${times(top.n)}. `, real ? "Each big dot is an app you used." : "The big dots are the calls that opened an app."), ranks(rows, "many"), extensions.length > 0 && core.length > 0 && el("p", { class: "signs" }, `Core MCP features: ${core.map((x) => `${FEATURE_TEXT[x.f]} ${num(x.n)}`).join(", ")}.`), el("p", { class: "wide" }, "Not every agent records all of this, so some of these can be low.")]); if (real) { ch.node.append(real.node); late.bring = (d) => (data.host ? d.saved && real.expect(d.saved, data.host.apps) : real.add(d.replays ?? [])); late.end = real.end; }
    add({ ...ch, dress: (col) => Object.assign(skin, col) }, (box) => {
      const p = L.pane(n, real ? { ...box, h: box.h - (innerWidth > 600 ? 76 : 58) } : box, opened ? Math.min(n, Math.max(1, Math.round(opened / per))) : 0), { inner: q } = p; if (!opened) return p; real?.place(p);
      return { ...p, ...(real ? { step: real.tick, arrive: real.still, toy: () => ({ close: real.close, get busy() { return real.busy; }, scroll() {}, grab: (x, y, how) => (how === "mouse" || real.busy ? null : { move: (x1, y1) => real.trace(x1 - q.x, y1 - q.y) }) }) } : { toy: ({ sound }) => ({ brush: along(sound, (_, y) => 11 - (11 * (y - p.y0)) / p.h, { voice: "soft" }) }) }), at: (x, y) => { if (x < p.x0 || x > p.x0 + p.w || y < p.y0 || y > p.y0 + p.h) return null; const app = x > q.x && x < q.x + q.w && y > q.y && y < q.y + q.h; return app && real ? null : { g: real ? -1 : app ? 1 : 0, x: p.cx, y: p.y0 - 18, text: app ? ["Used an app", calls(opened)] : ["No app", calls(s.calls - opened)] }; } };
    });
  });
  part(() => { // Extras
    const rest = weekend(s), top = (local ? data.local : data).longest, shown = (x) => x && (!filmed || x.s), alone = top && s.sessions > 1 && top.n > 20 && top;
    // Only when it is clear for most calls. The clicks, and the calls that could be either, are in neither number.
    const did = local && data.local.effects, reads = did && did.change >= 5 && did.read + did.change > (did.act + did.unknown) && did.read >= 2 * did.change && num(Math.round(did.read / did.change));
    const share = local && portionOf(data.local.share);
    const facts = [
      shown(s.newest) && [who.newest, `Newest to stick around, since ${date(s.newest.d)}`],
      together(data),
      reads && [`${reads} reads`, "For every call that changed something"],
      alone && [calls(alone.n), `In a single ${AGENTS[alone.a]} session${alone.of > alone.n / 2 ? `, most of them to ${alone.label}` : ""}`],
      share && [share, `Claude Code's tool calls that went to MCP, ${spans(data.local.share.months)}`],
      s.once > 0 && [plural(s.once, "server"), `Tried once and never called again${local && data.local.trials ? ", test servers aside" : ""}`],
      rest !== null && [percent(rest, 1), "Of the calls came on a weekend"],
      s.streak > 1 && !headline.year(s).run && [`${s.streak} days`, "Longest run without a day off"],
    ].filter(Boolean);
    const ch = facts.length && chapter("extras", [el("div", { class: "top" }, head("extras", "Favorites and one-offs"), hint("It's sand. Dig in.")), el("dl", {}, facts.map(([v, k]) => el("div", {}, el("dt", {}, k), el("dd", {}, v))))]);
    if (ch) add(ch, (box) => T.sand(L.pile(n, box), n));
  });
  if (s.contributor) part(() => { // Contributor: a tree with a branch for each repository, and a bead for each piece of work. A shared page only says that there was some.
    const made = local && data.local.maker;
    // Only GitHub knows about the kinds after the first. What they wrote has the bright color, and what they read or asked has the dark one.
    const KINDS = [["list", "Commits", true], ["pulls", "Pull requests", true], ["reviews", "Reviews", false], ["issues", "Issues", false], ["discussions", "Discussions", false]], held = (r, k) => (k === "list" ? r.n : r[k]?.length ?? 0);
    const kinds = !made ? [] : KINDS.map(([k, label, hot]) => ({ k, label, hot, n: made.repos.reduce((a, r) => a + held(r, k), 0) })).filter((x) => x.n), several = kinds.length > 1; let kind = null, pick = null;
    // Each one opens on GitHub, a commit as its pull request. GitHub is only asked when the link is followed.
    const url = ({ r, x, c }) => `https://github.com/modelcontextprotocol/${encodeURIComponent(r.name)}/${c.pr ? `${{ issues: "issues", discussions: "discussions" }[x.k] ?? "pull"}/${c.pr}` : `commit/${c.h}`}`, about = ({ r, x, c }) => `${x.k === "reviews" ? "Reviewed " : ""}${c.pr ? `#${c.pr}` : c.h.slice(0, 7)} in ${r.name}, ${date(c.d)}`;
    // The repositories with the least share the last branch when there are many. A commit without a date gets one from the middle of the year.
    const MOST = 6, work = (r) => kinds.flatMap((x, g) => { const l = r[x.k] ?? []; return Array.from({ length: held(r, x.k) }, (_, i) => ({ r, x, g, hot: x.hot, c: l[i] ?? null, d: l[i]?.d ?? `${s.year}-07-01` })); }), byDate = (a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : a.g - b.g);
    const each = !made ? [17, 9, 5].map((n, j) => ({ name: "", l: Array.from({ length: n }, (_, i) => ({ g: 0, hot: true, d: `${s.year}-${String(1 + Math.floor((i * 12) / n)).padStart(2, "0")}-${10 + ((i * 7 + j) % 15)}` })) })) : made.repos.map((r) => ({ name: r.name, l: work(r) })).sort((a, b) => b.l.length - a.l.length);
    const branches = (each.length > MOST ? [...each.slice(0, MOST - 1), { name: `${each.length - MOST + 1} more`, l: each.slice(MOST - 1).flatMap((b) => b.l) }] : each).map((b) => ({ ...b, l: b.l.sort(byDate) })), listed = branches.some((b) => b.l.some((it) => it.c));
    const list = made && (several ? ranks(kinds.map((x, g) => ({ label: [el("i", { class: `wire${x.hot ? "" : " dark"}` }), x.label], n: x.n, g, top: true })), "kinds", (i) => { kind = kind === i ? null : i; pick?.(); page.ask((kit) => kit.point(null)); }) : ranks(branches.map((b) => ({ label: b.name, n: b.l.length, g: -1 }))));
    const some = el("span"), ch = chapter("maker", [head("maker", made ? "Thank you for helping build MCP" : mine ? "I helped build MCP" : "One of the people who build MCP"), made?.roles && el("p", { class: "role" }, made.roles.flatMap((t, i) => (i ? [el("br"), t] : [t]))), el("p", {}, made ? `${made.n ? `${plural(made.n, "commit")} of yours landed` : "You worked"} in MCP's own repositories in ${s.year}.` : `${mine ? "I" : "They"} worked on MCP's own repositories in ${s.year}.`, made && el("span", { class: "grows" }, ` ${branches.length > 1 ? "Each branch is a repository, and grows" : "The branch grows"} from January to December.`)), list, made && el("p", { class: "wide" }, made.github ? `Counted from GitHub and from the copies on this computer.${made.roles ? " Your role is from MCP's public list of maintainers." : ""}` : "Counted from the copies on this computer, up to their last update."), listed ? hint(`${click} a bead to see what it was${several ? ", or a row to find its beads" : ""}.`, "calm", [some, el("span", { class: "play" }, " Drag a branch to uncurl it.")]) : hint("Drag a branch to uncurl it.")]);
    add(ch, (box) => {
      const p = tree(n, box, branches, kinds.length || 1); if (!made) return { ...p, at: undefined, grp: undefined };
      some.textContent = p.spots.length < p.total ? ` There is room for ${num(p.spots.length)} of ${num(p.total)}.` : ""; const beads = p.spots.map((q, i) => { const c = q.it.c, node = c ? el("button", { type: "button", class: "mark bead", style: "left:0;top:0", "aria-label": `${c.t}, ${about(q.it)}`, onfocus: () => node.matches(":focus-visible") && open(i), onclick: () => open(i) }) : el("span", { class: "mark bead", style: "left:0;top:0" }); ch.marks.append(node); return node; }), tags = branches.length > 1 ? p.signs.map((g) => mark(ch, 0, 0, "repo small-name", g.text)) : [];
      const follow = () => { p.spots.forEach((q, i) => (beads[i].style.translate = `${q.x.toFixed(1)}px ${q.y.toFixed(1)}px`)); tags.forEach((node, i) => (node.style.translate = `${p.signs[i].x.toFixed(1)}px ${p.signs[i].y.toFixed(1)}px`)); if (card) seat(); };
      // The card of one bead, next to it. It is a link, and it keeps to the page and to its bead while the tree moves.
      let card = null, now = -1, up = false; const close = () => { card?.remove(); card = null; beads[now]?.classList.remove("now"); now = -1; }, seat = () => { const q = p.spots[now], half = card.offsetWidth / 2 + 12; card.style.left = `${Math.max(half, Math.min(ch.node.clientWidth - half, q.x)).toFixed(1)}px`; card.style.top = `${(up ? q.y - 20 - card.offsetHeight : q.y + 20).toFixed(1)}px`; };
      const open = (i) => { const it = p.spots[i].it, c = it.c; if (!c) return; close(); now = i; beads[i].classList.add("now"); card = el("a", { class: "request", href: url(it), target: "_blank", rel: "noopener noreferrer", onclick: (e) => { if (data.host) { e.preventDefault(); data.host.link(e.currentTarget.href).catch(() => {}); } } }, el("b", {}, c.t.replace(/->/g, "-\u2060>")), el("span", {}, about(it)), el("span", { class: "go" }, "Open on GitHub")); beads[i].after(card); const y = p.spots[i].y, tall = card.offsetHeight + 28; up = y > box.y + box.h / 2 ? y > tall : y + tall > ch.node.offsetHeight; seat(); };
      // The row that is picked stays lit, and the beads of the others step back.
      const plan = { ...p, keep: null, step(dt, T, D) { const live = p.step(dt, T, D); follow(); return live; } }, chosen = (q) => kind === null || q.it.g === kind; pick = () => { close(); if (several) list.querySelectorAll("button").forEach((b, i) => b.setAttribute("aria-pressed", i === kind)); plan.keep = kind === null ? null : { g: kind, to: kind }; p.spots.forEach((q, i) => beads[i].classList.toggle("aside", !chosen(q))); }; pick(); follow();
      plan.toy = (kit) => ({ ...p.toy(kit), stop: close, close, get showing() { return !!card; }, tap(h) { kit.point(null); h.c ? open(h.i) : close(); } });
      plan.at = (x, y) => {
        let i = -1, least = 22; p.spots.forEach((q, j) => { if (!chosen(q)) return; const d = Math.hypot(q.x - x, q.y - y); if (d < least) { least = d; i = j; } }); const q = p.spots[i]; if (q?.it.c) return { g: -1, i, c: q.it.c, x: q.x, y: q.y - 28, text: [q.it.c.pr ? `#${q.it.c.pr}` : q.it.c.h.slice(0, 7), q.it.c.t] };
        const f = p.armAt(x, y); return f && { g: -1, x, y: y - 28, text: [f.name, several ? plural(f.l.length, "contribution") : plural(f.l.length, "commit")] };
      };
      return plan;
    });
  });
  part(() => { // Card
    const card = el("div", { class: "card", role: "button", tabindex: "0", "aria-label": `Card: ${type.name}. ${num(s.calls)} calls, ${plural(s.serverCount, "server")}, ${plural(s.activeDays, "active day")}. Press to change its colors.` },
      el("div", { class: "card-ground" }), el("div", { class: `card-top ${badge(s, type) && span.stamp.length > 14 ? "long" : ""}` }, el("span", {}, span.stamp), badge(s, type) && el("span", {}, badge(s, type))), el("div", { class: "card-disc" }),
      el("div", { class: "card-text" }, el("strong", {}, type.name), el("p", {}, type.why), el("div", { class: "card-nums" }, [[num(s.calls), "calls"], [num(s.serverCount), s.serverCount === 1 ? "server" : "servers"], [num(s.activeDays), s.activeDays === 1 ? "day" : "days"]].map(([a, b]) => el("span", {}, el("b", {}, a), b)))));
    // In a chat nothing shows that a file was saved, or that a link didn't open, so the page says it.
    const said = el("p", { role: "status", class: "said", hidden: true }), tell = (t) => { said.textContent = t ?? ""; said.hidden = !t; said.dispatchEvent(new Event("toggle")); }, through = (job, sorry) => job.then(tell, () => tell(sorry));
    const picture = async () => {
      const c = document.createElement("canvas"); c.width = 1080; c.height = 1350; await drawCard(c.getContext("2d"), s, type, skins.colors());
      c.toBlob((b) => { if (data.host) return through(data.host.save(b, `mcp-wrapped-${s.year}.png`), "This app couldn't save it. Open the page in the browser and save it there."); const a = el("a", { href: URL.createObjectURL(b), download: `mcp-wrapped-${s.year}.png` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }, "image/png");
    };
    // The card comes in the colors of the other chapters. The one on it when it is saved is the one in the picture.
    const skins = wardrobe(card, data.skin), dress = hint(`${click} the card to change its colors.`, "calm", data.compare ? "" : wide(" What you save keeps them."));
    // The video is made from a copy of this page, in the colors it has on.
    const video = () => reel(forFilm(data, { skin: skins.at, wear: page.wear() }), { name: `mcp-wrapped-${s.year}`, save: data.host?.save, el }); let films = false; if (!filmed) reel.can().then((yes) => (films = yes));
    const save = el("button", { type: "button", class: (local && data.site) || data.compare ? "quiet" : "", onclick: () => {
      if (!films) return picture(); const way = (name, job) => el("button", { type: "button", onclick: () => { box.close(); job(); } }, name);
      const box = ask("Save as", el("p", {}, "The picture is your card. The video is your whole page."), el("div", { class: "row" }, way("Picture", picture), way("Video", video)));
    } }, "Save");
    const copy = [head("card", local ? "Keep it, or show it off" : filmed ? "Made with MCP Wrapped" : type.name)];
    if (filmed); else if (local) {
      // It shows up when the website says there is something to compare with.
      const versus = data.site && data.versus && el("button", { type: "button", class: "quiet", hidden: true, onclick: async () => { versus.disabled = true; try { await data.versus(data); } finally { versus.disabled = false; } } }, "Compare"), free = versus && el("span", { hidden: true }, " Comparing uploads nothing.");
      if (versus) data.offered(data).then((yes) => { if (!yes || !versus.isConnected) return; versus.hidden = free.hidden = false; if (page.at() === "card") versus.dispatchEvent(new Event("toggle")); });
      const hidden = data.share.servers.filter((x) => !x.s).length;
      copy.push(data.site && el("p", { class: "wide" }, "Sharing opens a preview first, and nothing is uploaded until you publish it.", free), el("div", { class: "row" }, data.site && el("a", { class: "button", href: `${data.site}/share#${encode(s)}`, target: "_blank", rel: "noopener noreferrer", onclick: (e) => { if (data.host) { e.preventDefault(); through(data.host.link(e.currentTarget.href), "This app didn't open the link. Open the page in the browser and share it from there."); } } }, "Share"), save, data.host && el("button", { type: "button", class: "quiet", onclick: () => through(data.host.browser(), "It couldn't be opened.") }, "Open in the browser"), versus), data.host && said, dress);
      if (data.site) copy.push(el("details", {}, el("summary", {}, "What goes online"), el("p", {}, `The counts, dates and hours on this page, which agents you used, how many MCP Apps, how many calls used each MCP feature${s.contributor ? ", that you contributed to MCP" : ""}, and the names of well-known servers: ${list(data.share.servers.filter((x) => x.s).map((x) => serverName(x.s))) || "none in your top eight"}.${hidden ? ` ${plural(hidden, "server")} in your top eight ${hidden === 1 ? "isn't" : "aren't"} on the public list, so ${hidden === 1 ? "its name stays" : "their names stay"} here.` : ""} Counts for each app, ${data.local.maker ? "which repositories and pull requests you worked on, " : ""}tool names, prompts, results, what your apps showed you, and file names never ${data.host ? "go online" : "leave this computer"}.`)));
    } else copy.push(el("p", {}, type.why), el("div", { class: "row" }, data.compare?.(), save, data.mode !== "preview" && !data.compare && el("a", { class: "button quiet", href: "/" }, "Get yours")), dress);
    const ch = chapter("card", copy, card); ch.node.classList.add("last");
    add({ ...ch, colors: skins.worn, stage: card.querySelector(".card-disc") }, (box) => ({ ...L.emblem(n, box, Math.round(who.servers[0].n / per)), toy: skins.toy }), opening(ch, card));
  });
  const over = new AbortController(), page = run(chapters, n, root, from, over.signal, { inHand: (held) => T.inHand(held, n, per, s.calls), stories: true, alone: data.mode !== "preview" && !filmed, film: filmed, wear: data.wear ?? worn, sound, written: spelled && from?.word === span.big }); apart(chapters, () => late.bring?.(data));
  return { chapters, dots: page.dots, apps: (all) => apart(chapters, () => late.bring?.(all)), at: page.at, go: page.go, turn: page.turn, leave: (id) => chapters.find((c) => c.id === id)?.node.classList.add("leaving"), sound: page.sound, wear: page.wear, close() { page.quiet(); over.abort(); page.dots.stop(); late.end?.(); for (const c of chapters) c.node.remove(); } };
}

/** The page that run started, with a way to take it down again. */
export const closing = (page, chapters, over) => ({ ...page, close() { page.quiet(); over.abort(); page.dots.stop(); for (const c of chapters) c.node.remove(); scrollTo(0, 0); } });

export const encode = (s) => btoa(JSON.stringify(s)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const decode = (t) => JSON.parse(atob(t.replace(/-/g, "+").replace(/_/g, "/")));

/** Where the numbers on your own page come from, and where they go. */
export const made = ({ host, replays }) => `Made on this computer from your own agent transcripts. ${host ? (host.told ? "This chat gets a short summary of the numbers." : "Nothing of it goes into this chat.") : replays?.some((x) => x.from.length) ? "Your numbers stay here, and it loads nothing unless you open an app that has to." : "It works offline, and your numbers stay here."}`;

const paint = (node, col) => { for (const k of ["ground", "text", "hot", "dot"]) node.style.setProperty(`--${k}`, col[k]); node.style.setProperty("--soft", col.soft ?? "80%"); };
/** Puts a set of colors on the whole page. */
export const wear = (col) => { paint(document.documentElement, col); document.querySelector("meta[name=theme-color]")?.setAttribute("content", col.ground); };
/** Every set of colors has its own three notes. */
export const ring = (sound, name, later = setTimeout) => { const s = SETS.indexOf(name); for (const k of [0, 2, 4]) later(() => sound.play(pitch(s + k - 2), 0.45, "chime"), k * 34); };
/** The more dots are in the hand, the higher it sounds, and letting go rings out. */
export const grasp = (sound, n) => { let full = -1; return { more(held) { const k = Math.floor(11 * Math.sqrt(held / n)); if (k !== full) { full = k; sound.play(pitch(k), 0.4, "soft"); } }, release() { if (full >= 0) for (const k of [0, 2, 4]) sound.play(pitch(full + k), 0.5, "chime"); full = -1; } }; };
/** Puts the button for the sound on the page, and starts the sound when somebody does something. press is told before the button works. */
export function speaker(root, sound, signal, { lively = true, press = () => {} } = {}) {
  const says = el("span"), mute = el("button", { type: "button", class: "small mute", hidden: true, onclick: () => { press(); sound.mute(!sound.muted); } }); root.after(mute); if (lively) document.documentElement.classList.add("speaker");
  mute.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path fill="currentColor" d="M11 5 6.5 9H3v6h3.5L11 19z"/><path class="loud" d="M15 9.2a4 4 0 0 1 0 5.6M17.8 6.4a8 8 0 0 1 0 11.2"/><path class="off" d="m15.5 9.5 5 5m0-5-5 5"/></svg>'; mute.append(says);
  // With a finger it is there from the start: when something new shows up during a tap, Safari on a phone takes the tap for a look around and drops the click.
  const touch = lively && matchMedia("(pointer: coarse)").matches; sound.onchange = () => { mute.hidden = !touch && !sound.on && !sound.muted; mute.classList.toggle("muted", sound.muted); says.textContent = mute.title = sound.muted ? "Turn the sound on" : "Turn the sound off"; }; sound.onchange();
  // Browsers only allow sound after a click, a key or a finger that lifts, so the first one starts it, whatever it was for.
  for (const type of ["pointerdown", "pointerup", "touchend", "click", "keydown"]) addEventListener(type, (e) => { if (lively && !e.target.closest?.(".mute") && !(type === "pointerdown" && e.pointerType !== "mouse") && !(type === "keydown" && (e.key === "Escape" || e.metaKey || e.ctrlKey))) sound.start(); }, { capture: true, passive: true, signal });
  return mute;
}

/** Follows the scroll position, and gives the dots the layout of the chapter in view. inHand says how many calls a number of dots stands for. With stories, a click changes the colors, and there is sound. */
export function run(chapters, n, root, from, signal, { inHand = (held) => [num(held), held === 1 ? "dot" : "dots"], stories = false, lively = stories, alone = false, film = false, wear: had = {}, sound: given, written = false } = {}) {
  const canvas = el("canvas", { class: "dots", "aria-hidden": "true" }), ground = el("canvas", { class: "ground", "aria-hidden": "true" }); root.before(ground, canvas);
  const dots = new Dots(canvas, ground, n, from), tip = el("span", { class: "mark plate tip", role: "status" }); let active = null, layout = null, toy = null, pinned = false;
  const sound = given ?? new Sound(), mute = speaker(root, sound, signal, { lively, press: () => toy?.stop?.() }), timers = new Set(), steps = el("div", { class: "steps", "aria-hidden": "true" }, el("i"));
  // Shows that there is more, and goes there. A chapter taller than the window is read to its end first.
  const onto = el("button", { type: "button", class: "onto", "aria-label": "Next slide", hidden: true, onclick: () => { if (active.node.getBoundingClientRect().bottom > innerHeight + 4) scrollBy({ top: innerHeight * 0.8, behavior: calm.matches ? "auto" : "smooth" }); else turn(1); } }); // A line runs around the chevron, down both of its sides, and the two ends meet at the tip when the slide moves on.
  const side = (k) => `<path class="run" pathLength="1" d="M16 14.8 ${16 + k * 11.45} 6.5 ${16 + k * 16.4} 13.3 16 25.2"/>`;
  onto.innerHTML = `<svg viewBox="-4 -3 40 38" aria-hidden="true" fill="none" stroke="currentColor" stroke-linejoin="round"><path class="clear" d="M16 14.8 27.45 6.5 32.4 13.3 16 25.2-.4 13.3 4.55 6.5z"/><path class="tip-down" d="m5 12 11 8 11-8"/>${side(1)}${side(-1)}</svg>`;
  if (stories) { mute.before(onto); root.after(steps); document.documentElement.classList.add("stories"); }
  const rest = () => { toy?.stop?.(); for (const t of timers) clearTimeout(t); timers.clear(); pinned = false; };
  /** The colors a chapter has on: its own until somebody clicks an empty spot of it, and then the next ones. */
  const worn = new Map(Object.entries(had)), html = document.documentElement, set = (c) => c.colors?.() ?? COLORS[worn.get(c.id) ?? c.id];
  for (const c of chapters) { paint(c.node, COLORS[worn.get(c.id) ?? c.id]); if (worn.has(c.id)) c.dress?.(set(c)); }
  const recolor = (x, y) => {
    const c = active, i = chapters.indexOf(c), now = nextSet(c.id, worn.get(c.id), [chapters[i - 1], chapters[i + 1]].map((o) => o && (worn.get(o.id) ?? o.id))); worn.set(c.id, now);
    const col = set(c); c.dress?.(col); paint(c.node, col); wear(col); dots.tint(col, x, y); ring(sound, now, kit.later);
  };
  // The film turns the page on its own clock, so it can't wait for the browser to say that it moved.
  const jump = (to) => { scrollTo({ top: to, behavior: "instant" }); if (film) pick(); };
  const top = (c) => c.node.offsetTop, wait = 0.78; let held = 0, idle, easing;

  /** How far the chapter has scrolled past its place. The dots stay behind while it scrolls, and catch up when it stops. */
  const over = (c) => scrollY - Math.max(top(c), Math.min(top(c) + Math.max(0, c.node.offsetHeight - innerHeight), scrollY));
  const hold = (c) => (c.id === "card" ? 0 : over(c) * wait), offset = (c) => top(c) - scrollY + held;
  const fit = () => { for (const h of root.querySelectorAll(".huge")) { const shown = h.textContent; h.textContent = h.dataset.full ?? shown; h.style.fontSize = "100px"; const room = h.closest(".copy").clientWidth, w = h.getBoundingClientRect().width; h.textContent = shown; h.style.fontSize = `${Math.min(innerHeight * 0.3, 300, (100 * room) / w)}px`; } };
  const show = (c, force) => {
    if (c === active && !force) return;
    try { draw(c, force); } catch (e) { // A chapter that can't be drawn makes way for the one after it.
      console.error(e); if (chapters.length < 2) return; const i = chapters.indexOf(c); chapters.splice(i, 1); c.node.remove(); toy = null; if (active === c) active = null;
      const next = chapters[i] ?? chapters[i - 1]; if (aim === c) aim = next; show(next);
    }
  };
  const draw = (c, force) => {
    const still = force || ((film || written) && !active); // A film opens with the dots in place, and scatters them itself. After the loading, the year is there already.
    const sec = c.node.getBoundingClientRect(), b = c.stage.getBoundingClientRect(), before = dots.offset; if (active !== c) held = active ? hold(c) : 0; const shift = active && !force ? before - offset(c) : 0, came = force && c === active ? toy?.itself ?? -1 : -1;
    rest(); c.marks.replaceChildren(); point(null); if (!force) c.node.classList.remove("set", "flagged");
    layout = c.plan({ x: b.left - sec.left, y: b.top - sec.top, w: Math.max(40, b.width), h: Math.max(40, b.height) }); const col = set(c), nth = chapters.indexOf(c); wear(col);
    dots.offset = offset(c); const fresh = active !== c; active = c; if (fresh) onward.start(layout.lasts); onto.hidden = nth === chapters.length - 1; if (fresh) onto.classList.remove("dip");
    const m = dots.go(layout, col, { shift, move: still ? null : c.move ?? MOVES[c.id], play: c.play }); toy = layout.toy?.(kit) ?? null;
    // What can play by itself starts once the dots are there, and after a new layout it carries on where it was.
    if (stories && !film && !calm.matches && toy?.begin) { if (came >= 0) toy.begin(came); else if (fresh) dots.at(1e9, () => active === c && kit.later(() => toy.playing || pinned || hand.busy || toy.begin(), 250)); }
    c.node.style.setProperty("--in", `${m?.words ?? 0}s`); for (const o of chapters) o.node.classList.toggle("on", o === c);
    dots.at(m ? m.dur * 0.72 : 0, () => { c.node.classList.add("set"); onto.classList.add("dip"); if (m && lively) for (const k of [0, 4]) sound.play(pitch(nth - 3 + k) / 2, 0.42, "chime"); }); dots.at(m?.flag ?? 0, () => c.node.classList.add("flagged"));
  };
  /** Shows what is under the pointer, and lights up the dots it stands for. */
  const point = (hit) => {
    const on = hit ?? layout?.keep; dots.light(on ? on.g : -1, on?.to ?? on?.g); active?.node.classList.toggle("lit", !!hit?.text); dots.wake();
    if (!hit?.text) return tip.remove();
    tip.replaceChildren(el("b", {}, hit.text[0]), ` ${hit.text[1]}`); if (tip.parentNode !== active.node) active.node.append(tip);
    const half = tip.offsetWidth / 2 + 8; tip.style.left = `${Math.max((hit.from ?? 0) + half, Math.min(document.documentElement.clientWidth - half, hit.x))}px`; tip.style.top = `${Math.max(20, hit.y)}px`;
  };
  /** What a toy can use. A pinned label stays until the next click. swap changes the picture inside a chapter, and again brings its own back. */
  const kit = {
    dots, sound, point: (hit) => { pinned = false; point(hit); }, pin: (hit) => { pinned = true; point(hit); }, later: (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); }, open: (g) => toy?.open?.(g), again: () => active && show(active, true),
    swap(build) { rest(); active.marks.replaceChildren(); point(null); layout = build(); dots.go(layout, set(active), {}); toy = layout.toy?.(kit) ?? null; const b = active.stage.getBoundingClientRect(), a = active.node.getBoundingClientRect(); dots.swirl(b.left - a.left + b.width / 2, b.top - a.top + b.height / 2, 900); },
  };
  const fist = grasp(sound, n);
  const hand = hands(dots, { toy: () => toy, onstart: () => { dots.pointer = null; pinned = false; point(null); }, onend: () => { fist.release(); if (!pinned) point(null); } }, signal);
  dots.onhold = (g) => { fist.more(g.n); const [a, b] = inHand(Math.round(g.n * (dots.t.many ?? 1))); point({ g: -1, x: g.x, y: g.y - dots.offset, text: [a, b] }); };
  const probe = (e) => (e.target.closest?.("button, a, summary, .bar, .open") ? null : layout?.at?.(e.clientX, e.clientY - dots.offset));
  // Nothing is placed before the letters have their final size.
  let ready = false, was = scrollY; const pick = () => { if (!ready) return; cancelAnimationFrame(easing); const dy = Math.max(-80, Math.min(80, scrollY - was)), at = active; was = scrollY; const mid = was + innerHeight / 2; let c = chapters[0]; for (const o of chapters) if (top(o) <= mid) c = o; show(c);
    // Scrolling stirs what is on the page.
    if (dy && c === at && !dots.m && !dots.grip && !dots.still.matches) { if (toy?.scroll) toy.scroll(dy); else dots.jolt(dy); dots.wake(); }
    held += (hold(active) - held) * 0.5; place(); clearTimeout(idle); idle = setTimeout(settle, 130); };
  const place = () => { dots.offset = offset(active); active.node.classList.toggle("away", Math.abs(held) > 20); dots.wake(); };
  const settle = () => { cancelAnimationFrame(easing); easing = requestAnimationFrame(() => { if (Math.abs(held) < 0.5) { held = 0; return place(); } held *= 0.8; place(); settle(); }); };
  if (!film) addEventListener("scroll", pick, { passive: true, signal });
  let t; if (!film) addEventListener("resize", () => { clearTimeout(t); t = setTimeout(() => { if (!ready) return; fit(); dots.resize(); if (active) show(active, true); pick(); }, 120); }, { signal });
  addEventListener("pointermove", (e) => { if (e.pointerType !== "mouse" || hand.busy || dots.grip) return; const was = dots.pointer, dt = was ? (e.timeStamp - was.t) / 1000 : 1; if (was && dt < 0.004) return; dots.pointer = { x: e.clientX, y: e.clientY, t: e.timeStamp }; if (dt < 0.12 && !dots.m && !dots.still.matches) toy?.brush?.(was.x, was.y - dots.offset, e.clientX, e.clientY - dots.offset, dt); const li = e.target.closest?.("[data-group]"); if (!dots.m && !pinned && !toy?.playing) point(li ? { g: +li.dataset.group, to: +(li.dataset.to ?? li.dataset.group) } : probe(e)); dots.wake(); }, { passive: true, signal });
  // Safari on a phone only sends clicks to something that listens for them itself.
  for (const c of chapters) c.node.addEventListener("click", () => {}, { signal });
  addEventListener("click", (e) => { if (e.target.closest?.("button, a, summary, input, .bar, .open") || hand.used || String(getSelection())) return;
    if (dots.m) return; if (toy?.press) return toy.press(e.clientX, e.clientY); const li = e.target.closest?.("[data-group]"), hit = li ? { g: +li.dataset.group, to: +(li.dataset.to ?? li.dataset.group) } : probe(e), shown = pinned || tip.isConnected || toy?.showing || (toy?.stop && toy.playing); pinned = false; if (hit && !li && toy?.tap) toy.tap(hit); else { toy?.stop?.(); point(hit); if (hit) return li || sound.play(pitch((hit.g + 12) % 12), 0.4); dots.splash(e.clientX, e.clientY); if (!shown && lively) recolor(e.clientX, e.clientY); } }, { signal });
  document.addEventListener("pointerleave", () => { dots.pointer = null; if (!pinned && !hand.busy) point(null); }, { signal });
  /** Goes to a chapter in one glide. The browser's own snapping waits until it is there. */
  let aim = null, left = -1e9, gliding = 0; const calm = matchMedia("(prefers-reduced-motion: reduce)"), snap = (on) => { html.style.scrollSnapType = on ? "" : "none"; }, tall = (c) => c.node.offsetHeight > innerHeight + 4;
  const glide = (c) => {
    cancelAnimationFrame(gliding); aim = c; left = performance.now(); const from = scrollY, to = top(c), long = calm.matches ? 0 : Math.max(300, Math.min(560, 280 + Math.abs(to - from) * 0.4)); snap(false);
    const move = () => { const q = long ? Math.min(1, (performance.now() - left) / long) : 1; jump(from + (to - from) * (1 - (1 - q) ** 3)); if (q < 1) gliding = requestAnimationFrame(move); else { gliding = 0; aim = null; snap(true); } }; move();
  };
  /** Goes one chapter on or back. On the way there, the next step counts from where it is going. */
  const turn = (step) => { const next = chapters[chapters.indexOf(aim ?? active) + step]; if (next) glide(next); return !!next; };
  // A finger takes the page along, and letting go moves it one chapter, however fast it went. A chapter taller than the window scrolls by itself.
  let drag = null; const rests = () => { if (drag?.on) glide(drag.home); drag = null; };
  addEventListener("touchstart", (e) => { if (e.touches.length > 1) return rests(); drag = null; const t = e.touches[0], home = aim ?? active; if (!ready || !home || tall(home) || e.target.closest?.(".bar")) return; drag = { home, id: t.identifier, x: t.clientX, y: t.clientY, at: scrollY, was: t.clientY, when: e.timeStamp, v: 0, on: false }; }, { passive: true, signal });
  addEventListener("touchmove", (e) => {
    const t = drag && [...e.changedTouches].find((o) => o.identifier === drag.id); if (!t) return; if (hand.busy || !e.cancelable) return rests();
    const dx = t.clientX - drag.x, dy = t.clientY - drag.y, i = chapters.indexOf(drag.home);
    if (!drag.on) { if (Math.hypot(dx, dy) < 4) return; if (Math.abs(dx) >= Math.abs(dy) || !chapters[i - Math.sign(dy)]) { drag = null; return; } drag.on = true; hand.leave(); cancelAnimationFrame(gliding); gliding = 0; aim = null; snap(false); }
    e.preventDefault(); const dt = Math.max(1, e.timeStamp - drag.when), keep = Math.exp(-dt / 40); drag.v = drag.v * keep + ((t.clientY - drag.was) / dt) * (1 - keep); drag.was = t.clientY; drag.when = e.timeStamp;
    jump(Math.max(top(chapters[i - 1] ?? drag.home), Math.min(top(chapters[i + 1] ?? drag.home), drag.at - dy)));
  }, { passive: false, signal });
  const lift = (e) => { const t = drag && [...e.changedTouches].find((o) => o.identifier === drag.id); if (!t) return; const d = drag, far = t.clientY - d.y, v = e.timeStamp - d.when > 90 ? 0 : d.v; drag = null; if (!d.on) return; const go = v * far >= 0 && (Math.abs(far) > innerHeight * 0.14 || (Math.abs(v) > 0.25 && Math.abs(far) > 14)); glide((go && chapters[chapters.indexOf(d.home) - Math.sign(far)]) || d.home); };
  addEventListener("touchend", lift, { passive: true, signal }); addEventListener("touchcancel", rests, { passive: true, signal });
  // One push of a wheel or trackpad is one chapter, however hard it is and however long it glides on. A chapter taller than the window scrolls first.
  let pull = 0, last = -1e9, size = 0, spent = false; addEventListener("wheel", (e) => {
    if (!ready || e.defaultPrevented || e.ctrlKey || e.metaKey || !e.deltaY || Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.target.closest?.(".bar")) return;
    const step = Math.sign(e.deltaY), force = Math.abs(e.deltaY) * (e.deltaMode ? 30 : 1), now = performance.now(), since = now - left;
    if (now - last > 160 || (since > 450 && force > size * 1.8 + 6) || (since > 1000 && force > 60 && force >= size)) { spent = false; pull = 0; } last = now; size = force;
    if (since < 450 || spent || drag) return e.preventDefault();
    const box = active.node.getBoundingClientRect(); if (step > 0 ? box.bottom > innerHeight + 4 : box.top < -4) return;
    if (!chapters[chapters.indexOf(active) + step]) return; e.preventDefault(); if ((pull += force) >= 8) spent = turn(step);
  }, { passive: false, signal });
  // A chapter that nobody touches gives way to the next, once there was time to read it. Playing with it holds it, and so does anything that is open.
  const onward = pace({ words: () => active.node.querySelector(".copy").innerText, held: () => !alone || calm.matches || !ready || document.hidden || !!dots.m || !!aim || !!drag || hand.busy || !!dots.grip || pinned || !!toy?.showing || !!toy?.busy || (!!toy?.playing && !(toy.itself >= 0)) || !!active.node.querySelector("details[open]") || !!document.querySelector("dialog[open]") || String(getSelection()) !== "" || !!root.querySelector(":focus-visible") || tall(active), next: () => turn(1),
    show(part) { const i = chapters.indexOf(active), last = i === chapters.length - 1; steps.firstChild.style.scale = `${(i + (last || !alone || calm.matches ? 1 : part)) / chapters.length} 1`; onto.style.setProperty("--part", !alone || calm.matches ? 0 : part); onto.classList.toggle("going", part > 0); return last; } });
  for (const k of ["pointerdown", "pointerup", "touchend", "wheel", "keydown"]) addEventListener(k, onward.wait, { passive: true, capture: true, signal }); addEventListener("pointermove", (e) => { if (e.movementX || e.movementY) onward.wait(); }, { passive: true, signal });
  const clock = setInterval(() => active && onward.tick(0.25), 250); signal?.addEventListener("abort", () => clearInterval(clock));
  // Opening more words moves what is under them.
  root.addEventListener("toggle", () => active && show(active, true), { capture: true, signal });
  addEventListener("keydown", (e) => {
    if (e.key === "Escape") { if (toy?.close) toy.close(); else { rest(); point(null); } return; }
    if (e.target.closest?.("button, a, input, summary") && e.key === " ") return;
    if ((e.key === "Enter" || e.key === " ") && toy?.press && !dots.m && e.target.closest?.(".card")) { e.preventDefault(); const b = e.target.getBoundingClientRect(); return toy.press(b.left + b.width / 2, b.top + b.height * 0.42); }
    const step = { ArrowDown: 1, ArrowRight: 1, PageDown: 1, " ": e.shiftKey ? -1 : 1, ArrowUp: -1, ArrowLeft: -1, PageUp: -1 }[e.key];
    if (!step || e.metaKey || e.ctrlKey || e.altKey) return;
    if (turn(step)) e.preventDefault();
  }, { signal });
  document.fonts.load(heavy(100), "2026").catch(() => {}).then(() => document.fonts.ready).then(() => { if (signal?.aborted) return; fit(); ready = true; pick(); document.documentElement.classList.add("ready"); });
  return { dots, sound, turn, wear: () => Object.fromEntries(worn), quiet() { clearInterval(clock); rest(); sound.stop(); mute.remove(); onto.remove(); steps.remove(); html.classList.remove("stories", "speaker"); }, ask: (fn) => dots.at(1e9, () => fn(kit)), again: (id) => active?.id === id && !dots.m && show(active, true), at: () => active?.id, go(id) { const c = chapters.find((x) => x.id === id); if (c) { cancelAnimationFrame(gliding); gliding = 0; aim = null; snap(true); jump(top(c)); } } };
}
