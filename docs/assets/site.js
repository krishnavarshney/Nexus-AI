(() => {
  'use strict';

  const root = document.documentElement;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeInOut = (t) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  const reducedMQ = matchMedia('(prefers-reduced-motion: reduce)');
  const wideMQ = matchMedia('(min-width: 1021px) and (min-height: 600px)');
  const reduced = () => reducedMQ.matches;
  const sceneOn = () => wideMQ.matches && !reduced();
  const theme = () => (root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light');

  /* ---------- Recordings: theme-aware, lazy, playing only when seen ---------- */
  const videos = $$('video.tv');
  const stageVideos = $$('.stage__v');
  const srcOf = (v) => `${v.dataset.base}-${theme()}.mp4`;
  const posterOf = (v) => `${v.dataset.base}-${theme()}.jpg`;

  function dress(v) {
    v.poster = posterOf(v);
    const frame = v.closest('.window');
    if (frame && !frame.classList.contains('stage')) frame.style.backgroundImage = `url("${posterOf(v)}")`;
  }
  function load(v) {
    const want = srcOf(v);
    if (v.dataset.src === want) return;
    const t = v.dataset.src ? v.currentTime : 0;
    const playing = !v.paused;
    v.dataset.src = want;
    v.src = want;
    if (t) v.addEventListener('loadedmetadata', () => { try { v.currentTime = t; } catch (e) {} }, { once: true });
    if (playing) play(v);
  }
  function play(v) {
    if (reduced()) return;
    v.muted = true;
    const p = v.play();
    if (p && p.catch) p.catch(() => {});
  }
  videos.forEach((v) => { v.muted = true; v.defaultMuted = true; dress(v); });

  const seen = new Set();
  const nearIO = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) load(e.target); }), { rootMargin: '700px 0px' });
  const playIO = new IntersectionObserver((es) => es.forEach((e) => {
    const v = e.target;
    if (e.isIntersecting) { seen.add(v); load(v); play(v); } else { seen.delete(v); v.pause(); }
  }), { threshold: 0.12 });
  videos.filter((v) => !stageVideos.includes(v)).forEach((v) => { nearIO.observe(v); playIO.observe(v); });

  /* ---------- Theme: the new edition spreads from the toggle ---------- */
  const toggle = $('#themeToggle');
  const label = () => toggle.setAttribute('aria-label', theme() === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
  function applyTheme(t, save) {
    root.setAttribute('data-theme', t);
    if (save) { try { localStorage.setItem('nexus-site-theme', t); } catch (e) {} }
    label();
    videos.forEach((v) => { dress(v); if (v.dataset.src) load(v); });
    const vv = $('#viewerVideo');
    if ($('#viewer').open && vv.dataset.base) {
      const t0 = vv.currentTime;
      vv.src = `${vv.dataset.base}-${t}.mp4`;
      vv.addEventListener('loadedmetadata', () => { vv.currentTime = t0; vv.play().catch(() => {}); }, { once: true });
    }
  }
  label();
  toggle.addEventListener('click', () => {
    const next = theme() === 'dark' ? 'light' : 'dark';
    if (!document.startViewTransition || reduced()) { applyTheme(next, true); return; }
    const r = toggle.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    root.style.setProperty('--vx', x + 'px');
    root.style.setProperty('--vy', y + 'px');
    root.style.setProperty('--vr', Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 'px');
    document.startViewTransition(() => applyTheme(next, true));
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
    let saved = null;
    try { saved = localStorage.getItem('nexus-site-theme'); } catch (err) {}
    if (!saved) applyTheme(e.matches ? 'dark' : 'light', false);
  });

  /* ---------- Layout state ---------- */
  const nav = $('#nav');
  const hero = $('.hero');
  const copy = $('.hero__copy');
  const win = $('#heroWindow');
  const track = $('#tourTrack');
  const chapters = $$('.chapter');
  const bars = $$('.chapter__bar span');
  const statement = $('[data-ink]');
  const navLinks = $$('.nav__links a');
  const targets = navLinks.map((a) => $(a.getAttribute('href')));

  let m = { vw: innerWidth, vh: innerHeight };
  let scene = false;

  function measure() {
    scene = sceneOn();
    root.classList.toggle('scene', scene);
    const vw = innerWidth, vh = innerHeight;
    m = { vw, vh };
    if (scene) {
      copy.style.transform = '';
      copy.style.opacity = '';
      const cs = getComputedStyle(copy);
      const rect = copy.getBoundingClientRect();
      const padL = parseFloat(cs.paddingLeft), padR = parseFloat(cs.paddingRight);
      const stageTop = hero.offsetTop;
      const w1 = Math.min(vw, vh * 1.6);
      // Where the window sits at rest: under the copy, on the content edges (stage coordinates).
      const copyBottom = rect.bottom - $('.hero__stage').getBoundingClientRect().top;
      m.x0 = rect.left + padL;
      m.w0 = rect.width - padL - padR;
      m.y0 = copyBottom + Math.max(36, vh * 0.06);
      m.w1 = w1; m.h1 = w1 / 1.6;
      m.x1 = (vw - w1) / 2; m.y1 = (vh - m.h1) / 2;
      m.heroTop = stageTop; m.heroLen = hero.offsetHeight - vh;
      win.style.width = m.w1 + 'px';
      win.style.height = m.h1 + 'px';
      m.trackTop = track.getBoundingClientRect().top + scrollY;
      m.trackLen = track.offsetHeight - vh;
    } else {
      win.style.cssText = '';
      copy.style.cssText = '';
    }
    if (statement) {
      const r = statement.getBoundingClientRect();
      m.inkTop = r.top + scrollY; m.inkH = r.height;
    }
    frame(true);
  }

  /* ---------- The scene: the window grows to fill the screen ---------- */
  function heroFrame() {
    if (!scene) return;
    const raw = clamp((scrollY - m.heroTop) / m.heroLen);
    const g = easeInOut(clamp(raw / 0.72));
    const s = lerp(m.w0 / m.w1, 1, g);
    const x = lerp(m.x0, m.x1, g);
    const y = lerp(m.y0, m.y1, g);
    win.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${s.toFixed(4)})`;
    win.style.setProperty('--wr', (lerp(14, 0, g) / s).toFixed(2) + 'px');
    copy.style.transform = `translate3d(0, ${(-g * 160).toFixed(1)}px, 0)`;
    copy.style.opacity = clamp(1 - g * 1.6).toFixed(3);
    copy.style.pointerEvents = g > .4 ? 'none' : '';
  }

  /* ---------- Tour: pinned chapters, one frame ---------- */
  let step = -1;
  let tourLive = false;

  function setStep(n) {
    if (n === step) return;
    const dir = n > step ? 1 : -1;
    const old = stageVideos[step];
    step = n;
    chapters.forEach((c, i) => c.classList.toggle('is-active', i === n));
    bars.forEach((b, i) => { b.style.transform = i < n ? 'scaleX(1)' : 'scaleX(0)'; });
    if (!scene) return;
    const v = stageVideos[n];
    stageVideos.forEach((x) => { if (x !== v && x !== old) { x.classList.remove('is-on', 'is-under', 'is-moving'); x.pause(); } });
    if (old && old !== v) { old.classList.remove('is-on', 'is-moving'); old.classList.add('is-under'); }
    load(v);
    const at = Number(v.dataset.start || 0);
    const seek = () => { try { v.currentTime = at; } catch (e) {} };
    if (v.readyState >= 1) seek(); else v.addEventListener('loadedmetadata', seek, { once: true });
    if (old && !reduced()) {
      v.classList.remove('is-moving', 'is-under');
      v.style.transition = 'none';
      v.style.clipPath = dir > 0 ? 'inset(100% 0 0 0)' : 'inset(0 0 100% 0)';
      v.style.transform = 'scale(1.06)';
      v.classList.add('is-on');
      void v.offsetWidth;
      v.style.transition = '';
      v.classList.add('is-moving');
      v.style.clipPath = '';
      v.style.transform = '';
      setTimeout(() => { if (old !== stageVideos[step]) { old.pause(); old.classList.remove('is-under'); } }, 950);
    } else {
      v.classList.add('is-on');
      if (old && old !== v) old.pause();
    }
    if (tourLive) play(v);
    const next = stageVideos[n + 1];
    if (next) load(next);
  }

  function tourFrame() {
    if (!scene) return;
    const t = clamp((scrollY - m.trackTop) / m.trackLen);
    const live = scrollY + m.vh > m.trackTop && scrollY < m.trackTop + m.trackLen + m.vh;
    if (live !== tourLive) {
      tourLive = live;
      const v = stageVideos[step];
      if (v) { if (live) { load(v); play(v); } else v.pause(); }
    }
    setStep(Math.min(3, Math.floor(t * 4)));
  }

  (function bar() {
    if (scene && step >= 0) {
      const v = stageVideos[step];
      if (v && v.duration) bars[step].style.transform = `scaleX(${(v.currentTime / v.duration).toFixed(4)})`;
    }
    requestAnimationFrame(bar);
  })();

  $$('[data-goto]').forEach((b) => b.addEventListener('click', () => {
    if (!scene) return;
    const n = Number(b.dataset.goto);
    scrollTo({ top: m.trackTop + ((n + 0.5) / 4) * m.trackLen, behavior: reduced() ? 'auto' : 'smooth' });
  }));

  /* ---------- Statement: words ink in as it passes ---------- */
  let words = [];
  if (statement) {
    [...statement.childNodes].forEach((c) => {
      if (c.nodeType !== 3) return;
      const frag = document.createDocumentFragment();
      c.textContent.split(/(\s+)/).forEach((part) => {
        if (!part) return;
        if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
        const s = document.createElement('span');
        s.className = 'w';
        s.textContent = part;
        frag.appendChild(s);
      });
      statement.replaceChild(frag, c);
    });
    words = $$('.w', statement);
    if (!reduced()) root.classList.add('ink-ready');
  }
  function inkFrame() {
    if (!words.length) return;
    if (reduced()) { root.classList.remove('ink-ready'); return; }
    const p = clamp((scrollY + m.vh * 0.8 - m.inkTop) / (m.inkH + m.vh * 0.35));
    const lit = Math.round(p * words.length);
    words.forEach((w, i) => w.classList.toggle('on', i < lit));
  }

  /* ---------- Nav: solid past the top, out of the way while you read down ---------- */
  let lastY = scrollY;
  function navFrame() {
    const y = scrollY;
    nav.classList.toggle('is-solid', y > 8);
    if (y > lastY + 4 && y > 240) nav.classList.add('is-hidden');
    else if (y < lastY - 4 || y < 240) nav.classList.remove('is-hidden');
    lastY = y;
    const mid = m.vh * 0.4;
    let cur = -1;
    targets.forEach((t, i) => { if (!t) return; const r = t.getBoundingClientRect(); if (r.top < mid && r.bottom > mid) cur = i; });
    navLinks.forEach((a, i) => a.classList.toggle('is-current', i === cur));
  }
  nav.addEventListener('focusin', () => nav.classList.remove('is-hidden'));

  let ticking = false;
  function frame(force) {
    if (ticking && !force) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      heroFrame();
      tourFrame();
      inkFrame();
      navFrame();
    });
  }
  addEventListener('scroll', () => frame(), { passive: true });
  let rt;
  addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(measure, 120); });
  reducedMQ.addEventListener('change', measure);
  wideMQ.addEventListener('change', measure);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
  addEventListener('load', measure);
  measure();
  setStep(0);

  /* ---------- Viewer ---------- */
  const viewer = $('#viewer');
  const vv = $('#viewerVideo');
  const vcap = $('#viewerCaption');
  function openViewer(base, caption, at) {
    vv.dataset.base = base;
    vv.src = `${base}-${theme()}.mp4`;
    vv.poster = `${base}-${theme()}.jpg`;
    vcap.textContent = caption || '';
    videos.forEach((v) => v.pause());
    viewer.showModal();
    vv.addEventListener('loadedmetadata', () => { if (at) vv.currentTime = at; }, { once: true });
    vv.play().catch(() => {});
  }
  viewer.addEventListener('close', () => {
    vv.pause();
    vv.removeAttribute('src');
    vv.load();
    seen.forEach((v) => play(v));
    if (scene && tourLive && stageVideos[step]) play(stageVideos[step]);
  });
  viewer.addEventListener('click', (e) => { if (e.target === viewer || e.target.closest('.viewer__close')) viewer.close(); });
  $$('[data-play]').forEach((b) => b.addEventListener('click', () => {
    const v = $('video', b);
    openViewer(v.dataset.base, b.dataset.caption, v.currentTime);
  }));
  $('#stage').addEventListener('click', () => {
    const v = stageVideos[step];
    openViewer(v.dataset.base, v.dataset.caption, v.currentTime);
  });

  /* ---------- Citations: a mark lights its passage on the page ---------- */
  const answer = $('.answer');
  if (answer) {
    const marks = $$('.m', answer);
    const passages = $$('.sheet mark');
    const pages = $$('.sheet__page');
    let pinned = null;
    function show(p) {
      marks.forEach((b) => b.classList.toggle('is-on', b.dataset.p === p));
      passages.forEach((el) => el.classList.toggle('is-on', el.dataset.p === p));
      const host = $(`.sheet mark[data-p="${p}"]`).closest('.sheet__page');
      pages.forEach((pg) => pg.classList.toggle('is-on', pg === host));
    }
    const rest = () => show(pinned || '1');
    marks.forEach((b) => {
      b.addEventListener('mouseenter', () => show(b.dataset.p));
      b.addEventListener('focus', () => show(b.dataset.p));
      b.addEventListener('mouseleave', rest);
      b.addEventListener('blur', rest);
      b.addEventListener('click', () => { pinned = b.dataset.p; show(pinned); });
    });
    show('1');

    const trail = $('.trail', answer);
    trail.addEventListener('click', () => {
      const open = trail.getAttribute('aria-expanded') === 'true';
      trail.setAttribute('aria-expanded', String(!open));
      $('#trail').hidden = open;
    });
  }

  /* ---------- Copy the commands ---------- */
  const copyBtn = $('#copyBtn');
  if (copyBtn) {
    const text = [
      'git clone https://github.com/krishnavarshney/Nexus-AI.git',
      'cd Nexus-AI && npm install',
      'cp .env.example .env',
      'npm run dev',
    ].join('\n');
    copyBtn.addEventListener('click', async () => {
      let ok = false;
      try { await navigator.clipboard.writeText(text); ok = true; } catch (e) {
        const ta = document.createElement('textarea');
        ta.value = text; document.body.appendChild(ta); ta.select();
        try { ok = document.execCommand('copy'); } catch (err) {}
        ta.remove();
      }
      const l = $('span', copyBtn);
      l.textContent = ok ? 'Copied' : 'Select and copy';
      copyBtn.classList.toggle('done', ok);
      setTimeout(() => { l.textContent = 'Copy commands'; copyBtn.classList.remove('done'); }, 1800);
    });
  }
})();
