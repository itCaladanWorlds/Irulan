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
    'Archive': 'No longer current: the parked earlier backlog and dated reviews of the plan.',
    'Wiki': 'How things work and how to do them, in chapters: guides for people and the agents working for them. Written by the agent that sets something up; reference, never instructions.'
  };
  var WHEN = { 'Now': 'Now', 'Done': 'Done', 'Built': 'Done', 'Planned': 'Planned', 'Wiki': 'Guide' };
  function whenOf(shelf) { return WHEN[shelf] || 'Reference'; }
  function badge(shelf) { var w = whenOf(shelf); return '<span class="when ' + w.toLowerCase() + '">' + w + '</span>'; }
  var GROUPS = [['The plan', ['Now', 'Done', 'Built', 'Planned']], ['Reference', ['Decisions', 'Research', 'Agent rules', 'Archive']]];
  var WIKI = 'docs/guides/', open_ = {};
  /* The wiki: pages on the Wiki shelf under docs/guides/<chapter>/, a README.md per chapter, pages in file-name order. */
  function wiki() {
    var ps = state.index.pages.filter(function (p) { return p.shelf === 'Wiki' && p.path.indexOf(WIKI) === 0; }), by = {}, root = null;
    ps.forEach(function (p) {
      var parts = p.path.slice(WIKI.length).split('/');
      if (parts.length === 1) { if (parts[0] === 'README.md') root = p; return; }
      var c = by[parts[0]] = by[parts[0]] || { key: parts[0], index: null, pages: [] };
      if (parts.length === 2 && parts[1] === 'README.md') c.index = p; else c.pages.push(p);
    });
    var chapters = Object.keys(by).sort().map(function (k) { var c = by[k]; c.pages.sort(function (a, b) { return a.path < b.path ? -1 : 1; }); c.title = c.index ? c.index.title : k.replace(/^\d+-/, '').replace(/-/g, ' '); c.path = c.index ? c.index.path : (c.pages[0] || {}).path; return c; });
    return { root: root, chapters: chapters };
  }
  function chapterOf(path) { var parts = (path || '').indexOf(WIKI) === 0 ? path.slice(WIKI.length).split('/') : []; return parts.length > 1 ? parts[0] : null; }
  function front(body) { var m = /^---\n([\s\S]*?)\n---/.exec(body || ''), o = {}; if (m) m[1].split('\n').forEach(function (l) { var i = l.indexOf(':'); if (i > 0) o[l.slice(0, i).trim()] = l.slice(i + 1).trim().replace(/^\[|\]$/g, ''); }); return o; }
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
  /* A shelf keeps one colour everywhere (rail, cards, rows, breadcrumb): the five series colours, in shelf order. The Wiki has no dot in the rail, so it stays grey. */
  var SHELFHUE = { Now: 'now', Done: 'done', Built: 'built', Planned: 'planned', Decisions: 'decisions', Research: 'research', 'Agent rules': 'rules', Archive: 'archive' };
  function hue(name) { if (name === 'Wiki') return ''; if (SHELFHUE[name]) return ' sh-' + SHELFHUE[name]; var i = -1; shelves().some(function (s, k) { if (s.name === name) { i = k; return true; } }); return i < 0 ? '' : ' c' + (i % 5 + 1); }
  function tag(name) { var c = hue(name); return '<span class="tag' + (c || ' plain') + '">' + esc(name) + '</span>'; }
  function ico(d) { return '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="' + d + '" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>'; }
  var CHEV = 'M6 4l4 4-4 4';
  var ICON = { home: 'M3 8.5 8 4l5 4.5V13H3z', bench: 'M3.5 13V8M8 13V3.5M12.5 13V6', steps: 'M2.5 3.5h3v9h-3zM6.5 3.5h3v6h-3zM10.5 3.5h3v3h-3z', wiki: 'M3 3.5h4a1 1 0 0 1 1 1v8.5a1 1 0 0 0-1-1H3zM13 3.5H9a1 1 0 0 0-1 1v8.5a1 1 0 0 1 1-1h4z', more: 'M2.5 4h11M2.5 8h11M2.5 12h11', runs: 'M2 11.5l3.2-4.5 2.6 2.4 3.4-5.4 2.8 3.2', looks: 'M1.5 8s2.3-4 6.5-4 6.5 4 6.5 4-2.3 4-6.5 4-6.5-4-6.5-4zM8 6.3a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 0 0 0-3.4z' };
  function known(path) { return state.index.pages.some(function (p) { return p.path === path; }); }

  /* ---------- markdown ---------- */
  function resolve(base, href) {
    var parts = base.split('/'); parts.pop();
    href.split('/').forEach(function (seg) { if (seg === '..') parts.pop(); else if (seg && seg !== '.') parts.push(seg); });
    return parts.join('/');
  }
  function render(page, opt) {
    var body = page.body, front = '';
    var m = /^---\n([\s\S]*?)\n---\n?/.exec(body);
    if (m) {
      body = body.slice(m[0].length);
      if (!(opt && opt.nofront)) front = '<div class="front">' + m[1].split('\n').map(function (l) { var i = l.indexOf(':'); if (i < 0 || !l.slice(i + 1).trim()) return ''; return '<span><b>' + esc(l.slice(0, i).replace(/_/g, ' ')) + '</b>' + esc(l.slice(i + 1).trim().replace(/^\[|\]$/g, '')) + '</span>'; }).join('') + '</div>';
    }
    // An img keeps its address only as data-src, so the browser never fetches it before pics() decides what it is.
    if (!render.hooked) { render.hooked = true; window.DOMPurify.addHook('uponSanitizeAttribute', function (node, d) { if (node.nodeName === 'IMG' && d.attrName === 'src') { node.setAttribute('data-src', d.attrValue); d.keepAttr = false; } }); }
    var html = window.DOMPurify.sanitize(window.marked.parse(body, { gfm: true }), { FORBID_TAGS: ['style', 'form', 'input', 'iframe'], FORBID_ATTR: ['style', 'onerror', 'onclick', 'srcset'] });
    var box = document.createElement('div'); box.innerHTML = html;
    // Pictures: a plan picture (a path beside the page) is loaded from the online copy by pics(); anything else becomes a link.
    box.querySelectorAll('img').forEach(function (im) {
      var src = im.getAttribute('data-src') || '', alt = im.getAttribute('alt') || '', fig = document.createElement('figure');
      if (/^[a-z]+:/i.test(src)) { var a = document.createElement('a'); a.href = src; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = alt || 'Picture (opens outside Irulan)'; im.parentNode.replaceChild(a, im); return; }
      var target = resolve(page.path, src.split('#')[0]);
      var isSnd = /\.(m4a|mp3|wav|ogg)$/i.test(target);
      if (!isSnd && !/\.(jpe?g|png|webp)$/i.test(target)) { im.parentNode.removeChild(im); return; }
      fig.className = isSnd ? 'pic snd' : 'pic'; fig.setAttribute('data-ipath', target); fig.setAttribute('data-path', target);
      var ph = document.createElement('span'); ph.className = 'ph'; ph.textContent = isSnd ? 'Loading sound…' : 'Loading picture…'; fig.appendChild(ph);
      if (alt) { var c = document.createElement('figcaption'); c.textContent = alt; fig.appendChild(c); }
      var srcNote = im.getAttribute('title'); if (srcNote) { fig.setAttribute('data-source', srcNote.replace(/^source:\s*/i, '')); var sn = document.createElement('div'); sn.className = 'dg-src'; sn.textContent = 'Source: ' + srcNote.replace(/^source:\s*/i, ''); fig.appendChild(sn); }
      var host = im.parentNode; if (host.tagName === 'P' && host.childNodes.length === 1) host.parentNode.replaceChild(fig, host); else host.replaceChild(fig, im);
    });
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

  /* ---------- pictures: fetched one by one from the online copy, kept for this visit ---------- */
  var picCache = {};
  function pics(root) {
    if (!root) return;
    root.querySelectorAll('figure.pic[data-ipath]').forEach(function (fig) {
      var path = fig.getAttribute('data-ipath'); fig.removeAttribute('data-ipath');
      (picCache[path] = picCache[path] || rpc('irulan_image', { path: path })).then(function (r) {
        var ph = fig.querySelector('.ph');
        var snd = fig.classList.contains('snd');
        if (!r) { if (ph) ph.textContent = snd ? 'This sound is not in the online copy yet' : 'This picture is not in the online copy yet'; return; }
        if (snd || /^audio\//.test(r.mime || '')) {
          // A sound plays from a blob made of the stored bytes; the page's policy allows media from blobs only.
          var bin = atob(r.data), buf = new Uint8Array(bin.length); for (var k = 0; k < bin.length; k++) buf[k] = bin.charCodeAt(k);
          var au = document.createElement('audio'); au.controls = true; au.preload = 'metadata'; au.src = URL.createObjectURL(new Blob([buf], { type: r.mime || 'audio/mp4' }));
          if (ph) fig.replaceChild(au, ph); else fig.insertBefore(au, fig.firstChild);
          return;
        }
        var im = document.createElement('img'); im.alt = (fig.querySelector('figcaption') || {}).textContent || ''; im.loading = 'lazy';
        im.src = 'data:' + r.mime + ';base64,' + r.data;
        if (ph) fig.replaceChild(im, ph); else fig.insertBefore(im, fig.firstChild);
        im.addEventListener('click', function () { fig.classList.toggle('zoom'); });
      }).catch(function () { var ph = fig.querySelector('.ph'); if (ph) ph.textContent = fig.classList.contains('snd') ? 'Could not load this sound' : 'Could not load this picture'; });
    });
  }


  /* ---------- for agents: every page, section, chart and picture can be handed to an agent with where it comes from ----------
     The online page is a copy of a file in the plan (~/Git/Irulan/plan, git); a chart's source: line says where its numbers live. */
  function siteUrl() { return location.origin + location.pathname; }
  function sectionInView() {
    var hs = [].slice.call(document.querySelectorAll('#view article h2, #view article h3')), cur = null;
    hs.forEach(function (h) { if (h.getBoundingClientRect().top < 140) cur = h; });
    return cur;
  }
  function agentRef(p, extra) {
    var sec = extra && extra.section, lines = [
      'Irulan (the Ix plan wiki), a page a person was reading:',
      'Link: ' + siteUrl() + '#/p/' + p.path.split('/').map(encodeURIComponent).join('/') + (sec ? '?h=' + sec.id : ''),
      'Plan file: ' + p.path + ' in the plan repository (~/Git/Irulan/plan on the Mac mini, git). Online copy published ' + when(p.changed_at) + '.'
    ];
    if (sec) lines.push('Section: "' + sec.textContent.trim() + '" (heading id ' + sec.id + ')');
    if (extra && extra.chart) {
      var c = extra.chart; lines.push((c.kind === 'picture' ? 'Picture: ' : 'Chart: ') + (c.title || c.id || '(untitled)') + (c.id ? ' (id ' + c.id + ')' : ''));
      if (c.file) lines.push('Picture file: ' + c.file + ' in the plan repository');
      lines.push(c.source ? 'Its data: ' + c.source : 'Its data: not stated on the page; the chart block in the plan file holds the numbers it draws.');
    }
    lines.push('Read the plan file first; follow the sources it names; do not guess where data lives.');
    return lines.join('\n');
  }
  function copyText(text, btn) {
    function done(ok) { if (!btn) return; var t = btn.innerHTML; btn.textContent = ok ? 'Copied' : 'Copy failed'; setTimeout(function () { btn.innerHTML = t; }, 1600); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(false); });
    else done(false);
  }
  function agentHooks(p, root) {
    var sec = function (el) { var h = null, all = [].slice.call(root.querySelectorAll('h2, h3')); all.forEach(function (x) { if (x.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) h = x; }); return h; };
    root.querySelectorAll('figure.pic').forEach(function (fig) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'dg-copy'; b.textContent = 'Copy for an agent';
      b.addEventListener('click', function () { copyText(agentRef(p, { section: sec(fig), chart: { kind: 'picture', title: (fig.querySelector('figcaption') || {}).textContent || '', id: '', file: fig.getAttribute('data-path') || '', source: fig.getAttribute('data-source') || '' } }), b); });
      var line = fig.querySelector('.dg-src'); if (!line) { line = document.createElement('div'); line.className = 'dg-src'; fig.appendChild(line); } line.appendChild(b);
    });
    return { link: dlink, copy: function (c, btn) { var box = btn.closest('.dg'); copyText(agentRef(p, { section: box ? sec(box) : null, chart: c }), btn); } };
  }

  /* ---------- views ---------- */
  function rail(on, here) {
    var by = {}; shelves().forEach(function (x) { by[x.name] = x; });
    var h = '<a class="brand" href="#/"><img class="mark" src="icon.svg" alt="">Irulan</a>' +
      '<a class="it' + (on === 'home' ? ' on' : '') + '" href="#/">' + ico(ICON.home) + 'Today</a><a class="it' + (on === 'steps' ? ' on' : '') + '" href="#/step" title="Every task of each step: done, being built, still to do">' + ico(ICON.steps) + 'Steps</a>';
    // The wiki is one item, like Home and Steps, so the plan and reference shelves never move down as it grows; its chapters are listed on the wiki pages.
    h += '<a class="it' + (on === 'bench' ? ' on' : '') + '" href="#/bench">' + ico(ICON.bench) + 'Benchmarks</a>';
    h += '<a class="it' + (on === 'looks' ? ' on' : '') + '" href="#/looks" title="Pictures and sounds that need your eye or ear: look or listen, then press Good or Needs work">' + ico(ICON.looks) + 'Content<span id="looks-n" class="ln"></span></a>';
    var w = wiki();
    if (w.root || w.chapters.length) h += '<a class="it' + (on === 'Wiki' ? ' on' : '') + '" href="' + (w.root ? link(w.root.path) : link(w.chapters[0].path)) + '" title="' + esc(NOTE.Wiki) + '">' + ico(ICON.wiki) + 'Wiki</a>';
    // The look pages are a shelf of their own in the index; the Looks item above already lists them, so the shelf is not shown twice.
    var used = { Wiki: 1, Looks: 1 };
    GROUPS.forEach(function (g) {
      var rows = g[1].filter(function (n) { return by[n] || g[0] === 'The plan'; });
      if (!rows.length) return;
      h += '<div class="lab">' + esc(g[0]) + '</div>';
      rows.forEach(function (n) { used[n] = 1; h += '<a class="it' + (on === n ? ' on' : '') + '" href="#/shelf/' + encodeURIComponent(n) + '" title="' + esc(NOTE[n] || '') + '"><i class="dot' + hue(n) + '"></i>' + esc(n) + '<span>' + (by[n] ? by[n].pages.length : 0) + '</span></a>'; });
    });
    var rest = shelves().filter(function (x) { return !used[x.name]; });
    if (rest.length) { h += '<div class="sep"></div>'; rest.forEach(function (x) { h += '<a class="it' + (on === x.name ? ' on' : '') + '" href="#/shelf/' + encodeURIComponent(x.name) + '"><i class="dot' + hue(x.name) + '"></i>' + esc(x.name) + '<span>' + x.pages.length + '</span></a>'; }); }
    var u = state.user || '';
    h += '<div class="who"><i class="av">' + esc(u.charAt(0).toUpperCase()) + '</i><span title="' + esc(u) + '">' + esc((function (n) { return n.charAt(0).toUpperCase() + n.slice(1); })(u.split('@')[0])) + '</span><button id="out">Sign out</button></div>';
    $('rail').innerHTML = h;
    paintLooksBadge();
    // On a phone the menu is a bar of four tabs at the bottom, like Mentat's; More lists the shelves, Benchmarks and sign-out.
    var tab = on === 'home' ? 'home' : on === 'steps' ? 'steps' : on === 'Wiki' ? 'wiki' : on === 'looks' ? 'looks' : 'more';
    var TABS = [['home', '#/', ICON.home, 'Today'], ['steps', '#/step', ICON.steps, 'Steps'], ['wiki', w.root ? link(w.root.path) : '#/menu', ICON.wiki, 'Wiki'], ['looks', '#/looks', ICON.looks, 'Content<i id="looks-tn" class="ln"></i>'], ['more', '#/menu', ICON.more, 'More']];
    $('tabs').innerHTML = TABS.map(function (t) { return '<a class="' + (t[0] === tab ? 'on' : '') + '" href="' + t[1] + '"' + (t[0] === tab ? ' aria-current="page"' : '') + '>' + ico(t[2]) + '<span>' + t[3] + '</span></a>'; }).join('');
    $('out').addEventListener('click', function () { sb.auth.signOut().then(function () { location.hash = ''; showGate('You are signed out.'); }); });
  }
  function pill(status) { status = String(status || '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1'); var s = status.toLowerCase(); var c = s.indexOf('passed') === 0 ? 'passed' : s.indexOf('in progress') === 0 ? 'doing' : ''; return '<span class="pill ' + c + '">' + esc(status) + '</span>'; }
  function stamp() { var s = state.index.site || {}; return '<p class="stamp">A copy of the files on the Mac mini, published ' + esc(when(s.pushed_at) || 'never') + '. Edit and Ask Claude on any page send the change to the Mac mini, which saves it and republishes.</p>'; }


  /* ---------- home: does anything need me, where are we, what changed ---------- */
  /* A gate that is ready for his review gets a card of its own at the top of Today (Eugenio, 29 Dec 2026: "the G1 review is in
     the totally wrong page, how do you expect me to find it"). It is read from the page PLAN writes for the gate day,
     docs/checks/<gate>/gate-day.md, while that gate has not passed: its first bold sentence, its "Open in this order" list with
     the links working, and the command to type at the end, ready to copy. Nothing here is kept by hand. */
  function gateDays() {
    var passed = {}; ((state.index.site || {}).gates || []).forEach(function (g) { if (String(g.status || '').toLowerCase().indexOf('passed') === 0) passed[g.gate] = 1; });
    return state.index.pages.map(function (p) { var m = /^docs\/checks\/(G\d+)\/gate-day\.md$/.exec(p.path); return m && !passed[m[1]] ? { gate: m[1], path: p.path, changed_at: p.changed_at } : null; }).filter(Boolean);
  }
  function gateReview(el) {
    if (!el) return; var days = gateDays(); if (!days.length) return;
    Promise.all(days.map(function (d) { return rpc('irulan_page', { path: d.path }).then(function (p) { return p ? { d: d, p: p } : null; }).catch(function () { return null; }); })).then(function (rs) {
      if (!el.isConnected) return;
      el.innerHTML = rs.filter(Boolean).map(function (x, k) {
        var body = String(x.p.body || '').replace(/^---\n[\s\S]*?\n---\n?/, ''), title = (/^#\s+(.+)$/m.exec(body) || [])[1] || ('Gate ' + x.d.gate + ': your review');
        var lead = (/^\*\*(.+?)\*\*\s*$/m.exec(body) || [])[1] || '', sec = (/\n##\s+Open in this order\s*\n([\s\S]*?)(?=\n##\s|$)/.exec(body) || [])[1] || '';
        var cmd = (/`(\/gate\s+G\d+)`[^\n]*?\b(BUILD|PLAN)\b/i.exec(body) || []), list = sec ? render({ path: x.d.path, body: sec }, { nofront: true }).html : '';
        return '<section class="card gatecard"><span class="nk">Your review · ' + esc(x.d.gate) + '</span><h2>' + esc(title.replace(/\*\*/g, '')) + '</h2>' + (lead ? '<p>' + esc(lead) + '</p>' : '') +
          (list ? '<div class="gatelist">' + list + '</div>' : '') +
          (cmd[1] ? '<div class="ncmd"><code id="gc-' + k + '">' + esc(cmd[1]) + '</code><button class="btn q" data-copy="gc-' + k + '">Copy</button></div><p class="note">When you have read them: paste it in the ' + (cmd[2].toUpperCase() === 'BUILD' ? 'Build' : 'Plan') + ' tab.</p>' : '') +
          '<p><a class="btn" href="' + link(x.d.path) + '">Open the whole page, with the numbers</a></p></section>';
      }).join('');
      el.querySelectorAll('[data-copy]').forEach(function (b) { b.addEventListener('click', function () { var t = $(b.getAttribute('data-copy')); if (!t || !navigator.clipboard) return; navigator.clipboard.writeText(t.textContent).then(function () { b.textContent = 'Copied'; setTimeout(function () { b.textContent = 'Copy'; }, 1500); }); }); });
    });
  }
  function home() {
    rail('home');
    var site = state.index.site || {}, gates = site.gates || [];
    var curIdx = -1; gates.forEach(function (g, i) { if (curIdx < 0 && (g.status || '').toLowerCase().indexOf('passed') !== 0) curIdx = i; });
    var cur = gates[curIdx];
    var dateLine = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
    document.title = 'Today · Irulan';
    var h = '<p class="note today-date">' + esc(dateLine) + '</p><h1>Today</h1><p class="sub" id="todayline">Reading Mentat…</p>' + stamp();
    h += '<a class="card looksnote" id="lookshome" href="#/looks" hidden></a>';
    h += '<div id="gatereview"></div>';
    h += '<section class="card needs" id="needs"><div class="bar flush"><h2>Needs you</h2></div><p class="note">Reading Mentat…</p></section>';
    h += '<section class="card needs machines" id="machines"><div class="bar flush"><h2>Machines</h2></div><p class="note">Reading Mentat…</p></section>';
    h += '<h2>Where we are</h2><div id="steps"></div>';
    h += '<section class="card needs" id="built" hidden></section>';
    setTimeout(looksHome, 0); setTimeout(function () { gateReview($('gatereview')); }, 0);
    if (cur) h += '<div class="card focus"><div class="k">Working on · ' + esc(stepNo(cur.gate)) + '</div><div class="t">' + esc(cur.step) + '</div><div id="nowbar"></div>' +
      '<p><a class="btn" href="#/step/' + encodeURIComponent(cur.gate) + '">See every task in this step</a></p></div>';
    var since = state.seenBefore, pages = state.index.pages.filter(function (p) { return p.changed_at; }).sort(function (a, b) { return a.changed_at < b.changed_at ? 1 : -1; });
    var fresh = since ? pages.filter(function (p) { return p.changed_at > since; }) : [];
    h += '<h2>' + (fresh.length ? 'Changed since you last looked' : 'Changed most recently') + '</h2><p class="sub">' + (since ? (fresh.length ? fresh.length + ' page' + (fresh.length === 1 ? '' : 's') + ' since ' + esc(when(since)) + '.' : 'Nothing new since ' + esc(when(since)) + '; these are the latest.') : 'The latest changes, newest first.') + '</p>';
    h += '<div class="card rows">' + (fresh.length ? fresh : pages).slice(0, 10).map(function (p) { return '<a href="' + link(p.path) + '"><b>' + esc(p.title) + '</b><span class="meta">' + tag(p.shelf) + esc(when(p.changed_at)) + '</span><span class="s">' + esc(p.summary) + '</span></a>'; }).join('') + '</div>';
    $('view').innerHTML = h;

    function steps(progress) {
      var nodes = gates.map(function (g, i) {
        var passed = (g.status || '').toLowerCase().indexOf('passed') === 0, p = progress && progress[g.gate];
        var started = p && p.started, n = { tag: g.gate, title: g.step, href: 'step:' + g.gate, who: passed ? 'passed' : i === curIdx || started ? 'doing' : 'later', note: passed ? 'Passed' : i === curIdx || started ? 'Working on this' : 'Not started' };
        if (p) { n.note = p.done + ' of ' + p.total + ' tasks done'; n.ring = p; }
        return n;
      });
      Diagrams.flow($('steps'), nodes, { link: dlink, animate: !progress });
    }
    if (gates.length && window.Diagrams) steps(null);
    // Task status has one home, Mentat's tables. A founder may read them; if that fails the page still stands.
    Promise.all([
      sb.schema('work').from('items').select('id,title,status,waiting_on,fields').is('archived_at', null).eq('kind', 'task').limit(1000),
      sb.schema('work').from('deps').select('from_id,to_id').limit(5000),
      rpc('irulan_page', { path: ASKED }).catch(function () { return null; })   // what PLAN and BUILD asked in their tabs
    ]).then(function (rs) {
      if (!$('needs')) return;
      var r = rs[0], dr = rs[1], appr = pathFor('docs/records/APPROVALS.md');
      var more = appr ? '<a href="' + link(appr) + '">The approvals list</a>' : '';
      if (r.error || !r.data) { $('needs').innerHTML = '<div class="bar flush"><h2>Needs you</h2></div><p class="note err">Mentat could not be read just now. ' + more + '</p>'; return; }
      var all = r.data.filter(function (t) { return t.status !== 'dropped'; }), byId = {}; all.forEach(function (t) { byId[t.id] = t; });
      var isParked = function (t) { return /^PLAN:\s*parked/i.test(t.waiting_on || ''); };   // parked work waits for nobody: it is not a question
      var parked = all.filter(function (t) { return t.status === 'waiting' && isParked(t); }).sort(function (a, b) { return idNum(briefId(a)) - idNum(briefId(b)); });
      var mine = all.filter(function (t) { return t.status === 'waiting' && !isParked(t); }).sort(function (a, b) { return idNum(briefId(a)) - idNum(briefId(b)); });
      // Everything asked in a tab is on the page "Asked in chat" too: its open lines belong in this list, once each.
      var norm = function (x) { return String(x || '').toLowerCase().replace(/[^a-z0-9]+/g, ''); };
      askedItems(rs[2] && rs[2].body).forEach(function (q) {
        var nq = norm(q.title), same = mine.concat(parked).filter(function (t) { var nt = norm(askText(t).replace(/^by hand:\s*/i, '')); return nt && nq && (nt.indexOf(nq) >= 0 || nq.indexOf(nt) >= 0); })[0];
        if (same) { if (!same.more) same.more = q.more; } else mine.push(q);
      });
      // PLAN keeps "yes to the bar of A140?" on its Reserve entry. That is a question about A140: shown as A140's, with A140's own lines,
      // and not at all when A140 already asks him the same thing itself.
      mine = mine.filter(function (t) {
        var m = briefId(t) === 'RESERVE' && /\bbar of (A\d+)/i.exec(askText(t)); if (!m) return true;
        if (mine.some(function (x) { return x !== t && briefId(x) === m[1]; })) return false;
        var real = all.filter(function (x) { return briefId(x) === m[1]; })[0];
        t.fields = { plan_id: m[1] }; t.title = real ? real.title : m[1]; t.waiting_on = 'Eugenio: ' + m[1] + ': may it start, with what counts as done as its page says?';
        return true;
      });
      mine.sort(function (x, y) { return KORD[askKind(x).k] - KORD[askKind(y).k] || idNum(briefId(x)) - idNum(briefId(y)); });
      var isDone = function (t) { return (askKind(t).k === 'ask' || t.asked === 'hands') && !!ansOf(t); };
      var parkedHtml = parked.length ? '<details class="parked"><summary>Parked, can wait: ' + parked.length + '</summary><div class="card rows mrows">' + parked.map(function (t) { var id = briefId(t), b = id && pathFor('tasks/alpha/' + id + '-'); return '<a href="' + (b ? link(b) : '#/') + '"><i class="dot"></i><b>' + esc(id) + '</b><span class="s">' + esc((t.title || '').replace(new RegExp('^' + id + '\\s+'), '').replace(new RegExp('^' + id + '\\s+—\\s+'), '')) + '</span></a>'; }).join('') + '</div></details>' : '';
      // Decisions come one at a time, the rest as a short queue; what needs a machine is folded below, since it cannot be done from here.
      function drawNeeds() {
        if (!$('needs')) return;
        var ix = mine.map(function (t, i) { return i; }), kindOf_ = function (i) { return askKind(mine[i]).k; };
        var ready = function (t) { return !!(decisionIn(String(t.more || '').replace(/\*\*/g, '')) || t.dec); };
        var open_ = ix.filter(function (i) { return kindOf_(i) === 'ask' && !isDone(mine[i]); }), dec = open_.filter(function (i) { return ready(mine[i]); }), raw = open_.filter(function (i) { return !ready(mine[i]); }), done = ix.filter(function (i) { return isDone(mine[i]); });
        // "Later" sends a decision to the end of the line; it comes back after everything else has had its turn.
        var looks = ix.filter(function (i) { return kindOf_(i) === 'look'; }), alerts = ix.filter(function (i) { return mine[i].blocks && !isDone(mine[i]); }), mach = ix.filter(function (i) { return /^(approve|say|hands)$/.test(kindOf_(i)) && !mine[i].blocks && !isDone(mine[i]); });
        // One list for everything that needs him: what is dated or by hand first, then the decisions, then the rest. "Later" puts a card
        // in the folded group underneath, where it stays until he takes it out. It is sent like an answer, so every device shows the same; what PLAN marks "no hurry" starts there.
        var hp = {}, partOf = function (i) { return hp[i] || (hp[i] = mine[i].asked === 'hands' ? handParts(mine[i]) : { when: '', calm: false }); };
        var keyOf = function (i) { return answerKey(mine[i]); };
        var isLater = function (i) { var p = putOf(mine[i]); return p === 'later' || (partOf(i).calm && p !== 'now'); };
        var rank = function (i) { return mine[i].asked === 'hands' && partOf(i).when ? 0 : kindOf_(i) === 'ask' ? 1 : 2; };
        var every = dec.concat(mach.filter(function (i) { return kindOf_(i) !== 'approve'; }));   // approvals have their own line above
        var act = every.filter(function (i) { return !isLater(i); }).sort(function (a, b) { return rank(a) - rank(b); }), later = every.filter(isLater);
        // "Skip for now" sends a card to the end of the line; it comes back by itself after the others have had their turn.
        var skAt = function (i) { return needLater.indexOf(keyOf(i)); };
        act = act.filter(function (i) { return skAt(i) < 0; }).concat(act.filter(function (i) { return skAt(i) >= 0; }).sort(function (a, b) { return skAt(a) - skAt(b); }));
        var cur = act.filter(function (i) { return keyOf(i) === needFocus; })[0]; if (cur === undefined) cur = act[0];
        var qOf = function (t) { return t.asked ? t.title : askText(t).replace(/^by hand:\s*/i, '').replace(SAY, ''); };
        var rowOf = function (i, back) { var t = mine[i], p = partOf(i), k = kindOf_(i); return '<button type="button" class="nrow" ' + (back === true ? 'data-ans="now" data-i="' : 'data-focus="') + i + '"><em class="nrk k-' + k + '">' + (k === 'ask' ? 'Yes or no' : k === 'approve' ? 'Approve' : k === 'say' ? 'Say it' : 'By hand') + '</em><span>' + esc(t.asked === 'hands' ? p.title : qOf(t)) + '</span>' + (back === true && putOf(t) === 'later' ? '<em class="nback">back ' + esc(backWords(backAt(t, (lastSaid(t) || {}).at || Date.now()))) + '</em>' : p.when ? '<em class="hwhen">' + esc(p.when) + '</em>' : '') + '<i>›</i></button>'; };
        if ($('todayline')) { var bld = all.filter(function (t) { return t.status === 'doing'; }).length, n = act.length + looks.length; $('todayline').textContent = (alerts.length ? 'Work is stopped until you do ' + (alerts.length === 1 ? 'one thing' : alerts.length + ' things') + ' at a machine. ' : '') + (n ? (n === 1 ? 'One thing waits for you' : n + ' things wait for you') : 'Nothing is waiting for you') + (bld ? ', and ' + bld + ' ' + (bld === 1 ? 'task is' : 'tasks are') + ' being built.' : '.'); }
        $('needs').innerHTML = '<div class="bar flush"><h2>Needs you</h2><span class="big' + (act.length || alerts.length ? ' on' : '') + '">' + (act.length + alerts.length) + '</span><span class="note">' + (alerts.length ? alerts.length + ' stopping work, ' + act.length + ' ' : '') + 'now' + (later.length ? ', ' + later.length + ' later' : '') + (raw.length ? ', ' + raw.length + ' not ready' : '') + '</span><span class="sp"></span>' + more + '</div>' +
          '<p class="nsend" id="nsend" role="status"></p>' +
          // What work is waiting on comes first, with whatever is to be typed ready to copy. It leaves when PLAN takes the line out of the list.
          alerts.map(function (i, k) {
            var t = mine[i], txt = String(t.more || ''), cmd = /`([^`]{4,400})`/.exec(txt), sayIt = /["“]([^"”]{8,600})["”]/.exec(txt), tab = /in the (BUILD|PLAN) tab/i.exec(t.title + ' ' + txt);
            var plain = txt.replace(/\*\*/g, '').replace(/`/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\s*\((PLAN|BUILD)[^)]*\)\s*$/, '');
            return '<div class="nline alert"><span class="nk">Work is waiting on this</span><b>' + esc(t.title) + '</b><span class="s">' + esc(plain.length > 420 ? plain.slice(0, 400).replace(/\s\S*$/, '') + '…' : plain) + '</span>' +
              (cmd ? '<div class="ncmd"><code id="na-c' + k + '">' + esc(cmd[1]) + '</code><button class="btn q" data-copy="na-c' + k + '">Copy</button></div><span class="s">In a plain Terminal.</span>' : '') +
              (sayIt && tab ? '<div class="ncmd"><code id="na-s' + k + '">' + esc(sayIt[1]) + '</code><button class="btn q" data-copy="na-s' + k + '">Copy</button></div><span class="s">Paste it in the ' + (tab[1].toUpperCase() === 'BUILD' ? 'Build' : 'Plan') + ' tab.</span>' : '') + '</div>';
          }).join('') +
          (function () {
            var ap = ix.filter(function (i) { return kindOf_(i) === 'approve'; }); if (!ap.length) return '';
            var own = 'cd ~/p4/eugenio-edit && ~/Git/Ix/tools/station/p4/approve.sh ' + ap.map(function (i) { return askKind(mine[i]).shelf + ' ' + briefId(mine[i]); }).join(' ');
            // PLAN's own line for today is used only if it names exactly the changes that wait now; otherwise the line is put together from them.
            var pairs = function (l) { return (l.split('approve.sh')[1] || '').trim().split(/\s+/).sort().join(' '); }, line = approveLine && pairs(approveLine) === pairs(own) ? approveLine : own;
            // He can say "I am running it": the line shrinks to one quiet row, and it leaves by itself when the changes have landed.
            var run = null; try { run = JSON.parse(localStorage.getItem('irulan.lineRunning') || 'null'); } catch (e) {}
            if (run && run.key !== pairs(own)) { run = null; try { localStorage.removeItem('irulan.lineRunning'); } catch (e) {} }
            lineWatch = ap.map(function (i) { return mine[i].id; }); lineKey = pairs(own);
            if (run) return '<div class="nline run"><b>Approval line running</b><span class="s">' + esc(ap.map(function (i) { return briefId(mine[i]); }).join(', ')) + ', since ' + esc(new Date(run.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })) + '. This goes away when they have landed. <button class="lnk" id="nline-undo">Not running</button></span></div>';
            return '<div class="nline"><b>An approval line is ready: ' + ap.length + ' finished ' + (ap.length === 1 ? 'change waits' : 'changes wait') + ' for your password</b><span class="s">' + esc(ap.map(function (i) { return briefId(mine[i]); }).join(', ')) + '. Work built on top of them cannot go in before they do.</span>' +
              '<div class="ncmd"><code id="nc-line">' + esc(line) + '</code><button class="btn q" data-copy="nc-line">Copy</button></div><div class="nact"><button class="btn q" id="nline-run">I am running it</button><span class="s">In a plain Terminal on the Mac mini. Write "landing now" in BUILD first.</span></div></div>';
          })() +
          (cur !== undefined ? '<div class="nfocus"><div class="nstep"><span>' + (act.indexOf(cur) + 1) + ' of ' + act.length + '</span></div>' + (function () {
              var off = (act.length > 1 ? '<button type="button" class="btn q" data-skipq="' + cur + '" title="Goes to the end of this list and comes back after the others">Skip</button>' : '') + '<button type="button" class="btn q" data-ans="later" data-i="' + cur + '" title="Leaves the list on every device and comes back by itself">Later, back ' + esc(backWords(backAt(mine[cur], Date.now()))) + '</button>';
              return mine[cur].asked === 'hands' ? handCard(mine[cur], cur, off) : needRow(mine[cur], cur, false, true, off);
            })() + '</div>' : '<p class="none">Nothing is waiting for you right now.</p>') +
          (act.length > 1 ? '<div class="nqueue">' + act.filter(function (i) { return i !== cur; }).map(function (i) { return rowOf(i); }).join('') + '</div>' : '') +
          (looks.length ? '<a class="nrow nlook" href="#/looks"><span>' + (looks.length === 1 ? 'One picture to look at' : looks.length + ' pictures to look at') + ', in Content</span><i>›</i></a>' : '') +
          (later.length ? '<details class="parked nlater"' + (laterOpen ? ' open' : '') + '><summary>Later: ' + later.length + '</summary><p class="note">What you put aside comes back by itself, when its row says. What PLAN marks as no hurry stays here. Tap one to take it up now.</p>' + later.map(function (i) { return rowOf(i, true); }).join('') + '</details>' : '') +
          (raw.length ? '<details class="parked nmachs"><summary>Not ready for you: ' + raw.length + ' (PLAN has not written them plainly yet)</summary><p class="note">A question belongs in your list only with three plain lines: how it is now, what changes, what it means for you. These lack them. You can still answer one here if you know it.</p>' + raw.map(function (i) { return '<details class="nmach"><summary><span>' + esc(qOf(mine[i])) + '</span></summary>' + needRow(mine[i], i, false, true) + '</details>'; }).join('') + '</details>' : '') +
          (done.length ? '<details class="parked"><summary>Answered by you, PLAN is picking ' + (done.length === 1 ? 'it' : 'them') + ' up: ' + done.length + '</summary>' + done.map(function (i) { var t = mine[i], a = ansOf(t); return t.asked === 'hands' && a ? '<div class="ncard k-hands hcard"><p class="nq">' + esc(handParts(t).title) + '</p><p class="ndone">You said: <b>' + esc(a.ans) + '</b>' + (a.note ? ', “' + esc(a.note) + '”' : '') + '. <button class="lnk" data-again="' + i + '">Reopen</button></p></div>' : needRow(t, i, false, true); }).join('') + '</details>' : '');   // parked work is not shown here: it needs nothing from him and has its place under Steps
        var shownKey = cur !== undefined ? answerKey(mine[cur]) : '', fc = $('needs').querySelector('.nfocus');
        if (fc && needShown !== null && shownKey !== needShown) fc.classList.add('nin');
        needShown = shownKey;
        var lr = $('nline-run'), lu = $('nline-undo');
        if (lr) lr.addEventListener('click', function () { try { localStorage.setItem('irulan.lineRunning', JSON.stringify({ key: lineKey, at: Date.now() })); } catch (e) {} drawNeeds(); });
        if (lu) lu.addEventListener('click', function () { try { localStorage.removeItem('irulan.lineRunning'); } catch (e) {} drawNeeds(); });
        // While a line runs, look every minute whether its changes have landed; when none of them waits any more, read the page again.
        if (lineTimer) { clearInterval(lineTimer); lineTimer = null; }
        if (lu && lineWatch.length) lineTimer = setInterval(function () {
          if (!$('needs') || !$('nline-undo')) { clearInterval(lineTimer); lineTimer = null; return; }
          sb.schema('work').from('items').select('id,status').in('id', lineWatch).then(function (r) {
            if (r && r.data && !r.data.some(function (x) { return x.status === 'waiting'; })) { clearInterval(lineTimer); lineTimer = null; try { localStorage.removeItem('irulan.lineRunning'); } catch (e) {} route(); }
          }, function () {});
        }, 60000);
        // An answer marked here as given, older than three minutes, that neither the answers page nor the outbox holds was lost on
        // its way (the old fault). It is sent again, once, with the time it was given.
        if (!reconciled && remoteAt) { reconciled = true; var loc = answered(), ob = outbox(), add = [];
          mine.forEach(function (t) { var k = answerKey(t), r = loc[k]; if (!r || r.resent || askKind(t).k !== 'ask' || Date.now() - r.at < 180000 || remoteAns[qKey(askText(t))] || ob.some(function (x) { return x.key === k; })) return;
            add.push({ key: k, line: answerLine(t, r.ans, r.note, new Date(r.at)), at: r.at }); r.resent = 1; });
          if (add.length) { try { localStorage.setItem('irulan.answered', JSON.stringify(loc)); } catch (e) {} outboxSet(ob.concat(add)); }
          flushOutbox(); }
        needsRedraw = drawNeeds; needsInit($('needs'), mine, drawNeeds); decisions(mine); showSend();
        $('needs').querySelectorAll('[data-focus]').forEach(function (b) { b.addEventListener('click', function () { needFocus = keyOf(+b.getAttribute('data-focus')); drawNeeds(); var f = $('needs').querySelector('.nfocus'); if (f) f.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }); });
        $('needs').querySelectorAll('[data-skipq]').forEach(function (b) { b.addEventListener('click', function () { var k = keyOf(+b.getAttribute('data-skipq')); needLater = needLater.filter(function (x) { return x !== k; }).concat([k]); needFocus = null; drawNeeds(); var f = $('needs').querySelector('.nfocus'); if (f) f.classList.add('nin'); }); });
        var ld = $('needs').querySelector('.nlater'); if (ld) ld.addEventListener('toggle', function () { laterOpen = ld.open; });
      }
      /* Two guards against finished work piling up unseen (Eugenio, 27 December 2026):
         1. A task that is built and whose page still says its bar is only proposed, with no question open for it, is put in front
            of him by the page itself. Nobody has to remember to ask.
         2. A ready approval line is shown at the top, with the line to copy, not folded away. */
      var builtTs = all.filter(function (t) { return t.status === 'doing' && !(t.fields || {}).workspace && /^A\d/.test(briefId(t)); });
      var approvals = rpc('irulan_page', { path: 'docs/records/APPROVALS.md' }).then(function (p) {
        var day = ((p && p.body) || '').split(/\n## /)[1] || '', m = /`(cd ~\/p4\/eugenio-edit && [^`]*approve\.sh[^`]*)`/.exec(day);
        approveLine = m ? m[1] : '';
      }).catch(function () {});
      Promise.all(builtTs.map(function (t) {
        var b = pathFor('tasks/alpha/' + briefId(t) + '-'); if (!b) return null;
        return (decCache[b] = decCache[b] || rpc('irulan_page', { path: b })).then(function (p) {
          var body = (p && p.body) || '', fm = (/^---\n([\s\S]*?)\n---/.exec(body) || ['', ''])[1], bar = (/^bar:[ \t]*(\S+)/m.exec(fm) || [])[1] || '';
          return bar && bar !== 'approved' ? { t: t, dec: decisionOf(body) } : null;
        }).catch(function () { return null; });
      })).then(function (rs) {
        rs.forEach(function (r) {
          if (!r) return; var id = briefId(r.t);
          if (mine.some(function (x) { return briefId(x) === id; })) return;
          mine.push({ id: r.t.id, title: r.t.title, status: 'waiting', fields: r.t.fields, dec: r.dec, more: '', waiting_on: 'Eugenio: ' + id + ' is built. May it go in, with what counts as done as its page says?' });
        });
        mine.sort(function (x, y) { return KORD[askKind(x).k] - KORD[askKind(y).k] || idNum(briefId(x)) - idNum(briefId(y)); });
      }).catch(function () {}).then(function () {
        // A task's plain lines live in its brief: read them first, so that a card is complete when it appears, or is set aside as not ready.
        return Promise.all(mine.map(function (t) {
          var id = briefId(t), b = id && pathFor('tasks/alpha/' + id + '-'); if (!b || askKind(t).k !== 'ask' || t.dec) return null;
          return (decCache[b] = decCache[b] || rpc('irulan_page', { path: b })).then(function (p) { t.dec = (p && decisionOf(p.body)) || null; }).catch(function () {});
        }).concat([approvals, loadAnswers()]));
      }).then(drawNeeds, drawNeeds);
      machines($('machines'), all); built($('built'), all);
      var prog = {}, by_ = {}; all.forEach(function (t) { var g = t.fields && t.fields.gate; if (g) (by_[g] = by_[g] || []).push(t); });
      Object.keys(by_).forEach(function (g) { var ts = by_[g]; prog[g] = { done: ts.filter(function (t) { return t.status === 'done'; }).length, total: ts.length, started: ts.some(function (t) { return t.status === 'done' || t.status === 'doing' || t.status === 'waiting'; }) }; });
      if (gates.length && window.Diagrams) steps(prog);
      if (cur && $('nowbar') && by_[cur.gate]) {
        var waits = {}; if (!dr.error && dr.data) dr.data.forEach(function (d) { var a = byId[d.from_id]; if (a && a.status !== 'done') waits[d.to_id] = 1; });
        var ts = by_[cur.gate], ids = function (f) { return ts.filter(f).map(briefId).sort(function (a, b) { return idNum(a) - idNum(b); }); };
        // Every task being built, whatever its step: the builders work ahead of the current gate.
        var building = all.filter(function (t) { return t.status === 'doing'; }).sort(function (a, b) { return idNum(briefId(a)) - idNum(briefId(b)); }), ready = ids(function (t) { return (t.status === 'todo' || t.status === 'backlog') && !waits[t.id]; });
        // Six states, each with its own colour and word: done, built but not in yet, being built, ready to start, waiting on him, parked.
        var c = { done: 0, review: 0, doing: 0, ready: 0, waiting: 0, parked: 0 };
        ts.forEach(function (t) {
          var k = t.status === 'done' ? 'done' : t.status === 'doing' ? (whereOf(t) ? 'doing' : 'review') : t.status === 'waiting' ? (needsHim(t) ? 'waiting' : waitOf(t) === 'answered' ? 'doing' : waitOf(t) === 'parked' ? 'parked' : '') : !waits[t.id] ? 'ready' : '';
          if (c[k] != null) c[k]++;
        });
        var n = ts.length, todo = n - c.done - c.review - c.doing - c.ready - c.waiting - c.parked, pc = function (k) { return (100 * c[k] / n).toFixed(2) + '%'; };
        var SEG = [['done', 'd', 'done'], ['review', 'r', 'built, not in yet'], ['doing', 'p', 'being built'], ['ready', 'y', 'ready to start'], ['waiting', 'w', 'waiting on you'], ['parked', 'k', 'parked']];
        var graph = '<div class="segbar" role="img" aria-label="' + c.done + ' of ' + n + ' tasks done">' + SEG.map(function (x) { return '<i class="' + x[1] + '" data-w="' + pc(x[0]) + '"></i>'; }).join('') + '</div>' +
          '<div class="legend">' + SEG.map(function (x) { return x[0] !== 'done' && !c[x[0]] ? '' : '<span><i class="' + x[1] + '"></i><b>' + c[x[0]] + '</b> ' + (x[0] === 'done' ? 'of ' + n + ' done' : x[2]) + '</span>'; }).join('') + (todo > 0 ? '<span><i></i><b>' + todo + '</b> to do</span>' : '') + '</div>';
        // Only the numbers: which tasks they are is one tap away, under the step.
        $('nowbar').innerHTML = graph;
        // The page's security policy blocks style attributes, so the widths are set from script.
        $('nowbar').querySelectorAll('.segbar i').forEach(function (i) { i.style.width = i.getAttribute('data-w'); });
      }
    }).catch(function () {});
  }
  /* ---------- steps: every task of each step, as a list ----------
     Task status has one home, Mentat's tables (work.items, work.deps). This page only reads them and shows a tag per task. */
  var TAG = { review: ['Built, not in yet', 'review'], doing: ['Being built', 'doing'], waiting: ['Waiting on you', 'waiting'], machine: ['Needs you at a machine', 'waiting'], answered: ['Answered by you', 'doing'], held: ['Waiting', 'todo'], parked: ['Parked', 'parked'], ready: ['Ready to start', 'ready'], blocked: ['To do', 'todo'], done: ['Done', 'done'] };
  var ORDER = { waiting: 0, machine: 0, doing: 1, review: 1, answered: 1, ready: 2, held: 3, blocked: 3, parked: 3, done: 4 };
  /* Mentat has one status "waiting" for four different things. Every view tells them apart the same way, so that "waiting on you"
     means the same on Today and under Steps: a question he has not answered. */
  function waitOf(t) {
    var w = t.waiting_on || '';
    if (/^PLAN:\s*parked/i.test(w)) return 'parked';
    if (!/^Eugenio:/i.test(w)) return 'held';
    var k = askKind(t).k;
    if (k === 'approve' || k === 'say' || k === 'hands') return 'machine';
    if (k === 'ask' && ansOf(t)) return 'answered';
    return 'waiting';
  }
  function needsHim(t) { var k = t.status === 'waiting' ? waitOf(t) : ''; return k === 'waiting' || k === 'machine'; }
  function briefId(t) { var f = t.fields || {}; return f.plan_id || (/^([A-Z]\d+)\b/.exec(t.title || '') || [])[1] || ''; }
  // Which machine holds a task: Mentat's fields.workspace. A task "being built" with none is shelved, in review or in its checks.
  var WSNAME = { 'agent-hub': 'Builder 1', 'agent-hub-2': 'Builder 2', 'agent-hub-3': 'Look lane', laptop: 'Laptop' };
  function whereOf(t) { var w = (t.fields || {}).workspace; return WSNAME[w] || ''; }
  function idNum(id) { var m = /(\d+)/.exec(id || ''); return m ? +m[1] : 1e9; }
  function pathFor(prefix) { if (!state.index) return null; var p = state.index.pages.filter(function (x) { return x.path.indexOf(prefix) === 0; })[0]; return p ? p.path : null; }
  function day(t) { if (!t) return ''; var d = new Date(t); return isNaN(d) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); }
  function stepNo(g) { return /^G(\d+)$/.test(g || '') ? 'Step ' + g.slice(1) : g; }
  /* What kind of work a task is: Mentat's fields.area, one of AREAS. A task without one shows no tag. */
  var AREAS = [['physics', 'Physics'], ['unreal', 'Unreal'], ['ai', 'AI'], ['server', 'Server'], ['content', 'Content'], ['tools', 'Tools']];
  var AREA = {}; AREAS.forEach(function (a) { AREA[a[0]] = a[1]; });
  var AREA_ALIAS = { firmware: 'physics', network: 'server', backend: 'server', look: 'content', sound: 'content', visuals: 'content', worlds: 'content' };
  function areaOf(t) { var a = String((t.fields || {}).area || '').toLowerCase(); a = AREA_ALIAS[a] || a; return AREA[a] ? a : ''; }
  function areaTag(t) { var a = areaOf(t); return a ? ' <span class="area ar-' + a + '">' + AREA[a] + '</span>' : ''; }

  function stepView(want) {
    rail('steps');
    document.title = 'Steps · Irulan';
    var site = state.index.site || {}, gates = site.gates || [];
    var curIdx = -1; gates.forEach(function (g, i) { if (curIdx < 0 && (g.status || '').toLowerCase().indexOf('passed') !== 0) curIdx = i; });
    var open = want || (gates[curIdx] || {}).gate;
    var h = '<h1>Steps</h1><p class="sub">Every task of each step, with where it stands. Status comes from Mentat; open a task for its brief, or for its record once it is done.</p>';
    h += '<div class="chips" id="areachips"><a href="#" data-a="" class="on">All</a>' + AREAS.map(function (a) { return '<a href="#" data-a="' + a[0] + '">' + a[1] + '</a>'; }).join('') + '</div>';
    h += '<div id="stepnote"><p class="note">Reading Mentat…</p></div><div class="steplist">';
    gates.forEach(function (g, i) {
      var passed = (g.status || '').toLowerCase().indexOf('passed') === 0;
      h += '<details class="card stepsec" id="sec-' + esc(g.gate) + '"' + (g.gate === open ? ' open' : '') + '><summary><span class="sn">' + esc(stepNo(g.gate)) + '</span><b>' + esc(g.step) + '</b>' +
        '<span class="sp-pill" data-g="' + esc(g.gate) + '">' + pill(passed ? 'Passed' : i === curIdx ? 'In progress' : 'Not started') + '</span><span class="cnt" data-g="' + esc(g.gate) + '"></span></summary><div class="tlist" data-rows="' + esc(g.gate) + '"></div></details>';
    });
    h += '</div>';
    $('view').innerHTML = h;
    $('areachips').addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[data-a]'); if (!a) return; e.preventDefault();
      this.querySelectorAll('a').forEach(function (x) { x.classList.toggle('on', x === a); });
      var f = a.getAttribute('data-a'), list = document.querySelector('.steplist');
      if (f) { list.setAttribute('data-f', f); document.querySelectorAll('.stepsec').forEach(function (d) { d.open = true; }); } else list.removeAttribute('data-f');
    });
    var sec = want && document.getElementById('sec-' + want); if (sec && sec.scrollIntoView) sec.scrollIntoView({ block: 'start' });

    Promise.all([
      sb.schema('work').from('items').select('id,title,status,waiting_on,finished_on,fields').is('archived_at', null).eq('kind', 'task').limit(1000),
      sb.schema('work').from('deps').select('from_id,to_id').limit(5000),
      loadAnswers()
    ]).then(function (rs) {
      if (!$('stepnote')) return;
      var ir = rs[0], dr = rs[1];
      if (ir.error || !ir.data) { $('stepnote').innerHTML = '<p class="note err">Mentat could not be read just now' + (ir.error ? ' (' + esc(ir.error.message) + ')' : '') + '. Try again in a minute.</p>'; return; }
      $('stepnote').innerHTML = '';
      var all = ir.data.filter(function (t) { return t.status !== 'dropped'; }), byId = {};
      all.forEach(function (t) { byId[t.id] = t; });
      var waitsFor = {};
      if (!dr.error && dr.data) dr.data.forEach(function (d) { var a = byId[d.from_id]; if (a && a.status !== 'done') (waitsFor[d.to_id] = waitsFor[d.to_id] || []).push(briefId(a)); });
      function kind(t) { return t.status === 'done' ? 'done' : t.status === 'doing' ? (whereOf(t) ? 'doing' : 'review') : t.status === 'waiting' ? waitOf(t) : (waitsFor[t.id] || []).length ? 'blocked' : 'ready'; }
      gates.forEach(function (g) {
        var box = document.querySelector('[data-rows="' + g.gate + '"]'), cnt = document.querySelector('.cnt[data-g="' + g.gate + '"]');
        var ts = all.filter(function (t) { return t.fields && t.fields.gate === g.gate; });
        if (!ts.length) { box.innerHTML = '<p class="note pad">No tasks yet. They are written when the step before passes its gate.</p>'; return; }
        ts.sort(function (a, b) { return (ORDER[kind(a)] - ORDER[kind(b)]) || idNum(briefId(a)) - idNum(briefId(b)); });
        var n = { done: 0, doing: 0, waiting: 0, parked: 0 }; ts.forEach(function (t) { var k = kind(t); if (k === 'review' || k === 'answered') k = 'doing'; if (k === 'machine') k = 'waiting'; if (n[k] != null) n[k]++; });
        var sp = document.querySelector('.sp-pill[data-g="' + g.gate + '"]');
        if (sp && !/passed/i.test(g.status || '') && (n.done || n.doing || n.waiting)) sp.innerHTML = pill('In progress');
        cnt.innerHTML = '<b>' + n.done + '</b> of ' + ts.length + ' done' + (n.doing ? ' · ' + n.doing + ' being built' : '') + (n.waiting ? ' · ' + n.waiting + ' waiting on you' : '') + (n.parked ? ' · ' + n.parked + ' parked' : '');
        box.innerHTML = ts.map(function (t) {
          var id = briefId(t), k = kind(t), tg = TAG[k];
          var title = (t.title || '').replace(new RegExp('^' + id + '\\s+'), '');
          var target = (k === 'done' && id && pathFor('docs/records/' + id + '.md')) || (id && pathFor('tasks/alpha/' + id + '-'));
          var why = k === 'doing' ? 'On ' + whereOf(t) : k === 'review' ? 'Finished by a builder; in review, in its checks or waiting to go in' : k === 'done' ? day(t.finished_on) : k === 'parked' ? 'Can wait: your scope list of 26 December' : k === 'answered' ? 'PLAN is picking your answer up' : (k === 'waiting' || k === 'machine' || k === 'held') ? (t.waiting_on || '').replace(/^Eugenio:\s*/i, '') : k === 'blocked' ? 'Starts after ' + (waitsFor[t.id] || []).sort(function (a, b) { return idNum(a) - idNum(b); }).join(', ') : '';
          var inner = '<span class="id">' + esc(id) + '</span><b>' + esc(title) + areaTag(t) + '</b><span class="tagl ' + tg[1] + '">' + tg[0] + '</span>' + (why ? '<span class="s">' + esc(why) + '</span>' : '');
          var cls = 'trow' + (areaOf(t) ? ' in-' + areaOf(t) : '');
          return target ? '<a class="' + cls + '" href="' + link(target) + '">' + inner + '</a>' : '<div class="' + cls + '">' + inner + '</div>';
        }).join('');
      });
    }).catch(function (e) { if ($('stepnote')) $('stepnote').innerHTML = '<p class="note err">Mentat could not be read just now (' + esc((e && e.message) || e) + ').</p>'; });
  }

  /* Which step a brief, record or ruling belongs to, read from its path. */
  // Which step each brief belongs to, from Mentat; asked once per visit.
  var stepMap_ = null;
  function stepMap() {
    if (!stepMap_) stepMap_ = sb.schema('work').from('items').select('title,fields').is('archived_at', null).eq('kind', 'task').limit(1000).then(function (r) {
      var m = {}; (r.data || []).forEach(function (t) { var f = t.fields || {}, id = briefId(t); if (id && f.gate) m[id] = f.gate; if (id && areaOf(t)) m['area:' + id] = areaOf(t); }); return m;
    }, function () { stepMap_ = null; return {}; });
    return stepMap_;
  }
  function idOf(path) { var m = /^(?:tasks\/alpha\/|docs\/records\/(?:rulings\/)?)(A\d+)(?:[-.\/]|$)/.exec(path || ''); return m ? m[1] : null; }
  function pageArea(path, m) { if (/^docs\/looks\//.test(path) || /^tasks\/alpha\/LOOK/.test(path) || /LOOK-/.test(path)) return 'content'; var id = idOf(path); return (id && m && m['area:' + id]) || ''; }
  function areaChip(a) { return a ? '<span class="area ar-' + a + '">' + AREA[a] + '</span>' : ''; }
  function kindOf(path) { return path.indexOf('tasks/alpha/') === 0 ? 'Brief' : path.indexOf('/rulings/') > 0 ? 'Ruling' : path.indexOf('docs/records/') === 0 ? 'Record' : ''; }
  function shelf(name) {
    if (name === 'Wiki') { var w = wiki(); if (w.root) { location.replace(link(w.root.path)); return; } }
    var s = shelves().filter(function (x) { return x.name === name; })[0];
    if (!s && NOTE[name]) s = { name: name, pages: [] };
    if (!s) return missing();
    rail(name);
    var pref = {}; try { pref = JSON.parse(localStorage.getItem('irulan.shelfview') || '{}') || {}; } catch (e) {}
    var view = pref.view === 'list' ? 'list' : 'tiles', order = pref.order === 'new' || pref.order === 'old' ? pref.order : 'plan', steps = null, areas = {};
    s.pages.forEach(function (p) { areas[p.path] = pageArea(p.path, null); });
    var SORT = { plan: 'Plan order', old: 'Oldest first', new: 'Newest first' };
    $('view').innerHTML = '<h1><i class="dot big' + hue(name) + '"></i>' + esc(name) + '</h1>' + (NOTE[name] ? '<p class="lead">' + esc(NOTE[name]) + '</p>' : '') +
      (s.pages.length ? '<div class="shtools"><label class="note" for="sh-order">Order</label><select id="sh-order">' + Object.keys(SORT).map(function (k) { return '<option value="' + k + '"' + (k === order ? ' selected' : '') + '>' + SORT[k] + '</option>'; }).join('') + '</select><span class="sp"></span>' +
        '<div class="seg2" role="group" aria-label="Show as"><button class="btn q" data-v="tiles" title="Tiles">' + ico('M2.5 2.5h4.5v4.5h-4.5zM9 2.5h4.5v4.5H9zM2.5 9h4.5v4.5h-4.5zM9 9h4.5v4.5H9z') + 'Tiles</button><button class="btn q" data-v="list" title="List">' + ico('M2.5 4h11M2.5 8h11M2.5 12h11') + 'List</button></div></div>' : '<p class="note">Nothing here yet.</p>') +
      '<div id="sh-items"></div>';
    // The step each page belongs to, from Mentat (briefs, records, gates) or, for reference pages, the one step the page itself names. No step means General.
    var gates = (state.index.site || {}).gates || [], gl = gates.map(function (x) { return x.gate; });
    function named(p) { var t = (p.title || '') + ' ' + (p.summary || ''), found = {}, r = /\b(?:gate\s+)?(G[0-5])\b|\bstep\s+([0-5])\b/gi, x; while ((x = r.exec(t))) found[x[1] ? x[1].toUpperCase() : 'G' + x[2]] = 1; var k = Object.keys(found); return k.length === 1 ? k[0] : null; }
    function stepOf(p, m) { var gm = /GATE-(G\d+)\.md$/.exec(p.path); return gm ? gm[1] : m[idOf(p.path)] || (/^(Built|Decisions|Research|Archive)$/.test(name) ? named(p) : null); }
    function pill(p) {
      return stepPill(p) + areaChip(areas && areas[p.path]);
    }
    function stepPill(p) {
      if (!steps) return '<span class="spill"></span>';
      var g = steps[p.path], i = gl.indexOf(g);
      if (!g || i < 0) return '<span class="spill gen" title="Not part of one step">General</span>';
      var passed = (gates[i].status || '').toLowerCase().indexOf('passed') === 0, cur = gates.filter(function (x) { return (x.status || '').toLowerCase().indexOf('passed') !== 0; })[0];
      var cls = passed ? 'past' : cur && cur.gate === g ? 'now' : 'later';
      return '<span class="spill ' + cls + '" title="' + (cls === 'past' ? 'This step is finished: its gate passed' : cls === 'now' ? 'The step being built now' : 'A later step, not started') + '">' + esc(stepNo(g) + ' · ' + gates[i].step) + '</span>';
    }
    function draw() {
      var list = s.pages.slice();
      if (order !== 'plan') list.sort(function (a, b) { var x = a.changed_at || '', y = b.changed_at || ''; return order === 'new' ? (x < y ? 1 : x > y ? -1 : 0) : (x < y ? -1 : x > y ? 1 : 0); });
      $('sh-items').innerHTML = view === 'list'
        ? '<div class="card rows shrows">' + list.map(function (p) { return '<a href="' + link(p.path) + '"><b>' + esc(p.title) + '</b><span class="meta">' + pill(p) + '<span class="note">' + esc(when(p.changed_at)) + '</span></span><span class="s">' + esc(p.summary) + '</span></a>'; }).join('') + '</div>'
        : '<div class="grid">' + list.map(function (p) { return '<a class="card" href="' + link(p.path) + '">' + pill(p) + '<h3>' + esc(p.title) + '</h3><p>' + esc(p.summary) + '</p><p class="note">changed ' + esc(when(p.changed_at)) + '</p></a>'; }).join('') + '</div>';
      document.querySelectorAll('.seg2 .btn').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-v') === view); });
    }
    function save() { try { localStorage.setItem('irulan.shelfview', JSON.stringify({ view: view, order: order })); } catch (e) {} }
    if (!s.pages.length) return;
    $('sh-order').addEventListener('change', function () { order = this.value; save(); draw(); });
    document.querySelectorAll('.seg2 .btn').forEach(function (b) { b.addEventListener('click', function () { view = b.getAttribute('data-v'); save(); draw(); }); });
    draw();
    stepMap().then(function (m) { steps = {}; s.pages.forEach(function (p) { steps[p.path] = stepOf(p, m); areas[p.path] = pageArea(p.path, m); }); if ($('sh-items')) draw(); });
  }
  /* A brief opens on what Eugenio needs: its title, what waits for him (Mentat's note) and its "For Eugenio" section.
     Everything else is the agents' text and stays folded under one line. */
  function forYou(p, art) {
    if (!art) return;
    var kids = [].slice.call(art.children), h1 = kids.filter(function (k) { return k.tagName === 'H1'; })[0];
    var start = kids.filter(function (k) { return k.tagName === 'H2' && /^For Eugenio/i.test(k.textContent.trim()); })[0];
    // An older brief has no such section: then its opening lines, up to the first heading, are shown.
    var mine = [], k = start ? start.nextElementSibling : (h1 ? h1.nextElementSibling : null);
    while (k && k.tagName !== 'H2') { if (!k.classList.contains('front')) mine.push(k); k = k.nextElementSibling; }
    if (!mine.length || !kids.some(function (x) { return x.tagName === 'H2' && x !== start; })) return;
    var you = document.createElement('section'); you.className = 'foryou';
    you.innerHTML = '<div class="lab">For you</div><div id="fy-wait"></div>';
    mine.forEach(function (m) { you.appendChild(m); });
    if (start) start.parentNode.removeChild(start);
    var rest = document.createElement('details'); rest.className = 'agentpart'; rest.id = 'agentpart';
    rest.innerHTML = '<summary>The full brief, for the agents</summary>';
    [].slice.call(art.children).forEach(function (c) { if (c !== h1) rest.appendChild(c); });
    art.appendChild(you); art.appendChild(rest);
    var id = idOf(p.path); if (!id) return;
    // What waits for him about this task, with its four lines and the way to answer, here inside the task.
    function draw() {
      Promise.all([
        sb.schema('work').from('items').select('id,title,status,waiting_on,fields').is('archived_at', null).eq('fields->>plan_id', id).limit(1),
        rpc('irulan_page', { path: ASKED }).catch(function () { return null; }),
        loadAnswers()
      ]).then(function (rs) { last = rs; paint(rs); });
    }
    var last = null;
    function paint(rs) {
      {
        var t = rs[0] && rs[0].data && rs[0].data[0], el = $('fy-wait'); if (!el) return;
        var norm = function (x) { return String(x || '').toLowerCase().replace(/[^a-z0-9]+/g, ''); }, list = [];
        var parked = t && /^PLAN:\s*parked/i.test(t.waiting_on || '');
        if (t && t.status === 'waiting' && t.waiting_on && !parked) list.push(t);
        askedItems(rs[1] && rs[1].body).forEach(function (q) {
          var nq = norm(q.title), same = list.filter(function (x) { var nt = norm(askText(x).replace(/^by hand:\s*/i, '')); return nt && (nt.indexOf(nq) >= 0 || nq.indexOf(nt) >= 0); })[0];
          if (same) { if (!same.more) same.more = q.more; }
          else if (new RegExp('\\b' + id + '\\b').test(q.title)) list.push(q);
        });
        if (!list.length) { el.innerHTML = '<p class="fynone">' + (parked ? 'This task is parked: it can wait, and there is nothing to answer.' : 'Nothing here waits for you right now.') + '</p>'; return; }
        el.innerHTML = '<p class="nsend" id="nsend" role="status"></p><div class="intask">' + list.map(function (x, n) { return needRow(x, n, true); }).join('') + '</div>';
        needsInit(el, list, function () { paint(last); }); decisions(list, p); showSend();
        // The brief's own four labelled lines are now shown in the box above: not twice.
        if (decisionOf(p.body)) [].slice.call(you.querySelectorAll('li, p')).forEach(function (n) { if (!n.closest('#fy-wait') && /^\s*(Now|What changes|What it means for you|PLAN recommends)\s*:/i.test(n.textContent)) n.hidden = true; });
      }
    }
    draw();
  }
  function page(path, frag) {
    $('view').innerHTML = '<p class="note">Loading…</p>';
    rpc('irulan_page', { path: path }).then(function (p) {
      if (!p) return missing();
      if (p.shelf === 'Wiki') return guide(p, frag);
      rail(p.shelf);
      var r = render(p), asks = Looks.isLook(p.path) && Looks.asks(p.body);
      $('view').innerHTML = '<div class="bar"><a class="meta" href="#/shelf/' + encodeURIComponent(p.shelf) + '">' + tag(p.shelf) + '</a><span class="meta">›</span><span class="meta" id="pid">' + (idOf(p.path) ? '<span class="pchip">' + esc(idOf(p.path)) + '</span> ' + kindOf(p.path) : esc(p.path)) + '</span><span class="meta">· changed ' + esc(when(p.changed_at)) + '</span></div>' +
        (asks ? lookHint(p) : '') + '<div id="reqs"></div><div id="tool"></div>' +
        '<div class="doc" id="doc"><article class="card">' + r.html + '</article>' + (r.toc.length > 2 ? '<aside class="toc"><div class="lab">On this page</div>' + r.toc.map(function (t) { return '<a class="l' + t.n + '" href="' + link(p.path, t.id) + '">' + esc(t.t) + '</a>'; }).join('') + '</aside>' : '') + '</div>' + (asks ? lookPanel(p) : '');
      $('acts').innerHTML = badge(p.shelf) + '<button class="btn q" id="b-ask" title="Ask Claude to change this page or add a diagram"><span class="lg">Ask Claude</span><span class="sh">Ask</span></button><button class="btn q" id="b-pic" title="Add a picture to this page"><span class="lg">Add picture</span><span class="sh">Picture</span></button><button class="btn q" id="b-agent" title="Copy this page and the section you are reading, with where it lives, to paste into an agent"><span class="lg">For an agent</span><span class="sh">Agent</span></button><button class="btn" id="b-edit">Edit</button>';
      if (p.path.indexOf('tasks/alpha/') === 0) forYou(p, $('view').querySelector('article'));
      var hooks = agentHooks(p, $('view').querySelector('article'));
      gainsEnhance($('view').querySelector('article')); if (window.Diagrams) Diagrams.enhance($('view').querySelector('article'), hooks);
      pics($('view'));
      document.title = p.title + ' · Irulan';
      if (idOf(p.path)) stepMap().then(function (m) { var g = m[idOf(p.path)]; if (g && $('pid')) $('pid').insertAdjacentHTML('beforeend', ' · <a href="#/step/' + encodeURIComponent(g) + '">' + esc(stepNo(g)) + '</a>' + areaChip(pageArea(p.path, m))); });
      tools(p, r.toc);
      if (asks) lookPanelInit(p);
      if (Looks.isLook(p.path)) { try { labelPics($('view').querySelector('article')); } catch (e) { if (window.console) console.error(e); } }
      var el = frag && document.getElementById(frag); if (el && $('agentpart') && $('agentpart').contains(el)) $('agentpart').open = true;
      if (el) el.scrollIntoView(); else window.scrollTo(0, 0);
    }).catch(fail);
  }

  /* ---------- a wiki page: chapter in the menu, its siblings beside it, previous and next below ---------- */
  function guide(p, frag) {
    rail('Wiki', p.path);
    var w = wiki(), ck = chapterOf(p.path), ch = w.chapters.filter(function (c) { return c.key === ck; })[0];
    var isRoot = w.root && p.path === w.root.path, isIndex = ch && ch.index && ch.index.path === p.path;
    var list = ch ? (ch.index ? [ch.index] : []).concat(ch.pages) : [], i = list.map(function (x) { return x.path; }).indexOf(p.path);
    var fm = front(p.body), r = render(p, { nofront: true });
    var crumb = '<a href="' + (w.root ? link(w.root.path) : '#/') + '">Wiki</a>' + (ch && !isIndex ? ' › <a href="' + link(ch.path) + '">' + esc(ch.title) + '</a>' : '') + (isRoot ? '' : ' › ' + esc(isIndex ? ch.title : p.title));
    var from = (fm.from || '').split(',').map(function (x) { x = x.trim(); var pg = x && state.index.pages.filter(function (q) { return q.path === x; })[0]; return pg ? '<a href="' + link(pg.path) + '">' + esc(pg.title) + '</a>' : esc(x); }).filter(Boolean);
    var meta = [from.length ? 'Written from ' + from.join(', ') : '', fm.checked ? 'checked ' + esc(day(fm.checked + 'T12:00:00')) : ''].filter(Boolean).join(' · ');
    var below = '';
    // The wiki's front page is its folder tree: one fold-out per chapter with its pages inside, the same fold-outs as the Steps page.
    if (isRoot) below = '<div class="bar wtbar"><h2 class="glab">Chapters</h2><span class="sp"></span><button class="btn q" id="w-all" type="button">Open all</button></div><div class="steplist wtree">' + w.chapters.map(function (c, k) {
      var n = c.pages.length;
      return '<details class="card stepsec"><summary><span class="sn">' + String(k + 1).padStart(2, '0') + '</span><b>' + esc(c.title) + '</b><span class="cnt">' + n + ' page' + (n === 1 ? '' : 's') + '</span>' + (c.index && c.index.summary ? '<span class="wsum">' + esc(c.index.summary) + '</span>' : '') + '</summary><div class="tlist">' +
        (c.index ? '<a class="trow" href="' + link(c.index.path) + '"><span class="id"></span><b>About this chapter</b></a>' : '') +
        c.pages.map(function (x, j) { return '<a class="trow" href="' + link(x.path) + '"><span class="id">' + (k + 1) + '.' + (j + 1) + '</span><b>' + esc(x.title) + '</b>' + (x.summary ? '<span class="s">' + esc(x.summary.replace(/^\s*-\s+/, '').replace(/\s+-\s+/g, ' · ')) + '</span>' : '') + '</a>'; }).join('') + '</div></details>';
    }).join('') + '</div>';
    else if (isIndex) below = '<h2 class="glab">Pages in this chapter</h2><div class="card rows">' + ch.pages.map(function (x) { return '<a href="' + link(x.path) + '"><b>' + esc(x.title) + '</b><span class="s">' + esc(x.summary) + '</span></a>'; }).join('') + '</div>';
    var chaps = '<div class="box"><div class="lab">Chapters</div>' + (w.root ? '<a class="' + (isRoot ? 'on' : '') + '" href="' + link(w.root.path) + '">About the wiki</a>' : '') + w.chapters.map(function (c) { return '<a class="' + (c === ch ? 'on' : '') + '" href="' + link(c.path) + '">' + esc(c.title) + ' <span class="n">' + c.pages.length + '</span></a>'; }).join('') + '</div>';
    var side = chaps + (ch ? '<div class="box"><div class="lab">In this chapter</div>' + list.map(function (x) { return '<a class="' + (x.path === p.path ? 'on' : '') + '" href="' + link(x.path) + '">' + esc(x === ch.index ? 'About this chapter' : x.title) + '</a>'; }).join('') + '</div>' : '') +
      (r.toc.length > 2 ? '<div class="box"><div class="lab">On this page</div>' + r.toc.map(function (t) { return '<a class="l' + t.n + '" href="' + link(p.path, t.id) + '">' + esc(t.t) + '</a>'; }).join('') + '</div>' : '');
    var prev = i > 0 ? list[i - 1] : null, next = i >= 0 && i < list.length - 1 ? list[i + 1] : null;
    var pn = (prev || next) ? '<nav class="pn">' + (prev ? '<a class="btn pv" href="' + link(prev.path) + '" title="Previous page">← <span>' + esc(prev === ch.index ? ch.title : prev.title) + '</span></a>' : '<span></span>') + (next ? '<a class="btn nx" href="' + link(next.path) + '" title="Next page"><span>Next: ' + esc(next.title) + '</span> →</a>' : '<span></span>') + '</nav>' : '';
    $('view').innerHTML = '<div class="bar"><span class="meta crumb">' + crumb + '</span></div>' +
      (meta ? '<p class="gmeta">' + meta + '</p>' : '') + '<div id="reqs"></div><div id="tool"></div>' +
      '<div class="doc' + (side ? '' : ' one') + '" id="doc"><div class="gbody"><article class="' + (isRoot || isIndex ? 'lead' : 'card') + '">' + r.html + '</article>' + below + pn + '</div>' + (side ? '<aside class="toc gside">' + side + '</aside>' : '') + '</div>';
    $('acts').innerHTML = '<button class="btn q" id="b-ask" title="Ask Claude to change this page"><span class="lg">Ask Claude</span><span class="sh">Ask</span></button><button class="btn q" id="b-pic" title="Add a picture to this page"><span class="lg">Add picture</span><span class="sh">Picture</span></button><button class="btn q" id="b-agent" title="Copy this page and the section you are reading, with where it lives, to paste into an agent"><span class="lg">For an agent</span><span class="sh">Agent</span></button><button class="btn" id="b-edit">Edit</button>';
    var hooks = agentHooks(p, $('view').querySelector('article'));
    gainsEnhance($('view').querySelector('article')); if (window.Diagrams) Diagrams.enhance($('view').querySelector('article'), hooks);
    pics($('view'));
    document.title = p.title + ' · Irulan';
    tools(p, r.toc);
    if ($('w-all')) $('w-all').addEventListener('click', function () { var ds = $('view').querySelectorAll('.wtree details'), open = [].some.call(ds, function (d) { return !d.open; }); ds.forEach(function (d) { d.open = open; }); this.textContent = open ? 'Close all' : 'Open all'; });
    var el = frag && document.getElementById(frag); if (el) el.scrollIntoView(); else window.scrollTo(0, 0);
  }

  // A picture becomes a JPEG at most 2000 px on its longer side and small enough for one request.
  function shrink(file) {
    return new Promise(function (ok, no) {
      var fr = new FileReader();
      fr.onerror = no;
      fr.onload = function () {
        var im = new Image();
        im.onerror = no;
        im.onload = function () {
          var side = 2000, q = 0.86, out;
          for (var k = 0; k < 8; k++) {
            var sc = Math.min(1, side / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
            c.width = Math.max(1, Math.round(im.naturalWidth * sc)); c.height = Math.max(1, Math.round(im.naturalHeight * sc));
            c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
            out = c.toDataURL('image/jpeg', q).split(',')[1];
            if (out.length < 580000) return ok(out);
            if (q > 0.7) q -= 0.08; else side = Math.round(side * 0.8);
          }
          no(new Error('too large'));
        };
        im.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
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
    $('b-agent').addEventListener('click', function () { copyText(agentRef(p, { section: sectionInView() }), $('b-agent')); });
    $('b-pic').addEventListener('click', function () {
      var jpeg = null;
      $('tool').innerHTML = '<div class="card tool"><div class="bar flush"><b>Add a picture</b><span class="sp"></span><span class="note">Saved beside this page on the Mac mini, then republished. It goes at the end of the page; ask Claude to move it.</span></div>' +
        '<input type="file" id="t-file" accept="image/*"><div id="t-prev" class="pic-prev"></div>' +
        '<input type="text" id="t-cap" class="cap" maxlength="300" placeholder="Caption: what it shows, and where it is from (for example: Bodycam v0.9, FPV view over the trenches)">' +
        '<p class="note err" id="tool-err"></p><div class="bar flush"><button class="btn" id="t-add" disabled><span class="lg">Add picture</span><span class="sh">Picture</span></button><button class="btn q" id="t-cancel">Cancel</button></div></div>';
      $('t-cancel').addEventListener('click', closeTool);
      $('t-file').addEventListener('change', function () {
        var f = this.files && this.files[0]; jpeg = null; $('t-add').disabled = true; $('t-prev').textContent = ''; if (!f) return;
        if (f.size > 40e6) return err('That file is over 40 MB; choose a smaller one.');
        $('t-prev').textContent = 'Preparing…'; $('tool-err').textContent = '';
        shrink(f).then(function (b64) { jpeg = b64; var im = document.createElement('img'); im.src = 'data:image/jpeg;base64,' + b64; $('t-prev').textContent = ''; $('t-prev').appendChild(im); $('t-add').disabled = false; $('t-cap').focus(); })
          .catch(function () { $('t-prev').textContent = ''; err('This picture could not be read. Try a JPEG or PNG, or a screenshot of it.'); });
      });
      $('t-add').addEventListener('click', function () {
        if (!jpeg) return;
        $('t-add').disabled = true;
        rpc('irulan_request', { kind: 'image', path: p.path, base_changed_at: p.changed_at, body: jpeg, prompt: $('t-cap').value.trim() || null }).then(function () { closeTool(); refresh(); }).catch(function (e) { $('t-add').disabled = false; err(e); });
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
        if (landed) { return rpc('irulan_index').then(function (idx) {
          state.index = idx;
          if (!$('lookans')) return route();
          /* On a look, what landed is nearly always his own answer, and the page already shows it. Drawing the page again threw
             him to the top with the pictures loading, so the page is read once more and drawn again only if more than the answer changed. */
          return rpc('irulan_page', { path: p.path }).then(function (f) {
            if (location.hash !== here) return;
            if (!f || Looks.core(f.body) !== Looks.core(p.body)) return route();
            p.body = f.body; p.changed_at = f.changed_at;
            var st = Looks.stateOf(f.body); if ($('la-pill')) $('la-pill').innerHTML = lookPill(st); if ($('lh-pill')) $('lh-pill').innerHTML = lookPill(st); if ($('lh-note')) $('lh-note').textContent = LOOKHINT[st === 'waiting' ? 0 : 1];
            if ($('la-done') && !$('la-done').hidden && $('la-msg')) { $('la-msg').textContent = 'Your answer is saved on the page.'; $('la-msg').className = 'note okmsg'; }
            refresh();
          });
        }); }
        var show = rs.filter(function (x) { return open[x.id] || (x.status !== 'cancelled' && new Date(x.updated_at) > recent); });
        $('reqs').innerHTML = show.length ? '<div class="card rows reqs">' + show.map(row).join('') + '</div>' : '';
        $('reqs').querySelectorAll('[data-act]').forEach(function (b) { b.addEventListener('click', function () { act(b.getAttribute('data-act'), +b.getAttribute('data-id'), rs); }); });
        if (reviewing) { var x = rs.filter(function (y) { return y.id === reviewing; })[0]; if (x && x.status === 'proposed') review(x); else reviewing = null; }
        if (rs.some(function (x) { return open[x.id] && x.status !== 'proposed'; })) poll = setTimeout(refresh, 4000);
      }).catch(function () { poll = setTimeout(refresh, 15000); });
    }
    function row(x) {
      var what = x.kind === 'edit' ? 'Your edit' : x.kind === 'image' ? 'Your picture' + (x.prompt ? ': ' + esc(x.prompt) : '') : '“' + esc(x.prompt) + '”';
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
      pics($('v-preview'));
      $('tool').querySelectorAll('[data-act]').forEach(function (b) { b.addEventListener('click', function () { act(b.getAttribute('data-act'), x.id, [x]); }); });
      $('v-close').addEventListener('click', function () { reviewing = null; closeTool(); });
      function view(prev) { $('v-preview').hidden = !prev; $('v-body').hidden = prev; $('v-prev').setAttribute('aria-pressed', prev); $('v-diff').setAttribute('aria-pressed', !prev); }
      $('v-diff').addEventListener('click', function () { view(false); }); $('v-prev').addEventListener('click', function () { view(true); });
    }
    refreshNow = refresh;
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
  // The newest page of flame charts in the plan (docs/checks/speed/, "flame" in its name): it has its own place in the menu.
  function flamePage() { return state.index.pages.filter(function (q) { return q.path.indexOf('docs/checks/speed/') === 0 && /flame/i.test(q.path); }).sort(function (x, y) { return x.changed_at < y.changed_at ? 1 : -1; })[0] || null; }
  /* Benchmarks. A gate's state is worked out here, from what was measured and what is being built, and not copied from the
     scoreboard's word: that word only changes when a gate passes, so every gate with 80 measurements still read "Not started"
     (Eugenio, 29 Dec 2026). Every number opens to its runs; the brief behind a run is a link. */
  var benchOnly = false;

  /* ---------- gains: what each repair of a round gained, drawn from a ```gains block on a plan page ----------
     Lines:  title: ... / unit: ms / note: ... / source: ...   then one line per repair:
       name | where it was measured | before | after | kept, out or open | a few words (optional)
     Before and after are the same measurement, the same way, once without and once with the repair. */
  function gainsParse(text) {
    var o = { title: '', unit: 'ms', note: '', source: '', rows: [] };
    String(text || '').split('\n').forEach(function (l) {
      var m = /^(title|unit|note|source):\s*(.*)$/i.exec(l.trim()); if (m) { o[m[1].toLowerCase()] = m[2]; return; }
      var p = l.split('|').map(function (x) { return x.trim(); }); if (p.length < 5 || isNaN(parseFloat(p[2])) || isNaN(parseFloat(p[3]))) return;
      var v = p[4].toLowerCase(); o.rows.push({ name: p[0], where: p[1], before: parseFloat(p[2]), after: parseFloat(p[3]), verdict: /kept|in\b/.test(v) ? 'kept' : /out|no/.test(v) ? 'out' : 'open', words: p[5] || '' });
    });
    return o;
  }
  function gainsHtml(text) {
    var g = gainsParse(text); if (!g.rows.length) return '';
    var num = function (x) { var a = Math.abs(x); return (a >= 100 ? x.toFixed(0) : a >= 10 ? x.toFixed(1) : x.toFixed(2)); }, LAB = { kept: ['Kept', 'yes'], out: ['Taken out', ''], open: ['Still open', 'wait'] };
    var kept = g.rows.filter(function (r) { return r.verdict === 'kept'; }), by = {}, order = [];
    kept.forEach(function (r) { if (by[r.where] == null) { by[r.where] = 0; order.push(r.where); } by[r.where] += r.before - r.after; });
    var head = '<p class="gsum"><b>' + kept.length + '</b> kept, <b>' + g.rows.filter(function (r) { return r.verdict === 'out'; }).length + '</b> taken out, <b>' + g.rows.filter(function (r) { return r.verdict === 'open'; }).length + '</b> still open.' +
      (order.length ? ' Kept so far: ' + order.map(function (w) { return '<b>' + (by[w] >= 0 ? '−' : '+') + esc(num(Math.abs(by[w]))) + ' ' + esc(g.unit) + '</b> on ' + esc(w); }).join(', ') + '.' : '') + '</p>';
    var rows = g.rows.slice().sort(function (a, b) { return (b.before - b.after) / (b.before || 1) - (a.before - a.after) / (a.before || 1); }).map(function (r) {
      var d = r.before - r.after, pct = r.before ? 100 * d / r.before : 0, w = r.before ? Math.max(0, Math.min(100, 100 * r.after / r.before)) : 100, L = LAB[r.verdict];
      return '<div class="grow v-' + r.verdict + '"><div class="gtop"><b>' + esc(r.name) + '</b><span class="pill ' + L[1] + '">' + L[0] + '</span></div>' +
        '<div class="gbar" role="img" aria-label="' + esc(num(r.before) + ' to ' + num(r.after) + ' ' + g.unit) + '"><i data-w="' + w.toFixed(2) + '%"></i></div>' +
        '<div class="gnum"><span>' + esc(r.where) + ': ' + esc(num(r.before)) + ' → <b>' + esc(num(r.after)) + ' ' + esc(g.unit) + '</b></span><span class="gd' + (d > 0 ? ' good' : '') + '">' + (Math.abs(d) < 1e-9 ? 'no gain' : (d > 0 ? '−' : '+') + esc(num(Math.abs(d))) + ' ' + esc(g.unit) + ' · ' + esc(Math.abs(pct).toFixed(1)) + ' %') + '</span></div>' +
        (r.words ? '<div class="note gw">' + esc(r.words) + '</div>' : '') + '</div>'; }).join('');
    return '<div class="gains">' + (g.title ? '<div class="gtitle">' + esc(g.title) + '</div>' : '') + head + rows + (g.note ? '<p class="note">' + esc(g.note) + '</p>' : '') + (g.source ? '<p class="note dg-src">Source: ' + esc(g.source) + '</p>' : '') + '</div>';
  }
  function gainsEnhance(root) {
    if (!root) return;
    root.querySelectorAll('pre > code.language-gains').forEach(function (c) { var h = gainsHtml(c.textContent); if (!h) return; var d = document.createElement('div'); d.innerHTML = h; c.parentNode.parentNode.replaceChild(d.firstChild, c.parentNode); });
    root.querySelectorAll('.gbar i[data-w]').forEach(function (i) { i.style.width = i.getAttribute('data-w'); i.removeAttribute('data-w'); });
  }
  var benchGate = '';
  function bench() {
    rail('bench');
    var site = state.index.site || {}, ms = site.measurements || [];
    var gates = (site.gates || []).map(function (g) {
      var mine = ms.filter(function (m) { return m.gate === g.gate; }), groups = {}, order = [];
      mine.forEach(function (m) { var k = m.metric + '|' + (m.machine || ''); if (!groups[k]) { groups[k] = []; order.push(k); } groups[k].push(m); });
      var rows = order.map(function (k) { var r = groups[k], last = r[r.length - 1]; return { k: k, runs: r, last: last, ok: String(last.ok || '').toLowerCase() }; });
      rows.sort(function (a, b) { return (a.ok === 'no' ? 0 : 1) - (b.ok === 'no' ? 0 : 1); });
      var st = String(g.status || '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1'), passed = st.toLowerCase().indexOf('passed') === 0, met = rows.filter(function (r) { return r.ok === 'yes'; }).length, missed = rows.filter(function (r) { return r.ok === 'no'; }).length;
      return { g: g, rows: rows, passed: passed, when: passed ? (/^Passed\s+([^(:]+)/i.exec(st) || [])[1] || '' : '', rest: passed ? st.replace(/^[^:]*:\s*/, '') : '', met: met, missed: missed };
    });
    var allMissed = gates.reduce(function (a, x) { return a + x.missed; }, 0), gd = {}; gateDays().forEach(function (d) { gd[d.gate] = d.path; });
    var statePill = function (x) {
      if (x.passed) return '<span class="pill passed">Passed' + (x.when ? ' ' + esc(x.when.trim()) : '') + '</span>';
      if (x.rows.length && !x.missed) return '<span class="pill doing">Numbers met, your check is open</span>';
      if (x.rows.length) return '<span class="pill doing">In progress · ' + x.met + ' of ' + x.rows.length + ' met</span>';
      return '<span class="pill" data-gs="' + esc(x.g.gate) + '">Not started</span>';
    };
    // The page answers three things in this order: is anything missed, where does each step stand, where does the time go.
    // A passed step folds to one line; the step being worked on is open. On a phone each number is a small card, not a table row.
    var day = function (d) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d || '')); return m ? (+m[3]) + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+m[2] - 1] : String(d || ''); };
    var nPassed = gates.filter(function (x) { return x.passed; }).length, firstOpen = gates.filter(function (x) { return !x.passed; })[0];
    var missedRows = []; gates.forEach(function (x) { x.rows.forEach(function (r) { if (r.ok === 'no') missedRows.push({ x: x, r: r }); }); });
    var h = '<h1>Benchmarks</h1><p class="blead">' + (nPassed ? '<b>' + nPassed + ' of ' + gates.length + '</b> steps have passed their gate. ' : 'No step has passed its gate yet. ') +
      (allMissed ? '<b>' + allMissed + '</b> ' + (allMissed === 1 ? 'number misses its target.' : 'numbers miss their target.') : 'Every number measured meets its target.') + '</p>' +
      // What is missed sits at the top, but it is the builders' to mend, not his: each row says who is on it and how it has moved,
      // it leaves by itself when the number is met, and the card never grows past three rows.
      (missedRows.length && !benchOnly ? '<div class="card bmiss"><div class="k">Missed · nothing for you to do</div>' + missedRows.slice(0, 3).map(function (m) { var l = m.r.last, runs = m.r.runs, first = runs[runs.length - 2] || runs[0], bp = l.brief && pathFor('tasks/alpha/' + l.brief + '-'), a = parseFloat(first.value), b = parseFloat(l.value);
        var trend = runs.length > 1 && !isNaN(a) && !isNaN(b) && a !== b ? (Math.abs(b - parseFloat(String(l.target).replace(/[^0-9.\-]/g, ''))) < Math.abs(a - parseFloat(String(l.target).replace(/[^0-9.\-]/g, ''))) ? 'closer than' : 'no closer than') + ' the run before (' + esc(first.value) + ' ' + esc(first.unit) + ')' : '';
        return '<a href="#bg-' + esc(m.x.g.gate) + '" data-open="' + esc(m.x.g.gate) + '"><b>' + esc(l.metric) + '</b><span class="bv"><strong>' + esc(l.value) + ' ' + esc(l.unit) + '</strong> against ' + esc(l.target) + '</span><span class="note">' + esc(m.x.g.gate) + ' · ' + esc(day(l.date)) + (trend ? ' · ' + trend : '') + (l.brief ? ' · measured when ' + esc(l.brief) + ' went in' : '') + '</span></a>'; }).join('') +
        (missedRows.length > 3 ? '<p class="note bmore">and ' + (missedRows.length - 3) + ' more: press "Missed only" below.</p>' : '') +
        '<p class="note bmore">A missed number is the builders\' to mend. It leaves this card by itself once it is met; a step cannot pass its gate while one is here.</p></div>' : '') +
      '<div class="chips" id="benchf"><a href="#" data-o="0"' + (benchOnly ? '' : ' class="on"') + '>All numbers</a><a href="#" data-o="1"' + (benchOnly ? ' class="on"' : '') + '>Missed only · ' + allMissed + '</a></div>';
    gates.forEach(function (x, gi) {
      var g = x.g, rows = benchOnly ? x.rows.filter(function (r) { return r.ok === 'no'; }) : x.rows;
      if (benchOnly && !rows.length) return;
      var open = benchOnly || x === firstOpen || (benchGate === g.gate), tally = x.rows.length ? x.rows.length + (x.rows.length === 1 ? ' number' : ' numbers') + (x.missed ? ', ' + x.missed + ' missed' : ', all met') : 'nothing measured yet';
      h += '<details class="card gate-card bgate" id="bg-' + esc(g.gate) + '"' + (open ? ' open' : '') + '><summary><span class="bgt"><b>' + esc(g.gate) + '</b> ' + esc(g.step) + '</span><span class="note bgn">' + esc(tally) + '</span>' + statePill(x) + '<i class="bchev">›</i></summary>' +
        (gd[g.gate] ? '<p><a class="btn" href="' + link(gd[g.gate]) + '">Your review of ' + esc(g.gate) + ' is ready: open it</a></p>' : '') +
        (x.rest ? '<p class="note">' + esc(x.rest) + '</p>' : '') +
        '<p class="note">Passes when you: ' + esc(String(g.check || '').replace(/^./, function (c) { return c.toLowerCase(); })) + '</p>' +
        '<p class="blinks"><a href="#/step/' + encodeURIComponent(g.gate) + '">The tasks of this step ›</a></p>' +
        '<details class="parked"><summary>What the gate measures</summary><p>' + esc(g.numbers) + '</p></details>';
      if (!x.rows.length) { h += '</details>'; return; }
      h += '<table class="bt bt2"><thead><tr><th>What</th><th>Latest</th><th>Target</th><th>Met</th><th>History</th></tr></thead><tbody>';
      rows.forEach(function (r, ri) { var last = r.last, id = 'b' + gi + '-' + ri, many = r.runs.length > 1;
        h += '<tr class="brow" data-d="' + id + '"><td class="c-what"><button class="lnk bopen" aria-expanded="false" aria-controls="' + id + '">' + esc(last.metric) + '</button><div class="note">' + esc(last.machine || '') + '</div></td>' +
          '<td class="c-val"><strong>' + esc(last.value) + ' ' + esc(last.unit) + '</strong><div class="note">' + esc(day(last.date)) + '</div></td><td class="c-tgt"><span class="tl">target </span>' + esc(last.target) + '</td>' +
          '<td class="c-met"><span class="pill ' + (r.ok === 'yes' || r.ok === 'no' ? r.ok : '') + '">' + ({ yes: 'Met', no: 'Missed' }[r.ok] || '?') + '</span></td>' +
          (many ? '<td class="note hist c-hist" data-v="' + esc(r.runs.slice(-12).map(function (q) { return q.value; }).join(',')) + '" data-t="' + esc(String(last.target || '').replace(/[^0-9.\-]/g, '')) + '">' + esc(r.runs.slice(-8).map(function (q) { return q.value; }).join(' → ')) + '</td>' : '<td class="note c-hist">one run</td>') + '</tr>' +
          '<tr class="bdet" id="' + id + '" hidden><td colspan="5"><div class="bruns"><p class="note">' + r.runs.length + (r.runs.length === 1 ? ' run' : ' runs') + ', newest first. Target: ' + esc(last.target) + '.</p>' +
          r.runs.slice().reverse().slice(0, 12).map(function (q) { var ok = String(q.ok || '').toLowerCase(), bp = q.brief && pathFor('tasks/alpha/' + q.brief + '-');
            return '<div class="brun"><span class="d">' + esc(q.date) + '</span><b>' + esc(q.value) + ' ' + esc(q.unit) + '</b><span class="pill ' + (ok === 'yes' || ok === 'no' ? ok : '') + '">' + ({ yes: 'Met', no: 'Missed' }[ok] || '?') + '</span>' + (q.brief ? (bp ? '<a href="' + link(bp) + '">' + esc(q.brief) + '</a>' : '<span class="note">' + esc(q.brief) + '</span>') : '') + (q.note ? '<span class="note">' + esc(q.note) + '</span>' : '') + '</div>'; }).join('') +
          (r.runs.length > 12 ? '<p class="note">and ' + (r.runs.length - 12) + ' older runs</p>' : '') + '</div></td></tr>'; });
      h += '</tbody></table></details>';
    });
    // Where the time goes: the flame chart of the newest speed run is part of this page, drawn from its plan page; the pages
    // with the numbers and verdicts behind it are linked under it.
    var speed = state.index.pages.filter(function (q) { return q.path.indexOf('docs/checks/speed/') === 0; }).sort(function (x, y) { return x.changed_at < y.changed_at ? 1 : -1; }), flp = flamePage();
    if (speed.length && !benchOnly) h += '<h2 class="glab" id="time">Where the time goes</h2><p class="note bsub">One picture of the pilot\'s view, split by who spends the time. Tap a block to open it.</p>' + (flp ? '<div class="card" id="benchflame"><p class="note">Reading the chart…</p></div>' : '') + '<div id="benchgains"></div>' +
      (function () { var row = function (q) { return '<a href="' + link(q.path) + '"><span class="bpt">' + esc(q.title) + '</span>' + (q.summary ? '<span class="note bps">' + esc(String(q.summary).replace(/^["“]|["”]$/g, '')) + '</span>' : '') + '<span class="note bpd">' + esc(day(String(q.changed_at).slice(0, 10))) + '</span></a>'; };
        // The list never grows: the four newest are shown, anything older folds away under them.
        return '<h2 class="glab">Read the measurements</h2><div class="card bpages">' + speed.slice(0, 4).map(row).join('') + '</div>' + (speed.length > 4 ? '<details class="parked"><summary>Older measurements: ' + (speed.length - 4) + '</summary><div class="card bpages">' + speed.slice(4).map(row).join('') + '</div></details>' : ''); })();
    $('view').innerHTML = h;
    if (flp && window.Diagrams) rpc('irulan_page', { path: flp.path }).then(function (p) {
      var box = $('benchflame'); if (!box || !p) return; box.textContent = '';
      var blocks = String(p.body || '').match(/```flame\n[\s\S]*?\n```/g) || [];
      if (!blocks.length) { box.hidden = true; return; }
      blocks.forEach(function (b) { var pre = document.createElement('pre'), code = document.createElement('code'); code.className = 'language-flame'; code.textContent = b.replace(/^```flame\n/, '').replace(/\n```$/, ''); pre.appendChild(code); box.appendChild(pre); });
      Diagrams.enhance(box, {});
    }).catch(function () { var box = $('benchflame'); if (box) box.hidden = true; });
    $('view').querySelectorAll('[data-open]').forEach(function (l) { l.addEventListener('click', function (e) { e.preventDefault(); var d = $('bg-' + l.getAttribute('data-open')); if (d) { d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }); });
    $('view').querySelectorAll('details.bgate').forEach(function (d) { d.addEventListener('toggle', function () { if (d.open) benchGate = d.id.slice(3); else if (benchGate === d.id.slice(3)) benchGate = ''; }); });
    // What the repairs gained: every ```gains block on the speed pages, the newest round first, under the chart.
    if ($('benchgains')) Promise.all(speed.slice(0, 8).map(function (q) { return rpc('irulan_page', { path: q.path }).catch(function () { return null; }); })).then(function (ps) {
      var box = $('benchgains'); if (!box) return; var out = '';
      ps.forEach(function (p) { if (!p) return; (String(p.body || '').match(/```gains\n[\s\S]*?\n```/g) || []).forEach(function (b) { var h = gainsHtml(b.replace(/^```gains\n/, '').replace(/\n```$/, '')); if (h) out += '<div class="card">' + h + '<p class="blinks"><a href="' + link(p.path) + '">' + esc(p.title || 'The page') + ' ›</a></p></div>'; }); });
      if (out) { box.innerHTML = '<h2 class="glab">What the repairs gained</h2>' + out; gainsEnhance(box); }
    });
    $('benchf').addEventListener('click', function (e) { var t = e.target.closest('a'); if (!t) return; e.preventDefault(); benchOnly = t.getAttribute('data-o') === '1'; var y = window.scrollY; bench(); window.scrollTo(0, y); });
    $('view').querySelectorAll('tr.brow').forEach(function (tr) { tr.addEventListener('click', function (e) { if (e.target.closest('a')) return; var d = $(tr.getAttribute('data-d')), b = tr.querySelector('.bopen'); d.hidden = !d.hidden; tr.classList.toggle('open', !d.hidden); b.setAttribute('aria-expanded', !d.hidden); }); });
    // A gate with nothing measured may still be under way: Mentat knows whether any of its tasks has begun.
    if ($('view').querySelector('[data-gs]')) sb.schema('work').from('items').select('status,fields').is('archived_at', null).eq('kind', 'task').limit(1000).then(function (r) {
      var on = {}; (r.data || []).forEach(function (t) { var g = (t.fields || {}).gate; if (g && /^(doing|done|waiting|review)$/.test(t.status)) on[g] = (on[g] || 0) + 1; });
      $('view').querySelectorAll('[data-gs]').forEach(function (el) { var n = on[el.getAttribute('data-gs')]; if (n) { el.className = 'pill doing'; el.textContent = 'In progress · being built, nothing measured yet'; } });
    });
    if (window.Diagrams) $('view').querySelectorAll('td.hist').forEach(function (td) { var sp = Diagrams.spark(td.getAttribute('data-v').split(','), parseFloat(td.getAttribute('data-t'))); if (sp) { td.textContent = ''; td.appendChild(sp); td.title = td.getAttribute('data-v').split(',').join(' → '); } });
  }
  /* ---------- More (phones): everything the side menu holds besides Home, Steps and the wiki ---------- */
  function menu() {
    rail('more');
    var by = {}; shelves().forEach(function (x) { by[x.name] = x; });
    var row = function (href, dot, label, n, note) { return '<a href="' + href + '">' + dot + '<b>' + esc(label) + '</b>' + (n != null ? '<span class="note">' + n + '</span>' : '') + (note ? '<span class="s">' + esc(note) + '</span>' : '') + '</a>'; };
    var h = '<h1>More</h1>';
    GROUPS.forEach(function (g) {
      var rows = g[1].filter(function (n) { return by[n] || g[0] === 'The plan'; });
      if (!rows.length) return;
      h += '<h2 class="glab">' + esc(g[0]) + '</h2><div class="card rows mrows">' + rows.map(function (n) { return row('#/shelf/' + encodeURIComponent(n), '<i class="dot' + hue(n) + '"></i>', n, by[n] ? by[n].pages.length : 0, NOTE[n]); }).join('') + '</div>';
    });
    h += '<h2 class="glab">Numbers</h2><div class="card rows mrows">' + row('#/bench', '<i class="dot"></i>', 'Benchmarks', null, 'The gate numbers measured so far.') + row('#/looks', '<i class="dot"></i>', 'Content', null, 'Pictures and sounds that need your eye or ear: Good or Needs work.') + '</div>';
    var u = state.user || '';
    h += '<div class="mwho"><span class="note">Signed in as ' + esc(u) + '</span><button class="btn q" id="out2">Sign out</button></div>';
    $('view').innerHTML = h;
    document.title = 'More · Irulan';
    $('out2').addEventListener('click', function () { sb.auth.signOut().then(function () { location.hash = ''; showGate('You are signed out.'); }); });
  }


  /* ---------- looks: pictures that need your eye (looks.js has the answer logic and its tests) ---------- */
  /* ---------- needs you: each entry says what kind of thing it is and lets him act on it ----------
     The kind is read from Mentat's waiting note. An approval shows its Terminal line to copy (a web page must never be able
     to approve). A question takes Yes, No or a written answer, saved as one line in docs/records/ANSWERS.md through the
     same edit request the Looks buttons use; PLAN reads it there. */
  var ANSWERS = 'docs/records/ANSWERS.md', KORD = { approve: 0, ask: 1, say: 2, look: 3, hands: 4 };
  var KLAB = { approve: 'Approve in Terminal', ask: 'Yes or no', say: 'Say it in a tab', look: 'Look at it', hands: 'By hand' };
  // A note that ends in: Type in BUILD: "the exact words" is something only his own words in that tab can allow
  // (a session's safety check trusts what he types there, never a file). The words are shown ready to copy.
  var SAY = /Type in (BUILD|PLAN):\s*["“]([^"”]{8,600})["”]/i;
  var ASKED = 'docs/records/ASKED.md', needFocus = null, needLater = [], needShown = null, approveLine = '', lineWatch = [], lineKey = '', lineTimer = null;
  function askedItems(body) {
    var open = /\n## Open\n([\s\S]*?)(\n## |$)/.exec(body || ''), out = [];
    if (!open) return out;
    open[1].split('\n').forEach(function (l, n) {
      var m = /^- (hands|question|blocks):\s*\*\*(.+?)\*\*\s*(.*)$/.exec(l); if (!m) return;
      var title = m[2].replace(/:\s*$/, '').trim();
      /* "blocks:" is a hands line that work is waiting on (Eugenio, 28 Dec 2026: a command to free space sat folded under
         "At a machine" and builds would not have run without it). It is shown as an alert at the top of "Needs you".
         A hands line about freeing disk space counts as one even if PLAN forgot the word. */
      var blocks = m[1] === 'blocks' || (m[1] === 'hands' && /\b\d+\s?GB\b/.test(l) && /\b(delete|free|clean|go from|remove)\b/i.test(l));
      out.push({ id: 'asked', asked: m[1] === 'blocks' ? 'hands' : m[1], blocks: blocks, title: title, more: m[3].trim(), status: 'waiting', waiting_on: 'Eugenio: ' + title, fields: {} });
    });
    return out;
  }
  function askText(t) { return String(t.waiting_on || '').replace(/^Eugenio:\s*/, '').replace(/^needs you:\s*/i, ''); }
  function askKind(t) {
    var w = askText(t), m = /Approve shelf (\d+) with approve\.sh/i.exec(w);
    if (m) return { k: 'approve', shelf: m[1] };
    if (t.asked) {
      var st = /in the (BUILD|PLAN) tab/i.exec(w), sw = st && /^["“]([^"”]{8,600})["”]/.exec(t.more || '');
      if (sw) return { k: 'say', tab: st[1].toUpperCase(), words: sw[1].trim() };
      return { k: t.asked === 'hands' ? 'hands' : 'ask' };
    }
    var sy = SAY.exec(w); if (sy) return { k: 'say', tab: sy[1].toUpperCase(), words: sy[2].trim() };
    if (/\b(pictures?|ring|looks?|clips?|drafts? \([a-z]\))\b/i.test(w)) return { k: 'look' };
    if (/\b(laptop|rules window|screen|order the|plug|sitting|password)\b/i.test(w)) return { k: 'hands' };
    return { k: 'ask' };
  }
  function answered() { try { return JSON.parse(localStorage.getItem('irulan.answered') || '{}'); } catch (e) { return {}; } }
  function answerKey(t) { return t.id + '|' + askText(t); }
  /* An answer counts on every device, not only on the one it was given on: the answers page, which the Mac mini republishes within
     a minute, is read as well as this browser's own note. A question is matched by its words as they were shown. */
  var remoteAns = {}, reopened = {}, remoteAt = 0, reconciled = false;
  function qKey(q) { return String(q || '').replace(/\s+/g, ' ').slice(0, 160).toLowerCase().replace(/[^a-z0-9]+/g, ''); }
  function loadAnswers() {
    if (Date.now() - remoteAt < 20000) return Promise.resolve();
    return rpc('irulan_page', { path: 'docs/records/ANSWERS.md' }).then(function (p) {
      var out = {};
      ((p && p.body) || '').split('\n').forEach(function (l) {
        var at = l.lastIndexOf(' (asked: '); if (l.indexOf('- ') !== 0 || at < 0 || !/\)\s*$/.test(l)) return;
        var m = /^- (\S+) (\S+) UTC, [^:]+: .+?: (yes|no|done|not needed|later|now)(?:\. (.*))?$/.exec(l.slice(0, at)); if (!m) return;
        // The last line for a question wins: lines are added at the end, in the order they were given.
        out[qKey(l.slice(at + 9).replace(/\)\s*$/, ''))] = { ans: m[3], note: (m[4] || '').slice(0, 200), at: Date.parse(m[1] + 'T' + m[2] + ':00Z') || 0 };
      });
      remoteAns = out; remoteAt = Date.now();
    }).catch(function () {});
  }
  // What he last said about a line, on any device: the newer of what this device holds and what the answers page holds.
  function lastSaid(t) { var k = answerKey(t), l = answered()[k], r = reopened[k] ? null : remoteAns[qKey(askText(t))]; return l && r ? (r.at > (l.at || 0) + 90000 ? r : l) : l || r || null; }
  // "later" and "now" only move a card between the list and the Later group; they are not answers.
  function ansOf(t) { var a = lastSaid(t); return a && a.ans !== 'later' && a.ans !== 'now' ? a : null; }
  // A card put aside comes back by itself, at a time worked out from the card: the day before its date if it has one (a few hours
  // if the date is that close), the next morning for a decision, three days for a by-hand thing with no date. Every device works
  // out the same time from the same line, so nothing but "later" has to be stored.
  var MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
  function dueOf(t, from) {
    var w = t.asked === 'hands' ? handParts(t).when || '' : '', m = /(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December)/i.exec(w); if (!m) return 0;
    var f = new Date(from), d = new Date(f.getFullYear(), MONTHS.indexOf(m[2].toLowerCase()), +m[1], 23, 59), h = /(\d{1,2})[:.](\d{2})/.exec(w);
    if (h) d.setHours(+h[1], +h[2]);
    if (d.getTime() < from - 30 * 864e5) d.setFullYear(d.getFullYear() + 1);
    return d.getTime();
  }
  function backAt(t, at) {
    var due = dueOf(t, at), morning = function (ms) { var d = new Date(ms); d.setHours(7, 0, 0, 0); return d.getTime(); };
    if (due) { var eve = morning(due - 864e5); return eve > at + 3 * 36e5 ? eve : Math.max(at + 30 * 6e4, Math.min(at + 3 * 36e5, due - 36e5)); }
    return morning(at + (askKind(t).k === 'ask' ? 1 : 3) * 864e5);
  }
  function backWords(ms) { var d = new Date(ms), n = new Date(), days = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(n.getFullYear(), n.getMonth(), n.getDate())) / 864e5);
    return days <= 0 ? 'at ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : days === 1 ? 'tomorrow' : 'on ' + d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }); }
  function putOf(t) { var a = lastSaid(t); if (!a || (a.ans !== 'later' && a.ans !== 'now')) return null; return a.ans === 'later' && a.at && Date.now() >= backAt(t, a.at) ? null : a.ans; }
  /* What a decision needs, in four fixed lines. PLAN writes them in the brief's "For Eugenio" section, each starting with its label:
     Now: ... / What changes: ... / What it means for you: ... / PLAN recommends: ...  They are shown here, so the brief need not be opened. */
  var DLAB = [['now', 'Now', /^now$/i], ['change', 'What changes', /^what (changes|would change)$/i], ['means', 'What it means for you', /^(what it means( for you)?|implications?)$/i], ['advice', 'PLAN recommends', /^(plan recommends|recommended|recommendation)$/i]];
  function decisionOf(body) {
    var m = /(^|\n)## For Eugenio[^\n]*\n([\s\S]*?)(\n## |$)/i.exec(body || ''), out = {}, n = 0;
    if (!m) return null;
    m[2].split('\n').forEach(function (l) {
      var x = /^[\s>*-]*\**\s*([A-Za-z ]{3,26}?)\s*\**\s*:\s*\**\s*(.+)$/.exec(l); if (!x) return;
      DLAB.forEach(function (d) { if (!out[d[0]] && d[2].test(x[1].trim())) { out[d[0]] = x[2].replace(/\*\*/g, '').trim(); n++; } });
    });
    return n >= 2 ? out : null;
  }
  function decisionIn(text) {
    var re = /(Now|What changes|What it means for you|PLAN recommends):\s*/g, hits = [], m, out = {}, key = { 'now': 'now', 'what changes': 'change', 'what it means for you': 'means', 'plan recommends': 'advice' };
    while ((m = re.exec(text || ''))) hits.push({ k: key[m[1].toLowerCase()], at: m.index, end: re.lastIndex });
    hits.forEach(function (h, i) { if (!out[h.k]) out[h.k] = text.slice(h.end, i + 1 < hits.length ? hits[i + 1].at : text.length).replace(/\*\*/g, '').trim(); });
    return hits.length >= 2 ? out : null;
  }
  /* PLAN's advice in two parts: the verdict, short enough for the pill ("yes"), and the reasons, as ordinary text under it.
     Before 29 Dec 2026 the whole paragraph went into the pill and came out as one rounded blob. Links lose their brackets. */
  function advParts(a) {
    a = String(a || '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\s*\((PLAN|BUILD|BUILD and PLAN)[^)]*\)\s*$/i, '').trim();
    var m = /^(.{1,60}?)(?:[.:;]\s+|,\s+(?=because|but|if|as\b)|$)([\s\S]*)$/.exec(a) || ['', a.slice(0, 60), a.slice(60)];
    return { verdict: m[1].replace(/[.\s]+$/, ''), why: (m[2] || '').trim() };
  }
  function advHtml(a, id, hidden) {
    var p = advParts(a);
    return '<p class="nadv"' + (id ? ' id="' + id + '"' : '') + (hidden || !p.verdict ? ' hidden' : '') + '>PLAN recommends: <b>' + esc(p.verdict) + '</b></p><p class="nwhy"' + (id ? ' id="' + id + 'w"' : '') + (p.why ? '' : ' hidden') + '>' + esc(p.why) + '</p>';
  }
  function decHtml(d) { return '<dl>' + DLAB.slice(0, 3).map(function (x) { return d[x[0]] ? '<dt>' + x[1] + '</dt><dd>' + esc(d[x[0]]) + '</dd>' : ''; }).join('') + '</dl>'; }
  var decCache = {};
  function decisions(mine, here) {
    function put(i, d) { var el = $('nd-' + i), l = $('nl-' + i), ad = $('na-' + i); if (!el) return; el.innerHTML = decHtml(d); if (l) l.hidden = true; if (ad && ad.hidden && d.advice) { var ap = advParts(d.advice), aw = $('na-' + i + 'w'); ad.querySelector('b').textContent = ap.verdict; ad.hidden = false; if (aw && ap.why) { aw.textContent = ap.why; aw.hidden = false; } } }
    mine.forEach(function (t, i) {
      var id = briefId(t), b = id && pathFor('tasks/alpha/' + id + '-'), k = askKind(t).k;
      if (decisionIn(t.more) || k === 'look') return;
      if (here) { var dh = decisionOf(here.body); if (dh) put(i, dh); return; }
      if (!b) return;
      (decCache[b] = decCache[b] || rpc('irulan_page', { path: b })).then(function (p) { var d = p && decisionOf(p.body); if (d) put(i, d); }).catch(function () {});
    });
  }
  /* One card for everything that needs him, whatever it came from, always in the same order:
     what kind and which task / the question / PLAN's advice / the gist in a few lines / More (the full text and the links) / the action.
     A yes or no should take ten seconds; reading More is optional. */
  function shortOf(t) {
    var raw = String(t.more || '').replace(/\*\*/g, ''), four = decisionIn(raw);
    var adv = four && four.advice ? four.advice : ((/PLAN recommends:?\s+([^.]{1,60})\./i.exec(raw) || [])[1] || '');
    var pg = (/Page:\s*`([^`]+)`/.exec(raw) || [])[1] || '';
    var clean = raw.replace(/PLAN recommends:?\s+[^.]{1,60}\.\s*/i, '').replace(/Page:\s*`[^`]+`\.?\s*/, '').replace(/\s*\((PLAN|BUILD|BUILD and PLAN|his choice)[^)]*\)\s*$/i, '').trim();
    var sents; try { sents = clean.split(new RegExp('(?<=[.!?])\\s+(?=[A-Z"“(])')); } catch (e) { sents = [clean]; }
    var lead = '', n = 0; while (n < sents.length && n < 2 && (lead + ' ' + sents[n]).length <= 240) lead += (lead ? ' ' : '') + sents[n++];
    if (!lead && sents.length && sents[0]) { lead = sents[0].length > 240 ? sents[0].slice(0, 220).replace(/\s\S*$/, '') + '…' : sents[0]; n = sents[0].length > 240 ? 0 : 1; }
    return { four: four, adv: adv.replace(/[.\s]+$/, ''), page: pg, lead: lead, rest: sents.slice(n).join(' ').trim() };
  }
  /* What only his hands can do, as a card he can act on without opening anything (Eugenio, 29 Dec 2026: "one phrase that I
     understand and a command that I run, or instructions, without me opening a full page"). Read out of PLAN's line in ASKED.md:
     where it is done, by when, why in one sentence, then the thing itself ready to use: commands and sentences with a Copy
     button, numbered steps as a short list, and what right looks like. The whole text stays one press away. */
  var DAYS = 'Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday';
  function handParts(t) {
    var title = String(t.title || ''), more = String(t.more || ''), all = title + ' ' + more, when = '';
    var d = new RegExp('^((?:' + DAYS + ')\\s+\\d{1,2}\\s+[A-Z][a-z]+)(?:,?\\s*(?:by\\s+)?(\\d{1,2}[:.]\\d\\d)(?:\\s*Italian time)?)?\\s*:\\s*').exec(title);
    if (d) { when = d[1].replace(new RegExp('^(' + DAYS + ')'), function (x) { return x.slice(0, 3); }) + (d[2] ? ', by ' + d[2] : ''); title = title.slice(d[0].length); }
    else { var by = /\bby (\d{1,2} (?:January|February|March|April|May|June|July|August|September|October|November|December))\b/.exec(all); if (by) when = 'by ' + by[1]; }
    title = title.replace(/^./, function (c) { return c.toUpperCase(); }).replace(/[:.]\s*$/, '');
    var tab = (/in the (BUILD|PLAN) tab|(?:type|write)[^.]{0,70} in (PLAN|BUILD)\b|to (PLAN|BUILD)\b/i.exec(all) || []), tabName = (tab[1] || tab[2] || tab[3] || '').toUpperCase();
    var where = /\bTerminal\b/.test(all) ? 'Terminal on the Mac mini' : /\blaptop\b/i.test(all) ? 'At the laptop' : tabName ? (tabName === 'BUILD' ? 'Build tab' : 'Plan tab') : /\b(order|buy)\b/i.test(title) ? 'To buy' : 'By hand';
    // What he types, in the order the text gives it: a command (in backticks) or a sentence for a tab (in quotes after write, type, say).
    var acts = [], m, re = /`([^`]{4,300})`/g; while ((m = re.exec(more))) if (/[ \/\\]/.test(m[1]) && !/\.(md|txt|png|jpg)$/i.test(m[1])) acts.push({ at: m.index, k: 'cmd', v: m[1] });
    var rs = /(?:write|type|say|tell (?:BUILD|PLAN))[^"“.]{0,40}["“]([^"”]{2,300})["”]/gi; while ((m = rs.exec(more))) acts.push({ at: m.index, k: 'say', v: m[1].trim() });
    if (!acts.some(function (a) { return a.k === 'say'; })) { var q0 = /^[^"“]{0,60}["“]([^"”]{8,600})["”]/.exec(more); if (q0 && tabName) acts.push({ at: q0.index, k: 'say', v: q0[1].trim() }); }
    acts.sort(function (a, b) { return a.at - b.at; }); acts = acts.slice(0, 4);
    var steps = [], st = /\*\*(\d+)\.\*\*\s*([\s\S]*?)(?=\*\*\d+\.\*\*|\*\*[A-Z][^*]{2,40}:?\*\*|$)/g; while ((m = st.exec(more))) steps.push(m[2].replace(/`/g, '').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim());
    var plain = function (x) { return String(x || '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\*\*/g, '').replace(/`/g, '').replace(/\s*\((PLAN|BUILD|BUILD and PLAN|his choice)[^)]*\)\s*$/i, '').replace(/\s+/g, ' ').trim(); };
    var right = (/\b(?:Right|Right when|It should)\b:\s*([^.]+\.)/.exec(plain(more)) || [])[1] || '';
    var body = plain(more.replace(/\*\*\d+\.\*\*[\s\S]*$/, '')), why = (/^(.{20,220}?[.!?])(?:\s|$)/.exec(body.replace(/^["“][^"”]*["”]\s*/, '').replace(/^\(([^)]*)\):?\s*/, '$1. ').replace(/^./, function (c) { return c.toUpperCase(); })) || [])[1] || '';
    var lk = /\[([^\]]+)\]\(([^)#]+)(?:#[^)]*)?\)/.exec(more), page = lk ? pathFor(resolve('docs/records/ASKED.md', lk[2])) : null;
    if (steps.length) acts = [];   // numbered steps carry their own commands, in their place
    return { title: title, when: when, where: where, tab: tabName, acts: acts, steps: steps, right: right, why: why, page: page, pageName: lk ? lk[1] : '', full: plain(more), calm: /\bno hurry\b|when you are home|\bany day\b|not urgent|can wait/i.test(all) };
  }
  var laterOpen = false;
  function handCard(t, i, off) {
    var p = handParts(t), cp = function (txt, id, note) { return '<div class="ncmd"><code id="' + id + '">' + esc(txt) + '</code><button class="btn q" data-copy="' + id + '">Copy</button></div>' + (note ? '<p class="note hnote">' + esc(note) + '</p>' : ''); };
    var act = p.acts.map(function (a, k) { return cp(a.v, 'hc-' + i + '-' + k, a.k === 'say' ? (p.tab ? 'Paste it in the ' + (p.tab === 'BUILD' ? 'Build' : 'Plan') + ' tab.' : 'Type it.') : (p.where === 'At the laptop' ? 'On the laptop.' : 'In a plain Terminal on the Mac mini.')); }).join('');
    var steps = p.steps.length ? '<ol class="hsteps">' + p.steps.slice(0, 4).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol>' + (p.steps.length > 4 ? '<details class="hmore"><summary>' + (p.steps.length - 4) + ' more steps</summary><ol class="hsteps" start="5">' + p.steps.slice(4).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol></details>' : '') : '';
        return '<div class="ncard k-hands hcard"><div class="nctx"><span class="nk">' + esc(p.where) + '</span>' + (p.when ? '<span class="hwhen">' + esc(p.when) + '</span>' : '') + '</div>' +
      '<p class="nq">' + esc(p.title) + '</p>' + (p.why ? '<p class="nlead">' + esc(p.why) + '</p>' : '') + act + steps +
      (p.right ? '<p class="note hnote"><b>Right when:</b> ' + esc(p.right) + '</p>' : '') +
      // He closes a card himself: done, or not needed. Either is an answer sent to PLAN like any other, so PLAN takes the line
      // out of the list; the card is not merely hidden on this screen.
      '<div class="nact hact"><button class="btn" data-ans="done" data-i="' + i + '">Done</button><button class="btn q" data-ans="not needed" data-i="' + i + '">Not needed</button>' + (off ? '<span class="sp"></span>' + off : '') + '</div>' +
      '<details class="hmore"><summary>The whole text</summary><p>' + esc(p.full) + '</p>' + (p.page ? '<p><a href="' + link(p.page) + '">' + esc(p.pageName || 'Open the page') + '</a></p>' : '') + '</details></div>';
  }
  function needRow(t, i, inTask, last, off) {
    var id = briefId(t), b = id && pathFor('tasks/alpha/' + id + '-'), k = askKind(t), s = shortOf(t), act = '';
    if (!s.four && t.dec) { s.four = t.dec; if (!s.adv && t.dec.advice) s.adv = t.dec.advice.replace(/[.\s]+$/, ''); }
    var q = t.asked ? t.title : askText(t).replace(/^by hand:\s*/i, ''); if (k.k === 'say' && !t.asked) q = q.replace(SAY, '').replace(/\s+$/, '');
    var name = t.asked ? '' : (t.title || '').replace(new RegExp('^' + id + '\\s+'), '').replace(new RegExp('^' + id + '\\s+—\\s+'), '');
    if (k.k === 'approve') {
      act = '<div class="ncmd"><code id="nc-' + i + '">cd ~/p4/eugenio-edit &amp;&amp; ~/Git/Ix/tools/station/p4/approve.sh ' + esc(k.shelf) + ' ' + esc(id) + '</code><button class="btn q" data-copy="nc-' + i + '">Copy</button></div>' +
        '<span class="s">In a plain Terminal on the Mac mini, with your Perforce password.</span>';
    } else if (k.k === 'say') {
      act = '<div class="ncmd"><code id="nc-' + i + '">' + esc(k.words) + '</code><button class="btn q" data-copy="nc-' + i + '">Copy</button></div>' +
        '<span class="s">If you agree, send these words to ' + esc(k.tab) + ' from the Claude app. A button here cannot: that tab only trusts what you type there.</span>';
    } else if (k.k === 'look') {
      act = '<div class="nact"><a class="btn" href="#/looks">Open Content</a></div>';
    } else if (k.k === 'hands') {
      var wp = pathFor('docs/WAITING.md');
      act = '<div class="nact">' + (wp ? '<a class="btn q" href="' + link(wp) + '">The steps</a>' : '') + '</div><span class="s">Only you can do this, at the machine. Nothing to answer here.</span>';
    } else {
      var a = ansOf(t);
      act = a ? '<p class="ndone">You answered: <b>' + esc(a.ans) + '</b>' + (a.note ? ', “' + esc(a.note) + '”' : '') + '. <button class="lnk" data-again="' + i + '">Change</button></p>'
        : '<div class="nwrite" id="nw-' + i + '"><textarea id="nt-' + i + '" rows="1" placeholder="Note (needed for a no)" aria-label="A note to go with your answer"></textarea></div>' +
          '<div class="nact"><button class="btn" data-ans="yes" data-i="' + i + '">Yes</button><button class="btn q" data-ans="no" data-i="' + i + '">No</button>' + (off ? '<span class="sp"></span>' + off : '') + '</div>';
      if (off && !a) off = '';
    }
    var pp = s.page && pathFor(s.page), links = (b && !inTask ? '<a href="' + link(b) + '">Open the task ' + esc(id) + '</a>' : '') + (pp ? '<a href="' + link(pp) + '">Open the page</a>' : '');
    return '<div class="ncard k-' + k.k + '"><div class="nctx"><span class="nk">' + KLAB[k.k] + '</span>' + (id && !inTask ? '<span class="nt"><b>' + esc(id) + '</b> ' + esc(name) + '</span>' : '') + '</div>' +
      '<p class="nq">' + esc(q) + '</p>' +
      advHtml(s.adv, 'na-' + i, !s.adv) +
      '<div class="ndec" id="nd-' + i + '">' + (s.four ? decHtml(s.four) : '') + '</div>' +
      (!s.four && s.lead && !(k.k === 'say' && /^["“]/.test(s.lead)) ? '<p class="nlead" id="nl-' + i + '">' + esc(s.lead) + '</p>' : '') +
      (s.rest || links ? '<details class="nmore"><summary>More</summary>' + (s.rest ? '<p>' + esc(s.rest) + '</p>' : '') + (links ? '<p class="nlinks">' + links + '</p>' : '') + '</details>' : '') +
      act + (off ? '<div class="nact noff">' + off + '</div>' : '') + '<p class="nmsg" id="nm-' + i + '" role="status"></p></div>';
  }
  function answerLine(t, ans, note, now) {
    var u = (state.user || '').split('@')[0], who = u ? u.charAt(0).toUpperCase() + u.slice(1) : 'Eugenio';
    var n = String(note || '').replace(/\s+/g, ' ').replace(/^[#>\-*\s]+/, '').trim().slice(0, 800), q = askText(t).replace(/\s+/g, ' ').slice(0, 160);
    return '- ' + Looks.stamp(now) + ', ' + who.replace(/[^\w .-]/g, '') + ': ' + (t.asked ? 'question' : briefId(t) || 'task ' + t.id) + ': ' + ans + (n ? '. ' + n : '') + ' (asked: ' + q + ')';
  }
  /* One answer is one line added to the answers page. Two answers sent close together used to collide: the second was built on a copy
     that did not hold the first yet, and the Mac mini refused it. So: wait while an earlier save is still on its way, and if this one is
     refused all the same, send it again on the fresh page (three tries). An answer is never dropped silently. */
  function sendAnswer(line, tries) {
    var busy = function (x) { return x.path === ANSWERS && /^(waiting|working)$/.test(x.status); };
    return rpc('irulan_requests', { path: ANSWERS, lim: 5 }).then(function (rq) {
      if ((rq || []).some(busy) && tries < 12) return new Promise(function (ok) { setTimeout(ok, 5000); }).then(function () { return sendAnswer(line, tries + 1); });
      return rpc('irulan_page', { path: ANSWERS }).then(function (p) {
        if (!p) throw new Error('The answers page is not online yet. Type this answer in the PLAN tab.');
        if (p.body.indexOf(line) >= 0) return null;
        var body = p.body.replace(/^\(none yet\)[ \t]*\n?/m, '').replace(/\s*$/, '') + '\n' + line + '\n', sent = Date.now();
        return rpc('irulan_request', { kind: 'edit', path: ANSWERS, base_changed_at: p.changed_at, body: body }).then(function () {
          var look = function (n) { setTimeout(function () {
            rpc('irulan_requests', { path: ANSWERS, lim: 5 }).then(function (l) {
              var mineReq = (l || []).filter(function (x) { return new Date(x.created_at).getTime() >= sent - 5000; }).pop();
              if (mineReq && mineReq.status === 'refused') { if (n < 3) sendAnswer(line, 12).catch(function () {}); }
              else if (mineReq && busy(mineReq) && n < 6) look(n + 1);
            }).catch(function () {});
          }, 20000); };
          look(0);
        });
      });
    });
  }
  var answerQueue = Promise.resolve(), sendState = { pending: 0, sent: 0, failed: '' }, needsRedraw = null;
  /* The outbox. An answer is written here before anything is sent, and taken out only when the server has taken it. If the
     phone closes the page or loses the network in between, the answer is still here and goes out the next time the page is
     open. Before this (27 Dec 2026), an answer tapped just before the page closed was shown as given and never sent. */
  function outbox() { try { return JSON.parse(localStorage.getItem('irulan.outbox') || '[]') || []; } catch (e) { return []; } }
  function outboxSet(a) { try { localStorage.setItem('irulan.outbox', JSON.stringify(a)); } catch (e) {} }
  var flushing = false;
  function flushOutbox() {
    if (flushing) return; var box = outbox(); sendState.pending = box.length; showSend(); if (!box.length) return;
    flushing = true;
    var it = box[0];
    sendAnswer(it.line, 0).then(function () {
      outboxSet(outbox().filter(function (x) { return x.line !== it.line; })); sendState.sent++; sendState.failed = ''; remoteAt = 0;
      flushing = false; flushOutbox();
    }, function (e) {
      flushing = false; sendState.failed = 'Not sent yet (' + ((e && e.message) || 'no connection') + '). Your answer is kept and is tried again by itself.'; showSend();
      setTimeout(flushOutbox, 30000);
    });
  }
  window.addEventListener('online', flushOutbox);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) flushOutbox(); });
  function showSend() {
    var el = $('nsend'); if (!el) return;
    el.className = 'nsend' + (sendState.failed ? ' bad' : sendState.pending ? ' busy' : '');
    el.textContent = sendState.failed || (sendState.pending ? (sendState.pending === 1 ? 'Sending your answer…' : 'Sending ' + sendState.pending + ' answers…') : sendState.sent ? (sendState.sent === 1 ? 'Your answer is sent.' : 'Your ' + sendState.sent + ' answers are sent.') : '');
  }
  function needsInit(el, mine, after) {
    function msg(i, t) { var m = $('nm-' + i); if (m) m.textContent = t || ''; }
    function send(i, ans, note) {
      // The tap counts at once: the card leaves and the next one comes. The answer goes into the outbox first and is sent from there.
      var t = mine[i], key = answerKey(t), line = answerLine(t, ans, note, new Date()); delete reopened[key];
      try { var a = answered(); a[key] = { ans: ans, note: String(note || '').slice(0, 200), at: Date.now() }; localStorage.setItem('irulan.answered', JSON.stringify(a)); } catch (e) {}
      outboxSet(outbox().concat([{ key: key, line: line, at: Date.now() }]));
      flushOutbox();
      if (after) after(); else if (refreshNow) refreshNow();
      showSend();
    }
    // The button he chose is the filled one: Yes until he presses No or Write, and Yes again after Cancel.
    function chose(i, which) {
      var y = el.querySelector('[data-ans="yes"][data-i="' + i + '"]'), n = el.querySelector('[data-ans="no"][data-i="' + i + '"]'), w = el.querySelector('[data-write="' + i + '"]');
      [[y, 'yes'], [n, 'no'], [w, 'write']].forEach(function (x) { if (x[0]) { x[0].classList.toggle('q', x[1] !== which); x[0].setAttribute('aria-pressed', x[1] === which && which !== 'yes' ? 'true' : 'false'); } });
      var sd = el.querySelector('[data-send="' + i + '"]'); if (sd) sd.textContent = which === 'no' ? 'Send no' : 'Send answer';
    }
    // The answer box starts as one line and grows with what is typed.
    el.querySelectorAll('.nwrite textarea').forEach(function (ta) { ta.addEventListener('input', function () { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight + 2, Math.round(window.innerHeight * 0.4)) + 'px'; }); });
    el.querySelectorAll('[data-copy]').forEach(function (b) { b.addEventListener('click', function () {
      var c = $(b.getAttribute('data-copy')), txt = c ? c.textContent : '';
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(function () { b.textContent = 'Copied'; setTimeout(function () { b.textContent = 'Copy'; }, 1500); }, function () { b.textContent = 'Select and copy'; });
      else b.textContent = 'Select and copy';
    }); });
    // Yes or No, each with the note beside it. Yes alone is one tap; a no says why.
    el.querySelectorAll('[data-ans]').forEach(function (b) { b.addEventListener('click', function () {
      var i = +b.getAttribute('data-i'), ans = b.getAttribute('data-ans'), ta = $('nt-' + i), v = ta ? ta.value.trim() : '';
      if (ans === 'no' && !v) { msg(i, 'Say why in the note, then press No again.'); if (ta) ta.focus(); return; }
      if (ans === 'later' || ans === 'now') { needFocus = ans === 'now' ? answerKey(mine[i]) : null; return send(i, ans, ''); }
      // The answered card fades out; the next one fades in with a small rise, so it reads as a new card.
      var card = b.closest('.ncard'), calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      el.querySelectorAll('[data-i="' + i + '"]').forEach(function (x) { x.disabled = true; });
      if (card && !calm) { card.classList.add('nout'); setTimeout(function () { send(i, ans, v); }, 210); }
      else send(i, ans, v);
    }); });
    el.querySelectorAll('[data-write]').forEach(function (b) { b.addEventListener('click', function () { var i = +b.getAttribute('data-write'); chose(i, 'write'); $('nw-' + i).hidden = false; $('nw-' + i).removeAttribute('data-no'); $('nt-' + i).focus(); msg(i, ''); }); });
    el.querySelectorAll('[data-cancel]').forEach(function (b) { b.addEventListener('click', function () { var i = +b.getAttribute('data-cancel'); chose(i, 'yes'); $('nw-' + i).hidden = true; msg(i, ''); }); });
    el.querySelectorAll('[data-send]').forEach(function (b) { b.addEventListener('click', function () { var i = +b.getAttribute('data-send'), v = $('nt-' + i).value.trim(), no = $('nw-' + i).hasAttribute('data-no'); if (!v) return msg(i, no ? 'Say why first.' : 'Write your answer first.'); send(i, no ? 'no' : 'answer', v); }); });
    el.querySelectorAll('[data-again]').forEach(function (b) { b.addEventListener('click', function () { var t = mine[+b.getAttribute('data-again')]; reopened[answerKey(t)] = 1; try { var a = answered(); delete a[answerKey(t)]; localStorage.setItem('irulan.answered', JSON.stringify(a)); } catch (e) {} if (after) after(); else if (refreshNow) refreshNow(); }); });
  }

  /* ---------- machines: what each workspace is doing ----------
     Read from Mentat: a task being built, reviewed or waiting carries fields.workspace (set by BUILD when it takes a workspace, cleared when it lets go). */
  var WORKSPACES = [['agent-hub', 'Builder 1', 'Mac mini'], ['agent-hub-2', 'Builder 2', 'Mac mini'], ['agent-hub-3', 'Look lane', 'Mac mini'], ['laptop', 'Laptop', 'Windows and Linux runs']];
  // How long a task has held its place: Mentat's fields.place_since (UTC), written at each grab. Empty until the first grab with the new command.
  function sinceText(iso, now) {
    if (!iso) return null; var d = new Date(iso); if (isNaN(d)) return null;
    var min = Math.floor(((now || Date.now()) - d.getTime()) / 60000); if (min < 0) return null;
    var h = Math.floor(min / 60), txt = min < 1 ? 'just now' : h < 1 ? 'for ' + min + ' min' : h < 48 ? 'for ' + h + ' h' + (min % 60 && h < 12 ? ' ' + (min % 60) + ' min' : '') : 'for ' + Math.floor(h / 24) + ' days';
    return { text: 'since ' + when(iso) + ', ' + txt, old: h >= 12 };
  }
  function machines(el, all) {
    if (!el) return;
    var on = {}; (all || []).forEach(function (t) { var w = (t.fields || {}).workspace; if (w && t.status !== 'done' && t.status !== 'dropped') (on[w] = on[w] || []).push(t); });
    var rows = WORKSPACES.map(function (w) {
      var ts = on[w[0]] || [], t = ts.filter(function (x) { return x.status === 'doing'; })[0] || ts[0];
      var st = !t ? ['Free', 'todo'] : t.status === 'doing' ? ['Working', 'doing'] : t.status === 'waiting' ? ['Waiting', 'waiting'] : ['Holding', 'todo'];
      var id = t ? briefId(t) : '', what = t ? '<b>' + esc(id) + '</b> ' + esc((t.title || '').replace(new RegExp('^' + id + '\\s+'), '')) + areaTag(t) + (t.status === 'waiting' && t.waiting_on ? '<span class="s">' + esc(t.waiting_on) + '</span>' : '') : '<span class="s">Nothing in it</span>';
      var sn = t ? sinceText((t.fields || {}).place_since) : null;
      if (sn) what += '<span class="s' + (sn.old ? ' mold' : '') + '">' + esc(sn.text) + (sn.old ? ': an old mark, check it' : '') + '</span>';
      var also = ts.filter(function (x) { return x !== t; }).map(briefId).filter(Boolean);
      if (also.length) what += '<span class="s mold">Also marked here: ' + esc(also.join(', ')) + '</span>';
      return '<div class="mrow"><span class="mname"><b>' + w[1] + '</b><span class="s">' + esc(w[0]) + ' · ' + w[2] + '</span></span><span class="mwhat">' + what + '</span><span class="tagl ' + st[1] + '">' + st[0] + '</span></div>';
    }).join('');
    el.innerHTML = '<div class="bar flush"><h2>Machines</h2></div><div class="mlist">' + rows + '</div>';
  }
  /* Built, not in yet: work that is finished by a builder and has let its machine go, but has not gone into the product.
     It is no machine's business, so it has its own card, grouped by what each one still waits for, in plain words. */
  function built(el, all) {
    if (!el) return;
    var ts = (all || []).filter(function (t) { return t.status === 'doing' && !(t.fields || {}).workspace && /^A\d/.test(briefId(t)); }).sort(function (a, b) { return idNum(briefId(a)) - idNum(briefId(b)); });
    if (!ts.length) { el.hidden = true; return; }
    el.hidden = false;
    el.innerHTML = '<details class="builtd"><summary><b>Built, not in the product yet: ' + ts.length + '</b><span class="note">what each still waits for</span></summary>' +
      '<p class="note">Finished by a builder and off its machine. Nothing here is lost or holding a machine.</p><div id="builtg"><p class="note">Reading the tasks…</p></div></details>';
    var row = function (t) { var id = briefId(t), b = pathFor('tasks/alpha/' + id + '-'); return '<a href="' + (b ? link(b) : '#/') + '"><i class="dot"></i><b>' + esc(id) + '</b><span class="s">' + esc((t.title || '').replace(new RegExp('^' + id + '\\s+'), '').replace(new RegExp('^' + id + '\\s+—\\s+'), '')) + '</span></a>'; };
    // What each one waits for is read from its brief as it stands now (bar: and guard: in the front matter), not from the note
    // written when it was started, which goes stale.
    var done = false;
    el.querySelector('.builtd').addEventListener('toggle', function () {
      if (!this.open || done) return; done = true;
      Promise.all(ts.map(function (t) {
        var b = pathFor('tasks/alpha/' + briefId(t) + '-'); if (!b) return { t: t, g: 'check' };
        return (decCache[b] = decCache[b] || rpc('irulan_page', { path: b })).then(function (p) {
          var fm = (/^---\n([\s\S]*?)\n---/.exec((p && p.body) || '') || ['', ''])[1], bar = (/^bar:[ \t]*(\S+)/m.exec(fm) || [])[1] || '', guard = /^guard:[ \t]*yes/m.test(fm);
          return { t: t, g: bar && bar !== 'approved' ? 'yes' : guard ? 'pass' : 'auto' };
        }).catch(function () { return { t: t, g: 'check' }; });
      })).then(function (rs) {
        var G = [['yes', 'Wait for your yes on what counts as done, and it is not in your list', 'PLAN has to ask you these.'], ['pass', 'Will need your password later, nothing to do yet', 'They change a guard, so approve.sh lands them. Their checks are not through yet. When one is ready it appears as an approval line at the top of "Needs you", with the command to copy. Until then there is nothing for you to run.'], ['auto', 'Done and waiting their turn to go in', 'Built and tested, most of them reviewed. They go in one after another, each after the one it stands on, with no step of yours. The front of the line usually waits for an approval line.'], ['check', 'Could not be read', '']];
        var box = $('builtg'); if (!box) return;
        box.innerHTML = G.map(function (g) { var l = rs.filter(function (r) { return r.g === g[0]; }).map(function (r) { return r.t; }); return l.length ? '<details class="parked"' + (g[0] === 'yes' ? ' open' : '') + '><summary>' + g[1] + ': ' + l.length + '</summary>' + (g[2] ? '<p class="note">' + g[2] + '</p>' : '') + '<div class="card rows mrows">' + l.map(row).join('') + '</div></details>' : ''; }).join('');
      });
    });
  }

  var refreshNow = null, lookCache = {};
  var LOOKSTATE = { waiting: ['doing', 'Waiting for you'], good: ['yes', 'Good'], base: ['yes', 'New base, more to do'], 'needs-work': ['no', 'Needs work'] };
  function lookList() { return state.index.pages.filter(function (p) { return Looks.isLook(p.path); }); }
  // Cached per page version: a republished page has a new changed_at, so it is read again.
  /* Look answers go through an outbox, like the answers in "Needs you" (28 Dec 2026). The tap writes the answer here and shows
     it as given everywhere on this device. It leaves the outbox only when the page on the server carries its line. Until then it
     is sent, checked and, if it did not arrive, sent again, also after the page was left, closed or the network dropped.
     Before this, leaving the look within a second of the tap dropped the answer from the screen: the look came back as
     "Waiting for you" and stayed so until a reload, although the answer was on its way. */
  function lookBox() { try { return JSON.parse(localStorage.getItem('irulan.lookOutbox') || '[]') || []; } catch (e) { return []; } }
  function lookBoxSet(a) { try { localStorage.setItem('irulan.lookOutbox', JSON.stringify(a)); } catch (e) {} }
  function lookMine(path) { var b = lookBox().filter(function (x) { return x.path === path; }); return b.length ? b[b.length - 1] : null; }
  function lookTell(it, kind, text) { try { document.dispatchEvent(new CustomEvent('irulan-look', { detail: { path: it.path, at: it.at, kind: kind, text: text || '' } })); } catch (e) {} }
  var lookFlushing = false, lookTimer = 0, lookLost = [];
  function flushLooks() {
    clearTimeout(lookTimer);
    if (lookFlushing) return; var box = lookBox(); if (!box.length) return;
    lookFlushing = true;
    var it = box[0], line = Looks.lineFor(it.verdict, it.note, it.who, new Date(it.at));
    var same = function (x) { return x.path === it.path && x.at === it.at; };
    var again = function (ms) { lookFlushing = false; lookTimer = setTimeout(flushLooks, ms); };
    var out = function () { lookBoxSet(lookBox().filter(function (x) { return !same(x); })); lookFlushing = false; };
    var flying = it.sentAt ? rpc('irulan_requests', { path: it.path, lim: 6 }).then(function (rs) { return (rs || []).some(function (x) { return /waiting|working|proposed|accepted/.test(x.status); }); }) : Promise.resolve(false);
    flying.then(function (busy) {
      return rpc('irulan_page', { path: it.path }).then(function (f) {
        if (!f) { out(); return flushLooks(); }
        if (f.body.indexOf(line) >= 0) {
          // It is on the page. From here the page is the truth: read the list of pages again, forget what was kept of this look.
          out(); Object.keys(lookCache).forEach(function (key) { if (key.indexOf(it.path + '@') === 0) delete lookCache[key]; });
          return rpc('irulan_index').then(function (idx) { state.index = idx; }).catch(function () {}).then(function () {
            lookTell(it, 'saved'); if (location.hash === '#/looks') looksView(); paintLooksBadge(); flushLooks();
          });
        }
        if (busy || (it.sentAt && Date.now() - it.sentAt < 20000)) return again(4000);
        if ((it.tries || 0) >= 4) { out(); lookLost.push(it.path); lookTell(it, 'lost', 'Your answer could not be saved after four tries. Please press it again.'); if (location.hash === '#/looks') looksView(); return flushLooks(); }
        return rpc('irulan_request', { kind: 'edit', path: it.path, base_changed_at: f.changed_at, body: Looks.withAnswer(f.body, it.verdict, it.note, it.who, new Date(it.at)) }).then(function () {
          lookBoxSet(lookBox().map(function (x) { if (same(x)) { x.sentAt = Date.now(); x.tries = (x.tries || 0) + 1; } return x; }));
          lookTell(it, 'sent'); if (refreshNow) { try { refreshNow(); } catch (e) {} } again(4000);
        });
      });
    }).catch(function (e) { lookTell(it, 'retry', 'Not sent yet (' + ((e && e.message) || 'no connection') + '). Your answer is kept and is tried again by itself.'); again(20000); });
  }
  window.addEventListener('online', flushLooks);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) flushLooks(); });
  function lookInfo(ip) {
    return lookInfoRaw(ip).then(function (x) {
      var r = x && lookMine(x.path); if (!r) return x;
      var y = {}; Object.keys(x).forEach(function (k) { y[k] = x[k]; });
      y.answer = r.verdict === 'good' ? 'good' : 'needs-work'; y.state = r.verdict; y.last = 'Just now, you: ' + (r.verdict === 'good' ? 'Good' : r.verdict === 'base' ? Looks.BASE : 'Needs work') + (r.note ? '. ' + r.note : ''); return y;
    });
  }
  function lookInfoRaw(ip) {
    var key = ip.path + '@' + ip.changed_at;
    return lookCache[key] = lookCache[key] || rpc('irulan_page', { path: ip.path }).then(function (p) {
      if (!p) return null;
      return { path: p.path, title: p.title, changed_at: p.changed_at, asks: Looks.asks(p.body), answer: Looks.answerOf(p.body), state: Looks.stateOf(p.body), rec: Looks.recommendOf(p.body), desc: Looks.fieldOf(p.body, 'description'), snd: /\]\([^)\s]+\.(m4a|mp3|wav|ogg)\)/i.test(p.body),
        img: Looks.firstImage(p.body, function (src) { return resolve(p.path, src); }), last: (Looks.answers(p.body).slice(-1)[0] || '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1') };
    }).catch(function () { delete lookCache[key]; return null; });
  }
  function paintLooksBadge() { looksBadge().then(function (n) { var el = $('looks-n'); if (el) { el.textContent = n || ''; el.className = n ? 'ln on' : 'ln'; } var t = $('looks-tn'); if (t) { t.textContent = n || ''; t.className = n ? 'ln on' : 'ln'; } }); }
  function looksBadge() {
    var ps = lookList();
    if (!ps.length) return Promise.resolve(0);
    return Promise.all(ps.map(lookInfo)).then(function (all) { return all.filter(function (x) { return x && x.asks && x.answer === 'waiting'; }).length; }).catch(function () { return 0; });
  }
  function lookPill(a) { var s = LOOKSTATE[a] || LOOKSTATE.waiting; return '<span class="pill ' + s[0] + '">' + s[1] + '</span>'; }
  function looksView() {
    rail('looks'); document.title = 'Content · Irulan'; $('acts').innerHTML = ''; $('view').className = '';
    $('view').innerHTML = '<h1>Content</h1><p class="note">Pictures and sounds to judge. Open one, look or listen, and press Good or Needs work.</p><div id="looks-body"><p class="note">Loading…</p></div>';
    // The list of pages is read again each time this view opens, so a look answered or republished elsewhere shows as it is now.
    var sig = function (ix) { return ix.pages.filter(function (q) { return Looks.isLook(q.path); }).map(function (q) { return q.path + '@' + q.changed_at; }).join('|'); };
    rpc('irulan_index').then(function (idx) { var ch = sig(idx) !== sig(state.index); state.index = idx; if (ch && location.hash === '#/looks') looksView(); }).catch(function () {});
    flushLooks();
    var ps = lookList();
    if (!ps.length) { $('looks-body').innerHTML = '<div class="card"><p>Nothing here yet.</p><p class="note">PLAN puts anything you have to look at or listen to on a page under docs/looks/, and it shows up here with a number on the Content tab.</p></div>'; return; }
    Promise.all(ps.map(lookInfo)).then(function (all) {
      if (location.hash !== '#/looks') return;
      all = all.filter(Boolean).sort(function (a, b) { return a.changed_at < b.changed_at ? 1 : -1; });
      var card = function (x) {
        return '<a class="card look" href="' + link(x.path) + '">' +
          (x.img && !/\.(m4a|mp3|wav|ogg)$/i.test(x.img) ? '<figure class="pic thumb" data-ipath="' + esc(x.img) + '"><span class="ph">Loading picture…</span></figure>' : (x.snd ? '<div class="thumb none sndthumb"><span class="sndplay"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg></span><svg viewBox="0 0 200 56" aria-hidden="true"><rect x="8" y="23" width="5" height="10" rx="2.5"/><rect x="18" y="17" width="5" height="22" rx="2.5"/><rect x="28" y="11" width="5" height="34" rx="2.5"/><rect x="38" y="19" width="5" height="18" rx="2.5"/><rect x="48" y="8" width="5" height="40" rx="2.5"/><rect x="58" y="14" width="5" height="28" rx="2.5"/><rect x="68" y="5" width="5" height="46" rx="2.5"/><rect x="78" y="18" width="5" height="20" rx="2.5"/><rect x="88" y="10" width="5" height="36" rx="2.5"/><rect x="98" y="21" width="5" height="14" rx="2.5"/><rect x="108" y="13" width="5" height="30" rx="2.5"/><rect x="118" y="6" width="5" height="44" rx="2.5"/><rect x="128" y="16" width="5" height="24" rx="2.5"/><rect x="138" y="9" width="5" height="38" rx="2.5"/><rect x="148" y="20" width="5" height="16" rx="2.5"/><rect x="158" y="12" width="5" height="32" rx="2.5"/><rect x="168" y="22" width="5" height="12" rx="2.5"/><rect x="178" y="15" width="5" height="26" rx="2.5"/><rect x="188" y="24" width="5" height="8" rx="2.5"/></svg><span class="sndlab">Sound</span></div>' : '<div class="thumb none">No picture on this page</div>')) +
          '<div class="lt">' + esc(x.title) + '</div>' + (x.desc ? '<div class="note">' + esc(x.desc) + '</div>' : '') +
          '<div class="lf">' + lookPill(x.state || x.answer) + '<span class="note">' + esc(when(x.changed_at)) + '</span></div>' +
          (x.last ? '<div class="note la">' + esc(x.last) + '</div>' : '') + '</a>';
      };
      var read = all.filter(function (x) { return !x.asks; }), wait = all.filter(function (x) { return x.asks && x.answer === 'waiting'; }), done = all.filter(function (x) { return x.asks && x.answer !== 'waiting'; });
      var lost = all.filter(function (x) { return lookLost.indexOf(x.path) >= 0 && x.answer === 'waiting'; });
      $('looks-body').innerHTML = (lost.length ? '<p class="note err">Your answer to ' + lost.map(function (x) { return '“' + esc(x.title) + '”'; }).join(' and ') + ' could not be saved. Open it and answer again.</p>' : '') +
        '<h2>Waiting for you <span class="note">' + wait.length + '</span></h2>' + (wait.length ? '<div class="grid looks">' + wait.map(card).join('') + '</div>' : '<p class="note">Nothing is waiting for your eye.</p>') +
        (done.length ? '<h2>Answered <span class="note">' + done.length + '</span></h2><div class="grid looks">' + done.map(card).join('') + '</div>' : '') +
        (read.length ? '<h2>To read, no answer needed</h2><div class="card rows mrows">' + read.map(function (x) { return '<a href="' + link(x.path) + '"><i class="dot"></i><b>' + esc(x.title) + '</b>' + (x.desc ? '<span class="s">' + esc(x.desc) + '</span>' : '') + '</a>'; }).join('') + '</div>' : '');
      pics($('looks-body'));
    });
  }
  var LOOKHINT = ['Look at the pictures, then answer at the bottom.', 'This one has its answer. You can change it at the bottom.'];
  function lookHint(p) {
    var lm = lookMine(p.path), st = lm ? lm.verdict : Looks.stateOf(p.body), open = st === 'waiting';
    return '<div class="lookhint"><span id="lh-pill">' + lookPill(st) + '</span><span class="note" id="lh-note">' + (open ? LOOKHINT[0] : LOOKHINT[1]) + '</span><button class="btn q" id="la-jump">' + (open ? 'Answer ↓' : 'The answer ↓') + '</button></div>';
  }
  /* Every picture on a look page gets a letter (A, B, C…), so that an answer can name the picture it means. A pair with a
     handle is one letter. Pressing a letter starts or extends the answer with "Picture A: ". */
  function labelPics(art) {
    if (!art) return;
    var items = [].slice.call(art.querySelectorAll('.dg-cmp, figure.pic')).filter(function (el) { return el.classList.contains('dg-cmp') || !el.closest('.dg-cmp'); });
    if (items.length < 2) return;
    function name(i) { return i < 26 ? String.fromCharCode(65 + i) : String(i + 1); }
    function refer(n, w) {
      var t = $('la-text'); if (!t) return;
      if ($('la-form') && $('la-form').hidden && $('la-again')) $('la-again').click();
      t.value = t.value.replace(/\s*$/, '') + (t.value.trim() ? '\n' : '') + (w || 'Picture') + ' ' + n + ': ';
      $('lookans').scrollIntoView({ behavior: 'smooth', block: 'center' }); t.focus(); t.setSelectionRange(t.value.length, t.value.length);
    }
    var chips = '';
    items.forEach(function (el, i) {
      var n = name(i), b = document.createElement('button'); b.type = 'button'; b.className = 'piclab'; b.textContent = n;
      var w = el.classList.contains('snd') ? 'Sound' : 'Picture'; b.title = w + ' ' + n + ': press to say something about it in your answer'; b.setAttribute('aria-label', b.title);
      b.addEventListener('click', function (e) { e.stopPropagation(); refer(n, w); });
      if (el.classList.contains('dg-cmp')) { var row = document.createElement('div'); row.className = 'picrow'; row.appendChild(b); var s = document.createElement('span'); s.textContent = 'Two pictures to compare'; row.appendChild(s); el.insertBefore(row, el.firstChild); }
      else { el.classList.add('lab'); el.insertBefore(b, el.firstChild); }
      el.id = el.id || 'pic-' + n;
      chips += '<button type="button" class="chip" data-pic="' + n + '">' + n + '</button>';
    });
    // How a pair is shown: with the handle, side by side, one above the other, or one at a time (tap to flip). Remembered.
    var MODES = [['handle', 'Handle'], ['side', 'Side by side'], ['stack', 'Stacked'], ['flip', 'Flip']];
    function saved() { try { return localStorage.getItem('irulan.cmpmode') || 'handle'; } catch (e) { return 'handle'; } }
    function setMode(box, m, keep) {
      MODES.forEach(function (x) { box.classList.toggle('m-' + x[0], x[0] === m); }); box.classList.remove('b');
      box.querySelectorAll('.cmpmodes button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-m') === m); });
      if (keep) { try { localStorage.setItem('irulan.cmpmode', m); } catch (e) {} }
    }
    function modes(box, list) {
      var bar = document.createElement('div'); bar.className = 'cmpmodes'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'How to compare');
      bar.innerHTML = list.map(function (x) { return '<button type="button" data-m="' + x[0] + '">' + x[1] + '</button>'; }).join('');
      bar.querySelectorAll('button').forEach(function (b) { b.addEventListener('click', function () { setMode(box, b.getAttribute('data-m'), true); }); });
      var view = box.querySelector('.dg-cmpview'); box.insertBefore(bar, view);
      var down = null;   // a tap, not a drag: the handle's own code swallows the click after a press
      view.addEventListener('pointerdown', function (e) { down = [e.clientX, e.clientY]; });
      view.addEventListener('pointerup', function (e) { if (down && box.classList.contains('m-flip') && Math.abs(e.clientX - down[0]) + Math.abs(e.clientY - down[1]) < 10) box.classList.toggle('b'); down = null; });
      var m = saved(); setMode(box, list.some(function (x) { return x[0] === m; }) ? m : list[0][0], false);
    }
    items.forEach(function (el) { if (el.classList.contains('dg-cmp')) modes(el, MODES); });
    // Any two single pictures can be put next to each other: pick two letters.
    var singles = items.filter(function (el) { return !el.classList.contains('dg-cmp'); });
    if (singles.length > 1) {
      var pick = document.createElement('div'), picked = []; pick.className = 'cmppick';
      pick.innerHTML = '<span>Compare two pictures:</span>' + singles.map(function (el) { var n = name(items.indexOf(el)); return '<button type="button" class="chip" data-cp="' + n + '">' + n + '</button>'; }).join('') + '<span class="s" id="cmp-msg"></span><div id="cmp-out"></div>';
      var top = items[0]; while (top.parentNode && top.parentNode !== art) top = top.parentNode;   // just above the first picture, where the eye is
      art.insertBefore(pick, top.parentNode === art ? top : art.firstChild);
      pick.querySelectorAll('[data-cp]').forEach(function (c) { c.addEventListener('click', function () {
        var n = c.getAttribute('data-cp'), at = picked.indexOf(n);
        if (at >= 0) picked.splice(at, 1); else { picked.push(n); if (picked.length > 2) picked.shift(); }
        pick.querySelectorAll('[data-cp]').forEach(function (x) { x.classList.toggle('on', picked.indexOf(x.getAttribute('data-cp')) >= 0); });
        var out = $('cmp-out'), msg = $('cmp-msg'); out.innerHTML = ''; msg.textContent = picked.length === 1 ? 'Pick a second one.' : '';
        if (picked.length < 2) return;
        var two = picked.slice().sort().map(function (k) { var f = $('pic-' + k); return { n: k, img: f && f.querySelector('img'), cap: f && f.querySelector('figcaption') }; });
        if (!two[0].img || !two[1].img) { msg.textContent = 'One of the pictures has not loaded yet. Try again in a moment.'; return; }
        var box = document.createElement('div'); box.className = 'dg dg-cmp custom'; var view = document.createElement('div'); view.className = 'dg-cmpview';
        [two[1], two[0]].forEach(function (t, i) { var l = document.createElement('div'); l.className = 'dg-cmplayer ' + (i ? 'left' : 'right'); var im = t.img.cloneNode(false); im.removeAttribute('loading'); l.appendChild(im); var lab = document.createElement('span'); lab.className = 'dg-cmplab'; lab.textContent = t.n + (t.cap ? ': ' + t.cap.textContent.slice(0, 40) : ''); l.appendChild(lab); view.appendChild(l); });
        var grip = document.createElement('div'); grip.className = 'dg-cmpgrip'; grip.innerHTML = '<span class="dg-cmpknob"></span>'; view.appendChild(grip);
        var L = view.querySelector('.dg-cmplayer.left'), R = view.querySelector('.dg-cmplayer.right'), dragging = false;
        var put = function (v) { v = Math.max(0, Math.min(100, v)); L.style.clipPath = L.style.webkitClipPath = 'inset(0 ' + (100 - v) + '% 0 0)'; R.style.clipPath = R.style.webkitClipPath = 'inset(0 0 0 ' + v + '%)'; grip.style.left = v + '%'; };
        var at = function (e) { var r = view.getBoundingClientRect(); put((e.clientX - r.left) / r.width * 100); };
        view.addEventListener('pointerdown', function (e) { if (!box.classList.contains('m-handle')) return; dragging = true; try { view.setPointerCapture(e.pointerId); } catch (x) {} at(e); });
        view.addEventListener('pointermove', function (e) { if (dragging && box.classList.contains('m-handle')) at(e); });
        ['pointerup', 'pointercancel'].forEach(function (n) { view.addEventListener(n, function () { dragging = false; }); });
        put(50); box.appendChild(view); out.appendChild(box); modes(box, MODES);
        if (Math.abs(two[0].img.naturalWidth / two[0].img.naturalHeight - two[1].img.naturalWidth / two[1].img.naturalHeight) > 0.02) { var wn = document.createElement('p'); wn.className = 'note'; wn.textContent = 'These two have different shapes, so the handle cannot line them up exactly. Side by side may be clearer.'; box.appendChild(wn); }
      }); });
    }
    var note = $('la-note');
    if (note) {
      var r = document.createElement('div'); r.className = 'refrow'; r.innerHTML = '<span>About which picture?</span>' + chips;
      note.insertBefore(r, note.firstChild);
      r.querySelectorAll('[data-pic]').forEach(function (c) { c.addEventListener('click', function () { refer(c.getAttribute('data-pic')); }); });
    }
  }
  /* The answer to a look works like a decision in "Needs you": a one-line note that grows, and two buttons. Good alone is one tap,
     Good with a note is "good, but…", and Needs work says what is off. The tap shows at once; the saving goes on behind. */
  function lookPanel(p) {
    var a = Looks.stateOf(p.body), last = Looks.answers(p.body).slice(-1)[0], rec = Looks.recommendOf(p.body), jud = Looks.judgingOf(p.body);
    jud = jud.charAt(0).toUpperCase() + jud.slice(1);
    return '<section class="ncard lookans" id="lookans"><div class="nctx"><span class="nk">Your answer</span><span id="la-pill">' + lookPill(a) + '</span></div>' +
      '<p class="nq">' + esc(jud ? (jud.length > 220 ? jud.slice(0, 200).replace(/\s\S*$/, '') + '…' : jud) : 'Is this good?') + '</p>' +
      (rec ? advHtml(rec) : '') +
      (last ? '<p class="note la">Latest: ' + esc(last) + '</p>' : '') +
      '<div id="la-form"><div id="la-note" class="nwrite"><textarea id="la-text" rows="1" placeholder="Note: what to change, or what is good" aria-label="A note to go with your answer"></textarea></div>' +
      '<div class="nact la-three"><button class="btn" id="la-good">Good</button><button class="btn q" id="la-base">New base</button><button class="btn q" id="la-bad">Needs work</button></div>' +
      '<p class="note la-key"><b>Good</b>: done. <b>New base</b>: build on this one, more to do as your note says. <b>Needs work</b>: not this one, go back.</p></div>' +
      '<div id="la-done" hidden></div><p class="note" id="la-msg" role="status"></p></section>';
  }
  function lookPanelInit(p) {
    $('la-jump').addEventListener('click', function () { $('lookans').scrollIntoView({ behavior: 'smooth', block: 'center' }); });
    var ta = $('la-text');
    ta.addEventListener('input', function () { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight + 2, Math.round(window.innerHeight * 0.4)) + 'px'; if ($('la-msg').textContent) $('la-msg').textContent = ''; });
    var root = $('lookans'), live = function () { return root.isConnected; };
    function msg(t, kind) { if (!live()) return; var m = $('la-msg'); m.textContent = t || ''; m.className = 'note' + (kind === 'bad' ? ' err' : kind === 'good' ? ' okmsg' : ''); }
    function shown(done) { if (!live()) return; $('la-form').hidden = !!done; $('la-done').hidden = !done; }
    var u0 = (state.user || '').split('@')[0], me = u0 ? u0.charAt(0).toUpperCase() + u0.slice(1) : 'Eugenio';
    var LABEL = { good: 'Good', base: Looks.BASE, 'needs-work': 'Needs work' };
    function doneView(verdict, label, note, who) {
      $('la-done').innerHTML = '<p class="ndone">' + (who && who !== me ? esc(who) + ' answered' : 'You answered') + ': <b>' + esc(label) + '</b>' + (note ? ', “' + esc(note) + '”' : '') + '. <button class="lnk" id="la-again">Change</button></p><p id="la-next"></p>';
      $('la-pill').innerHTML = lookPill(verdict); if ($('lh-pill')) $('lh-pill').innerHTML = lookPill(verdict); if ($('lh-note')) $('lh-note').textContent = LOOKHINT[1]; shown(true);
      $('la-again').addEventListener('click', function () { shown(false); msg(''); ta.focus(); });
    }
    var mineNow = lookMine(p.path);
    if (mineNow) { doneView(mineNow.verdict, LABEL[mineNow.verdict], mineNow.note); msg('Saving your answer…'); setTimeout(nextLook, 0); flushLooks(); }
    /* A look that already has its answer on the page shows that answer, with Change beside it, never the open question again.
       Before 28 Dec 2026 the page was drawn again when the answer landed and showed the three buttons as if nothing had been said. */
    else if (Looks.answerOf(p.body) !== 'waiting') { var st0 = Looks.stateOf(p.body), la = Looks.lastAnswer(p.body) || {}; doneView(st0, la.label || LOOKSTATE[st0][1], la.note || '', la.who); setTimeout(nextLook, 0); }
    // What the outbox reports about this look, for as long as this panel is on the screen.
    function heard(ev) {
      if (!live()) { document.removeEventListener('irulan-look', heard); return; }
      var d = ev.detail || {}; if (d.path !== p.path) return;
      if (d.kind === 'saved') msg('Your answer is saved on the page.', 'good');
      else if (d.kind === 'sent') msg('Your answer is sent.', 'good');
      else if (d.kind === 'retry') msg(d.text);
      else if (d.kind === 'lost') { shown(false); $('la-pill').innerHTML = lookPill(Looks.stateOf(p.body)); msg(d.text, 'bad'); }
    }
    document.addEventListener('irulan-look', heard);
    function send(verdict, note) {
      // The tap counts at once. The answer goes into the outbox first and is sent from there; a changed answer takes the place of one not yet saved.
      doneView(verdict, LABEL[verdict], note); msg('Saving your answer…');
      lookBoxSet(lookBox().filter(function (x) { return x.path !== p.path; }).concat([{ path: p.path, verdict: verdict, note: String(note || '').slice(0, 800), who: me, at: Date.now(), tries: 0 }]));
      flushLooks(); paintLooksBadge();
      nextLook();
    }
    function nextLook() {
      Promise.all(lookList().filter(function (x) { return x.path !== p.path; }).map(lookInfo)).then(function (all) {
        var w = all.filter(function (x) { return x && x.asks && x.answer === 'waiting'; }), el = $('la-next'); if (!el) return;
        el.innerHTML = w.length ? '<a class="btn" href="' + link(w[0].path) + '">Next look: ' + esc(w[0].title) + ' ›</a>' + (w.length > 1 ? ' <span class="note">' + (w.length - 1) + ' more after it</span>' : '') : '<span class="note">No other picture is waiting for you.</span>';
      }).catch(function () {});
    }
    $('la-good').addEventListener('click', function () { send('good', ta.value.trim()); });
    $('la-base').addEventListener('click', function () { var t = ta.value.trim(); if (!t) { msg('Say in the note what still has to change, then press it again.'); ta.focus(); return; } send('base', t); });
    $('la-bad').addEventListener('click', function () { var t = ta.value.trim(); if (!t) { msg('Say what is off in the note, then press Needs work again.'); ta.focus(); return; } send('needs-work', t); });
  }
  function looksHome() {
    looksBadge().then(function (n) { var el = $('lookshome'); if (!el || !n) return; el.hidden = false; el.innerHTML = '<b>' + n + (n === 1 ? ' picture is' : ' pictures are') + ' waiting for your eye</b><span class="note">Open Content, look, and press Good or Needs work.</span>'; });
  }

  /* ---------- runs: flights from the physics, drawn by runview.js (brief A17), the same code as the local page ---------- */
  function runFacts(r) {
    var f = r.facts || {}, bits = [];
    if (f.platform) bits.push(esc(f.platform));
    if (f.seconds) bits.push(esc(f.seconds) + ' s');
    if (f.runs > 1) bits.push(f.same ? 'two runs, the same' : 'two runs that differ');
    if (f.hash) bits.push('<span class="mono">' + esc(f.hash) + '</span>');
    return bits.join(' · ');
  }
  function runs() {
    rail('bench'); document.title = 'Runs · Irulan';
    $('view').innerHTML = '<h1>Runs</h1><p class="note">Loading…</p>';
    rpc('irulan_runs').then(function (rs) {
      var h = '<h1>Runs</h1><p class="lede">Flights from the physics, from the Mac mini. Open one and drag across any plot: every plot follows the same moment. Two runs are drawn solid and dashed, with where they first differ.</p>';
      if (!rs.length) h += '<div class="card"><p>No runs are online yet. The Mac mini publishes them with the pages.</p></div>';
      else h += '<div class="card rows">' + rs.map(function (r) {
        return '<a href="#/run/' + encodeURIComponent(r.name) + '"><b>' + esc(r.title) + '</b><span class="s">' + runFacts(r) + (r.summary ? ' — ' + esc(r.summary) : '') + '</span><span class="s">made ' + esc(when(r.made_at || r.pushed_at)) + '</span></a>';
      }).join('') + '</div>';
      $('view').innerHTML = h;
    }).catch(function (e) {
      if (/irulan_runs|function|schema cache/i.test((e && e.message) || '')) { $('view').innerHTML = '<h1>Runs</h1><div class="card"><p>Runs are not switched on online yet: the database change for them has not been run.</p></div>'; return; }
      fail(e);
    });
  }
  function run(name) {
    rail('bench');
    $('view').innerHTML = '<p class="note">Loading the run…</p>';
    rpc('irulan_run', { name: name }).then(function (r) {
      if (!r) return missing();
      document.title = r.title + ' · Irulan';
      $('view').className = 'runpage';
      $('view').innerHTML = '<div class="bar"><span class="meta crumb"><a href="#/runs">Runs</a> › ' + esc(r.title) + '</span><span class="meta">· made ' + esc(when(r.made_at || r.pushed_at)) + '</span></div>' +
        (r.summary ? '<p class="gmeta">' + esc(r.summary) + '</p>' : '') + '<div class="rv" id="rv"></div>';
      var view; try { view = JSON.parse(r.view); } catch (e) { $('rv').textContent = 'This run could not be read.'; return; }
      if (!window.ixRunView) { $('rv').textContent = 'The run drawing code did not load.'; return; }
      window.ixRunView.draw($('rv'), view);
      window.scrollTo(0, 0);
    }).catch(fail);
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
    $('view').className = h.indexOf('p/') === 0 ? 'read' : '';
    $('acts').innerHTML = '';
    if (!h) return home();
    if (h === 'bench') return bench();
    if (h === 'looks') return looksView();
    if (h === 'machines') { location.replace('#/'); return; }
    if (h === 'runs') return runs();
    if (h.indexOf('run/') === 0) return run(decodeURIComponent(h.slice(4)));
    if (h === 'menu') return menu();
    if (h === 'step' || h.indexOf('step/') === 0) return stepView(decodeURIComponent(h.slice(5)));
    if (h === 'search') return results(params.q || '');
    if (h.indexOf('shelf/') === 0) return shelf(decodeURIComponent(h.slice(6)));
    if (h.indexOf('p/') === 0) {
      var pp = h.slice(2).split('/').map(decodeURIComponent).join('/');
      // A short path such as tasks/alpha/A21 (Mentat keeps these) opens the one page whose file name starts with it.
      if (!known(pp)) { var m = state.index.pages.filter(function (x) { return x.path.indexOf(pp + '-') === 0 || x.path.indexOf(pp + '.') === 0; }); if (m.length === 1) pp = m[0].path; }
      return page(pp, params.h);
    }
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
      // When the person last opened Irulan here, so Home can show what changed since. One browser only; harmless if storage is off.
      try { state.seenBefore = localStorage.getItem('irulan.seen'); localStorage.setItem('irulan.seen', new Date().toISOString()); } catch (e) { state.seenBefore = null; }
      rpc('irulan_index').then(function (idx) { state.index = idx; $('gate').hidden = true; $('app').hidden = false; route(); flushLooks(); }).catch(function (e) {
        if (e && (e.code === '42501' || /not allowed|permission denied/i.test(e.message || ''))) sb.auth.signOut().then(function () { showGate('This account cannot read the wiki.'); });
        else showGate('Could not load the wiki: ' + ((e && e.message) || e));
      });
    });
  }
  start();
})();
