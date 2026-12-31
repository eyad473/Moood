/* استعلام عن الأسماء التي لها مساعدة — رفع كشف Excel، تحليله، مراجعته، اعتماده، والتحكم بظهوره في رابط الأهالي.
 * التحليل والمطابقة في aid-analyze.js (على الجهاز نفسه)، والحفظ في aid-lookup.js على الخادم. */
import { analyzeWorkbook, buildRegister, parseDelimited, statusOf, composeTitle, optionOf, nameKey, norm, idDigits, CATEGORIES, CATEGORY, ROLE_LABEL, ageText, showBirth } from './aid-analyze.js?v=2';
const API = '/admin/aid-lookup';
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Number(n || 0).toLocaleString('en-US');
const dayName = d => d ? new Date(d + 'T00:00:00Z').toLocaleDateString('ar-EG-u-nu-latn', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : '';
const clock = t => { if (!t) return ''; const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'صباحاً' : h < 16 ? 'ظهراً' : 'مساءً'}`; };
const when = t => t ? new Date(t).toLocaleString('ar-EG-u-nu-latn', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '';
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Gaza' }).format(new Date());
const NOMINEE_NOTE = 'اسمه ضمن المرشحين للدفعة القادمة، وسيُعلن موعد استلامه لاحقاً.';

const P = {
  shirt: '<path d="M8 3 3 6l2 4 2-1v12h10V9l2 1 2-4-5-3a4 4 0 0 1-8 0Z"/>', shoe: '<path d="M3 7v9a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1c0-2.5-2-3.5-5-4l-4-4-2 2c-2 1-4 .5-5-3Z"/><path d="M3 20h18"/>',
  bed: '<path d="M3 18V8M3 14h18v4M21 14a4 4 0 0 0-4-4h-6v4"/><circle cx="7" cy="11" r="1.7"/>', drop: '<path d="M12 3s6 6.4 6 11a6 6 0 0 1-12 0c0-4.6 6-11 6-11Z"/>',
  box: '<path d="m21 8-9-5-9 5 9 5 9-5Z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>', cash: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6.5 12h.01M17.5 12h.01"/>',
  tent: '<path d="M3.5 20 12 4l8.5 16"/><path d="m8.5 20 3.5-6 3.5 6"/><path d="M2 20h20"/>', bag: '<path d="M6 9a6 6 0 0 1 12 0v10a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2Z"/><path d="M9 4.5A3 3 0 0 1 12 2a3 3 0 0 1 3 2.5M9 14h6v7H9z"/>',
  bottle: '<path d="M9 3h6v3l1.5 3V20a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1V9L9 6Z"/><path d="M7.5 13h9"/>', pot: '<path d="M4 10h16v7a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3Z"/><path d="M2 10h20M8 6h8"/>', heart: '<path d="M12 20s-8-5-8-10.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.5C20 15 12 20 12 20Z"/>',
  med: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/>', sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>', gift: '<rect x="4" y="9" width="16" height="11" rx="1"/><path d="M4 13h16M12 9v11M12 9S8 9 8 6.5 11 4 12 9c1-5 4-5 4-2.5S12 9 12 9Z"/>',
  find: '<rect x="4" y="3" width="13" height="18" rx="2"/><path d="M8 8h5M8 12h2"/><circle cx="15.5" cy="15" r="3.5"/><path d="m18 17.5 3 3"/>',
  up: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>', link: '<path d="M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.6-5.6L12 7"/><path d="M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.6 5.6L12 17"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', alert: '<path d="M12 3 2 20h20Z"/><path d="M12 10v4M12 17h.01"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>', eyeoff: '<path d="M3 3l18 18M10 5.2A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3 3.7M6.5 6.5A17 17 0 0 0 2 12s3.5 7 10 7a10 10 0 0 0 5-1.3"/>',
  pause: '<circle cx="12" cy="12" r="9"/><path d="M10 9v6M14 9v6"/>', play: '<circle cx="12" cy="12" r="9"/><path d="m10.5 8.5 5 3.5-5 3.5Z"/>', trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>', edit: '<path d="M4 20h4L19 9l-4-4L4 16Z"/><path d="m13 7 4 4"/>',
  sheet: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 9h16M4 15h16M10 9v12"/>', back: '<path d="M5 12h14M13 6l6 6-6 6"/>', plus: '<path d="M12 5v14M5 12h14"/>', search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>', pin: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/>',
  cal: '<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>', users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 5a3.5 3.5 0 0 1 0 6.5M18 14.5a6.5 6.5 0 0 1 3.5 5.5"/>', msg: '<path d="M4 5h16v11H9l-5 4Z"/>'
};
const ic = (n, c = '') => `<svg class="al-i ${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || P.box}</svg>`;
const CAT_ICON = { winter_clothes: 'shirt', summer_clothes: 'shirt', eid_clothes: 'shirt', clothes: 'shirt', shoes: 'shoe', blankets: 'bed', hygiene: 'bottle', dignity: 'bag', diapers: 'heart', baby_milk: 'bottle', flour: 'box', bread: 'box', vegetables: 'box', meat: 'box', meals: 'pot', food: 'box', cash: 'cash', shelter: 'tent', water: 'drop', kitchen: 'pot', school: 'bag', toys: 'gift', orphans: 'heart', medical: 'med', solar: 'sun', gas: 'pot', other: 'gift' };

/* ---------- قراءة الملف ---------- */
let excel;
function loadExcel() {
  return excel ||= new Promise((ok, no) => {
    if (globalThis.ExcelJS?.Workbook) return ok(globalThis.ExcelJS);
    const s = document.createElement('script'); s.src = new URL('../assets/vendor/exceljs-4.4.0.min.js', import.meta.url).href;
    s.onload = () => globalThis.ExcelJS?.Workbook ? ok(globalThis.ExcelJS) : no(Error('تعذّر تشغيل قارئ Excel')); s.onerror = () => { s.remove(); no(Error('تعذّر تحميل قارئ Excel؛ تحقّق من الاتصال')); }; document.head.append(s);
  }).catch(e => { excel = undefined; throw e; });
}
function cellValue(c) {
  let v = c.value;
  if (c.isMerged && c.master && c.master !== c) { if (c.master.col !== c.col) return ''; v = c.master.value; } // دمج عمودي: القيمة لكل سطر، ودمج أفقي: مرة واحدة
  if (v && typeof v === 'object' && !(v instanceof Date)) v = v.richText ? v.richText.map(x => x.text).join('') : v.result !== undefined ? v.result : v.text !== undefined ? (v.text?.richText ? v.text.richText.map(x => x.text).join('') : v.text) : v.error ? '' : '';
  return v ?? '';
}
export async function readFile(file) {
  if (file.size > 12 * 1024 * 1024) throw Error('الملف أكبر من 12 ميغابايت');
  const buf = await file.arrayBuffer(), sig = new Uint8Array(buf.slice(0, 4)), hidden = [];
  if (sig[0] === 0x50 && sig[1] === 0x4b) {
    const X = await loadExcel(), wb = new X.Workbook();
    try { await wb.xlsx.load(buf); } catch { throw Error('هذا الملف ليس كشف Excel سليم'); }
    const sheets = [];
    wb.eachSheet(ws => {
      const rows = []; const w = Math.min(ws.columnCount, 60);
      ws.eachRow({ includeEmpty: true }, (r, i) => { if (i > 12000) return; const a = []; for (let c = 1; c <= w; c++) a.push(cellValue(r.getCell(c))); rows[i - 1] = a; });
      for (let i = 0; i < rows.length; i++) rows[i] ||= [];
      if (!rows.some(r => r.some(x => x !== ''))) return;
      if (ws.state && ws.state !== 'visible') hidden.push(ws.name); else sheets.push({ name: ws.name, rows });
    });
    if (!sheets.length) throw Error('الملف فارغ');
    return { fileName: file.name, sheets, hidden };
  }
  if (sig[0] === 0xd0 && sig[1] === 0xcf) throw Error('هذا ملف Excel قديم (xls). افتحه واحفظه بصيغة xlsx ثم ارفعه.');
  if (sig[0] === 0x25 && sig[1] === 0x50) throw Error('هذا ملف PDF. ارفع الكشف بصيغة Excel أو الصق الأسماء.');
  let t = new TextDecoder('utf-8').decode(buf); if (t.includes('\ufffd')) t = new TextDecoder('windows-1256').decode(buf);
  if (/<table/i.test(t)) { // «xls» الذي تصدّره بعض المواقع هو صفحة HTML
    const d = new DOMParser().parseFromString(t, 'text/html');
    return { fileName: file.name, hidden, sheets: [...d.querySelectorAll('table')].map((tb, i) => ({ name: 'جدول ' + (i + 1), rows: [...tb.rows].map(r => [...r.cells].map(c => c.textContent.trim())) })) };
  }
  if (!/\.(csv|txt|tsv)$/i.test(file.name)) throw Error('الصيغ المقبولة: Excel (xlsx) أو CSV');
  return { fileName: file.name, hidden, sheets: [{ name: 'CSV', rows: parseDelimited(t) }] };
}

/* يبقى الكشف الذي تراجعه إذا انتقلت لقسم آخر ورجعت (بالذاكرة فقط، ولنفس الحساب). */
let work = null;

export async function render(root, api, ctx) {
  const say = m => ctx.toast(m), ro = () => ctx.readOnly(), manager = () => ctx.role() === 'manager';
  if (work && work.owner !== ctx.owner()) work = null;
  root.innerHTML = '<div class="al" dir="rtl"></div>';
  const host = root.firstElementChild, S = { items: null, err: '', lookups: 0 };
  let reg = null;
  const register = () => reg ||= buildRegister(ctx.rows());
  const link = c => location.origin + '/aid' + (c ? '?c=' + c : '');

  /* هوية الفرد وميلاده وعمره من السجل، وإلا من الكشف نفسه */
  function facts(x) {
    if (x.whole) return { id: '', birth: '', age: '' };
    const R = register(), key = nameKey(x.name), same = x.person ? [] : (R.byFamily.get(x.family) || []).filter(p => nameKey(p.name) === key), p = x.person ? R.byPerson.get(x.person) : same.length === 1 ? same[0] : null;
    const birth = p?.birth || x.birth || (p?.year ? String(p.year) : ''); return { id: x.person || p?.pid || '', birth, age: ageText(birth, today()) };
  }
  const factLine = x => { const f = facts(x); return f.id || f.birth ? `<span class="al-facts">${f.id ? `<span>الهوية <bdi>${esc(f.id)}</bdi></span>` : ''}${f.birth ? `<span>الميلاد <bdi>${esc(showBirth(f.birth))}</bdi></span>` : ''}${f.age ? `<span>العمر ${f.age}</span>` : ''}</span>` : ''; };

  async function load() { try { const r = await api(API, { method: 'GET' }); S.items = r.items || []; S.lookups = r.lookups || 0; S.err = ''; } catch (e) { S.err = e.message || 'تعذّر التحميل'; } if (!work && host.isConnected) drawList(); }
  /* كل تعديل يمر من هنا؛ تعديل مدير المخيم يصبح طلباً للحساب الرئيسي. */
  async function send(body, title) {
    try { return await api(API, { method: 'POST', body: JSON.stringify({ ...body, title }) }); }
    catch (e) { if (e.code === 'PENDING_APPROVAL') { say(e.message || 'أُرسل طلبك للإدارة للموافقة'); return { pending: true }; } say(e.message || 'تعذّر الحفظ'); if (e.code === 'CONFLICT') { work = null; drawList(); await load(); } return null; }
  }

  /* ---------- القائمة ---------- */
  const STATUS = { draft: ['مسودة', 'soft'], approved: ['معتمد', 'ok'], disabled: ['منتهي', 'off'] };
  function pill(c) { if (c.status === 'approved' && !c.visible || c.status === 'disabled' && !c.visible) return `<span class="al-pill off">${ic('eyeoff')}مخفي عن الأهالي</span>`; const [l, k] = STATUS[c.status]; return `<span class="al-pill ${k}">${c.status === 'approved' ? ic('check') : c.status === 'disabled' ? ic('pause') : ic('edit')}${l}${c.status === 'approved' ? ' وظاهر للأهالي' : ''}</span>`; }
  function drawList() {
    const it = S.items || [], live = it.filter(c => c.status === 'approved' && c.visible), sum = k => live.reduce((s, c) => s + c[k], 0);
    host.innerHTML = `
    <header class="al-hero"><div class="al-hero-top"><span class="al-mark">${ic('find')}</span><div><h2>استعلام عن الأسماء التي لها مساعدة</h2><p>ارفع كشف المساعدة، راجعه واعتمده، والأهالي بيستعلموا من رابطهم برقم هوية رب الأسرة.</p></div></div>
      <div class="al-stats"><div><span>كشوف ظاهرة الآن</span><b>${fmt(live.length)}</b></div><div class="ok"><span>استلام مؤكد</span><b>${fmt(sum('confirmed'))}</b></div><div class="nom"><span>مرشحون</span><b>${fmt(sum('nominated'))}</b></div><div><span>استعلامات الأهالي</span><b>${S.items ? fmt(S.lookups) : '…'}</b></div></div>
      <div class="al-hero-acts">${ro() ? '' : `<button class="al-btn gold" data-a="new">${ic('up')}رفع كشف جديد</button>`}<button class="al-btn glass" data-a="copylink">${ic('link')}نسخ رابط الأهالي</button><a class="al-btn glass" href="${esc(link())}" target="_blank" rel="noopener">${ic('eye')}فتح صفحة الأهالي</a></div>
      ${ro() ? '<p class="al-hint">عرض فقط — الرفع والاعتماد من الحساب الرئيسي.</p>' : manager() ? '<p class="al-hint">كل إجراء منك يصل للحساب الرئيسي كطلب موافقة.</p>' : ''}
    </header>
    ${S.err ? `<div class="al-note bad">${ic('alert')}<span>${esc(S.err)}</span><button class="al-btn" data-a="reload">إعادة المحاولة</button></div>` : ''}
    ${S.items === null && !S.err ? '<div class="fu-spinner" role="status" aria-label="تحميل"></div>' : it.length ? `<div class="al-list">${it.map(card).join('')}</div>` : S.err ? '' : `<div class="al-empty">${ic('sheet')}<b>لا يوجد كشوف بعد</b><span>ارفع أول كشف Excel، والنظام بيعرف العنوان والجهة والأسماء لحاله.</span></div>`}`;
  }
  function card(c) {
    const e = !ro(), total = c.confirmed + c.nominated, pct = total ? Math.round(c.confirmed / total * 100) : 0;
    return `<article class="al-card ${c.status}${c.visible ? '' : ' hid'}" data-id="${esc(c.id)}">
      <div class="al-card-top"><span class="al-cat">${ic(CAT_ICON[c.category])}</span><div class="al-card-t"><h3>${esc(c.title)}</h3><small>${c.date ? `${ic('cal')}${esc(dayName(c.date))}${c.time ? '، ' + clock(c.time) : ''}` : 'بدون موعد محدد'}</small></div></div>
      ${pill(c)}
      <div class="al-meter" role="img" aria-label="${c.confirmed} مؤكد و${c.nominated} مرشح"><i style="width:${pct}%"></i></div>
      <div class="al-nums"><span class="ok"><b>${fmt(c.confirmed)}</b> استلام مؤكد</span>${c.received ? `<span><b>${fmt(c.received)}</b> استلموا</span>` : ''}<span class="nom"><b>${fmt(c.nominated)}</b> مرشح</span><span><b>${fmt(c.families)}</b> عائلة</span></div>
      ${c.pending ? `<div class="al-note warn">${ic('alert')}<span>${fmt(c.pending)} اسم يحتاج مراجعة قبل الاعتماد</span></div>` : ''}
      <small class="al-by">${c.approvedAt ? `اعتمده ${esc(c.approvedBy)} · ${esc(when(c.approvedAt))}` : `رفعه ${esc(c.createdBy)} · ${esc(when(c.createdAt))}`}</small>
      <div class="al-acts"><button class="al-btn main" data-a="open">${ic('users')}${e ? 'الأسماء والتعديل' : 'عرض الأسماء'}</button>
      ${e ? `${c.status === 'draft' ? `<button class="al-btn go" data-a="approve">${ic('check')}اعتماد ونشر</button>` : `
        ${c.confirmed ? `<button class="al-btn go" data-a="receive">${ic('check')}تسجيل الاستلام</button>` : ''}
        ${c.status === 'approved' ? `<button class="al-btn" data-a="share">${ic('msg')}نص للنشر</button>` : ''}
        <button class="al-btn" data-a="${c.visible ? 'hide' : 'show'}">${ic(c.visible ? 'eyeoff' : 'eye')}${c.visible ? 'إخفاء عن الرابط' : 'إظهار في الرابط'}</button>
        <button class="al-btn" data-a="${c.status === 'approved' ? 'disable' : 'enable'}">${ic(c.status === 'approved' ? 'pause' : 'play')}${c.status === 'approved' ? 'إنهاء الحملة' : 'إعادة تفعيل'}</button>`}
        ${c.nominated && c.status === 'approved' ? `<button class="al-btn" data-a="promote">${ic('check')}تأكيد المرشحين</button>` : ''}
        <button class="al-btn danger" data-a="delete">${ic('trash')}حذف</button>` : ''}</div></article>`;
  }
  const shareText = c => `*${c.title}*\n${c.date ? `\nالموعد: ${dayName(c.date)}${c.time ? ' الساعة ' + clock(c.time) : ''}` : ''}${c.place ? `\nالمكان: ${c.place}` : ''}\n\nللاستعلام عن الأسماء ادخلوا الرابط واكتبوا رقم هوية رب الأسرة:\n${link(c.code)}\n\nإدارة مخيم أبو عريبان`;
  async function copy(t, ok) { try { await navigator.clipboard.writeText(t); say(ok); } catch { sheet('انسخ النص', `<textarea class="al-in" rows="9" readonly>${esc(t)}</textarea>`, ''); } }
  async function listAct(a, id) {
    const c = S.items?.find(x => x.id === id);
    if (a === 'new') return drawUpload();
    if (a === 'reload') { S.err = ''; S.items = null; drawList(); return load(); }
    if (a === 'copylink') return copy(link(), 'تم نسخ رابط الأهالي');
    if (!c) return;
    if (a === 'open') return openSaved(c);
    if (a === 'receive') return openReceive(c);
    if (a === 'share') return copy(shareText(c), 'تم نسخ النص، الصقه في مجموعة الواتساب');
    const Q = {
      approve: ['اعتماد ونشر', `سيظهر الكشف في رابط الأهالي فوراً: ${fmt(c.confirmed)} استلام مؤكد و${fmt(c.nominated)} مرشح.`, 'اعتماد ونشر', 'go', { action: 'approve' }, 'تم اعتماد الكشف ونشره للأهالي'],
      hide: ['إخفاء عن رابط الأهالي', 'الحملة لن تظهر للأهالي نهائياً، وتبقى محفوظة عندك ويمكن إظهارها لاحقاً.', 'إخفاء', '', { action: 'visible', visible: false }, 'تم إخفاء الكشف عن الأهالي'],
      show: null, enable: null,
      disable: ['إنهاء الحملة', 'يتوقف الاستعلام عن الأسماء، ويظهر للأهالي عنوان الحملة فقط مع كلمة «انتهت».', 'إنهاء الحملة', '', { action: 'disable' }, 'تم إنهاء الحملة'],
      promote: ['تأكيد المرشحين', `سيتحول ${fmt(c.nominated)} مرشح إلى «استلام مؤكد». استعملها لما توصل دفعتهم.<br>${c.nomineeDate ? `موعد الكشف بيصير موعدهم: <b>${esc(dayName(c.nomineeDate))}${c.nomineeTime ? '، ' + clock(c.nomineeTime) : ''}</b>.` : `<b>انتبه:</b> رح يظهرلهم موعد الكشف الحالي (${c.date ? esc(dayName(c.date)) : 'بدون موعد'}). إذا موعدهم غيره، اكتبه أول في «موعد المرشحين» من «الأسماء والتعديل».`}`, 'تأكيد المرشحين', 'go', { action: 'promote' }, 'صار المرشحون «استلام مؤكد»'],
      delete: ['حذف الكشف نهائياً', `سيُحذف «${esc(c.title)}» وكل أسمائه (${fmt(c.confirmed + c.nominated)}) ولا يمكن استرجاعه. إذا بدك تحتفظ فيه، أخفه بدل الحذف.`, 'حذف نهائي', 'danger', { action: 'delete' }, 'تم حذف الكشف']
    }[a];
    const body = Q ? Q[4] : a === 'show' ? { action: 'visible', visible: true } : { action: 'enable' };
    if (Q && !(await ask(Q[0], Q[1], Q[2], Q[3]))) return;
    const r = await send({ ...body, id, baseUpdatedAt: c.updatedAt }, (Q ? Q[0] : a === 'show' ? 'إظهار كشف' : 'تفعيل حملة') + ': ' + c.title);
    if (!r || r.pending) return;
    say(Q ? Q[5] : a === 'show' ? 'الكشف ظاهر للأهالي' : 'عادت الحملة للعمل');
    if (r.deleted) S.items = S.items.filter(x => x.id !== id); else if (r.item) S.items = S.items.map(x => x.id === id ? r.item : x);
    drawList();
  }

  /* ---------- رفع كشف ---------- */
  function drawUpload(err = '') {
    host.innerHTML = `${bar('رفع كشف جديد')}
      <label class="al-drop" data-drop>${ic('up', 'big')}<b>اختر ملف Excel أو اسحبه هنا</b><span>أي ترتيب للأعمدة. النظام بيعرف لحاله الأسماء والهويات والمؤكد والمرشح.</span><input type="file" accept=".xlsx,.xlsm,.csv,.txt,.xls" data-file></label>
      ${err ? `<div class="al-note bad">${ic('alert')}<span>${esc(err)}</span></div>` : ''}
      <details class="al-box"><summary>${ic('sheet')}أو الصق الأسماء من رسالة أو جدول</summary><textarea class="al-in" rows="7" data-paste placeholder="كسوة شتوية مقدمة من اليونيسف&#10;اسم الطفل    رقم هوية الطفل    هوية رب الأسرة    الحالة"></textarea><button class="al-btn main" data-a="paste">تحليل النص</button></details>`;
    const drop = host.querySelector('[data-drop]');
    for (const [e, on] of [['dragover', 1], ['dragleave', 0], ['drop', 0]]) drop.addEventListener(e, x => { x.preventDefault(); drop.classList.toggle('over', !!on); if (e === 'drop' && x.dataTransfer.files[0]) take(x.dataTransfer.files[0]); });
  }
  async function take(file) { host.innerHTML = `${bar('رفع كشف جديد')}<div class="al-reading">${ic('find', 'big')}<b>أحلّل الكشف وأطابقه مع سجل المخيم…</b><i></i></div>`; await new Promise(r => setTimeout(r, 60)); try { await analyse(await readFile(file)); } catch (e) { console.error('aid analyse', e); drawUpload(e.message || 'تعذّرت قراءة الملف'); } }
  async function analyse(src, roles = null) {
    if (!ctx.rows()?.length) throw Error('سجل العائلات لم يُحمّل بعد؛ انتظر قليلاً وأعد المحاولة');
    reg = null;
    const r = analyzeWorkbook({ fileName: src.fileName, sheets: src.sheets, register: register(), today: today(), roles });
    if (!r.rows.length && !roles) throw Error('لم أجد أسماء أو أرقام هوية في هذا الملف');
    const m = r.meta, keep = roles && work?.camp;
    if (src.hidden?.length) r.notes.push(`في الملف أوراق مخفية لم تُقرأ: ${src.hidden.join('، ')}`);
    work = { owner: ctx.owner(), id: null, newId: work?.newId && roles ? work.newId : crypto.randomUUID(), src, tables: r.tables, roles, notes: r.notes, meta: m, rows: r.rows, filter: '', q: '', max: 60,
      camp: keep || { title: m.title, category: m.category || 'other', donor: m.donor, date: m.date, time: m.time, place: m.place, note: '', nomineeNote: NOMINEE_NOTE, nomineeDate: '', nomineeTime: '', sourceFile: src.fileName } };
    if (work.rows.some(x => x.status === 'error' || x.status === 'review')) work.filter = 'fix';
    drawEditor();
    if (!roles && (!m.category || !m.donor)) aiHelp(work);
  }
  /* العنوان غامض؟ نسأل الذكاء الاصطناعي عن التصنيف والجهة فقط، ونعرضه كاقتراح. */
  async function aiHelp(w) {
    const t = [...w.meta.lines.slice(0, 5).filter(x => x.length < 140), ...w.tables.flatMap(x => x.header).slice(0, 12)].join(' | ');
    try {
      const { ai } = await api(API + '?ai=' + encodeURIComponent(t.slice(0, 600)), { method: 'GET' });
      if (!ai || work !== w || w.id) return; let hit = false;
      if (!w.meta.category && ai.category && w.camp.category === 'other') { w.camp.category = ai.category; hit = true; }
      if (!w.meta.donor && ai.donor && !w.camp.donor) { w.camp.donor = ai.donor; hit = true; }
      if (hit) { if (!w.camp.title || !w.titleEdited) w.camp.title = composeTitle(w.camp.category, w.camp.donor); w.aiHint = true; drawEditor(); }
    } catch {}
  }
  async function openSaved(c) {
    host.innerHTML = `${bar(c.title)}<div class="fu-spinner" role="status" aria-label="تحميل"></div>`;
    try {
      const r = await api(API + '?id=' + encodeURIComponent(c.id), { method: 'GET' });
      const rows = r.rows.map(x => { const o = { ...x, warn: x.review ? (x.issue || 'يحتاج مراجعة').split(' • ') : [], reason: x.excluded ? x.issue : '', options: [] }; o.status = ro() && !x.family ? (x.excluded ? 'out' : 'ok') : statusOf(o); return o; });
      const { title, category, donor, date, time, place, note, nomineeNote, nomineeDate, nomineeTime, sourceFile } = r.item;
      work = { owner: ctx.owner(), id: c.id, item: r.item, rows, notes: [], tables: null, camp: { title, category, donor, date, time, place, note, nomineeNote, nomineeDate, nomineeTime, sourceFile }, filter: '', q: '', max: 60 };
      for (const x of rows) x.base = pack(x); work.campBase = JSON.stringify(work.camp); drawEditor();
    } catch (e) { say(e.message || 'تعذّر فتح الكشف'); work = null; drawList(); }
  }

  /* ---------- المراجعة ---------- */
  const bar = t => `<div class="al-bar"><button class="al-btn ghost" data-a="back">${ic('back')}رجوع</button><h2>${esc(t)}</h2></div>`;
  const pack = x => JSON.stringify(out(x));
  const out = x => ({ n: x.n, family: x.family, person: x.person, name: x.name, headName: x.headName, whole: x.whole, state: x.state, batch: x.batch, size: x.size, qty: x.qty, excluded: x.excluded, review: x.status === 'review', birth: x.birth || '', issue: x.excluded ? x.reason : x.status === 'review' ? x.warn.join(' • ').slice(0, 300) : '', inCamp: x.inCamp });
  const cnt = f => work.rows.filter(f).length;
  const FILTERS = [['', 'الكل', x => !x.excluded], ['fix', 'يحتاج مراجعة', x => x.status === 'error' || x.status === 'review'], ['c', 'استلام مؤكد', x => !x.excluded && x.state === 'confirmed'], ['n', 'مرشحون', x => !x.excluded && x.state === 'nominated'], ['out', 'مستبعد', x => x.excluded]];
  function shown() { const f = FILTERS.find(x => x[0] === work.filter)[2], q = nameKey(work.q), d = idDigits(work.q); return work.rows.filter(x => f(x) && (!work.q.trim() || d && (x.family.includes(d) || x.person?.includes(d)) || q && nameKey(x.name + ' ' + x.headName).includes(q))); }
  const odd = t => t && (t < '06:00' || t >= '18:00') ? `${clock(t)}؟ تأكد من صباحاً أو مساءً` : '';
  const lock = () => ro() ? 'disabled' : '';
  function drawEditor() {
    const w = work, c = w.camp, bad = cnt(x => x.status === 'error' || x.status === 'review'), sure = w.meta;
    const f = (k, l, extra = '', hint = '') => `<label class="al-f ${k}"><span>${l}${hint ? `<em>${hint}</em>` : ''}</span><input class="al-in" data-c="${k}" value="${esc(c[k])}" ${extra} ${lock()}></label>`;
    host.innerHTML = `${bar(w.id ? c.title : 'مراجعة الكشف')}
    ${w.id ? '' : `<div class="al-sum"><span class="al-cat">${ic(CAT_ICON[c.category])}</span><div><b>قرأت ${fmt(w.rows.length)} اسم من «${esc(w.src.fileName)}»</b><small>${fmt(cnt(x => x.status === 'ok'))} جاهز · ${fmt(bad)} يحتاج مراجعة · ${fmt(cnt(x => x.excluded))} مستبعد (مكرر أو ملغي)</small></div></div>`}
    ${w.notes.map(n => `<div class="al-note">${ic('find')}<span>${esc(n)}</span></div>`).join('')}
    <section class="al-box"><h3>بيانات المساعدة</h3><div class="al-form">
      ${f('title', 'العنوان الذي يراه الأهالي', 'maxlength="140"', w.aiHint ? 'اقتراح الذكاء الاصطناعي، راجعه' : '')}
      <label class="al-f"><span>التصنيف${!w.id && !w.aiHint && (!sure.category || !sure.categorySure) ? '<em>غير واضح في الكشف، تأكد منه</em>' : ''}</span><select class="al-in" data-c="category" ${lock()}>${CATEGORIES.map(k => `<option value="${k.key}" ${k.key === c.category ? 'selected' : ''}>${k.key === 'other' ? 'مساعدة أخرى' : k.label}</option>`).join('')}</select></label>
      ${f('donor', 'الجهة المقدّمة', 'maxlength="100"', !w.id && !w.aiHint && !sure.donorSure ? (sure.donor ? 'تأكد منها' : 'غير مكتوبة في الكشف') : '')}
      ${f('date', 'تاريخ التوزيع', 'type="date"', !w.id && sure.date && sure.dateOld && c.date === sure.date ? 'التاريخ المكتوب مضى' : '')}${f('time', 'الساعة', 'type="time"', '<i data-odd>' + odd(c.time) + '</i>')}${f('place', 'مكان الاستلام', 'maxlength="120"')}
      ${f('note', 'تعليمات للأهالي (اختياري)', 'maxlength="400" placeholder="مثال: إحضار الهوية الأصلية"')}
    </div></section>
    <section class="al-box"><h3>المرشحون</h3><p class="al-muted">إذا بتعرف موعد دفعتهم اكتبه وبيظهرلهم. وإذا مش معلوم اتركه فاضي، وبيظهرلهم إن الموعد بيُعلن لاحقاً.</p><div class="al-form nom">
      ${f('nomineeDate', 'موعد المرشحين', 'type="date"')}${f('nomineeTime', 'ساعة المرشحين', 'type="time"', '<i data-odd-n>' + odd(c.nomineeTime) + '</i>')}${f('nomineeNote', 'التوضيح الذي يظهر للمرشح', 'maxlength="300"')}
    </div></section>
    ${w.tables && !ro() ? `<details class="al-box"><summary>${ic('sheet')}كيف قرأت أعمدة الكشف<small>إذا في عمود غلط غيّره وبعيد التحليل</small></summary>${w.tables.map((t, i) => t.roles.length ? `<div class="al-cols"><b>${esc(t.sheet)}</b>${t.roles.map((r, k) => t.header[k] || r ? `<label><span>${esc(t.header[k] || 'عمود ' + (k + 1))}</span><select class="al-in" data-role="${i}:${k}">${Object.entries(ROLE_LABEL).map(([v, l]) => `<option value="${v}" ${v === (r === 'size2' ? 'size' : r) ? 'selected' : ''}>${l}</option>`).join('')}</select></label>` : '').join('')}</div>` : `<p class="al-muted">الورقة «${esc(t.sheet)}»: لا يوجد فيها أسماء.</p>`).join('')}</details>` : ''}
    <section class="al-box" data-names></section>
    ${ro() ? '' : `<div class="al-foot"><span data-foot></span></div>`}`;
    drawNames();
  }
  function drawNames() {
    const w = work, box = host.querySelector('[data-names]'), list = shown(), e = !ro(), fixable = list.filter(x => x.status === 'review');
    const focus = document.activeElement?.dataset?.q !== undefined ? document.activeElement.selectionStart : null;
    box.innerHTML = `<div class="al-h"><h3>الأسماء</h3>${e ? `<button class="al-btn" data-a="add">${ic('plus')}إضافة اسم</button>` : ''}<button class="al-btn" data-a="xlsx">${ic('sheet')}تصدير Excel</button></div>
      <div class="al-chips">${FILTERS.map(([k, l, f]) => `<button class="${w.filter === k ? 'on ' : ''}${k === 'fix' && cnt(f) ? 'warn' : ''}" data-flt="${k}">${l}<b>${fmt(cnt(f))}</b></button>`).join('')}</div>
      <label class="al-search">${ic('search')}<input type="search" data-q placeholder="ابحث بالاسم أو رقم الهوية" value="${esc(w.q)}"></label>
      ${e && list.length ? `<div class="al-bulk"><span>للأسماء المعروضة (${fmt(list.length)}):</span><button class="al-btn" data-bulk="confirmed">كلهم استلام مؤكد</button><button class="al-btn" data-bulk="nominated">كلهم مرشحون</button>${fixable.length > 1 ? `<button class="al-btn go" data-bulk="ok">${ic('check')}راجعتهم، الكل صحيح</button>` : ''}</div>` : ''}
      <div class="al-rows">${list.slice(0, w.max).map(row).join('') || `<p class="al-muted">${w.filter === 'fix' ? 'لا يوجد أسماء تحتاج مراجعة.' : 'لا يوجد أسماء هنا.'}</p>`}</div>
      ${list.length > w.max ? `<button class="al-btn wide" data-a="more">عرض المزيد (${fmt(list.length - w.max)})</button>` : ''}`;
    if (focus !== null) { const i = box.querySelector('[data-q]'); i.focus(); try { i.setSelectionRange(focus, focus); } catch {} }
    foot();
  }
  function row(x) {
    const e = !ro(), title = x.whole ? 'كل العائلة' : x.name;
    return `<div class="al-row ${x.status}" data-n="${x.n}"><div class="al-row-t"><b>${esc(title || 'بدون اسم')}</b><small>${x.headName && !(x.name === x.headName) ? `عائلة ${esc(x.headName)}` : ''}${x.relation && !x.whole ? ` · ${esc(x.relation)}` : ''}${x.family ? ` · <bdi>${esc(x.family)}</bdi>` : ''}${x.inCamp || !x.family ? '' : ' · خارج سجل المخيم'}</small>${factLine(x)}</div>
      ${x.excluded ? `<div class="al-why off">${esc(x.reason || 'مستبعد')}</div>${e ? `<div class="al-row-a"><button class="al-btn" data-r="back">إرجاع للكشف</button></div>` : ''}` : `
      <div class="al-seg" role="group" aria-label="حالة الاستلام"><button data-st="confirmed" class="${x.state === 'confirmed' ? 'on' : ''}" ${lock()} aria-pressed="${x.state === 'confirmed'}">${ic('check')}استلام مؤكد</button><button data-st="nominated" class="${x.state === 'nominated' ? 'on' : ''}" ${lock()} aria-pressed="${x.state === 'nominated'}">${ic('clock')}مرشح${x.state === 'nominated' && x.batch > 1 ? ` · دفعة ${x.batch}` : ''}</button></div>
      ${x.size || x.qty > 1 || x.receivedAt ? `<div class="al-tags">${x.receivedAt && x.state === 'confirmed' ? `<span class="got">${ic('check')}استلم ${esc(when(x.receivedAt))}</span>` : ''}${x.size ? `<span>المقاس: ${esc(x.size)}</span>` : ''}${x.qty > 1 ? `<span>العدد: ${x.qty}</span>` : ''}</div>` : ''}
      ${x.status === 'review' || x.status === 'error' ? `<div class="al-why">${x.raw && x.how ? `<small>في الكشف (سطر ${x.line}): ${esc(x.raw)}${x.rawId ? ` · <bdi>${esc(x.rawId)}</bdi>` : ''}</small>` : ''}${x.warn.map(m => `<p>${esc(m)}</p>`).join('')}${e && x.options.length ? `<div class="al-opts">${x.options.map((o, i) => `<button class="al-btn" data-opt="${i}">${esc(o.name)}${o.year ? ` <small>${o.year}</small>` : ''}${o.relation ? ` <small>${esc(o.relation)}</small>` : ''}</button>`).join('')}</div>` : ''}</div>` : ''}
      ${e ? `<div class="al-row-a">${x.status === 'review' ? `<button class="al-btn go" data-r="ok">${ic('check')}صحيح</button>` : ''}<button class="al-btn" data-r="edit">${ic('edit')}${x.status === 'error' ? 'اختيار الشخص' : 'تعديل'}</button><button class="al-btn" data-r="out">${ic('x')}استبعاد</button></div>` : ''}`}</div>`;
  }
  const changed = () => work.rows.filter(x => !x.base || x.base !== pack(x));
  function foot() {
    const w = work, el = host.querySelector('[data-foot]'); if (!el) return;
    const bad = cnt(x => x.status === 'error' || x.status === 'review'), dirty = !w.id || JSON.stringify(w.camp) !== w.campBase || changed().length, draft = !w.id || w.item.status === 'draft';
    el.innerHTML = `<b>${fmt(cnt(FILTERS[2][2]))} مؤكد · ${fmt(cnt(FILTERS[3][2]))} مرشح</b>${bad ? `<small class="warn">${fmt(bad)} اسم يحتاج مراجعة قبل الاعتماد</small>` : '<small>كل الأسماء جاهزة</small>'}<div>
      <button class="al-btn" data-a="save" ${dirty ? '' : 'disabled'}>${manager() ? 'إرسال للموافقة' : draft ? 'حفظ كمسودة' : 'حفظ التعديلات'}</button>${draft && !(manager() && !w.id) ? `<button class="al-btn go" data-a="saveapprove" ${bad ? 'disabled' : ''}>${ic('check')}اعتماد ونشر</button>` : ''}</div>`;
  }
  async function save(approve) {
    const w = work, bad = cnt(x => x.status === 'error' || x.status === 'review');
    if (w.camp.title.trim().length < 3) { say('اكتب عنوان المساعدة'); host.querySelector('[data-c="title"]')?.focus(); return; }
    if (approve && !(await ask('اعتماد ونشر الكشف', `<b>${esc(w.camp.title)}</b><br>${w.camp.date ? esc(dayName(w.camp.date)) : 'بدون موعد محدد'}${w.camp.time ? `، الساعة <b>${clock(w.camp.time)}</b>` : ''}<br>${fmt(cnt(FILTERS[2][2]))} استلام مؤكد، ${fmt(cnt(FILTERS[3][2]))} مرشح.<br>سيظهر فوراً في رابط الأهالي.`, 'اعتماد ونشر', 'go'))) return;
    if (w.id && w.item.status !== 'draft' && bad) return say('راجع الأسماء المعلّمة أولاً؛ الكشف معتمد وظاهر');
    const btns = host.querySelectorAll('.al-foot button'); btns.forEach(b => b.disabled = true);
    const dirty = !w.id || JSON.stringify(w.camp) !== w.campBase || changed().length;
    let item = w.item, r;
    if (dirty) {
      r = await send(w.id ? { action: 'save', id: w.id, baseUpdatedAt: w.item.updatedAt, campaign: w.camp, rows: changed().map(out) } : { action: 'create', id: w.newId, campaign: w.camp, rows: w.rows.map(out) }, (w.id ? 'تعديل كشف: ' : 'رفع كشف: ') + w.camp.title);
      if (!r) { if (work === w) foot(); return; }
      if (r.pending) { work = null; drawList(); return load(); }
      item = r.item; w.id = item.id; w.item = item; w.campBase = JSON.stringify(w.camp); for (const x of w.rows) x.base = pack(x);
    }
    if (approve) { r = await send({ action: 'approve', id: item.id, baseUpdatedAt: item.updatedAt }, 'اعتماد كشف: ' + w.camp.title); if (!r) { if (work === w) foot(); return; } if (!r.pending) say('تم اعتماد الكشف ونشره للأهالي'); }
    else say(item.status === 'draft' ? 'تم حفظ الكشف كمسودة' : 'تم حفظ التعديلات');
    work = null; S.items = null; drawList(); await load();
  }
  const rowOf = el => work.rows.find(x => x.n === Number(el.closest('[data-n]').dataset.n));
  const settle = x => { x.status = statusOf(x); };
  function assign(x, o) { x.family = o.family; x.person = o.person; x.birth = ''; x.name = o.name; x.headName = o.head; x.relation = o.relation; x.inCamp = true; x.whole = false; x.warn = []; x.reviewed = true; x.excluded = false; x.options = []; const d = work.rows.find(y => y !== x && !y.excluded && y.person && y.person === x.person); if (d) { x.excluded = true; x.reason = 'مكرر — نفس الشخص موجود في الكشف'; say('هذا الشخص موجود في الكشف؛ استبعدت التكرار'); } settle(x); }

  /* تعديل اسم أو إضافة اسم: بحث في سجل المخيم، أو كتابة يدوية لمن هو خارجه */
  function editRow(x) {
    const isNew = !x; const d = x || { name: '', family: '', state: 'confirmed', batch: 0, size: '', qty: 0 };
    const s = sheet(isNew ? 'إضافة اسم' : 'تعديل اسم', `<label class="al-search">${ic('search')}<input type="search" data-pick placeholder="ابحث في سجل المخيم بالاسم أو الهوية"></label><div class="al-found" data-found></div>
      <div class="al-form two"><label class="al-f wide"><span>الاسم<em>${d.whole ? 'فارغ = كل العائلة' : ''}</em></span><input class="al-in" data-e="name" value="${esc(d.name)}"></label><label class="al-f"><span>هوية رب الأسرة</span><input class="al-in" data-e="family" inputmode="numeric" value="${esc(d.family)}"></label><label class="al-f"><span>المقاس</span><input class="al-in" data-e="size" value="${esc(d.size)}" maxlength="40"></label>
      <label class="al-f"><span>رقم الدفعة</span><input class="al-in" data-e="batch" type="number" min="0" max="99" value="${d.batch || ''}"></label><label class="al-f"><span>الحالة</span><select class="al-in" data-e="state"><option value="confirmed">استلام مؤكد</option><option value="nominated" ${d.state === 'nominated' ? 'selected' : ''}>مرشح</option></select></label></div>`, `<button class="al-btn go" data-ok>${isNew ? 'إضافة' : 'حفظ'}</button><button class="al-btn" data-close>إلغاء</button>`);
    let pick = null; const g = k => s.querySelector(`[data-e="${k}"]`), found = s.querySelector('[data-found]');
    s.querySelector('[data-pick]').oninput = e => {
      const q = nameKey(e.target.value), id = idDigits(e.target.value), R = register(); let l = [];
      if (id.length >= 5) l = R.people.filter(p => p.pid.startsWith(id) || p.fam.startsWith(id)); else if (q.length >= 2) { const t = q.split(' '); l = R.people.filter(p => t.every(w => p.tokens.some(z => z.startsWith(w)))).sort((a, b) => (b.tokens[0].startsWith(t[0]) - a.tokens[0].startsWith(t[0]))); }
      found._l = l.slice(0, 12).map(optionOf); found.innerHTML = found._l.map((o, i) => `<button class="al-btn" data-i="${i}"><b>${esc(o.name)}</b><small>${esc(o.relation || '')}${o.year ? ' · ' + o.year : ''} · عائلة ${esc(o.head)}</small></button>`).join('') || (e.target.value.trim().length > 1 ? '<p class="al-muted">لا يوجد في السجل</p>' : '');
    };
    found.onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return; pick = found._l[b.dataset.i]; g('name').value = pick.name; g('family').value = pick.family; found.innerHTML = `<p class="al-picked">${ic('check')}${esc(pick.name)}</p>`; };
    s.querySelector('[data-ok]').onclick = () => {
      const name = g('name').value.trim(), fam = idDigits(g('family').value), inReg = register().byFamily.has(fam);
      if (fam.length !== 9 && !inReg) return say('رقم هوية رب الأسرة لازم يكون 9 أرقام');
      const t = x || { n: Math.max(0, ...work.rows.map(r => r.n)) + 1, warn: [], options: [], person: '', headName: '', relation: '', excluded: false, qty: 0 };
      if (pick && pick.name === name && pick.family === fam) { assign(t, pick); }
      else if (!x || name !== x.name || fam !== x.family) { const h = register().byFamily.get(fam); t.name = name; t.whole = !name; t.family = fam; t.person = ''; t.birth = ''; t.headName = h ? (h.find(p => p.head) || h[0]).name : t.headName; t.inCamp = !!h; }
      t.warn = []; t.reviewed = true; t.options = []; t.size = g('size').value.trim(); t.batch = Math.max(0, Math.min(99, Number(g('batch').value) || 0)); t.state = g('state').value; settle(t);
      if (isNew) work.rows.push(t); closeSheet(); drawNames();
    };
    if (isNew) s.querySelector('[data-pick]').focus();
  }
  function exportRows() {
    const m = [['#', 'الاسم', 'اسم رب الأسرة', 'هوية رب الأسرة', 'هوية الفرد', 'تاريخ الميلاد', 'العمر', 'الحالة', 'الدفعة', 'المقاس', 'وقت الاستلام', 'ملاحظة'], ...shown().map((x, i) => [i + 1, x.whole ? 'كل العائلة' : x.name, x.headName, x.family, facts(x).id, showBirth(facts(x).birth), facts(x).age, x.excluded ? 'مستبعد' : x.state === 'confirmed' ? 'استلام مؤكد' : 'مرشح', x.batch || '', x.size, x.receivedAt && x.state === 'confirmed' && !x.excluded ? when(x.receivedAt) : '', x.excluded ? x.reason : x.warn.length && !x.reviewed ? x.warn.join(' • ') : ''])];
    ctx.downloadXLSX(m, work.camp.title.replace(/[\\/:*?"<>|]/g, ' ') + '.xlsx', { headerRow: 1, title: work.camp.title });
  }

  /* ---------- يوم التوزيع: تسجيل الاستلام ----------
   * كل كبسة تُحفظ فوراً. حساب مدير المخيم يجمع الأسماء ويرسلها طلباً واحداً للموافقة. */
  async function openReceive(c) {
    host.innerHTML = `${bar('تسجيل الاستلام')}<div class="fu-spinner" role="status" aria-label="تحميل"></div>`;
    try {
      const r = await api(API + '?id=' + encodeURIComponent(c.id), { method: 'GET' });
      work = { owner: ctx.owner(), receive: true, id: c.id, item: r.item, rows: r.rows.filter(x => !x.excluded && x.state === 'confirmed'), stage: new Set(), filter: 'left', q: '', max: 60 };
      drawReceive();
    } catch (e) { say(e.message || 'تعذّر فتح الكشف'); work = null; drawList(); }
  }
  const GOT = [['left', 'لم يستلم', x => !x.receivedAt], ['got', 'استلم', x => x.receivedAt], ['all', 'الكل', () => true]];
  /* البحث يشمل كل الأسماء دائماً، حتى يظهر من استلم من قبل */
  function gotShown() { const w = work, q = nameKey(w.q), d = idDigits(w.q); if (!w.q.trim()) return w.rows.filter(GOT.find(g => g[0] === w.filter)[2]); return w.rows.filter(x => d.length > 2 ? x.family.includes(d) || x.person?.includes(d) : q && q.split(' ').every(t => nameKey(x.name + ' ' + x.headName).split(' ').some(z => z.startsWith(t)))); }
  function drawReceive() {
    host.innerHTML = `${bar('تسجيل الاستلام')}<section class="al-box al-got"><h3>${esc(work.item.title)}</h3><div data-prog></div>
      <label class="al-search">${ic('search')}<input type="search" data-q placeholder="هوية رب الأسرة أو الاسم" value="${esc(work.q)}" autocomplete="off"></label><div data-got></div></section>${manager() ? '<div class="al-foot"><span data-stage></span></div>' : ''}`;
    drawGot();
  }
  function drawGot() {
    const w = work, l = gotShown(), got = w.rows.filter(x => x.receivedAt).length, left = l.filter(x => !x.receivedAt && !w.stage.has(x.n));
    host.querySelector('[data-prog]').innerHTML = `<p class="al-prog">استلم <b>${fmt(got)}</b> من ${fmt(w.rows.length)}</p><div class="al-meter got"><i style="width:${w.rows.length ? got / w.rows.length * 100 : 0}%"></i></div>`;
    host.querySelector('[data-got]').innerHTML = `${w.q.trim() ? '' : `<div class="al-chips">${GOT.map(([k, n, f]) => `<button class="${w.filter === k ? 'on' : ''}" data-flt="${k}">${n}<b>${fmt(w.rows.filter(f).length)}</b></button>`).join('')}</div>`}
      ${left.length > 1 && w.q.trim() ? `<div class="al-bulk"><button class="al-btn go" data-gotall>${ic('check')}تسليم كل المعروضين (${fmt(left.length)})</button></div>` : ''}
      <div class="al-rows">${l.slice(0, w.max).map(x => `<div class="al-row${x.receivedAt ? ' done' : ''}" data-n="${x.n}"><div class="al-row-t"><b>${esc(x.whole ? 'كل العائلة' : x.name)}</b><small>${x.headName && x.name !== x.headName ? `عائلة ${esc(x.headName)} · ` : ''}<bdi>${esc(x.family)}</bdi>${x.size ? ` · المقاس ${esc(x.size)}` : ''}${x.qty > 1 ? ` · العدد ${x.qty}` : ''}</small>${factLine(x)}${x.receivedAt ? `<small class="al-gotby">استلم ${esc(when(x.receivedAt))}، سجّله ${esc(x.receivedBy)}</small>` : ''}</div>
        <div class="al-row-a">${x.receivedAt ? '<button class="al-btn" data-got="0">تراجع</button>' : w.stage.has(x.n) ? '<button class="al-btn" data-got="s">إلغاء التحديد</button>' : `<button class="al-btn go" data-got="1">${ic('check')}تسليم</button>`}</div></div>`).join('') || `<p class="al-muted">${w.q.trim() ? 'لا يوجد استلام مؤكد بهذا الاسم أو الرقم.' : w.filter === 'left' ? 'كل المؤكدين استلموا.' : 'لم يُسجَّل أي استلام بعد.'}</p>`}</div>
      ${l.length > w.max ? `<button class="al-btn wide" data-a="more">عرض المزيد (${fmt(l.length - w.max)})</button>` : ''}`;
    const st = host.querySelector('[data-stage]'); if (st) st.innerHTML = `<b>${fmt(w.stage.size)} اسم محدد</b><div><button class="al-btn go" data-gotsend ${w.stage.size ? '' : 'disabled'}>إرسال للموافقة</button></div>`;
  }
  async function mark(rows, on) {
    const w = work; if (!rows.length) return;
    if (manager() && on) { for (const x of rows) w.stage.add(x.n); return drawGot(); }
    const r = await send({ action: 'receive', id: w.id, ns: rows.map(x => x.n), received: on }, (on ? 'تسجيل استلام ' : 'إلغاء استلام ') + `${rows.length} اسم: ` + w.item.title);
    if (!r || r.pending) return work === w && drawGot();
    const old = new Map(r.already.map(a => [a.n, a]));
    for (const x of rows) { const a = old.get(x.n); x.receivedAt = on ? a?.at || r.at : 0; x.receivedBy = on ? a?.by || r.by : ''; }
    w.item = r.item; S.items = S.items?.map(x => x.id === w.id ? r.item : x);
    if (old.size) { const a = r.already[0], x = rows.find(y => y.n === a.n); sheet('مسجّل من قبل', `<p><b>${esc(x.whole ? 'كل العائلة' : x.name)}</b> استلم ${esc(when(a.at))}، وسجّله ${esc(a.by)}.${old.size > 1 ? `<br>ومعه ${old.size - 1} اسم آخر مسجّل من قبل.` : ''}<br>لا تسلّم مرة ثانية قبل ما تتأكد.</p>`, '<button class="al-btn main" data-close>فهمت</button>'); }
    else say(on ? rows.length > 1 ? `تم تسجيل استلام ${fmt(rows.length)}` : 'تم تسجيل الاستلام' : 'أُلغي تسجيل الاستلام');
    if (work === w && host.querySelector('[data-got]')) drawGot();
  }

  /* ---------- نافذة ---------- */
  let sh = null, shDone = null;
  function closeSheet(v = false) { if (!sh) return; sh.remove(); sh = null; document.body.classList.remove('al-lock'); const d = shDone; shDone = null; d?.(v); }
  function sheet(title, body, footer) {
    closeSheet(); sh = document.createElement('div'); sh.className = 'al-sheet'; sh.dir = 'rtl';
    sh.innerHTML = `<div class="al-sheet-box" role="dialog" aria-modal="true" aria-label="${esc(title)}"><header><b>${esc(title)}</b><button class="al-btn ghost" data-close aria-label="إغلاق">${ic('x')}</button></header><div class="al-sheet-body">${body}</div>${footer ? `<footer>${footer}</footer>` : ''}</div>`;
    sh.addEventListener('click', e => { if (e.target === sh || e.target.closest('[data-close]')) closeSheet(); }); sh.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });
    document.body.append(sh); document.body.classList.add('al-lock'); return sh;
  }
  function ask(title, html, ok, kind) { return new Promise(res => { const s = sheet(title, `<p>${html}</p>`, `<button class="al-btn ${kind || 'main'}" data-yes>${ok}</button><button class="al-btn" data-close>إلغاء</button>`); shDone = res; const y = s.querySelector('[data-yes]'); y.onclick = () => closeSheet(true); y.focus(); }); }

  /* ---------- الأحداث ---------- */
  host.addEventListener('click', async e => {
    const t = e.target.closest('button'); if (!t || t.disabled) return;
    if (t.dataset.a === 'back' && work?.receive) { if (work.stage.size && !(await ask('الخروج بدون إرسال', 'الأسماء المحددة لم تُرسل للموافقة.', 'خروج بدون إرسال', 'danger'))) return; work = null; drawList(); if (!S.items) await load(); return; }
    if (t.dataset.a === 'back') { if (work && !ro() && (!work.id || changed().length || JSON.stringify(work.camp) !== work.campBase) && !(await ask('الخروج بدون حفظ', 'التعديلات على هذا الكشف لم تُحفظ.', 'خروج بدون حفظ', 'danger'))) return; work = null; drawList(); if (!S.items) await load(); return; }
    if (t.closest('.al-card') || t.closest('.al-hero') || t.dataset.a === 'reload') return listAct(t.dataset.a, t.closest('[data-id]')?.dataset.id);
    if (t.dataset.a === 'paste') { const v = host.querySelector('[data-paste]').value; if (!v.trim()) return say('الصق الأسماء أولاً'); try { await analyse({ fileName: 'نص ملصوق', sheets: [{ name: 'نص', rows: parseDelimited(v) }], hidden: [] }); } catch (x) { drawUpload(x.message); } return; }
    if (!work) return;
    if (work.receive) {
      if (t.dataset.flt) { work.filter = t.dataset.flt; work.max = 60; return drawGot(); }
      if (t.dataset.a === 'more') { work.max += 200; return drawGot(); }
      if (ro()) return;
      if (t.dataset.gotall !== undefined) { const l = gotShown().filter(x => !x.receivedAt && !work.stage.has(x.n)); if (l.length > 15 && !(await ask('تسجيل استلام', `تسجيل استلام ${fmt(l.length)} اسم دفعة واحدة؟`, 'تسجيل', 'go'))) return; t.disabled = true; return mark(l, true); }
      if (t.dataset.gotsend !== undefined) { const w = work; t.disabled = true; const r = await send({ action: 'receive', id: w.id, ns: [...w.stage], received: true }, `تسجيل استلام ${w.stage.size} اسم: ` + w.item.title); if (r) w.stage.clear(); if (work === w) drawGot(); return; }
      if (!t.dataset.got) return; const x = rowOf(t);
      if (t.dataset.got === 's') { work.stage.delete(x.n); return drawGot(); }
      if (t.dataset.got === '0' && !(await ask('إلغاء تسجيل الاستلام', `<b>${esc(x.whole ? 'كل العائلة' : x.name)}</b> بيرجع «لم يستلم».`, 'إلغاء التسجيل', 'danger'))) return;
      t.disabled = true; return mark([x], t.dataset.got === '1');
    }
    if (t.dataset.flt !== undefined) { work.filter = t.dataset.flt; work.max = 60; return drawNames(); }
    if (t.dataset.a === 'more') { work.max += 200; return drawNames(); }
    if (t.dataset.a === 'xlsx') return exportRows();
    if (ro()) return;
    if (t.dataset.a === 'add') return editRow(null);
    if (t.dataset.a === 'save') return save(false);
    if (t.dataset.a === 'saveapprove') return save(true);
    if (t.dataset.bulk) { const l = shown().filter(x => !x.excluded); if (l.length > 1 && t.dataset.bulk !== 'ok' && !(await ask('تغيير الحالة', `تغيير ${fmt(l.length)} اسم إلى «${t.dataset.bulk === 'confirmed' ? 'استلام مؤكد' : 'مرشح'}»؟`, 'تغيير', 'main'))) return; for (const x of l) { if (t.dataset.bulk === 'ok') { if (x.status === 'review') x.reviewed = true; } else x.state = t.dataset.bulk; settle(x); } return drawNames(); }
    if (!t.closest('[data-n]')) return; const x = rowOf(t);
    if (t.dataset.st) x.state = t.dataset.st;
    else if (t.dataset.opt) assign(x, x.options[t.dataset.opt]);
    else if (t.dataset.r === 'ok') x.reviewed = true;
    else if (t.dataset.r === 'out') { x.excluded = true; x.reason = 'استُبعد يدوياً'; }
    else if (t.dataset.r === 'back') { x.excluded = false; x.reason = ''; }
    else if (t.dataset.r === 'edit') return editRow(x);
    settle(x); drawNames();
  });
  host.addEventListener('input', e => {
    const t = e.target;
    if (t.dataset.q !== undefined) { work.q = t.value; work.max = 60; clearTimeout(host._t); host._t = setTimeout(() => work?.receive ? host.querySelector('[data-got]') && drawGot() : work && host.querySelector('[data-names]') && drawNames(), 160); }
    else if (t.dataset.c && work) { work.camp[t.dataset.c] = t.value; if (t.dataset.c === 'title') work.titleEdited = true; if (t.dataset.c === 'time') host.querySelector('[data-odd]').textContent = odd(t.value); if (t.dataset.c === 'nomineeTime') host.querySelector('[data-odd-n]').textContent = odd(t.value); foot(); }
  });
  host.addEventListener('change', async e => {
    const t = e.target;
    if (t.dataset.file !== undefined && t.files[0]) return take(t.files[0]);
    if (t.dataset.c === 'category' || t.dataset.c === 'donor') { // العنوان يتبع التصنيف والجهة ما لم يكتبه المستخدم بنفسه
      if (!work.id && !work.titleEdited) { work.camp.title = composeTitle(work.camp.category, work.camp.donor); host.querySelector('[data-c="title"]').value = work.camp.title; }
    }
    if (t.dataset.role) { const roles = work.tables.map(x => x.roles.slice()); const [i, k] = t.dataset.role.split(':').map(Number); if (t.value) roles[i] = roles[i].map((r, j) => j !== k && r === t.value ? '' : r); roles[i][k] = t.value; const w = work; try { await analyse(w.src, roles); host.querySelector('details')?.setAttribute('open', ''); } catch (x) { say(x.message); } }
  });

  /* آخر سطر عمداً: بعد تجهيز كل ما فوق */
  if (work) work.receive ? drawReceive() : drawEditor(); else { drawList(); await load(); }
}
