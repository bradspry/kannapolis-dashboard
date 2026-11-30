// Videos about a place made by other channels (a TV feature, an interview and tour).
import { h } from "../ui.js";

/** Other videos about a place (`videos` in its data/manual file, each checked against its YouTube page): an
 *  interview or tour by someone else's channel, named as theirs. Used by the shop widgets and Made in Kannapolis. */
const vdate = (v) => new Date(`${v.date}T12:00`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
export function videoLine(s, { compact = true } = {}) {
  const v = s.videos?.[0]; if (!v) return null;
  return h("a", { class: `el-ktown${compact ? " compact" : ""}`, href: v.url, target: "_blank", rel: "noopener" },
    h("span", { class: "el-ktown-thumb" }, h("img", { src: v.thumb, alt: "", loading: "lazy" }), h("i", { "aria-hidden": "true" }, "▶")),
    h("span", { class: "el-ktown-text" }, h("small", {}, `▶ Video · ${v.channel}`), h("b", {}, v.title)));
}
export function videoCard(s) {
  if (!s.videos?.length) return null;
  return h("section", { class: "card" }, h("h3", {}, `${s.short || s.name} on Video`),
    h("ul", { class: "el-ktown-list", role: "list" }, s.videos.map((v) => h("li", {},
      h("a", { class: "el-ktown-thumb big", href: v.url, target: "_blank", rel: "noopener", "aria-label": `Watch ${v.title} on YouTube` }, h("img", { src: v.thumb, alt: "", loading: "lazy" }), h("i", { "aria-hidden": "true" }, "▶")),
      h("div", {}, h("small", {}, `${vdate(v)}${v.minutes ? ` · ${v.minutes} min` : ""} · `, h("a", { href: v.channel_url, target: "_blank", rel: "noopener" }, v.channel)),
        h("b", {}, h("a", { href: v.url, target: "_blank", rel: "noopener" }, v.title)), v.summary ? h("p", {}, v.summary) : null)))));
}
