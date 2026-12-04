/* Launching apps on a Samsung Tizen TV, and listing what's installed for "Add app".
   In a regular browser (preview mode) everything is simulated. */
(function () {
  'use strict';

  var IS_TV = typeof window.tizen !== 'undefined' && !!window.tizen.application;
  var h = window.YingNav.h;

  // Built-in tiles: known app IDs (tried in order), a name matcher used when none of those IDs
  // is installed, and a drawn icon. Any other app can be added from the TV with "Add app".
  var APPS = {
    youtube: {
      name: 'YouTube',
      ids: ['111299001912', '9Ur5IzDKqV.TizenYouTube'],
      match: function (n) { return /^youtube$/i.test(n) || (/^youtube\b/i.test(n) && !/\b(tv|kids|music|studio)\b/i.test(n)); },
      icon: '<svg viewBox="0 0 120 84"><rect x="0" y="0" width="120" height="84" rx="22" fill="#ff1f3d"/><path d="M48 24 L82 42 L48 60 Z" fill="#fff"/></svg>'
    },
    youtubetv: {
      name: 'YouTube TV',
      ids: ['3201707014489', 'PvWgqxV3Xa.YouTubeTV'],
      match: function (n) { return /^youtube\s*tv\b/i.test(n); },
      icon: '<svg viewBox="0 0 120 96"><rect x="4" y="4" width="112" height="70" rx="14" fill="none" stroke="#ff1f3d" stroke-width="8"/><path d="M50 24 L76 39 L50 54 Z" fill="#ff1f3d"/><path d="M40 90 H80" stroke="#ff1f3d" stroke-width="8" stroke-linecap="round"/></svg>'
    },
    jellyfin: {
      name: 'Jellyfin',
      ids: ['AprZAARz4r.Jellyfin'],
      match: function (n) { return /jellyfin/i.test(n); },
      icon: '<svg viewBox="0 0 120 104"><defs><linearGradient id="jf" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#aa5cc3"/><stop offset="1" stop-color="#00a4dc"/></linearGradient></defs><path d="M60 4 C66 4 70 8 74 15 L114 86 C118 94 114 100 104 100 H16 C6 100 2 94 6 86 L46 15 C50 8 54 4 60 4 Z" fill="url(#jf)"/><path d="M60 42 C63 42 64 44 66 47 L80 73 C82 77 80 79 76 79 H44 C40 79 38 77 40 73 L54 47 C56 44 57 42 60 42 Z" fill="#0d1420"/></svg>'
    }
  };

  // What "Add app" lists in the browser preview, so the picker can be tried without a TV.
  var PREVIEW_APPS = [
    ['YouTube', '111299001912'], ['YouTube TV', '3201707014489'], ['Jellyfin', 'AprZAARz4r.Jellyfin'],
    ['Netflix', 'preview.netflix'], ['Plex', 'preview.plex'], ['Spotify', 'preview.spotify'],
    ['Prime Video', 'preview.primevideo'], ['Disney+', 'preview.disneyplus'], ['Apple TV', 'preview.appletv'],
    ['Max', 'preview.max'], ['Hulu', 'preview.hulu'], ['Peacock', 'preview.peacock'],
    ['Samsung TV Plus', 'preview.tvplus'], ['Internet', 'preview.browser'], ['Gallery', 'preview.gallery']
  ].map(function (a) { return { id: a[1], name: a[0], icon: '', show: true }; });

  var MONO_COLORS = ['#3d6fb6', '#7a4fb0', '#2f8f7a', '#b5543c', '#a3427a', '#4a7d2f', '#b07d2a', '#2f7fa6'];

  var installed = null;   // [{id, name, icon, show}] from getAppsInfo, or null if unavailable
  var resolved = {};      // built-in key -> app id we found installed
  var toast = function () {};

  function selfId() {
    try { return tizen.application.getCurrentApplication().appInfo.id; } catch (e) { return ''; }
  }

  function scanApps(done) {
    if (!IS_TV) { if (done) done(); return; }
    try {
      tizen.application.getAppsInfo(function (list) {
        installed = list.map(function (a) {
          return { id: a.id, name: a.name || '', icon: a.iconPath || '', show: a.show !== false };
        });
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
        if (done) done();
      }, function () { installed = null; if (done) done(); });
    } catch (e) { installed = null; if (done) done(); }
  }

  // Which built-in tile (if any) an installed app is, so it keeps its drawn icon.
  function builtinFor(app) {
    var keys = Object.keys(APPS);
    for (var i = 0; i < keys.length; i++) {
      if (APPS[keys[i]].ids.indexOf(app.id) >= 0 || resolved[keys[i]] === app.id) return keys[i];
    }
    for (var j = 0; j < keys.length; j++) if (APPS[keys[j]].match(app.name)) return keys[j];
    return null;
  }

  /* Calls cb(apps, failed): every app the TV shows in its own app list, sorted by name. */
  function listApps(cb) {
    scanApps(function () {
      var me = IS_TV ? selfId() : '';
      var src = IS_TV ? (installed || []) : PREVIEW_APPS;
      var list = src.filter(function (a) { return a.show && a.name && a.id !== me; })
        .map(function (a) { return { id: a.id, name: a.name, icon: a.icon, builtin: builtinFor(a) }; })
        .sort(function (a, b) { return a.name.toLowerCase().localeCompare(b.name.toLowerCase()); });
      cb(list, IS_TV && installed === null);
    });
  }

  /* ---------- Tiles ---------- */

  // A tile from settings -> { key, name, svg | img }, or null for an unknown built-in.
  function tileInfo(t) {
    if (t.key) return APPS[t.key] ? { key: t.key, name: APPS[t.key].name, svg: APPS[t.key].icon } : null;
    return { key: 'id:' + t.id, name: t.name, img: t.icon };
  }

  function monogram(name) {
    var ch = (String(name).match(/[A-Za-z0-9]/) || ['?'])[0].toUpperCase(), sum = 0;
    for (var i = 0; i < name.length; i++) sum = (sum + name.charCodeAt(i) * (i + 1)) % 9973;
    return h('span', { class: 'mono', style: 'background-color:' + MONO_COLORS[sum % MONO_COLORS.length], text: ch });
  }

  // Icon element for a tile or picker entry: drawn SVG, the TV's own app icon, or a letter.
  function iconEl(info) {
    var wrap = h('span', { class: 'icon' });
    if (info.svg) { wrap.innerHTML = info.svg; return wrap; }
    if (info.img) {
      var img = h('img', { alt: '', src: info.img.charAt(0) === '/' ? 'file://' + info.img : info.img });
      img.onerror = function () { if (img.parentNode) img.parentNode.replaceChild(monogram(info.name), img); };
      wrap.appendChild(img);
    } else {
      wrap.appendChild(monogram(info.name));
    }
    return wrap;
  }

  /* ---------- Launching ---------- */

  function launchBuiltin(key) {
    var app = APPS[key];
    if (!app) return;
    if (!IS_TV) { toast('Preview: would open ' + app.name); return; }

    // Try the resolved ID first, then every known ID (getAppsInfo can be incomplete).
    var tryIds = [];
    if (resolved[key]) tryIds.push(resolved[key]);
    app.ids.forEach(function (id) { if (tryIds.indexOf(id) < 0) tryIds.push(id); });

    (function next(i) {
      if (i >= tryIds.length) {
        toast(app.name + " isn't installed on this TV (or couldn't be opened).");
        return;
      }
      try {
        tizen.application.launch(tryIds[i], function () {}, function () { next(i + 1); });
      } catch (e) { next(i + 1); }
    })(0);
  }

  function launchTile(t) {
    if (t.key) { launchBuiltin(t.key); return; }
    if (!IS_TV) { toast('Preview: would open ' + t.name); return; }
    var fail = function () { toast(t.name + " couldn't be opened. It may have been removed from this TV."); };
    try { tizen.application.launch(t.id, function () {}, fail); } catch (e) { fail(); }
  }

  /* ---------- Diagnostics (Up x5 on the top row) ---------- */

  function diagnostics(tiles, cb) {
    var out = ['Mode: ' + (IS_TV ? 'TV' : 'browser preview'), '', 'Home screen tiles:'];
    tiles.forEach(function (t) {
      if (t.key && APPS[t.key]) {
        out.push('  ' + APPS[t.key].name + ' → ' + (resolved[t.key] || 'not found (will try ' + APPS[t.key].ids.join(', ') + ')'));
      } else if (!t.key) {
        out.push('  ' + t.name + ' → ' + t.id);
      }
    });
    out.push('', 'Browser: ' + navigator.userAgent);
    if (!IS_TV) return cb(out.join('\n'));
    try { out.push('Tizen version: ' + tizen.systeminfo.getCapability('http://tizen.org/feature/platform.version')); } catch (e) { /* ignore */ }
    try { out.push('Screen: ' + tizen.systeminfo.getCapability('http://tizen.org/feature/screen.width') + '×' + tizen.systeminfo.getCapability('http://tizen.org/feature/screen.height')); } catch (e) { /* ignore */ }
    out.push('', 'Installed apps (name — id):');
    (installed || []).slice().sort(function (a, b) { return a.name.localeCompare(b.name); })
      .forEach(function (a) { out.push('  ' + a.name + ' — ' + a.id); });
    cb(out.join('\n'));
  }

  window.YingLauncher = {
    IS_TV: IS_TV,
    init: function (hooks) { toast = hooks.toast; scanApps(); },
    rescan: function () { scanApps(); },
    listApps: listApps,
    tileInfo: tileInfo,
    iconEl: iconEl,
    launchTile: launchTile,
    diagnostics: diagnostics
  };
})();
