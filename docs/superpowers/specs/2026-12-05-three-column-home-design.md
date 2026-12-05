# Home screen: three columns

## Intent

Rearrange the home screen into three columns: the clock with the weather stacked under it on
the left, the app tiles in the middle, and the calendar on the right. Along with it: up to six
weather cities (three on screen at a time, a second page for the rest), and a default of six
app tiles in a 2 × 3 grid.

The owner described the layout they want; they didn't give a reason beyond it, and the
decisions below are theirs unless marked as a call.

## Goals

- Three columns on the 1920 × 1080 canvas, inside today's margins (72px top, 120px sides,
  80px bottom, so content spans x 120–1800, y 72–1000):
  - **Left (~470px):** the clock, date and holiday countdown as today, then the weather cards
    stacked vertically, three at a time.
  - **Middle (~650px):** app tiles in a 2-column × 3-row grid, with Scenes and Settings
    underneath.
  - **Right (~480px):** the calendar panel, running the full height of the content area.
- **Weather:** up to 6 cities (today 3). The left column shows 3 at a time. With more than 3,
  cities 4–6 are a second page. **Down from the third city flips to page 2; Up from the
  fourth flips back** (owner's choice: no automatic paging). Two dots show which page is
  showing. The first city still sets sunrise and sunset for the sky.
- **Apps:** 2 columns × 3 rows. More than 6 apps (up to the existing 12) go on a second page,
  reached the same way: Down from the bottom row goes to apps 7–12 if there are any,
  otherwise to Scenes and Settings; Up from page 2's top row goes back. Dots as for the
  weather. Fewer than 6 apps: the grid stays 2 columns and the empty spots stay blank.
- **Default apps:** a new install starts with 6 tiles: YouTube, YouTube TV and Jellyfin (the
  built-in tiles), plus the 3 most popular apps actually installed on that TV (ranked by the
  existing `POPULAR` list in launcher.js, e.g. Netflix, Prime Video, Disney+), filled in once
  on first launch with the TV's own icons. People already using YingTV keep their tiles as
  they are.
- **Calendar placeholder:** until a calendar is added, the right column shows a placeholder
  card where the calendar goes, saying that calendars (your Google Calendar, holidays, teams)
  can be added in Settings. **OK on it opens Settings at the Calendars section.** Once a
  calendar is added, the real panel replaces it. So the layout is always three columns.

## Non-goals

- Automatic paging of the weather or apps (owner decided against it).
- Keeping today's layout as an option in Settings.
- Scrolling lists of cities or apps instead of pages.
- Changing the weather data, the 5-day forecast overlay, the calendar's contents, scenes,
  ambient mode's look, or the Settings screen beyond the city limit and its note.

## Anti-goals (a failure even if it technically works)

- Text below 24px anywhere (the TV-readability floor the app already holds to), or a city
  name or app name cut off where today's layout shows it whole.
- Anything overlapping or running past its column or the screen's safe margins.
- The remote doing something unexpected: focus vanishing onto a hidden page, a key that
  does nothing where there's an obvious place to go, or Back doing anything but return to
  the first app.
- Dead tiles from the default list: an app tile for something not installed.
- Existing users' tiles or cities changed by the update.

## Constraints

- Tizen 3.0 / Chromium 47 and up: flexbox (with `-webkit-` prefixes), no CSS grid, no CSS
  variables, no flex `gap`.
- Remote navigation goes through YingNav (`nav-row` / `nav-item`, rows walked in DOM order
  unless the row is marked `.by-x`). Hidden items (`offsetParent === null`) are already
  skipped, so a hidden page is unreachable without special handling.
- Settings are validated in `settings.js` `clean()`; old saved data must load unchanged.
- The installed-app list only exists on a TV (`tizen.application.getAppsInfo`); the browser
  preview has none.

## Approaches

1. **Rebuild the home layout in place as three flex columns, pages as show/hide**
   (chosen). All cards and tiles exist in the DOM; only the current page is visible, so
   YingNav only ever moves within what's on screen. Replaces today's layout code and its
   size classes.
2. Keep today's layout as a Settings choice ("Classic / Columns"). Ruled out: doubles the
   layouts to maintain and test, and nobody asked for it.
3. Scroll the weather and app columns instead of paging. Ruled out: the owner described
   pages, and half-visible cards scrolling on a TV read worse.

CSS grid would make the columns simpler but isn't available on the oldest supported TVs.

## The design

### Layout (sizes are targets; the builder may adjust a few px to fit)

```
x: 120          590 630                  1280 1320          1800
   ┌──────────────┐ ┌──────────────────────┐ ┌──────────────┐  y 72
   │ 12:43 PM     │ │ [app 1]    [app 2]   │ │ Up next      │
   │ Sat, Dec 5   │ │                      │ │ Thu 10       │
   │ Christmas…   │ │ [app 3]    [app 4]   │ │   Dentist    │
   ├──────────────┤ │                      │ │ …            │
   │ city 1       │ │ [app 5]    [app 6]   │ │              │
   │ city 2       │ │          ● ○         │ │              │
   │ city 3       │ │ [Scenes]  [Settings] │ │              │
   │   ● ○  status│ │                      │ │              │
   └──────────────┘ └──────────────────────┘ └──────────────┘  y 1000
```

- **Left column, 470 wide.** The clock block as today (about y 72–310). Weather cards below,
  470 × ~196 each with ~20px between, and a footer line with the page dots and the existing
  weather status ("Updated 3:40 PM", "No connection…", "OK · 5-day forecast" while a card is
  focused). Cards get wider than today's 370, so city names have more room.
- **Middle column, 650 wide.** Tiles about 311 × 263 (two across with a 28px gap, three rows
  with 24px gaps), then the Scenes and Settings buttons in a row at the bottom, ending at
  y 1000. App page dots between the grid and the buttons when there are more than 6 apps.
- **Right column, 480 wide, y 72–1000.** The calendar panel at full height, or the
  placeholder card the same size. The panel's existing fit() keeps whatever events fit, so
  the cap on events (`PANEL_MAX`, today 10) should rise to cover the taller panel.

### Remote

- Start, and Back: the first app on page 1.
- Within a column: Up/Down move between cards or rows; within the app grid, Left/Right too.
- Weather: Down from the third city → page 2, city 4 (if there are more than 3 cities).
  Up from city 4 → page 1, city 3.
- Apps: Down from the bottom row → page 2's top row if it exists, else the button row.
  Up from page 2's top row → page 1's bottom row. Up from the button row → the bottom row of
  the page showing.
- Between columns: Right from a weather card → the app tile nearest its height on the
  left column of the grid; Left from the grid's left column → the weather card last
  focused (or the first visible one); Right from the grid's right column → the calendar
  (or placeholder); Left from the calendar → the app tile last focused there (or the first).
  Buttons: Left from Scenes → the weather; Right from Settings → the calendar.
- OK on a weather card opens the 5-day forecast, OK on the calendar opens the 7-day view (as
  today); OK on the placeholder opens Settings at Calendars.

### Settings and data

- `MAX_CITIES` 3 → 6; the Weather cities note in Settings says up to 6, and that the first
  three show first. Weather is already fetched for all cities in one request.
- Default tiles: the defaults stay the three built-in tiles plus a one-time flag (e.g.
  `tilesFilled: false`). On a TV, once the installed apps are listed, if the flag is false,
  add up to 3 popular installed apps that aren't already tiles, then set it true. Saved
  settings from before this change load as already filled, so existing tiles never change.
- **Existing users who never changed a setting** (call, from the builder check): settings are
  only saved once something is changed, so such a TV looks like a new install. The weather
  cache YingTV saves on every run marks earlier use: if it's there and no settings are saved,
  the TV counts as already filled and keeps its tiles. Only a true first launch gets the fill.
- **Open question for the owner:** whether YouTube TV and Jellyfin stay default tiles on a
  TV where they aren't installed (today's behavior) or only installed built-ins are used and
  the rest of the 6 come from popular installed apps (no dead tiles). The default-tiles
  description above assumes the former until answered.
- Reset all settings: back to the three built-ins with the flag false, so the fill runs
  again.

### Ambient mode

Unchanged in behavior: the weather, tiles and calendar fade out and the clock is centered
and drifts. The clock now sits in the left column, so its starting position changes, but
ambient mode already moves it to the center.

## Left to the builder

- Exact pixel sizes, font sizes of the stacked weather cards (≥ 24px), and the dots' look.
- Where the weather status line sits relative to the dots, as long as both stay readable.
- What the browser preview does for the 3 extra default apps (it can't list installed
  apps): leaving them out there is acceptable.
- The placeholder's wording and look, within the rule that it says calendars can be added
  in Settings and that OK opens Settings there.
- Rewriting the home layout tests in `tools/test-scenes.js` for the new layout, plus new
  checks for both pages, the remote map above, the default fill (fresh install vs existing
  settings), the 6-city limit and the placeholder.
- README / INSTALL updates for 6 cities, the layout and the default apps.
