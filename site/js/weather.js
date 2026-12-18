// Weather data layer: live National Weather Service data in the browser (refreshed every 15 min),
// falling back to the snapshot embedded by etl/build_weather.py. Both are normalized the same way.
const REFRESH_MS = 15 * 60 * 1000;
const TIMEOUT_MS = 9000;

const cToF = (c) => (c == null ? null : Math.round((c * 9) / 5 + 32));
const kmhToMph = (k) => (k == null ? null : Math.round(k / 1.609));
const COMPASS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
const compass = (deg) => (deg == null ? "" : COMPASS[Math.round(deg / 22.5) % 16]);

/** Emoji for an NWS short forecast. */
export function wxIcon(text = "", isDay = true) {
  const t = text.toLowerCase();
  if (/thunder|t-storm/.test(t)) return "⛈️";
  if (/snow|flurr|blizzard/.test(t)) return "🌨️";
  if (/sleet|freezing|ice/.test(t)) return "🌨️";
  if (/rain|shower|drizzle/.test(t)) return /chance|slight|isolated|scattered/.test(t) && isDay ? "🌦️" : "🌧️";
  if (/fog|haze|smoke|mist/.test(t)) return "🌫️";
  if (/wind|breezy|blustery/.test(t)) return "💨";
  if (/overcast|^cloudy|mostly cloudy/.test(t)) return /mostly/.test(t) ? (isDay ? "🌥️" : "☁️") : "☁️";
  if (/partly|mostly sunny|mostly clear/.test(t)) return isDay ? "⛅" : "🌙";
  if (/sunny|clear|fair/.test(t)) return isDay ? "☀️" : "🌙";
  return isDay ? "🌤️" : "🌙";
}

/** NWS alert text comes in sections: "* WHAT...", "* WHERE...", "* WHEN...", "* IMPACTS...", sometimes
 *  "* ADDITIONAL DETAILS...". Returns { what, where, when, impacts, ... } with the line breaks joined. */
export function alertParts(desc = "") {
  const parts = {};
  for (const m of (desc || "").matchAll(/\*\s*([A-Z][A-Z ]*?)\.\.\.([\s\S]*?)(?=\n\s*\*\s*[A-Z][A-Z ]*?\.\.\.|$)/g)) {
    parts[m[1].trim().toLowerCase()] = m[2].replace(/\s+/g, " ").trim();
  }
  return parts;
}

const validUntil = a => Math.min(...[a.expires, a.ends].filter(t => t != null)
  .map(t => typeof t === "string" ? Date.parse(t) : NaN));
const validMessage = a => typeof a?.event === "string" && a.event.trim() && Number.isFinite(validUntil(a))
  && (a.status == null || ["Actual", "Exercise", "System", "Test", "Draft"].includes(a.status))
  && (a.messageType == null || ["Alert", "Update", "Cancel", "Ack", "Error"].includes(a.messageType));
const activeMessage = (a, now) => validMessage(a)
  && (!a.status || a.status === "Actual") && (!a.messageType || ["Alert", "Update"].includes(a.messageType))
  // CAP expires is the message's freshness limit, not the event's expected end.
  && validUntil(a) > now;

export function normalize(meta, raw, source) {
  const fc = raw.forecast || [];
  const hr = (raw.hourly || []).map((p) => ({
    time: new Date(p.startTime), temp: p.temperature, text: p.shortForecast, isDay: p.isDaytime,
    pop: p.probabilityOfPrecipitation?.value ?? 0, wind: p.windSpeed, windDir: p.windDirection,
    humidity: p.relativeHumidity?.value ?? null,
  }));
  const now = new Date();
  const upcoming = hr.filter((h) => h.time.getTime() + 3600e3 > now.getTime());
  const o = raw.observation;
  const obsAge = o ? (now - new Date(o.timestamp)) / 3600e3 : Infinity;
  const h0 = upcoming[0];
  const current = o && obsAge < 3 && o.temperature?.value != null
    ? {
      temp: cToF(o.temperature.value), text: o.textDescription || h0?.text || "",
      feels: cToF(o.heatIndex?.value ?? o.windChill?.value ?? o.temperature.value),
      humidity: o.relativeHumidity?.value != null ? Math.round(o.relativeHumidity.value) : h0?.humidity,
      wind: o.windSpeed?.value != null ? `${kmhToMph(o.windSpeed.value)} mph ${compass(o.windDirection?.value)}`.trim() : h0?.wind,
      time: new Date(o.timestamp), observed: true,
    }
    : h0 ? { temp: h0.temp, text: h0.text, feels: null, humidity: h0.humidity, wind: `${h0.wind} ${h0.windDir}`, time: h0.time, observed: false } : null;
  if (current) current.isDay = h0 ? h0.isDay : true;

  const periods = fc.map((p) => ({
    name: p.name, start: new Date(p.startTime), isDay: p.isDaytime, temp: p.temperature, text: p.shortForecast,
    detail: p.detailedForecast, pop: p.probabilityOfPrecipitation?.value ?? 0, wind: `${p.windSpeed} ${p.windDirection}`,
  })).filter((p) => new Date(p.start.getTime() + 12 * 3600e3) > now);
  // Pair day + following night into days (first entry may be a lone "Tonight").
  const days = [];
  for (let i = 0; i < periods.length; i++) {
    const p = periods[i];
    if (p.isDay) {
      const night = periods[i + 1] && !periods[i + 1].isDay ? periods[i + 1] : null;
      days.push({ name: p.name, day: p, night, hi: p.temp, lo: night?.temp ?? null, pop: Math.max(p.pop, night?.pop ?? 0) });
      if (night) i++;
    } else {
      days.push({ name: p.name, day: null, night: p, hi: null, lo: p.temp, pop: p.pop });
    }
  }
  const messages = Array.isArray(raw.alerts) ? raw.alerts : [];
  const alerts = messages.filter(a => activeMessage(a, now)).map((a) => ({
    event: a.event, headline: a.headline, severity: a.severity, urgency: a.urgency,
    ends: a.ends ? new Date(a.ends) : null, description: a.description, instruction: a.instruction,
    sender: a.senderName, onset: a.onset ? new Date(a.onset) : null, parts: alertParts(a.description),
  }));
  // A well-formed cancellation, exercise or expired entry can be omitted
  // from the display without making the live response incomplete.
  const alertsCurrent = (raw.alertsCurrent ?? source === "live") && Array.isArray(raw.alerts)
    && messages.every(validMessage);
  return { source, fetched: source === "live" ? now : null, meta, current, hourly: upcoming, days, periods, alerts, alertsCurrent };
}

async function getJSON(url) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(url, { headers: { Accept: "application/geo+json" }, signal: ctl.signal, cache: "no-store" });
    if (!r.ok) throw new Error(`${r.status}`);
    return await r.json();
  } finally { clearTimeout(timer); }
}

async function fetchLive(meta) {
  const [fc, hr, al, ob] = await Promise.allSettled([meta.urls.forecast, meta.urls.hourly, meta.urls.alerts, meta.urls.observation].map(getJSON));
  const features = al.value?.features;
  const alerts = Array.isArray(features) ? features.map(f => f?.properties) : null;
  return {
    forecast: fc.value?.properties?.periods,
    hourly: Array.isArray(hr.value?.properties?.periods) ? hr.value.properties.periods.slice(0, 48) : null,
    alerts: alerts?.length && !alerts.some(validMessage) ? null : alerts,
    observation: ob.value?.properties ?? null,
  };
}

let state = null;
const listeners = new Set();
export const weather = () => state;
export function onWeather(fn) { listeners.add(fn); }

/** Show the snapshot right away, then switch to live data and keep it fresh. */
export function startWeather(meta) {
  if (!meta) return;
  let lastAlerts = meta.snapshot.alerts;
  state = normalize(meta, meta.snapshot, "snapshot");
  const refresh = async () => {
    if (document.hidden) return;
    try {
      const live = await fetchLive(meta);
      // An unavailable feed is not a confirmed empty response. Forecast and
      // alert availability are independent; never drop a live warning with it.
      const hasForecast = Array.isArray(live.forecast) && Array.isArray(live.hourly);
      if (live.alerts !== null) lastAlerts = live.alerts;
      state = normalize(meta, {
        ...(hasForecast ? live : meta.snapshot), alerts: lastAlerts, alertsCurrent: live.alerts !== null,
      }, hasForecast ? "live" : "snapshot");
      listeners.forEach((fn) => fn(state));
    } catch (e) {
      console.warn("Live weather unavailable; showing the saved forecast.", e.message);
    }
  };
  refresh();
  setInterval(refresh, REFRESH_MS);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && state?.fetched && Date.now() - state.fetched > REFRESH_MS) refresh();
  });
}
