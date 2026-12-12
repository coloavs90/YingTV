/* Tonight's sky, worked out on the TV from the date and the first city's position: no network.
   Planet positions use Paul Schlyter's low-precision orbital elements ("How to compute planetary
   positions"), good to a degree or two, which is plenty for "low in the southwest after dark".
   Meteor showers are a table of yearly peaks (International Meteor Organization calendar).
   Times are the TV's own clock, like the rest of the home screen. */
(function () {
  'use strict';

  var RAD = Math.PI / 180, DEG = 180 / Math.PI;
  var MIN = 60000, HOUR = 3600000, DAY = 86400000;
  var STEP = 10 * MIN;            // sampling step over the night
  var DARK_SUN = -6;              // the Sun below this: dark enough to see planets (civil twilight's end)
  var MIN_ALT = 8;                // a planet lower than this is lost in haze and trees
  var HORIZON = -0.57;            // rises and sets: the air bends light over the horizon by about this much
  var DIRS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];

  function rev(x) { return x - Math.floor(x / 360) * 360; }
  function sind(x) { return Math.sin(x * RAD); }
  function cosd(x) { return Math.cos(x * RAD); }

  // Days since 2000 Jan 0.0 UT, the epoch Schlyter's elements are written for.
  function dayNum(ms) { return ms / DAY + 2440587.5 - 2451543.5; }

  // [N, i, w, a, e, M], each a [value at d=0, change per day]
  var ELEMENTS = {
    mercury: [[48.3313, 3.24587e-5], [7.0047, 5.00e-8], [29.1241, 1.01444e-5], [0.387098, 0], [0.205635, 5.59e-10], [168.6562, 4.0923344368]],
    venus:   [[76.6799, 2.46590e-5], [3.3946, 2.75e-8], [54.8910, 1.38374e-5], [0.723330, 0], [0.006773, -1.302e-9], [48.0052, 1.6021302244]],
    mars:    [[49.5574, 2.11081e-5], [1.8497, -1.78e-8], [286.5016, 2.92961e-5], [1.523688, 0], [0.093405, 2.516e-9], [18.6021, 0.5240207766]],
    jupiter: [[100.4542, 2.76854e-5], [1.3030, -1.557e-7], [273.8777, 1.64505e-5], [5.20256, 0], [0.048498, 4.469e-9], [19.8950, 0.0830853001]],
    saturn:  [[113.6634, 2.38980e-5], [2.4886, -1.081e-7], [339.3939, 2.97661e-5], [9.55475, 0], [0.055546, -9.499e-9], [316.9670, 0.0334442282]]
  };

  var PLANETS = [   // brightest first; the hint helps someone find it without a chart
    { id: 'venus', name: 'Venus', hint: 'Brilliant white, the brightest point in the sky' },
    { id: 'jupiter', name: 'Jupiter', hint: 'Bright and steady, cream colored' },
    { id: 'mars', name: 'Mars', hint: 'Orange-red, does not twinkle' },
    { id: 'saturn', name: 'Saturn', hint: 'Pale gold, steady' },
    { id: 'mercury', name: 'Mercury', hint: 'Small and low in twilight: hard to spot' }
  ];

  function el(name, d) {
    var e = ELEMENTS[name];
    return e.map(function (p) { return p[0] + p[1] * d; });
  }

  // Eccentric anomaly by Newton's method (degrees in, degrees out).
  function kepler(M, e) {
    var E = M + e * DEG * sind(M) * (1 + e * cosd(M)), k;
    for (k = 0; k < 6; k++) E = E - (E - e * DEG * sind(E) - M) / (1 - e * cosd(E));
    return E;
  }

  // The Sun's ecliptic longitude (degrees) and distance (AU).
  function sunEcl(d) {
    var w = 282.9404 + 4.70935e-5 * d, e = 0.016709 - 1.151e-9 * d, M = rev(356.0470 + 0.9856002585 * d);
    var E = kepler(M, e), xv = cosd(E) - e, yv = Math.sqrt(1 - e * e) * sind(E);
    return { lon: rev(Math.atan2(yv, xv) * DEG + w), r: Math.sqrt(xv * xv + yv * yv) };
  }

  // A planet's heliocentric ecliptic x, y, z (AU).
  function helio(name, d) {
    var p = el(name, d), N = p[0], i = p[1], w = p[2], a = p[3], e = p[4], M = rev(p[5]);
    var E = kepler(M, e), xv = a * (cosd(E) - e), yv = a * Math.sqrt(1 - e * e) * sind(E);
    var v = Math.atan2(yv, xv) * DEG, r = Math.sqrt(xv * xv + yv * yv), vw = v + w;
    var x = r * (cosd(N) * cosd(vw) - sind(N) * sind(vw) * cosd(i));
    var y = r * (sind(N) * cosd(vw) + cosd(N) * sind(vw) * cosd(i));
    var z = r * sind(vw) * sind(i);
    if (name === 'jupiter' || name === 'saturn') {   // the two giants pull on each other: the largest term
      var Mj = rev(19.8950 + 0.0830853001 * d), Ms = rev(316.9670 + 0.0334442282 * d);
      var dl = name === 'jupiter' ? -0.332 * sind(2 * Mj - 5 * Ms - 67.6) : 0.812 * sind(2 * Mj - 5 * Ms - 67.6);
      var lon = Math.atan2(y, x) * DEG + dl, lat = Math.atan2(z, Math.sqrt(x * x + y * y)) * DEG;
      x = r * cosd(lon) * cosd(lat); y = r * sind(lon) * cosd(lat); z = r * sind(lat);
    }
    return { x: x, y: y, z: z };
  }

  // Right ascension and declination (degrees) from geocentric ecliptic x, y, z.
  function toEquatorial(x, y, z, d) {
    var ecl = 23.4393 - 3.563e-7 * d;
    var ye = y * cosd(ecl) - z * sind(ecl), ze = y * sind(ecl) + z * cosd(ecl);
    return { ra: rev(Math.atan2(ye, x) * DEG), dec: Math.atan2(ze, Math.sqrt(x * x + ye * ye)) * DEG };
  }

  function radec(name, ms) {
    var d = dayNum(ms), s = sunEcl(d);
    var xs = s.r * cosd(s.lon), ys = s.r * sind(s.lon);
    if (name === 'sun') return toEquatorial(xs, ys, 0, d);
    var h = helio(name, d);
    return toEquatorial(h.x + xs, h.y + ys, h.z, d);
  }

  // Altitude above the horizon and azimuth (from north, through east), in degrees.
  function altAz(name, ms, lat, lon) {
    var q = radec(name, ms);
    var gmst = 280.46061837 + 360.98564736629 * (ms / DAY + 2440587.5 - 2451545);
    var ha = rev(gmst + lon - q.ra);
    var alt = Math.asin(sind(lat) * sind(q.dec) + cosd(lat) * cosd(q.dec) * cosd(ha)) * DEG;
    var az = rev(Math.atan2(-sind(ha) * cosd(q.dec), cosd(lat) * sind(q.dec) - sind(lat) * cosd(q.dec) * cosd(ha)) * DEG);
    return { alt: alt, az: az };
  }

  function direction(az) { return DIRS[Math.round(rev(az) / 45) % 8]; }
  function height(alt) { return alt < 20 ? 'low' : alt < 50 ? 'halfway up' : 'high'; }

  // Local noon that starts "tonight": today's noon from noon onwards, yesterday's before it.
  function nightStart(nowMs) {
    var d = new Date(nowMs - 12 * HOUR);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0, 0, 0).getTime();
  }

  // The time between samples a and b where f crosses `level`, by straight-line interpolation.
  function cross(t0, v0, t1, v1, level) { return t0 + (t1 - t0) * (level - v0) / (v1 - v0); }

  /* Tonight at (lat, lon): { start, darkStart, darkEnd (ms, null at the poles' midnight sun),
     planets: [{ id, name, hint, from, to, rise, set, best: { t, alt, az }, now: { alt, az } | null }] }
     A planet is listed when it is at least MIN_ALT high at some point while it is dark;
     from/to bound that time, rise/set are its horizon crossings inside the 24 hours, if any. */
  function tonight(nowMs, lat, lon) {
    var start = nightStart(nowMs), n = Math.round(DAY / STEP), i, t;
    var times = [], sun = [];
    for (i = 0; i <= n; i++) { t = start + i * STEP; times.push(t); sun.push(altAz('sun', t, lat, lon).alt); }
    var darkStart = null, darkEnd = null;
    for (i = 1; i <= n; i++) {
      if (darkStart === null && sun[i - 1] >= DARK_SUN && sun[i] < DARK_SUN) darkStart = cross(times[i - 1], sun[i - 1], times[i], sun[i], DARK_SUN);
      if (darkStart !== null && sun[i - 1] < DARK_SUN && sun[i] >= DARK_SUN) { darkEnd = cross(times[i - 1], sun[i - 1], times[i], sun[i], DARK_SUN); break; }
    }
    if (darkStart === null && sun[0] < DARK_SUN) darkStart = start;   // polar night: dark from the start
    if (darkStart !== null && darkEnd === null) darkEnd = start + DAY;

    var planets = [];
    PLANETS.forEach(function (p) {
      var alts = [], azs = [], from = null, to = null, best = null, rise = null, set = null, k, a;
      for (k = 0; k <= n; k++) { a = altAz(p.id, times[k], lat, lon); alts.push(a.alt); azs.push(a.az); }
      for (k = 0; k <= n; k++) {
        var dark = times[k] >= darkStart - 1 && times[k] <= darkEnd + 1;
        if (darkStart !== null && dark && alts[k] >= MIN_ALT) {
          if (from === null) from = k;
          to = k;
          if (!best || alts[k] > best.alt) best = { t: times[k], alt: alts[k], az: azs[k] };
        }
      }
      if (from === null) return;
      // Rise: the last time it came over the horizon before it was seen; set: the first time it goes down after.
      for (k = from; k > 0 && rise === null; k--) if (alts[k - 1] < HORIZON && alts[k] >= HORIZON) rise = cross(times[k - 1], alts[k - 1], times[k], alts[k], HORIZON);
      for (k = to + 1; k <= n && set === null; k++) if (alts[k - 1] >= HORIZON && alts[k] < HORIZON) set = cross(times[k - 1], alts[k - 1], times[k], alts[k], HORIZON);
      var nowAa = nowMs >= start && nowMs <= start + DAY ? altAz(p.id, nowMs, lat, lon) : null;
      var visibleNow = nowAa && nowAa.alt >= MIN_ALT && darkStart !== null && nowMs >= darkStart && nowMs <= darkEnd;
      planets.push({
        id: p.id, name: p.name, hint: p.hint, from: times[from], to: times[to], rise: rise, set: set, best: best,
        atFrom: { alt: alts[from], az: azs[from] }, atTo: { alt: alts[to], az: azs[to] },
        now: visibleNow ? nowAa : null
      });
    });
    return { start: start, darkStart: darkStart, darkEnd: darkEnd, planets: planets };
  }

  /* One line about when and where to look, with the TV's clock format (timeText(h, m)):
     "All night · highest in the south around 12:40 AM", "After dark in the southwest · sets 7:12 PM",
     "Rises 9:30 PM in the east · up the rest of the night", "Before dawn · rises 4:10 AM in the east". */
  function when(p, night, timeText) {
    function tt(ms) { var d = new Date(ms); return timeText(d.getHours(), d.getMinutes()); }
    var atDusk = p.from - night.darkStart < 30 * MIN, atDawn = night.darkEnd - p.to < 30 * MIN;
    var midnight = night.start + 12 * HOUR;
    if (atDusk && atDawn) return 'All night \u00b7 highest in the ' + direction(p.best.az) + ' around ' + tt(p.best.t);
    if (atDusk) return 'After dark in the ' + direction(p.atFrom.az) + ' \u00b7 ' + (p.set ? 'sets ' + tt(p.set) : 'until ' + tt(p.to));
    var rise = p.rise || p.from;
    if (atDawn) return (p.from >= midnight ? 'Before dawn \u00b7 rises ' + tt(rise) + ' in the ' + direction(p.atFrom.az)
      : 'Rises ' + tt(rise) + ' in the ' + direction(p.atFrom.az) + ' \u00b7 up the rest of the night');
    return 'From ' + tt(p.from) + ' to ' + tt(p.to) + ' in the ' + direction(p.best.az);
  }

  /* ---------- Meteor showers ---------- */
  // Peak night is the evening date (the night of Dec 13 into 14 is [11, 13]); months are 0-based.
  // rate: about how many an hour at the peak under a dark sky, from one spot in the US.
  var SHOWERS = [
    { name: 'Quadrantids', from: [11, 28], to: [0, 12], peak: [0, 3], rate: 80 },
    { name: 'Lyrids', from: [3, 14], to: [3, 30], peak: [3, 21], rate: 15 },
    { name: 'Eta Aquariids', from: [3, 19], to: [4, 28], peak: [4, 5], rate: 20 },
    { name: 'Southern Delta Aquariids', from: [6, 12], to: [7, 23], peak: [6, 29], rate: 15 },
    { name: 'Perseids', from: [6, 17], to: [7, 24], peak: [7, 12], rate: 90 },
    { name: 'Draconids', from: [9, 6], to: [9, 10], peak: [9, 8], rate: 10 },
    { name: 'Orionids', from: [9, 2], to: [10, 7], peak: [9, 20], rate: 20 },
    { name: 'Leonids', from: [10, 6], to: [10, 30], peak: [10, 16], rate: 15 },
    { name: 'Geminids', from: [11, 4], to: [11, 20], peak: [11, 13], rate: 120 },
    { name: 'Ursids', from: [11, 17], to: [11, 26], peak: [11, 21], rate: 10 }
  ];

  function dayOf(y, md) { return new Date(y, md[0], md[1]).getTime(); }

  // The shower to mention: the one active tonight with the nearest peak, else the next to start.
  // { name, rate, peak (ms, local midnight of the evening date), active, daysToPeak (whole days, may be < 0) }
  function meteorShower(nowMs) {
    var today = new Date(nowMs - 12 * HOUR), y = today.getFullYear();
    var t0 = new Date(y, today.getMonth(), today.getDate()).getTime();
    var best = null;
    [y - 1, y, y + 1].forEach(function (yr) {
      SHOWERS.forEach(function (s) {
        var from = dayOf(yr, s.from), to = dayOf(s.to[0] < s.from[0] ? yr + 1 : yr, s.to);
        var peak = dayOf(s.peak[0] < s.from[0] ? yr + 1 : yr, s.peak);
        var active = t0 >= from && t0 <= to;
        if (!active && from < t0) return;
        var c = { name: s.name, rate: s.rate, peak: peak, active: active, daysToPeak: Math.round((peak - t0) / DAY), startsIn: Math.round((from - t0) / DAY) };
        var key = active ? Math.abs(c.daysToPeak) : 1000 + c.startsIn;
        if (!best || key < best.key) { c.key = key; best = c; }
      });
    });
    delete best.key;
    return best;
  }

  /* ---------- Distances and the Sun, for the launch list ---------- */
  function distanceKm(lat1, lon1, lat2, lon2) {
    var a = Math.pow(sind((lat2 - lat1) / 2), 2) + cosd(lat1) * cosd(lat2) * Math.pow(sind((lon2 - lon1) / 2), 2);
    return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a)));
  }
  // Compass bearing from the first point to the second, degrees from north through east.
  function bearing(lat1, lon1, lat2, lon2) {
    var y = sind(lon2 - lon1) * cosd(lat2), x = cosd(lat1) * sind(lat2) - sind(lat1) * cosd(lat2) * cosd(lon2 - lon1);
    return rev(Math.atan2(y, x) * DEG);
  }
  function sunAlt(ms, lat, lon) { return altAz('sun', ms, lat, lon).alt; }

  window.YingSky = {
    altAz: altAz,
    radec: radec,
    tonight: tonight,
    when: when,
    direction: direction,
    height: height,
    meteorShower: meteorShower,
    distanceKm: distanceKm,
    bearing: bearing,
    sunAlt: sunAlt,
    PLANETS: PLANETS,
    SHOWERS: SHOWERS
  };
})();
