/* The home screen's app grid: 2 columns x 3 rows, apps 7-12 on a second page. Only the page
   showing is in the layout (the other is display:none), so the remote never lands on it. */
(function () {
  'use strict';

  var S = window.YingSettings, N = window.YingNav, L = window.YingLauncher, h = N.h;
  var COLS = 2, ROWS = 3, PAGE = COLS * ROWS;
  var appsRow, dotsEl, page = 0, count = 0;

  function pages() { return count > PAGE ? 2 : 1; }

  // Shows page n (0 or 1), clamped to a page that has tiles.
  function setAppPage(n) {
    page = Math.max(0, Math.min(n, pages() - 1));
    [].forEach.call(appsRow.children, function (row, i) {
      row.classList.toggle('pg-off', Math.floor(i / ROWS) !== page);
    });
    dotsEl.textContent = pages() > 1 ? (page ? '○ ●' : '● ○') : '';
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

  window.YingHome = {
    init: function () { appsRow = document.getElementById('apps-row'); dotsEl = document.getElementById('apps-dots'); },
    render: render,
    firstTile: firstTile,
    appPage: function () { return page; },
    setAppPage: setAppPage,
    key: function () { return false; }   // the remote across the columns: see Task 4
  };
})();
