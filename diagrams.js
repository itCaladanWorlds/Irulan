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
*/
(function (root) {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg', uid = 0;
  var reduce = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function h(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function s(tag, attrs) { var e = document.createElementNS(NS, tag); for (var k in attrs || {}) e.setAttribute(k, attrs[k]); return e; }
  function anime() { return root.anime && !reduce ? root.anime : null; }

  /* ---------- parsing ---------- */
  var OPTIONS = { flow: ['title', 'loop'], bars: ['title', 'unit', 'max'] };
  function parse(kind, src) {
    var opts = {}, rows = [];
    String(src).split('\n').forEach(function (line) {
      if (!line.trim()) return;
      var m = /^([a-z]+):\s*(.*)$/.exec(line);
      if (m && (OPTIONS[kind] || []).indexOf(m[1]) >= 0) { opts[m[1]] = m[2].trim(); return; }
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

  /* ---------- Markdown code blocks ---------- */
  function fromBlock(code, opts) {
    var m = /(?:^|\s)language-(flow|bars)(?:\s|$)/.exec(code.className || ''); if (!m) return false;
    var kind = m[1], src = parse(kind, code.textContent), box = h('div'), o = src.opts;
    if (kind === 'flow') {
      var nodes = src.rows.filter(function (r) { return r[0]; }).map(function (r) { return { title: r[0], note: r[1] || '', who: /^(you|agent|gate|passed|doing|later)$/.test(r[2] || '') ? r[2] : '', href: r[3] || '' }; });
      if (!nodes.length) return false;
      flow(box, nodes, { title: o.title, loop: o.loop, link: opts && opts.link });
    } else {
      var rows = src.rows.filter(function (r) { return r[0] && isFinite(parseFloat(r[1])); }).map(function (r) { return { label: r[0], value: r[1], note: r[2] || '', status: /^(passed|doing|later)$/.test(r[3] || '') ? r[3] : '' }; });
      if (!rows.length) return false;
      bars(box, rows, { title: o.title, unit: o.unit, max: o.max });
    }
    var pre = code.parentNode; pre.parentNode.replaceChild(box, pre);
    return true;
  }
  function enhance(scope, opts) {
    var done = 0;
    Array.prototype.slice.call(scope.querySelectorAll('pre > code')).forEach(function (c) { if (fromBlock(c, opts)) done++; });
    return done;
  }

  root.Diagrams = { enhance: enhance, flow: flow, bars: bars, ring: ring, spark: spark, parse: parse };
})(window);
