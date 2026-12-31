import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanContent, issueProblem } from '../official-docs.js';
import { cleanHtml, flowHtml, refText, FONTS } from '../public/scripts/official-render.js';
import { pdfFromJpegs } from '../public/scripts/official-pdf.js';

test('scripts, handlers and unsafe links never survive', () => {
  for (const x of ['<script>alert(1)</script>', '<p onclick="x()">a</p>', '<img src=x onerror=alert(1)>', '<a href="javascript:alert(1)">a</a>', '<svg><script>1</script></svg>', '<p style="background:url(//x)">a</p>', '<p title="><img src=x onerror=1>">a</p>', '<<img src=x onerror=1>', '<a href="https://x/&quot; onmouseover=&quot;1">a</a>', '<iframe src=//x></iframe>', '<p style="color:red;&quot;><script>">a']) {
    const h = cleanHtml(x); assert.doesNotMatch(h.replace(/&lt;|&quot;.*?&quot;/g, ''), /<(script|img|svg|iframe)|\son\w+=|javascript:|url\(/i, x + ' => ' + h);
  }
});
test('formatting is kept and cleaning twice changes nothing', () => {
  const src = '<h1 align="center">عنوان</h1>نص <strong>عريض</strong><div style="font-family:Arial;font-size:16px;text-align:center;line-height:1.5">ف&nbsp;1 &amp; 2 < 3</div><ol start="3"><li>أ<li>ب</ol><table><tr><td colspan=2 style="width:9px">خ</td></tr></table><hr class="pb"><p><span style="color:#ff0000;font-family:Wingdings">ل</span></p>';
  const h = cleanHtml(src);
  assert.equal(h, '<h2 style="text-align: center">عنوان</h2><p>نص <b>عريض</b></p><p style="font-family: Arial, &quot;OD Naskh&quot;, &quot;OD Arimo&quot;, sans-serif; font-size: 12pt; text-align: center; line-height: 1.5">ف&nbsp;1 &amp; 2 &lt; 3</p><ol start="3"><li>أ</li><li>ب</li></ol><table><tr><td colspan="2">خ</td></tr></table><hr class="pb"><p><span style="color: #ff0000">ل</span></p>');
  assert.equal(cleanHtml(h), h);
});
test('Word paste: styles and Office tags are dropped, text stays', () => {
  assert.equal(cleanHtml('<html xmlns:o="x"><head><style>p{color:red}</style></head><body><!--[if gte mso 9]><xml>z</xml><![endif]--><p class=MsoNormal dir=RTL style=\'margin:0;mso-x:1;font-size:14.0pt\'><b>قرار<o:p></o:p></b></p></body></html>'), '<p style="font-size: 14pt" dir="rtl"><b>قرار</b></p>');
});
test('content falls back to safe values and needs text to be issued', () => {
  const { o } = cleanContent({ title: 'عنوان <b>', kind: 'constructor', font: '__proto__', size: 99, date: '2026-02-31', html: '<p><br></p>' });
  assert.deepEqual([o.kind, o.font, o.size, o.date], ['', 'arial', 14, '']);
  assert.match(issueProblem({ ...o, date: '2026-12-31' }), /فارغة/);
  assert.equal(issueProblem({ ...o, date: '2026-12-31', html: '<p>نص</p>' }), '');
  assert.ok(!flowHtml({ c: { ...o, showTitle: true } }).includes('<b>'));
  assert.match(FONTS.arial.css, /^Arial,/); assert.equal(refText(2026, 7, 'en'), 'AOC/2026/007');
});
test('PDF offsets point at their objects and at each page picture', async () => {
  const { blob, spans } = pdfFromJpegs([{ w: 1, h: 1, bytes: new Uint8Array([255, 216, 200]) }, { w: 1, h: 1, bytes: new Uint8Array([255, 216, 7, 9]) }], { title: 'عربي' });
  const b = Buffer.from(await blob.arrayBuffer()), s = b.toString('latin1');
  const at = Number(s.match(/startxref\n(\d+)/)[1]); assert.equal(s.slice(at, at + 4), 'xref');
  [...s.slice(at).matchAll(/(\d{10}) 00000 n/g)].forEach((m, i) => assert.ok(s.slice(Number(m[1])).startsWith(`${i + 1} 0 obj`)));
  assert.deepEqual(spans.map(([o, n]) => [...b.subarray(o, o + n)]), [[255, 216, 200], [255, 216, 7, 9]]);
});
