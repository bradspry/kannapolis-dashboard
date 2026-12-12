// Tonight's Night Sky over Kannapolis (etl/build_sky.py): the moon as it is tonight, the planets that are up, Space Station
// passes, a meteor shower's peak, clouds, and an aurora only in a storm strong enough to reach North Carolina. Only what's
// likely to be seen. The moon is drawn at its phase; a few stars twinkle (opacity only, still for reduced motion).
import { h, fill, CARD } from "../ui.js";
import { starChart, showerView, compassName } from "./starchart.js";
import { openWindow } from "../os.js";

export const SKY_COLOR = "#2b3a6b";
const NS = "http://www.w3.org/2000/svg";
const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls }, label);
const clock = (hm) => { if (!hm) return ""; const [H, M] = hm.split(":").map(Number); return `${H % 12 || 12}:${String(M).padStart(2, "0")} ${H < 12 ? "AM" : "PM"}`; };
const dayLabel = (iso) => { const d = new Date(iso), now = new Date(), days = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5);
  const t = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  return days === 0 ? `${d.getHours() < 12 ? "This morning" : "Tonight"} ${t}` : days === 1 ? `${d.getHours() < 12 ? "Tomorrow morning" : "Tomorrow night"} ${t}` : `${d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}, ${t}`; };
const shortDay = (ymd) => new Date(`${ymd}T12:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });

/** The moon at its phase: the lit part on the right while waxing, the left while waning. */
export function moonSvg(phase = "", lit = "50%", size = 64) {
  const f = Math.max(0, Math.min(1, parseFloat(lit) / 100 || 0)), waxing = /waxing|first quarter/i.test(phase);
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 100 100"); svg.setAttribute("width", size); svg.setAttribute("height", size);
  svg.setAttribute("class", "sk-moon"); svg.setAttribute("aria-hidden", "true");
  const el = (n, a) => { const e = document.createElementNS(NS, n); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); svg.append(e); return e; };
  el("circle", { cx: 50, cy: 50, r: 44, class: "sk-moon-dark" });
  if (f > 0.01) {
    const rx = Math.abs(1 - 2 * f) * 44;
    const d = f >= 0.99 ? "M50 6A44 44 0 1 1 49.9 6Z" : `M50 6A44 44 0 0 1 50 94A${rx.toFixed(1)} 44 0 0 ${f < 0.5 ? 0 : 1} 50 6Z`;
    const p = el("path", { d, class: "sk-moon-lit" });
    if (!waxing) p.setAttribute("transform", "translate(100 0) scale(-1 1)");
  }
  return svg;
}

const STARS = [[8, 18, 0], [22, 70, 1.2], [38, 12, 2.1], [55, 82, 0.6], [70, 22, 1.7], [86, 64, 2.6], [93, 14, 0.9], [14, 88, 2.3], [62, 46, 1.4]];
const starfield = () => h("span", { class: "sk-stars", "aria-hidden": "true" }, STARS.map(([x, y, d]) => { const s = h("i", {}); s.style.cssText = `left:${x}%;top:${y}%;animation-delay:${d}s`; return s; }));

const planetLine = (list, when) => (list?.length ? `${when}: ${list.map((p) => `${p.name} (${p.dir})`).join(", ")}` : null);
const passLine = (p) => `${dayLabel(p.start)} · ${p.minutes} min, ${p.from} to ${p.to}, ${p.max}° high`;
const meteorLine = (m) => `${m.name} peak ${m.peak_label}${m.moon ? ` · moon ${m.moon} lit` : ""}`;

/** "▶ See The Sky In Motion": opens the window, where the night plays (Brad, Dec. 7, 2026). */
const motion = () => (CARD ? null : h("button", { type: "button", class: "pill-btn primary sk-motion", onclick: (e) => openWindow("sky", e.currentTarget.closest(".tile-w")) }, "▶ See The Sky In Motion"));

/** Extra large and the share picture (?card=sky): the window's star chart without its controls (the picture: an hour
 *  after dark; the tile: right now), and tonight's highlights beside it (Brad, Dec. 7, 2026). */
function skyPicture(d, map, head) {
  const pass = d.passes?.[0], m = d.meteors?.[0], planets = [...(d.evening_planets || []).map((p) => `${p.name} (evening)`), ...(d.morning_planets || []).map((p) => `${p.name} (before dawn)`)];
  const row = (icon, big, small) => h("li", {}, h("span", { class: "sk-pic-i", "aria-hidden": "true" }, icon), h("div", {}, h("b", {}, big), small ? h("small", {}, small) : null));
  return h("div", { class: "tile-body sk-tile sk-pic" }, head("moon", SKY_COLOR, "Tonight's Night Sky"),
    h("div", { class: "sk-pic-grid" }, starChart(d, map, { live: !CARD }),
      h("ul", { class: "sk-pic-list", role: "list" },
        row(moonSvg(d.moon?.phase, d.moon?.lit, 30), d.moon?.phase || "Moon", `${d.moon?.lit || ""} lit`),
        row("🌆", `Dark by ${clock(d.dark)}`, d.clouds ? `${d.clouds.label} skies, ${d.clouds.percent}% cloud cover` : null),
        planets.length ? row("🪐", planets.slice(0, 2).join(", "), planets.length > 2 ? `and ${planets.slice(2).map((p) => p.replace(/ \(.*/, "")).join(", ")} before dawn` : null) : null,
        pass ? row("🛰️", "Space Station", passLine(pass)) : null,
        m ? row("☄️", `${m.name} peak ${m.peak_label}`, m.moon ? `moon ${m.moon} lit` : null) : null,
        CARD ? null : h("li", {}, motion()))));
}

export function skyTile(d, size, head, map) {
  if (size === "xl" && map?.stars) return skyPicture(d, map, head);
  const pass = d.passes?.[0], m = d.meteors?.[0];
  const lines = [
    d.aurora ? h("li", { class: "sk-alert" }, "🌌 ", h("b", {}, "Aurora possible"), ` · a strong geomagnetic storm (Kp ${d.aurora.kp}) is forecast`) : null,
    m ? h("li", {}, "☄️ ", meteorLine(m)) : null,
    pass ? h("li", {}, "🛰️ ", h("b", {}, "Space Station "), passLine(pass)) : null,
    planetLine(d.evening_planets, "Evening") ? h("li", {}, "🪐 ", planetLine(d.evening_planets, "Evening")) : null,
    size !== "s" && planetLine(d.morning_planets, "Before dawn") ? h("li", {}, "🌅 ", planetLine(d.morning_planets, "Before dawn")) : null,
  ].filter(Boolean).slice(0, size === "s" ? 2 : size === "m" ? 3 : 5);
  const big = size === "l" || size === "xl";
  const moonEl = h("div", { class: "sk-top" }, moonSvg(d.moon?.phase, d.moon?.lit, size === "s" ? 44 : size === "xl" ? 112 : big ? 84 : 56),
    h("div", {}, h("b", { class: "sk-phase" }, `${d.moon?.phase || "Moon"} · ${d.moon?.lit || ""} lit`),
      h("small", { class: "tile-meta" }, [d.dark ? `Dark by ${clock(d.dark)}` : null, d.clouds ? `${d.clouds.label}${CARD ? " skies" : " tonight"}` : null].filter(Boolean).join(" · ")))); // a share picture is dated at the top
  if (!big) return h("div", { class: "tile-body sk-tile" }, starfield(), head("moon", SKY_COLOR, "Tonight's Night Sky"), moonEl,
    lines.length ? h("ul", { class: "sk-lines", role: "list" }, lines) : null);
  // large: the moon and the month's phases on the left; tonight's list and the next passes on the right
  const passes = (d.passes || []).slice(1, size === "xl" ? 5 : 3).map((p) => h("li", {}, "🛰️ ", passLine(p)));
  return h("div", { class: "tile-body sk-tile" }, starfield(), head("moon", SKY_COLOR, "Tonight's Night Sky"),
    h("div", { class: "sk-l" }, h("div", {}, moonEl, d.phases?.length ? h("ul", { class: "sk-lines sk-phase-list", role: "list" },
      d.phases.map((p) => h("li", {}, h("b", {}, p.phase), ` · ${shortDay(p.date)}`))) : null),
      h("div", {}, h("ul", { class: "sk-lines", role: "list" }, lines, passes), motion())));
}

const PLANET_DOT = { Mercury: "#c9b8a0", Venus: "#fff4d6", Mars: "#ff8a5c", Jupiter: "#f3dcb0", Saturn: "#e8d28f" };
const stat = (icon, big, small) => h("div", { class: "sk-stat" }, icon, h("div", {}, h("b", {}, big), h("small", {}, small)));
const passTime = (iso) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
const lookUp = (alt) => (alt > 35 ? `about ${Math.round(alt / 5) * 5}° up` : alt > 15 ? `low, about ${Math.round(alt / 5) * 5}° up` : "very low");
const passDay = (iso) => new Date(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });

export function renderSky(d, map) {
  const S = d.sources || {}, today = new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10);
  const chart = map?.stars ? starChart(d, map, { autoplay: true }) : null; // the night plays once on opening
  const chips = (list, when) => (list || []).map((p) => h("li", { class: "sk-chip" }, h("i", { style: `background:${PLANET_DOT[p.name] || "#fff"};box-shadow:0 0 8px ${PLANET_DOT[p.name] || "#fff"}` }),
    h("b", {}, p.name), h("small", {}, `${when} · ${p.dir}`)));
  const phaseLit = { "New Moon": "0%", "First Quarter": "50%", "Full Moon": "100%", "Last Quarter": "50%" };
  fill(document.getElementById("sky-body"),
    d.aurora ? h("section", { class: "card sk-card sk-alert-card" }, h("h3", {}, "🌌 Aurora possible"),
      h("p", {}, `NOAA forecasts a strong geomagnetic storm (Kp ${d.aurora.kp}${d.aurora.scale ? `, ${d.aurora.scale}` : ""}). Storms this strong have been seen as far south as Alabama: look low in the north after dark, away from lights.`)) : null,
    chart ? h("section", { class: "card sk-card sk-hero" }, chart) : null,
    h("section", { class: "sk-stats" },
      stat(moonSvg(d.moon?.phase, d.moon?.lit, 46), d.moon?.phase || "Moon", `${d.moon?.lit || ""} lit tonight`),
      stat(h("span", { class: "sk-emoji" }, "🌆"), `Dark by ${clock(d.dark)}`, `Sunset ${clock(d.sunset)}`),
      stat(h("span", { class: "sk-emoji" }, !d.clouds ? "🌤️" : d.clouds.percent > 70 ? "☁️" : d.clouds.percent > 45 ? "⛅" : "✨"), d.clouds ? `${d.clouds.label} tonight` : "Clouds unknown", d.clouds ? `about ${d.clouds.percent}% cloud cover till midnight` : ""),
      stat(h("span", { class: "sk-emoji" }, "🌙"), `Moonrise ${clock(d.moon?.rise) || "none"}`, `Moonset ${clock(d.moon?.set) || "none"}`)),
    h("div", { class: "sk-grid" },
      h("section", { class: "card sk-card" }, h("h3", {}, "Planets"),
        (d.evening_planets?.length || d.morning_planets?.length) ? h("ul", { class: "sk-chips", role: "list" }, chips(d.evening_planets, "evening"), chips(d.morning_planets, "before dawn"))
          : h("p", { class: "tile-meta" }, "No bright planets up tonight."),
        h("p", { class: "sk-note" }, "10° or more above the horizon an hour after dark, or an hour before dawn. Planets shine steadily; stars twinkle.")),
      h("section", { class: "card sk-card" }, h("h3", {}, "Moon phases"),
        h("ul", { class: "sk-phases-row", role: "list" }, (d.phases || []).map((p) => h("li", {}, moonSvg(p.phase === "Last Quarter" ? "Waning" : "Waxing", phaseLit[p.phase] || "50%", 40),
          h("b", {}, p.phase.replace(" Moon", "")), h("small", {}, shortDay(p.date))))))),
    h("section", { class: "card sk-card" }, h("h3", {}, "Space Station passes"),
      d.passes?.length ? h("ol", { class: "sk-passes", role: "list" }, d.passes.map((p) => h("li", {},
        h("div", { class: "sk-when" }, h("small", {}, passDay(p.start)), h("b", {}, passTime(p.start))),
        h("div", { class: "sk-what" }, h("b", {}, `${p.max}° high · ${p.minutes} min`), h("small", {}, `From the ${p.from} to the ${p.to}, highest in the ${p.high}`)),
        chart && p.track ? h("button", { type: "button", class: "pill-btn sk-watch", onclick: () => chart.playPass(p) }, "▶ Watch") : null)))
        : h("p", { class: "tile-meta" }, "No good passes in the next 10 days."),
      h("p", { class: "sk-note" }, "A bright, steady light gliding across the sky, no blinking. Listed when it's sunlit, our sky is dark, and it climbs 30° or more.")),
    d.showers?.length ? h("section", { class: "card sk-card" }, h("h3", {}, "Meteor showers"),
      h("ul", { class: "sk-showers", role: "list" }, d.showers.filter((s) => s.peak >= today).slice(0, 4).map((s) => {
        const lit = parseFloat(s.moon) || 0;
        const v = showerView(s, d);
        return h("li", {}, h("div", {}, h("b", {}, `☄️ ${s.name}`), h("small", {}, `Peak night ${s.peak_label}`),
            v && v.alt > 0 ? h("small", { class: "sk-look" }, `🧭 Best about ${passTime(v.at)}: ${v.alt > 65 ? "look nearly straight up" : `face ${compassName(v.az)}, ${lookUp(v.alt)}`}`) : null),
          h("div", { class: "sk-moonlight", title: s.moon_note || "" }, h("small", {}, `Moon ${s.moon || "?"} lit`), h("span", { class: "sk-bar" }, h("i", { style: `width:${lit}%` }))),
          chart && v ? h("button", { type: "button", class: "pill-btn sk-watch", onclick: () => chart.playShower(s) }, "▶ Watch") : null);
      })),
      h("p", { class: "sk-note" }, "Best after midnight, away from lights, looking up. Meteors show up all over the sky, but their trails point back to the radiant: face it and look about halfway up. Watch shows it on the map. The less moon, the more meteors. Peaks and moonlight from the ", ext(S.ams, "American Meteor Society"), ".")) : null,
    h("p", { class: "sk-sources" },
      "Sun and moon: the ", ext(S.usno, "U.S. Naval Observatory"), ". Planets: computed from ", ext(S.jpl, "JPL's planetary elements"),
      ". Space Station: computed from NASA's public orbit file (", ext(S.orbit, "Spot the Station"), "). Clouds: the ", ext(S.nws, "National Weather Service"),
      ". Aurora: NOAA's Kp forecast, shown only at G4 or stronger (", ext(S.swpc, "NOAA space weather scales"), "). Stars and constellations: ",
      ext("https://github.com/ofrohn/d3-celestial", "d3-celestial"), "'s data (BSD), from the XHIP Hipparcos catalog; the moon's place, the Astronomical Almanac's low-precision formulas."));
}
