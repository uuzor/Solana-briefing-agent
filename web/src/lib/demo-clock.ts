/**
 * The demo workspace lives on one fixed morning, so every screen tells the same
 * story: order #1057 lands at 9:42, the sprint board is due this week, the
 * calendar opens on this week and "2 hours ago" means the same thing everywhere.
 *
 * No timezone offset on purpose: server and browser both read it as their own
 * local 10:30, so formatted dates match during hydration.
 * ponytail: fixed demo date; return `new Date()` here once real data is wired.
 */
export const DEMO_NOW = new Date("2026-09-15T10:30:00");

/**
 * The same moment as an absolute instant: 10:30 in Panelo Studio's home timezone
 * (IST, UTC+05:30). Use it with Intl and an explicit `timeZone` to show another
 * person's local time; it renders identically on any server.
 */
export const DEMO_INSTANT = new Date(Date.UTC(2026, 8, 15, 5, 0));

/** A fresh copy, so callers can mutate dates without moving the demo clock. */
export function demoNow() {
  return new Date(DEMO_NOW);
}
