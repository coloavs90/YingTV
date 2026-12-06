/* Remote-control navigation shared by every screen, plus small DOM helpers.

   A screen is a "scope": an element whose focusable things are `.nav-item`s grouped into
   `.nav-row`s. Left/Right move within a row; Up/Down jump to the nearest item in the next row.
   Scopes stack: opening Settings pushes one, Back pops it and focus returns where it was. */
(function () {
  'use strict';

  var KEY = { LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, ENTER: 13, BACK: 10009, ESC: 27, BACKSPACE: 8, IME_DONE: 65376, IME_CANCEL: 65385 };
  var IS_TV = typeof window.tizen !== 'undefined' && !!window.tizen.application;
  var stack = [];
  var anyKeyHook = null;
  var toastTimer;

  /* ---------- DOM helpers ---------- */

  // h('div', { class: 'x', text: 'Hi', onselect: fn }, [children]). Text is always set safely;
  // `html` is only ever used for the app's own SVG icons.
  function h(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) {
      for (var k in attrs) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) continue;
        if (k === 'text') e.textContent = v;
        else if (k === 'html') e.innerHTML = v;
        else if (k === 'class') e.className = v;
        else if (k === 'onselect') e.yingSelect = v;
        else e.setAttribute(k, v === true ? '' : v);
      }
    }
    if (kids !== undefined && kids !== null) {
      [].concat(kids).forEach(function (c) {
        if (c === null || c === undefined || c === false) return;
        e.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
      });
    }
    return e;
  }

  function toast(msg) {
    var t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 3500);
  }

  /* ---------- Scopes ---------- */

  function top() { return stack[stack.length - 1] || null; }

  function rowsOf(scope) {
    var rows = [];
    Array.prototype.forEach.call(scope.el.querySelectorAll('.nav-row'), function (r) {
      var items = Array.prototype.filter.call(r.querySelectorAll('.nav-item'), function (x) {
        return !x.classList.contains('disabled') && x.offsetParent !== null;
      });
      // A row whose CSS reorders its items (.by-x) is walked left to right as it looks.
      if (r.classList.contains('by-x')) items.sort(function (a, b) { return a.getBoundingClientRect().left - b.getBoundingClientRect().left; });
      if (items.length) rows.push(items);
    });
    return rows;
  }

  function locate(scope, el) {
    for (var r = 0; r < scope.rows.length; r++) {
      var c = scope.rows[r].indexOf(el);
      if (c >= 0) return { r: r, c: c };
    }
    return null;
  }

  function byNavId(scope, id) {
    if (!id) return null;
    for (var r = 0; r < scope.rows.length; r++) {
      for (var c = 0; c < scope.rows[r].length; c++) {
        if (scope.rows[r][c].getAttribute('data-nav-id') === id) return scope.rows[r][c];
      }
    }
    return null;
  }

  var FADE = 0.16;   // the share of a scroller's height that .more fades (style.css: 84% to 100%)

  // Keeps the focused item inside a scrolling container (offsets ignore the stage's scale).
  function ensureVisible(scroller, el) {
    var y = 0, n = el;
    while (n && n !== scroller) { y += n.offsetTop; n = n.offsetParent; }
    if (n !== scroller) return;
    var pad = 70, view = scroller.clientHeight;
    // Below, stay clear of the fade over the last 16% of a list with more to come (.more).
    var padBelow = Math.max(pad, Math.round(view * FADE) + 16);
    if (y - pad < scroller.scrollTop) scroller.scrollTop = Math.max(0, y - pad);
    else if (y + el.offsetHeight + padBelow > scroller.scrollTop + view) scroller.scrollTop = y + el.offsetHeight + padBelow - view;
  }

  // Marks a scrolling list that has more below its bottom edge (.more fades the last rows).
  function markMore(scroller) {
    var more = scroller.scrollTop + scroller.clientHeight < scroller.scrollHeight - 4;
    scroller.classList.toggle('more', more);
    // A plain "more below" cue, since the fade alone is easy to miss. It lives beside the list, in
    // its panel, so the fade's mask doesn't touch it.
    var hint = scroller.yingHint, host = scroller.parentNode;
    if (!hint && host) {
      hint = scroller.yingHint = document.createElement('div');
      hint.className = 'scroll-hint';
      hint.setAttribute('aria-hidden', 'true');
      hint.textContent = '\u25bc  More below';
      host.appendChild(hint);
    }
    if (hint) hint.style.display = more ? 'block' : 'none';
  }
  function markAll(root) {
    if (root) [].forEach.call(root.querySelectorAll('.scroller'), markMore);
  }

  function setCur(scope, el) {
    if (scope.cur && scope.cur !== el) scope.cur.classList.remove('focused');
    scope.cur = el;
    if (!el) return;
    var p = locate(scope, el);
    if (p) { scope.r = p.r; scope.c = p.c; }
    scope.navId = el.getAttribute('data-nav-id');
    if (scope === top()) el.classList.add('focused');
    if (scope.scroller) {
      if (scope.r === 0) scope.scroller.scrollTop = 0;
      else ensureVisible(scope.scroller, el);
    }
    if (scope.onFocus) scope.onFocus(el);
  }

  /* Re-reads a scope's rows after its content changed. Focus stays on the same element, or on
     the element with the same data-nav-id, or on the nearest position. */
  function refresh(scope, prefer) {
    scope = scope || top();
    if (!scope) return;
    scope.rows = rowsOf(scope);
    var target = null;
    if (prefer && typeof prefer === 'object') target = locate(scope, prefer) ? prefer : null;
    else if (typeof prefer === 'string') target = byNavId(scope, prefer);
    if (!target && scope.cur && locate(scope, scope.cur)) target = scope.cur;
    if (!target) target = byNavId(scope, scope.navId);
    if (!target && scope.rows.length) {
      var r = Math.min(scope.r, scope.rows.length - 1);
      target = scope.rows[r][Math.min(scope.c, scope.rows[r].length - 1)];
    }
    if (!target && scope.cur) { scope.cur.classList.remove('focused'); scope.cur = null; }
    setCur(scope, target);
    markAll(scope.el);
  }

  /* push({ el, initial, scroller, onBack, onKey(code, e), onEdge(dir), onFocus(el), onSelect(el), onClose }) */
  function push(opts) {
    var under = top();
    if (under && under.cur) under.cur.classList.remove('focused');
    var scope = {
      el: opts.el, scroller: opts.scroller || null, rows: [], r: 0, c: 0, cur: null, navId: null,
      onBack: opts.onBack, onKey: opts.onKey, onEdge: opts.onEdge, onFocus: opts.onFocus,
      onSelect: opts.onSelect, onClose: opts.onClose
    };
    stack.push(scope);
    refresh(scope, opts.initial);
    return scope;
  }

  function pop() {
    if (stack.length <= 1) return;
    var s = stack.pop();
    if (s.cur) s.cur.classList.remove('focused');
    if (s.onClose) s.onClose();
    refresh(top());
  }

  /* Shows an overlay element on the stage and makes it the active scope; Back closes it. */
  function openOverlay(el, opts) {
    opts = opts || {};
    document.getElementById('stage').appendChild(el);
    var onClose = opts.onClose;
    opts.el = el;
    opts.onClose = function () {
      if (el.parentNode) el.parentNode.removeChild(el);
      if (onClose) onClose();
    };
    return push(opts);
  }

  function select(scope, el) {
    if (!el) return;
    el.classList.add('pressed');
    setTimeout(function () { el.classList.remove('pressed'); }, 150);
    if (el.yingSelect) el.yingSelect(el);
    else if (scope.onSelect) scope.onSelect(el);
  }

  function centerX(el) { var b = el.getBoundingClientRect(); return b.left + b.width / 2; }

  function moveVertical(scope, dir) {
    var target = scope.r + dir;
    if (!scope.cur || target < 0 || target >= scope.rows.length) return false;
    var x = centerX(scope.cur), best = 0, bestD = Infinity;
    scope.rows[target].forEach(function (el, i) {
      var d = Math.abs(centerX(el) - x);
      if (d < bestD) { bestD = d; best = i; }
    });
    setCur(scope, scope.rows[target][best]);
    return true;
  }

  function moveHorizontal(scope, dir) {
    if (!scope.cur) return false;
    var row = scope.rows[scope.r], c = scope.c + dir;
    if (c < 0 || c >= row.length) return false;
    setCur(scope, row[c]);
    return true;
  }

  function isBack(code) {
    return code === KEY.BACK || (!IS_TV && (code === KEY.ESC || code === KEY.BACKSPACE));
  }

  function onKey(e) {
    var code = e.keyCode;
    var navKey = [KEY.LEFT, KEY.UP, KEY.RIGHT, KEY.DOWN, KEY.ENTER].indexOf(code) >= 0 || isBack(code);
    if (anyKeyHook && anyKeyHook(e)) { e.preventDefault(); return; }
    // A real text box being typed in (the TV's keyboard, a phone keyboard through SmartThings,
    // or a plugged-in one) gets every key except these: Up/Down leave it and move on, and
    // Back, Enter or the TV keyboard's Done/Cancel leave it and stay on it.
    var ae = document.activeElement;
    if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA')) {
      var leave = code === KEY.BACK || code === KEY.ESC || code === KEY.ENTER || code === KEY.IME_DONE || code === KEY.IME_CANCEL;
      if (!leave && code !== KEY.UP && code !== KEY.DOWN) return;
      ae.blur();
      if (leave) { e.preventDefault(); return; }
    }
    var s = top();
    if (!s) return;
    if (s.onKey && s.onKey(code, e)) { e.preventDefault(); return; }
    if (!navKey) return;
    e.preventDefault();

    // Back never exits the app: it only closes whatever is on top.
    if (isBack(code)) { if (s.onBack) s.onBack(); else pop(); return; }

    var moved;
    switch (code) {
      case KEY.LEFT: moved = moveHorizontal(s, -1); break;
      case KEY.RIGHT: moved = moveHorizontal(s, 1); break;
      case KEY.UP: moved = moveVertical(s, -1); break;
      case KEY.DOWN: moved = moveVertical(s, 1); break;
      case KEY.ENTER: select(s, s.cur); return;
    }
    if (!moved && s.onEdge) {
      s.onEdge({ 37: 'left', 38: 'up', 39: 'right', 40: 'down' }[code]);
    }
  }

  function itemFrom(target, scope) {
    var it = target && target.closest ? target.closest('.nav-item') : null;
    return it && scope.el.contains(it) && locate(scope, it) ? it : null;
  }

  function init() {
    document.addEventListener('keydown', onKey);
    // Scroll events don't bubble; caught on the way down, they cover every list.
    document.addEventListener('scroll', function (e) {
      var t = e.target;
      if (t && t.classList && t.classList.contains('scroller')) markMore(t);
    }, true);
    // Mouse support for the browser preview.
    document.addEventListener('mousemove', function (e) {
      var s = top(), it = s && itemFrom(e.target, s);
      if (it && it !== s.cur) setCur(s, it);
    });
    document.addEventListener('click', function (e) {
      var s = top(), it = s && itemFrom(e.target, s);
      if (it) { setCur(s, it); select(s, it); }
    });
  }

  window.YingNav = {
    KEY: KEY,
    IS_TV: IS_TV,
    h: h,
    toast: toast,
    init: init,
    push: push,
    pop: pop,
    openOverlay: openOverlay,
    refresh: refresh,
    focus: function (el) { var s = top(); if (s) { s.rows = rowsOf(s); setCur(s, el); } },
    top: top,
    depth: function () { return stack.length; },
    isBack: isBack,
    // fn(event) runs before every key; return true to swallow the key (used to wake ambient mode).
    onAnyKey: function (fn) { anyKeyHook = fn; }
  };
})();
