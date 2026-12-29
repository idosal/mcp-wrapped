// The website: front page, example, preview before publishing, and shared pages.
import { briefly } from "./briefly.js";
import { decode, encode, heavy, mount, run } from "./app.js";
import { duo } from "./duo.js";
import { TOO_FEW, against } from "./crowd.js";
import { everyone } from "./everyone.js";
import { ask } from "./ask.js";
import { compare } from "./pairing.js";
import { check } from "./payload.js";
import { sample } from "./sample.js";
import { APPS, RUN } from "./installs.js";
import { mark } from "./marks.js";
import * as L from "./layouts.js";
import { period } from "./story.js";
import { Sound } from "./sound.js";
import * as T from "./toys.js";

const app = document.getElementById("app"), page = window.FILM ? "film" : document.body.dataset.page, data = window.FILM ? null : JSON.parse(document.getElementById("data").textContent);
const el = (tag, props = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(props)) k.startsWith("on") ? n.addEventListener(k.slice(2), v) : n.setAttribute(k, v); n.append(...kids.flat().filter((x) => x != null && x !== false)); return n; };
const store = { get: (id) => { try { return localStorage.getItem(`mcp-wrapped:${id}`); } catch { return null; } }, set: (id, k) => { try { localStorage.setItem(`mcp-wrapped:${id}`, k); } catch {} }, drop: (id) => { try { localStorage.removeItem(`mcp-wrapped:${id}`); } catch {} } };
// The page somebody wants to compare with is remembered for a week. Their own numbers stay in the tab, and are gone when it closes.
const ID = /^[a-z2-9]{12}$/, wanted = () => { const [id, at] = (store.get("versus") ?? "").split("."); return ID.test(id) && !store.get(id) && Date.now() - at < 7 * 864e5 ? id : null; }, want = (id) => store.set("versus", `${id}.${Date.now()}`);
const here = { get() { try { const r = check(decode(sessionStorage.getItem("mcp-wrapped:me"))); return r.ok ? r.share : null; } catch { return null; } }, set(share) { try { sessionStorage.setItem("mcp-wrapped:me", encode(share)); } catch {} } };
const section = (id, ...kids) => { const stage = el("div", { class: "stage" }), marks = el("div", { class: "marks" }), node = el("section", { class: "chapter", id, "aria-labelledby": `${id}-h` }, el("div", { class: "copy" }, kids), stage, marks); app.append(node); return { id, node, stage, marks }; };

async function call(method, path, { body, key } = {}) {
  let r; try { r = await fetch(path, { method, headers: { ...(body ? { "content-type": "application/json" } : {}), ...(key ? { authorization: `Bearer ${key}` } : {}) }, body: body && JSON.stringify(body) }); } catch { throw new Error("Couldn't reach the site. Check your connection and try again."); }
  const out = await r.json().catch(() => ({})); if (!r.ok) throw new Error(out.error ?? "Something broke on our side. Try again in a moment."); return out;
}
function copyButton(text, label = "Copy", cls = "quiet") {
  const b = el("button", { type: "button", class: cls, onclick: async () => { try { await navigator.clipboard.writeText(text); briefly(b, "Copied!"); } catch { briefly(b, "Press Ctrl+C"); const s = getSelection(), r = document.createRange(), n = b.parentElement.querySelector("code"); if (n) { r.selectNodeContents(n); s.removeAllRanges(); s.addRange(r); } } } }, label); return b;
}
const cmd = (label, lines) => el("div", { class: "cmd" }, el("b", {}, label), lines.map((t) => el("div", { class: "line" }, el("code", {}, t), copyButton(t))));
const HOW = [["In any terminal", [RUN]], ["Or as a plugin in Claude Code", [APPS[0].paste]]];

// The website is silent until somebody turns the sound on, and then stays on in this tab.
if (page !== "film") { try { Sound.muted = sessionStorage.getItem("mcp-wrapped:sound") !== "on"; } catch { Sound.muted = true; } Sound.told = (off) => { try { sessionStorage.setItem("mcp-wrapped:sound", off ? "off" : "on"); } catch {} }; }

/** Everything it takes to get one, on the first screen: a command to copy, or one press for each app. What to do after it shows up below. */
function getIt() {
  const then = el("p", { class: "then", role: "status" }), say = (t, long = false) => { then.textContent = t; then.classList.toggle("long", long); };
  const press = el("span", {}, "Copy"), copy = async (text, where) => { try { await navigator.clipboard.writeText(text); if (!where) briefly(press, "Copied!"); say(`Copied. Paste it in a terminal, and your Wrapped opens${where ? ` in ${where}` : ""}.`); } catch { say(`Copy this and paste it in a terminal: ${text.replace(/\n/g, "; ")}`, true); } };
  const app = (x) => { const pill = x.paste ? el("button", { type: "button", class: "quiet", "aria-label": `Use the MCP App in ${x.app}: copy the command`, onclick: () => copy(x.paste, x.app) }, x.app)
    : el("a", { class: "button quiet", href: x.file ?? x.link, ...(x.file ? { download: "" } : {}), "aria-label": `Use the MCP App in ${x.app}`, onclick: () => say(x.then ?? `Say yes in ${x.app}, then ask: “Open my MCP Wrapped”.`) }, x.app); pill.insertAdjacentHTML("afterbegin", mark(x.app)); return pill; };
  return el("div", { class: "get" }, el("h2", {}, "Check your year"), el("button", { type: "button", class: "run", "aria-label": `Copy ${RUN}`, onclick: () => copy(RUN) }, el("code", {}, RUN), press), el("p", {}, "Or use the MCP App:"), el("div", { class: "apps" }, APPS.map(app)), then);
}

/** Goes to the comparison with a page, or says how to get there when there is nothing to compare it with yet. */
function versus(id) {
  const mine = store.get("mine"); if (mine && mine !== id) return void (location.href = `/w/${id}/with/${mine}`); if (here.get()) return void (location.href = `/w/${id}/with`);
  want(id); ask("First, get yours", el("p", {}, "Do this on the computer your agents run on. It takes a minute or so, and nothing is uploaded."), HOW.map((x) => cmd(...x)), el("p", {}, "Then press Share on its last slide, and Compare on the page it opens. You don't have to publish. If that's another browser, press Compare with me there first. ", copyButton(`${location.origin}/w/${id}`, "Copy the link")));
}
const together = (id, share, own) => { if (!own) here.set(share); location.href = own ? `/w/${id}/with/${own}` : `/w/${id}/with`; };
/** Compares with the page somebody came from, or with everyone once there is something to compare with. */
const compareButton = (share, own) => {
  const id = wanted(), friend = id && id !== own, b = el("button", { type: "button", class: "quiet", onclick: () => { if (friend) return together(id, share, own); here.set(share); location.href = "/compare"; } }, "Compare");
  if (!friend) { b.hidden = true; call("GET", `/api/compare?year=${share.year}`).then((r) => (b.hidden = !r.offer), () => {}); } return b;
};
/** A phone has a list of its own apps to send a link to. On a computer that list has few places to post, or there is none. */
const sheet = navigator.share && matchMedia("(pointer: coarse)").matches, titled = (share) => `My ${period(share).short ? period(share).title : "year in MCP"}`, send = (share, url) => navigator.share({ title: titled(share), text: titled(share), url }).catch(() => {});

function bar(...kids) { document.querySelector(".bar")?.remove(); const b = el("aside", { class: "bar", "aria-label": "Sharing" }, el("div", { role: "status" }, kids[0]), el("div", { class: "row" }, kids.slice(1))); document.body.append(b); document.body.classList.add("has-bar"); new ResizeObserver(() => { const h = `${b.offsetHeight}px`; if (!b.isConnected || document.body.style.getPropertyValue("--bar") === h) return; document.body.style.setProperty("--bar", h); dispatchEvent(new Event("resize")); }).observe(b); return b; }

function ownerBar(id, key, share, fresh) {
  const link = `${location.origin}/w/${id}`, say = el("span", {}, el("b", {}, fresh ? "It's online. " : "You published this. "), "It stays up for a year, or until you delete it from this browser.");
  const remove = el("button", { type: "button", class: "quiet", onclick: async () => {
    if (remove.dataset.sure !== "yes") { remove.dataset.sure = "yes"; remove.textContent = "Delete for good?"; setTimeout(() => { remove.dataset.sure = ""; remove.textContent = "Delete"; }, 4000); return; }
    remove.disabled = true;
    try { await call("DELETE", `/api/wrapped/${id}`, { key }); store.drop(id); if (store.get("mine") === id) store.drop("mine"); bar("Deleted. The link can take up to a minute to stop working.", el("a", { class: "button", href: "/" }, "Go to the front page")); }
    catch (e) { say.textContent = e.message; remove.disabled = false; }
  } }, "Delete");
  const post = (name, href) => el("a", { class: "button quiet", target: "_blank", rel: "noopener", href }, name), url = encodeURIComponent(link);
  bar(say, el("code", {}, link), remove, compareButton(share, id), ...(sheet ? [el("button", { type: "button", class: "first", onclick: () => send(share, link) }, "Share")]
    : [post("LinkedIn", `https://www.linkedin.com/sharing/share-offsite/?url=${url}`), post("X", `https://x.com/intent/post?text=${encodeURIComponent(titled(share))}&url=${url}`), copyButton(link, "Copy link", "first")]));
}

function preview() {
  let result = { ok: false, field: "link" }; try { result = check(decode(location.hash.slice(1))); } catch {}
  if (!result.ok) { missing("There's nothing to preview", "Open this page with the Share button on your own MCP Wrapped. The numbers travel in the link, and this one has none or was cut short."); return; }
  mount({ mode: "preview", share: result.share }, app);
  const say = el("span", {}, el("b", {}, "Nothing is uploaded yet. "), wanted() ? "You can compare without publishing. If you publish, this is the page people with the link will see, and it counts in the totals of all shared pages." : "This is the page people will see. Anyone with the link can open it, and it counts in the totals of all shared pages.");
  const go = el("button", { type: "button", class: "first", onclick: async () => {
    const was = go.textContent; go.disabled = true; go.textContent = "Publishing";
    try { const { id, key } = await call("POST", "/api/wrapped", { body: result.share }); store.set(id, key); store.set("mine", id); history.replaceState(null, "", `/w/${id}`); ownerBar(id, key, result.share, true); if (sheet) send(result.share, `${location.origin}/w/${id}`); }
    catch (e) { say.textContent = e.message; go.disabled = false; go.textContent = was; }
  } }, sheet ? "Publish and share" : "Publish");
  bar(say, compareButton(result.share), go);
}

function missing(title = "This page isn't here", text = "It was deleted, or the link has a typo.", then) {
  app.replaceChildren(); const c = section("cover", el("h1", { id: "cover-h" }, title), el("p", {}, text), then ? el("div", { class: "row" }, then) : el("p", {}, el("a", { href: "/" }, "Get your own MCP Wrapped")));
  run([{ ...c, plan: (box) => L.pile(4000, box) }], 4000, app, undefined, undefined, { lively: true });
}

/** Two pages next to each other. When theirs is the only one with an address, the other is in this tab. */
function versusPage({ a, b }) {
  const mine = b ? null : here.get(), online = store.get("mine"), make = () => el("a", { class: "button quiet", href: "/" }, "Get yours");
  if (!b && store.get(a.id)) return location.replace(`/w/${a.id}`); // It's their own page, and its bar has Compare.
  if (!b && !mine && online) return location.replace(`/w/${a.id}/with/${online}`);
  if (!b && !mine) { want(a.id); return missing("Your numbers aren't in this tab", "They never leave it, so they're gone once it's closed. Press Share on the last slide of your own MCP Wrapped, and then Compare. You don't have to publish."); }
  if ([a.id, b?.id].includes(wanted())) store.drop("versus"); // Here it is, so the next Compare can be with somebody else.
  if (!b) return duo(compare(mine, a.share, true), app, { foot: "Only you can see this. To send it as a link, share your page too.", row: [el("a", { class: "button quiet", href: `/share#${encode(mine)}`, onclick: () => want(a.id) }, "Share yours")] });
  const own = store.get(b.id) ? b : store.get(a.id) ? a : null, other = own === b ? a : b;
  if (own) return duo(compare(own.share, other.share, true), app, { foot: "Anyone with the link can open it.", row: [copyButton(location.href, "Copy the link")] });
  duo(compare(a.share, b.share), app, { row: [make()] });
}

/** A page compared with everyone's. Its numbers stay in this tab. */
async function comparePage() {
  const share = here.get(); if (!share) return missing("Your numbers aren't in this tab", "They never leave it, so they're gone once it's closed. Press Compare on your own MCP Wrapped.");
  let t; try { t = await call("GET", `/api/totals?year=${share.year}`); } catch (e) { return missing("It couldn't be compared", e.message); }
  const c = against(share, t), yours = !store.get("mine") && el("a", { class: "button", href: `/share#${encode(share)}` }, "Share yours");
  if (c) everyone(c, app, { foot: "Only you can see this, and nothing was uploaded.", row: [yours].filter(Boolean) }); else missing("Not yet", TOO_FEW(share.year), yours || undefined);
}

const SOURCE = "https://github.com/idosal/mcp-wrapped";
function home() {
  const year = new Date().getUTCMonth() === 0 ? new Date().getUTCFullYear() - 1 : new Date().getUTCFullYear(), n = 16000;
  const phone = matchMedia("(max-width: 820px) and (pointer: coarse)").matches, example = el("a", { class: "button quiet", href: "/example" }, "See an example");
  const send = phone && navigator.share && el("button", { type: "button", onclick: () => navigator.share({ title: "MCP Wrapped", url: `${location.origin}/` }).catch(() => {}) }, "Send it to my computer");
  const a = section("cover", el("div", {}, el("h1", { id: "cover-h" }, "Your year in MCP"), el("p", {}, "See which servers your agents called, when, and how often. It's made on your computer, from transcripts that are already there.", phone && " Open this page there to check your year."), el("div", { class: "row" }, send, example), el("p", { class: "note" }, "A community project, not affiliated with MCP.")), !phone && getIt()); a.node.classList.add("home");
  const code = el("a", { class: "github", href: SOURCE, "aria-label": "Source on GitHub", title: "Source on GitHub" }); code.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="currentColor"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z"/></svg>'; a.node.append(code);
  const b = section("servers", el("h2", { id: "servers-h" }, "Your transcripts stay on your computer"), el("p", {}, "MCP Wrapped counts the MCP calls in your agents' transcripts. It never keeps prompts, file names or keys. It saves one example from each MCP App, so your page can open it again."),
    el("p", {}, "Your numbers go online only if you publish them, and you see the shared page first. It has counts, dates, hours, your agents, such as Claude Code, well-known servers, and whether you contributed to MCP. Any other server is called “Private server”. It's deleted after a year, or whenever you like."), el("p", {}, el("a", { href: SOURCE }, "Read the source on GitHub"), ".")); b.node.classList.add("home");
  const s = sample(year), counts = [...s.servers.map((x) => x.n), 60, 42, 30, 22, 14, 9];
  run([{ ...a, plan: (box) => T.loose(L.word(n, box, box.h > box.w * 0.9 ? [String(year).slice(0, 2), String(year).slice(2)] : [String(year)], heavy)) }, { ...b, plan: (box) => T.loose(L.clusters(n, box, counts)) }], n, app, undefined, undefined, { lively: true });
}

if (window.FILM) window.FILM(mount); // This is the copy that a video is made from.
else if (page === "home") home();
else if (page === "example") { const s = sample(new Date().getUTCFullYear()); mount({ mode: "example", share: s, apps: [{ a: s.agents[0], n: s.calls - 2106 }, { a: s.agents[1], n: 2106 }] }, app); }
else if (page === "share") preview();
else if (page === "shared") {
  const key = store.get(data.id); if (key && !store.get("mine")) store.set("mine", data.id); mount({ mode: "shared", share: data.share, compare: key ? undefined : (cls = "") => el("button", { type: "button", class: cls, onclick: () => versus(data.id) }, "Compare with me") }, app); if (key) ownerBar(data.id, key, data.share);
} else if (page === "versus") versusPage(data);
else if (page === "compare") comparePage();
else { const gone = data?.gone; if (gone?.includes(store.get("mine"))) store.drop("mine"); if (gone?.includes(wanted())) store.drop("versus"); gone ? missing("There's nothing to compare", "One of the two pages was deleted, or the link has a typo.") : missing(); }
