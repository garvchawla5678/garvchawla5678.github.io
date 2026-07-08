/* ============================================================
   Interactions — typing effect, scroll reveals, counters,
   3D card tilt, nav behavior, cursor glow.
   ============================================================ */

(function () {
  /* ---------- Typing effect ---------- */
  const phrases = [
    'Machine Learning Engineer',
    'Data Science @ IIIT Hyderabad',
    'ETL Pipeline Architect',
    'Responsible AI Researcher',
    'Competitive Programmer',
  ];

  const typedEl = document.getElementById('typed');
  let phraseIdx = 0;
  let charIdx = 0;
  let deleting = false;

  function typeLoop() {
    if (!typedEl) return;
    const current = phrases[phraseIdx];

    if (!deleting) {
      typedEl.textContent = current.slice(0, ++charIdx);
      if (charIdx === current.length) {
        deleting = true;
        setTimeout(typeLoop, 2000);
        return;
      }
      setTimeout(typeLoop, 65);
    } else {
      typedEl.textContent = current.slice(0, --charIdx);
      if (charIdx === 0) {
        deleting = false;
        phraseIdx = (phraseIdx + 1) % phrases.length;
        setTimeout(typeLoop, 400);
        return;
      }
      setTimeout(typeLoop, 32);
    }
  }
  typeLoop();

  /* ---------- Lenis smooth scroll (the "buttery" feel) ----------
     Native CSS can't do inertial wheel scrolling; Lenis can. Drives
     GSAP ScrollTrigger off the same loop so reveals stay in sync. */
  const reduceMotionEarly = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (typeof Lenis !== 'undefined' && !reduceMotionEarly) {
    const lenis = new Lenis({
      duration: 1.1,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      smoothTouch: false, // native touch on mobile feels better
    });
    document.documentElement.style.scrollBehavior = 'auto'; // let Lenis own it

    // Anchor links go through Lenis so they glide instead of jumping
    document.querySelectorAll('a[href^="#"]').forEach((a) => {
      a.addEventListener('click', (e) => {
        const target = document.querySelector(a.getAttribute('href'));
        if (target) { e.preventDefault(); lenis.scrollTo(target, { offset: -20 }); }
      });
    });

    if (typeof gsap !== 'undefined') {
      lenis.on('scroll', () => { if (window.ScrollTrigger) ScrollTrigger.update(); });
      gsap.ticker.add((time) => lenis.raf(time * 1000));
      gsap.ticker.lagSmoothing(0);
    } else {
      const raf = (t) => { lenis.raf(t); requestAnimationFrame(raf); };
      requestAnimationFrame(raf);
    }
  }

  /* ---------- Nav: scrolled state + mobile menu ---------- */
  const nav = document.getElementById('nav');
  const burger = document.getElementById('nav-burger');
  const navLinks = document.querySelector('.nav-links');

  window.addEventListener('scroll', () => {
    nav.classList.toggle('scrolled', window.scrollY > 40);
  }, { passive: true });

  if (burger && navLinks) {
    burger.addEventListener('click', () => {
      burger.classList.toggle('open');
      navLinks.classList.toggle('open');
    });
    navLinks.querySelectorAll('a').forEach((a) =>
      a.addEventListener('click', () => {
        burger.classList.remove('open');
        navLinks.classList.remove('open');
      })
    );
  }

  /* ---------- Cursor glow (rAF-batched, transform only) ---------- */
  const glow = document.getElementById('cursor-glow');
  if (glow && window.matchMedia('(pointer: fine)').matches) {
    let gx = 0, gy = 0, glowRaf = null;
    document.addEventListener('mousemove', (e) => {
      gx = e.clientX;
      gy = e.clientY;
      if (glowRaf === null) {
        glowRaf = requestAnimationFrame(() => {
          glow.style.transform = 'translate(' + (gx - 260) + 'px,' + (gy - 260) + 'px)';
          glowRaf = null;
        });
      }
    }, { passive: true });
  } else if (glow) {
    glow.style.display = 'none';
  }

  /* ---------- Scroll progress bar ---------- */
  const progressBar = document.getElementById('scroll-progress');
  if (progressBar) {
    let progRaf = null;
    window.addEventListener('scroll', () => {
      if (progRaf !== null) return;
      progRaf = requestAnimationFrame(() => {
        const max = document.documentElement.scrollHeight - window.innerHeight;
        progressBar.style.transform = 'scaleX(' + (max > 0 ? window.scrollY / max : 0) + ')';
        progRaf = null;
      });
    }, { passive: true });
  }

  /* ---------- 3D tilt on cards (rAF-batched) ---------- */
  const MAX_TILT = 7;
  document.querySelectorAll('.tilt').forEach((card) => {
    let tiltRaf = null;
    card.addEventListener('mousemove', (e) => {
      if (tiltRaf !== null) return;
      const cx = e.clientX, cy = e.clientY;
      tiltRaf = requestAnimationFrame(() => {
        const rect = card.getBoundingClientRect();
        const px = (cx - rect.left) / rect.width - 0.5;
        const py = (cy - rect.top) / rect.height - 0.5;
        card.style.transform =
          'perspective(900px) rotateY(' + px * MAX_TILT + 'deg) rotateX(' + -py * MAX_TILT + 'deg) translateZ(6px)';
        tiltRaf = null;
      });
    }, { passive: true });
    card.addEventListener('mouseleave', () => {
      if (tiltRaf !== null) { cancelAnimationFrame(tiltRaf); tiltRaf = null; }
      card.style.transform = 'perspective(900px) rotateY(0deg) rotateX(0deg) translateZ(0)';
      card.style.transition = 'transform 0.5s ease, border-color 0.35s, box-shadow 0.35s';
      setTimeout(() => (card.style.transition = ''), 500);
    });
  });

  /* ---------- Magnetic buttons (pull toward cursor on hover) ---------- */
  if (window.matchMedia('(pointer: fine)').matches && !reduceMotionEarly) {
    document.querySelectorAll('.btn, .nav-cta').forEach((el) => {
      let magRaf = null;
      el.addEventListener('mousemove', (e) => {
        const r = el.getBoundingClientRect();
        const mx = e.clientX - (r.left + r.width / 2);
        const my = e.clientY - (r.top + r.height / 2);
        if (magRaf) return;
        magRaf = requestAnimationFrame(() => {
          el.style.transform = 'translate(' + mx * 0.3 + 'px,' + my * 0.4 + 'px)';
          magRaf = null;
        });
      });
      el.addEventListener('mouseleave', () => {
        if (magRaf) { cancelAnimationFrame(magRaf); magRaf = null; }
        el.style.transform = '';
      });
    });
  }

  /* ---------- GSAP scroll animations ---------- */
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (typeof gsap !== 'undefined' && !reduceMotion) {
    gsap.registerPlugin(ScrollTrigger);

    // Hero entrance
    gsap.from('.hero .reveal', {
      y: 40,
      opacity: 0,
      duration: 1,
      stagger: 0.12,
      ease: 'power3.out',
      delay: 0.2,
    });

    // Section titles
    document.querySelectorAll('.section-head').forEach((head) => {
      gsap.from(head, {
        scrollTrigger: { trigger: head, start: 'top 85%' },
        x: -40,
        opacity: 0,
        duration: 0.8,
        ease: 'power3.out',
      });
    });

    // Cards float in
    document.querySelectorAll('.section .glass-card').forEach((card, i) => {
      gsap.from(card, {
        scrollTrigger: { trigger: card, start: 'top 90%' },
        y: 50,
        opacity: 0,
        duration: 0.85,
        delay: (i % 4) * 0.08,
        ease: 'power3.out',
      });
    });

    // Generic reveals outside hero
    document.querySelectorAll('main .reveal').forEach((el) => {
      gsap.from(el, {
        scrollTrigger: { trigger: el, start: 'top 90%' },
        y: 30,
        opacity: 0,
        duration: 0.8,
        ease: 'power3.out',
      });
    });
  }

  /* ---------- Animated counters ---------- */
  const counters = document.querySelectorAll('.stat-num');
  const counterObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        counterObserver.unobserve(el);

        const target = parseFloat(el.dataset.count);
        const prefix = el.dataset.prefix || '';
        const suffix = el.dataset.suffix || '';
        const decimals = String(el.dataset.count).includes('.') ? 2 : 0;
        const duration = 1600;
        const start = performance.now();

        function tick(now) {
          const progress = Math.min((now - start) / duration, 1);
          const eased = 1 - Math.pow(1 - progress, 3);
          el.textContent = prefix + (target * eased).toFixed(decimals) + suffix;
          if (progress < 1) requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
      });
    },
    { threshold: 0.6 }
  );
  counters.forEach((c) => counterObserver.observe(c));
})();
