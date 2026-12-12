// The sky over Kannapolis, drawn: a dome (overhead in the middle, the horizon around the edge, north up and east on the
// left, as when you lie back and look up) with the real stars, constellations, planets and moon for any moment of the
// night, and a Space Station pass's path. Computed here: stars from starmap.json (XHIP via d3-celestial); planets from
// JPL's approximate Keplerian elements; the moon from the Astronomical Almanac's low-precision formulas (about 0.3
// degrees); the sun for the sky's color. A slider picks the time; Play runs the night (only when asked, and not for
// anyone who prefers reduced motion).
import { h } from "../ui.js";

const LAT = 35.4874, LON = -80.6217, R = Math.PI / 180;
const jd = (t) => t.getTime() / 864e5 + 2440587.5;
const gmst = (t) => (((280.46061837 + 360.98564736629 * (jd(t) - 2451545)) % 360) + 360) % 360;

/** Equatorial (degrees) to altitude and azimuth (degrees) over Kannapolis at time t. */
function altaz(ra, dec, t) {
  const ha = (gmst(t) + LON - ra) * R, d = dec * R, la = LAT * R;
  const alt = Math.asin(Math.sin(la) * Math.sin(d) + Math.cos(la) * Math.cos(d) * Math.cos(ha));
  const az = Math.atan2(-Math.cos(d) * Math.sin(ha), Math.sin(d) * Math.cos(la) - Math.cos(d) * Math.sin(la) * Math.cos(ha));
  return [alt / R, ((az / R) + 360) % 360];
}

// JPL "Approximate Positions of the Planets", Table 1 (1800-2050): a, e, I, L, long. perihelion, long. node; rates per century
const EL = {
  Mercury: [[0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593], [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081]],
  Venus: [[0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255], [0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418]],
  Earth: [[1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0], [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0]],
  Mars: [[1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891], [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343]],
  Jupiter: [[5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909], [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106]],
  Saturn: [[9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448], [-0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794]],
};
function helio(name, t) {
  const T = (jd(t) - 2451545) / 36525, [v, r] = EL[name];
  const [a, e, I, L, wb, node] = v.map((x, i) => x + r[i] * T);
  const w = (wb - node) * R, M = ((((L - wb) % 360) + 540) % 360 - 180) * R, inc = I * R, n = node * R;
  let E = M + e * Math.sin(M);
  for (let k = 0; k < 8; k++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  const xp = a * (Math.cos(E) - e), yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const [cw, sw, cn, sn, ci, si] = [Math.cos(w), Math.sin(w), Math.cos(n), Math.sin(n), Math.cos(inc), Math.sin(inc)];
  return [(cw * cn - sw * sn * ci) * xp + (-sw * cn - cw * sn * ci) * yp, (cw * sn + sw * cn * ci) * xp + (-sw * sn + cw * cn * ci) * yp, sw * si * xp + cw * si * yp];
}
const OB = 23.43928 * R;
const eclToRaDec = (x, y, z) => { const ye = y * Math.cos(OB) - z * Math.sin(OB), ze = y * Math.sin(OB) + z * Math.cos(OB); return [((Math.atan2(ye, x) / R) + 360) % 360, Math.atan2(ze, Math.hypot(x, ye)) / R]; };
const planetRaDec = (name, t) => { const p = helio(name, t), g = helio("Earth", t); return eclToRaDec(p[0] - g[0], p[1] - g[1], p[2] - g[2]); };
const sunRaDec = (t) => { const g = helio("Earth", t); return eclToRaDec(-g[0], -g[1], -g[2]); };
/** The moon (Astronomical Almanac low-precision formulas): ecliptic longitude and latitude, then equatorial. */
function moonRaDec(t) {
  const T = (jd(t) - 2451545) / 36525, s = (deg) => Math.sin(deg * R);
  const lam = 218.32 + 481267.881 * T + 6.29 * s(135.0 + 477198.87 * T) - 1.27 * s(259.3 - 413335.36 * T) + 0.66 * s(235.7 + 890534.22 * T)
    + 0.21 * s(269.9 + 954397.74 * T) - 0.19 * s(357.5 + 35999.05 * T) - 0.11 * s(186.5 + 966404.03 * T);
  const bet = 5.13 * s(93.3 + 483202.02 * T) + 0.28 * s(228.2 + 960400.89 * T) - 0.28 * s(318.3 + 6003.15 * T) - 0.17 * s(217.6 - 407332.21 * T);
  const l = lam * R, b = bet * R;
  return eclToRaDec(Math.cos(b) * Math.cos(l), Math.cos(b) * Math.sin(l), Math.sin(b));
}

const COMPASS = ["north", "north-northeast", "northeast", "east-northeast", "east", "east-southeast", "southeast", "south-southeast",
  "south", "south-southwest", "southwest", "west-southwest", "west", "west-northwest", "northwest", "north-northwest"];
export const compassName = (az) => COMPASS[Math.round((((az % 360) + 360) % 360) / 22.5) % 16];
/** The dark hours of the night that starts on `ymd` (the sun 12 degrees down, nautical twilight's end and start). */
function nightOf(ymd, tz = "-05:00") {
  let t = new Date(`${ymd}T16:00:00${tz}`), dark = null;
  for (let k = 0; k < 24 * 12; k++, t = new Date(t.getTime() + 5 * 60e3)) {
    const sun = altaz(...sunRaDec(t), t)[0];
    if (!dark && sun < -12) dark = t;
    else if (dark && sun > -12) return { dark, dawn: t };
  }
  return null;
}
/** A meteor shower's peak night as the sky map sees it (Brad, Dec. 11, 2026): the dark hours, and the time its radiant (the
 *  point its meteors seem to fly out of, from the AMS calendar) is highest, with where to face then. */
export function showerView(s, sky) {
  if (!s?.radiant) return null;
  const n = nightOf(s.peak, sky?.tz);
  if (!n) return null;
  let best = null;
  for (let t = n.dark; t <= n.dawn; t = new Date(t.getTime() + 10 * 60e3)) {
    const [alt, az] = altaz(s.radiant[0], s.radiant[1], t);
    if (!best || alt > best.alt) best = { at: t, alt, az };
  }
  return { ...n, ...best };
}

const PLANET_COLORS = { Mercury: "#c9b8a0", Venus: "#fff4d6", Mars: "#ff8a5c", Jupiter: "#f3dcb0", Saturn: "#e8d28f" };
/** A star's color from its B-V index: blue-white to white to yellow to orange. */
function starColor(bv) {
  const stops = [[-0.3, [155, 176, 255]], [0.0, [202, 215, 255]], [0.4, [248, 247, 255]], [0.8, [255, 244, 222]], [1.2, [255, 214, 165]], [1.8, [255, 187, 120]]];
  const b = Math.max(-0.3, Math.min(1.8, bv));
  for (let i = 1; i < stops.length; i++) if (b <= stops[i][0]) {
    const [b0, c0] = stops[i - 1], [b1, c1] = stops[i], f = (b - b0) / (b1 - b0);
    return `rgb(${c0.map((c, k) => Math.round(c + (c1[k] - c) * f)).join(",")})`;
  }
  return "rgb(255,187,120)";
}

/** The chart: a canvas plus its controls. `sky` is sky.json (tonight's times, passes); `map` is starmap.json. */
export function starChart(sky, map, { live = false, autoplay = false } = {}) {
  const canvas = h("canvas", { class: "sc-canvas", role: "img", "aria-label": "Star chart of the sky over Kannapolis" });
  const label = h("b", { class: "sc-time" });
  const at = (day, hm) => new Date(`${day}T${hm}:00${(sky.tz || "-05:00")}`);
  const next = new Date(`${sky.date}T12:00`); next.setDate(next.getDate() + 1);
  const nextDay = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-${String(next.getDate()).padStart(2, "0")}`;
  const night = at(sky.date, sky.dark || "17:40"), dusk = new Date(night), dawn = at(nextDay, sky.dawn || "06:50");
  const span = Math.round((dawn - dusk) / 60e3);
  /** Back to tonight (after watching a pass on another night). */
  const tonight = () => { pass = null; shower = null; meteors = []; tilt = 25; dusk.setTime(night.getTime()); slider.max = span; };
  // An hour after dark; `live` (Home's extra-large tile at night): the sky right now, between dusk and dawn.
  const start = live ? Math.max(0, Math.min(span, Math.round((Date.now() - dusk) / 60e3))) : Math.min(60, span);
  const slider = h("input", { type: "range", min: 0, max: span, step: "any", value: start, class: "sc-slider", "aria-label": "Time of night" });
  let pass = null, shower = null, meteors = [], raf = 0, view = 180, tilt = 25; // tilt: degrees up the middle of the view is // facing south: the planets, Orion, the moon's path
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const time = () => new Date(dusk.getTime() + Number(slider.value) * 60e3);

  function draw() {
    const t = time(), css = canvas.clientWidth || 640, W = css, H = Math.round(css * 0.56), dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== W * dpr || canvas.height !== H * dpr) { canvas.width = W * dpr; canvas.height = H * dpr; }
    const c = canvas.getContext("2d"); c.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Standing on the ground facing `view` (an azimuth): a stereographic view 120 degrees across, centered 25 degrees up,
    // the horizon near the bottom; azimuth grows to the right (facing south, west is on the right).
    // Tilted up (a shower whose radiant is high), the middle of the view sits a little below center and the horizon may drop away.
    const A0 = tilt * R, edge = (() => { const cc = Math.cos(A0) * Math.cos(60 * R), k = 2 / (1 + cc); return k * Math.sin(60 * R); })();
    const S = (W / 2) / edge, hy = -(2 / (1 + Math.cos(A0))) * Math.sin(A0), Y0 = tilt > 25 ? H * 0.56 : H * 0.86 + hy * S;
    const xy = (alt, az) => {
      const a = alt * R, d = ((((az - view) % 360) + 540) % 360 - 180) * R;
      const cc = Math.sin(A0) * Math.sin(a) + Math.cos(A0) * Math.cos(a) * Math.cos(d);
      if (cc < -0.3) return [NaN, NaN];
      const k = 2 / (1 + cc);
      return [W / 2 + k * Math.cos(a) * Math.sin(d) * S, Y0 - k * (Math.cos(A0) * Math.sin(a) - Math.sin(A0) * Math.cos(a) * Math.cos(d)) * S];
    };
    const sunAlt = altaz(...sunRaDec(t), t)[0];
    c.clearRect(0, 0, W, H);
    const twi = Math.max(0, Math.min(1, (sunAlt + 18) / 12));
    const g = c.createLinearGradient(0, 0, 0, H);  // darker overhead, a glow near the horizon (and twilight)
    g.addColorStop(0, `rgb(${6 + 18 * twi},${10 + 28 * twi},${26 + 55 * twi})`); g.addColorStop(0.85, `rgb(${22 + 70 * twi},${30 + 70 * twi},${58 + 90 * twi})`);
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.save();
    // constellation lines
    c.strokeStyle = "rgba(140,170,255,0.32)"; c.lineWidth = 1;
    for (const set of map.lines) for (const seg of set) {
      c.beginPath(); let pen = false;
      for (const [ra, dec] of seg) { const [alt, az] = altaz(ra, dec, t); if (alt < 0) { pen = false; continue; } const [x, y] = xy(alt, az); pen ? c.lineTo(x, y) : c.moveTo(x, y); pen = true; }
      c.stroke();
    }
    // stars, fainter ones dimmed in twilight
    const limit = sunAlt > -6 ? 2 : sunAlt > -12 ? 3.5 : 5;
    for (const [ra, dec, mag, bv] of map.stars) {
      if (mag > limit) continue;
      const [alt, az] = altaz(ra, dec, t); if (alt < 0) continue;
      const [x, y] = xy(alt, az), r = Math.max(0.55, (5.4 - mag) * 0.62) * (css / 520);
      c.fillStyle = starColor(bv); c.globalAlpha = Math.min(1, 0.35 + (5.2 - mag) / 4.5);
      c.beginPath(); c.arc(x, y, r, 0, 2 * Math.PI); c.fill();
    }
    c.globalAlpha = 1;
    // constellation names (the main ones), then bright star names
    c.font = `${Math.round(css / 52)}px system-ui, sans-serif`; c.textAlign = "center";
    c.fillStyle = "rgba(160,185,255,0.55)";
    for (const [name, ra, dec, rank] of map.constellations) { if (rank > 1) continue; const [alt, az] = altaz(ra, dec, t); if (alt < 12) continue; const [x, y] = xy(alt, az); c.fillText(name.toUpperCase(), x, y); }
    c.fillStyle = "rgba(255,255,255,0.78)"; c.textAlign = "left";
    for (const [name, ra, dec] of map.names) { const [alt, az] = altaz(ra, dec, t); if (alt < 4) continue; const [x, y] = xy(alt, az); c.fillText(name, x + 5, y - 4); }
    // planets
    c.font = `600 ${Math.round(css / 44)}px system-ui, sans-serif`;
    for (const name of Object.keys(PLANET_COLORS)) {
      const [alt, az] = altaz(...planetRaDec(name, t), t); if (alt < 0) continue;
      const [x, y] = xy(alt, az);
      c.fillStyle = PLANET_COLORS[name]; c.shadowColor = PLANET_COLORS[name]; c.shadowBlur = 8;
      c.beginPath(); c.arc(x, y, css / 130 + 1.5, 0, 2 * Math.PI); c.fill(); c.shadowBlur = 0;
      c.fillText(name, x + 7, y + 4);
    }
    // the moon
    const [malt0, maz] = altaz(...moonRaDec(t), t), malt = malt0 - 0.95 * Math.cos(malt0 * R); // parallax: the moon sits a little lower
    if (malt > 0) {
      const [x, y] = xy(malt, maz), mr = css / 48, lit = parseFloat(sky.moon?.lit) / 100 || 0.5;
      c.fillStyle = "#2a2f45"; c.beginPath(); c.arc(x, y, mr, 0, 2 * Math.PI); c.fill();
      c.fillStyle = `rgba(244,236,210,${0.35 + 0.65 * lit})`; c.beginPath(); c.arc(x, y, mr * (0.45 + 0.55 * lit), 0, 2 * Math.PI); c.fill();
      c.fillStyle = "rgba(255,248,225,0.9)"; c.fillText("Moon", x + mr + 4, y + 4);
    }
    // a Space Station pass: its path, and the station on it while the time is within the pass
    if (pass) {
      const p0 = new Date(pass.start), secs = (t - p0) / 1000;
      c.strokeStyle = "rgba(120,255,200,0.7)"; c.setLineDash([4, 4]); c.lineWidth = 1.5; c.beginPath();
      pass.track.forEach(([alt, az], i) => { const [x, y] = xy(alt, az); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke(); c.setLineDash([]);
      const i = secs / 20;
      if (i >= 0 && i <= pass.track.length - 1) {
        const k = Math.floor(i), f = i - k, a = pass.track[k], b = pass.track[Math.min(k + 1, pass.track.length - 1)];
        const [x, y] = xy(a[0] + (b[0] - a[0]) * f, a[1] + (((b[1] - a[1] + 540) % 360) - 180) * f);
        c.fillStyle = "#8affc8"; c.shadowColor = "#8affc8"; c.shadowBlur = 10; c.beginPath(); c.arc(x, y, 4, 0, 2 * Math.PI); c.fill(); c.shadowBlur = 0;
        c.fillText("Space Station", x + 7, y - 6);
      }
    }
    // a meteor shower: its radiant marked, and meteors streaking out of it while it plays (only when it's above the horizon)
    if (shower) {
      const [ralt, raz] = altaz(shower.radiant[0], shower.radiant[1], t);
      if (ralt > 0) {
        const [rx, ry] = xy(ralt, raz), now = performance.now(), U = css / 640;
        if (raf && Math.random() < 0.06 + 0.1 * Math.sin(ralt * R)) {
          const th = Math.random() * 2 * Math.PI;
          meteors.push({ th, d: (40 + Math.random() * 160) * U, len: (50 + Math.random() * 90) * U, born: now, life: 450 + Math.random() * 450 });
        }
        meteors = meteors.filter((m) => now - m.born < m.life);
        for (const m of meteors) {
          const f = (now - m.born) / m.life, head = m.d + m.len * f, tail = Math.max(m.d, head - m.len * 0.7);
          const [cx, sx] = [Math.cos(m.th), Math.sin(m.th)];
          const gm = c.createLinearGradient(rx + cx * tail, ry + sx * tail, rx + cx * head, ry + sx * head);
          gm.addColorStop(0, "rgba(255,255,255,0)"); gm.addColorStop(1, `rgba(255,250,225,${0.95 * (1 - f * 0.6)})`);
          c.strokeStyle = gm; c.lineWidth = 1.8 * U; c.lineCap = "round"; c.beginPath();
          c.moveTo(rx + cx * tail, ry + sx * tail); c.lineTo(rx + cx * head, ry + sx * head); c.stroke();
        }
        c.strokeStyle = "rgba(255,214,120,0.9)"; c.lineWidth = 1.5; c.setLineDash([3, 3]);
        c.beginPath(); c.arc(rx, ry, 11 * U + 4, 0, 2 * Math.PI); c.stroke(); c.setLineDash([]);
        for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, r0 = 11 * U + 8, r1 = r0 + 7 * U; c.beginPath(); c.moveTo(rx + Math.cos(a) * r0, ry + Math.sin(a) * r0); c.lineTo(rx + Math.cos(a) * r1, ry + Math.sin(a) * r1); c.stroke(); }
        c.fillStyle = "rgba(255,224,150,0.95)"; c.font = `600 ${Math.round(css / 44)}px system-ui, sans-serif`; c.textAlign = "center";
        c.fillText(`${shower.name} radiant`, rx, ry + 11 * U + 18 * U + Math.round(css / 44));
      }
    }
    c.restore();
    // the ground: a treeline along the horizon (it turns with you), then dark ground
    const tree = (az) => 1.2 + 0.9 * Math.sin(az * 0.21) + 0.6 * Math.sin(az * 0.53 + 1.3) + 0.45 * Math.sin(az * 1.37 + 0.4) + 0.3 * Math.abs(Math.sin(az * 3.1));
    c.beginPath(); let first = true;
    for (let d = -75; d <= 75; d += 0.5) { const az = view + d, [x, y] = xy(tree(((az % 360) + 360) % 360), az); if (Number.isNaN(x)) continue; first ? c.moveTo(x, y) : c.lineTo(x, y); first = false; }
    c.lineTo(W, H); c.lineTo(0, H); c.closePath();
    const gr = c.createLinearGradient(0, H * 0.8, 0, H); gr.addColorStop(0, "#07090f"); gr.addColorStop(1, "#020305");
    c.fillStyle = gr; c.fill();
    // compass points along the horizon
    c.fillStyle = "rgba(255,255,255,0.8)"; c.font = `700 ${Math.round(W / 46)}px system-ui, sans-serif`; c.textAlign = "center";
    for (const [lbl, az] of [["N", 0], ["NE", 45], ["E", 90], ["SE", 135], ["S", 180], ["SW", 225], ["W", 270], ["NW", 315]]) {
      const [x] = xy(0, az); if (Number.isNaN(x) || x < 10 || x > W - 10) continue; c.fillText(lbl, x, H - 10);
    }
    label.textContent = t.toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" });
  }

  const stop = () => { cancelAnimationFrame(raf); raf = 0; play.textContent = "▶ Play the night"; };
  const run = (to, minutesPerFrame, then) => {
    stop(); play.textContent = "❚❚ Pause";
    const step = () => { const v = Number(slider.value) + minutesPerFrame; if (v >= to) { slider.value = to; draw(); stop(); then?.(); return; } slider.value = v; draw(); raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
  };
  const play = h("button", { type: "button", class: "pill-btn sc-play", onclick: () => { if (raf) return stop(); if (pass || shower) { tonight(); slider.value = 0; } if (Number(slider.value) >= span) slider.value = 0; run(span, 1.5); } }, "▶ Play the night");
  /** Fly a Space Station pass: on its own clock (the slider spans a few minutes around it), facing where it's highest. */
  const playPass = (p) => {
    stop(); pass = p; shower = null; tilt = 25;
    const top = p.track.reduce((a, b) => (b[0] > a[0] ? b : a), p.track[0]); view = Math.round(top[1]);
    facing.textContent = facingName();
    dusk.setTime(new Date(p.start).getTime() - 3 * 60e3); slider.max = 6 + p.minutes + 4; slider.value = 0;
    if (reduce) { slider.value = 3 + p.minutes / 2; draw(); return; }
    run(Number(slider.max), 0.06);
  };
  /** Watch a meteor shower (Brad, Dec. 11, 2026): its peak night when the radiant is highest, facing it, with meteors
   *  flying out of it for a few seconds of the night; reduced motion gets the moment, the radiant marked, still. */
  const playShower = (s) => {
    const v = showerView(s, sky);
    if (!v) return;
    stop(); pass = null; shower = s; meteors = [];
    view = Math.round(v.az); tilt = v.alt > 55 ? Math.min(57, v.alt - 30) : 25; // a radiant high overhead stays in view facing.textContent = facingName();
    dusk.setTime(v.dark.getTime()); slider.max = Math.round((v.dawn - v.dark) / 60e3);
    const at = Math.round((v.at - v.dark) / 60e3);
    slider.value = Math.max(0, at - 20);
    if (reduce) { slider.value = at; draw(); return; }
    run(Math.min(Number(slider.max), at + 20), 0.06, () => { meteors = []; draw(); });
  };
  const nextPass = (sky.passes || [])[0];
  const passBtn = nextPass ? h("button", { type: "button", class: "pill-btn", onclick: () => playPass(nextPass) }, "🛰️ Next station pass") : null;
  slider.addEventListener("input", () => { stop(); draw(); });
  // turning around: drag the sky, or the arrows (45 degrees)
  const turn = (deg) => { view = (((view + deg) % 360) + 360) % 360; facing.textContent = facingName(); if (!raf) draw(); };
  const facingName = () => `Facing ${["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"][Math.round(view / 45) % 8]}`;
  const facing = h("span", { class: "sc-facing" }, facingName());
  let dragX = null;
  canvas.addEventListener("pointerdown", (e) => { dragX = e.clientX; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => { if (dragX == null) return; const dx = e.clientX - dragX; dragX = e.clientX; turn(-dx * 120 / (canvas.clientWidth || 640)); });
  canvas.addEventListener("pointerup", () => { dragX = null; });
  if (typeof ResizeObserver === "function") new ResizeObserver(() => draw()).observe(canvas);
  requestAnimationFrame(draw);
  // `autoplay` (the window; Brad, Dec. 7, 2026): the night plays once, dusk to dawn, when the chart first comes into view,
  // then settles back where it started. Not with reduced motion; a touch on the slider or a button takes over.
  if (autoplay && !reduce && typeof IntersectionObserver === "function") {
    const io = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      io.disconnect();
      setTimeout(() => { if (raf || pass || shower) return; slider.value = 0; run(span, 2.5, () => { slider.value = start; draw(); }); }, 500);
    }, { threshold: 0.5 });
    io.observe(canvas);
  }
  const el = h("div", { class: "sc" }, h("div", { class: "sc-frame" }, canvas,
      h("div", { class: "sc-turn" }, h("button", { type: "button", class: "sc-arrow", "aria-label": "Turn left", onclick: () => turn(-45) }, "‹"), facing,
        h("button", { type: "button", class: "sc-arrow", "aria-label": "Turn right", onclick: () => turn(45) }, "›"))),
    h("div", { class: "sc-bar" }, label, slider, reduce ? null : play, passBtn),
    h("p", { class: "sc-hint" }, "Standing in Kannapolis, looking out at the horizon. Drag the sky or use ‹ › to turn around. Stars to magnitude 5, what a suburban yard shows on a clear night. The treeline is drawn for the picture."));
  el.playShower = (sh) => { el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" }); playShower(sh); };
  el.playPass = (p) => { el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" }); playPass(p); };
  return el;
}
