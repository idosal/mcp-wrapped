// Reads history files a line at a time, without holding a whole file in memory.
import { openSync, readSync, readFileSync, closeSync, fstatSync, createReadStream } from "node:fs";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { compose } from "node:stream";
import * as zlib from "node:zlib";

export const b = (s) => Buffer.from(s);
export const NL = 10;
const CHUNK = 8 << 20;

/**
 * A text to look for in a line. A quotation mark is on every line many times, and a search that starts with one stops at each. So
 * a short piece that starts with a rarer letter is looked for first, and the whole text only where that is found.
 */
export const text = (whole, piece) => { const x = b(whole), y = b(piece); return (line) => line.includes(y) && line.includes(x); };

// Most files are small, and a new buffer for each would cost more than reading them. A file read while another one still is gets its own.
let spare = null;
/** Calls onChunk(buffer, end) with whole lines only: buffer[0..end) ends just after a newline. The buffer is used again, so nothing may keep a part of it. */
export function eachChunk(path, onChunk) {
  const fd = openSync(path, "r"); let buf;
  try {
    buf = spare ?? Buffer.allocUnsafe(CHUNK); spare = null; let have = 0, pos = 0;
    const size = fstatSync(fd).size;
    while (true) {
      if (have === buf.length) { const bigger = Buffer.allocUnsafe(buf.length * 2); buf.copy(bigger, 0, 0, have); buf = bigger; }
      const n = pos < size ? readSync(fd, buf, have, buf.length - have, pos) : 0;
      pos += n;
      const from = have; have += n;
      if (n === 0) { if (have) onChunk(buf, have); return; }
      const nl = buf.subarray(from, have).lastIndexOf(NL);
      if (nl < 0) continue;
      const end = from + nl + 1;
      onChunk(buf, end);
      buf.copy(buf, 0, end, have); have -= end;
    }
  } finally { if (buf) spare = buf; closeSync(fd); }
}
/** The contents of a file compressed with Zstandard, in pieces. Node opens those from version 22.15; before that it takes the zstd command. */
async function* unpacked(path, size) {
  if (zlib.zstdDecompressSync && size < 8e6) { let all; try { all = zlib.zstdDecompressSync(readFileSync(path), { maxOutputLength: 1 << 28 }); } catch (e) { if (e.code !== "ERR_BUFFER_TOO_LARGE") throw e; } if (all) return yield all; }
  if (zlib.createZstdDecompress) return yield* compose(createReadStream(path, { highWaterMark: 1 << 20 }), zlib.createZstdDecompress({ chunkSize: PIECE }));
  const p = spawn("zstd", ["-dcq", "--", path], { stdio: ["ignore", "pipe", "ignore"] }), closed = once(p, "close"); closed.catch(() => {});
  yield* p.stdout; if ((await closed)[0] !== 0) throw new Error("zstd could not read the file");
}
const PIECE = 1 << 20;

/**
 * Reads a file line by line, compressed or not. want(head) gets the first bytes of each line as text, and only the lines it
 * says yes to are put together and given to onLine(line, head). The rest are skipped without a copy. onLine can return false to stop.
 */
export async function eachLine(path, size, bytes, want, onLine) {
  if (!path.endsWith(".zst")) return eachChunk(path, (buf, end) => eachHead(buf, end, bytes, (start, stop, head) => { if (want(head)) onLine(buf.subarray(start, stop), head); }));
  let parts = [], have = 0, head = null, take = false;
  const finish = () => { const l = take && (parts.length === 1 ? parts[0] : Buffer.concat(parts)), h = head; parts = []; have = 0; head = null; take = false; return !l || onLine(l, h) !== false; };
  const decide = () => { const l = parts.length === 1 ? parts[0] : Buffer.concat(parts); head = l.latin1Slice(0, Math.min(l.length, bytes)); take = Boolean(want(head)); if (!take) parts = []; };
  for await (const c of unpacked(path, size)) {
    for (let i = 0; i < c.length; ) {
      const nl = c.indexOf(NL, i), stop = nl < 0 ? c.length : nl;
      if (stop > i && (head === null || take)) { parts.push(c.subarray(i, stop)); have += stop - i; }
      if (head === null && have && (nl >= 0 || have >= bytes)) decide();
      if (nl >= 0 && !finish()) return;
      i = stop + 1;
    }
  }
  if (have) { if (head === null) decide(); finish(); }
}
/** Calls onLine(lineBuffer, offsetOfNeedle) once per line that contains the needle. */
export function eachHit(buf, end, needle, onLine) {
  const region = buf.subarray(0, end);
  let i = 0;
  while ((i = region.indexOf(needle, i)) >= 0) {
    const start = region.lastIndexOf(NL, i) + 1;
    let stop = region.indexOf(NL, i); if (stop < 0) stop = end;
    onLine(region.subarray(start, stop), i - start);
    i = stop + 1;
  }
}
/** Calls onLine(start, stop, head) for every line. head is the line's first bytes as text, enough to tell what kind of line it is without searching the rest. */
export function eachHead(buf, end, size, onLine) {
  for (let i = 0; i < end; ) { let stop = buf.indexOf(NL, i); if (stop < 0 || stop > end) stop = end; if (stop > i) onLine(i, stop, buf.latin1Slice(i, Math.min(stop, i + size))); i = stop + 1; }
}
/** Calls onRow(object) for every line that is valid JSON. */
export const eachRow = (path, onRow) => eachChunk(path, (buf, end) => { for (let i = 0; i < end; ) { let stop = buf.indexOf(NL, i); if (stop < 0 || stop > end) stop = end; const d = stop > i && parse(buf.subarray(i, stop)); if (d) onRow(d); i = stop + 1; } });
export const parse = (line) => { try { return JSON.parse(line.toString("utf8")); } catch { return null; } };
