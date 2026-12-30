import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const w = { addEventListener() {} }, ctx = { window: w, document: { readyState: 'loading', addEventListener() {} }, setTimeout, clearTimeout };
vm.runInNewContext(fs.readFileSync(new URL('../public/scripts/smart-match.js', import.meta.url), 'utf8'), ctx);
const M = w.MooodMatch, H = 'سامي خالد عمر النجار';
const it = (key, name, id, group, phone) => ({ key, name, id, ids: [id], group, phones: [M.phoneKey(phone)] });
const ix = M.buildIndex([it('a', 'أحمد عبد الله محمد القاضي', '300000001', '300000001', '0599111221'), it('b', 'سعاد رائد يوسف القاضي', '300000012', '300000001', '0599111221'),
  it('h1', H, '900000001', '100000001', '0599111222'), it('h2', H, '900000001', '100000002', '0599111223')]);
const run = t => M.matchAll(M.parse(t), ix).map(r => r.status + ':' + r.choice);
test('spelling, numbering, Arabic digits and repeats', () => assert.deepEqual([...run('1- احمد عبدالله محمد القاضى\n٣٠٠٠٠٠٠١٢\n300000012\nفلان علان')], ['ok:a', 'ok:b', 'dup:', 'none:']));
test('name decides on a shared family phone', () => assert.deepEqual([...run('سعاد رائد يوسف القاضي 0599111221\n0599111221')], ['ok:b', 'ambiguous:']));
test('husband in several files is one person', () => assert.deepEqual([...run('900000001\n' + H)], ['ok:h1', 'dup:']));
test('one-digit ID typo is offered, never picked silently', () => { assert.deepEqual([...run('300000013')], ['maybe:']); const r = M.matchAll(M.parse('سعاد رائد القاضي 300000013'), ix)[0]; assert.equal(r.choice, 'b'); assert.match(r.warn, /خطأ خانة/); });
