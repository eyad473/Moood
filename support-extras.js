/*
 * Residents' portal additions (all additive; no existing table or record is changed):
 * - Conversations on a request: the family replies to the administration and attaches files,
 *   and every administration reply is kept in the thread (support_messages).
 * - Confidential complaints and suggestions: the family's name is shown to the camp
 *   administration only (support_requests.confidential).
 * - The family's signed-in devices: list them and sign out the others (support_sessions).
 * - Web Push notifications to the family's phones on a reply, a status change or a new
 *   announcement (support_push_subs).
 */
import { createVapidKeys, sendPush, isPushEndpoint } from './web-push.js';

let D = null;
export function extrasInit(deps) { D = deps; }

const PUSH_SUBJECT = 'https://abu-oreiban-support.eyad2000515.workers.dev';
const PORTAL_URL = 'https://abu-oreiban-support.eyad2000515.workers.dev/';
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document']);
const CLOSED = ['تم الحل', 'مرفوض'];

function once(key, fn) { return D.once(key, fn); }

export function ensureExtras(env) { return once('supportExtras', () => ensureExtrasRun(env)); }
async function ensureExtrasRun(env) {
  await D.ensureSupportSchema(env);
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS support_messages (
      id TEXT PRIMARY KEY, ticket_no TEXT NOT NULL, author TEXT NOT NULL, body TEXT NOT NULL,
      actor TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL
    )`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_support_messages_ticket ON support_messages(ticket_no,created_at)`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS support_push_subs (
      endpoint TEXT PRIMARY KEY, family_id TEXT NOT NULL, token_hash TEXT NOT NULL,
      p256dh TEXT NOT NULL, auth TEXT NOT NULL, created_at INTEGER NOT NULL, last_ok INTEGER
    )`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_support_push_family ON support_push_subs(family_id)`),
  ]);
  const add = async (table, col) => {
    try { await env.DB.prepare(`ALTER TABLE ${table} ADD COLUMN ${col}`).run(); }
    catch (e) { if (!/duplicate column/i.test(String(e?.message || e))) throw e; }
  };
  await add('support_requests', "confidential INTEGER NOT NULL DEFAULT 0");
  await add('support_attachments', "message_id TEXT NOT NULL DEFAULT ''");
  await add('support_sessions', "device TEXT NOT NULL DEFAULT ''");
  await add('support_sessions', "last_seen INTEGER NOT NULL DEFAULT 0");
  await add('support_sessions', "token_hash TEXT NOT NULL DEFAULT ''");
}

export async function tokenHash(token) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(token))));
  return [...d.slice(0, 12)].map(b => b.toString(16).padStart(2, '0')).join('');
}

function sessionToken(request) { return D.cleanString(request.headers.get('X-Support-Session') || '', 200); }

async function requireFamily(request, env) {
  await ensureExtras(env);
  const token = sessionToken(request);
  const session = await D.supportSession(env, token);
  if (!session) return { error: D.json({ ok: false, error: 'انتهت جلسة الدخول. أعد التحقق من الهوية.' }, 401) };
  return { session, token };
}

/** Called on sign-in and on each portal visit: remembers which device the session is on. */
export async function touchSession(env, request, token) {
  try {
    await ensureExtras(env);
    const row = await env.DB.prepare('SELECT last_seen,token_hash FROM support_sessions WHERE token=? LIMIT 1').bind(token).first();
    if (!row) return;
    const t = D.now();
    if (row.token_hash && t - Number(row.last_seen || 0) < 60 * 60 * 1000) return; // at most one write an hour
    await env.DB.prepare('UPDATE support_sessions SET device=?,last_seen=?,token_hash=? WHERE token=?')
      .bind(D.supportDevice(request), t, row.token_hash || await tokenHash(token), token).run();
  } catch (e) { /* never blocks the portal */ }
}

/* ===== Devices ===== */
export async function supportDevices(request, env) {
  const auth = await requireFamily(request, env); if (auth.error) return auth.error;
  await touchSession(env, request, auth.token);
  const r = await env.DB.prepare('SELECT token,device,last_seen,created_at,expires_at FROM support_sessions WHERE family_id=? AND expires_at>? ORDER BY last_seen DESC, created_at DESC LIMIT 20')
    .bind(String(auth.session.family_id), D.now()).all();
  const items = [];
  for (const s of (r.results || [])) {
    items.push({ id: await tokenHash(s.token), device: s.device || 'جهاز غير معروف', lastSeen: Number(s.last_seen || s.created_at), createdAt: Number(s.created_at), current: s.token === auth.token });
  }
  return D.json({ ok: true, items });
}

export async function supportRevokeDevices(request, env) {
  const auth = await requireFamily(request, env); if (auth.error) return auth.error;
  let b; try { b = await request.json(); } catch { return D.json({ ok: false, error: 'البيانات المرسلة غير صالحة' }, 400); }
  const target = D.cleanString(b.id, 40);
  const r = await env.DB.prepare('SELECT token FROM support_sessions WHERE family_id=?').bind(String(auth.session.family_id)).all();
  const remove = [];
  for (const s of (r.results || [])) {
    if (s.token === auth.token) continue;
    if (target === 'others' || await tokenHash(s.token) === target) remove.push(s.token);
  }
  for (const tok of remove) {
    const h = await tokenHash(tok);
    await env.DB.batch([
      env.DB.prepare('DELETE FROM support_sessions WHERE token=?').bind(tok),
      env.DB.prepare('DELETE FROM support_push_subs WHERE token_hash=?').bind(h),
    ]);
  }
  return D.json({ ok: true, removed: remove.length });
}

/** On sign-out: the device stops receiving notifications. */
export async function forgetSessionPush(env, token) {
  try { await ensureExtras(env); await env.DB.prepare('DELETE FROM support_push_subs WHERE token_hash=?').bind(await tokenHash(token)).run(); } catch (e) {}
}

/* ===== Conversation on a request ===== */
function checkAttachments(incoming) {
  if (!Array.isArray(incoming)) return { files: [] };
  if (incoming.length > 3) return { error: 'الحد الأقصى ثلاثة مرفقات' };
  const files = []; let total = 0;
  for (const file of incoming) {
    const name = D.cleanString(file?.name, 180), mime = D.cleanString(file?.type, 100), data = String(file?.data || ''), size = Number(file?.size || 0);
    if (!name || !ALLOWED_TYPES.has(mime) || !Number.isInteger(size) || size < 1 || size > 524288 || !/^[A-Za-z0-9+/]*={0,2}$/.test(data)) return { error: 'أحد المرفقات غير صالح أو يتجاوز 512 كيلوبايت' };
    if (atob(data).length !== size) return { error: 'تعذر التحقق من حجم أحد المرفقات' };
    total += size; if (total > 1572864) return { error: 'إجمالي أحجام المرفقات يتجاوز 1.5 ميجابايت' };
    files.push({ id: crypto.randomUUID(), name, mime, size, data });
  }
  return { files };
}

export async function supportReply(request, env) {
  const auth = await requireFamily(request, env); if (auth.error) return auth.error;
  let b; try { b = await request.json(); } catch { return D.json({ ok: false, error: 'البيانات المرسلة غير صالحة' }, 400); }
  const ticket = D.cleanString(b.ticketNo, 20), body = D.cleanString(b.message, 2000);
  if (body.length < 2) return D.json({ ok: false, error: 'اكتب ردّك أولًا' }, 400);
  const req = await env.DB.prepare('SELECT ticket_no,family_id,status,updated_at FROM support_requests WHERE ticket_no=? LIMIT 1').bind(ticket).first();
  if (!req || String(req.family_id) !== String(auth.session.family_id)) return D.json({ ok: false, error: 'الطلب غير موجود' }, 404);
  if (CLOSED.includes(req.status)) return D.json({ ok: false, error: 'هذا الطلب مغلق. أرسل طلبًا جديدًا إذا احتجت متابعة أخرى.', code: 'CLOSED' }, 409);
  const stats = await env.DB.prepare("SELECT COUNT(*) AS n, MAX(created_at) AS last FROM support_messages WHERE ticket_no=? AND author='family'").bind(ticket).first();
  if (Number(stats?.n || 0) >= 20) return D.json({ ok: false, error: 'وصل هذا الطلب إلى الحد الأقصى من الردود. أرسل طلبًا جديدًا.' }, 429);
  if (stats?.last && D.now() - Number(stats.last) < 15000) return D.json({ ok: false, error: 'انتظر قليلًا قبل إرسال رد آخر.' }, 429);
  const checked = checkAttachments(b.attachments); if (checked.error) return D.json({ ok: false, error: checked.error }, 400);
  const id = crypto.randomUUID(), t = Math.max(D.now(), Number(req.updated_at) + 1);
  // A reply after the administration answered puts the request back under review.
  const status = req.status === 'تم الرد' ? 'قيد المراجعة' : req.status;
  const st = [
    env.DB.prepare('INSERT INTO support_messages(id,ticket_no,author,body,actor,created_at) VALUES(?,?,?,?,?,?)').bind(id, ticket, 'family', body, '', t),
    env.DB.prepare('UPDATE support_requests SET status=?,updated_at=? WHERE ticket_no=?').bind(status, t, ticket),
    env.DB.prepare('INSERT INTO support_events(id,ticket_no,action,from_status,to_status,summary,actor,created_at) VALUES(?,?,?,?,?,?,?,?)')
      .bind(crypto.randomUUID(), ticket, 'family_reply', req.status, status, 'ردّ من الأسرة' + (checked.files.length ? ` مع ${checked.files.length} مرفق` : ''), 'الأسرة', t),
  ];
  for (const f of checked.files) st.push(env.DB.prepare('INSERT INTO support_attachments(id,ticket_no,file_name,content_type,file_size,data_base64,created_at,message_id) VALUES(?,?,?,?,?,?,?,?)').bind(f.id, ticket, f.name, f.mime, f.size, f.data, t, id));
  await env.DB.batch(st);
  return D.json({ ok: true, status, message: { id, author: 'family', body, createdAt: t, attachments: checked.files.map(f => ({ name: f.name, type: f.mime, size: f.size })) } }, 201);
}

/** Keeps every administration reply in the thread (the request keeps only the latest). */
export async function recordStaffReply(env, ticket, body, actor, at) {
  try {
    await ensureExtras(env);
    await env.DB.prepare('INSERT INTO support_messages(id,ticket_no,author,body,actor,created_at) VALUES(?,?,?,?,?,?)')
      .bind(crypto.randomUUID(), ticket, 'staff', D.cleanString(body, 3000), D.cleanString(actor, 120), at || D.now()).run();
  } catch (e) { console.error('support_message_failed', String(e?.message || e)); }
}

/** ticket → [{author, body, createdAt, attachments}] for a set of tickets. */
export async function threadsFor(env, tickets, { forStaff = false } = {}) {
  await ensureExtras(env);
  const out = {};
  for (let i = 0; i < tickets.length; i += 90) {
    const part = tickets.slice(i, i + 90); if (!part.length) continue;
    const q = part.map(() => '?').join(',');
    const m = await env.DB.prepare(`SELECT id,ticket_no,author,body,actor,created_at FROM support_messages WHERE ticket_no IN (${q}) ORDER BY created_at ASC`).bind(...part).all();
    const files = await env.DB.prepare(`SELECT id,ticket_no,file_name,content_type,file_size,message_id FROM support_attachments WHERE ticket_no IN (${q}) AND message_id<>''`).bind(...part).all();
    const byMsg = {};
    for (const f of (files.results || [])) (byMsg[f.message_id] ||= []).push({ id: forStaff ? f.id : undefined, name: f.file_name, type: f.content_type, size: Number(f.file_size) });
    for (const r of (m.results || [])) (out[r.ticket_no] ||= []).push({ id: r.id, author: r.author, body: r.body, actor: forStaff ? r.actor : undefined, createdAt: Number(r.created_at), attachments: byMsg[r.id] || [] });
  }
  return out;
}

/* ===== Web Push ===== */
async function vapidKeys(env) {
  await D.ensureSchema(env);
  const row = await env.DB.prepare("SELECT value FROM sync_meta WHERE key='portal_vapid_keys'").first();
  if (row?.value) { try { return JSON.parse(row.value); } catch {} }
  const keys = await createVapidKeys();
  // INSERT OR IGNORE: if two requests race, both then read the same stored pair.
  await env.DB.prepare("INSERT OR IGNORE INTO sync_meta(key,value) VALUES('portal_vapid_keys',?)").bind(JSON.stringify(keys)).run();
  const again = await env.DB.prepare("SELECT value FROM sync_meta WHERE key='portal_vapid_keys'").first();
  return JSON.parse(again.value);
}

export async function pushKey(request, env) {
  const keys = await vapidKeys(env);
  return D.json({ ok: true, publicKey: keys.publicKey });
}

export async function pushSubscribe(request, env) {
  const auth = await requireFamily(request, env); if (auth.error) return auth.error;
  let b; try { b = await request.json(); } catch { return D.json({ ok: false, error: 'البيانات المرسلة غير صالحة' }, 400); }
  const endpoint = D.cleanString(b?.endpoint, 1000), p256dh = D.cleanString(b?.keys?.p256dh, 200), authKey = D.cleanString(b?.keys?.auth, 100);
  if (!isPushEndpoint(endpoint) || !/^[A-Za-z0-9_-]{80,100}$/.test(p256dh) || !/^[A-Za-z0-9_-]{16,40}$/.test(authKey)) return D.json({ ok: false, error: 'اشتراك الإشعارات غير صالح' }, 400);
  const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM support_push_subs WHERE family_id=?').bind(String(auth.session.family_id)).first();
  if (Number(count?.n || 0) >= 10) await env.DB.prepare('DELETE FROM support_push_subs WHERE endpoint IN (SELECT endpoint FROM support_push_subs WHERE family_id=? ORDER BY created_at ASC LIMIT 1)').bind(String(auth.session.family_id)).run();
  await touchSession(env, request, auth.token);
  await env.DB.prepare(`INSERT INTO support_push_subs(endpoint,family_id,token_hash,p256dh,auth,created_at) VALUES(?,?,?,?,?,?)
    ON CONFLICT(endpoint) DO UPDATE SET family_id=excluded.family_id,token_hash=excluded.token_hash,p256dh=excluded.p256dh,auth=excluded.auth`)
    .bind(endpoint, String(auth.session.family_id), await tokenHash(auth.token), p256dh, authKey, D.now()).run();
  return D.json({ ok: true });
}

export async function pushUnsubscribe(request, env) {
  await ensureExtras(env);
  let b; try { b = await request.json(); } catch { return D.json({ ok: false, error: 'البيانات المرسلة غير صالحة' }, 400); }
  const endpoint = D.cleanString(b?.endpoint, 1000);
  const auth = await requireFamily(request, env); if (auth.error) return auth.error;
  await env.DB.prepare('DELETE FROM support_push_subs WHERE endpoint=? AND family_id=?').bind(endpoint, String(auth.session.family_id)).run();
  return D.json({ ok: true });
}

async function deliver(env, subs, payload) {
  if (!subs.length) return 0;
  const keys = await vapidKeys(env);
  let sent = 0;
  for (let i = 0; i < subs.length; i += 10) {
    await Promise.all(subs.slice(i, i + 10).map(async s => {
      try {
        const r = await sendPush({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, keys, PUSH_SUBJECT);
        if (r.gone) await env.DB.prepare('DELETE FROM support_push_subs WHERE endpoint=?').bind(s.endpoint).run();
        else if (r.ok) { sent++; await env.DB.prepare('UPDATE support_push_subs SET last_ok=? WHERE endpoint=?').bind(D.now(), s.endpoint).run(); }
      } catch (e) { console.error('push_failed', String(e?.message || e)); }
    }));
  }
  return sent;
}

/** Subscriptions of live sessions only: a signed-out device gets nothing. */
const LIVE_SUBS = `SELECT p.endpoint,p.p256dh,p.auth FROM support_push_subs p
  JOIN support_sessions s ON s.token_hash=p.token_hash AND s.expires_at>?`;

/** The text never includes the request's content: lock screens can be seen by others. */
export async function notifyFamilyOfUpdate(env, item, { replied, statusChanged }) {
  try {
    await ensureExtras(env);
    const subs = await env.DB.prepare(LIVE_SUBS + ' WHERE p.family_id=?').bind(D.now(), String(item.familyId)).all();
    const body = replied ? `وصل رد من إدارة المخيم على طلبك رقم ${item.ticketNo}.`
      : `تغيّرت حالة طلبك رقم ${item.ticketNo} إلى «${item.status}».`;
    if (!replied && !statusChanged) return 0;
    return await deliver(env, subs.results || [], { title: 'بوابة أهالي مخيم أبو عريبان', body, tag: 'ticket-' + item.ticketNo, url: PORTAL_URL + '?tab=notifications&ticket=' + encodeURIComponent(item.ticketNo) });
  } catch (e) { console.error('push_notify_failed', String(e?.message || e)); return 0; }
}

export async function notifyAnnouncement(env, a) {
  try {
    await ensureExtras(env);
    const subs = await env.DB.prepare(LIVE_SUBS + ' LIMIT 3000').bind(D.now()).all();
    return await deliver(env, subs.results || [], { title: (a.priority === 'عاجل' ? 'إعلان عاجل: ' : 'إعلان جديد: ') + D.cleanString(a.title, 80), body: D.cleanString(a.body, 140), tag: 'ann-' + a.id, url: PORTAL_URL + '?tab=home' });
  } catch (e) { console.error('push_announce_failed', String(e?.message || e)); return 0; }
}
