// صورة وصل المساهمة الشهرية بهوية مخيم أبو عريبان، تُرسم داخل خادم MOOD (SVG ← PNG عبر resvg).
const C = { navy: '#0b3d6b', navy2: '#0f5a8f', green: '#23801f', red: '#8b1a1a', gold: '#f5b301', ink: '#13263b', muted: '#5b6f84', bg: '#f3f6fa', line: '#dfe6ee', ok: '#059669', warn: '#d97706' };
const rtl = v => '\u202B' + esc(v) + '\u202C';
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const cur = v => String(v || '').replace(/\s*₪/g, ' شيكل');
const FONT = "font-family=\"IBM Plex Sans Arabic, IBM Plex Sans\"";
// نص عربي محاذى لليمين عند x
const rt = (x, y, size, weight, fill, text, extra = '') => `<text x="${x}" y="${y}" ${FONT} font-size="${size}" font-weight="${weight}" fill="${fill}" direction="rtl" text-anchor="end" ${extra}>${rtl(text)}</text>`;
const ct = (x, y, size, weight, fill, text, extra = '') => `<text x="${x}" y="${y}" ${FONT} font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="middle" ${extra}>${rtl(text)}</text>`;
const fitSize = (text, max, size, min = 18) => { const w = String(text).length * size * 0.56; return w > max ? Math.max(min, Math.floor(size * max / w)) : size; };

export function fundReceiptSvg(m, logoDataUrl) {
  const W = 1080, P = 60, HEAD = 300;
  const full = !m.remaining;
  const rows = [['الأسرة', m.familyName], ['عن شهر', m.monthLabel || m.month], ['المدفوع لهذا الشهر', `${cur(m.paid)} من ${cur(m.required)}`], ...(m.remaining ? [['المتبقي', cur(m.remaining)]] : []), ['حالة الشهر', m.statusLabel], ['جهة التحصيل', m.collector], ['تاريخ الاستلام', m.date]];
  const RH = 86, H = 630 + rows.length * RH + 30 + 200;
  const LX = W - P - 150, LY = 64;
  const flag = y => [C.green, '#ffffff', C.red, C.gold].map((c, i) => `<rect x="${i * W / 4}" y="${y}" width="${W / 4}" height="${y === HEAD ? 10 : 6}" fill="${c}"/>`).join('');
  const tn = '#' + (m.receiptNo ?? ''), tw = tn.length * 26 + 56;
  let y = HEAD + 50;
  const col = full ? C.ok : C.warn;
  const amount = cur(m.amount);
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C.navy2}"/><stop offset="1" stop-color="${C.navy}"/></linearGradient>
<filter id="sh" x="-10%" y="-10%" width="120%" height="140%"><feDropShadow dx="0" dy="8" stdDeviation="14" flood-color="#0b2a4a" flood-opacity=".12"/></filter>
<clipPath id="lc"><circle cx="${LX + 75}" cy="${LY + 75}" r="78"/></clipPath></defs>
<rect width="${W}" height="${H}" fill="${C.bg}"/>
<rect width="${W}" height="${HEAD}" fill="url(#g)"/>
<g fill="none" stroke="#fff" stroke-width="2" opacity=".07">${[0, 1, 2, 3, 4, 5].map(i => `<circle cx="${140 - i * 10}" cy="${HEAD + 30}" r="${120 + i * 55}"/>`).join('')}</g>
${flag(HEAD)}
<circle cx="${LX + 75}" cy="${LY + 75}" r="82" fill="#fff" filter="url(#sh)"/>
${logoDataUrl ? `<image href="${logoDataUrl}" x="${LX + 75 - 66}" y="${LY + 75 - 71}" width="132" height="143" clip-path="url(#lc)"/>` : ''}
${rt(LX - 30, 128, 50, 700, '#fff', 'مخيم أبو عريبان')}
${rt(LX - 30, 180, 30, 400, '#fff', 'صندوق المخيم · وصل استلام مساهمة شهرية', 'opacity=".9"')}
${rt(LX - 30, 226, 24, 400, '#fff', m.date || '', 'opacity=".75"')}
<rect x="${P}" y="96" width="${tw}" height="88" rx="24" fill="#ffffff" fill-opacity=".12" stroke="#ffffff" stroke-opacity=".4" stroke-width="2"/>
<text x="${P + tw / 2}" y="156" ${FONT} font-size="44" font-weight="700" fill="#fff" text-anchor="middle">${esc(tn)}</text>
${ct(P + tw / 2, 220, 22, 400, '#fff', 'رقم الوصل', 'opacity=".8"')}
<rect x="${P}" y="${y}" width="${W - 2 * P}" height="230" rx="30" fill="#fff" filter="url(#sh)"/>
${rt(W - P - 40, y + 64, 28, 400, C.muted, 'المبلغ المستلم')}
${rt(W - P - 40, y + 170, fitSize(amount, 560, 86), 700, C.ink, amount)}
<g transform="translate(${P + 150} ${y + 115}) rotate(-10.3)">
 <circle r="96" fill="none" stroke="${col}" stroke-width="6"/><circle r="82" fill="none" stroke="${col}" stroke-width="2"/>
 ${ct(0, 4, 34, 700, col, full ? 'مدفوع' : 'دفعة جزئية')}${ct(0, 38, 18, 400, col, 'صندوق المخيم')}
</g>`;
  y += 280;
  const CH = rows.length * RH + 30;
  s += `<rect x="${P}" y="${y}" width="${W - 2 * P}" height="${CH}" rx="30" fill="#fff" filter="url(#sh)"/>`;
  rows.forEach(([k, v], i) => {
    const ry = y + 15 + i * RH, val = String(v || '—');
    if (i) s += `<line x1="${P + 30}" y1="${ry}" x2="${W - P - 30}" y2="${ry}" stroke="${C.line}" stroke-width="2"/>`;
    s += rt(W - P - 40, ry + 54, 26, 400, C.muted, k);
    s += `<text x="${P + 40}" y="${ry + 54}" ${FONT} font-size="${fitSize(val, 560, 30)}" font-weight="700" fill="${k === 'حالة الشهر' ? col : C.ink}" direction="rtl" text-anchor="start">${rtl(val)}</text>`;
  });
  const fy = H - 92;
  s += `${ct(W / 2, H - 130, 24, 400, C.muted, 'شكراً لمساهمتكم في دعم خدمات المخيم · احتفظوا بهذا الوصل')}
<rect x="0" y="${fy}" width="${W}" height="92" fill="${C.navy}"/>${flag(fy)}
${rt(W - P, fy + 58, 26, 700, '#fff', 'إدارة مخيم أبو عريبان')}
<text x="${P}" y="${fy + 56}" ${FONT} font-size="22" fill="#fff" opacity=".8" direction="rtl" text-anchor="start">${rtl('وصل إلكتروني صادر من منظومة MOOD')}</text>
</svg>`;
  return s;
}
