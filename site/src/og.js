// The preview picture for a shared link, as SVG. 1200 by 630.
import { COLORS, archetype, num, period, plural } from "../../page/src/story.js";
import { cardNumbers, inside } from "../../page/src/pairing.js";
import { PARTICLES, emblem } from "../../page/src/layouts.js";
const esc = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

function dots(n, cx, cy, R, hot) {
  const d = emblem(n, { x: cx - R, y: cy - R, w: R * 2, h: R * 2 }, hot), a = ["", ""];
  for (let i = 0; i < (d.beads ?? n); i++) { const r = d.r * (d.s?.[i] ?? 1); if (!r) continue; a[d.hot[i]] += `M${(d.x[i] - r).toFixed(1)} ${d.y[i].toFixed(1)}a${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(2 * r).toFixed(2)} 0a${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(-2 * r).toFixed(2)} 0`; }
  return a;
}
const frame = (body, [ink, hot]) => { const c = COLORS.cover; return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630"><rect width="1200" height="630" fill="${c.ground}"/><path d="${ink}" fill="${c.dot}"/><path d="${hot}" fill="${c.hot}"/><g fill="${c.text}">${body}</g></svg>`; };
const words = (x, y, size, text, family = "Wrapped Medium") => `<text x="${x}" y="${y}" font-family="${family}" font-size="${size}">${esc(text)}</text>`;

export function shareSvg(s) {
  const t = archetype(s), n = Math.max(1, Math.min(PARTICLES, s.calls)), size = Math.min(84, 880 / t.name.length);
  return frame(words(64, 104, 34, period(s).whole ? `A ${s.year} in MCP` : period(s).dates) + words(60, 300, size, t.name, "Wrapped Black") + words(64, 430, 58, num(s.calls), "Wrapped Black") + words(64, 476, 30, s.calls === 1 ? "call" : "calls") + words(64, 560, 30, `${plural(s.serverCount, "server")}, ${plural(s.activeDays, "day")}`),
    dots(n, 900, 315, 250, Math.round((n * s.servers[0].n) / s.calls)));
}
/** Two pages compared: the dots of the first are the lit ones. */
export function pairSvg(pair) {
  const [a, b] = pair.two, n = Math.max(1, Math.min(PARTICLES, a.calls + b.calls)), [u, v] = pair.names, size = Math.min(44, 900 / Math.max(u.length, v.length)), nums = cardNumbers(pair).map((x) => x.join(" ")).join(", ");
  return frame(words(64, 104, 34, "MCP Wrapped") + words(58, 270, 150, `${pair.alike}%`, "Wrapped Black") + words(62, 340, 58, "alike", "Wrapped Black") + words(64, 440, size, u) + words(64, 440 + size * 1.25, size, `and ${inside(v)}`) + words(64, 566, 28, nums), dots(n, 900, 315, 250, Math.round((n * a.calls) / (a.calls + b.calls))));
}
export function siteSvg() {
  return frame(words(60, 270, 88, "MCP", "Wrapped Black") + words(60, 360, 88, "Wrapped", "Wrapped Black") + words(64, 430, 34, "Your year in MCP,") + words(64, 474, 34, "made on your own computer"), dots(PARTICLES, 900, 315, 250, 343));
}
