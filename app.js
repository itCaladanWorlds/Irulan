/* Irulan online: a read-only window on the Ix wiki.
   This file and this repository hold no wiki content. Pages live in the database and are returned only to a
   signed-in founder (the check is in the database, see patch-11-irulan.sql in the plan folder).
   The two values below are public by design, the same as in Mentat's repository. */
(function () {
  'use strict';
  var URL_ = 'https://nssgftrgbqdlsbzszjfh.supabase.co';
  var KEY = 'sb_publishable_IzwZuRGki3UuVh8o71jqgA_8Jfs0y0H';
  var sb = window.supabase.createClient(URL_, KEY);
  var $ = function (id) { return document.getElementById(id); };
  var state = { index: null, user: null };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function when(t) { if (!t) return ''; var d = new Date(t); return isNaN(d) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); }
  function link(path, frag) { return '#/p/' + path.split('/').map(encodeURIComponent).join('/') + (frag ? '?h=' + encodeURIComponent(frag) : ''); }
  function slug(s) { return s.toLowerCase().replace(/<[^>]+>/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }

  /* ---------- sign-in ---------- */
  function showGate(note) { $('app').hidden = true; $('gate').hidden = false; $('gate-note').textContent = note || ''; $('f-email').hidden = false; $('f-code').hidden = true; }
  $('f-email').addEventListener('submit', function (e) {
    e.preventDefault();
    var email = $('email').value.trim().toLowerCase();
    $('gate-note').textContent = 'Sending…';
    sb.auth.signInWithOtp({ email: email, options: { shouldCreateUser: false } }).then(function (r) {
      // Sign-ups are off. An address that was never invited gets the same answer, so nobody learns who is on the list.
      if (r.error && !/signups not allowed|not found/i.test(r.error.message)) { $('gate-note').textContent = 'Could not send a code: ' + r.error.message; return; }
      $('gate-note').textContent = ''; $('sent').textContent = 'If ' + email + ' is invited, a code is on its way. It expires in an hour.';
      $('f-email').hidden = true; $('f-code').hidden = false; $('code').focus();
    });
  });
  $('f-code').addEventListener('submit', function (e) {
    e.preventDefault();
    sb.auth.verifyOtp({ email: $('email').value.trim().toLowerCase(), token: $('code').value.trim(), type: 'email' }).then(function (r) {
      if (r.error) { $('gate-note').textContent = 'That code did not work. Check it, or send a new one.'; return; }
      start();
    });
  });
  $('again').addEventListener('click', function () { showGate(''); });

  /* ---------- data ---------- */
  function rpc(fn, args) { return sb.rpc(fn, args || {}).then(function (r) { if (r.error) throw r.error; return r.data; }); }
  function shelves() {
    var order = [], by = {};
    state.index.pages.forEach(function (p) { if (!by[p.shelf]) { by[p.shelf] = []; order.push(p.shelf); } by[p.shelf].push(p); });
    return order.map(function (s) { return { name: s, pages: by[s] }; });
  }
  function known(path) { return state.index.pages.some(function (p) { return p.path === path; }); }

  /* ---------- markdown ---------- */
  function resolve(base, href) {
    var parts = base.split('/'); parts.pop();
    href.split('/').forEach(function (seg) { if (seg === '..') parts.pop(); else if (seg && seg !== '.') parts.push(seg); });
    return parts.join('/');
  }
  function render(page) {
    var body = page.body, front = '';
    var m = /^---\n([\s\S]*?)\n---\n?/.exec(body);
    if (m) {
      body = body.slice(m[0].length);
      front = '<div class="front">' + m[1].split('\n').map(function (l) { var i = l.indexOf(':'); if (i < 0 || !l.slice(i + 1).trim()) return ''; return '<span><b>' + esc(l.slice(0, i).replace(/_/g, ' ')) + '</b>' + esc(l.slice(i + 1).trim().replace(/^\[|\]$/g, '')) + '</span>'; }).join('') + '</div>';
    }
    var html = window.DOMPurify.sanitize(window.marked.parse(body, { gfm: true }), { FORBID_TAGS: ['style', 'form', 'input', 'iframe', 'img'], FORBID_ATTR: ['style', 'onerror', 'onclick'] });
    var box = document.createElement('div'); box.innerHTML = html;
    var toc = [];
    box.querySelectorAll('h1,h2,h3,h4').forEach(function (h) { h.id = slug(h.textContent); if (h.tagName === 'H2' || h.tagName === 'H3') toc.push({ n: h.tagName === 'H2' ? 2 : 3, id: h.id, t: h.textContent }); });
    box.querySelectorAll('table').forEach(function (t) { var w = document.createElement('div'); w.className = 'scroll'; t.parentNode.insertBefore(w, t); w.appendChild(t); });
    box.querySelectorAll('a[href]').forEach(function (a) {
      var href = a.getAttribute('href');
      if (/^[a-z]+:/i.test(href)) { a.target = '_blank'; a.rel = 'noopener noreferrer'; return; }
      if (href.charAt(0) === '#') { a.setAttribute('href', link(page.path, href.slice(1))); return; }
      var bits = href.split('#'), target = resolve(page.path, bits[0]);
      if (known(target)) a.setAttribute('href', link(target, bits[1]));
      else { a.removeAttribute('href'); a.title = 'This page is not in the online copy'; a.style.cssText = ''; a.className = 'note'; }
    });
    box.querySelectorAll('code').forEach(function (c) {
      if (c.parentNode.tagName === 'PRE' || c.parentNode.tagName === 'A') return;
      var t = c.textContent.split(' ')[0].replace(/[.,;:]$/, '');
      if (/\.md$/.test(t) && known(t)) { var a = document.createElement('a'); a.className = 'file'; a.href = link(t); c.parentNode.insertBefore(a, c); a.appendChild(c); }
    });
    return { html: front + box.innerHTML, toc: toc };
  }

  /* ---------- views ---------- */
  function rail(on) {
    var h = '<a class="brand" href="#/"><span class="mark"><i></i></span>Irulan</a>' +
      '<a class="it' + (on === 'home' ? ' on' : '') + '" href="#/">Home</a><a class="it' + (on === 'bench' ? ' on' : '') + '" href="#/bench">Benchmarks</a><div class="sep"></div><div class="lab">Shelves</div>';
    shelves().forEach(function (s) { h += '<a class="it' + (on === s.name ? ' on' : '') + '" href="#/shelf/' + encodeURIComponent(s.name) + '">' + esc(s.name) + ' <span>' + s.pages.length + '</span></a>'; });
    h += '<div class="who">' + esc(state.user || '') + '<br><button id="out">Sign out</button></div>';
    $('rail').innerHTML = h;
    $('out').addEventListener('click', function () { sb.auth.signOut().then(function () { location.hash = ''; showGate('You are signed out.'); }); });
  }
  function pill(status) { var s = (status || '').toLowerCase(); var c = s.indexOf('passed') === 0 ? 'passed' : s.indexOf('in progress') === 0 ? 'doing' : ''; return '<span class="pill ' + c + '">' + esc(status) + '</span>'; }
  function stamp() { var s = state.index.site || {}; return '<p class="stamp">Read-only copy, published from the Mac mini ' + esc(when(s.pushed_at) || 'never') + '. Editing happens on the Mac mini.</p>'; }

  function home() {
    rail('home');
    var site = state.index.site || {}, gates = site.gates || [];
    var cur = gates.filter(function (g) { return (g.status || '').toLowerCase().indexOf('passed') !== 0; })[0];
    var h = '<h1>Where we are</h1>' + stamp();
    if (cur) h += '<div class="card focus"><div class="k">Focus now · gate ' + esc(cur.gate) + '</div><div class="t">' + esc(cur.step) + '</div><div>' + esc(site.goal || '') + '</div><p class="note">Passes when you: ' + esc((cur.check || '').replace(/^./, function (c) { return c.toLowerCase(); })) + '.</p></div>';
    h += '<h2>The six steps</h2><div class="steps" id="steps">' + gates.map(function (g) { return '<div class="card step' + ((g.status || '').toLowerCase().indexOf('passed') === 0 ? ' passed' : '') + '" data-gate="' + esc(g.gate) + '"><span class="g">' + esc(g.gate) + '</span><b>' + esc(g.step) + '</b>' + pill(g.status) + '<div class="note" style="margin-top:6px"></div></div>'; }).join('') + '</div>';
    h += '<div id="waiting"></div><h2>Changed most recently</h2><div class="card rows">';
    state.index.pages.slice().filter(function (p) { return p.changed_at; }).sort(function (a, b) { return a.changed_at < b.changed_at ? 1 : -1; }).slice(0, 8).forEach(function (p) {
      h += '<a href="' + link(p.path) + '"><b>' + esc(p.title) + '</b><span class="meta">' + esc(p.shelf) + ' · ' + esc(when(p.changed_at)) + '</span><span class="s">' + esc(p.summary) + '</span></a>';
    });
    h += '</div><h2>Shelves</h2><div class="grid">' + shelves().map(function (s) { return '<a class="card" href="#/shelf/' + encodeURIComponent(s.name) + '"><h3>' + esc(s.name) + '</h3><p class="note">' + s.pages.length + ' page' + (s.pages.length === 1 ? '' : 's') + '</p></a>'; }).join('') + '</div>';
    $('view').innerHTML = h;
    // Task status has one home, Mentat's tables. A founder may read them; if that fails the page still stands.
    sb.schema('work').from('items').select('title,status,kind,fields').is('archived_at', null).eq('kind', 'task').limit(1000).then(function (r) {
      if (r.error || !r.data || !$('steps')) return;
      var by = {}; r.data.forEach(function (t) { var g = t.fields && t.fields.gate; if (g && t.status !== 'dropped') (by[g] = by[g] || []).push(t); });
      $('steps').querySelectorAll('.step').forEach(function (el) {
        var ts = by[el.getAttribute('data-gate')] || []; if (!ts.length) return;
        var done = ts.filter(function (t) { return t.status === 'done'; }).length, doing = ts.some(function (t) { return t.status === 'doing' || t.status === 'waiting'; });
        el.querySelector('.note').textContent = done + ' of ' + ts.length + ' tasks done';
        if (doing && !el.classList.contains('passed')) { el.classList.add('doing'); var p = el.querySelector('.pill'); p.className = 'pill doing'; p.textContent = 'In progress'; }
      });
      var mine = r.data.filter(function (t) { return t.status === 'waiting'; });
      if (mine.length) $('waiting').innerHTML = '<h2>Waiting on you</h2><div class="card rows">' + mine.slice(0, 10).map(function (t) { return '<a><b>' + esc(t.title) + '</b></a>'; }).join('') + '</div>';
    });
  }
  function shelf(name) {
    var s = shelves().filter(function (x) { return x.name === name; })[0];
    if (!s) return missing();
    rail(name);
    $('view').innerHTML = '<h1>' + esc(name) + '</h1><div class="grid">' + s.pages.map(function (p) { return '<a class="card" href="' + link(p.path) + '"><h3>' + esc(p.title) + '</h3><p>' + esc(p.summary) + '</p><p class="note">changed ' + esc(when(p.changed_at)) + '</p></a>'; }).join('') + '</div>';
  }
  function page(path, frag) {
    $('view').innerHTML = '<p class="note">Loading…</p>';
    rpc('irulan_page', { path: path }).then(function (p) {
      if (!p) return missing();
      rail(p.shelf);
      var r = render(p);
      $('view').innerHTML = '<div class="bar"><a class="meta" href="#/shelf/' + encodeURIComponent(p.shelf) + '">' + esc(p.shelf) + '</a><span class="meta">›</span><span class="meta">' + esc(p.path) + '</span><span class="meta">· changed ' + esc(when(p.changed_at)) + '</span></div>' +
        '<div class="doc"><article class="card">' + r.html + '</article>' + (r.toc.length > 2 ? '<aside class="toc"><div class="lab">On this page</div>' + r.toc.map(function (t) { return '<a class="l' + t.n + '" href="' + link(p.path, t.id) + '">' + esc(t.t) + '</a>'; }).join('') + '</aside>' : '') + '</div>';
      document.title = p.title + ' · Irulan';
      var el = frag && document.getElementById(frag); if (el) el.scrollIntoView(); else window.scrollTo(0, 0);
    }).catch(fail);
  }
  function results(q) {
    rail(null); $('q').value = q;
    rpc('irulan_search', { q: q, lim: 60 }).then(function (hits) {
      $('view').innerHTML = '<h1>' + hits.length + ' result' + (hits.length === 1 ? '' : 's') + ' for “' + esc(q) + '”</h1><div class="card rows">' + (hits.map(hitRow).join('') || '<a><span class="s">Nothing found. Every word must appear on the page; try fewer words.</span></a>') + '</div>';
    }).catch(fail);
  }
  function mark(snippet, q) { var h = esc(snippet.replace(/\s+/g, ' ')); q.trim().split(/\s+/).filter(function (w) { return w.length > 1; }).forEach(function (w) { h = h.replace(new RegExp('(' + esc(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig'), '<mark>$1</mark>'); }); return h; }
  function hitRow(h) { return '<a href="' + link(h.path) + '"><b>' + esc(h.title) + '</b><span class="meta">' + esc(h.shelf) + '</span><span class="s">' + mark(h.snippet || '', $('q').value) + '</span></a>'; }
  function bench() {
    rail('bench');
    var site = state.index.site || {}, ms = site.measurements || [];
    var h = '<h1>Benchmarks</h1>' + stamp();
    (site.gates || []).forEach(function (g) {
      h += '<div class="card" style="margin:12px 0"><div class="bar" style="margin:0"><h2 style="margin:0">' + esc(g.gate) + ' · ' + esc(g.step) + '</h2><span class="sp"></span>' + pill(g.status) + '</div><p><strong>Target.</strong> ' + esc(g.numbers) + '</p><p><strong>Your check.</strong> ' + esc(g.check) + '</p>';
      var mine = ms.filter(function (m) { return m.gate === g.gate; });
      if (!mine.length) { h += '<p class="note">Nothing measured yet.</p></div>'; return; }
      var groups = {}, order = [];
      mine.forEach(function (m) { var k = m.metric + '|' + (m.machine || ''); if (!groups[k]) { groups[k] = []; order.push(k); } groups[k].push(m); });
      h += '<div class="scroll"><table><thead><tr><th>What</th><th>Machine</th><th>Target</th><th>Latest</th><th>Met</th><th>History</th><th>Brief</th></tr></thead><tbody>';
      order.forEach(function (k) { var rows = groups[k], last = rows[rows.length - 1], ok = String(last.ok || '').toLowerCase();
        h += '<tr><td>' + esc(last.metric) + '</td><td>' + esc(last.machine) + '</td><td>' + esc(last.target) + '</td><td><strong>' + esc(last.value) + ' ' + esc(last.unit) + '</strong><div class="note">' + esc(last.date) + '</div></td><td><span class="pill ' + (ok === 'yes' || ok === 'no' ? ok : '') + '">' + ({ yes: 'Met', no: 'Missed' }[ok] || '?') + '</span></td><td class="note">' + esc(rows.slice(-8).map(function (r) { return r.value; }).join(' → ')) + '</td><td>' + esc(last.brief) + '</td></tr>'; });
      h += '</tbody></table></div></div>';
    });
    $('view').innerHTML = h;
  }
  function missing() { rail(null); $('view').innerHTML = '<h1>No such page</h1><p>It may be one of the pages kept only on the Mac mini (station set-up and agent rules are not published online).</p>'; }
  function fail(e) {
    if (e && (e.code === '42501' || /not allowed|permission denied|JWT/i.test(e.message || ''))) { sb.auth.signOut().then(function () { showGate('This account cannot read the wiki, or the sign-in has expired.'); }); return; }
    $('view').innerHTML = '<h1>Something went wrong</h1><p class="note">' + esc((e && e.message) || e) + '</p>';
  }

  /* ---------- routing ---------- */
  function route() {
    if (!state.index) return;
    $('live').style.display = 'none';
    var h = location.hash.replace(/^#\/?/, ''), q = '';
    var i = h.indexOf('?'); if (i >= 0) { q = h.slice(i + 1); h = h.slice(0, i); }
    var params = {}; q.split('&').forEach(function (kv) { var p = kv.split('='); if (p[0]) params[p[0]] = decodeURIComponent(p[1] || ''); });
    document.title = 'Irulan';
    if (!h) return home();
    if (h === 'bench') return bench();
    if (h === 'search') return results(params.q || '');
    if (h.indexOf('shelf/') === 0) return shelf(decodeURIComponent(h.slice(6)));
    if (h.indexOf('p/') === 0) return page(h.slice(2).split('/').map(decodeURIComponent).join('/'), params.h);
    missing();
  }
  window.addEventListener('hashchange', route);

  /* ---------- search box ---------- */
  var timer = 0, sel = -1;
  $('q').addEventListener('input', function () {
    clearTimeout(timer); var v = $('q').value.trim(); if (v.length < 2) { $('live').style.display = 'none'; return; }
    timer = setTimeout(function () { rpc('irulan_search', { q: v, lim: 8 }).then(function (hits) { sel = -1; $('live').innerHTML = hits.map(function (h) { return '<a href="' + link(h.path) + '"><b>' + esc(h.title) + '</b><br><small>' + esc(h.shelf) + ' · ' + mark(h.snippet || '', v) + '</small></a>'; }).join(''); $('live').style.display = hits.length ? 'block' : 'none'; }).catch(function () {}); }, 160);
  });
  $('q').addEventListener('keydown', function (e) {
    var a = $('live').querySelectorAll('a');
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && a.length) { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + a.length) % a.length; a.forEach(function (x, i) { x.className = i === sel ? 'sel' : ''; }); }
    else if (e.key === 'Enter' && sel >= 0) { e.preventDefault(); location.hash = a[sel].getAttribute('href'); }
    else if (e.key === 'Escape') { $('live').style.display = 'none'; $('q').blur(); }
  });
  $('f-search').addEventListener('submit', function (e) { e.preventDefault(); var v = $('q').value.trim(); if (v) location.hash = '#/search?q=' + encodeURIComponent(v); });
  document.addEventListener('keydown', function (e) { var typing = /INPUT|TEXTAREA/.test(document.activeElement.tagName); if ((e.key === '/' && !typing) || ((e.metaKey || e.ctrlKey) && e.key === 'k')) { e.preventDefault(); $('q').focus(); $('q').select(); } });
  document.addEventListener('click', function (e) { if (!$('live').contains(e.target) && e.target !== $('q')) $('live').style.display = 'none'; });

  /* ---------- start ---------- */
  function start() {
    sb.auth.getSession().then(function (r) {
      var s = r.data && r.data.session;
      if (!s) return showGate('');
      state.user = s.user && s.user.email;
      rpc('irulan_index').then(function (idx) { state.index = idx; $('gate').hidden = true; $('app').hidden = false; route(); }).catch(function (e) {
        if (e && (e.code === '42501' || /not allowed|permission denied/i.test(e.message || ''))) sb.auth.signOut().then(function () { showGate('This account cannot read the wiki.'); });
        else showGate('Could not load the wiki: ' + ((e && e.message) || e));
      });
    });
  }
  start();
})();
