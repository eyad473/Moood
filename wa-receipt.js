// صور واتساب الرسمية بهوية مخيم أبو عريبان، تُرسم داخل خادم MOOD (SVG ← PNG عبر resvg):
// وصل المساهمة الشهرية، إشعار الاستفادة من توزيع، وطلب الدعم الفني مع رد الإدارة.
const C = { navy: '#0b3d6b', navy2: '#0f5a8f', green: '#23801f', red: '#8b1a1a', gold: '#f5b301', ink: '#13263b', muted: '#5b6f84', bg: '#f3f6fa', line: '#dfe6ee', ok: '#059669', warn: '#d97706', teal: '#0e7490', bad: '#b91c1c', blue: '#2563eb' };
const W = 1080, P = 60;
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// resvg يعرض الفقرة باتجاه يسار←يمين؛ تضمين RTL صريح يضبط ترتيب الأرقام والكلمات
const rtl = v => '‫' + esc(v) + '‬';
const cur = v => String(v || '').replace(/\s*₪/g, ' شيكل');
const FONT = 'font-family="IBM Plex Sans Arabic, IBM Plex Sans"';
const rt = (x, y, size, weight, fill, text, extra = '') => `<text x="${x}" y="${y}" ${FONT} font-size="${size}" font-weight="${weight}" fill="${fill}" direction="rtl" text-anchor="end" ${extra}>${rtl(text)}</text>`;
const lt = (x, y, size, weight, fill, text, extra = '') => `<text x="${x}" y="${y}" ${FONT} font-size="${size}" font-weight="${weight}" fill="${fill}" direction="rtl" text-anchor="start" ${extra}>${rtl(text)}</text>`;
const ct = (x, y, size, weight, fill, text, extra = '') => `<text x="${x}" y="${y}" ${FONT} font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="middle" ${extra}>${rtl(text)}</text>`;
// تقدير عرض النص (لا يوجد قياس فعلي داخل SVG): متوسط عرض الحرف العربي ≈ 0.5 من حجم الخط
const est = (t, size) => [...String(t)].reduce((a, ch) => a + (/\s/.test(ch) ? 0.28 : /[0-9A-Za-z#]/.test(ch) ? 0.56 : 0.44), 0) * size;
const fitSize = (text, max, size, min = 18) => { const w = est(text, size); return w > max ? Math.max(min, Math.floor(size * max / w)) : size; };
function wrap(text, size, maxW, maxLines) {
  const out = [];
  for (const para of String(text || '').replace(/\r/g, '').split('\n')) {
    const words = para.split(/\s+/).filter(Boolean);
    if (!words.length) { if (out.length && out[out.length - 1] !== '') out.push(''); continue; }
    let line = '';
    for (const w of words) {
      const test = line ? line + ' ' + w : w;
      if (est(test, size) <= maxW) { line = test; continue; }
      if (line) out.push(line);
      line = w;
      while (est(line, size) > maxW) { let cut = Math.max(1, Math.floor(line.length * maxW / est(line, size))); out.push(line.slice(0, cut)); line = line.slice(cut); }
    }
    if (line) out.push(line);
  }
  while (out.length && out[out.length - 1] === '') out.pop();
  if (maxLines && out.length > maxLines) { const cut = out.slice(0, maxLines); cut[maxLines - 1] = cut[maxLines - 1].replace(/\s*\S*$/, '') + ' …'; return cut; }
  return out;
}
const flag = (y, h) => [C.green, '#ffffff', C.red, C.gold].map((c, i) => `<rect x="${i * W / 4}" y="${y}" width="${W / 4}" height="${h}" fill="${c}"/>`).join('');

/* الإطار المشترك: ترويسة بالشعار، شارة الرقم، وتذييل رسمي */
function frame(H, { subtitle, date, pillValue, pillLabel, logo }, body) {
  const HEAD = 300, LX = W - P - 150, LY = 64;
  const tn = String(pillValue || ''), tw = Math.max(150, est(tn, 44) + 64);
  const fy = H - 92;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C.navy2}"/><stop offset="1" stop-color="${C.navy}"/></linearGradient>
<filter id="sh" x="-10%" y="-10%" width="120%" height="140%"><feDropShadow dx="0" dy="8" stdDeviation="14" flood-color="#0b2a4a" flood-opacity=".12"/></filter>
<clipPath id="lc"><circle cx="${LX + 75}" cy="${LY + 75}" r="78"/></clipPath></defs>
<rect width="${W}" height="${H}" fill="${C.bg}"/>
<rect width="${W}" height="${HEAD}" fill="url(#g)"/>
<g fill="none" stroke="#fff" stroke-width="2" opacity=".07">${[0, 1, 2, 3, 4, 5].map(i => `<circle cx="${140 - i * 10}" cy="${HEAD + 30}" r="${120 + i * 55}"/>`).join('')}</g>
${flag(HEAD, 10)}
<circle cx="${LX + 75}" cy="${LY + 75}" r="82" fill="#fff" filter="url(#sh)"/>
${logo ? `<image href="${logo}" x="${LX + 75 - 66}" y="${LY + 75 - 71}" width="132" height="143" clip-path="url(#lc)"/>` : ''}
${rt(LX - 30, 128, 50, 700, '#fff', 'مخيم أبو عريبان')}
${rt(LX - 30, 180, fitSize(subtitle, LX - 30 - P - tw - 30, 30), 400, '#fff', subtitle, 'opacity=".9"')}
${date ? rt(LX - 30, 226, 24, 400, '#fff', date, 'opacity=".75"') : ''}
${tn ? `<rect x="${P}" y="96" width="${tw}" height="88" rx="24" fill="#ffffff" fill-opacity=".12" stroke="#ffffff" stroke-opacity=".4" stroke-width="2"/>
<text x="${P + tw / 2}" y="156" ${FONT} font-size="44" font-weight="700" fill="#fff" text-anchor="middle">${esc(tn)}</text>
${ct(P + tw / 2, 220, 22, 400, '#fff', pillLabel, 'opacity=".8"')}` : ''}
${body}
<rect x="0" y="${fy}" width="${W}" height="92" fill="${C.navy}"/>${flag(fy, 6)}
${rt(W - P, fy + 58, 26, 700, '#fff', 'إدارة مخيم أبو عريبان')}
</svg>`;
}
// بطاقة صفوف «العنوان — القيمة»
function rowsCard(y, rows, valueColor) {
  const RH = 86, CH = rows.length * RH + 30;
  let s = `<rect x="${P}" y="${y}" width="${W - 2 * P}" height="${CH}" rx="30" fill="#fff" filter="url(#sh)"/>`;
  rows.forEach(([k, v], i) => {
    const ry = y + 15 + i * RH, val = String(v || '—');
    if (i) s += `<line x1="${P + 30}" y1="${ry}" x2="${W - P - 30}" y2="${ry}" stroke="${C.line}" stroke-width="2"/>`;
    s += rt(W - P - 40, ry + 54, 26, 400, C.muted, k);
    s += lt(P + 40, ry + 54, fitSize(val, 560, 30), 700, (valueColor && valueColor(k)) || C.ink, val);
  });
  return { svg: s, h: CH };
}
// بطاقة المبلغ/العنوان الكبير مع ختم دائري
function heroCard(y, label, value, stampTop, stampBottom, col) {
  return `<rect x="${P}" y="${y}" width="${W - 2 * P}" height="230" rx="30" fill="#fff" filter="url(#sh)"/>
${rt(W - P - 40, y + 64, 28, 400, C.muted, label)}
${rt(W - P - 40, y + 170, fitSize(value, 560, 80, 34), 700, C.ink, value)}
<g transform="translate(${P + 150} ${y + 115}) rotate(-10.3)">
 <circle r="96" fill="none" stroke="${col}" stroke-width="6"/><circle r="82" fill="none" stroke="${col}" stroke-width="2"/>
 ${ct(0, 4, fitSize(stampTop, 150, 34, 22), 700, col, stampTop)}${ct(0, 38, 18, 400, col, stampBottom)}
</g>`;
}

/* ---------- وصل المساهمة الشهرية ---------- */
export function fundReceiptSvg(m, logo) {
  const rows = [['الأسرة', m.familyName], ['عن شهر', m.monthLabel || m.month], ['تاريخ الاستلام', m.date]];
  const card = rowsCard(630, rows);
  const H = 630 + card.h + 40 + 150;
  return frame(H, { subtitle: 'صندوق المخيم · وصل استلام مساهمة شهرية', date: m.date, pillValue: '#' + (m.receiptNo ?? ''), pillLabel: 'رقم الوصل', logo },
    heroCard(350, 'المبلغ المستلم', cur(m.amount), 'مدفوع', 'صندوق المخيم', C.ok) + card.svg +
    ct(W / 2, H - 130, 24, 400, C.muted, 'شكراً لمساهمتكم في دعم خدمات المخيم · يُرجى الاحتفاظ بهذا الوصل'));
}

/* ---------- إشعار الاستفادة من توزيع ---------- */
export function distNoticeSvg(m, logo) {
  const rows = [['المستفيد', m.beneficiary || m.familyName], ...(m.beneficiary && m.familyName && m.beneficiary !== m.familyName ? [['الأسرة', m.familyName]] : []),
    ...(m.quantity ? [['الكمية', m.quantity]] : []), ['تاريخ التسليم', m.date], ...(m.campaign ? [['الجهة / الحملة', m.campaign]] : [])];
  const card = rowsCard(630, rows);
  // تفاصيل المساعدة (عناصرها) في بطاقة مستقلة أسفل البيانات
  const lines = wrap(m.details, 32, W - 2 * P - 80, 14);
  let extra = '', dh = 0;
  if (lines.length) {
    const top = 630 + card.h + 30;
    dh = 40 + 50 + lines.length * 50 + 24;
    extra = `<rect x="${P}" y="${top}" width="${W - 2 * P}" height="${dh}" rx="30" fill="#fff" filter="url(#sh)"/>
<rect x="${W - P - 34}" y="${top + 34}" width="6" height="${dh - 68}" rx="3" fill="${C.green}"/>` +
      rt(W - P - 50, top + 68, 28, 700, C.green, 'تفاصيل المساعدة') +
      lines.map((l, i) => l ? rt(W - P - 50, top + 68 + 50 * (i + 1), 32, 400, C.ink, l) : '').join('');
    dh += 30;
  }
  const H = 630 + card.h + dh + 40 + 150;
  return frame(H, { subtitle: 'إدارة المخيم · إشعار استلام مساعدة', date: m.issued ? 'صدر في ' + m.issued : '', pillValue: m.reference ? '#' + m.reference : '', pillLabel: 'رقم المرجع', logo },
    heroCard(350, 'نوع المساعدة', m.aidType || 'مساعدة', 'تم التسليم', 'إدارة المخيم', C.ok) + card.svg + extra +
    ct(W / 2, H - 130, 24, 400, C.muted, 'نسأل الله أن يكون عوناً لكم · يُرجى الاحتفاظ بهذا الإشعار'));
}

/* ---------- طلب الدعم الفني مع رد الإدارة (بتصميم صورة المشاركة) ---------- */
const S_COLOR = { 'جديد': C.blue, 'قيد المراجعة': C.warn, 'قيد المعالجة': C.warn, 'تم الحل': C.ok, 'مرفوض': C.bad };
export function supportTicketSvg(m, logo) {
  const CW = W - 2 * P, IN = CW - 72, LH = 48;
  const subj = wrap(m.subject || 'بدون عنوان', 40, IN, 3);
  const blocks = [];
  const add = (title, body, tone, max) => { if (String(body || '').trim()) blocks.push({ title, lines: wrap(body, 30, IN - 30, max), tone }); };
  add('تفاصيل الطلب', m.message, 'plain', 12);
  add('التعديلات المطلوبة', m.requestedChanges, 'plain', 8);
  add('رد إدارة المخيم', m.staffReply, 'reply', 14);
  add('الإجراء المتخذ', m.resolution, 'solve', 8);
  const HEAD = 300, META = 150;
  let y = HEAD + 40;
  // شريط البيانات: الحالة، نوع الطلب، تاريخ الإرسال
  const cells = [['حالة الطلب', m.status || '—', S_COLOR[m.status] || C.navy], ['نوع الطلب', m.requestType || '—', C.navy], ['تاريخ الإرسال', m.createdLabel || '—', C.navy]];
  const cw = (CW - 2 * 16) / 3;
  let body = '';
  cells.forEach(([k, v, col], i) => {
    const x = W - P - (i + 1) * cw - i * 16;
    body += `<rect x="${x}" y="${y}" width="${cw}" height="${META - 20}" rx="22" fill="#fff" stroke="${C.line}" stroke-width="2"/>
<rect x="${x + cw - 16}" y="${y + 24}" width="6" height="${META - 68}" rx="3" fill="${col}"/>
${rt(x + cw - 30, y + 50, 22, 500, C.muted, k)}${rt(x + cw - 30, y + 98, fitSize(v, cw - 50, k === 'تاريخ الإرسال' ? 24 : 32, 16), 700, col, v)}`;
  });
  const cardTop = y + META + 8;
  let ch = 40 + 34 + subj.length * 56 + 20;
  for (const b of blocks) ch += 24 + 44 + b.lines.length * LH + (b.tone === 'plain' ? 10 : 40);
  ch += 24;
  const H = cardTop + ch + 40 + 92;
  body += `<rect x="${P}" y="${cardTop}" width="${CW}" height="${ch}" rx="30" fill="#fff" filter="url(#sh)"/>`;
  const R = W - P - 36;
  let yy = cardTop + 40;
  body += rt(R, yy + 4, 24, 500, C.muted, 'الأسرة: ' + (m.familyName || '—'));
  yy += 34;
  for (const l of subj) { yy += 56; body += rt(R, yy - 10, 40, 700, C.ink, l); }
  yy += 20;
  for (const b of blocks) {
    yy += 24;
    const tone = { reply: ['#e8f6f8', C.teal], solve: ['#e7f6ee', C.ok], plain: [null, C.navy] }[b.tone];
    const bh = 44 + b.lines.length * LH + (b.tone === 'plain' ? 10 : 40);
    if (tone[0]) body += `<rect x="${P + 24}" y="${yy - 6}" width="${CW - 48}" height="${bh}" rx="20" fill="${tone[0]}"/><rect x="${W - P - 34}" y="${yy + 12}" width="6" height="${bh - 36}" rx="3" fill="${tone[1]}"/>`;
    else body += `<line x1="${P + 32}" y1="${yy - 6}" x2="${W - P - 32}" y2="${yy - 6}" stroke="${C.line}" stroke-width="2"/>`;
    const ix = tone[0] ? R - 24 : R, ty = yy + (tone[0] ? 34 : 30);
    body += rt(ix, ty, 26, 700, tone[1], b.title);
    let ly = ty + LH;
    for (const l of b.lines) { if (l) body += rt(ix, ly, 30, 400, C.ink, l); ly += LH; }
    yy += bh;
  }
  return frame(H, { subtitle: 'إدارة المخيم · طلب دعم فني', date: m.issued ? 'صدر في ' + m.issued : '', pillValue: '#' + (m.ticketNo || ''), pillLabel: 'رقم المتابعة', logo }, body);
}

export function mediaSvg(m, logo) {
  if (m?.type === 'fund_receipt') return fundReceiptSvg(m, logo);
  if (m?.type === 'dist_notice') return distNoticeSvg(m, logo);
  if (m?.type === 'support_ticket') return supportTicketSvg(m, logo);
  throw new Error('unknown media ' + m?.type);
}
