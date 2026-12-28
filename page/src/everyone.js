// One page compared with all shared pages, as chapters of their own. The lit dots are always yours.
import * as L from "./layouts.js";
import * as T from "./toys.js";
import { meet } from "./moves.js";
import { chapter, closing, el, halves, head, heavy, hint, lit, mark, run, touching, wide } from "./app.js";
import { num, percent } from "./story.js";

/** The dots stand for people here, not for calls, so there are as many for everybody. */
const DOTS = 7000;

/** A band for each row, filled from the left as far as its part. */
export function bands(n, box, parts) {
  const out = { x: new Float32Array(n), y: new Float32Array(n), hot: new Float32Array(n), grp: new Float32Array(n) }, high = box.h / parts.length, room = 30, deep = Math.max(8, high - room - 10), counts = L.share(n, parts.map(() => 1)), rows = []; let j = 0, r = 9;
  parts.forEach((part, g) => {
    const m = counts[g], step = Math.min(Math.sqrt((box.w * deep) / Math.max(1, m)), deep), lines = Math.max(1, Math.floor(deep / step)), cols = Math.ceil(m / lines), dx = box.w / cols, dy = deep / lines, y = box.y + high * g + room; r = Math.min(r, dx * 0.4, dy * 0.4);
    for (let i = 0; i < m; i++, j++) { const c = Math.floor(i / lines); out.x[j] = box.x + (c + 0.5) * dx; out.y[j] = y + ((i % lines) + 0.5) * dy; out.hot[j] = (c + 0.5) / cols < part ? 1 : 0; out.grp[j] = g; }
    rows.push({ y, h: deep, x: box.x + box.w * part });
  });
  return { ...out, r: Math.max(0.45, r), rows, at: (x, y) => { const g = rows.findIndex((o) => y > o.y - room && y < o.y + o.h + 6); return x < box.x || x > box.x + box.w ? -1 : g; } };
}

export function everyone(c, root, { row = [], foot } = {}) {
  const n = DOTS, { finger, click } = touching(), over = new AbortController(), chapters = [], add = (ch, plan, more) => { chapters.push({ ...ch, plan, ...more }); root.append(ch.node); }, spelled = Boolean(c.big), last = (id) => id === (c.servers.length ? "servers" : "total") && [foot && el("p", {}, foot), row.length > 0 && el("div", { class: "row" }, row)];
  { // The best of it
    const ch = chapter("cover", [head("cover", c.say.top, "h1"), el("p", {}, c.say.who), el("div", {}, el("p", {}, c.say.usual), hint(finger ? "Swipe up to go on. Tap anywhere to change the colors, or hold to gather the dots." : `${click} anywhere to change the colors. Press and hold to gather the dots.`))]);
    const lights = Math.round((n * c.best.r) / 100); add(ch, (box) => { const w = spelled ? L.word(n, box, [c.big], heavy) : L.disc(n, box); for (let i = 0; i < n; i++) w.hot[i] = i < lights ? 1 : 0; return T.loose(w); }, { move: meet });
  }
  { // How much
    const ch = chapter("total", [head("total", "You and everyone else"), el("p", {}, "Each band is everyone, from the least to the most. The ", lit(), " part is the people who have less than you."), el("div", {}, c.say.type && el("p", {}, c.say.type), last("total"))]);
    add(ch, (box) => {
      // The corner with the arrow stays free.
      const small = box.w < 520; box = { ...box, w: box.w - (small ? 0 : 64), h: box.h - (small ? 42 : 0) }; const q = bands(n, box, c.rows.map((x) => x.r / 100)); q.rows.forEach((o, g) => { const x = c.rows[g], m = mark(ch, box.x, o.y - 15, "", el("b", {}, num(x.v)), ` ${x.what}`), u = mark(ch, box.x + box.w, o.y - 15, "", `Usual: ${num(x.usual)}`); m.style.transform = "translate(0, -50%)"; u.style.transform = "translate(-100%, -50%)"; });
      return T.loose({ ...q, at: (x, y) => { const g = q.at(x, y); if (g < 0) return null; const t = c.rows[g].text; return { g, x: Math.max(box.x + 150, Math.min(box.x + box.w - 150, q.rows[g].x)), y: q.rows[g].y + q.rows[g].h / 2, text: [t] }; } });
    }, { move: meet });
  }
  if (c.servers.length) { // Servers
    const ch = chapter("servers", [head("servers", c.say.servers), el("p", {}, c.say.common, wide(" The bigger a ball, the more people have it there.")), el("div", {}, el("p", {}, "The ", lit(), " ones are in your top eight too."), last("servers"), hint(`Throw the servers at each other, or ${click.toLowerCase()} one.`))]);
    add(ch, (box) => {
      const p = L.clusters(n, box, c.servers.map((x) => x.n)), plates = {}, at = (x, y) => { const o = p.circles.find((o) => Math.hypot(o.x - x, o.y - y) < o.r + 5); return o ? { g: o.i, x: o.x, y: o.y - o.r - 18, text: [c.servers[o.i].label, `${percent(c.servers[o.i].p, 1)} of people`] } : null; }; for (let i = 0; i < n; i++) p.hot[i] = c.servers[p.who[i]].mine ? 1 : 0;
      for (const o of p.circles) { const t = c.servers[o.i].label, lines = [[t], halves(t)].find((l) => Math.max(...l.map((w) => w.length)) * (box.w < 520 ? 7 : 8.4) + 18 < o.r * 2); if (lines && o.r > 14) plates[o.i] = mark(ch, o.x, o.y, "plate", lines.flatMap((w, i) => (i ? [el("br"), w] : [w]))); }
      return T.balls({ ...p, at }, n, { plates, open: (g, kit) => { const o = p.circles.find((o) => o.i === g); kit?.point(at(o.x, o.y)); }, walls: () => ({ x: 0, y: 0, w: innerWidth, h: ch.node.offsetHeight }) });
    });
  }
  return closing(run(chapters, n, root, undefined, over.signal, { stories: true, alone: true }), chapters, over);
}
