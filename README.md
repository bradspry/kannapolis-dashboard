# Kannapolis Talk: Civic Dashboard

An open-data dashboard for **Kannapolis, North Carolina**, built by a resident for residents. It covers who lives here, how the city is growing, how land is zoned, how the budget and debt work, what's happening, and who to contact.

**▶ Open the dashboard: https://kannapolistalk.com/**

It's **a static site** built by a small Python script. The front page and each tab (/city/, /food/, /jobs/ …) get a small page, and all of them share two files: the code and the day's data. No Node, no venv, nothing to install.

[![The Kannapolis Talk home screen on Monday, December 28, 2026, dark theme: the top bar (the rotary-dial logo, the Facebook Group, Feedback and light/dark buttons, and the A–Z Index as letter buttons); then the Today cluster, its lead-in outlined in a bright gradient (Right now: Restaurant Grades, tonight's Celebration of Lights & Winterland Express, live at Old Armor, CCM's food pantry closed today), beside the weather, a Coming up countdown and Upcoming Events, with the sunset, tonight's moon and the space station's next pass under it; the Food & Drink cluster begins below](https://kannapolistalk.com/share/readme/home-2026-12-28.jpg)](https://kannapolistalk.com/)

## Quick start

```bash
python3 etl/run_all.py          # fetch all data and build dist/index.html
open dist/index.html            # or double-click it
./serve.sh                      # view it on your phone too (same Wi-Fi)
```

- `python3 etl/run_all.py site`: rebuild the page only (instant, no downloads)
- `python3 etl/run_all.py meetings videos news events weather gem swanee editions drought site`: refresh the time-sensitive widgets, then rebuild
- Steps: `budget census council meetings videos events gem swanee made editions whataburger weather news org police fire baseball utility waste drought parks zoning property site` (`property` takes 5–30 min; the county GIS server is slow)

**Requirements:** Python 3.10+ for the data steps, standard library only. Building and serving also work on macOS's built-in Python 3.9. Two steps need more:
- **Jobs** (`etl/build_jobs.py`, weekly) needs `requests`, Playwright with Chromium, and a checkout of [kannapolis-jobs](https://github.com/bradspry/kannapolis-jobs) in `.kannapolis-jobs/`.
- **Gas Prices** (`etl/build_gas.py`) reads GasBuddy through `py-gasbuddy` 0.7.2 on Python 3.13+. Locally, without it, the step keeps the last prices. On GitHub, a missing package fails the run.

**Companion scripts.** Several widgets follow the project's own companion scripts:
- KANDEX: [kannapolis-stocks](https://github.com/bradspry/kannapolis-stocks)
- Gas Prices: [kannapolis-gas](https://github.com/bradspry/kannapolis-gas)
- Lake levels: [kannapolis-water-levels](https://github.com/bradspry/kannapolis-water-levels)
- City Roads: [kannapolis-city-roads](https://github.com/bradspry/kannapolis-city-roads)
- Homeless Students: [kannapolis-mckinney-vento](https://github.com/bradspry/kannapolis-mckinney-vento)

Their settings are read from each script with `ast.literal_eval` (`common.repo_constants`), from a `.kannapolis-*/` checkout or from GitHub. Their code is never run.

**Settings:** copy `.env.example` to `.env` (git-ignored).

| Setting | Purpose |
|---|---|
| `KDASH_CONTACT` | Your name and email, sent in the User-Agent of every data request so publishers know who is harvesting (`kdash-open-data-etl/1.0 (...)`, and the job scrapers' `kannapolis-jobs/1.0 (...)`) |
| `CENSUS_API_KEY` | Optional, [free](https://api.census.gov/data/key_signup.html); adds an income-over-time chart |
| `DRIVENC_API_KEY` | Optional, free [DriveNC developer key](https://www.drivenc.gov/developers/doc); powers NCDOT Incidents |

## Using the dashboard

Home is a stack of **clusters**, one per subject: Today, City, Transit, Schools, Food & Drink, Shop, Jobs, News, Entertainment and About This Site. Each is a bright lead-in beside a few of its tiles (see [Clusters](#clusters)).
- **Tap a tile** to open the full widget in a window.
- **Tiles show they open.** When a visitor holds still for 5 seconds (no scrolling, mouse, taps or keys), a tile on the screen presses in: it sinks a little with a shadow inside its edge, a ring and its corner's open arrow, then springs back out. Another presses in every 4 seconds, up to 6, then they rest until the visitor moves. Only tiles that open something press in, and never while a window is open or when the device asks for reduced motion (`site/js/nudge.js`).
- **See all** on a lead-in opens that cluster's page (`/city/`, `/food/` …).
- **Links like `#budget`** open a window directly.
- **The A–Z Index** in the top bar finds any widget by its everyday words.

**Light by day, dark by night.** Since Dec. 28, 2026, the site follows the sun in Kannapolis. It's light from sunrise to sunset and dark at night, when neon night shows. An open page turns on its own at sunrise and sunset.
- The sun's height is `sunUp` in `site/js/pixwx.js`, from the U.S. Naval Observatory's approximate solar coordinates. The sun counts as up above −0.833°.
- A short copy sits in the head of `site/index.html`, so the right theme shows before the first paint. It was checked against the original every 5 minutes for a year, with no differences.
- The Light/Dark button's choice holds until the next sunrise or sunset (`kdash-theme` and `kdash-theme-until` in `site/js/theme.js`). Then the sun decides again.
- A choice saved before this, with no end time, no longer counts.

[![Kannapolis Fire Department: Call 911, the KFD main line, free smoke alarms, CPR classes, station tours and fire safety for kids, and the five fire stations](https://kannapolistalk.com/share/readme/fire-2026-12-28.jpg)](https://kannapolistalk.com/fire/)

*Kannapolis Fire Department, one of the most-opened widgets: 176 people opened it in the 30 days to Dec. 28, 2026. Every widget picture in this README is the widget's own share picture.*

### Edit and saved layouts

**Edit** works on the local preview only, in the classic tabs (`?clusters=0`). It lets you:
- **Resize** tiles: S, M, L, XL. Bigger sizes show more detail; XL shows as L on phones.
- **Rearrange** tiles by dragging. On a phone, drag the ⠿ handle. With a keyboard, focus the handle and use the arrow keys.
- **Add or remove** tiles. Any widget can go on any tab (Home, City, Entertainment, Jobs, Transportation). “–” takes it off the current tab, and **Add a widget** lists everything not on it, by subject.
- **Add blank space**: an invisible tile, resizable and draggable like the others, for leaving gaps in the layout. Its “–” deletes it.
- **Pin** a widget in the top-right corner of the tab, with the others flowing around it. One pin per tab; press it again to unpin. The Jobs tab starts with School Bus Drivers pinned, Food & Drink with Spilling the Southern Tea, and Shopping with Surcee Scents (also always large in Home's shops chapter).

The classic dashboard is a set of color-coded folder tabs, each with its own layout (`?tab=city` links straight to one). Home shows every widget unless it's removed, so new widgets appear there by themselves. The other tabs show only the widgets put on them.
- Your layouts are saved in your browser, one per tab.
- While `./serve.sh` is running, **Save as default (all tabs)** writes every tab to `data/manual/home_layout.json`. Once committed, that's the default for every visitor.
- **Reset** returns the current tab to its default.

### Sharing

**Sharing a tab.** Facebook builds link previews from Open Graph tags without running the app, so `?tab=jobs` would preview as the home page. Share **https://kannapolistalk.com/jobs/** instead.
- The build writes a small page per tab (`TAB_PAGES` in `etl/build_site.py`) with the tab's own title, description and picture. It forwards to the tab.
- The pictures are redrawn once a day. The first deploy after 6 AM Eastern photographs each tab at 1200×630 as `share/t/<tab>-<date>.jpg` (`share_cards.tab_shares`, the `KDASH_TABS` mode of `etl/share_shots.mjs`). Later deploys reuse them.
- The deploy asks Facebook to re-read any tab whose picture changed.
- Old pictures stay up 14 days; `site/share/*.jpg` are the fallback.

**Sharing a widget.** Every window has a **Share** button. On phones it's the system share sheet; elsewhere, Facebook's dialog and Copy link. There's no Facebook script on the page.
- **Its own link.** Each widget has **https://kannapolistalk.com/&lt;widget&gt;/**, a small page that opens its window and previews with a picture of the widget.
- **The picture.** The deploy takes it with headless Chrome (`etl/share_shots.mjs`) from a card view (`?card=<widget>`, `cardMode` in `site/js/os.js`): the site's name over the widget at XL, 1200×630, on the site's background of the day (the New Year's bursts through Jan. 3, then January's snowmen, `pageBackground` in `site/js/ui.js`). The file name carries the date (`share/w/waste-2026-11-27.jpg`), since Facebook caches previews.
- **The text.** The preview leads with what's timely that day, then the widget's sentence from `data/manual/share_descriptions.json`. The build logs any widget missing there.
- **City Council.** The Upcoming City Council Meeting widget also has portrait (1080×1350) and 16:9 agenda pictures, under **Download image** (`DOWNLOADS` in `site/js/share.js`). Its Facebook card features one agenda item picked by hand (`FEATURED` in `site/js/sections/councilmeeting.js`), or else its public hearings.
- **No tile that day.** The widget falls back to another window (`STANDING`, `STANDING_PICTURE` in `etl/build_site.py`).
- **Locally.** The preview skips the pictures; `KDASH_CARDS=1 python3 etl/build_site.py` makes them.

**Gas Prices** has its own card. **https://kannapolistalk.com/gas/** previews with a price board drawn from the day's data (`etl/share_cards.py`). It's named by date and price (`share/gas-2026-11-26-2.60.png`), so each post keeps its own.

**Older posts keep their pictures.** Each deploy starts from an empty `dist/`. So dated pictures listed in `share/published.json` are brought back from the live site for `KEEP_DAYS` (`keep_published` in `etl/share_cards.py`): gas cards 30 days, widget pictures 14.

[![Upcoming City Council Meeting during the Dec. 14, 2026 meeting: live now, the place, a public speaking opportunity, and the featured public hearing](https://kannapolistalk.com/share/readme/councilmeeting-2026-12-17.jpg)](https://kannapolistalk.com/councilmeeting/)

*The Upcoming City Council Meeting's share picture, taken during the Dec. 14, 2026 meeting: the stream's button and the agenda item picked by hand.*

### Icon and loading

**Site icon.** A rotary phone dial (for "Talk"), in `site/icons/`: the SVG, `favicon.ico`, the Apple touch icon and the Android PNGs named in `site/manifest.webmanifest`. They're drawn from the SVG with headless Chrome. The top bar's logo dials 9-3-2 about every eight seconds. It holds still while scrolling and under reduced motion.

**Loading.** While the page loads, the rotary dial sits in the middle of the screen, dialing (`#boot` in `site/index.html`). It waits a quarter second, so a quick load never flashes it. It fades once the page draws, gives up on its own after 20 seconds, and holds still for reduced motion.

### Clusters

Clusters have been the site's layout since Dec. 23, 2026.
- **https://kannapolistalk.com/?clusters=0** brings back the tabs in that browser (remembered), and `?clusters=1` returns to clusters.
- Share-card pictures keep the classic look.
- The switch is one commit: reverting it makes tabs the default again.
- `?at=2026-12-26T12:00` previews another time.
- Code: `site/js/clusters.js`. `prototype/stories/LIVE-SITE-MAP.md` maps every tab's chapters and widgets to their cluster.

**What a cluster is.** Each tab is one cluster with the tab's name: a **lead-in** tile with a few of its tiles beside it. The lead-in shows:
- the name;
- one big fact from the data;
- **Inside**: the chapters of its page as they are today, read from the tab's own chapters (or News's sections);
- **See all →**.

**See all** opens the cluster's page: the tab itself, as the site draws it, at its own address (`/city/`, `/food/` …). It keeps its Right now, chapters, sizes and phone layouts, under the cluster's name and a **← Home** link, and counts as a tab view. Old `?tab=` links land there too. News's page is the newspaper. **Today** (Right now, Coming up, the weather and events) is the one cluster with no tab, at `/?page=today`.

**The top bar** is the first cluster.
- The name sits with three round icon buttons beside it: the Facebook Group, Feedback and the light/dark switch (a sun in dark, a moon in light). Each is named for screen readers and as a tooltip.
- The A–Z Index shows as letter buttons, dimmed where it has no entries. It takes the rest of the row and lays itself out from its own width: two rows of 13 (A–M over N–Z) on desktop, three rows of 9 on phones.
- The tab bar and Edit are hidden.

**The light theme.** The page, the clusters and their lead-ins turn pale, and the lead-ins' big facts take a darker shade of their color. Two shows drawn for a dark stage keep their dark tiles: Kameron Marlowe's guitar and George Clinton's lava lamp.

#### What comes first

**What always holds.** Today and News always show in full. Today comes first. News is third on a quiet day, but a story can move it.

**Breaking news.** Dec. 27, 2026: "if a news story is breaking and severe enough, News should be able to rise as much as it wants". In Local Headlines (pulse.js `alerts`):
- A story four newsrooms carry today or yesterday scores 80.
- A deadly or violent one that three carry scores 85.
- Both move News up under Today.
- A danger still going on, which three newsrooms report today, scores 92 and is urgent: a suspect at large, a lockdown, shelter in place, an evacuation or a boil-water order. News goes above Today, and its lead-in says "Right now" and the story.
- A state missing-person alert for our towns is urgent too.

**The clock.** The three clusters that matter most at that hour also show in full: Jobs on Wednesdays, Food & Drink at lunch, Transit at rush hour, or a City Council meeting within two days. The rest take turns in compact forms. A cluster with glance tiles shows them on Home in place of its other forms.

**Each day's theme.** The tabs' daily themes order the clusters too (`dayTheme` in clusters.js). The day's clusters go right under Today, above the clock's picks. Anything timely still outranks them: New Year's Eve puts Entertainment over Getting Around Thursday.
- Monday: Shop, then Food & Drink
- Tuesday: City
- Wednesday: Jobs
- Thursday: Transit
- Friday: Transit before noon; Entertainment, then Food & Drink, after
- The weekend: Entertainment, Food & Drink, Shop

**Rising, growing, taking focus.** Clusters follow the site's own timely scores, the ones behind Right now.
- **Urgent** takes its cluster over and puts it above Today: a crash or full closure, a weather watch or warning, or the Council meeting live.
- **70 or more** moves its cluster up under Today, with a glowing ring: Council meeting day, a holiday trash delay, a big event today. That widget's own tile doubles, marked **Right now**, beside two glance tiles.
- A widget grows in only one cluster, never one Today already shows.
- When the moment passes, so does the focus.

**Beside a grown tile.** The big tile has room for two small ones beside it. They go to the cluster's own glance tiles, with one spare kept for the no-repeat guard, never an extra animated tile squeezed in. Food & Drink puts a closed CCM pantry (an empty day bar) behind its other food-help tiles. On phones, a large Restaurant Grades tile stacks its "Below an A" box above the list instead of beside it.

**Spotlight.** A widget can be featured for one day. One line in `SPOTLIGHT` in `site/js/pulse.js` (id, date, reason) gives it a timely score of 75. The usual 70-and-up rule then puts its cluster right under Today, with its tile doubled. Past dates do nothing. Its reason, shown in Right now, says what's in the widget, not where or why it's featured. The Site Is Alive's rule table lists it.

**A crash or closure goes to the top.** While NCDOT reports one around Kannapolis, Transit moves above Today, and its lead-in leads with the road and what's happening. A big **Heads up!** tile takes the whole cluster beside the lead-in (the full width on phones), alone, so people can focus. It holds:
- what NCDOT calls it, where, and until when;
- NCDOT's own description;
- the lit I-85 message sign nearest it, flipping between its messages like the real one;
- NCDOT's details under the sign, each only when NCDOT gives it: started, lanes, severity, detour, other lit signs and NCDOT's last update;
- the nearest camera's latest frame, within a mile and a half, refreshed each minute.

A partial closure or roadwork, which can last weeks, doesn't move Transit. When the crash clears, the cluster goes back to its six tiles.

#### Tiles

**Cluster-only tiles** (`site/js/sections/clustertiles.js`):
- **Tall** lists: Things to do, Most openings, Open now and NC By Train.
- **Glance** tiles: six small tiles each for City, Transit, Jobs, Schools, Food & Drink and Entertainment.

**Glance tiles** are written for everyday readers, with a light touch: a fill-up's cost, "13 sleeps" till school, restaurant grades. Every playful line is worked out from the same sourced numbers and shown only when true. Each has one fact, a few words and at most one button; the detail is in the window it opens. Every glance tile has a picture or a button, so a row of them never reads as all text.

**Their pictures** are drawn from the window's own numbers:
- sparklines: gas prices' last weeks, the jobless rate, KANDEX;
- bars: gas here against NC and the U.S., openings by field;
- rings filling toward a date: the next train, each district's return to class or next day off, the latest inspection's score;
- a bar of the day with now marked: Rider's hours, the school day, CCM's pantry (posted closings honored);
- split bars: commuters, part-time jobs, A grades, the school year done;
- columns: new postings a day, inspection scores;
- City's water restrictions as a five-step gauge;
- a little calendar with the meeting day lit (City Council, KCS Board);
- a traffic light lit by NCDOT's word (Roads);
- a ticket stub with the Gem's price;
- a Hall of Famer's life on a 1900–today line;
- views of K-Town Connection's last eight episodes;
- a remote's buttons for KTV's channels;
- dots for the pickleball club's courts and for the food-help places;
- the people CCM fed against Kannapolis' population.

**Hero tiles.** One or two in each cluster put the picture first:
- sparklines and columns across the tile's foot, under a big number: gas, KANDEX, new jobs a day, inspection scores;
- big rings with the number inside: the next train, Kameron Marlowe's album, Restaurant A's;
- a tear-off calendar page (City Council);
- a speedometer for water restrictions, its needle on the level;
- the pickleball club's courts, drawn with their nets;
- tonight's moon, large;
- ten people with nine lit, for commuters;
- a mark for each of the school year's 175 days, the days done lit.

**Motion.** Pictures come in as they scroll into view, and again each time they come back after leaving the screen entirely. Rings turn in, bars and columns grow, the sparkline sweeps out and the traffic light blinks on. Only transform and opacity move, and nothing moves for visitors who ask for less motion.

**The shows stay.** A widget whose own tile is a little show keeps that tile on Home, never a glance tile in its place:
- Dixie Cleaners' conveyor, Surcee's candle, the Falls Jewelers diamond, Cook & Cattle's walkers and the Southern Tea pour;
- Kameron Marlowe's guitar and George Clinton's lava lamp;
- the Foxfire bowling lane, the Pickleball rally, the Skateland skater, the Winter Break snowball fight and falling snow on Parks;
- the flags on the State, Federal and VA jobs tiles.

Up to three share a cluster, taking turns day by day when there are more. Skateland and Foxfire carry their skater and lane on their medium tiles too.

**Today's sky row.** Today adds a row for the sky, from the Sky widget's data:
- the sun's day as an arc, with the sun where it is now (worked out on the device, as the Sundial does);
- tonight's moon drawn at its phase, as a flipbook when it comes into view. From new moon it waxes to tonight's phase, or on a waning night, to full and back down;
- the space station's next pass, as its path across a sky dome.

**Posted hours, not open/closed calls.** Shop, restaurant, pantry, library, Hall of Fame, Pickleball and Skateland tiles show today's posted hours (a holiday's own, when posted), or the posted day off and the next opening. They never show a live "open now". Headings and lead-ins use counts instead of open-now tallies, because a shop's real hours can change without notice.

#### Layout

**No blank spots.** Every cluster's layout is worked out from the tiles it has today. When a tile's data is missing, the others stretch to fill its space. On phones, an odd tile out takes the full width.

**Where the lead-in sits.** On wide screens, a cluster's lead-in turns left, right, then middle from one cluster to the next, for variety. That's on Home and on the tab pages (`pack` and `packChapter` in `site/js/clusters.js`; middle added Dec. 28, 2026). It takes the middle only between two columns no tile runs across. On a tab page, it takes the middle only when that leaves nothing blank. Otherwise it sits at its side. Phones stack as always.

**No repeats.** A lead-in's big fact never shows what a tile beside it already shows (`noRepeat` in `site/js/clusters.js`, Dec. 27, 2026).
- A distinctive number repeats if it's anywhere in a neighbor: a phone, a price, a percent, a time or a number in the thousands.
- A small count repeats only if a neighbor says it with the same word ("over 200 vendors"). So "10 parks" isn't caught by "5–10 PM".
- A fact can carry backups from the same data (`alts`), tried in turn. With none left, the big fact comes off.
- School districts with the same news share one tile ("KCS & CCS Back in Class"). Those tiles step aside when the Winter Break tile is in the cluster, since it already says when each district is back.
- Two tiles with the same big line are flagged in the local preview's console.

**Titles and descriptions.** Tile titles are in title case: "Tonight's Moon", "Wave at the Space Station". Short words like *a*, *the* and *of* stay small inside a title. Words that already carry a capital, like KCS or A's, are left alone. A lead-in's big fact is in title case too ("3 Sisters", "170 Feet"). Every tile's description, and every lead-in's caption under its big number, starts with a capital letter. This is `titleCase` and `capFirst` in `site/js/sections/clustertiles.js`, used on Home, on the pages and in Goldilocks windows.

#### Look

**Neon night.** Each cluster's lead-in, on Home and on its page, is a bright two-tone gradient with black, bold type.
- The type color follows the WCAG contrast rule: black reads at 4.5:1 or better at both ends of every gradient.
- Today is a neon sign instead: a dark tile in one thin neon tube, pink fading to cyan, with light type and larger, bolder Right now lines. It flickers on like a real sign as Home opens, and holds still for visitors who ask for less motion. It's the same in both themes.
- A page's chapters take the cluster's pair turned a shade each, lightened where needed to keep that contrast (`NEON` and `neon()` in `site/js/clusters.js`; Home's pairs in `site/style.css`).
- Each page's Home button is a pill in its page's pair, with a house icon, at the top of the page. It scrolls away with the page. News' is burgundy, at the newspaper's left edge.

**New Year's firework bursts, through Jan. 3, 2027.** A true tessellation, made the way Escher made his: hexagons with every edge bent into the same S-curve, so they still fill the page with no gaps, become swirling bursts in gold, champagne and white, with sparks. Each champagne burst carries "2027" (`?bg=bursts`; stronger in the light theme, where pale gold barely shows). On Monday, Jan. 4, January's snowmen take over on their own (`pageBackground` in `site/js/ui.js`). The share pictures carry the same background.

**January's snowmen, from Jan. 4, 2027.** Another true tessellation: rows of snowmen set half a snowman apart, so each head tucks between the two bellies above it, in three snow whites, with carrot noses, coal buttons and red scarves (`?bg=snowmen`; generator `.scratch/jan.py`, kept out of the repo). The snowmen have no end date: the background stays until a new one replaces it, and never goes back to the Christmas trees on its own.

**Escher XMAS, Christmas 2026.** The page's background until New Year's was the Fieldcrest towel's triangle Christmas trees as a faint, Escher-style tessellation (`?bg=escher`). Upright triangle trees and the towel's upside-down dotted red triangles interlock with no gaps, each trunk reaching into the red below. The others stay a link away, each at a fraction of its old strength:
- `?bg=towel`: the vintage Fieldcrest Christmas towel.
- `?bg=sheet`: the Cannon Mills sheet grid.
- `?bg=none`: plain gray.
- `?bg=trees`: a forest of the towel's triangle Christmas trees, rows of small triangles under a gold star. There's a tall tree, a grove of three, middle-sized trees and a small pair. The next column is the same forest, mirrored and dropped half a step, faint and tone-on-tone.
- `?bg=penrose`: the trees on a Penrose tiling of thick and thin rhombs that never repeat. An upright tree sits in each thick rhomb and a gold star in each thin one, with the tiling's lines faintly stitched in gold. It's one picture, scaled to cover the page.

#### Pages

**Every page in the same language.** City, Schools, Food, Entertainment, Jobs and Shop draw each of their tab's chapters as a cluster. A chapter's lead-in has the chapter's name, a big fact from its own data, its blurb and what's inside. It sits beside the tab's own tiles at the tab's own sizes, so every picture and show stays.
- Each chapter's layout is packed with no blank spots. A neighbor stretches into a gap, and a chapter of large tiles gets a two-column lead-in rather than a stretched picture.
- Each chapter takes a shade of its page's color. Every cluster has its own: Today blue, City indigo, Transit green, Schools school-bus yellow, Food & Drink tomato red, Shop rose, Jobs purple, News burgundy, Entertainment teal blue. Yellow's shades change in lightness, so Schools never turns green or orange.
- A chapter's lead-in carries no list of what's inside, since its tiles sit beside it.
- When every tile in a chapter opens the same window (Police, Restaurant Grades, KTV and other one-widget chapters), the lead-in opens that window too.
- Its big fact is something worth knowing, never a count of the tiles beside it nor a number one of them shows. Each is read from the place's own data. Examples: Cook Cattle Farm's 1860 start, Falls Jewelers' four generations, the 3 Jems sisters, Old Armor's 12 charity brews a year.
- More examples: Skateland's 170 feet of wood floor, Editions' 1920s mill house, the 47% of Kannapolis in Cabarrus County Schools' district.
- Schools' calendars chapter leads with the three districts' own news. It says "School's Out" when all three are out, with who returns when. Otherwise it gives the next day off (with a reason only when all three share it) or the last day of school.
- A timely widget grows ("Right now") and brings its chapter to the top.
- News keeps its front page, under the Home link alone.
- `?pages=0` shows the tabs as they were.

**Transit, the pilot.** /transportation/ is drawn as its chapters: Driving, Buses & Shuttles, Trains & Planes and Commuting. Each is a cluster with a lead-in (a big fact, what's inside), a tall list tile whose place turns chapter to chapter, and glance tiles:

| Chapter | Tall list | Glance tiles |
|---|---|---|
| Driving | The cheapest gas stations | Gas; the cheapest regular against NC and the U.S.; NCDOT's roads; who to call about a pothole |
| Buses & Shuttles | The bus routes that stop here | Rider buses; the routes that stop here; door-to-door rides; the downtown shuttle |
| Trains & Planes | The next six trains | The next train; Concord's nonstops; the farthest one; airport parking |
| Commuting | Where we work | Where we work; who comes in; who lives and works here (Census) |

A timely widget moves its chapter to the top and grows, and a crash's Heads up! takes Driving over. The other pages are still their tabs.

#### Windows and About This Site

**Goldilocks windows.** Named Dec. 26, 2026: "just the right amount of information and legibility and understanding and usability". It's the clusters' language, carried inside a window.
- The window is made of **parts**. Each is a lead-in with one big fact and a line or two, beside a row of glance tiles: one fact, a few words, a picture or a button.
- Parts are packed with no blank spots, and the detail is a tap away.
- Code: `part()`, `gTile()` and `repack()` in `site/js/goldilocks.js`.
- It was built first for Greenways & Trails, then Parks & Recreation and the Works Cited window's About this site.

It's the cure for too much information: when a window grows long, it becomes parts.

**About This Site** ends Home, a cluster like the rest. Its lead-in has the count of official sources and publishers. Then come five moving pictures of what's happening:
- **Works Cited:** a little bibliography page, three real citations at a time from different publishers, each a link to the document, turning over every 7 seconds. Logos, private items and obituaries are left off.
- **Today's harvest:** a dot for each data set, today's lighting up one by one, overdue ones red.
- **Heartbeat** ("It's Alive!"): every 10 minutes the site rearranges itself so what's timely comes first. It's an EKG line, every third beat a much larger one.
- **Source Types:** a waffle of exactly 100 squares, each kind at least one, taking turns through the Works Cited page's eleven kinds, from web pages and APIs to books & papers. A tap opens Works Cited, showing the kind that's lit.
- **Kannapolis News Radar:** its words beside a larger radar (under it, on phones). A beam sweeps over the front page's last two weeks, with a blip for each newsroom's telling of each story. Each newsroom has its own slice, and Kannapolis stories sit inside the middle ring.

Each is in one of the site's cluster colors and moves only by transform and opacity (still for reduced motion). Most open Works Cited. Today's harvest and Heartbeat open How Fresh Is the Data, and News Radar opens the News page.

**The Site Is Alive.** The Heartbeat tile ("It's Alive!") opens the site's public rulebook. It explains in plain words how, when and why Home moves (`site/js/sections/alive.js`, Dec. 27, 2026). Its pictures are drawn from the real rules through `explainHome()` in `site/js/clusters.js`, so they change when the rules do.

**How It Moves** is one moving picture, A Week on Home: a little Home with all nine of its clusters (About This Site aside). It goes through each day's theme: Marketing Monday, Town Hall Tuesday, Work Wednesday, Getting Around Thursday, Friday Fill-Up in the morning and Friday Night Out from noon, and the weekend's fun, food and shops. Then come two marked examples:
- a car crash, where Transit jumps above Today;
- a tornado warning, where the banner rises from the bottom past every cluster to the top.

It moves with the Web Animations API (transform and opacity only) and holds still on Monday for reduced motion. Beside it, **What Moves It** gives the scores in plain words. Every widget scores 0 to 100 for how much it matters right now. Scores climb as something gets closer and are highest for trash, roads and safety; most score nothing.

Under the picture come the rules, most to least:
1. **Urgent**, above Today: a weather warning, a crash or closure, a missing-person alert for our towns, breaking news of a danger still going on, or the Council meeting live.
2. **70 and up**: up under Today, its tile doubled.
3. The day's theme.
4. The clock.
5. What always holds: Today first; News third unless a story moves it; Right Now leaning toward what you open.

Then **The Clock, Hour by Hour** shows who leads each hour of all seven days, by the clusters' own hours alone, before the day's theme. It also shows the site's own timely scores this minute.

**In an Emergency** shows one example of each color, each marked Example, all in the banner on every page:
- a red Tornado Warning;
- a yellow Severe Thunderstorm Watch;
- the state missing-person alerts: an AMBER Alert in amber, a Silver Alert in silver, Missing Endangered in purple.

It also says what goes in the banner:
- both sides of town, checked every 15 minutes;
- a state missing-person alert for our four towns, with the photo and who to call (and Kannapolis Missing above Today);
- advisories stay in Weather;
- never "all clear";
- not a replacement for phone alerts or 911.

### Smart tabs

Every tab arranges itself for the moment, as a story told in chapters. The rules live in `site/js/pulse.js`.

**How widgets are scored.** Each widget's score adds up:

- **How timely it is right now.** Rules read only the widget's own data and the clock. Examples: a holiday pickup delay tomorrow, an event tonight, a City Council meeting today, or live music at Old Armor. Others: the West Avenue Express running, a weather alert, a new council video, gas down this week. Other boards stay on their own tabs, and a meeting drops off once it's over.
- **Its everyday usefulness** (`BASE`).
- **A little extra** for widgets this browser opens often, and for an early place in the saved layout.

[![Schools Winter Break during the break: back-to-school day, early dismissal and days out for Kannapolis City, Cabarrus County and Rowan-Salisbury schools, with kids playing in the snow](https://kannapolistalk.com/share/readme/winterbreak-2026-12-28.jpg)](https://kannapolistalk.com/winterbreak/)

*Schools Winter Break, a timely widget: shown from two weeks before the first district's last day until the last is back, it opens Home's Schools chapter.*

**Chapters on each tab** (`STORIES`, one story per tab):

| Tab | Chapters |
|---|---|
| Home | Weekends open with Sights & Sounds · Eat & Drink · Shop Local. Weekdays: Tonight's Night Sky · At Home · Shop & Eat Local · Getting Around · Sights & Sounds · News · Schools · City Council Meeting (on meeting day) · City Hall · Community · Jobs & Economy · County · State · Federal · About This Site. Also Today holds timely ones that would run alone. **At Home** is Weather plus three that take turns, timely first: Trash & Recycling, the utility bill, drought, water, stormwater, Police, Fire, Public Notices. A daily theme leads: **Marketing Monday**, **Town Hall Tuesday**, **Work Wednesday**, **Getting Around Thursday**, **Friday Night Out** (with **Friday Fill-Up**). Around the Christmas Parade, **Parade Tomorrow** / **Parade Today** opens Home. **Kannapolis Lens** (David Roman's photos) leads Home for a few days after a big new gallery: the parade (Dec. 13–16, 2026), then **Snow Flurries** (Dec. 19–21) |
| City | City Services · Police (its window's glance tiles: Non-Emergency, Dispatch Calls Around the Clock with its clock beside the dispatch calls a day, a tall Most Dispatch Calls with the eight kinds called most, Crash Dispatch Calls, Report It; yesterday's dispatch calls as the lead-in's big fact) · Public Safety (fire and missing) · City Hall · Budget & Taxes · People & Growth (with City Planning: What's Being Built) · Community · Downtown & Parks · County · State · Federal · About This Site |
| Schools | Which District? · School Calendars · School Boards · Students · Work in the Schools · Higher Education |
| News | A newspaper front page (`site/js/sections/frontpage.js`, stories merged by `etl/build_frontpage.py`). The lead, three stories under it, and beside them Have You Seen Them? (Kannapolis Missing), our own story while it's new (Dug Up Here: the Kannapolis Quarry) and the Crossword. Then In Brief, four stories across the page (pinned ones first); From City Hall, Public Notices, the Slide Puzzle, Columns, Restaurant Grades, Obituaries; Police Arrests, a band across the page (the last week's posted arrests by kind of charge as agate with dot leaders, counts only; one arrest can carry several kinds); More News, Tonight's Night Sky and Around Cabarrus. A newsroom's follow-up within three days, with nearly the same headline, joins its first story, and the newer headline leads. Stories rank by freshness, how many newsrooms covered them, original reporting, and how much they're about Kannapolis. A story that concerns a government serving Kannapolis ranks higher, and a change in who leads one ranks near the top. Section labels come from word rules in `TOPICS`. News leaves after 14 days and City releases after 30; announcements of past events aren't shown. When newsrooms carry different pictures of one story (compared by difference hash), it shows two side by side. Every picture is credited under it to the newsroom it came from ("Photo via Salisbury Post"), since the feeds carry no captions. **Pinned stories** (`data/manual/frontpage_pins.json`) sit first in In Brief, with a pushpin, until removed |
| Food & Drink | Coffee & Tea · Eat · Winery, Brewery & Pub · From the Farm & Pantry · Restaurant Grades · Food Help |
| Entertainment | KTV · Literary Pursuits (Editions, the Cabarrus County Public Library) · Shows & Events (Upcoming Events, the Gem, the Swanee, Old Armor Events) · Kannapolis Lens (RomanDA Photography) · Hometown Music (Kameron Marlowe, George Clinton, The Joe Davis Band) · NC Music Hall of Fame · Kannapolis Time · Games & Getting Out (parks, Greenways & Trails, Cannon Ballers, Foxfire Lanes, Skateland, Carolina Pickleball Club, Putthaus) · Listen (K-Town Connection) |
| Jobs | Built from the employer list (`jobsStory`): Job Market · Public Service (City, county, State and federal) · Schools · Health Care · Colleges & Universities · Industry (plants, warehouses and construction) · Retail & More · KANDEX |
| Transportation | Driving · Buses & Shuttles · Trains & Planes · Commuting |
| Shopping | Fashion · Downtown Kannapolis · Around the Area · Kannapolis Antiquing · Local Merch |

- **City** carries every widget powered by City of Kannapolis data (per `sources.csv`). That includes City-run events, parks, the Gem and Swanee theaters, West Avenue Express and City jobs.
- **About This Site** always comes last (`last`).
- **Rising chapters:** `rises` moves a chapter up to just under the opening one while one of its widgets is that timely. Home's News rises at 40: several newsrooms on one Kannapolis story, a new Kannapolis story from the Compass, a City closure notice.
- **Dated chapters:** `leads` puts a chapter first between two dates, and `during` changes it between two dates. From Thanksgiving through Cyber Monday (Nov 26–30), Home's Shop & Eat Local leads as **Cyber Monday**. It shows stores with goods only (Elle's Tique, 3 Jems, Sweetest Beginnings, CARDIACS, Editions; no food), and the food and drink places move to Sights & Sounds.
- **Fixed sizes:** a chapter's `big` list keeps a widget large whatever its score (City Council; Flights; Water and Stormwater on City; Provisions in Eat). Its `small` list keeps one in the smallest spot (Council Videos).
- **New widgets:** for a widget's first 7 days (`NEW_WIDGETS` in `pulse.js`, each with the day it went live), its colored tab reads **NEW** on every tab. The label has a glow and a passing shine (still under reduced motion). The widget goes first in its chapter, in the biggest slot. On Home it always joins its own chapter and is never the one a chapter's cap leaves out. There's no separate "new" chapter: every new widget also belongs to one of Home's regular chapters.

**Tab-specific rules:**

- **Shopping:** a shop scores for its dated event (70 on the day, 50 the day before) and a holiday closing today (55). It also scores for opening early, staying late or closing early today (35–40), and gets a small edge during its posted hours (12).
- **Shopping and Food & Drink:** when nothing is timely, Right now suggests dinner instead of "Nothing out of the ordinary". It's an in-stock cut from Cook Cattle Farm's store, a different one each day (`quiet`), opening the farm's window.
- **Jobs:** an employer's score is its number of openings, boosted by openings first seen in the last week. `build_jobs.py` records each opening's `first_seen` across weekly harvests. Listings show a New tag, and the window has a New this week filter. The pinned School Bus Drivers widget keeps its top-right corner in the lead chapter.

**Layout:**

- The chapter holding the most timely widget leads; the rest keep their order. Each chapter has a heading and a one-line lede: its most timely reason, or what it covers.
- Within a chapter, the best-scored widgets take the biggest slots, in golden-ratio proportions (about 1 large : 1.6 medium : 2.6 small), packed into 4×2 bands with no gaps. The large feature alternates left and right from band to band.
- A chapter that would end on a lone medium tile, half a row empty, brings in a widget left out that day to fill it. In Schools, that's the School District Map beside the third calendar.
- The lead chapter opens with two large tiles side by side. Only something like a weather alert takes the full width.
- On a phone, each chapter opens with one or two full-width mediums, then pairs of smalls.
- Blank spaces you add to Home in Edit become pauses at chapter ends, spread by the golden ratio.
- A widget taken off Home only comes back for something timely.

**Right now.** A line above the chapters lists the top reasons (each opens its widget), and timely tiles glow. The arrangement rechecks every 10 minutes.

**Published vs. local.** Every tab is always Smart. The Edit button (to arrange tiles and "Save as default") appears only on the local preview: `./serve.sh` on localhost or the LAN, the same rule that keeps Google Analytics off there. The Smart | Mine switch is off for now (`mineMode` in `site/js/os.js`).

**Adding a story** to another tab is one entry in `STORIES`.

## Testing on your phone

```bash
./serve.sh
```

It prints the address to open on your phone (for example `http://192.168.1.20:5180`). Each page load rebuilds first if anything in `site/` or `data/` changed, so **just reload the phone to see edits**.

`serve.sh` uses macOS's built-in, Apple-signed Python, because the macOS firewall silently blocks phone connections to unsigned programs (Homebrew Python or Node). You can also AirDrop `dist/index.html` to the phone.

**Phone sizes.** Visitors' phones run from 320 to 440 px wide. Google Analytics, Dec. 2026: most are 390–440, and about 5% are 320 (the first iPhone SE, or Display Zoom). Everything is checked at 320, 375, 390 and 440.
- Phones get two tile columns with 200 px rows. Rows are taller on narrow screens, because their tiles wrap more lines: 220 px at 380 and under, 244 px at 345 and under.
- Wide grids give way rather than push a window sideways (`minmax(min(260px, 100%), 1fr)`).
- The top bar's buttons fit at 320. The theme switch shows just ◐ at 430 and under.

## Sourcing

Every fact on the dashboard is cited and verified. The rules:

- **Cite every source.** Each one has a row in `data/manual/sources.csv`, and a widget links the source where it shows the fact. The list shows in the Works Cited window and at /works-cited/, and in full in [SOURCES.md](SOURCES.md).
- **Verify against the source itself, read in full.** Search-engine summaries, snippets and second-hand reports don't count. A page that can't be read (blocked, or behind a login) isn't worked around: someone reads it in a browser, or the detail is left out.
- **Say whose judgment, and for when.** A claim names its source and period: "2025 water report", "State record via EPA, data as of Oct 7, 2026". Official records (State and federal data) come first, then the City's own releases, then news reports.
- **Hand-entered data says where it came from.** A file in `data/manual/` carries a source note (`_source` or `source`): the document, its date, and how it was checked. **Machine-parsed** means read by a script, then checked by hand.

[![Tonight's Night Sky: a sky map facing south with the moon, Saturn and Fomalhaut, the moon's phase, when it gets dark, the planets and the Ursids](https://kannapolistalk.com/share/readme/sky-2026-12-17.jpg)](https://kannapolistalk.com/sky/)

*Tonight's Night Sky, built from the U.S. Naval Observatory, JPL and NASA.*

## Works Cited, freshness and privacy

**Works Cited** lists every source in `data/manual/sources.csv`, set like the last page of a paper: cream paper, serif type, hanging indents. It's in the Works Cited window (`#about`, once called About the Data) and on its own page, **https://kannapolistalk.com/works-cited/**.
- **Styles.** Tabs pick MLA, APA or Chicago. Each style names its list its own way: Works Cited, References, Bibliography.
- **Kinds.** Show picks one of eleven kinds: web pages, APIs, maps & GIS, RSS feeds, data files, documents, books & papers, news & posts, video & audio, code, and pictures & logos. They're folded from the CSV's ~70 formats by `kind_of`, mirrored by `kindOf` in `site/js/clusters.js`.
- **Finding.** Search narrows the list. An A–Z strip runs down the paper's edge and stays in view while scrolling.
- **Each citation** has a Copy button (italics kept for Word and Docs) and a note on what we use it for.

**Footnotes.** They're what was once "Things to know": two counties, survey estimates, nominal dollars, adopted not actual, and the budget's own notes from budget.json.
- Each is tied to the sources it concerns. A superscript on a citation jumps to its note, and the note's ↩ Back returns to the citation you came from.
- Each style numbers them its own way: MLA and Chicago "1.", APA a bold heading and superscript numbers. Each note's first line is indented.
- They sit at the end in every style. That's a choice: MLA and Chicago would put them before the list.
- They go into every download: as Footnotes after the list in Word and text, and as the note's words in the .ris, .bib, CSL-JSON and CSV.

**Downloads** follow the style and kind:
- Word (`.rtf`, double-spaced with hanging indents) and plain text;
- `.ris` (Zotero, EndNote, Mendeley) and `.bib` (BibTeX);
- CSL-JSON and CSV;
- Print or save as PDF.

**For programs.** `/works-cited.json` (CSL-JSON) and `/works-cited.csv` sit at fixed addresses, linked from the page's head. The page carries schema.org `Dataset` JSON-LD and is in `sitemap.xml`. The files are named in `robots.txt` and `llms.txt`.

**How it's built.** `etl/build_workscited.py` writes it all into `dist/` at each build, and citations are formatted there only. `site/js/sheet.js` shows, filters, copies and points the downloads. `site/sheet.css` is the paper, shared by both.

**Dates.**
- **Accessed**, for a source read on a schedule: the day its widget's data was last built from it (the `generated` date of each widget in its `widgets` column).
- **Accessed**, for a hand-kept source: the day its row was added to `sources.csv` or last pointed at a new URL, from git history. The deploy checks out the whole history for this. A shallow copy gives no date rather than a wrong one.
- **Published:** a date the title gives, like a news story's day, an ordinance adopted or a calendar revised. Never a death, a swearing-in, an event's day, a day we read it, or a release still to come.
- Otherwise APA writes (n.d.), with "Retrieved …, from" for pages that change.

**Titles** in the bibliography drop our own asides in parentheses: which pages we read, "provided to the dashboard", or a date now in its own place. They also drop a leading publisher name already in the citation. `sources.csv` keeps the full wording, and the downloads' `id` ties each back to it.

**About this site.** The Works Cited window ends with it (moved below the list Dec. 28, 2026). It's a Goldilocks part (`site/js/goldilocks.js`): a lead-in with the count of official sources, then six glance tiles:
- **In the news:** the Salisbury Post story.
- **Spot a problem?:** email a correction.
- **How fresh:** opens How Fresh Is the Data.
- **Privacy.**
- **About you?:** corrections and removal.
- **Open source:** what GPL-3.0 allows and asks, from its sections 4 and 5. The code is free to use, change and share, with its copyright notice and license kept. Every source still belongs to its publisher.

**How Fresh Is the Data.** It's had its own window since Dec. 26, 2026 (out of Works Cited). It lists every data set with when it was last read, its schedule and its status, overdue first. Three numbers sit on top: read today, read every day, and overdue. Home's Today's harvest and Heartbeat open it, and so does the footer's "Data refreshed" date. The Source Types and Works Cited tiles open Works Cited.

**Privacy page.** `site/privacy/index.html` (**https://kannapolistalk.com/privacy/**), linked from the Works Cited window and the footer. It covers Google Analytics, what's saved only in the browser, outside content, Search Console, feedback email, and **Corrections and removal** (`/privacy/#corrections`). An obituary or photo comes down on a family's or owner's request. The page is written from what the code does: keep it true when the site starts collecting or storing something new.

**Back and Home pills.** Privacy and Works Cited, as pages of their own, carry a sticky pill like the tab pages' (in About's neon colors). Arriving from the site, it reads ← Back and returns to where you were (the Works Cited window). From anywhere else, it reads ← Home and goes Home. Tiles that open the site's own pages open them in the same tab.

## Widgets and sources

[![Kannapolis Crossword: Lady Town, 22 clues for the streets named for women off Lane Street, with the blank grid](https://kannapolistalk.com/share/readme/crossword-2026-12-28.jpg)](https://kannapolistalk.com/crossword/)

*A Kannapolis Crossword puzzle, Lady Town (Dec. 19, 2026; clues and blank grid only, answers are never given away).*

**The most opened.** Besides Fire, Winter Break and the Crossword above, these were among the widgets the most people opened in the 30 days to Dec. 28, 2026 (Google Analytics). Pictures taken from the live site that day.

| | |
|---|---|
| [![NCDOT Incidents: a map of Kannapolis and I-85, no crashes or closures, and the roadwork coming up](https://kannapolistalk.com/share/readme/incidents-2026-12-28.jpg)](https://kannapolistalk.com/incidents/) | [![Kannapolis Quarry: the Dec. 17 blast that neighbors felt, confirmed by Martin Marietta, on a seismometer 42 miles away](https://kannapolistalk.com/share/readme/quarry-2026-12-28.jpg)](https://kannapolistalk.com/quarry/) |
| **NCDOT Incidents:** 81 people | **Kannapolis Quarry:** 63 people |
| [![Gas Prices: the cheapest regular near Kannapolis, the regular and diesel lists, a map, and aviation fuel](https://kannapolistalk.com/share/readme/gas-2026-12-28.jpg)](https://kannapolistalk.com/gas/) | [![KTV: Kannapolis Talk Television, a cable guide and the K-Town Cable channel list from 2 to 13](https://kannapolistalk.com/share/readme/ktv-2026-12-28.jpg)](https://kannapolistalk.com/ktv/) |
| **Gas Prices:** 55 people | **KTV:** 33 people, the second most this week |

| Widget | Source | Updated |
|---|---|---|
| Kannapolis Police | Goldilocks since Dec. 28, 2026, trimmed Jan. 1, 2027: four parts, each a lead-in with one big fact and glance tiles (Reach Police: 911, the non-emergency line, Records, Report It Online, the chief, then the department's other links in one card; Police Dispatch Calls: around the clock, most called; Arrests: most common, drunk driving; Crime in 2026), each with its detail underneath (dispatch calls by kind, the top ten and the rest together; the top five arrest charges). [KPD web page](https://www.kannapolisnc.gov/KPD): 911 and non-emergency numbers, online services, notices; serious-crime counts from KPD's quarterly crime reports (PDFs); the chief's photo from the City org chart; **Police Dispatch Calls, Day by Day** from KPD's public [dispatch log](https://kannapolisnc.policetocitizen.com/CADCalls) (CAD calls: calls from the public and officers' own stops, like traffic stops) on Police to Citizen: calls each day and what they were about, counted by kind (counts only, never addresses, so no home is pointed to; a dispatch call is a record of police work, not a confirmed crime); **Arrests** from KPD's public [Recent Arrests list](https://kannapolisnc.policetocitizen.com/RecentArrests/Catalog) on Police to Citizen: arrests a day, what they were for (plain kinds of charge and the top charges in plain words) and drunk driving arrests by hour and by day, over about six months (counts only: no names, photos, ages, race, sex or case numbers; an arrest is a charge, not a conviction) | **Machine-parsed**: `data/manual/kpd.json`, `kpd_part1_crimes.csv`, `kpd_quarterly.csv` (checked against each report's total). **Automatic, daily**: `etl/build_policecalls.py` counts each whole day in the portal's four-day window and keeps the history (400 days); `etl/build_arrests.py` counts each whole day the arrest list reaches (about the last 1,050 arrests) and keeps the history (800 days) |
| Kannapolis Fire Department | [KFD web pages](https://www.kannapolisnc.gov/kfd): 911 and KFD numbers · resident programs · after-a-fire forms · the five stations on a map, with a nearest-station finder (on device) · the chief's photo, from the City org chart. A Waze card tells about HAAS Alert warnings from the trucks, from KFD's Facebook post | **Machine-parsed**: `data/manual/kfd.json` |
| Kannapolis Cannon Ballers | Team's [2027 schedule](https://img.mlbstatic.com/milb-images/image/upload/milb/kljjd0xd8n8fto71x49u.pdf) (image PDF): next home game · home stands · month calendars · add-to-calendar. Team News comes from the team's [MiLB.com news feed](https://www.milb.com/kannapolis/feeds/news/rss.xml): announcements and features with photos, and the six newest game recaps. Others' notices are left out | Schedule: **machine-parsed**: `data/manual/cannonballers_2027.csv` (checked: 132 games, 66 home). News: automatic, daily |
| Pay Utility Bill | City [Customer Service & Utility Billing](https://www.kannapolisnc.gov/customer-service): every way to pay, card-fee and due-date calculators (on device), help | **Machine-parsed**: `data/manual/utility_billing.json` |
| Parks & Recreation | City [Parks & Recreation](https://www.kannapolisnc.gov/parksandrec) pages, in the Goldilocks style: each section a lead-in with one big fact and a row of glance tiles (`site/js/goldilocks.js`, shared with Greenways & Trails). It has a park finder by amenity in the lead-in · the map · a tile per park, with its locator map and amenities · nearest park (on device) · Loop the Loop (the City's walking program: a mile a day, logged in the Be Well app for prizes each quarter; the next steps deadline counts down and turns to "New year" when the year's last has passed; the Downtown and school loop maps; the "+2" email that signs up a dog) · sports and programs · reserve and rent · rules and ways to help · the office. A tap on a park shows it on the map with everything the City says. At the holidays: [A Kannapolis Christmas](https://www.kannapolisnc.gov/christmas) and [Winterland Express](https://www.kannapolisnc.gov/winterland-express) status. A night the City closes the lights for weather goes in `holiday.weather_closed`, and the site says "Closed tonight". Between seasons the splash pad and the carousel and train show "Closed", a hanging "Closed for the season" sign that swings once, and the month they reopen (the next season's start, or the month the last one opened until the City posts it) | **Machine-parsed**: `data/manual/parks.json` (locations: Census geocoder, Cabarrus County GIS) |
| Greenways & Trails (Entertainment, Home) | The [Carolina Thread Trail](https://www.carolinathreadtrail.org/) in Kannapolis: the segments open and planned around the city. They're read weekly from the [Catawba Lands Conservancy's public map](https://catawbalands.org/where-we-conserve/map/) (its ArcGIS layers; `etl/build_trails.py`) and drawn over the city limits. A segment counts as in Kannapolis when most of it lies inside them. **The window** has a map (open in green, planned dashed) and each trail as a tile, with a little locator map over an aerial picture. The pictures are the USGS National Map's public-domain orthoimagery: one small picture per map, saved weekly at its exact frame by `etl/build_sat.py` (also under Parks' park tiles). Four trails have a page on the [Thread Trail's map](https://www.carolinathreadtrailmap.org/trails): Irish Buffalo Creek, Lake Corriher, Buffalo Creek and Pharr Family. For those, the window shows the amenities the page lists (restrooms, parking spaces, dogs, bikes, accessibility, fees, difficulty, hours), read weekly with the routes. A page that fails keeps last week's. Each also shows one photo from its page, with the credit it gives (a small copy made at build time). Then come the planned corridors, the conservancy's two Cabarrus preserves with public trails (Buffalo Creek and Pharr Family), and the Thread Trail's own figures (hand-kept in `data/manual/trails.json`). **Parks & Recreation** shows its greenways the same way, and links back. It has a lead-in that opens this window and Irish Buffalo Creek's photo. Each City greenway gets a tile, with its locator map and the City's parking advice. On Home, a "Take a walk" glance tile in Entertainment. |
| Parade Road Closures (Transportation) | The Christmas Parade's road closures from the City's [Christmas Parade](https://www.kannapolisnc.gov/christmasparade) page: West Avenue, Main Street and Laureate Way on a street map (amber until closed, then red), no-parking and towing, parking, reopening. Lines follow the parade on OpenStreetMap streets. Shown three days ahead through parade night | **Machine-parsed**: `data/manual/parade.json` |
| Christmas Parade | The City's [Christmas Parade](https://www.kannapolisnc.gov/christmasparade) page and parking map: date and time · route and staging map · closures · parking. The 120-entry line-up comes from the City's [line-up PDF](https://www.kannapolisnc.gov/Portals/0/Kannapolis/Christmas%20Parade%20Line%20Up%202026.pdf), with bands picked out, entries with a widget linked, and contact names left out. Shown mid-November through parade night | **Machine-parsed**: `data/manual/parade.json` (lines: OpenStreetMap; places: Census geocoder) |
| The Gem Theatre | [gem-theatre.com](https://gem-theatre.com/Tickets) ticket page (scraped; adapted from kannapolis-movies): now showing, coming soon, special screenings, prices, policies | Automatic, daily |
| The Swanee Theatre | Swanee's public [events feed](https://swaneetheatre.com/events/) (WordPress Events Calendar API), [weekly happenings](https://swaneetheatre.com/weekly-happenings/), [rental info](https://swaneetheatre.com/rent-the-swanee/) | Shows: automatic, daily. Weekly/rental: **machine-parsed** (`data/manual/swanee.json`) |
| Made in Kannapolis | Featured maker: [Old Armor Beer Company](https://www.oldarmorbeer.net), a veteran-owned brewery at 211 West Ave. Beers · taproom hours with open-now (on device) · Pay It Forward board · contact. Upcoming live music comes from the [calendar on its Weekly Schedule page](https://www.oldarmorbeer.net/events-1) | Live music: automatic, daily. Everything else: **machine-parsed** (`data/manual/made.json`) |
| Kameron Marlowe (Entertainment: Hometown Music) | Kannapolis' country singer. His self-titled album (Jan. 22, 2027), with a countdown and Apple Music link · songs with Apple's 30-second previews · the tracklist · his newest videos (YouTube no-cookie player, Shorts left out). Every show ahead comes from his site's tour list, with Carolina dates marked. Then his Kannapolis story (A.L. Brown, The Voice, the Cannon Ballers' Local Legends night) and his albums. An animated acoustic guitar (drawn for the site) sits behind the tile. Timely around album day, a Carolina show or a new song. Sources: [Apple Music](https://music.apple.com/us/artist/kameron-marlowe/1467288596) (iTunes Search API), [YouTube](https://www.youtube.com/kameronmarlowe), [his tour list](https://www.kameronmarlowe.com/#tour), [The Country Note](https://thecountrynote.com/in-the-news/kameron-marlowe-makes-his-name-known-with-self-titled-album-arriving-january-22-2027/), [The Music Universe](https://themusicuniverse.com/kameron-marlowe-announces-2027-take-you-down-with-me-tour/), [That Eric Alper](https://www.thatericalper.com/2026/11/11/kameron-marlowe-celebrates-new-self-titled-album-kameron-marlowe-with-three-special-shows/), [Wikipedia](https://en.wikipedia.org/wiki/Kameron_Marlowe), [Cannon Ballers](https://www.mlb.com/milb/kannapolis/news/country-music-star-kameron-marlowe-coming-home-to-kannapolis) | Music, videos, shows: automatic, daily (`etl/build_marlowe.py`). Release shows, tour span, hometown facts: **hand-kept** (`data/manual/marlowe.json`) |
| George Clinton (Entertainment: Hometown Music) | The Godfather of Funk, born in Kannapolis. His Kannapolis story: Lowe Avenue in New Town, and his father at Cannon Mills. His 2023 visit to G.W. Carver Elementary · the NC Music Hall of Fame (his 2009 class and 2026 Eddie Ray award) · seven classics with Apple previews · his newest releases · the Mothership at the Smithsonian · honors · his NPR Tiny Desk and live videos · shows. Timely on his birthday (July 22), a new release or a show. Sources: [NC Music Hall of Fame](https://northcarolinamusichalloffame.org/inductee-item/george-clinton/), [KCS on Facebook](https://www.facebook.com/kcs.nc/posts/kannapolis-born-funk-musician-george-clinton-stopped-by-gw-carver-elementary-sch/1015025369839126/), [Oxford American](https://oxfordamerican.org/magazine/issue-103-winter-2018/can-we-get-to-that), [UNC Libraries](https://blogs.lib.unc.edu/ncm/2011/07/22/), [Rock & Roll Hall of Fame](https://rockhall.com/inductees/parliament-funkadelic/), [Smithsonian NMAAHC](https://www.si.edu/object/mothership%3Anmaahc_2011.83.1.1-.9), [Wikipedia](https://en.wikipedia.org/wiki/George_Clinton_(funk_musician)), [Jam Cruise](https://jamcruise.com/lineup/), [YouTube](https://www.youtube.com/GeorgeClinton), [NPR Tiny Desk](https://www.youtube.com/watch?v=IxAcW7zgAD4), Apple Music | Previews, releases, videos: automatic, daily (`etl/build_clinton.py`). Story, honors, shows: **hand-kept** (`data/manual/clinton.json`) |
| The Joe Davis Band (Entertainment: Hometown Music) | A guitar rock power trio from Kannapolis, in its own words, with Joe Davis and his Gibson on the tile, under stage lights that sweep the tile. Songs to hear with Apple's 30-second previews (Test the Line first, the song the band's own site plays) · every album · its newest YouTube videos. The albums are Apple Music's plus the three only on Bandcamp. The Blue and the Gray (2022) is the newest, with its tracklist. Previews, releases and videos are read daily (`etl/build_joedavis.py`). The band's words and the Bandcamp albums are hand-kept in `data/manual/joedavis.json`. Sources: [the band's Who We Are page](https://thejoedavisband.com/who-we-are/), [Bandcamp](https://thejoedavisband.bandcamp.com/), [Apple Music](https://music.apple.com/us/artist/the-joe-davis-band/253822559), [YouTube](https://www.youtube.com/@THEJOEDAVISBAND) |
| Kannapolis Crossword (News; Home's News chapter) | Crosswords made from Kannapolis street names. The newest is first on the tile, the News front page and the share picture; earlier puzzles are listed in the window. **Car Town:** the car-named streets off S Ridge Ave. Clues come from each brand's Wikipedia article, with a street map that lights each solved street. **State Town:** 21 state-named streets off US 29. Clues come from each state's Wikipedia article, plus a US map where solved states fill in. **Lady Town:** 22 women-named streets off Lane St, east of N Cannon Blvd. Clues come from Wikipedia articles on famous women, and Hurricane Hazel for HAZEL. Iris Ave and Iris Cir are one answer; a word's `also` lists more streets it lights. Play in the window with Check, Reveal and Start over; progress stays in the browser. No answer is ever given away in a tagline, description, source title or another clue. Each puzzle has its own share page, `/crossword/<slug>/`; `/crossword/` is the newest. **To add one:** add an entry to `puzzles` in `data/manual/crossword.json` (slug, title, published, tagline, intro, share, words, sources; optional map fields). Then run `python etl/run_all.py crossword` (`etl/build_crossword.py` lays out the grid), and update the crossword line in `share_descriptions.json` | **Hand-kept**: `data/manual/crossword.json` (street lines from TIGERweb and Cabarrus County centerlines; the State Town and Lady Town names are the site's own) |
| Kannapolis Slide Puzzle (News; Home's News chapter) | Sliding-tile puzzles made from photos of Kannapolis, newest first on the tile, the News front page and the share picture. The first, **Snow Dale**: David Roman's photo of the Dale Earnhardt statue in the snow (RomanDA Photography). 3×3, 4×4 or 5×5; Peek, Numbers, Shuffle; best times kept in the browser. Every puzzle credits its photographer with a Buy this photo link. Share pages at `/slide/<slug>/`; `/slide/` is the newest. **To add one:** a square photo in `site/photos/puzzles/`, an entry in `data/manual/slide.json` `puzzles`, then `python etl/run_all.py slide`, and update the slide line in `share_descriptions.json` | **Hand-kept**: `data/manual/slide.json` |
| Kannapolis Quarry (News: a "Dug Up Here" box at the top of the front page's right column for its first week, and its own chapter; Home's News chapter) | A one-time story, written for neighbors: the Dec. 17, 2026 Kannapolis Quarry blast. It was caught on the public seismometer in Gilead, 42 miles away: the first shake, the second shake, and the boom through the air. Martin Marietta confirmed it, and is quoted with their reply. **The window** draws the recordings itself (SVG, light and dark; tap or point for the time). It maps the quarry and the six stations that were listening (MapLibre; tap a station for what it picked up), with a table of their distances and arrival times. It ends with a card for the quarry from Martin Marietta's facility page: their logo, address, hours, phone, contacts and the products it sells. Every source cited. Right now for its first three days. Martin Marietta doesn't share blast schedules in advance, so there's no upcoming-blasts feed | **Hand-kept**: `data/manual/quarry.json`, with the Gilead recordings (EarthScope, N4.W57A) reduced once with ObsPy |
| NC Music Hall of Fame (Entertainment: its own chapter, after Hometown Music) | The Hall in Kannapolis: today's posted hours · free admission · visiting rules · a spotlight on Eddie Ray (1926–2026, its first executive director) · a map of North Carolina with every inductee's hometown · inductees from within 30 miles · the newest class · events and news. **Birthdays:** today's or the next on the tile, and the next six weeks in the window. On the day, Right now says "Happy Birthday" with a ▶, and the widget's Facebook picture becomes a birthday card. **Apple Music previews:** only for inductees pinned by hand to one Apple track id, so a same-name artist can't slip in. **Watch:** the Hall's newest [YouTube videos](https://www.youtube.com/@NorthCarolinaMusicHallofFame/videos), a series in part order, played on tap | Inductees, photos, events, news: automatic, daily from the Hall's site (`etl/build_ncmhof.py`); videos from its YouTube channel's public feed, daily. Hometowns, Apple ids, newest classes, birthdays (the Hall's bios, else Wikidata): **hand-kept** (`data/manual/ncmhof.json`); places from the Census Gazetteer |
| Old Armor Events | What's on at [Old Armor Beer Company](https://www.oldarmorbeer.net) (211 West Ave), day by day: trivia · karaoke · open mic · game watches · live music. It's read from the [calendar on its Weekly Schedule page](https://www.oldarmorbeer.net/events-1), with taproom hours and open-now | Automatic, daily |
| Elle's Tique (Shopping tab) | The women's boutique at 109 West Ave. New arrivals and announcements come from [ellestique.com](https://ellestique.com) (Shopify; one request a day). Also: hours with open-now · categories · payment plans · shipping · the owner's About blurb | New arrivals: automatic, daily. Details: **machine-parsed** (`data/manual/ellestique.json`; posted hours checked daily) |
| 3 Jems Boutique (Shopping tab) | The women's boutique at 147 West Ave, run by sisters Jenna, Emilee and Meredith. The Sister's Picks of the Week and announcements come from [3jemsboutique.com](https://www.3jemsboutique.com) (Shopify; one request a day). Also: hours with open-now · contact · shipping · the sisters' story | Picks: automatic, daily. Details: **machine-parsed** (`data/manual/jems.json`) |
| Sweetest Beginnings (Shopping tab) | The mama, baby & gifts boutique, now at 349-B Copperfield Blvd, Concord. Products come from [shopsweetestbeginnings.com](https://shopsweetestbeginnings.com) (Shopify; a few pages a day, stopping at a 429). Also: its shipping notice · hours with open-now · any dated store event | Products: automatic, daily. Hours, address, events: **machine-parsed** (`data/manual/sweetest.json`; checked daily) |
| CARDIACS Sports & Memorabilia (Shopping tab) | The sports-card and memorabilia shop at 133 West Ave: Just Released products, notices and posted holiday hours from [thecardiacs.com](https://www.thecardiacs.com) (Shopify; one request a day), and the store's address, hours and phone from its [Locations](https://www.thecardiacs.com/pages/locations) page | Products, notices, holiday hours: automatic, daily. Store details: **machine-parsed** (`data/manual/cardiacs.json`) |
| The Spice & Tea Exchange (Shopping tab) | The spice and tea shop at 102 S Main St. Weekly and holiday hours, a storefront photo, phone and email come from its [store page](https://www.spiceandtea.com/a/store-locator/kannapolis.html) (one request a day). The chain's product pages refuse automated readers, so there are no products | Hours: automatic, daily. Details: **machine-parsed** (`data/manual/spicetea.json`) |
| Cook Cattle Farm (Shopping tab) | The 7th-generation family farm (est. 1860) on Old Concord/Salisbury Road: in-stock products with prices from its [farm store](https://cookcattlefarm.com/store) (one request a day), meat store hours, bulk meats, contact | Products: automatic, daily. Details: **machine-parsed** (`data/manual/cookcattle.json`) |
| Provisions on Main Market & Deli (Shopping, Entertainment) | "The POM" at 1111 S Main St. Events come from its [home page](https://www.provisionsonmain.com); a day it lists as CLOSED counts as closed in its hours line too. The [Deli Menu](https://www.provisionsonmain.com/deli-menu) comes with prices (two requests a day). Also: today's special · open now · photos · the owners' story | Events and menu: automatic, daily. Details: **machine-parsed** (`data/manual/provisions.json`) |
| Spilling the Southern Tea (Food & Drink) | Erin's videos of local restaurants, businesses and events, and how to ask Erin to promote a business (phone, email): [TikTok's creator profile embed](https://developers.tiktok.com/doc/embed-creator-profiles) (her newest, up to ten), loaded only after a press; her videos aren't read or stored | **Hand-kept**: `data/manual/southerntea.json`; the videos load live |
| B&K Tea Cafe (Shopping, Entertainment, Home) | The bubble tea cafe at 103 West Ave (est. 2020). Its four most popular drinks, with photos · the full menu, with small and large prices and customer favorites · sugar and ice levels · toppings and mochi. The menu has milk tea, fruit tea, special teas, matcha and Vietnamese cream coffees. It's read from [bkteacafe.com](https://www.bkteacafe.com) and its menu boards. A pickup order button opens its [Square store](https://bk-tea-and-coffee-company.square.site/?location=LM70TE8CHMHC2). Address and phone are from Explore Cabarrus. Hours aren't posted, so the widget says to call | **Machine-parsed** (`data/manual/bktea.json`; the menu is on images on the cafe's site) |
| Putthaus (Entertainment, Home) | "Putts & Pints", indoor 18-hole mini golf and golf simulators at 239 West Ave: today's posted hours (daily 10–10), today's mini golf rate (weekday or weekend; 3 and under free), the challenge hole, ways to play, course and simulator photos, simulator booking ([Booked Bays](https://bookedbays.com/client/putthaus)) and the party request form, from [putthaus.net](https://www.putthaus.net) | **Machine-parsed** (`data/manual/putthaus.json`) |
| Surcee Scents (Shopping, Home) | Stacy and Shannon's hand-poured coconut-soy candles, from their Candle Studio at 818 S Main St in Midway (by appointment; candle parties). A mix of candles, gift sets, home fragrance, sale candles and accessories, with prices and pictures, from the [All Products](https://www.surceescents.com/category/all-products) pages of surceescents.com (read daily). Also: shop-by-category links · where else they're sold | Automatic, daily |
| Bonsai Kitchen (Food & Drink, Home) | Modern Asian and sushi at 930 Floyd St, just outside Downtown. Today's posted hours: lunch 11 AM–2 PM and dinner 5–8 PM on weekdays, closed weekends. The **Kannapolis Roll** ($14), build-a-plate prices by protein, the dishes, appetizers, soups, all the sushi rolls with prices, dine in / take out / pick up, and both menu pages as pictures. Sources: [bonsai-kitchen.com](https://bonsai-kitchen.com) (address, photos, menu) · its [Facebook page](https://www.facebook.com/bonsaikitchennc) and Google listing (hours, phone) | **By hand** (`data/manual/bonsai.json`), Dec. 30, 2026 |
| Eat Cakes Bakery (Food & Drink, Shopping, Home) | The downtown bakery at 141 West Ave (owner Donna). Today's posted hours, from its Facebook page. **How to order:** cakes, cupcakes, full cheesecakes and cookie cakes on its [Bakesy page](https://bakesy.shop/b/eat-cakes-bakery) or by phone; everything else by phone; no orders by message. Also: starting prices · sizes and flavors · the order minimum · deposit · lead time · rush fee · the featured cinnamon roll pan · a gallery of its cakes. Address from [Explore Cabarrus](https://www.explorecabarrus.com/businesses/eat-cakes-bakery/) | Prices, sizes, flavors, policies and the featured item: automatic, daily. `etl/build_eatcakes.py` opens the public Bakesy page in a headless browser with the honest User-Agent, in the Refresh jobs workflow. Bakesy's data server asks automated readers out, so it isn't called directly. Hours, address, photos: **hand-kept** (`data/manual/eatcakes.json`) |
| Girl Grind Beverage Co. (Shopping, Entertainment, Home) | The walk-in and drive-thru drink shop at 806 S Main St (corner of Bethpage Road). Best sellers with photos · the month's signature drinks (espresso or chai, energy, fizzy) · coffee, milkshakes and smoothies · build-your-own fizzy · the monthly vendor market. It's read from its [website](https://swansoncreate.wixstudio.com/girlgrind) and menu boards. Hours come from the shop's posts: its January 2027 post gives regular hours (closed Mondays, Tuesday to Friday 8 to 5, Saturday and Sunday 9 to 5) and a calendar (closed Jan. 1, a new menu Jan. 2, a Sip & Shop Jan. 10, 11 to 4). The tile shows today's posted hours and the window the week and the calendar's days ahead, while the calendar covers today (through Jan. 31); after that, the widget says to call. Once the month passes, the signature drinks are labeled as the last posted | **Machine-parsed** (`data/manual/girlgrind.json`; the menus are images on the shop's site) |
| KTV (Entertainment, Home) | Kannapolis Talk Television: the videos already on the other widgets as cable channels, in a '90s cable look. Each channel has its own share link, /ktv/2/ to /ktv/14/: the preview shows KTV's picture with that channel's description, and the link tunes the TV to it. **2** is the guide: the schedule scrolls up, a video plays top right, notices sit top left. **3 Dale Earnhardt** (EARN): Kannapolis' own, in classic races and clips from [NASCAR's YouTube channel](https://www.youtube.com/@NASCAR), hand-kept in `data/manual/ktv_earn.json`. **4** K-Town Connection. **5 Government:** City Council, Cabarrus Commissioners and the bill-pay kiosk video; the Council's live stream takes over during a meeting. **6 Schools:** Cabarrus and Rowan-Salisbury board meetings. **7 Religion** (REL): each church's latest Sunday service, from its own YouTube channel. **8 Kannapolis on TV** (NEWS): Kannapolis news videos from the area's newsrooms come first, newest first. They're WBTV, WSOC-TV, WCNC, Queen City News and WFAE's YouTube feeds, read with the news every 30 minutes. A video is taken when its title, or its description's first sentence, names Kannapolis (not Shorts). It's kept 90 days, and a new one reaches the channel within the half hour. Then come news features: WSOC-TV's [Main Street Carolina on Christmas in Kannapolis](https://www.youtube.com/watch?v=vT2655Ymfno), then Cabarrus County's [broadcast of the 2026 Kannapolis Christmas Parade](https://www.youtube.com/watch?v=8wBWNYDi8ns), from 8:11 in. **9 Hometown Music** (TUNE): Kameron Marlowe's newest videos in threes, with a George Clinton set between. Clinton's sets are his Tiny Desk concert and his newest full concerts, from their widgets' YouTube feeds. Between those come the North Carolina Music Hall of Fame's newest videos, from its YouTube channel. A series like "Eddie Ray: Against All Odds" is kept together, in part order. **10 the Gem:** trailers, Christmas matinees included, then WBTV's feature on the Gem's cinema history. **11 Swap 'N Shop** (SWAP): the old cable text channel of classified ads, white capitals on blue with magenta and teal bars, a page every 8 seconds. It shows real things for sale from the Shopping tab's widgets: up to three from a shop a page (spread evenly over its pages), under its name in bold. Each has its address and phone and links to the item on the shop's own site. ["Local Forecast – Elevator"](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1300012) by Kevin MacLeod plays under the ads while the sound is on (incompetech.com, licensed under [Creative Commons: By Attribution 4.0](http://creativecommons.org/licenses/by/4.0/)). The Pickers widget's eBay listings join them only while they're under six hours old. The look is from [a 1984 Swap 'N Shop channel](https://www.youtube.com/watch?v=84YuoUOh8ug) on Cablevision of Downers Grove, Ill., on YouTube. **12 Historical Moments** (HIST): Cabarrus County's own local history series, [its YouTube playlist](https://www.youtube.com/playlist?list=PL18A597C83AC1E059). Then H. Lee Waters' film *Kannapolis, N.C., 1941*, its three reels as Duke University Libraries posts them ([reel 1](https://www.youtube.com/watch?v=p6ZZFLMA468), [2](https://www.youtube.com/watch?v=l2Qo0vxha20), [3](https://www.youtube.com/watch?v=e3zkiAsOWKw)) on the County's channel. It's hand-kept in `data/manual/ktv_hist.json`. **13 A.L. Brown Wonders** (WOND): Wonders football preserved and shared by Scott Boggs, owner and editor of [Friday Nights in K-Town](https://fridaynightsink-town.weebly.com), his Wonder football history (a 1984 A.L. Brown graduate, born and raised in Kannapolis, he started it on Facebook in 2009), from his [YouTube channel](https://www.youtube.com/@buff10805): full games from 1989 to 2008, among them the 1989, 1991 and 1997 3A state championship games and Battle for the Bell games with Concord, with the classic TV-13 *Headliners* shows (1983, 1985, 1990) and the Big Green Machine marching band (1983, 1986) between them, in season order. Each video's banner and a line in the guide credit him. It's hand-kept in `data/manual/ktv_wond.json`. **14 Local Weather** (WX): a '90s cable weather text channel of our own. It shows a page every 8 seconds, with a ticking clock and a crawl along the bottom. Its pages: any warnings or statements, in the Weather Service's own words, a page at a time · current conditions at Concord Regional Airport, with a pixel-art icon · a Doppler radar loop of the past hour · the local forecast · the hourly forecast · the extended forecast (with icons) · the Moon tonight and its next two phases. At night the icon is the Moon as it is, worked out from the [Naval Observatory's](https://aa.usno.navy.mil/data/api) phases; day or night comes from its [solar formulas](https://aa.usno.navy.mil/faq/sun_approx). The radar is NOAA's national radar mosaic of the Weather Service's NEXRAD Doppler radars, the same as the Weather widget's. It's drawn chunky over the [Census Bureau's](https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb) county lines and towns, made once by `etl/ktv_radar_map.py`. Beside the hourly forecast sits the forecast period those hours mostly fall in, like "Tonight", with its commonest condition and icon. It's drawn in the browser from the same live [National Weather Service](https://forecast.weather.gov/MapClick.php?lat=35.4874&lon=-80.6217) forecast as the Weather widget. The letters are blocky character-generator type ([VT323](https://github.com/google/fonts/tree/main/ofl/vt323), SIL Open Font License, `site/fonts/`) on beveled blue panels. Kevin MacLeod's [Smooth Lovin](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1700077) plays under it (CC BY 4.0). **The test pattern** that was on 13 before the weather is off the air for now: the Indian-head pattern (RCA, 1939, from [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:RCA_Indian_Head_Test_Pattern.svg), public domain), with a sine-wave test tone. It's kept in `etl/build_ktv.py`, to put back on. **How it plays:** each channel is a playlist on a clock, so everyone sees the same thing at once. A wood-grain cable box under the TV tunes 2–14. Empty numbers are static, and pressing a key turns the sound on if it was muted. After 30 seconds of watching with no mouse, touch or key, the box goes away and the screen takes the page; any mouse movement, touch, key or scroll brings it back. The banner has rewind (◀◀) and fast-forward (▶▶) arrows. OFF signs the station off first, the way stations did when they didn't broadcast all night ([a station sign-off](https://www.youtube.com/watch?v=Cnchea6LHN0) on YouTube, 1:27). Then the set switches off and the window closes. Videos whose owners don't allow playing on other sites are left out. `#ktv/3` opens on a channel | Lineup: automatic, daily (`etl/build_ktv.py`, running times read once per video). Church services: **hand-kept** (`data/manual/ktv_church.json`); channels 3, 12 and 13's lists: **hand-kept** |
| K-Town Connection | The Kannapolis podcast's newest episodes. Its [YouTube channel](https://www.youtube.com/@KTownConnection/videos) feed is matched by episode number to its [podcast feed](https://feed.podbean.com/ktownconnection/feed.xml) (Podbean, the one [Apple Podcasts](https://podcasts.apple.com/us/podcast/k-town-connection/id6819690593) lists). Watch in place, listen, or open either app | Episodes: automatic, daily. Show details: **machine-parsed** (`data/manual/ktown.json`) |
| Editions | [Editions Coffee Shop & Bookstore](https://www.editionsbookstore.com): [new arrivals](https://www.editionsbookstore.com/page/NewArrivals), [events](https://www.editionsbookstore.com/page/events), [coffee](https://www.editionsbookstore.com/page/CoffeeShop), [yarn](https://www.editionsbookstore.com/page/yarn); store and drive-thru open-now (on device) | Books, events: automatic, daily (10 s between requests, per the site's robots.txt). Coffee, yarn, hours: **machine-parsed** (`data/manual/editions.json`) |
| What-A-Burger #1 | [what-a-burger1.com](https://www.what-a-burger1.com) and its [online menu](https://www.What-A-Burger1.com/order): open-now (on device), local favorites, searchable menu with prices | **Machine-parsed**: `data/manual/whataburger.json` (menu is drawn by JavaScript; recheck prices when updating) |
| City Council Meeting Videos | City of Kannapolis [YouTube playlist](https://www.youtube.com/playlist?list=PLVO_mqWw3g38u7X_oE4-9k0F2BN05dEaX) (public RSS feed) and [live streams](https://www.youtube.com/@CityofKannapolis/streams); agendas from the City's meeting portal | Automatic, daily |
| Waste Collection | City [Garbage, Recycling & Yard Waste](https://www.kannapolisnc.gov/Garbage) and [What's My Day?](https://www.kannapolisnc.gov/Government-Departments/Garbage-Recycling-Yard-Waste/Whats-My-Day) pages: report a missed pickup · holiday delays and loose-leaf season (on device) · what goes where · set-out rules · carts. It links to the City's [CARTology](https://apps.apple.com/us/app/cartology/id1368037662) pickup-day lookup and app | **Machine-parsed**: `data/manual/waste.json` |
| City Water & Sewer | City [Water & Sewer page](https://www.kannapolisnc.gov/Water-Sewer-Stormwater), its 2025 Water Quality Report, FY 2025-26 Wastewater Collections Report and fee schedule; lake levels and stream flow from [kannapolis-water-levels](https://github.com/bradspry/kannapolis-water-levels) | **Machine-parsed and checked by hand**: `data/manual/watersewer.json`; `etl/build_watersewer.py` checks the City's page weekly and flags newer reports. Lakes: read daily |
| Stormwater & Flooding | City [Stormwater page](https://www.kannapolisnc.gov/Government-Departments/Stormwater) and fee schedule; FEMA [National Flood Hazard Layer](https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer/28); flood alerts and rain from the National Weather Service; address lookups on the State's [FRIS](https://fris.nc.gov/fris/) | `data/manual/stormwater.json`; `etl/build_stormwater.py` reads FEMA's flood zones weekly into `data/generated/geo/floodzones.json` (loaded only when a flood map shows); NWS live |
| Current Drought Conditions | City [Drought Guidance](https://www.kannapolisnc.gov/drought) page (current water-conservation level, Level 1–4, or no restrictions when the City lifts them, and news) and the [U.S. Drought Monitor](https://droughtmonitor.unl.edu/) for Cabarrus and Rowan counties (weekly, two years of history) | City level and Drought Monitor: automatic, daily. Tips and level descriptions: **machine-parsed** (`data/manual/drought.json`) |
| Cabarrus County Public Library | Library [events calendar](https://cabarrus-cep.bc.sirsidynix.net/events/list/), read by its public API: programs and closures at every branch, Kannapolis Library and Afton Ridge first. The calendar site's Cloudflare check refuses our reader for now. Meanwhile, its own iCal export stands in, saved by hand from a browser to data/manual/library_events.ics and dated in the window. A search box opens the [library catalog](https://cabarrus.ent.sirsi.net/client/en_US/default/); the catalog itself isn't scraped | Events: automatic, daily. Branches: **machine-parsed** (`data/manual/library.json`) |
| NC By Train | NC By Train (N.C. Department of Transportation) [Piedmont](https://www.ncbytrain.org/schedules/piedmont) and [Carolinian](https://www.ncbytrain.org/schedules/carolinian) schedules: every departure from Kannapolis, with the next train and countdowns worked out on the device. The [Kannapolis station page](https://www.ncbytrain.org/stations/kannapolis-kan) gives station hours, tickets, services and connections | Schedule: automatic, daily. Links and train descriptions: **machine-parsed** (`data/manual/train.json`) |
| Rider Transit | Concord Kannapolis Area Transit's official [GTFS feed](https://passio3.com/concordKat/passioTransit/gtfs/google_transit.zip) (routes, stops, schedules, route shapes), drawn as a system map. Live bus positions and service alerts come from its GTFS-realtime feeds, read in the browser every 30 seconds. Also: the next scheduled buses at your nearest stop · hours, holidays and fares from [ckrider.com](https://ckrider.com/) | Schedule: automatic, weekly. Buses and alerts: **live**. Hours and fares: **machine-parsed** (`data/manual/transit.json`) |
| Rider ADA Paratransit | Rider's [accessibility page](https://ckrider.com/accessibility/): who qualifies, booking, fares and phones, with the ¾-mile service area drawn around every bus route and an "am I in the service area?" check | **Machine-parsed** (`data/manual/transit.json`); service area from the GTFS routes, weekly |
| West Avenue Express Shuttle | The City's [announcement](https://www.kannapolisnc.gov/news/ID/348/Free-West-Avenue-Express-Shuttles-Return-to-Downtown-Kannapolis) and [parking page](https://www.kannapolisnc.gov/Community/Parking). The free downtown loop's stops are placed from the City's parking map, with streets from OpenStreetMap. Also: days, hours and season, with "running now / next run" worked out on the device | **Machine-parsed** (`data/manual/transit.json`) |
| Flights | Every nonstop from Concord-Padgett Regional Airport, gathered by [kannapolis-travel](https://github.com/bradspry/kannapolis-travel) (`fetch_routes.py --flights-only`) from the airport's [Airlines page](https://concordairportnc.com/Airline-Information/Airlines), with [OurAirports](https://ourairports.com/data/) locations; a great-circle route map; [parking](https://concordairportnc.com/Airline-Information/Parking) and [terminal directions](https://concordairportnc.com/Airline-Information/Directions) | Routes: automatic, weekly. Airport facts: **machine-parsed** (`data/manual/flights.json`) |
| NCDOT Incidents | NCDOT's [DriveNC API](https://www.drivenc.gov/developers/doc) (free key, `DRIVENC_API_KEY`), for a box around Kannapolis: I-85 exits 54–65 and the city, and the interstate south to Poplar Tent Rd, exit 52. **The map** shows crashes, closures and roadwork, with what's happening now and coming up. Each event's stretch is lit in its color, and any detour is dashed. **Under each event:** the nearest camera's current frame, any lit I-85 sign nearby, and its DriveNC page. **Also:** the I-85 cameras · the overhead message signs, as amber LED boards · NCDOT's winter road conditions for Cabarrus and Rowan (on storm days) · the mile-59 rest areas. The cameras show current frames, numbered north to south on a map with each one's nearest exit, from Wikipedia's I-85 exit list. A tap opens DriveNC's camera list, searched for that one camera. The maps brighten and label the main roads inside the box. A crash, closure, or snow and ice makes the tile full width on Home, with the map, the list, and the nearest camera and sign | Automatic, every 15 minutes (fetched at each deploy) |
| City Roads | The City's 2027 resurfacing list, in gold on the map: 11 streets, from its public ArcGIS Online layer behind the 2026 Development story map. The map also shows which Kannapolis streets the City maintains and which NCDOT does. That's mapped from OpenStreetMap inside NCDOT's Powell Bill boundary, following [kannapolis-city-roads](https://github.com/bradspry/kannapolis-city-roads). Then the City's [Streets](https://www.kannapolisnc.gov/Government-Departments/Streets) department: report a problem (704-920-4444; streetlights to Duke Energy) · the official mileage (about 250 miles of streets, 100 of sidewalks) · director Michael Rattler · the 25-MPH request and forms. Street, sidewalk and NCDOT projects come from the [City Projects](https://www.kannapolisnc.gov/CityProjects) list | Roads: automatic, weekly. Streets department and projects: **machine-parsed** (`data/manual/streets.json`) |
| Jobs (one widget per employer) | Openings at 33 employers in and around Kannapolis, each listing linked to its posting. They're harvested from each employer's own careers site by the [kannapolis-jobs](https://github.com/bradspry/kannapolis-jobs) scrapers. Also **State Jobs Nearby** (the State's careers site, Cabarrus and Rowan), **Federal Jobs Nearby** (USAJOBS API, within 25 miles) and the **Salisbury VA Medical Center** (USAJOBS; key in `USAJOBS_KEY`). An employer has no widget when it has no openings, or when its careers site has been unreadable for 7 days. Neither does one whose own careers page says its job board is down, until it reads again (`notice_page` in jobs.json). That's Lowes Foods since Dec. 22, 2026: "Our careers site is temporarily unavailable" | Automatic, **daily** (nine employers weekly), in its own workflow (needs `requests` and Playwright). Employers: **machine-parsed** (`data/manual/jobs.json`) |
| School Bus Drivers | Openings to drive school buses and vans for Kannapolis City, Cabarrus County and Rowan-Salisbury Schools. They're picked from those districts' weekly openings with kannapolis-jobs' `--school-bus` rules, read from its `run.py` so the two stay in step. Pinned to the Jobs tab's top-right corner | Automatic, **weekly**, with the Jobs harvest |
| Weather | [National Weather Service](https://www.weather.gov/) API: forecast · hourly · alerts · observations from Concord Regional Airport. [NOAA's national radar mosaic](https://opengeo.ncep.noaa.gov/geoserver/conus/conus_bref_qcd/ows?service=WMS&request=GetCapabilities) sits behind the tile, and as an animated past-hour radar map in the window. Under the current conditions, a little TV plays KTV channel 14, Local Weather, with no sound. It's the same forecast as old cable weather pages, turning on the channel's clock, with its crawl. A tap tunes KTV to 13, with the music | **Live** in the browser every 15 min (daily backup copy of the forecast) |
| Emergency banner (above everything, on every page, only while there's one; A–Z: Emergency alerts, Tornado warning, Severe weather) | The [National Weather Service](https://www.weather.gov/) alerts ([api.weather.gov](https://api.weather.gov/alerts/types)) for two points: Kannapolis' city center (Cabarrus County), and a point inside the city limits on the Rowan County side. Each alert shows once. The page checks live as it opens and every 15 minutes. **Red** is a warning or emergency message: tornado, flash flood, severe thunderstorm, ice storm, an AMBER Alert, Shelter in Place, Evacuation, Hazardous Materials, Nuclear Power Plant, 911 Telephone Outage… **Amber** is a watch. It gives what, until when, and what to do, in the weather service's words. It also has a Details button into Weather and a link to the forecast page. It says when it was checked, and "Not a replacement for phone alerts or 911." Tests and alerts that have ended never show; it never says "all clear"; nothing flashes. Advisories and statements stay in Weather. **Missing persons:** the N.C. Center for Missing Persons' active alerts for Kannapolis, China Grove, Landis and Concord join it, under any weather banner (missing.json, read with the news every 30 minutes). Each is in its kind's color: AMBER amber, Silver silver, the others purple (`kindClass`). Each has the photo, name, age, where last seen, the vehicle, a call button and Details. |
| Gauges | Derived from the budget, audit and Census data below | Automatic |
| Residents (A–Z: Population) | U.S. Census ACS 5-year via [Census Reporter](https://censusreporter.org/profiles/16000US3735200-kannapolis-nc/): population trend, income, home value, age vs. North Carolina; where Kannapolis ranks among North Carolina's cities by population (the places just above and below, how far to the next spot, with Concord and Salisbury added at its ends), on the tile too. The rank comes from every NC place's population in the same survey; if that large request fails, the last rank is kept. **The window, Goldilocks style:** three parts, each a lead-in with one big fact and glance tiles above its charts. *How Many of Us* (the City's population estimate; tiles: statewide rank, ten-year growth, under 18 and median age). *Prices vs. Paychecks* (what a typical home costs in years of a typical household's income, now and in 2010–2014, and how much home values and household income grew; where help is; tiles: home value over three surveys, renters' household income against owners' with 30% of it a month beside the median rent, the share of renters paying 30% or more of income on rent, and the new homes the City lists as under construction or approved, by houses, townhomes and apartments, which opens City Planning: What's Being Built). *Everyday Life* (about how many veterans live here, with Concord and NC, and a link to the Salisbury VA Medical Center's jobs; tiles: homes with no internet, households without a car, getting to work, college degrees, which open the library, Rider Transit and Rowan-Cabarrus Community College). Other tiles jump to their chart. Under the tiles, The numbers side by side keeps the full table (Show data), the margins of error and a link to Rowan-Cabarrus. Over time shows household income, home value and rent across three surveys as three small charts, and keeps its last numbers when the Census API can't be read | Automatic |
| Growth & Property | [Cabarrus County GIS open data](https://location.cabarruscounty.us/arcgisservices/rest/services/OpenData) (current and yearly snapshots) | Automatic |
| Land Use & Zoning | Cabarrus County GIS, *Kannapolis Zoning*: acres by category and district; zoning map (drawn on the XL tile, interactive in the window) | Automatic |
| Budget & Debt | City budget ordinances, budget books and audited financial reports (PDFs) | **Machine-parsed**: [`data/manual/README.md`](data/manual/README.md) |
| City Debt | Total owed from the latest audit (ACFR); FY 2026–27 payments loan by loan, checked against the ordinance totals | **Machine-parsed**: `data/manual/debt_service_fy2027.csv` |
| City News | The City's [news page](https://www.kannapolisnc.gov/news) | Automatic, daily |
| City Notices (News, City) | **Public hearings** on upcoming agendas, from the City's CivicClerk portal: items under Public Hearings for City Council and Planning & Zoning, and Evidentiary Hearing for the Board of Adjustment. **Bids:** open and closed bids and requests for proposals, from the City's [Current RFPs and Bids](https://www.kannapolisnc.gov/Government-Departments/Finance/Current-RFPs-and-Bids) page (number, title, bid document, due date, status, addenda). Also a Public Notices box on the News front page. The Downtown Revitalization RFP page needs a City login, so it isn't read | Automatic, daily |
| The Cabarrus Compass (News tab) | Local news for Cabarrus County by reporter Chris Miller, from its [RSS feed](https://cabarruscompass.com/feed) (adapted from kspider). Headlines, subtitles, dates, pictures and links to each story, kept 90 days. Stories mentioning Kannapolis are marked. His bio comes from its [About page](https://cabarruscompass.com/about) | Stories: automatic, daily. Bio: **machine-parsed** (`data/manual/compass.json`) |
| Local Headlines (News tab) | Kannapolis stories from WBTV, WSOC-TV, WCNC, Queen City News, the Salisbury Post, the Charlotte Business Journal and the Charlotte Observer. Also WFAE, Spectrum News 1, Axios Charlotte and The Charlotte Ledger. They're found by a private Google Alert for "Kannapolis" (`GOOGLE_ALERTS_FEED` secret). **Fixed rules:** only those outlets, and Kannapolis in the headline or dateline, or listed in `HAND_PICKED` / `HAND_ADDED` in `etl/build_alerts.py`. One story from several outlets shows once, with each linked. Pictures only as outlets publish them for others (WordPress APIs, RSS). Kept 30 days. The alert's obituary hits go to Obituaries | Automatic, daily |
| Kannapolis Missing (City: Public Safety, two rows on a phone; News: a "Have You Seen Them?" box at the top of the front page's right column whenever there's a case; Home's At Home turns; A–Z: Missing, Amber Alert) | **First, any active state alert for those towns.** These are the N.C. Center for Missing Persons' Silver, AMBER, Missing Endangered, Ashanti and Missing Weather Alerts (nccmp.ncshp.gov, no robots.txt rules). One is kept when its last-seen place names one of the four towns or their ZIP codes, or when one of their police departments reported it. It's a red card, in the state's own words: the photo (inside the state's page; a small copy saved), age, description, clothing, last-seen place, vehicle and plate. It also gives the officer to call and a link to the alert. It leads Right now and the front page's box, and leaves when the Center posts its cancellation. Blue Alerts are left out: a manhunt. Each alert page is about 2 MB, so one found elsewhere is remembered (`data/generated/missing_alerts_seen.json`) and not read again. Each state alert is drawn in its kind's color (`kindClass`): AMBER Alerts amber, Silver Alerts silver, the others (Missing Endangered, Ashanti, Missing Weather) purple. Never the weather's red, or a watch's yellow. **Then children** the National Center for Missing & Exploited Children lists as missing from Kannapolis, China Grove, Landis or Concord. They come from NCMEC's North Carolina RSS feed, offered for anyone to subscribe (www.missingkids.org allows automated readers), read with the news every 30 minutes. Each card has the child's NCMEC photo · name · age now · town · date missing · the agency NCMEC names, with a call button · NCMEC's poster. The photo is shown from NCMEC's address, never downloaded: api.missingkids.org asks automated readers to stay out. A case leaves when NCMEC's feed has left it out through the whole next day. (The feed GitHub's servers read sometimes skips a child for a run.) Nothing ever says a child was found. **Below,** Local Headlines' stories from the last 30 days whose headline says missing or names a Silver, Amber, Endangered or Ashanti Alert. Not found, canceled or suspect stories. Adults appear only this way. Each such story is read once, where the outlet's robots.txt allows it, for the person it names, so the card shows them like the others. It takes the name after "the disappearance of", "searching for" and the like, kept only if the surname comes up again. Also an age given in years, the "last seen" sentence and the number to call, quoted and credited to the newsroom. Anything not found stays out, and the card shows the headline (`data/generated/missing_story_facts.json` remembers what was read). **Then the lines to call:** 911, Kannapolis Police non-emergency, NCMEC's 1-800-THE-LOST, and the NC Center for Missing Persons' 1-800-522-KIDS. **Right now:** an active state alert first, then a child NCMEC added in the last week, else a missing-person story from the last three days. **Left out:** NamUs (its robots.txt allows only its home, About and Contact pages), the police department's Facebook and X (not readable), and community flyers. Code: `etl/build_missing.py` |
| Upcoming Events | The City's [events calendar](https://www.kannapolisnc.gov/Community/Calendar) RSS feed. Repeating events are merged; meetings never are. Dates more than 60 days apart are separate seasons, so next year's opening night, posted early, doesn't join this year's run. **Plus:** the dated programs and day trips on Parks & Recreation's [Programs & Events](https://www.kannapolisnc.gov/parksprograms) page. Day trips are marked sold out when full, and one the calendar already has shows once. **Run Kannapolis:** the 5K series from its [City page](https://www.kannapolisnc.gov/Government-Departments/Parks-Recreation/Run-Kannapolis) (each race, sponsor and date). Prices, and whether sign-up is open, come from the [Race Roster](https://raceroster.com/series/2026/114536/run-kannapolis-2026) series page it links for sign-up, which may list a race first. Next year's races appear once either posts them. **Explore Cabarrus:** the Kannapolis events that [Explore Cabarrus](https://www.explorecabarrus.com/events/), the county's visitors bureau, lists. They're read from its events sitemap and new or changed event pages; one the City also lists shows once. An evening listed into the next day because it runs past midnight (7 PM to 1 AM) counts as one night. A venue with its own widget opens it: the Swanee, the Gem, Old Armor, the ballpark | Automatic, daily |
| Public Meetings | The City's [CivicClerk portal](https://kannapolisnc.portal.civicclerk.com) API, with agendas | Automatic, daily |
| Boards & Commissions (in Public Meetings) | The City's four appointed boards, from its [Boards & Commissions](https://www.kannapolisnc.gov/Government-Departments/Boards-Commissions) page and the 2026–27 member lists it links. What each does · when it meets · members' names and terms · how to apply. Home addresses, phones and emails on the lists are left out. Planning & Zoning has no posted list, so its members come from the roll and oaths of office in its minutes. The Planning & Zoning and Board of Adjustment cards show their next (or latest) CivicClerk meeting and agenda | By hand; the City page is checked daily and a changed member list is flagged |
| Upcoming City Council Meeting | The next Council meeting: day, time and place (Kannapolis City Hall when CivicClerk leaves it blank). The agenda comes from the City's [CivicClerk portal](https://kannapolisnc.portal.civicclerk.com), with 🔔 when the public can speak. Also the packet, and the live stream from the City's [YouTube playlist](https://www.youtube.com/playlist?list=PLVO_mqWw3g38u7X_oE4-9k0F2BN05dEaX). Appears once all three are posted, and steps aside when the meeting ends. Each agenda item links to its portal page. While live, the tile plays the stream (muted until tapped) and carries it into the window without restarting. Its download pictures (portrait and 16:9) list the whole agenda, with an emoji for each step | Automatic, daily |
| City Council | [City Council page](https://www.kannapolisnc.gov/citycouncil); upcoming Council meetings and agendas from the CivicClerk portal | Members: **machine-parsed** (`data/manual/council.csv`, photos in `site/photos/council/`). Meetings: automatic, daily |
| Who Runs the City | The City's org chart and staff directory, kept current by hand from City releases. A daily check flags a new chart, or a City release naming, appointing or retiring someone, to the Harvester problems issue | **Machine-parsed**: `data/manual/org_chart.json`, photos in `site/photos/staff/` |
| City Planning: What's Being Built (City) | Homes, businesses and public projects proposed, approved and under construction in Kannapolis, from the City's Planning Department. Also the Planning & Zoning Commission, from the Public Meetings widget's data: its next meeting (with the agenda once posted), recent ones with their packets, and a button to Public Meetings. The tile names the next meeting. Sources: [City of Kannapolis Planning: development projects layer (ArcGIS)](https://maps.kannapolisnc.gov/arcgis/rest/services/Planning/Developments/FeatureServer/23) · [City of Kannapolis: 2026 Development in Kannapolis (story map)](https://storymaps.arcgis.com/stories/0f9c148eae464255a9953cafcfb0c773) · [City of Kannapolis: Planning Department](https://www.kannapolisnc.gov/Government-Departments/Planning) | **Automatic, weekly** (the City's map server: one request, a deliberate robots.txt exception) |
| Schools Winter Break (Schools) | The three school systems side by side: early dismissal before the break, the days out, and the day back, with kids playing in falling snow along the bottom. Kannapolis City and Cabarrus County give early dismissal by school level. Rowan-Salisbury lets each school set its own, so it lists the Kannapolis-area schools from the [district's school locator](https://timswq.rss.k12.nc.us/livewq/webquery), with their numbers. On an early-dismissal day (and before it), the window opens with that day's dismissal times. It's worked out from the three calendars below. Shown from two weeks before the first district's last day until the last is back. On Home it opens the Schools chapter | **Hand-kept**: from the [KCS](https://resources.finalsite.net/images/v1776962741/kcsk12ncus/kcsk12ncus/ozo8svj1edeawv0fnlo2/2026-2027_Student_Calendar.pdf), [CCS](https://files.smartsites.parentsquare.com/3048/2026-2027_ccs_academic_calendar_approved_10132025.pdf) and [RSS](https://files.smartsites.parentsquare.com/7521/2026-2027_academic_calendar.pdf) calendars and [RSS early-release pages](https://www.rssed.org/145283_3) |
| Kannapolis City Schools (Schools) | The district calendar: school today, the next day off, exams, early release, start times; a Give card for the Kannapolis Education Foundation and A.L. Brown's WON1DER campaign. Sources: [2026-27 calendar](https://resources.finalsite.net/images/v1776962741/kcsk12ncus/kcsk12ncus/ozo8svj1edeawv0fnlo2/2026-2027_Student_Calendar.pdf), [the superintendent's page](https://www.kcs.k12.nc.us/our-district/superintendent), [Dr. Sara Newell's portrait](https://www.facebook.com/share/p/1CB1EvrE4q/) | **Hand-kept**: transcribed from the district's PDF |
| Cabarrus County Schools (Schools) | The district calendar: school today · the next day off · exams · early dismissal · breaks. Also school start, end and early dismissal times by school level, shown like Kannapolis City's and Rowan-Salisbury's. Sources: [Cabarrus County Schools: Bell Schedules (2026-27 tiers and early dismissal times)](https://www.cabarrus.k12.nc.us/29984_2) · [Cabarrus County Schools 2026-2027 Academic Calendar (file marked approved 10/13/2025)](https://files.smartsites.parentsquare.com/3048/2026-2027_ccs_academic_calendar_approved_10132025.pdf) · [Cabarrus County Schools: See the cafeteria menus (district link to its public LINQ Connect menu)](https://www.cabarrus.k12.nc.us/15480_2) · [Cabarrus County Schools: Office of the Superintendent and About Dr. Kopicki](https://www.cabarrus.k12.nc.us/5133_3) | **Hand-kept**: the 2026-27 calendar transcribed from the district's PDF |
| Rowan-Salisbury Schools (Schools) | The district calendar: school today · the next day off · early release · e-learning days · breaks. Also school start and end times by school level. The district publishes no early release times. Where its page and PDF disagree, both are noted. Sources: [Rowan-Salisbury Schools: Bell Schedules - Elementary](https://www.rssed.org/elementary-bell-schedules) · [Rowan-Salisbury Schools: Bell Schedules - Middle Schools](https://www.rssed.org/ms-bell-schedules) · [Rowan-Salisbury Schools: Bell Times For Schools (PDF, the high schools)](https://files.smartsites.parentsquare.com/7521/bell_times_-_bell_times_1.pdf) · [Rowan-Salisbury Schools 2026-2027 Academic Calendar (adopted by the RSS Board of Education 6/25/2026)](https://files.smartsites.parentsquare.com/7521/2026-2027_academic_calendar.pdf) · [Rowan-Salisbury Schools: Find out what's for lunch? (the district homepage's link to its public LINQ Connect menu)](https://linqconnect.com/public/menu/4GMTH8?buildingId=067e94d4-1681-eb11-a2c7-f96fa0c2e6e7) · [Rowan-Salisbury Schools: About the Superintendent](https://www.rssed.org/superintendent) | **Hand-kept**: the 2026-27 calendar transcribed from the district's PDF |
| Rowan-Cabarrus Community College (Schools) | Classes today, the next term and key dates, plus what it costs, how to enroll and where it is. Sources: [Rowan-Cabarrus Community College Academic Calendar 2026-2027 (revised February 17, 2026)](https://www.rccc.edu/wp-content/uploads/2026/02/2026-2027-Academic-Calendar.pdf), [Rowan-Cabarrus Community College Academic Calendar 2027-2028 (revised September 22, 2026)](https://www.rccc.edu/wp-content/uploads/2026/10/Academic-Calendar-2027-2028.pdf), [Rowan-Cabarrus Community College website (home; Academic Calendar page)](https://www.rccc.edu/academic-calendar/) | **Hand-kept**: the 2026-27 and 2027-28 calendars transcribed from the college's PDFs; re-check each July |
| School District Map (Schools) | Which of the three school systems serves which part of Kannapolis. Sources: [Municipal Districts (city limits)](https://location.cabarruscounty.us/arcgisservices/rest/services/OpenData/MunicipalDistrict/MapServer/0), [TIGERweb School Districts: Unified School Districts (current vintage), Kannapolis City Schools (GEOID 3702430), Cabarrus County Schools (3700530), Rowan-Salisbury Schools (3704050)](https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/School/MapServer/0) | Automatic |
| KCS Board of Education (Schools) | The Kannapolis City Board of Education: the next meeting, members, minutes and speaking at a meeting. Sources: [Kannapolis City Schools: Board of Education](https://www.kcs.k12.nc.us/board-of-education), [Kannapolis City Schools: Board of Education Meeting Dates](https://www.kcs.k12.nc.us/board-of-education/meeting-dates), [Kannapolis City Schools: Board of Education Meeting Minutes](https://www.kcs.k12.nc.us/board-of-education/meeting-minutes) | **Hand-kept** (the district's site refuses automated readers) |
| CCS Board of Education (Schools) | The Cabarrus County Board of Education: the next meeting, members, recordings, minutes and speaking at a meeting. Sources: [Cabarrus County Schools: Board Members](https://www.cabarrus.k12.nc.us/boe), [Cabarrus County Schools: Meeting Minutes Archive](https://www.cabarrus.k12.nc.us/minutesarchive), [Cabarrus County Schools Board of Education: 2026-27 Meeting Schedule (Diligent Community portal)](https://cabarrus-k12.community.diligentoneplatform.com/Portal/MeetingSchedule.aspx) | Automatic, daily |
| RSS Board of Education (Schools) | The Rowan-Salisbury Board of Education: the next meeting, members, recordings and speaking at a meeting. Sources: [Rowan-Salisbury Schools: RSS Board of Education](https://www.rssed.org/board-of-education-home), [Rowan-Salisbury Board of Education: Meeting Dates for 2026-2027 (Google Doc linked from the district site)](https://docs.google.com/document/d/1Gp7PTECDNQ2e0s5Uj_IU12-BeL5xVCXG), [Rowan-Salisbury Schools: Communications to the Board](https://www.rssed.org/communications-to-the-board2) | Automatic, daily; members and contacts hand-kept from Simbli |
| Cabarrus Commissioners (City) | The Cabarrus County Board of Commissioners: the next meeting, agendas, minutes and recordings. Sources: [Resolution Amending the Board of Commissioners' 2026 Meeting Schedule (November 16, 2026 regular meeting agenda, PDF pp. 165-167)](https://docs.cabarruscounty.us/WebLink/1/edoc/4390008/1116_commissioners_agenda_full_2026.pdf), [Laserfiche WebLink: Public Meetings > Proposed Agendas > BOC](https://docs.cabarruscounty.us/WebLink/1/fol/1616140/Row1.aspx), [Laserfiche WebLink: Public Meetings > Meeting Minutes > BOC (RSS feed by year)](https://docs.cabarruscounty.us/WebLink/rss/dbid/1/folder/1616125/feed.rss) | Automatic, daily; the new board hand-kept until the county's page updates |
| Rowan Commissioners (City) | The Rowan County Board of Commissioners: the next meeting, agendas, minutes, recordings and public comment. Sources: [Rowan County: Board of Commissioners](https://www.rowancountync.gov/511/Board-of-Commissioners), [Rowan County CivicClerk: Board of Commissioners events (public API)](https://rowancountync.portal.civicclerk.com), [Rowan County logo (rowancountync.gov site banner)](https://www.rowancountync.gov/ImageRepository/Document?documentID=40676) | Automatic, daily; the new board hand-kept until the county's page updates |
| Cabarrus Legislators (City) | The NC House and Senate members for the Cabarrus County side of Kannapolis: districts, phones and how to reach them. Sources: [NC General Assembly: House and Senate member lists (ncleg.gov/Members/MemberList/H and /S)](https://www.ncleg.gov/Members/MemberList/H), [NC General Assembly: member biographies and official photos](https://www.ncleg.gov/Members/Biography/H/843), [Census Bureau: 2024 State Legislative District to 2020 Place relationship files, North Carolina (House and Senate)](https://www2.census.gov/geo/docs/maps-data/data/rel2020/cd-sld/tab20_sldl202420_place20_st37.txt) | Automatic, daily |
| Rowan Legislators (City) | The NC House and Senate members for the Rowan County side of Kannapolis: districts, phones and how to reach them. Sources: [NC General Assembly: House and Senate member lists (ncleg.gov/Members/MemberList/H and /S)](https://www.ncleg.gov/Members/MemberList/H), [NC General Assembly: member biographies and official photos](https://www.ncleg.gov/Members/Biography/H/843), [Census Bureau: 2024 State Legislative District to 2020 Place relationship files, North Carolina (House and Senate)](https://www2.census.gov/geo/docs/maps-data/data/rel2020/cd-sld/tab20_sldl202420_place20_st37.txt) | Automatic, daily |
| U.S. Representatives (City) | Kannapolis' members of the U.S. House: districts, committees and how to reach them. Sources: [Census Bureau: 119th Congressional District to 2020 Place relationship file, North Carolina](https://www2.census.gov/geo/docs/maps-data/data/rel2020/cd-sld/tab20_cd11920_place20_st37.txt), [House Clerk: member data (XML) and official member photos](https://clerk.house.gov/xml/lists/MemberData.xml), [house.gov: Directory of Representatives](https://www.house.gov/representatives) | Automatic, daily |
| U.S. Senators (City) | North Carolina's two U.S. senators and how to reach them. Sources: [senate.gov: Senators' contact information (XML)](https://www.senate.gov/general/contact_information/senators_cfm.xml), [Senators' official websites (budd.senate.gov, tillis.senate.gov)](https://www.budd.senate.gov/about-senator-ted-budd/), [senate.gov: Senate floor schedule](https://www.senate.gov/legislative/schedule/floor_schedule.htm) | Automatic, daily |
| Cooperative Christian Ministry (City, Food & Drink) | CCM: the Crisis Center food pantry, free suppers and pantries around Kannapolis, rent and utility help, housing, and ways to give. Sources: [Cooperative Christian Ministry website (home page)](https://cooperativeministry.com/), [Cooperative Christian Ministry: Need Assistance, Food](https://cooperativeministry.com/need-assistance/food/), [Cooperative Christian Ministry: Smart Choice (pre-order food)](https://cooperativeministry.com/smart-choice/) | Automatic, daily |
| Food Resources (City, Food & Drink) | Food pantries, free meals and food programs for anyone in need, from Cabarrus County's Resource Hub. Sources: [U.S. Census Bureau Geocoder](https://geocoding.geo.census.gov/), [Cabarrus County Government logo](https://www.governmentjobs.com/AgencyPages/cabarruscounty/agencyImages/download/CabCountyLogoFinal1.png), [Cabarrus County Resource Hub: Food](https://resourcehub.cabarruscounty.us/#food) | Automatic, daily |
| Homeless Students (City, Schools) | Students without a stable place to live (McKinney-Vento) in Kannapolis City, Cabarrus County and Rowan-Salisbury Schools. Sources: [kannapolis-mckinney-vento: processed data and district list](https://github.com/bradspry/kannapolis-mckinney-vento), [ED Data Express: Homeless students enrolled (EDFacts FS 118)](https://eddataexpress.ed.gov/dashboard/homeless/2022-2023), [Education Data Portal: NCES Common Core of Data enrollment and Census SAIPE population](https://educationdata.urban.org/documentation/) | Automatic (federal data, about two years behind) |
| Obituaries (News) | The newest obituaries from Kannapolis funeral homes, and the services coming up, Kannapolis people first. A local obituary quotes its own line about a life here, labeled "Kannapolis native", "Grew up in Kannapolis" or "Kannapolis life". People who died elsewhere are added as "Kannapolis roots" or "Kannapolis family" (a relative here), with the tie quoted. Sources: [Whitley's](https://www.whitleysfuneralhome.com/obituaries) · [Lady's](https://www.ladysfuneralhome.com/obituaries) · a private [Google Alert](https://www.google.com/alerts) for roots leads. An old obituary, or a person already flagged under another address, isn't flagged again | Automatic, daily (Wilkinson's and Gordon's screened for Kannapolis ties). Roots entries from sites that refuse this reader: **hand-kept** (`data/manual/obits_roots.json`) |
| Tonight's Night Sky (News, Home) | What you can see from Kannapolis tonight: the moon · planets · Space Station passes · meteor showers · clouds. For meteor showers, it says when to look and which way, with a ▶ Watch sky map from the American Meteor Society's radiants. Sources: [USNO astronomy API](https://aa.usno.navy.mil/data/api) · [JPL planet positions](https://ssd.jpl.nasa.gov/planets/approx_pos.html) · [NASA ISS ephemeris](https://nasa-public-data.s3.amazonaws.com/iss-coords/current/ISS_OEM/ISS.OEM_J2K_EPH.xml) | Automatic, several times a day |
| Restaurant Grades (Food & Drink) | Kannapolis' restaurant health inspections: this month's, and every place's latest grade, in both counties Kannapolis lies in (Rowan added Dec. 30, 2026: 35 more places, Bonsai Kitchen among them). **In each place's own window too:** a Kitchen inspections section for the widgets matched by hand to their state records (`data/manual/inspection_links.json`): Bonsai Kitchen, Provisions, What-A-Burger #1, Foxfire Lanes' and Skateland's snack bars, Armor Grille (the food truck at Old Armor) and the Cannon Ballers' kitchen, stands and carts. The build flags any record that leaves the lookup. Sources: [North Carolina public inspection lookup (CDP): Cabarrus County food and lodging inspections](https://public.cdpehs.com/NCENVPBL/ESTABLISHMENT/ShowESTABLISHMENTTablePage.aspx?ESTTST_CTY=13), [the same lookup for Rowan County](https://public.cdpehs.com/NCENVPBL/ESTABLISHMENT/ShowESTABLISHMENTTablePage.aspx?ESTTST_CTY=80), [Cabarrus Health Alliance: Environmental Health (links the Sanitation Inspection Ratings Lookup)](https://www.cabarrushealth.org/8/Environmental-Health) | Automatic, daily |
| Commuting (Transportation) | Where Kannapolis residents work, and where the people who work in Kannapolis live, from the Census Bureau. Sources: [Census Bureau OnTheMap (LEHD) commuting data](https://onthemap.ces.census.gov/), [LEHD Origin-Destination Employment Statistics (LODES 8): North Carolina main and auxiliary files, South Carolina auxiliary file, and the NC geography crosswalk](https://lehd.ces.census.gov/data/), [OnTheMap](https://onthemap.ces.census.gov/) | Automatic (Census LODES, yearly, about two years behind) |
| Unemployment (Jobs) | Kannapolis' unemployment rate each month, from the Bureau of Labor Statistics, beside the counties, the state and the country. Sources: [Local Area Unemployment Statistics: Kannapolis city, Cabarrus and Rowan counties, North Carolina (BLS Public Data API)](https://www.bls.gov/lau/), [Labor Force Statistics from the Current Population Survey: unemployment rate, not seasonally adjusted (LNU04000000)](https://www.bls.gov/cps/) | Automatic, daily (monthly figures) |
| Kannapolis-Area Index (KANDEX) (Jobs) | Ten companies with a big presence around Kannapolis, and how their stocks did at the last market close. Sources: [kannapolis-stocks: kandex.py (KANDEX)](https://github.com/bradspry/kannapolis-stocks), [Yahoo Finance chart data (daily closes for each company)](https://finance.yahoo.com/quote/LLY/), [Google Facility Planned in City of Kannapolis](https://www.kannapolisnc.gov/news/ID/369/Google-Facility-Planned-in-City-of-Kannapolis) | Automatic, each weekday |
| Gas Prices (Transportation) | The cheapest posted regular and diesel prices near Kannapolis, and aviation fuel at the two nearest airports. **Charging an electric car at home:** a full and half charge for five common EVs at North Carolina's average home electricity price (EIA, read daily). The top row has an electric "gallon equivalent": 30 miles' worth, as far as a gallon takes a 30-mpg car. The cars come from the carmakers' pages, or Wikipedia where those refuse our reader, while EPA's fueleconomy.gov is down (data/manual/ev.json). Sources: [Municipal Districts (city limits)](https://location.cabarruscounty.us/arcgisservices/rest/services/OpenData/MunicipalDistrict/MapServer/0) · [OurAirports: airports.csv](https://davidmegginson.github.io/ourairports-data/airports.csv) · [kannapolis-gas: gas_prices.py (Friday Fill-up)](https://github.com/bradspry/kannapolis-gas) | Automatic, twice a day (9:00 and noon, from the project's server) |
| NCDMV Near Kannapolis (Transportation) | The Kannapolis tag office (License Plate Agency, 1509 Dale Earnhardt Blvd) and the Concord license office (Driver License office, 2192 Kannapolis Hwy), in a Goldilocks window. Each gets a part with its own picture in the lead-in. The tag office has a 3-4EVER custom North Carolina tag that swings on its bolts. The license office has a cartoon K-Town sample license, plainly marked SAMPLE, with a holographic shine. **Each part:** posted hours, as a clock face with the open hours shaded like a pie · Skip the Line (you take a portal past the line, which throws up its hands) · a swinging Closed sign for the next State Holiday. Each license office also shows its average wait by hour on weekdays. **Also Nearby:** the other Cabarrus and Rowan offices within 16 miles, each on a little map from K-Town over the big roads around them. **Then** the coming year's State Holiday closings on one strip, named by the State Holiday rules, and all of NCDMV's Online Services, grouped by what they're for. It's read daily by `etl/build_dmv.py` from the API behind NCDMV's office finder and its Online Services page (counted, each linked). The interstates and US/NC routes around the offices come from OpenStreetMap. The live wait-time service needs NCDMV's key and isn't used. Posted hours only, never an open-now call. Its own chapter, The DMV, on the Transportation page; linked both ways with Road Ready. |
| Road Ready Driving School (Transportation) | Veteran-owned driver education at 1900 Derita Rd, Concord. The next driver ed classes and prices are read daily from the school's public booking page (Acuity Scheduling) by `etl/build_roadready.py`. Classes are 30 hours of class plus 6 behind the wheel, in person or remote, with class days and hours. Also: its lessons and road tests · the team · North Carolina's steps from driver ed to a full license (NCDMV). Details are hand-kept in `data/manual/roadready.json`. A little Road Ready car drives up to a checkered flag along the foot of the tile. On the Transportation page it has its own chapter, Learning to Drive. |
| Douglas Vineyards (Food & Drink) | A family-owned Kannapolis winery on Freeze Road, open Friday to Sunday: its wines, tastings, slushies, and parties and weddings. Sources: [Douglas Vineyards website (home, About Us, Our Wine, More, Private Parties, Weddings, Reviews, Events)](https://douglasvineyardswines.com), [Douglas Vineyards online store (Vinoshipper; the page as saved from a browser, Dec 8, 2026)](https://vinoshipper.com/shop/douglas_vineyards) | Automatic, daily (address and hours); wine prices a hand snapshot |
| Gaelic Alley Irish Pub (Food & Drink) | A traditional Irish pub at 114 S Main St: hours, Irish beers on draft, seasonal cocktails and events. Sources: [Photo of owner Kelly (provided to the dashboard)](https://gaelicalley.com), [Gaelic Alley Irish Pub website (home, Drinks, Food, Contact)](https://gaelicalley.com/), [Gaelic Alley Irish Pub event calendar (iCalendar feed)](https://gaelicalley.com/calendar/?ical=1) | Automatic, daily |
| Veni Vidi Vici Cafe (Food & Drink) | Coffee, tea and pastries from Smallie's Bake Shop at 804 N Main St: hours, photos and what to know before you go. Sources: [Veni Vidi Vici Cafe website (home, About; older menu pages)](https://www.venividivicicafe.com/), [joe coffee: Veni Vidi Vici Cafe](https://joe.coffee/locations/nc/kannapolis/veni-vidi-vici-cafe-kannapolis/), [Veni Vidi Vici Cafe's Facebook and Instagram pages](https://www.instagram.com/3vcafe/) | Automatic, daily (hours) |
| Foxfire Lanes (Entertainment) | Bowling at 225 Security St: open lanes and prices right now, free games for good grades, and the leagues, with the owner, Dan, pictured on the tile and in About Foxfire. The Winter 2027 leagues' start dates, dues and how to sign up are from Foxfire's Jan. 1, 2027 flyer (hand-kept in `data/manual/foxfire.json`). Sources: [Foxfire Lanes home page](https://www.foxfirelanes.com/), [Foxfire Lanes: Hours & Prices](https://www.foxfirelanes.com/Basic-Info/Hours-Prices), [Foxfire Lanes: Bundles, and Deals](https://www.foxfirelanes.com/Parties/Bundles) | Automatic, daily (hours, prices, offers) |
| Index (every tab) | Every widget A to Z under big letter headings, like the index at the back of a book, for phone visitors to get anywhere fast. A sticky strip of letters jumps to each one, and a tap on a name opens it. **Everyday words** are filed among the names (Water, Trash, Taxes, Mayor, Restaurants…). Each goes straight to its widget, or to a whole tab when several widgets share the word (Restaurants: Food & Drink). That includes the words a title buries behind a place name (Pickleball, Quarry, Library, Police). **With clusters on,** the Index speaks in pages (Coffee: Food & Drink page). It files the clusters' short names (Transit, Shop) and Today's page, and its taps land on the page under its heading. It's built from the widgets the site registers, so new ones appear on their own. Each new widget or feature adds its words in the same change. Opened from the A–Z button in the top bar | None (the site itself) |
| Kannapolis Time (Entertainment, City) | A clock drawn as the sundial in Veterans Park downtown, from overhead: the brick ring, the dial, and hour lines. The lines are set as a real horizontal sundial's are for Kannapolis' latitude: IIII in the morning to VIII in the evening, bunched near noon. The numerals are tall and narrow, with their tops to the rim. "Kannapolis Time" is cut into the blank front in Roman capitals. A shadow points to the time, always Kannapolis' clock (Eastern), whatever time zone the visitor is in. The stone has no lines from 8 PM to 4 AM, so at night the shadow reads the numerals as a 12-hour clock (9:30 PM is halfway from IX to X). A call button dials the time line, 704-933-1181. It was Concord Telephone's "Time of Day Service" in the 1964–65 Kannapolis phone books, and is now Windstream's. The shadow is long and pale when the sun is low, and only a ghost after dark. Sunrise, sunset, solar noon and what the real sundial reads (sun time) are worked out in the browser from the date and the park's coordinates. Sources: [Salisbury Post, May 26, 2013](https://www.salisburypost.com/?p=63097) · [Benesch](https://www.benesch.com/?p=4415). Data: `data/manual/sundial.json`, `etl/build_sundial.py`, `site/js/sections/sundial.js` |
| Dixie Cleaners (Shopping) | The dry cleaner on Jackson Park Road, family owned since 1969, from its own pages. Today's posted hours (Kannapolis time) · its Request a Pickup button (the shop's customer portal, linked only) · the free weekly pickup-and-delivery route · services · discounts · the family story. Its community partners include Flint's Fabulous 5K, a Run Kannapolis race, linked to Upcoming Events. Three pressed shirts sway on a rail across the tile | By hand (data/manual/dixie.json) |
| Carolina Pickleball Club (Entertainment) | Indoor pickleball at 724 Chipola St, 10 courts. Today's posted hours or the next opening · the sessions the club has posted · what a court costs · hours · memberships · the beginner path · juniors and groups · the logo, from its brand kit. Sessions are read daily from its Beginner, Social, Competitive and Clinics pages, each linked to its sign-up. Its booking calendar (CourtReserve) asks robots to stay out, so it's only linked. Sources: [Carolina Pickleball Club](https://carolinapickleball.net/) · its [Programs](https://carolinapickleball.net/programs) and [Membership](https://carolinapickleball.net/membership) pages. Data: `data/manual/pickleball.json`, `etl/build_pickleball.py` |
| Skateland (Entertainment) | Roller skating at 311 Brookdale St since 1974: the next session, what it costs and birthday parties. Sources: [Skateland of Kannapolis home page](https://skatekann.com/), [Skateland: Hours/Schedule](https://skatekann.com/hoursschedule/), [Skateland: About Us](https://skatekann.com/about-us/) | Automatic, daily (sessions, prices, notices) |
| RomanDA Photography (Entertainment) | David Roman's photos of Kannapolis, featured with his blessing. His newest gallery comes first, then his portfolio galleries, including those in its folders (Kannapolis, Kannapolis Cruise-Ins). A gallery is named with its folder where the title alone doesn't say ("Kannapolis: Fall"). Each photo is his site's watermarked preview, linked to its page for prints. Customer and wedding galleries are left out. A new gallery is timely for four days. Sources: [Zenfolio public API](https://api.zenfolio.com/api/1.8/zfapi.asmx/LoadGroupHierarchy?loginName=romandaphotography) · [Portfolio](https://www.romandaphotography.com/f323763299) · [About](https://www.romandaphotography.com/about.html) | Automatic, daily |
| Falls Jewelers (Shopping) | A fourth-generation family jeweler on West Avenue: engagement rings, wedding bands, fine jewelry, custom design and repairs, ear piercing and permanent jewelry. Sources: [Falls Jewelers home page (both stores; shop by category; social links; logo)](https://www.fallsjewelers.com/), [Falls Jewelers: Kannapolis store (contact page)](https://www.fallsjewelers.com/contact?location=Kannapolis), [Falls Jewelers: product pages of pieces in the stores' cases, by category, and the Falls Signature Collection (addresses from the sitemap)](https://www.fallsjewelers.com/jewelry) | Automatic, daily |
| Lennon Boutique (Shopping) | A women's boutique on West Avenue: sweaters, dresses, jewelry, bags, baby and home gifts. Sources: [Lennon Boutique home page (New Arrivals; announcement bar; collections)](https://lennonboutique.com/), [Explore Cabarrus: Lennon Boutique](https://www.explorecabarrus.com/businesses/lennon-boutique/), [Lennon Boutique's Facebook and Instagram pages (Dec. 2, 2026)](https://www.instagram.com/lennonboutique) | Automatic, daily |
| Half-Moon Outfitters (Shopping) | Outdoor clothing, footwear and gear at 119 West Ave: hours, featured products and shopping online. Sources: [Half-Moon Outfitters Locations page (Kannapolis)](https://www.halfmoonoutfitters.com/pages/locations), [Half-Moon Outfitters home page](https://www.halfmoonoutfitters.com/), [Half-Moon Outfitters About Us page](https://www.halfmoonoutfitters.com/pages/about-us) | Automatic, daily |
| Marketplace on Main (Shopping) | A vintage mall downtown: over 200 vendors of antiques, collectibles, art and more. Sources: [Marketplace on Main: home, Live Map and Vendor Application pages](https://www.118marketplaceonmain.com/), [Cabarrus County GIS: Addresses (OpenData/Addresses address points)](https://location.cabarruscounty.us/arcgisservices/rest/services/OpenData/Addresses/MapServer/0) | Automatic, daily |
| Old Armor Merch (Shopping) | Old Armor Beer Company's shop: shirts, hats, tanks, cups and stickers from the brewery on West Avenue. Sources: [Old Armor Beer Company: Merch (Shop)](https://www.oldarmorbeer.net/merch), [Old Armor Beer Company logo (the site's icon)](https://static.wixstatic.com/media/74b526_e91959a9e30f4834822003fc9c1ba67b~mv2.png) | Automatic, daily |
| Kannapolis Pickers (Shopping) | Vintage and antique Kannapolis finds for sale on eBay: postcards, photos, keepsakes and Cannon Mills linens. Sources: [eBay Browse API (item_summary/search)](https://developer.ebay.com/api-docs/buy/browse/resources/item_summary/methods/search) | Automatic (eBay's official API) |
| Works Cited (Home: About This Site; footer) | Every source behind the site, as a bibliography in MLA, APA or Chicago. Filter, search, copy or download it: Word, text, Zotero/EndNote/Mendeley, BibTeX, CSL-JSON, CSV. Its own page is at /works-cited/ (see [Works Cited, freshness and privacy](#works-cited-freshness-and-privacy)). Sources: [`data/manual/sources.csv`](data/manual/sources.csv) | Every build |
| How Fresh Is the Data (Home: About This Site; footer) | Every data set, when it was last read, its schedule and status, overdue first. Sources: each widget's own data file | Every build |

**Billing vendor cyberattack (Water & Sewer).** The Water & Sewer window opens with a dated card on the cybersecurity incident at CSG, the City's billing vendor (Dec. 28, 2026; `BILLING_INCIDENT` in `site/js/sections/watersewer.js`).
- It says what's known; what to do (pay online, call 704-920-4444, the City's late-penalty rules); and what's still unanswered (paper bills, a late-fee pause, whether data was taken).
- It uses only its five linked sources: the City's notice and Utility Billing page, CSG's service update, and Greensboro's and DC Water's responses.
- While `active`, the Water & Sewer glance tile on Home says "Billing cyberattack", with a Pay online button, instead of the water-quality fact.
- Set `active: false` and take it down when the City says billing is back to normal.

### Official sources

Every source the dashboard cites, with its publisher, format and what it's used for, is listed in **[SOURCES.md](SOURCES.md)**. It's generated from [`data/manual/sources.csv`](data/manual/sources.csv) on every build. Every machine-parsed number in `data/manual/*.csv` cites its source and links the official document at the cited page. The build fails if a citation is missing.

The news and meetings harvesters are adapted from [kspider](https://github.com/bradspry/kannapolis-news-wire).

**Coverage:** Kannapolis spans Cabarrus *and* Rowan counties. Property, growth and zoning cover the Cabarrus part only; Census and budget figures cover the whole city. Parcel data is published only as aggregates, with no owner names or individual parcels.

## Project layout

```
etl/               Python pipeline (standard library only)
  run_all.py       runs the steps; one failing source doesn't block the rest
  build_*.py       one per data source → data/generated/*.json
  build_site.py    inlines CSS, JS, data and photos → dist/index.html (and refreshes SOURCES.md)
  build_workscited.py  the Works Cited page, its downloads and /works-cited.json, .csv
  readme_sources.py  writes SOURCES.md from data/manual/sources.csv
  serve.py         Wi-Fi server with rebuild-on-reload (run via ./serve.sh)
data/manual/       machine-parsed inputs (snapshots of PDFs and web pages), each citing its source
data/generated/    pipeline output (committed, so the site rebuilds offline)
site/              index.html, style.css, sheet.css (the Works Cited paper), privacy/, js/ (os.js shell, tiles.js tiles,
                   clusters.js Home's clusters and pages, goldilocks.js window parts, sheet.js Works Cited,
                   sections/ windows and cluster tiles), photos/
dist/index.html    the finished dashboard (git-ignored; rebuild any time)
```

Everything else is built into the page. From the internet it loads only:
- the chart and map libraries (Observable Plot and MapLibre, pinned versions from jsDelivr);
- map tiles (OpenFreeMap);
- live weather (api.weather.gov) and radar (NOAA);
- pictures hosted by their publishers (movie posters, show images, book covers, video thumbnails).

Council meeting videos play from YouTube's privacy-enhanced player, only after you press play.

## Deploying (GitHub Pages)

In the repository, open **Settings → Pages** and set **Source: GitHub Actions**. Then:
- **Deploy site** builds and publishes on every push to `main`.
- **Refresh data** runs weekly for everything. It runs daily for the time-sensitive widgets: meetings, Council videos, news, events, weather, the Gem, the Swanee, Editions, drought, lake levels and KANDEX. It commits new data and triggers a redeploy.
- **Refresh jobs** runs weekly and daily and installs the packages it needs (requests, Playwright). It also reads Eat Cakes Bakery's Bakesy page, which needs a browser.
- **Refresh gas** commits the prices a small server reads at 9:00 and noon (`timer/gas_prices.py`), because GasBuddy refuses GitHub's servers. `etl/accept_gas.py` checks every value first.
- **On time.** GitHub runs its own schedules hours late, so the same server also starts **Deploy site**, **Refresh news**, **Refresh jobs** and **Refresh data** when they're due (`timer/refresh_timer.py`).
- **Urgent texts.** Every 5 minutes the same server checks for anything urgent and texts the site's editor through Twilio, so a timely post can go up right away (`timer/alert_texts.py`, `kdash-alerts.timer`). Each event texts once: one plain line and the widget's share link, the same link its Share button gives. Weather warnings text at any hour: the same list as the red emergency banner, read straight from the Weather Service. A crash or a full road closure happening now, a newly listed missing person, a City Council agenda once the City posts it (only days before the meeting), or a new Local Headlines story (breaking Kannapolis news, about four a week), texts only from 7 AM to 10 PM, at most 6 a day. These come from the live site's own data. The Twilio keys stay on the server, outside the repository.
- **Refresh news** runs every 30 minutes (since Dec. 15, 2026; it was every two hours), so a new story reaches the News tab within about half an hour. Each run also rebuilds the site.
- **Deploy site** also runs every 15 minutes and fetches NCDOT incidents fresh at build time. So they're never more than about a quarter hour old (GitHub can start scheduled runs a few minutes late). They aren't committed, so there's no history churn. Without the `DRIVENC_API_KEY` secret, it keeps the last committed snapshot. After two hours, the widget says it has no recent check instead of "All clear".

Add `KDASH_CONTACT` (and `CENSUS_API_KEY` and `DRIVENC_API_KEY`, if used) under **Settings → Secrets and variables → Actions**.

**Widget pages for search engines.** Most widget links are small pages that forward to the window, so search engines index only Home and the tab pages. Eleven widgets that gather many sources have a full page of their own in the sitemap (`WIDGET_PAGES` in `etl/build_site.py`):
- **/events/**, **/inspections/**, **/kcs/**, **/ccs/**, **/rss/**, **/people/**;
- **/budget/**, **/debt-service/**, **/growth/**, **/land/** and **/roads/**.

Each is the dashboard with that window open, with its own search title and description. Every page carries `robots: noimageindex`, since most pictures belong to outlets and businesses.

The Site Is Alive has a page too: **/alive/**. It opens from the Heartbeat tile, not a tile of its own, so the widget pictures skip it. Its preview is its own card, `site/share/alive.jpg`: the title beside the window's week animation and an example Tornado Warning banner. It's redrawn by hand when the window changes a lot.

**Missing addresses.** `site/404.html` shows "We're Sorry.  You have reached a page that has been disconnected or is no longer in service." Those are the Bell System intercept recording's words, page for number. A button goes Home.
- **The dial.** Above it, the dial logo, big, dials 411 (information). The finger wheel turns to the stop and springs back for 4, 1, 1, and each digit lights up below as it returns. For less motion, it's still, with all three digits lit.
- **The tones.** A tap plays, at once, the three rising tones that came before "We're sorry…" on a real phone line, and dials again. They're the Special Information Tone for Intercept: 913.8, 1370.6 and 1776.7 Hz, from Wikipedia's table.
- **Sound only on a tap**, never on its own. A muted speaker in the middle of the dial says so until then, with sound waves after.
- The old `/kannapolis-dashboard/` address forwards to the same place, keeping `?tab=` and `#widget`.

## When a harvester fails

Every scheduled workflow (data, news, jobs, gas and the deploy) ends by running `etl/report_problems.py`. Any source that couldn't be read, or step that failed, goes to one GitHub issue, **Harvester problems**.
- It gets a comment per workflow per day, listing what failed and why (GitHub emails it), and a table of each workflow's latest run.
- When every workflow runs clean, the issue closes itself. The next failure reopens it.
- **Waiting a day.** A source that couldn't be read keeps its last good copy and usually heals by the next run (a feed's 503, a slow county site). So it's reported only once it has failed for about a day: 20 hours, with first-failure times kept in the issue's body.
- **At once.** A crashed run, and the hand-kept notices below, are reported right away.
- **A sudden zero.** A Jobs employer that had 3 or more openings and reads 0 counts as a failure, not a filled board. Its last good count is kept even after a week of failures drops its old openings, so the zero keeps being reported until someone looks (RCCC moved its board on Dec. 6, 2026, and once its old openings were dropped, its zero went quiet).
- **Known outages.** An employer whose own careers page says its job board is down (Lowes Foods, since Dec. 2026) isn't a failure. Its notice is kept and shown.
- Notices that a hand-kept snapshot changed (posted hours and the like) aren't included.
- The repository is public, so the site's secrets are blanked out of every message.

Two kinds of notice go there on purpose:
- a hand-kept page a source has moved past ("the hand-kept chart needs updating": the City's org chart watch);
- a possible Kannapolis-roots obituary that only Legacy.com carries ("needs a look": send its funeral home's own link).

**Shop products** are read every day. A shop whose site can't be read keeps its last products. Once that runs past a week, it's reported here too (`products_read` in each shop's data: the last day its products came from its own site).

**Retries.** Some sources stumble on GitHub's servers, so a few harvesters retry before reporting.
- The Swanee feed and the NC Music Hall of Fame feeds: four times over about two minutes.
- Every Jobs employer: once more after 30 seconds.
- The City's and County's job boards (governmentjobs.com) are read once the listings appear, rather than when background traffic stops.

## Visitor analytics

Google Analytics runs on the live site only (`site/js/analytics.js`).
- Each widget opened is a page view at `/<widget>/`, with a `widget_open` event: via tile, link, shared link or back button, and the tab. A tile opened within 15 seconds of its press counts as via `nudge`, so the opens the presses bring can be counted.
- Each tab is a page view, and each share is GA's `share` event.
- Each tile sends **`widget_view`** once it's been half on screen for a second, with its window, tab, size and whether it was timely. So taps per showing can be measured.
- Custom dimensions in GA: Widget (`widget_id`), Tab (`tab`), Opened Via (`via`), Widget size (`widget_size`), Timely (`timely`).

**Clusters.** Every event carries `layout`: `clusters`, or `tabs` (`?clusters=0`), so the two can be compared. It's set on each event itself and in the page-view setup. A single `gtag("set")` of it, used at first, never reached GA4's events, so Layout is blank Dec. 23–24, 2026.
- A cluster's page, when opened, sends **`cluster_open`** with `cluster` and `via` (its lead-in, a list tile, the front page tile or See all). Then the page's own page view follows: a tab's, or `/?page=today`.
- Each lead-in's showings come as `widget_view` with `cluster-<id>`.
- A glance tile's button sends **`glance_action`** (`widget_id`, `action`: Call, Pay, Report 24/7).
- A letter in the A–Z tile sends **`index_letter`**.
- GA has custom dimensions to report on them, all event-scoped: Cluster, Glance action, Index letter and Layout.

**More in the window's cluster.** A visit that starts at a shared link gets a footer under each window, in the colors of the cluster the window belongs to ("More in Food & Drink"). It holds:
- up to nine of that cluster's widgets (six on a phone): what's timely there first, in Right now's words, and the others taking turns day by day;
- a **See all of Food & Drink** button to the cluster's page;
- a smaller link to everything.

The code is `moreFooter` in `site/js/os.js`, with the cluster from `defineRelated` in `site/js/clusters.js`. A window in no cluster keeps Right now's timely items and **See everything on Kannapolis Talk**. Opens from the footer are sent with `via: "more"`.

**Accessibility.** The aim is WCAG 2.2 AA. Every page and window was checked with axe (axe-core, run in headless Chrome, Dec. 27, 2026), then fixed:
- text contrast of 4.5:1 or better. Filled buttons use `--accent-fill`, a deeper blue than the accent. Colored bars pick black or white by the WCAG formula (`inkOn` in `site/js/ui.js`).
- a "Skip to the page" link;
- photo links named for their stories;
- the meetings calendar, crossword and slide puzzle as labeled groups, not grids;
- maps as map regions, not pictures;
- keyboard access to scroll boxes;
- animations that stop for visitors who ask for less motion;
- buttons and links at least 24px, or spaced apart (2.5.8).

`site/js/a11y.js` fixes three more things site-wide, as they appear. Each chart is read as one picture with a name. A link or button's spoken name is the words it shows, with its extra detail in words only screen readers hear (WCAG 2.5.3). And a table box that scrolls sideways (`.table-wrap`) can be reached with Tab and scrolled with the arrow keys, named for its table.

**Keyboard walk-through** (Dec. 28, 2026; Home, the tab pages and the busiest windows, desktop and phone). It found and fixed:
- "Skip to the page" only scrolled: the in-page link handler in `site/js/os.js` now moves the keyboard focus too;
- buttons styled with `all: unset` lost their focus outline (the A–Z letters, Right now, the countdowns, Today's "See all"): each has its own `:focus-visible` outline again;
- the crossword's clues were mouse-only: each is now a button that jumps to its squares, and the focused square has a dark ring;
- the maps' "find my location" button had no name when location isn't available (`nameGeolocate` in `site/js/maps.js`).

**New things get the same check.** Each new or changed widget, window or page is run through axe in both themes, at desktop and phone width, before it ships.

**Faint text** is fixed in two ways:
- **At the source**, where a color was simply wrong. The light theme's `--text-muted` is #5f5d59 (5.5:1). And 19 rules named a `--muted` variable that never existed, so they showed their faint fallback grays.
- **By a contrast fixer** in `site/js/a11y.js`. It checks each piece of text, as it appears, against its real background, counting see-through layers, gradients and fading. It moves text that falls short toward white or black only as far as it needs, so a business's or widget's own color stays recognizably its own. It works in small idle slices and redoes itself when the theme changes.
- A widget that picks its own text color marks itself `data-a11y-own` (the Site Is Alive bars, `inkFor`).

**The Accessibility page** ([kannapolistalk.com/accessibility](https://kannapolistalk.com/accessibility/), `site/accessibility/index.html`) tells visitors all this in plain words. It's linked beside Privacy in the footer and in the A–Z. It gives:
- the score: all 163 pages and windows with no problems found on Dec. 28, 2026, up from 24, and 0 problems, down from 889. That's in the dark theme and the light (the saved `kdash-theme` and `kdash-theme-until` set before each page; the device's setting emulated too).
- that Privacy, Accessibility and Works Cited follow the sun like the rest of the site: `sun_theme_script()` in `etl/common.py` copies the front page's script into them at build time.
- what's still to do: the keyboard walk-through for the remaining windows, and a VoiceOver check;
- an email for reporting a problem.

Rerun the check and change its numbers and date together.

**Easy to read.** Every window is measured with the readability meter. It reports the Flesch-Kincaid grade and Flesch ease of its prose, words and reading time, the longest sentence, characters per line, tiles, choices, and how many screens tall it is on a phone. The Sources line is left out. Other people's quoted words (job postings, obituaries, news, agendas) are reported apart.
- The site's own writing averages grade 7.1 across 106 windows. Plain-language guides aim for 8 or lower.
- Paragraphs, list items and definitions in a window wrap at `max-width: 56ch`, about 77 real characters, since a `ch` is a zero's width. WCAG 1.4.8 asks for 80 or fewer.
- The rule has zero specificity, so any width a widget sets wins.
- The window's one-line subtitle is left alone, so nothing is cut shorter with "…". The two centered paragraphs (Sky's hint, the Works Cited count) stay centered.
- The Accessibility page's "Easy to read" section tells visitors.

**Add to Home Screen (iPhone and iPad).** Safari has no install prompt, so `site/js/homescreen.js` shows a small banner explaining Share → Add to Home Screen.
- It shows in Safari on iOS only, after 30 seconds on a first visit.
- It never shows when the site was launched from the Home Screen, or with a window open.
- "Not now" hides it 30 days; × hides it for good.
- It sends `homescreen_hint` (shown, later, never), and launches from the icon send `homescreen_launch`.

**The reports.** The project's server emails a daily report every morning at 7:00, and on Mondays a weekly one at the same time (`etl/ga_weekly.py`, `--daily`; sent by `timer/ga_mail.py`).

The daily one opens with **Promote today**: up to five things worth posting in local groups that day, each with its link, from the site's own data. They can be:
- a one-time event today or tomorrow;
- a City Council meeting;
- no school or back to school tomorrow, or an early release;
- a new crossword;
- Work Wednesday's job counts;
- the weekend, on Fridays;
- the Sunday Edition;
- the widgets that spread from shared links the day before.

Then come visitors, most-opened widgets, how they were opened, and tile taps per showing. A Clusters section follows: visitors and opens by layout, and cluster pages opened and how. It also gives each lead-in's showings and taps per 100 showings, glance-tile buttons and A–Z letters. Lead-ins are kept out of the widget tables. Last come traffic sources and devices, Google searches from Search Console, and suggestions for the week ahead.

They're emailed, not posted, because this repository is public.
- Analytics is read by a read-only service account.
- Search Console is read with the site owner's view-only sign-in (`gsc-token.json`).
- Keys and the mail password stay on the server.
- `python3 etl/ga_weekly.py` prints the report anywhere the key is (`GA_KEY_FILE`, default `.secrets/ga-key.json`).

## License

[GNU General Public License v3.0](LICENSE). The code is free to use, change and share, with its copyright notice and license kept. A modified version you share must also be GPL-3.0 (sections 4 and 5).

Every source, with its data, words and pictures, still belongs to its publisher. All of them are listed in [Works Cited](https://kannapolistalk.com/works-cited/) (and [SOURCES.md](SOURCES.md)). **This is an independent community project, not an official City of Kannapolis product.**
