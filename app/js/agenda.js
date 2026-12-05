/* The "Up next" panel on the home screen: the next events from every calendar, each with its
   calendar's color, day, time and title. Only shown when at least one calendar is added. */
(function () {
  'use strict';

  var S = window.YingSettings, C = window.YingCalendar, h = window.YingNav.h;
  var DAY = 24 * 60 * 60 * 1000;
  var PANEL_DAYS = 14, PANEL_MAX = 6;
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  var card = null, list = null;

  function midnight(ms) { var d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); }

  // "Today", "Tomorrow", a weekday within the week, else "Dec 24". Something already going on
  // (a trip that began yesterday) reads "Today".
  function dayLabel(ms, now) {
    var diff = Math.round((midnight(ms) - midnight(now)) / DAY), d = new Date(ms);
    if (diff <= 0) return 'Today';
    if (diff === 1) return 'Tomorrow';
    if (diff < 7) return DAYS[d.getDay()];
    return MON[d.getMonth()] + ' ' + d.getDate();
  }

  function timeLabel(it) {
    if (it.allDay) return 'All day';
    if (it.tbd) return 'TBD';
    var d = new Date(it.start);
    return S.timeText(d.getHours(), d.getMinutes());
  }

  function titleOf(it) { return it.title + (it.tv ? ' · ' + it.tv : ''); }

  function eventRow(it, now) {
    return h('div', { class: 'ev' }, [
      h('div', { class: 'when' }, [
        h('span', { class: 'dot', style: 'background-color:' + it.color }),
        h('span', { text: dayLabel(it.start, now) + ' · ' + timeLabel(it) })
      ]),
      h('div', { class: 'what', text: titleOf(it) })
    ]);
  }

  // Draws (or clears) the panel. The card element stays the same between redraws, so focus
  // on it isn't lost when events change.
  function renderPanel() {
    var box = document.getElementById('agenda');
    if (!box) return;
    if (!S.get().calendars.length) { box.innerHTML = ''; card = list = null; return; }
    if (!card) {
      list = h('div', { class: 'evs' });
      card = h('button', { class: 'tile agenda-card nav-item', 'data-nav-id': 'agenda' }, [h('h2', { text: 'Up next' }), list]);
      box.innerHTML = '';
      box.appendChild(h('div', { class: 'nav-row' }, card));
    }
    var now = Date.now(), items = C.upcoming(now, now + PANEL_DAYS * DAY).slice(0, PANEL_MAX);
    list.innerHTML = '';
    if (!items.length) list.appendChild(h('p', { class: 'none', text: 'Nothing in the next 2 weeks' }));
    items.forEach(function (it) { list.appendChild(eventRow(it, now)); });
  }

  C.onUpdate(renderPanel);

  window.YingAgenda = {
    renderPanel: renderPanel,
    dayLabel: dayLabel,
    timeLabel: timeLabel,
    titleOf: titleOf
  };
})();
