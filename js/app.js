/* «Моя прихована картина» — інтерфейс, малювання, реставрація, збереження. */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var KEY = 'kartyna-v1';
  var AMOUNTS = ['трохи', 'помірно', 'багато'];
  var DEFAULT_TITLE = 'Моя прихована картина';

  // ---------- Стан ----------
  function fresh() {
    return { screen: 'intro', sel: [], custom: [], strokes: [], active: null, restored: false, title: '', privHidden: false };
  }
  function load() {
    try {
      var o = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (o && Array.isArray(o.sel) && Array.isArray(o.strokes)) {
        var s = fresh();
        for (var k in s) if (o[k] !== undefined) s[k] = o[k];
        return s;
      }
    } catch (e) { /* пошкоджені дані — почнемо спочатку */ }
    return fresh();
  }
  var S = load();
  var saveTimer = 0;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 120);
  }
  function saveNow() {
    clearTimeout(saveTimer);
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* приватний режим */ }
  }
  window.addEventListener('pagehide', saveNow);

  function paint(id) { return K.getPaint(id, S.custom); }
  function selOf(id) {
    for (var i = 0; i < S.sel.length; i++) if (S.sel[i].id === id) return S.sel[i];
    return null;
  }
  function amountOf(id) { var s = selOf(id); return s ? s.amount : 2; }

  // ---------- Дрібниці інтерфейсу ----------
  var toastTimer = 0;
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2200);
  }
  function confirmBox(text, okLabel, cancelLabel) {
    return new Promise(function (resolve) {
      var m = $('modal'), ok = $('modalOk'), no = $('modalCancel');
      $('modalText').textContent = text;
      ok.textContent = okLabel || 'Так';
      no.textContent = cancelLabel || 'Скасувати';
      m.hidden = false;
      ok.focus();
      function done(v) {
        m.hidden = true;
        ok.onclick = no.onclick = m.onclick = null;
        document.removeEventListener('keydown', onKey);
        resolve(v);
      }
      function onKey(e) { if (e.key === 'Escape') done(false); }
      ok.onclick = function () { done(true); };
      no.onclick = function () { done(false); };
      m.onclick = function (e) { if (e.target === m) done(false); };
      document.addEventListener('keydown', onKey);
    });
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  // ---------- Екрани ----------
  var screen = 'intro';
  function go(name) {
    screen = name;
    document.body.dataset.screen = name;
    document.body.classList.toggle('mode-draw', name === 'draw' || name === 'restoring' || name === 'naming');
    if (name !== 'final') setExhibit(false);
    if (name !== 'restoring') { S.screen = name; save(); }
    if (name === 'intro') drawPreview();
    if (name === 'paints') renderPaints();
    if (name === 'draw') enterDraw();
    if (name === 'naming') {
      $('titleInput').value = S.title || '';
      if (window.matchMedia('(pointer: fine)').matches) setTimeout(function () { $('titleInput').focus(); }, 400);
    }
    if (name === 'final') renderFinal();
    measure();
  }

  // ---------- 1. Вступ: прев'ю ----------
  function drawPreview() {
    var c = $('preview'), r = c.getBoundingClientRect();
    var W = Math.max(200, r.width || 520), H = Math.max(100, r.height || 260), dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
    var x = c.getContext('2d');
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    K.drawGray(x, W, H);
    // тріщина-щілина
    var rnd = K.rand(5), pts = [], n = 16;
    for (var i = 0; i <= n; i++) {
      var u = i / n;
      pts.push([W * (0.08 + u * 0.84), H * (0.42 + 0.16 * Math.sin(u * 5.2) + (rnd() - 0.5) * 0.1)]);
    }
    var top = [], bot = [];
    pts.forEach(function (p, j) {
      var w = (Math.sin((j / n) * Math.PI) * 0.8 + 0.25) * H * 0.07 * (0.6 + rnd() * 0.8);
      top.push([p[0], p[1] - w]); bot.unshift([p[0] + (rnd() - 0.5) * 6, p[1] + w * 0.8]);
    });
    var poly = top.concat(bot);
    function path() {
      x.beginPath();
      poly.forEach(function (p, j) { if (j) x.lineTo(p[0], p[1]); else x.moveTo(p[0], p[1]); });
      x.closePath();
    }
    // світло, що пробивається
    x.save();
    x.globalCompositeOperation = 'lighter';
    ['#FFE14D', '#5C86F0', '#F0503F', '#7EEAD9'].forEach(function (col, j) {
      x.shadowColor = col; x.shadowBlur = 26;
      x.strokeStyle = col; x.globalAlpha = 0.5; x.lineWidth = 3;
      x.beginPath();
      pts.forEach(function (p, k) {
        var yy = p[1] + (j - 1.5) * 3;
        if (k) x.lineTo(p[0], yy); else x.moveTo(p[0], yy);
      });
      x.stroke();
    });
    x.restore();
    x.save();
    path(); x.clip();
    var g = x.createLinearGradient(0, H * 0.2, 0, H * 0.8);
    g.addColorStop(0, '#070B1F'); g.addColorStop(1, '#14204A');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.globalCompositeOperation = 'lighter';
    [['#FFE14D', 0.2], ['#5C86F0', 0.42], ['#F0503F', 0.62], ['#7EEAD9', 0.82]].forEach(function (a) {
      var cx = W * a[1], cy = H * 0.48, rg = x.createRadialGradient(cx, cy, 0, cx, cy, W * 0.16);
      rg.addColorStop(0, a[0]); rg.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = rg; x.fillRect(cx - W * 0.2, 0, W * 0.4, H);
    });
    x.fillStyle = '#fff';
    for (i = 0; i < 40; i++) { x.globalAlpha = rnd(); x.fillRect(rnd() * W, H * 0.3 + rnd() * H * 0.4, 1.2, 1.2); }
    x.restore();
    x.save();
    path();
    x.strokeStyle = 'rgba(235,240,250,.85)'; x.lineWidth = 1.2; x.stroke();
    x.restore();
  }

  // ---------- 2. Фарби ----------
  function renderPaints() {
    var pal = $('palette');
    pal.innerHTML = '';
    K.GROUPS.forEach(function (gname, gi) {
      var grp = el('div', 'pgroup');
      grp.appendChild(el('div', 'pgroup-title', gname));
      var chips = el('div', 'chips');
      K.PAINTS.filter(function (p) { return p.g === gi; }).forEach(function (p) { chips.appendChild(chip(p)); });
      grp.appendChild(chips);
      pal.appendChild(grp);
    });
    var cg = el('div', 'pgroup');
    cg.appendChild(el('div', 'pgroup-title', 'Своя фарба'));
    if (S.custom.length) {
      var cc = el('div', 'chips');
      cc.style.marginBottom = '8px';
      S.custom.forEach(function (p) { cc.appendChild(chip(p)); });
      cg.appendChild(cc);
    }
    var form = el('form', 'custom-row');
    var inp = el('input');
    inp.id = 'customName';
    inp.maxLength = 24;
    inp.placeholder = 'Назва своєї фарби';
    inp.setAttribute('enterkeyhint', 'done');
    inp.autocomplete = 'off';
    var add = el('button', 'btn btn-secondary', '+ Додати');
    add.type = 'submit';
    form.appendChild(inp); form.appendChild(add);
    form.onsubmit = function (e) { e.preventDefault(); addCustom(inp.value); };
    cg.appendChild(form);
    pal.appendChild(cg);
    renderChosen();
  }
  function chip(p) {
    var b = el('button', 'pchip' + (selOf(p.id) ? ' on' : ''));
    b.type = 'button';
    b.dataset.id = p.id;
    b.setAttribute('aria-pressed', selOf(p.id) ? 'true' : 'false');
    var d = el('span', 'dot');
    d.style.background = p.color;
    b.appendChild(d);
    b.appendChild(el('span', 'nm', p.name));
    b.onclick = function () { toggle(p.id, b); };
    return b;
  }
  function toggle(id, chipEl) {
    if (selOf(id)) {
      S.sel = S.sel.filter(function (s) { return s.id !== id; });
    } else {
      if (S.sel.length >= 4) {
        toast('Максимум 4 фарби');
        if (chipEl) { chipEl.classList.remove('nope'); void chipEl.offsetWidth; chipEl.classList.add('nope'); }
        return;
      }
      S.sel.push({ id: id, amount: 2 });
    }
    save();
    syncChips();
    renderChosen();
  }
  function syncChips() {
    var all = document.querySelectorAll('.pchip');
    for (var i = 0; i < all.length; i++) {
      var on = !!selOf(all[i].dataset.id);
      all[i].classList.toggle('on', on);
      all[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }
  function addCustom(raw) {
    var name = (raw || '').replace(/\s+/g, ' ').trim().slice(0, 24);
    if (!name) { toast('Впиши назву фарби'); return; }
    var low = name.toLowerCase(), existing = null;
    K.PAINTS.concat(S.custom).forEach(function (p) { if (p.name.toLowerCase() === low) existing = p; });
    if (existing) {
      if (!selOf(existing.id)) toggle(existing.id);
      $('customName').value = '';
      return;
    }
    if (S.custom.length >= 6) { toast('Можна додати до 6 своїх фарб'); return; }
    var used = S.sel.map(function (s) { return paint(s.id); }).concat(S.custom);
    var pick = K.pickCustomColor(used);
    var p = { id: 'c' + Date.now().toString(36), name: name, color: pick.color, aur: pick.aur.slice() };
    S.custom.push(p);
    if (S.sel.length < 4) S.sel.push({ id: p.id, amount: 2 });
    else toast('Фарбу додано. Максимум 4 фарби — зніми якусь, щоб обрати її');
    save();
    renderPaints();
  }
  function renderChosen() {
    var list = $('chosenList');
    list.innerHTML = '';
    $('selCount').textContent = S.sel.length + ' / 4';
    if (!S.sel.length) list.appendChild(el('p', 'empty', 'Натисни на фарби, щоб обрати їх. Потім покажи, скільки кожної було.'));
    S.sel.forEach(function (s) {
      var p = paint(s.id);
      if (!p) return;
      var row = el('div', 'crow');
      var d = el('span', 'dot');
      d.style.background = p.color;
      row.appendChild(d);
      row.appendChild(el('span', 'nm', p.name));
      var x = el('button', 'x', '×');
      x.type = 'button';
      x.setAttribute('aria-label', 'Прибрати ' + p.name);
      x.onclick = function () { toggle(s.id); };
      row.appendChild(x);
      var am = el('div', 'amount');
      am.appendChild(el('span', 'lbl', 'Скільки?'));
      var seg = el('div', 'seg');
      AMOUNTS.forEach(function (label, i) {
        var b = el('button', null, label);
        b.type = 'button';
        b.setAttribute('aria-pressed', s.amount === i + 1 ? 'true' : 'false');
        b.onclick = function () { s.amount = i + 1; save(); renderChosen(); };
        seg.appendChild(b);
      });
      am.appendChild(seg);
      row.appendChild(am);
      list.appendChild(row);
    });
    var btn = $('btnToDraw');
    btn.disabled = S.sel.length < 2;
    var need = list.parentNode.querySelector('.need');
    if (!need) { need = el('p', 'need'); list.parentNode.appendChild(need); }
    need.textContent = S.sel.length < 2 ? 'Обери ще ' + (2 - S.sel.length) + (2 - S.sel.length === 1 ? ' фарбу' : ' фарби') : '';
  }

  // ---------- Полотно: розміри ----------
  var stage = $('stage'), ov = $('ov'), ovx = ov.getContext('2d');
  var cssW = 0, cssH = 0, dpr = 1;
  var grayC = document.createElement('canvas'), committed = document.createElement('canvas');
  var renderer = null, ribbons = [], grows = [], topId = null, rankCache = [];
  var skyOn = false, quality = 0;

  function makeRenderer() {
    var force2d = /[?&]2d\b/.test(location.search);
    var r = force2d ? null : window.createGLRenderer($('gl'), onContextLost);
    if (!r) {
      var old = $('gl'), c = document.createElement('canvas');
      c.id = 'gl';
      old.parentNode.replaceChild(c, old);
      r = new window.Fallback2D(c);
    }
    renderer = r;
    document.documentElement.dataset.renderer = r.kind;
  }
  function onContextLost() {
    // WebGL пропав (буває на слабких планшетах) — переходимо на 2D
    setTimeout(function () {
      var old = $('gl'), c = document.createElement('canvas');
      c.id = 'gl';
      old.parentNode.replaceChild(c, old);
      renderer = new window.Fallback2D(c);
      document.documentElement.dataset.renderer = '2d';
      if (cssW) renderer.resize(cssW, cssH);
      if (skyOn) rebuildRibbons();
    }, 0);
  }

  function measure() {
    var w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    if (w === cssW && h === cssH) return;
    cssW = w; cssH = h;
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    ov.width = Math.round(w * dpr); ov.height = Math.round(h * dpr);
    grayC.width = committed.width = ov.width;
    grayC.height = committed.height = ov.height;
    var gx = grayC.getContext('2d');
    gx.setTransform(dpr, 0, 0, dpr, 0, 0);
    K.drawGray(gx, w, h);
    if (renderer) renderer.resize(w, h);
    if (skyOn) rebuildRibbons();
    initSnow();
    if (screen === 'draw') { rebuildCommitted(); redrawOverlay(); }
    else if (screen === 'restoring' && R) { R.resized = true; }
    else if (screen === 'naming' || screen === 'final') { ovx.setTransform(1, 0, 0, 1, 0, 0); ovx.clearRect(0, 0, ov.width, ov.height); }
  }
  if (window.ResizeObserver) new ResizeObserver(function () { measure(); }).observe(stage);
  window.addEventListener('resize', function () { measure(); if (screen === 'intro') drawPreview(); });
  window.addEventListener('orientationchange', function () { setTimeout(measure, 250); });

  function rebuildRibbons() {
    if (!cssW) return;
    var res = K.buildRibbons(S.strokes, S.sel, paint, cssW / cssH);
    ribbons = res.ribbons; topId = res.topId; rankCache = res.rank;
    renderer.setRibbons(ribbons);
    if (grows.length !== ribbons.length) grows = ribbons.map(function () { return 1; });
  }

  // ---------- 3. Малювання ----------
  var cur = null, drawingId = null, needRedraw = false;

  function enterDraw() {
    S.strokes = S.strokes.filter(function (s) { return !s.auto && selOf(s.p); });
    if (!selOf(S.active)) S.active = S.sel[0] ? S.sel[0].id : null;
    skyOn = false;
    stage.style.transform = '';
    renderDrawPaints();
    updateDrawButtons();
    cssW = 0;
    measure();
    rebuildCommitted();
    redrawOverlay();
  }
  function renderDrawPaints() {
    var box = $('drawPaints');
    box.innerHTML = '';
    S.sel.forEach(function (s) {
      var p = paint(s.id);
      if (!p) return;
      var b = el('button', 'dchip' + (S.active === s.id ? ' on' : ''));
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', S.active === s.id ? 'true' : 'false');
      b.style.setProperty('--c', K.aurHex(p));
      var d = el('span', 'dot');
      d.style.background = p.color;
      b.appendChild(d);
      b.appendChild(el('span', null, p.name));
      b.onclick = function () { S.active = s.id; save(); renderDrawPaints(); };
      box.appendChild(b);
    });
  }
  function updateDrawButtons() {
    var n = S.strokes.length;
    $('btnRestore').disabled = n === 0;
    $('btnUndo').disabled = n === 0;
    $('btnClear').disabled = n === 0;
  }
  function strokeWidth(id) { return [3, 6, 10][amountOf(id) - 1]; }
  function tracePath(ctx, pts) {
    var n = pts.length / 2;
    ctx.beginPath();
    var x0 = pts[0] * cssW, y0 = pts[1] * cssH;
    ctx.moveTo(x0, y0);
    if (n === 1) { ctx.lineTo(x0 + 0.1, y0); return; }
    for (var i = 1; i < n - 1; i++) {
      var x = pts[2 * i] * cssW, y = pts[2 * i + 1] * cssH;
      var nx = pts[2 * i + 2] * cssW, ny = pts[2 * i + 3] * cssH;
      ctx.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
    }
    ctx.lineTo(pts[2 * n - 2] * cssW, pts[2 * n - 1] * cssH);
  }
  // Приглушений слід: фарба ніби під шаром сірого
  function drawMuted(ctx, st) {
    var p = paint(st.p);
    if (!p) return;
    var w = strokeWidth(st.p), c = K.aurHex(p);
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    tracePath(ctx, st.pts);
    ctx.strokeStyle = c;
    ctx.globalAlpha = 0.1; ctx.lineWidth = w * 2.6; ctx.stroke();
    ctx.globalAlpha = 0.36; ctx.lineWidth = w; ctx.stroke();
    ctx.strokeStyle = '#fff';
    ctx.globalAlpha = 0.1; ctx.lineWidth = Math.max(1, w * 0.3); ctx.stroke();
    ctx.restore();
  }
  function rebuildCommitted() {
    if (!cssW) return;
    var cx = committed.getContext('2d');
    cx.setTransform(1, 0, 0, 1, 0, 0);
    cx.globalAlpha = 1;
    cx.globalCompositeOperation = 'source-over';
    cx.drawImage(grayC, 0, 0);
    S.strokes.forEach(function (s) { drawMuted(cx, s); });
  }
  function redrawOverlay() {
    if (!cssW) return;
    ovx.setTransform(1, 0, 0, 1, 0, 0);
    ovx.globalAlpha = 1;
    ovx.globalCompositeOperation = 'source-over';
    ovx.drawImage(committed, 0, 0);
    if (cur) drawMuted(ovx, cur);
  }
  function localPt(e) {
    var r = ov.getBoundingClientRect();
    return [K.clamp((e.clientX - r.left) / r.width, 0, 1), K.clamp((e.clientY - r.top) / r.height, 0, 1)];
  }
  function addPt(p) {
    var n = cur.pts.length;
    var dx = (p[0] - cur.pts[n - 2]) * cssW, dy = (p[1] - cur.pts[n - 1]) * cssH;
    if (dx * dx + dy * dy < 6.25) return;
    cur.pts.push(+p[0].toFixed(4), +p[1].toFixed(4));
    cur.len += Math.sqrt(dx * dx + dy * dy);
  }
  ov.addEventListener('pointerdown', function (e) {
    if (screen !== 'draw' || drawingId !== null || !S.active) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    try { ov.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    drawingId = e.pointerId;
    var p = localPt(e);
    cur = { p: S.active, pts: [+p[0].toFixed(4), +p[1].toFixed(4)], len: 0 };
    needRedraw = true;
  });
  ov.addEventListener('pointermove', function (e) {
    if (e.pointerId !== drawingId || !cur) return;
    e.preventDefault();
    var evs = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
    if (evs && evs.length) for (var i = 0; i < evs.length; i++) addPt(localPt(evs[i]));
    else addPt(localPt(e));
    needRedraw = true;
  });
  function endStroke(e) {
    if (e.pointerId !== drawingId) return;
    drawingId = null;
    if (cur && cur.len >= 10 && cur.pts.length >= 4) {
      S.strokes.push({ p: cur.p, pts: cur.pts });
      drawMuted(committed.getContext('2d'), cur);
      save();
    }
    cur = null;
    needRedraw = true;
    updateDrawButtons();
  }
  ov.addEventListener('pointerup', endStroke);
  ov.addEventListener('pointercancel', endStroke);
  ov.addEventListener('contextmenu', function (e) { if (screen === 'draw') e.preventDefault(); });
  // Жодного прокручування/масштабування під час малювання (старі iOS)
  ov.addEventListener('touchstart', function (e) { if (screen === 'draw') e.preventDefault(); }, { passive: false });
  ov.addEventListener('touchmove', function (e) { if (screen === 'draw') e.preventDefault(); }, { passive: false });
  document.addEventListener('gesturestart', function (e) { if (screen === 'draw') e.preventDefault(); });

  $('btnUndo').onclick = function () {
    if (!S.strokes.length) return;
    S.strokes.pop();
    save();
    rebuildCommitted(); redrawOverlay(); updateDrawButtons();
  };
  $('btnClear').onclick = function () {
    if (!S.strokes.length) return;
    confirmBox('Стерти всі лінії з неба?', 'Стерти', 'Ні').then(function (ok) {
      if (!ok) return;
      S.strokes = [];
      save();
      rebuildCommitted(); redrawOverlay(); updateDrawButtons();
    });
  };
  $('btnBack').onclick = function () { go('paints'); };

  // ---------- 4. Реставрація ----------
  var R = null;
  $('btnRestore').onclick = startRestore;

  function startRestore() {
    if (!S.strokes.length || screen !== 'draw') return;
    var counts = {};
    S.strokes.forEach(function (s) { counts[s.p] = (counts[s.p] || 0) + 1; });
    S.sel.forEach(function (s) {
      if (!counts[s.id]) S.strokes.push({ p: s.id, pts: K.autoStroke(K.findFreeY(S.strokes)), auto: 1 });
    });
    rebuildCommitted();
    redrawOverlay();
    grows = [];
    skyOn = true;
    rebuildRibbons();
    grows = ribbons.map(function () { return 0; });
    R = { t0: performance.now() / 1000, cracks: genCracks(), shards: null };
    go('restoring');
  }

  function genCracks() {
    var out = [], seeds = [], scale = Math.min(cssW, cssH) / 700;
    S.strokes.forEach(function (st) {
      var p = paint(st.p), acc = 0, next = 40 + Math.random() * 40, n = st.pts.length / 2;
      for (var i = 1; i < n; i++) {
        var dx = (st.pts[2 * i] - st.pts[2 * i - 2]) * cssW, dy = (st.pts[2 * i + 1] - st.pts[2 * i - 1]) * cssH;
        acc += Math.sqrt(dx * dx + dy * dy);
        if (acc >= next) {
          seeds.push({ x: st.pts[2 * i] * cssW, y: st.pts[2 * i + 1] * cssH, c: K.aurHex(p) });
          acc = 0; next = 70 + Math.random() * 60;
        }
      }
      if (n) seeds.push({ x: st.pts[0] * cssW, y: st.pts[1] * cssH, c: K.aurHex(p) });
    });
    var max = 28;
    if (seeds.length > max) {
      var step = seeds.length / max, sub = [];
      for (var k = 0; k < max; k++) sub.push(seeds[Math.floor(k * step)]);
      seeds = sub;
    }
    function walk(x, y, ang, len, c, depth, delay) {
      var pts = [x, y], d = 0, stepL = 7 + Math.random() * 6;
      while (d < len) {
        ang += (Math.random() - 0.5) * 0.9;
        x += Math.cos(ang) * stepL; y += Math.sin(ang) * stepL;
        pts.push(x, y);
        d += stepL;
        if (depth < 1 && Math.random() < 0.12) walk(x, y, ang + (Math.random() < 0.5 ? 1 : -1) * (0.5 + Math.random() * 0.6), len * 0.45, c, depth + 1, delay + (d / len) * 0.5);
      }
      out.push({ pts: pts, c: c, delay: delay, dur: 0.55 + Math.random() * 0.4 });
    }
    seeds.forEach(function (s) {
      var k = Math.random() < 0.3 ? 2 : 1;
      for (var j = 0; j < k; j++) walk(s.x, s.y, Math.random() * Math.PI * 2, (40 + Math.random() * 110) * Math.max(0.6, scale), s.c, 0, Math.random() * 0.45);
    });
    return out;
  }

  function drawCracks(e) {
    var p = Math.min(1, e / 1.5);
    ovx.setTransform(1, 0, 0, 1, 0, 0);
    ovx.globalAlpha = 1;
    ovx.globalCompositeOperation = 'source-over';
    ovx.drawImage(committed, 0, 0);
    ovx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ovx.lineCap = 'round'; ovx.lineJoin = 'round';
    // лінії розгоряються під сірим
    ovx.globalCompositeOperation = 'lighter';
    S.strokes.forEach(function (st) {
      var pp = paint(st.p);
      if (!pp) return;
      tracePath(ovx, st.pts);
      ovx.strokeStyle = K.aurHex(pp);
      ovx.globalAlpha = 0.35 * p;
      ovx.lineWidth = strokeWidth(st.p) * (1 + 1.6 * p);
      ovx.stroke();
    });
    R.cracks.forEach(function (c) {
      var k = (e - c.delay) / c.dur;
      if (k <= 0) return;
      k = Math.min(1, k);
      var n = c.pts.length / 2, upto = k * (n - 1), last = Math.floor(upto);
      ovx.beginPath();
      ovx.moveTo(c.pts[0], c.pts[1]);
      for (var i = 1; i <= last; i++) ovx.lineTo(c.pts[2 * i], c.pts[2 * i + 1]);
      if (last < n - 1) {
        var f = upto - last;
        ovx.lineTo(c.pts[2 * last] + (c.pts[2 * last + 2] - c.pts[2 * last]) * f, c.pts[2 * last + 1] + (c.pts[2 * last + 3] - c.pts[2 * last + 1]) * f);
      }
      ovx.globalCompositeOperation = 'lighter';
      ovx.strokeStyle = c.c;
      ovx.globalAlpha = 0.55;
      ovx.lineWidth = 4;
      ovx.stroke();
      ovx.globalCompositeOperation = 'source-over';
      ovx.strokeStyle = 'rgb(238,242,252)';
      ovx.globalAlpha = 0.9;
      ovx.lineWidth = 1.1;
      ovx.stroke();
    });
    ovx.globalAlpha = 1;
    ovx.globalCompositeOperation = 'source-over';
  }

  function buildShards() {
    var snap = document.createElement('canvas');
    snap.width = ov.width; snap.height = ov.height;
    snap.getContext('2d').drawImage(ov, 0, 0);
    var W = cssW, H = cssH, cs = K.clamp(Math.min(W, H) / 6, 48, 130);
    var cols = Math.max(2, Math.round(W / cs)), rows = Math.max(2, Math.round(H / cs));
    var cw = W / cols, ch = H / rows, grid = [], i, j;
    for (j = 0; j <= rows; j++) {
      for (i = 0; i <= cols; i++) {
        var x = i * cw, y = j * ch;
        if (i > 0 && i < cols) x += (Math.random() - 0.5) * cw * 0.7;
        if (j > 0 && j < rows) y += (Math.random() - 0.5) * ch * 0.7;
        grid.push([x, y]);
      }
    }
    function P(a, b) { return grid[b * (cols + 1) + a]; }
    var polys = [];
    for (j = 0; j < rows; j++) {
      for (i = 0; i < cols; i++) {
        var q = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)];
        var r = Math.random();
        if (r < 0.3) { polys.push([q[0], q[1], q[2]]); polys.push([q[0], q[2], q[3]]); }
        else if (r < 0.6) { polys.push([q[0], q[1], q[3]]); polys.push([q[1], q[2], q[3]]); }
        else polys.push(q);
      }
    }
    var sp = [];
    S.strokes.forEach(function (st) {
      for (var k = 0; k < st.pts.length; k += 8) sp.push([st.pts[k] * W, st.pts[k + 1] * H]);
    });
    var diag = Math.sqrt(W * W + H * H);
    return polys.map(function (poly) {
      var bx = 1e9, by = 1e9, ex = -1e9, ey = -1e9, cx = 0, cy = 0;
      poly.forEach(function (p) {
        bx = Math.min(bx, p[0]); by = Math.min(by, p[1]); ex = Math.max(ex, p[0]); ey = Math.max(ey, p[1]);
        cx += p[0] / poly.length; cy += p[1] / poly.length;
      });
      bx = Math.floor(bx) - 1; by = Math.floor(by) - 1; ex = Math.ceil(ex) + 1; ey = Math.ceil(ey) + 1;
      var bw = ex - bx, bh = ey - by;
      var c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(bw * dpr)); c.height = Math.max(1, Math.round(bh * dpr));
      var x = c.getContext('2d');
      x.setTransform(dpr, 0, 0, dpr, -bx * dpr, -by * dpr);
      x.beginPath();
      poly.forEach(function (p, k) { if (k) x.lineTo(p[0], p[1]); else x.moveTo(p[0], p[1]); });
      x.closePath();
      x.save(); x.clip();
      x.drawImage(snap, 0, 0, W, H);
      x.restore();
      x.strokeStyle = 'rgba(235,240,250,.55)'; x.lineWidth = 1; x.stroke();
      var md = 1e9;
      sp.forEach(function (p) { var dx = p[0] - cx, dy = p[1] - cy; md = Math.min(md, dx * dx + dy * dy); });
      md = Math.sqrt(md);
      return {
        c: c, bx: bx, by: by, bw: bw, bh: bh, cx: cx, cy: cy,
        delay: 0.55 * Math.min(1, md / (0.45 * diag)) + Math.random() * 0.25,
        vx: ((cx - W / 2) / W) * 140 + (Math.random() - 0.5) * 70,
        vy: -Math.random() * 90,
        w: (Math.random() - 0.5) * 5
      };
    });
  }

  function drawShards(e) {
    ovx.setTransform(1, 0, 0, 1, 0, 0);
    ovx.globalAlpha = 1;
    ovx.clearRect(0, 0, ov.width, ov.height);
    var alive = 0, g = 1500 * Math.max(0.6, cssH / 800);
    R.shards.forEach(function (s) {
      var dt = e - s.delay;
      ovx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (dt <= 0) {
        alive++;
        ovx.globalAlpha = 1;
        ovx.drawImage(s.c, s.bx, s.by, s.bw, s.bh);
        return;
      }
      var a = 1 - K.clamp((dt - 0.3) / 0.45, 0, 1);
      if (a <= 0) return;
      alive++;
      var x = s.cx + s.vx * dt, y = s.cy + s.vy * dt + 0.5 * g * dt * dt, sc = 1 - 0.15 * dt;
      ovx.translate(x, y);
      ovx.rotate(s.w * dt);
      ovx.scale(sc, sc);
      ovx.globalAlpha = a;
      ovx.drawImage(s.c, s.bx - s.cx, s.by - s.cy, s.bw, s.bh);
    });
    ovx.globalAlpha = 1;
    return alive;
  }

  function ease(x) { x = K.clamp(x, 0, 1); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }

  function stepRestore(t) {
    var e = t - R.t0;
    // тремтіння полотна
    var A = e < 1.5 ? 1 + 2.6 * (e / 1.5) : e < 2.1 ? 3.6 * (1 - (e - 1.5) / 0.6) : 0;
    stage.style.transform = A > 0.05 ? 'translate(' + ((Math.random() - 0.5) * A).toFixed(2) + 'px,' + ((Math.random() - 0.5) * A).toFixed(2) + 'px)' : '';
    if (R.resized) {
      // розмір змінився посеред анімації — просто відкриваємо небо
      R.resized = false;
      if (!R.shards) R.t0 -= Math.max(0, 1.5 - e);
      R.shards = [];
      e = t - R.t0;
    }
    if (e < 1.5) {
      drawCracks(e);
    } else {
      if (!R.shards) { drawCracks(1.5); R.shards = buildShards(); }
      var alive = drawShards(e - 1.5);
      if (!alive) { ovx.setTransform(1, 0, 0, 1, 0, 0); ovx.clearRect(0, 0, ov.width, ov.height); }
      drawSnow(t, K.clamp((e - 2.6) / 1.5, 0, 1), false);
    }
    var n = grows.length;
    for (var i = 0; i < n; i++) {
      var b = 2.5 + (n > 1 ? (0.7 * i) / (n - 1) : 0);
      grows[i] = ease((e - b) / 2.6);
    }
    if (e >= 6.1) finishRestore();
  }
  function finishRestore() {
    grows = ribbons.map(function () { return 1; });
    stage.style.transform = '';
    R = null;
    S.restored = true;
    save();
    go('naming');
  }

  // ---------- Сніжинки ----------
  var flakes = [], lastSnowT = 0;
  function initSnow() {
    flakes = [];
    if (!cssW) return;
    var n = Math.round(K.clamp((cssW * cssH) / 20000, 22, 70));
    for (var i = 0; i < n; i++) {
      flakes.push({
        x: Math.random() * cssW, y: Math.random() * cssH, r: 0.7 + Math.random() * 1.7,
        vy: 9 + Math.random() * 22, amp: 5 + Math.random() * 16, w: 0.3 + Math.random() * 0.6,
        ph: Math.random() * 6.28, a: 0.35 + Math.random() * 0.5
      });
    }
  }
  function drawSnow(t, alpha, clear) {
    var dt = lastSnowT ? Math.min(0.1, t - lastSnowT) : 0;
    lastSnowT = t;
    if (clear) { ovx.setTransform(1, 0, 0, 1, 0, 0); ovx.clearRect(0, 0, ov.width, ov.height); }
    if (alpha <= 0) return;
    ovx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ovx.fillStyle = '#fff';
    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i];
      f.y += f.vy * dt;
      if (f.y > cssH + 4) { f.y = -4; f.x = Math.random() * cssW; }
      var x = f.x + Math.sin(t * f.w + f.ph) * f.amp;
      ovx.globalAlpha = f.a * alpha;
      ovx.beginPath();
      ovx.arc(x, f.y, f.r, 0, 6.2832);
      ovx.fill();
    }
    ovx.globalAlpha = 1;
  }

  // ---------- 5. Назва і фінал ----------
  $('namingForm').onsubmit = function (e) {
    e.preventDefault();
    var v = $('titleInput').value.replace(/\s+/g, ' ').trim();
    S.title = v || DEFAULT_TITLE;
    $('titleInput').blur();
    go('final');
  };

  function renderFinal() {
    if (!rankCache.length) rankCache = K.rank(S.strokes, S.sel);
    $('capTitle').textContent = S.title || DEFAULT_TITLE;
    var lg = $('legend');
    lg.innerHTML = '';
    rankCache.forEach(function (r) {
      var p = paint(r.id);
      if (!p) return;
      var s = el('span');
      var i = el('i');
      i.style.background = p.color;
      s.appendChild(i);
      s.appendChild(document.createTextNode(p.name));
      lg.appendChild(s);
    });
    var top = rankCache[0] ? paint(rankCache[0].id) : null;
    $('topName').textContent = top ? top.name : '';
    $('privCard').hidden = !!S.privHidden;
  }
  $('btnHidePriv').onclick = function () { S.privHidden = true; save(); $('privCard').hidden = true; };

  function setExhibit(on) {
    var was = document.body.classList.contains('exhibit');
    document.body.classList.toggle('exhibit', on);
    if (on && !was) {
      var d = document.documentElement;
      try { if (d.requestFullscreen) d.requestFullscreen().catch(function () {}); } catch (e) { /* ignore */ }
    }
    if (!on && was) {
      try { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function () {}); } catch (e) { /* ignore */ }
    }
  }
  $('btnEye').onclick = function () { setExhibit(true); };
  $('eyeFloat').onclick = function () { setExhibit(false); };

  $('btnNew').onclick = function () {
    confirmBox('Почати нову картину? Цю буде стерто. Якщо хочеш її залишити, спершу натисни «Зберегти картину».', 'Так, нову', 'Скасувати').then(function (ok) {
      if (!ok) return;
      var custom = S.custom;
      S = fresh();
      S.custom = custom;
      ribbons = []; grows = []; rankCache = []; skyOn = false;
      renderer.setRibbons([]);
      saveNow();
      go('paints');
    });
  };

  // ---------- Збереження PNG ----------
  function wrapLegend(ctx, items, maxW, gap) {
    var rows = [[]], w = 0;
    items.forEach(function (it) {
      if (rows[rows.length - 1].length && w + it.w > maxW) { rows.push([]); w = 0; }
      rows[rows.length - 1].push(it);
      w += it.w + gap;
    });
    return rows;
  }
  function wrapText(ctx, text, maxW) {
    var words = text.split(' '), lines = [], line = '';
    words.forEach(function (wd) {
      var test = line ? line + ' ' + wd : wd;
      if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = wd; } else line = test;
    });
    if (line) lines.push(line);
    return lines;
  }
  function fileName(title) {
    var n = (title || '').replace(/[\\/:*?"<>|«»„“”\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60);
    return (n || 'картина') + '.png';
  }

  $('btnSave').onclick = function () {
    var btn = $('btnSave');
    if (btn.disabled) return;
    btn.disabled = true;
    var label = btn.textContent;
    btn.textContent = 'Зберігаю…';
    var fontsReady = document.fonts && document.fonts.load
      ? Promise.all([document.fonts.load('700 40px "IBM Plex Sans"'), document.fonts.load('400 30px "IBM Plex Sans"')]).catch(function () {})
      : Promise.resolve();
    fontsReady.then(function () {
      return new Promise(function (res) { setTimeout(res, 30); });
    }).then(function () {
      var cvs = exportCanvas();
      return new Promise(function (res) {
        if (cvs.toBlob) cvs.toBlob(function (b) { res(b); }, 'image/png');
        else res(null);
      }).then(function (blob) {
        var a = document.createElement('a');
        a.download = fileName(S.title);
        var url = blob ? URL.createObjectURL(blob) : cvs.toDataURL('image/png');
        a.href = url;
        document.body.appendChild(a);
        a.click();
        setTimeout(function () { if (blob) URL.revokeObjectURL(url); a.remove(); }, 5000);
        toast('Картину збережено');
      });
    }).catch(function (err) {
      if (window.console) console.error(err);
      toast('Не вдалося зберегти. Спробуй ще раз');
    }).then(function () {
      btn.disabled = false;
      btn.textContent = label;
    });
  };

  function exportCanvas() {
    var FONT = '"IBM Plex Sans", system-ui, sans-serif';
    var aspect = cssW / cssH, L = 1800;
    var pw = aspect >= 1 ? L : Math.round(L * aspect), ph = aspect >= 1 ? Math.round(L / aspect) : L;
    var u = Math.max(pw, ph * 0.75) / 1000;
    var frameW = Math.round(14 * u), mat = Math.round(46 * u);
    var tSize = Math.round(54 * u), lSize = Math.round(30 * u), dot = Math.round(13 * u), fSize = Math.round(20 * u);
    var out = document.createElement('canvas'), ctx = out.getContext('2d');
    // розмітка підпису
    ctx.font = '700 ' + tSize + 'px ' + FONT;
    var tLines = wrapText(ctx, S.title || DEFAULT_TITLE, pw);
    ctx.font = '400 ' + lSize + 'px ' + FONT;
    var items = rankCache.map(function (r, i) {
      var p = paint(r.id);
      ctx.font = (i === 0 ? '700 ' : '400 ') + lSize + 'px ' + FONT;
      return { p: p, top: i === 0, w: dot * 2 + 10 * u + ctx.measureText(p.name).width };
    }).filter(function (it) { return it.p; });
    var gap = 34 * u, rows = wrapLegend(ctx, items, pw, gap);
    var capH = mat * 0.6 + tLines.length * tSize * 1.2 + 14 * u + rows.length * lSize * 1.6 + 20 * u + fSize * 1.4 + mat * 0.55;
    var W = pw + 2 * (frameW + mat), H = Math.round(ph + 2 * frameW + mat + capH);
    out.width = W; out.height = H;
    // рама
    ctx.fillStyle = '#EFE9DA';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(20,22,31,.18)';
    ctx.lineWidth = Math.max(1, u * 1.5);
    ctx.strokeRect(frameW - ctx.lineWidth / 2, frameW - ctx.lineWidth / 2, W - 2 * frameW + ctx.lineWidth, H - 2 * frameW + ctx.lineWidth);
    // паспарту
    ctx.fillStyle = '#F3F4F7';
    ctx.fillRect(frameW, frameW, W - 2 * frameW, H - 2 * frameW);
    var px = frameW + mat, py = frameW + mat;
    var t = performance.now() / 1000;
    renderer.snapshot(pw, ph, t, grows, function (src) { ctx.drawImage(src, px, py, pw, ph); });
    // сніжинки
    var k = pw / cssW;
    ctx.save();
    ctx.beginPath(); ctx.rect(px, py, pw, ph); ctx.clip();
    ctx.fillStyle = '#fff';
    flakes.forEach(function (f) {
      ctx.globalAlpha = f.a;
      ctx.beginPath();
      ctx.arc(px + (f.x + Math.sin(t * f.w + f.ph) * f.amp) * k, py + f.y * k, f.r * k, 0, 6.2832);
      ctx.fill();
    });
    ctx.restore();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(20,22,31,.35)';
    ctx.lineWidth = Math.max(1, u * 1.2);
    ctx.strokeRect(px, py, pw, ph);
    // назва
    var y = py + ph + mat * 0.6;
    ctx.fillStyle = '#14161F';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = '700 ' + tSize + 'px ' + FONT;
    tLines.forEach(function (line) { ctx.fillText(line, W / 2, y); y += tSize * 1.2; });
    y += 14 * u;
    // легенда
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    rows.forEach(function (row) {
      var rw = row.reduce(function (s, it) { return s + it.w; }, 0) + gap * (row.length - 1);
      var x = W / 2 - rw / 2, cy = y + lSize * 0.8;
      row.forEach(function (it) {
        var r = it.top ? dot * 1.2 : dot;
        ctx.beginPath(); ctx.arc(x + dot, cy, r, 0, 6.2832);
        ctx.fillStyle = it.p.color; ctx.fill();
        ctx.strokeStyle = 'rgba(20,22,31,.18)'; ctx.lineWidth = Math.max(1, u); ctx.stroke();
        ctx.font = (it.top ? '700 ' : '400 ') + lSize + 'px ' + FONT;
        ctx.fillStyle = it.top ? '#14161F' : '#5B6070';
        ctx.fillText(it.p.name, x + dot * 2 + 10 * u, cy);
        x += it.w + gap;
      });
      y += lSize * 1.6;
    });
    y += 20 * u;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = '400 ' + fSize + 'px ' + FONT;
    ctx.fillStyle = '#8A8F9C';
    ctx.fillText('Емоції під мікроскопом · LetMe/teens', W / 2, y);
    return out;
  }

  // ---------- Головний цикл і продуктивність ----------
  var perf = { t0: 0, n: 0, cool: 0, last: 0 };
  function perfTick(now) {
    if (perf.last && now - perf.last > 400) { perf.t0 = 0; }
    perf.last = now;
    if (!perf.t0) { perf.t0 = now; perf.n = 0; return; }
    perf.n++;
    var el2 = now - perf.t0;
    if (el2 >= 2000) {
      var fps = (perf.n * 1000) / el2;
      perf.t0 = now; perf.n = 0;
      if (now < perf.cool) return;
      if (fps < 30 && quality < 2) {
        quality++;
        renderer.setQuality(quality);
        perf.cool = now + 1000;
        document.documentElement.dataset.quality = quality;
      }
    }
  }
  document.addEventListener('visibilitychange', function () { perf.t0 = 0; lastSnowT = 0; });

  function loop(now) {
    requestAnimationFrame(loop);
    var t = now / 1000;
    if (screen === 'restoring' && R) stepRestore(t);
    var sky = skyOn && (screen === 'restoring' || screen === 'naming' || screen === 'final');
    if (sky && renderer && cssW) {
      if (screen !== 'restoring' || t - (R ? R.t0 : 0) > 1.2) {
        renderer.render(t, grows);
        perfTick(now);
      }
      if (screen !== 'restoring') drawSnow(t, 1, true);
    }
    if (screen === 'draw' && needRedraw) { needRedraw = false; redrawOverlay(); }
  }

  // ---------- Кнопки переходів ----------
  $('btnStart').onclick = function () { go('paints'); };
  $('btnToDraw').onclick = function () { if (S.sel.length >= 2) go('draw'); };

  // ---------- Старт ----------
  makeRenderer();
  var start = S.screen;
  if ((start === 'naming' || start === 'final') && S.restored && S.strokes.length && S.sel.length >= 2) {
    skyOn = true;
    go(start);
    measure();
    rebuildRibbons();
    grows = ribbons.map(function () { return 1; });
    renderFinal();
  } else if (start === 'draw' && S.sel.length >= 2) {
    S.restored = false;
    go('draw');
  } else if (start === 'paints' || ((start === 'draw' || start === 'naming' || start === 'final') && S.sel.length)) {
    S.restored = false;
    go('paints');
  } else {
    go('intro');
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (screen === 'intro') drawPreview(); });
  requestAnimationFrame(loop);
})();
