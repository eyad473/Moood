const BASE = "/api/employment-survey";
const STATUSES = new Set("gaza ramallah international local private daily business self retired stopped unemployed deceased unknown other".split(" "));
const WORK = new Set("gaza ramallah international local private daily business self retired other".split(" "));
const INCOMES = new Set("full partial irregular suspended variable unknown".split(" "));
const SCHEMA = [
  "CREATE TABLE IF NOT EXISTS employment_roster (id TEXT PRIMARY KEY, seq INTEGER UNIQUE NOT NULL, name TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS employment_reviewers (id TEXT PRIMARY KEY, name TEXT NOT NULL, token_hash TEXT UNIQUE)",
  "CREATE TABLE IF NOT EXISTS employment_reviews (reviewer TEXT NOT NULL REFERENCES employment_reviewers(id), family TEXT NOT NULL REFERENCES employment_roster(id), status TEXT NOT NULL, income TEXT NOT NULL, detail TEXT NOT NULL, rev INTEGER NOT NULL, mutation TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY (reviewer, family))",
];
class SurveyError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const response = (body, status = 200) => Response.json(body, {
  status, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
});
const rows = async (statement) => (await statement.all()).results;
const clean = (value) => typeof value === "string" ? value.trim() : "";
async function body(request, limit) {
  const reader = request.body?.getReader();
  if (!reader) throw new SurveyError(400, "الطلب فارغ");
  const decoder = new TextDecoder();
  let length = 0, text = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > limit) {
      await reader.cancel();
      throw new SurveyError(413, "الطلب أكبر من الحد المسموح");
    }
    text += decoder.decode(value, { stream: true });
  }
  try {
    const data = JSON.parse(text + decoder.decode());
    if (data && typeof data === "object" && !Array.isArray(data)) return data;
  } catch {}
  throw new SurveyError(400, "صيغة الطلب غير صالحة");
}
async function digest(token) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, "0")).join("");
}
const isId = (id) => /^ABO\d{4}$/.test(id);
const isSlot = (id) => /^r[1-6]$/.test(id);
const tokenOf = (request) => request.headers.get("Authorization")?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];

const TARGET = 145;

async function moodFamilies(db, request) {
  const source = await rows(db.prepare(`SELECT
    json_extract(data_json, '$."رقم هوية الأسرة"') AS household,
    COALESCE(NULLIF(TRIM(json_extract(data_json, '$."اسم رب الأسرة"')), ''),
      NULLIF(TRIM(json_extract(data_json, '$."اسم رب الاسرة"')), ''),
      NULLIF(TRIM(json_extract(data_json, '$."اسم رب العائلة"')), '')) AS name,
    json_extract(data_json, '$."داخل/خارج المخيم"') AS residence
    FROM sync_records WHERE deleted=0 AND record_id >= 'r-' AND record_id < 'r.' AND record_id LIKE 'r-%' AND json_valid(data_json)
    ORDER BY updated_at DESC, record_id`));
  const grouped = new Map();
  for (const record of source) {
    const id = String(record.household ?? '').trim()
      .replace(/[٠-٩]/g, n => String(n.charCodeAt(0) - 1632))
      .replace(/[۰-۹]/g, n => String(n.charCodeAt(0) - 1776));
    if (!/^\d{9}$/.test(id)) continue;
    const family = grouped.get(id) || { name: '', inside: false, outside: false };
    const residence = clean(record.residence);
    if (residence === 'داخل المخيم') family.inside = true;
    if (residence === 'خارج المخيم') family.outside = true;
    const name = clean(record.name);
    if (name && name.length <= 180 && (!family.name || residence === 'داخل المخيم' && !family.namedInside)) {
      family.name = name;
      family.namedInside = residence === 'داخل المخيم';
    }
    grouped.set(id, family);
  }
  const secret = request.headers.get('Authorization');
  const candidates = await Promise.all([...grouped.entries()]
    .filter(([,family]) => family.inside && !family.outside && family.name)
    .map(async ([id,family]) => ({
      selection: await digest(secret + ':employment-roster:' + id),
      name: family.name,
    })));
  return candidates.sort((a,b) => a.name.localeCompare(b.name,'ar') || a.selection.localeCompare(b.selection));
}

async function initialize(db, request, payload) {
  const { selected, reviewers } = payload;
  if (!Array.isArray(selected) || selected.length !== TARGET || new Set(selected).size !== TARGET ||
      selected.some(value => typeof value !== 'string' || !/^[a-f0-9]{64}$/.test(value)) ||
      !Array.isArray(reviewers) || reviewers.length !== 6) {
    throw new SurveyError(400, "اختر 145 أسرة وأدخل أسماء الأعضاء الستة");
  }
  for (const [i, r] of reviewers.entries()) {
    if (!r || r.id !== 'r' + (i + 1) || !clean(r.name) || clean(r.name).length > 180) {
      throw new SurveyError(400, "تحقق من خانات أعضاء الإدارة وأسمائهم");
    }
  }
  if (new Set(reviewers.map(r => clean(r.name))).size !== 6) {
    throw new SurveyError(400, "توجد أسماء أعضاء مكررة");
  }
  if (await db.prepare("SELECT id FROM employment_roster LIMIT 1").first()) {
    throw new SurveyError(409, "الكشف مفعّل بالفعل");
  }
  const requested = new Set(selected);
  const chosen = (await moodFamilies(db, request)).filter(f => requested.has(f.selection));
  if (chosen.length !== TARGET) throw new SurveyError(409, "تغيّر كشف المقيمين. حدّث الصفحة وراجع الاختيار.");
  const families = chosen.map((family, i) => ({ id: "ABO" + String(i + 1).padStart(4,"0"), seq: i + 1, name: family.name }));
  const statements = [];
  for (let i = 0; i < families.length; i += 25) {
    const chunk = families.slice(i, i + 25);
    const placeholders = chunk.map(() => "(?,?,?)").join(",");
    statements.push(db.prepare("INSERT INTO employment_roster VALUES " + placeholders)
      .bind(...chunk.flatMap(f => [f.id, f.seq, clean(f.name)])));
  }
  for (const r of reviewers) {
    statements.push(db.prepare("INSERT INTO employment_reviewers (id,name) VALUES (?,?)").bind(r.id,clean(r.name)));
  }
  await db.batch(statements);
}
async function admin(request, db, action) {
  if (action === "roster" && request.method === "GET") {
    if (await db.prepare("SELECT id FROM employment_roster LIMIT 1").first()) {
      throw new SurveyError(409, "الكشف مفعّل بالفعل");
    }
    return response({ candidates: await moodFamilies(db, request), target: TARGET });
  }
  if (action === "initialize" && request.method === "POST") {
    await initialize(db, request, await body(request, 24_000));
    return response({ ok: true }, 201);
  }
  if (action === "link" && request.method === "POST") {
    const { id } = await body(request, 1024);
    if (!isSlot(id)) throw new SurveyError(400, "العضو غير صالح");
    const token = crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "");
    const saved = await db.prepare("UPDATE employment_reviewers SET token_hash=? WHERE id=?").bind(await digest(token),id).run();
    if (!saved.meta.changes) throw new SurveyError(404, "العضو غير موجود");
    return response({ token });
  }
  if (!action && request.method === "GET") {
    const [reviewers, families, reviews] = await db.batch([
      db.prepare("SELECT id,name,token_hash IS NOT NULL AS linked FROM employment_reviewers ORDER BY id"),
      db.prepare("SELECT * FROM employment_roster ORDER BY seq"),
      db.prepare("SELECT reviewer,family,status,income,detail,updated FROM employment_reviews ORDER BY updated DESC"),
    ]);
    return response({ reviewers: reviewers.results, families: families.results, reviews: reviews.results });
  }
  return response({ error: "المسار غير متاح" }, 404);
}
async function save(request, db, reviewer) {
  const { family, status, income, detail, rev, mutation } = await body(request, 2048);
  if (!isId(family) || !STATUSES.has(status) || (income !== "" && (!WORK.has(status) || !INCOMES.has(income))) ||
      typeof detail !== "string" || detail.length > 160 || (status === "other" ? !clean(detail) : detail !== "") ||
      !Number.isSafeInteger(rev) || rev < 0 || !/^[\da-f-]{36}$/i.test(mutation)) {
    throw new SurveyError(400, "تحقق من الحالة والتفاصيل المدخلة");
  }
  const [result] = await db.batch([
    db.prepare(`INSERT INTO employment_reviews (reviewer,family,status,income,detail,rev,mutation,updated)
      SELECT ?,id,?,?,?,?,?,? FROM employment_roster WHERE id=? AND
      (?=0 OR EXISTS(SELECT 1 FROM employment_reviews WHERE reviewer=? AND family=?))
      ON CONFLICT(reviewer,family) DO UPDATE SET status=excluded.status,income=excluded.income,detail=excluded.detail,
      rev=employment_reviews.rev+1,mutation=excluded.mutation,updated=excluded.updated
      WHERE employment_reviews.rev=? AND employment_reviews.mutation<>excluded.mutation`)
      .bind(reviewer,status,income,clean(detail),1,mutation,Date.now(),family,rev,reviewer,family,rev),
    db.prepare("SELECT family,status,income,detail,rev,mutation,updated FROM employment_reviews WHERE reviewer=? AND family=?").bind(reviewer,family),
  ]).then(([, current]) => current.results);
  if (!result) throw new SurveyError(404, "الأسرة غير موجودة");
  return response({ record: result }, result.mutation === mutation ? 200 : 409);
}
export async function employmentSurvey(request, env, verifyAdmin) {
  try {
    const route = new URL(request.url).pathname.slice(BASE.length).split("/").filter(Boolean);
    const [area, action, extra] = route;
    if (extra || !["admin", "work"].includes(area) || (area === "work" && action)) {
      return response({ error: "المسار غير متاح" }, 404);
    }
    if (area === "admin") {
      const session = await verifyAdmin(request, env);
      if (!session.ok || session.role !== "admin") throw new SurveyError(403, "يلزم الدخول إلى حساب مدير MOOD");
      await env.DB.batch(SCHEMA.map(sql => env.DB.prepare(sql)));
      return await admin(request, env.DB, action);
    }
    const token = tokenOf(request);
    if (!token) throw new SurveyError(401, "رابط العضو مطلوب");
    await env.DB.batch(SCHEMA.map(sql => env.DB.prepare(sql)));
    const tokenHash = await digest(token);
    const reviewer = await env.DB.prepare("SELECT id,name FROM employment_reviewers WHERE token_hash=?").bind(tokenHash).first();
    if (!reviewer) throw new SurveyError(401, "رمز العضو غير صالح أو تم استبداله");
    if (request.method === "POST") return await save(request, env.DB, reviewer.id);
    if (request.method !== "GET") return response({ error: "الطريقة غير متاحة" }, 405);
    return response({
      reviewer,
      families: await rows(env.DB.prepare("SELECT * FROM employment_roster ORDER BY seq")),
      reviews: await rows(env.DB.prepare("SELECT family,status,income,detail,rev,updated FROM employment_reviews WHERE reviewer=?").bind(reviewer.id)),
    });
  } catch (error) {
    if (error instanceof SurveyError) return response({ error: error.message }, error.status);
    console.error("employment_survey_failed", error?.name);
    return response({ error: "تعذر تنفيذ الطلب، حاول مرة ثانية" }, 503);
  }
}
