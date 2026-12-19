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

  // What each shelf is for, and where it sits in time. Mirrors SHELVES in the plan's irulan.py.
  // Now is being built; Done and Built are facts; Planned is intent, not fact; the rest are reference.
  var NOTE = {
    'Now': 'What is being built at this moment: the goal, the gates, and only the briefs of the current step.',
    'Done': 'What has happened, written after the fact: one record per finished brief, lessons, the changelog.',
    'Built': 'How each system that exists works today. Empty until the first system is built.',
    'Planned': 'What is meant to happen, not what has: briefs for later steps, the roadmap, the architecture, the vision.',
    'Decisions': 'Every decision and specification that binds the work, each dated.',
    'Research': 'Studies and options. Inputs to decisions, not decisions or plans.',
    'Agent rules': 'What every agent reads.',
    'Archive': 'No longer current: the parked earlier backlog and dated reviews of the plan.'
  };
  var WHEN = { 'Now': 'Now', 'Done': 'Done', 'Built': 'Done', 'Planned': 'Planned' };
  function whenOf(shelf) { return WHEN[shelf] || 'Reference'; }
  function badge(shelf) { var w = whenOf(shelf); return '<span class="when ' + w.toLowerCase() + '">' + w + '</span>'; }
  var GROUPS = [['Timeline', ['Now', 'Done', 'Built', 'Planned']], ['Reference', ['Decisions', 'Research', 'Agent rules', 'Archive']]];
  function dlink(h) { if (h.indexOf('shelf:') === 0) return '#/shelf/' + encodeURIComponent(h.slice(6)); if (h.indexOf('step:') === 0) return '#/step/' + encodeURIComponent(h.slice(5)); return state.index && known(h) ? link(h) : null; }

  /* ---------- sign-in ---------- */
  function showGate(note) { $('app').hidden = true; $('gate').hidden = false; $('gate-note').textContent = note || ''; $('f-email').hidden = false; $('f-code').hidden = true; }
  // An email link that came back with an error (expired, or already opened by a mail scanner): say so and let the person ask again.
  if (/error_code=/.test(location.hash)) { history.replaceState(null, '', location.pathname); setTimeout(function () { showGate('That email link has expired or was already used. Send a new one, then type the code from the email if it shows one.'); }, 0); }
  $('f-email').addEventListener('submit', function (e) {
    e.preventDefault();
    var email = $('email').value.trim().toLowerCase();
    $('gate-note').textContent = 'Sending…';
    sb.auth.signInWithOtp({ email: email, options: { shouldCreateUser: false, emailRedirectTo: location.origin + location.pathname } }).then(function (r) {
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
  /* A shelf keeps one colour everywhere (rail, cards, rows, breadcrumb): the five series colours, in shelf order. */
  function hue(name) { var i = -1; shelves().some(function (s, k) { if (s.name === name) { i = k; return true; } }); return i < 0 ? '' : ' c' + (i % 5 + 1); }
  function tag(name) { return '<span class="tag' + hue(name) + '">' + esc(name) + '</span>'; }
  function ico(d) { return '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="' + d + '" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>'; }
  var ICON = { home: 'M3 8.5 8 4l5 4.5V13H3z', bench: 'M3.5 13V8M8 13V3.5M12.5 13V6', steps: 'M2.5 3.5h3v9h-3zM6.5 3.5h3v6h-3zM10.5 3.5h3v3h-3z' };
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
      else { a.removeAttribute('href'); a.title = 'This page is not in the online copy'; a.className = 'note'; }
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
    var by = {}; shelves().forEach(function (x) { by[x.name] = x; });
    var h = '<a class="brand" href="#/"><img class="mark" src="icon.svg" alt="">Irulan</a>' +
      '<a class="it' + (on === 'home' ? ' on' : '') + '" href="#/">' + ico(ICON.home) + 'Home</a><a class="it' + (on === 'steps' ? ' on' : '') + '" href="#/step" title="Every task of each step: done, being built, still to do">' + ico(ICON.steps) + 'Steps</a><a class="it' + (on === 'bench' ? ' on' : '') + '" href="#/bench">' + ico(ICON.bench) + 'Benchmarks</a>';
    var used = {};
    GROUPS.forEach(function (g) {
      var rows = g[1].filter(function (n) { return by[n] || g[0] === 'Timeline'; });
      if (!rows.length) return;
      h += '<div class="lab">' + esc(g[0]) + '</div>';
      rows.forEach(function (n) { used[n] = 1; h += '<a class="it' + (on === n ? ' on' : '') + '" href="#/shelf/' + encodeURIComponent(n) + '" title="' + esc(NOTE[n] || '') + '"><i class="dot' + hue(n) + '"></i>' + esc(n) + '<span>' + (by[n] ? by[n].pages.length : 0) + '</span></a>'; });
    });
    var rest = shelves().filter(function (x) { return !used[x.name]; });
    if (rest.length) { h += '<div class="sep"></div>'; rest.forEach(function (x) { h += '<a class="it' + (on === x.name ? ' on' : '') + '" href="#/shelf/' + encodeURIComponent(x.name) + '"><i class="dot' + hue(x.name) + '"></i>' + esc(x.name) + '<span>' + x.pages.length + '</span></a>'; }); }
    var u = state.user || '';
    h += '<div class="who"><i class="av">' + esc(u.charAt(0).toUpperCase()) + '</i><span title="' + esc(u) + '">' + esc(u.split('@')[0]) + '</span><button id="out">Sign out</button></div>';
    $('rail').innerHTML = h;
    $('out').addEventListener('click', function () { sb.auth.signOut().then(function () { location.hash = ''; showGate('You are signed out.'); }); });
  }
  function pill(status) { var s = (status || '').toLowerCase(); var c = s.indexOf('passed') === 0 ? 'passed' : s.indexOf('in progress') === 0 ? 'doing' : ''; return '<span class="pill ' + c + '">' + esc(status) + '</span>'; }
  function stamp() { var s = state.index.site || {}; return '<p class="stamp">A copy of the files on the Mac mini, published ' + esc(when(s.pushed_at) || 'never') + '. Edit and Ask Claude on any page send the change to the Mac mini, which saves it and republishes.</p>'; }

  var BRIEF_FLOW = [
    { title: 'Brief', note: 'One task, one goal, written in advance.', who: 'agent', href: 'tasks/alpha/README.md' },
    { title: 'Claim', note: 'Mentat marks it as being done, so two sessions never take the same one.', who: 'agent' },
    { title: 'Tests first', note: 'Someone else writes the checks before the code exists.', who: 'agent', href: 'docs/SCOREBOARD.md' },
    { title: 'Build', note: 'An agent builds it, on the model and effort the brief names.', who: 'agent' },
    { title: 'Review', note: 'A different model checks the work against the brief.', who: 'agent' },
    { title: 'Record', note: 'What was built, measured, tried and decided goes into this wiki.', who: 'agent', href: 'docs/records/README.md' },
    { title: 'You approve', note: 'You look at the evidence and submit the change.', who: 'you' }
  ];
  function secHead(t, note) { return '<h2>' + esc(t) + '</h2>' + (note ? '<p class="sub">' + note + '</p>' : ''); }

  function home() {
    rail('home');
    var site = state.index.site || {}, gates = site.gates || [];
    var curIdx = -1; gates.forEach(function (g, i) { if (curIdx < 0 && (g.status || '').toLowerCase().indexOf('passed') !== 0) curIdx = i; });
    var cur = gates[curIdx];
    var h = '<h1>Irulan</h1><p class="lead">The wiki for Ix, the drone simulator we are building. It holds the plan, the work as it is done, and what each piece taught us. Agents write it as they build; you read it here.</p>' + stamp();

    var starts = [['docs/START.md', 'Start here', 'The first two weeks, in order.'], ['docs/00-plan.md', 'The plan on one page', 'Vision, map, now, and who does what.'], ['docs/records/DIGEST.md', 'What needs you', 'What agents finished and what waits for your approval.']].filter(function (x) { return known(x[0]); });
    if (starts.length) h += '<div class="start">' + starts.map(function (x, i) { return '<a class="card" href="' + link(x[0]) + '"><span class="n">' + (i + 1) + '</span><h3>' + esc(x[1]) + '</h3><p>' + esc(x[2]) + '</p></a>'; }).join('') + '</div>';

    h += secHead('Where we are', 'Ix is built in six steps. Each ends in a gate: numbers a test can check, plus a short check only you can do. The steps run left to right; open one to see its tasks.');
    if (cur) h += '<div class="card focus"><div class="k">Working on · gate ' + esc(cur.gate) + '</div><div class="t">' + esc(cur.step) + '</div><div>' + esc(site.goal || '') + '</div><p class="note">Passes when you: ' + esc((cur.check || '').replace(/^./, function (c) { return c.toLowerCase(); })) + '.</p><p><a class="btn" href="#/step/' + encodeURIComponent(cur.gate) + '">See every task in this step</a></p></div>';
    h += '<div id="steps"></div><div id="waiting"></div>';

    h += secHead('How the work flows', 'Every task is a brief. An agent takes the next ready brief, builds it, a different model reviews it, and it waits for you. When a step passes its gate, the architect revises the plan from the records and writes the next briefs.');
    h += '<div id="flow"></div>';

    var by = {}; shelves().forEach(function (x) { by[x.name] = x; });
    h += secHead('Where things sit in time', 'Every page sits on one shelf of the timeline. <b>Now</b> is what is being built. <b>Done</b> and <b>Built</b> are facts: what happened and what exists. <b>Planned</b> is intent, not fact. The rest is reference: decisions, research, rules and the archive. A brief moves from Planned to Now when its step starts, and to Done when its record is written.');
    h += '<div id="path"></div>';
    var ref = GROUPS[1][1].filter(function (n) { return by[n]; });
    if (ref.length) h += '<div class="grid">' + ref.map(function (n) { return '<a class="card" href="#/shelf/' + encodeURIComponent(n) + '">' + tag(n) + '<p>' + esc(NOTE[n] || '') + '</p><p class="note">' + by[n].pages.length + ' page' + (by[n].pages.length === 1 ? '' : 's') + '</p></a>'; }).join('') + '</div>';

    h += '<h2>Changed most recently</h2><div class="card rows">';
    state.index.pages.slice().filter(function (p) { return p.changed_at; }).sort(function (a, b) { return a.changed_at < b.changed_at ? 1 : -1; }).slice(0, 8).forEach(function (p) {
      h += '<a href="' + link(p.path) + '"><b>' + esc(p.title) + '</b><span class="meta">' + tag(p.shelf) + esc(when(p.changed_at)) + '</span><span class="s">' + esc(p.summary) + '</span></a>';
    });
    h += '</div>';
    $('view').innerHTML = h;

    function steps(progress) {
      var nodes = gates.map(function (g, i) {
        var passed = (g.status || '').toLowerCase().indexOf('passed') === 0, p = progress && progress[g.gate];
        var n = { tag: g.gate, title: g.step, href: 'step:' + g.gate, who: passed ? 'passed' : i === curIdx ? 'doing' : 'later', note: passed ? 'Passed' : i === curIdx ? 'Working on this' : 'Not started' };
        if (p) { n.note = p.done + ' of ' + p.total + ' tasks done'; n.ring = p; }
        return n;
      });
      Diagrams.flow($('steps'), nodes, { link: dlink, animate: !progress });
    }
    if (gates.length && window.Diagrams) steps(null);
    if (window.Diagrams) {
      Diagrams.flow($('flow'), BRIEF_FLOW, { link: dlink, loop: 'the next ready brief' });
      var order = ['Done', 'Built', 'Now', 'Planned'];
      Diagrams.flow($('path'), order.map(function (n) { return { title: n, note: NOTE[n] + (by[n] ? '' : ' Nothing here yet.'), href: by[n] ? 'shelf:' + n : null, who: n === 'Now' ? 'doing' : n === 'Planned' ? 'later' : 'passed' }; }), { link: dlink });
    }
    // Task status has one home, Mentat's tables. A founder may read them; if that fails the page still stands.
    sb.schema('work').from('items').select('title,status,kind,fields').is('archived_at', null).eq('kind', 'task').limit(1000).then(function (r) {
      if (r.error || !r.data || !$('steps')) return;
      var prog = {}, by_ = {}; r.data.forEach(function (t) { var g = t.fields && t.fields.gate; if (g && t.status !== 'dropped') (by_[g] = by_[g] || []).push(t); });
      Object.keys(by_).forEach(function (g) { var ts = by_[g]; prog[g] = { done: ts.filter(function (t) { return t.status === 'done'; }).length, total: ts.length }; });
      if (gates.length && window.Diagrams) steps(prog);
      var mine = r.data.filter(function (t) { return t.status === 'waiting'; });
      if (mine.length) $('waiting').innerHTML = '<h3>Waiting on you</h3><div class="card rows">' + mine.slice(0, 10).map(function (t) { return '<a><b>' + esc(t.title) + '</b></a>'; }).join('') + '</div>';
    });
  }
  /* ---------- steps: every task of each step, as a list ----------
     Task status has one home, Mentat's tables (work.items, work.deps). This page only reads them and shows a tag per task. */
  var TAG = { doing: ['Being built', 'doing'], waiting: ['Waiting on you', 'waiting'], ready: ['Ready to start', 'ready'], blocked: ['To do', 'todo'], done: ['Done', 'done'] };
  var ORDER = { doing: 0, waiting: 1, ready: 2, blocked: 3, done: 4 };
  function briefId(t) { var f = t.fields || {}; return f.plan_id || (/^([A-Z]\d+)\b/.exec(t.title || '') || [])[1] || ''; }
  function idNum(id) { var m = /(\d+)/.exec(id || ''); return m ? +m[1] : 1e9; }
  function pathFor(prefix) { if (!state.index) return null; var p = state.index.pages.filter(function (x) { return x.path.indexOf(prefix) === 0; })[0]; return p ? p.path : null; }
  function day(t) { if (!t) return ''; var d = new Date(t); return isNaN(d) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); }
  function stepNo(g) { return /^G(\d+)$/.test(g || '') ? 'Step ' + g.slice(1) : g; }

  function stepView(want) {
    rail('steps');
    document.title = 'Steps · Irulan';
    var site = state.index.site || {}, gates = site.gates || [];
    var curIdx = -1; gates.forEach(function (g, i) { if (curIdx < 0 && (g.status || '').toLowerCase().indexOf('passed') !== 0) curIdx = i; });
    var open = want || (gates[curIdx] || {}).gate;
    var h = '<h1>Steps</h1><p class="sub">Every task of each step, with where it stands. Status comes from Mentat; open a task for its brief, or for its record once it is done.</p>';
    h += '<div id="stepnote"><p class="note">Reading Mentat…</p></div><div class="steplist">';
    gates.forEach(function (g, i) {
      var passed = (g.status || '').toLowerCase().indexOf('passed') === 0;
      h += '<details class="card stepsec" id="sec-' + esc(g.gate) + '"' + (g.gate === open ? ' open' : '') + '><summary><span class="sn">' + esc(stepNo(g.gate)) + '</span><b>' + esc(g.step) + '</b>' +
        pill(passed ? 'Passed' : i === curIdx ? 'In progress' : 'Not started') + '<span class="cnt" data-g="' + esc(g.gate) + '"></span></summary><div class="tlist" data-rows="' + esc(g.gate) + '"></div></details>';
    });
    h += '</div>';
    $('view').innerHTML = h;
    var sec = want && document.getElementById('sec-' + want); if (sec && sec.scrollIntoView) sec.scrollIntoView({ block: 'start' });

    Promise.all([
      sb.schema('work').from('items').select('id,title,status,waiting_on,finished_on,fields').is('archived_at', null).eq('kind', 'task').limit(1000),
      sb.schema('work').from('deps').select('from_id,to_id').limit(5000)
    ]).then(function (rs) {
      if (!$('stepnote')) return;
      var ir = rs[0], dr = rs[1];
      if (ir.error || !ir.data) { $('stepnote').innerHTML = '<p class="note err">Mentat could not be read just now' + (ir.error ? ' (' + esc(ir.error.message) + ')' : '') + '. Try again in a minute.</p>'; return; }
      $('stepnote').innerHTML = '';
      var all = ir.data.filter(function (t) { return t.status !== 'dropped'; }), byId = {};
      all.forEach(function (t) { byId[t.id] = t; });
      var waitsFor = {};
      if (!dr.error && dr.data) dr.data.forEach(function (d) { var a = byId[d.from_id]; if (a && a.status !== 'done') (waitsFor[d.to_id] = waitsFor[d.to_id] || []).push(briefId(a)); });
      function kind(t) { return t.status === 'done' ? 'done' : t.status === 'doing' ? 'doing' : t.status === 'waiting' ? 'waiting' : (waitsFor[t.id] || []).length ? 'blocked' : 'ready'; }
      gates.forEach(function (g) {
        var box = document.querySelector('[data-rows="' + g.gate + '"]'), cnt = document.querySelector('.cnt[data-g="' + g.gate + '"]');
        var ts = all.filter(function (t) { return t.fields && t.fields.gate === g.gate; });
        if (!ts.length) { box.innerHTML = '<p class="note pad">No tasks yet. They are written when the step before passes its gate.</p>'; return; }
        ts.sort(function (a, b) { return (ORDER[kind(a)] - ORDER[kind(b)]) || idNum(briefId(a)) - idNum(briefId(b)); });
        var n = { done: 0, doing: 0, waiting: 0 }; ts.forEach(function (t) { var k = kind(t); if (n[k] != null) n[k]++; });
        cnt.innerHTML = '<b>' + n.done + '</b> of ' + ts.length + ' done' + (n.doing ? ' · ' + n.doing + ' being built' : '') + (n.waiting ? ' · ' + n.waiting + ' waiting on you' : '');
        box.innerHTML = ts.map(function (t) {
          var id = briefId(t), k = kind(t), tg = TAG[k];
          var title = (t.title || '').replace(new RegExp('^' + id + '\\s+'), '');
          var target = (k === 'done' && id && pathFor('docs/records/' + id + '.md')) || (id && pathFor('tasks/alpha/' + id + '-'));
          var why = k === 'done' ? day(t.finished_on) : k === 'waiting' ? (t.waiting_on || '') : k === 'blocked' ? 'Starts after ' + (waitsFor[t.id] || []).sort(function (a, b) { return idNum(a) - idNum(b); }).join(', ') : '';
          var inner = '<span class="id">' + esc(id) + '</span><b>' + esc(title) + '</b><span class="tagl ' + tg[1] + '">' + tg[0] + '</span>' + (why ? '<span class="s">' + esc(why) + '</span>' : '');
          return target ? '<a class="trow" href="' + link(target) + '">' + inner + '</a>' : '<div class="trow">' + inner + '</div>';
        }).join('');
      });
    }).catch(function (e) { if ($('stepnote')) $('stepnote').innerHTML = '<p class="note err">Mentat could not be read just now (' + esc((e && e.message) || e) + ').</p>'; });
  }

  function shelf(name) {
    var s = shelves().filter(function (x) { return x.name === name; })[0];
    if (!s && NOTE[name]) s = { name: name, pages: [] };
    if (!s) return missing();
    rail(name);
    $('view').innerHTML = '<h1><i class="dot big' + hue(name) + '"></i>' + esc(name) + ' ' + badge(name) + '</h1>' + (NOTE[name] ? '<p class="lead">' + esc(NOTE[name]) + '</p>' : '') + (s.pages.length ? '' : '<p class="note">Nothing here yet.</p>') + '<div class="grid">' + s.pages.map(function (p) { return '<a class="card" href="' + link(p.path) + '"><h3>' + esc(p.title) + '</h3><p>' + esc(p.summary) + '</p><p class="note">changed ' + esc(when(p.changed_at)) + '</p></a>'; }).join('') + '</div>';
  }
  function page(path, frag) {
    $('view').innerHTML = '<p class="note">Loading…</p>';
    rpc('irulan_page', { path: path }).then(function (p) {
      if (!p) return missing();
      rail(p.shelf);
      var r = render(p);
      $('view').innerHTML = '<div class="bar"><a class="meta" href="#/shelf/' + encodeURIComponent(p.shelf) + '">' + tag(p.shelf) + '</a><span class="meta">›</span><span class="meta">' + esc(p.path) + '</span><span class="meta">· changed ' + esc(when(p.changed_at)) + '</span><span class="sp"></span>' + badge(p.shelf) +
        '<button class="btn q" id="b-ask" title="Ask Claude to change this page or add a diagram">Ask Claude</button><button class="btn" id="b-edit">Edit</button></div>' +
        '<div id="reqs"></div><div id="tool"></div>' +
        '<div class="doc" id="doc"><article class="card">' + r.html + '</article>' + (r.toc.length > 2 ? '<aside class="toc"><div class="lab">On this page</div>' + r.toc.map(function (t) { return '<a class="l' + t.n + '" href="' + link(p.path, t.id) + '">' + esc(t.t) + '</a>'; }).join('') + '</aside>' : '') + '</div>';
      if (window.Diagrams) Diagrams.enhance($('view').querySelector('article'), { link: dlink });
      document.title = p.title + ' · Irulan';
      tools(p, r.toc);
      var el = frag && document.getElementById(frag); if (el) el.scrollIntoView(); else window.scrollTo(0, 0);
    }).catch(fail);
  }

  /* ---------- edit and ask: requests the Mac mini applies to the file, then republishes ---------- */
  var SAY = { waiting: 'Waiting for the Mac mini', working: 'Claude is working on it', proposed: 'Ready for you to review', accepted: 'Accepted; saving on the Mac mini', applied: 'Saved', refused: 'Not changed', cancelled: 'Discarded' };
  function tools(p, toc) {
    var here = location.hash, open = {}, poll = 0, reviewing = null;
    function closeTool() { $('tool').innerHTML = ''; $('doc').hidden = false; }
    function err(e) { var m = (e && e.message) || String(e); $('tool-err') ? ($('tool-err').textContent = m) : alert(m); }
    $('b-edit').addEventListener('click', function () {
      $('doc').hidden = true;
      $('tool').innerHTML = '<div class="card tool"><div class="bar flush"><b>Edit this page</b><span class="sp"></span><span class="note">Markdown. Saved to the file on the Mac mini, then republished.</span></div>' +
        '<textarea id="t-body" spellcheck="true"></textarea><p class="note err" id="tool-err"></p><div class="bar flush"><button class="btn" id="t-save">Save</button><button class="btn q" id="t-cancel">Cancel</button></div></div>';
      $('t-body').value = p.body; $('t-body').focus();
      $('t-cancel').addEventListener('click', closeTool);
      $('t-save').addEventListener('click', function () {
        $('t-save').disabled = true;
        rpc('irulan_request', { kind: 'edit', path: p.path, base_changed_at: p.changed_at, body: $('t-body').value }).then(function () { closeTool(); refresh(); }).catch(function (e) { $('t-save').disabled = false; err(e); });
      });
    });
    $('b-ask').addEventListener('click', function () {
      $('tool').innerHTML = '<div class="card tool"><div class="bar flush"><b>Ask Claude</b><span class="sp"></span><span class="note">Claude proposes a change; nothing is saved until you accept it.</span></div>' +
        '<textarea id="t-prompt" class="short" placeholder="What should change? For example: turn the steps into a flow diagram, or add a bar chart of these numbers."></textarea>' +
        '<div class="bar flush"><label class="note" for="t-focus">About</label><select id="t-focus"><option value="">The whole page</option>' + toc.map(function (t) { return '<option value="' + esc((t.n === 2 ? '## ' : '### ') + t.t) + '">' + esc(t.t) + '</option>'; }).join('') + '</select></div>' +
        '<p class="note err" id="tool-err"></p><div class="bar flush"><button class="btn" id="t-send">Send to Claude</button><button class="btn q" id="t-cancel">Cancel</button></div></div>';
      $('t-prompt').focus();
      $('t-cancel').addEventListener('click', closeTool);
      $('t-send').addEventListener('click', function () {
        if (!$('t-prompt').value.trim()) return err('Say what you want changed.');
        $('t-send').disabled = true;
        rpc('irulan_request', { kind: 'ask', path: p.path, base_changed_at: p.changed_at, prompt: $('t-prompt').value, focus: $('t-focus').value || null }).then(function () { closeTool(); refresh(); }).catch(function (e) { $('t-send').disabled = false; err(e); });
      });
    });
    function refresh() {
      clearTimeout(poll);
      if (location.hash !== here || !$('reqs')) return;
      rpc('irulan_requests', { path: p.path, lim: 10 }).then(function (rs) {
        if (location.hash !== here || !$('reqs')) return;
        var recent = Date.now() - 15 * 60000, landed = false;
        rs.forEach(function (x) { if (open[x.id] && x.status === 'applied') landed = true; open[x.id] = /waiting|working|proposed|accepted/.test(x.status); });
        if (landed) { return rpc('irulan_index').then(function (idx) { state.index = idx; route(); }); }
        var show = rs.filter(function (x) { return open[x.id] || (x.status !== 'cancelled' && new Date(x.updated_at) > recent); });
        $('reqs').innerHTML = show.length ? '<div class="card rows reqs">' + show.map(row).join('') + '</div>' : '';
        $('reqs').querySelectorAll('[data-act]').forEach(function (b) { b.addEventListener('click', function () { act(b.getAttribute('data-act'), +b.getAttribute('data-id'), rs); }); });
        if (reviewing) { var x = rs.filter(function (y) { return y.id === reviewing; })[0]; if (x && x.status === 'proposed') review(x); else reviewing = null; }
        if (rs.some(function (x) { return open[x.id] && x.status !== 'proposed'; })) poll = setTimeout(refresh, 4000);
      }).catch(function () { poll = setTimeout(refresh, 15000); });
    }
    function row(x) {
      var what = x.kind === 'edit' ? 'Your edit' : '“' + esc(x.prompt) + '”';
      var btns = x.status === 'proposed' ? '<button class="btn" data-act="review" data-id="' + x.id + '">Review</button>' : x.status === 'waiting' ? '<button class="btn q" data-act="withdraw" data-id="' + x.id + '">Withdraw</button>' : '';
      var busy = /waiting|working|accepted/.test(x.status) ? '<i class="spin"></i>' : '';
      return '<div class="req ' + x.status + '"><div class="req-h"><b>' + what + '</b><span class="st">' + busy + esc(SAY[x.status] || x.status) + '</span>' + btns + '</div>' + (x.note ? '<span class="s">' + esc(x.note) + '</span>' : '') + '</div>';
    }
    function act(a, id, rs) {
      if (a === 'review') { reviewing = id; return review(rs.filter(function (y) { return y.id === id; })[0]); }
      if (a === 'withdraw' || a === 'discard') { return rpc('irulan_decide', { id: id, accept: false }).then(function () { reviewing = null; closeTool(); refresh(); }).catch(err); }
      if (a === 'accept') { return rpc('irulan_decide', { id: id, accept: true }).then(function () { reviewing = null; closeTool(); refresh(); }).catch(err); }
    }
    function review(x) {
      $('doc').hidden = true;
      var pv = render({ path: p.path, body: x.proposal });
      $('tool').innerHTML = '<div class="card tool"><div class="bar flush"><b>Claude’s change</b><span class="sp"></span><button class="btn q" id="v-diff" aria-pressed="true">Changes</button><button class="btn q" id="v-prev" aria-pressed="false">Preview</button></div>' +
        (x.note ? '<p>' + esc(x.note) + '</p>' : '') + '<div id="v-body">' + diff(p.body, x.proposal) + '</div><div id="v-preview" hidden><article class="card inset">' + pv.html + '</article></div>' +
        '<p class="note err" id="tool-err"></p><div class="bar flush"><button class="btn" data-act="accept" data-id="' + x.id + '">Accept and save</button><button class="btn q" data-act="discard" data-id="' + x.id + '">Discard</button><button class="btn q" id="v-close">Close</button></div></div>';
      if (window.Diagrams) Diagrams.enhance($('v-preview').querySelector('article'), { link: dlink });
      $('tool').querySelectorAll('[data-act]').forEach(function (b) { b.addEventListener('click', function () { act(b.getAttribute('data-act'), x.id, [x]); }); });
      $('v-close').addEventListener('click', function () { reviewing = null; closeTool(); });
      function view(prev) { $('v-preview').hidden = !prev; $('v-body').hidden = prev; $('v-prev').setAttribute('aria-pressed', prev); $('v-diff').setAttribute('aria-pressed', !prev); }
      $('v-diff').addEventListener('click', function () { view(false); }); $('v-prev').addEventListener('click', function () { view(true); });
    }
    refresh();
  }
  // Line-by-line differences, unchanged runs folded to two lines of context.
  function diff(a, b) {
    var x = a.split('\n'), y = b.split('\n'), n = x.length, m = y.length;
    if (n * m > 4e6) return '<p class="note">This page is too long to compare here; use Preview.</p>';
    var L = []; for (var i = 0; i <= n; i++) L.push(new Uint32Array(m + 1));
    for (i = n - 1; i >= 0; i--) for (var j = m - 1; j >= 0; j--) L[i][j] = x[i] === y[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    var ops = []; i = 0; j = 0;
    while (i < n || j < m) {
      if (i < n && j < m && x[i] === y[j]) { ops.push([' ', x[i]]); i++; j++; }
      else if (j < m && (i >= n || L[i][j + 1] >= L[i + 1][j])) { ops.push(['+', y[j]]); j++; }
      else { ops.push(['-', x[i]]); i++; }
    }
    var keep = ops.map(function (o, k) { if (o[0] !== ' ') return true; for (var d = -2; d <= 2; d++) { var q = ops[k + d]; if (q && q[0] !== ' ') return true; } return false; });
    var h = '', gap = false;
    ops.forEach(function (o, k) {
      if (!keep[k]) { if (!gap) h += '<div class="df gap">⋯</div>'; gap = true; return; }
      gap = false; h += '<div class="df ' + (o[0] === '+' ? 'add' : o[0] === '-' ? 'del' : '') + '"><i>' + (o[0] === ' ' ? '' : o[0]) + '</i>' + (esc(o[1]) || ' ') + '</div>';
    });
    return '<div class="diff">' + h + '</div>';
  }
  function results(q) {
    rail(null); $('q').value = q;
    rpc('irulan_search', { q: q, lim: 60 }).then(function (hits) {
      $('view').innerHTML = '<h1>' + hits.length + ' result' + (hits.length === 1 ? '' : 's') + ' for “' + esc(q) + '”</h1><div class="card rows">' + (hits.map(hitRow).join('') || '<a><span class="s">Nothing found. Every word must appear on the page; try fewer words.</span></a>') + '</div>';
    }).catch(fail);
  }
  function mark(snippet, q) { var h = esc(snippet.replace(/\s+/g, ' ')); q.trim().split(/\s+/).filter(function (w) { return w.length > 1; }).forEach(function (w) { h = h.replace(new RegExp('(' + esc(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig'), '<mark>$1</mark>'); }); return h; }
  function hitRow(h) { return '<a href="' + link(h.path) + '"><b>' + esc(h.title) + '</b><span class="meta">' + tag(h.shelf) + '</span><span class="s">' + mark(h.snippet || '', $('q').value) + '</span></a>'; }
  function bench() {
    rail('bench');
    var site = state.index.site || {}, ms = site.measurements || [];
    var h = '<h1>Benchmarks</h1>' + stamp();
    (site.gates || []).forEach(function (g) {
      h += '<div class="card gate-card"><div class="bar flush"><h2>' + esc(g.gate) + ' · ' + esc(g.step) + '</h2><span class="sp"></span>' + pill(g.status) + '</div><p><strong>Target.</strong> ' + esc(g.numbers) + '</p><p><strong>Your check.</strong> ' + esc(g.check) + '</p>';
      var mine = ms.filter(function (m) { return m.gate === g.gate; });
      if (!mine.length) { h += '<p class="note">Nothing measured yet.</p></div>'; return; }
      var groups = {}, order = [];
      mine.forEach(function (m) { var k = m.metric + '|' + (m.machine || ''); if (!groups[k]) { groups[k] = []; order.push(k); } groups[k].push(m); });
      h += '<div class="scroll"><table><thead><tr><th>What</th><th>Machine</th><th>Target</th><th>Latest</th><th>Met</th><th>History</th><th>Brief</th></tr></thead><tbody>';
      order.forEach(function (k) { var rows = groups[k], last = rows[rows.length - 1], ok = String(last.ok || '').toLowerCase();
        h += '<tr><td>' + esc(last.metric) + '</td><td>' + esc(last.machine) + '</td><td>' + esc(last.target) + '</td><td><strong>' + esc(last.value) + ' ' + esc(last.unit) + '</strong><div class="note">' + esc(last.date) + '</div></td><td><span class="pill ' + (ok === 'yes' || ok === 'no' ? ok : '') + '">' + ({ yes: 'Met', no: 'Missed' }[ok] || '?') + '</span></td><td class="note hist" data-v="' + esc(rows.slice(-8).map(function (r) { return r.value; }).join(',')) + '" data-t="' + esc(String(last.target || '').replace(/[^0-9.\-]/g, '')) + '">' + esc(rows.slice(-8).map(function (r) { return r.value; }).join(' → ')) + '</td><td>' + esc(last.brief) + '</td></tr>'; });
      h += '</tbody></table></div></div>';
    });
    $('view').innerHTML = h;
    if (window.Diagrams) $('view').querySelectorAll('td.hist').forEach(function (td) { var sp = Diagrams.spark(td.getAttribute('data-v').split(','), parseFloat(td.getAttribute('data-t'))); if (sp) { td.textContent = ''; td.appendChild(sp); td.title = td.getAttribute('data-v').split(',').join(' → '); } });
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
    if (h === 'step' || h.indexOf('step/') === 0) return stepView(decodeURIComponent(h.slice(5)));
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
