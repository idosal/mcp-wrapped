// Runs the website locally with an empty store.
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const freePort = () => new Promise((ok) => { const s = createServer().listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => ok(port)); }); });
export async function startSite() {
  const port = await freePort(), inspector = await freePort(), state = mkdtempSync(join(tmpdir(), "mcp-wrapped-site-")), origin = `http://127.0.0.1:${port}`;
  const p = spawn(process.execPath, [join(root, "node_modules/wrangler/bin/wrangler.js"), "dev", "--config", "site/wrangler.jsonc", "--ip", "127.0.0.1", "--port", port, "--inspector-port", inspector, "--persist-to", state], { cwd: root, env: { ...process.env, WRANGLER_SEND_METRICS: "false", WRANGLER_HIDE_BANNER: "true", CI: "1" }, stdio: ["ignore", "pipe", "pipe"] });
  let log = ""; p.stdout.on("data", (d) => (log += d)); p.stderr.on("data", (d) => (log += d)); let gone = false; const exit = new Promise((ok) => p.on("exit", () => { gone = true; ok(); }));
  const stop = async () => { if (!gone && process.platform === "win32") { spawnSync("taskkill", ["/pid", String(p.pid), "/T", "/F"], { stdio: "ignore" }); await exit; } if (!gone) { p.kill("SIGINT"); await Promise.race([exit, new Promise((ok) => setTimeout(ok, 4000))]); if (!gone) p.kill("SIGKILL"); } rmSync(state, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); };
  for (let i = 0; i < 150 && !gone; i++) { try { if ((await fetch(origin)).ok) return { origin, stop, log: () => log }; } catch {} await new Promise((ok) => setTimeout(ok, 200)); }
  await stop(); throw new Error(`The site did not start.\n${log}`);
}
