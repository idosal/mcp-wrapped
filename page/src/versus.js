// Comparing with everyone, on the page itself. The public totals come here, and nothing of the page goes out.
import { el } from "./app.js";
import { ask } from "./ask.js";
import { against } from "./crowd.js";
import { everyone } from "./everyone.js";

/** offer(data) asks the website whether there is something to compare with, and totals(data) gets it. The first is asked once, when the page opens, and the second when somebody wants to compare. */
export function crowd(root, { offer, totals }) {
  let said = null;
  return {
    offered: (data) => (said ??= offer(data).then((yes) => yes === true, () => false)),
    async versus(data, view) {
      const c = await totals(data).then((t) => against(data.share, t), () => null); if (!c) return void ask("It couldn't be compared", el("p", {}, "The website didn't answer. Try again in a moment."));
      view.leave(); document.body.classList.add("has-back");
      const over = everyone(c, root, { foot: "Only you can see this, and nothing was uploaded." }), back = el("button", { type: "button", class: "small rest", onclick: () => { back.remove(); document.body.classList.remove("has-back"); over.close(); view.back(); } }, "Back to yours"); document.body.append(back);
    },
  };
}
