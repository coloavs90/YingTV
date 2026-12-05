/* Layered mountain landscape, drawn once as SVG at startup (deterministic, no images).
   Flat colors only: a solid sky and five ridges, each one solid shade, lighter and hazier in
   the distance and darker up close. Big, gentle gradients show as visible bands on TVs, so
   there are none. The colors follow the time of day (night, dawn, daytime blue, dusk), timed
   from the first weather city's sunrise and sunset. */
(function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  var W = 1920, H = 1080;
  var MIN = 60 * 1000;

  /* ---------- Palettes ----------
     sky: the sky's color · far/near: the farthest and nearest ridges; the ones between blend
     from one to the other · stars: how visible the stars are · snow: the line along the peaks. */
  var PHASES = {
    night: { sky: '#0b1322', stars: 1, snow: ['#c9d6ea', 0.35], far: '#243048', near: '#090d14' },
    dawn: { sky: '#565683', stars: 0.12, snow: ['#ffd6c0', 0.6], far: '#686587', near: '#10111a' },
    day: { sky: '#3772b8', stars: 0, snow: ['#ffffff', 0.8], far: '#6883a5', near: '#101b15' },
    dusk: { sky: '#35264d', stars: 0.25, snow: ['#ffc4a0', 0.55], far: '#4b3e5f', near: '#0f0c14' }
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
    sun = sun || estimate(now);
    if (sun && sun.polar) return PHASES[sun.polar];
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

  // Before any weather has loaded: sunrise and sunset worked out from the first city's place
  // on the globe (the standard sunrise equation, within a few minutes), so a new install
  // shows the right sky offline too. { polar: 'night' | 'day' } when the sun doesn't rise or
  // set that day; null with no city.
  function estimate(now) {
    var S = window.YingSettings, c = S && S.get().cities[0];
    if (!c) return null;
    var rad = Math.PI / 180, DAY = 24 * 60 * MIN;
    var n = Math.round(now / DAY + 2440587.5 - 2451545 + 0.0008);
    var j = n - c.lon / 360;                                   // mean solar noon
    var m = (357.5291 + 0.98560028 * j) % 360;                 // solar mean anomaly
    var eq = 1.9148 * Math.sin(m * rad) + 0.02 * Math.sin(2 * m * rad) + 0.0003 * Math.sin(3 * m * rad);
    var lam = (m + eq + 282.9372) % 360;                       // ecliptic longitude
    var transit = 2451545 + j + 0.0053 * Math.sin(m * rad) - 0.0069 * Math.sin(2 * lam * rad);
    var dec = Math.asin(Math.sin(lam * rad) * Math.sin(23.4397 * rad));
    var cosW = (Math.sin(-0.833 * rad) - Math.sin(c.lat * rad) * Math.sin(dec)) / (Math.cos(c.lat * rad) * Math.cos(dec));
    if (cosW > 1) return { polar: 'night' };   // the sun stays below the horizon all day
    if (cosW < -1) return { polar: 'day' };     // ... or above it
    var w = Math.acos(cosW) / rad / 360;
    var noon = (transit - 2440587.5) * DAY;
    noon += Math.round((now - noon) / DAY) * DAY;              // today's noon, the one nearest now
    return { sunrise: noon - w * DAY, sunset: noon + w * DAY };
  }

  // Only when there is no estimate either: a typical sunrise and sunset on the TV's clock.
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

  function draw(svg) {
    var rand = rng(1994);
    parts = { layers: [] };

    parts.sky = el('rect', { x: 0, y: 0, width: W, height: H }, svg);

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

    // Mountain ranges, far to near.
    var layers = [
      { base: 560, amp: 320, rough: 0.56, snow: true },
      { base: 660, amp: 230, rough: 0.55 },
      { base: 770, amp: 150, rough: 0.52 },
      { base: 870, amp: 110, rough: 0.5 },
      { base: 975, amp: 70, rough: 0.48, trees: true }
    ];

    layers.forEach(function (L) {
      var ys = ridge(rand, L.base, L.amp, L.rough, 7);
      var part = { shape: el('path', { d: ridgePath(ys) }, svg) };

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

        // Winter snowcaps: everything above a ragged line near the tops, cut to the ridge's shape.
        var clip = el('clipPath', { id: 'far-ridge' }, el('defs', {}, svg));
        el('path', { d: ridgePath(ys) }, clip);
        // Its own random numbers, so the ridges after it keep their shapes.
        var capRand = rng(2026), capLine = minY + 85, cap = 'M0 0 L' + W + ' 0';
        for (var cx = W; cx >= 0; cx -= 24) cap += ' L' + cx + ' ' + (capLine + (capRand() - 0.5) * 26 + (yAt(ys, cx) - minY) * 0.35).toFixed(1);
        parts.cap = el('path', { class: 'snowcap', d: cap + ' Z', 'clip-path': 'url(#far-ridge)', display: 'none' }, svg);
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

    apply(PHASES.night);
  }

  function apply(p) {
    if (!parts) return;
    var key = JSON.stringify(p);
    if (key === lastKey) return;
    lastKey = key;

    parts.sky.setAttribute('fill', p.sky);
    // Night (or nearly): tiles and cards step lighter so they don't sink into the sky.
    var k = rgb(p.sky);
    document.documentElement.classList.toggle('sky-dark', k[0] * 0.3 + k[1] * 0.59 + k[2] * 0.11 < 26);
    parts.stars.setAttribute('opacity', p.stars.toFixed(3));
    if (parts.snow) {
      parts.snow.setAttribute('stroke', p.snow[0]);
      parts.snow.setAttribute('stroke-opacity', p.snow[1].toFixed(3));
    }

    if (parts.cap) parts.cap.setAttribute('fill', mixColor(p.far, p.snow[0], Math.min(1, p.snow[1] * 0.9)));

    // Atmospheric perspective: far ridges take the haze color, near ones stay dark.
    var n = parts.layers.length;
    parts.layers.forEach(function (L, i) {
      var c = mixColor(p.far, p.near, Math.pow(i / (n - 1), 0.8));
      L.shape.setAttribute('fill', c);
      if (L.trees) L.trees.setAttribute('fill', c);
    });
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
    estimate: estimate,
    setMode: function (mode) { skyMode = mode; },
    setSnowcaps: function (on) { if (parts && parts.cap) parts.cap.setAttribute('display', on ? 'inline' : 'none'); }
  };
})();
