/* Спільна логіка сцени: фарби, гори, згладжування ліній, параметри сяйва. */
(function () {
  'use strict';
  var K = (window.K = {});

  K.HZ = 0.72; // лінія горизонту (частка висоти від верху)

  function hsl2rgb(h, s, l) {
    h = (((h % 360) + 360) % 360) / 360;
    function f(n) {
      var k = (n + h * 12) % 12;
      var a = s * Math.min(l, 1 - l);
      return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    }
    return [f(0), f(8), f(4)];
  }
  function toHex(rgb) {
    return '#' + rgb.map(function (v) {
      var x = Math.max(0, Math.min(255, Math.round(v * 255))).toString(16);
      return x.length < 2 ? '0' + x : x;
    }).join('');
  }
  K.hsl2rgb = hsl2rgb;
  K.toHex = toHex;

  K.GROUPS = ['Основні', 'Складні неприємні', 'Складні приємні'];

  // aur: [відтінок, насиченість, світлість] — лише для темних фарб (образа, страх, сум, заздрість),
  // які на нічному небі зникли б. Світлі й яскраві фарби світяться своїм справжнім кольором.
  K.PAINTS = [
    { id: 'joy', name: 'радість', color: '#FFE14D', g: 0 },
    { id: 'sad', name: 'сум', color: '#2456C9', g: 0, aur: [222, 0.74, 0.56] },
    { id: 'anger', name: 'злість', color: '#E8352B', g: 0 },
    { id: 'fear', name: 'страх', color: '#4B2580', g: 0, aur: [267, 0.62, 0.58] },
    { id: 'hurt', name: 'образа', color: '#8A1538', g: 1, aur: [350, 0.66, 0.44] },
    { id: 'envy', name: 'заздрість', color: '#1F7A3A', g: 1, aur: [138, 0.6, 0.48] },
    { id: 'shame', name: 'сором', color: '#E0287D', g: 1 },
    { id: 'disap', name: 'розчарування', color: '#A9BCD0', g: 1 },
    { id: 'pride', name: 'гордість', color: '#B8860B', g: 2 },
    { id: 'grat', name: 'вдячність', color: '#FFB99A', g: 2 },
    { id: 'relief', name: 'полегшення', color: '#9BEADF', g: 2 },
    { id: 'excite', name: 'захоплення', color: '#FF8A1E', g: 2 }
  ];

  // Вільні яскраві відтінки для «своєї фарби»
  K.CUSTOM_POOL = [
    { color: '#7CFF4F' }, { color: '#00D9FF' }, { color: '#C77DFF' },
    { color: '#FF5EC4' }, { color: '#3DFFB0' }, { color: '#F2FF5E' }
  ];

  function hex2rgb(h) {
    h = h.replace('#', '');
    return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255];
  }
  function hueOf(rgb) {
    var r = rgb[0], g = rgb[1], b = rgb[2], mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (!d) return 0;
    var h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return (h * 60 + 360) % 360;
  }
  K.hex2rgb = hex2rgb;

  K.getPaint = function (id, custom) {
    for (var i = 0; i < K.PAINTS.length; i++) if (K.PAINTS[i].id === id) return K.PAINTS[i];
    if (custom) for (var j = 0; j < custom.length; j++) if (custom[j].id === id) return custom[j];
    return null;
  };
  K.aurRgb = function (p) {
    if (!p._rgb) p._rgb = p.aur ? hsl2rgb(p.aur[0], p.aur[1], p.aur[2]) : hex2rgb(p.color);
    return p._rgb;
  };
  K.aurHex = function (p) {
    if (!p._hex) p._hex = toHex(K.aurRgb(p));
    return p._hex;
  };
  K.hueOf = function (p) { return hueOf(p.aur ? hsl2rgb(p.aur[0], p.aur[1], p.aur[2]) : hex2rgb(p.color)); };
  // Легке вирівнювання яскравості: сині й фіолетові на око темніші за жовті
  K.lumComp = function (p) {
    var c = K.aurRgb(p);
    var lum = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    return Math.max(0.85, Math.min(1.35, 0.5 / Math.max(lum, 0.05)));
  };

  K.pickCustomColor = function (usedPaints) {
    var best = K.CUSTOM_POOL[0], bestD = -1;
    K.CUSTOM_POOL.forEach(function (c) {
      var d = 999, hc = hueOf(hex2rgb(c.color));
      usedPaints.forEach(function (p) {
        if (!p) return;
        var dh = Math.abs(hc - K.hueOf(p)) % 360;
        if (dh > 180) dh = 360 - dh;
        if (p.color && p.color.toUpperCase() === c.color) dh = -1;
        d = Math.min(d, dh);
      });
      if (d > bestD) { bestD = d; best = c; }
    });
    return best;
  };

  // ---------- Гори ----------
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  K.rand = mulberry32;
  K.MTN_N = 512;
  function ridge(seed, base, amp) {
    var r = mulberry32(seed);
    var fr = [1.1, 2.3, 4.6, 9.4, 19, 38], am = [1, 0.65, 0.38, 0.2, 0.1, 0.05];
    var comps = fr.map(function (f, i) {
      return { f: f * (0.85 + r() * 0.3), p: r() * Math.PI * 2, a: am[i], pointy: i >= 1 };
    });
    var N = K.MTN_N, raw = new Float32Array(N), mn = 1e9, mx = -1e9;
    for (var i = 0; i < N; i++) {
      var x = i / (N - 1), h = 0;
      comps.forEach(function (c) {
        h += c.a * (c.pointy ? 1 - Math.abs(Math.sin(Math.PI * c.f * x + c.p)) : 0.5 + 0.5 * Math.sin(2 * Math.PI * c.f * x + c.p));
      });
      raw[i] = h; mn = Math.min(mn, raw[i]); mx = Math.max(mx, raw[i]);
    }
    var out = new Float32Array(N);
    for (var j = 0; j < N; j++) out[j] = base - amp * Math.pow(Math.max(0, (raw[j] - mn) / (mx - mn)), 1.15);
    return out;
  }
  K.RIDGES = [ridge(11, 0.625, 0.15), ridge(23, 0.68, 0.11), ridge(37, 0.726, 0.08)];
  K.ridgeAt = function (l, x) {
    var a = K.RIDGES[l], f = Math.max(0, Math.min(1, x)) * (K.MTN_N - 1), i = Math.floor(f), t = f - i;
    return i >= K.MTN_N - 1 ? a[K.MTN_N - 1] : a[i] * (1 - t) + a[i + 1] * t;
  };
  K.mountainPath = function (ctx, l, W, H) {
    ctx.beginPath();
    ctx.moveTo(0, H);
    var steps = Math.min(400, Math.max(80, Math.round(W / 3)));
    for (var i = 0; i <= steps; i++) {
      var x = i / steps;
      ctx.lineTo(x * W, K.ridgeAt(l, x) * H);
    }
    ctx.lineTo(W, H);
    ctx.closePath();
  };

  // ---------- Сіре небо (2D, для малювання і прев'ю) ----------
  var grainTile = null;
  function getGrain() {
    if (grainTile) return grainTile;
    var c = document.createElement('canvas');
    c.width = c.height = 128;
    var x = c.getContext('2d'), d = x.createImageData(128, 128), r = mulberry32(7);
    for (var i = 0; i < d.data.length; i += 4) {
      var v = r() < 0.5 ? 0 : 255;
      d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
      d.data[i + 3] = Math.floor(r() * 60);
    }
    x.putImageData(d, 0, 0);
    grainTile = c;
    return c;
  }
  // ctx уже масштабований: одиниці — CSS-пікселі
  K.drawGray = function (ctx, W, H) {
    var hz = K.HZ * H;
    var g = ctx.createLinearGradient(0, 0, 0, hz);
    g.addColorStop(0, '#666E80');
    g.addColorStop(1, '#7A8293');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, hz + 1);
    var lg = ctx.createLinearGradient(0, hz, 0, H);
    lg.addColorStop(0, '#5E6474');
    lg.addColorStop(1, '#4E5463');
    ctx.fillStyle = lg;
    ctx.fillRect(0, hz, W, H - hz);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, hz);
    ctx.clip();
    var cols = ['#5A6172', '#4B5162', '#3D424F'];
    for (var l = 0; l < 3; l++) {
      K.mountainPath(ctx, l, W, H);
      ctx.fillStyle = cols[l];
      ctx.fill();
    }
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = ctx.createPattern(getGrain(), 'repeat');
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  };

  // ---------- Згладжування лінії дитини ----------
  var M = 96;
  K.M = M;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  K.clamp = clamp;

  function catmull(ctrl, count) {
    var out = [], C = ctrl.length;
    for (var i = 0; i < count; i++) {
      var t = (i / (count - 1)) * (C - 1), k = Math.min(C - 2, Math.floor(t)), f = t - k;
      var p0 = ctrl[Math.max(0, k - 1)], p1 = ctrl[k], p2 = ctrl[k + 1], p3 = ctrl[Math.min(C - 1, k + 2)];
      var f2 = f * f, f3 = f2 * f;
      out.push([
        0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * f + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * f2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * f3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * f + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * f2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * f3)
      ]);
    }
    return out;
  }

  // Будь-які каракулі -> плавна крива y(x), як справжня дуга сяйва
  K.fitStroke = function (flat, aspect) {
    var n = flat.length / 2, i;
    var minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, sx = 0, sy = 0;
    for (i = 0; i < n; i++) {
      var x = flat[2 * i], y = flat[2 * i + 1];
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      sx += x; sy += y;
    }
    var mx = sx / n, my = sy / n, span = maxX - minX, pts;
    var yLo = 0.12, yHi = K.HZ - 0.1;
    if (span * aspect < 0.12) {
      var w = clamp((maxY - minY) * 0.9, 0.18, 0.45) / aspect;
      w = Math.min(w, 0.9);
      var cx = clamp(mx, 0.04 + w / 2, 0.96 - w / 2), ph = mx * 13;
      pts = [];
      for (i = 0; i < M; i++) {
        var u = i / (M - 1);
        pts.push([cx - w / 2 + u * w, my + 0.02 * Math.sin(u * Math.PI * 2 + ph)]);
      }
    } else {
      var plen = 0;
      for (i = 1; i < n; i++) {
        var ddx = (flat[2 * i] - flat[2 * i - 2]) * aspect, ddy = flat[2 * i + 1] - flat[2 * i - 1];
        plen += Math.sqrt(ddx * ddx + ddy * ddy);
      }
      var messy = plen / (span * aspect) > 2.2;
      var B = messy ? Math.round(clamp(span * aspect * 8, 5, 10)) : Math.round(clamp(span * aspect * 18, 8, 24));
      var passes = messy ? 4 : 2;
      var acc = new Float64Array(B), cnt = new Float64Array(B);
      for (i = 0; i < n; i++) {
        var b = Math.min(B - 1, Math.floor(((flat[2 * i] - minX) / span) * B));
        acc[b] += flat[2 * i + 1]; cnt[b] += 1;
      }
      var ys = [], known = [];
      for (i = 0; i < B; i++) { if (cnt[i]) { ys[i] = acc[i] / cnt[i]; known.push(i); } }
      for (i = 0; i < B; i++) {
        if (cnt[i]) continue;
        var lo = -1, hi = -1;
        for (var a = 0; a < known.length; a++) {
          if (known[a] < i) lo = known[a];
          if (known[a] > i && hi < 0) hi = known[a];
        }
        if (lo < 0) ys[i] = ys[hi];
        else if (hi < 0) ys[i] = ys[lo];
        else ys[i] = ys[lo] + ((ys[hi] - ys[lo]) * (i - lo)) / (hi - lo);
      }
      for (var pass = 0; pass < passes; pass++) {
        var sm = ys.slice();
        for (i = 0; i < B; i++) sm[i] = (ys[Math.max(0, i - 1)] + 2 * ys[i] + ys[Math.min(B - 1, i + 1)]) / 4;
        ys = sm;
      }
      var ctrl = [[minX, ys[0]]];
      for (i = 0; i < B; i++) ctrl.push([minX + ((i + 0.5) / B) * span, ys[i]]);
      ctrl.push([maxX, ys[B - 1]]);
      pts = catmull(ctrl, M);
    }
    var out = new Float32Array(M * 2), s = new Float32Array(M), acc2 = 0;
    for (i = 0; i < M; i++) {
      out[2 * i] = pts[i][0];
      out[2 * i + 1] = clamp(pts[i][1], yLo, yHi);
      if (i > 0) {
        var dx = (out[2 * i] - out[2 * i - 2]) * aspect, dy = out[2 * i + 1] - out[2 * i - 1];
        acc2 += Math.sqrt(dx * dx + dy * dy);
      }
      s[i] = acc2;
    }
    return { pts: out, s: s };
  };

  // Вільна смуга неба для автоматичної лінії
  K.findFreeY = function (strokes) {
    var best = 0.3, bestD = -1;
    for (var y = 0.16; y <= 0.56; y += 0.02) {
      var d = 1;
      strokes.forEach(function (st) {
        for (var i = 1; i < st.pts.length; i += 2) d = Math.min(d, Math.abs(st.pts[i] - y));
      });
      d += Math.random() * 0.01;
      if (d > bestD) { bestD = d; best = y; }
    }
    return best;
  };
  K.autoStroke = function (y) {
    var out = [], sh = (Math.random() - 0.5) * 0.16, ph = Math.random() * 6.28;
    for (var i = 0; i < 40; i++) {
      var u = i / 39;
      out.push(+(0.18 + sh + u * 0.64).toFixed(4), +(y + 0.035 * Math.sin(u * Math.PI * 2.4 + ph)).toFixed(4));
    }
    return out;
  };

  // Порахувати «найбільшу фарбу» і порядок легенди
  K.rank = function (strokes, sel) {
    var cnt = {};
    strokes.forEach(function (s) { cnt[s.p] = (cnt[s.p] || 0) + 1; });
    var arr = sel.map(function (s, i) {
      return { id: s.id, amount: s.amount, lines: cnt[s.id] || 0, score: s.amount * 2 + (cnt[s.id] || 0), i: i };
    });
    arr.sort(function (a, b) {
      return b.score - a.score || b.amount - a.amount || b.lines - a.lines || a.i - b.i;
    });
    return arr;
  };

  // y кривої в точці x (згладжені криві йдуть зліва направо)
  function yAt(pts, x) {
    var n = pts.length / 2;
    if (x <= pts[0]) return pts[1];
    for (var i = 1; i < n; i++) {
      if (pts[2 * i] >= x) {
        var x0 = pts[2 * i - 2], x1 = pts[2 * i], f = x1 > x0 ? (x - x0) / (x1 - x0) : 0;
        return pts[2 * i - 1] + (pts[2 * i + 1] - pts[2 * i - 1]) * f;
      }
    }
    return pts[2 * n - 1];
  }
  function arc(pts, aspect) {
    var s = new Float32Array(M), acc = 0;
    for (var i = 1; i < M; i++) {
      var dx = (pts[2 * i] - pts[2 * i - 2]) * aspect, dy = pts[2 * i + 1] - pts[2 * i - 1];
      acc += Math.sqrt(dx * dx + dy * dy);
      s[i] = acc;
    }
    return s;
  }
  // Лінії однієї фарби ближче ~40 px зливаються в одну ширшу стрічку
  function mergeClose(fits, aspect, cssH) {
    var lim = 40 / Math.max(200, cssH || 700), merged = true;
    fits = fits.map(function (f) { return { pts: f.pts, n: 1 }; });
    while (merged) {
      merged = false;
      for (var i = 0; i < fits.length && !merged; i++) {
        for (var j = i + 1; j < fits.length && !merged; j++) {
          var A = fits[i].pts, B = fits[j].pts;
          var a0 = A[0], a1 = A[2 * M - 2], b0 = B[0], b1 = B[2 * M - 2];
          var lo = Math.max(a0, b0), hi = Math.min(a1, b1);
          if (hi - lo < 0.5 * Math.min(a1 - a0, b1 - b0)) continue;
          var d = 0;
          for (var k = 0; k < 12; k++) {
            var x = lo + ((k + 0.5) / 12) * (hi - lo);
            d += Math.abs(yAt(A, x) - yAt(B, x));
          }
          if (d / 12 > lim) continue;
          var x0 = Math.min(a0, b0), x1 = Math.max(a1, b1), out = new Float32Array(M * 2);
          var wa = fits[i].n, wb = fits[j].n;
          for (k = 0; k < M; k++) {
            var xx = x0 + (k / (M - 1)) * (x1 - x0), inA = xx >= a0 && xx <= a1, inB = xx >= b0 && xx <= b1;
            out[2 * k] = xx;
            out[2 * k + 1] = inA && inB ? (yAt(A, xx) * wa + yAt(B, xx) * wb) / (wa + wb) : inA ? yAt(A, xx) : yAt(B, xx);
          }
          fits[i] = { pts: out, n: wa + wb };
          fits.splice(j, 1);
          merged = true;
        }
      }
    }
    return fits.map(function (f) { return { pts: f.pts, s: arc(f.pts, aspect), n: f.n }; });
  }

  K.buildRibbons = function (strokes, sel, getPaint, aspect, cssH) {
    var rank = K.rank(strokes, sel), info = {};
    rank.forEach(function (r) { info[r.id] = r; });
    var topId = rank.length ? rank[0].id : null;
    var groups = {}, order = [];
    strokes.forEach(function (st) {
      if (!getPaint(st.p) || !info[st.p]) return;
      if (!groups[st.p]) { groups[st.p] = []; order.push(st.p); }
      groups[st.p].push(K.fitStroke(st.pts, aspect));
    });
    var list = [];
    order.forEach(function (id) {
      mergeClose(groups[id], aspect, cssH).forEach(function (f) { list.push({ id: id, f: f }); });
    });
    // чим більше стрічок, тим тьмяніша кожна (1–2 стрічки — без змін)
    var norm = Math.min(1, Math.sqrt(2 / Math.max(1, list.length)));
    var ribbons = list.map(function (it, idx) {
      var p = getPaint(it.id), r = info[it.id], top = it.id === topId, a = r.amount;
      var rnd = K.rand(1000 + idx * 7919), extra = Math.min(2, it.f.n - 1);
      return {
        pts: it.f.pts, s: it.f.s,
        col: K.aurRgb(p),
        height: (top ? 0.4 : [0.25, 0.29, 0.33][a - 1]) * (1 + 0.1 * extra),
        intensity: (top ? 1.05 : [0.62, 0.74, 0.86][a - 1]) * K.lumComp(p) * norm * (1 + 0.2 * extra),
        thick: (top ? 1.3 : 1) * (1 + 0.35 * extra),
        seed: rnd() * 10 + 1,
        speed: 0.65 + rnd() * 0.7,
        fold: [0.22 + rnd() * 0.2, 0.58 + rnd() * 0.22, 0.06 + rnd() * 0.03, (0.008 + rnd() * 0.01)],
        top: top, paint: it.id
      };
    });
    // найбільша фарба малюється останньою (зверху)
    ribbons.sort(function (a, b) { return (a.top ? 1 : 0) - (b.top ? 1 : 0); });
    return { ribbons: ribbons, topId: topId, rank: rank };
  };

  function sstep(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  K.sstep = sstep;
  // Точка стрічки в момент t — так само, як у вершинному шейдері WebGL
  // повертає [x, y, висота завіси (частка висоти картини), звуження на кінцях, складка]
  K.ribbonPoint = function (r, i, t0, aspect, grow) {
    var M = K.M, u = i / (M - 1), s = r.s[i], t = t0 * r.speed, sd = r.seed, f = r.fold;
    var x = r.pts[2 * i], y = r.pts[2 * i + 1];
    x += (0.006 * Math.sin(s * 4.0 + t * 0.29 + sd)) / aspect;
    y += 0.012 * Math.sin(s * 4.3 + t * 0.31 + sd * 6.0) + 0.007 * Math.sin(s * 9.7 - t * 0.43 + sd * 3.0);
    var q1 = (u - f[0]) / f[2], q2 = (u - f[1]) / f[2];
    var fold = Math.exp(-q1 * q1) + 0.7 * Math.exp(-q2 * q2);
    y += f[3] * fold * (0.6 + 0.4 * Math.sin(t * 0.37 + sd * 4.0));
    var taper = sstep(0, 0.18, u) * (1 - sstep(0.82, 1, u));
    var g = sstep(0, 1, grow);
    var hm = 0.85 + 0.18 * Math.sin(s * 2.7 + t * 0.12 + sd) + 0.1 * Math.sin(s * 6.1 - t * 0.09 + sd * 2.0);
    var h = r.height * (0.12 + 0.88 * g) * hm * (0.2 + 0.8 * taper);
    return [x, y, h, taper, fold];
  };
})();
