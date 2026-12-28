#!/usr/bin/env python3
"""Texts the site's owner when something urgent happens in Kannapolis (Dec. 28, 2026: "how about adding twilio support
to send me a message when something very important is happening?"), through his own Twilio account, from his server
every 5 minutes (kdash-alerts.timer). Each event texts once: one plain line and the widget's share link, the same
link its Share button gives (Dec. 28, 2026: "just simple notifications containing the site's share links").

What texts, the same rules the site uses to put something above everything else:
  - a National Weather Service warning for the city center or the Rowan side of the city (the site's red emergency
    banner, site/js/emergency.js DANGER; watches, advisories and statements don't text). Any hour.
  - an NCDOT crash, or a full closure that isn't roadwork, happening now in the site's box around Kannapolis (Home's
    roadAlert, site/js/clusters.js), from the live site's data, which the deploy refreshes from DriveNC.
  - a newly listed missing child or AMBER alert from the national center, or a local news report naming a missing
    person (Kannapolis Missing, etl/build_missing.py).
  - a City Council agenda once the City posts it, only days before the meeting (Dec. 28, 2026: "I want a text when the
    council meeting's agenda is posted"), from the meetings the site reads from CivicClerk (etl/build_meetings.py).
  - breaking Kannapolis news: each new story in Local Headlines, the stories local newsrooms publish about Kannapolis
    (Dec. 28, 2026: "breaking kannapolis news"; etl/build_alerts.py), about four a week.
Roads, missing persons, agendas and news wait for 7 a.m. when they happen between 10 p.m. and 7 a.m. ("warnings any time"), and text
then only if still current; at most 6 of those a day. Weather warnings have no cap.

Needs ~/kdash/.secrets/twilio.env (chmod 600, never in the repository), written by the owner:
  TWILIO_ACCOUNT_SID=AC...        TWILIO_AUTH_TOKEN=...
  TWILIO_MESSAGING_SERVICE_SID=MG...   (the registered A2P campaign's messaging service)
  ALERT_TO=+1...                  (the phone that gets the texts)
Without it, nothing is sent and the log says so. State (what was sent) is kept in ~/kdash/alerts_state.json; the first
run only records what's already out there, so it doesn't text about old cases.

Setup, beside refresh_timer.py in ~/kdash: kdash-alerts.service and kdash-alerts.timer to /etc/systemd/system/;
sudo systemctl daemon-reload && sudo systemctl enable --now kdash-alerts.timer
Log: journalctl -u kdash-alerts. `--dry-run` prints what it would send; `--test` sends one test text.
"""
import base64
import datetime as dt
import json
import pathlib
import re
import sys
import urllib.parse
import urllib.request
from zoneinfo import ZoneInfo

HOME = pathlib.Path(__file__).resolve().parent
SECRETS = HOME / ".secrets" / "twilio.env"
STATE = HOME / "alerts_state.json"
SITE = "https://kannapolistalk.com"
UA = "KannapolisTalk/1.0 (+https://kannapolistalk.com)"  # the site's honest name, as everywhere
ET = ZoneInfo("America/New_York")
POINTS = [(35.4874, -80.6217), (35.535, -80.645)]  # city center (Cabarrus) and inside the city on the Rowan side (etl/build_weather.py)
DANGER = [  # site/js/emergency.js, most serious first
    "Child Abduction Emergency", "Evacuation Immediate", "Shelter In Place Warning", "Civil Danger Warning", "Civil Emergency Message",
    "Nuclear Power Plant Warning", "Radiological Hazard Warning", "Hazardous Materials Warning", "Law Enforcement Warning",
    "Local Area Emergency", "Blue Alert", "Tornado Warning", "Extreme Wind Warning", "Flash Flood Warning", "Severe Thunderstorm Warning",
    "Snow Squall Warning", "Hurricane Warning", "Tropical Storm Warning", "Ice Storm Warning", "Blizzard Warning", "Winter Storm Warning",
    "Flood Warning", "High Wind Warning", "Extreme Heat Warning", "Extreme Cold Warning", "Dust Storm Warning", "Earthquake Warning",
    "Fire Warning", "911 Telephone Outage"]
QUIET = (22, 7)      # 10 p.m. to 7 a.m.: only weather warnings text
DAILY_CAP = 6        # roads and missing persons, per day


def log(msg):
    print(msg, flush=True)


def get(url, accept="*/*"):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": accept})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode("utf-8")


def when(iso):
    """'3:45 PM', or 'Tue 3:45 PM' when it isn't today."""
    t = dt.datetime.fromisoformat(iso).astimezone(ET)
    s = t.strftime("%-I:%M %p")
    return s if t.date() == dt.datetime.now(ET).date() else f"{t.strftime('%a')} {s}"


def first_sentences(text, n=1, limit=160):
    text = re.sub(r"\s+", " ", (text or "").replace("\n", " ")).strip()
    parts = re.split(r"(?<=[.!?])\s+", text)
    out = " ".join(parts[:n])
    return out if len(out) <= limit else out[: limit - 1].rsplit(" ", 1)[0] + "…"


def weather_events():
    seen, out = set(), []
    for lat, lon in POINTS:
        data = json.loads(get(f"https://api.weather.gov/alerts/active?point={lat},{lon}", "application/geo+json"))
        for f in data.get("features", []):
            p = f["properties"]
            if p.get("id") in seen or p.get("event") not in DANGER or p.get("status", "Actual") != "Actual":
                continue
            seen.add(p.get("id"))
            until = p.get("ends") or p.get("expires")
            head = f"{p['event']} for Kannapolis" + (f" until {when(until)}" if until else "")
            out.append({"key": f"wx:{p.get('id')}", "kind": "weather", "rank": DANGER.index(p["event"]),
                        "text": f"{head}.\n{SITE}/weather/"})
    return sorted(out, key=lambda e: e["rank"])


def site_data():
    """The live site's data (its assets/data-*.js), refreshed by every deploy."""
    page = get(f"{SITE}/")
    m = re.search(r'src="(/assets/data-[a-z0-9]+\.js)"', page)
    if not m:
        raise RuntimeError("the site's data file wasn't found on its front page")
    js = get(SITE + m.group(1))
    return json.loads(js[js.index("{"): js.rindex("}") + 1])


def road_events(d, now):
    inc = d.get("incidents.json") or {}
    out = []
    for e in inc.get("events", []):
        on = (not e.get("start") or dt.datetime.fromisoformat(e["start"]) <= now) and (not e.get("end") or dt.datetime.fromisoformat(e["end"]) >= now)
        urgent = e.get("kind") == "incident" or (e.get("full_closure") and e.get("kind") != "roadwork")
        if not (on and urgent):
            continue
        what = "Crash" if e.get("kind") == "incident" else "Road closed"
        where = e.get("road") or "a road near Kannapolis"
        if e.get("direction") and e["direction"] != "Unknown":
            where += f" {e['direction']}"
        detail = first_sentences(e.get("description"), 1, 110).rstrip(".")
        # DriveNC's own sentence usually says it all ("Crash on I-85 South in Cabarrus County near Exit 58"); else ours
        head = detail if detail and (e.get("road") or "") in detail else f"{what} on {where}"
        out.append({"key": f"road:{e.get('id')}", "kind": "road", "text": f"{head}.\n{SITE}/incidents/"})
    return out


def missing_events(d):
    mp = d.get("missing.json") or {}
    out = []
    for c in (mp.get("alerts") or []) + (mp.get("children") or []):
        age = f", {c['age']}," if c.get("age") else ""
        out.append({"key": f"kid:{c.get('poster') or c.get('name')}", "kind": "missing",
                    "text": f"Missing: {c.get('name')}{age} from {c.get('town') or 'the Kannapolis area'}.\n{SITE}/missing/"})
    for n in mp.get("news") or []:
        if n.get("person"):
            out.append({"key": f"news:{n.get('title')}", "kind": "missing", "text": f"{n.get('title')}.\n{SITE}/missing/"})
    return out


def agenda_events(d, now):
    """A City Council meeting still ahead whose agenda the City has posted (the City posts it only days before). Just
    that, and the link (Dec. 28, 2026: "I just need a simple text saying it has been posted and a link to it")."""
    out = []
    for m in (d.get("meetings.json") or {}).get("meetings", []):
        if m.get("category") != "City Council" or m.get("canceled") or not m.get("agenda") or not m.get("start"):
            continue
        start = dt.datetime.fromisoformat(m["start"]).replace(tzinfo=ET)  # CivicClerk times are local
        if start < now:
            continue
        day = start.strftime("%A, %b. %-d")
        out.append({"key": f"agenda:{m.get('id')}", "kind": "agenda",
                    "text": f"City Council agenda posted for {day}.\n{SITE}/councilmeeting/"})
    return out


def news_events(d):
    """Each new Local Headlines story; one a missing-person text already covers isn't sent twice."""
    missing = {n.get("title") for n in (d.get("missing.json") or {}).get("news") or []}
    out = []
    for n in (d.get("alerts.json") or {}).get("stories", []):
        if not n.get("title") or n["title"] in missing:
            continue
        outlet = ((n.get("links") or [{}])[0]).get("outlet")
        out.append({"key": f"story:{n['title']}", "kind": "news",
                    "text": f"Kannapolis news: {n['title']}" + (f" ({outlet})" if outlet else "") + f".\n{SITE}/alerts/"})
    return out


def secrets():
    if not SECRETS.is_file():
        return None
    env = dict(line.split("=", 1) for line in SECRETS.read_text().splitlines() if "=" in line and not line.lstrip().startswith("#"))
    env = {k.strip(): v.strip().strip('"') for k, v in env.items()}
    need = ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_MESSAGING_SERVICE_SID", "ALERT_TO"]
    missing = [k for k in need if not env.get(k)]
    if missing:
        raise RuntimeError(f"{SECRETS} is missing {', '.join(missing)}")
    return env


def send(env, body):
    sid = env["TWILIO_ACCOUNT_SID"]
    data = urllib.parse.urlencode({"To": env["ALERT_TO"], "MessagingServiceSid": env["TWILIO_MESSAGING_SERVICE_SID"], "Body": body}).encode()
    req = urllib.request.Request(f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json", data=data, method="POST",
                                 headers={"User-Agent": UA, "Authorization": "Basic " + base64.b64encode(f"{sid}:{env['TWILIO_AUTH_TOKEN']}".encode()).decode()})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode()).get("sid")


def main():
    dry, test = "--dry-run" in sys.argv, "--test" in sys.argv
    env = secrets()
    if test:
        if not env:
            sys.exit(f"no {SECRETS}: nothing sent")
        log(f"test text sent: {send(env, 'Kannapolis Talk alerts are set up. You will get a text like this when something urgent happens.')}")
        return
    now_utc = dt.datetime.now(dt.timezone.utc)
    now = now_utc.astimezone(ET)
    state = json.loads(STATE.read_text()) if STATE.is_file() else {}
    sent = state.setdefault("sent", {})
    seeded = set(state.setdefault("seeded", ["road", "missing", "agenda"] if sent else []))
    day = now.date().isoformat()
    count = state.setdefault("count", {}).get(day, 0)

    events, problems = [], []
    for name, fn in (("weather", weather_events), ("site", None)):
        try:
            if name == "weather":
                events += fn()
            else:
                d = site_data()
                events += road_events(d, now_utc) + missing_events(d) + agenda_events(d, now) + news_events(d)
        except Exception as e:  # one source down doesn't stop the others
            problems.append(f"{name}: {e}")
    for p in problems:
        log(f"couldn't read {p}")

    quiet = now.hour >= QUIET[0] or now.hour < QUIET[1]
    for e in events:
        if e["key"] in sent:
            continue
        if e["kind"] != "weather" and e["kind"] not in seeded:  # a kind's first run: what's already listed isn't news
            sent[e["key"]] = now.isoformat()
            log(f"already out there, not texted: {e['key']}")
            continue
        if e["kind"] != "weather":
            if quiet:
                log(f"waiting for 7 a.m.: {e['key']}")
                continue
            if count >= DAILY_CAP:
                log(f"today's cap reached, not texted: {e['key']}")
                continue
        body = e["text"]
        if dry or not env:  # not recorded as sent, so it texts once the keys are there, if it's still current
            log(("DRY RUN" if dry else f"no {SECRETS.name}, not sent") + f":\n{body}\n")
            continue
        else:
            try:
                log(f"texted {e['key']}: {send(env, body)}")
            except Exception as err:
                log(f"couldn't text {e['key']}: {err}")
                continue
        sent[e["key"]] = now.isoformat()
        if e["kind"] != "weather":
            count += 1
    if not dry:
        seeded |= {e["kind"] for e in events if e["kind"] != "weather"} | ({"road", "missing", "agenda", "news"} if not problems else set())
    state["seeded"] = sorted(seeded)
    state["count"] = {day: count}
    cutoff = (now - dt.timedelta(days=60)).isoformat()  # forget after 60 days, so the file stays small
    state["sent"] = {k: v for k, v in sent.items() if v >= cutoff}
    if not dry:
        STATE.write_text(json.dumps(state, indent=1))


if __name__ == "__main__":
    main()
