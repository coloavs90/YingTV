/* Weather from Open-Meteo (free, no key). One request covers every city and includes a
   5-day forecast plus sunrise/sunset, which the sky uses. Data is fetched in Celsius and
   converted for display. The last good response is cached so the cards still show something
   when offline. */
(function () {
  'use strict';

  var REFRESH_MS = 30 * 60 * 1000;
  var RETRY_MS = 5 * 60 * 1000;     // after a failed fetch, try again sooner
  var CACHE_KEY = 'yingtv.weather.v3';   // settings.js load() checks it too: change both together
  var DAY_MS = 24 * 60 * 60 * 1000;
  var WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  var S = window.YingSettings, N = window.YingNav, h = N.h;
  var cardsEl, statusEl, dotsEl, timer = null, lastOk = 0, lastFailed = false;
  var PAGE_SIZE = 3, page = 0;   // three cities on screen; 4-6 are a second page
  var data = {};          // cityKey -> Open-Meteo result
  var requestId = 0;
  var onRender = function () {};
  var redrawForecast = null;

  function cities() { return S.get().cities; }
  function cityKey(c) { return c.lat.toFixed(3) + ',' + c.lon.toFixed(3); }
  function citiesSig(list) { return list.map(cityKey).join('|'); }

  function url(scheme, list) {
    return scheme + '://api.open-meteo.com/v1/forecast' +
      '?latitude=' + list.map(function (c) { return c.lat; }).join(',') +
      '&longitude=' + list.map(function (c) { return c.lon; }).join(',') +
      '&current=temperature_2m,weather_code,is_day' +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset' +
      '&hourly=temperature_2m,precipitation_probability,weather_code,cloud_cover' +
      '&timezone=auto&forecast_days=5';
  }

  // WMO weather code -> [label, icon]
  function describe(code) {
    if (code === 0) return ['Clear', 'clear'];
    if (code === 1) return ['Mostly clear', 'mostly'];
    if (code === 2) return ['Partly cloudy', 'partly'];
    if (code === 3) return ['Overcast', 'cloud'];
    if (code === 45 || code === 48) return ['Fog', 'fog'];
    if (code >= 51 && code <= 57) return ['Drizzle', 'drizzle'];
    if (code === 66 || code === 67) return ['Freezing rain', 'rain'];
    if (code >= 61 && code <= 65) return [code === 65 ? 'Heavy rain' : 'Rain', 'rain'];
    if (code >= 71 && code <= 77) return ['Snow', 'snow'];
    if (code >= 80 && code <= 82) return ['Showers', 'rain'];
    if (code === 85 || code === 86) return ['Snow showers', 'snow'];
    if (code >= 95) return ['Thunderstorms', 'storm'];
    return ['—', 'cloud'];
  }

  var SUN = '<circle cx="40" cy="40" r="15" fill="#f5c46b"/>' +
    '<g stroke="#f5c46b" stroke-width="4" stroke-linecap="round">' +
    '<path d="M40 8v8M40 64v8M8 40h8M64 40h8M17 17l6 6M57 57l6 6M17 63l6-6M57 23l6-6"/></g>';
  var MOON = '<path d="M50 14a26 26 0 1 0 16 44A22 22 0 0 1 50 14z" fill="#dfe7f5"/>';
  var CLOUD = function (y, fill) {
    return '<path transform="translate(0 ' + y + ')" d="M24 58h34a13 13 0 0 0 1-26 18 18 0 0 0-34-4 14 14 0 0 0-1 30z" fill="' + (fill || '#c9d3df') + '"/>';
  };

  function icon(kind, isDay) {
    var body;
    switch (kind) {
      case 'clear': body = isDay ? SUN : MOON; break;
      case 'mostly':   // the full sun or moon, a small cloud in front at the lower right
        body = '<g transform="translate(-6 -6)">' + (isDay ? SUN : MOON) + '</g>' +
          '<g transform="translate(32 34) scale(.6)">' + CLOUD(0) + '</g>';
        break;
      case 'partly':
        body = '<g transform="translate(14 -10) scale(.7)">' + (isDay ? SUN : MOON) + '</g>' + CLOUD(4);
        break;
      case 'cloud': body = CLOUD(-4); break;
      case 'fog':
        body = CLOUD(-12, '#aeb8c6') + '<g stroke="#aeb8c6" stroke-width="4" stroke-linecap="round"><path d="M14 58h52M22 68h40"/></g>';
        break;
      case 'drizzle':
        body = CLOUD(-12) + '<g fill="#7fb8ff"><circle cx="30" cy="60" r="3"/><circle cx="44" cy="66" r="3"/><circle cx="56" cy="58" r="3"/></g>';
        break;
      case 'rain':
        body = CLOUD(-12) + '<g stroke="#7fb8ff" stroke-width="4" stroke-linecap="round"><path d="M28 56l-4 12M42 56l-4 12M56 56l-4 12"/></g>';
        break;
      case 'snow':
        body = CLOUD(-12) + '<g fill="#eef4ff"><circle cx="28" cy="60" r="4"/><circle cx="42" cy="68" r="4"/><circle cx="56" cy="60" r="4"/></g>';
        break;
      case 'storm':
        body = CLOUD(-12, '#9aa6b6') + '<path d="M42 50l-10 16h9l-5 12 14-18h-9l5-10z" fill="#f5c46b"/>';
        break;
      default: body = CLOUD(-4);
    }
    return '<svg class="ico" viewBox="0 0 80 80">' + body + '</svg>';
  }

  /* ---------- Dates and times in each city's own time zone ---------- */

  // "2026-12-04T07:05" in a city with the given UTC offset -> epoch ms
  function localToEpoch(str, offSec) {
    var m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)/.exec(str || '');
    if (!m) return NaN;
    return Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5]) - (offSec || 0) * 1000;
  }

  function localClock(str) {
    var m = /T(\d\d):(\d\d)/.exec(str || '');
    return m ? S.timeText(+m[1], +m[2]) : '—';
  }

  // Index of "today" (in the city's time zone) within the daily arrays; 0 if not found.
  function todayIndex(r) {
    var today = new Date(Date.now() + (r.utc_offset_seconds || 0) * 1000).toISOString().slice(0, 10);
    var i = r.daily && r.daily.time ? r.daily.time.indexOf(today) : -1;
    return i < 0 ? 0 : i;
  }

  function dayLabel(dateStr, isToday) {
    var p = dateStr.split('-'), d = new Date(Date.UTC(+p[0], p[1] - 1, +p[2]));
    return { name: isToday ? 'Today' : WEEKDAYS[d.getUTCDay()], date: MONTHS[d.getUTCMonth()] + ' ' + d.getUTCDate() };
  }

  /* ---------- Rain and snow coming soon ---------- */

  var HOUR_MS = 60 * 60 * 1000;
  var RAIN_WINDOW_MS = 12 * HOUR_MS;
  var RAIN_CHANCE = 50;   // percent: the first hour at or above this, with a precipitation code, is "the start"

  function isPrecip(code) {
    return (code >= 51 && code <= 67) || (code >= 71 && code <= 77) || (code >= 80 && code <= 86) || code >= 95;
  }

  function precipWord(code) {
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'Snow';
    return code >= 95 ? 'Storms' : 'Rain';
  }

  // When it is dry now but precipitation is likely within 12 hours: { word, at (ms), now }.
  // `now` means the hour has already started. Hours are read in the city's own time zone.
  function rainSoon(city, nowMs) {
    var r = city && data[cityKey(city)];
    if (!r || !r.hourly || !r.hourly.time || !r.current || isPrecip(r.current.weather_code)) return null;
    var off = r.utc_offset_seconds || 0, now = typeof nowMs === 'number' ? nowMs : Date.now();
    var hr = r.hourly;
    if (!Array.isArray(hr.time) || !Array.isArray(hr.precipitation_probability) || !Array.isArray(hr.weather_code)) return null;
    for (var i = 0; i < hr.time.length; i++) {
      var t = localToEpoch(hr.time[i], off);
      if (!isFinite(t) || t + HOUR_MS <= now) continue;
      if (t >= now + RAIN_WINDOW_MS) break;
      if (typeof hr.precipitation_probability[i] === 'number' && hr.precipitation_probability[i] >= RAIN_CHANCE && isPrecip(hr.weather_code[i])) {
        return { word: precipWord(hr.weather_code[i]), at: t, now: t <= now };
      }
    }
    return null;
  }

  function rainText(city, nowMs) {
    var rs = rainSoon(city, nowMs);
    if (!rs) return '';
    if (rs.now) return rs.word + ' soon';
    var d = new Date(rs.at + (data[cityKey(city)].utc_offset_seconds || 0) * 1000);
    return rs.word + ' at ' + S.timeText(d.getUTCHours(), d.getUTCMinutes());
  }

  // The next `count` hours from the one now, in the city's own time zone:
  // [{ label: '3 PM' or '15:00', temp (converted), rain: percent or null }]. [] without hourly data.
  function hours(city, nowMs, count) {
    var r = city && data[cityKey(city)], out = [];
    if (!r || !r.hourly || !Array.isArray(r.hourly.time) || !Array.isArray(r.hourly.temperature_2m)) return out;
    var off = r.utc_offset_seconds || 0, now = typeof nowMs === 'number' ? nowMs : Date.now(), hr = r.hourly;
    for (var i = 0; i < hr.time.length && out.length < count; i++) {
      var t = localToEpoch(hr.time[i], off);
      if (!isFinite(t) || t + HOUR_MS <= now || typeof hr.temperature_2m[i] !== 'number') continue;
      var hh = new Date(t + off * 1000).getUTCHours();
      var rain = Array.isArray(hr.precipitation_probability) ? hr.precipitation_probability[i] : null;
      out.push({
        label: S.get().clock === '24' ? (hh < 10 ? '0' : '') + hh + ':00' : ((hh % 12) || 12) + ' ' + (hh < 12 ? 'AM' : 'PM'),
        temp: S.temp(hr.temperature_2m[i]),
        rain: typeof rain === 'number' ? rain : null
      });
    }
    return out;
  }

  /* Cloud cover over a stretch of tonight (the Night sky scene): the hours from `fromMs` to `toMs`
     that the forecast covers, as [{ t (ms), cover (percent) }]. [] without the data (an older cache). */
  function clouds(city, fromMs, toMs) {
    var r = city && data[cityKey(city)], out = [];
    if (!r || !r.hourly || !Array.isArray(r.hourly.time) || !Array.isArray(r.hourly.cloud_cover)) return out;
    var off = r.utc_offset_seconds || 0, hr = r.hourly;
    for (var i = 0; i < hr.time.length; i++) {
      var t = localToEpoch(hr.time[i], off);
      if (!isFinite(t) || t + HOUR_MS <= fromMs || t >= toMs || typeof hr.cloud_cover[i] !== 'number') continue;
      out.push({ t: t, cover: hr.cloud_cover[i] });
    }
    return out;
  }

  /* ---------- Alerts (alerts.js): what a city's card, the status line and the forecast screen show ---------- */

  var TIER_VALUE = { warning: 3, watch: 2, advisory: 1 };
  var TIER_WORD = { warning: 'Warning', watch: 'Watch', advisory: 'Advisory' };
  var shownSig = '';   // which alerts the cards were last drawn with

  function anyAlerts() { return cities().some(function (c) { return alertsFor(c).length > 0; }); }
  function alertsFor(city) { return window.YingAlerts ? window.YingAlerts.forCity(city) : []; }

  function alertSig() {
    return cities().map(function (c) { return alertsFor(c).map(function (a) { return a.id; }).join(','); }).join('|');
  }

  // "until 4:00 PM", or "until Sun 6:00 PM" on another day; in the city's own time zone.
  function untilText(city, endsMs, nowMs) {
    var r = city && data[cityKey(city)];
    var off = r && typeof r.utc_offset_seconds === 'number' ? r.utc_offset_seconds : -new Date().getTimezoneOffset() * 60;
    var e = new Date(endsMs + off * 1000), n = new Date((typeof nowMs === 'number' ? nowMs : Date.now()) + off * 1000);
    var sameDay = e.getUTCFullYear() === n.getUTCFullYear() && e.getUTCMonth() === n.getUTCMonth() && e.getUTCDate() === n.getUTCDate();
    return 'until ' + (sameDay ? '' : WEEKDAYS[e.getUTCDay()] + ' ') + S.timeText(e.getUTCHours(), e.getUTCMinutes());
  }

  // "Tornado Warning · Golden · until 4:00 PM · +2 more": the most serious Warning in any city, or ''.
  // Ambient mode and the full-screen scenes show it under the clock.
  function warningLine() {
    var t = window.YingAlerts && window.YingAlerts.topWarning(cities());
    if (!t) return '';
    var text = t.alert.event + ' \u00b7 ' + t.city.name.split(',')[0];
    if (t.alert.until) text += ' \u00b7 ' + untilText(t.city, t.alert.until);
    if (t.more) text += ' \u00b7 +' + t.more + ' more';
    return text;
  }

  // The most serious alert among the cities on the page that is not showing: { alert, city } or null.
  function offPageAlert() {
    var best = null;
    cities().forEach(function (c, i) {
      if (Math.floor(i / PAGE_SIZE) === page) return;
      var a = alertsFor(c)[0];
      if (!a) return;
      var v = TIER_VALUE[a.tier] * 10 + a.severity;
      if (!best || v > best.v) best = { alert: a, city: c, v: v };
    });
    return best;
  }

  /* ---------- Cards ---------- */

  // The time right now in a city with the given UTC offset, as the clock setting writes it.
  function localNow(offSec) {
    var d = new Date(Date.now() + offSec * 1000);
    return S.timeText(d.getUTCHours(), d.getUTCMinutes());
  }

  // Called each minute by the clock: moves every card's local time on.
  function tickLocal() {
    if (!cardsEl) return;
    [].forEach.call(cardsEl.querySelectorAll('.local'), function (el) {
      if (typeof el.yingOffset === 'number') el.textContent = localNow(el.yingOffset);
    });
    [].forEach.call(cardsEl.querySelectorAll('.cond'), function (el) {
      if (typeof el.yingIdx === 'number') el.textContent = rainText(cities()[el.yingIdx]) || el.yingBase;
    });
    if (alertSig() !== shownSig) render();   // an alert has ended (or begun), even with no network
    else if (window.YingAlerts && window.YingAlerts.stale()) renderStatus();
  }

  function tempEl(c, cls) {
    return h('div', { class: cls || 'temp' }, [String(S.temp(c)), h('sup', { text: S.unit() })]);
  }

  function hiLo(r, i) {
    return h('span', { class: 'hilo' }, [
      h('span', { class: 'hi', text: S.temp(r.daily.temperature_2m_max[i]) + '°' }),
      h('span', { class: 'sep', text: '/' }),
      h('span', { class: 'lo', text: S.temp(r.daily.temperature_2m_min[i]) + '°' })
    ]);
  }

  function pages() { return Math.max(1, Math.ceil(cities().length / PAGE_SIZE)); }

  // Shows page n of the cities (only that page is in the layout), clamped to one that has cities.
  function setPage(n) {
    page = Math.max(0, Math.min(n, pages() - 1));
    [].forEach.call(cardsEl.children, function (row, i) {
      row.classList.toggle('pg-off', Math.floor(i / PAGE_SIZE) !== page);
    });
    dotsEl.textContent = pages() > 1 ? (page ? '\u25cb \u25cf \u25b2' : '\u25cf \u25cb \u25bc') : '';   // the arrow: Up/Down changes page
    if (statusEl) renderStatus();
  }

  function render() {
    var list = cities();
    shownSig = alertSig();
    cardsEl.innerHTML = '';
    cardsEl.parentNode.style.display = list.length ? '' : 'none';
    list.forEach(function (city, i) {
      var r = data[cityKey(city)];
      var card = h('div', {
        class: 'wx nav-item' + (r ? '' : ' empty'),
        'data-nav-id': 'wx' + i,
        onselect: function () { openForecast(i); }
      });
      // The city's own time beside its name, once the weather has told us its UTC offset.
      var local = h('span', { class: 'local' });
      if (r && typeof r.utc_offset_seconds === 'number') { local.yingOffset = r.utc_offset_seconds; local.textContent = localNow(r.utc_offset_seconds); }
      card.appendChild(h('div', { class: 'top' }, [h('span', { class: 'city', text: city.name }), local]));
      if (!r || !r.current) {
        // No icon without data: a cloud here would read as a real forecast. The status line
        // under the cards says why, once, rather than every card repeating it.
        card.appendChild(h('div', { class: 'mid' }, h('div', { class: 'temp', text: '--' })));
        // After a first load, a city still without data (just added, or missing from the
        // answer) explains itself, since the status line then speaks for the others.
        card.appendChild(h('div', { class: 'meta' }, lastOk ? h('span', { class: 'cond', text: lastFailed ? 'No connection' : 'Loading…' }) : null));
      } else {
        var d = describe(r.current.weather_code);
        card.appendChild(h('div', { class: 'mid' }, [tempEl(r.current.temperature_2m), h('span', { html: icon(d[1], r.current.is_day) })]));
        var al = alertsFor(city), condEl;
        if (al.length) {
          // An alert takes the condition's place (the card keeps its size), then the rain line.
          condEl = h('span', { class: 'cond has-chip' }, h('span', { class: 'wx-chip ' + al[0].tier }, [
            h('span', { class: 'wx-chip-name', text: al[0].event }),
            al.length > 1 ? h('span', { class: 'wx-chip-more', text: ' +' + (al.length - 1) }) : null   // never cut: the name gives way
          ]));
        } else {
          condEl = h('span', { class: 'cond', text: rainText(city) || d[0] });
          condEl.yingIdx = i; condEl.yingBase = d[0];   // tickLocal keeps the rain text current
        }
        card.appendChild(h('div', { class: 'meta' }, [condEl, hiLo(r, todayIndex(r))]));
      }
      // One card per row: Up and Down move between them.
      cardsEl.appendChild(h('div', { class: 'wx-row nav-row' }, card));
    });
    setPage(page);
    renderStatus();
    onRender();
    if (redrawForecast) redrawForecast();
  }

  function renderStatus() {
    var when = lastOk ? S.dateTimeText(new Date(lastOk)) : '';
    var off = offPageAlert();
    if (off) {   // a city on the other page is under an alert: the page showing says so
      statusEl.parentNode.classList.toggle('no-data', !lastOk);
      statusEl.textContent = TIER_WORD[off.alert.tier] + ' in ' + off.city.name.split(',')[0];
      statusEl.className = 'weather-status alert-' + off.alert.tier;
      return;
    }
    // With no data at all, the status stays up even while a card is highlighted (style.css).
    statusEl.parentNode.classList.toggle('no-data', !lastOk);
    if (!cities().length) {
      statusEl.textContent = '';
      statusEl.className = 'weather-status';
    } else if (!lastOk) {
      // Nothing to show yet: the cards are blank, and this says why.
      statusEl.textContent = lastFailed ? 'No connection · retrying soon' : 'Loading weather…';
      statusEl.className = 'weather-status' + (lastFailed ? ' offline' : '');
    } else if (lastFailed) {
      statusEl.textContent = 'Offline · weather from ' + when;   // short: the column is 470px
      statusEl.className = 'weather-status offline';
    } else {
      statusEl.textContent = 'Updated ' + when;
      statusEl.className = 'weather-status';
    }
  }

  /* ---------- 5-day forecast overlay ---------- */

  function forecastBody(panel, i) {
    var list = cities(), city = list[i], r = city && data[cityKey(city)];
    var many = list.length > 1;
    panel.innerHTML = '';

    var prev = h('span', { class: 'fc-arrow' + (many ? '' : ' off'), text: '‹' });
    var next = h('span', { class: 'fc-arrow' + (many ? '' : ' off'), text: '›' });
    prev.addEventListener('click', function () { step(-1); });
    next.addEventListener('click', function () { step(1); });
    panel.appendChild(h('div', { class: 'fc-head' }, [prev, h('h2', { text: city ? city.name : '' }), next]));

    if (!r || !r.daily || !r.current) {
      panel.appendChild(h('p', { class: 'fc-empty', text: "The forecast hasn't loaded yet. It will appear once the TV is online." }));
    } else {
      var now = describe(r.current.weather_code), t = todayIndex(r);
      panel.appendChild(h('div', { class: 'fc-now' }, [
        h('span', { text: 'Now ' + S.temp(r.current.temperature_2m) + S.unit() + ' · ' + now[0] }),
        h('span', { class: 'fc-sun', text: 'Sunrise ' + localClock(r.daily.sunrise[t]) + '  ·  Sunset ' + localClock(r.daily.sunset[t]) })
      ]));
      var al = alertsFor(city);
      // The panel's top is the same for every city, so paging between them never makes it jump.
      panel.classList.toggle('with-alerts', anyAlerts());
      if (al.length) {
        var box = h('div', { class: 'fc-alerts' });
        al.slice(0, 3).forEach(function (a) {
          box.appendChild(h('div', { class: 'fc-alert' }, [
            h('span', { class: 'wx-chip ' + a.tier }, h('span', { class: 'wx-chip-name', text: a.event })),
            h('span', { class: 'fc-ahead', text: a.headline }),
            h('span', { class: 'fc-awhen', text: a.until ? untilText(city, a.until) : '' })
          ]));
        });
        if (al.length > 3) box.appendChild(h('div', { class: 'fc-alert-more', text: '+' + (al.length - 3) + ' more' }));
        panel.appendChild(box);
      }
      var days = h('div', { class: 'fc-days' });
      for (var k = t; k < r.daily.time.length && k < t + 5; k++) {
        var d = describe(r.daily.weather_code[k]), lbl = dayLabel(r.daily.time[k], k === t);
        var rain = r.daily.precipitation_probability_max ? r.daily.precipitation_probability_max[k] : null;
        var what = d[1] === 'snow' ? 'Snow ' : 'Rain ';
        days.appendChild(h('div', { class: 'fc-day' + (k === t ? ' today' : '') }, [
          h('div', { class: 'fc-name', text: lbl.name }),
          h('div', { class: 'fc-date', text: lbl.date }),
          h('div', { class: 'fc-ico', html: icon(d[1], 1) }),
          h('div', { class: 'fc-cond', text: d[0] }),
          hiLo(r, k),
          h('div', { class: 'fc-rain', text: rain === null || rain === undefined ? ' ' : what + rain + '%' })
        ]));
      }
      panel.appendChild(days);
      var hrs = hours(city, Date.now(), 12);
      if (hrs.length) {
        panel.appendChild(h('div', { class: 'fc-hours' }, hrs.map(function (x) {
          return h('div', { class: 'fc-hour' }, [
            h('div', { class: 'fc-hlabel', text: x.label }),
            h('div', { class: 'fc-htemp', text: x.temp + '°' }),
            h('div', { class: 'fc-hrain', text: x.rain !== null && x.rain >= 10 ? x.rain + '%' : ' ' })
          ]);
        })));
      }
    }
    if (!r || !r.daily || !r.current) panel.classList.toggle('with-alerts', anyAlerts());
    var YA = window.YingAlerts, foot = (many ? '◀ ▶ other cities  ·  ' : '') + 'Back to close';
    if (YA && YA.stale()) foot += '  ·  Alerts not checked' + (YA.lastOk() ? ' since ' + S.dateTimeText(new Date(YA.lastOk())) : '');
    panel.appendChild(h('p', { class: 'fc-foot', text: foot }));

    function step(dir) { if (many) { cur = (i + dir + list.length) % list.length; forecastBody(panel, cur); } }
  }

  var cur = 0;
  function openForecast(i) {
    cur = i;
    var panel = h('div', { class: 'panel fc' });
    var overlay = h('div', { class: 'overlay' }, panel);
    redrawForecast = function () {
      if (cur >= cities().length) { N.pop(); return; }
      forecastBody(panel, cur);
    };
    forecastBody(panel, cur);
    N.openOverlay(overlay, {
      onKey: function (code) {
        var n = cities().length;
        if ((code === N.KEY.LEFT || code === N.KEY.RIGHT) && n > 1) {
          cur = (cur + (code === N.KEY.RIGHT ? 1 : -1) + n) % n;
          forecastBody(panel, cur);
          return true;
        }
        if (code === N.KEY.ENTER) { N.pop(); return true; }
        return false;
      },
      onClose: function () { redrawForecast = null; }
    });
  }

  /* ---------- Sunrise / sunset for the sky (first city) ---------- */

  function sun() {
    var c = cities()[0], r = c && data[cityKey(c)];
    if (!r || !r.daily || !r.daily.sunrise || !r.daily.sunset) return null;
    var off = r.utc_offset_seconds || 0, now = Date.now(), best = null, bestD = Infinity;
    for (var k = 0; k < r.daily.sunrise.length; k++) {
      var rise = localToEpoch(r.daily.sunrise[k], off), set = localToEpoch(r.daily.sunset[k], off);
      if (!isFinite(rise) || !isFinite(set) || set <= rise) continue;
      var d = Math.abs(now - (rise + set) / 2);
      if (d < bestD) { bestD = d; best = { rise: rise, set: set }; }
    }
    if (!best) return null;
    // If the cached data is from another day, sunrise and sunset barely move: shift to today.
    var shift = Math.round((now - (best.rise + best.set) / 2) / DAY_MS) * DAY_MS;
    return { sunrise: best.rise + shift, sunset: best.set + shift };
  }

  /* ---------- Fetching ---------- */

  function loadCache() {
    try {
      var c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
      if (c && c.data && c.ts) { lastOk = c.ts; data = c.data; }
    } catch (e) { /* ignore */ }
  }

  function saveCache() {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ ts: lastOk, data: data })); } catch (e) { /* ignore */ }
  }

  function schedule(ms) {
    clearTimeout(timer);
    timer = setTimeout(refresh, ms);
  }

  function refresh() {
    var list = cities().slice();
    clearTimeout(timer);
    if (!list.length) return;
    request('https', list, ++requestId);
  }

  // Older TVs (roughly 2015–2017) may not trust current HTTPS certificates. Only for those,
  // fall back to plain http to the same weather host. Nothing else is ever contacted.
  function request(scheme, list, id) {
    var failed = function () {
      if (id !== requestId) return;
      if (scheme === 'https') request('http', list, id); else fail();
    };
    var xhr = new XMLHttpRequest();
    xhr.open('GET', url(scheme, list), true);
    xhr.timeout = 15000;
    xhr.onload = function () {
      if (id !== requestId) return;
      if (xhr.status !== 200) return failed();
      try {
        var res = JSON.parse(xhr.responseText);
        if (!Array.isArray(res)) res = [res];
        var next = {};
        list.forEach(function (c, i) { if (res[i] && res[i].current) next[cityKey(c)] = res[i]; });
        data = next;
        lastOk = Date.now();
        lastFailed = false;
        saveCache();
        render();
        schedule(REFRESH_MS);
      } catch (e) { failed(); }
    };
    xhr.onerror = xhr.ontimeout = failed;
    xhr.send();
  }

  function fail() {
    lastFailed = true;
    if (lastOk) renderStatus(); else render();   // with no data yet, the status line says "No connection"
    schedule(RETRY_MS);
  }

  window.YingWeather = {
    init: function (opts) {
      cardsEl = document.getElementById('weather-cards');
      statusEl = document.getElementById('weather-status');
      dotsEl = document.getElementById('weather-dots');
      if (opts && opts.onRender) onRender = opts.onRender;
      loadCache();
      render();
      refresh();
      if (window.YingAlerts) window.YingAlerts.onUpdate(function () {
        if (alertSig() !== shownSig) render(); else if (redrawForecast) redrawForecast();
      });
      S.onChange(function (now, prev) {
        if (citiesSig(now.cities) !== citiesSig(prev.cities)) { lastFailed = false; render(); refresh(); }
        else if (now.units !== prev.units || now.clock !== prev.clock) render();
      });
    },
    // Called when the app comes back to the foreground; timers may have been paused.
    refreshIfStale: function () {
      if (Date.now() - lastOk > REFRESH_MS) refresh();
    },
    sun: sun,
    tick: tickLocal,
    cityKey: cityKey,
    rainSoon: rainSoon,
    rainText: rainText,
    hours: hours,
    clouds: clouds,
    untilText: untilText,
    offsetFor: function (city) { var r = city && data[cityKey(city)]; return r && typeof r.utc_offset_seconds === 'number' ? r.utc_offset_seconds : null; },
    warningLine: warningLine,
    PAGE_SIZE: PAGE_SIZE,
    page: function () { return page; },
    setPage: function (n) { setPage(n); onRender(); }
  };
})();
