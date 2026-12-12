/* The home screen's app grid (2 columns x 3 rows, apps 7-12 on a second page) and the remote
   across the three columns. Only the page showing is in the layout (the other is
   display:none), so focus never lands on it. YingNav walks rows in DOM order, which can't
   express side-by-side columns, so key() handles every arrow on the home screen. */
(function () {
  'use strict';

  var S = window.YingSettings, N = window.YingNav, L = window.YingLauncher, h = N.h;
  var COLS = 2, ROWS = 3, PAGE = COLS * ROWS;
  var appsRow, dotsEl, page = 0, count = 0;
  var lastCity = null, lastTile = null, edge = function () {};

  function pages() { return count > PAGE ? 2 : 1; }

  // Shows page n (0 or 1), clamped to a page that has tiles.
  function setAppPage(n) {
    page = Math.max(0, Math.min(n, pages() - 1));
    [].forEach.call(appsRow.children, function (row, i) {
      row.classList.toggle('pg-off', Math.floor(i / ROWS) !== page);
    });
    dotsEl.textContent = pages() > 1 ? (page ? '○ ●  ▲' : '● ○  ▼') : '';   // the arrow: Up/Down changes page
  }

  function render() {
    var buttons = [];
    appsRow.innerHTML = '';
    S.get().tiles.forEach(function (t) {
      var info = L.tileInfo(t);
      if (!info) return;
      buttons.push(h('button', {
        class: 'tile app nav-item', 'data-nav-id': 'tile:' + info.key,
        onselect: function () { L.launchTile(t); }
      }, [L.iconEl(info), h('span', { class: 'label', text: info.name })]));
    });
    if (!buttons.length) {
      buttons.push(h('button', {
        class: 'tile app add nav-item', 'data-nav-id': 'tile:add',
        onselect: function () { window.YingSettingsUI.openAppPicker(); }
      }, [h('span', { class: 'icon plus', text: '+' }), h('span', { class: 'label', text: 'Add an app' })]));
    }
    count = buttons.length;
    // Each row of two is a nav-row; a lone last tile keeps its spot on the left.
    for (var i = 0; i < count; i += COLS) {
      appsRow.appendChild(h('div', { class: 'row nav-row' }, buttons.slice(i, i + COLS)));
    }
    setAppPage(page);
    fitLabels();
  }

  // Names too long for their tiles first shrink a little (every name together, so they stay
  // one size), then wrap onto two lines, shrinking further if two lines aren't enough; only a
  // name that still doesn't fit at 24px is cut short. Measured, because the TV's font is wider
  // than most browsers' and a fixed size would cut names early there. Labels on the hidden
  // page are measured by showing it for a moment.
  function fitLabels() {
    var labels = [].slice.call(appsRow.querySelectorAll('.tile.app .label'));
    if (!labels.length) return;
    var hidden = [].slice.call(appsRow.querySelectorAll('.pg-off'));
    hidden.forEach(function (r) { r.classList.remove('pg-off'); });
    labels.forEach(function (l) { l.style.fontSize = ''; l.classList.remove('two-line'); });
    var base = parseFloat(window.getComputedStyle(labels[0]).fontSize), min = Math.max(24, Math.round(base * 0.8));
    function overflows(l) { return l.scrollWidth > l.clientWidth + 1; }
    function setSize(px) { labels.forEach(function (l) { l.style.fontSize = px ? px + 'px' : ''; }); }
    function tooTall(l) { return l.classList.contains('two-line') && l.scrollHeight > l.clientHeight + 1; }
    var size = base;
    while (size > min && labels.some(overflows)) setSize(size -= 2);
    labels.forEach(function (l) { if (overflows(l)) l.classList.add('two-line'); });
    // A name that needs more than two lines makes every name a little smaller still.
    while (size > 24 && labels.some(tooTall)) {
      setSize(size -= 2);
      labels.forEach(function (l) { l.classList.remove('two-line'); if (overflows(l)) l.classList.add('two-line'); });
    }
    hidden.forEach(function (r) { r.classList.add('pg-off'); });
  }

  function firstTile() { return appsRow.querySelector('.nav-item'); }

  /* ---------- The remote ---------- */
  var K = N.KEY;

  function shown(el) { return !!(el && el.offsetParent !== null && document.body.contains(el)); }
  function byId(id) { return document.querySelector('#ui [data-nav-id="' + id + '"]'); }
  function rows() { return [].slice.call(appsRow.children); }
  function visibleRows() { return rows().filter(shown); }
  function tileAt(row, c) { return row.children[Math.min(c, row.children.length - 1)]; }
  function cities() { return [].slice.call(document.querySelectorAll('#weather-cards .wx')); }
  function calendar() { return document.querySelector('#agenda .agenda-card'); }

  function go(el) { if (el) N.focus(el); return true; }

  // The weather column: the last city focused if it's showing, else the first one showing.
  function toWeather() {
    if (shown(lastCity)) return go(lastCity);
    return go(cities().filter(shown)[0]);
  }
  function toGrid() {
    if (shown(lastTile)) return go(lastTile);
    return go(visibleRows()[0] && visibleRows()[0].children[0]);
  }

  function cityKey(cur, code) {
    var list = cities(), i = list.indexOf(cur), W = window.YingWeather, size = W.PAGE_SIZE;
    if (code === K.UP) {
      if (i % size) return go(list[i - 1]);
      if (i >= size) { W.setPage(W.page() - 1); return go(list[i - 1]); }
      edge('up');
      return true;
    }
    if (code === K.DOWN) {
      if (i + 1 >= list.length) return true;
      if ((i + 1) % size === 0) W.setPage(W.page() + 1);
      return go(list[i + 1]);
    }
    // Right: the tile in the grid's left column on the same level (first city, top row...).
    if (code === K.RIGHT) {
      var vis = visibleRows();
      return go(vis[Math.min(i % size, vis.length - 1)].children[0]);
    }
    return true;
  }

  function tileKey(cur, code) {
    var all = rows(), row = cur.parentNode, r = all.indexOf(row), c = [].indexOf.call(row.children, cur);
    if (code === K.LEFT) return c ? go(row.children[c - 1]) : toWeather();
    if (code === K.RIGHT) return cur.nextElementSibling ? go(cur.nextElementSibling) : go(calendar());
    if (code === K.UP) {
      if (r % ROWS) return go(tileAt(all[r - 1], c));
      if (r >= ROWS) { setAppPage(page - 1); return go(tileAt(all[r - 1], c)); }
      edge('up');
      return true;
    }
    // Down: the next row (turning the page after the third), else the buttons below: Scenes under the left column, Settings under the right.
    if (r + 1 < all.length) {
      if ((r + 1) % ROWS === 0) setAppPage(page + 1);
      return go(tileAt(all[r + 1], c));
    }
    return go(byId(c ? 'settings' : 'scenes'));
  }

  // The buttons under the tiles, left to right. Left of the first is the weather, right of the last the calendar.
  var BUTTONS = ['scenes', 'nightsky', 'settings'];

  function buttonKey(cur, code) {
    var i = BUTTONS.indexOf(cur.getAttribute('data-nav-id')), settings = i === BUTTONS.length - 1;
    if (code === K.LEFT) return i ? go(byId(BUTTONS[i - 1])) : toWeather();
    if (code === K.RIGHT) return settings ? go(calendar()) : go(byId(BUTTONS[i + 1]));
    if (code === K.UP) {
      var vis = visibleRows(), bottom = vis[vis.length - 1];
      return go(bottom && tileAt(bottom, settings ? 1 : 0));
    }
    return true;
  }

  // Every arrow on the home screen; true when handled (even with nowhere to go).
  function key(cur, code) {
    if (!cur || [K.LEFT, K.UP, K.RIGHT, K.DOWN].indexOf(code) < 0) return false;
    if (cur.classList.contains('wx')) return cityKey(cur, code);
    if (appsRow.contains(cur)) return tileKey(cur, code);
    if (cur.id === 'scenes-btn' || cur.id === 'nightsky-btn' || cur.id === 'settings-btn') return buttonKey(cur, code);
    if (cur === calendar()) {
      if (code === K.LEFT) return toGrid();
      if (code === K.UP) edge('up');
      return true;
    }
    return false;
  }

  // Remembers where the remote was in each column, for coming back to it.
  function noteFocus(el) {
    if (el.classList.contains('wx')) lastCity = el;
    else if (appsRow.contains(el)) lastTile = el;
  }

  // Back: the first app on page 1.
  function home() {
    setAppPage(0);
    N.focus(firstTile());
  }

  window.YingHome = {
    // opts.edge(dir): called on Up with nowhere to go (main.js counts these for diagnostics).
    init: function (opts) {
      appsRow = document.getElementById('apps-row');
      dotsEl = document.getElementById('apps-dots');
      if (opts && opts.edge) edge = opts.edge;
    },
    render: render,
    firstTile: firstTile,
    appPage: function () { return page; },
    setAppPage: setAppPage,
    key: key,
    noteFocus: noteFocus,
    home: home
  };
})();
