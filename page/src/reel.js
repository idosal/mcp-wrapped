// The window a video is made and shown in: it can be watched while it is put together, and played before it is saved.
import { codec, film } from "./film.js";

const SIZE = (n) => `${Math.max(1, Math.round(n / 1e6))} MB`;
let done = null; // The last one, so that opening it again doesn't make it again.

/** data is what the video shows. save hands a file to the app the page runs in, when it can't be saved from here. */
export async function reel(data, { name, save, el }) {
  const over = new AbortController(), key = JSON.stringify([data.skin, data.wear]), file = `${name}.mp4`; let link = null;
  const title = el("h2", { id: "reel-h" }, "Making your video"), say = el("p", { role: "status" }, "Every frame is drawn on this device."), bar = el("i"), line = el("div", { class: "reel-line" }, bar), row = el("div", { class: "row" }), screen = el("div", { class: "reel-screen" });
  const quit = el("button", { type: "button", class: "quiet", onclick: () => box.close() }, "Cancel"), box = el("dialog", { class: "reel", "aria-labelledby": "reel-h" }, screen, el("div", { class: "reel-side" }, title, say, line, row)); row.append(quit);
  // What is done in here isn't meant for the page behind it.
  for (const k of ["pointerdown", "pointermove", "pointerup", "touchstart", "touchmove", "touchend", "click", "wheel", "keydown"]) box.addEventListener(k, (e) => e.stopPropagation(), { passive: true });
  box.addEventListener("close", () => { over.abort(); if (link) URL.revokeObjectURL(link); box.remove(); }); document.body.append(box); box.showModal();
  try {
    if (done?.key !== key) { let shown = -1; done = { key, ...(await film(data, { signal: over.signal, onstart: (canvas) => screen.replaceChildren(canvas), onprogress: (p) => { bar.style.scale = `${p} 1`; const now = Math.floor(p * 100); if (now !== shown) title.textContent = `Making your video, ${(shown = now)}%`; } })) }; }
    if (over.signal.aborted) return; const { blob, seconds, silent } = done, made = new File([blob], file, { type: "video/mp4" }); link = URL.createObjectURL(blob);
    const video = el("video", { src: link, controls: true, playsinline: true, loop: true, "aria-label": "Your video" }), told = (t) => (say.textContent = t), about = `${Math.round(seconds)} seconds, ${SIZE(blob.size)}. Nothing was uploaded.${silent ? " This browser can't add sound, so it's silent." : ""}`;
    // Where a page isn't allowed to play a file it made, the last picture stays.
    video.addEventListener("loadeddata", () => { screen.replaceChildren(video); video.play().catch(() => {}); }, { once: true }); video.load();
    title.textContent = "Your video is ready"; told(about); line.remove(); quit.textContent = "Close";
    const keep = el("button", { type: "button", onclick: async () => { if (!save) { const a = el("a", { href: link, download: file }); box.append(a); a.click(); a.remove(); return; } keep.disabled = true; try { told(await save(blob, file)); } catch { told("This app couldn't save it. Open the page in your browser and make it there."); } keep.disabled = false; } }, "Save");
    const send = navigator.canShare?.({ files: [made] }) && el("button", { type: "button", onclick: () => navigator.share({ files: [made] }).catch((e) => { if (e.name !== "AbortError") { told("Sharing didn't work here. Save it instead."); send.remove(); } }) }, "Share"); if (send) keep.classList.add("quiet");
    row.replaceChildren(...[send, keep, quit].filter(Boolean)); (send || keep).focus({ preventScroll: true });
  } catch (e) { if (over.signal.aborted) return; done = null; title.textContent = "The video didn't work out"; say.textContent = /^(This browser|A video|The page)/.test(e?.message) ? e.message : "Something went wrong while it was made. Close this and try again."; console.error(e); line.remove(); quit.textContent = "Close"; }
}
/** Whether this browser can make one. */
reel.can = async () => { try { return room() && !!(await codec()); } catch { return false; } };
/** Some chats seal the page off so well that it can't reach into the copy of itself a video is made from. */
const room = () => { const f = document.createElement("iframe"); f.hidden = true; document.body.append(f); try { return !!f.contentDocument; } catch { return false; } finally { f.remove(); } };
