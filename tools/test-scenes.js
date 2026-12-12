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
  await page.evaluate(() => YingNav.focus(document.getElementById('scenes-btn')));
  const f = await page.evaluate(() => (document.querySelector('.focused') || {}).id);
  if (f !== 'scenes-btn') throw new Error('focus on ' + f);
  await page.keyboard.press('Enter');
  const t = await page.evaluate(() => [].map.call(document.querySelectorAll('.overlay [data-nav-id^="scene:"] .pname'), (e) => e.textContent));
  const want = await page.evaluate(() => YingScenes.LIST.map((x) => x.name));
  if (want.slice(0, 5).join() !== 'Snowfall,Fireplace,Rain,Aquarium,Northern lights') throw new Error('built-in order: ' + want);
  if (t.join('|') !== want.join('|')) throw new Error('cards: ' + t.join('|'));
  const rows = await page.evaluate(() => [].map.call(document.querySelectorAll('.overlay .scene-row'), (r) => r.children.length));
  const n = t.length, want3 = []; for (let left = n; left > 0; left -= 3) want3.push(Math.min(3, left));   // three to a row
  if (rows.join() !== want3.join()) throw new Error('rows: ' + rows.join());
});

async function openPicker(page) {
  await page.evaluate(() => YingNav.focus(document.getElementById('scenes-btn')));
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
  await page.evaluate(() => YingNav.focus(document.getElementById('settings-btn')));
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

check('no weather: one status line says so, cards stay blank with no icon', async (page) => {
  await page.waitForFunction(() => /No connection/.test(document.getElementById('weather-status').textContent));
  const r = await page.evaluate(() => ({
    icons: document.querySelectorAll('#weather-cards .ico').length,
    cards: document.getElementById('weather-cards').textContent
  }));
  if (r.icons) throw new Error(r.icons + ' weather icons without data');
  if (/No connection|Loading/.test(r.cards)) throw new Error('cards repeat the status: ' + r.cards);
});

check('new scenes start, flat, one animation per element', async (page) => {
  for (const id of ['rain', 'aquarium', 'aurora', 'worldclock', 'moon', 'sunrise', 'lofi']) {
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
  const scenes = await page.evaluate(() => YingScenes.list().filter((x) => !x.interactive).length);
  if (r.names[0] !== '✓ Clock' || r.names.length !== 1 + scenes) throw new Error('cards: ' + r.names.join('|'));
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
  await page.waitForFunction(() => /✓ Read/.test((document.querySelector('.cal-status') || {}).textContent || ''));
  const r = await page.evaluate(() => ({ cals: YingSettings.get().calendars, st: document.querySelector('.cal-status').textContent, row: document.querySelector('[data-nav-id="cal0:change"]').closest('.srow').textContent }));
  if (r.cals.length !== 1 || r.cals[0].url !== 'https://calendar.google.com/calendar/ical/x/private-1/basic.ics') throw new Error(JSON.stringify(r.cals));
  if (r.st !== '✓ Read “Family”, 2 events in the next month') throw new Error('status: ' + r.st);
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
  if (opts.install) await page.clock.install({ time: opts.now || NOW }); else await page.clock.setFixedTime(opts.now || NOW);
  await page.route(/calendar\.google\.com/, (r) => opts.fail ? r.abort() : r.fulfill(text(/holiday/.test(decodeURIComponent(r.request().url())) ? HOLIDAY_ICS : (opts.ics || FAMILY_ICS))));
  await page.route(/site\.api\.espn\.com/, (r) => {
    const u = r.request().url();
    if (opts.fail) return r.abort();
    if (/\/summary\?event=/.test(u)) {
      if (opts.summaries) opts.summaries.push(u);
      return opts.summary ? r.fulfill(json(opts.summary(/event=([^&]+)/.exec(u)[1]))) : r.abort();
    }
    return r.fulfill(json(/seasontype=3/.test(u) ? { events: [] } : (opts.espn || NUGGETS)));
  });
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
    'Sun Dec 06 2026 19:00 Kings at Nuggets #9c6a17 tv:ALT, NBA TV',
    'Mon Dec 07 2026 14:30 Dentist #3a75c7',
    'Thu Dec 10 2026 00:00 Nuggets at Warriors #9c6a17 TBD',
    'Thu Dec 24 2026 00:00 Christmas Eve #2d8354'
  ];
  if (got.join('\n') !== want.join('\n')) throw new Error('\n' + got.join('\n'));
});

check('calendar: a failed read keeps the last events and says why', async (page) => {
  // In one session: a read works, then the internet goes away.
  await calendarPage(page, [FAMILY]);
  await page.waitForFunction(() => YingCalendar.upcoming(Date.now(), Date.now() + 30 * 864e5).length === 1);
  await page.unroute(/calendar\.google\.com/);
  await page.route(/calendar\.google\.com/, (r) => r.abort());
  await page.evaluate(() => YingCalendar.refresh(true));
  await page.waitForFunction(() => /Couldn't reach/.test(YingCalendar.status(YingSettings.get().calendars[0])));
  let u = await upcoming(page);
  if (u.length !== 1 || u[0].title !== 'Dentist') throw new Error('same session: ' + JSON.stringify(u));
  // After a restart with no internet: what an earlier session stored is shown.
  // (Stored directly: a reload right after a write can outrun Chromium saving localStorage.)
  const stored = await page.evaluate(() => localStorage.getItem('yingtv.calendar.cache.v1'));
  const fresh = await page.context().newPage();
  await fresh.route(/open-meteo\.com|calendar\.google\.com/, (r) => r.abort());
  await fresh.clock.setFixedTime(NOW);
  await fresh.addInitScript((a) => { localStorage.setItem('yingtv.settings.v1', a[0]); localStorage.setItem('yingtv.calendar.cache.v1', a[1]); },
    [JSON.stringify({ calendars: [FAMILY] }), stored]);
  await fresh.goto(URL);
  await fresh.waitForSelector('.tile.app');
  await fresh.evaluate(() => YingCalendar.refresh(true));
  await fresh.waitForFunction(() => /Couldn't reach/.test(YingCalendar.status(YingSettings.get().calendars[0])));
  u = await upcoming(fresh);
  if (u.length !== 1 || u[0].title !== 'Dentist') throw new Error('after restart: ' + JSON.stringify(u));
});

check('calendar: removing a calendar drops its events', async (page) => {
  await calendarPage(page, [FAMILY, NUGGETS_CAL]);
  await page.waitForFunction(() => YingCalendar.upcoming(Date.now(), Date.now() + 30 * 864e5).length === 3);
  await page.evaluate(() => YingSettings.change((s) => { s.calendars.splice(1, 1); }));
  const u = await upcoming(page);
  if (u.map((i) => i.title).join() !== 'Dentist') throw new Error(JSON.stringify(u));
});

/* ---------- Home: "Up next" panel and tiles beside it ---------- */
const tilesN = (n) => Array.from({ length: n }, (_, i) => ({ id: 'a' + i, name: 'App number ' + (i + 1) }));
async function homeWith(page, calendars, n, opts) {
  await page.addInitScript((a) => localStorage.setItem('yingtv.settings.v1', JSON.stringify({ calendars: a[0], tiles: a[1] })), [calendars, tilesN(n)]);
  await calendarPage(page, null, opts);
}

const grpDate = (e) => { const g = e.closest('.daygrp'); return g.querySelector('.wd').textContent + ' ' + g.querySelector('.dn').textContent; };
check('home: the panel lists what is next as colored cards under their days', async (page) => {
  await homeWith(page, [FAMILY, NUGGETS_CAL, US_HOLIDAYS], 3);
  await page.waitForFunction(() => document.querySelectorAll('#agenda .ev').length === 3, null, { timeout: 5000 }).catch(async () => { throw new Error(await page.textContent('#agenda')); });
  const rows = await page.evaluate((f) => [].map.call(document.querySelectorAll('#agenda .ev'), (e) =>
    new Function('return ' + f)()(e) + ' | ' + e.querySelector('.what').textContent + ' | ' + e.querySelector('.sub').textContent + ' | ' + e.style.backgroundColor), grpDate.toString());
  const want = [
    'Sun 6 | Kings at Nuggets | 7 PM · ALT, NBA TV | rgb(156, 106, 23)',
    'Mon 7 | Dentist | 2:30 – 3:30 PM | rgb(58, 117, 199)',
    'Thu 10 | Nuggets at Warriors | Time TBD | rgb(156, 106, 23)'
  ];   // Christmas Eve is 19 days out: past the panel's 2 weeks
  if (rows.join('\n') !== want.join('\n')) throw new Error('\n' + rows.join('\n'));
  const days = await page.evaluate(() => [[2026, 11, 5, 23], [2026, 11, 6, 0], [2026, 11, 11, 9], [2026, 11, 12, 9], [2027, 0, 1, 9], [2026, 11, 3, 9]]
    .map((a) => YingAgenda.dayLabel(new Date(a[0], a[1], a[2], a[3]).getTime(), Date.now())));
  if (days.join() !== 'Today,Tomorrow,Friday,Dec 12,Jan 1,Today') throw new Error(days.join());
  // Times read like a phone calendar: the hour alone when on the hour, AM/PM once when shared.
  const ranges = await page.evaluate(() => [[18, 0, 20, 0], [19, 0, 21, 30], [11, 0, 14, 0], [8, 0, 8, 30], [21, 0, 21, 0], [22, 0, 25, 0]].map((a) =>
    YingAgenda.timeLabel({ start: new Date(2026, 11, 8, a[0], a[1]).getTime(), end: new Date(2026, 11, 8, a[2], a[3]).getTime() })));
  if (ranges.join(' | ') !== '6 – 8 PM | 7:00 – 9:30 PM | 11 AM – 2 PM | 8:00 – 8:30 AM | 9 PM | 10 PM – 1 AM') throw new Error(ranges.join(' | '));
  await page.evaluate(() => YingSettings.change((s) => { s.clock = '24'; }));
  const r24 = await page.evaluate(() => YingAgenda.timeLabel({ start: new Date(2026, 11, 8, 18).getTime(), end: new Date(2026, 11, 8, 20).getTime() }));
  if (r24 !== '18:00 – 20:00') throw new Error(r24);
});

check('home: the panel fills its space without running past it; today is circled', async (page) => {
  const evs = [];
  for (let i = 0; i < 20; i++) evs.push('BEGIN:VEVENT', 'UID:m' + i, 'DTSTART:202612' + String(5 + (i % 6)).padStart(2, '0') + 'T' + (18 + (i % 5)) + '0000Z', 'SUMMARY:Meeting ' + i, 'END:VEVENT');
  await homeWith(page, [FAMILY], 3, { ics: ['BEGIN:VCALENDAR'].concat(evs, ['END:VCALENDAR']).join('\r\n') });
  await page.waitForFunction(() => document.querySelectorAll('#agenda .ev').length > 0);
  const n = await page.evaluate(() => document.querySelectorAll('#agenda .ev').length);
  if (n < 11 || n >= 16) throw new Error(n + ' shown');   // 20 events in the full-height column; the rest don't fit
  const first = await page.evaluate(() => { const g = document.querySelector('#agenda .daygrp'); return g.classList.contains('today') + ' ' + g.querySelector('.wd').textContent + ' ' + g.querySelector('.dn').textContent; });
  if (first !== 'true Sat 5') throw new Error(first);
  const small = await page.evaluate(() => [].filter.call(document.querySelectorAll('#agenda *'), (e) => e.children.length === 0 && e.textContent && parseFloat(getComputedStyle(e).fontSize) < 24).length);
  if (small) throw new Error(small + ' texts below 24px');
  const clipped = await page.evaluate(() => { const c = document.querySelector('#agenda .agenda-card').getBoundingClientRect(); return [].some.call(document.querySelectorAll('#agenda .ev'), (e) => e.getBoundingClientRect().bottom > c.bottom - 10); });
  if (clipped) throw new Error('events run past the panel');
});

check('home: empty panel says so', async (page) => {
  await homeWith(page, [FAMILY], 3, { ics: 'BEGIN:VCALENDAR\r\nEND:VCALENDAR' });
  await page.waitForFunction(() => /Nothing in the next 2 weeks/.test(document.getElementById('agenda').textContent));
});

/* ---------- 7-day view and the ambient line ---------- */
const MANY_ICS = (() => {
  const evs = [];
  for (let i = 0; i < 12; i++) evs.push('BEGIN:VEVENT', 'UID:w' + i, 'DTSTART:2026120' + (6 + (i % 2)) + 'T' + (15 + (i % 8)) + '0000Z', 'SUMMARY:Meeting ' + i, 'END:VEVENT');
  return ['BEGIN:VCALENDAR'].concat(evs, ['END:VCALENDAR']).join('\r\n');
})();

check('week: OK on the panel opens the next 7 days; Back returns to the panel', async (page) => {
  await homeWith(page, [FAMILY, NUGGETS_CAL], 3);
  await page.waitForFunction(() => document.querySelectorAll('#agenda .ev').length === 3);
  await page.evaluate(() => YingNav.focus(document.querySelector('.agenda-card')));
  await page.keyboard.press('Enter');
  await page.waitForSelector('.week .daygrp');
  const days = await page.evaluate(() => [].map.call(document.querySelectorAll('.week .daygrp'), (d) =>
    d.querySelector('.wd').textContent + ' ' + d.querySelector('.dn').textContent + ': ' +
    [].map.call(d.querySelectorAll('.ev, .none'), (e) => e.classList.contains('none') ? e.textContent : e.querySelector('.what').textContent + ' — ' + e.querySelector('.sub').textContent).join(' / ')));
  const want = [
    'Sat 5: Nothing planned',
    'Sun 6: Kings at Nuggets — 7 PM · ALT, NBA TV',
    'Mon 7: Dentist — 2:30 – 3:30 PM',
    'Tue 8: Nothing planned',
    'Wed 9: Nothing planned',
    'Thu 10: Nuggets at Warriors — Time TBD',
    'Fri 11: Nothing planned'
  ];
  if (days.join('\n') !== want.join('\n')) throw new Error('\n' + days.join('\n'));
  const small = await page.evaluate(() => [].filter.call(document.querySelectorAll('.week *'), (e) => e.children.length === 0 && e.textContent.trim() && parseFloat(getComputedStyle(e).fontSize) < 24).length);
  if (small) throw new Error(small + ' texts below 24px');
  await page.keyboard.press('Escape');
  const st = await page.evaluate(() => ({ open: !!document.querySelector('.week'), cur: YingNav.top().cur.getAttribute('data-nav-id') }));
  if (st.open || st.cur !== 'agenda') throw new Error(JSON.stringify(st));
});

check('week: Up and Down scroll a long week', async (page) => {
  await homeWith(page, [FAMILY], 3, { ics: MANY_ICS });
  await page.waitForFunction(() => document.querySelectorAll('#agenda .ev').length > 0);
  await page.evaluate(() => YingNav.focus(document.querySelector('.agenda-card')));
  await page.keyboard.press('Enter');
  await page.waitForSelector('.week .daygrp');
  const top = () => page.evaluate(() => document.querySelector('.week .scroller').scrollTop);
  if (await top() !== 0) throw new Error('starts scrolled');
  await page.keyboard.press('ArrowDown');
  const down = await top();
  if (!(down > 0)) throw new Error('down did not scroll');
  await page.keyboard.press('ArrowUp');
  if (await top() !== 0) throw new Error('up did not scroll back');
});

check('ambient: shows the next event within 24 hours under the clock', async (page) => {
  await page.addInitScript(() => localStorage.setItem('yingtv.settings.v1', JSON.stringify({ idleMinutes: 2, calendars: [{ kind: 'ics', url: 'https://calendar.google.com/calendar/ical/x/private-1/basic.ics' }] })));
  const soon = ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'UID:s', 'DTSTART:20261205T213000Z', 'SUMMARY:Dentist', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:a', 'DTSTART;VALUE=DATE:20261205', 'DTEND;VALUE=DATE:20261206', 'SUMMARY:Holiday', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  await calendarPage(page, null, { install: true, ics: soon });
  await page.waitForFunction(() => YingCalendar.upcoming(Date.now(), Date.now() + 864e5).length === 2);
  await page.clock.fastForward(2 * 60 * 1000 + 1000);
  const line = await page.evaluate(() => { const e = document.getElementById('next-line'); return { text: e.textContent, shown: e.offsetHeight > 0, size: parseFloat(getComputedStyle(e).fontSize) }; });
  if (line.text !== 'Next: Dentist · today 2:30 PM' || !line.shown || line.size < 24) throw new Error(JSON.stringify(line));
  await page.keyboard.press('Enter');
  if (await page.evaluate(() => document.getElementById('next-line').offsetHeight) !== 0) throw new Error('shown outside ambient mode');
  const later = await page.evaluate(() => YingAgenda.nextLine(Date.now() + 6 * 3600e3));
  if (later !== '') throw new Error('nothing within 24 h, got ' + later);
});

/* ---------- Settings: the calendar list and the holidays / team picker ---------- */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const team = (id, name, short) => ({ team: { id, displayName: name, shortDisplayName: short || name, logos: [{ href: 'https://a.espncdn.com/i/teamlogos/x/500/' + id + '.png' }] } });
const NFL_TEAMS = { sports: [{ leagues: [{ teams: [team('7', 'Denver Broncos', 'Broncos')].concat(Array.from({ length: 31 }, (_, i) => team(String(100 + i), 'Team ' + String(31 - i).padStart(2, '0')))) }] }] };
const COLLEGE_GROUPS = { groups: [{ name: 'NCAA Division I', children: [
  { name: 'Mountain West Conference', abbreviation: 'mwest', teams: [team('2005', 'Air Force Falcons', 'Air Force').team] },
  { name: 'Big 12 Conference', abbreviation: 'big12', teams: [team('38', 'Colorado Buffaloes', 'Colorado').team] }] }] };
const NCAAB_TEAMS = { sports: [{ leagues: [{ teams: [team('38', 'Colorado Buffaloes', 'Colorado'), team('2', 'Auburn Tigers', 'Auburn'), team('2005', 'Air Force Falcons', 'Air Force')] }] }] };

async function settingsWith(page, calendars, opts) {
  opts = opts || {};
  await page.route(/a\.espncdn\.com/, (r) => r.fulfill({ status: 200, body: PNG, headers: { 'Content-Type': 'image/png' } }));
  await calendarPage(page, calendars);
  await page.unroute(/site\.api\.espn\.com/);
  await page.route(/site\.api\.espn\.com/, (r) => {
    const u = r.request().url();
    if (opts.espnFail && /teams\?|groups/.test(u)) return r.abort();
    if (/football\/nfl\/teams\?/.test(u)) return r.fulfill(json(NFL_TEAMS));
    if (/mens-college-basketball\/groups/.test(u)) return r.fulfill(json(COLLEGE_GROUPS));
    if (/mens-college-basketball\/teams\?/.test(u)) return r.fulfill(json(NCAAB_TEAMS));
    return r.fulfill(json(/seasontype=3/.test(u) ? { events: [] } : NUGGETS));
  });
  await page.evaluate(() => YingSettingsUI.open());
}
const press = async (page, id) => {
  await page.waitForSelector('[data-nav-id="' + id + '"]');
  await page.evaluate((i) => YingNav.focus(document.querySelector('[data-nav-id="' + i + '"]')), id);
  await page.keyboard.press('Enter');
};
const pickNames = (page) => page.evaluate(() => [].map.call(document.querySelectorAll('.overlay:last-child .pick'), (p) => p.querySelector('.pname').textContent + (p.classList.contains('added') ? ' ✓' : '')));
const calRows = (page) => page.evaluate(() => [].map.call(document.querySelectorAll('.cal-item'), (r) =>
  r.querySelector('.dot').style.backgroundColor + ' ' + r.querySelector('.cal-name').textContent + ' | ' + r.querySelector('.cal-status').textContent));

check('settings: each calendar shows its color, name and what was read', async (page) => {
  await settingsWith(page, [FAMILY, NUGGETS_CAL, US_HOLIDAYS]);
  await page.waitForFunction(() => [].every.call(document.querySelectorAll('.cal-item .cal-status'), (e) => /✓/.test(e.textContent)) && document.querySelectorAll('.cal-item').length === 3);
  const rows = await calRows(page);
  const want = [
    'rgb(58, 117, 199) Family | ✓ Read “Family”, 1 event in the next month',
    'rgb(156, 106, 23) Denver Nuggets | ✓ 2 games in the next month',
    'rgb(45, 131, 84) US holidays | ✓ Read “Holidays in United States”, 1 event in the next month'
  ];
  if (rows.join('\n') !== want.join('\n')) throw new Error('\n' + rows.join('\n'));
  await press(page, 'cal1:remove');
  await page.waitForFunction(() => document.querySelectorAll('.cal-item').length === 2);
  if (await page.evaluate(() => YingSettings.get().calendars.map((c) => c.kind).join()) !== 'ics,holiday') throw new Error('remove');
});

check('settings: the two add buttons open the address screen and the picker', async (page) => {
  await settingsWith(page, []);
  await press(page, 'add-cal');
  if (await page.textContent('.overlay:last-child h2') !== 'Add a calendar') throw new Error('address screen');
  await page.keyboard.press('Escape');
  if (await page.evaluate(() => YingNav.depth()) !== 2) throw new Error('back did not return to Settings');
  await press(page, 'add-pub');
  const names = await pickNames(page);
  if (names.join() !== 'Holidays,NFL,MLB,NBA,NHL,WNBA,MLS,College') throw new Error(names.join());
});

check('picker: holidays list 16; adding one returns to Settings with it listed', async (page) => {
  await settingsWith(page, [US_HOLIDAYS]);
  await press(page, 'add-pub');
  await press(page, 'pub:holidays');
  const names = await pickNames(page);
  if (names.length !== 16 || names[0] !== 'US holidays ✓' || names.indexOf('Christian holidays') < 0) throw new Error(names.join());
  await press(page, 'hol:en.christian');
  await page.waitForFunction(() => YingNav.depth() === 2);
  const c = await page.evaluate(() => YingSettings.get().calendars[1]);
  if (JSON.stringify(c) !== JSON.stringify({ kind: 'holiday', id: 'en.christian', name: 'Christian holidays' })) throw new Error(JSON.stringify(c));
  await page.waitForFunction(() => /Christian holidays/.test(document.querySelector('.settings').textContent));
});

check('picker: a league lists its teams A to Z with logos; adding one stores it', async (page) => {
  await settingsWith(page, []);
  await press(page, 'add-pub');
  await press(page, 'pub:nfl');
  await page.waitForFunction(() => document.querySelectorAll('.overlay:last-child .pick').length === 32);
  const names = await pickNames(page);
  const sorted = names.slice().sort((a, b) => a.localeCompare(b));
  if (names.join() !== sorted.join() || names[0] !== 'Denver Broncos') throw new Error(names.slice(0, 3).join());
  const logo = await page.getAttribute('[data-nav-id="team:7"] img', 'src');
  if (logo !== 'https://a.espncdn.com/i/teamlogos/x/500/7.png') throw new Error('logo ' + logo);
  await press(page, 'team:7');
  await page.waitForFunction(() => YingNav.depth() === 2);
  const c = await page.evaluate(() => YingSettings.get().calendars[0]);
  if (JSON.stringify(c) !== JSON.stringify({ kind: 'espn', sport: 'football', league: 'nfl', team: '7', name: 'Denver Broncos', short: 'Broncos' })) throw new Error(JSON.stringify(c));
  await press(page, 'add-pub');
  await press(page, 'pub:nfl');
  await page.waitForSelector('[data-nav-id="team:7"].added');
});

check('picker: college goes conference, school, then sport; every school is reachable', async (page) => {
  await settingsWith(page, []);
  await press(page, 'add-pub');
  await press(page, 'pub:college');
  await page.waitForSelector('[data-nav-id="conf:other"]');
  const confs = await pickNames(page);
  if (confs.join() !== 'Big 12 Conference,Mountain West Conference,Other schools') throw new Error(confs.join());
  await press(page, 'conf:other');
  await page.waitForSelector('[data-nav-id="school:2"]');
  if ((await pickNames(page)).join() !== 'Auburn Tigers') throw new Error('other: ' + (await pickNames(page)).join());
  await page.keyboard.press('Escape');
  await press(page, 'conf:big12');
  await press(page, 'school:38');
  const sports = await pickNames(page);
  if (sports.join() !== "Football,Men's basketball") throw new Error(sports.join());
  await press(page, 'sport:basketball');
  await page.waitForFunction(() => YingNav.depth() === 2);
  const c = await page.evaluate(() => YingSettings.get().calendars[0]);
  if (JSON.stringify(c) !== JSON.stringify({ kind: 'espn', sport: 'basketball', league: 'mens-college-basketball', team: '38', name: "Colorado Buffaloes men's basketball", short: 'Colorado' })) throw new Error(JSON.stringify(c));
});

check('picker: a failed team list says so', async (page) => {
  await settingsWith(page, [], { espnFail: true });
  await press(page, 'add-pub');
  await press(page, 'pub:nba');
  await page.waitForFunction(() => /Couldn't get the list of teams/.test(document.querySelector('.overlay:last-child').textContent));
});

check('settings: limits — the list says when it is full, and private addresses stop at 3', async (page) => {
  const eight = [FAMILY, US_HOLIDAYS].concat(Array.from({ length: 6 }, (_, i) => ({ kind: 'espn', sport: 'football', league: 'nfl', team: String(i + 1), name: 'T' + i })));
  await settingsWith(page, eight);
  await page.waitForFunction(() => /full/.test(document.querySelector('.settings').textContent));
  if (await page.$('[data-nav-id="add-cal"], [data-nav-id="add-pub"]')) throw new Error('add buttons shown at 8');
  await page.evaluate(() => YingSettings.change((s) => { s.calendars = [0, 1, 2].map((i) => ({ kind: 'ics', url: 'https://calendar.google.com/' + i + '/basic.ics' })); }));
  await press(page, 'add-cal');
  await page.waitForFunction(() => /3 Google/.test(document.getElementById('toast').textContent));
  if (await page.evaluate(() => YingNav.depth()) !== 2) throw new Error('opened the address screen');
});

/* ---------- Fixes from the final review ---------- */
check('review: a TBD game in daylight-saving months stays on its own day', async (page) => {
  // ESPN dates an untimed game at midnight Eastern: 04:00Z in summer, 05:00Z in winter.
  const espn = { events: [game('s1', '2026-09-12T04:00Z', 'Colorado', 'Nebraska', false, []), game('s2', '2026-09-19T04:00Z', 'Colorado', 'Utah', false, [])] };
  await calendarPage(page, [NUGGETS_CAL], { espn, now: new Date('2026-09-10T16:00:00Z') });
  await page.waitForFunction(() => YingCalendar.upcoming(Date.now(), Date.now() + 30 * 864e5).length === 2);
  const u = await upcoming(page);
  const got = u.map((i) => i.when + (i.tbd ? ' TBD' : '')).join(', ');
  if (got !== 'Sat Sep 12 2026 00:00 TBD, Sat Sep 19 2026 00:00 TBD') throw new Error(got);
});

check('review: Change never shows the whole secret address', async (page) => {
  await calendarPage(page, [FAMILY]);
  await page.evaluate(() => YingSettingsUI.open());
  await press(page, 'cal0:change');
  const st = await page.evaluate(() => ({ v: document.querySelector('.field').value, text: document.querySelector('.overlay:last-child').textContent }));
  if (st.v !== '' || /private-1/.test(st.text)) throw new Error(JSON.stringify(st));
  if (!/calendar\.google\.com\/…\/basic\.ics/.test(st.text)) throw new Error('no short form shown: ' + st.text);
});

check('review: a calendar whose file breaks the reader says so instead of reading forever', async (page) => {
  await calendarPage(page, [FAMILY], { ics: 'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:a\r\nDTSTART;TZID=constructor:20261210T090000\r\nRRULE:FREQ=DAILY;COUNT=2\r\nSUMMARY:x\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nUID:a\r\nRECURRENCE-ID;TZID=constructor:20261210T090000\r\nDTSTART:20261210T100000Z\r\nSUMMARY:y\r\nEND:VEVENT\r\nEND:VCALENDAR' });
  await page.waitForFunction(() => { const t = YingCalendar.status(YingSettings.get().calendars[0]); return t && t !== 'Reading…'; }, null, { timeout: 5000 });
});

/* ---------- Live scores ---------- */
const summary = (state, detail, away, home) => ({ header: { competitions: [{ status: { type: { state, shortDetail: detail } },
  competitors: [{ homeAway: 'home', score: String(home) }, { homeAway: 'away', score: String(away) }] }] } });
const firstCard = (page) => page.evaluate(() => { const e = document.querySelector('#agenda .ev'); return e ? e.querySelector('.what').textContent + ' | ' + e.querySelector('.sub').textContent : ''; });
const GAME_NIGHT = new Date('2026-12-07T03:00:00Z');   // Sun Dec 6, 8 PM in Denver; Kings at Nuggets began at 7

check('scores: a game on now shows its score and clock, on the card and the ambient line', async (page) => {
  const asked = [];
  await homeWith(page, [NUGGETS_CAL], 3, { now: GAME_NIGHT, install: true, summaries: asked, summary: () => summary('in', '3rd Qtr 5:12', 80, 88) });
  await page.waitForFunction(() => /80/.test((document.querySelector('#agenda .ev .what') || {}).textContent || ''));
  const c = await firstCard(page);
  if (c !== 'Kings 80 · Nuggets 88 | 3rd Qtr 5:12 · ALT, NBA TV') throw new Error(c);
  if (!/summary\?event=g1$/.test(asked[0]) || !/basketball\/nba\//.test(asked[0])) throw new Error(asked[0]);
  const line = await page.evaluate(() => YingAgenda.nextLine());
  if (line !== 'Now: Kings 80 · Nuggets 88 · 3rd Qtr 5:12') throw new Error(line);
  const wk = await page.evaluate(() => { YingAgenda.openWeek(); return document.querySelector('.week .ev .what').textContent; });
  if (wk !== 'Kings 80 · Nuggets 88') throw new Error('week: ' + wk);
});

check('scores: a game running long stays; a finished one keeps its final until midnight and stops asking', async (page) => {
  const asked = [];
  let state = 'in';
  await homeWith(page, [NUGGETS_CAL], 3, { now: new Date('2026-12-07T05:30:00Z'), install: true, summaries: asked,
    summary: () => state === 'in' ? summary('in', '2OT 1:10', 120, 121) : summary('post', 'Final/2OT', 124, 127) });
  await page.waitForFunction(() => /121/.test((document.querySelector('#agenda .ev .what') || {}).textContent || ''));   // 3.5 h after the start
  state = 'post';
  await page.clock.fastForward(61 * 1000);
  await page.waitForFunction(() => /Final/.test((document.querySelector('#agenda .ev .sub') || {}).textContent || ''));
  const c = await firstCard(page);
  if (c !== 'Kings 124 · Nuggets 127 | Final/2OT') throw new Error(c);
  const n = asked.length;
  await page.clock.fastForward(5 * 60 * 1000);
  if (asked.length !== n) throw new Error('still asking after the final: ' + (asked.length - n));
  const after = await page.evaluate(() => YingCalendar.upcoming(Date.parse('2026-12-07T07:30:00Z'), Date.parse('2026-12-08T07:00:00Z')).map((i) => i.title).join());
  if (/Kings/.test(after)) throw new Error('still there after midnight: ' + after);
});

check('scores: nothing is asked while no game is on', async (page) => {
  const asked = [];
  await homeWith(page, [NUGGETS_CAL], 3, { install: true, summaries: asked, summary: () => summary('in', 'x', 1, 2) });
  await page.waitForFunction(() => document.querySelectorAll('#agenda .ev').length === 2);
  await page.clock.fastForward(5 * 60 * 1000);
  if (asked.length) throw new Error(asked.length + ' summary requests');
});

check('scores: a final score already in the schedule is shown', async (page) => {
  const done = game('g9', '2026-12-07T02:00Z', 'Kings', 'Nuggets', true, ['ALT']);
  done.competitions[0].status = { type: { state: 'post', shortDetail: 'Final' } };
  done.competitions[0].competitors[0].score = { value: 107, displayValue: '107' };
  done.competitions[0].competitors[1].score = { value: 98, displayValue: '98' };
  await homeWith(page, [NUGGETS_CAL], 3, { now: new Date('2026-12-07T05:30:00Z'), espn: { events: [done] } });
  await page.waitForFunction(() => document.querySelectorAll('#agenda .ev').length === 1);
  const c = await firstCard(page);
  if (c !== 'Kings 98 · Nuggets 107 | Final') throw new Error(c);
});

check('scores: a game the TV last saw in progress drops off 8 hours after its start', async (page) => {
  const on = game('g9', '2026-12-07T02:00Z', 'Kings', 'Nuggets', true, ['ALT']);
  on.competitions[0].status = { type: { state: 'in', shortDetail: '3rd 5:12' } };
  on.competitions[0].competitors[0].score = { displayValue: '80' };
  on.competitions[0].competitors[1].score = { displayValue: '88' };
  await homeWith(page, [NUGGETS_CAL], 3, { now: new Date('2026-12-07T10:30:00Z'), espn: { events: [on] } });
  await page.waitForFunction(() => document.querySelector('#agenda .ev, #agenda .none'));
  const shown = await page.evaluate(() => YingCalendar.upcoming(Date.now(), Date.now() + 864e5).map((i) => i.title).join());
  if (/Kings/.test(shown)) throw new Error('stale live game still shown: ' + shown);
});

check('scores: a late game that ends after midnight still shows its final', async (page) => {
  let state = 'in';
  // 9:30 PM tip in Denver; it is now 12:40 AM and the game is in overtime.
  const late = { team: { displayName: 'Denver Nuggets' }, events: [game('g7', '2026-12-07T04:30Z', 'Kings', 'Nuggets', true, ['ALT'])] };
  await homeWith(page, [NUGGETS_CAL], 3, { now: new Date('2026-12-07T07:40:00Z'), install: true, espn: late,
    summary: () => state === 'in' ? summary('in', 'OT 0:40', 120, 121) : summary('post', 'Final/OT', 122, 125) });
  await page.waitForFunction(() => /121/.test((document.querySelector('#agenda .ev .what') || {}).textContent || ''));
  state = 'post';
  await page.clock.fastForward(61 * 1000);
  await page.waitForFunction(() => /Final/.test((document.querySelector('#agenda .ev .sub') || {}).textContent || ''), null, { timeout: 5000 });
});

/* ---------- Seasonal touches ---------- */
const clocked = new WeakSet();
async function seasonPage(page, when, settings) {
  await page.addInitScript((s) => localStorage.setItem('yingtv.settings.v1', JSON.stringify(s)), settings || {});
  if (clocked.has(page)) await page.clock.setSystemTime(when); else { clocked.add(page); await page.clock.install({ time: when }); }
  await page.goto(URL);
  await page.waitForSelector('.tile.app');
}
// Which peaks have snow showing, and how far down peak 1's snow reaches.
const capShown = (page) => page.evaluate(() => { const vis = [].filter.call(document.querySelectorAll('#scenery polygon.cap-lit'), (p) => p.parentNode.getAttribute('display') !== 'none');
  const peaks = vis.map((p) => +p.getAttribute('data-peak')).filter((v, i, a) => a.indexOf(v) === i).sort();
  const deep = Math.max.apply(null, vis.filter((p) => p.getAttribute('data-peak') === '1').map((p) => Math.max.apply(null, p.getAttribute('points').trim().split(/\s+/).map((q) => +q.split(',')[1]))));
  return peaks.join(',') + '/' + Math.round(deep); });
// All year: peaks 0 and 1, peak 1's snow down to 330 + 120*1.08 ≈ 460. Winter: peaks 0-4, down to 330 + 185*1.08 ≈ 530.
const YEAR = '0,1/460', WINTER = '0,1,2,3,4/530';
const bursts = (page) => page.evaluate(() => document.querySelectorAll('#fireworks .burst').length);

const mix = (a, b, t) => { const c = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); const x = c(a), y = c(b);
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };

check('scenery: seven folded peaks, no trees, ground below the panels', async (page) => {
  const r = await page.evaluate(() => {
    const s = document.getElementById('scenery'), g = s.querySelector('rect.ground');
    const low = Math.max.apply(null, ['.settings-row', '#agenda .agenda-card', '#weather-cards'].map((q) => document.querySelector(q).getBoundingClientRect().bottom));
    return { lit: s.querySelectorAll('polygon.lit').length, dark: s.querySelectorAll('polygon.dark').length, paths: s.querySelectorAll('path').length,
      circles: s.querySelectorAll('circle').length, ids: s.querySelectorAll('[id]').length, gy: g && +g.getAttribute('y'), gh: g && +g.getAttribute('height'), low };
  });
  if (r.lit !== 7 || r.dark !== 7 || r.paths !== 0 || r.circles !== 170 || r.ids !== 0) throw new Error(JSON.stringify(r));
  if (r.gy !== 1036 || r.gh !== 44 || r.low > r.gy - 20) throw new Error('ground ' + JSON.stringify(r));
});

check('scenery: the day palette, faces lit on the left and shaded on the right', async (page) => {
  await page.goto(URL + '?sky=day'); await page.waitForSelector('.tile.app');
  const r = await page.evaluate(() => { const s = document.getElementById('scenery'), f = (q) => s.querySelector(q) && s.querySelector(q).getAttribute('fill');
    const lit1 = s.querySelector('polygon.lit[data-peak="1"]');
    return { sky: f('rect.sky'), ground: f('rect.ground'), lit1: f('polygon.lit[data-peak="1"]'), dark1: f('polygon.dark[data-peak="1"]'),
      lit5: f('polygon.lit[data-peak="5"]'), pts: lit1 && lit1.getAttribute('points'),
      dark: document.documentElement.classList.contains('sky-dark'), stars: +s.querySelector('g').getAttribute('opacity') }; });
  if (r.sky !== '#5c8ccf' || r.ground !== '#1b2a42' || r.lit1 !== '#93b3dd' || r.dark1 !== mix('#93b3dd', '#16284f', 0.16)) throw new Error(JSON.stringify(r));
  if (r.lit5 !== mix('#93b3dd', '#2d4669', 0.93) || (r.pts || '').replace(/\s+/g, ' ').trim() !== '780,1080 1380,330 1380,1080' || r.dark || r.stars !== 0) throw new Error(JSON.stringify(r));
});

check('scenery: between dawn and day every color is a real color', async (page) => {
  // 20 minutes after sunrise: between the dawn and day palettes.
  const fills = await page.evaluate(() => { const rise = Date.now() - 20 * 60000; YingScenery.setMode('auto'); YingScenery.update({ sunrise: rise, sunset: rise + 9 * 3600000 });
    return [].map.call(document.querySelectorAll('#scenery > rect, #scenery polygon.lit, #scenery polygon.dark'), (e) => e.getAttribute('fill')); });
  const bad = fills.filter((f) => !/^#[0-9a-f]{6}$/.test(f || ''));
  if (fills.length < 16 || bad.length || fills.indexOf('#5c8ccf') >= 0 || fills.indexOf('#6a6899') >= 0) throw new Error('fills ' + fills.slice(0, 4) + ' bad ' + bad);
});

check('scenery: the Settings thumbnails show the new peaks in today\'s colors', async (page) => {
  // Snowfall and Rain drift the live #scenery itself (the drift checks); the picker's stills clone it.
  await page.evaluate(() => YingSettingsUI.openScenePicker());
  const r = await page.evaluate(() => { const m = document.querySelector('.mini-scenery'), live = document.getElementById('scenery'), sky = (e) => e.querySelector('rect.sky');
    return m && { n: m.querySelectorAll('polygon.lit').length, sky: sky(m) && sky(m).getAttribute('fill'), live: sky(live) && sky(live).getAttribute('fill') }; });
  if (!r || r.n !== 7 || !r.sky || r.sky !== r.live) throw new Error(JSON.stringify(r));
});

check('scenery: every snowcap\'s outer corners lie on its peak\'s slopes', async (page) => {
  const bad = await page.evaluate(() => { YingScenery.setSnowcaps(true); const out = [], caps = document.querySelectorAll('#scenery polygon.cap-lit, #scenery polygon.cap-dark');
    if (caps.length !== 14) out.push(caps.length + ' cap faces');
    [].forEach.call(caps, (c) => {
      const i = c.getAttribute('data-peak'), pk = document.querySelector('#scenery polygon.lit[data-peak="' + i + '"]').getAttribute('points').trim().split(/\s+/).map((q) => q.split(',').map(Number));
      const l = pk[0], top = pk[1], k = (top[0] - l[0]) / (l[1] - top[1]), pts = c.getAttribute('points').trim().split(/\s+/).map((q) => q.split(',').map(Number));
      const lit = c.classList.contains('cap-lit'), corner = lit ? pts[1] : pts[3], want = top[0] + (lit ? -1 : 1) * k * (corner[1] - top[1]);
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
  // At night, turn them on again from Settings: the winter caps come back in tonight's colors.
  await page.evaluate(() => YingSettings.change((s) => { s.sky = 'night'; }));   // Always night
  await page.evaluate(() => { YingSettingsUI.open(); });
  await page.waitForSelector('[data-nav-id="seasonal:true"]');
  await page.evaluate(() => YingNav.focus(document.querySelector('[data-nav-id="seasonal:true"]')));
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.getElementById('countdown').textContent === 'Christmas in 20 days');
  if (await capShown(page) !== WINTER) throw new Error('snowcaps did not come back: ' + await capShown(page));
  const c = await page.evaluate(() => [].map.call(document.querySelectorAll('#scenery .snowcap polygon.cap-lit'), (p) => [document.querySelector('#scenery polygon.lit[data-peak="' + p.getAttribute('data-peak') + '"]').getAttribute('fill'), p.getAttribute('fill')]));
  const wrong = c.filter(([lit, cap]) => cap !== mix(lit, '#aebdd6', 0.85));
  if (!c.length || wrong.length) throw new Error('cap colors ' + JSON.stringify(wrong));
});

check('seasons: fireworks on the night of July 4th, bounded, and never under a scene', async (page) => {
  await seasonPage(page, new Date('2026-07-05T03:30:00Z'));   // 9:30 PM in Denver
  await page.clock.fastForward(10 * 1000);
  if (!(await bursts(page) > 0)) throw new Error('no fireworks');
  await page.clock.fastForward(90 * 1000);
  const n = await bursts(page);
  if (n > 4) throw new Error(n + ' bursts piled up');
  const small = await page.evaluate(() => [].filter.call(document.querySelectorAll('#fireworks *'), (e) => /gradient/.test(getComputedStyle(e).backgroundImage)).length);
  if (small) throw new Error('gradients');
  await page.evaluate(() => YingScenes.start('snow'));
  await page.clock.fastForward(5 * 1000);
  if (await bursts(page)) throw new Error('fireworks under a scene');
});

check('seasons: no fireworks on an ordinary night or after 1 AM on New Year\'s Day', async (page) => {
  for (const when of ['2026-07-04T20:00:00Z', '2027-01-01T09:00:00Z', '2026-12-06T04:00:00Z']) {
    await seasonPage(page, new Date(when));
    await page.clock.fastForward(10 * 1000);
    if (await bursts(page)) throw new Error('fireworks at ' + when);
  }
  await seasonPage(page, new Date('2027-01-01T07:30:00Z'));   // 12:30 AM on New Year's Day
  await page.clock.fastForward(10 * 1000);
  if (!(await bursts(page) > 0)) throw new Error('no New Year fireworks');
});

check('sky: before any weather, sunrise and sunset are worked out from the first city', async (page) => {
  // Golden, CO on December 5: sunrise 7:06 AM, sunset 4:37 PM (MST, UTC-7).
  const r = await page.evaluate(() => YingScenery.estimate(Date.parse('2026-12-05T20:00:00Z')));
  const off = (got, want) => Math.abs(got - Date.parse(want)) / 60000;
  if (!r || off(r.sunrise, '2026-12-05T14:06:00Z') > 5 || off(r.sunset, '2026-12-05T23:37:00Z') > 5) {
    throw new Error('estimate: ' + (r ? new Date(r.sunrise).toISOString() + ' / ' + new Date(r.sunset).toISOString() : 'null'));
  }
});

check('lists: a long list fades at the bottom until it reaches the end', async (page) => {
  await page.evaluate(() => YingSettingsUI.open());
  const more = () => page.evaluate(() => document.querySelector('.overlay .scroller').classList.contains('more'));
  if (!(await more())) throw new Error('no fade with more below');
  await page.evaluate(() => { const s = document.querySelector('.overlay .scroller'); s.scrollTop = s.scrollHeight; });
  await page.waitForFunction(() => !document.querySelector('.overlay .scroller').classList.contains('more'));
});

check('night sky: tiles and weather cards step lighter, focus unchanged', async (page) => {
  await page.evaluate(() => { YingScenery.setMode('night'); YingScenery.update(null); });
  await page.waitForTimeout(400);   // let the 180ms focus and color transitions finish
  const r = await page.evaluate(() => {
    const bg = (sel) => getComputedStyle(document.querySelector(sel)).backgroundColor;
    return { dark: document.documentElement.classList.contains('sky-dark'), tile: bg('.tile.app:not(.focused)'), wx: bg('.wx'), focused: bg('.tile.app.focused') };
  });
  if (!r.dark) throw new Error('no sky-dark class at night');
  if (r.tile !== 'rgba(30, 43, 64, 0.82)' || r.wx !== 'rgba(30, 43, 64, 0.82)') throw new Error('surfaces: ' + r.tile + ' ' + r.wx);
  if (r.focused !== 'rgba(34, 50, 74, 0.92)') throw new Error('focused tile changed: ' + r.focused);
});

check('panels: slightly see-through, the focused one nearly solid', async (page) => {
  await page.goto(URL + '?sky=day'); await page.waitForSelector('.tile.app'); await page.waitForTimeout(400);
  const r = await page.evaluate(() => { const bg = (q) => getComputedStyle(document.querySelector(q)).backgroundColor;
    return { tile: bg('.tile.app:not(.focused)'), wx: bg('.wx'), pill: bg('#scenes-btn'), focused: bg('.tile.app.focused'), dark: document.documentElement.classList.contains('sky-dark') }; });
  if (r.dark || r.tile !== 'rgba(23, 33, 49, 0.8)' || r.wx !== r.tile || r.pill !== r.tile || r.focused !== 'rgba(34, 50, 74, 0.92)') throw new Error(JSON.stringify(r));
});

check('scenes: the corner clock has a dark backing so it reads on sand and snow', async (page) => {
  await page.evaluate(() => YingScenes.start('aquarium'));
  const bg = await page.evaluate(() => getComputedStyle(document.querySelector('#scene .scene-clock')).backgroundColor);
  const a = /rgba\(\d+, \d+, \d+, ([\d.]+)\)/.exec(bg);
  if (!a || +a[1] < 0.4) throw new Error('backing: ' + bg);
});

check('lists: moving down, the focused row stays clear of the bottom fade', async (page) => {
  await page.evaluate(() => YingSettingsUI.open());
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('ArrowDown');
    const r = await page.evaluate(() => {
      const s = document.querySelector('.overlay .scroller'), f = document.querySelector('.overlay .focused');
      const sb = s.getBoundingClientRect(), fb = f.getBoundingClientRect();
      return { more: s.classList.contains('more'), fadeTop: sb.bottom - sb.height * 0.16, bottom: fb.bottom, id: f.getAttribute('data-nav-id') };
    });
    if (r.more && r.bottom > r.fadeTop) throw new Error(r.id + ' reaches into the fade: ' + Math.round(r.bottom) + ' > ' + Math.round(r.fadeTop));
  }
});

check('no weather: the status stays up while a weather card is highlighted', async (page) => {
  await page.waitForFunction(() => /No connection/.test(document.getElementById('weather-status').textContent));
  await page.keyboard.press('ArrowLeft');   // the weather is left of the apps
  const r = await page.evaluate(() => ({
    focus: document.querySelector('.wx.focused') !== null,
    status: getComputedStyle(document.getElementById('weather-status')).display,
    hint: getComputedStyle(document.querySelector('.weather-hint')).display
  }));
  if (!r.focus) throw new Error('no weather card focused');
  if (r.status === 'none' || r.hint !== 'none') throw new Error('status ' + r.status + ', hint ' + r.hint);
});

check('weather: after a first load, a city without data says so on its card', async (page) => {
  await page.unroute(/open-meteo\.com/);
  const one = (lat) => ({ latitude: lat, utc_offset_seconds: -25200, current: { temperature_2m: 5, weather_code: 0, is_day: 1 },
    daily: { time: ['2026-12-05'], weather_code: [0], temperature_2m_max: [8], temperature_2m_min: [-2], precipitation_probability_max: [0], sunrise: ['2026-12-05T07:06'], sunset: ['2026-12-05T16:37'] } });
  // The answer leaves out the second city.
  await page.route(/open-meteo\.com/, (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify([one(39.7), {}, one(39.1)]) }));
  await page.reload();
  await page.waitForFunction(() => /Updated/.test(document.getElementById('weather-status').textContent));
  const cards = await page.evaluate(() => [].map.call(document.querySelectorAll('.wx'), (c) => c.textContent));
  if (!/Loading/.test(cards[1])) throw new Error('second card: ' + cards[1]);
  if (/Loading|No connection/.test(cards[0] + cards[2])) throw new Error('loaded cards: ' + cards[0] + ' | ' + cards[2]);
});

check('sky: in polar night, the offline sky stays night', async (page) => {
  const r = await page.evaluate(() => {
    const get = YingSettings.get, s = get();
    YingSettings.get = () => Object.assign({}, s, { cities: [{ name: 'Tromso', lat: 69.65, lon: 18.96 }] });
    const e = YingScenery.estimate(Date.parse('2026-12-20T11:00:00Z'));
    YingSettings.get = get;
    return e;
  });
  if (!r || r.polar !== 'night') throw new Error('estimate: ' + JSON.stringify(r));
});

/* ---------- Photo albums ---------- */
const ALBUM = 'https://photos.app.goo.gl/AbC123xyz';
const albumHtml = (n, title) => '<html><head><meta property="og:title" content="' + title + '"><title>' + title + ' - Google Photos</title></head><body>' +
  '<img src="https://lh3.googleusercontent.com/a/ACg8ocOwner=s64">' +   // the owner's picture: not a photo
  '<script>AF_initDataCallback({data:[null,[' + Array.from({ length: n }, (_, i) =>
    '["AF1Qip' + i + '",["https://lh3.googleusercontent.com/pw/AP1GczP' + i + '",4032,3024,null,null,null,null,null,[1]]]').join(',') +
  '],["https://lh3.googleusercontent.com/pw/AP1GczP0=w600-h400",600,400]]});</script></body></html>';
// Shaped like Google's real share page: the album's data under 'ds:1', the first photos, a
// 'more' token, and the album's info with its photo count at [21].
const realAlbumHtml = (n, total, title) => {
  const info = []; info[1] = title; info[21] = total;
  const data = [null, Array.from({ length: n }, (_, i) => ['AF1Qip' + i, ['https://lh3.googleusercontent.com/pw/AP1GczP' + i, 4032, 3024], 1789594854000 - i]),
    total > n ? 'more-token' : '', info.map((x) => (x === undefined ? null : x))];
  info[4] = ['https://lh3.googleusercontent.com/pw/AP1GczCOVER', 600, 400];   // the cover: not a listed photo
  data[3][4] = info[4];
  return '<html><head><meta property="og:title" content="' + title + '"></head><body><script nonce="x">AF_initDataCallback({key: \'ds:0\', hash: \'1\', data:[], sideChannel: {}});</script>' +
    '<script nonce="x">AF_initDataCallback({key: \'ds:1\', hash: \'2\', data:' + JSON.stringify(data) + ', sideChannel: {}});</script></body></html>';
};
const COLORS = ['#3b6ea8', '#a8573b', '#3ba866', '#8a3ba8', '#a89a3b', '#3ba8a0', '#a83b6e'];
const photoSvg = (i) => '<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1200"><rect width="1600" height="1200" fill="' + COLORS[i % COLORS.length] + '"/>' +
  '<text x="800" y="660" font-size="200" text-anchor="middle" fill="#fff" font-family="sans-serif">Photo ' + i + '</text></svg>';
// Like Google: a request a page makes from another site (Sec-Fetch-Site: cross-site) gets a 403.
// With opts.tv (the default), a stand-in for the TV's download service fetches the page from
// Node instead, as the real one does outside the browser, into a stand-in temp folder.
async function albumPage(page, albums, opts) {
  opts = opts || {};
  opts.reads = 0;
  const pageFor = () => opts.html || albumHtml(opts.n || 3, 'Beach &amp; Mountains');
  await page.route(/photos\.app\.goo\.gl|photos\.google\.com/, (r) => {
    // Playwright sees requests before Chromium adds Sec-Fetch-Site; a page's cross-site request
    // always carries Origin, though, and the download service sends none.
    if (r.request().headers().origin) return r.fulfill({ status: 403, body: 'Error 403 (Forbidden)!!1', headers: { 'Access-Control-Allow-Origin': '*' } });
    opts.reads++;
    return opts.fail ? r.abort() : r.fulfill(text(pageFor()));
  });
  await page.route(/lh3\.googleusercontent\.com/, (r) => {
    const m = /AP1GczP(\d+)/.exec(r.request().url());
    if (!m || (opts.broken || []).indexOf(+m[1]) >= 0) return r.fulfill({ status: 404, body: '' });
    return r.fulfill({ status: 200, body: photoSvg(+m[1]), headers: { 'Content-Type': 'image/svg+xml' } });
  });
  if (opts.tv !== false) {
    await page.exposeFunction('__download', (url) => { opts.reads++; opts.lastUrl = url; return opts.fail ? null : pageFor(); });
    await page.addInitScript(() => {
      const files = window.__files = {};
      window.tizen = {
        DownloadRequest: function (url, dest, name) { this.url = url; this.destination = dest; this.fileName = name; },
        download: {
          start(req, l) {
            window.__download(req.url).then((body) => {
              if (body === null) { l.onfailed(1, { name: 'NetworkError' }); return; }
              files[req.destination + '/' + req.fileName] = body;
              l.oncompleted(1, '/opt/usr/home/owner/apps_rw/YngTvLnchr/tmp/' + req.fileName);
            });
            return 1;
          },
          cancel() {}
        },
        filesystem: {
          openFile(path) {   // like Tizen 5+: a virtual path such as wgt-private-tmp/x.html
            if (!(path in files)) throw new Error('NotFoundError');
            return { readString: () => files[path], close() {} };
          },
          deleteFile(path) { delete files[path]; }
        }
      };
    });
  }
  if (opts.install) await page.clock.install();
  if (albums) await page.addInitScript((a) => localStorage.setItem('yingtv.settings.v1', JSON.stringify(a)), albums);
  await page.goto(URL);
  await page.waitForSelector('.tile.app');
  return opts;
}
const shownPhoto = (page) => page.evaluate(() => { const e = document.querySelector('#scene .photo.on'); return e ? /AP1GczP(\d+)=w1920-h1080/.exec(e.src)[1] : null; });
async function waitPhoto(page, prev) {
  for (let i = 0; i < 50; i++) { const p = await shownPhoto(page); if (p !== null && p !== prev) return p; await page.waitForTimeout(50); }
  throw new Error('no new photo after ' + prev + '; message: ' + await page.evaluate(() => (document.querySelector('.photo-msg') || {}).textContent));
}
async function slides(page, n) {
  const seen = [await waitPhoto(page, null)];
  for (let i = 1; i < n; i++) { await page.clock.runFor(15000); seen.push(await waitPhoto(page, seen[i - 1])); }
  return seen;
}

check('albums: a pasted share link is cleaned, others are dropped, and the list stops at 6', async (page) => {
  const r = await page.evaluate(() => {
    YingSettings.change((s) => {
      s.albums = [{ url: 'Check out my album! https://photos.app.goo.gl/AbC123xyz', shuffle: true }, { url: 'https://photos.app.goo.gl/AbC123xyz' },
        { url: 'https://photos.google.com/share/AF1QipX?key=abc' }, { url: 'https://example.com/a' }, { url: 'photos.app.goo.gl/nohttps' },
        { url: 'http://photos.app.goo.gl/b1' }].concat([2, 3, 4, 5, 6].map((i) => ({ url: 'https://photos.app.goo.gl/x' + i })));
    });
    return YingSettings.get().albums;
  });
  const urls = r.map((a) => a.url).join(' ');
  if (urls !== 'https://photos.app.goo.gl/AbC123xyz https://photos.google.com/share/AF1QipX?key=abc https://photos.app.goo.gl/b1 https://photos.app.goo.gl/x2 https://photos.app.goo.gl/x3 https://photos.app.goo.gl/x4') throw new Error(urls);
  if (r[0].shuffle !== true || r[1].shuffle !== false) throw new Error('shuffle: ' + JSON.stringify(r.slice(0, 2)));
});

check('albums: ambient mode can show an album only while it is in the list', async (page) => {
  const r = await page.evaluate((u) => {
    const id = YingSettings.albumId(u), out = [];
    YingSettings.change((s) => { s.ambientShows = id; }); out.push(YingSettings.get().ambientShows);
    YingSettings.change((s) => { s.albums = [{ url: u }]; s.ambientShows = id; }); out.push(YingSettings.get().ambientShows === id);
    YingSettings.change((s) => { s.albums = []; }); out.push(YingSettings.get().ambientShows);
    return out;
  }, ALBUM);
  if (r.join() !== 'clock,true,clock') throw new Error(r.join());
});

check('albums: the page is read for its photos and title', async (page) => {
  const r = await page.evaluate((h) => YingPhotos.parse(h), albumHtml(4, 'Kids &#39;26 &amp; more'));
  if (r.name !== "Kids '26 & more") throw new Error('name: ' + r.name);
  if (r.photos.join() !== [0, 1, 2, 3].map((i) => 'https://lh3.googleusercontent.com/pw/AP1GczP' + i).join()) throw new Error(r.photos.join());
  const t = await page.evaluate(() => YingPhotos.parse('<title>Trip – Google Photos</title>"https://lh3.googleusercontent.com/pw/Zz9"').name);
  if (t !== 'Trip') throw new Error('title fallback: ' + t);
});

check('albums: adding one from Settings reads it first, then lists it with its photo count', async (page) => {
  await albumPage(page, null);
  await page.evaluate(() => YingSettingsUI.open());
  await press(page, 'add-album');
  await page.evaluate(() => { document.querySelector('.field').value = 'Shared album https://photos.app.goo.gl/AbC123xyz'; });
  await press(page, 'album:save');
  await page.waitForFunction(() => YingSettings.get().albums.length === 1);
  await page.waitForSelector('.album-item');
  const r = await page.evaluate(() => ({ depth: YingNav.depth(), toast: document.getElementById('toast').textContent,
    row: document.querySelector('.album-item').textContent, sel: document.querySelector('[data-nav-id="album0:order"]').classList.contains('sel') }));
  if (!/Added Beach & Mountains: 3 photos/.test(r.toast)) throw new Error('toast: ' + r.toast);
  if (!/Beach & Mountains/.test(r.row) || !/✓ 3 photos/.test(r.row) || !r.sel) throw new Error('row: ' + r.row + ' ' + r.sel);
  await press(page, 'album0:shuffle');
  if (!(await page.evaluate(() => YingSettings.get().albums[0].shuffle))) throw new Error('shuffle did not turn on');
});

check('albums: a link that cannot be read stays in the add screen with the reason', async (page) => {
  await albumPage(page, null, { html: '<html><title>Sign in</title></html>' });
  await page.evaluate(() => YingSettingsUI.open());
  await press(page, 'add-album');
  await press(page, 'album:save');
  let msg = await page.evaluate(() => document.querySelector('.cal-msg').textContent);
  if (!/box is empty/.test(msg)) throw new Error('empty: ' + msg);
  await page.evaluate(() => { document.querySelector('.field').value = 'https://example.com/album'; });
  await press(page, 'album:save');
  msg = await page.evaluate(() => document.querySelector('.cal-msg').textContent);
  if (!/isn.t a Google Photos album link/.test(msg)) throw new Error('other site: ' + msg);
  await page.evaluate((u) => { document.querySelector('.field').value = u; }, ALBUM);
  await press(page, 'album:save');
  await page.waitForFunction(() => /No photos found/.test(document.querySelector('.cal-msg').textContent));
  if (await page.evaluate(() => YingSettings.get().albums.length)) throw new Error('album was added');
});

check('albums: the photo list and the album size come from the page data; Settings shows "300 of 15,618"', async (page) => {
  const r = await page.evaluate((h) => { const p = YingPhotos.parse(h); return { n: p.photos.length, total: p.total, text: YingPhotos.countText(p), cover: p.photos.some((u) => /COVER/.test(u)) }; }, realAlbumHtml(300, 15618, 'Family'));
  if (r.n !== 300 || r.total !== 15618 || r.text !== '300 of 15,618 photos' || r.cover) throw new Error(JSON.stringify(r));
  const small = await page.evaluate((h) => YingPhotos.countText(YingPhotos.parse(h)), realAlbumHtml(64, 64, 'Trip'));
  if (small !== '64 photos') throw new Error('small album: ' + small);
  await albumPage(page, null, { html: realAlbumHtml(300, 15618, 'Family') });
  await page.evaluate(() => YingSettingsUI.open());
  await press(page, 'add-album');
  await page.evaluate((u) => { document.querySelector('.field').value = u; }, ALBUM);
  await press(page, 'album:save');
  await page.waitForSelector('.album-item');
  const shown = await page.evaluate(() => ({ toast: document.getElementById('toast').textContent, row: document.querySelector('.album-item .cal-status').textContent }));
  if (shown.toast !== 'Added Family: 300 of 15,618 photos' || shown.row !== '✓ 300 of 15,618 photos') throw new Error(JSON.stringify(shown));
});

check('albums: the name is the plain title, without the dates and camera Google adds elsewhere', async (page) => {
  const r = await page.evaluate(() => [
    YingPhotos.parse('<title>MyYinglings - Google Photos</title><meta property="og:title" content="MyYinglings · Mar 5, 1989 – Dec 3, 2026 📸">').name,
    YingPhotos.parse('<meta property="og:title" content="Kids · Wednesday, Sep 16 📸">').name,
    YingPhotos.parse('<title>Beach · 2024 - Google Photos</title>').name
  ]);
  if (r.join('|') !== 'MyYinglings|Kids|Beach · 2024') throw new Error(r.join('|'));
  // A name saved by an earlier version still has the suffix; it shows without it.
  const old = await page.evaluate((u) => {
    YingSettings.change((s) => { s.albums = [{ url: u }]; });
    localStorage.setItem('yingtv.album.' + YingSettings.albumId(u), JSON.stringify({ at: Date.now(), name: 'MyYinglings · Mar 5, 1989 – Dec 3, 2026 📸', photos: ['https://lh3.googleusercontent.com/pw/AP1GczP0'] }));
    return YingPhotos.nameOf({ url: u });
  }, ALBUM);
  if (old !== 'MyYinglings') throw new Error('saved name: ' + old);
});

check('scenes: a long name stays inside its card, and focus is one plain white outline', async (page) => {
  await albumPage(page, { albums: [{ url: ALBUM }] }, { html: realAlbumHtml(3, 3, 'A very long album name that would never fit on a single line of the card') });
  await page.evaluate((u) => new Promise((res) => YingPhotos.read({ url: u }, res)), ALBUM);
  await page.evaluate(() => YingSettingsUI.openScenePicker());
  const id = await page.evaluate((u) => YingSettings.albumId(u), ALBUM);
  await page.evaluate((i) => YingNav.focus(document.querySelector('[data-nav-id="scene:' + i + '"]')), id);
  await page.waitForTimeout(250);
  const r = await page.evaluate((i) => {
    const card = document.querySelector('[data-nav-id="scene:' + i + '"]'), name = card.querySelector('.pname');
    const c = card.getBoundingClientRect(), n = name.getBoundingClientRect(), st = getComputedStyle(card);
    return { inside: n.left >= c.left && n.right <= c.right && n.bottom <= c.bottom, lines: Math.round(n.height / parseFloat(getComputedStyle(name).lineHeight || 34)), shadow: st.boxShadow, border: st.borderTopColor };
  }, id);
  if (!r.inside) throw new Error('name runs outside the card');
  if (r.border !== 'rgb(255, 255, 255)' || r.shadow !== 'rgb(255, 255, 255) 0px 0px 0px 2px') throw new Error('outline: ' + r.border + ' / ' + r.shadow);
});

check('focus: buttons and the text box show one plain white outline, no glow', async (page) => {
  const outline = async (sel) => {
    await page.evaluate((q) => YingNav.focus(document.querySelector(q)), sel);
    await page.waitForTimeout(300);   // the outline fades in
    return page.evaluate((q) => { const st = getComputedStyle(document.querySelector(q)); return st.borderTopColor + ' / ' + st.boxShadow; }, sel);
  };
  const want = 'rgb(255, 255, 255) / rgb(255, 255, 255) 0px 0px 0px 2px';
  const got = { settings: await outline('#settings-btn') };
  await page.evaluate(() => YingSettingsUI.open());
  got.button = await outline('[data-nav-id="add-album"]');
  await press(page, 'add-album');
  got.field = await outline('.field');
  for (const k in got) if (got[k] !== want) throw new Error(k + ': ' + got[k]);
});

check('albums: on the TV the page comes through the download service, and its file is deleted', async (page) => {
  const o = await albumPage(page, { albums: [{ url: ALBUM }] });
  const r = await page.evaluate((u) => new Promise((res) => YingPhotos.read({ url: u }, (err, d) => res({ err, n: d && d.photos.length, left: Object.keys(window.__files).length }))), ALBUM);
  if (r.err || r.n !== 3 || r.left !== 0 || o.lastUrl !== ALBUM) throw new Error(JSON.stringify(r) + ' ' + o.lastUrl);
});

check('albums: on the TV a failed download says the album could not be read', async (page) => {
  await albumPage(page, { albums: [{ url: ALBUM }] }, { fail: true });
  const err = await page.evaluate((u) => new Promise((res) => YingPhotos.read({ url: u }, (e) => res(e))), ALBUM);
  if (!/Couldn.t read this album/.test(err || '')) throw new Error(err);
});

check('albums: the slideshow plays in order, one photo every 15 seconds, with the clock', async (page) => {
  await albumPage(page, { albums: [{ url: ALBUM }] }, { install: true, n: 3 });
  await page.evaluate((u) => YingScenes.start(YingSettings.albumId(u)), ALBUM);
  const seen = await slides(page, 5);
  if (seen.join() !== '0,1,2,0,1') throw new Error('order: ' + seen.join());
  const r = await page.evaluate(() => ({ clock: !!document.querySelector('#scene .scene-clock'), layers: document.querySelectorAll('#scene .photo').length }));
  if (!r.clock || r.layers !== 2) throw new Error(JSON.stringify(r));
});

check('albums: shuffle shows every photo once a pass, in a random order', async (page) => {
  await albumPage(page, { albums: [{ url: ALBUM, shuffle: true }] }, { install: true, n: 7 });
  await page.evaluate((u) => YingScenes.start(YingSettings.albumId(u)), ALBUM);
  const seen = await slides(page, 14);
  const a = seen.slice(0, 7), b = seen.slice(7);
  if (a.slice().sort().join() !== '0,1,2,3,4,5,6' || b.slice().sort().join() !== '0,1,2,3,4,5,6') throw new Error('passes: ' + seen.join());
  if (a.join() === '0,1,2,3,4,5,6' && b.join() === '0,1,2,3,4,5,6') throw new Error('not shuffled');
  if (a[6] === b[0]) throw new Error('same photo twice in a row');
});

check('albums: a photo that will not load is skipped', async (page) => {
  await albumPage(page, { albums: [{ url: ALBUM }] }, { install: true, n: 3, broken: [1] });
  await page.evaluate((u) => YingScenes.start(YingSettings.albumId(u)), ALBUM);
  const seen = await slides(page, 3);
  if (seen.join() !== '0,2,0') throw new Error(seen.join());
});

check('albums: in the browser preview Google refuses the page, the slideshow says why, and any key closes it', async (page) => {
  await albumPage(page, { albums: [{ url: ALBUM }] }, { tv: false });
  await page.evaluate((u) => YingScenes.start(YingSettings.albumId(u)), ALBUM);
  await page.waitForFunction(() => /browser preview can.t read Google Photos/.test(document.querySelector('.photo-msg').textContent));
  await page.keyboard.press('Enter');
  if (await page.evaluate(() => YingScenes.current())) throw new Error('scene still on');
});

check('albums: the list is kept, so the next start plays at once without reading again', async (page) => {
  const o = await albumPage(page, { albums: [{ url: ALBUM }] }, { n: 3 });
  await page.evaluate((u) => YingScenes.start(YingSettings.albumId(u)), ALBUM);
  await waitPhoto(page, null);
  await page.keyboard.press('Enter');
  await page.evaluate((u) => YingScenes.start(YingSettings.albumId(u)), ALBUM);
  await waitPhoto(page, null);
  if (o.reads !== 1) throw new Error('reads: ' + o.reads);
  await page.keyboard.press('Enter');
  await page.evaluate(() => YingSettings.change((s) => { s.albums = []; }));
  const left = await page.evaluate(() => Object.keys(localStorage).filter((k) => /^yingtv\.album\./.test(k)).length);
  if (left) throw new Error('cache kept after removing the album');
});

check('albums: albums are scenes in the picker and in ambient mode, which scrolls when long', async (page) => {
  const albums = [ALBUM].concat([1, 2, 3, 4].map((i) => 'https://photos.app.goo.gl/more' + i)).map((url) => ({ url }));
  await albumPage(page, { albums: albums, idleMinutes: 2 }, { n: 3, install: true });
  await page.evaluate((u) => new Promise((res) => YingPhotos.read({ url: u }, res)), ALBUM);
  await page.evaluate(() => YingSettingsUI.openScenePicker());
  const r = await page.evaluate(() => ({ names: [].map.call(document.querySelectorAll('.scene-card .pname'), (e) => e.textContent),
    thumb: (document.querySelector('.scene-card[data-nav-id^="scene:album:"] img.photo') || {}).src || '', tall: !!document.querySelector('.panel.scenes.tall .scroller') }));
  const builtIn = await page.evaluate(() => YingScenes.LIST.length);
  if (r.names.slice(builtIn).join() !== 'Beach & Mountains,Photo album,Photo album,Photo album,Photo album') throw new Error(r.names.join());
  if (!/AP1GczP0=w480-h270$/.test(r.thumb) || !r.tall) throw new Error(JSON.stringify(r));
  await page.keyboard.press('Escape');
  await page.evaluate(() => YingNav.pop());
  // Pick it for ambient mode, from Settings.
  await page.evaluate(() => YingSettingsUI.open());
  await press(page, 'ambshow');
  await press(page, 'scene:' + await page.evaluate((u) => YingSettings.albumId(u), ALBUM));
  const label = await page.evaluate(() => document.querySelector('[data-nav-id="ambshow"]').textContent);
  if (label !== 'Beach & Mountains') throw new Error('label: ' + label);
  await page.evaluate(() => { while (YingNav.depth() > 1) YingNav.pop(); });
  await page.clock.fastForward(2 * 60 * 1000 + 1000);
  const cur = await page.evaluate(() => YingScenes.current());
  if (!/^album:/.test(cur || '')) throw new Error('ambient shows ' + cur);
});

check('weather: each card shows its city\'s local time, which moves on with the clock', async (page) => {
  await page.unroute(/open-meteo\.com/);
  const one = (off) => ({ utc_offset_seconds: off, current: { temperature_2m: 5, weather_code: 0, is_day: 1 },
    daily: { time: ['2026-12-05'], weather_code: [0], temperature_2m_max: [8], temperature_2m_min: [-2], precipitation_probability_max: [0], sunrise: ['2026-12-05T07:06'], sunset: ['2026-12-05T16:37'] } });
  await page.clock.install({ time: new Date('2026-12-06T05:42:10Z') });   // 10:42 PM in Denver
  await page.route(/open-meteo\.com/, (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify([one(-25200), one(-18000), one(3600)]) }));
  await page.reload();
  await page.waitForFunction(() => /Updated/.test(document.getElementById('weather-status').textContent));
  const times = () => page.evaluate(() => [].map.call(document.querySelectorAll('.wx .local'), (e) => e.textContent));
  const a = await times();
  if (a.join('|') !== '10:42 PM|12:42 AM|6:42 AM') throw new Error('local times: ' + a.join(' | '));
  await page.clock.runFor(60 * 1000);
  const b = await times();
  if (b.join('|') !== '10:43 PM|12:43 AM|6:43 AM') throw new Error('after a minute: ' + b.join(' | '));
  const cut = await page.evaluate(() => [].filter.call(document.querySelectorAll('.wx .city'), (e) => e.scrollWidth > e.clientWidth).length);
  if (cut) throw new Error(cut + ' city names cut short beside the time');
});

check('home: the calendar panel starts at the top, even with only a few events', async (page) => {
  await homeWith(page, [FAMILY], 3);
  await page.waitForFunction(() => document.querySelectorAll('#agenda .ev').length > 0);
  const r = await page.evaluate(() => {
    const p = document.querySelector('.agenda-card').getBoundingClientRect(), g = document.querySelector('.agenda-card .daygrp').getBoundingClientRect();
    return { gap: Math.round(g.top - p.top), evs: document.querySelectorAll('#agenda .ev').length };
  });
  if (r.gap > 30) throw new Error('first day ' + r.gap + 'px below the top with ' + r.evs + ' events');
});

// ---------- Three-column home: settings ----------
async function reloadWith(page, items) {
  await page.evaluate((it) => { localStorage.clear(); Object.keys(it).forEach((k) => localStorage.setItem(k, it[k])); }, items);
  await page.reload();
  await page.waitForSelector('.tile');
}

check('settings: up to 6 cities', async (page) => {
  const n = await page.evaluate(() => {
    YingSettings.change((s) => { s.cities = Array.from({ length: 8 }, (_, i) => ({ name: 'C' + i, lat: i, lon: i })); });
    return YingSettings.get().cities.length;
  });
  const max = await page.evaluate(() => YingSettings.MAX_CITIES);
  if (n !== 6 || max !== 6) throw new Error('cities ' + n + ', max ' + max);
});

check('settings: default-tiles flag — fresh install false, saved settings or earlier weather true, reset false', async (page) => {
  const flag = () => page.evaluate(() => YingSettings.get().tilesFilled);
  await reloadWith(page, {});
  if (await flag() !== false) throw new Error('fresh install: ' + await flag());
  await reloadWith(page, { 'yingtv.settings.v1': '{"units":"C"}' });
  if (await flag() !== true) throw new Error('saved settings: ' + await flag());
  await reloadWith(page, { 'yingtv.weather.v2': '{"t":1}' });
  if (await flag() !== true) throw new Error('weather cache: ' + await flag());
  await page.evaluate(() => YingSettings.reset());
  if (await flag() !== false) throw new Error('after reset: ' + await flag());
});

// ---------- Three-column home: default tiles ----------
check('defaults: installed built-ins first, then popular installed apps, 6 at most', async (page) => {
  const r = await page.evaluate(() => YingLauncher.defaultTiles([
    { id: 'n', name: 'Netflix', builtin: null, popular: 1 }, { id: 'j', name: 'Jellyfin', builtin: 'jellyfin', popular: 11 },
    { id: 'y', name: 'YouTube', builtin: 'youtube', popular: 0 }, { id: 'g', name: 'Gallery', builtin: null, popular: -1 },
    { id: 'p', name: 'Prime Video', builtin: null, popular: 2 }, { id: 'd', name: 'Disney+', builtin: null, popular: 3 },
    { id: 'h', name: 'Hulu', builtin: null, popular: 4 }, { id: 'm', name: 'Max', builtin: null, popular: 5 }
  ]).map((t) => t.key || t.name).join());
  if (r !== 'youtube,jellyfin,Netflix,Prime Video,Disney+,Hulu') throw new Error(r);
});

// A TV whose app list is `apps` ([id, name] pairs), or one whose list can't be read (apps null).
async function tvWith(page, apps, settings) {
  await page.addInitScript(([apps, settings]) => {
    if (settings !== null) localStorage.setItem('yingtv.settings.v1', settings); else localStorage.removeItem('yingtv.settings.v1');
    localStorage.removeItem('yingtv.weather.v2');
    const list = (apps || []).map(([id, name]) => ({ id, name, iconPath: '', show: true }));
    window.tizen = { application: {
      getAppsInfo: (ok, fail) => setTimeout(() => (apps ? ok(list) : fail(new Error('no'))), 0),
      getCurrentApplication: () => ({ appInfo: { id: 'yingtv.self', version: '' } }),
      launch: () => {}
    } };
  }, [apps, settings]);
  await page.goto(URL);
  await page.waitForSelector('.tile');
  await page.waitForTimeout(200);
  return page.evaluate(() => ({ tiles: YingSettings.get().tiles.map((t) => t.key || t.name).join(), filled: YingSettings.get().tilesFilled,
    shown: [].map.call(document.querySelectorAll('#apps-row .tile'), (t) => t.getAttribute('data-nav-id')).join() }));
}

check('defaults: a fresh install on a TV fills its tiles once from what is installed', async (page) => {
  const r = await tvWith(page, [['111299001912', 'YouTube'], ['a.netflix', 'Netflix'], ['g.gallery', 'Gallery']], null);
  if (r.tiles !== 'youtube,Netflix' || r.filled !== true) throw new Error(JSON.stringify(r));
});

check('defaults: settings saved before the change keep their tiles', async (page) => {
  const r = await tvWith(page, [['111299001912', 'YouTube'], ['a.netflix', 'Netflix']], '{"tiles":[{"key":"jellyfin"}]}');
  if (r.tiles !== 'jellyfin' || r.filled !== true) throw new Error(JSON.stringify(r));
});

check('defaults: when the app list cannot be read nothing changes and it tries again next time', async (page) => {
  const r = await tvWith(page, null, null);
  if (r.tiles !== 'youtube,youtubetv,jellyfin' || r.filled !== false) throw new Error(JSON.stringify(r));
});

check('defaults: a TV with none of the known apps gets the Add an app tile', async (page) => {
  const r = await tvWith(page, [['g.gallery', 'Gallery']], null);
  if (r.tiles !== '' || r.filled !== true || r.shown !== 'tile:add') throw new Error(JSON.stringify(r));
});

// ---------- Three-column home: layout ----------
const citiesN = (n) => Array.from({ length: n }, (_, i) => ({ name: 'City ' + (i + 1), lat: 30 + i, lon: -100 - i }));
async function home3(page, o) {
  o = o || {};
  await page.addInitScript((s) => localStorage.setItem('yingtv.settings.v1', JSON.stringify(s)),
    { calendars: o.cals || [], tiles: o.tiles || tilesN(o.n === undefined ? 6 : o.n), cities: o.cities || citiesN(o.c === undefined ? 3 : o.c) });
  await calendarPage(page, null, o);
}
const shown = (page, sel) => page.evaluate((s) => [].map.call(document.querySelectorAll(s), (e) => {
  const r = e.getBoundingClientRect(); return { id: e.getAttribute('data-nav-id'), l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) };
}).filter((b) => b.r > b.l), sel);
const parkFocus = async (page) => { await page.evaluate(() => YingNav.focus(document.getElementById('settings-btn'))); await page.waitForTimeout(300); };

check('home: three columns — clock and weather left, apps middle, calendar right', async (page) => {
  await home3(page, { cals: [FAMILY], n: 6, c: 3 });
  await parkFocus(page);
  const clock = (await shown(page, '.clock'))[0];
  if (clock.l !== 120 || clock.t < 72 || clock.r > 590) throw new Error('clock ' + JSON.stringify(clock));
  const wx = await shown(page, '.wx');
  if (wx.length !== 3) throw new Error(wx.length + ' cities shown');
  wx.forEach((b, i) => {
    if (b.l < 120 || b.r > 590 || b.t < clock.b || b.b > 1000) throw new Error('city ' + i + ' at ' + JSON.stringify(b));
    if (i && b.t < wx[i - 1].b) throw new Error('cities overlap');
  });
  const foot = (await shown(page, '.weather-foot'))[0];
  if (foot.b > 1000 || foot.t < wx[2].b) throw new Error('weather status at ' + JSON.stringify(foot));
  const p = (await shown(page, '.agenda-card'))[0];
  if (!p || p.l < 1315 || p.r > 1805 || p.t > 80 || p.b < 990 || p.b > 1005) throw new Error('panel at ' + JSON.stringify(p));
  const t = await shown(page, '#apps-row .tile');
  if (t.length !== 6) throw new Error(t.length + ' tiles');
  t.forEach((b, i) => {
    if (b.l < 625 || b.r > 1285 || b.t < 72) throw new Error('tile ' + i + ' at ' + JSON.stringify(b));
    t.forEach((o, j) => { if (j > i && b.l < o.r && o.l < b.r && b.t < o.b && o.t < b.b) throw new Error(i + ' overlaps ' + j); });
  });
  if (new Set(t.map((b) => b.l)).size !== 2 || new Set(t.map((b) => b.t)).size !== 3) throw new Error('not 2 x 3: ' + JSON.stringify(t));
  const btns = await shown(page, '#scenes-btn, #nightsky-btn, #settings-btn');
  btns.forEach((b) => { if (b.t < Math.max.apply(null, t.map((x) => x.b)) || b.b > 1005 || b.l < 625 || b.r > 1290) throw new Error('button at ' + JSON.stringify(b)); });
  const sc = (await shown(page, '#scenes-btn'))[0], se = (await shown(page, '#settings-btn'))[0];
  if (sc.l > se.l) throw new Error('Scenes should be left of Settings');
});

check('home: fewer than 6 apps keep the 2-column grid; 7 to 12 make a second page', async (page) => {
  await home3(page, { n: 3 });
  await parkFocus(page);
  let t = await shown(page, '#apps-row .tile');
  if (t.length !== 3 || t[0].r - t[0].l > 340 || t[1].l <= t[0].r || t[2].l !== t[0].l) throw new Error('3 apps: ' + JSON.stringify(t));
  if ((await shown(page, '#apps-dots')).length && await page.evaluate(() => document.getElementById('apps-dots').textContent.trim())) throw new Error('dots with 3 apps');
  await page.evaluate(() => YingSettings.change((s) => { s.tiles = Array.from({ length: 9 }, (_, i) => ({ id: 'a' + i, name: 'App number ' + (i + 1) })); }));
  await page.waitForTimeout(300);
  t = await shown(page, '#apps-row .tile');
  if (t.map((b) => b.id).join() !== 'tile:id:a0,tile:id:a1,tile:id:a2,tile:id:a3,tile:id:a4,tile:id:a5') throw new Error('page 1: ' + t.map((b) => b.id));
  if (!(await page.evaluate(() => document.getElementById('apps-dots').textContent.trim()))) throw new Error('no dots with 9 apps');
  const dots = () => page.evaluate(() => document.getElementById('apps-dots').textContent);
  if (!/\u25bc/.test(await dots()) || /\u25b2/.test(await dots())) throw new Error('page 1 should point down only: ' + await dots());
  await page.evaluate(() => YingHome.setAppPage(1));
  if (!/\u25b2/.test(await dots()) || /\u25bc/.test(await dots())) throw new Error('page 2 should point up only: ' + await dots());
  t = await shown(page, '#apps-row .tile');
  if (t.map((b) => b.id).join() !== 'tile:id:a6,tile:id:a7,tile:id:a8') throw new Error('page 2: ' + t.map((b) => b.id));
});

check('home: with no calendar a placeholder holds the right column; OK opens Settings at Calendars', async (page) => {
  await home3(page, {});
  await parkFocus(page);
  const p = (await shown(page, '.agenda-card.placeholder'))[0];
  if (!p || p.l < 1315 || p.r > 1805 || p.t > 80 || p.b < 990) throw new Error('placeholder at ' + JSON.stringify(p));
  if (!/Settings/.test(await page.textContent('.agenda-card.placeholder'))) throw new Error(await page.textContent('.agenda-card.placeholder'));
  await page.evaluate(() => YingNav.focus(document.querySelector('.agenda-card')));
  await page.keyboard.press('Enter');
  const r = await page.evaluate(() => ({ d: YingNav.depth(), id: YingNav.top().cur.getAttribute('data-nav-id') }));
  if (r.d !== 2 || r.id !== 'add-cal') throw new Error(JSON.stringify(r));
});

check('home: adding the first calendar swaps the placeholder for the panel, focus kept', async (page) => {
  await home3(page, {});
  await page.evaluate(() => YingNav.focus(document.querySelector('.agenda-card')));
  await page.evaluate((f) => YingSettings.change((s) => { s.calendars = [f]; }), FAMILY);
  await page.waitForFunction(() => document.querySelectorAll('#agenda .ev').length > 0);
  const r = await page.evaluate(() => ({ ph: !!document.querySelector('.agenda-card.placeholder'), cur: YingNav.top().cur.getAttribute('data-nav-id'), real: document.body.contains(YingNav.top().cur) }));
  if (r.ph || r.cur !== 'agenda' || !r.real) throw new Error(JSON.stringify(r));
  await page.evaluate(() => YingSettings.change((s) => { s.calendars = []; }));
  const back = await page.evaluate(() => ({ ph: !!document.querySelector('.agenda-card.placeholder'), cur: YingNav.top().cur.getAttribute('data-nav-id'), real: document.body.contains(YingNav.top().cur) }));
  if (!back.ph || back.cur !== 'agenda' || !back.real) throw new Error(JSON.stringify(back));
});

check('home: more than 3 cities make a second page of weather with dots', async (page) => {
  await home3(page, { c: 5 });
  await parkFocus(page);
  const ids = async () => (await shown(page, '.wx')).map((b) => b.id).join();
  if (await ids() !== 'wx0,wx1,wx2') throw new Error('page 1: ' + await ids());
  if (!(await page.evaluate(() => document.getElementById('weather-dots').textContent.trim()))) throw new Error('no dots');
  const wd = () => page.evaluate(() => document.getElementById('weather-dots').textContent);
  if (!/\u25bc/.test(await wd()) || /\u25b2/.test(await wd())) throw new Error('page 1 should point down only: ' + await wd());
  await page.evaluate(() => YingWeather.setPage(1));
  if (!/\u25b2/.test(await wd()) || /\u25bc/.test(await wd())) throw new Error('page 2 should point up only: ' + await wd());
  if (await ids() !== 'wx3,wx4') throw new Error('page 2: ' + await ids());
  const wx = await shown(page, '.wx');
  if (wx[0].t > 400) throw new Error('page 2 starts at ' + wx[0].t);
  await page.evaluate(() => YingSettings.change((s) => { s.cities = s.cities.slice(0, 3); }));
  if (await ids() !== 'wx0,wx1,wx2' || await page.evaluate(() => YingWeather.page()) !== 0) throw new Error('after removing: ' + await ids());
  if (await page.evaluate(() => document.getElementById('weather-dots').textContent.trim())) throw new Error('dots with 3 cities');
});

check('home: a long city name and a long app name still fit, nothing under 24px', async (page) => {
  await home3(page, { cities: [{ name: 'Rancho Santa Margarita, CA', lat: 33.64, lon: -117.6 }], tiles: [{ id: 'x', name: 'Samsung TV Plus Live' }, { id: 'y', name: 'Netflix' }] });
  await parkFocus(page);
  const r = await page.evaluate(() => {
    const cut = (e) => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1;
    const small = [].filter.call(document.querySelectorAll('#ui *'), (e) => e.offsetParent && e.children.length === 0 && e.textContent.trim() && parseFloat(getComputedStyle(e).fontSize) < 24).map((e) => e.className + ':' + e.textContent);
    return { city: cut(document.querySelector('.wx .city')), app: cut(document.querySelector('.tile .label')), small };
  });
  if (r.city || r.app || r.small.length) throw new Error(JSON.stringify(r));
});

// ---------- Three-column home: the remote ----------
const navTo = async (page, keys) => { for (const k of keys) await page.keyboard.press(k); return focusedId(page); };
const focusId = (page, id) => page.evaluate((i) => YingNav.focus(document.querySelector('[data-nav-id="' + i + '"]')), id);
const expectAt = async (page, keys, want, label) => { const got = await navTo(page, keys); if (got !== want) throw new Error((label || keys.join(' ')) + ': ' + got + ', wanted ' + want); };

check('remote: start on the first app; the weather column pages with Down and Up', async (page) => {
  await home3(page, { c: 5 });
  if (await focusedId(page) !== 'tile:id:a0') throw new Error('start: ' + await focusedId(page));
  await focusId(page, 'wx0');
  await expectAt(page, ['ArrowDown', 'ArrowDown'], 'wx2');
  await expectAt(page, ['ArrowDown'], 'wx3');
  if (await page.evaluate(() => YingWeather.page()) !== 1) throw new Error('not on page 2');
  await expectAt(page, ['ArrowDown'], 'wx4');
  await expectAt(page, ['ArrowDown'], 'wx4', 'Down from the last city');
  await expectAt(page, ['ArrowUp', 'ArrowUp'], 'wx2');
  if (await page.evaluate(() => YingWeather.page()) !== 0) throw new Error('not back on page 1');
});

check('remote: three cities — Down from the third stays put', async (page) => {
  await home3(page, { c: 3 });
  await focusId(page, 'wx2');
  await expectAt(page, ['ArrowDown'], 'wx2');
});

check('remote: the app grid pages, then Scenes and Settings', async (page) => {
  await home3(page, { n: 9 });
  await expectAt(page, ['ArrowRight'], 'tile:id:a1');
  await expectAt(page, ['ArrowLeft', 'ArrowDown', 'ArrowDown'], 'tile:id:a4');
  await expectAt(page, ['ArrowDown'], 'tile:id:a6', 'Down from page 1 bottom row');
  if (await page.evaluate(() => YingHome.appPage()) !== 1) throw new Error('not on apps page 2');
  await expectAt(page, ['ArrowUp'], 'tile:id:a4', 'Up from page 2 top row');
  if (await page.evaluate(() => YingHome.appPage()) !== 0) throw new Error('not back on apps page 1');
  await expectAt(page, ['ArrowRight', 'ArrowDown'], 'tile:id:a7', 'right column onto page 2');
  await expectAt(page, ['ArrowDown'], 'tile:id:a8', 'right column, lone tile below');
  await expectAt(page, ['ArrowDown'], 'scenes', 'Down from the last row (left)');
  await expectAt(page, ['ArrowUp'], 'tile:id:a8', 'Up from Scenes');
  await expectAt(page, ['ArrowDown', 'ArrowRight', 'ArrowUp'], 'tile:id:a8', 'Up from Settings, nothing in that column');
});

check('remote: six apps — Down from either bottom tile reaches its button', async (page) => {
  await home3(page, { n: 6 });
  await focusId(page, 'tile:id:a4');
  await expectAt(page, ['ArrowDown'], 'scenes');
  await focusId(page, 'tile:id:a5');
  await expectAt(page, ['ArrowDown'], 'settings');
  await expectAt(page, ['ArrowUp'], 'tile:id:a5');
  await expectAt(page, ['ArrowDown', 'ArrowLeft'], 'nightsky', 'Left from Settings');
  await expectAt(page, ['ArrowLeft'], 'scenes', 'Left from Night sky');
  await expectAt(page, ['ArrowRight'], 'nightsky', 'Right from Scenes');
  await expectAt(page, ['ArrowRight'], 'settings', 'Right from Night sky');
  await expectAt(page, ['ArrowLeft', 'ArrowUp'], 'tile:id:a4', 'Up from Night sky: the left column');
});

check('home: the Night sky button sits between Scenes and Settings and opens the scene', async (page) => {
  await home3(page, { n: 6 });
  const b = await page.evaluate(() => ['scenes-btn', 'nightsky-btn', 'settings-btn'].map((id) => {
    const r = document.getElementById(id).getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, text: document.getElementById(id).textContent };
  }));
  if (b[1].text !== 'Night sky') throw new Error('label: ' + b[1].text);
  if (!(b[0].r < b[1].l && b[1].r < b[2].l)) throw new Error('order: ' + JSON.stringify(b));
  if (b[1].l - b[0].r > 40) throw new Error('Night sky should sit next to Scenes: gap ' + (b[1].l - b[0].r));
  if (new Set(b.map((x) => Math.round(x.t))).size !== 1) throw new Error('not one row: ' + JSON.stringify(b));
  await focusId(page, 'nightsky');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(200);
  if (await page.evaluate(() => YingScenes.current()) !== 'nightsky') throw new Error('scene: ' + await page.evaluate(() => YingScenes.current()));
  await page.keyboard.press('Enter');
  await page.waitForTimeout(200);
  const after = await page.evaluate(() => ({ cur: YingScenes.current(), f: (document.querySelector('.focused') || { getAttribute: () => null }).getAttribute('data-nav-id') }));
  if (after.cur !== null || after.f !== 'nightsky') throw new Error('after closing: ' + JSON.stringify(after));
});

check('remote: across the columns', async (page) => {
  await home3(page, { cals: [FAMILY], n: 6, c: 3 });
  await expectAt(page, ['ArrowLeft'], 'wx0', 'Left from the first tile');
  await focusId(page, 'wx2');
  await expectAt(page, ['ArrowRight'], 'tile:id:a4', 'Right from the third city');
  await expectAt(page, ['ArrowLeft'], 'wx2', 'Left back to the last city');
  await focusId(page, 'wx1');
  await expectAt(page, ['ArrowRight'], 'tile:id:a2', 'Right from the second city');
  await focusId(page, 'tile:id:a3');
  await expectAt(page, ['ArrowRight'], 'agenda', 'Right from the right column');
  await expectAt(page, ['ArrowLeft'], 'tile:id:a3', 'Left from the calendar');
  await focusId(page, 'agenda');
  await expectAt(page, ['ArrowDown'], 'agenda', 'Down on the calendar');
  await focusId(page, 'scenes');
  await expectAt(page, ['ArrowLeft'], 'wx1', 'Left from Scenes to the last city');
  await focusId(page, 'settings');
  await expectAt(page, ['ArrowRight'], 'agenda', 'Right from Settings');
  await expectAt(page, ['ArrowRight'], 'agenda', 'Right from the calendar');
  await expectAt(page, ['ArrowLeft'], 'tile:id:a3', 'Left from the calendar again');
});

check('remote: Back goes to the first app on page 1, from anywhere', async (page) => {
  await home3(page, { cals: [FAMILY], n: 9, c: 5 });
  await focusId(page, 'tile:id:a3');
  await expectAt(page, ['ArrowDown', 'ArrowDown'], 'tile:id:a7');
  await expectAt(page, ['Escape'], 'tile:id:a0');
  if (await page.evaluate(() => YingHome.appPage()) !== 0) throw new Error('apps still on page 2');
  await focusId(page, 'agenda');
  await expectAt(page, ['Escape'], 'tile:id:a0');
});

check('remote: Up five times at the top opens diagnostics', async (page) => {
  await home3(page, {});
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowUp');
  if (!(await page.$('.overlay .diag'))) throw new Error('no diagnostics');
});

check('remote: a page that empties while showing falls back to page 1 with focus on screen', async (page) => {
  await home3(page, { n: 9, c: 5 });
  await focusId(page, 'tile:id:a2');
  await navTo(page, ['ArrowRight', 'ArrowDown', 'ArrowDown']);
  if (await focusedId(page) !== 'tile:id:a7') throw new Error('setup: ' + await focusedId(page));
  await page.evaluate(() => YingSettings.change((s) => { s.tiles = s.tiles.slice(0, 6); }));
  const r = await page.evaluate(() => { const c = YingNav.top().cur; return { pg: YingHome.appPage(), id: c && c.getAttribute('data-nav-id'), vis: !!(c && c.offsetParent) }; });
  if (r.pg !== 0 || !r.vis) throw new Error(JSON.stringify(r));
  await focusId(page, 'wx2');
  await navTo(page, ['ArrowDown', 'ArrowDown']);
  await page.evaluate(() => YingSettings.change((s) => { s.cities = s.cities.slice(0, 3); }));
  const w = await page.evaluate(() => { const c = YingNav.top().cur; return { pg: YingWeather.page(), id: c && c.getAttribute('data-nav-id'), vis: !!(c && c.offsetParent) }; });
  if (w.pg !== 0 || !w.vis) throw new Error(JSON.stringify(w));
});

// Every piece of text on the see-through home panels, against the panel over the brightest thing
// the mountains can put behind it (day snow), focused or not, by day and by night.
async function panelContrast(page) {
  return page.evaluate(() => {
    const SNOW = [244, 247, 252], rgba = (s) => (s.match(/[\d.]+/g) || []).map(Number);
    const lum = (c) => c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
    const over = (fg, bg) => { const a = fg.length > 3 ? fg[3] : 1; return [0, 1, 2].map((i) => fg[i] * a + bg[i] * (1 - a)); };
    const bad = [];
    document.querySelectorAll('#ui .wx, #ui .tile, #ui .pill').forEach((panel) => {
      if (!panel.offsetParent) return;
      const back = over(rgba(getComputedStyle(panel).backgroundColor), SNOW);
      panel.querySelectorAll('*').forEach((e) => {
        if (!e.offsetParent || e.closest('.ev, .dn, .sep, svg, img') || ![].some.call(e.childNodes, (n) => n.nodeType === 3 && n.textContent.trim())) return;
        const cs = getComputedStyle(e), size = parseFloat(cs.fontSize), ratio = (Math.max(lum(back), lum(rgba(cs.color))) + 0.05) / (Math.min(lum(back), lum(rgba(cs.color))) + 0.05);
        if (ratio < (size >= 40 ? 3 : 4.5)) bad.push((panel.getAttribute('data-nav-id') || panel.className) + ' "' + e.textContent.trim().slice(0, 20) + '" ' + cs.color + ' on ' + back.map(Math.round) + ': ' + ratio.toFixed(2));
      });
    });
    return bad;
  });
}

check('panels: all text on the see-through panels stays readable over snow, day and night, focused or not', async (page) => {
  const one = { utc_offset_seconds: -25200, current: { temperature_2m: 5, weather_code: 61, is_day: 1 },
    daily: { time: ['2026-12-05'], weather_code: [61], temperature_2m_max: [8], temperature_2m_min: [-2], precipitation_probability_max: [40], sunrise: ['2026-12-05T07:06'], sunset: ['2026-12-05T16:37'] } };
  for (const [cals, sky, wx] of [[[FAMILY], 'auto', true], [[FAMILY], 'night', true], [[], 'auto', true], [[], 'night', false]]) {
    {
      await page.goto('about:blank');
      await page.unroute(/open-meteo\.com/);
      await page.route(/open-meteo\.com/, (r) => wx ? r.fulfill({ contentType: 'application/json', body: JSON.stringify([one, one, one]) }) : r.abort());
      await home3(page, { cals, n: 6, c: 3 });
      if (wx) await page.waitForFunction(() => document.querySelectorAll('.wx .lo').length === 3);
      await page.evaluate((v) => YingSettings.change((s) => { s.sky = v; }), sky);
      await page.waitForTimeout(400);
      let bad = await panelContrast(page);
      for (const id of ['wx0', 'agenda', 'settings']) {
        await page.evaluate((i) => YingNav.focus(document.querySelector('#ui [data-nav-id="' + i + '"]')), id);
        await page.waitForTimeout(300);
        bad = bad.concat(await panelContrast(page));
      }
      bad = bad.filter((v, i, a) => a.indexOf(v) === i);
      if (bad.length) throw new Error((cals.length ? 'calendar' : 'placeholder') + ', ' + sky + (wx ? '' : ', no weather') + ': ' + bad.join(' | '));
    }
  }
});

// Text drawn straight onto the scenery (no panel behind it): readable on the bright day sky, and
// with a tight dark halo for when ambient mode's drifting clock sits on light peaks and snow.
check('scenery text: the date and countdown read on every sky, and clock lines carry a dark halo', async (page) => {
  await seasonPage(page, NOW);
  const lum = (c) => c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
  const cr = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05), hx = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  await page.evaluate(() => { document.getElementById('next-line').textContent = 'Dentist · Tomorrow 9:00 AM'; });
  const st = await page.evaluate(() => ['#date', '#countdown', '#next-line', '.clock .time, .clock', '.weather-foot'].map((q) => { const e = document.querySelector(q), c = getComputedStyle(e);
    return { q, color: (c.color.match(/\d+/g) || []).slice(0, 3).map(Number), size: parseFloat(c.fontSize), shadow: c.textShadow }; }));
  const bad = [];
  for (const t of st) {
    if (t.q === '#date' || t.q === '#countdown') for (const sky of ['#5c8ccf', '#6a6899', '#47366a', '#0e1829']) if (cr(t.color, hx(sky)) < 3) bad.push(t.q + ' on ' + sky + ': ' + cr(t.color, hx(sky)).toFixed(2));
    // A halo: some shadow with no offset, blur of 8px or less, and black at 0.55 or more.
    const halo = (t.shadow || '').split(/,(?![^(]*\))/).some((s) => { const a = /rgba?\(0, 0, 0(?:, ([\d.]+))?\)/.exec(s), n = (s.replace(/rgba?\([^)]*\)/, '').match(/-?[\d.]+px/g) || []).map(parseFloat);
      return a && +(a[1] || 1) >= 0.55 && n[0] === 0 && n[1] === 0 && n[2] <= 8; });
    if (!halo) bad.push(t.q + ' has no halo: ' + t.shadow);
  }
  if (bad.length) throw new Error(bad.join(' | '));
});

// ---------- Three-column home: review fixes ----------
// A TV whose app list fails on the first launch (apps0), then works (apps1).
async function twoLaunches(page) {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('launched')) { localStorage.clear(); sessionStorage.setItem('launched', '1'); window.__fail = true; }
    const list = [['a.netflix', 'Netflix']].map(([id, name]) => ({ id, name, iconPath: '', show: true }));
    window.tizen = { application: {
      getAppsInfo: (ok, fail) => setTimeout(() => (window.__fail ? fail(new Error('no')) : ok(list)), 0),
      getCurrentApplication: () => ({ appInfo: { id: 'yingtv.self', version: '' } }),
      launch: () => {}
    } };
  });
  await page.goto(URL);
  await page.waitForSelector('.tile');
  await page.waitForTimeout(200);
}
const tileNames = (page) => page.evaluate(() => YingSettings.get().tiles.map((t) => t.key || t.name).join());

check('defaults: a first launch that cannot read the apps tries again next launch, even after the weather loaded', async (page) => {
  await twoLaunches(page);
  if (await tileNames(page) !== 'youtube,youtubetv,jellyfin') throw new Error('launch 1: ' + await tileNames(page));
  // The weather loaded, then the TV restarts. (Stored directly: a reload right after a write can
  // outrun Chromium saving localStorage.)
  const stored = await page.evaluate(() => localStorage.getItem('yingtv.settings.v1'));
  if (!/"tilesFilled":false/.test(stored || '')) throw new Error('launch 1 stored: ' + stored);
  // (Also says this launch reads the apps: the sessionStorage marker can be lost the same way.)
  await page.addInitScript((s) => { localStorage.setItem('yingtv.settings.v1', s); localStorage.setItem('yingtv.weather.v2', '{"t":1}'); window.__fail = false; }, stored);
  await page.reload(); await page.waitForSelector('.tile'); await page.waitForTimeout(200);
  if (await tileNames(page) !== 'Netflix') throw new Error('launch 2: ' + await tileNames(page));
});

check('defaults: Reset all settings on a TV fills the tiles again from what is installed', async (page) => {
  await twoLaunches(page);
  // The next launch reads the apps. (Set before load: the sessionStorage marker can be lost on a quick reload.)
  await page.addInitScript(() => { window.__fail = false; });
  await page.reload(); await page.waitForSelector('.tile'); await page.waitForTimeout(200);
  await page.evaluate(() => YingSettings.change((s) => { s.tiles = [{ key: 'jellyfin' }]; }));
  await page.evaluate(() => YingSettings.reset());
  await page.waitForTimeout(200);
  const r = await page.evaluate(() => ({ t: YingSettings.get().tiles.map((t) => t.key || t.name).join(), shown: [].map.call(document.querySelectorAll('#apps-row .label'), (l) => l.textContent).join() }));
  if (r.t !== 'Netflix' || r.shown !== 'Netflix') throw new Error(JSON.stringify(r));
});

check('weather: the status line fits the left column, offline, with the page dots', async (page) => {
  await home3(page, { c: 6 });
  const fits = () => page.evaluate(() => { const e = document.querySelector('.weather-foot'); return [e.scrollWidth, e.clientWidth, document.getElementById('weather-status').textContent]; });
  await page.waitForFunction(() => /\S/.test(document.getElementById('weather-status').textContent));
  await page.waitForTimeout(300);
  let f = await fits();
  if (f[0] > f[1] + 1) throw new Error('cut: ' + f);
  // Offline with weather from before: the longest status.
  await page.evaluate(() => YingNav.focus(document.getElementById('settings-btn')));
  f = await page.evaluate(() => { const st = document.getElementById('weather-status'); st.textContent = 'Offline · weather from 12:43 PM'; const e = st.parentNode; return [e.scrollWidth, e.clientWidth]; });
  if (f[0] > f[1] + 1) throw new Error('offline cut: ' + f);
});

check('ambient: the next-event line is not cut by the left column', async (page) => {
  await home3(page, {});
  const r = await page.evaluate(() => {
    document.documentElement.classList.add('ambient');
    const l = document.getElementById('next-line');
    l.textContent = 'Next: Nuggets at Lakers · Sun 7:30 PM';
    return [l.scrollWidth, l.clientWidth];
  });
  if (r[0] > r[1] + 1) throw new Error('cut: ' + r);
});

/* ---------- Rain timing ---------- */

// One Open-Meteo answer. offset: the city's UTC offset in seconds; code: the weather now;
// start: the local hour the hourly list begins at; hours: [probability, weather code] per hour
// from there (omit for an answer with no hourly data at all).
function wxFixture(o) {
  const r = {
    latitude: 39.7, utc_offset_seconds: o.offset, current: { temperature_2m: 5, weather_code: o.code || 0, is_day: 1 },
    daily: { time: ['2026-12-05'], weather_code: [0], temperature_2m_max: [8], temperature_2m_min: [-2], precipitation_probability_max: [0], sunrise: ['2026-12-05T07:06'], sunset: ['2026-12-05T16:37'] }
  };
  if (o.hours) {
    const t0 = Date.parse(o.start + ':00Z'), pad = (n) => (n < 10 ? '0' : '') + n;
    r.hourly = { time: [], temperature_2m: [], precipitation_probability: [], weather_code: [] };
    for (let i = 0; i < 48; i++) {
      const d = new Date(t0 + i * 3600000), h = o.hours[i] || [0, 0];
      r.hourly.time.push(d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()) + 'T' + pad(d.getUTCHours()) + ':00');
      r.hourly.temperature_2m.push(5 + i);
      r.hourly.precipitation_probability.push(h[0]);
      r.hourly.weather_code.push(h[1]);
    }
  }
  return r;
}

// Loads the page at 2026-12-05 11:00 in Denver (18:00 UTC) with every city answering with `fix`.
async function loadWx(page, fix, settings) {
  await page.unroute(/open-meteo\.com/);
  await page.route(/open-meteo\.com/, (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify([fix, fix, fix]) }));
  await page.addInitScript((s) => { if (s) localStorage.setItem('yingtv.settings.v1', s); }, settings ? JSON.stringify(settings) : null);
  await page.clock.install({ time: new Date('2026-12-05T18:00:00Z') });
  await page.goto(URL);
  await page.waitForFunction(() => document.querySelectorAll('.wx .ico').length > 0);   // the cards have their weather
}

const cond = (page) => page.evaluate(() => document.querySelector('.wx .cond').textContent);
const DEN = -25200;   // Denver in December; the TV's zone in these tests
const at3h = (p, c) => [[0, 0], [0, 0], [0, 0], [p, c]];   // from 11:00: the 14:00 hour carries the chance

check('rain: dry now, 50% rain three hours out -> "Rain at 2:00 PM"', async (page) => {
  await loadWx(page, wxFixture({ offset: DEN, start: '2026-12-05T11:00', hours: at3h(50, 61) }));
  const t = await cond(page);
  if (t !== 'Rain at 2:00 PM') throw new Error('cond: ' + t);
});

check('rain: 49% does not trigger', async (page) => {
  await loadWx(page, wxFixture({ offset: DEN, start: '2026-12-05T11:00', hours: at3h(49, 61) }));
  const t = await cond(page);
  if (t !== 'Clear') throw new Error('cond: ' + t);
});

check('rain: already raining -> the condition is unchanged', async (page) => {
  await loadWx(page, wxFixture({ offset: DEN, code: 61, start: '2026-12-05T11:00', hours: at3h(90, 61) }));
  const t = await cond(page);
  if (t !== 'Rain') throw new Error('cond: ' + t);
});

check('rain: the current hour already 60% and dry now -> "Rain soon"', async (page) => {
  await loadWx(page, wxFixture({ offset: DEN, start: '2026-12-05T11:00', hours: [[60, 61]] }));
  const t = await cond(page);
  if (t !== 'Rain soon') throw new Error('cond: ' + t);
});

check('rain: snow code 73 -> "Snow at"', async (page) => {
  await loadWx(page, wxFixture({ offset: DEN, start: '2026-12-05T11:00', hours: at3h(70, 73) }));
  const t = await cond(page);
  if (t !== 'Snow at 2:00 PM') throw new Error('cond: ' + t);
});

check('rain: thunderstorm code 95 -> "Storms at"', async (page) => {
  await loadWx(page, wxFixture({ offset: DEN, start: '2026-12-05T11:00', hours: at3h(70, 95) }));
  const t = await cond(page);
  if (t !== 'Storms at 2:00 PM') throw new Error('cond: ' + t);
});

check('rain: 24-hour clock -> "Rain at 14:00"', async (page) => {
  await loadWx(page, wxFixture({ offset: DEN, start: '2026-12-05T11:00', hours: at3h(80, 61) }), { clock: '24' });
  const t = await cond(page);
  if (t !== 'Rain at 14:00') throw new Error('cond: ' + t);
});

check('rain: a city three hours ahead of the TV shows its own local hour', async (page) => {
  // 18:00 UTC is 14:00 in a UTC-4 city; the rain is in its 17:00 hour (10 AM would be the TV's wrong reading).
  await loadWx(page, wxFixture({ offset: -14400, start: '2026-12-05T14:00', hours: at3h(80, 61) }));
  const t = await cond(page);
  if (t !== 'Rain at 5:00 PM') throw new Error('cond: ' + t);
});

check('rain: no hourly data in the answer -> the card is unchanged', async (page) => {
  await loadWx(page, wxFixture({ offset: DEN }));
  const t = await cond(page);
  if (t !== 'Clear') throw new Error('cond: ' + t);
});

/* ---------- Hourly strip ---------- */

const hoursFix = () => wxFixture({ offset: DEN, start: '2026-12-05T11:00', hours: at3h(80, 61) });
const openFc = async (page) => {
  await page.evaluate(() => YingNav.focus(document.querySelector('.wx')));
  await page.keyboard.press('Enter');
  await page.waitForSelector('.panel.fc');
};

check('hours: 12 entries from the current local hour, converted to °F', async (page) => {
  await loadWx(page, hoursFix());
  const r = await page.evaluate(() => YingWeather.hours(YingSettings.get().cities[0], Date.now(), 12));
  if (r.length !== 12) throw new Error('length ' + r.length);
  if (r[0].label !== '11 AM' || r[1].label !== '12 PM' || r[11].label !== '10 PM') throw new Error('labels: ' + r.map((x) => x.label));
  if (r[0].temp !== 41 || r[1].temp !== 43) throw new Error('temps (5C, 6C): ' + r[0].temp + ', ' + r[1].temp);
  if (r[3].rain !== 80 || r[0].rain !== 0) throw new Error('rain: ' + r[0].rain + ', ' + r[3].rain);
});

check('hours: 24-hour labels', async (page) => {
  await loadWx(page, hoursFix(), { clock: '24' });
  const r = await page.evaluate(() => YingWeather.hours(YingSettings.get().cities[0], Date.now(), 3));
  if (r.map((x) => x.label).join() !== '11:00,12:00,13:00') throw new Error('labels: ' + r.map((x) => x.label));
});

check('hours: no hourly data -> []', async (page) => {
  await loadWx(page, wxFixture({ offset: DEN }));
  const r = await page.evaluate(() => YingWeather.hours(YingSettings.get().cities[0], Date.now(), 12));
  if (r.length) throw new Error('length ' + r.length);
});

check('forecast screen: the hourly strip has 12 columns, text at least 24px, and fits the stage', async (page) => {
  await loadWx(page, hoursFix());
  await openFc(page);
  const r = await page.evaluate(() => {
    const cols = document.querySelectorAll('.fc-hours .fc-hour'), small = [];
    [].forEach.call(document.querySelectorAll('.fc-hours *'), (e) => {
      if (e.children.length === 0 && e.textContent.trim() && parseFloat(getComputedStyle(e).fontSize) < 24) small.push(e.className);
    });
    const p = document.querySelector('.panel.fc').getBoundingClientRect();
    return { n: cols.length, small: small, bottom: p.bottom, first: cols[0].textContent, hot: cols[3] && cols[3].textContent };
  });
  if (r.n !== 12) throw new Error('columns ' + r.n);
  if (r.small.length) throw new Error('text under 24px: ' + r.small);
  if (r.bottom > 1040) throw new Error('panel bottom ' + r.bottom);
  if (!/11 AM/.test(r.first) || !/80%/.test(r.hot)) throw new Error('text: ' + r.first + ' | ' + r.hot);
});

check('forecast screen without hourly data: no strip, the five days still show', async (page) => {
  await loadWx(page, wxFixture({ offset: DEN }));
  await openFc(page);
  const r = await page.evaluate(() => ({ strip: document.querySelectorAll('.fc-hours').length, days: document.querySelectorAll('.fc-day').length }));
  if (r.strip || r.days < 1) throw new Error(JSON.stringify(r));
});

/* ---------- Weather alerts: setting and requests ---------- */

// Loads the page with these saved settings and an NWS stand-in that records every request.
async function loadAlerts(page, settings, answer) {
  const seen = [];
  await page.route(/api\.weather\.gov/, (r) => {
    seen.push({ url: r.request().url(), accept: r.request().headers()['accept'] });
    r.fulfill({ contentType: 'application/geo+json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(answer || { features: [] }) });
  });
  if (settings) await page.addInitScript(([k, v]) => { localStorage.setItem(k, v); }, [IDLE_KEY, JSON.stringify(settings)]);
  await page.goto(URL);
  await page.waitForSelector('.tile.app');
  await page.waitForTimeout(300);
  return seen;
}

check('alerts off: nothing is sent to api.weather.gov', async (page) => {
  const seen = await loadAlerts(page, { alerts: false });
  if (seen.length) throw new Error(seen.length + ' requests: ' + seen[0].url);
});

check('alerts on: one request per city, 4-decimal coordinates, geo+json Accept', async (page) => {
  const seen = await loadAlerts(page, { cities: [{ name: 'Austin, TX', lat: 30.26716, lon: -97.74306 }, { name: 'Denver, CO', lat: 39.7392, lon: -104.9903 }] });
  const urls = seen.map((x) => x.url).sort();
  if (urls.join() !== 'https://api.weather.gov/alerts/active?point=30.2672,-97.7431,https://api.weather.gov/alerts/active?point=39.7392,-104.9903') throw new Error('urls: ' + urls);
  if (seen.some((x) => x.accept !== 'application/geo+json')) throw new Error('accept: ' + seen.map((x) => x.accept));
});

check('alerts: settings saved before this existed load as on', async (page) => {
  await loadAlerts(page, { idleMinutes: 2 });
  const v = await page.evaluate(() => YingSettings.get().alerts);
  if (v !== true) throw new Error('alerts is ' + v);
});

check('alerts: Reset defaults turns them back on', async (page) => {
  await loadAlerts(page, { alerts: false });
  await page.evaluate(() => YingSettings.reset());
  const v = await page.evaluate(() => YingSettings.get().alerts);
  if (v !== true) throw new Error('alerts is ' + v);
});

check('alerts: the Settings switch turns them off and stops requests', async (page) => {
  const seen = await loadAlerts(page, null);
  const n = seen.length;
  if (!n) throw new Error('no request with alerts on');
  await page.evaluate(() => { YingSettingsUI.open(); });
  await page.waitForSelector('[data-nav-id="alerts:false"]');
  await page.evaluate(() => YingNav.focus(document.querySelector('[data-nav-id="alerts:false"]')));
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => YingSettings.get().alerts === false);
  await page.waitForTimeout(200);
  if (seen.length !== n) throw new Error('requests after switching off: ' + (seen.length - n));
});

/* ---------- Weather alerts on the cards and in the forecast screen ---------- */

const GOLDEN = '39.7555,-105.2211', PHOENIX = '33.4484,-112.0740';
const CITIES6 = [{ name: 'Golden, CO', lat: 39.7555, lon: -105.2211 }, { name: 'The Villages, FL', lat: 28.9342, lon: -81.9598 },
  { name: 'Cincinnati, OH', lat: 39.1031, lon: -84.512 }, { name: 'Phoenix, AZ', lat: 33.4484, lon: -112.074 },
  { name: 'Seattle, WA', lat: 47.6062, lon: -122.3321 }, { name: 'Boston, MA', lat: 42.3601, lon: -71.0589 }];
const END = '2026-12-05T23:00:00Z';   // 4:00 PM in Denver
const nwsFeat = (event, severity, ends, headline) => ({ id: 'urn:' + event, properties: { event, severity, status: 'Actual', messageType: 'Alert', ends, headline: headline || (event + ' issued December 5 at 10:45AM MST until December 5 at 4:00PM MST by NWS') } });

// Loads at 11:00 Denver with the weather fixture and the NWS answering per point: nws(point) -> features, or 'abort'.
async function loadWxA(page, fix, nws, settings) {
  await page.route(/api\.weather\.gov/, (r) => {
    const f = nws(decodeURIComponent(/point=([^&]+)/.exec(r.request().url())[1]));
    if (f === 'abort') return r.abort();
    r.fulfill({ contentType: 'application/geo+json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ features: f }) });
  });
  await loadWx(page, fix, settings);
  await page.waitForTimeout(300);
}
const calm = () => wxFixture({ offset: DEN });
const chipOf = (page, i) => page.evaluate((i) => {
  const c = document.querySelectorAll('.wx')[i].querySelector('.wx-chip');
  return c && { text: c.textContent, cls: c.className, bg: getComputedStyle(c).backgroundColor, size: parseFloat(getComputedStyle(c).fontSize) };
}, i);

check('chip: a Tornado Warning replaces the condition text with a red chip that names it', async (page) => {
  await loadWxA(page, calm(), (pt) => pt === GOLDEN ? [nwsFeat('Tornado Warning', 'Extreme', END)] : []);
  const c = await chipOf(page, 0);
  if (!c || c.text !== 'Tornado Warning' || !/warning/.test(c.cls) || c.bg !== 'rgb(200, 50, 58)') throw new Error('chip: ' + JSON.stringify(c));
  if (c.size < 24) throw new Error('chip font ' + c.size);
  if (await chipOf(page, 1) || await chipOf(page, 2)) throw new Error('chips on calm cities');
});

check('chip: watch is orange, advisory is yellow', async (page) => {
  await loadWxA(page, calm(), (pt) => pt === GOLDEN ? [nwsFeat('Flash Flood Watch', 'Severe', END)] : [nwsFeat('Heat Advisory', 'Minor', END)]);
  const a = await chipOf(page, 0), b = await chipOf(page, 1);
  if (a.bg !== 'rgb(224, 138, 46)') throw new Error('watch ' + a.bg);
  if (b.bg !== 'rgb(244, 194, 122)') throw new Error('advisory ' + b.bg);
});

check('chip: two alerts show the top one and "+1"', async (page) => {
  await loadWxA(page, calm(), (pt) => pt === GOLDEN ? [nwsFeat('Heat Advisory', 'Minor', END), nwsFeat('Tornado Warning', 'Extreme', END)] : []);
  const c = await chipOf(page, 0);
  if (!c || c.text !== 'Tornado Warning +1') throw new Error('chip: ' + JSON.stringify(c));
});

check('chip: an alert beats the rain line', async (page) => {
  await loadWxA(page, wxFixture({ offset: DEN, start: '2026-12-05T11:00', hours: at3h(80, 61) }), (pt) => pt === GOLDEN ? [nwsFeat('Heat Advisory', 'Minor', END)] : []);
  const t = await page.evaluate(() => [].map.call(document.querySelectorAll('.wx .meta'), (m) => m.textContent));
  if (/Rain/.test(t[0]) || !/Heat Advisory/.test(t[0])) throw new Error('first card: ' + t[0]);
  if (!/Rain at 2:00 PM/.test(t[1])) throw new Error('second card: ' + t[1]);
});

check('chip: cards keep their size and place; a long name is cut inside the card', async (page) => {
  await loadWxA(page, calm(), (pt) => pt === GOLDEN ? [nwsFeat('Hurricane Force Wind Warning', 'Extreme', END), nwsFeat('Heat Advisory', 'Minor', END)] : []);
  const more = await page.evaluate(() => { const c = document.querySelector('.wx'), m = c.querySelector('.wx-chip-more'); if (!m) return null; const r = m.getBoundingClientRect(); return { text: m.textContent.trim(), w: r.width, inside: r.right <= c.getBoundingClientRect().right }; });
  if (!more || more.text !== '+1' || !more.w || !more.inside) throw new Error('the +1 is lost on a long name: ' + JSON.stringify(more));
  const rects = () => page.evaluate(() => [].map.call(document.querySelectorAll('.wx'), (c) => { const r = c.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round).join(','); }));
  const inside = await page.evaluate(() => { const c = document.querySelector('.wx'), k = c.querySelector('.wx-chip'); return k.getBoundingClientRect().right <= c.getBoundingClientRect().right; });
  if (!inside) throw new Error('chip sticks out of the card');
  const withA = await rects();
  await page.evaluate(() => YingSettings.change((s) => { s.alerts = false; }));
  const without = await rects();
  if (withA.join('|') !== without.join('|')) throw new Error('layout moved: ' + withA + ' vs ' + without);
  if (await chipOf(page, 0)) throw new Error('chip still there with alerts off');
});

check('status line: a warning on a city on page two is announced on page one, and goes with the alert', async (page) => {
  await loadWxA(page, calm(), (pt) => pt === PHOENIX ? [nwsFeat('Flash Flood Warning', 'Severe', '2026-12-05T18:30:00Z')] : [], { cities: CITIES6 });
  const read = () => page.evaluate(() => { const e = document.getElementById('weather-status'); return { t: e.textContent, c: e.className }; });
  let st = await read();
  if (st.t !== 'Warning in Phoenix' || !/alert-warning/.test(st.c)) throw new Error('status: ' + JSON.stringify(st));
  // No network from here on: the alert still leaves at its end time.
  await page.unroute(/api\.weather\.gov/);
  await page.route(/api\.weather\.gov/, (r) => r.abort());
  await page.clock.fastForward(31 * 60 * 1000);
  st = await read();
  if (/Phoenix/.test(st.t)) throw new Error('alert outlived its end: ' + st.t);
});

const footFit = (page) => page.evaluate(() => { const f = document.querySelector('.weather-foot'), s = document.getElementById('weather-status'); return { t: s.textContent, sw: f.scrollWidth, cw: f.clientWidth, ellipsis: getComputedStyle(f).textOverflow }; });
const citiesNamed = (name) => CITIES6.map((c) => c.name === 'Phoenix, AZ' ? { name, lat: 33.4484, lon: -112.074 } : c);

check('status line: "Warning in Colorado Springs" fits the footer beside the page dots', async (page) => {
  await loadWxA(page, calm(), (pt) => pt === PHOENIX ? [nwsFeat('Severe Thunderstorm Warning', 'Severe', END)] : [], { cities: citiesNamed('Colorado Springs, CO') });
  const r = await footFit(page);
  if (r.t !== 'Warning in Colorado Springs') throw new Error('text: ' + r.t);
  if (r.sw > r.cw + 1) throw new Error('does not fit: ' + JSON.stringify(r));
});

check('status line: a very long city name is cut with an ellipsis, not mid-letter', async (page) => {
  await loadWxA(page, calm(), (pt) => pt === PHOENIX ? [nwsFeat('Severe Thunderstorm Warning', 'Severe', END)] : [], { cities: citiesNamed('Winston-Salem-Greensboro Triad, NC') });
  const r = await footFit(page);
  if (r.t !== 'Warning in Winston-Salem-Greensboro Triad') throw new Error('text: ' + r.t);
  if (r.ellipsis !== 'ellipsis') throw new Error('no ellipsis: ' + JSON.stringify(r));
});

check('status line: no announcement when the warning is on the visible page, or alerts are off', async (page) => {
  await loadWxA(page, calm(), (pt) => pt === GOLDEN ? [nwsFeat('Tornado Warning', 'Extreme', END)] : [], { cities: CITIES6 });
  if (/Tornado/.test(await page.evaluate(() => document.getElementById('weather-status').textContent))) throw new Error('announced for a visible card');
});

check('status line: alerts off hides the page-two announcement', async (page) => {
  await loadWxA(page, calm(), (pt) => pt === PHOENIX ? [nwsFeat('Flash Flood Warning', 'Severe', END)] : [], { cities: CITIES6 });
  await page.evaluate(() => YingSettings.change((s) => { s.alerts = false; }));
  if (/Phoenix/.test(await page.evaluate(() => document.getElementById('weather-status').textContent))) throw new Error('still announced');
});

check('untilText: same day, another day, in the city\'s own time zone', async (page) => {
  await loadWxA(page, calm(), () => []);
  const r = await page.evaluate(() => {
    const c = YingSettings.get().cities[0], now = Date.parse('2026-12-05T18:00:00Z');
    return [YingWeather.untilText(c, Date.parse('2026-12-05T23:00:00Z'), now), YingWeather.untilText(c, Date.parse('2026-12-07T01:00:00Z'), now)];
  });
  if (r[0] !== 'until 4:00 PM' || r[1] !== 'until Sun 6:00 PM') throw new Error(r.join(' | '));
});

check('forecast screen: alerts above the days with event, headline and end; a fourth is "+1 more"', async (page) => {
  await loadWxA(page, wxFixture({ offset: DEN, start: '2026-12-05T11:00', hours: at3h(80, 61) }), (pt) => pt === GOLDEN ? [
    nwsFeat('Heat Advisory', 'Minor', END), nwsFeat('Tornado Warning', 'Extreme', END), nwsFeat('Flash Flood Watch', 'Severe', END), nwsFeat('Wind Advisory', 'Minor', END)] : []);
  await openFc(page);
  const r = await page.evaluate(() => {
    const rows = [].map.call(document.querySelectorAll('.fc-alerts .fc-alert'), (e) => e.textContent);
    const more = document.querySelector('.fc-alerts .fc-alert-more');
    const p = document.querySelector('.panel.fc').getBoundingClientRect();
    const small = [].filter.call(document.querySelectorAll('.fc-alerts *'), (e) => e.children.length === 0 && e.textContent.trim() && parseFloat(getComputedStyle(e).fontSize) < 24).length;
    const before = document.querySelector('.fc-alerts').compareDocumentPosition(document.querySelector('.fc-days')) & 4;
    return { rows, more: more && more.textContent, bottom: p.bottom, top: p.top, small, before };
  });
  if (r.rows.length !== 3) throw new Error('rows ' + r.rows.length);
  if (!/^Tornado Warning/.test(r.rows[0]) || !/Tornado Warning issued/.test(r.rows[0]) || !/until 4:00 PM/.test(r.rows[0])) throw new Error('first row: ' + r.rows[0]);
  if (r.more !== '+1 more') throw new Error('more: ' + r.more);
  if (!r.before) throw new Error('alerts are not above the days');
  if (r.small) throw new Error('text under 24px');
  if (r.bottom > 1040 || r.top < 0) throw new Error('panel ' + r.top + '..' + r.bottom);
});

check('forecast screen: a calm city shows no alert block and the panel stays where it was', async (page) => {
  await loadWxA(page, calm(), () => []);
  await openFc(page);
  const r = await page.evaluate(() => ({ n: document.querySelectorAll('.fc-alerts').length, top: document.querySelector('.panel.fc').getBoundingClientRect().top }));
  if (r.n || r.top !== 190) throw new Error(JSON.stringify(r));
});

check('forecast screen: paging between a city with an alert and one without keeps the panel in the same place', async (page) => {
  await loadWxA(page, calm(), (pt) => pt === GOLDEN ? [nwsFeat('Winter Weather Advisory', 'Minor', END)] : []);
  await openFc(page);
  const tops = [];
  for (let i = 0; i < 3; i++) {
    tops.push(await page.evaluate(() => Math.round(document.querySelector('.panel.fc').getBoundingClientRect().top)));
    await page.keyboard.press('ArrowRight');
  }
  if (tops[0] !== tops[1] || tops[1] !== tops[2]) throw new Error('tops ' + tops.join(','));
});

check('forecast screen: the footer says alerts were not checked only when they are stale', async (page) => {
  await loadWxA(page, calm(), () => [], { idleMinutes: 0 });   // no ambient mode while the clock runs ahead
  await openFc(page);
  const foot = () => page.evaluate(() => document.querySelector('.fc-foot').textContent);
  if (/not checked/.test(await foot())) throw new Error('fresh: ' + await foot());
  await page.keyboard.press('Escape');
  await page.unroute(/api\.weather\.gov/);
  await page.route(/api\.weather\.gov/, (r) => r.abort());
  await page.clock.fastForward(21 * 60 * 1000);
  await openFc(page);
  const f = await foot();
  if (!/Alerts not checked since 11:0\d AM/.test(f)) throw new Error('stale: ' + f);
});

check('no alerts anywhere: the weather column reads exactly as it does with alerts off', async (page) => {
  await loadWxA(page, calm(), () => []);
  const read = () => page.evaluate(() => document.querySelector('.weather').innerText);
  const on = await read();
  await page.evaluate(() => YingSettings.change((s) => { s.alerts = false; }));
  if (on !== await read()) throw new Error('differs: ' + JSON.stringify(on));
});

/* ---------- Weather alerts in ambient mode ---------- */

// Loads with alerts, then lets the idle timer put the screen into ambient mode.
async function ambientWith(page, nws, minutesAfter) {
  await loadWxA(page, calm(), nws, { idleMinutes: 2 });
  await page.clock.fastForward((minutesAfter || 3) * 60 * 1000);
  await page.waitForFunction(() => document.documentElement.classList.contains('ambient'));
}
const alertLine = (page) => page.evaluate(() => { const e = document.getElementById('alert-line'); return e && { text: e.textContent, shown: e.offsetHeight > 0, color: getComputedStyle(e).color, inClock: !!document.querySelector('.clock').contains(e), above: e.compareDocumentPosition(document.getElementById('next-line')) & 4 }; });

check('ambient: a warning shows one red line above the next-event line, inside the drifting clock', async (page) => {
  await ambientWith(page, (pt) => pt === GOLDEN ? [nwsFeat('Tornado Warning', 'Extreme', END)] : []);
  const l = await alertLine(page);
  if (!l || l.text !== 'Tornado Warning · Golden · until 4:00 PM') throw new Error('line: ' + JSON.stringify(l));
  if (!l.shown || !l.inClock || !l.above) throw new Error('placement: ' + JSON.stringify(l));
  if (l.color === 'rgb(255, 255, 255)') throw new Error('not coloured: ' + l.color);
});

check('ambient: several warnings -> the most severe plus "+N more"', async (page) => {
  await ambientWith(page, (pt) => pt === GOLDEN ? [nwsFeat('Flood Warning', 'Severe', END), nwsFeat('Tornado Warning', 'Extreme', END)] : /28\.9342/.test(pt) ? [nwsFeat('Severe Thunderstorm Warning', 'Severe', END)] : []);
  const l = await alertLine(page);
  if (!l || l.text !== 'Tornado Warning · Golden · until 4:00 PM · +2 more') throw new Error('line: ' + JSON.stringify(l));
});

check('ambient: watches and advisories alone show no line', async (page) => {
  await ambientWith(page, (pt) => pt === GOLDEN ? [nwsFeat('Flash Flood Watch', 'Severe', END), nwsFeat('Heat Advisory', 'Minor', END)] : []);
  const l = await alertLine(page);
  if (!l || l.text || l.shown) throw new Error('line: ' + JSON.stringify(l));
});

check('ambient: the line leaves at the alert\'s end minute with no network', async (page) => {
  await loadWxA(page, calm(), (pt) => pt === GOLDEN ? [nwsFeat('Tornado Warning', 'Extreme', '2026-12-05T18:30:00Z')] : [], { idleMinutes: 2 });
  await page.unroute(/api\.weather\.gov/);
  await page.route(/api\.weather\.gov/, (r) => r.abort());
  await page.clock.fastForward(3 * 60 * 1000);
  await page.waitForFunction(() => document.documentElement.classList.contains('ambient'));
  if (!(await alertLine(page)).text) throw new Error('no line before the end');
  await page.clock.fastForward(28 * 60 * 1000);
  const l = await alertLine(page);
  if (l.text || l.shown) throw new Error('still there: ' + JSON.stringify(l));
});

check('ambient: a warning that arrives while ambient appears, and alerts off clears it', async (page) => {
  let on = false;
  await loadWxA(page, calm(), (pt) => on && pt === GOLDEN ? [nwsFeat('Tornado Warning', 'Extreme', END)] : [], { idleMinutes: 2 });
  await page.clock.fastForward(3 * 60 * 1000);
  await page.waitForFunction(() => document.documentElement.classList.contains('ambient'));
  if ((await alertLine(page)).text) throw new Error('line with no alert');
  on = true;
  await page.clock.fastForward(6 * 60 * 1000);   // past the next five-minute check
  await page.waitForFunction(() => /Tornado/.test(document.getElementById('alert-line').textContent));
  await page.evaluate(() => YingSettings.change((s) => { s.alerts = false; }));
  if ((await alertLine(page)).text) throw new Error('line stayed after switching alerts off');
});

check('the alert line is not visible outside ambient mode', async (page) => {
  await loadWxA(page, calm(), (pt) => pt === GOLDEN ? [nwsFeat('Tornado Warning', 'Extreme', END)] : []);
  await page.evaluate(() => { document.getElementById('alert-line').textContent = 'Tornado Warning · Golden · until 4:00 PM'; });
  const l = await alertLine(page);
  if (l.shown) throw new Error('shown on the home screen');
});

check('ambient: the longest line fits without being cut', async (page) => {
  await loadWxA(page, calm(), () => []);
  const r = await page.evaluate(() => {
    document.documentElement.classList.add('ambient');
    const l = document.getElementById('alert-line');
    l.textContent = 'Severe Thunderstorm Warning · The Villages · until Sun 11:59 PM · +2 more';
    return [l.scrollWidth, l.clientWidth];
  });
  if (r[0] > r[1] + 1) throw new Error('cut: ' + r);
});

/* ---------- Review fixes: end times, scenes, start-up and bad data ---------- */

check('an alert with no NWS end time shows no "until" (its expiry only decides when it goes)', async (page) => {
  await loadWxA(page, calm(), (pt) => pt === GOLDEN ? [{ id: 'f', properties: { event: 'Flood Warning', severity: 'Severe', status: 'Actual', messageType: 'Alert', ends: null, expires: END, headline: 'Flood Warning until further notice' } }] : []);
  if (!await chipOf(page, 0)) throw new Error('no chip');
  const line = await page.evaluate(() => YingWeather.warningLine());
  if (line !== 'Flood Warning \u00b7 Golden') throw new Error('line: ' + line);
  await openFc(page);
  const w = await page.evaluate(() => document.querySelector('.fc-awhen').textContent);
  if (w) throw new Error('until shown: ' + w);
});

check('scene: a warning shows under the corner clock, in any scene', async (page) => {
  await loadWxA(page, calm(), (pt) => pt === GOLDEN ? [nwsFeat('Tornado Warning', 'Extreme', END)] : []);
  await page.evaluate(() => YingScenes.start('snow'));
  const r = await page.evaluate(() => { const e = document.querySelector('#scene .scene-alert'); if (!e) return null; const b = e.getBoundingClientRect(); return { t: e.textContent, size: parseFloat(getComputedStyle(e).fontSize), right: b.right, bottom: b.bottom, shown: e.offsetHeight > 0 }; });
  if (!r || r.t !== 'Tornado Warning \u00b7 Golden \u00b7 until 4:00 PM' || !r.shown) throw new Error('scene alert: ' + JSON.stringify(r));
  if (r.size < 24 || r.right > 1920 || r.bottom > 1080) throw new Error('layout: ' + JSON.stringify(r));
});

check('scene: no warning, no line', async (page) => {
  await loadWxA(page, calm(), (pt) => pt === GOLDEN ? [nwsFeat('Heat Advisory', 'Minor', END)] : []);
  await page.evaluate(() => YingScenes.start('snow'));
  const r = await page.evaluate(() => { const e = document.querySelector('#scene .scene-alert'); return e && { t: e.textContent, shown: e.offsetHeight > 0 }; });
  if (r && (r.t || r.shown)) throw new Error('line with no warning: ' + JSON.stringify(r));
});

check('ambient set to a scene: the warning still shows', async (page) => {
  await loadWxA(page, calm(), (pt) => pt === GOLDEN ? [nwsFeat('Tornado Warning', 'Extreme', END)] : [], { idleMinutes: 2, ambientShows: 'fire' });
  await page.clock.fastForward(3 * 60 * 1000);
  await page.waitForFunction(() => YingScenes.current() === 'fire');
  const t = await page.evaluate(() => { const e = document.querySelector('#scene .scene-alert'); return e && e.textContent; });
  if (!/Tornado Warning/.test(t || '')) throw new Error('scene alert: ' + t);
});

check('cached alerts are on the cards at start-up, before any request answers', async (page) => {
  const city = { name: 'Golden, CO', lat: 39.75, lon: -105.25 }, key = '39.750,-105.250';
  const wx = wxFixture({ offset: DEN });
  const ts = Date.parse('2026-12-05T17:55:00Z');
  await page.addInitScript(([w, a, s]) => {
    localStorage.setItem('yingtv.settings.v1', s);
    localStorage.setItem('yingtv.weather.v3', w);
    localStorage.setItem('yingtv.alerts.v1', a);
  }, [JSON.stringify({ ts, data: { [key]: wx } }),
    JSON.stringify({ ts, okAt: { [key]: ts }, byCity: { [key]: [{ id: 'a', event: 'Tornado Warning', tier: 'warning', severity: 4, headline: 'h', ends: Date.parse(END), until: Date.parse(END) }] } }),
    JSON.stringify({ cities: [city], idleMinutes: 0 })]);
  await page.unroute(/open-meteo\.com/);
  await page.route(/open-meteo\.com|api\.weather\.gov/, () => {});   // nothing ever answers
  await page.clock.install({ time: new Date('2026-12-05T18:00:00Z') });
  await page.goto(URL);
  await page.waitForFunction(() => document.querySelector('.wx .wx-chip'), null, { timeout: 3000 });
});

check('hourly data with missing or empty arrays never breaks the cards or the forecast screen', async (page) => {
  const fix = wxFixture({ offset: DEN });
  fix.hourly = { time: ['2026-12-05T11:00', '2026-12-05T12:00', '2026-12-05T13:00'], temperature_2m: [null, 5, 6] };   // no probability, no codes, one null
  await loadWx(page, fix);
  const t = await page.evaluate(() => [].map.call(document.querySelectorAll('.wx'), (c) => c.querySelector('.temp').textContent + '|' + c.querySelector('.cond').textContent));
  if (t.length !== 3 || t.some((x) => !/^\d+°?F?\|Clear$/.test(x.replace('°', '')))) throw new Error('cards: ' + t);
  await openFc(page);
  const n = await page.evaluate(() => document.querySelectorAll('.fc-hours .fc-hour').length);
  if (n !== 2) throw new Error('strip columns (the null hour is skipped): ' + n);
});

/* ---------- More scenes: world clock ---------- */

// Loads with each of the first cities answering with its own UTC offset (seconds), at 11:00 in Denver.
async function loadOffsets(page, offsets, settings) {
  await page.unroute(/open-meteo\.com/);
  await page.route(/open-meteo\.com/, (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(offsets.map((o) => wxFixture({ offset: o }))) }));
  if (settings) await page.addInitScript(([k, v]) => { localStorage.setItem(k, v); }, [IDLE_KEY, JSON.stringify(settings)]);
  await page.clock.install({ time: new Date('2026-12-05T18:00:00Z') });
  await page.goto(URL);
  if (offsets.length) await page.waitForFunction(() => document.querySelectorAll('.wx .ico').length > 0);
  else await page.waitForSelector('.tile.app');
}
const worldCards = (page) => page.evaluate(() => [].map.call(document.querySelectorAll('#scene .world-card'), (c) => ({
  name: c.querySelector('.world-name').textContent, time: c.querySelector('.world-time').textContent, day: c.querySelector('.world-day').textContent })));

check('world clock: each city shows its own local time and whether it is today, tomorrow or yesterday', async (page) => {
  await loadOffsets(page, [-25200, -18000, 46800]);
  await page.evaluate(() => YingScenes.start('worldclock'));
  const c = await worldCards(page);
  const want = [['Golden', '11:00 AM', 'Today'], ['The Villages', '1:00 PM', 'Today'], ['Cincinnati', '7:00 AM', 'Tomorrow']];
  if (JSON.stringify(c.map((x) => [x.name, x.time, x.day])) !== JSON.stringify(want)) throw new Error('cards: ' + JSON.stringify(c));
});

check('world clock: 24-hour clock, and yesterday for a city behind the TV', async (page) => {
  await loadOffsets(page, [-25200, -43200, 0], { clock: '24' });   // 11:00 here; UTC-12 is 06:00 the same day; UTC is 18:00
  await page.evaluate(() => YingScenes.start('worldclock'));
  const c = await worldCards(page);
  if (c[0].time !== '11:00' || c[1].time !== '06:00' || c[2].time !== '18:00') throw new Error('times: ' + JSON.stringify(c));
});

check('world clock: yesterday', async (page) => {
  await page.clock.install({ time: new Date('2026-12-05T08:00:00Z') });   // 01:00 in Denver; UTC-12 is 20:00 the day before
  await page.unroute(/open-meteo\.com/);
  await page.route(/open-meteo\.com/, (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify([wxFixture({ offset: -25200 }), wxFixture({ offset: -43200 }), wxFixture({ offset: 0 })]) }));
  await page.goto(URL);
  await page.waitForFunction(() => document.querySelectorAll('.wx .ico').length > 0);
  await page.evaluate(() => YingScenes.start('worldclock'));
  const c = await worldCards(page);
  if (c[1].day !== 'Yesterday' || c[1].time !== '8:00 PM') throw new Error('card: ' + JSON.stringify(c[1]));
});

check('world clock: a city with no weather data shows no time rather than a wrong one', async (page) => {
  await page.evaluate(() => YingScenes.start('worldclock'));   // the default test setup has no weather
  const c = await worldCards(page);
  if (c.length !== 3 || c.some((x) => x.time !== '--:--')) throw new Error('cards: ' + JSON.stringify(c));
});

check('world clock: six cities fit the screen with text at least 24px', async (page) => {
  await loadOffsets(page, [-25200, -18000, -21600, -25200, -28800, -18000], { cities: CITIES6 });
  await page.evaluate(() => YingScenes.start('worldclock'));
  const r = await page.evaluate(() => {
    const cards = [].slice.call(document.querySelectorAll('#scene .world-card'));
    const small = [].filter.call(document.querySelectorAll('#scene .world-card *'), (e) => e.children.length === 0 && e.textContent.trim() && parseFloat(getComputedStyle(e).fontSize) < 24).length;
    return { n: cards.length, out: cards.filter((c) => { const b = c.getBoundingClientRect(); return b.left < 0 || b.top < 0 || b.right > 1920 || b.bottom > 1080; }).length, small };
  });
  if (r.n !== 6 || r.out || r.small) throw new Error(JSON.stringify(r));
});

check('world clock: no cities -> a message, not a blank screen', async (page) => {
  await loadOffsets(page, [], { cities: [] });
  await page.evaluate(() => YingScenes.start('worldclock'));
  const t = await page.evaluate(() => document.querySelector('#scene .scene-world').textContent);
  if (!/Add cities/.test(t)) throw new Error('text: ' + t);
});

check('world clock: the times move on with the minute', async (page) => {
  await loadOffsets(page, [-25200, -18000, 46800]);
  await page.evaluate(() => YingScenes.start('worldclock'));
  await page.clock.fastForward(61 * 1000);
  const c = await worldCards(page);
  if (c[0].time !== '11:01 AM') throw new Error('time: ' + c[0].time);
});

/* ---------- More scenes: moon phase ---------- */

check('moon: the phase for known dates (a mean-cycle estimate, good to about a day)', async (page) => {
  const r = await page.evaluate(() => {
    const P = (iso) => YingScenes.moonPhase(Date.parse(iso));
    return { full: P('2026-12-24T01:28:00Z'), nw: P('2026-12-09T23:51:00Z'), q1: P('2026-12-17T00:00:00Z'), q3: P('2026-12-31T12:00:00Z'),
      a: P('2026-12-17T00:00:00Z').fraction, b: P('2027-01-15T12:41:00Z').fraction };
  });
  if (r.full.fraction < 0.98 || r.full.name !== 'Full moon') throw new Error('full: ' + JSON.stringify(r.full));
  if (r.nw.fraction > 0.02 || r.nw.name !== 'New moon') throw new Error('new: ' + JSON.stringify(r.nw));
  if (!r.q1.waxing || r.q1.name !== 'First quarter' || Math.abs(r.q1.fraction - 0.5) > 0.1) throw new Error('first quarter: ' + JSON.stringify(r.q1));
  if (r.q3.waxing || r.q3.name !== 'Last quarter') throw new Error('last quarter: ' + JSON.stringify(r.q3));
  if (r.q1.daysToFull < 6 || r.q1.daysToFull > 8) throw new Error('days to full from the 17th: ' + r.q1.daysToFull);
});

check('moon: the eight names, in order, across one cycle', async (page) => {
  const names = await page.evaluate(() => { const o = []; for (let d = 0; d < 29.53; d += 0.25) { const n = YingScenes.moonPhase(Date.parse('2026-12-09T23:51:00Z') + d * 86400000).name; if (o[o.length - 1] !== n) o.push(n); } return o; });
  const want = ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'];
  if (names[names.length - 1] === 'New moon') names.pop();   // the cycle comes round to the new moon again
  if (names.join() !== want.join()) throw new Error(names.join());
});

async function moonAt(page, iso) {
  await page.clock.install({ time: new Date(iso) });
  await page.reload();
  await page.waitForSelector('.tile.app');
  await page.evaluate(() => YingScenes.start('moon'));
}
const moonLook = (page) => page.evaluate(() => {
  const sc = document.getElementById('scene'), disc = sc.querySelector('.moon-disc'), lit = sc.querySelector('.moon-lit');
  const d = disc.getBBox(), l = lit && lit.getAttribute('d') ? lit.getBBox() : null;
  return { name: sc.querySelector('.moon-name').textContent, info: sc.querySelector('.moon-info').textContent,
    cx: d.x + d.width / 2, litCx: l && l.width > 1 ? l.x + l.width / 2 : null, litW: l ? l.width : 0, discW: d.width };
});

check('moon: a waxing moon is lit on the right, a waning one on the left; full is whole, new is dark', async (page) => {
  await moonAt(page, '2026-12-14T00:00:00Z');   // waxing crescent
  let m = await moonLook(page);
  if (m.name !== 'Waxing crescent' || !(m.litCx > m.cx) || !(m.litW <= m.discW * 0.5 + 1)) throw new Error('waxing: ' + JSON.stringify(m));
  await moonAt(page, '2026-12-21T00:00:00Z');   // waxing gibbous
  m = await moonLook(page);
  if (m.name !== 'Waxing gibbous' || !(m.litCx > m.cx) || !(m.litW > m.discW * 0.5 + 1)) throw new Error('gibbous: ' + JSON.stringify(m));
  await moonAt(page, '2026-12-28T00:00:00Z');   // waning gibbous
  m = await moonLook(page);
  if (m.name !== 'Waning gibbous' || !(m.litCx < m.cx) || !(m.litW > m.discW * 0.5 + 1)) throw new Error('waning gibbous: ' + JSON.stringify(m));
  await moonAt(page, '2027-01-04T00:00:00Z');   // waning crescent
  m = await moonLook(page);
  if (m.name !== 'Waning crescent' || !(m.litCx < m.cx) || !(m.litW <= m.discW * 0.5 + 1)) throw new Error('waning: ' + JSON.stringify(m));
  await moonAt(page, '2026-12-24T01:28:00Z');
  m = await moonLook(page);
  if (m.name !== 'Full moon' || Math.abs(m.litW - m.discW) > 4) throw new Error('full: ' + JSON.stringify(m));
  await moonAt(page, '2026-12-09T23:51:00Z');
  m = await moonLook(page);
  if (m.name !== 'New moon' || m.litCx !== null) throw new Error('new: ' + JSON.stringify(m));
});

check('moon: the info line says how lit it is and when the next full or new moon comes', async (page) => {
  await moonAt(page, '2026-12-17T00:00:00Z');
  let m = await moonLook(page);
  if (!/^\d+% lit · Full moon in 7 days$/.test(m.info)) throw new Error('waxing info: ' + m.info);
  await moonAt(page, '2026-12-28T00:00:00Z');
  m = await moonLook(page);
  if (!/^\d+% lit · New moon in \d+ days$/.test(m.info)) throw new Error('waning info: ' + m.info);
  await moonAt(page, '2026-12-23T12:00:00Z');
  m = await moonLook(page);
  if (!/Full moon (tomorrow|today)$/.test(m.info)) throw new Error('near info: ' + m.info);
});

check('moon: text is at least 24px, and the scene moves on to the next phase while it runs', async (page) => {
  await moonAt(page, '2026-12-17T00:00:00Z');
  const small = await page.evaluate(() => [].filter.call(document.querySelectorAll('#scene .moon-name, #scene .moon-info'), (e) => parseFloat(getComputedStyle(e).fontSize) < 24).length);
  if (small) throw new Error('small text');
  await page.clock.setSystemTime(new Date('2026-12-31T12:00:00Z'));
  await page.clock.fastForward(11 * 60 * 1000);
  const m = await moonLook(page);
  if (m.name !== 'Last quarter') throw new Error('still ' + m.name);
});

/* ---------- More scenes: sunrise timelapse ---------- */

check('sunrise: every layer runs the same slow cycle, back and forth, so sky, sun and clouds stay in step', async (page) => {
  await page.evaluate(() => YingScenes.start('sunrise'));
  const r = await page.evaluate(() => [].map.call(document.querySelectorAll('#scene .anim'), (e) => {
    const c = getComputedStyle(e); return [c.animationDuration || c.webkitAnimationDuration, c.animationDirection || c.webkitAnimationDirection, c.animationIterationCount, c.animationDelay];
  }));
  if (r.length < 6) throw new Error('only ' + r.length + ' animated layers');
  const durations = new Set(r.map((x) => x[0])), dirs = new Set(r.map((x) => x[1])), delays = new Set(r.map((x) => x[3]));
  if (durations.size !== 1 || parseFloat([...durations][0]) < 60) throw new Error('durations: ' + [...durations]);
  if (dirs.size !== 1 || [...dirs][0] !== 'alternate') throw new Error('directions: ' + [...dirs]);
  if (delays.size !== 1 || parseFloat([...delays][0]) !== 0) throw new Error('delays differ: ' + [...delays]);
  if (r.some((x) => x[2] !== 'infinite')) throw new Error('not looping');
});

check('sunrise: the sun is drawn behind the ridges, and the ridges behind nothing but the clock', async (page) => {
  await page.evaluate(() => YingScenes.start('sunrise'));
  const r = await page.evaluate(() => {
    const kids = [].slice.call(document.querySelector('#scene .scene-sunrise').children);
    const at = (cls) => kids.findIndex((e) => e.classList.contains(cls));
    return { sun: at('sun-sun'), back: at('sun-ridge-back'), front: at('sun-ridge-front'), clock: at('scene-clock'), sky: at('sun-sky-day') };
  });
  if (!(r.sky >= 0 && r.sky < r.sun && r.sun < r.back && r.back < r.front)) throw new Error('order: ' + JSON.stringify(r));
});

check('sunrise: the picker still shows a dawn, not a black night', async (page) => {
  await page.evaluate(() => YingSettingsUI.openScenePicker());
  const r = await page.evaluate(() => {
    const card = document.querySelector('[data-nav-id="scene:sunrise"]');
    const dawn = card.querySelector('.sun-sky-dawn'), day = card.querySelector('.sun-sky-day');
    return { dawn: parseFloat(getComputedStyle(dawn).opacity), day: parseFloat(getComputedStyle(day).opacity) };
  });
  if (!(r.dawn > 0.8 && r.day < 0.2)) throw new Error(JSON.stringify(r));
});

check('lofi: the window frame sits over the city, and the room items move on their own', async (page) => {
  await page.evaluate(() => YingScenes.start('lofi'));
  const r = await page.evaluate(() => {
    const root = document.querySelector('#scene .scene-lofi');
    if (!root) return { missing: true };
    const kids = [].slice.call(root.children);
    const at = (cls) => kids.findIndex((e) => e.classList.contains(cls));
    const anims = [].slice.call(root.querySelectorAll('.anim')).map((e) => e.className.baseVal || e.className);
    const has = (c) => anims.some((a) => a.indexOf(c) >= 0);
    return { city: at('lofi-city'), rain: at('lofi-rain'), frame: at('lofi-frame'), clock: at('scene-clock'),
      n: anims.length, lamp: has('lofi-lamp'), steam: has('lofi-steam'), plant: has('lofi-plant'), lights: has('lofi-lights'), rainAnim: has('lofi-rain') };
  });
  if (r.missing) throw new Error('no .scene-lofi');
  if (!(r.city >= 0 && r.city < r.rain && r.rain < r.frame)) throw new Error('order: ' + JSON.stringify(r));
  if (!(r.n >= 5 && r.lamp && r.steam && r.plant && r.lights && r.rainAnim && r.clock >= 0)) throw new Error(JSON.stringify(r));
});

check('lofi: the animations are slow, none under two seconds', async (page) => {
  await page.evaluate(() => YingScenes.start('lofi'));
  const d = await page.evaluate(() => [].slice.call(document.querySelectorAll('#scene .scene-lofi .anim')).map((e) =>
    parseFloat(getComputedStyle(e).animationDuration)));
  if (!d.length || d.some((x) => !(x >= 2))) throw new Error(JSON.stringify(d));
});

check('lofi: the picker still shows the room lamp lit', async (page) => {
  await page.evaluate(() => YingSettingsUI.openScenePicker());
  const r = await page.evaluate(() => {
    const card = document.querySelector('[data-nav-id="scene:lofi"]');
    const lamp = card && card.querySelector('.lofi-lamp');
    return lamp ? parseFloat(getComputedStyle(lamp).opacity) : -1;
  });
  if (!(r > 0.5)) throw new Error('lamp opacity ' + r);
});

const timerText = (page) => page.evaluate(() => document.querySelector('#scene .timer-time').textContent);
const fakeNow = (page) => page.evaluate(() => {
  window.__t = Date.now();
  Date.now = () => window.__t;
  window.__adv = (ms) => { window.__t += ms; };
});

check('timer: starts at ten minutes with a corner clock, and is in the Scenes picker but not the ambient one', async (page) => {
  await page.evaluate(() => YingScenes.start('timer'));
  const r = await page.evaluate(() => ({ t: document.querySelector('#scene .timer-time').textContent, clock: !!document.querySelector('#scene .scene-clock') }));
  if (r.t !== '10:00' || !r.clock) throw new Error(JSON.stringify(r));
  await page.evaluate(() => { YingScenes.stop(); YingSettingsUI.openScenePicker(); });
  if (!(await page.$('[data-nav-id="scene:timer"]'))) throw new Error('not in the Scenes picker');
  await page.keyboard.press('Escape');
  await page.evaluate(() => YingSettingsUI.open());
  await page.evaluate(() => document.querySelector('[data-nav-id="ambshow"]').click());
  await page.waitForTimeout(200);
  const amb = await page.evaluate(() => [].slice.call(document.querySelectorAll('[data-nav-id^="scene:"]')).map((e) => e.getAttribute('data-nav-id')));
  if (amb.indexOf('scene:snow') < 0) throw new Error('ambient picker did not open: ' + JSON.stringify(amb));
  if (amb.indexOf('scene:timer') >= 0) throw new Error('ambient picker has the timer');
});

check('timer: Up/Down change minutes by one, Left/Right by five, within 1 to 99', async (page) => {
  await page.evaluate(() => YingScenes.start('timer'));
  const press = async (k, n) => { for (let i = 0; i < (n || 1); i++) await page.keyboard.press(k); };
  await press('ArrowUp');
  if (await timerText(page) !== '11:00') throw new Error('up: ' + await timerText(page));
  await press('ArrowDown', 2);
  if (await timerText(page) !== '9:00') throw new Error('down: ' + await timerText(page));
  await press('ArrowRight');
  if (await timerText(page) !== '14:00') throw new Error('right: ' + await timerText(page));
  await press('ArrowLeft', 2);
  if (await timerText(page) !== '4:00') throw new Error('left: ' + await timerText(page));
  await press('ArrowLeft');
  if (await timerText(page) !== '1:00') throw new Error('floor: ' + await timerText(page));
  await press('ArrowDown');
  if (await timerText(page) !== '1:00') throw new Error('floor holds: ' + await timerText(page));
  await press('ArrowRight', 30);
  if (await timerText(page) !== '99:00') throw new Error('ceiling: ' + await timerText(page));
  if (await page.evaluate(() => YingScenes.current()) !== 'timer') throw new Error('a key closed the timer');
});

check('timer: OK starts, counts down, pauses and resumes from where it stopped', async (page) => {
  await page.evaluate(() => YingScenes.start('timer'));
  await fakeNow(page);
  await page.keyboard.press('Enter');
  await page.evaluate(() => window.__adv(61000));
  await page.waitForTimeout(500);
  if (await timerText(page) !== '8:59') throw new Error('running: ' + await timerText(page));
  await page.keyboard.press('Enter');   // pause
  await page.evaluate(() => window.__adv(120000));
  await page.waitForTimeout(500);
  if (await timerText(page) !== '8:59') throw new Error('paused moved: ' + await timerText(page));
  await page.keyboard.press('Enter');   // resume
  await page.evaluate(() => window.__adv(60000));
  await page.waitForTimeout(500);
  if (await timerText(page) !== '7:59') throw new Error('resumed: ' + await timerText(page));
});

check('timer: while it runs, the arrow keys leave the time alone', async (page) => {
  await page.evaluate(() => YingScenes.start('timer'));
  await fakeNow(page);
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(400);
  if (await timerText(page) !== '10:00') throw new Error(await timerText(page));
  if (await page.evaluate(() => YingScenes.current()) !== 'timer') throw new Error('closed');
});

check("timer: at zero it says Time's up, flashes, survives a failing beep, and OK sets it again", async (page) => {
  await page.evaluate(() => { window.AudioContext = window.webkitAudioContext = function () { throw new Error('no audio'); }; });
  await page.evaluate(() => YingScenes.start('timer'));
  await fakeNow(page);
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  for (let i = 0; i < 9; i++) await page.keyboard.press('ArrowDown');   // 1:00
  await page.keyboard.press('Enter');
  await page.evaluate(() => window.__adv(60500));
  await page.waitForTimeout(500);
  const r = await page.evaluate(() => ({ t: document.querySelector('#scene .timer-time').textContent, flash: !!document.querySelector('#scene .timer-flash.anim') }));
  if (!/Time.s up/.test(r.t) || !r.flash) throw new Error(JSON.stringify(r));
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  const r2 = await page.evaluate(() => ({ t: document.querySelector('#scene .timer-time').textContent, flash: !!document.querySelector('#scene .timer-flash') }));
  if (r2.t !== '1:00' || r2.flash) throw new Error('reset: ' + JSON.stringify(r2));
  if (errs.length) throw new Error(errs.join('; '));
});

check('timer: Back closes it, and so does any other button; the countdown stops with it', async (page) => {
  await page.evaluate(() => YingScenes.start('timer'));
  await page.keyboard.press('Escape');
  if (await page.evaluate(() => YingScenes.current()) !== null) throw new Error('Back left it open');
  await page.evaluate(() => YingScenes.start('timer'));
  await page.keyboard.press('Digit1');
  if (await page.evaluate(() => YingScenes.current()) !== null) throw new Error('another key left it open');
  await page.evaluate(() => YingScenes.start('snow'));
  await page.keyboard.press('ArrowUp');
  if (await page.evaluate(() => YingScenes.current()) !== null) throw new Error('arrow should still close other scenes');
});

check('scroll cue: a list with more below shows "More below" in 24px+ type, and it goes away at the end', async (page) => {
  await page.evaluate(() => YingSettingsUI.openScenePicker());
  const st = () => page.evaluate(() => {
    const h = document.querySelector('.scroll-hint');
    return h && { shown: getComputedStyle(h).display !== 'none', text: h.textContent, size: parseFloat(getComputedStyle(h).fontSize) };
  });
  const a = await st();
  if (!a || !a.shown || !/More below/.test(a.text) || a.size < 24) throw new Error('at top: ' + JSON.stringify(a));
  await page.evaluate(() => { const sc = document.querySelector('.panel.scenes .scroller'); sc.scrollTop = sc.scrollHeight; });
  await page.waitForTimeout(200);
  const z = await st();
  if (z.shown) throw new Error('still shown at the bottom');
});

check('timer: the picker still shows ten minutes on the face', async (page) => {
  await page.evaluate(() => YingSettingsUI.openScenePicker());
  const t = await page.evaluate(() => { const c = document.querySelector('[data-nav-id="scene:timer"] .timer-time'); return c && c.textContent; });
  if (t !== '10:00') throw new Error(String(t));
});

/* ---------- Night sky ---------- */
const LAUNCH_FIXTURE = require('fs').readFileSync(path.resolve(__dirname, 'fixtures/launches-upcoming.json'), 'utf8');

async function nightSky(page, opts) {
  opts = opts || {};
  await page.unroute(/thespacedevs\.com/);
  await page.route(/thespacedevs\.com/, (r) => opts.offline ? r.abort()
    : r.fulfill({ status: 200, contentType: 'application/json', body: LAUNCH_FIXTURE, headers: { 'Access-Control-Allow-Origin': '*' } }));
  await page.clock.setFixedTime(new Date('2026-12-12T19:30:00-07:00'));
  await page.evaluate(() => localStorage.removeItem('yingtv.launches.v1'));
  await page.reload();
  await page.waitForSelector('.tile.app');
  await page.evaluate(() => YingScenes.start('nightsky'));
  if (!opts.offline) await page.waitForSelector('.ns-launches .ns-row:not(.ns-empty)');
  else await page.waitForTimeout(300);
  return page.evaluate(() => ({
    title: document.querySelector('.ns-title').textContent,
    sub: document.querySelector('.ns-sub').textContent,
    planets: [].map.call(document.querySelectorAll('.ns-planets .ns-name'), (e) => e.textContent),
    upNow: [].map.call(document.querySelectorAll('.ns-planets .ns-tag'), (e) => e.textContent),
    launches: [].map.call(document.querySelectorAll('.ns-launches .ns-row'), (e) => e.textContent),
    lines: [].map.call(document.querySelectorAll('.ns-foot .ns-line'), (e) => e.textContent),
    clock: !!document.querySelector('#scene .scene-clock')
  }));
}

check('night sky: tonight over the first city, planets, meteors and the Moon', async (page) => {
  const r = await nightSky(page);
  if (r.title !== 'Tonight over Golden') throw new Error('title: ' + r.title);
  if (!/^Dark 5:06 PM to 6:43 AM/.test(r.sub)) throw new Error('sub: ' + r.sub);
  if (r.planets.join() !== 'Venus,Jupiter,Mars,Saturn') throw new Error('planets: ' + r.planets);
  if (r.upNow.length !== 1 || !/^Up now · south/.test(r.upNow[0])) throw new Error('up now: ' + r.upNow);
  if (!/^The Geminids peak tomorrow night · up to 120 an hour$/.test(r.lines[0])) throw new Error('meteors: ' + r.lines[0]);
  if (!/^Moon: /.test(r.lines[1])) throw new Error('moon: ' + r.lines[1]);
  if (!r.clock) throw new Error('no corner clock');
});

check('night sky: US launches, soonest first, with a countdown for the next one', async (page) => {
  const r = await nightSky(page);
  if (r.launches.length !== 4) throw new Error(r.launches.length + ' launches: ' + r.launches.join(' / '));
  if (!/^Tomorrow · 5:11 PMin 21 h 41 min/.test(r.launches[0]) || !/Falcon 9 · USSF-321/.test(r.launches[0]) || !/Vandenberg, CA · Go for launch/.test(r.launches[0]))
    throw new Error('first: ' + r.launches[0]);
  if (!/around 10 AM/.test(r.launches[1])) throw new Error('second (hour precision): ' + r.launches[1]);
});

check('night sky: a nearby launch says it can be seen and where to look', async (page) => {
  await page.evaluate(() => YingSettings.change((s) => { s.cities = [{ name: 'The Villages, FL', lat: 28.9342, lon: -81.9598 }]; }));
  const r = await nightSky(page);
  const cape = r.launches.find((t) => /Amazon Leo/.test(t));
  if (!cape || !/Visible from The Villages: look east/.test(cape)) throw new Error('Cape launch: ' + cape);
  if (r.launches.some((t) => /Vandenberg/.test(t) && /Visible/.test(t))) throw new Error('California launch marked visible from Florida');
});

check('night sky: offline, the launch list says it needs a connection; planets still show', async (page) => {
  const r = await nightSky(page, { offline: true });
  if (r.planets.length !== 4) throw new Error('planets: ' + r.planets);
  if (r.launches.length !== 1 || !/internet connection/.test(r.launches[0])) throw new Error('launches: ' + r.launches);
});

check('night sky: no redraws after it closes', async (page) => {
  await nightSky(page);
  await page.evaluate(() => YingScenes.stop());
  const err = await page.evaluate(() => { try { YingLaunches.ensure(); return ''; } catch (e) { return e.message; } });
  if (err) throw new Error(err);
  const left = await page.evaluate(() => document.querySelectorAll('#scene *').length);
  if (left) throw new Error(left + ' elements left in #scene');
});

(async () => {
  const browser = await chromium.launch();
  let failed = 0;
  for (const c of checks) {
    if (process.env.ONLY && c.name.indexOf(process.env.ONLY) < 0) continue;
    const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, timezoneId: 'America/Denver' });
    const page = await ctx.newPage();
    await page.route(/open-meteo\.com/, (r) => r.abort());
    await page.route(/api\.weather\.gov/, (r) => r.abort());   // nothing in the suite may reach the real NWS
    await page.route(/thespacedevs\.com/, (r) => r.abort());     // nor the real Launch Library (a check may route it first)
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
