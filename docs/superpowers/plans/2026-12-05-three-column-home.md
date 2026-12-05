# Three-column home screen Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rearrange YingTV's home screen into three columns (clock + stacked weather, a 2 × 3 app grid, the calendar), with up to 6 cities and 12 apps on two pages each, a calendar placeholder, and 6 default apps chosen from what's installed.

**Architecture:** Plain flexbox columns in `index.html`/`style.css`. A new `app/js/home.js` owns the app grid (render, pages, label fitting) and the home screen's remote map, because YingNav's row model (rows in DOM order) can't express three columns. `main.js` delegates to it. Weather paging lives in `weather.js`, the placeholder in `agenda.js`, the default-app fill in `launcher.js`, the new settings in `settings.js`.

**Tech Stack:** ES5 JavaScript and CSS for Tizen 3.0+ (Chromium 47), Playwright tests in `tools/test-scenes.js`.

**Spec:** `docs/superpowers/specs/2026-12-05-three-column-home-design.md`

## Global Constraints

- Chromium 47: no CSS grid, no CSS variables, no flex `gap`; `-webkit-` prefixed flex and transforms alongside the standard ones; ES5 only (no `let`, `const`, arrow functions, template strings).
- No text below 24px.
- Content area: x 120–1800, y 72–1000 on the 1920 × 1080 canvas.
- Columns: left 470 wide (x 120–590), middle 650 (x 630–1280), right 480 (x 1320–1800).
- Weather: up to 6 cities, 3 per page. Apps: up to 12, 6 per page (2 columns × 3 rows).
- Down from the third city flips to page 2; Up from the fourth flips back. No automatic paging.
- Default tiles: installed apps only (built-ins YouTube, YouTube TV, Jellyfin in that order if installed, then popular installed apps by `POPULAR` rank), up to 6. Existing users' tiles never change.
- Every check in `node tools/test-scenes.js` and `node tools/test-calendar.js` passes at the end of each task.

## Review Focus

1. **A city or tile on the hidden page never takes focus**, including after Settings changes re-render the cards (e.g. removing city 4 while page 2 shows): focus lands on a visible item and the page resets if it would be empty. Test in Task 3 and Task 4.
2. **Removing apps or cities so page 2 empties** while it's showing: page drops back to 1. Test in Task 4.
3. **Long city and app names** in the narrower columns aren't cut where they fit today: city names get 470px cards (wider than now); app labels keep `fitLabels()`. Test in Task 3.
4. **A fresh install on a TV with none of the built-ins and no popular apps** gets no tiles but the "Add an app" tile, not an empty grid. Test in Task 2.
5. **Placeholder → real calendar**: adding the first calendar swaps the placeholder for the panel with focus kept on it (same `data-nav-id="agenda"`). Test in Task 3.

---

### Task 1: Settings — 6 cities and the one-time default-tiles flag

**Files:**
- Modify: `app/js/settings.js` (DEFAULTS, `MAX_CITIES`, `clean()`, `load()`)
- Modify: `app/js/settings-ui.js` (Weather cities note)
- Test: `tools/test-scenes.js`

**Interfaces:**
- Produces: `YingSettings.MAX_CITIES === 6`; `YingSettings.get().tilesFilled` (boolean). `DEFAULTS.tilesFilled = false`.

- [ ] **Step 1: Write the failing tests**

```js
check('settings: up to 6 cities', async (page) => {
  const n = await page.evaluate(() => { YingSettings.change((s) => { s.cities = Array.from({ length: 8 }, (_, i) => ({ name: 'C' + i, lat: i, lon: i })); }); return YingSettings.get().cities.length; });
  if (n !== 6 || await page.evaluate(() => YingSettings.MAX_CITIES) !== 6) throw new Error(n);
});
check('settings: default-tiles flag — fresh install false, saved settings or earlier weather true, reset false', async (page) => {
  // fresh (no settings, no weather cache) -> false; saved settings without the key -> true;
  // no settings but 'yingtv.weather.v2' present -> true; after YingSettings.reset() -> false.
});
```

The second test loads the page three times with `addInitScript` setting localStorage (`{}`; `{"units":"C"}`; only `yingtv.weather.v2`), asserting `YingSettings.get().tilesFilled` is `false`, `true`, `true`, then `reset()` → `false`.

- [ ] **Step 2: Run** `ONLY=settings: node tools/test-scenes.js` — expect both FAIL.
- [ ] **Step 3: Implement.** `MAX_CITIES = 6`. `DEFAULTS.tilesFilled = false`. In `clean()`: `tilesFilled: s.tilesFilled !== false`. In `load()`, when nothing is saved: start from `clone(DEFAULTS)` and set `tilesFilled = true` if `localStorage.getItem('yingtv.weather.v2')` exists. Weather cities note: `'Up to ' + S.MAX_CITIES + '. The first three show on the home screen; press Down on the third for the rest. The top city sets sunrise and sunset for the sky.'`
- [ ] **Step 4: Run** all checks — PASS (fix the existing `old settings load` expectations only if they assert a city limit of 3).
- [ ] **Step 5: Commit** `Settings: up to 6 cities; one-time default-tiles flag`.

### Task 2: Default tiles from installed apps

**Files:**
- Modify: `app/js/launcher.js`
- Test: `tools/test-scenes.js`

**Interfaces:**
- Consumes: `YingSettings.get().tilesFilled`, `YingSettings.change`.
- Produces: `YingLauncher.defaultTiles(apps) -> [{key} | {id, name, icon}]` where `apps` is `listApps`' list (`{id, name, icon, builtin, popular}`); max 6.

- [ ] **Step 1: Write the failing tests**

```js
check('defaults: installed built-ins first, then popular installed apps, 6 at most', async (page) => {
  const r = await page.evaluate(() => YingLauncher.defaultTiles([
    { id: 'n', name: 'Netflix', builtin: null, popular: 1 }, { id: 'j', name: 'Jellyfin', builtin: 'jellyfin', popular: 11 },
    { id: 'y', name: 'YouTube', builtin: 'youtube', popular: 0 }, { id: 'g', name: 'Gallery', builtin: null, popular: -1 },
    { id: 'p', name: 'Prime Video', builtin: null, popular: 2 }, { id: 'd', name: 'Disney+', builtin: null, popular: 3 },
    { id: 'h', name: 'Hulu', builtin: null, popular: 4 }, { id: 'm', name: 'Max', builtin: null, popular: 5 }
  ]).map((t) => t.key || t.name).join());
  if (r !== 'youtube,jellyfin,Netflix,Prime Video,Disney+,Hulu') throw new Error(r);
});
check('defaults: a fresh install on a TV fills its tiles once; existing settings are left alone', async (page) => {
  // stub window.tizen.application (getAppsInfo -> YouTube, Netflix, Gallery; getCurrentApplication; launch)
  // fresh localStorage -> tiles become [youtube, Netflix], tilesFilled true
  // saved {"tiles":[{"key":"jellyfin"}]} -> tiles unchanged
  // getAppsInfo failing -> tiles unchanged, tilesFilled still false
  // a TV with only Gallery -> tiles [] and the home grid shows the "Add an app" tile
});
```

- [ ] **Step 2: Run** `ONLY=defaults: node tools/test-scenes.js` — FAIL.
- [ ] **Step 3: Implement** `defaultTiles(apps)`: built-ins in the order `['youtube','youtubetv','jellyfin']` that appear as some app's `builtin` → `{ key }`; then apps with `popular >= 0` and no `builtin`, by `popular` ascending → `{ id, name, icon }`; first 6. Then `fillDefaults()`: on the TV only, when `!S.get().tilesFilled`, call `listApps(function (list, failed) { if (failed) return; S.change(function (s) { s.tiles = defaultTiles(list); s.tilesFilled = true; }); })`. Call it from `init` after the first scan.
- [ ] **Step 4: Run** all checks — PASS.
- [ ] **Step 5: Commit** `Default tiles: installed built-ins, then popular installed apps, once`.

### Task 3: Three-column layout, weather pages, calendar placeholder

**Files:**
- Modify: `app/index.html` (structure, script tag for `home.js`)
- Modify: `app/css/style.css` (columns; remove the `size-l`, `two-rows`, `cols-*`, `with-cal`, `cal-rows-*`, `cal-cols-*` rules)
- Create: `app/js/home.js` (move `renderTiles`, `fitLabels`, `firstTile` out of `main.js`; add pages)
- Modify: `app/js/main.js`, `app/js/weather.js`, `app/js/agenda.js`, `app/js/settings-ui.js`
- Test: `tools/test-scenes.js` (replace `OLD_LAYOUT` and the `home:` layout checks at lines ~656–795 and ~1551)

**Interfaces:**
- Produces in `home.js`: `window.YingHome = { init(appsRowEl), render(), firstTile(), appPage(), setAppPage(n), key(cur, code) /* Task 4 */ }`. `render()` lays tiles 2 per `div.row.nav-row`, rows 4–6 get class `page2`, and hides the page not showing (`.off` = `display:none`). Empty list → the existing "Add an app" tile.
- Produces in `weather.js`: `YingWeather.page()`, `YingWeather.setPage(n)` (0 or 1; clamps to a page that has cities), `PAGE_SIZE = 3`. Each card sits in its own `div.nav-row`; cards off the current page get `.off`. A dots element `#weather-dots` (`● ○`) shows only with more than 3 cities.
- Produces in `agenda.js`: with no calendars, `renderPanel()` renders `button.tile.agenda-card.placeholder.nav-item[data-nav-id="agenda"]` whose `yingSelect` calls `YingSettingsUI.open('add-cal')`.
- Produces in `settings-ui.js`: `YingSettingsUI.open(navId?)` focuses that item when given (`N.openOverlay(ov, { scroller, initial })`).

Markup:

```html
<div id="ui">
  <div class="col-left">
    <div class="clock">…unchanged…</div>
    <section class="weather">
      <div id="weather-cards" class="weather-cards"></div>
      <div class="weather-foot"><span id="weather-dots" class="dots"></span><span id="weather-status" class="weather-status"></span><span class="weather-hint">OK · 5-day forecast</span></div>
    </section>
  </div>
  <main class="col-mid">
    <div id="apps-row" class="apps"></div>
    <div id="apps-dots" class="dots"></div>
    <div class="settings-row nav-row by-x">…Scenes, Settings buttons (Scenes first in the DOM)…</div>
  </main>
  <div id="agenda" class="agenda col-right"></div>
</div>
```

- [ ] **Step 1: Write the failing tests** (replacing the old `home:` layout checks)

```js
const box = (page, sel) => page.evaluate((s) => [].map.call(document.querySelectorAll(s), (e) => { const r = e.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), shown: e.offsetParent !== null }; }), sel);
check('home: three columns — clock and weather left, apps middle, calendar right', async (page) => {
  // 6 tiles, 3 cities, one calendar; focus parked on #settings-btn (wait 300ms).
  // every .wx: l>=120, r<=590; .agenda-card: l>=1315, r<=1805, t<=80, b>=995;
  // tiles: 6 shown, l>=625, r<=1285, two distinct lefts, three distinct tops, none overlapping;
  // #scenes-btn and #settings-btn: t>=920, b<=1005, inside x 630–1280.
});
check('home: with no calendar a placeholder holds the right column; OK opens Settings at Calendars', async (page) => {
  // .agenda-card.placeholder shown at the calendar's box; text includes 'Settings';
  // focus it, Enter -> YingNav.depth() === 2 and the focused nav id is 'add-cal'.
  // Adding a calendar replaces it with the panel (no .placeholder) and focus stays on data-nav-id 'agenda'.
});
check('home: more than 3 cities make a second page of weather with dots', async (page) => {
  // 5 cities: cards 0–2 shown, 3–4 not; #weather-dots visible; YingWeather.setPage(1) -> 3–4 shown, 0–2 not.
  // 3 cities: #weather-dots hidden. Removing cities 4–5 while page 2 shows -> page 0, cards 0–2 shown.
});
check('home: a long city name and a long app name still fit', async (page) => {
  // city 'Rancho Santa Margarita, CA' and app 'Samsung TV Plus Live Channels': no element with scrollWidth > clientWidth + 1 inside .wx .city / .tile .label at >= 24px.
});
```

- [ ] **Step 2: Run** `ONLY=home: node tools/test-scenes.js` — FAIL.
- [ ] **Step 3: Implement** the markup and CSS: `#ui` a row of three columns (`.col-left` 470, `main.col-mid` 650, `.col-right` 480, 40px margins between); weather cards 470 × ~190 with 20px between; tiles ~311 × 250 (2 across, 28px apart; 3 rows, 24px apart); `#apps-dots` between grid and buttons; buttons at the bottom of the middle column; agenda card 480 × 928. Ambient: `.ambient .weather, .ambient main, .ambient .agenda { opacity: 0 }`; the clock's drift math is unchanged (its origin stays at x 120, y 72). `agenda.js`: placeholder as above; `PANEL_MAX` 10 → 16 (fit() trims). `main.js`: call `YingHome.init` / `render`, drop the `with-cal` code; `S.onChange` re-renders tiles and agenda when tiles or calendars change.
- [ ] **Step 4: Run** all checks — PASS. Update any other check that hard-codes old positions (e.g. `night sky`, `focus:`), changing only coordinates.
- [ ] **Step 5: Screenshot** the home screen with 6 apps, 3 and 5 cities, with and without a calendar (scratchpad, deviceScaleFactor 1) and look at it.
- [ ] **Step 6: Commit** `Home: three columns, weather pages, calendar placeholder`.

### Task 4: The remote across columns and pages

**Files:**
- Modify: `app/js/home.js` (`key(cur, code)`), `app/js/main.js` (home scope `onKey` → `YingHome.key`; `onBack` → `setAppPage(0)` + first tile; `onFocus` remembers last city and last tile)
- Test: `tools/test-scenes.js` (replace `down from any tile goes to Settings` and the old `home: Left from the first tile…` check)

**Interfaces:**
- Consumes: `YingWeather.page/setPage`, `YingHome.appPage/setAppPage`, `N.focus`.
- Produces: `YingHome.key(cur, code) -> boolean` handling every arrow on the home screen (returns true when it handled the key, even with nowhere to go); `YingHome.countUp()` for diagnostics.

The map (from the spec): within the weather column Up/Down; Down from city 3 → page 2 city 4; Up from city 4 → page 1 city 3. In the grid, Left/Right/Up/Down by row and column; Down from a page's bottom row → page 2's top row (same column, else column 0) if it exists, else Scenes (column 0) or Settings (column 1); Up from page 2's top row → page 1's bottom row. Right from a city → the left-column tile nearest its vertical center. Left from a left-column tile or from Scenes → the last focused city if visible, else the first visible city. Right from a right-column tile (or a lone tile in its row) or from Settings → the calendar. Left from the calendar → the last focused tile if visible, else the first tile on the page. Up from the buttons → the bottom visible row (Scenes → column 0, Settings → column 1). Up with nowhere to go → `countUp()` (5 within 2.5s opens diagnostics, as today).

- [ ] **Step 1: Write the failing tests**

```js
const nav = async (page, keys) => { for (const k of keys) await page.keyboard.press(k); return page.evaluate(() => YingNav.top().cur.getAttribute('data-nav-id')); };
check('remote: weather column pages with Down and Up', async (page) => {
  // 5 cities; focus wx0: Down,Down -> 'wx2'; Down -> 'wx3' and YingWeather.page() === 1; Up -> 'wx2', page 0.
});
check('remote: app grid pages, then Scenes and Settings', async (page) => {
  // 9 tiles: from tile 0: Down,Down -> tile 4; Down -> tile 6 (page 2); Down -> tile 8; Down -> 'scenes';
  // 6 tiles: from tile 5: Down -> 'settings'; Up -> tile 5.
  // From tile 6 (page 2, top row): Up -> tile 4, YingHome.appPage() === 0.
});
check('remote: across columns', async (page) => {
  // 6 tiles, 3 cities, a calendar. tile 0 Left -> 'wx0'; wx2 Right -> tile 4 (nearest height);
  // tile 1 Right -> 'agenda'; agenda Left -> tile 1 (last focused); 'scenes' Left -> last city;
  // 'settings' Right -> 'agenda'. Back from anywhere on page 2 -> tile 0, page 0.
});
check('remote: Up five times at the top opens diagnostics', async (page) => {
  // focus tile 0, press Up 5 times -> an .overlay .diag exists.
});
check('remote: a page that empties while showing falls back to page 1', async (page) => {
  // 9 tiles, focus tile 7 (page 2); remove tiles 6–8 via YingSettings.change -> appPage() === 0 and focus visible.
});
```

- [ ] **Step 2: Run** `ONLY=remote: node tools/test-scenes.js` — FAIL.
- [ ] **Step 3: Implement** `YingHome.key` per the map, with `render()` / `setPage` clamping pages so the current page always has items, and `N.refresh(homeScope)` after a page flip before focusing.
- [ ] **Step 4: Run** all checks — PASS.
- [ ] **Step 5: Commit** `Home: remote navigation across the three columns and their pages`.

### Task 5: Docs and final check

**Files:**
- Modify: `README.md` (feature table: layout, 6 cities; project layout: `js/home.js`), `INSTALL.md` (Part 5: 6 cities and paging, default apps on first launch)

- [ ] **Step 1:** Update the docs.
- [ ] **Step 2: Run** `node tools/test-scenes.js` and `node tools/test-calendar.js` — every check PASS.
- [ ] **Step 3:** Screenshots for the owner: home with 6 apps / 3 cities / a calendar; with the placeholder; weather page 2 focused.
- [ ] **Step 4: Commit** `Docs: three-column home, 6 cities, default apps`, then push the branch.
