/*
 * Garv Chawla — portfolio interactions
 * The project book is the one expressive gesture: scroll maps to a physical
 * page turn. Everything else is small, interruptible, and skipped entirely
 * under prefers-reduced-motion.
 */

(function () {
  'use strict';

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  let lenis = null;

  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  /* ---------- Springs ----------
   * Apple's designer-facing parameters: `response` (seconds, not a duration)
   * and `dampingRatio` (1 = critically damped, no overshoot). A spring keeps
   * its live value + velocity when the target changes, so every motion built
   * on it can be interrupted and redirected mid-flight without a jump.
   */
  function createSpring(response, dampingRatio) {
    const stiffness = Math.pow((2 * Math.PI) / response, 2);
    const damping = (4 * Math.PI * dampingRatio) / response;
    return {
      value: 0,
      velocity: 0,
      target: 0,
      step(dt) {
        const force = -stiffness * (this.value - this.target) - damping * this.velocity;
        this.velocity += force * dt;
        this.value += this.velocity * dt;
        if (Math.abs(this.value - this.target) < 0.001 && Math.abs(this.velocity) < 0.01) {
          this.value = this.target;
          this.velocity = 0;
        }
      },
      get settled() { return this.value === this.target && this.velocity === 0; },
    };
  }

  // Runs rAF only while at least one spring is still moving.
  function springDriver(springs, render) {
    let frame = null;
    let last = 0;
    function tick(now) {
      const dt = clamp((now - last) / 1000, 0, 1 / 30);
      last = now;
      springs.forEach((spring) => spring.step(dt));
      render();
      frame = springs.every((spring) => spring.settled) ? null : requestAnimationFrame(tick);
    }
    return function kick() {
      if (frame !== null) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    };
  }

  /* ---------- Navigation ---------- */
  const nav = document.getElementById('nav');
  const navToggle = document.getElementById('nav-toggle');
  const navLinks = document.getElementById('nav-links');

  function closeMenu() {
    if (!navToggle || !navLinks) return;
    navToggle.classList.remove('open');
    navToggle.setAttribute('aria-expanded', 'false');
    navToggle.setAttribute('aria-label', 'Open menu');
    navLinks.classList.remove('open');
  }

  navToggle?.addEventListener('click', function () {
    const isOpen = navLinks.classList.toggle('open');
    navToggle.classList.toggle('open', isOpen);
    navToggle.setAttribute('aria-expanded', String(isOpen));
    navToggle.setAttribute('aria-label', isOpen ? 'Close menu' : 'Open menu');
  });

  navLinks?.querySelectorAll('a').forEach((link) => link.addEventListener('click', closeMenu));

  /* Wayfinding: a dot slides under the link for the section you're reading. */
  const sectionLinks = navLinks ? Array.from(navLinks.querySelectorAll('a[href^="#"]:not(.nav-hello)')) : [];
  const navDot = document.createElement('span');
  navDot.className = 'nav-dot';
  navDot.setAttribute('aria-hidden', 'true');
  navLinks?.appendChild(navDot);
  let activeLink = null;

  function setActiveLink(link) {
    const wasHidden = activeLink === null;
    activeLink = link;
    sectionLinks.forEach((a) => {
      a.classList.toggle('is-active', a === link);
      if (a === link) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    });
    navDot.style.opacity = link ? '1' : '0';
    if (!link) return;
    // Appear in place the first time; only slide between links after that.
    if (wasHidden) navDot.style.transition = 'opacity 200ms ease';
    navDot.style.transform = 'translate(' + (link.offsetLeft + link.offsetWidth / 2 - 2) + 'px, ' + (link.offsetTop + link.offsetHeight + 5) + 'px)';
    if (wasHidden) requestAnimationFrame(() => { navDot.style.transition = ''; });
  }

  if ('IntersectionObserver' in window) {
    const linkFor = (id) => sectionLinks.find((a) => a.getAttribute('href') === '#' + id) || null;
    const sectionObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) setActiveLink(linkFor(entry.target.dataset.nav || entry.target.id));
      });
    }, { rootMargin: '-45% 0px -54% 0px' });
    document.querySelectorAll('header[id], section[id]').forEach((section) => sectionObserver.observe(section));
  }

  /* ---------- Small, rAF-batched scroll signals ---------- */
  const progressBar = document.getElementById('scroll-progress');
  let scrollFrame = null;

  function updateScrollSignals() {
    if (nav) nav.classList.toggle('scrolled', window.scrollY > 36);
    if (progressBar) {
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      const progress = maxScroll > 0 ? window.scrollY / maxScroll : 0;
      progressBar.style.transform = 'scaleX(' + progress + ')';
    }
    scrollFrame = null;
  }

  function requestScrollSignals() {
    if (scrollFrame !== null) return;
    scrollFrame = requestAnimationFrame(() => {
      updateScrollSignals();
      updateHero();
      updateScrub();
      updateCluster();
      requestBookUpdate();
    });
  }

  window.addEventListener('resize', () => {
    requestScrollSignals();
    if (activeLink) setActiveLink(activeLink);
  }, { passive: true });
  updateScrollSignals();

  if (typeof Lenis !== 'undefined') {
    lenis = new Lenis({
      anchors: { offset: -86 },
      autoRaf: false,
      lerp: 0.085,
      smoothWheel: true,
      syncTouch: false,
      respectReducedMotion: true,
    });
    lenis.on('scroll', requestScrollSignals);
    const lenisRaf = (time) => {
      lenis.raf(time);
      requestAnimationFrame(lenisRaf);
    };
    requestAnimationFrame(lenisRaf);
  } else {
    window.addEventListener('scroll', requestScrollSignals, { passive: true });
  }

  /* ---------- Headline line masks ----------
   * Each <br>-separated line rises out of its own mask when the heading's
   * reveal container enters the viewport (CSS does the motion).
   */
  document.querySelectorAll('.hero h1, .display-heading').forEach((heading) => {
    heading.innerHTML = heading.innerHTML
      .split(/<br\s*\/?>/i)
      .map((line, index) => '<span class="line" style="--i:' + index + '"><span class="line-inner">' + line.trim() + '</span></span>')
      .join('');
  });

  /* ---------- Viewport entry ---------- */
  const revealItems = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && !reduceMotion) {
    const revealObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -7% 0px' });
    revealItems.forEach((item) => revealObserver.observe(item));
  } else {
    revealItems.forEach((item) => item.classList.add('is-visible'));
  }

  /* ---------- Count-up figures (seen once, so they can take a beat) ---------- */
  const counters = document.querySelectorAll('[data-count]');
  if (counters.length && 'IntersectionObserver' in window && !reduceMotion) {
    const decimalsOf = (el) => (el.dataset.count.split('.')[1] || '').length;
    const format = (value, decimals) => value.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    const countObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        observer.unobserve(entry.target);
        const el = entry.target;
        const to = parseFloat(el.dataset.count);
        const decimals = decimalsOf(el);
        const start = performance.now();
        (function frame(now) {
          const t = clamp((now - start) / 1400, 0, 1);
          const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t); // expo ease-out
          el.textContent = format(to * eased, decimals);
          if (t < 1) requestAnimationFrame(frame);
        })(start);
      });
    }, { threshold: 0.6 });
    counters.forEach((el) => {
      el.textContent = format(0, decimalsOf(el));
      countObserver.observe(el);
    });
  }

  /* ---------- Hero parallax ---------- */
  const hero = document.querySelector('.hero');
  const heroCopy = document.querySelector('.hero-copy');
  const heroVisual = document.querySelector('.hero-visual');

  function updateHero() {
    if (!hero || !heroCopy || !heroVisual || !heroCopy.classList.contains('is-visible')) return;
    const progress = clamp(-hero.getBoundingClientRect().top / Math.max(hero.offsetHeight, 1), 0, 1);
    heroCopy.style.transform = 'translate3d(0, ' + (-progress * 28) + 'px, 0)';
    heroVisual.style.transform = 'translate3d(0, ' + (progress * 22) + 'px, 0) rotate(' + (progress * 1.2) + 'deg)';
  }

  /* ---------- Pointer-driven polish (fine pointers only) ---------- */
  if (finePointer) {
    // Spotlight: a soft light follows the cursor across dark panels.
    document.querySelectorAll('[data-spotlight]').forEach((el) => {
      el.addEventListener('pointermove', (event) => {
        const rect = el.getBoundingClientRect();
        el.style.setProperty('--mx', (event.clientX - rect.left) + 'px');
        el.style.setProperty('--my', (event.clientY - rect.top) + 'px');
      });
    });
  }

  if (finePointer && !reduceMotion) {
    // Signal board tilts toward the pointer on two independent, critically damped springs.
    const board = document.querySelector('.signal-board');
    if (board) {
      const tiltX = createSpring(0.5, 1);
      const tiltY = createSpring(0.5, 1);
      const kick = springDriver([tiltX, tiltY], () => {
        board.style.transform = 'perspective(1100px) rotateX(' + tiltX.value.toFixed(3) + 'deg) rotateY(' + tiltY.value.toFixed(3) + 'deg)';
      });
      board.addEventListener('pointermove', (event) => {
        const rect = board.getBoundingClientRect();
        tiltY.target = ((event.clientX - rect.left) / rect.width - 0.5) * 9;
        tiltX.target = (0.5 - (event.clientY - rect.top) / rect.height) * 7;
        kick();
      });
      board.addEventListener('pointerleave', () => {
        tiltX.target = 0;
        tiltY.target = 0;
        kick();
      });
    }

    // Magnetic CTA: leans toward the pointer, settles back with a slight bounce.
    // Uses the `translate` property so CSS hover/active `transform` still composes.
    document.querySelectorAll('[data-magnetic]').forEach((el) => {
      const x = createSpring(0.35, 0.7);
      const y = createSpring(0.35, 0.7);
      const kick = springDriver([x, y], () => {
        el.style.translate = x.value.toFixed(2) + 'px ' + y.value.toFixed(2) + 'px';
      });
      el.addEventListener('pointermove', (event) => {
        const rect = el.getBoundingClientRect();
        x.target = (event.clientX - (rect.left + rect.width / 2)) * 0.22;
        y.target = (event.clientY - (rect.top + rect.height / 2)) * 0.3;
        kick();
      });
      el.addEventListener('pointerleave', () => {
        x.target = 0;
        y.target = 0;
        kick();
      });
    });
  }

  /* ---------- Scroll-scrubbed quote: words light up as you read down ---------- */
  const scrubText = document.querySelector('[data-scrub] p');
  let scrubWords = [];
  if (scrubText && !reduceMotion) {
    const words = scrubText.textContent.trim().split(/\s+/);
    scrubText.textContent = '';
    words.forEach((word, index) => {
      const span = document.createElement('span');
      span.className = 'word';
      span.textContent = word;
      scrubText.append(span, index < words.length - 1 ? ' ' : '');
    });
    scrubWords = Array.from(scrubText.querySelectorAll('.word'));
  }

  function updateScrub() {
    if (!scrubWords.length) return;
    const top = scrubText.getBoundingClientRect().top;
    // 0 when the quote's top is at 85% of the viewport, all words lit by 35%.
    const progress = clamp((window.innerHeight * 0.85 - top) / (window.innerHeight * 0.5), 0, 1) * scrubWords.length;
    scrubWords.forEach((word, index) => {
      word.style.opacity = String(0.16 + 0.84 * clamp(progress - index, 0, 1));
    });
  }

  /* ---------- Copy email ---------- */
  const copyButton = document.getElementById('copy-email');
  let copyTimer = null;
  copyButton?.addEventListener('click', async () => {
    const label = copyButton.querySelector('span');
    const email = copyButton.dataset.email;
    try {
      await navigator.clipboard.writeText(email);
    } catch (error) {
      window.location.href = 'mailto:' + email; // clipboard blocked: fall back to the mail app
      return;
    }
    const swap = (text, copied) => {
      label.textContent = text;
      copyButton.classList.toggle('is-copied', copied);
      if (!reduceMotion) label.animate([{ filter: 'blur(4px)', opacity: 0.2 }, { filter: 'blur(0)', opacity: 1 }], { duration: 220, easing: 'ease-out' });
    };
    swap('Copied to clipboard', true);
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => swap('Copy email', false), 1800);
  });

  /* ---------- Local time in the footer ---------- */
  const clock = document.getElementById('local-time');
  if (clock) {
    const timeFormat = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false });
    const tick = () => { clock.textContent = timeFormat.format(new Date()) + ' IST'; };
    tick();
    setInterval(tick, 20000);
  }

  /* ---------- Project book ---------- */
  const projects = window.PROJECTS || []; // js/projects.js

  const bookSection = document.getElementById('project-scroll');
  const pageStack = document.getElementById('page-stack');
  const bookPips = document.getElementById('book-pips');
  const currentNumber = document.getElementById('book-current-number');
  const bookTotal = document.getElementById('book-total');
  const indexTitle = document.getElementById('book-index-title');
  const indexDescription = document.getElementById('book-index-description');
  const previousButton = document.getElementById('book-prev');
  const nextButton = document.getElementById('book-next');
  const bookCoverCopy = document.getElementById('book-cover-copy');

  let currentProject = 0;
  let pageSheets = [];
  let bookFrame = null;

  function projectMarkup(project) {
    const points = project.points.map((point) => '<span>' + point + '</span>').join('');
    const caseLink = '<a class="page-link page-link-case" href="project.html?p=' + project.slug + '" data-case="' + project.slug + '">case study <span>→</span></a>';
    const links = caseLink + project.links.map((link) => (
      '<a class="page-link" href="' + link.href + '" target="_blank" rel="noopener">' + link.label + ' <span>↗</span></a>'
    )).join('');

    return '<article class="page-content">' +
      '<div class="page-meta"><span>' + project.category + '</span><span class="status">' + project.status + '</span></div>' +
      '<div class="page-art art-' + project.art + '" aria-hidden="true"></div>' +
      '<h3 class="page-title">' + project.title + '</h3>' +
      '<p class="page-subtitle">' + project.subtitle + '</p>' +
      '<div class="page-tech-stack">' + project.stack + '</div>' +
      '<div class="page-points">' + points + '</div>' +
      '<div class="page-links">' + links + '</div>' +
      '</article>';
  }

  function versoMarkup(project) {
    return '<div class="page-verso"><div><strong>' + project.number + '</strong><span>' + project.category + '<br />学びと制作</span></div></div>';
  }

  function makePips() {
    if (!bookPips) return;
    projects.forEach((project, index) => {
      const pip = document.createElement('button');
      pip.type = 'button';
      pip.className = 'book-pip';
      pip.setAttribute('aria-label', 'Go to project ' + project.number);
      pip.addEventListener('click', () => scrollToProject(index));
      bookPips.appendChild(pip);
    });
  }

  function updateIndex(projectIndex) {
    const project = projects[projectIndex];
    if (!project) return;
    if (currentNumber) currentNumber.textContent = project.number;
    if (indexTitle) indexTitle.textContent = project.title;
    if (indexDescription) indexDescription.textContent = project.subtitle;
    bookPips?.querySelectorAll('.book-pip').forEach((pip, index) => pip.classList.toggle('active', index === projectIndex));
  }

  function buildPageStack() {
    if (!pageStack) return;
    pageStack.innerHTML = projects.map((project) => (
      '<article class="page-sheet" aria-label="Project ' + project.number + ': ' + project.title + '">' +
        '<div class="sheet-face sheet-front">' + projectMarkup(project) + '</div>' +
        '<div class="sheet-face sheet-back">' + versoMarkup(project) + '</div>' +
      '</article>'
    )).join('');
    pageSheets = Array.from(pageStack.querySelectorAll('.page-sheet'));
  }

  function scrollToProject(projectIndex) {
    if (!bookSection) return;
    const safeIndex = clamp(projectIndex, 0, projects.length - 1);
    const scrollableDistance = bookSection.offsetHeight - window.innerHeight;
    const target = bookSection.offsetTop + scrollableDistance * (safeIndex / (projects.length - 1));
    if (lenis) {
      lenis.scrollTo(target, { immediate: reduceMotion, duration: 1.1 });
    } else {
      window.scrollTo({ top: target, behavior: reduceMotion ? 'auto' : 'smooth' });
    }
  }

  function updateBook() {
    if (!bookSection || !pageStack || !pageSheets.length) return;
    const scrollableDistance = Math.max(bookSection.offsetHeight - window.innerHeight, 1);
    const sectionProgress = clamp(-bookSection.getBoundingClientRect().top / scrollableDistance, 0, 1);
    const scaledProgress = sectionProgress * (projects.length - 1);
    // Switch the label once a page is past vertical (90°) — that's when the next page is what you see.
    const projectIndex = Math.min(projects.length - 1, Math.round(scaledProgress));

    if (projectIndex !== currentProject) {
      currentProject = projectIndex;
      updateIndex(currentProject);
    }

    pageSheets.forEach((sheet, index) => {
      const pageProgress = clamp(scaledProgress - index, 0, 1);
      sheet.style.transform = reduceMotion ? 'rotateY(0deg)' : 'rotateY(' + (-pageProgress * 180) + 'deg)';
      sheet.style.zIndex = String(index === projectIndex ? projects.length + 10 : index < projectIndex ? index + 1 : projects.length - index);
      // Sheets share one 3D plane, where z-index doesn't decide hit-testing: only the open page takes clicks.
      sheet.style.pointerEvents = index === projectIndex ? '' : 'none';
    });
    const coverProgress = clamp(scaledProgress, 0, 1);
    if (bookCoverCopy) {
      bookCoverCopy.style.opacity = String(1 - coverProgress * .94);
      bookCoverCopy.style.transform = 'translate3d(' + (-coverProgress * 22) + 'px, 0, 0)';
    }
    bookFrame = null;
  }

  function requestBookUpdate() {
    if (bookFrame === null) bookFrame = requestAnimationFrame(updateBook);
  }

  if (bookSection && pageStack) {
    bookSection.style.setProperty('--project-count', String(projects.length));
    if (bookTotal) bookTotal.textContent = String(projects.length).padStart(2, '0');
    makePips();
    buildPageStack();
    updateIndex(0);
    window.addEventListener('scroll', requestBookUpdate, { passive: true });
    window.addEventListener('resize', requestBookUpdate, { passive: true });
    previousButton?.addEventListener('click', () => scrollToProject(currentProject - 1));
    nextButton?.addEventListener('click', () => scrollToProject(currentProject + 1));
    updateBook();
  }

  /* ---------- Inside the cluster: scroll drives one job through the system ---------- */
  const clusterScroll = document.getElementById('cluster-scroll');
  const clusterPlane = document.getElementById('cluster-plane');
  const clusterJob = document.getElementById('cluster-job');
  const clusterLog = document.getElementById('cluster-log');
  const clusterSteps = clusterScroll ? Array.from(clusterScroll.querySelectorAll('#cluster-steps li')) : [];
  const clusterNodes = {};
  clusterPlane?.querySelectorAll('[data-node]').forEach((node) => { clusterNodes[node.dataset.node] = node; });
  // Where the job is at each point of the section's scroll (0–1 → node).
  const clusterPath = [[0, 'client'], [0.14, 'sched'], [0.3, 'w1'], [0.56, 'w1'], [0.72, 'w2'], [0.84, 'w2'], [1, 'client']];
  // One log line per step in #cluster-steps (same order).
  const clusterLogLines = [
    'client> submit ./hello -cores 1 -prio 2',
    'sched: job 1 queued (PRIORITY) → w-01',
    'w-01: running job 1 as nobody · logs streaming',
    'sched: w-01 missed 3 heartbeats',
    'sched: checkpoint 1 → live-migrate to w-02',
    'client: job 1 done · exit 0',
  ];
  let clusterStep = -1;

  function nodePoint(name) {
    const style = clusterNodes[name].style;
    return [
      parseFloat(style.getPropertyValue('--x')) / 100 * clusterPlane.offsetWidth,
      parseFloat(style.getPropertyValue('--y')) / 100 * clusterPlane.offsetHeight,
    ];
  }

  function updateCluster() {
    if (!clusterScroll || !clusterPlane || !clusterJob) return;
    const distance = Math.max(clusterScroll.offsetHeight - window.innerHeight, 1);
    const p = clamp(-clusterScroll.getBoundingClientRect().top / distance, 0, 1);

    let leg = 0;
    while (leg < clusterPath.length - 2 && p > clusterPath[leg + 1][0]) leg++;
    const [p0, from] = clusterPath[leg];
    const [p1, to] = clusterPath[leg + 1];
    const t = clamp((p - p0) / (p1 - p0), 0, 1);
    const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; // ease-in-out between nodes
    const [x0, y0] = nodePoint(from);
    const [x1, y1] = nodePoint(to);
    clusterJob.style.transform = 'translate3d(' + (x0 + (x1 - x0) * eased) + 'px, ' + (y0 + (y1 - y0) * eased) + 'px, 40px)';

    clusterNodes.sched.classList.toggle('is-busy', (p >= 0.14 && p < 0.3) || (p >= 0.5 && p < 0.72));
    clusterNodes.w1.classList.toggle('is-busy', p >= 0.3 && p < 0.5);
    clusterNodes.w1.classList.toggle('is-dead', p >= 0.5);
    clusterNodes.w2.classList.toggle('is-busy', p >= 0.72 && p < 0.84);
    clusterNodes.client.classList.toggle('is-busy', p >= 0.97);

    const step = clusterSteps.reduce((current, li, index) => (p >= parseFloat(li.dataset.at) ? index : current), 0);
    if (step !== clusterStep) {
      clusterStep = step;
      clusterSteps.forEach((li, index) => {
        li.classList.toggle('is-active', index === step);
        li.classList.toggle('is-done', index < step);
      });
      if (clusterLog) clusterLog.textContent = clusterLogLines[step];
    }
    // The camera turns a little as you go; skipped for reduced motion.
    if (!reduceMotion) clusterPlane.style.transform = 'rotateX(56deg) rotateZ(' + (-32 + p * 12).toFixed(2) + 'deg)';
  }

  /* ---------- garv.sh: a tiny shell for the portfolio (press /) ---------- */
  const term = document.getElementById('term');
  const termOut = document.getElementById('term-out');
  const termForm = document.getElementById('term-form');
  const termInput = document.getElementById('term-input');
  const shellSections = ['about', 'experience', 'practice', 'projects', 'cluster', 'journey', 'contact'];
  const shellHistory = [];
  let historyIndex = 0;

  // Builds output with DOM nodes only (never innerHTML), so typed input can't inject markup.
  // Parts: 'plain text' | { text, cls } | { text, href, download }
  function print(...parts) {
    const line = document.createElement('div');
    parts.forEach((part) => {
      if (typeof part === 'string') { line.append(part); return; }
      const el = document.createElement(part.href ? 'a' : 'span');
      el.textContent = part.text;
      if (part.cls) el.className = part.cls;
      if (part.href) {
        el.href = part.href;
        if (part.download) el.download = '';
        else if (!part.href.startsWith('#')) { el.target = '_blank'; el.rel = 'noopener'; }
      }
      line.append(el);
    });
    termOut.append(line);
    while (termOut.childElementCount > 200) termOut.firstElementChild.remove();
    termOut.scrollTop = termOut.scrollHeight;
  }
  const hl = (text) => ({ text, cls: 'term-k' });
  const dim = (text) => ({ text, cls: 'term-dim' });

  function closeTerm() {
    if (term.open) term.close();
    lenis?.start();
  }

  function hopTo(selector) {
    closeTerm();
    if (lenis) lenis.scrollTo(selector === '#top' ? 0 : selector, { offset: -86, immediate: reduceMotion });
    else document.querySelector(selector)?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
  }

  const profiles = {
    github: 'https://github.com/garvchawla5678',
    linkedin: 'https://www.linkedin.com/in/garv-chawla-9a65bb328/',
    kaggle: 'https://kaggle.com/garvchawla78',
    leetcode: 'https://leetcode.com/u/garv_chawla_78/',
  };
  const shellFiles = {
    about: ['CSD at IIIT Hyderabad (B.Tech + MS by Research), via LEEE 2026.', 'Research: responsible AI, fairness in ML. Builds: data pipelines, systems in C, document AI.'],
    internship: ['CAG India · feb — jul 2026 · remote', 'OCR + document processing for government records, run fully on local hardware.', '"A model is only one part of the solution."'],
    amazon: ['Amazon ML Summer School 2026 · machine learning mentee', '~3,000 selected of 1,34,421 applicants.'],
  };
  const commands = {
    help() {
      [['ls [projects]', 'list sections or projects'], ['open <n>', 'turn the book to project n'], ['case <n>', 'read the case study for project n'], ['hop <section>', 'jump to a section (prefixes work)'],
        ['cat <file>', 'about · internship · amazon'], ['resume', 'download the résumé'], ['email', 'copy the email address'],
        ['github · linkedin · kaggle · leetcode', 'open a profile'], ['whoami · clear · exit', '']]
        .forEach(([command, description]) => print(hl(command), description ? dim('  — ' + description) : ''));
    },
    ls(arg) {
      if (arg === 'projects') projects.forEach((p) => print(hl(p.number), '  ' + p.title, p.status === 'in progress' ? dim('  (in progress)') : ''));
      else print(shellSections.map((name) => name + '/').join('  '));
    },
    open(arg) {
      const query = (arg || '').toLowerCase();
      const n = parseInt(query, 10);
      const index = Number.isNaN(n) ? projects.findIndex((p) => query && p.title.toLowerCase().includes(query)) : n - 1;
      if (index < 0 || index >= projects.length) { print('open: usage: open <1-' + projects.length + '> or a word from the title'); return; }
      closeTerm();
      scrollToProject(index);
    },
    case(arg) {
      const query = (arg || '').toLowerCase();
      const n = parseInt(query, 10);
      const project = Number.isNaN(n) ? projects.find((p) => query && p.title.toLowerCase().includes(query)) : projects[n - 1];
      if (!project) { print('case: usage: case <1-' + projects.length + '> or a word from the title'); return; }
      closeTerm();
      window.location.href = 'project.html?p=' + project.slug;
    },
    hop(arg) {
      if (!arg || arg === '~') { hopTo('#top'); return; }
      const match = shellSections.find((name) => name.startsWith(arg.toLowerCase().replace(/^#/, '')));
      if (match) hopTo('#' + match);
      else print('hop: no such section: ' + arg + ' (try ls)');
    },
    cat(arg) {
      const file = shellFiles[(arg || '').replace(/\.(md|txt)$/, '')];
      if (file) file.forEach((line) => print(line));
      else print('cat: ' + (arg || '') + ': no such file (try about, internship, amazon)');
    },
    resume() {
      print('downloading ', { text: 'garv-chawla-resume.pdf', href: 'assets/garv-chawla-resume.pdf', download: true });
      document.querySelector('a.nav-resume')?.click();
    },
    email() {
      const address = 'garvchawla2024@gmail.com';
      print({ text: address, href: 'mailto:' + address });
      navigator.clipboard?.writeText(address).then(() => print(dim('copied to clipboard')), () => {});
    },
    whoami() { print('visitor. this machine belongs to garv chawla · CSD @ IIIT Hyderabad'); },
    clear() { termOut.textContent = ''; },
    exit() { closeTerm(); },
    sudo() { print('sudo: this shell runs as nobody, same as jobs on the cluster.'); },
  };
  Object.keys(profiles).forEach((name) => {
    commands[name] = () => {
      print('opening ', { text: profiles[name], href: profiles[name] });
      window.open(profiles[name], '_blank', 'noopener');
    };
  });

  function runCommand(raw) {
    const line = raw.trim();
    print({ text: 'visitor@garv:~$ ', cls: 'term-prompt' }, line);
    if (!line) return;
    shellHistory.push(line);
    historyIndex = shellHistory.length;
    const [name, ...rest] = line.split(/\s+/);
    const key = name.toLowerCase();
    if (Object.hasOwn(commands, key)) commands[key](rest.join(' '));
    else print('garv.sh: command not found: ' + name + '. try ', hl('help'));
  }

  function openTerm() {
    if (!term || term.open) return;
    closeMenu();
    term.showModal();
    lenis?.stop();
    if (!termOut.childElementCount) print(dim('garv.sh: a small shell for this portfolio. type '), hl('help'), dim(' to start.'));
    termInput.focus();
  }

  if (term && termOut && termForm && termInput) {
    document.querySelectorAll('[data-term-open]').forEach((button) => button.addEventListener('click', openTerm));
    document.addEventListener('keydown', (event) => {
      const isSlash = event.key === '/' || (event.code === 'Slash' && !event.shiftKey);
      if (!isSlash || event.metaKey || event.ctrlKey || event.altKey) return;
      const active = document.activeElement;
      if (active && (active.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName))) return;
      event.preventDefault();
      openTerm();
    });
    term.addEventListener('close', () => lenis?.start());
    term.addEventListener('click', (event) => { if (event.target === term) closeTerm(); }); // backdrop
    termForm.addEventListener('submit', (event) => {
      event.preventDefault();
      runCommand(termInput.value);
      termInput.value = '';
    });
    termInput.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        if (!shellHistory.length) return;
        event.preventDefault();
        historyIndex = clamp(historyIndex + (event.key === 'ArrowUp' ? -1 : 1), 0, shellHistory.length);
        termInput.value = shellHistory[historyIndex] || '';
      } else if (event.key === 'Tab' && termInput.value) {
        // Tab completes; on an empty line it moves focus as usual, so it's never a keyboard trap.
        event.preventDefault();
        const value = termInput.value;
        const space = value.indexOf(' ');
        const pool = space < 0 ? Object.keys(commands) : ({ hop: shellSections, cat: Object.keys(shellFiles), ls: ['projects'] })[value.slice(0, space)] || [];
        const prefix = space < 0 ? value : value.slice(space + 1);
        const hits = pool.filter((word) => word.startsWith(prefix));
        if (hits.length === 1) termInput.value = (space < 0 ? '' : value.slice(0, space + 1)) + hits[0] + (space < 0 ? ' ' : '');
        else if (hits.length > 1) print(dim(hits.join('  ')));
      }
    });
  }

  /* ---------- Theme: follows the system until you pick one ---------- */
  const root = document.documentElement;
  const themeButtons = document.querySelectorAll('[data-theme-toggle]');
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

  function savedTheme() {
    try { return localStorage.getItem('theme'); } catch (error) { return null; }
  }

  function applyTheme(theme) {
    root.dataset.theme = theme;
    themeMeta?.setAttribute('content', theme === 'dark' ? '#141613' : '#f1eee7');
    themeButtons.forEach((button) => button.setAttribute('aria-label', theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'));
  }

  applyTheme(root.dataset.theme || (darkQuery.matches ? 'dark' : 'light'));
  darkQuery.addEventListener('change', (event) => { if (!savedTheme()) applyTheme(event.matches ? 'dark' : 'light'); });

  themeButtons.forEach((button) => button.addEventListener('click', () => {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('theme', next); } catch (error) { /* private mode: switch for this visit only */ }
    if (!document.startViewTransition || reduceMotion) { applyTheme(next); return; }
    // The new theme grows as a circle out of the button you pressed.
    const rect = button.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    root.classList.add('theme-switching');
    const transition = document.startViewTransition(() => applyTheme(next));
    // A transition can be aborted (rapid clicks, resizes); its promises then reject, which is fine.
    transition.ready.then(() => {
      root.animate(
        { clipPath: ['circle(0px at ' + x + 'px ' + y + 'px)', 'circle(' + radius + 'px at ' + x + 'px ' + y + 'px)'] },
        { duration: 600, easing: 'cubic-bezier(.22, 1, .36, 1)', pseudoElement: '::view-transition-new(root)' },
      );
    }).catch(() => {});
    transition.finished.catch(() => {}).finally(() => root.classList.remove('theme-switching'));
  }));

  /* ---------- Book ⇄ case study: the title morphs between pages ----------
   * Cross-document View Transitions (opt-in in CSS). Only one element may
   * carry the shared name, so it's set on the clicked title just in time. */
  function clearTitleNames() {
    pageSheets.forEach((sheet) => { const title = sheet.querySelector('.page-title'); if (title) title.style.viewTransitionName = ''; });
  }

  pageStack?.addEventListener('click', (event) => {
    const link = event.target.closest('a[data-case]');
    if (!link) return;
    clearTitleNames();
    const title = link.closest('.page-sheet')?.querySelector('.page-title');
    if (title) title.style.viewTransitionName = 'project-title';
  });

  // Coming back from a case study: hand the name to that project's title again.
  window.addEventListener('pagereveal', (event) => {
    if (!event.viewTransition || !pageSheets.length) return;
    clearTitleNames();
    const from = window.navigation?.activation?.from?.url;
    const slug = from ? new URL(from).searchParams.get('p') : null;
    const index = projects.findIndex((project) => project.slug === slug);
    const title = index >= 0 ? pageSheets[index].querySelector('.page-title') : null;
    if (!title) return;
    title.style.viewTransitionName = 'project-title';
    event.viewTransition.finished.catch(() => {}).finally(() => { title.style.viewTransitionName = ''; });
  });

  /* ---------- Case-study page (project.html?p=<slug>) ---------- */
  const caseRoot = document.getElementById('case-study');
  if (caseRoot) {
    const slug = new URLSearchParams(window.location.search).get('p');
    const index = projects.findIndex((project) => project.slug === slug);
    const project = projects[index];
    if (!project) {
      document.title = 'Project not found — Garv Chawla';
      caseRoot.innerHTML = '<header class="case-hero"><h1 class="case-title">Page not found.</h1><p class="case-subtitle">That project isn’t in the book. <a class="text-link" href="index.html#projects">Back to the project book <span>→</span></a></p></header>';
    } else {
      document.title = project.title + ' — Garv Chawla';
      document.querySelector('meta[name="description"]')?.setAttribute('content', project.subtitle);
      const prev = projects[(index - 1 + projects.length) % projects.length];
      const next = projects[(index + 1) % projects.length];
      const outLinks = project.links.map((link) => '<a class="page-link" href="' + link.href + '" target="_blank" rel="noopener">' + link.label + ' <span>↗</span></a>').join('');
      caseRoot.innerHTML =
        '<header class="case-hero">' +
          '<div class="section-kicker"><span>' + project.number + ' / ' + String(projects.length).padStart(2, '0') + '</span><span>' + project.category + '</span></div>' +
          '<h1 class="case-title">' + project.title + '</h1>' +
          '<p class="case-subtitle">' + project.subtitle + '</p>' +
          '<div class="case-links"><span class="case-status mono">' + project.status + '</span>' + outLinks + '</div>' +
        '</header>' +
        '<section class="proof-grid case-facts reveal" aria-label="At a glance">' +
          project.facts.map((fact) => '<div class="proof-item"><strong>' + fact[0] + '</strong><span>' + fact[1] + '</span></div>').join('') +
        '</section>' +
        '<section class="case-body">' +
          '<div class="case-summary reveal"><span class="case-label mono">why it exists</span><p>' + project.summary + '</p>' +
            (project.demo ? '<a class="text-link" href="' + project.demo.href + '">' + project.demo.label + ' <span>→</span></a>' : '') +
          '</div>' +
          '<div class="case-built reveal reveal-delay-1"><span class="case-label mono">how it’s built</span><ul>' +
            project.built.map((item) => '<li>' + item + '</li>').join('') +
          '</ul><div class="page-tech-stack">' + project.stack + '</div></div>' +
        '</section>' +
        (project.figure ? '<figure class="case-figure reveal"><img src="' + project.figure.src + '" alt="' + project.figure.alt + '" loading="lazy" decoding="async" /><figcaption>' + project.figure.caption + '</figcaption></figure>' : '') +
        '<nav class="case-pager" aria-label="More projects">' +
          '<a href="project.html?p=' + prev.slug + '"><span>← previous · ' + prev.number + '</span><strong>' + prev.title + '</strong></a>' +
          '<a class="next" href="project.html?p=' + next.slug + '"><span>next · ' + next.number + ' →</span><strong>' + next.title + '</strong></a>' +
        '</nav>';
      // The reveal observer ran before this content existed; reveal it directly.
      caseRoot.querySelectorAll('.reveal').forEach((item) => {
        if (reduceMotion || !('IntersectionObserver' in window)) { item.classList.add('is-visible'); return; }
        const observer = new IntersectionObserver((entries) => {
          entries.forEach((entry) => { if (entry.isIntersecting) { entry.target.classList.add('is-visible'); observer.disconnect(); } });
        }, { threshold: 0.12 });
        observer.observe(item);
      });
    }
    // "Back to the book" returns to the exact page you left when it can.
    document.getElementById('case-back')?.addEventListener('click', (event) => {
      const from = document.referrer ? new URL(document.referrer) : null;
      const cameFromBook = from && from.origin === window.location.origin && !from.pathname.endsWith('project.html');
      if (cameFromBook && history.length > 1) {
        event.preventDefault();
        history.back();
      }
    });
  }

  /* Keep the first frame stable if the browser restores a mid-page scroll. */
  window.addEventListener('load', () => {
    updateHero();
    updateScrub();
    updateCluster();
    requestBookUpdate();
  }, { once: true });
})();
