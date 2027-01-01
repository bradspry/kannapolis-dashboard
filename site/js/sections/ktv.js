// KTV, Kannapolis Talk Television (Dec. 20, 2026): the videos already on the site as cable channels, in a '90s
// cable TV look. Channel 2 is the KTV Guide, like the old cable guide channel: the schedule scrolls up, a video plays
// top right, notices top left. Every other channel is a playlist running on a clock (since data.epoch), so everyone
// tuning in sees the same thing at the same moment; City Council's live stream takes Government over while a meeting
// is on. Under the TV, a wood-grain cable box ("K-TOWN CABLE") with a row of channel keys 2–14 (14 since Dec. 29, 2026): the key for the
// channel that's on stays down; numbers with nothing on them are static. One YouTube player is used throughout and
// handed each video, so sound once turned on stays on (phones mute a new player). The lineup is etl/build_ktv.py.
import { h, fill, CARD } from "../ui.js";
import { openWindow } from "../os.js";
import { fresh as ebayFresh } from "./pickers.js";
import { weather } from "../weather.js";
import { wxPix, moonAge, moonIcon, sunUp } from "../pixwx.js";

const TZ = "America/New_York";
const SLOT = 30 * 60e3;
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const hhmm = (ms) => new Date(ms).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: TZ });
const len = (s) => { s = Math.round(s); const H = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return H ? `${H}:${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}` : `${m}:${String(x).padStart(2, "0")}`; };
/** "2027-01-11T18:00" on Kannapolis' clock, as a moment (Eastern, standard or daylight time). */
const et = (s) => {
  let ms = Date.parse(`${s}:00-05:00`);
  const hr = +new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone: TZ }).format(ms);
  if (hr !== +s.slice(11, 13)) ms -= 3600e3; // daylight time: an hour earlier
  return ms;
};
const shade = { gov: "lt", schools: "nv", ktown: "mr", gem: "mr", ontv: "nv", music: "nv", church: "lt", earn: "mr", swap: "mr", hist: "lt", test: "nv", wx: "nv" };

let K = null, CH = [], EPOCH = 0, GUIDE = 2, EBAY = null, SKY = null;

/** What a channel is showing at time t: { item, offset (s), start (ms), live } */
function onAt(c, t = Date.now()) {
  const L = c.live?.find((x) => t >= et(x.start) && t < et(x.start) + 4 * 3600e3);
  if (L) return { item: { host: "youtube", id: L.id, title: L.title }, offset: 0, start: et(L.start), live: true };
  const loop = c.loop || []; if (!loop.length) return null;
  const total = loop.reduce((a, x) => a + x.dur, 0);
  let pos = (((t - EPOCH) / 1000) % total + total) % total;
  for (const it of loop) { if (pos < it.dur) return { item: it, offset: pos, start: t - pos * 1000 }; pos -= it.dur; }
  return { item: loop[0], offset: 0, start: t };
}
function upNext(c, t = Date.now()) {
  const cur = onAt(c, t); if (!cur || cur.live) return null;
  const at = cur.start + cur.item.dur * 1000;
  return { item: onAt(c, at + 500).item, start: at };
}
const setup = (data) => { K = data; CH = data.channels; EPOCH = Date.parse(data.epoch); GUIDE = data.guide || 2; };
const chan = (id) => CH.find((c) => c.id === id);

// ---------------- the tile: a little TV showing the guide ----------------

/** The tile is the guide channel itself, minus the cable box: notices top left, a show that's on now top right (its
 *  picture: a playing video in a tile would load YouTube's player for every visitor), the schedule scrolling up. */
export function ktvTile(data, size) {
  setup(data);
  const pool = () => CH.filter((c) => !c.soon).map((c) => ({ c, o: onAt(c) })).filter((x) => x.o?.item.host === "youtube");
  let shown = null, info = 0, tick = 0, lastFrom = 0;
  const el = (cls, ...kids) => h("div", { class: cls }, ...kids);
  const infoEl = el("kv-info"), clock = el("kv-cellhd clock"), times = el("t"), reel = el("kv-reel"), tag = el("tag");
  const img = h("img", { alt: "", loading: "lazy", decoding: "async" });
  const tv = h("div", { class: "kv kv-mini", "aria-hidden": "true" },
    el("kv-top", infoEl, el("")), el("kv-grid", el("kv-head", clock, times), el("kv-scroll", reel)), el("kv-vid", img, tag));
  const show = () => { // a show on now, from a different channel than last time
    const p = pool(); if (!p.length) return;
    const others = p.filter((x) => x.c.id !== shown?.c.id), x = (others.length ? others : p)[Math.floor(Math.random() * (others.length || p.length))];
    shown = { c: x.c, it: x.o.item }; img.src = `https://i.ytimg.com/vi/${x.o.item.id}/hqdefault.jpg`; tag.textContent = `${x.c.call} · CH ${x.c.num}`;
  };
  const flip = () => { const L = guideInfo(shown), x = L[info++ % L.length]; infoEl.replaceChildren(...x.map((t, i) => h("div", i === 1 ? { class: "y" } : {}, t))); };
  const draw = () => {
    const now = Date.now(), g = guideRows(now);
    clock.textContent = new Date(now).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: TZ }).replace(/ [AP]M/, "");
    if (g.from !== lastFrom) {
      lastFrom = g.from;
      times.innerHTML = [0, 1, 2].map((i) => `<div class="kv-cellhd">${hhmm(g.from + i * SLOT)}</div>`).join("");
    }
    fillReel(reel, g);
  };
  if (CARD) return ktvCard(tv, img, tag, infoEl, draw);
  show(); draw(); flip();
  const t = setInterval(() => { // stops once the tile is gone (a tab change rebuilds tiles)
    if (!tv.isConnected) { if (tick++ > 5) clearInterval(t); return; }
    tick = 0; const s = Math.floor(Date.now() / 1000);
    if (s % 15 === 0) draw(); if (s % 6 === 0) flip(); if (s % 12 === 0) show(); // a new picture every 12 seconds (Dec 21: 45 was too slow)
  }, 1000);
  return h("div", { class: `tile-body kvt kvt-${size}` }, tv,
    h("ul", { class: "visually-hidden" }, CH.map((c) => h("li", {}, `Channel ${c.num}, ${c.name}`))));
}

/** The share picture (?card=ktv, 1200×630; Dec 21: "best foot forward"): the TV on the guide, held still on whole
 *  rows, Dale Earnhardt's 1998 Daytona 500 in the corner, and beside it the whole lineup, 2–14, on the wood-grain box. */
function ktvCard(tv, img, tag, infoEl, draw) {
  draw();
  const earn = chan("earn"), it = earn?.loop?.[0] || CH.find((c) => c.loop?.[0]?.host === "youtube")?.loop[0];
  if (it) { img.loading = "eager"; img.src = `https://i.ytimg.com/vi/${it.id}/hqdefault.jpg`; tag.textContent = `${(earn || CH[0]).call} · CH ${(earn || CH[0]).num}`; }
  infoEl.replaceChildren(...["Welcome to", "KTV", "Kannapolis Talk", "Television"].map((t, i) => h("div", i === 1 ? { class: "y big" } : {}, t)));
  const line = [{ num: GUIDE, call: "GUIDE", name: "KTV Guide" }, ...CH].sort((a, b) => a.num - b.num);
  const box = h("div", { class: "kvc-box" },
    h("div", { class: "kvc-brand" }, "K-TOWN CABLE"),
    h("div", { class: "kvc-win", style: `--rows:${Math.ceil(line.length / 2)}` }, line.map((c) => h("div", { class: "kvc-ch" }, h("b", {}, String(c.num)), h("i", {}, c.call), h("span", {}, c.name)))));
  return h("div", { class: "tile-body kvt-card" }, h("div", { class: "kvc-tv" }, tv), box);
}

// ---------------- the window: the TV and the cable box ----------------

// The cable box's keys go down with a chonky mechanical clonk (Dec 21, 2026), made on the spot with Web Audio,
// no sound file: a sharp click as the key goes down and, for a channel key, a
// second click as the key that was down pops up (the thud that began it came out: Dec 21). It's the box, not the TV, so MUTE doesn't silence it.
let ac = null;
function clonk(latch) {
  try {
    ac ||= new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === "suspended") ac.resume();
    const t = ac.currentTime + 0.005, out = ac.createGain(); out.gain.value = 0.8; out.connect(ac.destination);
    const click = (at, freq, vol, ms) => { // a burst of noise through a band-pass: plastic on plastic
      const n = Math.round(ac.sampleRate * ms / 1000), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
      const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      s.buffer = buf; f.type = "bandpass"; f.frequency.value = freq; f.Q.value = 1.2; g.gain.value = vol;
      s.connect(f).connect(g).connect(out); s.start(at);
    };
    click(t, 1300, 3.6, 30); // the key going down: deep and loud (no thud; Dec 21)
    click(t + 0.003, 3400, 1.4, 10); // its edge
    if (latch) click(t + 0.07, 2200, 1.5, 16); // the old key letting go
  } catch { /* no Web Audio: a silent box */ }
}

const S = { still: false, cg: null, signing: false, signT: 0, tuned: null, key: "", hold: null, sound: false, vol: 100, ready: false, q: [], off: false, timers: [], now: null, osdT: 0, banT: 0, digits: "", digT: 0, start: null };
const $ = (sel) => document.getElementById("ktv-body")?.querySelector(sel);
const alive = () => !!$("#kv")?.closest("dialog[open]");
const isStatic = () => typeof S.tuned === "string" && /^n\d+$/.test(S.tuned);

// YouTube's player takes commands once it says it's ready; before that they wait (or they're lost)
const ytSend = (func, args) => $("#kvv > iframe")?.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args }), "*");
/** Whether the screen should be playing the YouTube player now: not on a text channel (Swap 'N Shop, Local Weather),
 *  the test pattern, static, color bars, a Vimeo video, or with the set off. */
const ytWanted = () => !S.off && !S.cg && !S.still && !isStatic() && !$("#kvvm")?.childElementCount && !chan(S.tuned)?.soon;
const yt = (func, args = []) => {
  if (!S.ready) {
    if (func === "loadVideoById") S.q = S.q.filter((q) => q[0] !== "loadVideoById");
    if (func === "pauseVideo") S.q = S.q.filter((q) => q[0] !== "loadVideoById" && q[0] !== "playVideo"); // tuned away before it loaded: don't load it at all
    S.q.push([func, args]); return;
  }
  ytSend(func, args);
};
const vm = (method, value) => $("#kvvm iframe")?.contentWindow?.postMessage(JSON.stringify({ method, value }), "https://player.vimeo.com");
const vimeoSrc = (it, offset) => `https://player.vimeo.com/video/${it.id}?autoplay=1&muted=${S.sound ? 0 : 1}&playsinline=1&dnt=1&api=1#t=${Math.max(0, Math.floor(offset))}s`;

addEventListener("message", (e) => {
  if (typeof e.data !== "string" || !alive()) return;
  if (!S.ready && /onReady|initialDelivery/.test(e.data)) {
    S.ready = true; const q = S.q; S.q = []; q.forEach(([f, a]) => ytSend(f, a));
    if (!ytWanted()) ytSend("pauseVideo"); // tuned away while it loaded (Dec. 29, 2026: 14's game kept playing under 13's weather)
  }
  if (e.data.includes("playerState")) { // a video ended: the channel moves on; on the guide, the preview picks another
    try { const d = JSON.parse(e.data); if (d.info?.playerState === 1 && !ytWanted()) ytSend("pauseVideo"); // started playing on a channel with no video: stop it
    if (d.info?.playerState === 0) { if (S.signing) endSignOff(); else if (S.tuned) { S.hold = null; S.key = ""; setTimeout(playNow, 400); } else pick(); } } catch { /* not the player */ }
  }
});

function snow(ms = 650) {
  const cv = $("#kvsnow"); if (!cv) return;
  const x = cv.getContext("2d"), img = x.createImageData(cv.width, cv.height), end = performance.now() + ms;
  cv.hidden = false;
  const f = (t) => {
    for (let i = 0; i < img.data.length; i += 4) { const v = Math.random() * 255 | 0; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
    x.putImageData(img, 0, 0);
    if ((t < end || isStatic()) && alive()) requestAnimationFrame(f); else cv.hidden = true;
  };
  requestAnimationFrame(f);
}
// A little static over the test pattern: one noise tile drawn once, then slid about by CSS steps (compositor only)
let noiseURL = "";
function snowTile() {
  const tn = $("#kvtn"); if (!tn) return;
  if (!noiseURL) {
    const cv = document.createElement("canvas"); cv.width = cv.height = 128;
    const x = cv.getContext("2d"), img = x.createImageData(128, 128);
    for (let i = 0; i < img.data.length; i += 4) { const v = Math.random() * 255 | 0; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
    x.putImageData(img, 0, 0); noiseURL = cv.toDataURL();
  }
  tn.firstChild.style.backgroundImage = `url(${noiseURL})`;
}
function osd(txt, ms = 3500) { const o = $("#kvosd"); if (!o) return; o.textContent = txt; o.hidden = false; clearTimeout(S.osdT); S.osdT = setTimeout(() => { o.hidden = true; }, ms); }

function banner(c, ms = 7000) {
  const b = $("#kvban"); if (!b || !c) return;
  const held = S.hold && S.hold.c.id === c.id, o = c.soon ? null : held ? { item: S.hold.it, start: S.hold.t0, held: true } : onAt(c);
  const n = o && !o.live && !o.held && (c.loop || []).length > 1 ? upNext(c) : null; // a one-show channel has no "next"
  const when = !o ? "" : o.live ? "Live now" : o.held ? `Until ${hhmm(o.start + o.item.dur * 1000)}, then back to the channel's schedule`
    : o.item.dur < 300 ? `${hhmm(o.start)} · ${len(o.item.dur)}` : `${hhmm(o.start)} – ${hhmm(o.start + o.item.dur * 1000)}`;
  b.innerHTML = `<div class="kb-ch">${c.num}<br>${esc(c.call)}</div><div class="kb-tx"><div class="y">${esc(c.name)}</div>` +
    (o ? `<div>${esc(o.item.title)}</div>${o.item.meta && (c.id === "gem" || c.id === "wond") ? `<small>${esc(o.item.meta)}</small>` : ""}<small>${esc(when)}${n ? ` · Next: ${esc(n.item.title)} at ${hhmm(n.start)}` : ""}</small>` : "<div>Coming soon</div>") +
    (o && !o.live ? `<div class="kb-btns"><button type="button" class="kb-rew" data-a11y-own data-act="rew" aria-label="Rewind: start this video over" title="Rewind">◀◀</button>${(c.loop || []).length > 1 ? '<button type="button" class="kb-rew" data-a11y-own data-act="next" aria-label="Fast forward: the next video" title="Fast forward">▶▶</button>' : ""}</div>` : "") + "</div>";
  b.hidden = false; clearTimeout(S.banT); S.banT = setTimeout(() => { b.hidden = true; }, ms);
}

/** The guide's preview, top right: a random YouTube video from any channel, at a random point. */
function pick() {
  if (S.tuned || !alive()) return;
  const pool = CH.filter((c) => !c.soon).flatMap((c) => (c.loop || []).filter((x) => x.dur > 60 && x.host === "youtube").map((it) => ({ c, it })));
  if (!pool.length) return;
  const p = pool[Math.floor(Math.random() * pool.length)];
  const off = (p.it.skip || 0) + (p.it.dur > 240 ? Math.floor(Math.random() * (p.it.dur - 120)) : 0);
  S.now = { ...p, t0: Date.now() - (off - (p.it.skip || 0)) * 1000 }; // t0: when the show (from its starting point) began
  const box = $("#kvv"); if (!box) return;
  box.dataset.ch = p.c.id;
  $("#kvt").textContent = `${p.c.call} · CH ${p.c.num}`;
  if (box.querySelector("iframe")) { yt("loadVideoById", [{ videoId: p.it.id, startSeconds: off }]); if (S.sound) { yt("unMute"); yt("setVolume", [S.vol]); } return; }
  S.ready = false; S.q = [];
  const fr = document.createElement("iframe");
  fr.src = `https://www.youtube-nocookie.com/embed/${p.it.id}?autoplay=1&mute=1&playsinline=1&controls=0&disablekb=1&iv_load_policy=3&rel=0&enablejsapi=1&origin=${encodeURIComponent(location.origin)}${off ? `&start=${off}` : ""}`;
  fr.allow = "autoplay; encrypted-media"; fr.tabIndex = -1; fr.title = "KTV";
  fr.addEventListener("load", () => {
    let n = 0;
    const hi = () => { if (S.ready || n++ > 40 || !fr.isConnected) return; fr.contentWindow.postMessage(JSON.stringify({ event: "listening" }), "*"); setTimeout(hi, 250); };
    hi(); if (S.sound && ytWanted()) { yt("unMute"); yt("setVolume", [S.vol]); yt("playVideo"); } // not after tuning to a channel with no video
  });
  box.prepend(fr);
}

// ---- Swap 'N Shop (channel 11): the old cable text channel of classified ads, a page every 8 seconds. The pages are the
// Shopping tab's items as etl/build_ktv.py lays them out; eBay's vintage Kannapolis listings join them only while
// they're fresh enough to show (eBay's six hours). An ad is a link to the thing on the shop's own site.
const PAGE = 8;
const AD_TOP = "K-TOWN CABLE SWAP 'N SHOP";
function ebayPages(t) {
  if (!ebayFresh(EBAY)) return [];
  const all = [...(EBAY.kannapolis?.items || []), ...(EBAY.cannon?.items || [])].filter((x) => x.title && x.price);
  if (!all.length) return [];
  const asOf = new Date(EBAY.fetched).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: TZ });
  const pass = Math.floor((t - EPOCH) / 600e3), out = [{ slate: "ebay", asOf }]; // a different few each time round
  for (let i = 0; i < 7; i++) {
    const a = all[(pass * 14 + i * 2) % all.length], b = all[(pass * 14 + i * 2 + 1) % all.length];
    out.push({ shop: "For sale on eBay", call: `Listings as of ${asOf}`, ads: [a, b].map((x) => ({ t: x.title, p: x.price, u: x.url })) });
  }
  return out;
}
function cgPage(p) {
  const up = (x) => esc(String(x).toUpperCase());
  const top = `<div class="cg-hd">${esc(AD_TOP)}</div>`;
  if (p.slate === "title") return `${top}<div class="cg-big">SWAP 'N' SHOP</div><div class="cg-body"><div>WHAT'S FOR SALE IN KANNAPOLIS SHOPS.</div><div>NEW ARRIVALS AND FAVORITES</div><div>FROM THE SHOPS' OWN WEBSITES.</div><div>TAP AN AD TO SEE IT.</div></div><div class="cg-big cg-mid">SHOP LOCAL</div><div class="cg-small">LIMIT... 3 ITEMS... PER PAGE</div>`;
  if (p.slate === "notice") return `${top}<div class="cg-rule">SPECIAL NOTICE...</div><div class="cg-plain">K-TOWN CABLE SHALL NOT BE HELD RESPONSIBLE FOR TYPOGRAPHICAL OR ANY OTHER ERRORS OR OMISSIONS. PRICES ARE THE SHOPS' OWN, FROM THEIR WEBSITES, AND MAY HAVE CHANGED.</div><div class="cg-rule"></div>`;
  if (p.slate === "ebay") return `${top}<div class="cg-big">PICKERS' CORNER</div><div class="cg-body"><div>VINTAGE KANNAPOLIS</div><div>AND CANNON MILLS FINDS</div><div>FOR SALE ON EBAY.</div><div>KTV DOESN'T SELL THEM.</div></div><div class="cg-big cg-mid">AS OF ${esc(p.asOf)}</div>`;
  const ad = (a) => `<${a.u ? `a class="cg-ad" href="${esc(a.u)}" target="_blank" rel="noopener"` : 'div class="cg-ad"'}><span>${up(a.t)}</span>, ${up(a.p)}</${a.u ? "a" : "div"}>`;
  return `${top}<div class="cg-rule"></div><div class="cg-ads">${p.ads.map(ad).join("")}</div><div class="cg-call"><b class="cg-shop">${up(p.shop)}</b>${p.call ? `<br>${p.call.split(" · ").map((x) => `<span class="nw">${up(x)}</span>`).join(" · ")}` : ""}</div><div class="cg-rule"></div>`;
}
// ---- Local Weather (channel 14; 13 until Dec. 31, 2026): the old cable weather channel's text pages, with the music under them. Drawn here
// from the live National Weather Service forecast the Weather widget reads (weather.js: the latest observation at
// Concord Regional Airport, the hourly and 7-day forecasts, active alerts for Kannapolis), so it's as fresh as that
// widget; before the live data comes in, the forecast saved at the last build, said so on the credit page.
const OFFICE = { GSP: "GREENVILLE-SPARTANBURG" };
const wxTime = (d) => d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: TZ });
function wxChunks(txt, max = 100) { // a long forecast split at sentences, a page each
  const out = [""];
  for (const x of String(txt).match(/[^.!?]+[.!?]*\s*/g) || []) { if (out.at(-1) && (out.at(-1) + x).length > max) out.push(""); out[out.length - 1] += x; }
  return out.map((x) => x.trim()).filter(Boolean);
}
function wxPages(c) {
  const w = weather(); if (!w) return [{ wx: "off" }];
  const out = [];
  // each alert's own words, a page at a time (Dec. 24, 2026: "channel 13 weather says there's a special weather
  // statement but never shows the actual statement"): the WHAT section when the alert is written in sections, else its
  // whole description (a Special Weather Statement is one paragraph), else the headline
  for (const a of w.alerts.slice(0, 3)) {
    const text = a.parts?.what || String(a.description || "").replace(/\s+/g, " ").trim() || a.headline || "";
    // a sentence longer than a page goes on over the next, at a word, never cut off with "..."
    const words = (t, max) => t.split(" ").reduce((o, w) => { if (o.at(-1) && (o.at(-1) + " " + w).length > max) o.push(w); else o[o.length - 1] = o.at(-1) ? `${o.at(-1)} ${w}` : w; return o; }, [""]);
    const pages = wxChunks(text, 100).flatMap((t) => (t.length > 110 ? words(t, 100) : [t])).slice(0, 8); // 100 letters, a size smaller (.kw-paged): three lines and the sender inside the panel, at every width (the owner's screenshot, Dec. 24: 150 ran onto the crawl)
    pages.forEach((t, i) => out.push({ wx: "alert", a, t, i, n: pages.length }));
  }
  if (w.current) out.push({ wx: "now", c: w.current, st: w.meta?.station?.name });
  if (c.radar) out.push({ wx: "radar", keep: "radar", m: c.radar }, { wx: "radar", keep: "radar", m: c.radar }); // two pages' time, one loop on
  w.periods.slice(0, 3).forEach((p) => wxChunks(p.detail).forEach((t) => out.push({ wx: "local", name: p.name, t })));
  // the Weather Service calls some hours before sunrise "Sunny"; in the dark they're "Clear" (Dec. 24, 2026, after
  // TONIGHT read SUNNY under the Moon): the hour's own label and the TONIGHT box both
  const night = (t) => String(t).replace(/^(Mostly |Partly )?Sunny$/i, (m, q) => (q?.trim().toLowerCase() === "partly" ? "Partly Cloudy" : `${q || ""}Clear`));
  const hrs = w.hourly.filter((_, i) => i % 2 === 0).slice(0, 6).map((x) => (sunUp(35.4874, -80.6217, x.time.getTime()) ? x : { ...x, text: night(x.text) }));
  // beside the hours, the forecast period they mostly fall in ("Tonight") and its commonest condition over those hours
  const mid = hrs[Math.floor(hrs.length / 2)], per = mid && [...w.periods].reverse().find((q) => q.start <= mid.time);
  const tally = {}; hrs.forEach((x) => { tally[x.text] = (tally[x.text] || 0) + 1; });
  const most = Object.entries(tally).sort((a, b) => b[1] - a[1])[0]?.[0];
  if (hrs.length) out.push({ wx: "hourly", hrs, sum: most && { name: per?.name || "Next 12 hours", text: most, t: mid.time } });
  const days = w.days.filter((d) => d.day);
  for (let i = 0; i < Math.min(days.length, 6); i += 3) out.push({ wx: "ext", days: days.slice(i, i + 3) });
  if (moonAge(SKY?.phases) != null) out.push({ wx: "moon" });
  out.push({ wx: "credit", w });
  return out;
}
// The Doppler radar: NOAA's national mosaic of the National Weather Service's NEXRAD (WSR-88D) Doppler radars, base
// reflectivity, the same one the Weather widget animates, asked for small (chunky, like the old sets) for the map's box
// over the past hour, a frame every 10 minutes, a frame a second with the latest held; the map is the Census's county
// and state lines (etl/ktv_radar_map.py)
const RADAR = "https://opengeo.ncep.noaa.gov/geoserver/conus/conus_bref_qcd/ows?service=WMS&version=1.1.1&request=GetMap&layers=conus_bref_qcd&styles=&srs=EPSG:4326&format=image/png&transparent=true";
const up = (x) => esc(String(x ?? "").toUpperCase());
function radarHTML(m) {
  const step = 600e3, end = Math.floor(Date.now() / step) * step, rw = 200, rh = Math.round(rw * m.h / m.w);
  const imgs = Array.from({ length: 7 }, (_, k) => {
    const t = new Date(end - (6 - k) * step), latest = k === 6;
    const src = `${RADAR}&bbox=${m.bbox.join(",")}&width=${rw}&height=${rh}${latest ? "" : `&time=${t.toISOString().slice(0, 19)}Z`}`;
    return `<img alt="" data-t="${latest ? "NOW" : esc(wxTime(t))}" src="${esc(src)}" onerror="this.remove()">`;
  }).join("");
  const town = (t, i) => `<g class="${i ? "" : "home"}"><rect x="${t.x - 5}" y="${t.y - 5}" width="10" height="10"/><text x="${t.x + 10}" y="${t.y + 8}">${up(t.name)}</text></g>`;
  return `<div class="kw-radar">${imgs}<svg viewBox="0 0 ${m.w} ${m.h}" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path class="co" d="${m.counties}"/><path class="st" d="${m.states}"/>${m.towns.map(town).join("")}</svg><div class="kw-rt"></div><div class="kw-rc">NOAA/NWS</div></div>`;
}
function radarTick(box) {
  const imgs = [...box.querySelectorAll(".kw-radar img")]; if (!imgs.length) return;
  const n = imgs.length, k = Math.min(Math.floor(Date.now() / 1000) % (n + 3), n - 1); // a frame a second, the latest held 4
  imgs.forEach((im, j) => im.classList.toggle("on", j === k));
  const rt = box.querySelector(".kw-rt"); if (rt) rt.textContent = imgs[k].dataset.t;
}
// The Moon: tonight's, then the next two of the four principal phases, from the U.S. Naval Observatory's list in sky.json
// (the Night Sky widget's); tonight's lit share and phase are worked out from the last new moon on that list
const SYN = 29.530588853;
const PH_AGE = { "New Moon": 0, "First Quarter": SYN / 4, "Full Moon": SYN / 2, "Last Quarter": (3 * SYN) / 4 };
function moonNow(age) {
  const lit = Math.round(((1 - Math.cos((2 * Math.PI * age) / SYN)) / 2) * 100);
  const near = Object.entries(PH_AGE).find(([, a]) => Math.min(Math.abs(age - a), SYN - Math.abs(age - a)) < 1);
  return { lit, name: near ? near[0] : age < SYN / 4 ? "Waxing Crescent" : age < SYN / 2 ? "Waxing Gibbous" : age < (3 * SYN) / 4 ? "Waning Gibbous" : "Waning Crescent" };
}
function moonHTML() {
  const age = moonAge(SKY.phases), now = moonNow(age), today = new Date().toLocaleDateString("en-CA", { timeZone: TZ });
  const next = SKY.phases.filter((p) => p.date > today).slice(0, 2);
  const d8 = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const card = (name, icon, when) => `<div><b>${up(name)}</b>${icon}<i>${up(when)}</i></div>`;
  return `<div class="kw-ext kw-moon">${card("Tonight", moonIcon(age, `Tonight's Moon, ${now.name}, ${now.lit}% lit`), `${now.lit}% LIT`)}${next.map((p) => card(p.phase.replace(" Quarter", " Qtr"), moonIcon(PH_AGE[p.phase] ?? 0, p.phase), d8(p.date))).join("")}</div>`;
}
const WX_TITLE = { moon: "MOON PHASES", radar: "DOPPLER RADAR", off: "LOCAL WEATHER", alert: "WEATHER BULLETIN", now: "CURRENT CONDITIONS", local: "LOCAL FORECAST", hourly: "HOURLY FORECAST", ext: "EXTENDED FORECAST", credit: "LOCAL WEATHER" };
/** The NWS's longer short forecasts cut down to fit a card, the way the old weather screens abbreviated ("Mostly Sunny
 *  then Slight Chance Light Rain" is MOSTLY SUNNY / CHANCE RAIN). */
const wxShort = (t = "") => t.replace(/Slight Chance/gi, "Chance").replace(/\bLight (Rain|Snow)/gi, "$1")
  .replace(/(Showers And )?Thunderstorms/gi, "T-Storms").replace(/Rain Showers/gi, "Showers").replace(/\s+then\s+/gi, " / ");
const wxDay = (d) => d.toLocaleDateString("en-US", { timeZone: TZ }) === new Date().toLocaleDateString("en-US", { timeZone: TZ }) ? "TODAY" : d.toLocaleDateString("en-US", { weekday: "short", timeZone: TZ });
/** The crawl along the bottom: now, then the next few forecasts in brief. */
function wxTicker() {
  const w = weather(); if (!w) return "K-TOWN CABLE LOCAL WEATHER";
  const c = w.current, bits = ["K-TOWN CABLE LOCAL WEATHER"];
  if (c) bits.push(`KANNAPOLIS NOW: ${c.temp}° ${c.text}`);
  for (const p of w.periods.slice(0, 4)) bits.push(`${p.name}: ${p.text}, ${p.isDay ? "HIGH" : "LOW"} ${p.temp}°`);
  return bits.join("  \u2022  ").toUpperCase();
}
function wxClock() {
  const d = new Date();
  return `${d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit", timeZone: TZ })}<br>${esc(d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: TZ }))}`;
}
function wxPage(p) {
  const deg = (x) => (x == null ? "--" : `${x}°`);
  let body = "";
  if (p.wx === "radar") body = radarHTML(p.m);
  if (p.wx === "moon") body = moonHTML();
  if (p.wx === "off") body = `<div class="kw-msg">WEATHER INFORMATION<br>IS NOT AVAILABLE<br>AT THIS TIME</div>`;
  if (p.wx === "alert") {
    const a = p.a, what = p.t ?? a.parts?.what ?? a.headline ?? "", more = p.n > 1 ? ` · ${p.i + 1} OF ${p.n}` : "";
    body = `<div class="kw-alert"><div class="kw-ev${String(a.event).length > 18 ? " long" : ""}">${up(a.event)}</div>${a.ends ? `<div>UNTIL ${up(wxTime(a.ends))} ${up(a.ends.toLocaleDateString("en-US", { weekday: "short", timeZone: TZ }))}</div>` : ""}<div class="kw-what${p.t != null ? " kw-paged" : ""}">${up(p.t != null || what.length <= 160 ? what : `${what.slice(0, 157).replace(/\s+\S*$/, "")}...`)}</div><small>${up(a.sender || "National Weather Service")}${more}</small></div>`;
  }
  if (p.wx === "now") {
    const c = p.c, feels = c.feels != null && Math.abs(c.feels - c.temp) >= 3 ? c.feels : null;
    body = `<div class="kw-now"><div class="kw-big">${wxPix(c.text, sunUp(35.4874, -80.6217), moonAge(SKY?.phases))}<span>${deg(c.temp)}</span></div><div class="kw-sky">${up(c.text)}</div>
      <dl>${c.humidity != null ? `<dt>HUMIDITY</dt><dd>${c.humidity}%</dd>` : ""}${c.wind ? `<dt>WIND</dt><dd>${up(c.wind)}</dd>` : ""}${feels != null ? `<dt>${c.feels < c.temp ? "WIND CHILL" : "HEAT INDEX"}</dt><dd>${deg(feels)}</dd>` : ""}</dl>
      <small>${c.observed ? `${up(p.st || "Concord Regional Airport")} · ${up(wxTime(c.time))}` : "FROM THE HOURLY FORECAST"}</small></div>`;
  }
  if (p.wx === "local") body = `<div class="kw-text"><span class="kw-y">${up(p.name)}...</span>${up(p.t)}</div>`;
  if (p.wx === "hourly") body = `<div class="kw-hrly"><div class="kw-hrs">${p.hrs.map((x) => `<div><b>${up(wxTime(x.time).replace(":00", ""))}</b><i>${deg(x.temp)}</i><span>${up(x.text)}</span><em>${x.pop ? `${x.pop}%` : ""}</em></div>`).join("")}${p.hrs.some((x) => x.pop) ? '<small class="kw-key">CHANCE OF RAIN AT RIGHT</small>' : ""}</div>${p.sum ? `<div class="kw-sum"><b>${up(p.sum.name)}</b>${wxPix(p.sum.text, sunUp(35.4874, -80.6217, p.sum.t.getTime()), moonAge(SKY?.phases, p.sum.t.getTime()))}<span>${up(p.sum.text)}</span></div>` : ""}</div>`;
  if (p.wx === "ext") body = `<div class="kw-ext">${p.days.map((d) => `<div><b>${up(wxDay(d.day.start))}</b>${wxPix(d.day.text, true)}<span class="${wxShort(d.day.text).length > 14 ? "long" : ""}">${up(wxShort(d.day.text))}</span><i><small>HI</small> ${deg(d.hi)}</i><i><small>LO</small> ${deg(d.lo)}</i></div>`).join("")}</div>`;
  if (p.wx === "credit") {
    const w = p.w, off = OFFICE[w.meta?.office] || w.meta?.office || "";
    body = `<div class="kw-msg">FORECASTS FROM THE<br>NATIONAL WEATHER SERVICE<br>${off ? `${up(off)} OFFICE<br>` : ""}<small>${w.source === "live" ? `UPDATED ${up(wxTime(w.fetched))}` : "SAVED FORECAST: LIVE DATA UNAVAILABLE"}</small></div>`;
  }
  return `<div class="kw-hd"><div class="kw-t"><small>KANNAPOLIS</small>${WX_TITLE[p.wx]}</div><div class="kw-clk">${wxClock()}</div></div><div class="kw-bd">${body}</div>`;
}

function cgDraw() {
  const box = $("#kvcg"); if (!box || box.hidden || !S.cg) return;
  const { c, it, t0 } = S.cg, now = Date.now(), el = (now - t0) / 1000;
  if (S.hold && S.hold.it === it && el >= it.dur) { S.hold = null; S.key = ""; return playNow(); } // a rewound or chosen segment ran out
  const wx = c.id === "wx";
  const pages = wx ? wxPages(c) : [...(c.pages || []), ...ebayPages(now)]; if (!pages.length) return;
  const n = pages.length, i = ((Math.floor(el / PAGE) % n) + n) % n;
  if (wx) { // the pages change inside a frame that stays, so the crawl along the bottom runs on uninterrupted
    if (!box.querySelector(".kw")) {
      box.innerHTML = '<div class="kw"><div class="kw-pg"></div><div class="kw-ft"><span class="kw-tk"></span></div></div>';
      delete box.dataset.i; delete box.dataset.keep;
      const tk = box.querySelector(".kw-tk");
      // the words twice, end to end, sliding half their length and starting over: a crawl with no gap. New words wait
      // for the loop to come round, so it never jumps; the speed is the same on any size screen
      const set = () => {
        const t = `${wxTicker()}  \u2022  `; tk.dataset.t = t; tk.textContent = t + t;
        // restarted from the start with its new length's speed: changing the speed of a running crawl jumps it partway (Dec. 29, 2026)
        tk.style.animation = "none"; void tk.offsetWidth; tk.style.animation = "";
        tk.style.animationDuration = `${(tk.offsetWidth / 2 / (tk.parentElement.offsetWidth * 0.08)).toFixed(1)}s`;
      };
      set(); tk.addEventListener("animationiteration", () => { if (tk.dataset.t !== `${wxTicker()}  \u2022  `) set(); });
    }
    const same = box.dataset.i === String(i) && box.dataset.n === String(n), kept = !same && pages[i].keep && pages[i].keep === box.dataset.keep;
    box.dataset.i = i; box.dataset.n = n;
    if (same || kept) { const k = box.querySelector(".kw-clk"); if (k) k.innerHTML = wxClock(); radarTick(box); return; } // a page on two pages' time stays
    box.dataset.keep = pages[i].keep || ""; box.querySelector(".kw-pg").innerHTML = wxPage(pages[i]); radarTick(box); return;
  }
  if (box.dataset.i === String(i) && box.dataset.n === String(n)) return;
  box.dataset.i = i; box.dataset.n = n; box.innerHTML = `<div class="cg-page cg-c${i % 6}">${cgPage(pages[i])}</div>`; // the bars change color page to page
}
const cgOff = () => { const b = $("#kvcg"); if (b) { b.hidden = true; b.innerHTML = ""; delete b.dataset.i; } S.cg = null; const tp = $("#kvtp"); if (tp) tp.hidden = true; const tn = $("#kvtn"); if (tn) tn.hidden = true; S.still = false; music(); };
// Music under the ads, as the old text channels had: "Local Forecast - Elevator" by Kevin MacLeod (incompetech.com),
// Licensed under Creative Commons: By Attribution 4.0 License, http://creativecommons.org/licenses/by/4.0/ (a copy
// re-encoded smaller in site/audio/). It plays only while the sound is on, like every channel.
const MUSIC = "audio/local-forecast-elevator.m4a";
// Local Weather has its own: "Smooth Lovin" by Kevin MacLeod (incompetech.com), Licensed under Creative Commons: By
// Attribution 4.0 License, http://creativecommons.org/licenses/by/4.0/ (re-encoded smaller in site/audio/)
const MUSIC_WX = "audio/smooth-lovin.m4a";
let tune$ = null;
// The test pattern's tone: the card "was often accompanied by an audio test tone" (Wikipedia, "Indian-head test pattern"),
// typically a sine wave (Wikipedia, "Test card"); 1,000 Hz is our pick. Quiet, only while the sound is on
let toneO = null;
function tone(on) {
  if (!on) { if (toneO) { try { toneO.stop(); } catch { /* stopped */ } toneO = null; } return; }
  if (toneO) return;
  ac ||= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === "suspended") ac.resume();
  const g = ac.createGain(); g.gain.value = 0.035; g.connect(ac.destination);
  toneO = ac.createOscillator(); toneO.type = "sine"; toneO.frequency.value = 1000; toneO.connect(g); toneO.start();
}
function music(unlock = false) {
  tone(!!S.still && S.sound && !S.off && alive());
  const on = !!S.cg && S.sound && !S.off && alive();
  if (!tune$ && !on && !unlock) return;
  const src = S.cg?.c.id === "wx" ? MUSIC_WX : MUSIC;
  if (!tune$) { tune$ = new Audio(src); tune$.loop = true; tune$.preload = "none"; }
  else if (on && !tune$.src.endsWith(src)) { tune$.pause(); tune$.src = src; } // each text channel its own tune
  tune$.volume = Math.min(1, S.vol / 100) * 0.6;
  if (on) { if (tune$.paused) tune$.play().catch(() => {}); }
  else if (unlock && tune$.paused) { // phones allow sound only from a tap: start it once then, silently (Dec. 29, 2026: a key press on a fresh load let channel 11's tune be heard)
    tune$.play().catch(() => {}); tune$.pause(); // started and stopped in the same tap: allowed from now on, and nothing heard
  }
  else tune$.pause();
}

/** Keep the tuned channel's player on what it should be showing. */
function playNow() {
  const c = chan(S.tuned); if (!c) return;
  const bars = $("#kvbars"), vmBox = $("#kvvm");
  if (c.soon) { cgOff(); bars.hidden = false; bars.innerHTML = `<div>${c.num} ${esc(c.call)}</div><div class="y">${esc(c.name)}</div><div>Coming soon</div>`; yt("pauseVideo"); vmBox.innerHTML = ""; S.key = "bars"; return; }
  bars.hidden = true;
  const play = (it, offset) => {
    cgOff();
    if (it.host === "still") { yt("pauseVideo"); vmBox.innerHTML = ""; const tp = $("#kvtp"); if (tp.getAttribute("src") !== it.src) tp.src = it.src; tp.alt = it.meta || it.title; tp.hidden = false; snowTile(); $("#kvtn").hidden = false; S.still = true; music(); return; }
    if (it.host === "cg") { yt("pauseVideo"); vmBox.innerHTML = ""; S.cg = { c, it, t0: Date.now() - offset * 1000 }; $("#kvcg").hidden = false; music(); return cgDraw(); }
    offset += it.skip || 0; // a video that starts partway in (the schedule counts from there)
    if (it.host === "vimeo") { yt("pauseVideo"); vmBox.innerHTML = `<iframe src="${vimeoSrc(it, offset)}" allow="autoplay; fullscreen" tabindex="-1" title="${esc(it.title)}"></iframe>`; }
    else { vmBox.innerHTML = ""; yt("loadVideoById", [{ videoId: it.id, startSeconds: Math.floor(offset) }]); if (S.sound) { yt("unMute"); yt("setVolume", [S.vol]); } }
  };
  if (S.hold && S.hold.c.id === c.id) {
    if (S.key === "hold") return;
    S.key = "hold";
    if (S.hold.load) play(S.hold.it, 0); // a show picked in the guide, rewound or fast-forwarded to: from its start
    else { vmBox.innerHTML = ""; if (S.sound) yt("unMute"); yt("playVideo"); } // the preview, kept on where it was
    return;
  }
  const o = onAt(c), key = `${c.id}:${o.item.id}@${Math.round(o.start / 1000)}`;
  if (key === S.key) return;
  S.key = key; play(o.item, o.offset);
}

function tune(id) {
  stopSignOff();
  if (/^n\d+$/.test(id)) { // a number with nothing on it: static, like an empty cable channel
    const was = S.tuned; S.hold = null; S.tuned = id; S.key = "";
    $("#kv").classList.add("tuned"); $("#kvs").hidden = true;
    yt("pauseVideo"); $("#kvvm").innerHTML = ""; cgOff(); $("#kvbars").hidden = true; $("#kvban").hidden = true;
    if (was !== id) snow(); osd(id.slice(1), 3000); sync(); return;
  }
  const c = chan(id); if (!c) return;
  if (isStatic()) { S.tuned = null; $("#kvsnow").hidden = true; }
  const first = S.tuned !== id;
  if (S.hold && S.hold.c.id !== id) S.hold = null;
  S.tuned = id; $("#kv").classList.add("tuned"); $("#kvs").hidden = true;
  if (first) { S.key = ""; snow(); osd(`${c.num} ${c.call}`, 4000); setTimeout(() => banner(c), 700); }
  playNow(); sync();
}
function toGuide() {
  stopSignOff();
  if (!S.tuned) return;
  S.tuned = null; S.key = ""; S.hold = null;
  $("#kv").classList.remove("tuned"); $("#kvs").hidden = false;
  ["#kvosd", "#kvban", "#kvbars"].forEach((s) => { $(s).hidden = true; }); $("#kvvm").innerHTML = ""; cgOff();
  snow(350); pick(); yt("playVideo"); sync();
}
/** The cable box's top key: the highest channel on the lineup (13 keys, 2–14, since channel 14 came on Dec. 29, 2026). */
const topNum = () => Math.max(13, ...CH.map((c) => c.num));
/** Go to a channel number: 2 is the guide, a channel's number tunes it, any other number is static. */
function goNum(num) {
  if (S.off) power(true);
  if (num === GUIDE) return toGuide();
  const c = CH.find((x) => x.num === num);
  if (c) { S.hold = null; tune(c.id); } else tune(`n${num}`);
}
const curNum = () => !S.tuned ? GUIDE : isStatic() ? +S.tuned.slice(1) : chan(S.tuned)?.num;
function step(d) { // channel up/down: the next number with something on it, the guide included
  const nums = [GUIDE, ...CH.map((c) => c.num)].sort((a, b) => a - b), cur = curNum() ?? GUIDE;
  goNum(d > 0 ? (nums.find((n) => n > cur) ?? nums[0]) : ([...nums].reverse().find((n) => n < cur) ?? nums[nums.length - 1]));
}
function rewind() { // start what's on screen over; a channel carries on with its schedule after it
  if (!S.tuned) { yt("seekTo", [S.now?.it.skip || 0, true]); yt("playVideo"); if (S.now) S.now.t0 = Date.now(); return; }
  const c = chan(S.tuned); if (!c || c.soon) return;
  S.hold = { c, it: S.hold?.c.id === c.id ? S.hold.it : onAt(c).item, t0: Date.now(), load: true }; S.key = "";
  playNow(); banner(c, 4000);
}
function ff() { // the channel's next video, from its start; the schedule picks up again after it
  const c = chan(S.tuned); if (!c || c.soon || !(c.loop || []).length) return;
  const cur = S.hold?.c.id === c.id ? S.hold.it : onAt(c).item;
  const i = c.loop.findIndex((x) => x.host === cur.host && x.id === cur.id);
  S.hold = { c, it: c.loop[(i + 1) % c.loop.length], t0: Date.now(), load: true }; S.key = "";
  snow(300); playNow(); banner(c, 5000);
}
// OFF signs the station off first, the way stations did when they didn't broadcast all night: "TV sign off" (Ranger232
// on YouTube, 1:27; the owner's pick, Dec 21, 2026) plays full screen, then the set switches off and the window closes.
// OFF again skips to the end; a channel key, the guide or an arrow key calls it off.
const SIGNOFF = { id: "Cnchea6LHN0", dur: 87 };
function signOff() {
  S.signing = true; S.hold = null; S.tuned = "signoff"; S.key = "signoff";
  $("#kv").classList.add("tuned"); ["#kvs", "#kvbars", "#kvban", "#kvsnow"].forEach((s) => { $(s).hidden = true; }); $("#kvvm").innerHTML = ""; cgOff();
  yt("loadVideoById", [{ videoId: SIGNOFF.id, startSeconds: 0 }]); if (S.sound) { yt("unMute"); yt("setVolume", [S.vol]); }
  osd("SIGN OFF", 3000); sync();
  clearTimeout(S.signT); S.signT = setTimeout(endSignOff, (SIGNOFF.dur + 3) * 1000);
}
function stopSignOff() { if (!S.signing) return; S.signing = false; clearTimeout(S.signT); }
function endSignOff() {
  if (!S.signing || !alive()) return stopSignOff();
  stopSignOff(); power(false, true);
  setTimeout(() => { if (alive() && S.off) document.querySelector("dialog[open] .win-close")?.click(); }, 1900); // after the picture shrinks to a dot
}
function power(on = S.off, now = false) { // now: off at once, no sign-off
  if (S.signing) return endSignOff();
  if (!on && !S.off && !now) return signOff();
  S.off = !on;
  const tv = $("#kv"); tv.classList.toggle("off", S.off); tv.classList.remove("waking");
  const b = $("[data-act=power]"); b.textContent = S.off ? "ON" : "OFF"; b.title = S.off ? "Turn on" : "Turn off";
  music();
  if (S.off) { yt("pauseVideo"); vm("pause"); }
  else { void tv.offsetWidth; tv.classList.add("waking"); S.key = ""; if (S.tuned) playNow(); if (ytOn()) yt("playVideo"); vm("play"); }
}
/** Whether YouTube's player is the picture right now: the guide's preview, a YouTube show, the sign-off. Not on a
 *  Vimeo show, a text channel (Swap 'N Shop, Weather), the test pattern, an empty number or "coming soon", where
 *  it's paused and must stay so: playing it there would bring the last channel's sound back under this one (Dec 21). */
function ytOn() {
  if (S.signing || !S.tuned) return true;
  if (isStatic()) return false;
  const c = chan(S.tuned); if (!c || c.soon) return false;
  const it = S.hold && S.hold.c.id === c.id ? S.hold.it : onAt(c)?.item;
  return !!it && it.host === "youtube";
}
function setSound(on) {
  S.sound = on;
  if (on) { yt("unMute"); yt("setVolume", [S.vol]); if (ytOn()) yt("playVideo"); } else yt("mute");
  vm("setMuted", !on); vm("setVolume", on ? S.vol / 100 : 0); music(on); // Vimeo by its own commands: reloading it would blank the picture
  sync();
}
/** The cable box and the sound button show the state. */
function sync() {
  const n = curNum();
  document.querySelectorAll("#ktv-body .kb-key").forEach((k) => {
    const num = 2 + +k.dataset.key, c = CH.find((x) => x.num === num);
    k.classList.toggle("down", num === n);
    k.setAttribute("aria-label", num === GUIDE ? `${num}: KTV Guide` : c ? `${num}: ${c.name}` : `${num}`);
    k.setAttribute("aria-pressed", String(num === n));
  });
  const m = $("#kbsnd"); if (m) { m.title = S.sound ? "Mute" : "Muted: tap for sound"; m.setAttribute("aria-pressed", String(!S.sound)); }
  const s = $("#kvs"); if (s) { s.textContent = S.sound ? "🔊" : "🔊 Tap for sound"; s.classList.toggle("on", S.sound); s.setAttribute("aria-label", S.sound ? "Mute" : "Tap for sound"); }
}
function act(a) {
  if (a === "power") power();
  else if (a === "mute") setSound(!S.sound);
  else if (a === "rew") rewind();
  else if (a === "next") ff();
}

// The guide: three half hours, a row per channel, promo lines between, scrolling up forever
function airings(c, from, to) {
  const out = []; let t = from;
  for (let i = 0; i < 200 && t < to; i++) {
    const o = onAt(c, t + 1); if (!o) break;
    const dur = o.item.dur || 4 * 3600, s = o.start, e = s + dur * 1000;
    out.push({ title: o.item.gl || o.item.title, s, e, dur, item: o.item }); t = e;
  }
  const m = []; // short pieces (trailers) merge into one block
  for (const a of out) {
    const last = m[m.length - 1];
    if (a.dur < 15 * 60 && last?.short) { last.e = a.e; if (!last.titles.includes(a.title)) last.titles.push(a.title); }
    else m.push({ ...a, short: a.dur < 15 * 60, titles: [a.title] });
  }
  return m;
}
const whenLong = (w) => new Date(et(w)).toLocaleString("en-US", { weekday: "long", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: TZ });
/** The guide's schedule in its scrolling strip, looping without a seam: the schedule once, then only as much of its top
 *  again as fills the screen at the loop point (Dec. 29, 2026: the whole schedule twice made a strip 12,000 pixels tall
 *  on a Retina screen and the guide got sluggish). The loop point is a share of the strip's height, so it holds at any size. */
function fillReel(reel, g) {
  if (reel.dataset.html === g.html) return; // nothing changed: no redraw, and the contrast fixer has nothing to redo
  const view = reel.isConnected ? reel.parentElement?.clientHeight || 0 : 0;
  if (!view) { // not on the page yet, nothing to measure: the schedule twice, as before, until the next tick
    if (reel.dataset.twice !== g.html) { reel.dataset.twice = g.html; reel.innerHTML = g.html + g.html; reel.style.setProperty("--loop", "-50%"); reel.style.setProperty("--dur", `${g.n * 3.2}s`); }
    return;
  }
  reel.dataset.html = g.html;
  reel.innerHTML = g.html;
  const items = [...reel.children];
  let first = null;
  for (const it of items) {
    const c = it.cloneNode(true); c.setAttribute("aria-hidden", "true"); reel.append(c); first ||= c;
    if (c.offsetTop - first.offsetTop >= view) break;
  }
  const loop = first ? first.offsetTop - items[0].offsetTop : 0, total = reel.offsetHeight;
  reel.style.setProperty("--loop", total ? `${(-100 * loop / total).toFixed(4)}%` : "-50%");
  reel.style.setProperty("--dur", `${g.n * 3.2}s`);
}
function guideRows(now) {
  const from = Math.floor(now / SLOT) * SLOT, to = from + 3 * SLOT;
  const rows = CH.map((c) => {
    const ch = `<div class="kv-chn">${c.num}<br>${esc(c.call)}</div>`;
    if (c.soon) return `<div class="kv-row" data-ch="${c.id}">${ch}<div class="kv-line"><div class="kv-cell nv" data-ch="${c.id}" style="left:0;right:0"><span>${esc(c.soon)}</span></div></div></div>`;
    const order = (c.loop || []).map((x) => x.gl || x.title);
    const cells = airings(c, from, to).map((a) => {
      const l = Math.max(0, (a.s - from) / (to - from)) * 100, r = Math.min(1, (a.e - from) / (to - from)) * 100;
      if (a.short) a.titles.sort((p, q) => order.indexOf(p) - order.indexOf(q));
      let label = a.short ? a.titles.join(" · ") : a.title;
      if (c.id === "gem") label = a.short ? `Trailers: ${label}` : a.item.meta ? `${a.title} · ${a.item.meta}` : a.title;
      const at = !a.short && a.s > from && (a.s - from) % SLOT ? `(${hhmm(a.s).replace(/ [AP]M/, "")}) ` : "";
      return `<div class="kv-cell ${shade[c.id] || "nv"}" data-ch="${c.id}" data-k="${a.item.host}:${a.item.id}" data-s="${a.s}" data-e="${a.e}" style="left:calc(${l}% + .4cqw);width:calc(${r - l}% - .8cqw)">${a.s < from ? "<i>❮</i>" : ""}<span>${esc(at + label)}</span>${a.e > to ? "<i>❯</i>" : ""}</div>`;
    }).join("");
    return `<div class="kv-row" data-ch="${c.id}">${ch}<div class="kv-line">${cells}</div></div>`;
  });
  const gov = chan("gov"), kt = chan("ktown"), gem = chan("gem"), earn = chan("earn"), mus = chan("music"), hist = chan("hist"), wx = chan("wx"), wond = chan("wond");
  const council = (gov?.coming || []).find((m) => m.what.startsWith("City Council"));
  // each promo goes somewhere when tapped: its channel, or the very video it names (from its start)
  const P = (text, c, it) => text && c && { text, ch: c.id, k: it ? `${it.host}:${it.id}` : "" };
  const promos = [
    council && P(`Watch Kannapolis City Council live ${whenLong(council.when)} on Channel ${gov.num}.`, gov),
    kt?.loop[0] && P(`New on K-Town Connection: "${kt.loop[0].title.replace(/ \| K-Town.*$/, "")}". Channel ${kt.num}.`, kt, kt.loop[0]),
    earn?.loop.length && P(`Dale Earnhardt, Kannapolis' own: classic races from NASCAR's vault, all day on Channel ${earn.num}.`, earn),
    hist?.loop.length && P(`Historical Moments: Cabarrus County history, textile mills to the Reed Gold Mine, from the County's own series. Channel ${hist.num}.`, hist),
    (() => { const r1 = hist?.loop.find((x) => x.id === "p6ZZFLMA468"); return r1 && P(`Kannapolis in 1941, on film: H. Lee Waters' three reels, from Duke University Libraries. Channel ${hist.num}.`, hist, r1); })(),
    // full credit to the man who saved these games (Brad, Dec. 29, 2026): Scott Boggs, Friday Nights in K-Town's owner and editor
    wond?.loop.length && P(`A.L. Brown Wonders football, 1983 to 2008: games, TV-13 Headliners and the Big Green Machine, preserved and shared by Scott Boggs of Friday Nights in K-Town. Channel ${wond.num}.`, wond),
    wx && P(`Local Weather: ${weather()?.current?.temp != null ? `It's ${weather().current.temp}° in Kannapolis. ` : ""}The forecast from the National Weather Service, with music. Channel ${wx.num}.`, wx),
    mus?.loop.length && P(`Hometown Music: Kameron Marlowe and George Clinton, both born in Kannapolis, and the NC Music Hall of Fame's own videos. Channel ${mus.num}.`, mus),
    gem?.loop[0] && P(`Now at the Gem: ${gem.loop[0].title}. Trailers all day on Channel ${gem.num}.`, gem, gem.loop[0]),
    ...(gov?.coming || []).filter((m) => !m.what.startsWith("City Council")).slice(0, 1).map((m) => P(`${m.what}: ${whenLong(m.when)}. Channel ${gov.num}.`, gov)),
  ].filter(Boolean);
  const promo = (x) => `<div class="kv-promo" data-ch="${x.ch}" data-k="${x.k}">${esc(x.text)}</div>`;
  const out = []; let p = 0;
  rows.forEach((r, i) => { out.push(r); if (i % 2 === 1 && p < promos.length) out.push(promo(promos[p++])); });
  while (p < promos.length) out.push(promo(promos[p++]));
  return { from, html: out.join(""), n: out.length };
}
/** The notices top left, each with where a tap goes (`to`): the show on now, a meeting's channel, the Gem's trailer. */
function guideInfo(cur = S.now) {
  const L = [], gov = chan("gov"), gem = chan("gem");
  const add = (lines, c, it, now) => L.push(Object.assign(lines, { to: c && { ch: c.id, k: it ? `${it.host}:${it.id}` : "", now: !!now } }));
  if (cur) add([cur.c.name, `"${cur.it.gl || cur.it.title}"`, "On now", `Channel ${cur.c.num}`], cur.c, cur.it, true);
  for (const m of (gov?.coming || []).slice(0, 3)) {
    const [who, what] = m.what.split(" · ");
    add([who, what, new Date(et(m.when)).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: TZ }) + " · " + hhmm(et(m.when)), m.note], gov);
  }
  if (gem?.loop[0]) add(["The Gem Theatre", `"${gem.loop[0].title}"`, "Now showing", `Trailer on Channel ${gem.num}`], gem, gem.loop[0]);
  add(["KTV", "Kannapolis Talk Television", "Tap any channel", "to tune in"]);
  return L;
}
/** A tapped promo or notice: the very video it names, from its start (the show on now: where it is), or its channel. */
function goTo(to) {
  const c = chan(to?.ch); if (!c) return;
  if (to.now && S.now && `${S.now.it.host}:${S.now.it.id}` === to.k) S.hold = { ...S.now, load: false };
  else { const it = to.k && (c.loop || []).find((x) => `${x.host}:${x.id}` === to.k); S.hold = it ? { c, it, t0: Date.now(), load: true } : null; }
  tune(c.id);
}

// Keys work while the TV's window is open: arrows change channels, numbers tune, G is the guide, R rewinds
addEventListener("keydown", (e) => {
  if (!alive() || e.target.closest?.("input, textarea, select")) return;
  if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); step(e.key === "ArrowUp" ? 1 : -1); }
  else if (e.key === "g") goNum(GUIDE);
  else if (e.key === "r") rewind();
  else if (/^[0-9]$/.test(e.key)) {
    S.digits = (S.digits + e.key).slice(-2);
    osd(S.digits.length === 1 ? `${S.digits}-` : S.digits, 2000);
    clearTimeout(S.digT);
    const could = S.digits.length === 1 && CH.some((c) => String(c.num).startsWith(S.digits) && String(c.num) !== S.digits);
    S.digT = setTimeout(() => { const n = +S.digits; S.digits = ""; if (n >= 2 && n <= topNum()) goNum(n); else osd(`${n} --`, 1800); }, could ? 1600 : 700);
  }
});

/** The weather channel (14) on a little set in the Weather window (Dec. 21, 2026: "Put the TV playing KTV 13 in the blank
 *  spot"): the same pages the channel shows, turning on the same clock, the crawl along the bottom, no sound. A tap
 *  tunes KTV to it. */
export function ktvWeatherTV(data, sky) {
  setup(data); if (sky) SKY = sky;
  const c = CH.find((x) => x.id === "wx"); if (!c) return null;
  const pg = h("div", { class: "kw-pg" }), tk = h("span", { class: "kw-tk" });
  const screen = h("div", { class: "kv kv-wxmini", "aria-hidden": "true" },
    h("div", { class: "kv-cg" }, h("div", { class: "kw" }, pg, h("div", { class: "kw-ft" }, tk))));
  const set = h("button", { type: "button", class: "wx-ktvtv", "aria-label": `Watch ${c.name} on KTV channel ${c.num}`,
    onclick: () => { ktvPart(String(c.num)); openWindow("ktv"); } }, screen,
    h("span", { class: "wx-ktvcap" }, h("b", {}, `📺 KTV channel ${c.num}, ${c.name}`), h("span", {}, "Tap to watch with the music ›")));
  let shown = "", ticker = "";
  const draw = () => {
    if (!set.isConnected) { clearInterval(t); return; }
    const pages = wxPages(c), n = pages.length, i = Math.floor(Date.now() / 1000 / PAGE) % n, key = pages[i].keep ? `keep:${pages[i].keep}/${n}` : `${i}/${n}`; // a page on two pages' time (the radar loop) stays
    if (key !== shown) { shown = key; pg.innerHTML = wxPage(pages[i]); } else { const k = pg.querySelector(".kw-clk"); if (k) k.innerHTML = wxClock(); }
    radarTick(set);
    const words = `${wxTicker()}  \u2022  `;
    if (words !== ticker && pg.offsetWidth) { ticker = words; tk.textContent = words + words; tk.style.animationDuration = `${(tk.offsetWidth / 2 / (tk.parentElement.offsetWidth * 0.08)).toFixed(1)}s`; }
  };
  const t = setInterval(draw, 1000);
  requestAnimationFrame(draw);
  return set;
}

/** After 30 seconds of watching with no mouse, touch or key, the cable box goes away and the screen takes the page;
 *  any mouse movement, touch, key or scroll brings it back (Dec. 29, 2026). Only in the KTV window, and not while the
 *  set is off. The listeners sit on the window once; the timer stops when the window closes. */
const ZEN_MS = 30000;
function zenWatch(body) {
  const win = body.closest("dialog") || document;
  const wake = () => {
    const set = body.querySelector(".kv-set");
    clearTimeout(S.zenT);
    if (!set) return;
    set.classList.remove("kv-zen");
    S.zenT = setTimeout(() => {
      if (!set.isConnected || !alive() || S.off) return;
      // the screen grows by scaling, not resizing: a resize lays out the whole TV every frame and stuttered the weather
      // crawl (Dec. 29, 2026); the box fades where it stands, so nothing on the page moves
      const tv = set.querySelector(".kv"), r = tv.getBoundingClientRect(), win = set.closest("dialog");
      const room = (win ? win.clientHeight : innerHeight) - r.top - 16, wide = (win ? win.clientWidth : innerWidth) - 16;
      const scale = Math.max(1, Math.min(wide / r.width, room / r.height, 1860 / r.width));
      set.style.setProperty("--zs", scale.toFixed(4));
      set.style.setProperty("--zx", `${((win ? win.clientWidth : innerWidth) / 2 - (r.left + r.width / 2)).toFixed(1)}px`);
      set.classList.add("kv-zen");
    }, ZEN_MS);
  };
  if (!win.kvZen) {
    win.kvZen = true;
    for (const ev of ["pointermove", "pointerdown", "keydown", "wheel", "touchstart"]) win.addEventListener(ev, () => S.wake?.(), { passive: true });
  }
  S.wake = wake;
  wake();
}

/** A link to one channel (#ktv/3) tunes it when the window opens. */
export function ktvPart(slug) { S.start = +slug || null; }

export function renderKtv(data, pickers, sky) {
  SKY = sky || null;
  setup(data); EBAY = pickers || null;
  S.timers.forEach(clearInterval);
  stopSignOff(); Object.assign(S, { still: false, cg: null, signing: false, tuned: null, key: "", hold: null, ready: false, q: [], off: false, timers: [], now: null });
  const body = document.getElementById("ktv-body");
  fill(body, h("div", { class: "kv-wrap" }));
  body.firstChild.innerHTML = `<div class="kv-set">
    <div class="kv" id="kv" role="application" aria-label="KTV: the guide and channels">
      <div class="kv-top"><div class="kv-info" id="kvi" aria-live="polite"></div><div></div></div>
      <div class="kv-grid"><div class="kv-head"><div class="kv-cellhd clock" id="kvc"></div><div class="t" id="kvh"></div></div>
        <div class="kv-scroll"><div class="kv-reel" id="kvr"></div></div></div>
      <div class="kv-vid" id="kvv"><div class="tag" id="kvt"></div><button type="button" class="kv-snd" id="kvs"></button><div class="kv-vm" id="kvvm"></div></div>
      <div class="kv-bars" id="kvbars" hidden></div><div class="kv-cg" id="kvcg" hidden></div><img class="kv-tp" id="kvtp" alt="" hidden><div class="kv-tn" id="kvtn" hidden><i></i></div>
      <div class="kv-osd" id="kvosd" hidden></div><div class="kv-ban" id="kvban" hidden></div>
      <canvas class="kv-snow" id="kvsnow" width="160" height="120" hidden></canvas>
    </div>
    <div class="kb" aria-label="Cable box">
      <div class="kb-lid"></div>
      <div class="kb-face">
        <div class="kb-win">
          <div class="kb-nums" aria-hidden="true" style="--keys:${topNum() - 1}">${Array.from({ length: topNum() - 1 }, (_, i) => `<span>${2 + i}</span>`).join("")}</div>
          <div class="kb-keys" style="--keys:${topNum() - 1}">${Array.from({ length: topNum() - 1 }, (_, i) => `<button type="button" class="kb-key" data-key="${i}"></button>`).join("")}</div>
        </div>
        <div class="kb-foot"><span class="kb-l"><button type="button" class="kb-pw" data-act="power" title="Turn off">OFF</button><button type="button" class="kb-pw" id="kbsnd" data-act="mute">MUTE</button></span><span class="kb-brand">K-TOWN CABLE</span></div>
      </div>
    </div></div>`;
  // a channel key turns the sound on too, if it was off (Dec 21): pressing a key is the tap phones need for sound
  body.querySelectorAll(".kb-key").forEach((b) => b.addEventListener("click", () => { clonk(true); goNum(2 + +b.dataset.key); if (!S.sound) setSound(true); }));
  body.querySelectorAll(".kb [data-act]").forEach((b) => b.addEventListener("click", () => { clonk(false); act(b.dataset.act); }));
  $("#kvs").addEventListener("click", (e) => { e.stopPropagation(); setSound(!S.sound); });
  zenWatch(body);
  $("#kv").addEventListener("click", (e) => {
    if (S.off) return power(true);
    if (e.target.closest("a.cg-ad")) return; // an ad: its page opens in a new tab
    const a = e.target.closest("[data-act]"); if (a) { e.stopPropagation(); return act(a.dataset.act); }
    if (S.tuned) return banner(chan(S.tuned));
    const info = e.target.closest("#kvi"); if (info) return info.to && goTo(info.to); // a notice: where it points, or nowhere
    const t = e.target.closest("[data-ch]");
    if (t?.classList.contains("kv-promo")) return goTo({ ch: t.dataset.ch, k: t.dataset.k });
    if (t?.classList.contains("kv-cell")) { // a show in the guide: on now, tune in; later or earlier, play it from its start
      const c = chan(t.dataset.ch), now = Date.now();
      if (!(now >= +t.dataset.s && now < +t.dataset.e)) { const it = (c.loop || []).find((x) => `${x.host}:${x.id}` === t.dataset.k); if (it) S.hold = { c, it, t0: now, load: true }; }
      return tune(c.id);
    }
    if (!t || t.id === "kvv") { if (S.now) { S.hold = { ...S.now, load: false }; tune(S.now.c.id); } return; } // the preview: keep watching it
    tune(t.dataset.ch);
  });
  let lastFrom = 0, info = 0;
  const draw = () => {
    if (!alive()) { S.timers.forEach(clearInterval); S.timers = []; music(); return; } // the window closed: the music stops too
    const now = Date.now(), g = guideRows(now);
    $("#kvc").textContent = new Date(now).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit", timeZone: TZ }).replace(/ [AP]M/, "");
    if (g.from !== lastFrom) {
      lastFrom = g.from;
      $("#kvh").innerHTML = [0, 1, 2].map((i) => `<div class="kv-cellhd">${hhmm(g.from + i * SLOT)}</div>`).join("");
    }
    fillReel($("#kvr"), g);
    if (S.tuned && !S.off) { playNow(); cgDraw(); } // the schedule moved on, or a live meeting began; the ads turn a page
    if (S.ready && !ytWanted()) ytSend("pauseVideo"); // a channel with no video: the player stays quiet, whatever slipped through (Dec. 29, 2026)
  };
  const flip = () => {
    const el = $("#kvi"); if (!el || S.tuned || !alive()) return;
    const L = guideInfo(), x = L[info++ % L.length];
    el.classList.add("fade"); setTimeout(() => { el.innerHTML = x.map((t, i) => `<div${i === 1 ? ' class="y"' : ""}>${esc(t)}</div>`).join(""); el.to = x.to || null; el.classList.toggle("go", !!x.to); el.classList.remove("fade"); }, 350);
  };
  // The window opens a moment after this draws: start once it's showing
  requestAnimationFrame(() => {
    pick(); draw(); flip(); sync();
    if (S.start) { goNum(S.start); S.start = null; }
    S.timers = [setInterval(draw, 1000), setInterval(flip, 6000), setInterval(() => { if (!S.tuned) pick(); }, 45000), setInterval(() => { lastFrom = 0; }, 60000)];
  });
}
