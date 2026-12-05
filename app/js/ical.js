/* A small iCalendar (.ics) reader: parse(text) reads a calendar, expand(cal, from, to) lists
   the occurrences between two times. Written for this app (ES5, no libraries) and only for
   what calendars from Google actually contain: dates and times in UTC, in the TV's own time,
   or in a named time zone described by the file's VTIMEZONE blocks; repeating events (RRULE)
   with the common parts; EXDATE; moved or cancelled occurrences (RECURRENCE-ID). */
(function () {
  'use strict';

  var DAY = 86400000;
  var DOW = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
  var MAX_PERIODS = 3000;     // per repeating event: guards against endless or huge rules
  var MAX_INSTANCES = 1000;

  /* ---------- Lines and properties ---------- */

  function unescapeText(v) {
    return v.replace(/\\([\\;,nN])/g, function (m, c) { return c === 'n' || c === 'N' ? '\n' : c; });
  }

  // "DTSTART;TZID=America/Denver:20261210T090000" -> { name, params, value }, or null.
  function parseLine(line) {
    var i, q = false, colon = -1;
    for (i = 0; i < line.length; i++) {
      var c = line.charAt(i);
      if (c === '"') q = !q;
      else if (c === ':' && !q) { colon = i; break; }
    }
    if (colon < 1) return null;
    var head = line.slice(0, colon).split(';'), params = {};
    for (i = 1; i < head.length; i++) {
      var eqAt = head[i].indexOf('=');
      if (eqAt > 0) params[head[i].slice(0, eqAt).toUpperCase()] = head[i].slice(eqAt + 1).replace(/^"|"$/g, '');
    }
    return { name: head[0].toUpperCase(), params: params, value: line.slice(colon + 1) };
  }

  // Components as { type, props: { NAME: [prop, ...] }, kids: [component] }.
  function components(text) {
    var lines = String(text || '').replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
    var root = { type: 'ROOT', props: {}, kids: [] }, stack = [root];
    for (var i = 0; i < lines.length; i++) {
      var p = parseLine(lines[i]);
      if (!p) continue;
      var top = stack[stack.length - 1];
      if (p.name === 'BEGIN') {
        var c = { type: p.value.toUpperCase(), props: {}, kids: [] };
        top.kids.push(c);
        stack.push(c);
      } else if (p.name === 'END') {
        if (stack.length > 1 && top.type === p.value.toUpperCase()) stack.pop();
      } else {
        (top.props[p.name] = top.props[p.name] || []).push(p);
      }
    }
    return root;
  }

  function first(comp, name) { var l = comp.props[name]; return l && l.length ? l[0] : null; }

  /* ---------- Dates ---------- */

  // A date or date-time value -> { kind: 'date' | 'utc' | 'float' | 'tz', tz, f: [y, mo, d, h, mi, s] }.
  function parseDT(prop) {
    if (!prop) return null;
    var m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(prop.value.replace(/\s/g, ''));
    if (!m) return null;
    var f = [+m[1], +m[2], +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)];
    if (f[1] < 1 || f[1] > 12 || f[2] < 1 || f[2] > 31) return null;
    if (!m[4] || prop.params.VALUE === 'DATE') return { kind: 'date', f: [f[0], f[1], f[2], 0, 0, 0] };
    if (m[7]) return { kind: 'utc', f: f };
    if (prop.params.TZID) return { kind: 'tz', tz: prop.params.TZID, f: f };
    return { kind: 'float', f: f };
  }

  function wallUTC(f) { return Date.UTC(f[0], f[1] - 1, f[2], f[3], f[4], f[5]); }

  function offsetMs(s) {
    var m = /^([+-])(\d{2})(\d{2})/.exec(s || '');
    return m ? (m[1] === '-' ? -1 : 1) * (+m[2] * 60 + +m[3]) * 60000 : 0;
  }

  // The n-th (or n-th from the end, n < 0) given weekday of a month, as a day of the month,
  // or 0 when there isn't one.
  function nthWeekday(y, mo, n, dow) {
    var days = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    if (n > 0) {
      var firstDow = new Date(Date.UTC(y, mo - 1, 1)).getUTCDay();
      var d = 1 + (dow - firstDow + 7) % 7 + (n - 1) * 7;
      return d <= days ? d : 0;
    }
    var lastDow = new Date(Date.UTC(y, mo - 1, days)).getUTCDay();
    var dl = days - (lastDow - dow + 7) % 7 + (n + 1) * 7;
    return dl >= 1 ? dl : 0;
  }

  // VTIMEZONE -> list of { to: offset ms, onsets(year) -> [wall ms] }.
  function readZone(comp) {
    var rules = [];
    comp.kids.forEach(function (k) {
      if (k.type !== 'STANDARD' && k.type !== 'DAYLIGHT') return;
      var start = parseDT(first(k, 'DTSTART')), to = first(k, 'TZOFFSETTO');
      if (!start || !to) return;
      var rr = first(k, 'RRULE') ? parseRule(first(k, 'RRULE').value) : null;
      rules.push({
        to: offsetMs(to.value),
        onsets: function (y) {
          var f = start.f, list = [];
          if (rr && rr.freq === 'YEARLY' && y >= f[0]) {
            var mo = rr.bymonth.length ? rr.bymonth[0] : f[1], d = f[2];
            if (rr.byday.length) d = nthWeekday(y, mo, rr.byday[0].n || 1, rr.byday[0].dow);
            if (d) list.push(Date.UTC(y, mo - 1, d, f[3], f[4], f[5]));
          } else if (y === f[0]) {
            list.push(wallUTC(f));
          }
          return list;
        },
        first: wallUTC(start.f)
      });
    });
    return rules;
  }

  // Offset in force at a wall-clock time in a zone: the rule whose latest onset is not after it.
  function zoneOffset(rules, wall) {
    var y = new Date(wall).getUTCFullYear(), best = null, bestAt = -Infinity;
    rules.forEach(function (r) {
      [y - 1, y].forEach(function (yy) {
        r.onsets(yy).forEach(function (t) { if (t <= wall && t > bestAt) { bestAt = t; best = r; } });
      });
      if (r.first <= wall && r.first > bestAt && !r.onsets(new Date(r.first).getUTCFullYear()).length) { bestAt = r.first; best = r; }
    });
    if (!best && rules.length) best = rules[0];
    return best ? best.to : null;
  }

  // Wall-clock fields in a value's own frame -> ms.
  function toMs(kind, tz, f, zones) {
    if (kind === 'utc') return wallUTC(f);
    if (kind === 'tz' && zones.hasOwnProperty(tz)) {
      var off = zoneOffset(zones[tz], wallUTC(f));
      if (off !== null) return wallUTC(f) - off;
    }
    return new Date(f[0], f[1] - 1, f[2], f[3], f[4], f[5]).getTime();
  }

  function dtMs(dt, zones) { return toMs(dt.kind, dt.tz, dt.f, zones); }

  // "P1DT2H30M" -> ms (weeks, days, hours, minutes, seconds).
  function durationMs(v) {
    var m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(v || '');
    if (!m) return 0;
    var ms = ((+(m[2] || 0) * 7 + +(m[3] || 0)) * 24 * 3600 + +(m[4] || 0) * 3600 + +(m[5] || 0) * 60 + +(m[6] || 0)) * 1000;
    return m[1] === '-' ? -ms : ms;
  }

  /* ---------- Repeat rules ---------- */

  function parseRule(v) {
    var r = { freq: null, interval: 1, count: 0, until: null, wkst: 1, byday: [], bymonthday: [], bymonth: [], bysetpos: [] };
    String(v).split(';').forEach(function (part) {
      var kv = part.split('='), k = (kv[0] || '').toUpperCase(), val = kv[1] || '';
      if (k === 'FREQ') r.freq = val.toUpperCase();
      else if (k === 'INTERVAL') r.interval = Math.max(1, parseInt(val, 10) || 1);
      else if (k === 'COUNT') r.count = Math.max(0, parseInt(val, 10) || 0);
      else if (k === 'UNTIL') r.until = parseDT({ value: val, params: {} });
      else if (k === 'WKST' && DOW.hasOwnProperty(val.toUpperCase())) r.wkst = DOW[val.toUpperCase()];
      else if (k === 'BYDAY') {
        val.split(',').forEach(function (d) {
          var m = /^([+-]?\d{1,2})?(SU|MO|TU|WE|TH|FR|SA)$/i.exec(d);
          if (m) r.byday.push({ n: m[1] ? parseInt(m[1], 10) : 0, dow: DOW[m[2].toUpperCase()] });
        });
      } else if (k === 'BYMONTHDAY' || k === 'BYMONTH' || k === 'BYSETPOS') {
        var key = k.toLowerCase();
        val.split(',').forEach(function (n) { n = parseInt(n, 10); if (n) r[key].push(n); });
      }
    });
    return ['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'].indexOf(r.freq) >= 0 ? r : null;
  }

  function daysIn(y, mo) { return new Date(Date.UTC(y, mo, 0)).getUTCDate(); }

  // Days of one month (as day numbers) that a MONTHLY or YEARLY rule picks.
  function monthDays(r, y, mo, startDay) {
    var n = daysIn(y, mo), out = [];
    if (r.bymonthday.length) {
      r.bymonthday.forEach(function (d) { var dd = d > 0 ? d : n + d + 1; if (dd >= 1 && dd <= n) out.push(dd); });
      if (r.byday.length) out = out.filter(function (d) { var w = new Date(Date.UTC(y, mo - 1, d)).getUTCDay(); return r.byday.some(function (b) { return b.dow === w; }); });
    } else if (r.byday.length) {
      r.byday.forEach(function (b) {
        if (b.n) { var d = nthWeekday(y, mo, b.n, b.dow); if (d) out.push(d); }
        else for (var dd = 1; dd <= n; dd++) if (new Date(Date.UTC(y, mo - 1, dd)).getUTCDay() === b.dow) out.push(dd);
      });
    } else if (startDay <= n) {
      out.push(startDay);
    }
    out.sort(function (a, b) { return a - b; });
    return out.filter(function (d, i) { return out.indexOf(d) === i; });
  }

  function setpos(r, list) {
    if (!r.bysetpos.length) return list;
    var out = [];
    r.bysetpos.forEach(function (p) { var x = list[p > 0 ? p - 1 : list.length + p]; if (x !== undefined) out.push(x); });
    return out.sort(function (a, b) { return a - b; });
  }

  // Calls emit(fields) for each occurrence start, in order, from DTSTART on, until the rule
  // ends or emit returns false.
  function eachStart(start, r, zones, fromMs, emit) {
    var f = start.f, t = [f[3], f[4], f[5]], base = Date.UTC(f[0], f[1] - 1, f[2]);
    var startMs = dtMs(start, zones), untilMs = r.until ? dtMs(r.until, zones) : Infinity;
    var done = 0, periods = 0, p = 0;
    function day(dayMs) {   // one candidate day -> emit; false stops everything
      var d = new Date(dayMs), ff = [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), t[0], t[1], t[2]];
      var ms = toMs(start.kind, start.tz, ff, zones);
      if (ms < startMs) return true;
      if (ms > untilMs || (r.count && done >= r.count)) return false;
      done++;
      return emit(ff, ms) !== false && done < MAX_INSTANCES;
    }
    function okMonth(mo) { return !r.bymonth.length || r.bymonth.indexOf(mo) >= 0; }

    // Without a COUNT, jump close to the window instead of walking up from an old start.
    if (!r.count && (r.freq === 'DAILY' || r.freq === 'WEEKLY')) {
      var span = (r.freq === 'DAILY' ? 1 : 7) * r.interval * DAY;
      if (fromMs - startMs > 2 * span) p = Math.floor((fromMs - startMs) / span) - 1;
    }
    for (; periods < MAX_PERIODS; p++, periods++) {
      var i, list = [], go = true;
      if (r.freq === 'DAILY') {
        var dm = base + p * r.interval * DAY, dd = new Date(dm);
        if (okMonth(dd.getUTCMonth() + 1) &&
            (!r.bymonthday.length || r.bymonthday.indexOf(dd.getUTCDate()) >= 0) &&
            (!r.byday.length || r.byday.some(function (b) { return b.dow === dd.getUTCDay(); }))) list.push(dm);
      } else if (r.freq === 'WEEKLY') {
        // Weeks start on WKST (Monday unless the rule says otherwise; Google writes WKST=SU).
        var weekStart = base - ((new Date(base).getUTCDay() - r.wkst + 7) % 7) * DAY + p * r.interval * 7 * DAY;
        var dows = r.byday.length ? r.byday.map(function (b) { return b.dow; }) : [new Date(base).getUTCDay()];
        for (i = 0; i < 7; i++) {
          var wd = weekStart + i * DAY;
          if (dows.indexOf(new Date(wd).getUTCDay()) >= 0 && okMonth(new Date(wd).getUTCMonth() + 1)) list.push(wd);
        }
        list = setpos(r, list);
      } else if (r.freq === 'MONTHLY') {
        var mIdx = (f[1] - 1) + p * r.interval, y = f[0] + Math.floor(mIdx / 12), mo = mIdx % 12 + 1;
        if (okMonth(mo)) list = setpos(r, monthDays(r, y, mo, f[2]).map(function (d) { return Date.UTC(y, mo - 1, d); }));
      } else {
        var yy = f[0] + p * r.interval, months = r.bymonth.length ? r.bymonth.slice().sort(function (a, b) { return a - b; }) : [f[1]];
        months.forEach(function (m) {
          list = list.concat(monthDays(r, yy, m, f[2]).map(function (d) { return Date.UTC(yy, m - 1, d); }));
        });
        list = setpos(r, list);
      }
      for (i = 0; i < list.length && go; i++) go = day(list[i]);
      if (!go) return;
    }
  }

  /* ---------- Calendar ---------- */

  function parse(text) {
    var root = components(text), cal = root.kids.filter(function (k) { return k.type === 'VCALENDAR'; })[0] || root;
    var zones = {}, events = [];
    cal.kids.forEach(function (k) {
      if (k.type === 'VTIMEZONE' && first(k, 'TZID')) zones[first(k, 'TZID').value] = readZone(k);
    });
    cal.kids.forEach(function (k) {
      if (k.type !== 'VEVENT') return;
      var start = parseDT(first(k, 'DTSTART'));
      if (!start) return;
      var e = {
        uid: first(k, 'UID') ? first(k, 'UID').value : '',
        title: first(k, 'SUMMARY') ? unescapeText(first(k, 'SUMMARY').value) : 'Event',
        start: start,
        end: parseDT(first(k, 'DTEND')),
        duration: first(k, 'DURATION') ? durationMs(first(k, 'DURATION').value) : 0,
        rule: first(k, 'RRULE') ? parseRule(first(k, 'RRULE').value) : null,
        badRule: !!first(k, 'RRULE') && !parseRule(first(k, 'RRULE').value),
        exdates: [],
        recurrenceId: parseDT(first(k, 'RECURRENCE-ID')),
        cancelled: first(k, 'STATUS') ? /^CANCELLED$/i.test(first(k, 'STATUS').value) : false
      };
      (k.props.EXDATE || []).forEach(function (p) {
        p.value.split(',').forEach(function (v) { var d = parseDT({ value: v, params: p.params }); if (d) e.exdates.push(d); });
      });
      events.push(e);
    });
    var name = first(cal, 'X-WR-CALNAME');
    return { name: name ? unescapeText(name.value) : '', events: events, zones: zones };
  }

  // Length of an event, kept as whole days for all-day events so DST can't shift their end.
  function lengthOf(e, zones) {
    var s = dtMs(e.start, zones);
    if (e.end) {
      var ms = dtMs(e.end, zones) - s;
      return e.start.kind === 'date' ? { days: Math.max(1, Math.round(ms / DAY)) } : { ms: Math.max(0, ms) };
    }
    if (e.duration) return e.start.kind === 'date' ? { days: Math.max(1, Math.round(e.duration / DAY)) } : { ms: e.duration };
    return e.start.kind === 'date' ? { days: 1 } : { ms: 0 };
  }

  function endFrom(startMs, len) {
    if (len.days === undefined) return startMs + len.ms;
    var d = new Date(startMs);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + len.days).getTime();
  }

  function expand(cal, fromMs, toMs_) {
    var zones = cal.zones || {}, out = [], moved = {};
    function keep(e, s, len) {
      var end = endFrom(s, len);
      if (s < toMs_ && (end > fromMs || s >= fromMs)) out.push({ start: s, end: end, allDay: e.start.kind === 'date', title: e.title, uid: e.uid });
    }
    (cal.events || []).forEach(function (e) {
      if (e.recurrenceId && e.uid) (moved[e.uid] = moved[e.uid] || {})[dtMs(e.recurrenceId, zones)] = true;
    });
    (cal.events || []).forEach(function (e) {
      try {
        if (e.badRule) e = { uid: e.uid, title: e.title, start: e.start, end: e.end, duration: e.duration, rule: null, exdates: e.exdates, cancelled: e.cancelled };
        var len = lengthOf(e, zones);
        if (e.recurrenceId || !e.rule) {
          if (!e.cancelled) keep(e, dtMs(e.start, zones), len);
          return;
        }
        if (e.cancelled) return;
        var skip = {}, mv = moved[e.uid] || {};
        e.exdates.forEach(function (x) { skip[dtMs(x, zones)] = true; });
        var reach = fromMs - (len.days !== undefined ? len.days * DAY : len.ms);
        eachStart(e.start, e.rule, zones, reach, function (ff, s) {
          if (s >= toMs_) return false;
          if (!skip[s] && !mv[s]) keep(e, s, len);
        });
      } catch (err) { /* one broken event never stops the rest */ }
    });
    out.sort(function (a, b) { return a.start - b.start || (a.title < b.title ? -1 : 1); });
    return out;
  }

  window.YingICal = { parse: parse, expand: expand };
})();
