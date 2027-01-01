"""The News tab's front page: one list of stories from every news widget, with the same story from several
newsrooms merged into one (its sources all credited).

Reads the other steps' output (compass.json, alerts.json, news.json), so it runs after them. Merging uses
build_alerts' headline matching. Each story keeps who published it, its first source's headline, summary and
picture, and simple facts the page ranks by (site/js/sections/frontpage.js): dates, how many newsrooms, original
reporting, how much it's about Kannapolis (`here`, `elsewhere`), whether it's about a government that serves it (`civic`), a picture, a column, a topic. No story text is written here: headlines and summaries
are the newsrooms' own.
"""
from __future__ import annotations

import json
import re

import datetime as dt

from build_alerts import same_story, words
from common import OUT, log, write_json, MANUAL

TOPICS = [  # first match wins; the page shows it as the story's section label
    ("Public Safety", r"\b(police|deput\w*|sheriff|stabb\w*|shoot\w*|shot|fire marshal|firefight\w*|house fire|fire\b|crash\w*|wanted|suspect|arrest\w*|killed|dies|death)"),
    ("Schools", r"\b(school\w*|student\w*|principal|teacher\w*|elementary|high school|tutor\w*)"),  # before City Hall: a school bond or school board election is Schools (Dec. 10, 2026)
    # before City Hall: county commissioners are the County, not City Hall (Dec. 13, 2026: "it's about County")
    ("County", r"\b(commissioners|county commission\w*|board of commissioners|county manager|county government|"
               r"(Cabarrus|Rowan) County\b[^.]{0,40}\b(board|director|manager|department|elections?))"),
    ("City Hall", r"\b(council|mayor|city manager|rezoning|zoning|bond|referendum|commission\w*|election|budget|attorney|ordinance|director|retire\w*|promot\w*)"),
    ("Business", r"\b(industrial|business\w*|restaurant\w*|opens|acquir\w*|pays \$|investment|company|bakery|burrito\w*|store)"),
    ("Holidays", r"\b(christmas|holiday\w*|parade|lights|tree lighting|thanksgiving)"),
    ("Getting Around", r"\b(road\w*|highway|bridge|traffic|ncdot|transit|close\w* overnight)"),
    ("Community", r"\b(honor\w*|celebrat\w*|foundation|nonprofit\w*|award\w*|volunteer\w*|choir|church|veteran\w*|long leaf)"),
]
SERVICE = re.compile(r"\b(closed|closure|closing|delay\w*|holiday schedule|boil|outage|water|road|street|trash|recycling|weather)\b", re.I)
COLUMN = re.compile(r"^(Friday Five)\b", re.I)
# How much a story is about Kannapolis (Dec. 5, 2026: the News tab more Kannapolis-centric): 2 = in its headline or
# summary (and every City release and every story the Google Alert picked, which needs Kannapolis in the headline or
# dateline), 1 = named in the story, 0 = not named. `elsewhere`: its headline names another town and not Kannapolis.
KANNAPOLIS = re.compile(r"\bKannapolis\b|\bK-Town\b", re.I)
TOWNS = re.compile(r"\b(Concord|Harrisburg|Salisbury|Mount Pleasant|Mt\. Pleasant|Midland|China Grove|Landis|Locust|Charlotte|"
                   r"Huntersville|Mooresville|Cornelius|Davidson|Rowan|Stanly|Iredell|Mecklenburg)\b")


# The governments that serve Kannapolis residents (Dec. 9, 2026: "The swearing in of new Cabarrus County officials is
# also important"): Cabarrus and Rowan counties and the three school boards. Their stories are local news here even
# without the word Kannapolis. `civic`: 2 = one of them, and a change in who leads it (sworn in, takes office, elected
# chair, appointed, named, retires, resigns; not farewells); 1 = one of them otherwise; 0 = neither. The City's own leadership news
# (Winecoff, Dec. 9) counts too.
GOVERNS = re.compile(r"\b(county commission\w*|board of commissioners|commissioners?|county government|"
                     r"school board|board of education|Kannapolis City Schools|Cabarrus County Schools|Rowan-Salisbury Schools|"
                     r"superintendent|county manager|city manager|city council)\b", re.I)
LEADERSHIP = re.compile(r"\b(sworn in|swear\w* in|take\w* office|took office|elect\w* (as )?(chair|vice chair|mayor)|"
                        r"(new|incoming) (members?|commissioners?|chair|manager|superintendent|director)|"
                        r"appoint\w*|named|names new|retir\w*|resign\w*|steps? down)\b", re.I)  # who comes in; a farewell is civic 1


# An event a story announces (Dec. 5, 2026: a past event must never lead): the latest date in its headline or
# summary that was still ahead when it was published. Weekdays ("moved to Saturday") count only with a word that looks
# ahead (will, moved to, this weekend, tonight...), so a report of something that happened "Saturday" isn't an event.
MONTH_NUM = {m: i for i, m in enumerate(["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], 1)}
DATED = re.compile(r"\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.? (\d{1,2})\b")
WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
AHEAD = re.compile(r"\b(will|moved to|postponed|rescheduled|this (?:week|weekend|saturday|sunday|friday)|tonight|upcoming|join|ahead of|returns?)\b", re.I)


def event_date(text: str, published: str) -> str | None:
    import datetime as dt
    pub = dt.date.fromisoformat(published)
    found = []
    for m in DATED.finditer(text):
        mon = MONTH_NUM[m.group(1)[:3].lower()]
        try:
            d = dt.date(pub.year, mon, int(m.group(2)))
        except ValueError:
            continue
        if d < pub - dt.timedelta(days=60):  # "Jan. 3" in a December story: next year
            d = d.replace(year=pub.year + 1)
        if d >= pub:
            found.append(d)
    if AHEAD.search(text):
        if re.search(r"\btonight\b|\btoday\b", text, re.I):
            found.append(pub)
        if re.search(r"\bthis weekend\b", text, re.I):  # through that Sunday
            found.append(pub + dt.timedelta(days=(6 - pub.weekday()) % 7))
        for w in re.findall(r"\b(" + "|".join(WEEKDAYS) + r")\b", text, re.I):
            found.append(pub + dt.timedelta(days=(WEEKDAYS.index(w.lower()) - pub.weekday()) % 7))
    return max(found).isoformat() if found else None


# A search that has ended (Dec. 6, 2026: "I'd rather not see the search story if the person has been captured"):
# a story about searching for someone is superseded by a later one (within 14 days) reporting the arrest or the find,
# for the same crime in the same town. Each story's headlines from every outlet count.
SEARCHING = re.compile(r"\b(search\w*|wanted|manhunt|at large|on the run|sought|looking for|missing|armed and dangerous)\b", re.I)
RESOLVED = re.compile(r"\b(arrest\w*|captur\w*|in custody|caught|turn\w* (?:him|her)self in|surrender\w*|found|located)\b", re.I)
CRIMES = {"stab": r"stab\w*", "shoot": r"shoot\w*|shot|gunfire", "rob": r"robb\w*", "kill": r"kill\w*|murder\w*|homicide",
          "assault": r"assault\w*", "carjack": r"carjack\w*", "kidnap": r"kidnap\w*|abduct\w*", "burglary": r"burglar\w*|break-in",
          "missing": r"missing"}


def heads(s: dict) -> str:
    return " ".join([s["title"], *(x.get("title", "") for x in s["links"])])


def superseded(stories: list[dict]) -> None:
    import datetime as dt
    for a in stories:
        ha = heads(a)
        if not SEARCHING.search(ha) or RESOLVED.search(a["title"]):
            continue
        crimes = {k for k, pat in CRIMES.items() if re.search(pat, ha, re.I)}
        towns = {w.lower() for w in re.findall(r"\b(Kannapolis|Concord|Salisbury|China Grove|Landis|Harrisburg|Rowan|Cabarrus)\b", ha)}
        if not crimes or not towns:
            continue
        for b in stories:
            if b is a or not (a["date"] <= b["date"] <= (dt.date.fromisoformat(a["date"]) + dt.timedelta(days=14)).isoformat()):
                continue
            hb = heads(b)
            if RESOLVED.search(hb) and crimes & {k for k, pat in CRIMES.items() if re.search(pat, hb, re.I)} \
                    and towns & {w.lower() for w in re.findall(r"\b(Kannapolis|Concord|Salisbury|China Grove|Landis|Harrisburg|Rowan|Cabarrus)\b", hb)}:
                a["superseded_by"] = b["id"]
                log(f"frontpage: '{a['title']}' is superseded by '{b['title']}'")
                break


def alike(a: str | None, b: str) -> bool:
    """The same photo from two newsrooms (Kenneth Geathers Sr.'s portrait, in two crops and sizes): a difference hash of
    each, compared. Either missing or unreadable counts as alike, so no second picture is shown."""
    if not a or a == b:
        return True
    try:
        from PIL import Image
        def dhash(p):
            im = Image.open(OUT / p).convert("L").resize((9, 8))
            px = list(im.tobytes())
            return [px[r * 9 + c] > px[r * 9 + c + 1] for r in range(8) for c in range(8)]
        if sum(x != y for x, y in zip(dhash(a), dhash(b))) <= 12:  # of 64 bits
            return True
        return inset(a, b) or inset(b, a)
    except Exception:  # noqa: BLE001
        return True


def inset(small: str, big: str) -> bool:
    """One photo framed inside another (Queen City News sets the City's portrait of Kirk Beard on its own branded
    background): the small picture, at 40-100% of the big one's height, slid across it; a normalized correlation of
    0.8 or more anywhere counts as the same photo (that portrait scores 0.93; two different photos of one event, 0.61)."""
    import numpy as np
    from PIL import Image
    def gray(p, h):
        im = Image.open(OUT / p).convert("L")
        return np.asarray(im.resize((max(1, round(im.width * h / im.height)), h)), dtype=float)
    def norm(m):
        return (m - m.mean()) / (m.std() + 1e-6)
    B = gray(big, 64)
    for h in range(26, 65, 3):
        S = gray(small, h)
        if S.shape[1] > B.shape[1]:
            continue
        s, (sh, sw) = norm(S), S.shape
        for y in range(0, B.shape[0] - sh + 1, 2):
            for x in range(0, B.shape[1] - sw + 1, 2):
                if (s * norm(B[y:y + sh, x:x + sw])).mean() >= 0.8:
                    return True
    return False


def topic(text: str) -> str | None:
    return next((name for name, pat in TOPICS if re.search(pat, text, re.I)), None)


def main() -> None:
    def load(name):
        p = OUT / name
        return json.loads(p.read_text()) if p.exists() else {}
    compass, alerts, city = load("compass.json"), load("alerts.json"), load("news.json")
    stories: list[dict] = []

    def follow_up(s: dict, item: dict, sources: list[dict]) -> bool:
        """A newsroom's next story on news it already told, within three days, with nearly the same headline (Dec. 31,
        2026: "concat" WCNC's "Juvenile suspected of intentionally setting Kannapolis house on fire" with "Kannapolis
        house fire determined to be intentionally set"): four or more words in common, and most of the shorter
        headline's. same_story keeps an outlet's second page apart; a lighter overlap is a new development."""
        if item["kinds"] != ["press"] or not {x["outlet"] for x in s["links"]} & {x["outlet"] for x in sources}:
            return False  # newsrooms' stories only (the City's releases each stand alone)
        if min(abs((dt.date.fromisoformat(s[k]) - dt.date.fromisoformat(item["date"])).days) for k in ("date", "updated")) > 3:
            return False
        wh = words(item["title"])
        for t in [s["title"], *(x.get("title", "") for x in s["links"])]:
            wt = words(t)
            n = len(wt & wh)
            if wt and wh and n >= 4 and n / min(len(wt), len(wh)) >= 0.6:
                return True
        return False

    def add(item: dict, sources: list[dict]) -> None:
        match = next((s for s in stories if same_story(s, {**item, "links": sources})), None)
        if not match:
            match = next((s for s in stories if follow_up(s, item, sources)), None)
            if match:
                # the latest development leads: its headline, linked to its own page, in place of that newsroom's earlier one
                newer = item["date"] > match["updated"]
                if newer:  # its newsroom's earlier page gives way to the newer one
                    out = {x["outlet"] for x in sources}
                    match["links"] = sources + [x for x in match["links"] if x["outlet"] not in out]
                else:  # an earlier story: its other newsrooms join, the newer page stays
                    have = {x["outlet"] for x in match["links"]}
                    match["links"] += [x for x in sources if x["outlet"] not in have]
                if newer:
                    match["title"] = item["title"]
                    match["dek"] = item["dek"] or match["dek"]
                match["date"] = min(match["date"], item["date"])
                match["updated"] = max(match["updated"], item["date"])
                match["kinds"] = sorted(set(match["kinds"]) | set(item["kinds"]))
                if not match.get("image") and item.get("image"):
                    match.update(image=item["image"], focus=item.get("focus"), image_from=item.get("image_from") or sources[0]["outlet"])
                log(f"frontpage: '{item['title']}' and '{match['title']}' told as one story (a newsroom's follow-up)")
                return
        if match:
            have = {x["outlet"] for x in match["links"]}
            match["links"] += [x for x in sources if x["outlet"] not in have]
            match["date"] = min(match["date"], item["date"])
            match["updated"] = max(match["updated"], item["date"])
            match["kinds"] = sorted(set(match["kinds"]) | set(item["kinds"]))
            match["service"] = match["service"] or item["service"]
            match["dek"] = match["dek"] or item["dek"]
            if not match.get("image") and item.get("image"):
                match.update(image=item["image"], focus=item.get("focus"), image_from=item.get("image_from") or sources[0]["outlet"])
            elif item.get("image") and not match.get("image2") and not alike(match.get("image"), item["image"]):
                # another newsroom's picture of the same story: shown beside the first, linked to its own story (Dec. 15,
                # 2026: the Compass's story of two appointments pictured Tracy Winecoff, the Salisbury Post's Betsy Barnette)
                match.update(image2=item["image"], focus2=item.get("focus"), image2_url=sources[0]["url"], image2_from=item.get("image_from") or sources[0]["outlet"])
            return
        if item.get("image") and not item.get("image_from"):  # each picture's newsroom, credited under it (Dec. 30, 2026)
            item = {**item, "image_from": sources[0]["outlet"]}
        stories.append({**item, "links": sources, "updated": item["date"]})

    # Original reporting first: its headline, summary, picture and byline lead a merged story.
    for p in compass.get("posts", []):
        add({"title": p["title"], "date": p["date"], "dek": p.get("subtitle") or "", "image": p.get("image"), "focus": p.get("focus"), "byline": p.get("byline"),
             "kinds": ["reporting"], "kannapolis": bool(p.get("kannapolis")), "column": p.get("column") or bool(COLUMN.match(p["title"])), "service": False},
            [{"outlet": compass.get("name", "The Cabarrus Compass"), "url": p["url"], "title": p["title"], "widget": "compass"}])
    for s in alerts.get("stories", []):
        add({"title": s["title"], "date": s["date"], "dek": s.get("excerpt") or "", "image": s.get("image"), "focus": s.get("focus"), "image_from": s.get("image_from"), "byline": None,
             "kinds": ["press"], "kannapolis": True, "column": False, "service": False},
            [{**l, "widget": "alerts"} for l in s["links"]])
    for n in city.get("items", []):
        add({"title": n["title"], "date": n["date"], "dek": n.get("snippet") or "", "image": None, "byline": None,
             "kinds": ["city"], "kannapolis": True, "column": False, "service": bool(SERVICE.search(n["title"]))},
            [{"outlet": "City of Kannapolis", "url": n["url"], "title": n["title"], "widget": "news"}])
    for i, s in enumerate(stories):
        s["id"] = f"s{i}"
        named = s["kannapolis"] or any(KANNAPOLIS.search(x.get("title", "")) for x in s["links"])
        s["here"] = 2 if KANNAPOLIS.search(f"{s['title']} {s['dek']}") or set(s["kinds"]) & {"press", "city"} else 1 if named else 0
        s["elsewhere"] = bool(TOWNS.search(s["title"])) and not KANNAPOLIS.search(s["title"])
        text = f"{s['title']} {s['dek'][:300]}"
        gov = GOVERNS.search(text) and not (s["elsewhere"] and not re.search(r"\b(Cabarrus|Rowan)\b", s["title"]))
        honor = re.search(r"\b(of the year|award\w*|honor\w*|hall of fame)\b", s["title"], re.I)  # "named Principal of the Year": an honor
        s["civic"] = (2 if LEADERSHIP.search(text) and not honor else 1) if gov else 0  # another town's council isn't ours
        ev = None if s["column"] else event_date(f"{s['title']} {s['dek'][:300]}", s["date"])  # "Friday Five" isn't an event
        if ev:
            s["event_date"] = ev
        # the headline's own topic first; the summary only when the headline names none ("names new assistant city
        # manager" is City Hall, though its summary mentions the fire chief; Dec. 9, 2026)
        s["topic"] = topic(s["title"]) or topic(f"{s['title']} {s['dek'][:160]}")
    superseded(stories)
    # Pinned stories (data/manual/frontpage_pins.json; Dec. 15, 2026): marked, and brought back from the pin's own
    # copy if their source no longer lists them, so they stay on the front page until the owner unpins them
    pf = MANUAL / "frontpage_pins.json"
    for pin in (json.loads(pf.read_text()).get("pins", []) if pf.exists() else []):
        s = next((s for s in stories if any(x["url"] == pin["url"] for x in s["links"])), None)
        if not s:
            s = {"title": pin["title"], "date": pin["date"], "dek": "", "image": None, "byline": None, "kinds": ["press"], "kannapolis": True,
                 "column": False, "service": False, "links": [{"outlet": pin["outlet"], "url": pin["url"], "title": pin["title"], "widget": "alerts"}],
                 "updated": pin["date"], "id": f"pin{len(stories)}", "here": 2, "elsewhere": False, "civic": 0, "topic": None}
            stories.append(s)
        s["pinned"] = pin.get("pinned") or True
    stories.sort(key=lambda s: s["updated"], reverse=True)
    merged = sum(len(s["links"]) > 1 for s in stories)
    log(f"frontpage: {len(stories)} stories ({merged} told by more than one newsroom)")
    write_json("frontpage.json", {"stories": stories})


if __name__ == "__main__":
    main()
