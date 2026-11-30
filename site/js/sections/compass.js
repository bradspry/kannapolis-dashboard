// The Cabarrus Compass: Chris Miller's local news site for Cabarrus County (etl/build_compass.py, from its RSS feed).
// Headlines, subtitles and pictures as the site publishes them, each linking to the story on cabarruscompass.com.
import { h, fill } from "../ui.js";

const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls }, label);
const day = (s) => new Date(`${s}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const longDay = (s) => new Date(`${s}T12:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" });
const COLOR = "#1d6b8f";

const author = (c, cls = "tile-chief") => h("div", { class: cls }, h("div", { class: "tile-chief-text" }, h("b", {}, c.author), h("span", {}, "Editor & writer")),
  h("img", { src: c.author_photo, alt: c.author, loading: "lazy" }));
const kTag = (p) => (p.kannapolis ? h("span", { class: "cp-k" }, "Kannapolis") : null);
const pic = (p, cls = "cp-pic") => (p.image ? h("img", { class: cls, src: p.image, alt: "", loading: "lazy" }) : null);

export function compassTile(c, size, head) {
  const hd = head("compass", COLOR, c.name);
  if (size !== "s") { hd.classList.add("tile-head-chief"); hd.append(author(c)); }
  const [first, ...rest] = c.posts;
  const lead = h("a", { class: "cp-lead", href: first.url, target: "_blank", rel: "noopener" }, size === "s" ? null : pic(first),
    h("div", {}, h("div", { class: "bb-next-label" }, day(first.date), first.kannapolis ? " · Kannapolis" : ""), h("div", { class: "gem-tile-title cp-title" }, first.title),
      size === "xl" || size === "l" ? h("p", { class: "tile-meta cp-sub" }, first.subtitle) : null));
  if (size === "s" || size === "m") return h("div", { class: "tile-body" }, hd, lead);
  const list = h("ul", { class: "mini-list cp-mini" }, rest.slice(0, size === "xl" ? 7 : 4).map((p) =>
    h("li", {}, h("span", { class: "mini-date" }, day(p.date)), h("span", {}, p.title))));
  if (size === "l") return h("div", { class: "tile-body" }, hd, lead, list);
  return h("div", { class: "tile-body" }, hd, h("div", { class: "tile-split top" }, lead, h("div", {}, h("div", { class: "mini-head bb-mh" }, "More stories"), list)));
}

let onlyK = false;
export function renderCompass(c) {
  const root = document.getElementById("compass-body");
  const list = h("ul", { class: "cp-list", role: "list" });
  const chips = h("div", { class: "chips", role: "group", "aria-label": "Which stories" });
  const draw = () => {
    chips.replaceChildren(...[["All stories", false], ["Kannapolis", true]].map(([label, v]) =>
      h("button", { class: "chip", type: "button", "aria-pressed": String(onlyK === v), onclick: () => { onlyK = v; draw(); } }, label)));
    list.replaceChildren(...c.posts.filter((p) => !onlyK || p.kannapolis).map((p) => h("li", {},
      p.image ? h("a", { class: "cp-list-pic", href: p.url, target: "_blank", rel: "noopener", tabindex: "-1", "aria-hidden": "true" }, pic(p, "")) : h("span"),
      h("div", {}, h("div", { class: "news-meta" }, h("time", { datetime: p.date }, longDay(p.date)), kTag(p)),
        h("h3", { class: "news-title" }, ext(p.url, p.title)), p.subtitle ? h("p", { class: "news-snippet" }, p.subtitle) : null))));
  };
  draw();
  fill(root,
    h("section", { class: "card cp-hero" }, h("img", { class: "cp-hero-photo", src: c.author_photo, alt: c.author, loading: "lazy" }),
      h("div", {}, h("div", { class: "bb-next-label" }, c.tagline), h("h3", {}, c.name),
        h("p", { class: "tile-meta" }, h("b", {}, c.author), ` · ${c.author_role}`),
        h("p", {}, c.about),
        h("div", { class: "gem-actions" }, ext(c.subscribe, "Subscribe ↗", "btn-primary"), ext(c.site, "cabarruscompass.com ↗", "pill-btn"), ext(c.about_url, "About ↗", "pill-btn")))),
    chips, list,
    h("p", { class: "note" }, "Headlines, subtitles and pictures from The Cabarrus Compass's ", ext(c.feed, "feed"), ", read daily; stories from the last 90 days. Each links to the full story on cabarruscompass.com. \"Kannapolis\" marks stories that mention the city."));
}
