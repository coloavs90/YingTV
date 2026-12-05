/* Google Photos albums as slideshow scenes. An album shared by link has a public web page;
   this reads the photo addresses out of it (there's no official way to read a shared album
   any more), keeps the list on the TV, and shows the photos full screen, one every
   15 seconds with a cross-fade. scenes.js runs it like any other scene. */
(function () {
  'use strict';

  var S = window.YingSettings;
  var CACHE_PREFIX = 'yingtv.album.';
  var STALE_MS = 6 * 60 * 60 * 1000;   // re-read an album's list at most every 6 hours
  var TIMEOUT_MS = 20000;
  var SLIDE_MS = 15000;                // how long each photo shows
  var MAX_PHOTOS = 1000;
  var FULL = '=w1920-h1080';           // Google scales the photo to fit inside this
  var THUMB = '=w480-h270';

  var reading = {}, errors = {}, listeners = [];

  function notify() {
    listeners.forEach(function (fn) { try { fn(); } catch (e) { /* keep going */ } });
  }

  function idOf(album) { return S.albumId(album.url); }

  function albumFor(id) {
    var list = S.get().albums;
    for (var i = 0; i < list.length; i++) if (idOf(list[i]) === id) return list[i];
    return null;
  }

  /* ---------- The cached photo list: { at, name, photos: [base address, ...] } ---------- */

  function cached(album) {
    try {
      var c = JSON.parse(localStorage.getItem(CACHE_PREFIX + idOf(album)) || 'null');
      return c && Array.isArray(c.photos) ? c : null;
    } catch (e) { return null; }
  }

  function store(album, data) {
    try { localStorage.setItem(CACHE_PREFIX + idOf(album), JSON.stringify(data)); } catch (e) { /* full: keep going */ }
  }

  // Forget the lists of albums that are no longer in Settings.
  S.onChange(function (cur, prev) {
    var keep = {};
    cur.albums.forEach(function (a) { keep[idOf(a)] = true; });
    (prev && prev.albums || []).forEach(function (a) {
      if (!keep[idOf(a)]) { try { localStorage.removeItem(CACHE_PREFIX + idOf(a)); } catch (e) { /* ignore */ } }
    });
  });

  // Drops the " · dates 📸" (always ending in the camera) Google adds to an album's name for other sites. Names saved before
  // YingTV read the plain title still have it.
  function cleanName(name) {
    return String(name || '').replace(/\s+·\s+[^·]*\ud83d\udcf8\s*$/, '').replace(/^\s+|\s+$/g, '');
  }

  function nameOf(album) {
    var c = cached(album);
    return (c && cleanName(c.name)) || 'Photo album';
  }

  // One line for Settings: how many photos were found, or why the album couldn't be read.
  function statusOf(album) {
    var id = idOf(album), c = cached(album);
    if (reading[id] && !c) return 'Reading the album…';
    if (errors[id]) return errors[id];
    if (c) return '✓ ' + countText(c);
    return '';
  }

  /* ---------- Reading the album's page ---------- */

  function decode(s) {
    return s.replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, '\'').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      .replace(/&#(\d+);/g, function (m, n) { return String.fromCharCode(+n); }).replace(/&amp;/g, '&');
  }

  // The album's data on the page: [_, [photo, ...], 'more' token, [album info ...], ...].
  // Each photo is [id, [address, width, height, ...], date taken, ...]; album info [21] is how
  // many photos the album has. The page lists only the first 300 (in the album's sort order).
  function pageData(html) {
    var m = /AF_initDataCallback\(\{key: 'ds:1'[\s\S]*?data:([\s\S]*?), sideChannel: \{\}\}\);<\/script>/.exec(html);
    if (!m) return null;
    try { var d = JSON.parse(m[1]); return Array.isArray(d) ? d : null; } catch (e) { return null; }
  }

  // Returns { name, photos, total } (total: how many the album has, or 0 if the page doesn't say).
  function parse(html) {
    var seen = {}, photos = [], total = 0, m, d = pageData(html);
    function add(u) {
      if (typeof u !== 'string' || !/^https:\/\/lh3\.googleusercontent\.com\/pw\//.test(u)) return;
      u = u.split('=')[0];
      if (!seen[u] && photos.length < MAX_PHOTOS) { seen[u] = true; photos.push(u); }
    }
    if (d && Array.isArray(d[1])) {
      d[1].forEach(function (it) { if (Array.isArray(it) && Array.isArray(it[1])) add(it[1][0]); });
      if (Array.isArray(d[3]) && typeof d[3][21] === 'number') total = d[3][21];
    }
    if (!photos.length) {   // in case Google changes the layout: look for the addresses themselves
      var strict = /\["(https:\/\/lh3\.googleusercontent\.com\/pw\/[A-Za-z0-9_\-\/]+)"\s*,\s*\d+\s*,\s*\d+/g;
      while ((m = strict.exec(html))) add(m[1]);
    }
    if (!photos.length) {
      var loose = /https:\/\/lh3\.googleusercontent\.com\/pw\/[A-Za-z0-9_\-\/]+/g;
      while ((m = loose.exec(html))) add(m[0]);
    }
    // The page's <title> is the album's name and " - Google Photos"; og:title adds the dates
    // and a camera ("Trip · Mar 5, 1989 – Dec 3, 2026 📸"), so it's only the fallback.
    var t = /<title>([^<]*)<\/title>/i.exec(html) || /<meta[^>]+property="og:title"[^>]+content="([^"]*)"/i.exec(html);
    var name = t ? cleanName(decode(t[1]).replace(/\s+[–—-]\s+Google Photos\s*$/, '')) : '';
    return { name: name.slice(0, 80), photos: photos, total: total > photos.length ? total : 0 };
  }

  function grouped(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

  // '64 photos', or '300 of 15,618 photos' when the album has more than the TV can read.
  function countText(data) {
    var n = data.photos.length;
    if (data.total > n) return grouped(n) + ' of ' + grouped(data.total) + ' photos';
    return grouped(n) + (n === 1 ? ' photo' : ' photos');
  }

  function onTv() { return typeof window.tizen !== 'undefined'; }

  var UNREADABLE = 'Couldn’t read this album. Check that it’s shared by link and the TV is online.';

  /* Getting the album's page. Google refuses requests a web page makes to it from another
     site (the browser marks them "Sec-Fetch-Site: cross-site", from Chromium 76 on, and a
     page can't remove that), which is every request an app makes. So on the TV the page is
     fetched by Tizen's download service, which isn't a browser, into the app's own temp
     folder, read, and deleted. The browser preview (and a TV without that service) falls
     back to an ordinary request, which works only where the browser doesn't add the mark. */

  function canDownload() {
    var t = window.tizen;
    return !!(t && t.download && t.DownloadRequest && t.filesystem);
  }

  // cb(error sentence or null, text). Tries each path with the newer file API (Tizen 5.0+),
  // then the older one.
  function readFile(paths, virtualPath, cb) {
    var fs = window.tizen.filesystem;
    if (fs.openFile) {
      for (var i = 0; i < paths.length; i++) {
        try {
          var fh = fs.openFile(paths[i], 'r'), text = fh.readString();
          fh.close();
          cb(null, text);
          return;
        } catch (e) { /* try the next way */ }
      }
    }
    try {
      fs.resolve(virtualPath, function (f) {
        f.readAsText(function (text) { cb(null, text); }, function () { cb(UNREADABLE); }, 'UTF-8');
      }, function () { cb(UNREADABLE); }, 'r');
    } catch (e) { cb(UNREADABLE); }
  }

  function removeFile(path, name) {
    var fs = window.tizen.filesystem;
    try { if (fs.deleteFile) { fs.deleteFile(path); return; } } catch (e) { /* try the older way */ }
    try {
      fs.resolve('wgt-private-tmp', function (dir) {
        try { dir.deleteFile(dir.fullPath + '/' + name, function () {}, function () {}); } catch (e) { /* leave it */ }
      }, function () {}, 'rw');
    } catch (e) { /* leave it: the system clears tmp */ }
  }

  function download(url, cb) {
    var name = 'yingtv-album-' + Date.now() + '.html', vpath = 'wgt-private-tmp/' + name, done = false, id = null, timer;
    function finish(err, text) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      cb(err, text);
    }
    timer = setTimeout(function () {
      try { if (id !== null) window.tizen.download.cancel(id); } catch (e) { /* ignore */ }
      finish('Google Photos took too long to answer. Try again in a minute.');
    }, TIMEOUT_MS);
    id = window.tizen.download.start(new window.tizen.DownloadRequest(url, 'wgt-private-tmp', name), {
      oncompleted: function (dlId, path) {
        readFile([vpath, path], vpath, function (err, text) {
          removeFile(vpath, name);
          finish(err, text);
        });
      },
      onfailed: function () { finish(UNREADABLE); },
      oncanceled: function () { finish(UNREADABLE); }
    });
  }

  function request(url, cb) {
    var xhr = new XMLHttpRequest(), done = false;
    function finish(err, text) { if (!done) { done = true; cb(err, text); } }
    try {
      xhr.open('GET', url, true);
      xhr.timeout = TIMEOUT_MS;
      xhr.onload = function () {
        if (xhr.status === 404) finish('Google Photos didn’t find this album. Copy the link again.');
        else if (xhr.status !== 200) finish(onTv() ? UNREADABLE : 'The browser preview can’t read Google Photos. Albums play on the TV.');
        else finish(null, xhr.responseText || '');
      };
      xhr.onerror = function () {
        finish(onTv() ? UNREADABLE : 'The browser preview can’t read Google Photos. Albums play on the TV.');
      };
      xhr.ontimeout = function () { finish('Google Photos took too long to answer. Try again in a minute.'); };
      xhr.send();
    } catch (e) {
      finish(UNREADABLE);
    }
  }

  function getPage(url, cb) {
    if (canDownload()) {
      try { download(url, cb); return; } catch (e) { /* no download privilege: try a request */ }
    }
    request(url, cb);
  }

  // cb(error sentence or null, { at, name, photos }).
  function read(album, cb) {
    var id = idOf(album);
    reading[id] = true;
    getPage(album.url, function (err, html) {
      var data = null;
      if (!err) {
        var p = parse(html || '');
        if (p.photos.length) data = { at: Date.now(), name: p.name, photos: p.photos, total: p.total };
        else err = 'No photos found. In Google Photos, check the album is shared by link.';
      }
      delete reading[id];
      if (err) errors[id] = err; else delete errors[id];
      if (data) store(album, data);
      notify();
      if (cb) cb(err, data);
    });
  }

  // Re-read the list if it's old (or missing), unless that's already happening.
  function refresh(album, cb) {
    var c = cached(album);
    if (reading[idOf(album)] || (c && Date.now() - c.at < STALE_MS)) { if (cb) cb(null, c); return; }
    read(album, cb);
  }

  /* ---------- The slideshow ---------- */

  function div(cls, parent) {
    var e = document.createElement('div');
    e.className = cls;
    if (parent) parent.appendChild(e);
    return e;
  }

  function img(cls, parent) {
    var e = document.createElement('img');
    e.className = cls;
    e.alt = '';
    parent.appendChild(e);
    return e;
  }

  // A picture-frame drawing, for an album whose photos haven't been read yet.
  function placeholder(parent) {
    var ph = div('photo-ph', parent);
    ph.innerHTML = '<svg viewBox="0 0 120 96" aria-hidden="true"><rect x="4" y="4" width="112" height="88" rx="10" fill="none" stroke="#8fc3ff" stroke-width="6"/>' +
      '<circle cx="84" cy="30" r="10" fill="#f4c27a"/><path d="M10 84 L44 46 L64 66 L78 54 L110 84 Z" fill="#8fc3ff"/></svg>';
  }

  // Random order with no photo twice in a pass, and not starting with the photo just shown.
  function shuffled(n, last) {
    var a = [], i, j, t;
    for (i = 0; i < n; i++) a.push(i);
    for (i = n - 1; i > 0; i--) { j = Math.floor(Math.random() * (i + 1)); t = a[i]; a[i] = a[j]; a[j] = t; }
    if (n > 1 && a[0] === last) { t = a[0]; a[0] = a[n - 1]; a[n - 1] = t; }
    return a;
  }

  /* Fills root with the album's slideshow (or, with still, its first photo for the picker).
     addClock(el) adds the corner clock. Returns a function that stops the slideshow. */
  function build(root, still, album, addClock) {
    var box = div('scene-photos', root), data = cached(album);
    if (still) {
      if (data && data.photos.length) img('photo on', box).src = data.photos[0] + THUMB;
      else placeholder(box);
      return function () {};
    }

    var layers = [img('photo', box), img('photo', box)], front = 0;
    var msg = div('photo-msg', box);
    var order = [], pos = 0, last = -1, misses = 0, timer = null, alive = true;
    addClock(box);

    function say(text) { msg.textContent = text; }

    function nextIndex() {
      var n = data.photos.length;
      if (pos >= order.length) {
        if (album.shuffle) order = shuffled(n, last);
        else { order = []; for (var i = 0; i < n; i++) order.push(i); }
        pos = 0;
      }
      return order[pos++];
    }

    // Load the next photo into the hidden layer, then cross-fade to it.
    function advance() {
      timer = null;
      var back = layers[1 - front], i = nextIndex();
      if (i === undefined || i >= data.photos.length) { order = []; advance(); return; }   // the list got shorter
      back.onload = function () {
        if (!alive) return;
        misses = 0;
        last = i;
        back.className = 'photo on';
        layers[front].className = 'photo';
        front = 1 - front;
        say('');
        timer = setTimeout(advance, SLIDE_MS);
      };
      back.onerror = function () {   // skip a photo that won't load, but not forever
        if (!alive) return;
        if (++misses >= Math.min(data.photos.length, 10)) {
          say('The photos won’t load. Check the TV’s internet connection.');
          misses = 0;
          timer = setTimeout(advance, 60000);
        } else {
          timer = setTimeout(advance, 0);
        }
      };
      back.src = data.photos[i] + FULL;
    }

    function begin() {
      if (data && data.photos.length) {
        advance();
        refresh(album, function (err, d) { if (alive && d && d.photos.length) data = d; });   // next pass uses the new list
        return;
      }
      say('Reading the album…');
      read(album, function (err, d) {
        if (!alive) return;
        if (d && d.photos.length) { data = d; advance(); } else say(err || UNREADABLE);
      });
    }
    begin();

    return function stop() {
      alive = false;
      if (timer) clearTimeout(timer);
      layers.forEach(function (l) { l.onload = l.onerror = null; l.removeAttribute('src'); });
    };
  }

  window.YingPhotos = {
    albumFor: albumFor,
    idOf: idOf,
    nameOf: nameOf,
    statusOf: statusOf,
    countText: countText,
    read: read,
    refresh: refresh,
    parse: parse,
    build: build,
    onUpdate: function (fn) { listeners.push(fn); }
  };
})();
