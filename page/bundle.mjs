// The file that Claude Desktop installs with a double click: a zip of the plugin's scripts and pages, with a manifest.
import { readdirSync, readFileSync } from "node:fs";
import { crc32 as fast, deflateRawSync } from "node:zlib";

const crc32 = fast ?? ((b) => { let c = -1; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0); } return ~c >>> 0; });
/** Every file gets the same date, so that the same files always make the same zip. */
export function zip(files) {
  const parts = [], list = []; let at = 0;
  for (const [name, data] of files) {
    const n = Buffer.from(name), z = deflateRawSync(data, { level: 9 }), h = Buffer.alloc(26);
    h.writeUInt16LE(20, 0); h.writeUInt16LE(0x800, 2); h.writeUInt16LE(8, 4); h.writeUInt16LE(0, 6); h.writeUInt16LE(0x5c21, 8); h.writeUInt32LE(crc32(data) >>> 0, 10); h.writeUInt32LE(z.length, 14); h.writeUInt32LE(data.length, 18); h.writeUInt16LE(n.length, 22);
    parts.push(Buffer.from("PK\x03\x04"), h, n, z);
    const c = Buffer.alloc(14); c.writeUInt32LE(0o100644 * 65536, 6); c.writeUInt32LE(at, 10); list.push(Buffer.from("PK\x01\x02"), Buffer.from([20, 3]), h, c, n); at += 30 + n.length + z.length;
  }
  const dir = Buffer.concat(list), end = Buffer.alloc(18); end.writeUInt16LE(files.length, 4); end.writeUInt16LE(files.length, 6); end.writeUInt32LE(dir.length, 8); end.writeUInt32LE(at, 12);
  return Buffer.concat([...parts, dir, Buffer.from("PK\x05\x06"), end]);
}

export function bundle(root) {
  const read = (p) => readFileSync(new URL(p, root)), pkg = JSON.parse(read("package.json")), about = JSON.parse(read("plugin/.claude-plugin/plugin.json"));
  const manifest = {
    manifest_version: "0.3", name: about.name, display_name: "MCP Wrapped", version: pkg.version, description: about.description, author: about.author, repository: { type: "git", url: `${about.repository}.git` }, homepage: about.homepage, license: about.license, keywords: about.keywords, icon: "icon.png",
    server: { type: "node", entry_point: "scripts/server.mjs", mcp_config: { command: "node", args: ["${__dirname}/scripts/server.mjs"], env: {} } },
    tools: [{ name: "open_wrapped", description: "Opens your MCP Wrapped." }, { name: "share_wrapped", description: "Opens your card, where you can share it." }, { name: "get_results", description: "Gets your numbers." }, { name: "get_public_statistics", description: "Gets the statistics of the pages people have shared." }],
    compatibility: { platforms: ["darwin", "win32"], runtimes: { node: pkg.engines.node } },
  };
  const from = (dir) => readdirSync(new URL(`plugin/${dir}/`, root)).sort().filter((f) => !f.startsWith(".") && f !== "icon.png").map((f) => [`${dir}/${f}`, read(`plugin/${dir}/${f}`)]);
  return zip([["manifest.json", Buffer.from(JSON.stringify(manifest, null, 2))], ["icon.png", read("plugin/assets/icon.png")], ["LICENSE", read("LICENSE")], ...from("assets"), ...from("scripts")]);
}
