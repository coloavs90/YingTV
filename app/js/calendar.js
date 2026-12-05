/* Google Calendar, read from a calendar's "secret address in iCal format" (no sign-in).
   For now this only checks that an address can be read; the home-screen card comes next. */
(function () {
  'use strict';

  var TIMEOUT_MS = 20000;

  // "calendar.google.com/…/basic.ics": enough to recognize an address without showing the
  // secret part on screen.
  function shortUrl(url) {
    var m = /^https:\/\/([^\/]+)\/(?:.*\/)?([^\/?#]*)/.exec(url || '');
    if (!m) return url || '';
    return m[1] + (m[2] ? '/…/' + m[2] : '');
  }

  /* cb(error, info): info = { events, name } when the address returns a calendar; error is a
     sentence to show when it doesn't. */
  function check(url, cb) {
    var xhr = new XMLHttpRequest(), done = false;
    function finish(err, info) { if (!done) { done = true; cb(err, info); } }
    try {
      xhr.open('GET', url, true);
      xhr.timeout = TIMEOUT_MS;
      xhr.onload = function () {
        var text = xhr.responseText || '';
        if (xhr.status === 404 || xhr.status === 403 || xhr.status === 401) {
          finish("Google didn't recognize this address. Copy it again from Google Calendar.");
        } else if (xhr.status !== 200) {
          finish('The calendar server answered with an error (' + xhr.status + '). Try again later.');
        } else if (!/BEGIN:VCALENDAR/.test(text)) {
          finish("That address isn't a calendar. Use the one labeled “Secret address in iCal format”.");
        } else {
          var name = /\r?\nX-WR-CALNAME:([^\r\n]*)/.exec(text);
          finish(null, { events: (text.match(/BEGIN:VEVENT/g) || []).length, name: name ? name[1].replace(/\\,/g, ',') : '' });
        }
      };
      xhr.onerror = function () { finish("Couldn't reach the calendar. Check the TV's internet connection."); };
      xhr.ontimeout = function () { finish('The calendar took too long to answer. Try again later.'); };
      xhr.send();
    } catch (e) {
      finish("Couldn't read that address.");
    }
  }

  window.YingCalendar = { check: check, shortUrl: shortUrl };
})();
