/* Detailed trail of what every account other than the main one does in the app: the sections it
   opens or is refused, what it clicks, searches and chooses, the messages it is shown, prints and
   print refusals. Devices send their events in small batches; only the main account reads them. */

let D = null;
export function trailInit(deps) { D = deps; }

let ready = false;
async function trailSchema(env) {
  if (ready) return;
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS user_trail (id INTEGER PRIMARY KEY AUTOINCREMENT,account_id INTEGER NOT NULL,username TEXT,at INTEGER NOT NULL,type TEXT NOT NULL,view TEXT,label TEXT,detail TEXT,app TEXT,device_id TEXT,created_at INTEGER NOT NULL)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_trail_account ON user_trail(account_id,id DESC)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_trail_at ON user_trail(at)`)
  ]);
  ready = true;
}

const TYPES = new Set(["view", "blocked", "click", "input", "search", "notice", "print", "print_denied", "print_request", "away", "back", "open", "modal"]);
const s = (v, n) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const KEEP_MS = 45 * 86400000;

export async function trailRoute(request, env, url) {
  const { json, now } = D;
  const p = url.pathname;
  if (p === "/auth/trail" && request.method === "POST") {
    const a = D.requireAuth(request, env); if (!a.ok) return json({ ok: false, error: a.error }, 401);
    const sess = await D.displaySession(request, env);
    if (!sess.ok) return json({ ok: false, error: sess.error, code: sess.code }, 401);
    if (sess.role === "admin") return json({ ok: true, stored: 0 });
    let body; try { body = await request.json(); } catch { return json({ ok: false, error: "JSON غير صالح" }, 400); }
    const t = now(), dev = s(request.headers.get("X-Device-Id"), 120), app = s(body?.app, 20) === "kashef" ? "kashef" : "camp";
    const events = (Array.isArray(body?.events) ? body.events : []).slice(0, 150).filter(e => TYPES.has(String(e?.type)));
    if (!events.length) return json({ ok: true, stored: 0 });
    await trailSchema(env);
    const stmts = events.map(e => {
      // a device clock may be off: keep its order, but never place an event in the future or long before it was sent
      const at = Math.min(t, Math.max(t - 7 * 86400000, Number(e.at) || t));
      return env.DB.prepare(`INSERT INTO user_trail(account_id,username,at,type,view,label,detail,app,device_id,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)`)
        .bind(sess.accountId, sess.username, at, String(e.type), s(e.view, 40), s(e.label, 160), s(e.detail, 300), app, dev, t);
    });
    if (Math.random() < 0.02) stmts.push(env.DB.prepare(`DELETE FROM user_trail WHERE at<?`).bind(t - KEEP_MS));
    await env.DB.batch(stmts);
    return json({ ok: true, stored: events.length });
  }
  if (p === "/admin/trail" && request.method === "GET") {
    const a = D.requireAuth(request, env); if (!a.ok) return json({ ok: false, error: a.error }, 401);
    const sess = await D.displaySession(request, env);
    if (!sess.ok || sess.role !== "admin") return json({ ok: false, error: "متاح من الحساب الرئيسي فقط", code: "ADMIN_ONLY" }, 403);
    await trailSchema(env);
    const id = Number(url.searchParams.get("accountId") || 0);
    const after = Number(url.searchParams.get("after") || 0), before = Number(url.searchParams.get("before") || 0);
    const limit = Math.min(1000, Math.max(1, Number(url.searchParams.get("limit") || 400)));
    if (!id) {
      // one line per account: when it last did something, and how much today
      const day = now() - 86400000;
      const r = await env.DB.prepare(`SELECT account_id, MAX(at) last_at, COUNT(*) n, SUM(CASE WHEN type IN ('blocked','print_denied') THEN 1 ELSE 0 END) refused FROM user_trail WHERE at>? GROUP BY account_id`).bind(day).all();
      return json({ ok: true, summary: (r.results || []).map(x => ({ accountId: Number(x.account_id), lastAt: Number(x.last_at), today: Number(x.n), refused: Number(x.refused || 0) })), serverTime: now() });
    }
    const where = after ? "AND id>?" : before ? "AND id<?" : "";
    const stmt = env.DB.prepare(`SELECT id,at,type,view,label,detail,app,device_id FROM user_trail WHERE account_id=? ${where} ORDER BY id DESC LIMIT ?`);
    const r = await (after ? stmt.bind(id, after, limit) : before ? stmt.bind(id, before, limit) : stmt.bind(id, limit)).all();
    return json({ ok: true, items: (r.results || []).map(x => ({ id: Number(x.id), at: Number(x.at), type: x.type, view: x.view || "", label: x.label || "", detail: x.detail || "", app: x.app || "camp", device: x.device_id || "" })), serverTime: now() });
  }
  return null;
}
