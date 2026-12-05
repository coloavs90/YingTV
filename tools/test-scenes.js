// App tests (scenes, home screen, Settings): node tools/test-scenes.js. Add a check by pushing onto `checks`.
const { chromium } = require('playwright');
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '../app/index.html');
const checks = [];
const check = (name, fn) => checks.push({ name, fn });

check('snow starts', async (page) => {
  await page.evaluate(() => YingScenes.start('snow'));
  const r = await page.evaluate(() => {
    const layers = [].slice.call(document.querySelectorAll('#scene.on .scene-snow .snow-layer'));
    return {
      cur: YingScenes.current(),
      n: layers.length,
      names: layers.map((l) => { const c = getComputedStyle(l); return c.animationName || c.webkitAnimationName; })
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

check('fire starts', async (page) => {
  await page.evaluate(() => YingScenes.start('fire'));
  const r = await page.evaluate(() => {
    const fl = [].slice.call(document.querySelectorAll('#scene .scene-fire .flame'));
    return {
      cur: YingScenes.current(),
      flames: fl.map((f) => {
        const c = getComputedStyle(f), h = f.getBoundingClientRect().height;
        const o = (c.transformOrigin || c.webkitTransformOrigin).split(' ');
        return { name: c.animationName || c.webkitAnimationName, state: c.animationPlayState || c.webkitAnimationPlayState,
                 dur: c.animationDuration || c.webkitAnimationDuration, oy: parseFloat(o[1]), h };
      })
    };
  });
  if (r.cur !== 'fire') throw new Error('current() is ' + r.cur);
  if (r.flames.length < 3) throw new Error('expected >=3 .flame, got ' + r.flames.length);
  r.flames.forEach((f) => {
    if (!f.name || f.name === 'none') throw new Error('flame has no animation');
    if (f.state !== 'running') throw new Error('flame not running');
    if (Math.abs(f.oy - f.h) > 1) throw new Error('transform-origin y ' + f.oy + ' != height ' + f.h);
  });
  if (new Set(r.flames.map((f) => f.dur)).size !== r.flames.length) throw new Error('flame durations not distinct');
});

check('fire is opaque', async (page) => {
  await page.evaluate(() => YingScenes.start('fire'));
  const bg = await page.evaluate(() => { const e = document.querySelector('#scene .scene-fire'); return e && getComputedStyle(e).backgroundColor; });
  if (!bg || bg === 'transparent' || /rgba\(.*,\s*0\)/.test(bg)) throw new Error('background: ' + bg);
});

check('switching replaces', async (page) => {
  await page.evaluate(() => { YingScenes.start('snow'); YingScenes.start('fire'); });
  const r = await page.evaluate(() => ({ n: document.getElementById('scene').children.length,
    snow: document.querySelectorAll('#scene .scene-snow').length, cur: YingScenes.current() }));
  if (r.cur !== 'fire' || r.snow) throw new Error('cur ' + r.cur + ', snow ' + r.snow);
  const kids = await page.evaluate(() => [].map.call(document.getElementById('scene').children, (c) => c.className));
  if (kids.filter((k) => /^scene-(snow|fire)$/.test(k)).length !== 1) throw new Error('scene children: ' + kids.join('|'));
});

check('embers stay inside the firebox', async (page) => {
  await page.evaluate(() => YingScenes.start('fire'));
  const r = await page.evaluate(() => {
    const ems = [].slice.call(document.querySelectorAll('#scene .scene-fire .ember'));
    return ems.map((e) => {
      const p = e.parentNode, c = getComputedStyle(p), b = p.getBoundingClientRect();
      const a = getComputedStyle(p).animationName || getComputedStyle(p).webkitAnimationName;
      return { ov: c.overflow, a: a, l: b.left, t: b.top, r: b.right, b: b.bottom };
    });
  });
  if (r.length < 8) throw new Error('only ' + r.length + ' embers');
  r.forEach((x) => {
    if (x.ov !== 'hidden') throw new Error('ember parent overflow ' + x.ov);
    if (x.a && x.a !== 'none') throw new Error('ember clip box is animated');
    if (x.l < 609 || x.t < 349 || x.r > 1311 || x.b > 907) throw new Error('clip box outside firebox: ' + [x.l, x.t, x.r, x.b]);
  });
});

check('no gradients in fire', async (page) => {
  await page.evaluate(() => YingScenes.start('fire'));
  const n = await page.evaluate(() => document.querySelectorAll('#scene linearGradient, #scene radialGradient').length);
  if (n) throw new Error(n + ' gradient elements');
});

check('scenes button', async (page) => {
  await page.focus('.tile.app');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowRight');
  const f = await page.evaluate(() => (document.querySelector('.focused') || {}).id);
  if (f !== 'scenes-btn') throw new Error('focus on ' + f);
  await page.keyboard.press('Enter');
  const t = await page.evaluate(() => [].map.call(document.querySelectorAll('.overlay [data-nav-id^="scene:"]'), (e) => e.textContent));
  const want = ['Snowfall', 'Fireplace', 'Rain', 'Aquarium', 'Northern lights'];
  if (t.join('|') !== want.join('|')) throw new Error('cards: ' + t.join('|'));
  const rows = await page.evaluate(() => [].map.call(document.querySelectorAll('.overlay .scene-row'), (r) => r.children.length));
  if (rows.join() !== '3,2') throw new Error('rows: ' + rows.join());
});

async function openPicker(page) {
  await page.focus('.tile.app');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
}

check('picker starts scene', async (page) => {
  await openPicker(page);
  await page.keyboard.press('Enter');
  const r = await page.evaluate(() => ({ cur: YingScenes.current(), ov: document.querySelectorAll('.overlay').length }));
  if (r.ov) throw new Error('overlay still open');
  if (r.cur !== 'snow') throw new Error('current() is ' + r.cur);
});

check('focus returns', async (page) => {
  await openPicker(page);
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowDown');
  const r = await page.evaluate(() => ({ cur: YingScenes.current(), f: (document.querySelector('.focused') || {}).id }));
  if (r.cur !== null) throw new Error('scene still running');
  if (r.f !== 'scenes-btn') throw new Error('focus on ' + r.f);
});

const IDLE_KEY = 'yingtv.settings.v1';
async function loadWith(page, json) {
  await page.addInitScript(([k, v]) => { localStorage.setItem(k, v); }, [IDLE_KEY, json]);
  await page.clock.install();
  await page.goto(URL);
  await page.waitForSelector('.tile.app');
}

check('old settings load', async (page) => {
  await loadWith(page, '{"idleMinutes":2}');
  const v = await page.evaluate(() => YingSettings.get().ambientShows);
  if (v !== 'clock') throw new Error('ambientShows is ' + v);
});

check('ambient shows scene', async (page) => {
  await loadWith(page, '{"idleMinutes":2,"ambientShows":"fire"}');
  await page.clock.fastForward(2 * 60 * 1000 + 1000);
  const cur = await page.evaluate(() => YingScenes.current());
  if (cur !== 'fire') throw new Error('current() is ' + cur);
  await page.keyboard.press('Enter');
  const r = await page.evaluate(() => { const c = document.getElementById('stage').classList; return { a: c.contains('ambient') || document.documentElement.classList.contains('ambient'), s: c.contains('scene-on'), cur: YingScenes.current() }; });
  if (r.a || r.s || r.cur !== null) throw new Error('after key: ' + JSON.stringify(r));
});

check('not over settings', async (page) => {
  await loadWith(page, '{"idleMinutes":2,"ambientShows":"fire"}');
  await page.focus('.tile.app');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowLeft');
  const f = await page.evaluate(() => (document.querySelector('.focused') || {}).id);
  if (f !== 'settings-btn') throw new Error('focus on ' + f);
  await page.keyboard.press('Enter');
  const d = await page.evaluate(() => YingNav.depth());
  if (d < 2) throw new Error('settings did not open');
  await page.clock.fastForward(3 * 60 * 1000);
  const cur = await page.evaluate(() => YingScenes.current());
  if (cur !== null) throw new Error('scene over settings: ' + cur);
});

check('clock default unchanged', async (page) => {
  await loadWith(page, '{"idleMinutes":2}');
  await page.clock.fastForward(2 * 60 * 1000 + 1000);
  const r = await page.evaluate(() => ({ a: document.documentElement.classList.contains('ambient'), cur: YingScenes.current() }));
  if (!r.a || r.cur !== null) throw new Error(JSON.stringify(r));
});

const STUB = () => {
  window.__ss = [];
  window.webapis = { appcommon: { AppCommonScreenSaverState: { SCREEN_SAVER_ON: 1, SCREEN_SAVER_OFF: 0 },
    setScreenSaver: (s) => { window.__ss.push(s); } } };
};

check('screensaver off and on', async (page) => {
  await page.addInitScript(STUB);
  await page.goto(URL);
  await page.waitForSelector('.tile.app');
  await page.evaluate(() => YingScenes.start('snow'));
  const a = await page.evaluate(() => window.__ss.slice());
  await page.evaluate(() => YingScenes.stop());
  const b = await page.evaluate(() => window.__ss.slice());
  if (a.join() !== '0') throw new Error('after start: ' + a.join());
  if (b.join() !== '0,1') throw new Error('after stop: ' + b.join());
});

check('switching scenes ends with screensaver on', async (page) => {
  await page.addInitScript(STUB);
  await page.goto(URL);
  await page.waitForSelector('.tile.app');
  await page.evaluate(() => { YingScenes.start('snow'); YingScenes.start('fire'); YingScenes.stop(); });
  const b = await page.evaluate(() => window.__ss.slice());
  if (b[b.length - 1] !== 1) throw new Error('calls: ' + b.join());
});

check('pauses when hidden', async (page) => {
  await page.addInitScript(STUB);
  await page.goto(URL);
  await page.waitForSelector('.tile.app');
  await page.evaluate(() => YingScenes.start('snow'));
  const vis = (h) => page.evaluate((hid) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hid });
    document.dispatchEvent(new Event('visibilitychange'));
    const l = document.querySelector('.snow-layer'), c = getComputedStyle(l);
    return { paused: document.getElementById('scene').classList.contains('paused'),
             state: c.animationPlayState || c.webkitAnimationPlayState, ss: window.__ss.slice() };
  }, h);
  const h = await vis(true);
  if (!h.paused || h.state !== 'paused' || h.ss[h.ss.length - 1] !== 1) throw new Error('hidden: ' + JSON.stringify(h));
  const v = await vis(false);
  if (v.paused || v.state !== 'running' || v.ss[v.ss.length - 1] !== 0) throw new Error('visible: ' + JSON.stringify(v));
});

check('drift', async (page) => {
  await page.clock.install();
  await page.goto(URL);
  await page.waitForSelector('.tile.app');
  for (const id of ['snow', 'fire']) {
    await page.evaluate((i) => YingScenes.start(i), id);
    const get = () => page.evaluate((i) => document.querySelector('.scene-' + i).style.transform ||
      document.querySelector('.scene-' + i).style.webkitTransform, id);
    await page.clock.fastForward(3 * 60 * 1000 + 100);
    const t1 = await get();
    const m = /^translate\((-?[\d.]+)px, ?(-?[\d.]+)px\)$/.exec(t1 || '');
    if (!m || Math.abs(+m[1]) > 12 || Math.abs(+m[2]) > 12) throw new Error(id + ' transform: ' + t1);
    await page.clock.fastForward(3 * 60 * 1000);
    const t2 = await get();
    if (t2 === t1) throw new Error(id + ' did not change: ' + t2);
    await page.evaluate(() => YingScenes.stop());
  }
});

check('snow drifts the landscape too', async (page) => {
  await page.clock.install();
  await page.goto(URL);
  await page.waitForSelector('.tile.app');
  await page.evaluate(() => YingScenes.start('snow'));
  await page.clock.fastForward(3 * 60 * 1000 + 100);
  const r = await page.evaluate(() => {
    const tr = (e) => e.style.transform || e.style.webkitTransform || '';
    return { snow: tr(document.querySelector('.scene-snow')), land: tr(document.getElementById('scenery')) };
  });
  const m = /translate\([^)]*\)/.exec(r.snow);
  if (!m || r.land.indexOf(m[0]) < 0 || !/scale\(/.test(r.land)) throw new Error('snow ' + r.snow + ' / scenery ' + r.land);
  await page.evaluate(() => YingScenes.stop());
  const after = await page.evaluate(() => document.getElementById('scenery').style.cssText);
  if (/transform/.test(after)) throw new Error('not cleared: ' + after);
});

check('held keys are swallowed around a scene', async (page) => {
  await page.focus('.tile.app');
  const first = await page.evaluate(() => document.activeElement.getAttribute('data-nav-id'));
  const key = (k, rep) => page.evaluate((a) => document.dispatchEvent(new KeyboardEvent('keydown',
    { key: a[0], keyCode: a[1], repeat: a[2], bubbles: true, cancelable: true })), [k, k === 'ArrowRight' ? 39 : 13, rep]);
  await page.evaluate(() => YingScenes.start('snow'));
  await key('Enter', true);
  if (!await page.evaluate(() => YingScenes.current())) throw new Error('repeat closed the scene');
  await key('Enter', false);
  if (await page.evaluate(() => YingScenes.current())) throw new Error('normal key did not close');
  await key('ArrowRight', true);
  const f = await page.evaluate(() => document.activeElement.getAttribute('data-nav-id'));
  if (f !== first) throw new Error('focus moved ' + first + ' -> ' + f);
});

check('preview badge hidden under a scene', async (page) => {
  await page.evaluate(() => document.documentElement.classList.add('preview'));
  const vis = () => page.evaluate(() => getComputedStyle(document.getElementById('preview-badge')).display);
  if (await vis() === 'none') throw new Error('badge not shown in preview');
  await page.evaluate(() => YingScenes.start('snow'));
  if (await vis() !== 'none') throw new Error('badge visible over scene');
});

/* ---------- Home screen and Settings (design audit fixes) ---------- */

const focusedId = (page) => page.evaluate(() => YingNav.top().cur.getAttribute('data-nav-id'));

check('down from any tile goes to Settings', async (page) => {
  for (const presses of [0, 2]) {
    await page.reload(); await page.waitForSelector('.tile.app');
    for (let i = 0; i < presses; i++) await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowDown');
    const f = await focusedId(page);
    if (f !== 'settings') throw new Error('from tile ' + presses + ': ' + f);
  }
});

check('move reorders with up/down, OK puts it down', async (page) => {
  const names = () => page.evaluate(() => YingSettings.get().cities.map((c) => c.name));
  const before = await names();
  await page.evaluate(() => YingSettingsUI.open());
  await page.evaluate(() => {
    const c = YingSettings.get().cities[0];
    YingNav.focus(document.querySelector('[data-nav-id="city' + c.lat + ',' + c.lon + ':move"]'));
  });
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowDown');
  const moved = await names();
  if (moved[1] !== before[0] || moved[0] !== before[1]) throw new Error('not moved: ' + moved.join(', '));
  await page.keyboard.press('Enter');
  if (!/:move$/.test(await focusedId(page))) throw new Error('focus left the Move button');
  await page.keyboard.press('ArrowDown');
  if ((await names()).join() !== moved.join()) throw new Error('kept moving after OK');
});

check('no weather: cards say so, with no icon', async (page) => {
  await page.waitForFunction(() => /No connection/.test(document.getElementById('weather-cards').textContent));
  const r = await page.evaluate(() => ({
    icons: document.querySelectorAll('#weather-cards .ico').length,
    status: document.getElementById('weather-status').textContent
  }));
  if (r.icons) throw new Error(r.icons + ' weather icons without data');
  if (r.status) throw new Error('status line also shown: ' + r.status);
});

check('new scenes start, flat, one animation per element', async (page) => {
  for (const id of ['rain', 'aquarium', 'aurora']) {
    const r = await page.evaluate((i) => {
      YingScenes.start(i);
      const sc = document.getElementById('scene');
      const anim = [].slice.call(sc.querySelectorAll('.anim'));
      return {
        cur: YingScenes.current(), on: sc.classList.contains('on'),
        grad: sc.querySelectorAll('linearGradient, radialGradient').length,
        n: anim.length,
        moving: anim.filter((e) => (getComputedStyle(e).animationName || 'none') !== 'none').length,
        nested: anim.filter((e) => e.parentNode.closest('.anim')).length,
        clock: !!sc.querySelector('.scene-clock')
      };
    }, id);
    if (r.cur !== id || !r.on || !r.clock) throw new Error(id + ' did not start: ' + JSON.stringify(r));
    if (r.grad) throw new Error(id + ': ' + r.grad + ' gradients');
    if (!r.n || r.moving !== r.n) throw new Error(id + ': ' + r.moving + ' of ' + r.n + ' animate');
    if (r.nested) throw new Error(id + ': animated element inside another');
  }
});

check('every scene pauses when hidden', async (page) => {
  for (const sc of await page.evaluate(() => YingScenes.LIST.map((x) => x.id))) {
    const left = await page.evaluate((i) => {
      YingScenes.start(i);
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
      const running = [].filter.call(document.querySelectorAll('#scene *'), (e) => {
        const c = getComputedStyle(e);
        return (c.animationName || 'none') !== 'none' && c.animationPlayState !== 'paused';
      }).length;
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
      document.dispatchEvent(new Event('visibilitychange'));
      return running;
    }, sc);
    if (left) throw new Error(sc + ': ' + left + ' animations still running while hidden');
  }
});

check('rain drifts the landscape too; aquarium does not', async (page) => {
  await page.clock.install();
  await page.reload();
  await page.waitForSelector('.tile.app');
  await page.evaluate(() => YingScenes.start('rain'));
  await page.clock.runFor(3 * 60 * 1000 + 100);
  const rain = await page.evaluate(() => document.getElementById('scenery').style.transform);
  if (!/translate/.test(rain)) throw new Error('rain scenery: ' + rain);
  await page.evaluate(() => YingScenes.start('aquarium'));
  await page.clock.runFor(3 * 60 * 1000 + 100);
  const aq = await page.evaluate(() => ({ sc: document.getElementById('scenery').style.transform, root: document.querySelector('#scene > div').style.transform }));
  if (aq.sc || !/translate/.test(aq.root)) throw new Error('aquarium: ' + JSON.stringify(aq));
});

check('ambient mode shows: one button opens the picker, with Clock first', async (page) => {
  await page.evaluate(() => { YingSettingsUI.open(); YingNav.focus(document.querySelector('[data-nav-id="ambshow"]')); });
  if ((await page.textContent('[data-nav-id="ambshow"]')) !== 'Clock') throw new Error('label not Clock');
  await page.keyboard.press('Enter');
  const r = await page.evaluate(() => ({
    names: [].map.call(document.querySelectorAll('.overlay [data-nav-id^="scene:"] .pname'), (e) => e.textContent),
    focus: (document.querySelector('.focused') || {}).getAttribute('data-nav-id')
  }));
  if (r.names[0] !== '✓ Clock' || r.names.length !== 6) throw new Error('cards: ' + r.names.join('|'));
  if (r.focus !== 'scene:clock') throw new Error('focus on ' + r.focus);
  await page.evaluate(() => YingNav.focus(document.querySelector('[data-nav-id="scene:rain"]')));
  await page.keyboard.press('Enter');
  const after = await page.evaluate(() => ({
    v: YingSettings.get().ambientShows, scene: YingScenes.current(),
    label: document.querySelector('[data-nav-id="ambshow"]').textContent,
    focus: (document.querySelector('.focused') || {}).getAttribute('data-nav-id'),
    overlays: document.querySelectorAll('.overlay').length
  }));
  if (after.v !== 'rain' || after.scene || after.label !== 'Rain' || after.focus !== 'ambshow' || after.overlays !== 1) throw new Error(JSON.stringify(after));
});

check('stills in the picker do not animate', async (page) => {
  await page.evaluate(() => YingSettingsUI.openScenePicker());
  const n = await page.evaluate(() => [].filter.call(document.querySelectorAll('.scene-mini *'), (e) => (getComputedStyle(e).animationName || 'none') !== 'none').length);
  if (n) throw new Error(n + ' animated elements in stills');
});

check('northern lights ribbons fit inside their boxes', async (page) => {
  const bad = await page.evaluate(() => {
    YingScenes.start('aurora');
    return [].map.call(document.querySelectorAll('#scene .ribbon svg'), (svg) => {
      const vb = svg.viewBox.baseVal, b = svg.getBBox();
      return b.y < 0 || b.x < 0 || b.y + b.height > vb.height || b.x + b.width > vb.width ? JSON.stringify([b.y + b.height, vb.height]) : '';
    }).filter(Boolean);
  });
  if (bad.length) throw new Error('clipped ribbons: ' + bad.join(' '));
});

check('long app names shrink, then wrap, in a wide font', async (page) => {
  const N = ['Moonlight Game Streaming', 'Crunchyroll', 'Samsung TV Plus', 'SmartThings', 'Prime Video', 'Paramount+', 'Samsung Health', 'Universal Guide', 'Netflix', 'Plex', 'Hulu'];
  for (const n of [4, 5, 6, 9, 11]) {
    await page.evaluate((t) => {
      if (!document.getElementById('wide')) {
        const st = document.createElement('style'); st.id = 'wide';
        st.textContent = 'body, button { font-family: "DejaVu Sans", Verdana, sans-serif !important; }';
        document.head.appendChild(st);
      }
      YingSettings.change((s) => { s.tiles = t; });
    }, N.slice(0, n).map((name, i) => ({ id: 'x' + i, name })));
    const r = await page.evaluate(() => {
      const ls = [].slice.call(document.querySelectorAll('.tile.app .label'));
      return {
        cut: ls.filter((l) => l.scrollWidth > l.clientWidth + 1 || l.scrollHeight > l.clientHeight + 1).map((l) => l.textContent),
        out: ls.filter((l) => l.getBoundingClientRect().bottom > l.parentNode.getBoundingClientRect().bottom).map((l) => l.textContent),
        sizes: ls.map((l) => getComputedStyle(l).fontSize).filter((v, i, a) => a.indexOf(v) === i)
      };
    });
    if (r.cut.length || r.out.length || r.sizes.length !== 1) throw new Error(n + ' tiles: ' + JSON.stringify(r));
  }
});

check('add app lists each app once, even when the TV reports it twice', async (page) => {
  await page.addInitScript(() => {
    const apps = [
      ['111299001912', 'YouTube'], ['9Ur5IzDKqV.TizenYouTube', 'YouTube'],
      ['3201707014489', 'YouTube TV'], ['PvWgqxV3Xa.YouTubeTV', 'YouTube TV'],
      ['a.netflix', 'Netflix'], ['b.netflix', 'Netflix'], ['c.plex', 'Plex'], ['d.kids', 'YouTube Kids']
    ].map(([id, name]) => ({ id, name, iconPath: '', show: true }));
    window.tizen = { application: {
      getAppsInfo: (ok) => setTimeout(() => ok(apps), 0),
      getCurrentApplication: () => ({ appInfo: { id: 'yingtv.self', version: '' } }),
      launch: () => {}
    } };
  });
  await page.goto(URL);
  await page.waitForSelector('.tile.app');
  await page.evaluate(() => YingSettingsUI.openAppPicker());
  await page.waitForSelector('.pick');
  const names = await page.evaluate(() => [].map.call(document.querySelectorAll('.pick .pname'), (e) => e.textContent).sort());
  if (names.join('|') !== 'Netflix|Plex|YouTube|YouTube Kids|YouTube TV') throw new Error(names.join('|'));
  const yt = await page.evaluate(() => [].filter.call(document.querySelectorAll('.pick'), (e) => /^YouTube$/.test(e.querySelector('.pname').textContent))[0].getAttribute('data-nav-id'));
  if (yt !== 'app:111299001912') throw new Error('kept ' + yt);
});

check('calendar addresses are cleaned when saved', async (page) => {
  const r = await page.evaluate(() => {
    YingSettings.change((s) => { s.calendars = [{ url: ' webcal://calendar.google.com/a/basic.ics ' }, { url: 'not a link' }, { url: 'http://x.com/a.ics' },
      { url: 'https://calendar.google.com/b/basic.ics' }, { url: 'https://c.com/c.ics' }, { url: 'https://d.com/d.ics' }]; });
    return YingSettings.get().calendars.map((c) => c.url);
  });
  if (r.join(' ') !== 'https://calendar.google.com/a/basic.ics https://calendar.google.com/b/basic.ics https://c.com/c.ics') throw new Error(r.join(' '));
});

const ICS = 'BEGIN:VCALENDAR\r\nX-WR-CALNAME:Family\r\nBEGIN:VEVENT\r\nUID:a\r\nDTSTART:20261207T180000Z\r\nSUMMARY:A\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nUID:b\r\nDTSTART:20261210T180000Z\r\nSUMMARY:B\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n';
const focusedNav = (page) => page.evaluate(() => { const f = document.querySelector('.focused'); return f ? f.getAttribute('data-nav-id') : null; });

check('add a calendar: type in a real text box, save, and it is checked', async (page) => {
  await page.clock.setFixedTime(new Date('2026-12-05T17:00:00Z'));
  await page.route(/calendar\.google\.com/, (r) => r.fulfill({ status: 200, body: ICS, headers: { 'Access-Control-Allow-Origin': '*' } }));
  await page.evaluate(() => { YingSettingsUI.open(); YingNav.focus(document.querySelector('[data-nav-id="add-cal"]')); });
  await page.keyboard.press('Enter');
  if (await focusedNav(page) !== 'cal:field') throw new Error('starts on ' + await focusedNav(page));
  await page.keyboard.press('Enter');
  if (await page.evaluate(() => document.activeElement.tagName) !== 'INPUT') throw new Error('OK did not open the box for typing');
  await page.keyboard.type('https://calendar.google.com/calendar/ical/x/private-1/basic.icsZ');
  await page.keyboard.press('Backspace');            // edits the text; doesn't close anything
  await page.keyboard.press('ArrowLeft');            // moves the caret, not the focus
  const mid = await page.evaluate(() => ({ v: document.querySelector('.field').value, a: document.activeElement.tagName, o: document.querySelectorAll('.overlay').length }));
  if (mid.v !== 'https://calendar.google.com/calendar/ical/x/private-1/basic.ics' || mid.a !== 'INPUT' || mid.o !== 2) throw new Error('typing: ' + JSON.stringify(mid));
  await page.keyboard.press('Escape');               // leaves the box, keeps the screen
  const left = await page.evaluate(() => ({ a: document.activeElement.tagName, o: document.querySelectorAll('.overlay').length }));
  if (left.a === 'INPUT' || left.o !== 2) throw new Error('back: ' + JSON.stringify(left));
  await page.keyboard.press('ArrowDown');
  if (await focusedNav(page) !== 'cal:save') throw new Error('down went to ' + await focusedNav(page));
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => /Read/.test((document.querySelector('.cal-status') || {}).textContent || ''));
  const r = await page.evaluate(() => ({ cals: YingSettings.get().calendars, st: document.querySelector('.cal-status').textContent, row: document.querySelector('[data-nav-id="cal0:change"]').closest('.srow').textContent }));
  if (r.cals.length !== 1 || r.cals[0].url !== 'https://calendar.google.com/calendar/ical/x/private-1/basic.ics') throw new Error(JSON.stringify(r.cals));
  if (r.st !== '✓ Read “Family”, 2 events') throw new Error('status: ' + r.st);
  if (/private-1/.test(r.row)) throw new Error('secret part shown: ' + r.row);
});

check('calendar: empty box and a wrong address explain themselves', async (page) => {
  await page.route(/calendar\.google\.com/, (r) => r.fulfill({ status: 404, body: 'nope', headers: { 'Access-Control-Allow-Origin': '*' } }));
  await page.evaluate(() => { YingSettingsUI.open(); YingNav.focus(document.querySelector('[data-nav-id="add-cal"]')); });
  await page.keyboard.press('Enter');
  await page.evaluate(() => YingNav.focus(document.querySelector('[data-nav-id="cal:save"]')));
  await page.keyboard.press('Enter');
  const msg = await page.textContent('.cal-msg');
  if (!/empty/.test(msg)) throw new Error('empty: ' + msg);
  await page.evaluate(() => { document.querySelector('.field').value = 'https://calendar.google.com/wrong/basic.ics'; YingNav.focus(document.querySelector('[data-nav-id="cal:save"]')); });
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => /recognize/.test((document.querySelector('.cal-status') || {}).textContent || ''));
});

/* ---------- Calendar sources (fake Google and ESPN answers) ---------- */
const NOW = new Date('2026-12-05T17:00:00Z');   // Saturday Dec 5, 10:00 AM in Denver
const FAMILY_ICS = ['BEGIN:VCALENDAR', 'X-WR-CALNAME:Family',
  'BEGIN:VEVENT', 'UID:d1', 'DTSTART:20261207T213000Z', 'DTEND:20261207T223000Z', 'SUMMARY:Dentist', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:p1', 'DTSTART:20261201T170000Z', 'SUMMARY:Past', 'END:VEVENT',
  'END:VCALENDAR'].join('\r\n');
const HOLIDAY_ICS = ['BEGIN:VCALENDAR', 'X-WR-CALNAME:Holidays in United States',
  'BEGIN:VEVENT', 'UID:h1', 'DTSTART;VALUE=DATE:20261224', 'DTEND;VALUE=DATE:20261225', 'SUMMARY:Christmas Eve', 'END:VEVENT',
  'END:VCALENDAR'].join('\r\n');
const game = (id, date, away, home, timeValid, tv) => ({ id, date, timeValid, competitions: [{
  competitors: [{ homeAway: 'home', team: { shortDisplayName: home } }, { homeAway: 'away', team: { shortDisplayName: away } }],
  broadcasts: (tv || []).map((n) => ({ media: { shortName: n } })), status: { type: { state: 'pre' } } }] });
const NUGGETS = { team: { displayName: 'Denver Nuggets' }, events: [
  game('g1', '2026-12-07T02:00Z', 'Kings', 'Nuggets', true, ['ALT', 'NBA TV']),
  game('g2', '2026-12-10T05:00Z', 'Nuggets', 'Warriors', false, [])
] };
const json = (o) => ({ status: 200, body: JSON.stringify(o), headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' } });
const text = (t) => ({ status: 200, body: t, headers: { 'Access-Control-Allow-Origin': '*' } });

async function calendarPage(page, calendars, opts) {
  opts = opts || {};
  await page.clock.setFixedTime(NOW);
  await page.route(/calendar\.google\.com/, (r) => opts.fail ? r.abort() : r.fulfill(text(/holiday/.test(decodeURIComponent(r.request().url())) ? HOLIDAY_ICS : FAMILY_ICS)));
  await page.route(/site\.api\.espn\.com/, (r) => opts.fail ? r.abort() : r.fulfill(json(/seasontype=3/.test(r.request().url()) ? { events: [] } : NUGGETS)));
  if (calendars) await page.addInitScript((c) => localStorage.setItem('yingtv.settings.v1', JSON.stringify({ calendars: c })), calendars);
  await page.goto(URL);
  await page.waitForSelector('.tile.app');
}
const FAMILY = { kind: 'ics', url: 'https://calendar.google.com/calendar/ical/x/private-1/basic.ics' };
const NUGGETS_CAL = { kind: 'espn', sport: 'basketball', league: 'nba', team: '7', name: 'Denver Nuggets', short: 'Nuggets' };
const US_HOLIDAYS = { kind: 'holiday', id: 'en.usa', name: 'US holidays' };
const upcoming = (page) => page.evaluate(() => YingCalendar.upcoming(Date.now(), Date.now() + 30 * 864e5).map((i) => ({
  when: new Date(i.start).toString().slice(0, 21), title: i.title, color: i.color, tbd: !!i.tbd, tv: i.tv || '', allDay: i.allDay })));

check('calendar: a step-1 address loads as a private calendar', async (page) => {
  await calendarPage(page, [{ url: FAMILY.url }]);
  const c = await page.evaluate(() => YingSettings.get().calendars);
  if (JSON.stringify(c) !== JSON.stringify([{ kind: 'ics', url: FAMILY.url, name: '' }])) throw new Error(JSON.stringify(c));
});

check('calendar: limits — 3 private addresses, 8 in all, no duplicates', async (page) => {
  const c = await page.evaluate(() => {
    const list = [];
    for (let i = 0; i < 5; i++) list.push({ kind: 'ics', url: 'https://calendar.google.com/' + i + '/basic.ics' });
    list.push({ kind: 'holiday', id: 'en.usa' }, { kind: 'holiday', id: 'en.usa' }, { kind: 'holiday', id: 'not valid!' });
    for (let i = 1; i <= 6; i++) list.push({ kind: 'espn', sport: 'football', league: 'nfl', team: String(i), name: 'T' + i });
    YingSettings.change((s) => { s.calendars = list; });
    return YingSettings.get().calendars.map((x) => x.kind + ':' + (x.url || x.id || x.team));
  });
  const want = ['ics:https://calendar.google.com/0/basic.ics', 'ics:https://calendar.google.com/1/basic.ics', 'ics:https://calendar.google.com/2/basic.ics',
    'holiday:en.usa', 'espn:1', 'espn:2', 'espn:3', 'espn:4'];
  if (c.join() !== want.join()) throw new Error(c.join(' '));
});

check('calendar: private, holiday and team events merge in time order, colored by calendar', async (page) => {
  await calendarPage(page, [FAMILY, NUGGETS_CAL, US_HOLIDAYS]);
  await page.waitForFunction(() => YingCalendar.upcoming(Date.now(), Date.now() + 30 * 864e5).length >= 4);
  const u = await upcoming(page);
  const got = u.map((i) => i.when + ' ' + i.title + ' ' + i.color + (i.tbd ? ' TBD' : '') + (i.tv ? ' tv:' + i.tv : ''));
  const want = [
    'Sun Dec 06 2026 19:00 Kings at Nuggets #f4c27a tv:ALT, NBA TV',
    'Mon Dec 07 2026 14:30 Dentist #8fc3ff',
    'Thu Dec 10 2026 00:00 Nuggets at Warriors #f4c27a TBD',
    'Thu Dec 24 2026 00:00 Christmas Eve #7fd1a8'
  ];
  if (got.join('\n') !== want.join('\n')) throw new Error('\n' + got.join('\n'));
});

check('calendar: a failed read keeps the last events and says why', async (page) => {
  await calendarPage(page, [FAMILY]);
  await page.waitForFunction(() => YingCalendar.upcoming(Date.now(), Date.now() + 30 * 864e5).length === 1);
  await page.unroute(/calendar\.google\.com/);
  await page.route(/calendar\.google\.com/, (r) => r.abort());
  await page.reload();
  await page.waitForSelector('.tile.app');
  await page.evaluate(() => YingCalendar.refresh(true));
  await page.waitForFunction(() => /Couldn't reach/.test(YingCalendar.status(YingSettings.get().calendars[0])));
  const u = await upcoming(page);
  if (u.length !== 1 || u[0].title !== 'Dentist') throw new Error(JSON.stringify(u));
});

check('calendar: removing a calendar drops its events', async (page) => {
  await calendarPage(page, [FAMILY, NUGGETS_CAL]);
  await page.waitForFunction(() => YingCalendar.upcoming(Date.now(), Date.now() + 30 * 864e5).length === 3);
  await page.evaluate(() => YingSettings.change((s) => { s.calendars.splice(1, 1); }));
  const u = await upcoming(page);
  if (u.map((i) => i.title).join() !== 'Dentist') throw new Error(JSON.stringify(u));
});

(async () => {
  const browser = await chromium.launch();
  let failed = 0;
  for (const c of checks) {
    const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, timezoneId: 'America/Denver' });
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
