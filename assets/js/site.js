/* Aktif İnşaat — site.js
   Classic script (works from file:// too). Needs data.js; GSAP + ScrollTrigger are optional. */
(function () {
  'use strict';
  window.__aktifReady = true;

  var doc = document, html = doc.documentElement;
  var RM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var HAS_GSAP = typeof window.gsap !== 'undefined';
  var HAS_ST = HAS_GSAP && typeof window.ScrollTrigger !== 'undefined';
  if (HAS_ST) gsap.registerPlugin(ScrollTrigger);
  var D = window.AKTIF || { projects: [], images: {}, locations: [], map: { w: 1000, h: 639.42 } };

  var $ = function (s, r) { return (r || doc).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); };
  var clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
  var pad2 = function (n) { return String(n).padStart(2, '0'); };
  var esc = function (s) {
    return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  };
  var SVG = {
    close: '<svg class="ic" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    check: '<svg class="ic" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>'
  };
  var BYID = new Map(D.projects.map(function (p) { return [p.id, p]; }));
  var BYSLUG = new Map(D.projects.map(function (p) { return [p.slug, p]; }));
  function ptitle(p) { return p.title + (p.generic && p.emp ? ' — ' + p.emp : ''); }
  function imgSrc(slug, want) {
    var m = D.images[slug]; if (!m) return '';
    var z = m[2], pick = z[z.length - 1];
    for (var i = 0; i < z.length; i++) { if (z[i] >= want) { pick = z[i]; break; } }
    return 'assets/img/p/' + slug + '-' + pick + '.webp';
  }
  function imgSrcset(slug) {
    var m = D.images[slug]; if (!m) return '';
    return m[2].map(function (w) { return 'assets/img/p/' + slug + '-' + w + '.webp ' + w + 'w'; }).join(', ');
  }

  /* ------------------------------------------------------------------ seen counter (map) */
  var SEEN_KEY = 'aktif:seen';
  var seen = new Set();
  try { JSON.parse(sessionStorage.getItem(SEEN_KEY) || '[]').forEach(function (x) { seen.add(x); }); } catch (e) { }
  function paintSeen() { $$('[data-seen-n]').forEach(function (el) { el.textContent = seen.size; }); }
  function markSeen(id) {
    seen.add(id); paintSeen();
    try { sessionStorage.setItem(SEEN_KEY, JSON.stringify(Array.from(seen))); } catch (e) { }
  }

  /* ------------------------------------------------------------------ header */
  function initHeader() {
    var hdr = $('[data-header]'); if (!hdr) return;
    var btn = $('.hdr__menu', hdr), nav = $('[data-mnav]', hdr);
    var lastY = window.scrollY, hidden = false;
    function setHidden(v) {
      if (v === hidden) return; hidden = v;
      hdr.classList.toggle('is-hidden', v); html.classList.toggle('hdr-hidden', v);
    }
    window.addEventListener('scroll', function () {
      var y = window.scrollY, dy = y - lastY;
      if (!hdr.classList.contains('is-open') && !html.classList.contains('dialog-open')) {
        if (y < 140) setHidden(false);
        else if (dy > 6) setHidden(true);
        else if (dy < -6) setHidden(false);
      }
      lastY = y;
    }, { passive: true });
    hdr.addEventListener('focusin', function () { setHidden(false); });
    function setOpen(v) {
      hdr.classList.toggle('is-open', v);
      btn.setAttribute('aria-expanded', String(v));
      nav.hidden = !v;
      html.classList.toggle('menu-open', v);
      if (v) {
        setHidden(false);
        if (HAS_GSAP && !RM) gsap.fromTo($$('.mnav__list li, .mnav__foot', nav), { y: 16, opacity: 0 }, { y: 0, opacity: 1, stagger: .05, duration: .5, ease: 'power3.out' });
        var a = $('a', nav); if (a) a.focus({ preventScroll: true });
      }
    }
    if (btn && nav) {
      btn.addEventListener('click', function () { setOpen(!hdr.classList.contains('is-open')); });
      doc.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && hdr.classList.contains('is-open')) { setOpen(false); btn.focus(); }
      });
      window.matchMedia('(min-width: 1024px)').addEventListener('change', function (e) { if (e.matches) setOpen(false); });
      $$('a', nav).forEach(function (a) { a.addEventListener('click', function () { setOpen(false); }); });
    }
  }

  /* ------------------------------------------------------------------ perspective grid hero (after exa.ai) */
  function PerspectiveGrid(hero) {
    var cg = $('[data-grid]', hero), cf = $('[data-fx]', hero), win = $('[data-window]', hero), content = $('.hero__content', hero);
    if (!cg || !cf || !cg.getContext) return null;
    var g = cg.getContext('2d'), f = cf.getContext('2d');
    var home = hero.classList.contains('hero--home');
    var N = 13, MX = 20, MY = 13;
    var W = 0, H = 0, dpr = 1, vx = 0, vy = 0, fz = .3, scales = [];
    var raf = 0, timer = 0, visible = true, running = false;
    var trail = new Map(), tiles = new Map();
    var hover = null;
    var plan = [], planIdx = 0, cycle = 0, nextAt = 0, holdUntil = 0;
    var FONT = '500 14px "Geist Mono", ui-monospace, monospace';

    function frame(w, a) { return w === 0 ? [a * W, H] : w === 1 ? [a * W, 0] : w === 2 ? [0, a * H] : [W, a * H]; }
    function P(s, X, Y) { return [vx + s * (X - vx), vy + s * (Y - vy)]; }
    function quad(w, i, j) {
      if (w === 4) {
        var x0 = j / MX * W, x1 = (j + 1) / MX * W, y0 = i / MY * H, y1 = (i + 1) / MY * H;
        return [P(fz, x0, y0), P(fz, x1, y0), P(fz, x1, y1), P(fz, x0, y1)];
      }
      var M = w < 2 ? MX : MY, A = frame(w, j / M), B = frame(w, (j + 1) / M), s0 = scales[i], s1 = scales[i + 1];
      return [P(s0, A[0], A[1]), P(s0, B[0], B[1]), P(s1, B[0], B[1]), P(s1, A[0], A[1])];
    }
    function key(c) { return c.w + ':' + c.i + ':' + c.j; }
    function hit(px, py) {
      if (px < 0 || py < 0 || px > W || py > H) return null;
      var sL = px < vx ? (vx - px) / vx : -1, sR = px > vx ? (px - vx) / (W - vx) : -1;
      var sT = py < vy ? (vy - py) / vy : -1, sB = py > vy ? (py - vy) / (H - vy) : -1;
      var w = 0, s = sB;
      if (sT > s) { w = 1; s = sT; } if (sL > s) { w = 2; s = sL; } if (sR > s) { w = 3; s = sR; }
      if (s < fz) {
        var u = (px - vx * (1 - fz)) / (W * fz), v = (py - vy * (1 - fz)) / (H * fz);
        return { w: 4, i: clamp(Math.floor(v * MY), 0, MY - 1), j: clamp(Math.floor(u * MX), 0, MX - 1) };
      }
      var i = clamp(Math.floor((1 / s - 1) / ((1 / fz - 1) / N)), 0, N - 1);
      var a = w < 2 ? ((px - vx) / s + vx) / W : ((py - vy) / s + vy) / H;
      var M = w < 2 ? MX : MY;
      return { w: w, i: i, j: clamp(Math.floor(a * M), 0, M - 1) };
    }
    function poly(ctx, q) {
      ctx.beginPath(); ctx.moveTo(q[0][0], q[0][1]);
      for (var k = 1; k < 4; k++) ctx.lineTo(q[k][0], q[k][1]);
      ctx.closePath();
    }
    function shrink(q, t) {
      if (t >= 1) return q;
      var cx = (q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4, cy = (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4;
      return q.map(function (p) { return [cx + (p[0] - cx) * t, cy + (p[1] - cy) * t]; });
    }
    function label(c) {
      var L = String.fromCharCode(65 + c.i);
      return 'AKS ' + L + '·' + pad2(c.j + 1);
    }

    function layout() {
      var r = hero.getBoundingClientRect();
      W = r.width; H = r.height; if (!W || !H) return;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      [cg, cf].forEach(function (c) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); });
      if (W >= 960) {
        vx = W * .72; vy = H * (home ? .46 : .5); fz = .3;
      } else {
        var top = 12 + 64 + 20;
        var bottom = Math.max(top + 140, content.offsetTop - 28);
        fz = clamp((bottom - top) / H, .2, .52); vx = W / 2; vy = top / (1 - fz);
      }
      scales = [];
      for (var i = 0; i <= N; i++) scales.push(1 / (1 + i * (1 / fz - 1) / N));
      win.style.setProperty('--wx', (vx * (1 - fz)).toFixed(1) + 'px');
      win.style.setProperty('--wy', (vy * (1 - fz)).toFixed(1) + 'px');
      win.style.setProperty('--ww', (W * fz).toFixed(1) + 'px');
      win.style.setProperty('--wh', (H * fz).toFixed(1) + 'px');
      drawStatic(); drawFx(performance.now());
    }

    function drawStatic() {
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      var rg = g.createRadialGradient(vx, vy, 0, vx, vy, Math.max(W, H) * .8);
      rg.addColorStop(0, 'rgba(124,192,227,0.13)'); rg.addColorStop(.55, 'rgba(124,192,227,0.03)'); rg.addColorStop(1, 'rgba(0,20,30,0.18)');
      g.fillStyle = rg; g.fillRect(0, 0, W, H);
      g.lineWidth = 1; g.strokeStyle = 'rgba(255,255,255,0.10)';
      g.beginPath();
      for (var i = 1; i <= N; i++) {
        var a = P(scales[i], 0, 0), b = P(scales[i], W, H);
        g.rect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
      }
      for (var j = 0; j <= MX; j++) {
        var X = j / MX * W, p, q;
        p = P(1, X, H); q = P(fz, X, H); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]);
        p = P(1, X, 0); q = P(fz, X, 0); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]);
      }
      for (var k = 0; k <= MY; k++) {
        var Y = k / MY * H, p2, q2;
        p2 = P(1, 0, Y); q2 = P(fz, 0, Y); g.moveTo(p2[0], p2[1]); g.lineTo(q2[0], q2[1]);
        p2 = P(1, W, Y); q2 = P(fz, W, Y); g.moveTo(p2[0], p2[1]); g.lineTo(q2[0], q2[1]);
      }
      g.stroke();
    }

    function drawFx(now) {
      f.setTransform(dpr, 0, 0, dpr, 0, 0);
      f.clearRect(0, 0, W, H);
      if (!scales.length) return false;
      var active = false;
      f.lineWidth = 1;
      tiles.forEach(function (t, k) {
        var a = 1, age = now - t.t;
        if (t.out) {
          if (now > t.out) { a = 1 - (now - t.out) / 900; if (a <= 0) { tiles.delete(k); return; } }
          active = true;
        }
        if (age < 0) { active = true; return; }
        var pop = age < 260 ? 1 - Math.pow(1 - age / 260, 3) : 1;
        var flash = age < 900 ? 1 - age / 900 : 0;
        if (pop < 1 || flash > 0) active = true;
        poly(f, shrink(quad(t.w, t.i, t.j), .55 + .45 * pop));
        f.fillStyle = 'rgba(255,255,255,' + ((.045 + .16 * flash) * a).toFixed(3) + ')'; f.fill();
        f.strokeStyle = 'rgba(124,192,227,' + ((.2 + .55 * flash) * a).toFixed(3) + ')'; f.stroke();
      });
      var hk = hover ? key(hover) : '';
      trail.forEach(function (t, k) {
        var a = k === hk ? 1 : 1 - (now - t.t) / 650;
        if (a > 1) { a = 0; active = true; }
        if (a <= 0) { if (now - t.t > 650) trail.delete(k); return; }
        if (k !== hk) active = true;
        poly(f, quad(t.w, t.i, t.j));
        f.fillStyle = 'rgba(124,192,227,' + (.2 * a).toFixed(3) + ')'; f.fill();
        f.strokeStyle = 'rgba(124,192,227,' + (.65 * a).toFixed(3) + ')'; f.stroke();
      });
      if (hover) drawTag(hover);
      return active;
    }

    function planeOf(c) {
      // origin, text x-axis and text y-axis (down) of the cell, chosen so the text reads upright
      var q = quad(c.w, c.i, c.j), o, ux, uy;
      if (c.w === 0) { o = q[3]; ux = [q[2][0] - q[3][0], q[2][1] - q[3][1]]; uy = [q[0][0] - q[3][0], q[0][1] - q[3][1]]; }
      else if (c.w === 3) { o = q[3]; ux = [q[0][0] - q[3][0], q[0][1] - q[3][1]]; uy = [q[2][0] - q[3][0], q[2][1] - q[3][1]]; }
      else if (c.w === 2) { o = q[0]; ux = [q[3][0] - q[0][0], q[3][1] - q[0][1]]; uy = [q[1][0] - q[0][0], q[1][1] - q[0][1]]; }
      else { o = q[0]; ux = [q[1][0] - q[0][0], q[1][1] - q[0][1]]; uy = [q[3][0] - q[0][0], q[3][1] - q[0][1]]; }
      return { q: q, o: o, ux: ux, uy: uy };
    }
    function drawTag(c) {
      var pl = planeOf(c), txt = label(c), U = 100;
      // the cell becomes a U x U square; text 44% of the cell high, placed just after the cell
      f.save();
      f.setTransform(dpr * pl.ux[0] / U, dpr * pl.ux[1] / U, dpr * pl.uy[0] / U, dpr * pl.uy[1] / U, dpr * pl.o[0], dpr * pl.o[1]);
      f.font = '500 44px "Geist Mono", ui-monospace, monospace';
      f.textBaseline = 'middle';
      var tw = f.measureText(txt).width, x0 = U * 1.12;
      var after = c.w === 2 ? c.i < N - 4 : c.w === 3 ? c.i > 3 : c.j < MX - 4;
      if (!after) x0 = -U * .12 - tw - 28;
      f.fillStyle = 'rgba(0,40,58,.72)';
      f.fillRect(x0, U * .2, tw + 28, U * .6);
      f.fillStyle = '#7CC0E3';
      f.fillRect(after ? x0 - U * .12 : x0 + tw + 28, U * .44, U * .12, U * .12);
      f.fillStyle = '#FFFFFF';
      f.fillText(txt, x0 + 14, U * .51);
      f.restore();
    }
    function makePlan(n) {
      var out = [], i, j;
      if (W < 960) {
        // narrow screens: the text sits on the floor, so tiles are laid on the side walls,
        // only in the band between the header and the text
        var y0 = 12 + 64 + 6, y1 = content.offsetTop - 14, w = n % 2 ? 2 : 3;
        for (j = MY - 1; j >= 0; j--) for (i = N - 1; i >= 0; i--) {
          var q = quad(w, i, j), lo = Math.min(q[0][1], q[1][1], q[2][1], q[3][1]), hi = Math.max(q[0][1], q[1][1], q[2][1], q[3][1]);
          if (lo >= y0 && hi <= y1) out.push({ w: w, i: i, j: j });
        }
        return out;
      }
      if (n % 3 === 0) { for (i = N - 1; i >= N - 5; i--) for (j = 0; j < MX; j++) out.push({ w: 0, i: i, j: j }); }
      else if (n % 3 === 1) { for (j = MY - 1; j >= MY - 5; j--) for (i = N - 1; i >= 0; i--) out.push({ w: 3, i: i, j: j }); }
      else { for (j = MY - 1; j >= MY - 4; j--) for (i = N - 1; i >= 2; i--) out.push({ w: 2, i: i, j: j }); }
      return out;
    }
    function stepBuild(now) {
      if (!running || RM) return Infinity;
      if (now < nextAt) return nextAt - now;
      if (holdUntil) {
        var w = plan.length ? plan[0].w : -1, d = 0;
        tiles.forEach(function (t) { if (t.w === w && !t.out && !t.user) { t.out = now + d; d += 6; } });
        holdUntil = 0; cycle++; plan = makePlan(cycle); planIdx = 0; nextAt = now + 1400;
        return 16;
      }
      var c = plan[planIdx++];
      if (c) tiles.set(key(c), { w: c.w, i: c.i, j: c.j, t: now });
      if (planIdx >= plan.length) { holdUntil = 1; nextAt = now + 3200; }
      else nextAt = now + 55;
      return 16;
    }
    function loop(now) {
      raf = 0;
      var wait = stepBuild(now);
      var anim = drawFx(now);
      if (!visible) return;
      if (anim || wait <= 16) raf = requestAnimationFrame(loop);
      else if (wait !== Infinity) { clearTimeout(timer); timer = setTimeout(kick, wait); }
    }
    function kick() { if (!raf && visible) raf = requestAnimationFrame(loop); }

    function local(e) { var r = cf.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    hero.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'touch') return;
      var p = local(e), h = hit(p[0], p[1]), now = performance.now();
      if (!h) { if (hover) trail.set(key(hover), { w: hover.w, i: hover.i, j: hover.j, t: now }); hover = null; kick(); return; }
      if (!hover || key(hover) !== key(h)) {
        if (hover) trail.set(key(hover), { w: hover.w, i: hover.i, j: hover.j, t: now });
        hover = h; trail.set(key(h), { w: h.w, i: h.i, j: h.j, t: now });
        kick();
      }
    });
    hero.addEventListener('pointerleave', function () {
      if (hover) trail.set(key(hover), { w: hover.w, i: hover.i, j: hover.j, t: performance.now() });
      hover = null; kick();
    });
    hero.addEventListener('click', function (e) {
      if (e.target.closest('a, button')) return;
      var p = local(e), h = hit(p[0], p[1]); if (!h) return;
      var now = performance.now(), k = key(h);
      if (tiles.has(k) && tiles.get(k).user) tiles.get(k).out = now;
      else tiles.set(k, { w: h.w, i: h.i, j: h.j, t: now, user: true });
      var M = h.w === 4 ? MX : (h.w < 2 ? MX : MY), I = h.w === 4 ? MY : N;
      [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]].forEach(function (d, n) {
        var c = { w: h.w, i: h.i + d[0], j: h.j + d[1] };
        if (c.i < 0 || c.j < 0 || c.i >= I || c.j >= M) return;
        trail.set(key(c), { w: c.w, i: c.i, j: c.j, t: now + 40 + (n > 3 ? 70 : 0) });
      });
      kick();
    });

    var ro = new ResizeObserver(function () { layout(); });
    ro.observe(hero);
    new IntersectionObserver(function (es) {
      visible = es[0].isIntersecting;
      if (visible) kick(); else { clearTimeout(timer); }
    }).observe(hero);
    doc.addEventListener('visibilitychange', function () { visible = !doc.hidden; if (visible) kick(); });
    layout();

    return {
      start: function () {
        if (running) return; running = true;
        if (RM) {
          makePlan(0).slice(0, 24).forEach(function (c) { tiles.set(key(c), { w: c.w, i: c.i, j: c.j, t: -1e6 }); });
          drawFx(performance.now()); return;
        }
        plan = makePlan(0); planIdx = 0; nextAt = performance.now() + 400; kick();
      }
    };
  }

  /* ------------------------------------------------------------------ flat square grid (CTA) */
  function FlatGrid(canvas) {
    var host = canvas.parentElement, c = canvas.getContext && canvas.getContext('2d');
    if (!c) return;
    var W = 0, H = 0, dpr = 1, S = 56, ox = 0, oy = 0, cols = 0, rows = 0, raf = 0, visible = false, timer = 0;
    var light = canvas.getAttribute('data-grid-flat') === 'light';
    // on light ground the squares are navy, on navy they are sky
    var CELL = light ? '0,61,87' : '124,192,227', LINE = light ? 'rgba(0,61,87,0.07)' : 'rgba(255,255,255,0.07)';
    var trail = new Map(), hover = null;
    function layout() {
      var r = host.getBoundingClientRect(); W = r.width; H = r.height; if (!W || !H) return;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      S = light ? (W < 700 ? 24 : 36) : (W < 700 ? 40 : 56); cols = Math.ceil(W / S) + 1; rows = Math.ceil(H / S) + 1;
      ox = ((W % S) - S) / 2; oy = ((H % S) - S) / 2;
      draw(performance.now());
    }
    function draw(now) {
      c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
      var active = false, hk = hover ? hover.join(':') : '';
      trail.forEach(function (t, k) {
        var a = k === hk ? 1 : (t.soft ? Math.sin(Math.PI * clamp((now - t.t) / 2400, 0, 1)) * .55 : 1 - (now - t.t) / 700);
        if (now - t.t > (t.soft ? 2400 : 700) && k !== hk) { trail.delete(k); return; }
        if (k !== hk) active = true;
        if (a <= 0) return;
        c.fillStyle = 'rgba(' + CELL + ',' + ((light ? .08 : .18) * a).toFixed(3) + ')';
        c.fillRect(ox + t.x * S, oy + t.y * S, S, S);
        c.strokeStyle = 'rgba(' + CELL + ',' + ((light ? .3 : .5) * a).toFixed(3) + ')';
        c.strokeRect(ox + t.x * S + .5, oy + t.y * S + .5, S - 1, S - 1);
      });
      c.strokeStyle = LINE; c.lineWidth = 1; c.beginPath();
      for (var x = 0; x <= cols; x++) { c.moveTo(ox + x * S + .5, 0); c.lineTo(ox + x * S + .5, H); }
      for (var y = 0; y <= rows; y++) { c.moveTo(0, oy + y * S + .5); c.lineTo(W, oy + y * S + .5); }
      c.stroke();
      return active;
    }
    function loop(now) { raf = 0; if (draw(now) && visible) raf = requestAnimationFrame(loop); }
    function kick() { if (!raf && visible) raf = requestAnimationFrame(loop); }
    host.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'touch') return;
      var r = canvas.getBoundingClientRect();
      var x = Math.floor((e.clientX - r.left - ox) / S), y = Math.floor((e.clientY - r.top - oy) / S), k = x + ':' + y;
      if (hover && hover.join(':') === k) return;
      var now = performance.now();
      if (hover) trail.set(hover.join(':'), { x: hover[0], y: hover[1], t: now });
      hover = [x, y]; trail.set(k, { x: x, y: y, t: now }); kick();
    });
    host.addEventListener('pointerleave', function () {
      if (hover) trail.set(hover.join(':'), { x: hover[0], y: hover[1], t: performance.now() });
      hover = null; kick();
    });
    function idle() {
      clearTimeout(timer);
      if (!visible || RM) return;
      var x = Math.floor(Math.random() * cols), y = Math.floor(Math.random() * rows);
      trail.set(x + ':' + y, { x: x, y: y, t: performance.now(), soft: true }); kick();
      timer = setTimeout(idle, 700 + Math.random() * 700);
    }
    new ResizeObserver(layout).observe(host);
    new IntersectionObserver(function (es) { visible = es[0].isIntersecting; if (visible) { kick(); idle(); } else clearTimeout(timer); }).observe(host);
    layout();
    // squares rise behind the footer logo: called once when it arrives
    canvas.ripple = function (cx, cy) {
      if (RM) return;
      var now = performance.now(), gx = Math.floor((cx - ox) / S), gy = Math.floor((cy - oy) / S);
      for (var y = 0; y < rows; y++) for (var x = 0; x < cols; x++) {
        var d = Math.hypot(x - gx, (y - gy) * 1.6);
        if (Math.random() < .55 && d < 11) trail.set(x + ':' + y, { x: x, y: y, t: now + d * 45, soft: true });
      }
      kick();
    };
  }

  /* ------------------------------------------------------------------ footer logo: rises letter by letter as the page ends */
  function initFooterLogo() {
    var ftr = $('[data-ftr]'), logo = ftr && $('.ftr__logo', ftr), svg = logo && $('.ftr__svg', logo); if (!svg) return;
    var roof = $$('.lg-roof', svg), big = $$('.lg-big', svg), tag = $$('.lg-tag', svg), grid = $('.ftr__grid', ftr);
    function ripple() {
      if (!grid || !grid.ripple) return;
      var r = svg.getBoundingClientRect(), g = grid.getBoundingClientRect();
      grid.ripple(r.left - g.left + r.width / 2, r.top - g.top + r.height / 2);
    }
    logo.addEventListener('pointerenter', ripple);
    if (RM || !HAS_GSAP || !HAS_ST) return;
    gsap.set(roof, { clipPath: 'inset(0 100% 0 0)' });
    gsap.set(big, { yPercent: 40, opacity: 0 });
    gsap.set(tag, { opacity: 0 });
    var tl = gsap.timeline({ paused: true })
      .to(big, { yPercent: 0, opacity: 1, ease: 'power3.out', duration: .6, stagger: .04 }, 0)
      .to(roof, { clipPath: 'inset(0 0% 0 0)', ease: 'power2.inOut', duration: .7 }, .2)
      .to(tag, { opacity: 1, ease: 'power1.out', duration: .5 }, .5)
      .add(ripple, .35);
    ScrollTrigger.create({ trigger: ftr, start: 'top 75%', once: true, onEnter: function () { tl.play(); } });
  }

  /* ------------------------------------------------------------------ hero slideshow */
  function initSlides(hero) {
    var imgs = $$('[data-slides] img', hero); if (imgs.length < 2 || RM) return;
    var cnt = $('[data-slide-count]', hero), i = 0, t = 0;
    function show(n) {
      imgs[i].classList.remove('is-on');
      i = (n + imgs.length) % imgs.length;
      imgs[i].loading = 'eager';
      imgs[(i + 1) % imgs.length].loading = 'eager';
      imgs[i].classList.add('is-on');
      if (cnt) cnt.textContent = pad2(i + 1) + ' / ' + pad2(imgs.length);
    }
    function start() { clearInterval(t); t = setInterval(function () { show(i + 1); }, 5200); }
    new IntersectionObserver(function (es) { if (es[0].isIntersecting) start(); else clearInterval(t); }).observe(hero);
    doc.addEventListener('visibilitychange', function () { if (doc.hidden) clearInterval(t); else start(); });
  }

  /* ------------------------------------------------------------------ intro (first visit in a session) */
  function intro(done) {
    var el = $('.intro');
    if (!html.classList.contains('is-intro') || !el) { if (el) el.remove(); done(); return; }
    var bar = $('.intro__line i', el), logo = $('.intro__logo', el);
    var t0 = performance.now(), p = 0, ready = false, finished = false;
    var waits = [doc.fonts && doc.fonts.ready ? doc.fonts.ready : Promise.resolve()];
    var first = $('.hero__slides img');
    if (first && !first.complete) waits.push(new Promise(function (r) { first.addEventListener('load', r, { once: true }); first.addEventListener('error', r, { once: true }); }));
    Promise.all(waits).then(function () { ready = true; });
    function step(now) {
      if (finished) return;
      var t = now - t0, goal = ready ? 1 : Math.min(.86, t / 1500);
      p += (goal - p) * .14;
      bar.style.transform = 'scaleX(' + p.toFixed(3) + ')';
      if ((ready && t > 700 && p > .985) || t > 2600) finish(); else requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
    function finish() {
      finished = true;
      bar.style.transform = 'scaleX(1)';
      try { sessionStorage.setItem('aktif:intro', '1'); } catch (e) { }
      var target = $('.hdr__logo img');
      if (!HAS_GSAP || !target) { html.classList.remove('is-intro'); el.remove(); done(); return; }
      var a = target.getBoundingClientRect(), b = logo.getBoundingClientRect();
      var dx = (a.left + a.width / 2) - (b.left + b.width / 2), dy = (a.top + a.height / 2) - (b.top + b.height / 2), s = a.width / b.width;
      gsap.timeline({ onComplete: function () { html.classList.remove('is-intro'); el.remove(); } })
        .to(bar.parentNode, { opacity: 0, duration: .25, ease: 'power2.out' }, 0)
        .to(logo, { x: dx, y: dy, scale: s, duration: .8, ease: 'expo.inOut' }, .08)
        .to(el, { backgroundColor: 'rgba(243,242,238,0)', duration: .55, ease: 'power2.inOut' }, .4)
        .add(done, .5);
    }
  }

  /* ------------------------------------------------------------------ hero entrance */
  function heroIn(grid) {
    var hero = $('[data-hero]'); if (!hero) return;
    var lines = $$('.ln__in', hero), ins = $$('[data-hero-in]', hero), win = $('[data-window]', hero), gc = $('[data-grid]', hero);
    if (!HAS_GSAP || RM) {
      lines.forEach(function (l) { l.style.transform = 'none'; });
      ins.forEach(function (i) { i.style.opacity = 1; });
      if (win) win.style.opacity = 1;
      if (grid) grid.start();
      return;
    }
    gsap.timeline({ defaults: { ease: 'expo.out' } })
      .fromTo(gc, { opacity: 0 }, { opacity: 1, duration: 1.4, ease: 'power2.out' }, 0)
      .fromTo(win, { opacity: 0, clipPath: 'inset(50% 50% 50% 50%)' }, { opacity: 1, clipPath: 'inset(0% 0% 0% 0%)', duration: 1.4 }, .1)
      .to(lines, { y: 0, duration: 1.1, stagger: .08 }, .15)
      .fromTo(ins, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: .9, stagger: .08 }, .35)
      .add(function () { if (grid) grid.start(); }, .7);
  }

  /* ------------------------------------------------------------------ scroll reveals + rolling digits */
  function initReveals() {
    var plain = $$('[data-reveal]:not([data-reveal="clip"])'), clips = $$('[data-reveal="clip"]');
    if (!HAS_ST || RM) {
      plain.forEach(function (el) { el.style.opacity = 1; });
      clips.forEach(function (el) { el.style.clipPath = 'none'; });
      return;
    }
    gsap.set(plain, { y: 24 });
    ScrollTrigger.batch(plain, {
      start: 'top 90%', once: true,
      onEnter: function (b) { gsap.to(b, { opacity: 1, y: 0, duration: .9, ease: 'power3.out', stagger: .07, overwrite: true }); }
    });
    clips.forEach(function (el) {
      var im = $('img', el);
      var tl = gsap.timeline({ scrollTrigger: { trigger: el, start: 'top 88%', once: true } });
      tl.to(el, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.3, ease: 'expo.out' });
      if (im) tl.from(im, { scale: 1.16, duration: 1.8, ease: 'expo.out' }, 0);
    });
    var ctaImg = $('.cta__img');
    if (ctaImg) gsap.fromTo(ctaImg, { yPercent: -6 }, { yPercent: 6, ease: 'none', scrollTrigger: { trigger: '.cta', start: 'top bottom', end: 'bottom top', scrub: true } });
    window.addEventListener('load', function () { ScrollTrigger.refresh(); });
  }
  function initRoll() {
    $$('[data-roll]').forEach(function (el) {
      var val = el.getAttribute('data-roll'); if (!/^\d[\d.]*$/.test(val)) return;
      var digits = '0123456789'.split('').map(function (n) { return '<span>' + n + '</span>'; }).join('');
      var nums = val.replace(/\D/g, '');
      el.innerHTML = '<span class="sr">' + val + '</span>' + val.split('').map(function (ch) {
        if (!/\d/.test(ch)) return '<span class="roll roll--sep" aria-hidden="true">' + ch + '</span>';
        return '<span class="roll" aria-hidden="true"><span class="roll__col">' + digits + '</span></span>';
      }).join('');
      var cols = $$('.roll__col', el);
      function run() {
        cols.forEach(function (c, i) {
          var d = +nums[i];
          if (!HAS_GSAP || RM) { c.style.transform = 'translateY(' + (-d * 10) + '%)'; return; }
          gsap.fromTo(c, { yPercent: 0 }, { yPercent: -d * 10, duration: 1.3 + i * .18, ease: 'power3.out', delay: .05 * i });
        });
      }
      if (!HAS_ST || RM) run();
      else ScrollTrigger.create({ trigger: el, start: 'top 92%', once: true, onEnter: run });
    });
  }

  /* ------------------------------------------------------------------ project dialog (gallery) */
  function initDialog() {
    var dlg = $('[data-pd]'); if (!dlg || !D.projects.length || typeof dlg.showModal !== 'function') return null;
    var stage = $('[data-pd-stage]', dlg), thumbs = $('[data-pd-thumbs]', dlg), cnt = $('[data-pd-count]', dlg);
    var cat = $('[data-pd-cat]', dlg), title = $('[data-pd-title]', dlg), fields = $('[data-pd-fields]', dlg);
    var prev = $('[data-pd-prev]', dlg), next = $('[data-pd-next]', dlg);
    var cur = null, idx = 0, lastFocus = null;
    var orderFn = function () { return D.projects.map(function (p) { return p.id; }); };
    function setImg(n) {
      var list = cur.img; idx = (n + list.length) % list.length;
      var slug = list[idx], m = D.images[slug] || [4, 3];
      stage.innerHTML = '<img class="is-in" src="' + imgSrc(slug, 1600) + '" srcset="' + imgSrcset(slug) + '" sizes="(min-width: 960px) 62vw, 100vw" width="' + m[0] + '" height="' + m[1] + '" alt="' + esc(ptitle(cur)) + ', fotoğraf ' + (idx + 1) + '">';
      cnt.textContent = pad2(idx + 1) + ' / ' + pad2(list.length);
      $$('button', thumbs).forEach(function (b, i) { b.setAttribute('aria-current', String(i === idx)); });
      var tb = thumbs.children[idx];
      if (tb) {
        var l = tb.offsetLeft, r = l + tb.offsetWidth;
        if (l < thumbs.scrollLeft) thumbs.scrollLeft = l - 8;
        else if (r > thumbs.scrollLeft + thumbs.clientWidth) thumbs.scrollLeft = r - thumbs.clientWidth + 8;
      }
      var pre = new Image(); pre.src = imgSrc(list[(idx + 1) % list.length], 1600);
    }
    function open(id) {
      var p = BYID.get(+id); if (!p) return;
      cur = p;
      cat.textContent = p.cat + ' · ' + p.year;
      title.textContent = ptitle(p);
      fields.innerHTML = p.fields.map(function (f) {
        return '<div><dt>' + esc(f[0]) + '</dt><dd>' + f[1].map(esc).join('<br>') + '</dd></div>';
      }).join('');
      thumbs.innerHTML = p.img.map(function (s, i) {
        return '<button type="button" aria-label="Fotoğraf ' + (i + 1) + '"><img src="' + imgSrc(s, 480) + '" alt="" width="72" height="54" loading="lazy"></button>';
      }).join('');
      thumbs.hidden = prev.hidden = next.hidden = p.img.length < 2;
      setImg(0);
      if (!dlg.open) {
        lastFocus = doc.activeElement;
        dlg.showModal();
        html.classList.add('dialog-open');
      }
      try { history.replaceState(null, '', '#p-' + p.slug); } catch (e) { }
      markSeen(p.id);
    }
    function close() { if (dlg.open) dlg.close(); }
    dlg.addEventListener('close', function () {
      html.classList.remove('dialog-open');
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { }
      if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
    });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) close(); });
    $('[data-pd-close]', dlg).addEventListener('click', close);
    prev.addEventListener('click', function () { setImg(idx - 1); });
    next.addEventListener('click', function () { setImg(idx + 1); });
    thumbs.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (b) setImg(Array.prototype.indexOf.call(thumbs.children, b));
    });
    $$('[data-pd-step]', dlg).forEach(function (b) {
      b.addEventListener('click', function () {
        var order = orderFn(), k = order.indexOf(cur.id), step = +b.getAttribute('data-pd-step');
        if (k < 0) k = 0;
        open(order[(k + step + order.length) % order.length]);
      });
    });
    dlg.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') { setImg(idx - 1); e.preventDefault(); }
      else if (e.key === 'ArrowRight') { setImg(idx + 1); e.preventDefault(); }
    });
    var sx = null;
    stage.addEventListener('pointerdown', function (e) { sx = e.clientX; });
    stage.addEventListener('pointerup', function (e) {
      if (sx === null) return; var dx = e.clientX - sx; sx = null;
      if (Math.abs(dx) > 40 && cur.img.length > 1) setImg(idx + (dx < 0 ? 1 : -1));
    });
    doc.addEventListener('click', function (e) {
      var t = e.target.closest('[data-open]');
      if (!t || dlg.contains(t) || e.metaKey || e.ctrlKey || e.shiftKey || e.button > 0) return;
      e.preventDefault(); open(t.getAttribute('data-open'));
    });
    doc.addEventListener('keydown', function (e) {
      var t = e.target;
      if ((e.key === 'Enter' || e.key === ' ') && t && t.matches && t.matches('tr[data-open]')) { e.preventDefault(); open(t.getAttribute('data-open')); }
    });
    return { open: open, setOrder: function (fn) { orderFn = fn; } };
  }
  function openFromHash(pd) {
    if (!pd) return;
    var m = /^#p-(.+)$/.exec(location.hash);
    if (m && BYSLUG.has(decodeURIComponent(m[1]))) pd.open(BYSLUG.get(decodeURIComponent(m[1])).id);
  }

  /* ------------------------------------------------------------------ referanslar: filters + views */
  function initRefs(pd) {
    var bar = $('[data-refs-bar]'); if (!bar) return;
    var chips = $$('[data-filter]', bar), cards = $$('.pc'), rows = $$('.ptable tbody tr');
    var views = $('[data-views]'), count = $('[data-count]'), cat = '*';
    function visibleIds() {
      return cards.filter(function (li) { return !li.classList.contains('is-hidden'); })
        .map(function (li) { return +$('[data-open]', li).getAttribute('data-open'); });
    }
    function apply(animate) {
      var n = 0, vis = [];
      cards.forEach(function (li) {
        var on = cat === '*' || li.getAttribute('data-cat') === cat;
        li.classList.toggle('is-hidden', !on); if (on) { n++; vis.push(li); }
      });
      rows.forEach(function (tr) { tr.classList.toggle('is-hidden', !(cat === '*' || tr.getAttribute('data-cat') === cat)); });
      chips.forEach(function (c) { c.setAttribute('aria-pressed', String(c.getAttribute('data-filter') === cat)); });
      count.textContent = n;
      if (animate && HAS_GSAP && !RM) {
        var target = views.getAttribute('data-mode') === 'list' ? rows.filter(function (r) { return !r.classList.contains('is-hidden'); }) : vis;
        gsap.fromTo(target.slice(0, 12), { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: .55, stagger: .035, ease: 'power3.out', overwrite: true, clearProps: 'transform' });
      }
    }
    chips.forEach(function (c) {
      c.addEventListener('click', function () {
        cat = c.getAttribute('data-filter'); apply(true);
        try {
          var u = new URL(location.href);
          if (cat === '*') u.searchParams.delete('kategori'); else u.searchParams.set('kategori', cat);
          history.replaceState(null, '', u.pathname + u.search + u.hash);
        } catch (e) { }
      });
    });
    $$('[data-view]', bar).forEach(function (b) {
      b.addEventListener('click', function () { setView(b.getAttribute('data-view'), true); });
    });
    function setView(v, save) {
      views.setAttribute('data-mode', v);
      $$('[data-view]', bar).forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-view') === v)); });
      if (save) { try { localStorage.setItem('aktif:view', v); } catch (e) { } }
      apply(save);
    }
    try {
      var q = new URLSearchParams(location.search).get('kategori');
      if (q && chips.some(function (c) { return c.getAttribute('data-filter') === q; })) cat = q;
      var v = localStorage.getItem('aktif:view');
      if (v === 'list' || v === 'grid') views.setAttribute('data-mode', v);
    } catch (e) { }
    setView(views.getAttribute('data-mode'), false);
    if (pd) pd.setOrder(visibleIds);
    if (HAS_ST && !RM) {
      gsap.set(cards, { opacity: 0, y: 24 });
      ScrollTrigger.batch(cards, { start: 'top 92%', once: true, onEnter: function (b) { gsap.to(b, { opacity: 1, y: 0, duration: .8, stagger: .06, ease: 'power3.out', overwrite: true }); } });
    }
  }

  /* ------------------------------------------------------------------ Eskişehir 3D map (after nodusworks.com) */
  function initMap() {
    var root = $('[data-map]'); if (!root || !D.locations || !D.locations.length) return;
    var stage = $('[data-stage]', root), world = $('[data-world]', root), pinsEl = $('[data-pins]', root), panel = $('[data-panel]', root);
    var ui = $('.emap__ui', root), list = $('.locs', panel);
    var MW = D.map.w, MH = D.map.h;
    var DEF = { ax: 54, az: -14, z: 1, tx: 0, ty: 0 };
    var cam = RM ? { ax: 54, az: -14, z: 1, tx: 0, ty: 0 } : { ax: 8, az: 0, z: .9, tx: 0, ty: 0 };
    var tgt = { ax: cam.ax, az: cam.az, z: cam.z, tx: 0, ty: 0 };
    var base = .7, raf = 0, active = null, started = false, drag = null, vel = 0, suppress = false;
    var pins = new Map();

    var placed = [];
    D.locations.slice().sort(function (a, b) { return b.ids.length - a.ids.length; }).forEach(function (l) {
      var L = 0, near = placed.filter(function (p) { return Math.hypot(p.x - l.x, p.y - l.y) < 64; });
      while (near.some(function (p) { return p.L === L; })) L++;
      placed.push({ x: l.x, y: l.y, L: L }); l.L = L;
    });
    D.locations.forEach(function (l) {
      var b = doc.createElement('button');
      b.type = 'button';
      var single = l.ids.length === 1;
      b.className = 'pin' + (l.ids.length < 4 ? ' is-compact' : '') + (single ? ' is-single' : '');
      b.style.cssText = '--x:' + l.x + 'px;--y:' + l.y + 'px;--h:' + (single ? 24 + l.L * 26 : 40 + l.L * 38) + 'px' + (RM ? '' : ';--g:0');
      b.setAttribute('data-k', l.k);
      b.setAttribute('aria-label', l.name + ', ' + l.ids.length + ' proje');
      b.innerHTML = '<span class="pin__ring"></span><span class="pin__base"></span><span class="pin__rod"></span><span class="pin__tag" aria-hidden="true"><span class="pin__name">' + esc(l.short) + '</span><span class="pin__n">' + l.ids.length + '</span></span>';
      pinsEl.appendChild(b);
      pins.set(l.k, { el: b, l: l });
    });
    if (D.office) {
      var s = doc.createElement('div');
      s.className = 'sign';
      s.style.cssText = '--x:' + D.office.x + 'px;--y:' + D.office.y + 'px' + (RM ? '' : ';--g:0');
      s.innerHTML = '<span class="sign__base"></span><span class="sign__stand"><a class="sign__board" href="iletisim.html" aria-label="Aktif İnşaat ofis, iletişim bilgileri"><img src="assets/img/logo.png" width="371" height="112" alt=""></a><i class="sign__post sign__post--l"></i><i class="sign__post sign__post--r"></i></span>';
      pinsEl.appendChild(s);
    }
    var callout = doc.createElement('div');
    callout.className = 'emap__callout'; callout.hidden = true;
    callout.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    ui.appendChild(callout);
    $('.emap__ctrl', root).addEventListener('pointerdown', function (e) { e.stopPropagation(); });

    function fit() {
      var w = stage.clientWidth, h = stage.clientHeight; if (!w) return;
      var fx, fy;
      DEF.ax = w < 700 ? 48 : 54;
      if (w < 700) { base = (w / 1000) * 1.2; fx = 480; fy = 330; }
      else { base = Math.min((w - 40) / 1180, (h - 100) / 520); fx = 490; fy = 330; }
      DEF.tx = MW / 2 - fx; DEF.ty = MH / 2 - fy;
      world.style.setProperty('--zb', (1 / base).toFixed(3));
      if (!active) { tgt.tx = DEF.tx; tgt.ty = DEF.ty; if (!started) { cam.tx = DEF.tx; cam.ty = DEF.ty; } }
      apply(); kick();
    }
    function apply() {
      var z = base * cam.z, st = world.style;
      st.setProperty('--ax', cam.ax.toFixed(2) + 'deg');
      st.setProperty('--az', cam.az.toFixed(2) + 'deg');
      st.setProperty('--bx', (-cam.ax).toFixed(2) + 'deg');
      st.setProperty('--bz', (-cam.az).toFixed(2) + 'deg');
      st.setProperty('--z', z.toFixed(4));
      st.setProperty('--zi', (1 / z).toFixed(4));
      st.setProperty('--tx', cam.tx.toFixed(1) + 'px');
      st.setProperty('--ty', cam.ty.toFixed(1) + 'px');
      root.classList.toggle('is-zoomed', cam.z > 1.45);
    }
    function tick() {
      raf = 0;
      var moving = false;
      ['ax', 'az', 'z', 'tx', 'ty'].forEach(function (k) {
        var d = tgt[k] - cam[k];
        if (Math.abs(d) > (k === 'z' ? .0005 : .02)) { cam[k] += d * (RM ? 1 : .1); moving = true; } else cam[k] = tgt[k];
      });
      if (vel && !drag) {
        tgt.az += vel; vel *= .9;
        if (Math.abs(vel) < .02) vel = 0; else moving = true;
      }
      apply();
      if (moving || drag) raf = requestAnimationFrame(tick);
    }
    function kick() { if (!raf) raf = requestAnimationFrame(tick); }
    function used() { root.classList.add('is-used'); }
    function zoom(d) { tgt.z = clamp(tgt.z * (d > 0 ? 1.35 : 1 / 1.35), .7, 3.2); used(); kick(); }
    function reset() { select(null); tgt.ax = DEF.ax; tgt.az = DEF.az; tgt.z = DEF.z; tgt.tx = DEF.tx; tgt.ty = DEF.ty; vel = 0; kick(); }

    function item(k) { return $('[data-loc="' + k + '"]', panel); }
    function hot(k, on) {
      var p = pins.get(k); if (p) p.el.classList.toggle('is-hot', on);
      var li = item(k); if (li) li.classList.toggle('is-hot', on);
    }
    function showCallout(l) {
      callout.innerHTML = '<div class="emap__callout-top"><div><p class="label">' + l.ids.length + ' proje</p><p class="emap__callout-name">' + esc(l.name) + '</p></div><button class="x" type="button" aria-label="Kapat">' + SVG.close + '</button></div><ul>' +
        l.ids.map(function (id) { var p = BYID.get(id); return '<li><button type="button" data-open="' + id + '"><span>' + esc(ptitle(p)) + '</span><span>' + esc(p.year) + '</span></button></li>'; }).join('') + '</ul>';
      callout.hidden = false;
      $('.x', callout).addEventListener('click', function () { select(null); });
    }
    function select(k) {
      if (active) {
        var o = pins.get(active); if (o) o.el.classList.remove('is-active');
        var oi = item(active); if (oi) { oi.classList.remove('is-active', 'is-open'); $('.loc__btn', oi).setAttribute('aria-expanded', 'false'); }
      }
      if (!k) {
        active = null; callout.hidden = true;
        tgt.tx = DEF.tx; tgt.ty = DEF.ty; if (tgt.z > 1.2) tgt.z = 1;
        kick(); return;
      }
      active = k;
      var p = pins.get(k); p.el.classList.add('is-active');
      var li = item(k);
      if (li) {
        li.classList.add('is-active', 'is-open'); $('.loc__btn', li).setAttribute('aria-expanded', 'true');
        var top = li.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop - 8;
        if (list.scrollTo) list.scrollTo({ top: top, behavior: RM ? 'auto' : 'smooth' }); else list.scrollTop = top;
      }
      tgt.tx = MW / 2 - p.l.x; tgt.ty = MH / 2 - p.l.y; tgt.z = Math.max(tgt.z, 1.6);
      showCallout(p.l);
      used(); kick();
    }

    pins.forEach(function (p, k) {
      p.el.addEventListener('mouseenter', function () { hot(k, true); });
      p.el.addEventListener('mouseleave', function () { hot(k, false); });
      p.el.addEventListener('focus', function () { hot(k, true); });
      p.el.addEventListener('blur', function () { hot(k, false); });
    });
    $$('[data-loc-btn]', panel).forEach(function (b) {
      var k = b.getAttribute('data-loc-btn');
      b.addEventListener('click', function () { if (active === k) select(null); else select(k); });
      b.addEventListener('mouseenter', function () { hot(k, true); });
      b.addEventListener('mouseleave', function () { hot(k, false); });
    });

    stage.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return;
      drag = { x: e.clientX, y: e.clientY, az: tgt.az, ax: tgt.ax, moved: false, id: e.pointerId, type: e.pointerType, lx: e.clientX, lt: performance.now() };
      vel = 0;
    });
    stage.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved) {
        if (Math.hypot(dx, dy) < 6) return;
        if (drag.type === 'touch' && Math.abs(dy) > Math.abs(dx)) { drag = null; return; }
        drag.moved = true;
        try { stage.setPointerCapture(e.pointerId); } catch (x) { }
        stage.classList.add('is-drag'); used();
      }
      tgt.az = drag.az + dx * .25;
      if (drag.type !== 'touch') tgt.ax = clamp(drag.ax - dy * .18, 30, 68);
      var now = performance.now(), dt = Math.max(8, now - drag.lt);
      vel = RM ? 0 : clamp((e.clientX - drag.lx) * .25 * (16.7 / dt), -6, 6);
      drag.lx = e.clientX; drag.lt = now;
      kick();
    });
    function endDrag() {
      if (!drag) return;
      if (drag.moved) { suppress = true; setTimeout(function () { suppress = false; }, 0); stage.classList.remove('is-drag'); }
      drag = null; kick();
    }
    stage.addEventListener('pointerup', endDrag);
    stage.addEventListener('pointercancel', endDrag);
    stage.addEventListener('click', function (e) {
      if (suppress) { e.stopPropagation(); e.preventDefault(); return; }
      var pin = e.target.closest('.pin');
      if (pin) { var k = pin.getAttribute('data-k'); if (active === k) select(null); else select(k); }
    }, true);
    stage.addEventListener('keydown', function (e) {
      var k = e.key, handled = true;
      if (k === 'ArrowLeft') tgt.az -= 10;
      else if (k === 'ArrowRight') tgt.az += 10;
      else if (k === 'ArrowUp') tgt.ax = clamp(tgt.ax - 4, 30, 68);
      else if (k === 'ArrowDown') tgt.ax = clamp(tgt.ax + 4, 30, 68);
      else if (k === '+' || k === '=') zoom(1);
      else if (k === '-' || k === '_') zoom(-1);
      else if (k === '0') reset();
      else if (k === 'Escape' && active) select(null);
      else handled = false;
      if (handled) { e.preventDefault(); used(); kick(); }
    });
    $$('[data-zoom]', root).forEach(function (b) { b.addEventListener('click', function () { zoom(+b.getAttribute('data-zoom')); }); });
    $('[data-reset]', root).addEventListener('click', reset);

    function start() {
      if (started) return; started = true;
      tgt.ax = DEF.ax; tgt.az = DEF.az; tgt.z = DEF.z; tgt.tx = DEF.tx; tgt.ty = DEF.ty;
      if (!RM && HAS_GSAP) {
        var els = Array.from(pins.values()).map(function (p) { return p.el; }).concat($$('.sign', pinsEl));
        gsap.fromTo(els, { '--g': 0 }, { '--g': 1, duration: 1, ease: 'expo.out', stagger: { each: .05, from: 'random' }, delay: .5 });
      } else {
        $$('.pin, .sign', pinsEl).forEach(function (el) { el.style.setProperty('--g', 1); });
      }
      kick();
    }
    new ResizeObserver(fit).observe(stage);
    new IntersectionObserver(function (es) { if (es[0].isIntersecting) start(); }, { threshold: .3 }).observe(stage);
    fit(); paintSeen();
  }

  /* ------------------------------------------------------------------ kurumsal scroll-spy */
  function initSpy() {
    var links = $$('[data-spy]'); if (!links.length) return;
    var byId = new Map(links.map(function (a) { return [a.getAttribute('data-spy'), a]; }));
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (en) {
        if (!en.isIntersecting) return;
        links.forEach(function (a) { a.classList.remove('is-active'); });
        var a = byId.get(en.target.id); if (a) a.classList.add('is-active');
      });
    }, { rootMargin: '-40% 0px -55% 0px' });
    byId.forEach(function (a, id) { var t = doc.getElementById(id); if (t) io.observe(t); });
    links[0].classList.add('is-active');
  }

  /* ------------------------------------------------------------------ iletişim: copy + click-to-load map */
  function initContact() {
    $$('[data-copy]').forEach(function (b) {
      b.addEventListener('click', function () {
        var text = b.getAttribute('data-copy');
        function done(ok) {
          if (!ok) return;
          var old = b.innerHTML;
          b.classList.add('is-done'); b.innerHTML = SVG.check + ' Kopyalandı';
          setTimeout(function () { b.classList.remove('is-done'); b.innerHTML = old; }, 1600);
        }
        function fallback() {
          var ta = doc.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', '');
          ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0'; doc.body.appendChild(ta); ta.select();
          var ok = false; try { ok = doc.execCommand('copy'); } catch (e) { }
          ta.remove(); done(ok);
        }
        if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(function () { done(true); }, fallback);
        else fallback();
      });
    });
    var gm = $('[data-gmap]');
    if (gm) {
      $('[data-gmap-load]', gm).addEventListener('click', function () {
        var f = doc.createElement('iframe');
        f.src = gm.getAttribute('data-src');
        f.title = 'Aktif İnşaat ofis konumu, Google Haritalar';
        f.referrerPolicy = 'no-referrer-when-downgrade';
        f.allowFullscreen = true;
        gm.appendChild(f); gm.classList.add('is-live');
      });
    }
  }

  /* ------------------------------------------------------------------ boot */
  function main() {
    $$('[data-year]').forEach(function (el) { el.textContent = new Date().getFullYear(); });
    initHeader();
    var hero = $('[data-hero]');
    var grid = hero ? PerspectiveGrid(hero) : null;
    if (hero) initSlides(hero);
    $$('[data-grid-flat]').forEach(function (c) { FlatGrid(c); });
    initFooterLogo();
    var pd = initDialog();
    initRefs(pd);
    initMap();
    initSpy();
    initContact();
    var top = $('[data-top]');
    if (top) top.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: RM ? 'auto' : 'smooth' }); });
    intro(function () {
      heroIn(grid);
      initReveals();
      initRoll();
      openFromHash(pd);
    });
    window.addEventListener('hashchange', function () { openFromHash(pd); });
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', main); else main();
})();
