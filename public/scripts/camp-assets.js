/* صندوق الأمانات — سجل ممتلكات المخيم العامة.
 * كل أمانة برمز ثابت، وكل تغيير عليها (إضافة، تعديل، صرف، تسليم عهدة، فحص، أرشفة) محفوظ في سجل دائم.
 * لا يوجد حذف: الأمانة تُؤرشف بسبب مكتوب، ويمكن استرجاعها.
 */
const API = '/admin/camp-assets';
const CACHE = 'moood_camp_assets_cache_v1';
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Number(n || 0).toLocaleString('ar-EG-u-nu-latn', { maximumFractionDigits: 2 });
const norm = v => String(v ?? '').trim().toLowerCase().replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 1632)).replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[ًٌٍَُِّْـ]/g, '').replace(/\s+/g, ' ');
const when = t => t ? new Date(t).toLocaleString('ar-EG-u-nu-latn', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
const dayOf = t => new Date(t).toLocaleDateString('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const dmy = s => s ? s.split('-').reverse().join('/') : '';

const P = { // line icons, 24px grid
  tents: '<path d="M3.5 21 12 4l8.5 17"/><path d="M12 4v17"/><path d="m8 21 4-7 4 7"/><path d="M2 21h20"/>',
  water: '<path d="M12 3s6 6.4 6 11a6 6 0 0 1-12 0c0-4.6 6-11 6-11Z"/><path d="M9 15a3 3 0 0 0 3 3"/>',
  tools: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.2L3 17.8V21h3.2l6.3-6.3a4 4 0 0 0 5.2-5.4l-2.6 2.6-2.4-.6-.6-2.4Z"/>',
  furniture: '<path d="M5 11V8a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v3"/><path d="M3 13a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v5H3Z"/><path d="M5 18v2M19 18v2"/>',
  energy: '<path d="M13 2 4 14h7l-1 8 9-12h-7Z"/>',
  electronics: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  kits: '<path d="m21 8-9-5-9 5 9 5 9-5Z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>',
  education: '<path d="M2 5h7a3 3 0 0 1 3 3v12a2 2 0 0 0-2-2H2Z"/><path d="M22 5h-7a3 3 0 0 0-3 3v12a2 2 0 0 1 2-2h8Z"/>',
  medical: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/>',
  other: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M3 12h18"/>',
  vault: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="12" cy="12" r="3.5"/><path d="M12 8.5V7M12 17v-1.5M15.5 12H17M7 12h1.5"/><path d="M6 20v1.5M18 20v1.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
  sheet: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16Z"/><path d="m13 7 4 4"/>',
  move: '<path d="M7 7h11l-3-3M17 17H6l3 3"/>',
  archive: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9"/><path d="M10 13h4"/>',
  restore: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  pin: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13.5" r="3.5"/>',
  in: '<path d="M12 19V5M5 12l7-7 7 7"/>',
  out: '<path d="M12 5v14M5 12l7 7 7-7"/>',
  hand: '<path d="M7 11V6a2 2 0 0 1 4 0v4M11 10V4a2 2 0 0 1 4 0v6M15 10V6a2 2 0 0 1 4 0v7a8 8 0 0 1-8 8h-1a6 6 0 0 1-5-3l-2.5-4a2 2 0 0 1 3.4-2L7 13"/>',
  check: '<path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9"/>',
  alert: '<path d="M12 3 2 20h20Z"/><path d="M12 10v4M12 17h.01"/>',
  arrow: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/>'
};
const ic = (n, cls = '') => `<svg class="ca-i ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || P.other}</svg>`;

const CATS = [
  ['tents', 'خيام ومنشآت', '#2563eb'], ['water', 'مياه وخزانات', '#0891b2'], ['tools', 'أدوات ومعدات', '#b45309'],
  ['furniture', 'أثاث وفرش', '#7c3aed'], ['energy', 'كهرباء وطاقة', '#ca8a04'], ['electronics', 'أجهزة إلكترونية', '#4f46e5'],
  ['kits', 'طرود ومستلزمات', '#059669'], ['education', 'تعليم وأنشطة', '#db2777'], ['medical', 'طبي وإسعاف', '#dc2626'], ['other', 'أخرى', '#64748b']
];
const CAT = Object.fromEntries(CATS.map(([k, l, c]) => [k, { l, c }]));
const CONDS = [['new', 'جديدة'], ['good', 'جيدة'], ['fair', 'تحتاج صيانة'], ['damaged', 'تالفة'], ['lost', 'مفقودة']];
const COND = Object.fromEntries(CONDS);
const SOURCES = [['', 'غير محدد'], ['donation', 'تبرع'], ['purchase', 'شراء'], ['camp', 'من موارد المخيم'], ['loan', 'إعارة / أمانة مؤقتة'], ['other', 'مصدر آخر']];
const SRC = Object.fromEntries(SOURCES);
const UNITS = ['قطعة', 'خيمة', 'برميل', 'طرد', 'كرتونة', 'لوح', 'متر', 'لتر', 'جهاز', 'صندوق', 'رزمة', 'كيس'];
const MOVE = { create: ['تسجيل الأمانة', 'plus', 'ok'], update: ['تعديل البيانات', 'edit', 'info'], 'move:in': ['إضافة كمية', 'in', 'ok'], 'move:out': ['صرف / استهلاك', 'out', 'warn'], 'move:handover': ['تسليم عهدة', 'hand', 'info'], 'move:inspect': ['فحص وجرد', 'check', 'info'], archive: ['أرشفة', 'archive', 'bad'], restore: ['استرجاع من الأرشيف', 'restore', 'ok'] };
const LABEL = { name: 'الاسم', category: 'التصنيف', quantity: 'الكمية', unit: 'الوحدة', condition: 'الحالة', location: 'المكان', custodian: 'أمين العهدة', custodianPhone: 'جوال أمين العهدة', source: 'المصدر', sourceName: 'الجهة', receivedAt: 'تاريخ الاستلام', value: 'القيمة التقديرية', serial: 'الرقم التسلسلي', notes: 'ملاحظات', status: 'الوضع', archiveReason: 'سبب الأرشفة' };
const showVal = (k, v) => v === '' || v === null || v === undefined ? '—' : k === 'category' ? (CAT[v]?.l || v) : k === 'condition' ? (COND[v] || v) : k === 'source' ? (SRC[v] || v) : k === 'status' ? (v === 'archived' ? 'مؤرشفة' : 'فعّالة') : k === 'receivedAt' ? dmy(v) : k === 'quantity' || k === 'value' ? fmt(v) : String(v);

function readCache() { try { return JSON.parse(localStorage.getItem(CACHE) || 'null'); } catch { return null; } }
function writeCache(items) { try { localStorage.setItem(CACHE, JSON.stringify({ items, at: Date.now() })); } catch {} }

/* Shrinks a picture to at most 900px on its long side, as JPEG, so it stays small. */
function shrinkPhoto(file) {
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, 900 / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      let q = .82, out = c.toDataURL('image/jpeg', q);
      while (out.length > 380000 && q > .4) { q -= .12; out = c.toDataURL('image/jpeg', q); }
      out.length > 390000 ? rej(new Error('الصورة كبيرة جداً')) : res(out);
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('تعذّر قراءة الصورة')); };
    img.src = url;
  });
}

export async function render(root, api, ctx) {
  const say = m => ctx.toast ? ctx.toast(m) : alert(m);
  const ro = () => ctx.readOnly();
  const role = () => ctx.role ? ctx.role() : 'admin';
  const S = { items: [], q: '', cat: '', cond: '', tab: 'active', sort: 'new', at: 0, offline: false };
  const photos = new Map();

  const cached = readCache();
  if (cached?.items) { S.items = cached.items; S.at = cached.at; }
  root.innerHTML = `<div class="ca" dir="rtl"></div>`;
  const host = root.firstElementChild;
  draw();
  await load();

  async function load() {
    try { const r = await api(API, { method: 'GET' }); S.items = r.items || []; S.at = Date.now(); S.offline = false; writeCache(S.items); }
    catch (e) { S.offline = true; if (!cached?.items) { host.innerHTML = `<div class="ca-empty">${ic('alert')}<b>تعذّر تحميل صندوق الأمانات</b><span>${esc(e.message || '')}</span></div>`; return; } }
    draw();
  }
  /* Every write goes through here; a camp manager's write becomes a request for the main account. */
  async function send(body, done) {
    const what = { save: body.asset?.id ? 'تعديل أمانة' : 'تسجيل أمانة جديدة', move: { in: 'إضافة كمية', out: 'صرف من أمانة', handover: 'تسليم عهدة', inspect: 'فحص وجرد' }[body.kind] || 'حركة على أمانة', archive: 'أرشفة أمانة', restore: 'استرجاع أمانة من الأرشيف' }[body.action];
    if (what) body = { ...body, title: what + (body.name ? ': ' + body.name : '') };
    try {
      const r = await api(API, { method: 'POST', body: JSON.stringify(body) });
      S.items = r.items || S.items; writeCache(S.items); draw(); done && done(r); return r;
    } catch (e) {
      if (e.code === 'PENDING_APPROVAL') { say(e.message || 'تم إرسال طلبك للإدارة للموافقة'); closeSheet(); return null; }
      if (e.code === 'CONFLICT') { await load(); }
      say(e.message || 'تعذّر الحفظ'); throw e;
    }
  }

  function stats() {
    const act = S.items.filter(a => a.status === 'active');
    return {
      count: act.length, pieces: act.reduce((s, a) => s + Number(a.quantity || 0), 0),
      attention: act.filter(a => ['fair', 'damaged', 'lost'].includes(a.condition)).length,
      archived: S.items.length - act.length,
      value: act.reduce((s, a) => s + (Number(a.value) || 0) * 1, 0),
      cats: new Set(act.map(a => a.category)).size
    };
  }
  function visible() {
    const q = norm(S.q);
    let v = S.items.filter(a => (S.tab === 'archived') === (a.status === 'archived'));
    if (S.cat) v = v.filter(a => a.category === S.cat);
    if (S.cond) v = v.filter(a => S.cond === 'attention' ? ['fair', 'damaged', 'lost'].includes(a.condition) : a.condition === S.cond);
    if (q) v = v.filter(a => norm([a.code, a.name, a.location, a.custodian, a.sourceName, a.serial, a.notes, CAT[a.category]?.l].join(' ')).includes(q));
    const by = { new: (x, y) => y.seq - x.seq, old: (x, y) => x.seq - y.seq, name: (x, y) => x.name.localeCompare(y.name, 'ar'), qty: (x, y) => y.quantity - x.quantity, updated: (x, y) => y.updatedAt - x.updatedAt }[S.sort];
    return v.sort(by);
  }

  function draw() {
    const st = stats(), list = visible(), canEdit = !ro();
    const counts = {}; for (const a of S.items) if ((S.tab === 'archived') === (a.status === 'archived')) counts[a.category] = (counts[a.category] || 0) + 1;
    const total = Object.values(counts).reduce((s, n) => s + n, 0);
    host.innerHTML = `
    <header class="ca-hero">
      <div class="ca-hero-top">
        <span class="ca-hero-mark">${ic('vault')}</span>
        <div class="ca-hero-text"><h2>صندوق الأمانات</h2><p>سجل ممتلكات المخيم العامة — كل أمانة برمز ثابت وسجل حركات دائم لا يُمحى.</p></div>
      </div>
      <div class="ca-stats">
        <div class="ca-stat"><span>الأمانات الفعّالة</span><b>${fmt(st.count)}</b></div>
        <div class="ca-stat"><span>إجمالي القطع</span><b>${fmt(st.pieces)}</b></div>
        <div class="ca-stat ${st.attention ? 'warn' : ''}"><span>تحتاج متابعة</span><b>${fmt(st.attention)}</b></div>
        <div class="ca-stat"><span>في الأرشيف</span><b>${fmt(st.archived)}</b></div>
      </div>
      <div class="ca-hero-actions">
        ${canEdit ? `<button class="ca-btn primary" data-a="new">${ic('plus')}أمانة جديدة</button>` : ''}
        <button class="ca-btn glass" data-a="log">${ic('history')}سجل الحركات</button>
        <button class="ca-btn glass" data-a="xlsx">${ic('sheet')}تصدير Excel</button>
      </div>
      ${S.offline ? `<div class="ca-offline">${ic('alert')}غير متصل — المعروض آخر نسخة محفوظة على الجهاز${S.at ? ' (' + esc(when(S.at)) + ')' : ''}</div>` : ''}
      ${ro() ? `<div class="ca-offline soft">عرض فقط — التعديل من الحساب الرئيسي</div>` : role() === 'manager' ? `<div class="ca-offline soft">كل تعديل منك يُرسل للحساب الرئيسي كطلب للموافقة</div>` : ''}
    </header>
    <div class="ca-bar">
      <div class="ca-tabs" role="tablist">
        <button role="tab" aria-selected="${S.tab === 'active'}" data-tab="active">الفعّالة</button>
        <button role="tab" aria-selected="${S.tab === 'archived'}" data-tab="archived">${ic('archive')}الأرشيف</button>
      </div>
      <label class="ca-search">${ic('search')}<input type="search" placeholder="ابحث بالاسم أو الرمز أو المكان أو أمين العهدة" value="${esc(S.q)}" data-f="q"></label>
      <div class="ca-selects">
        <select data-f="cond" aria-label="الحالة"><option value="">كل الحالات</option><option value="attention" ${S.cond === 'attention' ? 'selected' : ''}>تحتاج متابعة</option>${CONDS.map(([k, l]) => `<option value="${k}" ${S.cond === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <select data-f="sort" aria-label="الترتيب">${[['new', 'الأحدث تسجيلاً'], ['updated', 'آخر تعديل'], ['old', 'الأقدم'], ['name', 'الاسم'], ['qty', 'الكمية']].map(([k, l]) => `<option value="${k}" ${S.sort === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
      </div>
    </div>
    <div class="ca-cats">
      <button class="ca-chip ${S.cat ? '' : 'on'}" data-cat="">${ic('layers')}الكل<em>${fmt(total)}</em></button>
      ${CATS.filter(([k]) => counts[k]).map(([k, l, c]) => `<button class="ca-chip ${S.cat === k ? 'on' : ''}" data-cat="${k}" style="--c:${c}">${ic(k)}${l}<em>${fmt(counts[k])}</em></button>`).join('')}
    </div>
    <div class="ca-grid">${list.length ? list.map(card).join('') : `<div class="ca-empty">${ic(S.tab === 'archived' ? 'archive' : 'vault')}<b>${S.items.length ? 'لا توجد نتائج مطابقة' : 'لم تُسجَّل أي أمانة بعد'}</b><span>${S.items.length ? 'غيّر البحث أو التصنيف' : canEdit ? 'ابدأ بتسجيل أول أمانة: خيمة تعليمية، خزان مياه، طرد أدوات...' : ''}</span>${!S.items.length && canEdit ? `<button class="ca-btn primary" data-a="new">${ic('plus')}أمانة جديدة</button>` : ''}</div>`}</div>`;
  }
  function card(a) {
    const c = CAT[a.category] || CAT.other, bad = ['damaged', 'lost'].includes(a.condition), mid = a.condition === 'fair';
    return `<button class="ca-card ${a.status === 'archived' ? 'arch' : ''}" data-open="${esc(a.id)}" style="--c:${c.c}">
      <span class="ca-card-top"><span class="ca-card-icon">${ic(a.category)}</span><span class="ca-code">${esc(a.code)}</span></span>
      <b class="ca-card-name">${esc(a.name)}</b>
      <span class="ca-card-cat">${c.l}</span>
      <span class="ca-card-qty"><strong>${fmt(a.quantity)}</strong>${esc(a.unit || 'قطعة')}</span>
      <span class="ca-pill ${bad ? 'bad' : mid ? 'warn' : 'ok'}">${COND[a.condition] || ''}</span>
      <span class="ca-card-meta">${a.location ? `<span>${ic('pin')}${esc(a.location)}</span>` : ''}${a.custodian ? `<span>${ic('user')}${esc(a.custodian)}</span>` : ''}${a.status === 'archived' ? `<span>${ic('archive')}${esc(a.archiveReason || 'مؤرشفة')}</span>` : ''}</span>
    </button>`;
  }

  host.addEventListener('click', e => {
    const t = e.target.closest('[data-a],[data-tab],[data-cat],[data-open]'); if (!t) return;
    if (t.dataset.tab) { S.tab = t.dataset.tab; S.cat = ''; draw(); }
    else if (t.dataset.cat !== undefined && t.matches('[data-cat]')) { S.cat = t.dataset.cat; draw(); }
    else if (t.dataset.open) openAsset(t.dataset.open);
    else if (t.dataset.a === 'new') openForm(null);
    else if (t.dataset.a === 'log') openLog();
    else if (t.dataset.a === 'xlsx') exportXlsx();
  });
  host.addEventListener('input', e => { if (e.target.dataset.f === 'q') { S.q = e.target.value; const pos = e.target.selectionStart; draw(); const i = host.querySelector('[data-f="q"]'); i.focus(); try { i.setSelectionRange(pos, pos); } catch {} } });
  host.addEventListener('change', e => { const f = e.target.dataset.f; if (f === 'cond' || f === 'sort') { S[f] = e.target.value; draw(); } });

  /* ---------- the sheet (one at a time) ---------- */
  let sheet = null;
  function openSheet(title, body, foot = '') {
    closeSheet();
    sheet = document.createElement('div'); sheet.className = 'ca-sheet'; sheet.dir = 'rtl';
    sheet.innerHTML = `<div class="ca-sheet-box" role="dialog" aria-modal="true"><div class="ca-sheet-head"><b>${title}</b><button class="ca-x" data-close aria-label="إغلاق">${ic('x')}</button></div><div class="ca-sheet-body">${body}</div>${foot ? `<div class="ca-sheet-foot">${foot}</div>` : ''}</div>`;
    sheet.addEventListener('click', e => { if (e.target === sheet || e.target.closest('[data-close]')) closeSheet(); });
    document.body.appendChild(sheet); document.body.classList.add('ca-lock');
    requestAnimationFrame(() => sheet?.classList.add('show'));
    return sheet;
  }
  function closeSheet() { if (sheet) { sheet.remove(); sheet = null; document.body.classList.remove('ca-lock'); } }
  const busy = (btn, on) => { if (btn) { btn.disabled = on; btn.classList.toggle('busy', on); } };

  async function photoOf(a) {
    if (!a.hasPhoto) return '';
    if (photos.has(a.id + ':' + a.version)) return photos.get(a.id + ':' + a.version);
    try { const r = await api(API + '?photo=' + encodeURIComponent(a.id), { method: 'GET' }); photos.set(a.id + ':' + a.version, r.photo || ''); return r.photo || ''; } catch { return ''; }
  }

  async function openAsset(id) {
    const a = S.items.find(x => x.id === id); if (!a) return;
    const c = CAT[a.category] || CAT.other, canEdit = !ro(), active = a.status === 'active';
    const row = (k, v) => `<div class="ca-f"><span>${LABEL[k]}</span><b>${v}</b></div>`;
    const s = openSheet(`${ic(a.category)} ${esc(a.name)}`, `
      <div class="ca-detail" style="--c:${c.c}">
        <div class="ca-photo ${a.hasPhoto ? '' : 'none'}" data-photo>${a.hasPhoto ? '<div class="ca-photo-load"></div>' : `<span>${ic(a.category)}</span>`}</div>
        <div class="ca-detail-head">
          <span class="ca-code big">${esc(a.code)}</span>
          <span class="ca-pill ${['damaged', 'lost'].includes(a.condition) ? 'bad' : a.condition === 'fair' ? 'warn' : 'ok'}">${COND[a.condition] || ''}</span>
          ${active ? '' : `<span class="ca-pill bad">مؤرشفة</span>`}
        </div>
        <div class="ca-qty-big"><strong>${fmt(a.quantity)}</strong><span>${esc(a.unit || 'قطعة')}</span></div>
        ${active ? '' : `<div class="ca-note bad">${ic('archive')}سبب الأرشفة: ${esc(a.archiveReason || '—')}</div>`}
        <div class="ca-fields">
          ${row('category', c.l)}${row('location', esc(a.location || '—'))}
          ${row('custodian', esc(a.custodian || '—'))}${row('custodianPhone', a.custodianPhone ? `<bdi dir="ltr">${esc(a.custodianPhone)}</bdi>` : '—')}
          ${row('source', esc(SRC[a.source] || '—'))}${row('sourceName', esc(a.sourceName || '—'))}
          ${row('receivedAt', a.receivedAt ? `<bdi dir="ltr">${esc(dmy(a.receivedAt))}</bdi>` : '—')}${row('value', a.value === null || a.value === undefined ? '—' : fmt(a.value) + ' ₪')}
          ${row('serial', a.serial ? `<bdi dir="ltr">${esc(a.serial)}</bdi>` : '—')}
        </div>
        ${a.notes ? `<div class="ca-notes"><span>ملاحظات</span><p>${esc(a.notes)}</p></div>` : ''}
        <div class="ca-stamp">سُجّلت ${esc(when(a.createdAt))}${a.createdBy ? ' بواسطة ' + esc(a.createdBy) : ''} · آخر تغيير ${esc(when(a.updatedAt))}${a.updatedBy ? ' بواسطة ' + esc(a.updatedBy) : ''}</div>
        <h4 class="ca-h">${ic('history')}سجل الحركات</h4>
        <div class="ca-timeline" data-tl><div class="ca-photo-load sm"></div></div>
      </div>`,
      canEdit ? (active ? `<button class="ca-btn primary" data-do="move">${ic('move')}حركة على الأمانة</button><button class="ca-btn" data-do="edit">${ic('edit')}تعديل</button><button class="ca-btn danger" data-do="archive">${ic('archive')}أرشفة</button>`
        : `<button class="ca-btn primary" data-do="restore">${ic('restore')}استرجاع من الأرشيف</button>`) : '');
    s.querySelector('.ca-sheet-foot')?.addEventListener('click', e => {
      const d = e.target.closest('[data-do]')?.dataset.do; if (!d) return;
      if (d === 'edit') openForm(a); else if (d === 'move') openMove(a); else if (d === 'archive') openArchive(a);
      else if (d === 'restore') send({ action: 'restore', id: a.id, name: a.name }, () => { say('تم استرجاع الأمانة'); openAsset(a.id); }).catch(() => {});
    });
    photoOf(a).then(src => { const box = s.isConnected && s.querySelector('[data-photo]'); if (box && src) box.innerHTML = `<img src="${src}" alt="صورة ${esc(a.name)}">`; else if (box && a.hasPhoto) box.innerHTML = `<span>${ic(a.category)}</span>`; });
    try {
      const r = await api(API + '?log=' + encodeURIComponent(a.id) + '&limit=200', { method: 'GET' });
      const tl = s.isConnected && s.querySelector('[data-tl]'); if (tl) tl.innerHTML = timeline(r.log || [], false);
    } catch (e) { const tl = s.isConnected && s.querySelector('[data-tl]'); if (tl) tl.innerHTML = `<div class="ca-muted">تعذّر تحميل السجل${S.offline ? ' بدون إنترنت' : ''}</div>`; }
  }

  function diffs(x) {
    if (!x.before || !x.after) return '';
    const ch = Object.keys(LABEL).filter(k => String(x.before[k] ?? '') !== String(x.after[k] ?? '') && k !== 'status' && k !== 'archiveReason');
    if (!ch.length) return '';
    return `<ul class="ca-diff">${ch.map(k => `<li><span>${LABEL[k]}</span><s>${esc(showVal(k, x.before[k]))}</s>${ic('arrow', 'tiny')}<b>${esc(showVal(k, x.after[k]))}</b></li>`).join('')}</ul>`;
  }
  function timeline(log, withName) {
    if (!log.length) return '<div class="ca-muted">لا توجد حركات بعد</div>';
    let day = '', out = '';
    for (const x of log) {
      const d = dayOf(x.at); if (d !== day) { day = d; out += `<div class="ca-day">${esc(d)}</div>`; }
      const [label, icon, tone] = MOVE[x.action] || [x.action, 'history', 'info'];
      const unit = x.after?.unit || x.before?.unit || '';
      const qty = x.qty !== null && x.qty !== undefined && (x.action === 'move:in' || x.action === 'move:out' || x.action === 'create') ? ` <em>${x.action === 'move:out' ? '−' : '+'}${fmt(x.qty)} ${esc(unit)}</em>` : '';
      const extra = x.action === 'create' ? '' : diffs(x);
      out += `<div class="ca-ev ${tone}"><span class="ca-ev-dot">${ic(icon)}</span><div class="ca-ev-body">
        <div class="ca-ev-top"><b>${label}${qty}</b><time>${esc(new Date(x.at).toLocaleTimeString('ar-EG-u-nu-latn', { hour: 'numeric', minute: '2-digit' }))}</time></div>
        ${withName && x.name ? `<button class="ca-ev-asset" data-open="${esc(x.assetId)}">${esc(x.seq ? 'أم-' + String(x.seq).padStart(4, '0') + ' · ' : '')}${esc(x.name)}</button>` : ''}
        ${x.note ? `<p>${esc(x.note)}</p>` : ''}${extra}
        ${x.by ? `<small>${ic('user')}${esc(x.by)}</small>` : ''}</div></div>`;
    }
    return out;
  }

  async function openLog() {
    const s = openSheet(`${ic('history')} سجل حركات صندوق الأمانات`, `<div class="ca-timeline" data-tl><div class="ca-photo-load sm"></div></div>`);
    s.addEventListener('click', e => { const o = e.target.closest('[data-open]'); if (o) openAsset(o.dataset.open); });
    try { const r = await api(API + '?log=all&limit=300', { method: 'GET' }); const tl = s.isConnected && s.querySelector('[data-tl]'); if (tl) tl.innerHTML = timeline(r.log || [], true); }
    catch (e) { const tl = s.isConnected && s.querySelector('[data-tl]'); if (tl) tl.innerHTML = `<div class="ca-muted">تعذّر تحميل السجل</div>`; }
  }

  function openForm(a) {
    const v = a || { category: 'other', condition: 'new', quantity: 1, unit: 'قطعة', receivedAt: new Date().toISOString().slice(0, 10) };
    let photo = null; // null keep, '' remove, data URL new
    const opt = (list, cur) => list.map(([k, l]) => `<option value="${k}" ${String(cur ?? '') === k ? 'selected' : ''}>${l}</option>`).join('');
    const s = openSheet(a ? `${ic('edit')} تعديل ${esc(a.code)}` : `${ic('plus')} تسجيل أمانة جديدة`, `
      <form class="ca-form" novalidate>
        <div class="ca-catpick">${CATS.map(([k, l, c]) => `<label style="--c:${c}"><input type="radio" name="category" value="${k}" ${v.category === k ? 'checked' : ''}><span>${ic(k)}${l}</span></label>`).join('')}</div>
        <label class="ca-in wide"><span>اسم الأمانة *</span><input name="name" maxlength="160" required value="${esc(v.name || '')}" placeholder="مثال: خيمة تعليمية كبيرة"></label>
        <div class="ca-row">
          <label class="ca-in"><span>الكمية *</span><input name="quantity" inputmode="decimal" value="${esc(v.quantity ?? '')}"></label>
          <label class="ca-in"><span>الوحدة</span><input name="unit" list="caUnits" maxlength="30" value="${esc(v.unit || '')}"><datalist id="caUnits">${UNITS.map(u => `<option value="${u}">`).join('')}</datalist></label>
        </div>
        <div class="ca-in wide"><span>الحالة</span><div class="ca-seg">${CONDS.map(([k, l]) => `<label><input type="radio" name="condition" value="${k}" ${v.condition === k ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div></div>
        <div class="ca-row">
          <label class="ca-in"><span>المكان</span><input name="location" maxlength="160" value="${esc(v.location || '')}" placeholder="مثال: المخزن الرئيسي"></label>
          <label class="ca-in"><span>تاريخ الاستلام</span><input type="date" name="receivedAt" value="${esc(v.receivedAt || '')}"></label>
        </div>
        <div class="ca-row">
          <label class="ca-in"><span>أمين العهدة</span><input name="custodian" maxlength="120" value="${esc(v.custodian || '')}" placeholder="المسؤول عن الأمانة"></label>
          <label class="ca-in"><span>جواله</span><input name="custodianPhone" inputmode="tel" dir="ltr" maxlength="24" value="${esc(v.custodianPhone || '')}"></label>
        </div>
        <div class="ca-row">
          <label class="ca-in"><span>المصدر</span><select name="source">${opt(SOURCES, v.source)}</select></label>
          <label class="ca-in"><span>الجهة / المتبرع</span><input name="sourceName" maxlength="160" value="${esc(v.sourceName || '')}"></label>
        </div>
        <div class="ca-row">
          <label class="ca-in"><span>القيمة التقديرية (₪)</span><input name="value" inputmode="decimal" value="${esc(v.value ?? '')}"></label>
          <label class="ca-in"><span>الرقم التسلسلي</span><input name="serial" dir="ltr" maxlength="80" value="${esc(v.serial || '')}"></label>
        </div>
        <label class="ca-in wide"><span>ملاحظات</span><textarea name="notes" rows="3" maxlength="3000">${esc(v.notes || '')}</textarea></label>
        <div class="ca-in wide"><span>صورة الأمانة</span>
          <div class="ca-photo-pick"><div class="ca-photo sm" data-prev>${a?.hasPhoto ? '<div class="ca-photo-load sm"></div>' : `<span>${ic('camera')}</span>`}</div>
            <div><label class="ca-btn">${ic('camera')}اختيار صورة<input type="file" accept="image/*" hidden data-file></label>
            <button type="button" class="ca-btn ghost" data-rmphoto ${a?.hasPhoto ? '' : 'hidden'}>إزالة الصورة</button></div></div></div>
        <div class="ca-err" role="alert" hidden></div>
      </form>`, `<button class="ca-btn" data-close>إلغاء</button><button class="ca-btn primary" data-save>${ic('check')}${a ? 'حفظ التعديل' : 'تسجيل الأمانة'}</button>`);
    const form = s.querySelector('form'), err = s.querySelector('.ca-err'), prev = s.querySelector('[data-prev]'), rm = s.querySelector('[data-rmphoto]');
    if (a?.hasPhoto) photoOf(a).then(src => { if (src && photo === null) prev.innerHTML = `<img src="${src}" alt="">`; });
    s.querySelector('[data-file]').addEventListener('change', async e => {
      const f = e.target.files?.[0]; if (!f) return;
      try { photo = await shrinkPhoto(f); prev.innerHTML = `<img src="${photo}" alt="">`; rm.hidden = false; } catch (x) { say(x.message); }
    });
    rm.addEventListener('click', () => { photo = ''; prev.innerHTML = `<span>${ic('camera')}</span>`; rm.hidden = true; });
    form.addEventListener('submit', e => e.preventDefault());
    s.querySelector('[data-save]').addEventListener('click', async e => {
      const fd = Object.fromEntries(new FormData(form).entries());
      if (String(fd.name || '').trim().length < 2) { err.hidden = false; err.textContent = 'اكتب اسم الأمانة'; form.name.focus(); return; }
      const btn = e.currentTarget; busy(btn, true); err.hidden = true;
      try {
        await send({ action: 'save', name: fd.name, asset: { ...fd, id: a?.id || '' }, baseVersion: a?.version || 0, photo }, r => { say(a ? 'تم حفظ التعديل' : 'تم تسجيل الأمانة في الصندوق'); openAsset(r.id); });
      } catch (x) { err.hidden = false; err.textContent = x.message || 'تعذّر الحفظ'; } finally { busy(btn, false); }
    });
  }

  function openMove(a) {
    const s = openSheet(`${ic('move')} حركة على ${esc(a.code)}`, `
      <div class="ca-form">
        <div class="ca-movekinds">
          <label><input type="radio" name="kind" value="in" checked><span>${ic('in')}<b>إضافة كمية</b><small>وصلت قطع جديدة</small></span></label>
          <label><input type="radio" name="kind" value="out"><span>${ic('out')}<b>صرف / استهلاك</b><small>خرجت من الصندوق</small></span></label>
          <label><input type="radio" name="kind" value="handover"><span>${ic('hand')}<b>تسليم عهدة</b><small>انتقلت لمسؤول آخر</small></span></label>
          <label><input type="radio" name="kind" value="inspect"><span>${ic('check')}<b>فحص وجرد</b><small>تأكيد الحالة</small></span></label>
        </div>
        <div class="ca-now">المتوفر الآن: <b>${fmt(a.quantity)} ${esc(a.unit || 'قطعة')}</b> · أمين العهدة: <b>${esc(a.custodian || '—')}</b> · الحالة: <b>${COND[a.condition] || ''}</b></div>
        <div data-k="in out"><label class="ca-in wide"><span>الكمية *</span><input name="qty" inputmode="decimal" placeholder="0"></label></div>
        <div data-k="handover" hidden><div class="ca-row"><label class="ca-in"><span>أمين العهدة الجديد *</span><input name="custodian" maxlength="120"></label><label class="ca-in"><span>جواله</span><input name="custodianPhone" inputmode="tel" dir="ltr" maxlength="24"></label></div>
          <label class="ca-in wide"><span>المكان الجديد</span><input name="location" maxlength="160" value="${esc(a.location || '')}"></label></div>
        <div data-k="inspect" hidden><div class="ca-seg">${CONDS.map(([k, l]) => `<label><input type="radio" name="condition" value="${k}" ${a.condition === k ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div></div>
        <label class="ca-in wide"><span>البيان / ملاحظة</span><textarea name="note" rows="2" maxlength="1000" placeholder="مثال: صُرفت لنشاط الأطفال، أو استلمها فلان"></textarea></label>
        <div class="ca-err" role="alert" hidden></div>
      </div>`, `<button class="ca-btn" data-close>إلغاء</button><button class="ca-btn primary" data-save>${ic('check')}تسجيل الحركة</button>`);
    const box = s.querySelector('.ca-form'), err = s.querySelector('.ca-err');
    const kind = () => box.querySelector('[name=kind]:checked').value;
    const sync = () => box.querySelectorAll('[data-k]').forEach(d => { d.hidden = !d.dataset.k.split(' ').includes(kind()); });
    box.addEventListener('change', e => { if (e.target.name === 'kind') sync(); });
    s.querySelector('[data-save]').addEventListener('click', async e => {
      const g = n => box.querySelector(`[name=${n}]`)?.value || '';
      const body = { action: 'move', id: a.id, name: a.name, kind: kind(), qty: g('qty'), note: g('note'), custodian: g('custodian'), custodianPhone: g('custodianPhone'), location: g('location'), condition: box.querySelector('[name=condition]:checked')?.value || '' };
      const btn = e.currentTarget; busy(btn, true); err.hidden = true;
      try { await send(body, () => { say('تم تسجيل الحركة'); openAsset(a.id); }); } catch (x) { err.hidden = false; err.textContent = x.message || 'تعذّر الحفظ'; } finally { busy(btn, false); }
    });
  }

  function openArchive(a) {
    const s = openSheet(`${ic('archive')} أرشفة ${esc(a.code)}`, `
      <div class="ca-form"><p class="ca-muted">الأرشفة لا تحذف شيئاً: تبقى الأمانة وسجلها محفوظين في تبويب «الأرشيف» ويمكن استرجاعها في أي وقت.</p>
      <div class="ca-seg wrap">${['تالفة ولا يمكن إصلاحها', 'استُهلكت بالكامل', 'سُلّمت لجهة أخرى', 'مفقودة', 'أُعيدت لصاحبها'].map((r, i) => `<label><input type="radio" name="r" value="${r}" ${i ? '' : ''}><span>${r}</span></label>`).join('')}</div>
      <label class="ca-in wide"><span>سبب الأرشفة *</span><textarea name="reason" rows="2" maxlength="300"></textarea></label>
      <div class="ca-err" role="alert" hidden></div></div>`, `<button class="ca-btn" data-close>إلغاء</button><button class="ca-btn danger" data-save>${ic('archive')}أرشفة الأمانة</button>`);
    const ta = s.querySelector('[name=reason]'), err = s.querySelector('.ca-err');
    s.querySelector('.ca-seg').addEventListener('change', e => { ta.value = e.target.value; });
    s.querySelector('[data-save]').addEventListener('click', async e => {
      if (ta.value.trim().length < 2) { err.hidden = false; err.textContent = 'اكتب سبب الأرشفة'; return; }
      const btn = e.currentTarget; busy(btn, true);
      try { await send({ action: 'archive', id: a.id, name: a.name, reason: ta.value }, () => { say('نُقلت الأمانة إلى الأرشيف'); openAsset(a.id); }); } catch (x) { err.hidden = false; err.textContent = x.message; } finally { busy(btn, false); }
    });
  }

  async function exportXlsx() {
    if (typeof ctx.downloadXLSX !== 'function') return say('التصدير غير متاح');
    const list = visible();
    if (!list.length) return say('لا توجد أمانات لتصديرها');
    const head = ['#', 'الرمز', 'اسم الأمانة', 'التصنيف', 'الكمية', 'الوحدة', 'الحالة', 'المكان', 'أمين العهدة', 'جوال أمين العهدة', 'المصدر', 'الجهة / المتبرع', 'تاريخ الاستلام', 'القيمة التقديرية', 'الرقم التسلسلي', 'ملاحظات'];
    if (S.tab === 'archived') head.push('سبب الأرشفة');
    const rows = list.map((a, i) => { const r = [i + 1, a.code, a.name, CAT[a.category]?.l || '', a.quantity, a.unit, COND[a.condition] || '', a.location, a.custodian, a.custodianPhone, SRC[a.source] || '', a.sourceName, dmy(a.receivedAt), a.value ?? '', a.serial, a.notes]; if (S.tab === 'archived') r.push(a.archiveReason); return r; });
    const title = S.tab === 'archived' ? 'أرشيف صندوق الأمانات' : 'صندوق الأمانات' + (S.cat ? ' — ' + CAT[S.cat].l : '');
    await ctx.downloadXLSX([head, ...rows], title + '.xlsx', { headerRow: 1, title });
  }
}
