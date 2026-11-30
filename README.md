# Kannapolis Talk: Civic Dashboard

An open-data dashboard for **Kannapolis, North Carolina**, built by a resident for residents: who lives here, how the city is growing, how land is zoned, how the budget and debt work, what's happening, and who to contact.

**▶ Open the dashboard: https://kannapolistalk.com/**

It's **one self-contained HTML file** built by a small Python script. No Node, no venv, nothing to install.

[![The Kannapolis Civic Dashboard home screen in Smart mode on a dark woven background: a Right now line (Wind Advisory until Thursday 10 AM, Thanksgiving pickup delay, events at the library, tonight's Celebration of Lights, a new council meeting video) above chapters with golden-ratio tile sizes. At Home: full-width weather led by a red Wind Advisory card (what, impacts, what to do) over the current conditions and a 5-day forecast, then waste collection with holiday delays, drought level, utility bill, lakes and rivers. Getting Around: gas prices and NC By Train. Out & About: library, events, the Swanee, Cannon Ballers, the Gem and Parks & Recreation. Local Flavor: Editions bookstore, What-A-Burger and Old Armor Beer. City Hall: council videos, city news, meetings and council. Safety: police and fire with their chiefs and 911 buttons. Community: homeless students and the K-Town Connection podcast. About This Site: 200 official sources, top publishers and data freshness](docs/dashboard.jpg)](https://kannapolistalk.com/)

## Quick start

```bash
python3 etl/run_all.py          # fetch all data and build dist/index.html
open dist/index.html            # or double-click it
./serve.sh                      # view it on your phone too (same Wi-Fi)
```

- `python3 etl/run_all.py site`: rebuild the page only (instant, no downloads)
- `python3 etl/run_all.py meetings videos news events weather gem swanee editions drought site`: refresh the time-sensitive widgets, then rebuild
- Steps: `budget census council meetings videos events gem swanee made editions whataburger weather news org police fire baseball utility waste drought parks zoning property site` (`property` takes 5–30 min; the county GIS server is slow)

**Requirements:** Python 3.10+ for the data steps (standard library only). Building and serving also work on macOS's built-in Python 3.9. Two exceptions: the weekly jobs harvest (`etl/build_jobs.py`), which needs `requests`, Playwright with Chromium, and a checkout of [kannapolis-jobs](https://github.com/bradspry/kannapolis-jobs) in `.kannapolis-jobs/`; and Gas Prices (`etl/build_gas.py`), which reads GasBuddy through `py-gasbuddy` 0.7.2 on Python 3.13+ (locally, without it the step keeps the last prices; on GitHub a missing package fails the run).

Several widgets follow Brad's own scripts: KANDEX ([kannapolis-stocks](https://github.com/bradspry/kannapolis-stocks)), Gas Prices ([kannapolis-gas](https://github.com/bradspry/kannapolis-gas)), City Water & Sewer's lake levels ([kannapolis-water-levels](https://github.com/bradspry/kannapolis-water-levels)), City Roads ([kannapolis-city-roads](https://github.com/bradspry/kannapolis-city-roads)) and Homeless Students ([kannapolis-mckinney-vento](https://github.com/bradspry/kannapolis-mckinney-vento)). Their settings (companies, ZIP codes and stations, lakes and gauges, road types, districts) are read from each script with `ast.literal_eval` (`common.repo_constants`), from a `.kannapolis-*/` checkout if there is one, else from GitHub, so a change to a script carries over without running its code.

**Settings:** copy `.env.example` to `.env` (git-ignored).

| Setting | Purpose |
|---|---|
| `KDASH_CONTACT` | Your name and email, sent in the User-Agent of every data request so publishers know who is harvesting |
| `CENSUS_API_KEY` | Optional, [free](https://api.census.gov/data/key_signup.html); adds an income-over-time chart |
| `DRIVENC_API_KEY` | Optional, free [DriveNC developer key](https://www.drivenc.gov/developers/doc); powers NCDOT Incidents |

## Using the dashboard

The home screen is a grid of widget tiles. **Tap a tile to open the full widget in a window.** Links like `#budget` open a window directly.

**Edit** lets you:
- **Resize** tiles: S, M, L, XL. Bigger sizes show more detail; XL shows as L on phones.
- **Rearrange** tiles by dragging. On a phone, drag the ⠿ handle; with a keyboard, focus the handle and use the arrow keys.
- **Add or remove** tiles: any widget can go on any tab (Home, City, Entertainment, Jobs, Transportation); “–” takes it off the current tab, and **Add a widget** lists everything not on it, by subject.
- **Add blank space**: an invisible tile, resizable and draggable like the others, for leaving gaps in the layout. Its “–” deletes it.
- **Pin**: the pin button holds a widget in the top-right corner of the tab; the others flow around it. One pin per tab; press it again to unpin. The Jobs tab starts with School Bus Drivers pinned.

The dashboard is a set of color-coded folder tabs, each with its own layout (`?tab=city` links straight to one). Home shows every widget unless it's removed, so new widgets appear there by themselves; the other tabs show only the widgets put on them. Your layouts are saved in your browser, one per tab. While `./serve.sh` is running, **Save as default (all tabs)** writes every tab to `data/manual/home_layout.json`, the default for every visitor once committed. **Reset** returns the current tab to its default.

**Sharing a tab.** Link previews (Facebook and others) come from Open Graph tags, which Facebook reads without running the app, so `?tab=jobs` alone would preview as the home page. Share **https://kannapolistalk.com/jobs/** instead: the build writes `dist/jobs/index.html` with the Jobs tab's own title, description and picture (`site/share/jobs.jpg`, 1200×630), and the page forwards to the Jobs tab. More tabs can be added in `SHARE_PAGES` in `etl/build_site.py`. The main link previews with `site/share/home.jpg` (tags in `site/index.html`): the Home tab's At Home widgets, taken without the Right now line or the weather tile so a passing alert doesn't date it. Both pictures show kannapolistalk.com in the top bar in place of the Feedback and theme buttons. The pictures are snapshots; retake them when a tab changes a lot.

**Sharing a widget.** Every window has a **Share** button in its title bar: on phones the system share sheet (Facebook, then "Share to a group"), everywhere Facebook's share dialog and Copy link, with no Facebook script on the page. Each widget has its own link, **https://kannapolistalk.com/&lt;widget&gt;/** (for example `/waste/`, `/whataburger/`, `/job-lilly/`): a small page that opens the widget's window and previews on Facebook with a picture of the widget itself. The deploy takes those pictures: the page has a card view (`?card=<widget>`, `cardMode` in `site/js/os.js`: the site's name and address over the widget at XL, 1200×630), and `etl/share_shots.mjs` drives headless Chrome through every widget, waiting for each one's maps to draw. The preview text leads with whatever is timely for that widget that day (the same reasons as Right now). Picture names carry the date (`share/w/waste-2026-11-27.jpg`), since Facebook caches a link's preview. The local preview skips the pictures (they take a minute or two); `KDASH_CARDS=1 python3 etl/build_site.py` makes them.

Gas Prices has its own card, also in a Share row inside the window. **https://kannapolistalk.com/gas/** previews with a Price board drawn from that day's data at every build (`etl/share_cards.py`): the five cheapest regular, three diesel, aviation fuel, the week's trends and any notice such as the gas tax suspension. Its file name carries the date and price (`share/gas-2026-11-26-2.60.png`): a new price gets a fresh card, and a post keeps the card from the day it was shared.

**Older posts keep their pictures.** Each deploy starts from an empty `dist/`, and Facebook fetches a post's picture again later, so a post whose picture was gone would go blank. The site lists its dated pictures in `share/published.json`; each deploy brings back the ones still within `KEEP_DAYS` from the live site (`keep_published` in `etl/share_cards.py`): gas cards for 30 days, widget pictures for 14 days.

### Smart tabs

Every tab arranges itself for the moment, as a story told in chapters. The rules live in `site/js/pulse.js`.

**How widgets are scored.** Each widget's score adds up:

- **How timely it is right now.** Rules read only the widget's own data and the clock: a holiday pickup delay tomorrow, an event tonight, a City Council meeting today (other boards stay on their own tabs; a meeting drops off once it's over), live music at Old Armor, the West Avenue Express running, a weather alert, a new council video, gas down this week.
- **Its everyday usefulness** (`BASE`).
- **A little extra** for widgets this browser opens often, and for an early place in the saved layout.

**Chapters on each tab** (`STORIES`, one story per tab):

| Tab | Chapters |
|---|---|
| Home | At Home · Shop & Eat Local · Getting Around · Out & About · News · City Hall · Safety · Community · Work & Money · About This Site |
| City | City Services · Public Safety · City Hall · Downtown & Parks · Budget & Taxes · People & Growth · Community · About This Site |
| News | In Smart mode, a newspaper front page (`site/js/sections/frontpage.js`, stories merged by `etl/build_frontpage.py`): the lead, three stories under it, In Brief, From City Hall, Columns, More News, ranked by freshness, how many kinds of source covered a story, Kannapolis, original reporting and pictures. Pictures crop around the faces in them, found at build time by OpenCV's YuNet face detector (`etl/models/`, MIT; `face_focus` in `etl/common.py`). Mine and Edit show its tiles: Local Reporting · Local TV & Papers · From the City |
| Food & Drink | Coffee & Tea · Eat · Local Beer · From the Farm & Pantry |
| Entertainment | Shows & Events · Games & Getting Out · Read, Watch & Listen |
| Jobs | Built from the employer list (`jobsStory`): Public Service · Schools · Health Care · Colleges & Universities · Industry (with the KANDEX) · Retail & More |
| Transportation | Driving · Buses & Shuttles · Trains & Planes |
| Shopping | Fashion · Downtown Kannapolis · Around the Area |

- **City** carries every widget powered by City of Kannapolis data (per `sources.csv`), including City-run events, parks, the Gem and Swanee theaters, West Avenue Express and City jobs.
- **About This Site** always comes last (`last`).
- **Rising chapters:** `rises` moves a chapter up to just under the opening one while one of its widgets is that timely. Home's News rises at 40: several newsrooms on one Kannapolis story, a new Kannapolis story from the Compass, a City closure notice.
- **Dated chapters:** `leads` puts a chapter first between two dates, and `during` changes it between two dates. From Thanksgiving through Cyber Monday (Nov 26–30), Home's Shop & Eat Local leads as **Cyber Monday**, stores with goods only (Elle's Tique, 3 Jems, Sweetest Beginnings, CARDIACS, Editions; no food), and the food and drink places move to Out & About.
- **Fixed sizes:** a chapter's `big` list keeps a widget large whatever its score (City Council; Flights; Water and Stormwater on City; Provisions in Eat), and its `small` list keeps one in the smallest spot (Council Videos).

**Tab-specific rules:**

- **Shopping:** a shop scores for its dated event (70 on the day, 50 the day before), a holiday closing today (55), opening early, staying late or closing early today (35–40), and a small edge for being open now (12).
- **Shopping and Food & Drink:** when nothing is timely, Right now suggests dinner instead of "Nothing out of the ordinary": an in-stock cut from Cook Cattle Farm's store, a different one each day (`quiet`), opening the farm's window.
- **Jobs:** an employer's score is its number of openings, boosted by openings first seen in the last week. `build_jobs.py` records each opening's `first_seen` across weekly harvests; listings show a New tag, and the window has a New this week filter. The pinned School Bus Drivers widget keeps its top-right corner in the lead chapter.

**Layout:**

- The chapter holding the most timely widget leads; the rest keep their order. Each chapter has a heading and a one-line lede: its most timely reason, or what it covers.
- Within a chapter, the best-scored widgets take the biggest slots, in golden-ratio proportions (about 1 large : 1.6 medium : 2.6 small), packed into 4×2 bands with no gaps. The large feature alternates left and right from band to band.
- The lead chapter opens with two large tiles side by side. Only something like a weather alert takes the full width.
- On a phone, each chapter opens with one or two full-width mediums, then pairs of smalls.
- Blank spaces you add to Home in Edit become pauses at chapter ends, spread by the golden ratio.
- A widget taken off Home only comes back for something timely.

**Right now.** A line above the chapters lists the top reasons (each opens its widget), and timely tiles glow. The arrangement rechecks every 10 minutes.

**Published vs. local.** On the published site every tab is always Smart, with no Edit button and no Smart | Mine switch. Both appear only on the local preview (`./serve.sh` on localhost or the LAN, the same rule that keeps Google Analytics off there). There, **Arranged: Smart | Mine** switches to the tab's saved layout, per tab and per browser, and Edit always works on Mine.

**Adding a story** to another tab is one entry in `STORIES`.

## Testing on your phone

```bash
./serve.sh
```

It prints the address to open on your phone (for example `http://192.168.1.20:5180`). Each page load rebuilds first if anything in `site/` or `data/` changed, so **just reload the phone to see edits**.

`serve.sh` uses macOS's built-in, Apple-signed Python because the macOS firewall silently blocks phone connections to unsigned programs (Homebrew Python or Node). You can also AirDrop `dist/index.html` to the phone.

## Sourcing

Every fact on the dashboard is cited and verified. The rules:

- **Cite every source.** Each one has a row in `data/manual/sources.csv` (shown on the About the Data page; `python3 etl/readme_sources.py` refreshes the table below), and a widget links the source where it shows the fact.
- **Verify against the source itself, read in full.** Search-engine summaries, snippets and second-hand reports don't count. A page that can't be read (blocked or behind a login) isn't worked around: someone reads it in a browser, or the detail is left out.
- **Say whose judgment, and for when.** A claim names its source and period: "2025 water report", "State record via EPA, data as of Oct 7, 2026". Official records (State and federal data) come first, then the City's own releases, then news reports.
- **Hand-entered data says where it came from.** A file in `data/manual/` carries a source note (`_source` or `source`): the document, its date, and how it was checked (**machine-parsed** means read by a script, then checked by hand).

## Widgets and sources

| Widget | Source | Updated |
|---|---|---|
| Kannapolis Police | [KPD web page](https://www.kannapolisnc.gov/KPD): 911 and non-emergency numbers, online services, notices; serious-crime counts from KPD's quarterly crime reports (PDFs); the chief's photo from the City org chart | **Machine-parsed**: `data/manual/kpd.json`, `kpd_part1_crimes.csv`, `kpd_quarterly.csv` (checked against each report's total) |
| Kannapolis Fire Department | [KFD web pages](https://www.kannapolisnc.gov/kfd): 911 and KFD numbers, free resident programs, after-a-fire forms, the five stations (mapped with the Census geocoder; nearest-station finder runs on the device); the chief's photo from the City org chart | **Machine-parsed**: `data/manual/kfd.json` |
| Kannapolis Cannon Ballers | Team's [2027 schedule](https://img.mlbstatic.com/milb-images/image/upload/milb/kljjd0xd8n8fto71x49u.pdf) (image PDF): next home game, home stands, month calendars, add-to-calendar | **Machine-parsed**: `data/manual/cannonballers_2027.csv` (checked: 132 games, 66 home) |
| Pay Utility Bill | City [Customer Service & Utility Billing](https://www.kannapolisnc.gov/customer-service): every way to pay, card-fee and due-date calculators (on device), help | **Machine-parsed**: `data/manual/utility_billing.json` |
| Parks & Recreation | City [Parks & Recreation](https://www.kannapolisnc.gov/parksandrec) pages: park finder by amenity with map and on-device nearest park, shelters, sports sign-up, greenways, seasonal attractions, rules; during the holidays, [A Kannapolis Christmas](https://www.kannapolisnc.gov/christmas) and [Winterland Express](https://www.kannapolisnc.gov/winterland-express) train reservations (tonight's reserve or walk-up status, on device). A night the City closes the lights for weather (its notice on the Christmas page) goes in `holiday.weather_closed`; Parks, Upcoming Events and Right now then say "Closed tonight" | **Machine-parsed**: `data/manual/parks.json` (map locations: Census geocoder, Cabarrus County GIS) |
| Christmas Parade | City [Christmas Parade](https://www.kannapolisnc.gov/christmasparade) page and its parade parking map: date and time, a street map of the route (start, City Hall, the Gem Theatre, finish) and Main Street's staging area, road closures by time, parking, entries. Shown from mid-November through parade night; timely on Smart tabs the week of the parade | **Machine-parsed**: `data/manual/parade.json` (route and staging lines: OpenStreetMap street lines; City Hall and Gem Theatre: Census geocoder) |
| The Gem Theatre | [gem-theatre.com](https://gem-theatre.com/Tickets) ticket page (scraped; adapted from kannapolis-movies): now showing, coming soon, special screenings, prices, policies | Automatic, daily |
| The Swanee Theatre | Swanee's public [events feed](https://swaneetheatre.com/events/) (WordPress Events Calendar API), [weekly happenings](https://swaneetheatre.com/weekly-happenings/), [rental info](https://swaneetheatre.com/rent-the-swanee/) | Shows: automatic, daily. Weekly/rental: **machine-parsed** (`data/manual/swanee.json`) |
| Made in Kannapolis | Featured maker: [Old Armor Beer Company](https://www.oldarmorbeer.net) (veteran-owned brewery, 211 West Ave): beers, taproom hours with open-now (on device), Pay It Forward board, contact; upcoming live music from the [calendar on its Weekly Schedule page](https://www.oldarmorbeer.net/events-1) | Live music: automatic, daily. Everything else: **machine-parsed** (`data/manual/made.json`) |
| Elle's Tique (Shopping tab) | The women's boutique at 109 West Ave: new arrivals (name, price, picture, link) and the shop's announcements from the [ellestique.com](https://ellestique.com) home page (a Shopify store; one request a day, since its products.json rate-limits automated clients); hours with open-now, address, category links, payment plans, shipping and the owner's About blurb | New arrivals: automatic, daily. Hours and details: **machine-parsed** (`data/manual/ellestique.json`; the posted hours are checked daily and a change is logged) |
| 3 Jems Boutique (Shopping tab) | The women's boutique at 147 West Ave, owned by sisters Jenna, Emilee and Meredith: the Sister's Picks of the Week (each sister's favorites: name, price, picture, sold out, whose pick) and the shop's announcement from the [3jemsboutique.com](https://www.3jemsboutique.com) home page (a Shopify store; one request a day); Kannapolis hours with open-now, phone, email, address, category links, shipping and returns, and the sisters' story from the About page | Picks: automatic, daily (the home page's weekly new-arrivals time is checked and a change is logged). Hours and details: **machine-parsed** (`data/manual/jems.json`) |
| Sweetest Beginnings (Shopping tab) | The mama, baby & gifts boutique, moved from West Ave to 349-B Copperfield Blvd, Concord: featured products (name, brand, price, picture, sold out) and its shipping notice from the [shopsweetestbeginnings.com](https://shopsweetestbeginnings.com) home page (Shopify; one request a day, since its products.json and collection pages rate-limit automated clients); hours with open-now, category links, wish list; a dated store event (Black Friday 2026 at the new store) shows on the widget and in Smart mode up to its day | Products: automatic, daily. Hours, address and the event: **machine-parsed** (`data/manual/sweetest.json`; the posted address and hours are checked daily and a change is logged) |
| CARDIACS Sports & Memorabilia (Shopping tab) | The sports-card and memorabilia shop at 133 West Ave (since 2007; also in Apex): Just Released products, its shipping and Toys for Tots notices, and any posted holiday hours from the [thecardiacs.com](https://www.thecardiacs.com) home page (Shopify; one request a day); the Kannapolis store's address, hours and phone from its [Locations](https://www.thecardiacs.com/pages/locations) page; posted holiday hours become the shop's special hours, so open-now knows it's closed on Thanksgiving | Products, notices and holiday hours: automatic, daily. Address, weekly hours and phone: **machine-parsed** (`data/manual/cardiacs.json`) |
| The Spice & Tea Exchange (Shopping tab) | The Kannapolis spice and tea shop at 102 S Main St (owner Claire; 85+ seasonings hand-mixed in the store, a tea bar, curbside pickup), from its [store page](https://www.spiceandtea.com/a/store-locator/kannapolis.html) (one request a day): weekly hours (checked daily, a change is logged), holiday hours parsed into special hours (Thanksgiving closed, open late for the Christmas Parade, Christmas Eve, Christmas and New Year's Day), the storefront photo, phone and email. The chain's product pages answer automated clients with 429, so the widget shows the storefront and the coming holiday hours instead of products | Hours and holiday hours: automatic, daily. Details: **machine-parsed** (`data/manual/spicetea.json`) |
| Cook Cattle Farm (Shopping tab) | The 7th-generation family farm (est. 1860) at 1331 Old Concord/Salisbury Road, Concord: products from its [GrazeCart farm store](https://cookcattlefarm.com/store) (one request a day; schema.org Product markup: name, price per pound, picture, in stock), in stock and signature items first (ground beef, eggs, steaks, brisket, roasts, chicken); meat store hours, bulk meats, address and phone from its home and Contact pages | Products: automatic, daily. Hours and details: **machine-parsed** (`data/manual/cookcattle.json`) |
| Provisions on Main Market & Deli (Shopping, Entertainment) | "The POM", the market and deli at 1111 S Main St in Midway (owners Anna Claire & Kenny): its events (live music, karaoke, Photos with the Grinch) from the [home page](https://www.provisionsonmain.com) and its sandwiches and small plates with prices from the [Deli Menu](https://www.provisionsonmain.com/deli-menu) (two requests a day), shown as a deli board; today's special (Wine Down Wednesday, NFL Sunday Ticket, beer buckets), open now, sides, charcuterie, meats and cheeses, photos and the owners' story; an event today leads the Smart tabs | Events and menu: automatic, daily. Hours, specials and details: **machine-parsed** (`data/manual/provisions.json`; the posted hours are checked daily) |
| B&K Tea Cafe (Shopping, Entertainment, Home) | The bubble tea cafe at 103 West Ave (est. 2020): its four most popular drinks with photos, the full menu with small and large prices and customer favorites (milk tea, fruit tea, special teas, matcha, Vietnamese cream coffees), sugar and ice levels, toppings and mochi, from [bkteacafe.com](https://www.bkteacafe.com) and its menu boards, plus a pickup order button for its [Square store](https://bk-tea-and-coffee-company.square.site/?location=LM70TE8CHMHC2). Address and phone from Explore Cabarrus; hours aren't posted, so the widget says to call | **Machine-parsed** (`data/manual/bktea.json`; the menu is on images on the cafe's site) |
| Putthaus (Entertainment, Home) | "Putts & Pints", indoor 18-hole mini golf and golf simulators at 239 West Ave: open now (daily 10–10), today's mini golf rate (weekday or weekend; 3 and under free), the challenge hole, ways to play, course and simulator photos, simulator booking ([Booked Bays](https://bookedbays.com/client/putthaus)) and the party request form, from [putthaus.net](https://www.putthaus.net) | **Machine-parsed** (`data/manual/putthaus.json`) |
| Girl Grind Beverage Co. (Shopping, Entertainment, Home) | The walk-in and drive-thru drink shop at 806 S Main St (corner of Bethpage Road): best sellers with photos, the month's signature drinks (espresso or chai, energy, fizzy), coffee, milkshakes and smoothies, build-your-own fizzy and the monthly vendor market, from its [website](https://swansoncreate.wixstudio.com/girlgrind) and menu boards. Hours aren't posted, so the widget says to call; once the month passes, the signature drinks are labeled as the last posted | **Machine-parsed** (`data/manual/girlgrind.json`; the menus are images on the shop's site) |
| K-Town Connection | The Kannapolis podcast's newest episodes: its [YouTube channel](https://www.youtube.com/@KTownConnection/videos) feed matched by episode number to its [podcast feed](https://feed.podbean.com/ktownconnection/feed.xml) (Podbean, the one [Apple Podcasts](https://podcasts.apple.com/us/podcast/k-town-connection/id6819690593) lists); watch in place, listen, or open either app | Episodes: automatic, daily. Show details: **machine-parsed** (`data/manual/ktown.json`) |
| Editions | [Editions Coffee Shop & Bookstore](https://www.editionsbookstore.com): [new arrivals](https://www.editionsbookstore.com/page/NewArrivals), [events](https://www.editionsbookstore.com/page/events), [coffee](https://www.editionsbookstore.com/page/CoffeeShop), [yarn](https://www.editionsbookstore.com/page/yarn); store and drive-thru open-now (on device) | Books, events: automatic, daily (10 s between requests, per the site's robots.txt). Coffee, yarn, hours: **machine-parsed** (`data/manual/editions.json`) |
| What-A-Burger #1 | [what-a-burger1.com](https://www.what-a-burger1.com) and its [online menu](https://www.What-A-Burger1.com/order): open-now (on device), local favorites, searchable menu with prices | **Machine-parsed**: `data/manual/whataburger.json` (menu is drawn by JavaScript; recheck prices when updating) |
| City Council Meeting Videos | City of Kannapolis [YouTube playlist](https://www.youtube.com/playlist?list=PLVO_mqWw3g38u7X_oE4-9k0F2BN05dEaX) (public RSS feed) and [live streams](https://www.youtube.com/@CityofKannapolis/streams); agendas from the City's meeting portal | Automatic, daily |
| Waste Collection | City [Garbage, Recycling & Yard Waste](https://www.kannapolisnc.gov/Garbage) and [What's My Day?](https://www.kannapolisnc.gov/Government-Departments/Garbage-Recycling-Yard-Waste/Whats-My-Day) pages: report a missed pickup, holiday delays and loose-leaf season (on device), what goes where, set-out rules, carts; links to the City's [CARTology](https://apps.apple.com/us/app/cartology/id1368037662) pickup-day lookup and app | **Machine-parsed**: `data/manual/waste.json` |
| City Water & Sewer | City [Water & Sewer page](https://www.kannapolisnc.gov/Water-Sewer-Stormwater), its 2025 Water Quality Report, FY 2025-26 Wastewater Collections Report and fee schedule; lake levels and stream flow from [kannapolis-water-levels](https://github.com/bradspry/kannapolis-water-levels) | **Machine-parsed and checked by hand**: `data/manual/watersewer.json`; `etl/build_watersewer.py` checks the City's page weekly and flags newer reports. Lakes: read daily |
| Stormwater & Flooding | City [Stormwater page](https://www.kannapolisnc.gov/Government-Departments/Stormwater) and fee schedule; FEMA [National Flood Hazard Layer](https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer/28); flood alerts and rain from the National Weather Service; address lookups on the State's [FRIS](https://fris.nc.gov/fris/) | `data/manual/stormwater.json`; `etl/build_stormwater.py` reads FEMA's flood zones weekly into `data/generated/geo/floodzones.json` (loaded only when a flood map shows); NWS live |
| Current Drought Conditions | City [Drought Guidance](https://www.kannapolisnc.gov/drought) page (current water-conservation level and news) and the [U.S. Drought Monitor](https://droughtmonitor.unl.edu/) for Cabarrus and Rowan counties (weekly, two years of history) | City level and Drought Monitor: automatic, daily. Tips and level descriptions: **machine-parsed** (`data/manual/drought.json`) |
| Cabarrus County Public Library | Library [events calendar](https://cabarrus-cep.bc.sirsidynix.net/events/list/) (public API: programs and closures at every branch, Kannapolis Library and Afton Ridge first) and a search box that opens the [library catalog](https://cabarrus.ent.sirsi.net/client/en_US/default/) (the catalog itself isn't scraped) | Events: automatic, daily. Branches: **machine-parsed** (`data/manual/library.json`) |
| NC By Train | NC By Train (N.C. Department of Transportation) [Piedmont](https://www.ncbytrain.org/schedules/piedmont) and [Carolinian](https://www.ncbytrain.org/schedules/carolinian) schedules (every departure from Kannapolis, with the next train and countdowns worked out on the device) and the [Kannapolis station page](https://www.ncbytrain.org/stations/kannapolis-kan) (station hours, tickets, services and connections) | Schedule: automatic, daily. Links and train descriptions: **machine-parsed** (`data/manual/train.json`) |
| Rider Transit | Concord Kannapolis Area Transit's official [GTFS feed](https://passio3.com/concordKat/passioTransit/gtfs/google_transit.zip) (routes, stops, schedules, route shapes) drawn as a system map, with live bus positions and service alerts from its GTFS-realtime feeds (read in the browser every 30 seconds), the next scheduled buses at your nearest stop, hours, holidays and fares from [ckrider.com](https://ckrider.com/) | Schedule: automatic, weekly. Buses and alerts: **live**. Hours and fares: **machine-parsed** (`data/manual/transit.json`) |
| Rider ADA Paratransit | Rider's [accessibility page](https://ckrider.com/accessibility/): who qualifies, booking, fares and phones, with the ¾-mile service area drawn around every bus route and an "am I in the service area?" check | **Machine-parsed** (`data/manual/transit.json`); service area from the GTFS routes, weekly |
| West Avenue Express Shuttle | The City's [announcement](https://www.kannapolisnc.gov/news/ID/348/Free-West-Avenue-Express-Shuttles-Return-to-Downtown-Kannapolis) and [parking page](https://www.kannapolisnc.gov/Community/Parking): the free downtown loop's stops (placed from the City's parking map, streets from OpenStreetMap), days, hours and season, with "running now / next run" worked out on the device | **Machine-parsed** (`data/manual/transit.json`) |
| Flights | Every nonstop from Concord-Padgett Regional Airport, gathered by [kannapolis-travel](https://github.com/bradspry/kannapolis-travel) (`fetch_routes.py --flights-only`) from the airport's [Airlines page](https://concordairportnc.com/Airline-Information/Airlines), with [OurAirports](https://ourairports.com/data/) locations; a great-circle route map; [parking](https://concordairportnc.com/Airline-Information/Parking) and [terminal directions](https://concordairportnc.com/Airline-Information/Directions) | Routes: automatic, weekly. Airport facts: **machine-parsed** (`data/manual/flights.json`) |
| NCDOT Incidents | NCDOT [DriveNC events API](https://www.drivenc.gov/developers/doc) (needs a free developer key, `DRIVENC_API_KEY`): crashes, closures and roadwork in a box around Kannapolis (I-85 from exit 54 to exit 65 and the streets in and around the city; the same box as kannapolis-spider), on a map, with what's happening now and what's coming up; a crash or full closure leads the Smart tabs | Automatic, every 15 minutes (fetched by Deploy site at build time) |
| City Roads | Which Kannapolis streets the City maintains and which NCDOT does, mapped from OpenStreetMap inside NCDOT's Powell Bill boundary, following [kannapolis-city-roads](https://github.com/bradspry/kannapolis-city-roads); plus the City's [Streets](https://www.kannapolisnc.gov/Government-Departments/Streets) department: report a problem (704-920-4444; streetlights to Duke Energy), the official mileage (about 250 miles of streets, 100 of sidewalks), director Michael Rattler, the 25-MPH request and forms, and street, sidewalk and NCDOT projects from the [City Projects](https://www.kannapolisnc.gov/CityProjects) list | Roads: automatic, weekly. Streets department and projects: **machine-parsed** (`data/manual/streets.json`) |
| Jobs (one widget per employer) | Current openings at 31 employers in and around Kannapolis (governments, school districts, colleges, health care, distribution, manufacturing, grocery and retail), harvested from each employer's own careers site with the [kannapolis-jobs](https://github.com/bradspry/kannapolis-jobs) scrapers; every listing links to the posting | Automatic, **weekly** (Mondays), in its own workflow because the scrapers need `requests` and Playwright. Employers: **machine-parsed** (`data/manual/jobs.json`) |
| School Bus Drivers | Openings to drive school buses and vans for Kannapolis City, Cabarrus County and Rowan-Salisbury Schools, picked from those districts' weekly openings with kannapolis-jobs' `--school-bus` rules (read from its `run.py`, so the two stay in step); pinned to the Jobs tab's top-right corner | Automatic, **weekly**, with the Jobs harvest |
| Weather | [National Weather Service](https://www.weather.gov/) API: forecast, hourly, alerts, and observations from Concord Regional Airport; [NOAA's national radar mosaic](https://opengeo.ncep.noaa.gov/geoserver/conus/conus_bref_qcd/ows?service=WMS&request=GetCapabilities) behind the tile and as an animated past-hour radar map in the window | **Live** in the browser every 15 min (daily backup copy of the forecast) |
| Gauges | Derived from the budget, audit and Census data below | Automatic |
| Residents | U.S. Census ACS 5-year via [Census Reporter](https://censusreporter.org/profiles/16000US3735200-kannapolis-nc/): population trend, income, home value, age vs. North Carolina | Automatic |
| Growth & Property | [Cabarrus County GIS open data](https://location.cabarruscounty.us/arcgisservices/rest/services/OpenData) (current and yearly snapshots) | Automatic |
| Land Use & Zoning | Cabarrus County GIS, *Kannapolis Zoning*: acres by category and district; zoning map (drawn on the XL tile, interactive in the window) | Automatic |
| Budget & Debt | City budget ordinances, budget books and audited financial reports (PDFs) | **Machine-parsed**: [`data/manual/README.md`](data/manual/README.md) |
| City Debt | Total owed from the latest audit (ACFR); FY 2026–27 payments loan by loan, checked against the ordinance totals | **Machine-parsed**: `data/manual/debt_service_fy2027.csv` |
| City News | The City's [news page](https://www.kannapolisnc.gov/news) | Automatic, daily |
| City Notices (News, City) | Public hearings on upcoming agendas, from the City's CivicClerk portal (items under Public Hearings for City Council and Planning & Zoning, Evidentiary Hearing for the Board of Adjustment), and open and closed bids and requests for proposals from the City's [Current RFPs and Bids](https://www.kannapolisnc.gov/Government-Departments/Finance/Current-RFPs-and-Bids) page (number, title, bid document, due date, status, addenda). Also a Public Notices box on the News front page. The Downtown Revitalization RFP page needs a City login, so it isn't read | Automatic, daily |
| The Cabarrus Compass (News tab) | Local news for Cabarrus County by reporter Chris Miller, from its [RSS feed](https://cabarruscompass.com/feed) (adapted from kspider): headlines, subtitles, dates, pictures and links to each story, kept 90 days, with stories mentioning Kannapolis marked; his bio from its [About page](https://cabarruscompass.com/about) | Stories: automatic, daily. Bio: **machine-parsed** (`data/manual/compass.json`) |
| Local Headlines (News tab) | Kannapolis stories from WBTV, WSOC-TV, WCNC, Queen City News, the Salisbury Post and the Charlotte Business Journal, found by a private Google Alert for "Kannapolis" (RSS; address in the `GOOGLE_ALERTS_FEED` secret; adapted from kspider) and picked by fixed rules: only those outlets, Kannapolis in the headline or a Kannapolis dateline, the same story from several outlets shown once with each outlet linked. Crime stories are included for now (`LEAVE_OUT_CRIME` in `etl/build_alerts.py` turns a headline filter on). Pictures only as the outlets provide them for others: the featured image from the Salisbury Post's and Queen City News's WordPress APIs, or the picture on the story's item in the WBTV, WSOC-TV and WCNC RSS feeds, shown as published, crime stories included. Kept 30 days | Automatic, daily |
| Upcoming Events | The City's [events calendar](https://www.kannapolisnc.gov/Community/Calendar) RSS feed; repeating events merged (meetings never are) | Automatic, daily |
| Public Meetings | The City's [CivicClerk portal](https://kannapolisnc.portal.civicclerk.com) API, with agendas | Automatic, daily |
| City Council Meeting | The next City Council meeting, like a Facebook announcement: the day and time, the agenda as published in the City's [CivicClerk portal](https://kannapolisnc.portal.civicclerk.com) (sections and items, with a 🔔 Public Speaking Opportunity when Speakers from the Floor is on it), the agenda packet, and the live stream from the City's YouTube [City Council Meetings playlist](https://www.youtube.com/playlist?list=PLVO_mqWw3g38u7X_oE4-9k0F2BN05dEaX). It appears only once all three are posted, leads Right now and City Hall (live now, the day of, the days before) and steps aside when the meeting ends | Automatic, daily |
| City Council | [City Council page](https://www.kannapolisnc.gov/citycouncil); upcoming Council meetings and agendas from the CivicClerk portal | Members: **machine-parsed** (`data/manual/council.csv`, photos in `site/photos/council/`). Meetings: automatic, daily |
| Who Runs the City | The City's 2026 org chart and staff directory | **Machine-parsed**: `data/manual/org_chart.json`, photos in `site/photos/staff/` |

### Official sources

Every machine-parsed number in `data/manual/*.csv` has a `source` citation and a `source_url` that opens the official PDF at the cited page (for example `…FY%2027%20Adopted%20Budget.pdf#page=114`). The build fails if a row's citation is missing. The full registry is [`data/manual/sources.csv`](data/manual/sources.csv); its `widgets` column ties each source to the widgets it feeds, and every widget window ends with an automatic **Sources** line built from it. The table below is generated from the same registry on every build, so the README always cites every source:

<!-- sources:start -->
287 sources, generated from `data/manual/sources.csv`.

| Source | Publisher | Format | Used for |
|---|---|---|---|
| [FY 2026-27 Budget Ordinance (adopted June 22, 2026)](https://www.kannapolisnc.gov/Portals/0/Kannapolis/Departments/Budget%20Ordinance%20FY%202027.pdf) | City of Kannapolis | PDF | Budget & debt; fund totals; tax rate; debt service totals |
| [FY 2026-27 Adopted Budget Document](https://www.kannapolisnc.gov/Portals/0/Kannapolis/Departments/Finance/Documents/FY%2027%20Adopted%20Budget.pdf) | City of Kannapolis | PDF | Debt service schedule (PDF pp. 114, 157, 163); debt policy (p. 48) |
| [FY 2025-26 Adopted Budget Document](https://www.kannapolisnc.gov/Portals/0/Kannapolis/Departments/Finance/Documents/Budget/FY%2026%20-%20FINAL%20Budget%20Document.pdf) | City of Kannapolis | PDF | General Fund history (p. 110); tax rate and assessed value history (pp. 255-256) |
| [Annual Comprehensive Financial Report, fiscal year ended June 30, 2025](https://www.kannapolisnc.gov/Portals/0/Kannapolis/Departments/Finance/Documents/Annual%20Financial%20Report/City%20of%20Kannapolis%20-%202025%20Audit%20Report.pdf) | City of Kannapolis | PDF | Outstanding debt (Table 10, p. 217), legal debt margin (Table 12, p. 219), population (Table 14, p. 221) |
| [City of Kannapolis 2026 Organizational Chart](https://www.kannapolisnc.gov/Portals/0/Kannapolis/Departments/Administration/Documents/Kannapolis%202026%20Organizational%20Restructuring_pdf%20(Real%20Estate%20Flyer)%20(3).png?ver=KPxbJgZQ_avWU5oc4CTq3Q%3d%3d) | City of Kannapolis | PNG | Who runs the City |
| [Administration Staff Directory](https://www.kannapolisnc.gov/Government-Departments/Administration/Staff-Directory) | City of Kannapolis | Web page | Staff emails and phones |
| [City Council](https://www.kannapolisnc.gov/citycouncil) | City of Kannapolis | Web page | City Council names, emails, phones, photos |
| [The Cabarrus Compass: RSS feed](https://cabarruscompass.com/feed) | The Cabarrus Compass (Chris Miller) | RSS | Headlines, subtitles, bylines, dates, links and pictures of its stories (read daily, kept 90 days); whether each mentions Kannapolis |
| [The Cabarrus Compass: About](https://cabarruscompass.com/about) | The Cabarrus Compass (Chris Miller) | Web page | Who writes it and why (founded April 2025; editor, publisher and writer); Chris Miller's profile photo, named in the page's data |
| [Google Alert for "Kannapolis" (Brad's private RSS feed)](https://www.google.com/alerts) | Google Alerts | RSS | Finds Kannapolis stories for Local Headlines (read daily, kept 30 days); headlines and excerpts are Google's, each story links to its outlet |
| [Local Headlines outlets: WBTV, WSOC-TV, WCNC, Queen City News, the Salisbury Post and the Charlotte Business Journal (chosen by Brad; the Independent Tribune left out)](https://www.wbtv.com) | Each outlet | Web page | Each story links to the outlets that ran it |
| [Featured images from the Salisbury Post and Queen City News WordPress APIs (wp-json/wp/v2/posts?slug=…, looked up by each story's own address)](https://www.salisburypost.com/wp-json/wp/v2/posts) | Salisbury Post; Queen City News | JSON API | Pictures on Local Headlines stories on the front page, as each outlet publishes them |
| [Pictures on items in the WBTV, WSOC-TV and WCNC RSS feeds](https://www.wbtv.com/arc/outboundfeeds/rss/?outputType=xml) | WBTV; WSOC-TV; WCNC | RSS | Pictures on Local Headlines stories on the front page, matched while the story is in the feed |
| [City News](https://www.kannapolisnc.gov/news) | City of Kannapolis | Web page | City news |
| [Current RFPs and Bids](https://www.kannapolisnc.gov/Government-Departments/Finance/Current-RFPs-and-Bids) | City of Kannapolis (Finance) | Web page | Open and closed bids and requests for proposals: number, title, bid document, due date, status, addenda (read daily) |
| [Upcoming Events (RSS)](https://www.kannapolisnc.gov/DesktopModules/Events/EventRSS.aspx?mid=650&tabid=56) | City of Kannapolis | RSS | Upcoming events |
| [Public meetings portal (CivicClerk) and its API](https://kannapolisnc.portal.civicclerk.com) | City of Kannapolis | JSON API | Public meetings, agendas and minutes |
| [American Community Survey 2020-2024 5-year estimates: Kannapolis city, NC](https://data.census.gov/profile/Kannapolis_city,_North_Carolina?g=160XX00US3735200) | U.S. Census Bureau | CSV | People; homeowners gauge |
| [Census Reporter profile and API (ACS tables B01001, B01002, B01003, B03002, B08301, B15003, B17001, B19013, B25003, B25064, B25077)](https://censusreporter.org/profiles/16000US3735200-kannapolis-nc/) | Census Reporter (U.S. Census Bureau data) | CSV | People (the API this dashboard calls) |
| [Tax Parcels (current)](https://location.cabarruscounty.us/arcgisservices/rest/services/OpenData/Tax_Parcels/MapServer/1) | Cabarrus County GIS | ArcGIS REST | Growth & property |
| [Historical parcel and boundary snapshots (Historical_YYYY services)](https://location.cabarruscounty.us/arcgisservices/rest/services/OpenData) | Cabarrus County GIS | ArcGIS REST | Growth & property history |
| [Municipal Districts (city limits)](https://location.cabarruscounty.us/arcgisservices/rest/services/OpenData/MunicipalDistrict/MapServer/0) | Cabarrus County GIS | ArcGIS REST | City boundary and area |
| [Zoning by Municipalities: Kannapolis Zoning](https://location.cabarruscounty.us/arcgisservices/rest/services/OpenData/Zoning_By_Municipalities/MapServer/3) | Cabarrus County GIS | ArcGIS REST | Land use & zoning |
| [Election results: City of Kannapolis Parks and Recreation Bonds Referendum, Nov 3, 2026 (No 10,134 / Yes 7,534; 17 of 17 precincts)](https://er.ncsbe.gov/contest_details.html?election_dt=11/03/2026&county_id=0&contest_id=800012) | NC State Board of Elections | Web page | Debt service note on the parks bond |
| [National Weather Service forecast, hourly forecast, alerts and observations for Kannapolis (api.weather.gov)](https://forecast.weather.gov/MapClick.php?lat=35.4874&lon=-80.6217) | National Weather Service | JSON API | Weather (live in the browser) |
| [Kannapolis Police Department web page](https://www.kannapolisnc.gov/KPD) | City of Kannapolis | Web page | Police contacts, services, accreditation notice |
| [2026 First Quarter Crime Report (Kannapolis Police)](https://www.kannapolisnc.gov/Portals/0/Kannapolis/Departments/Police/Documents/Quarterly%20Reports/2026%20First%20Quarter%20Report.pdf) | City of Kannapolis | PDF | Police crime statistics, Jan–Mar 2026 (p. 4) |
| [2026 Second Quarter Crime Report (Kannapolis Police)](https://www.kannapolisnc.gov/Portals/0/Kannapolis/Departments/Police/Documents/2026%20Second%20Quarter%20Crime%20Report.pdf) | City of Kannapolis | PDF | Police crime statistics, Apr–Jun 2026 (p. 4) |
| [Kannapolis Fire Department web pages (overview, operations, community risk reduction, staff directory)](https://www.kannapolisnc.gov/kfd) | City of Kannapolis | Web page | Fire contacts, free programs, stations, forms |
| [U.S. Census Bureau Geocoder](https://geocoding.geo.census.gov/) | U.S. Census Bureau | JSON API | Map locations of the five fire stations; City Hall and Gem Theatre on the parade map |
| [2027 Kannapolis Cannon Ballers Schedule](https://img.mlbstatic.com/milb-images/image/upload/milb/kljjd0xd8n8fto71x49u.pdf) | Kannapolis Cannon Ballers (Minor League Baseball) | PDF | Cannon Ballers 2027 schedule |
| [Customer Service & Utility Billing (how to pay, fees, payment terms)](https://www.kannapolisnc.gov/customer-service) | City of Kannapolis | Web page | Pay Utility Bill |
| [Census Data API: ACS 5-year detailed tables (used for income trends when a key is configured)](https://www.census.gov/data/developers/data-sets/acs-5year.html) | U.S. Census Bureau | JSON API | People (income over time) |
| [Executive Team](https://www.kannapolisnc.gov/Government-Departments/Administration/Executive-Team) | City of Kannapolis | Web page | Who runs the City (emails) |
| [Police Department Staff Directory](https://www.kannapolisnc.gov/Government-Departments/Police/Staff-Directory) | City of Kannapolis | Web page | Who runs the City (police emails) |
| [Kannapolis Police to Citizen portal (online reports, event map, calls for service, commendations)](https://kannapolisnc.policetocitizen.com/Home) | Kannapolis Police Department | Web page | Kannapolis Police (online services) |
| [Fire Operations and Support Services (station addresses)](https://www.kannapolisnc.gov/Government-Departments/Fire/Operations-and-Support-Services) | City of Kannapolis | Web page | Fire stations |
| [Fire Community Risk Reduction Services (programs, Fire Marshal)](https://www.kannapolisnc.gov/Government-Departments/Fire/Community-Risk-Reduction-Services) | City of Kannapolis | Web page | Fire free programs, fire code concerns |
| [Fire CPR Initiative (free classes)](https://www.kannapolisnc.gov/cpr) | City of Kannapolis | Web page | Free CPR classes |
| [Fire Educational Program Request](https://www.kannapolisnc.gov/Government-Departments/Fire/Educational-Program-Request) | City of Kannapolis | Web page | Smoke alarms, visits, safety programs |
| [Fire Department Staff Directory](https://www.kannapolisnc.gov/Government-Departments/Fire/Staff-Directory) | City of Kannapolis | Web page | Fire Marshal and department contacts |
| [OpenFreeMap basemap tiles (map data © OpenStreetMap contributors)](https://openfreemap.org/) | OpenFreeMap / OpenStreetMap | Map tiles | Background maps |
| [Parks & Recreation (parks, shelters, volunteering, accreditation)](https://www.kannapolisnc.gov/parksandrec) | City of Kannapolis | Web page | Parks & Recreation |
| [Parks: every park's address, hours and amenities](https://www.kannapolisnc.gov/Government-Departments/Parks-Recreation/Parks) | City of Kannapolis | Web page | Park finder |
| [Greenways](https://www.kannapolisnc.gov/Government-Departments/Parks-Recreation/Greenways) | City of Kannapolis | Web page | Greenways and parking |
| [Athletics and Youth Soccer (fees, scholarships, weather hotline)](https://www.kannapolisnc.gov/Government-Departments/Parks-Recreation/Athletics) | City of Kannapolis | Web page | Youth sports |
| [Athletic Fields](https://www.kannapolisnc.gov/Government-Departments/Parks-Recreation/Athletic-Fields) | City of Kannapolis | Web page | Field rentals, school fields |
| [Parks Rules & Ordinances](https://www.kannapolisnc.gov/Government-Departments/Parks-Recreation/Rules-and-Ordinances) | City of Kannapolis | Web page | Park rules |
| [County Facilities (location of Vietnam Veterans Park)](https://location.cabarruscounty.us/arcgisservices/rest/services/OpenData/County_Facilities/MapServer/0) | Cabarrus County GIS | ArcGIS REST | Park map location |
| [A Kannapolis Christmas (Celebration of Lights, parade, holiday events)](https://www.kannapolisnc.gov/christmas) | City of Kannapolis | Web page | Holiday events, carousel & train holiday season |
| [The Gem Theatre: Tickets (now showing and coming soon)](https://gem-theatre.com/Tickets) | The Gem Theatre (City of Kannapolis) | Web page | What's showing, dates, posters |
| [The Gem Theatre: Ticket Information (prices, policies, accessibility)](https://gem-theatre.com/Movies/Ticket-Information) | The Gem Theatre (City of Kannapolis) | Web page | Prices and policies |
| [The Gem Theatre: Public Parking](https://gem-theatre.com/Parking) | The Gem Theatre (City of Kannapolis) | Web page | Parking and shuttle |
| [The Gem Theatre: Now Playing (fallback listing source)](https://gem-theatre.com/Movies/Now-Playing) | The Gem Theatre (City of Kannapolis) | Web page | Gem listings if the Tickets page changes |
| [The Gem Theatre: Coming Soon (fallback listing source)](https://gem-theatre.com/Movies/Coming-Soon) | The Gem Theatre (City of Kannapolis) | Web page | Gem listings if the Tickets page changes |
| [Official movie trailers (one per film, listed in data/manual/gem_films.json)](https://github.com/bradspry/kannapolis-dashboard/blob/main/data/manual/gem_films.json) | The studios' own YouTube channels (Lionsgate Movies; Walt Disney Animation Studios; Marvel Entertainment; Universal Pictures; Warner Bros. Entertainment) | Video | Trailer buttons and play marks on posters; each checked with YouTube's oEmbed at every build |
| [Rotten Tomatoes film pages (one per film, listed in data/manual/gem_films.json)](https://www.rottentomatoes.com) | Rotten Tomatoes | Web page | Tomatometer (share of critics' reviews that are positive) and review count, read daily from each film's page after checking its title and year |
| [The Gem Theatre: History of the Gem](https://gem-theatre.com/About/History) | The Gem Theatre (City of Kannapolis) | Web page | History timeline (1936 opening, 1942 fire, 1948 rebuild, Towel City Theatres, 1972 board, National Register listing) and its two archive photos (inside the Gem; J.C. Penney Back-to-School party line, Aug 19, 1960, photo by Earl Graham) |
| [National Register of Historic Places nomination: Gem Theatre (CA0262), by Mary Ruffin Hanbury, Hanbury Preservation Consulting, January 15, 2019; listed Aug 26, 2019](https://files.nc.gov/ncdcr/nr/CA0262.pdf) | North Carolina State Historic Preservation Office | PDF | History timeline (architects, 1942 fire and 1948 rebuild, bird screens, second-shift showtimes, the Palace and Dixie, later changes, 1974 and 2015 ownership, listing criteria), read in full |
| [Kannapolis ‘gem’ shines with cinema history](https://www.youtube.com/watch?v=XyLRnOqxcQ8) | WBTV News - Charlotte (YouTube) | Video | News feature on the Gem's history: title, channel, date (Oct 29, 2025), length, summary from its description |
| [The Swanee Theatre events (public Events Calendar feed)](https://swaneetheatre.com/events/) | The Swanee Theatre (City of Kannapolis) | JSON API | Upcoming shows, times, tickets |
| [The Swanee Theatre: Weekly Happenings](https://swaneetheatre.com/weekly-happenings/) | The Swanee Theatre (City of Kannapolis) | Web page | Weekly dance nights |
| [Rent The Swanee (capacity and rates)](https://swaneetheatre.com/rent-the-swanee/) | The Swanee Theatre (City of Kannapolis) | Web page | Rentals |
| [The Swanee Theatre website (contact, address)](https://swaneetheatre.com) | The Swanee Theatre (City of Kannapolis) | Web page | Contact info |
| [Old Armor Beer Company website (about, beers, can images)](https://www.oldarmorbeer.net) | Old Armor Beer Company | Web page | Story, featured beers, ABV (from can art) |
| [Old Armor Beer Company: Contact (address, phone, hours, booking)](https://www.oldarmorbeer.net/contact) | Old Armor Beer Company | Web page | Hours, address, phone, email, good to know |
| [Old Armor Beer Company: Pay It Forward Board](https://www.oldarmorbeer.net/pay-it-forward) | Old Armor Beer Company | Web page | Pay It Forward prices and how it works |
| [Old Armor Beer Company: Weekly Schedule (events)](https://www.oldarmorbeer.net/events-1) | Old Armor Beer Company | Web page | Where the live music calendar is published |
| [Old Armor Beer Company venue calendar (BeatGig / Dusk)](https://dusk.fm/embed/venue-calendar/oldarmorbeercompany) | Old Armor Beer Company | Web page | Upcoming live music: performer, date, start and end time, genre, free to attend (read daily) |
| [K-Town Connection YouTube channel feed](https://www.youtube.com/feeds/videos.xml?channel_id=UCjEpFdSMuKGpRPNHLaL-Xow) | K-Town Connection | RSS | Newest episodes: titles, dates, view counts, thumbnails, descriptions (read daily) |
| [K-Town Connection on YouTube](https://www.youtube.com/@KTownConnection/videos) | K-Town Connection | Web page | Show description and hosts; watch and subscribe links |
| [K-Town Connection podcast feed (Podbean)](https://feed.podbean.com/ktownconnection/feed.xml) | K-Town Connection | RSS | Episode audio, lengths and pages (read daily); podcast cover art, used as the logo |
| [K-Town Connection on Apple Podcasts](https://itunes.apple.com/search?term=K-Town+Connection&media=podcast) | Apple (iTunes Search API) | JSON API | The show's Apple Podcasts listing (same feed as Podbean) |
| [K-Town Connection website](https://ktownconnection.com) | K-Town Connection | Web page | Links: Facebook, Instagram, merch shop; confirms the Podbean player |
| [Editions Coffee Shop & Bookstore: New Arrivals](https://www.editionsbookstore.com/page/NewArrivals) | Editions Coffee Shop & Bookstore | Web page | New books: titles, authors, prices, covers (daily) |
| [Editions Coffee Shop & Bookstore: Events](https://www.editionsbookstore.com/page/events) | Editions Coffee Shop & Bookstore | Web page | Events, closures, monthly calendar (daily) |
| [Editions Coffee Shop & Bookstore: Coffee Shop](https://www.editionsbookstore.com/page/CoffeeShop) | Editions Coffee Shop & Bookstore | Web page | Drinks, add-on prices, ordering, store and drive-thru hours |
| [Editions Coffee Shop & Bookstore: Yarn](https://www.editionsbookstore.com/page/yarn) | Editions Coffee Shop & Bookstore | Web page | Yarn brands, tools, return policy, Cannon Mills history |
| [Editions Coffee Shop & Bookstore website (contact, monthly drink specials)](https://www.editionsbookstore.com) | Editions Coffee Shop & Bookstore | Web page | Address, phone, email, monthly specials menu |
| [What-A-Burger #1: Menu & Order Online](https://www.What-A-Burger1.com/order) | What-A-Burger #1 | Web page | Full menu and prices, hours |
| [What-A-Burger #1 website (address, phone, hours, reviews, logo)](https://www.what-a-burger1.com) | What-A-Burger #1 | Web page | Address, phone, hours, customer quotes, logo |
| [City Council Meetings (YouTube playlist RSS feed)](https://www.youtube.com/playlist?list=PLVO_mqWw3g38u7X_oE4-9k0F2BN05dEaX) | City of Kannapolis | RSS | Upcoming live stream and recent meeting recordings, views (daily) |
| [City of Kannapolis YouTube channel: live streams](https://www.youtube.com/@CityofKannapolis/streams) | City of Kannapolis | Web page | Live stream page |
| [City meeting portal (CivicClerk): agendas for each Council meeting](https://kannapolisnc.portal.civicclerk.com) | City of Kannapolis | JSON API | Agenda links matched to each video |
| [NOAA/NWS national radar mosaic, base reflectivity (MRMS QC composite)](https://opengeo.ncep.noaa.gov/geoserver/conus/conus_bref_qcd/ows?service=WMS&request=GetCapabilities) | NOAA National Centers for Environmental Prediction | WMS image | Live radar: weather tile background and the animated past-hour radar map in the Weather window |
| [Winterland Express train reservations (how reservations and walk-up tickets work)](https://www.kannapolisnc.gov/winterland-express) | City of Kannapolis | Web page | Train runs every 10 minutes; mobile tickets; walk-up; rainout rule |
| [Kannapolis Cannon Ballers website (team contact and tickets)](https://www.kcballers.com) | Kannapolis Cannon Ballers (Minor League Baseball) | Web page | Team website and ticket email |
| [Garbage, Recycling & Yard Waste (services, set-out rules, holidays, carts, leaf season)](https://www.kannapolisnc.gov/Garbage) | City of Kannapolis | Web page | Services, schedules, holiday delays, cart fees, loose-leaf season, hazardous waste |
| [What's My Day? (CARTology and missed-pickup reporting)](https://www.kannapolisnc.gov/Government-Departments/Garbage-Recycling-Yard-Waste/Whats-My-Day) | City of Kannapolis | Web page | Missed-pickup phone and email, CARTology |
| [CARTology app (App Store and Google Play)](https://apps.apple.com/us/app/cartology/id1368037662) | ReCollect / Cabarrus County | Web page | Links to the collection-calendar app |
| [Drought Guidance: Current Drought Conditions (water-conservation level)](https://www.kannapolisnc.gov/drought) | City of Kannapolis | Web page | Current level and date (read daily), drought news, levels explained, earlier rules, permits |
| [Concord, Harrisburg, Kannapolis, and Landis Move to Voluntary Water Conservation Effective November 3, 2026](https://www.kannapolisnc.gov/news/ID/461/Concord,-Harrisburg,-Kannapolis,-and-Landis-Move-to-Voluntary-Water-Conservation-Effective-November-3,-2026) | City of Kannapolis | Web page | Voluntary water-saving steps; Catawba-Wateree Low Inflow Protocol |
| [U.S. Drought Monitor county statistics (Cabarrus 37025, Rowan 37159)](https://usdmdataservices.unl.edu/api/CountyStatistics/GetDroughtSeverityStatisticsByAreaPercent) | National Drought Mitigation Center (USDA / NOAA) | JSON API | Weekly drought categories D0–D4 by county, two years |
| [North Carolina Drought Management Advisory Council](https://www.ncdrought.org/) | NC Department of Environmental Quality | Web page | Statewide drought conditions (linked) |
| [Kannapolis Cannon Ballers team logo](https://www.mlbstatic.com/team-logos/487.svg) | MLB (mlbstatic.com team logos) | SVG | Team logo |
| [Cabarrus County Public Library events calendar (REST API)](https://cabarrus-cep.bc.sirsidynix.net/events/list/) | Cabarrus County Public Library | JSON API | Upcoming programs and closures at all branches, venue addresses and phones |
| [Cabarrus County Public Library catalog (search only; not scraped)](https://cabarrus.ent.sirsi.net/client/en_US/default/) | Cabarrus County Public Library | Web page | Catalog search box |
| [Cabarrus County Public Library: Locations (branch addresses, phones and hours)](https://cabarrus.ent.sirsi.net/client/en_US/default/?rm=LOCATIONS0%7C%7C%7C1%7C%7C%7C0%7C%7C%7Ctrue) | Cabarrus County Public Library | Web page | Branch phones and hours (copied once, not scraped) |
| [Cabarrus County Public Library System logo](https://cabarrus-cep.bc.sirsidynix.net/wp-content/uploads/2022/09/CABARRUS_newlogo.png) | Cabarrus County Public Library | PNG | Library logo |
| [NC By Train: Piedmont schedule](https://www.ncbytrain.org/schedules/piedmont) | N.C. Department of Transportation Rail Division | Web page | Piedmont departure times at Kannapolis (daily); which trains stop here; service description |
| [NC By Train: Carolinian schedule](https://www.ncbytrain.org/schedules/carolinian) | N.C. Department of Transportation Rail Division | Web page | Carolinian departure times at Kannapolis; service description |
| [NC By Train: Kannapolis (KAN) station page](https://www.ncbytrain.org/stations/kannapolis-kan) | N.C. Department of Transportation Rail Division | Web page | Station address, phone, hours, ticketing, services (incl. baggage policy link), transit, taxi and rental car; its schedule table is checked against the route schedules |
| [NC By Train: Kids Under 12 Ride for Half Off Every Day](https://www.ncbytrain.org/deals/kids-under-12-ride-half-every-day) | N.C. Department of Transportation Rail Division | Web page | Child and infant fares |
| [NC By Train logo](https://files.nc.gov/ncbytrain/NCByTrain_Logo.png) | N.C. Department of Transportation Rail Division | PNG | Logo |
| [Kannapolis Station photo (NC By Train)](https://files.nc.gov/ncbytrain/styles/_inline_extra_large_/public/sp_migrate/media/ren-RAIL62_1.jpg) | N.C. Department of Transportation Rail Division | JPEG | Station photo |
| [Amtrak: Track Your Train](https://www.amtrak.com/track-your-train.html) | Amtrak | Web page | Linked for live train status (not read by the dashboard) |
| [kannapolis-jobs (job scrapers for the Kannapolis area)](https://github.com/bradspry/kannapolis-jobs) | Brad Spry (GitHub) | Python (GitHub) | Harvests each employer's openings weekly, filtered to the Kannapolis area; its --school-bus rules pick the school bus driving jobs |
| [City of Kannapolis careers site](https://www.governmentjobs.com/careers/kannapolis) | City of Kannapolis | Web page | Job openings (Kannapolis), read weekly |
| [Kannapolis City Schools careers site](https://www.applitrack.com/kannapolis/onlineapp/default.aspx?all=1) | Kannapolis City Schools | Web page | Job openings (Kannapolis), read weekly |
| [Cabarrus County Government careers site](https://www.governmentjobs.com/careers/Cabarruscounty) | Cabarrus County Government | Web page | Job openings (Cabarrus County), read weekly |
| [Cabarrus County Schools careers site](https://cabarrus.schoolspring.com/) | Cabarrus County Schools | Web page | Job openings (Cabarrus County), read weekly |
| [Rowan County Government careers site](https://rowancountync.tylerportico.com/tess/citizen/jobs/job-list) | Rowan County Government | Web page | Job openings (Rowan County), read weekly |
| [Rowan-Salisbury Schools careers site](https://rssk12.schoolspring.com/) | Rowan-Salisbury Schools | Web page | Job openings (Rowan County), read weekly |
| [Atrium Health careers site](https://careers.advocatehealth.org/) | Atrium Health | Web page | Job openings (Kannapolis), read weekly |
| [Cabarrus Health Alliance careers site](https://workforcenow.adp.com/mascsr/default/mdf/recruitment/recruitment.html?cid=c25f2dd9-f40c-43eb-98d8-7e82e7033050&ccId=19000101_000001) | Cabarrus Health Alliance | Web page | Job openings (Cabarrus County), read weekly |
| [Monarch careers site](https://monarch.wd5.myworkdayjobs.com/en-US/Monarch) | Monarch | Web page | Job openings (Concord & Kannapolis), read weekly |
| [Rowan-Cabarrus Community College careers site](https://rcccjobs.com/postings/search) | Rowan-Cabarrus Community College | Web page | Job openings (Rowan & Cabarrus counties), read weekly |
| [UNC Charlotte careers site](https://jobs.charlotte.edu/postings/search) | UNC Charlotte | Web page | Job openings (Charlotte), read weekly |
| [UNC Chapel Hill careers site](https://unc.peopleadmin.com/postings/search) | UNC Chapel Hill | Web page | Job openings (N.C. Research Campus, Kannapolis), read weekly |
| [NC State careers site](https://jobs.ncsu.edu/postings/search) | NC State | Web page | Job openings (N.C. Research Campus, Kannapolis), read weekly |
| [App State careers site](https://appstate.peopleadmin.com/postings/search) | App State | Web page | Job openings (N.C. Research Campus, Kannapolis), read weekly |
| [UNC Greensboro careers site](https://spartantalent.uncg.edu/postings/search) | UNC Greensboro | Web page | Job openings (N.C. Research Campus, Kannapolis), read weekly |
| [DHL careers site](https://careers.dhl.com/global/en/search-results?keywords=&p=ChIJPW97u5QIVIgRHdxKah_1bak&location=Kannapolis,%20NC,%20USA) | DHL | Web page | Job openings (Kannapolis, Landis & China Grove), read weekly |
| [Chewy careers site](https://careers.chewy.com/us/en/salisbury-nc-warehouse-and-fulfillment-center-jobs) | Chewy | Web page | Job openings (Salisbury fulfillment center), read weekly |
| [Sysco careers site](https://careers.sysco.com/en/search-jobs/Concord%2C%20Cabarrus%20County%2C%20NC) | Sysco | Web page | Job openings (Concord), read weekly |
| [Gordon Food Service careers site](https://gfs.wd5.myworkdayjobs.com/en-US/usjobs-gen-gfs/jobs) | Gordon Food Service | Web page | Job openings (Kannapolis), read weekly |
| [Chick-fil-A Supply careers site](https://careers.chick-fil-a.com/supply/jobs/) | Chick-fil-A Supply | Web page | Job openings (Kannapolis), read weekly |
| [Macy's careers site](https://ebwh.fa.us2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1001) | Macy's | Web page | Job openings (China Grove), read weekly |
| [Corning careers site](https://corningjobs.corning.com/search/) | Corning | Web page | Job openings (Concord), read weekly |
| [Lilly careers site](https://jobsearch.lilly.com/) | Lilly | Web page | Job openings (Concord), read weekly |
| [Standard Process careers site](https://recruiting.ultipro.com/STA1020/JobBoard/1df7fbd1-d8cf-85ff-efe2-77bf30267012) | Standard Process | Web page | Job openings (Kannapolis), read weekly |
| [Momentec careers site](https://www.paycomonline.net/v4/ats/web.php/portal/666553572663EC7F7F3472C2CF94B117/career-page) | Momentec | Web page | Job openings (Kannapolis), read weekly |
| [Westrock Coffee careers site](https://myjobs.adp.com/westrockcoffeeexternaljobs/cx) | Westrock Coffee | Web page | Job openings (Concord), read weekly |
| [Food Lion careers site](https://foodlion.careerswithus.com/) | Food Lion | Web page | Job openings (Kannapolis), read weekly |
| [Lowes Foods careers site](https://apply.appcast.io/l/lowes-foods-careers) | Lowes Foods | Web page | Job openings (Kannapolis), read weekly |
| [Shoe Show careers site](https://careers.shoeshow.com/careers) | Shoe Show | Web page | Job openings (Kannapolis area), read weekly |
| [Speedway Motorsports careers site](https://workforcenow.adp.com/mascsr/default/mdf/recruitment/recruitment.html?cid=d180c324-e784-463d-a355-61b3275338b9&ccId=19000101_000001) | Speedway Motorsports | Web page | Job openings (Concord & Harrisburg), read weekly |
| [REBEL careers site](https://rebel.bamboohr.com/careers) | REBEL | Web page | Job openings (Kannapolis & remote), read weekly |
| [City of Kannapolis logo](https://www.kannapolisnc.gov/Portals/_default/skins/kannapolis/images/logo.png) | City of Kannapolis | PNG | Logo; widget color measured from it |
| [Kannapolis City Schools logo](https://resources.finalsite.net/images/v1707768219/kcsk12ncus/nkeb6sv2kfs3ay9h0wzn/ALB_Logo.png) | Kannapolis City Schools | PNG | Logo; widget color measured from it |
| [Cabarrus County Government logo](https://www.governmentjobs.com/AgencyPages/cabarruscounty/agencyImages/download/CabCountyLogoFinal1.png) | Cabarrus County Government | PNG | Logo; widget color measured from it |
| [Cabarrus County Schools logo](https://files.smartsites.parentsquare.com/3048/social_media_preview_img_fxieqm.png) | Cabarrus County Schools | PNG | Logo; widget color measured from it |
| [Rowan County Government logo](https://www.rowancountync.gov/ImageRepository/Document?documentID=40676) | Rowan County Government | PNG | Logo; widget color measured from it |
| [Rowan-Salisbury Schools logo](https://files.smartsites.parentsquare.com/7521/_variants/contain-1440w/header_logo_img_effpko.png) | Rowan-Salisbury Schools | PNG | Logo; widget color measured from it |
| [Atrium Health logo](https://cdn.atriumhealth.org/-/media/chs/images/logo/atrium-health-logo-teal-1200x630.png?rev=1a52d83bcb6748448abcd65deaa88f1e&hash=F13EB0F27AE8BD026F5F94661FE24F99) | Atrium Health | PNG | Logo; widget color measured from it |
| [Cabarrus Health Alliance logo](https://www.cabarrushealth.org/ImageRepository/Document?documentID=2961) | Cabarrus Health Alliance | PNG | Logo; widget color measured from it |
| [Monarch logo](https://monarchnc.org/wp-content/themes/monarch-refresh/dist/images/monarch-logo.png?ver=1781798351) | Monarch | PNG | Logo; widget color measured from it |
| [Rowan-Cabarrus Community College logo](https://www.rccc.edu/wp-content/uploads/2019/01/rccc_550_logo-1.png) | Rowan-Cabarrus Community College | PNG | Logo; widget color measured from it |
| [UNC Charlotte logo](https://www.charlotte.edu/wp-content/uploads/2024/12/cropped-All-in-C-1-192x192.png) | UNC Charlotte | PNG | Logo; widget color measured from it |
| [UNC Chapel Hill logo](https://www.unc.edu/wp-content/themes/unc/assets/images/favicon/apple-touch-icon.png?v=jwLzlQrBRl) | UNC Chapel Hill | PNG | Logo; widget color measured from it |
| [NC State logo](https://cdn.ncsu.edu/brand-assets/favicons/favicon.svg) | NC State | SVG | Logo; widget color measured from it |
| [App State logo](https://www.appstate.edu/_images/apple-touch-icon-60x60.png) | App State | PNG | Logo; widget color measured from it |
| [UNC Greensboro logo](https://static.uncg.edu/web-assets/theme/assets/images/favicon/icon.svg?v=2) | UNC Greensboro | SVG | Logo; widget color measured from it |
| [DHL logo](https://commons.wikimedia.org/wiki/File:DHL_Logo.svg) | DHL | SVG (Wikimedia Commons) | Logo; widget color measured from it |
| [Chewy logo](https://cdn.phenompeople.com/CareerConnectResources/CHINUS/images/Chewy_Logo_RGB_Blue3-1713543901058.png) | Chewy | PNG | Logo; widget color measured from it |
| [Sysco logo](https://commons.wikimedia.org/wiki/File:Sysco-Logo.svg) | Sysco | SVG (Wikimedia Commons) | Logo; widget color measured from it |
| [Gordon Food Service logo](https://gfs.com/wp-content/uploads/2023/01/logo.svg) | Gordon Food Service | SVG | Logo; widget color measured from it |
| [Chick-fil-A Supply logo](https://cms.jibecdn.com/prod/chickfila/assets/HEADER-SUPPLY_NAV_LOGO-en-us-1774288846749.png) | Chick-fil-A Supply | PNG | Logo; widget color measured from it |
| [Macy's logo](https://commons.wikimedia.org/wiki/File:Macy's_logo.svg) | Macy's | SVG (Wikimedia Commons) | Logo; widget color measured from it |
| [Corning logo](https://commons.wikimedia.org/wiki/File:Corning_Incorporated_Logo.svg) | Corning | SVG (Wikimedia Commons) | Logo; widget color measured from it |
| [Lilly logo](https://commons.wikimedia.org/wiki/File:Eli_Lilly_and_Company.svg) | Lilly | SVG (Wikimedia Commons) | Logo; widget color measured from it |
| [Standard Process logo](https://www.standardprocess.com/media/cache/attachment/filter/wysiwyg_original/87ce74c18aefc3f765aae166bfe23016/50000/6a7c7ffd67e00475097068-SP-Logo-155.png) | Standard Process | PNG | Logo; widget color measured from it |
| [Momentec logo](https://static.momentecbrands.com/marketing/00_WEB_ASSETS/momentec-brands/09162025/m_favicon_48x48_v2.png) | Momentec | PNG | Logo; widget color measured from it |
| [Westrock Coffee logo](https://www.westrockcoffee.com/wp-content/uploads/2024/10/westrock-logo-150x150.png) | Westrock Coffee | PNG | Logo; widget color measured from it |
| [Food Lion logo](https://commons.wikimedia.org/wiki/File:Food_lion.png) | Food Lion | PNG (Wikimedia Commons) | Logo; widget color measured from it |
| [Lowes Foods logo](https://commons.wikimedia.org/wiki/File:Lowesfoods.svg) | Lowes Foods | SVG (Wikimedia Commons) | Logo; widget color measured from it |
| [Shoe Show logo](https://www.shoeshow.com/on/demandware.static/Sites-shoe-show-Site/-/default/dw3b767baf/images/favicons/shoeshow-favicon-196x196.png) | Shoe Show | PNG | Logo; widget color measured from it |
| [Speedway Motorsports logo](https://www.speedwaymotorsports.com/images/speedwaymotorsports-llc.png) | Speedway Motorsports | PNG | Logo; widget color measured from it |
| [REBEL logo](https://images7.bamboohr.com/733550/logos/cropped.jpg?v=30) | REBEL | JPEG | Logo; widget color measured from it |
| [Rider Transit GTFS schedule feed, published by Passio (routes, stops, schedules, route shapes)](https://passio3.com/concordKat/passioTransit/gtfs/google_transit.zip) | Concord Kannapolis Area Transit | GTFS | Routes, colors, stops, next departures, hours and frequency; route maps; the paratransit service area is drawn from these routes |
| [Rider Transit GTFS-realtime feeds, published by Passio (vehicle positions, service alerts)](https://passio3.com/concordk/passioTransit/gtfs/realtime/vehiclePositions) | Concord Kannapolis Area Transit | GTFS-realtime | Live bus positions every 30 seconds and service alerts (alerts: https://passio3.com/concordk/passioTransit/gtfs/realtime/serviceAlerts) |
| [Rider Transit: Links (official GTFS and GTFS-realtime feed addresses)](https://ckrider.com/resources/links/) | Rider Transit | Web page | Where the feeds are published |
| [Rider Transit live bus tracker (CK Rider, by Syncromatics)](https://trackingckrider.com/map) | Concord Kannapolis Area Transit | Web page | Linked when the public real-time feed reports no buses; Rider's current live map |
| [Rider Transit: About (hours, holidays, Transit Center, buses)](https://ckrider.com/about/) | Rider Transit | Web page | Service hours, no-service holidays, Transit Center address and customer service hours, bike racks |
| [Rider Transit: Accessibility and ADA Paratransit](https://ckrider.com/accessibility/) | Rider Transit | Web page | Paratransit eligibility, service area (3/4 mile), hours, fares ($2.00; bus fare $1.25), phones, booking rules, applications; bus accessibility |
| [Rider Transit: Fares & Passes (Rider Pass, Umo app, smartcard)](https://ckrider.com/fares-and-passes/) | Rider Transit | Web page | Ways to pay, free transfers, smartcard cost |
| [Rider Transit: System Map (PDF) and route pages](https://ckrider.com/maps-and-schedules/system-map/) | Rider Transit | Web page | Links to the official system map and each route's map and schedule |
| [Rider Transit logo](https://ckrider.com/wp-content/uploads/2021/06/rider-transit-logo-on-light.png) | Rider Transit | PNG | Logo; widget colors measured from it |
| [Free West Avenue Express Shuttles Return to Downtown Kannapolis (April 3, 2026)](https://www.kannapolisnc.gov/news/ID/348/Free-West-Avenue-Express-Shuttles-Return-to-Downtown-Kannapolis) | City of Kannapolis | Web page | Shuttle stops, days, hours, season, frequency, accessibility |
| [Downtown Kannapolis Public Parking](https://www.kannapolisnc.gov/Community/Parking) | City of Kannapolis | Web page | Shuttle stops, parking lots |
| [Downtown Parking map (shows the West Avenue Express stops)](https://www.kannapolisnc.gov/Portals/0/Kannapolis/Departments/Parking/FINAL%20-%20Parking%20%20(8).png) | City of Kannapolis | PNG | Positions of the four shuttle stops |
| [OpenStreetMap: downtown Kannapolis streets (Overpass API) and place search (Nominatim)](https://www.openstreetmap.org/#map=17/35.4993/-80.6245) | OpenStreetMap contributors | GeoJSON (Overpass) | Shuttle street path and nearby streets; First Baptist Church location; Rider Transit Center location; Christmas Parade route and staging lines |
| [kannapolis-travel: fetch_routes.py (--flights-only)](https://github.com/bradspry/kannapolis-travel) | Brad Spry (GitHub) | Python (GitHub) | Gathers every nonstop route from Concord-Padgett, with airport names and coordinates |
| [Concord-Padgett Regional Airport: Airlines](https://concordairportnc.com/Airline-Information/Airlines) | City of Concord | Web page | Nonstop routes by airline (current and new), airline phones and sites, terminal address, Sun Country / Caesars Rewards Air charters, area names for destinations |
| [Concord-Padgett Regional Airport: Airline Parking](https://concordairportnc.com/Airline-Information/Parking) | City of Concord | Web page | Parking rate, free first hour, payment, overflow lot, arrive two hours early |
| [Concord-Padgett Regional Airport: Directions](https://concordairportnc.com/Airline-Information/Directions) | City of Concord | Web page | Terminal address and the warning that navigation apps may use the wrong one |
| [OurAirports: airports.csv](https://davidmegginson.github.io/ourairports-data/airports.csv) | OurAirports (public domain) | CSV | Airport names, cities and coordinates for each destination |
| [world-atlas land-50m (Natural Earth 1:50m land)](https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/land-50m.json) | Natural Earth (public domain), packaged by world-atlas | TopoJSON | Coastline outline on the Flights route map |
| [us-atlas states-10m (U.S. Census Bureau cartographic boundaries)](https://cdn.jsdelivr.net/npm/us-atlas@3.0.1/states-10m.json) | U.S. Census Bureau, packaged by us-atlas | TopoJSON | State lines on the Flights route map |
| [kannapolis-stocks: kandex.py (KANDEX)](https://github.com/bradspry/kannapolis-stocks) | Brad Spry (GitHub) | Python (GitHub) | The ten companies and the composite's method and 1,000 baseline |
| [Yahoo Finance chart data (daily closes for each company)](https://finance.yahoo.com/quote/LLY/) | Yahoo Finance | JSON API | Daily closing prices, 52-week range; the KANDEX composite is computed from them |
| [Google Facility Planned in City of Kannapolis](https://www.kannapolisnc.gov/news/ID/369/Google-Facility-Planned-in-City-of-Kannapolis) | City of Kannapolis | Web page | Alphabet's tie to Kannapolis (KANDEX) |
| [Overlook 85 at Kannapolis Crossing](https://www.overlook85.com/) | Foundry Commercial | Web page | Which Overlook 85 building Google leased (KC100, 729,872 sq ft) (KANDEX) |
| [Google leases industrial space in Rowan County, Kannapolis](https://www.bizjournals.com/charlotte/news/2026/04/23/google-leases-industrial-space-rowan-kannapolis-nc.html) | Charlotte Business Journal | News article | Google's 88-month lease and first rights to an adjacent 1 million sq ft building (KANDEX) |
| [AMZN: Kannapolis-area tie (City of Kannapolis, 2017)](https://www.kannapolisnc.gov/Community/News/ID/220/Kannapolis-Welcomes-Amazon-Distribution-Center) | City of Kannapolis | Web page | Where AMZN employs people near Kannapolis (KANDEX) |
| [AMZN: Kannapolis-area tie (City of Kannapolis, 2025)](https://www.kannapolisnc.gov/news/ID/131/Kannapolis-Welcomes-Amazon-(Second-Location-/-100-Jobs-in-City-Announced)) | City of Kannapolis | Web page | Where AMZN employs people near Kannapolis (KANDEX) |
| [CHWY: Kannapolis-area tie (Governor's office, 2019)](https://governor.nc.gov/news/governor-cooper-announces-1200-jobs-rowan-county) | Office of the Governor of North Carolina | Web page | Where CHWY employs people near Kannapolis (KANDEX) |
| [GLW: Kannapolis-area tie (WFAE, 2017)](https://www.wfae.org/business/2017-02-20/corning-to-add-410-jobs-in-catawba-cabarrus-olde-meck-brewery-buys-cornelius-site) | WFAE | Web page | Where GLW employs people near Kannapolis (KANDEX) |
| [LLY: Kannapolis-area tie (City of Concord)](https://concordnc.gov/Services/Community/News/ID/105/Lilly-Bringing-) | City of Concord | Web page | Where LLY employs people near Kannapolis (KANDEX) |
| [LLY: Kannapolis-area tie (NC Biotech Center)](https://www.ncbiotech.org/news/lilly-goes-back-back-second-nc-pharma-manufacturing-site-time-1b-600-jobs-near-charlotte) | NC Biotech Center | Web page | Where LLY employs people near Kannapolis (KANDEX) |
| [SYY: Kannapolis-area tie (Sysco)](https://sysco.com/Charlotte) | Sysco | Web page | Where SYY employs people near Kannapolis (KANDEX) |
| [M: Kannapolis-area tie (Digital Commerce 360)](https://www.digitalcommerce360.com/2025/10/17/macys-opens-north-carolina-fulfillment-center-automation-technology/) | Digital Commerce 360 | Web page | Where M employs people near Kannapolis (KANDEX) |
| [WEST: Kannapolis-area tie (SEC filing)](https://www.sec.gov/Archives/edgar/data/1806347/000110465923067096/tm2312705-3_424b3.htm) | U.S. Securities and Exchange Commission (Westrock Coffee filing) | Web page | Where WEST employs people near Kannapolis (KANDEX) |
| [LOW: Kannapolis-area tie (Lowe's store)](https://www.lowes.com/store/NC-Kannapolis/2368) | Lowe's | Web page | Where LOW employs people near Kannapolis (KANDEX) |
| [LOW: Kannapolis-area tie (Lowe's fact sheet)](https://corporate.lowes.com/sites/lowes-corp/files/2025-04/Lowes_Fact_Sheet_2025.pdf) | Lowe's | PDF | Where LOW employs people near Kannapolis (KANDEX) |
| [AEO: Kannapolis-area tie (Governor's office, 2026)](https://governor.nc.gov/news/press-releases/2026/07/17/governor-stein-announces-american-eagle-outfitters-inc-selects-rowan-county-41-million-southeast) | Office of the Governor of North Carolina | Web page | Where AEO employs people near Kannapolis (KANDEX) |
| [kannapolis-gas: gas_prices.py (Friday Fill-up)](https://github.com/bradspry/kannapolis-gas) | Brad Spry (GitHub) | Python (GitHub) | ZIP code, station count, 24-hour freshness rule, pinned stations, AirNav airports |
| [GasBuddy station prices near 28083 (via the py-gasbuddy package)](https://www.gasbuddy.com/home?search=28083) | GasBuddy | JSON API | Regular and diesel prices, stations, addresses and map positions; NC and U.S. averages |
| [Dash In, 970 Vinehaven Drive NE: store page](https://locations.dashin.com/l/nc/970-vinehaven-drive-northeast-28025/6266057) | Dash In | Web page | Regular and diesel prices and map position (not on GasBuddy) |
| [AirNav: Concord-Padgett Regional Airport (KJQF) FBO fuel prices](https://www.airnav.com/airport/KJQF) | AirNav | Web page | 100LL and Jet A prices |
| [AirNav: Mid-Carolina Regional Airport (KRUQ) FBO fuel prices](https://www.airnav.com/airport/KRUQ) | AirNav | Web page | 100LL and Jet A prices |
| [kannapolis-water-levels: water_map.py](https://github.com/bradspry/kannapolis-water-levels) | Brad Spry (GitHub) | Python (GitHub) | Lakes, gauges and coordinates; Kannapolis water-supply sources and MGD (from the City's supply projection and FY2026-36 Water & Sewer CIP) |
| [Lake Level Data (Lake Howell/Coddle Creek, Lake Fisher, Lake Concord)](https://concordnc.gov/Departments/Water-Resources/Lake-Level-Data) | City of Concord | Web page | City lake levels below full pond |
| [USGS instantaneous streamflow and daily statistics (Second Creek near Barber 02120780, Yadkin River at Yadkin College 02116500)](https://waterservices.usgs.gov/) | U.S. Geological Survey | JSON API | Stream flow now and its rank among the same day's history |
| [National Water Prediction Service gauges (LKSN7, CWAN7, MOUN7)](https://water.noaa.gov/gauges/cwan7) | NOAA National Weather Service | JSON API | Lookout Shoals, Lake Norman and Mountain Island Lake pool levels |
| [Cube Hydro Carolinas: lake levels](https://ww4.cubecarolinas.com/lake/levels?orgID=3) | Cube Hydro Carolinas | Web page | High Rock, Tuckertown and Badin pool levels (hourly) |
| [Kannapolis Dam Spillway Replacement Project Continues](https://www.kannapolisnc.gov/news/ID/370/Kannapolis-Dam-Spillway-Replacement-Project-Continues-(Blasting-Portion-to-Begin)) | City of Kannapolis | Web page | Why Kannapolis Lake is lowered: the 1940 dam's spillway replacement, finishing in 2027 |
| [kannapolis-mckinney-vento: processed data and district list](https://github.com/bradspry/kannapolis-mckinney-vento) | Brad Spry (GitHub) | CSV | Homeless students, enrollment, area population and statewide residence, by district and school year |
| [ED Data Express: Homeless students enrolled (EDFacts FS 118)](https://eddataexpress.ed.gov/dashboard/homeless/2022-2023) | U.S. Department of Education | JSON API | Homeless student counts by district; statewide counts by nighttime residence; child poverty (SAIPE) |
| [Education Data Portal: NCES Common Core of Data enrollment and Census SAIPE population](https://educationdata.urban.org/documentation/) | Urban Institute (NCES and U.S. Census Bureau data) | JSON API | District enrollment and area population for the rates |
| [NC Homeless Education Program](https://hepnc.uncg.edu/) | NC Homeless Education Program (UNC Greensboro) | Web page | Where families can get help in North Carolina |
| [Kannapolis City Schools: Homeless Support Services](https://www.kcs.k12.nc.us/departments/student-services/homeless-support-services) | Kannapolis City Schools | Web page | Kannapolis City's McKinney-Vento liaison and phone |
| [Cabarrus County Schools: McKinney-Vento](https://cabarrus.k12.nc.us/7011_3) | Cabarrus County Schools | Web page | Cabarrus County's McKinney-Vento liaison, phone and email |
| [Rowan-Salisbury Schools: McKinney-Vento Resources and Information](https://rssed.org/mckinney-vento-resources-and-info) | Rowan-Salisbury Schools | Web page | Rowan-Salisbury's homeless & foster care liaison and phone |
| [NCHEP Homeless Liaison Contact List](https://hepnc.uncg.edu/homeless-liaisons/) | NC Homeless Education Program (UNC Greensboro) | Spreadsheet | Liaison emails; confirms each district's liaison |
| [kannapolis-city-roads: kannapolis_city_roads.py](https://github.com/bradspry/kannapolis-city-roads) | Brad Spry (GitHub) | Python (GitHub) | Which road types count as state-maintained; the boundary layer |
| [NCDOT municipal boundaries (Powell Bill Program), NCDOT_CityBdy_Poly](https://www.arcgis.com/home/item.html?id=ee098aeaf28d44138d63446fbdaac1ee) | NC Department of Transportation | ArcGIS REST | Kannapolis city limits as filed for Powell Bill street aid |
| [OpenStreetMap: Kannapolis drivable roads and the major roads around the city (Overpass API)](https://www.openstreetmap.org/copyright) | OpenStreetMap contributors | GeoJSON (Overpass) | Road lines, names and types; miles by type; I-85, US/NC routes and main streets on the Gas Prices map |
| [Kannapolis Christmas Parade](https://www.kannapolisnc.gov/christmasparade) | City of Kannapolis | Web page | Parade date and time, route, road closures, viewing, entries and contacts |
| [Kannapolis Christmas Parade parking map (2026)](https://www.kannapolisnc.gov/Portals/0/Kannapolis/Departments/Parking/2026%20(3).png?ver=X_exondcp0e_HWLhQQSeYA%3d%3d) | City of Kannapolis | Image (PNG) | Parade route, staging area, parking, restrooms, first aid and food vendors |
| [DriveNC events API (traffic incidents, closures and roadwork)](https://www.drivenc.gov/developers/doc) | NC Department of Transportation | JSON API | Crashes, closures and roadwork around Kannapolis, every 15 minutes |
| [NCDOT logo (Seal of the North Carolina Department of Transportation)](https://commons.wikimedia.org/wiki/File:Seal_of_the_North_Carolina_Department_of_Transportation.svg) | Government of North Carolina (public domain; via Wikimedia Commons) | SVG | Logo |
| [Elle's Tique home page (new arrivals; Visit Us hours and address; announcements)](https://ellestique.com) | Elle's Tique | Web page | New arrivals, announcements, hours, address (read daily) |
| [Elle's Tique About page](https://ellestique.com/pages/about) | Elle's Tique | Web page | Owner and shop description |
| [Elle's Tique logo](https://ellestique.com/cdn/shop/files/header-logo-square.png) | Elle's Tique | JPEG | Logo |
| [Sweetest Beginnings home page (featured products; new location, hours, Black Friday notice, shipping)](https://shopsweetestbeginnings.com) | Sweetest Beginnings | Web page | Featured products, notices, address, hours, Black Friday event (read daily) |
| [Sweetest Beginnings logo (site share image)](https://shopsweetestbeginnings.com/cdn/shop/files/B0229BCB-CBD4-49C9-BF12-8965F2B7A2B3.png) | Sweetest Beginnings | PNG | Logo |
| [CARDIACS Sports & Memorabilia home page (Just Released; shipping, Toys for Tots, holiday hours)](https://www.thecardiacs.com) | CARDIACS Sports & Memorabilia | Web page | New releases, notices, holiday hours (read daily) |
| [CARDIACS Locations page](https://www.thecardiacs.com/pages/locations) | CARDIACS Sports & Memorabilia | Web page | Kannapolis store address, hours and phone |
| [CARDIACS logo](https://cdn.shopify.com/s/files/1/0586/3758/2489/files/CARDIACS_Logo_Horiz_FINAL_Blue_V2_fdd2d509-7cb5-46c4-8458-6a70d24843f4.png) | CARDIACS Sports & Memorabilia | PNG | Logo |
| [Cook Cattle Farm store (GrazeCart)](https://cookcattlefarm.com/store) | Cook Cattle Farm | Web page | Products, prices per pound, pictures, in stock (read daily) |
| [Cook Cattle Farm home and Contact pages](https://cookcattlefarm.com/contact) | Cook Cattle Farm | Web page | About, meat store hours, bulk meats, address, phone, logo |
| [The Spice & Tea Exchange of Kannapolis store page](https://www.spiceandtea.com/a/store-locator/kannapolis.html) | The Spice & Tea Exchange | Web page | Owner, description, address, phone, email, weekly and holiday hours (read daily), storefront photo |
| [Elle's Tique About page (owner Lauren's photo)](https://ellestique.com/pages/about) | Elle's Tique | Web page | Owner photo |
| [Photo of owner Claire (provided to the dashboard)](https://www.spiceandtea.com/a/store-locator/kannapolis.html) | The Spice & Tea Exchange of Kannapolis | Image | Owner photo |
| [Photo of owner Jonny in the Kannapolis store (provided to the dashboard)](https://www.thecardiacs.com) | CARDIACS Sports & Memorabilia | Image | Owner photo |
| [Photo of owner Susan (provided to the dashboard)](https://shopsweetestbeginnings.com) | Sweetest Beginnings | Image | Owner photo |
| [Cook Cattle Farm home page photo (owner Hannah with the herd)](https://s3.amazonaws.com/grazecart/cookcattlefarm/images/1704303564_65959bcc9023b.jpeg) | Cook Cattle Farm | Image | Owner photo |
| [The Spice & Tea Exchange logo (provided to the dashboard)](https://www.spiceandtea.com) | The Spice & Tea Exchange | Image | Logo; widget color sampled from it |
| [Provisions on Main Market & Deli home page](https://www.provisionsonmain.com) | Provisions on Main Market & Deli | Web page | Events (read daily), hours, drink specials, founders' story, logo and photos |
| [Provisions on Main Deli Menu](https://www.provisionsonmain.com/deli-menu) | Provisions on Main Market & Deli | Web page | Sandwiches and small plates with prices (read daily), sides, charcuterie, meats and cheeses |
| [Provisions on Main Thanksgiving holiday hours (Facebook post)](https://www.facebook.com/people/Provisions-on-Main-Market-Deli/61587313841538/) | Provisions on Main Market & Deli | Image | Holiday hours Nov 25–29 |
| [City of Kannapolis Streets (Transportation and Environmental Services)](https://www.kannapolisnc.gov/Government-Departments/Streets) | City of Kannapolis | Web page | Report a problem, official street and sidewalk miles, director, 25-MPH request, forms |
| [City of Kannapolis City Projects list](https://www.kannapolisnc.gov/CityProjects) | City of Kannapolis | Web page | Street, sidewalk and NCDOT projects in Kannapolis |
| [Duke Energy outdoor light outage map](https://salor-web.duke-energy.app/#/home/map) | Duke Energy | Web app | Report a streetlight out |
| [Cook Cattle Farm family photo (provided to the dashboard)](https://cookcattlefarm.com) | Cook Cattle Farm | Image | Family photo |
| [B&K Tea Cafe website and menu boards](https://www.bkteacafe.com/regularmenu) | B&K Tea Cafe | Web page | Menu and prices, most popular drinks and photos, logo, about |
| [B&K Tea Cafe online ordering (Square)](https://bk-tea-and-coffee-company.square.site/?location=LM70TE8CHMHC2) | B&K Tea Cafe | Web page | Order pickup link |
| [B&K Tea Cafe Kannapolis on Explore Cabarrus](https://www.explorecabarrus.com/businesses/bk-tea-cafe-kannapolis/) | Cabarrus County Convention & Visitors Bureau | Web page | Address and phone |
| [Putthaus home page](https://www.putthaus.net) | Putthaus LLC | Web page | Rates, games, hours, address, phone, logo and photos |
| [Putthaus simulator booking (Booked Bays)](https://bookedbays.com/client/putthaus) | Putthaus LLC | Web page | Book a simulator |
| [Girl Grind Beverage Co. website (home; about; menu boards; November signature drinks)](https://swansoncreate.wixstudio.com/girlgrind) | Girl Grind Beverage Co. | Web page | Address, phone, best sellers and photos, menu, monthly drinks, vendor market, logo |
| [Photo of owner Dawn (provided to the dashboard)](https://www.editionsbookstore.com) | Editions Coffee Shop & Bookstore | Image | Owner photo |
| [Photos of Old Armor owners Kyle and Stefan (provided to the dashboard)](https://www.oldarmorbeer.net) | Old Armor Beer Company | Image | Owner photo |
| [Old Armor Beer Company: Beers that Salute Military Personnel](https://www.youtube.com/watch?v=08Iga4Lp_RA) | North Carolina Weekend on PBS NC (YouTube) | Video | TV feature with interviews and a tour: title, channel, date (Jul 25, 2022), length, summary from its description |
| [Photo of owner Makayla (provided to the dashboard)](https://swansoncreate.wixstudio.com/girlgrind) | Girl Grind Beverage Co. | Image | Owner photo |
| [Water & Sewer (Water Quality, Supply & Conservation)](https://www.kannapolisnc.gov/Water-Sewer-Stormwater) | City of Kannapolis | Web page | What to report and the 24/7 line, smart meters, grease, backflow; checked weekly for newer reports |
| [2025 Annual Drinking Water Quality Report (NC ID 01-80-065)](https://www.kannapolisnc.gov/Portals/0/Kannapolis/Departments/Water%20Sewer%20Stormwater/Current%20Water%20Quality%20Report/Water%20Quality%20Report.pdf?ver=UvSIrujbmjZwcXfWVXsd5w==) | City of Kannapolis | PDF | Test results against their limits, PFAS (UCMR5), sources and susceptibility, demand |
| [Wastewater Collections System Annual Report FY 2025-26](https://www.kannapolisnc.gov/Portals/0/Kannapolis/Departments/Water%20Sewer%20Stormwater/Documents/FY%20July%202025%20-%20June%202026%20WW%20Annual%20Collections%20Report.pdf?ver=BXCMAxgblRi60bPDhFnn6A==) | City of Kannapolis | PDF | Sewer system facts, spills reported to the State, maintenance, what not to flush |
| [2024 Annual Report on Interbasin Transfers (Concord and Kannapolis)](https://www.kannapolisnc.gov/Portals/0/Kannapolis/Departments/Water%20Sewer%20Stormwater/Documents/2024%20Annual%20Report%20on%20Interbasin%20Transfers%20for%20The%20Cities%20of%20Concord%20and%20Kannapolis.pdf?ver=6anrD8LTkoNs9boREHlWgw==) | Cities of Concord and Kannapolis | PDF | Interbasin transfer summary |
| [Current Fee Schedule (Tables 6.1, 6.4, 8.1)](https://www.kannapolisnc.gov/Portals/0/Kannapolis/Departments/Finance/CURRENT%20FEE%20SCHEDULE/Current%20Fee%20Schedule.pdf?ver=MKSu3-3rZ51WD2smcivN-w==) | City of Kannapolis | PDF | Water, sewer and stormwater rates; the bill calculator |
| [Census Geocoder (one-line address)](https://geocoding.geo.census.gov/geocoder/) | U.S. Census Bureau | JSON API | Map points for the sewer spill addresses |
| [Stormwater](https://www.kannapolisnc.gov/Government-Departments/Stormwater) | City of Kannapolis | Web page | Report lines, what stormwater is, tips, the permit's six measures, documents |
| [National Flood Hazard Layer: Flood Hazard Zones (layer 28)](https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer/28) | FEMA | ArcGIS REST | Floodway, 100-year and 500-year floodplains on the map (read weekly) |
| [Flood Risk Information System (address lookup)](https://fris.nc.gov/fris/) | State of North Carolina | Web app | "Is my address in a flood zone?" button |
| [Boil water notice news releases, April 24, 25 and 28, 2026 (E. coli; free water at the Fire Department Logistics Building and Public Works; lifted; City statement)](https://www.kannapolisnc.gov/news/ID/368/Statement-on-Boil-Water-Notice) | City of Kannapolis | Web page | What was found and when, the State's direction, when it was lifted, the review the City asked for |
| [Kannapolis firefighters hand out cases of water amid E. coli boil advisory (Siobhan Riley, April 24, 2026)](https://www.wcnc.com/article/news/local/boil-water-advisory-kannapolis-crews-hand-out-water/275-9399ff06-c189-43fb-84a2-903c68ad58f2) | WCNC Charlotte | News article | Firefighters handing out water: start time, lines of cars, Chief Tracy Winecoff on nearly 1,500 cases, county and state Emergency Management partners, volunteers, a resident's words |
| [EPA ECHO Detailed Facility Report: Kannapolis water system (PWSID NC0180065), drinking water violations and State enforcement](https://echo.epa.gov/detailed-facility-report?fid=NC0180065) | U.S. Environmental Protection Agency | API | Violations North Carolina records under the Safe Drinking Water Act, with the State's actions and resolution (read weekly) |
| [3 Jems Boutique home page (Sister's Picks of the Week, announcement, new-arrivals time, menu, social links)](https://www.3jemsboutique.com) | 3 Jems Boutique | Web page | Each sister's picks (name, price, picture, sold out), the shipping announcement, when new arrivals post, category links (read daily) |
| [3 Jems Boutique: About us](https://www.3jemsboutique.com/pages/about-us) | 3 Jems Boutique | Web page | Owners, when each shop opened, the sisters' story |
| [3 Jems Boutique: Contact Us](https://www.3jemsboutique.com/pages/contact) | 3 Jems Boutique | Web page | Phone, email, Kannapolis and Salisbury addresses |
| [3 Jems Boutique: Store Locations & Hours](https://www.3jemsboutique.com/pages/store-locations-hours) | 3 Jems Boutique | Web page | Kannapolis store hours |
| [3 Jems Boutique: Shipping & Returns](https://www.3jemsboutique.com/pages/shipping-returns) | 3 Jems Boutique | Web page | Shipping and returns link |
| [3 Jems Boutique logo](https://www.3jemsboutique.com/cdn/shop/files/3Jems_2020Final-01_290x@2x.jpg) | 3 Jems Boutique | JPEG | Logo |
| [Kannapolis business finds boutique's success in TikTok (owners Jenna, Emilee and Meredith; photo provided to the dashboard)](https://www.wcnc.com/article/news/local/wake-up-charlotte/tiktok-kannapolis-business-success/275-afaa7ed1-71bb-4930-833d-9e20ebef2c5a) | WCNC Charlotte | Image | Owner circles, cropped from the article's photo |
| [Homegirl Approved, Episode 1: 3 Jems Boutique in Downtown Kannapolis](https://www.youtube.com/watch?v=7KJ2qxGEJAo) | Home Girl Jenna Black (YouTube) | Video | Video interview and tour of the shop: title, channel, date (Nov 28, 2026), length, summary from its description |
| [City meeting portal (CivicClerk) API: each upcoming meeting's published agenda (every board) (Events/<id>, Meetings/<agendaId>)](https://kannapolisnc.api.civicclerk.com/v1/Meetings) | City of Kannapolis | JSON API | Agenda sections and items as published, and whether Speakers from the Floor is on it (read daily, for council meetings up to three weeks out) |
<!-- sources:end -->

The news and meetings harvesters are adapted from [kspider](https://github.com/bradspry/kannapolis-news-wire).

**Coverage:** Kannapolis spans Cabarrus *and* Rowan counties. Property, growth and zoning cover the Cabarrus part only; Census and budget figures cover the whole city. Parcel data is published only as aggregates, with no owner names or individual parcels.

## Project layout

```
etl/               Python pipeline (standard library only)
  run_all.py       runs the steps; one failing source doesn't block the rest
  build_*.py       one per data source → data/generated/*.json
  build_site.py    inlines CSS, JS, data and photos → dist/index.html (and refreshes the README's sources table)
  readme_sources.py  writes that table from data/manual/sources.csv
  serve.py         Wi-Fi server with rebuild-on-reload (run via ./serve.sh)
data/manual/       machine-parsed inputs (snapshots of PDFs and web pages), each citing its source
data/generated/    pipeline output (committed, so the site rebuilds offline)
site/              index.html, style.css, js/ (os.js shell, tiles.js home screen, sections/ windows), photos/
dist/index.html    the finished dashboard (git-ignored; rebuild any time)
```

Everything else is built into the page. From the internet it loads only: the chart and map libraries (Observable Plot and MapLibre, pinned versions from jsDelivr), map tiles (OpenFreeMap), live weather (api.weather.gov) and radar (NOAA), and pictures hosted by their publishers (movie posters, show images, book covers, video thumbnails). Council meeting videos play from YouTube's privacy-enhanced player only after you press play.

## Deploying (GitHub Pages)

In the repository, open **Settings → Pages** and set **Source: GitHub Actions**. Then:
- **Deploy site** builds and publishes on every push to `main`.
- **Refresh data** runs weekly for everything, and daily for the time-sensitive widgets (meetings, Council videos, news, events, weather, the Gem, the Swanee, Editions, drought, lake levels and KANDEX); it commits new data and triggers a redeploy.
- **Refresh jobs** runs weekly, and **Refresh gas** daily; each installs the one package it needs.
- **Deploy site** also runs every 15 minutes and fetches NCDOT incidents fresh at build time, so they're never more than about a quarter hour old (GitHub can start scheduled runs a few minutes late). They aren't committed, so there's no history churn. Without the `DRIVENC_API_KEY` secret it keeps the last committed snapshot, and after two hours the widget says it has no recent check instead of "All clear".

Add `KDASH_CONTACT` (and `CENSUS_API_KEY` and `DRIVENC_API_KEY`, if used) under **Settings → Secrets and variables → Actions**.

## License

[GNU General Public License v3.0](LICENSE). You may use, change and share this code; if you distribute a modified version, it must also be GPL-3.0.

The data belongs to its publishers (the City of Kannapolis, Cabarrus County, the U.S. Census Bureau, NOAA and the National Weather Service, and the local businesses featured), and photos are courtesy of the City of Kannapolis and those businesses. **This is an independent community project, not an official City of Kannapolis product.**
