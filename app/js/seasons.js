/* Seasonal touches: snow on the far peaks in winter, fireworks on the nights of July 4th and
   New Year's Eve, and a countdown under the date to the next big holiday. All can be turned
   off in Settings (Display: Seasonal touches). Everything runs on the TV's own clock. */
(function () {
  'use strict';

  var DAY = 24 * 60 * 60 * 1000;
  var COUNTDOWN_DAYS = 30;
  var BURST_EVERY = 3500, BURST_LIFE = 1600, SPARKS = 14;
  var COLORS = ['#ffd166', '#ff6b6b', '#7fd1ff', '#9cff8f', '#ffffff', '#d7a6ff'];

  function at(y, m, d) { return new Date(y, m, d); }
  function nth(y, m, weekday, n) {   // the nth (1-based) weekday of a month
    var first = at(y, m, 1).getDay();
    return at(y, m, 1 + ((weekday - first + 7) % 7) + (n - 1) * 7);
  }
  function easter(y) {   // anonymous Gregorian algorithm
    var a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
    var f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), hh = (19 * a + b - d - g + 15) % 30;
    var i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - hh - k) % 7, m = Math.floor((a + 11 * hh + 22 * l) / 451);
    var month = Math.floor((hh + l - 7 * m + 114) / 31), day = ((hh + l - 7 * m + 114) % 31) + 1;
    return at(y, month - 1, day);
  }

  function holidays(y) {
    return [
      { name: "New Year's Day", greet: 'Happy New Year', date: at(y, 0, 1) },
      { name: "Valentine's Day", greet: "Happy Valentine's Day", date: at(y, 1, 14) },
      { name: 'Easter', greet: 'Happy Easter', date: easter(y) },
      { name: '4th of July', greet: 'Happy 4th of July', date: at(y, 6, 4) },
      { name: 'Halloween', greet: 'Happy Halloween', date: at(y, 9, 31) },
      { name: 'Thanksgiving', greet: 'Happy Thanksgiving', date: nth(y, 10, 4, 4) },
      { name: 'Christmas', greet: 'Merry Christmas', date: at(y, 11, 25) }
    ];
  }

  function midnight(ms) { var d = new Date(ms); return at(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); }

  // "Christmas in 20 days", "Christmas is tomorrow", "Merry Christmas" on the day, or ''.
  function countdown(now) {
    var today = midnight(now), y = new Date(now).getFullYear();
    var list = holidays(y).concat(holidays(y + 1));
    for (var i = 0; i < list.length; i++) {
      var days = Math.round((list[i].date.getTime() - today) / DAY);
      if (days < 0) continue;
      if (days > COUNTDOWN_DAYS) return '';
      if (days === 0) return list[i].greet;
      if (days === 1) return list[i].name + ' is tomorrow';
      return list[i].name + ' in ' + days + ' days';
    }
    return '';
  }

  // December 1 through March 15.
  function winter(now) {
    var d = new Date(now), m = d.getMonth();
    return m === 11 || m === 0 || m === 1 || (m === 2 && d.getDate() <= 15);
  }

  // From sunset to midnight on July 4th; from sunset on December 31st to 1 AM on January 1st.
  // sun is { sunrise, sunset } for today (YingWeather.sun()), or null for a typical sunset.
  function fireworks(now, sun) {
    var d = new Date(now), m = d.getMonth(), day = d.getDate();
    if (m === 0 && day === 1) return d.getHours() < 1;
    var july = m === 6 && day === 4, nye = m === 11 && day === 31;
    if (!july && !nye) return false;
    var set = sun && sun.sunset && midnight(sun.sunset) === midnight(now) ? sun.sunset
      : at(d.getFullYear(), m, day).getTime() + (july ? 20.5 : 17) * 60 * 60 * 1000;
    return now >= set;
  }

  /* ---------- Fireworks layer ---------- */
  var layer = null, timer = null;

  function burst() {
    if (!layer) return;
    var b = document.createElement('div'), color = COLORS[Math.floor(Math.random() * COLORS.length)];
    b.className = 'burst';
    b.style.left = Math.round(260 + Math.random() * 1400) + 'px';
    b.style.top = Math.round(90 + Math.random() * 330) + 'px';
    for (var i = 0; i < SPARKS; i++) {
      var arm = document.createElement('div'), spark = document.createElement('div'), r = 'rotate(' + Math.round(i * 360 / SPARKS) + 'deg)';
      arm.className = 'arm';
      arm.style.webkitTransform = arm.style.transform = r;
      spark.className = 'spark';
      spark.style.backgroundColor = color;
      arm.appendChild(spark);
      b.appendChild(arm);
    }
    layer.appendChild(b);
    setTimeout(function () { if (b.parentNode) b.parentNode.removeChild(b); }, BURST_LIFE);
  }

  function startFireworks() {
    if (timer) return;
    burst();
    timer = setInterval(burst, BURST_EVERY);
  }
  function stopFireworks() {
    if (timer) { clearInterval(timer); timer = null; }
    if (layer) layer.innerHTML = '';
  }

  /* Called every minute, when settings change, and when a scene starts or stops. */
  function update() {
    var now = Date.now(), on = window.YingSettings.get().seasonal;
    layer = layer || document.getElementById('fireworks');
    var cd = document.getElementById('countdown');
    if (cd) cd.textContent = on ? countdown(now) : '';
    window.YingScenery.setSnowcaps(on && winter(now));
    var scene = window.YingScenes && window.YingScenes.current();
    if (on && !document.hidden && !scene && fireworks(now, window.YingWeather.sun())) startFireworks();
    else stopFireworks();
  }

  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', function () { if (layer) update(); });

  window.YingSeasons = {
    holidays: holidays,
    countdown: countdown,
    winter: winter,
    fireworks: fireworks,
    update: update
  };
})();
