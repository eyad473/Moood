// بوت واتساب السحابي: يعمل داخل خادم MOOD نفسه (Cloudflare Durable Object)،
// فلا يحتاج أي جهاز أو تثبيت. الإدارة تمسح الباركود من صفحة «واتساب الآلي» فقط.
// جلسة الربط محفوظة في تخزين الكائن، ويعيد الاتصال تلقائياً عبر منبّه كل 30 ثانية.
import { DurableObject } from 'cloudflare:workers';
import { waBotCall } from './whatsapp-bot.js';

const TICK_MS = 30e3;
const QR_WINDOW_MS = 4 * 60e3; // مدة عرض الباركود بعد الضغط على «ربط»
const sleep = ms => new Promise(r => setTimeout(r, ms));
const rand = (a, b) => a + Math.floor(Math.random() * (b - a));
const logger = { level: 'warn', child() { return logger; }, trace() {}, debug() {}, info() {},
  warn() {}, error(...a) { try { console.log('wa-live', JSON.stringify(a).slice(0, 400)); } catch {} }, fatal(...a) { logger.error(...a); } };

// Cloudflare (nodejs_compat): Buffer.prototype.utf8Write(str, offset) يحسب الطول خطأً عند وجود offset
// (يتجاوز نهاية المخزن بمقدار offset)، فيفشل ترميز protobuf لأي نص من 40 حرفاً فأكثر بـ RangeError،
// ويظهر في Baileys كـ «All encryptions failed». نعيد توجيهه إلى write() الصحيحة.
function fixBufferUtf8Write() {
  const P = globalThis.Buffer?.prototype;
  if (!P || P.__moodUtf8Fix) return;
  P.utf8Write = function (str, offset = 0, length = this.length - (offset >>> 0)) { return this.write(String(str), offset >>> 0, length >>> 0, 'utf8'); };
  Object.defineProperty(P, '__moodUtf8Fix', { value: true });
}
let B = null;
// الحل الجذري: كتابة النصوص في protobuf بمرمّز UTF-8 الخاص بالمكتبة (JavaScript خالص) بدل utf8Write،
// مع إبقاء المخرجات Buffer كما تتوقعها Baileys.
async function fixProtobufStrings() {
  const pb = (await import('protobufjs/minimal.js')).default;
  const BW = pb?.BufferWriter;
  if (!BW || BW.prototype.__moodUtf8Fix) return;
  const utf8 = pb.util.utf8;
  BW.prototype.string = function (value) {
    const len = utf8.length(value);
    this.uint32(len);
    if (len) this._push((v, buf, pos) => { utf8.write(v, buf, pos); }, len, value);
    return this;
  };
  Object.defineProperty(BW.prototype, '__moodUtf8Fix', { value: true });
}
// فحص ذاتي: ترميز رسالة عربية طويلة، يُعرض نتيجته في حالة البوت
function selfTest(W) {
  try { const t = 'السلام عليكم ورحمة الله، تم استلام مساهمتكم الشهرية لصندوق مخيم أبو عريبان. '.repeat(6); W.encodeWAMessage({ conversation: t }); return ''; }
  catch (e) { return 'selftest: ' + String(e?.message || e).slice(0, 160); }
}
const baileys = async () => {
  if (!B) { fixBufferUtf8Write(); await fixProtobufStrings(); B = await import('baileys'); B.__selfTest = selfTest(B); }
  return B;
};

let resvgReady = null, assetCache = null;
export async function renderReceipt(env, media) {
  const [{ initWasm, Resvg }, { mediaSvg }] = await Promise.all([import('@resvg/resvg-wasm'), import('./wa-receipt.js')]);
  if (!resvgReady) resvgReady = (async () => {
    const wasm = (await import('@resvg/resvg-wasm/index_bg.wasm')).default;
    await initWasm(wasm);
  })().catch(e => { resvgReady = null; throw e; });
  await resvgReady;
  const asset = async p => new Uint8Array(await (await env.ASSETS.fetch('https://assets.local' + p)).arrayBuffer());
  assetCache ||= await Promise.all([asset('/assets/wa/plex-400.ttf'), asset('/assets/wa/plex-700.ttf'), asset('/assets/wa/receipt-logo.png')]).catch(e => { assetCache = null; throw e; });
  const [f4, f7, logo] = assetCache;
  const logoUrl = logo.length > 100 ? 'data:image/png;base64,' + Buffer.from(logo).toString('base64') : '';
  const r = new Resvg(mediaSvg(media, logoUrl), { font: { fontBuffers: [f4, f7], loadSystemFonts: false, defaultFontFamily: 'IBM Plex Sans Arabic' }, fitTo: { mode: 'width', value: 1080 } });
  const png = r.render().asPng();
  r.free?.();
  return png;
}

async function qrDataUrl(text) {
  const QR = (await import('qrcode')).default;
  const svg = await QR.toString(text, { type: 'svg', margin: 2, errorCorrectionLevel: 'L', color: { dark: '#0b2a4a', light: '#ffffff' } });
  return 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
}

/* نوع الرسالة الواردة ونصها. null = ليست رسالة من شخص (تفاعل، حذف، مزامنة…) فلا تُسجّل. */
const MAX_MEDIA = 1.3e6; // حد حجم السجل في قاعدة البيانات
export function describeMessage(c, viewOnce) {
  if (!c) return null;
  const plain = c.conversation || c.extendedTextMessage?.text;
  if (plain) return plain.trim() ? { kind: 'text', text: plain } : null;
  const file = (m, kind) => ({ kind, text: m.caption || '', mime: String(m.mimetype || '').split(';')[0], keep: !viewOnce && Number(m.fileLength || 0) <= MAX_MEDIA });
  if (c.audioMessage) return file(c.audioMessage, 'audio');
  if (c.imageMessage) return file(c.imageMessage, 'image');
  if (c.videoMessage) return { ...file(c.videoMessage, 'video'), keep: false };
  if (c.documentMessage) return { ...file(c.documentMessage, 'document'), keep: false, text: c.documentMessage.caption || c.documentMessage.fileName || '' };
  if (c.stickerMessage) return { kind: 'sticker', text: '' };
  if (c.locationMessage || c.liveLocationMessage) { const l = c.locationMessage || c.liveLocationMessage; return { kind: 'location', text: [l.name, l.address, `${l.degreesLatitude},${l.degreesLongitude}`].filter(Boolean).join(' — ') }; }
  if (c.contactMessage || c.contactsArrayMessage) return { kind: 'contact', text: (c.contactMessage || c.contactsArrayMessage).displayName || '' };
  return null;
}

export class WaLiveBase extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.S = { state: 'off', me: '', name: '', qr: '', error: '' };
    this.sock = null; this.connecting = false; this.sending = false;
    this.lastBeat = 0; this.lastSend = 0; this.inQueue = new Map();
  }
  prepare() {}

  /* ---------- الحالة المعروضة في MOOD ---------- */
  async beat(force) {
    if (!force && Date.now() - this.lastBeat < 55e3) return;
    this.lastBeat = Date.now();
    this.prepare();
    try {
      const r = await waBotCall(this.env, '/wa-bot/heartbeat', { ...this.S, error: this.S.error || B?.__selfTest || '', version: 'cloud-7' + (B?.__selfTest ? ' ✗' : B ? ' ✓' : ''), host: 'خادم MOOD السحابي', mode: 'cloud', restriction: await this.restriction() });
      this.paused = !!r.paused;
    } catch (e) { console.log('wa-live beat', String(e?.message || e)); }
  }
  // فحص تقييد واتساب للرقم (بدء محادثات جديدة) كل 10 دقائق، أو فوراً بعد رفض 463
  async restriction(force) {
    const sock = this.sock;
    if (!sock || this.S.state !== 'open' || typeof sock.fetchAccountReachoutTimelock !== 'function') return undefined;
    if (!force && this.lastRestr && Date.now() - this.lastRestr.at < 10 * 60e3) return this.lastRestr.v;
    try {
      const r = await sock.fetchAccountReachoutTimelock();
      let cap = '';
      try { cap = JSON.stringify(await sock.fetchNewChatMessageCap()).slice(0, 300); } catch {}
      const v = { active: !!r?.isActive, until: r?.timeEnforcementEnds ? +r.timeEnforcementEnds : 0, cap };
      this.lastRestr = { at: Date.now(), v };
      return v;
    } catch (e) { console.log('wa-live restriction', String(e?.message || e)); return this.lastRestr?.v; }
  }
  // ردود واتساب على الرسائل المرسلة (وصلت/قُرئت/رُفضت) تُجمع وتُرسل دفعة واحدة
  queueAck(a) {
    (this.acks ||= []).push(a);
    clearTimeout(this.ackTimer);
    this.ackTimer = setTimeout(() => {
      const acks = this.acks.splice(0);
      this.prepare();
      waBotCall(this.env, '/wa-bot/ack', { acks }).then(r => { if (r?.restricted) { this.lastRestr = null; this.beat(true); } })
        .catch(e => console.log('wa-live ack', String(e?.message || e)));
    }, 1500);
  }
  set(patch, force = true) { Object.assign(this.S, patch); return this.beat(force); }

  /* ---------- تخزين جلسة الربط ---------- */
  async authState() {
    const { initAuthCreds, BufferJSON, proto } = await baileys();
    const st = this.ctx.storage;
    const enc = v => JSON.stringify(v, BufferJSON.replacer), dec = s => (s == null ? null : JSON.parse(s, BufferJSON.reviver));
    const creds = dec(await st.get('creds')) || initAuthCreds();
    const keys = {
      get: async (type, ids) => {
        const out = {};
        for (let i = 0; i < ids.length; i += 128) {
          const chunk = ids.slice(i, i + 128);
          const m = await st.get(chunk.map(id => `k:${type}:${id}`));
          for (const id of chunk) {
            let v = dec(m.get(`k:${type}:${id}`));
            if (v && type === 'app-state-sync-key') v = proto.Message.AppStateSyncKeyData.fromObject(v);
            if (v) out[id] = v;
          }
        }
        return out;
      },
      set: async data => {
        const put = {}, del = [];
        for (const t in data) for (const id in data[t]) { const v = data[t][id]; const k = `k:${t}:${id}`; if (v) put[k] = enc(v); else del.push(k); }
        const entries = Object.entries(put);
        for (let i = 0; i < entries.length; i += 128) await st.put(Object.fromEntries(entries.slice(i, i + 128)));
        for (let i = 0; i < del.length; i += 128) await st.delete(del.slice(i, i + 128));
      }
    };
    return { state: { creds, keys }, saveCreds: () => st.put('creds', enc(creds)), linked: !!creds.me };
  }
  async wipeAuth() {
    const st = this.ctx.storage;
    const all = await st.list({ prefix: 'k:' });
    const ks = [...all.keys()];
    for (let i = 0; i < ks.length; i += 128) await st.delete(ks.slice(i, i + 128));
    await st.delete('creds');
  }

  /* ---------- الاتصال ---------- */
  async connect() {
    if (this.connecting || this.sock) return;
    this.connecting = true;
    try {
      const W = await baileys();
      const { state, saveCreds, linked } = await this.authState();
      const qrUntil = Number(await this.ctx.storage.get('qrUntil') || 0);
      if (!linked && Date.now() > qrUntil) { await this.set({ state: 'off', qr: '', error: '' }); return; }
      const sock = W.default({
        auth: state, logger, browser: W.Browsers.windows('Chrome'), printQRInTerminal: false,
        markOnlineOnConnect: false, syncFullHistory: false, shouldSyncHistoryMessage: () => false,
        generateHighQualityLinkPreview: false, getMessage: async () => undefined
      });
      this.sock = sock;
      sock.ev.on('creds.update', () => { saveCreds().catch(() => {}); });
      sock.ev.on('connection.update', u => { this.onUpdate(sock, u).catch(e => console.log('wa-live update', String(e?.message || e))); });
      sock.ev.on('messages.update', ups => {
        for (const u of ups || []) if (u?.key?.fromMe && u.key.id && u.update?.status != null)
          this.queueAck({ id: u.key.id, status: Number(u.update.status), error: String(u.update.messageStubParameters?.[0] ?? '') });
      });
      sock.ev.on('messages.upsert', ({ messages, type }) => {
        // append: رسائل وصلت أثناء انقطاع البوت؛ تُسجّل هي أيضاً حتى لا تضيع
        if (type === 'notify' || type === 'append') for (const m of messages) this.enqueueIncoming(m);
      });
      await this.set({ state: 'connecting', error: '' });
    } catch (e) {
      this.sock = null;
      await this.set({ state: 'error', error: 'تعذر بدء الاتصال: ' + String(e?.message || e).slice(0, 200) });
    } finally { this.connecting = false; }
  }
  async onUpdate(sock, u) {
    if (sock !== this.sock) return;
    const W = await baileys();
    if (u.qr) {
      const until = Number(await this.ctx.storage.get('qrUntil') || 0);
      if (Date.now() > until) { this.drop(); await this.set({ state: 'off', qr: '', error: 'انتهت مدة عرض الباركود. اضغط «إظهار الباركود» مرة أخرى.' }); return; }
      await this.set({ state: 'qr', qr: await qrDataUrl(u.qr), error: '' });
    }
    if (u.connection === 'open') {
      await this.ctx.storage.put('qrUntil', 0);
      const id = sock.user?.id || '';
      await this.set({ state: 'open', qr: '', error: '', me: id.split(':')[0].split('@')[0], name: sock.user?.name || sock.user?.verifiedName || '' });
      this.ctx.waitUntil(this.cycle());
    }
    if (u.connection === 'close') {
      const code = u.lastDisconnect?.error?.output?.statusCode;
      this.drop();
      if (code === W.DisconnectReason.loggedOut) {
        await this.wipeAuth();
        await this.ctx.storage.put('enabled', false);
        await this.set({ state: 'off', me: '', name: '', qr: '', error: 'تم فصل الرقم من الهاتف. اضغط «إظهار الباركود» لربطه من جديد.' });
        return;
      }
      // 515 بعد مسح الباركود مباشرة: يجب إعادة الاتصال فوراً لإكمال الربط
      await this.set({ state: this.S.state === 'qr' && code !== W.DisconnectReason.restartRequired ? 'qr' : 'connecting' }, false);
      if (await this.ctx.storage.get('enabled')) { await sleep(code === W.DisconnectReason.restartRequired ? 1000 : 3000); await this.connect(); }
    }
  }
  drop() { const s = this.sock; this.sock = null; try { s?.ev?.removeAllListeners?.(); s?.end?.(undefined); } catch {} }

  /* ---------- الرسائل الواردة ---------- */
  // رسائل كل رقم تُعالج بالترتيب واحدة تلو الأخرى: لا تضيع رسالة متتابعة ولا تتداخل الردود
  enqueueIncoming(m) {
    const key = m?.key?.remoteJid || '';
    const next = (this.inQueue.get(key) || Promise.resolve()).then(() => this.onIncoming(m)).catch(e => console.log('wa-live in', String(e?.message || e)));
    this.inQueue.set(key, next);
    next.then(() => { if (this.inQueue.get(key) === next) this.inQueue.delete(key); });
    return next;
  }
  async download(m) {
    const W = await baileys();
    const buf = await W.downloadMediaMessage(m, 'buffer', { options: { signal: AbortSignal.timeout(20e3) } });
    return buf.length && buf.length <= MAX_MEDIA ? Buffer.from(buf).toString('base64') : '';
  }
  async onIncoming(m) {
    const sock = this.sock;
    if (!sock || !m.message || m.key.fromMe) return;
    const W = await baileys();
    let jid = m.key.remoteJid || '';
    if (jid.endsWith('@g.us') || jid.endsWith('@broadcast') || jid.endsWith('@newsletter')) return;
    const msg = describeMessage(W.normalizeMessageContent(m.message), !!(m.key.isViewOnce || m.message.viewOnceMessage || m.message.viewOnceMessageV2 || m.message.viewOnceMessageV2Extension));
    if (!msg) return;
    const alt = m.key.remoteJidAlt || '';
    if (W.isLidUser(jid)) jid = alt.endsWith('@s.whatsapp.net') ? alt : (await sock.signalRepository?.lidMapping?.getPNForLID?.(jid).catch(() => null)) || jid;
    const number = jid.endsWith('@s.whatsapp.net') ? jid.split('@')[0].split(':')[0] : '';
    if (!number) { console.log('wa-live in: رقم غير معروف', msg.kind); return; }
    let data = '';
    if (msg.keep) { try { data = await this.download(m); } catch (e) { console.log('wa-live media', String(e?.message || e)); } }
    this.prepare();
    const r = await waBotCall(this.env, '/wa-bot/inbound', { from: number, text: msg.text, name: m.pushName || '', kind: msg.kind,
      media: data ? { mime: msg.mime, data } : null, msgId: m.key.id || '', sentAt: Number(m.messageTimestamp || 0) * 1000 });
    const live = this.sock; // قد يكون الاتصال تجدد أثناء المعالجة
    if (r.reply && live) {
      await live.readMessages?.([m.key]).catch(() => {});
      await live.sendPresenceUpdate('composing', m.key.remoteJid).catch(() => {});
      await sleep(rand(600, 1200));
      await live.sendMessage(m.key.remoteJid, { text: r.reply }, { quoted: m });
    }
  }

  /* ---------- الإرسال ---------- */
  async upload(filePath, { mediaType, fileEncSha256B64, timeoutMs }) {
    const W = await baileys();
    const fs = await import('node:fs/promises');
    const body = await fs.readFile(filePath);
    let info = await this.sock.refreshMediaConn(false);
    const token = W.encodeBase64EncodedStringForUpload ? W.encodeBase64EncodedStringForUpload(fileEncSha256B64)
      : encodeURIComponent(fileEncSha256B64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''));
    const path = (W.MEDIA_PATH_MAP || {})[mediaType] || '/mms/' + mediaType;
    for (const { hostname } of info.hosts) {
      try {
        const res = await fetch(`https://${hostname}${path}/${token}?auth=${encodeURIComponent(info.auth)}&token=${token}`, {
          method: 'POST', body, headers: { 'Content-Type': 'application/octet-stream', Origin: 'https://web.whatsapp.com' },
          signal: AbortSignal.timeout(timeoutMs || 60e3)
        });
        const j = await res.json().catch(() => null);
        if (j?.url || j?.direct_path) return { mediaUrl: j.url, directPath: j.direct_path, meta_hmac: j.meta_hmac, fbid: j.fbid, ts: j.ts };
        info = await this.sock.refreshMediaConn(true);
      } catch (e) { console.log('wa-live upload', hostname, String(e?.message || e)); }
    }
    throw new Error('تعذر رفع صورة الوصل إلى واتساب');
  }
  // رسم الوصل في نسخة منفصلة: لو تجاوز الرسم حدود المعالجة لا ينقطع اتصال واتساب، ويُرسل الوصل نصاً
  async receipt(media) {
    let why = '';
    for (let i = 0; i < 2; i++) {
      try {
        const stub = this.env.WA_LIVE.get(this.env.WA_LIVE.idFromName('receipt-renderer'));
        const r = await stub.fetch('https://wa-live/render', { method: 'POST', body: JSON.stringify(media) });
        if (r.ok) return new Uint8Array(await r.arrayBuffer());
        why = 'render ' + r.status + ' ' + (await r.text().catch(() => '')).slice(0, 200);
      } catch (e) { why = String(e?.message || e).slice(0, 200); }
    }
    // احتياط: الرسم مباشرة في هذه النسخة
    try { return await renderReceipt(this.env, media); }
    catch (e) { throw new Error(why + ' | direct: ' + String(e?.message || e).slice(0, 200)); }
  }
  // نتيجة التحقق من الرقم تُحفظ مؤقتاً فلا يتكرر السؤال عنه في كل رسالة
  async resolve(n) {
    this.waCache ||= new Map();
    const c = this.waCache.get(n);
    if (c && Date.now() - c.at < 24 * 3600e3) return c.jid;
    const res = await this.sock.onWhatsApp(n).catch(() => null);
    if (res === null) throw new Error('تعذر التحقق من الرقم الآن');
    const jid = res?.find(x => x.exists)?.jid || '';
    this.waCache.set(n, { jid, at: Date.now() });
    return jid;
  }
  // حذف جلسات التشفير المحفوظة لرقم معيّن (رقم الهاتف وما يقابله من معرّف LID) لتُبنى من جديد
  async resetSessions(jids) {
    const users = new Set();
    for (const j of jids) {
      const u = String(j || '').split('@')[0].split(':')[0];
      if (u) users.add(u);
      try {
        if (String(j).endsWith('@s.whatsapp.net')) { const lid = await this.sock?.signalRepository?.lidMapping?.getLIDForPN?.(j); if (lid) users.add(String(lid).split('@')[0].split(':')[0]); }
      } catch {}
    }
    let n = 0;
    for (const u of users) {
      const found = await this.ctx.storage.list({ prefix: `k:session:${u}` });
      const ks = [...found.keys()].filter(k => { const rest = k.slice(`k:session:${u}`.length); return rest === '' || /^[._:]/.test(rest); });
      for (let i = 0; i < ks.length; i += 128) await this.ctx.storage.delete(ks.slice(i, i + 128));
      n += ks.length;
    }
    return n;
  }
  async deliver(jid, item, img) {
    const sock = this.sock;
    return img
      ? sock.sendMessage(jid, { image: Buffer.from(img), caption: item.text, mimetype: 'image/png' }, { upload: (p, o) => this.upload(p, o) })
      : sock.sendMessage(jid, { text: item.text });
  }
  async sendOne(item) {
    const sock = this.sock;
    const notOnWhatsapp = [];
    let target = null;
    for (const n of item.candidates) {
      const jid = await this.resolve(n);
      if (jid) { target = { number: n, jid }; break; }
      notOnWhatsapp.push(n);
    }
    if (!target) return { id: item.id, ok: false, noWhatsapp: true, notOnWhatsapp };
    // الصورة تُجهَّز بالتوازي مع مؤشر «يكتب…» بدل انتظار متتابع
    let imgError = '';
    const imgP = item.media?.type ? this.receipt(item.media).catch(e => { imgError = String(e?.message || e).slice(0, 400); console.log('wa-live receipt', imgError); return null; }) : Promise.resolve(null);
    await sock.sendPresenceUpdate('composing', target.jid).catch(() => {});
    // مدة «يكتب…» تتناسب مع طول الرسالة مثل الإنسان (مع سقف حتى لا يبطؤ الإرسال)
    const typing = rand(1200, 2200) + Math.min(String(item.text || '').length * rand(8, 14), 4000) + (item.newChat ? rand(800, 2000) : 0);
    const [img] = await Promise.all([imgP, sleep(typing)]);
    let sent;
    try { sent = await this.deliver(target.jid, item, img); }
    catch (e) {
      const failed = e?.data?.failed || [];
      if (!/encrypt/i.test(String(e?.message)) ) throw e;
      // فشل التشفير غالباً سببه جلسة قديمة أو ناقصة مع أجهزة المستلم: نحذفها ونعيد المحاولة فوراً
      const cause = e?.data?.firstCause || '';
      console.log('wa-live encrypt failed', target.jid, cause, JSON.stringify(failed).slice(0, 500));
      await this.resetSessions([target.jid, ...failed.map(f => f.jid)]);
      try { sent = await this.deliver(target.jid, item, img); }
      catch (e2) { throw new Error(`تعذر تشفير الرسالة للمستلم${cause ? ' (' + String(cause).slice(0, 160) + ')' : ''}`); }
    }
    await sock.sendPresenceUpdate('paused', target.jid).catch(() => {});
    return { id: item.id, ok: true, sentTo: target.number, messageId: sent?.key?.id || '', notOnWhatsapp, imgError };
  }
  async cycle() {
    if (this.sending || this.S.state !== 'open' || !this.sock) return;
    this.sending = true;
    try {
      this.prepare();
      // يكمل حتى يفرغ الصندوق، ثم ينتظر إيقاظاً جديداً أو الدورة التالية
      for (let round = 0; round < 40; round++) {
        const r = await waBotCall(this.env, '/wa-bot/claim', {});
        const items = r.items || [];
        if (!items.length) break;
        for (const item of items) {
          let result;
          if (this.S.state !== 'open' || !this.sock) result = { id: item.id, ok: false, error: 'انقطع اتصال واتساب' };
          else {
            // تباعد قصير بين الرسائل المتتالية فقط (الرسالة الأولى تُرسل فوراً)
            // تباعد بشري متغير، واستراحة أطول بعد كل دفعة من الرسائل
            this.burst = (this.burst || 0) + 1;
            if (!this.burstMax) this.burstMax = rand(6, 10);
            let need = rand(3500, 8000);
            if (this.burst > this.burstMax) { need = rand(20e3, 45e3); this.burst = 1; this.burstMax = rand(6, 10); }
            const gap = Date.now() - this.lastSend;
            if (gap > 120e3) this.burst = 1;
            else if (gap < need) await sleep(need - gap);
            try { result = await this.sendOne(item); } catch (e) { result = { id: item.id, ok: false, error: String(e?.message || e).slice(0, 280) }; }
            this.lastSend = Date.now();
          }
          await waBotCall(this.env, '/wa-bot/report', result).catch(e => console.log('wa-live report', String(e?.message || e)));
        }
      }
    } catch (e) { console.log('wa-live cycle', String(e?.message || e)); }
    finally { this.sending = false; }
  }

  /* ---------- نقاط الدخول ---------- */
  async tick() {
    if (!(await this.ctx.storage.get('enabled'))) return false;
    if (!this.sock) await this.connect();
    await this.beat(false);
    await this.cycle();
    return true;
  }
  async alarm() {
    let keep = true;
    try { keep = await this.tick(); }
    finally { if (keep) await this.ctx.storage.setAlarm(Date.now() + TICK_MS); }
  }
  async fetch(request) {
    const p = new URL(request.url).pathname;
    const st = this.ctx.storage;
    if (p === '/connect') {
      await st.put('enabled', true);
      const { linked } = await this.authState();
      if (!linked) await st.put('qrUntil', Date.now() + QR_WINDOW_MS);
      if (this.sock && this.S.state !== 'open' && !linked) this.drop();
      await this.connect();
      await st.setAlarm(Date.now() + TICK_MS);
      for (let i = 0; i < 24 && !['qr', 'open', 'error'].includes(this.S.state); i++) await sleep(500);
      return Response.json({ ok: true, state: this.S.state, error: this.S.error });
    }
    if (p === '/kick') {
      this.ctx.waitUntil(this.tick().catch(e => console.log('wa-live kick', String(e?.message || e))));
      return Response.json({ ok: true });
    }
    if (p === '/render' && request.method === 'POST') {
      try {
        const png = await renderReceipt(this.env, await request.json());
        return new Response(png, { headers: { 'content-type': 'image/png' } });
      } catch (e) { return new Response(String(e?.stack || e?.message || e).slice(0, 600), { status: 500 }); }
    }
    if (p === '/logout') {
      await st.put('enabled', false);
      await st.deleteAlarm();
      const s = this.sock;
      if (s && this.S.state === 'open') await s.logout().catch(() => {});
      this.drop();
      await this.wipeAuth();
      await this.set({ state: 'off', me: '', name: '', qr: '', error: '' });
      return Response.json({ ok: true, state: 'off' });
    }
    return Response.json({ ok: true, ...this.S, qr: undefined });
  }
}
