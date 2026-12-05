// A Surcee Scents candle, burning: their rocks-glass tumbler (gently bowed sides, a thick clear base, cream coconut-soy
// wax nearly to the rim, one cotton wick) with the label they print on it: SURCEE, a red rule, the scent and its notes,
// CRAFTED IN KANNAPOLIS, NC. The label is the candle the shop features first (build_shops parse_surcee). The flame
// flickers and the glow breathes by transform and opacity only (style.css .cd-*); reduced motion: a still flame.
import { h } from "../ui.js";

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** The first candle on the shop's list: { name, notes, url } ("Cannon (sandalwood, lavender, cotton)"). */
export function featuredCandle(s) {
  const a = (s.arrivals || []).find((x) => /\(.+\)/.test(x.name) && !x.note);
  if (!a) return null;
  const m = a.name.match(/^(.*?)\s*\((.*)\)\s*$/);
  return { name: m[1], notes: m[2].split(/,\s*/), url: a.url, price: a.price };
}

export function candle(s, cls = "") {
  const c = featuredCandle(s), name = (c?.name || "Surcee Scents").toUpperCase(), notes = (c?.notes || []).join(" • ");
  const fit = (t, max) => Math.min(max, 92 / Math.max(6, t.length * 0.62)); // scent names run from "Cannon" to "Quail Woods Christmas"
  const art = h("span", { class: `cd-art ${cls}`, "aria-hidden": "true" });
  art.innerHTML = `<svg viewBox="0 0 120 160" focusable="false">
    <defs>
      <radialGradient id="cd-glow"><stop offset="0" stop-color="#ffcf70" stop-opacity=".55"/><stop offset="1" stop-color="#ffcf70" stop-opacity="0"/></radialGradient>
      <linearGradient id="cd-wax" x1="0" x2="1"><stop offset="0" stop-color="#e9dcc2"/><stop offset=".35" stop-color="#f8f0df"/><stop offset=".7" stop-color="#f4eada"/><stop offset="1" stop-color="#dccdb0"/></linearGradient>
      <linearGradient id="cd-flame" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ff8a1e"/><stop offset=".45" stop-color="#ffc247"/><stop offset="1" stop-color="#fff3c4"/></linearGradient>
      <clipPath id="cd-in"><path d="M17 24C9 62 9 112 18 150Q60 157 102 150C111 112 111 62 103 24Z"/></clipPath>
    </defs>
    <circle class="cd-glow" cx="60" cy="32" r="44" fill="url(#cd-glow)"/>
    <path d="M17 24C9 62 9 112 18 150Q60 157 102 150C111 112 111 62 103 24Z" fill="rgb(255 255 255 / .1)"/>
    <g clip-path="url(#cd-in)"><rect x="0" y="44" width="120" height="90" fill="url(#cd-wax)"/><ellipse cx="60" cy="44" rx="60" ry="4.5" fill="#efe2c9"/><ellipse cx="60" cy="44" rx="14" ry="2" fill="#e6d2ad"/></g>
    <path d="M20 134Q60 139 100 134L102 148Q60 154 18 148Z" fill="rgb(255 255 255 / .22)"/>
    <path d="M20 32C14 66 15 106 22 130" stroke="rgb(255 255 255 / .5)" stroke-width="2.2" fill="none" stroke-linecap="round"/>
    <text x="60" y="68" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="6.2" letter-spacing="1.6" fill="#8a7f72">SURCEE</text>
    <rect x="49" y="71" width="22" height=".8" fill="#c0392b"/>
    <text x="60" y="83" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="${fit(name, 8.5).toFixed(1)}" letter-spacing=".8" fill="#6f665c">${esc(name)}</text>
    <text x="60" y="92" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="${fit(notes, 5.4).toFixed(1)}" fill="#8a7f72">${esc(notes)}</text>
    <text x="60" y="106" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="3.6" letter-spacing=".9" fill="#9a8f82">CRAFTED IN KANNAPOLIS, NC</text>
    <path d="M17 24C9 62 9 112 18 150Q60 157 102 150C111 112 111 62 103 24Z" fill="none" stroke="rgb(255 255 255 / .55)" stroke-width="1.4"/>
    <path d="M60 44V35" stroke="#3a2e24" stroke-width="1.3" stroke-linecap="round"/>
    <g class="cd-flame"><path d="M60 8C64 18 67 26 64 32Q60 37 56 32C53 26 56 18 60 8Z" fill="url(#cd-flame)"/><ellipse cx="60" cy="31" rx="2.2" ry="3.6" fill="#7fb4ff" opacity=".55"/></g>
  </svg>`;
  return c ? h("a", { class: "cd-link", href: c.url, target: "_blank", rel: "noopener", "aria-label": `${c.name} candle (${c.notes.join(", ")})${c.price ? `, ${c.price}` : ""}` }, art,
    h("span", { class: "cd-cap" }, c.name, c.price ? h("small", {}, ` ${c.price}`) : null)) : art;
}
