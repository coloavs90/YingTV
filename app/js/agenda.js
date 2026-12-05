/* The "Up next" panel on the home screen: the next events from every calendar, each with its
   calendar's color, day, time and title. Only shown when at least one calendar is added. */
(function () {
  'use strict';

  var S = window.YingSettings, C = window.YingCalendar, N = window.YingNav, h = N.h;
  var DAY = 24 * 60 * 60 * 1000;
  var WEEK_DAYS = 7, SCROLL_STEP = 300;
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
      card.yingSelect = openWeek;
      box.innerHTML = '';
      box.appendChild(h('div', { class: 'nav-row' }, card));
    }
    var now = Date.now(), items = C.upcoming(now, now + PANEL_DAYS * DAY).slice(0, PANEL_MAX);
    list.innerHTML = '';
    if (!items.length) list.appendChild(h('p', { class: 'none', text: 'Nothing in the next 2 weeks' }));
    items.forEach(function (it) { list.appendChild(eventRow(it, now)); });
  }

  /* ---------- The next 7 days (OK on the panel) ---------- */

  function weekDay(d, now) {
    var t = new Date(now), start = new Date(t.getFullYear(), t.getMonth(), t.getDate() + d).getTime();
    var end = new Date(t.getFullYear(), t.getMonth(), t.getDate() + d + 1).getTime();
    var day = new Date(start), name = d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : DAYS[day.getDay()];
    // Today lists only what isn't over yet.
    var items = C.upcoming(d === 0 ? now : start, end);
    return h('section', { class: 'day' }, [h('h3', { text: name + ' \u00b7 ' + MON[day.getMonth()] + ' ' + day.getDate() })].concat(
      items.length ? items.map(function (it) {
        return h('div', { class: 'wk-ev' }, [
          h('span', { class: 't' }, [h('span', { class: 'dot', style: 'background-color:' + it.color }), h('span', { text: timeLabel(it) })]),
          h('span', { class: 'what', text: titleOf(it) })
        ]);
      }) : [h('p', { class: 'none', text: 'Nothing planned' })]));
  }

  function openWeek() {
    var now = Date.now(), scroller = h('div', { class: 'scroller' });
    for (var d = 0; d < WEEK_DAYS; d++) scroller.appendChild(weekDay(d, now));
    var panel = h('div', { class: 'panel week' }, [
      h('div', { class: 'panel-head' }, [h('h2', { text: 'Next 7 days' }), h('span', { class: 'hint', text: '\u25b2 \u25bc scroll  \u00b7  Back to close' })]),
      scroller
    ]);
    N.openOverlay(h('div', { class: 'overlay' }, panel), {
      onKey: function (code) {
        if (code === N.KEY.UP || code === N.KEY.DOWN) {
          scroller.scrollTop += code === N.KEY.DOWN ? SCROLL_STEP : -SCROLL_STEP;
          return true;
        }
        if (code === N.KEY.ENTER) { N.pop(); return true; }
        return false;
      }
    });
  }

  /* ---------- Ambient mode: "Next: Dentist · today 2:30 PM" ---------- */

  // The next event with a set time starting within 24 hours, or '' (all-day events and games
  // without a time are left out: they have no moment to point to).
  function nextLine(now) {
    now = now || Date.now();
    var items = C.upcoming(now, now + DAY).filter(function (it) { return !it.allDay && !it.tbd && it.start >= now; });
    if (!items.length) return '';
    var it = items[0];
    return 'Next: ' + it.title + ' \u00b7 ' + dayLabel(it.start, now).toLowerCase() + ' ' + timeLabel(it);
  }

  C.onUpdate(renderPanel);

  window.YingAgenda = {
    renderPanel: renderPanel,
    openWeek: openWeek,
    nextLine: nextLine,
    dayLabel: dayLabel,
    timeLabel: timeLabel,
    titleOf: titleOf
  };
})();
