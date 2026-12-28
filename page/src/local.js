import { mount } from "./app.js";
import { live } from "./live.js";
import { crowd } from "./versus.js";

const data = window.FILM ? null : JSON.parse(document.getElementById("data").textContent), app = document.getElementById("app");
// Whether there is something to compare with, and the public totals, are all this page can ask the website for.
const read = async (what, { site, share }) => (await fetch(`${site}/api/${what}?year=${share.year}`, { credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(10_000) })).json();
const all = crowd(app, { offer: (data) => read("compare", data).then((r) => r.offer), totals: (data) => read("totals", data) });
if (window.FILM) window.FILM(mount); // This is the copy that a video is made from.
else if (!data.live) {
  let open; const view = { leave() { open.close(); scrollTo(0, 0); }, back: () => show("card") }, show = (at) => { open = mount({ ...data, offered: all.offered, versus: (d) => all.versus(d, view) }, app); open.go(at); }; show(location.hash.slice(1));
}
else {
  // The numbers come from a file next to this one, which is written again and again. After a reload this address leads to the finished page.
  let page = data.page;
  live(app, (tell) => {
    let seen = 0, missed = 0, over = false;
    window.mcpWrapped = (u) => { missed = 0; if (u.k === seen) return; seen = u.k; over = u.done || u.empty || u.stopped; page = u.page ?? page; tell(u); };
    const look = () => { const s = document.createElement("script"); s.src = `${data.live}?${Date.now()}`; s.onload = s.onerror = (e) => { s.remove(); if (e.type === "error" && ++missed > 40) { if (location.hash === "#again") return tell({ stopped: true }); location.hash = "again"; return location.reload(); } if (!over) setTimeout(look, 250); }; document.head.append(s); };
    look();
  }, { reload: () => { location.href = `${page}#features`; }, at: () => data.at, crowd: all, year: data.year });
}
