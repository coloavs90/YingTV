/* Weather alerts from the US National Weather Service (api.weather.gov, free, no key).
   One request per city. Parsing, ranking and expiry live here; weather.js draws the chips and
   main.js the ambient line. Alerts that have ended are never shown, even offline. Turned off in
   Settings, nothing is ever requested. */
(function () {
  'use strict';

  var REFRESH_MS = 5 * 60 * 1000;
  var STALE_MS = 20 * 60 * 1000;      // no good check for this long: the forecast screen says so
  var TIMEOUT_MS = 15000;
  var CACHE_KEY = 'yingtv.alerts.v1';
  var TIER_RANK = { warning: 3, watch: 2, advisory: 1 };
  var SEVERITY = { extreme: 4, severe: 3, moderate: 2, minor: 1 };

  var S = window.YingSettings;
  var byCity = {};              // cityKey -> Alert[] (as last read; filtered by time when asked)
  var okAt = {};                // cityKey -> when that city's alerts were last read successfully
  var startMs = Date.now(), lastAttempt = 0;
  var timer = null, requestId = 0, listeners = [];

  function enabled() { return S.get().alerts === true; }
  function cities() { return S.get().cities; }
  function keyOf(city) { return window.YingWeather.cityKey(city); }
  function sig(list) { return list.map(function (c) { return c.lat + ',' + c.lon; }).join('|'); }

  // "Tornado Warning" -> 'warning', "Flash Flood Watch" -> 'watch', anything else 'advisory'.
  function tierOf(event) {
    var m = /(\S+)\s*$/.exec(String(event || ''));
    var last = m ? m[1].toLowerCase() : '';
    return last === 'warning' ? 'warning' : last === 'watch' ? 'watch' : 'advisory';
  }

  function rank(a, b) {
    return (TIER_RANK[b.tier] - TIER_RANK[a.tier]) || (b.severity - a.severity) ||
      ((a.ends === null ? Infinity : a.ends) - (b.ends === null ? Infinity : b.ends)) || 0;
  }

  // NWS answer (GeoJSON) -> the alerts still in force at nowMs, most serious first. Never throws.
  function parse(json, nowMs) {
    var out = [];
    try {
      var features = json && json.features;
      if (!Array.isArray(features)) return out;
      // An Update names the message it replaces; both can be in the answer. Count only the newer.
      var replaced = {}, seen = {};
      features.forEach(function (f) {
        var refs = f && f.properties && f.properties.references;
        if (Array.isArray(refs)) refs.forEach(function (r) { if (r) { if (r['@id']) replaced[r['@id']] = true; if (r.identifier) replaced[r.identifier] = true; } });
      });
      features.forEach(function (f) {
        var p = f && f.properties;
        if (!p || typeof p.event !== 'string' || !p.event) return;
        if (p.status && p.status !== 'Actual') return;
        if (p.messageType === 'Cancel') return;
        if ((f.id && replaced[f.id]) || (p.id && replaced[p.id])) return;
        var until = Date.parse(p.ends);
        until = isFinite(until) ? until : null;
        var end = Date.parse(p.ends || p.expires);
        end = isFinite(end) ? end : null;
        if (end !== null && end <= nowMs) return;
        var twin = p.event + '|' + end;   // the same event ending together (overlapping zones) is one alert
        if (seen[twin]) return;
        seen[twin] = true;
        out.push({
          id: String(f.id || p.id || p.event + '|' + end),
          event: p.event,
          tier: tierOf(p.event),
          severity: SEVERITY[String(p.severity || '').toLowerCase()] || 0,
          headline: typeof p.headline === 'string' && p.headline ? p.headline : p.event,
          ends: end,       // when to stop showing it (the end, else the message's expiry)
          until: until     // when the NWS says it ends: the only time ever shown as "until"
        });
      });
      out.sort(rank);
    } catch (e) { return []; }
    return out;
  }

  function active(list, nowMs) {
    return (list || []).filter(function (a) { return a.ends === null || a.ends > nowMs; });
  }

  // The alerts in force for a city right now, most serious first.
  function forCity(city, nowMs) {
    if (!enabled() || !city) return [];
    return active(byCity[keyOf(city)], typeof nowMs === 'number' ? nowMs : Date.now());
  }

  // The most serious Warning across the cities: { alert, city, more } or null.
  function topWarning(list, nowMs) {
    var now = typeof nowMs === 'number' ? nowMs : Date.now(), best = null, count = 0;
    (list || []).forEach(function (city) {
      forCity(city, now).forEach(function (a) {
        if (a.tier !== 'warning') return;
        count++;
        if (!best || a.severity > best.alert.severity) best = { alert: a, city: city };
      });
    });
    return best ? { alert: best.alert, city: best.city, more: count - 1 } : null;
  }

  // When the least recently checked city was last read: 0 if any city has never been read.
  function lastOk() {
    var oldest = Infinity;
    cities().forEach(function (c) { oldest = Math.min(oldest, okAt[keyOf(c)] || 0); });
    return isFinite(oldest) ? oldest : 0;
  }

  // True when some city's alerts have not been read for 20 minutes (counting from start-up if never).
  function stale(nowMs) {
    if (!enabled() || !cities().length) return false;
    return (typeof nowMs === 'number' ? nowMs : Date.now()) - (lastOk() || startMs) > STALE_MS;
  }

  function notify() { listeners.forEach(function (fn) { try { fn(); } catch (e) { /* keep going */ } }); }

  function loadCache() {
    try {
      var c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
      if (c && c.byCity && typeof c.ts === 'number') {
        byCity = c.byCity;
        okAt = c.okAt && typeof c.okAt === 'object' ? c.okAt : {};
        Object.keys(byCity).forEach(function (k) { if (typeof okAt[k] !== 'number') okAt[k] = c.ts; });   // saved before per-city times
        return true;
      }
    } catch (e) { /* ignore */ }
    return false;
  }

  function saveCache() {
    var newest = 0;
    Object.keys(okAt).forEach(function (k) { newest = Math.max(newest, okAt[k]); });
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ ts: newest, okAt: okAt, byCity: byCity })); } catch (e) { /* ignore */ }
  }

  function schedule(ms) {
    clearTimeout(timer);
    timer = setTimeout(refresh, ms);
  }

  function url(city) {
    return 'https://api.weather.gov/alerts/active?point=' + city.lat.toFixed(4) + ',' + city.lon.toFixed(4);
  }

  function refresh() {
    clearTimeout(timer);
    var list = cities().slice();
    if (!enabled() || !list.length) return;
    var id = ++requestId, pending = list.length, anyOk = false, next = {}, okNow = {};
    lastAttempt = Date.now();
    list.forEach(function (c) { next[keyOf(c)] = byCity[keyOf(c)]; });   // a failed city keeps what it had

    function done() {
      if (--pending > 0 || id !== requestId) return;
      byCity = {};
      var nextOk = {};
      list.forEach(function (c) {
        var k = keyOf(c);
        if (next[k]) byCity[k] = next[k];
        if (okNow[k] || okAt[k]) nextOk[k] = okNow[k] || okAt[k];
      });
      okAt = nextOk;
      if (anyOk) saveCache();
      notify();
      schedule(REFRESH_MS);
    }

    list.forEach(function (c) {
      var xhr = new XMLHttpRequest(), finished = false;
      function end() { if (!finished) { finished = true; done(); } }
      xhr.open('GET', url(c), true);
      xhr.setRequestHeader('Accept', 'application/geo+json');
      xhr.timeout = TIMEOUT_MS;
      xhr.onload = function () {
        if (id !== requestId) return end();
        if (xhr.status === 200) {
          try { next[keyOf(c)] = parse(JSON.parse(xhr.responseText), Date.now()); okNow[keyOf(c)] = Date.now(); anyOk = true; } catch (e) { /* keep the old ones */ }
        } else if (xhr.status === 404) {
          next[keyOf(c)] = [];   // a place the NWS does not cover: no alerts, and that is an answer
          okNow[keyOf(c)] = Date.now();
          anyOk = true;
        }   // anything else (a 400 included) is a failure: the old alerts stay, and the check does not count
        end();
      };
      xhr.onerror = xhr.ontimeout = end;
      xhr.send();
    });
  }

  function refreshIfStale() {
    if (Date.now() - lastAttempt > REFRESH_MS) refresh();
  }

  function init() {
    if (loadCache()) notify();   // what was known before the TV went off: shown at once
    refresh();
    S.onChange(function (now, prev) {
      if (now.alerts !== prev.alerts || sig(now.cities) !== sig(prev.cities)) {
        if (enabled()) refresh(); else { clearTimeout(timer); requestId++; }
        notify();
      }
    });
  }

  window.YingAlerts = {
    parse: parse,
    tierOf: tierOf,
    forCity: forCity,
    topWarning: topWarning,
    lastOk: lastOk,
    stale: stale,
    refresh: refresh,
    refreshIfStale: refreshIfStale,
    onUpdate: function (fn) { listeners.push(fn); },
    init: init
  };
})();
