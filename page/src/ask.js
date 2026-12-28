// A window over the page, for a question or a short answer.
import { el } from "./app.js";

/** A window over the page. What is done in it isn't meant for the page behind. */
export function ask(title, ...kids) {
  const box = el("dialog", { class: "reel ask", "aria-labelledby": "ask-h" }, el("div", { class: "reel-side" }, el("h2", { id: "ask-h", tabindex: "-1", autofocus: true }, title), kids.flat(), el("div", { class: "row" }, el("button", { type: "button", class: "quiet", onclick: () => box.close() }, "Close"))));
  for (const k of ["pointerdown", "pointermove", "pointerup", "touchstart", "touchmove", "touchend", "click", "wheel", "keydown"]) box.addEventListener(k, (e) => e.stopPropagation(), { passive: true });
  box.addEventListener("close", () => box.remove()); document.body.append(box); box.showModal(); return box;
}
