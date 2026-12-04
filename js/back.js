/* Getting back to the store (js/back.js v4, Dec 3 2026, Alex).
   1. "Back to the store" / "Back to the baskets" put you back on the home page at the spot you left.
   2. ONE home page per browser tab. Every way back to the store from another page (the back link, the
      SEBASTIANMACAN logo, the Effects / Instruments / MIDI menu, any other link to the home page) steps BACK
      through the tab's history to the home page you already have open, instead of opening another copy.
      Why: iPhones keep earlier pages in memory, each copy of the home page holds video players, and after two
      or three copies every loop on the site went black until you typed the address again.
      - the back link returns to the spot you left; the logo goes to the top; a menu link goes to its section
      - no home page earlier in this tab (you landed straight on a product page) = the link works as a plain link
      - ?loopfix=0 on any page turns the stepping off for that browser tab */
(function () {
  'use strict';
  var YKEY = 'sm_home_y', FLAG = 'sm_back', IDX = 'sm_idx', HOME = 'sm_home_idx', GO = 'sm_go';
  function get(k) { try { return sessionStorage.getItem(k); } catch (_) { return null; } }
  function set(k, v) { try { sessionStorage.setItem(k, v); } catch (_) {} }
  function del(k) { try { sessionStorage.removeItem(k); } catch (_) {} }
  function isHome(path) { return path === '/' || /\/index\.html$/.test(path); }
  function num(v) { return v === null || v === '' || isNaN(+v) ? null : +v; }
  var HOMEPAGE = isHome(location.pathname), ON = get('sm_loopfix') !== '0';

  /* every page gets a number: its place in this tab's history. It lives in the history entry itself,
     so it is still right after the back button, a reload, or a page brought back from the phone's memory. */
  var myIdx = null;
  try {
    var st = history.state;
    if (st && typeof st.smIdx === 'number') myIdx = st.smIdx;
    else {
      var cur = num(get(IDX));
      myIdx = cur === null ? 0 : cur + 1;
      var ns = {}; if (st && typeof st === 'object') for (var k in st) ns[k] = st[k];
      ns.smIdx = myIdx; history.replaceState(ns, '');
    }
  } catch (_) { myIdx = null; }

  var settle = null;                                   /* home page: where to put the screen after a step back */
  function arrive() {
    if (myIdx !== null) { set(IDX, String(myIdx)); if (HOMEPAGE) set(HOME, String(myIdx)); }
    var go = null; try { go = JSON.parse(get(GO) || 'null'); } catch (_) {}
    if (!go) return;
    del(GO);
    if (Date.now() - go.t > 5000) return;
    if (!HOMEPAGE) { del(HOME); location.replace(go.url); return; }       /* stepped back onto the wrong page: just open the link */
    if (go.kind !== 'spot' && settle) settle(go.kind === 'hash' ? go.hash : '');
  }
  window.addEventListener('pageshow', arrive);

  if (HOMEPAGE) {
    var target = null, flag = +get(FLAG), y = +get(YKEY);
    del(FLAG);
    if (flag && Date.now() - flag < 15000 && y > 0) target = y;
    function here() { return Math.round(window.pageYOffset || document.documentElement.scrollTop || 0); }
    function save() { if (target === null) set(YKEY, String(here())); }
    function jump(yy) {
      var de = document.documentElement, was = de.style.scrollBehavior;
      de.style.scrollBehavior = 'auto'; window.scrollTo(0, yy); de.style.scrollBehavior = was;
    }
    /* hold a position for a moment (the browser puts its own remembered position back a beat later,
       and the page keeps growing while pictures arrive); any touch ends it */
    function hold(where, n) {
      var live = true, tries = 0;
      function stop() { live = false; }
      ['touchstart', 'wheel', 'keydown', 'mousedown'].forEach(function (ev) { window.addEventListener(ev, stop, { passive: true, capture: true, once: true }); });
      (function tick() { if (!live) return; jump(where()); if (++tries < n) setTimeout(tick, 120); })();
    }
    settle = function (hash) {
      if (hash) { try { history.replaceState(history.state, '', '/#' + hash); } catch (_) {} }
      else if (location.hash) { try { history.replaceState(history.state, '', location.pathname); } catch (_) {} }
      hold(function () {
        var el = hash && document.getElementById(hash);
        return el ? Math.max(0, Math.round(el.getBoundingClientRect().top + here() - (parseFloat(getComputedStyle(el).scrollMarginTop) || 0))) : 0;
      }, 6);
    };
    if (target !== null) {
      try { history.scrollRestoration = 'manual'; } catch (_) {}
      var t0 = target;
      hold(function () { return t0; }, 12);
      setTimeout(function () { target = null; try { history.scrollRestoration = 'auto'; } catch (_) {} }, 1900);
      ['touchstart', 'wheel', 'keydown', 'mousedown'].forEach(function (ev) { window.addEventListener(ev, function () { target = null; }, { passive: true, capture: true, once: true }); });
    }
    var timer = 0;
    window.addEventListener('scroll', function () { if (timer) return; timer = setTimeout(function () { timer = 0; save(); }, 120); }, { passive: true });
    window.addEventListener('pagehide', save);
    document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('a,[data-warp]')) save(); }, true);
    return;
  }

  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
    var u; try { u = new URL(a.href, location.href); } catch (_) { return; }
    if (u.origin !== location.origin || !isHome(u.pathname) || u.search) return;
    var hash = u.hash.replace(/^#/, ''), backLink = /Back to the/.test(a.textContent || '');
    var fromHome = false;
    try { var r = new URL(document.referrer); fromHome = r.origin === location.origin && isHome(r.pathname); } catch (_) {}
    /* the back link returns to the spot you left; a back link that names a section ("Back to the baskets")
       does that only when you came straight from the home page, otherwise it goes to its section */
    var kind = backLink && (!hash || fromHome) ? 'spot' : hash ? 'hash' : 'top';
    var homeIdx = num(get(HOME));
    function plain() {
      if (kind === 'spot' && +get(YKEY) > 0) { set(FLAG, String(Date.now())); location.href = '/'; }
      else location.href = u.href;
    }
    if (ON && myIdx !== null && homeIdx !== null && homeIdx < myIdx) {
      e.preventDefault();
      set(GO, JSON.stringify({ t: Date.now(), kind: kind, hash: hash, url: kind === 'spot' ? location.origin + '/' : u.href }));
      var left = false, t = setTimeout(function () { if (!left && !document.hidden) { del(GO); del(HOME); plain(); } }, 1200);
      window.addEventListener('pagehide', function () { left = true; clearTimeout(t); }, { once: true });
      history.go(homeIdx - myIdx);
      return;
    }
    if (!backLink) return;                                   /* plain link, the browser handles it */
    if (!(+get(YKEY) > 0)) return;
    if (kind !== 'spot') return;
    e.preventDefault(); plain();
  }, true);
})();
