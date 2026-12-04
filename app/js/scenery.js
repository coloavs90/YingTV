/* Layered mountain landscape, drawn once as SVG at startup (deterministic, no images). */
(function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  var W = 1920, H = 1080;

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

  function draw(svg) {
    var rand = rng(1994);
    var defs = el('defs', {}, svg);

    var sky = el('linearGradient', { id: 'sky', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    el('stop', { offset: '0', 'stop-color': '#060a12' }, sky);
    el('stop', { offset: '0.45', 'stop-color': '#0e1829' }, sky);
    el('stop', { offset: '0.7', 'stop-color': '#1c2a40' }, sky);
    el('stop', { offset: '1', 'stop-color': '#1c2a40' }, sky);

    var glow = el('radialGradient', { id: 'glow', cx: '0.55', cy: '0.62', r: '0.55' }, defs);
    el('stop', { offset: '0', 'stop-color': '#f0a46c', 'stop-opacity': '0.22' }, glow);
    el('stop', { offset: '0.5', 'stop-color': '#b9708a', 'stop-opacity': '0.07' }, glow);
    el('stop', { offset: '1', 'stop-color': '#b9708a', 'stop-opacity': '0' }, glow);

    var moonGlow = el('radialGradient', { id: 'moonGlow' }, defs);
    el('stop', { offset: '0', 'stop-color': '#dfe9ff', 'stop-opacity': '0.25' }, moonGlow);
    el('stop', { offset: '1', 'stop-color': '#dfe9ff', 'stop-opacity': '0' }, moonGlow);

    var mist = el('linearGradient', { id: 'mist', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    el('stop', { offset: '0', 'stop-color': '#8ea3c4', 'stop-opacity': '0' }, mist);
    el('stop', { offset: '0.5', 'stop-color': '#8ea3c4', 'stop-opacity': '0.09' }, mist);
    el('stop', { offset: '1', 'stop-color': '#8ea3c4', 'stop-opacity': '0' }, mist);

    el('rect', { x: 0, y: 0, width: W, height: H, fill: 'url(#sky)' }, svg);
    el('rect', { x: 0, y: 0, width: W, height: H, fill: 'url(#glow)' }, svg);

    // Stars in the upper sky.
    var stars = el('g', { fill: '#dfe7f5' }, svg);
    for (var s = 0; s < 170; s++) {
      var sy = Math.pow(rand(), 1.6) * 560;
      el('circle', {
        cx: (rand() * W).toFixed(1), cy: sy.toFixed(1),
        r: (0.6 + rand() * 1.4).toFixed(2),
        opacity: (0.15 + rand() * 0.6 * (1 - sy / 600)).toFixed(2)
      }, stars);
    }

    // Moon, placed in the gap between the clock and the weather cards.
    el('circle', { cx: 700, cy: 150, r: 150, fill: 'url(#moonGlow)' }, svg);
    var mask = el('mask', { id: 'moonMask' }, defs);
    el('rect', { x: 600, y: 50, width: 200, height: 200, fill: '#fff' }, mask);
    el('circle', { cx: 716, cy: 140, r: 31, fill: '#000' }, mask);
    el('circle', { cx: 700, cy: 150, r: 34, fill: '#e9eef8', opacity: 0.85, mask: 'url(#moonMask)' }, svg);

    // Mountain ranges, far to near.
    var layers = [
      { base: 560, amp: 320, rough: 0.56, top: '#2c3b55', bottom: '#1b263a', snow: true },
      { base: 660, amp: 230, rough: 0.55, top: '#1f2b40', bottom: '#151f2f' },
      { base: 770, amp: 150, rough: 0.52, top: '#172131', bottom: '#101826' },
      { base: 870, amp: 110, rough: 0.5, top: '#101722', bottom: '#0c121c' },
      { base: 975, amp: 70, rough: 0.48, top: '#0a0f17', bottom: '#070b11', trees: true }
    ];

    layers.forEach(function (L, idx) {
      var ys = ridge(rand, L.base, L.amp, L.rough, 7);
      var gid = 'm' + idx;
      var g = el('linearGradient', { id: gid, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
      el('stop', { offset: '0', 'stop-color': L.top }, g);
      el('stop', { offset: '1', 'stop-color': L.bottom }, g);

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
        if (d) el('path', { d: d, stroke: '#c9d6ea', 'stroke-opacity': '0.35', 'stroke-width': 3, fill: 'none', 'stroke-linecap': 'round' }, svg);
      }

      if (L.trees) {
        var tg = el('g', { fill: L.top }, svg);
        var x = 0;
        while (x < W) {
          var h = 22 + rand() * 46, w = h * (0.32 + rand() * 0.12);
          var y = yAt(ys, x) + 6;
          el('path', { d: 'M' + (x - w / 2).toFixed(1) + ' ' + y.toFixed(1) + ' L' + x.toFixed(1) + ' ' + (y - h).toFixed(1) + ' L' + (x + w / 2).toFixed(1) + ' ' + y.toFixed(1) + ' Z' }, tg);
          x += 7 + rand() * 22;
        }
      }
    });

    // Darken the bottom slightly so text and tiles stay readable.
    var shade = el('linearGradient', { id: 'shade', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    el('stop', { offset: '0', 'stop-color': '#000', 'stop-opacity': '0' }, shade);
    el('stop', { offset: '1', 'stop-color': '#000', 'stop-opacity': '0.35' }, shade);
    el('rect', { x: 0, y: 500, width: W, height: 580, fill: 'url(#shade)' }, svg);
  }

  window.YingScenery = { draw: draw };
})();
