(function () {
  'use strict';

  var KEY = { LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, ENTER: 13, BACK: 10009, ESC: 27, BACKSPACE: 8 };
  var L = window.YingLauncher;
  var root = document.documentElement;
  var rows, pos = { r: 0, c: 0 };
  var toastTimer, hintTimer, upPresses = [];
  var diagOpen = false;

  /* ---------- Layout: fixed 1920x1080 canvas, scaled to fit the window ---------- */
  function fit() {
    var stage = document.getElementById('stage');
    var s = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
    if (Math.abs(s - 1) < 0.001) { stage.style.webkitTransform = stage.style.transform = 'none'; stage.style.left = stage.style.top = '0px'; return; }
    stage.style.left = ((window.innerWidth - 1920 * s) / 2) + 'px';
    stage.style.top = ((window.innerHeight - 1080 * s) / 2) + 'px';
    stage.style.webkitTransform = stage.style.transform = 'scale(' + s + ')';
  }

  /* ---------- Clock ---------- */
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function tick() {
    var d = new Date(), h = d.getHours(), m = d.getMinutes();
    document.getElementById('time').textContent = ((h % 12) || 12) + ':' + (m < 10 ? '0' : '') + m;
    document.getElementById('ampm').textContent = h < 12 ? 'AM' : 'PM';
    document.getElementById('date').textContent = DAYS[d.getDay()] + ', ' + MONTHS[d.getMonth()] + ' ' + d.getDate();
    setTimeout(tick, 1000 - d.getMilliseconds() + 20);
  }

  /* ---------- Toast ---------- */
  function toast(msg) {
    var t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 3500);
  }

  /* ---------- Focus & navigation ---------- */
  function setFocus(r, c) {
    r = Math.max(0, Math.min(rows.length - 1, r));
    c = Math.max(0, Math.min(rows[r].length - 1, c));
    var prev = rows[pos.r][pos.c];
    if (prev) prev.classList.remove('focused');
    pos = { r: r, c: c };
    rows[r][c].classList.add('focused');
  }

  function centerX(el) { var b = el.getBoundingClientRect(); return b.left + b.width / 2; }

  function moveVertical(dir) {
    var target = pos.r + dir;
    if (target < 0 || target >= rows.length) return false;
    var x = centerX(rows[pos.r][pos.c]), best = 0, bestD = Infinity;
    rows[target].forEach(function (el, i) {
      var d = Math.abs(centerX(el) - x);
      if (d < bestD) { bestD = d; best = i; }
    });
    setFocus(target, best);
    return true;
  }

  function activate(el) {
    el.classList.add('pressed');
    setTimeout(function () { el.classList.remove('pressed'); }, 150);
    if (el.dataset.action === 'app') L.launchApp(el.dataset.app);
    else if (el.dataset.action === 'hdmi') L.openHdmi(parseInt(el.dataset.hdmi, 10));
  }

  function onHdmiChange(n) {
    root.classList.toggle('hdmi', !!n);
    var hint = document.getElementById('hdmi-hint');
    clearTimeout(hintTimer);
    if (n) {
      document.getElementById('hdmi-sim-n').textContent = n;
      hint.textContent = 'HDMI ' + n + ' · Press Back to return to YingTV';
      hint.classList.add('show');
      hintTimer = setTimeout(function () { hint.classList.remove('show'); }, 4000);
    } else {
      hint.classList.remove('show');
    }
  }

  function openDiag() {
    diagOpen = true;
    L.diagnostics(function (text) {
      document.getElementById('diag-body').textContent = text;
      document.getElementById('diag').classList.add('show');
    });
  }
  function closeDiag() {
    diagOpen = false;
    document.getElementById('diag').classList.remove('show');
  }

  function isBack(code) {
    return code === KEY.BACK || (!L.IS_TV && (code === KEY.ESC || code === KEY.BACKSPACE));
  }

  function onKey(e) {
    var code = e.keyCode;
    var handled = [KEY.LEFT, KEY.UP, KEY.RIGHT, KEY.DOWN, KEY.ENTER].indexOf(code) >= 0 || isBack(code);
    if (handled) e.preventDefault();

    // Back never exits the app: it only closes whatever is on top, or returns focus home.
    if (diagOpen) { if (isBack(code)) closeDiag(); return; }
    if (L.hdmiActive()) { if (isBack(code)) L.closeHdmi(); return; }
    if (isBack(code)) { setFocus(0, 0); return; }

    switch (code) {
      case KEY.LEFT: setFocus(pos.r, pos.c - 1); break;
      case KEY.RIGHT: setFocus(pos.r, pos.c + 1); break;
      case KEY.DOWN: moveVertical(1); break;
      case KEY.UP:
        if (!moveVertical(-1)) {
          // Hidden diagnostics: press Up 5 times quickly from the top row.
          var now = Date.now();
          upPresses = upPresses.filter(function (t) { return now - t < 2500; });
          upPresses.push(now);
          if (upPresses.length >= 5) { upPresses = []; openDiag(); }
        }
        break;
      case KEY.ENTER: activate(rows[pos.r][pos.c]); break;
    }
  }

  function init() {
    if (!L.IS_TV) root.classList.add('preview');
    fit();
    window.addEventListener('resize', fit);

    window.YingScenery.draw(document.getElementById('scenery'));
    tick();
    window.YingWeather.init();
    L.init({ toast: toast, onHdmiChange: onHdmiChange });

    rows = Array.prototype.map.call(document.querySelectorAll('.row'), function (r) {
      return Array.prototype.slice.call(r.querySelectorAll('.tile'));
    });
    setFocus(0, 0);

    document.addEventListener('keydown', onKey);

    // Mouse support for the browser preview.
    rows.forEach(function (row, r) {
      row.forEach(function (el, c) {
        el.addEventListener('mouseenter', function () { setFocus(r, c); });
        el.addEventListener('click', function () { setFocus(r, c); activate(el); });
      });
    });

    // Coming back from another app: refresh stale weather and the app list.
    // Leaving while showing HDMI: release the TV window so we start clean next time.
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { L.closeHdmi(); }
      else { window.YingWeather.refreshIfStale(); L.rescan(); }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
