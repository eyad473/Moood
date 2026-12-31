/* الإصدارات الرسمية — العارض المشترك بين الخادم (صفحة الرابط) والمحرر (المعاينة وPDF).
 * flowHtml(d): الوثيقة كلها كقائمة كتل متتابعة. paginate(): يوزّع الكتل على صفحات A4 داخل المتصفح.
 * d = { c: المحتوى، ref, edition, url, qr:{n,path}, status } */
export const KINDS = { policy: ['سياسة وتعليمات', 'Policy'], circular: ['تعميم إداري', 'Circular'], decision: ['قرار إداري', 'Decision'], notice: ['إعلان رسمي', 'Notice'], letter: ['خطاب رسمي', 'Official Letter'], meeting: ['دعوة اجتماع', 'Meeting Invitation'], charter: ['مدونة سلوك', 'Code of Conduct'], other: ['وثيقة رسمية', 'Official Document'] };
/* sys: خط من خطوط الكمبيوتر، يُستعمل إذا كان على الجهاز، وبعده بديل مفتوح نقدّمه نحن */
export const FONTS = {
  arial: { label: 'Arial', sys: 'Arial', css: 'Arial,"OD Naskh","OD Arimo",sans-serif' },
  times: { label: 'Times New Roman', sys: 'Times New Roman', css: '"Times New Roman","OD Naskh","OD Tinos",serif' },
  simplified: { label: 'Simplified Arabic', sys: 'Simplified Arabic', css: '"Simplified Arabic","OD Naskh","OD Tinos",serif' },
  traditional: { label: 'Traditional Arabic', sys: 'Traditional Arabic', css: '"Traditional Arabic","OD Amiri",serif' },
  sakkal: { label: 'Sakkal Majalla', sys: 'Sakkal Majalla', css: '"Sakkal Majalla","OD Amiri",serif' },
  tahoma: { label: 'Tahoma', sys: 'Tahoma', css: 'Tahoma,"OD Plex",sans-serif' },
  calibri: { label: 'Calibri', sys: 'Calibri', css: 'Calibri,"OD Plex",sans-serif' },
  segoe: { label: 'Segoe UI', sys: 'Segoe UI', css: '"Segoe UI","OD Plex",sans-serif' },
  naskh: { label: 'نسخ (Noto Naskh)', css: '"OD Naskh","OD Tinos",serif' },
  amiri: { label: 'أميري (Amiri)', css: '"OD Amiri",serif' },
  kufi: { label: 'كوفي (Noto Kufi)', css: '"OD Kufi","OD Arimo",sans-serif' },
  plex: { label: 'IBM Plex Arabic', css: '"OD Plex",sans-serif' }
};
export const SIZES = [12, 13, 14, 15, 16];
export const NUMBERING = { article: 'المادة (1)، المادة (2)', ordinal: 'أولاً، ثانياً', none: 'بدون ترقيم' };
const T = {
  ar: { org: 'إدارة مخيم أبو عريبان', ref: 'الرقم المرجعي', date: 'التاريخ', hijri: 'الموافق', eff: 'يسري من', rev: 'تاريخ المراجعة', to: 'موجّه إلى', edition: 'الإصدار', toc: 'المحتويات', cc: 'نسخة إلى', page: (a, b) => `صفحة ${a} من ${b}`, verify: 'للتحقق من صحة الوثيقة', verifyText: 'امسح الرمز أو افتح الرابط، وطابق الرقم المرجعي والنص. المعتمد هو النص المنشور على الرابط.', draft: 'مسودة', noref: 'يُمنح عند الإصدار', basmala: 'بسم الله الرحمن الرحيم' },
  en: { org: 'Abu Oreiban Camp Administration', ref: 'Reference', date: 'Date', hijri: 'Hijri', eff: 'Effective from', rev: 'Review date', to: 'To', edition: 'Edition', toc: 'Contents', cc: 'Copy to', page: (a, b) => `Page ${a} of ${b}`, verify: 'Verify this document', verifyText: 'Scan the code or open the link, then compare the reference and the text. The text published at the link prevails.', draft: 'DRAFT', noref: 'Assigned on issue', basmala: '' }
};
export const words = c => T[c?.lang === 'en' ? 'en' : 'ar'];
export const kindName = c => (KINDS[c?.kind] || KINDS.other)[c?.lang === 'en' ? 1 : 0];
export const refText = (year, seq, lang) => (lang === 'en' ? 'AOC/' : 'م.أ.ع / ') + (lang === 'en' ? `${year}/${String(seq).padStart(3, '0')}` : `${year} / ${String(seq).padStart(3, '0')}`);
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const day = d => { const t = /^\d{4}-\d{2}-\d{2}$/.test(d || '') ? new Date(d + 'T12:00:00Z') : null; return t && Number.isFinite(+t) ? t : null; };
export function dateText(d, lang) { const t = day(d); return t ? new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(t) : ''; }
export function hijriText(d, lang) { const t = day(d); if (!t) return ''; try { return new Intl.DateTimeFormat((lang === 'en' ? 'en' : 'ar') + '-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(t); } catch { return ''; } }
const ORD = ['أولاً', 'ثانياً', 'ثالثاً', 'رابعاً', 'خامساً', 'سادساً', 'سابعاً', 'ثامناً', 'تاسعاً', 'عاشراً'];
export function sectionLabel(c, i) {
  const en = c.lang === 'en';
  if (c.num === 'article') return en ? `Article ${i + 1}` : `المادة (${i + 1})`;
  if (c.num === 'ordinal') return en ? `${i + 1}.` : ORD[i] || `${i + 1}.`;
  return '';
}
const lines = t => String(t || '').split(/\n+/).map(x => x.trim()).filter(Boolean);
/* لصق قائمة مرقّمة أصلاً: يُحذف ترقيمها حتى لا يتكرر مع ترقيمنا */
const unmark = t => t.replace(/^\s*(?:[-–•*▪●]|\(?[\d٠-٩]{1,2}(?:[.\/][\d٠-٩]{1,2})?\s*[-–.):]\)?)\s+/, '');
/* الخانات التي يجب تعبئتها قبل الإصدار: [هكذا] */
export function openFields(c) {
  const all = [c.title, c.to, c.intro, c.closing, c.signName, c.signRole, c.sign2Name, c.sign2Role, c.cc, ...(c.sections || []).flatMap(s => [s.h, s.t])].join('\n');
  return [...new Set(all.match(/\[[^\[\]\n]{1,80}\]/g) || [])];
}
/* العربية داخل رابط أو رقم: تُعزل حتى لا ينقلب ترتيبها */
const para = (t, cls = '') => `<p class="b ${cls}"><span class="tx">${esc(t)}</span></p>`;

export const headHtml = () => `<div class="od-head"><div class="od-org"><b>إدارة مخيم أبو عريبان</b><span>الإصدارات الرسمية</span></div><img src="/assets/camp-mark.png" alt="" width="84" height="91"><div class="od-org od-en" lang="en" dir="ltr"><b>Abu Oreiban Camp</b><span>Camp Administration</span></div></div>`;

export function flowHtml(d) {
  const c = d.c, w = words(c), out = [], sections = (c.sections || []).filter(s => (s.h || '').trim() || (s.t || '').trim());
  if (c.basmala && w.basmala) out.push(`<p class="b od-basmala">${w.basmala}</p>`);
  const meta = [[w.ref, d.ref || w.noref], [w.date, dateText(c.date, c.lang)], c.hijri && [w.hijri, hijriText(c.date, c.lang)], (d.edition || 1) > 1 && [w.edition, d.edition], c.effective && [w.eff, dateText(c.effective, c.lang)], c.review && [w.rev, dateText(c.review, c.lang)]].filter(x => x && x[1]);
  out.push(`<dl class="b od-meta">${meta.map(([k, v]) => `<div><dt>${k}:</dt> <dd>${esc(v)}</dd></div>`).join('')}</dl>`);
  out.push(`<div class="b od-title"><span>${esc(kindName(c))}</span><h1>${esc(c.title || '…')}</h1></div>`);
  if (c.to) out.push(`<p class="b od-to"><b>${w.to}:</b> ${esc(c.to)}</p>`);
  for (const p of lines(c.intro)) out.push(para(p));
  if (c.toc && sections.length > 2) out.push(`<nav class="b od-toc${sections.length > 8 ? ' two' : ''}"><b>${w.toc}</b><ol style="--r:${Math.ceil(sections.length / 2)}">${sections.map((s, i) => `<li><a href="#s${i + 1}"><span>${esc([sectionLabel(c, i), s.h].filter(Boolean).join(c.num === 'ordinal' ? ' ' : ': '))}</span><i></i><em data-ref="${i + 1}"></em></a></li>`).join('')}</ol></nav>`);
  sections.forEach((s, i) => {
    const label = sectionLabel(c, i);
    if (s.h || label) out.push(`<h2 class="b keep" id="s${i + 1}" data-sec="${i + 1}">${label ? `<span class="n">${label}${s.h ? c.num === 'ordinal' && c.lang === 'en' ? ' ' : ': ' : ''}</span>` : ''}${esc(s.h)}</h2>`);
    lines(s.t).forEach((t, k) => out.push(s.mode === 'text' ? para(t) : `<div class="b od-item"><span class="k">${s.mode === 'bullets' ? '•' : c.num === 'none' ? `${k + 1}.` : `${i + 1}.${k + 1}`}</span><p class="tx">${esc(unmark(t))}</p></div>`));
  });
  for (const p of lines(c.closing)) out.push(para(p, 'od-closing'));
  const sig = [[c.signName, c.signRole], [c.sign2Name, c.sign2Role]].filter(x => x[0] || x[1]);
  const shown = String(d.url || '').replace(/^https?:\/\//, '');
  out.push(`<div class="b od-end">${sig.length ? `<div class="od-signs">${sig.map(([n, r]) => `<div><span>${esc(r)}</span><i></i><b>${esc(n)}</b></div>`).join('')}</div>` : ''}${c.cc ? `<p class="od-cc"><b>${w.cc}:</b> ${esc(lines(c.cc).join(c.lang === 'en' ? '; ' : '، '))}</p>` : ''}${d.qr ? `<div class="od-verify"><svg viewBox="-1 -1 ${d.qr.n + 2} ${d.qr.n + 2}" width="84" height="84" shape-rendering="crispEdges" role="img" aria-label="QR"><path fill="#000" d="${esc(d.qr.path)}"/></svg><div><b>${w.verify}</b><span>${w.verifyText}</span><bdi dir="ltr">${esc(shown)}</bdi></div></div>` : ''}</div>`);
  return out.join('\n');
}
export const attrs = c => ({ lang: c.lang === 'en' ? 'en' : 'ar', dir: c.lang === 'en' ? 'ltr' : 'rtl', style: `--odf:${(FONTS[c.font] || FONTS.arial).css};--ods:${SIZES.includes(Number(c.size)) ? Number(c.size) : 14}pt` });

/* يوزّع كتل flow على صفحات A4 داخل out. يُقاس في حاوية مخفية فيعمل حتى لو كانت الصفحات غير معروضة. */
export function paginate(flow, out, d) {
  const doc = flow.ownerDocument, w = words(d.c), a = attrs(d.c), el = (cls, html = '') => { const e = doc.createElement('div'); e.className = cls; e.innerHTML = html; return e; };
  const hold = el('od-hold'), box = el('od od-sheets'); box.lang = a.lang; box.dir = a.dir; box.setAttribute('style', a.style); hold.append(box); doc.body.append(hold);
  const pages = []; let body;
  const add = () => {
    const first = !pages.length, p = el('od-page', (first ? headHtml() : `<div class="od-run"><img src="/assets/camp-mark.png" alt="" width="26" height="28"><span>${w.org}</span><b>${esc(d.c.title)}</b></div>`) + `<div class="od-body"></div><div class="od-foot"><span>${esc(d.ref || w.noref)}${(d.edition || 1) > 1 ? ` — ${w.edition} ${d.edition}` : ''}</span><bdi dir="ltr">${esc(String(d.url || '').replace(/^https?:\/\//, ''))}</bdi><span class="pg"></span></div>`);
    if (d.status === 'draft') p.append(el('od-mark', w.draft));
    box.append(p); pages.push(p); body = p.querySelector('.od-body');
  };
  const over = () => body.scrollHeight > body.clientHeight + 1;
  const split = b => { // كتلة أطول من صفحة كاملة: تُقسم عند آخر كلمة تتسع
    for (;;) {
      const t = b.querySelector('.tx'); if (!t || !over()) return;
      const ws = t.textContent.split(' '); let lo = 1, hi = ws.length - 1;
      if (hi < 1) return;
      while (lo < hi) { const m = (lo + hi + 1) >> 1; t.textContent = ws.slice(0, m).join(' '); if (over()) hi = m - 1; else lo = m; }
      t.textContent = ws.slice(0, lo).join(' ');
      const rest = b.cloneNode(true); rest.querySelector('.tx').textContent = ws.slice(lo).join(' '); const k = rest.querySelector('.k'); if (k) k.textContent = '';
      add(); body.append(rest); b = rest;
    }
  };
  add();
  for (const src of flow.querySelectorAll(':scope > .b')) {
    const b = src.cloneNode(true); if (b.id) b.id = 'p-' + b.id;
    b.querySelectorAll('a[href^="#s"]').forEach(x => x.setAttribute('href', '#p-' + x.getAttribute('href').slice(1)));
    body.append(b);
    if (!over()) continue;
    const tx = b.querySelector('.tx'), all = tx?.textContent || '';
    if (tx && b.offsetHeight > 200) { // فقرة طويلة: تبدأ في هذه الصفحة إن اتسعت لعدة أسطر منها
      tx.textContent = all.split(' ').slice(0, 45).join(' '); const room = !over(); tx.textContent = all;
      if (room) { split(b); continue; }
    }
    if (body.children.length > 1) {
      const carry = [b]; b.remove();
      if (b.classList.contains('od-end') && body.children.length > 2) { carry.unshift(body.lastElementChild); body.lastElementChild.remove(); } // التوقيع لا يبقى وحده في صفحة
      while (body.children.length > 1 && body.lastElementChild.classList.contains('keep')) { carry.unshift(body.lastElementChild); body.lastElementChild.remove(); }
      add(); body.append(...carry);
    }
    split(b);
  }
  pages.forEach((p, i) => { p.querySelector('.pg').textContent = w.page(i + 1, pages.length); });
  box.querySelectorAll('[data-ref]').forEach(e => { const i = pages.findIndex(p => p.querySelector(`[data-sec="${e.dataset.ref}"]`)); e.textContent = i < 0 ? '' : i + 1; });
  out.replaceChildren(box); hold.remove();
  return pages;
}
