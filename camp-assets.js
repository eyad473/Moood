/* صندوق الأمانات — سجل ممتلكات المخيم العامة (خيام، خزانات، أدوات، أثاث، طاقة...).
 * كل أمانة لها رمز ثابت من أرقام فقط (1001، 1002...)، وكمية ووحدة، وحالة، ومكان، وأمين عهدة، ومصدر.
 * لا يُحذف شيء أبداً: الأمانة تُؤرشف ويمكن استرجاعها، وكل تغيير يُحفظ في سجل حركات دائم
 * (camp_asset_log) فيه ما كانت عليه قبل التغيير وبعده، ومن قام به ومتى.
 * القراءة: الحساب الرئيسي، ومدير المخيم، وحساب العرض الممنوح صلاحية campAssets.
 * الكتابة: الحساب الرئيسي (طلبات مدير المخيم تصل هنا بعد موافقة الحساب الرئيسي).
 */
const CATEGORIES = ["tents", "water", "tools", "furniture", "energy", "electronics", "kits", "education", "medical", "other"];
const CONDITIONS = ["new", "good", "fair", "damaged", "lost"];
const MOVES = ["in", "out", "handover", "inspect"];
const FIELDS = ["name", "category", "quantity", "unit", "condition", "location", "custodian", "custodianPhone", "source", "sourceName", "receivedAt", "value", "serial", "notes"];
const PHOTO_MAX = 400000; // data URL characters (the page shrinks pictures before sending)
let schemaReady = null;

function ensure(env) {
  if (!schemaReady) {
    schemaReady = env.DB.batch([
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS camp_assets (
        id TEXT PRIMARY KEY,
        seq INTEGER NOT NULL,
        name TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'other',
        quantity REAL NOT NULL DEFAULT 1,
        unit TEXT NOT NULL DEFAULT '',
        condition TEXT NOT NULL DEFAULT 'good',
        location TEXT NOT NULL DEFAULT '',
        custodian TEXT NOT NULL DEFAULT '',
        custodian_phone TEXT NOT NULL DEFAULT '',
        source TEXT NOT NULL DEFAULT '',
        source_name TEXT NOT NULL DEFAULT '',
        received_at TEXT NOT NULL DEFAULT '',
        value REAL,
        serial TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        has_photo INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'active',
        archive_reason TEXT NOT NULL DEFAULT '',
        version INTEGER NOT NULL DEFAULT 1,
        created_at INTEGER NOT NULL,
        created_by TEXT NOT NULL DEFAULT '',
        updated_at INTEGER NOT NULL,
        updated_by TEXT NOT NULL DEFAULT ''
      )`),
      env.DB.prepare(`CREATE UNIQUE INDEX IF NOT EXISTS camp_assets_seq ON camp_assets(seq)`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS camp_asset_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        asset_id TEXT NOT NULL,
        at INTEGER NOT NULL,
        by TEXT NOT NULL DEFAULT '',
        action TEXT NOT NULL,
        qty REAL,
        note TEXT NOT NULL DEFAULT '',
        before_json TEXT NOT NULL DEFAULT '',
        after_json TEXT NOT NULL DEFAULT ''
      )`),
      env.DB.prepare(`CREATE INDEX IF NOT EXISTS camp_asset_log_asset ON camp_asset_log(asset_id,at)`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS camp_asset_photos (asset_id TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at INTEGER NOT NULL)`)
    ]).catch(e => { schemaReady = null; throw e; });
  }
  return schemaReady;
}

const str = (v, n) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, n);
const latin = v => String(v ?? "").replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 1632)).replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 1776)).replace(/[٫,]/g, ".");
const num = (v, min, max) => { const s = latin(v).trim(); if (s === "") return null; const n = Number(s); return Number.isFinite(n) && n >= min && n <= max ? Math.round(n * 100) / 100 : NaN; };
/* digits only: 1001, 1002 ... (stays within 6 digits up to 998999 items) */
const code = seq => String(1000 + Number(seq));

function dto(r) {
  return {
    id: r.id, code: code(r.seq), seq: r.seq, name: r.name, category: r.category, quantity: r.quantity, unit: r.unit,
    condition: r.condition, location: r.location, custodian: r.custodian, custodianPhone: r.custodian_phone,
    source: r.source, sourceName: r.source_name, receivedAt: r.received_at, value: r.value, serial: r.serial, notes: r.notes,
    hasPhoto: Number(r.has_photo) === 1, status: r.status, archiveReason: r.archive_reason, version: r.version,
    createdAt: r.created_at, createdBy: r.created_by, updatedAt: r.updated_at, updatedBy: r.updated_by
  };
}
/* What the history keeps of an asset: every field a person can change. */
function snap(a) { const o = {}; for (const k of FIELDS) o[k] = a[k] ?? ""; o.status = a.status; o.archiveReason = a.archiveReason || ""; return o; }

async function list(env) {
  const r = await env.DB.prepare(`SELECT * FROM camp_assets ORDER BY seq DESC`).all();
  return (r.results || []).map(dto);
}
async function one(env, id) {
  const r = await env.DB.prepare(`SELECT * FROM camp_assets WHERE id=?`).bind(id).first();
  return r ? dto(r) : null;
}
function logEntry(r) {
  let before = null, after = null;
  try { before = r.before_json ? JSON.parse(r.before_json) : null; } catch {}
  try { after = r.after_json ? JSON.parse(r.after_json) : null; } catch {}
  return { id: r.id, assetId: r.asset_id, at: r.at, by: r.by, action: r.action, qty: r.qty, note: r.note, before, after, name: r.name || "", seq: r.seq || null };
}

/* Checks and cleans what the page sent for an asset. Returns {error} or {a}. */
function clean(d) {
  const a = {
    name: str(d.name, 160), category: CATEGORIES.includes(d.category) ? d.category : "other",
    unit: str(d.unit, 30), condition: CONDITIONS.includes(d.condition) ? d.condition : "good",
    location: str(d.location, 160), custodian: str(d.custodian, 120),
    custodianPhone: latin(str(d.custodianPhone, 24)).replace(/[^\d+]/g, ""),
    source: ["donation", "purchase", "camp", "loan", "other"].includes(d.source) ? d.source : "",
    sourceName: str(d.sourceName, 160), receivedAt: "", serial: str(d.serial, 80), notes: str(d.notes, 3000)
  };
  if (a.name.length < 2) return { error: "اكتب اسم الأمانة" };
  const q = num(d.quantity, 0, 1e7);
  if (q === null || Number.isNaN(q)) return { error: "الكمية غير صحيحة" };
  a.quantity = q;
  const v = num(d.value, 0, 1e9);
  if (Number.isNaN(v)) return { error: "القيمة التقديرية غير صحيحة" };
  a.value = v;
  const ra = latin(str(d.receivedAt, 10));
  if (ra) { if (!/^\d{4}-\d{2}-\d{2}$/.test(ra) || !Number.isFinite(Date.parse(ra + "T00:00:00Z"))) return { error: "تاريخ الاستلام غير صحيح" }; a.receivedAt = ra; }
  if (a.custodianPhone && !/^\+?\d{7,15}$/.test(a.custodianPhone)) return { error: "رقم جوال أمين العهدة غير صحيح" };
  return { a };
}

export async function campAssets(request, env, h) {
  const { json, now, requirePrimaryDevice } = h;
  const auth = await requirePrimaryDevice(request, env);
  if (!auth.ok) return json({ ok: false, error: auth.error, code: auth.code || "AUTH" }, auth.code === "READ_ONLY" ? 403 : 401);
  await ensure(env);
  const url = new URL(request.url);

  if (request.method === "GET") {
    const photo = str(url.searchParams.get("photo"), 80);
    if (photo) {
      const p = await env.DB.prepare(`SELECT data FROM camp_asset_photos WHERE asset_id=?`).bind(photo).first();
      return json({ ok: true, photo: p?.data || "" });
    }
    const logFor = str(url.searchParams.get("log"), 80);
    if (logFor) {
      const lim = Math.min(300, Math.max(1, Number(url.searchParams.get("limit")) || 100));
      const r = logFor === "all"
        ? await env.DB.prepare(`SELECT l.*,a.name,a.seq FROM camp_asset_log l LEFT JOIN camp_assets a ON a.id=l.asset_id ORDER BY l.at DESC,l.id DESC LIMIT ?`).bind(lim).all()
        : await env.DB.prepare(`SELECT * FROM camp_asset_log WHERE asset_id=? ORDER BY at DESC,id DESC LIMIT ?`).bind(logFor, lim).all();
      return json({ ok: true, log: (r.results || []).map(logEntry) });
    }
    return json({ ok: true, items: await list(env), readOnly: !!auth.readOnly });
  }

  if (auth.readOnly) return json({ ok: false, error: "هذا الحساب للعرض فقط", code: "READ_ONLY" }, 403);
  let b;
  try { b = await request.json(); } catch { return json({ ok: false, error: "البيانات المرسلة غير صالحة" }, 400); }
  const action = str(b?.action, 20);
  const by = str(auth.username || auth.deviceId || "", 80);
  const t = now();

  if (action === "save") {
    const c = clean(b.asset || {});
    if (c.error) return json({ ok: false, error: c.error }, 400);
    const a = c.a, id0 = str(b.asset?.id, 80);
    const photo = typeof b.photo === "string" ? b.photo : null; // null: keep, "": remove, data URL: replace
    if (photo && (photo.length > PHOTO_MAX || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(photo))) return json({ ok: false, error: "الصورة غير صالحة أو كبيرة جداً" }, 400);
    const stmts = [];
    if (id0) {
      const cur = await one(env, id0);
      if (!cur) return json({ ok: false, error: "الأمانة غير موجودة" }, 404);
      const base = Number(b.baseVersion || 0);
      if (base && base !== Number(cur.version)) return json({ ok: false, code: "CONFLICT", error: "عُدّلت هذه الأمانة من جهاز آخر. حدّث الصفحة ثم أعد المحاولة.", items: await list(env) }, 409);
      const hasPhoto = photo === null ? (cur.hasPhoto ? 1 : 0) : photo ? 1 : 0;
      stmts.push(env.DB.prepare(`UPDATE camp_assets SET name=?,category=?,quantity=?,unit=?,condition=?,location=?,custodian=?,custodian_phone=?,source=?,source_name=?,received_at=?,value=?,serial=?,notes=?,has_photo=?,version=version+1,updated_at=?,updated_by=? WHERE id=?`)
        .bind(a.name, a.category, a.quantity, a.unit, a.condition, a.location, a.custodian, a.custodianPhone, a.source, a.sourceName, a.receivedAt, a.value, a.serial, a.notes, hasPhoto, t, by, id0));
      const after = { ...snap(a), status: cur.status, archiveReason: cur.archiveReason };
      const note = photo === null ? "" : photo ? "تحديث صورة الأمانة" : "إزالة صورة الأمانة";
      stmts.push(env.DB.prepare(`INSERT INTO camp_asset_log(asset_id,at,by,action,qty,note,before_json,after_json) VALUES(?,?,?,?,?,?,?,?)`).bind(id0, t, by, "update", null, note, JSON.stringify(snap(cur)), JSON.stringify(after)));
      if (photo) stmts.push(env.DB.prepare(`INSERT INTO camp_asset_photos(asset_id,data,updated_at) VALUES(?,?,?) ON CONFLICT(asset_id) DO UPDATE SET data=excluded.data,updated_at=excluded.updated_at`).bind(id0, photo, t));
      if (photo === "") stmts.push(env.DB.prepare(`DELETE FROM camp_asset_photos WHERE asset_id=?`).bind(id0));
      await env.DB.batch(stmts);
      return json({ ok: true, id: id0, items: await list(env) });
    }
    const id = crypto.randomUUID();
    // the next number is taken inside the insert itself, so two saves at once never share one
    stmts.push(env.DB.prepare(`INSERT INTO camp_assets(id,seq,name,category,quantity,unit,condition,location,custodian,custodian_phone,source,source_name,received_at,value,serial,notes,has_photo,status,version,created_at,created_by,updated_at,updated_by)
      SELECT ?,COALESCE(MAX(seq),0)+1,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'active',1,?,?,?,? FROM camp_assets`)
      .bind(id, a.name, a.category, a.quantity, a.unit, a.condition, a.location, a.custodian, a.custodianPhone, a.source, a.sourceName, a.receivedAt, a.value, a.serial, a.notes, photo ? 1 : 0, t, by, t, by));
    stmts.push(env.DB.prepare(`INSERT INTO camp_asset_log(asset_id,at,by,action,qty,note,before_json,after_json) VALUES(?,?,?,?,?,?,?,?)`).bind(id, t, by, "create", a.quantity, "", "", JSON.stringify({ ...snap(a), status: "active" })));
    if (photo) stmts.push(env.DB.prepare(`INSERT INTO camp_asset_photos(asset_id,data,updated_at) VALUES(?,?,?)`).bind(id, photo, t));
    await env.DB.batch(stmts);
    return json({ ok: true, id, items: await list(env) });
  }

  const id = str(b.id, 80);
  const cur = id ? await one(env, id) : null;
  if (!cur) return json({ ok: false, error: "الأمانة غير موجودة" }, 404);

  if (action === "move") {
    const kind = MOVES.includes(b.kind) ? b.kind : "";
    if (!kind) return json({ ok: false, error: "نوع الحركة غير صحيح" }, 400);
    if (cur.status !== "active") return json({ ok: false, error: "الأمانة مؤرشفة؛ استرجعها أولاً" }, 400);
    const note = str(b.note, 1000), next = { ...cur };
    let qty = null;
    if (kind === "in" || kind === "out") {
      qty = num(b.qty, 0.01, 1e7);
      if (qty === null || Number.isNaN(qty)) return json({ ok: false, error: "اكتب الكمية" }, 400);
      if (kind === "out" && qty > Number(cur.quantity)) return json({ ok: false, error: `الكمية المتوفرة ${cur.quantity} فقط` }, 400);
      next.quantity = Math.round((Number(cur.quantity) + (kind === "in" ? qty : -qty)) * 100) / 100;
    }
    if (kind === "handover") {
      next.custodian = str(b.custodian, 120); next.custodianPhone = latin(str(b.custodianPhone, 24)).replace(/[^\d+]/g, "");
      if (b.location !== undefined) next.location = str(b.location, 160);
      if (next.custodian.length < 2) return json({ ok: false, error: "اكتب اسم أمين العهدة الجديد" }, 400);
      if (next.custodianPhone && !/^\+?\d{7,15}$/.test(next.custodianPhone)) return json({ ok: false, error: "رقم الجوال غير صحيح" }, 400);
    }
    if (kind === "inspect") {
      if (!CONDITIONS.includes(b.condition)) return json({ ok: false, error: "اختر حالة الأمانة" }, 400);
      next.condition = b.condition;
    }
    await env.DB.batch([
      env.DB.prepare(`UPDATE camp_assets SET quantity=?,custodian=?,custodian_phone=?,location=?,condition=?,version=version+1,updated_at=?,updated_by=? WHERE id=?`)
        .bind(next.quantity, next.custodian, next.custodianPhone, next.location, next.condition, t, by, id),
      env.DB.prepare(`INSERT INTO camp_asset_log(asset_id,at,by,action,qty,note,before_json,after_json) VALUES(?,?,?,?,?,?,?,?)`)
        .bind(id, t, by, "move:" + kind, qty, note, JSON.stringify(snap(cur)), JSON.stringify(snap(next)))
    ]);
    return json({ ok: true, id, items: await list(env) });
  }

  if (action === "archive" || action === "restore") {
    const archive = action === "archive";
    if (archive === (cur.status === "archived")) return json({ ok: true, id, items: await list(env) });
    const reason = archive ? str(b.reason, 300) : "";
    if (archive && reason.length < 2) return json({ ok: false, error: "اكتب سبب الأرشفة" }, 400);
    const next = { ...cur, status: archive ? "archived" : "active", archiveReason: reason };
    await env.DB.batch([
      env.DB.prepare(`UPDATE camp_assets SET status=?,archive_reason=?,version=version+1,updated_at=?,updated_by=? WHERE id=?`).bind(next.status, reason, t, by, id),
      env.DB.prepare(`INSERT INTO camp_asset_log(asset_id,at,by,action,qty,note,before_json,after_json) VALUES(?,?,?,?,?,?,?,?)`)
        .bind(id, t, by, action, null, reason || str(b.note, 300), JSON.stringify(snap(cur)), JSON.stringify(snap(next)))
    ]);
    return json({ ok: true, id, items: await list(env) });
  }

  return json({ ok: false, error: "الإجراء غير صحيح" }, 400);
}
