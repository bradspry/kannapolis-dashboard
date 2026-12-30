// Small stroke icons (24×24, drawn for this dashboard). icon(name) returns an <svg>.
const PATHS = {
  people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8"/><path d="M18 14.3c2.1.7 3.5 2.8 3.5 5.7"/>',
  growth: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  land: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14M15 6v14"/>',
  budget: '<path d="M3 21h18M4 10h16M12 3l8 5H4l8-5z"/><path d="M6 10v8M10 10v8M14 10v8M18 10v8"/>',
  debt: '<ellipse cx="9" cy="6.5" rx="6" ry="2.8"/><path d="M3 6.5v4.5c0 1.6 2.7 2.8 6 2.8s6-1.2 6-2.8V6.5"/><path d="M9 13.8v2.7c0 1.6 2.7 2.8 6 2.8s6-1.2 6-2.8V12c0-1.6-2.7-2.8-6-2.8"/>',
  compass: '<circle cx="12" cy="12" r="10"/><path d="m16.24 7.76-1.804 5.411a2 2 0 0 1-1.265 1.265L7.76 16.24l1.804-5.411a2 2 0 0 1 1.265-1.265z"/>', // Lucide (ISC)
  news: '<rect x="3" y="4" width="14" height="16" rx="2"/><path d="M17 8h3a1 1 0 0 1 1 1v9a2 2 0 0 1-4 0"/><path d="M7 8h6M7 12h6M7 16h4"/>',
  meetings: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  council: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  landmark: '<line x1="3" x2="21" y1="22" y2="22"/><line x1="6" x2="6" y1="18" y2="11"/><line x1="10" x2="10" y1="18" y2="11"/><line x1="14" x2="14" y1="18" y2="11"/><line x1="18" x2="18" y1="18" y2="11"/><polygon points="12 2 20 7 4 7"/>', // Lucide "landmark" (ISC)
  gavel: '<path d="m14.5 12.5-8 8a2.12 2.12 0 1 1-3-3l8-8"/><path d="m16 16 6-6"/><path d="m8 8 6-6"/><path d="m9 7 8 8"/><path d="m21 11-8-8"/>', // Lucide "gavel" (ISC)
  org: '<rect x="9" y="3" width="6" height="5" rx="1"/><rect x="3" y="16" width="6" height="5" rx="1"/><rect x="15" y="16" width="6" height="5" rx="1"/><path d="M12 8v4M6 16v-2a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v2"/>',
  about: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  gauge: '<path d="M4 18a8 8 0 1 1 16 0"/><path d="m12 18 4-6"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  expand: '<path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/>',
  parade: '<path d="M6 3v10"/><path d="M6 3h9l-2 3 2 3H6"/><rect x="3" y="13" width="18" height="4" rx="1.5"/><circle cx="7" cy="19.5" r="1.5"/><circle cx="17" cy="19.5" r="1.5"/>',
  events: '<path d="M12 3l2.4 5.1 5.6.7-4.1 3.9 1 5.5L12 15.6 7.1 18.2l1-5.5L4 8.8l5.6-.7L12 3z"/>',
  weather: '<path d="M7 18h10a4 4 0 0 0 .5-7.97A6 6 0 0 0 6.1 11.3 3.5 3.5 0 0 0 7 18z"/><path d="M12 2v1.5M4.9 4.9l1 1M2 12h1.5"/>',
  police: '<path d="M12 3l7 3v5c0 4.5-3 8.3-7 9.7C8 19.3 5 15.5 5 11V6l7-3z"/><path d="M12 8.2l1.2 2.4 2.6.4-1.9 1.8.5 2.6-2.4-1.3-2.4 1.3.5-2.6-1.9-1.8 2.6-.4z"/>',
  fire: '<path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.4 1.3-3.8 2.4-5 .2 1.6 1 2.6 2.1 3 .2-3.2-.3-5.6.5-8z"/>',
  baseball: '<circle cx="12" cy="12" r="9"/><path d="M7.5 4.2c1.6 2.2 1.6 13.4 0 15.6M16.5 4.2c-1.6 2.2-1.6 13.4 0 15.6"/><path d="M6.2 8h2.4M6.2 12h2.6M6.2 16h2.4M15.4 8h2.4M15.2 12h2.6M15.4 16h2.4"/>',
  bill: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3z"/><path d="M12 7.5c-1.4 1.8-2.2 3-2.2 4a2.2 2.2 0 0 0 4.4 0c0-1-.8-2.2-2.2-4z"/><path d="M9 16h6"/>',
  pin: '<path d="M9 4h6l-1 5 3 3v2H7v-2l3-3z"/><path d="M12 14v6"/>',
  toTop: '<path d="M5 4h14"/><path d="M12 20V9"/><path d="m7 13 5-5 5 5"/>',
  tree: '<path d="M12 3l5 7h-3l4 6H6l4-6H7l5-7z"/><path d="M12 16v5"/>',
  gem: '<path d="M6 3h12l4 6-10 13L2 9Z"/><path d="M11 3 8 9l4 13 4-13-3-6"/><path d="M2 9h20"/>', // Lucide "gem" (ISC): a cut diamond
  film: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 5v14M17 5v14M3 9h4M3 15h4M17 9h4M17 15h4"/>',
  tv: '<rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M8 2.5l4 3.5 4-3.5M7 21h10"/><rect x="6" y="9" width="9" height="7" rx="1"/><circle cx="18" cy="10.5" r=".8"/><circle cx="18" cy="13.5" r=".8"/>', // an old TV with rabbit ears
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/>',
  mug: '<path d="M5 8h10v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V8z"/><path d="M15 11h2a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2h-2"/><path d="M5 8c0-2 1.5-3 3-3 .5-1.2 1.7-2 3-2s2.5.8 3 2c.6 0 1 .4 1 1v2"/><path d="M8.5 12v5M11.5 12v5"/>',
  book: '<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v15H5.5A1.5 1.5 0 0 0 4 20.5v-15z"/><path d="M20 5.5A1.5 1.5 0 0 0 18.5 4H13v15h5.5a1.5 1.5 0 0 1 1.5 1.5v-15z"/><path d="M4 20.5A1.5 1.5 0 0 1 5.5 19H11M20 20.5a1.5 1.5 0 0 0-1.5-1.5H13"/>',
  burger: '<path d="M4 11a8 6 0 0 1 16 0H4z"/><path d="M3.5 14.5h17"/><path d="M4 17.5h16a0 0 0 0 1 0 0 2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5z"/><path d="M9 7.5h.01M12 6.5h.01M15 7.5h.01"/>',
  video: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9 5 3-5 3V9z"/>',
  trash: '<path d="M4 7h16"/><path d="M9 7V4.5h6V7"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v6M14 11v6"/>',
  fuel: '<path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M2.5 21h13M4 10h10"/><path d="M14 8h1.5a2 2 0 0 1 2 2v6.5a1.5 1.5 0 0 0 3 0V9.5L18 7"/>',
  // Shops: each matched to what it sells (Dec. 5, 2026: not one shopping bag for all of them)
  dress: '<path d="M9 2v3.5L7 9l2.2 1.2L5 21h14l-4.2-10.8L17 9l-2-3.5V2"/><path d="M9 5.5h6"/>', // a boutique
  hanger: '<path d="M10 5a2 2 0 1 1 2 2v2"/><path d="M12 9 3.6 15.4A1.4 1.4 0 0 0 4.4 18h15.2a1.4 1.4 0 0 0 .8-2.6z"/>', // a boutique
  baby: '<path d="M9 12h.01"/><path d="M15 12h.01"/><path d="M10 16c.5.3 1.2.5 2 .5s1.5-.2 2-.5"/><path d="M19 6.3a9 9 0 0 1 1.8 3.9 2 2 0 0 1 0 3.6 9 9 0 0 1-17.6 0 2 2 0 0 1 0-3.6A9 9 0 0 1 12 3c2 0 3.5 1.1 3.5 2.5s-.9 2.5-2 2.5c-.8 0-1.5-.4-1.5-1"/>', // Lucide "baby" (ISC): mama & baby
  puzzle: '<path d="M15.39 4.39a1 1 0 0 0 1.68-.474 2.5 2.5 0 1 1 3.014 3.015 1 1 0 0 0-.474 1.68l1.683 1.682a2.414 2.414 0 0 1 0 3.414L19.61 15.39a1 1 0 0 1-1.68-.474 2.5 2.5 0 1 0-3.014 3.015 1 1 0 0 1 .474 1.68l-1.683 1.682a2.414 2.414 0 0 1-3.414 0L8.61 19.61a1 1 0 0 0-1.68.474 2.5 2.5 0 1 1-3.014-3.015 1 1 0 0 0 .474-1.68l-1.683-1.682a2.414 2.414 0 0 1 0-3.414L4.39 8.61a1 1 0 0 1 1.68.474 2.5 2.5 0 1 0 3.014-3.015 1 1 0 0 1-.474-1.68l1.683-1.682a2.414 2.414 0 0 1 3.414 0z"/>', // Lucide "puzzle" (ISC): the Kannapolis Slide Puzzle
  crossword: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/><path d="M9 3v18"/><path d="M15 3v18"/>', // Lucide "grid-3x3" (ISC): the Kannapolis Crossword
  trophy: '<path d="M10 14.66v1.626a2 2 0 0 1-.976 1.696A5 5 0 0 0 7 21.978"/><path d="M14 14.66v1.626a2 2 0 0 0 .976 1.696A5 5 0 0 1 17 21.978"/><path d="M18 9h1.5a1 1 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z"/><path d="M6 9H4.5a1 1 0 0 1 0-5H6"/>', // Lucide "trophy" (ISC): sports cards and memorabilia
  leaf: '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/>', // Lucide "leaf" (ISC): spices and tea
  beef: '<circle cx="12.5" cy="8.5" r="2.5"/><path d="M12.5 2a6.5 6.5 0 0 0-6.22 4.6c-1.1 3.13-.78 3.9-3.18 6.08A3 3 0 0 0 5 18c4 0 8.4-1.8 11.4-4.3A6.5 6.5 0 0 0 12.5 2Z"/><path d="m18.5 6 2.19 4.5a6.48 6.48 0 0 1 .31 2 6.49 6.49 0 0 1-2.6 5.2C15.4 20.2 11 22 7 22a3 3 0 0 1-2.68-1.66L2.4 16.5"/>', // Lucide "beef" (ISC): a beef farm
  shirt: '<path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z"/>', // Lucide "shirt" (ISC): merch
  beer: '<path d="M17 11h1a3 3 0 0 1 0 6h-1"/><path d="M9 12v6"/><path d="M13 12v6"/><path d="M14 7.5c-1 0-1.44.5-3 .5s-2-.5-3-.5-1.72.5-2.5.5a2.5 2.5 0 0 1 0-5c.78 0 1.57.5 2.5.5S9.44 2 11 2s2 1.5 3 1.5 1.72-.5 2.5-.5a2.5 2.5 0 0 1 0 5c-.78 0-1.5-.5-2.5-.5Z"/><path d="M5 8v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V8"/>', // Lucide "beer" (ISC): a brewery's merch
  tent: '<path d="M3.5 21 14 3"/><path d="M20.5 21 10 3"/><path d="M15.5 21 12 15l-3.5 6"/><path d="M2 21h20"/>', // Lucide "tent" (ISC): outdoor gear
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/>',
  store: '<path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4"/><path d="M2 7h20"/><path d="M22 7v3a2 2 0 0 1-2 2 2.7 2.7 0 0 1-2-1 2.7 2.7 0 0 1-2 1 2.7 2.7 0 0 1-2-1 2.7 2.7 0 0 1-2 1 2.7 2.7 0 0 1-2-1 2.7 2.7 0 0 1-2 1 2.7 2.7 0 0 1-2-1 2.7 2.7 0 0 1-2 1 2 2 0 0 1-2-2V7"/>', // Lucide "store" (ISC): a vendor mall
  tag: '<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r="1"/>', // Lucide "tag" (ISC): finds for sale
  candle: '<rect x="7.5" y="10" width="9" height="11.5" rx="1.5"/><path d="M12 10V8.2"/><path d="M12 2.5c1.3 1.5 1.9 2.5 1.9 3.4a1.9 1.9 0 0 1-3.8 0c0-.9.6-1.9 1.9-3.4z"/>', // a candle
  flower: '<circle cx="12" cy="12" r="3"/><path d="M12 16.5A4.5 4.5 0 1 1 7.5 12 4.5 4.5 0 1 1 12 7.5a4.5 4.5 0 1 1 4.5 4.5 4.5 4.5 0 1 1-4.5 4.5"/><path d="M12 7.5V9M7.5 12H9M16.5 12H15M12 16.5V15M8 8l1.88 1.88M14.12 9.88 16 8M8 16l1.88-1.88M14.12 14.12 16 16"/>', // Lucide "flower" (ISC): obituaries
  clipboard: '<rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>', // Lucide "clipboard-check" (ISC): inspections
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/><path d="M19 3v4M21 5h-4"/>', // Lucide "moon-star" (ISC): the night sky
  bag: '<path d="M5 8h14l-1.2 12.1a1 1 0 0 1-1 .9H7.2a1 1 0 0 1-1-.9z"/><path d="M9 10V7a3 3 0 0 1 6 0v3"/>',
  heart: '<path d="M12 20s-7.2-4.5-9.3-9.1A4.9 4.9 0 0 1 12 6.4a4.9 4.9 0 0 1 9.3 4.5C19.2 15.5 12 20 12 20z"/>',
  camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>', // Lucide "camera" (ISC): RomanDA Photography
  cake: '<path d="M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8"/><path d="M4 16s.5-1 2-1 2.5 2 4 2 2.5-2 4-2 2.5 2 4 2 2-1 2-1"/><path d="M2 21h20"/><path d="M7 8v3M12 8v3M17 8v3"/><path d="M7 4h.01M12 4h.01M17 4h.01"/>', // Lucide "cake" (ISC): Eat Cakes Bakery
  bread: '<path d="M6 11.2A3.6 3.6 0 0 1 7.5 4.5h9A3.6 3.6 0 0 1 18 11.2V19a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1z"/><path d="M10 9.5l1.5-1.5M13 11l1.5-1.5"/>',
  basket: '<path d="M3 10h18l-1.6 9.1a2 2 0 0 1-2 1.7H6.6a2 2 0 0 1-2-1.7z"/><path d="M8 10l3-6M16 10l-3-6M9 14v3M12 14v3M15 14v3"/>',
  cup: '<path d="M6 8h12l-1.4 12.2a1 1 0 0 1-1 .8H8.4a1 1 0 0 1-1-.8z"/><path d="M5 8h14M13 8l2-6"/><circle cx="10" cy="16" r=".8"/><circle cx="13.5" cy="17" r=".8"/><circle cx="12" cy="13.5" r=".8"/>',
  sundial: '<circle cx="12" cy="12" r="9"/><path d="M12 12 9.5 4.5 12 3l2.5 1.5Z"/><path d="M12 12l4.5 3.5" stroke-width="2.6" opacity=".45"/>', // a sundial from above: the dial, the blade and its shadow
  hanger: '<path d="M12 3.5a2 2 0 1 1 2 2c-1 0-2 .6-2 1.8V9"/><path d="M12 9 2.5 16.5a1.2 1.2 0 0 0 .8 2.1h17.4a1.2 1.2 0 0 0 .8-2.1Z"/>',
  bowl: '<path d="M3 11.5h18a9 9 0 0 1-18 0Z"/><path d="M9 20.5h6"/><path d="m13 9 8-6M10 9l9-7.5"/>', // a rice bowl with chopsticks (Bonsai Kitchen)
  utensils: '<path d="M6 3v6.5a2 2 0 0 0 2 2h0a2 2 0 0 0 2-2V3M8 3v18"/><path d="M17.5 21V3c-2.2 1-3.5 3.6-3.5 7.2 0 2.2 1.2 3.3 3.5 3.3"/>',
  dollar: '<circle cx="12" cy="12" r="9"/><path d="M15 9.3c-.5-1.1-1.7-1.8-3-1.8-1.7 0-3 .9-3 2.2 0 3.1 6 1.6 6 4.6 0 1.3-1.3 2.2-3 2.2-1.4 0-2.6-.7-3.1-1.8M12 6v1.5M12 16.5V18"/>',
  paddle: '<path d="M14.2 3.4a5.6 5.6 0 0 1 6.4 6.4c-.4 2.5-2.6 4.4-5.1 4.8l-2.6.4-1.9-1.9-1.9-1.9.4-2.6c.4-2.5 2.3-4.7 4.7-5.2Z"/><path d="m9.1 11.4 3.5 3.5L6 21.5 2.5 18Z"/><circle cx="6.2" cy="5.6" r="1.8"/>', // a pickleball paddle and ball
  skate: '<path d="M7 3h6v7l4.6 1.5A2 2 0 0 1 19 13.4V16H6V4a1 1 0 0 1 1-1Z"/><path d="M10.5 6H13M10.5 9H13"/><circle cx="8.6" cy="19" r="2"/><circle cx="16.4" cy="19" r="2"/>', // a roller skate
  bowling: '<circle cx="12" cy="12" r="9"/><circle cx="12.2" cy="7.6" r="1"/><circle cx="15.8" cy="9.4" r="1"/><circle cx="12.4" cy="11.4" r="1"/>', // a bowling ball
  flag: '<path d="M7 21V3"/><path d="M7 4h10l-3 3.5L17 11H7"/><ellipse cx="12" cy="21" rx="7" ry="1.6"/>',
  cone: '<path d="M10.2 4h3.6l4.7 15H5.5z"/><path d="M8.3 10h7.4M7 14.5h10"/><path d="M3 19h18"/>',
  trail: '<path d="M12 21c-4-3 4-5 0-8s3-4 1-7"/><path d="M5 9l2.5-4L10 9z"/><path d="M7.5 9v3"/><path d="M15 14l2.5-4 2.5 4z"/><path d="M17.5 14v3"/>', // a footpath winding between two trees (Greenways & Trails)
  road: '<path d="M9 3 5 21M15 3l4 18"/><path d="M12 4v2.5M12 10.5v3M12 17.5V20"/>',
  steering: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2"/><path d="M3.2 11h6.8M14 11h6.8M12 14v6.8"/>',
  idcard: '<rect x="3" y="5.5" width="18" height="13" rx="2"/><circle cx="8.5" cy="11" r="2"/><path d="M5.5 16c.6-1.6 1.7-2.4 3-2.4s2.4.8 3 2.4M14 10h4M14 13.5h3"/>', // a driver license (NCDMV)
  wine: '<path d="M8 3h8l-.4 5.2a3.6 3.6 0 0 1-7.2 0z"/><path d="M12 12v8"/><path d="M8.5 20h7"/><path d="M8.2 7h7.6"/>',
  cap: '<path d="M2 9.5 12 5l10 4.5-10 4.5z"/><path d="M6 11.3v4.2c0 1.4 2.7 2.8 6 2.8s6-1.4 6-2.8v-4.2"/><path d="M22 9.5V15"/>',
  search: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5.5 5.5"/>',
  quake: '<path d="M2 12h3.5l2-5 3 11 3-14 2.5 12 2-6 1.5 2H22"/>',
  ufo: '<ellipse cx="12" cy="13" rx="10" ry="3.5"/><path d="M7 11.2a5 5 0 0 1 10 0"/><path d="M7 19.5l1.5-2.5M17 19.5 15.5 17M12 20.5v-3.5"/><circle cx="7" cy="13" r=".6"/><circle cx="12" cy="13.6" r=".6"/><circle cx="17" cy="13" r=".6"/>',
  guitar: '<path d="M19.5 2.5 21.5 4.5"/><path d="m20.5 3.5-7.2 7.2"/><path d="M12.6 9.6c-1.5-1-3.6-.8-4.9.5-.6.6-.9 1.4-1 2.2-.8.1-1.6.4-2.2 1-1.6 1.6-1.4 4.4.4 6.2s4.6 2 6.2.4c.6-.6.9-1.4 1-2.2.8-.1 1.6-.4 2.2-1 1.3-1.3 1.5-3.4.5-4.9"/><circle cx="9.6" cy="14.4" r="1.4"/>',
  snowflake: '<path d="M12 2.5v19M3.8 7.25l16.4 9.5M3.8 16.75l16.4-9.5"/><path d="M9.5 3.8 12 6.3l2.5-2.5M9.5 20.2 12 17.7l2.5 2.5M3.4 10.4l3.4-.9-.9-3.4M20.6 13.6l-3.4.9.9 3.4M5.9 18l.9-3.4-3.4-.9M18.1 6l-.9 3.4 3.4.9"/>',
  school: '<path d="M3 10.5 12 5l9 5.5"/><path d="M5 9.5V20h14V9.5"/><path d="M10 20v-5h4v5"/><path d="M12 5V2.5h3"/>',
  waves: '<path d="M2.5 8c1.6 0 1.6-1.5 3.2-1.5S7.3 8 8.9 8s1.6-1.5 3.1-1.5S13.6 8 15.2 8s1.6-1.5 3.1-1.5S19.9 8 21.5 8"/><path d="M2.5 13c1.6 0 1.6-1.5 3.2-1.5S7.3 13 8.9 13s1.6-1.5 3.1-1.5 1.6 1.5 3.2 1.5 1.6-1.5 3.1-1.5 1.6 1.5 3.2 1.5"/><path d="M2.5 18c1.6 0 1.6-1.5 3.2-1.5S7.3 18 8.9 18s1.6-1.5 3.1-1.5 1.6 1.5 3.2 1.5 1.6-1.5 3.1-1.5 1.6 1.5 3.2 1.5"/>',
  chart: '<path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 6-7"/>',
  drop: '<path d="M12 3.5c3 3.9 6 7.4 6 10.6a6 6 0 0 1-12 0c0-3.2 3-6.7 6-10.6z"/><path d="M9.2 14.6a2.9 2.9 0 0 0 2.9 2.7"/>',
  bus: '<rect x="4.5" y="3.5" width="15" height="14" rx="3"/><path d="M4.5 10.5h15"/><path d="M8 14h.01M16 14h.01"/><path d="M7 17.5V20M17 17.5V20"/><path d="M9 6.5h6"/>',
  accessible: '<circle cx="12" cy="4.5" r="1.7"/><path d="M12 7.5v6h5l2 5"/><path d="M12 10.5h4.5"/><path d="M9.2 10.3a5.5 5.5 0 1 0 7.3 7.4"/>',
  shuttle: '<path d="M3.5 15.5V9a3 3 0 0 1 3-3h9.4a3 3 0 0 1 2.6 1.5l2 3.5v4.5z"/><path d="M3.5 11h17"/><path d="M8 6v5M13 6v5"/><circle cx="7.5" cy="16.5" r="1.8"/><circle cx="16.5" cy="16.5" r="1.8"/>',
  briefcase: '<rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7"/><path d="M3 12.5h18"/><path d="M11 12.5h2v2h-2z"/>',
  plane: '<path d="M10.2 13.8 6 18l-2.5-.8 2.6-3.2-3.1-2.1 1-1 3.9.9 3.4-3.4L4.5 5l1.3-1.3 9.8 2.6 3-3a1.8 1.8 0 0 1 2.5 2.5l-3 3 2.6 9.8-1.3 1.3-3.4-6.8z"/>',
  train: '<rect x="6" y="3" width="12" height="14" rx="3"/><path d="M6 10h12"/><path d="M10 6.5h4"/><path d="M9 13.5h.01M15 13.5h.01"/><path d="m8.5 17-2.5 4M15.5 17l2.5 4M7.3 19.5h9.4"/>',
  library: '<path d="M4 20h16"/><rect x="5" y="5" width="3" height="15" rx=".5"/><rect x="9" y="7" width="3" height="13" rx=".5"/><path d="m13.5 8.2 2.9-.8 3.3 12.1-2.9.8z"/>',
  grip: '<circle cx="9" cy="6" r="1.4"/><circle cx="15" cy="6" r="1.4"/><circle cx="9" cy="12" r="1.4"/><circle cx="15" cy="12" r="1.4"/><circle cx="9" cy="18" r="1.4"/><circle cx="15" cy="18" r="1.4"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
};

export function icon(name, size = 20) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", size);
  svg.setAttribute("height", size);
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.8");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = PATHS[name] || PATHS.grid;
  return svg;
}
