// Night sky tests (no browser): node tools/test-sky.js
// Runs app/js/sky.js and app/js/launches.js with a stand-in window, storage and XMLHttpRequest.
// Times are read in Denver's time zone, like a TV set up for Golden, CO.
// Add a case by pushing onto `cases` (test(name, fn)).
'use strict';
process.env.TZ = 'America/Denver';
const fs = require('fs');
const path = require('path');

const read = (f) => fs.readFileSync(path.resolve(__dirname, f), 'utf8');
const SKY = read('../app/js/sky.js'), LAUNCHES = read('../app/js/launches.js');
const FIXTURE = read('fixtures/launches-upcoming.json');
const cases = [];
const test = (name, fn) => cases.push({ name, fn });
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((what || 'value') + ': got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b)); };
const near = (a, b, tol, what) => { if (!(Math.abs(a - b) <= tol)) throw new Error((what || 'value') + ': got ' + a + ', want ' + b + ' ±' + tol); };
const MIN = 60000, HOUR = 3600000;
const GOLDEN = [39.7555, -105.2211];
const tt = (h, m) => ((h % 12) || 12) + ':' + (m < 10 ? '0' : '') + m + (h < 12 ? ' AM' : ' PM');
const clock = (ms) => { const d = new Date(ms); return tt(d.getHours(), d.getMinutes()); };

function sky() { const w = {}; new Function('window', SKY)(w); return w.YingSky; }

/* ---------- Planet positions ---------- */

// Altitude and azimuth from Golden, CO, worked out with astronomy-engine (a full-precision library).
const REFERENCE = [
  ['2026-12-13T03:00:00Z', 'sun', -38.2, 270.23], ['2026-12-13T03:00:00Z', 'mercury', -46.36, 279.75],
  ['2026-12-13T03:00:00Z', 'venus', -59, 333.98], ['2026-12-13T03:00:00Z', 'mars', -24.89, 47.22],
  ['2026-12-13T03:00:00Z', 'jupiter', -18.23, 53.91], ['2026-12-13T03:00:00Z', 'saturn', 49.21, 200.64],
  ['2027-06-21T04:00:00Z', 'sun', -13.81, 317.5], ['2027-06-21T04:00:00Z', 'mercury', -14.8, 312.6],
  ['2027-06-21T04:00:00Z', 'venus', -21.98, 329.69], ['2027-06-21T04:00:00Z', 'mars', 29.86, 251.2],
  ['2027-06-21T04:00:00Z', 'jupiter', 18.52, 273.82], ['2027-06-21T04:00:00Z', 'saturn', -39.3, 24.74],
  ['2030-02-01T12:00:00Z', 'sun', -24.94, 91.87], ['2030-02-01T12:00:00Z', 'mercury', -10.55, 110.17],
  ['2030-02-01T12:00:00Z', 'venus', 1.81, 113.48], ['2030-02-01T12:00:00Z', 'mars', -39.39, 64.93],
  ['2030-02-01T12:00:00Z', 'jupiter', 27.09, 151.4], ['2030-02-01T12:00:00Z', 'saturn', -32.03, 337.2]
];

test('positions match a full-precision library to half a degree', () => {
  const S = sky();
  REFERENCE.forEach(([iso, body, alt, az]) => {
    const p = S.altAz(body, Date.parse(iso), GOLDEN[0], GOLDEN[1]);
    near(p.alt, alt, 0.5, iso + ' ' + body + ' altitude');
    const daz = Math.abs(((p.az - az) + 540) % 360 - 180) * Math.cos(alt * Math.PI / 180);
    near(daz, 0, 0.5, iso + ' ' + body + ' azimuth');
  });
});

test('directions and heights in words', () => {
  const S = sky();
  eq([0, 44, 46, 90, 180, 225, 292, 338, 359].map(S.direction),
    ['north', 'northeast', 'northeast', 'east', 'south', 'southwest', 'west', 'north', 'north'], 'directions');
  eq([5, 19.9, 20, 49, 50, 85].map(S.height), ['low', 'low', 'halfway up', 'halfway up', 'high', 'high'], 'heights');
});

/* ---------- Tonight ---------- */

test('Dec 12, 2026 in Golden: dark hours and four planets', () => {
  const S = sky(), now = new Date(2026, 11, 12, 19, 30).getTime(), n = S.tonight(now, GOLDEN[0], GOLDEN[1]);
  eq(clock(n.darkStart), '5:06 PM', 'dark from');
  eq(clock(n.darkEnd), '6:43 AM', 'dark to');
  eq(n.planets.map((p) => p.name), ['Venus', 'Jupiter', 'Mars', 'Saturn'], 'planets, brightest first');
  const by = {}; n.planets.forEach((p) => { by[p.id] = p; });
  // astronomy-engine: Jupiter rises 9:42 PM, Mars 10:25 PM, Venus 3:27 AM; Saturn sets 1:11 AM
  near(by.jupiter.rise, new Date(2026, 11, 12, 21, 42).getTime(), 3 * MIN, 'Jupiter rise');
  near(by.mars.rise, new Date(2026, 11, 12, 22, 25).getTime(), 3 * MIN, 'Mars rise');
  near(by.venus.rise, new Date(2026, 11, 13, 3, 27).getTime(), 3 * MIN, 'Venus rise');
  near(by.saturn.set, new Date(2026, 11, 13, 1, 11).getTime(), 3 * MIN, 'Saturn set');
  eq(!!by.saturn.now, true, 'Saturn is up now');
  eq(!!by.jupiter.now, false, 'Jupiter has not risen yet');
  eq(S.when(by.saturn, n, tt), 'After dark in the southeast · sets 1:11 AM', 'Saturn line');
  eq(S.when(by.jupiter, n, tt), 'Rises 9:42 PM in the east · up the rest of the night', 'Jupiter line');
  eq(S.when(by.venus, n, tt), 'Before dawn · rises 3:27 AM in the southeast', 'Venus line');
});

test('after midnight it is still the same night', () => {
  const S = sky();
  const evening = S.tonight(new Date(2026, 11, 12, 21, 0).getTime(), GOLDEN[0], GOLDEN[1]);
  const late = S.tonight(new Date(2026, 11, 13, 2, 0).getTime(), GOLDEN[0], GOLDEN[1]);
  eq(late.start, evening.start, 'night start');
  eq(late.darkStart, evening.darkStart, 'dark from');
  const nextDay = S.tonight(new Date(2026, 11, 13, 13, 0).getTime(), GOLDEN[0], GOLDEN[1]);
  eq(nextDay.start - evening.start, 24 * HOUR, 'the next afternoon looks ahead to the next night');
});

test('an all-night planet: Jupiter at opposition, Feb 2027', () => {
  const S = sky(), now = new Date(2027, 1, 12, 20, 0).getTime(), n = S.tonight(now, GOLDEN[0], GOLDEN[1]);
  const j = n.planets.find((p) => p.id === 'jupiter');
  if (!j) throw new Error('Jupiter not listed');
  if (!/^All night · highest in the south around /.test(S.when(j, n, tt))) throw new Error('line: ' + S.when(j, n, tt));
});

test('far north in midsummer: no dark hours, no planets', () => {
  const S = sky(), n = S.tonight(new Date(2027, 5, 21, 22, 0).getTime(), 69.65, 18.96);   // Tromso
  eq(n.darkStart, null, 'dark from');
  eq(n.planets, [], 'planets');
});

/* ---------- Meteor showers ---------- */

test('meteor showers: the one active with the nearest peak, else the next', () => {
  const S = sky(), at = (y, m, d) => S.meteorShower(new Date(y, m, d, 20).getTime());
  let m = at(2026, 11, 12);
  eq([m.name, m.active, m.daysToPeak, m.rate], ['Geminids', true, 1, 120], 'Dec 12');
  m = at(2026, 11, 13); eq([m.name, m.daysToPeak], ['Geminids', 0], 'Dec 13');
  m = at(2026, 11, 19); eq([m.name, m.daysToPeak], ['Ursids', 2], 'Dec 19: Ursids closer than the fading Geminids');
  m = at(2026, 11, 30); eq([m.name, m.active, m.daysToPeak], ['Quadrantids', true, 4], 'Dec 30, peak across the new year');
  m = at(2027, 1, 10); eq([m.name, m.active], ['Lyrids', false], 'Feb 10: nothing active, Lyrids next');
  m = S.meteorShower(new Date(2026, 11, 14, 2).getTime());
  eq([m.name, m.daysToPeak], ['Geminids', 0], '2 AM after the peak evening is still the peak night');
});

test('distance and bearing: The Villages to Cape Canaveral', () => {
  const S = sky();
  near(S.distanceKm(28.9342, -81.9598, 28.5619, -80.5774), 140, 5, 'km');
  eq(S.direction(S.bearing(28.9342, -81.9598, 28.5619, -80.5774)), 'east', 'direction');
});

/* ---------- Launches ---------- */

function launches(opts) {
  opts = opts || {};
  const store = Object.assign({}, opts.store || {});
  const log = [];
  function XHR() {}
  XHR.prototype.open = function (m, url) { this.url = url; };
  XHR.prototype.send = function () {
    log.push(this.url);
    const r = opts.route ? opts.route(this.url) : { status: 200, body: FIXTURE };
    const x = this;
    setTimeout(() => { if (r === 'error') x.onerror(); else { x.status = r.status; x.responseText = r.body; x.onload(); } }, 0);
  };
  const w = {};
  const localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
  new Function('window', 'localStorage', 'XMLHttpRequest', LAUNCHES)(w, localStorage, XHR);
  return { L: w.YingLaunches, log, store };
}
const tick = () => new Promise((r) => setTimeout(r, 5));

test('parse: US launches soonest first, vague dates left out', () => {
  const { L } = launches();
  const list = L.parse(JSON.parse(FIXTURE), Date.parse('2026-12-11T16:00:00Z'));
  eq(list.map((l) => l.mission), ['NROL-53', 'USSF-321', 'Blizzard', 'USSF-xxx ("R-8")', 'Amazon Leo (LF-04)',
    'Starlink Group 15-21', 'Starlink Group 15-19', 'Globalstar 2-R Mission 2 (x 9)', 'Starlink Group 31-3 (Starship Flight 16)'], 'missions');
  const a = list[1];
  eq([a.rocket, a.site, a.precision, a.status, a.done], ['Falcon 9', 'Vandenberg, CA', 'time', 'Go for launch', false], 'USSF-321');
  eq([list[0].status, list[0].done], ['Launched', true], 'NROL-53 already flew');
  eq([list[2].site, list[2].precision], ['Wallops Island, VA', 'hour'], 'Blizzard');
  eq([list[7].precision, list[7].status], ['month', 'Date not set'], 'Globalstar');
  eq(list[8].site, 'Starbase, TX', 'Starship');
});

test('parse: a launch drops off six hours after liftoff', () => {
  const { L } = launches();
  const list = L.parse(JSON.parse(FIXTURE), Date.parse('2026-12-11T20:30:00Z'));
  eq(list[0].mission, 'USSF-321', 'NROL-53 (14:00Z) gone at 20:30Z');
});

test('parse: odd records are skipped, not fatal', () => {
  const { L } = launches();
  eq(L.parse({ results: [null, 7, {}, { net: 'soon' }, { net: '2026-12-20T00:00:00Z', net_precision: { abbrev: 'Y' } }] }, 0), [], 'nothing usable');
  eq(L.parse(null, 0), [], 'no body');
  const one = L.parse({ results: [{ name: 'Vulcan VC4S | USSF-87', net: '2026-12-20T00:00:00Z', status: { abbrev: 'Go' } }] }, 0);
  eq([one[0].rocket, one[0].mission, one[0].precision, one[0].site], ['Vulcan VC4S', 'USSF-87', 'time', ''], 'names from the title');
});

test('ensure: fetches once, caches, and does not ask again while fresh', async () => {
  const w = launches();
  w.L.ensure(); w.L.ensure();
  await tick();
  eq(w.log.length, 1, 'requests');
  if (!/location__ids=11,12,21,25,27,143/.test(w.log[0])) throw new Error('url: ' + w.log[0]);
  if (!w.L.upcoming(Date.parse('2026-12-12T03:00:00Z')).length) throw new Error('no launches after fetch');
  w.L.ensure(); await tick();
  eq(w.log.length, 1, 'no second request while fresh');
  const again = launches({ store: w.store });   // the TV restarts: the list is there before any request
  eq(again.L.upcoming(Date.parse('2026-12-12T03:00:00Z')).length > 0, true, 'from cache');
  again.L.ensure(); await tick();
  eq(again.log.length, 0, 'fresh cache: no request');
});

test('ensure: a refusal keeps the old list and waits before trying again', async () => {
  const old = JSON.stringify({ ts: 1, list: [{ id: 'x', mission: 'Old', net: Date.parse('2026-12-20T00:00:00Z') }] });
  const w = launches({ store: { 'yingtv.launches.v1': old }, route: () => ({ status: 429, body: '{"detail":"throttled"}' }) });
  let updates = 0; w.L.onUpdate(() => { updates++; });
  w.L.ensure(); await tick();
  eq(w.log.length, 1, 'one try');
  eq(w.L.upcoming(Date.parse('2026-12-12T00:00:00Z')).map((l) => l.mission), ['Old'], 'old list kept');
  eq(updates, 0, 'no redraw');
  w.L.ensure(); await tick();
  eq(w.log.length, 1, 'no retry straight away');
});

test('onUpdate returns a way to stop listening', async () => {
  const w = launches();
  let n = 0; const off = w.L.onUpdate(() => { n++; });
  off();
  w.L.ensure(); await tick();
  eq(n, 0, 'calls after off()');
});

(async () => {
  let failed = 0;
  for (const c of cases) {
    try { await c.fn(); console.log('ok   ' + c.name); } catch (e) { failed++; console.log('FAIL ' + c.name + '\n     ' + e.message); }
  }
  console.log(failed ? failed + ' failed' : 'all ' + cases.length + ' passed');
  process.exit(failed ? 1 : 0);
})();
