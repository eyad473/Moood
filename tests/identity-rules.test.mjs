import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/scripts/identity-rules.js';
const I = globalThis.MooodIdentity;
const row = (fid, head, pid, name, rel, gender) => ({ 'رقم هوية الأسرة': fid, 'اسم رب الأسرة': head, 'رقم هوية الفرد': pid, 'اسم الفرد': name, 'صلة القرابة': rel, 'الجنس': gender });
const H = 'سامي خالد عمر النجار', w = n => [String(100000000 + n), 'زوجة رقم ' + n];
const husband = (n, o = {}) => row(...w(n), o.pid || '900000001', o.name || H, o.rel || 'زوج', o.gender || 'ذكر');

test('ordinary duplicate refused, Arabic digits included', () => {
  const son = row('1', 'رب اول', '٩٠٠٠٠٠٠٠١', 'سامي خالد', 'ابن', 'ذكر');
  assert.equal(I.check(husband(1), [son]).code, 'DUPLICATE_ID');
  assert.equal(I.check(row('2', 'x', '900000001', H, 'ابن', 'ذكر'), [husband(1)]).code, 'DUPLICATE_ID');
  assert.equal(I.check(husband(1), []), null);
});
test('husband allowed in 2, 3 and 4 wives files, not 5', () => {
  assert.equal(I.check(husband(2), [husband(1)]), null);
  assert.equal(I.check(husband(3), [husband(1), husband(2)]), null);
  assert.equal(I.check(husband(4), [1, 2, 3].map(n => husband(n))), null);
  assert.ok(I.check(husband(5), [1, 2, 3, 4].map(n => husband(n))));
});
test('own file plus wife file; same file twice, other name and two own files refused', () => {
  const own = row('900000001', H, '900000001', H, 'رب الأسرة', 'ذكر');
  assert.equal(I.check(husband(1), [own]), null);
  assert.equal(I.check(own, [husband(1)]), null);
  assert.equal(I.check(husband(1, { name: 'سامي النجار' }), [own]), null);
  assert.ok(I.check(husband(1), [husband(1)]));
  assert.ok(I.check(husband(2, { name: 'محمود خالد عمر النجار' }), [husband(1)]));
  assert.ok(I.check(own, [{ ...own, 'رقم هوية الأسرة': '7' }]));
});
test('wife ID never shared', () => {
  const wife = row('5', H, '100000001', 'زوجة رقم 1', 'زوجة', 'أنثى'), head = row(...w(1), ...w(1), 'رب الأسرة', 'أنثى');
  assert.ok(I.check(head, [wife])); assert.ok(I.check({ ...wife, 'رقم هوية الأسرة': '6' }, [wife]));
});
test('report couple: wife file shows the husband as head, also when his relation was typed as wife', () => {
  const head = row(...w(1), ...w(1), 'رب الأسرة', 'انثى');
  for (const rel of ['زوج', 'زوجة']) { const h = husband(1, { rel }), c = I.couple(head, [head, h]); assert.equal(c.head, h); assert.equal(c.wife, head); }
  const man = row('9', H, '9', H, 'رب الأسرة', 'ذكر'), wife = row('9', H, '8', 'منى', 'زوجة', 'انثى'), c = I.couple(man, [man, wife]);
  assert.equal(c.swapped, false); assert.equal(c.head, man); assert.equal(c.wife, wife);
});
