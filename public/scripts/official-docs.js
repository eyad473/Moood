/* الإصدارات الرسمية: ورقة رسمية فارغة تُكتب وتُنسَّق بحرية كبرنامج وورد، ثم تصدر برابط قصير وملف PDF بخطوط هذا الجهاز. */
import { KINDS, FONTS, SIZES, flowHtml, headHtml, topHtml, endHtml, attrs, paginate, dateText, cleanHtml, plain, esc } from './official-render.js?v=1';
import { makePdf, hasFont, savedArial, addArial, useArial, arialFaces } from './official-pdf.js?v=1';
const API = '/admin/official-docs', CSS = '/assets/official-doc.css?v=1', KEEP = 'moood_official_draft_v2', PART = 400000;
const ST = { draft: 'مسودة', issued: 'ساري', superseded: 'حلّ محله أحدث', withdrawn: 'موقوف' };
const P = { plus: '<path d="M12 5v14M5 12h14"/>', copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>', send: '<path d="M21 3 10 14"/><path d="m21 3-7 18-4-7-7-4Z"/>', open: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>', pdf: '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8Z"/><path d="M14 3v5h5M12 11v6m-3-3 3 3 3-3"/>', edit: '<path d="M4 20h4L19 9l-4-4L4 16Z"/>', right: '<path d="M4 6h16M10 10h10M4 14h16M10 18h10"/>', center: '<path d="M4 6h16M7 10h10M4 14h16M7 18h10"/>', left: '<path d="M4 6h16M4 10h10M4 14h16M4 18h10"/>', justify: '<path d="M4 6h16M4 10h16M4 14h16M4 18h16"/>', ol: '<path d="M4 6h11M4 12h11M4 18h11"/><path d="M19 4v4M18.5 11h2l-2 3h2M18.5 17h2v3h-2" stroke-width="1.4"/>', ul: '<path d="M4 6h11M4 12h11M4 18h11"/><path d="M20 6h.01M20 12h.01M20 18h.01" stroke-width="3"/>', indent: '<path d="M4 5h16M4 12h9M4 19h16M20 9l-3 3 3 3"/>', outdent: '<path d="M4 5h16M4 12h9M4 19h16M17 9l3 3-3 3"/>', table: '<rect x="3" y="5" width="18" height="14" rx="1"/><path d="M3 10h18M3 14.5h18M9 5v14M15 5v14"/>', undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>', redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>', pagebreak: '<path d="M5 3v6h14V3M5 21v-6h14v6M2 12h3M8 12h3M13 12h3M19 12h3"/>', erase: '<path d="m7 20-4-4L14 5l6 6-9 9ZM9 10l6 6M7 20h14"/>', line: '<path d="M3 12h18"/>', spacing: '<path d="M11 6h9M11 12h9M11 18h9M5 5v14M3 7l2-2 2 2M3 17l2 2 2-2"/>', gear: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>', back: '<path d="M5 12h14M13 6l6 6-6 6"/>', search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>' };
const ic = n => `<svg class="of-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n]}</svg>`;
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Gaza' }).format(new Date());
const flat = v => String(v ?? '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
const store = { get() { try { return JSON.parse(localStorage.getItem(KEEP)); } catch { return null; } }, set(v) { try { v ? localStorage.setItem(KEEP, JSON.stringify(v)) : localStorage.removeItem(KEEP); } catch {} } };
let root, call, ctx, items = [], work = null, frame = null, timer = 0, filter = 'all', query = '', busy = false, fontHere = {}, arial = {};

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
  root.innerHTML = `<div class="of"><header class="of-top"><div><h2>الإصدارات الرسمية</h2><p>اكتب ونسّق على ورقة المخيم الرسمية، ولكل إصدار رابط قصير وملف PDF.</p></div>${w ? `<button class="of-btn main" data-do="new">${ic('plus')} إصدار جديد</button>` : ''}</header>
  ${kept ? `<div class="of-note"><span>عندك تعديلات لم تُحفظ على «${esc(kept.c.title || 'وثيقة بدون عنوان')}».</span><button class="of-btn" data-do="resume">متابعة</button><button class="of-btn quiet" data-do="forget">تجاهل</button></div>` : ''}
  ${items.length ? `<div class="of-bar"><label class="of-search">${ic('search')}<input type="search" id="ofQ" placeholder="ابحث بالعنوان أو الرقم" value="${esc(query)}" aria-label="بحث"></label><div class="of-tabs" role="group" aria-label="الحالة">${[['all', 'الكل'], ['issued', 'سارية'], ['draft', 'مسودات'], ['old', 'سابقة وموقوفة']].map(([k, l]) => `<button data-filter="${k}" aria-pressed="${filter === k}">${l}</button>`).join('')}</div></div><div class="of-list" id="ofList"></div>` : ''}</div>`;
  if (!items.length) root.querySelector('.of').insertAdjacentHTML('beforeend', `<p class="of-empty">لم يصدر أي شيء بعد.${w ? ' اضغط «إصدار جديد» واكتب نصك على ورقة المخيم الرسمية.' : ''}</p>`);
  root.querySelector('.of').addEventListener('click', onList);
  root.querySelector('#ofQ')?.addEventListener('input', e => { query = e.target.value; rows(); });
  if (items.length) rows();
}
function rows() {
  const q = flat(query).trim(), w = canWrite(), box = root.querySelector('#ofList');
  const list = items.filter(d => (filter === 'all' || (filter === 'old' ? ['superseded', 'withdrawn'].includes(d.status) : d.status === filter)) && (!q || flat(d.title + ' ' + d.ref + ' ' + (KINDS[d.kind]?.[0] || '')).includes(q)));
  box.innerHTML = list.map(d => { const live = d.status !== 'draft' && d.status !== 'withdrawn'; return `<article class="of-row" data-id="${d.id}"><div class="of-what"><span class="of-st ${d.status}">${ST[d.status]}</span><h3>${esc(d.title)}</h3><p>${[d.kind && esc(KINDS[d.kind]?.[0]), d.ref && `<bdi>${esc(d.ref)}</bdi>`, d.edition > 1 ? `الإصدار ${d.edition}` : '', d.status === 'draft' ? 'آخر حفظ ' + new Date(d.updatedAt).toLocaleDateString('ar-EG-u-nu-latn') : `${d.views} مشاهدة`].filter(Boolean).join('، ')}</p></div>
  <div class="of-acts">${live ? `<button class="of-btn main" data-do="copy">${ic('copy')} نسخ الرابط</button><button class="of-btn" data-do="wa">${ic('send')} واتساب</button><a class="of-btn" href="${esc(d.direct)}" target="_blank" rel="noopener">${ic('open')} فتح</a>${d.pdf ? `<a class="of-btn" href="${esc(d.direct)}/pdf" target="_blank" rel="noopener">${ic('pdf')} PDF</a>` : ''}` : ''}
  ${w ? `${d.status === 'draft' ? `<button class="of-btn main" data-do="edit">${ic('edit')} متابعة الكتابة</button><button class="of-btn quiet" data-do="delete">حذف</button>` : ''}${live && ctx.role() === 'admin' && !d.pdf ? `<button class="of-btn" data-do="pdf">${ic('pdf')} تجهيز PDF</button>` : ''}${d.status !== 'draft' && !d.replacedBy ? `<button class="of-btn" data-do="revise">${ic('edit')} إصدار معدّل</button>` : ''}${d.status !== 'draft' ? `<button class="of-btn quiet" data-do="dup">نسخة كمسودة</button>` : ''}${live ? '<button class="of-btn quiet" data-do="withdraw">إيقاف الرابط</button>' : ''}${d.status === 'withdrawn' ? '<button class="of-btn" data-do="restore">إعادة تفعيل الرابط</button>' : ''}` : ''}</div></article>`; }).join('') || '<p class="of-empty">لا نتائج.</p>';
}
async function copyLink(url) { try { await navigator.clipboard.writeText(url); say('نُسخ الرابط'); } catch { prompt('انسخ الرابط', url); } }
const waLink = d => 'https://wa.me/?text=' + encodeURIComponent(`${d.title}\nإدارة مخيم أبو عريبان\n${d.url}`);
const fetchOne = async id => (await call(`${API}?id=${encodeURIComponent(id)}`)).item;
const BLANK = { lang: 'ar', kind: '', title: '', html: '', font: 'arial', size: 14, signName: '', signRole: '', sign2Name: '', sign2Role: '', hijri: true, basmala: true, showTitle: true, meta: true, verify: true };
const start = (c, extra = {}) => { work = { id: crypto.randomUUID(), c: { ...BLANK, ...structuredClone(c), date: today() }, saved: false, dirty: false, ...extra }; drawEditor(); };
async function onList(e) {
  const b = e.target.closest('button'); if (!b || busy) return;
  if (b.dataset.filter) { filter = b.dataset.filter; root.querySelectorAll('[data-filter]').forEach(x => x.setAttribute('aria-pressed', x === b)); return rows(); }
  const act = b.dataset.do, d = items.find(x => x.id === b.closest('[data-id]')?.dataset.id);
  if (act === 'new') { if (store.get() && !confirm('عندك وثيقة لم تُحفظ. تجاهلها والبدء بورقة جديدة؟')) return; store.set(null); return start({}); }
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
const field = (k, label, type = 'text') => `<label class="of-f"><span>${label}</span><input ${type === 'text' ? 'dir="auto"' : ''} data-k="${k}" type="${type}" value="${esc(work.c[k])}"></label>`;
const pick = (k, label, opts) => `<label class="of-f"><span>${label}</span><select data-k="${k}">${opts.map(([v, l]) => `<option value="${v}" ${String(work.c[k]) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
const check = (k, label) => `<label class="of-c"><input type="checkbox" data-k="${k}" ${work.c[k] ? 'checked' : ''}> ${label}</label>`;
const tool = (cmd, icon, label, val = '') => `<button type="button" data-cmd="${cmd}" ${val ? `data-val="${val}"` : ''} title="${label}" aria-label="${label}">${P[icon] ? ic(icon) : icon}</button>`;
const PAGE = (extra = '') => `<!doctype html><html><head><meta charset="utf-8"><base href="${location.origin}/"><link rel="stylesheet" href="${CSS}"><style>html,body{margin:0;background:#dde3e9}
.sheet{width:794px;max-width:100%;min-height:1123px;margin:18px auto;padding:42px 68px 50px;background:#fff;box-shadow:0 1px 8px #0b233b33}
.od-free{min-height:420px;outline:0;cursor:text}.od-free.empty:before{content:attr(data-ph);position:absolute;color:#7b8a99;pointer-events:none}.od-free:focus-within,.od-free:focus{outline:0}
.sheet [contenteditable=false]{user-select:none;-webkit-user-select:none}.sheet hr.pb{border:0;border-top:2px dashed #8c1515;margin:18px -40px;text-align:center}.sheet hr.pb:after{content:"صفحة جديدة";position:relative;top:-13px;padding:0 10px;background:#fff;color:#8c1515;font:12px Tahoma,sans-serif}
#out .od-sheets{display:flex;flex-direction:column;align-items:center;gap:22px;padding:18px 0}#out .od-page{box-shadow:0 1px 8px #0b233b33;flex:none}
@media(max-width:820px){.sheet{margin:0 auto;padding:20px 16px 40px;min-height:0}.sheet .od-head img{width:62px;height:67px}.sheet .od-org b{font-size:14.5px}.sheet .od-org span{font-size:12px}}
[hidden]{display:none!important}${extra}</style></head><body><div id="edit"></div><div id="out" hidden></div></body></html>`;

async function drawEditor() {
  arial = await savedArial(); if (!work) return;
  for (const [k, f] of Object.entries(FONTS)) fontHere[k] = !f.sys || (k === 'arial' && !!arial.regular) || hasFont(f.sys);
  root.innerHTML = `<div class="of of-edit"><header class="of-top"><button class="of-btn quiet" data-do="close">${ic('back')} القائمة</button><h2>${work.from ? `الإصدار ${work.from.edition + 1} من <bdi>${esc(work.from.ref)}</bdi>` : work.replaces ? 'إصدار معدّل' : 'إصدار جديد'}</h2><div class="of-go"><button class="of-btn" data-do="pages" aria-pressed="false">معاينة الصفحات</button><button class="of-btn" data-do="save">حفظ مسودة</button><button class="of-btn main" data-do="issue">إصدار الرابط</button></div></header>
  <div class="of-titlebar">${field('title', 'عنوان الإصدار')}<button class="of-btn" data-do="setup" aria-expanded="false" aria-controls="ofSet">${ic('gear')} ترويسة وتوقيع</button></div>
  <section class="of-set" id="ofSet" hidden><div class="of-g">${field('date', 'التاريخ', 'date')}${pick('kind', 'نوع يظهر فوق العنوان', Object.entries(KINDS).map(([k, v]) => [k, v[0]]))}${pick('lang', 'لغة الوثيقة', [['ar', 'العربية'], ['en', 'English']])}${pick('font', 'الخط الأساسي', Object.entries(FONTS).map(([k, f]) => [k, f.label]))}${pick('size', 'الحجم الأساسي', SIZES.map(x => [x, String(x)]))}</div>
   <div class="of-checks">${check('showTitle', 'العنوان')}${check('meta', 'الرقم المرجعي والتاريخ')}${check('hijri', 'التاريخ الهجري')}${check('basmala', 'البسملة')}${check('verify', 'رمز التحقق QR')}</div>
   <div class="of-g">${field('signRole', 'صفة الموقّع')}${field('signName', 'اسم الموقّع')}${field('sign2Role', 'صفة موقّع ثانٍ')}${field('sign2Name', 'اسم موقّع ثانٍ')}</div></section>
  <div class="of-font" id="ofFont"></div>
  <div class="of-tools" role="toolbar" aria-label="التنسيق">
   <div><select data-set="font" aria-label="الخط" title="الخط">${Object.entries(FONTS).map(([k, f]) => `<option value="${k}" ${k === work.c.font ? 'selected' : ''}>${esc(f.label)}${fontHere[k] ? '' : ' (غير موجود هنا)'}</option>`).join('')}</select><select data-set="size" aria-label="حجم الخط" title="حجم الخط">${SIZES.map(x => `<option ${x === work.c.size ? 'selected' : ''}>${x}</option>`).join('')}</select><select data-set="block" aria-label="نوع الفقرة" title="نوع الفقرة"><option value="p">نص</option><option value="h2">عنوان رئيسي</option><option value="h3">عنوان فرعي</option></select></div>
   <div>${tool('bold', '<b>B</b>', 'عريض')}${tool('italic', '<i>I</i>', 'مائل')}${tool('underline', '<u>U</u>', 'تحته خط')}<label class="of-color" title="لون النص"><span aria-hidden="true">أ</span><input type="color" data-set="color" value="#0b3a63" aria-label="لون النص"></label><label class="of-color hl" title="تظليل"><span aria-hidden="true">أ</span><input type="color" data-set="mark" value="#fff2a8" aria-label="تظليل النص"></label></div>
   <div>${tool('justifyRight', 'right', 'محاذاة لليمين')}${tool('justifyCenter', 'center', 'توسيط')}${tool('justifyLeft', 'left', 'محاذاة لليسار')}${tool('justifyFull', 'justify', 'ضبط الجانبين')}</div>
   <div>${tool('insertOrderedList', 'ol', 'ترقيم')}${tool('insertUnorderedList', 'ul', 'تعداد نقطي')}${tool('indent', 'indent', 'زيادة المسافة')}${tool('outdent', 'outdent', 'تقليل المسافة')}<select data-set="line" aria-label="تباعد الأسطر" title="تباعد الأسطر"><option value="">تباعد</option>${[1, 1.15, 1.5, 1.75, 2, 2.5].map(x => `<option>${x}</option>`).join('')}</select></div>
   <div>${tool('table', 'table', 'جدول')}${tool('insertHorizontalRule', 'line', 'خط فاصل')}${tool('pagebreak', 'pagebreak', 'صفحة جديدة')}</div>
   <div>${tool('undo', 'undo', 'تراجع')}${tool('redo', 'redo', 'إعادة')}${tool('removeFormat', 'erase', 'مسح التنسيق')}</div>
   <div class="of-tbl" id="ofTbl" hidden><button type="button" data-cmd="row+">سطر +</button><button type="button" data-cmd="col+">عمود +</button><button type="button" data-cmd="row-">حذف السطر</button><button type="button" data-cmd="col-">حذف العمود</button></div>
  </div>
  <div class="of-ask" id="ofAsk" hidden><span>جدول جديد:</span><label>أعمدة <input type="number" min="1" max="10" value="3"></label><label>أسطر <input type="number" min="1" max="60" value="4"></label><button type="button" class="of-btn main" data-cmd="maketable">إدراج</button></div>
  <div class="of-view"><iframe id="ofFrame" title="ورقة الكتابة"></iframe></div></div>`;
  fontNote();
  const el = root.querySelector('.of-edit');
  el.addEventListener('click', onEdit); el.addEventListener('input', onInput); el.addEventListener('change', onSet);
  el.querySelector('.of-tools').addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); }); // يبقى التحديد داخل الورقة
  frame = root.querySelector('#ofFrame'); frame.addEventListener('load', openSheet, { once: true }); frame.srcdoc = PAGE();
}
let edit = null, range = null;
const noFont = h => h.replace(/font-family:(?:&quot;[^&"]*&quot;|[^;"&])*;?\s*/g, '').replace(/ style=""/g, ''); // الملصوق يأخذ خط الوثيقة (Arial) ويبقى تنسيقه
async function openSheet() {
  const doc = frame.contentDocument, c = work.c;
  await useArial(doc, arial).catch(() => {}); if (!work) return;
  const sheet = doc.getElementById('edit'); sheet.className = 'od sheet';
  sheet.innerHTML = `${headHtml()}<div id="top" contenteditable="false"></div><div class="od-free" contenteditable="true" spellcheck="false" role="textbox" aria-multiline="true" aria-label="نص الوثيقة" data-ph="اكتب هنا، أو الصق من وورد…">${cleanHtml(c.html) || '<p><br></p>'}</div><div id="end" contenteditable="false"></div>`;
  edit = sheet.querySelector('.od-free');
  doc.execCommand('defaultParagraphSeparator', false, 'p'); doc.execCommand('styleWithCSS', false, true);
  edit.addEventListener('input', e => { if (/^insert(Text|Composition)/.test(e.inputType || '')) typing = {}; sizes(); taken(); });
  edit.addEventListener('pointerdown', () => { typing = {}; });
  edit.addEventListener('paste', e => {
    e.preventDefault(); const t = e.clipboardData, h = t.getData('text/html');
    const html = h ? noFont(cleanHtml(h.replace(/^[\s\S]*<!--StartFragment-->|<!--EndFragment-->[\s\S]*$/g, ''))).replace(/<p>(?:\s|&nbsp;)*<\/p>/g, '') : t.getData('text/plain').split(/\r?\n/).filter(x => x.trim()).map(x => `<p>${esc(x)}</p>`).join('');
    const one = html.match(/^<p[^>]*>((?:(?!<\/?p)[\s\S])*)<\/p>$/); doc.execCommand('insertHTML', false, one ? one[1] : html);
  });
  edit.addEventListener('drop', e => e.preventDefault());
  doc.addEventListener('selectionchange', () => { const s = doc.getSelection(); if (s.rangeCount && edit.contains(s.anchorNode)) { range = s.getRangeAt(0).cloneRange(); state(); } });
  range = null; head(); if (!c.html) root.querySelector('[data-k=title]').focus({ preventScroll: true });
}
function head() { // الترويسة والتوقيع حول النص
  const doc = frame.contentDocument, s = doc.getElementById('edit'), a = attrs(work.c), d = docOf(work.c, work.meta, 'draft'); if (!edit) return;
  s.lang = a.lang; s.dir = a.dir; s.setAttribute('style', a.style); doc.getElementById('top').innerHTML = topHtml(d); doc.getElementById('end').innerHTML = endHtml(d); edit.classList.toggle('empty', !plain(edit.innerHTML) && !edit.querySelector('table,hr,li'));
}
const taken = () => { work.c.html = edit.innerHTML; edit.classList.toggle('empty', !plain(work.c.html) && !edit.querySelector('table,hr,li')); touched(); };
let size = 0, typing = {}; // typing: خط وحجم اختيرا ولم يُكتب بهما بعد، حتى لا تضيعهما المحاذاة أو الترقيم
function sizes() { // أمر المتصفح يعرف 7 أحجام فقط، فنضع الحجم المطلوب بالنقطة مكان علامته
  if (!size) return;
  for (const e of edit.querySelectorAll('[style*="xxx-large"],font[size]')) { e.removeAttribute('size'); e.style.fontSize = size + 'pt'; e.querySelectorAll('[style*="font-size"]').forEach(x => { x.style.fontSize = ''; }); }
}
function focusSheet() { const s = frame.contentDocument.getSelection(); edit.focus({ preventScroll: true }); if (s.rangeCount && edit.contains(s.anchorNode)) return; if (range && edit.contains(range.startContainer)) { s.removeAllRanges(); s.addRange(range); } else { s.selectAllChildren(edit.lastElementChild || edit); s.collapseToEnd(); } }
/* عنصر كامل (جدول، خط، صفحة جديدة) يوضع بعد الفقرة الحالية أو مكانها إن كانت فارغة، ثم يقف المؤشر داخله أو بعده */
function place(html) {
  const doc = frame.contentDocument, s = doc.getSelection(); let at = s.anchorNode; while (at && at.parentNode !== edit) at = at.parentNode;
  const t = doc.createElement('div'); t.innerHTML = html; const n = t.firstElementChild; at ? at.after(n) : edit.append(n);
  if (at?.nodeName === 'P' && !at.textContent.trim()) at.remove();
  if (!n.nextElementSibling) { const p = doc.createElement('p'); p.innerHTML = '<br>'; n.after(p); }
  s.collapse(n.querySelector('td,th') || n.nextElementSibling, 0);
}
const cellNow = () => { const n = range?.startContainer; return (n?.nodeType === 1 ? n : n?.parentElement)?.closest?.('td,th'); };
function run(cmd, val) {
  if (!edit || root.querySelector('[data-do=pages]')?.getAttribute('aria-pressed') === 'true') return;
  const doc = frame.contentDocument; focusSheet();
  if ((cmd === 'font' || cmd === 'size') && doc.getSelection().isCollapsed) typing[cmd] = val;
  if (cmd === 'size') { size = Number(val); doc.execCommand('fontSize', false, 7); sizes(); }
  else if (cmd === 'font') doc.execCommand('fontName', false, FONTS[val].css);
  else if (cmd === 'block') doc.execCommand('formatBlock', false, val);
  else if (cmd === 'color') doc.execCommand('foreColor', false, val);
  else if (cmd === 'mark') doc.execCommand('hiliteColor', false, val);
  else if (cmd === 'line') { const g = doc.getSelection().getRangeAt(0); edit.querySelectorAll('p,h2,h3,li,td,th').forEach(e => { if (g.intersectsNode(e)) e.style.lineHeight = val; }); }
  else if (cmd === 'pagebreak') place('<hr class="pb">');
  else if (cmd === 'insertHorizontalRule') place('<hr>');
  else if (cmd === 'maketable') place(val);
  else if (/^(row|col)[+-]$/.test(cmd)) { const s = doc.getSelection(); if (s.rangeCount) range = s.getRangeAt(0).cloneRange(); grid(cmd); }
  else doc.execCommand(cmd, false, val || null);
  if (/^insert(Un)?[oO]rderedList$/.test(cmd)) { const s = doc.getSelection(), n = s.anchorNode, o = s.anchorOffset; edit.querySelectorAll(':scope > p > ol,:scope > p > ul').forEach(l => { const p = l.parentElement; p.replaceWith(...p.childNodes); }); if (n && edit.contains(n)) s.collapse(n, o); }
  if (cmd !== 'font' && cmd !== 'size' && doc.getSelection().isCollapsed) { if (typing.font) doc.execCommand('fontName', false, FONTS[typing.font].css); if (typing.size) { size = Number(typing.size); doc.execCommand('fontSize', false, 7); } }
  taken(); state(); for (const k in typing) root.querySelector(`.of-tools [data-set=${k}]`).value = typing[k];
}
function grid(cmd) {
  const td = cellNow(), tr = td?.parentElement, tb = td?.closest('table'); if (!tb) return; const i = td.cellIndex;
  if (cmd === 'row+') { const n = tr.cloneNode(true); n.querySelectorAll('td,th').forEach(x => { const c = frame.contentDocument.createElement('td'); c.innerHTML = '<br>'; if (x.colSpan > 1) c.colSpan = x.colSpan; x.replaceWith(c); }); tr.after(n); }
  if (cmd === 'row-') tb.rows.length > 1 ? tr.remove() : tb.remove();
  if (cmd === 'col+') for (const r of tb.rows) { const c = r.cells[Math.min(i, r.cells.length - 1)], n = c.cloneNode(false); n.innerHTML = '<br>'; c.after(n); }
  if (cmd === 'col-') { if (tr.cells.length > 1) for (const r of tb.rows) r.cells[i]?.remove(); else tb.remove(); }
  if (range && !edit.contains(range.startContainer)) range = null;
}
function state() { // أزرار الشريط تتبع مكان المؤشر
  const doc = frame?.contentDocument, box = root.querySelector('.of-tools'); if (!doc || !box || !edit) return;
  box.querySelectorAll('[data-cmd]').forEach(b => { if (/^(bold|italic|underline|justify\w+|insert(Un)?[oO]rderedList)$/.test(b.dataset.cmd)) { let on = false; try { on = doc.queryCommandState(b.dataset.cmd); } catch {} b.setAttribute('aria-pressed', on); } });
  const n = range?.startContainer, e = n?.nodeType === 1 ? n : n?.parentElement; if (!e || !edit.contains(e)) return;
  const cs = doc.defaultView.getComputedStyle(e), first = v => v.split(',')[0].replace(/"/g, '').trim();
  const f = Object.entries(FONTS).find(([, x]) => first(x.css) === first(cs.fontFamily)); if (f) box.querySelector('[data-set=font]').value = f[0];
  const z = box.querySelector('[data-set=size]'), pt = Math.round(parseFloat(cs.fontSize) * .75 * 2) / 2; z.value = SIZES.includes(pt) ? pt : ''; 
  box.querySelector('[data-set=block]').value = e.closest('h2') ? 'h2' : e.closest('h3') ? 'h3' : 'p'; box.querySelector('#ofTbl').hidden = !e.closest('td,th');
}
function fontNote() {
  const n = root.querySelector('#ofFont'); if (!n) return;
  n.className = 'of-font' + (fontHere.arial ? ' ok' : '');
  n.innerHTML = fontHere.arial ? `<span>خط Arial الأصلي ${arial.regular ? 'مضاف من ملفك' : 'موجود على هذا الجهاز'}، وسيظهر به ملف PDF وصفحات الرابط عند الجميع.</span>` : `<span>خط Arial الأصلي غير موجود على هذا الجهاز. أضف ملفه (arial.ttf ومعه arialbd.ttf للعريض) من كمبيوتر ويندوز، من المجلد C:\\Windows\\Fonts. يبقى على جهازك فقط.</span><label class="of-btn">إضافة ملف Arial<input type="file" accept=".ttf" multiple hidden></label>`;
}
function touched() { work.dirty = true; clearTimeout(timer); timer = setTimeout(() => { if (work) store.set({ id: work.id, c: work.c, saved: work.saved, base: work.base, replaces: work.replaces, from: work.from, meta: work.meta }); }, 500); }
function onInput(e) {
  const t = e.target; if (!t.dataset.k || !work) return;
  work.c[t.dataset.k] = t.type === 'checkbox' ? t.checked : t.dataset.k === 'size' ? Number(t.value) : t.value; head(); touched();
}
async function onSet(e) {
  const t = e.target;
  if (t.type === 'file') { try { arial = await addArial([...t.files]); fontHere.arial = !!arial.regular || fontHere.arial; await useArial(frame.contentDocument, arial); fontNote(); say('أُضيف خط Arial على هذا الجهاز'); } catch (x) { say(x.message || 'تعذّر قراءة ملف الخط'); t.value = ''; } return; }
  if (!t.dataset.set || !t.value) return;
  run(t.dataset.set, t.value); if (t.dataset.set === 'line') t.value = '';
}
const docOf = (c, m, status) => ({ c, ref: m?.ref || (work?.from?.ref ?? ''), edition: status === 'draft' && work?.from ? work.from.edition + 1 : m?.edition || 1, url: m?.url || '', qr: m?.qr, status });
const families = c => { const h = c.html.replace(/&quot;/g, '"'); return Object.entries(FONTS).filter(([k, f]) => k === c.font || h.includes(f.css)).map(([, f]) => f.css).join(','); };
async function layout(d) { // يوزّع الوثيقة على صفحات داخل الإطار ويعيدها
  const doc = frame.contentDocument, a = attrs(d.c);
  d = { ...d, c: { ...d.c, html: cleanHtml(d.c.html) } };
  const flow = doc.createElement('article'); flow.className = 'od od-flow'; flow.lang = a.lang; flow.dir = a.dir; flow.setAttribute('style', a.style); flow.innerHTML = headHtml() + flowHtml(d);
  await Promise.all([...new Set(families(d.c).match(/"OD \w+"|Arial/g))].flatMap(f => ['400', '700'].flatMap(w => ['أ', 'A'].map(t => doc.fonts.load(`${w} 16px ${f}`, t))))).catch(() => {});
  const out = doc.getElementById('out'), pages = paginate(flow, out, d); fit(); return pages;
}
function fit() { const s = frame?.contentDocument?.querySelector('#out .od-sheets'); if (s && frame.clientWidth) s.style.zoom = Math.min(1, (frame.clientWidth - 24) / 794); }
addEventListener('resize', () => fit());
async function view(on) {
  const doc = frame.contentDocument, b = root.querySelector('[data-do=pages]');
  if (on) await layout(docOf(work.c, work.meta, 'draft'));
  doc.getElementById('edit').hidden = on; doc.getElementById('out').hidden = !on; doc.documentElement.scrollTop = 0; fit();
  if (b) { b.setAttribute('aria-pressed', on); b.textContent = on ? 'رجوع للكتابة' : 'معاينة الصفحات'; } root.querySelector('.of-tools')?.classList.toggle('off', on);
}
async function onEdit(e) {
  const b = e.target.closest('button'); if (!b || busy || !work || !edit) return;
  if (b.dataset.cmd === 'table') { const a = root.querySelector('#ofAsk'); a.hidden = !a.hidden; if (!a.hidden) a.querySelector('input').focus(); return; }
  if (b.dataset.cmd === 'maketable') { const a = root.querySelector('#ofAsk'), [c, r] = [...a.querySelectorAll('input')].map((x, i) => Math.min(i ? 60 : 10, Math.max(1, Number(x.value) || 1))); a.hidden = true; const row = t => `<tr>${`<${t}><br></${t}>`.repeat(c)}</tr>`; return run('maketable', `<table><tbody>${row('th')}${row('td').repeat(r - 1)}</tbody></table>`); }
  if (b.dataset.cmd) return run(b.dataset.cmd, b.dataset.val);
  const act = b.dataset.do;
  if (act === 'setup') { const x = root.querySelector('#ofSet'); x.hidden = !x.hidden; return b.setAttribute('aria-expanded', !x.hidden); }
  if (act === 'pages') return view(b.getAttribute('aria-pressed') !== 'true');
  if (act === 'close') { clearTimeout(timer); if (work.dirty) store.set({ id: work.id, c: work.c, saved: work.saved, base: work.base, replaces: work.replaces, from: work.from, meta: work.meta }); else store.set(null); busy = true; try { await load(); } catch (x) { say(x.message); } finally { busy = false; } return; }
  if (act !== 'save' && act !== 'issue') return;
  if (work.c.title.trim().length < 2) { root.querySelector('[data-k=title]').focus(); return say('اكتب عنوان الإصدار'); }
  if (act === 'issue') {
    if (!plain(work.c.html)) return say('الورقة فارغة؛ اكتب نصك أولاً');
    if (!confirm(`إصدار «${work.c.title}» ونشره على رابط؟ بعد الإصدار لا يتغير نصه، والتعديل يكون بإصدار جديد.${work.from ? ' الرابط السابق سيدل الناس على هذا الإصدار.' : ''}`)) return;
  }
  busy = true; clearTimeout(timer); const label = b.textContent; b.disabled = true; b.textContent = act === 'save' ? 'جارٍ الحفظ…' : 'جارٍ الإصدار…';
  const sent = JSON.stringify(work.c);
  try {
    const r = await send({ action: act, id: work.id, title: work.c.title, content: work.c, replaces: work.replaces || '', ...(work.saved ? { baseUpdatedAt: work.base } : {}) });
    if (!r) return;
    if (r.pending) { store.set(null); busy = false; return void await load(); }
    if (act === 'save') { Object.assign(work, { saved: true, base: r.item.updatedAt, meta: r.item, dirty: JSON.stringify(work.c) !== sent }); if (!work.dirty) store.set(null); say('حُفظت المسودة'); return void head(); }
    store.set(null); await issued(r.item);
  } catch (x) { say(x.message || 'تعذّر الحفظ'); }
  finally { busy = false; if (b.isConnected) { b.disabled = false; b.textContent = label; } }
}
async function issued(item) {
  const box = document.createElement('div'); box.className = 'of-done'; box.setAttribute('role', 'status');
  box.innerHTML = `<h3>صدرت الوثيقة برقم <bdi>${esc(item.ref)}</bdi></h3><p>${esc(item.title)}، ${esc(dateText(item.content.date, 'ar'))}</p><input readonly dir="ltr" value="${esc(item.url)}" aria-label="رابط الوثيقة"><div class="of-acts"><button class="of-btn main" data-x="copy">${ic('copy')} نسخ الرابط</button><button class="of-btn" data-x="wa">${ic('send')} واتساب</button><a class="of-btn" href="${esc(item.direct)}" target="_blank" rel="noopener">${ic('open')} فتح</a><span id="ofPdf">جارٍ تجهيز PDF…</span></div><button class="of-btn quiet" data-x="list">العودة للقائمة</button>`;
  root.querySelector('.of-titlebar').replaceWith(box); root.querySelectorAll('.of-top,.of-set,.of-font,.of-tools,.of-ask').forEach(x => x.remove()); edit = null;
  box.addEventListener('click', e => { const x = e.target.closest('[data-x]')?.dataset.x; if (x === 'copy') copyLink(item.url); if (x === 'wa') open(waLink(item), '_blank', 'noopener'); if (x === 'list') load().catch(err => say(err.message)); if (x === 'pdf') make(); });
  const s = box.querySelector('#ofPdf');
  work = null;
  const make = async () => { const ok = await pdfFor(item, t => { s.textContent = t; }); s.innerHTML = ok ? `<a class="of-btn" href="${esc(item.direct)}/pdf" target="_blank" rel="noopener">${ic('pdf')} فتح PDF</a>` : `<button class="of-btn" data-x="pdf">${ic('pdf')} إعادة تجهيز PDF</button>`; };
  await make();
}
/* يصنع PDF على هذا الجهاز ويرفعه أجزاء */
async function pdfFor(item, tell) {
  try {
    if (!frame?.isConnected) { // من القائمة: إطار مخفي مؤقت
      frame = document.createElement('iframe'); frame.style.cssText = 'position:fixed;left:-3000px;top:0;width:900px;height:1200px;border:0'; frame.setAttribute('aria-hidden', 'true');
      const ready = new Promise(r => frame.addEventListener('load', r, { once: true })); frame.srcdoc = PAGE(); root.append(frame); await ready; arial = await savedArial(); await useArial(frame.contentDocument, arial).catch(() => {});
    }
    const c = item.content, pages = await layout(docOf(c, item, 'issued'));
    frame.contentDocument.getElementById('edit').hidden = true; frame.contentDocument.getElementById('out').hidden = false; frame.contentDocument.documentElement.scrollTop = 0; fit();
    const { blob: pdf, spans } = await makePdf(pages, { cssUrl: CSS, family: families(c), faces: await arialFaces(arial), title: c.title, author: 'إدارة مخيم أبو عريبان', lang: c.lang, onPage: (a, b) => tell(`تجهيز PDF: صفحة ${a} من ${b}`) });
    const b64 = await new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result.split(',')[1]); f.onerror = no; f.readAsDataURL(pdf); });
    const parts = Math.ceil(b64.length / PART);
    for (let i = 0; i < parts; i++) { tell(`رفع PDF: ${Math.round(i / parts * 100)}%`); if (!await send(null, { path: `${API}/pdf?id=${item.id}&part=${i}&parts=${parts}&size=${pdf.size}${i === parts - 1 ? '&pages=' + spans.map(x => x.join('-')).join(',') : ''}`, raw: b64.slice(i * PART, (i + 1) * PART), ms: 120000 })) return false; }
    return true;
  } catch (e) { console.error('official_pdf', e); say('الرابط يعمل، لكن تعذّر تجهيز ملف PDF على هذا الجهاز'); return false; }
}
