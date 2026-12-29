/** Shows words on a button for a moment, then what it said before. Another press starts the moment over. */
export function briefly(node, words, ms = 1800) {
  node.said ??= node.textContent; node.textContent = words; clearTimeout(node.until);
  node.until = setTimeout(() => { node.textContent = node.said; node.said = undefined; }, ms);
}
