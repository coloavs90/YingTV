/* Launching apps and switching HDMI inputs on a Samsung Tizen TV.
   In a regular browser (preview mode) everything is simulated. */
(function () {
  'use strict';

  var IS_TV = typeof window.tizen !== 'undefined' && !!window.tizen.application;

  // Known app IDs, tried in order. If none is installed, we match by app name instead.
  var APPS = {
    youtube: {
      name: 'YouTube',
      ids: ['111299001912', '9Ur5IzDKqV.TizenYouTube'],
      match: function (n) { return /^youtube$/i.test(n) || (/^youtube\b/i.test(n) && !/\b(tv|kids|music|studio)\b/i.test(n)); }
    },
    youtubetv: {
      name: 'YouTube TV',
      ids: ['3201707014489', 'PvWgqxV3Xa.YouTubeTV'],
      match: function (n) { return /^youtube\s*tv\b/i.test(n); }
    },
    jellyfin: {
      name: 'Jellyfin',
      ids: ['AprZAARz4r.Jellyfin', '3201907018807'],
      match: function (n) { return /jellyfin/i.test(n); }
    }
  };

  var installed = null;   // [{id, name}] from getAppsInfo, or null if unavailable
  var resolved = {};      // key -> app id we found installed
  var hdmiActive = 0;
  var hooks = { toast: function () {}, onHdmiChange: function () {} };

  function scanApps(done) {
    if (!IS_TV) { done && done(); return; }
    try {
      tizen.application.getAppsInfo(function (list) {
        installed = list.map(function (a) { return { id: a.id, name: a.name || '' }; });
        Object.keys(APPS).forEach(function (key) {
          var app = APPS[key], found = null;
          for (var i = 0; i < app.ids.length && !found; i++) {
            for (var j = 0; j < installed.length; j++) {
              if (installed[j].id === app.ids[i]) { found = installed[j].id; break; }
            }
          }
          if (!found) {
            for (var k = 0; k < installed.length; k++) {
              if (app.match(installed[k].name)) { found = installed[k].id; break; }
            }
          }
          if (found) resolved[key] = found; else delete resolved[key];
        });
        done && done();
      }, function () { installed = null; done && done(); });
    } catch (e) { installed = null; done && done(); }
  }

  function launchApp(key) {
    var app = APPS[key];
    if (!app) return;
    if (!IS_TV) { hooks.toast('Preview: would open ' + app.name); return; }

    // Try the resolved ID first, then every known ID (getAppsInfo can be incomplete).
    var tryIds = [];
    if (resolved[key]) tryIds.push(resolved[key]);
    app.ids.forEach(function (id) { if (tryIds.indexOf(id) < 0) tryIds.push(id); });

    (function next(i) {
      if (i >= tryIds.length) {
        hooks.toast(app.name + " isn't installed on this TV (or couldn't be opened).");
        return;
      }
      try {
        tizen.application.launch(tryIds[i], function () {}, function () { next(i + 1); });
      } catch (e) { next(i + 1); }
    })(0);
  }

  /* ---------- HDMI ---------- */

  function getSources(cb) {
    try {
      tizen.systeminfo.getPropertyValue('VIDEOSOURCE', function (vs) {
        cb((vs.connected || []).map(function (s) { s._on = true; return s; })
          .concat((vs.disconnected || []).map(function (s) { s._on = false; return s; })));
      }, function () { cb(null); });
    } catch (e) { cb(null); }
  }

  function openHdmi(n) {
    if (!IS_TV) { setHdmi(n); return; }
    if (!tizen.tvwindow) { hooks.toast('This TV does not allow apps to switch inputs. Use the Source button.'); return; }
    getSources(function (list) {
      var src = list && list.filter(function (s) { return s.type === 'HDMI' && s.number === n; })[0];
      if (!src) { hooks.toast('HDMI ' + n + ' was not found on this TV.'); return; }
      var fail = function (e) { hooks.toast('Could not switch to HDMI ' + n + (e && e.message ? ' (' + e.message + ')' : '')); };
      try {
        tizen.tvwindow.setSource(src, function () {
          tizen.tvwindow.show(function () { setHdmi(n); }, fail, ['0', '0', '100%', '100%'], 'MAIN');
        }, fail, 'MAIN');
      } catch (e) { fail(e); }
    });
  }

  function closeHdmi() {
    if (!hdmiActive) return;
    if (IS_TV && tizen.tvwindow) {
      try { tizen.tvwindow.hide(function () {}, function () {}, 'MAIN'); } catch (e) { /* ignore */ }
    }
    setHdmi(0);
  }

  function setHdmi(n) {
    hdmiActive = n;
    hooks.onHdmiChange(n);
  }

  function refreshHdmiStatus() {
    if (!IS_TV) return;
    getSources(function (list) {
      if (!list) return;
      for (var n = 1; n <= 4; n++) {
        var el = document.querySelector('[data-status="' + n + '"]');
        if (!el) continue;
        var s = list.filter(function (x) { return x.type === 'HDMI' && x.number === n; })[0];
        el.textContent = s ? (s._on ? 'Connected' : '') : '';
        el.className = 'status' + (s && s._on ? ' on' : '');
      }
    });
  }

  function diagnostics(cb) {
    var out = ['Mode: ' + (IS_TV ? 'TV' : 'browser preview'), ''];
    Object.keys(APPS).forEach(function (k) {
      out.push(APPS[k].name + ' → ' + (resolved[k] || 'not found (will try ' + APPS[k].ids.join(', ') + ')'));
    });
    out.push('Browser: ' + navigator.userAgent);
    if (!IS_TV) return cb(out.join('\n'));
    try { out.push('Tizen version: ' + tizen.systeminfo.getCapability('http://tizen.org/feature/platform.version')); } catch (e) { /* ignore */ }
    try { out.push('Screen: ' + tizen.systeminfo.getCapability('http://tizen.org/feature/screen.width') + '×' + tizen.systeminfo.getCapability('http://tizen.org/feature/screen.height')); } catch (e) { /* ignore */ }
    getSources(function (list) {
      out.push('', 'Video sources: ' + (list ? list.map(function (s) {
        return s.type + ' ' + s.number + (s._on ? ' (connected)' : '');
      }).join(', ') : 'unavailable'));
      out.push('TV window API: ' + (tizen.tvwindow ? 'available' : 'not available'));
      out.push('', 'Installed apps (name — id):');
      (installed || []).slice().sort(function (a, b) { return a.name.localeCompare(b.name); })
        .forEach(function (a) { out.push('  ' + a.name + ' — ' + a.id); });
      cb(out.join('\n'));
    });
  }

  window.YingLauncher = {
    IS_TV: IS_TV,
    init: function (h) {
      hooks = h;
      scanApps();
      refreshHdmiStatus();
    },
    rescan: function () { scanApps(); refreshHdmiStatus(); },
    launchApp: launchApp,
    openHdmi: openHdmi,
    closeHdmi: closeHdmi,
    hdmiActive: function () { return hdmiActive; },
    diagnostics: diagnostics
  };
})();
