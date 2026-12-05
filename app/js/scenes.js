/* Full-screen ambience scenes. Any key closes a scene: main.js owns the one any-key hook
   and calls YingScenes.stop() when current() is non-null. */
(function () {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';
  var LIST = [{ id: 'snow', name: 'Snowfall' }, { id: 'fire', name: 'Fireplace' }];
  var builders = { snow: buildSnow, fire: buildFire };   // id -> function (root, still) that fills the scene
  var showing = null, exitCb = null, timers = [];
  var DRIFT_MS = 3 * 60 * 1000;   // same burn-in drift interval as AMBIENT_DRIFT_MS in main.js
  var DRIFT_PX = 12;

  function rng(seed) { // mulberry32 (same as scenery.js)
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function div(cls, parent) {
    var e = document.createElement('div');
    e.className = cls;
    if (parent) parent.appendChild(e);
    return e;
  }

  /* ---------- Corner clock ---------- */
  function addClock(root) {
    var c = div('scene-clock', root);
    function update() {
      var d = new Date();
      c.textContent = window.YingSettings.timeText(d.getHours(), d.getMinutes());
    }
    update();
    timers.push(setInterval(update, 10000));
  }

  /* ---------- Snowfall ---------- */
  function snowLayer(parent, cls, seed, count, rMin, rMax, opacity) {
    var rand = rng(seed), layer = div('snow-layer ' + cls, parent);
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 1980 2160');   // 60px wider than the screen: covers the sway
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('opacity', opacity);
    // The pattern repeats every 1080px, so the -1080px slide loops seamlessly (flakes that
    // straddle a seam are drawn on both sides of it; circles outside the svg are skipped).
    var i, k;
    for (i = 0; i < count; i++) {
      var cx = rand() * 1980, cy = rand() * 1080, r = rMin + rand() * (rMax - rMin);
      for (k = -1; k < 3; k++) {
        var y = cy + k * 1080;
        if (y + r < 0 || y - r > 2160) continue;
        var c = document.createElementNS(NS, 'circle');
        c.setAttribute('cx', cx.toFixed(1));
        c.setAttribute('cy', y.toFixed(1));
        c.setAttribute('r', r.toFixed(2));
        c.setAttribute('fill', '#ffffff');
        svg.appendChild(c);
      }
    }
    layer.appendChild(svg);
  }

  function buildSnow(root, still) {
    var s = div('scene-snow', root);
    snowLayer(s, 'snow-far', 11, 140, 1.5, 2.5, 0.5);
    snowLayer(s, 'snow-mid', 22, 90, 2.5, 4, 0.7);
    snowLayer(s, 'snow-near', 33, 45, 4, 6.5, 0.9);
    if (!still) addClock(s);
  }

  /* ---------- Fireplace ---------- */
  function svgEl(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag), k;
    for (k in attrs) if (attrs.hasOwnProperty(k)) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  function svgBox(cls, parent, x, y, w, h) {   // absolutely placed div holding one svg
    var d = div(cls, parent);
    d.style.left = x + 'px'; d.style.top = y + 'px';
    d.style.width = w + 'px'; d.style.height = h + 'px';
    var svg = svgEl('svg', { viewBox: '0 0 ' + w + ' ' + h, 'aria-hidden': 'true' }, d);
    svg.style.width = w + 'px'; svg.style.height = h + 'px';
    return { div: d, svg: svg };
  }

  function buildFire(root, still) {
    var f = div('scene-fire', root);

    // Static room: wall, mantel, stone surround, firebox, hearth slab (one svg, never animated).
    var room = svgEl('svg', { viewBox: '0 0 1920 1080', 'aria-hidden': 'true', 'class': 'fire-room' }, f);
    svgEl('rect', { x: 430, y: 190, width: 1060, height: 56, rx: 8, fill: '#3a302b' }, room);
    svgEl('rect', { x: 430, y: 236, width: 1060, height: 10, fill: '#2c2420' }, room);
    svgEl('rect', { x: 500, y: 246, width: 920, height: 660, fill: '#3a302b' }, room);
    var r = rng(5), row, col, x, y, w;
    for (row = 0; row < 8; row++) {          // stone courses on the surround
      y = 246 + row * 82.5;
      svgEl('rect', { x: 500, y: y, width: 920, height: 4, fill: '#2c2420' }, room);
      x = 500 + (row % 2 ? 0 : 60);
      for (col = 0; col < 8; col++) {
        w = 130 + Math.round(r() * 40);
        if (x > 500 && x < 1420) svgEl('rect', { x: x, y: y, width: 4, height: 82.5, fill: '#2c2420' }, room);
        x += w;
      }
    }
    svgEl('path', { d: 'M590 906 L590 420 Q590 330 680 330 L1240 330 Q1330 330 1330 420 L1330 906 Z', fill: '#2c2420' }, room);
    svgEl('path', { d: 'M610 906 L610 424 Q610 350 684 350 L1236 350 Q1310 350 1310 424 L1310 906 Z', fill: '#060404' }, room);
    svgEl('rect', { x: 390, y: 906, width: 1140, height: 56, rx: 6, fill: '#2c2420' }, room);
    svgEl('rect', { x: 390, y: 962, width: 1140, height: 26, fill: '#3a302b' }, room);
    // Crossed logs.
    svgEl('rect', { x: 700, y: 846, width: 520, height: 46, rx: 23, fill: '#4a2f1f', transform: 'rotate(-7 960 869)' }, room);
    svgEl('rect', { x: 700, y: 846, width: 520, height: 46, rx: 23, fill: '#3a2417', transform: 'rotate(8 960 869)' }, room);
    svgEl('rect', { x: 760, y: 880, width: 400, height: 28, rx: 14, fill: '#4a2f1f' }, room);

    // Warm light on the hearth floor: one flat ellipse, opacity pulse.
    var glow = svgBox('fire-glow', f, 360, 900, 1200, 110);
    svgEl('ellipse', { cx: 600, cy: 47, rx: 570, ry: 40, fill: '#f39a2b' }, glow.svg);

    // Three flame layers, back to front. Each is one small element with one animation.
    var tongues = 'M150 400 C40 400 10 310 50 230 C75 180 60 130 95 80 C100 120 125 130 130 100 ' +
      'C140 60 150 30 160 0 C175 50 190 90 200 130 C215 110 225 90 232 70 C250 130 290 200 270 290 C262 360 220 400 150 400 Z';
    var layers = [
      { cls: 'flame-outer', fill: '#e8541c', x: 780, y: 450, w: 360, h: 450 },
      { cls: 'flame-mid', fill: '#f39a2b', x: 825, y: 560, w: 270, h: 340 },
      { cls: 'flame-inner', fill: '#ffd166', x: 868, y: 690, w: 184, h: 210 }
    ];
    layers.forEach(function (L) {
      var b = svgBox('flame ' + L.cls, f, L.x, L.y, L.w, L.h);
      svgEl('path', { d: tongues, fill: L.fill, transform: 'scale(' + (L.w / 300) + ' ' + (L.h / 400) + ')' }, b.svg);
    });

    // Embers: tiny circles, each drifts up and fades on its own delay and duration.
    // They live in a static overflow:hidden box that matches the firebox opening, so none can
    // ever show over the stone or mantel.
    var box = div('fire-embers', f);
    var er = rng(77), i;
    for (i = 0; i < 10; i++) {
      var sz = 6 + Math.round(er() * 6), em = div('ember', box);
      em.style.left = Math.round(190 + er() * 320) + 'px';
      em.style.top = Math.round(190 + er() * 120) + 'px';
      em.style.width = sz + 'px'; em.style.height = sz + 'px';
      em.style.webkitAnimationDuration = em.style.animationDuration = (3.2 + er() * 3).toFixed(2) + 's';
      em.style.webkitAnimationDelay = em.style.animationDelay = (-er() * 6).toFixed(2) + 's';
      em.className = 'ember ember-' + (i % 3);
    }
    if (!still) addClock(f);
  }

  /* ---------- Engine ---------- */
  function screenSaver(on) {   // keep the TV's own screensaver off while a scene shows
    try {
      var w = window.webapis;
      if (w && w.appcommon) {
        var S = w.appcommon.AppCommonScreenSaverState;
        w.appcommon.setScreenSaver(on ? S.SCREEN_SAVER_ON : S.SCREEN_SAVER_OFF);
      }
    } catch (e) { /* not on a TV */ }
  }

  function onVisibility() {   // pause the animations (and let the TV's screensaver in) while hidden
    var root = document.getElementById('scene');
    if (!showing) return;
    if (document.hidden) { root.className = 'on paused'; screenSaver(true); }
    else { root.className = 'on'; screenSaver(false); }
  }

  function startDrift(root) {   // nudge the scene root a few pixels so nothing burns in
    var last = '';
    timers.push(setInterval(function () {
      var el = root.firstChild, t;
      if (!el) return;
      do {
        var x = Math.round((Math.random() * 2 - 1) * DRIFT_PX), y = Math.round((Math.random() * 2 - 1) * DRIFT_PX);
        t = 'translate(' + x + 'px, ' + y + 'px)';
      } while (t === last);
      last = t;
      el.style.webkitTransform = el.style.transform = t;
      if (showing === 'snow') {   // the mountains drift with the snow; a slight scale hides the edges
        var sc = document.getElementById('scenery');
        sc.style.webkitTransform = sc.style.transform = t + ' scale(1.0125)';
      }
    }, DRIFT_MS));
  }

  function clearScenery() {
    var sc = document.getElementById('scenery');
    sc.style.webkitTransform = sc.style.transform = '';
  }

  function stop() {
    if (!showing) return;
    window.YingScenes.lastChange = Date.now();
    var cb = exitCb, root = document.getElementById('scene');
    showing = null; exitCb = null;
    while (timers.length) clearInterval(timers.pop());
    document.removeEventListener('visibilitychange', onVisibility);
    screenSaver(true);
    root.className = '';
    root.innerHTML = '';
    clearScenery();
    document.getElementById('stage').classList.remove('scene-on');
    if (cb) cb();
  }

  function start(id, onExit) {
    if (!builders[id]) return;
    if (showing) stop();
    clearScenery();
    window.YingScenes.lastChange = Date.now();
    var root = document.getElementById('scene');
    root.innerHTML = '';
    builders[id](root);
    root.className = 'on';
    document.getElementById('stage').classList.add('scene-on');
    showing = id;
    exitCb = onExit || null;
    screenSaver(false);
    document.addEventListener('visibilitychange', onVisibility);
    startDrift(root);
  }

  // A still of a scene at full size, for the picker to shrink (CSS stops its animations).
  // Snowfall falls over the home screen's mountains, so it gets a copy of them in their
  // current colors.
  function still(id) {
    var box = div('scene-mini');
    if (id === 'snow') {
      var sc = document.getElementById('scenery').cloneNode(true);
      sc.removeAttribute('id');
      sc.removeAttribute('style');
      sc.setAttribute('class', 'mini-scenery');
      box.appendChild(sc);
    }
    if (builders[id]) builders[id](box, true);
    return box;
  }

  window.YingScenes = {
    still: still,
    LIST: LIST,
    start: start,
    stop: stop,
    lastChange: 0,   // ms timestamp of the last start/stop; main uses it to ignore held keys
    current: function () { return showing; }
  };
})();
