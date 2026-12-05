/* "Folded paper" mountains, drawn once as SVG at startup (deterministic, no images): seven flat
   peaks in three rows, each two triangles (a lit face on the left, a shaded one on the right),
   with a thin flat shadow under each row, small snowcaps on the two tall peaks (more snow in
   winter) and a ground band along the bottom. Flat colors only: big, gentle gradients show as
   visible bands on TVs. The colors follow the time of day (night, dawn, daytime blue, dusk),
   timed from the first weather city's sunrise and sunset. */
(function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  var W = 1920, H = 1080;
  var MIN = 60 * 1000;

  /* ---------- Palettes ----------
     sky · far/near: the lit faces of the farthest and nearest peaks; the ones between blend
     from one to the other · shade: what shaded faces lean toward · ground: the band along the
     bottom · snow: the snow's lit color · stars: how visible the stars are. */
  var PHASES = {
    night: { sky: '#0e1829', far: '#2c3b59', near: '#0d1424', shade: '#03060c', ground: '#070b14', snow: '#aebdd6', stars: 1 },
    dawn: { sky: '#6a6899', far: '#8f87ae', near: '#1e1d34', shade: '#1a1430', ground: '#121220', snow: '#ffdccb', stars: 0.12 },
    day: { sky: '#5c8ccf', far: '#93b3dd', near: '#2d4669', shade: '#16284f', ground: '#1b2a42', snow: '#f4f7fc', stars: 0 },
    dusk: { sky: '#47366a', far: '#6f5b88', near: '#1a1429', shade: '#120a22', ground: '#100c18', snow: '#ffcaa8', stars: 0.25 }
  };

  /* The peaks, back row to front: [x of the summit, y of the summit, width at the bottom,
     height, snow depth all year, snow depth in winter, where its color sits between far (0)
     and near (1)]. A peak's number (data-peak) is its place in this list, 0 to 6. */
  var ROWS = [
    { shadow: 0.18, peaks: [[560, 380, 1100, 700, 95, 150, 0.02], [1380, 330, 1200, 750, 120, 185, 0]] },
    { shadow: 0.2, peaks: [[250, 560, 900, 520, 0, 70, 0.55], [980, 600, 1000, 480, 0, 60, 0.58], [1750, 540, 900, 540, 0, 75, 0.52]] },
    { shadow: 0.22, peaks: [[600, 760, 1300, 320, 0, 0, 0.93], [1500, 740, 1300, 340, 0, 0, 0.9]] }
  ];
  var GROUND_Y = 1036;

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

  // A peak's two faces: the lit one left of the summit, the shaded one right of it.
  function facePts(x, y, w, h) {
    var l = x - w / 2, r = x + w / 2, b = y + h;
    return [l + ',' + b + ' ' + x + ',' + y + ' ' + x + ',' + b, x + ',' + y + ' ' + r + ',' + b + ' ' + x + ',' + b];
  }

  /* Snow from the summit down to depth d. Its outer corners lie exactly on the peak's two
     slopes (so it is as wide as the peak at that height), its lower edge zigzags, and it has a
     lit half and a shaded half like the peak. */
  function capPts(x, y, w, h, d) {
    var k = (w / 2) / h;
    function p(px, py) { return px.toFixed(1) + ',' + py.toFixed(1); }
    var top = p(x, y), mid = p(x, y + d * 1.08);
    return [top + ' ' + p(x - k * d, y + d) + ' ' + p(x - 0.5 * k * d, y + d * 0.8) + ' ' + mid,
            top + ' ' + mid + ' ' + p(x + 0.45 * k * d, y + d * 0.84) + ' ' + p(x + 0.96 * k * d, y + d * 0.96)];
  }

  var parts = null;   // the SVG pieces whose colors change during the day
  var skyMode = 'auto', lastKey = '';

  function draw(svg) {
    var rand = rng(1994), n = 0;
    parts = { peaks: [], caps: [], winter: [] };

    parts.sky = el('rect', { class: 'sky', x: 0, y: 0, width: W, height: H }, svg);

    // Stars in the upper sky.
    parts.stars = el('g', { class: 'stars', fill: '#dfe7f5' }, svg);
    for (var s = 0; s < 170; s++) {
      var sy = Math.pow(rand(), 1.6) * 560;
      el('circle', {
        cx: (rand() * W).toFixed(1), cy: sy.toFixed(1),
        r: (0.6 + rand() * 1.4).toFixed(2),
        opacity: (0.15 + rand() * 0.6 * (1 - sy / 600)).toFixed(2)
      }, parts.stars);
    }

    // Each row: a flat shadow just below it, then its peaks.
    ROWS.forEach(function (row) {
      var shadow = el('g', { class: 'shadow', transform: 'translate(0,8)', fill: '#000', opacity: row.shadow }, svg);
      row.peaks.forEach(function (g) {
        var f = facePts(g[0], g[1], g[2], g[3]);
        el('polygon', { points: f[0] }, shadow);
        el('polygon', { points: f[1] }, shadow);
      });
      var first = n;
      row.peaks.forEach(function (g) {
        var f = facePts(g[0], g[1], g[2], g[3]);
        parts.peaks.push({
          t: g[6],
          lit: el('polygon', { class: 'lit', 'data-peak': n, points: f[0] }, svg),
          dark: el('polygon', { class: 'dark', 'data-peak': n, points: f[1] }, svg)
        });
        n++;
      });
      // Snow: small caps all year, then (shown only in winter) deeper caps and caps on more peaks.
      [[4, 'snow-year'], [5, 'snowcap']].forEach(function (kind) {
        var group = null;
        row.peaks.forEach(function (g, j) {
          var d = g[kind[0]];
          if (!d) return;
          if (!group) {
            group = el('g', { class: kind[1] }, svg);
            if (kind[1] === 'snowcap') { group.setAttribute('display', 'none'); parts.winter.push(group); }
          }
          var c = capPts(g[0], g[1], g[2], g[3], d), pk = parts.peaks[first + j];
          parts.caps.push({
            peak: pk,
            lit: el('polygon', { class: 'cap-lit', 'data-peak': first + j, points: c[0] }, group),
            dark: el('polygon', { class: 'cap-dark', 'data-peak': first + j, points: c[1] }, group)
          });
        });
      });
    });

    parts.ground = el('rect', { class: 'ground', x: 0, y: GROUND_Y, width: W, height: H - GROUND_Y }, svg);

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
    parts.ground.setAttribute('fill', p.ground);

    // Atmospheric perspective: far peaks take the haze color, near ones stay dark.
    parts.peaks.forEach(function (pk) {
      var lit = mixColor(p.far, p.near, pk.t);
      pk.lit.setAttribute('fill', lit);
      pk.lit_ = lit;
      pk.dark.setAttribute('fill', mixColor(lit, p.shade, 0.16));
    });
    // Every cap, hidden ones too, so winter caps shown later are already in today's colors.
    parts.caps.forEach(function (c) {
      var lit = mixColor(c.peak.lit_, p.snow, 0.85);
      c.lit.setAttribute('fill', lit);
      c.dark.setAttribute('fill', mixColor(lit, p.shade, 0.14));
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
    // Winter's extra snow; the small caps on the two tall peaks stay all year.
    setSnowcaps: function (on) {
      if (parts) parts.winter.forEach(function (g) { g.setAttribute('display', on ? 'inline' : 'none'); });
    }
  };
})();
