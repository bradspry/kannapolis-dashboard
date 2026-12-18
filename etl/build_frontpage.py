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

from build_alerts import edition_key, same_story
from common import OUT, log, write_json, MANUAL

TOPICS = [  # first match wins; the page shows it as the story's section label
    ("Public Safety", r"\b(police|deput\w*|sheriff|stabb\w*|shoot\w*|shot|fire marshal|firefight\w*|house fire|fire\b|crash\w*|wanted|suspect|arrest\w*|killed|dies|death)"),
    ("Schools", r"\b(school\w*|student\w*|principal|teacher\w*|elementary|high school|tutor\w*)"),  # before City Hall: a school bond or school board election is Schools (Brad, Dec. 10, 2026)
    # before City Hall: county commissioners are the County, not City Hall (Brad, Dec. 13, 2026: "it's about County")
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
# How much a story is about Kannapolis (Brad, Dec. 5, 2026: the News tab more Kannapolis-centric): 2 = in its headline or
# summary (and every City release and every story the Google Alert picked, which needs Kannapolis in the headline or
# dateline), 1 = named in the story, 0 = not named. `elsewhere`: its headline names another town and not Kannapolis.
KANNAPOLIS = re.compile(r"\bKannapolis\b|\bK-Town\b", re.I)
TOWNS = re.compile(r"\b(Concord|Harrisburg|Salisbury|Mount Pleasant|Mt\. Pleasant|Midland|China Grove|Landis|Locust|Charlotte|"
                   r"Huntersville|Mooresville|Cornelius|Davidson|Rowan|Stanly|Iredell|Mecklenburg)\b")


# The governments that serve Kannapolis residents (Brad, Dec. 9, 2026: "The swearing in of new Cabarrus County officials is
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


# An event a story announces (Brad, Dec. 5, 2026: a past event must never lead): the latest date in its headline or
# summary that was still ahead when it was published. Weekdays ("moved to Saturday") count only with a word that looks
# ahead (will, moved to, this weekend, tonight...), so a report of something that happened "Saturday" isn't an event.
MONTH_NUM = {m: i for i, m in enumerate(["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], 1)}
DATED = re.compile(r"\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+(\d{1,2})\b(?:(?:,\s*|\s+)(\d{4})\b)?")
WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
WEEKDAY = re.compile(r"\b(" + "|".join(WEEKDAYS) + r")\b", re.I)
AHEAD = re.compile(r"\b(will|moved to|postponed|rescheduled|this (?:week|weekend|saturday|sunday|friday)|tonight|upcoming|join|ahead of|returns?)\b", re.I)


# Narrow retrospective cue. A completed civic action attached to the date
# is not evidence of a repeat next year, even if another sentence looks ahead.
CIVIC_PAST = (r"\b(?:city(?: council)?|county|school board|board|council|committee|commission(?:ers?)?|officials?|voters?)"
              r"(?:\s+(?:had|has|have))?"
              r"(?:\s+(?:[a-z]+ly|already|also|just|then)){0,2}\s+(?:met|voted|approved|adopted|rejected|decided)\b")


# Only inspect a continuation attached to this date. In particular, a
# festival that "will return" in the next sentence says nothing about a vote.
AT_TIME = re.compile(r"\s*,?\s*at\s+\d{1,2}(?::\d{2})?(?:\s*[ap]\.?m\.?)?(?=\s|[,.;!?]|$),?\s*", re.I)
PREVIOUS = re.compile(r"\s*[.;,]?\s*(?:the\s+)?(?:previous|prior|last|original)\s+(?:public\s+)?"
                      r"(?:meeting|hearing|session|event|vote)\s+(?:was|had been)\s+(?:held\s+)?then\b", re.I)
CHOICE = re.compile(r"\s+(?:as|(?:would|will)\s+be)\s+(?:the\s+)?(?:date|day|start|deadline)\b", re.I)
PAST_CHOICE = re.compile(r"\s+(?:for|of)\s+(?:(?:a|an|its|our|the)\s+)?(?:last|previous|prior|past)\b", re.I)
FOR_EVENT = re.compile(
    r"\s+(?:for|of)\s+(?:(?:a|an|the|its|our)\s+)?(?:(?:upcoming|next)\s+)?"
    r"(?:(?:special|regular|public)\s+){0,2}(?P<event>hearing|meeting|session|event)\b", re.I)
EVENT_MODS = r"(?:(?:special|regular|public|budget|planning|zoning|city|county|school|town|council|board)\s+){0,4}"
EVENT_NAME = r"(?:meeting|hearing|session|event)"
DATED_EVENT = re.compile(r"\s*(?:['’]s\s+)?" + EVENT_MODS + r"(" + EVENT_NAME + r")\b", re.I)
BEFORE_DATE = re.compile(r"\b(?:(" + EVENT_NAME + r")\s+(?:(?:scheduled|set|planned)\s+)?(?:(?:for|on)\s+)?"
                         r"|meets?\s+(?:on\s+)?)$", re.I)
CANCELED_BEFORE = re.compile(r"\b(?:canceled|cancelled|cancels|called off|calls off)\s+"
                             r"(?:(?:the|a|our|their|its)\s+)?" + EVENT_MODS + r"$", re.I)
# A completion or withdrawal must belong to this event, not to some
# unrelated proposal, workshop, or different event in the story.
FINISHED = re.compile(
    r"\s*(?P<stop>[.;])?,?\s*(?:(?:but|though|and|although)\s+)?"
    r"(?:(?P<reference>which|that|it|the " + EVENT_MODS + r"(?P<subject>" + EVENT_NAME + r"))\s+)?"
    r"(?:(?:the\s+)?(?:(?:city|county|town|school|planning|parks|and|zoning)\s+){0,4}"
    r"(?:city|county|board|council|committee|commission(?:ers)?|officials?|organizers?)\s+)?"
    r"(?:(?:(?:is|are|was|were|had|has|been|already|later|previously|subsequently|since|then|now)\s+){0,5}"
    r"(?:cancelled|canceled|called off|took place|taken place)|"
    r"(?:(?:was|had|has|been|previously|already)\s+){1,4}held|held\s+(?:earlier|previously|last))\b", re.I)
# Only the immediate continuation can explicitly schedule something for
# the chosen date. "The festival will return." alone is not a reference.
SCHEDULED_THEN = re.compile(
    r"\s*[.;!?]\s*(?:(?:a|an|the|its|our)\s+)?(?P<future>(?:next|upcoming)\s+)?"
    r"(?:(?:special|public|regular)\s+){0,2}"
    r"(?:(?:city|school|planning|parks|and|zoning)\s+){0,4}"
    r"(?P<event>meeting|hearing|event|session|council|board|committee|commission|it)\s+"
    r"(?:(?:is|has been|(?P<past>was))\s+(?:scheduled|set|planned)\s+for|will\s+(?:be held|meet|take place|begin|start))"
    r"\s+(?:then|(?:on\s+)?that\s+(?:date|day))\b", re.I)


def reinstated(tail, event):
    """A later sentence must name this event and explicitly restore this date."""
    restore = re.match(
        r"\s*(?:,?\s*(?:but|and)|[.;]\s*(?:it|the (?P<subject>" + EVENT_NAME + r")))\s+"
        r"(?:(?:has|was|is|now|since|been)\s+){0,5}"
        r"(?:reinstated|rescheduled)\s+for\s+(?:then|(?:that|the same) (?:date|day))\b", tail, re.I)
    return bool(restore and (restore["subject"] or event).lower() == event.lower())


def canceled_before(text):
    cancel = CANCELED_BEFORE.search(text)
    return cancel and not re.search(r"(?:\bnot|\bnever|n['’]t)\s+(?:\w+ly\s+)?$", text[:cancel.start()], re.I)


def event_finished(tail, event):
    """Only a cancellation referring to this event can veto its date."""
    done = FINISHED.match(tail)
    if not done:
        return False
    event = event.lower()
    if event in ("council", "board", "committee", "commission"):
        event = "meeting"
    if done["subject"] and done["subject"].lower() not in (event, "event"):
        return False
    # "... but later canceled the workshop" does not cancel the hearing.
    rest = tail[done.end():]
    obj = re.match(r"\s+(?:(?P<article>a|an|the|another|its)\s+" + EVENT_MODS + r"(?P<object>\w+)|it)\b", rest, re.I)
    if obj:
        if obj["article"] and (obj["article"].lower() != "the" or obj["object"].lower() not in (event, "event")):
            return False
        rest = rest[obj.end():]
    if done["stop"] and not (done["reference"] or obj):
        return False
    return not reinstated(rest, event)


def time_continues_clause(rest):
    """A predicate or subject and finite verb, not a modifier like 'sharp' or 'local time'."""
    if PREVIOUS.match(rest):
        return True
    # Proper names and capitalized subjects also introduce schedules.
    # Don't detach a bare date merely because an unrelated sentence follows.
    subject = r"(?:[a-z'-]+\s+){0,10}"
    if re.match(subject + r"(?:convenes?|meets?|votes?|reopens?|takes? place|"
                r"will (?:hold|meet|host|convene|reopen|take place)|can attend|"
                r"(?:is|remains|marks) the next)\b", rest, re.I):
        return True
    if re.match(subject + r"(?:meeting|hearing|event|session)\s+(?:begins?|starts?|opens?|ends?)\b", rest, re.I):
        return True
    if not rest or not rest[0].islower():
        return False  # e.g. "...at 6 p.m. Repairs will follow."
    return bool(re.match(r"(?:[a-z-]+\s+){0,4}(?:is|are|was|were|has|have|had|will|can|may|must|should|"
                         r"marks?|remains?|begins?|starts?|ends?|opens?|closes?|hosts?|held)\b", rest))


def reported_date(text, date, *, check_history=True) -> bool:
    """Check cancellations on any date. Infer old civic actions only for ambiguous dates."""
    before, after = text[:date.start()], text[date.end():]
    stamp = AT_TIME.match(after)
    tail = after[stamp.end():] if stamp else after
    if PREVIOUS.match(tail) or re.match(r"\s*(?:was|had been)\s+(?:the\s+)?(?:previous|prior|last|original)\b", tail, re.I):
        return check_history
    # Identify what the day belongs to on either side: "Dec. 21 hearing",
    # "hearing scheduled for Dec. 21" or "the board will meet Dec. 21".
    dated = DATED_EVENT.match(tail)
    if dated:
        follow = tail[dated.end():]
        if event_finished(follow, dated[1]) or (canceled_before(before) and not reinstated(follow, dated[1])):
            return True
    linked = BEFORE_DATE.search(before)
    if linked:
        event = linked[1] or "meeting"
        if event_finished(tail, event) or (canceled_before(before[:linked.start()]) and not reinstated(tail, event)):
            return True
    if re.search(r"\bheld\s+(?:(?:its|the|our)\s+)?(?:last|prior|previous)\s+(?:(?:public|regular|special)\s+){0,2}"
                 r"(?:meeting|hearing|session|event)\s+on\s+$", before, re.I):
        return check_history
    # "approved on May 16" dates the vote. "approved May 16 for a
    # hearing" chooses a date; don't renew one explicitly described as past.
    if re.search(r"\b(?:approved|decided)\s+$", before, re.I):
        # "at 6 p.m., as the date" and "as the date" are the same choice.
        choice = " " + tail if stamp else after
        selected = CHOICE.match(choice)
        if selected:
            choice = choice[selected.end():]
            scheduled = SCHEDULED_THEN.match(choice)
            if scheduled:
                # "The next hearing was scheduled" dates the scheduling,
                # not the hearing. Past tense alone gives no future cue.
                if check_history and scheduled["past"] and not scheduled["future"]:
                    return True
                return event_finished(choice[scheduled.end():], scheduled["event"])
            if re.match(r"\s*(?:[.;!?]|$)", choice) or PREVIOUS.match(choice):
                return check_history
        if PAST_CHOICE.match(choice):
            return check_history
        event = FOR_EVENT.match(choice)
        if event:
            return event_finished(choice[event.end():], event["event"])
        if selected or re.match(r"\s+for\s+(?:(?:a|an|the|its|our)\s+)?(?:upcoming|next)\b", choice, re.I):
            return False
    if not check_history:
        return False
    # In "May 16, the commission had decided, will be ...", the
    # parenthesis isn't reporting the day the commission decided.
    if re.match(r"\s*,\s*(?:the\s+)?" + CIVIC_PAST + r"\s*,\s*(?:will|is|remains)\b", tail, re.I):
        return False
    return bool(re.search(CIVIC_PAST + r"(?:\s+on)?\s+$", before, re.I)
                or re.match(r"\s*(?:,\s*)?(?:the\s+)?" + CIVIC_PAST, tail, re.I)
                or (stamp and re.match(r"(?:the\s+)?(?:board|commission|council|city)\s+held\b", tail, re.I)))


def dated_weekday(text, weekday, dates):
    """A day part or punctuation can separate a weekday from its own date."""
    for date in dates:
        start, end = sorted((weekday, date), key=lambda m: m.start())
        gap = text[start.end():end.start()]
        if len(gap) <= 36:
            gap = re.sub(r"\b\d{1,2}(?::\d{2})?\s*[ap]\.?m\b\.?", "", gap, flags=re.I)
            gap = re.sub(r"\b(?:morning|afternoon|evening|night|on|of|at|the)\b", "", gap, flags=re.I)
            # A bare date fragment can follow a headline stop. Do not cross
            # into prose such as "Saturday. May 16 was the original opening."
            if start is weekday and gap.strip() in {".", ";"}:
                tail = text[date.end():].lstrip()
                # A complete new clause is not just the time of the weekday
                # in the previous sentence. Keep short "May 16 at 6 p.m."
                # fragments attached, even after a headline stop.
                stamp = AT_TIME.match(tail)
                if stamp:
                    rest = tail[stamp.end():]
                    # "May 16 at 6 p.m. remains ..." has its own predicate.
                    # A bare time, extra time range, purpose, or a new sentence
                    # ("Repairs will follow.") is still a date fragment.
                    if time_continues_clause(rest):
                        if PREVIOUS.match(rest) or re.search(
                                r"\b(?:library|store|school|city|county|council|board|office)\s+"
                                r"(?:closed|opened|reopened|adjourned)\s+(?:on\s+)?$", text[:weekday.start()], re.I):
                            continue
                        # "Saturday. May 16 at 6 p.m. The board will meet ..."
                        # can end a bare date fragment before a separate sentence.
                        # An explicit "On May 16" or past weekday starts a new clause.
                        if (rest[:1].isupper() and stamp[0].rstrip().endswith(".")
                                and not re.search(r"\bon\s*$", text[weekday.end():date.start()], re.I)
                                and not reported_date(text, weekday)):
                            return True
                        continue
                if re.match(r",?\s*(?:$|[.!?;]|(?:at|from|between|until|through|for|during)\b)", tail, re.I):
                    return True
            if not gap.strip(" \n\t,()—–-:/"):
                return True
    return False


def event_date(text: str, published: str) -> str | None:
    import datetime as dt
    pub = dt.date.fromisoformat(published)
    found = []
    cutoff = pub - dt.timedelta(days=60)
    ahead = pub + dt.timedelta(days=305)
    dates = list(DATED.finditer(text))
    weekdays = list(WEEKDAY.finditer(text))
    for m in dates:
        mon = MONTH_NUM[m.group(1)[:3].lower()]
        day = int(m.group(2))
        # Only infer a year when the publisher didn't specify one. Decide before
        # constructing the date: Feb. 29 may be valid next year but not this year.
        year = int(m.group(3)) if m.group(3) else pub.year
        rollover = not m.group(3) and (year, mon, day) < (cutoff.year, cutoff.month, cutoff.day)
        if reported_date(text, m, check_history=rollover):
            continue
        if rollover:
            year += 1  # "Jan. 3" in a December story
        elif not m.group(3) and (year, mon, day) > (ahead.year, ahead.month, ahead.day):
            year -= 1  # "Dec. 26" in a January story
        try:
            d = dt.date(year, mon, day)
        except ValueError:
            continue
        # Do not infer next year when a directly paired weekday rules it out.
        # An explicit year remains authoritative, even if the headline has a typo.
        if not m.group(3) and year > pub.year and any(
                w.group(1).lower() != WEEKDAYS[d.weekday()] and dated_weekday(text, w, [m]) for w in weekdays):
            continue
        if d >= pub:
            found.append(d)
    if AHEAD.search(text):
        for relative in re.finditer(r"\b(?:tonight|today|this weekend)\b", text, re.I):
            if not reported_date(text, relative, check_history=False):
                # A weekend listing stays current through Sunday.
                days = (6 - pub.weekday()) % 7 if relative[0].lower() == "this weekend" else 0
                found.append(pub + dt.timedelta(days=days))
        for w in weekdays:
            if reported_date(text, w) or dated_weekday(text, w, dates):
                continue  # "Saturday, May 16" isn't necessarily this coming Saturday
            found.append(pub + dt.timedelta(days=(WEEKDAYS.index(w.group(1).lower()) - pub.weekday()) % 7))
    return max(found).isoformat() if found else None


# A search that has ended (Brad, Dec. 6, 2026: "I'd rather not see the search story if the person has been captured"):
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
    def gray(im, h):
        return np.asarray(im.resize((max(1, round(im.width * h / im.height)), h)), dtype=float)
    def norm(m):
        # Last two axes = a single window; the leading axis can batch several windows.
        return (m - m.mean(axis=(-2, -1), keepdims=True)) / (m.std(axis=(-2, -1), keepdims=True) + 1e-6)
    with Image.open(OUT / small) as source:
        small_image = source.convert("L")
    with Image.open(OUT / big) as source:
        B = gray(source.convert("L"), 64)
    for h in range(26, 65, 3):
        S = gray(small_image, h)
        if S.shape[1] > B.shape[1]:
            continue
        s = norm(S)
        # Same two-pixel stride and threshold. The view is zero-copy; limit working memory
        # by normalizing just a few windows at a time, not the entire search grid.
        windows = np.lib.stride_tricks.sliding_window_view(B, S.shape)[::2, ::2]
        for row in windows:
            for x in range(0, len(row), 32):
                scores = (s * norm(row[x:x + 32])).mean(axis=(-2, -1))
                if np.any(scores >= 0.8):
                    return True
    return False


def topic(text: str) -> str | None:
    return next((name for name, pat in TOPICS if re.search(pat, text, re.I)), None)


def pin_key(url: object) -> tuple | None:
    """Ignore query field order for pins, but preserve the order within a repeated field."""
    if not isinstance(url, str) or not url.strip():
        return None
    try:
        host, path, fields = edition_key(url)
    except ValueError:
        return None
    if not host:
        return None
    return host, path, tuple(sorted(fields, key=lambda field: field[0]))


def readable_day(value) -> bool:
    """Front-page ordering and event inference both require a real ISO calendar day."""
    import datetime as dt
    try:
        return isinstance(value, str) and dt.date.fromisoformat(value).isoformat() == value
    except ValueError:
        return False


def main() -> None:
    def load(name):
        p = OUT / name
        return json.loads(p.read_text()) if p.exists() else {}
    compass, alerts, city = load("compass.json"), load("alerts.json"), load("news.json")
    stories: list[dict] = []
    keys = {}
    skipped = undated = 0

    def records(rows, *, city_dates=False, link_title=False):
        nonlocal skipped, undated
        if not isinstance(rows, list):
            skipped += 1
            return
        for row in rows:
            if not isinstance(row, dict):
                skipped += 1
                continue
            if city_dates and not row.get("date"):
                # City News can show an undated item; ranking and merging cannot.
                undated += 1
                continue
            title = row.get("title")
            if not readable_day(row.get("date")) or (not link_title and not (isinstance(title, str) and title.strip())):
                skipped += 1
                continue
            yield row

    def add(item: dict, sources: list[dict]) -> None:
        nonlocal skipped
        valid = []
        for i, source in enumerate(sources):
            key = pin_key(source.get("url"))
            if i == 0 and "title" not in source:
                source["title"] = item["title"]  # legacy lead link
            if key is None or not all(isinstance(source.get(k), str) and source[k].strip() for k in ("title", "outlet")):
                skipped += 1
                continue
            keys[source["url"]] = key
            valid.append(source)
        if not valid:
            return
        if valid[0] is not sources[0] or not (isinstance(item["title"], str) and item["title"].strip()):
            # Never attribute a missing lead's headline or image to a surviving outlet.
            item.update(title=valid[0]["title"], dek="", image=None, focus=None, image_from=None, byline=None)
        elif not isinstance(item["dek"], str):
            item["dek"] = ""
            skipped += 1
        sources = valid
        match = next((s for s in stories if same_story(s, {**item, "links": sources})), None)
        if match:
            have = {x["outlet"] for x in match["links"]}
            match["links"] += [x for x in sources if x["outlet"] not in have]
            match["date"] = min(match["date"], item["date"])
            match["updated"] = max(match["updated"], item["date"])
            match["kinds"] = sorted(set(match["kinds"]) | set(item["kinds"]))
            match["service"] = match["service"] or item["service"]
            match["dek"] = match["dek"] or item["dek"]
            if not match.get("image") and item.get("image"):
                match.update(image=item["image"], focus=item.get("focus"), image_from=item.get("image_from"))
            elif item.get("image") and not match.get("image2") and not alike(match.get("image"), item["image"]):
                # another newsroom's picture of the same story: shown beside the first, linked to its own story (Brad, Dec. 15,
                # 2026: the Compass's story of two appointments pictured Tracy Winecoff, the Salisbury Post's Betsy Barnette)
                match.update(image2=item["image"], focus2=item.get("focus"), image2_url=sources[0]["url"])
            return
        stories.append({**item, "links": sources, "updated": item["date"]})

    # Original reporting first: its headline, summary, picture and byline lead a merged story.
    for p in records(compass.get("posts", [])):
        add({"title": p["title"], "date": p["date"], "dek": p.get("subtitle") or "", "image": p.get("image"), "focus": p.get("focus"), "byline": p.get("byline"),
             "kinds": ["reporting"], "kannapolis": bool(p.get("kannapolis")), "column": p.get("column") or bool(COLUMN.match(p["title"])), "service": False},
            [{"outlet": compass.get("name", "The Cabarrus Compass"), "url": p.get("url"), "title": p["title"], "widget": "compass"}])
    for s in records(alerts.get("stories", []), link_title=True):
        if not isinstance(s.get("links"), list) or not s["links"]:
            skipped += 1
            continue
        add({"title": s.get("title"), "date": s["date"], "dek": s.get("excerpt") or "", "image": s.get("image"), "focus": s.get("focus"), "image_from": s.get("image_from"), "byline": None,
             "kinds": ["press"], "kannapolis": True, "column": False, "service": False},
            [{**l, "widget": "alerts"} if isinstance(l, dict) else {} for l in s["links"]])
    for n in records(city.get("items", []), city_dates=True):
        add({"title": n["title"], "date": n["date"], "dek": n.get("snippet") or "", "image": None, "byline": None,
             "kinds": ["city"], "kannapolis": True, "column": False, "service": bool(SERVICE.search(n["title"]))},
            [{"outlet": "City of Kannapolis", "url": n.get("url"), "title": n["title"], "widget": "news"}])
    if undated:
        log(f"frontpage: couldn't read {undated} City release date(s); kept those items in City News only")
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
        # manager" is City Hall, though its summary mentions the fire chief; Brad, Dec. 9, 2026)
        s["topic"] = topic(s["title"]) or topic(f"{s['title']} {s['dek'][:160]}")
    superseded(stories)
    # Pinned stories (data/manual/frontpage_pins.json; Brad, Dec. 15, 2026): marked, and brought back from the pin's own
    # copy if their source no longer lists them, so they stay on the front page until Brad unpins them
    pf = MANUAL / "frontpage_pins.json"
    indexed = {}
    for story in stories:
        for link in story["links"]:
            indexed.setdefault(keys[link["url"]], story)
    for pin in (json.loads(pf.read_text()).get("pins", []) if pf.exists() else []):
        # A tracking or AMP link still identifies this article, not a new copy of the pin.
        key = pin_key(pin.get("url")) if isinstance(pin, dict) else None
        if key is None:
            skipped += 1
            continue
        s = indexed.get(key)
        if not s:
            if not readable_day(pin.get("date")) or not all(isinstance(pin.get(k), str) and pin[k].strip() for k in ("title", "outlet")):
                skipped += 1
                continue
            s = {"title": pin["title"], "date": pin["date"], "dek": "", "image": None, "byline": None, "kinds": ["press"], "kannapolis": True,
                 "column": False, "service": False, "links": [{"outlet": pin["outlet"], "url": pin["url"], "title": pin["title"], "widget": "alerts"}],
                 "updated": pin["date"], "id": f"pin{len(stories)}", "here": 2, "elsewhere": False, "civic": 0, "topic": None}
            stories.append(s)
            indexed[key] = s
        s["pinned"] = pin.get("pinned") or True
    if skipped:
        log(f"frontpage: couldn't read {skipped} source record(s), field(s) or pin(s)")
        if not stories and (OUT / "frontpage.json").exists():
            log("frontpage: no usable stories; keeping the last page")
            return
    stories.sort(key=lambda s: s["updated"], reverse=True)
    merged = sum(len(s["links"]) > 1 for s in stories)
    log(f"frontpage: {len(stories)} stories ({merged} told by more than one newsroom)")
    write_json("frontpage.json", {"stories": stories})


if __name__ == "__main__":
    main()
