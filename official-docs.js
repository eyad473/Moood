/* الإصدارات الرسمية — وثائق تكتبها إدارة المخيم وتنسّقها بحرية، لكل إصدار رابط عام قصير خاص به.
 * - status: draft مسودة | issued ساري | superseded حلّ محله إصدار أحدث | withdrawn أُوقف.
 * - ما يصدر لا يُعدَّل نصه أبداً: التعديل يكون بإصدار جديد بنفس الرقم المرجعي ورابط جديد، والرابط القديم يدل عليه.
 * - لا يُحذف إلا ما لم يصدر بعد. الإيقاف يخفي النص عن الرابط ويبقى محفوظاً عند الإدارة.
 * - ملف PDF يُصنع على جهاز الإدارة (حيث يوجد خط Arial الأصلي) ويُحفظ هنا أجزاء base64، ومنه تُعرض الصفحات على الرابط،
 *   فيرى الجميع الخط الأصلي حتى لو لم يكن على أجهزتهم. */
import { KINDS, FONTS, SIZES, flowHtml, headHtml, attrs, words, kindName, refText, cleanHtml, plain, esc } from './public/scripts/official-render.js';

const PART = 400000, MAX_PARTS = 40, ID_RE = /^[A-Za-z0-9-]{8,60}$/, CODE_RE = /^[a-z0-9]{4,8}$/;
const tasks = new WeakMap();
function ensure(env) {
  let t = tasks.get(env.DB);
  if (!t) {
    t = env.DB.batch([
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS official_docs (
        id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, kind TEXT NOT NULL, title TEXT NOT NULL, content TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'draft', year INTEGER NOT NULL DEFAULT 0, seq INTEGER NOT NULL DEFAULT 0, edition INTEGER NOT NULL DEFAULT 1,
        replaces TEXT NOT NULL DEFAULT '', replaced_by TEXT NOT NULL DEFAULT '', views INTEGER NOT NULL DEFAULT 0,
        pdf_parts INTEGER NOT NULL DEFAULT 0, pdf_size INTEGER NOT NULL DEFAULT 0, pdf_pages TEXT NOT NULL DEFAULT '[]', short TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL, created_by TEXT NOT NULL DEFAULT '', updated_at INTEGER NOT NULL, updated_by TEXT NOT NULL DEFAULT '',
        issued_at INTEGER NOT NULL DEFAULT 0, issued_by TEXT NOT NULL DEFAULT '')`),
      env.DB.prepare(`CREATE UNIQUE INDEX IF NOT EXISTS idx_official_ref ON official_docs(year,seq,edition) WHERE status<>'draft'`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS official_doc_pdf (doc_id TEXT NOT NULL, part INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY(doc_id,part))`)
    ]).catch(e => { tasks.delete(env.DB); throw e; });
    tasks.set(env.DB, t);
  }
  return t;
}
const BAD = /[\u0000-\u0009\u000b-\u001f\u007f\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
const str = (v, n) => String(v ?? '').replace(BAD, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const long = (v, n) => String(v ?? '').replace(/\r\n?/g, '\n').replace(BAD, ' ').trim().slice(0, n);
const date = v => { const s = str(v, 10), t = new Date(s + 'T00:00:00Z'); return /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(+t) && t.toISOString().slice(0, 10) === s ? s : ''; };
const ABC = 'abcdefghjkmnpqrstuvwxyz23456789';
const newCode = () => [...crypto.getRandomValues(new Uint8Array(4))].map(b => ABC[b % ABC.length]).join('');
async function freeCode(env) { for (let i = 0; i < 8; i++) { const c = newCode(); if (!await env.DB.prepare(`SELECT 1 FROM official_docs WHERE code=?`).bind(c).first()) return c; } throw new Error('official code space'); }
/* الدومين القصير aboreiban.pages.dev مجلد منفصل (short-link) يُرفع وحده؛ لا يُعطى رابطه إلا إذا كان يوصل فعلاً */
const SHORT = 'https://aboreiban.pages.dev/d/';
async function shortUrl(code, target) { try { const r = await fetch(SHORT + code, { redirect: 'manual', signal: AbortSignal.timeout(3000) }); return r.status >= 300 && r.status < 400 && r.headers.get('location') === target ? SHORT + code : ''; } catch { return ''; } }
const LIMIT = 400000;

export function cleanContent(c) {
  if (String(c?.html ?? '').length > LIMIT) return { error: 'الوثيقة طويلة جداً؛ قسّمها على إصدارين' };
  const o = {
    kind: Object.hasOwn(KINDS, c?.kind) ? c.kind : '', lang: c?.lang === 'en' ? 'en' : 'ar', title: str(c?.title, 200), html: cleanHtml(c?.html),
    signName: str(c?.signName, 120), signRole: str(c?.signRole, 120), sign2Name: str(c?.sign2Name, 120), sign2Role: str(c?.sign2Role, 120), date: date(c?.date),
    font: Object.hasOwn(FONTS, c?.font) ? c.font : 'arial', size: SIZES.includes(Number(c?.size)) ? Number(c.size) : 14,
    hijri: c?.hijri === true, basmala: c?.basmala === true, showTitle: c?.showTitle === true, meta: c?.meta === true, verify: c?.verify === true
  };
  if (o.title.length < 2) return { error: 'اكتب عنوان الوثيقة' };
  return { o };
}
export function issueProblem(o) { return !o.date ? 'حدّد تاريخ الإصدار' : !plain(o.html) ? 'الوثيقة فارغة؛ اكتب نصها أولاً' : ''; }
async function qr(url) {
  const m = (await import('qrcode')).default.create(url, { errorCorrectionLevel: 'M' }).modules; let path = '';
  for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) if (m.data[y * m.size + x]) path += `M${x} ${y}h1v1h-1z`;
  return { n: m.size, path };
}
const link = (request, code) => `${new URL(request.url).origin}/d/${code}`;
const dto = (r, request) => ({ id: r.id, code: r.code, kind: r.kind, title: r.title, status: r.status, ref: r.seq ? refText(r.year, r.seq, r.lang) : '', edition: r.edition, replaces: r.replaces, replacedBy: r.replaced_by, views: r.views, pdf: r.pdf_parts > 0 ? r.pdf_size : 0, url: r.short || link(request, r.code), direct: link(request, r.code), createdAt: r.created_at, updatedAt: r.updated_at, updatedBy: r.updated_by, issuedAt: r.issued_at, issuedBy: r.issued_by });
const COLS = `id,code,kind,title,status,year,seq,edition,replaces,replaced_by,views,pdf_parts,pdf_size,pdf_pages,short,created_at,updated_at,updated_by,issued_at,issued_by,json_extract(content,'$.lang') AS lang`;
const one = (env, id) => env.DB.prepare(`SELECT ${COLS},content FROM official_docs WHERE id=?`).bind(id).first();
const full = async (r, request) => ({ ...dto(r, request), content: JSON.parse(r.content), qr: await qr(r.short || link(request, r.code)) });

export async function officialAdmin(request, env, h) {
  const { json, now, requirePrimaryDevice, logDisplayActivity } = h;
  const auth = await requirePrimaryDevice(request, env);
  if (!auth.ok) return json({ ok: false, error: auth.error, code: auth.code || 'AUTH' }, auth.code === 'READ_ONLY' ? 403 : 401);
  await ensure(env);
  const url = new URL(request.url), t = now(), by = str(auth.username || 'الإدارة', 80);

  if (request.method === 'GET') {
    const id = str(url.searchParams.get('id'), 60);
    if (!id) return json({ ok: true, items: ((await env.DB.prepare(`SELECT ${COLS} FROM official_docs ORDER BY updated_at DESC LIMIT 500`).all()).results || []).map(r => dto(r, request)) });
    const r = await one(env, id);
    return r ? json({ ok: true, item: await full(r, request) }) : json({ ok: false, error: 'هذه الوثيقة لم تعد موجودة' }, 404);
  }
  if (auth.readOnly) return json({ ok: false, error: 'هذا الحساب للعرض فقط', code: 'READ_ONLY' }, 403);

  if (url.pathname.endsWith('/pdf')) { // أجزاء ملف PDF، والأخير يعتمد الملف
    const id = str(url.searchParams.get('id'), 60), part = Number(url.searchParams.get('part')), parts = Number(url.searchParams.get('parts')), size = Number(url.searchParams.get('size'));
    const r = await one(env, id);
    if (!r || r.status === 'draft') return json({ ok: false, error: 'أصدر الوثيقة أولاً' }, 400);
    if (!Number.isInteger(parts) || parts < 1 || parts > MAX_PARTS || !Number.isInteger(part) || part < 0 || part >= parts || !(size > 0 && size < PART * MAX_PARTS)) return json({ ok: false, error: 'ملف PDF أكبر من المسموح' }, 413);
    const pages = str(url.searchParams.get('pages'), 4000).split(',').filter(Boolean).map(x => x.split('-').map(Number));
    if (pages.some(x => x.length !== 2 || !x.every(Number.isInteger) || x[0] < 0 || x[1] < 4 || x[0] + x[1] > size)) return json({ ok: false, error: 'ملف PDF غير صالح' }, 400);
    const data = await request.text();
    if (data.length > PART || (part < parts - 1 ? data.length !== PART : data.length % 4) || !/^[A-Za-z0-9+/]+={0,2}$/.test(data) || (part === 0 && !data.startsWith('JVBERi'))) return json({ ok: false, error: 'ملف PDF غير صالح' }, 400);
    const put = env.DB.prepare(`INSERT INTO official_doc_pdf(doc_id,part,data) VALUES(?,?,?) ON CONFLICT(doc_id,part) DO UPDATE SET data=excluded.data`).bind(id, part, data);
    if (part === 0) await env.DB.batch([env.DB.prepare(`UPDATE official_docs SET pdf_parts=0,pdf_size=0 WHERE id=?`).bind(id), env.DB.prepare(`DELETE FROM official_doc_pdf WHERE doc_id=?`).bind(id), put]); else await put.run();
    if (part === parts - 1) {
      const have = Number((await env.DB.prepare(`SELECT COUNT(*) AS n FROM official_doc_pdf WHERE doc_id=?`).bind(id).first())?.n);
      if (have !== parts) return json({ ok: false, error: 'لم تكتمل أجزاء ملف PDF؛ أعد المحاولة' }, 409);
      await env.DB.prepare(`UPDATE official_docs SET pdf_parts=?,pdf_size=?,pdf_pages=? WHERE id=?`).bind(parts, size, JSON.stringify(pages), id).run();
    }
    return json({ ok: true });
  }

  let b; try { b = await request.json(); } catch { return json({ ok: false, error: 'بيانات غير صالحة' }, 400); }
  const id = str(b.id, 60);
  if (!ID_RE.test(id)) return json({ ok: false, error: 'معرّف الوثيقة غير صالح' }, 400);
  const cur = await one(env, id), fail = (error, s = 400, code) => json({ ok: false, error, code }, s);
  const done = async action => { const r = await one(env, id); await logDisplayActivity(env, auth.accountId || null, by, action, r?.title || cur?.title || '', auth.deviceId || ''); return json({ ok: true, item: r ? await full(r, request) : null }); };

  if (b.action === 'save' || b.action === 'issue') {
    const { error, o } = cleanContent(b.content); if (error) return fail(error);
    if (cur && cur.status !== 'draft') return b.action === 'issue' && cur.content === JSON.stringify(o) ? done('') : fail('هذه الوثيقة صدرت؛ لتعديلها أنشئ إصداراً جديداً منها', 409, 'ISSUED');
    if (cur && b.baseUpdatedAt !== undefined && Number(b.baseUpdatedAt) !== Number(cur.updated_at)) return fail('عُدّلت هذه المسودة من جهاز آخر؛ افتحها من جديد', 409, 'CONFLICT');
    const problem = b.action === 'issue' && issueProblem(o); if (problem) return fail(problem);
    // إصدار أحدث من وثيقة سارية: يأخذ رقمها المرجعي ويزيد رقم الإصدار
    const from = str(cur ? cur.replaces : b.replaces, 60), old = from ? await one(env, from) : null;
    if (from && (!old || !old.seq)) return fail('الوثيقة الأصلية غير موجودة', 404);
    if (from && old.replaced_by) return fail('صدر إصدار أحدث من هذه الوثيقة قبل هذه المسودة؛ افتح الأحدث وعدّل منه', 409);
    const C = JSON.stringify(o), q = [cur
      ? env.DB.prepare(`UPDATE official_docs SET kind=?,title=?,content=?,updated_at=?,updated_by=? WHERE id=? AND status='draft'`).bind(o.kind, o.title, C, t, by, id)
      : env.DB.prepare(`INSERT INTO official_docs(id,code,kind,title,content,replaces,created_at,created_by,updated_at,updated_by) VALUES(?,?,?,?,?,?,?,?,?,?)`).bind(id, await freeCode(env), o.kind, o.title, C, from, t, by, t, by)];
    if (b.action === 'issue') {
      const year = Number(o.date.slice(0, 4));
      q.push(old
        ? env.DB.prepare(`UPDATE official_docs SET status='issued',year=?,seq=?,edition=?,issued_at=?,issued_by=? WHERE id=? AND status='draft'`).bind(old.year, old.seq, old.edition + 1, t, by, id)
        : env.DB.prepare(`UPDATE official_docs SET status='issued',year=?1,seq=(SELECT COALESCE(MAX(seq),0)+1 FROM official_docs WHERE year=?1 AND status<>'draft'),edition=1,issued_at=?2,issued_by=?3 WHERE id=?4 AND status='draft'`).bind(year, t, by, id));
      if (old) q.push(env.DB.prepare(`UPDATE official_docs SET status=CASE WHEN status='withdrawn' THEN status ELSE 'superseded' END,replaced_by=?,updated_at=? WHERE id=?`).bind(id, t, from));
    }
    await env.DB.batch(q);
    if (b.action === 'issue') { const r = await one(env, id), s = await shortUrl(r.code, link(request, r.code)); if (s) await env.DB.prepare(`UPDATE official_docs SET short=? WHERE id=?`).bind(s, id).run(); }
    return done(b.action === 'issue' ? 'إصدار وثيقة رسمية' : 'حفظ مسودة وثيقة');
  }
  if (!cur) return fail('هذه الوثيقة لم تعد موجودة', 404);
  if (b.action === 'withdraw') {
    if (!['issued', 'superseded'].includes(cur.status)) return fail('هذه الوثيقة غير سارية');
    await env.DB.prepare(`UPDATE official_docs SET status='withdrawn',updated_at=?,updated_by=? WHERE id=?`).bind(t, by, id).run(); return done('إيقاف رابط وثيقة');
  }
  if (b.action === 'restore') {
    if (cur.status !== 'withdrawn') return fail('رابط هذه الوثيقة غير موقوف');
    await env.DB.prepare(`UPDATE official_docs SET status=?,updated_at=?,updated_by=? WHERE id=?`).bind(cur.replaced_by ? 'superseded' : 'issued', t, by, id).run(); return done('إعادة تفعيل رابط وثيقة');
  }
  if (b.action === 'delete') {
    if (cur.status !== 'draft') return fail('الوثيقة الصادرة لا تُحذف؛ يمكنك إيقاف رابطها');
    await env.DB.prepare(`DELETE FROM official_docs WHERE id=? AND status='draft'`).bind(id).run(); return done('حذف مسودة وثيقة');
  }
  return fail('إجراء غير معروف');
}

/* ---------- الرابط العام: /d/<code> و /d/<code>/pdf و /d/<code>/<رقم الصفحة> صورةً ---------- */
const HEAD = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" };
const shell = (title, head, body, cls = '') => `<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#0b3a63"><meta name="robots" content="noindex"><title>${esc(title)}</title>${head}<link rel="icon" href="/assets/camp-mark.png"><link rel="stylesheet" href="/assets/official-doc.css?v=1"></head>
<body class="od-pub${cls}">${body}</body></html>`;
const gone = (h, p, status) => new Response(shell(h, '', `<main class="od-gone"><img src="/assets/camp-mark.png" alt="إدارة مخيم أبو عريبان" width="84" height="91"><h1>${h}</h1><p>${p}</p></main>`), { status, headers: HEAD });
const mb = n => n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1)} MB`;

export async function officialPublic(request, env) {
  await ensure(env);
  const [, , code, sub, more] = new URL(request.url).pathname.split('/');
  const r = CODE_RE.test(code || '') && !more && (!sub || sub === 'pdf' || /^\d{1,3}$/.test(sub)) ? await env.DB.prepare(`SELECT ${COLS},content FROM official_docs WHERE code=? AND status<>'draft'`).bind(code).first() : null;
  if (!r) return gone('الرابط غير صحيح', 'لا توجد وثيقة على هذا الرابط. تأكدوا من نسخه كاملاً، أو اطلبوه من إدارة المخيم.', 404);
  if (r.status === 'withdrawn') return gone('أوقفت الإدارة هذه الوثيقة', 'هذه الوثيقة لم تعد متاحة على هذا الرابط. للاستفسار راجعوا إدارة المخيم.', 410);
  if (sub === 'pdf') {
    if (!r.pdf_parts) return Response.redirect(link(request, code), 302);
    let i = 0;
    const stream = new ReadableStream({ async pull(ctl) {
      if (i >= r.pdf_parts) return ctl.close();
      const p = await env.DB.prepare(`SELECT data FROM official_doc_pdf WHERE doc_id=? AND part=?`).bind(r.id, i++).first();
      if (!p) return ctl.error(new Error('pdf part missing'));
      ctl.enqueue(new Uint8Array(Buffer.from(p.data, 'base64')));
    } });
    const name = `${r.title} - ${r.year}-${String(r.seq).padStart(3, '0')}`.replace(/[\\/:*?"<>|]/g, ' ');
    return new Response(stream, { headers: { 'content-type': 'application/pdf', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'x-content-type-options': 'nosniff', 'content-disposition': `inline; filename="camp-${r.year}-${r.seq}.pdf"; filename*=UTF-8''${encodeURIComponent(name)}.pdf` } });
  }
  const pics = r.pdf_parts ? JSON.parse(r.pdf_pages) : [];
  if (sub) { // صفحة واحدة: تُقتطع صورتها من داخل ملف PDF المحفوظ
    const p = pics[Number(sub) - 1]; if (!p) return new Response('Not found', { status: 404 });
    const each = PART / 4 * 3, first = Math.floor(p[0] / each), last = Math.floor((p[0] + p[1] - 1) / each);
    const rows = (await env.DB.prepare(`SELECT data FROM official_doc_pdf WHERE doc_id=? AND part BETWEEN ? AND ? ORDER BY part`).bind(r.id, first, last).all()).results || [];
    const at = p[0] - first * each, bytes = Buffer.concat(rows.map(x => Buffer.from(x.data, 'base64'))).subarray(at, at + p[1]);
    if (bytes.length !== p[1] || bytes[0] !== 0xFF || bytes[1] !== 0xD8) return new Response('Not found', { status: 404 });
    return new Response(bytes, { headers: { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=600', 'x-robots-tag': 'noindex', 'x-content-type-options': 'nosniff' } });
  }
  if (request.method === 'GET') await env.DB.prepare(`UPDATE official_docs SET views=views+1 WHERE id=?`).bind(r.id).run().catch(e => console.error('official_views', String(e?.message || e)));
  const c = JSON.parse(r.content), url = r.short || link(request, code), d = { c, ref: refText(r.year, r.seq, c.lang), edition: r.edition, url, qr: await qr(url), status: r.status }, a = attrs(c), w = words(c);
  const newer = r.replaced_by ? await env.DB.prepare(`SELECT code FROM official_docs WHERE id=? AND status IN ('issued','superseded')`).bind(r.replaced_by).first() : null;
  const head = `<meta property="og:title" content="${esc(c.title)}"><meta property="og:description" content="${esc([kindName(c), w.org, d.ref].filter(Boolean).join(' — '))}"><meta property="og:image" content="${new URL('/assets/camp-mark.png', request.url)}">`;
  return new Response(shell(`${c.title} | ${w.org}`, head, `
<header class="od-bar" dir="rtl"><strong>${esc(c.title)}</strong><button id="toggle" ${pics.length ? '' : 'class="narrow"'} type="button">${pics.length ? 'عرض للقراءة' : 'عرض كصفحات'}</button><button id="share" class="wide" type="button">مشاركة</button><button id="print" class="wide" type="button">طباعة</button>${r.pdf_parts ? `<a class="main" href="/d/${code}/pdf" aria-label="ملف PDF، ${mb(r.pdf_size)}">PDF&nbsp;<bdi>${mb(r.pdf_size)}</bdi></a>` : ''}</header>
${r.status === 'superseded' ? `<p class="od-alert" dir="rtl">هذا إصدار سابق ولم يعد ساري المفعول.${newer ? ` <a href="/d/${newer.code}">افتح الإصدار الأحدث</a>` : ''}</p>` : ''}
<article class="od od-flow" lang="${a.lang}" dir="${a.dir}" style="${esc(a.style)}">${headHtml()}
${flowHtml(d)}</article><div id="pages">${pics.length ? `<div class="od-pics">${pics.map((_, i) => `<img src="/d/${code}/${i + 1}" width="1667" height="2358" alt="${esc(w.page(i + 1, pics.length))}"${i ? ' loading="lazy"' : ''}>`).join('')}</div>` : ''}</div>
<script type="application/json" id="doc">${JSON.stringify(d).replace(/</g, '\\u003c')}</script><script type="module" src="/scripts/official-public.js?v=1"></script>`, pics.length ? ' paged has-pages' : ''), { headers: HEAD });
}
