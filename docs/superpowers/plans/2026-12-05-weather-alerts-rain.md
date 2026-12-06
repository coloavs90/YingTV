# Weather Alerts and Rain Timing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show National Weather Service alerts and a "Rain at 3:00 PM" start time on the weather cards, an hourly strip and alert list in the forecast screen, and a warning line in ambient mode.

**Architecture:** `weather.js` gains hourly data (same Open-Meteo request), `rainSoon`, `hours` and `untilText`. A new `alerts.js` owns NWS fetching, parsing, ranking, expiry and caching, with a pure `parse` that node can test. `weather.js` renders chips and the forecast alert list; `main.js` renders the ambient line. A Settings switch gates all contact with the NWS.

**Tech Stack:** ES5 browser JS for Tizen Chromium 47, plain CSS, node and Playwright tests.

**Spec:** `docs/superpowers/specs/2026-12-05-weather-alerts-rain-design.md`

## Global Constraints

- ES5 only (no let/const/arrow/class/template strings, no Intl.formatToParts, no CSS grid/gap/variables); `-webkit-` prefixes beside unprefixed properties.
- Text never below 24px; flat colors; the standard focus ring; color is never the only signal (chips carry the event name).
- New host `https://api.weather.gov` only: add to config.xml `<access>` and the CSP `connect-src` in `app/index.html`, and update the network-calls comment there and the README privacy line. No http fallback for it.
- Alerts: `https://api.weather.gov/alerts/active?point=<lat>,<lon>` with lat/lon rounded to 4 places, `Accept: application/geo+json`; refresh every 5 minutes and when the app returns to the foreground; cache key `yingtv.alerts.v1`.
- Rain rule: dry now; next 12 hours in the city's own time zone; first hour with precipitation probability >= 50 and a precipitation weather code; word Rain / Snow / Storms from that hour's code.
- Stale: last successful alerts check more than 20 minutes ago.
- Tiers by the event name's last word: Warning, Watch, anything else = advisory. Chip colors (background / text): warning `#c8323a` / `#ffffff`; watch `#e08a2e` / `#1a1206`; advisory `#f4c27a` / `#1a1206`.
- Weather cache key goes from `yingtv.weather.v2` to `yingtv.weather.v3` in **both** `weather.js` (`CACHE_KEY`) and `settings.js` (`load()`).
- Settings switch **Weather alerts**, default on. Off: the NWS is never contacted, and no chip, status line or ambient line appears.
- With no alerts and no rain coming, the home screen is pixel-identical to today's. Alerts never move or hide cards or change focus order.
- Not an emergency system: no sound, no waking the TV, no takeover.

## Review Focus

1. A city's hours come from its own time zone: rain at "12:00 AM" for a city whose date differs from the TV's shows the right word and time, not the TV's.
2. One city's alerts request fails, returns a non-US 404, or returns malformed JSON: the other cities' chips still show and nothing throws.
3. An alert that ends while the TV is offline leaves the screen at its end minute, using only the clock tick.
4. A warning on a city on page two shows on page one's status line, and not at all when alerts are switched off; focus does not move.
5. It is dry now but the current hour already shows 50%+ rain: the card says "Rain soon", never "at" a time already past.

---

### Task 1: Rain timing on the cards

**Files:** Modify `app/js/weather.js`, `app/js/settings.js` (cache key only), `tools/test-scenes.js`.

**Interfaces — Produces:**
- `YingWeather.rainSoon(city, nowMs) -> { word: 'Rain'|'Snow'|'Storms', at: number /*ms*/, now: boolean } | null`. `now` is true when the qualifying hour has already started.
- `YingWeather.rainText(city, nowMs) -> string | ''`: `"Rain at 3:00 PM"` (12/24-hour per Settings, the hour in the city's own time zone) or `"Rain soon"` when `now`.
- `YingWeather.cityKey(city) -> string` (the existing private function, exported).

- [ ] **Step 1:** Run `curl` against `https://api.open-meteo.com/v1/forecast?latitude=39.76&longitude=-105.22&hourly=temperature_2m,precipitation_probability,weather_code&timezone=auto&forecast_days=5` and confirm `hourly.time` is local `YYYY-MM-DDTHH:00` and the arrays line up. If the sandbox blocks the host, continue and list this as unverified in the final report.
- [ ] **Step 2: Write the failing tests** in `tools/test-scenes.js`, after adding a helper `wxFixture(opts)` that builds one Open-Meteo answer (current, daily, `utc_offset_seconds`, and `hourly` from `opts`) — see the existing `one(...)` helpers near the open-meteo routes. Tests: `rain: dry now, 50% rain at hour +3 -> card reads "Rain at <that hour>"`; `rain: 49% does not trigger`; `rain: already raining -> card condition unchanged`; `rain: current hour 60% and dry now -> "Rain soon"`; `rain: snow code 73 -> "Snow at"`, code 95 -> `"Storms at"`; `rain: 24-hour clock -> "Rain at 15:00"`; `rain: city 3 hours ahead of the TV shows its own local hour`; `rain: no hourly in the answer -> card unchanged`.
- [ ] **Step 3:** Run `ONLY=rain: node tools/test-scenes.js`; expect FAIL.
- [ ] **Step 4: Implement.** In `url()` add `&hourly=temperature_2m,precipitation_probability,weather_code`; bump `CACHE_KEY` and the matching key in `settings.js` to `v3`; implement `rainSoon`/`rainText` per the Global Constraints using the existing `localToEpoch`; in `render()` the card's `.cond` text becomes `rainText(...)` when non-empty (hi/lo untouched). Export the three functions.
- [ ] **Step 5:** Run the whole `node tools/test-scenes.js` and `for f in app/js/*.js; do node --check $f; done`; expect all PASS. Commit.

### Task 2: Hourly strip in the forecast screen

**Files:** Modify `app/js/weather.js`, `app/css/style.css` (near `/* ---------- 5-day forecast ---------- */`), `tools/test-scenes.js`.

**Interfaces — Consumes:** hourly data from Task 1. **Produces:** `YingWeather.hours(city, nowMs, count) -> [{ label: string, temp: number, rain: number|null }]` starting at the current hour in the city's time zone; `temp` already converted by `S.temp`; `label` is `"3 PM"` (12-hour) or `"15:00"` (24-hour).

- [ ] **Step 1: Write the failing tests:** `hours: 12 entries from the current local hour, converted to °F`; `hours: missing data -> []`; `forecast screen shows the strip: 12 columns, text >= 24px, and the panel's bottom edge is within the 1080px stage`; `forecast screen without hourly data shows no strip and no gap`.
- [ ] **Step 2:** Run `ONLY=hours node tools/test-scenes.js` and `ONLY=forecast`; expect FAIL.
- [ ] **Step 3: Implement** `hours` and, in `forecastBody`, an `.fc-hours` row below `.fc-days`: per column the label (muted), temp (`34px` warm), and rain `NN%` in the existing blue (`#7fb8ff`), no rain text when the chance is under 10. If the panel's bottom would pass 1040px, use 8 columns (measure in the test; decide the final count from it).
- [ ] **Step 4:** Full `node tools/test-scenes.js` passes; commit.

### Task 3: Alerts module, setting and hosts

**Files:** Create `app/js/alerts.js`, `tools/test-alerts.js`. Modify `app/js/settings.js`, `app/js/settings-ui.js`, `app/index.html` (script tag after `weather.js`, CSP, comment), `app/config.xml`, `.github/workflows/check.yml`.

**Interfaces — Produces:** `YingSettings.get().alerts` (boolean, default `true`, cleaned with `pick`).
`window.YingAlerts`:
- `parse(geojson, nowMs) -> Alert[]`, `Alert = { id: string, event: string, tier: 'warning'|'watch'|'advisory', severity: 0..4, headline: string, ends: number|null }`, ranked (tier, then severity, then earlier end). Drops features whose `status` is not `Actual`, whose `messageType` is `Cancel`, or whose end (`ends`, else `expires`) is not after `nowMs`. Never throws: anything malformed returns `[]`.
- `tierOf(event: string) -> 'warning'|'watch'|'advisory'`
- `forCity(city, nowMs?) -> Alert[]` (active only; `[]` when the setting is off)
- `topWarning(cities, nowMs?) -> { alert, city, more: number } | null` (highest severity, ties to the earlier city; `more` counts other warnings)
- `lastOk() -> ms`, `stale(nowMs?) -> boolean`, `refresh()`, `refreshIfStale()`, `onUpdate(fn)`, `init()`.
- Load order in `index.html`: `weather.js`, then `alerts.js`; `alerts.js` uses `YingWeather.cityKey` lazily.

- [ ] **Step 1: Write the failing node tests** in `tools/test-alerts.js` (window shim, like `test-calendar.js`): `tierOf` for Tornado Warning / Flash Flood Watch / Heat Advisory / Special Weather Statement; `parse` ranks Warning above Watch above Advisory and higher severity first; drops Cancel, Test-status (`status: 'Test'`), expired, and keeps a feature with no end; `ends` falls back to `expires`; `parse('garbage')`, `parse({})` and a feature missing `properties` return `[]`; `stale` is true 21 minutes after the last success and false at 19.
- [ ] **Step 2:** Run `node tools/test-alerts.js`; expect FAIL (module missing).
- [ ] **Step 3: Implement** `alerts.js`: one XHR per city (timeout 15 s, `Accept` header), per-city results keyed by `YingWeather.cityKey`, a failure for one city keeps that city's previous alerts and does not touch the others, a 404/400 means none for that city; 5-minute timer plus `refreshIfStale` for the foreground; cache `{ ts, byCity }` in `yingtv.alerts.v1`, read at start with expired alerts filtered out; re-fetch when the city list changes or the setting turns on; do nothing and clear the timer when the setting is off or there are no cities. Notify `onUpdate` listeners after each change.
- [ ] **Step 4:** Add `alerts` to `settings.js` DEFAULTS (comment it) and `clean`; add a `choiceRow('Weather alerts', 'alerts', [[true, 'On'], [false, 'Off']], ...)` under Display in `settings-ui.js`, with a one-line note: "US National Weather Service alerts for your cities. Not an emergency system."; add the host to the CSP, the comment, and config.xml (`https` only).
- [ ] **Step 5: Playwright test** (`tools/test-scenes.js`): `alerts off: no request goes to api.weather.gov` (route and count), `alerts on: one request per city with 4-decimal coordinates and the Accept header`, `old settings without "alerts" load as on`, `Reset defaults turns alerts back on`.
- [ ] **Step 6:** Add `node tools/test-alerts.js` to `check.yml`; run both test files and the parse check; commit.

### Task 4: Chips, off-page status line and forecast alert list

**Files:** Modify `app/js/weather.js`, `app/css/style.css`, `tools/test-scenes.js`.

**Interfaces — Consumes:** `YingAlerts.forCity`, `topWarning`, `stale`, `lastOk`, `onUpdate`. **Produces:** `YingWeather.untilText(city, endsMs, nowMs) -> string` (`"until 6:00 PM"`, or `"until Thu 6:00 PM"` when the end is on another day than now, both in the city's own time zone, TV's zone when the offset is unknown).

- [ ] **Step 1: Write the failing tests** (Playwright, fake `api.weather.gov` routes with GeoJSON fixtures): `chip: a Tornado Warning replaces the condition text with a red chip that reads "Tornado Warning"`; `chip: two alerts -> top alert plus "+1"`; `chip: alert beats the rain line`; `chip: the card's size and the other cards' positions are unchanged`; `chip text is >= 24px and a long event name is cut with an ellipsis inside the card`; `status line: warning on city 4 while page one shows -> "Warning in <city>", gone once alerts are off or the alert ends`; `forecast screen: up to three alerts listed above the days with event, headline and "until ..."; a fourth shows "+1 more"`; `forecast screen footer says "Alerts not checked since <time>" only when stale`; `no alerts: weather cards and status line text equal today's` (compare with a run where alerts are off).
- [ ] **Step 2:** Run `ONLY=chip node tools/test-scenes.js` and the others; expect FAIL.
- [ ] **Step 3: Implement.** In `render()`: if `YingAlerts.forCity(city)` is non-empty, `.cond` becomes a `.wx-chip.<tier>` span with the top alert's event and an optional ` +N`; `renderStatus()` shows `"<Event> in <city>"` in the tier's color when a city on another page has any alert (warning preferred; ignore advisory-only? no: any alert, highest tier first); `forecastBody` lists alerts per the spec; `untilText` as above. Re-render on `YingAlerts.onUpdate` and from the existing minute `tick` so expiry works offline.
- [ ] **Step 4:** Full test run; commit.

### Task 5: Ambient warning line

**Files:** Modify `app/index.html` (a `#alert-line` element above `#next-line`), `app/css/style.css` (near `.next-line`), `app/js/main.js`, `tools/test-scenes.js`.

**Interfaces — Consumes:** `YingAlerts.topWarning`, `YingWeather.untilText`.

- [ ] **Step 1: Write the failing tests:** `ambient: a warning shows "Tornado Warning · Austin · until 6:00 PM" above the next-event line, red, and moves with the clock drift`; `ambient: several warnings -> highest severity plus "+1 more"`; `ambient: only advisories and watches -> no line`; `ambient: the line disappears at the alert's end minute with no network`; `the line is not visible outside ambient mode`; `the line fits without being cut at the widest event name`.
- [ ] **Step 2:** Run `ONLY=ambient: node tools/test-scenes.js`; expect FAIL.
- [ ] **Step 3: Implement** `#alert-line` inside `.clock` (so `drift()` moves it with the clock), hidden unless `.ambient` and non-empty, same pattern as `.next-line` (`34px`, 24px minimum); set it in `enterAmbient()` and in the per-minute branch of `tick()` in `main.js`, and on `YingAlerts.onUpdate` while ambient. Call `YingAlerts.init()` and `refreshIfStale()` from the places `YingWeather.init` / `refreshIfStale` are called.
- [ ] **Step 4:** Full test run; commit.

### Task 6: Docs and final check

**Files:** Modify `README.md`, `INSTALL.md` (only if it lists network hosts), `app/index.html` comment (if not done in Task 3).

- [ ] **Step 1:** README feature table: extend the weather row (alerts, rain timing, hourly strip); privacy row names `api.weather.gov`; add one sentence under the weather feature: "Weather alerts come from the US National Weather Service and are not a substitute for NOAA Weather Radio or your phone's emergency alerts." Grep README and INSTALL.md for `Open-Meteo` and update every list of hosts.
- [ ] **Step 2:** Run `for f in app/js/*.js; do node --check "$f"; done`, `node tools/test-calendar.js`, `node tools/test-alerts.js`, `node tools/test-scenes.js`; expect all PASS.
- [ ] **Step 3:** In the final report, say what was not verified (the NWS response shape and CORS, and Open-Meteo's hourly output, if the sandbox blocked them) and that the chip has not been seen on a real TV. Commit.
