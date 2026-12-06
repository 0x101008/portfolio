/* 交互：预加载、纸撕跳转、面板、成就、纸卡微倾。零依赖。 */
(function () {
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var pre = document.getElementById('preloader');
  var pctEl = document.getElementById('pct');
  var app = document.getElementById('app');
  var popup = document.getElementById('popup');
  var popupText = document.getElementById('popupText');
  var unlocked = {};
  try { unlocked = JSON.parse(localStorage.getItem('sketch.ach') || '{}') || {}; } catch (e) { unlocked = {}; }

  /* ---------- 预加载 ---------- */
  var done = false, t0 = performance.now(), pct = 0;
  function finish() {
    if (done) return; done = true;
    pctEl.textContent = '100%';
    setTimeout(function () {
      pre.classList.add('done');
      app.classList.add('ready');
      document.querySelectorAll('[data-reveal]').forEach(reveal);
      setTimeout(function () { pre.style.display = 'none'; }, 1200);
      unlock('open');
    }, reduce ? 60 : 220);
  }
  function tick() {
    if (done) return;
    var ms = performance.now() - t0;
    pct = Math.max(pct, Math.min(96, 100 * (1 - Math.pow(0.015, ms / 1000))));
    pctEl.textContent = Math.round(pct) + '%';
    if (ms > 2400) return finish();
    requestAnimationFrame(tick);
  }
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve())
    .then(function () { setTimeout(finish, reduce ? 0 : 240); });
  requestAnimationFrame(tick);
  setTimeout(finish, 2800);

  /* ---------- 入场 ---------- */
  function reveal(el) {
    if (!el || el.classList.contains('in')) return;
    el.classList.add('in');
  }
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
  document.querySelectorAll('[data-reveal]').forEach(function (el, i) {
    el.style.transitionDelay = Math.min(i % 6, 5) * 50 + 'ms';
    io.observe(el);
  });

  /* ---------- 成就 ---------- */
  var labels = {
    open: '翻开速写本', work: '看到作品', map: '拿到地图', faq: '问了个好问题', deep: '读到底'
  };
  function refreshAchievements() {
    var n = 0;
    document.querySelectorAll('.achievement-item').forEach(function (it) {
      var key = it.getAttribute('data-ach');
      var has = !!unlocked[key];
      it.classList.toggle('locked', !has);
      if (has) n++;
    });
    var c = document.getElementById('achCount');
    if (c) c.textContent = n;
  }
  function unlock(key) {
    if (unlocked[key]) return;
    unlocked[key] = 1;
    try { localStorage.setItem('sketch.ach', JSON.stringify(unlocked)); } catch (e) {}
    refreshAchievements();
    if (popup) {
      popupText.textContent = labels[key] || key;
      popup.classList.add('show');
      clearTimeout(popup._t);
      popup._t = setTimeout(function () { popup.classList.remove('show'); }, 3400);
      if (window.SFX) window.SFX.rustle(0.5);
    }
  }
  refreshAchievements();

  /* ---------- 撕纸跳转 ---------- */
  function goTo(hash) {
    var target = document.querySelector(hash);
    if (!target) return;
    var jump = function () {
      var y = target.getBoundingClientRect().top + scrollY - 30;
      window.scrollTo(0, y);
      history.replaceState(null, '', hash);
    };
    if (window.SFX) window.SFX.rustle(1);
    if (window.__TEAR && !reduce) { if (!window.__TEAR.sweep(jump)) jump(); }
    else jump();
  }
  document.querySelectorAll('[data-goto]').forEach(function (b) {
    b.addEventListener('click', function (ev) {
      ev.preventDefault();
      goTo(b.getAttribute('data-goto'));
      closePanels();
    });
  });

  /* ---------- 面板 ---------- */
  var overlay = document.getElementById('overlay');
  function closePanels() {
    document.querySelectorAll('.map-panel,.achievements-panel,.audio-panel').forEach(function (p) {
      p.classList.remove('open'); p.setAttribute('aria-hidden', 'true');
    });
    overlay.classList.remove('on');
  }
  document.querySelectorAll('[data-panel]').forEach(function (b) {
    b.addEventListener('click', function () {
      var id = 'panel-' + b.getAttribute('data-panel');
      var p = document.getElementById(id);
      if (!p) return;
      var open = p.classList.contains('open');
      closePanels();
      if (!open) {
        p.classList.add('open'); p.setAttribute('aria-hidden', 'false'); overlay.classList.add('on');
        if (window.SFX) window.SFX.rustle(0.8);
        if (b.getAttribute('data-panel') === 'map') unlock('map');
      }
    });
  });
  document.querySelectorAll('[data-close]').forEach(function (b) { b.addEventListener('click', closePanels); });
  overlay.addEventListener('click', closePanels);
  addEventListener('keydown', function (e) { if (e.key === 'Escape') closePanels(); });

  document.querySelectorAll('.map-hover-zone').forEach(function (z) {
    z.addEventListener('mouseenter', function () { if (window.SFX) window.SFX.rustle(0.25); });
  });

  /* ---------- 声音面板 ---------- */
  function bindSlider(id, cb) {
    var el = document.getElementById(id);
    if (!el) return;
    var out = document.getElementById(id + '-val');
    function upd() { if (out) out.textContent = el.value + '%'; cb(el.value / 100); }
    el.addEventListener('input', upd); upd();
  }
  bindSlider('vol-amb', function (v) { if (window.SFX) window.SFX.setAmb(v); });
  bindSlider('vol-sfx', function (v) {
    if (window.SFX) { window.SFX.setSfx(v); if (v > 0) window.SFX.rustle(0.4); }
  });

  /* ---------- 纸卡微倾 ---------- */
  var fine = matchMedia('(hover:hover) and (pointer:fine)').matches && !reduce;
  document.querySelectorAll('.paper.sr,.card').forEach(function (el, i) {
    var rot = ((i % 3) - 1) * 0.4 + (Math.random() * 0.5 - 0.25);
    el.style.setProperty('--rot', rot.toFixed(2) + 'deg');
    if (!fine) return;
    el.addEventListener('pointermove', function (ev) {
      var r = el.getBoundingClientRect();
      var dx = (ev.clientX - r.left) / r.width - 0.5, dy = (ev.clientY - r.top) / r.height - 0.5;
      el.style.transform = 'translateY(-3px) rotate(' + rot + 'deg) perspective(800px) rotateX(' + (-dy * 3).toFixed(2) + 'deg) rotateY(' + (dx * 3.4).toFixed(2) + 'deg)';
    });
    el.addEventListener('pointerleave', function () { el.style.transform = ''; });
  });

  /* ---------- 滚动触发成就 ---------- */
  var workSeen = false, deepSeen = false;
  addEventListener('scroll', function () {
    if (!workSeen && scrollY > document.getElementById('work').offsetTop - innerHeight * 0.7) {
      workSeen = true; unlock('work');
    }
    if (!deepSeen && scrollY + innerHeight > document.body.scrollHeight - 120) {
      deepSeen = true; unlock('deep');
    }
  }, { passive: true });

  document.querySelectorAll('.faq dt').forEach(function (dt) {
    dt.addEventListener('click', function () { unlock('faq'); if (window.SFX) window.SFX.rustle(0.5); });
  });
  document.querySelectorAll('.card').forEach(function (c) {
    c.addEventListener('click', function () { if (window.SFX) window.SFX.rustle(0.9); });
  });
})();
