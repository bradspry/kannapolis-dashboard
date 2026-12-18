"""Provisions on Main Market & Deli (1111 S Main St, Midway): its events and deli menu, read daily from
provisionsonmain.com (a Wix site whose pages carry their text). Hours, drink specials, sides, charcuterie, the
founders' story and photos are a machine-parsed snapshot in data/manual/provisions.json; the home page's posted
hours are checked against it and a change is logged.

Politeness: two requests a day (the home page and the Deli Menu page; robots.txt allows both), with the kdash
User-Agent. If a page can't be read, the last events or menu are kept."""
from __future__ import annotations

import datetime as dt
import html
import json
import re
import urllib.request

from common import MANUAL, OUT, USER_AGENT, kannapolis_today, log, write_json

SITE = "https://www.provisionsonmain.com"
POSTED_HOURS = "Sunday and Monday 11 am to 8 pm Wednesday and Thursday 11 am to 8 pm Friday and Saturday 11 am to 9 pm"


def visible(page: str) -> str:
    return re.sub(r"<(script|style|svg)\b.*?</\1>", " ", page, flags=re.S | re.I)


def text(page: str) -> str:
    page = visible(page)
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", page))).replace("​", "").strip()


def fetch(path: str) -> str:
    req = urllib.request.Request(SITE + path, headers={"User-Agent": USER_AGENT, "Accept": "text/html"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode("utf-8", "replace")


def clock24(s: str) -> str | None:
    m = re.match(r"(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m", s.strip(), re.I)
    if not m or not 1 <= int(m.group(1)) <= 12 or int(m.group(2) or 0) > 59:
        return None
    return f"{int(m.group(1)) % 12 + (12 if m.group(3).lower() == 'p' else 0):02d}:{int(m.group(2) or 0):02d}"


EVENTS = re.compile(r"(?:upcoming\s+)?events\b\s*:?\s*", re.I)
NO_EVENTS = r"no (?:upcoming )?events(?: scheduled)?(?: at this time)?"
EMPTY_CALENDAR = re.compile(rf"(?:{NO_EVENTS}|none|nothing scheduled)[.!]?", re.I)

DATE_LABEL = re.compile(r"\d{1,2}/\d{1,2}(?:/\d{2}(?:\d{2})?)?\b")
FOOTER = re.compile(r"\b(?:We hope you|Made for Neighbors)\b", re.I)

# Some pages use plain paragraphs instead of section headings. Only
# recognize standalone section labels, not words inside a dated title.
SECTION_LABEL = re.compile(
    r"(?:private (?:events|parties)|reservations|(?:our )?history|(?:store |holiday )?hours|"
    r"contact(?: us)?|visit us(?: soon)?|(?:deli )?menu)\s*:?", re.I
)
ROW_END = re.compile(r"</(?:p|li|h[1-6])\s*>|<br\b[^>]*>", re.I)


def row_group(wrapper: str) -> dict:
    """Compare structural labels, not casing, styles, attribute order or row numbers."""
    group = {}
    for key, first, second, bare in re.findall(
            r"""\s(class|id|role|aria-label|data-section)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))""", wrapper, re.I):
        key, value = key.lower(), (first or second or bare).lower().strip()
        if key == "class":
            classes = set(value.split()) - {"even", "odd"}
            if classes:
                group[key] = classes
        elif key == "id":
            group[key] = re.sub(r"[-_]?\d+$", "", value)
        else:
            group[key] = value
    return group


def calendar_text(blocks: list[str]) -> str:
    rows = []
    for block in blocks:
        if SECTION_LABEL.fullmatch(block):
            # History is also an event title. A navigation label like
            # Reservations must not complete a dangling date, though.
            if not (block.lower() == "history" and rows and DATE_LABEL.fullmatch(rows[-1])):
                break
        if block:
            rows.append(block)
    while rows and DATE_LABEL.fullmatch(rows[-1]):
        rows.pop()  # don't append an incomplete final date to the previous title
    return FOOTER.split(" ".join(rows), maxsplit=1)[0].strip()


def event_section(page: str) -> str:
    """Keep the calendar separate from mentions of private events or dates in neighboring sections."""
    page = re.sub(r"<!--.*?-->", "", visible(page), flags=re.S)
    # The next section or non-date heading ends the calendar. A subordinate
    # heading with just the occurrence date can instead introduce a row.
    frame = r"</?(?:section|article|nav|header|footer|aside|main)\b[^>]*>"
    heading = r"<h[1-6]\b[^>]*>.*?</h[1-6]\s*>"
    for label in re.finditer(heading, page, re.I | re.S):
        if EVENTS.fullmatch(text(label[0])):
            after = page[label.end():]
            # A semantic heading can have its own wrapper immediately before
            # a block of paragraphs or list items. Do not cross to bare date
            # text in an adjacent div or from an incidental paragraph label.
            structured = r"(?=(?:<div\b[^>]*>\s*)+<(?:p|ul|ol|li|h[1-6])\b)"
            wraps = re.match(r"(?:\s*</div\s*>)+\s*" + structured, after, re.I)
            if wraps:
                count = wraps[0].count("<")
                before = re.split(r"<div\b[^>]*>", page[:label.start()], flags=re.I)
                if len(before) > count and not any(s.strip() for s in before[-count:]):
                    after = after[wraps.end():]
            body = after
            for boundary in re.finditer(rf"{heading}|{frame}", after, re.I | re.S):
                subheading = re.match(r"<h([1-6])\b", boundary[0], re.I)
                if (subheading and subheading[1] > label[0][2]
                        and DATE_LABEL.fullmatch(text(boundary[0]))):
                    continue
                body = after[:boundary.start()]
                break
            # Repeated single-row blocks are siblings. Don't cross from
            # a whole calendar wrapper into a neighboring section.
            single = re.compile(
                r"\s*(<div\b[^>]*>)\s*<p\b[^>]*>((?:(?!</?(?:p|div)\b).)*)</p\s*>\s*</div\s*>",
                re.I | re.S,
            )
            rows, pos, group = [], 0, None
            while row := single.match(body, pos):
                value = text(row[2])
                identity = row_group(row[1])
                if rows and identity != group:
                    break
                if ROW_END.search(row[2]):
                    break
                # A date, its title, a time and a description can each
                # occupy a sibling paragraph. Don't claim a second
                # calendar when the first block contains multiple dates.
                if DATE_LABEL.match(value):
                    if len(DATE_LABEL.findall(value)) > 1:
                        break
                elif not rows or DATE_LABEL.search(value):
                    break
                rows.append(value)
                group, pos = identity, row.end()
            if rows:
                return calendar_text(rows)

            level = 0
            for tag in re.finditer(r"</?div\b[^>]*>", body, re.I):
                if not level and (tag[0].startswith("</") or text(body[:tag.start()])):
                    body = body[:tag.start()]
                    break
                level += -1 if tag[0].startswith("</") else 1
                if not level:
                    body = body[:tag.end()]
                    break
            body = calendar_text([text(b) for b in ROW_END.split(body)])
            if DATE_LABEL.match(body) or EMPTY_CALENDAR.fullmatch(body):
                return body

    # A label alone in a div is also a heading for adjacent paragraphs.
    # Do not let a label inside one container collect dates from the next.
    def label_div(match: re.Match) -> str:
        value = text(match[1])
        return f"<p>{value}</p>" if EVENTS.fullmatch(value) else match[0]

    page = re.sub(r"<div\b[^>]*>((?:(?!</?(?:p|li|div)\b).)*)</div\s*>", label_div, page, flags=re.I | re.S)
    for section in re.split(rf"{heading}|{frame}|</?div\b[^>]*>", page, flags=re.I | re.S):
        blocks = [text(b) for b in ROW_END.split(section)]
        for i, block in enumerate(blocks):
            if label := EVENTS.match(block):
                body = calendar_text([block[label.end():], *blocks[i + 1:]])
                if DATE_LABEL.match(body) or EMPTY_CALENDAR.fullmatch(body):
                    return body
    standalone = text(page)
    return standalone if re.fullmatch(NO_EVENTS + r"[.!]?", standalone, re.I) else ""


def parse_events(t: str, today: dt.date) -> list[dict]:
    """'EVENTS 11/14 Madilyn Cherry Music 11/21 POM Karaoke Night 7:00 pm - until... 12/5 ...'"""
    return event_rows(event_section(t), today)


def event_rows(body: str, today: dt.date) -> list[dict]:
    if not DATE_LABEL.match(body):
        return []
    out = []
    for em in re.finditer(r"(\d{1,2})/(\d{1,2})(?:/(\d{4}|\d{2}))?\s+(.*?)(?=\s+\d{1,2}/\d{1,2}(?:/\d{2,4})?\s|$)", body):
        month, day, title = int(em.group(1)), int(em.group(2)), em.group(4).strip()
        posted = em.group(3)  # "1/1/27 CLOSED": the year as posted, two digits or four
        year = int(posted) + (2000 if len(posted) == 2 else 0) if posted else today.year
        try:
            if not posted:
                # Pick the intended year before validating Feb 29. The reference is
                # used only for the same 60/300-day New Year cutoffs, never stored.
                reference = dt.date(year, month, 1) + dt.timedelta(days=day - 1)
                if reference < today - dt.timedelta(days=60):
                    year += 1
                elif reference > today + dt.timedelta(days=300):
                    year -= 1
            date = dt.date(year, month, day)
        except ValueError:
            continue
        time = None
        tm = re.search(r"(\d{1,2}(?::\d{2})?\s*[ap]\.?m)\s*(?:-|–|to)?\s*(until\.*|\d{1,2}(?::\d{2})?\s*[ap]\.?m)?", title, re.I)
        late = False
        if tm and (time := clock24(tm.group(1))):
            late = bool(tm.group(2) and tm.group(2).lower().startswith("until"))
            title = (title[:tm.start()] + title[tm.end():]).strip(" -–")
        out.append({"date": date.isoformat(), "title": title, **({"time": time} if time else {}), **({"late": True} if late else {})})
    return out


def special_hours(manual: list[dict], events: list[dict]) -> list[dict]:
    """Copy only explicit full-day closures into the schedule. Hand-checked exceptions win."""
    result, dated = [], set()
    clock = re.compile(r"(?:[01]?\d|2[0-3]):[0-5]\d")
    for row in manual if isinstance(manual, list) else []:
        if not isinstance(row, dict):
            continue
        key = row.get("date")
        try:
            if dt.date.fromisoformat(key).isoformat() != key or key in dated:
                continue
        except (TypeError, ValueError):
            continue
        if row.get("closed") is not True:
            if row.get("closed", False) is not False or not all(
                    isinstance(row.get(k), str) and clock.fullmatch(row[k]) for k in ("open", "close")):
                continue
            if row["open"].zfill(5) >= row["close"].zfill(5):
                continue
        result.append(row)
        dated.add(key)
    for event in events:
        if not isinstance(event, dict) or not isinstance(event.get("title"), str) or event.get("time"):
            continue
        key = event.get("date")
        try:
            if dt.date.fromisoformat(key).isoformat() != key or key in dated:
                continue
        except (TypeError, ValueError):
            continue
        # The final date can run into the recurring Open Mic footer. Older snapshots
        # also joined the next dated CLOSED announcement onto the previous one.
        title = event["title"].strip()
        # Require a complete phrase: "closed for lunch" and "closed early"
        # cannot override the whole day.
        if not re.fullmatch(
            r"CLOSED(?:\s+(?:ALL DAY|FOR (?:(?:CHRISTMAS|THANKSGIVING)(?: DAY)?|THE HOLIDAY|NEW YEAR['’]S DAY)))?[!.]?"
            r"(?:\s+(?:OPEN MIC EVERY\b|\d{1,2}/\d{1,2}/\d{2,4}\s+CLOSED\b).*)?", title, re.I
        ):
            continue
        result.append({"date": key, "closed": True})
        dated.add(key)
    return result


def parse_menu(t: str) -> dict:
    """Sandwiches ('The Market Melt — $8.49 Fresh, locally baked sourdough...') and small plates, from the Deli Menu."""
    def items(section: str) -> list[dict]:
        # Each "— $price" ends a name: the name is what follows the previous description's last sentence.
        out, last = [], 0
        for m in re.finditer(r"\s+—\s+\$(\d+\.\d{2})(?=\s|$)\s*", section):
            before = section[last:m.start()]
            cut = max(before.rfind(". "), before.rfind("! "))
            if out:
                out[-1]["desc"] = before[:cut + 1].strip() if cut >= 0 else before.strip()
            out.append({"name": (before[cut + 2:] if cut >= 0 else before).strip(), "price": f"${m.group(1)}", "desc": ""})
            last = m.end()
        if out:
            out[-1]["desc"] = section[last:].strip()
        return out
    sand = re.search(r"SANDWICH MENU & SIDES\s*(.*?)\s*Choose Your Sides", t)
    apps = re.search(r"Small plates\s*(.*?)\s*The POM Charcuterie", t)
    return {"sandwiches": items(sand.group(1)) if sand else [], "small_plates": items(apps.group(1)) if apps else []}


def main() -> None:
    info = json.loads((MANUAL / "provisions.json").read_text())
    prev_path = OUT / "provisions.json"
    prev = json.loads(prev_path.read_text()) if prev_path.exists() else {}
    today = kannapolis_today()
    try:
        page = fetch("/")
        home = text(page)
        section = event_section(page)
        events = event_rows(section, today)
        if not events and not EMPTY_CALENDAR.fullmatch(section):
            raise ValueError("no readable events or explicit empty calendar")
        if POSTED_HOURS not in home:
            hm = re.search(r"Visit Us Soon\s*(.*?)\s*Live Music", home)
            log(f"provisions: the posted hours changed ({hm.group(1) if hm else '?'!r}); update data/manual/provisions.json")
        log(f"provisions: {len(events)} events on the home page")
    except Exception as e:
        events = prev.get("events", [])
        log(f"provisions: couldn't read the home page ({e}); keeping the last {len(events)} events")
    try:
        source = text(fetch("/deli-menu"))
        menu = parse_menu(source)
        for key in ("sandwiches", "small_plates"):
            label = key.replace("_", " ")
            if not menu[key] and not re.search(rf"\bno {label}\b", source, re.I):
                menu[key] = prev.get(key, [])
                log(f"provisions: couldn't read {label}; keeping the last {len(menu[key])}")
        log(f"provisions: {len(menu['sandwiches'])} sandwiches, {len(menu['small_plates'])} small plates")
    except Exception as e:
        menu = {"sandwiches": prev.get("sandwiches", []), "small_plates": prev.get("small_plates", [])}
        log(f"provisions: couldn't read the Deli Menu ({e}); keeping the last {len(menu['sandwiches'])} sandwiches")
    from build_shops import ktown_for  # K-Town Connection episodes about the POM
    special = special_hours(info.get("special", []), events)
    write_json("provisions.json", {**info, "events": events, "special": special, **menu, "ktown": ktown_for(info)})


if __name__ == "__main__":
    main()
