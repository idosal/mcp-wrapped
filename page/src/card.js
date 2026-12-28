// The picture people save: the same card as the last chapter, drawn at 1080 by 1350.
import { COLORS, badge, dotCount, num, period } from "./story.js";
import { cardNumbers } from "./pairing.js";
import { emblem } from "./layouts.js";
const face = (w, size, stretch = "") => `${stretch} ${w} ${size}px "Mona Sans", sans-serif`;

function wrap(g, text, width) { const out = []; let line = ""; for (const w of text.split(" ")) { const t = line ? `${line} ${w}` : w; if (g.measureText(t).width > width && line) { out.push(line); line = w; } else line = t; } return [...out, line]; }

export function drawCard(g, s, type, c = COLORS.cover) {
  const { per, n } = dotCount(s); return draw(g, c, { n, hot: Math.round(s.servers[0].n / per), stamp: period(s).stamp, badge: badge(s, type), name: type.name, why: type.why, cols: [[num(s.calls), s.calls === 1 ? "call" : "calls"], [num(s.serverCount), s.serverCount === 1 ? "server" : "servers"], [num(s.activeDays), s.activeDays === 1 ? "day" : "days"]] });
}
/** The card for two: the dots are both people's calls. */
export function drawPair(g, pair, { n, hot }, c = COLORS.cover) { return draw(g, c, { n, hot, stamp: "MCP Wrapped", name: `${pair.alike}% alike`, why: pair.say.names, cols: cardNumbers(pair) }); }

async function draw(g, c, { n, hot, stamp, badge, name, why, cols }) {
  const W = 1080, H = 1350, P = 72; await document.fonts.ready;
  g.fillStyle = c.ground; g.fillRect(0, 0, W, H);
  const d = emblem(n, { x: P, y: 142, w: W - P * 2, h: 690 }, hot);
  for (const hot of [0, 1]) { g.fillStyle = hot ? c.hot : c.dot; g.beginPath(); for (let i = 0; i < (d.beads ?? n); i++) if (d.hot[i] === hot && d.s?.[i] !== 0) { const r = d.r * (d.s?.[i] ?? 1); g.moveTo(d.x[i] + r, d.y[i]); g.arc(d.x[i], d.y[i], r, 0, 6.2832); } g.fill(); }
  g.fillStyle = c.text; g.textBaseline = "alphabetic";
  g.font = face(700, 40); g.fillText(stamp, P, 104); if (badge) { g.textAlign = "right"; g.fillText(badge, W - P, 104); g.textAlign = "left"; }
  let size = 150; do { g.font = face(900, size, "expanded"); size -= 2; } while (g.measureText(name).width > W - P * 2);
  g.fillText(name, P - 4, 966);
  g.font = face(500, 38); wrap(g, why, W - P * 2).slice(0, 2).forEach((l, i) => g.fillText(l, P, 1032 + i * 48));
  let x = P; for (const [a, b] of cols) { g.font = face(800, 84); g.fillText(a, x - 3, 1222); const w = g.measureText(a).width; g.font = face(500, 38); g.fillText(b, x, 1276); x += Math.max(w, g.measureText(b).width) + 64; }
}
