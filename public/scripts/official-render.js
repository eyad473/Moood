/* الإصدارات الرسمية — العارض المشترك بين الخادم (صفحة الرابط) والمحرر (المعاينة وPDF).
 * cleanHtml(): يقبل التنسيق المسموح فقط، ويُطبَّق على كل ما يُكتب أو يُلصق أو يُحفظ.
 * flowHtml(d): الوثيقة كلها متتابعة. paginate(): يوزّعها على صفحات A4 داخل المتصفح.
 * d = { c: المحتوى، ref, edition, url, qr:{n,path}, status } */
export const KINDS = { '': ['بدون نوع', ''], policy: ['سياسة وتعليمات', 'Policy'], circular: ['تعميم إداري', 'Circular'], decision: ['قرار إداري', 'Decision'], notice: ['إعلان رسمي', 'Notice'], letter: ['خطاب رسمي', 'Official Letter'], meeting: ['دعوة اجتماع', 'Meeting Invitation'], other: ['وثيقة رسمية', 'Official Document'] };
/* sys: خط من خطوط الكمبيوتر، يُستعمل إذا كان على الجهاز، وبعده بديل مفتوح نقدّمه نحن */
export const FONTS = {
  arial: { label: 'Arial', sys: 'Arial', css: 'Arial, "OD Naskh", "OD Arimo", sans-serif' },
  times: { label: 'Times New Roman', sys: 'Times New Roman', css: '"Times New Roman", "OD Naskh", "OD Tinos", serif' },
  simplified: { label: 'Simplified Arabic', sys: 'Simplified Arabic', css: '"Simplified Arabic", "OD Naskh", "OD Tinos", serif' },
  traditional: { label: 'Traditional Arabic', sys: 'Traditional Arabic', css: '"Traditional Arabic", "OD Amiri", serif' },
  sakkal: { label: 'Sakkal Majalla', sys: 'Sakkal Majalla', css: '"Sakkal Majalla", "OD Amiri", serif' },
  tahoma: { label: 'Tahoma', sys: 'Tahoma', css: 'Tahoma, "OD Plex", sans-serif' },
  calibri: { label: 'Calibri', sys: 'Calibri', css: 'Calibri, "OD Plex", sans-serif' },
  segoe: { label: 'Segoe UI', sys: 'Segoe UI', css: '"Segoe UI", "OD Plex", sans-serif' },
  naskh: { label: 'نسخ (Noto Naskh)', css: '"OD Naskh", "OD Tinos", serif' },
  amiri: { label: 'أميري (Amiri)', css: '"OD Amiri", serif' },
  kufi: { label: 'كوفي (Noto Kufi)', css: '"OD Kufi", "OD Arimo", sans-serif' },
  plex: { label: 'IBM Plex Arabic', css: '"OD Plex", sans-serif' }
};
export const SIZES = [10, 11, 12, 13, 14, 15, 16, 18, 20, 22, 24, 28, 32, 36, 48];
const T = {
  ar: { org: 'إدارة مخيم أبو عريبان', ref: 'الرقم المرجعي', date: 'التاريخ', hijri: 'الموافق', edition: 'الإصدار', page: (a, b) => `صفحة ${a} من ${b}`, verify: 'للتحقق من صحة الوثيقة', verifyText: 'امسح الرمز أو افتح الرابط، وطابق الرقم المرجعي والنص.', noref: 'يُمنح عند الإصدار', basmala: 'بسم الله الرحمن الرحيم' },
  en: { org: 'Abu Oreiban Camp Administration', ref: 'Reference', date: 'Date', hijri: 'Hijri', edition: 'Edition', page: (a, b) => `Page ${a} of ${b}`, verify: 'Verify this document', verifyText: 'Scan the code or open the link, then compare the reference and the text.', noref: 'Assigned on issue', basmala: '' }
};
export const words = c => T[c?.lang === 'en' ? 'en' : 'ar'];
export const kindName = c => c?.kind && KINDS[c.kind] ? KINDS[c.kind][c.lang === 'en' ? 1 : 0] : '';
export const refText = (year, seq, lang) => lang === 'en' ? `AOC/${year}/${String(seq).padStart(3, '0')}` : `م.أ.ع / ${year} / ${String(seq).padStart(3, '0')}`;
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const day = d => { const t = /^\d{4}-\d{2}-\d{2}$/.test(d || '') ? new Date(d + 'T12:00:00Z') : null; return t && Number.isFinite(+t) ? t : null; };
export function dateText(d, lang) { const t = day(d); return t ? new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(t) : ''; }
export function hijriText(d, lang) { const t = day(d); if (!t) return ''; try { return new Intl.DateTimeFormat((lang === 'en' ? 'en' : 'ar') + '-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(t); } catch { return ''; } }

/* ---------- تنقية النص المنسّق ---------- */
const INLINE = new Set(['b', 'i', 'u', 's', 'sub', 'sup', 'span', 'a', 'br']), BLOCK = new Set(['p', 'h2', 'h3', 'ul', 'ol', 'li', 'blockquote', 'table', 'tbody', 'tr', 'td', 'th', 'hr']);
const AS = { strong: 'b', em: 'i', del: 's', strike: 's', ins: 'u', font: 'span', div: 'p', h1: 'h2', h4: 'h3', h5: 'h3', h6: 'h3' };
const DROP = new Set(['script', 'style', 'title', 'xml', 'head', 'svg', 'math', 'iframe', 'object', 'template', 'noscript', 'textarea', 'select']);
const decode = s => s.replace(/&(quot|amp|lt|gt|#39|apos|nbsp);/g, (m, k) => ({ quot: '"', amp: '&', lt: '<', gt: '>', '#39': "'", apos: "'", nbsp: ' ' }[k]));
const COLOR = /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]{3,40}\))$/i;
function fontOf(v) { const n = v.split(',')[0].replace(/["']/g, '').trim().toLowerCase(); return Object.values(FONTS).find(f => f.css.split(',')[0].replace(/"/g, '').toLowerCase() === n); }
function cleanStyle(raw) {
  const out = {};
  for (const d of raw.split(';')) {
    const at = d.indexOf(':'); if (at < 0) continue;
    const k = d.slice(0, at).trim().toLowerCase(), v = d.slice(at + 1).replace(/!important/i, '').trim();
    if (k === 'font-family') { const f = fontOf(v); if (f) out[k] = f.css; }
    else if (k === 'font-size') { const m = v.match(/^([\d.]{1,8})(pt|px)$/); if (m) out[k] = Math.min(72, Math.max(7, Math.round(m[1] * (m[2] === 'px' ? .75 : 1) * 2) / 2)) + 'pt'; }
    else if (k === 'text-align' && /^(right|left|center|justify|start|end)$/.test(v)) out[k] = v;
    else if (k === 'direction' && /^(rtl|ltr)$/.test(v)) out[k] = v;
    else if (k === 'font-weight' && /^(bold|normal|[1-9]00)$/.test(v)) out[k] = v;
    else if (k === 'font-style' && /^(italic|normal)$/.test(v)) out[k] = v;
    else if (/^text-decoration(-line)?$/.test(k)) { const m = v.match(/\b(underline|line-through|none)\b/g); if (m) out['text-decoration'] = [...new Set(m)].join(' '); }
    else if ((k === 'color' || k === 'background-color') && COLOR.test(v) && !/^rgba\(.*,\s*0\)$/.test(v)) out[k] = v;
    else if (k === 'line-height' && /^[1-3](\.\d{1,2})?$/.test(v)) out[k] = v;
  }
  return Object.entries(out).map(([k, v]) => `${k}: ${v}`).join('; ');
}
function cleanAttrs(tag, raw) {
  const a = {}; for (const m of raw.matchAll(/([a-zA-Z-]{1,30})\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g)) a[m[1].toLowerCase()] = decode(m[2] ?? m[3] ?? m[4] ?? '');
  let style = a.style || ''; if (a.align) style = `text-align:${a.align.toLowerCase()};` + style;
  let out = ''; const s = tag === 'br' || tag === 'hr' ? '' : cleanStyle(style); if (s) out += ` style="${esc(s)}"`;
  if (/^(rtl|ltr)$/i.test(a.dir || '')) out += ` dir="${a.dir.toLowerCase()}"`;
  if (tag === 'hr' && a.class === 'pb') out += ' class="pb"';
  if (tag === 'td' || tag === 'th') for (const k of ['colspan', 'rowspan']) { const n = parseInt(a[k], 10); if (n > 1 && n <= 50) out += ` ${k}="${n}"`; }
  if (tag === 'ol') { const n = parseInt(a.start, 10); if (n > 1 && n < 10000) out += ` start="${n}"`; }
  if (tag === 'a' && /^(https?:\/\/|mailto:|tel:)/i.test(a.href || '')) out += ` href="${esc(a.href.slice(0, 500))}" rel="noopener"`;
  return out;
}
export function cleanHtml(html) {
  const out = [], stack = []; let drop = '';
  const top = () => stack[stack.length - 1], close = () => out.push(`</${stack.pop()}>`), has = t => stack.includes(t);
  const upTo = t => { while (has(t)) { const x = top(); close(); if (x === t) return; } };
  const textHome = () => { if (!stack.some(t => ['p', 'h2', 'h3', 'li', 'td', 'th'].includes(t))) { while (stack.length && INLINE.has(top())) close(); if (['ul', 'ol'].includes(top())) { out.push('<li>'); stack.push('li'); } else if (!['table', 'tbody', 'tr'].includes(top())) { out.push('<p>'); stack.push('p'); } else return false; } return true; };
  for (const m of String(html ?? '').replace(/\u0000/g, '').matchAll(/<!--[\s\S]*?(?:-->|$)|<(\/?)([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^'">]){0,4000})>|[^<]+|</g)) {
    const [tok, end, name, raw] = m; let tag = name?.toLowerCase();
    if (drop) { if (end && tag === drop) drop = ''; continue; }
    if (tok.startsWith('<!--')) continue;
    if (!tag) {
      if (!tok.trim() && !stack.some(t => ['p', 'h2', 'h3', 'li', 'td', 'th'].includes(t))) continue;
      if (textHome()) out.push(tok.replace(/&(?!(?:[a-z]{2,8}|#\d{1,6}|#x[\da-f]{1,5});)/gi, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'));
      continue;
    }
    if (!end && DROP.has(tag) && !raw.endsWith('/')) { drop = tag; continue; }
    tag = AS[tag] || tag;
    if (!INLINE.has(tag) && !BLOCK.has(tag)) continue;
    if (end) { if (tag !== 'br' && tag !== 'hr') upTo(tag); continue; }
    if (tag === 'br') { if (textHome()) out.push('<br>'); continue; }
    if (INLINE.has(tag)) { if (!textHome()) continue; }
    else {
      while (stack.length && (INLINE.has(top()) || ['p', 'h2', 'h3'].includes(top()))) { if (out[out.length - 1].startsWith(`<${top()}`)) { out.pop(); stack.pop(); } else close(); } // لا كتلة داخل فقرة، ولا يبقى غلاف فارغ
      if (tag === 'li') { if (top() === 'li') close(); if (!['ul', 'ol'].includes(top())) { out.push('<ul>'); stack.push('ul'); } }
      if (tag === 'tr') { while (['td', 'th', 'tr'].includes(top())) close(); if (!has('table')) continue; }
      if (tag === 'td' || tag === 'th') { if (top() === 'td' || top() === 'th') close(); if (top() !== 'tr') continue; }
      if (tag === 'tbody' && top() !== 'table') continue;
      if (tag === 'hr') { if (!stack.length) out.push(`<hr${cleanAttrs(tag, raw)}>`); continue; }
    }
    out.push(`<${tag}${cleanAttrs(tag, raw)}>`); stack.push(tag);
  }
  while (stack.length) close();
  return out.join('');
}
export const plain = html => String(html || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

/* ---------- أجزاء الوثيقة ---------- */
export const headHtml = () => `<div class="od-head" contenteditable="false"><div class="od-org"><b>إدارة مخيم أبو عريبان</b><span>الإصدارات الرسمية</span></div><img src="/assets/camp-mark.png" alt="" width="84" height="91"><div class="od-org od-en" lang="en" dir="ltr"><b>Abu Oreiban Camp</b><span>Camp Administration</span></div></div>`;
export function topHtml(d) {
  const c = d.c, w = words(c), out = [];
  if (c.basmala && w.basmala) out.push(`<p class="b od-basmala">${w.basmala}</p>`);
  const meta = [[w.ref, d.ref || w.noref], [w.date, dateText(c.date, c.lang)], c.hijri && [w.hijri, hijriText(c.date, c.lang)], (d.edition || 1) > 1 && [w.edition, d.edition]].filter(x => x && x[1]);
  if (c.meta) out.push(`<dl class="b od-meta">${meta.map(([k, v]) => `<div><dt>${k}:</dt> <dd>${esc(v)}</dd></div>`).join('')}</dl>`);
  if (c.showTitle || kindName(c)) out.push(`<div class="b od-title">${kindName(c) ? `<span>${esc(kindName(c))}</span>` : ''}${c.showTitle ? `<h1>${esc(c.title || '…')}</h1>` : ''}</div>`);
  return out.join('\n');
}
export function endHtml(d) {
  const c = d.c, w = words(c), sig = [[c.signName, c.signRole], [c.sign2Name, c.sign2Role]].filter(x => x[0] || x[1]);
  if (!sig.length && !(d.qr && c.verify)) return '';
  return `<div class="b od-end">${sig.length ? `<div class="od-signs">${sig.map(([n, r]) => `<div><span>${esc(r)}</span><i></i><b>${esc(n)}</b></div>`).join('')}</div>` : ''}${d.qr && c.verify ? `<div class="od-verify"><svg viewBox="-1 -1 ${d.qr.n + 2} ${d.qr.n + 2}" width="84" height="84" shape-rendering="crispEdges" role="img" aria-label="QR"><path fill="#000" d="${esc(d.qr.path)}"/></svg><div><b>${w.verify}</b><span>${w.verifyText}</span><bdi dir="ltr">${esc(bare(d.url))}</bdi></div></div>` : ''}</div>`;
}
export const bare = u => String(u || '').replace(/^https?:\/\//, '');
export const flowHtml = d => `${topHtml(d)}\n<div class="od-free">${d.c.html || ''}</div>\n${endHtml(d)}`;
export const attrs = c => ({ lang: c.lang === 'en' ? 'en' : 'ar', dir: c.lang === 'en' ? 'ltr' : 'rtl', style: `--odf:${(FONTS[c.font] || FONTS.arial).css};--ods:${SIZES.includes(Number(c.size)) ? Number(c.size) : 14}pt` });

/* ---------- توزيع الصفحات ----------
 * يُقاس في حاوية مخفية فيعمل حتى لو كانت الصفحات غير معروضة. الفقرة تنقسم عند السطر، والجدول بين الأسطر، والقائمة بين البنود. */
export function paginate(flow, out, d) {
  const doc = flow.ownerDocument, w = words(d.c), a = attrs(d.c), el = (cls, html = '') => { const e = doc.createElement('div'); e.className = cls; e.innerHTML = html; return e; };
  const hold = el('od-hold'), box = el('od od-sheets'); box.lang = a.lang; box.dir = a.dir; box.setAttribute('style', a.style); hold.append(box); doc.body.append(hold);
  const pages = []; let body;
  const add = () => {
    const p = el('od-page', (pages.length ? `<div class="od-run"><img src="/assets/camp-mark.png" alt="" width="26" height="28"><span>${w.org}</span><b>${esc(d.c.title)}</b></div>` : headHtml()) + `<div class="od-body"></div><div class="od-foot"><span>${d.c.meta ? esc(d.ref || w.noref) : ''}${d.c.meta && (d.edition || 1) > 1 ? ` — ${w.edition} ${d.edition}` : ''}</span><bdi dir="ltr">${esc(bare(d.url))}</bdi><span class="pg"></span></div>`);
    box.append(p); pages.push(p); body = p.querySelector('.od-body');
  };
  const floor = () => body.getBoundingClientRect().bottom + .5;
  const fits = e => e.getBoundingClientRect().bottom <= floor();
  /* يقطع e عند نهاية الصفحة ويعيد الباقي، أو null إذا لا يتسع منه شيء */
  const cut = e => {
    if (e.tagName === 'TABLE' || e.tagName === 'UL' || e.tagName === 'OL' || e.tagName === 'BLOCKQUOTE') {
      const host = e.tagName === 'TABLE' ? e.tBodies[0] || e : e, kids = [...host.children], i = kids.findIndex(k => !fits(k)); if (i < 0) return null;
      const rest = e.cloneNode(false); let into = rest; if (host !== e) { into = host.cloneNode(false); rest.append(into); }
      const part = e.tagName === 'TABLE' ? null : cut(kids[i]); // البند الطويل ينقسم هو أيضاً
      if (i === 0 && !part) return null;
      if (e.tagName === 'OL') rest.start = (e.start || 1) + i + (part ? 1 : 0);
      if (part) { if (e.tagName !== 'BLOCKQUOTE') part.classList.add('cont'); into.append(part); }
      into.append(...kids.slice(part ? i + 1 : i));
      if (e.tagName === 'OL' && part) { part.value = rest.start - 1; const n = part.nextElementSibling; if (n) n.value = rest.start; }
      return rest;
    }
    if (!/^(P|LI|H2|H3)$/.test(e.tagName)) return null;
    const tw = doc.createTreeWalker(e, 4), nodes = []; let total = 0; while (tw.nextNode()) { nodes.push([tw.currentNode, total]); total += tw.currentNode.length; }
    if (total < 2) return null;
    const at = n => { let k = nodes.length - 1; while (nodes[k][1] > n) k--; return [nodes[k][0], n - nodes[k][1]]; }, r = doc.createRange(), bottom = floor(), topOf = e.getBoundingClientRect().top;
    const ok = n => { r.setStart(e, 0); r.setEnd(...at(n)); const q = r.getClientRects(); let b = 0; for (const x of q) if (x.bottom > b) b = x.bottom; return b <= bottom; };
    let lo = 0, hi = total; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (ok(m)) lo = m; else hi = m - 1; }
    const text = e.textContent; while (lo > 0 && lo < total && !/\s/.test(text[lo - 1])) lo--; // لا تُقطع كلمة
    if (lo < 1 || lo >= total) return null;
    r.setStart(e, 0); r.setEnd(...at(lo)); const h = parseFloat(doc.defaultView.getComputedStyle(e).lineHeight) || 24;
    if (r.getBoundingClientRect().bottom - topOf < h * 1.5 && body.children.length > 1) return null; // سطر واحد لا يبقى وحده
    r.setStart(...at(lo)); r.setEnd(e, e.childNodes.length); const rest = e.cloneNode(false); rest.removeAttribute('id'); rest.append(r.extractContents()); return rest;
  };
  add();
  const list = [...flow.children].flatMap(x => x.classList.contains('od-free') ? [...x.children] : x.classList.contains('b') ? [x] : []);
  for (const src of list) {
    if (src.tagName === 'HR' && src.className === 'pb') { if (body.children.length) add(); continue; }
    let b = src.cloneNode(true); b.removeAttribute('contenteditable'); body.append(b);
    for (let guard = 0; guard < 300 && !fits(b); guard++) {
      const rest = cut(b);
      if (rest) { add(); body.append(rest); b = rest; continue; }
      if (body.children.length < 2) break; // جزء لا ينقسم وأطول من صفحة
      const carry = [b]; b.remove();
      if (b.classList.contains('od-end') && body.children.length > 1 && body.lastElementChild.offsetHeight < 200) { carry.unshift(body.lastElementChild); body.lastElementChild.remove(); } // التوقيع لا يبقى وحده في صفحة
      while (body.children.length > 1 && /^H[23]$/.test(body.lastElementChild.tagName)) { carry.unshift(body.lastElementChild); body.lastElementChild.remove(); } // العنوان مع ما بعده
      add(); body.append(...carry);
    }
  }
  pages.forEach((p, i) => { p.querySelector('.pg').textContent = w.page(i + 1, pages.length); });
  out.replaceChildren(box); hold.remove();
  return pages;
}
