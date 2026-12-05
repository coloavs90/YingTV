# Calendar on the home screen: design

## Intent

Show what's coming up (family events, holidays, games) on the TV's home screen, readable from
the couch, with no Google sign-in. Step 1 (already shipped in v1.1.8) proved that a Google
Calendar's secret iCal address can be pasted in through SmartThings and read by the TV.

## Goals

- A tall "Up next" panel on the left of the home screen, where the first app tile is today,
  listing the next events from every calendar (more than three: about six fit).
- Selecting the panel opens the next 7 days, grouped by day.
- Ambient mode shows the next event under the big clock.
- Add a calendar from three sources: a pasted iCal address (step 1), a holiday calendar from a
  list, or a sports team picked by league, then team.
- Works offline: the last events read are kept and shown until the next read succeeds.

## Non-goals

- Creating or editing events; reminders or alerts; event details beyond time, title, and for
  games the TV channel.
- Signing in to Google.

## Anti-goals

- A wrong time is worse than no event: time zones and repeating events must be right.
- No crashes or blank home screen when a calendar fails, is huge, or is malformed.
- The home screen with no calendars looks exactly as it does now.

## Constraints

- Tizen Chromium 47: ES5 only, no CSS grid, no Intl formatToParts. Fixed 1920x1080 stage.
- Design system in style.css: nothing below 24px, flat surfaces, the standard focus ring.
- Calendar addresses are secrets: never shown in full on screen.
- New hosts must be listed in config.xml `<access>` and the page's CSP connect-src.

## Sources (verified 2026-12-05)

- **Google iCal** (private and holidays): `https://calendar.google.com/calendar/ical/<id>/…/basic.ics`.
  Holiday calendars work (`en.usa#holiday@group.v.calendar.google.com`: 317 events).
- **Google sports calendars do not work**: their public iCal is always empty (even a made-up
  team ID returns a named, empty calendar). Not used.
- **Sports from ESPN**: `site.api.espn.com/apis/site/v2/sports/<sport>/<league>/teams` (team
  lists, CORS open) and `…/teams/<id>/schedule` (games with UTC time, `timeValid` for TBD
  times, home/away teams, TV channel). Unofficial and undocumented: it can change without
  notice, so failures must be quiet. College teams share one ID across sports; conferences
  come from `basketball/mens-college-basketball/groups` (football's groups are truncated).

## Approaches considered

1. Read iCal and ESPN directly on the TV (chosen): no server, nothing to maintain.
2. A small Google Apps Script per user returning JSON: simpler on the TV, but per-person
   setup in Google and no sports.
3. Full Google sign-in: needs a server and Google's app review. Ruled out.

For sports: ESPN (chosen by the user, risk accepted) over official team ECAL feeds (email
sign-up, no picker) or leaving sports out.

## Design

**Home layout.** With at least one calendar, the left column (x 120–600, under the date) holds
the "Up next" panel, about y 310–830. The app tiles move into the area on the right (about
1160px wide): 1–3 tiles in one row, 4–8 in two rows, 9–12 in three rows of four. With no
calendars, the layout is unchanged.

**Up next panel.** A focusable card: "Up next" heading, then up to ~6 events, each with a
colored dot (one color per calendar), a day ("Today", "Tomorrow", "Sunday", "Dec 24"), a time
("2:30 PM", "All day", or "TBD" for games without a set time) and the title. Games read
"Broncos at Jets · CBS". Events already over drop off; an event happening now stays until it
ends. Empty state: "Nothing in the next 2 weeks". Left from the first tile reaches it; OK
opens the 7-day view.

**7-day view.** An overlay listing today and the next 6 days, each day a heading with its
events (or "Nothing planned"). Scrolls with Up/Down.

**Ambient mode.** One line under the clock: "Next: Dentist · today 2:30 PM", when an event
starts within the next 24 hours.

**Settings → Calendar.** Each calendar is a row: color dot, name (the calendar's own name, the
team, or the holiday list), Remove. Under the list: "+ Add your Google Calendar" (the step 1
address screen) and "+ Add holidays or a team", which opens a picker: Holidays · NFL · MLB ·
NBA · NHL · WNBA · MLS · College. Holidays lists US, Christian, Jewish, Muslim, Hindu and a
few countries (each address verified). A league lists its teams with logos; College lists
conferences, then schools, then "Football" / "Men's basketball". Up to 8 calendars in all.

**Reading.** Calendars are re-read every 15 minutes (sports every 6 hours) and when YingTV
comes back from another app. Each calendar's events for the next 30 days are kept in
localStorage, so a failed read shows the last good list. An iCal reader written for this
app handles: DATE and DATE-TIME values (UTC, floating, TZID resolved from the file's own
VTIMEZONE rules), RRULE (DAILY/WEEKLY/MONTHLY/YEARLY with INTERVAL, COUNT, UNTIL, BYDAY
including ordinals, BYMONTHDAY, BYMONTH, BYSETPOS for single values), EXDATE, RECURRENCE-ID
overrides, cancelled events, multi-day events and folded lines.

## Left to the builder

Exact pixel sizes, colors for the calendar dots (8, readable on #172131), the copy of empty
and error states, how many events fit, and the logo fallback when one doesn't load.
