/* Full-screen ambience scenes. Any key closes a scene: main.js owns the one any-key hook
   and calls YingScenes.stop() when current() is non-null. */
(function () {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';
  var LIST = [{ id: 'snow', name: 'Snowfall' }, { id: 'fire', name: 'Fireplace' }];
  var builders = { snow: buildSnow };   // id -> function (root, timers) that fills the scene
  var showing = null, exitCb = null, timers = [];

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
    svg.setAttribute('viewBox', '0 0 1920 2160');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('opacity', opacity);
    // Two identical halves, so the -1080px slide loops seamlessly.
    var spots = [], i, k;
    for (i = 0; i < count; i++) spots.push([rand() * 1920, rand() * 1080, rMin + rand() * (rMax - rMin)]);
    for (k = 0; k < 2; k++) {
      for (i = 0; i < spots.length; i++) {
        var c = document.createElementNS(NS, 'circle');
        c.setAttribute('cx', spots[i][0].toFixed(1));
        c.setAttribute('cy', (spots[i][1] + k * 1080).toFixed(1));
        c.setAttribute('r', spots[i][2].toFixed(2));
        c.setAttribute('fill', '#ffffff');
        svg.appendChild(c);
      }
    }
    layer.appendChild(svg);
  }

  function buildSnow(root) {
    var s = div('scene-snow', root);
    snowLayer(s, 'snow-far', 11, 140, 1.5, 2.5, 0.5);
    snowLayer(s, 'snow-mid', 22, 90, 2.5, 4, 0.7);
    snowLayer(s, 'snow-near', 33, 45, 4, 6.5, 0.9);
    addClock(s);
  }

  /* ---------- Engine ---------- */
  function stop() {
    if (!showing) return;
    var cb = exitCb, root = document.getElementById('scene');
    showing = null; exitCb = null;
    while (timers.length) clearInterval(timers.pop());
    root.className = '';
    root.innerHTML = '';
    document.getElementById('stage').classList.remove('scene-on');
    if (cb) cb();
  }

  function start(id, onExit) {
    if (!builders[id]) return;
    if (showing) stop();
    var root = document.getElementById('scene');
    root.innerHTML = '';
    builders[id](root);
    root.className = 'on';
    document.getElementById('stage').classList.add('scene-on');
    showing = id;
    exitCb = onExit || null;
  }

  window.YingScenes = {
    LIST: LIST,
    start: start,
    stop: stop,
    current: function () { return showing; }
  };
})();
