// The Gem Theatre: what's showing now and next, tickets, prices and what to know before you go.
// Posters load from gem-theatre.com; listings refresh daily (etl/build_gem.py).
import { h, contactButtons, fill, CARD } from "../ui.js";
import { videoCard } from "./clips.js";

const DAY_MS = 86400000;
const parseDay = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const today = () => { const t = new Date(); t.setHours(0, 0, 0, 0); return t; };
const md = (s) => (s ? parseDay(s).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "");
const tel = (n) => `tel:${n.replace(/[^0-9]/g, "")}`;
const isSpecial = (f) => !f.rating || /matinee/i.test(f.title);

/** Sort listings into now showing, coming soon and special screenings (past ones dropped). */
export function gemLineup(gem) {
  const t = today();
  const live = gem.films.filter((f) => !f.end || parseDay(f.end) >= t);
  const films = live.filter((f) => !isSpecial(f));
  const now = films.find((f) => (!f.start && !f.dates) || (f.start && parseDay(f.start) <= t)) || null; // no dates at all is the Now Playing page's fallback; dates the build couldn't read aren't "now"
  return { now, next: films.filter((f) => f !== now), specials: live.filter(isSpecial) };
}

export function whenText(f) {
  if (!f?.start) return "";
  const t = today(), s = parseDay(f.start);
  if (s > t) { const d = Math.round((s - t) / DAY_MS); return `Starts ${md(f.start)}${d <= 7 ? ` (in ${d} day${d === 1 ? "" : "s"})` : ""}`; }
  if (!f.end) return "";
  const left = Math.round((parseDay(f.end) - t) / DAY_MS);
  return left === 0 ? "Last day today" : `Through ${md(f.end)} · ${left + 1} days left`;
}

function listingDates(f, detail = false) {
  if (!f.start) return f.dates || "";
  if (!f.end) return md(f.start);
  const range = `${md(f.start)}–${md(f.end)}`;
  return detail ? `${range} · ${whenText(f)}` : range;
}

export function poster(f, size = "md") {
  if (!f?.poster) return h("div", { class: `gem-poster ${size} none`, "aria-hidden": "true" }, "🎬");
  const img = h("img", { class: `gem-poster ${size}`, src: f.poster, alt: `${f.title} poster`, loading: "lazy", referrerpolicy: "no-referrer" });
  img.addEventListener("error", () => img.replaceWith(h("div", { class: `gem-poster ${size} none`, "aria-hidden": "true" }, "🎬")), { once: true });
  return img;
}

export const rating = (f) => (f.rating ? h("span", { class: "gem-rating" }, f.rating) : null);

/** The film's official trailer on YouTube (from the studio's own channel: data/manual/gem_films.json). */
export function trailerButton(t, { compact = false } = {}) {
  if (!t) return null;
  return h("a", { class: `pill-btn gem-trailer${compact ? " compact" : ""}`, href: t.url, target: "_blank", rel: "noopener", title: `${t.title} (${t.channel} on YouTube)` }, "▶ Trailer ↗");
}
/** A poster that plays the trailer: the play mark over it, or just the poster when there's no trailer. */
export function trailerPoster(f, size = "md") {
  if (!f?.trailer) return poster(f, size);
  return h("a", { class: "gem-poster-play", href: f.trailer.url, target: "_blank", rel: "noopener", "aria-label": `Watch the ${f.title} trailer on YouTube` },
    poster(f, size), h("i", { "aria-hidden": "true" }, "▶"));
}
const extraFor = (f, line) => (f.extras || []).find((x) => line.toLowerCase().includes(x.film.toLowerCase()));

/** "🍅 68%": the film's Tomatometer, linking to its Rotten Tomatoes page (read daily; none before reviews are in). */
export function tomato(rt) {
  if (rt?.score == null) return null;
  return h("a", { class: "gem-rt", href: rt.url, target: "_blank", rel: "noopener", title: `Tomatometer: ${rt.score}% of ${rt.reviews} critics' reviews are positive (Rotten Tomatoes)`, "aria-label": `Rotten Tomatoes Tomatometer ${rt.score}%` }, `🍅 ${rt.score}%`);
}

/** A countdown to a film's first day at the Gem (`countdown` in data/manual/gem_films.json): days, hours, minutes and
 *  seconds to midnight starting its first day, in green sci-fi digits, ticking each second while it's on screen.
 *  Gone once the film is showing. A share picture says the date instead (it's kept for days). */
export function countdownFilm(gem, now = new Date()) {
  return (gem.films || []).find((f) => f.countdown && f.start && parseDay(f.start) > now) || null;
}
let cdFont = false;
export function countdown(gem, { compact = false, mini = false, onOpen } = {}) {
  const f = countdownFilm(gem);
  if (!f) return null;
  const target = parseDay(f.start), opens = target.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
  if (CARD) return h("div", { class: "gem-cd card" }, h("div", { class: "gem-cd-film" }, f.title), h("div", { class: "gem-cd-sub" }, `Opens at the Gem ${opens}`));
  if (!cdFont) { cdFont = true; document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Orbitron:wght@700;900&display=swap" })); }
  const units = [["d", "Days"], ["h", "Hrs"], ["m", "Min"], ["s", "Sec"]].map(([k, label]) => {
    const n = h("span", { class: "gem-cd-n" }, "--");
    return { k, n, el: h("div", { class: "gem-cd-u" }, n, h("span", { class: "gem-cd-l" }, label)) };
  });
  if (mini) compact = true;
  const box = h("div", { class: `gem-cd${compact ? " compact" : ""}${mini ? " mini" : ""}`, role: "timer", "aria-label": `${f.title} opens at the Gem ${opens}` },
    h("div", { class: "gem-cd-film" }, compact ? [f.title, h("br"), `opens ${target.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`] : f.title),
    h("div", { class: "gem-cd-digits", "aria-hidden": "true" }, units.map((u) => u.el)),
    h("div", { class: "gem-cd-sub" }, `until it opens at the Gem · ${opens}`));
  const tick = () => {
    const started = box.dataset.started;
    if (!box.isConnected && started) { clearInterval(timer); return; }
    box.dataset.started = "1";
    const remaining = target - Date.now();
    if (remaining <= 0) {
      clearInterval(timer);
      box.remove();
      if (started) onOpen?.(); // An already-due initial tick returns null to its caller instead.
      return false;
    }
    const s = Math.ceil(remaining / 1000);
    const v = { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
    for (const u of units) { const t = String(v[u.k]).padStart(2, "0"); if (u.n.textContent !== t) u.n.textContent = t; }
  };
  const timer = setInterval(tick, 1000);
  // Midnight may fall between selecting the film and the first tick.
  return tick() === false ? null : box;
}

export function ticketsButton(gem, label = "Showtimes & tickets") {
  return h("a", { class: "btn-primary gem-tix", href: gem.tickets_url, target: "_blank", rel: "noopener" }, `🎟 ${label} ↗`);
}

/** The Gem's story, from its History page (data/manual/gem.json history): a timeline with two archive photos. */
function historyCard(gem) {
  const hi = gem.history; if (!hi) return null;
  const ext = (href, label) => h("a", { href, target: "_blank", rel: "noopener" }, label);
  return h("section", { class: "card gem-hist" }, h("h3", {}, "History"),
    h("p", { class: "gem-p" }, hi.intro),
    h("div", { class: "gem-hist-photos" }, hi.photos.map((ph) => h("figure", {}, h("img", { src: ph.src, alt: ph.alt, loading: "lazy" }), h("figcaption", {}, ph.caption)))),
    h("ol", { class: "gem-hist-list", role: "list" }, hi.events.map((e) => h("li", {}, h("b", {}, e.when),
      h("span", {}, e.text, " ", h("span", { class: "gem-hist-src" }, (e.src || []).map((k) => ext(hi.sources[k].url, hi.sources[k].label))))))),
    h("p", { class: "tile-meta" }, "Each entry names its source: the Gem's ", ext(hi.sources.gem.url, "History page ↗"),
      " and the theatre's ", ext(hi.sources.nrhp.url, "National Register nomination (PDF) ↗"),
      " by Mary Ruffin Hanbury (2019), which cites newspaper reports of the time, the architects' drawings and the county deed book."));
}

// The smallest tile has no visible countdown. Check only on minute boundaries,
// including midnight, and stop after unmount. Share cards remain static.
function watchOpening(gem, tile, draw) {
  if (CARD) return;
  // Use the same instant to pick an opening and calculate the next
  // minute boundary. Re-reading the clock can skip midnight entirely.
  const now = Date.now();
  const opening = countdownFilm(gem, new Date(now));
  if (!opening) return;
  const schedule = (stamp) => setTimeout(() => {
    if (!tile.isConnected) return;
    const tick = Date.now();
    if (countdownFilm(gem, new Date(tick)) !== opening) draw();
    else schedule(tick);
  }, 60000 - stamp % 60000);
  schedule(now);
}

/** Gem home tile. Keep the header owned by the tile registry. */
export function buildGemTile(gem, size, top) {
  const tile = h("div", { class: "tile-body" });
  // At opening, use the same lineup and fallback as a newly built tile.
  const draw = () => {
    const timer = size === "s" ? null : countdown(gem, { compact: true, mini: size === "m", onOpen: draw });
    // Arm first: if midnight passes during construction, either the
    // lineup already reflects it or the pending check will redraw it.
    if (size === "s") watchOpening(gem, tile, draw);
    const { now, next: films, specials } = gemLineup(gem);
    // Coming soon: the next films and the special screenings (Christmas matinees) by start date; no heading when empty
    const next = [...films, ...specials.filter((f) => f.start)].sort((a, b) => (a.start || "").localeCompare(b.start || ""));
    const soonHead = (cls) => (next.length ? h("div", { class: cls }, "Coming soon") : null);
    const nowBlock = (ps) => now ? h("div", { class: "gem-tile-now" }, poster(now, ps),
      h("div", {}, h("div", { class: "bb-next-label" }, "Now showing"), h("div", { class: "gem-tile-title" }, now.title, " ", rating(now), " ", tomato(now.rt)),
        h("div", { class: "tile-meta" }, whenText(now)))) : h("p", { class: "tile-meta" }, "See the ticket page for what's showing.");
    // A special with a schedule ("12 p.m. Dec. 21 - Elf", from the Gem's listing) becomes one row per screening, with
    // that film's Rotten Tomatoes score (its extras); anything else is one row on its start date (or its dates text when
    // it has no start date yet).
    const rows = next.flatMap((f) => {
      const shows = (f.schedule || []).map((line) => line.match(/^(.+?)\s+([A-Z][a-z]{2})[a-z]*\.?\s+(\d{1,2})\s+[-–]\s+(.+)$/)).filter(Boolean);
      if (!shows.length) return [{ date: f.start ? md(f.start) : f.dates || "", label: `${f.title}${f.rating ? ` (${f.rating})` : ""}` }];
      return shows.map(([, time, mon, day, film]) => {
        const x = (f.extras || []).find((e) => film.includes(e.film));
        return { date: `${mon} ${day}`, label: film, time, rt: x?.rt };
      });
    });
    const nextList = (n) => h("ul", { class: "mini-list" }, rows.slice(0, n).map((r) =>
      h("li", {}, h("span", { class: "mini-date" }, r.date), h("span", {}, r.label, r.time ? h("small", { class: "tile-meta" }, ` · ${r.time}`) : null, r.rt ? [" ", tomato(r.rt)] : null))));
    if (size === "s") {
      return fill(tile, top, nowBlock("sm"));
    }
    if (size === "m") {
      return fill(tile, top,
        h("div", { class: "tile-split top" }, nowBlock("sm"), h("div", {}, ...(timer ? [timer] : [soonHead("mini-head bb-mh"), next.length ? nextList(2) : null]), ticketsButton(gem, "Tickets"))));
    }
    if (size === "l") { // the buttons sit with the film they're for, under its title, above Coming soon
      const nb = nowBlock("md");
      (nb.lastElementChild || nb).append(h("div", { class: "gem-actions gem-tile-actions" }, ticketsButton(gem), trailerButton(now?.trailer, { compact: true })));
      return fill(tile, top, nb, timer, soonHead("mini-head"), next.length ? nextList(5) : null);
    }
    return fill(tile, top,
      h("div", { class: "gem-strip" }, [now, ...next].filter(Boolean).slice(0, 4).map((f, i) => h("div", { class: "gem-strip-item" }, trailerPoster(f, "md"),
        h("b", {}, f.title), h("small", {}, i === 0 && f === now ? "Now showing" : whenText(f), f.rt?.score != null ? ` · 🍅 ${f.rt.score}%` : "")))),
      h("div", { class: "gem-xl-foot" }, ticketsButton(gem), timer));
  };
  return draw();
}

export function renderGem(gem) {
  const root = document.getElementById("gem-body");
  const timer = countdown(gem, { onOpen: () => renderGem(gem) });
  const { now, next, specials } = gemLineup(gem);

  const hero = now ? h("section", { class: "card gem-hero" },
    trailerPoster(now, "lg"),
    h("div", { class: "gem-hero-text" },
      h("div", { class: "bb-next-label" }, "Now showing"),
      h("h3", {}, now.title, " ", rating(now), " ", tomato(now.rt)),
      h("div", { class: "gem-when" }, whenText(now)),
      now.description ? h("p", {}, now.description) : null,
      now.note ? h("p", { class: "gem-warn" }, h("span", { "aria-hidden": "true" }, "⚠ "), h("b", {}, "Please note: "), now.note) : null,
      h("div", { class: "gem-actions" }, ticketsButton(gem), trailerButton(now.trailer),
        h("a", { href: tel(gem.phones.movie_info) }, `☎ Movie info line ${gem.phones.movie_info}`))))
    : h("section", { class: "card" }, h("p", {}, "No film is listed for today. "), ticketsButton(gem));

  fill(root, 
    hero,
    timer,
    next.length ? h("h3", { class: "about-h" }, "Coming soon") : null,
    next.length ? h("div", { class: "gem-next" }, next.map((f) => h("article", { class: "card gem-card" },
      trailerPoster(f, "md"),
      h("div", {},
        h("b", {}, f.title, " ", rating(f), " ", tomato(f.rt)),
        h("div", { class: "gem-when" }, listingDates(f, true)),
        f.description ? h("p", {}, f.description) : null,
        f.note ? h("p", { class: "gem-warn" }, h("span", { "aria-hidden": "true" }, "⚠ "), f.note) : null,
        trailerButton(f.trailer, { compact: true }))))) : null,
    specials.length ? h("h3", { class: "about-h" }, "Special screenings") : null,
    ...specials.map((f) => h("section", { class: "card gem-card" }, poster(f, "sm"),
      h("div", {}, h("b", {}, f.title), h("div", { class: "gem-when" }, listingDates(f)),
        f.schedule ? h("ul", { class: "pk-rules" }, f.schedule.map((s) => { const x = extraFor(f, s); return h("li", {}, s, x ? [" ", tomato(x.rt), " ", trailerButton(x.trailer, { compact: true })] : null); })) : (f.description ? h("p", {}, f.description) : null)))),

    h("div", { class: "grid" },
      h("section", { class: "card" }, h("h3", {}, "Tickets"),
        h("ul", { class: "gem-prices", role: "list" }, gem.prices.map((p) => h("li", {}, h("span", {}, p.who), h("b", {}, p.price)))),
        h("p", { class: "tile-meta" }, `Online advance tickets add ${gem.online_fee.replace(/^\$/, "$")}.`), ticketsButton(gem, "Buy tickets")),
      h("section", { class: "card" }, h("h3", {}, "Good to know"),
        h("ul", { class: "pk-rules" }, gem.good_to_know.map((g) => h("li", {}, g))))),
    h("div", { class: "grid" },
      h("section", { class: "card" }, h("h3", {}, "Accessibility"), h("p", { class: "gem-p" }, gem.accessibility)),
      h("section", { class: "card" }, h("h3", {}, "Getting there"),
        h("p", { class: "gem-p" }, h("a", { href: `https://www.openstreetmap.org/search?query=${encodeURIComponent(gem.address)}`, target: "_blank", rel: "noopener" }, gem.address)),
        h("p", { class: "gem-p" }, gem.parking, " ", h("a", { href: gem.parking_url, target: "_blank", rel: "noopener" }, "Parking map ↗")))),
    historyCard(gem),
    videoCard(gem),
    h("div", { class: "card kpd-chief" },
      h("div", {}, h("b", {}, gem.name), h("span", {}, `Movie info ${gem.phones.movie_info} · Office ${gem.phones.office} · ${gem.email}`)),
      contactButtons({ name: gem.name, phone: gem.phones.movie_info, email: gem.email }, gem.name)),
    h("p", { class: "pk-inline-links" }, h("a", { href: gem.support.url, target: "_blank", rel: "noopener" }, `💛 ${gem.support.text} ↗`)),
    h("p", { class: "note" }, "Listings from the Gem's ", h("a", { href: gem.tickets_page, target: "_blank", rel: "noopener" }, "ticket page"),
      `, checked daily (updated ${gem.generated}). Movies and times can change; the ticket link has today's showtimes. Trailers are the studios' own, on YouTube; 🍅 is the Tomatometer on Rotten Tomatoes, the share of critics' reviews that are positive, read daily.`));
}
