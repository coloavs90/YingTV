# Folded-paper Mountains Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the home screen's wavy ridges and trees with seven flat, two-faced "folded paper" peaks. Keep the time-of-day colors and the winter snow, and make the panels slightly see-through.

**Architecture:** `app/js/scenery.js` keeps its API (`draw`, `update`, `estimate`, `setMode`, `setSnowcaps`) and timing code (`keyframes`, `paletteAt`, `estimate`). Only these change:
- **`PHASES`:** new palettes.
- **`draw`:** builds new SVG pieces once.
- **`apply`:** recolors them.

Panel transparency is CSS only. Scenes and picker thumbnails clone `#scenery` unchanged.

**Tech Stack:** ES5 for Chromium 47 (Tizen), SVG, CSS. Tests run in Playwright via `node tools/test-scenes.js` (`ONLY=<name part>` filters).

**Spec:** `docs/superpowers/specs/2026-12-05-material-mountains-design.md`

## Global Constraints

- **ES5 only:** no arrow functions, `let`/`const`, template strings or `padStart` in `app/`. Tests (Node) may use modern JS.
- **No gradients, filters or blur:** flat fills and opacity only.
- **No sun.**
- **No element ids inside `#scenery`:** it is cloned into scenes and thumbnails.
- **Ground:** `rect.ground` at `y=1036`, `height=44`, full width.
- **Panels:** `rgba(23,33,49,0.8)`; on the night sky (`.sky-dark`) `rgba(30,43,64,0.82)`; focused `rgba(34,50,74,0.92)`; calendar placeholder `rgba(23,33,49,0.6)`.

## Review Focus

1. **Blended palettes between phases** (e.g. 20 min after sunrise, between dawn and day): every fill must still be a valid `#rrggbb`. `snow` changes from an array to a string, and the old code expected an array. Test in Task 1.
2. **Snowfall/Rain scenes and the Settings thumbnails:** their cloned copy shows the new peaks in their current colors. Test in Task 1.
3. **"Always night" at noon:** night palette, stars at full, `sky-dark` on. Covered by the existing night-sky test, kept and updated in Task 3.
4. **Text on see-through panels over the brightest scenery** (day snow `#f4f7fc` behind a tile): the composite must stay dark enough for white text. Test in Task 3.
5. **Winter caps toggled while the screen is showing** (Seasonal touches off, then on): the caps reappear with current colors, not stale ones. Test in Task 2.

---

### Task 1: Folded-paper peaks and their colors

**Files:**
- Modify: `app/js/scenery.js` (header comment, `PHASES`, drawing section, `draw`, `apply`)
- Test: `tools/test-scenes.js`
  - Replace the check 'seasons: the mountains are the same shape as before snowcaps existed' (~line 996).
  - Add the new checks next to it.

**Interfaces:**
- **Produces:**
  - **`PHASES.<phase>`** = `{ sky, far, near, shade, ground, snow, stars }`, all hex strings except `stars` (number). Values are copied verbatim:
    ```
    night: { sky:'#0e1829', far:'#2c3b59', near:'#0d1424', shade:'#03060c', ground:'#070b14', snow:'#aebdd6', stars:1 }
    dawn:  { sky:'#6a6899', far:'#8f87ae', near:'#1e1d34', shade:'#1a1430', ground:'#121220', snow:'#ffdccb', stars:0.12 }
    day:   { sky:'#5c8ccf', far:'#93b3dd', near:'#2d4669', shade:'#16284f', ground:'#1b2a42', snow:'#f4f7fc', stars:0 }
    dusk:  { sky:'#47366a', far:'#6f5b88', near:'#1a1429', shade:'#120a22', ground:'#100c18', snow:'#ffcaa8', stars:0.25 }
    ```
  - **`PEAKS`:** an array of rows, `[x, y, w, h, yearDepth, winterDepth, t]` for each peak. Peak index `i` is its position in the flattened list (0–6):
    ```
    back: [560,380,1100,700,95,150,0.02], [1380,330,1200,750,120,185,0]
    mid:  [250,560,900,520,0,70,0.55], [980,600,1000,480,0,60,0.58], [1750,540,900,540,0,75,0.52]
    near: [600,760,1300,320,0,0,0.93], [1500,740,1300,340,0,0,0.9]
    ```
  - **SVG children of `#scenery`, in this order:**
    - `rect.sky`
    - `g.stars`: 170 circles, the same `rng(1994)` star code as today.
    - Then for each row:
      - `g.shadow`: `transform="translate(0,8)"`, `fill="#000"`, opacity 0.18 / 0.2 / 0.22 for back / mid / near. It holds a copy of the row's peak triangles.
      - For each peak, `polygon.lit` then `polygon.dark`, both with `data-peak="<i>"`.
    - Finally `rect.ground`.
  - **Peak triangles:** with `l=x-w/2`, `r=x+w/2`, `b=y+h`:
    - lit = `l,b x,y x,b`
    - dark = `x,y r,b x,b`
  - **Peak colors in `apply(p)`:**
    - lit = `mixColor(p.far, p.near, t)`
    - dark = `mixColor(lit, p.shade, 0.16)`
    - ground fill = `p.ground`; sky fill = `p.sky`; stars opacity = `p.stars`
  - **`sky-dark`:** toggled exactly as today (sky luminance < 26).

- [ ] **Step 1: Write the failing tests.** Replace the old shape-hash check with these:

```js
const mix = (a, b, t) => { const c = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); const x = c(a), y = c(b);
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };

check('scenery: seven folded peaks, no trees, ground below the panels', async (page) => {
  const r = await page.evaluate(() => {
    const s = document.getElementById('scenery'), g = s.querySelector('rect.ground');
    const low = Math.max.apply(null, ['.settings-row', '#agenda .agenda-card', '#weather-cards'].map((q) => document.querySelector(q).getBoundingClientRect().bottom));
    return { lit: s.querySelectorAll('polygon.lit').length, dark: s.querySelectorAll('polygon.dark').length, paths: s.querySelectorAll('path').length,
      circles: s.querySelectorAll('circle').length, ids: s.querySelectorAll('[id]').length, gy: +g.getAttribute('y'), gh: +g.getAttribute('height'), low };
  });
  if (r.lit !== 7 || r.dark !== 7 || r.paths !== 0 || r.circles !== 170 || r.ids !== 0) throw new Error(JSON.stringify(r));
  if (r.gy !== 1036 || r.gh !== 44 || r.low > r.gy - 20) throw new Error('ground ' + JSON.stringify(r));
});

check('scenery: the day palette, faces lit on the left and shaded on the right', async (page) => {
  await page.goto(URL + '?sky=day'); await page.waitForSelector('.tile.app');
  const r = await page.evaluate(() => { const s = document.getElementById('scenery'), f = (q) => s.querySelector(q).getAttribute('fill');
    return { sky: f('rect.sky'), ground: f('rect.ground'), lit1: f('polygon.lit[data-peak="1"]'), dark1: f('polygon.dark[data-peak="1"]'),
      lit5: f('polygon.lit[data-peak="5"]'), pts: s.querySelector('polygon.lit[data-peak="1"]').getAttribute('points'),
      dark: document.documentElement.classList.contains('sky-dark'), stars: +s.querySelector('g.stars').getAttribute('opacity') }; });
  if (r.sky !== '#5c8ccf' || r.ground !== '#1b2a42' || r.lit1 !== '#93b3dd' || r.dark1 !== mix('#93b3dd', '#16284f', 0.16)) throw new Error(JSON.stringify(r));
  if (r.lit5 !== mix('#93b3dd', '#2d4669', 0.93) || r.pts.replace(/\s+/g, ' ').trim() !== '780,1080 1380,330 1380,1080' || r.dark || r.stars !== 0) throw new Error(JSON.stringify(r));
});

check('scenery: between dawn and day every color is a real color', async (page) => {
  // 20 minutes after an 8:00 sunrise: between the dawn and day palettes.
  const fills = await page.evaluate(() => { const rise = Date.now() - 20 * 60000; YingScenery.setMode('auto'); YingScenery.update({ sunrise: rise, sunset: rise + 9 * 3600000 });
    return [].map.call(document.querySelectorAll('#scenery rect, #scenery polygon:not(.shadow polygon)'), (e) => e.getAttribute('fill')); });
  const bad = fills.filter((f) => !/^#[0-9a-f]{6}$/.test(f || ''));
  if (bad.length || fills.indexOf('#5c8ccf') >= 0 || fills.indexOf('#6a6899') >= 0) throw new Error('fills ' + fills.slice(0, 4) + ' bad ' + bad);
});

check('scenery: the Settings thumbnails show the new peaks in today\'s colors', async (page) => {
  // Snowfall and Rain drift the live #scenery itself (covered by the existing drift checks); the picker's stills clone it.
  await page.evaluate(() => YingSettingsUI.openScenePicker());
  const r = await page.evaluate(() => { const m = document.querySelector('.mini-scenery'), live = document.getElementById('scenery');
    return m && { n: m.querySelectorAll('polygon.lit').length, sky: m.querySelector('rect.sky').getAttribute('fill'), live: live.querySelector('rect.sky').getAttribute('fill') }; });
  if (!r || r.n !== 7 || r.sky !== r.live) throw new Error(JSON.stringify(r));
});
```

- [ ] **Step 2: Run them and watch them fail.**
  Run: `ONLY=scenery: node tools/test-scenes.js`
  Expected: all 4 FAIL. Today's scenery has paths, no `polygon.lit` and no `rect.ground`.

- [ ] **Step 3: Implement it in `app/js/scenery.js`.**
  - Replace `PHASES`, and `draw`'s ridge, snow-line, clip and tree code, with the structure in the Interfaces block. `apply(p)` sets the fills listed there.
  - Delete `ridge`, `ridgePath` and `yAt`. Keep `rng`, `el`, the star code, `keyframes`, `paletteAt`, `estimate`, `todayAt` and `update`.
  - `setSnowcaps` can be a no-op for now (Task 2 fills it in).
  - Rewrite the file's header comment to describe the folded-paper peaks.

- [ ] **Step 4: Run them and watch them pass, then run the whole suite.**
  Run: `ONLY=scenery: node tools/test-scenes.js`, then `node tools/test-scenes.js > /tmp/claude-0/s/441959092049/scratchpad/t1.log 2>&1; tail -5 /tmp/claude-0/s/441959092049/scratchpad/t1.log`
  Expected: the 4 new checks PASS. In the full run, only these may fail, both owned by Tasks 2 and 3:
  - the three `seasons: … snowcaps …` checks
  - 'night sky: tiles and weather cards step lighter'

- [ ] **Step 5: Commit.**
```bash
git add app/js/scenery.js tools/test-scenes.js
git commit -m "Background: folded-paper mountains in place of the ridges and trees"
```

### Task 2: Snowcaps that fit the slopes, deeper in winter

**Files:**
- Modify: `app/js/scenery.js` (`draw`, `apply`, `setSnowcaps`)
- Test: `tools/test-scenes.js`
  - Rewrite `capShown` and the checks 'seasons: in December…' and 'seasons: in summer…'.
  - Add the geometry check.

**Interfaces:**
- **Consumes (Task 1):**
  - `PEAKS` rows `[x, y, w, h, yearDepth, winterDepth, t]` with indices 0–6.
  - The lit face color `lit = mixColor(p.far, p.near, t)`.
- **Produces:**
  - **Cap shape `capPts(x, y, w, h, d)`** returns `[litPoints, darkPoints]`. With `k = (w/2)/h` and `mid = (x, y+1.08d)`:
    - lit = `x,y` · `x-k*d, y+d` · `x-0.5*k*d, y+0.8d` · mid
    - dark = `x,y` · mid · `x+0.45*k*d, y+0.84d` · `x+0.96*k*d, y+0.96d`
    - Write numbers with `toFixed(1)`.
  - **All-year caps:** `g.snow-year` holds `polygon.cap-lit` / `polygon.cap-dark` with `data-peak`. Drawn for the peaks with `yearDepth > 0` (0 and 1), right after the back row's peaks. Always shown.
  - **Winter caps:** two `g.snowcap` groups, each starting `display="none"`:
    - back row (after `g.snow-year`): deeper caps at `winterDepth` for peaks 0 and 1;
    - mid row (after the mid peaks): caps for peaks 2, 3 and 4.
  - **Cap colors in `apply`:**
    - lit = `mixColor(lit, p.snow, 0.85)`
    - dark = `mixColor(capLit, p.shade, 0.14)`
  - **`setSnowcaps(on)`** sets `display` to `inline` or `none` on every `g.snowcap`. `seasons.js` is unchanged; it still calls `setSnowcaps(seasonal && winter(now))`.

- [ ] **Step 1: Write the failing tests.**

```js
// Which peaks have snow showing, and how far down peak 1's snow reaches.
const capShown = (page) => page.evaluate(() => { const vis = [].filter.call(document.querySelectorAll('#scenery polygon.cap-lit'), (p) => p.closest('g').getAttribute('display') !== 'none');
  const peaks = vis.map((p) => +p.getAttribute('data-peak')).filter((v, i, a) => a.indexOf(v) === i).sort();
  const deep = Math.max.apply(null, vis.filter((p) => p.getAttribute('data-peak') === '1').map((p) => Math.max.apply(null, p.getAttribute('points').trim().split(/\s+/).map((q) => +q.split(',')[1]))));
  return peaks.join(',') + '/' + Math.round(deep); });
// All year: peaks 0 and 1, peak 1's snow down to 330 + 120*1.08 ≈ 460. Winter: peaks 0-4, down to 330 + 185*1.08 ≈ 530.
const YEAR = '0,1/460', WINTER = '0,1,2,3,4/530';

check('scenery: every snowcap\'s outer corners lie on its peak\'s slopes', async (page) => {
  const bad = await page.evaluate(() => { YingScenery.setSnowcaps(true); const out = [];
    document.querySelectorAll('#scenery polygon.cap-lit, #scenery polygon.cap-dark').forEach((c) => {
      const i = c.getAttribute('data-peak'), pk = document.querySelector('#scenery polygon.lit[data-peak="' + i + '"]').getAttribute('points').trim().split(/\s+/).map((q) => q.split(',').map(Number));
      const [l, top] = pk, k = (top[0] - l[0]) / (l[1] - top[1]), pts = c.getAttribute('points').trim().split(/\s+/).map((q) => q.split(',').map(Number));
      const corner = c.classList.contains('cap-lit') ? pts[1] : pts[3], side = c.classList.contains('cap-lit') ? -1 : 1;
      const want = top[0] + side * k * (corner[1] - top[1]);
      if (Math.abs(corner[0] - want) > 0.6 || pts[0][0] !== top[0] || pts[0][1] !== top[1]) out.push(i + ':' + corner + ' want x ' + want.toFixed(1));
    }); return out; });
  if (bad.length) throw new Error(bad.join(' | '));
});

check('seasons: in December, more snow on the peaks and a countdown under the date', async (page) => {
  await seasonPage(page, NOW);
  const t = await page.evaluate(() => { const e = document.getElementById('countdown'); return { text: e.textContent, shown: e.offsetHeight > 0, size: parseFloat(getComputedStyle(e).fontSize) }; });
  if (t.text !== 'Christmas in 20 days' || !t.shown || t.size < 24) throw new Error(JSON.stringify(t));
  if (await capShown(page) !== WINTER) throw new Error('caps ' + await capShown(page));
  const fills = await page.evaluate(() => [].map.call(document.querySelectorAll('#scenery .snowcap polygon'), (p) => p.getAttribute('fill')));
  if (!fills.length || fills.some((f) => !/^#[0-9a-f]{6}$/.test(f || ''))) throw new Error('snowcap fills ' + fills);
});

check('seasons: in summer, small caps only; seasonal touches off keeps just the small caps', async (page) => {
  await seasonPage(page, new Date('2026-07-10T18:00:00Z'));
  if (await capShown(page) !== YEAR) throw new Error('July caps ' + await capShown(page));
  await seasonPage(page, NOW, { seasonal: false });
  const st = await page.evaluate(() => ({ text: document.getElementById('countdown').textContent, shown: document.getElementById('countdown').offsetHeight }));
  if (st.text || st.shown || await capShown(page) !== YEAR) throw new Error('still seasonal: ' + JSON.stringify(st) + ' ' + await capShown(page));
  // ... then on again, from Settings (keep the existing open/focus/Enter steps), and the colors are today's:
  //   after the countdown is back, expect capShown === WINTER, and each .snowcap polygon.cap-lit's fill equals
  //   mix(<its peak's polygon.lit fill>, PHASE snow, 0.85) for the current palette. Check this with the night palette
  //   (YingScenery.setMode('night'); update(null) before turning seasonal on): snow '#aebdd6'.
});
```

The last check's comment lines become code: keep the existing steps that turn Seasonal touches on from Settings. After them, assert:
- `capShown === WINTER`;
- each winter `cap-lit` fill equals `mix(peakLitFill, '#aebdd6', 0.85)`.

- [ ] **Step 2: Run them and watch them fail.**
  Run: `ONLY=snow node tools/test-scenes.js; ONLY=seasons: node tools/test-scenes.js`
  Expected: the geometry and both seasons checks FAIL. There are no `.cap-lit` polygons yet.

- [ ] **Step 3: Implement `capPts` and the cap groups in `draw`, the cap fills in `apply`, and `setSnowcaps` in `app/js/scenery.js`,** as in the Interfaces block.
  - **Recolor hidden caps too:** `apply` must set the fills of every cap, shown or hidden. Then a winter cap shown later already has the current colors (Review Focus 5).

- [ ] **Step 4: Run them and watch them pass, then run the whole suite.**
  Run: `ONLY=snow node tools/test-scenes.js; ONLY=seasons: node tools/test-scenes.js`, then `node tools/test-scenes.js > /tmp/claude-0/s/441959092049/scratchpad/t2.log 2>&1; tail -5 /tmp/claude-0/s/441959092049/scratchpad/t2.log`
  Expected: PASS. In the full run, only 'night sky: tiles and weather cards step lighter' may fail (Task 3).

- [ ] **Step 5: Commit.**
```bash
git add app/js/scenery.js tools/test-scenes.js
git commit -m "Background: small snowcaps all year, deeper and wider in winter"
```

### Task 3: Slightly see-through panels

**Files:**
- Modify: `app/css/style.css`
  - `.wx` card background (~line 123)
  - `.wx.focused` (~132)
  - `.tile` background (~170)
  - `.sky-dark` rule (~193)
  - `.tile.focused` (~194)
  - `.agenda-card.placeholder` (~245)
  - `.pill` in the `.pill, .btn, .key, .result` block (~302)
- Test: `tools/test-scenes.js`: the check 'night sky: tiles and weather cards step lighter, focus unchanged' (~1066), plus a new check.

**Interfaces:**
- **Consumes:** `.sky-dark` on `<html>` (Task 1, unchanged behavior).
- **Produces:** the Global Constraints panel colors.
  - The home screen's `.pill` buttons (`#scenes-btn`, `#settings-btn`) get the see-through color through a home-only selector, `#ui .pill:not(.focused)`. Settings' `.btn`, `.key` and `.result` keep their solid colors.
  - The `.pill.focused` color stays `#2b3f5c`.

- [ ] **Step 1: Write the failing tests.** Update the night check's expectations and add the day check:

```js
// In 'night sky: tiles and weather cards step lighter, focus unchanged':
if (r.tile !== 'rgba(30, 43, 64, 0.82)' || r.wx !== 'rgba(30, 43, 64, 0.82)') throw new Error('surfaces: ' + r.tile + ' ' + r.wx);
if (r.focused !== 'rgba(34, 50, 74, 0.92)') throw new Error('focused tile changed: ' + r.focused);

check('panels: slightly see-through, and still dark enough for white text over snow', async (page) => {
  await page.goto(URL + '?sky=day'); await page.waitForSelector('.tile.app'); await page.waitForTimeout(400);
  const r = await page.evaluate(() => { const bg = (q) => getComputedStyle(document.querySelector(q)).backgroundColor;
    return { tile: bg('.tile.app:not(.focused)'), wx: bg('.wx'), pill: bg('#scenes-btn'), focused: bg('.tile.app.focused') }; });
  if (r.tile !== 'rgba(23, 33, 49, 0.8)' || r.wx !== r.tile || r.pill !== r.tile || r.focused !== 'rgba(34, 50, 74, 0.92)') throw new Error(JSON.stringify(r));
  // Over the brightest scenery color (day snow), the panel stays dark: luminance under 60 of 255.
  const over = [23, 33, 49].map((v, i) => v * 0.8 + [244, 247, 252][i] * 0.2), lum = over[0] * 0.3 + over[1] * 0.59 + over[2] * 0.11;
  if (lum >= 60) throw new Error('too light over snow: ' + lum);
});
```

- [ ] **Step 2: Run them and watch them fail.**
  Run: `ONLY=panels node tools/test-scenes.js; ONLY='night sky' node tools/test-scenes.js`
  Expected: FAIL with solid colors such as `rgb(23, 33, 49)` and `rgb(30, 43, 64)`.

- [ ] **Step 3: Change the CSS** to the Global Constraints values at the lines listed under Files. Keep the `.sky-dark` border color `rgba(255,255,255,0.16)`.

- [ ] **Step 4: Run them and watch them pass, then run both suites.**
  Run: `node tools/test-scenes.js > /tmp/claude-0/s/441959092049/scratchpad/t3.log 2>&1; tail -5 /tmp/claude-0/s/441959092049/scratchpad/t3.log; node tools/test-calendar.js | tail -3`
  Expected: every check passes in both.

- [ ] **Step 5: Look at it.**
  - Take 1920×1080 screenshots (deviceScaleFactor 1) of the home screen with `?sky=dawn`, `day`, `dusk` and `night`, and one in December. Save them in `/tmp/claude-0/s/441959092049/scratchpad/bg/final/`.
  - Compare them against the approved mockups (`ph-*.png` in the same `bg` folder). Check for: no sun; the caps sit on the slopes; the ground band below the buttons and calendar; text readable.

- [ ] **Step 6: Commit.**
```bash
git add app/css/style.css tools/test-scenes.js
git commit -m "Panels: slightly see-through so the mountains show behind them"
```
