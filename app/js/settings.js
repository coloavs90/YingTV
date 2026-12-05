/* User settings, saved on the TV (localStorage). Everything here can be changed from the
   on-screen Settings screen; DEFAULTS is only what a fresh install starts with. */
(function () {
  'use strict';

  var DEFAULTS = {
    units: 'F',        // 'F' or 'C'
    clock: '12',       // '12' or '24'
    idleMinutes: 5,    // ambient mode after this many minutes without a button press; 0 = never
    ambientShows: 'clock', // what ambient mode shows: 'clock' or a scene id (scenes.js)
    sky: 'auto',       // 'auto' follows sunrise and sunset; 'night' keeps the starry night sky
    seasonal: true,    // winter snowcaps, holiday fireworks, the countdown to the next holiday
    // Up to three. The first city also sets sunrise and sunset for the sky.
    cities: [
      { name: 'Golden, CO', lat: 39.7555, lon: -105.2211 },
      { name: 'The Villages, FL', lat: 28.9342, lon: -81.9598 },
      { name: 'Cincinnati, OH', lat: 39.1031, lon: -84.5120 }
    ],
    // Left to right. { key } is a built-in tile (see APPS in launcher.js);
    // { id, name, icon } is any app picked from the TV with "Add app".
    tiles: [{ key: 'youtube' }, { key: 'youtubetv' }, { key: 'jellyfin' }],
    // What the calendar panel shows, in order (the order sets each one's color):
    //   { kind: 'ics', url, name }      a Google Calendar "secret address in iCal format" link,
    //                                   read-only access for anyone who has it, so it stays here
    //   { kind: 'holiday', id, name }   one of Google's holiday calendars, e.g. 'en.usa'
    //   { kind: 'espn', sport, league, team, name, short }   a team's games, from ESPN
    calendars: []
  };

  var MAX_CITIES = 3;
  var MAX_TILES = 12;
  var MAX_CALENDARS = 8;
  var MAX_PRIVATE_CALENDARS = 3;
  var IDLE_CHOICES = [0, 2, 5, 10, 15];
  var STORE_KEY = 'yingtv.settings.v1';

  var current, listeners = [];

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function pick(v, allowed, fallback) { return allowed.indexOf(v) >= 0 ? v : fallback; }
  function finite(n) { return typeof n === 'number' && isFinite(n); }

  // A calendar address as typed or pasted -> a clean https URL, or '' if it isn't one.
  // webcal:// (what some "subscribe" links use) is the same address over https.
  function calendarUrl(u) {
    u = String(u || '').replace(/^\s+|\s+$/g, '').replace(/^webcal:\/\//i, 'https://');
    return /^https:\/\/[^\s\/]+\.[^\s\/]+\/\S*$/i.test(u) && u.length <= 2048 ? u : '';
  }

  // One calendar as stored (or as saved by step 1: { url }) -> a clean entry, or null.
  function cleanCalendar(c) {
    if (!c || typeof c !== 'object') return null;
    var name = typeof c.name === 'string' ? c.name.slice(0, 80) : '';
    if (c.kind === 'holiday') return /^[a-z]{2}\.[a-z]+$/.test(c.id || '') ? { kind: 'holiday', id: c.id, name: name } : null;
    if (c.kind === 'espn') {
      if (!/^[a-z-]+$/.test(c.sport || '') || !/^[a-z0-9.-]+$/.test(c.league || '') || !/^\d+$/.test(String(c.team || ''))) return null;
      return { kind: 'espn', sport: c.sport, league: c.league, team: String(c.team), name: name || 'Team',
        short: typeof c.short === 'string' ? c.short.slice(0, 40) : '' };
    }
    var url = calendarUrl(c.url);
    return url ? { kind: 'ics', url: url, name: name } : null;
  }

  function calendarKey(c) {
    return c.kind === 'holiday' ? 'holiday:' + c.id : c.kind === 'espn' ? 'espn:' + c.sport + '/' + c.league + '/' + c.team : 'ics:' + c.url;
  }

  function tileKey(t) { return t.key ? t.key : 'id:' + t.id; }

  // Accepts anything (old or hand-edited data) and returns a complete, valid settings object.
  function clean(s) {
    var d = DEFAULTS;
    s = s && typeof s === 'object' ? s : {};
    var out = {
      units: pick(s.units, ['F', 'C'], d.units),
      clock: pick(s.clock, ['12', '24'], d.clock),
      idleMinutes: pick(s.idleMinutes, IDLE_CHOICES, d.idleMinutes),
      ambientShows: pick(s.ambientShows, ['clock', 'snow', 'fire', 'rain', 'aquarium', 'aurora'], d.ambientShows),
      sky: pick(s.sky, ['auto', 'night'], d.sky),
      seasonal: pick(s.seasonal, [true, false], d.seasonal)
    };

    out.cities = (Array.isArray(s.cities) ? s.cities : d.cities).filter(function (c) {
      return c && typeof c.name === 'string' && c.name && finite(c.lat) && finite(c.lon);
    }).slice(0, MAX_CITIES).map(function (c) {
      return { name: c.name, lat: c.lat, lon: c.lon };
    });

    var seen = {};
    out.tiles = (Array.isArray(s.tiles) ? s.tiles : d.tiles).filter(function (t) {
      if (!t || !((typeof t.key === 'string' && t.key) || (typeof t.id === 'string' && t.id))) return false;
      var k = tileKey(t);
      if (seen[k]) return false;
      seen[k] = true;
      return true;
    }).slice(0, MAX_TILES).map(function (t) {
      return t.key ? { key: t.key } : { id: t.id, name: String(t.name || t.id), icon: typeof t.icon === 'string' ? t.icon : '' };
    });
    var calSeen = {}, privateCount = 0;
    out.calendars = (Array.isArray(s.calendars) ? s.calendars : []).map(cleanCalendar).filter(function (c) {
      if (!c || calSeen[calendarKey(c)]) return false;
      if (c.kind === 'ics' && privateCount >= MAX_PRIVATE_CALENDARS) return false;
      calSeen[calendarKey(c)] = true;
      if (c.kind === 'ics') privateCount++;
      return true;
    }).slice(0, MAX_CALENDARS);
    return out;
  }

  function load() {
    var saved = null;
    try { saved = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch (e) { /* ignore */ }
    current = clean(saved || DEFAULTS);
  }

  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(current)); } catch (e) { /* ignore */ }
  }

  function notify(prev) {
    listeners.forEach(function (fn) { try { fn(current, prev); } catch (e) { /* keep going */ } });
  }

  /* Change settings: change(function (s) { s.units = 'C'; }). Saves and tells every listener. */
  function change(fn) {
    var prev = current, next = clone(current);
    fn(next);
    current = clean(next);
    save();
    notify(prev);
  }

  function reset() {
    var prev = current;
    current = clean(DEFAULTS);
    save();
    notify(prev);
  }

  /* ---------- Formatting that depends on settings ---------- */
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  // { main: '3:57', suffix: 'PM' } or { main: '15:57', suffix: '' }
  function clockParts(h, m) {
    if (current.clock === '24') return { main: pad(h) + ':' + pad(m), suffix: '' };
    return { main: ((h % 12) || 12) + ':' + pad(m), suffix: h < 12 ? 'AM' : 'PM' };
  }

  function timeText(h, m) {
    var p = clockParts(h, m);
    return p.main + (p.suffix ? ' ' + p.suffix : '');
  }

  // Weather is always fetched in Celsius; this converts for display.
  function temp(c) { return Math.round(current.units === 'F' ? c * 9 / 5 + 32 : c); }

  load();

  window.YingSettings = {
    MAX_CITIES: MAX_CITIES,
    MAX_TILES: MAX_TILES,
    MAX_CALENDARS: MAX_CALENDARS,
    MAX_PRIVATE_CALENDARS: MAX_PRIVATE_CALENDARS,
    calendarKey: calendarKey,
    calendarUrl: calendarUrl,
    IDLE_CHOICES: IDLE_CHOICES,
    get: function () { return current; },
    change: change,
    reset: reset,
    onChange: function (fn) { listeners.push(fn); },
    tileKey: tileKey,
    clockParts: clockParts,
    timeText: timeText,
    dateTimeText: function (d) { return timeText(d.getHours(), d.getMinutes()); },
    temp: temp,
    unit: function () { return '°' + current.units; }
  };
})();
