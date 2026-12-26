/* Irulan diagrams: turns small text blocks in Markdown into flow charts and bar charts.
   Shared by the local Irulan (Mac mini) and the online viewer. Plain script, no build step, no network.
   Animation uses anime-lite.js if it is loaded (window.anime); without it, or with "reduce motion" on, everything
   is drawn at once. Text is built with textContent only, so page content can never become markup.

   Block syntax (a fenced code block whose language is flow or bars):

   ```flow
   title: One brief, start to finish
   loop: next brief
   Claim | Mentat marks it doing | agent
   Review | a different model checks it | agent | docs/records/README.md
   Approve | you submit the change | you
   ```
   Row = Title | note | who | link.   who: you, agent, gate, passed, doing, later (or empty).
   Options (own line, before or after rows): title:, loop:.

   ```bars
   title: Ideal days per step
   unit: days
   Step 0 | 3 | base | passed
   Step 1 | 15
   ```
   Row = Label | value | note | status.   Options: title:, unit:, max:

   ```plot
   title: Rotor speed in the punch-out
   x: Time, s
   y: Rotor speed, rpm
   series: Run A | Run B
   dashed: Run B
   mark: 3 | punch starts
   target: 25000 | motor limit
   group: punchout
   0 | 9800 | 9800
   0.5 | 9810 | 9806
   ```
   Row = x | one value per series (empty for a gap). Interactive: drag or hover to read every series at one moment;
   plots that share a group: follow the same moment. Tap a name in the legend to hide or show it.
   Options: title:, x:, y:, series:, dashed:, mark: (repeatable), target: (repeatable), group:, height:

   Two pictures on top of each other, with a handle: two ordinary pictures right after each other (one paragraph) whose
   captions begin with "Left, <label>:" and "Right, <label>:". Same view and same size. Without this script they are
   simply two pictures.

   ![Left, draft (p): the wet track](img/p.jpg "source: ...")
   ![Right, draft (q): the same view](img/q.jpg "source: ...")

   Every block may also carry id: (a short name, stable over time) and source: (where its numbers come from: files,
   Perforce paths with the change number, the command that made them). The viewer shows the source under the
   chart and offers "Copy for an agent", so a person can hand an agent the exact chart and its data.
*/
(function (root) {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg', uid = 0;
  var reduce = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function h(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function s(tag, attrs) { var e = document.createElementNS(NS, tag); for (var k in attrs || {}) e.setAttribute(k, attrs[k]); return e; }
  function anime() { return root.anime && !reduce ? root.anime : null; }

  /* ---------- parsing ---------- */
  var OPTIONS = { flow: ['title', 'loop', 'id', 'source'], bars: ['title', 'unit', 'max', 'id', 'source'], plot: ['title', 'x', 'y', 'series', 'dashed', 'mark', 'target', 'group', 'height', 'id', 'source'] };
  var MULTI = { mark: 1, target: 1 };
  function parse(kind, src) {
    var opts = {}, rows = [];
    String(src).split('\n').forEach(function (line) {
      if (!line.trim()) return;
      var m = /^([a-z]+):\s*(.*)$/.exec(line);
      if (m && (OPTIONS[kind] || []).indexOf(m[1]) >= 0) { if (MULTI[m[1]]) (opts[m[1]] = opts[m[1]] || []).push(m[2].trim()); else opts[m[1]] = m[2].trim(); return; }
      rows.push(line.split('|').map(function (x) { return x.trim(); }));
    });
    return { opts: opts, rows: rows };
  }

  /* ---------- flow ---------- */
  function node(n, i, opts) {
    var href = n.href && opts.link ? opts.link(n.href) : null;
    var e = h(href ? 'a' : 'div', 'dg-node' + (n.who ? ' dg-' + n.who : ''));
    if (href) e.setAttribute('href', href);
    var top = h('div', 'dg-top');
    top.appendChild(h('span', 'n', n.tag || String(i + 1)));
    if (n.who === 'you') top.appendChild(h('span', 'who', 'You'));
    else if (n.who === 'agent') top.appendChild(h('span', 'who', 'Agent'));
    if (n.ring) top.appendChild(ring(n.ring.done, n.ring.total));
    e.appendChild(top);
    e.appendChild(h('b', null, n.title));
    if (n.note) e.appendChild(h('span', 't', n.note));
    return e;
  }

  function flow(box, nodes, opts) {
    opts = opts || {};
    var id = 'dg' + (++uid);
    if (box._dgio) { box._dgio.disconnect(); box._dgio = null; }
    box.className = 'dg dg-flow' + (opts.loop ? ' has-loop' : '');
    box.textContent = '';
    if (opts.title) box.appendChild(h('div', 'dg-title', opts.title));
    var stage = h('div', 'dg-stage'); box.appendChild(stage);
    var wires = s('svg', { 'class': 'dg-wires', 'aria-hidden': 'true' });
    var defs = s('defs'), mk = s('marker', { id: id, markerWidth: 9, markerHeight: 9, refX: 8, refY: 4.5, orient: 'auto', markerUnits: 'userSpaceOnUse' });
    mk.appendChild(s('path', { d: 'M0,1 L8,4.5 L0,8 z', 'class': 'dg-arrow' })); defs.appendChild(mk); wires.appendChild(defs);
    var lines = s('g'); wires.appendChild(lines);
    var grid = h('div', 'dg-grid');
    var els = nodes.map(function (n, i) { var e = node(n, i, opts); grid.appendChild(e); return e; });
    stage.appendChild(wires); stage.appendChild(grid);
    if (nodes.some(function (n) { return n.who === 'you'; }) && nodes.some(function (n) { return n.who === 'agent'; })) {
      var lg = h('div', 'dg-legend');
      [['you', 'You do this'], ['agent', 'An agent does this']].forEach(function (x) { var sp = h('span'); sp.appendChild(h('i', 'dg-' + x[0])); sp.appendChild(document.createTextNode(x[1])); lg.appendChild(sp); });
      box.appendChild(lg);
    }

    var paths = [], loopPath = null;
    function layout() {
      var W = stage.getBoundingClientRect().width; if (!W) return;
      var n = els.length, minW = 150, gap = 36;
      var maxCols = Math.max(1, Math.floor((W + gap) / (minW + gap)));
      var rows = Math.ceil(n / Math.min(maxCols, n)), cols = Math.ceil(n / rows);
      grid.style.setProperty('--cols', String(cols));
      stage.classList.toggle('loop-left', !!opts.loop && rows > 1);
      var base = stage.getBoundingClientRect();
      var box_ = els.map(function (e) { var r = e.getBoundingClientRect(); return { l: r.left - base.left, t: r.top - base.top, r: r.right - base.left, b: r.bottom - base.top }; });
      wires.setAttribute('viewBox', '0 0 ' + base.width + ' ' + base.height);
      lines.textContent = ''; paths = []; loopPath = null;
      for (var i = 0; i < n - 1; i++) {
        var a = box_[i], b = box_[i + 1], d;
        var ax = (a.l + a.r) / 2, bx = (b.l + b.r) / 2;
        if (Math.abs(a.t - b.t) < 4) d = 'M' + a.r + ' ' + (a.t + (a.b - a.t) / 2) + ' H' + b.l;
        else if (Math.abs(ax - bx) < 2) d = 'M' + ax + ' ' + a.b + ' V' + b.t;
        else { var my = (a.b + b.t) / 2; d = 'M' + ax + ' ' + a.b + ' V' + my + ' H' + bx + ' V' + b.t; }
        var p = s('path', { d: d, 'class': 'dg-wire', 'marker-end': 'url(#' + id + ')' }); lines.appendChild(p); paths.push(p);
      }
      if (opts.loop && n > 1) {
        var last = box_[n - 1], first = box_[0], lx = (last.l + last.r) / 2, fx = (first.l + first.r) / 2, d2, lab;
        if (rows > 1) { d2 = 'M' + lx + ' ' + last.b + ' V' + (last.b + 18) + ' H10 V' + (first.t + (first.b - first.t) / 2) + ' H' + first.l; lab = { x: Math.max(18, lx - 6), y: last.b + 34, a: 'start' }; }
        else { d2 = 'M' + lx + ' ' + last.b + ' V' + (last.b + 22) + ' H' + fx + ' V' + first.b; lab = { x: (lx + fx) / 2, y: last.b + 40, a: 'middle' }; }
        loopPath = s('path', { d: d2, 'class': 'dg-wire dg-loop', 'marker-end': 'url(#' + id + ')' }); lines.appendChild(loopPath);
        var t = s('text', { x: lab.x, y: lab.y, 'text-anchor': lab.a, 'class': 'dg-looplab' }); t.textContent = '↺ ' + opts.loop; lines.appendChild(t);
      }
    }
    layout();
    if (root.ResizeObserver) { var ro = new ResizeObserver(function () { layout(); }); ro.observe(stage); }
    if (opts.animate !== false) reveal(box, function () { return play(els, paths, loopPath, stage); }, els, wires);
    return box;
  }

  /* Hidden until seen, then a short staged reveal. Skipped entirely without anime.js or with reduced motion. */
  function reveal(box, play_, els, wires) {
    var a = anime();
    if (!a || !root.IntersectionObserver) return;
    box.classList.add('dg-pre');
    var io = new IntersectionObserver(function (ents) {
      if (!ents.some(function (x) { return x.isIntersecting; })) return;
      io.disconnect(); box._dgio = null; box.dataset.played = '1'; play_();
    }, { threshold: 0.2 });
    box._dgio = io; io.observe(box);
  }
  function play(els, paths, loopPath, stage) {
    var a = anime(), box = stage.parentNode;
    if (!box || !stage.isConnected) return;
    var all = paths.concat(loopPath ? [loopPath] : []);
    var drawn = all.map(function (p) { return a.svg.createDrawable(p); });
    a.utils.set(drawn, { draw: '0 0' });
    box.classList.remove('dg-pre');
    a.utils.set(els, { opacity: 0, translateY: 8 });
    a.animate(els, { opacity: 1, translateY: 0, duration: 380, delay: a.stagger(70), ease: 'outQuad' });
    a.animate(drawn, { draw: '0 1', duration: 420, delay: a.stagger(70, { start: 180 }), ease: 'inOutQuad' });
    // One dot travels the whole route once, so the order of the steps is easy to follow.
    if (paths.length) {
      var d = all.map(function (p) { return p.getAttribute('d'); }).join(' '), route = s('path', { d: d, fill: 'none' });
      stage.querySelector('.dg-wires').appendChild(route);
      var dot = s('circle', { r: 4, 'class': 'dg-dot' }); stage.querySelector('.dg-wires').appendChild(dot);
      var mp = a.svg.createMotionPath(route);
      a.animate(dot, { translateX: mp.translateX, translateY: mp.translateY, opacity: [{ to: 1, duration: 80 }, { to: 1, duration: 1800 }, { to: 0, duration: 200 }], duration: 2100, delay: 500 + els.length * 70, ease: 'linear' });
    }
  }

  /* ---------- rings and sparklines ---------- */
  function ring(done, total) {
    var pct = total ? Math.max(0, Math.min(100, Math.round(done / total * 100))) : 0;
    var e = s('svg', { 'class': 'dg-ring', viewBox: '0 0 24 24', width: 24, height: 24, role: 'img', 'aria-label': done + ' of ' + total + ' done' });
    e.appendChild(s('circle', { cx: 12, cy: 12, r: 9, 'class': 'tr', fill: 'none', 'stroke-width': 3 }));
    e.appendChild(s('circle', { cx: 12, cy: 12, r: 9, 'class': 'pr', fill: 'none', 'stroke-width': 3, pathLength: 100, 'stroke-dasharray': pct + ' 100', transform: 'rotate(-90 12 12)', 'stroke-linecap': 'round' }));
    return e;
  }
  function spark(values, target) {
    var v = values.map(parseFloat).filter(function (x) { return isFinite(x); });
    if (v.length < 2) return null;
    var w = 84, ht = 24, all = v.concat(isFinite(target) ? [target] : []), lo = Math.min.apply(null, all), hi = Math.max.apply(null, all);
    var span = hi - lo || 1, e = s('svg', { 'class': 'dg-spark', viewBox: '0 0 ' + w + ' ' + ht, width: w, height: ht, role: 'img', 'aria-label': 'history: ' + v.join(', ') });
    function y(x) { return 3 + (ht - 6) * (1 - (x - lo) / span); }
    if (isFinite(target)) e.appendChild(s('line', { x1: 0, x2: w, y1: y(target), y2: y(target), 'class': 'tg' }));
    var pts = v.map(function (x, i) { return (i / (v.length - 1) * (w - 6) + 3).toFixed(1) + ',' + y(x).toFixed(1); });
    e.appendChild(s('polyline', { points: pts.join(' '), 'class': 'ln', fill: 'none' }));
    var lp = pts[pts.length - 1].split(','); e.appendChild(s('circle', { cx: lp[0], cy: lp[1], r: 2.5, 'class': 'ed' }));
    return e;
  }

  /* ---------- bars ---------- */
  function bars(box, rows, opts) {
    opts = opts || {};
    box.className = 'dg dg-bars'; box.textContent = '';
    if (opts.title) box.appendChild(h('div', 'dg-title', opts.title));
    var max = parseFloat(opts.max) || Math.max.apply(null, rows.map(function (r) { return parseFloat(r.value) || 0; })) || 1;
    var fills = [];
    rows.forEach(function (r) {
      var row = h('div', 'dg-row' + (r.status ? ' ' + r.status : ''));
      var lab = h('div', 'lab', r.label); if (r.note) lab.appendChild(h('small', null, r.note));
      var tr = h('div', 'trk'), f = h('i'); var pct = Math.max(0, Math.min(100, (parseFloat(r.value) || 0) / max * 100));
      tr.appendChild(f); fills.push([f, pct]);
      row.appendChild(lab); row.appendChild(tr); row.appendChild(h('div', 'val', r.value + (opts.unit ? ' ' + opts.unit : '')));
      box.appendChild(row);
    });
    var a = anime();
    function set() { fills.forEach(function (x) { x[0].style.width = x[1] + '%'; }); }
    if (a && root.IntersectionObserver) {
      fills.forEach(function (x) { x[0].style.width = '0%'; });
      var io = new IntersectionObserver(function (ents) {
        if (!ents.some(function (e) { return e.isIntersecting; })) return; io.disconnect();
        fills.forEach(function (x, i) { a.animate(x[0], { width: ['0%', x[1] + '%'], duration: 600, delay: i * 70, ease: 'outQuad' }); });
      }, { threshold: 0.2 });
      io.observe(box);
    } else set();
    return box;
  }


  /* ---------- plot: line charts you can read by dragging, like the run inspector ---------- */
  var GROUPS = {};
  function nice(lo, hi) {
    if (!(hi > lo)) { hi = lo + 1; lo = lo - 1; }
    var raw = (hi - lo) / 4, mag = Math.pow(10, Math.floor(Math.log10(raw))), q = raw / mag, st = (q <= 1 ? 1 : q <= 2 ? 2 : q <= 2.5 ? 2.5 : q <= 5 ? 5 : 10) * mag;
    var a = Math.floor(lo / st + 1e-9) * st, b = Math.ceil(hi / st - 1e-9) * st, out = [];
    for (var v = a; v <= b + st / 2; v += st) out.push(+v.toFixed(10));
    return { ticks: out, dec: Math.max(0, -Math.floor(Math.log10(st) + 1e-9) + (q > 2 && q <= 2.5 ? 1 : 0)) };
  }
  function fmt(v, dec) { if (!isFinite(v)) return '–'; var t = Math.abs(v).toFixed(dec).split('.'); t[0] = t[0].replace(/\B(?=(\d{3})+$)/g, ','); return (v < 0 ? '−' : '') + t.join('.'); }
  function plot(box, data, opts) {
    var names = data.names, X = data.x, Y = data.y, hidden = {}, dashed = {}, cur = X.length - 1, W = 0;
    (opts.dashed || '').split('|').forEach(function (n) { n = n.trim(); if (n) dashed[n] = 1; });
    box.className = 'dg dg-plot'; box.textContent = '';
    var head = h('div', 'dg-phead');
    if (opts.title) head.appendChild(h('div', 'dg-title', opts.title));
    var read = h('div', 'dg-read'); head.appendChild(read); box.appendChild(head);
    var leg = h('div', 'dg-plegend'); box.appendChild(leg);
    var at = h('div', 'dg-pat'); box.appendChild(at);
    var ht = Math.max(140, Math.min(420, parseInt(opts.height, 10) || 220));
    var svg = s('svg', { 'class': 'dg-psvg', role: 'img', tabindex: '0', 'aria-label': (opts.title || 'Plot') + ': ' + names.join(', ') + ' against ' + (opts.x || 'x') }); box.appendChild(svg);
    var xdec = Math.min(4, Math.max(0, Math.max.apply(null, X.map(function (v) { var p = String(v).split('.')[1]; return p ? p.length : 0; }))));
    var marks = (opts.mark || []).map(function (m) { var p = m.split('|'); return { x: parseFloat(p[0]), label: (p[1] || '').trim() }; }).filter(function (m) { return isFinite(m.x); });
    var targets = (opts.target || []).map(function (m) { var p = m.split('|'); return { y: parseFloat(p[0]), label: (p[1] || '').trim() }; }).filter(function (m) { return isFinite(m.y); });
    var swatch = [];
    names.forEach(function (n, k) {
      var b = h('button', 'dg-pkey s' + (k % 5 + 1) + (dashed[n] ? ' dash' : '')); b.type = 'button'; b.setAttribute('aria-pressed', 'true');
      b.appendChild(h('i')); b.appendChild(document.createTextNode(n)); var v = h('b'); b.appendChild(v); swatch.push(v);
      b.addEventListener('click', function () { hidden[k] = !hidden[k]; b.setAttribute('aria-pressed', String(!hidden[k])); draw(); });
      leg.appendChild(b);
    });
    var L = 52, R = 12, T = 18, B = 26, x0 = Math.min.apply(null, X), x1 = Math.max.apply(null, X), line, dots = [], ydec = 0, sx, sy;
    function draw() {
      W = svg.clientWidth || box.clientWidth || 600; svg.setAttribute('viewBox', '0 0 ' + W + ' ' + ht); svg.setAttribute('height', ht);
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      var lo = Infinity, hi = -Infinity;
      Y.forEach(function (col, k) { if (hidden[k]) return; col.forEach(function (v) { if (isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; } }); });
      targets.forEach(function (t) { lo = Math.min(lo, t.y); hi = Math.max(hi, t.y); });
      if (!isFinite(lo)) { lo = 0; hi = 1; }
      var tk = nice(lo, hi); lo = tk.ticks[0]; hi = tk.ticks[tk.ticks.length - 1]; ydec = tk.dec;
      sx = function (v) { return L + (x1 > x0 ? (v - x0) / (x1 - x0) : 0.5) * (W - L - R); };
      sy = function (v) { return T + (hi - v) / (hi - lo) * (ht - T - B); };
      tk.ticks.forEach(function (v) { svg.appendChild(s('line', { x1: L, x2: W - R, y1: sy(v), y2: sy(v), 'class': 'gr' })); var t = s('text', { x: L - 6, y: sy(v) + 4, 'text-anchor': 'end' }); t.textContent = fmt(v, ydec); svg.appendChild(t); });
      var xt = nice(x0, x1), room = opts.x ? 8 * opts.x.length + 16 : 0; xt.ticks.forEach(function (v) { if (v < x0 - 1e-9 || v > x1 + 1e-9 || sx(v) > W - R - room) return; var t = s('text', { x: sx(v), y: ht - 7, 'text-anchor': 'middle' }); t.textContent = fmt(v, xt.dec); svg.appendChild(t); });
      if (opts.y) { var yl = s('text', { x: L, y: 11, 'class': 'ax' }); yl.textContent = opts.y; svg.appendChild(yl); }
      if (opts.x) { var xl = s('text', { x: W - R, y: ht - 7, 'text-anchor': 'end', 'class': 'ax' }); xl.textContent = opts.x; svg.appendChild(xl); }
      targets.forEach(function (t) { svg.appendChild(s('line', { x1: L, x2: W - R, y1: sy(t.y), y2: sy(t.y), 'class': 'tg' })); if (t.label) { var lb = s('text', { x: W - R, y: sy(t.y) - 4, 'text-anchor': 'end', 'class': 'mk' }); lb.textContent = t.label; svg.appendChild(lb); } });
      marks.forEach(function (m) { svg.appendChild(s('line', { x1: sx(m.x), x2: sx(m.x), y1: T - 4, y2: ht - B, 'class': 'mkl' })); if (m.label) { var lb = s('text', { x: sx(m.x) + 4, y: T + 8, 'class': 'mk' }); lb.textContent = m.label; svg.appendChild(lb); } });
      Y.forEach(function (col, k) {
        if (hidden[k]) return;
        var d = '', pen = false; col.forEach(function (v, i) { if (!isFinite(v)) { pen = false; return; } d += (pen ? 'L' : 'M') + sx(X[i]).toFixed(1) + ' ' + sy(v).toFixed(1); pen = true; });
        svg.appendChild(s('path', { d: d, 'class': 'ln s' + (k % 5 + 1) + (dashed[names[k]] ? ' dash' : '') }));
      });
      line = s('line', { y1: T - 4, y2: ht - B, 'class': 'cur' }); svg.appendChild(line);
      dots = names.map(function (n, k) { var c = s('circle', { r: 4.5, 'class': 'dt s' + (k % 5 + 1) }); svg.appendChild(c); return c; });
      show(cur);
    }
    function show(i) {
      cur = Math.max(0, Math.min(X.length - 1, i)); var x = sx(X[cur]);
      line.setAttribute('x1', x); line.setAttribute('x2', x);
      names.forEach(function (n, k) { var v = Y[k][cur], ok = !hidden[k] && isFinite(v); dots[k].setAttribute('cx', x); dots[k].setAttribute('cy', ok ? sy(v) : -20); dots[k].setAttribute('visibility', ok ? 'visible' : 'hidden'); swatch[k].textContent = isFinite(v) ? fmt(v, data.dec[k]) : '–'; });
      var mk = marks.filter(function (m) { return Math.abs(m.x - X[cur]) < 1e-9; }).map(function (m) { return m.label; });
      at.textContent = (opts.x ? opts.x.split(',')[0] + ' ' : 'at ') + fmt(X[cur], xdec) + (mk.length ? ' · ' + mk.join(', ') : '');
    }
    function nearest(px) { var v = x0 + (px - L) / (W - L - R) * (x1 - x0), b = 0; for (var i = 1; i < X.length; i++) if (Math.abs(X[i] - v) < Math.abs(X[b] - v)) b = i; return b; }
    function go(i, quiet) { show(i); if (opts.group && !quiet) (GROUPS[opts.group] || []).forEach(function (p) { if (p !== api) p.follow(X[cur]); }); }
    var api = { follow: function (xv) { var b = 0; for (var i = 1; i < X.length; i++) if (Math.abs(X[i] - xv) < Math.abs(X[b] - xv)) b = i; show(b); } };
    if (opts.group) (GROUPS[opts.group] = GROUPS[opts.group] || []).push(api);
    var from = null, scrub = false;
    function px(e) { return e.clientX - svg.getBoundingClientRect().left; }
    svg.addEventListener('pointerdown', function (e) { from = [e.clientX, e.clientY]; scrub = e.pointerType === 'mouse'; if (scrub) { svg.setPointerCapture(e.pointerId); go(nearest(px(e))); } });
    svg.addEventListener('pointermove', function (e) {
      if (from && !scrub) { var dx = Math.abs(e.clientX - from[0]), dy = Math.abs(e.clientY - from[1]); if (dx > 8 && dx > dy) { scrub = true; svg.setPointerCapture(e.pointerId); } }
      if (scrub || e.pointerType === 'mouse') go(nearest(px(e)));
    });
    function stop() { from = null; scrub = false; }
    svg.addEventListener('pointerup', stop); svg.addEventListener('pointercancel', stop);
    svg.addEventListener('click', function (e) { go(nearest(px(e))); });
    svg.addEventListener('keydown', function (e) { var st = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (st) { go(cur + st * (e.shiftKey ? 10 : 1)); e.preventDefault(); } });
    var rt; root.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { if (box.isConnected && svg.clientWidth !== W) draw(); }, 120); });
    requestAnimationFrame(draw);
    return box;
  }

  /* ---------- Markdown code blocks ---------- */
  function fromBlock(code, opts) {
    var m = /(?:^|\s)language-(flow|bars|plot)(?:\s|$)/.exec(code.className || ''); if (!m) return false;
    var kind = m[1], src = parse(kind, code.textContent), box = h('div'), o = src.opts;
    if (kind === 'flow') {
      var nodes = src.rows.filter(function (r) { return r[0]; }).map(function (r) { return { title: r[0], note: r[1] || '', who: /^(you|agent|gate|passed|doing|later)$/.test(r[2] || '') ? r[2] : '', href: r[3] || '' }; });
      if (!nodes.length) return false;
      flow(box, nodes, { title: o.title, loop: o.loop, link: opts && opts.link });
    } else if (kind === 'plot') {
      var names = (o.series || '').split('|').map(function (x) { return x.trim(); }).filter(Boolean), xs = [], ys = [];
      var data = src.rows.filter(function (r) { return r.length >= 2 && isFinite(parseFloat(r[0])); }).slice(0, 5000);
      if (data.length < 2) return false;
      var n = Math.max.apply(null, data.map(function (r) { return r.length - 1; }));
      for (var k = 0; k < n; k++) { ys.push([]); if (!names[k]) names[k] = 'Series ' + (k + 1); }
      names = names.slice(0, n);
      data.forEach(function (r) { xs.push(parseFloat(r[0])); for (var k = 0; k < n; k++) { var v = r[k + 1]; ys[k].push(v === undefined || v === '' ? NaN : parseFloat(v)); } });
      var decs = ys.map(function (col, k) { var d = 0; data.forEach(function (r) { var p = String(r[k + 1] || '').split('.')[1]; if (p && p.length > d) d = p.length; }); return Math.min(4, d); });
      plot(box, { names: names, x: xs, y: ys, dec: decs }, o);
    } else {
      var rows = src.rows.filter(function (r) { return r[0] && isFinite(parseFloat(r[1])); }).map(function (r) { return { label: r[0], value: r[1], note: r[2] || '', status: /^(passed|doing|later)$/.test(r[3] || '') ? r[3] : '' }; });
      if (!rows.length) return false;
      bars(box, rows, { title: o.title, unit: o.unit, max: o.max });
    }
    if (o.id) box.setAttribute('data-cid', o.id);
    if (o.source || o.id) {
      var foot = h('div', 'dg-src');
      if (o.source) foot.appendChild(h('span', null, 'Source: ' + o.source));
      if (opts && opts.copy) { var cb = h('button', 'dg-copy', 'Copy for an agent'); cb.type = 'button'; cb.addEventListener('click', function () { opts.copy({ id: o.id || '', title: o.title || '', source: o.source || '', kind: kind }, cb); }); foot.appendChild(cb); }
      box.appendChild(foot);
    }
    var pre = code.parentNode; pre.parentNode.replaceChild(box, pre);
    return true;
  }
  /* ---------- two pictures with a handle ---------- */
  var SIDE = /^\s*(Left|Right),\s*([^:]{1,60}):\s*/;
  // The local Irulan writes a picture as img, br, span.note; the online one as figure.pic, whose img arrives later.
  function pictureParts(scope) {
    var out = [];
    Array.prototype.slice.call(scope.querySelectorAll('figure.pic')).forEach(function (f) { out.push({ el: f, cap: f.querySelector('figcaption'), src: f.querySelector('.dg-src'), end: f }); });
    Array.prototype.slice.call(scope.querySelectorAll('p > img')).forEach(function (im) {
      var br = im.nextElementSibling, note = br && br.tagName === 'BR' ? br.nextElementSibling : null;
      if (note && note.className === 'note') out.push({ el: im, cap: note, br: br, end: note });
    });
    return out;
  }
  function nextTo(a, b) {      // nothing but white space, a line break or an empty paragraph stands between them
    var n = a.nextSibling;
    while (n && n !== b) { if (n.textContent.trim() || (n.nodeType === 1 && !/^(BR|P)$/.test(n.tagName))) return false; n = n.nextSibling; }
    return n === b;
  }
  function compare(left, right) {
    var box = h('div', 'dg dg-cmp'), view = h('div', 'dg-cmpview'), grip = h('div', 'dg-cmpgrip'), knob = h('span', 'dg-cmpknob'), notes = h('div', 'dg-cmpnotes');
    var names = [], at = 50, from = null, drag = false, moved = false;
    left.end.parentNode.insertBefore(box, left.el);
    [right, left].forEach(function (p) {
      var side = p === left ? 'left' : 'right', layer = h('div', 'dg-cmplayer ' + side), name = SIDE.exec(p.cap.textContent)[2];
      name = name.charAt(0).toUpperCase() + name.slice(1); names[p === left ? 0 : 1] = name;
      if (p.br) p.br.parentNode.removeChild(p.br);
      layer.appendChild(p.el); layer.appendChild(h('span', 'dg-cmplab', name)); view.appendChild(layer);
      p.layer = layer;
    });
    // Where the pictures come from stays on the page, folded, so that the two captions can be read.
    var from_ = h('details', 'dg-cmpsrc'); from_.appendChild(h('summary', '', 'Where these pictures come from'));
    [left, right].forEach(function (p) {
      var br = p.src ? null : p.cap.querySelector('br'), src = p.src;
      if (br) { src = h('div'); while (br.nextSibling) src.appendChild(br.nextSibling); br.parentNode.removeChild(br); }
      notes.appendChild(p.cap); if (src) from_.appendChild(src);
    });
    if (from_.childNodes.length > 1) notes.appendChild(from_);
    grip.appendChild(knob); view.appendChild(grip); box.appendChild(view); box.appendChild(notes);
    grip.tabIndex = 0; grip.setAttribute('role', 'slider'); grip.setAttribute('aria-label', names[0] + ' on the left, ' + names[1] + ' on the right');
    grip.setAttribute('aria-valuemin', '0'); grip.setAttribute('aria-valuemax', '100');
    function set(v) {
      at = Math.max(0, Math.min(100, v));
      left.layer.style.clipPath = left.layer.style.webkitClipPath = 'inset(0 ' + (100 - at) + '% 0 0)';
      right.layer.style.clipPath = right.layer.style.webkitClipPath = 'inset(0 0 0 ' + at + '%)';
      grip.style.left = at + '%'; grip.setAttribute('aria-valuenow', String(Math.round(at)));
    }
    function to(e) { var r = view.getBoundingClientRect(); set((e.clientX - r.left) / r.width * 100); }
    function hold(e) { drag = moved = true; try { view.setPointerCapture(e.pointerId); } catch (x) { /* the pointer has gone */ } to(e); }
    view.addEventListener('pointerdown', function (e) {
      if (e.button) return;
      from = [e.clientX, e.clientY]; moved = false;
      if (e.pointerType === 'mouse' || grip.contains(e.target)) hold(e);
    });
    // A finger that goes up or down scrolls the page (touch-action: pan-y); one that goes sideways moves the handle.
    view.addEventListener('pointermove', function (e) {
      if (from && !drag) { var dx = Math.abs(e.clientX - from[0]), dy = Math.abs(e.clientY - from[1]); if (dx > 6 && dx > dy) hold(e); }
      else if (drag) to(e);
    });
    function stop() { from = null; drag = false; }
    view.addEventListener('pointerup', stop); view.addEventListener('pointercancel', stop);
    view.addEventListener('click', function (e) { e.stopPropagation(); if (!moved) to(e); }, true);      // a tap jumps there; the picture does not zoom
    view.addEventListener('dragstart', function (e) { e.preventDefault(); });
    grip.addEventListener('keydown', function (e) {
      var st = { ArrowLeft: -2, ArrowRight: 2 }[e.key];
      if (st) set(at + st * (e.shiftKey ? 5 : 1)); else if (e.key === 'Home') set(0); else if (e.key === 'End') set(100); else return;
      e.preventDefault();
    });
    // Two pictures of another shape do not show the same view: say so instead of comparing them.
    var shape = {};
    view.addEventListener('load', function (e) {
      if (e.target.tagName !== 'IMG') return;
      shape[left.layer.contains(e.target) ? 'l' : 'r'] = e.target.naturalWidth / e.target.naturalHeight; check();
    }, true);
    function check() { if (shape.l && shape.r && Math.abs(shape.l / shape.r - 1) > 0.01 && !box.querySelector('.dg-cmpwarn')) box.insertBefore(h('div', 'dg-cmpwarn', 'These two pictures have different shapes, so they do not show the same view.'), notes); }
    [['l', left], ['r', right]].forEach(function (x) { var im = x[1].layer.querySelector('img'); if (im && im.naturalWidth) shape[x[0]] = im.naturalWidth / im.naturalHeight; });
    check(); set(50);
    return box;
  }
  function compares(scope) {
    var ps = pictureParts(scope), done = 0;
    for (var i = 0; i + 1 < ps.length; i++) {
      var a = ps[i], b = ps[i + 1], l = a.cap && SIDE.exec(a.cap.textContent), r = b.cap && SIDE.exec(b.cap.textContent);
      if (l && r && l[1] === 'Left' && r[1] === 'Right' && nextTo(a.end, b.el)) { compare(a, b); done++; i++; }
    }
    return done;
  }

  function enhance(scope, opts) {
    var done = compares(scope);
    Array.prototype.slice.call(scope.querySelectorAll('pre > code')).forEach(function (c) { if (fromBlock(c, opts)) done++; });
    return done;
  }

  root.Diagrams = { enhance: enhance, flow: flow, bars: bars, plot: plot, ring: ring, spark: spark, parse: parse };
})(window);
