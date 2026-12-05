// Scene tests: node tools/test-scenes.js. Add a check by pushing onto `checks`.
const { chromium } = require('playwright');
const URL = 'file:///home/user/YingTV/app/index.html';
const checks = [];
const check = (name, fn) => checks.push({ name, fn });

check('snow starts', async (page) => {
  await page.evaluate(() => YingScenes.start('snow'));
  const r = await page.evaluate(() => {
    const layers = [].slice.call(document.querySelectorAll('#scene.on .scene-snow .snow-layer'));
    return {
      cur: YingScenes.current(),
      n: layers.length,
      names: layers.map((l) => { const c = getComputedStyle(l); return c.animationName || c.webkitAnimationName; }),
      inner: layers.map((l) => { const c = getComputedStyle(l.firstElementChild || l); return c.animationName || c.webkitAnimationName; })
    };
  });
  if (r.cur !== 'snow') throw new Error('current() is ' + r.cur);
  if (r.n !== 3) throw new Error('expected 3 snow-layer, got ' + r.n);
  r.names.forEach((n) => { if (!n || n === 'none') throw new Error('layer has no animation'); });
});

check('snow layers loop differently', async (page) => {
  await page.evaluate(() => YingScenes.start('snow'));
  const d = await page.evaluate(() => [].map.call(document.querySelectorAll('.snow-layer'), (l) => {
    const c = getComputedStyle(l); return c.animationDuration || c.webkitAnimationDuration;
  }));
  if (d.length !== 3 || new Set(d).size !== 3) throw new Error('durations: ' + d.join(','));
});

check('key closes only the scene', async (page) => {
  await page.focus('.tile.app');
  const first = await page.evaluate(() => document.activeElement.getAttribute('data-nav-id'));
  await page.evaluate(() => { window.__exit = 0; YingScenes.start('snow', () => { window.__exit++; }); });
  await page.keyboard.press('Enter');
  const r = await page.evaluate(() => ({
    cur: YingScenes.current(),
    on: document.getElementById('scene').classList.contains('on'),
    stage: document.getElementById('stage').classList.contains('scene-on'),
    focus: document.activeElement.getAttribute('data-nav-id'),
    toast: document.getElementById('toast').textContent,
    exits: window.__exit
  }));
  if (r.cur !== null) throw new Error('still current: ' + r.cur);
  if (r.on || r.stage) throw new Error('scene still shown');
  if (!first || r.focus !== first) throw new Error('focus moved: ' + first + ' -> ' + r.focus);
  if (/would open/.test(r.toast)) throw new Error('key leaked: ' + r.toast);
  if (r.exits !== 1) throw new Error('onExit called ' + r.exits + ' times');
});

check('clock in corner', async (page) => {
  await page.evaluate(() => YingScenes.start('snow'));
  const t = await page.evaluate(() => { const e = document.querySelector('#scene .scene-clock'); return e && e.textContent; });
  if (!t || !/\d{1,2}:\d{2}/.test(t)) throw new Error('clock text: ' + t);
});

check('no gradients', async (page) => {
  await page.evaluate(() => YingScenes.start('snow'));
  const n = await page.evaluate(() => document.querySelectorAll('#scene linearGradient, #scene radialGradient').length);
  if (n) throw new Error(n + ' gradient elements');
});

(async () => {
  const browser = await chromium.launch();
  let failed = 0;
  for (const c of checks) {
    const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const page = await ctx.newPage();
    await page.route(/open-meteo\.com/, (r) => r.abort());
    try {
      await page.goto(URL);
      await page.waitForSelector('.tile.app');
      await c.fn(page);
      console.log('PASS ' + c.name);
    } catch (e) {
      failed++;
      console.log('FAIL ' + c.name + ': ' + String(e.message).split('\n')[0]);
    }
    await ctx.close();
  }
  await browser.close();
  process.exit(failed ? 1 : 0);
})();
