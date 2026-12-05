/* The "Up next" panel on the home screen's right column: the next events from every calendar,
   each with its calendar's color, day, time and title. Until a calendar is added, a placeholder
   holds the column and OK on it opens Settings at Calendars. */
(function () {
  'use strict';

  var S = window.YingSettings, C = window.YingCalendar, N = window.YingNav, h = N.h;
  var DAY = 24 * 60 * 60 * 1000;
  var WEEK_DAYS = 7, SCROLL_STEP = 300;
  var PANEL_DAYS = 14, PANEL_MAX = 16;   // at most; fewer when they don't fit (fit() below)
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  var panel = null, list = null, placeholder = null;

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

  var WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  // "7 PM" or "7:30 PM" (12-hour), "19:00" (24-hour). keepMin keeps ":00" so a range lines up.
  function clock(d, keepMin) {
    var p = S.clockParts(d.getHours(), d.getMinutes());
    return { t: p.suffix && !keepMin && d.getMinutes() === 0 ? p.main.replace(/:00$/, '') : p.main, s: p.suffix };
  }

  function startLabel(it) {
    if (it.allDay) return 'All day';
    if (it.tbd) return 'Time TBD';
    var c = clock(new Date(it.start), false);
    return c.t + (c.s ? ' ' + c.s : '');
  }

  // Like a phone calendar: "6 – 8 PM", "7:00 – 9:30 PM", "11 AM – 2 PM". Games only have a start.
  function timeLabel(it) {
    if (it.allDay || it.tbd || !(it.end > it.start) || (it.cal && it.cal.kind === 'espn')) return startLabel(it);
    var s = new Date(it.start), e = new Date(it.end), keep = s.getMinutes() !== 0 || e.getMinutes() !== 0;
    var a = clock(s, keep), b = clock(e, keep);
    if (!a.s) return a.t + ' – ' + b.t;
    if (a.s === b.s) return a.t + ' – ' + b.t + ' ' + b.s;
    return a.t + ' ' + a.s + ' – ' + b.t + ' ' + b.s;
  }

  // A game that has started (or ended) with a score from ESPN.
  function scored(it) { return (it.state === 'in' || it.state === 'post') && it.hs !== '' && it.as !== ''; }
  function scoreTitle(it) { return it.away + ' ' + it.as + ' · ' + it.home + ' ' + it.hs; }

  function card(it) {
    var live = scored(it);
    return h('div', { class: 'ev', style: 'background-color:' + it.color }, [
      h('div', { class: 'what', text: live ? scoreTitle(it) : it.title }),
      h('div', { class: 'sub', text: live
        ? it.detail + (it.state === 'in' && it.tv ? ' · ' + it.tv : '')
        : timeLabel(it) + (it.tv ? ' · ' + it.tv : '') })
    ]);
  }

  // One day: the weekday and date on the left (today's date circled), its events as cards.
  function dayGroup(dayMs, now, items, emptyText) {
    var d = new Date(dayMs);
    return h('div', { class: 'daygrp' + (midnight(dayMs) === midnight(now) ? ' today' : '') }, [
      h('div', { class: 'date' }, [h('div', { class: 'wd', text: WD[d.getDay()] }), h('div', { class: 'dn', text: String(d.getDate()) })]),
      h('div', { class: 'cards' }, items.length ? items.map(card) : [h('p', { class: 'none', text: emptyText })])
    ]);
  }

  // Draws (or clears) the panel. The card element stays the same between redraws, so focus
  // on it isn't lost when events change.
  function renderPanel() {
    var box = document.getElementById('agenda');
    if (!box) return;
    if (!S.get().calendars.length) {
      if (!placeholder) {
        panel = list = null;
        // The same nav id as the panel, so focus stays put when the first calendar is added.
        placeholder = h('button', { class: 'tile agenda-card placeholder nav-item', 'data-nav-id': 'agenda' }, h('div', { class: 'evs' }, [
          h('h3', { text: 'Your calendar' }),
          h('p', { text: 'What\u2019s coming up shows here: your Google Calendar, holidays, your teams\u2019 games.' }),
          h('p', { class: 'go', text: 'OK \u00b7 add one in Settings' })
        ]));
        placeholder.yingSelect = function () { window.YingSettingsUI.open('add-cal'); };
        box.innerHTML = '';
        box.appendChild(h('div', { class: 'nav-row' }, placeholder));
      }
      return;
    }
    placeholder = null;
    if (!panel) {
      list = h('div', { class: 'evs' });
      panel = h('button', { class: 'tile agenda-card nav-item', 'data-nav-id': 'agenda' }, list);
      panel.yingSelect = openWeek;
      box.innerHTML = '';
      box.appendChild(h('div', { class: 'nav-row' }, panel));
    }
    var now = Date.now(), items = C.upcoming(now, now + PANEL_DAYS * DAY).slice(0, PANEL_MAX);
    list.innerHTML = '';
    if (!items.length) { list.appendChild(h('p', { class: 'none', text: 'Nothing in the next 2 weeks' })); return; }
    // Events already under way count as today.
    var groups = [], last = null;
    items.forEach(function (it) {
      var day = midnight(Math.max(it.start, now));
      if (!last || last.day !== day) { last = { day: day, items: [] }; groups.push(last); }
      last.items.push(it);
    });
    groups.forEach(function (g) { list.appendChild(dayGroup(g.day, now, g.items)); });
    fit();
  }

  // Drops the last events until what's left fits inside the panel (the TV's font is wider
  // than most browsers', so this is measured rather than counted).
  function fit() {
    var bottom = panel.getBoundingClientRect().bottom - 12, evs = list.querySelectorAll('.ev');
    for (var i = evs.length - 1; i > 0 && evs[i].getBoundingClientRect().bottom > bottom; i--) {
      var grp = evs[i].parentNode;
      grp.removeChild(evs[i]);
      if (!grp.children.length) list.removeChild(grp.parentNode);
    }
  }

  /* ---------- The next 7 days (OK on the panel) ---------- */

  function openWeek() {
    var now = Date.now(), t = new Date(now), scroller = h('div', { class: 'scroller' });
    for (var d = 0; d < WEEK_DAYS; d++) {
      var start = new Date(t.getFullYear(), t.getMonth(), t.getDate() + d).getTime();
      var end = new Date(t.getFullYear(), t.getMonth(), t.getDate() + d + 1).getTime();
      // Today lists only what isn't over yet.
      scroller.appendChild(dayGroup(start, now, C.upcoming(d === 0 ? now : start, end), 'Nothing planned'));
    }
    var box = h('div', { class: 'panel week' }, [
      h('div', { class: 'panel-head' }, [h('h2', { text: 'Next 7 days' }), h('span', { class: 'hint', text: '▲ ▼ scroll  ·  Back to close' })]),
      scroller
    ]);
    N.openOverlay(h('div', { class: 'overlay' }, box), {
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
    var on = C.upcoming(now, now + DAY).filter(function (it) { return it.state === 'in' && scored(it); });
    if (on.length) return 'Now: ' + scoreTitle(on[0]) + ' · ' + on[0].detail;
    var items = C.upcoming(now, now + DAY).filter(function (it) { return !it.allDay && !it.tbd && it.start >= now; });
    if (!items.length) return '';
    var it = items[0];
    return 'Next: ' + it.title + ' \u00b7 ' + dayLabel(it.start, now).toLowerCase() + ' ' + startLabel(it);
  }

  C.onUpdate(renderPanel);

  window.YingAgenda = {
    renderPanel: renderPanel,
    openWeek: openWeek,
    nextLine: nextLine,
    dayLabel: dayLabel,
    timeLabel: timeLabel,
    startLabel: startLabel
  };
})();
