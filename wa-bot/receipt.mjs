// صورة وصل المساهمة الشهرية بهوية مخيم أبو عريبان (PNG).
// تعتمد على @napi-rs/canvas؛ إذا لم تتوفر المكتبة على الجهاز يُرسل البوت النص فقط.
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const dir = path.dirname(fileURLToPath(import.meta.url));
let lib = null, ready = null, logoImg = null;
async function load() {
  if (!ready) ready = (async () => {
    try {
      lib = await import('@napi-rs/canvas');
      const F = lib.GlobalFonts;
      for (const w of ['400', '700']) {
        F.registerFromPath(path.join(dir, 'assets', `plex-arabic-${w}.ttf`), 'PlexArabic');
        F.registerFromPath(path.join(dir, 'assets', `plex-latin-${w}.ttf`), 'PlexLatin');
      }
      logoImg = await lib.loadImage(path.join(dir, 'assets', 'logo.png')).catch(() => null);
    } catch (e) { lib = null; console.log('ℹ️  مكتبة الرسم غير متاحة؛ ستُرسل الوصولات نصاً فقط.', e.message); }
  })();
  return ready;
}
export async function canRender() { await load(); return !!lib; }

const C = { navy: '#0b3d6b', navy2: '#0f5a8f', green: '#23801f', red: '#8b1a1a', gold: '#f5b301', ink: '#13263b', muted: '#5b6f84', bg: '#f3f6fa', line: '#dfe6ee', ok: '#059669', warn: '#d97706' };
const font = (w, s) => `${w} ${s}px PlexArabic, PlexLatin`;
const cur = v => String(v || '').replace(/\s*₪/g, ' شيكل');
function rr(x, X, Y, W, H, R) { x.beginPath(); x.moveTo(X + R, Y); x.arcTo(X + W, Y, X + W, Y + H, R); x.arcTo(X + W, Y + H, X, Y + H, R); x.arcTo(X, Y + H, X, Y, R); x.arcTo(X, Y, X + W, Y, R); x.closePath(); }
function fit(x, text, max, weight, size, min = 18) { let s = size; x.font = font(weight, s); while (x.measureText(text).width > max && s > min) { s--; x.font = font(weight, s); } return s; }

export async function renderFundReceipt(m) {
  await load();
  if (!lib) return null;
  const W = 1080, P = 60;
  const nRows = m.remaining ? 7 : 6, H = 630 + nRows * 86 + 30 + 200;
  const cv = lib.createCanvas(W, H), x = cv.getContext('2d');
  x.direction = 'rtl'; x.textBaseline = 'alphabetic';
  x.fillStyle = C.bg; x.fillRect(0, 0, W, H);
  // الترويسة
  const HEAD = 300, g = x.createLinearGradient(0, 0, W, HEAD); g.addColorStop(0, C.navy2); g.addColorStop(1, C.navy);
  x.fillStyle = g; x.fillRect(0, 0, W, HEAD);
  x.globalAlpha = .07; x.strokeStyle = '#fff'; x.lineWidth = 2; for (let i = 0; i < 6; i++) { x.beginPath(); x.arc(140 - i * 10, HEAD + 30, 120 + i * 55, 0, Math.PI * 2); x.stroke(); } x.globalAlpha = 1;
  [C.green, '#ffffff', C.red, C.gold].forEach((c, i) => { x.fillStyle = c; x.fillRect(i * W / 4, HEAD, W / 4, 10); });
  const LX = W - P - 150, LY = 64;
  x.save(); x.shadowColor = '#00000040'; x.shadowBlur = 24; x.fillStyle = '#fff'; x.beginPath(); x.arc(LX + 75, LY + 75, 82, 0, Math.PI * 2); x.fill(); x.restore();
  if (logoImg) { x.save(); x.beginPath(); x.arc(LX + 75, LY + 75, 78, 0, Math.PI * 2); x.clip(); x.drawImage(logoImg, LX + 75 - 66, LY + 75 - 71, 132, 143); x.restore(); }
  x.textAlign = 'right'; x.fillStyle = '#fff';
  x.font = font(700, 50); x.fillText('مخيم أبو عريبان', LX - 30, 128);
  x.font = font(400, 30); x.globalAlpha = .9; x.fillText('صندوق المخيم · وصل استلام مساهمة شهرية', LX - 30, 180); x.globalAlpha = 1;
  x.font = font(400, 24); x.globalAlpha = .75; x.fillText(m.date || '', LX - 30, 226); x.globalAlpha = 1;
  // رقم الوصل
  x.font = font(700, 44); const tn = '#' + m.receiptNo, tw = x.measureText(tn).width + 56;
  rr(x, P, 96, tw, 88, 24); x.fillStyle = '#ffffff1f'; x.fill(); x.strokeStyle = '#ffffff66'; x.lineWidth = 2; x.stroke();
  x.fillStyle = '#fff'; x.textAlign = 'center'; x.direction = 'ltr'; x.fillText(tn, P + tw / 2, 156); x.direction = 'rtl';
  x.font = font(400, 22); x.globalAlpha = .8; x.fillText('رقم الوصل', P + tw / 2, 220); x.globalAlpha = 1;
  // بطاقة المبلغ
  let y = HEAD + 50;
  const full = !m.remaining;
  x.save(); x.shadowColor = '#0b2a4a1f'; x.shadowBlur = 30; x.shadowOffsetY = 8; rr(x, P, y, W - 2 * P, 230, 30); x.fillStyle = '#fff'; x.fill(); x.restore();
  x.textAlign = 'right'; x.fillStyle = C.muted; x.font = font(400, 28); x.fillText('المبلغ المستلم', W - P - 40, y + 64);
  x.fillStyle = C.ink; fit(x, cur(m.amount), 560, 700, 86); x.fillText(cur(m.amount), W - P - 40, y + 170);
  // الختم
  const sx = P + 150, sy = y + 115, col = full ? C.ok : C.warn;
  x.save(); x.translate(sx, sy); x.rotate(-0.18);
  x.strokeStyle = col; x.lineWidth = 6; x.beginPath(); x.arc(0, 0, 96, 0, Math.PI * 2); x.stroke();
  x.lineWidth = 2; x.beginPath(); x.arc(0, 0, 82, 0, Math.PI * 2); x.stroke();
  x.fillStyle = col; x.textAlign = 'center'; x.font = font(700, 34); x.fillText(full ? 'مدفوع' : 'دفعة جزئية', 0, 4);
  x.font = font(400, 18); x.fillText('صندوق المخيم', 0, 38); x.restore();
  // التفاصيل
  y += 280;
  const rows = [['الأسرة', m.familyName], ['عن شهر', m.monthLabel || m.month], ['المدفوع لهذا الشهر', `${cur(m.paid)} من ${cur(m.required)}`], ...(m.remaining ? [['المتبقي', cur(m.remaining)]] : []), ['حالة الشهر', m.statusLabel], ['جهة التحصيل', m.collector], ['تاريخ الاستلام', m.date]];
  const RH = 86, CH = rows.length * RH + 30;
  x.save(); x.shadowColor = '#0b2a4a1f'; x.shadowBlur = 30; x.shadowOffsetY = 8; rr(x, P, y, W - 2 * P, CH, 30); x.fillStyle = '#fff'; x.fill(); x.restore();
  rows.forEach(([k, v], i) => {
    const ry = y + 15 + i * RH;
    if (i) { x.strokeStyle = C.line; x.lineWidth = 2; x.beginPath(); x.moveTo(P + 30, ry); x.lineTo(W - P - 30, ry); x.stroke(); }
    x.textAlign = 'right'; x.fillStyle = C.muted; x.font = font(400, 26); x.fillText(k, W - P - 40, ry + 54);
    x.textAlign = 'left'; x.fillStyle = k === 'حالة الشهر' ? (full ? C.ok : C.warn) : C.ink; fit(x, String(v || '—'), 560, 700, 30);
    x.direction = 'rtl'; const tw2 = x.measureText(String(v || '—')).width; x.textAlign = 'right'; x.fillText(String(v || '—'), P + 40 + tw2, ry + 54);
  });
  // التذييل
  x.textAlign = 'center'; x.fillStyle = C.muted; x.font = font(400, 24);
  x.fillText('شكراً لمساهمتكم في دعم خدمات المخيم · احتفظوا بهذا الوصل', W / 2, H - 130);
  const fy = H - 92; x.fillStyle = C.navy; x.fillRect(0, fy, W, 92);
  [C.green, '#ffffff', C.red, C.gold].forEach((c, i) => { x.fillStyle = c; x.fillRect(i * W / 4, fy, W / 4, 6); });
  x.fillStyle = '#fff'; x.textAlign = 'right'; x.font = font(700, 26); x.fillText('إدارة مخيم أبو عريبان', W - P, fy + 58);
  x.textAlign = 'left'; x.font = font(400, 22); x.globalAlpha = .8; x.fillText('وصل إلكتروني صادر من منظومة MOOD', P, fy + 56); x.globalAlpha = 1;
  return cv.encode('png');
}
