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
      choiceRow('Seasonal touches', 'seasonal', [[true, 'On'], [false, 'Off']], s.seasonal, function (x, v) { x.seasonal = v; }),
      choiceRow('Weather alerts', 'alerts', [[true, 'On'], [false, 'Off']], s.alerts, function (x, v) { x.alerts = v; }),
      choiceRow('Sky', 'sky', [['auto', 'Follows the sun'], ['night', 'Always night']], s.sky, function (x, v) { x.sky = v; }),
      choiceRow('Ambient mode', 'idle', S.IDLE_CHOICES.map(function (m) { return [m, m ? m + ' min' : 'Off']; }),
        s.idleMinutes, function (x, v) { x.idleMinutes = v; }),
      row('Ambient mode shows', [btn(showName(s.ambientShows), 'ambshow', function () { openScenePicker(true); })])
    ]));
    scroller.lastChild.appendChild(h('p', { class: 'note after', text: 'Weather alerts: US National Weather Service alerts for your cities, shown on their weather cards. Not an emergency system: keep NOAA Weather Radio or your phone\'s emergency alerts on.' }));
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
    scroller.appendChild(section('Weather cities', 'Up to ' + S.MAX_CITIES + '. The first three show on the home screen; press Down on the third for the rest. The top city sets sunrise and sunset for the sky.', cityRows));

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

    scroller.appendChild(section('Calendars', 'What\u2019s coming up shows on the home screen. Up to ' + S.MAX_CALENDARS + ' calendars: your own Google Calendars (up to ' + S.MAX_PRIVATE_CALENDARS + '), holidays and teams.',
      calendarRows(s)));

    scroller.appendChild(section('Photo albums', 'A Google Photos album shared by link plays as a slideshow. Each album shows up in Scenes and in \u201cAmbient mode shows\u201d. Up to ' + S.MAX_ALBUMS + '.',
      albumRows(s)));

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

  // navId: the row to start on (e.g. 'add-cal'), else the top.
  function openSettings(navId) {
    resetArmed = 0;
    moving = null;
    scroller = h('div', { class: 'scroller' });
    var ov = overlay('Settings', 'Changes save automatically  ·  Back to close', [scroller]);
    ov.firstChild.className += ' settings';
    buildSettings();
    settingsScope = N.openOverlay(ov, {
      scroller: scroller,
      initial: typeof navId === 'string' ? navId : null,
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

  var C = window.YingCalendar;

  // A row per calendar: its color, its name, Remove (and Change for a pasted address), with
  // what was last read (or why not) underneath.
  function calendarRows(s) {
    var rows = s.calendars.map(function (c, i) {
      var st = C.status(c) || 'Reading…', name = C.nameOf(c) || 'Google Calendar';
      var label = h('div', { class: 'slabel' }, [h('span', { class: 'dot', style: 'background-color:' + C.colorOf(i) }), h('span', { class: 'cal-name', text: name })]);
      var controls = (c.kind === 'ics' ? [btn('Change', 'cal' + i + ':change', function () { openCalendarAddress(i); })] : []).concat([
        btn('Remove', 'cal' + i + ':remove', function () {
          S.change(function (x) { x.calendars.splice(i, 1); });
          N.toast('Removed ' + name);
        })
      ]);
      return h('div', { class: 'cal-item' }, [
        row(label, controls),
        h('p', { class: 'note cal-status' + (/^✓/.test(st) ? ' ok' : ''), text: st })
      ]);
    });
    if (s.calendars.length < S.MAX_CALENDARS) {
      rows.push(row(s.calendars.length ? '' : 'None yet', [
        btn('+ Add your Google Calendar', 'add-cal', function () {
          var mine = S.get().calendars.filter(function (c) { return c.kind === 'ics'; }).length;
          if (mine >= S.MAX_PRIVATE_CALENDARS) { N.toast('Up to ' + S.MAX_PRIVATE_CALENDARS + ' Google Calendar addresses. Remove one first.'); return; }
          openCalendarAddress(-1);
        }),
        btn('+ Add holidays or a team', 'add-pub', openCalendarPicker)
      ], 'add'));
    } else {
      rows.push(h('p', { class: 'note', text: 'The list is full: ' + S.MAX_CALENDARS + ' calendars. Remove one to add another.' }));
    }
    return rows;
  }

  C.onUpdate(function () {
    if (!settingsScope) return;
    buildSettings();
    N.refresh(settingsScope);
  });

  /* ---------- Photo albums ---------- */

  var P = window.YingPhotos;

  // A row per album: its name, In order or Shuffle (random order), Remove, and how many photos it has.
  function albumRows(s) {
    var rows = s.albums.map(function (a, i) {
      var st = P.statusOf(a), name = P.nameOf(a), id = 'album' + i;
      if (!st) { P.refresh(a); st = 'Reading the album\u2026'; }   // its saved list is gone: read it again
      return h('div', { class: 'album-item' }, [
        row(h('div', { class: 'slabel' }, h('span', { class: 'cal-name', text: name })), [
          btn('In order', id + ':order', function () { S.change(function (x) { x.albums[i].shuffle = false; }); }, { sel: !a.shuffle }),
          btn('Shuffle', id + ':shuffle', function () { S.change(function (x) { x.albums[i].shuffle = true; }); }, { sel: a.shuffle }),
          btn('Remove', id + ':remove', function () {
            S.change(function (x) { x.albums.splice(i, 1); });
            N.toast('Removed ' + name);
          })
        ]),
        h('p', { class: 'note cal-status' + (/^\u2713/.test(st) ? ' ok' : ''), text: st })
      ]);
    });
    if (s.albums.length < S.MAX_ALBUMS) {
      rows.push(row(s.albums.length ? '' : 'None yet', [btn('+ Add a Google Photos album', 'add-album', openAlbumAddress)], 'add'));
    } else {
      rows.push(h('p', { class: 'note', text: 'The list is full: ' + S.MAX_ALBUMS + ' albums. Remove one to add another.' }));
    }
    return rows;
  }

  P.onUpdate(function () {
    if (!settingsScope) return;
    buildSettings();
    N.refresh(settingsScope);
  });

  /* Paste an album's share link. Save reads the album first, so a link that won't play
     (not shared, mistyped, offline) is caught here rather than in the middle of a scene. */
  function openAlbumAddress() {
    var field = h('input', {
      type: 'url', class: 'field nav-item', 'data-nav-id': 'album:field', spellcheck: 'false',
      autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off',
      placeholder: 'https://photos.app.goo.gl/\u2026'
    });
    field.yingSelect = function () { field.focus(); };
    var status = h('p', { class: 'note cal-msg' }), busy = false, scope;
    function save() {
      if (busy) return;
      var url = S.albumUrl(field.value);
      if (!url) {
        status.textContent = field.value ? 'That isn\u2019t a Google Photos album link. It should start with https://photos.app.goo.gl/' : 'The box is empty. Paste the link first.';
        return;
      }
      var id = S.albumId(url);
      if (S.get().albums.some(function (a) { return S.albumId(a.url) === id; })) { status.textContent = 'That album is already in the list.'; return; }
      busy = true;
      status.textContent = 'Reading the album\u2026';
      P.read({ url: url, shuffle: false }, function (err, data) {
        busy = false;
        if (N.top() !== scope) return;   // closed while reading
        if (err) { status.textContent = err; return; }
        N.pop();
        S.change(function (x) { x.albums.push({ url: url, shuffle: false }); });
        N.toast('Added ' + (data.name || 'the album') + ': ' + P.countText(data));
      });
    }
    var saveBtn = btn('Save', 'album:save', save);
    var ov = overlay('Add a photo album', 'Back to cancel', [
      h('ol', { class: 'steps' }, [
        h('li', { text: 'In Google Photos on your phone, open the album, choose Share, then Create link (or Copy link).' }),
        h('li', { text: 'Select the box below and press OK. In SmartThings on your phone, open this TV\u2019s remote, then its keyboard, paste, and press Done.' }),
        h('li', { text: 'Choose Save.' })
      ]),
      h('p', { class: 'note', text: 'Anyone with the link can see the album. The TV gets the first 300 photos of an album, in the album\u2019s sort order (in Google Photos: Edit album, then Sort photos).' }),
      h('div', { class: 'nav-row field-row' }, field),
      status,
      h('div', { class: 'nav-row cal-buttons' }, [saveBtn, btn('Cancel', 'album:cancel', function () { N.pop(); })])
    ]);
    ov.firstChild.className += ' cal';
    scope = N.openOverlay(ov, {
      initial: field,
      onKey: function (code) {
        if (code !== N.KEY.DOWN || scope.cur !== field) return false;
        N.focus(saveBtn);
        return true;
      }
    });
  }

  /* ---------- Holidays or a team ---------- */

  var ESPN = 'https://site.api.espn.com/apis/site/v2/sports/';
  // Google's public holiday calendars (each address checked 2026-12-05).
  var HOLIDAYS = [
    ['en.usa', 'US holidays'], ['en.christian', 'Christian holidays'], ['en.judaism', 'Jewish holidays'],
    ['en.islamic', 'Muslim holidays'], ['en.hinduism', 'Hindu holidays'], ['en.canadian', 'Holidays in Canada'],
    ['en.uk', 'Holidays in the UK'], ['en.mexican', 'Holidays in Mexico'], ['en.australian', 'Holidays in Australia'],
    ['en.indian', 'Holidays in India'], ['en.irish', 'Holidays in Ireland'], ['en.german', 'Holidays in Germany'],
    ['en.french', 'Holidays in France'], ['en.japanese', 'Holidays in Japan'], ['en.china', 'Holidays in China'],
    ['en.philippines', 'Holidays in the Philippines']
  ];
  var LEAGUES = [
    ['nfl', 'NFL', 'football'], ['mlb', 'MLB', 'baseball'], ['nba', 'NBA', 'basketball'], ['nhl', 'NHL', 'hockey'],
    ['wnba', 'WNBA', 'basketball'], ['usa.1', 'MLS', 'soccer']
  ];
  var COLLEGE_SPORTS = [['football', 'Football', 'college-football'], ['basketball', "Men's basketball", 'mens-college-basketball']];
  var COLLEGE = ESPN + 'basketball/mens-college-basketball/';   // conferences and schools (one id per school in every sport)
  var PICK_ROW = 4;
  var fetched = {};   // url -> parsed answer, for this session

  // cb(error, data). Answers are kept for the session, so going back and forth is quick.
  function getJson(url, cb) {
    if (fetched[url]) { cb(null, fetched[url]); return; }
    var xhr = new XMLHttpRequest(), done = false;
    function finish(err, data) { if (!done) { done = true; if (!err) fetched[url] = data; cb(err, data); } }
    try {
      xhr.open('GET', url, true);
      xhr.timeout = 20000;
      xhr.onload = function () {
        var data = null;
        try { data = xhr.status === 200 ? JSON.parse(xhr.responseText) : null; } catch (e) { data = null; }
        finish(data ? null : 'bad answer', data);
      };
      xhr.onerror = xhr.ontimeout = function () { finish('unreachable'); };
      xhr.send();
    } catch (e) { finish('unreachable'); }
  }

  function teamsOf(data) {
    try { return data.sports[0].leagues[0].teams.map(function (t) { return t.team; }); } catch (e) { return []; }
  }

  function logoOf(t) { return (t.logos && t.logos[0] && t.logos[0].href) || ''; }

  function byName(a, b) { return a.displayName < b.displayName ? -1 : a.displayName > b.displayName ? 1 : 0; }

  var pickerBase = 0;   // the overlay depth under the picker (Settings)

  function haveCal(c) {
    var k = S.calendarKey(c);
    return S.get().calendars.some(function (x) { return S.calendarKey(x) === k; });
  }

  // Adds a calendar and closes every picker screen, back to Settings.
  function addCal(c, label) {
    if (haveCal(c)) { N.toast(label + ' is already on the list'); return; }
    if (S.get().calendars.length >= S.MAX_CALENDARS) { N.toast('The list is full. Remove a calendar first.'); return; }
    S.change(function (s) { s.calendars.push(c); });
    while (N.depth() > pickerBase) N.pop();
    N.toast('Added ' + label);
  }

  // items: [{ id, name, img, added, select }]
  function pickGrid(grid, items) {
    var rowEl = null;
    items.forEach(function (it, i) {
      if (i % PICK_ROW === 0) { rowEl = h('div', { class: 'pick-row nav-row' }); grid.appendChild(rowEl); }
      var info = { name: it.name, img: it.img };
      rowEl.appendChild(h('button', {
        class: 'pick nav-item' + (it.added ? ' added' : ''), 'data-nav-id': it.id,
        onselect: function () {
          if (it.added) { N.toast(it.name + ' is already on the list'); return; }
          it.select();
        }
      }, [L.iconEl(info), h('span', { class: 'pname', text: it.name }), it.added ? h('span', { class: 'badge', text: '✓ Added' }) : null]));
    });
  }

  // One screen of the picker. fill(grid, done) draws into grid, now or later; done() refocuses.
  function pickerScreen(title, note, fill) {
    var grid = h('div', { class: 'scroller grid' });
    var ov = overlay(title, 'Back to go back', [h('p', { class: 'note', text: note }), grid]);
    ov.firstChild.className += ' picker';
    var scope = N.openOverlay(ov, { scroller: grid });
    fill(grid, function () { if (N.top() === scope) N.refresh(scope); });
  }

  function loading(grid, url, what, cb) {
    grid.appendChild(h('p', { class: 'note', text: 'Getting the list of ' + what + ' from ESPN…' }));
    getJson(url, function (err, data) {
      grid.innerHTML = '';
      if (err) { grid.appendChild(h('p', { class: 'note', text: "Couldn't get the list of " + what + ' from ESPN. Check the internet connection, or try again later.' })); return; }
      cb(data);
    });
  }

  function openCalendarPicker() {
    pickerBase = N.depth();
    pickerScreen('Add holidays or a team', 'Holidays come from Google. Team schedules come from ESPN.', function (grid, done) {
      pickGrid(grid, [{ id: 'pub:holidays', name: 'Holidays', select: openHolidays }].concat(LEAGUES.map(function (l) {
        return { id: 'pub:' + l[0].replace('.', ''), name: l[1], select: function () { openLeague(l); } };
      }), [{ id: 'pub:college', name: 'College', select: openConferences }]));
      done();
    });
  }

  function openHolidays() {
    pickerScreen('Holidays', 'Pick one to add it.', function (grid, done) {
      pickGrid(grid, HOLIDAYS.map(function (x) {
        var c = { kind: 'holiday', id: x[0], name: x[1] };
        return { id: 'hol:' + x[0], name: x[1], added: haveCal(c), select: function () { addCal(c, x[1]); } };
      }));
      done();
    });
  }

  function teamItems(list, sport, league, idPrefix, nameSuffix) {
    return list.slice().sort(byName).map(function (t) {
      var name = t.displayName + (nameSuffix || '');
      var c = { kind: 'espn', sport: sport, league: league, team: String(t.id), name: name, short: t.shortDisplayName || t.displayName };
      return { id: idPrefix + t.id, name: t.displayName, img: logoOf(t), added: haveCal(c), select: function () { addCal(c, name); } };
    });
  }

  function openLeague(l) {
    pickerScreen(l[1], 'Pick a team to add its games.', function (grid, done) {
      loading(grid, ESPN + l[2] + '/' + l[0] + '/teams?limit=1000', 'teams', function (data) {
        pickGrid(grid, teamItems(teamsOf(data), l[2], l[0], 'team:'));
        done();
      });
    });
  }

  // ESPN lists only some conferences (25 of Division I); every other school is under "Other schools".
  function openConferences() {
    pickerScreen('College', 'Pick a conference, then a school.', function (grid, done) {
      loading(grid, COLLEGE + 'groups', 'conferences', function (data) {
        var confs = [];
        ((data.groups && data.groups[0] && data.groups[0].children) || []).forEach(function (g) {
          if (g.teams && g.teams.length) confs.push({ id: g.abbreviation || g.name, displayName: g.name, teams: g.teams });
        });
        confs.sort(byName);
        pickGrid(grid, confs.map(function (g) {
          return { id: 'conf:' + g.id, name: g.displayName, select: function () { openSchools(g.displayName, g.teams); } };
        }).concat([{ id: 'conf:other', name: 'Other schools', select: function () { openOtherSchools(confs); } }]));
        done();
      });
    });
  }

  function openOtherSchools(confs) {
    var listed = {};
    confs.forEach(function (g) { g.teams.forEach(function (t) { listed[t.id] = true; }); });
    pickerScreen('Other schools', 'Schools in conferences not listed, A to Z.', function (grid, done) {
      loading(grid, COLLEGE + 'teams?limit=1000', 'schools', function (data) {
        var rest = teamsOf(data).filter(function (t) { return !listed[t.id]; });
        pickGrid(grid, schoolItems(rest));
        done();
      });
    });
  }

  function schoolItems(list) {
    return list.slice().sort(byName).map(function (t) {
      return { id: 'school:' + t.id, name: t.displayName, img: logoOf(t), select: function () { openSports(t); } };
    });
  }

  function openSchools(title, teams) {
    pickerScreen(title, 'Pick a school.', function (grid, done) { pickGrid(grid, schoolItems(teams)); done(); });
  }

  function openSports(t) {
    pickerScreen(t.displayName, 'Which games?', function (grid, done) {
      pickGrid(grid, COLLEGE_SPORTS.map(function (sp) {
        var name = t.displayName + ' ' + sp[1].toLowerCase();
        var c = { kind: 'espn', sport: sp[0], league: sp[2], team: String(t.id), name: name, short: t.shortDisplayName || t.displayName };
        return { id: 'sport:' + sp[0], name: sp[1], img: logoOf(t), added: haveCal(c), select: function () { addCal(c, name); } };
      }));
      done();
    });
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
    field.value = '';   // never shows a saved secret address in full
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
    }
    var saveBtn = btn('Save', 'cal:save', save);
    var ov = overlay(i >= 0 ? 'Change calendar' : 'Add a calendar', 'Back to cancel', [
      h('ol', { class: 'steps' }, [
        h('li', { text: 'On a computer (Google only shows this on the desktop website), open calendar.google.com \u2192 Settings \u2192 your calendar \u2192 Integrate calendar, and copy \u201cSecret address in iCal format\u201d.' }),
        h('li', { text: 'Email that address to yourself. Open the email on your phone and copy the address from there.' }),
        h('li', { text: 'Select the box below and press OK. In SmartThings on your phone, open this TV\u2019s remote, then its keyboard, paste, and press Done.' }),
        h('li', { text: 'Choose Save.' })
      ]),
      h('p', { class: 'note', text: (cur ? 'Now: ' + C.shortUrl(cur.url) + '. Paste the new address below. ' : '') + 'Keep the address private: anyone who has it can see this calendar.' }),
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
    var list = window.YingScenes.list();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i].name;
    return 'Clock';
  }

  /* Scenes, three to a row. With forAmbient, it picks what ambient mode shows instead of
     starting a scene, and offers the plain clock first. */
  function openScenePicker(forAmbient) {
    var current = S.get().ambientShows;
    var items = (forAmbient ? [{ id: 'clock', name: 'Clock' }] : []).concat(window.YingScenes.list().filter(function (x) { return !(forAmbient && x.interactive); }));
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
    // More than two rows (photo albums added) don't fit: they scroll.
    var tall = rows.length > 2, scroll = tall ? h('div', { class: 'scroller' }, rows) : null;
    var ov = overlay(forAmbient ? 'Ambient mode shows' : 'Scenes', 'Back to close', [
      h('p', { class: 'note', text: forAmbient ? 'Shown after the screen sits idle. Any button brings everything back.' : 'Fills the screen until you press any button.' })
    ].concat(tall ? [scroll] : rows));
    ov.firstChild.className += ' scenes' + (tall ? ' tall' : '');
    N.openOverlay(ov, { initial: initial, scroller: scroll });
  }

  window.YingSettingsUI = {
    openScenePicker: function () { openScenePicker(false); },
    open: openSettings,
    openAppPicker: openAppPicker
  };
})();
