/* The on-screen Settings screen, the city search (with an on-screen keyboard) and the
   "Add app" picker. Everything is driven with the remote's arrows, OK and Back. */
(function () {
  'use strict';

  var S = window.YingSettings, N = window.YingNav, L = window.YingLauncher, h = N.h;
  // The installed package's version on a TV; the browser preview has none to show.
  function version() {
    try { return tizen.application.getCurrentApplication().appInfo.version || ''; } catch (e) { return ''; }
  }

  var US_STATES = {
    'Alabama': 'AL', 'Alaska': 'AK', 'Arizona': 'AZ', 'Arkansas': 'AR', 'California': 'CA', 'Colorado': 'CO',
    'Connecticut': 'CT', 'Delaware': 'DE', 'District of Columbia': 'DC', 'Florida': 'FL', 'Georgia': 'GA',
    'Hawaii': 'HI', 'Idaho': 'ID', 'Illinois': 'IL', 'Indiana': 'IN', 'Iowa': 'IA', 'Kansas': 'KS',
    'Kentucky': 'KY', 'Louisiana': 'LA', 'Maine': 'ME', 'Maryland': 'MD', 'Massachusetts': 'MA',
    'Michigan': 'MI', 'Minnesota': 'MN', 'Mississippi': 'MS', 'Missouri': 'MO', 'Montana': 'MT',
    'Nebraska': 'NE', 'Nevada': 'NV', 'New Hampshire': 'NH', 'New Jersey': 'NJ', 'New Mexico': 'NM',
    'New York': 'NY', 'North Carolina': 'NC', 'North Dakota': 'ND', 'Ohio': 'OH', 'Oklahoma': 'OK',
    'Oregon': 'OR', 'Pennsylvania': 'PA', 'Rhode Island': 'RI', 'South Carolina': 'SC', 'South Dakota': 'SD',
    'Tennessee': 'TN', 'Texas': 'TX', 'Utah': 'UT', 'Vermont': 'VT', 'Virginia': 'VA', 'Washington': 'WA',
    'West Virginia': 'WV', 'Wisconsin': 'WI', 'Wyoming': 'WY', 'Puerto Rico': 'PR'
  };

  /* ---------- Small builders ---------- */

  function overlay(title, hint, body) {
    var panel = h('div', { class: 'panel' }, [
      h('div', { class: 'panel-head' }, [h('h2', { text: title }), h('span', { class: 'hint', text: hint })])
    ].concat(body));
    return h('div', { class: 'overlay' }, panel);
  }

  // opts: { sel, disabled }
  function btn(label, navId, fn, opts) {
    opts = opts || {};
    return h('button', {
      class: 'btn nav-item' + (opts.sel ? ' sel' : '') + (opts.disabled ? ' disabled' : ''),
      'data-nav-id': navId,
      text: label,
      onselect: opts.disabled ? null : fn
    });
  }

  function row(label, controls, extraClass) {
    return h('div', { class: 'srow nav-row' + (extraClass ? ' ' + extraClass : '') }, [
      typeof label === 'string' ? h('div', { class: 'slabel', text: label }) : label,
      h('div', { class: 'sctl' }, controls)
    ]);
  }

  function section(title, note, rows) {
    return h('section', { class: 'sec' }, [h('h3', { text: title }), note ? h('p', { class: 'note', text: note }) : null].concat(rows));
  }

  function choiceRow(label, id, choices, value, set) {
    return row(label, choices.map(function (c) {
      return btn(c[1], id + ':' + c[0], function () { S.change(function (s) { set(s, c[0]); }); }, { sel: c[0] === value });
    }));
  }

  /* ---------- Settings screen ---------- */

  var settingsScope = null, scroller = null, resetArmed = 0;

  /* Reordering: "Move" picks a row up; Up/Down carry it through the list (saved as it goes);
     OK or Back puts it down. moving = { list: 'cities' | 'tiles', id } while one is held. */
  var moving = null;

  function cityId(c) { return 'city' + c.lat + ',' + c.lon; }

  function indexOfMoving(s) {
    var list = s[moving.list];
    for (var i = 0; i < list.length; i++) {
      if ((moving.list === 'cities' ? cityId(list[i]) : S.tileKey(list[i])) === moving.id) return i;
    }
    return -1;
  }

  function stepMoving(dir) {
    var i = indexOfMoving(S.get()), j = i + dir;
    if (i < 0 || j < 0 || j >= S.get()[moving.list].length) return;
    S.change(function (x) { var l = x[moving.list], t = l[i]; l[i] = l[j]; l[j] = t; });
  }

  function endMoving() {
    var id = moving.id;
    moving = null;
    buildSettings();
    N.refresh(settingsScope, id + ':move');
  }

  function moveBtn(list, id, n) {
    if (n < 2) return null;
    var held = moving && moving.id === id;
    return btn(held ? 'Done' : 'Move', id + ':move', function () {
      if (held) { endMoving(); return; }
      moving = { list: list, id: id };
      buildSettings();
      N.refresh(settingsScope, id + ':move');
    }, { sel: held });
  }

  // The row's name, plus a hint while it is being moved.
  function itemLabel(lead, name, id) {
    var held = moving && moving.id === id;
    return h('div', { class: 'slabel' }, [lead, name, held ? h('span', { class: 'move-hint', text: '▲ ▼ to move' }) : null]);
  }

  function buildSettings() {
    var s = S.get();
    scroller.innerHTML = '';

    scroller.appendChild(section('Display', null, [
      choiceRow('Temperature', 'units', [['F', '°F'], ['C', '°C']], s.units, function (x, v) { x.units = v; }),
      choiceRow('Clock', 'clock', [['12', '12-hour'], ['24', '24-hour']], s.clock, function (x, v) { x.clock = v; }),
      choiceRow('Sky', 'sky', [['auto', 'Follows the sun'], ['night', 'Always night']], s.sky, function (x, v) { x.sky = v; }),
      choiceRow('Ambient mode', 'idle', S.IDLE_CHOICES.map(function (m) { return [m, m ? m + ' min' : 'Off']; }),
        s.idleMinutes, function (x, v) { x.idleMinutes = v; }),
      row('Ambient mode shows', [btn(showName(s.ambientShows), 'ambshow', function () { openScenePicker(true); })])
    ]));
    scroller.lastChild.appendChild(h('p', { class: 'note after', text: 'Ambient mode: after this long without a button press, the screen shows just the clock and the mountains, or the scene you pick. Any button brings everything back.' }));

    var cityRows = s.cities.map(function (c, i) {
      var id = cityId(c), held = moving && moving.id === id;
      return row(itemLabel(h('span', { class: 'num', text: String(i + 1) }), c.name, id), held ? [moveBtn('cities', id, s.cities.length)] : [
        moveBtn('cities', id, s.cities.length),
        btn('Change', id + ':change', function () { openCitySearch(i); }),
        btn('Remove', id + ':remove', function () { S.change(function (x) { x.cities.splice(i, 1); }); })
      ], held ? 'moving' : '');
    });
    if (s.cities.length < S.MAX_CITIES) {
      cityRows.push(row('', [btn('+ Add a city', 'add-city', function () { openCitySearch(-1); })], 'add'));
    }
    scroller.appendChild(section('Weather cities', 'Up to ' + S.MAX_CITIES + '. The top city shows first, on the left, and sets sunrise and sunset for the sky.', cityRows));

    var tileRows = s.tiles.map(function (t, i) {
      var info = L.tileInfo(t), key = S.tileKey(t), held = moving && moving.id === key;
      var name = info ? info.name : t.key;
      return row(itemLabel(info ? L.iconEl(info) : null, name, key), held ? [moveBtn('tiles', key, s.tiles.length)] : [
        moveBtn('tiles', key, s.tiles.length),
        btn('Remove', key + ':remove', function () {
          S.change(function (x) { x.tiles.splice(i, 1); });
          N.toast('Removed ' + name + ' from the home screen');
        })
      ], 'app' + (held ? ' moving' : ''));
    });
    if (s.tiles.length < S.MAX_TILES) {
      tileRows.push(row('', [btn('+ Add an app', 'add-app', openAppPicker)], 'add'));
    }
    scroller.appendChild(section('App tiles', 'The top app shows first, on the left of the home screen. "Add an app" lists everything installed on this TV.', tileRows));

    scroller.appendChild(section('Calendar', 'Your Google Calendar, read from its private iCal address. This test build only checks that the TV can read it; the calendar card comes next.',
      calendarRows(s)));

    scroller.appendChild(section('About', null, [
      row((version() ? 'YingTV ' + version() : 'YingTV browser preview') + ', weather by Open-Meteo.com', [
        btn(resetArmed ? 'Press OK again to reset' : 'Reset all settings', 'reset', function () {
          if (resetArmed && Date.now() - resetArmed < 5000) {
            resetArmed = 0;
            S.reset();
            N.toast('Settings reset');
          } else {
            resetArmed = Date.now();
            buildSettings();
            N.refresh(settingsScope, 'reset');
          }
        }, { sel: !!resetArmed })
      ])
    ]));
  }

  function openSettings() {
    resetArmed = 0;
    moving = null;
    scroller = h('div', { class: 'scroller' });
    var ov = overlay('Settings', 'Changes save automatically  ·  Back to close', [scroller]);
    ov.firstChild.className += ' settings';
    buildSettings();
    settingsScope = N.openOverlay(ov, {
      scroller: scroller,
      // While a row is held, the arrows move it and OK or Back puts it down.
      onKey: function (code) {
        if (!moving) return false;
        if (code === N.KEY.UP || code === N.KEY.DOWN) { stepMoving(code === N.KEY.UP ? -1 : 1); return true; }
        if (code === N.KEY.ENTER || N.isBack(code)) { endMoving(); return true; }
        return code === N.KEY.LEFT || code === N.KEY.RIGHT;
      },
      onClose: function () { settingsScope = null; scroller = null; moving = null; }
    });
  }

  S.onChange(function () {
    if (!settingsScope) return;
    resetArmed = 0;
    buildSettings();
    N.refresh(settingsScope);
  });

  /* ---------- City search ---------- */

  function placeName(r) {
    if (r.country_code === 'US' && US_STATES[r.admin1]) return r.name + ', ' + US_STATES[r.admin1];
    return r.name + (r.country ? ', ' + r.country : (r.admin1 ? ', ' + r.admin1 : ''));
  }

  function geocode(text, cb) {
    var q = '/v1/search?count=5&language=en&format=json&name=' + encodeURIComponent(text);
    (function attempt(scheme) {
      var done = false;
      var failed = function () {
        if (done) return;
        done = true;
        if (scheme === 'https') attempt('http'); else cb(null);
      };
      var xhr = new XMLHttpRequest();
      xhr.open('GET', scheme + '://geocoding-api.open-meteo.com' + q, true);
      xhr.timeout = 10000;
      xhr.onload = function () {
        if (xhr.status !== 200) return failed();
        try { done = true; cb(JSON.parse(xhr.responseText).results || []); } catch (e) { done = false; failed(); }
      };
      xhr.onerror = xhr.ontimeout = failed;
      xhr.send();
    })('https');
  }

  var KEYBOARD = ['ABCDEFGHIJ', 'KLMNOPQRST', "UVWXYZ'-.", '1234567890'];

  function openCitySearch(replaceIndex) {
    var text = '', timer = null, seq = 0, scope;
    var city = S.get().cities[replaceIndex];

    var typed = h('span', { class: 'typed' });
    var box = h('div', { class: 'search-box' }, [typed, h('span', { class: 'caret' })]);
    var status = h('p', { class: 'search-status', text: 'Type at least 2 letters of a city name, or a postal code.' });
    var results = h('div', { class: 'results' });

    var kb = h('div', { class: 'kb' });
    KEYBOARD.forEach(function (letters, r) {
      kb.appendChild(h('div', { class: 'kb-row nav-row' }, letters.split('').map(function (ch) {
        return h('button', { class: 'key nav-item', 'data-nav-id': 'k' + r + ch, text: ch, onselect: function () { type(ch); } });
      })));
    });
    kb.appendChild(h('div', { class: 'kb-row nav-row' }, [
      h('button', { class: 'key wide nav-item', 'data-nav-id': 'space', text: 'Space', onselect: function () { type(' '); } }),
      h('button', { class: 'key wide nav-item', 'data-nav-id': 'del', text: 'Delete', onselect: function () { type(null); } }),
      h('button', { class: 'key wide nav-item', 'data-nav-id': 'clear', text: 'Clear', onselect: function () { text = ''; changed(); } })
    ]));

    function type(ch) {
      if (ch === null) text = text.slice(0, -1);
      else if (text.length < 40) text += text ? ch.toLowerCase() : ch;
      changed();
    }

    function changed() {
      typed.textContent = text;
      clearTimeout(timer);
      var q = text.replace(/^\s+|\s+$/g, '');
      if (q.length < 2) {
        seq++;
        showResults(null, 'Type at least 2 letters of a city name, or a postal code.');
        return;
      }
      status.textContent = 'Searching…';
      timer = setTimeout(function () {
        var mine = ++seq;
        geocode(q, function (list) {
          if (mine !== seq) return;
          if (list === null) showResults(null, "Couldn't search right now. Check the TV's internet connection.");
          else if (!list.length) showResults(null, 'No places found for “' + q + '”.');
          else showResults(list, 'Choose a place with ▼ and press OK.');
        });
      }, 450);
    }

    function showResults(list, msg) {
      status.textContent = msg;
      results.innerHTML = '';
      (list || []).forEach(function (r, i) {
        if (typeof r.latitude !== 'number' || typeof r.longitude !== 'number') return;
        var detail = [r.admin1, r.country].filter(function (x) { return x; }).join(', ');
        results.appendChild(h('div', { class: 'nav-row' }, h('button', {
          class: 'result nav-item', 'data-nav-id': 'r' + i,
          onselect: function () { choose(r); }
        }, [h('span', { class: 'rname', text: r.name }), h('span', { class: 'rdetail', text: detail })])));
      });
      N.refresh(scope);
    }

    function choose(r) {
      var c = { name: placeName(r), lat: Math.round(r.latitude * 10000) / 10000, lon: Math.round(r.longitude * 10000) / 10000 };
      S.change(function (s) {
        if (replaceIndex >= 0 && replaceIndex < s.cities.length) s.cities[replaceIndex] = c;
        else s.cities.push(c);
      });
      N.pop();
      N.toast(c.name + (replaceIndex >= 0 ? ' added in place of ' + city.name : ' added'));
    }

    var ov = overlay(replaceIndex >= 0 ? 'Replace ' + city.name : 'Add a city', 'Back to cancel', [box, kb, status, results]);
    ov.firstChild.className += ' search';
    scope = N.openOverlay(ov, {
      initial: 'k1A',
      onKey: function (code, e) {
        // A real keyboard (browser preview, or one plugged into the TV) can type directly.
        if (code === N.KEY.BACKSPACE && text) { type(null); return true; }
        if (e.ctrlKey || e.altKey || e.metaKey) return false;
        if ((code >= 65 && code <= 90) || (code >= 48 && code <= 57)) { type(String.fromCharCode(code)); return true; }
        if (code === 32) { type(' '); return true; }
        if (code === 189) { type('-'); return true; }
        if (code === 222) { type("'"); return true; }
        if (code === 190) { type('.'); return true; }
        return false;
      },
      onClose: function () { clearTimeout(timer); seq++; }
    });
  }

  /* ---------- Add app picker ---------- */

  var PER_ROW = 4;

  function openAppPicker() {
    var scope, grid = h('div', { class: 'scroller grid' }, h('p', { class: 'note', text: 'Looking for apps on this TV…' }));
    var ov = overlay('Add an app', 'Back to close', [
      h('p', { class: 'note', text: 'Pick an app to add it to the home screen. Popular apps come first; everything else on this TV is below, A to Z.' }), grid
    ]);
    ov.firstChild.className += ' picker';
    scope = N.openOverlay(ov, { scroller: grid });

    L.listApps(function (apps, failed) {
      if (!scope || N.top() !== scope) return;
      grid.innerHTML = '';
      if (!apps.length) {
        grid.appendChild(h('p', { class: 'note', text: failed ? "Couldn't read the list of apps on this TV." : 'No apps were found.' }));
        return;
      }
      var tiles = S.get().tiles, have = {};
      tiles.forEach(function (t) { have[S.tileKey(t)] = true; });
      // Popular apps (in their usual order) first, then the rest A to Z (listApps sorts by name).
      var popular = apps.filter(function (a) { return a.popular >= 0; })
        .sort(function (a, b) { return a.popular - b.popular; });
      var others = apps.filter(function (a) { return a.popular < 0; });
      if (popular.length) {
        section('Popular', popular);
        if (others.length) section('Other apps on this TV', others);
      } else {
        section(null, others);
      }
      N.refresh(scope);

      function section(title, list) {
        if (title) grid.appendChild(h('h3', { class: 'pick-head', text: title }));
        var rowEl = null;
        list.forEach(function (a, i) {
          if (i % PER_ROW === 0) { rowEl = h('div', { class: 'pick-row nav-row' }); grid.appendChild(rowEl); }
          rowEl.appendChild(pickButton(a));
        });
      }

      function pickButton(a) {
        var tile = a.builtin ? { key: a.builtin } : { id: a.id, name: a.name, icon: a.icon || '' };
        var info = L.tileInfo(tile) || { name: a.name, img: a.icon };
        var added = !!have[S.tileKey(tile)];
        return h('button', {
          class: 'pick nav-item' + (added ? ' added' : ''), 'data-nav-id': 'app:' + a.id,
          onselect: function () {
            if (added) { N.toast(a.name + ' is already on the home screen'); return; }
            if (S.get().tiles.length >= S.MAX_TILES) { N.toast('The home screen is full. Remove a tile first.'); return; }
            S.change(function (s) { s.tiles.push(tile); });
            N.pop();
            N.toast('Added ' + a.name + ' to the home screen');
          }
        }, [L.iconEl(info), h('span', { class: 'pname', text: a.name }), added ? h('span', { class: 'badge', text: '✓ Added' }) : null]);
      }
    });
  }

  /* ---------- Calendar ---------- */

  // What the last check of each address found, shown under it: { url: text }.
  var calStatus = {};

  function checkCalendar(url) {
    calStatus[url] = 'Checking\u2026';
    window.YingCalendar.check(url, function (err, info) {
      calStatus[url] = err || ('\u2713 Read ' + (info.name ? '\u201c' + info.name + '\u201d, ' : '') +
        info.events + (info.events === 1 ? ' event' : ' events'));
      if (settingsScope) { buildSettings(); N.refresh(settingsScope); }
    });
  }

  function calendarRows(s) {
    var rows = s.calendars.map(function (c, i) {
      if (!(c.url in calStatus)) checkCalendar(c.url);
      return h('div', {}, [
        row(window.YingCalendar.shortUrl(c.url), [
          btn('Change', 'cal' + i + ':change', function () { openCalendarAddress(i); }),
          btn('Remove', 'cal' + i + ':remove', function () { S.change(function (x) { x.calendars.splice(i, 1); }); })
        ]),
        h('p', { class: 'note cal-status' + (/^\u2713/.test(calStatus[c.url]) ? ' ok' : ''), text: calStatus[c.url] })
      ]);
    });
    if (s.calendars.length < S.MAX_CALENDARS) {
      rows.push(row(s.calendars.length ? '' : 'Not set', [btn('+ Add a calendar', 'add-cal', function () { openCalendarAddress(-1); })], 'add'));
    }
    return rows;
  }

  /* A real text box, so the TV's own keyboard opens on it, and through that a phone keyboard
     (SmartThings) can paste the long address. i: the calendar to change, or -1 to add one. */
  function openCalendarAddress(i) {
    var cur = i >= 0 ? S.get().calendars[i] : null;
    var field = h('input', {
      type: 'url', class: 'field nav-item', 'data-nav-id': 'cal:field', spellcheck: 'false',
      autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off',
      placeholder: 'https://calendar.google.com/calendar/ical/\u2026/basic.ics'
    });
    field.value = cur ? cur.url : '';
    field.yingSelect = function () { field.focus(); };
    var status = h('p', { class: 'note cal-msg' });
    function save() {
      var url = S.calendarUrl(field.value);
      if (!url) {
        status.textContent = field.value ? "That isn't a web address. It should start with https://" : 'The box is empty. Paste the address first.';
        return;
      }
      S.change(function (x) { if (i >= 0 && i < x.calendars.length) x.calendars[i] = { kind: 'ics', url: url }; else x.calendars.push({ kind: 'ics', url: url }); });
      N.pop();
      checkCalendar(url);
    }
    var saveBtn = btn('Save', 'cal:save', save);
    var ov = overlay(i >= 0 ? 'Change calendar' : 'Add a calendar', 'Back to cancel', [
      h('ol', { class: 'steps' }, [
        h('li', { text: 'On a computer (Google only shows this on the desktop website), open calendar.google.com \u2192 Settings \u2192 your calendar \u2192 Integrate calendar, and copy \u201cSecret address in iCal format\u201d.' }),
        h('li', { text: 'Email that address to yourself. Open the email on your phone and copy the address from there.' }),
        h('li', { text: 'Select the box below and press OK. In SmartThings on your phone, open this TV\u2019s remote, then its keyboard, paste, and press Done.' }),
        h('li', { text: 'Choose Save.' })
      ]),
      h('p', { class: 'note', text: 'Keep the address private: anyone who has it can see this calendar.' }),
      h('div', { class: 'nav-row field-row' }, field),
      status,
      h('div', { class: 'nav-row cal-buttons' }, [saveBtn, btn('Cancel', 'cal:cancel', function () { N.pop(); })])
    ]);
    ov.firstChild.className += ' cal';
    var scope = N.openOverlay(ov, {
      initial: field,
      // Down from the wide box goes to Save, not whichever button sits nearest its middle.
      onKey: function (code) {
        if (code !== N.KEY.DOWN || scope.cur !== field) return false;
        N.focus(saveBtn);
        return true;
      }
    });
  }

  /* ---------- Scene picker ---------- */

  function showName(id) {
    var list = window.YingScenes.LIST;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i].name;
    return 'Clock';
  }

  /* Scenes, three to a row. With forAmbient, it picks what ambient mode shows instead of
     starting a scene, and offers the plain clock first. */
  function openScenePicker(forAmbient) {
    var current = S.get().ambientShows;
    var items = (forAmbient ? [{ id: 'clock', name: 'Clock' }] : []).concat(window.YingScenes.LIST);
    var initial = null, rows = [], i;
    var cards = items.map(function (sc) {
      var chosen = forAmbient && sc.id === current;
      var card = h('button', {
        class: 'scene-card nav-item' + (chosen ? ' sel' : ''), 'data-nav-id': 'scene:' + sc.id,
        onselect: function () {
          N.pop();
          if (forAmbient) S.change(function (s) { s.ambientShows = sc.id; });
          else window.YingScenes.start(sc.id);
        }
      }, [h('div', { class: 'scene-prev' }, window.YingScenes.still(sc.id)), h('span', { class: 'pname', text: (chosen ? '✓ ' : '') + sc.name })]);
      if (chosen) initial = card;
      return card;
    });
    for (i = 0; i < cards.length; i += 3) rows.push(h('div', { class: 'scene-row nav-row' }, cards.slice(i, i + 3)));
    var ov = overlay(forAmbient ? 'Ambient mode shows' : 'Scenes', 'Back to close', [
      h('p', { class: 'note', text: forAmbient ? 'Shown after the screen sits idle. Any button brings everything back.' : 'Fills the screen until you press any button.' })
    ].concat(rows));
    ov.firstChild.className += ' scenes';
    N.openOverlay(ov, { initial: initial });
  }

  window.YingSettingsUI = {
    openScenePicker: function () { openScenePicker(false); },
    open: openSettings,
    openAppPicker: openAppPicker
  };
})();
