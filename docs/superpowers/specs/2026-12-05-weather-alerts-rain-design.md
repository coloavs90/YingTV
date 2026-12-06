# Weather alerts and rain timing: design

## Intent

The weather cards say what it is like now and the 5-day forecast says what the week looks
like, but nothing says "a storm is about to hit" or "it starts raining in two hours". This
adds both: severe-weather alerts for each city, and a plain-words rain/snow start time. The
TV is on all day in a shared room, so these are things the household would want to notice at
a glance, without opening anything.

## Goals

- A city under an active National Weather Service alert shows a colored chip on its weather
  card (the most serious alert, plus a count if there are more).
- Selecting the card opens the forecast screen, which lists that city's active alerts at the
  top: event name, headline, and when it ends.
- Warning-level alerts (the most serious tier: tornado, flash flood, severe thunderstorm,
  winter storm warnings and so on) also show as one line under the clock in ambient mode, so
  dimming the home screen never hides one.
- When rain, snow or storms are likely within the next 12 hours, the card's condition line
  reads "Rain at 3:00 PM" (or "Snow at...", "Storms at...") instead of the current condition.
- The forecast screen gets an hourly strip for the next 12 hours: time, temperature, chance
  of precipitation.
- If a city on the second page of cities (4 to 6) has an alert, the first page says so.
- Everything degrades quietly: no alerts feed, no hourly data, or no network means the home
  screen looks exactly as it does today.

## Non-goals

- Not an emergency system. No sound, no waking the TV, no covering a movie. The README says
  so and points to NOAA Weather Radio and phone emergency alerts.
- No full alert text on the TV (the long NWS description is a wall of text from the couch).
- No alerts outside the US. A city the NWS does not cover just shows none.
- No "rain stops at..." line, no radar, no minute-by-minute nowcast.
- No full-screen takeover for severe alerts (considered, see Approaches; a possible later add).

## Anti-goals

- A false sense of safety is worse than no feature: if the alerts feed has not been checked
  successfully for a while, the forecast screen says so rather than implying "no alerts".
- An expired alert must not stay on screen because the feed is unreachable.
- The home screen with no alerts and no rain coming looks and behaves exactly as it does now.
  Alerts never move or hide the cards, and never shift the focus order.

## Constraints

- Tizen Chromium 47: ES5 only, no CSS grid, no Intl formatToParts. Fixed 1920x1080 stage.
- Design system in style.css: nothing below 24px, flat surfaces, the standard focus ring.
  Color is never the only signal: every chip carries the event's name.
- A new network host, `https://api.weather.gov`, must be listed in config.xml `<access>` and
  the page's CSP `connect-src`, and the privacy lines in `index.html` and the README updated.
  Only each city's coordinates are sent, as with Open-Meteo.
- Cities hold more decimals than the NWS accepts for a point; round to 4 places.
- Ambient mode already drifts the clock to avoid burn-in; the alert line has to drift with it.

## Sources

- **Rain timing**: the same Open-Meteo request the cards already use, with `hourly`
  temperature, precipitation probability and weather code added. No new host.
- **Alerts**: `https://api.weather.gov/alerts/active?point=<lat>,<lon>`, one call per city
  (at most 6), `Accept: application/geo+json`. Free, no key. Each feature's `properties`
  carries `event`, `severity`, `headline`, `onset`, `ends` and `expires`, `status` and
  `messageType`.
- **Not yet verified.** This design was written from the NWS API's documented shape; the
  sandbox it was written in could not reach `api.weather.gov` or Open-Meteo. The first build
  step is to call both from a real connection and confirm: the field names above, that the
  API answers browsers with CORS headers, how it answers a point outside US coverage, and
  that `forecast_hours` or a client-side slice of `hourly` yields the next 12 hours from now.

## Approaches considered

1. **On the cards and in the forecast screen (chosen)**: a chip and a rain line on the card,
   detail in the forecast screen, plus the ambient line for warnings. No home layout change.
2. A banner row above the cards: more visible, but it takes space from three already-full
   cards and would push the third city to page two.
3. A full-screen takeover for serious alerts: loud, can interrupt a movie, and needs rules
   for dismissing. A possible follow-up on top of 1.

## Design

### Rain and snow timing

- Add hourly temperature, precipitation probability and weather code to the Open-Meteo
  request and the weather cache. Bump the cache key (`weather.js` and `settings.js` check it
  together, per the comment in `weather.js`).
- "Coming soon" rule (my call): only when it is dry now. Take the next 12 hours in the city's
  own time zone; the first hour with precipitation probability of 50% or more and a
  precipitation weather code is the start. The word follows that hour's code: Rain, Snow, or
  Storms. If it is already precipitating, or nothing qualifies, the card is unchanged.
- The card's condition text becomes e.g. "Rain at 3:00 PM", formatted with the 12/24-hour
  setting. The high/low stays. It must fit the 470px card at 24px or more; shorten the time
  ("3 PM") if it does not.
- The forecast screen gets an hourly strip below the five days: 12 columns, each hour,
  temperature, and chance of precipitation in the existing blue. If the panel does not fit
  1080px with the strip, show 8 hours.

### Alerts

- A new module (`alerts.js`) owns fetching, caching and ranking; `weather.js` asks it which
  alerts a city has and renders them.
- Fetch every 5 minutes while the app is in the foreground, separately from the 30-minute
  weather refresh, and again when the app returns to the foreground. One request per city;
  results keyed like the weather data. A failure for one city never affects the others.
- Ignore alerts whose `status` is not Actual or whose `messageType` is Cancel, and any whose
  end time has passed. Re-check expiry each minute from the clock tick, so an alert leaves
  the screen on time even with no network.
- Tier by the event name's last word: **Warning** (red), **Watch** (orange), anything else
  (Advisory, Statement, Outlook and so on; yellow). Within a tier, higher `severity` first.
  The card shows the top alert's event name in its tier's color; if there are more, a
  "+2" follows.
- The forecast screen lists up to three alerts above the five days: event name, headline (two
  lines at most), and "Until Thu 6:00 PM". Anything beyond three is a "+N more" line.
- If a city on the other page of cities has an alert, the status line under the cards (where
  "Updated 3:05 PM" is) reads "Warning in Denver" in the tier's color until you page over.
- Ambient mode: any Warning-tier alert in any city adds one line above the next-event line
  under the clock: "Tornado Warning · Austin · until 6:00 PM", red. It follows the clock's
  drift and clears when the alert ends. With several, show the highest severity (ties: the
  earlier city in the list) and add "+N more" (my call).
- Cache the last good alerts in localStorage (a new key). On start, show cached alerts that
  have not yet ended.
- If the last successful alerts check is more than 20 minutes old, the forecast screen's
  footer adds "Alerts not checked since 3:05 PM". The home cards show nothing extra.
- A Settings switch, **Weather alerts**, on by default. Off means the NWS is never contacted
  and no chips, status line or ambient line appear. It goes through the existing validated
  settings store.
- No http fallback for the NWS: the older TVs that need it for Open-Meteo simply do not get
  alerts. Rain timing still works for them (my call).

## Left to the builder

- Exact chip, status-line and ambient-line styling within the design system.
- Whether `hourly` is sliced client-side or limited with `forecast_hours`, once the real
  response is seen.
- The Settings switch's place and wording in `settings-ui.js`.
- Tests: follow how the existing tests fake the weather and calendar feeds, with fake NWS
  responses (warning, watch, none, expired, cancelled, failure, non-US 404).
- Updating the README feature table, privacy line, screenshots and INSTALL.md host list.
