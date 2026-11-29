// Silent UI loops (video[autoplay][muted]) on every page.  v3, Nov 29 2026.
// 1. A loop only downloads when it is close to the screen, and is dropped again once it is far away.
//    Before this, every loop on the page (39 on the home page) was downloaded and held in memory at once.
//    Weaker laptops and phones ran out of video memory: white flashes, the page reloading, loops missing.
// 2. Only the loops that are on screen play. Phones cap how many videos can play at once.
// 3. Browsers pause these videos by themselves (tab or app switch, coming back to the page,
//    iPhone Low Power Mode). Anything on screen is restarted when the page is shown again
//    and on the next touch, click or scroll.
// Videos with a play button (no autoplay attribute) are never touched.
(function(){
  function init(){
    var vids = Array.prototype.slice.call(document.querySelectorAll('video[autoplay][muted]'));
    if (!vids.length) return;
    var hasIO = 'IntersectionObserver' in window;
    function start(v){ if (v._off) return; if (v.paused) { var p = v.play(); if (p && p.catch) p.catch(function(){}); } }
    function resume(){
      if (document.hidden) return;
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
      if (Math.abs(after[0] - before[0]) > 1 || Math.abs(after[1] - before[1]) > 1) { restore(v); v._keep = true; }
    }
    function restore(v){
      if (!v._off) return;
      Array.prototype.forEach.call(v.querySelectorAll('source[data-loop-src]'), function(s){ s.setAttribute('src', s.getAttribute('data-loop-src')); s.removeAttribute('data-loop-src'); });
      v._off = false; v.load();
    }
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
    var tick = 0;
    function soon(){ if (tick) return; tick = setTimeout(function(){ tick = 0; resume(); }, 150); }
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('pageshow', resume);
    window.addEventListener('focus', resume);
    window.addEventListener('scroll', soon, { passive: true });
    document.addEventListener('touchend', resume, { passive: true });
    document.addEventListener('click', resume);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
