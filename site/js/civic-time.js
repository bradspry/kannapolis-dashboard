// Turn a real instant into Kannapolis wall-clock fields. The UTC midnight
// number represents a civil date, NOT the instant the day starts in NC.
// Calendar arithmetic on it is independent of both DST and the viewer's zone.
const eastern = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});
export const DAY = 86400000;
export const dateKey = (day) => new Date(day).toISOString().slice(0, 10);
export function kannapolisTime(now = new Date()) {
  const parts = {};
  for (const { type, value } of eastern.formatToParts(now)) if (type !== "literal") parts[type] = +value;
  return { day: Date.UTC(parts.year, parts.month - 1, parts.day), minute: parts.hour * 60 + parts.minute };
}
