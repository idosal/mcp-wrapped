// Two shared pages compared, as chapters of their own. The first person's dots are always the lit ones. From the servers on, both
// get the same number of dots, so that somebody with ten times the calls doesn't drown the other one out.
import * as L from "./layouts.js";
import * as T from "./toys.js";
import { meet } from "./moves.js";
import { chapter, closing, el, halves, head, heavy, hint, lit, mark, opening, run, touching, wardrobe, wide } from "./app.js";
import { drawPair } from "./card.js";
import { KINDS, cardNumbers, inside } from "./pairing.js";
import { date, dotCount, hour, num, percent, plural } from "./story.js";

const TAU = Math.PI * 2, GOLDEN = Math.PI * (3 - Math.sqrt(5)), DAY = 864e5, MONTH = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" "), f32 = (n) => new Float32Array(n);

/** Balls along the longer side of the box: the first one's, then those of both, then the other one's. A ball of both has both colors, each on its owner's side. */
export function between(n, box, balls) {
  const flat = box.w > box.h * 0.85, most = Math.sqrt(balls[0].v), gap = most * 0.05, cs = balls.map((b, i) => ({ i, side: b.side, r: Math.max(Math.sqrt(b.v), most * 0.1) + gap })), room = (s) => cs.reduce((t, c) => t + (c.side === s ? (Math.PI * c.r ** 2) / 0.72 : 0), 0);
  // Each of the three is a band across the box, as thick as its balls need, so that together they fill it.
  const slim = Math.min(1, flat ? box.h / box.w : box.w / box.h), wide = Math.max(Math.sqrt((room(-1) + room(0) + room(1)) * slim), 2 * cs[0].r), thick = (s) => Math.max(room(s) / wide, room(s) && 2 * Math.max(...cs.filter((c) => c.side === s).map((c) => c.r))), spread = [-1, 0, 1].map((s) => Math.min(1, (thick(s) / wide) ** 2));
  for (const c of cs) { c.to = (c.side * (thick(0) + thick(c.side))) / 2; const same = cs.filter((o) => o.side === c.side); c.u = c.to; c.v = ((same.indexOf(c) * 0.6180339887 + 0.5) % 1 - 0.5) * wide * Math.min(1, same.length - 1); }
  for (let k = 0; k < 420; k++) {
    if (k < 340) for (const c of cs) { c.u += (c.to - c.u) * 0.05; c.v -= c.v * 0.05 * spread[c.side + 1]; }
    for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) { const a = cs[i], b = cs[j], x = b.u - a.u || 1e-3, y = b.v - a.v, d = Math.hypot(x, y), over = (a.r + b.r - d) / 2; if (over > 0) { a.u -= (x / d) * over; a.v -= (y / d) * over; b.u += (x / d) * over; b.v += (y / d) * over; } }
  }
  for (const c of cs) { c.x = flat ? c.u : c.v; c.y = flat ? c.v : c.u; }
  const x0 = Math.min(...cs.map((c) => c.x - c.r)), x1 = Math.max(...cs.map((c) => c.x + c.r)), y0 = Math.min(...cs.map((c) => c.y - c.r)), y1 = Math.max(...cs.map((c) => c.y + c.r)), k = Math.min(box.w / (x1 - x0), box.h / (y1 - y0)), ox = box.x + (box.w - (x1 - x0) * k) / 2, oy = box.y + (box.h - (y1 - y0) * k) / 2;
  const dots = L.share(n, balls.map((b) => b.v)), out = { x: f32(n), y: f32(n), hot: f32(n), who: f32(n), ox: f32(n), oy: f32(n) }, r = Math.min(24, (((cs[0].r - gap) * k) / Math.sqrt(dots[0] || 1)) * 0.74); let j = 0;
  const circles = cs.map((c) => {
    const X = ox + (c.x - x0) * k, Y = oy + (c.y - y0) * k, R = Math.max(1, (c.r - gap) * k), m = dots[c.i], spots = Array.from({ length: m }, (_, q) => { const d = m === 1 ? 0 : (R - r) * Math.sqrt((q + 0.5) / m), a = q * GOLDEN; return [d * Math.cos(a), d * Math.sin(a)]; }).sort((p, q) => (flat ? p[0] - q[0] : p[1] - q[1])), ours = Math.round(m * balls[c.i].part);
    spots.forEach(([x, y], q) => { out.x[j] = X + x; out.y[j] = Y + y; out.hot[j] = q < ours ? 1 : 0; out.who[j] = c.i; out.ox[j] = X; out.oy[j] = Y; j++; }); return { x: X, y: Y, r: R, i: c.i };
  });
  return { ...out, grp: out.who, r, circles, flat };
}

/** A clock on which every hour has a ray for each of the two, side by side. */
export function twoDays(n, box, hours) {
  const p = L.clock(n, box, hours[0].flatMap((v, h) => [v, hours[1][h]]), -1), slot = p.grp; const hot = f32(n), grp = f32(n), ang = f32(n), x = f32(n), y = f32(n);
  for (let i = 0; i < n; i++) { hot[i] = slot[i] % 2 ? 0 : 1; grp[i] = Math.floor(slot[i] / 2); const a = (ang[i] = (p.ang[i] - TAU / 96 + TAU) % TAU) - Math.PI / 2; x[i] = p.cx + p.rad[i] * Math.cos(a); y[i] = p.cy + p.rad[i] * Math.sin(a); }
  return { ...p, hot, grp, ang, x, y };
}

/** A river from one person to the other. Its bands are kinds of calls, as wide on each side as that person's part of them. The dots change color on the way. */
export function fromTo(n, box, kinds) {
  const p = L.river(n, box, { rows: kinds.map((x) => ({ ...x, n: x.p.map((v) => v * 1000) })), rest: [0, 0], lead: [0, 0] }), edge = p.left + p.wide / 2, turn = Float32Array.from({ length: n }, (_, i) => edge + (((i * 0.6180339887) % 1) - 0.5) * p.wide * 0.16), put = (t, i) => { p.put(t, i); t.hot[i] = t.x[i] < t.turn[i] ? 1 : 0; };
  const out = { ...p, turn, put }; for (let i = 0; i < n; i++) put(out, i); return out;
}

/** Two rows of columns on one line: the first one's days stand on it, and the other one's hang from it. */
export function mirror(n, box, bars, best, gap = 26) {
  const [na, nb] = L.share(n, [1, 1]), dots = [L.share(na, bars[0]), L.share(nb, bars[1])], most = Math.max(1, ...dots.flat()), count = bars[0].length, slot = box.w / count, high = dots.map((d) => Math.max(1, ...d)), part = Math.max(0.2, Math.min(0.8, high[0] / (high[0] + high[1]))), up = (box.h - gap) * part, down = box.h - gap - up, line = box.y + up + gap / 2;
  // The line is where both have the room that their biggest day needs.
  let p = Math.min(slot * 0.82, 26); const thick = Math.ceil(Math.sqrt(most / 3)), across = () => Math.max(1, Math.min(thick, Math.floor((slot * 0.82) / p + 1e-6))); while (p > 0.3 && (Math.ceil(high[0] / across()) * p > up || Math.ceil(high[1] / across()) * p > down)) p *= 0.985;
  const cols = across(), x = f32(n), y = f32(n), hot = f32(n), col = f32(n), lvl = f32(n); let j = 0;
  dots.forEach((d, s) => d.forEach((m, c) => { for (let q = 0; q < m; q++, j++) { x[j] = box.x + slot * c + (slot - (cols - 1) * p) / 2 + (q % cols) * p; y[j] = line + (s ? 1 : -1) * (gap / 2 + p / 2 + Math.floor(q / cols) * p); hot[j] = s ? 0 : 1; col[j] = c; lvl[j] = q; } }));
  return { x, y, hot, col, lvl, grp: col, r: Math.max(0.4, p * 0.36), most, bars: count, left: box.x, sky: box.y - 4, slot, hotCol: Math.max(0, best), line, tops: dots[0].map((m) => line - gap / 2 - Math.ceil(m / cols) * p) };
}

/** Puts the comparison together. row is what there is to do with it, and foot says who can see it. */
export function duo(pair, root, { row = [], foot } = {}) {
  const over = new AbortController();
  const { say, two: [a, b], you, names } = pair, all = a.calls + b.calls, { per, n } = dotCount({ calls: all }), ours = Math.round(a.calls / per), { finger, click } = touching(), chapters = [], add = (ch, plan, more) => { chapters.push({ ...ch, plan, ...more }); root.append(ch.node); }, spelled = n >= 250;
  const p = (v) => percent(v, 1), low = names.map(inside), mine = you ? "Yours" : names[0], theirs = you ? "Theirs" : names[1], both = ([x, y]) => (you ? `${p(x)} of yours, ${p(y)} of theirs` : `${p(x)} and ${p(y)}`), sides = you ? ["You", "Them"] : names, key = () => [you ? "Yours are " : `${names[0]} is `, lit(), "."];

  { // How alike
    const ch = chapter("cover", [head("cover", say.alike, "h1"), el("p", {}, say.why), el("div", {}, el("p", {}, you ? "Your dots are the " : `${names[0]} has the `, lit(), you ? " ones." : ` dots, and ${low[1]} the others.`), hint(finger ? "Swipe up to go on. Tap anywhere to change the colors, or hold to gather the dots." : `${click} anywhere to change the colors. Press and hold to gather the dots.`))], !spelled && el("div", { class: "numeral", "aria-hidden": "true" }, `${pair.alike}%`)); ch.node.classList.toggle("brief", !spelled);
    // Both are in every part of the number, in the same mix as the calls.
    add(ch, (box) => { const w = spelled ? L.word(n, box, [`${pair.alike}%`], heavy) : L.disc(n, box); for (let i = 0; i < n; i++) w.hot[i] = i < ours ? 1 : 0; return T.loose(w); }, { move: meet });
  }
  { // Calls
    const ch = chapter("total", [head("total", say.calls), el("p", {}, say.made), el("p", {}, say.agents, say.agents && " ", el("span", { class: "whole" }, key()), wide(` ${per === 1 ? "Every dot is a call." : `Every dot is ${per} calls.`}`)), hint(`${finger ? "Swipe sideways" : "Swipe"} across the logo to spin it until ${you ? "the two of you" : "the two"} come apart.`)]), few = ours * 2 > n ? 0 : 1;
    // The one with fewer dots goes to the rim, where there is less room.
    add(ch, (box) => T.centrifuge({ ...L.emblem(n, box, ours), big: n > 400 ? 1.9 : 1 }, n, box, { out: few, names: few ? [mine, theirs] : [theirs, mine], failed: plural(few ? a.calls : b.calls, "call"), worked: plural(few ? b.calls : a.calls, "call") }));
  }
  { // Servers
    const balls = [...pair.common.map((x) => ({ side: 0, label: x.label, p: x.p })), ...pair.only[0].map((x) => ({ side: -1, label: x.label, p: [x.p, 0] })), ...pair.only[1].map((x) => ({ side: 1, label: x.label, p: [0, x.p] })), ...pair.rest.flatMap((v, i) => (v > 1e-9 ? [{ side: i ? 1 : -1, label: "Other servers", rest: true, p: i ? [0, v] : [v, 0] }] : []))].map((x) => ({ ...x, v: x.p[0] + x.p[1], part: x.p[0] / (x.p[0] + x.p[1]) })).sort((x, y) => y.v - x.v);
    const ch = chapter("servers", [head("servers", say.servers), (say.top || say.first) && el("p", {}, say.top, say.top && say.first && " ", say.first), el("p", {}, `From here on, ${you ? "you each get" : "each gets"} half of the dots.`, wide(" Only well-known servers in each one's top eight are compared, and private ones are never named.")), hint(`Throw the servers at each other, or ${click.toLowerCase()} one.`)]);
    add(ch, (box) => {
      const level = box.w > box.h * 0.85, q = between(n, { ...box, y: box.y + 28, h: box.h - (level ? 28 : 56) }, balls), plates = {}, at = (x, y) => { const c = q.circles.find((o) => Math.hypot(o.x - x, o.y - y) < o.r + 5), o = c && balls[c.i]; return c ? { g: c.i, x: c.x, y: c.y - c.r - 18, text: [o.label, o.side ? `${p(o.v)} of ${you ? (o.side < 0 ? "yours" : "theirs") : `${low[o.side < 0 ? 0 : 1]}'s`}` : both(o.p)] } : null; };
      for (const c of q.circles) { const t = balls[c.i].label, lines = [[t], halves(t)].find((l) => Math.max(...l.map((w) => w.length)) * (box.w < 520 ? 7 : 8.4) + 18 < c.r * (balls[c.i].side ? 2 : 2.8)); if (lines && c.r > 14) plates[c.i] = mark(ch, c.x, c.y, "plate", lines.flatMap((w, i) => (i ? [el("br"), w] : [w]))); }
      sides.forEach((t, i) => { const m = mark(ch, q.flat ? (i ? box.x + box.w : box.x) : box.x, i && !q.flat ? box.y + box.h - 10 : box.y + 10, "", t); if (q.flat && i) m.style.transform = "translate(-100%, 0)"; });
      return T.balls({ ...q, at }, n, { plates, open: (g, kit) => { const c = q.circles.find((o) => o.i === g); kit?.point(at(c.x, c.y)); }, walls: () => ({ x: 0, y: 0, w: innerWidth, h: ch.node.offsetHeight }) });
    });
  }
  if (pair.hours) { // Clock
    const [h1, h2] = pair.hours, ch = chapter("clock", [head("clock", say.hours), el("p", {}, `${p(pair.same.hours)} of ${you ? "your" : "the"} hours overlap, each in local time. `, el("span", { class: "whole" }, key())), say.night && el("p", {}, say.night), hint("Drag it around to hear both days.")]), text = (g) => [`${hour(g)} to ${hour((g + 1) % 24)}`, both([h1[g], h2[g]])];
    add(ch, (box) => {
      const q = twoDays(n, { ...box, y: box.y + 14, h: box.h - 14 }, pair.hours), ticks = [[0, "12 am"], [6, "6 am"], [12, "12 pm"], [18, "6 pm"]].map(([h, t]) => { const r = (h / 24) * TAU - Math.PI / 2; return { h, node: mark(ch, q.cx + Math.cos(r) * q.r0 * 0.66, q.cy + Math.sin(r) * q.r0 * 0.72, "tick", t) }; }); mark(ch, q.cx, q.cy - q.R - 11, "comb");
      const box1 = T.musicBox(q, n, { hours: h1.map((v, i) => v + h2[i]), ticks, text });
      return { ...box1, at: (x, y) => { const r = Math.hypot(x - q.cx, y - q.cy); if (r > q.R + 10 || r < q.r0 * 0.3) return null; const g = box1.hourAt(x, y); return { g, x: q.cx, y: q.cy, text: text(g) }; } };
    });
  }
  { // Kinds of calls
    const ch = chapter("river", [head("river", say.kinds), el("div", {}, el("p", {}, `It runs from ${you ? "you" : low[0]} on the left to ${you ? "them" : low[1]} on the right. Each band is a kind of call, as wide as its part of the calls.`))]);
    add(ch, (box) => {
      const inner = { ...box, y: box.y + 8, h: box.h - 46 }, q = fromTo(n, inner, pair.kinds), x1 = q.left + q.wide, small = q.wide < 520, spot = (g, x) => (q.deep(g, 0, x) + q.deep(g, 1, x)) / 2, thick = (g, x) => q.deep(g, 1, x) - q.deep(g, 0, x);
      sides.forEach((t, i) => { const m = mark(ch, i ? x1 - 16 : q.left + 16, box.y + box.h - 16, "", t); m.style.transform = `translate(${i ? "-100%" : "0"}, -50%)`; });
      q.bands.forEach((o, g) => { const least = small ? 22 : 26, name = KINDS[o.k]; [0, 1].forEach((i) => { const x = i ? x1 - 14 : q.left + 14; if (thick(g, x) < least) return; const wider = o.p[i] >= o.p[1 - i] || thick(g, i ? q.left + 14 : x1 - 14) < least, m = mark(ch, x, spot(g, x), "plate", wider ? `${name} ` : "", el("b", {}, p(o.p[i]))); m.style.transform = `translate(${i ? "-100%" : "0"}, -50%)`; }); });
      return T.currents({ ...q, at: (x, y) => { const g = q.bandAt(x, y); return g < 0 ? null : { g, x: Math.max(130, Math.min(x1 - 130, x)), y: q.deep(g, 0, x) - 22, text: [KINDS[q.bands[g].k], both(q.bands[g].p)] }; } }, n);
    });
  }
  if (pair.days) { // Days
    const { from, rows, best } = pair.days, daily = rows[0].length <= 120, size = daily ? 1 : 7, unit = daily ? "day" : "week", bars = rows.map((r) => { const o = Array(Math.ceil(r.length / size)).fill(0); r.forEach((v, i) => (o[Math.floor(i / size)] += v)); return o; }), day = (i) => date(new Date(Math.min(from + (rows[0].length - 1) * DAY, from + i * DAY)).toISOString().slice(0, 10)), hot = best ? Math.floor(best.i / size) : -1;
    const calls = (g, to = g) => { const [x, y] = bars.map((r) => r.slice(g, to + 1).reduce((u, v) => u + v, 0)); return you ? `${num(x)} of yours, ${num(y)} of theirs` : `${num(x)} and ${num(y)} calls`; };
    const ch = chapter("year", [head("year", say.days), el("div", {}, el("p", {}, `${say.best ? `${say.best} ` : ""}${you ? "Your" : `${names[0]}'s`} ${unit}s stand on the line, and ${you ? "theirs" : `${low[1]}'s`} hang from it.`), hint(`${click} a ${unit} to play both from there. Drag across to add up a stretch.`, "calm"))]);
    add(ch, (box) => {
      const inner = { ...box, y: box.y + 26, h: box.h - 34 }, q = mirror(n, inner, bars, hot), at = (t) => box.x + ((t - from) / DAY / size) * q.slot; let free = -1;
      for (let t = from; t < from + rows[0].length * DAY; t += DAY) { const d = new Date(t), k = d.getUTCDate(), start = t === from; if (!start && k !== 1 && !(rows[0].length <= 45 && k % 7 === 1 && k < 29)) continue; const x = start ? Math.max(at(t), box.x + 24) : at(t); if (x < free || x > box.x + box.w - 24) continue; free = x + 62; mark(ch, x, q.line, "month middle keep", start || k !== 1 ? `${k} ${MONTH[d.getUTCMonth()]}` : MONTH[d.getUTCMonth()]); }
      if (best) mark(ch, Math.max(box.x + 40, Math.min(box.x + box.w - 40, box.x + (hot + 0.5) * q.slot)), q.tops[hot] - 16, "plate flag", date(best.d));
      const under = (x, y) => { const g = Math.floor((x - box.x) / q.slot); return y < inner.y || g < 0 || g >= q.bars ? null : { g, x: box.x + (g + 0.5) * q.slot, y: q.tops[g] - 18, text: [`${daily ? "" : "Week of "}${day(g * size)}`, calls(g)] }; };
      return T.calendar({ ...q, at: under }, bars[0].map((v, i) => v / a.calls + bars[1][i] / b.calls), { one: (g) => under(box.x + (g + 0.5) * q.slot, inner.y + 1), monthOf: (g) => new Date(from + g * size * DAY).getUTCMonth(), stretch: (g, to) => { const x = day(g * size), y = day((to + 1) * size - 1); return { x: box.x + ((g + to + 1) / 2) * q.slot, y: Math.max(inner.y - 6, Math.min(...q.tops.slice(g, to + 1)) - 18), text: [x === y ? x : `${x} to ${y}`, calls(g, to)] }; } });
    });
  }
  { // Card
    const nums = cardNumbers(pair), card = el("div", { class: "card", role: "button", tabindex: "0", "aria-label": `Card: ${pair.alike}% alike, ${say.names}. ${nums.map((x) => x.join(" ")).join(", ")}. Press to change its colors.` }, el("div", { class: "card-ground" }), el("div", { class: "card-top" }, el("span", {}, "MCP Wrapped")), el("div", { class: "card-disc" }), el("div", { class: "card-text" }, el("strong", {}, `${pair.alike}% alike`), el("p", {}, say.names), el("div", { class: "card-nums" }, nums.map(([x, y]) => el("span", {}, el("b", {}, x), y))))), skins = wardrobe(card);
    const save = el("button", { type: "button", onclick: async () => { const c = document.createElement("canvas"); c.width = 1080; c.height = 1350; await drawPair(c.getContext("2d"), pair, { n, hot: ours }, skins.colors()); c.toBlob((o) => { const l = el("a", { href: URL.createObjectURL(o), download: "mcp-wrapped-compared.png" }); l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 4000); }, "image/png"); } }, "Save");
    const ch = chapter("card", [head("card", you ? "Save it or send it" : "Save it"), foot && el("p", {}, foot), el("div", { class: "row" }, save, row), hint(`${click} the card to change its colors.`, "calm")], card); ch.node.classList.add("last");
    add({ ...ch, colors: skins.worn, stage: card.querySelector(".card-disc") }, (box) => ({ ...L.emblem(n, box, ours), toy: skins.toy }), { play: opening(ch, card) });
  }
  return closing(run(chapters, n, root, undefined, over.signal, { stories: true, alone: true }), chapters, over);
}
