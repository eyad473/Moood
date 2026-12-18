/* مناديب المناطق — كل مندوب له اسم وجوال ومنطقة وكشف عائلات خاص به (كشوفات فقط، لا علاقة لها بالتوزيعات).
 * عنصر الكشف إما مفتاح عائلة من سجل المخيم ("id:…" أو "name:…")
 * أو عائلة مضافة يدوياً من منطقة بعيدة غير مسجلة في المخيم: {k:"m:…", name, id, phone, members, children, address, notes}.
 * التخزين في D1 (جدول area_delegates) حتى يرى كل أجهزة الإدارة نفس الكشف.
 * القراءة: حساب الإدارة أو حساب العرض. التعديل: حساب الإدارة فقط.
 * العائلة تتبع مندوباً واحداً فقط؛ إضافتها لمندوب تنقلها من غيره تلقائياً.
 */
const MAX_FAMILIES = 3000;
const KEY_RE = /^(id|name):.{1,160}$/;
let schemaReady = null;

function ensure(env) {
  if (!schemaReady) {
    schemaReady = env.DB.prepare(`CREATE TABLE IF NOT EXISTS area_delegates (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      area TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      families_json TEXT NOT NULL DEFAULT '[]',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      updated_by TEXT NOT NULL DEFAULT ''
    )`).run().catch(e => { schemaReady = null; throw e; });
  }
  return schemaReady;
}

function parseFamilies(raw) {
  try { const v = JSON.parse(raw || "[]"); return Array.isArray(v) ? v.filter(k => typeof k === "string" || (k && typeof k.k === "string")) : []; }
  catch { return []; }
}
const keyOf = x => typeof x === "string" ? x : x.k;
const str = (v, n) => String(v ?? "").trim().slice(0, n);
const latin = v => String(v ?? "").replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 1632)).replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 1776));
const int = v => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= 0 && n <= 60 ? n : 0; };
function cleanItem(x) {
  if (typeof x === "string") { const k = x.trim(); return KEY_RE.test(k) ? k : null; }
  if (!x || typeof x !== "object" || !/^m:[A-Za-z0-9_-]{6,60}$/.test(String(x.k || ""))) return null;
  const name = str(x.name, 120);
  if (name.length < 2) return null;
  return { k: x.k, name, id: latin(str(x.id, 12)).replace(/\D/g, ""), phone: latin(str(x.phone, 20)).replace(/[^\d+]/g, ""),
    members: int(x.members), children: int(x.children), address: str(x.address, 160), notes: str(x.notes, 300) };
}

function dto(r) {
  return {
    id: r.id, name: r.name, phone: r.phone, area: r.area, notes: r.notes,
    families: parseFamilies(r.families_json), createdAt: r.created_at, updatedAt: r.updated_at,
  };
}

async function list(env) {
  const r = await env.DB.prepare(`SELECT * FROM area_delegates ORDER BY name`).all();
  return (r.results || []).map(dto);
}

export async function areaDelegates(request, env, h) {
  const { json, cleanString, now, requirePrimaryDevice } = h;
  const auth = await requirePrimaryDevice(request, env);
  const viewer = !auth.ok && auth.code === "READ_ONLY";
  if (!auth.ok && !(viewer && request.method === "GET"))
    return json({ ok: false, error: auth.error, code: auth.code || "AUTH" }, auth.code === "READ_ONLY" ? 403 : 401);
  await ensure(env);

  if (request.method === "GET") return json({ ok: true, items: await list(env), readOnly: viewer });

  let b;
  try { b = await request.json(); } catch { return json({ ok: false, error: "البيانات المرسلة غير صالحة" }, 400); }
  const action = cleanString(b?.action, 20);
  const by = cleanString(auth.username || auth.deviceId || "", 80);

  if (action === "delete") {
    const id = cleanString(b.id, 80);
    if (!id) return json({ ok: false, error: "معرّف المندوب مطلوب" }, 400);
    const r = await env.DB.prepare(`DELETE FROM area_delegates WHERE id=?`).bind(id).run();
    if (!r.meta?.changes) return json({ ok: false, error: "المندوب غير موجود" }, 404);
    return json({ ok: true, items: await list(env) });
  }

  if (action !== "save") return json({ ok: false, error: "الإجراء غير صحيح" }, 400);
  const d = b.delegate || {};
  const name = cleanString(d.name, 120);
  const phone = cleanString(d.phone, 30).replace(/[^\d+]/g, "");
  const area = cleanString(d.area, 120);
  const notes = cleanString(d.notes, 2000);
  if (name.length < 2) return json({ ok: false, error: "اكتب اسم المندوب" }, 400);
  if (phone && !/^\+?\d{7,15}$/.test(phone)) return json({ ok: false, error: "رقم جوال المندوب غير صحيح" }, 400);
  if (!Array.isArray(d.families)) return json({ ok: false, error: "كشف العائلات غير صالح" }, 400);
  const seenKeys = new Set(), families = [];
  for (const x of d.families) { const c = cleanItem(x); if (c && !seenKeys.has(keyOf(c))) { seenKeys.add(keyOf(c)); families.push(c); } }
  if (families.length !== d.families.length && d.families.some(x => typeof x === "object" && str(x?.name, 120).length < 2))
    return json({ ok: false, error: "كل عائلة مضافة يدوياً تحتاج اسم رب الأسرة" }, 400);
  if (families.length > MAX_FAMILIES) return json({ ok: false, error: `الحد الأعلى ${MAX_FAMILIES} عائلة للمندوب الواحد` }, 400);

  const t = now();
  let id = cleanString(d.id, 80);
  const existing = id ? await env.DB.prepare(`SELECT id,updated_at FROM area_delegates WHERE id=?`).bind(id).first() : null;
  if (id && !existing) return json({ ok: false, error: "المندوب غير موجود؛ ربما حُذف من جهاز آخر" }, 404);
  // حماية من الكتابة فوق تعديل أحدث من جهاز آخر
  const base = Number(b.baseUpdatedAt || 0);
  if (existing && base && Number(existing.updated_at) > base)
    return json({ ok: false, error: "تم تعديل هذا المندوب من جهاز آخر. حدّث الصفحة ثم أعد المحاولة.", code: "CONFLICT", items: await list(env) }, 409);

  // نقل العائلات من أي مندوب آخر (العائلة تتبع مندوباً واحداً)
  const wanted = new Set(families.map(keyOf));
  const others = (await env.DB.prepare(`SELECT id,families_json FROM area_delegates WHERE id<>?`).bind(id || "").all()).results || [];
  const stmts = [];
  let moved = 0;
  for (const o of others) {
    const before = parseFamilies(o.families_json);
    const after = before.filter(k => !wanted.has(keyOf(k)));
    if (after.length !== before.length) {
      moved += before.length - after.length;
      stmts.push(env.DB.prepare(`UPDATE area_delegates SET families_json=?,updated_at=?,updated_by=? WHERE id=?`).bind(JSON.stringify(after), t, by, o.id));
    }
  }
  if (existing) {
    stmts.push(env.DB.prepare(`UPDATE area_delegates SET name=?,phone=?,area=?,notes=?,families_json=?,updated_at=?,updated_by=? WHERE id=?`)
      .bind(name, phone, area, notes, JSON.stringify(families), t, by, id));
  } else {
    id = crypto.randomUUID();
    stmts.push(env.DB.prepare(`INSERT INTO area_delegates(id,name,phone,area,notes,families_json,created_at,updated_at,updated_by) VALUES(?,?,?,?,?,?,?,?,?)`)
      .bind(id, name, phone, area, notes, JSON.stringify(families), t, t, by));
  }
  await env.DB.batch(stmts);
  return json({ ok: true, id, moved, items: await list(env) });
}
