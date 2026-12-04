// Spilling the Southern Tea (Food & Drink): Erin's videos of local restaurants, businesses and events. The tile is ours
// (her logo's teapot overfills a glass of sweet tea). The window shows TikTok's creator profile embed, her newest videos
// (up to ten), only after a press: until then nothing is loaded from TikTok. From data/manual/southerntea.json.
// The frame is put on the page directly, without TikTok's embed.js: that script only adds this same frame, its US copy
// was broken on Dec. 4, 2026 (it asks for a file that isn't there), and this way none of TikTok's code runs in our page.
import { h, fill } from "../ui.js";
import { POT, LETTERS } from "./southerntea-pot.js";

const TT = "https://www.tiktok.com";
const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls }, label);

const logo = (s, cls) => h("span", { class: `el-logo ${cls} st-logo` }, h("img", { src: s.logo, alt: `${s.name} logo` }));

/** The teapot of her logo (at the logo's own tilt) pours, the glass fills, and a little spills. Moves by transform and opacity only (style.css .st-*). */
function pour(cls = "") {
  const el = h("div", { class: `st-art ${cls}`, "aria-hidden": "true" });
  el.innerHTML = `<svg viewBox="0 0 240 200" focusable="false">
    <defs><clipPath id="st-g"><path d="M147 124h52l-6 64h-40z"/></clipPath></defs>
    <rect class="st-stream" x="170" y="91" width="5" height="95" rx="2.5"/>
    <g transform="translate(8)">
    <ellipse class="st-puddle" cx="182" cy="191" rx="42" ry="5"/>
    <g clip-path="url(#st-g)"><g class="st-tea"><rect x="140" y="130" width="66" height="64" fill="#b8641c"/><rect x="140" y="130" width="66" height="4" fill="#dc8f3f"/>
      <g fill="#fff" opacity=".5"><rect x="154" y="134" width="15" height="15" rx="3" transform="rotate(-12 161 141)"/><rect x="176" y="138" width="14" height="14" rx="3" transform="rotate(14 183 145)"/><rect x="163" y="155" width="13" height="13" rx="3" transform="rotate(8 169 161)"/></g></g></g>
    <path class="st-glass" d="M146 122l7 67h40l7-67"/>
    <g class="st-lemon"><circle cx="200" cy="124" r="12" fill="#f5d142"/><circle cx="200" cy="124" r="9" fill="#fdf0a8"/><path d="M200 115v18M191 124h18M194 118l12 12M206 118l-12 12" stroke="#f5d142" stroke-width="1.5"/></g>
    <g fill="#b8641c"><g transform="translate(145 126) scale(0.9)"><path class="st-drop a" d="M0 -8C1 -3 5 0 5 4A5 5 0 0 1 -5 4C-5 0 -1 -3 0 -8Z"/></g><g transform="translate(141 130) scale(0.65)"><path class="st-drop b" d="M0 -8C1 -3 5 0 5 4A5 5 0 0 1 -5 4C-5 0 -1 -3 0 -8Z"/></g><g transform="translate(205 130) scale(0.8)"><path class="st-drop c" d="M0 -8C1 -3 5 0 5 4A5 5 0 0 1 -5 4C-5 0 -1 -3 0 -8Z"/></g></g>
    </g>
    <g class="st-pot" fill-rule="evenodd"><path d="${POT}" fill="currentColor"/><path d="${LETTERS}" fill="#f3f1ec"/></g></svg>`;
  return el;
}

/** Watch Now: TikTok, Facebook, Instagram; on a tile, Promote Your Business under them (it opens the window, with how to ask). */
const links = (s, compact) => h("div", { class: `st-links${compact ? " compact" : ""}` }, h("b", { class: "st-watch" }, "▶ Watch Now"),
  h("div", { class: "st-srcs" }, [{ label: "TikTok", emoji: "🍔", url: s.tiktok }, ...s.social].map((x) => h("a", { class: "pill-btn", href: x.url, target: "_blank", rel: "noopener", "aria-label": `Watch on ${x.label}` }, h("span", { class: "st-e", "aria-hidden": "true" }, x.emoji), x.label))),
  compact ? h("a", { class: "btn-primary el-call compact", href: "#southerntea" }, "📣 Promote Your Business") : null);

export function teaTile(s, size, head) {
  const bar = head("cup", s.color, s.name), top = size === "s" ? bar : h("div", { class: "lib-tile-head" }, bar, logo(s, size)), face = s.owner_photo && size !== "s"; // Erin at the right of the header (medium and up), like the shops' owners
  if (face) bar.classList.add("tile-head-chief"), bar.append(h("div", { class: "tile-chief" }, h("div", { class: "tile-chief-text" }, h("b", {}, s.owner), h("span", {}, "Creator")),
    h("img", { src: s.owner_photo, alt: `${s.owner}, creator of ${s.name}`, loading: "lazy" })));
  const info = h("div", { class: "el-info" }, h("div", { class: "bb-next-label" }, s.topics), face ? null : h("p", { class: "tile-meta" }, `Videos by ${s.owner}`));
  if (size === "s") return h("div", { class: "tile-body" }, top, info, pour("small"));
  if (size === "m") return h("div", { class: "tile-body" }, top, h("div", { class: "st-m" }, h("div", {}, info, links(s, true)), pour()));
  const quote = h("p", { class: "st-quote" }, `“${s.about}”`);
  if (size === "l") return h("div", { class: "tile-body" }, top, info, pour("big"), quote, links(s, true));
  return h("div", { class: "tile-body" }, top, h("div", { class: "st-m xl" }, h("div", {}, info, quote, links(s, true)), pour("big")));
}

/** Erin promotes local businesses (Brad, Dec. 4, 2026): how to ask. The tile's button opens the window here. */
const promote = (s) => h("section", { class: "card st-promote" }, h("div", {}, h("h3", {}, "Promote Your Business"),
  h("p", {}, `${s.owner} helps people promote their businesses. Have a restaurant, shop or event? Get in touch.`),
  h("p", { class: "tile-meta st-contact" }, h("a", { href: `tel:${s.phone.replace(/\D/g, "")}` }, s.phone), h("a", { href: `mailto:${s.email}` }, s.email))),
  h("div", { class: "el-btns" }, h("a", { class: "btn-primary el-call", href: `mailto:${s.email}?subject=${encodeURIComponent("Promote my business")}` }, `✉ Email ${s.owner}`),
    h("a", { class: "pill-btn el-shop-2", href: `tel:${s.phone.replace(/\D/g, "")}` }, "📞 Call")));

/** TikTok's frame for her profile. It tells the page its height, and which TikTok page to open when something in it is pressed. */
function frame(s, box) {
  const f = h("iframe", { class: "st-frame", src: `${TT}/embed/@${s.handle}?lang=en-US`, name: "__tt_embed__southerntea", title: `${s.name} on TikTok: newest videos`,
    sandbox: "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox", allow: "autoplay; encrypted-media; fullscreen", referrerpolicy: "strict-origin-when-cross-origin" });
  const wait = h("p", { class: "tile-meta st-wait", role: "status" }, "Getting her videos from TikTok…");
  let up = false;
  const onMessage = (e) => {
    if (!f.isConnected) return window.removeEventListener("message", onMessage); // the window was closed
    if (e.source !== f.contentWindow || e.origin !== TT) return;
    let d; try { d = typeof e.data === "string" ? JSON.parse(e.data) : e.data; } catch { return; }
    if (d?.height > 100) { up = true; wait.remove(); f.style.height = `${Math.min(900, Math.ceil(d.height))}px`; }
    else if (typeof d?.link === "string" && d.link.startsWith(`${TT}/`)) window.open(d.link, "_blank", "noopener");
  };
  window.addEventListener("message", onMessage);
  setTimeout(() => { if (!up && f.isConnected) fill(wait, "TikTok isn't answering. ", ext(s.tiktok, "See her videos on TikTok ↗")); }, 12000);
  fill(box, wait, f);
}

export function renderTea(s) {
  const root = document.getElementById("southerntea-body"), box = h("div", { class: "st-box" });
  fill(box, h("button", { class: "st-show", type: "button", onclick: () => frame(s, box) }, pour("big"),
    h("span", { class: "btn-primary" }, `▶ Spill the tea: show ${s.owner}'s videos`), h("small", {}, "Loads from TikTok")));
  fill(root,
    h("section", { class: "card el-hero st-hero" }, logo(s, "lg"), h("div", { class: "el-hero-text" }, h("div", { class: "bb-next-label" }, s.topics),
      h("p", { class: "el-tagline" }, `“${s.about}”`),
      s.owner_photo ? h("div", { class: "el-owner-card" }, h("img", { src: s.owner_photo, alt: `${s.owner}, creator of ${s.name}`, loading: "lazy" }),
        h("div", {}, h("b", {}, s.owner), h("span", {}, `Creator, ${s.name}`))) : null),
      h("div", { class: "el-hero-actions" }, links(s))),
    promote(s),
    h("section", { class: "card" }, h("h3", {}, "Newest videos"), box),
    h("p", { class: "note" }, "The videos are ", ext(s.tiktok, `@${s.handle}`), "'s own, in TikTok's player: her most recent, whatever they're about. Nothing loads from TikTok until you press the button; after that, TikTok can see your visit, as on its own site. The description is from her Facebook page."));
}
