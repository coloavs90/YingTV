/* Calendars: reads every calendar in Settings (a pasted Google Calendar address, a Google
   holiday calendar, or a team's games from ESPN), keeps the last good copy of each on the TV,
   and lists what's coming up across all of them.

   ESPN's schedule data isn't an official, documented service: if it changes or stops, the
   team calendars just show their last known games and a note in Settings. */
(function () {
  'use strict';

  var S = window.YingSettings;
  var TIMEOUT_MS = 20000;
  var MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
  var EVERY = { ics: 15 * MIN, holiday: 6 * HOUR, espn: 6 * HOUR };
  var RETRY_MS = 5 * MIN;          // after a failed read
  var KEEP_BEFORE = DAY, KEEP_AFTER = 30 * DAY;
  var GAME_MS = 3 * HOUR;          // how long a game is shown as on (longer while ESPN says it's still going)
  var LIVE_MS = 8 * HOUR;          // stop asking for a game's score this long after its start
  var CACHE_KEY = 'yingtv.calendar.cache.v1';
  // Card fills behind white text (each at least 4.5:1 against white).
  var COLORS = ['#3a75c7', '#9c6a17', '#2d8354', '#b8466c', '#7450c0', '#bd5530', '#22808a', '#717b21'];
  var ESPN = 'https://site.api.espn.com/apis/site/v2/sports/';

  var cache = {};       // calendarKey -> { at, ok, name, items: [...], error }
  var busy = {};        // calendarKey -> true while a read is under way
  var liveBusy = {};    // calendarKey#gameId -> true while its score is being asked for
  var listeners = [];

  /* ---------- Small helpers ---------- */

  // "calendar.google.com/…/basic.ics": enough to recognize an address without showing the
  // secret part on screen.
  function shortUrl(url) {
    var m = /^https:\/\/([^\/]+)\/(?:.*\/)?([^\/?#]*)/.exec(url || '');
    if (!m) return url || '';
    return m[1] + (m[2] ? '/…/' + m[2] : '');
  }

  function holidayUrl(id) {
    return 'https://calendar.google.com/calendar/ical/' + encodeURIComponent(id + '#holiday@group.v.calendar.google.com') + '/public/basic.ics';
  }

  // cb(error sentence or null, response text).
  function get(url, cb) {
    var xhr = new XMLHttpRequest(), done = false;
    function finish(err, text) { if (!done) { done = true; cb(err, text); } }
    try {
      xhr.open('GET', url, true);
      xhr.timeout = TIMEOUT_MS;
      xhr.onload = function () {
        if (xhr.status === 404 || xhr.status === 403 || xhr.status === 401) finish("Google didn't recognize this address. Copy it again from Google Calendar.", '');
        else if (xhr.status !== 200) finish('The calendar server answered with an error (' + xhr.status + '). Trying again soon.', '');
        else finish(null, xhr.responseText || '');
      };
      xhr.onerror = function () { finish("Couldn't reach the calendar. Check the TV's internet connection.", ''); };
      xhr.ontimeout = function () { finish('The calendar took too long to answer. Trying again soon.', ''); };
      xhr.send();
    } catch (e) {
      finish("Couldn't read that address.", '');
    }
  }

  function loadCache() {
    try { cache = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}') || {}; } catch (e) { cache = {}; }
  }

  function saveCache() {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(cache)); } catch (e) { /* full: keep going */ }
  }

  function notify() {
    listeners.forEach(function (fn) { try { fn(); } catch (e) { /* keep going */ } });
  }

  /* ---------- Reading each kind ---------- */

  function readIcs(url, cb) {
    get(url, function (err, text) {
      if (err) return cb(err);
      if (!/BEGIN:VCALENDAR/.test(text)) return cb("That address isn't a calendar. Use the one labeled \u201cSecret address in iCal format\u201d.");
      var now = Date.now(), res;
      try {
        var cal = window.YingICal.parse(text);
        res = {
          name: cal.name,
          items: window.YingICal.expand(cal, now - KEEP_BEFORE, now + KEEP_AFTER).map(function (o) {
            return { start: o.start, end: o.end, allDay: o.allDay, title: o.title };
          })
        };
      } catch (e) {
        return cb("This calendar couldn't be read. Trying again later.");
      }
      cb(null, res);
    });
  }

  // ESPN dates look like "2026-12-07T02:00Z".
  function espnTime(s) {
    return Date.parse(/T\d\d:\d\dZ$/.test(s) ? s.replace('Z', ':00Z') : s);
  }

  // One ESPN schedule event -> an item. A game without a set time ("TBD") keeps its date as
  // ESPN means it (US Eastern) and shows on that day.
  // A score as ESPN gives it: "88" on the scoreboard, { displayValue: "88" } in a schedule.
  function scoreOf(t) {
    var v = t && t.score;
    if (v && typeof v === 'object') v = v.displayValue;
    return v === undefined || v === null ? '' : String(v);
  }

  function espnItem(ev) {
    var c = (ev.competitions || [])[0] || {}, home = '', away = '', hs = '', as = '', tv = [];
    (c.competitors || []).forEach(function (t) {
      var n = (t.team && (t.team.shortDisplayName || t.team.displayName)) || '';
      if (t.homeAway === 'home') { home = n; hs = scoreOf(t); } else { away = n; as = scoreOf(t); }
    });
    var st = (c.status && c.status.type) || (ev.status && ev.status.type) || {};
    (c.broadcasts || []).forEach(function (b) {
      var n = (b.media && b.media.shortName) || (b.names && b.names[0]) || '';
      if (n && tv.indexOf(n) < 0) tv.push(n);
    });
    var at = espnTime(ev.date);
    if (isNaN(at) || !home || !away) return null;
    var item = { id: String(ev.id), start: at, end: at + GAME_MS, allDay: false, title: away + ' at ' + home, tv: tv.join(', '),
      away: away, home: home, state: st.state || 'pre', detail: st.shortDetail || '', as: as, hs: hs };
    if (ev.timeValid === false) {
      // ESPN stores it at midnight Eastern: 05:00Z in winter, 04:00Z in summer. Four hours
      // back lands on that date either way.
      var east = new Date(at - 4 * HOUR);
      item.start = new Date(east.getUTCFullYear(), east.getUTCMonth(), east.getUTCDate()).getTime();
      item.end = item.start + DAY;
      item.tbd = true;
    }
    return item;
  }

  function readEspn(c, cb) {
    var base = ESPN + c.sport + '/' + c.league + '/teams/' + c.team + '/schedule?seasontype=';
    var regular = null, post = [], left = 2, firstErr = null;
    function part(err, text, isPost) {
      var list = null;
      if (!err) { try { list = JSON.parse(text).events || []; } catch (e) { err = "ESPN's schedule couldn't be read. Trying again later."; } }
      if (isPost) post = list || []; else { regular = list; firstErr = err; }
      if (--left) return;
      if (!regular) return cb(firstErr || "ESPN's schedule couldn't be read. Trying again later.");
      var seen = {}, now = Date.now(), items = [];
      regular.concat(post).forEach(function (ev) {
        var it = ev && espnItem(ev);
        if (!it || seen[it.id] || it.end < now - KEEP_BEFORE || it.start > now + KEEP_AFTER) return;
        seen[it.id] = true;
        items.push(it);
      });
      cb(null, { name: c.name, items: items });
    }
    get(base + '2', function (err, text) { part(err, text, false); });
    get(base + '3', function (err, text) { part(err, text, true); });
  }

  /* ---------- Scores while a game is on ---------- */

  function readSummary(text) {
    try {
      var comp = JSON.parse(text).header.competitions[0], st = comp.status.type, out = { state: st.state, detail: st.shortDetail || '', as: '', hs: '' };
      comp.competitors.forEach(function (t) { if (t.homeAway === 'home') out.hs = scoreOf(t); else out.as = scoreOf(t); });
      return out.state ? out : null;
    } catch (e) { return null; }
  }

  // Asks ESPN for the score of each of your games that has started and isn't over yet (once
  // a minute at most, and only while YingTV is on screen).
  function live() {
    if (document.hidden) return;
    var now = Date.now();
    S.get().calendars.forEach(function (c) {
      var key = S.calendarKey(c), e = cache[key];
      if (c.kind !== 'espn' || !e) return;
      e.items.forEach(function (it) {
        var id = key + '#' + it.id;
        if (it.tbd || it.state === 'post' || it.start > now || now >= it.start + LIVE_MS || liveBusy[id]) return;
        liveBusy[id] = true;
        get(ESPN + c.sport + '/' + c.league + '/summary?event=' + encodeURIComponent(it.id), function (err, text) {
          delete liveBusy[id];
          var sc = !err && readSummary(text), cur = cache[key];
          if (!sc || !cur) return;
          cur.items.forEach(function (x) {
            if (x.id !== it.id) return;
            if (sc.state === 'post' && x.state !== 'post') x.finAt = Date.now();   // keeps the final up until the midnight after
            x.state = sc.state; x.detail = sc.detail; x.as = sc.as; x.hs = sc.hs;
          });
          saveCache();
          notify();
        });
      });
    });
  }

  function read(c, cb) {
    if (c.kind === 'espn') readEspn(c, cb);
    else readIcs(c.kind === 'holiday' ? holidayUrl(c.id) : c.url, cb);
  }

  /* ---------- Refreshing ---------- */

  function due(c, now) {
    var e = cache[S.calendarKey(c)];
    if (!e) return true;
    return now - e.at >= (e.ok ? EVERY[c.kind] : RETRY_MS);
  }

  // Reads every calendar that is due (all of them with force).
  function refresh(force) {
    var now = Date.now();
    S.get().calendars.forEach(function (c) {
      var key = S.calendarKey(c);
      if (busy[key] || (!force && !due(c, now))) return;
      busy[key] = true;
      read(c, function (err, res) {
        delete busy[key];
        if (!stillThere(key)) return;
        var prev = cache[key] || { items: [], name: '' };
        if (!err) keepFinals(prev.items, res.items);
        cache[key] = err
          ? { at: Date.now(), ok: false, name: prev.name, items: prev.items, error: err }
          : { at: Date.now(), ok: true, name: res.name || prev.name, items: res.items, error: '' };
        saveCache();
        notify();
        if (!err && c.kind === 'espn') live();
      });
    });
  }

  // A new schedule read keeps when each game's final was first seen.
  function keepFinals(old, items) {
    var fin = {};
    old.forEach(function (x) { if (x.finAt) fin[x.id] = x.finAt; });
    items.forEach(function (x) { if (fin[x.id] && x.state === 'post') x.finAt = fin[x.id]; });
  }

  function stillThere(key) {
    return S.get().calendars.some(function (c) { return S.calendarKey(c) === key; });
  }

  // Forgets what removed calendars had read.
  function prune() {
    var keep = {}, changed = false;
    S.get().calendars.forEach(function (c) { keep[S.calendarKey(c)] = true; });
    Object.keys(cache).forEach(function (k) { if (!keep[k]) { delete cache[k]; changed = true; } });
    if (changed) saveCache();
    return changed;
  }

  /* ---------- What the screens use ---------- */

  function colorOf(i) { return COLORS[i % COLORS.length]; }

  function nextMidnight(ms) { var d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime(); }

  // A game still going stays on screen; a finished one keeps its final score until midnight.
  function shownUntil(it) {
    if (it.state === 'in') return Math.min(it.start + LIVE_MS, Math.max(it.end, Date.now() + MIN));
    if (it.state === 'post' && it.hs) return Math.max(it.end, nextMidnight(it.finAt || it.start));
    return it.end;
  }

  // Every event from every calendar that overlaps [from, to), in time order (all-day first
  // within a day), each with its calendar's color.
  function upcoming(from, to) {
    var out = [];
    S.get().calendars.forEach(function (c, i) {
      var e = cache[S.calendarKey(c)];
      if (!e) return;
      e.items.forEach(function (it) {
        var end = shownUntil(it);
        if (it.start < to && (end > from || it.start >= from)) {
          out.push({ start: it.start, end: end, allDay: !!it.allDay, title: it.title, tbd: !!it.tbd, tv: it.tv || '', color: colorOf(i), cal: c,
            state: it.state || '', detail: it.detail || '', away: it.away || '', home: it.home || '', as: it.as || '', hs: it.hs || '' });
        }
      });
    });
    out.sort(function (a, b) {
      return a.start - b.start || (b.allDay || b.tbd ? 1 : 0) - (a.allDay || a.tbd ? 1 : 0) || (a.title < b.title ? -1 : 1);
    });
    return out;
  }

  // A line for Settings about one calendar: reading, what was read, or why not.
  function status(c) {
    var key = S.calendarKey(c), e = cache[key];
    if (busy[key] && !e) return 'Reading\u2026';
    if (!e) return '';
    if (!e.ok) return e.error;
    var n = e.items.length;
    if (c.kind === 'espn') return '\u2713 ' + (n ? n + (n === 1 ? ' game' : ' games') + ' in the next month' : 'No games in the next month');
    return '\u2713 Read' + (e.name ? ' \u201c' + e.name + '\u201d' : '') + ', ' + (n ? n + (n === 1 ? ' event' : ' events') + ' in the next month' : 'nothing in the next month');
  }

  // The name a calendar reported, for one added without a name of its own.
  function nameOf(c) {
    var e = cache[S.calendarKey(c)];
    return c.name || (e && e.name) || (c.kind === 'ics' ? shortUrl(c.url) : '');
  }

  /* cb(error, { events, name }): reads an address once, for checking it before it's saved. */
  function check(url, cb) {
    readIcs(url, function (err, res) { cb(err, res ? { events: res.items.length, name: res.name } : null); });
  }

  loadCache();
  prune();
  S.onChange(function () { if (prune()) notify(); refresh(false); notify(); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { refresh(false); live(); } });
  setInterval(function () { refresh(false); live(); }, MIN);
  setTimeout(function () { refresh(false); }, 0);

  window.YingCalendar = {
    COLORS: COLORS,
    check: check,
    shortUrl: shortUrl,
    holidayUrl: holidayUrl,
    refresh: refresh,
    upcoming: upcoming,
    status: status,
    nameOf: nameOf,
    colorOf: colorOf,
    onUpdate: function (fn) { listeners.push(fn); }
  };
})();
