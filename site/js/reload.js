// A tab left open reloads itself when you come back to it and a newer build has been published (Brad, Dec. 6, 2026).
// The page carries its build's fingerprint (<meta name="kdash-build">, etl/build_site.py); /build.txt holds the
// latest. Checked when the tab is shown again or the window regains focus, at most once a minute. The address
// keeps the tab and any open widget, so the reload lands where you were. Not while you're arranging widgets.
const MIN_GAP = 60e3;

export function startReloadCheck() {
  const mine = document.querySelector('meta[name="kdash-build"]')?.content;
  if (!mine) return; // a local build without the fingerprint
  let last = Date.now();
  const check = async () => {
    if (document.hidden || Date.now() - last < MIN_GAP) return;
    last = Date.now();
    try {
      const r = await fetch(`/build.txt?t=${Date.now()}`, { cache: "no-store" });
      if (!r.ok) return;
      const latest = (await r.text()).trim();
      const busy = document.body.classList.contains("editing") || document.body.classList.contains("is-dragging");
      if (/^[0-9a-f]{12}$/.test(latest) && latest !== mine && !busy) location.reload();
    } catch { /* offline: try again next time */ }
  };
  document.addEventListener("visibilitychange", check);
  window.addEventListener("focus", check);
}
