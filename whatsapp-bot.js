/* ===== واتساب الآلي لمخيم أبو عريبان =====
   الخادم لا يرسل شيئاً بنفسه: يضع كل رسالة في صندوق صادر (wa_outbox)، وبرنامج البوت الذي يعمل على جهاز
   الإدارة والمربوط بحساب واتساب عبر الباركود يسحب الرسائل ويرسلها ويبلغ بالنتيجة.
   - كل رسالة لها مفتاح فريد (dedupe_key) فلا تُرسل مرتين مهما تكرر الحدث.
   - أي خطأ هنا لا يوقف العملية الأصلية (حفظ طلب، دفعة، توزيع).
   - كل الأنواع معطلة افتراضياً حتى يفعّلها المدير من MOOD. */

import { aiIntent, aiTranscribe } from './wa-ai.js';

let D = null; // dependencies injected from index.js
export function waInit(deps) { D = deps; }

const KINDS = {
  support_created: 'استلام طلب دعم فني',
  support_reply: 'رد على طلب دعم فني',
  fund: 'وصل المساهمة الشهرية',
  dist: 'إشعار استفادة من توزيع'
};
const DEFAULT_PORTAL = 'https://aboreiban.pages.dev';
const MAX_ATTEMPTS = 6;
const EXPIRE_MS = 3 * 86400000;
const BACKOFF = [60e3, 5 * 60e3, 15 * 60e3, 60 * 60e3, 3 * 3600e3];

const j = (...a) => D.json(...a);
const t0 = () => Date.now();
const ymdFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Gaza', year: 'numeric', month: '2-digit', day: '2-digit' });
const arDate = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { timeZone: 'Asia/Gaza', day: 'numeric', month: 'long', year: 'numeric' });
const arDateTime = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { timeZone: 'Asia/Gaza', dateStyle: 'medium', timeStyle: 'short' });
const arMonth = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { timeZone: 'UTC', month: 'long', year: 'numeric' });
function monthLabel(m) { const [y, mo] = String(m || '').split('-').map(Number); return y && mo ? arMonth.format(new Date(Date.UTC(y, mo - 1, 15))) : String(m || ''); }
function dayLabel(v) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(v || ''))) { const [y, m, d] = v.split('-').map(Number); return arDate.format(new Date(Date.UTC(y, m - 1, d, 12))); }
  const n = Number(v); return Number.isFinite(n) && n > 0 ? arDate.format(new Date(n)) : String(v || '');
}
function gazaDayStart(ts = t0()) {
  const P = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Gaza', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ts)).map(x => [x.type, x.value]));
  const offset = Date.UTC(+P.year, P.month - 1, +P.day, +P.hour, +P.minute, +P.second) - Math.floor(ts / 1000) * 1000;
  return Date.UTC(+P.year, P.month - 1, +P.day) - offset;
}
const shekel = agorot => { const n = Number(agorot || 0) / 100; return (Number.isInteger(n) ? String(n) : n.toFixed(2)) + ' ₪'; };

/* ---------- المخطط ---------- */
let schemaP = null;
export function waSchema(env) {
  if (!schemaP) schemaP = (async () => {
    await env.DB.batch([
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS wa_outbox (
        id TEXT PRIMARY KEY, dedupe_key TEXT NOT NULL UNIQUE, kind TEXT NOT NULL,
        family_id TEXT NOT NULL DEFAULT '', family_name TEXT NOT NULL DEFAULT '',
        candidates_json TEXT NOT NULL DEFAULT '[]', text TEXT NOT NULL, media_json TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'pending', attempts INTEGER NOT NULL DEFAULT 0,
        next_at INTEGER NOT NULL, locked_until INTEGER NOT NULL DEFAULT 0,
        sent_to TEXT NOT NULL DEFAULT '', sent_at INTEGER, wa_message_id TEXT NOT NULL DEFAULT '',
        error TEXT NOT NULL DEFAULT '', created_by TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`),
      env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_wa_outbox_due ON wa_outbox(status,next_at)`),
      env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_wa_outbox_created ON wa_outbox(created_at DESC)`),
      env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_wa_outbox_sent ON wa_outbox(sent_at) WHERE status='sent'`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS wa_optout (number TEXT PRIMARY KEY, created_at INTEGER NOT NULL)`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS wa_inbound (
        id INTEGER PRIMARY KEY AUTOINCREMENT, number TEXT NOT NULL, name TEXT NOT NULL DEFAULT '',
        text TEXT NOT NULL, reply TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL)`),
      env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_wa_inbound_number ON wa_inbound(number,created_at DESC)`),
      env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_wa_inbound_created ON wa_inbound(created_at DESC)`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS wa_media (inbound_id INTEGER PRIMARY KEY, mime TEXT NOT NULL, data TEXT NOT NULL, created_at INTEGER NOT NULL)`)
    ]);
    // kind: نوع الرسالة، msg_id: يمنع تسجيل الرسالة مرتين، ai: نتيجة الفهم الذكي، needs_human: تحتاج متابعة الإدارة
    for (const col of ["kind TEXT NOT NULL DEFAULT 'text'", "msg_id TEXT NOT NULL DEFAULT ''", "ai TEXT NOT NULL DEFAULT ''", 'needs_human INTEGER NOT NULL DEFAULT 0'])
      await env.DB.prepare('ALTER TABLE wa_inbound ADD COLUMN ' + col).run().catch(() => {});
    await env.DB.prepare(`CREATE UNIQUE INDEX IF NOT EXISTS idx_wa_inbound_msg ON wa_inbound(number,msg_id) WHERE msg_id<>''`).run();
    // ردّ واتساب بعد الإرسال: 2 وصلت للخادم، 3 وصلت لجهاز المستلم، 4 قُرئت، -1 رفضها واتساب
    for (const col of ['ack INTEGER NOT NULL DEFAULT 0', 'ack_at INTEGER', "ack_error TEXT NOT NULL DEFAULT ''"])
      await env.DB.prepare('ALTER TABLE wa_outbox ADD COLUMN ' + col).run().catch(() => {});
    await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_wa_outbox_msgid ON wa_outbox(wa_message_id)').run();
  })().catch(e => { schemaP = null; throw e; });
  return schemaP;
}

/* ---------- الإعدادات ---------- */
let settingsCache = null;
async function settings(env, fresh) {
  if (!fresh && settingsCache && t0() - settingsCache.at < 20000) return settingsCache.v;
  let kinds = {};
  try { kinds = JSON.parse(await D.getMeta(env, 'wa_kinds') || '{}'); } catch {}
  const v = {
    kinds: Object.fromEntries(Object.keys(KINDS).map(k => [k, kinds[k] === true])),
    paused: (await D.getMeta(env, 'wa_paused')) === '1',
    dailyCap: Math.min(2000, Math.max(10, Number(await D.getMeta(env, 'wa_daily_cap')) || 250)),
    newChatCap: Math.min(200, Math.max(1, Number(await D.getMeta(env, 'wa_newchat_cap')) || 15)),
    autoReply: (await D.getMeta(env, 'wa_auto_reply')) !== '0',
    aiReply: (await D.getMeta(env, 'wa_ai_reply')) === '1',
    portalUrl: (await D.getMeta(env, 'wa_portal_url')) || DEFAULT_PORTAL
  };
  settingsCache = { at: t0(), v };
  return v;
}

/* ---------- الإدراج في الصندوق الصادر ---------- */
async function enqueue(env, { kind, key, familyId, familyName, text, media, actor }) {
  try {
    const s = await settings(env);
    if (!s.kinds[kind]) return { skipped: 'disabled' };
    await waSchema(env);
    familyId = String(familyId || '').trim();
    // أرقام الأسرة تُحسب عند الإرسال (وليس هنا) حتى لا يثقل التسجيل الجماعي على قاعدة البيانات.
    const candidates = [];
    const t = t0();
    const r = await env.DB.prepare(`INSERT OR IGNORE INTO wa_outbox(id,dedupe_key,kind,family_id,family_name,candidates_json,text,media_json,status,next_at,created_by,created_at,updated_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(crypto.randomUUID(), key, kind, familyId, String(familyName || '').slice(0, 200),
      JSON.stringify(candidates), text, media ? JSON.stringify(media) : '', familyId ? 'pending' : 'no_number', t, String(actor || '').slice(0, 120), t, t).run();
    if (r.meta?.changes && familyId) await waKick(env);
    return { queued: !!r.meta?.changes };
  } catch (e) { console.log('wa enqueue failed', kind, String(e?.message || e)); return { error: true }; }
}
// يوقظ البوت السحابي فوراً بدل انتظار دورته التالية
let lastKick = 0;
export async function waKick(env, force) {
  if (!env?.WA_LIVE) return;
  // الدفعات الجماعية (مثل التوزيعات) توقظه مرة واحدة؛ البوت يكمل الصندوق كله في دورته
  if (!force && Date.now() - lastKick < 2000) return;
  lastKick = Date.now();
  try { await env.WA_LIVE.get(env.WA_LIVE.idFromName('main')).fetch('https://wa-live/kick', { method: 'POST' }); } catch (e) { console.log('wa kick', String(e?.message || e)); }
}
async function cancelByKey(env, key, why) {
  try { await waSchema(env); await env.DB.prepare(`UPDATE wa_outbox SET status='cancelled',error=?,updated_at=? WHERE dedupe_key=? AND status IN ('pending','retry','no_number')`).bind(why, t0(), key).run(); } catch {}
}

const sign = () => '\n\nمع خالص التحية والتقدير،\n*إدارة مخيم أبو عريبان*';
const hello = '';
// لا روابط في رسائل واتساب: تُزال أيضاً من الرسائل القديمة المنتظرة في الصندوق
const noLinks = t => String(t || '').replace(/\n*[^\n]*:\s*https?:\/\/\S+/g, '').replace(/https?:\/\/\S+/g, '').replace(/\n{3,}/g, '\n\n').trim();
const issued = () => arDateTime.format(new Date(t0()));

export async function waSupportCreated(env, r) {
  return enqueue(env, {
    kind: 'support_created', key: 'support_created:' + r.ticketNo, familyId: r.familyId, familyName: r.familyName,
    text: hello + 'تُفيدكم إدارة مخيم أبو عريبان بأنه قد تم استلام طلبكم وتسجيله رسمياً لدى الإدارة، وسيُحال إلى المختصين للمراجعة والمعالجة حسب الأصول.\n\n' +
      '*بيانات الطلب*\n' + '▪️ رقم المتابعة: *' + r.ticketNo + '*\n▪️ نوع الطلب: ' + r.requestType + '\n▪️ الموضوع: ' + r.subject + '\n\n' +
      'ستصلكم إفادة الإدارة على هذا الرقم فور البت في الطلب. يُرجى الاحتفاظ برقم المتابعة، ويمكنكم إرساله هنا في أي وقت للاستعلام عن حالة الطلب.' + sign()
  });
}
export async function waSupportReply(env, r, actor) {
  const head = r.status === 'تم الحل' ? 'تُفيدكم إدارة مخيم أبو عريبان بأنه قد تمت دراسة طلبكم ومعالجته، وفيما يلي إفادة الإدارة:'
    : r.status === 'مرفوض' ? 'تُفيدكم إدارة مخيم أبو عريبان بأنه قد تمت دراسة طلبكم، ونعتذر عن عدم إمكانية قبوله للأسباب الموضحة أدناه:'
    : 'تُفيدكم إدارة مخيم أبو عريبان بورود رد رسمي على طلبكم، وفيما يلي نصه:';
  const text = hello + head + '\n\n' + '▪️ رقم المتابعة: *' + r.ticketNo + '*' + (r.subject ? '\n▪️ الموضوع: ' + r.subject : '') + '\n▪️ حالة الطلب: *' + r.status + '*' +
    (r.staffReply ? '\n\n*رد الإدارة:*\n' + r.staffReply : '') + (r.resolution ? '\n\n*الإجراء المتخذ:*\n' + r.resolution : '') +
    '\n\nمرفق صورة رسمية من الطلب والرد للاحتفاظ بها والرجوع إليها عند الحاجة.' + sign();
  return enqueue(env, {
    kind: 'support_reply', key: 'support_reply:' + r.ticketNo + ':' + r.updatedAt, familyId: r.familyId, familyName: r.familyName, actor, text,
    media: { type: 'support_ticket', ticketNo: String(r.ticketNo || ''), status: r.status || '', requestType: r.requestType || '', familyName: r.familyName || '',
      subject: r.subject || '', message: r.message || '', requestedChanges: r.requestedChanges || '', staffReply: r.staffReply || '', resolution: r.resolution || '',
      createdLabel: r.createdAt ? dayLabel(r.createdAt) : '', issued: issued() }
  });
}
export async function waFundPayment(env, p) {
  // p: {id, familyId, familyName, month, amountAgorot, paidAgorot, requiredAgorot, createdAt, actor}
  const date = arDateTime.format(new Date(p.createdAt || t0()));
  const text = hello + 'تُفيدكم إدارة مخيم أبو عريبان بأنه قد تم استلام مساهمتكم في صندوق المخيم وقيدها رسمياً، شاكرين لكم حرصكم والتزامكم ودعمكم لخدمات المخيم.\n\n' +
    '*بيانات الوصل*\n▪️ الأسرة: ' + p.familyName + '\n▪️ عن شهر: ' + monthLabel(p.month) + '\n▪️ المبلغ المستلم: *' + shekel(p.amountAgorot) + '*\n▪️ رقم الوصل: *' + p.id + '*\n▪️ تاريخ الاستلام: ' + date +
    '\n\nمرفق الوصل الرسمي، يُرجى الاحتفاظ به.' + sign();
  return enqueue(env, {
    kind: 'fund', key: 'fund:' + p.id, familyId: p.familyId, familyName: p.familyName, actor: p.actor, text,
    media: { type: 'fund_receipt', receiptNo: String(p.id), familyName: p.familyName, month: p.month, monthLabel: monthLabel(p.month), amount: shekel(p.amountAgorot), date }
  });
}
export async function waFundVoided(env, paymentId) { await cancelByKey(env, 'fund:' + paymentId, 'أُلغيت الدفعة قبل إرسال الوصل'); }

/* التوزيع (فردي أو جماعي): فقط سجل جديد تم تسليمه حديثاً، حتى لا يرسل الاستيراد أو إعادة المزامنة رسائل قديمة */
export async function waDistributions(env, list) {
  if (!list.length) return;
  const s = await settings(env);
  if (!s.kinds.dist) return;
  const t = t0();
  for (const { recordId, data: d } of list) {
    const status = String(d?.workflowStatus || '').trim();
    if (status && !/تم التسليم|تم الاستلام|مستلم|delivered|received/i.test(status)) continue;
    const delivered = Number(d.deliveredAt || d.registeredAt || d.updatedAt || 0);
    if (!(delivered > t - 48 * 3600e3)) continue;
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(d.date || '')) && Date.parse(d.date + 'T12:00:00Z') < t - 4 * 86400000) continue;
    const familyId = String(d.familyId || '').trim();
    if (!/^\d{9}$/.test(familyId)) continue;
    const familyName = String(d.familyName || (d.beneficiaryType === 'عائلة' ? d.beneficiaryName : '') || '').trim();
    const person = d.beneficiaryType && d.beneficiaryType !== 'عائلة' && d.beneficiaryName ? String(d.beneficiaryName).trim() : '';
    const qty = d.quantity != null && d.quantity !== '' ? d.quantity + (d.unit ? ' ' + d.unit : '') : '';
    const date = dayLabel(d.date || delivered), aid = String(d.type || 'مساعدة').trim(), details = String(d.details || '').trim();
    const text = hello + 'تُفيدكم إدارة مخيم أبو عريبان بأنه قد تم تسليم ' + (person ? (d.beneficiaryType === 'طفل' ? 'الطفل ' : '') + person + ' من أسرة ' + (familyName || 'حضرتكم') : 'أسرتكم الكريمة') +
      ' مساعدة ضمن توزيعات المخيم، وقد قُيد ذلك رسمياً في سجلات الإدارة.\n\n*بيانات التسليم*\n▪️ نوع المساعدة: *' + aid + '*' +
      (qty ? '\n▪️ الكمية: ' + qty : '') + '\n▪️ المستفيد: ' + (person || familyName || '—') + '\n▪️ تاريخ التسليم: ' + date +
      (d.campaign ? '\n▪️ الجهة / الحملة: ' + d.campaign : '') + (d.reference ? '\n▪️ رقم المرجع: ' + d.reference : '') +
      (details ? '\n\n*تفاصيل المساعدة:*\n' + details : '') +
      '\n\nنسأل الله أن يكون عوناً لكم، ونؤكد حرص الإدارة على إيصال المساعدات لمستحقيها بعدالة وشفافية.' + sign();
    await enqueue(env, { kind: 'dist', key: 'dist:' + recordId, familyId, familyName, text,
      media: { type: 'dist_notice', aidType: aid, details, quantity: qty, date, campaign: String(d.campaign || ''), reference: String(d.reference || ''),
        familyName, beneficiary: person ? (d.beneficiaryType === 'طفل' ? 'الطفل ' : '') + person : familyName, issued: issued() } });
  }
}

/* ---------- واجهة البوت ---------- */
async function sha(v) { return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(v))))].map(x => x.toString(16).padStart(2, '0')).join(''); }
async function botAuth(request, env) {
  const tok = request.headers.get('X-Bot-Token') || '';
  if (tok.length < 20) return false;
  const h = await sha(tok);
  const stored = await D.getMeta(env, 'wa_token_hash');
  if (stored && stored === h) return true;
  if (env.WA_BOT_TOKEN && h === await sha(env.WA_BOT_TOKEN)) return true;
  return false;
}
// getMeta() trims values to 500 characters; the bot state carries the QR image, so read it directly.
async function botState(env) { try { const r = await env.DB.prepare(`SELECT value FROM sync_meta WHERE key='wa_bot_state'`).first(); return JSON.parse(r?.value || '{}'); } catch { return {}; } }

async function heartbeat(request, env) {
  let b; try { b = await request.json(); } catch { return j({ ok: false, error: 'bad json' }, 400); }
  const state = { state: String(b.state || '').slice(0, 30), me: String(b.me || '').replace(/\D/g, '').slice(0, 20), name: String(b.name || '').slice(0, 80),
    qr: typeof b.qr === 'string' && b.qr.length < 60000 && /^data:image\/(png|svg\+xml);base64,/.test(b.qr) ? b.qr : '', version: String(b.version || '').slice(0, 20),
    host: String(b.host || '').slice(0, 60), mode: b.mode === 'cloud' ? 'cloud' : 'device', at: t0(), error: String(b.error || '').slice(0, 300) };
  if (b.restriction && typeof b.restriction === 'object') {
    const r = b.restriction, until = Number(r.until) || 0;
    state.restriction = { active: !!r.active, until, checkedAt: t0(), cap: String(r.cap || '').slice(0, 300) };
    await D.setMeta(env, 'wa_restricted_until', String(r.active ? Math.max(until, t0() + 3600e3) : 0));
  } else { try { const prev = await botState(env); if (prev.restriction) state.restriction = prev.restriction; } catch {} }
  await D.setMeta(env, 'wa_bot_state', JSON.stringify(state));
  const s = await settings(env);
  return j({ ok: true, paused: s.paused, pollMs: 15000 });
}
/* السلوك البشري في الإرسال:
   - الأسر التي لها محادثة سابقة مع رقم المخيم (راسلتنا أو وصلتها رسالة) تُرسل بسرعة.
   - المحادثات الجديدة (أشخاص لم يتواصلوا مع الرقم) هي ما يراقبه واتساب: واحدة كل 1–2.5 دقيقة
     بتوقيت عشوائي، بحد يومي، ولا تُبدأ ليلاً ولا أثناء تقييد واتساب للرقم. */
const TRACK_START = Date.UTC(2026, 11, 13, 5, 0); // قبل تتبع ردود واتساب: الرسائل المرسلة تُعد محادثات قائمة
const NEW_GAP = [60e3, 150e3];
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a));
function gazaHour(ts) { return Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Gaza', hour: '2-digit', hourCycle: 'h23' }).format(new Date(ts))); }
async function knownNumbers(env) {
  const known = new Set();
  for (const x of ((await env.DB.prepare(`SELECT DISTINCT number FROM wa_inbound`).all()).results || [])) known.add(String(x.number));
  for (const x of ((await env.DB.prepare(`SELECT DISTINCT sent_to FROM wa_outbox WHERE sent_to<>'' AND (ack>=3 OR (status='sent' AND ack=0 AND sent_at<?))`).bind(TRACK_START).all()).results || [])) known.add(String(x.sent_to));
  return known;
}
async function newChatState(env, s, t) {
  const day = gazaDayStart(t);
  let st = {}; try { st = JSON.parse(await D.getMeta(env, 'wa_newchat') || '{}'); } catch {}
  if (st.day !== day) st = { day, count: 0, next: st.next || 0 };
  const restrictedUntil = Number(await D.getMeta(env, 'wa_restricted_until')) || 0;
  const h = gazaHour(t), night = h >= 22 || h < 8;
  const why = restrictedUntil > t ? 'restricted' : night ? 'night' : st.count >= s.newChatCap ? 'cap' : t < (st.next || 0) ? 'gap' : '';
  return { st, why, restrictedUntil };
}
async function claim(request, env) {
  await waSchema(env);
  const s = await settings(env, true);
  const t = t0();
  // صيانة: إعادة الرسائل العالقة، وإنهاء القديمة جداً
  await env.DB.batch([
    env.DB.prepare(`UPDATE wa_outbox SET status='retry',updated_at=? WHERE status='sending' AND locked_until<?`).bind(t, t),
    env.DB.prepare(`UPDATE wa_outbox SET status='expired',error='انتهت صلاحية الرسالة قبل إرسالها',updated_at=? WHERE status IN ('pending','retry') AND created_at<?`).bind(t, t - EXPIRE_MS)
  ]);
  if (s.paused) return j({ ok: true, items: [], paused: true });
  const sent = await env.DB.prepare(`SELECT COUNT(*) AS n FROM wa_outbox WHERE status='sent' AND sent_at>=?`).bind(gazaDayStart(t)).first();
  const room = s.dailyCap - Number(sent?.n || 0);
  if (room <= 0) return j({ ok: true, items: [], capReached: true });
  const enabled = ['test', ...Object.keys(KINDS).filter(k => s.kinds[k])];
  const limit = Math.min(room, 5);
  // نقرأ أكثر من حاجتنا: رسائل المحادثات الجديدة المؤجلة لا يجب أن تحجب رسائل الأسر المعروفة خلفها
  const rows = (await env.DB.prepare(`SELECT id,kind,family_id,family_name,candidates_json,text,media_json,attempts FROM wa_outbox
    WHERE status IN ('pending','retry') AND next_at<=? AND kind IN (${enabled.map(() => '?').join(',')}) ORDER BY created_at LIMIT 60`).bind(t, ...enabled).all()).results || [];
  if (!rows.length) return j({ ok: true, items: [] });
  const items = [];
  const opt = new Set(((await env.DB.prepare(`SELECT number FROM wa_optout`).all()).results || []).map(x => x.number));
  const known = await knownNumbers(env);
  const nc = await newChatState(env, s, t);
  let newTaken = false;
  for (const r of rows) {
    if (items.length >= limit) break;
    let cands = []; try { cands = JSON.parse(r.candidates_json || '[]'); } catch {}
    // أرقام الأسرة تُحسب مرة وتُحفظ مع الرسالة (البحث في سجلات الأفراد مكلف)، ثم تُحدّث لحظة الإرسال فقط
    if (r.family_id && !cands.length) {
      try { cands = (await D.candidates(env, r.family_id)).map(c => c.number); } catch {}
      if (cands.length) await env.DB.prepare('UPDATE wa_outbox SET candidates_json=? WHERE id=?').bind(JSON.stringify(cands), r.id).run();
    }
    let confirmed = '', failed = [];
    if (r.family_id) { try { const k = await env.DB.prepare('SELECT confirmed,failed FROM kashf_whatsapp WHERE family_id=?').bind(r.family_id).first(); confirmed = String(k?.confirmed || ''); failed = JSON.parse(k?.failed || '[]'); } catch {} }
    const had = cands.length;
    cands = cands.filter(n => !opt.has(n));
    if (!cands.length) {
      await env.DB.prepare(`UPDATE wa_outbox SET status=?,error=?,locked_until=0,updated_at=? WHERE id=? AND status IN ('pending','retry')`).bind(had ? 'optout' : 'no_number', had ? 'الأسرة أوقفت الإشعارات بإرسال «إيقاف»' : 'لا يوجد رقم جوال صالح للأسرة', t, r.id).run();
      continue;
    }
    // الرقم المؤكد أولاً، والأرقام التي ثبت أنها بلا واتساب آخراً: أقل استعلامات ممكنة لدى واتساب
    cands.sort((x, y) => (y === confirmed) - (x === confirmed) || failed.includes(x) - failed.includes(y));
    const knownC = cands.filter(n => known.has(n));
    const isNew = !knownC.length;
    if (isNew) {
      if (nc.why || newTaken) {
        const note = { restricted: 'بالانتظار: واتساب يقيّد رقم المخيم مؤقتاً من بدء محادثات جديدة، وتُرسل تلقائياً بعد رفع التقييد',
          night: 'بالانتظار: لا تُبدأ محادثات جديدة ليلاً؛ تُرسل صباحاً', cap: 'بالانتظار: اكتمل حد المحادثات الجديدة لليوم؛ تُرسل غداً',
          gap: 'بالانتظار: المحادثات الجديدة تُرسل بتباعد طبيعي' }[nc.why || 'gap'];
        await env.DB.prepare(`UPDATE wa_outbox SET error=? WHERE id=? AND error<>?`).bind(note, r.id, note).run();
        continue;
      }
    } else cands = knownC;
    const lock = await env.DB.prepare(`UPDATE wa_outbox SET status='sending',locked_until=?,attempts=attempts+1,error='',updated_at=? WHERE id=? AND status IN ('pending','retry')`).bind(t + 5 * 60e3, t, r.id).run();
    if (!lock.meta?.changes) continue;
    // تحديث الأرقام لحظة الإرسال: قد تكون الأسرة سجّلت رقماً جديداً
    if (r.family_id && Number(r.attempts) > 0) {
      try {
        const fresh = (await D.candidates(env, r.family_id)).map(c => c.number).filter(n => !opt.has(n));
        if (fresh.length) { const f = isNew ? fresh : fresh.filter(n => known.has(n)); if (f.length) cands = f.sort((x, y) => (y === confirmed) - (x === confirmed) || failed.includes(x) - failed.includes(y)); }
      } catch {}
    }
    if (isNew) {
      newTaken = true;
      nc.st.count += 1; nc.st.next = t + rnd(...NEW_GAP);
      await D.setMeta(env, 'wa_newchat', JSON.stringify(nc.st));
    }
    let media = null; try { media = r.media_json ? JSON.parse(r.media_json) : null; } catch {}
    items.push({ id: r.id, kind: r.kind, familyName: r.family_name, candidates: cands, text: noLinks(r.text), media, newChat: isNew });
  }
  return j({ ok: true, items });
}
async function report(request, env) {
  await waSchema(env);
  let b; try { b = await request.json(); } catch { return j({ ok: false, error: 'bad json' }, 400); }
  const id = String(b.id || '').slice(0, 80);
  const row = await env.DB.prepare(`SELECT id,family_id,attempts,status FROM wa_outbox WHERE id=?`).bind(id).first();
  if (!row) return j({ ok: false, error: 'not found' }, 404);
  const t = t0();
  const missing = (Array.isArray(b.notOnWhatsapp) ? b.notOnWhatsapp : []).map(n => String(n).replace(/\D/g, '')).filter(Boolean);
  // تعلّم الأرقام: نفس جدول كاشف التوزيعات، فيستفيد الطرفان
  if (row.family_id && (b.ok || missing.length)) {
    try {
      await D.kashfSchema(env);
      const k = await env.DB.prepare('SELECT confirmed,failed FROM kashf_whatsapp WHERE family_id=?').bind(row.family_id).first();
      let failed = []; try { failed = JSON.parse(k?.failed || '[]'); } catch {}
      let confirmed = k?.confirmed || '';
      for (const n of missing) { if (!failed.includes(n)) failed.push(n); if (confirmed === n) confirmed = ''; }
      if (b.ok && b.sentTo) { confirmed = String(b.sentTo).replace(/\D/g, ''); failed = failed.filter(n => n !== confirmed); }
      await env.DB.prepare(`INSERT INTO kashf_whatsapp(family_id,confirmed,failed,updated_by,updated_at) VALUES(?,?,?,?,?)
        ON CONFLICT(family_id) DO UPDATE SET confirmed=excluded.confirmed,failed=excluded.failed,updated_by=excluded.updated_by,updated_at=excluded.updated_at`)
        .bind(row.family_id, confirmed, JSON.stringify(failed), 'wa-bot', t).run();
    } catch (e) { console.log('wa learn failed', String(e?.message || e)); }
  }
  if (b.ok) {
    await env.DB.prepare(`UPDATE wa_outbox SET status='sent',ack=0,ack_error='',sent_to=?,sent_at=?,wa_message_id=?,error=?,locked_until=0,updated_at=? WHERE id=?`)
      .bind(String(b.sentTo || '').replace(/\D/g, ''), t, String(b.messageId || '').slice(0, 120), b.imgError ? 'أُرسلت دون صورة: ' + String(b.imgError).slice(0, 400) : '', t, id).run();
  } else if (b.noWhatsapp) {
    await env.DB.prepare(`UPDATE wa_outbox SET status='no_whatsapp',error=?,locked_until=0,updated_at=? WHERE id=?`).bind('لا يوجد حساب واتساب على أرقام الأسرة', t, id).run();
  } else {
    const n = Number(row.attempts || 1);
    const final = n >= MAX_ATTEMPTS;
    await env.DB.prepare(`UPDATE wa_outbox SET status=?,next_at=?,error=?,locked_until=0,updated_at=? WHERE id=?`)
      .bind(final ? 'failed' : 'retry', t + BACKOFF[Math.min(n - 1, BACKOFF.length - 1)], String(b.error || 'تعذر الإرسال').slice(0, 300), t, id).run();
  }
  return j({ ok: true });
}

const ACK_ERRORS = {
  '463': 'رفض واتساب الرسالة: رقم المخيم مقيّد مؤقتاً من بدء محادثات جديدة مع من لم يراسله من قبل (حماية واتساب من الرسائل الجماعية)',
  '479': 'رفض خادم واتساب الرسالة (479): غالباً جلسة قديمة مع أجهزة المستلم'
};
async function ack(request, env) {
  await waSchema(env);
  let b; try { b = await request.json(); } catch { return j({ ok: false, error: 'bad json' }, 400); }
  const t = t0(), list = (Array.isArray(b.acks) ? b.acks : []).slice(0, 200), st = [];
  let restricted = false;
  for (const a of list) {
    const id = String(a.id || '').slice(0, 120), status = Number(a.status), code = String(a.error || '').slice(0, 40);
    if (!id || !Number.isFinite(status)) continue;
    if (status === 0) {
      if (code === '463') restricted = true;
      const msg = ACK_ERRORS[code] || ('رفض واتساب الرسالة' + (code ? ' (رمز ' + code + ')' : ''));
      st.push(env.DB.prepare(`UPDATE wa_outbox SET status='failed',ack=-1,ack_at=?,ack_error=?,error=?,updated_at=? WHERE wa_message_id=?`).bind(t, code, msg, t, id));
    } else if (status >= 2) {
      st.push(env.DB.prepare(`UPDATE wa_outbox SET ack=?,ack_at=? WHERE wa_message_id=? AND ack>=0 AND ack<?`).bind(Math.min(status, 4), t, id, Math.min(status, 4)));
    }
  }
  for (let i = 0; i < st.length; i += 50) await env.DB.batch(st.slice(i, i + 50));
  if (restricted && !(Number(await D.getMeta(env, 'wa_restricted_until')) > t)) await D.setMeta(env, 'wa_restricted_until', String(t + 24 * 3600e3));
  return j({ ok: true, restricted });
}

// يستدعيها البوت السحابي (Durable Object) مباشرة داخل الخادم بلا رمز ربط
export async function waBotCall(env, path, body) {
  const h = { '/wa-bot/heartbeat': heartbeat, '/wa-bot/claim': claim, '/wa-bot/report': report, '/wa-bot/inbound': inbound, '/wa-bot/ack': ack }[path];
  if (!h) throw new Error('unknown bot call ' + path);
  await D.ensureSchema(env); await waSchema(env);
  const res = await h(new Request('https://internal' + path, { method: 'POST', body: JSON.stringify(body || {}) }), env);
  return res.json();
}

/* الرسائل الواردة: رد آلي ذكي وآمن
   - لا يكشف أي بيانات إلا لصاحب الرقم نفسه (رقم الواتساب المسجل في الطلب أو أرقام الأسرة).
   - قائمة مرقمة بسيطة + فهم كلمات شائعة (السلام عليكم، شكراً، طلبي، رابط، تحديث بيانات…).
   - حد أقصى للردود لكل رقم في الساعة، ولا تتكرر القائمة نفسها خلال دقائق، حتى لا يتحول البوت إلى إزعاج. */
const norm = s => String(s || '').normalize('NFKC').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[إأآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[\u064B-\u0652\u0640]/g, '').replace(/[!؟?.،,]+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
const WA_MAX_REPLIES_PER_HOUR = 8;
const WA_MENU_GAP = 10 * 60e3;
const WA_UNKNOWN_GAP = 12 * 3600e3;
function waIntent(n) {
  if (/^(ايقاف|توقف|stop|الغاء الاشتراك|الغاء الاشعارات)$/.test(n)) return 'optout';
  if (/^(تفعيل|start|تفعيل الاشعارات)$/.test(n)) return 'optin';
  const ticket = (n.match(/(?:^|\D)(\d{6})(?:\D|$)/) || [])[1];
  if (ticket) return 'ticket:' + ticket;
  if (/^(1|١)$/.test(n) || /(طلباتي|طلبي|حاله طلب|حاله الطلب|وين طلبي|شو صار بطلبي|متابعه طلب|شكوتي)/.test(n)) return 'mine';
  if (/^(2|٢)$/.test(n) || /(رابط|البوابه|بوابه|الموقع|تقديم طلب|طلب جديد|شكوي|تحديث بيانات|تعديل بيانات|تسجيل)/.test(n)) return 'portal';
  if (/^(3|٣)$/.test(n)) return 'optinfo';
  if (/^(0|٠|قائمه|القائمه|مساعده|help|menu|خيارات|بدايه)$/.test(n)) return 'menu';
  if (/^(السلام عليكم|سلام عليكم|السلام|مرحبا|مرحبه|اهلا|هلا|صباح الخير|مساء الخير|hi|hello)( .*)?$/.test(n)) return 'greet';
  if (/^(شكرا|مشكور|مشكورين|يعطيكم العافيه|الله يعطيكم العافيه|جزاكم الله خير|thanks|thank you)( .*)?$/.test(n)) return 'thanks';
  if (/(شو استلمنا|شو استلمت|ايش استلمت|مساعداتي|سجل المساعدات)/.test(n)) return 'aid';
  if (/(مساهمتي|مساهماتي|كم دفعت|شو دفعت|كم باقي علي)/.test(n)) return 'fund';
  if (/^(الاعلانات|اعلانات|اخبار المخيم)$/.test(n)) return 'news';
  return 'unknown';
}
const waMenu = (portal) => `أهلاً بكم في خدمة الإشعارات الآلية لإدارة مخيم أبو عريبان 🌿\n\nأرسلوا رقم الخدمة المطلوبة:\n*1* — متابعة حالة طلباتي\n*2* — تقديم طلب أو تحديث بيانات الأسرة\n*3* — إيقاف الإشعارات\n\nأو أرسلوا رقم الطلب المكوّن من 6 أرقام لمعرفة حالته مباشرة.\n\nهذا الرقم مخصص للإشعارات، ولا تتم متابعة المحادثات منه بشكل مباشر.`;
async function waOwnTickets(env, number) {
  const local = D.localMobile(number); if (!local) return [];
  const rows = (await env.DB.prepare(`SELECT ticket_no,subject,status,staff_reply,phone,updated_at FROM support_requests WHERE phone LIKE ? ORDER BY updated_at DESC LIMIT 20`).bind('%' + local.slice(-8)).all().catch(() => ({ results: [] }))).results || [];
  return rows.filter(r => D.localMobile(r.phone) === local).slice(0, 3);
}
const WA_KIND_LABEL = { audio: 'رسالة صوتية', image: 'صورة', video: 'فيديو', document: 'ملف', sticker: 'ملصق', location: 'موقع', contact: 'جهة اتصال' };
const WA_MEDIA_KEEP = 30 * 86400000;
const WA_LATE = 30 * 60e3;       // رسالة وصلت أثناء انقطاع البوت: تُسجّل للمتابعة ولا يُرد عليها آلياً متأخراً
const WA_AI_DAILY = 200;         // حد يومي حتى لا تُستهلك الحصة المجانية المشتركة مع مساعد البوابة
const WA_REPEAT_GAP = 30 * 60e3;
const waClip = (s, n) => { s = String(s || '').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };

// الأسرة صاحبة الرقم: فقط إذا كان الرقم هو واتساب المؤكد لأسرة واحدة بالضبط، وما زال مسجلاً في بياناتها
async function waOwnFamily(env, number) {
  const local = D.localMobile(number); if (!local) return '';
  await D.kashfSchema(env);
  const rows = (await env.DB.prepare('SELECT family_id FROM kashf_whatsapp WHERE confirmed IN (?,?) LIMIT 2').bind('970' + local, '972' + local).all()).results || [];
  if (rows.length !== 1) return '';
  const id = String(rows[0].family_id);
  return (await D.candidates(env, id)).some(c => D.localMobile(c.number) === local) ? id : '';
}
const waNoFamily = portal => `لحماية خصوصية الأسر، تُعرض هذه البيانات فقط للرقم المؤكد لأسرة واحدة في سجلات المخيم، ولم نتمكن من مطابقة رقمكم.\nيمكنكم الاطلاع عليها من بوابة الأهالي:\n${portal}`;
async function waAidReply(env, number, portal) {
  const id = await waOwnFamily(env, number); if (!id) return waNoFamily(portal);
  const items = await D.familyAid(env, id);
  if (!items.length) return 'لا توجد مساعدات مستلمة مسجلة لأسرتكم في سجلات المخيم حتى الآن.';
  return `آخر المساعدات المسجلة لأسرتكم (الإجمالي ${items.length}):\n\n` + items.slice(0, 5).map(x =>
    `• *${waClip(x.type, 80)}*${x.quantity != null && x.quantity !== '' ? ` — ${x.quantity}${x.unit ? ' ' + x.unit : ''}` : ''}${x.date ? `\n   ${dayLabel(x.date)}` : ''}`).join('\n') + `\n\nالسجل الكامل في بوابة الأهالي:\n${portal}`;
}
async function waFundReply(env, number, portal) {
  const id = await waOwnFamily(env, number); if (!id) return waNoFamily(portal);
  const f = await D.familyFund(env, id);
  const lines = [`مساهمة أسرتكم عن شهر ${monthLabel(f.month)}:`, `▪️ المدفوع: *${shekel(f.paid)}*`];
  if (f.required != null) lines.push(f.paid >= f.required ? '▪️ المساهمة مكتملة، شكراً لكم.' : `▪️ المتبقي: *${shekel(f.required - f.paid)}*`);
  if (f.last) lines.push(`▪️ آخر دفعة: ${shekel(f.last.amount)} عن ${monthLabel(f.last.month)}، وصل رقم ${f.last.id}`);
  return lines.join('\n');
}
async function waNewsReply(env) {
  const items = (await D.announcements(env)).slice(0, 3);
  if (!items.length) return 'لا توجد إعلانات منشورة حالياً. أي إعلان أو موعد جديد تنشره الإدارة في بوابة الأهالي.';
  return 'آخر الإعلانات المنشورة من إدارة المخيم:\n\n' + items.map(a => `• *${waClip(a.title, 120)}* (${dayLabel(a.publishedAt)})\n${waClip(a.body, 350)}`).join('\n\n');
}

async function inbound(request, env) {
  await waSchema(env);
  let b; try { b = await request.json(); } catch { return j({ ok: false, error: 'bad json' }, 400); }
  const number = String(b.from || '').replace(/\D/g, '').slice(0, 20), name = String(b.name || '').slice(0, 80);
  const kind = Object.hasOwn(WA_KIND_LABEL, String(b.kind)) ? String(b.kind) : 'text';
  let text = String(b.text || '').slice(0, 2000).trim();
  if (!number || (kind === 'text' && !text)) return j({ ok: true, reply: '' });
  const s = await settings(env), t = t0(), portal = s.portalUrl || DEFAULT_PORTAL;
  // التسجيل أولاً: مهما حدث بعده تبقى الرسالة ظاهرة للإدارة، والمكررة لا تُعالج مرتين
  const ins = await env.DB.prepare(`INSERT OR IGNORE INTO wa_inbound(number,name,text,reply,created_at,kind,msg_id) VALUES(?,?,?,'',?,?,?)`)
    .bind(number, name, text, t, kind, String(b.msgId || '').slice(0, 120)).run();
  if (!ins.meta?.changes) return j({ ok: true, reply: '', duplicate: true });
  const id = Number(ins.meta.last_row_id);
  const media = b.media && typeof b.media.data === 'string' && b.media.data.length <= 1.8e6 && /^(image\/(jpeg|png|webp)|audio\/[\w.+-]+)$/.test(b.media.mime) ? b.media : null;
  if (media) {
    try {
      await env.DB.batch([
        env.DB.prepare('INSERT OR REPLACE INTO wa_media(inbound_id,mime,data,created_at) VALUES(?,?,?,?)').bind(id, media.mime, media.data, t),
        env.DB.prepare('DELETE FROM wa_media WHERE created_at<?').bind(t - WA_MEDIA_KEEP)
      ]);
    } catch (e) { console.log('wa media save failed', String(e?.message || e)); }
  }
  let out = { reply: '', ai: '', human: kind === 'text' ? 0 : 1, text };
  try { out = await waAnswer(env, { s, t, number, text, kind, media, portal, late: Number(b.sentAt) > 0 && t - Number(b.sentAt) > WA_LATE }); }
  catch (e) { out.human = 1; console.log('wa answer failed', String(e?.message || e)); }
  await env.DB.prepare('UPDATE wa_inbound SET text=?,reply=?,ai=?,needs_human=? WHERE id=?').bind(out.text, out.reply, out.ai, out.human, id).run();
  return j({ ok: true, reply: out.reply });
}

async function waAnswer(env, { s, t, number, text, kind, media, portal, late }) {
  const out = { reply: '', ai: '', human: 0, text };
  // الإيقاف والتفعيل: بكلمة مكتوبة صريحة فقط، ويعملان دائماً
  const typed = kind === 'text' ? waIntent(norm(text)) : '';
  if (typed === 'optout') {
    await env.DB.prepare(`INSERT OR IGNORE INTO wa_optout(number,created_at) VALUES(?,?)`).bind(number, t).run();
    out.reply = 'تم إيقاف رسائل الإشعارات الآلية لهذا الرقم. لإعادة تفعيلها أرسلوا كلمة «تفعيل».';
    return out;
  }
  if (typed === 'optin') {
    await env.DB.prepare(`DELETE FROM wa_optout WHERE number=?`).bind(number).run();
    out.reply = 'تم تفعيل رسائل الإشعارات من إدارة مخيم أبو عريبان لهذا الرقم.';
    return out;
  }
  if (late || !s.autoReply) { out.human = 1; return out; }
  // حد الردود لكل رقم: يمنع الحلقات والإزعاج ويحمي رقم المخيم من تقييد واتساب
  const recent = await env.DB.prepare(`SELECT COUNT(*) AS c FROM wa_inbound WHERE number=? AND reply<>'' AND created_at>?`).bind(number, t - 3600e3).first();
  if (Number(recent?.c || 0) >= WA_MAX_REPLIES_PER_HOUR) { out.human = 1; return out; }
  const lastRow = await env.DB.prepare(`SELECT reply,created_at FROM wa_inbound WHERE number=? AND reply<>'' ORDER BY created_at DESC,id DESC LIMIT 1`).bind(number).first();
  const since = lastRow ? t - Number(lastRow.created_at) : Infinity, lastReply = lastRow ? String(lastRow.reply || '') : '';

  let aiOn = s.aiReply && !!env.AI;
  const needsAi = kind === 'audio' || (text && ['unknown', ''].includes(kind === 'text' ? typed : waIntent(norm(text))));
  if (aiOn && needsAi) {
    const used = await env.DB.prepare(`SELECT COUNT(*) AS c FROM wa_inbound WHERE ai<>'' AND created_at>=?`).bind(gazaDayStart(t)).first();
    if (Number(used?.c || 0) >= WA_AI_DAILY) aiOn = false;
  }
  let heard = '';
  if (kind === 'audio') {
    if (aiOn && media) {
      try { heard = await aiTranscribe(env, media.data); } catch (e) { console.log('wa stt failed', String(e?.message || e)); }
      out.ai = heard ? 'heard' : 'error';
    }
    if (!heard) {
      out.human = 1;
      const msg = 'وصلت رسالتكم الصوتية وهي ظاهرة لدى الإدارة للمراجعة. لخدمة آلية أسرع اكتبوا طلبكم نصاً أو أرسلوا «قائمة».';
      if (!(lastReply === msg && since < WA_REPEAT_GAP)) out.reply = msg;
      return out;
    }
    out.text = text = heard;
  }
  let intent = text ? waIntent(norm(text)) : 'unknown';
  if (heard && (intent === 'optout' || intent === 'optin')) intent = 'optinfo';
  if (intent === 'unknown' && text && aiOn && !['document', 'location', 'contact'].includes(kind)) {
    try { intent = await aiIntent(env, text); out.ai = intent; } catch (e) { out.ai = 'error'; console.log('wa ai failed', String(e?.message || e)); }
  }
  let reply = '';
  if (intent.startsWith('ticket:')) {
    const ticket = intent.slice(7);
    const row = await env.DB.prepare(`SELECT ticket_no,subject,status,staff_reply,phone,family_id,updated_at FROM support_requests WHERE ticket_no=? LIMIT 1`).bind(ticket).first().catch(() => null);
    const local = D.localMobile(number);
    let owner = row && local && D.localMobile(row.phone) === local;
    if (row && !owner && local) { try { owner = (await D.candidates(env, row.family_id)).some(c => D.localMobile(c.number) === local); } catch {} }
    reply = owner
      ? `طلبكم رقم *${row.ticket_no}*${row.subject ? ` («${row.subject}»)` : ''}\nالحالة: *${row.status}*\nآخر تحديث: ${arDateTime.format(new Date(Number(row.updated_at)))}${row.staff_reply ? `\n\n*رد الإدارة:*\n${row.staff_reply}` : '\n\nلم يصدر رد بعد، وسنبلغكم هنا فور الرد.'}`
      : 'لم نجد طلباً بهذا الرقم مرتبطاً برقم الواتساب الذي تراسلوننا منه. تأكدوا من رقم الطلب، أو تابعوه من بوابة أهالي مخيم أبو عريبان.';
  } else if (intent === 'mine') {
    const rows = await waOwnTickets(env, number);
    reply = rows.length
      ? `طلباتكم الأخيرة المسجلة برقم هذا الواتساب:\n\n${rows.map(r => `• رقم *${r.ticket_no}*${r.subject ? ` — ${r.subject}` : ''}\n   الحالة: *${r.status}* · ${arDateTime.format(new Date(Number(r.updated_at)))}`).join('\n\n')}\n\nلتفاصيل أي طلب أرسلوا رقمه المكوّن من 6 أرقام.`
      : `لا توجد طلبات مسجلة برقم هذا الواتساب.\nإذا قدّمتم الطلب برقم جوال آخر، أرسلوا رقم الطلب المكوّن من 6 أرقام، أو تابعوه من بوابة الأهالي:\n${portal}`;
  } else if (intent === 'aid') reply = await waAidReply(env, number, portal);
  else if (intent === 'fund') reply = await waFundReply(env, number, portal);
  else if (intent === 'news') reply = await waNewsReply(env);
  else if (intent === 'portal') {
    reply = `لتقديم طلب جديد أو شكوى أو تحديث بيانات الأسرة، ادخلوا إلى بوابة أهالي مخيم أبو عريبان:\n${portal}\n\nبعد تقديم الطلب يصلكم رقمه هنا، وتصلكم الردود على هذا الرقم.`;
  } else if (intent === 'complaint') {
    out.human = 1;
    reply = `وصلت رسالتكم وهي ظاهرة لدى الإدارة للمراجعة.\nولتسجيلها رسمياً برقم متابعة، قدّموها من بوابة الأهالي:\n${portal}`;
  } else if (intent === 'urgent') {
    out.human = 1;
    reply = 'هذا رد آلي، والرسائل هنا لا تُتابع لحظة بلحظة. في حالة الخطر اتصلوا فوراً بالإسعاف أو الدفاع المدني أو توجهوا مباشرة إلى إدارة المخيم. رسالتكم ظاهرة لدى الإدارة.';
  } else if (intent === 'optinfo') {
    reply = 'لإيقاف رسائل الإشعارات الآلية أرسلوا كلمة «إيقاف».\nولإعادة تفعيلها لاحقاً أرسلوا كلمة «تفعيل».';
  } else if (intent === 'menu' || intent === 'greet') {
    const menu = waMenu(portal);
    if (!(lastReply.endsWith(menu) && since < WA_MENU_GAP)) reply = intent === 'greet' && /سلام/.test(norm(text)) ? 'وعليكم السلام ورحمة الله وبركاته.\n\n' + menu : menu;
  } else if (intent === 'thanks') {
    if (!lastReply.startsWith('العفو') || since >= WA_MENU_GAP) reply = 'العفو، نتمنى لكم دوام الخير. إذا احتجتم أي خدمة أرسلوا «قائمة».';
  } else if (kind !== 'text' && kind !== 'audio') {
    if (kind !== 'sticker') {
      out.human = 1;
      reply = 'وصلت رسالتكم وهي ظاهرة لدى الإدارة للمراجعة. إذا كانت مرفقاً لطلب رسمي، قدّموه من بوابة الأهالي ليصلكم رقم متابعة:\n' + portal;
    }
  } else {
    out.human = 1;
    if (since > WA_UNKNOWN_GAP) reply = waMenu(portal);
    else if (out.ai === 'other') reply = 'وصلت رسالتكم وهي ظاهرة لدى الإدارة للمراجعة. للخدمات الآلية أرسلوا «قائمة».';
  }
  const heardNote = heard ? `🎤 فهمنا من رسالتكم: «${waClip(heard, 120)}»\n\n` : '';
  if (reply && heardNote) reply = heardNote + reply;
  // لا يتكرر الرد العام نفسه خلال فترة قصيرة (عدا الاستعلام المقصود عن بيانات)
  if (['complaint', 'other', 'unknown'].includes(intent) && reply === lastReply && since < WA_REPEAT_GAP) reply = '';
  out.reply = reply;
  return out;
}

/* ---------- واجهة الإدارة ---------- */
async function admin(request, env) { const a = await D.requirePrimaryDevice(request, env); return a.ok ? a : null; }
async function adminStatus(request, env) {
  await waSchema(env);
  const url = new URL(request.url), filter = String(url.searchParams.get('status') || '').slice(0, 20);
  const s = await settings(env, true), st = await botState(env), t = t0();
  const counts = Object.fromEntries(((await env.DB.prepare(`SELECT status,COUNT(*) AS n FROM wa_outbox GROUP BY status`).all()).results || []).map(r => [r.status, Number(r.n)]));
  const today = await env.DB.prepare(`SELECT COUNT(*) AS n FROM wa_outbox WHERE status='sent' AND sent_at>=?`).bind(gazaDayStart(t)).first();
  const where = filter === 'open' ? `WHERE status IN ('pending','retry','sending')` : filter === 'problem' ? `WHERE status IN ('failed','no_number','no_whatsapp','expired','optout')` : filter ? `WHERE status=?` : '';
  const stmt = env.DB.prepare(`SELECT id,kind,family_id,family_name,status,attempts,sent_to,sent_at,error,text,media_json<>'' AS has_media,next_at,created_at,updated_at,ack FROM wa_outbox ${where} ORDER BY created_at DESC LIMIT 200`);
  const rows = (await (where.includes('?') ? stmt.bind(filter) : stmt).all()).results || [];
  const inboundRows = (await env.DB.prepare(`SELECT id,number,name,text,reply,kind,ai,needs_human,created_at,EXISTS(SELECT 1 FROM wa_media WHERE inbound_id=wa_inbound.id) AS has_media FROM wa_inbound ORDER BY created_at DESC,id DESC LIMIT 100`).all()).results || [];
  const optouts = await env.DB.prepare(`SELECT COUNT(*) AS n FROM wa_optout`).first();
  const online = st.at && t - Number(st.at) < 90000;
  let newChats = {}; try { newChats = JSON.parse(await D.getMeta(env, 'wa_newchat') || '{}'); if (newChats.day !== gazaDayStart(t)) newChats = { count: 0 }; } catch {}
  return j({ ok: true, kinds: KINDS, settings: s, cloud: !!env.WA_LIVE, tokenSet: !!(await D.getMeta(env, 'wa_token_hash')) || !!env.WA_BOT_TOKEN,
    bot: { ...st, online, qr: online && st.state === 'qr' ? st.qr : '' }, counts, newChats, sentToday: Number(today?.n || 0), optouts: Number(optouts?.n || 0),
    items: rows.map(r => ({ id: r.id, kind: r.kind, familyId: r.family_id, familyName: r.family_name, status: r.status, attempts: Number(r.attempts), sentTo: r.sent_to, sentAt: r.sent_at ? Number(r.sent_at) : null, error: r.error, text: r.text, hasMedia: !!r.has_media, ack: Number(r.ack || 0), nextAt: Number(r.next_at), createdAt: Number(r.created_at), updatedAt: Number(r.updated_at) })),
    inbound: inboundRows.map(r => ({ id: Number(r.id), kind: r.kind, ai: r.ai, needsHuman: !!r.needs_human, hasMedia: !!r.has_media, number: r.number, name: r.name, text: r.text, reply: r.reply, createdAt: Number(r.created_at) })) });
}
async function adminAction(request, env, auth) {
  await waSchema(env);
  let b; try { b = await request.json(); } catch { return j({ ok: false, error: 'البيانات غير صالحة' }, 400); }
  const t = t0(), act = String(b.action || '');
  if (act === 'settings') {
    if (b.kinds && typeof b.kinds === 'object') await D.setMeta(env, 'wa_kinds', JSON.stringify(Object.fromEntries(Object.keys(KINDS).map(k => [k, b.kinds[k] === true]))));
    if (typeof b.paused === 'boolean') await D.setMeta(env, 'wa_paused', b.paused ? '1' : '0');
    if (typeof b.aiReply === 'boolean') await D.setMeta(env, 'wa_ai_reply', b.aiReply ? '1' : '0');
    if (typeof b.autoReply === 'boolean') await D.setMeta(env, 'wa_auto_reply', b.autoReply ? '1' : '0');
    if (b.newChatCap != null) { const c = Number(b.newChatCap); if (!Number.isInteger(c) || c < 1 || c > 200) return j({ ok: false, error: 'حد المحادثات الجديدة بين 1 و200 يومياً' }, 400); await D.setMeta(env, 'wa_newchat_cap', String(c)); }
    if (b.dailyCap != null) { const c = Number(b.dailyCap); if (!Number.isInteger(c) || c < 10 || c > 2000) return j({ ok: false, error: 'الحد اليومي بين 10 و2000 رسالة' }, 400); await D.setMeta(env, 'wa_daily_cap', String(c)); }
    if (b.portalUrl != null) { const u = String(b.portalUrl).trim(); if (!/^https:\/\/[^\s]{4,200}$/.test(u)) return j({ ok: false, error: 'رابط البوابة يجب أن يبدأ بـ https://' }, 400); await D.setMeta(env, 'wa_portal_url', u); }
    settingsCache = null;
    return j({ ok: true, settings: await settings(env, true) });
  }
  if (act === 'cloudConnect' || act === 'cloudLogout') {
    if (!env.WA_LIVE) return j({ ok: false, error: 'البوت السحابي غير مفعّل على هذا الخادم' }, 501);
    const stub = env.WA_LIVE.get(env.WA_LIVE.idFromName('main'));
    const r = await stub.fetch('https://wa-live/' + (act === 'cloudConnect' ? 'connect' : 'logout'), { method: 'POST' });
    const out = await r.json().catch(() => ({}));
    return j({ ok: r.ok, ...out }, r.ok ? 200 : 500);
  }
  if (act === 'inboundDone') {
    await env.DB.prepare('UPDATE wa_inbound SET needs_human=0 WHERE id=?').bind(Number(b.id) || 0).run();
    return j({ ok: true });
  }
  if (act === 'token') {
    const bytes = crypto.getRandomValues(new Uint8Array(24));
    const token = 'moodwa_' + [...bytes].map(x => x.toString(16).padStart(2, '0')).join('');
    await D.setMeta(env, 'wa_token_hash', await sha(token));
    return j({ ok: true, token });
  }
  if (act === 'retry' || act === 'cancel') {
    const id = String(b.id || '').slice(0, 80);
    const r = act === 'retry'
      ? await env.DB.prepare(`UPDATE wa_outbox SET status='pending',attempts=0,next_at=?,error='',created_at=CASE WHEN created_at<? THEN ? ELSE created_at END,updated_at=? WHERE id=? AND status IN ('failed','no_number','no_whatsapp','expired','retry','cancelled','optout')`).bind(t, t - EXPIRE_MS + 3600e3, t, t, id).run()
      : await env.DB.prepare(`UPDATE wa_outbox SET status='cancelled',error='أُلغيت من الإدارة',updated_at=? WHERE id=? AND status IN ('pending','retry','no_number')`).bind(t, id).run();
    if (!r.meta?.changes) return j({ ok: false, error: 'لا يمكن تنفيذ الإجراء على هذه الرسالة في حالتها الحالية' }, 409);
    if (act === 'retry') await waKick(env, true);
    return j({ ok: true });
  }
  if (act === 'retryAll') {
    const r = await env.DB.prepare(`UPDATE wa_outbox SET status='pending',attempts=0,next_at=?,error='',updated_at=? WHERE status IN ('failed','expired') AND created_at>?`).bind(t, t, t - 7 * 86400000).run();
    if (r.meta?.changes) await waKick(env, true);
    return j({ ok: true, count: r.meta?.changes || 0 });
  }
  if (act === 'test') {
    const local = D.localMobile(b.number);
    if (!local) return j({ ok: false, error: 'أدخل رقم جوال صحيحاً مثل 0599123456' }, 400);
    const text = String(b.text || '').trim() || 'رسالة تجريبية من نظام الإشعارات الآلي لإدارة مخيم أبو عريبان ✅';
    const cands = /^5[69]/.test(local) ? ['970' + local, '972' + local] : ['972' + local];
    await env.DB.prepare(`INSERT INTO wa_outbox(id,dedupe_key,kind,candidates_json,text,status,next_at,created_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)`)
      .bind(crypto.randomUUID(), 'test:' + crypto.randomUUID(), 'test', JSON.stringify(cands), text.slice(0, 2000), 'pending', t, String(auth.username || 'admin'), t, t).run();
    await waKick(env, true);
    return j({ ok: true });
  }
  return j({ ok: false, error: 'إجراء غير معروف' }, 400);
}

/* ---------- الموجّه ---------- */
export async function waRoute(request, env, url) {
  const p = url.pathname;
  if (!p.startsWith('/wa-bot/') && !p.startsWith('/wa/admin')) return null;
  if (p.startsWith('/wa-bot/')) {
    if (request.method !== 'POST') return j({ ok: false, error: 'method' }, 405);
    await D.ensureSchema(env); await waSchema(env);
    if (!(await botAuth(request, env))) return j({ ok: false, error: 'رمز ربط البوت غير صحيح. أنشئ رمزاً جديداً من صفحة واتساب الآلي في MOOD.', code: 'BOT_AUTH' }, 401);
    if (p === '/wa-bot/heartbeat') return heartbeat(request, env);
    if (p === '/wa-bot/claim') return claim(request, env);
    if (p === '/wa-bot/report') return report(request, env);
    if (p === '/wa-bot/inbound') return inbound(request, env);
    if (p === '/wa-bot/ack') return ack(request, env);
    return j({ ok: false, error: 'not found' }, 404);
  }
  const auth = await D.requirePrimaryDevice(request, env);
  if (!auth.ok) return j({ ok: false, error: auth.error, code: auth.code || 'AUTH' }, auth.code === 'READ_ONLY' ? 403 : 401);
  if (p === '/wa/admin/status' && request.method === 'GET') return adminStatus(request, env);
  if (p === '/wa/admin/media' && request.method === 'GET') {
    await D.ensureSchema(env); await waSchema(env);
    const m = await env.DB.prepare('SELECT mime,data FROM wa_media WHERE inbound_id=?').bind(Number(url.searchParams.get('id')) || 0).first();
    return m ? j({ ok: true, mime: m.mime, data: m.data }) : j({ ok: false, error: 'الملف غير متوفر (تُحذف الملفات بعد 30 يوماً)' }, 404);
  }
  if (p === '/wa/admin/action' && request.method === 'POST') return adminAction(request, env, auth);
  return j({ ok: false, error: 'not found' }, 404);
}
