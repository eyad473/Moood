// بوت واتساب الآلي لإدارة مخيم أبو عريبان
// يربط حساب واتساب بالباركود، ثم يسحب الرسائل الجاهزة من MOOD ويرسلها للأسر ويبلغ بالنتيجة.
import makeWASocket, { useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion, Browsers, isLidUser } from 'baileys';
import QRCode from 'qrcode';
import pino from 'pino';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { renderFundReceipt } from './receipt.mjs';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const CONFIG = path.join(DIR, 'config.json');
const AUTH = path.join(DIR, 'auth');
const VERSION = '1.0.0';
const DEFAULT_URL = 'https://moood.eyad2000515.workers.dev';
const PAGE_PORT = Number(process.env.PORT || 3737);

const log = (...a) => console.log(new Date().toLocaleTimeString('ar-EG-u-nu-latn', { hour12: false }), ...a);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const rand = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

/* ---------- الإعدادات ---------- */
async function loadConfig() {
  let cfg = {};
  try { cfg = JSON.parse(fs.readFileSync(CONFIG, 'utf8')); } catch {}
  if (process.argv.includes('--logout')) {
    fs.rmSync(AUTH, { recursive: true, force: true });
    console.log('✅ تم فك ربط حساب واتساب. شغّل البوت من جديد لعرض باركود جديد.');
    process.exit(0);
  }
  if (process.argv.includes('--setup') || !cfg.token) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    console.log('\n=== إعداد بوت واتساب مخيم أبو عريبان (مرة واحدة) ===');
    console.log('من MOOD افتح «واتساب الآلي» واضغط «إنشاء رمز ربط»، ثم الصق الرمز هنا.\n');
    const url = (await rl.question(`عنوان خادم MOOD [${cfg.url || DEFAULT_URL}]: `)).trim() || cfg.url || DEFAULT_URL;
    const token = (await rl.question('رمز ربط البوت (يبدأ بـ moodwa_): ')).trim();
    const pair = (await rl.question('رقم واتساب الحساب للربط برمز بدل الباركود (اتركه فارغاً لاستخدام الباركود): ')).replace(/\D/g, '');
    rl.close();
    if (!/^moodwa_[0-9a-f]{48}$/.test(token)) { console.log('❌ الرمز غير صحيح. أنشئ رمزاً من MOOD وحاول مجدداً.'); process.exit(1); }
    cfg = { url: url.replace(/\/+$/, ''), token, pairPhone: pair || '' };
    fs.writeFileSync(CONFIG, JSON.stringify(cfg, null, 2));
    console.log('✅ تم حفظ الإعدادات في config.json (لا تشاركه مع أحد).\n');
  }
  return cfg;
}

/* ---------- الاتصال بـ MOOD ---------- */
let cfg;
async function api(pathname, body) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 30000);
  try {
    const r = await fetch(cfg.url + pathname, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Bot-Token': cfg.token }, body: JSON.stringify(body || {}), signal: ctl.signal });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401) { log('❌', j.error || 'رمز الربط مرفوض. شغّل: npm start -- --setup'); }
    if (!r.ok || j.ok === false) throw new Error(j.error || 'HTTP ' + r.status);
    return j;
  } finally { clearTimeout(timer); }
}

/* ---------- الحالة وصفحة الباركود المحلية ---------- */
const S = { state: 'starting', qr: '', qrDataUrl: '', me: '', name: '', error: '', pairCode: '', paused: false, sent: 0, failed: 0, lastSend: 0 };
async function beat() {
  try {
    const r = await api('/wa-bot/heartbeat', { state: S.state, me: S.me, name: S.name, qr: S.state === 'qr' ? S.qrDataUrl : '', version: VERSION, host: os.hostname(), error: S.error });
    S.paused = !!r.paused;
  } catch (e) { S.error = 'تعذر الاتصال بـ MOOD: ' + e.message; }
}
function page() {
  const body = S.state === 'open'
    ? `<div class="ok">✅ متصل بحساب واتساب ${S.me ? '+' + S.me : ''}</div><p>أُرسلت ${S.sent} رسالة منذ التشغيل${S.failed ? ` · تعذر ${S.failed}` : ''}.</p>${S.paused ? '<p class="warn">الإرسال متوقف مؤقتاً من MOOD.</p>' : ''}`
    : S.state === 'qr'
      ? `${S.pairCode ? `<h2>رمز الربط: <code>${S.pairCode}</code></h2><p>واتساب ← الأجهزة المرتبطة ← ربط جهاز ← الربط برقم الهاتف بدلاً من ذلك</p>` : `<img src="${S.qrDataUrl}" alt="QR"><p>افتح واتساب على هاتف الإدارة ← الإعدادات ← الأجهزة المرتبطة ← ربط جهاز، ثم امسح الباركود.</p>`}<p class="muted">يتجدد الباركود تلقائياً كل دقيقة تقريباً.</p>`
      : `<p>جارٍ الاتصال… (${S.state})</p>${S.error ? `<p class="warn">${S.error}</p>` : ''}`;
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta http-equiv="refresh" content="5"><title>بوت واتساب — مخيم أبو عريبان</title>
<style>body{font-family:Tahoma,Arial;background:#f3f6fa;color:#13263b;display:grid;place-items:center;min-height:100vh;margin:0}main{background:#fff;border-radius:22px;padding:28px;max-width:440px;text-align:center;box-shadow:0 10px 40px #0b2a4a22;border-top:8px solid #0b3d6b}img{width:300px;height:300px}.ok{font-size:22px;font-weight:700;color:#059669}.warn{color:#b45309}.muted{color:#5b6f84;font-size:13px}code{font-size:30px;letter-spacing:4px;direction:ltr;display:inline-block}</style></head>
<body><main><h1>بوت واتساب مخيم أبو عريبان</h1>${body}</main></body></html>`;
}
function startPage() {
  http.createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(page()); })
    .listen(PAGE_PORT, '127.0.0.1', () => log(`🌐 صفحة الحالة والباركود: http://localhost:${PAGE_PORT}`))
    .on('error', e => log('تعذر فتح صفحة الحالة المحلية:', e.message));
}

/* ---------- واتساب ---------- */
let sock = null, connecting = false;
async function connect() {
  if (connecting) return; connecting = true;
  try {
    const { state, saveCreds } = await useMultiFileAuthState(AUTH);
    const { version } = await fetchLatestBaileysVersion().catch(() => ({ version: undefined }));
    sock = makeWASocket({ version, auth: state, logger: pino({ level: 'silent' }), browser: Browsers.windows('Chrome'), markOnlineOnConnect: false, syncFullHistory: false, generateHighQualityLinkPreview: false });
    sock.ev.on('creds.update', saveCreds);
    let pairAsked = false;
    sock.ev.on('connection.update', async u => {
      if (u.qr) {
        S.state = 'qr'; S.qr = u.qr; S.qrDataUrl = await QRCode.toDataURL(u.qr, { margin: 1, width: 360 });
        if (cfg.pairPhone && !state.creds.registered && !pairAsked) {
          pairAsked = true;
          try { S.pairCode = await sock.requestPairingCode(cfg.pairPhone); log(`🔑 رمز الربط: ${S.pairCode} — أدخله في واتساب: الأجهزة المرتبطة ← ربط جهاز ← الربط برقم الهاتف`); } catch (e) { log('تعذر طلب رمز الربط، استخدم الباركود:', e.message); }
        }
        if (!S.pairCode) {
          console.log('\n📱 امسح هذا الباركود من واتساب الإدارة: الإعدادات ← الأجهزة المرتبطة ← ربط جهاز\n');
          console.log(await QRCode.toString(u.qr, { type: 'terminal', small: true }));
          fs.writeFileSync(path.join(DIR, 'qr.png'), Buffer.from(S.qrDataUrl.split(',')[1], 'base64'));
          log(`(الباركود محفوظ أيضاً في qr.png ويظهر في صفحة MOOD وفي http://localhost:${PAGE_PORT})`);
        }
        beat();
      }
      if (u.connection === 'open') {
        S.state = 'open'; S.qr = S.qrDataUrl = S.pairCode = ''; S.error = '';
        S.me = String(sock.user?.id || '').split(':')[0].split('@')[0]; S.name = sock.user?.name || '';
        try { fs.rmSync(path.join(DIR, 'qr.png'), { force: true }); } catch {}
        log(`✅ تم الربط بحساب واتساب +${S.me}. البوت يعمل الآن.`);
        beat();
      }
      if (u.connection === 'close') {
        const code = u.lastDisconnect?.error?.output?.statusCode;
        sock = null; connecting = false;
        if (code === DisconnectReason.loggedOut) {
          S.state = 'logged_out'; S.error = 'تم فك ربط الحساب من الهاتف. سيظهر باركود جديد.';
          log('⚠️ ' + S.error); fs.rmSync(AUTH, { recursive: true, force: true });
          beat(); setTimeout(connect, 3000);
        } else {
          S.state = 'reconnecting'; S.error = 'انقطع الاتصال (' + (code || 'شبكة') + ')، إعادة المحاولة…';
          log('🔄 ' + S.error); beat(); setTimeout(connect, rand(3000, 8000));
        }
      }
    });
    sock.ev.on('messages.upsert', ({ messages, type }) => { if (type === 'notify') for (const m of messages) onIncoming(m).catch(e => log('رسالة واردة:', e.message)); });
  } catch (e) { S.error = e.message; log('خطأ في الاتصال:', e.message); setTimeout(connect, 10000); }
  finally { connecting = false; }
}

/* الرسائل الواردة: يرد MOOD برد مناسب (حالة طلب، إيقاف/تفعيل، أو تعريف بالخدمة) */
const repliedTo = new Map();
async function onIncoming(m) {
  if (!m.message || m.key.fromMe) return;
  let jid = m.key.remoteJid || '';
  if (jid.endsWith('@g.us') || jid === 'status@broadcast' || jid.endsWith('@newsletter')) return;
  const alt = m.key.remoteJidAlt || '';
  if (isLidUser(jid)) jid = alt.endsWith('@s.whatsapp.net') ? alt : (await sock.signalRepository?.lidMapping?.getPNForLID?.(jid).catch(() => null)) || jid;
  const number = jid.endsWith('@s.whatsapp.net') ? jid.split('@')[0].split(':')[0] : '';
  const text = m.message.conversation || m.message.extendedTextMessage?.text || m.message.imageMessage?.caption || '';
  if (!number || !text.trim()) return;
  const last = repliedTo.get(number) || 0; if (Date.now() - last < 4000) return; // حماية من الرسائل المتتابعة
  const r = await api('/wa-bot/inbound', { from: number, text, name: m.pushName || '' });
  if (r.reply && sock) {
    repliedTo.set(number, Date.now());
    await sleep(rand(1500, 3500));
    await sock.sendPresenceUpdate('composing', m.key.remoteJid).catch(() => {});
    await sleep(rand(1200, 2500));
    await sock.sendMessage(m.key.remoteJid, { text: r.reply }, { quoted: m });
    log(`↩️  رد آلي على +${number}`);
  }
}

/* ---------- حلقة الإرسال ---------- */
const KIND = { support_created: 'استلام طلب', support_reply: 'رد طلب', fund: 'وصل مساهمة', dist: 'إشعار توزيع', test: 'تجربة' };
async function sendOne(item) {
  const notOnWhatsapp = [];
  let target = null;
  for (const n of item.candidates) {
    const res = await sock.onWhatsApp(n).catch(() => null);
    if (res === null) throw new Error('تعذر التحقق من الرقم الآن');
    const hit = res?.find(x => x.exists);
    if (hit) { target = { number: n, jid: hit.jid }; break; }
    notOnWhatsapp.push(n);
    await sleep(rand(700, 1500));
  }
  if (!target) return { id: item.id, ok: false, noWhatsapp: true, notOnWhatsapp };
  await sock.sendPresenceUpdate('composing', target.jid).catch(() => {});
  await sleep(rand(1800, 4000));
  let sent;
  const img = item.media?.type === 'fund_receipt' ? await renderFundReceipt(item.media).catch(e => { log('تعذر رسم الوصل:', e.message); return null; }) : null;
  if (img) sent = await sock.sendMessage(target.jid, { image: Buffer.from(img), caption: item.text, mimetype: 'image/png' });
  else sent = await sock.sendMessage(target.jid, { text: item.text });
  await sock.sendPresenceUpdate('paused', target.jid).catch(() => {});
  return { id: item.id, ok: true, sentTo: target.number, messageId: sent?.key?.id || '', notOnWhatsapp };
}
async function loop() {
  for (;;) {
    let wait = 15000;
    try {
      if (S.state === 'open' && sock) {
        const r = await api('/wa-bot/claim', {});
        S.paused = !!r.paused;
        for (const item of r.items || []) {
          if (S.state !== 'open' || !sock) { await api('/wa-bot/report', { id: item.id, ok: false, error: 'انقطع اتصال واتساب' }).catch(() => {}); continue; }
          // تباعد بين الرسائل يشبه الاستخدام الطبيعي ويقلل خطر الحظر
          const gap = Date.now() - S.lastSend; const need = rand(9000, 20000);
          if (gap < need) await sleep(need - gap);
          let result;
          try { result = await sendOne(item); }
          catch (e) { result = { id: item.id, ok: false, error: e.message }; }
          S.lastSend = Date.now();
          if (result.ok) { S.sent++; log(`📤 ${KIND[item.kind] || item.kind} ← +${result.sentTo} (${item.familyName || ''})`); }
          else { S.failed++; log(`⚠️ ${KIND[item.kind] || item.kind} لم تُرسل (${item.familyName || ''}): ${result.noWhatsapp ? 'لا يوجد واتساب على أرقام الأسرة' : result.error}`); }
          await api('/wa-bot/report', result).catch(e => log('تعذر إبلاغ MOOD بالنتيجة:', e.message));
        }
        if ((r.items || []).length) wait = 2000;
        if (r.capReached) wait = 5 * 60000;
      }
    } catch (e) { log('حلقة الإرسال:', e.message); wait = 30000; }
    await sleep(wait);
  }
}

/* ---------- التشغيل ---------- */
cfg = await loadConfig();
console.log(`\n🌿 بوت واتساب مخيم أبو عريبان ${VERSION} — الخادم: ${cfg.url}\n`);
try { await beat(); if (!S.error) log('✅ الاتصال بـ MOOD سليم.'); } catch {}
startPage();
await connect();
setInterval(beat, 30000);
loop();
process.on('unhandledRejection', e => log('خطأ غير متوقع:', e?.message || e));
process.on('SIGINT', () => { log('إيقاف البوت…'); S.state = 'stopped'; beat().finally(() => process.exit(0)); });
