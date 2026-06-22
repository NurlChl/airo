/* ──────────────────────────────────────────────────────────
   AIRO — main.js
   Scroll-driven frame animation + micro-interactions
────────────────────────────────────────────────────────── */

(function () {
  'use strict';

  /* ── CONFIG ────────────────────────────────────────────── */
  const TOTAL_FRAMES  = 240;
  const FRAME_DIR     = 'assets/buatkan_video_sepatu_tersebut_frames/';
  const FRAME_PREFIX  = 'frame_';
  const FRAME_PAD     = 3; // zero-padded digits
  const PRELOAD_AHEAD = 6; // how many frames ahead to keep in memory

  /* ── STATE ─────────────────────────────────────────────── */
  let frames       = new Array(TOTAL_FRAMES).fill(null);
  let loadedFlags  = new Array(TOTAL_FRAMES).fill(false);
  let currentFrame = 0;

  /* ── ELEMENTS ──────────────────────────────────────────── */
  const canvas       = document.getElementById('shoe-canvas');
  const ctx          = canvas.getContext('2d');
  const canvasSection = document.getElementById('canvas-section');
  const progressBar  = document.getElementById('progress-bar');
  const labelCraft   = document.getElementById('label-craft');
  const labelSole    = document.getElementById('label-sole');
  const labelMaterial= document.getElementById('label-material');
  const nav          = document.getElementById('nav');

  /* ── HELPERS ────────────────────────────────────────────── */
  function padNum(n, len) {
    return String(n).padStart(len, '0');
  }

  function frameSrc(index) {
    // index is 0-based → file is frame_001 … frame_240
    return `${FRAME_DIR}${FRAME_PREFIX}${padNum(index + 1, FRAME_PAD)}.png`;
  }

  /* ── CANVAS RESIZE ──────────────────────────────────────── */
  function resizeCanvas() {
    canvas.width  = window.innerWidth;
    canvas.height = window.innerHeight;
    drawFrame(currentFrame);
  }

  /* ── DRAW ───────────────────────────────────────────────── */
  function drawFrame(index) {
    const img = frames[index];
    if (!img) return;

    const cw = canvas.width;
    const ch = canvas.height;

    ctx.clearRect(0, 0, cw, ch);

    // Full cover-fit: fill edge-to-edge, center-cropped
    const imgW = img.naturalWidth  || img.width;
    const imgH = img.naturalHeight || img.height;
    const scale = Math.max(cw / imgW, ch / imgH); // true cover, no gaps
    const dw = imgW * scale;
    const dh = imgH * scale;
    const dx = (cw - dw) / 2;
    const dy = (ch - dh) / 2;

    ctx.drawImage(img, dx, dy, dw, dh);
  }

  /* ── PRELOAD STRATEGY ───────────────────────────────────── */
  // 1. Load frame 0 immediately so canvas isn't blank
  // 2. Then load rest in sequence
  function loadFrame(index) {
    if (index < 0 || index >= TOTAL_FRAMES || loadedFlags[index]) return;
    loadedFlags[index] = true;

    const img = new Image();
    img.src = frameSrc(index);
    img.onload = () => {
      frames[index] = img;
      if (index === 0) {
        resizeCanvas(); // draw first frame once ready
      }
    };
  }

  function preloadAll() {
    // First load the first 10 frames immediately
    for (let i = 0; i < Math.min(10, TOTAL_FRAMES); i++) {
      loadFrame(i);
    }
    // Then defer load the rest
    let i = 10;
    function loadChunk() {
      const end = Math.min(i + 8, TOTAL_FRAMES);
      for (; i < end; i++) loadFrame(i);
      if (i < TOTAL_FRAMES) requestIdleCallback(loadChunk, { timeout: 400 });
    }
    if (typeof requestIdleCallback !== 'undefined') {
      requestIdleCallback(loadChunk, { timeout: 400 });
    } else {
      setTimeout(() => {
        for (let j = 10; j < TOTAL_FRAMES; j++) loadFrame(j);
      }, 200);
    }
  }

  /* ── SCROLL-DRIVEN FRAME UPDATE ──────────────────────────── */
  let rafId = null;
  let targetFrame = 0;

  function lerp(a, b, t) { return a + (b - a) * t; }

  function onScroll() {
    const rect    = canvasSection.getBoundingClientRect();
    const total   = canvasSection.offsetHeight - window.innerHeight;
    const scrolled = Math.max(0, -rect.top);
    const progress = Math.min(1, scrolled / total);

    // Target frame based on scroll progress
    targetFrame = Math.min(TOTAL_FRAMES - 1, Math.floor(progress * TOTAL_FRAMES));

    // Update progress bar
    progressBar.style.width = `${progress * 100}%`;

    // Overlay labels visibility
    updateLabels(progress);
  }

  function animLoop() {
    // Smooth frame transition (snap quickly)
    if (currentFrame !== targetFrame) {
      const diff = targetFrame - currentFrame;
      if (Math.abs(diff) <= 1) {
        currentFrame = targetFrame;
      } else {
        currentFrame = Math.round(lerp(currentFrame, targetFrame, 0.22));
      }
      // Ensure frame is loaded; if not, find nearest loaded
      let f = currentFrame;
      if (!frames[f]) {
        // search nearby
        for (let d = 1; d < 5; d++) {
          if (f - d >= 0 && frames[f - d]) { f = f - d; break; }
          if (f + d < TOTAL_FRAMES && frames[f + d]) { f = f + d; break; }
        }
      }
      drawFrame(f);
    }
    rafId = requestAnimationFrame(animLoop);
  }

  /* ── LABEL LOGIC ─────────────────────────────────────────── */
  function setLabel(el, visible) {
    if (visible) {
      el.style.opacity = '1';
      el.classList.add('active');
    } else {
      el.style.opacity = '0';
      el.classList.remove('active');
    }
  }

  function updateLabels(p) {
    // Label 1: 0–30% scroll
    setLabel(labelCraft, p > 0.05 && p < 0.38);
    // Label 2: 30–65% (exploded view)
    setLabel(labelSole, p >= 0.38 && p < 0.68);
    // Label 3: 65–90%
    setLabel(labelMaterial, p >= 0.68 && p < 0.92);
  }

  /* ── NAV SCROLL ──────────────────────────────────────────── */
  // Nav gets background only AFTER canvas section ends (user scrolled past it)
  function updateNav() {
    const canvasBottom = canvasSection.getBoundingClientRect().bottom;
    // canvasBottom <= 0 means the entire canvas section has scrolled above viewport
    if (canvasBottom <= 0) {
      nav.classList.add('scrolled');
    } else {
      nav.classList.remove('scrolled');
    }
  }

  /* ── INTERSECTION OBSERVER (reveal) ─────────────────────── */
  const revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          // stagger children
          entry.target.querySelectorAll('.spec-item, .story-card').forEach((el, i) => {
            el.style.transitionDelay = `${i * 80}ms`;
            el.classList.add('visible');
          });
        }
      });
    },
    { threshold: 0.12 }
  );

  document.querySelectorAll('.reveal-block, .spec-item, .story-card').forEach(el => {
    revealObserver.observe(el);
  });

  /* ── SIZE BUTTONS ────────────────────────────────────────── */
  document.querySelectorAll('.size-btn:not(.sold)').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.size-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');

      // Micro-bounce
      btn.style.transform = 'scale(1.15)';
      setTimeout(() => btn.style.transform = '', 250);
    });
  });

  /* ── MAGNETIC BUTTONS ────────────────────────────────────── */
  document.querySelectorAll('.btn-primary, .btn-ghost, .nav-cta').forEach(btn => {
    btn.addEventListener('mousemove', (e) => {
      const r = btn.getBoundingClientRect();
      const x = (e.clientX - r.left - r.width / 2) * 0.25;
      const y = (e.clientY - r.top  - r.height / 2) * 0.25;
      btn.style.transform = `translate(${x}px, ${y}px) translateY(-2px)`;
    });
    btn.addEventListener('mouseleave', () => {
      btn.style.transform = '';
    });
  });

  /* ── SCROLL HANDLER ──────────────────────────────────────── */
  let ticking = false;

  window.addEventListener('scroll', () => {
    if (!ticking) {
      requestAnimationFrame(() => {
        onScroll();
        updateNav();
        ticking = false;
      });
      ticking = true;
    }
  }, { passive: true });

  /* ── CURSOR GLOW (desktop only) ──────────────────────────── */
  if (window.matchMedia('(pointer: fine)').matches) {
    const glow = document.createElement('div');
    glow.style.cssText = `
      position: fixed;
      width: 300px;
      height: 300px;
      border-radius: 50%;
      background: radial-gradient(circle, rgba(58,130,247,.08) 0%, transparent 65%);
      pointer-events: none;
      z-index: 9999;
      transform: translate(-50%, -50%);
      transition: opacity .4s;
    `;
    document.body.appendChild(glow);

    let gx = 0, gy = 0, cx = 0, cy = 0;

    window.addEventListener('mousemove', e => {
      gx = e.clientX;
      gy = e.clientY;
    });

    (function moveGlow() {
      cx = lerp(cx, gx, 0.09);
      cy = lerp(cy, gy, 0.09);
      glow.style.left = cx + 'px';
      glow.style.top  = cy + 'px';
      requestAnimationFrame(moveGlow);
    })();
  }

  /* ── INIT ────────────────────────────────────────────────── */
  function init() {
    resizeCanvas();
    preloadAll();
    animLoop();
    updateNav();
  }

  window.addEventListener('resize', resizeCanvas);
  window.addEventListener('load', init);

  // Tick labels on page load too
  onScroll();

})();
