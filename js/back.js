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

  /* Back to where you came from (Dec 4 2026, Alex): Biome -> Instruments Basket used to offer only
     "Back to the baskets". A basket page opened from a product page now says "Back to Biome" /
     "Back to Chordsmith" and steps back to that page. Opened any other way = "Back to the baskets" as before.
     ON for everyone (Alex tested the ?backfrom=1 trial on his phone: "It worked. Ship").
     ?backfrom=0 on any page turns it off for that browser tab, ?backfrom=1 turns it back on. */
  var TKEY = 'sm_backfrom', FROM = 'sm_from', tq = /[?&]backfrom=(0|1)\b/.exec(location.search);
  if (tq) { if (tq[1] === '0') set(TKEY, '0'); else del(TKEY); }
  if (get(TKEY) !== '0') {
    var norm = function (p) { return p.replace(/\.html$/, '').replace(/\/+$/, '') || '/'; };
    var isBasket = function (p) { return /^\/basket-[a-z]+$/.test(norm(p)); };
    if (!isBasket(location.pathname)) {
      /* product page: a click on anything that opens a basket page notes where the visitor is leaving from */
      document.addEventListener('click', function (e) {
        var a = e.target.closest && e.target.closest('a[href]');
        if (!a) return;
        var u; try { u = new URL(a.href); } catch (_) { return; }
        if (u.origin !== location.origin || !isBasket(u.pathname)) return;
        var t = document.title, n = t.indexOf(' | ') > 0 ? t.split(' | ')[0].trim() : '';
        if (!n || n.length > 24) return;
        set(FROM, JSON.stringify({ p: norm(location.pathname), u: location.pathname, n: n, b: norm(u.pathname) }));
      }, true);
    } else {
      var f = null, ref = '';
      try { f = JSON.parse(get(FROM) || 'null'); } catch (_) {}
      try { var rr = new URL(document.referrer); if (rr.origin === location.origin) ref = norm(rr.pathname); } catch (_) {}
      if (f && f.n && f.u && f.b === norm(location.pathname) && ref === f.p) {
        var link = document.querySelector('a.back');
        if (link) {
          link.setAttribute('data-back-from', f.u);
          link.setAttribute('href', f.u);
          link.textContent = '\u2190 Back to ' + f.n;
          link.addEventListener('click', function (e) {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
            if (history.length < 2) return;
            e.preventDefault();
            var left = false, t = setTimeout(function () { if (!left && !document.hidden) location.href = f.u; }, 1200);
            window.addEventListener('pagehide', function () { left = true; clearTimeout(t); }, { once: true });
            history.back();
          });
        }
      }
    }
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
