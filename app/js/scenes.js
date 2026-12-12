/* Full-screen ambience scenes. Any key closes a scene: main.js owns the one any-key hook
   and calls YingScenes.stop() when current() is non-null. */
(function () {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';
  var LIST = [
    { id: 'snow', name: 'Snowfall' }, { id: 'fire', name: 'Fireplace' }, { id: 'rain', name: 'Rain' },
    { id: 'aquarium', name: 'Aquarium' }, { id: 'aurora', name: 'Northern lights' },
    { id: 'worldclock', name: 'World clock' }, { id: 'moon', name: 'Moon phase' },
    { id: 'nightsky', name: 'Night sky' },
    { id: 'sunrise', name: 'Sunrise' },
    { id: 'lofi', name: 'Rainy window' },
    { id: 'timer', name: 'Kitchen timer', interactive: true }   // takes the arrow keys and OK; not for ambient mode
  ];
  // id -> function (root, still) that fills the scene. Every animated element carries the
  // class 'anim', so one CSS rule can pause them all.
  var builders = { snow: buildSnow, fire: buildFire, rain: buildRain, aquarium: buildAquarium, aurora: buildAurora, worldclock: buildWorldClock, moon: buildMoon, nightsky: buildNightSky, sunrise: buildSunrise, lofi: buildLofi, timer: buildTimer };
  var OVER_SCENERY = { snow: true, rain: true };   // drawn over the home screen's mountains
  var showing = null, exitCb = null, timers = [], stopBuilt = null, keyHandler = null;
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
    var c = div('scene-clock', root), a = div('scene-alert', root);   // a Warning in force shows under the clock
    function update() {
      var d = new Date();
      c.textContent = window.YingSettings.timeText(d.getHours(), d.getMinutes());
      a.textContent = window.YingWeather ? window.YingWeather.warningLine() : '';
    }
    update();
    timers.push(setInterval(update, 10000));
  }

  /* ---------- Snowfall ---------- */
  function snowLayer(parent, cls, seed, count, rMin, rMax, opacity) {
    var rand = rng(seed), layer = div('snow-layer anim ' + cls, parent);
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
    var glow = svgBox('fire-glow anim', f, 360, 900, 1200, 110);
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
      var b = svgBox('flame anim ' + L.cls, f, L.x, L.y, L.w, L.h);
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
      em.className = 'ember anim ember-' + (i % 3);
    }
    if (!still) addClock(f);
  }

  /* ---------- Rain (over the home screen's mountains) ---------- */
  var RAIN_SLANT = 180;   // px sideways per 1080px of fall; the streaks lean the same way

  function rainLayer(parent, cls, seed, count, len, width, opacity) {
    var rand = rng(seed), layer = div('rain-layer anim ' + cls, parent);
    var W = 1920 + RAIN_SLANT, svg = svgEl('svg', { viewBox: '0 0 ' + W + ' 2160', 'aria-hidden': 'true', opacity: opacity }, layer);
    // One loop moves the layer by (-RAIN_SLANT, +1080), so every streak is also drawn one step
    // along that line in both directions: the restart is seamless.
    var i, k;
    for (i = 0; i < count; i++) {
      var x0 = rand() * (W + 2 * RAIN_SLANT), y0 = rand() * 1080, l = len * (0.7 + rand() * 0.6);
      for (k = -1; k < 3; k++) {
        var x = x0 - k * RAIN_SLANT, y = y0 + k * 1080, dx = l * RAIN_SLANT / 1080;
        if (y + l < 0 || y > 2160 || x < -dx || x > W + dx) continue;
        svgEl('line', { x1: x.toFixed(1), y1: y.toFixed(1), x2: (x - dx).toFixed(1), y2: (y + l).toFixed(1),
          stroke: '#c4d3e6', 'stroke-width': width, 'stroke-linecap': 'round' }, svg);
      }
    }
  }

  function buildRain(root, still) {
    var s = div('scene-rain', root);
    // A grey veil and a low cloud deck turn the mountains into a rainy day (static).
    var sky = svgEl('svg', { viewBox: '0 0 1920 1080', 'aria-hidden': 'true', 'class': 'rain-sky' }, s);
    svgEl('rect', { x: -40, y: -40, width: 2000, height: 1160, fill: '#1c2430', opacity: 0.55 }, sky);
    var r = rng(9), i;
    for (i = 0; i < 9; i++) {
      svgEl('ellipse', { cx: -60 + i * 260 + r() * 80, cy: 40 + r() * 60, rx: 260 + r() * 90, ry: 90 + r() * 40, fill: '#4a5463', opacity: 0.9 }, sky);
    }
    for (i = 0; i < 8; i++) {
      svgEl('ellipse', { cx: 60 + i * 270 + r() * 80, cy: -10 + r() * 40, rx: 220 + r() * 80, ry: 80 + r() * 30, fill: '#5a6474' }, sky);
    }
    rainLayer(s, 'rain-far', 41, 260, 40, 1.5, 0.35);
    rainLayer(s, 'rain-mid', 42, 150, 62, 2, 0.5);
    rainLayer(s, 'rain-near', 43, 70, 95, 3, 0.65);
    if (!still) addClock(s);
  }

  /* ---------- Aquarium ---------- */
  function fishPath(svg, color, fin) {   // a fish facing right in a 160x80 box
    svgEl('path', { d: 'M38 40 L4 12 L12 40 L4 68 Z', fill: fin }, svg);
    svgEl('path', { d: 'M28 40 C48 8 110 4 150 36 Q156 40 150 44 C110 76 48 72 28 40 Z', fill: color }, svg);
    svgEl('path', { d: 'M78 14 Q96 0 112 18 Z', fill: fin }, svg);
    svgEl('path', { d: 'M92 26 L100 54', stroke: fin, 'stroke-width': 5, 'stroke-linecap': 'round', opacity: 0.7 }, svg);
    svgEl('circle', { cx: 130, cy: 34, r: 6, fill: '#0b1520' }, svg);
  }

  function buildAquarium(root, still) {
    var a = div('scene-aqua', root);
    // Water in flat bands, faint light shafts, sand and rocks (one static svg, 24px of bleed
    // on every side so the drift never shows an edge).
    var bg = svgEl('svg', { viewBox: '-24 -24 1968 1128', 'aria-hidden': 'true', 'class': 'aqua-bg' }, a);
    svgEl('rect', { x: -24, y: -24, width: 1968, height: 1128, fill: '#0b3550' }, bg);
    svgEl('rect', { x: -24, y: -24, width: 1968, height: 254, fill: '#16618a' }, bg);
    svgEl('rect', { x: -24, y: 230, width: 1968, height: 230, fill: '#11507a' }, bg);
    svgEl('rect', { x: -24, y: 460, width: 1968, height: 240, fill: '#0e4366' }, bg);
    [[220, 160], [640, 120], [1180, 180], [1580, 110]].forEach(function (sh) {
      svgEl('path', { d: 'M' + sh[0] + ' -24 L' + (sh[0] + sh[1]) + ' -24 L' + (sh[0] + sh[1] + 260) + ' 1104 L' + (sh[0] + 140) + ' 1104 Z', fill: '#ffffff', opacity: 0.045 }, bg);
    });
    svgEl('path', { d: 'M-24 900 C240 860 420 880 700 905 C980 930 1200 870 1500 880 C1700 888 1840 900 1944 890 L1944 1104 L-24 1104 Z', fill: '#a8946c' }, bg);
    svgEl('path', { d: 'M-24 960 C300 930 600 975 960 965 C1300 955 1600 935 1944 955 L1944 1104 L-24 1104 Z', fill: '#c9b48a' }, bg);
    svgEl('path', { d: 'M180 960 C190 880 260 850 330 870 C390 830 470 860 480 960 Z', fill: '#3b4a57' }, bg);
    svgEl('path', { d: 'M250 965 C260 920 300 905 340 915 C370 900 420 920 420 965 Z', fill: '#2c3843' }, bg);
    svgEl('path', { d: 'M1380 950 C1390 870 1480 830 1560 860 C1640 840 1700 900 1700 950 Z', fill: '#3b4a57' }, bg);
    var r = rng(3), i;
    for (i = 0; i < 40; i++) svgEl('circle', { cx: r() * 1920, cy: 975 + r() * 100, r: 2 + r() * 3, fill: '#a8946c' }, bg);

    // Seaweed: each strand is its own small box that sways from its base.
    var weeds = [[110, 330, '#2f8f5b'], [150, 260, '#3fa46a'], [540, 300, '#2f8f5b'], [585, 220, '#4bb375'],
      [1010, 260, '#3fa46a'], [1300, 340, '#2f8f5b'], [1345, 250, '#4bb375'], [1760, 300, '#3fa46a'], [1800, 220, '#2f8f5b']];
    weeds.forEach(function (w, n) {
      var b = svgBox('weed anim', a, w[0] - 30, 960 - w[1], 60, w[1]), H = w[1];
      svgEl('path', { d: 'M24 ' + H + ' C6 ' + (H * 0.75) + ' 44 ' + (H * 0.5) + ' 24 ' + (H * 0.25) + ' C16 ' + (H * 0.12) + ' 26 4 30 0 C40 ' + (H * 0.14) + ' 30 ' + (H * 0.26) + ' 38 ' + (H * 0.3) +
        ' C56 ' + (H * 0.55) + ' 22 ' + (H * 0.75) + ' 40 ' + H + ' Z', fill: w[2] }, b.svg);
      b.div.style.webkitAnimationDuration = b.div.style.animationDuration = (4.5 + (n % 3) * 1.3) + 's';
      b.div.style.webkitAnimationDelay = b.div.style.animationDelay = (-n * 1.1) + 's';
    });

    // Fish: each box swims straight across on its own speed and delay; the inline transform
    // is where it sits in the picker's still.
    var fish = [
      { y: 260, s: 1, dir: 1, c: '#f4a13a', f: '#d9782a', dur: 34, x: 300 },
      { y: 420, s: 0.7, dir: -1, c: '#ffd166', f: '#e0a93a', dur: 42, x: 1250 },
      { y: 560, s: 1.2, dir: 1, c: '#ff7a59', f: '#d9543a', dur: 28, x: 820 },
      { y: 330, s: 0.6, dir: -1, c: '#8fd3ff', f: '#5aa8dc', dur: 50, x: 1550 },
      { y: 700, s: 0.8, dir: -1, c: '#f4a13a', f: '#d9782a', dur: 38, x: 400 },
      { y: 180, s: 0.55, dir: 1, c: '#ffd166', f: '#e0a93a', dur: 56, x: 1000 }
    ];
    fish.forEach(function (F, n) {
      var w = Math.round(160 * F.s), ht = Math.round(80 * F.s);
      var b = svgBox('fish anim ' + (F.dir > 0 ? 'swim-right' : 'swim-left'), a, 0, F.y, w, ht);
      var g = svgEl('g', { transform: (F.dir > 0 ? '' : 'translate(' + w + ' 0) scale(-1 1) ') + 'scale(' + F.s + ')' }, b.svg);
      fishPath(g, F.c, F.f);
      b.div.style.webkitTransform = b.div.style.transform = 'translate(' + F.x + 'px, 0)';
      b.div.style.webkitAnimationDuration = b.div.style.animationDuration = F.dur + 's';
      b.div.style.webkitAnimationDelay = b.div.style.animationDelay = (-((n * 0.37) % 1) * F.dur).toFixed(1) + 's';
    });

    // Bubbles: short columns rising from the rocks and the sand.
    [[300, 0], [330, 2.6], [1500, 1.3], [1540, 4.1], [880, 3.2]].forEach(function (B, n) {
      var b = svgBox('bubbles anim', a, B[0], 760, 40, 150);
      svgEl('circle', { cx: 20, cy: 130, r: 9, fill: 'none', stroke: '#cfeaff', 'stroke-width': 3 }, b.svg);
      svgEl('circle', { cx: 12, cy: 80, r: 6, fill: 'none', stroke: '#cfeaff', 'stroke-width': 3 }, b.svg);
      svgEl('circle', { cx: 24, cy: 30, r: 4.5, fill: 'none', stroke: '#cfeaff', 'stroke-width': 2.5 }, b.svg);
      b.div.style.webkitAnimationDuration = b.div.style.animationDuration = (6 + (n % 2) * 1.5) + 's';
      b.div.style.webkitAnimationDelay = b.div.style.animationDelay = (-B[1]) + 's';
    });
    if (!still) addClock(a);
  }

  /* ---------- Northern lights ---------- */
  // A ribbon of light: three stacked bands that follow one wavy line, dimmer as they rise
  // (flat steps instead of a gradient), tapering to points at both ends. Drawn in a w x 520
  // box: the line dips at most 1.25 x amp below 400, so with amp up to 90 nothing is clipped.
  function ribbon(svg, color, w, amp, phase) {
    var steps = [[0, 46, 0.9], [46, 74, 0.45], [120, 140, 0.2]], n = 32;
    steps.forEach(function (st) {
      var top = [], bot = [], j;
      for (j = 0; j <= n; j++) {
        var t = j / n, x = t * w, taper = Math.sin(t * Math.PI);
        var line = 400 + Math.sin(t * Math.PI * 2 + phase) * amp + Math.sin(t * 9 + phase) * amp * 0.25;
        top.push(x.toFixed(0) + ' ' + (line - (st[0] + st[1]) * taper).toFixed(0));
        bot.unshift(x.toFixed(0) + ' ' + (line - st[0] * taper).toFixed(0));
      }
      svgEl('path', { d: 'M' + top.join(' L') + ' L' + bot.join(' L') + ' Z', fill: color, opacity: st[2] }, svg);
    });
  }

  function buildAurora(root, still) {
    var a = div('scene-aurora', root);
    var bg = svgEl('svg', { viewBox: '-24 -24 1968 1128', 'aria-hidden': 'true', 'class': 'aurora-bg' }, a);
    svgEl('rect', { x: -24, y: -24, width: 1968, height: 1128, fill: '#060b17' }, bg);
    var r = rng(17), i;
    for (i = 0; i < 160; i++) svgEl('circle', { cx: r() * 1968 - 24, cy: r() * 700 - 24, r: 0.8 + r() * 1.4, fill: '#ffffff', opacity: 0.3 + r() * 0.5 }, bg);
    // Two sparse layers of brighter stars that slowly fade in and out.
    ['twinkle-a', 'twinkle-b'].forEach(function (cls, n) {
      var b = svgBox('stars anim ' + cls, a, 0, 0, 1920, 640), rr = rng(70 + n);
      for (i = 0; i < 26; i++) svgEl('circle', { cx: rr() * 1920, cy: rr() * 620, r: 1.8 + rr() * 1.4, fill: '#ffffff' }, b.svg);
    });
    // Ribbons: each its own box, swaying and brightening on its own timing.
    [{ c: '#8a6fe0', x: 40, y: -150, w: 1300, amp: 50, ph: 4.0, cls: 'aur-c' },
      { c: '#3ee6a5', x: 140, y: -40, w: 1560, amp: 70, ph: 0.3, cls: 'aur-a' },
      { c: '#29c2b9', x: 560, y: 40, w: 1300, amp: 55, ph: 2.1, cls: 'aur-b' }].forEach(function (R) {
      var b = svgBox('ribbon anim ' + R.cls, a, R.x, R.y, R.w, 520);
      ribbon(b.svg, R.c, R.w, R.amp, R.ph);
    });
    // Foreground: a far ridge, snowy ground and a few pines (static).
    var fg = svgEl('svg', { viewBox: '-24 -24 1968 1128', 'aria-hidden': 'true', 'class': 'aurora-fg' }, a);
    svgEl('path', { d: 'M-24 760 L180 640 L330 700 L520 590 L700 690 L900 620 L1120 720 L1330 600 L1520 680 L1700 630 L1944 720 L1944 1104 L-24 1104 Z', fill: '#121c2e' }, fg);
    svgEl('path', { d: 'M520 590 L470 620 L505 618 L520 640 L545 625 L570 618 Z M1330 600 L1290 625 L1320 622 L1340 640 L1360 626 L1385 628 Z', fill: '#8592a8' }, fg);
    svgEl('path', { d: 'M-24 880 C300 840 640 860 960 870 C1300 880 1620 840 1944 860 L1944 1104 L-24 1104 Z', fill: '#6a7891' }, fg);
    svgEl('path', { d: 'M-24 950 C400 925 800 960 1200 950 C1500 942 1750 930 1944 940 L1944 1104 L-24 1104 Z', fill: '#7f8ca4' }, fg);
    [[90, 230], [190, 170], [1560, 210], [1650, 290], [1760, 190], [1850, 240]].forEach(function (p) {
      var x = p[0], hgt = p[1], base = 900, d = 'M' + x + ' ' + (base - hgt), k;
      for (k = 1; k <= 4; k++) {
        var yy = base - hgt + hgt * k / 4, ww = hgt * 0.13 * k / 1.4;
        d += ' L' + (x + ww) + ' ' + yy + ' L' + (x + ww * 0.45) + ' ' + yy;
      }
      d += ' L' + (x + 6) + ' ' + (base + 20) + ' L' + (x - 6) + ' ' + (base + 20);
      for (k = 4; k >= 1; k--) {
        var y2 = base - hgt + hgt * k / 4, w2 = hgt * 0.13 * k / 1.4;
        d += ' L' + (x - w2 * 0.45) + ' ' + y2 + ' L' + (x - w2) + ' ' + y2;
      }
      svgEl('path', { d: d + ' Z', fill: '#050810' }, fg);
    });
    if (!still) addClock(a);
  }

  /* ---------- World clock: the weather cities' own times ---------- */
  function buildWorldClock(root, still) {
    var w = div('scene-world', root);
    var rings = svgBox('world-rings anim', w, 360, -60, 1200, 1200);   // faint globe lines, turning very slowly
    var k;
    for (k = 1; k <= 4; k++) svgEl('circle', { cx: 600, cy: 600, r: 130 * k, fill: 'none', stroke: '#1a2744', 'stroke-width': 3 }, rings.svg);
    for (k = 0; k < 4; k++) svgEl('ellipse', { cx: 600, cy: 600, rx: 130 + k * 130, ry: 520, fill: 'none', stroke: '#16213b', 'stroke-width': 3, transform: 'rotate(' + k * 45 + ' 600 600)' }, rings.svg);

    var S = window.YingSettings, cities = S.get().cities;
    if (!cities.length) {
      div('world-empty', w).textContent = 'Add cities in Settings to see their times here.';
      if (!still) addClock(w);
      return;
    }
    var grid = div('world-grid', w), row = null, cards = [];
    cities.forEach(function (c, i) {
      if (i % 3 === 0) row = div('world-row', grid);
      var card = div('world-card', row);
      div('world-name', card).textContent = c.name.split(',')[0];
      var time = div('world-time', card), day = div('world-day', card);
      var ico = svgEl('svg', { viewBox: '0 0 32 32', 'class': 'world-ico', 'aria-hidden': 'true' }, day);
      var label = document.createTextNode('');
      day.appendChild(label);
      cards.push({ city: c, time: time, ico: ico, label: label });
    });

    function update() {
      var now = Date.now(), tvOff = -new Date().getTimezoneOffset() * 60;
      cards.forEach(function (c) {
        var off = window.YingWeather ? window.YingWeather.offsetFor(c.city) : null;
        c.ico.innerHTML = '';
        if (off === null) { c.time.textContent = '--:--'; c.label.nodeValue = ''; return; }   // no data: never a wrong time
        var d = new Date(now + off * 1000), hr = d.getUTCHours();
        c.time.textContent = S.timeText(hr, d.getUTCMinutes());
        var diff = Math.floor((now + off * 1000) / 86400000) - Math.floor((now + tvOff * 1000) / 86400000);
        c.label.nodeValue = diff > 0 ? 'Tomorrow' : diff < 0 ? 'Yesterday' : 'Today';
        if (hr >= 6 && hr < 18) svgEl('circle', { cx: 16, cy: 16, r: 9, fill: '#f4c27a' }, c.ico);
        else svgEl('path', { d: 'M20 5a12 12 0 1 0 8 20A10 10 0 0 1 20 5z', fill: '#dfe7f5' }, c.ico);
      });
    }
    update();
    if (!still) { timers.push(setInterval(update, 10000)); addClock(w); }
  }

  /* ---------- Moon phase: worked out from the date, so it needs no network ---------- */
  var SYNODIC = 29.530588853;                 // days from new moon to new moon
  var NEW_MOON_REF = Date.UTC(2000, 0, 6, 18, 14);   // a known new moon; the mean cycle is good to about a day
  var PHASE_NAMES = ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'];

  // ms -> { p (0 new .. 0.5 full .. 1), fraction lit (0..1), waxing, name, daysToFull, daysToNew }
  function moonPhase(ms) {
    var age = (((ms - NEW_MOON_REF) / 86400000) % SYNODIC + SYNODIC) % SYNODIC, p = age / SYNODIC;
    return {
      p: p,
      fraction: (1 - Math.cos(2 * Math.PI * p)) / 2,
      waxing: p < 0.5,
      name: PHASE_NAMES[Math.floor(p * 8 + 0.5) % 8],
      daysToFull: ((0.5 - p + 1) % 1) * SYNODIC,
      daysToNew: ((1 - p) % 1) * SYNODIC
    };
  }

  // The lit part of a disc at (cx, cy) with radius r, as an SVG path ('' when it is new moon):
  // the outer half-circle on the lit side, then the terminator, an ellipse half as wide as the phase says.
  function moonLitPath(m, cx, cy, r) {
    if (m.fraction < 0.004) return '';
    var rx = r * Math.abs(Math.cos(2 * Math.PI * m.p)), crescent = m.p < 0.25 || m.p > 0.75;
    var top = cx + ' ' + (cy - r), bottom = cx + ' ' + (cy + r);
    var outerSweep = m.waxing ? 1 : 0;
    var termSweep = m.waxing ? (crescent ? 0 : 1) : (crescent ? 1 : 0);
    return 'M' + top + ' A' + r + ' ' + r + ' 0 0 ' + outerSweep + ' ' + bottom + ' A' + rx.toFixed(1) + ' ' + r + ' 0 0 ' + termSweep + ' ' + top + ' Z';
  }

  var moonClipId = 0;
  function buildMoon(root, still) {
    var m = div('scene-moon', root), CX = 960, CY = 380, R = 240;
    var bg = svgEl('svg', { viewBox: '-24 -24 1968 1128', 'aria-hidden': 'true', 'class': 'moon-bg' }, m);
    svgEl('rect', { x: -24, y: -24, width: 1968, height: 1128, fill: '#070b17' }, bg);
    var r = rng(41), i;
    for (i = 0; i < 150; i++) svgEl('circle', { cx: r() * 1968 - 24, cy: r() * 1128 - 24, r: 0.8 + r() * 1.4, fill: '#ffffff', opacity: 0.25 + r() * 0.5 }, bg);
    ['twinkle-a', 'twinkle-b'].forEach(function (cls, n) {
      var b = svgBox('stars anim ' + cls, m, 0, 0, 1920, 1080), rr = rng(90 + n);
      for (i = 0; i < 28; i++) svgEl('circle', { cx: rr() * 1920, cy: rr() * 1060, r: 1.8 + rr() * 1.4, fill: '#ffffff' }, b.svg);
    });
    var halo = svgBox('moon-halo anim', m, CX - 340, CY - 340, 680, 680);
    svgEl('circle', { cx: 340, cy: 340, r: 330, fill: '#141e38' }, halo.svg);
    var art = svgEl('svg', { viewBox: '0 0 1920 1080', 'aria-hidden': 'true', 'class': 'moon-art' }, m);
    svgEl('circle', { cx: CX, cy: CY, r: R, fill: '#1b2538', 'class': 'moon-disc' }, art);   // the dark side, faintly there
    var clipId = 'moon-clip-' + (++moonClipId);
    var clip = svgEl('clipPath', { id: clipId }, art), clipPath = svgEl('path', { d: '' }, clip);
    var lit = svgEl('path', { d: '', fill: '#ece7d3', 'class': 'moon-lit' }, art);
    var marks = svgEl('g', { 'clip-path': 'url(#' + clipId + ')' }, art);
    [[-90, -70, 62], [70, -120, 44], [40, 40, 78], [-110, 90, 40], [120, 110, 36], [-30, 150, 30], [-160, -10, 28]].forEach(function (c) {
      svgEl('circle', { cx: CX + c[0], cy: CY + c[1], r: c[2], fill: '#cfc8ae' }, marks);
    });
    var name = div('moon-name', m), info = div('moon-info', m);

    function update() {
      var ph = moonPhase(Date.now()), d = moonLitPath(ph, CX, CY, R);
      lit.setAttribute('d', d); clipPath.setAttribute('d', d);
      name.textContent = ph.name;
      var days = Math.round(ph.waxing ? ph.daysToFull : ph.daysToNew);
      info.textContent = Math.round(ph.fraction * 100) + '% lit \u00b7 ' + (ph.waxing ? 'Full moon ' : 'New moon ') +
        (days <= 0 ? 'today' : days === 1 ? 'tomorrow' : 'in ' + days + ' days');
    }
    update();
    if (!still) { timers.push(setInterval(update, 10 * 60 * 1000)); addClock(m); }
  }

  /* ---------- Night sky: tonight's planets, meteors and the Moon for the first city (sky.js),
     and upcoming launches from US sites (launches.js) ---------- */
  var MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var MAX_PLANETS = 4, MAX_LAUNCHES = 4;
  var ROW_H = 136, SEEN_H = 32, LAUNCH_ROOM = 4 * 136 + 2 * 32;   // px, as style.css lays out .ns-row and .ns-seen

  function clockText(ms) { var d = new Date(ms); return window.YingSettings.timeText(d.getHours(), d.getMinutes()); }
  function shortDate(ms) { var d = new Date(ms); return MONTH_NAMES[d.getMonth()].slice(0, 3) + ' ' + d.getDate(); }
  function cityName(c) { return c.name.split(',')[0]; }

  // "Clear skies", "Cloudy, clearing around 11 PM", "Clear until 10 PM, then cloudy": from the
  // hourly cloud cover over what is left of the dark hours. '' without a forecast for them.
  function cloudText(hours) {
    if (!hours.length) return '';
    var sum = 0, i;
    hours.forEach(function (h) { sum += h.cover; });
    var avg = sum / hours.length;
    if (hours[0].cover >= 70) for (i = 1; i < hours.length; i++) if (hours[i].cover < 30) return 'Cloudy, clearing around ' + clockText(hours[i].t);
    if (hours[0].cover < 30) for (i = 1; i < hours.length; i++) if (hours[i].cover >= 70) return 'Clear until ' + clockText(hours[i].t) + ', then cloudy';
    return avg < 25 ? 'Clear skies' : avg <= 60 ? 'Partly cloudy' : 'Cloudy: the stars may be hidden';
  }

  // "Geminids peak tomorrow night \u00b7 up to 120 an hour in a dark sky": the shower worth mentioning.
  function meteorText(nowMs) {
    var m = window.YingSky.meteorShower(nowMs), when;
    if (!m) return '';
    var n = m.daysToPeak;
    if (!m.active) return 'Next: the ' + m.name + ', peaking the night of ' + shortDate(m.peak);
    when = n === 0 ? 'peak tonight' : n === 1 ? 'peak tomorrow night' : n > 1 ? 'peak in ' + n + ' nights, ' + shortDate(m.peak) : 'past their peak, a few still fall';
    var line = 'The ' + m.name + ' ' + (n < 0 ? 'are ' : '') + when;
    if (n >= 0 && n <= 3) line += ' \u00b7 up to ' + m.rate + ' an hour';   // the Moon line says how bright the sky is
    return line;
  }

  function moonText(nowMs) {
    var ph = moonPhase(nowMs);
    return 'Moon: ' + ph.name.toLowerCase() + ', ' + Math.round(ph.fraction * 100) + '% lit' +
      (ph.fraction > 0.7 ? ' \u00b7 bright moonlight hides faint stars' : ph.fraction < 0.25 ? ' \u00b7 dark skies' : '');
  }

  // "Today \u00b7 5:11 PM", "Sat, Dec 13 \u00b7 around 5 PM", "Sometime in December": as exact as the date is.
  function launchWhen(l, nowMs) {
    var d = new Date(l.net), today = new Date(nowMs), tomorrow = new Date(nowMs + 86400000);
    function same(a, b) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }
    var day = same(d, today) ? 'Today' : same(d, tomorrow) ? 'Tomorrow' : DAY_NAMES[d.getDay()] + ', ' + shortDate(l.net);
    if (l.precision === 'time') return day + ' \u00b7 ' + clockText(l.net);
    if (l.precision === 'hour') {
      var h = d.getHours(), t = window.YingSettings.get().clock === '24' ? (h < 10 ? '0' : '') + h + ':00' : ((h % 12) || 12) + ' ' + (h < 12 ? 'AM' : 'PM');
      return day + ' \u00b7 around ' + t;
    }
    if (l.precision === 'day') return day;
    if (l.precision === 'week') return 'Week of ' + shortDate(l.net);
    return 'Sometime in ' + MONTH_NAMES[d.getMonth()];
  }

  function countdown(l, nowMs) {
    if (l.precision !== 'time' || l.done) return '';
    var mins = Math.round((l.net - nowMs) / 60000);
    if (mins < 0 || mins > 48 * 60) return '';
    return mins < 60 ? 'in ' + mins + ' min' : 'in ' + Math.floor(mins / 60) + ' h ' + (mins % 60) + ' min';
  }

  // "Visible from The Villages: look east" for a launch nearby; for one farther off, only at night.
  function launchSeen(l, city) {
    if (!city || !isFinite(l.lat) || !isFinite(l.lon) || l.done || (l.precision !== 'time' && l.precision !== 'hour')) return '';
    var Y = window.YingSky, km = Y.distanceKm(city.lat, city.lon, l.lat, l.lon);
    var dir = Y.direction(Y.bearing(city.lat, city.lon, l.lat, l.lon));
    if (km < 250) return 'Visible from ' + cityName(city) + ': look ' + dir;
    var dark = Y.sunAlt(l.net, city.lat, city.lon) < -6;
    if (km < 900 && dark) return 'Night launch: may be seen low in the ' + dir + ' from ' + cityName(city);
    return '';
  }

  function buildNightSky(root, still) {
    var w = div('scene-nightsky', root), i, r = rng(57);
    var bg = svgEl('svg', { viewBox: '-24 -24 1968 1128', 'aria-hidden': 'true', 'class': 'ns-bg' }, w);
    svgEl('rect', { x: -24, y: -24, width: 1968, height: 1128, fill: '#060a16' }, bg);
    for (i = 0; i < 190; i++) svgEl('circle', { cx: r() * 1968 - 24, cy: r() * 1000 - 24, r: 0.7 + r() * 1.3, fill: '#ffffff', opacity: 0.2 + r() * 0.45 }, bg);
    svgEl('path', { d: 'M-24 1128 L-24 1010 L160 968 L330 1000 L520 944 L700 990 L880 952 L1080 1004 L1260 958 L1440 996 L1620 950 L1800 984 L1944 962 L1944 1128 Z', fill: '#0c1324' }, bg);
    var b = svgBox('stars anim twinkle-a', w, 0, 0, 1920, 1080), rr = rng(58);
    for (i = 0; i < 24; i++) svgEl('circle', { cx: rr() * 1920, cy: rr() * 920, r: 1.6 + rr() * 1.2, fill: '#ffffff' }, b.svg);

    var head = div('ns-head', w), title = div('ns-title', head), sub = div('ns-sub', head);
    var left = div('ns-col ns-left', w), right = div('ns-col ns-right', w);
    div('ns-label', left).textContent = 'Planets';
    var planetsEl = div('ns-planets', left);
    var foot = div('ns-foot', w), meteorEl = div('ns-line', foot), moonEl = div('ns-line', foot);
    div('ns-label', right).textContent = 'Rocket launches from the US';
    var launchesEl = div('ns-launches', right);

    var night = null, nightAt = 0, nightCity = '';

    function row(parent, cls) { return div('ns-row ' + (cls || ''), parent); }

    function drawPlanets(city, now) {
      planetsEl.innerHTML = '';
      if (!city) { row(planetsEl, 'ns-empty').textContent = 'Add a city in Settings to see tonight\u2019s sky.'; return; }
      var key = city.lat + ',' + city.lon;
      if (!night || key !== nightCity || now - nightAt > 10 * 60000 || now > night.start + 86400000) {
        night = window.YingSky.tonight(now, city.lat, city.lon); nightAt = now; nightCity = key;
      }
      var list = night.planets.slice(0, MAX_PLANETS);
      if (!list.length) { row(planetsEl, 'ns-empty').textContent = 'No bright planets are up while it\u2019s dark tonight.'; return; }
      list.forEach(function (p) {
        var e = row(planetsEl), top = div('ns-top', e);
        div('ns-name', top).textContent = p.name;
        if (p.now) div('ns-tag', top).textContent = 'Up now \u00b7 ' + window.YingSky.direction(p.now.az) + ', ' + window.YingSky.height(p.now.alt);
        div('ns-detail', e).textContent = window.YingSky.when(p, night, window.YingSettings.timeText);
        div('ns-hint', e).textContent = p.hint;
      });
    }

    function drawLaunches(city, now) {
      launchesEl.innerHTML = '';
      var L = window.YingLaunches, list = L ? L.upcoming(now).slice(0, MAX_LAUNCHES) : [];
      if (!list.length) {
        row(launchesEl, 'ns-empty').textContent = L && L.fetchedAt() ? 'None scheduled from US sites in the next few weeks.' : 'Launch times need an internet connection. Checking\u2026';
        return;
      }
      var room = LAUNCH_ROOM;
      list.forEach(function (l) {
        var seen = launchSeen(l, city), need = ROW_H + (seen ? SEEN_H : 0);
        if (need > room) return;   // keep clear of the corner clock
        room -= need;
        var e = row(launchesEl), top = div('ns-top', e);
        div('ns-name ns-when', top).textContent = launchWhen(l, now);
        var cd = countdown(l, now);
        if (cd) div('ns-tag', top).textContent = cd;
        div('ns-detail', e).textContent = l.rocket + (l.mission && l.mission !== l.rocket ? ' \u00b7 ' + l.mission : '');
        div('ns-hint', e).textContent = l.site + (l.status ? ' \u00b7 ' + l.status : '');
        if (seen) div('ns-seen', e).textContent = seen;
      });
    }

    function update() {
      var now = Date.now(), city = window.YingSettings.get().cities[0] || null;
      title.textContent = city ? 'Tonight over ' + cityName(city) : 'Tonight\u2019s sky';
      drawPlanets(city, now);
      var parts = [];
      if (night && night.darkStart !== null) parts.push('Dark ' + clockText(night.darkStart) + ' to ' + clockText(night.darkEnd));
      if (city && night && night.darkStart !== null && window.YingWeather && window.YingWeather.clouds) {
        var c = cloudText(window.YingWeather.clouds(city, Math.max(now, night.darkStart), night.darkEnd));
        if (c) parts.push(c);
      }
      sub.textContent = parts.join(' \u00b7 ');
      meteorEl.textContent = meteorText(now);
      moonEl.textContent = moonText(now);
      drawLaunches(city, now);
    }

    update();
    if (!still) {
      timers.push(setInterval(update, 60000));
      if (window.YingLaunches) {
        var off = window.YingLaunches.onUpdate(update);
        window.YingLaunches.ensure();
        addClock(w);
        return off;   // stop() calls it: no redraws once the scene is gone
      }
      addClock(w);
    }
  }

  /* ---------- Sunrise timelapse: night to day and back, forever, every layer on the same slow cycle ---------- */
  function buildSunrise(root, still) {
    var s = div('scene-sunrise', root), i, r;
    // Stars: fade out as the sky brightens.
    var stars = svgBox('sun-stars anim', s, -24, -24, 1968, 1128);
    r = rng(23);
    for (i = 0; i < 170; i++) svgEl('circle', { cx: r() * 1968, cy: r() * 800, r: 0.9 + r() * 1.6, fill: '#ffffff', opacity: 0.35 + r() * 0.55 }, stars.svg);
    // The dawn: flat bands of colour rising from the horizon.
    var dawn = svgBox('sun-sky-dawn anim', s, -24, -24, 1968, 1128);
    [[330, 100, '#3b3a7a'], [430, 100, '#8a5a9c'], [530, 110, '#e0705f'], [640, 488, '#f3a36b']].forEach(function (b) {
      svgEl('rect', { x: 0, y: b[0] + 24, width: 1968, height: b[1], fill: b[2] }, dawn.svg);
    });
    // The day: blue, with a paler band of haze at the horizon.
    var day = svgBox('sun-sky-day anim', s, -24, -24, 1968, 1128);
    svgEl('rect', { x: 0, y: 0, width: 1968, height: 1128, fill: '#5f93d8' }, day.svg);
    svgEl('rect', { x: 0, y: 624, width: 1968, height: 504, fill: '#8dbdee' }, day.svg);
    // The sun climbs from behind the ridges.
    var sun = svgBox('sun-sun anim', s, 980, 0, 240, 240);
    svgEl('circle', { cx: 120, cy: 120, r: 112, fill: '#fff0b8', opacity: 0.3 }, sun.svg);
    svgEl('circle', { cx: 120, cy: 120, r: 70, fill: '#ffe08a' }, sun.svg);
    // Two clouds that come in with the day.
    [['a', 300, 230, 420, 120, [[60, 80, 50], [150, 60, 62], [250, 78, 54], [330, 84, 38]]],
     ['b', 1250, 360, 360, 100, [[50, 66, 40], [130, 50, 52], [220, 66, 44], [290, 70, 30]]]].forEach(function (c) {
      var b = svgBox('sun-cloud sun-cloud-' + c[0] + ' anim', s, c[1], c[2], c[3], c[4]);
      c[5].forEach(function (k) { svgEl('circle', { cx: k[0], cy: k[1], r: k[2], fill: '#f4f8ff' }, b.svg); });
    });
    // Ridges: dark at night, warmed at dawn, lit by day (a copy per light, faded in over the dark one).
    var back = 'M-24 830 L180 700 L360 780 L620 640 L900 770 L1180 660 L1460 790 L1700 690 L1944 790 L1944 1104 L-24 1104 Z';
    var front = 'M-24 910 L260 840 L520 900 L820 820 L1100 915 L1400 850 L1700 925 L1944 870 L1944 1104 L-24 1104 Z';
    svgEl('path', { d: back, fill: '#1d2850' }, svgEl('svg', { viewBox: '-24 -24 1968 1128', 'aria-hidden': 'true', 'class': 'sun-ridge-back' }, s));
    [['sun-ridge-warm', '#c9785f'], ['sun-ridge-day', '#6f8fb5']].forEach(function (o) {
      var b = svgBox(o[0] + ' anim', s, -24, -24, 1968, 1128);
      svgEl('path', { d: back, fill: o[1], transform: 'translate(24 24)' }, b.svg);
    });
    svgEl('path', { d: front, fill: '#0e1330' }, svgEl('svg', { viewBox: '-24 -24 1968 1128', 'aria-hidden': 'true', 'class': 'sun-ridge-front' }, s));
    var fd = svgBox('sun-front-day anim', s, -24, -24, 1968, 1128);
    svgEl('path', { d: front, fill: '#2f4d4a', transform: 'translate(24 24)' }, fd.svg);
    if (!still) addClock(s);
  }

  /* ---------- Rainy window: a quiet night room, rain on the glass, a warm lamp, a mug and a plant ---------- */
  function buildLofi(root, still) {
    var s = div('scene-lofi', root), i, r = rng(41), k;
    var WX = 460, WY = 150, WW = 1000, WH = 550;
    // The night city beyond the glass (static).
    var city = svgBox('lofi-city', s, WX, WY, WW, WH);
    svgEl('rect', { x: 0, y: 0, width: WW, height: WH, fill: '#1b2350' }, city.svg);
    var far = [[0, 330, 120], [110, 280, 90], [190, 350, 140], [320, 250, 100], [410, 320, 130], [530, 270, 110], [630, 340, 120], [740, 260, 100], [830, 310, 170]];
    far.forEach(function (b) { svgEl('rect', { x: b[0], y: b[1], width: b[2], height: WH - b[1], fill: '#262f66' }, city.svg); });
    var near = [[-10, 400, 170], [150, 360, 130], [270, 430, 150], [410, 380, 120], [520, 440, 160], [670, 370, 140], [800, 420, 210]];
    near.forEach(function (b) { svgEl('rect', { x: b[0], y: b[1], width: b[2], height: WH - b[1], fill: '#141a3d' }, city.svg); });
    // Lit windows in two groups that flicker out of step.
    ['a', 'b'].forEach(function (g) {
      var L = svgBox('lofi-lights lofi-lights-' + g + ' anim', s, WX, WY, WW, WH);
      for (i = 0; i < 26; i++) {
        var nb = near[Math.floor(r() * near.length)], fb = far[Math.floor(r() * far.length)], pick = r() < 0.5 ? nb : fb;
        svgEl('rect', { x: pick[0] + 14 + Math.floor(r() * Math.max(1, (pick[2] - 40) / 24)) * 24, y: pick[1] + 18 + Math.floor(r() * 5) * 28, width: 12, height: 16, fill: r() < 0.7 ? '#ffd98a' : '#9fd0ff' }, L.svg);
      }
    });
    // Rain running down the glass: tall strip that slides one window-height, then repeats.
    var rain = svgBox('lofi-rain', s, WX, WY, WW, WH);   // the pane: clips the strip that slides inside it
    rain.div.removeChild(rain.svg);
    var fall = div('lofi-rain-fall anim', rain.div);
    var strip = svgEl('svg', { viewBox: '0 0 ' + WW + ' ' + (WH * 2), 'aria-hidden': 'true' }, fall);
    strip.style.width = WW + 'px'; strip.style.height = (WH * 2) + 'px';
    for (i = 0; i < 60; i++) {
      var x = Math.floor(r() * WW), y = r() * WH, len = 30 + r() * 60;
      [0, WH].forEach(function (o) { svgEl('line', { x1: x, y1: y + o, x2: x - 6, y2: y + o + len, stroke: '#cfe3ff', 'stroke-width': 3, 'stroke-linecap': 'round', opacity: 0.25 + r() * 0.3 }, strip); });
    }
    // Window frame, sill, desk, lamp, mug, plant pot (one static svg over the glass).
    var room = svgBox('lofi-frame', s, 0, 0, 1920, 1080);
    var f = room.svg;
    [[WX - 40, WY - 40, WW + 80, 40], [WX - 40, WY + WH, WW + 80, 40], [WX - 40, WY, 40, WH], [WX + WW, WY, 40, WH], [WX + WW / 2 - 12, WY, 24, WH]].forEach(function (b) {
      svgEl('rect', { x: b[0], y: b[1], width: b[2], height: b[3], fill: '#3a2c3f' }, f);
    });
    svgEl('rect', { x: WX - 80, y: WY + WH + 40, width: WW + 160, height: 24, fill: '#4a3a4d' }, f);
    svgEl('rect', { x: 0, y: 830, width: 1920, height: 250, fill: '#2b1f2e' }, f);
    svgEl('rect', { x: 0, y: 822, width: 1920, height: 12, fill: '#41304a' }, f);
    // Lamp
    svgEl('rect', { x: 1595, y: 600, width: 12, height: 226, fill: '#5a4660' }, f);
    svgEl('rect', { x: 1560, y: 812, width: 82, height: 14, fill: '#5a4660' }, f);
    svgEl('path', { d: 'M1540 600 L1662 600 L1630 530 L1572 530 Z', fill: '#e9b45c' }, f);
    // Mug
    svgEl('rect', { x: 880, y: 770, width: 84, height: 66, fill: '#e8dccb' }, f);
    svgEl('path', { d: 'M964 785 L990 785 L990 815 L964 815', fill: 'none', stroke: '#e8dccb', 'stroke-width': 9 }, f);
    // Pot on the sill
    svgEl('path', { d: 'M520 700 L600 700 L588 634 L532 634 Z'.replace('700', '694').replace('700', '694'), fill: '#a8604a' }, f);
    // Lamp glow (breathes), steam, plant leaves.
    var glow = svgBox('lofi-lamp anim', s, 1351, 400, 500, 500);
    svgEl('circle', { cx: 250, cy: 250, r: 240, fill: '#ffcf7a', opacity: 0.16 }, glow.svg);
    svgEl('circle', { cx: 250, cy: 250, r: 130, fill: '#ffcf7a', opacity: 0.2 }, glow.svg);
    [['a', 893], ['b', 925]].forEach(function (o) {
      var st = svgBox('lofi-steam lofi-steam-' + o[0] + ' anim', s, o[1], 660, 40, 110);
      svgEl('path', { d: 'M20 108 C4 84 36 64 20 40 C8 22 28 10 20 0', fill: 'none', stroke: '#f1e6d8', 'stroke-width': 7, 'stroke-linecap': 'round' }, st.svg);
    });
    var plant = svgBox('lofi-plant anim', s, 480, 480, 160, 220);
    [[80, 200, 80, 40, '#4f8a5f'], [80, 200, 20, 90, '#3f7550'], [80, 200, 140, 90, '#5c9a6b'], [80, 200, 50, 20, '#3f7550'], [80, 200, 112, 28, '#4f8a5f']].forEach(function (l) {
      svgEl('path', { d: 'M' + l[0] + ' ' + l[1] + ' Q' + ((l[0] + l[2]) / 2 + 14) + ' ' + ((l[1] + l[3]) / 2 - 10) + ' ' + l[2] + ' ' + l[3] + ' Q' + ((l[0] + l[2]) / 2 - 14) + ' ' + ((l[1] + l[3]) / 2 + 10) + ' ' + l[0] + ' ' + l[1] + ' Z', fill: l[4] }, plant.svg);
    });
    if (!still) addClock(s);
  }

  /* ---------- Kitchen timer: the one scene you drive (arrows set minutes, OK starts), Back closes it ---------- */
  function buildTimer(root, still) {
    var t = div('scene-timer', root);
    var CIRC = 2 * Math.PI * 300;
    var ring = svgBox('timer-ring', t, 660, 160, 600, 600);
    svgEl('circle', { cx: 300, cy: 300, r: 300 - 14, fill: 'none', stroke: '#2a3552', 'stroke-width': 28 }, ring.svg);
    var arc = svgEl('circle', { cx: 300, cy: 300, r: 300 - 14, fill: 'none', stroke: '#f3a36b', 'stroke-width': 28, 'stroke-linecap': 'round',
      transform: 'rotate(-90 300 300)', 'stroke-dasharray': CIRC, 'stroke-dashoffset': 0 }, ring.svg);
    var face = div('timer-time', t);
    var hint = div('timer-hint', t);
    var setMs = 10 * 60000, left = setMs, endAt = 0, running = false, done = false;

    function fmt(ms) {
      var sec = Math.ceil(ms / 1000), m = Math.floor(sec / 60), r = sec % 60;
      return m + ':' + (r < 10 ? '0' : '') + r;
    }
    function beep() {
      try {   // best effort: some TVs have no WebAudio, or block it until a keypress
        var AC = window.AudioContext || window.webkitAudioContext, ctx = new AC(), o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = 880; g.gain.value = 0.2;
        o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.4);
        setTimeout(function () { try { ctx.close(); } catch (e) {} }, 800);
      } catch (e) { /* silent: the flashing says it */ }
    }
    function paint() {
      face.textContent = done ? "Time's up" : fmt(left);
      face.className = 'timer-time' + (done ? ' done' : '');
      arc.setAttribute('stroke-dashoffset', String(CIRC * (1 - (done ? 0 : left / setMs))));
      hint.textContent = done ? 'OK to set it again · Back to close'
        : running ? 'OK to pause · Back to close'
        : left < setMs ? 'OK to continue · Back to close'
        : 'Up/Down: minutes · Left/Right: 5 minutes · OK to start';
    }
    function flash(on) {
      var f = t.querySelector('.timer-flash');
      if (on && !f) div('timer-flash anim', t);
      if (!on && f) t.removeChild(f);
    }
    function tick() {
      if (!running) return;
      left = endAt - Date.now();
      if (left <= 0) {
        left = 0; running = false; done = true; flash(true); beep();
      }
      paint();
    }
    function nowSet(ms) { setMs = ms; left = ms; paint(); }

    if (!still) keyHandler = function (code) {
      var idle = !running && !done && left === setMs, min = Math.round(setMs / 60000);
      if (code === 13) {
        if (done) { done = false; flash(false); nowSet(setMs); }
        else if (running) { left = endAt - Date.now(); running = false; paint(); }
        else { endAt = Date.now() + left; running = true; paint(); }
        return true;
      }
      if (code >= 37 && code <= 40) {
        if (idle) {
          var d = code === 38 ? 1 : code === 40 ? -1 : code === 39 ? 5 : -5;
          nowSet(Math.max(1, Math.min(99, min + d)) * 60000);
        }
        return true;
      }
      return false;   // Back and everything else close the scene
    };
    paint();
    if (!still) {
      timers.push(setInterval(tick, 250));
      addClock(t);
    }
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
      if (OVER_SCENERY[showing]) {   // the mountains drift along; a slight scale hides their edges
        var sc = document.getElementById('scenery');
        sc.style.webkitTransform = sc.style.transform = t + ' scale(1.0125)';
      }
    }, DRIFT_MS));
  }

  // The scene's builder: a built-in one, or a photo album's slideshow (photos.js), which
  // returns a function that stops it.
  function builderFor(id) {
    if (builders[id]) return builders[id];
    var P = window.YingPhotos, album = P && /^album:/.test(id) ? P.albumFor(id) : null;
    return album ? function (root, still) { return P.build(root, still, album, addClock); } : null;
  }

  // Built-in scenes, then the photo albums from Settings.
  function list() {
    var P = window.YingPhotos;
    return LIST.concat(P ? window.YingSettings.get().albums.map(function (a) { return { id: P.idOf(a), name: P.nameOf(a) }; }) : []);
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
    if (stopBuilt) { stopBuilt(); stopBuilt = null; }
    keyHandler = null;
    document.removeEventListener('visibilitychange', onVisibility);
    screenSaver(true);
    root.className = '';
    root.innerHTML = '';
    clearScenery();
    document.getElementById('stage').classList.remove('scene-on');
    if (window.YingSeasons) window.YingSeasons.update();   // fireworks may resume
    if (cb) cb();
  }

  function start(id, onExit) {
    var build = builderFor(id);
    if (!build) return;
    if (showing) stop();
    clearScenery();
    window.YingScenes.lastChange = Date.now();
    var root = document.getElementById('scene');
    root.innerHTML = '';
    keyHandler = null;
    var stopper = build(root);
    stopBuilt = typeof stopper === 'function' ? stopper : null;
    root.className = 'on';
    document.getElementById('stage').classList.add('scene-on');
    showing = id;
    exitCb = onExit || null;
    screenSaver(false);
    document.addEventListener('visibilitychange', onVisibility);
    startDrift(root);
    if (window.YingSeasons) window.YingSeasons.update();   // no fireworks under a scene
  }

  // A still of a scene at full size, for the picker to shrink (CSS stops its animations).
  // Snowfall and Rain fall over the home screen's mountains, so they get a copy of them in
  // their current colors. 'clock' is ambient mode's plain clock, for the Settings picker.
  function still(id) {
    var box = div('scene-mini');
    if (OVER_SCENERY[id] || id === 'clock') {
      var sc = document.getElementById('scenery').cloneNode(true);
      sc.removeAttribute('id');
      sc.removeAttribute('style');
      sc.setAttribute('class', 'mini-scenery');
      box.appendChild(sc);
    }
    var build = builderFor(id);
    if (build) build(box, true);
    if (id === 'clock') {
      var d = new Date();
      div('mini-clock', box).textContent = window.YingSettings.timeText(d.getHours(), d.getMinutes());
    }
    return box;
  }

  window.YingScenes = {
    still: still,
    moonPhase: moonPhase,
    LIST: LIST,
    list: list,
    start: start,
    stop: stop,
    // A scene that is driven by keys (the timer) takes them here; false means close the scene.
    key: function (e) { return !!(showing && keyHandler && keyHandler(e.keyCode)); },
    lastChange: 0,   // ms timestamp of the last start/stop; main uses it to ignore held keys
    current: function () { return showing; }
  };
})();
