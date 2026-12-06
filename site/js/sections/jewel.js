/** Falls Jewelers' tile (`tile_art: "jewel"`): sparkles twinkling on the edges of each piece's picture, and the first piece
 *  (the hand-picked one, the Historical Kannapolis charm, while it's in stock) shown bigger beside the details.
 *  Decorative: hidden from screen readers, transform/opacity only, still for anyone who prefers reduced motion. */
import { h } from "../ui.js";

// [left %, top %, size px, delay s]: points on a picture's edges and corners (each sparkle is centered on its point)
const EDGES = [
  [[0, 8, 20, 0], [100, 62, 16, 1.2], [58, 100, 15, 2.1]],
  [[100, 0, 21, 0.6], [0, 72, 16, 1.7], [34, 0, 14, 2.5]],
  [[2, 100, 19, 0.3], [100, 24, 18, 1.4], [52, 0, 14, 2.2]],
  [[96, 100, 21, 0.9], [0, 30, 16, 1.9], [72, 0, 15, 0]],
];
const BIG = [[0, 6, 26, 0], [100, 10, 22, 0.9], [100, 78, 19, 1.8], [0, 88, 18, 2.4], [48, 0, 16, 1.3], [40, 100, 18, 0.5]];

export const sparkles = (spots) => h("span", { class: "jw-sparks", "aria-hidden": "true" },
  spots.map(([x, y, px, d]) => { const s = h("i", {}, "✦"); s.style.cssText = `left:${x}%;top:${y}%;font-size:${px}px;animation-delay:${d}s`; return s; }));

/** A piece's picture with sparkles on its edges (`n` picks one of the patterns, so neighbors differ). */
export const jewelThumb = (img, n = 0) => h("span", { class: "jw-thumb" }, img, sparkles(EDGES[n % EDGES.length]));

/** The piece shown bigger. */
export const featuredJewel = (s) => s.arrivals?.[0] || null;

export function showcase(s) {
  const a = featuredJewel(s);
  if (!a) return null;
  return h("a", { class: "jw-case", href: a.url, target: "_blank", rel: "noopener", "aria-label": `${a.name}, ${a.price}` },
    h("span", { class: "jw-thumb big" }, a.image ? h("img", { src: a.image, alt: "", loading: "lazy" }) : null, sparkles(BIG)),
    h("span", { class: "jw-cap" }, a.note ? h("small", {}, a.note) : null, h("b", {}, a.name), h("span", {}, a.price)));
}
