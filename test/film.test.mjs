import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { forFilm } from "../page/src/app.js";
import { beats, cuts, tune } from "../page/src/film.js";
import { mp4 } from "../page/src/mp4.js";
import { sample } from "../page/src/sample.js";
import { makeHome } from "./home.mjs";

/** The boxes of an MP4 file, as [type, from, to] with those inside them. */
const INSIDE = new Set(["moov", "trak", "mdia", "minf", "stbl", "edts", "dinf"]);
const boxes = (b, from = 0, to = b.length) => { const out = []; for (let at = from; at < to; ) { const size = b.readUInt32BE(at), type = b.toString("latin1", at + 4, at + 8); assert.ok(size >= 8 && at + size <= to, `${type} fits`); out.push({ type, at: at + 8, end: at + size, in: INSIDE.has(type) ? boxes(b, at + 8, at + size) : [] }); at += size; } return out; };
const find = (list, ...path) => path.reduce((l, t) => l.flatMap((x) => (x.type === t ? (x.in.length ? x.in : [x]) : [])), list);

test("the file says where every picture and every piece of sound is", async () => {
  const some = (n, size, dur, from) => Array.from({ length: n }, (_, i) => ({ data: new Uint8Array(size + (i % 3)).fill(from + i), dur, at: i * dur, key: i % 30 === 0 }));
  const video = { kind: "video", scale: 15360, width: 1080, height: 1920, config: Uint8Array.of(1, 100, 0, 40), samples: some(45, 50, 512, 1) }, audio = { kind: "audio", scale: 48000, rate: 48000, channels: 2, config: Uint8Array.of(0x11, 0x90), samples: some(71, 9, 1024, 100) };
  const blob = mp4([video, audio]), b = Buffer.from(await blob.arrayBuffer()), top = boxes(b); assert.equal(blob.type, "video/mp4"); assert.deepEqual(top.map((x) => x.type), ["ftyp", "moov", "mdat"]);
  const traks = top[1].in.filter((x) => x.type === "trak"); assert.equal(traks.length, 2);
  traks.forEach((t, k) => {
    const track = [video, audio][k], stbl = find([t], "trak", "mdia", "minf", "stbl"), at = (n) => stbl.find((x) => x.type === n)?.at, u = (o) => b.readUInt32BE(o), rows = (n, w) => Array.from({ length: u(at(n) + 4) }, (_, i) => Array.from({ length: w }, (_, j) => u(at(n) + 8 + (i * w + j) * 4)));
    assert.deepEqual(rows("stts", 2), [[track.samples.length, track.samples[0].dur]]); assert.equal(at("ctts"), undefined); assert.equal(u(at("stsz") + 8), track.samples.length);
    const sizes = track.samples.map((_, i) => u(at("stsz") + 12 + i * 4)), places = rows("stco", 1).flat(), plan = rows("stsc", 3); let s = 0;
    places.forEach((place, c) => { let o = place; const many = plan.filter((r) => r[0] <= c + 1).at(-1)[1]; for (let i = 0; i < many; i++, s++) { assert.deepEqual(new Uint8Array(b.subarray(o, o + sizes[s])), track.samples[s].data); assert.ok(o >= top[2].at && o + sizes[s] <= top[2].end); o += sizes[s]; } });
    assert.equal(s, track.samples.length); if (!k) assert.deepEqual(rows("stss", 1).flat(), [1, 31]);
  });
  const color = b.indexOf("colrnclx"); assert.deepEqual([...b.subarray(color + 8, color + 15)], [0, 1, 0, 13, 0, 1, 0]);
});
test("pictures that were put in another order keep their time", async () => {
  const s = [0, 1024, 512, 1536].map((at, i) => ({ data: Uint8Array.of(i), dur: 512, at, key: !i })), b = Buffer.from(await mp4([{ kind: "video", scale: 15360, width: 2, height: 2, config: Uint8Array.of(1), samples: s }]).arrayBuffer()), t = boxes(b)[1].in.find((x) => x.type === "trak"), c = find([t], "trak", "mdia", "minf", "stbl").find((x) => x.type === "ctts");
  assert.ok(c && t.in.some((x) => x.type === "edts")); const shift = []; for (let i = 0; i < b.readUInt32BE(c.at + 4); i++) for (let k = 0; k < b.readUInt32BE(c.at + 8 + i * 8); k++) shift.push(b.readUInt32BE(c.at + 12 + i * 8)); assert.deepEqual(shift.map((v, i) => i * 512 + v - 512), [0, 1024, 512, 1536]);
});
test("every chapter gets its time, and the last one the most", () => {
  for (const n of [1, 2, 8, 11]) { const c = cuts(n); assert.equal(c.length, n); assert.equal(c[0], 0); assert.ok(c.every((x, i) => !i || x - c[i - 1] >= 6)); if (n > 1) assert.ok(beats(n) - c.at(-1) >= 9); }
});
test("the tune follows the days", () => {
  const t = tune([...Array(10).fill(0), ...Array(10).fill(3), ...Array(10).fill(30)], 6); assert.equal(t.length, 6); assert.deepEqual(t.slice(0, 2), [null, null]); assert.ok(t[2] < t[5]); assert.deepEqual(tune([0, 0], 2), [null, null]); assert.equal(tune([5], 4).filter((x) => x != null).length, 1);
});
test("a video has no private server, project or title in it", () => {
  const home = makeHome(), out = join(home, "p.html"); test.after(() => rmSync(home, { recursive: true, force: true }));
  const r = spawnSync(process.execPath, [fileURLToPath(new URL("../plugin/scripts/cli.mjs", import.meta.url)), "--year", "2026", "--no-open", "--out", out], { encoding: "utf8", env: { ...process.env, HOME: home, USERPROFILE: home, APPDATA: join(home, "AppData/Roaming"), CLAUDE_CONFIG_DIR: "", CODEX_HOME: "" } }); assert.equal(r.status, 0, r.stderr);
  const data = JSON.parse(readFileSync(out, "utf8").match(/type="application\/json">(.*?)<\/script>/s)[1]); data.local.maker = { list: [{ title: "SECRET-TITLE", repo: "SECRET-REPO" }] };
  const own = data.local.servers.filter((x, i) => !data.share.servers[i]?.s).map((x) => x.label); assert.ok(own.length); data.local.race = { by: "month", steps: ["2026-03"], lead: [0], rest: [0], others: 0, rows: data.local.servers.map((x) => ({ label: x.label, n: [x.n] })) };
  const made = forFilm(data), text = JSON.stringify(made); assert.doesNotMatch(text, /SECRET/); for (const label of own) assert.ok(!text.includes(JSON.stringify(label)), label);
  assert.deepEqual(Object.keys(made).sort(), ["apps", "longest", "mine", "mode", "race", "share"]); const names = made.race.rows.map((x) => x.label); assert.equal(new Set(names).size, names.length); assert.ok(names.includes("GitHub") && names.some((x) => /^Private server/.test(x)));
});
test("a shared page makes one from what was shared", () => { const share = sample(2026), made = forFilm({ mode: "shared", share }); assert.equal(made.mine, false); assert.deepEqual(made.share, share); assert.equal(made.race, undefined); });
