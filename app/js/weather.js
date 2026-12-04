/* Weather from Open-Meteo (free, no key). One request covers all three cities.
   The last good response is cached so the cards still show something when offline. */
(function () {
  'use strict';

  var CITIES = [
    { name: 'Golden, CO', lat: 39.7555, lon: -105.2211 },
    { name: 'The Villages, FL', lat: 28.9342, lon: -81.9598 },
    { name: 'Cincinnati, OH', lat: 39.1031, lon: -84.5120 }
  ];
  var REFRESH_MS = 30 * 60 * 1000;
  var RETRY_MS = 5 * 60 * 1000;     // after a failed fetch, try again sooner
  var CACHE_KEY = 'yingtv.weather.v1';

  var cardsEl, statusEl, timer = null, lastOk = 0, lastFailed = false;

  function url(scheme) {
    return scheme + '://api.open-meteo.com/v1/forecast' +
      '?latitude=' + CITIES.map(function (c) { return c.lat; }).join(',') +
      '&longitude=' + CITIES.map(function (c) { return c.lon; }).join(',') +
      '&current=temperature_2m,weather_code,is_day' +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min' +
      '&temperature_unit=fahrenheit&timezone=auto&forecast_days=1';
  }

  // WMO weather code -> [label, icon]
  function describe(code) {
    if (code === 0) return ['Clear', 'clear'];
    if (code === 1) return ['Mostly clear', 'clear'];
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

  function fmtTime(ts) {
    var d = new Date(ts), h = d.getHours(), m = d.getMinutes();
    return ((h % 12) || 12) + ':' + (m < 10 ? '0' : '') + m + (h < 12 ? ' AM' : ' PM');
  }

  function render(list) {
    var html = '';
    CITIES.forEach(function (city, i) {
      var r = list && list[i];
      if (!r || !r.current) {
        html += '<div class="wx empty"><div class="city">' + city.name + '</div>' +
          '<div class="mid"><div class="temp">--</div>' + icon('cloud', 1) + '</div>' +
          '<div class="meta"><span class="cond">Waiting for weather…</span></div></div>';
        return;
      }
      var d = describe(r.current.weather_code);
      var hi = Math.round(r.daily.temperature_2m_max[0]);
      var lo = Math.round(r.daily.temperature_2m_min[0]);
      html += '<div class="wx"><div class="city">' + city.name + '</div>' +
        '<div class="mid"><div class="temp">' + Math.round(r.current.temperature_2m) + '<sup>°F</sup></div>' +
        icon(d[1], r.current.is_day) + '</div>' +
        '<div class="meta"><span class="cond">' + d[0] + '</span>' +
        '<span><span class="hi">' + hi + '°</span><span class="sep">/</span><span class="lo">' + lo + '°</span></span></div></div>';
    });
    cardsEl.innerHTML = html;
  }

  function renderStatus() {
    if (!lastOk) {
      statusEl.textContent = lastFailed ? 'Weather unavailable — will retry' : '';
      statusEl.className = 'weather-status' + (lastFailed ? ' offline' : '');
    } else if (lastFailed) {
      statusEl.textContent = 'Offline — showing weather from ' + fmtTime(lastOk);
      statusEl.className = 'weather-status offline';
    } else {
      statusEl.textContent = 'Updated ' + fmtTime(lastOk);
      statusEl.className = 'weather-status';
    }
  }

  function loadCache() {
    try {
      var c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
      if (c && c.data && c.ts) { lastOk = c.ts; render(c.data); return; }
    } catch (e) { /* ignore */ }
    render(null);
  }

  function schedule(ms) {
    clearTimeout(timer);
    timer = setTimeout(refresh, ms);
  }

  function refresh() { request('https'); }

  // Older TVs (roughly 2015–2017) may not trust current HTTPS certificates. Only for those,
  // fall back to plain http to the same weather host. Nothing else is ever contacted.
  function request(scheme) {
    var failed = function () { if (scheme === 'https') request('http'); else fail(); };
    var xhr = new XMLHttpRequest();
    xhr.open('GET', url(scheme), true);
    xhr.timeout = 15000;
    xhr.onload = function () {
      if (xhr.status !== 200) return failed();
      try {
        var data = JSON.parse(xhr.responseText);
        if (!Array.isArray(data)) data = [data];
        lastOk = Date.now();
        lastFailed = false;
        try { localStorage.setItem(CACHE_KEY, JSON.stringify({ ts: lastOk, data: data })); } catch (e) { /* ignore */ }
        render(data);
        renderStatus();
        schedule(REFRESH_MS);
      } catch (e) { failed(); }
    };
    xhr.onerror = xhr.ontimeout = failed;
    xhr.send();
  }

  function fail() {
    lastFailed = true;
    renderStatus();
    schedule(RETRY_MS);
  }

  window.YingWeather = {
    init: function () {
      cardsEl = document.getElementById('weather-cards');
      statusEl = document.getElementById('weather-status');
      loadCache();
      renderStatus();
      refresh();
    },
    // Called when the app comes back to the foreground; timers may have been paused.
    refreshIfStale: function () {
      if (Date.now() - lastOk > REFRESH_MS) refresh();
    }
  };
})();
