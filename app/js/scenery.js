/* Layered mountain landscape, drawn once as SVG at startup (deterministic, no images).
   The sky and the light on the mountains follow the time of day: night, dawn, daytime blue
   and a dusk glow, timed from the first weather city's sunrise and sunset. */
(function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  var W = 1920, H = 1080;
  var MIN = 60 * 1000;

  /* ---------- Palettes ----------
     sky: top, middle, horizon · glow: warm light low in the sky (x = 0 left … 1 right)
     far/near: [top, bottom] colors of the farthest and nearest ridges; the ones between blend.
     scrim: darkens the top of the sky behind the clock so text stays readable in daylight. */
  var PHASES = {
    night: {
      sky: ['#060a12', '#0e1829', '#1c2a40'],
      glow: ['#f0a46c', 0.22, '#b9708a', 0.07], glowX: 0.55,
      stars: 1, mist: ['#8ea3c4', 0.09], snow: ['#c9d6ea', 0.35],
      far: ['#2c3b55', '#1b263a'], near: ['#0a0f17', '#070b11'], scrim: 0
    },
    dawn: {
      sky: ['#26355f', '#8576a6', '#f4c096'],
      glow: ['#ffd29a', 0.5, '#f0a0a8', 0.18], glowX: 0.3,
      stars: 0.12, mist: ['#e7b7ab', 0.12], snow: ['#ffd6c0', 0.6],
      far: ['#7a7598', '#555476'], near: ['#151622', '#0c0d15'], scrim: 0.35
    },
    day: {
      sky: ['#245ca6', '#4a88c9', '#9cc4e6'],
      glow: ['#ffffff', 0.14, '#d6ebff', 0.05], glowX: 0.55,
      stars: 0, mist: ['#dce9f6', 0.16], snow: ['#ffffff', 0.8],
      far: ['#7893b5', '#587394'], near: ['#132119', '#0c1510'], scrim: 0.42
    },
    dusk: {
      sky: ['#121833', '#583567', '#e8784c'],
      glow: ['#ff9a5a', 0.5, '#c0587a', 0.2], glowX: 0.75,
      stars: 0.25, mist: ['#c99aa8', 0.12], snow: ['#ffc4a0', 0.55],
      far: ['#5a4a6e', '#3b3250'], near: ['#120f18', '#0a0910'], scrim: 0.3
    }
  };

  // When each palette is reached, in minutes relative to sunrise / sunset. Between two of
  // these the colors blend smoothly; outside them it's night.
  function keyframes(sunrise, sunset) {
    return [
      { t: sunrise - 80 * MIN, p: 'night' },
      { t: sunrise - 10 * MIN, p: 'dawn' },
      { t: sunrise + 55 * MIN, p: 'day' },
      { t: Math.max(sunrise + 56 * MIN, sunset - 55 * MIN), p: 'day' },
      { t: Math.max(sunrise + 57 * MIN, sunset + 10 * MIN), p: 'dusk' },
      { t: Math.max(sunrise + 58 * MIN, sunset + 75 * MIN), p: 'night' }
    ];
  }

  /* ---------- Color math ---------- */
  function rgb(hex) { var n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
  function hex(c) {
    return '#' + c.map(function (v) { var s = Math.round(v).toString(16); return s.length < 2 ? '0' + s : s; }).join('');
  }
  function mixColor(a, b, t) {
    var x = rgb(a), y = rgb(b);
    return hex([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]);
  }
  function mixNum(a, b, t) { return a + (b - a) * t; }
  function mixAny(a, b, t) {
    if (typeof a === 'number') return mixNum(a, b, t);
    if (typeof a === 'string') return mixColor(a, b, t);
    return a.map(function (v, i) { return mixAny(v, b[i], t); });
  }
  function mixPalette(a, b, t) {
    var out = {};
    for (var k in a) out[k] = mixAny(a[k], b[k], t);
    return out;
  }
  function smooth(t) { return t * t * (3 - 2 * t); }

  function paletteAt(now, sun) {
    var rise = sun ? sun.sunrise : todayAt(6, 45, now), set = sun ? sun.sunset : todayAt(17, 45, now);
    var k = keyframes(rise, set);
    if (now <= k[0].t || now >= k[k.length - 1].t) return PHASES.night;
    for (var i = 1; i < k.length; i++) {
      if (now <= k[i].t) {
        var t = (now - k[i - 1].t) / Math.max(1, k[i].t - k[i - 1].t);
        return mixPalette(PHASES[k[i - 1].p], PHASES[k[i].p], smooth(t));
      }
    }
    return PHASES.night;
  }

  // Used only before any weather has loaded: a typical sunrise and sunset on the TV's clock.
  function todayAt(hh, mm, now) {
    var d = new Date(now);
    d.setHours(hh, mm, 0, 0);
    return d.getTime();
  }

  /* ---------- Drawing ---------- */
  function rng(seed) { // mulberry32
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function el(name, attrs, parent) {
    var e = document.createElementNS(NS, name);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  // Midpoint displacement ridge line: returns array of y values sampled across the width.
  function ridge(rand, base, amp, rough, levels) {
    var n = Math.pow(2, levels);
    var ys = new Array(n + 1);
    ys[0] = base - rand() * amp * 0.6;
    ys[n] = base - rand() * amp * 0.6;
    var step = n, scale = amp;
    while (step > 1) {
      var half = step / 2;
      for (var i = half; i < n; i += step) {
        ys[i] = (ys[i - half] + ys[i + half]) / 2 + (rand() - 0.5) * scale;
      }
      scale *= rough;
      step = half;
    }
    return ys;
  }

  function ridgePath(ys) {
    var dx = W / (ys.length - 1);
    var d = 'M0 ' + H + ' L0 ' + ys[0].toFixed(1);
    for (var i = 1; i < ys.length; i++) d += ' L' + (i * dx).toFixed(1) + ' ' + ys[i].toFixed(1);
    return d + ' L' + W + ' ' + H + ' Z';
  }

  function yAt(ys, x) {
    var dx = W / (ys.length - 1);
    var i = Math.min(ys.length - 2, Math.floor(x / dx));
    var t = (x - i * dx) / dx;
    return ys[i] * (1 - t) + ys[i + 1] * t;
  }

  var parts = null;   // the SVG pieces whose colors change during the day
  var skyMode = 'auto', lastKey = '';

  /* ---------- Dithering ----------
     The sky is a large, gentle gradient. With 256 levels per color channel, a dark night sky
     only changes by about 10 levels over 500 pixels, so a TV shows wide bands. Newer browsers
     dither gradients themselves; the older ones in TVs don't. So the picture is put together
     here in a canvas: the sky, its glow and the darkening behind the clock are computed in
     full precision, the rest of the SVG (stars, mountains, haze) is drawn by the browser and
     blended on top, and every pixel gets a tiny random nudge (under one level) before it is
     rounded. That turns the bands into a smooth fade.
     It runs only when the colors change (about once a minute around sunrise and sunset), a
     strip at a time so the remote stays responsive, and the finished picture is swapped in
     at once. If anything fails, the plain SVG stays on screen. */
  var canvas = null, svgEl = null, ditherGen = 0, ditherTimer = 0, noise = null, palette = null;
  var NOISE = 256;

  function noiseTile() {
    // Triangular noise between -1 and +1 levels, independently for R, G and B.
    var rand = rng(7), n = new Float32Array(NOISE * NOISE * 3);
    for (var i = 0; i < n.length; i++) n[i] = rand() - rand();
    return n;
  }

  function scheduleDither() {
    if (!canvas) return;
    clearTimeout(ditherTimer);
    ditherTimer = setTimeout(dither, 50);
  }

  // The sky gradient's color for each row, as floats, and the scrim's opacity for each row.
  function skyRows(p) {
    var stops = [[0, rgb(p.sky[0])], [0.45, rgb(p.sky[1])], [0.7, rgb(p.sky[2])], [1, rgb(p.sky[2])]];
    var rows = new Float32Array(H * 3), scrim = new Float32Array(H);
    for (var y = 0; y < H; y++) {
      var t = (y + 0.5) / H, j = 0;
      while (j < stops.length - 2 && t > stops[j + 1][0]) j++;
      var u = Math.min(1, Math.max(0, (t - stops[j][0]) / (stops[j + 1][0] - stops[j][0])));
      for (var k = 0; k < 3; k++) rows[y * 3 + k] = stops[j][1][k] + (stops[j + 1][1][k] - stops[j][1][k]) * u;
      scrim[y] = y < 520 ? p.scrim * (1 - (y + 0.5) / 520) : 0;
    }
    return { rows: rows, scrim: scrim };
  }

  function dither() {
    var gen = ++ditherGen, started = Date.now(), p = palette;
    if (!p) return;
    // Everything but the sky, glow and scrim, which are computed below.
    var copy = svgEl.cloneNode(true);
    Array.prototype.slice.call(copy.querySelectorAll('[data-sky]')).forEach(function (e) { e.parentNode.removeChild(e); });
    copy.setAttribute('xmlns', NS);
    copy.setAttribute('width', W);
    copy.setAttribute('height', H);
    copy.removeAttribute('id');
    var img = new Image();
    img.onload = function () {
      if (gen !== ditherGen) return;
      var off = document.createElement('canvas');
      off.width = W; off.height = H;
      var ctx = off.getContext('2d');
      try { ctx.drawImage(img, 0, 0, W, H); } catch (e) { return fail(); }
      if (!noise) noise = noiseTile();
      var sky = skyRows(p), rows = sky.rows, SC = rgb('#04101f');
      // The glow: a radial gradient over the whole sky, in two color stops plus a fade to clear.
      var gcx = p.glowX * W, gcy = 0.62 * H, grx = 0.55 * W, gry = 0.55 * H;
      var g0 = rgb(p.glow[0]), g1 = rgb(p.glow[2]), ga0 = p.glow[1], ga1 = p.glow[3];
      var STRIP = 54, y0 = 0;   // rows per step: short enough that a slow TV still responds to the remote
      (function strip() {
        if (gen !== ditherGen) return;
        var n = Math.min(STRIP, H - y0), data;
        try { data = ctx.getImageData(0, y0, W, n); } catch (e) { return fail(); }
        var d = data.data, i = 0;
        for (var y = y0; y < y0 + n; y++) {
          var nRow = (y % NOISE) * NOISE * 3, dy = (y + 0.5 - gcy) / gry, dy2 = dy * dy;
          var sr = rows[y * 3], sg = rows[y * 3 + 1], sb = rows[y * 3 + 2], sa = sky.scrim[y];
          for (var x = 0; x < W; x++, i += 4) {
            var dx = (x + 0.5 - gcx) / grx, t = Math.sqrt(dx * dx + dy2), r = sr, g = sg, b = sb, ga, u;
            if (t < 1) {
              if (t < 0.5) { u = t * 2; ga = ga0 + (ga1 - ga0) * u; }
              else { u = 1; ga = ga1 * (1 - (t - 0.5) * 2); }
              r += ((g0[0] + (g1[0] - g0[0]) * u) - r) * ga;
              g += ((g0[1] + (g1[1] - g0[1]) * u) - g) * ga;
              b += ((g0[2] + (g1[2] - g0[2]) * u) - b) * ga;
            }
            if (sa > 0) { r += (SC[0] - r) * sa; g += (SC[1] - g) * sa; b += (SC[2] - b) * sa; }   // over the glow
            var a = d[i + 3] / 255;   // the browser-drawn layer on top
            if (a > 0) { r += (d[i] - r) * a; g += (d[i + 1] - g) * a; b += (d[i + 2] - b) * a; }
            var k = nRow + (x % NOISE) * 3;
            d[i] = r + noise[k]; d[i + 1] = g + noise[k + 1]; d[i + 2] = b + noise[k + 2];   // rounded and clamped by the array
            d[i + 3] = 255;
          }
        }
        ctx.putImageData(data, 0, y0);
        y0 += n;
        if (y0 < H) { setTimeout(strip, 0); return; }
        canvas.getContext('2d').drawImage(off, 0, 0);
        canvas.style.visibility = 'visible';
        window.__ditherMs = Date.now() - started;   // for testing
      })();
    };
    img.onerror = fail;
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(copy));
  }

  // Can't dither here (for example, the browser won't read the drawn pixels back): show the SVG.
  function fail() {
    if (canvas && canvas.parentNode) canvas.parentNode.removeChild(canvas);
    canvas = null;
  }

  function draw(svg) {
    svgEl = svg;
    if (window.Uint8ClampedArray && window.XMLSerializer) {
      canvas = document.createElement('canvas');
      canvas.width = W; canvas.height = H;
      canvas.id = 'scenery-dithered';
      canvas.style.visibility = 'hidden';
      svg.parentNode.insertBefore(canvas, svg.nextSibling);
    }
    var rand = rng(1994);
    var defs = el('defs', {}, svg);
    parts = { sky: [], glow: [], mist: [], layers: [] };

    var sky = el('linearGradient', { id: 'sky', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    parts.sky.push(el('stop', { offset: '0' }, sky));
    parts.sky.push(el('stop', { offset: '0.45' }, sky));
    parts.sky.push(el('stop', { offset: '0.7' }, sky));
    parts.sky.push(el('stop', { offset: '1' }, sky));

    parts.glowGrad = el('radialGradient', { id: 'glow', cx: '0.55', cy: '0.62', r: '0.55' }, defs);
    parts.glow.push(el('stop', { offset: '0' }, parts.glowGrad));
    parts.glow.push(el('stop', { offset: '0.5' }, parts.glowGrad));
    parts.glow.push(el('stop', { offset: '1', 'stop-opacity': '0' }, parts.glowGrad));

    var mist = el('linearGradient', { id: 'mist', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    parts.mist.push(el('stop', { offset: '0', 'stop-opacity': '0' }, mist));
    parts.mist.push(el('stop', { offset: '0.5' }, mist));
    parts.mist.push(el('stop', { offset: '1', 'stop-opacity': '0' }, mist));

    // data-sky: drawn by the dithering code instead when it runs (see above).
    el('rect', { x: 0, y: 0, width: W, height: H, fill: 'url(#sky)', 'data-sky': 1 }, svg);
    el('rect', { x: 0, y: 0, width: W, height: H, fill: 'url(#glow)', 'data-sky': 1 }, svg);

    // Stars in the upper sky.
    parts.stars = el('g', { fill: '#dfe7f5' }, svg);
    for (var s = 0; s < 170; s++) {
      var sy = Math.pow(rand(), 1.6) * 560;
      el('circle', {
        cx: (rand() * W).toFixed(1), cy: sy.toFixed(1),
        r: (0.6 + rand() * 1.4).toFixed(2),
        opacity: (0.15 + rand() * 0.6 * (1 - sy / 600)).toFixed(2)
      }, parts.stars);
    }

    // Behind the clock and weather: a soft darkening that only shows in daylight.
    var scrim = el('linearGradient', { id: 'scrim', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    el('stop', { offset: '0', 'stop-color': '#04101f', 'stop-opacity': '1' }, scrim);
    el('stop', { offset: '1', 'stop-color': '#04101f', 'stop-opacity': '0' }, scrim);
    parts.scrim = el('rect', { x: 0, y: 0, width: W, height: 520, fill: 'url(#scrim)', opacity: 0, 'data-sky': 1 }, svg);

    // Mountain ranges, far to near.
    var layers = [
      { base: 560, amp: 320, rough: 0.56, snow: true },
      { base: 660, amp: 230, rough: 0.55 },
      { base: 770, amp: 150, rough: 0.52 },
      { base: 870, amp: 110, rough: 0.5 },
      { base: 975, amp: 70, rough: 0.48, trees: true }
    ];

    layers.forEach(function (L, idx) {
      var ys = ridge(rand, L.base, L.amp, L.rough, 7);
      var gid = 'm' + idx;
      var g = el('linearGradient', { id: gid, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
      var part = { top: el('stop', { offset: '0' }, g), bottom: el('stop', { offset: '1' }, g) };

      if (idx > 0) {
        el('rect', { x: 0, y: L.base - L.amp - 40, width: W, height: L.amp + 80, fill: 'url(#mist)' }, svg);
      }
      el('path', { d: ridgePath(ys), fill: 'url(#' + gid + ')' }, svg);

      if (L.snow) {
        // Thin highlight along the highest peaks.
        var minY = Math.min.apply(null, ys);
        var snowLine = minY + 55;
        var dx = W / (ys.length - 1), d = '';
        for (var i = 1; i < ys.length; i++) {
          if (ys[i] < snowLine && ys[i - 1] < snowLine) {
            d += 'M' + ((i - 1) * dx).toFixed(1) + ' ' + ys[i - 1].toFixed(1) +
                 ' L' + (i * dx).toFixed(1) + ' ' + ys[i].toFixed(1) + ' ';
          }
        }
        if (d) parts.snow = el('path', { d: d, 'stroke-width': 3, fill: 'none', 'stroke-linecap': 'round' }, svg);
      }

      if (L.trees) {
        part.trees = el('g', {}, svg);
        var x = 0;
        while (x < W) {
          var th = 22 + rand() * 46, w = th * (0.32 + rand() * 0.12);
          var y = yAt(ys, x) + 6;
          el('path', { d: 'M' + (x - w / 2).toFixed(1) + ' ' + y.toFixed(1) + ' L' + x.toFixed(1) + ' ' + (y - th).toFixed(1) + ' L' + (x + w / 2).toFixed(1) + ' ' + y.toFixed(1) + ' Z' }, part.trees);
          x += 7 + rand() * 22;
        }
      }
      parts.layers.push(part);
    });

    // Darken the bottom slightly so text and tiles stay readable.
    var shade = el('linearGradient', { id: 'shade', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    el('stop', { offset: '0', 'stop-color': '#000', 'stop-opacity': '0' }, shade);
    el('stop', { offset: '1', 'stop-color': '#000', 'stop-opacity': '0.35' }, shade);
    el('rect', { x: 0, y: 500, width: W, height: 580, fill: 'url(#shade)' }, svg);

    apply(PHASES.night);
  }

  function apply(p) {
    if (!parts) return;
    var key = JSON.stringify(p);
    if (key === lastKey) return;
    lastKey = key;
    palette = p;

    parts.sky[0].setAttribute('stop-color', p.sky[0]);
    parts.sky[1].setAttribute('stop-color', p.sky[1]);
    parts.sky[2].setAttribute('stop-color', p.sky[2]);
    parts.sky[3].setAttribute('stop-color', p.sky[2]);

    parts.glowGrad.setAttribute('cx', p.glowX.toFixed(3));
    parts.glow[0].setAttribute('stop-color', p.glow[0]);
    parts.glow[0].setAttribute('stop-opacity', p.glow[1].toFixed(3));
    parts.glow[1].setAttribute('stop-color', p.glow[2]);
    parts.glow[1].setAttribute('stop-opacity', p.glow[3].toFixed(3));
    parts.glow[2].setAttribute('stop-color', p.glow[2]);

    parts.stars.setAttribute('opacity', p.stars.toFixed(3));
    parts.scrim.setAttribute('opacity', p.scrim.toFixed(3));
    parts.mist.forEach(function (s) { s.setAttribute('stop-color', p.mist[0]); });
    parts.mist[1].setAttribute('stop-opacity', p.mist[1].toFixed(3));
    if (parts.snow) {
      parts.snow.setAttribute('stroke', p.snow[0]);
      parts.snow.setAttribute('stroke-opacity', p.snow[1].toFixed(3));
    }

    // Atmospheric perspective: far ridges take the haze color, near ones stay dark.
    var n = parts.layers.length;
    parts.layers.forEach(function (L, i) {
      var t = Math.pow(i / (n - 1), 0.8);
      var top = mixColor(p.far[0], p.near[0], t);
      L.top.setAttribute('stop-color', top);
      L.bottom.setAttribute('stop-color', mixColor(p.far[1], p.near[1], t));
      if (L.trees) L.trees.setAttribute('fill', top);
    });
    scheduleDither();
  }

  // A fixed look for screenshots and the browser preview: index.html?sky=dawn (or day, dusk, night).
  var forced = (/[?&]sky=(night|dawn|day|dusk)\b/.exec(location.search) || [])[1];

  /* Called every minute with the first city's { sunrise, sunset } (epoch ms), or null. */
  function update(sun) {
    if (forced) apply(PHASES[forced]);
    else if (skyMode === 'night') apply(PHASES.night);
    else apply(paletteAt(Date.now(), sun));
  }

  window.YingScenery = {
    draw: draw,
    update: update,
    setMode: function (mode) { skyMode = mode; }
  };
})();
