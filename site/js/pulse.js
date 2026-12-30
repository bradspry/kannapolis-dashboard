// "Right now": which widgets matter at this moment, and why. Each rule looks at a widget's own data and the
// clock and returns { score, reason } (0–100; nothing = not timely; `urgent`: a weather watch or warning, a live
// council meeting, which leads Home and Right now whatever else scores). os.js mixes these with how often this
// visitor opens each widget, keeps one or two per subject, and puts the top few above Home's saved layout.
// Rules read only data the page already has, so a reason is always something the widget itself shows.
import { weather } from "./weather.js";
import { nextCouncil, dayWord, clockText } from "./sections/councilmeeting.js";
import { splitMeetings } from "./sections/commissioners.js";
import { today as schoolToday } from "./sections/schools.js";
import { winterBreaks, winterSeason } from "./sections/winterbreak.js";
import { birthdays, lifeSpan } from "./sections/ncmhof.js";
import { ncSession, usSenate } from "./sections/sessions.js";
import { homeschoolNext } from "./sections/foxfire.js";
import { earlyClose } from "./sections/editions.js";
import { recordings } from "./sections/boards.js";
import { openToday, timeRange } from "./sections/food.js";
import { nextSession } from "./sections/skateland.js";
import { upcoming as pickleSessions } from "./sections/pickleball.js";
import { freshGallery } from "./sections/romanda.js";
import { albumState, outNow, nearShow } from "./sections/marlowe.js";
import { birthday, clintonShows } from "./sections/clinton.js";
import { VENUE_WIDGET, evTitle } from "./sections/events.js";
import { roadsStatus, roadsLine } from "./sections/parade.js";
import { holidaySoon as dmvHoliday } from "./sections/dmv.js";

const ymd = (d) => d.toLocaleDateString("en-CA"); // local YYYY-MM-DD
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const clock = (hhmm) => {
  if (!hhmm) return "";
  const [h, m] = hhmm.split(":").map(Number);
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "AM" : "PM"}`;
};
const daysAgo = (iso, now) => (now - new Date(`${iso.slice(0, 10)}T12:00`)) / 864e5;
const clockMin = (t) => { const [hh, mm] = t.split(":").map(Number); return 60 * hh + mm; };
const clip = (s, n = 48) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const isWeekend = (d) => [0, 5, 6].includes(d.getDay()) && !(d.getDay() === 5 && d.getHours() < 15); // Fri evening – Sun

/** A shop right now: its dated event (a Black Friday sale: top on the day, high the day before, a nudge that week),
 *  a holiday closing today (so nobody drives to a locked door), longer hours than usual today, and a small edge
 *  for being open now. The highest one wins. */
const shopPulse = (s, now) => {
  if (!s) return null;
  const name = s.short || s.name, today = ymd(now), found = [];
  const e = s.event;
  if (e && today <= e.date) {
    const days = Math.round((new Date(`${e.date}T12:00`) - new Date(`${today}T12:00`)) / 864e5);
    if (days === 0) found.push({ score: 70, reason: `${name}: ${clip(e.title, 40)} today` });
    else if (days === 1) found.push({ score: 50, reason: `${name}: ${clip(e.title, 40)} tomorrow` });
    else if (days < 7) found.push({ score: 20, reason: `${name}: ${clip(e.title, 40)} ${new Date(`${e.date}T12:00`).toLocaleDateString("en-US", { weekday: "long" })}` });
  }
  const weekly = (s.hours || []).find((r) => r.days.includes(now.getDay())) || null;
  const sp = (s.special || []).find((x) => x.date === today);
  const mins = (t) => { const [hh, mm] = t.split(":").map(Number); return hh * 60 + mm; };
  const t = (x) => new Date(2000, 0, 1, ...x.split(":").map(Number)).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(":00", "");
  if (sp?.closed && weekly) found.push({ score: 55, reason: `${name} closed today${sp.label ? ` (${sp.label})` : ""}` });
  else if (sp && !sp.closed) {
    // Different hours today: before opening, say if it opens early; once open, say if it stays late or closes early.
    const at = 60 * now.getHours() + now.getMinutes();
    if (!weekly) { if (at < mins(sp.close)) found.push({ score: 35, reason: `${name} open today, ${t(sp.open)}–${t(sp.close)}` }); }
    else if (at < mins(sp.open)) { if (mins(sp.open) < mins(weekly.open)) found.push({ score: 35, reason: `${name} opens early today, at ${t(sp.open)}` }); }
    else if (at < mins(sp.close)) {
      if (mins(sp.close) < mins(weekly.close)) found.push({ score: 40, reason: `${name} closes early today, at ${t(sp.close)}` });
      else if (mins(sp.close) > mins(weekly.close)) found.push({ score: 35, reason: `${name} open late today, until ${t(sp.close)}` });
    }
  }
  const hrs = sp ? (sp.closed ? null : sp) : weekly, nowMin = 60 * now.getHours() + now.getMinutes();
  if (hrs && nowMin >= mins(hrs.open) && nowMin < mins(hrs.close)) found.push({ score: 12, reason: `${name}: today ${t(hrs.open)}–${t(hrs.close)}` }); // ranks open shops first; under 30, so no headline
  return found.sort((a, b) => b.score - a.score)[0] || null;
};

const RULES = {
  ellestique: (D, now) => shopPulse(D.ellestique, now),
  jems: (D, now) => shopPulse(D.jems, now),
  sweetest: (D, now) => shopPulse(D.sweetest, now),
  cardiacs: (D, now) => shopPulse(D.cardiacs, now),
  halfmoon: (D, now) => shopPulse(D.halfmoon, now),
  cookcattle: (D, now) => shopPulse(D.cookcattle, now),
  spicetea: (D, now) => shopPulse(D.spicetea, now),
  putthaus: (D, now) => shopPulse(D.putthaus, now),
  // Kameron Marlowe (Dec. 14, 2026): album day tops it (70), the week before it and the days after (40), a show in
  // the Carolinas that day or the next (40), a song out in the last three days (32).
  marlowe(D, now) {
    const M = D.marlowe, A = M?.album; if (!A) return null;
    const st = albumState(A, now), n = st.days;
    if (n === 0) return { score: 70, reason: `Kameron Marlowe's new album, ${A.title}, out today` };
    if (n > 0 && n <= 7) return { score: 40, reason: `Kameron Marlowe's new album ${n === 1 ? "tomorrow" : `in ${n} days`}` };
    if (n < 0 && n >= -3) return { score: 40, reason: `Kameron Marlowe's new album is out` };
    const s = nearShow(M, now), d = s && Math.round((new Date(`${s.date}T12:00`) - new Date(`${ymd(now)}T12:00`)) / 864e5);
    if (s && d <= 1) return { score: 40, reason: `Kameron Marlowe ${d ? "tomorrow" : "tonight"} in ${s.city}` };
    const fresh = outNow(A).find((x) => x.date && daysAgo(x.date, now) <= 3);
    if (fresh) return { score: 32, reason: `New from Kameron Marlowe: "${fresh.title}"` };
    return null;
  },
  // George Clinton (Dec. 14, 2026): his birthday (60, and 30 the two days before), a show starting within three
  // days (30), a release with him on it in the last week (32).
  clinton(D, now) {
    const C = D.clinton; if (!C) return null;
    const b = birthday(C, now);
    if (b.days === 0) return { score: 60, reason: `George Clinton, born in Kannapolis, turns ${b.age} today` };
    if (b.days <= 2) return { score: 30, reason: `George Clinton turns ${b.age} ${b.days === 1 ? "tomorrow" : "this week"}` };
    const r = (C.releases || []).find((x) => daysAgo(x.date, now) >= 0 && daysAgo(x.date, now) <= 7);
    if (r) return { score: 32, reason: `New with George Clinton: ${r.title.replace(/ \(feat\..*\)$/, "")}` };
    const s = clintonShows(C, now)[0], d = s && Math.round((new Date(`${s.date}T12:00`) - new Date(`${ymd(now)}T12:00`)) / 864e5);
    if (s && d >= 0 && d <= 3) return { score: 30, reason: `George Clinton & Parliament Funkadelic ${d ? `in ${d} day${d > 1 ? "s" : ""}` : "today"}: ${s.venue}` };
    return null;
  },
  // The Joe Davis Band (Dec. 24, 2026): a new video on the band's channel in the last three days (28)
  joedavis(D, now) {
    const v = (D.joedavis?.videos || []).find((x) => !/^[\d _.-]+$/.test(x.title) && daysAgo(x.date, now) >= 0 && daysAgo(x.date, now) <= 3);
    return v ? { score: 28, reason: `New video from The Joe Davis Band, from Kannapolis` } : null;
  },
  // NC Music Hall of Fame (Dec. 14, 2026): an event on its calendar today or within three days (36), or news from
  // the Hall in the last three days (28).
  ncmhof(D, now) {
    const N = D.ncmhof; if (!N) return null;
    // An inductee's birthday (Dec. 19, 2026): "Happy Birthday, Eddie Ray" with a ▶ to hear them (34)
    const bd = birthdays(N, now).filter((b) => !b.days);
    if (bd.length) {
      const names = bd.map((b) => (b.died ? `${b.name} (${lifeSpan(b)})` : b.name)), s = bd.find((b) => b.song)?.song; // (1926–2026): one who has died
      return { score: 34, reason: `Happy Birthday, ${names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0]}`,
        play: s ? { title: `${s.title} by ${s.artist}`, preview: s.preview } : null };
    }
    const e = (N.events || []).find((x) => { const d = -daysAgo(x.date, now); return d >= -0.5 && d <= 3; });
    if (e) return { score: 36, reason: `At the NC Music Hall of Fame: ${e.title}` };
    const n = (N.news || []).find((x) => daysAgo(x.date, now) <= 3);
    if (n) return { score: 28, reason: `From the NC Music Hall of Fame: ${n.title}` };
    return null;
  },
  romanda(D, now) {
    // A new gallery from David (the parade's photos the morning after): its first few days.
    const g = freshGallery(D.romanda, now); if (!g) return null;
    const days = (now - new Date(`${g.date}T12:00`)) / 864e5;
    return days <= 4 ? { score: days <= 2 ? 34 : 26, reason: `New photos: ${g.title}` } : null;
  },
  quarry(D, now) {
    // Kannapolis Quarry (Dec. 19, 2026): a story, news for its first three days, then a quiet widget on the News tab.
    const q = D.quarry; if (!q) return null;
    const days = daysAgo(q.published, now);
    return days <= 3 ? { score: days <= 1 ? 38 : 30, reason: "The Dec. 17 quarry blast, caught on a seismometer 42 miles away" } : null;
  },
  dmv(D, now) {
    // a state holiday closing the DMV offices today or tomorrow
    const x = D.dmv && dmvHoliday(D.dmv, now); if (!x || x.days > 1) return null;
    return { score: x.days === 0 ? 44 : 34, reason: `DMV offices closed ${x.days === 0 ? "today" : "tomorrow"}: a State Holiday` };
  },
  pickleball(D, now) {
    // a session posted for today: "Social Pickle tonight at Carolina Pickleball Club"
    const P = D.pickleball; if (!P) return null;
    const s = pickleSessions(P, now)[0], today = now.toLocaleDateString("en-CA");
    if (!s || s.date !== today) return null;
    const [hh] = s.start.split(":").map(Number);
    return { score: 22, reason: clip(`${s.program || s.name} ${hh >= 17 ? "tonight" : "today"} at Carolina Pickleball Club`, 64) };
  },
  skateland(D, now) {
    // A notice from the rink first (a closing), then a public session still to come today.
    const s = D.skateland; if (!s) return null;
    if (s.notes?.length) return { score: 38, reason: clip(s.notes[0], 60) };
    const n = nextSession(s, now);
    return n?.days === 0 && !n.holiday ? { score: 28, reason: `Skating ${n.open >= "17:00" ? "tonight" : "today"} at Skateland: $${n.price}` } : null;
  },
  foxfire(D, now) {
    // Closed for a holiday or the New Year's Eve party; then Homeschool Friday (the first of the month), Saturday's light show, and report cards.
    const f = D.foxfire; if (!f) return null;
    const found = [shopPulse(f, now)].filter(Boolean), today = ymd(now), next = homeschoolNext(now), hs = next && !f.call_days?.[ymd(next)] ? next : null, hr = now.getHours();
    if (hs && ymd(hs) === today) found.push({ score: 60, reason: `Homeschool Friday at Foxfire Lanes: ${f.homeschool.price}, 11 to 3` });
    else if (hs && ymd(hs) === ymd(addDays(now, 1))) found.push({ score: 44, reason: `Tomorrow: Homeschool Friday at Foxfire Lanes, ${f.homeschool.price}` });
    if (now.getDay() === 6 && hr >= 12) found.push({ score: 34, reason: "Tonight at 10: light & sound show at Foxfire Lanes" });
    if ((D.kcs?.events || []).some((e) => e.kind === "quarter" && e.date <= today && e.date >= ymd(addDays(now, -21)))) found.push({ score: 26, reason: "Foxfire Lanes: a free game for every A on your report card" });
    return found.sort((a, b) => b.score - a.score)[0] || null;
  },
  venividivici: (D, now) => shopPulse(D.venividivici, now),
  douglas: (D, now) => shopPulse(D.douglas, now),
  girlgrind(D, now) {
    // Its event (the Christmas Sip & Shop): the kids' scavenger hunt leads that morning, and the day's line ends at closing.
    const g = D.girlgrind, e = g?.event; if (!e) return null;
    const mins = 60 * now.getHours() + now.getMinutes();
    if (e.date === ymd(now)) {
      if (e.end && mins >= clockMin(e.end)) return null;
      if (e.hunt && mins < clockMin(e.hunt.end)) return { score: 70, reason: `Girl Grind: ${e.title.replace(/, \d.*$/, "")}, kids' scavenger hunt at ${clock(e.hunt.start)}` };
      return { score: 66, reason: `Girl Grind: ${e.title.replace(/, \d.*$/, "")} until ${clock(e.end)}` };
    }
    return shopPulse(g, now);
  },
  provisions(D, now) {
    // The POM: an event today or tomorrow (live music, karaoke, the Grinch), then Wine Down Wednesday / Sunday Ticket.
    const p = D.provisions; if (!p) return null;
    const hol = shopPulse({ ...p, event: null }, now); // holiday hours: closed today, or different hours
    if (hol && hol.score >= 35) return hol;
    const today = ymd(now), tom = ymd(addDays(now, 1));
    const e = (p.events || []).filter((x) => x.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0];
    const mins = 60 * now.getHours() + now.getMinutes();
    if (e?.date === today && (!e.time || mins < clockMin(e.time) + 180)) return { score: 72, reason: `${e.time && e.time >= "15:00" ? "Tonight" : "Today"} at Provisions on Main: ${clip(e.title, 36)}` };
    if (e?.date === tom) return { score: 44, reason: `Tomorrow at Provisions on Main: ${clip(e.title, 36)}` };
    const s = (p.specials || []).filter((x) => x.days.includes(now.getDay()) && x.days.length < 7 && (!x.months || x.months.includes(now.getMonth() + 1)))[0];
    const open = (p.hours || []).find((r) => r.days.includes(now.getDay()));
    if (s && open && mins < clockMin(open.close)) return { score: 36, reason: `${s.title} at Provisions on Main` };
    return null;
  },
  weather(D, now) {
    const w = weather();
    if (w?.alerts?.length) {
      const a = w.alerts.find((x) => /warning/i.test(x.event)) || w.alerts.find((x) => /watch|emergency/i.test(x.event)) || w.alerts[0], until = a.ends ? ` until ${a.ends.toLocaleString("en-US", { weekday: "short", hour: "numeric", ...(a.ends.getMinutes() ? { minute: "2-digit" } : {}) })}` : "";
      // A watch or warning (tornado, severe thunderstorm, winter storm…) puts the weather at the top of Home, above a
      // chapter that usually leads (the weekend's Sights & Sounds); advisories and statements rank high but don't.
      const severe = /watch|warning|emergency/i.test(a.event || "");
      return { score: severe ? 98 : 80, urgent: severe, reason: `${a.event || a.headline}${until}` };
    }
    const d = w?.days?.[0];
    if (d?.pop >= 60) return { score: 62, reason: `Rain likely today (${d.pop}%)` };
    if (d?.hi >= 95) return { score: 58, reason: `Hot today: high of ${d.hi}°` };
    if (d?.lo != null && d.lo <= 25) return { score: 55, reason: `Hard freeze: low of ${d.lo}°` };
    const h = now.getHours();
    return { score: h >= 5 && h < 10 ? 40 : 28, reason: d?.hi != null ? `Today: high of ${d.hi}°` : "Today's forecast" };
  },
  // A flood watch or warning brings Stormwater & Flooding up (flood zones, what to do); heavy rain, a little.
  stormwater(D) {
    if (!D.stormwater) return null;
    const w = weather(), a = w?.alerts?.find((x) => /flood/i.test(x.event));
    if (a) return { score: 85, reason: `${a.event}: flood zones and what to do` };
    const d = w?.days?.[0];
    if (d?.pop >= 70) return { score: 20, reason: `Rain likely (${d.pop}%): flood zones and storm drains` };
    return null;
  },
  waste(D, now) {
    const ws = D.waste; if (!ws) return null;
    const today = ymd(now), tom = ymd(addDays(now, 1));
    const delay = (ws.delay_holidays || []).find((x) => x.date === today || x.date === tom);
    if (delay) return { score: 92, reason: `${delay.name} ${delay.date === today ? "today" : "tomorrow"}: pickup runs a day late` };
    const yard = (ws.yard_holidays || []).find((x) => x.date === today || x.date === tom);
    if (yard) return { score: 60, reason: `No yard-waste pickup ${yard.date === today ? "today" : "tomorrow"} (${yard.name})` };
    const leaf = ws.leaf_season;
    if (leaf && today >= leaf.start && today <= leaf.end) return { score: 24, reason: "Loose-leaf vacuum season" };
    return null;
  },
  parade(D, now) {
    // The Christmas Parade: up through the week, high the day before, at the top on the day (West Avenue closes at 6 AM).
    const p = D.parade;
    if (!p || ymd(now) > p.date) return null;
    const days = Math.round((new Date(`${p.date}T12:00`) - new Date(`${ymd(now)}T12:00`)) / 864e5);
    const [hh, mm] = p.time.split(":").map(Number), start = 60 * hh + mm, mins = 60 * now.getHours() + now.getMinutes();
    const t = new Date(2000, 0, 1, hh, mm).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(":00", "");
    if (days === 0 && mins < start + 150) return { score: 88, reason: mins >= start ? "Christmas Parade on now" : `Christmas Parade tonight at ${t}: West Ave closed` };
    if (days === 1) return { score: 62, reason: `Christmas Parade tomorrow at ${t}` };
    if (days > 1 && days < 7) return { score: 40, reason: `Christmas Parade ${new Date(`${p.date}T12:00`).toLocaleDateString("en-US", { weekday: "long" })} at ${t}` };
    // Parade month (2026-12-01: "it's December, let's put Parade tile on Home"): timely enough for Home's Sights & Sounds.
    if (ymd(now).slice(0, 7) === p.date.slice(0, 7)) return { score: 30, reason: `Christmas Parade ${new Date(`${p.date}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })} at ${t}` };
    return null;
  },
  "parade-roads"(D, now) {
    // Parade Road Closures: shown three days ahead; on parade day it's the day's traffic news (West Avenue closes at 6 AM).
    const st = D.parade && roadsStatus(D.parade, now);
    if (!st) return null;
    return { score: st.days === 0 ? 86 : st.days === 1 ? 58 : 36, reason: roadsLine(D.parade, now) };
  },
  events(D, now) {
    // An Explore Cabarrus event at a venue with its own widget (the ballpark, the Swanee, the Gem) is that widget's to announce
    const list = (D.events?.events || []).filter((e) => !e.canceled && !(e.source === "explore" && VENUE_WIDGET[(e.location || "").toLowerCase()]));
    const today = ymd(now), tom = ymd(addDays(now, 1));
    const on = (e, day) => (e.dates || [e.start?.slice(0, 10)]).includes(day);
    const mins = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return 60 * h + m; };
    const nowMin = 60 * now.getHours() + now.getMinutes();
    const t = list.find((e) => on(e, today) && (!e.time || nowMin < mins(e.time) + (e.duration_min || 60))); // not over yet
    if (t) return { score: isWeekend(now) ? 80 : 70, reason: `${t.time >= "15:00" ? "Tonight" : "Today"}: ${clip(evTitle(t))}` };
    const m = list.find((e) => on(e, tom));
    if (m) return { score: 45, reason: `Tomorrow: ${clip(evTitle(m))}` };
    return null;
  },
  councilmeeting(D, now) {
    // The next council meeting, once its agenda and live stream are posted: live now leads everything; the day of,
    // and the days before, it leads City Hall and reaches Home.
    const n = nextCouncil(D, now);
    if (!n) return null;
    // `own` (meeting day): its own chapter on Home, extra large, right under the day's lead (Dec. 7, 2026)
    if (n.live) return { score: 95, urgent: true, own: true, reason: "City Council meeting live now" };
    const speak = n.m.speakers ? ": public speaking, agenda and live stream" : ": agenda and live stream";
    return { score: n.days === 0 ? 85 : n.days === 1 ? 70 : 55, own: n.days === 0, reason: `City Council ${dayWord(n, now).replace(/^(Today|Tonight|Tomorrow)$/, (w) => w.toLowerCase())} at ${clockText(n.start)}${speak}` }; // "tonight", but "Monday"
  },
  meetings(D, now) {
    // City Council today (75) or tomorrow (50) reaches Home; other boards (Board of Adjustment, Planning and Zoning)
    // stay on their own tabs (40 / 20). A meeting drops off once it's over (its length, or 3 hours when not posted).
    const today = ymd(now), tom = ymd(addDays(now, 1));
    const over = (x) => now - new Date(x.start) > (x.duration_min || 180) * 60e3;
    const council = (x) => /city council/i.test(`${x.category} ${x.title}`);
    const cm = nextCouncil(D, now); // the Council Meeting widget speaks for that meeting
    const found = (D.meetings?.meetings || []).filter((x) => !x.canceled && x.start && !over(x) && x.id !== cm?.m.id)
      .filter((x) => x.start.slice(0, 10) === today || x.start.slice(0, 10) === tom)
      .map((x) => {
        const when = x.start.slice(0, 10) === today ? "today" : "tomorrow";
        const score = council(x) ? (when === "today" ? 75 : 50) : (when === "today" ? 40 : 20);
        return { score, start: x.start, reason: `${clip(x.title, 36)} ${when} at ${clock(x.start.slice(11, 16))}` };
      });
    const top = found.sort((a, b) => b.score - a.score || a.start.localeCompare(b.start))[0];
    return top ? { score: top.score, reason: top.reason } : null;
  },
  // County commissioners (Cabarrus, Rowan): live now, today or tomorrow; a new recording in the last two days.
  // School districts (Kannapolis City, Cabarrus County): no school or early dismissal today or tomorrow (a school
  // night), the first and last days, exams starting. Read from each district's calendar, so it's what the widget shows.
  // Schools Winter Break (Dec. 14, 2026): high on Home the week school lets out (60: the Schools chapter rises
  // under the lead), on the days before going back and the day back (60), lower over the break (36) and in the two weeks before it (32).
  winterbreak(D, now) {
    if (!winterSeason(D, now)) return null;
    const all = winterBreaks(D), d = ymd(now), wd = (s) => new Date(`${s}T12:00`).toLocaleDateString("en-US", { weekday: "long" });
    const names = (bs) => bs.map((b) => b.K.name.replace(/ Schools$/, "")).join(" & ");
    const group = (key) => { const m = new Map(); for (const b of all) m.set(key(b), [...(m.get(key(b)) || []), b]); return [...m].sort((a, b) => a[0].localeCompare(b[0])); };
    const soon = all.filter((b) => d <= b.last), away = all.filter((b) => d > b.last && d <= b.back);
    if (soon.length) {
      const week = soon.some((b) => Math.round((new Date(`${b.last}T12:00`) - new Date(`${d}T12:00`)) / 864e5) <= 6);
      const last = group((b) => b.last).map(([s, bs]) => `${names(bs)} ${s === d ? "today" : wd(s)}`).join(", ");
      return { score: week ? 60 : 32, reason: `Winter break: last day ${last}${soon.some((b) => b.early) ? " (early dismissal)" : ""}` };
    }
    const backSoon = away.filter((b) => Math.round((new Date(`${b.back}T12:00`) - new Date(`${d}T12:00`)) / 864e5) <= 3);
    const back = group((b) => b.back).filter(([s]) => s >= d).map(([s, bs]) => `${names(bs)} ${s === d ? "today" : wd(s)}`).join(", ");
    return back ? { score: backSoon.length || away.some((b) => b.back === d) ? 60 : 36, reason: `Back to school: ${back}` } : null;
  },
  kcs(D, now) { return schoolDay("kcs", D, now); },
  ccs(D, now) { return schoolDay("ccs", D, now); },
  rss(D, now) { return schoolDay("rss", D, now); },
  // School boards: meeting today or tomorrow; a new recording in the last two days.
  kcsboard(D, now) { return schoolBoard(D.kcsboard, now); },
  ccsboard(D, now) { return schoolBoard(D.ccsboard, now); },
  rssboard(D, now) { return schoolBoard(D.rssboard, now); },
  commissioners(D, now) { return board(D.commissioners, "Cabarrus", now); },
  rowan(D, now) { return board(D.rowan, "Rowan", now); },
  // The NC General Assembly in session today (both county widgets carry it; Cabarrus speaks for the chapter).
  "cabarrus-legislators"(D, now) {
    const n = ncSession(D.sessions, now);
    return n?.today ? { score: 42, reason: `NC General Assembly ${n.started ? "in session" : "convenes"} today${n.started ? "" : ` at ${n.start.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(":00", "")}`}` } : null;
  },
  "us-senate"(D, now) {
    const s = usSenate(D.sessions, now);
    return s?.today ? { score: 30, reason: `U.S. Senate ${s.started ? "in session" : "convenes"} today${s.started ? "" : ` at ${s.start.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(":00", "")}`}` } : null;
  },
  council(D, now) { // a new meeting recording (the videos are part of City Council)
    const v = D.videos?.videos?.[0];
    if (!v || daysAgo(v.posted || v.date, now) > 2) return null;
    return { score: 48, reason: `New video: ${clip(v.title, 42)}` };
  },
  news(D, now) {
    const n = D.news?.items?.[0];
    if (!n || daysAgo(n.date, now) > 3) return null;
    return { score: /holiday|closed|closure|delay|boil|outage|road/i.test(n.title) ? 58 : 38, reason: clip(n.title, 52) };
  },
  // The Cabarrus Compass: a new story (not its weekly column) today or in the last two days (a Kannapolis one ranks higher).
  compass(D, now) {
    const fresh = (D.compass?.posts || []).filter((x) => daysAgo(x.date, now) < 2.5 && !/^Friday Five\b/i.test(x.title)); // a column isn't news
    if (!fresh.length) return null;
    const p = fresh.find((x) => x.kannapolis) || fresh[0], today = daysAgo(p.date, now) < 0.5;
    return { score: (p.kannapolis ? 44 : 34) + (today ? 6 : 0), reason: `Compass: ${clip(p.title, 50)}` };
  },
  // Local Headlines: a Kannapolis story several newsrooms are covering today or yesterday ranks highest; any story today
  // makes the list.
  alerts(D, now) {
    const fresh = (D.alerts?.stories || []).filter((x) => daysAgo(x.date, now) < 1.5);
    if (!fresh.length) return null;
    const s = [...fresh].sort((a, b) => b.links.length - a.links.length || b.date.localeCompare(a.date))[0], n = s.links.length;
    // breaking (Dec. 27, 2026: "if a news story is breaking and severe enough, News should be able to rise as much as it
    // wants"): a danger still going on, reported today by three or more newsrooms, takes Home's focus above Today; a
    // deadly or violent story, or any story four newsrooms carry, moves News up under Today
    const ongoing = /\b(search(es|ing)? for|suspect|at large|manhunt|lockdown|locked down|shelter in place|evacuat\w*|boil[- ]water|gas leak|hazmat|hazardous|active shooter|barricaded|standoff)\b/i;
    const severe = /\b(killed|kills?|dead|deadly|death|fatal\w*|murder\w*|homicide|shooting|shot|stabb\w*|explosion|fire)\b/i;
    if (n >= 3 && daysAgo(s.date, now) < 0.75 && ongoing.test(s.title)) return { score: 92, urgent: true, reason: `Breaking, ${n} newsrooms: ${clip(s.title, 40)}` };
    if (n >= 3 && severe.test(s.title)) return { score: 85, reason: `${n} newsrooms: ${clip(s.title, 44)}` };
    if (n >= 4) return { score: 80, reason: `${n} newsrooms: ${clip(s.title, 44)}` };
    if (n >= 3) return { score: 56, reason: `${n} newsrooms: ${clip(s.title, 44)}` };
    if (n === 2) return { score: 42, reason: `In the news: ${clip(s.title, 46)}` };
    return daysAgo(s.date, now) < 0.5 ? { score: 32, reason: `${s.links[0].outlet}: ${clip(s.title, 44)}` } : null;
  },
  // City Notices: a public hearing today or tomorrow; a bid due today.
  notices(D, now) {
    const n = D.notices;
    if (!n) return null;
    const today = ymd(now), tmr = ymd(new Date(now.getTime() + 864e5));
    const h = (n.hearings || []).filter((x) => x.start.slice(0, 10) === today || x.start.slice(0, 10) === tmr).sort((a, b) => a.start.localeCompare(b.start))[0];
    if (h) return { score: h.start.slice(0, 10) === today ? 48 : 40, reason: `Public hearing ${h.start.slice(0, 10) === today ? "tonight" : "tomorrow"}: ${clip(h.title, 40)}` };
    const b = (n.bids || []).find((x) => /open/i.test(x.status) && x.due?.slice(0, 10) === today && new Date(x.due) > now);
    return b ? { score: 30, reason: `Bid due today: ${clip(b.title, 44)}` } : null;
  },
  // Tonight's Sky (build_sky.py): an aurora in a storm strong enough to reach us (88); a meteor shower's peak night (64,
  // the night before 30); a Space Station pass tonight or tomorrow morning (54). Clouds forecast tonight: half. Each night: 34.
  sky(D, now) {
    const s = D.sky;
    if (!s) return null;
    const cloudy = s.clouds?.label === "Cloudy" ? 0.5 : 1, today = ymd(now);
    // Every night from 30 minutes before sunset until dawn, on Home (Dec. 7, 2026) (34; the
    // rules above outrank it, never below it), at the top of Home. Clock times from the newest night's data: they move a minute a day.
    const mins = (hm) => (hm ? +hm.slice(0, 2) * 60 + +hm.slice(3, 5) : null), t = now.getHours() * 60 + now.getMinutes();
    const set = mins(s.sunset), dawn = mins(s.dawn), fresh = Math.abs(new Date(`${s.date}T12:00`) - now) < 2 * 864e5;
    // Only on a clear or mostly clear night (45% cloud cover or less, dark till midnight: build_sky.py): one worth
    // stepping outside for (Dec. 7, 2026). Partly cloudy or cloudy: the rules below as before.
    // After midnight sky.json already describes the coming evening, so until dawn the sky right now decides: the
    // weather widget's live conditions (or this hour's forecast) reading clear or mostly clear (Dec. 8, 2026).
    const nowText = (() => { const w = weather(); return w?.current?.text || w?.hourly?.[0]?.text || ""; })();
    const predawn = dawn != null && t < dawn;
    const clear = predawn ? /\b(clear|fair)\b/i.test(nowText) && !/partly|cloudy|rain|snow|fog/i.test(nowText)
      : s.clouds?.percent != null && s.clouds.percent <= 45;
    const night = clear && fresh && set != null && dawn != null && (t >= set - 30 || t < dawn)
      ? (t >= set - 30 && t < set ? `Sunset at ${clock(s.sunset)}, dark by ${clock(s.dark)}`
        : t < dawn ? [s.morning_planets?.length ? `Before dawn: ${s.morning_planets.map((p) => p.name).join(", ").replace(/, ([^,]*)$/, " and $1")} up` : "Dark until dawn", s.moon?.lit ? `moon ${s.moon.lit} lit` : null].filter(Boolean).join(" · ")
        : [s.clouds?.label ? `${s.clouds.label} tonight` : null, s.evening_planets?.length ? `${s.evening_planets.map((p) => p.name).join(" and ")} up` : null, s.moon?.lit ? `moon ${s.moon.lit} lit` : null].filter(Boolean).join(" · ") || "The sky tonight")
      : null;
    // At night the widget leads Home, extra large (`night`: os.js story; Dec. 7, 2026).
    const at = (r) => (r && night ? { score: Math.max(34, r.score), reason: r.reason, night: true } : r); // a halved (cloudy) rule keeps the night's place
    if (s.aurora) return at({ score: 88, reason: `Aurora possible: a strong geomagnetic storm is forecast (Kp ${s.aurora.kp})` });
    const m = s.meteors?.[0];
    if (m && m.peak === today) return at({ score: Math.round(64 * cloudy), reason: `${m.name} meteor shower peaks tonight${m.moon ? `, moon ${m.moon} lit` : ""}` });
    const p = (s.passes || []).find((x) => new Date(x.start) > now && new Date(x.start) - now < 18 * 36e5);
    if (p) {
      const d = new Date(p.start), hm = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
      const when = d.getDate() === now.getDate() ? (d.getHours() < 12 ? "this morning" : "tonight") : (d.getHours() < 12 ? "tomorrow morning" : "tomorrow night");
      return at({ score: Math.round(54 * cloudy), reason: `Space Station passes over ${when} at ${hm}, ${p.max}° high` });
    }
    if (m && (new Date(`${m.peak}T12:00`) - now) / 864e5 < 1.5) return at({ score: Math.round(30 * cloudy), reason: `${m.name} meteor shower peaks tomorrow night` });
    return night ? { score: 34, reason: night, night: true } : null;
  },
  baseball(D, now) {
    const today = ymd(now);
    // A non-game event at the ballpark (build_explore.py): today, until it ends (62); tomorrow (34)
    const ev = (D.ballpark?.events || []).find((e) => e.start <= ymd(new Date(now.getTime() + 864e5)) && (e.end > today || (e.end === today && (!e.to || e.to > now.toTimeString().slice(0, 5)))));
    if (ev) {
      const name = ev.title.replace(/\s+(presented by|with) the (kannapolis )?cannon ballers$/i, ""), on = ev.start <= today;
      return { score: on ? 62 : 34, reason: `${on ? (ev.from >= "16:00" ? "Tonight" : "Today") : "Tomorrow"} at the ballpark: ${clip(name, 48)}${ev.from ? `, ${clock(ev.from)}` : ""}` };
    }
    const g = (D.baseball?.games || []).find((x) => x.date >= today);
    if (!g) return null;
    const team = D.baseball.teams?.[g.opp] || g.opp, days = Math.round(daysAgo(g.date, now) * -1);
    if (g.date === today) return { score: 82, reason: `Game today ${g.home ? "at home" : "away"} vs ${team}${g.time ? `, ${clock(g.time)}` : ""}` };
    if (days <= 3) return { score: 40, reason: `Next game ${days === 1 ? "tomorrow" : `in ${days} days`} vs ${team}` };
    return null;
  },
  swanee(D, now) {
    const today = ymd(now);
    const e = (D.swanee?.events || []).filter((x) => x.start).sort((a, b) => a.start.localeCompare(b.start)).find((x) => x.start.slice(0, 10) >= today);
    if (!e) return null;
    const d = e.start.slice(0, 10);
    if (d === today) return { score: 66, reason: `Tonight at the Swanee: ${clip(e.title, 36)}` };
    if (d <= ymd(addDays(now, 3))) return { score: 34, reason: `Coming up: ${clip(e.title, 40)}` };
    return null;
  },
  library(D, now) {
    const today = ymd(now), here = new Set((D.library?.kannapolis_branches || []).map((b) => b.code || b));
    const ev = (D.library?.events || []).filter((e) => !e.closure && e.start?.slice(0, 10) === today && (!here.size || here.has(e.branch)));
    const closed = (D.library?.events || []).find((e) => e.closure && e.start?.slice(0, 10) === today && (!here.size || here.has(e.branch)));
    if (closed) return { score: 55, reason: `${closed.venue || "Library"} closed today` };
    return ev.length ? { score: 34, reason: `${ev.length} event${ev.length > 1 ? "s" : ""} at the Kannapolis library today` } : null;
  },
  missing(D, now) {
    // Kannapolis Missing (Dec. 21, 2026): a child NCMEC added in the last week, else a missing-person story from the last three days
    const M = D.missing; if (!M) return null;
    // an active state alert for our towns leads everything (Dec. 21, 2026)
    const a = (M.alerts || [])[0];
    if (a) return { score: 95, urgent: true, reason: `${a.kind}: ${a.name}${a.age ? `, ${a.age}` : ""}. Have you seen them?` };
    const c = M.children.find((x) => (x.posted && daysAgo(x.posted, now) <= 7) || daysAgo(x.missing, now) <= 7);
    if (c) return { score: 46, reason: `Have you seen ${c.name}? ${c.age}, missing from ${c.town}` };
    const s = M.news.find((x) => daysAgo(x.date, now) <= 3);
    return s ? { score: 36, reason: s.title } : null;
  },
  drought(D, now) {
    const c = D.drought?.city; if (!c) return null;
    const fresh = c.effective && daysAgo(c.effective, now) <= 7;
    // Restrictions lifted (Level 0, Dec. 18, 2026): news for a week, then quiet
    if (!c.level) return fresh ? { score: 60, reason: "New: water restrictions lifted" } : null;
    return { score: (fresh ? 60 : 18) + 6 * c.level, reason: `${fresh ? "New: " : ""}Stage ${c.level}, ${c.name}` };
  },
  gas(D, now) {
    const g = D.gas?.grades?.regular, s = g?.stations?.[0]; if (!s) return null;
    // A notice with an end date (NC's gas tax suspension): top of the list in its last week.
    const n = (D.gas.notices || []).find((x) => ymd(now) >= (x.show_from || "") && ymd(now) <= x.until);
    if (n) {
      const days = Math.round((new Date(`${n.until}T12:00`) - new Date(`${ymd(now)}T12:00`)) / 864e5);
      // A notice with its own words (`left`: "since Dec 1") is news, not a countdown: say those, not the days until it's taken down (Dec. 10, 2026)
      if (days <= 7) return { score: days <= 2 ? 78 : 64, reason: `${n.short}${n.left ? ` (${n.left})` : days === 0 ? " (today)" : days === 1 ? " (tomorrow)" : ` (${days} days)`}` };
    }
    const t = g.trend;
    if (t && Math.abs(t.delta) >= 0.05) return { score: 46, reason: `Gas ${t.delta < 0 ? "down" : "up"} ${Math.round(Math.abs(t.delta) * 100)}¢ this week` };
    if (now.getDay() === 5 || now.getDay() === 4) return { score: 42, reason: `Fill-up: $${s.price.toFixed(2)} at ${s.name}` };
    return { score: 18, reason: `Cheapest: $${s.price.toFixed(2)} at ${s.name}` };
  },
  // Unemployment: for three days after a month's figures first show up (about two months after the month).
  unemployment(D, now) {
    const u = D.unemployment; if (!u?.released || daysAgo(u.released, now) > 3) return null;
    const r = u.areas[0].rates.at(-1);
    return { score: 36, reason: `Kannapolis unemployment: ${r.rate}% in ${new Date(`${u.latest}-15T12:00`).toLocaleDateString("en-US", { month: "long" })}` };
  },
  stocks(D, now) {
    const p = D.stocks?.day_pct; if (p == null || [0, 6].includes(now.getDay())) return null;
    return Math.abs(p) >= 2 ? { score: 45, reason: `KANDEX ${p > 0 ? "up" : "down"} ${Math.abs(p).toFixed(1)}% on the day` } : null;
  },
  train(D, now) {
    const hm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const later = new Date(now.getTime() + 2 * 3600e3);
    const end = `${String(later.getHours()).padStart(2, "0")}:${String(later.getMinutes()).padStart(2, "0")}`;
    const next = (D.train?.trains || []).filter((t) => t.time > hm && (end > hm ? t.time <= end : true)).sort((a, b) => a.time.localeCompare(b.time))[0];
    return next ? { score: 36, reason: `Next train ${clock(next.time)} to ${next.to}` } : null;
  },
  police(D, now) {
    const n = (D.police?.notices || []).find((x) => !x.until || x.until >= ymd(now));
    return n ? { score: 34, reason: clip(n.title, 52) } : null;
  },
  incidents(D, now) {
    // DriveNC, as of the last deploy: a crash or closure around Kannapolis right now leads the Smart tabs.
    const inc = D.incidents;
    if (!inc?.fetched || now - new Date(inc.fetched) > 2 * 3600e3) return null; // stale: say nothing
    const on = (inc.events || []).filter((e) => (!e.start || new Date(e.start) <= now) && (!e.end || new Date(e.end) >= now));
    const where = (e) => [e.road, { Northbound: "NB", Southbound: "SB", Eastbound: "EB", Westbound: "WB" }[e.direction]].filter(Boolean).join(" ") || "near Kannapolis";
    // Crashes and closures score 93: above everything but a weather watch or warning (98) and a live Council meeting
    // (95) (Dec. 17, 2026: "raise crashes and closures to 93"; they were 80 and 64, a full closure 90).
    // `xl`: Home gives the tile the full width (os.js) while something is happening now: a crash, a closure, or snow
    // and ice on the roads (Dec. 17, 2026: "make the tile XL and show as much about what's happening right now")
    const winter = (inc.conditions || []).filter((c) => c.overall && c.overall !== "No Report" && c.updated && now - new Date(c.updated) < 48 * 3600e3);
    const says = (c) => [c.overall, c.interstates, c.routes, c.secondary].join(" · ");
    const snow = winter.find((c) => /covered|snow|impassable|closed|\bice\b/i.test(says(c))); // "Partially Covered With Snow/Ice"
    const icy = winter.find((c) => /icy|slush|patch/i.test(says(c)));                      // "Clear With Possible Icy Spots"
    const full = on.find((e) => e.full_closure && e.kind !== "roadwork");
    if (full) return { score: 93, xl: true, reason: `${where(full)}: all lanes closed` };
    if (snow) return { score: 86, xl: true, reason: `Snow and ice on ${snow.county} roads (NCDOT)` };
    const crash = on.find((e) => e.kind === "incident");
    if (crash) return { score: 93, xl: true, reason: `Incident on ${where(crash)}` };
    if (icy) return { score: 70, xl: true, reason: `Possible icy spots on ${icy.county} roads (NCDOT)` };
    const closed = on.find((e) => e.kind === "closure");
    if (closed) return { score: 93, xl: true, reason: `Road closure: ${where(closed)}` };
    const work = on.find((e) => e.kind === "roadwork");
    if (work) return { score: 28, reason: `Roadwork on ${where(work)}` };
    return null;
  },
  ktown(D, now) {
    const e = D.ktown?.episodes?.[0];
    return e && daysAgo(e.published, now) <= 4 ? { score: 38, reason: `New episode: ${clip(e.title, 40)}` } : null;
  },
  parks(D, now) {
    const hol = D.parks?.holiday, wx = (hol?.weather_closed || []).find((c) => c.date === ymd(now));
    if (wx) return { score: 76, reason: `Celebration of Lights closed tonight (${wx.why})` };
    if (!isWeekend(now)) return null;
    const d = weather()?.days?.[0];
    return d?.hi >= 55 && d.hi <= 88 && (d.pop ?? 0) < 30 ? { score: 44, reason: `Good park weather: ${d.hi}° and dry` } : null;
  },
  gaelicalley(D, now) {
    // An event on the pub's calendar: on now (45), later today (40), tomorrow (20).
    for (const e of D.gaelicalley?.events || []) {
      if (e.start.length === 10) { if (e.start === ymd(now)) return { score: 35, reason: `Gaelic Alley today: ${clip(e.name, 40)}` }; continue; }
      const start = new Date(e.start), end = new Date(e.end || e.start);
      if (start <= now && now < end) return { score: 45, reason: `At Gaelic Alley now: ${clip(e.name, 40)}` };
      if (start > now && e.start.slice(0, 10) === ymd(now)) return { score: 40, reason: `Gaelic Alley ${e.start.slice(11, 13) < "17" ? "today" : "tonight"}: ${clip(e.name, 36)} at ${clock(e.start.slice(11, 16))}` };
      if (e.start.slice(0, 10) === ymd(addDays(now, 1))) return { score: 20, reason: `Gaelic Alley tomorrow: ${clip(e.name, 36)}` };
    }
    return null;
  },
  made(D, now) {
    // Live music on a maker's calendar (Old Armor's Dusk/BeatGig shows, made.json): on now (55, reaches Home),
    // later today (40), tomorrow (20: no headline, just a nudge up its tab).
    const found = [], today = ymd(now), tomorrow = ymd(addDays(now, 1));
    for (const m of D.made?.makers || []) {
      const name = (m.name || "").replace(/ (Beer|Brewing) Company$| Company$/, "");
      for (const e of m.events || []) {
        const start = new Date(e.start), end = new Date(e.end || e.start), act = clip(e.name, 36);
        if (start <= now && now < end) found.push({ score: 55, reason: `Live at ${name} now: ${act}${e.genre ? ` (${e.genre.toLowerCase()})` : ""}` });
        else if (start > now && e.start.slice(0, 10) === today) found.push({ score: 40, reason: `${name} ${e.start.slice(11, 13) < "17" ? "today" : "tonight"}: ${act} at ${clock(e.start.slice(11, 16))}` });
        else if (e.start.slice(0, 10) === tomorrow) found.push({ score: 20, reason: `${name} tomorrow: ${act}` });
      }
    }
    return found.sort((a, b) => b.score - a.score)[0] || null;
  },
  shuttle(D, now) {
    // West Avenue Express: its season, days and hours (transit.json). Running now (50: enough to reach Home, where
    // it has no tile), or later today (on its own tabs).
    const sh = D.transit?.shuttle;
    if (!sh?.hours || !sh.days?.includes(now.getDay()) || ymd(now) < sh.season[0] || ymd(now) > sh.season[1]) return null;
    const at = 60 * now.getHours() + now.getMinutes(), [o, c] = sh.hours.map(clockMin);
    if (at >= o && at < c) return { score: 50, reason: `West Avenue Express running until ${clock(sh.hours[1])}` };
    return at < o ? { score: 30, reason: `West Avenue Express tonight, ${clock(sh.hours[0]).replace(/ PM$/, "")}–${clock(sh.hours[1])}` } : null;
  },
  whataburger(D, now) {
    const h = now.getHours();
    return h >= 11 && h < 14 ? { score: 22, reason: "Lunchtime" } : null;
  },
  ccm(D, now) {
    // Cooperative Christian Ministry: its Crisis Center pantry closed today, open now (or a satellite pantry open now), or closed tomorrow.
    const c = D.ccm;
    if (!c) return null;
    const d0 = ymd(now), d1 = ymd(addDays(now, 1)), t = now.getHours() * 60 + now.getMinutes();
    const shut = (iso) => (c.closings || []).find((x) => x.start <= iso && iso <= x.end);
    const today = shut(d0), tomorrow = shut(d1), weekday = (dd) => dd.getDay() >= 1 && dd.getDay() <= 5;
    if (today && weekday(now)) return { score: 32, help: true, reason: `CCM's food pantry is closed today (${today.reason})${today.note ? `: ${today.note}` : ""}` };
    // Open right now (Dec. 8, 2026: "open now type things"): the Crisis Center pantry, or else a CCM satellite pantry.
    const cc = !today && (c.crisis_center?.hours || []).find((r) => r.days.includes(now.getDay()) && t >= clockMin(r.open) && t < clockMin(r.close));
    // posted hours, not a live call (Dec. 24, 2026: "I don't want to be wrong when [a] shop is open/closed")
    if (cc) return { score: 36, help: true, reason: `CCM's food pantry hours today: ${clock(cc.open)}–${clock(cc.close)}${cc.note ? ` (${cc.note})` : ""}` };
    const nth = Math.ceil(now.getDate() / 7);
    const sat = (c.satellites || []).find((s) => s.town === "Kannapolis" && s.days.includes(now.getDay()) && (!s.nth || s.nth === nth) && t >= clockMin(s.open) && t < clockMin(s.close));
    if (sat) return { score: 34, help: true, reason: `Pantry today: ${sat.name}${sat.host !== sat.name && !sat.name.includes(sat.host.replace(/ Church$/, "")) ? ` at ${sat.host}` : ""}, ${clock(sat.open)}–${clock(sat.close)}` };
    if (tomorrow && !shut(d0) && weekday(addDays(now, 1)) && now.getHours() >= 12) return { score: 33, reason: `CCM's food pantry is closed tomorrow (${tomorrow.reason})` };
    return null;
  },
  food(D, now) {
    // The day's food-help roundup (Dec. 8, 2026): what's still ahead today in Kannapolis, by each place's posted
    // hours (the County's Resource Hub, set-day pantries, not every-weekday offices) plus CCM's free supper; what's
    // open this minute says so. Gone once the last one closes.
    if (!D.food?.kannapolis) return null;
    const t = now.getHours() * 60 + now.getMinutes();
    const hm = (m) => clock(`${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
    const short = (n) => n.replace(/\s*\b(Food Pantry|Food Bank|Pantry)\b/i, "").replace(/ Church\b/, "").trim();
    const list = openToday(D.food, now).filter((x) => x.days <= 4 && !/samaritan/i.test(x.r.name)).map((x) => ({ x, span: timeRange(x.text) }))
      .filter(({ span }) => span && t < span[1])
      .map(({ x, span }) => ({ at: span[0], text: `${short(x.r.name)} ${hm(span[0])}–${hm(span[1])}` })); // posted hours, never "open now"
    const c = D.ccm, nth = Math.ceil(now.getDate() / 7);
    const sup = c?.samaritans_table?.sites.find((x) => x.day === now.getDay() && !(x.except && nth === 2));
    // CCM's Crisis Center pantry before it opens (once open, CCM's own line says so), unless it's closed today.
    const shutToday = (c?.closings || []).some((x) => x.start <= ymd(now) && ymd(now) <= x.end);
    const next = !shutToday && (c?.crisis_center?.hours || []).find((r) => r.days.includes(now.getDay()) && t < clockMin(r.open));
    if (next) list.push({ at: clockMin(next.open), text: `CCM pantry ${clock(next.open)}` });
    if (sup && t < clockMin(c.samaritans_table.end)) list.push({ at: clockMin(c.samaritans_table.time), text: `Samaritan's Table supper at 5, ${sup.place}` });
    if (!list.length) return null;
    list.sort((a, b) => a.at - b.at);
    return { score: 32, help: true, reason: `Food help today: ${list.slice(0, 3).map((x) => x.text).join(" · ")}${list.length > 3 ? ` (+${list.length - 3} more)` : ""}` };
  },
  editions(D, now) {
    const h = now.getHours(), d0 = ymd(now), d1 = ymd(addDays(now, 1));
    // A posted closure today or tomorrow (the store's events list): "Closes at 1 PM tomorrow (Early Closure)".
    const c = D.editions?.events?.find((e) => e.closed && (e.date === d0 || e.date === d1));
    if (c) {
      const when = c.date === d0 ? "today" : "tomorrow", at = c.time ? `Closes at ${c.time.toUpperCase()} ${when}` : `Closed ${when}`;
      const shut = earlyClose(c), past = c.date === d0 && shut && now.getHours() * 60 + now.getMinutes() >= +shut.slice(0, 2) * 60 + +shut.slice(3);
      if (!past) return { score: c.date === d0 ? 34 : 30, reason: `${D.editions.short} ${at[0].toLowerCase()}${at.slice(1)}${/parade/i.test(c.details.join(" ")) ? " for the Christmas Parade" : ` (${c.title})`}` };
    }
    return h >= 7 && h < 10 ? { score: 20, reason: "Coffee time Downtown" } : null;
  },
};

/** Everyday usefulness, before anything timely: what a Kannapolis resident reaches for on an ordinary day.
 *  Home's Smart arrangement adds the timely score, how often this browser opens the widget, and its place
 *  in the saved layout. Widgets not listed count 10. */
function schoolBoard(B, now) {
  if (!B?.meetings) return null;
  const d = ymd(now), d1 = ymd(addDays(now, 1)), who = B.name.replace("Board of Education", "school board");
  const m = B.meetings.find((x) => (x.date === d || x.date === d1) && !x.cancelled && x.time);
  if (m && (m.date === d1 || clockMin(m.time) + 150 > now.getHours() * 60 + now.getMinutes()))
    return { score: m.date === d ? 50 : 36, reason: `${who}: ${m.kind.toLowerCase()} ${m.date === d ? "today" : "tomorrow"} at ${clock(m.time)}` };
  const v = recordings(B, now)[0]; // not a stream page posted ahead for a meeting to come
  if (v?.posted && daysAgo(v.posted, now) <= 2) return { score: 30, reason: `New recording: ${who} meeting` };
  return null;
}

/** One district's school-day note for the Right now bar: { score, key, phrase, title } or null. Looks at today and the
 *  next weekday (so a Friday warns of a Monday off); a run of days off (a break) is announced on its first day only. */
const NO_SCHOOL_KINDS = new Set(["holiday", "workday", "break"]);
function schoolNote(K, now) {
  if (!K?.events) return null;
  const d = ymd(now), wd = (x) => x.getDay() % 6 !== 0;
  let nx = addDays(now, 1);
  while (!wd(nx)) nx = addDays(nx, 1);
  const dn = ymd(nx), dnWord = dn === ymd(addDays(now, 1)) ? "tomorrow" : nx.toLocaleDateString("en-US", { weekday: "long" });
  const t = schoolToday(K, now), tn = schoolToday(K, nx);
  const offOn = (day) => K.events.find((e) => NO_SCHOOL_KINDS.has(e.kind) && e.date <= day && (e.end || e.date) >= day);
  let pv = addDays(now, -1);
  while (!wd(pv)) pv = addDays(pv, -1);
  const starts = (kind, day) => K.events.find((e) => e.kind === kind && e.date === day);
  const early = now.getHours() < 15;
  if (t.state === "off" && early) {
    // a run of school days off (a break, even one the calendar lists in pieces) is announced on its first day only
    return schoolToday(K, pv).state === "off" ? null : { score: 55, key: `off|${d}`, phrase: "no school today", title: offOn(d).title };
  }
  if (starts("early", d) && early) return { score: 55, key: `early|${d}`, phrase: "early release today", title: null };
  for (const k of ["first", "last"]) if (starts(k, d)) return { score: 55, key: `${k}|${d}`, phrase: `${k === "first" ? "first day of school" : "last day for students"} today`, title: null };
  if (tn.state === "off" && t.state !== "off") return { score: 45, key: `off|${dn}`, phrase: `no school ${dnWord}`, title: offOn(dn).title };
  if (starts("early", dn)) return { score: 42, key: `early|${dn}`, phrase: `early release ${dnWord}`, title: null };
  for (const k of ["first", "last"]) if (starts(k, dn)) return { score: 45, key: `${k}|${dn}`, phrase: `${k === "first" ? "first day of school" : "last day for students"} ${dnWord}`, title: null };
  const exam = starts("exam", d) || starts("exam", dn);
  if (exam) return { score: 30, key: `exam|${exam.date}`, phrase: `${exam.title.toLowerCase()} start ${exam.date === d ? "today" : dnWord}`, title: null };
  return null;
}

const SCHOOL_DISTRICTS = ["kcs", "ccs", "rss"];
/** A district's line, merged with the other districts that have the same news the same day: the first of them (in
 *  widget order) carries one line naming them all ("Kannapolis City & Cabarrus County Schools: no school tomorrow"),
 *  and the rest stay out of the bar. The day's name shows when every district calls it the same. */
function schoolDay(id, D, now) {
  const mine = schoolNote(D[id], now);
  if (!mine) return null;
  const same = SCHOOL_DISTRICTS.filter((k) => D[k]?.events && schoolNote(D[k], now)?.key === mine.key);
  if (same[0] !== id) return null;
  const notes = same.map((k) => schoolNote(D[k], now)), names = same.map((k) => D[k].name.replace(/ Schools$/, ""));
  const who = names.length === 1 ? D[id].name : `${names.slice(0, -1).join(", ")} & ${names.at(-1)} Schools`;
  // the day's name when every district calls it the same, give or take "Holiday"/"Day" ("Labor Day Holiday", "Labor Day")
  const norm = (t) => (t || "").toLowerCase().replace(/\b(holiday|day)\b|[^a-z ]/g, "").replace(/\s+/g, " ").trim();
  const shortest = notes.map((n) => n.title).sort((a, b) => (a || "").length - (b || "").length)[0];
  const title = notes.every((n) => n.title && norm(n.title) === norm(notes[0].title)) ? ` (${shortest})` : "";
  return { score: mine.score, reason: `${who}: ${mine.phrase}${title}` };
}

function board(c, county, now) {
  if (!c?.meetings) return null;
  const { next, latest } = splitMeetings(c, now);
  const who = `${county} Commissioners`;
  if (next?.live) return { score: 80, reason: `${who} ${next.kind.toLowerCase()} live now` };
  const days = next ? Math.round((new Date(`${next.date}T12:00`) - new Date(`${ymd(now)}T12:00`)) / 864e5) : 99;
  if (days <= 1) return { score: days === 0 ? 60 : 40, reason: `${who} ${days === 0 ? "today" : "tomorrow"} at ${clock(next.time || "18:00")}` };
  if (latest?.video?.posted && daysAgo(latest.video.posted, now) <= 2) return { score: 36, reason: `New video: ${who} ${latest.kind.toLowerCase()}` };
  return null;
}

export const BASE = {
  weather: 34, waste: 30, events: 30, news: 26, meetings: 22, train: 20, gas: 22, utility: 20, police: 18, fire: 14,
  parks: 18, library: 18, gem: 20, swanee: 16, parade: 15, drought: 16, water: 16, stormwater: 12, council: 18, ktown: 12, ktv: 14, compass: 28, districts: 12, winterbreak: 20, kcs: 18, ccs: 16, rss: 14, kcsboard: 12, ccsboard: 11, rssboard: 10, commissioners: 14, rowan: 12, "cabarrus-legislators": 10, "rowan-legislators": 9, "us-house": 9, "us-senate": 8, alerts: 27, notices: 14, baseball: 14,
  councilmeeting: 20, oldarmor: 12, editions: 14, ccm: 12, whataburger: 14, made: 10, stocks: 12, unemployment: 8, commuting: 6, rider: 12, shuttle: 9, paratransit: 13, flights: 12, homeless: 10, food: 12,
  roads: 8, incidents: 14, pickleball: 9, roadready: 8, dmv: 10, sundial: 8, dixie: 9, "parade-roads": 12, ellestique: 12, jems: 12, sweetest: 10, cardiacs: 10, cookcattle: 10, spicetea: 10, ktownmerch: 9, oldarmormerch: 9, lennon: 12, falls: 11, obits: 8, inspections: 9, sky: 10, marketplace: 12, surcee: 11, halfmoon: 12, venividivici: 12, douglas: 11, gaelicalley: 12, pickers: 9, provisions: 14, bktea: 12, girlgrind: 12, eatcakes: 12, putthaus: 14, foxfire: 14, romanda: 12, marlowe: 12, clinton: 12, ncmhof: 12, skateland: 14, southerntea: 11, people: 12, growth: 10, development: 10, budget: 12, "debt-service": 6, land: 8, org: 10, "g-tax-rate": 8, "g-debt-policy": 6,
  "g-debt-limit": 6, "g-owners": 6, about: 4, "school-bus": 6, crossword: 10, slide: 10, quarry: 10, missing: 14,
};

/** Smart mode's stories, one per tab that has one: chapters in reading order. The chapter holding the most
 *  timely widget leads; the rest keep this order. A tab's Smart view shows every widget in its story plus any
 *  you added to the tab; Mine shows exactly the tab's saved layout. A chapter's `big` widgets always get a large
 *  slot (a full-width tile first on a phone), whatever their score; its `xl` widgets take the full width; a `fixed` chapter keeps its widgets in the listed order; a `stays` chapter keeps its place even when timely. A
 *  `last` chapter always stays at the bottom, even when something in it is timely. Employer widgets (job-*) join a "work"
 *  chapter if the story has one; anything unlisted goes at the end. */
/** Home's holiday shopping days: Thanksgiving through Cyber Monday. */
const BLACK_FRIDAY = { from: "2026-11-26", to: "2026-11-30" };
/** Home opens with RomanDA Photography's Christmas Parade gallery the days after the parade (Dec. 13, 2026). */
const PARADE_PHOTOS = { from: "2026-12-13", to: "2026-12-16" };
/** Then his Snow Flurries gallery, Saturday through Monday (Dec. 19, 2026: "update Kannapolis Lens … using his new Snow Flurries gallery"). */
const SNOW_PHOTOS = { from: "2026-12-19", to: "2026-12-21" };

/** Weekends are for fun (Dec. 5, 2026): on Saturday and Sunday Home opens with things to do, then places to eat
 *  and drink, then shops (`weekend`: their order at the top; the rest keep theirs below). */
const WEEKEND = (changes) => ({ 6: changes, 0: changes });

// New widgets (Dec. 9, 2026: "make sure newly created widgets make it to the home tab chapters", "featured in
// existing chapters, not a new chapter"): for its first week a new widget always joins Home in its own chapter,
// isn't rotated out, leans toward a bigger slot and says "New on Kannapolis Talk" (os.js). Add each new widget here with
// the day it went live, and make sure one of Home's chapters below lists it.
export const NEW_WIDGETS = {
  dmv: "2026-12-27",
  roadready: "2026-12-27",
  missing: "2026-12-21",
  ktv: "2026-12-21",
  sundial: "2026-12-19",
  pickleball: "2026-12-19",
  dixie: "2026-12-20",
  bonsai: "2026-12-30",
  quarry: "2026-12-19",
  eatcakes: "2026-12-18",
  crossword: "2026-12-15",
  slide: "2026-12-15",
  ncmhof: "2026-12-14",
  joedavis: "2026-12-24",
  trails: "2026-12-26",
  clinton: "2026-12-14",
  marlowe: "2026-12-14",
  winterbreak: "2026-12-14",
  romanda: "2026-12-13",
  oldarmor: "2026-12-13",
  "parade-roads": "2026-12-10",
  development: "2026-12-09", "job-statejobs": "2026-12-09", "job-federal": "2026-12-09", "job-va": "2026-12-09", "job-waynebrothers": "2026-12-09",
  "job-zipline": "2026-12-09", "job-crownbio": "2026-12-09", // hidden until they post a local opening
  douglas: "2026-12-08", rccc: "2026-12-08", ccm: "2026-12-08",
  unemployment: "2026-12-07", commuting: "2026-12-07",
  sky: "2026-12-06", obits: "2026-12-06", inspections: "2026-12-06",
  falls: "2026-12-05", surcee: "2026-12-05",
  southerntea: "2026-12-04",
  foxfire: "2026-12-03", skateland: "2026-12-03",
}; // dates: each widget's first commit (git log --diff-filter=A on its sections/*.js)
export const NEW_DAYS = 7; // "New" means added this week: the last 7 days (Dec. 9, 2026; was two weeks)
/** The widgets still new on `now`'s date. */
export const freshWidgets = (now = new Date()) => {
  const day = now.toLocaleDateString("en-CA"), cut = new Date(now - NEW_DAYS * 864e5).toLocaleDateString("en-CA");
  return new Set(Object.entries(NEW_WIDGETS).filter(([, d]) => d <= day && d > cut).map(([id]) => id));
};

export const STORIES = {
  // Home: the guides that change your day, six widgets at most per chapter (`cap`, the most timely first, then the
  // most used; `rotate` takes turns among the rest day to day), each with "More in <tab> ›". Chapters with `when`
  // show only on a day something in them is that timely (Right now's 30), and then only those widgets (`whole`:
  // all of them); everything else lives on its tab. 2026-12-01: "Home is getting too cluttered ... I want the
  // most relevant things to be there."
  home: [
    // Tonight's Night Sky: from 30 minutes before sunset until dawn it opens Home, extra large (Dec. 7, 2026);
    // in the daytime a Space Station pass or a meteor shower still brings it to Also Today.
    { id: "night", name: "Tonight's Night Sky", blurb: "What you can see from Kannapolis tonight", ids: ["sky"], xl: ["sky"], phoneTall: ["sky"], when: 30, nightOnly: true, tab: "news" },
    // At Home: Weather always, anything timely (a trash holiday, rain on the way), and the rest taking turns, four in all (Dec. 8, 2026);
    // Police, Fire and Public Notices joined the turns (Dec. 16, 2026: "widen the pool"), so Home's Safety chapter went away
    { id: "home", name: "At Home", blurb: "Weather, trash, water, bills, safety and public notices", ids: ["weather", "waste", "utility", "drought", "water", "stormwater", "police", "fire", "missing", "notices"], noSmall: true, cap: 4, rotate: true, always: ["weather"], tab: "city" },
    // Thanksgiving through Cyber Monday: this chapter leads Home as "Cyber Monday", stores with goods only (no food); the places to eat and drink
    // join Sights & Sounds until it's over (`during`, below).
    { id: "local", name: "Shop & Eat Local", blurb: "Local shops, a market and a farm, and where to eat and drink", leads: BLACK_FRIDAY, ids: ["ellestique", "jems", "cardiacs", "spicetea", "provisions", "bktea", "girlgrind", "eatcakes", "sweetest", "cookcattle", "editions", "made", "whataburger", "surcee", "falls"], big: ["surcee"], always: ["surcee"], noSmall: true, cap: 6, rotate: true, tab: "shopping", // Surcee Scents always, large (Dec. 5, 2026: a friend's shop, featured high)
      during: { ...BLACK_FRIDAY, name: "Cyber Monday", blurb: "Shop local online: boutiques, a mama & baby shop, sports cards and books", ids: ["ellestique", "jems", "sweetest", "cardiacs", "editions"], cap: 6 },
      weekday: { ...WEEKEND({ name: "Shop Local", blurb: "Boutiques, gifts, books, collectibles and a 200-vendor market", ids: ["ellestique", "jems", "lennon", "sweetest", "halfmoon", "cardiacs", "spicetea", "editions", "cookcattle", "marketplace", "surcee", "falls", "ktownmerch", "oldarmormerch"], big: ["surcee"], always: ["surcee"], weekend: 3 }),
        // Marketing Monday (Dec. 7, 2026): every Monday local businesses lead Home, shops and places to eat and
        // drink together, a dozen of them taking turns week to week (Surcee always). Cyber Monday keeps its own list.
        1: { name: "Marketing Monday", blurb: "Kannapolis businesses to shop, eat and drink at this week", leads: true, notDuring: true, cap: 12,
          ids: ["surcee", "ellestique", "jems", "lennon", "sweetest", "halfmoon", "cardiacs", "falls", "cookcattle", "spicetea", "editions", "marketplace", "pickers", "ktownmerch", "oldarmormerch", "dixie",
            "bktea", "girlgrind", "eatcakes", "bonsai", "venividivici", "whataburger", "provisions", "southerntea", "made", "gaelicalley", "douglas"] } } },
    // Weekends only: the Food & Drink tab's places, after Sights & Sounds (the rest of the week they share Shop & Eat Local).
    { id: "eatdrink", name: "Eat & Drink", blurb: "Coffee, tea, a deli, a drive-in, a brewery, a winery and an Irish pub", ids: [], noSmall: true, cap: 6, rotate: true, tab: "food",
      weekday: WEEKEND({ ids: ["bktea", "girlgrind", "eatcakes", "bonsai", "venividivici", "whataburger", "provisions", "made", "gaelicalley", "douglas", "southerntea"], weekend: 2 }) },
    { id: "around", name: "Getting Around", blurb: "Traffic, trains, buses, gas and roads", ids: ["parade-roads", "incidents", "train", "gas", "rider", "paratransit", "shuttle", "flights", "roads", "roadready", "dmv"], cap: 6, guest: 1, tab: "transportation", // `guest`: one of its widgets Home doesn't usually carry visits each day, taking turns (Dec. 8, 2026)
      // Getting Around Thursday (Dec. 7, 2026): every Thursday how Kannapolis gets around leads Home, Commuting first
      weekday: { 4: { name: "Getting Around Thursday", blurb: "Where Kannapolis commutes, and the trains, buses, gas and roads that get it there", leads: true,
        ids: ["commuting", "parade-roads", "train", "gas", "incidents", "rider", "paratransit", "shuttle", "flights", "roads", "roadready", "dmv"], big: ["commuting"], always: ["commuting"] },
        // Friday Fill-Up (Dec. 7, 2026): every Friday the cheapest gas in town, full width: above Friday Night Out
        // in the morning, under it from noon
        5: { name: "Friday Fill-Up ⛽", blurb: "Fill up for the weekend: the cheapest gas in and around Kannapolis", ids: ["gas"], second: true, morning: true } } },
    { id: "out", name: "Sights & Sounds", blurb: "Things to do and hometown music to hear", ids: ["events", "parade", "gem", "swanee", "oldarmor", "ktv", "marlowe", "clinton", "joedavis", "ncmhof", "baseball", "putthaus", "foxfire", "skateland", "parks", "trails", "sundial", "library"], big: ["gem", "ktv", "foxfire", "skateland"], phoneTall: ["foxfire", "skateland"], noSmall: true, cap: 6, rotate: true /* the quiet ones take turns day to day (Dec. 8, 2026) */, tab: "fun", during: { ...BLACK_FRIDAY, blurb: "Things to do, and places to eat and drink", ids: ["events", "parade", "gem", "swanee", "baseball", "putthaus", "foxfire", "skateland", "parks", "library", "bktea", "girlgrind", "made", "whataburger"] }, weekday: { ...WEEKEND({ leads: true, weekend: 1 }),
        // Friday Night Out (Dec. 7, 2026): every Friday the night's movies, shows, games and places to eat and drink lead Home
        5: { name: "Friday Night Out", blurb: "Movies, shows, games, bowling, skating, and dinner and drinks Downtown", leads: true, cap: 8,
          ids: ["events", "parade", "gem", "swanee", "baseball", "putthaus", "foxfire", "skateland", "pickleball", "gaelicalley", "venividivici", "whataburger", "made", "provisions"] } } },
    // Kannapolis Lens (Dec. 13, 2026: "I want him to have his own chapter"): RomanDA Photography, full width
    // the 2026 Christmas Parade's photos open Home for the days after it (Dec. 13, 2026: "for the next few days")
    { id: "lens", name: "Kannapolis Lens", blurb: "Kannapolis through a local photographer's camera: David's newest photos", ids: ["romanda"], xl: ["romanda"], phoneTall: ["romanda"], tab: "fun",
      // then Snow Flurries (Dec. 19–21): his newest gallery, so the widget already leads with it
      leads: SNOW_PHOTOS, during: { ...SNOW_PHOTOS, weekend: 0, name: "Kannapolis Lens: Snow Flurries", blurb: "Saturday's snow flurries around Kannapolis, by David of RomanDA Photography" } },
    // Parade Tomorrow / Parade Today (Dec. 10, 2026): the day before the Christmas Parade and on the day until it's
    // over, the parade and its road closures get their own chapter at the top of Home: above the day's theme, and above the night sky on parade night (`event`).
    { id: "parade", name: "Christmas Parade", blurb: "", ids: [], tab: "fun", claims: true, dated: (now) => {
      const p = DATA?.parade, st = p && roadsStatus(p, now);
      if (!st || st.days > 1) return null;
      return { name: st.days ? "Parade Tomorrow" : "Parade Today", leads: true, event: true, weekend: 0,
        blurb: st.days ? "Tomorrow's Christmas Parade, and the streets that close for it" : "Tonight's Christmas Parade, and the streets that close for it",
        ids: ["parade", "parade-roads"], big: ["parade", "parade-roads"] }; // side by side (no shops: Dec. 10, 2026)
    } },
    // News: rises to just under the opening chapter while news is breaking (`rises`: a widget in it at 40 or more:
    // several newsrooms on one Kannapolis story, a new Kannapolis story from the Compass, a City closure notice).
    { id: "news", name: "News", blurb: "Local reporting, local TV and papers, and the City's announcements", ids: ["compass", "alerts", "quarry", "news", "crossword", "slide"], big: ["alerts"], rises: 40, tab: "news" }, // Local Headlines the large one (Dec. 8, 2026)
    // Only on a day something in them is timely:
    { id: "schools", name: "Schools", blurb: "School calendars: Kannapolis City, Cabarrus County and Rowan-Salisbury",
      // opens Home on the last day before winter break (Dec. 18, 2026: early dismissal); Tonight's Night Sky takes the top 30 minutes before sunset, as every night
      leads: { from: "2026-12-18", to: "2026-12-18" }, top: true, ids: ["winterbreak", "kcs", "ccs", "rss", "kcsboard", "ccsboard", "rssboard", "districts"], fill: ["districts"], big: ["kcs", "ccs", "rss"], fixed: true, phoneTall: true, when: 30, whole: ["kcs", "ccs", "rss"], tab: "schools",
      xl: ["winterbreak"], xlFirst: true, rises: 60, speaksFor: { winterbreak: ["kcs", "ccs", "rss", "kcsboard", "ccsboard", "rssboard", "districts"] } }, // fill: the district map beside a lone calendar (Dec. 11, 2026); Winter Break, full width at the top, speaks for the three calendars while it's on (Dec. 14, 2026), and for the boards and the district map: Winter Break alone (Dec. 16, 2026)
    // The City Council Meeting widget (agenda, public speaking, live stream): on meeting day its own chapter, extra
    // large, under the day's lead, and at the very top while the meeting is live; the days before, in Also Today.
    { id: "councilday", name: "City Council Meeting", blurb: "Tonight's agenda, public speaking and the live stream", ids: ["councilmeeting"], xl: ["councilmeeting"], phoneTall: ["councilmeeting"], when: 30, tab: "city" },
    { id: "hall", name: "City Hall", blurb: "Meetings and decisions", ids: ["meetings", "council", "org", "people", "budget",
      "debt-service", "growth", "development", "land", "g-tax-rate", "g-debt-policy", "g-debt-limit", "g-owners"], big: ["council"], when: 30, cap: 6, tab: "city",
      // Town Hall Tuesday (Dec. 7, 2026): every Tuesday the City's government leads Home, the Council and its
      // meetings always, the rest taking turns week to week
      weekday: { 2: { name: "Town Hall Tuesday", blurb: "Your City government: the Council, its meetings, the budget and who runs the City", when: null, leads: true, rotate: true,
        always: ["council", "meetings"] } } },
    { id: "community", name: "Community", blurb: "Neighbors and local voices, and neighbors in need", ids: ["ccm", "ktown", "homeless"], when: 30 },
    { id: "work", name: "Jobs & Economy", blurb: "New job openings this week, Kannapolis unemployment and local companies", ids: ["unemployment", "stocks", "school-bus"], when: 30, joins: ["unemployment"], always: ["unemployment"], cap: 5, strictCap: true, tab: "jobs", // Unemployment joins whenever the chapter shows (Dec. 7, 2026)
      // Work Wednesday (Dec. 2, 2026): every Wednesday jobs lead Home, whether or not anything is new
      weekday: { 3: { name: "Work Wednesday", blurb: "Who's hiring in and around Kannapolis", ids: ["school-bus"], when: null, leads: true, allJobs: true, cap: 12, noHero: true, noLarge: true } } }, // more employers, in medium and small tiles (no large: Dec. 2, 2026) // employers with new openings join (job-*): the 4 with the most new; competes for the top like the rest (Dec. 2, 2026)
    { id: "county", name: "County", blurb: "Kannapolis is in two counties: Cabarrus and Rowan commissioners", ids: ["commissioners", "rowan"], big: ["commissioners", "rowan"], fixed: true, when: 30, whole: true, tab: "city" },
    { id: "state", name: "State", blurb: "Kannapolis' members of the NC House and Senate, by county", ids: ["cabarrus-legislators", "rowan-legislators"], big: ["cabarrus-legislators", "rowan-legislators"], fixed: true, phoneTall: true, when: Infinity, whole: true, tab: "city" }, // not on Home (Dec. 2, 2026): sessions make them timely most days; they're on City
    { id: "federal", name: "Federal", blurb: "Kannapolis' members of Congress", ids: ["us-house", "us-senate"], fixed: true, when: Infinity, whole: true, tab: "city" },
    // About This Site: last on Home, every day (the footer links it too).
    { id: "site", name: "About This Site", blurb: "Where every number comes from", ids: ["about"], last: true, xl: ["about"] },
  ],
  // City: what the City of Kannapolis does for you, from the curb to the budget. Every widget here is powered
  // at least in part by City data (sources.csv), plus the weather and community context the City tab carries.
  city: [
    { id: "services", name: "City Services", blurb: "Trash, water, stormwater, bills and streets", ids: ["waste", "utility", "drought", "water", "stormwater", "roads"], big: ["water", "stormwater"], xl: ["roads"] },
    // Police has its own chapter, its window's glance tiles beside it (Dec. 29, 2026: "it should a cluster on the City page")
    { id: "police", name: "Police", blurb: "Police dispatch calls day by day, how to reach them, and what you can do online", ids: ["police"] },
    { id: "safety", name: "Public Safety", blurb: "Firefighters, and children missing from Kannapolis and next door", ids: ["fire", "missing"], big: ["missing"], phoneTall: ["missing"] }, // the photos need two rows on a phone
    { id: "hall", name: "City Hall", blurb: "News, meetings, your council and City jobs", ids: ["councilmeeting", "news", "notices", "meetings", "council", "org", "job-city"], big: ["council", "org"] },
    { id: "money", name: "Budget & Taxes", blurb: "Where the money comes from and goes", ids: ["budget", "debt-service", "g-tax-rate", "g-debt-policy", "g-debt-limit"] },
    { id: "growth", name: "People & Growth", blurb: "Who lives here, how the city is changing and what's being built", ids: ["people", "growth", "development", "land", "g-owners"], big: ["development"] },
    { id: "community", name: "Community", blurb: "Neighbors in need: food help, rent help and housing, and students without a home", ids: ["ccm", "food", "homeless"], xl: ["ccm", "food", "homeless"], fixed: true },
    // Lower on City, and never moved to the top: its widgets have their own tabs (Entertainment, Transportation). Schools have their own tab, not here.
    { id: "downtown", name: "Downtown & Parks", blurb: "City-run events, parks, theaters and the shuttle", ids: ["events", "parade", "parks", "sundial", "gem", "swanee", "shuttle"], big: ["gem"], noSmall: true, stays: true },
    { id: "county", name: "County", blurb: "Kannapolis is in two counties: Cabarrus and Rowan commissioners", ids: ["commissioners", "rowan"], big: ["commissioners", "rowan"], fixed: true },
    { id: "state", name: "State", blurb: "Kannapolis' members of the NC House and Senate, by county", ids: ["cabarrus-legislators", "rowan-legislators"], big: ["cabarrus-legislators", "rowan-legislators"], fixed: true, phoneTall: true },
    { id: "federal", name: "Federal", blurb: "Kannapolis' members of Congress", ids: ["us-house", "us-senate"], fixed: true },
    { id: "site", name: "About This Site", blurb: "Where every number comes from", ids: ["about"], last: true, xl: ["about"] },
  ],
  // Schools: Kannapolis City Schools' calendar first, then its students, then work in the area's three districts.
  schools: [
    // Leads the tab for now (2026-12-01: "bring Which District? to top for now"); remove `leads` to let the calendars lead again.
    // Winter Break (Dec. 14, 2026): opens the tab while it's on (two weeks before the break until everyone's back)
    { id: "winterbreak", leads: true, name: "Winter Break", blurb: "When each district lets out, and the day students go back", ids: ["winterbreak"], xl: ["winterbreak"], phoneTall: ["winterbreak"] },
    { id: "districts", leads: { from: "2026-12-01", to: "9999-12-31" }, name: "Which District?", blurb: "Three school systems serve Kannapolis, and their lines don't follow the city limits", ids: ["districts"], xl: ["districts"], big: ["districts"], phoneTall: true, stays: true },
    { id: "calendar", name: "School Calendars", blurb: "Kannapolis City, Cabarrus County and Rowan-Salisbury Schools: school today, days off, exams and early release", ids: ["kcs", "ccs", "rss"], big: ["kcs", "ccs", "rss"], fixed: true, allLarge: true, phoneTall: true },
    { id: "boards", name: "School Boards", blurb: "The three elected Boards of Education: meetings, members, recordings and minutes", ids: ["kcsboard", "ccsboard", "rssboard"], big: ["kcsboard", "ccsboard", "rssboard"], fixed: true, allLarge: true, phoneTall: true },
    { id: "students", name: "Students", blurb: "Students experiencing homelessness in the three districts around Kannapolis", ids: ["homeless"], xl: ["homeless"] },
    { id: "work", name: "Work in the Schools", blurb: "Openings at Kannapolis City, Cabarrus County and Rowan-Salisbury Schools, and school bus driver jobs", ids: ["job-kcs", "school-bus", "job-ccs", "job-rss"], fixed: true, stays: true },
    { id: "higher", name: "Higher Education", blurb: "Rowan-Cabarrus Community College: terms, closings, breaks and deadlines", ids: ["rccc"], big: ["rccc"], phoneTall: true, last: true }, // at the bottom, below the rest (Dec. 8, 2026)
  ],
  // News: local reporting first, then what the City announces.
  news: [
    { id: "reporting", name: "Local Reporting", blurb: "Cabarrus County news by a working journalist", ids: ["compass"], xl: ["compass"] },
    { id: "ours", name: "Dug Up Here", blurb: "Stories Kannapolis Talk found in public data and checked with the source", ids: ["quarry"], big: ["quarry"] },
    { id: "area", name: "Local TV & Papers", blurb: "Kannapolis stories from local TV, the Salisbury Post and the Charlotte Business Journal", ids: ["alerts"], xl: ["alerts"] },
    { id: "missing", name: "Kannapolis Missing", blurb: "Have you seen them? Children NCMEC lists as missing from Kannapolis and the towns next door", ids: ["missing"], big: ["missing"] },
    { id: "city", name: "From the City", blurb: "The City of Kannapolis' own announcements, public hearings and bids", ids: ["news", "notices"], xl: ["news"] },
    { id: "obits", name: "Obituaries", blurb: "From Kannapolis' funeral homes, and the services coming up", ids: ["obits"], big: ["obits"] },
  ],
  // Entertainment: a night or a weekend out (where to eat and drink: Food & Drink).
  fun: [
    // KTV opens the tab (Dec. 21, 2026): `leads` puts it first, above whatever's most timely; KTV large on the
    // left, Editions large on the right
    // KTV a cluster of its own, and Editions with the library as Literary Pursuits (Dec. 24, 2026: "bust up the watch
    // and browse cluster on entertainment. I want KTV in it's own cluster. Then a Literary Pursuits cluster with Editions and Library")
    { id: "ktv", name: "KTV", blurb: "Kannapolis' own videos as cable channels, on a vintage TV", ids: ["ktv"], big: ["ktv"], fixed: true, leads: true },
    { id: "literary", name: "Literary Pursuits", blurb: "A Downtown bookstore and coffee bar, and the library", ids: ["editions", "library"] },
    { id: "shows", name: "Shows & Events", blurb: "Movies, live shows and what's on around town", ids: ["events", "parade", "gem", "swanee", "oldarmor"], big: ["gem"], tall: ["events"] }, // Old Armor fills the fourth spot (Dec. 13, 2026); Upcoming Events tall on the page, its list down the side, so nothing stretches into blank space (Dec. 29, 2026: "lots of wasted space")
    { id: "lens", name: "Kannapolis Lens", blurb: "Kannapolis through a local photographer's camera: David's newest photos", ids: ["romanda"], xl: ["romanda"], phoneTall: ["romanda"] },
    // Hometown Music (Dec. 14, 2026): Kannapolis' own musicians, starting with Kameron Marlowe
    { id: "hometown", name: "Hometown Music", blurb: "Kannapolis' own musicians: new music, videos and shows", ids: ["marlowe", "clinton", "joedavis"], xl: ["marlowe", "clinton", "joedavis"], phoneTall: ["marlowe", "clinton", "joedavis"], fixed: true },
    // NC Music Hall of Fame, a chapter of its own (Dec. 14, 2026), right after Kannapolis' own musicians
    { id: "halloffame", name: "NC Music Hall of Fame", blurb: "Right here in Kannapolis: free to visit, every inductee's hometown on a map, and their music", ids: ["ncmhof"], xl: ["ncmhof"], phoneTall: ["ncmhof"] },
    { id: "outside", name: "Games & Getting Out", blurb: "Parks, greenways, Cannon Ballers games, bowling, roller skating, pickleball and indoor mini golf", ids: ["parks", "trails", "sundial", "baseball", "foxfire", "skateland", "pickleball", "putthaus"], big: ["foxfire", "skateland", "pickleball"], noSmall: true },
    { id: "read", name: "Listen", blurb: "K-Town Connection, a hometown podcast", ids: ["ktown"] },
  ],
  // Food & Drink: where to get coffee or tea, a meal, a beer, and food to cook at home.
  food: [
    { id: "coffee", name: "Coffee & Tea", blurb: "Bubble tea, coffee and fizzy drinks, a cozy cafe on North Main, and a bookstore coffee bar", ids: ["bktea", "girlgrind", "venividivici", "editions"], noSmall: true },
    { id: "eat", name: "Eat", blurb: "A hometown drive-in, a deli market, a Downtown bakery and sushi and hibachi", ids: ["bonsai", "whataburger", "provisions", "eatcakes", "southerntea"], big: ["provisions"], noSmall: true },
    { id: "drink", name: "Winery, Brewery & Pub", blurb: "Wine and beer made in Kannapolis, and an Irish pub on Main Street", ids: ["made", "gaelicalley", "douglas"], big: ["made", "gaelicalley", "douglas"], allLarge: true, fixed: true },
    { id: "pantry", name: "From the Farm & Pantry", blurb: "Farm-raised beef and eggs, spices and teas to cook with", ids: ["cookcattle", "spicetea"], noSmall: true },
    { id: "grades", name: "Restaurant Grades", blurb: "Health inspections at Kannapolis restaurants: the newest, and every place's latest grade", ids: ["inspections"], big: ["inspections"] },
    { id: "help", name: "Food Help", blurb: "Food pantries, free meals and food programs for anyone in need", ids: ["ccm", "food"], xl: ["ccm", "food"], last: true },
  ],
  // Shopping: fashion first, then the rest of downtown, then around the area.
  shopping: [
    { id: "fashion", name: "Fashion", blurb: "Three women's boutiques on West Avenue, and women's clothes and accessories at a mama & baby shop in Concord", ids: ["ellestique", "jems", "lennon", "sweetest"], noSmall: true },
    { id: "downtown", name: "Downtown Kannapolis", blurb: "Outdoor gear, books, collectibles, jewelry, cakes, spices and tea a few doors apart", ids: ["halfmoon", "cardiacs", "falls", "eatcakes", "spicetea", "editions", "bktea"], noSmall: true },
    { id: "around", name: "Around the Area", blurb: "In Midway, a market, a drive-thru and a candle studio; a family farm a short drive away; and a dry cleaner on Jackson Park Road since 1969", ids: ["provisions", "girlgrind", "surcee", "cookcattle", "dixie"], noSmall: true },
    { id: "pickers", name: "Kannapolis Antiquing", blurb: "A vintage mall on Main Street, and Kannapolis finds for sale on eBay", ids: ["marketplace", "pickers"], big: ["marketplace", "pickers"], allLarge: true, fixed: true },
    { id: "merch", name: "Local Merch", blurb: "Shirts, hats and cups from Old Armor Beer Company and K-Town Connection, the Kannapolis brewery and podcast", ids: ["oldarmormerch", "ktownmerch"], big: ["oldarmormerch", "ktownmerch"], allLarge: true, fixed: true },
  ],
  // Transportation: from your own street outward, to the next town and the next state.
  transportation: [
    { id: "driving", name: "Driving", blurb: "Crashes and roadwork, gas prices and who keeps up the roads", ids: ["parade-roads", "incidents", "gas", "roads"] },
    { id: "dmv", name: "The DMV", blurb: "The Kannapolis tag office and the Concord license office: hours, holiday closings and the shortest waits", ids: ["dmv"], big: ["dmv"] }, // NCDMV (Dec. 27, 2026)
    { id: "learn", name: "Learning to Drive", blurb: "Driver ed, lessons and road tests in Concord, and North Carolina's steps to a license", ids: ["roadready"], big: ["roadready"] }, // Road Ready (Dec. 27, 2026)
    { id: "bus", name: "Buses & Shuttles", blurb: "Rider buses, door-to-door rides and the Downtown shuttle", ids: ["rider", "paratransit", "shuttle"] },
    { id: "far", name: "Trains & Planes", blurb: "Amtrak from Kannapolis and flights from Concord", ids: ["train", "flights"], big: ["flights"] },
    { id: "commuting", name: "Commuting", blurb: "Where Kannapolis residents work, and where its workers come from", ids: ["commuting"], big: ["commuting"] },
  ],
};

/** Jobs' story, built from the employers in jobs.json: one chapter per kind of employer, in this order. The
 *  KANDEX (the area's publicly traded employers) closes the tab in a chapter of its own, extra-large (Dec. 2, 2026). School Bus Drivers stays pinned top-right. */
const JOB_CHAPTERS = [
  { id: "market", name: "Job Market", blurb: "Kannapolis unemployment, month by month, from the Bureau of Labor Statistics", sectors: [], extra: ["unemployment"], big: ["unemployment"] },
  { id: "public", name: "Public Service", blurb: "City, county and federal government", sectors: ["government"] },
  { id: "schools", name: "Schools", blurb: "Teachers, staff and drivers in three districts", sectors: ["schools"] },
  { id: "health", name: "Health Care", blurb: "Hospitals, public health and behavioral care", sectors: ["health"] },
  { id: "colleges", name: "Colleges & Universities", blurb: "Community college and the UNC System", sectors: ["colleges"] },
  { id: "industry", name: "Industry", blurb: "Plants, warehouses and construction", sectors: ["manufacturing", "distribution", "construction"] }, // construction: Wayne Brothers (Dec. 9, 2026)
  { id: "retail", name: "Retail & More", blurb: "Stores, the Speedway and more", sectors: ["retail", "sports", "other"] },
  { id: "kandex", name: "KANDEX", blurb: "The Kannapolis-Area Index: how ten companies with a big presence here are doing on the stock market", sectors: [], extra: ["stocks"], xl: ["stocks"], big: ["stocks"], phoneTall: true, last: true },
];
export function jobsStory(jobs) {
  const emps = jobs?.employers || [];
  return JOB_CHAPTERS.map(({ sectors, extra = [], ...c }) => ({ ...c, ids: [...emps.filter((e) => sectors.includes(e.sector)).map((e) => `job-${e.slug}`), ...extra, ...(c.id === "schools" ? ["school-bus"] : [])] }));
}

/** What "Right now" says on a quiet moment, for a tab that has something better than "Nothing out of the ordinary":
 *  on Shopping and Food & Drink, a dinner idea from Cook Cattle Farm's store (an in-stock meat from its featured list, a new one
 *  each day). { text, opens } or null. */
export function quiet(D, tab, now = new Date()) {
  if (tab !== "shopping" && tab !== "food") return null;
  const farm = D.cookcattle;
  const dinner = (farm?.arrivals || []).filter((a) => !a.sold_out && /beef|steak|roast|brisket|rib|chicken|pork|bacon|lamb|chop|sausage|chorizo|stew|kabob/i.test(a.name)
    && !/heart|liver|tongue|tallow|marrow|bone broth|jerky|sticks/i.test(a.name)).slice(0, 12);
  if (!dinner.length) return null;
  const day = Math.floor((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(now.getFullYear(), 0, 0)) / 864e5);
  // "Ground Beef 1lb" -> "Ground Beef", "Chicken WHOLE" -> "Whole chicken", "Barnhardt Farms Ground Lamb" -> "Ground Lamb"
  const tidy = (n) => n.replace(/\s*\d+(\.\d+)?\s*lbs?\.?$/i, "").replace(/^[A-Z][\w']+ Farms? /, "")
    .replace(/^(\w+) WHOLE$/i, (_, w) => `Whole ${w.toLowerCase()}`).replace(/\b[A-Z]{3,}\b/g, (w) => w[0] + w.slice(1).toLowerCase()).trim();
  return { text: `${tidy(dinner[day % dinner.length].name)} from Cook Cattle Farm is what's for dinner`, opens: "cookcattle" };
}

/** Home's countdown strip (Dec. 7, 2026): the next dated things, soonest first, each opening its widget.
 *  Only dates the widgets already carry (the parade, a film opening at The Gem, a meteor shower's peak, the next
 *  Kannapolis City Schools break or holiday, the Cannon Ballers' home opener), plus Christmas and New Year's Day.
 *  [{ icon, label, date, opens? }], within the next 120 days. */
export function countdowns(D, now = new Date()) {
  const today = ymd(now), until = ymd(new Date(now.getTime() + 120 * 864e5)), out = [];
  const add = (icon, label, date, opens) => { if (date && date >= today && date <= until) out.push({ icon, label, date, opens }); };
  if (D.parade?.date) add("🎄", "Christmas Parade", D.parade.date, "parade");
  const film = (D.gem?.films || []).filter((f) => f.start > today && !/matinee/i.test(f.title)).sort((a, b) => a.start.localeCompare(b.start))[0];
  if (film) add("🎬", `${film.title} at The Gem`, film.start, "gem");
  const shower = (D.sky?.showers || []).find((x) => x.peak >= today);
  if (shower) add("☄️", `${shower.name} peak`, shower.peak, "sky");
  // the schools' own day for Christmas or New Year's reads oddly ("KCS New Year's"): the plain holiday counts down
  // instead, and the schools show their next other date (Dec. 26, 2026: "let's just have a generic new years count")
  const kcs = (D.kcs?.events || []).find((e) => e.date > today && /break|holiday|first|last/.test(e.kind) && !/-(12-25|01-01)$/.test(e.date));
  if (kcs) add("🏫", `KCS ${kcs.title.replace(/ Holiday$/, "")}`, kcs.date, "kcs");
  if (D.marlowe?.album?.date > today) add("🎸", "Kameron Marlowe's new album", D.marlowe.album.date, "marlowe"); // Dec. 14, 2026
  const opener = (D.baseball?.games || []).find((g) => g.home && g.date >= today);
  if (opener && !(D.baseball.games || []).some((g) => g.home && g.date < today && g.date >= `${today.slice(0, 4)}-01-01`)) add("⚾", "Cannon Ballers home opener", opener.date, "baseball");
  const y = +today.slice(0, 4);
  for (const [icon, label, md] of [["🎁", "Christmas", "12-25"], ["🎆", "New Year's Day", "01-01"]]) {
    const d = `${y}-${md}` >= today ? `${y}-${md}` : `${y + 1}-${md}`;
    add(icon, label, d, null);
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** { tileId: { score, reason } } for every widget with something timely. */
let DATA = null; // the day's data, for chapters that depend on it (`dated`, below); pulses() runs before Home is laid out
/** Spotlight (Dec. 28, 2026: "make sure health scores appear high on home today, because we just promoted it on
 *  facebook"): a widget shared somewhere on a given day scores 75 that day, so the site's own rule lifts it (70 and up:
 *  its cluster right under Today, its tile doubled). One line per day; past dates do nothing. Its reason, shown in
 *  Right now, says what's in the widget, never where or why it was shared (Dec. 28, 2026: "I don't necessarily want
 *  you telling everyone we've talked about this and done this"). */
const SPOTLIGHT = [
  { id: "inspections", date: "2026-12-28", reason: "Restaurant Grades: the latest health inspection scores" },
];
const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function pulses(D, now = new Date()) {
  DATA = D;
  const out = {};
  for (const [id, rule] of Object.entries(RULES)) {
    try { const r = rule(D, now); if (r?.score > 0 && r.reason) out[id] = r; } catch (e) { console.warn(`pulse ${id}`, e); }
  }
  // Employers: how much they're hiring, plus openings first seen in the last week (first_seen, from the weekly
  // harvest). New openings matter more than a big standing count. Eased to under 55 (Dec. 7, 2026: a big
  // hiring week scored past 120 and put Work & Money at the top of Home), keeping the employers' order among themselves.
  for (const e of D.jobs?.employers || []) {
    const n = e.jobs?.length || 0;
    const fresh = (e.jobs || []).filter((j) => j.first_seen && daysAgo(j.first_seen, now) <= 7).length;
    out[`job-${e.slug}`] = fresh
      ? { score: 30 + 25 * Math.tanh((10 * Math.log10(1 + n) + 14 * Math.log2(1 + fresh)) / 50), reason: `${fresh} new opening${fresh > 1 ? "s" : ""} at ${e.name} this week` }
      : { score: 10 + 12 * Math.log10(1 + n), reason: `${n} openings at ${e.name}` };
  }
  for (const sp of SPOTLIGHT) if (sp.date === dayKey(now) && !(out[sp.id]?.score >= 75)) out[sp.id] = { score: 75, reason: sp.reason };
  return out;
}
