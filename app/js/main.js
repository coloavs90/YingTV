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
    if (d.getMinutes() !== lastMinute) { lastMinute = d.getMinutes(); window.YingWeather.tick(); updateSky(); window.YingAgenda.renderPanel(); if (ambient) { document.getElementById('next-line').textContent = window.YingAgenda.nextLine(); setAlertLine(); } }
    setTimeout(tick, 1000 - d.getMilliseconds() + 20);
  }

  /* ---------- The warning line in ambient mode ---------- */
  // "Tornado Warning · Golden · until 4:00 PM · +2 more": the most serious Warning in any city.
  function alertLineText() {
    var t = window.YingAlerts.topWarning(S.get().cities);
    if (!t) return '';
    var text = t.alert.event + ' \u00b7 ' + t.city.name.split(',')[0];
    if (t.alert.ends) text += ' \u00b7 ' + window.YingWeather.untilText(t.city, t.alert.ends);
    if (t.more) text += ' \u00b7 +' + t.more + ' more';
    return text;
  }

  function setAlertLine() { document.getElementById('alert-line').textContent = alertLineText(); }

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
    setAlertLine();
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
    var H = window.YingHome;
    H.init({ edge: onEdge });
    H.render();
    window.YingAgenda.renderPanel();
    tick();

    L.init({ toast: N.toast });
    homeScope = N.push({
      el: document.getElementById('ui'),
      initial: H.firstTile(),
      onBack: H.home,
      onEdge: onEdge,
      onKey: function (code) { return H.key(homeScope && homeScope.cur, code); },
      onFocus: function (el) {
        H.noteFocus(el);
        root.classList.toggle('wx-focus', el.classList.contains('wx'));
      }
    });
    window.YingWeather.init({
      onRender: function () { if (homeScope) N.refresh(homeScope); updateSky(); }
    });
    window.YingAlerts.init();
    window.YingAlerts.onUpdate(function () { if (ambient) setAlertLine(); });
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
        window.YingHome.render();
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
        window.YingAlerts.refreshIfStale();
        L.rescan();
        updateSky();
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
