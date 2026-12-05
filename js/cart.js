/* Sebastian Macan store cart
   - Cart tab pinned top-left of every page, live item-count badge
   - Slide-out drawer: items, remove, subtotal, CHECKOUT via Paddle.js v2
   - Product buttons: any element with data-cart-add="<id>" or data-cart-buy="<id>"
   Storage: localStorage "sm_cart_v1" = ["biome","reels",...] (qty is always 1,
   these are licenses/downloads).

   PADDLE WIRING
   - PADDLE_CLIENT_TOKEN must be a CLIENT-SIDE token from the Paddle dashboard
     (Developer Tools > Authentication > Client-side tokens). It is NOT the
     server API key in ~/sebastianmacan/paddle/credentials.json - never put
     that key here.
   - Until the token is set, CHECKOUT shows a friendly "checkout opens soon"
     note instead of calling Paddle.
   - priceId values come from ~/sebastianmacan/paddle/catalog.json. Items with
     priceId:null have no Paddle product yet (Warble, Lofi baskets, Hitmaker
     Complete) - create them at catalog-sync time and fill in.
   - KNOWN STALE PADDLE PRICES (site price shown here is source of truth;
     sync Paddle before launch): Jelly $15 (Paddle $0), Reels $15 (Paddle $19),
     Halo $29 (Paddle $19). */
(function () {
  'use strict';

  var PADDLE_ENV = 'production';       // 'sandbox' while testing
  var PADDLE_CLIENT_TOKEN = 'live_cdfa8413fc96d7fac44e0f498d0';

  var CATALOG = {
    /* plugins */
    biome:         { name: 'Biome',                  cents: 3900, priceId: 'pri_01m09h3ccsvkn3gxqt033pppd5' },
    magician:      { name: 'Chordsmith',               cents: 3900, priceId: 'pri_01m09h3cvs4nrrch2v4r9zbq5n' },
    honey:         { name: 'Honey',                  cents: 1500, priceId: 'pri_01m3nvfqfgwp0hn49hbr0zw2dt' },
    pocket:        { name: 'Pocket',                 cents: 1500, priceId: 'pri_01m5jmgg27ch339v1v5gkr6g7a' },
    ghost:         { name: 'Ghost',                  cents: 1500, priceId: 'pri_01m7pnq6c62bca1641q08pqf0z' },
    fireplace:     { name: 'Fireplace',              cents: 1500, priceId: 'pri_01m1nckxvaekbaccghkvvh4zva' },
    /* MIDI chord packs */
    hitmaker:      { name: 'Hitmaker Chords',        cents: 2500, priceId: 'pri_01m2ckt8h7agqfkge6ayanjj2x' },
    hitmakercomplete: { name: 'Hitmaker Chords',     cents: 2500, priceId: 'pri_01m2ckt8h7agqfkge6ayanjj2x' }, /* alias for stale cached HTML */
    clubchords:    { name: 'Club Chords 240',        cents: 1000, priceId: 'pri_01m2ckv8205dr3qxdmbhme2apz' },
    soulchords:    { name: 'Soul Chords 240',        cents: 1000, priceId: 'pri_01m2ckv8b9gm2dt8ka25f87cyq' },
    tears:         { name: 'Tears - Beautiful Minor Progressions', cents: 2000, priceId: 'pri_01m2ckv7rdr7cxqas4mkvb6cbj' },
    dnbbrothers:   { name: 'Drum & Bass Brothers',   cents: 2000, priceId: 'pri_01m85ns227m2a1nvbemn0btm48' },
    /* Modal Series */
    ionian:        { name: 'Ionian Mode 48',         cents: 500, priceId: 'pri_01m1gnsxxvfs2nbag2280x8ydj' },
    dorian:        { name: 'Dorian Mode 48',         cents: 500, priceId: 'pri_01m1gnsy80zd3s9wnzgxk4dtgc' },
    phrygian:      { name: 'Phrygian Mode 48',       cents: 500, priceId: 'pri_01m1gnsyh2zn6hkdp22h1n6vke' },
    lydian:        { name: 'Lydian Mode 48',         cents: 500, priceId: 'pri_01m1gnsysmfa7ejv2s88q66ae5' },
    mixolydian:    { name: 'Mixolydian Mode 48',     cents: 500, priceId: 'pri_01m1gnsz22tc0s96mj22p199bk' },
    aeolian:       { name: 'Aeolian Mode 48',        cents: 500, priceId: 'pri_01m1gnszb10sszgqjgfhf2ja1z' },
    locrian:       { name: 'Locrian Mode 48',        cents: 500, priceId: 'pri_01m1gnszmtjsf1tay41580e54r' },
    /* bundles / baskets */
    allmodes:      { name: 'All 7 Modes Basket',     cents: 1200, priceId: 'pri_01m1gnszy7hgdp0xw9gfyqe7ha' },
    midimega:      { name: 'MIDI Mega Basket',       cents: 4900, priceId: 'pri_01m09n48fjhgmpb2hxcmr2kyf0' },
    lofibasket:    { name: 'Lofi Basket',            cents: 2200, priceId: 'pri_01m1nckxzp0m01qh26zs7qq99t' },
    chordbasket:   { name: 'Chord Basket',           cents: 6900, priceId: 'pri_01m36c5kc3z84gvnnc1nyej57d' },
    instrumentsbasket: { name: 'Instruments Basket', cents: 5900, priceId: 'pri_01m3jrbcjp6hcx8ysjy69b65qa' },
    studiobasket:  { name: 'Studio Tools Basket',    cents: 3500, priceId: 'pri_01m3jrbdb9gnqdxxjrp5zp0gwp' }
  };

  /* BASKET MEMBERSHIP -- the ONE place to edit when a product joins/leaves a basket.
     Drives: product-page "Also in" chips, the in-cart upgrade card, and the cart's
     basket-swap math. Free items (Orbit) are listed for the copy but priced 0.
     Adding a product to the store? Give it a row in CATALOG and add it to the baskets
     it belongs to here (then reprice the basket in Paddle if the roster changed). */
  var BASKETS = {
    instrumentsbasket: { page: 'basket-instruments.html', items: ['biome', 'magician'] },
    studiobasket:      { page: 'basket-studio.html',      items: ['fireplace', 'honey', 'pocket'] },
    lofibasket:        { page: 'basket-lofi.html',        items: ['fireplace', 'honey'] },
    chordbasket:       { page: 'basket-chord.html',       items: ['magician', 'hitmaker', 'tears', 'clubchords', 'soulchords', 'ionian', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'aeolian', 'locrian'] },
    midimega:          { page: 'basket-midi.html',        items: ['hitmaker', 'tears', 'clubchords', 'soulchords', 'ionian', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'aeolian', 'locrian'] },
    allmodes:          { page: 'basket-modes.html',       items: ['ionian', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'aeolian', 'locrian'] }
  };
  /* Upsell is muted while everything is free (launch window). Flip to true on price-flip day. */
  var UPSELL_ON = true;

  var KEY = 'sm_cart_v1';

  function load() {
    try {
      var raw = JSON.parse(localStorage.getItem(KEY) || '[]');
      if (Array.isArray(raw)) return raw.filter(function (id) { return CATALOG[id]; });
    } catch (e) {}
    return [];
  }
  function save(items) { try { localStorage.setItem(KEY, JSON.stringify(items)); } catch (e) {} }
  function money(cents) { return '$' + (cents % 100 === 0 ? (cents / 100) : (cents / 100).toFixed(2)); }

  var cart = load();

  /* ---------- UI ---------- */

  var css = [
    '#smcart-tab{position:fixed;top:16px;left:16px;z-index:9990;display:flex;align-items:center;gap:8px;',
    ' background:#141418;border:1px solid #2a2a32;border-radius:999px;padding:9px 14px;cursor:pointer;',
    ' color:#f2f2f4;font-family:-apple-system,BlinkMacSystemFont,Inter,"Segoe UI",Roboto,sans-serif;',
    ' font-size:13px;font-weight:800;letter-spacing:.04em;box-shadow:0 6px 24px rgba(0,0,0,.5);',
    ' transition:transform .15s ease,border-color .15s ease;user-select:none;-webkit-user-select:none;}',
    '#smcart-tab:hover{transform:translateY(-2px);border-color:#7b5cff;}',
    '#smcart-tab svg{display:block;}',
    '#smcart-badge{min-width:20px;height:20px;border-radius:999px;display:none;align-items:center;justify-content:center;',
    ' padding:0 6px;font-size:11px;font-weight:900;color:#0a0a0c;',
    ' background:linear-gradient(135deg,#ff3d5a,#ffd84a);}',
    '#smcart-badge.on{display:flex;}',
    '#smcart-badge.pulse{animation:smcart-pulse .3s ease;}',
    '@keyframes smcart-pulse{0%{transform:scale(1)}50%{transform:scale(1.45)}100%{transform:scale(1)}}',
    '#smcart-overlay{position:fixed;inset:0;background:rgba(6,6,8,.6);-webkit-backdrop-filter:blur(2px);backdrop-filter:blur(2px);z-index:9991;',
    ' opacity:0;pointer-events:none;transition:opacity .25s ease;}',
    '#smcart-overlay.open{opacity:1;pointer-events:auto;}',
    '#smcart-drawer{position:fixed;top:0;left:0;bottom:0;width:min(380px,92vw);z-index:9992;',
    ' background:#101014;border-right:1px solid #222228;transform:translateX(-102%);',
    ' transition:transform .28s cubic-bezier(.4,0,.2,1);display:flex;flex-direction:column;',
    ' font-family:-apple-system,BlinkMacSystemFont,Inter,"Segoe UI",Roboto,sans-serif;color:#f2f2f4;',
    ' box-shadow:24px 0 80px rgba(0,0,0,.55);}',
    '#smcart-drawer.open{transform:translateX(0);}',
    '#smcart-drawer .smhead{display:flex;align-items:center;justify-content:space-between;padding:20px 22px 14px;border-bottom:1px solid #222228;}',
    '#smcart-drawer .smhead h2{font-size:15px;font-weight:900;letter-spacing:.14em;text-transform:uppercase;margin:0;',
    ' background:linear-gradient(120deg,#ff3d5a,#7b5cff,#39e6d0);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;}',
    '#smcart-close{background:none;border:0;color:#8a8a94;font-size:22px;line-height:1;cursor:pointer;padding:4px 8px;}',
    '#smcart-close:hover{color:#f2f2f4;}',
    '#smcart-items{flex:1;overflow-y:auto;padding:8px 22px;}',
    '.smcart-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:14px 0;border-bottom:1px solid #1c1c22;}',
    '.smcart-row .n{font-size:14px;font-weight:800;}',
    '.smcart-row .p{font-size:13px;color:#8a8a94;font-weight:700;white-space:nowrap;}',
    '.smcart-rm{background:none;border:1px solid #2a2a32;border-radius:999px;color:#8a8a94;width:26px;height:26px;',
    ' font-size:14px;line-height:1;cursor:pointer;flex:none;}',
    '.smcart-rm:hover{color:#ff3d5a;border-color:#ff3d5a;}',
    '#smcart-empty{color:#8a8a94;font-size:14px;text-align:center;padding:40px 10px;}',
    '#smcart-foot{padding:16px 22px 22px;border-top:1px solid #222228;}',
    '#smcart-sub{display:flex;justify-content:space-between;font-size:14px;font-weight:800;margin-bottom:6px;}',
    '#smcart-sub .amt{font-size:18px;font-weight:900;}',
    '#smcart-taxnote{color:#8a8a94;font-size:11.5px;margin-bottom:12px;}',
    '#smcart-checkout{display:block;width:100%;border:0;border-radius:999px;padding:14px 20px;cursor:pointer;',
    ' font-size:15px;font-weight:900;letter-spacing:.06em;color:#fff;text-transform:uppercase;',
    ' background:linear-gradient(135deg,#ff3d5a,#7b5cff);box-shadow:0 6px 28px rgba(123,92,255,.35);transition:transform .15s;}',
    '#smcart-checkout:hover{transform:translateY(-2px);}',
    '#smcart-checkout:disabled{opacity:.45;cursor:default;transform:none;}',
    '#smcart-msg{color:#ffd84a;font-size:12.5px;margin-top:10px;display:none;line-height:1.5;}',
    '#smcart-msg.on{display:block;}',
    /* basket DEAL DROP: pinned to the bottom of the drawer above the footer, candy mascot leaning in */
    '#smcart-deal{flex:none;padding:0 14px 10px;}',
    '.smcart-up{position:relative;border-radius:18px;padding:16px 16px 14px 16px;overflow:visible;',
    ' background:#15151b;border:1.5px solid transparent;',
    ' background-image:linear-gradient(#15151b,#15151b),linear-gradient(120deg,#ff3d5a,#ffd84a,#39e6d0,#7b5cff,#ff3d5a);',
    ' background-origin:border-box;background-clip:padding-box,border-box;background-size:100% 100%,300% 100%;',
    ' animation:smdeal-rim 6s linear infinite, smdeal-in .45s cubic-bezier(.2,.9,.3,1.2) both;',
    ' box-shadow:0 -10px 40px rgba(0,0,0,.45),0 0 28px rgba(123,92,255,.18);}',
    '@keyframes smdeal-rim{0%{background-position:0 0,0% 50%}100%{background-position:0 0,300% 50%}}',
    '@keyframes smdeal-in{0%{transform:translateY(24px);opacity:0}100%{transform:none;opacity:1}}',
    '.smcart-up .candy{position:absolute;right:-6px;top:-30px;width:84px;height:84px;pointer-events:none;',
    ' filter:drop-shadow(0 8px 16px rgba(0,0,0,.55));animation:smdeal-bob 3.2s ease-in-out infinite;}',
    '@keyframes smdeal-bob{0%,100%{transform:rotate(-8deg) translateY(0)}50%{transform:rotate(-2deg) translateY(-4px)}}',
    '.smcart-up .kick{font-size:10.5px;font-weight:900;letter-spacing:.18em;text-transform:uppercase;color:#ffd84a;margin-bottom:6px;}',
    '.smcart-up .t{font-size:13.5px;font-weight:800;line-height:1.4;padding-right:64px;color:#f2f2f4;}',
    '.smcart-up .t b{color:#fff;}',
    '.smcart-up .t b.px{color:#39e6d0;}',
    '.smcart-up .s{font-size:12px;color:#9a9aa6;margin-top:4px;line-height:1.45;padding-right:64px;}',
    '.smcart-up .btns{display:flex;gap:8px;margin-top:12px;align-items:center;}',
    '.smcart-up .go{flex:1;border:0;border-radius:999px;padding:11px 12px;cursor:pointer;font-size:12.5px;font-weight:900;letter-spacing:.04em;color:#0a0a0c;',
    ' background:linear-gradient(135deg,#ffd84a,#39e6d0);transition:transform .15s;white-space:nowrap;}',
    '.smcart-up .go:hover{transform:translateY(-1px);}',
    '.smcart-up .go .sv{font-weight:800;opacity:.75;margin-left:6px;}',
    '.smcart-up .no{border:0;background:none;padding:10px 6px;cursor:pointer;font-size:12px;font-weight:700;color:#6f6f7a;text-decoration:underline;text-underline-offset:3px;}',
    '.smcart-up .no:hover{color:#f2f2f4;}',
    '.smcart-up.loud .kick{color:#39e6d0;}',
    /* Nov 27: card lives in the item list under its item; No thanks under the button */
    '#smcart-items .smcart-up{margin:28px 0 8px;box-shadow:0 0 28px rgba(123,92,255,.18);}',
    '.smcart-up.still{animation:smdeal-rim 6s linear infinite;}',
    '.smcart-up .candy{width:62px;height:62px;top:-26px;right:-4px;}',
    '.smcart-up .btns{flex-direction:column;align-items:stretch;gap:2px;}',
    '.smcart-up .go{white-space:normal;line-height:1.3;}',
    '.smcart-up .no{align-self:center;padding:8px 6px 0;}',
    '.smcart-row .inc{font-size:12px;color:#8a8a94;font-weight:600;margin-top:3px;}',
    '.smchip.two{border-radius:16px;padding:9px 16px;text-align:center;line-height:1.5;}',
    '.smchip .by{font-size:11.5px;color:#8a8a94;font-weight:600;}',
    '.smchips{gap:8px 10px;}',
    /* Dec 1 2026: basket ad at the bottom of a product page (strip on phones, glow banner from 700px) */
    '.smad{margin:44px auto 10px;max-width:720px;text-align:left;--a1:#39e6d0;--a2:#60a5fa;}',
    '.smad a.box{display:block;text-decoration:none;color:#f2f2f4;border:1px solid #222228;background:#141418;border-radius:16px;overflow:hidden;transition:transform .2s ease,border-color .2s ease;}',
    '.smad a.box:hover{transform:translateY(-2px);border-color:var(--a1);}',
    '.smad .w{display:flex;align-items:center;gap:14px;padding:14px 14px 14px 18px;}',
    '.smad img{display:none;}',
    '.smad .ttl,.smad .btn{display:none;}',
    '.smad .add{font-weight:800;font-size:14.5px;line-height:1.5;}',
    '.smad .add .sv{color:#39e6d0;}',
    '.smad .by{color:#8a8a94;font-size:12.5px;font-weight:600;margin-top:2px;line-height:1.5;}',
    '.smad .arrow{margin-left:auto;flex:none;width:34px;height:34px;border-radius:50%;background:linear-gradient(135deg,var(--a1),var(--a2));color:#0a0a0c;font-weight:900;font-size:18px;line-height:34px;text-align:center;}',
    '@media (max-width:420px){.smad .add{font-size:14px;}.smad .by{font-size:12px;}}',
    '@media (max-width:349px){.smad .w{gap:10px;padding:12px 12px 12px 14px;}.smad .add{font-size:13px;}.smad .by{font-size:10.4px;}.smad .arrow{width:30px;height:30px;line-height:30px;}}',
    /* phones = the desktop glow banner, scaled down (Alex Dec 1 2026: "same thing we have on desktop on mobile") */
    '@media (max-width:699px){',
    ' .smad a.box{border:0;padding:1.5px;border-radius:18px;background:linear-gradient(135deg,var(--a1),var(--a2));box-shadow:0 0 34px color-mix(in srgb,var(--a1) 20%,transparent);}',
    ' .smad .w{background:#101014;border-radius:17px;overflow:hidden;gap:0;padding:0;align-items:stretch;}',
    ' .smad img{display:block;flex:none;width:46%;height:auto;min-height:100%;object-fit:contain;background:#0c0a16;border-radius:0;}',
    ' .smad .in{flex:1;min-width:0;padding:14px 10px 16px;text-align:center;align-self:center;}',
    ' .smad .ttl{display:block;font-size:clamp(13px,3.7vw,24px);font-weight:900;letter-spacing:-.02em;line-height:1.25;background:linear-gradient(135deg,var(--a1),var(--a2));-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;}',
    ' .smad .add{font-size:clamp(11.5px,3.2vw,15px);margin-top:7px;line-height:1.35;}',
    ' .smad .by{font-size:clamp(9.5px,2.7vw,12.5px);margin-top:3px;line-height:1.4;}',
    ' .smad .btn{display:inline-block;margin-top:10px;padding:clamp(8px,2.3vw,14px) clamp(14px,4.4vw,34px);border-radius:999px;background:linear-gradient(135deg,var(--a1),var(--a2));color:#0a0a0c;font-weight:900;font-size:clamp(11.5px,3.2vw,15px);white-space:nowrap;}',
    ' .smad .arrow{display:none;}',
    '}',
    /* phones, no photo and no button: title + two lines, whole card is the link. Opt in: data-basket-ad-phone="plain" */
    '@media (max-width:699px){',
    ' .smad.plain a.box{border:1px solid #222228;padding:0;background:#141418;box-shadow:none;border-radius:18px;}',
    ' .smad.plain .w{display:block;background:none;border-radius:0;}',
    ' .smad.plain img,.smad.plain .btn,.smad.plain .ttl{display:none;}',
    ' .smad.plain .in{padding:18px 20px 20px;text-align:left;}',
    ' .smad.plain .add{font-size:15px;margin-top:0;}',
    ' .smad.plain .by{font-size:clamp(10px,3.1vw,12.5px);white-space:nowrap;}',
    '}',
    /* phone look 2 (card): picture on top, title, lines, button. Opt in: data-basket-ad-phone="card" */
    '@media (max-width:699px){',
    ' .smad.card a.box{border-radius:18px;}',
    ' .smad.card .w{display:block;padding:0;}',
    ' .smad.card img{display:block;width:100%;height:auto;aspect-ratio:7/5;}',
    ' .smad.card .in{padding:18px 20px 22px;}',
    ' .smad.card .ttl{display:block;font-size:24px;font-weight:900;letter-spacing:-.02em;line-height:1.3;background:linear-gradient(135deg,var(--a1),var(--a2));-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;}',
    ' .smad.card .add{font-size:15px;margin-top:10px;}',
    ' .smad.card .by{font-size:12.5px;}',
    ' .smad.card .btn{display:inline-block;margin-top:14px;padding:12px 22px;border-radius:12px;background:linear-gradient(135deg,var(--a1),var(--a2));color:#0a0a0c;font-weight:900;font-size:15px;}',
    ' .smad.card .arrow{display:none;}',
    '}',
    '@media (max-width:349px){.smad.card .ttl{font-size:21px;}.smad.card .add{font-size:14px;}.smad.card .by{font-size:11.5px;}.smad.card .in{padding:16px 16px 20px;}}',
    '@media (min-width:700px){',
    ' .smad a.box{border:0;padding:1.5px;border-radius:18px;background:linear-gradient(135deg,var(--a1),var(--a2));box-shadow:0 0 44px rgba(57,230,208,.20);box-shadow:0 0 44px color-mix(in srgb,var(--a1) 20%,transparent);}',
    ' .smad .w{background:#101014;border-radius:17px;overflow:hidden;gap:0;padding:0;}',
    ' .smad img{display:block;flex:none;width:50%;height:auto;aspect-ratio:7/5;border-radius:0;}',
    ' .smad .in{flex:1;padding:18px 22px 22px;text-align:center;}',
    ' .smad .ttl{display:block;font-size:24px;font-weight:900;letter-spacing:-.02em;line-height:1.3;background:linear-gradient(135deg,var(--a1),var(--a2));-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;}',
    ' .smad .add{font-size:15px;margin-top:10px;}',
    ' .smad .btn{display:inline-block;margin-top:14px;padding:14px 34px;border-radius:999px;background:linear-gradient(135deg,var(--a1),var(--a2));color:#0a0a0c;font-weight:900;font-size:15px;}',
    ' .smad .arrow{display:none;}',
    '}',
    /* Dec 2 2026: lean look (opt in: data-basket-ad-look="lean"): no title; phones also lose the button, the whole card is the link */
    '.smad.lean .ttl{display:none;}',
    '.smad.lean .add{margin-top:0;}',
    '.smad.lean .btn{display:none;}',
    '@media (min-width:700px){.smad.lean.deskbtn .btn{display:inline-block;}}',
    /* Dec 2 2026: no-box look (opt in: data-basket-ad-look="lean nobox"): no card, no glow rim, see-through picture left, two lines right. "lean nobox wash" = picture big on top, text under, soft colour wash behind */
    '.smad.nobox a.box{background:none;padding:0;box-shadow:none;border:0;border-radius:0;overflow:visible;}',
    '.smad.nobox .w{background:none;overflow:visible;border-radius:0;align-items:center;display:flex;padding:0;gap:0;}',
    '.smad.nobox img{display:block;background:none;object-fit:contain;min-height:0;aspect-ratio:7/5;height:auto;width:48%;flex:none;border-radius:0;}',
    '.smad.nobox .in{padding:0 4px 0 10px;text-align:center;flex:1;min-width:0;align-self:center;}',
    '.smad.nobox.wash a.box{background:radial-gradient(58% 62% at 34% 34%,rgba(57,230,208,.20),transparent 72%),radial-gradient(60% 64% at 68% 50%,rgba(96,165,250,.26),transparent 72%);padding:10px 0 26px;}',
    '.smad.nobox.wash .w{display:block;}',
    '.smad.nobox.wash img{width:86%;max-width:460px;margin:0 auto;}',
    '.smad.nobox.wash .in{padding:4px 8px 0;}',
    '.smad.nobox.wash .add{font-size:17px;}',
    '.smad.nobox.wash .by{font-size:13px;margin-top:4px;}',
    /* Dec 2 2026: "lean nobox words" = no picture, the two lines centred */
    '.smad.nobox.words img{display:none;}',
    '.smad.nobox.words .in{padding:0 8px;}',
    /* Dec 4 2026: "lean nobox one" = one small square picture (a hard candy) right beside the two lines; the lines sit dead centre of the page */
    '.smad.nobox.one .w{display:grid;grid-template-columns:1fr auto 1fr;column-gap:10px;align-items:center;}',
    '.smad.nobox.one img{grid-column:1;justify-self:end;aspect-ratio:1/1;width:100%;max-width:64px;height:auto;flex:none;}',
    '.smad.nobox.one .in{grid-column:2;padding:0;flex:none;}',
    '@media (min-width:700px){.smad.nobox.one .w{column-gap:16px;}.smad.nobox.one img{max-width:92px;}}',
    /* Dec 4 2026: "lean nobox one both" = the same candy on the right side too, mirrored */
    '.smad.nobox.one img,.smad.nobox.one .in{grid-row:1;}',
    '.smad.nobox.one img.r{grid-column:3;justify-self:start;transform:scaleX(-1);}',
    /* Dec 4 2026: "faq" look */
    '.smfaq a.knob{display:block;color:inherit;text-decoration:none;margin-bottom:0;}',
    '.smfaq .sv{color:#39e6d0;font-weight:800;}',
    /* product-page "Also in" chips */
    '.smchips{display:flex;flex-wrap:wrap;gap:6px 8px;align-items:center;justify-content:center;margin:12px auto 0;max-width:640px;font-size:12px;color:#8a8a94;font-family:-apple-system,BlinkMacSystemFont,Inter,"Segoe UI",Roboto,sans-serif;}',
    '.smchips .lbl{font-weight:700;margin-right:2px;}',
    '.smchip{display:inline-block;padding:5px 11px;border-radius:999px;border:1px solid #2a2a32;color:#c8c8d2;text-decoration:none;font-weight:700;',
    ' transition:border-color .15s,color .15s,transform .15s;background:rgba(255,255,255,.02);}',
    '.smchip:hover{border-color:#7b5cff;color:#fff;transform:translateY(-1px);}',
    '.smchip .sv{color:#39e6d0;margin-left:5px;font-weight:900;}',
    /* product-card buttons */
    '.cartrow{display:flex;gap:8px;margin-top:12px;flex-wrap:wrap;position:relative;z-index:2;}',
    '.cartbtn{display:inline-block;font-size:12px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;',
    ' padding:10px 16px;border-radius:999px;cursor:pointer;text-decoration:none;user-select:none;-webkit-user-select:none;',
    ' transition:transform .15s ease;position:relative;z-index:2;text-align:center;}',
    '.cartbtn:hover{transform:translateY(-2px);}',
    '.cartbtn.add{color:#f2f2f4;background:transparent;border:1px solid var(--g1,#7b5cff);}',
    '.cartbtn.buy{color:#fff;border:1px solid transparent;background:linear-gradient(135deg,var(--g1,#ff3d5a),var(--g2,#7b5cff));',
    ' box-shadow:0 4px 18px var(--shadow,rgba(123,92,255,.3));}',
    '.cartbtn.added{border-color:#39e6d0;color:#39e6d0;}',
    '@media (max-width:640px){#smcart-tab{top:10px;left:10px;padding:8px 12px;}}',
    /* in-nav FINAL: plain text "Cart" link, styled exactly like the other nav links; candy count badge only when non-empty */
    '#smcart-tab.innav,#smcart-tab.innav[role]{position:relative;top:auto;left:auto;display:inline;margin-left:22px;padding:0;border:0;border-radius:0;box-shadow:none;background:transparent;',
    ' color:#8a8a94;font:inherit;font-size:14px;font-weight:400;letter-spacing:0;text-transform:none;vertical-align:baseline;transition:color .15s ease;}',
    '#smcart-tab.innav:hover{color:#f2f2f4;transform:none;border-color:transparent;}',
    '#smcart-tab.innav svg{display:none;}',
    '#smcart-tab.innav .smcart-label{position:static;width:auto;height:auto;overflow:visible;clip:auto;}',
    '#smcart-tab.innav #smcart-badge{display:none;position:relative;top:-1px;margin-left:5px;min-width:16px;height:16px;font-size:10px;padding:0 4px;vertical-align:middle;}',
    '#smcart-tab.innav #smcart-badge.on{display:inline-flex;}',
    /* mobile: header stacks logo over a scrolling nav strip; pin the cart top-right of the header so it is never scrolled away */
    '@media (max-width:640px){#smcart-tab.innav[role]{margin-left:0;margin-right:16px;}',
    /* single-row sub-page headers: let the nav wrap instead of overflowing the phone screen */
    ' header.smcart-wrap{flex-wrap:wrap;gap:8px 0;}header.smcart-wrap nav{display:inline-flex;flex-wrap:wrap;align-items:center;row-gap:8px;}',
    ' header.smcart-wrap nav a{margin-left:0;margin-right:16px;}#smcart-tab.innav:not(.pin)[role]{margin-left:0;}',
    /* homepage stacks logo over a scrolling nav strip: pin the cart on the logo line so it can never scroll away */
    ' #smcart-tab.innav.pin[role]{display:inline;vertical-align:baseline;}}'
  ].join('\n');

  var CART_SVG = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>';

  var els = {};

  function buildUI() {
    var style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);

    var tab = document.createElement('div');
    tab.id = 'smcart-tab';
    tab.setAttribute('role', 'button');
    tab.setAttribute('tabindex', '0');
    tab.setAttribute('aria-label', 'Open cart');
    tab.innerHTML = CART_SVG + '<span class="smcart-label">Cart</span><span id="smcart-badge">0</span>';
    /* Preferred home: inside the header nav, right after the last link
       (next to "Bundles"). Fallback: fixed pill top-left. */
    var nav = document.querySelector('header nav, nav');
    if (nav) {
      tab.classList.add('innav');
      // stacked header (logo above nav) = homepage layout; pin the cart there on phones
      var hdr = nav.closest('header');
      var setPin = function () { var pin = !!hdr && getComputedStyle(hdr).flexDirection === 'column'; tab.classList.toggle('pin', pin); if (hdr) hdr.classList.toggle('smcart-wrap', !pin); };
      setPin();
      nav.appendChild(tab);
      var syncSpacing = function () {
        var prev = tab.previousElementSibling; if (!prev) return;
        var cs = getComputedStyle(prev);
        tab.style.marginLeft = cs.marginLeft; tab.style.marginRight = cs.marginRight; tab.style.display = cs.display;
      };
      syncSpacing(); window.addEventListener('resize', syncSpacing);
      window.addEventListener('resize', setPin);
    }
    else { document.body.appendChild(tab); }

    var overlay = document.createElement('div');
    overlay.id = 'smcart-overlay';
    document.body.appendChild(overlay);

    var drawer = document.createElement('aside');
    drawer.id = 'smcart-drawer';
    drawer.setAttribute('aria-label', 'Shopping cart');
    drawer.innerHTML =
      '<div class="smhead"><h2>Your Candy Bag</h2>' +
      '<button id="smcart-close" aria-label="Close cart">&times;</button></div>' +
      '<div id="smcart-items"></div>' +
      '<div id="smcart-deal"></div>' +
      '<div id="smcart-foot">' +
      '  <div id="smcart-sub"><span>Subtotal</span><span class="amt">$0</span></div>' +
      '  <div id="smcart-taxnote">Prices in USD. Any tax or VAT is added at checkout by Paddle, our merchant of record.</div>' +
      '  <button id="smcart-checkout">Checkout</button>' +
      '  <div id="smcart-msg"></div>' +
      '</div>';
    document.body.appendChild(drawer);

    els.tab = tab;
    els.badge = tab.querySelector('#smcart-badge');
    els.overlay = overlay;
    els.drawer = drawer;
    els.items = drawer.querySelector('#smcart-items');
    els.deal = drawer.querySelector('#smcart-deal');
    els.sub = drawer.querySelector('#smcart-sub .amt');
    els.checkout = drawer.querySelector('#smcart-checkout');
    els.msg = drawer.querySelector('#smcart-msg');

    /* Keep the fixed tab from covering the site logo: if the logo starts near
       the left edge, park the tab just below it and let it slide up to the
       corner as the page scrolls. */
    function positionTab() {
      var logo = document.querySelector('.logo') || document.querySelector('header');
      var top = 16;
      if (logo) {
        var lr = logo.getBoundingClientRect();
        var tw = tab.offsetWidth || 96;
        if (lr.left < tw + 32 && lr.bottom > 0) top = Math.max(16, Math.round(lr.bottom + 10));
      }
      tab.style.top = top + 'px';
    }
    if (!tab.classList.contains('innav')) positionTab();
    var ptTick = false;
    function onScrollResize() {
      if (ptTick) return;
      ptTick = true;
      requestAnimationFrame(function () { ptTick = false; if (!tab.classList.contains('innav')) positionTab(); });
    }
    window.addEventListener('scroll', onScrollResize, { passive: true });
    window.addEventListener('resize', onScrollResize);

    tab.addEventListener('click', toggleDrawer);
    tab.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleDrawer(); } });
    overlay.addEventListener('click', closeDrawer);
    drawer.querySelector('#smcart-close').addEventListener('click', closeDrawer);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeDrawer(); });
    els.checkout.addEventListener('click', function () { checkout(cart.slice()); });
  }

  /* ---------- basket upgrade logic ---------- */

  /* "No thanks" = quiet ALL cards for this session until the shopper adds something NEW
     (an item that was not in the cart when they dismissed). One card at a time, never a
     second pitch for the same bag. Session-scoped: a later visit may show it once more. */
  var DISMISS_KEY = 'sm_up_dismiss_v1';
  function dismissedSnapshot() { try { return JSON.parse(sessionStorage.getItem(DISMISS_KEY) || 'null'); } catch (e) { return null; } }
  function dismiss() { try { sessionStorage.setItem(DISMISS_KEY, JSON.stringify(cart.slice())); } catch (e) {} }
  function quiet() {
    var snap = dismissedSnapshot();
    if (!snap) return false;
    return cart.every(function (i) { return snap.indexOf(i) !== -1; });
  }
  /* after a dismissal, only pitch baskets that contain something added SINCE the dismissal */
  function isFresh(id) { var snap = dismissedSnapshot(); return !snap || snap.indexOf(id) === -1; }

  function basketsOf(id) {
    return Object.keys(BASKETS).filter(function (b) { return BASKETS[b].items.indexOf(id) !== -1; });
  }
  function listNames(ids, extra) {
    var names = ids.map(function (i) { return CATALOG[i].name; }).concat(extra || []);
    if (names.length <= 1) return names.join('');
    return names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
  }

  /* Pick ONE basket offer for the current cart: the basket whose upgrade costs the
     customer the least on top of what they already picked (closest to complete).
     Returns null if nothing applies, the basket is already in the cart, or it was dismissed. */
  function bestOffer() {
    if (!UPSELL_ON || quiet()) return null;
    var best = null;
    var cartBaskets = cart.filter(function (c) { return BASKETS[c]; });
    function inside(small, big) { return small.every(function (i) { return big.indexOf(i) !== -1; }); }
    Object.keys(BASKETS).forEach(function (bid) {
      if (cart.indexOf(bid) !== -1 || !CATALOG[bid] || !CATALOG[bid].priceId) return;
      var b = BASKETS[bid];
      /* a basket already in the cart counts as the items inside it */
      if (cartBaskets.some(function (c) { return inside(b.items, BASKETS[c].items); })) return;   /* already have all of it */
      var subs = cartBaskets.filter(function (c) { return inside(BASKETS[c].items, b.items); });
      var partial = cartBaskets.some(function (c) { return subs.indexOf(c) === -1 && BASKETS[c].items.some(function (i) { return b.items.indexOf(i) !== -1; }); });
      if (partial) return;                                   /* would buy something twice */
      var singles = b.items.filter(function (i) { return cart.indexOf(i) !== -1; });
      var entries = cart.filter(function (c) { return singles.indexOf(c) !== -1 || subs.indexOf(c) !== -1; });
      if (!entries.length || !entries.some(isFresh)) return;
      var held = b.items.filter(function (i) { return singles.indexOf(i) !== -1 || subs.some(function (c) { return BASKETS[c].items.indexOf(i) !== -1; }); });
      var missing = b.items.filter(function (i) { return held.indexOf(i) === -1; });
      var have = entries.reduce(function (s, i) { return s + CATALOG[i].cents; }, 0);
      var more = CATALOG[bid].cents - have;
      if (!missing.length && more >= 0) return;              /* nothing to gain */
      var full = b.items.reduce(function (s, i) { return s + CATALOG[i].cents; }, 0);
      var la = lastAdded();
      var cand = { bid: bid, inCart: entries, held: held, missing: missing, have: have, more: more < 0 ? 0 : more, diff: more,
                   save: full - CATALOG[bid].cents, loud: entries.length >= 2,
                   hasLast: la && (b.items.indexOf(la) !== -1 || subs.indexOf(la) !== -1) ? 1 : 0 };
      /* rank (Alex, Sep 23): basket containing the item they JUST added > covers more of the cart > cheaper swap > bigger saving */
      if (!best || cand.hasLast > best.hasLast ||
          (cand.hasLast === best.hasLast && (cand.inCart.length > best.inCart.length ||
          (cand.inCart.length === best.inCart.length && (cand.more < best.more || (cand.more === best.more && cand.save > best.save)))))) best = cand;
    });
    return best;
  }

  /* ---- plain-words helpers for basket copy (Nov 27: every offer must say exactly what you get and what you pay) ---- */
  function shortName(id) { return CATALOG[id].name.split(' - ')[0]; }
  /* "Chordsmith" / "Fireplace and Honey" / "10 more chord packs" / "Chordsmith and 10 more chord packs".
     more = say "N more ... packs" (the shopper already holds a pack). joiner ' + ' gives "Biome + Chordsmith". */
  function describe(ids, more, joiner) {
    var PACKS = BASKETS.midimega.items, MODES = BASKETS.allmodes.items;
    var packs = ids.filter(function (i) { return PACKS.indexOf(i) !== -1; });
    var parts = ids.filter(function (i) { return PACKS.indexOf(i) === -1; }).map(shortName);
    if (packs.length > 2) {
      var noun = packs.every(function (i) { return MODES.indexOf(i) !== -1; }) ? 'mode packs' : 'chord packs';
      parts.push(packs.length + (more ? ' more ' : ' ') + noun);
    } else parts = parts.concat(packs.map(shortName));
    if (joiner) return parts.join(joiner);
    if (parts.length <= 1) return parts.join('');
    return parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1];
  }

  function offerHTML(o, still) {
    var p = CATALOG[o.bid], price = money(p.cents), PACKS = BASKETS.midimega.items;
    var hasPack = o.held.some(function (i) { return PACKS.indexOf(i) !== -1; });
    var manyPacks = o.held.filter(function (i) { return PACKS.indexOf(i) !== -1; }).length > 2;
    var diff = o.diff;
    /* what leaves the cart, in plain words: "Biome" / "the Lofi Basket and Pocket" / "your 4 chord packs" */
    var bk = o.inCart.filter(function (i) { return BASKETS[i]; }).map(function (i) { return 'the ' + CATALOG[i].name; });
    var sg = describe(o.inCart.filter(function (i) { return !BASKETS[i]; }));
    if (/^\d/.test(sg)) sg = 'your ' + sg;
    var out = bk.concat(sg ? [sg] : []).join(' and ');
    var mine = describe(o.held), what = describe(o.missing, hasPack);
    var swap = 'Swap ' + out + ' (' + money(o.have) + ') for the ' + p.name + ' (' + price + ').';
    var title, sub;
    if (o.missing.length) {
      title = 'Want <b>' + what + '</b> too? ' + (diff > 0 ? 'It\u2019s only <b class="px">' + money(diff) + '</b> more.' :
              diff === 0 ? 'It costs <b class="px">nothing</b> extra.' : 'You even pay <b class="px">' + money(-diff) + '</b> less.');
      sub = swap + ' You get ' + (manyPacks ? describe(BASKETS[o.bid].items, false, ' + ') :
            describe(o.held, false, ' + ') + ' + ' + describe(o.missing, hasPack, ' + ')) + '.';
    } else {
      title = 'Pay <b class="px">' + money(-diff) + '</b> less for <b>' + mine + '</b>.';
      sub = swap + ' Same items, lower price.';
    }
    return '<div class="smcart-up' + (o.loud ? ' loud' : '') + (still ? ' still' : '') + '" data-up="' + o.bid + '">' +
      '<img class="candy" src="/img/candy-deal.png" alt="">' +
      '<div class="kick">Basket deal</div>' +
      '<div class="t">' + title + '</div>' +
      '<div class="s">' + sub + '</div>' +
      '<div class="btns"><button class="go" data-up-go="' + o.bid + '">Swap to the basket \u00b7 ' + price + ' total</button>' +
      '<button class="no" data-up-no="' + o.bid + '">No thanks</button></div></div>';
  }

  /* swap: remove every single that the basket covers, add the basket */
  function upgradeTo(bid) {
    var b = BASKETS[bid];
    cart = cart.filter(function (i) {
      if (b.items.indexOf(i) !== -1) return false;
      return !(BASKETS[i] && BASKETS[i].items.every(function (x) { return b.items.indexOf(x) !== -1; }));
    });
    if (cart.indexOf(bid) === -1) cart.push(bid);
    save(cart); render(); pulseBadge();
  }

  function render() {
    var n = cart.length;
    els.badge.textContent = String(n);
    els.badge.classList.toggle('on', n > 0);

    /* ONE basket card, placed right under the (last) cart item it is about */
    var offer = n ? bestOffer() : null;
    var key = offer ? offer.bid + ':' + cart.join(',') : '';
    var card = offer ? offerHTML(offer, els.deal.getAttribute('data-key') === key) : '';
    var at = -1;
    if (card) cart.forEach(function (id, idx) { if (offer.inCart.indexOf(id) !== -1) at = idx; });
    if (n === 0) {
      els.items.innerHTML = '<div id="smcart-empty">Your bag is empty.<br>Go grab some candy.</div>';
    } else {
      els.items.innerHTML = cart.map(function (id, idx) {
        var p = CATALOG[id];
        return '<div class="smcart-row">' +
          '<div><div class="n">' + p.name + '</div>' +
          (BASKETS[id] ? '<div class="inc">Includes ' + describe(BASKETS[id].items, false, ' + ') + '</div>' : '') + '</div>' +
          '<div style="display:flex;align-items:center;gap:12px;">' +
          '<span class="p">' + money(p.cents) + '</span>' +
          '<button class="smcart-rm" data-cart-remove="' + id + '" aria-label="Remove ' + p.name + '">&times;</button>' +
          '</div></div>' + (idx === at ? card : '');
      }).join('');
    }
    els.deal.setAttribute('data-key', key);
    var total = cart.reduce(function (s, id) { return s + CATALOG[id].cents; }, 0);
    els.sub.textContent = money(total);
    els.checkout.disabled = n === 0;
  }

  function pulseBadge() {
    els.badge.classList.remove('pulse');
    void els.badge.offsetWidth; /* restart animation */
    els.badge.classList.add('pulse');
  }

  function setMsg(text) {
    els.msg.textContent = text || '';
    els.msg.classList.toggle('on', !!text);
  }

  function openDrawer() { els.drawer.classList.add('open'); els.overlay.classList.add('open'); }
  function closeDrawer() { els.drawer.classList.remove('open'); els.overlay.classList.remove('open'); setMsg(''); }
  function toggleDrawer() { els.drawer.classList.contains('open') ? closeDrawer() : openDrawer(); }

  var LAST_KEY = 'sm_last_added_v1';
  function lastAdded() { try { return sessionStorage.getItem(LAST_KEY); } catch (e) { return null; } }
  function add(id, opts) {
    if (!CATALOG[id]) return;
    if (cart.indexOf(id) === -1) {
      cart.push(id);
      save(cart);
    }
    try { sessionStorage.setItem(LAST_KEY, id); } catch (e) {}
    render();
    pulseBadge();
    if (!opts || !opts.silent) openDrawer();
  }

  function remove(id) {
    var i = cart.indexOf(id);
    if (i !== -1) { cart.splice(i, 1); save(cart); }
    try {
      var snap = dismissedSnapshot();
      if (snap) sessionStorage.setItem(DISMISS_KEY, JSON.stringify(snap.filter(function (x) { return x !== id; })));
    } catch (e) {}
    render();
  }

  /* ---------- Paddle ---------- */

  var paddleReady = null;
  function loadPaddle() {
    if (paddleReady) return paddleReady;
    paddleReady = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = 'https://cdn.paddle.com/paddle/v2/paddle.js';
      s.onload = function () {
        try {
          if (PADDLE_ENV === 'sandbox') window.Paddle.Environment.set('sandbox');
          window.Paddle.Initialize({ token: PADDLE_CLIENT_TOKEN, eventCallback: onPaddleEvent,
            checkout: { settings: { displayMode: 'overlay', theme: 'dark', locale: 'en' } } });
          resolve(window.Paddle);
        } catch (e) { reject(e); }
      };
      s.onerror = function () { reject(new Error('paddle.js failed to load')); };
      document.head.appendChild(s);
    });
    return paddleReady;
  }

  /* Paid: Paddle tells us the real transaction id. Empty the cart and take the buyer to their downloads.
     (Paddle does not fill in a {transaction_id} placeholder in successUrl, so the redirect is done here.) */
  var claimed = false;
  function onPaddleEvent(ev) {
    if (!ev || ev.name !== 'checkout.completed' || claimed) return;
    var id = ev.data && (ev.data.transaction_id || ev.data.id);
    if (!/^txn_[a-z0-9]{26}$/.test(id || '')) return;
    claimed = true;
    save([]);
    try { render(); } catch (e) {}
    setTimeout(function () { window.location.href = 'https://dl.sebastianmacan.com/claim?txn=' + id; }, 1500);
  }

  /* Paddle's "Continue checkout" email link lands on our page as ?_ptxn=txn_... : loading Paddle here makes it
     reopen that unfinished checkout instead of leaving the buyer on a plain page. (LR, Nov 30 2026) */
  if (/[?&]_ptxn=txn_[a-z0-9]+/.test(window.location.search)) loadPaddle().catch(function () {});

  function checkout(ids) {
    if (!ids.length) return;
    if (!PADDLE_CLIENT_TOKEN) {
      openDrawer();
      setMsg('Checkout is not available right now. Please try again in a few minutes.');
      return;
    }
    var missing = ids.filter(function (id) { return !CATALOG[id].priceId; });
    if (missing.length) {
      openDrawer();
      setMsg('Checkout is not available yet for: ' + missing.map(function (id) { return CATALOG[id].name; }).join(', ') + '. Remove those items to check out the rest.');
      return;
    }
    setMsg('');
    loadPaddle().then(function (Paddle) {
      Paddle.Checkout.open({
        items: ids.map(function (id) { return { priceId: CATALOG[id].priceId, quantity: 1 }; }),
        settings: { displayMode: 'overlay', theme: 'dark', locale: 'en' }
      });
    }).catch(function (e) {
      openDrawer();
      setMsg('Could not start checkout (' + (e && e.message ? e.message : 'unknown error') + '). Please try again.');
    });
  }

  /* ---------- wire product buttons ---------- */

  function bindButtons() {
    function handle(el, fn) {
      el.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation(); /* keep whole-card click-throughs and wrapping <a> from firing */
        fn();
      });
      el.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); fn(); }
      });
    }
    document.querySelectorAll('[data-cart-add]').forEach(function (el) {
      handle(el, function () {
        add(el.getAttribute('data-cart-add'));
        el.classList.add('added');
        var old = el.textContent;
        el.textContent = 'Added \u2713';
        setTimeout(function () { el.classList.remove('added'); el.textContent = old; }, 1400);
      });
    });
    document.querySelectorAll('[data-cart-buy]').forEach(function (el) {
      handle(el, function () {
        var id = el.getAttribute('data-cart-buy');
        /* Nov 26 2026: only the "Buy Now" pill goes straight to Paddle. Every other Buy button
           ("Buy Biome", "Buy the Brothers"...) puts the item in the cart; they pay from Checkout. */
        var now = el.hasAttribute('data-cart-now') || /^\s*buy now\b/i.test(el.textContent || '');
        if (!now) { add(id); return; }
        if (!PADDLE_CLIENT_TOKEN || !CATALOG[id] || !CATALOG[id].priceId) {
          /* checkout not live yet: put it in the bag and show the note */
          add(id, { silent: true });
          openDrawer();
          checkout([id]);
        } else {
          checkout([id]);
        }
      });
    });
    /* remove buttons are re-rendered, delegate on the drawer */
    els.items.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-cart-remove]');
      if (btn) return remove(btn.getAttribute('data-cart-remove'));
      var go = e.target.closest('[data-up-go]');
      if (go) return upgradeTo(go.getAttribute('data-up-go'));
      var no = e.target.closest('[data-up-no]');
      if (no) { dismiss(); render(); }
    });
    els.deal.addEventListener('click', function (e) {
      var go = e.target.closest('[data-up-go]');
      if (go) return upgradeTo(go.getAttribute('data-up-go'));
      var no = e.target.closest('[data-up-no]');
      if (no) { dismiss(); render(); }
    });
  }

  /* "Also in" chips under the hero buy button on single-product pages.
     A page opts in by having a hero <div class="cta"> containing data-cart-buy="<id>"
     where <id> is a non-basket product. Chips are quiet links to the basket pages. */
  function addChips() {
    if (!UPSELL_ON) return;
    var cta = document.querySelector('section.hero .cta, .hero .cta');
    if (!cta) return;
    var btn = cta.querySelector('[data-cart-buy]');
    if (!btn) return;
    var id = btn.getAttribute('data-cart-buy');
    if (!CATALOG[id] || BASKETS[id]) return;
    var bids = basketsOf(id);
    if (!bids.length) return;
    /* Dec 1 2026 (Alex): ONE chip only, the basket that costs the least on top of this product.
       Tie = the basket listed first. */
    bids = bids.filter(function (bid) { return CATALOG[bid].cents - CATALOG[id].cents > 0; });
    if (!bids.length) return;
    bids = [bids.reduce(function (best, bid) { return CATALOG[bid].cents < CATALOG[best].cents ? bid : best; })];
    var wrap = document.createElement('div');
    wrap.className = 'smchips';
    var chips = bids.map(function (bid) {
      var more = CATALOG[bid].cents - CATALOG[id].cents;   /* what the basket costs on top of this product */
      if (more <= 0) return '';
      var others = BASKETS[bid].items.filter(function (i) { return i !== id; });
      return '<a class="smchip two" href="' + BASKETS[bid].page + '">Add ' + describe(others, false) +
        ' for <span class="sv" style="margin-left:2px">+' + money(more) + '</span><br>' +
        '<span class="by">by getting the ' + CATALOG[bid].name + ' \u00b7 ' + money(CATALOG[bid].cents) + ' total</span></a>';
    }).join('');
    if (!chips) return;
    wrap.innerHTML = chips;
    /* Dec 1 2026: <div class="cta" data-no-chip> = no chip under the Buy button (the page shows the basket ad at the bottom instead) */
    if (!cta.hasAttribute('data-no-chip')) {
      var meta = cta.querySelector('.meta');
      if (meta) cta.insertBefore(wrap, meta); else cta.appendChild(wrap);
    }
    /* Dec 1 2026 (Alex): basket AD at the bottom of the page. Opt in with
       <div data-basket-ad="<basket picture>" style="--a1:<colour>;--a2:<colour>"></div>.
       Same basket and same numbers as the chip above. Phones = slim strip, computers = glow banner. */
    var slot = document.querySelector('[data-basket-ad]');
    if (slot) {
      var abid = bids[0], amore = CATALOG[abid].cents - CATALOG[id].cents;
      var aothers = BASKETS[abid].items.filter(function (i) { return i !== id; });
      /* Dec 4 2026: look "faq" = a question card like the page's other questions (inside More Info), whole card is the link */
      if (slot.getAttribute('data-basket-ad-look') === 'faq') {
        slot.className = 'smfaq';
        slot.innerHTML = '<a class="knob" href="' + BASKETS[abid].page + '"><b>Can I get ' + describe(aothers, false) + ' too?</b> Yes. Add ' + describe(aothers, false) +
          ' for <span class="sv">+' + money(amore) + '</span> by getting the ' + CATALOG[abid].name + ' \u00b7 ' + money(CATALOG[abid].cents) + ' total.</a>';
        return;
      }
      slot.className = 'smad' + (/^(card|plain)$/.test(slot.getAttribute('data-basket-ad-phone') || '') ? ' ' + slot.getAttribute('data-basket-ad-phone') : '') + (/^lean( deskbtn)?( nobox( wash| words| one( both)?)?)?$/.test(slot.getAttribute('data-basket-ad-look') || '') ? ' ' + slot.getAttribute('data-basket-ad-look') : '');
      slot.innerHTML = '<a class="box" href="' + BASKETS[abid].page + '"><div class="w">' +
        '<img src="' + slot.getAttribute('data-basket-ad') + '" alt="' + CATALOG[abid].name + '" width="1400" height="1000" loading="lazy">' +
        '<div class="in"><div class="ttl">' + CATALOG[abid].name.toUpperCase() + '</div>' +
        '<div class="add">Add ' + describe(aothers, false) + ' for <span class="sv">+' + money(amore) + '</span></div>' +
        '<div class="by">by getting the ' + CATALOG[abid].name + ' \u00b7 ' + money(CATALOG[abid].cents) + ' total</div>' +
        '<span class="btn">Open the basket</span></div><span class="arrow">\u203a</span></div></a>';
      if (/ both$/.test(slot.className)) { var ci = slot.querySelector('img'), cr = ci.cloneNode(false); cr.className = 'r'; cr.alt = ''; ci.parentNode.insertBefore(cr, slot.querySelector('.in').nextSibling); }
    }
  }

  function init() {
    buildUI();
    bindButtons();
    addChips();
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  /* expose for other scripts / debugging */
  window.SM_CART = { add: add, remove: remove, open: openDrawer, close: closeDrawer, items: function () { return cart.slice(); }, catalog: CATALOG, baskets: BASKETS, offer: bestOffer, upgrade: upgradeTo };
})();
