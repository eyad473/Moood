/* PDF من صفحات A4 المعروضة: كل صفحة تُرسم بخطوط هذا الجهاز (ومنها Arial الأصلي) صورةً بدقة طباعة، فتظهر بنفس الشكل على أي جهاز. */
const SCALE = 2.1;
const dataUrl = async u => { const r = await fetch(u); if (!r.ok) throw new Error('تعذّر تحميل ' + u); const b = await r.blob(); return new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = no; f.readAsDataURL(b); }); };
async function inlineCss(cssUrl, family) { // الخطوط التي يستعملها هذا الخط فقط
  const css = await (await fetch(cssUrl)).text(), faces = css.match(/@font-face\{[^}]*\}/g) || [], keep = [];
  for (const f of faces) { const name = f.match(/font-family:("[^"]+")/)[1]; if (!family.includes(name)) continue; const u = f.match(/url\(([^)]+)\)/)[1]; keep.push(f.replace(u, await dataUrl(u))); }
  return keep.join('') + css.replace(/@font-face\{[^}]*\}/g, '').replace(/@page\{[^}]*\}/, '').replace(/@media print\{[\s\S]*$/, '');
}
const ascii = s => new TextEncoder().encode(s);
const hex = s => '<FEFF' + [...Array(s.length).keys()].map(i => s.charCodeAt(i).toString(16).padStart(4, '0')).join('').toUpperCase() + '>';
export function pdfFromJpegs(imgs, { title = '', author = '', lang = 'ar' } = {}) {
  const chunks = [], offs = []; let at = 0; const put = b => { if (typeof b === 'string') b = ascii(b); chunks.push(b); at += b.length; };
  const obj = (n, head, stream) => { offs[n] = at; put(`${n} 0 obj\n${head}\n`); if (stream) { put('stream\n'); put(stream); put('\nendstream\n'); } put('endobj\n'); };
  put('%PDF-1.4\n'); put(new Uint8Array([37, 226, 227, 207, 211, 10]));
  const kid = i => 4 + i * 3;
  obj(1, `<</Type/Catalog/Pages 2 0 R/Lang(${lang})/ViewerPreferences<</DisplayDocTitle true>>>>`);
  obj(2, `<</Type/Pages/Count ${imgs.length}/Kids[${imgs.map((_, i) => kid(i) + ' 0 R').join(' ')}]>>`);
  obj(3, `<</Title${hex(title)}/Author${hex(author)}>>`);
  imgs.forEach((m, i) => {
    const k = kid(i), c = 'q 595.28 0 0 841.89 0 0 cm /I Do Q';
    obj(k, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 595.28 841.89]/Resources<</XObject<</I ${k + 2} 0 R>>>>/Contents ${k + 1} 0 R>>`);
    obj(k + 1, `<</Length ${c.length}>>`, c);
    obj(k + 2, `<</Type/XObject/Subtype/Image/Width ${m.w}/Height ${m.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${m.bytes.length}>>`, m.bytes);
  });
  const x = at, n = 4 + imgs.length * 3;
  put(`xref\n0 ${n}\n0000000000 65535 f \n${offs.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${n}/Root 1 0 R/Info 3 0 R>>\nstartxref\n${x}\n%%EOF`);
  return new Blob(chunks, { type: 'application/pdf' });
}
export async function makePdf(pages, { cssUrl, family, title, author, lang, onPage }) {
  const css = await inlineCss(cssUrl, family), box = pages[0].parentElement, W = Math.round(794 * SCALE), H = Math.round(1123 * SCALE), out = [];
  const logos = new Map(); for (const i of box.querySelectorAll('img')) { const s = i.getAttribute('src'); if (!logos.has(s)) logos.set(s, await dataUrl(i.src)); }
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
  for (const [n, p] of pages.entries()) {
    onPage?.(n + 1, pages.length);
    const wrap = box.cloneNode(false); wrap.style.zoom = ''; wrap.append(p.cloneNode(true)); wrap.querySelectorAll('img').forEach(i => i.setAttribute('src', logos.get(i.getAttribute('src'))));
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 794 1123"><foreignObject x="0" y="0" width="794" height="1123"><div xmlns="http://www.w3.org/1999/xhtml"><style>${css.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</style>${new XMLSerializer().serializeToString(wrap)}</div></foreignObject></svg>`;
    const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await img.decode();
    // الخطوط والشعار المضمّنان قد يتأخران عن أول رسم، فيُعاد الرسم بعد مهلة قصيرة
    g.drawImage(img, 0, 0, W, H); await new Promise(r => setTimeout(r, n ? 60 : 350)); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.drawImage(img, 0, 0, W, H);
    const blob = await new Promise((ok, no) => cv.toBlob(b => b ? ok(b) : no(new Error('تعذّر رسم الصفحة')), 'image/jpeg', .86));
    out.push({ w: W, h: H, bytes: new Uint8Array(await blob.arrayBuffer()) });
  }
  return pdfFromJpegs(out, { title, author, lang });
}
/* هل الخط موجود فعلاً على هذا الجهاز بحروف عربية؟ (أندرويد مثلاً يستبدل Arial بخط آخر) */
export function hasFont(name) {
  const g = document.createElement('canvas').getContext('2d'), t = 'أبجد هوز حطي كلمن سعفص قرشت', m = f => { g.font = '60px ' + f; return g.measureText(t).width; };
  return ['monospace', 'serif', 'sans-serif'].filter(b => Math.abs(m(`"${name}",${b}`) - m(b)) > .5).length > 1; // أحدها قد يكون هو الخط الافتراضي نفسه
}
