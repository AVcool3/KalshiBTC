/**
 * =============================================================================
 * Rest-day calendar
 * =============================================================================
 * Decides whether a given UTC date is a "rest day": a day on which the scheduled
 * workflows and the daily lab routine make no commits.
 *
 * The pattern: work stretches of 2 or 3 days, each followed by one rest day.
 * The stretch lengths are fixed by a tiny hash of the block number, so the
 * pattern looks irregular but is the same every time it is asked (no random
 * state to store, and every workflow agrees on which days are off).
 *
 *   node scripts/off-day.js              -> prints "true" if today (UTC) is a rest day
 *   node scripts/off-day.js 2026-12-12   -> same for a given date
 *   node scripts/off-day.js --upcoming   -> lists the next 21 days
 *
 * HOW TO CHANGE THINGS:
 *   - ANCHOR: the first day of the first block (nothing before it is a rest day)
 *   - ON_DAYS: the possible lengths of a working stretch (before the rest day)
 *   - Change the hash line to reshuffle the pattern.
 * =============================================================================
 */

const ANCHOR = "2026-12-09";   // first day of block 0 (UTC)
const ON_DAYS = [2, 3];        // a working stretch is 2 or 3 days, then 1 rest day

const DAY_MS = 86400000;
const dayNumber = (iso) => Math.floor(Date.parse(iso + "T00:00:00Z") / DAY_MS);

/** Length (working days + 1 rest day) of block number k. */
function blockLength(k) {
  const h = (Math.imul(k + 1, 2654435761) >>> 16) & 0xffff; // cheap deterministic hash of the block number
  return ON_DAYS[h % ON_DAYS.length] + 1;
}

/** True if the UTC date `iso` (YYYY-MM-DD) is a rest day. */
function isOffDay(iso) {
  let offset = dayNumber(iso) - dayNumber(ANCHOR);
  if (offset < 0) return false;
  for (let k = 0; ; k++) {
    const len = blockLength(k);
    if (offset < len) return offset === len - 1; // the last day of the block rests
    offset -= len;
  }
}

module.exports = { isOffDay };

if (require.main === module) {
  const arg = process.argv[2];
  if (arg === "--upcoming") {
    const start = dayNumber(new Date().toISOString().slice(0, 10));
    for (let i = 0; i < 21; i++) {
      const d = new Date((start + i) * DAY_MS).toISOString().slice(0, 10);
      console.log(d, isOffDay(d) ? "rest" : "work");
    }
  } else {
    const iso = arg || new Date().toISOString().slice(0, 10);
    console.log(isOffDay(iso) ? "true" : "false");
  }
}
