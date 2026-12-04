// Silent UI loops (video[autoplay][muted]) on every page.  v11, Dec 3 2026.
// 1. A loop only downloads when it is close to the screen, and is dropped again once it is far away.
//    Before v3, every loop on the page (39 on the home page) was downloaded and held in memory at once.
// 2. Only the loops that are on screen play. Phones cap how many videos can play at once.
// 3. Browsers pause these videos by themselves (tab or app switch, coming back to the page,
//    iPhone Low Power Mode). Anything on screen is restarted when the page is shown again
//    and on the next touch, click or scroll.
// 4. LIGHT MODE (v4): on a computer that cannot keep up, the loops become still pictures for the rest of the visit.
//    - automatic: the page is drawing fewer than 18 pictures a second for 5 seconds in a row while a loop plays
//    - by hand:   add ?lite=1 to any page address (stills), ?lite=0 (loops always, never automatic)
//    The choice lasts for the browser tab's visit only (sessionStorage 'sm_lite'), never longer.
// Videos with a play button (no autoplay attribute) are never touched.
// 5. LET GO ON LEAVING (v8, Dec 3 2026, Alex's iPhone: every loop black after coming back from a product page;
//    he tested this on his phone and it fixed it). When you leave a page, every video on it lets go of its download
//    and decoder, so the page the phone keeps in memory for the back button holds nothing; it takes them back if
//    you return to it. ON for everyone. ?loopfix=0 turns it off for that browser tab (?loopfix=1 back on).
//    v10 (Dec 3, his phone still went black after 2 or 3 plugins until this): "Back to the store" steps BACK to the
//    home page you came from (js/back.js) instead of opening a fresh copy of it, so pages stop piling up in the
//    phone's memory. Alex tested it on his phone: "worked perfectly". ON for everyone; ?loopfix=0 turns that off too.
// 6. FLIGHT RECORDER (v11): the last 40 things that happened in this browser are written down on the phone itself
//    (localStorage 'sm_looplog'): each page opened (how, and how many pages the tab holds) and every time a loop
//    on screen sat black or frozen for 4 seconds (what state it was in, and whether the phone could still fetch
//    from the site and from the video host). Nothing is sent anywhere. /check.html shows it.
//    ?loopdebug=1 shows a small readout at the bottom of the screen: what each loop on screen is doing (?loopdebug=0 off).
(function(){
  var KEY = 'sm_lite';
  function store(v){ try { if (v === null) sessionStorage.removeItem(KEY); else sessionStorage.setItem(KEY, v); } catch (_) {} }
  function stored(){ try { return sessionStorage.getItem(KEY); } catch (_) { return null; } }
  var q = /[?&]lite=(1|0|auto)\b/.exec(location.search), forceWatch = false;
  if (q) { if (q[1] === 'auto') { store(null); forceWatch = true; } else store(q[1] === '1' ? 'on' : 'never'); }
  var lite = stored() === 'on' || stored() === 'auto-on';
  var FIXKEY = 'sm_loopfix', DBGKEY = 'sm_loopdebug', fq = /[?&]loopfix=(0|1|2)\b/.exec(location.search), dq = /[?&]loopdebug=(1|0)\b/.exec(location.search), fix = true, debug = false;
  try {
    if (fq) sessionStorage.setItem(FIXKEY, fq[1]);
    if (dq) { if (dq[1] === '1') sessionStorage.setItem(DBGKEY, '1'); else sessionStorage.removeItem(DBGKEY); }
    fix = sessionStorage.getItem(FIXKEY) !== '0'; debug = sessionStorage.getItem(DBGKEY) === '1';
  } catch (_) {}
  window.smLoops = { lite: lite, why: lite ? stored() : '', fps: null };

  function init(){
    var vids = Array.prototype.slice.call(document.querySelectorAll('video[autoplay][muted]'));
    if (!vids.length) return;
    var hasIO = 'IntersectionObserver' in window;
    function start(v){ if (lite || v._off) return; if (v.paused) { var p = v.play(); if (p && p.catch) p.catch(function(){}); } }
    function resume(){
      if (document.hidden || lite) return;
      vids.forEach(function(v){ if (!hasIO || v._onscreen) start(v); });
    }
    function box(v){ var r = v.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }
    // drop the download + decoded frames; the poster picture stays in place
    function unload(v){
      if (v._off || v._keep) return;
      var srcs = v.querySelectorAll('source[src]');
      if (!srcs.length) { v._keep = true; return; }
      var before = box(v);
      v.pause();
      Array.prototype.forEach.call(srcs, function(s){ s.setAttribute('data-loop-src', s.getAttribute('src')); s.removeAttribute('src'); });
      v.load(); v._off = true;
      var after = box(v);
      // if the card would change size without its video (no poster of the same shape), leave this one loaded
      if (Math.abs(after[0] - before[0]) > 1 || Math.abs(after[1] - before[1]) > 1) { restore(v, true); v._keep = true; }
    }
    function restore(v, always){
      if (!v._off || (lite && !always)) return;
      Array.prototype.forEach.call(v.querySelectorAll('source[data-loop-src]'), function(s){ s.setAttribute('src', s.getAttribute('data-loop-src')); s.removeAttribute('data-loop-src'); });
      v._off = false; v.load();
    }
    function goLite(why){
      if (lite) return;
      lite = true; window.smLoops.lite = true; window.smLoops.why = why;
      vids.forEach(function(v){ v.autoplay = false; v.pause(); unload(v); });
    }
    if (lite) { lite = false; goLite(window.smLoops.why); }
    if (hasIO) {
      vids.forEach(function(v){ v.autoplay = false; v._near = false; v._onscreen = false; });
      // close to the screen = downloaded and ready; far away = dropped
      var near = new IntersectionObserver(function(entries){
        entries.forEach(function(e){
          var v = e.target; v._near = e.isIntersecting;
          if (e.isIntersecting) restore(v); else unload(v);
        });
      }, { rootMargin: '900px 0px' });
      // on screen = playing
      var io = new IntersectionObserver(function(entries){
        entries.forEach(function(e){
          var v = e.target;
          v._onscreen = e.isIntersecting;
          if (e.isIntersecting) { restore(v); start(v); } else if (!v._off) v.pause();
        });
      }, { rootMargin: '100px 0px' });
      vids.forEach(function(v){ near.observe(v); io.observe(v); });
    }
    if (fix) letGo();
    if (debug) readout();
    try { recorder(); } catch (_) {}
    function recorder(){
      var KEYL = 'sm_looplog';
      function log(o){
        try {
          var a = JSON.parse(localStorage.getItem(KEYL) || '[]'); o.t = new Date().toISOString(); o.p = location.pathname;
          a.push(o); while (a.length > 40) a.shift(); localStorage.setItem(KEYL, JSON.stringify(a));
        } catch (_) {}
      }
      function navType(){ try { return performance.getEntriesByType('navigation')[0].type; } catch (_) { return '?'; } }
      window.addEventListener('pageshow', function(e){
        var idx = null; try { idx = history.state && history.state.smIdx; } catch (_) {}
        log({ e: 'page', how: e.persisted ? 'from memory' : navType(), hist: history.length, idx: idx, loops: vids.length, lite: lite ? 1 : 0 });
        vids.forEach(function(v){ v._stillFor = 0; v._logged = false; });
      });
      ['stalled', 'suspend', 'waiting', 'error', 'abort', 'emptied', 'playing', 'canplay'].forEach(function(ev){
        vids.forEach(function(v){ v.addEventListener(ev, function(){ v._lastEv = ev; }); });
      });
      function state(v){ return 'ready' + v.readyState + ' net' + v.networkState + (v.error ? ' ERR' + v.error.code : '') + (v.paused ? ' paused' : '') + (v._off ? ' dropped' : '') + (v._lastEv ? ' last:' + v._lastEv : ''); }
      function probe(done){
        var out = { site: '...', video: '...' }, left = 2, fin = false;
        function one(){ if (--left <= 0 && !fin) { fin = true; done(out); } }
        setTimeout(function(){ if (!fin) { fin = true; if (out.site === '...') out.site = 'NO ANSWER 6s'; if (out.video === '...') out.video = 'NO ANSWER 6s'; done(out); } }, 6000);
        var t0 = Date.now(), im = new Image();
        im.onload = function(){ out.site = 'ok ' + (Date.now() - t0) + 'ms'; one(); }; im.onerror = function(){ out.site = 'FAIL'; one(); };
        im.src = '/favicon.ico?probe=' + t0;
        var first = document.querySelector('video source[src],video source[data-loop-src]'), u = first && (first.getAttribute('src') || first.getAttribute('data-loop-src'));
        if (u && window.fetch) fetch(u + (u.indexOf('?') < 0 ? '?' : '&') + 'probe=' + t0, { mode: 'no-cors', cache: 'no-store', headers: { Range: 'bytes=0-1' } })
          .then(function(){ out.video = 'ok ' + (Date.now() - t0) + 'ms'; one(); }, function(){ out.video = 'FAIL'; one(); });
        else { out.video = 'not tried'; one(); }
      }
      setInterval(function(){
        if (document.hidden || lite) return;
        var stuck = [], on = 0;
        vids.forEach(function(v){
          var r = v.getBoundingClientRect(), vis = r.bottom > 0 && r.top < window.innerHeight && r.width > 0;
          if (!vis) { v._stillFor = 0; v._recT = undefined; return; }
          on++;
          var moving = v._recT !== undefined && v.currentTime !== v._recT; v._recT = v.currentTime;
          if (moving) { v._stillFor = 0; v._logged = false; return; }
          v._stillFor = (v._stillFor || 0) + 2;
          if (v._stillFor >= 4 && !v._logged) { v._logged = true; stuck.push(state(v)); }
        });
        if (stuck.length) probe(function(net){ log({ e: 'STUCK', n: stuck.length + ' of ' + on + ' on screen', st: stuck.slice(0, 4), site: net.site, video: net.video, hist: history.length }); });
      }, 2000);
    }
    function letGo(){
      var all = function(){ return Array.prototype.slice.call(document.querySelectorAll('video')); };
      window.addEventListener('pagehide', function(){
        all().forEach(function(v){
          try { v.pause(); } catch (_) {}
          if (vids.indexOf(v) >= 0 && !v._keep) { unload(v); if (v._off) return; }
          if (v._rel) return;
          var kept = [];
          if (v.getAttribute('src')) { kept.push([v, v.getAttribute('src')]); v.removeAttribute('src'); }
          Array.prototype.forEach.call(v.querySelectorAll('source[src]'), function(q){ kept.push([q, q.getAttribute('src')]); q.removeAttribute('src'); });
          if (kept.length) { v._rel = kept; try { v.load(); } catch (_) {} }
        });
      });
      window.addEventListener('pageshow', function(e){
        if (!e.persisted) return;
        all().forEach(function(v){
          if (v._rel) { v._rel.forEach(function(k){ k[0].setAttribute('src', k[1]); }); v._rel = null; try { v.load(); } catch (_) {} }
          if (vids.indexOf(v) >= 0 && v._off && (!hasIO || v._near)) restore(v);
        });
        resume();
      });
    }
    function readout(){
      var bar = document.createElement('div'), trips = 0, mode = '1', shows = 0, cached = 0, net = { site: '...', video: '...' };
      try { trips = (+sessionStorage.getItem('sm_trips') || 0) + 1; sessionStorage.setItem('sm_trips', String(trips)); mode = sessionStorage.getItem(FIXKEY) || '1'; } catch (_) {}
      bar.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:2147483600;background:rgba(0,0,0,.85);color:#7CF2C4;font:11px/1.35 ui-monospace,Menlo,monospace;padding:4px 8px;pointer-events:none;white-space:pre-wrap;';
      document.body.appendChild(bar);
      window.addEventListener('pageshow', function(e){ shows++; if (e.persisted) cached++; });
      ['stalled', 'suspend', 'waiting', 'error', 'abort', 'emptied', 'playing', 'canplay'].forEach(function(ev){
        vids.forEach(function(v){ v.addEventListener(ev, function(){ v._dbgEv = ev; }); });
      });
      // can the phone still fetch anything? one small picture from the site, one byte range from the video host
      function probe(){
        var t0 = Date.now(), im = new Image(), done = false;
        im.onload = function(){ done = true; net.site = 'ok ' + (Date.now() - t0) + 'ms'; };
        im.onerror = function(){ done = true; net.site = 'FAIL'; };
        setTimeout(function(){ if (!done) net.site = 'NO ANSWER 6s'; }, 6000);
        im.src = '/favicon.ico?probe=' + t0;
        var first = document.querySelector('video source[src],video source[data-loop-src]');
        var u = first && (first.getAttribute('src') || first.getAttribute('data-loop-src'));
        if (u && window.fetch) {
          var t1 = Date.now(), fin = false;
          fetch(u + (u.indexOf('?') < 0 ? '?' : '&') + 'probe=' + t1, { mode: 'no-cors', cache: 'no-store', headers: { Range: 'bytes=0-1' } })
            .then(function(){ fin = true; net.video = 'ok ' + (Date.now() - t1) + 'ms'; }, function(){ fin = true; net.video = 'FAIL'; });
          setTimeout(function(){ if (!fin) net.video = 'NO ANSWER 6s'; }, 6000);
        }
      }
      probe(); setInterval(probe, 8000);
      setInterval(function(){
        var on = vids.filter(function(v){ var r = v.getBoundingClientRect(); return r.bottom > 0 && r.top < window.innerHeight && r.width > 0; });
        var loaded = vids.filter(function(v){ return !v._off; }).length;
        bar.textContent = 'loopfix ' + (fix ? 'ON' : 'OFF') + ' mode' + mode + '  page #' + trips + '  history ' + history.length + '  shown ' + shows + ' (from memory ' + cached + ')\n' +
          'loops ' + vids.length + '  loaded ' + loaded + '  on screen ' + on.length + (lite ? '  STILLS MODE' : '') + '\n' +
          'fetch site ' + net.site + '  video host ' + net.video + '\n' + on.map(function(v){
          var moving = v._dbgT !== undefined && v.currentTime !== v._dbgT; v._dbgT = v.currentTime;
          return (moving ? 'PLAYS' : 'STILL') + ' ready' + v.readyState + ' net' + v.networkState + (v.error ? ' ERR' + v.error.code : '') + (v.paused ? ' paused' : '') + (v._off ? ' dropped' : '') + (v._dbgEv ? ' last:' + v._dbgEv : '');
        }).join('\n');
      }, 1000);
    }
    var tick = 0;
    function soon(){ if (tick) return; tick = setTimeout(function(){ tick = 0; resume(); }, 150); }
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('pageshow', resume);
    window.addEventListener('focus', resume);
    window.addEventListener('scroll', soon, { passive: true });
    document.addEventListener('touchend', resume, { passive: true });
    document.addEventListener('click', resume);

    // ---- struggling-computer watch ----
    // Robots (our own screenshot and recording tools) are never switched to stills unless ?lite=auto asks for the watch.
    if (lite || stored() === 'never' || !window.requestAnimationFrame) return;
    if (navigator.webdriver && !forceWatch) return;
    var t0 = 0, n = 0, bad = 0, lastFrame = 0;
    function playing(){ for (var i = 0; i < vids.length; i++) if (!vids[i].paused && !vids[i]._off) return true; return false; }
    function reset(now){ t0 = now; n = 0; }
    document.addEventListener('visibilitychange', function(){ bad = 0; t0 = 0; });
    setTimeout(function(){
      requestAnimationFrame(function frame(now){
        if (lite) return;
        // a gap of over a second = the tab was in the background or the computer slept: not a verdict on the graphics
        if (!t0 || document.hidden || now - lastFrame > 1000) { reset(now); bad = 0; }
        lastFrame = now; n++;
        if (now - t0 >= 1000) {
          var fps = n * 1000 / (now - t0); window.smLoops.fps = Math.round(fps);
          if (playing() && fps < 18) bad++; else bad = 0;
          reset(now);
          if (bad >= 5) { store('auto-on'); goLite('auto-on'); return; }
        }
        requestAnimationFrame(frame);
      });
    }, 4000);
  }

  // ---- shake watch (v4) ----
  // LR's laptop, Nov 29 2026: the page flipped between two positions on every picture while nobody touched it.
  // If the scroll position goes A, B, A, B, A, B with no wheel, touch or key press, write it down (shown on /check.html)
  // and stop the browser from re-anchoring the page, which is the usual engine behind that kind of loop.
  (function(){
    var seq = [], lastInput = 0, done = false;
    function input(){ lastInput = Date.now(); }
    ['wheel', 'touchstart', 'touchmove', 'keydown', 'mousedown', 'pointerdown'].forEach(function(e){ window.addEventListener(e, input, { passive: true, capture: true }); });
    window.addEventListener('scroll', function(){
      if (done) return;
      var now = Date.now(), y = Math.round(window.scrollY || window.pageYOffset || 0);
      if (now - lastInput < 400) { seq.length = 0; return; }
      seq.push([y, now]); if (seq.length > 8) seq.shift();
      if (seq.length < 8 || now - seq[0][1] > 1500) return;
      var A = seq[0][0], B = seq[1][0]; if (A === B || Math.abs(A - B) > 200) return;
      for (var i = 0; i < 8; i++) if (seq[i][0] !== (i % 2 ? B : A)) return;
      done = true;
      document.documentElement.style.overflowAnchor = 'none';
      window.smLoops.shake = Math.abs(A - B);
      try { localStorage.setItem('sm_shake', JSON.stringify({ px: Math.abs(A - B), at: y, page: location.pathname, when: new Date().toISOString(), w: window.innerWidth })); } catch (_) {}
    }, { passive: true });
  })();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
