// Google Analytics events (index.html loads gtag on the live site only; on the local preview gtag just queues
// into dataLayer and nothing is sent). The dashboard is one page, so opening a widget or switching tabs never
// loads a new page and GA would count everything as "/". Each widget opened is sent as its own page view at
// /<widget id>/ (the same address as its share page), plus a widget_open event saying how it was opened.
const send = (...args) => { if (typeof window.gtag === "function") window.gtag(...args); };
const site = "Kannapolis Talk";

/** via: "tile" (a home tile), "link" (a button or link inside the site), "url" (a shared link or bookmark
 *  with #id), "history" (the browser's back/forward). */
export function trackWidget(id, title, { via = "link", tab = "home" } = {}) {
  send("event", "page_view", { page_location: `${location.origin}/${id}/`, page_title: `${title} | ${site}` });
  send("event", "widget_open", { widget_id: id, widget_title: title, via, tab });
}

export function trackTab(id, name) {
  send("event", "page_view", { page_location: `${location.origin}${location.pathname}${location.search}`, page_title: `${name} | ${site}` });
}

/** method: "native" (the phone's share sheet), "facebook", "copy". GA's standard share event. */
export function trackShare(id, method) {
  send("event", "share", { method, content_type: "widget", item_id: id });
}
