/* Upcoming rocket launches from US launch sites, from The Space Devs' Launch Library 2
   (free, no key; about 15 requests an hour per address without one). Asked only while the
   Night sky scene is showing, at most once every few hours; the last good list is kept so the
   scene has something to show at once, and offline. */
(function () {
  'use strict';

  var CACHE_KEY = 'yingtv.launches.v1';
  var FRESH_MS = 3 * 60 * 60 * 1000;     // ask again after this long
  var RETRY_MS = 15 * 60 * 1000;         // after a failure, not sooner than this
  var TIMEOUT_MS = 20000;
  var HOUR = 3600000;
  var KEEP_AFTER_MS = 6 * HOUR;          // a launch stays listed this long after liftoff ("Launched")

  // Launch Library location ids for the US sites, with the short names the scene shows.
  var SITES = {
    11: 'Vandenberg, CA', 12: 'Cape Canaveral, FL', 21: 'Wallops Island, VA',
    25: 'Kodiak, AK', 27: 'Kennedy Space Center, FL', 143: 'Starbase, TX'
  };
  var URL = 'https://ll.thespacedevs.com/2.3.0/launches/upcoming/?mode=normal&limit=10&location__ids=' + Object.keys(SITES).join(',');

  // How exact the date is: anything vaguer than a month (a quarter, a half, a year) is left out.
  var PRECISION = { SEC: 'time', MIN: 'time', HR: 'hour', DAY: 'day', W: 'week', M: 'month' };
  var STATUS = {
    Go: 'Go for launch', TBC: 'Date to be confirmed', TBD: 'Date not set', Hold: 'On hold',
    'In Flight': 'In flight now', Success: 'Launched', Failure: 'Launch failed', 'Partial Failure': 'Partly failed'
  };

  var list = [], fetchedAt = 0, lastAttempt = 0, pending = null, listeners = [];

  function str(x) { return typeof x === 'string' ? x : ''; }

  function siteName(loc) {
    if (!loc) return '';
    if (SITES[loc.id]) return SITES[loc.id];
    return str(loc.name).replace(/, USA$/, '').replace(/ (SFS|SFB|AFB)\b/, '');
  }

  /* Launch Library JSON -> [{ id, mission, rocket, provider, site, lat, lon, net (ms), precision,
     status (shown words), done (true once it flew) }], soonest first. Launches more than
     KEEP_AFTER_MS past, and those with only a vague date, are left out. */
  function parse(json, nowMs) {
    var out = [];
    ((json && json.results) || []).forEach(function (r) {
      if (!r || typeof r !== 'object') return;
      var net = Date.parse(r.net), prec = PRECISION[r.net_precision && r.net_precision.abbrev] || (r.net_precision ? null : 'time');
      if (!isFinite(net) || !prec) return;
      var abbrev = str(r.status && r.status.abbrev), done = /Success|Failure/.test(abbrev);
      if (net < nowMs - KEEP_AFTER_MS) return;
      var pad = r.pad || {}, parts = str(r.name).split(' | ');
      var rocket = str(r.rocket && r.rocket.configuration && r.rocket.configuration.name) || parts[0];
      var mission = str(r.mission && r.mission.name) || parts[1] || parts[0];
      out.push({
        id: str(r.id), mission: mission, rocket: rocket,
        provider: str(r.launch_service_provider && r.launch_service_provider.name),
        site: siteName(pad.location),
        lat: typeof pad.latitude === 'number' ? pad.latitude : parseFloat(pad.latitude),
        lon: typeof pad.longitude === 'number' ? pad.longitude : parseFloat(pad.longitude),
        net: net, precision: prec,
        status: STATUS[abbrev] || str(r.status && r.status.name), done: done
      });
    });
    out.sort(function (a, b) { return a.net - b.net; });
    return out;
  }

  function notify() { listeners.forEach(function (fn) { try { fn(); } catch (e) { /* keep going */ } }); }

  function loadCache() {
    try {
      var c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
      if (c && Array.isArray(c.list) && typeof c.ts === 'number') { list = c.list; fetchedAt = c.ts; }
    } catch (e) { /* ignore */ }
  }

  function saveCache() {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ ts: fetchedAt, list: list })); } catch (e) { /* ignore */ }
  }

  function fetchNow() {
    if (pending) return;
    lastAttempt = Date.now();
    var xhr = new XMLHttpRequest();
    pending = xhr;
    function end() { if (pending === xhr) pending = null; }
    xhr.open('GET', URL, true);
    xhr.timeout = TIMEOUT_MS;
    xhr.onload = function () {
      end();
      if (xhr.status !== 200) return;   // 429 (too many requests) included: keep what we have
      try {
        list = parse(JSON.parse(xhr.responseText), Date.now());
        fetchedAt = Date.now();
        saveCache();
        notify();
      } catch (e) { /* keep the old list */ }
    };
    xhr.onerror = xhr.ontimeout = end;
    xhr.send();
  }

  // Fetch if the list is old and the last try was not just now. The scene calls this when it starts.
  function ensure() {
    var now = Date.now();
    if (now - fetchedAt > FRESH_MS && now - lastAttempt > RETRY_MS) fetchNow();
  }

  // The launches still to show at nowMs (a launch drops off KEEP_AFTER_MS after liftoff).
  function upcoming(nowMs) {
    var now = typeof nowMs === 'number' ? nowMs : Date.now();
    return list.filter(function (l) { return l.net >= now - KEEP_AFTER_MS; });
  }

  loadCache();

  window.YingLaunches = {
    URL: URL,
    parse: parse,
    ensure: ensure,
    upcoming: upcoming,
    fetchedAt: function () { return fetchedAt; },
    onUpdate: function (fn) { listeners.push(fn); return function () { listeners = listeners.filter(function (f) { return f !== fn; }); }; }
  };
})();
