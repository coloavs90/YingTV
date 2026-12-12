// Retakes every picture in docs/screenshots from fixed sample data: node tools/screenshots.js
// Weather, calendars, team games and rocket launches are made-up answers served to the page, so the
// pictures come out the same every time. Run one with ONLY=<file name> (e.g. ONLY=home.png).
'use strict';
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const APP = 'file://' + path.resolve(__dirname, '../app/index.html');
const OUT = path.resolve(__dirname, '../docs/screenshots');
const LAUNCHES = fs.readFileSync(path.resolve(__dirname, 'fixtures/launches-upcoming.json'), 'utf8');
const SAT = '2026-12-05T12:43:00-07:00';   // Saturday Dec 5, 12:43 PM in Golden

const CITIES = [
  { name: 'Golden, CO', lat: 39.7555, lon: -105.2211 },
  { name: 'The Villages, FL', lat: 28.9342, lon: -81.9598 },
  { name: 'Cincinnati, OH', lat: 39.1031, lon: -84.5120 }
];
const TILES = [{ key: 'youtube' }, { key: 'youtubetv' }, { key: 'jellyfin' },
  { id: 'preview.netflix', name: 'Netflix' }, { id: 'preview.primevideo', name: 'Prime Video' }, { id: 'preview.disneyplus', name: 'Disney+' }];

/* ---------- Made-up Open-Meteo answer ---------- */
const C = (f) => Math.round((f - 32) * 5 / 9 * 10) / 10;
const pad = (n) => (n < 10 ? '0' : '') + n;
const ymd = (d) => d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
// One city: now (F, WMO code), five days [code, hi F, lo F, rain %], sunrise/sunset, clouds (percent by local hour).
function city(startIso, off, now, days, sun, clouds) {
  const local0 = new Date(Date.parse(startIso.slice(0, 10) + 'T00:00:00Z'));
  const daily = { time: [], weather_code: [], temperature_2m_max: [], temperature_2m_min: [], precipitation_probability_max: [], sunrise: [], sunset: [] };
  days.forEach((d, i) => {
    const day = ymd(new Date(local0.getTime() + i * 864e5));
    daily.time.push(day); daily.weather_code.push(d[0]); daily.temperature_2m_max.push(C(d[1])); daily.temperature_2m_min.push(C(d[2]));
    daily.precipitation_probability_max.push(d[3]); daily.sunrise.push(day + 'T' + sun[0]); daily.sunset.push(day + 'T' + sun[1]);
  });
  const hourly = { time: [], temperature_2m: [], precipitation_probability: [], weather_code: [], cloud_cover: [] };
  for (let h = 0; h < 120; h++) {
    const t = new Date(local0.getTime() + h * 36e5), hr = t.getUTCHours(), d = days[Math.floor(h / 24)];
    hourly.time.push(ymd(t) + 'T' + pad(hr) + ':00');
    hourly.temperature_2m.push(C(d[2] + (d[1] - d[2]) * (1 + Math.cos((hr - 15) / 24 * 2 * Math.PI)) / 2));   // warmest at 3 PM
    hourly.precipitation_probability.push(Math.round(d[3] / 2)); hourly.weather_code.push(d[0]);
    hourly.cloud_cover.push(clouds ? clouds(h) : 20);
  }
  return { utc_offset_seconds: off, current: { temperature_2m: C(now[0]), weather_code: now[1], is_day: 1 }, daily, hourly };
}
const weather = (startIso) => [
  city(startIso, -25200, [37, 0], [[0, 43, 27, 0], [2, 51, 30, 5], [3, 43, 27, 20], [73, 33, 20, 80], [1, 40, 22, 10]], ['07:05', '16:38'], () => 8),
  city(startIso, -18000, [72, 2], [[2, 77, 61, 10], [1, 79, 60, 0], [3, 75, 62, 20], [61, 70, 58, 60], [1, 74, 55, 0]], ['07:06', '17:31']),
  city(startIso, -18000, [43, 3], [[3, 48, 32, 15], [61, 45, 36, 70], [3, 41, 30, 20], [71, 34, 25, 60], [2, 38, 24, 10]], ['07:49', '17:14'])
];

/* ---------- Made-up calendars: a family calendar, US holidays and the Nuggets ---------- */
const ev = (uid, start, end, title) => ['BEGIN:VEVENT', 'UID:' + uid, start, end, 'SUMMARY:' + title, 'END:VEVENT'];
const FAMILY_ICS = ['BEGIN:VCALENDAR', 'X-WR-CALNAME:Family']
  .concat(ev('s1', 'DTSTART:20261206T003000Z', 'DTEND:20261206T013000Z', 'Soccer practice'))
  .concat(ev('b1', 'DTSTART:20261206T163000Z', 'DTEND:20261206T180000Z', 'Brunch with the Parkers'))
  .concat(ev('d1', 'DTSTART:20261207T213000Z', 'DTEND:20261207T223000Z', 'Dentist'))
  .concat(ev('k1', 'DTSTART:20261208T013000Z', 'DTEND:20261208T030000Z', 'Book club'))
  .concat(ev('p1', 'DTSTART:20261209T160000Z', 'DTEND:20261209T180000Z', 'Plumber'))
  .concat(ev('t1', 'DTSTART;VALUE=DATE:20261212', 'DTEND;VALUE=DATE:20261213', 'Ski trip'))
  .concat(['END:VCALENDAR']).join('\r\n');
const HOLIDAY_ICS = ['BEGIN:VCALENDAR', 'X-WR-CALNAME:Holidays in United States']
  .concat(ev('h1', 'DTSTART;VALUE=DATE:20261207', 'DTEND;VALUE=DATE:20261208', 'Pearl Harbor Remembrance Day'))
  .concat(ev('h2', 'DTSTART;VALUE=DATE:20261224', 'DTEND;VALUE=DATE:20261225', 'Christmas Eve'))
  .concat(['END:VCALENDAR']).join('\r\n');
const game = (id, date, away, home, tv) => ({ id, date, timeValid: true, competitions: [{
  competitors: [{ homeAway: 'home', team: { shortDisplayName: home } }, { homeAway: 'away', team: { shortDisplayName: away } }],
  broadcasts: tv.map((n) => ({ media: { shortName: n } })), status: { type: { state: 'pre' } } }] });
const NUGGETS = { team: { displayName: 'Denver Nuggets' }, events: [
  game('g1', '2026-12-07T02:00Z', 'Kings', 'Nuggets', ['ALT']), game('g2', '2026-12-09T02:00Z', 'Nuggets', 'Lakers', ['TNT'])] };
const CALENDARS = [
  { kind: 'ics', url: 'https://calendar.google.com/calendar/ical/x/private-1/basic.ics' },
  { kind: 'espn', sport: 'basketball', league: 'nba', team: '7', name: 'Denver Nuggets', short: 'Nuggets' },
  { kind: 'holiday', id: 'en.usa', name: 'US holidays' }
];

const cors = { 'Access-Control-Allow-Origin': '*' };
const json = (o) => ({ status: 200, body: typeof o === 'string' ? o : JSON.stringify(o), headers: Object.assign({ 'Content-Type': 'application/json' }, cors) });

/* A home screen at `at`, with settings `s` (merged over the sample ones), ready to photograph. */
async function home(browser, o) {
  o = o || {};
  const ctx = await browser.newContext({ viewport: o.viewport || { width: 1920, height: 1080 }, timezoneId: 'America/Denver' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('  page error: ' + e.stack));
  const at = new Date(o.at || SAT);
  if (o.install) await page.clock.install({ time: at }); else await page.clock.setFixedTime(at);
  const settings = Object.assign({ tiles: TILES, cities: CITIES, calendars: [], tilesFilled: true }, o.settings || {});
  await page.addInitScript((s) => { if (!localStorage.getItem('yingtv.shot')) { localStorage.clear(); localStorage.setItem('yingtv.settings.v1', JSON.stringify(s)); localStorage.setItem('yingtv.shot', '1'); } }, settings);
  await page.route(/open-meteo\.com/, (r) => r.fulfill(json(weather(o.weatherStart || (o.at || SAT)))));
  await page.route(/api\.weather\.gov/, (r) => r.fulfill(json({ type: 'FeatureCollection', features: [] })));
  await page.route(/calendar\.google\.com/, (r) => r.fulfill({ status: 200, body: /holiday/.test(decodeURIComponent(r.request().url())) ? HOLIDAY_ICS : FAMILY_ICS, headers: cors }));
  await page.route(/site\.api\.espn\.com/, (r) => r.fulfill(json(/seasontype=3/.test(r.request().url()) ? { events: [] } : NUGGETS)));
  await page.route(/^https?:\/\/([^/]*\.)?(espncdn\.com|googleusercontent\.com|photos\.app\.goo\.gl|photos\.google\.com)\//, (r) => r.abort());
  await page.route(/thespacedevs\.com/, (r) => r.fulfill(json(LAUNCHES)));
  await page.goto(APP + (o.query || ''));
  await page.waitForSelector('.tile.app');
  await page.waitForFunction(() => !/No connection|Loading/.test((document.getElementById('weather-status') || {}).textContent || ''));
  if (settings.calendars.length) await page.waitForFunction(() => document.querySelectorAll('.agenda .ev, .agenda-card .ev').length > 0);
  await page.evaluate(() => YingNav.focus(document.querySelector('.tile.app')));
  await page.waitForTimeout(500);
  return { page, ctx };
}

const shots = {
  'home.png': async (b) => home(b),
  'calendar.png': async (b) => home(b, { settings: { calendars: CALENDARS } }),
  'scaled-720p.png': async (b) => home(b, { viewport: { width: 1280, height: 720 } }),
  'ambient.png': async (b) => {
    const r = await home(b, { install: true, settings: { idleMinutes: 2 } });
    await r.page.clock.runFor(2 * 60 * 1000 + 2000);
    await r.page.waitForTimeout(1500);   // the 1.2 s fade
    return r;
  },
  'forecast.png': async (b) => {
    const r = await home(b);
    await r.page.evaluate(() => YingNav.focus(document.querySelector('[data-nav-id="wx0"]')));
    await r.page.keyboard.press('Enter');
    await r.page.waitForTimeout(400);
    return r;
  },
  'week.png': async (b) => {
    const r = await home(b, { settings: { calendars: CALENDARS } });
    await r.page.evaluate(() => YingAgenda.openWeek());
    await r.page.waitForTimeout(400);
    return r;
  },
  'settings.png': async (b) => {
    const r = await home(b);
    await r.page.evaluate(() => YingSettingsUI.open());
    await r.page.waitForTimeout(400);
    return r;
  },
  'add-app.png': async (b) => {
    const r = await home(b);
    await r.page.evaluate(() => YingSettingsUI.openAppPicker());
    await r.page.waitForTimeout(300);
    await r.page.evaluate(() => { const e = [].find.call(document.querySelectorAll('.overlay .nav-item'), (x) => /Apple TV/.test(x.textContent)); if (e) YingNav.focus(e); });
    await r.page.waitForTimeout(400);
    return r;
  },
  'scenes.png': async (b) => {
    const r = await home(b);
    await r.page.evaluate(() => YingSettingsUI.openScenePicker());
    await r.page.waitForTimeout(600);
    return r;
  },
  'night-sky.png': async (b) => {
    const r = await home(b, { at: '2026-12-12T19:30:00-07:00' });
    await r.page.evaluate(() => YingScenes.start('nightsky'));
    await r.page.waitForSelector('.ns-launches .ns-row:not(.ns-empty)');
    await r.page.waitForTimeout(500);
    return r;
  },
  // Four home screens, one per sky, in a 2 x 2 grid with a label on each.
  'sky.png': async (b) => {
    const imgs = [];
    for (const [sky, at] of [['dawn', '2026-12-05T06:58:00-07:00'], ['day', '2026-12-05T13:42:00-07:00'], ['dusk', '2026-12-05T16:51:00-07:00'], ['night', '2026-12-05T21:15:00-07:00']]) {
      const r = await home(b, { query: '?sky=' + sky, at, weatherStart: SAT });
      imgs.push([sky[0].toUpperCase() + sky.slice(1), (await r.page.screenshot()).toString('base64')]);
      await r.ctx.close();
    }
    const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 } });
    const page = await ctx.newPage();
    await page.setContent('<body style="margin:0;background:#000;font-family:sans-serif">' + imgs.map(([label, data], i) =>
      '<div style="position:absolute;left:' + (i % 2) * 960 + 'px;top:' + Math.floor(i / 2) * 540 + 'px;width:960px;height:540px">' +
      '<img src="data:image/png;base64,' + data + '" style="width:960px;height:540px;display:block">' +
      '<div style="position:absolute;left:684px;top:300px;padding:6px 22px 8px;border-radius:12px;background:rgba(6,10,16,0.82);color:#fff;font-size:40px">' + label + '</div></div>').join('') + '</body>');
    await page.waitForTimeout(300);
    return { page, ctx };
  }
};

(async () => {
  const browser = await chromium.launch();
  for (const name of Object.keys(shots)) {
    if (process.env.ONLY && process.env.ONLY !== name) continue;
    const { page, ctx } = await shots[name](browser);
    await page.screenshot({ path: path.join(OUT, name) });
    await ctx.close();
    console.log('saved ' + name);
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
