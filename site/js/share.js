// Share a widget: its share page (built by etl/build_site.py, e.g. /gas/) carries a card drawn from today's data,
// so the link previews well on Facebook. On phones the system share sheet (Facebook, Messages…); everywhere a
// copy-link button and Facebook's share dialog (pick "Share to a group" there). No Facebook script is loaded.
import { h } from "./ui.js";
import { trackShare } from "./analytics.js";

export const SITE_URL = "https://kannapolistalk.com/";
/** Widgets whose share page moved so a tab could have the address (Brad, Dec. 8, 2026): /food/ is the Food & Drink
 *  tab, /news/ the News tab. Matches etl/build_site.py SHARE_SLUG. */
export const SHARE_SLUG = { food: "food-resources", news: "city-news" };
/** Widgets with a full-size picture to download (Brad, Dec. 11, 2026: Facebook's preview crushes the resolution):
 *  the 16:9 card the deploy draws at 3840×2160 (etl/share_shots.mjs PORTRAIT, councilmeeting-wide.jpg), and the name it saves under. */
const DOWNLOADS = { councilmeeting: { src: "share/w/councilmeeting-wide.jpg", name: "kannapolis-city-council-meeting.jpg" } };

export function shareBar(id, { title, text } = {}) {
  const slug = SHARE_SLUG[id] || id, url = `${SITE_URL}${slug}/`;
  const msg = h("span", { class: "share-msg", role: "status" });
  const say = (t) => { msg.textContent = t; setTimeout(() => (msg.textContent = ""), 2500); };
  const copy = async () => {
    trackShare(slug, "copy");
    try { await navigator.clipboard.writeText(url); say("Link copied"); }
    catch { window.prompt("Copy this link:", url); }
  };
  const native = typeof navigator !== "undefined" && navigator.share
    ? h("button", { type: "button", class: "btn-primary share-btn", onclick: async () => { try { await navigator.share({ title, text, url }); trackShare(slug, "native"); } catch { /* closed */ } } }, "↗ Share")
    : null;
  return h("div", { class: "share-bar" },
    native,
    h("a", { class: `${native ? "pill-btn" : "btn-primary"} share-btn`, href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`, target: "_blank", rel: "noopener", onclick: () => trackShare(slug, "facebook") }, "Share to Facebook"),
    h("button", { type: "button", class: "pill-btn share-btn", onclick: copy }, "Copy link"),
    downloadButton(id, slug),
    msg);
}

/** "Download image": the widget's full-size picture, from this site (so the browser saves it rather than opening it).
 *  Shown once the picture is there: the local preview doesn't draw it, and a deploy whose pictures failed has none. */
function downloadButton(id, slug) {
  const d = DOWNLOADS[id];
  if (!d) return null;
  const src = new URL(d.src, location.origin + "/").href;
  const a = h("a", { class: "pill-btn share-btn", href: src, download: d.name, hidden: true, onclick: () => trackShare(slug, "download") }, "Download image");
  fetch(src, { method: "HEAD", cache: "no-store" }).then((r) => { if (r.ok) a.hidden = false; }).catch(() => {});
  return a;
}
