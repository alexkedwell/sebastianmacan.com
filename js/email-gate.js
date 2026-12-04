/* email-gate.js — download gate for sebastianmacan.com
 * Intercepts .dl download clicks, asks for an email, POSTs it to the
 * capture endpoint, then starts the download.
 * The email IS the customer's library account (dl.sebastianmacan.com/library, no password): the box says so,
 * and after every free download a panel confirms the library and links to it.
 * IMPORTANT: the download is NEVER blocked — if the endpoint is down,
 * times out, or errors, we start the download anyway.
 */
(function () {
  "use strict";

  // Live endpoint: self-hosted capture service on the Mac mini, exposed via
  // Cloudflare Tunnel. See marketing/email-capture-plan.md.
  var ENDPOINT = "https://forms.sebastianmacan.com/subscribe";
  var TIMEOUT_MS = 6000; // never make the user wait longer than this
  var STORAGE_KEY = "sm_email_captured";

  var ACCENTS = {
    chaos:  { g1: "#ff3d5a", g2: "#7b5cff", shadow: "rgba(255,61,90,.35)" },
    dusty:  { g1: "#f5a623", g2: "#ff6b9d", shadow: "rgba(245,166,35,.32)" },
    ghost:  { g1: "#39e6d0", g2: "#8b5cf6", shadow: "rgba(57,230,208,.30)" },
    sugar:  { g1: "#ff8fc8", g2: "#7ef0d4", shadow: "rgba(255,143,200,.30)" },
    bounce: { g1: "#ff9f1c", g2: "#ffe14d", shadow: "rgba(255,159,28,.30)" },
    liftoff:{ g1: "#ff6b4a", g2: "#4ad9ff", shadow: "rgba(255,107,74,.30)" },
    candybag: { g1: "#4cc2ff", g2: "#5b7cff", shadow: "rgba(76,194,255,.30)", label: "Candy Bag" },
    gremlinbasket: { g1: "#ff8ad8", g2: "#6ec8ff", shadow: "rgba(255,138,216,.30)", label: "Gremlin Basket" },
    smear: { g1: "#9a6bff", g2: "#44e0c8", shadow: "rgba(154,107,255,.30)" },
    stutter: { g1: "#ff2ea6", g2: "#ff7ad1", shadow: "rgba(255,46,166,.30)" },
    twitch: { g1: "#3cdcff", g2: "#9aefff", shadow: "rgba(60,220,255,.30)" },
    orbit:  { g1: "#ff9d2e", g2: "#ffd76b", shadow: "rgba(255,157,46,.30)" },
    prism:  { g1: "#ff4ad9", g2: "#4affd9", shadow: "rgba(255,74,217,.30)" },
    jelly:  { g1: "#ff7ab8", g2: "#8fe8c0", shadow: "rgba(255,122,184,.30)" },
    fizz:   { g1: "#ffb347", g2: "#c8f05a", shadow: "rgba(255,179,71,.30)" },
    wizard: { g1: "#8b6bff", g2: "#ffd84a", shadow: "rgba(139,107,255,.30)" },
    magician: { g1: "#8b6bff", g2: "#ffd84a", shadow: "rgba(139,107,255,.30)" },
    biome:  { g1: "#3ecf6e", g2: "#5ad9d0", shadow: "rgba(62,207,110,.30)" },
    fauna:  { g1: "#3e9ecf", g2: "#7de8b8", shadow: "rgba(62,158,207,.30)" },
    halo:   { g1: "#ffd700", g2: "#fff3b0", shadow: "rgba(255,215,0,.30)" },
    hitmaker: { g1: "#d9151f", g2: "#7a0a12", shadow: "rgba(217,21,31,.30)" },
    hitmakercomplete: { g1: "#d9151f", g2: "#7a0a12", shadow: "rgba(217,21,31,.30)" },
    clubchords: { g1: "#e5e7eb", g2: "#9aa0a8", shadow: "rgba(154,160,168,.30)" },
    soulchords: { g1: "#ffd45c", g2: "#c8791c", shadow: "rgba(255,212,92,.30)" },
    tears: { g1: "#a855f7", g2: "#6d28d9", shadow: "rgba(168,85,247,.30)" },
    /* free MIDI mode packs (Dec 4 2026): one zip, same file on Mac and Windows */
    ionianmode48: { g1: "#c8ff4a", g2: "#22e5ff", shadow: "rgba(200,255,74,.30)", label: "Ionian Mode 48", midi: 1 },
    dorianmode48: { g1: "#39e6d0", g2: "#4a90ff", shadow: "rgba(57,230,208,.30)", label: "Dorian Mode 48", midi: 1 },
    phrygianmode48: { g1: "#ff3d5a", g2: "#8b0000", shadow: "rgba(255,61,90,.30)", label: "Phrygian Mode 48", midi: 1 },
    lydianmode48: { g1: "#c084fc", g2: "#7dd8ff", shadow: "rgba(192,132,252,.30)", label: "Lydian Mode 48", midi: 1 },
    mixolydianmode48: { g1: "#ff8c42", g2: "#ffd84a", shadow: "rgba(255,140,66,.30)", label: "Mixolydian Mode 48", midi: 1 },
    aeolianmode48: { g1: "#7b8cff", g2: "#3d4a8f", shadow: "rgba(123,140,255,.30)", label: "Aeolian Mode 48", midi: 1 },
    locrianmode48: { g1: "#e8e8f0", g2: "#6b21a8", shadow: "rgba(232,232,240,.30)", label: "Locrian Mode 48", midi: 1 },
    allmodes336: { g1: "#ff3d5a", g2: "#39e6d0", shadow: "rgba(255,61,90,.30)", label: "All 7 Modes", midi: 1 }
  };

  var css = "" +
    ".eg-overlay{position:fixed;inset:0;background:rgba(6,6,9,.78);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);z-index:1000;display:flex;align-items:center;justify-content:center;padding:20px;opacity:0;transition:opacity .18s ease}" +
    ".eg-overlay.eg-show{opacity:1}" +
    ".eg-modal{background:#141418;border:1px solid #26262e;border-radius:20px;max-width:420px;width:100%;padding:36px 32px 30px;position:relative;transform:translateY(10px) scale(.98);transition:transform .18s ease;box-shadow:0 24px 80px rgba(0,0,0,.6)}" +
    ".eg-overlay.eg-show .eg-modal{transform:translateY(0) scale(1)}" +
    ".eg-close{position:absolute;top:14px;right:16px;background:none;border:none;color:#8a8a94;font-size:22px;line-height:1;cursor:pointer;padding:6px}" +
    ".eg-close:hover{color:#f2f2f4}" +
    ".eg-kind{font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:#8a8a94;font-weight:700;margin-bottom:8px}" +
    ".eg-title{font-size:26px;font-weight:900;letter-spacing:-.02em;line-height:1.15;color:#f2f2f4;margin:0 0 8px}" +
    ".eg-title em{font-style:normal;background:linear-gradient(135deg,var(--eg1),var(--eg2));-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}" +
    ".eg-sub{color:#8a8a94;font-size:14px;line-height:1.55;margin:0 0 22px}" +
    ".eg-form{display:flex;flex-direction:column;gap:12px}" +
    ".eg-input{background:#0e0e12;border:1px solid #2a2a32;border-radius:12px;padding:14px 16px;color:#f2f2f4;font-size:15px;outline:none;width:100%;transition:border-color .15s}" +
    ".eg-input:focus{border-color:var(--eg1)}" +
    ".eg-input.eg-err{border-color:#ff3d5a}" +
    ".eg-btn{border:none;cursor:pointer;color:#fff;font-weight:800;font-size:15px;padding:14px;border-radius:999px;letter-spacing:.02em;background:linear-gradient(135deg,var(--eg1),var(--eg2));box-shadow:0 8px 32px var(--egsh);transition:transform .15s,opacity .15s;font-family:inherit}" +
    ".eg-btn:hover{transform:translateY(-1px)}" +
    ".eg-btn:disabled{opacity:.6;cursor:default;transform:none}" +
    ".eg-skip{background:none;border:none;color:#8a8a94;font-size:12.5px;cursor:pointer;padding:4px;text-decoration:underline;text-underline-offset:3px;font-family:inherit}" +
    ".eg-skip:hover{color:#f2f2f4}" +
    ".eg-note{color:#5c5c66;font-size:11.5px;text-align:center;margin-top:2px}" +
    ".eg-lib{display:block;text-align:center;text-decoration:none;border:none;cursor:pointer;color:#fff;font-weight:800;font-size:15px;padding:14px;border-radius:999px;letter-spacing:.02em;background:linear-gradient(135deg,var(--eg1),var(--eg2));box-shadow:0 8px 32px var(--egsh);transition:transform .15s}" +
    ".eg-lib:hover{transform:translateY(-1px)}" +
    ".eg-mail{color:#f2f2f4;font-weight:700;word-break:break-all}" +
    ".eg-row{display:flex;justify-content:center;gap:18px;margin-top:14px}" +
    ".eg-hp{position:absolute;left:-9999px;opacity:0;height:0;width:0;pointer-events:none}" +
    "@media (max-width:480px){.eg-modal{padding:28px 22px 24px}}";

  var style = document.createElement("style");
  style.textContent = css;
  document.head.appendChild(style);

  function pluginOf(link) {
    var href = (link.getAttribute("href") || "").toLowerCase();
    var m = href.match(/downloads\/([a-z0-9]+)/);
    if (m && ACCENTS[m[1]]) return m[1];
    var sec = link.closest("section.plugin, .card");
    if (sec) {
      var names = Object.keys(ACCENTS);
      for (var i = 0; i < names.length; i++)
        if (sec.classList.contains(names[i])) return names[i];
    }
    return m ? m[1] : "plugin";
  }

  function startDownload(href) {
    var a = document.createElement("a");
    a.href = href;
    a.download = "";
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function postEmail(email, plugin) {
    // fire-and-forget with timeout; resolves regardless of outcome
    return new Promise(function (resolve) {
      var done = false;
      var finish = function () { if (!done) { done = true; resolve(); } };
      var t = setTimeout(finish, TIMEOUT_MS);
      try {
        var hp = document.getElementById("eg-hp");
        // Library: record the free grab + send the welcome/library email (fire-and-forget, never blocks)
        var FREE = { candybag: 1, chop: 1, scrap: 1, orbit: 1, jelly: 1, warble: 1, smear: 1, stutter: 1, twitch: 1, gremlinbasket: 1,
          ionianmode48: 1, dorianmode48: 1, phrygianmode48: 1, lydianmode48: 1, mixolydianmode48: 1, aeolianmode48: 1, locrianmode48: 1, allmodes336: 1 };
        if (FREE[plugin] && !(hp && hp.value)) {
          try {
            fetch("https://dl.sebastianmacan.com/library/free-grab", {
              method: "POST", keepalive: true, headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ email: email, product: plugin })
            }).catch(function () {});
          } catch (_) {}
        }
        fetch(ENDPOINT, {
          method: "POST",
          keepalive: true, // survive page navigation / download start
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: email,
            plugin: plugin,
            hp: hp ? hp.value : ""
          })
        }).then(function () { clearTimeout(t); finish(); })
          .catch(function () { clearTimeout(t); finish(); });
      } catch (e) { clearTimeout(t); finish(); }
    });
  }

  function validEmail(v) {
    return /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(v);
  }

  function openModal(href, plugin) {
    var acc = ACCENTS[plugin] || ACCENTS.chaos;
    var name = acc.label || (plugin.charAt(0).toUpperCase() + plugin.slice(1));

    var overlay = document.createElement("div");
    overlay.className = "eg-overlay";
    overlay.style.setProperty("--eg1", acc.g1);
    overlay.style.setProperty("--eg2", acc.g2);
    overlay.style.setProperty("--egsh", acc.shadow);
    overlay.innerHTML =
      '<div class="eg-modal" role="dialog" aria-modal="true" aria-label="Get ' + name + '">' +
      '<button class="eg-close" aria-label="Close">&times;</button>' +
      '<div class="eg-kind">Free Download</div>' +
      '<h3 class="eg-title">Get <em>' + name + '</em></h3>' +
      '<p class="eg-sub">Type your email and the download starts right away. ' + (acc.midi ? 'We also email you the download link.' : 'We also email you the Mac and Windows download links.') + ' The email you use becomes your library: sign in any time and you\u2019ll find all your products there. No password to remember.</p>' +
      '<form class="eg-form" novalidate>' +
      '<input class="eg-input" type="email" name="email" placeholder="you@studio.com" autocomplete="email" required>' +
      '<input class="eg-hp" type="text" id="eg-hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">' +
      '<button class="eg-btn" type="submit">Send it \u2192 Download ' + name + '</button>' +
      '<div class="eg-note">You\u2019ll also hear about new plugins and updates. Unsubscribe anytime.</div>' +
      "</form></div>";

    document.body.appendChild(overlay);
    requestAnimationFrame(function () { overlay.classList.add("eg-show"); });

    var input = overlay.querySelector(".eg-input");
    var form = overlay.querySelector(".eg-form");
    var btn = overlay.querySelector(".eg-btn");

    function close() {
      overlay.classList.remove("eg-show");
      setTimeout(function () { overlay.remove(); }, 200);
      document.removeEventListener("keydown", onKey);
    }
    function onKey(e) { if (e.key === "Escape") close(); }
    document.addEventListener("keydown", onKey);

    overlay.addEventListener("click", function (e) {
      if (e.target === overlay) close();
    });
    overlay.querySelector(".eg-close").addEventListener("click", close);

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var email = input.value.trim();
      if (!validEmail(email)) {
        input.classList.add("eg-err");
        input.focus();
        return;
      }
      input.classList.remove("eg-err");
      btn.disabled = true;
      btn.textContent = "Starting download\u2026";
      postEmail(email, plugin).then(function () {
        try { localStorage.setItem(STORAGE_KEY, email); } catch (_) {}
        document.removeEventListener("keydown", onKey);
        overlay.remove();
        startDownload(href);
        openDone(href, plugin, email);
      });
    });

    setTimeout(function () { input.focus(); }, 60);
  }

  /* After the download starts: say where it is kept. Shown to new AND returning visitors. */
  function openDone(href, plugin, email) {
    var acc = ACCENTS[plugin] || ACCENTS.chaos;
    var name = acc.label || (plugin.charAt(0).toUpperCase() + plugin.slice(1));
    var overlay = document.createElement("div");
    overlay.className = "eg-overlay";
    overlay.style.setProperty("--eg1", acc.g1);
    overlay.style.setProperty("--eg2", acc.g2);
    overlay.style.setProperty("--egsh", acc.shadow);
    overlay.innerHTML =
      '<div class="eg-modal eg-done" role="dialog" aria-modal="true" aria-label="' + name + ' is downloading">' +
      '<button class="eg-close" aria-label="Close">&times;</button>' +
      '<div class="eg-kind">Downloading</div>' +
      '<h3 class="eg-title"><em>' + name + '</em> is in your library</h3>' +
      '<p class="eg-sub">Your library is tied to <span class="eg-mail"></span>. Everything you download is kept there, ready to download again any time. To open it, enter your email and we send you a sign-in code.</p>' +
      '<a class="eg-lib" href="https://dl.sebastianmacan.com/library" target="_blank" rel="noopener">Open my library</a>' +
      '<div class="eg-row"><button class="eg-skip eg-other" type="button">Use a different email</button><button class="eg-skip eg-ok" type="button">Done</button></div>' +
      "</div>";
    overlay.querySelector(".eg-mail").textContent = email;
    document.body.appendChild(overlay);
    requestAnimationFrame(function () { overlay.classList.add("eg-show"); });
    function close() {
      overlay.classList.remove("eg-show");
      setTimeout(function () { overlay.remove(); }, 200);
      document.removeEventListener("keydown", onKey);
    }
    function onKey(e) { if (e.key === "Escape") close(); }
    document.addEventListener("keydown", onKey);
    overlay.addEventListener("click", function (e) { if (e.target === overlay) close(); });
    overlay.querySelector(".eg-close").addEventListener("click", close);
    overlay.querySelector(".eg-ok").addEventListener("click", close);
    overlay.querySelector(".eg-other").addEventListener("click", function () {
      try { localStorage.removeItem(STORAGE_KEY); } catch (_) {}
      document.removeEventListener("keydown", onKey);
      overlay.remove();
      openModal(href, plugin);
    });
  }

  document.addEventListener("click", function (e) {
    var link = e.target.closest ? e.target.closest("a.dl") : null;
    if (!link) return;
    var href = link.getAttribute("href");
    if (!href || href.indexOf("downloads/") === -1) return;
    e.preventDefault();
    // Returning subscriber: silently re-log the plugin interest, download now.
    var known = null;
    try { known = localStorage.getItem(STORAGE_KEY); } catch (_) {}
    var plugin = pluginOf(link);
    if (known && validEmail(known)) {
      postEmail(known, plugin);
      startDownload(href);
      openDone(href, plugin, known);
      return;
    }
    openModal(href, plugin);
  });
})();
