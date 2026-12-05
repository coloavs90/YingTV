# Live scores and seasonal touches: design

## Intent
Make the TV feel alive on game nights and through the year: your teams' scores update on
their calendar cards while they play, and the landscape and clock mark the seasons and big
holidays. Approved by the user 2026-12-05 ("Sounds good").

## 1. Live scores
- During a game, its card reads **Kings 80 · Nuggets 88** with **3rd Qtr 5:12 · ALT** under it.
  The 7-day view shows the same; the ambient line reads **Now: Kings 80 · Nuggets 88 · 3rd Qtr 5:12**.
- Afterwards the card keeps the final score (**Final**, or ESPN's "Final/OT") until midnight.
- A game still in progress stays on screen past its usual 3 hours (overtime, extra innings).
- Source: ESPN's per-game summary (`…/<sport>/<league>/summary?event=<id>`: header.competitions[0]
  status.type.state pre/in/post, shortDetail, competitors[].score), about 43 KB compressed.
  Asked about once a minute, only for your games between their start and ESPN saying they're
  over (at most 8 h), only while YingTV is on screen. Scores already in the team schedule
  (games that finished before YingTV looked) are shown too.
- Approaches considered: the league scoreboard (one request per league, but 440-590 KB for
  college and capped at 25 college football games; no date ranges, so late West Coast games
  can fall on the wrong day) — rejected; the per-team schedule (~1 MB raw per refresh) — too
  heavy to poll.

## 5. Seasonal touches (Settings → Seasonal touches: On / Off, on by default)
- **Snowcaps** on the far ridge from December 1 to March 15: a flat snow shape over the peaks,
  colored with the time of day like the existing snow line.
- **Fireworks** on July 4 (sunset to midnight) and New Year's Eve (sunset to 1 AM Jan 1): a
  quiet burst every few seconds in the upper sky. Flat colors, transform/opacity animation
  only; none under a scene or while YingTV is hidden. Sunset from the first weather city;
  without weather, 8:30 PM in July and 5 PM in December.
- **Countdown** under the date within 30 days of: New Year's Day, Valentine's Day, Easter, the
  4th of July, Halloween, Thanksgiving, Christmas — "Christmas in 20 days", "Christmas is
  tomorrow", and on the day a greeting ("Merry Christmas", "Happy Thanksgiving"…). Dates are
  built in (Easter and Thanksgiving computed), so no holiday calendar is needed.

## Constraints
ES5 / Chromium 47, flat colors, text ≥ 24px, no new hosts (scores use site.api.espn.com).
With seasonal touches off, the screen is as before.
