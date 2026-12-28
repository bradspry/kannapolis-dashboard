// The Kannapolis Crossword (Dec. 15, 2026): a series of puzzles made from Kannapolis itself, newest first. The
// first is Car Town ("make a crossword puzzle out of the names"), the neighborhood off Ridge Avenue where the streets
// are named for cars: every answer is one of its streets (the ten brands and Austin Ave, the core the owner picked).
// Play it in the window: type, the arrow keys move, a second tap on a square turns across into down; Check marks wrong
// letters, Reveal fills a word or the puzzle. Each puzzle's progress is kept in this browser. A puzzle with a map (its
// streets' lines) lights each street up with its name once it's solved. Earlier puzzles are listed under the newest.
// Puzzles: data/manual/crossword.json (one entry each, with sources); the grids: etl/build_crossword.py.
import { h, fill, CARD } from "../ui.js";

const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls, onclick: (ev) => ev.stopPropagation() }, label);
const keyOf = (P) => `kdash-crossword-${P.slug.replace(/-/g, "")}`; // Car Town: kdash-crossword-cartown, as it was
// a share picture (?card=) is for everyone: always the blank puzzle, never this browser's answers
const saved = (P) => { if (CARD) return {}; try { return JSON.parse(localStorage.getItem(keyOf(P))) || {}; } catch { return {}; } };
const save = (P, s) => { try { localStorage.setItem(keyOf(P), JSON.stringify(s)); } catch { /* private mode: play without saving */ } };
const lettersOf = (P) => saved(P).letters || {};
const newest = (S) => S.puzzles[0];
let showing = null; // the puzzle the window shows, for its Share button (its own page)
export const shownPuzzle = () => showing;
// the puzzle a tile or box shows: the newest, or in a share picture for one puzzle (?card=crossword&puzzle=car-town), that one
const featured = (S) => { const q = CARD && new URLSearchParams(location.search).get("puzzle"); return (q && S.puzzles.find((p) => p.slug === q)) || newest(S); };
const day = (p) => new Date(`${p.published}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

/** Every square: "r,c" -> { r, c, ch, across, down } (the entries through it). */
function cellsOf(X) {
  const cells = new Map();
  for (const e of X.entries) [...e.answer].forEach((ch, i) => {
    const r = e.row + (e.down ? i : 0), c = e.col + (e.down ? 0 : i), k = `${r},${c}`;
    if (!cells.has(k)) cells.set(k, { r, c, ch, k });
    cells.get(k)[e.down ? "down" : "across"] = e;
  });
  return cells;
}
const keysOf = (e) => [...e.answer].map((_, i) => `${e.row + (e.down ? i : 0)},${e.col + (e.down ? 0 : i)}`);
const solvedOf = (X, letters) => X.entries.filter((e) => keysOf(e).every((k, i) => letters[k] === e.answer[i]));

/** The grid as a small drawing, the letters filled in so far (tiles). */
function miniGrid(X, letters = lettersOf(X)) {
  const NS = "http://www.w3.org/2000/svg", S = 20;
  const el = (tag, a, t) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) n.setAttribute(k, v); if (t) n.textContent = t; return n; };
  const svg = el("svg", { viewBox: `0 0 ${X.cols * S} ${X.rows * S}`, class: "cw-mini", role: "img", "aria-label": `${X.title} crossword: ${X.entries.length} clues` });
  const nums = new Map(X.entries.map((e) => [`${e.row},${e.col}`, e.number]));
  for (const c of cellsOf(X).values()) {
    svg.append(el("rect", { x: c.c * S + 0.5, y: c.r * S + 0.5, width: S - 1, height: S - 1, rx: 2, class: "cw-mini-sq" }));
    if (nums.has(c.k)) svg.append(el("text", { x: c.c * S + 2.5, y: c.r * S + 7, class: "cw-mini-n" }, String(nums.get(c.k))));
    if (letters[c.k]) svg.append(el("text", { x: c.c * S + S / 2, y: c.r * S + 15.5, class: "cw-mini-l" }, letters[c.k]));
  }
  return svg;
}
const redrawMinis = (X) => document.querySelectorAll(`.cw-mini-wrap[data-slug="${X.slug}"]`).forEach((w) => w.replaceChildren(miniGrid(X)));
const miniWrap = (X, letters) => h("div", { class: "cw-mini-wrap", "data-slug": X.slug }, miniGrid(X, letters));

/** The News front page's Crossword box: the grid as it stands and a way in. */
export function crosswordBox(S, play) {
  const X = featured(S), letters = lettersOf(X), done = solvedOf(X, letters).length, n = X.entries.length;
  return h("section", { class: "fp-box fp-puzzle" }, h("h3", { class: "fp-section" }, "Crossword"),
    h("button", { type: "button", class: "fp-puzzle-btn", onclick: play, "aria-label": `Play the crossword: ${X.title}` },
      h("div", { class: "fp-kicker" }, X.title), h("span", { class: "fp-h4" }, X.tagline),
      miniWrap(X, letters),
      h("p", { class: "fp-credit small" }, done === n ? "Solved" : done ? `${done} of ${n} solved` : `${n} clues`)),
    h("button", { type: "button", class: "fp-section-link", onclick: play }, done ? "Keep going" : "Play", " ›"));
}

export function crosswordTile(S, size, head) {
  const X = featured(S), top = head("crossword", S.color, S.name);
  const letters = lettersOf(X), done = solvedOf(X, letters).length, n = X.entries.length;
  const status = h("p", { class: "tile-meta" }, done === n ? `🏁 Solved${X.solved ? `: ${X.solved}` : ""}` : done ? `${done} of ${n} solved` : `${n} clues · ${X.tagline}`);
  const lead = h("div", {}, h("div", { class: "bb-next-label" }, X === newest(S) ? "Newest puzzle" : day(X)), h("div", { class: "km-title" }, X.title), status);
  const grid = miniWrap(X, letters);
  if (size === "s") return h("div", { class: "tile-body" }, top, lead);
  if (size === "m") return h("div", { class: "tile-body cw-tile-m" }, top, h("div", { class: "cw-tile-row" }, lead, grid));
  const first = X.entries.find((e) => !keysOf(e).every((k, i) => letters[k] === e.answer[i])) || X.entries[0];
  if (size === "xl") { // every clue beside the grid, like the puzzle page (and the share picture): the puzzle's name up top, the series beside it
    const xtop = head("crossword", S.color, h("span", { class: "cw-xl-name" }, h("b", {}, X.title), h("span", {}, S.name)));
    const list = (d) => h("div", {}, h("div", { class: "mini-head" }, d ? "Down" : "Across"),
      h("ol", { class: "cw-tile-clues", role: "list" }, X.entries.filter((e) => e.down === d).map((e) => h("li", { class: keysOf(e).every((k, i) => letters[k] === e.answer[i]) ? "done" : "" }, h("b", {}, String(e.number)), h("span", {}, e.clue)))));
    return h("div", { class: "tile-body" }, xtop, h("div", { class: `tile-split top cw-tile-xl${n > 14 ? " cw-many" : ""}` }, // many clues (State Town's 21): smaller type, so all fit
      h("div", { class: "cw-tile-left" }, status, h("div", { class: "cw-tile-cols" }, list(false), list(true))), grid));
  }
  return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top cw-tile-split" },
    h("div", {}, lead, h("p", { class: "cw-tile-intro" }, X.intro),
      h("div", { class: "cw-tile-clue" }, h("b", {}, `${first.number} ${first.down ? "Down" : "Across"}`), " ", first.clue)), grid));
}

/** A puzzle's streets, drawn from their lines: faint until solved, then in color with their names. */
function streetMap(X, solved) {
  const NS = "http://www.w3.org/2000/svg", W = 560;
  // framed on the puzzle's own streets, with a margin
  const car = X.entries.flatMap((x) => (X.roads[x.street] || []).flat());
  const K = Math.cos((35.484 * Math.PI) / 180), pad = 0.0009;
  const w = Math.min(...car.map((p) => p[0])) - pad, e = Math.max(...car.map((p) => p[0])) + pad, s = Math.min(...car.map((p) => p[1])) - pad, n = Math.max(...car.map((p) => p[1])) + pad;
  const H = Math.round((W * (n - s)) / ((e - w) * K));
  const xy = ([lon, lat]) => [((lon - w) / (e - w)) * W, ((n - lat) / (n - s)) * H];
  const el = (tag, a, t) => { const x = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) x.setAttribute(k, v); if (t) x.textContent = t; return x; };
  const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "cw-map", role: "img", "aria-label": `Map of ${X.title}'s streets` });
  const byStreet = new Map(X.entries.filter((x) => x.street).map((x) => [x.street, x]));
  const path = (lines) => lines.map((l) => `M${l.map((p) => xy(p).map((v) => v.toFixed(1)).join(",")).join("L")}`).join("");
  const extra = new Map(X.entries.flatMap((x) => (x.also || []).map((n) => [n, x]))); // a second street lit by the same answer (Lady Town: Iris Cir)
  for (const [name, lines] of Object.entries(X.roads)) if (!byStreet.has(name) && !extra.has(name)) svg.append(el("path", { d: path(lines), class: `cw-road${name === X.landmark ? " major" : ""}` }));
  for (const [name, x] of extra) if (X.roads[name]) svg.append(el("path", { d: path(X.roads[name]), class: `cw-car${solved.has(x.answer) ? " on" : ""}` }));
  for (const [name, x] of byStreet) {
    const lines = X.roads[name]; if (!lines) continue;
    const ok = solved.has(x.answer);
    svg.append(el("path", { d: path(lines), class: `cw-car${ok ? " on" : ""}` }));
    if (ok) { // the name at the middle of its longest piece
      const l = lines.reduce((a, b) => (b.length > a.length ? b : a)), [x0, y0] = xy(l[0]), [x1, y1] = xy(l.at(-1)), [mx, my] = xy(l[Math.floor(l.length / 2)]);
      let ang = (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI; if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
      svg.append(el("text", { x: mx.toFixed(1), y: my.toFixed(1), transform: `rotate(${ang.toFixed(0)} ${mx.toFixed(1)} ${my.toFixed(1)})`, class: "cw-car-name", dy: "-5" }, name));
    }
  }
  const mark = X.landmark && X.roads[X.landmark];
  if (mark) { // the landmark's name where it's inside the frame
    const inside = mark.flat().map(xy).filter(([x, y]) => x > 40 && x < W - 120 && y > 20 && y < H - 20);
    if (inside.length) { const [mx, my] = inside[Math.floor(inside.length / 2)]; svg.append(el("text", { x: mx + 9, y: my, class: "cw-road-name" }, X.landmark)); }
  }
  return svg;
}

/** The lower 48 (Albers equal-area, the usual U.S. map), each answer's state lit once it's solved (State Town; the owner,
 * Dec. 16, 2026: CAROLINA lights both Carolinas, DAKOTA both Dakotas). A star marks Kannapolis. */
function statesMap(X, solved) {
  const NS = "http://www.w3.org/2000/svg", W = 560, H = 350, r = Math.PI / 180;
  const p1 = 29.5 * r, p2 = 45.5 * r, n = (Math.sin(p1) + Math.sin(p2)) / 2, C = Math.cos(p1) ** 2 + 2 * n * Math.sin(p1);
  const rho = (lat) => Math.sqrt(C - 2 * n * Math.sin(lat * r)) / n, rho0 = rho(37.5);
  const raw = ([lon, lat]) => { const t = n * (lon + 96) * r, q = rho(lat); return [q * Math.sin(t), rho0 - q * Math.cos(t)]; };
  const all = Object.values(X.us_states).flatMap((s) => s.rings.flat()).map(raw);
  const x0 = Math.min(...all.map((p) => p[0])), x1 = Math.max(...all.map((p) => p[0])), y0 = Math.min(...all.map((p) => p[1])), y1 = Math.max(...all.map((p) => p[1]));
  const k = Math.min((W - 16) / (x1 - x0), (H - 16) / (y1 - y0)), ox = (W - k * (x1 - x0)) / 2, oy = (H - k * (y1 - y0)) / 2;
  const xy = (p) => { const [x, y] = raw(p); return [ox + (x - x0) * k, H - oy - (y - y0) * k]; };
  const el = (tag, a, t) => { const x = document.createElementNS(NS, tag); for (const [kk, v] of Object.entries(a)) x.setAttribute(kk, v); if (t) x.textContent = t; return x; };
  const lit = new Set(), named = new Set();
  for (const [ans, names] of Object.entries(X.states)) for (const s of names) { named.add(s); if (solved.has(ans)) lit.add(s); }
  const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "cw-us", role: "img", "aria-label": `Map of the states: ${lit.size} of ${named.size} lit` });
  for (const [name, s] of Object.entries(X.us_states)) {
    const d = s.rings.map((ring) => `M${ring.map((p) => xy(p).map((v) => v.toFixed(1)).join(",")).join("L")}Z`).join("");
    // filled in once its answer is solved; until then an answer's state looks like any other, so nothing is given away
    const shape = el("path", { d, class: `cw-st${lit.has(name) ? " on" : ""}` });
    if (lit.has(name)) shape.append(el("title", {}, name)); // a name only once solved, so hovering gives nothing away
    svg.append(shape);
  }
  const [kx, ky] = xy([-80.62, 35.48]);
  svg.append(el("text", { x: kx.toFixed(1), y: ky.toFixed(1), class: "cw-us-star", dy: "4" }, "★"));
  return svg;
}

export function renderCrossword(S, slug = null) {
  const X = S.puzzles.find((p) => p.slug === slug) || newest(S);
  showing = X;
  const cells = cellsOf(X), letters = lettersOf(X);
  const inputs = new Map(), clueEls = new Map();
  let cur = null, down = false, bad = new Set();
  const banner = h("div", { class: "cw-banner", hidden: "" }, `🏁 Solved!${X.solved ? ` ${X.solved}` : ""}`);
  const count = h("span", { class: "cw-count" });
  const mapBox = h("div", { class: "cw-mapbox" });
  const usBox = h("div", { class: "cw-mapbox" });
  const entryAt = (k, d) => cells.get(k)?.[d ? "down" : "across"];

  const paint = () => {
    const e = cur && (entryAt(cur, down) || entryAt(cur, !down)), on = new Set(e ? keysOf(e) : []);
    for (const [k, inp] of inputs) {
      inp.value = letters[k] || "";
      inp.parentElement.classList.toggle("on", on.has(k));
      inp.parentElement.classList.toggle("cur", k === cur);
      inp.parentElement.classList.toggle("bad", bad.has(k));
    }
    const solved = new Set(solvedOf(X, letters).map((x) => x.answer));
    for (const [x, li] of clueEls) { li.classList.toggle("on", x === e); li.classList.toggle("done", solved.has(x.answer)); }
    count.textContent = `${solved.size} of ${X.entries.length} solved`;
    banner.hidden = solved.size !== X.entries.length;
    if (X.roads) mapBox.replaceChildren(streetMap(X, solved));
    if (X.us_states) usBox.replaceChildren(statesMap(X, solved));
  };
  const store = () => { save(X, { ...saved(X), letters }); redrawMinis(X); };
  const focus = (k) => { cur = k; if (!entryAt(k, down)) down = !down; inputs.get(k)?.focus({ preventScroll: true }); paint(); };
  const step = (k, by) => { // the next square along the current word's direction, if there is one
    const [r, c] = k.split(",").map(Number), nk = down ? `${r + by},${c}` : `${r},${c + by}`;
    return cells.has(nk) ? nk : null;
  };
  const type = (k, ch) => {
    letters[k] = ch; bad.delete(k); store();
    const nk = step(k, 1); nk ? focus(nk) : paint();
  };

  const nums = new Map(X.entries.map((e) => [`${e.row},${e.col}`, e.number]));
  const grid = h("div", { class: "cw-grid", style: `--cols:${X.cols}; --rows:${X.rows}`, role: "group", "aria-label": "Crossword grid" });
  for (let r = 0; r < X.rows; r++) for (let c = 0; c < X.cols; c++) {
    const k = `${r},${c}`, cell = cells.get(k);
    if (!cell) { grid.append(h("div", { class: "cw-blank", "aria-hidden": "true" })); continue; }
    const inp = h("input", { type: "text", maxlength: "2", autocomplete: "off", autocorrect: "off", autocapitalize: "characters", spellcheck: "false", "aria-label": `Row ${r + 1}, column ${c + 1}` });
    inp.addEventListener("mousedown", (ev) => { if (cur === k) { ev.preventDefault(); if (entryAt(k, !down)) { down = !down; paint(); } } });
    inp.addEventListener("focus", () => { if (cur !== k) focus(k); });
    inp.addEventListener("input", () => {
      const ch = (inp.value.toUpperCase().match(/[A-Z]/g) || []).pop();
      if (ch) type(k, ch); else { delete letters[k]; store(); paint(); }
    });
    inp.addEventListener("keydown", (ev) => {
      const [rr, cc] = k.split(",").map(Number);
      const go = (dr, dc, d) => { ev.preventDefault(); let r2 = rr + dr, c2 = cc + dc; while (r2 >= 0 && r2 < X.rows && c2 >= 0 && c2 < X.cols && !cells.has(`${r2},${c2}`)) { r2 += dr; c2 += dc; } if (cells.has(`${r2},${c2}`)) { down = d; focus(`${r2},${c2}`); } else if (down !== d && entryAt(k, d)) { down = d; paint(); } };
      if (ev.key === "ArrowRight") go(0, 1, false); else if (ev.key === "ArrowLeft") go(0, -1, false);
      else if (ev.key === "ArrowDown") go(1, 0, true); else if (ev.key === "ArrowUp") go(-1, 0, true);
      else if (ev.key === "Enter") { ev.preventDefault(); if (entryAt(k, !down)) { down = !down; paint(); } }
      else if (ev.key === "Backspace" && !letters[k]) { ev.preventDefault(); const pk = step(k, -1); if (pk) { delete letters[pk]; store(); focus(pk); } }
      else if (/^[a-z]$/i.test(ev.key) && !ev.metaKey && !ev.ctrlKey) { ev.preventDefault(); type(k, ev.key.toUpperCase()); }
    });
    inputs.set(k, inp);
    grid.append(h("div", { class: "cw-sq" }, nums.has(k) ? h("span", { class: "cw-n" }, String(nums.get(k))) : null, inp));
  }

  const clueList = (d) => h("div", { class: "cw-clues-col" }, h("h4", {}, d ? "Down" : "Across"),
    h("ol", { class: "cw-clues", role: "list" }, X.entries.filter((e) => e.down === d).map((e) => {
      // a clue takes you to its first square, by click or from the keyboard (a button in the list item, Dec. 28, 2026)
      const li = h("li", {}, h("button", { type: "button", class: "cw-clue", onclick: () => { down = d; focus(`${e.row},${e.col}`); } },
        h("b", {}, String(e.number)), h("span", {}, e.clue)));
      clueEls.set(e, li); return li;
    })));
  const wordOf = () => cur && (entryAt(cur, down) || entryAt(cur, !down));
  const btn = (label, fn) => h("button", { type: "button", class: "pill-btn", onclick: fn }, label);
  const tools = h("div", { class: "cw-tools" },
    btn("Check", () => { bad = new Set([...cells.keys()].filter((k) => letters[k] && letters[k] !== cells.get(k).ch)); paint(); }),
    btn("Reveal word", () => { const e = wordOf(); if (!e) return; keysOf(e).forEach((k, i) => { letters[k] = e.answer[i]; bad.delete(k); }); store(); paint(); }),
    btn("Reveal puzzle", () => { if (!confirm("Reveal every answer?")) return; for (const [k, c] of cells) letters[k] = c.ch; bad.clear(); store(); paint(); }),
    btn("Start over", () => { if (!confirm("Clear the puzzle and start over?")) return; for (const k of Object.keys(letters)) delete letters[k]; bad.clear(); store(); paint(); }));

  const others = S.puzzles.filter((p) => p !== X);
  const body = document.getElementById("crossword-body");
  fill(body,
    h("section", { class: "card cw-hero" }, h("div", { class: "bb-next-label" }, X === newest(S) ? `${S.name} · newest puzzle` : S.name), h("h3", {}, X.title),
      h("p", {}, X.intro), h("p", { class: "tile-meta" }, `${X.where ? `${X.where}. ` : ""}Tap a square or a clue and type; tap the square again (or press Enter) to switch between across and down.`)),
    h("section", { class: "card cw-play" },
      h("div", { class: "cw-board" }, banner, grid, h("div", { class: "cw-status" }, count), tools),
      h("div", { class: "cw-clue-cols" }, clueList(false), clueList(true))),
    X.roads ? [h("h3", { class: "about-h" }, X.map_title || "On the map"), h("div", { class: "card" }, mapBox, X.map_note ? h("p", { class: "tile-meta" }, X.map_note) : null)] : null,
    X.us_states ? [h("h3", { class: "about-h" }, X.states_title || "The states"), h("div", { class: "card" }, usBox, X.states_note ? h("p", { class: "tile-meta" }, X.states_note) : null)] : null,
    others.length ? [h("h3", { class: "about-h" }, X === newest(S) ? "Earlier puzzles" : "More puzzles"),
      h("ul", { class: "cw-more", role: "list" }, others.map((p) => {
        const l = lettersOf(p), d = solvedOf(p, l).length;
        return h("li", {}, h("button", { type: "button", onclick: () => { renderCrossword(S, p.slug); body.closest(".win-body")?.scrollTo({ top: 0 }); } },
          miniWrap(p, l), h("span", {}, h("b", {}, p.title), h("small", {}, `${day(p)} · ${d === p.entries.length ? "solved" : d ? `${d} of ${p.entries.length} solved` : p.tagline}`))));
      }))] : null,
    h("p", { class: "note" }, "Sources: ", ...X.sources.flatMap((s, i) => [i ? " · " : "", ext(s.url, s.label)]),
      ". Each clue's source (by clue, so the links don't give the answers away): ",
      ...X.entries.flatMap((e, i) => [i ? ", " : "", ext(e.source, `${e.number} ${e.down ? "Down" : "Across"}`)]), "."));
  paint();
}
