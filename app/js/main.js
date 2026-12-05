(function () {
  'use strict';

  var S = window.YingSettings, N = window.YingNav, L = window.YingLauncher, h = N.h;
  var root = document.documentElement;
  var homeScope, upPresses = [];
  var AMBIENT_DRIFT_MS = 3 * 60 * 1000;   // move the ambient clock now and then (screen burn-in)

  /* ---------- Layout: fixed 1920x1080 canvas, scaled to fit the window ---------- */
  function fit() {
    var stage = document.getElementById('stage');
    var s = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
    if (Math.abs(s - 1) < 0.001) { stage.style.webkitTransform = stage.style.transform = 'none'; stage.style.left = stage.style.top = '0px'; return; }
    stage.style.left = ((window.innerWidth - 1920 * s) / 2) + 'px';
    stage.style.top = ((window.innerHeight - 1080 * s) / 2) + 'px';
    stage.style.webkitTransform = stage.style.transform = 'scale(' + s + ')';
  }

  /* ---------- Clock (and the sky, once a minute) ---------- */
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var lastMinute = -1;

  function renderClock() {
    var d = new Date(), p = S.clockParts(d.getHours(), d.getMinutes());
    document.getElementById('time').textContent = p.main;
    document.getElementById('ampm').textContent = p.suffix;
    document.getElementById('date').textContent = DAYS[d.getDay()] + ', ' + MONTHS[d.getMonth()] + ' ' + d.getDate();
    return d;
  }

  function updateSky() {
    window.YingScenery.setMode(S.get().sky);
    window.YingScenery.update(window.YingWeather.sun());
    window.YingSeasons.update();
  }

  function tick() {
    var d = renderClock();
    if (d.getMinutes() !== lastMinute) { lastMinute = d.getMinutes(); window.YingWeather.tick(); updateSky(); window.YingAgenda.renderPanel(); if (ambient) document.getElementById('next-line').textContent = window.YingAgenda.nextLine(); }
    setTimeout(tick, 1000 - d.getMilliseconds() + 20);
  }

  /* ---------- App tiles ---------- */
  var appsRow;

  function renderTiles() {
    var buttons = [];
    appsRow.innerHTML = '';
    S.get().tiles.forEach(function (t) {
      var info = L.tileInfo(t);
      if (!info) return;
      buttons.push(h('button', {
        class: 'tile app nav-item', 'data-nav-id': 'tile:' + info.key,
        onselect: function () { L.launchTile(t); }
      }, [L.iconEl(info), h('span', { class: 'label', text: info.name })]));
    });
    if (!buttons.length) {
      buttons.push(h('button', {
        class: 'tile app add nav-item', 'data-nav-id': 'tile:add',
        onselect: function () { window.YingSettingsUI.openAppPicker(); }
      }, [h('span', { class: 'icon plus', text: '+' }), h('span', { class: 'label', text: 'Add an app' })]));
    }
    // Every tile always fits on screen: up to 6 share one row (6 at a smaller size); 7 to 12 go
    // on two rows, the top row taking the extra one. Each row is a nav-row, so Up/Down move
    // between them.
    // Beside the calendar panel there is less room: 1-3 tiles in one row, 4-8 in two, 9-12 in
    // three (the top rows taking the extras).
    var n = buttons.length, perRow, withCal = hasCalendars();
    document.getElementById('ui').classList.toggle('with-cal', withCal);
    if (withCal) {
      var rows = n <= 3 ? 1 : n <= 8 ? 2 : 3;
      perRow = Math.ceil(n / rows);
      appsRow.className = 'apps cal-rows-' + rows + ' cal-cols-' + perRow;
    } else {
      perRow = n > 6 ? Math.ceil(n / 2) : n;
      appsRow.className = 'apps' + (n > 6 ? ' two-rows cols-' + perRow : n === 6 ? ' size-l' : '');
    }
    for (var i = 0; i < n; i += perRow) {
      appsRow.appendChild(h('div', { class: 'row nav-row' }, buttons.slice(i, i + perRow)));
    }
    fitLabels();
  }

  // Names too long for their tiles first shrink a little (every name together, so they stay
  // one size), then wrap onto two lines, shrinking further if two lines aren't enough; only a
  // name that still doesn't fit at 24px is cut short.
  // Measured, because the TV's font is wider than most browsers' and a fixed size would cut
  // names early there.
  function fitLabels() {
    var labels = [].slice.call(appsRow.querySelectorAll('.tile.app .label'));
    if (!labels.length) return;
    labels.forEach(function (l) { l.style.fontSize = ''; l.classList.remove('two-line'); });
    var base = parseFloat(window.getComputedStyle(labels[0]).fontSize), min = Math.max(24, Math.round(base * 0.8));
    function overflows(l) { return l.scrollWidth > l.clientWidth + 1; }
    function setSize(px) { labels.forEach(function (l) { l.style.fontSize = px ? px + 'px' : ''; }); }
    function tooTall(l) { return l.classList.contains('two-line') && l.scrollHeight > l.clientHeight + 1; }
    var size = base;
    while (size > min && labels.some(overflows)) setSize(size -= 2);
    labels.forEach(function (l) { if (overflows(l)) l.classList.add('two-line'); });
    // A name that needs more than two lines makes every name a little smaller still.
    while (size > 24 && labels.some(tooTall)) {
      setSize(size -= 2);
      labels.forEach(function (l) { l.classList.remove('two-line'); if (overflows(l)) l.classList.add('two-line'); });
    }
  }

  function firstTile() { return appsRow.querySelector('.nav-item'); }

  function hasCalendars() { return S.get().calendars.length > 0; }

  /* ---------- Moving between the tiles and the calendar panel ---------- */
  var lastTile = null;

  // Left from a tile at the start of its row reaches the panel, and so does Left from Scenes
  // (the buttons sit beside the panel, Scenes on the left); Right from the panel goes back to that tile; Up from
  // the panel goes to the weather, Down to Settings.
  function panelKey(cur, code) {
    var panel = document.querySelector('.agenda-card');
    if (!panel || !cur) return false;
    if (code === N.KEY.LEFT && cur.id === 'scenes-btn') {
      N.focus(panel);
      return true;
    }
    if (code === N.KEY.LEFT && cur.classList.contains('app') && !cur.previousElementSibling) {
      lastTile = cur;
      N.focus(panel);
      return true;
    }
    if (cur !== panel) return false;
    if (code === N.KEY.RIGHT) {
      N.focus(lastTile && appsRow.contains(lastTile) ? lastTile : firstTile());
      return true;
    }
    if (code === N.KEY.DOWN) {
      N.focus(document.getElementById('settings-btn'));
      return true;
    }
    if (code === N.KEY.UP) {
      var wx = document.querySelector('#weather-cards .nav-item');
      if (wx) N.focus(wx);
      return true;
    }
    return false;
  }

  /* ---------- Diagnostics (press Up 5 times quickly on the top row) ---------- */
  function openDiag() {
    L.diagnostics(S.get().tiles, function (text) {
      var ov = h('div', { class: 'overlay' }, h('div', { class: 'panel diag' }, [
        h('h3', { text: 'Diagnostics' }), h('pre', { text: text }), h('p', { text: 'Press Back to close' })
      ]));
      N.openOverlay(ov, {});
    });
  }

  function onEdge(dir) {
    if (dir !== 'up') return;
    var now = Date.now();
    upPresses = upPresses.filter(function (t) { return now - t < 2500; });
    upPresses.push(now);
    if (upPresses.length >= 5) { upPresses = []; openDiag(); }
  }

  /* ---------- Ambient mode ---------- */
  var idleTimer = null, driftTimer = null, ambient = false;

  function resetIdle() {
    clearTimeout(idleTimer);
    var m = S.get().idleMinutes;
    if (m > 0) idleTimer = setTimeout(enterAmbient, m * 60 * 1000);
  }

  function enterAmbient() {
    // Never on top of a running scene; an open Settings screen stays put too.
    if (window.YingScenes && window.YingScenes.current()) { resetIdle(); return; }
    if (N.depth() > 1 || document.hidden) { resetIdle(); return; }
    var show = S.get().ambientShows;
    if (show !== 'clock' && window.YingScenes) {
      window.YingScenes.start(show, resetIdle);
      return;
    }
    ambient = true;
    document.getElementById('next-line').textContent = window.YingAgenda.nextLine();
    root.classList.add('ambient');
    drift();
  }

  // Centers the clock, nudged to a new spot every few minutes so nothing sits still for hours.
  function drift() {
    var clock = document.querySelector('.clock'), scale = 1.25;
    var w = clock.offsetWidth * scale, hgt = clock.offsetHeight * scale;
    var x = (1920 - w) / 2 - 120 + (Math.random() - 0.5) * 240;
    var y = (1080 - hgt) / 2 - 150 + (Math.random() - 0.5) * 160;
    clock.style.webkitTransform = clock.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px) scale(' + scale + ')';
    clearTimeout(driftTimer);
    driftTimer = setTimeout(drift, AMBIENT_DRIFT_MS);
  }

  function exitAmbient() {
    ambient = false;
    clearTimeout(driftTimer);
    root.classList.remove('ambient');
    var clock = document.querySelector('.clock');
    clock.style.webkitTransform = clock.style.transform = '';
  }

  // Any button wakes the screen; that first press only wakes it and does nothing else.
  function wake() {
    var was = ambient;
    if (ambient) exitAmbient();
    resetIdle();
    return was;
  }

  /* ---------- Start ---------- */
  function init() {
    if (!L.IS_TV) root.classList.add('preview');
    fit();
    window.addEventListener('resize', fit);

    window.YingScenery.draw(document.getElementById('scenery'));
    appsRow = document.getElementById('apps-row');
    renderTiles();
    window.YingAgenda.renderPanel();
    tick();

    L.init({ toast: N.toast });
    homeScope = N.push({
      el: document.getElementById('ui'),
      initial: firstTile(),
      onBack: function () { N.focus(firstTile()); },
      onEdge: onEdge,
      // Down from the bottom row of tiles always lands on Settings, the first button below,
      // rather than whichever button happens to sit closest under the tile.
      onKey: function (code) {
        var cur = homeScope && homeScope.cur;
        if (panelKey(cur, code)) return true;
        if (code !== N.KEY.DOWN || !cur || !cur.classList.contains('tile') || cur.parentNode !== appsRow.lastChild) return false;
        N.focus(document.getElementById('settings-btn'));
        return true;
      },
      onFocus: function (el) {
        root.classList.toggle('wx-focus', el.classList.contains('wx'));
      }
    });
    window.YingWeather.init({
      onRender: function () { if (homeScope) N.refresh(homeScope); updateSky(); }
    });
    document.getElementById('settings-btn').yingSelect = function () { window.YingSettingsUI.open(); };
    document.getElementById('scenes-btn').yingSelect = function () { window.YingSettingsUI.openScenePicker(); };

    N.onAnyKey(function (e) {
      // A key held through a scene start or stop must not leak into the next screen.
      if (e && e.repeat && window.YingScenes && Date.now() - window.YingScenes.lastChange < 300) return true;
      // Any key closes a running scene and does nothing else.
      if (window.YingScenes && window.YingScenes.current()) {
        window.YingScenes.stop();
        resetIdle();
        return true;
      }
      return wake();
    });
    N.init();
    document.addEventListener('mousemove', function () { if (ambient || idleTimer) wake(); });
    resetIdle();

    S.onChange(function (now, prev) {
      var calsShown = (now.calendars.length > 0) !== (prev.calendars.length > 0);
      if (calsShown || JSON.stringify(now.tiles) !== JSON.stringify(prev.tiles)) {
        renderTiles();
        window.YingAgenda.renderPanel();
        N.refresh(homeScope);
      }
      renderClock();
      updateSky();
      resetIdle();
    });

    // Coming back from another app: refresh stale weather and the app list.
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) {
        wake();
        window.YingWeather.refreshIfStale();
        L.rescan();
        updateSky();
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
