// Run with: node looks.test.js
const assert = require('assert');
const L = require('./looks.js');
const now = new Date(Date.UTC(2026, 11, 21, 12, 5));

const page = '---\nkind: look\ndescription: Lighting stills\nanswer: waiting\n---\n\n# Lighting set 3\n\n![one](img/a.jpg)\n\nJudge the sky and the light.\n';

// which pages are looks
assert(L.isLook('docs/looks/lighting-set-3.md'));
assert(!L.isLook('docs/looks/README.md'));
assert(!L.isLook('docs/looks/img/a.jpg'));
assert(!L.isLook('docs/other.md'));

// state
assert.strictEqual(L.answerOf(page), 'waiting');
assert.strictEqual(L.answerOf('no front matter'), 'waiting');
assert.strictEqual(L.answerOf('---\nanswer: Needs work\n---\nx'), 'needs-work');
assert.strictEqual(L.answerOf('---\nanswer: good\n---\nx'), 'good');
assert.strictEqual(L.answerOf('---\nanswer: banana\n---\nx'), 'waiting');
assert.strictEqual(L.fieldOf(page, 'description'), 'Lighting stills');

// only a page that says kind: look asks for an answer
assert(L.asks(page));
assert(!L.asks('---\nkind: reference\ndescription: "A table"\n---\n\n# Pipeline\n'));
assert(!L.asks('---\nkind: reference\nanswer: waiting\n---\nx'));
assert(L.asks('---\nanswer: waiting\n---\nx'));
assert(!L.asks('no front matter'));
assert.strictEqual(L.fieldOf('---\ndescription: "A table: tool, who"\n---\nx', 'description'), 'A table: tool, who');

// thumbnail
assert.strictEqual(L.firstImage(page, (s) => 'docs/looks/' + s), 'docs/looks/img/a.jpg');
assert.strictEqual(L.firstImage('![x](https://example.com/a.jpg)', (s) => s), null);
assert.strictEqual(L.firstImage('no picture', (s) => s), null);

// a first answer creates the section and sets the front matter
const a = L.withAnswer(page, 'needs-work', 'Blacks are too grey.\nSky is fine.', 'Eugenio', now);
assert(a.startsWith('---\nkind: look\ndescription: Lighting stills\nanswer: needs-work\n---\n'));
assert(a.includes('\n## Your answer\n\n- 2026-12-21 12:05 UTC, Eugenio: Needs work. Blacks are too grey. Sky is fine.\n'));
assert(a.includes('Judge the sky and the light.'));
assert.strictEqual(L.answerOf(a), 'needs-work');
assert.deepStrictEqual(L.answers(a), ['2026-12-21 12:05 UTC, Eugenio: Needs work. Blacks are too grey. Sky is fine.']);

// a second answer adds a line and changes the state, and keeps everything else
const b = L.withAnswer(a, 'good', '', 'Eugenio', new Date(Date.UTC(2026, 11, 21, 15, 30)));
assert.strictEqual(L.answerOf(b), 'good');
assert.strictEqual(L.answers(b).length, 2);
assert(b.endsWith('- 2026-12-21 15:30 UTC, Eugenio: Good\n'));
assert.strictEqual((b.match(/## Your answer/g) || []).length, 1);
assert.strictEqual((b.match(/^answer:/gm) || []).length, 1);

// the section in the middle of a page: the new line stays inside it
const mid = '---\nanswer: waiting\n---\n# T\n\n## Your answer\n\n- old line\n\n## After\n\ntext\n';
const c = L.withAnswer(mid, 'good', 'ok', 'E', now);
assert(c.includes('- old line\n- 2026-12-21 12:05 UTC, E: Good. ok\n\n## After\n\ntext\n'));

// a page with no front matter gets one
const d = L.withAnswer('# Bare\n\nbody\n', 'good', '', 'Eugenio', now);
assert(d.startsWith('---\nanswer: good\n---\n# Bare'));

// a note cannot break out of its line or start a heading
const e = L.withAnswer(page, 'needs-work', '## Evil\n- x', 'Eugenio', now);
assert(!/^## Evil/m.test(e));
assert.strictEqual(L.answers(e).length, 1);

// the text always changes, so the edit request is never "nothing to save"
assert.notStrictEqual(a, page);
assert.throws(() => L.withAnswer(page, 'maybe', '', 'E', now));
console.log('looks.test.js: all passed');
