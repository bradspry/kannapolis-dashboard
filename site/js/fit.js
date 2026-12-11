// Fit lists to their tile. A tile has a fixed height; on a narrow phone its rows wrap taller, and a long list
// can run out the bottom: the last row cut in half, and anything below the list (an "All openings" button)
// pushed out of sight. This drops rows from the end of the lowest list until the tile's content fits,
// always keeping each list's first row. Rows come back when there's room again (a wider screen).

const HIDDEN = "fitHidden";

/** The lowest bottom edge of the tile's laid-out content, skipping absolutely placed decorations
 *  (snowfall, radar, corner logos) and maps. */
function contentBottom(body) {
  let max = -Infinity;
  // a list in columns that fill one at a time overflows sideways, into a column past the tile's right edge: count
  // that as running out the bottom, so its rows get dropped too
  const right = (body.closest(".tile-w") || body).getBoundingClientRect().right;
  const walk = (el) => {
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.position === "absolute" || cs.position === "fixed" || el.classList.contains("maplibregl-map")) return;
    const r = el.getBoundingClientRect();
    const pastEdge = el.tagName === "LI" && r.left >= right - 1 && getComputedStyle(el.parentElement).columnCount !== "auto";
    if (r.width > 0 && r.height > 0) max = Math.max(max, pastEdge ? 1e6 + r.left : r.bottom);
    // a box that clips its contents (a mini-map's streets) or a drawing ends at its own edge
    if (el instanceof SVGElement || /hidden|clip/.test(cs.overflow)) return;
    for (const c of el.children) walk(c);
  };
  for (const c of body.children) walk(c);
  return max;
}

const rowsOf = (list) => [...list.children].filter((li) => li.tagName === "LI" && li.style.display !== "none" && !li.classList.contains("fit-more"));

// A list may end with <li class="fit-more" data-fit-more="more on the agenda">: it holds its line while the rows
// are fitted, then reads "+ 3 more on the agenda" for the rows left out (data-fit-total counts rows never drawn
// too), or goes away when every row shows.
function sayMore(list) {
  const more = list.querySelector(":scope > li.fit-more");
  if (!more) return;
  const left = Math.max(+list.dataset.fitTotal || 0, [...list.children].filter((li) => li.tagName === "LI" && !li.classList.contains("fit-more")).length) - rowsOf(list).length;
  more.textContent = left > 0 ? `+ ${left} ${more.dataset.fitMore}` : "";
  more.style.display = left > 0 ? "" : "none";
  more.style.visibility = "";
}

export function fitTile(tile) {
  const body = tile.querySelector(":scope > .tile-body") || tile.querySelector(".tile-body");
  if (!body) return;
  for (const li of tile.querySelectorAll("[data-fit-hidden]")) { li.style.display = ""; delete li.dataset[HIDDEN]; }
  const box = tile.getBoundingClientRect();
  if (!box.height) return; // not laid out yet: a later fit (load, fonts, resize) does it
  // the "more" line holds its place while the rows are fitted (an invisible stand-in, never left showing: Safari
  // showed "+ 9 more" when a fit stopped before the end, Dec. 11, 2026)
  for (const li of tile.querySelectorAll("li.fit-more")) { li.style.display = ""; li.style.visibility = "hidden"; li.textContent = "+ 9 more"; }
  const limit = box.bottom - 4; // content may run into the bottom padding: it's still in view
  const oneLine = (l) => { const r = rowsOf(l); return r.length > 1 && Math.abs(r[0].getBoundingClientRect().top - r[r.length - 1].getBoundingClientRect().top) < 2; };
  const lists = new Set([...body.querySelectorAll("ul, ol")].filter((l) => !l.closest(".maplibregl-map") && !oneLine(l))); // a strip of side-by-side items (a forecast) never gets shorter
  let bottom = contentBottom(body);
  for (let i = 0; i < 60 && bottom > limit; i++) {
    // the list whose last row sits lowest, among lists with a row to spare
    let pick = null, from = null, low = -Infinity;
    for (const l of lists) {
      const rows = rowsOf(l);
      if (rows.length < 2) continue;
      const b = rows[rows.length - 1].getBoundingClientRect().bottom;
      if (b > low) { low = b; pick = rows[rows.length - 1]; from = l; }
    }
    if (!pick) break;
    // Hide rows from the end of that list until the content gets shorter. Wrapping chips may need a few to
    // free a line; a single row of side-by-side items never does, so those rows come back and the list is skipped.
    const tried = [];
    let now = bottom;
    for (let row = pick; row && now >= bottom - 0.5; ) {
      row.style.display = "none"; tried.push(row);
      now = contentBottom(body);
      const rows = rowsOf(from);
      row = rows.length > 1 ? rows[rows.length - 1] : null;
    }
    if (now >= bottom - 0.5) { for (const r of tried) r.style.display = ""; lists.delete(from); continue; }
    for (const r of tried) r.dataset[HIDDEN] = "1";
    bottom = now;
  }
  for (const l of body.querySelectorAll("ul, ol")) sayMore(l);
}

export function fitAll(root = document) {
  for (const t of root.querySelectorAll(".tile-w")) fitTile(t);
}
// the share pictures (etl/share_shots.mjs) fit once more just before each screenshot: an emoji font that arrives
// late draws taller, and a fit made before it can leave rows out that fit (Dec. 11, 2026)
if (typeof window !== "undefined") window.__fitAll = fitAll;

let queued = 0;
/** Fit on the next frame (once, however many times it's asked). */
export function fitSoon(root = document) {
  cancelAnimationFrame(queued);
  queued = requestAnimationFrame(() => fitAll(root));
}

// Rows change height when fonts and images arrive and when the screen changes width.
if (typeof window !== "undefined") {
  let t = 0;
  window.addEventListener("resize", () => { clearTimeout(t); t = setTimeout(() => fitAll(), 150); });
  window.addEventListener("load", () => fitAll());
  document.fonts?.ready.then(() => fitAll());
}
