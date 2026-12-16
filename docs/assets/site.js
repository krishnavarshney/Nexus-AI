(() => {
  'use strict';

  const root = document.documentElement;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const theme = () => root.getAttribute('data-theme') === 'light' ? 'light' : 'dark';

  /* ---------- Videos: theme-aware sources, lazy loading, play only when visible ---------- */
  const videos = $$('video.tv');
  const srcFor = (v) => `${v.dataset.base}-${theme()}.mp4`;
  const posterFor = (v) => `${v.dataset.base}-${theme()}.jpg`;

  function applyPoster(v) {
    v.poster = posterFor(v);
    const holder = v.parentElement;
    if (holder) holder.style.backgroundImage = `url("${posterFor(v)}")`;
  }

  function loadVideo(v) {
    const want = srcFor(v);
    if (v.dataset.loaded === want) return;
    const t = v.dataset.loaded ? v.currentTime : 0;
    const wasPlaying = !v.paused;
    v.dataset.loaded = want;
    v.src = want;
    if (t) v.addEventListener('loadedmetadata', () => { try { v.currentTime = t; } catch (e) {} }, { once: true });
    if (wasPlaying) tryPlay(v);
  }

  function tryPlay(v) {
    if (reduceMotion) return;
    v.muted = true;
    const p = v.play();
    if (p && p.catch) p.catch(() => {});
  }

  videos.forEach((v) => { v.muted = true; v.defaultMuted = true; applyPoster(v); });

  const visible = new Set();
  const nearIO = new IntersectionObserver((entries) => {
    entries.forEach((e) => { if (e.isIntersecting) loadVideo(e.target); });
  }, { rootMargin: '600px 0px' });

  const playIO = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      const v = e.target;
      if (e.isIntersecting) { visible.add(v); syncPlayback(v); }
      else { visible.delete(v); v.pause(); }
    });
  }, { threshold: 0.12 });

  // Stage videos are driven by the active chapter, so observe the stage itself.
  const stageVideos = $$('.stage-video');
  const otherVideos = videos.filter((v) => !v.classList.contains('stage-video'));
  otherVideos.forEach((v) => { nearIO.observe(v); playIO.observe(v); });

  function syncPlayback(v) {
    if (!visible.has(v)) return;
    loadVideo(v);
    tryPlay(v);
  }

  /* ---------- Theme toggle ---------- */
  const toggle = $('#themeToggle');
  function setTheme(t) {
    root.setAttribute('data-theme', t);
    try { localStorage.setItem('nexus-site-theme', t); } catch (e) {}
    toggle.setAttribute('aria-label', t === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
    videos.forEach((v) => {
      applyPoster(v);
      if (v.dataset.loaded) loadVideo(v);
    });
    const lb = $('#lbVideo');
    if (!$('#lightbox').hidden && lb.dataset.base) {
      const t0 = lb.currentTime;
      lb.src = `${lb.dataset.base}-${t}.mp4`;
      lb.addEventListener('loadedmetadata', () => { lb.currentTime = t0; lb.play().catch(() => {}); }, { once: true });
    }
  }
  toggle.setAttribute('aria-label', theme() === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
  toggle.addEventListener('click', () => {
    const next = theme() === 'dark' ? 'light' : 'dark';
    if (document.startViewTransition && !reduceMotion) document.startViewTransition(() => setTheme(next));
    else setTheme(next);
  });
  // Follow the OS setting until the visitor picks one.
  matchMedia('(prefers-color-scheme: light)').addEventListener('change', (e) => {
    let saved = null;
    try { saved = localStorage.getItem('nexus-site-theme'); } catch (err) {}
    if (!saved) {
      root.setAttribute('data-theme', e.matches ? 'light' : 'dark');
      videos.forEach((v) => { applyPoster(v); if (v.dataset.loaded) loadVideo(v); });
    }
  });

  /* ---------- Headline word reveal ---------- */
  const headline = $('[data-split]');
  if (headline) {
    let i = 0;
    const split = (node) => {
      [...node.childNodes].forEach((child) => {
        if (child.nodeType === 3) {
          const frag = document.createDocumentFragment();
          child.textContent.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
            const s = document.createElement('span');
            s.className = 'w';
            s.style.setProperty('--i', i++);
            s.textContent = part;
            frag.appendChild(s);
          });
          node.replaceChild(frag, child);
        } else if (child.nodeType === 1) split(child);
      });
    };
    split(headline);
  }

  /* ---------- Scroll reveals ---------- */
  const revealIO = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add('in'); revealIO.unobserve(e.target); }
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
  $$('.reveal').forEach((el) => revealIO.observe(el));

  /* ---------- Nav state ---------- */
  const nav = $('.nav');
  const navLinks = $$('.nav-links a');
  const sections = navLinks.map((a) => $(a.getAttribute('href'))).filter(Boolean);

  /* ---------- Hero tilt flattens as you scroll ---------- */
  const tilt = $('#heroTilt');
  let ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      nav.classList.toggle('scrolled', scrollY > 8);
      if (tilt && !reduceMotion) {
        const r = tilt.getBoundingClientRect();
        const vh = innerHeight;
        // 1 when the frame's top is near the bottom of the viewport, 0 once it reaches ~25% from the top.
        const p = Math.min(1, Math.max(0, (r.top - vh * 0.12) / (vh * 0.55)));
        tilt.style.setProperty('--tilt', p.toFixed(3));
      }
      const mid = innerHeight * 0.35;
      let current = null;
      sections.forEach((s) => { const r = s.getBoundingClientRect(); if (r.top < mid && r.bottom > mid) current = s; });
      navLinks.forEach((a) => a.classList.toggle('is-current', current && a.getAttribute('href') === '#' + current.id));
    });
  }
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  onScroll();

  /* ---------- Story: sticky stage follows the active chapter ---------- */
  const chapters = $$('.chapter');
  const tabs = $$('.stage-tabs button');
  const stageUrl = $('#stageUrl');
  const progress = $('#stageProgress');
  const stage = $('.stage');
  const labels = ['Artifacts', 'Knowledge base · northwind-handbook.pdf', 'Python · Pyodide', 'Analyst mode'];
  let active = 0;
  let stageVisible = false;

  const stageIsShown = () => stage && getComputedStyle(stage).display !== 'none';

  function setStep(n) {
    active = n;
    chapters.forEach((c, i) => c.classList.toggle('is-active', i === n));
    tabs.forEach((b, i) => b.classList.toggle('is-active', i === n));
    if (stageUrl) stageUrl.textContent = labels[n];
    stageVideos.forEach((v, i) => {
      const on = i === n;
      v.classList.toggle('is-active', on);
      if (on && stageVisible && stageIsShown()) {
        loadVideo(v);
        try { v.currentTime = 0; } catch (e) {}
        tryPlay(v);
      } else v.pause();
    });
    // Warm up the next clip so the crossfade has something to show.
    const next = stageVideos[n + 1];
    if (next && stageIsShown()) loadVideo(next);
  }

  const chapterIO = new IntersectionObserver((entries) => {
    entries.forEach((e) => { if (e.isIntersecting) setStep(Number(e.target.dataset.step)); });
  }, { rootMargin: '-45% 0px -45% 0px' });
  chapters.forEach((c) => chapterIO.observe(c));

  if (stage) {
    new IntersectionObserver(([e]) => {
      stageVisible = e.isIntersecting;
      const v = stageVideos[active];
      if (stageVisible && stageIsShown()) { loadVideo(v); tryPlay(v); }
      else stageVideos.forEach((x) => x.pause());
    }, { threshold: 0.2 }).observe(stage);
  }

  tabs.forEach((b) => b.addEventListener('click', () => {
    const c = chapters[Number(b.dataset.goto)];
    const top = c.getBoundingClientRect().top + scrollY + c.offsetHeight / 2 - innerHeight / 2;
    scrollTo({ top, behavior: reduceMotion ? 'auto' : 'smooth' });
  }));

  (function tickProgress() {
    const v = stageVideos[active];
    if (v && v.duration && progress) progress.style.width = (v.currentTime / v.duration * 100).toFixed(2) + '%';
    requestAnimationFrame(tickProgress);
  })();
  setStep(0);

  /* ---------- Lightbox ---------- */
  const lb = $('#lightbox');
  const lbVideo = $('#lbVideo');
  const lbCaption = $('#lbCaption');
  let lastFocus = null;

  function openLightbox(base, caption, startAt) {
    lastFocus = document.activeElement;
    lbVideo.dataset.base = base;
    lbVideo.src = `${base}-${theme()}.mp4`;
    lbVideo.poster = `${base}-${theme()}.jpg`;
    lbCaption.textContent = caption || '';
    lb.hidden = false;
    videos.forEach((v) => v.pause());
    document.body.style.overflow = 'hidden';
    lbVideo.addEventListener('loadedmetadata', () => { if (startAt) lbVideo.currentTime = startAt; }, { once: true });
    lbVideo.play().catch(() => {});
    $('.lb-close', lb).focus();
  }
  function closeLightbox() {
    lb.hidden = true;
    lbVideo.pause();
    lbVideo.removeAttribute('src');
    lbVideo.load();
    document.body.style.overflow = '';
    if (lastFocus) lastFocus.focus();
    visible.forEach((v) => tryPlay(v));
    if (stageVisible && stageIsShown()) tryPlay(stageVideos[active]);
  }

  $$('[data-lightbox]').forEach((el) => {
    el.setAttribute('role', 'button');
    el.setAttribute('tabindex', '0');
    el.setAttribute('aria-label', 'Play full size: ' + (el.dataset.caption || 'demo video'));
    const open = () => {
      const v = $('video', el);
      openLightbox(v.dataset.base, el.dataset.caption, v.currentTime);
    };
    el.addEventListener('click', open);
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
  });

  const stageFrame = $('.stage-frame');
  if (stageFrame) {
    stageFrame.addEventListener('click', () => {
      const v = stageVideos[active];
      openLightbox(v.dataset.base, v.dataset.caption, v.currentTime);
    });
  }

  lb.addEventListener('click', (e) => { if (e.target === lb || e.target.closest('.lb-close')) closeLightbox(); });
  addEventListener('keydown', (e) => {
    if (lb.hidden) return;
    if (e.key === 'Escape') closeLightbox();
    if (e.key === 'Tab') {
      // Keep focus inside the dialog.
      const f = [$('.lb-close', lb), lbVideo];
      const i = f.indexOf(document.activeElement);
      e.preventDefault();
      f[(i + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus();
    }
  });

  /* ---------- Citation demo ---------- */
  const card = $('.answer-card');
  if (card) {
    const cites = $$('.cite', card);
    let pinned = null;
    const popFor = (btn) => $('#' + btn.getAttribute('aria-describedby'));

    function show(btn) {
      $$('.pop', card).forEach((p) => p.classList.remove('is-open'));
      cites.forEach((c) => c.classList.remove('is-open'));
      const pop = popFor(btn);
      const cr = card.getBoundingClientRect();
      const br = btn.getBoundingClientRect();
      pop.classList.add('is-open');
      btn.classList.add('is-open');
      const pw = pop.offsetWidth;
      let left = br.left - cr.left + br.width / 2 - pw / 2;
      left = Math.max(16, Math.min(left, cr.width - pw - 16));
      let top = br.bottom - cr.top + 10;
      if (br.bottom + pop.offsetHeight + 20 > innerHeight && br.top - cr.top > pop.offsetHeight + 20) {
        top = br.top - cr.top - pop.offsetHeight - 10;
      }
      pop.style.left = left + 'px';
      pop.style.top = top + 'px';
    }
    function hide() {
      if (pinned) return;
      $$('.pop', card).forEach((p) => p.classList.remove('is-open'));
      cites.forEach((c) => c.classList.remove('is-open'));
    }

    cites.forEach((btn) => {
      btn.addEventListener('mouseenter', () => show(btn));
      btn.addEventListener('mouseleave', hide);
      btn.addEventListener('focus', () => show(btn));
      btn.addEventListener('blur', () => { pinned = null; hide(); });
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (pinned === btn) { pinned = null; hide(); }
        else { pinned = btn; show(btn); }
      });
    });
    document.addEventListener('click', () => { pinned = null; hide(); });
    addEventListener('keydown', (e) => { if (e.key === 'Escape') { pinned = null; hide(); } });

    const tt = $('.trace-toggle', card);
    tt.addEventListener('click', () => {
      const open = tt.getAttribute('aria-expanded') === 'true';
      tt.setAttribute('aria-expanded', String(!open));
      $('#tracePanel').hidden = open;
    });
  }

  /* ---------- Copy commands ---------- */
  const copyBtn = $('#copyBtn');
  if (copyBtn) {
    const commands = [
      'git clone https://github.com/krishnavarshney/Nexus-AI.git',
      'cd Nexus-AI',
      'npm install',
      'cp .env.example .env',
      'npm run dev',
    ].join('\n');
    copyBtn.addEventListener('click', async () => {
      let ok = false;
      try { await navigator.clipboard.writeText(commands); ok = true; } catch (e) {
        const ta = document.createElement('textarea');
        ta.value = commands; document.body.appendChild(ta); ta.select();
        try { ok = document.execCommand('copy'); } catch (err) {}
        ta.remove();
      }
      const label = $('span', copyBtn);
      label.textContent = ok ? 'Copied' : 'Copy failed';
      copyBtn.classList.toggle('done', ok);
      setTimeout(() => { label.textContent = 'Copy'; copyBtn.classList.remove('done'); }, 1800);
    });
  }

  /* ---------- Count-up stats ---------- */
  const countIO = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      countIO.unobserve(e.target);
      const el = e.target;
      const end = Number(el.dataset.count);
      if (reduceMotion || end === 0) { el.textContent = String(end); return; }
      const t0 = performance.now();
      const dur = 1200;
      const step = (now) => {
        const k = Math.min(1, (now - t0) / dur);
        el.textContent = String(Math.round(end * (1 - Math.pow(1 - k, 3))));
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }, { threshold: 0.6 });
  $$('[data-count]').forEach((el) => countIO.observe(el));

  /* ---------- Card spotlight ---------- */
  $$('[data-spot]').forEach((c) => {
    c.addEventListener('pointermove', (e) => {
      const r = c.getBoundingClientRect();
      c.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      c.style.setProperty('--my', (e.clientY - r.top) + 'px');
    });
  });
})();
