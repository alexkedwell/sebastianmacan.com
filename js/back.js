/* Back to the store (Dec 3 2026, Alex): the "Back to the store" / "Back to the baskets" links put you
   back on the home page at the spot you left it, not at the top.
   - Home page: remembers how far down you were (this browser tab only, sessionStorage).
   - Other pages: a click on a back link marks the return; the home page then scrolls to the remembered spot.
   - A back link that points at a section (/#bundles, /#midi) keeps going to that section unless you came
     straight from the home page. No remembered spot = the link works exactly as before. */
(function () {
  'use strict';
  var YKEY = 'sm_home_y', FLAG = 'sm_back';
  function get(k) { try { return sessionStorage.getItem(k); } catch (_) { return null; } }
  function set(k, v) { try { sessionStorage.setItem(k, v); } catch (_) {} }
  function del(k) { try { sessionStorage.removeItem(k); } catch (_) {} }
  function isHome(path) { return path === '/' || /\/index\.html$/.test(path); }

  if (isHome(location.pathname)) {
    var target = null, flag = +get(FLAG), y = +get(YKEY);
    del(FLAG);
    if (flag && Date.now() - flag < 15000 && y > 0) target = y;
    function here() { return Math.round(window.pageYOffset || document.documentElement.scrollTop || 0); }
    function save() { if (target === null) set(YKEY, String(here())); }
    if (target !== null) {
      try { history.scrollRestoration = 'manual'; } catch (_) {}
      var tries = 0;
      var go = function () {
        if (target === null) return;
        var de = document.documentElement, was = de.style.scrollBehavior;
        de.style.scrollBehavior = 'auto';
        window.scrollTo(0, target);
        de.style.scrollBehavior = was;
      };
      var stop = function () { if (target === null) return; target = null; try { history.scrollRestoration = 'auto'; } catch (_) {} };
      /* the page keeps growing while pictures arrive, so hold the spot for a moment; any touch ends it */
      var tick = function () { if (target === null) return; go(); if (++tries < 12) setTimeout(tick, 150); else stop(); };
      ['touchstart', 'wheel', 'keydown', 'mousedown'].forEach(function (ev) { window.addEventListener(ev, stop, { passive: true, capture: true }); });
      go();
      document.addEventListener('DOMContentLoaded', go);
      window.addEventListener('load', go);
      tick();
    }
    var timer = 0;
    window.addEventListener('scroll', function () { if (timer) return; timer = setTimeout(function () { timer = 0; save(); }, 120); }, { passive: true });
    window.addEventListener('pagehide', save);
    document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('a,[data-warp]')) save(); }, true);
    return;
  }

  document.addEventListener('click', function (e) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a || !/Back to the/.test(a.textContent || '')) return;
    var href = a.getAttribute('href') || '';
    if (href !== '/' && href.indexOf('/#') !== 0) return;
    var fromHome = false;
    try { var r = new URL(document.referrer); fromHome = r.origin === location.origin && isHome(r.pathname); } catch (_) {}
    /* Came straight from the home page = step back to that same page, so the phone is not asked to hold a fresh
       copy of the home page on every trip (Dec 3 2026: Alex's iPhone went black after 2 or 3 plugins without this).
       ?loopfix=0 on any page turns it off for that browser tab. If stepping back does nothing, open the link. */
    if (get('sm_loopfix') !== '0' && fromHome && history.length > 1) {
      e.preventDefault();
      var left = false, t = setTimeout(function () { if (!left && !document.hidden) { if (+get(YKEY) > 0) set(FLAG, String(Date.now())); location.href = '/'; } }, 1200);
      window.addEventListener('pagehide', function () { left = true; clearTimeout(t); }, { once: true });
      history.back();
      return;
    }
    if (!(+get(YKEY) > 0)) return;
    if (href !== '/' && !fromHome) return;
    set(FLAG, String(Date.now()));
    if (href !== '/') { e.preventDefault(); location.href = '/'; }
  }, true);
})();
