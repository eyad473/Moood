/* Camp manager approvals.
   A "manager" account may do everything the main account can, but every change it makes is held
   here as a request. The main account approves (the original request is then run with the main
   account's own authority) or rejects (nothing on the server changes; the manager's device goes
   back to the server copy). Reads are never held. */

let D = null;
export function approvalsInit(deps) { D = deps; }

let schemaReady = false;
export async function approvalsSchema(env) {
  if (schemaReady) return;
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS manager_requests (id INTEGER PRIMARY KEY AUTOINCREMENT,account_id INTEGER NOT NULL,username TEXT,full_name TEXT,device_id TEXT,method TEXT NOT NULL,path TEXT NOT NULL,body_json TEXT,kind TEXT NOT NULL,record_id TEXT,operation TEXT,title TEXT,summary TEXT,details_json TEXT,status TEXT NOT NULL DEFAULT 'pending',created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL,decided_at INTEGER,decided_by TEXT,decision_note TEXT,result_json TEXT)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_mreq_status ON manager_requests(status,id DESC)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_mreq_account ON manager_requests(account_id,status,updated_at DESC)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_mreq_record ON manager_requests(record_id,status)`)
  ]);
  schemaReady = true;
}

/* POST routes a manager may call directly: they read, or only touch the caller's own session. */
const PASS = new Set(["/auth/display-login", "/auth/logout", "/auth/presence", "/auth/print-request", "/auth/trail", "/sync/deleted-status", "/staff/distributions/lookup", "/staff/distributions/offline", "/api/ai/chat"]);
/* Routes a manager never runs, not even through an approval: they change the main account itself
   or the sync machinery. Everything else a manager does is held as a request. */
const DENY = new Map([
  ["/auth/admin-setup", "إنشاء الحساب الرئيسي متاح من الحساب الرئيسي فقط"],
  ["/auth/admin-password", "تغيير كلمة مرور الحساب الرئيسي متاح من الحساب الرئيسي فقط"],
  ["/sync/claim-primary", "غير متاح لمدير المخيم"],
  ["/sync/bootstrap", "غير متاح لمدير المخيم"],
  ["/sync/primary-reconcile", "غير متاح لمدير المخيم"],
  ["/sync/admin/refresh-authoritative-meta", "غير متاح لمدير المخيم"]
]);
export function managerPasses(path) { return PASS.has(path); }

const LABELS = [
  ["/announcements/admin", "إعلان للمخيم"],
  ["/fund/admin/payment", "تسجيل دفعة في صندوق المخيم"],
  ["/fund/admin/void", "إلغاء دفعة من صندوق المخيم"],
  ["/admin/area-delegates", "تعديل مناديب المناطق"],
  ["/admin/camp-assets", "إجراء على صندوق الأمانات"],
  ["/admin/aid-lookup", "إجراء على كشوف استعلام المستفيدين"],
  ["/admin/family-intake", "إجراء على طلبات تسجيل الأسر"],
  ["/admin/family-updates", "إجراء على طلبات تحديث بيانات الأسر"],
  ["/winter/admin/", "إجراء على طلبات الشتاء"],
  ["/support/update", "تحديث طلب دعم فني"],
  ["/support/reply", "رد على طلب دعم فني"],
  ["/support/status", "تغيير حالة طلب دعم فني"],
  ["/support/devices/revoke", "إلغاء أجهزة أحد الأهالي"],
  ["/sync/admin/trash/purge", "حذف نهائي من سلة المهملات"],
  ["/sync/admin/trash/restore", "استعادة من سلة المهملات"],
  ["/sync/admin/recovery/", "استعادة بيانات"],
  ["/auth/display-accounts", "إنشاء حساب مستخدم جديد"],
  ["/auth/display-account", "تعديل حالة حساب"],
  ["/auth/display-role", "تغيير دور حساب"],
  ["/api/employment-survey/", "إجراء على استبيان التشغيل"],
  ["/auth/display-permissions", "تغيير صلاحيات حساب"],
  ["/auth/display-emergency-lock", "قفل/فتح حساب طارئ"],
  ["/auth/display-revoke-session", "إنهاء جلسة حساب"],
  ["/wa/admin", "إجراء على واتساب الآلي"],
  ["/wa-bot/", "إجراء على واتساب الآلي"],
  ["/staff/contributions", "تسجيل مساهمة"]
];
function labelFor(path) { for (const [p, l] of LABELS) if (path === p || path.startsWith(p)) return l; return "إجراء إداري"; }

const s = (v, n = 300) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const HEAD = /^\s*رب\s*ال[اأ]سر[ةه]\s*$/;
function personLabel(d) {
  if (!d || typeof d !== "object") return { fam: "", name: "", head: false };
  const fam = s(d["اسم رب الأسرة"], 120), name = s(d["اسم الفرد"], 120);
  const head = HEAD.test(String(d["صلة القرابة"] || "")) || (!!fam && fam === name);
  return { fam, name, head };
}
const SKIP_FIELDS = new Set(["#", "__syncId", "__syncVersion", "updatedAt", "حالة اكتمال بيانات الأسرة"]);
function fieldDiff(before, after) {
  const out = [];
  const keys = new Set([...Object.keys(before || {}), ...Object.keys(after || {})]);
  for (const k of keys) {
    if (SKIP_FIELDS.has(k)) continue;
    const a = s(before?.[k], 400), b = s(after?.[k], 400);
    if (a !== b) out.push({ field: k, before: a, after: b });
  }
  return out.slice(0, 60);
}
function describeRecord(op, recordId, before, after) {
  if (recordId.startsWith("dist:")) {
    const d = after || before || {};
    const who = s(d.beneficiaryName || d.familyName, 120), what = s(d.type, 80);
    const title = op === "delete" ? "حذف سجل توزيع" : before ? "تعديل سجل توزيع" : "تسجيل توزيع جديد";
    return { title, summary: `${title}: ${what || "مساعدة"}${who ? " — " + who : ""}`, fields: op === "delete" ? [] : fieldDiff(before, after) };
  }
  const p = personLabel(after || before);
  const famTxt = p.fam ? `عائلة «${p.fam}»` : "عائلة";
  if (op === "delete") {
    const title = p.head ? "حذف عائلة" : "حذف فرد";
    return { title, summary: p.head ? `حذف ${famTxt}` : `حذف الفرد «${p.name}» من ${famTxt}`, fields: [] };
  }
  if (!before) {
    const title = p.head ? "إضافة عائلة جديدة" : "إضافة فرد";
    return { title, summary: p.head ? `إضافة ${famTxt}` : `إضافة الفرد «${p.name}» إلى ${famTxt}`, fields: fieldDiff({}, after) };
  }
  const fields = fieldDiff(before, after);
  const list = fields.slice(0, 4).map(x => x.field).join("، ") + (fields.length > 4 ? ` و${fields.length - 4} أخرى` : "");
  return { title: "تعديل بيانات", summary: `تعديل بيانات «${p.name || p.fam}»${p.head ? "" : " من " + famTxt}${list ? ": " + list : ""}`, fields };
}
async function serverRow(env, recordId) {
  const r = await env.DB.prepare(`SELECT data_json,version,deleted FROM sync_records WHERE record_id=?`).bind(recordId).first();
  if (!r) return null;
  let data = null; try { data = JSON.parse(r.data_json || "null"); } catch {}
  return { data, version: Number(r.version || 0), deleted: Number(r.deleted) === 1 };
}

export async function managerSessionIfAny(request, env) {
  const auth = String(request.headers.get("Authorization") || "");
  if (!auth.startsWith("Bearer ")) return null;
  const sess = await D.displaySession(request, env);
  return sess.ok && sess.role === "manager" ? sess : null;
}

/* Hold a manager's write. Record changes (families, people, distributions) are held one per record,
   and a later change of the same record replaces the earlier one, so the main account decides once. */
export async function captureManagerRequest(request, env, sess, path) {
  const { json, now, logDisplayActivity } = D;
  if (DENY.has(path)) return json({ ok: false, code: "MANAGER_DENIED", error: DENY.get(path) }, 403);
  await approvalsSchema(env);
  const deviceId = s(request.headers.get("X-Device-Id"), 120);
  let body = null, raw = "";
  try { raw = await request.text(); body = raw ? JSON.parse(raw) : {}; } catch { return json({ ok: false, error: "بيانات الطلب غير صالحة" }, 400); }
  if (raw.length > 900000) return json({ ok: false, error: "الطلب كبير جداً للموافقة" }, 413);
  const t = now();
  if (path === "/sync/push") {
    const changes = Array.isArray(body.changes) ? body.changes.slice(0, 200) : [];
    const accepted = [], skipped = [], groups = new Map();
    const pendingWith = async rid => (await env.DB.prepare(`SELECT id,kind,operation,record_id,body_json FROM manager_requests WHERE account_id=? AND status='pending' AND (record_id=? OR body_json LIKE ?) ORDER BY id DESC`).bind(sess.accountId, rid, `%"recordId":"${rid}"%`).all()).results || [];
    for (const c of changes) {
      const recordId = s(c?.recordId, 200), op = c?.operation === "delete" ? "delete" : "upsert";
      if (!/^(r-|dist:)[A-Za-z0-9_:.\-]{1,190}$/.test(recordId)) { skipped.push({ opId: c?.opId || null, reason: "معرّف غير صالح" }); continue; }
      const kind = recordId.startsWith("dist:") ? "dist" : "record";
      const srv = await serverRow(env, recordId);
      const before = srv && !srv.deleted ? srv.data : null;
      accepted.push({ opId: c.opId, recordId, operation: op, version: 0, pendingApproval: true });
      if (op === "delete") {
        // A delete replaces whatever this manager still has waiting for the same record.
        for (const row of await pendingWith(recordId)) {
          let others = [];
          try { others = (JSON.parse(row.body_json || "{}").changes || []).filter(x => x.recordId !== recordId); } catch {}
          if (!others.length) await env.DB.prepare(`UPDATE manager_requests SET status='withdrawn',updated_at=?,decided_at=? WHERE id=?`).bind(t, t, Number(row.id)).run();
        }
        if (!before) continue; // it only existed as a held addition: withdrawing it is enough
        const change = { ...c, recordId, operation: "delete", explicitDelete: true, baseVersion: Number(srv.version || 0) }; delete change.data;
        const key = kind === "record" ? "del|" + (s(before["رقم هوية الأسرة"], 40) || s(before["اسم رب الأسرة"], 120)) : "one|" + recordId;
        if (!groups.has(key)) groups.set(key, { kind, op: "delete", items: [] });
        groups.get(key).items.push({ change, before, recordId });
        continue;
      }
      const change = { ...c, recordId, operation: "upsert", baseVersion: Number(srv?.version || 0) };
      const existing = (await pendingWith(recordId)).find(x => x.record_id === recordId && x.operation === "upsert");
      groups.set("one|" + recordId + "|" + (existing ? existing.id : "new"), { kind, op: "upsert", existing, items: [{ change, before, recordId, after: c.data }] });
    }
    for (const g of groups.values()) {
      const first = g.items[0];
      let d;
      if (g.op === "delete" && g.kind === "record" && g.items.length > 1) {
        const head = g.items.find(x => personLabel(x.before).head), p = personLabel((head || first).before);
        d = head
          ? { title: "حذف عائلة", summary: `حذف عائلة «${p.fam}» وجميع أفرادها (${g.items.length} سجل)` }
          : { title: "حذف أفراد", summary: `حذف ${g.items.length} أفراد من عائلة «${p.fam}»: ${g.items.map(x => personLabel(x.before).name).slice(0, 5).join("، ")}` };
        d.fields = [];
      } else d = describeRecord(g.op, first.recordId, first.before, g.op === "delete" ? null : first.after);
      const details = JSON.stringify({ before: first.before, after: g.op === "delete" ? null : first.after, fields: d.fields || [], members: g.items.length > 1 ? g.items.map(x => ({ name: personLabel(x.before).name, relation: s(x.before?.["صلة القرابة"], 40), id: s(x.before?.["رقم هوية الفرد"], 20) })) : undefined });
      const reqBody = JSON.stringify({ deviceId: "manager:" + sess.username, changes: g.items.map(x => x.change), scope: g.kind === "dist" ? "distributions" : undefined });
      if (g.existing) {
        await env.DB.prepare(`UPDATE manager_requests SET body_json=?,title=?,summary=?,details_json=?,device_id=?,updated_at=? WHERE id=?`).bind(reqBody, d.title, d.summary, details, deviceId, t, Number(g.existing.id)).run();
      } else {
        await env.DB.prepare(`INSERT INTO manager_requests(account_id,username,full_name,device_id,method,path,body_json,kind,record_id,operation,title,summary,details_json,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,'pending',?,?)`).bind(sess.accountId, sess.username, sess.fullName, deviceId, "POST", path, reqBody, g.kind, first.recordId, g.op, d.title, d.summary, details, t, t).run();
      }
    }
    if (groups.size) await logDisplayActivity(env, sess.accountId, sess.username, "طلب موافقة", [...groups.values()].length === 1 ? "طلب واحد بانتظار موافقة الإدارة" : `${groups.size} طلبات بانتظار موافقة الإدارة`, deviceId);
    return json({ ok: true, pendingApproval: true, accepted, conflicts: [], skipped, message: "التعديلات بانتظار موافقة الإدارة" });
  }
  let title = labelFor(path);
  let summary = title;
  const hint = s(body?.title || body?.name || body?.fullName || body?.familyName || body?.subject || "", 120);
  if (hint) summary += " — " + hint;
  if (path === "/auth/display-accounts" || path === "/auth/display-account" || path === "/auth/display-role" || path === "/auth/display-permissions" || path === "/auth/display-emergency-lock" || path === "/auth/display-revoke-session") {
    const held = await holdAccountRequest(env, path, body);
    if (held.error) return json({ ok: false, error: held.error }, 400);
    body = held.body; raw = JSON.stringify(body); title = held.title; summary = held.summary;
  }
  const res = await env.DB.prepare(`INSERT INTO manager_requests(account_id,username,full_name,device_id,method,path,body_json,kind,title,summary,details_json,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,'action',?,?,?,'pending',?,?)`).bind(sess.accountId, sess.username, sess.fullName, deviceId, request.method, path + (new URL(request.url).search || ""), raw, title, summary, JSON.stringify({ body: redactBody(body) }), t, t).run();
  await logDisplayActivity(env, sess.accountId, sess.username, "طلب موافقة", summary, deviceId);
  return json({ ok: false, pendingApproval: true, code: "PENDING_APPROVAL", approvalId: Number(res.meta?.last_row_id || 0), error: `تم إرسال طلبك للإدارة للموافقة: ${title}` }, 202);
}
/* Account requests: a password is hashed here, before it is stored, so the queue never holds it. */
async function holdAccountRequest(env, path, body) {
  const b = { ...(body || {}) };
  const acct = b.id ? await env.DB.prepare(`SELECT id,full_name,username,role FROM display_accounts WHERE id=?`).bind(Number(b.id)).first() : null;
  const who = acct ? `«${s(acct.full_name, 80) || acct.username}» (${acct.username})` : "";
  if (b.id && (!acct || acct.role === "admin")) return { error: "الحساب غير موجود" };
  let title = labelFor(path), summary = title;
  if (path === "/auth/display-accounts") {
    const fullName = s(b.fullName, 200), username = s(b.username, 120).toLowerCase(), password = String(b.password || "");
    if (fullName.length < 3 || username.length < 3 || password.length < 6) return { error: "أدخل الاسم الرباعي واسم مستخدم من 3 أحرف على الأقل وكلمة مرور من 6 أحرف على الأقل" };
    if (!/^[a-zA-Z0-9._-]+$/.test(username)) return { error: "اسم المستخدم يجب أن يحتوي على أحرف إنجليزية وأرقام و . _ - فقط" };
    if (await env.DB.prepare(`SELECT id FROM display_accounts WHERE username=? LIMIT 1`).bind(username).first()) return { error: "اسم المستخدم مستخدم بالفعل" };
    title = "إنشاء حساب مستخدم جديد"; summary = `إنشاء حساب «${fullName}» باسم المستخدم ${username}`;
    b.fullName = fullName; b.username = username;
  } else if (path === "/auth/display-account") {
    const enabled = b.enabled === true;
    title = b.password ? "تغيير كلمة مرور حساب" : enabled ? "تفعيل حساب" : "إيقاف حساب";
    summary = `${title}: ${who}`;
    if (b.password && String(b.password).length < 6) return { error: "كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل" };
  } else if (path === "/auth/display-role") {
    title = "تغيير دور حساب"; summary = `${b.role === "manager" ? "تعيين" : "إلغاء تعيين"} ${who} ${b.role === "manager" ? "مديراً للمخيم" : "من إدارة المخيم"}`;
  } else if (path === "/auth/display-permissions") {
    title = "تغيير صلاحيات حساب"; summary = `${title}: ${who}`;
  } else if (path === "/auth/display-emergency-lock") {
    title = b.locked === true ? "قفل حساب" : "فتح قفل حساب"; summary = `${title}: ${who}`;
  } else if (path === "/auth/display-revoke-session") {
    title = "إنهاء جلسة حساب"; summary = `${title}: ${who}`;
  }
  if (b.password) {
    const salt = D.randomToken();
    b.passwordSalt = salt; b.passwordHash = await D.makePasswordHash(salt, String(b.password));
    delete b.password;
  }
  return { body: b, title, summary };
}
function redactBody(b) {
  if (!b || typeof b !== "object") return b;
  const o = Array.isArray(b) ? [] : {};
  for (const [k, v] of Object.entries(b)) o[k] = /pass|token|secret/i.test(k) ? "••••" : (v && typeof v === "object" ? redactBody(v) : v);
  return o;
}

function rowOut(r, full) {
  let details = null; if (full) { try { details = JSON.parse(r.details_json || "null"); } catch {} }
  let result = null; try { result = JSON.parse(r.result_json || "null"); } catch {}
  return { id: Number(r.id), accountId: Number(r.account_id), username: r.username, fullName: r.full_name, kind: r.kind, recordId: r.record_id, operation: r.operation, title: r.title, summary: r.summary, status: r.status, createdAt: Number(r.created_at), updatedAt: Number(r.updated_at), decidedAt: r.decided_at ? Number(r.decided_at) : null, decidedBy: r.decided_by || "", note: r.decision_note || "", details, result };
}

async function requireAdmin(request, env) {
  const a = D.requireAuth(request, env); if (!a.ok) return { error: D.json({ ok: false, error: a.error }, 401) };
  const sess = await D.displaySession(request, env);
  if (!sess.ok || sess.role !== "admin") return { error: D.json({ ok: false, error: "متاح من الحساب الرئيسي فقط", code: "ADMIN_ONLY" }, 403) };
  return { sess, deviceId: a.deviceId };
}

export async function approvalsRoute(request, env, url) {
  const { json } = D;
  const p = url.pathname;
  if (p === "/admin/approvals" && request.method === "GET") {
    const g = await requireAdmin(request, env); if (g.error) return g.error;
    await approvalsSchema(env);
    const st = url.searchParams.get("status") || "pending";
    const limit = Math.min(200, Math.max(1, Number(url.searchParams.get("limit") || 100)));
    const r = st === "pending"
      ? await env.DB.prepare(`SELECT * FROM manager_requests WHERE status='pending' ORDER BY id DESC LIMIT ?`).bind(limit).all()
      : await env.DB.prepare(`SELECT * FROM manager_requests WHERE status!='pending' ORDER BY COALESCE(decided_at,updated_at) DESC LIMIT ?`).bind(limit).all();
    const c = await env.DB.prepare(`SELECT COUNT(*) n FROM manager_requests WHERE status='pending'`).first();
    return json({ ok: true, items: (r.results || []).map(x => rowOut(x, true)), pending: Number(c?.n || 0) });
  }
  if (p === "/admin/approvals/decide" && request.method === "POST") {
    const g = await requireAdmin(request, env); if (g.error) return g.error;
    await approvalsSchema(env);
    let body; try { body = await request.json(); } catch { return json({ ok: false, error: "JSON غير صالح" }, 400); }
    const ids = (Array.isArray(body.ids) ? body.ids : [body.id]).map(Number).filter(x => x > 0).slice(0, 50);
    const decision = body.decision === "approve" ? "approve" : body.decision === "reject" ? "reject" : "";
    if (!ids.length || !decision) return json({ ok: false, error: "الطلب أو القرار غير محدد" }, 400);
    const results = [];
    for (const id of ids) results.push(await decideOne(request, env, g, id, decision, body.force === true, s(body.note, 300)));
    return json({ ok: results.every(x => x.ok), results });
  }
  if (p === "/auth/print-request") {
    // Any account other than the main one asks the main account for permission to print statements.
    const a = D.requireAuth(request, env); if (!a.ok) return json({ ok: false, error: a.error }, 401);
    const sess = await D.displaySession(request, env);
    if (!sess.ok) return json({ ok: false, error: sess.error, code: sess.code }, 401);
    await approvalsSchema(env);
    const allowed = sess.role === "admin" || sess.permissions?.print === true;
    const pend = await env.DB.prepare(`SELECT id,created_at FROM manager_requests WHERE account_id=? AND kind='print_access' AND status='pending' ORDER BY id DESC LIMIT 1`).bind(sess.accountId).first();
    if (request.method === "GET") return json({ ok: true, canPrint: allowed, pending: !!pend, requestedAt: pend ? Number(pend.created_at) : null });
    if (request.method !== "POST") return json({ ok: false, error: "طريقة غير مدعومة" }, 405);
    if (allowed) return json({ ok: true, canPrint: true, pending: false });
    if (pend) return json({ ok: true, canPrint: false, pending: true, already: true, requestedAt: Number(pend.created_at) });
    let body = {}; try { body = await request.json(); } catch {}
    const note = s(body?.note, 300), t = D.now(), deviceId = s(request.headers.get("X-Device-Id"), 120);
    const summary = `طلب إذن طباعة الكشوفات من ${sess.fullName || sess.username} (${sess.username})${note ? " — " + note : ""}`;
    await env.DB.prepare(`INSERT INTO manager_requests(account_id,username,full_name,device_id,method,path,body_json,kind,title,summary,details_json,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,'print_access',?,?,?,'pending',?,?)`).bind(sess.accountId, sess.username, sess.fullName, deviceId, "POST", p, "{}", "طلب إذن الطباعة", summary, JSON.stringify({ note, role: sess.role }), t, t).run();
    await D.logDisplayActivity(env, sess.accountId, sess.username, "طلب إذن الطباعة", note || "بانتظار موافقة الإدارة", deviceId);
    return json({ ok: true, canPrint: false, pending: true, requestedAt: t });
  }
  if (p === "/manager/requests" && request.method === "GET") {
    const a = D.requireAuth(request, env); if (!a.ok) return json({ ok: false, error: a.error }, 401);
    const sess = await D.displaySession(request, env);
    if (!sess.ok || sess.role !== "manager") return json({ ok: false, error: "متاح لمدير المخيم فقط" }, 403);
    await approvalsSchema(env);
    const pend = await env.DB.prepare(`SELECT id,kind,record_id,operation,body_json,title,summary,status,created_at,updated_at FROM manager_requests WHERE account_id=? AND status='pending' ORDER BY id ASC LIMIT 500`).bind(sess.accountId).all();
    const recent = await env.DB.prepare(`SELECT * FROM manager_requests WHERE account_id=? ORDER BY updated_at DESC LIMIT 60`).bind(sess.accountId).all();
    const overlay = [];
    for (const r of pend.results || []) {
      if (r.kind !== "record") continue;
      try { for (const c of JSON.parse(r.body_json || "{}").changes || []) overlay.push({ recordId: c.recordId, operation: c.operation, data: c.data || null }); } catch {}
    }
    return json({ ok: true, overlay, items: (recent.results || []).map(x => rowOut(x, false)), sig: await managerSig(env, sess.accountId) });
  }
  return null;
}

export async function managerSig(env, accountId) {
  await approvalsSchema(env);
  const r = await env.DB.prepare(`SELECT COUNT(*) n, MAX(updated_at) m, SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END) p FROM manager_requests WHERE account_id=?`).bind(accountId).first();
  return `${Number(r?.n || 0)}.${Number(r?.m || 0)}.${Number(r?.p || 0)}`;
}
export async function pendingApprovalsCount(env) {
  await approvalsSchema(env);
  const r = await env.DB.prepare(`SELECT COUNT(*) n FROM manager_requests WHERE status='pending'`).first();
  return Number(r?.n || 0);
}

async function decideOne(request, env, g, id, decision, force, note) {
  const { now, logDisplayActivity, setMeta, getMeta } = D;
  const r = await env.DB.prepare(`SELECT * FROM manager_requests WHERE id=?`).bind(id).first();
  if (!r) return { id, ok: false, error: "الطلب غير موجود" };
  if (r.status !== "pending") return { id, ok: false, error: "تم البت في هذا الطلب سابقاً", status: r.status };
  const t = now(), who = g.sess.username;
  if (decision === "reject") {
    await env.DB.prepare(`UPDATE manager_requests SET status='rejected',decided_at=?,decided_by=?,decision_note=?,updated_at=? WHERE id=? AND status='pending'`).bind(t, who, note, t, id).run();
    // Distributions follow a change log, so put the server's own copy back into it: the manager's
    // device then replaces its held copy with the original. Family records follow the full copy.
    if (r.kind === "dist") await reEmit(env, r.record_id, id);
    await logDisplayActivity(env, g.sess.accountId, who, "رفض طلب مدير المخيم", s(r.summary, 300), g.deviceId);
    return { id, ok: true, status: "rejected" };
  }
  if (r.kind === "print_access") {
    // Approving turns the account's print permission on; the main account can turn it off again at any time.
    const acct = await env.DB.prepare(`SELECT id,username,permissions_json FROM display_accounts WHERE id=? AND role!='admin'`).bind(Number(r.account_id)).first();
    if (!acct) return { id, ok: false, error: "الحساب غير موجود" };
    let perms = {}; try { perms = JSON.parse(acct.permissions_json || "{}") || {}; } catch {}
    perms = { ...D.normalizePermissions(perms), print: true };
    await env.DB.prepare(`UPDATE display_accounts SET permissions_json=?,updated_at=? WHERE id=?`).bind(JSON.stringify(perms), t, Number(acct.id)).run();
    await env.DB.prepare(`UPDATE manager_requests SET status='approved',decided_at=?,decided_by=?,decision_note=?,result_json=?,updated_at=? WHERE id=?`).bind(t, who, note, JSON.stringify({ ok: true }), t, id).run();
    await logDisplayActivity(env, Number(acct.id), acct.username, "منح إذن الطباعة", "تمت الموافقة من الحساب الرئيسي", g.deviceId);
    return { id, ok: true, status: "approved" };
  }
  let reqBody = r.body_json || "";
  if (r.kind !== "action" && force) {
    try { const b = JSON.parse(reqBody); for (const c of b.changes) { const srv = await serverRow(env, c.recordId); c.baseVersion = Number(srv?.version || 0); } reqBody = JSON.stringify(b); } catch {}
  }
  const origin = new URL(request.url).origin;
  const headers = { "Content-Type": "application/json", "Authorization": request.headers.get("Authorization") || "", "X-Device-Id": request.headers.get("X-Device-Id") || "" };
  let res, out = null;
  try {
    res = await D.route(new Request(origin + r.path, { method: r.method || "POST", headers, body: r.method === "GET" ? undefined : reqBody }), env);
    try { out = await res.json(); } catch { out = null; }
  } catch (e) { out = { ok: false, error: String(e?.message || e) }; res = { ok: false, status: 500 }; }
  if (r.kind !== "action") {
    const list = JSON.parse(reqBody).changes || [];
    const okIds = new Set((out?.accepted || []).map(x => typeof x === "string" ? x : x.opId));
    const ok = list.length > 0 && list.every(c => okIds.has(c.opId));
    if (!ok) {
      const conflict = (out?.conflicts || []).find(x => list.some(c => c.opId === x.opId));
      if (conflict?.code === "DUPLICATE_ID") return { id, ok: false, code: conflict.code, error: conflict.reason };
      if (conflict) return { id, ok: false, code: "CONFLICT", error: "تغيّر هذا السجل على الخادم بعد طلب المدير. يمكنك اعتماد طلب المدير فوق النسخة الحالية أو رفضه.", conflict: true };
      return { id, ok: false, error: out?.error || "تعذر تنفيذ الطلب" };
    }
  } else if (!res.ok || out?.ok === false) {
    await env.DB.prepare(`UPDATE manager_requests SET result_json=?,updated_at=? WHERE id=?`).bind(JSON.stringify({ error: s(out?.error || ("HTTP " + res.status), 300) }), t, id).run();
    return { id, ok: false, error: out?.error || "تعذر تنفيذ الطلب" };
  }
  await env.DB.prepare(`UPDATE manager_requests SET status='approved',decided_at=?,decided_by=?,decision_note=?,result_json=?,updated_at=? WHERE id=?`).bind(t, who, note, JSON.stringify({ ok: true }), t, id).run();
  await logDisplayActivity(env, g.sess.accountId, who, "اعتماد طلب مدير المخيم", s(r.summary, 300), g.deviceId);
  return { id, ok: true, status: "approved" };
}

async function reEmit(env, recordId, reqId) {
  const { now, setMeta } = D;
  const srv = await serverRow(env, recordId), t = now();
  const live = srv && !srv.deleted;
  await env.DB.prepare(`INSERT OR IGNORE INTO sync_changes(op_id,record_id,operation,data_json,updated_at,version,device_id,created_at) VALUES(?,?,?,?,?,?,?,?)`).bind(`manager-reject-${reqId}-${t}`, recordId, live ? "upsert" : "delete", live ? JSON.stringify(srv.data) : null, t, Number(srv?.version || 0), "manager-reject", t).run();
  const latest = await env.DB.prepare("SELECT seq FROM sync_changes ORDER BY seq DESC LIMIT 1").first();
  await setMeta(env, "latest_seq", Number(latest?.seq || 0));
}
