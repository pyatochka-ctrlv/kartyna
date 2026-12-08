/* Запасний рендер на Canvas 2D: шари градієнтних променів з розмиттям. */
(function () {
  'use strict';

  var QUALITY = [
    { dpr: 1.5, aur: 0.5, step: 1, strips: 28 },
    { dpr: 1.0, aur: 0.45, step: 2, strips: 20 },
    { dpr: 0.75, aur: 0.35, step: 3, strips: 14 }
  ];

  function mk(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(2, Math.round(w));
    c.height = Math.max(2, Math.round(h));
    return c;
  }
  function h11(n, seed) {
    var x = Math.sin(n * 12.9898 + seed * 7.13) * 43758.5453;
    return x - Math.floor(x);
  }
  function n11(x, seed) {
    var i = Math.floor(x), f = x - i;
    f = f * f * (3 - 2 * f);
    return h11(i, seed) * (1 - f) + h11(i + 1, seed) * f;
  }
  function sstep(a, b, x) {
    var t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }
  function rgba(c, a) {
    return 'rgba(' + Math.round(c[0] * 255) + ',' + Math.round(c[1] * 255) + ',' + Math.round(c[2] * 255) + ',' + a + ')';
  }

  function R2D(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    if (!this.ctx) throw new Error('Canvas 2D недоступний');
    this.kind = '2d';
    this.level = 0; this.q = QUALITY[0];
    this.ribbons = [];
    this.cssW = 1; this.cssH = 1;
  }

  R2D.prototype.setQuality = function (l) {
    this.level = Math.max(0, Math.min(QUALITY.length - 1, l));
    this.q = QUALITY[this.level];
    this.resize(this.cssW, this.cssH);
  };

  R2D.prototype.resize = function (cssW, cssH) {
    this.cssW = cssW; this.cssH = cssH;
    var dpr = Math.min(window.devicePixelRatio || 1, this.q.dpr);
    this.setSize(Math.round(cssW * dpr), Math.round(cssH * dpr), dpr, this.q);
  };

  R2D.prototype.setSize = function (W, H, px, q) {
    this.canvas.width = W; this.canvas.height = H;
    this.W = W; this.H = H; this.px = px; this.curQ = q;
    var hz = K.HZ * H, rnd = K.rand(99), i;

    // Статичне небо
    var bg = (this.bg = mk(W, H)), b = bg.getContext('2d');
    var g = b.createLinearGradient(0, 0, 0, hz);
    g.addColorStop(0, '#070B1F');
    g.addColorStop(1, '#14204A');
    b.fillStyle = g;
    b.fillRect(0, 0, W, H);
    // Чумацький Шлях
    b.globalCompositeOperation = 'lighter';
    for (i = 0; i < 60; i++) {
      var t = rnd(), x = (-0.1 + t * 1.2) * W, y = (0.66 - t * 0.62) * H + (rnd() - 0.5) * 0.08 * H;
      var r = (0.04 + rnd() * 0.07) * H;
      var rg = b.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, 'rgba(110,120,170,0.05)');
      rg.addColorStop(1, 'rgba(110,120,170,0)');
      b.fillStyle = rg;
      b.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    // Зорі
    var area = (W * H) / (px * px), n = Math.round(Math.max(250, Math.min(900, area / 1100)));
    this.stars = [];
    for (i = 0; i < n; i++) {
      var sy = rnd() * hz * 0.98, sx = rnd() * W, br = rnd();
      var st = { x: sx, y: sy, r: (0.5 + br * br * 1.2) * px, a: 0.25 + br * br * 0.75, w: 0.7 + rnd() * 2.5, p: rnd() * 6.28 };
      b.fillStyle = 'rgba(230,236,255,' + st.a * 0.6 * (1 - Math.max(0, (sy / hz - 0.75) * 3)) + ')';
      b.beginPath(); b.arc(sx, sy, st.r, 0, 6.283); b.fill();
      if (i % 4 === 0) this.stars.push(st);
    }
    b.globalCompositeOperation = 'source-over';

    // Гори
    var mt = (this.mtn = mk(W, H)), m = mt.getContext('2d');
    m.save(); m.beginPath(); m.rect(0, 0, W, hz); m.clip();
    ['#0F1430', '#080B19', '#020306'].forEach(function (c, l) {
      K.mountainPath(m, l, W, H);
      m.fillStyle = c;
      m.fill();
    });
    m.restore();

    this.aurC = mk(W * q.aur, H * q.aur);
    this.bloomC = mk(W / 10, H / 10);
  };

  R2D.prototype.setRibbons = function (list) {
    this.ribbons = list;
    var avg = [0, 0, 0], tot = 0;
    list.forEach(function (r) {
      var low = [Math.min(1, r.col[0] * 1.18), Math.min(1, r.col[1] * 1.18), Math.min(1, r.col[2] * 1.18)];
      // промінь: найяскравіший низ, далі насичений колір, що згасає вгору
      var c = mk(32, 256), x = c.getContext('2d');
      var lg = x.createLinearGradient(0, 256, 0, 0);
      lg.addColorStop(0, rgba(low, 1));
      lg.addColorStop(0.12, rgba(r.col, 0.75));
      lg.addColorStop(0.4, rgba(r.col, 0.38));
      lg.addColorStop(0.75, rgba(r.col, 0.12));
      lg.addColorStop(1, rgba(r.col, 0));
      x.fillStyle = lg;
      x.fillRect(0, 0, 32, 256);
      // м'які боки, щоб сусідні промені зливались без смуг
      var hg = x.createLinearGradient(0, 0, 32, 0);
      hg.addColorStop(0, 'rgba(0,0,0,0)');
      hg.addColorStop(0.5, 'rgba(0,0,0,1)');
      hg.addColorStop(1, 'rgba(0,0,0,0)');
      x.globalCompositeOperation = 'destination-in';
      x.fillStyle = hg;
      x.fillRect(0, 0, 32, 256);
      r.sprite = c;
      // коротке згасання під лінією
      var d = mk(32, 32), y = d.getContext('2d');
      var dg = y.createLinearGradient(0, 0, 0, 32);
      dg.addColorStop(0, rgba(low, 0.9));
      dg.addColorStop(1, rgba(low, 0));
      y.fillStyle = dg;
      y.fillRect(0, 0, 32, 32);
      var hg2 = y.createLinearGradient(0, 0, 32, 0);
      hg2.addColorStop(0, 'rgba(0,0,0,0)');
      hg2.addColorStop(0.5, 'rgba(0,0,0,1)');
      hg2.addColorStop(1, 'rgba(0,0,0,0)');
      y.globalCompositeOperation = 'destination-in';
      y.fillStyle = hg2;
      y.fillRect(0, 0, 32, 32);
      r.below = d;
      for (var k = 0; k < 3; k++) avg[k] += r.col[k] * r.intensity;
      tot += r.intensity;
    });
    this.avg = tot ? rgba([avg[0] / tot, avg[1] / tot, avg[2] / tot], 1) : null;
  };

  R2D.prototype.render = function (t, grows) {
    var q = this.curQ, W = this.W, H = this.H, ctx = this.ctx, i, k;
    var A = this.aurC, a = A.getContext('2d'), AW = A.width, AH = A.height, aspect = W / H;
    a.globalCompositeOperation = 'source-over';
    a.globalAlpha = 1;
    a.clearRect(0, 0, AW, AH);
    a.globalCompositeOperation = 'lighter';
    a.lineCap = 'round'; a.lineJoin = 'round';
    var M = K.M;
    var cssPx = AH / this.cssH * (this.H / H);
    for (k = 0; k < this.ribbons.length; k++) {
      var r = this.ribbons[k], g0 = grows ? grows[k] : 1;
      if (g0 === undefined) g0 = 1;
      if (g0 <= 0) continue;
      var g = K.sstep(0, 1, g0), P = [];
      for (i = 0; i < M; i++) P.push(K.ribbonPoint(r, i, t, aspect, g0));
      var spacing = Math.abs((P[M - 1][0] - P[0][0]) * AW) / M * q.step;
      var rw = Math.max(4, spacing * 4), st = t * r.speed, rayF = this.cssH / 60;
      var thick = r.thick || 1;
      for (i = 0; i < M; i += q.step) {
        var u = i / (M - 1), s = r.s[i], pt = P[i];
        var rv = 1 - sstep(g0 * 0.62 - 0.08, g0 * 0.62 + 0.02, Math.abs(u - 0.5));
        // рідкі широкі м'які промені, яскравість не нижче 0.6
        var ray = sstep(0.2, 0.95, n11(s * rayF + st * 0.16, r.seed) * 0.65 + n11(s * rayF * 0.43 - st * 0.1 + 3, r.seed) * 0.35);
        var lenMod = 0.8 + 0.2 * n11(s * 2.2 + st * 0.05 + r.seed * 5, r.seed);
        var base = r.intensity * g * rv * pt[3] * lenMod;
        if (base < 0.01) continue;
        var X = pt[0] * AW, Y = pt[1] * AH, h = pt[2] * AH;
        var top = 0.55 + 0.45 * ray;
        a.globalAlpha = Math.min(1, base * (0.6 + 0.4 * ray) * 0.26);
        a.drawImage(r.sprite, X - rw / 2, Y - h * top, rw, h * top);
        a.globalAlpha = Math.min(1, base * 0.3);
        a.drawImage(r.sprite, X - rw / 2, Y - h * 0.16 * thick, rw, h * 0.16 * thick);
        a.globalAlpha = Math.min(1, base * 0.3);
        a.drawImage(r.below, X - rw / 2, Y, rw, 18 * thick * cssPx);
      }
    }
    a.globalAlpha = 1;

    var hz = Math.round(K.HZ * H);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(this.bg, 0, 0);
    // мерехтіння
    ctx.fillStyle = '#EEF2FF';
    for (i = 0; i < this.stars.length; i++) {
      var st = this.stars[i], tw = 0.5 + 0.5 * Math.sin(t * st.w + st.p);
      ctx.globalAlpha = st.a * tw * 0.6;
      ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // сяйво + світіння
    var B = this.bloomC, bx = B.getContext('2d');
    bx.globalCompositeOperation = 'copy';
    bx.drawImage(A, 0, 0, B.width, B.height);
    ctx.globalCompositeOperation = 'lighter';
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(A, 0, 0, W, H);
    ctx.globalAlpha = 0.55;
    ctx.drawImage(B, 0, 0, W, H);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(this.mtn, 0, 0);
    // відблиск на верхівках найближчих гір
    if (this.avg && this.ribbons.length) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, W, hz); ctx.clip();
      K.mountainPath(ctx, 2, W, H);
      ctx.strokeStyle = this.avg;
      ctx.globalAlpha = 0.18 * (grows ? Math.max.apply(null, grows.concat([0])) : 1);
      ctx.lineWidth = 1.6 * this.px;
      ctx.stroke();
      ctx.restore();
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    // озеро
    var lg = ctx.createLinearGradient(0, hz, 0, H);
    lg.addColorStop(0, '#081030');
    lg.addColorStop(1, '#020308');
    ctx.fillStyle = lg;
    ctx.fillRect(0, hz, W, H - hz);
    var S = q.strips, sh = Math.ceil((H - hz) / S);
    ctx.globalAlpha = 0.4;
    for (i = 0; i < S; i++) {
      var y0 = hz + i * sh, sy = hz - (i + 1) * sh;
      if (sy < 0) break;
      var dx = Math.sin(i * 0.9 + t * 1.3) * (1 + i * 0.25) * this.px;
      ctx.save();
      ctx.translate(dx, y0 + sh);
      ctx.scale(1, -1);
      ctx.drawImage(this.canvas, 0, sy, W, sh, 0, 0, W, sh);
      ctx.restore();
    }
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.45;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, hz, W, H - hz); ctx.clip();
    ctx.translate(0, hz);
    ctx.scale(1, -0.48);
    ctx.translate(0, -hz);
    ctx.globalAlpha = 0.28;
    ctx.drawImage(A, 0, 0, W, H);
    ctx.globalAlpha = 0.45;
    ctx.drawImage(B, 0, 0, W, H);
    ctx.restore();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  };

  R2D.prototype.snapshot = function (w, h, t, grows, draw) {
    var px = this.px;
    this.setSize(w, h, h / this.cssH, QUALITY[0]);
    this.setRibbons(this.ribbons);
    this.render(t, grows);
    draw(this.canvas);
    this.px = px;
    this.resize(this.cssW, this.cssH);
    this.render(t, grows);
  };

  window.Fallback2D = R2D;
})();
