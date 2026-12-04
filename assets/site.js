/* Gamboa Baking Co. · front page behaviour (review build)
   The evening switch, the open/closed line, the next pickup slots and today's hours.
   Panamá keeps UTC-5 all year (no daylight saving), so the shop's clock is UTC minus five hours.
   Review only: ?hora=21:30 previews another time of day; ?modo=noche|dia forces a theme. */
(function () {
  'use strict';

  var root = document.documentElement;
  var EN = /^en/i.test(root.lang);

  // Opening hours per weekday (0 = Sunday), in minutes after midnight: [opens, closes].
  var HOURS = [
    [420, 1260], // Sunday     7:00 a.m. – 9:00 p.m.
    [420, 1260], // Monday
    [420, 1260], // Tuesday
    [420, 1260], // Wednesday
    [420, 1260], // Thursday
    [420, 1380], // Friday     7:00 a.m. – 11:00 p.m.
    [420, 1380]  // Saturday
  ];
  var SLOT = 15;  // minutes per pickup slot (each slot has a cap in the full build)
  var LEAD = 20;  // minutes the kitchen needs before the first slot
  var LAST = 30;  // the last slot starts this long before closing
  var SHOW = 4;   // slots shown on the front page

  var T = EN ? {
    open: 'Open now', until: 'until {t} today',
    closed: 'Closed', opensToday: 'opens today at {t}', opensTomorrow: 'opens tomorrow at {t}',
    today: 'Pick up today', tomorrow: 'Pick up tomorrow', noon: 'p.m.'
  } : {
    open: 'Abierto', until: 'hoy hasta las {t}',
    closed: 'Cerrado', opensToday: 'abrimos hoy a las {t}', opensTomorrow: 'abrimos mañana a las {t}',
    today: 'Para recoger hoy', tomorrow: 'Para recoger mañana', noon: 'm.d.'
  };

  var forced = (function () {
    var m = /^(\d{1,2})(?::?(\d{2}))?$/.exec(new URLSearchParams(location.search).get('hora') || '');
    return m && +m[1] < 24 && +(m[2] || 0) < 60 ? +m[1] * 60 + +(m[2] || 0) : null;
  })();

  function now() {
    var d = new Date(Date.now() - 5 * 3600e3);
    return { day: d.getUTCDay(), min: forced !== null ? forced : d.getUTCHours() * 60 + d.getUTCMinutes() };
  }

  // 7:00 a.m., 12:00 m.d., 9:30 p.m. (a no-break space keeps the time and its suffix together)
  function fmt(min) {
    var h = Math.floor(min / 60) % 24, m = min % 60;
    var suffix = h === 12 && m === 0 ? T.noon : h < 12 ? 'a.m.' : 'p.m.';
    return (h % 12 || 12) + ':' + (m < 10 ? '0' : '') + m + ' ' + suffix;
  }

  /* Open / closed line under the hero copy */
  function status() {
    var el = document.querySelector('[data-status]');
    var txt = el && el.querySelector('[data-status-text]');
    if (!txt) return;
    var n = now(), h = HOURS[n.day];
    var open = n.min >= h[0] && n.min < h[1];
    var rest = open ? T.until.replace('{t}', fmt(h[1]))
      : n.min < h[0] ? T.opensToday.replace('{t}', fmt(h[0]))
      : T.opensTomorrow.replace('{t}', fmt(HOURS[(n.day + 1) % 7][0]));
    var b = document.createElement('b');
    b.textContent = open ? T.open : T.closed;
    txt.replaceChildren(b, document.createTextNode(' · ' + rest));
    el.classList.toggle('is-closed', !open);
  }

  /* Next pickup slots: now plus the kitchen's lead time, on the quarter hour, within today's hours */
  var lastKey = '';
  function slots() {
    var list = document.querySelector('[data-slots]');
    if (!list) return;
    var n = now(), h = HOURS[n.day], out = [], t, later = false;
    for (t = Math.max(h[0] + SLOT, Math.ceil((n.min + LEAD) / SLOT) * SLOT); t <= h[1] - LAST && out.length < SHOW; t += SLOT) out.push(t);
    if (!out.length) {
      later = true;
      h = HOURS[(n.day + 1) % 7];
      for (t = h[0] + SLOT; out.length < SHOW; t += SLOT) out.push(t);
    }
    var key = later + out.join();
    if (key === lastKey) return;
    lastKey = key;
    var title = document.querySelector('[data-slots-title]');
    if (title) title.textContent = later ? T.tomorrow : T.today;
    var home = list.closest('section[id]');
    list.replaceChildren.apply(list, out.map(function (m) {
      var li = document.createElement('li'), a = document.createElement('a');
      a.href = '#' + (home ? home.id : '');
      a.textContent = fmt(m);
      li.appendChild(a);
      return li;
    }));
  }

  /* Mark today's row in the opening hours */
  function today() {
    var d = String(now().day);
    document.querySelectorAll('.hours [data-days]').forEach(function (row) {
      row.classList.toggle('is-today', row.getAttribute('data-days').split(',').indexOf(d) > -1);
    });
  }

  /* Evening switch: day look <-> evening look, remembered for this visit */
  var meta = document.querySelector('meta[name="theme-color"]');
  var hero = document.querySelector('.hero');
  function syncMode() {
    var night = root.classList.contains('night');
    document.querySelectorAll('[data-mode-switch]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(night));
    });
    if (meta) meta.setAttribute('content', night ? '#202020' : '#EEEDE9');
    if (hero) hero.setAttribute('aria-labelledby', night ? 'hero-t-night' : 'hero-t-day');
  }

  var animTimer;
  document.addEventListener('click', function (e) {
    var btn = e.target.closest && e.target.closest('[data-mode-switch]');
    if (!btn) return;
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      root.classList.add('mode-anim');
      clearTimeout(animTimer);
      animTimer = setTimeout(function () { root.classList.remove('mode-anim'); }, 600);
    }
    var night = root.classList.toggle('night');
    try { sessionStorage.setItem('gbc-modo', night ? 'noche' : 'dia'); } catch (err) {}
    // A ?modo= in the address would undo the switch on reload, so drop it.
    var u = new URL(location.href);
    if (u.searchParams.has('modo')) {
      u.searchParams.delete('modo');
      history.replaceState(null, '', u);
    }
    syncMode();
  });

  /* Phone tab bar: mark the tab of the section on screen (the last one whose top has passed 40% of the screen) */
  var tabbar = document.querySelector('.tabbar');
  if (tabbar) {
    var tabs = [].slice.call(tabbar.querySelectorAll('a[href^="#"]'));
    var targets = tabs.map(function (a) { return document.getElementById(a.getAttribute('href').slice(1)); });
    var current = null, queued = false;
    var spy = function () {
      queued = false;
      if (getComputedStyle(tabbar).display === 'none') return;
      var line = innerHeight * 0.4, at = -1;
      targets.forEach(function (t, i) { if (t && t.getBoundingClientRect().top <= line) at = i; });
      var next = at > -1 ? tabs[at] : null;
      if (next === current) return;
      if (current) current.removeAttribute('aria-current');
      if (next) next.setAttribute('aria-current', 'location');
      current = next;
    };
    var queue = function () { if (!queued) { queued = true; requestAnimationFrame(spy); } };
    addEventListener('scroll', queue, { passive: true });
    addEventListener('resize', queue);
    spy();
  }

  function tick() { status(); slots(); today(); }
  syncMode();
  tick();
  setInterval(tick, 60e3);
})();
