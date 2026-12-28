// Puts encoded pictures and sound into an MP4 file. The index comes first, so that a player can start before it has all of it.
const text = new TextEncoder(), HEAD = 1000;
const cat = (...parts) => { const all = parts.flat(Infinity).map((p) => (typeof p === "number" ? Uint8Array.of(p) : p)), out = new Uint8Array(all.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of all) { out.set(p, at); at += p.length; } return out; };
const u16 = (v) => Uint8Array.of((v >> 8) & 255, v & 255), u32 = (v) => Uint8Array.of((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255), zero = (n) => new Uint8Array(n);
const box = (type, ...body) => { const b = cat(body); return cat(u32(b.length + 8), text.encode(type), b); }, full = (type, flags, ...body) => box(type, u32(flags), body);
const MATRIX = cat([0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000].map(u32));
/** The same value many times over is written once, with how often it comes. */
const runs = (list) => list.reduce((out, v) => { const last = out.at(-1); if (last?.[1] === v) last[0]++; else out.push([1, v]); return out; }, []);
const table = (type, rows) => full(type, 0, u32(rows.length), rows.map((r) => r.map(u32)));

// Encoders write the narrow range of a TV, also those that say otherwise. When one says nothing about its colors, they are those of HD.
const avc1 = ({ width, height, config, color }) => box("avc1", zero(6), u16(1), zero(16), u16(width), u16(height), u32(0x480000), u32(0x480000), u32(0), u16(1), zero(32), u16(24), u16(0xffff), box("avcC", config), box("colr", text.encode("nclx"), u16(color?.primaries === "smpte170m" ? 6 : 1), u16(color?.transfer === "smpte170m" ? 6 : color?.transfer === "bt709" ? 1 : 13), u16(color?.matrix === "smpte170m" ? 6 : 1), 0));
const tag = (id, ...body) => { const b = cat(body); return cat(id, 0x80, 0x80, 0x80, b.length, b); };
const mp4a = ({ rate, channels, config }) => box("mp4a", zero(6), u16(1), zero(8), u16(channels), u16(16), zero(4), u16(rate), u16(0), full("esds", 0, tag(3, u16(0), 0, tag(4, 0x40, 0x15, zero(3), u32(0), u32(0), tag(5, config)), tag(6, 2))));

/** tracks: [{ kind: "video" | "audio", scale, samples: [{ data, dur, at, key }], … }], with dur and at in units of scale, and the samples in the order they were encoded in. */
export function mp4(tracks) {
  for (const t of tracks) {
    let clock = 0; t.late = 0; for (const s of t.samples) { s.dts = clock; clock += s.dur; t.late = Math.max(t.late, s.dts - s.at); } t.long = clock;
    // About half a second of samples that lie next to each other in the file.
    t.chunks = []; let c = null; for (const s of t.samples) { if (!c || s.dts - c.from >= t.scale / 2) t.chunks.push((c = { t, from: s.dts, time: s.dts / t.scale, list: [], size: 0 })); c.list.push(s.data); c.size += s.data.length; }
  }
  const order = tracks.flatMap((t) => t.chunks).sort((a, b) => a.time - b.time), long = Math.max(...tracks.map((t) => t.long / t.scale)), brand = box("ftyp", text.encode("isom"), u32(512), text.encode("isomiso2avc1mp41"));
  const track = (t, i) => {
    const v = t.kind === "video", moved = t.samples.some((s) => s.at !== s.dts), wide = v ? t.width : 0, high = v ? t.height : 0;
    return box("trak", full("tkhd", 3, zero(8), u32(i + 1), u32(0), u32(Math.round((t.long / t.scale) * HEAD)), zero(8), u16(0), u16(0), u16(v ? 0 : 256), u16(0), MATRIX, u32(wide * 65536), u32(high * 65536)),
      moved && t.late ? box("edts", full("elst", 0, u32(1), u32(Math.round((t.long / t.scale) * HEAD)), u32(t.late), u32(0x10000))) : [],
      box("mdia", full("mdhd", 0, zero(8), u32(t.scale), u32(t.long), u16(0x55c4), u16(0)), full("hdlr", 0, u32(0), text.encode(v ? "vide" : "soun"), zero(12), text.encode(v ? "Pictures" : "Sound"), 0),
        box("minf", v ? full("vmhd", 1, zero(8)) : full("smhd", 0, zero(4)), box("dinf", full("dref", 0, u32(1), full("url ", 1))),
          box("stbl", full("stsd", 0, u32(1), v ? avc1(t) : mp4a(t)), table("stts", runs(t.samples.map((s) => s.dur))), moved ? table("ctts", runs(t.samples.map((s) => s.at - s.dts + t.late))) : [], v ? full("stss", 0, u32(t.samples.filter((s) => s.key).length), t.samples.flatMap((s, k) => (s.key ? [u32(k + 1)] : []))) : [],
            table("stsc", t.chunks.reduce((out, c, k) => { if (out.at(-1)?.[1] !== c.list.length) out.push([k + 1, c.list.length, 1]); return out; }, [])), full("stsz", 0, u32(0), u32(t.samples.length), t.samples.map((s) => u32(s.data.length))), full("stco", 0, u32(t.chunks.length), t.chunks.map((c) => u32(c.place ?? 0)))))));
  };
  const index = () => box("moov", full("mvhd", 0, zero(8), u32(HEAD), u32(Math.round(long * HEAD)), u32(0x10000), u16(0x100), zero(10), MATRIX, zero(24), u32(tracks.length + 1)), tracks.map(track));
  // The index says where everything is, and its own size doesn't depend on that.
  let at = brand.length + index().length + 8; for (const c of order) { c.place = at; at += c.size; }
  const head = index(), size = order.reduce((n, c) => n + c.size, 8); return new Blob([brand, head, u32(size), text.encode("mdat"), ...order.flatMap((c) => c.list)], { type: "video/mp4" });
}
