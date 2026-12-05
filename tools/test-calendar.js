// Calendar reader tests (no browser): TZ=America/Denver node tools/test-calendar.js
// Runs app/js/ical.js with a stand-in `window`. Add a case by pushing onto `cases`.
'use strict';
const fs = require('fs');
const path = require('path');

if (process.env.TZ !== 'America/Denver') {
  // Times below assume the TV is in Denver; re-run under that zone.
  const r = require('child_process').spawnSync(process.execPath, [__filename], { stdio: 'inherit', env: Object.assign({}, process.env, { TZ: 'America/Denver' }) });
  process.exit(r.status);
}

const window = {};
new Function('window', fs.readFileSync(path.resolve(__dirname, '../app/js/ical.js'), 'utf8'))(window);
const I = window.YingICal;
new Function('window', fs.readFileSync(path.resolve(__dirname, '../app/js/seasons.js'), 'utf8'))(window);
const Z = window.YingSeasons;

const cases = [];
const test = (name, fn) => cases.push({ name, fn });
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((what || 'value') + ': got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b)); };

// A calendar from event blocks (each an array of lines) plus optional extra top-level lines.
function ics(events, extra) {
  const out = ['BEGIN:VCALENDAR', 'VERSION:2.0'].concat(extra || []);
  events.forEach((e) => { out.push('BEGIN:VEVENT'); out.push.apply(out, e); out.push('END:VEVENT'); });
  out.push('END:VCALENDAR');
  return out.join('\r\n') + '\r\n';
}
const T = (s) => Date.parse(s);                       // ISO -> ms
const iso = (ms) => new Date(ms).toISOString();
const isos = (occ) => occ.map((o) => iso(o.start));
const WIDE = [T('2026-01-01T00:00:00Z'), T('2029-01-01T00:00:00Z')];
const all = (text) => I.expand(I.parse(text), WIDE[0], WIDE[1]);

const NY = [
  'BEGIN:VTIMEZONE', 'TZID:America/New_York',
  'BEGIN:DAYLIGHT', 'TZOFFSETFROM:-0500', 'TZOFFSETTO:-0400', 'TZNAME:EDT', 'DTSTART:19700308T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU', 'END:DAYLIGHT',
  'BEGIN:STANDARD', 'TZOFFSETFROM:-0400', 'TZOFFSETTO:-0500', 'TZNAME:EST', 'DTSTART:19701101T020000', 'RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU', 'END:STANDARD',
  'END:VTIMEZONE'
];

test('calendar name', () => {
  eq(I.parse(ics([], ['X-WR-CALNAME:Family\\, home'])).name, 'Family, home');
});

test('folded lines and escaped text', () => {
  const o = all(ics([['UID:a', 'DTSTART:20261210T180000Z', 'SUMMARY:Dinner\\, then a mo', ' vie\\nwith friends\\; late']]));
  eq(o.length, 1, 'count');
  eq(o[0].title, 'Dinner, then a movie\nwith friends; late', 'title');
});

test('UTC time', () => {
  eq(isos(all(ics([['UID:a', 'DTSTART:20261210T180000Z', 'SUMMARY:x']]))), ['2026-12-10T18:00:00.000Z']);
});

test('floating time is TV-local', () => {
  const d = new Date(all(ics([['UID:a', 'DTSTART:20261210T090000', 'SUMMARY:x']]))[0].start);
  eq([d.getDate(), d.getHours(), d.getMinutes()], [10, 9, 0]);
});

test('TZID keeps wall-clock time across DST', () => {
  const o = all(ics([['UID:a', 'DTSTART;TZID=America/New_York:20270302T143000', 'RRULE:FREQ=WEEKLY;COUNT=3', 'SUMMARY:x']], NY));
  eq(isos(o), ['2027-03-02T19:30:00.000Z', '2027-03-09T19:30:00.000Z', '2027-03-16T18:30:00.000Z']);
});

test('unknown TZID falls back to TV-local time', () => {
  const d = new Date(all(ics([['UID:a', 'DTSTART;TZID=Mars/Olympus:20261210T090000', 'SUMMARY:x']]))[0].start);
  eq([d.getDate(), d.getHours()], [10, 9]);
});

test('all-day and multi-day dates are TV-local days', () => {
  const o = all(ics([['UID:a', 'DTSTART;VALUE=DATE:20261224', 'DTEND;VALUE=DATE:20261227', 'SUMMARY:Trip']]));
  const s = new Date(o[0].start), e = new Date(o[0].end);
  eq([o[0].allDay, s.getMonth(), s.getDate(), s.getHours(), e.getDate(), e.getHours()], [true, 11, 24, 0, 27, 0]);
});

test('an event spanning the window start is included; one that ended is not', () => {
  const cal = I.parse(ics([
    ['UID:a', 'DTSTART;VALUE=DATE:20261224', 'DTEND;VALUE=DATE:20261227', 'SUMMARY:Trip'],
    ['UID:b', 'DTSTART:20261220T170000Z', 'DTEND:20261220T180000Z', 'SUMMARY:Past']
  ]));
  eq(I.expand(cal, new Date(2026, 11, 25, 12).getTime(), new Date(2026, 11, 26).getTime()).map((o) => o.title), ['Trip']);
});

test('end from DURATION, or the start when neither is given', () => {
  const o = all(ics([['UID:a', 'DTSTART:20261210T180000Z', 'DURATION:PT1H30M', 'SUMMARY:x'], ['UID:b', 'DTSTART:20261211T180000Z', 'SUMMARY:y']]));
  eq([iso(o[0].end), iso(o[1].end)], ['2026-12-10T19:30:00.000Z', '2026-12-11T18:00:00.000Z']);
});

test('weekly on two days until a date', () => {
  const o = all(ics([['UID:a', 'DTSTART:20261201T170000Z', 'RRULE:FREQ=WEEKLY;BYDAY=TU,TH;UNTIL=20261231T235959Z', 'SUMMARY:x']]));
  eq(o.map((x) => new Date(x.start).getUTCDate()), [1, 3, 8, 10, 15, 17, 22, 24, 29, 31]);
});

test('every other week', () => {
  eq(isos(all(ics([['UID:a', 'DTSTART:20261201T170000Z', 'RRULE:FREQ=WEEKLY;INTERVAL=2;COUNT=3', 'SUMMARY:x']]))),
    ['2026-12-01T17:00:00.000Z', '2026-12-15T17:00:00.000Z', '2026-12-29T17:00:00.000Z']);
});

test('second Tuesday of the month', () => {
  eq(isos(all(ics([['UID:a', 'DTSTART:20270112T170000Z', 'RRULE:FREQ=MONTHLY;BYDAY=2TU;COUNT=4', 'SUMMARY:x']]))),
    ['2027-01-12T17:00:00.000Z', '2027-02-09T17:00:00.000Z', '2027-03-09T17:00:00.000Z', '2027-04-13T17:00:00.000Z']);
});

test('last Friday of the month', () => {
  eq(isos(all(ics([['UID:a', 'DTSTART:20270129T170000Z', 'RRULE:FREQ=MONTHLY;BYDAY=-1FR;COUNT=3', 'SUMMARY:x']]))),
    ['2027-01-29T17:00:00.000Z', '2027-02-26T17:00:00.000Z', '2027-03-26T17:00:00.000Z']);
});

test('the 31st skips shorter months', () => {
  eq(isos(all(ics([['UID:a', 'DTSTART:20270131T170000Z', 'RRULE:FREQ=MONTHLY;BYMONTHDAY=31;COUNT=3', 'SUMMARY:x']]))),
    ['2027-01-31T17:00:00.000Z', '2027-03-31T17:00:00.000Z', '2027-05-31T17:00:00.000Z']);
});

test('yearly with a count', () => {
  eq(isos(all(ics([['UID:a', 'DTSTART:20261225T170000Z', 'RRULE:FREQ=YEARLY;COUNT=3', 'SUMMARY:x']]))),
    ['2026-12-25T17:00:00.000Z', '2027-12-25T17:00:00.000Z', '2028-12-25T17:00:00.000Z']);
});

test('yearly all-day birthday stays on its date', () => {
  const o = all(ics([['UID:a', 'DTSTART;VALUE=DATE:20200310', 'RRULE:FREQ=YEARLY', 'SUMMARY:Mom']]));
  eq(o.map((x) => { const d = new Date(x.start); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate() + ' ' + d.getHours(); }),
    ['2026-3-10 0', '2027-3-10 0', '2028-3-10 0']);
});

test('EXDATE removes one occurrence', () => {
  const o = all(ics([['UID:a', 'DTSTART:20261201T170000Z', 'RRULE:FREQ=DAILY;COUNT=5', 'EXDATE:20261203T170000Z', 'SUMMARY:x']]));
  eq(o.map((x) => new Date(x.start).getUTCDate()), [1, 2, 4, 5]);
});

test('a moved occurrence replaces the original, with its own title', () => {
  const o = all(ics([
    ['UID:a', 'DTSTART:20261201T170000Z', 'RRULE:FREQ=WEEKLY;COUNT=3', 'SUMMARY:Lesson'],
    ['UID:a', 'RECURRENCE-ID:20261208T170000Z', 'DTSTART:20261209T200000Z', 'DTEND:20261209T210000Z', 'SUMMARY:Lesson (moved)']
  ]));
  eq(o.map((x) => iso(x.start) + ' ' + x.title), ['2026-12-01T17:00:00.000Z Lesson', '2026-12-09T20:00:00.000Z Lesson (moved)', '2026-12-15T17:00:00.000Z Lesson']);
});

test('cancelled events and cancelled occurrences are dropped', () => {
  const o = all(ics([
    ['UID:a', 'DTSTART:20261201T170000Z', 'STATUS:CANCELLED', 'SUMMARY:Gone'],
    ['UID:b', 'DTSTART:20261201T170000Z', 'RRULE:FREQ=DAILY;COUNT=3', 'SUMMARY:Daily'],
    ['UID:b', 'RECURRENCE-ID:20261202T170000Z', 'DTSTART:20261202T170000Z', 'STATUS:CANCELLED', 'SUMMARY:Daily']
  ]));
  eq(o.map((x) => x.title + new Date(x.start).getUTCDate()), ['Daily1', 'Daily3']);
});

test('garbage lines, a missing END and an event without a start do not throw', () => {
  const text = 'BEGIN:VCALENDAR\r\nnot a property\r\nBEGIN:VEVENT\r\nSUMMARY:No start\r\nEND:VEVENT\r\n' +
    'BEGIN:VEVENT\r\nUID:a\r\nDTSTART:20261210T180000Z\r\nRRULE:FREQ=BOGUS\r\nSUMMARY:ok\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nDTSTART:2026';
  eq(all(text).map((o) => o.title), ['ok']);
  eq(I.expand(I.parse(''), WIDE[0], WIDE[1]), []);
});

test('5000 events plus endless daily repeats read fast', () => {
  const evs = [];
  for (let i = 0; i < 5000; i++) evs.push(['UID:e' + i, 'DTSTART:2026' + String(1 + (i % 12)).padStart(2, '0') + '15T170000Z', 'SUMMARY:E' + i]);
  for (let i = 0; i < 200; i++) evs.push(['UID:r' + i, 'DTSTART:20100101T170000Z', 'RRULE:FREQ=DAILY', 'SUMMARY:R' + i]);
  const t0 = Date.now();
  const o = I.expand(I.parse(ics(evs)), T('2026-12-01T00:00:00Z'), T('2026-12-31T00:00:00Z'));
  const ms = Date.now() - t0;
  if (ms > 500) throw new Error('took ' + ms + ' ms');
  if (o.length < 200 * 29) throw new Error('only ' + o.length + ' occurrences');
});

test('every other week with WKST=SU counts weeks from Sunday', () => {
  const o = all(ics([['UID:a', 'DTSTART:20261206T170000Z', 'RRULE:FREQ=WEEKLY;WKST=SU;INTERVAL=2;BYDAY=SU,TU;COUNT=4', 'SUMMARY:x']]));
  eq(o.map((x) => new Date(x.start).getUTCDate()), [6, 8, 20, 22]);
});

test('a TZID named like a built-in property does not throw', () => {
  const text = ics([['UID:a', 'DTSTART;TZID=constructor:20261201T090000', 'RRULE:FREQ=DAILY;COUNT=3', 'SUMMARY:x'],
    ['UID:a', 'RECURRENCE-ID;TZID=constructor:20261202T090000', 'DTSTART;TZID=constructor:20261202T100000', 'SUMMARY:moved']]);
  eq(all(text).map((o) => o.title), ['x', 'moved', 'x']);
});

test('holiday dates: Easter and Thanksgiving in several years', () => {
  const on = (y, name) => { const d = Z.holidays(y).filter((x) => x.name === name)[0].date; return (d.getMonth() + 1) + '/' + d.getDate(); };
  eq([on(2026, 'Easter'), on(2027, 'Easter'), on(2028, 'Easter'), on(2026, 'Thanksgiving'), on(2027, 'Thanksgiving'), on(2028, 'Thanksgiving')],
    ['4/5', '3/28', '4/16', '11/26', '11/25', '11/23']);
});

test('countdown wording', () => {
  const at = (y, m, d) => Z.countdown(new Date(y, m - 1, d, 10).getTime());
  eq([at(2026, 12, 5), at(2026, 12, 24), at(2026, 12, 25), at(2026, 12, 26), at(2026, 12, 31), at(2027, 1, 1), at(2027, 2, 1),
    at(2027, 3, 10), at(2026, 11, 1), at(2026, 10, 31), at(2026, 8, 1), at(2026, 6, 20), at(2026, 7, 4)],
  ['Christmas in 20 days', 'Christmas is tomorrow', 'Merry Christmas', "New Year's Day in 6 days", "New Year's Day is tomorrow", 'Happy New Year',
    "Valentine's Day in 13 days", 'Easter in 18 days', 'Thanksgiving in 25 days', 'Happy Halloween', '', '4th of July in 14 days', 'Happy 4th of July']);
});

test('winter and fireworks windows', () => {
  const t = (y, m, d, h, mi) => new Date(y, m - 1, d, h, mi || 0).getTime();
  eq([Z.winter(t(2026, 12, 1, 0)), Z.winter(t(2027, 3, 15, 12)), Z.winter(t(2027, 3, 16, 0)), Z.winter(t(2026, 11, 30, 23))], [true, true, false, false]);
  const sunset = { sunrise: t(2026, 7, 4, 5, 40), sunset: t(2026, 7, 4, 20, 31) };
  eq([Z.fireworks(t(2026, 7, 4, 20, 30), sunset), Z.fireworks(t(2026, 7, 4, 20, 32), sunset), Z.fireworks(t(2026, 7, 4, 23, 59), null),
    Z.fireworks(t(2026, 7, 5, 0, 1), null), Z.fireworks(t(2026, 7, 4, 14), null), Z.fireworks(t(2026, 12, 31, 16, 59), null),
    Z.fireworks(t(2026, 12, 31, 17, 1), null), Z.fireworks(t(2027, 1, 1, 0, 30), null), Z.fireworks(t(2027, 1, 1, 1, 0), null)],
  [false, true, true, false, false, false, true, true, false]);
});

let failed = 0;
cases.forEach((c) => {
  try { c.fn(); console.log('PASS ' + c.name); } catch (e) { failed++; console.log('FAIL ' + c.name + ': ' + e.message); }
});
process.exit(failed ? 1 : 0);
