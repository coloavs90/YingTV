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

  // Drawn icons for other well-known apps, matched by the name the TV reports. Used instead of
  // the TV's own icon file, which many TVs don't let other apps read (that shows a plain letter).
  var KNOWN_ICONS = [
    [/netflix/i, '<svg viewBox="0 0 120 104"><rect x="34" y="8" width="16" height="88" fill="#b1060f"/><rect x="70" y="8" width="16" height="88" fill="#b1060f"/><path d="M34 8 H50 L86 96 H70 Z" fill="#e50914"/></svg>'],
    [/\bplex\b/i, '<svg viewBox="0 0 120 104"><path d="M38 8 H64 L92 52 L64 96 H38 L66 52 Z" fill="#e5a00d"/></svg>'],
    [/spotify/i, '<svg viewBox="0 0 104 104"><circle cx="52" cy="52" r="48" fill="#1ed760"/><g fill="none" stroke="#121212" stroke-linecap="round"><path d="M25 38 Q54 27 82 42" stroke-width="9"/><path d="M29 56 Q54 47 77 59" stroke-width="8"/><path d="M33 72 Q52 65 70 75" stroke-width="7"/></g></svg>'],
    [/prime video|amazon/i, '<svg viewBox="0 0 120 90"><rect width="120" height="90" rx="18" fill="#00a8e1"/><path d="M50 18 L76 34 L50 50 Z" fill="#fff"/><path d="M32 62 Q60 78 88 62" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/><path d="M80 56 L89 61 L83 69" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>'],
    [/disney/i, '<svg viewBox="0 0 120 104"><path d="M12 72 Q56 0 110 50" fill="none" stroke="#6ad0ff" stroke-width="6" stroke-linecap="round"/><rect x="54" y="46" width="12" height="44" rx="3" fill="#fff"/><rect x="38" y="62" width="44" height="12" rx="3" fill="#fff"/></svg>'],
    [/^apple\s*tv/i, '<svg viewBox="0 0 120 90"><rect x="2" y="2" width="116" height="86" rx="18" fill="#000" stroke="#4a4a4a" stroke-width="3"/><text x="60" y="60" text-anchor="middle" font-family="sans-serif" font-weight="bold" font-size="44" fill="#fff">tv</text></svg>'],
    [/^(hbo\s*)?max$/i, '<svg viewBox="0 0 140 76"><rect width="140" height="76" rx="16" fill="#002be7"/><text x="70" y="52" text-anchor="middle" font-family="sans-serif" font-weight="bold" font-size="44" fill="#fff">max</text></svg>'],
    [/\bhulu\b/i, '<svg viewBox="0 0 140 76"><rect width="140" height="76" rx="16" fill="#1ce783"/><text x="70" y="52" text-anchor="middle" font-family="sans-serif" font-weight="bold" font-size="42" fill="#0b0c0f">hulu</text></svg>'],
    [/peacock/i, '<svg viewBox="0 0 120 104"><circle cx="12" cy="77" r="11" fill="#fcb900"/><circle cx="25" cy="55" r="11" fill="#ff7b00"/><circle cx="47" cy="42" r="11" fill="#ef1541"/><circle cx="73" cy="42" r="11" fill="#6e55dc"/><circle cx="95" cy="55" r="11" fill="#069de0"/><circle cx="108" cy="77" r="11" fill="#05ac3f"/></svg>'],
    [/paramount/i, '<svg viewBox="0 0 120 90"><rect width="120" height="90" rx="18" fill="#0064ff"/><path d="M22 68 L52 22 L82 68 Z" fill="#fff"/><rect x="90" y="30" width="6" height="22" fill="#fff"/><rect x="82" y="38" width="22" height="6" fill="#fff"/></svg>'],
    [/\btubi\b/i, '<svg viewBox="0 0 140 76"><rect width="140" height="76" rx="16" fill="#7408ff"/><text x="70" y="52" text-anchor="middle" font-family="sans-serif" font-weight="bold" font-size="42" fill="#ffff13">tubi</text></svg>'],
    [/twitch/i, '<svg viewBox="0 0 120 104"><path d="M28 8 H96 V60 L76 80 H60 L48 94 V80 H28 Z" fill="#9146ff"/><rect x="54" y="26" width="9" height="24" fill="#fff"/><rect x="74" y="26" width="9" height="24" fill="#fff"/></svg>'],
    [/crunchyroll/i, '<svg viewBox="0 0 104 104"><circle cx="52" cy="52" r="46" fill="#f47521"/><circle cx="60" cy="48" r="24" fill="#0d1420"/><circle cx="68" cy="42" r="10" fill="#f47521"/></svg>'],
    [/^emby/i, '<svg viewBox="0 0 104 104"><rect x="22" y="22" width="60" height="60" rx="8" fill="#52b54b" transform="rotate(45 52 52)"/><path d="M44 36 L68 52 L44 68 Z" fill="#fff"/></svg>'],
    [/moonlight/i, '<svg viewBox="0 0 120 104"><path d="M78 14 A44 44 0 1 0 78 90 A48 48 0 0 1 78 14 Z" fill="#b8c6ff"/><circle cx="96" cy="30" r="5" fill="#fff"/><circle cx="104" cy="56" r="3" fill="#fff"/></svg>'],
    [/steam/i, '<svg viewBox="0 0 104 104"><circle cx="52" cy="52" r="46" fill="#1b2838"/><path d="M34 66 L66 40" stroke="#fff" stroke-width="7"/><circle cx="68" cy="38" r="13" fill="none" stroke="#fff" stroke-width="6"/><circle cx="34" cy="66" r="9" fill="#fff"/></svg>'],
    [/xbox/i, '<svg viewBox="0 0 104 104"><circle cx="52" cy="52" r="46" fill="#107c10"/><path d="M30 28 L74 76 M74 28 L30 76" stroke="#fff" stroke-width="10" stroke-linecap="round"/></svg>'],
    [/tv\s*plus/i, '<svg viewBox="0 0 120 90"><rect width="120" height="90" rx="18" fill="#1428a0"/><text x="60" y="58" text-anchor="middle" font-family="sans-serif" font-weight="bold" font-size="36" fill="#fff">TV+</text></svg>'],
    [/^internet$|browser/i, '<svg viewBox="0 0 104 104"><g fill="none" stroke="#6ab0ff" stroke-width="6"><circle cx="52" cy="52" r="44"/><ellipse cx="52" cy="52" rx="18" ry="44"/><path d="M8 52 H96 M16 30 H88 M16 74 H88"/></g></svg>'],
    [/gallery/i, '<svg viewBox="0 0 120 96"><rect x="4" y="4" width="112" height="88" rx="14" fill="#2f7fa6"/><circle cx="84" cy="30" r="10" fill="#ffd36e"/><path d="M14 82 L46 40 L66 64 L78 52 L106 82 Z" fill="#fff"/></svg>']
  ];

  function knownIcon(name) {
    for (var i = 0; i < KNOWN_ICONS.length; i++) if (KNOWN_ICONS[i][0].test(name || '')) return KNOWN_ICONS[i][1];
    return '';
  }

  // Well-known apps, in the order "Add an app" lists them under Popular when they're installed.
  // Everything else on the TV (Samsung's own apps, utilities…) follows, A to Z.
  var POPULAR = [
    /^youtube$/i, /netflix/i, /prime video|amazon prime/i, /disney/i, /\bhulu\b/i, /^(hbo\s*)?max$/i,
    /^youtube\s*tv$/i, /^apple\s*tv/i, /peacock/i, /paramount/i, /\bplex\b/i, /jellyfin/i, /^emby/i,
    /spotify/i, /\btubi\b/i, /pluto/i, /samsung\s*tv\s*plus/i, /\bsling\b/i, /fubo/i, /philo/i, /espn/i,
    /discovery/i, /starz/i, /^mgm/i, /britbox/i, /\bpbs\b/i, /fandango|vudu/i, /crunchyroll/i, /twitch/i,
    /^youtube\s*kids/i, /pandora/i, /amazon\s*music/i, /apple\s*music/i, /dazn/i, /kanopy/i, /hoopla/i,
    /moonlight/i, /steam\s*link/i, /xbox/i, /geforce/i
  ];
  function popularRank(name) {
    for (var i = 0; i < POPULAR.length; i++) if (POPULAR[i].test(name || '')) return i;
    return -1;
  }

  // What "Add app" lists in the browser preview, so the picker can be tried without a TV.
  var PREVIEW_APPS = [
    ['YouTube', '111299001912'], ['YouTube TV', '3201707014489'], ['Jellyfin', 'AprZAARz4r.Jellyfin'],
    ['Netflix', 'preview.netflix'], ['Plex', 'preview.plex'], ['Spotify', 'preview.spotify'],
    ['Prime Video', 'preview.primevideo'], ['Disney+', 'preview.disneyplus'], ['Apple TV', 'preview.appletv'],
    ['Max', 'preview.max'], ['Hulu', 'preview.hulu'], ['Peacock', 'preview.peacock'],
    ['Samsung TV Plus', 'preview.tvplus'], ['Internet', 'preview.browser'], ['Gallery', 'preview.gallery'],
    ['Moonlight', 'preview.moonlight'], ['Paramount+', 'preview.paramount'], ['Tubi', 'preview.tubi'],
    ['Twitch', 'preview.twitch'], ['Crunchyroll', 'preview.crunchyroll'], ['Some Other App', 'preview.other'],
    ['e-Manual', 'preview.emanual'], ['SmartThings', 'preview.smartthings'], ['Samsung Health', 'preview.health'],
    ['Universal Guide', 'preview.guide'], ['Art Store', 'preview.art'], ['Pluto TV', 'preview.pluto']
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

  // Some TVs list one app under two IDs (e.g. YouTube's current and older package). Keep one
  // entry per built-in tile, the ID the tile itself launches, and one per name for the rest.
  function onePerApp(list) {
    var byKey = {}, out = [];
    list.forEach(function (a) {
      var k = a.builtin ? 'b:' + a.builtin : 'n:' + a.name.toLowerCase().replace(/\s+/g, ' ').trim();
      if (!(k in byKey)) { byKey[k] = out.length; out.push(a); }
      else if (a.builtin && a.id === resolved[a.builtin]) out[byKey[k]] = a;
    });
    return out;
  }

  /* Calls cb(apps, failed): every app the TV shows in its own app list, sorted by name. */
  function listApps(cb) {
    scanApps(function () {
      var me = IS_TV ? selfId() : '';
      var src = IS_TV ? (installed || []) : PREVIEW_APPS;
      var list = src.filter(function (a) { return a.show && a.name && a.id !== me; })
        .map(function (a) { return { id: a.id, name: a.name, icon: a.icon, builtin: builtinFor(a), popular: popularRank(a.name) }; })
        .sort(function (a, b) { return a.name.toLowerCase().localeCompare(b.name.toLowerCase()); });
      cb(onePerApp(list), IS_TV && installed === null);
    });
  }

  /* ---------- Tiles ---------- */

  var MAX_DEFAULT_TILES = 6;

  // The tiles a new TV starts with, from listApps' list: whichever built-ins are installed
  // (in APPS order), then the most popular other installed apps, 6 at most.
  function defaultTiles(apps) {
    var out = [];
    Object.keys(APPS).forEach(function (key) {
      if (apps.some(function (a) { return a.builtin === key; })) out.push({ key: key });
    });
    apps.filter(function (a) { return !a.builtin && a.popular >= 0; })
      .sort(function (a, b) { return a.popular - b.popular; })
      .forEach(function (a) { out.push({ id: a.id, name: a.name, icon: a.icon || '' }); });
    return out.slice(0, MAX_DEFAULT_TILES);
  }

  // Once per install, on a TV: replace the preview's tiles with the TV's own apps. If the list
  // can't be read, leave everything as it is; the next launch tries again.
  function fillDefaults() {
    var S = window.YingSettings;
    if (!IS_TV || S.get().tilesFilled) return;
    listApps(function (list, failed) {
      if (S.get().tilesFilled) return;
      // Save the unfilled flag, so the next launch tries again even once the weather cache
      // exists (settings.js load() takes a weather cache without saved settings as an old TV).
      if (failed) { S.change(function (s) { s.tilesFilled = false; }); return; }
      S.change(function (s) { s.tiles = defaultTiles(list); s.tilesFilled = true; });
    });
  }

  // A tile from settings -> { key, name, svg | img }, or null for an unknown built-in.
  function tileInfo(t) {
    if (t.key) return APPS[t.key] ? { key: t.key, name: APPS[t.key].name, svg: APPS[t.key].icon } : null;
    return { key: 'id:' + t.id, name: t.name, svg: knownIcon(t.name), img: t.icon };
  }

  function monogram(name) {
    var ch = (String(name).match(/[A-Za-z0-9]/) || ['?'])[0].toUpperCase(), sum = 0;
    for (var i = 0; i < name.length; i++) sum = (sum + name.charCodeAt(i) * (i + 1)) % 9973;
    return h('span', { class: 'mono', style: 'background-color:' + MONO_COLORS[sum % MONO_COLORS.length], text: ch });
  }

  // Icon element for a tile or picker entry: a drawn SVG, else the TV's own app icon, else a letter.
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

  // Reset all settings clears the flag: fill the tiles again from this TV's apps right away.
  window.YingSettings.onChange(function (now, prev) {
    if (prev.tilesFilled && !now.tilesFilled) fillDefaults();
  });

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
    init: function (hooks) { toast = hooks.toast; scanApps(fillDefaults); },
    defaultTiles: defaultTiles,
    rescan: function () { scanApps(); },
    listApps: listApps,
    tileInfo: tileInfo,
    iconEl: iconEl,
    launchTile: launchTile,
    diagnostics: diagnostics
  };
})();
