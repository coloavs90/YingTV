// Weather alerts tests (no browser): node tools/test-alerts.js
// Runs app/js/alerts.js with a stand-in window, settings, storage and XMLHttpRequest.
// Add a case by pushing onto `cases` (test(name, async fn)).
'use strict';
const fs = require('fs');
const path = require('path');

const SRC = fs.readFileSync(path.resolve(__dirname, '../app/js/alerts.js'), 'utf8');
const cases = [];
const test = (name, fn) => cases.push({ name, fn });
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((what || 'value') + ': got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b)); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const NOW = Date.parse('2026-12-05T18:00:00Z');
const MIN = 60000, HOUR = 3600000;
const iso = (ms) => new Date(ms).toISOString();

// One NWS feature. o: event, severity, status, messageType, ends, expires, headline.
function feat(o) {
  return { id: o.id || ('urn:' + o.event + ':' + (o.ends || o.expires)), properties: {
    event: o.event, severity: o.severity || 'Moderate', status: o.status || 'Actual', messageType: o.messageType || 'Alert',
    headline: o.headline || (o.event + ' issued'), ends: o.ends || null, expires: o.expires || null } };
}
const coll = (features) => ({ type: 'FeatureCollection', features: features });

// A fresh module with a stand-in world. routes: (url) -> { status, body } or 'error'.
function world(opts) {
  opts = opts || {};
  const log = [];
  const store = {};
  const settings = { alerts: opts.alerts !== false, cities: opts.cities || [
    { name: 'Austin, TX', lat: 30.26716, lon: -97.74306 },
    { name: 'Denver, CO', lat: 39.7392, lon: -104.9903 }
  ] };
  const listeners = [];
  const window = {
    YingSettings: { get: () => settings, onChange: (fn) => listeners.push(fn) },
    YingWeather: { cityKey: (c) => c.lat.toFixed(3) + ',' + c.lon.toFixed(3) }
  };
  function XHR() { this.headers = {}; }
  XHR.prototype.open = function (m, u) { this.url = u; };
  XHR.prototype.setRequestHeader = function (k, v) { this.headers[k] = v; };
  XHR.prototype.send = function () {
    const self = this;
    log.push({ url: this.url, headers: this.headers });
    setTimeout(() => {
      const r = opts.routes ? opts.routes(self.url) : { status: 200, body: coll([]) };
      if (r === 'error') return self.onerror && self.onerror();
      self.status = r.status;
      self.responseText = typeof r.body === 'string' ? r.body : JSON.stringify(r.body);
      self.onload && self.onload();
    }, 0);
  };
  const localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
  if (opts.cache) store['yingtv.alerts.v1'] = JSON.stringify(opts.cache);
  new Function('window', 'localStorage', 'XMLHttpRequest', SRC)(window, localStorage, XHR);
  return { A: window.YingAlerts, log, settings, store, change: (fn) => { const prev = JSON.parse(JSON.stringify(settings)); fn(settings); listeners.forEach((l) => l(settings, prev)); } };
}

test('tierOf: by the last word of the event', async () => {
  const { A } = world();
  eq(A.tierOf('Tornado Warning'), 'warning');
  eq(A.tierOf('Flash Flood Watch'), 'watch');
  eq(A.tierOf('Heat Advisory'), 'advisory');
  eq(A.tierOf('Special Weather Statement'), 'advisory');
  eq(A.tierOf(''), 'advisory');
});

test('parse: ranks warning above watch above advisory, then severity, then earlier end', async () => {
  const { A } = world();
  const r = A.parse(coll([
    feat({ event: 'Heat Advisory', severity: 'Minor', ends: iso(NOW + HOUR) }),
    feat({ event: 'Flash Flood Watch', severity: 'Severe', ends: iso(NOW + HOUR) }),
    feat({ event: 'Severe Thunderstorm Warning', severity: 'Severe', ends: iso(NOW + 3 * HOUR) }),
    feat({ event: 'Tornado Warning', severity: 'Extreme', ends: iso(NOW + 2 * HOUR) }),
    feat({ event: 'Flood Warning', severity: 'Severe', ends: iso(NOW + HOUR) })
  ]), NOW);
  eq(r.map((a) => a.event), ['Tornado Warning', 'Flood Warning', 'Severe Thunderstorm Warning', 'Flash Flood Watch', 'Heat Advisory']);
  eq(r[0].tier, 'warning'); eq(r[0].severity, 4); eq(r[0].ends, NOW + 2 * HOUR);
});

test('parse: drops Cancel, non-Actual, expired; keeps a feature with no end; falls back to expires', async () => {
  const { A } = world();
  const r = A.parse(coll([
    feat({ event: 'Tornado Warning', messageType: 'Cancel', ends: iso(NOW + HOUR) }),
    feat({ event: 'Flood Warning', status: 'Test', ends: iso(NOW + HOUR) }),
    feat({ event: 'Heat Advisory', ends: iso(NOW - MIN) }),
    feat({ event: 'Wind Advisory', ends: iso(NOW) }),
    feat({ event: 'Dense Fog Advisory' }),
    feat({ event: 'Winter Storm Watch', expires: iso(NOW + HOUR) })
  ]), NOW);
  eq(r.map((a) => a.event).sort(), ['Dense Fog Advisory', 'Winter Storm Watch']);
  eq(r.filter((a) => a.event === 'Dense Fog Advisory')[0].ends, null);
  eq(r.filter((a) => a.event === 'Winter Storm Watch')[0].ends, NOW + HOUR);
});

test('parse: "until" is the NWS end time only; expires is just when the alert stops being shown', async () => {
  const { A } = world();
  const r = A.parse(coll([
    feat({ event: 'Flood Warning', expires: iso(NOW + HOUR) }),
    feat({ event: 'Tornado Warning', ends: iso(NOW + 2 * HOUR), expires: iso(NOW + HOUR) })]), NOW);
  const f = (e) => r.filter((a) => a.event === e)[0];
  eq(f('Flood Warning').until, null); eq(f('Flood Warning').ends, NOW + HOUR);
  eq(f('Tornado Warning').until, NOW + 2 * HOUR); eq(f('Tornado Warning').ends, NOW + 2 * HOUR);
});

test('parse: an Update replaces the message it references; the same event ending together counts once', async () => {
  const { A } = world();
  const orig = feat({ id: 'https://api.weather.gov/alerts/urn:oid:1', event: 'Winter Storm Warning', ends: iso(NOW + HOUR) });
  const upd = feat({ id: 'https://api.weather.gov/alerts/urn:oid:2', event: 'Winter Storm Warning', ends: iso(NOW + 2 * HOUR) });
  upd.properties.references = [{ '@id': 'https://api.weather.gov/alerts/urn:oid:1', identifier: 'urn:oid:1' }];
  eq(A.parse(coll([orig, upd]), NOW).map((a) => a.ends), [NOW + 2 * HOUR]);
  const twin = feat({ id: 'x:1', event: 'Heat Advisory', ends: iso(NOW + HOUR) }), twin2 = feat({ id: 'x:2', event: 'Heat Advisory', ends: iso(NOW + HOUR) });
  eq(A.parse(coll([twin, twin2]), NOW).length, 1);
  const refsByIdentifier = feat({ id: 'y:2', event: 'Flood Watch', ends: iso(NOW + 2 * HOUR) });
  refsByIdentifier.properties.references = [{ identifier: 'y:1' }];
  eq(A.parse(coll([feat({ id: 'y:1', event: 'Flood Watch', ends: iso(NOW + HOUR) }), refsByIdentifier]), NOW).length, 1);
});

test('parse: malformed input returns []', async () => {
  const { A } = world();
  eq(A.parse('garbage', NOW), []);
  eq(A.parse({}, NOW), []);
  eq(A.parse(null, NOW), []);
  eq(A.parse({ features: [null, {}, { properties: null }, { properties: { event: 7 } }] }, NOW), []);
});

test('refresh: one request per city, 4-decimal point, Accept header', async () => {
  const w = world();
  w.A.init();
  await sleep(20);
  eq(w.log.length, 2);
  eq(w.log[0].url, 'https://api.weather.gov/alerts/active?point=30.2672,-97.7431');
  eq(w.log[1].url, 'https://api.weather.gov/alerts/active?point=39.7392,-104.9903');
  eq(w.log[0].headers.Accept, 'application/geo+json');
});

test('refresh: alerts off -> nothing is requested, forCity is empty', async () => {
  const w = world({ alerts: false });
  w.A.init();
  await sleep(20);
  eq(w.log.length, 0);
  eq(w.A.forCity(w.settings.cities[0], NOW), []);
});

test('refresh: one city failing leaves the other; a 404 means none for that city', async () => {
  const w = world({ routes: (u) => /30\.2672/.test(u) ? 'error' : { status: 404, body: { title: 'Unexpected Problem' } } });
  const austin = w.settings.cities[0], denver = w.settings.cities[1];
  w.A.init();
  await sleep(20);
  eq(w.A.forCity(denver, Date.now()), []);
  eq(w.A.forCity(austin, Date.now()), []);   // Austin failed: nothing threw
});

test('stale: every city has to have been checked: one failing city makes alerts stale while another succeeds', async () => {
  const w = world({ routes: (u) => /30\.2672/.test(u) ? 'error' : { status: 200, body: coll([]) } });
  w.A.init();
  await sleep(20);
  eq(w.A.lastOk(), 0);                       // Austin has never been checked
  eq(w.A.stale(Date.now() + 19 * MIN), false);
  eq(w.A.stale(Date.now() + 21 * MIN), true);
});

test('stale: all cities answering (a 404 counts as an answer) keeps it fresh and gives the oldest check time', async () => {
  const w = world({ routes: (u) => /30\.2672/.test(u) ? { status: 404, body: {} } : { status: 200, body: coll([]) } });
  w.A.init();
  await sleep(20);
  const ok = w.A.lastOk();
  if (!ok) throw new Error('no check recorded');
  eq(w.A.stale(ok + 19 * MIN), false);
  eq(w.A.stale(ok + 21 * MIN), true);
});

test('refresh: a 400 is a failure, not "no alerts"', async () => {
  const w = world({ routes: () => ({ status: 400, body: { title: 'Bad Request' } }) });
  w.A.init();
  await sleep(20);
  eq(w.A.lastOk(), 0);
  eq(w.A.stale(Date.now() + 21 * MIN), true);
});

test('cache: a cache saved before per-city times counts as checked at its saved time', async () => {
  const now = Date.now();
  const w = world({ cache: { ts: now - 5 * MIN, byCity: { '30.267,-97.743': [], '39.739,-104.990': [] } }, routes: () => 'error' });
  w.A.init();
  await sleep(20);
  eq(w.A.lastOk(), now - 5 * MIN);
});

test('init: cached alerts reach listeners at once, before any request answers', async () => {
  const now = Date.now();
  const cache = { ts: now, okAt: { '30.267,-97.743': now, '39.739,-104.990': now }, byCity: { '30.267,-97.743': [{ id: 'a', event: 'Flood Warning', tier: 'warning', severity: 3, headline: 'h', ends: now + HOUR, until: now + HOUR }] } };
  const w = world({ cache });
  let seen = null;
  w.A.onUpdate(() => { seen = w.A.forCity(w.settings.cities[0], now).length; });
  w.A.init();
  eq(seen, 1);   // synchronously, with the XHR stand-in not yet answered
});

test('refresh: a failed city keeps its previous alerts', async () => {
  const now = Date.now();
  const cache = { ts: now - 10 * MIN, byCity: { '30.267,-97.743': [{ id: 'a', event: 'Tornado Warning', tier: 'warning', severity: 4, headline: 'h', ends: now + HOUR }] } };
  const w = world({ cache, routes: (u) => /30\.2672/.test(u) ? 'error' : { status: 200, body: coll([]) } });
  w.A.init();
  await sleep(20);
  eq(w.A.forCity(w.settings.cities[0], now).map((a) => a.event), ['Tornado Warning']);
});

test('cache: expired alerts are not shown after a restart', async () => {
  const now = Date.now();
  const cache = { ts: now - 10 * MIN, byCity: { '30.267,-97.743': [
    { id: 'a', event: 'Tornado Warning', tier: 'warning', severity: 4, headline: 'h', ends: now - MIN },
    { id: 'b', event: 'Heat Advisory', tier: 'advisory', severity: 2, headline: 'h', ends: now + HOUR }] } };
  const w = world({ cache, routes: () => 'error' });
  w.A.init();
  await sleep(20);
  eq(w.A.forCity(w.settings.cities[0], now).map((a) => a.event), ['Heat Advisory']);
  eq(w.A.forCity(w.settings.cities[0], now + 2 * HOUR), []);
});

test('forCity: an alert leaves at its end time with no network', async () => {
  const now = Date.now();
  const cache = { ts: now, byCity: { '30.267,-97.743': [{ id: 'a', event: 'Flood Warning', tier: 'warning', severity: 3, headline: 'h', ends: now + 5 * MIN }] } };
  const w = world({ cache, routes: () => 'error' });
  w.A.init();
  await sleep(20);
  eq(w.A.forCity(w.settings.cities[0], now + 4 * MIN).length, 1);
  eq(w.A.forCity(w.settings.cities[0], now + 5 * MIN).length, 0);
});

test('topWarning: highest severity, ties to the earlier city, counts the rest', async () => {
  const now = Date.now();
  const w3 = (sev, tier, ev) => ({ id: ev, event: ev, tier: tier, severity: sev, headline: 'h', ends: now + HOUR });
  const cache = { ts: now, byCity: {
    '30.267,-97.743': [w3(3, 'warning', 'Flood Warning'), w3(2, 'advisory', 'Heat Advisory')],
    '39.739,-104.990': [w3(4, 'warning', 'Tornado Warning'), w3(3, 'warning', 'Severe Thunderstorm Warning')] } };
  const w = world({ cache, routes: () => 'error' });
  w.A.init();
  await sleep(20);
  const t = w.A.topWarning(w.settings.cities, now);
  eq(t.alert.event, 'Tornado Warning'); eq(t.city.name, 'Denver, CO'); eq(t.more, 2);
  eq(world({ cache, alerts: false, routes: () => 'error' }).A.topWarning(w.settings.cities, now), null);
  const none = world({ routes: () => 'error' });
  none.A.init();
  eq(none.A.topWarning(none.settings.cities, now), null);
});

test('stale: more than 20 minutes after the last good check (one city)', async () => {
  const w = world();
  w.A.init();
  await sleep(20);
  const ok = w.A.lastOk();
  if (!ok) throw new Error('no check recorded');
  eq(w.A.stale(ok + 19 * MIN), false);
  eq(w.A.stale(ok + 21 * MIN), true);
});

test('stale: never checked counts from start-up', async () => {
  const w = world({ routes: () => 'error' });
  w.A.init();
  await sleep(20);
  eq(w.A.lastOk(), 0);
  eq(w.A.stale(Date.now() + 19 * MIN), false);
  eq(w.A.stale(Date.now() + 21 * MIN), true);
});

test('settings: turning alerts off stops requests and hides alerts; on fetches again', async () => {
  const now = Date.now();
  const cache = { ts: now, byCity: { '30.267,-97.743': [{ id: 'a', event: 'Flood Warning', tier: 'warning', severity: 3, headline: 'h', ends: now + HOUR }] } };
  const w = world({ cache });
  let updates = 0;
  w.A.onUpdate(() => { updates++; });
  w.A.init();
  await sleep(20);
  const n = w.log.length;
  w.change((s) => { s.alerts = false; });
  eq(w.A.forCity(w.settings.cities[0], now), []);
  if (!updates) throw new Error('listeners were not told');
  await sleep(20);
  eq(w.log.length, n);
  w.change((s) => { s.alerts = true; });
  await sleep(20);
  if (w.log.length <= n) throw new Error('no request after turning alerts on');
});

(async () => {
  let failed = 0;
  for (const c of cases) {
    try { await c.fn(); console.log('PASS ' + c.name); } catch (e) { failed++; console.log('FAIL ' + c.name + ': ' + String(e.message).split('\n')[0]); }
  }
  process.exit(failed ? 1 : 0);
})();
