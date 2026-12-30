// Tiles that show they open (Dec. 29, 2026: "people need to be taught widgets are clickable. So, make them bounce
// showing they're clickable, when people are still"). When a visitor holds still for a few seconds (no scrolling,
// mouse, touch or keys), one tile in view presses in: it sinks a little with a shadow inside its edge, then springs
// back out (a hop up at first; Dec. 29, 2026: "make them look like they are pressing in"). While they stay still,
// another tile presses in every few seconds, a different one each time, up to a handful;
// then it rests until they move again. Only tiles that open something (style.css: a tile that opens nothing stays
// still, Dec. 26, 2026); never while a window is open, in a background tab, or for visitors whose device asks for
// reduced motion. The press is `scale` (the tile's hover lift uses `transform`, so they add up), on the
// compositor (scroll-performance rule). A tile opened within 15 seconds of its press is reported with via "nudge"
// (analytics.js), so the opens it brings can be counted.

const STILL_MS = 5000, EVERY_MS = 4000, MAX_HOPS = 6, HOP_MS = 900, CREDIT_MS = 15000;
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
let stillT = 0, hops = 0, recent = [];
export const lastHop = { el: null, at: 0 };

function candidates() {
  const vh = innerHeight, vw = innerWidth;
  return [...document.querySelectorAll(".tile-w:has(> .tile-open)")].filter((t) => {
    if (recent.includes(t)) return false;
    const r = t.getBoundingClientRect();
    const seen = Math.min(r.bottom, vh) - Math.max(r.top, 56); // under the header; a phone seldom shows a whole tile
    return r.width > 40 && r.left >= 0 && r.right <= vw && seen >= Math.min(r.height * 0.6, 260) && seen >= 100;
  });
}

function hop() {
  stillT = 0;
  if (document.hidden || reduce.matches || document.documentElement.classList.contains("win-open") || document.body.classList.contains("editing")) return wait();
  const pool = candidates();
  if (!pool.length) { recent = []; return wait(EVERY_MS); }
  const t = pool[Math.floor(Math.random() * pool.length)];
  recent = [...recent.slice(-3), t];
  t.classList.remove("tile-hop"); void t.offsetWidth; t.classList.add("tile-hop");
  setTimeout(() => t.classList.remove("tile-hop"), HOP_MS);
  Object.assign(lastHop, { el: t, at: Date.now() });
  if (++hops < MAX_HOPS) wait(EVERY_MS);
}

function wait(ms = STILL_MS) { clearTimeout(stillT); stillT = setTimeout(hop, ms); }

function moved() {
  hops = 0;
  document.querySelectorAll(".tile-hop").forEach((t) => t.classList.remove("tile-hop"));
  wait();
}

/** The tile was opened soon after its hop: "nudge" for analytics. */
export function nudged(tile) { return !!tile && lastHop.el === tile && Date.now() - lastHop.at < CREDIT_MS; }

export function startNudge() {
  for (const ev of ["pointermove", "pointerdown", "keydown", "wheel", "touchstart", "scroll"]) addEventListener(ev, moved, { passive: true, capture: true });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) moved(); });
  wait();
}
