/* 交互：预加载、入场、导航撕纸跳转、纸卡微倾、成就弹出。零依赖。 */
(function () {
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var pre = document.getElementById('preloader');
  var pctEl = document.getElementById('pct');
  var app = document.getElementById('app');

  /* ---------- 预加载：字体就绪 + 短促的补足，最多 1.6s ---------- */
  var done = false, pct = 0, t0 = performance.now();
  function finish() {
    if (done) return; done = true;
    pctEl.textContent = '100%';
    setTimeout(function () {
      pre.classList.add('done');
      app.classList.add('ready');
      document.body.classList.add('loaded');
      setTimeout(function () { pre.style.display = 'none'; }, 1200);
      document.querySelectorAll('[data-reveal]').forEach(function (el) { reveal(el); });
    }, reduce ? 60 : 240);
  }
  function tick() {
    if (done) return;
    var ms = performance.now() - t0;
    var target = Math.min(96, 100 * (1 - Math.pow(0.012, ms / 1000)));
    pct = Math.max(pct, target);
    pctEl.textContent = Math.round(pct) + '%';
    if (ms > 2200) return finish();
    requestAnimationFrame(tick);
  }
  var fontsReady = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
  fontsReady.then(function () { setTimeout(finish, reduce ? 0 : 260); });
  requestAnimationFrame(tick);
  setTimeout(finish, 2600); /* 兜底：字体卡住也不白屏 */

  /* ---------- 入场 ---------- */
  function reveal(el) {
    if (el.classList.contains('in')) return;
    var r = el.getBoundingClientRect();
    if (r.top < innerHeight * 0.92) el.classList.add('in');
  }
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.06 });
  document.querySelectorAll('[data-reveal]').forEach(function (el, i) {
    el.style.transitionDelay = Math.min(i % 6, 5) * 55 + 'ms';
    io.observe(el);
  });

  /* ---------- 导航：撕纸转场 ---------- */
  var navs = [].slice.call(document.querySelectorAll('.nav-btn'));
  var ids = navs.map(function (a) { return a.getAttribute('href').slice(1); });
  function setActive(id) {
    navs.forEach(function (a) {
      a.classList.toggle('on', a.getAttribute('href') === '#' + id);
    });
  }
  navs.forEach(function (a) {
    a.addEventListener('click', function (ev) {
      var id = a.getAttribute('href').slice(1);
      var target = document.getElementById(id);
      if (!target) return;
      ev.preventDefault();
      var go = function () {
        var y = target.getBoundingClientRect().top + scrollY - 56;
        window.scrollTo(0, y);
        setActive(id);
        history.replaceState(null, '', '#' + id);
      };
      if (window.__TEAR && !reduce) {
        if (!window.__TEAR.sweep(go)) go();
      } else go();
    });
  });
  var spy = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) setActive(e.target.id); });
  }, { rootMargin: '-45% 0px -50% 0px' });
  ids.forEach(function (id) { var el = document.getElementById(id); if (el) spy.observe(el); });

  /* ---------- 纸卡微倾（只在有指针的设备上） ---------- */
  if (matchMedia('(hover:hover) and (pointer:fine)').matches && !reduce) {
    document.querySelectorAll('.card,.paper').forEach(function (el) {
      var rot = (Math.random() * 1.6 - 0.8).toFixed(2);
      el.style.setProperty('--rot', rot + 'deg');
      el.addEventListener('pointermove', function (ev) {
        var r = el.getBoundingClientRect();
        var dx = (ev.clientX - r.left) / r.width - 0.5;
        var dy = (ev.clientY - r.top) / r.height - 0.5;
        el.style.transform = 'translateY(-4px) rotate(' + (rot * 1 + dx * 1.6) + 'deg) perspective(700px) rotateX(' + (-dy * 3.2) + 'deg) rotateY(' + (dx * 3.6) + 'deg)';
      });
      el.addEventListener('pointerleave', function () { el.style.transform = ''; });
    });
  } else {
    document.querySelectorAll('.card,.paper').forEach(function (el) {
      el.style.setProperty('--rot', (Math.random() * 1.2 - 0.6).toFixed(2) + 'deg');
    });
  }

  /* ---------- 成就弹出 ---------- */
  var toast = document.getElementById('toast');
  var toastText = document.getElementById('toastText');
  var shown = {};
  function pop(text, key) {
    if (shown[key]) return; shown[key] = 1;
    toastText.textContent = text;
    toast.classList.add('show');
    setTimeout(function () { toast.classList.remove('show'); }, 3600);
  }
  setTimeout(function () { pop('有人翻开了这本速写本', 'open'); }, reduce ? 400 : 1800);
  var reached = false;
  addEventListener('scroll', function () {
    if (reached) return;
    if (scrollY > 1200) { reached = true; pop('读到「作品」了', 'work'); }
  }, { passive: true });
  document.querySelectorAll('.card').forEach(function (c) {
    c.addEventListener('click', function () { pop('出去了，记得回来', 'out'); });
  });
  document.querySelectorAll('.faq dt').forEach(function (dt, i) {
    dt.addEventListener('click', function () { pop('问了个好问题', 'faq' + i); });
  });

  /* ---------- 滚动到顶时高亮第一个 ---------- */
  addEventListener('scroll', function () {
    if (scrollY < innerHeight * 0.6) setActive('');
  }, { passive: true });
})();
