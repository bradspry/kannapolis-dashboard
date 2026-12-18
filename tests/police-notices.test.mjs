// Node 22+; a KPD notice stays up through the last evening of its "until" date in Kannapolis.
import test from "node:test";
import assert from "node:assert/strict";

test("a notice due today still shows at 7:30 PM Eastern", async (t) => {
  const before = { tz: process.env.TZ, location: globalThis.location };
  t.after(() => {
    if (before.tz === undefined) delete process.env.TZ; else process.env.TZ = before.tz;
    globalThis.location = before.location;
  });
  process.env.TZ = "America/New_York";
  globalThis.location = { search: "" };  // ui.js reads ?card at import
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-21T00:30:00Z") });  // Dec. 20, 7:30 PM EST
  const { activeNotices } = await import("../site/js/sections/police.js");
  const police = { notices: [{ title: "Comments", until: "2026-12-20" }, { title: "Done", until: "2026-12-19" }, { title: "Open" }] };
  assert.deepEqual(activeNotices(police).map((n) => n.title), ["Comments", "Open"]);
});
