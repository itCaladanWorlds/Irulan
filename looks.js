/* Looks: pictures that need Eugenio's eye.
   A look is an ordinary plan page under docs/looks/ with its pictures beside it (img/name.jpg). Its front matter says
   kind: look and
   answer: waiting | good | needs-work. The Looks tab shows each look; the Good and Needs work buttons add a line to the
   page's "Your answer" section and set `answer:`, through the same edit request every page edit uses, so the answer is
   saved in the plan file (git) on the Mac mini, with the time and a note. PLAN reads it from there.
   This file has no page code in it, so it runs in a browser and in Node (see looks.test.js). */
(function (root) {
  var DIR = 'docs/looks/';
  var FRONT = /^---\n([\s\S]*?)\n---\n?/;
  var HEAD = '## Your answer';

  function isLook(path) { return String(path || '').indexOf(DIR) === 0 && /\.md$/.test(path) && !/\/(README|index)\.md$/i.test(path); }

  function answerOf(body) {
    var m = FRONT.exec(body || '');
    if (!m) return 'waiting';
    var l = /^answer:[ \t]*(.*)$/m.exec(m[1]);
    var v = l ? l[1].trim().toLowerCase().replace(/[\s_]+/g, '-') : '';
    return v === 'good' || v === 'needs-work' ? v : 'waiting';
  }

  function fieldOf(body, name) {
    var m = FRONT.exec(body || '');
    if (!m) return '';
    var l = new RegExp('^' + name + ':[ \\t]*(.*)$', 'm').exec(m[1]);
    var v = l ? l[1].trim() : '', q = /^(["'])([\s\S]*)\1$/.exec(v);
    return q ? q[2] : v;
  }

  // Only a page that says `kind: look` asks for an answer. Anything else in the folder (a table, a plan, a shopping list)
  // is a page to read. A page with no kind: counts as a look only if it carries an answer: line.
  function asks(body) {
    var k = fieldOf(body, 'kind').toLowerCase();
    return k ? k === 'look' : /^answer:/m.test((FRONT.exec(body || '') || ['', ''])[1]);
  }

  // The first picture the page shows, as a path beside the page, for the list's thumbnail.
  function firstImage(body, resolve) {
    var m = /!\[[^\]]*\]\(\s*([^)\s]+)/.exec(body || '');
    return m && !/^[a-z]+:/i.test(m[1]) ? resolve(m[1].split('#')[0]) : null;
  }

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function stamp(d) {
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()) + ' ' + pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()) + ' UTC';
  }

  // The answers so far, oldest first: the bullet lines under "## Your answer".
  function answers(body) {
    var b = String(body || '').replace(FRONT, '');
    var at = b.search(/^## Your answer[ \t]*$/m);
    if (at < 0) return [];
    var rest = b.slice(at + HEAD.length), nx = rest.search(/\n## /);
    return (nx < 0 ? rest : rest.slice(0, nx)).split('\n').filter(function (l) { return /^- /.test(l); }).map(function (l) { return l.slice(2); });
  }

  // The page text with one more answer in it. verdict: 'good' or 'needs-work'.
  function withAnswer(body, verdict, note, who, now) {
    // 'base': he takes this draft as the new starting point and still wants changes. The page stays `answer: needs-work`,
    // which is what the plan's tools know; the line says "New base" so that PLAN builds on this draft and not on the one before.
    if (verdict !== 'good' && verdict !== 'needs-work' && verdict !== 'base') throw new Error('verdict must be good, base or needs-work');
    var label = verdict === 'good' ? 'Good' : verdict === 'base' ? BASE : 'Needs work';
    if (verdict === 'base') verdict = 'needs-work';
    var n = String(note || '').replace(/\s+/g, ' ').replace(/^[#>\-*\s]+/, '').trim().slice(0, 800);
    var line = '- ' + stamp(now) + ', ' + (String(who || 'Eugenio').replace(/[^\w .-]/g, '') || 'Eugenio') + ': ' + label + (n ? '. ' + n : '');
    var m = FRONT.exec(body), front, rest;
    if (m) {
      var set = false;
      front = m[1].split('\n').map(function (l) { if (/^answer:/.test(l)) { set = true; return 'answer: ' + verdict; } return l; });
      if (!set) front.push('answer: ' + verdict);
      rest = body.slice(m[0].length);
    } else { front = ['answer: ' + verdict]; rest = body; }
    var at = rest.search(/^## Your answer[ \t]*$/m);
    if (at < 0) {
      rest = rest.replace(/\s*$/, '') + '\n\n' + HEAD + '\n\n' + line + '\n';
    } else {
      var after = rest.slice(at + HEAD.length), nx = after.search(/\n## /);
      var end = nx < 0 ? rest.length : at + HEAD.length + nx;
      rest = rest.slice(0, end).replace(/\s*$/, '') + '\n' + line + '\n' + (nx < 0 ? '' : '\n' + rest.slice(end).replace(/^\n+/, ''));
    }
    return '---\n' + front.join('\n') + '\n---\n' + rest;
  }

  var BASE = 'New base, more to do';
  // What the page shows as its state: the front matter's answer, or 'base' when the newest answer took the draft as the new base.
  function stateOf(body) {
    var a = answerOf(body), last = answers(body).slice(-1)[0] || '';
    return a === 'needs-work' && new RegExp(': ' + BASE + '(\\.|$)').test(last) ? 'base' : a;
  }
  // PLAN's advice on a look: front matter `recommends:`, or a line "**PLAN recommends:** ..." in the page.
  function recommendOf(body) {
    var f = fieldOf(body, 'recommends'); if (f) return f;
    var m = /^[\s>*-]*\**PLAN recommends:?\**:?\s*(.+)$/mi.exec(String(body || '').replace(FRONT, ''));
    return m ? m[1].replace(/\*\*/g, '').trim() : '';
  }
  function judgingOf(body) {
    var m = /^[\s>*-]*\**What you are judging:?\**:?\s*(.+)$/mi.exec(String(body || '').replace(FRONT, ''));
    return m ? m[1].replace(/\*\*/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').trim() : '';
  }

  root.Looks = { stateOf: stateOf, recommendOf: recommendOf, judgingOf: judgingOf, BASE: BASE, DIR: DIR, isLook: isLook, asks: asks, answerOf: answerOf, fieldOf: fieldOf, firstImage: firstImage, answers: answers, withAnswer: withAnswer, stamp: stamp };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.Looks;
})(typeof window !== 'undefined' ? window : globalThis);
