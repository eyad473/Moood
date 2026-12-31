/* الإصدارات الرسمية: قائمة، قوالب، محرر بمعاينة A4 حية، إصدار برابط، وملف PDF بخطوط هذا الجهاز. */
import { KINDS, FONTS, SIZES, NUMBERING, flowHtml, headHtml, attrs, paginate, openFields, dateText, esc } from './official-render.js?v=1';
import { TEMPLATES } from './official-templates.js?v=1';
import { makePdf, hasFont } from './official-pdf.js?v=1';
const API = '/admin/official-docs', CSS = '/assets/official-doc.css?v=1', KEEP = 'moood_official_draft_v1', PART = 400000;
const ST = { draft: 'مسودة', issued: 'ساري', superseded: 'حلّ محله أحدث', withdrawn: 'موقوف' };
const P = { plus: '<path d="M12 5v14M5 12h14"/>', copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>', send: '<path d="M21 3 10 14"/><path d="m21 3-7 18-4-7-7-4Z"/>', open: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>', pdf: '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8Z"/><path d="M14 3v5h5M12 11v6m-3-3 3 3 3-3"/>', edit: '<path d="M4 20h4L19 9l-4-4L4 16Z"/>', up: '<path d="m6 15 6-6 6 6"/>', down: '<path d="m6 9 6 6 6-6"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>', back: '<path d="M5 12h14M13 6l6 6-6 6"/>', search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>' };
const ic = n => `<svg class="of-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n]}</svg>`;
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Gaza' }).format(new Date());
const flat = v => String(v ?? '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
const store = { get() { try { return JSON.parse(localStorage.getItem(KEEP)); } catch { return null; } }, set(v) { try { v ? localStorage.setItem(KEEP, JSON.stringify(v)) : localStorage.removeItem(KEEP); } catch {} } };
let root, call, ctx, items = [], work = null, frame = null, timer = 0, filter = 'all', query = '', busy = false, fontHere = {};

const say = m => ctx.toast(m);
async function send(body, opt = {}) {
  try { return await call(opt.path || API, { method: 'POST', body: opt.raw ?? JSON.stringify(body), ...(opt.ms ? { signal: AbortSignal.timeout(opt.ms) } : {}) }); }
  catch (e) { say(e.name === 'TimeoutError' ? 'الشبكة بطيئة ولم يكتمل الإرسال' : e.message || 'تعذّر الحفظ'); return e.code === 'PENDING_APPROVAL' ? { pending: true } : null; }
}
export async function render(el, authFetch, context) {
  root = el; call = authFetch; ctx = context;
  if (work && root.querySelector('.of-edit')) return;
  if (work) return drawEditor();
  await load();
}
async function load() { items = (await call(API)).items; drawList(); }
const canWrite = () => !ctx.readOnly();

/* ---------- القائمة ---------- */
function drawList() {
  work = null; frame = null;
  const w = canWrite(), kept = w && store.get();
  root.innerHTML = `<div class="of"><header class="of-top"><div><h2>الإصدارات الرسمية</h2><p>سياسات وتعاميم وقرارات وخطابات بشعار المخيم، ولكل إصدار رابط وملف PDF.</p></div>${w ? `<button class="of-btn main" data-do="new">${ic('plus')} إصدار جديد</button>` : ''}</header>
  ${kept ? `<div class="of-note"><span>عندك تعديلات لم تُحفظ على «${esc(kept.c.title || 'وثيقة بدون عنوان')}».</span><button class="of-btn" data-do="resume">متابعة</button><button class="of-btn quiet" data-do="forget">تجاهل</button></div>` : ''}
  <section class="of-new" id="ofNew" ${items.length || kept ? 'hidden' : ''}><h3>اختر القالب</h3><div class="of-tpls">${TEMPLATES.map(t => `<button data-tpl="${t.key}"><b>${esc(t.name)}</b><span>${esc(t.hint)}</span></button>`).join('')}</div></section>
  ${items.length ? `<div class="of-bar"><label class="of-search">${ic('search')}<input type="search" id="ofQ" placeholder="ابحث بالعنوان أو الرقم" value="${esc(query)}" aria-label="بحث"></label><div class="of-tabs" role="group" aria-label="الحالة">${[['all', 'الكل'], ['issued', 'سارية'], ['draft', 'مسودات'], ['old', 'سابقة وموقوفة']].map(([k, l]) => `<button data-filter="${k}" aria-pressed="${filter === k}">${l}</button>`).join('')}</div></div><div class="of-list" id="ofList"></div>` : ''}</div>`;
  if (!w) root.querySelector('#ofNew').hidden = true;
  if (!items.length && !w) root.querySelector('.of').insertAdjacentHTML('beforeend', '<p class="of-empty">لم يصدر أي شيء بعد.</p>');
  root.querySelector('.of').addEventListener('click', onList);
  root.querySelector('#ofQ')?.addEventListener('input', e => { query = e.target.value; rows(); });
  if (items.length) rows();
}
function rows() {
  const q = flat(query).trim(), w = canWrite(), box = root.querySelector('#ofList');
  const list = items.filter(d => (filter === 'all' || (filter === 'old' ? ['superseded', 'withdrawn'].includes(d.status) : d.status === filter)) && (!q || flat(d.title + ' ' + d.ref + ' ' + KINDS[d.kind]?.[0]).includes(q)));
  box.innerHTML = list.map(d => { const live = d.status !== 'draft' && d.status !== 'withdrawn'; return `<article class="of-row" data-id="${d.id}"><div class="of-what"><span class="of-st ${d.status}">${ST[d.status]}</span><h3>${esc(d.title)}</h3><p>${[esc(KINDS[d.kind]?.[0]), d.ref && `<bdi>${esc(d.ref)}</bdi>`, d.edition > 1 ? `الإصدار ${d.edition}` : '', d.status === 'draft' ? 'آخر حفظ ' + new Date(d.updatedAt).toLocaleDateString('ar-EG-u-nu-latn') : `${d.views} مشاهدة`].filter(Boolean).join('، ')}</p></div>
  <div class="of-acts">${live ? `<button class="of-btn main" data-do="copy">${ic('copy')} نسخ الرابط</button><button class="of-btn" data-do="wa">${ic('send')} واتساب</button><a class="of-btn" href="${esc(d.url)}" target="_blank" rel="noopener">${ic('open')} فتح</a>${d.pdf ? `<a class="of-btn" href="${esc(d.url)}/pdf" target="_blank" rel="noopener">${ic('pdf')} PDF</a>` : ''}` : ''}
  ${w ? `${d.status === 'draft' ? `<button class="of-btn main" data-do="edit">${ic('edit')} متابعة الكتابة</button><button class="of-btn quiet" data-do="delete">حذف</button>` : ''}${live && ctx.role() === 'admin' && !d.pdf ? `<button class="of-btn" data-do="pdf">${ic('pdf')} تجهيز PDF</button>` : ''}${d.status !== 'draft' && !d.replacedBy ? `<button class="of-btn" data-do="revise">${ic('edit')} إصدار معدّل</button>` : ''}${d.status !== 'draft' ? `<button class="of-btn quiet" data-do="dup">نسخة كمسودة</button>` : ''}${live ? '<button class="of-btn quiet" data-do="withdraw">إيقاف الرابط</button>' : ''}${d.status === 'withdrawn' ? '<button class="of-btn" data-do="restore">إعادة تفعيل الرابط</button>' : ''}` : ''}</div></article>`; }).join('') || '<p class="of-empty">لا نتائج.</p>';
}
async function copyLink(url) { try { await navigator.clipboard.writeText(url); say('نُسخ الرابط'); } catch { prompt('انسخ الرابط', url); } }
const waLink = d => 'https://wa.me/?text=' + encodeURIComponent(`${d.title}\nإدارة مخيم أبو عريبان\n${d.url}`);
const fetchOne = async id => (await call(`${API}?id=${encodeURIComponent(id)}`)).item;
const start = (c, extra = {}) => { work = { id: crypto.randomUUID(), c: { lang: 'ar', font: 'arial', size: 14, num: 'article', to: '', intro: '', closing: '', cc: '', signName: '', signRole: '', sign2Name: '', sign2Role: '', effective: '', review: '', hijri: false, basmala: false, toc: false, sections: [], ...structuredClone(c), date: today() }, saved: false, dirty: false, ...extra }; drawEditor(); };
async function onList(e) {
  const b = e.target.closest('button'); if (!b || busy) return;
  if (b.dataset.tpl) { const t = TEMPLATES.find(x => x.key === b.dataset.tpl); store.set(null); return start(t.c); }
  if (b.dataset.filter) { filter = b.dataset.filter; root.querySelectorAll('[data-filter]').forEach(x => x.setAttribute('aria-pressed', x === b)); return rows(); }
  const act = b.dataset.do, d = items.find(x => x.id === b.closest('[data-id]')?.dataset.id);
  if (act === 'new') { const n = root.querySelector('#ofNew'); n.hidden = !n.hidden; return; }
  if (act === 'forget') { store.set(null); return drawList(); }
  if (act === 'resume') { work = { ...store.get(), dirty: true }; return drawEditor(); }
  if (!d) return;
  if (act === 'copy') return copyLink(d.url);
  if (act === 'wa') return void open(waLink(d), '_blank', 'noopener');
  busy = true; b.disabled = true;
  try {
    if (act === 'edit') { const x = await fetchOne(d.id); if (x.status !== 'draft') return void await load(); work = { id: x.id, c: x.content, saved: true, base: x.updatedAt, replaces: x.replaces, meta: x, dirty: false }; return drawEditor(); }
    if (act === 'revise') { const x = await fetchOne(d.id); return start(x.content, { replaces: d.id, from: d }); }
    if (act === 'dup') return start((await fetchOne(d.id)).content);
    if (act === 'pdf') { const x = await fetchOne(d.id); await pdfFor(x, t => { b.textContent = t; }); return void await load(); }
    if (act === 'withdraw' && !confirm(`إيقاف رابط «${d.title}»؟ من يفتحه سيرى أن الإدارة أوقفت الوثيقة، ويمكنك إعادة تفعيله.`)) return;
    if (act === 'delete' && !confirm(`حذف مسودة «${d.title}» نهائياً؟`)) return;
    if (['withdraw', 'restore', 'delete'].includes(act)) { const r = await send({ action: act, id: d.id, title: d.title }); if (r && !r.pending) { say({ withdraw: 'أُوقف الرابط', restore: 'عاد الرابط للعمل', delete: 'حُذفت المسودة' }[act]); await load(); } }
  } catch (err) { say(err.message || 'تعذّر تنفيذ العملية'); }
  finally { busy = false; if (b.isConnected) b.disabled = false; }
}

/* ---------- المحرر ---------- */
const field = (k, label, o = {}) => `<label class="of-f ${o.cls || ''}"><span>${label}</span>${o.area ? `<textarea dir="auto" data-k="${k}" rows="${o.area}">${esc(work.c[k])}</textarea>` : `<input ${o.type ? '' : 'dir="auto"'} data-k="${k}" type="${o.type || 'text'}" value="${esc(work.c[k])}">`}</label>`;
const pick = (k, label, opts) => `<label class="of-f"><span>${label}</span><select data-k="${k}">${opts.map(([v, l]) => `<option value="${v}" ${String(work.c[k]) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
const check = (k, label) => `<label class="of-c"><input type="checkbox" data-k="${k}" ${work.c[k] ? 'checked' : ''}> ${label}</label>`;
function drawEditor() {
  for (const [k, f] of Object.entries(FONTS)) fontHere[k] = !f.sys || hasFont(f.sys);
  const next = work.from ? work.from.edition + 1 : 0;
  root.innerHTML = `<div class="of of-edit" data-tab="write"><header class="of-top"><button class="of-btn quiet" data-do="close">${ic('back')} القائمة</button><h2>${work.from ? `الإصدار ${next} من ${esc(work.from.ref)}` : work.replaces ? 'إصدار معدّل' : 'إصدار جديد'}</h2><div class="of-go"><button class="of-btn" data-do="save">حفظ مسودة</button><button class="of-btn main" data-do="issue">إصدار ونشر الرابط</button></div></header>
  <div class="of-switch" role="group"><button data-tab="write" aria-pressed="true">الكتابة</button><button data-tab="view" aria-pressed="false">المعاينة</button></div>
  <div class="of-cols"><form class="of-form" onsubmit="return false">
   <p class="of-need" id="ofNeed" role="status"></p>
   <fieldset><legend>بيانات الوثيقة</legend><div class="of-g">${pick('kind', 'النوع', Object.entries(KINDS).map(([k, v]) => [k, v[0]]))}${pick('lang', 'اللغة', [['ar', 'العربية'], ['en', 'English']])}</div>${field('title', 'العنوان')}${field('to', 'موجّه إلى')}<div class="of-g">${field('date', 'تاريخ الإصدار', { type: 'date' })}${field('effective', 'يسري من (اختياري)', { type: 'date' })}${field('review', 'تاريخ المراجعة (اختياري)', { type: 'date' })}</div></fieldset>
   <fieldset><legend>النص</legend>${field('intro', 'المقدمة', { area: 5 })}<div id="ofSecs"></div><button type="button" class="of-btn" data-do="addsec">${ic('plus')} إضافة قسم</button>${field('closing', 'الخاتمة', { area: 2 })}</fieldset>
   <fieldset><legend>التوقيع</legend><div class="of-g">${field('signRole', 'الصفة')}${field('signName', 'الاسم')}${field('sign2Role', 'صفة ثانية (اختياري)')}${field('sign2Name', 'اسم ثانٍ (اختياري)')}</div>${field('cc', 'نسخة إلى (اختياري، كل جهة بسطر)', { area: 2 })}</fieldset>
   <fieldset><legend>الخط والشكل</legend><div class="of-g">${pick('font', 'الخط', Object.entries(FONTS).map(([k, f]) => [k, f.label + (fontHere[k] ? '' : ' (غير موجود على هذا الجهاز)')]))}${pick('size', 'حجم الخط', SIZES.map(s => [s, String(s)]))}${pick('num', 'ترقيم الأقسام', Object.entries(NUMBERING))}</div><p class="of-need" id="ofFont" role="status"></p><div class="of-checks">${check('basmala', 'البسملة')}${check('hijri', 'التاريخ الهجري')}${check('toc', 'فهرس المحتويات')}</div></fieldset>
  </form><div class="of-view"><iframe id="ofFrame" title="معاينة الوثيقة"></iframe></div></div></div>`;
  secs(); fontNote();
  const el = root.querySelector('.of-edit');
  el.addEventListener('click', onEdit); el.addEventListener('input', onInput);
  frame = root.querySelector('#ofFrame');
  frame.addEventListener('load', preview, { once: true });
  frame.srcdoc = `<!doctype html><html><head><meta charset="utf-8"><base href="${location.origin}/"><link rel="stylesheet" href="${CSS}"><style>html,body{margin:0;background:#dde3e9}.od-flow{display:none}.od-sheets{display:flex;flex-direction:column;align-items:center;gap:22px;padding:18px 0}.od-page{box-shadow:0 1px 8px #0b233b33;flex:none}</style></head><body></body></html>`;
  root.scrollIntoView?.({ block: 'start' });
}
function secs() {
  const modes = [['clauses', 'بنود مرقّمة'], ['bullets', 'نقاط'], ['text', 'نص عادي']];
  root.querySelector('#ofSecs').innerHTML = work.c.sections.map((s, i) => `<div class="of-sec" data-i="${i}"><div class="of-sech"><input dir="auto" data-s="h" value="${esc(s.h)}" placeholder="عنوان القسم" aria-label="عنوان القسم ${i + 1}"><select data-s="mode" aria-label="شكل القسم ${i + 1}">${modes.map(([v, l]) => `<option value="${v}" ${s.mode === v ? 'selected' : ''}>${l}</option>`).join('')}</select><span><button type="button" data-do="up" aria-label="نقل القسم للأعلى" ${i ? '' : 'disabled'}>${ic('up')}</button><button type="button" data-do="down" aria-label="نقل القسم للأسفل" ${i < work.c.sections.length - 1 ? '' : 'disabled'}>${ic('down')}</button><button type="button" data-do="delsec" aria-label="حذف القسم">${ic('x')}</button></span></div><textarea dir="auto" data-s="t" rows="${Math.min(9, Math.max(3, s.t.split('\n').length + 1))}" placeholder="كل سطر بند مستقل" aria-label="نص القسم ${i + 1}">${esc(s.t)}</textarea></div>`).join('');
}
function fontNote() {
  const f = FONTS[work.c.font], n = root.querySelector('#ofFont');
  n.textContent = fontHere[work.c.font] ? '' : `خط ${f.label} غير موجود على هذا الجهاز، فسيخرج ملف PDF بخط بديل قريب. لتحصل على الخط الأصلي أصدر الوثيقة من كمبيوتر ويندوز أو ماك.`;
}
function touched() { work.dirty = true; clearTimeout(timer); timer = setTimeout(() => { if (!work) return; store.set({ id: work.id, c: work.c, saved: work.saved, base: work.base, replaces: work.replaces, from: work.from, meta: work.meta }); preview(); }, 350); }
function onInput(e) {
  const t = e.target, i = t.closest('.of-sec')?.dataset.i;
  if (t.dataset.s) work.c.sections[i][t.dataset.s] = t.value;
  else if (t.dataset.k) { work.c[t.dataset.k] = t.type === 'checkbox' ? t.checked : t.dataset.k === 'size' ? Number(t.value) : t.value; if (t.dataset.k === 'font') fontNote(); }
  else return;
  touched();
}
const docOf = (c, m, status) => ({ c, ref: m?.ref || (work?.from?.ref ?? ''), edition: status === 'draft' && work?.from ? work.from.edition + 1 : m?.edition || 1, url: m?.url || '', qr: m?.qr, status });
async function layout(d) { // يرسم الوثيقة داخل الإطار ويعيد صفحاتها
  const doc = frame.contentDocument, a = attrs(d.c);
  const flow = doc.createElement('article'); flow.className = 'od od-flow'; flow.lang = a.lang; flow.dir = a.dir; flow.setAttribute('style', a.style); flow.innerHTML = headHtml() + flowHtml(d);
  const fam = FONTS[d.c.font]?.css || FONTS.arial.css;
  await Promise.all(['400', '700'].flatMap(w => ['أ', 'A'].map(t => doc.fonts.load(`${w} 16px ${fam}`, t)))).catch(() => {});
  doc.body.append(flow); const out = doc.createElement('div'), pages = paginate(flow, out, d); flow.remove();
  const y = doc.documentElement.scrollTop; doc.body.replaceChildren(out); fit(); doc.documentElement.scrollTop = y;
  return pages;
}
function fit() { const s = frame?.contentDocument?.querySelector('.od-sheets'); if (s && frame.clientWidth) s.style.zoom = Math.min(1, (frame.clientWidth - 24) / 794); }
addEventListener('resize', () => fit());
let run = 0;
async function preview() {
  if (!work || !frame?.contentDocument?.body) return;
  const mine = ++run, open = openFields(work.c), n = root.querySelector('#ofNeed');
  n.innerHTML = open.length ? `عبّي ${open.length === 1 ? 'هذه الخانة' : `هذه الخانات (${open.length})`} قبل الإصدار: ${open.slice(0, 6).map(x => `<bdi>${esc(x)}</bdi>`).join('، ')}${open.length > 6 ? '، …' : ''}` : '';
  if (mine === run) await layout(docOf(work.c, work.meta, 'draft'));
}
async function onEdit(e) {
  const b = e.target.closest('button'); if (!b || busy || !work) return;
  if (b.dataset.tab) { const el = root.querySelector('.of-edit'); el.dataset.tab = b.dataset.tab; el.querySelectorAll('.of-switch button').forEach(x => x.setAttribute('aria-pressed', x === b)); return fit(); }
  const act = b.dataset.do, S = work.c.sections, i = Number(b.closest('.of-sec')?.dataset.i);
  if (act === 'addsec') { S.push({ h: '', mode: 'clauses', t: '' }); secs(); root.querySelector('.of-sec:last-child input').focus(); return touched(); }
  if (act === 'up' || act === 'down') { const j = i + (act === 'up' ? -1 : 1); [S[i], S[j]] = [S[j], S[i]]; secs(); return touched(); }
  if (act === 'delsec') { if ((S[i].h || S[i].t) && !confirm('حذف هذا القسم؟')) return; S.splice(i, 1); secs(); return touched(); }
  if (act === 'close') { clearTimeout(timer); if (work.dirty && !confirm('في تعديلات لم تُحفظ على السحابة. تبقى على هذا الجهاز ويمكنك متابعتها لاحقاً. الرجوع للقائمة؟')) return; if (!work.dirty) store.set(null); busy = true; try { await load(); } catch (x) { say(x.message); } finally { busy = false; } return; }
  if (act !== 'save' && act !== 'issue') return;
  if (work.c.title.trim().length < 3) return say('اكتب عنوان الوثيقة');
  if (act === 'issue') {
    const open = openFields(work.c); if (open.length) { root.querySelector('#ofNeed').scrollIntoView({ block: 'center' }); return say(`عبّي الخانات الناقصة أولاً: ${open[0]}`); }
    if (!confirm(`إصدار «${work.c.title}» ونشرها على رابط؟ بعد الإصدار لا يتغير نصها، والتعديل يكون بإصدار جديد.${work.from ? ' الرابط السابق سيدل الناس على هذا الإصدار.' : ''}`)) return;
  }
  busy = true; clearTimeout(timer); const label = b.textContent; b.disabled = true; b.textContent = act === 'save' ? 'جارٍ الحفظ…' : 'جارٍ الإصدار…';
  const sent = JSON.stringify(work.c);
  try {
    const r = await send({ action: act, id: work.id, title: work.c.title, content: work.c, replaces: work.replaces || '', ...(work.saved ? { baseUpdatedAt: work.base } : {}) });
    if (!r) return;
    if (r.pending) { store.set(null); busy = false; return void await load(); }
    if (act === 'save') { Object.assign(work, { saved: true, base: r.item.updatedAt, meta: r.item, dirty: JSON.stringify(work.c) !== sent }); if (!work.dirty) store.set(null); say('حُفظت المسودة'); return void preview(); }
    store.set(null); await issued(r.item);
  } catch (x) { say(x.message || 'تعذّر الحفظ'); }
  finally { busy = false; if (b.isConnected) { b.disabled = false; b.textContent = label; } }
}
async function issued(item) {
  const box = document.createElement('div'); box.className = 'of-done'; box.setAttribute('role', 'status');
  box.innerHTML = `<h3>صدرت الوثيقة برقم ${esc(item.ref)}</h3><p>${esc(item.title)}، ${esc(dateText(item.content.date, 'ar'))}</p><input readonly dir="ltr" value="${esc(item.url)}" aria-label="رابط الوثيقة"><div class="of-acts"><button class="of-btn main" data-x="copy">${ic('copy')} نسخ الرابط</button><button class="of-btn" data-x="wa">${ic('send')} واتساب</button><a class="of-btn" href="${esc(item.url)}" target="_blank" rel="noopener">${ic('open')} فتح</a><span id="ofPdf">جارٍ تجهيز PDF…</span></div><button class="of-btn quiet" data-x="list">العودة للقائمة</button>`;
  root.querySelector('.of-form').replaceWith(box); root.querySelector('.of-go').remove(); root.querySelector('.of-top .quiet').remove(); root.querySelector('.of-switch')?.remove(); root.querySelector('.of-edit').dataset.tab = 'done';
  box.addEventListener('click', e => { const x = e.target.closest('[data-x]')?.dataset.x; if (x === 'copy') copyLink(item.url); if (x === 'wa') open(waLink(item), '_blank', 'noopener'); if (x === 'list') load().catch(err => say(err.message)); if (x === 'pdf') make(); });
  const s = box.querySelector('#ofPdf');
  work = null;
  const make = async () => { const ok = await pdfFor(item, t => { s.textContent = t; }); s.innerHTML = ok ? `<a class="of-btn" href="${esc(item.url)}/pdf" target="_blank" rel="noopener">${ic('pdf')} فتح PDF</a>` : `<button class="of-btn" data-x="pdf">${ic('pdf')} إعادة تجهيز PDF</button>`; };
  await make();
}
/* يصنع PDF على هذا الجهاز ويرفعه أجزاء */
async function pdfFor(item, tell) {
  try {
    if (!frame?.isConnected) { // من القائمة: إطار مخفي مؤقت
      frame = document.createElement('iframe'); frame.style.cssText = 'position:fixed;left:-3000px;top:0;width:900px;height:1200px;border:0'; frame.setAttribute('aria-hidden', 'true');
      const ready = new Promise(r => frame.addEventListener('load', r, { once: true })); frame.srcdoc = `<!doctype html><html><head><base href="${location.origin}/"><link rel="stylesheet" href="${CSS}"></head><body></body></html>`; root.append(frame); await ready;
    }
    const c = item.content, pages = await layout(docOf(c, item, 'issued'));
    const pdf = await makePdf(pages, { cssUrl: CSS, family: FONTS[c.font].css, title: c.title, author: 'إدارة مخيم أبو عريبان', lang: c.lang, onPage: (a, b) => tell(`تجهيز PDF: صفحة ${a} من ${b}`) });
    const b64 = await new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result.split(',')[1]); f.onerror = no; f.readAsDataURL(pdf); });
    const parts = Math.ceil(b64.length / PART);
    for (let i = 0; i < parts; i++) { tell(`رفع PDF: ${Math.round(i / parts * 100)}%`); if (!await send(null, { path: `${API}/pdf?id=${item.id}&part=${i}&parts=${parts}&size=${pdf.size}`, raw: b64.slice(i * PART, (i + 1) * PART), ms: 120000 })) return false; }
    return true;
  } catch (e) { console.error('official_pdf', e); say('الرابط يعمل، لكن تعذّر تجهيز ملف PDF على هذا الجهاز'); return false; }
}
