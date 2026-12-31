import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanContent, issueProblem } from '../official-docs.js';
import { flowHtml, openFields, refText, FONTS } from '../public/scripts/official-render.js';
import { TEMPLATES } from '../public/scripts/official-templates.js';
import { pdfFromJpegs } from '../public/scripts/official-pdf.js';

test('every template is accepted as a draft and cannot be issued while it has blanks', () => {
  for (const t of TEMPLATES.filter(x => x.key !== 'blank')) {
    const { o, error } = cleanContent({ ...t.c, date: '2026-12-31' });
    assert.equal(error, undefined, t.key);
    assert.ok(openFields(o).length, t.key); assert.match(issueProblem(o), /خانات/, t.key);
    const filled = JSON.parse(JSON.stringify(o).replace(/\[([^\[\]"{}]{1,80})\]/g, '$1'));
    assert.equal(issueProblem(filled), '', t.key);
  }
});
test('text is escaped and pasted numbering is not repeated', () => {
  const { o } = cleanContent({ title: 'تجربة <script>', num: 'article', sections: [{ h: 'أ', mode: 'clauses', t: '1- أول\n٢. ثاني\n2026 سنة' }] });
  const h = flowHtml({ c: o, url: 'https://x/doc/a', edition: 1 });
  assert.ok(!h.includes('<script>'));
  assert.ok(h.includes('<p class="tx">أول</p>') && h.includes('<p class="tx">ثاني</p>') && h.includes('<p class="tx">2026 سنة</p>') && h.includes('1.3'));
});
test('bad values fall back to safe ones', () => {
  const { o } = cleanContent({ title: 'عنوان', kind: 'constructor', font: '__proto__', size: 99, date: '2026-02-31' });
  assert.deepEqual([o.kind, o.font, o.size, o.date], ['other', 'arial', 14, '']);
  assert.match(FONTS.arial.css, /^Arial,/);
  assert.equal(refText(2026, 7, 'en'), 'AOC/2026/007');
});
test('PDF offsets point at their objects', async () => {
  const b = Buffer.from(await pdfFromJpegs([{ w: 1, h: 1, bytes: new Uint8Array([255, 216, 200]) }, { w: 1, h: 1, bytes: new Uint8Array([1]) }], { title: 'عربي' }).arrayBuffer()), s = b.toString('latin1');
  const at = Number(s.match(/startxref\n(\d+)/)[1]); assert.equal(s.slice(at, at + 4), 'xref');
  [...s.slice(at).matchAll(/(\d{10}) 00000 n/g)].forEach((m, i) => assert.ok(s.slice(Number(m[1])).startsWith(`${i + 1} 0 obj`)));
});
