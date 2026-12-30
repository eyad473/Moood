export { FundLive } from "./fund-live.js";
import { WaLiveBase } from "./wa-live.js";
import { employmentSurvey } from "./employment-survey.js";
import { institutionClassifications, publicOverview } from "./institution-classifications.js";
import { palpayIngest, palpayInbox, palpayCandidates } from "./palpay-intake.js";
import { handleAiChat } from "./ai-assistant.js";
import { areaDelegates } from "./area-delegates.js";
import { campAssets } from "./camp-assets.js";
import { aidAdmin, aidPublic } from "./aid-lookup.js";
import { extrasInit, ensureExtras, touchSession, forgetSessionPush, supportDevices, supportRevokeDevices, supportReply, recordStaffReply, threadsFor, pushKey, pushSubscribe, pushUnsubscribe, notifyFamilyOfUpdate, notifyAnnouncement } from "./support-extras.js";
import { trailInit, trailRoute } from "./user-trail.js";
import { approvalsInit, approvalsRoute, managerSessionIfAny, managerPasses, captureManagerRequest, managerSig, pendingApprovalsCount } from "./manager-approvals.js";
import "./public/scripts/identity-rules.js"; // قاعدة عدم تكرار الهوية (globalThis.MooodIdentity) — نفس ملف الواجهة
import { waInit, waRoute, waSupportCreated, waSupportReply, waFundPayment, waFundVoided, waDistributions } from "./whatsapp-bot.js";

const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store"
};

const ALLOWED_ORIGIN = "*";

function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...JSON_HEADERS,
      "access-control-allow-origin": ALLOWED_ORIGIN,
      "access-control-allow-methods": "GET,POST,OPTIONS",
      "access-control-allow-headers": "Content-Type, Authorization, X-Device-Id, X-Support-Session, X-Winter-Token, X-Family-Update-Session",
      ...extra
    }
  });
}

function now() {
  return Date.now();
}

function cleanString(value, max = 200) {
  return String(value ?? "").trim().slice(0, max);
}

function requireAuth(request, env) {
  if (!env.SYNC_API_KEY) {
    return { ok: true, deviceId: cleanString(request.headers.get("X-Device-Id"), 120) };
  }
  const auth = request.headers.get("Authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (token !== env.SYNC_API_KEY) return { ok: false, error: "غير مصرح" };
  return { ok: true, deviceId: cleanString(request.headers.get("X-Device-Id"), 120) };
}

function validRecord(item) {
  if (!item || typeof item !== "object") return false;
  const id = cleanString(item.recordId, 200);
  if (!id) return false;
  const updatedAt = Number(item.updatedAt);
  return Number.isFinite(updatedAt) && updatedAt > 0;
}


async function hashText(text){const bytes=new TextEncoder().encode(String(text||""));const digest=await crypto.subtle.digest("SHA-256",bytes);return [...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,"0")).join("")}
function randomToken(){return crypto.randomUUID()+"-"+crypto.randomUUID()}

/* ===== V71: حساب رئيسي (Admin) + جلسات متعددة + تشفير PBKDF2 ===== */
const SESSION_MS = 1000 * 60 * 60 * 24 * 30;
const ADMIN_SESSION_MS = 1000 * 60 * 60 * 24 * 365; /* الحساب الرئيسي: جلسة سنة تتجدد مع الاستخدام */
const MAX_SESSIONS_PER_ACCOUNT = 25;
const PBKDF2_ITERATIONS = 100000;
function timingSafeEq(a, b) {
  a = String(a); b = String(b);
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
async function pbkdf2Hex(password, salt) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(String(password)), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(String(salt)), iterations: PBKDF2_ITERATIONS }, key, 256);
  return [...new Uint8Array(bits)].map(b => b.toString(16).padStart(2, "0")).join("");
}
async function makePasswordHash(salt, password) { return "p1:" + await pbkdf2Hex(password, salt); }
/* A camp manager's account request is held for approval with its password already hashed
   (the password itself is never stored); running the approved request uses that hash. */
function prehashedPassword(body) {
  const salt = String(body?.passwordSalt || ""), hash = String(body?.passwordHash || "");
  return /^[A-Za-z0-9_-]{16,128}$/.test(salt) && /^p1:[0-9a-f]{64}$/.test(hash) ? { salt, hash } : null;
}
async function verifyPassword(row, password) {
  const stored = String(row.password_hash || "");
  if (stored.startsWith("p1:")) return timingSafeEq(stored, await makePasswordHash(row.password_salt, password));
  return timingSafeEq(stored, await hashText(String(row.password_salt) + password)); // حسابات قديمة
}
function bearerToken(request) {
  const auth = request.headers.get("Authorization") || "";
  return auth.startsWith("Bearer ") ? auth.slice(7) : "";
}
async function createSession(env, accountId, token, deviceId, isAdmin = false, meta = {}) {
  const t = now(), ms = isAdmin ? ADMIN_SESSION_MS : SESSION_MS;
  await env.DB.prepare(`DELETE FROM auth_sessions WHERE expires_at<?`).bind(t).run();
  await env.DB.prepare(`INSERT INTO auth_sessions(token_hash,account_id,device_id,created_at,expires_at,last_seen_at,app,user_agent,state) VALUES(?,?,?,?,?,?,?,?,'active')`).bind(await hashText(token), accountId, cleanString(deviceId, 120), t, t + ms, t, cleanString(meta.app || "camp", 20), cleanString(meta.ua || "", 300)).run();
  await env.DB.prepare(`DELETE FROM auth_sessions WHERE account_id=? AND token_hash NOT IN (SELECT token_hash FROM auth_sessions WHERE account_id=? ORDER BY created_at DESC LIMIT ?)`).bind(accountId, accountId, MAX_SESSIONS_PER_ACCOUNT).run();
  return t + ms;
}

/* حساب رئيسي دائم من متغيرات سرية: ADMIN_USERNAME و ADMIN_PASSWORD (Secrets في Cloudflare).
   يُنشأ/يُحدَّث تلقائياً فقط عند تغيّر قيمتهما، فتغيير كلمة المرور من البرنامج يبقى فعّالاً. */
let seededAdminFp = "";
async function seedAdminFromEnv(env) {
  const u = cleanString(env.ADMIN_USERNAME, 120).toLowerCase(), p = String(env.ADMIN_PASSWORD || "");
  if (!u || p.length < 8 || !/^[a-zA-Z0-9._-]{3,}$/.test(u)) return;
  const fp = await hashText(u + "\n" + p);
  if (seededAdminFp === fp) return;
  await ensureAuthSchema(env);
  if (await getMeta(env, "admin_env_fp") !== fp) {
    const row = await env.DB.prepare(`SELECT id FROM display_accounts WHERE username=? LIMIT 1`).bind(u).first();
    const salt = randomToken(), ph = await makePasswordHash(salt, p), t = now();
    if (row) {
      await env.DB.prepare(`UPDATE display_accounts SET role='admin',enabled=1,password_salt=?,password_hash=?,failed_attempts=0,locked_until=NULL,emergency_locked=0,updated_at=? WHERE id=?`).bind(salt, ph, t, Number(row.id)).run();
      await env.DB.prepare(`DELETE FROM auth_sessions WHERE account_id=?`).bind(Number(row.id)).run();
    } else {
      await env.DB.prepare(`INSERT INTO display_accounts(full_name,username,password_salt,password_hash,enabled,created_at,updated_at,role,permissions_json) VALUES(?,?,?,?,1,?,?,'admin',?)`).bind("المدير", u, salt, ph, t, t, JSON.stringify(DEFAULT_DISPLAY_PERMISSIONS)).run();
    }
    await setMeta(env, "admin_env_fp", fp);
    resetAdminCache();
  }
  seededAdminFp = fp;
}
let adminCache = { v: null, t: 0 };
function resetAdminCache() { adminCache = { v: null, t: 0 }; }
async function adminConfigured(env) {
  const t = now();
  if (adminCache.v !== null && t - adminCache.t < 5000) return adminCache.v;
  await ensureAuthSchema(env);
  await seedAdminFromEnv(env);
  const r = await env.DB.prepare(`SELECT id FROM display_accounts WHERE role='admin' AND enabled=1 LIMIT 1`).first();
  adminCache = { v: !!r, t };
  return !!r;
}
let displayAuthSchemaReady=false;
async function ensureAuthSchema(env){
  if(displayAuthSchemaReady)return;
  await ensureSchema(env);
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS display_accounts (id INTEGER PRIMARY KEY AUTOINCREMENT,full_name TEXT NOT NULL,username TEXT NOT NULL UNIQUE,password_salt TEXT NOT NULL,password_hash TEXT NOT NULL,enabled INTEGER NOT NULL DEFAULT 1,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL,last_login_at INTEGER,session_hash TEXT,session_expires_at INTEGER,last_seen_at INTEGER,failed_attempts INTEGER NOT NULL DEFAULT 0,locked_until INTEGER,permissions_json TEXT,emergency_locked INTEGER NOT NULL DEFAULT 0)`).run();
  let cols=await env.DB.prepare(`PRAGMA table_info(display_accounts)`).all();
  let names=new Set((cols.results||[]).map(x=>x.name));
  const migrations=[
    ["last_seen_at","ALTER TABLE display_accounts ADD COLUMN last_seen_at INTEGER"],
    ["failed_attempts","ALTER TABLE display_accounts ADD COLUMN failed_attempts INTEGER NOT NULL DEFAULT 0"],
    ["locked_until","ALTER TABLE display_accounts ADD COLUMN locked_until INTEGER"],
    ["permissions_json","ALTER TABLE display_accounts ADD COLUMN permissions_json TEXT"],
    ["emergency_locked","ALTER TABLE display_accounts ADD COLUMN emergency_locked INTEGER NOT NULL DEFAULT 0"],
    ["role","ALTER TABLE display_accounts ADD COLUMN role TEXT NOT NULL DEFAULT 'display'"]
  ];
  for(const [name,sql] of migrations){
    if(names.has(name))continue;
    try{await env.DB.prepare(sql).run()}catch(e){
      const check=await env.DB.prepare(`PRAGMA table_info(display_accounts)`).all();
      names=new Set((check.results||[]).map(x=>x.name));
      if(!names.has(name))throw new Error(`تعذر تجهيز قاعدة بيانات أجهزة العرض للحقل ${name}: ${e?.message||e}`);
    }
  }
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS auth_sessions (token_hash TEXT PRIMARY KEY,account_id INTEGER NOT NULL,device_id TEXT,created_at INTEGER NOT NULL,expires_at INTEGER NOT NULL,last_seen_at INTEGER)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_auth_sessions_account ON auth_sessions(account_id,created_at DESC)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_display_accounts_enabled ON display_accounts(enabled)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_display_accounts_session ON display_accounts(session_hash)`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS display_activity (id INTEGER PRIMARY KEY AUTOINCREMENT,account_id INTEGER,username TEXT,action TEXT,details TEXT,device_id TEXT,created_at INTEGER NOT NULL)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_display_activity_account ON display_activity(account_id,created_at DESC)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_display_activity_created ON display_activity(created_at DESC)`)
  ]);
  {const sc=await env.DB.prepare(`PRAGMA table_info(auth_sessions)`).all();const have=new Set((sc.results||[]).map(x=>x.name));
   for(const [n,sql] of [["app","ALTER TABLE auth_sessions ADD COLUMN app TEXT"],["user_agent","ALTER TABLE auth_sessions ADD COLUMN user_agent TEXT"],["view","ALTER TABLE auth_sessions ADD COLUMN view TEXT"],["state","ALTER TABLE auth_sessions ADD COLUMN state TEXT"]]){if(!have.has(n)){try{await env.DB.prepare(sql).run()}catch(e){}}}}
  displayAuthSchemaReady=true;
}
const DEFAULT_DISPLAY_PERMISSIONS={print:false,dashboard:true,families:true,people:true,search:true,reports:true,distributions:true,sectors:true,campMap:true,areaDelegates:true,kashef:true,campFund:false,campAssets:false,aidLookup:false,familyIntake:false,familyUpdates:false,supportInbox:false,waBot:false,whatsappFamilies:false,loginLog:false,trash:false,ids:false,phones:false,health:false,notes:false,lookupAllResidences:false,lookupInside:true,lookupOutside:false,lookupContributions:false};
/* Sections added later: an account saved before they existed keeps what it could already see
   (the map, sectors and area delegates came with "families", the distribution lookup app with "distributions"). */
const PERMISSION_INHERIT={sectors:'families',campMap:'families',areaDelegates:'families',kashef:'distributions'};
const ALL_PERMISSIONS=Object.fromEntries(Object.keys(DEFAULT_DISPLAY_PERMISSIONS).map(k=>[k,k!=='lookupAllResidences'&&k!=='print']));
/* Families a display account sees: all, only those living inside the camp, or only those outside.
   The account is never told; the server simply sends that part of the data. */
const RESIDENCE_SCOPES=new Set(['all','inside','outside']);
function managerPermissions(json){const st=parseDisplayPermissions(json);return {...ALL_PERMISSIONS,print:st.print===true,residenceScope:'all'}}
/* What the device itself is given: the residence scope stays on the server, only a short mark of it
   goes out so that a change still makes the device download its families again. */
/* The distribution checker app only opens for accounts whose answer says distributions:true, while
   the camp grants access to it through the separate kashef permission: report one as the other there. */
function kashefPermissions(p,app,role){if(!p||app!=="kashef"||role!=="display")return p;return {...p,distributions:p.kashef===true}}
function clientPermissions(p){if(!p)return p;const o={...p};const sc=o.residenceScope||'all';delete o.residenceScope;let h=2166136261;for(const c of 'rs:'+sc){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}o.v=(h>>>0).toString(36);return o}
function normalizeDisplayPermissions(x){let p={...DEFAULT_DISPLAY_PERMISSIONS};if(x&&typeof x==='object'){for(const k of Object.keys(p)){if(Object.prototype.hasOwnProperty.call(x,k))p[k]=x[k]===true;else if(PERMISSION_INHERIT[k])p[k]=x[PERMISSION_INHERIT[k]]===true;else p[k]=false}}if(x&&typeof x==='object'&&Object.prototype.hasOwnProperty.call(x,'lookupAllResidences')&&!Object.prototype.hasOwnProperty.call(x,'lookupOutside')){p.lookupInside=true;p.lookupOutside=x.lookupAllResidences===true;}p.residenceScope=x&&typeof x==='object'&&RESIDENCE_SCOPES.has(x.residenceScope)?x.residenceScope:'all';return p}
function parseDisplayPermissions(v){try{return normalizeDisplayPermissions(JSON.parse(v||'{}'))}catch{return {...DEFAULT_DISPLAY_PERMISSIONS}}}
const APP_NAMES={camp:"منظومة المخيم",kashef:"كاشف التوزيعات"};
/* Which app signed in. The camp system always runs in a browser; the distribution checker's phone app
   calls without an Origin and without a browser name (or with its Android network client's name). */
function sessionApp(request,env,body){const o=request.headers.get("Origin")||"";if(env.STAFF_LOOKUP_ORIGIN&&o===env.STAFF_LOOKUP_ORIGIN)return "kashef";const ua=request.headers.get("User-Agent")||"",xr=request.headers.get("X-Requested-With")||"";if(/distributionlookup/i.test(xr+" "+ua))return "kashef";if(!o&&(!ua.trim()||/okhttp|Dalvik|CFNetwork|Capacitor/i.test(ua))&&String(body?.app||"")!=="camp")return "kashef";const b=String(body?.app||"");return APP_NAMES[b]?b:"camp"}
function deviceLabel(ua){ua=String(ua||"");const os=/iPhone|iPad/.test(ua)?"آيفون":/Android/.test(ua)?"أندرويد":/Windows/.test(ua)?"ويندوز":/Mac OS/.test(ua)?"ماك":/Linux/.test(ua)?"لينكس":"جهاز";const br=/Edg\//.test(ua)?"Edge":/SamsungBrowser/.test(ua)?"Samsung":/Firefox\//.test(ua)?"Firefox":/Chrome\//.test(ua)?"Chrome":/Safari\//.test(ua)?"Safari":"";return br?`${os} · ${br}`:os}
async function logDisplayActivity(env,accountId,username,action,details='',deviceId=''){try{await env.DB.prepare(`INSERT INTO display_activity(account_id,username,action,details,device_id,created_at) VALUES(?,?,?,?,?,?)`).bind(accountId||null,cleanString(username,120),cleanString(action,120),cleanString(details,500),cleanString(deviceId,120),now()).run()}catch(e){}}
function redactDisplayData(data,permissions){const p=normalizeDisplayPermissions(permissions);if(!data||typeof data!=='object')return data;const o={...data};const keys=Object.keys(o);for(const k of keys){const n=String(k);if(!p.ids && /(^|\s)(رقم هوية|رقم الهوية|الهوية|id)(\s|$)/i.test(n))delete o[k];if(!p.phones && /جوال|هاتف|هاتف|phone|mobile/i.test(n))delete o[k];if(!p.health && /مرض|إصابة|إعاقة|حامل|مرضعة|يتيم|صحي|health|injur|disab/i.test(n))delete o[k];if(!p.notes && /ملاحظات|note/i.test(n))delete o[k]}return o}
async function displaySession(request,env){
  const memo=sessionMemo.get(request);if(memo)return memo;
  await ensureAuthSchema(env);
  const token=bearerToken(request);
  if(!token)return {ok:false,error:"تسجيل الدخول مطلوب",code:"DISPLAY_AUTH_REQUIRED"};
  const sh=await hashText(token);
  let row=await env.DB.prepare(`SELECT a.id,a.full_name,a.username,a.role,a.enabled,a.emergency_locked,a.permissions_json,s.expires_at AS session_expires_at,s.last_seen_at AS seen_at,1 AS via_session FROM auth_sessions s JOIN display_accounts a ON a.id=s.account_id WHERE s.token_hash=? LIMIT 1`).bind(sh).first();
  if(!row){
    // جلسات قديمة (قبل V71) ما زالت صالحة
    row=await env.DB.prepare(`SELECT id,full_name,username,role,enabled,emergency_locked,permissions_json,session_expires_at,last_seen_at AS seen_at,0 AS via_session FROM display_accounts WHERE session_hash=? LIMIT 1`).bind(sh).first();
  }
  if(!row)return {ok:false,error:"جلسة الدخول غير صالحة",code:"DISPLAY_AUTH_REQUIRED"};
  const isAdmin=String(row.role||"")==="admin",isManager=String(row.role||"")==="manager";
  if(Number(row.enabled)!==1)return {ok:false,error:"تم إيقاف الحساب",code:"DISPLAY_DISABLED"};
  if(!isAdmin&&Number(row.emergency_locked)===1)return {ok:false,error:"تم قفل جهاز العرض مؤقتاً من الجهاز الرئيسي",code:"DISPLAY_EMERGENCY_LOCK"};
  if(Number(row.session_expires_at||0)<now())return {ok:false,error:"انتهت جلسة الدخول، سجّل الدخول من جديد",code:"DISPLAY_AUTH_REQUIRED"};
  if(!row.seen_at || now()-Number(row.seen_at)>15000){
    const t=now();
    await env.DB.prepare(`UPDATE display_accounts SET last_seen_at=? WHERE id=?`).bind(t,Number(row.id)).run();
    if(Number(row.via_session)===1)await env.DB.prepare(`UPDATE auth_sessions SET last_seen_at=?,expires_at=? WHERE token_hash=?`).bind(t,t+(isAdmin?ADMIN_SESSION_MS:SESSION_MS),sh).run();
  }
  const out={ok:true,accountId:Number(row.id),fullName:cleanString(row.full_name,200),username:cleanString(row.username,120),role:isAdmin?"admin":isManager?"manager":"display",permissions:isManager?managerPermissions(row.permissions_json):scopedPermissions(parseDisplayPermissions(row.permissions_json)),expiresAt:Number(row.session_expires_at||0),tokenHash:sh};
  sessionMemo.set(request,out);
  return out;
}
const sessionMemo=new WeakMap();
/* The distribution checker follows the same residence scope: an "inside only" account cannot look up outside families. */
function scopedPermissions(p){if(p.residenceScope==='inside')p.lookupOutside=false;else if(p.residenceScope==='outside')p.lookupInside=false;return p}
function canPrintOf(d){return !!d&&d.ok===true&&(d.role==='admin'||d.permissions?.print===true)}
async function requireDisplayOrPrimary(request,env){
  const a=requireAuth(request,env);if(!a.ok)return a;
  if(await adminConfigured(env)){
    const d=await displaySession(request,env);
    if(!d.ok)return {ok:false,error:d.error,code:d.code||"AUTH"};
    if(d.role==="admin")return {ok:true,deviceId:a.deviceId,primaryDeviceId:a.deviceId,role:"primary",admin:true,accountId:d.accountId,username:d.username};
    if(d.role==="manager")return {...d,deviceId:a.deviceId,role:"manager",manager:true};
    return {...d,role:"display"};
  }
  const p=await requirePrimaryDevice(request,env);if(p.ok)return {...p,role:"primary"};
  const d=await displaySession(request,env);if(d.ok)return {...d,role:"display"};
  return {ok:false,error:d.error,code:d.code||p.code||"AUTH"}
}
async function displayLogin(request,env){
  await ensureAuthSchema(env);
  await seedAdminFromEnv(env);
  let body;try{body=await request.json()}catch{return json({ok:false,error:"بيانات الدخول غير صالحة"},400)}
  const username=cleanString(body.username,120).toLowerCase(),password=String(body.password||"");
  if(!username||password.length<6)return json({ok:false,error:"اسم المستخدم وكلمة المرور مطلوبان"},400);
  const row=await env.DB.prepare(`SELECT id,full_name,username,role,password_salt,password_hash,enabled,failed_attempts,locked_until,permissions_json,emergency_locked FROM display_accounts WHERE username=? LIMIT 1`).bind(username).first();
  if(!row)return json({ok:false,error:"اسم المستخدم أو كلمة المرور غير صحيحة",code:"BAD_LOGIN"},401);
  const locked=Number(row.locked_until||0)>now();
  if(locked){const sec=Math.max(1,Math.ceil((Number(row.locked_until)-now())/1000));return json({ok:false,error:`تم إيقاف محاولات الدخول مؤقتًا — حاول بعد ${sec} ثانية`,code:"LOGIN_LOCKED",retryAfter:sec},429)}
  if(Number(row.enabled)!==1)return json({ok:false,error:"تم إيقاف حساب جهاز العرض من الجهاز الرئيسي",code:"DISPLAY_DISABLED"},403);
  const rowIsAdmin=String(row.role||"")==="admin";
  if(!rowIsAdmin&&Number(row.emergency_locked)===1)return json({ok:false,error:"تم قفل جهاز العرض مؤقتاً من الجهاز الرئيسي",code:"DISPLAY_EMERGENCY_LOCK"},403);
  if(!(await verifyPassword(row,password))){
    const attempts=Number(row.failed_attempts||0)+1;
    const lockUntil=attempts>=5?now()+60000:null;
    await env.DB.prepare(`UPDATE display_accounts SET failed_attempts=?,locked_until=?,updated_at=? WHERE id=?`).bind(lockUntil?0:attempts,lockUntil,now(),Number(row.id)).run();
    if(lockUntil)return json({ok:false,error:"تم إيقاف محاولات الدخول مؤقتًا — حاول بعد 60 ثانية",code:"LOGIN_LOCKED",retryAfter:60},429);
    await logDisplayActivity(env,Number(row.id),cleanString(row.username,120),"محاولة دخول فاشلة",`${APP_NAMES[sessionApp(request,env,body)]||""} · كلمة مرور خاطئة`,request.headers.get("X-Device-Id")||"");
    return json({ok:false,error:"اسم المستخدم أو كلمة المرور غير صحيحة",code:"BAD_LOGIN",attemptsRemaining:Math.max(0,5-attempts)},401);
  }
  const token=randomToken();
  const app=sessionApp(request,env,body),ua=cleanString(request.headers.get("User-Agent")||"",300);
  if(app==="kashef"&&!rowIsAdmin&&String(row.role||"")!=="manager"&&parseDisplayPermissions(row.permissions_json).kashef!==true){await logDisplayActivity(env,Number(row.id),cleanString(row.username,120),"منع دخول","كاشف التوزيعات غير مسموح لهذا الحساب",request.headers.get("X-Device-Id")||"");return json({ok:false,error:"هذا الحساب غير مسموح له باستخدام كاشف التوزيعات",code:"DISPLAY_PERMISSION_DENIED"},403)}
  const expires=await createSession(env,Number(row.id),token,request.headers.get("X-Device-Id")||String(body.deviceId||""),rowIsAdmin,{app,ua});
  await env.DB.prepare(`UPDATE display_accounts SET last_login_at=?,last_seen_at=?,failed_attempts=0,locked_until=NULL,updated_at=? WHERE id=?`).bind(now(),now(),now(),Number(row.id)).run();
  await logDisplayActivity(env,Number(row.id),cleanString(row.username,120),"تسجيل دخول",`${APP_NAMES[app]||app} · ${deviceLabel(ua)}`,request.headers.get("X-Device-Id")||"");
  const roleName=rowIsAdmin?"admin":String(row.role||"")==="manager"?"manager":"display";
  return json({ok:true,token,expiresAt:expires,role:roleName,isAdmin:rowIsAdmin,isManager:roleName==="manager",displayName:cleanString(row.full_name,200),username:cleanString(row.username,120),permissions:kashefPermissions(clientPermissions(roleName==="manager"?managerPermissions(row.permissions_json):scopedPermissions(parseDisplayPermissions(row.permissions_json))),app,roleName),canPrint:rowIsAdmin||(parseDisplayPermissions(row.permissions_json).print===true)});
}

async function adminSetup(request,env){
  const auth=requireAuth(request,env);if(!auth.ok)return json({ok:false,error:auth.error},401);
  await ensureAuthSchema(env);
  let body;try{body=await request.json()}catch{return json({ok:false,error:"JSON غير صالح"},400)}
  const fullName=cleanString(body.fullName,200)||"المدير",username=cleanString(body.username,120).toLowerCase(),password=String(body.password||"");
  if(username.length<3||!/^[a-zA-Z0-9._-]+$/.test(username))return json({ok:false,error:"اسم المستخدم: 3 أحرف على الأقل، أحرف إنجليزية وأرقام و . _ - فقط"},400);
  if(password.length<8)return json({ok:false,error:"كلمة مرور الحساب الرئيسي يجب أن تكون 8 أحرف على الأقل"},400);
  if(await adminConfigured(env))return json({ok:false,error:"الحساب الرئيسي موجود بالفعل — استخدم تغيير كلمة المرور",code:"ADMIN_EXISTS"},409);
  if(!auth.deviceId)return json({ok:false,error:"معرّف الجهاز مفقود"},400);
  const primary=await getPrimaryDevice(env);
  if(primary&&auth.deviceId!==primary)return json({ok:false,error:"إنشاء الحساب الرئيسي مسموح من الجهاز الرئيسي الحالي فقط",code:"READ_ONLY"},403);
  const exists=await env.DB.prepare(`SELECT id FROM display_accounts WHERE username=? LIMIT 1`).bind(username).first();
  if(exists)return json({ok:false,error:"اسم المستخدم مستخدم بالفعل",code:"USERNAME_EXISTS"},409);
  const salt=randomToken(),ph=await makePasswordHash(salt,password),t=now();
  const res=await env.DB.prepare(`INSERT INTO display_accounts(full_name,username,password_salt,password_hash,enabled,created_at,updated_at,role,permissions_json) VALUES(?,?,?,?,1,?,?,'admin',?)`).bind(fullName,username,salt,ph,t,t,JSON.stringify(DEFAULT_DISPLAY_PERMISSIONS)).run();
  const id=Number(res.meta?.last_row_id||0);if(!id)throw new Error("تعذر إنشاء الحساب الرئيسي");
  resetAdminCache();
  const token=randomToken();const expiresAt=await createSession(env,id,token,auth.deviceId,true);
  await logDisplayActivity(env,id,username,"إنشاء الحساب الرئيسي","",auth.deviceId);
  return json({ok:true,token,expiresAt,role:"admin",isAdmin:true,displayName:fullName,username});
}
async function adminChangePassword(request,env){
  const auth=await requirePrimaryDevice(request,env);
  if(!auth.ok)return json({ok:false,error:auth.error,code:auth.code||"AUTH"},auth.code==="READ_ONLY"?403:401);
  if(!auth.admin)return json({ok:false,error:"متاح من الحساب الرئيسي فقط"},403);
  let body;try{body=await request.json()}catch{return json({ok:false,error:"JSON غير صالح"},400)}
  const oldPassword=String(body.oldPassword||""),newPassword=String(body.newPassword||"");
  if(newPassword.length<8)return json({ok:false,error:"كلمة المرور الجديدة يجب أن تكون 8 أحرف على الأقل"},400);
  const row=await env.DB.prepare(`SELECT id,username,password_salt,password_hash FROM display_accounts WHERE id=? AND role='admin'`).bind(auth.accountId).first();
  if(!row||!(await verifyPassword(row,oldPassword)))return json({ok:false,error:"كلمة المرور الحالية غير صحيحة",code:"BAD_LOGIN"},401);
  const salt=randomToken(),ph=await makePasswordHash(salt,newPassword),keep=await hashText(bearerToken(request));
  await env.DB.prepare(`UPDATE display_accounts SET password_salt=?,password_hash=?,updated_at=? WHERE id=?`).bind(salt,ph,now(),auth.accountId).run();
  await env.DB.prepare(`DELETE FROM auth_sessions WHERE account_id=? AND token_hash!=?`).bind(auth.accountId,keep).run();
  await logDisplayActivity(env,auth.accountId,row.username,"تغيير كلمة مرور الحساب الرئيسي","",request.headers.get("X-Device-Id")||"");
  return json({ok:true});
}
async function authLogout(request,env){
  await ensureAuthSchema(env);
  const token=bearerToken(request);
  if(token){const sh=await hashText(token);try{const who=await env.DB.prepare(`SELECT a.id,a.username,s.app FROM auth_sessions s JOIN display_accounts a ON a.id=s.account_id WHERE s.token_hash=?`).bind(sh).first();if(who)await logDisplayActivity(env,Number(who.id),who.username,"تسجيل خروج",APP_NAMES[who.app]||"",request.headers.get("X-Device-Id")||"")}catch(_){}await env.DB.prepare(`DELETE FROM auth_sessions WHERE token_hash=?`).bind(sh).run();await env.DB.prepare(`UPDATE display_accounts SET session_hash=NULL,session_expires_at=NULL WHERE session_hash=?`).bind(sh).run()}
  return json({ok:true});
}
async function displayValidate(request,env){const d=await displaySession(request,env);if(!d.ok)return json({ok:false,error:d.error,code:d.code},d.code==="DISPLAY_DISABLED"?403:401);return json({ok:true,role:d.role,isAdmin:d.role==="admin",isManager:d.role==="manager",displayName:d.fullName,username:d.username,permissions:kashefPermissions(clientPermissions(d.permissions),sessionApp(request,env),d.role),canPrint:canPrintOf(d),expiresAt:d.expiresAt})}
async function listDisplayAccounts(request,env){const auth=await requirePrimaryDevice(request,env);if(!auth.ok)return json({ok:false,error:auth.error,code:auth.code||"AUTH"},auth.code==="READ_ONLY"?403:401);await ensureAuthSchema(env);const rows=await env.DB.prepare(`SELECT id,full_name,username,role,enabled,emergency_locked,permissions_json,created_at,updated_at,last_login_at,last_seen_at,session_expires_at FROM display_accounts WHERE role!='admin' ORDER BY id DESC`).all();const t=now();const ss=await env.DB.prepare(`SELECT account_id,device_id,app,view,state,user_agent,created_at,last_seen_at,expires_at FROM auth_sessions WHERE expires_at>? ORDER BY last_seen_at DESC LIMIT 300`).bind(t).all();const byAcc=new Map();for(const x of ss.results||[]){const k=Number(x.account_id);if(!byAcc.has(k))byAcc.set(k,[]);byAcc.get(k).push({deviceId:cleanString(x.device_id,120),app:x.app||"camp",appName:APP_NAMES[x.app||"camp"]||x.app,view:x.view||"",state:x.state||"active",device:deviceLabel(x.user_agent),createdAt:Number(x.created_at),lastSeenAt:x.last_seen_at?Number(x.last_seen_at):null})}return json({ok:true,serverTime:t,accounts:(rows.results||[]).map(r=>({id:Number(r.id),fullName:r.full_name,username:r.username,role:r.role==="manager"?"manager":"display",enabled:Number(r.enabled)===1,emergencyLocked:Number(r.emergency_locked)===1,permissions:parseDisplayPermissions(r.permissions_json),sessionExpiresAt:r.session_expires_at?Number(r.session_expires_at):null,createdAt:Number(r.created_at),updatedAt:Number(r.updated_at),lastLoginAt:r.last_login_at?Number(r.last_login_at):null,lastSeenAt:r.last_seen_at?Number(r.last_seen_at):null,sessions:(byAcc.get(Number(r.id))||[]).slice(0,8)}))})}
async function setDisplayRole(request,env){const a=requireAuth(request,env);if(!a.ok)return json({ok:false,error:a.error},401);const sess=await displaySession(request,env);if(!sess.ok||sess.role!=="admin")return json({ok:false,error:"تعيين الأدوار متاح من الحساب الرئيسي فقط",code:"ADMIN_ONLY"},403);let body;try{body=await request.json()}catch{return json({ok:false,error:"JSON غير صالح"},400)}const id=Number(body.id||0),roleName=body.role==="manager"?"manager":"display";const row=await env.DB.prepare(`SELECT id,username,role FROM display_accounts WHERE id=? AND role!='admin'`).bind(id).first();if(!row)return json({ok:false,error:"الحساب غير موجود"},404);await env.DB.prepare(`UPDATE display_accounts SET role=?,updated_at=? WHERE id=?`).bind(roleName,now(),id).run();await logDisplayActivity(env,id,row.username,roleName==="manager"?"تعيين مدير المخيم":"إلغاء صفة مدير المخيم",roleName==="manager"?"صلاحيات كاملة مع موافقة الإدارة على كل تعديل":"أصبح حساب عرض",a.deviceId);return json({ok:true,role:roleName})}
async function presence(request,env){const a=requireAuth(request,env);if(!a.ok)return json({ok:false,error:a.error},401);const sess=await displaySession(request,env);if(!sess.ok)return json({ok:false,error:sess.error,code:sess.code},401);let body={};try{body=await request.json()}catch{}const t=now(),app=APP_NAMES[body.app]?body.app:"camp",state=body.state==="away"?"away":"active",view=cleanString(body.view,40);await env.DB.prepare(`UPDATE auth_sessions SET last_seen_at=?,app=?,view=?,state=? WHERE token_hash=?`).bind(t,app,view,state,sess.tokenHash).run();await env.DB.prepare(`UPDATE display_accounts SET last_seen_at=? WHERE id=?`).bind(t,sess.accountId).run();if(body.event==="open")await logDisplayActivity(env,sess.accountId,sess.username,"فتح التطبيق",`${APP_NAMES[app]} · ${deviceLabel(request.headers.get("User-Agent"))}`,a.deviceId);if(body.event==="close")await logDisplayActivity(env,sess.accountId,sess.username,"إغلاق التطبيق",APP_NAMES[app],a.deviceId);return json({ok:true,serverTime:t})}
async function createDisplayAccount(request,env){const requestId=cleanString(request.headers.get("X-Request-Id")||crypto.randomUUID(),80);try{const auth=await requirePrimaryDevice(request,env);if(!auth.ok)return json({ok:false,error:auth.error,code:auth.code||"AUTH",requestId},auth.code==="READ_ONLY"?403:401);await ensureAuthSchema(env);let body;try{body=await request.json()}catch{return json({ok:false,error:"JSON غير صالح",requestId},400)}const fullName=cleanString(body.fullName,200),username=cleanString(body.username,120).toLowerCase(),password=String(body.password||""),pre=prehashedPassword(body);if(fullName.length<3||username.length<3||(!pre&&password.length<6))return json({ok:false,error:"أدخل الاسم الرباعي واسم مستخدم من 3 أحرف على الأقل وكلمة مرور من 6 أحرف على الأقل",requestId},400);if(!/^[a-zA-Z0-9._-]+$/.test(username))return json({ok:false,error:"اسم المستخدم يجب أن يحتوي على أحرف إنجليزية وأرقام و . _ - فقط",requestId},400);const exists=await env.DB.prepare(`SELECT id,full_name,username FROM display_accounts WHERE username=? LIMIT 1`).bind(username).first();if(exists)return json({ok:false,error:"اسم المستخدم مستخدم بالفعل",code:"USERNAME_EXISTS",requestId,accountId:Number(exists.id)},409);const salt=pre?pre.salt:randomToken(),ph=pre?pre.hash:await makePasswordHash(salt,password),t=now();const res=await env.DB.prepare(`INSERT INTO display_accounts(full_name,username,password_salt,password_hash,enabled,created_at,updated_at) VALUES(?,?,?,?,1,?,?)`).bind(fullName,username,salt,ph,t,t).run();const id=Number(res.meta?.last_row_id||0);if(!id)throw new Error("تم تنفيذ الحفظ دون إرجاع رقم الحساب");try{await env.DB.prepare(`UPDATE display_accounts SET permissions_json=?,emergency_locked=0 WHERE id=?`).bind(JSON.stringify(DEFAULT_DISPLAY_PERMISSIONS),id).run()}catch(e){throw new Error(`تم إنشاء الحساب لكن تعذر حفظ إعداداته الإضافية: ${e?.message||e}`)}await logDisplayActivity(env,id,username,"إنشاء حساب جهاز عرض","تم إنشاء الحساب من الجهاز الرئيسي",request.headers.get("X-Device-Id")||"");return json({ok:true,id,fullName,username,requestId})}catch(e){return json({ok:false,error:`تعذر إنشاء حساب جهاز العرض: ${e?.message||e}`,code:"DISPLAY_ACCOUNT_CREATE_FAILED",requestId},500)}}
async function revokeDisplaySession(request,env){await ensureAuthSchema(env);const auth=await requirePrimaryDevice(request,env);if(!auth.ok)return json({ok:false,error:auth.error,code:auth.code||"AUTH"},auth.code==="READ_ONLY"?403:401);let body;try{body=await request.json()}catch{return json({ok:false,error:"JSON غير صالح"},400)}const id=Number(body.id||0);if(!id)return json({ok:false,error:"معرّف الحساب مفقود"},400);const r=await env.DB.prepare(`UPDATE display_accounts SET session_hash=NULL,session_expires_at=NULL,updated_at=? WHERE id=? AND role!='admin'`).bind(now(),id).run();if(!r.meta?.changes)return json({ok:false,error:"حساب جهاز العرض غير موجود"},404);await env.DB.prepare(`DELETE FROM auth_sessions WHERE account_id=?`).bind(id).run();await logDisplayActivity(env,id,"","إنهاء جلسة عن بُعد","",request.headers.get("X-Device-Id")||"");return json({ok:true})}
async function setDisplayAccount(request,env){const auth=await requirePrimaryDevice(request,env);if(!auth.ok)return json({ok:false,error:auth.error,code:auth.code||"AUTH"},auth.code==="READ_ONLY"?403:401);await ensureAuthSchema(env);let body;try{body=await request.json()}catch{return json({ok:false,error:"JSON غير صالح"},400)}const id=Number(body.id||0);if(!id)return json({ok:false,error:"معرّف الحساب مفقود"},400);const exists=await env.DB.prepare(`SELECT id FROM display_accounts WHERE id=? AND role!='admin'`).bind(id).first();if(!exists)return json({ok:false,error:"حساب جهاز العرض غير موجود"},404);const enabled=body.enabled===true,pre=prehashedPassword(body),password=pre?"held":String(body.password||"");if(password){if(!pre&&password.length<6)return json({ok:false,error:"كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل"},400);const salt=pre?pre.salt:randomToken(),ph=pre?pre.hash:await makePasswordHash(salt,password);await env.DB.prepare(`DELETE FROM auth_sessions WHERE account_id=?`).bind(id).run();await env.DB.prepare(`UPDATE display_accounts SET enabled=?,password_salt=?,password_hash=?,session_hash=NULL,session_expires_at=NULL,updated_at=? WHERE id=?`).bind(enabled?1:0,salt,ph,now(),id).run()}else{if(enabled)await env.DB.prepare(`UPDATE display_accounts SET enabled=1,updated_at=? WHERE id=?`).bind(now(),id).run();else{await env.DB.prepare(`UPDATE display_accounts SET enabled=0,session_hash=NULL,session_expires_at=NULL,updated_at=? WHERE id=?`).bind(now(),id).run();await env.DB.prepare(`DELETE FROM auth_sessions WHERE account_id=?`).bind(id).run()}}await logDisplayActivity(env,id,"","تحديث الحساب",password?"تغيير كلمة المرور":"تغيير حالة الحساب",request.headers.get("X-Device-Id")||"");return json({ok:true})}

async function setDisplayPermissions(request,env){const auth=await requirePrimaryDevice(request,env);if(!auth.ok)return json({ok:false,error:auth.error,code:auth.code||"AUTH"},auth.code==="READ_ONLY"?403:401);await ensureAuthSchema(env);let body;try{body=await request.json()}catch{return json({ok:false,error:"JSON غير صالح"},400)}const id=Number(body.id||0);const row=await env.DB.prepare(`SELECT id,username FROM display_accounts WHERE id=? AND role!='admin'`).bind(id).first();if(!row)return json({ok:false,error:"حساب جهاز العرض غير موجود"},404);const perms=normalizeDisplayPermissions(body.permissions);await env.DB.prepare(`UPDATE display_accounts SET permissions_json=?,updated_at=? WHERE id=?`).bind(JSON.stringify(perms),now(),id).run();await logDisplayActivity(env,id,row.username,"تغيير الصلاحيات",JSON.stringify(perms),request.headers.get("X-Device-Id")||"");return json({ok:true,permissions:perms})}
async function setDisplayEmergencyLock(request,env){const auth=await requirePrimaryDevice(request,env);if(!auth.ok)return json({ok:false,error:auth.error,code:auth.code||"AUTH"},auth.code==="READ_ONLY"?403:401);await ensureAuthSchema(env);let body;try{body=await request.json()}catch{return json({ok:false,error:"JSON غير صالح"},400)}const id=Number(body.id||0),locked=body.locked===true;const row=await env.DB.prepare(`SELECT id,username FROM display_accounts WHERE id=? AND role!='admin'`).bind(id).first();if(!row)return json({ok:false,error:"حساب جهاز العرض غير موجود"},404);await env.DB.prepare(`UPDATE display_accounts SET emergency_locked=?,session_hash=CASE WHEN ?=1 THEN NULL ELSE session_hash END,session_expires_at=CASE WHEN ?=1 THEN NULL ELSE session_expires_at END,updated_at=? WHERE id=?`).bind(locked?1:0,locked?1:0,locked?1:0,now(),id).run();await logDisplayActivity(env,id,row.username,locked?"قفل طوارئ":"إلغاء قفل الطوارئ",locked?"تم إيقاف الوصول فوراً":"تم السماح بالدخول",request.headers.get("X-Device-Id")||"");return json({ok:true,locked})}
async function listDisplayActivity(request,env){const auth=await requirePrimaryDevice(request,env);if(!auth.ok)return json({ok:false,error:auth.error,code:auth.code||"AUTH"},auth.code==="READ_ONLY"?403:401);await ensureAuthSchema(env);const url=new URL(request.url),id=Number(url.searchParams.get("accountId")||0),limit=Math.min(100,Math.max(1,Number(url.searchParams.get("limit")||30)));const cols=`v.id,v.account_id,v.username,v.action,v.details,v.device_id,v.created_at,a.full_name,a.role`;const q=id?env.DB.prepare(`SELECT ${cols} FROM display_activity v LEFT JOIN display_accounts a ON a.id=v.account_id WHERE v.account_id=? ORDER BY v.id DESC LIMIT ?`).bind(id,limit):env.DB.prepare(`SELECT ${cols} FROM display_activity v LEFT JOIN display_accounts a ON a.id=v.account_id ORDER BY v.id DESC LIMIT ?`).bind(limit);const r=await q.all();return json({ok:true,items:(r.results||[]).map(x=>({id:Number(x.id),accountId:x.account_id?Number(x.account_id):null,username:x.username,fullName:x.full_name||"",accountRole:x.role||"",action:x.action,details:x.details,deviceId:x.device_id,createdAt:Number(x.created_at)}))})}
/* D1 quota: schema setup runs once per worker instance, not before every query. */
const __schemaOnce=new Map();
function once(key,fn){let p=__schemaOnce.get(key);if(!p){p=Promise.resolve().then(fn).catch(e=>{__schemaOnce.delete(key);throw e});__schemaOnce.set(key,p)}return p}
extrasInit({json,cleanString,now,once,ensureSchema:(env)=>ensureSchema(env),ensureSupportSchema:(env)=>ensureSupportSchema(env),supportSession:(env,t)=>supportSession(env,t),supportDevice:(r)=>supportDevice(r)});
function ensureSchema(env){return once("schema",()=>ensureSchemaRun(env))}
async function ensureSchemaRun(env) {
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS sync_records (
      record_id TEXT PRIMARY KEY,
      data_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL,
      version INTEGER NOT NULL DEFAULT 1,
      deleted INTEGER NOT NULL DEFAULT 0,
      updated_by TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL
    )`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS sync_changes (
      seq INTEGER PRIMARY KEY AUTOINCREMENT,
      op_id TEXT NOT NULL UNIQUE,
      record_id TEXT NOT NULL,
      operation TEXT NOT NULL CHECK (operation IN ('upsert','delete')),
      data_json TEXT,
      updated_at INTEGER NOT NULL,
      version INTEGER NOT NULL,
      device_id TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL
    )`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS sync_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )`),
    // Permanent-delete tombstones: the record id only, never any personal data.
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS purged_records (
      record_id TEXT PRIMARY KEY,
      purged_at INTEGER NOT NULL,
      purged_by TEXT NOT NULL DEFAULT ''
    )`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_sync_changes_seq ON sync_changes(seq)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_sync_records_updated ON sync_records(updated_at)`),
    // The trash lists deleted records only; this index holds just those, so listing never reads the active records.
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_sync_records_trash ON sync_records(updated_at) WHERE deleted=1`),
    /* D1 quota: the number of active family records is kept by the database itself, so the frequent
       pulse reads one row instead of counting every record. The triggers follow every writer
       (this worker, the admin worker, the console), and the count is taken once, in the same transaction. */
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS sync_counters (key TEXT PRIMARY KEY, n INTEGER NOT NULL)`),
    env.DB.prepare(`INSERT INTO sync_counters(key,n) SELECT 'active_r',(SELECT COUNT(*) FROM sync_records WHERE deleted=0 AND record_id LIKE 'r-%')
      WHERE NOT EXISTS (SELECT 1 FROM sync_counters WHERE key='active_r')`),
    env.DB.prepare(`CREATE TRIGGER IF NOT EXISTS trg_sync_records_count_ins AFTER INSERT ON sync_records
      WHEN NEW.deleted=0 AND NEW.record_id LIKE 'r-%' BEGIN UPDATE sync_counters SET n=n+1 WHERE key='active_r'; END`),
    env.DB.prepare(`CREATE TRIGGER IF NOT EXISTS trg_sync_records_count_del AFTER DELETE ON sync_records
      WHEN OLD.deleted=0 AND OLD.record_id LIKE 'r-%' BEGIN UPDATE sync_counters SET n=n-1 WHERE key='active_r'; END`),
    env.DB.prepare(`CREATE TRIGGER IF NOT EXISTS trg_sync_records_count_upd AFTER UPDATE OF deleted,record_id ON sync_records
      WHEN (NEW.deleted=0 AND NEW.record_id LIKE 'r-%')<>(OLD.deleted=0 AND OLD.record_id LIKE 'r-%')
      BEGIN UPDATE sync_counters SET n=n+(CASE WHEN NEW.deleted=0 AND NEW.record_id LIKE 'r-%' THEN 1 ELSE -1 END) WHERE key='active_r'; END`),
    /* Revisions of the family records (rev_r) and of the distributions (rev_d): any insert, change or removal by any
       writer moves the matching one forward. Read-heavy endpoints keep these rows in memory and reread them only after a move. */
    env.DB.prepare(`INSERT OR IGNORE INTO sync_counters(key,n) VALUES('rev_r',1)`),
    env.DB.prepare(`INSERT OR IGNORE INTO sync_counters(key,n) VALUES('rev_d',1)`),
    env.DB.prepare(`CREATE TRIGGER IF NOT EXISTS trg_sync_records_rev_ins AFTER INSERT ON sync_records
      WHEN NEW.record_id LIKE 'r-%' OR NEW.record_id LIKE 'dist:%'
      BEGIN UPDATE sync_counters SET n=n+1 WHERE key=(CASE WHEN NEW.record_id LIKE 'r-%' THEN 'rev_r' ELSE 'rev_d' END); END`),
    env.DB.prepare(`CREATE TRIGGER IF NOT EXISTS trg_sync_records_rev_upd AFTER UPDATE ON sync_records
      WHEN NEW.record_id LIKE 'r-%' OR NEW.record_id LIKE 'dist:%' OR OLD.record_id LIKE 'r-%' OR OLD.record_id LIKE 'dist:%'
      BEGIN UPDATE sync_counters SET n=n+1 WHERE (key='rev_r' AND (NEW.record_id LIKE 'r-%' OR OLD.record_id LIKE 'r-%'))
        OR (key='rev_d' AND (NEW.record_id LIKE 'dist:%' OR OLD.record_id LIKE 'dist:%')); END`),
    env.DB.prepare(`CREATE TRIGGER IF NOT EXISTS trg_sync_records_rev_del AFTER DELETE ON sync_records
      WHEN OLD.record_id LIKE 'r-%' OR OLD.record_id LIKE 'dist:%'
      BEGIN UPDATE sync_counters SET n=n+1 WHERE key=(CASE WHEN OLD.record_id LIKE 'r-%' THEN 'rev_r' ELSE 'rev_d' END); END`)
  ]);
}


async function getPrimaryDevice(env) {
  await ensureSchema(env);
  const row = await env.DB.prepare("SELECT value FROM sync_meta WHERE key = 'primary_device_id'").first();
  return cleanString(row?.value || "", 120);
}

async function getMeta(env, key) {
  await ensureSchema(env);
  const row = await env.DB.prepare("SELECT value FROM sync_meta WHERE key = ?").bind(key).first();
  return cleanString(row?.value || "", 500);
}

async function setMeta(env, key, value) {
  await env.DB.prepare("INSERT INTO sync_meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(key, String(value ?? "")).run();
}

async function requirePrimaryDevice(request, env) {
  const auth = requireAuth(request, env);
  if (!auth.ok) return auth;
  // V71: بعد إنشاء الحساب الرئيسي، الصلاحية الكاملة للحساب فقط (من أي جهاز) وليست للجهاز.
  if (await adminConfigured(env)) {
    const s = await displaySession(request, env);
    if (s.ok && s.role === "admin") return { ok: true, deviceId: auth.deviceId, primaryDeviceId: auth.deviceId, admin: true, accountId: s.accountId, username: s.username };
    // Camp manager: reads like the main account; its writes are held for approval before they get here.
    if (s.ok && s.role === "manager" && request.method === "GET") return { ok: true, deviceId: auth.deviceId, primaryDeviceId: auth.deviceId, manager: true, readOnly: true, accountId: s.accountId, username: s.username };
    // A display account may read a section the main account opened to it.
    if (s.ok && request.method === "GET") { const need = sectionForPath(new URL(request.url).pathname); if (need && s.permissions?.[need] === true) return { ok: true, deviceId: auth.deviceId, display: true, readOnly: true, accountId: s.accountId, username: s.username }; }
    if (s.ok) return { ok: false, error: "هذا الحساب للعرض فقط؛ التعديل مسموح من الحساب الرئيسي فقط", code: "READ_ONLY" };
    return { ok: false, error: s.error || "تسجيل الدخول مطلوب", code: s.code || "AUTH" };
  }
  // قبل إنشاء حساب رئيسي: النظام القديم (جهاز رئيسي بالمعرّف)
  const primary = await getPrimaryDevice(env);
  if (!primary) return { ok: false, error: "لم يتم تعيين جهاز رئيسي بعد", code: "NO_PRIMARY" };
  if (auth.deviceId !== primary) return { ok: false, error: "هذا الجهاز للعرض فقط؛ التعديل مسموح من الجهاز الرئيسي فقط", code: "READ_ONLY" };
  return { ok: true, deviceId: auth.deviceId, primaryDeviceId: primary };
}

function sectionForPath(p) {
  if (p === "/admin/area-delegates") return "areaDelegates";
  if (p === "/admin/camp-assets") return "campAssets";
  if (p === "/admin/aid-lookup") return "aidLookup";
  if (p === "/admin/family-intake") return "familyIntake";
  if (p === "/admin/family-updates") return "familyUpdates";
  if (p === "/support/list" || p === "/support/attachment" || p === "/support/events") return "supportInbox";
  if (p === "/support/whatsapp/admin") return "whatsappFamilies";
  if (p === "/support/logins") return "loginLog";
  if (p === "/sync/admin/trash") return "trash";
  if (p.startsWith("/wa/admin") || p.startsWith("/wa-bot/")) return "waBot";
  if (p === "/announcements/admin") return "dashboard";
  return "";
}
async function resolveRoleState(request, env, auth) {
  const adminOn = await adminConfigured(env);
  const display = await displaySession(request, env);
  const primary = await getPrimaryDevice(env);
  const isPrimary = adminOn ? (display.ok && display.role === "admin") : (!!primary && auth.deviceId === primary);
  return { adminOn, display, primary, isPrimary };
}

async function role(request, env) {
  const auth=requireAuth(request,env); if(!auth.ok)return json({ok:false,error:auth.error},401);
  const { adminOn, display, primary, isPrimary } = await resolveRoleState(request, env, auth);
  const ready=(await getMeta(env,"authoritative_snapshot_at"))!==""; const count=Number(await getMeta(env,"authoritative_record_count")||0); const generation=Number(await getMeta(env,"authoritative_generation")||0);
  const base={ok:true,deviceId:auth.deviceId,primaryDeviceId:primary||null,isPrimary,isAdmin:adminOn&&isPrimary,adminConfigured:adminOn,configured:adminOn||!!primary,authoritativeReady:ready,authoritativeRecordCount:count,authoritativeGeneration:generation};
  if(!isPrimary && !display.ok) return json({...base,displayAuthenticated:false,displayAuthRequired:true},200);
  const isDisp=display.ok&&display.role==="display",isMgr=display.ok&&display.role==="manager";
  return json({...base,isManager:isMgr,accountRole:display.ok?display.role:"",displayAuthenticated:!!display.ok,displayAuthRequired:false,displayName:display.ok?display.fullName:"",displayUsername:display.ok?display.username:"",displayPermissions:isDisp?clientPermissions(display.permissions):null,canPrint:canPrintOf(display),displaySessionExpiresAt:display.ok?display.expiresAt:null});
}

async function syncPulse(request, env) {
  const auth = requireAuth(request, env);
  if (!auth.ok) return json({ok:false,error:auth.error,code:"AUTH"},401);
  const { display, isPrimary } = await resolveRoleState(request, env, auth);
  if (!isPrimary && !display.ok) return json({ok:false,error:display.error,code:display.code||"DISPLAY_AUTH_REQUIRED",displayAuthRequired:true}, display.code === "DISPLAY_DISABLED" || display.code === "DISPLAY_EMERGENCY_LOCK" ? 403 : 401);
  const isDisp = display.ok && display.role === "display", isMgr = display.ok && display.role === "manager";
  let managerState = null, approvalsPending = null;
  try { if (isMgr) managerState = await managerSig(env, display.accountId); else if (isPrimary && display.ok && display.role === "admin") approvalsPending = await pendingApprovalsCount(env); } catch (_) {}
  const ready = (await getMeta(env,"authoritative_snapshot_at")) !== "";
  const generation = Number(await getMeta(env,"authoritative_generation") || 0);
  const count = await activeAuthoritativeCount(env);
  return json({ok:true,isPrimary,authoritativeReady:ready,authoritativeGeneration:generation,authoritativeRecordCount:count,actualRecordCount:count,safeReconcile:true,displayAuthenticated:!!display.ok,displayPermissions:isDisp?clientPermissions(display.permissions):null,canPrint:canPrintOf(display),displaySessionExpiresAt:display.ok?display.expiresAt:null,isManager:isMgr,managerState,approvalsPending,serverTime:now()});
}

async function claimPrimary(request, env) {
  const auth = requireAuth(request, env);
  if (!auth.ok) return json({ ok:false, error:auth.error }, 401);
  if (!auth.deviceId) return json({ ok:false, error:"معرّف الجهاز مفقود" }, 400);
  await ensureSchema(env);
  if (await adminConfigured(env)) return json({ ok:false, error:"تم تفعيل الحساب الرئيسي؛ سجّل الدخول به بدل تعيين جهاز رئيسي", code:"ADMIN_EXISTS" }, 409);
  const current = await getPrimaryDevice(env);
  if (current && current !== auth.deviceId) return json({ ok:false, error:"يوجد جهاز رئيسي محدد بالفعل", primaryDeviceId:current }, 409);
  await env.DB.prepare("INSERT INTO sync_meta(key,value) VALUES('primary_device_id',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(auth.deviceId).run();
  const ready = (await getMeta(env,"authoritative_snapshot_at")) !== "";
  return json({ ok:true, deviceId:auth.deviceId, primaryDeviceId:auth.deviceId, isPrimary:true, authoritativeReady:ready });
}

async function health(env) {
  try {
    await ensureSchema(env);
    const count = await activeAuthoritativeCount(env);
    const metaCount = Number(await getMeta(env,"authoritative_record_count") || 0);
    const seq = Number(await getMeta(env,"latest_seq") || 0);
    const ready = (await getMeta(env,"authoritative_snapshot_at")) !== "";
    return json({
      ok: true, worker: "moood", database: "mood", binding: "DB",
      safeReconcile: true, records: count, activeRecords: count, metaRecordCount: metaCount, latestSeq: seq,
      authoritativeReady: ready, authoritativeGeneration:Number(await getMeta(env,"authoritative_generation") || 0), time: new Date().toISOString()
    });
  } catch (e) {
    return json({ ok: false, error: "D1 غير جاهزة", detail: String(e?.message || e) }, 500);
  }
}

// Read-only verification: a missing family record may be removed from a display device
// only when D1 explicitly marks that exact record as deleted.
async function deletedStatus(request, env) {
  const auth = await requireDisplayOrPrimary(request, env);
  if (!auth.ok) return json({ok:false,error:auth.error,code:auth.code},401);
  await ensureSchema(env);
  let body;
  try { body = await request.json(); } catch { return json({ok:false,error:"JSON غير صالح"},400); }
  const ids = Array.isArray(body.recordIds) ? body.recordIds : [];
  if (ids.length > 2000 || ids.some(id => typeof id !== "string" || !/^r-[a-zA-Z0-9_-]{1,180}$/.test(id)))
    return json({ok:false,error:"معرّفات السجلات غير صالحة"},400);
  const deletedIds=[];
  for (let i=0;i<ids.length;i+=100) {
    const chunk=ids.slice(i,i+100);
    if (!chunk.length) continue;
    const marks=chunk.map(()=>"?").join(",");
    const result=await env.DB.prepare(`SELECT record_id FROM sync_records WHERE deleted=1 AND record_id IN (${marks}) UNION SELECT record_id FROM purged_records WHERE record_id IN (${marks})`).bind(...chunk,...chunk).all();
    for (const row of result.results||[]) deletedIds.push(row.record_id);
  }
  return json({ok:true,deletedIds});
}

async function pull(request, env) {
  const auth = await requireDisplayOrPrimary(request, env);
  if (!auth.ok) return json({ ok:false,error:auth.error,code:auth.code },auth.code==="DISPLAY_DISABLED"?403:401);

  await ensureSchema(env);
  const url = new URL(request.url);
  const since = Math.max(0, Number(url.searchParams.get("since") || 0));
  const limit = Math.min(1000, Math.max(1, Number(url.searchParams.get("limit") || 500)));

  const scope = cleanString(url.searchParams.get("scope"), 40);
  if(scope === "distributions" && auth.role === "display" && auth.permissions?.distributions === false){
    return json({ok:false,error:"هذه الوظيفة غير متاحة لهذا الحساب",code:"DISPLAY_PERMISSION_DENIED"},403);
  }
  const prefix = scope === "distributions" ? "dist:%" : scope === "records" ? "r-%" : null;
  const result = prefix
    ? await env.DB.prepare(`
      SELECT seq, record_id, operation, data_json, updated_at, version, device_id, created_at
      FROM sync_changes
      WHERE seq > ? AND record_id LIKE ?
      ORDER BY seq ASC
      LIMIT ?
    `).bind(since, prefix, limit).all()
    : await env.DB.prepare(`
      SELECT seq, record_id, operation, data_json, updated_at, version, device_id, created_at
      FROM sync_changes
      WHERE seq > ?
      ORDER BY seq ASC
      LIMIT ?
    `).bind(since, limit).all();

  const changes = (result.results || []).map(r => ({
    seq: Number(r.seq),
    recordId: r.record_id,
    operation: r.operation,
    data: r.data_json ? (auth.role === "display" ? redactDisplayData(JSON.parse(r.data_json), auth.permissions) : JSON.parse(r.data_json)) : null,
    updatedAt: Number(r.updated_at),
    version: Number(r.version),
    deviceId: r.device_id,
    createdAt: Number(r.created_at)
  }));

  const nextSince = changes.length ? changes[changes.length - 1].seq : since;
  const rscope = residenceScopeOf(auth);
  if (rscope !== "all") {
    // Outside this account's families: an addition or edit reaches the device as a removal.
    const ix = residenceIndex((await cachedActiveRows(env, 'r')).rows);
    const rawBySeq = new Map((result.results || []).map(r => [Number(r.seq), r.data_json]));
    for (const c of changes) {
      if (c.operation === "delete") continue;
      let raw = null; try { raw = JSON.parse(rawBySeq.get(c.seq) || "null"); } catch {}
      if (!residenceAllows(rscope, ix, c.recordId, raw)) { c.operation = "delete"; c.data = null; }
    }
  }
  return json({
    ok: true, since, latestSeq: Number(nextSince || 0), nextSince,
    hasMore: changes.length === limit, changes
  });
}

/* حارس الهوية: رقم هوية لا يتكرر إلا للزوج في ملفات زوجاته (القاعدة في identity-rules.js).
   يُفحص ما يُدخله الطلب فقط: تكرار قديم موجود أصلاً لا يمنع تعديل بقية بيانات صاحبه. */
async function identityGuard(env, changes) {
  const I = globalThis.MooodIdentity, before = new Map(), now = new Map(), dataOf = r => { try { return JSON.parse(r.data_json || "null"); } catch { return null; } };
  const ids = new Set(changes.filter(c => !c.deleted).map(c => I.id(c.data?.["رقم هوية الفرد"])).filter(Boolean));
  if (ids.size) {
    for (const row of (await cachedActiveRows(env, 'r')).rows) {
      const m = /"رقم هوية الفرد"\s*:\s*(?:"([^"]*)"|(\d+))/.exec(row.data_json || "");
      if (!m || !ids.has(I.id(m[1] ?? m[2]))) continue;
      const d = dataOf(row); if (d) { before.set(String(row.record_id), d); now.set(String(row.record_id), d); }
    }
    // ما يحذفه الطلب نفسه أو يغيّر هويته يُحرّر رقمه لبقية الطلب
    for (const c of changes) if (now.has(c.recordId)) {
      if (c.deleted || I.id(c.data?.["رقم هوية الفرد"]) !== I.id(now.get(c.recordId)["رقم هوية الفرد"])) now.delete(c.recordId); else now.set(c.recordId, c.data);
    }
  }
  return {
    check(recordId, data) {
      const pid = I.id(data?.["رقم هوية الفرد"]); if (!pid) return null;
      const others = [...now].filter(([id]) => id !== recordId).map(([, d]) => d);
      const clash = I.check(data, others); if (!clash) return null;
      const prev = before.get(recordId);
      return prev && I.id(prev["رقم هوية الفرد"]) === pid && I.check(prev, others) ? null : clash;
    },
    accept(recordId, data) { if (ids.has(I.id(data?.["رقم هوية الفرد"]))) now.set(recordId, data); }
  };
}

async function push(request, env) {
  const auth = await requirePrimaryDevice(request, env);
  if (!auth.ok) return json({ ok: false, error: auth.error, code: auth.code || "AUTH" }, auth.code === "READ_ONLY" ? 403 : 409);

  await ensureSchema(env);
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "بيانات JSON غير صالحة" }, 400);
  }

  const deviceId = cleanString(body.deviceId || auth.deviceId, 120);
  const incoming = Array.isArray(body.changes) ? body.changes : [];
  if (incoming.length > 200) {
    return json({ ok: false, error: "الحد الأقصى 200 تغيير في الطلب الواحد" }, 413);
  }

  const accepted = [];
  const conflicts = [];
  const skipped = [];
  const statements = [];
  const waNewDists = [];

  // V67: server-side guard for the active campaign rule (one aid type per family).
  // This is additive: it uses existing dist:* records and does not change the D1 schema.
  const hasDistributionChanges = incoming.some(x => String(x?.recordId || '').startsWith('dist:'));
  const campaignNorm = value => String(value ?? '').normalize('NFKC').normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').replace(/[ًٌٍَُِّْـٰ]/g, '')
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[إأآٱ]/g, 'ا').replace(/[ى]/g, 'ي').replace(/[ة]/g, 'ه')
    .replace(/[ـ\u200e\u200f\u202a-\u202e]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  const campaignIdNorm = value => String(value ?? '').normalize('NFKC')
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();
  const campaignFamily = record => ({
    id: campaignIdNorm(record?.familyId),
    name: campaignNorm(record?.familyName || (record?.beneficiaryType === 'عائلة' ? record?.beneficiaryName : ''))
  });
  const campaignSameFamily = (a, b) => {
    const x = campaignFamily(a), y = campaignFamily(b);
    if (x.id && y.id) return x.id === y.id;
    return !!x.name && !!y.name && x.name === y.name;
  };
  const campaignCancelled = record => {
    const status = campaignNorm(record?.workflowStatus || record?.statusLabel || '');
    return ['ملغي', 'ملغاه', 'الغاء', 'cancelled', 'canceled'].includes(status);
  };
  const campaignActive = new Map();
  if (hasDistributionChanges) {
    // D1 quota: the shared in-memory copy (one row read while nothing changed) instead of every distribution.
    const stored = { results: (await cachedActiveRows(env, 'd')).dists };
    for (const row of (stored.results || [])) {
      try {
        const value = row.data_json ? JSON.parse(row.data_json) : null;
        if (value && !campaignCancelled(value)) campaignActive.set(String(row.record_id), value);
      } catch { /* Ignore malformed legacy records; they remain untouched. */ }
    }
  }

  /* V72: حارس الحذف الجماعي. دفعة واحدة تحذف أكثر من MASS_DELETE_LIMIT سجل أسرة تُرفض كاملة ولا يُكتب منها شيء.
     السماح المؤقت يتم فقط بقرار صريح: sync_meta.allow_mass_delete_until = وقت (ms) في المستقبل. */
  const MASS_DELETE_LIMIT = 30;
  const familyDeletes = incoming.filter(x => x && x.operation === "delete" && String(x.recordId || "").startsWith("r-")).length;
  if (familyDeletes > MASS_DELETE_LIMIT) {
    const until = Number(await getMeta(env, "allow_mass_delete_until") || 0);
    if (!(until > now())) {
      return json({ ok:false, code:"MASS_DELETE_BLOCKED", error:`تم رفض دفعة تحذف ${familyDeletes} أسرة دفعة واحدة (الحد ${MASS_DELETE_LIMIT}). لم يُحذف شيء.`, deletes:familyDeletes, limit:MASS_DELETE_LIMIT, accepted:[], conflicts:[], skipped:[] }, 409);
    }
  }

  const purged = await purgedIdSet(env, incoming.map(x => cleanString(x?.recordId, 200)));
  const identities = await identityGuard(env, incoming.filter(x => validRecord(x) && String(x.recordId).startsWith("r-"))
    .map(x => ({ recordId: cleanString(x.recordId, 200), deleted: x.operation === "delete", data: x.data })));

  for (const item of incoming) {
    if (!validRecord(item)) {
      skipped.push({ opId: item?.opId || null, reason: "recordId/updatedAt غير صالح" });
      continue;
    }

    const opId = cleanString(item.opId, 200);
    const recordId = cleanString(item.recordId, 200);
    const operation = item.operation === "delete" ? "delete" : "upsert";
    // A permanently deleted record never comes back; deleting it again is already done.
    if (purged.has(recordId)) {
      if (operation === "delete") accepted.push({ opId, recordId, version: 0, updatedAt: Number(item.updatedAt), operation, purged: true });
      else conflicts.push({ opId, recordId, reason: "حُذف هذا السجل نهائياً من سلة المهملات", code: "PURGED" });
      continue;
    }
    // Explicit, authenticated family deletion only. Never infer a delete from a missing snapshot.
    // A per-operation confirmation is required in addition to primary-device authentication.
    if (operation === "delete" && recordId.startsWith("r-") && item.explicitDelete !== true) {
      conflicts.push({opId, recordId, reason:"يتطلب حذف السجل تأكيداً صريحاً", code:"EXPLICIT_DELETE_REQUIRED"});
      continue;
    }
    const updatedAt = Number(item.updatedAt);
    const baseVersion = Number(item.baseVersion || 0);
    const data = operation === "delete" ? null : (item.data ?? {});

    if (!opId) {
      skipped.push({ recordId, reason: "opId مفقود" });
      continue;
    }

    // Idempotency: if this exact operation already reached D1, report it as accepted.
    // This is important after an internet drop: the browser may retry a request that
    // the Worker already committed. It must not stay pending forever.
    const already = await env.DB.prepare(`
      SELECT seq, record_id, operation, updated_at, version
      FROM sync_changes
      WHERE op_id = ?
    `).bind(opId).first();

    if (already) {
      if (String(already.record_id) !== recordId) {
        conflicts.push({
          opId,
          recordId,
          reason: "opId مستخدم لسجل مختلف",
          serverRecordId: already.record_id
        });
      } else {
        accepted.push({
          opId,
          recordId,
          version: Number(already.version),
          updatedAt: Number(already.updated_at),
          operation: already.operation,
          idempotent: true,
          seq: Number(already.seq)
        });
      }
      continue;
    }

    const current = await env.DB.prepare(`
      SELECT record_id, updated_at, version, deleted, data_json
      FROM sync_records WHERE record_id = ?
    `).bind(recordId).first();

    if (current && baseVersion !== Number(current.version)) {
      let serverData = null;
      if (Number(current.deleted) === 0) {
        const sr = await env.DB.prepare(`SELECT data_json FROM sync_records WHERE record_id = ?`).bind(recordId).first();
        try { serverData = sr?.data_json ? JSON.parse(sr.data_json) : null; } catch { serverData = null; }
      }
      conflicts.push({
        opId,
        recordId,
        reason: "تعارض إصدار — توجد تعديلات أحدث على الخادم",
        serverUpdatedAt: Number(current.updated_at),
        serverVersion: Number(current.version),
        serverData
      });
      continue;
    }

    // V80: Historical aid is not a uniqueness constraint. Distinct recordId/opId
    // means a distinct distribution; existing opId/version conflict checks remain.
    const nextVersion = current ? Number(current.version) + 1 : 1;
    const createdAt = now();
    // A family record may only lose a filled field by having it cleared on purpose (set to empty).
    // A copy sent without a field at all (a trimmed copy from a device that never held it, such as one
    // whose ID numbers or phones were hidden) keeps the server's value for that field.
    if (operation === "upsert" && recordId.startsWith("r-") && current && Number(current.deleted) === 0 && data && typeof data === "object") {
      let prevData = null; try { prevData = JSON.parse(current.data_json || "null"); } catch { prevData = null; }
      if (prevData && typeof prevData === "object") for (const [k, v] of Object.entries(prevData)) {
        if (!Object.prototype.hasOwnProperty.call(data, k) && v !== null && v !== undefined && String(v).trim() !== "") data[k] = v;
      }
    }
    if (operation === "upsert" && recordId.startsWith("r-")) {
      const clash = identities.check(recordId, data);
      if (clash) {
        let serverData = null; if (current && Number(current.deleted) === 0) { try { serverData = JSON.parse(current.data_json || "null"); } catch {} }
        conflicts.push({ opId, recordId, reason: clash.message, code: clash.code, serverVersion: current ? Number(current.version) : null, serverData });
        continue;
      }
      identities.accept(recordId, data);
    }
    const dataJson = operation === "delete" ? null : JSON.stringify(data);

    statements.push(
      env.DB.prepare(`
        INSERT INTO sync_records
          (record_id, data_json, updated_at, version, deleted, updated_by, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(record_id) DO UPDATE SET
          data_json = excluded.data_json,
          updated_at = excluded.updated_at,
          version = excluded.version,
          deleted = excluded.deleted,
          updated_by = excluded.updated_by
      `).bind(
        recordId,
        /* V72: الحذف المنطقي يحتفظ بآخر بيانات السجل (لا تُمسح إلى {}) ليسهل الاسترجاع. كل القراءات تستثني deleted=1. */
        dataJson ?? (current?.data_json || "{}"),
        updatedAt,
        nextVersion,
        operation === "delete" ? 1 : 0,
        deviceId,
        createdAt
      ),
      env.DB.prepare(`
        INSERT INTO sync_changes
          (op_id, record_id, operation, data_json, updated_at, version, device_id, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(
        opId,
        recordId,
        operation,
        dataJson,
        updatedAt,
        nextVersion,
        deviceId,
        createdAt
      )
    );

    accepted.push({ opId, recordId, version: nextVersion, updatedAt, operation });
    if (recordId.startsWith('dist:') && !current && operation === 'upsert' && data && !campaignCancelled(data)) waNewDists.push({ recordId, data });
    if (recordId.startsWith('dist:')) {
      if (operation === 'delete' || campaignCancelled(data)) campaignActive.delete(recordId);
      else campaignActive.set(recordId, data);
    }
  }

  if (statements.length) {
    try {
      await env.DB.batch(statements);
    } catch (e) {
      // Nothing is reported as accepted if the atomic D1 batch failed.
      return json({
        ok: false,
        error: "فشل حفظ دفعة المزامنة في D1",
        detail: String(e?.message || e),
        accepted: [],
        conflicts,
        skipped
      }, 500);
    }
  }

  if (waNewDists.length) { try { waReady(); await waDistributions(env, waNewDists); } catch (e) { console.log('wa dist enqueue failed', String(e?.message || e)); } }
  const latest = await env.DB.prepare("SELECT seq FROM sync_changes ORDER BY seq DESC LIMIT 1").first();
  await setMeta(env,"latest_seq",Number(latest?.seq||0));
  const changedRecords = accepted.some(x => String(x.recordId || "").startsWith("r-"));
  let authoritativeGeneration = Number(await getMeta(env,"authoritative_generation") || 0);
  if (changedRecords) {
    authoritativeGeneration += 1;
    await setMeta(env,"authoritative_generation", authoritativeGeneration);
    await setMeta(env,"authoritative_snapshot_at", now());
    await setMeta(env,"authoritative_record_count", await activeAuthoritativeCount(env));
  }
  return json({ ok:true, accepted, conflicts, skipped, latestSeq:Number(latest?.seq||0), authoritativeGeneration });
}

/* ===== V72: primary-reconcile آمن =====
   - لا حذف نهائياً ولا حذف منطقي بسبب غياب السجل عن incoming.
   - لا إحياء لسجل محذوف، ولا استبدال لسجل موجود.
   - يُدخل فقط سجلاً غير موجود إطلاقاً في sync_records (بقيد ON CONFLICT DO NOTHING لمنع التكرار).
   - كل الأعداد المعادة وقيم authoritative_* مصدرها قاعدة البيانات لا الجهاز.
   - kill switch: المتغير PRIMARY_RECONCILE_MODE=off أو sync_meta.primary_reconcile_mode=off => لا كتابة إطلاقاً.
   - body.dryRun=true => تقرير مقارنة فقط دون أي كتابة. */
async function activeAuthoritativeCount(env) {
  await ensureSchema(env);
  const k = await env.DB.prepare("SELECT n FROM sync_counters WHERE key='active_r'").first();
  if (k && Number.isFinite(Number(k.n)) && Number(k.n) >= 0) return Number(k.n);
  return await recountActiveRecords(env);
}
/* Active family rows (r-) and distribution rows (dist:), kept in this worker's memory between requests.
   One small read of the two revisions checks them; a kind is reread only after it changed. */
const __rowsCache = { r: null, d: null }, __rowsLoading = { r: null, d: null };
const ROW_KINDS = {
  r: { key: 'rev_r', sql: "SELECT record_id,data_json,updated_at,version FROM sync_records WHERE deleted=0 AND record_id >= 'r-' AND record_id < 'r.' AND record_id LIKE 'r-%' ORDER BY record_id" },
  d: { key: 'rev_d', sql: "SELECT record_id,data_json,updated_at,version FROM sync_records WHERE deleted=0 AND record_id >= 'dist:' AND record_id < 'dist;' AND record_id LIKE 'dist:%' ORDER BY record_id" }
};
async function recordRevisions(env) {
  await ensureSchema(env);
  const r = await env.DB.prepare("SELECT key,n FROM sync_counters WHERE key IN ('rev_r','rev_d')").all();
  const out = { r: 0, d: 0 };
  for (const x of r.results || []) out[x.key === 'rev_r' ? 'r' : 'd'] = Number(x.n || 0);
  return out;
}
async function cachedRowsOf(env, kind, rev) {
  const hit = __rowsCache[kind];
  if (hit && rev > 0 && hit.rev === rev) return hit.rows;
  const loading = __rowsLoading[kind];
  if (loading && loading.rev === rev) return loading.p;
  const p = env.DB.prepare(ROW_KINDS[kind].sql).all().then(res => {
    const rows = res.results || [];
    if (rev > 0) __rowsCache[kind] = { rev, rows };
    return rows;
  });
  __rowsLoading[kind] = { rev, p };
  try { return await p; } finally { if (__rowsLoading[kind]?.p === p) __rowsLoading[kind] = null; }
}
async function cachedActiveRows(env, kinds = 'rd') {
  const rev = await recordRevisions(env);
  const [rows, dists] = await Promise.all([kinds.includes('r') ? cachedRowsOf(env, 'r', rev.r) : [], kinds.includes('d') ? cachedRowsOf(env, 'd', rev.d) : []]);
  return { rows, dists };
}
/* Full recount (reads every record): only for repair and the admin refresh, never on the frequent paths. */
async function recountActiveRecords(env) {
  await ensureSchema(env);
  const r = await env.DB.prepare("SELECT COUNT(*) AS c FROM sync_records WHERE deleted=0 AND record_id >= 'r-' AND record_id < 'r.' AND record_id LIKE 'r-%'").first();
  const c = Number(r?.c || 0);
  await env.DB.prepare("INSERT INTO sync_counters(key,n) VALUES('active_r',?) ON CONFLICT(key) DO UPDATE SET n=excluded.n").bind(c).run();
  return c;
}
async function primaryReconcileMode(env) {
  const fromEnv = cleanString(env.PRIMARY_RECONCILE_MODE || "", 20).toLowerCase();
  const m = fromEnv || (await getMeta(env, "primary_reconcile_mode")).toLowerCase();
  return m === "off" ? "off" : "safe";
}
function reconcileLabel(id, data) {
  return { recordId: id, headName: cleanString(data?.["اسم رب الأسرة"], 120), name: cleanString(data?.["اسم الفرد"], 120) };
}
async function primaryReconcile(request, env) {
  const auth = await requirePrimaryDevice(request, env);
  if (!auth.ok) return json({ok:false,error:auth.error,code:auth.code||"AUTH"}, auth.code==="READ_ONLY"?403:409);
  await ensureSchema(env);
  let body; try { body=await request.json(); } catch { return json({ok:false,error:"JSON غير صالح"},400); }
  const records=Array.isArray(body.records)?body.records:[];
  if(records.length>5000) return json({ok:false,error:"عدد السجلات كبير"},413);
  const mode = await primaryReconcileMode(env);
  const dryRun = body.dryRun === true || mode === "off";

  const current=await env.DB.prepare("SELECT record_id,data_json,version,deleted FROM sync_records WHERE record_id >= 'r-' AND record_id < 'r.' AND record_id LIKE 'r-%'").all();
  const existing=new Map((current.results||[]).map(r=>[String(r.record_id),r]));
  const incoming=new Map();
  for(const item of records){
    const id=cleanString(item?.recordId,200);
    if(!id || !id.startsWith("r-")) continue;
    if(!item.data || typeof item.data!=="object") continue;
    incoming.set(id,item.data);
  }

  const toInsert=[], deletedOnServer=[], differing=[], missingFromIncoming=[];
  for(const id of await purgedIdSet(env,[...incoming.keys()])) incoming.delete(id);
  for(const [id,data] of incoming){
    const old=existing.get(id);
    if(!old) toInsert.push([id,data]);
    else if(Number(old.deleted)===1) deletedOnServer.push(id);
    else if(old.data_json!==JSON.stringify(data)) differing.push(id);
  }
  for(const [id,old] of existing){
    if(Number(old.deleted)===1 || incoming.has(id)) continue;
    let d={}; try{ d=JSON.parse(old.data_json||"{}"); }catch{}
    missingFromIncoming.push(reconcileLabel(id,d));
  }

  // سجل جديد برقم هوية موجود لغيره لا يُدخل (إلا الزوج في ملف زوجة أخرى)
  const duplicateIds=[];
  if(toInsert.length){
    const guard=await identityGuard(env,toInsert.map(([recordId,data])=>({recordId,data})));
    const kept=toInsert.filter(([id,data])=>{if(guard.check(id,data)){duplicateIds.push(id);return false}guard.accept(id,data);return true});
    toInsert.length=0;toInsert.push(...kept);
  }

  const t=now(); let inserted=0;
  if(!dryRun && toInsert.length){
    for(let i=0;i<toInsert.length;i+=50){
      const stmts=[];
      for(const [id,data] of toInsert.slice(i,i+50)){
        const dataJson=JSON.stringify(data);
        stmts.push(
          env.DB.prepare(`INSERT INTO sync_records(record_id,data_json,updated_at,version,deleted,updated_by,created_at) VALUES(?,?,?,1,0,?,?) ON CONFLICT(record_id) DO NOTHING`).bind(id,dataJson,t,auth.deviceId,t),
          env.DB.prepare(`INSERT INTO sync_changes(op_id,record_id,operation,data_json,updated_at,version,device_id,created_at) VALUES(?,?,'upsert',?,?,1,?,?)`).bind(crypto.randomUUID(),id,dataJson,t,auth.deviceId,t)
        );
      }
      await env.DB.batch(stmts);
      inserted+=stmts.length/2;
    }
  }

  const actualActive=await activeAuthoritativeCount(env);
  let authoritativeGeneration = Number(await getMeta(env,"authoritative_generation") || 0);
  if(!dryRun){
    // قيم metadata تُحسب من قاعدة البيانات فقط، لا من incoming.
    if(inserted>0){
      authoritativeGeneration += 1;
      await setMeta(env,"authoritative_generation",authoritativeGeneration);
      await setMeta(env,"authoritative_snapshot_at",t);
    } else if((await getMeta(env,"authoritative_snapshot_at"))===""){
      await setMeta(env,"authoritative_snapshot_at",t);
    }
    await setMeta(env,"authoritative_record_count",actualActive);
  }
  const latest=await env.DB.prepare("SELECT seq FROM sync_changes ORDER BY seq DESC LIMIT 1").first();
  if(!dryRun) await setMeta(env,"latest_seq",Number(latest?.seq||0));
  return json({
    ok:true, safeMode:true, mode, dryRun, skipped: mode==="off",
    authoritativeReady:true, actualActiveCount:actualActive, recordCount:actualActive,
    incomingCount:incoming.size, inserted, deleted:0, changed:inserted,
    insertedIds: toInsert.slice(0,200).map(x=>x[0]), duplicateIds:duplicateIds.slice(0,200),
    missingFromIncomingCount:missingFromIncoming.length, missingFromIncoming,
    deletedOnServerCount:deletedOnServer.length, deletedOnServerIds:deletedOnServer.slice(0,200),
    differingCount:differing.length, differingIds:differing.slice(0,200),
    authoritativeGeneration, latestSeq:Number(latest?.seq||0)
  });
}

/* مسار إداري منفصل وصريح: لا يلمس أي سجل. يقارن metadata بالعدد الفعلي، وعند confirm يصحّح العدد ويزيد generation
   ليجبر الأجهزة على إعادة سحب اللقطة (مثلاً بعد استعادة سجلات مباشرة في D1). */
async function refreshAuthoritativeMeta(request, env) {
  const auth = await requirePrimaryDevice(request, env);
  if (!auth.ok) return json({ok:false,error:auth.error,code:auth.code||"AUTH"}, auth.code==="READ_ONLY"?403:409);
  await ensureSchema(env);
  let body={}; try { body=await request.json(); } catch {}
  const actual=await recountActiveRecords(env);
  const before={ generation:Number(await getMeta(env,"authoritative_generation")||0), recordCount:Number(await getMeta(env,"authoritative_record_count")||0) };
  if(body.confirm!=="REFRESH_AUTHORITATIVE_META") return json({ok:true,applied:false,before,actualActiveCount:actual,note:"تقرير فقط. أرسل confirm=REFRESH_AUTHORITATIVE_META للتطبيق (يكتب metadata فقط)."});
  const generation=before.generation+1;
  await setMeta(env,"authoritative_generation",generation);
  await setMeta(env,"authoritative_record_count",actual);
  await setMeta(env,"authoritative_snapshot_at",now());
  return json({ok:true,applied:true,before,after:{generation,recordCount:actual}});
}



// Phase D1: authenticated, read-only integrity dashboard. No backup or deletion writes.
async function syncIntegrityDashboard(request, env) {
  const auth = await requirePrimaryDevice(request, env);
  if (!auth.ok) return json({ok:false,error:auth.error,code:auth.code||'AUTH'},403);
  await ensureSchema(env);
  const counts = await env.DB.prepare(`SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN deleted=0 THEN 1 ELSE 0 END),0) AS active, COALESCE(SUM(CASE WHEN deleted=1 THEN 1 ELSE 0 END),0) AS deleted FROM sync_records`).first();
  const latest = await env.DB.prepare(`SELECT COALESCE(MAX(seq),0) AS seq FROM sync_changes`).first();
  const recent = await env.DB.prepare(`SELECT seq,record_id,operation,version,created_at FROM sync_changes WHERE operation='delete' ORDER BY seq DESC LIMIT 40`).all();
  const bursts = await env.DB.prepare(`SELECT CAST(created_at/60000 AS INTEGER) AS minute_bucket, COUNT(*) AS deletes, MIN(seq) AS first_seq, MAX(seq) AS last_seq FROM sync_changes WHERE operation='delete' AND created_at >= ? GROUP BY CAST(created_at/60000 AS INTEGER) HAVING COUNT(*) >= 5 ORDER BY minute_bucket DESC LIMIT 15`).bind(Date.now()-30*86400000).all();
  const tables = await env.DB.prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'sync_records_backup_%' ORDER BY name DESC LIMIT 20`).all();
  const backupTables = (tables.results||[]).map(x=>x.name).filter(x=>/^sync_records_backup_[0-9]{8}$/.test(x));
  return json({ok:true,readOnly:true,generatedAt:Date.now(),counts,latestSeq:latest?.seq||0,recentDeletes:recent.results||[],deleteBursts:bursts.results||[],backupTables,notes:['الدفعات التاريخية لا تعني بالضرورة أن السجلات ما زالت محذوفة','وجود جدول احتياطي لا يثبت صلاحية الاستعادة منه','لا توجد نسخ احتياطية تلقائية مفعّلة بواسطة هذه المرحلة']});
}

// Phase C1: administrator-only, read-only recovery discovery. No restoration or deletion here.
async function recoveryInspect(request, env) {
  const auth = await requirePrimaryDevice(request, env);
  if (!auth.ok) return json({ok:false,error:auth.error,code:auth.code||"AUTH"},403);
  let body;
  try { body = await request.json(); } catch { return json({ok:false,error:"Invalid JSON"},400); }
  const recordId = cleanString(body?.recordId || "",200);
  if (!/^r-[a-zA-Z0-9-]{3,190}$/.test(recordId)) return json({ok:false,error:"معرف السجل غير صالح"},400);
  await ensureSchema(env);
  const current = await env.DB.prepare(`SELECT record_id,data_json,deleted,version,updated_at FROM sync_records WHERE record_id=?`).bind(recordId).first();
  const history = await env.DB.prepare(`SELECT seq,operation,version,created_at,updated_at,data_json FROM sync_changes WHERE record_id=? ORDER BY seq DESC LIMIT 30`).bind(recordId).all();
  const backups = [];
  const tables = await env.DB.prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'sync_records_backup_%' ORDER BY name DESC LIMIT 12`).all();
  for (const t of (tables.results||[])) {
    if (!/^sync_records_backup_[0-9]{8}$/.test(t.name)) continue;
    const row = await env.DB.prepare(`SELECT record_id,data_json,deleted,version,updated_at FROM "${t.name}" WHERE record_id=?`).bind(recordId).first();
    if (row) backups.push({source:t.name,record:row});
  }
  return json({ok:true,recordId,current:current||null,history:history.results||[],backups,readOnly:true});
}
async function recoveryDeletedList(request,env) {
  const auth = await requirePrimaryDevice(request,env);
  if (!auth.ok) return json({ok:false,error:auth.error,code:auth.code||"AUTH"},403);
  await ensureSchema(env);
  const u = new URL(request.url);
  const after = cleanString(u.searchParams.get('after')||'',200);
  const limit = Math.max(1,Math.min(50,Number(u.searchParams.get('limit')||25)||25));
  const r = await env.DB.prepare(`SELECT record_id,version,updated_at FROM sync_records WHERE deleted=1 AND record_id >= 'r-' AND record_id < 'r.' AND record_id LIKE 'r-%' AND record_id>? ORDER BY record_id LIMIT ?`).bind(after,limit).all();
  const rows = r.results||[];
  return json({ok:true,items:rows,nextAfter:rows.length===limit?rows[rows.length-1].record_id:null,readOnly:true});
}


// Phase C3: admin-only optimistic, versioned recovery. Never overwrite an active record.
async function recoveryC3Restore(request, env) {
 const auth=await requirePrimaryDevice(request,env);
 if(!auth.ok)return json({ok:false,error:auth.error,code:auth.code||'AUTH'},403);
 let b;try{b=await request.json()}catch{return json({ok:false,error:'طلب غير صالح'},400)}
 const id=cleanString(b.recordId||'',200), seq=Number(b.sourceSeq), expected=Number(b.expectedVersion);
 if(!/^r-[a-zA-Z0-9-]{3,190}$/.test(id)||!Number.isSafeInteger(seq)||seq<=0||!Number.isSafeInteger(expected)||expected<1||b.confirm!==true)return json({ok:false,error:'معرف السجل أو مصدر الاستعادة أو التأكيد غير صالح'},400);
 await ensureSchema(env);
 const current=await env.DB.prepare('SELECT record_id,version,deleted FROM sync_records WHERE record_id=?').bind(id).first();
 if(!current)return json({ok:false,error:'السجل غير موجود في sync_records؛ لا يمكن استعادته بهذه الطريقة'},404);
 if(Number(current.deleted)!==1)return json({ok:false,error:'السجل نشط بالفعل، لن تتم الكتابة فوقه',code:'ALREADY_ACTIVE'},409);
 if(Number(current.version)!==expected)return json({ok:false,error:'تغير إصدار السجل، أعد الفحص قبل الاستعادة',code:'STALE_PREVIEW'},409);
 const source=await env.DB.prepare("SELECT data_json FROM sync_changes WHERE seq=? AND record_id=? AND operation='upsert'").bind(seq,id).first();
 if(!source?.data_json)return json({ok:false,error:'لا توجد نسخة upsert موثقة بهذا التسلسل'},404);
 let data;try{data=JSON.parse(source.data_json)}catch{return json({ok:false,error:'النسخة التاريخية غير قابلة للقراءة'},422)}
 if(!data||typeof data!=='object'||Array.isArray(data))return json({ok:false,error:'محتوى النسخة التاريخية غير صالح'},422);
 const t=now(), next=expected+1, op='recovery-c3:'+id+':'+next;
 // D1 batch executes as one transaction. Both statements require the same deleted version.
 try{
  const result=await env.DB.batch([
   env.DB.prepare("INSERT INTO sync_changes(op_id,record_id,operation,data_json,updated_at,version,device_id,created_at) SELECT ?,record_id,'upsert',?, ?, ?, ?, ? FROM sync_records WHERE record_id=? AND deleted=1 AND version=?").bind(op,source.data_json,t,next,auth.deviceId||'recovery-c3',t,id,expected),
   env.DB.prepare('UPDATE sync_records SET data_json=?,deleted=0,version=?,updated_at=?,updated_by=? WHERE record_id=? AND deleted=1 AND version=? RETURNING record_id').bind(source.data_json,next,t,auth.deviceId||'recovery-c3',id,expected)
  ]);
  if(Number(result[0]?.meta?.changes)!==1||(result[1]?.results||[]).length!==1)return json({ok:false,error:'لم تتم الاستعادة بسبب تغيير متزامن؛ افحص السجل مجددًا',code:'CONFLICT'},409);
  return json({ok:true,recordId:id,version:next,sourceSeq:seq,message:'تمت الاستعادة بنجاح؛ اجلب التحديثات بعد التأكد من السجل'});
 }catch(e){return json({ok:false,error:'تعذر إتمام الاستعادة. أعد فحص السجل ولا تكرر الطلب عشوائيًا',code:'RECOVERY_FAILED'},409)}
}

/* ===== سلة المهملات: عرض السجلات المحذوفة، استرجاعها، أو حذفها نهائياً من D1 =====
   الحذف العادي في التطبيق منطقي (deleted=1) ويحتفظ بالبيانات. الحذف النهائي يزيل السجل وكل نسخه
   التاريخية من D1 ويترك فقط معرّفه في purged_records حتى لا يعيده أي جهاز قديم. */
const TRASH_ID = /^(r-[A-Za-z0-9_-]{1,190}|dist:[A-Za-z0-9_.:-]{1,190})$/;
function trashIds(value, max = 200) {
  const ids = [...new Set((Array.isArray(value) ? value : []).map(x => String(x ?? "")))];
  if (!ids.length || ids.length > max || ids.some(id => !TRASH_ID.test(id))) return null;
  return ids;
}
function trashData(raw) {
  try {
    const value = raw ? JSON.parse(raw) : null;
    return value && typeof value === "object" && !Array.isArray(value) && Object.keys(value).length ? value : null;
  } catch { return null; }
}
function trashIdentity(value) {
  return String(value ?? "").normalize("NFKC")
    .replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[۰-۹]/g, d => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[^\p{L}\p{N}]/gu, "");
}
async function purgedIdSet(env, ids) {
  const list = [...new Set(ids.filter(Boolean))], out = new Set();
  for (let i = 0; i < list.length; i += 90) {
    const chunk = list.slice(i, i + 90);
    const r = await env.DB.prepare(`SELECT record_id FROM purged_records WHERE record_id IN (${chunk.map(() => "?").join(",")})`).bind(...chunk).all();
    for (const row of r.results || []) out.add(String(row.record_id));
  }
  return out;
}
// Older deletes cleared data_json; fall back to the last saved copy in the change log.
async function trashFillData(env, items) {
  const blank = items.filter(x => !x.data).map(x => x.id);
  for (let i = 0; i < blank.length; i += 90) {
    const chunk = blank.slice(i, i + 90);
    const r = await env.DB.prepare(`SELECT record_id,data_json FROM sync_changes WHERE seq IN (
      SELECT MAX(seq) FROM sync_changes WHERE operation='upsert' AND data_json IS NOT NULL
      AND record_id IN (${chunk.map(() => "?").join(",")}) GROUP BY record_id)`).bind(...chunk).all();
    const found = new Map((r.results || []).map(x => [String(x.record_id), trashData(x.data_json)]));
    for (const item of items) if (!item.data && found.get(item.id)) { item.data = found.get(item.id); item.dataJson = JSON.stringify(item.data); }
  }
}
async function trashActiveIdentities(env) {
  // D1 quota: uses the shared in-memory copy of the active records (one row read while nothing changed).
  const { rows } = await cachedActiveRows(env, 'r');
  const families = new Set(), people = new Map(); // people: رقم الهوية ← سجلاته النشطة
  for (const row of rows) {
    let d; try { d = JSON.parse(row.data_json || '{}'); } catch { continue; }
    const f = trashIdentity(d?.['رقم هوية الأسرة']), p = trashIdentity(d?.['رقم هوية الفرد']);
    if (f) families.add(f);
    if (p) people.set(p, [...(people.get(p) || []), d]);
  }
  return { families, people };
}

async function trashList(request, env) {
  const auth = await requirePrimaryDevice(request, env);
  if (!auth.ok) return json({ ok:false, error:auth.error, code:auth.code || "AUTH" }, 403);
  await ensureSchema(env);
  const LIMIT = 5000;
  // D1 quota: the deleted-records index holds only the trash, so the active records are never read here.
  const rows = (await env.DB.prepare(`SELECT record_id,data_json,updated_at FROM sync_records INDEXED BY idx_sync_records_trash
    WHERE deleted=1 AND (record_id LIKE 'r-%' OR record_id LIKE 'dist:%') ORDER BY updated_at DESC LIMIT ?`).bind(LIMIT).all()).results || [];
  const items = rows.map(r => ({ id:String(r.record_id), data:trashData(r.data_json), at:Number(r.updated_at) || 0 }));
  await trashFillData(env, items);
  const active = await trashActiveIdentities(env);
  const text = v => cleanString(v ?? "", 160);
  const families = new Map(), distributions = [];
  for (const item of items) {
    const d = item.data || {};
    if (item.id.startsWith("dist:")) {
      distributions.push({ id:item.id, name:text(d.beneficiaryName), beneficiaryType:text(d.beneficiaryType), family:text(d.familyName),
        familyId:text(d.familyId), type:text(d.type), quantity:text(d.quantity), unit:text(d.unit), date:text(d.date),
        reference:text(d.reference), deletedAt:item.at, empty:!item.data });
      continue;
    }
    const fid = trashIdentity(d["رقم هوية الأسرة"]);
    const key = fid || "unknown:" + item.id;
    let family = families.get(key);
    if (!family) {
      family = { key, familyId:text(d["رقم هوية الأسرة"]), head:text(d["اسم رب الأسرة"]), phone:text(d["رقم الجوال"]),
        governorate:text(d["المحافظة الأصلية"]), familyActive:!!fid && active.families.has(fid), deletedAt:0, members:[] };
      families.set(key, family);
    }
    if (!family.head && d["اسم رب الأسرة"]) family.head = text(d["اسم رب الأسرة"]);
    const pid = trashIdentity(d["رقم هوية الفرد"]);
    family.deletedAt = Math.max(family.deletedAt, item.at);
    family.members.push({ id:item.id, name:text(d["اسم الفرد"]), identity:text(d["رقم هوية الفرد"]), relation:text(d["صلة القرابة"]),
      deletedAt:item.at, identityInUse:!!pid && !!globalThis.MooodIdentity.check(d, active.people.get(pid)), empty:!item.data });
  }
  const list = [...families.values()].sort((a, b) => b.deletedAt - a.deletedAt);
  return json({ ok:true, families:list, distributions, total:items.length, truncated:rows.length === LIMIT });
}

async function trashPurge(request, env) {
  const auth = await requirePrimaryDevice(request, env);
  if (!auth.ok) return json({ ok:false, error:auth.error, code:auth.code || "AUTH" }, 403);
  let body; try { body = await request.json(); } catch { return json({ ok:false, error:"JSON غير صالح" }, 400); }
  if (body?.confirm !== "PURGE") return json({ ok:false, error:"تأكيد الحذف النهائي مفقود" }, 400);
  const ids = trashIds(body.recordIds);
  if (!ids) return json({ ok:false, error:"معرّفات السجلات غير صالحة (الحد 200 في الطلب)" }, 400);
  await ensureSchema(env);
  const tables = await env.DB.prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'sync_records_backup_%'`).all();
  const backups = (tables.results || []).map(x => x.name).filter(x => /^sync_records_backup_[0-9]{8}$/.test(x));
  const t = now(), by = cleanString(auth.deviceId || "admin", 120), purgedIds = [];
  for (let i = 0; i < ids.length; i += 20) {
    const chunk = ids.slice(i, i + 20), statements = [], finals = [];
    for (const id of chunk) {
      // Every statement requires the record to still be in the trash, so an active record is never touched.
      const inTrash = "EXISTS(SELECT 1 FROM sync_records WHERE record_id=? AND deleted=1)";
      statements.push(env.DB.prepare(`INSERT OR IGNORE INTO purged_records(record_id,purged_at,purged_by) SELECT record_id,?,? FROM sync_records WHERE record_id=? AND deleted=1`).bind(t, by, id));
      statements.push(env.DB.prepare(`DELETE FROM sync_changes WHERE record_id=? AND (operation='upsert' OR data_json IS NOT NULL) AND ${inTrash}`).bind(id, id));
      for (const b of backups) statements.push(env.DB.prepare(`DELETE FROM "${b}" WHERE record_id=? AND ${inTrash}`).bind(id, id));
      finals.push([id, statements.length]);
      statements.push(env.DB.prepare(`DELETE FROM sync_records WHERE record_id=? AND deleted=1 RETURNING record_id`).bind(id));
    }
    const result = await env.DB.batch(statements);
    // triggers on sync_records add to meta.changes, so count the returned rows instead
    for (const [id, index] of finals) if ((result[index]?.results || []).length === 1) purgedIds.push(id);
  }
  const done = new Set(purgedIds);
  return json({ ok:true, purged:purgedIds.length, purgedIds, notInTrash:ids.filter(id => !done.has(id)) });
}

async function trashRestore(request, env) {
  const auth = await requirePrimaryDevice(request, env);
  if (!auth.ok) return json({ ok:false, error:auth.error, code:auth.code || "AUTH" }, 403);
  let body; try { body = await request.json(); } catch { return json({ ok:false, error:"JSON غير صالح" }, 400); }
  if (body?.confirm !== true) return json({ ok:false, error:"تأكيد الاسترجاع مفقود" }, 400);
  const ids = trashIds(body.recordIds);
  if (!ids) return json({ ok:false, error:"معرّفات السجلات غير صالحة (الحد 200 في الطلب)" }, 400);
  await ensureSchema(env);
  const items = [];
  for (let i = 0; i < ids.length; i += 90) {
    const chunk = ids.slice(i, i + 90);
    const r = await env.DB.prepare(`SELECT record_id,data_json,version FROM sync_records WHERE deleted=1 AND record_id IN (${chunk.map(() => "?").join(",")})`).bind(...chunk).all();
    for (const row of r.results || []) { const data = trashData(row.data_json); items.push({ id:String(row.record_id), version:Number(row.version), data, dataJson:data ? row.data_json : null }); }
  }
  await trashFillData(env, items);
  const active = await trashActiveIdentities(env);
  const refused = [], ready = [];
  for (const item of items) {
    if (!item.data) { refused.push({ id:item.id, reason:"لا توجد بيانات محفوظة لهذا السجل" }); continue; }
    if (item.id.startsWith("r-")) {
      const pid = trashIdentity(item.data["رقم هوية الفرد"]);
      if (pid && globalThis.MooodIdentity.check(item.data, active.people.get(pid))) { refused.push({ id:item.id, reason:"رقم الهوية مستخدم في سجل نشط" }); continue; }
      if (pid) active.people.set(pid, [...(active.people.get(pid) || []), item.data]);
    }
    ready.push(item);
  }
  const t = now(), by = cleanString(auth.deviceId || "trash-restore", 120), restoredIds = [];
  for (let i = 0; i < ready.length; i += 40) {
    const chunk = ready.slice(i, i + 40), statements = [];
    for (const item of chunk) {
      const next = item.version + 1;
      statements.push(env.DB.prepare(`INSERT INTO sync_changes(op_id,record_id,operation,data_json,updated_at,version,device_id,created_at)
        SELECT ?,record_id,'upsert',?,?,?,?,? FROM sync_records WHERE record_id=? AND deleted=1 AND version=?`)
        .bind("trash-restore:" + item.id + ":" + next, item.dataJson, t, next, by, t, item.id, item.version));
      statements.push(env.DB.prepare(`UPDATE sync_records SET data_json=?,deleted=0,version=?,updated_at=?,updated_by=? WHERE record_id=? AND deleted=1 AND version=? RETURNING record_id`)
        .bind(item.dataJson, next, t, by, item.id, item.version));
    }
    const result = await env.DB.batch(statements);
    chunk.forEach((item, k) => { if ((result[k * 2 + 1]?.results || []).length === 1) restoredIds.push(item.id); });
  }
  const latest = await env.DB.prepare("SELECT COALESCE(MAX(seq),0) AS seq FROM sync_changes").first();
  let authoritativeGeneration = Number(await getMeta(env, "authoritative_generation") || 0);
  if (restoredIds.length) await setMeta(env, "latest_seq", Number(latest?.seq || 0));
  if (restoredIds.some(id => id.startsWith("r-"))) {
    authoritativeGeneration += 1;
    await setMeta(env, "authoritative_generation", authoritativeGeneration);
    await setMeta(env, "authoritative_snapshot_at", t);
    await setMeta(env, "authoritative_record_count", await activeAuthoritativeCount(env));
  }
  const found = new Set(items.map(x => x.id));
  for (const id of ids) if (!found.has(id)) refused.push({ id, reason:"السجل ليس في سلة المهملات" });
  return json({ ok:true, restored:restoredIds.length, restoredIds, refused, authoritativeGeneration });
}

// Counts behind the notification badges: requests that are still waiting for a decision.
async function adminNotificationCounts(request, env) {
  const auth = await requirePrimaryDevice(request, env);
  if (!auth.ok) return json({ ok:false, error:auth.error, code:auth.code || "AUTH" }, 403);
  const out = { ok:true, familyUpdates:null, familyIntake:null, approvals:null };
  try { out.approvals = await pendingApprovalsCount(env); } catch { out.approvals = 0; }
  try {
    const r = await env.DB.prepare("SELECT COUNT(*) AS c FROM family_update_requests WHERE status IN ('new','reviewing')").first();
    out.familyUpdates = Number(r?.c || 0);
  } catch { out.familyUpdates = 0; }
  const authorization = request.headers.get("Authorization");
  if (env.ABU_OREIBAN_ADMIN && authorization?.startsWith("Bearer ")) {
    try {
      const destination = new URL("https://abu-oreiban-admin.internal/api/family-intake/mood-review");
      const r = await env.ABU_OREIBAN_ADMIN.fetch(destination, { headers:{ Authorization:authorization, Origin:destination.origin } });
      if (r.ok) out.familyIntake = ((await r.json()).requests || []).length;
    } catch { /* the badge keeps its last value */ }
  }
  return json(out);
}


/* Residence scope: which family records an account may receive. A family follows its head's
   "داخل/خارج المخيم" (else its most common value); records without a family use their own value.
   Worked out once per in-memory copy of the records. */
const residenceIndexMemo=new WeakMap();
const RES_HEAD=/^\s*رب\s*ال[اأ]سر[ةه]\s*$/;
function residenceOf(v){v=String(v||"").trim();return v==="داخل المخيم"?"inside":v==="خارج المخيم"?"outside":""}
function residenceIndex(all){
  let ix=residenceIndexMemo.get(all);if(ix)return ix;
  const fams=new Map(),recFam=new Map(),own=new Map();
  for(const r of all){let d;try{d=JSON.parse(r.data_json||"{}")}catch{d={}}
    const id=String(r.record_id),fam=String(d["رقم هوية الأسرة"]||"").trim()||String(d["اسم رب الأسرة"]||"").trim(),res=residenceOf(d["داخل/خارج المخيم"]);
    own.set(id,res);if(!fam)continue;recFam.set(id,fam);
    let f=fams.get(fam);if(!f){f={head:null,n:{inside:0,outside:0}};fams.set(fam,f)}
    if(res)f.n[res]++;if(RES_HEAD.test(String(d["صلة القرابة"]||""))&&res)f.head=res}
  const famRes=new Map();for(const [k,f] of fams)famRes.set(k,f.head||(f.n.inside>f.n.outside?"inside":f.n.outside>f.n.inside?"outside":""));
  const recRes=new Map();for(const [id,res] of own){const fam=recFam.get(id);recRes.set(id,fam?famRes.get(fam):res)}
  const familyIds=new Map();for(const [k,v] of famRes)familyIds.set(k,v);
  ix={recRes,famRes:familyIds,count:{inside:0,outside:0}};for(const v of recRes.values())if(v)ix.count[v]++;
  residenceIndexMemo.set(all,ix);return ix;
}
function residenceScopeOf(auth){return auth&&auth.ok&&auth.role==="display"?(auth.permissions?.residenceScope||"all"):"all"}
/* Whether one change may reach a scoped account. A record follows the current server copy of its family,
   then its own data; a distribution follows the family it was given to. */
function residenceAllows(scope,ix,recordId,data){
  if(scope==="all")return true;
  recordId=String(recordId||"");
  if(recordId.startsWith("dist:")){const fid=String(data?.familyId||"").trim();if(!fid)return false;const r=ix.famRes.get(fid);return r?r===scope:false}
  let r=ix.recRes.get(recordId);
  if(r===undefined&&data){const fam=String(data["رقم هوية الأسرة"]||"").trim();r=(fam&&ix.famRes.get(fam))||residenceOf(data["داخل/خارج المخيم"])}
  return r===scope;
}
async function authoritativeSnapshot(request, env) {
  const auth = await requireDisplayOrPrimary(request, env);
  if (!auth.ok) return json({ok:false,error:auth.error,code:auth.code},auth.code==="DISPLAY_DISABLED"?403:401);
  await ensureSchema(env);
  const generation = Number(await getMeta(env,"authoritative_generation") || 0);
  const ready = (await getMeta(env,"authoritative_snapshot_at")) !== "";
  if (!ready) return json({ok:false,error:"لم يتم اعتماد بيانات الجهاز الرئيسي بعد",code:"NOT_READY"},409);
  const url = new URL(request.url);
  const after = cleanString(url.searchParams.get("after"),200);
  // pages come from memory (no D1 read per row), so a page can be large: a new device needs 1–2 requests
  const limit = Math.min(1000, Math.max(1, Number(url.searchParams.get("limit") || 250)));
  // D1 quota: pages come from the in-memory copy of the family records (one small read while nothing changed).
  const all = (await cachedActiveRows(env, 'r')).rows;
  let lo = 0, hi = all.length;
  if (after) { while (lo < hi) { const mid = (lo + hi) >> 1; if (String(all[mid].record_id) <= after) lo = mid + 1; else hi = mid; } } else lo = 0;
  const slice = all.slice(lo, lo + limit);
  const scope = residenceScopeOf(auth), ix = scope === "all" ? null : residenceIndex(all);
  const result = { results: ix ? slice.filter(r => ix.recRes.get(String(r.record_id)) === scope) : slice };
  const rows = (result.results || []).map(r => ({
    recordId:String(r.record_id),
    data:r.data_json ? (auth.role === "display" ? redactDisplayData(JSON.parse(r.data_json), auth.permissions) : JSON.parse(r.data_json)) : {},
    updatedAt:Number(r.updated_at),
    version:Number(r.version)
  }));
  const nextAfter = slice.length ? String(slice[slice.length-1].record_id) : after;
  const actualRecordCount = ix ? ix.count[scope] : await activeAuthoritativeCount(env);
  return json({ok:true,generation,records:rows,nextAfter,hasMore:slice.length===limit,...(ix?{subset:true}:{}),recordCount:actualRecordCount,actualRecordCount,metaRecordCount:Number(await getMeta(env,"authoritative_record_count")||0)});
}

/* أرقام نسخ سجلات الأسر فقط (بدون أي بيانات شخصية): يقارن بها الجهاز الرئيسي نسخته المحلية،
   فيعرف إن كان سجل عنده أقدم من السحابة دون تنزيل كل السجلات. قراءة فقط. */
async function recordVersions(request, env) {
  const auth = await requirePrimaryDevice(request, env);
  if (!auth.ok) return json({ ok:false, error:auth.error, code:auth.code||"AUTH" }, auth.code === "READ_ONLY" ? 403 : 401);
  const generation = Number(await getMeta(env,"authoritative_generation") || 0);
  const all = (await cachedActiveRows(env, 'r')).rows;
  return json({ ok:true, generation, versions: all.map(r => [String(r.record_id), Number(r.version)]) });
}

async function bootstrap(request, env) {
  const auth = await requirePrimaryDevice(request, env);
  if (!auth.ok) return json({ ok: false, error: auth.error, code: auth.code || "AUTH" }, auth.code === "READ_ONLY" ? 403 : 409);

  await ensureSchema(env);
  const count = await env.DB.prepare("SELECT COUNT(*) AS count FROM sync_records").first();
  if (Number(count?.count || 0) > 0) {
    return json({ ok: false, error: "قاعدة البيانات تحتوي بيانات بالفعل؛ لم يتم استبدالها" }, 409);
  }

  let body;
  try { body = await request.json(); }
  catch { return json({ ok: false, error: "JSON غير صالح" }, 400); }

  const records = Array.isArray(body.records) ? body.records : [];
  if (!records.length) return json({ ok: false, error: "لا توجد سجلات" }, 400);
  if (records.length > 2000) return json({ ok: false, error: "عدد السجلات كبير؛ أرسلها على دفعات" }, 413);

  const deviceId = cleanString(body.deviceId || auth.deviceId, 120);
  let inserted = 0;
  let ignored = 0;
  const t = now();

  for (let i = 0; i < records.length; i += 100) {
    const chunk = records.slice(i, i + 100);
    const statements = [];

    for (const item of chunk) {
      if (!validRecord(item)) {
        ignored++;
        continue;
      }

      const recordId = cleanString(item.recordId, 200);
      const updatedAt = Number(item.updatedAt);
      const dataJson = JSON.stringify(item.data ?? {});
      const opId = cleanString(item.opId || crypto.randomUUID(), 200);
      const version = Math.max(1, Number(item.version || 1));
      const operation = item.deleted ? "delete" : "upsert";

      statements.push(
        env.DB.prepare(`INSERT OR IGNORE INTO sync_records
          (record_id, data_json, updated_at, version, deleted, updated_by, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)`)
          .bind(recordId, dataJson, updatedAt, version, item.deleted ? 1 : 0, deviceId, t),
        env.DB.prepare(`INSERT OR IGNORE INTO sync_changes
          (op_id, record_id, operation, data_json, updated_at, version, device_id, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
          .bind(opId, recordId, operation, item.deleted ? null : dataJson, updatedAt, version, deviceId, t)
      );
    }

    if (statements.length) {
      await env.DB.batch(statements);
      inserted += statements.length / 2;
    }
  }

  const latest = await env.DB.prepare("SELECT COALESCE(MAX(seq),0) AS seq FROM sync_changes").first();
  return json({
    ok: true,
    inserted,
    ignored,
    latestSeq: Number(latest?.seq || 0)
  });
}

/* Abu Oreiban Support Portal API — additive endpoints; existing sync routes/schema remain unchanged. */
function ensureSupportSchema(env){return once("ensureSupportSchema",()=>ensureSupportSchemaRun(env))}
async function ensureSupportSchemaRun(env) {
  await ensureSchema(env);
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS support_requests (
      id TEXT PRIMARY KEY, ticket_no TEXT NOT NULL UNIQUE, request_type TEXT NOT NULL,
      family_name TEXT NOT NULL, family_id TEXT NOT NULL, phone TEXT NOT NULL,
      subject TEXT NOT NULL, message TEXT NOT NULL, requested_changes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'جديد', staff_reply TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, device_hint TEXT NOT NULL DEFAULT ''
    )`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_support_requests_created ON support_requests(created_at DESC)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_support_requests_family_created ON support_requests(family_id,created_at DESC)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_support_requests_status ON support_requests(status,created_at DESC)`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS support_attachments (
      id TEXT PRIMARY KEY, ticket_no TEXT NOT NULL, file_name TEXT NOT NULL,
      content_type TEXT NOT NULL, file_size INTEGER NOT NULL, data_base64 TEXT NOT NULL,
      created_at INTEGER NOT NULL
    )`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_support_attachments_ticket ON support_attachments(ticket_no)`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS support_challenges (
      challenge_id TEXT PRIMARY KEY, family_id TEXT NOT NULL, challenge_json TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0, expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL
    )`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS support_sessions (
      token TEXT PRIMARY KEY, family_id TEXT NOT NULL, expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL
    )`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_support_challenges_expiry ON support_challenges(expires_at)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_support_sessions_expiry ON support_sessions(expires_at)`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS support_failures (
      family_id TEXT PRIMARY KEY, failed_count INTEGER NOT NULL DEFAULT 0,
      window_start INTEGER NOT NULL, blocked_until INTEGER NOT NULL DEFAULT 0
    )`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS support_login_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT, family_id TEXT NOT NULL, family_name TEXT,
      event TEXT NOT NULL, device TEXT, country TEXT, created_at INTEGER NOT NULL
    )`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_support_login_created ON support_login_log(created_at DESC)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_support_login_family ON support_login_log(family_id,created_at DESC)`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS support_events (
      id TEXT PRIMARY KEY, ticket_no TEXT NOT NULL, action TEXT NOT NULL,
      from_status TEXT NOT NULL DEFAULT '', to_status TEXT NOT NULL DEFAULT '',
      summary TEXT NOT NULL DEFAULT '', actor TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL
    )`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_support_events_ticket ON support_events(ticket_no,created_at DESC)`)
  ]);
  // أعمدة المعالجة الإدارية: الحل المتخذ، ملاحظة داخلية، الأولوية، ومن عالج الطلب ومتى.
  for(const col of ["resolution TEXT NOT NULL DEFAULT ''","internal_note TEXT NOT NULL DEFAULT ''","priority TEXT NOT NULL DEFAULT 'عادي'","handled_by TEXT NOT NULL DEFAULT ''","replied_at INTEGER","resolved_at INTEGER"]){
    try { await env.DB.prepare(`ALTER TABLE support_requests ADD COLUMN ${col}`).run(); }
    catch(e) { if(!/duplicate column/i.test(String(e?.message||e))) throw e; }
  }
  await supportBackfillLegacy(env);
}
// One-time upgrade of requests created before the new inbox: valid statuses, reply/resolution
// dates and a starting entry in the action log. Guarded by a sync_meta flag; safe to re-run.
const SUPPORT_LEGACY_STATUS={'قيد المتابعة':'قيد المراجعة','قيد المعالجة':'قيد المراجعة','قيد التنفيذ':'قيد المراجعة','مفتوح':'قيد المراجعة','تمت المراجعة':'قيد المراجعة','تم الاستلام':'قيد المراجعة','مستلم':'قيد المراجعة','تم الرد عليه':'تم الرد','مغلق':'تم الحل','منجز':'تم الحل','مكتمل':'تم الحل','تم':'تم الحل','تمت المعالجة':'تم الحل','محلول':'تم الحل','ملغي':'مرفوض','ملغى':'مرفوض','مرفوضة':'مرفوض'};
async function supportBackfillLegacy(env){
  if(await getMeta(env,'support_backfill_v1')==='done') return;
  const known=["جديد","قيد المراجعة","تم الرد","تم الحل","مرفوض"];
  const odd=await env.DB.prepare(`SELECT ticket_no,status,staff_reply FROM support_requests WHERE status NOT IN (${known.map(()=>'?').join(',')})`).bind(...known).all();
  const st=[];
  for(const r of (odd.results||[])){
    const raw=String(r.status||'').trim();
    const to=SUPPORT_LEGACY_STATUS[raw]||(String(r.staff_reply||'').trim()?'تم الرد':raw?'قيد المراجعة':'جديد');
    st.push(env.DB.prepare(`UPDATE support_requests SET status=? WHERE ticket_no=?`).bind(to,r.ticket_no));
    st.push(env.DB.prepare(`INSERT INTO support_events(id,ticket_no,action,from_status,to_status,summary,actor,created_at) VALUES(?,?,?,?,?,?,?,?)`).bind(crypto.randomUUID(),r.ticket_no,'legacy',raw,to,`توحيد الحالة السابقة «${raw||'فارغة'}» إلى «${to}»`,'ترقية الصندوق',now()));
  }
  st.push(env.DB.prepare(`UPDATE support_requests SET replied_at=updated_at WHERE replied_at IS NULL AND TRIM(staff_reply)<>''`));
  st.push(env.DB.prepare(`UPDATE support_requests SET resolved_at=updated_at WHERE resolved_at IS NULL AND status='تم الحل'`));
  st.push(env.DB.prepare(`UPDATE support_requests SET priority='عادي' WHERE priority IS NULL OR priority NOT IN ('عادي','مهم','عاجل')`));
  // Requests already handled before the log existed get one entry showing their state at that time.
  st.push(env.DB.prepare(`INSERT INTO support_events(id,ticket_no,action,from_status,to_status,summary,actor,created_at)
    SELECT lower(hex(randomblob(16))),r.ticket_no,'legacy','جديد',r.status,
      CASE WHEN TRIM(r.staff_reply)<>'' THEN 'آخر حالة ورد مسجّلان قبل تحديث الصندوق' ELSE 'آخر حالة مسجّلة قبل تحديث الصندوق' END,
      'سجل سابق',r.updated_at
    FROM support_requests r WHERE (r.status<>'جديد' OR TRIM(r.staff_reply)<>'')
      AND NOT EXISTS (SELECT 1 FROM support_events e WHERE e.ticket_no=r.ticket_no)`));
  for(let i=0;i<st.length;i+=50) await env.DB.batch(st.slice(i,i+50));
  await setMeta(env,'support_backfill_v1','done');
}
function supportNorm(v) {
  return String(v ?? '').normalize('NFKC')
    .replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[إأآٱ]/g,'ا').replace(/ى/g,'ي')
    .replace(/[^\p{L}\p{N}]/gu,'').toLowerCase();
}
function supportPhone(v) { return String(v ?? '').replace(/[^\d٠-٩۰-۹]/g,'').replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))); }
function supportPublicRecord(r) {
  // الحقول الأساسية التي تعرضها بوابة الأهالي.
  const allow = ["اسم رب الأسرة","رقم هوية الأسرة","رقم الجوال","رقم جوال بديل","العنوان","داخل/خارج المخيم","حالة اكتمال بيانات الأسرة","المحافظة الأصلية","حالة المسكن الأصلي","نوع السكن الحالي","اسم الفرد","صلة القرابة","الجنس","الحالة الاجتماعية","تاريخ الميلاد","العمر التقريبي","رقم هوية الفرد","مرض مزمن؟","نوع المرض","إصابة؟","إصابة?","سبب الإصابة","تفاصيل الإصابة","إعاقة؟","نوع الإعاقة","يتيم/منفصل عن ذويه؟","حامل؟","مرضعة؟","ملاحظات الفرد","ملاحظات الأسرة"];
  const out={};
  if(!r || typeof r !== "object") return out;

  // لا نعتمد على اسم عمود واحد فقط: نمرر كل أعمدة الحالة الصحية الموجودة فعلياً
  // في السجل الرسمي، بما فيها صيغ الأسئلة والتفاصيل المختلفة التي قد يستخدمها
  // إصدار البرنامج الرسمي (مع الحفاظ على اسم الحقل الأصلي حتى تتعرف عليه الواجهة).
  const healthKey = /مرض|إصابة|اصابة|إعاقة|اعاقة|معاق|حامل|حمل|مرضعة|رضاعة|يرضع|صحي|health|injur|disab|pregnan|breastfeed/i;
  const selected = new Set(allow);
  for(const key of Object.keys(r)) {
    if(healthKey.test(String(key))) selected.add(key);
  }
  for(const k of selected) {
    const value=r[k];
    if(value !== undefined && value !== null && String(value).trim() !== "") out[k]=value;
  }
  return out;
}
function supportYear(v) {
  const s=String(v ?? '').trim();
  const matches=s.match(/(?:19|20)\d{2}/g);
  if(matches && matches.length) return matches[matches.length-1];
  const digits=s.replace(/[^0-9٠-٩۰-۹]/g,'').replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
  if(digits.length===4 && Number(digits)>=1900 && Number(digits)<=2035) return digits;
  return '';
}
async function supportRowsForFamily(env, familyId) {
  // D1 quota: the family-id index finds the family's members directly (a few rows, not every family).
  const key=supportNorm(familyId);
  if(/^\d{5,12}$/.test(key)){
    await ensureFundFamilyIndex(env);
    const hit=await env.DB.prepare(`SELECT record_id,data_json FROM sync_records
      WHERE deleted=0 AND json_valid(data_json) AND record_id LIKE 'r-%'
        AND TRIM(CAST(json_extract(data_json, '$."رقم هوية الأسرة"') AS TEXT))=?
      ORDER BY record_id ASC LIMIT 5000`).bind(key).all();
    const found=[];
    for(const item of (hit.results||[])){try{const r=JSON.parse(item.data_json||'{}');if(supportNorm(r['رقم هوية الأسرة'])===key)found.push(r)}catch{}}
    if(found.length)return found;
  }
  // Fallback for ids stored in another form (Arabic digits, separators): the full comparison as before.
  const result=await env.DB.prepare(`SELECT record_id,data_json FROM sync_records WHERE deleted=0 AND record_id >= 'r-' AND record_id < 'r.' AND record_id LIKE 'r-%' ORDER BY record_id ASC LIMIT 5000`).all();
  const rows=[];
  for(const item of (result.results||[])) {
    try { const r=JSON.parse(item.data_json||'{}'); if(supportNorm(r['رقم هوية الأسرة'])===supportNorm(familyId)) rows.push(r); } catch {}
  }
  return rows;
}
// الاسم الأول فقط: السؤال يظهر قبل التحقق، فلا نكشف فيه اسم الفرد الكامل لمن كتب رقم الهوية.
/* Members of one family of the camp register ([] = unknown ID). One indexed lookup, never a scan. */
async function registeredFamily(env, id) {
  await ensureFundFamilyIndex(env);
  const f=k=>`TRIM(CAST(COALESCE(json_extract(data_json, '$."${k}"'),'') AS TEXT))`;
  return (await env.DB.prepare(`SELECT ${f('رقم هوية الفرد')} AS pid,${f('اسم الفرد')} AS name,${f('تاريخ الميلاد')} AS birth,${f('سنة الميلاد')} AS year,${f('العمر التقريبي')} AS age FROM sync_records
    WHERE deleted=0 AND json_valid(data_json) AND record_id LIKE 'r-%'
      AND TRIM(CAST(json_extract(data_json, '$."رقم هوية الأسرة"') AS TEXT))=? LIMIT 80`).bind(id).all()).results || [];
}
function supportFirstName(v) {
  const parts=String(v||'').trim().split(/\s+/).filter(Boolean);
  const compound=/^(عبد|أبو|ابو|أم|ام)$/.test(parts[0]||'') || (/^(نور|سيف|صلاح|علاء|بهاء|ضياء|شمس|عز|محيي|محي|تقي|حسام)$/.test(parts[0]||'') && /^(الدين|الله)$/.test(parts[1]||''));
  return parts.slice(0,compound?2:1).join(' ');
}
function supportChallengeCandidates(rows) {
  const candidates=[];
  const isHead=r=>supportNorm(r['صلة القرابة'])===supportNorm('رب الأسرة');
  const people=rows.map(person=>{
    const relation=String(person['صلة القرابة']||'').trim();
    const first=supportFirstName(person['اسم الفرد']);
    return {birth:supportYear(person['تاريخ الميلاد']||person['سنة الميلاد']),head:isHead(person),who:isHead(person)?'رب الأسرة':first?`${first}${relation?` (${relation})`:''}`:''};
  });
  // Ask about a randomly selected registered family member, not always the wife.
  // Two members with the same first name and relation would make the question ambiguous, so neither is asked about.
  for(const p of people){
    if(!p.birth||!p.who||people.filter(x=>supportNorm(x.who)===supportNorm(p.who)).length>1) continue;
    candidates.push({key:'',label:`ما سنة ميلاد ${p.who} المسجّلة في الكشف؟`,answer:p.birth,kind:'year'});
  }
  const first=rows.find(r=>isHead(r)&&supportPhone(r['رقم الجوال']).length>=8)||rows.find(r=>supportPhone(r['رقم الجوال']).length>=8);
  if(first){
    const phone=supportPhone(first['رقم الجوال']);
    candidates.push({key:'',label:'ما آخر أربعة أرقام من رقم الجوال المسجّل للأسرة؟',answer:phone.slice(-4),kind:'last4'});
  }
  // A person registered twice, or a family without exactly one head, has no count the family could know.
  const ids=rows.map(r=>supportNorm(r['رقم هوية الفرد'])).filter(Boolean);
  const countIsClear=new Set(ids).size===ids.length && people.filter(p=>p.head).length===1;
  if(rows.length && (countIsClear || new Set(candidates.map(c=>c.kind)).size<2)) candidates.push({key:'',label:'كم عدد أفراد الأسرة المسجّلين في الكشف؟',answer:String(rows.length),kind:'count'});

  // Cryptographically shuffle and choose two questions of different kinds.
  for(let i=candidates.length-1;i>0;i--){
    const bytes=new Uint32Array(1); crypto.getRandomValues(bytes);
    const j=bytes[0]%(i+1); [candidates[i],candidates[j]]=[candidates[j],candidates[i]];
  }
  const picked=[];
  for(const candidate of candidates){
    if(!picked.some(x=>x.kind===candidate.kind)) picked.push(candidate);
    if(picked.length===2) break;
  }
  return picked.map((c,i)=>({...c,key:'a'+i}));
}
/* ===== سجل دخول الأهالي إلى البوابة (إضافة) ===== */
function supportDevice(request) {
  const ua = request.headers.get('User-Agent') || '';
  const os = /Android/i.test(ua) ? 'Android' : /iPhone|iPad|iPod/i.test(ua) ? 'iOS' : /Windows/i.test(ua) ? 'Windows' : /Macintosh|Mac OS/i.test(ua) ? 'Mac' : /Linux/i.test(ua) ? 'Linux' : 'غير معروف';
  const br = /SamsungBrowser/i.test(ua) ? 'Samsung Browser' : /Edg\//i.test(ua) ? 'Edge' : /OPR\/|Opera/i.test(ua) ? 'Opera' : /Firefox|FxiOS/i.test(ua) ? 'Firefox' : /Chrome|CriOS/i.test(ua) ? 'Chrome' : /Safari/i.test(ua) ? 'Safari' : '';
  return br ? os + ' · ' + br : os;
}
// event: login (تحقق جديد) | return (عودة بجلسة قائمة) | logout (خروج) | failed (محاولة فاشلة)
async function logSupportLogin(env, request, familyId, event, familyName = '') {
  try {
    const t = now();
    if (event === 'return') {
      // لا نكرر "العودة" لنفس الأسرة أكثر من مرة كل 30 دقيقة حتى لا يمتلئ السجل
      const last = await env.DB.prepare("SELECT created_at FROM support_login_log WHERE family_id=? AND event IN ('login','return') ORDER BY created_at DESC LIMIT 1").bind(String(familyId)).first();
      if (last && t - Number(last.created_at) < 30 * 60 * 1000) return;
    }
    await env.DB.prepare('INSERT INTO support_login_log(family_id,family_name,event,device,country,created_at) VALUES(?,?,?,?,?,?)')
      .bind(String(familyId), cleanString(familyName, 200), event, supportDevice(request), cleanString(request.cf?.country || '', 8), t).run();
  } catch (e) { /* التسجيل لا يجب أن يعطّل الدخول أبدًا */ }
}
async function supportLogins(request, env) {
  const auth = await requirePrimaryDevice(request, env);
  if (!auth.ok) return json({ ok: false, error: auth.error, code: auth.code || 'AUTH' }, auth.code === 'READ_ONLY' ? 403 : 401);
  await ensureSupportSchema(env);
  const url = new URL(request.url);
  const event = cleanString(url.searchParams.get('event'), 20), q = cleanString(url.searchParams.get('q'), 120);
  const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 100, 1), 500);
  const since = Number(url.searchParams.get('since')) || 0;
  try { await env.DB.prepare('DELETE FROM support_login_log WHERE created_at<?').bind(now() - 180 * 24 * 60 * 60 * 1000).run(); } catch (e) {}
  const where = [], vals = [];
  if (['login', 'return', 'logout', 'failed'].includes(event)) { where.push('event=?'); vals.push(event); }
  if (q) { where.push('(family_id LIKE ? OR name LIKE ?)'); vals.push('%' + q + '%', '%' + q + '%'); }
  const sql = `SELECT * FROM (SELECT l.id, l.family_id, COALESCE(NULLIF(l.family_name,''),(SELECT l2.family_name FROM support_login_log l2 WHERE l2.family_id=l.family_id AND l2.family_name<>'' ORDER BY l2.created_at DESC LIMIT 1),'') AS name, l.event, l.device, l.country, l.created_at FROM support_login_log l)` + (where.length ? ' WHERE ' + where.join(' AND ') : '') + ` ORDER BY created_at DESC LIMIT ${limit}`;
  const stmt = env.DB.prepare(sql);
  const res = await (vals.length ? stmt.bind(...vals) : stmt).all();
  const sum = await env.DB.prepare(`SELECT COALESCE(SUM(event='login'),0) AS logins, COALESCE(SUM(event='return'),0) AS returns, COALESCE(SUM(event='failed'),0) AS failed, COUNT(DISTINCT CASE WHEN event IN ('login','return') THEN family_id END) AS families FROM support_login_log WHERE created_at>=?`).bind(since).first();
  const lastLogin = await env.DB.prepare(`SELECT MAX(created_at) AS t FROM support_login_log WHERE event IN ('login','return')`).first();
  return json({ ok: true, serverTime: now(), summary: { logins: Number(sum?.logins || 0), returns: Number(sum?.returns || 0), failed: Number(sum?.failed || 0), families: Number(sum?.families || 0), lastActivityAt: lastLogin?.t ? Number(lastLogin.t) : null },
    items: (res.results || []).map(r => ({ id: r.id, familyId: r.family_id, familyName: r.name || '', event: r.event, device: r.device || '', country: r.country || '', at: Number(r.created_at) })) });
}

async function supportChallenge(request, env) {
  await ensureSupportSchema(env);
  let body; try { body=await request.json(); } catch { return json({ok:false,error:'البيانات المرسلة غير صالحة'},400); }
  const familyId=supportNorm(body.familyId);
  if(familyId.length<5) return json({ok:false,error:'أدخل رقم هوية رب الأسرة بشكل صحيح'},400);
  const t0=now();
  const failure=await env.DB.prepare('SELECT failed_count,window_start,blocked_until FROM support_failures WHERE family_id=? LIMIT 1').bind(familyId).first();
  if(failure && Number(failure.blocked_until)>t0) return json({ok:false,error:'تم إيقاف التحقق مؤقتًا بسبب محاولات غير صحيحة. حاول لاحقًا أو تواصل مع مندوب المنطقة.'},429);
  const rows=await supportRowsForFamily(env,familyId);
  if(!rows.length) return json({ok:false,error:'تعذّر بدء التحقق بهذه البيانات. تأكد من رقم الهوية أو تواصل مع مندوب المنطقة.'},404);
  const questions=supportChallengeCandidates(rows);
  if(questions.length<2) return json({ok:false,error:'لا تتوفر بيانات تحقق كافية لهذه الأسرة في السجل. يرجى مراجعة مندوب المنطقة لتحديث البيانات.'},409);
  const challengeId=crypto.randomUUID(), t=now();
  await env.DB.prepare('INSERT INTO support_challenges(challenge_id,family_id,challenge_json,attempts,expires_at,created_at) VALUES(?,?,?,0,?,?)').bind(challengeId,familyId,JSON.stringify(questions),t+5*60*1000,t).run();
  return json({ok:true,challengeId,questions:questions.map(q=>({key:q.key,label:q.label,kind:q.kind})),expiresInSeconds:300});
}
async function supportVerify(request, env) {
  await ensureSupportSchema(env);
  let body; try { body=await request.json(); } catch { return json({ok:false,error:'البيانات المرسلة غير صالحة'},400); }
  const challengeId=cleanString(body.challengeId,80);
  const row=await env.DB.prepare('SELECT challenge_id,family_id,challenge_json,attempts,expires_at FROM support_challenges WHERE challenge_id=? LIMIT 1').bind(challengeId).first();
  if(!row || Number(row.expires_at)<now()) return json({ok:false,error:'انتهت صلاحية أسئلة التحقق. ابدأ من جديد.'},410);
  if(Number(row.attempts)>=3) return json({ok:false,error:'تم إيقاف المحاولة بعد إجابات غير صحيحة. ابدأ تحققًا جديدًا أو تواصل مع مندوب المنطقة.'},429);
  let qs=[]; try { qs=JSON.parse(row.challenge_json||'[]'); } catch {}
  const answers=body.answers||{};
  const ok=qs.length>=2 && qs.every(q=>{
    const given=String(answers[q.key]??'');
    if(q.kind==='last4') return supportPhone(given).slice(-4)===q.answer;
    if(q.kind==='count') return supportPhone(given)===q.answer;
    return supportYear(given)===q.answer;
  });
  if(!ok) {
    const attempts=Number(row.attempts)+1, t=now();
    await env.DB.prepare('UPDATE support_challenges SET attempts=? WHERE challenge_id=?').bind(attempts,challengeId).run();
    const prior=await env.DB.prepare('SELECT failed_count,window_start FROM support_failures WHERE family_id=? LIMIT 1').bind(row.family_id).first();
    const count=prior && t-Number(prior.window_start)<15*60*1000 ? Number(prior.failed_count)+1 : 1;
    const windowStart=prior && t-Number(prior.window_start)<15*60*1000 ? Number(prior.window_start) : t;
    const blockedUntil=count>=5 ? t+15*60*1000 : 0;
    await env.DB.prepare('INSERT INTO support_failures(family_id,failed_count,window_start,blocked_until) VALUES(?,?,?,?) ON CONFLICT(family_id) DO UPDATE SET failed_count=excluded.failed_count,window_start=excluded.window_start,blocked_until=excluded.blocked_until').bind(row.family_id,count,windowStart,blockedUntil).run();
    const error=blockedUntil ? 'تكررت الإجابات غير الصحيحة. تم إيقاف التحقق مؤقتًا لمدة 15 دقيقة.' : attempts>=3 ? 'الإجابات غير صحيحة. انتهت هذه المحاولة؛ ابدأ تحققًا جديدًا أو تواصل مع مندوب المنطقة.' : `إجابة واحدة على الأقل غير صحيحة. راجع الإجابتين، ${Math.min(3-attempts,5-count)===1?'بقيت لك محاولة واحدة':'بقيت لك محاولتان'}.`;
    await logSupportLogin(env,request,row.family_id,'failed');
    return json({ok:false,error},403);
  }
  await env.DB.prepare('DELETE FROM support_failures WHERE family_id=?').bind(row.family_id).run();
  const token=crypto.randomUUID()+crypto.randomUUID().replace(/-/g,''), t=now();
  await env.DB.prepare('INSERT INTO support_sessions(token,family_id,expires_at,created_at) VALUES(?,?,?,?)').bind(token,row.family_id,t+30*24*60*60*1000,t).run();
  await env.DB.prepare('DELETE FROM support_challenges WHERE challenge_id=?').bind(challengeId).run();
  let loginName=''; try { const lrows=await supportRowsForFamily(env,row.family_id); const lf=lrows.find(r=>supportNorm(r['صلة القرابة'])===supportNorm('رب الأسرة'))||lrows[0]||{}; loginName=String(lf['اسم رب الأسرة']||''); } catch(e) {}
  await logSupportLogin(env,request,row.family_id,'login',loginName);
  await touchSession(env,request,token);
  return json({ok:true,sessionToken:token,expiresInSeconds:30*24*60*60,message:'تم التحقق بنجاح.'});
}
async function supportSession(env, token, refresh=true) {
  if(!token) return null;
  const row=await env.DB.prepare('SELECT family_id,expires_at FROM support_sessions WHERE token=? LIMIT 1').bind(token).first();
  if(!row || Number(row.expires_at)<now()) { if(row) await env.DB.prepare('DELETE FROM support_sessions WHERE token=?').bind(token).run(); return null; }
  if(!refresh)return row;
  // Sliding 30-day expiry: refreshing the portal does not require a new identity check.
  // D1 quota: renewed at most once a day instead of a write on every portal request.
  if(Number(row.expires_at)-now()>29*24*60*60*1000)return row;
  const expiresAt=now()+30*24*60*60*1000;
  await env.DB.prepare('UPDATE support_sessions SET expires_at=? WHERE token=?').bind(expiresAt,token).run();
  return {...row,expires_at:expiresAt};
}
async function supportLogout(request, env) {
  await ensureSupportSchema(env);
  const token=cleanString(request.headers.get('X-Support-Session')||'',200);
  if(token) {
    try { const ls=await env.DB.prepare('SELECT family_id FROM support_sessions WHERE token=? LIMIT 1').bind(token).first(); if(ls) await logSupportLogin(env,request,ls.family_id,'logout'); } catch(e) {}
    await forgetSessionPush(env,token);
    await env.DB.prepare('DELETE FROM support_sessions WHERE token=?').bind(token).run();
  }
  return json({ok:true,message:'تم تسجيل الخروج وإنهاء الجلسة.'});
}

function ensureAnnouncementsSchema(env){return once("ann",()=>ensureAnnouncementsSchemaRun(env))}
async function ensureAnnouncementsSchemaRun(env){
 await ensureSchema(env);
 await env.DB.batch([
  env.DB.prepare(`CREATE TABLE IF NOT EXISTS camp_announcements (
   id TEXT PRIMARY KEY,title TEXT NOT NULL,body TEXT NOT NULL,category TEXT NOT NULL DEFAULT 'تعميم',
   priority TEXT NOT NULL DEFAULT 'عادي',status TEXT NOT NULL DEFAULT 'منشور',
   published_at INTEGER NOT NULL,expires_at INTEGER,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL,author_device TEXT NOT NULL DEFAULT ''
  )`),
  env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_camp_announcements_public ON camp_announcements(status,published_at DESC,expires_at)`)
 ]);
}
function announcementDto(r){return {id:r.id,title:r.title,body:r.body,category:r.category,priority:r.priority,status:r.status,publishedAt:Number(r.published_at||0),expiresAt:r.expires_at==null?null:Number(r.expires_at),createdAt:Number(r.created_at||0),updatedAt:Number(r.updated_at||0)}}
async function listPublicAnnouncements(request,env){
 const t=now();return json({ok:true,items:await publicAnnouncements(env,t),serverTime:t});
}
async function publicAnnouncements(env,t=now()){
 await ensureAnnouncementsSchema(env);
 const r=await env.DB.prepare(`SELECT id,title,body,category,priority,status,published_at,expires_at,created_at,updated_at FROM camp_announcements WHERE status='منشور' AND published_at<=? AND (expires_at IS NULL OR expires_at>?) ORDER BY CASE priority WHEN 'عاجل' THEN 0 WHEN 'مهم' THEN 1 ELSE 2 END,published_at DESC LIMIT 50`).bind(t,t).all();
 return (r.results||[]).map(announcementDto);
}
async function listAdminAnnouncements(request,env){
 const auth=await requirePrimaryDevice(request,env);if(!auth.ok)return json({ok:false,error:auth.error,code:auth.code||'AUTH'},auth.code==='READ_ONLY'?403:401);
 await ensureAnnouncementsSchema(env);const r=await env.DB.prepare(`SELECT * FROM camp_announcements ORDER BY created_at DESC LIMIT 200`).all();return json({ok:true,items:(r.results||[]).map(announcementDto)});
}
async function saveAnnouncement(request,env){
 const auth=await requirePrimaryDevice(request,env);if(!auth.ok)return json({ok:false,error:auth.error,code:auth.code||'AUTH'},auth.code==='READ_ONLY'?403:401);
 await ensureAnnouncementsSchema(env);let b;try{b=await request.json()}catch{return json({ok:false,error:'البيانات المرسلة غير صالحة'},400)}
 const action=cleanString(b.action,20),id=cleanString(b.id,80),title=cleanString(b.title,160),body=cleanString(b.body,5000),category=cleanString(b.category||'تعميم',40),priority=cleanString(b.priority||'عادي',20),status=cleanString(b.status||'منشور',20);
 if(action==='delete'){if(!id)return json({ok:false,error:'معرّف الإعلان مطلوب'},400);const r=await env.DB.prepare(`DELETE FROM camp_announcements WHERE id=?`).bind(id).run();if(!r.meta?.changes)return json({ok:false,error:'الإعلان غير موجود'},404);return json({ok:true,deleted:true})}
 if(!['create','update'].includes(action))return json({ok:false,error:'الإجراء غير صحيح'},400);
 if(title.length<3||body.length<5)return json({ok:false,error:'أدخل عنوان الإعلان ونصاً واضحاً'},400);
 if(!['عادي','مهم','عاجل'].includes(priority)||!['منشور','مسودة','مؤرشف'].includes(status)||!['تعميم','تنويه','خدمات','تعليم','صحة','إغاثة'].includes(category))return json({ok:false,error:'الأولوية أو حالة النشر غير صحيحة'},400);
 const t=now(),pub=Number(b.publishedAt)||t,exp=b.expiresAt?Number(b.expiresAt):null;if(exp!==null&&(!Number.isFinite(exp)||exp<=pub))return json({ok:false,error:'تاريخ انتهاء الإعلان يجب أن يكون بعد تاريخ النشر'},400);
 if(action==='create'){const newId=crypto.randomUUID();await env.DB.prepare(`INSERT INTO camp_announcements(id,title,body,category,priority,status,published_at,expires_at,created_at,updated_at,author_device) VALUES(?,?,?,?,?,?,?,?,?,?,?)`).bind(newId,title,body,category,priority,status,pub,exp,t,t,auth.deviceId||'').run();if(status==='منشور'&&pub<=t)await notifyAnnouncement(env,{id:newId,title,body,priority});return json({ok:true,id:newId},201)}
 if(!id)return json({ok:false,error:'معرّف الإعلان مطلوب'},400);
 const before=await env.DB.prepare(`SELECT status FROM camp_announcements WHERE id=?`).bind(id).first();
 const r=await env.DB.prepare(`UPDATE camp_announcements SET title=?,body=?,category=?,priority=?,status=?,published_at=?,expires_at=?,updated_at=? WHERE id=?`).bind(title,body,category,priority,status,pub,exp,t,id).run();if(!r.meta?.changes)return json({ok:false,error:'الإعلان غير موجود'},404);
 if(status==='منشور'&&before?.status!=='منشور'&&pub<=t)await notifyAnnouncement(env,{id,title,body,priority});
 return json({ok:true,id});
}

async function supportNotifications(request, env) {
  await ensureSupportSchema(env);
  await ensureExtras(env);
  const token=cleanString(request.headers.get('X-Support-Session')||'',200);
  const session=await supportSession(env,token);
  if(!session) return json({ok:false,error:'انتهت جلسة الدخول. أعد التحقق من الهوية.'},401);
  const result=await env.DB.prepare(`SELECT ticket_no,request_type,subject,message,requested_changes,status,staff_reply,replied_at,resolved_at,confidential,created_at,updated_at
    FROM support_requests WHERE family_id=? ORDER BY created_at DESC LIMIT 100`).bind(session.family_id).all();
  const rows=result.results||[];
  const tickets=rows.map(r=>r.ticket_no);
  const threads=await threadsFor(env,tickets);
  const files={};
  for(let i=0;i<tickets.length;i+=90){
    const part=tickets.slice(i,i+90);
    const fr=await env.DB.prepare(`SELECT ticket_no,file_name,content_type,file_size FROM support_attachments WHERE ticket_no IN (${part.map(()=>'?').join(',')}) AND message_id='' ORDER BY created_at ASC`).bind(...part).all();
    for(const f of (fr.results||[]))(files[f.ticket_no]||=[]).push({name:f.file_name,type:f.content_type,size:Number(f.file_size)});
  }
  return json({ok:true,items:rows.map(r=>({
    ticketNo:r.ticket_no,requestType:r.request_type,subject:r.subject,message:r.message,
    requestedChanges:r.requested_changes,status:r.status,staffReply:r.staff_reply,
    repliedAt:r.replied_at==null?null:Number(r.replied_at),resolvedAt:r.resolved_at==null?null:Number(r.resolved_at),
    confidential:!!Number(r.confidential||0),attachments:files[r.ticket_no]||[],messages:threads[r.ticket_no]||[],
    createdAt:Number(r.created_at),updatedAt:Number(r.updated_at)
  }))});
}

/* ===== واتساب العائلات: رقم واحد إلزامي لكل أسرة ===== */
function ensureFamilyWhatsappSchema(env){return once("wa",()=>ensureFamilyWhatsappSchemaRun(env))}
async function ensureFamilyWhatsappSchemaRun(env) {
  await ensureSupportSchema(env);
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS family_whatsapp (
    family_id TEXT PRIMARY KEY,
    family_name TEXT NOT NULL DEFAULT '',
    whatsapp_number TEXT NOT NULL,
    country_code TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  )`).run();
  await env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_family_whatsapp_name ON family_whatsapp(family_name)`).run();
}
function normalizeWhatsappNumber(countryCode, localNumber) {
  const code = countryCode === '+972' ? '+972' : countryCode === '+970' ? '+970' : '';
  const digits = String(localNumber || '').replace(/[٠-٩۰-۹]/g, d => String('٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹'.indexOf(d) % 10)).replace(/\D/g, '');
  if (!code || digits.length < 7 || digits.length > 12) return null;
  return { code, number: code + digits };
}
async function supportSaveWhatsapp(request, env) {
  await ensureFamilyWhatsappSchema(env);
  const token = cleanString(request.headers.get('X-Support-Session') || '', 200);
  const session = await supportSession(env, token);
  if (!session) return json({ok:false,error:'انتهت جلسة التحقق. أعد التحقق من بيانات الأسرة.'},401);
  let body; try { body = await request.json(); } catch { return json({ok:false,error:'البيانات المرسلة غير صالحة'},400); }
  let parsed = normalizeWhatsappNumber(cleanString(body.countryCode,8), cleanString(body.phone,30));
  const supplied = String(body.whatsappNumber || '').replace(/[\s()-]/g,'');
  if (!parsed && /^\+97[02]\d{7,12}$/.test(supplied)) {
    parsed = { code: supplied.startsWith('+972') ? '+972' : '+970', number: supplied };
  }
  if (!parsed) return json({ok:false,error:'أدخل رقم واتساب صحيحًا مع اختيار رمز الدولة.'},400);
  const rows = await supportRowsForFamily(env, session.family_id);
  if (!rows.length) return json({ok:false,error:'تعذر العثور على بيانات الأسرة.'},404);
  const first = rows.find(r => supportNorm(r['صلة القرابة']) === supportNorm('رب الأسرة')) || rows[0];
  const familyName = cleanString(first['اسم رب الأسرة'] || '',200);
  await env.DB.prepare(`INSERT INTO family_whatsapp(family_id,family_name,whatsapp_number,country_code,updated_at)
    VALUES(?,?,?,?,?) ON CONFLICT(family_id) DO UPDATE SET
    family_name=excluded.family_name,whatsapp_number=excluded.whatsapp_number,
    country_code=excluded.country_code,updated_at=excluded.updated_at`)
    .bind(String(session.family_id),familyName,parsed.number,parsed.code,now()).run();
  return json({ok:true,whatsappNumber:parsed.number,message:'تم حفظ رقم واتساب الأسرة بنجاح.'});
}
async function listFamilyWhatsapp(request, env) {
  const auth = await requirePrimaryDevice(request, env);
  if (!auth.ok) return json({ok:false,error:auth.error,code:auth.code||'AUTH'},auth.code==='READ_ONLY'?403:401);
  await ensureFamilyWhatsappSchema(env);
  const records = await env.DB.prepare(`SELECT record_id,data_json FROM sync_records WHERE deleted=0 AND record_id >= 'r-' AND record_id < 'r.' AND record_id LIKE 'r-%' ORDER BY record_id ASC LIMIT 10000`).all();
  const families = new Map();
  for (const item of (records.results || [])) {
    try {
      const row = JSON.parse(item.data_json || '{}');
      const familyId = supportNorm(row['رقم هوية الأسرة']);
      if (!familyId) continue;
      const old = families.get(familyId) || {familyId,name:''};
      if (!old.name || supportNorm(row['صلة القرابة']) === supportNorm('رب الأسرة')) old.name = cleanString(row['اسم رب الأسرة'] || old.name,200);
      families.set(familyId,old);
    } catch {}
  }
  const saved = await env.DB.prepare(`SELECT family_id,family_name,whatsapp_number,updated_at FROM family_whatsapp ORDER BY family_name COLLATE NOCASE`).all();
  const byId = new Map((saved.results||[]).map(x=>[String(x.family_id),x]));
  const items = [...families.values()].map(f=>{
    const w=byId.get(String(f.familyId));
    return {familyId:f.familyId,familyName:f.name||w?.family_name||'أسرة بدون اسم',whatsappNumber:w?.whatsapp_number||'',updatedAt:w?Number(w.updated_at):null};
  }).sort((a,b)=>a.familyName.localeCompare(b.familyName,'ar'));
  return json({ok:true,items,summary:{total:items.length,withWhatsapp:items.filter(x=>x.whatsappNumber).length,missing:items.filter(x=>!x.whatsappNumber).length}});
}

async function supportLookup(request, env) {
  await ensureSupportSchema(env);
  const token=cleanString(request.headers.get('X-Support-Session')||'',200);
  const session=await supportSession(env,token);
  if(!session) return json({ok:false,error:'انتهت جلسة التحقق أو لم يتم التحقق من الهوية. أعد التحقق من بيانات الأسرة.'},401);
  const rows=await supportRowsForFamily(env,session.family_id);
  if(!rows.length) return json({ok:false,error:'تعذر العثور على بيانات الأسرة في السجل.'},404);
  const first=rows.find(r=>supportNorm(r['صلة القرابة'])===supportNorm('رب الأسرة'))||rows[0];
  const familyName=String(first['اسم رب الأسرة']||rows[0]['اسم رب الأسرة']||'');
  await logSupportLogin(env,request,session.family_id,'return',familyName);
  await touchSession(env,request,token);
  const wa=await env.DB.prepare(`SELECT whatsapp_number FROM family_whatsapp WHERE family_id=? LIMIT 1`).bind(String(session.family_id)).first().catch(()=>null);
  return json({ok:true,family:{name:familyName,fields:supportPublicRecord(first),members:rows.map(supportPublicRecord),count:rows.length,whatsappNumber:wa?.whatsapp_number||''}});
}
// Resident distribution history: read-only, scoped exclusively to the verified support session.
async function supportDistributionHistory(request, env) {
  await ensureSupportSchema(env);
  const token=cleanString(request.headers.get('X-Support-Session')||'',200);
  const session=await supportSession(env,token);
  if(!session)return json({ok:false,error:'انتهت جلسة التحقق. يرجى تسجيل الدخول مجدداً.'},401);
  const familyId=String(session.family_id||'').trim();
  if(!familyId)return json({ok:false,error:'تعذر تحديد الأسرة المتحقق منها.'},403);
  const items=await familyAidItems(env,familyId);
  return json({ok:true,items,updatedAt:new Date().toISOString(),total:items.length});
}
async function familyAidItems(env,familyId){
  // Do not match by names: names are non-unique and can leak another household's aid history.
  await ensureDistFamilyIndex(env);
  const result=await env.DB.prepare(`SELECT record_id,data_json FROM sync_records
    WHERE deleted=0 AND record_id LIKE 'dist:%' AND json_valid(data_json)
    AND CAST(json_extract(data_json,'$.familyId') AS TEXT)=?
    ORDER BY record_id LIMIT 10000`).bind(familyId).all();
  const items=[];
  for(const row of result.results||[]){
    let d;try{d=JSON.parse(row.data_json)}catch{continue}
    const status=String(d.workflowStatus||d.statusLabel||'').trim();
    if(/ملغ|الغاء|cancel|void|pending|معلق|قيد المراجعة|بانتظار|مرشح|ترشيح/i.test(status))continue;
    // Only confirmed/legacy receipt records; never expose notes, identities, or internal admin fields.
    if(status && !/تم التسليم|تم الاستلام|مستلم|delivered|received|completed|approved/i.test(status))continue;
    items.push({id:String(row.record_id),type:String(d.type||'مساعدة غير محددة').slice(0,160),
      date:String(d.date||'').slice(0,10),quantity:d.quantity??null,
      unit:String(d.unit||'').slice(0,60),reference:String(d.reference||'').slice(0,100),details:String(d.details||'').slice(0,5000),
      beneficiaryName:String(d.beneficiaryName||'').slice(0,160),beneficiaryType:String(d.beneficiaryType||'').slice(0,40)});
  }
  items.sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id));
  return items;
}
/* AI-assisted automatic intake: clear routine requests only; no family data sent to model. */
function classifyRoutineIntake(raw) {
 const s=String(raw||'').trim().slice(0,1200);
 if(s.length<14)return null;
 const normalized=s.replace(/[إأآ]/g,'ا').replace(/ى/g,'ي').replace(/[ًٌٍَُِّْـ]/g,'');
 const questionOnly=/^(شو|كيف|هل|متى|وين|ليش|لماذا|ايش|ما هي|هل في|بدي اعرف|استفسار|السلام|مرحبا|اهلا)/.test(normalized);
 const explicit=/(بدي اقدم شكوى|عندي شكوى|بدي اشتكي|بنشتكي|نشتكي|ارجو اصلاح|يرجى اصلاح|نرجو اصلاح|نطالب ب|بدي ابلغ|حابب ابلغ|بدي اقدم طلب|ارجو توفير|نرجو توفير|محتاجين|نعاني من|منقطع[هة]? عنا|خربان[هة]?|تسريب|طفح|مكسور[هة]?|مش شغال[هة]?|لا تعمل|ما بشتغل|مقطوع[هة]?|مفيش مي|ما في مي)/.test(normalized);
 if(!explicit||questionOnly)return null;
 // Never automatically submit sensitive, eligibility, financial or family-record changes.
 if(/(تعديل بيانات|تحديث بيانات|رقم هويه|هوية|رقم وطني|تحويل|محفظة|دفع|دفعت|تبرع|مساهم|مستحق|استحقاق|كوبون|كابون|ترشيح|حذف|اضافة فرد|طلاق|وفاة|مرض|دواء|حالة صحية|مساعدة نقدية|فلوس|مصاري)/.test(normalized))return null;
 const categories=[
  ['المياه',/مياه|ميه|المي|الماي|حنفية|ماسورة|خزان|نقطة مياه|تسريب/],
  ['الصرف الصحي',/صرف|مجاري|مجارير|بيارة|امتصاص|طفح|شفط/],
  ['الكهرباء والإنارة',/كهربا|انارة|لمبة|ضو|اسلاك|عمود/],
  ['النظافة والنفايات',/قمامة|نفايات|زبالة|حاوية|نظافة/],
  ['الإيواء والخيام',/خيمة|خيام|شادر|شوادر|مطر|غرق|تسريب سقف/],
  ['المرافق والخدمات',/شارع|طريق|ممر|مدرسة|مرفق|حمام|دورة مياه/]
 ];
 const found=categories.find(([,re])=>re.test(normalized));
 if(!found)return null;
 const category=found[0];
 const isComplaint=/(شكوى|اشتكي|بنشتكي|نشتكي|نعاني|خربان|مكسور|تسريب|طفح|مقطوع|ما بشتغل|مش شغال|لا تعمل)/.test(normalized);
 return {requestType:isComplaint?'شكوى':'طلب آخر',subject:('بلاغ تلقائي - '+category).slice(0,160),message:s,category};
}
// A small, explicit intake state machine. The browser only holds an untrusted draft;
// the server validates its type and content before creating a real ticket.
function intakeNormalize(v){return String(v||'').normalize('NFKC').replace(/[إأآ]/g,'ا').replace(/ى/g,'ي').replace(/[ًٌٍَُِّْـ]/g,'').trim();}
function intakeTopic(v){
 const s=intakeNormalize(v);
 const topics=[['المساعدات',/مساعدات|طرود|توزيع|اغاث|إغاث|سلة غذائية|مواد غذائية/],['المياه',/مياه|المي|ميه|ماي|ماسورة|حنفية|خزان/],['الصرف الصحي',/صرف|مجاري|بيارة|طفح|امتصاص/],['الإنارة',/انارة|كهربا|اضاءة|ضو|عمود/],['النظافة',/نظافة|زبالة|قمامة|نفايات/],['الإيواء',/خيمة|شادر|شوادر|ايواء|غرق|مطر/],['الخدمات العامة',/شارع|طريق|ممر|مدرسة|حمام/]];
 return topics.find(([,re])=>re.test(s))?.[0]||'خدمات المخيم';
}
function intakeSensitive(v){return /(رقم هويه|رقم هوية|كلمة مرور|رمز تحقق|تعديل بيانات|حذف فرد|اضافة فرد|دفع|دفعت|محفظة|تحويل مالي|مساهمات مالية)/.test(intakeNormalize(v));}
function intakeIntent(v){
 const s=intakeNormalize(v);
 if(/^(السلام|مرحبا|اهلا|صباح الخير|مساء الخير)/.test(s))return false;
 return /(بدي اقدم شكوى|عندي شكوى|بدي اشتكي|شكوى|بدي اقدم طلب|عندي طلب|بدي ابلغ|نرجو اصلاح|ارجو اصلاح|نرجو توفير|نعاني من|لم تصل.*مساعدات|ما وصل.*مساعدات|ما اجانا.*مساعدات|انقطاع.*مياه|المي مقطوع|تسريب|طفح المجاري)/.test(s);
}
function intakeDetail(v){
 const s=intakeNormalize(v);
 if(s.length<16)return false;
 if(/^(بدي اقدم شكوى|عندي شكوى|شكوى|بدي اقدم طلب|عندي طلب|بدي اشتكي)[.!؟\s]*$/.test(s))return false;
 return true;
}
async function aiChatWithRoutineIntake(request,env){
 const bodyText=await request.text();
 let payload;try{payload=JSON.parse(bodyText)}catch{return json({ok:false,error:'طلب غير صالح'},400)}
 const message=typeof payload?.message==='string'?payload.message.trim():'';
 if(!message||message.length>1200)return json({ok:false,error:'اكتب رسالة من 1 إلى 1200 حرف'},400);
 const draft=payload?.intakeDraft;
 const hasDraft=draft&&typeof draft==='object'&&draft.kind==='routine'&&typeof draft.startedAt==='number'&&Date.now()-draft.startedAt>=0&&Date.now()-draft.startedAt<15*60*1000;
 const activeDraft=hasDraft&&!intakeSensitive(message);
 if(hasDraft&&/^(الغاء|إلغاء|انس|تراجع|لا بديش|خلص)$/.test(intakeNormalize(message)))return json({ok:true,reply:'تمام، ألغيت تجهيز الشكوى. كيف بقدر أساعدك؟',intakeDraft:null,provider:'camp-intake'});
 if((activeDraft||intakeIntent(message))&&!intakeSensitive(message)){
   if(!intakeDetail(message))return json({ok:true,reply:'أكيد، احكيلي شو المشكلة بالتفصيل، وإذا بتتعلق بمكان أو نقطة خدمات اذكر موقعها داخل المخيم. رح أسجّل الشكوى للإدارة مباشرة بعد ما توضح المشكلة.',intakeDraft:{kind:'routine',startedAt:Date.now()},provider:'camp-intake'});
 }
 const item=(activeDraft||intakeIntent(message))&&!intakeSensitive(message)&&intakeDetail(message)
   ? {requestType:'شكوى',subject:('بلاغ تلقائي - '+intakeTopic(message)).slice(0,160),message,category:intakeTopic(message)}
   : classifyRoutineIntake(message);
 if(item){
  const token=cleanString(request.headers.get('X-Support-Session')||'',200);
  if(!token)return json({ok:false,error:'يجب تسجيل الدخول أولاً'},401);
  // Verify family session through the existing support submission flow.
  // Idempotency: block identical recent tickets; also block concurrent requests with D1 UNIQUE gate.
  const session=await supportSession(env,token);
  if(!session)return json({ok:false,error:'انتهت جلسة الأسرة، أعد تسجيل الدخول'},401);
  await ensureSupportSchema(env);
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS ai_intake_dedupe (dedupe_key TEXT PRIMARY KEY, family_id TEXT NOT NULL, ticket_no TEXT, created_at INTEGER NOT NULL)`).run();
  const norm=message.normalize('NFKC').replace(/\s+/g,' ').trim().toLowerCase();
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(session.family_id+'|'+norm));
  const key=Array.from(new Uint8Array(digest)).map(x=>x.toString(16).padStart(2,'0')).join('');
  const t=Date.now();
  const prior=await env.DB.prepare('SELECT ticket_no,created_at FROM ai_intake_dedupe WHERE dedupe_key=?').bind(key).first();
  if(prior&&t-Number(prior.created_at)<86400000){
   if(prior.ticket_no)return json({ok:true,reply:'تم تسجيل هذا البلاغ مسبقاً لدى الإدارة. رقم المتابعة: '+prior.ticket_no,provider:'camp-intake',ticketNo:prior.ticket_no,autoSubmitted:true,duplicate:true,intakeDraft:null});
   return json({ok:true,reply:'بلاغك قيد التسجيل حالياً. انتظر لحظة ثم راجع قسم طلباتي.',provider:'camp-intake',autoSubmitted:false});
  }
  await env.DB.prepare('DELETE FROM ai_intake_dedupe WHERE dedupe_key=? AND created_at<?').bind(key,t-86400000).run();
  const claimed=await env.DB.prepare('INSERT OR IGNORE INTO ai_intake_dedupe(dedupe_key,family_id,ticket_no,created_at) VALUES(?,?,NULL,?)').bind(key,session.family_id,t).run();
  if(!claimed.meta?.changes)return json({ok:true,reply:'بلاغك قيد التسجيل. راجع قسم طلباتي بعد لحظات.',provider:'camp-intake',autoSubmitted:false});
  try{
   const submitReq=new Request(new URL('/support/submit',request.url),{method:'POST',headers:{'Content-Type':'application/json','X-Support-Session':token},body:JSON.stringify({requestType:item.requestType,subject:item.subject,message:item.message,requestedChanges:'',attachments:[]})});
   const result=await supportSubmit(submitReq,env);
   const data=await result.json();
   if(!data.ok){await env.DB.prepare('DELETE FROM ai_intake_dedupe WHERE dedupe_key=?').bind(key).run();return json({ok:false,error:'تعذر تسجيل البلاغ تلقائياً: '+String(data.error||'حاول من قسم إرسال طلب'),code:'AUTO_INTAKE_FAILED'},result.status)}
   await env.DB.prepare('UPDATE ai_intake_dedupe SET ticket_no=? WHERE dedupe_key=?').bind(data.ticketNo,key).run();
   return json({ok:true,reply:'وصلني بلاغك عن '+item.category+'، وتم تسجيله تلقائياً لدى إدارة مخيم أبو عريبان. رقم المتابعة: '+data.ticketNo+'\nتقدر تتابع حالته من قسم طلباتي. تسجيل البلاغ لا يعني اعتماد حلّه.',provider:'camp-intake',autoSubmitted:true,ticketNo:data.ticketNo,category:item.category,intakeDraft:null});
  }catch(e){await env.DB.prepare('DELETE FROM ai_intake_dedupe WHERE dedupe_key=? AND ticket_no IS NULL').bind(key).run();console.error('Automatic intake failed',e?.name||'error');return json({ok:false,error:'تعذّر تسجيل البلاغ. استخدم قسم إرسال طلب.',code:'AUTO_INTAKE_ERROR'},503)}
 }
 return handleAiChat(new Request(request.url,{method:request.method,headers:request.headers,body:bodyText}),env);
}

async function supportSubmit(request, env) {
  waReady();
  await ensureSupportSchema(env);
  await ensureExtras(env);
  let b; try { b=await request.json(); } catch { return json({ok:false,error:'البيانات المرسلة غير صالحة'},400); }
  const token=cleanString(request.headers.get('X-Support-Session')||b.sessionToken||'',200);
  const session=await supportSession(env,token);
  if(!session) return json({ok:false,error:'انتهت جلسة التحقق. أعد التحقق من بيانات الأسرة قبل إرسال الطلب.'},401);
  const rows=await supportRowsForFamily(env,session.family_id);
  if(!rows.length) return json({ok:false,error:'تعذر العثور على بيانات الأسرة في السجل.'},404);
  const first=rows.find(r=>supportNorm(r['صلة القرابة'])===supportNorm('رب الأسرة'))||rows[0];
  const type=cleanString(b.requestType,40), familyName=cleanString(first['اسم رب الأسرة']||rows[0]['اسم رب الأسرة']||'',200), familyId=String(session.family_id), phone=supportPhone(first['رقم الجوال']);
  const subject=cleanString(b.subject,160), message=cleanString(b.message,2500), changes=cleanString(b.requestedChanges,2000);
  if(!['استفسار','شكوى','اقتراح','طلب تحديث بيانات','طلب مساعدة','طلب آخر'].includes(type)) return json({ok:false,error:'نوع الطلب غير صحيح'},400);
  if(familyName.length<3 || phone.length<8 || subject.length<3 || message.length<5) return json({ok:false,error:'يرجى استكمال عنوان الطلب وتفاصيله'},400);
  // Confidential: only for complaints and suggestions; the name stays visible to the administration.
  const confidential=(b.confidential===true&&['شكوى','اقتراح'].includes(type))?1:0;
  const incoming=Array.isArray(b.attachments)?b.attachments:[];
  if(incoming.length>3) return json({ok:false,error:'الحد الأقصى ثلاثة مرفقات للطلب الواحد'},400);
  const allowedTypes=new Set(['image/jpeg','image/png','image/webp','application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document']);
  const attachments=[];let totalBytes=0;
  for(const file of incoming){
    const name=cleanString(file?.name,180),mime=cleanString(file?.type,100),data=String(file?.data||''),size=Number(file?.size||0);
    if(!name||!allowedTypes.has(mime)||!Number.isInteger(size)||size<1||size>524288||!/^[A-Za-z0-9+/]*={0,2}$/.test(data)) return json({ok:false,error:'أحد المرفقات غير صالح أو يتجاوز 512 كيلوبايت'},400);
    const decoded=atob(data);if(decoded.length!==size) return json({ok:false,error:'تعذر التحقق من حجم أحد المرفقات'},400);
    totalBytes+=size;if(totalBytes>1572864)return json({ok:false,error:'إجمالي أحجام المرفقات يتجاوز 1.5 ميجابايت'},400);
    attachments.push({id:crypto.randomUUID(),name,mime,size,data});
  }
  const id=crypto.randomUUID(), t=now();
  // New requests use a simple six-digit code. The existing UNIQUE constraint
  // protects old and new ticket numbers without changing any stored records.
  let ticketNo='', saved=false;
  for(let attempt=0;attempt<12&&!saved;attempt++){
    const bytes=new Uint32Array(1); crypto.getRandomValues(bytes);
    ticketNo=String(100000+(bytes[0]%900000));
    const exists=await env.DB.prepare(`SELECT 1 AS found FROM support_requests WHERE ticket_no=? LIMIT 1`).bind(ticketNo).first();
    if(exists) continue;
    try{
      const statements=[env.DB.prepare(`INSERT INTO support_requests(id,ticket_no,request_type,family_name,family_id,phone,subject,message,requested_changes,status,staff_reply,created_at,updated_at,device_hint,confidential) VALUES(?,?,?,?,?,?,?,?,?,'جديد','',?,?,?,?)`)
        .bind(id,ticketNo,type,familyName,familyId,phone,subject,message,changes,t,t,cleanString(request.headers.get('X-Device-Id'),120),confidential)];
      for(const f of attachments) statements.push(env.DB.prepare(`INSERT INTO support_attachments(id,ticket_no,file_name,content_type,file_size,data_base64,created_at) VALUES(?,?,?,?,?,?,?)`).bind(f.id,ticketNo,f.name,f.mime,f.size,f.data,t));
      await env.DB.batch(statements);saved=true;
    }catch(err){
      // A simultaneous request may claim the same six-digit number; retry only
      // if that code now exists, otherwise propagate the actual database error.
      const collision=await env.DB.prepare(`SELECT 1 AS found FROM support_requests WHERE ticket_no=? LIMIT 1`).bind(ticketNo).first();
      if(!collision) throw err;
    }
  }
  if(!saved) return json({ok:false,error:'تعذر إنشاء رقم متابعة الآن. يرجى المحاولة مرة أخرى.'},503);
  await waSupportCreated(env,{ticketNo,requestType:type,subject,familyId,familyName});
  return json({ok:true,ticketNo,status:'قيد المتابعة',confidential:!!confidential,attachmentCount:attachments.length,message:'تم استلام طلبك وحفظه لدى إدارة المخيم. احتفظ برقم المتابعة المكوّن من 6 أرقام.'},201);
}
async function supportStatus(request, env) {
  await ensureSupportSchema(env);
  let b; try { b=await request.json(); } catch { return json({ok:false,error:"البيانات المرسلة غير صالحة"},400); }
  const ticket=cleanString(b.ticketNo,80), phone=supportPhone(b.phone);
  if(!ticket || phone.length<8) return json({ok:false,error:"أدخل رقم الطلب ورقم الجوال المسجل"},400);
  const row=await env.DB.prepare(`SELECT ticket_no,request_type,subject,status,staff_reply,created_at,updated_at FROM support_requests WHERE ticket_no=? AND phone=? LIMIT 1`).bind(ticket,phone).first();
  if(!row) return json({ok:false,error:"لم يتم العثور على الطلب بهذه البيانات"},404);
  return json({ok:true,request:{ticketNo:row.ticket_no,requestType:row.request_type,subject:row.subject,status:row.status,staffReply:row.staff_reply,createdAt:Number(row.created_at),updatedAt:Number(row.updated_at)}});
}
const SUPPORT_STATUSES=["جديد","قيد المراجعة","تم الرد","تم الحل","مرفوض"];
const SUPPORT_PRIORITIES=["عادي","مهم","عاجل"];
function supportAdminDto(r,attachments){return {id:r.id,ticketNo:r.ticket_no,requestType:r.request_type,familyName:r.family_name,familyId:r.family_id,phone:r.phone,subject:r.subject,message:r.message,requestedChanges:r.requested_changes,status:r.status,staffReply:r.staff_reply,resolution:r.resolution||'',internalNote:r.internal_note||'',priority:r.priority||'عادي',handledBy:r.handled_by||'',repliedAt:r.replied_at==null?null:Number(r.replied_at),resolvedAt:r.resolved_at==null?null:Number(r.resolved_at),confidential:!!Number(r.confidential||0),attachments:attachments||[],createdAt:Number(r.created_at),updatedAt:Number(r.updated_at)}}
const SUPPORT_ADMIN_COLS=`id,ticket_no,request_type,family_name,family_id,phone,subject,message,requested_changes,status,staff_reply,resolution,internal_note,priority,handled_by,replied_at,resolved_at,confidential,created_at,updated_at`;
async function supportList(request, env) {
  const auth=await requirePrimaryDevice(request,env);
  if(!auth.ok) return json({ok:false,error:auth.error,code:auth.code||"AUTH"},auth.code==="READ_ONLY"?403:401);
  await ensureSupportSchema(env);
  await ensureExtras(env);
  const url=new URL(request.url), status=cleanString(url.searchParams.get("status"),40), q=cleanString(url.searchParams.get("q"),120);
  const limit=Math.min(1000,Math.max(1,Number(url.searchParams.get("limit"))||500));
  let sql=`SELECT ${SUPPORT_ADMIN_COLS} FROM support_requests`;
  const where=[], vals=[];
  if(status){where.push("status=?");vals.push(status)}
  if(q){where.push("(family_name LIKE ? OR ticket_no LIKE ? OR family_id LIKE ? OR subject LIKE ?)");vals.push("%"+q+"%","%"+q+"%","%"+q+"%","%"+q+"%")}
  if(where.length)sql+=" WHERE "+where.join(" AND ");
  sql+=` ORDER BY created_at DESC LIMIT ${limit}`;
  const stmt=env.DB.prepare(sql);
  const res=await (vals.length?stmt.bind(...vals):stmt).all();
  const rows=res.results||[];const attachmentMap={};
  // D1 limits bound parameters per statement, so attachment lookups go in chunks.
  for(let i=0;i<rows.length;i+=90){
    const tickets=rows.slice(i,i+90).map(r=>r.ticket_no);
    const ar=await env.DB.prepare(`SELECT id,ticket_no,file_name,content_type,file_size,message_id FROM support_attachments WHERE ticket_no IN (${tickets.map(()=>'?').join(',')}) ORDER BY created_at ASC`).bind(...tickets).all();
    for(const f of (ar.results||[]))(attachmentMap[f.ticket_no] ||= []).push({id:f.id,name:f.file_name,type:f.content_type,size:Number(f.file_size),fromReply:!!f.message_id});
  }
  const waMap={};
  try{
    const ids=[...new Set(rows.map(r=>String(r.family_id)))];
    for(let i=0;i<ids.length;i+=90){const part=ids.slice(i,i+90);const wr=await env.DB.prepare(`SELECT family_id,whatsapp_number FROM family_whatsapp WHERE family_id IN (${part.map(()=>'?').join(',')})`).bind(...part).all();for(const w of (wr.results||[]))waMap[String(w.family_id)]=w.whatsapp_number}
  }catch(e){/* family_whatsapp may not exist yet */}
  const threads=await threadsFor(env,rows.map(r=>r.ticket_no),{forStaff:true});
  return json({ok:true,serverTime:now(),items:rows.map(r=>({...supportAdminDto(r,attachmentMap[r.ticket_no]),messages:threads[r.ticket_no]||[],whatsapp:waMap[String(r.family_id)]||''}))});
}
async function supportEvents(request, env) {
  const auth=await requirePrimaryDevice(request,env);
  if(!auth.ok) return json({ok:false,error:auth.error,code:auth.code||"AUTH"},auth.code==="READ_ONLY"?403:401);
  await ensureSupportSchema(env);
  const ticket=cleanString(new URL(request.url).searchParams.get("ticket"),80);
  if(!ticket) return json({ok:false,error:"رقم الطلب مطلوب"},400);
  const r=await env.DB.prepare(`SELECT id,action,from_status,to_status,summary,actor,created_at FROM support_events WHERE ticket_no=? ORDER BY created_at DESC LIMIT 100`).bind(ticket).all();
  return json({ok:true,items:(r.results||[]).map(e=>({id:e.id,action:e.action,fromStatus:e.from_status,toStatus:e.to_status,summary:e.summary,actor:e.actor,createdAt:Number(e.created_at)}))});
}
async function supportAttachment(request,env){
 const auth=await requirePrimaryDevice(request,env);if(!auth.ok)return json({ok:false,error:auth.error,code:auth.code||'AUTH'},auth.code==='READ_ONLY'?403:401);
 await ensureSupportSchema(env);const id=cleanString(new URL(request.url).searchParams.get('id'),80);if(!id)return json({ok:false,error:'معرّف المرفق مطلوب'},400);
 const f=await env.DB.prepare(`SELECT id,ticket_no,file_name,content_type,file_size,data_base64 FROM support_attachments WHERE id=? LIMIT 1`).bind(id).first();
 if(!f)return json({ok:false,error:'المرفق غير موجود'},404);
 return json({ok:true,attachment:{id:f.id,ticketNo:f.ticket_no,name:f.file_name,type:f.content_type,size:Number(f.file_size),data:f.data_base64}});
}

async function supportUpdate(request, env) {
  const auth=await requirePrimaryDevice(request,env);
  if(!auth.ok) return json({ok:false,error:auth.error,code:auth.code||"AUTH"},auth.code==="READ_ONLY"?403:401);
  await ensureSupportSchema(env);
  await ensureExtras(env);
  let b; try { b=await request.json(); } catch { return json({ok:false,error:"البيانات المرسلة غير صالحة"},400); }
  const ticket=cleanString(b.ticketNo,80);
  if(!ticket) return json({ok:false,error:"رقم الطلب مطلوب"},400);
  const cur=await env.DB.prepare(`SELECT ${SUPPORT_ADMIN_COLS} FROM support_requests WHERE ticket_no=? LIMIT 1`).bind(ticket).first();
  if(!cur) return json({ok:false,error:"الطلب غير موجود"},404);
  // Fields not sent keep their stored value, so older clients cannot wipe the new columns.
  const pick=(key,col,max)=>Object.prototype.hasOwnProperty.call(b,key)?cleanString(b[key],max):String(cur[col]??'');
  const status=Object.prototype.hasOwnProperty.call(b,'status')?cleanString(b.status,40):cur.status;
  const reply=pick('staffReply','staff_reply',3000), resolution=pick('resolution','resolution',3000), note=pick('internalNote','internal_note',3000);
  const priority=Object.prototype.hasOwnProperty.call(b,'priority')?cleanString(b.priority,20):(cur.priority||'عادي');
  if(!SUPPORT_STATUSES.includes(status)) return json({ok:false,error:"حالة الطلب غير صحيحة"},400);
  if(!SUPPORT_PRIORITIES.includes(priority)) return json({ok:false,error:"أولوية الطلب غير صحيحة"},400);
  if(status==="تم الرد"&&reply.trim().length<2) return json({ok:false,error:"اكتب الرد الذي سيظهر للأسرة قبل اختيار «تم الرد».",code:"REPLY_REQUIRED"},400);
  if(status==="مرفوض"&&reply.trim().length<2) return json({ok:false,error:"اكتب سبب الرفض للأسرة في خانة الرد قبل رفض الطلب.",code:"REPLY_REQUIRED"},400);
  if(status==="تم الحل"&&resolution.trim().length<2&&reply.trim().length<2) return json({ok:false,error:"وثّق الحل المتخذ أو اكتب رداً للأسرة قبل إغلاق الطلب كمحلول.",code:"RESOLUTION_REQUIRED"},400);
  // Optimistic concurrency: refuse to overwrite a change saved from another device meanwhile.
  const expected=Number(b.expectedUpdatedAt);
  if(Number.isFinite(expected)&&expected>0&&expected!==Number(cur.updated_at))
    return json({ok:false,error:"تم تعديل هذا الطلب من جهاز آخر بعد فتحه. حدّث الطلب لمراجعة آخر نسخة ثم احفظ مجدداً.",code:"CONFLICT",item:supportAdminDto(cur)},409);
  const changed=[];
  if(status!==cur.status)changed.push("الحالة");
  if(reply!==String(cur.staff_reply||''))changed.push("الرد");
  if(resolution!==String(cur.resolution||''))changed.push("الحل");
  if(note!==String(cur.internal_note||''))changed.push("الملاحظة الداخلية");
  if(priority!==(cur.priority||'عادي'))changed.push("الأولوية");
  if(!changed.length) return json({ok:true,unchanged:true,item:supportAdminDto(cur)});
  const t=Math.max(now(),Number(cur.updated_at)+1), actor=cleanString(auth.username||(auth.admin?'المدير':'الجهاز الرئيسي'),120);
  const repliedAt=reply.trim()&&reply!==String(cur.staff_reply||'')?t:(cur.replied_at==null?null:Number(cur.replied_at));
  const resolvedAt=status==="تم الحل"?(cur.status==="تم الحل"&&cur.resolved_at?Number(cur.resolved_at):t):null;
  const r=await env.DB.prepare(`UPDATE support_requests SET status=?,staff_reply=?,resolution=?,internal_note=?,priority=?,handled_by=?,replied_at=?,resolved_at=?,updated_at=? WHERE ticket_no=? AND updated_at=?`)
    .bind(status,reply,resolution,note,priority,actor,repliedAt,resolvedAt,t,ticket,Number(cur.updated_at)).run();
  if(!r.meta?.changes) return json({ok:false,error:"تم تعديل هذا الطلب من جهاز آخر في اللحظة نفسها. حدّث الطلب ثم احفظ مجدداً.",code:"CONFLICT"},409);
  const action=status!==cur.status?"status":changed.includes("الرد")?"reply":"edit";
  try{await env.DB.prepare(`INSERT INTO support_events(id,ticket_no,action,from_status,to_status,summary,actor,created_at) VALUES(?,?,?,?,?,?,?,?)`).bind(crypto.randomUUID(),ticket,action,cur.status,status,"تحديث: "+changed.join("، "),actor,t).run()}catch(e){}
  const fresh=await env.DB.prepare(`SELECT ${SUPPORT_ADMIN_COLS} FROM support_requests WHERE ticket_no=? LIMIT 1`).bind(ticket).first();
  const dto=supportAdminDto(fresh||cur);
  const replied=changed.includes("الرد")&&!!reply.trim();
  if(replied) await recordStaffReply(env,ticket,reply,actor,t);
  await notifyFamilyOfUpdate(env,dto,{replied,statusChanged:status!==cur.status});
  // A new reply, or a final decision, is sent to the family by the WhatsApp bot (when enabled).
  if((changed.includes("الرد")&&reply.trim())||(status!==cur.status&&["تم الحل","مرفوض"].includes(status))){waReady();await waSupportReply(env,dto,actor)}
  return json({ok:true,item:dto});
}


// Phase D2 (no R2): backups are downloaded locally via the existing client export.
// No server-side backup creation, public download endpoint, or scheduled storage job.


// Camp fund v1: admin-only, additive schema. All amounts are integer agorot (1 ILS = 100).
async function fundAdmin(request, env) {
  await ensureAuthSchema(env);
  const session = await displaySession(request, env);
  const reader = session.ok && request.method === "GET" && (session.role === "manager" || session.permissions?.campFund === true);
  if (!session.ok || (session.role !== "admin" && !reader)) return {error: json({ok:false,error:"يلزم تسجيل الدخول بحساب المدير لإدارة الصندوق"},403)};
  return {session};
}
// Schema initialization is idempotent and cached per Worker isolate / D1 binding.
// Never cache a failure: a temporary D1 quota error must be retryable after reset.
const fundSchemaTasks = new WeakMap();
async function fundSchema(env) {
 const db = env.DB;
 let task = fundSchemaTasks.get(db);
 if (task) return task;
 task = fundSchemaInit(env);
 fundSchemaTasks.set(db, task);
 try { await task; } catch (error) { fundSchemaTasks.delete(db); throw error; }
}
async function fundSchemaInit(env) {
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS camp_fund_payments (id INTEGER PRIMARY KEY AUTOINCREMENT, family_id TEXT NOT NULL, family_name TEXT NOT NULL, month TEXT NOT NULL, amount_agorot INTEGER NOT NULL CHECK(amount_agorot > 0), note TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, created_by TEXT NOT NULL, voided_at INTEGER, voided_by TEXT, void_reason TEXT)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_camp_fund_family_month ON camp_fund_payments(family_id,month,voided_at)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_camp_fund_month ON camp_fund_payments(month,voided_at)`)
  ]);
  const cols=await env.DB.prepare(`PRAGMA table_info(camp_fund_payments)`).all();
  if(!(cols.results||[]).some(x=>x.name==='source_event_id')){
    try{await env.DB.prepare(`ALTER TABLE camp_fund_payments ADD COLUMN source_event_id TEXT`).run()}catch(e){
      const retry=await env.DB.prepare(`PRAGMA table_info(camp_fund_payments)`).all();
      if(!(retry.results||[]).some(x=>x.name==='source_event_id'))throw e;
    }
  }
  await env.DB.prepare(`CREATE UNIQUE INDEX IF NOT EXISTS idx_fund_source_event ON camp_fund_payments(source_event_id) WHERE source_event_id IS NOT NULL`).run();
}
// Residency is authoritative in sync_records; ambiguous values must never be billed automatically.
function fundRateForResidence(value){const v=String(value||'').trim();return v==='داخل المخيم'?300:v==='خارج المخيم'?200:null;}
async function fundFamilyRate(env,id){
 const rows=await env.DB.prepare(`SELECT json_extract(data_json, '$."داخل/خارج المخيم"') AS residence FROM sync_records WHERE deleted=0 AND json_valid(data_json) AND TRIM(CAST(json_extract(data_json, '$."رقم هوية الأسرة"') AS TEXT))=? AND record_id LIKE 'r-%'`).bind(id).all();
 const values=new Set((rows.results||[]).map(r=>fundRateForResidence(r.residence)).filter(x=>x!==null));
 return values.size===1? [...values][0]:null;
}
async function fundVoid(request,env){
 const auth=await fundAdmin(request,env);if(auth.error)return auth.error;
 let b;try{b=await request.json()}catch{return json({ok:false,error:'طلب غير صالح'},400)}
 const id=Number(b.id),reason=String(b.reason||'').trim();
 if(!Number.isSafeInteger(id)||id<1||reason.length<5||reason.length>500)return json({ok:false,error:'حدد الدفعة واكتب سبب إلغاء واضحاً (5 أحرف على الأقل)'},400);
 await fundSchema(env);
 const row=await env.DB.prepare('SELECT id,family_id,source_event_id FROM camp_fund_payments WHERE id=? AND voided_at IS NULL').bind(id).first();
 if(!row)return json({ok:false,error:'الدفعة غير موجودة أو ملغاة مسبقاً'},409);
 const result=await env.DB.prepare('UPDATE camp_fund_payments SET voided_at=?,voided_by=?,void_reason=? WHERE id=? AND voided_at IS NULL').bind(Date.now(),auth.session.username||'admin',reason,id).run();
 if(result.meta?.changes!==1)return json({ok:false,error:'تغيرت الدفعة أثناء العملية؛ حدّث الكشف'},409);
 await notifyFundChange(env,row.family_id);
 waReady();await waFundVoided(env,id);
 return json({ok:true,id});
}
function fundMonth(v) { return /^20\d{2}-(0[1-9]|1[0-2])$/.test(String(v||"")) && String(v)>="2026-11"; }
const fundRosterSql=(single=false,includeUnlinked=false)=>`WITH people AS (
      SELECT TRIM(CAST(json_extract(data_json, '$."رقم هوية الأسرة"') AS TEXT)) AS id,
        TRIM(json_extract(data_json, '$."اسم رب الأسرة"')) AS name,
        TRIM(json_extract(data_json, '$."داخل/خارج المخيم"')) AS residence
      FROM sync_records WHERE record_id LIKE 'r-%' AND deleted=0 AND json_valid(data_json)
      ${single ? `AND TRIM(CAST(json_extract(data_json, '$."رقم هوية الأسرة"') AS TEXT))=?` : ''}
    ), linked AS (
      SELECT id, MAX(NULLIF(name,'')) AS name,
        COUNT(DISTINCT CASE WHEN residence IN ('داخل المخيم','خارج المخيم') THEN residence END) AS rates,
        MAX(CASE WHEN residence IN ('داخل المخيم','خارج المخيم') THEN residence END) AS residence
      FROM people WHERE LENGTH(id)=9 AND id NOT GLOB '*[^0-9]*'
      GROUP BY id HAVING MAX(NULLIF(name,'')) IS NOT NULL
    )
    SELECT * FROM linked
    ${includeUnlinked ? `UNION ALL
      SELECT NULL, p.name,
        COUNT(DISTINCT CASE WHEN p.residence IN ('داخل المخيم','خارج المخيم') THEN p.residence END),
        MAX(CASE WHEN p.residence IN ('داخل المخيم','خارج المخيم') THEN p.residence END)
      FROM people p
      LEFT JOIN (SELECT DISTINCT name FROM people WHERE LENGTH(id)=9 AND id NOT GLOB '*[^0-9]*') known
        ON known.name=p.name
      WHERE NULLIF(p.name,'') IS NOT NULL AND known.name IS NULL
        AND (p.id IS NULL OR LENGTH(p.id)<>9 OR p.id GLOB '*[^0-9]*')
      GROUP BY p.name` : ''}`;
async function fundList(request,env) {
  const auth=await fundAdmin(request,env);if(auth.error)return auth.error;
  const month=new URL(request.url).searchParams.get('month');
  if(!fundMonth(month))return json({ok:false,error:"شهر غير صالح"},400);
  await fundSchema(env);
  const [roster, rows] = await env.DB.batch([
    env.DB.prepare(fundRosterSql()),
    env.DB.prepare(`SELECT id,family_id,family_name,month,amount_agorot,note,created_at,created_by FROM camp_fund_payments WHERE month=? AND voided_at IS NULL ORDER BY created_at DESC,id DESC`).bind(month)
  ]);
  const payments = rows.results || [];
  const families = new Map((roster.results || []).map(f => [f.id, {
    id: f.id, name: f.name, required: f.rates === 1 ? fundRateForResidence(f.residence) : null
  }]));
  for (const payment of payments) {
    if (!families.has(payment.family_id)) {
      families.set(payment.family_id, {id:payment.family_id, name:payment.family_name, required:null});
    }
  }
  const rscope = residenceScopeOf(auth.session);
  if (rscope !== "all") {
    const ix = residenceIndex((await cachedActiveRows(env, 'r')).rows);
    const keep = f => ix.famRes.get(String(f.id || "")) === rscope;
    return json({ok:true,month,families:[...families.values()].filter(keep),payments:payments.filter(x => keep({id:x.family_id}))});
  }
  return json({ok:true,month,families:[...families.values()],payments});
}
async function fundSave(request,env) {
  const auth=await fundAdmin(request,env);if(auth.error)return auth.error;
  let b;try{b=await request.json()}catch{return json({ok:false,error:"طلب غير صالح"},400)}
  const familyId=String(b.familyId||'').trim(), familyName=String(b.familyName||'').trim(),month=String(b.month||'');
  const full=b.full===true,amount=Number(b.amountAgorot),note=String(b.note||'').trim();
  if(!/^\d{9}$/.test(familyId)||familyName.length<3||familyName.length>200||!fundMonth(month)||(!full&&(!Number.isSafeInteger(amount)||amount<1||amount>1000000))||note.length>500)return json({ok:false,error:"تحقق من رقم هوية الأسرة والاسم والشهر والمبلغ"},400);
  await fundSchema(env);
  // Require a matching active family record from authoritative sync data, not just browser input.
  const match=await env.DB.prepare(`SELECT record_id FROM sync_records WHERE deleted=0 AND json_valid(data_json) AND record_id LIKE 'r-%' AND TRIM(CAST(json_extract(data_json, '$."رقم هوية الأسرة"') AS TEXT))=? AND TRIM(json_extract(data_json, '$."اسم رب الأسرة"'))=? LIMIT 1`).bind(familyId,familyName).first();
  const matched=!!match;
  if(!matched)return json({ok:false,error:"الأسرة غير موجودة في السجلات السحابية المطابقة. يرجى مزامنة بيانات الأسر أولاً."},409);
  const required=await fundFamilyRate(env,familyId);
  if(required===null)return json({ok:false,error:'إقامة الأسرة غير مؤكدة في السجلات؛ لا يمكن تحديد المساهمة'},409);
  const expected = b.expectedAgorot === undefined ? null : Number(b.expectedAgorot);
  const payment = full ? expected : amount;
  if(!Number.isSafeInteger(payment)||payment<1||payment>required)return json({ok:false,error:'راجع المبلغ المتبقي للأسرة'},409);
  return fundRecordPayment(env,{familyId,familyName,month,payment,note,required,expected,actor:auth.session.username||'admin'});
}

export class WaLive extends WaLiveBase { prepare(){ waReady(); } }
function waReady(){waInit({json,getMeta,setMeta,ensureSchema,requirePrimaryDevice,candidates:kashfWhatsappCandidates,kashfSchema:kashfWhatsappSchema,localMobile:kashfLocalMobile,familyAid:familyAidItems,familyFund:waFamilyFund,announcements:publicAnnouncements})}
// مساهمة الأسرة في الشهر الحالي (للرد على رقم الأسرة المؤكد في واتساب فقط)
async function waFamilyFund(env,familyId){
  await fundSchema(env);
  const month=fundCurrentMonth();
  const [sum,last]=await env.DB.batch([
    env.DB.prepare(`SELECT COALESCE(SUM(amount_agorot),0) AS paid FROM camp_fund_payments WHERE family_id=? AND month=? AND voided_at IS NULL`).bind(familyId,month),
    env.DB.prepare(`SELECT id,month,amount_agorot,created_at FROM camp_fund_payments WHERE family_id=? AND voided_at IS NULL ORDER BY created_at DESC,id DESC LIMIT 1`).bind(familyId)
  ]);
  const l=last.results?.[0];
  return {month,paid:Number(sum.results?.[0]?.paid||0),required:await fundFamilyRate(env,familyId),
    last:l?{id:l.id,month:l.month,amount:Number(l.amount_agorot),at:Number(l.created_at)}:null};
}
async function waFundReceipt(env,paymentId,actor){
  try{
    waReady();
    const p=await env.DB.prepare(`SELECT id,family_id,family_name,month,amount_agorot,created_at,created_by FROM camp_fund_payments WHERE id=? AND voided_at IS NULL`).bind(paymentId).first();
    if(!p)return;
    const sum=await env.DB.prepare(`SELECT COALESCE(SUM(amount_agorot),0) AS paid FROM camp_fund_payments WHERE family_id=? AND month=? AND voided_at IS NULL`).bind(p.family_id,p.month).first();
    const required=await fundFamilyRate(env,p.family_id);
    await waFundPayment(env,{id:p.id,familyId:p.family_id,familyName:p.family_name,month:p.month,amountAgorot:Number(p.amount_agorot),paidAgorot:Number(sum?.paid||0),requiredAgorot:Number(required||sum?.paid||0),createdAt:Number(p.created_at),actor:actor||p.created_by});
  }catch(e){console.log('wa fund receipt failed',String(e?.message||e))}
}
async function fundRecordPayment(env,{familyId,familyName,month,payment,note,required,expected,actor,eventId=null}){
  const createdAt=Date.now();
  const result=await env.DB.prepare(`WITH due AS (
    SELECT ? - COALESCE(SUM(amount_agorot),0) AS remaining FROM camp_fund_payments
    WHERE family_id=? AND month=? AND voided_at IS NULL
  ), residence AS (
    SELECT DISTINCT TRIM(json_extract(data_json, '$."داخل/خارج المخيم"')) AS value
    FROM sync_records WHERE record_id LIKE 'r-%' AND deleted=0 AND json_valid(data_json)
      AND TRIM(CAST(json_extract(data_json, '$."رقم هوية الأسرة"') AS TEXT))=?
      AND TRIM(json_extract(data_json, '$."داخل/خارج المخيم"')) IN ('داخل المخيم','خارج المخيم')
  )
  INSERT INTO camp_fund_payments(family_id,family_name,month,amount_agorot,note,created_at,created_by,source_event_id)
  SELECT ?,?,?,?,?,?,?,? FROM due WHERE remaining>=? AND (? IS NULL OR remaining=?)
    AND (SELECT COUNT(*) FROM residence)=1
    AND (SELECT CASE value WHEN 'داخل المخيم' THEN 300 ELSE 200 END FROM residence)=?
    AND NOT EXISTS(SELECT 1 FROM camp_fund_payments WHERE source_event_id=?)`)
    .bind(required,familyId,month,familyId,familyId,familyName,month,payment,note,createdAt,actor,eventId,payment,expected,expected,required,eventId).run();
  if(result.meta?.changes===1){
    await notifyFundChange(env,familyId);
    await waFundReceipt(env,result.meta.last_row_id,actor);
    return json({ok:true,id:result.meta.last_row_id,
    ...(eventId ? fundPaymentStatus(required,required-expected+payment) : {
      payment:{id:result.meta.last_row_id,family_id:familyId,family_name:familyName,month,amount_agorot:payment,note,created_at:createdAt,created_by:actor}
    })
    });
  }
  if(eventId){
    const prior=await env.DB.prepare(`SELECT id FROM camp_fund_payments
      WHERE source_event_id=? AND family_id=? AND month=? AND amount_agorot=? AND created_by=? AND voided_at IS NULL`)
      .bind(eventId,familyId,month,payment,actor).first();
    if(prior)return json({ok:true,id:prior.id,...await fundPaidStatus(env,familyId,month,required)});
  }
  return json({ok:false,error:'تغيّرت بيانات الأسرة أو المبلغ المتبقي. حدّث الكشف وراجع الدفعات'},409);
}


// Conservative automatic posting: exact unique Arabic head-name match only.
// English names and multiple-family transfers require a separately verified mapping.
async function fundAutoApply(env,eventId){
  await fundSchema(env);
  const event=await env.DB.prepare(`SELECT event_id,sender_name,amount_agorot,currency,direction,notification_time,status FROM palpay_notification_inbox WHERE event_id=?`).bind(eventId).first();
  if(!event||event.status!=='pending_review'||event.direction!=='incoming'||event.currency!=='ILS'||![200,300].includes(Number(event.amount_agorot)))return;
  const norm=s=>String(s||'').normalize('NFKC').replace(/[\u064B-\u065F\u0670\u0640]/g,'').replace(/[إأآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/\s+/g,' ').trim();
  const sender=norm(event.sender_name);
  if(!sender||/[^\u0600-\u06FF ]/.test(sender))return;
  const rows=await env.DB.prepare(`SELECT json_extract(data_json,'$."رقم هوية الأسرة"') AS family_id,json_extract(data_json,'$."اسم رب الأسرة"') AS family_name FROM sync_records WHERE deleted=0 AND record_id >= 'r-' AND record_id < 'r.' AND record_id LIKE 'r-%' AND json_valid(data_json) AND json_extract(data_json,'$."اسم رب الأسرة"') IS NOT NULL LIMIT 5000`).all();
  const matches=new Map();
  for(const r of rows.results||[]){const id=String(r.family_id||'').trim(),name=String(r.family_name||'').trim();if(/^\d{9}$/.test(id)&&norm(name)===sender)matches.set(id,name)}
  if(matches.size!==1)return;
  const [familyId,familyName]=[...matches.entries()][0];
  if(await fundFamilyRate(env,familyId)!==Number(event.amount_agorot))return;
  const date=new Date(Number(event.notification_time));
  if(!Number.isFinite(date.getTime()))return;
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Gaza',year:'numeric',month:'2-digit'}).formatToParts(date);
  const month=parts.find(p=>p.type==='year').value+'-'+parts.find(p=>p.type==='month').value;
  if(!fundMonth(month))return;
  const t=Date.now();
  // A single D1 batch is transactional. The conditional INSERT enforces the monthly cap.
  const result=await env.DB.batch([
    env.DB.prepare(`INSERT INTO camp_fund_payments(family_id,family_name,month,amount_agorot,note,created_at,created_by,source_event_id)
      SELECT ?,?,?,?,'PalPay: automatic exact match',?,'palpay_auto',?
      WHERE NOT EXISTS(SELECT 1 FROM camp_fund_payments WHERE source_event_id=?)
      AND (SELECT COALESCE(SUM(amount_agorot),0) FROM camp_fund_payments WHERE family_id=? AND month=? AND voided_at IS NULL)=0`).bind(familyId,familyName,month,Number(event.amount_agorot),t,eventId,eventId,familyId,month),
    env.DB.prepare(`UPDATE palpay_notification_inbox SET status=CASE WHEN EXISTS(SELECT 1 FROM camp_fund_payments WHERE source_event_id=?) THEN 'auto_paid' ELSE status END WHERE event_id=?`).bind(eventId,eventId)
  ]);
  if(result?.[0]?.meta?.changes===1)await waFundReceipt(env,result[0].meta.last_row_id,'palpay_auto');
  return result;
}

// Phase 2: verified-resident, read-only beneficiary name search.
// Never expose national ID numbers or any other family profile fields.
function fundSearchNorm(value) {
  return String(value || '').normalize('NFKC')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim().toLowerCase();
}
async function fundResidentSearch(request, env) {
  await ensureSupportSchema(env);
  const token=cleanString(request.headers.get('X-Support-Session')||'',200);
  const session=await supportSession(env,token);
  if(!session)return json({ok:false,error:'انتهت جلسة الأسرة. يرجى تسجيل الدخول مجدداً.'},401);
  const url=new URL(request.url);
  const query=cleanString(url.searchParams.get('q')||'',80);
  const normalized=fundSearchNorm(query);
  if(normalized.length<3)return json({ok:true,results:[],message:'اكتب ثلاثة أحرف على الأقل'});
  if(normalized.length>60)return json({ok:false,error:'عبارة البحث طويلة'},400);
  const month=url.searchParams.get('month');
  if(!fundMonth(month))return json({ok:false,error:'شهر غير صالح'},400);
  await fundSchema(env);
  // Only active authoritative family records; distinct by family ID internally.
  const records=await env.DB.prepare(`SELECT record_id,
      json_extract(data_json, '$."رقم هوية الأسرة"') AS family_id,
      json_extract(data_json, '$."اسم رب الأسرة"') AS family_name
    FROM sync_records
    WHERE deleted=0 AND record_id >= 'r-' AND record_id < 'r.' AND record_id LIKE 'r-%' AND json_valid(data_json)
      AND json_extract(data_json, '$."اسم رب الأسرة"') IS NOT NULL
    LIMIT 5000`).all();
  const found=new Map();
  for(const r of records.results||[]){
    const id=String(r.family_id||'').trim(), name=String(r.family_name||'').trim();
    if(!/^\d{9}$/.test(id)||!name||found.has(id))continue;
    const norm=fundSearchNorm(name);
    if(!norm.includes(normalized))continue;
    found.set(id,{familyRef:String(r.record_id),familyName:name,
      score:norm.startsWith(normalized)?0:norm.split(' ').some(w=>w.startsWith(normalized))?1:2});
  }
  const choices=[...found.entries()].sort((a,b)=>a[1].score-b[1].score
    ||a[1].familyName.localeCompare(b[1].familyName,'ar')).slice(0,8);
  const results=[];
  for(const [id,entry] of choices){
    const paid=await env.DB.prepare(`SELECT COALESCE(SUM(amount_agorot),0) AS paid
      FROM camp_fund_payments WHERE family_id=? AND month=? AND voided_at IS NULL`).bind(id,month).first();
    const required=await fundFamilyRate(env,id);
    const remaining=required===null?null:Math.max(0,required-Number(paid?.paid||0));
    results.push({familyRef:entry.familyRef,familyName:entry.familyName,
      status:remaining===null?'unknown':remaining===0?'paid':'unpaid',remainingAgorot:remaining});
  }
  return json({ok:true,month,results});
}

const fundFamilyIndexTasks=new WeakMap();
// D1 quota: a family's distribution history is found through this index instead of reading every distribution.
function ensureDistFamilyIndex(env){return once("distFamilyIndex",()=>env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_sync_dist_family
    ON sync_records(CAST(json_extract(data_json,'$.familyId') AS TEXT))
    WHERE deleted=0 AND json_valid(data_json) AND record_id LIKE 'dist:%'`).run())}
async function ensureFundFamilyIndex(env){
  let task=fundFamilyIndexTasks.get(env.DB);
  if(task)return task;
  task=env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_sync_fund_family
    ON sync_records(TRIM(CAST(json_extract(data_json, '$."رقم هوية الأسرة"') AS TEXT)))
    WHERE deleted=0 AND json_valid(data_json) AND record_id LIKE 'r-%'`).run();
  fundFamilyIndexTasks.set(env.DB,task);
  try{await task;}catch(error){fundFamilyIndexTasks.delete(env.DB);throw error;}
}

const fundResidentSchemaTasks=new WeakMap();
async function fundResidentSchema(env){
  let task=fundResidentSchemaTasks.get(env.DB);
  if(task)return task;
  task=ensureSupportSchema(env).then(()=>ensureFundFamilyIndex(env));
  fundResidentSchemaTasks.set(env.DB,task);
  try{await task;}catch(error){fundResidentSchemaTasks.delete(env.DB);throw error;}
}

// Read-only resident fund status. Family identity is taken only from the verified support session.
async function fundResidentStatus(request,env) {
  await fundResidentSchema(env);
  const token=cleanString(request.headers.get('X-Support-Session')||'',200);
  const session=await supportSession(env,token,false);
  if(!session)return json({ok:false,error:'انتهت جلسة الأسرة. يرجى تسجيل الدخول مجدداً.'},401);
  const month=new URL(request.url).searchParams.get('month');
  if(!fundMonth(month))return json({ok:false,error:'شهر غير صالح'},400);
  await fundSchema(env);
  const familyId=String(session.family_id);
  const required=await fundFamilyRate(env,familyId);
  return json({ok:true,month,...await fundPaidStatus(env,familyId,month,required)});
}

async function fundPaidStatus(env,familyId,month,required){
  const row=await env.DB.prepare(`SELECT COALESCE(SUM(amount_agorot),0) AS paid
    FROM camp_fund_payments WHERE family_id=? AND month=? AND voided_at IS NULL`).bind(familyId,month).first();
  return fundPaymentStatus(required,Math.max(0,Number(row?.paid||0)));
}

function fundPaymentStatus(required,paid){
  return {
    requiredAgorot:required,
    paidAgorot:paid,
    remainingAgorot:required===null?null:Math.max(0,required-paid),
    status:required===null?'unknown':paid>=required?'paid':paid>0?'partial':'unpaid'
  };
}


// Temporary contribution intake: untrusted submissions NEVER credit the ledger.
async function winterQueueSchema(env){
 await env.DB.prepare(`CREATE TABLE IF NOT EXISTS winter_contribution_requests(
 event_id TEXT PRIMARY KEY, family_id TEXT NOT NULL, family_name TEXT NOT NULL,
 amount_agorot INTEGER NOT NULL CHECK(amount_agorot > 0 AND amount_agorot <= 300),
 month TEXT NOT NULL, created_at INTEGER NOT NULL, received_at INTEGER NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
 reviewed_at INTEGER, reviewed_by TEXT, review_reason TEXT, payment_id INTEGER)`).run();
 await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_winter_requests_status ON winter_contribution_requests(status,received_at)').run();
}
async function winterAdminQueue(request,env){
 const auth=await fundAdmin(request,env);if(auth.error)return auth.error;
 await winterQueueSchema(env);await fundSchema(env);
 if(request.method==='GET'){
  const rows=await env.DB.prepare('SELECT * FROM winter_contribution_requests ORDER BY received_at DESC LIMIT 300').all();
  return json({ok:true,requests:rows.results||[]});
 }
 let b;try{b=await request.json()}catch{return json({ok:false,error:'طلب غير صالح'},400)}
 const eventId=String(b.eventId||''),decision=String(b.decision||''),reason=String(b.reason||'').trim();
 if(!/^[a-f0-9-]{36}$/.test(eventId)||!['approved','rejected'].includes(decision)||reason.length<5)return json({ok:false,error:'القرار وسبب المراجعة مطلوبان'},400);
 const r=await env.DB.prepare('SELECT * FROM winter_contribution_requests WHERE event_id=?').bind(eventId).first();
 if(!r)return json({ok:false,error:'الطلب غير موجود'},404);
 if(r.status!=='pending')return json({ok:true,status:r.status,paymentId:r.payment_id,alreadyReviewed:true});
 if(decision==='rejected'){
  const update=await env.DB.prepare("UPDATE winter_contribution_requests SET status='rejected',reviewed_at=?,reviewed_by=?,review_reason=? WHERE event_id=? AND status='pending'").bind(Date.now(),auth.session.username||'admin',reason,eventId).run();
  return json({ok:!!update.meta?.changes,status:'rejected'});
 }
 await fundSchema(env);
 const required=await fundFamilyRate(env,r.family_id);
 if(required===null)return json({ok:false,error:'إقامة الأسرة غير مؤكدة؛ يجب مراجعتها في Moood'},409);
 const existing=await env.DB.prepare('SELECT COALESCE(SUM(amount_agorot),0) AS paid FROM camp_fund_payments WHERE family_id=? AND month=? AND voided_at IS NULL').bind(r.family_id,r.month).first();
 if(Number(existing?.paid||0)+r.amount_agorot>required)return json({ok:false,error:'المساهمة مسددة أو المبلغ يتجاوز المتبقي؛ راجع الدفعات قبل الاعتماد'},409);
 // A single D1 transaction ensures request status and ledger entry cannot diverge.
 const batch=await env.DB.batch([
  env.DB.prepare(`INSERT INTO camp_fund_payments(family_id,family_name,month,amount_agorot,note,created_at,created_by,source_event_id)
  SELECT ?,?,?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM camp_fund_payments WHERE source_event_id=?)
  AND (SELECT COALESCE(SUM(amount_agorot),0) FROM camp_fund_payments WHERE family_id=? AND month=? AND voided_at IS NULL)+? <= ?`).bind(r.family_id,r.family_name,r.month,r.amount_agorot,'كسوة شتوية · '+reason,Date.now(),auth.session.username||'admin',eventId,eventId,r.family_id,r.month,r.amount_agorot,required),
  env.DB.prepare(`UPDATE winter_contribution_requests SET status='approved',reviewed_at=?,reviewed_by=?,review_reason=?,payment_id=(SELECT id FROM camp_fund_payments WHERE source_event_id=?) WHERE event_id=? AND status='pending' AND EXISTS(SELECT 1 FROM camp_fund_payments WHERE source_event_id=?)`).bind(Date.now(),auth.session.username||'admin',reason,eventId,eventId,eventId)
 ]);
 const updated=await env.DB.prepare('SELECT status,payment_id FROM winter_contribution_requests WHERE event_id=?').bind(eventId).first();
 if(updated.status!=='approved')return json({ok:false,error:'لم يتم اعتماد الطلب؛ راجع رصيد الأسرة'},409);
 return json({ok:true,status:'approved',paymentId:updated.payment_id});
}
// Clothing receipts are a separate income category; never mix them into monthly family contributions.
const winterClothingSchemaTasks = new WeakMap();
async function winterClothingSchema(env){
 const db=env.DB;
 let task=winterClothingSchemaTasks.get(db);
 if(task)return task;
 task=winterClothingSchemaInit(env);
 winterClothingSchemaTasks.set(db,task);
 try{await task;}catch(error){winterClothingSchemaTasks.delete(db);throw error;}
}
async function winterClothingSchemaInit(env){
 await env.DB.prepare(`CREATE TABLE IF NOT EXISTS winter_clothing_requests(
 event_id TEXT PRIMARY KEY, child_id TEXT NOT NULL, family_id TEXT NOT NULL,
 child_name TEXT NOT NULL, amount_agorot INTEGER NOT NULL CHECK(amount_agorot=200),
 action TEXT NOT NULL CHECK(action IN ('pay','void')),
 original_event_id TEXT, status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
 received_at INTEGER NOT NULL, reviewed_at INTEGER, reviewed_by TEXT, review_reason TEXT)`).run();
 await env.DB.prepare(`CREATE TABLE IF NOT EXISTS camp_fund_clothing_income(
 event_id TEXT PRIMARY KEY, child_id TEXT NOT NULL, family_id TEXT NOT NULL,
 child_name TEXT NOT NULL, amount_agorot INTEGER NOT NULL CHECK(amount_agorot=200),
 created_at INTEGER NOT NULL, created_by TEXT NOT NULL,
 voided_at INTEGER, voided_by TEXT, void_reason TEXT)`).run();
 await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_clothing_child ON camp_fund_clothing_income(child_id,voided_at)').run();
}
async function winterClothingAdmin(request,env){
 const auth=await fundAdmin(request,env);if(auth.error)return auth.error;
 await winterClothingSchema(env);
 if(request.method==='GET'){
  const r=await env.DB.prepare('SELECT * FROM winter_clothing_requests ORDER BY received_at DESC LIMIT 300').all();
  return json({ok:true,requests:r.results||[]});
 }
 let b;try{b=await request.json()}catch{return json({ok:false,error:'طلب غير صالح'},400)}
 const eventId=String(b.eventId||''),decision=String(b.decision||''),reason=String(b.reason||'').trim();
 if(!/^[a-f0-9-]{36}$/.test(eventId)||!['approved','rejected'].includes(decision)||reason.length<5)return json({ok:false,error:'قرار وسبب صالحان مطلوبان'},400);
 const r=await env.DB.prepare('SELECT * FROM winter_clothing_requests WHERE event_id=?').bind(eventId).first();
 if(!r)return json({ok:false,error:'الطلب غير موجود'},404);
 if(r.status!=='pending')return json({ok:true,status:r.status,alreadyReviewed:true});
 const now=Date.now(),admin=auth.session.username||'admin';
 if(decision==='rejected'){
  await env.DB.prepare("UPDATE winter_clothing_requests SET status='rejected',reviewed_at=?,reviewed_by=?,review_reason=? WHERE event_id=? AND status='pending'").bind(now,admin,reason,eventId).run();
  return json({ok:true,status:'rejected'});
 }
 if(r.action==='pay'){
  const already=await env.DB.prepare('SELECT event_id FROM camp_fund_clothing_income WHERE child_id=? AND voided_at IS NULL').bind(r.child_id).first();
  if(already)return json({ok:false,error:'يوجد دفع كسوة معتمد بالفعل لهذا الطفل'},409);
  await env.DB.batch([
   env.DB.prepare(`INSERT OR IGNORE INTO camp_fund_clothing_income(event_id,child_id,family_id,child_name,amount_agorot,created_at,created_by) VALUES(?,?,?,?,?,?,?)`).bind(r.event_id,r.child_id,r.family_id,r.child_name,200,now,admin),
   env.DB.prepare(`UPDATE winter_clothing_requests SET status='approved',reviewed_at=?,reviewed_by=?,review_reason=? WHERE event_id=? AND status='pending'`).bind(now,admin,reason,eventId)
  ]);
 }else{
  const original=await env.DB.prepare('SELECT * FROM camp_fund_clothing_income WHERE event_id=?').bind(r.original_event_id).first();
  if(!original||original.child_id!==r.child_id||original.voided_at)return json({ok:false,error:'الدفعة الأصلية غير موجودة أو ملغاة بالفعل'},409);
  await env.DB.batch([
   env.DB.prepare('UPDATE camp_fund_clothing_income SET voided_at=?,voided_by=?,void_reason=? WHERE event_id=? AND voided_at IS NULL').bind(now,admin,reason,r.original_event_id),
   env.DB.prepare(`UPDATE winter_clothing_requests SET status='approved',reviewed_at=?,reviewed_by=?,review_reason=? WHERE event_id=? AND status='pending'`).bind(now,admin,reason,eventId)
  ]);
 }
 return json({ok:true,status:'approved'});
}
// Temporary winter-distribution bridge. Disable by removing WINTER_BRIDGE_TOKEN.
// Tokens must be Cloudflare Worker secrets, never committed to source control.
async function winterBridgeAuth(request,env){
 const supplied=request.headers.get('X-Winter-Token')||'';
 const expected=env.WINTER_BRIDGE_TOKEN||'';
 if(!expected||expected.length<32||supplied.length!==expected.length)return false;
 let diff=0;for(let i=0;i<expected.length;i++)diff|=expected.charCodeAt(i)^supplied.charCodeAt(i);
 return diff===0;
}
async function winterBridge(request,env){
 if(!(await winterBridgeAuth(request,env)))return json({ok:false,error:'الربط معطل أو رمز الربط غير صالح'},403);
 const origin=request.headers.get('Origin')||'';
 if(!env.WINTER_BRIDGE_ORIGIN||origin!==env.WINTER_BRIDGE_ORIGIN)return json({ok:false,error:'مصدر غير مصرح'},403);
 const path=new URL(request.url).pathname;
 if(path==='/winter/bridge/status'&&request.method==='GET')return json({ok:true,enabled:true});
 if(path==='/winter/bridge/family'&&request.method==='GET'){
  const fid=new URL(request.url).searchParams.get('familyId')||'';
  if(!/^\d{9}$/.test(fid))return json({ok:false,error:'هوية الأسرة غير صالحة'},400);
  await fundSchema(env);
  const required=await fundFamilyRate(env,fid);
  const row=await env.DB.prepare('SELECT COALESCE(SUM(amount_agorot),0) AS paid FROM camp_fund_payments WHERE family_id=? AND month=? AND voided_at IS NULL').bind(fid,'2026-11').first();
  const paid=Number(row?.paid||0);
  return json({ok:true,familyId:fid,month:'2026-11',requiredAgorot:required,paidAgorot:paid,remainingAgorot:required===null?null:Math.max(0,required-paid),status:required===null?'unknown':paid>=required?'paid':paid>0?'partial':'unpaid',checkedAt:Date.now()});
 }
 // Financial writes must pass the official fund administrator approval workflow.
 // A shared browser-side bridge token is insufficient authority to credit the ledger.
 // The operator confirms receipt on the distribution device. The bridge credential is
 // a financial capability: revoke it immediately when distribution ends.
 if(path==='/winter/bridge/contribution'&&request.method==='POST'){
  let b;try{b=await request.json()}catch{return json({ok:false,error:'طلب غير صالح'},400)}
  const eventId=String(b.eventId||''),fid=String(b.familyId||''),amount=Number(b.amountAgorot);
  if(!/^[a-f0-9-]{36}$/.test(eventId)||!/^[0-9]{9}$/.test(fid)||![100,200,300].includes(amount))return json({ok:false,error:'بيانات الدفع غير صالحة'},400);
  await fundSchema(env);await winterQueueSchema(env);
  const prior=await env.DB.prepare('SELECT family_id,amount_agorot,voided_at FROM camp_fund_payments WHERE source_event_id=?').bind(eventId).first();
  if(prior)return prior.family_id===fid&&Number(prior.amount_agorot)===amount?json({ok:true,status:prior.voided_at?'voided':'approved',eventId}):json({ok:false,error:'معرف مكرر لعملية مختلفة'},409);
  const family=await env.DB.prepare(`SELECT json_extract(data_json, '$."اسم رب الأسرة"') AS name FROM sync_records WHERE deleted=0 AND json_valid(data_json) AND CAST(json_extract(data_json, '$."رقم هوية الأسرة"') AS TEXT)=? LIMIT 1`).bind(fid).first();
  if(!family?.name)return json({ok:false,error:'العائلة غير موجودة في قاعدة المخيم'},409);
  const required=await fundFamilyRate(env,fid);
  if(required===null)return json({ok:false,error:'مكان إقامة العائلة غير محدد'},409);
  const result=await env.DB.prepare(`INSERT INTO camp_fund_payments(family_id,family_name,month,amount_agorot,note,created_at,created_by,source_event_id)
    SELECT ?,?,'2026-11',?,'تحصيل مباشر من جهاز الكسوة',?,'winter-operator',?
    WHERE (SELECT COALESCE(SUM(amount_agorot),0) FROM camp_fund_payments WHERE family_id=? AND month='2026-11' AND voided_at IS NULL)+?<=? AND NOT EXISTS(SELECT 1 FROM camp_fund_payments WHERE source_event_id=?)`).bind(fid,family.name,amount,Date.now(),eventId,fid,amount,required,eventId).run();
  if(result.meta?.changes!==1)return json({ok:false,error:'المساهمة مسددة أو المبلغ يتجاوز المتبقي؛ حدّث بيانات الأسرة'},409);
  return json({ok:true,eventId,status:'approved'});
 }
 if(path==='/winter/bridge/clothing'&&request.method==='POST'){
  let b;try{b=await request.json()}catch{return json({ok:false,error:'طلب غير صالح'},400)}
  const eventId=String(b.eventId||''),childId=String(b.childId||''),fid=String(b.familyId||''),name=String(b.childName||'').trim(),action=String(b.action||''),original=String(b.originalEventId||'');
  if(!/^[a-f0-9-]{36}$/.test(eventId)||!childId||childId.length>80||!/^[0-9]{9}$/.test(fid)||!name||name.length>200||!['pay','void'].includes(action)||Number(b.amountAgorot)!==200||(action==='void'&&!/^[a-f0-9-]{36}$/.test(original)))return json({ok:false,error:'بيانات الكسوة غير صالحة'},400);
  await winterClothingSchema(env);
  const previous=await env.DB.prepare('SELECT * FROM winter_clothing_requests WHERE event_id=?').bind(eventId).first();
  if(previous)return previous.child_id===childId&&previous.family_id===fid&&previous.action===action&&String(previous.original_event_id||'')===(action==='void'?original:'')?json({ok:true,status:previous.status,eventId}):json({ok:false,error:'معرف العملية مستخدم سابقًا'},409);
  const now=Date.now();
  if(action==='pay'){
   const existing=await env.DB.prepare('SELECT event_id FROM camp_fund_clothing_income WHERE child_id=? AND voided_at IS NULL').bind(childId).first();
   if(existing)return json({ok:false,error:'تم تحصيل كسوة هذا الطفل مسبقًا'},409);
   await env.DB.batch([
    env.DB.prepare(`INSERT INTO camp_fund_clothing_income(event_id,child_id,family_id,child_name,amount_agorot,created_at,created_by) VALUES(?,?,?,?,200,?,'winter-operator')`).bind(eventId,childId,fid,name,now),
    env.DB.prepare(`INSERT INTO winter_clothing_requests(event_id,child_id,family_id,child_name,amount_agorot,action,original_event_id,status,received_at,reviewed_at,reviewed_by,review_reason) VALUES(?,?,?,?,200,'pay',NULL,'approved',?,?, 'winter-operator','تأكيد مباشر من جهاز التوزيع')`).bind(eventId,childId,fid,name,now,now)
   ]);
  }else{
   const originalRow=await env.DB.prepare('SELECT * FROM camp_fund_clothing_income WHERE event_id=?').bind(original).first();
   if(!originalRow||originalRow.child_id!==childId||originalRow.family_id!==fid||originalRow.voided_at)return json({ok:false,error:'الدفعة الأصلية غير موجودة أو ملغاة'},409);
   await env.DB.batch([
    env.DB.prepare('UPDATE camp_fund_clothing_income SET voided_at=?,voided_by=?,void_reason=? WHERE event_id=? AND voided_at IS NULL').bind(now,'winter-operator','تصحيح من جهاز الكسوة',original),
    env.DB.prepare(`INSERT INTO winter_clothing_requests(event_id,child_id,family_id,child_name,amount_agorot,action,original_event_id,status,received_at,reviewed_at,reviewed_by,review_reason) VALUES(?,?,?,?,200,'void',?,'approved',?,?, 'winter-operator','تصحيح من جهاز التوزيع')`).bind(eventId,childId,fid,name,original,now,now)
   ]);
  }
  return json({ok:true,eventId,status:'approved'});
 }
 if(path==='/winter/bridge/clothing-status'&&request.method==='GET'){
  const eventId=new URL(request.url).searchParams.get('eventId')||'';
  if(!/^[a-f0-9-]{36}$/.test(eventId))return json({ok:false,error:'معرف غير صالح'},400);
  await winterClothingSchema(env);
  const r=await env.DB.prepare('SELECT status,review_reason FROM winter_clothing_requests WHERE event_id=?').bind(eventId).first();
  return r?json({ok:true,...r}):json({ok:false,error:'الطلب غير موجود'},404);
 }
 if(path==='/winter/bridge/request'&&request.method==='GET'){
  const eventId=new URL(request.url).searchParams.get('eventId')||'';
  if(!/^[a-f0-9-]{36}$/.test(eventId))return json({ok:false,error:'معرف غير صالح'},400);
  await winterQueueSchema(env);
  const r=await env.DB.prepare('SELECT status,reviewed_at,review_reason FROM winter_contribution_requests WHERE event_id=?').bind(eventId).first();
  return r?json({ok:true,...r}):json({ok:false,error:'غير موجود'},404);
 }
 return json({ok:false,error:'مسار غير معروف'},404);
}
// Staff-only, read-only endpoint. Embed into Moood index.js (same module scope).
const lookupNormalize=v=>String(v||'').normalize('NFKC').replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/[\u064b-\u065fـ]/g,'').toLowerCase().trim();
const lookupDigits=v=>String(v||'').replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776)).replace(/\D/g,'');
const lookupKey=async(v,secret)=>{const raw=new TextEncoder().encode(String(secret||'lookup')+':'+v);return [...new Uint8Array(await crypto.subtle.digest('SHA-256',raw))].map(x=>x.toString(16).padStart(2,'0')).join('').slice(0,32)};
const lookupMask=v=>{const s=lookupDigits(v);return s?('••••••'+s.slice(-3)):''};
const lookupStatus=r=>String(r.workflowStatus||r.statusLabel||'').toLowerCase();
const lookupInactive=r=>/ملغ|معلق|معلّق|مرشح|مرشّح|قيد المراجعة|cancel|pending|nominat|review/.test(lookupStatus(r));
const lookupFuzzy=(a,b)=>{if(Math.abs(a.length-b.length)>1)return false;if(a===b)return true;let i=0,j=0,d=0;while(i<a.length&&j<b.length){if(a[i]===b[j]){i++;j++;continue}if(++d>1)return false;if(a.length>b.length)i++;else if(a.length<b.length)j++;else{i++;j++}}return d+Math.max(a.length-i,b.length-j)<=1};
const lookupNameMatch=(name,q)=>{const words=lookupNormalize(name).split(/\s+/),terms=lookupNormalize(q).split(/\s+/).filter(Boolean);return terms.every(t=>words.some(w=>w.includes(t)||(t.length>=4&&lookupFuzzy(w,t))))};
const lookupRecord=(r,p)=>({type:String(r.type||''),date:String(r.date||''),quantity:r.quantity,unit:String(r.unit||''),reference:String(r.reference||''),campaign:String(r.campaign||''),distributedBy:String(r.distributedBy||''),details:String(r.details||'').slice(0,5000),beneficiaryName:String(r.beneficiaryName||'').slice(0,160),beneficiaryType:String(r.beneficiaryType||'').slice(0,40),status:String(r.statusLabel||r.workflowStatus||'تم التسليم'),inactive:lookupInactive(r),deliveredAt:r.deliveredAt||null,...(p.notes?{notes:r.notes||''}:{})});
const lookupDigest=async v=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v)))].map(x=>x.toString(16).padStart(2,'0')).join('');
// Partial offline download for the distribution lookup app (كاشف التوزيعات).
// `known` lists what the device holds: per family 10 hex of its selection key + 10 of its digest.
// Returns null (send everything) when there is nothing usable to compare against.
function offlineDelta(entries,known){
 if(typeof known!=='string'||!known||known.length%20!==0||known.length>2000000||!/^[0-9a-f]+$/.test(known))return null;
 const have=new Map(),ambiguous=new Set();
 for(let i=0;i<known.length;i+=20){const k=known.slice(i,i+10);if(have.has(k))ambiguous.add(k);have.set(k,known.slice(i+10,i+20))}
 const seen=new Set();
 for(const e of entries){const k=e.family.selectionKey.slice(0,10);if(seen.has(k))return null;seen.add(k)}
 const keep=[],changed=[];
 for(const e of entries){const k=e.family.selectionKey.slice(0,10);if(!ambiguous.has(k)&&have.get(k)===e.digest.slice(0,10))keep.push(k);else changed.push(e)}
 return {keep,changed};
}
async function staffDistributionLookup(request,env,offline=false){
 const origin=request.headers.get('Origin')||'';const allowed=String(env.STAFF_LOOKUP_ORIGIN||'');
 const headers={'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer','vary':'Origin'};
 if(origin&&origin===allowed)headers['access-control-allow-origin']=origin;
 const respond=(data,status=200)=>json(data,status,headers);
 if(origin&&origin!==allowed)return respond({ok:false,error:'المصدر غير مصرح'},403);
 const auth=await displaySession(request,env);
 if(!auth.ok)return respond({ok:false,code:auth.code,error:auth.error},401);
 const p=auth.role==='admin'?{distributions:true,search:true,ids:true,notes:true,phones:true,kashef:true}:auth.permissions||{};
 if(p.kashef===false)return respond({ok:false,code:'DISPLAY_PERMISSION_DENIED',error:'هذا الحساب غير مسموح له باستخدام كاشف التوزيعات'},403);
 if(p.kashef!==true)return respond({ok:false,code:'DISPLAY_PERMISSION_DENIED',error:'هذا الحساب غير مسموح له باستخدام كاشف التوزيعات'},403);
 const t=now(),minute=t-60000;
 const recent=await env.DB.prepare("SELECT COUNT(*) AS n FROM display_activity WHERE account_id=? AND action='dist_lookup' AND created_at>?").bind(auth.accountId,minute).first();
 if(Number(recent?.n||0)>=30)return respond({ok:false,code:'RATE_LIMIT',error:'تجاوزت 30 عملية بحث خلال دقيقة، حاول لاحقاً'},429);
 let body;try{body=await request.json()}catch{return respond({ok:false,error:'طلب غير صالح'},400)}
 if(offline&&!p.search&&!p.ids)return respond({ok:false,code:'DISPLAY_PERMISSION_DENIED',error:'لا تملك صلاحية تنزيل بيانات البحث'},403);
 const mode=['id','name','size'].includes(body.mode)?body.mode:null,q=String(body.q||'').trim().slice(0,100),selected=String(body.familyId||'').slice(0,64),includeInactive=body.includeInactive===true;
 if(!offline&&(!mode||(!q&&!selected)))return respond({ok:false,error:'أدخل الاسم أو رقم الهوية أو عدد الأفراد'},400);
 if(mode==='size'&&!p.search)return respond({ok:false,code:'DISPLAY_PERMISSION_DENIED',error:'لا تملك صلاحية تصنيف العائلات'},403);
 if(mode==='size'&&(!/^[0-9]{1,3}$/.test(q)||Number(q)<1||Number(q)>100))return respond({ok:false,error:'عدد الأفراد يجب أن يكون بين 1 و100'},400);
 if(mode==='id'&&!p.ids)return respond({ok:false,code:'DISPLAY_PERMISSION_DENIED',error:'لا تملك صلاحية البحث بالهوية'},403);
 if(mode==='name'&&!p.search)return respond({ok:false,code:'DISPLAY_PERMISSION_DENIED',error:'لا تملك صلاحية البحث بالاسم'},403);
 if(selected&&mode==='name'&&!p.search)return respond({ok:false,code:'DISPLAY_PERMISSION_DENIED'},403);
 if(mode==='id'&&!selected&&lookupDigits(q).length!==9)return respond({ok:false,error:'رقم الهوية يجب أن يتكون من 9 أرقام'},400);
 await logDisplayActivity(env,auth.accountId,auth.username,'dist_lookup',offline?'offline download':'mode='+mode+' last3='+(selected||lookupDigits(q)).slice(-3),request.headers.get('X-Device-Id')||'');
 // D1 quota: search and offline download share one in-memory copy, reread only when the records change.
 const cached=await cachedActiveRows(env);
 const rows={results:cached.rows},distributionRows={results:cached.dists};
 const families=new Map(),dists=[];
 for(const row of distributionRows.results||[]){try{const r=JSON.parse(row.data_json);if(r&&typeof r==='object')dists.push(r)}catch{}}
 for(const row of rows.results||[]){let r;try{r=JSON.parse(row.data_json)}catch{continue}
  if(!r||typeof r!=='object')continue;
  const id=lookupDigits(r['رقم هوية الأسرة']);if(!id)continue;
  let f=families.get(id);if(!f){f={id,name:String(r['اسم رب الأسرة']||r['اسم رب العائلة']||r['اسم رب الاسرة']||r['الاسم رباعي']||r['الاسم']||'أسرة'),count:0,residence:''};families.set(id,f)}
  const residence=String(r['داخل/خارج المخيم']||'').trim();if(residence==='داخل المخيم'||residence==='خارج المخيم'){if(f.residence&&f.residence!==residence)f.residence='غير محدد';else if(!f.residence)f.residence=residence;}
  f.count++;
 }
 // Server-enforced residence scope. Unknown residence is not visible to restricted accounts.
 const scope=auth.role==='admin'?{inside:true,outside:true}:{inside:p.lookupInside===true,outside:p.lookupOutside===true};
 const allowedFamilies=[...families.values()].filter(f=>f.residence==='داخل المخيم'?scope.inside:f.residence==='خارج المخيم'?scope.outside:auth.role==='admin');
 const candidates=allowedFamilies.filter(f=>mode==='id'?f.id===lookupDigits(q):mode==='size'?f.count===Number(q):lookupNameMatch(f.name,q)).slice(0,500);
 const deliveredIds=new Set(dists.filter(r=>!lookupInactive(r)&&/تم التسليم|delivered|مستلم|مسلم/i.test(String(r.statusLabel||r.workflowStatus||'تم التسليم'))).map(r=>lookupDigits(r.familyId)));
 const serialize=async f=>({selectionKey:await lookupKey(f.id,env.STAFF_LOOKUP_SECRET||env.SYNC_API_KEY),name:f.name,maskedId:lookupMask(f.id),count:f.count,residence:f.residence,benefited:deliveredIds.has(f.id)});
 if(offline){
  const histories=new Map(allowedFamilies.map(f=>[f.id,[]]));
  for(const r of dists)histories.get(lookupDigits(r.familyId))?.push(lookupRecord(r,p));
  const token=bearerToken(request);
  const families=await Promise.all(allowedFamilies.map(async f=>({
   family:await serialize(f),
   records:histories.get(f.id),
   ...(p.ids?{idKey:await lookupKey(f.id,token)}:{})
  })));
  // Each family carries a digest of its content so a device can download only what changed.
  await Promise.all(families.map(async e=>{e.digest=(await lookupDigest(JSON.stringify(e))).slice(0,20)}));
  const base={ok:true,version:1,downloadedAt:t,expiresAt:auth.expiresAt,permissions:{search:!!p.search,ids:!!p.ids}};
  const delta=offlineDelta(families,body.known);
  return respond(delta?{...base,delta:true,keep:delta.keep,families:delta.changed}:{...base,families});
 }
 if(!selected&&(mode==='name'||mode==='size'))return respond({ok:true,kind:'candidates',items:await Promise.all(candidates.map(serialize)),permissions:{ids:!!p.ids,notes:!!p.notes,lookupInside:scope.inside,lookupOutside:scope.outside}});
 const id=selected?((await Promise.all(allowedFamilies.map(async f=>({id:f.id,key:await lookupKey(f.id,env.STAFF_LOOKUP_SECRET||env.SYNC_API_KEY)})))).find(x=>x.key===selected)?.id||''):(mode==='id'?lookupDigits(q):'');
 const f=allowedFamilies.find(x=>x.id===id);if(!f||(mode==='name'||mode==='size')&&!candidates.some(x=>x.id===id))return respond({ok:true,kind:'history',family:null,items:[]});
 const items=dists.filter(r=>lookupDigits(r.familyId)===id&&(includeInactive||!lookupInactive(r))).map(r=>lookupRecord(r,p)).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
 return respond({ok:true,kind:'history',family:await serialize(f),items,permissions:{ids:!!p.ids,notes:!!p.notes,lookupInside:scope.inside,lookupOutside:scope.outside}});
}

function fundCurrentMonth(){
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Gaza',year:'numeric',month:'2-digit'}).formatToParts();
  return parts.find(p=>p.type==='year').value+'-'+parts.find(p=>p.type==='month').value;
}

const fundKeys=new WeakMap();
function fundHub(env,familyId){
  return env.FUND_LIVE.get(env.FUND_LIVE.idFromName('family:'+familyId));
}

async function notifyFundChange(env,familyId){
  if(!env.FUND_LIVE)return;
  try{
    const response=await fundHub(env,familyId).fetch('https://fund.internal/changed',{method:'POST'});
    if(!response.ok)throw Error('HTTP '+response.status);
  }catch(error){
    console.error('fund notification failed',error.message);
  }
}

async function watchFund(request,env){
  if(request.headers.get('Upgrade')?.toLowerCase()!=='websocket')return json({ok:false},426);
  const protocols=request.headers.get('Sec-WebSocket-Protocol')?.split(',').map(value=>value.trim())||[];
  const token=protocols.find(value=>value.startsWith('session.'))?.slice(8)||'';
  if(!protocols.includes('fund-live')||!token||token.length>200)return json({ok:false},401);
  const session=await supportSession(env,token,false);
  if(!session)return json({ok:false},401);
  return fundHub(env,session.family_id).fetch('https://fund.internal/watch',{
    headers:{Upgrade:'websocket'},
  });
}

async function streamFund(request,env){
  const token=cleanString(request.headers.get('X-Support-Session')||'',200);
  const session=await supportSession(env,token,false);
  if(!session)return json({ok:false,error:'انتهت جلسة الأسرة'},401);
  if(!env.FUND_LIVE)return json({ok:false,error:'التحديث المباشر غير متاح'},503);
  const upstream=await fundHub(env,session.family_id).fetch('https://fund.internal/watch',{
    headers:{Upgrade:'websocket','Sec-WebSocket-Protocol':'fund-live'},
  });
  const socket=upstream.webSocket;
  if(!socket)return json({ok:false,error:'تعذر فتح الاتصال المباشر'},502);

  const encoder=new TextEncoder();
  let heartbeat,expiration,controller,closed=false;
  const stop=(closeStream=true)=>{
    if(closed)return;
    closed=true;
    clearInterval(heartbeat);
    clearTimeout(expiration);
    socket.removeEventListener('message',onMessage);
    socket.removeEventListener('close',onClose);
    socket.removeEventListener('error',onClose);
    if(socket.readyState!==WebSocket.CLOSED)socket.close(1000);
    if(closeStream)controller.close();
  };
  const send=value=>{
    if(!closed)controller.enqueue(encoder.encode('data: '+value+'\n\n'));
  };
  const onMessage=event=>{if(event.data==='changed')send('changed');};
  const onClose=()=>stop();
  const body=new ReadableStream({
    start(stream){
      controller=stream;
      socket.addEventListener('message',onMessage);
      socket.addEventListener('close',onClose);
      socket.addEventListener('error',onClose);
      socket.accept();
      send('ready');
      heartbeat=setInterval(()=>send('ping'),25000);
      const lifetime=Number(session.expires_at)-Date.now();
      expiration=setTimeout(stop,Math.max(0,Math.min(lifetime,2147483647)));
    },
    cancel(){stop(false);},
  });
  return new Response(body,{headers:{
    'content-type':'text/event-stream; charset=utf-8',
    'cache-control':'no-store, no-transform',
    'access-control-allow-origin':ALLOWED_ORIGIN,
    'x-content-type-options':'nosniff',
  }});
}

async function fundFamilyKey(env,request){
  let secret=env.STAFF_LOOKUP_SECRET||env.SYNC_API_KEY;
  if(!secret&&env.FUND_LIVE){
    let pending=fundKeys.get(env.FUND_LIVE);
    if(!pending){
      const store=env.FUND_LIVE.get(env.FUND_LIVE.idFromName('staff-key-v1'));
      pending=store.fetch('https://fund.internal/key').then(response=>{
        if(!response.ok)throw Error('Unable to load contribution key');
        return response.text();
      });
      fundKeys.set(env.FUND_LIVE,pending);
    }
    try{secret=await pending;}catch(error){fundKeys.delete(env.FUND_LIVE);throw error;}
  }
  if(!secret)return null;
  const material=new TextEncoder().encode(JSON.stringify(['fund-family-v1',secret,bearerToken(request)]));
  const digest=await crypto.subtle.digest('SHA-256',material);
  return crypto.subtle.importKey('raw',digest,'AES-GCM',false,['encrypt','decrypt']);
}

async function encodeFundFamily(key,id,month){
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode(month)},
    key,new TextEncoder().encode(id));
  return btoa(String.fromCharCode(...iv,...new Uint8Array(ciphertext)));
}

async function decodeFundFamily(key,reference,month){
  if(typeof reference!=='string'||!/^[A-Za-z0-9+/]{50}==$/.test(reference))return null;
  try{
    const bytes=Uint8Array.from(atob(reference),char=>char.charCodeAt(0));
    const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12),additionalData:new TextEncoder().encode(month)},
      key,bytes.slice(12));
    const id=new TextDecoder().decode(clear);
    return /^\d{9}$/.test(id)?id:null;
  }catch{return null;}
}

/* ===== واتساب إيصالات المساهمات: ترتيب أرقام الأسرة وتذكّر الرقم الصحيح ===== */
// لا توجد طريقة مجانية ومسموحة لمعرفة وجود حساب واتساب قبل فتح المحادثة، لذلك يتعلم النظام من نتيجة كل محاولة:
// الرقم الذي نجح يُجرَّب أولًا في المرة القادمة، والرقم الذي لم يُوجد عليه حساب لا يُعاد تجريبه.
async function kashfWhatsappSchema(env){
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS kashf_whatsapp(family_id TEXT PRIMARY KEY,confirmed TEXT NOT NULL DEFAULT '',
    failed TEXT NOT NULL DEFAULT '[]',updated_by TEXT NOT NULL DEFAULT '',updated_at INTEGER NOT NULL)`).run();
}
/** رقم جوال محلي من 9 خانات يبدأ بـ5، أو null. يقبل 059…، 59…، 970/972…، 00970… */
function kashfLocalMobile(value){
  let d=supportPhone(value);
  if(d.startsWith('00'))d=d.slice(2);
  if(/^(972|970)0?5\d{8}$/.test(d))d=d.slice(3);
  if(/^05\d{8}$/.test(d))d=d.slice(1);
  return /^5\d{8}$/.test(d)?d:null;
}
async function kashfWhatsappCandidates(env,familyId){
  const result=await env.DB.prepare(`SELECT data_json FROM sync_records WHERE deleted=0 AND record_id >= 'r-' AND record_id < 'r.' AND record_id LIKE 'r-%' AND data_json LIKE ? LIMIT 200`)
    .bind('%'+familyId+'%').all();
  const rows=[];
  for(const item of (result.results||[])){
    try{const r=JSON.parse(item.data_json||'{}');if(supportNorm(r['رقم هوية الأسرة'])===supportNorm(familyId))rows.push(r);}catch{}
  }
  const head=rows.find(r=>supportNorm(r['صلة القرابة'])===supportNorm('رب الأسرة'))||rows[0]||{};
  const pick=(field)=>kashfLocalMobile(head[field])||rows.map(r=>kashfLocalMobile(r[field])).find(Boolean)||null;
  const saved=await env.DB.prepare('SELECT whatsapp_number FROM family_whatsapp WHERE family_id=? LIMIT 1').bind(familyId).first().catch(()=>null);
  const list=[],seen=new Set();
  const add=(number,label)=>{if(!seen.has(number)){seen.add(number);list.push({number,label,prefix:'+'+number.slice(0,3)});}};
  const savedDigits=supportPhone(saved?.whatsapp_number||'').replace(/^00/,'');
  const savedLocal=kashfLocalMobile(savedDigits);
  if(savedLocal&&/^(972|970)/.test(savedDigits))add(savedDigits.slice(0,3)+savedLocal,'رقم واتساب سجّلته الأسرة');
  // أرقام جوال وأوريدو الفلسطينية (059/056) قد تكون مسجلة على واتساب بالمقدمة 972 أو 970، والأرقام الإسرائيلية على 972 فقط.
  const both=(local,label)=>{for(const code of (/^5[69]/.test(local)?['972','970']:['972']))add(code+local,label);};
  const main=pick('رقم الجوال'),alt=pick('رقم جوال بديل');
  if(main)both(main,'رقم رب الأسرة');
  if(alt&&alt!==main)both(alt,'الرقم البديل');
  return list;
}
async function kashfWhatsapp(env,familyId,body,actor){
  await kashfWhatsappSchema(env);
  const all=await kashfWhatsappCandidates(env,familyId);
  const row=await env.DB.prepare('SELECT confirmed,failed FROM kashf_whatsapp WHERE family_id=?').bind(familyId).first();
  let confirmed=row?.confirmed||'',failed=[];
  try{failed=JSON.parse(row?.failed||'[]');}catch{}
  if(body.action==='whatsappResult'){
    const number=String(body.number||''),result=body.result;
    if(result==='reset'){confirmed='';failed=[];}
    else{
      if(!all.some(c=>c.number===number)||!['ok','failed'].includes(result))return json({ok:false,error:'رقم غير صالح'},400);
      if(result==='ok'){confirmed=number;failed=failed.filter(n=>n!==number);}
      else{if(!failed.includes(number))failed.push(number);if(confirmed===number)confirmed='';}
    }
    await env.DB.prepare(`INSERT INTO kashf_whatsapp(family_id,confirmed,failed,updated_by,updated_at) VALUES(?,?,?,?,?)
      ON CONFLICT(family_id) DO UPDATE SET confirmed=excluded.confirmed,failed=excluded.failed,updated_by=excluded.updated_by,updated_at=excluded.updated_at`)
      .bind(familyId,confirmed,JSON.stringify(failed),actor,Date.now()).run();
  }
  const first=all.find(c=>c.number===confirmed);
  const candidates=[...(first?[{...first,confirmed:true}]:[]),...all.filter(c=>c.number!==confirmed&&!failed.includes(c.number))];
  return json({ok:true,candidates,noPhones:all.length===0,noWhatsapp:all.length>0&&candidates.length===0,failedCount:failed.length});
}

async function staffContributions(request,env){
  const origin=request.headers.get('Origin');
  if(origin&&origin!==env.STAFF_LOOKUP_ORIGIN)return json({ok:false,error:'المصدر غير مصرح'},403);
  const auth=await displaySession(request,env);
  if(!auth.ok)return json({ok:false,code:auth.code,error:auth.error},401);
  const admin=auth.role==='admin';
  const p=auth.permissions||{};
  const inside=admin||p.lookupInside===true,outside=admin||p.lookupOutside===true;
  const allowed=admin||(p.kashef===true&&p.lookupContributions===true&&(inside||outside));
  let body;try{body=await request.json()}catch{return json({ok:false,error:'طلب غير صالح'},400)}
  const action=body?.action;
  if(action==='access')return json({ok:true,allowed});
  if(!allowed)return json({ok:false,error:'لا تملك صلاحية تسجيل المساهمات'},403);
  if(!['list','record','family','receipts','void','whatsapp','whatsappResult'].includes(action))return json({ok:false,error:'طلب غير صالح'},400);

  const month=fundCurrentMonth();
  if(!fundMonth(month))return json({ok:false,error:'شهر المساهمات غير متاح'},409);
  if(action!=='list'&&body.month!==month)return json({ok:false,error:'تغيّر الشهر. حدّث الكشف قبل التسجيل'},409);
  const key=await fundFamilyKey(env,request);
  if(!key)return json({ok:false,error:'ربط كشف المساهمات غير مهيأ'},503);
  await fundSchema(env);
  const canReviewResidence=inside&&outside;
  if(action==='list'){
    const generation=await getMeta(env,'authoritative_generation');
    const rosterVersion=generation ? [month,generation,Number(inside),Number(outside)].join(':') : null;
    if(rosterVersion&&body.rosterVersion===rosterVersion)return json({ok:true,month,rosterVersion,unchanged:true});
    const [roster,payments]=await env.DB.batch([
      env.DB.prepare(`SELECT * FROM (${fundRosterSql(false,true)})
        WHERE (rates=1 AND ((residence='داخل المخيم' AND ?=1) OR (residence='خارج المخيم' AND ?=1)))
        OR (?=1 AND rates<>1)`).bind(Number(inside),Number(outside),Number(canReviewResidence)),
      env.DB.prepare(`SELECT family_id,SUM(amount_agorot) AS paid FROM camp_fund_payments
        WHERE month=? AND voided_at IS NULL GROUP BY family_id`).bind(month),
    ]);
    const paidByFamily=new Map((payments.results||[]).map(p=>[p.family_id,Number(p.paid)]));
    const families=await Promise.all((roster.results||[]).map(async f=>{
      const residence=f.rates===1?f.residence:null;
      const paid=paidByFamily.get(f.id)||0;
      const state=fundPaymentStatus(f.id?fundRateForResidence(residence):null,paid);
      return {
        key:f.id?await encodeFundFamily(key,f.id,month):null,
        name:f.name, maskedId:lookupMask(f.id), residence, missingId:!f.id,
        ...state, status:paid===0?'unpaid':state.status,
      };
    }));
    return json({ok:true,month,rosterVersion,families});
  }

  const {familyKey,amountAgorot,expectedAgorot,operationId}=body;
  const familyId=await decodeFundFamily(key,familyKey,month);
  if(!familyId)return json({ok:false,error:'مرجع الأسرة غير صالح. حدّث الكشف من جديد'},409);
  if(action==='record'&&(!/^([a-f0-9]{8}-)([a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(operationId)
    ||!Number.isSafeInteger(amountAgorot)||amountAgorot<1||!Number.isSafeInteger(expectedAgorot)||amountAgorot>expectedAgorot||expectedAgorot>300)){
    return json({ok:false,error:'تحقق من الأسرة ومبلغ الدفعة'},400);
  }
  await ensureFundFamilyIndex(env);
  const family=await env.DB.prepare(fundRosterSql(true)).bind(familyId).first();
  const residence=family?.rates===1?family.residence:null;
  if(!family||!(residence==='داخل المخيم'?inside:residence==='خارج المخيم'?outside:canReviewResidence)){
    return json({ok:false,error:'الأسرة غير متاحة ضمن صلاحياتك'},403);
  }
  const required=fundRateForResidence(residence);
  const actor='kashf:'+auth.accountId+':'+auth.username;
  if(action==='family')return json({ok:true,month,residence,...await fundPaidStatus(env,familyId,month,required)});
  if(action==='whatsapp'||action==='whatsappResult')return kashfWhatsapp(env,familyId,body,actor);
  if(action==='receipts'){
    const rows=await env.DB.prepare(`SELECT id,amount_agorot,created_at FROM camp_fund_payments
      WHERE family_id=? AND month=? AND voided_at IS NULL AND source_event_id LIKE 'kashf:%'
      AND (created_by=? OR ?=1) ORDER BY id DESC`).bind(familyId,month,actor,Number(admin)).all();
    return json({ok:true,receipts:rows.results||[]});
  }
  if(action==='void'){
    const id=Number(body.id),reason=String(body.reason||'').trim();
    if(!Number.isSafeInteger(id)||id<1||reason.length<5||reason.length>500)
      return json({ok:false,error:'اختر الدفعة واكتب سبب الإلغاء (٥ أحرف على الأقل)'},400);
    const result=await env.DB.prepare(`UPDATE camp_fund_payments SET voided_at=?,voided_by=?,void_reason=?
      WHERE id=? AND family_id=? AND month=? AND voided_at IS NULL AND source_event_id LIKE 'kashf:%'
      AND (created_by=? OR ?=1)`).bind(Date.now(),actor,reason,id,familyId,month,actor,Number(admin)).run();
    if(result.meta?.changes!==1)return json({ok:false,error:'الدفعة غير متاحة للإلغاء أو ملغاة مسبقاً'},409);
    await notifyFundChange(env,familyId);
    waReady();await waFundVoided(env,id);
    return json({ok:true,month,residence,...await fundPaidStatus(env,familyId,month,required)});
  }
  if(required===null)return json({ok:false,error:'مكان إقامة الأسرة بحاجة للمراجعة'},409);
  return fundRecordPayment(env,{
    familyId:family.id,familyName:family.name,month,required,actor,
    payment:amountAgorot,expected:expectedAgorot,note:'تحصيل من كاشف التوزيعات',eventId:'kashf:'+operationId
  });
}

// تجهيز جداول خدمة تحديث بيانات الأسر بصورة آمنة ومتكررة.
// CREATE TABLE/INDEX IF NOT EXISTS لا يحذف ولا يغيّر سجلات الأسر أو المزامنة.
function ensureFamilyUpdateSchema(env){return once("ensureFamilyUpdateSchema",()=>ensureFamilyUpdateSchemaRun(env))}
async function ensureFamilyUpdateSchemaRun(env) {
  if (!env?.DB) throw new Error("D1 binding DB is not configured");
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS family_update_codes (family_id TEXT PRIMARY KEY, code_salt TEXT NOT NULL, code_hash TEXT NOT NULL, created_by TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, used_at INTEGER, revoked_at INTEGER)`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS family_update_failures (family_id TEXT PRIMARY KEY, failed_count INTEGER NOT NULL DEFAULT 0, window_start INTEGER NOT NULL, blocked_until INTEGER NOT NULL DEFAULT 0)`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS family_update_sessions (token_hash TEXT PRIMARY KEY, family_id TEXT NOT NULL, expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_family_update_sessions_expiry ON family_update_sessions(expires_at)`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS family_update_requests (id TEXT PRIMARY KEY, family_id TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new', snapshot_json TEXT NOT NULL, payload_json TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, reviewed_by TEXT NOT NULL DEFAULT '', reviewed_name TEXT NOT NULL DEFAULT '', reviewed_at INTEGER, rejection_reason TEXT NOT NULL DEFAULT '')`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_family_update_requests_status ON family_update_requests(status,created_at DESC)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_family_update_requests_family ON family_update_requests(family_id,created_at DESC)`),
    env.DB.prepare(`CREATE UNIQUE INDEX IF NOT EXISTS idx_family_update_one_pending ON family_update_requests(family_id) WHERE status IN ('new','reviewing')`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS family_update_audit (id TEXT PRIMARY KEY, request_id TEXT NOT NULL, family_id TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL CHECK(action IN ('إنشاء طلب تحديث','بدء مراجعة الطلب','رفض الطلب','اعتماد الطلب')), summary TEXT NOT NULL, created_at INTEGER NOT NULL)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_family_update_audit_request ON family_update_audit(request_id,created_at)`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS family_update_code_audit (id TEXT PRIMARY KEY, family_id TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, summary TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_family_update_code_audit_created ON family_update_code_audit(created_at DESC)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_family_update_code_audit_family ON family_update_code_audit(family_id,created_at DESC)`)
  ]);
  if(!familyUpdateColumnsReady) {
    // أعمدة إضافية: الرمز مشفّراً (لإعادة إرساله) وعدد مرات الاستخدام خلال الصلاحية.
    for(const col of ['code_enc TEXT','use_count INTEGER NOT NULL DEFAULT 0','last_used_at INTEGER']) {
      try { await env.DB.prepare(`ALTER TABLE family_update_codes ADD COLUMN ${col}`).run(); }
      catch(e) { if(!/duplicate column/i.test(String(e?.message||e))) throw e; }
    }
    familyUpdateColumnsReady=true;
  }
}
let familyUpdateColumnsReady=false;

// تشفير رمز التحديث (AES-GCM) بمفتاح مشتق من سر الخادم، ليتمكن المسؤول من إعادة إرساله.
// بدون سر مضبوط في إعدادات Cloudflare يُنشأ مفتاح عشوائي مرة واحدة ويُحفظ في D1،
// حتى يبقى الرمز الصادر قابلاً للعرض في التطبيق. السر في الإعدادات يبقى الخيار الأقوى إن أُضيف.
async function familyUpdateStoredSecret(env){
  return once("familyUpdateStoredSecret",async()=>{
    await ensureSchema(env);
    const fresh=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
    await env.DB.prepare("INSERT OR IGNORE INTO sync_meta(key,value) VALUES('family_update_code_key',?)").bind(fresh).run();
    const row=await env.DB.prepare("SELECT value FROM sync_meta WHERE key='family_update_code_key'").first();
    return String(row?.value||'');
  });
}
async function familyUpdateCodeKey(env) {
  const secret=env.FAMILY_UPDATE_CODE_SECRET||env.STAFF_LOOKUP_SECRET||env.SYNC_API_KEY||await familyUpdateStoredSecret(env).catch(()=>'');
  if(!secret)return null;
  const raw=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('family-update-code:v1:'+secret));
  return crypto.subtle.importKey('raw',raw,{name:'AES-GCM'},false,['encrypt','decrypt']);
}
async function familyUpdateEncryptCode(env,code) {
  const key=await familyUpdateCodeKey(env);if(!key)return null;
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(String(code))));
  const all=new Uint8Array(iv.length+ct.length);all.set(iv);all.set(ct,iv.length);
  return btoa(String.fromCharCode(...all));
}
async function familyUpdateDecryptCode(env,enc,key) {
  if(!enc)return null;
  try {
    key=key||await familyUpdateCodeKey(env);if(!key)return null;
    const all=Uint8Array.from(atob(enc),c=>c.charCodeAt(0));
    const pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:all.slice(0,12)},key,all.slice(12));
    return new TextDecoder().decode(pt);
  } catch { return null; }
}

async function familyUpdateHash(value) {
  const bytes = new TextEncoder().encode(String(value));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2,'0')).join('');
}
async function familyUpdateCodeHash(salt, code) {
  const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(String(code)),
    {name:'PBKDF2'},false,['deriveBits']);
  const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',
    salt:new TextEncoder().encode(String(salt)),iterations:PBKDF2_ITERATIONS},material,256); // حد Cloudflare Workers: 100000
  return Array.from(new Uint8Array(bits),b=>b.toString(16).padStart(2,'0')).join('');
}
function familyUpdateDigits(value) {
  return String(value ?? '').replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/\D/g,'');
}
const FAMILY_UPDATE_ALLOWED_FIELDS = new Set([
  "اسم رب الأسرة","رقم هوية الأسرة","رقم هوية رب الأسرة","رقم الجوال","رقم جوال بديل",
  "العنوان","داخل/خارج المخيم","حالة اكتمال بيانات الأسرة","المحافظة الأصلية",
  "حالة المسكن الأصلي","نوع السكن الحالي","اسم الفرد","صلة القرابة","الجنس",
  "الحالة الاجتماعية","تاريخ الميلاد","العمر التقريبي","رقم هوية الفرد",
  "مرض مزمن؟","نوع المرض","إصابة؟","إصابة?","سبب الإصابة","تفاصيل الإصابة",
  "إعاقة؟","نوع الإعاقة","يتيم/منفصل عن ذويه؟","حامل؟","مرضعة؟",
  "ملاحظات الفرد","ملاحظات الأسرة"
]);
function familyUpdateCleanData(original, incoming, familyId, addition=false) {
  if(!incoming || typeof incoming!=='object' || Array.isArray(incoming))return null;
  const out=addition?{}:{...original};
  for(const [key,value] of Object.entries(incoming)) {
    if(!FAMILY_UPDATE_ALLOWED_FIELDS.has(key) &&
      !/مرض|إصابة|اصابة|إعاقة|اعاقة|معاق|حامل|حمل|مرضعة|رضاعة|يرضع|صحي|health|injur|disab|pregnan|breastfeed/i.test(key)) return null;
    if(key==='رقم هوية الأسرة' || key==='رقم هوية رب الأسرة')continue;
    // مكان الإقامة تحدده الإدارة فقط؛ أي قيمة ترسلها الأسرة تُتجاهل ويبقى المسجّل.
    if(key==='داخل/خارج المخيم')continue;
    // العنوان كذلك تحدده الإدارة فقط ولا يُعدَّل من نموذج تحديث الأسرة.
    if(key==='العنوان')continue;
    if(value!==null && typeof value==='object')return null;
    if(typeof value==='string' && value.length>1000)return null;
    out[key]=value;
    const latin=key.replace('؟','?');
    if(latin!==key && latin in out)out[latin]=value;
  }
  out['رقم هوية الأسرة']=familyId;
  if(!addition && original?.['رقم هوية رب الأسرة']!==undefined)
    out['رقم هوية رب الأسرة']=original['رقم هوية رب الأسرة'];
  return out;
}
async function familyUpdateRows(env, familyId) {
  // بحث مباشر برقم هوية الأسرة باستخدام الفهرس الجزئي المشترك مع خدمات المخيم.
  // يمنع مسح sync_records بالكامل عند إصدار كل رمز، ويقلل استهلاك حصة D1.
  await ensureFundFamilyIndex(env);
  const result=await env.DB.prepare(`SELECT record_id,data_json,version,updated_at,deleted
    FROM sync_records
    WHERE deleted=0 AND record_id LIKE 'r-%' AND json_valid(data_json)
      AND TRIM(CAST(json_extract(data_json, '$."رقم هوية الأسرة"') AS TEXT))=?
    ORDER BY record_id LIMIT 1000`).bind(String(familyId)).all();
  const rows=[];
  for(const row of result.results||[]) {
    try {
      const data=JSON.parse(row.data_json||'{}');
      // تحقق إضافي بعد التطبيع، ولا نسمح بمطابقة رقم هوية مختلف.
      if(supportNorm(data['رقم هوية الأسرة'])===supportNorm(familyId))
        rows.push({recordId:String(row.record_id),version:Number(row.version),updatedAt:Number(row.updated_at),data});
    } catch {}
  }
  rows.sort((a,b)=>{
    const ah=supportNorm(a.data?.['صلة القرابة'])===supportNorm('رب الأسرة');
    const bh=supportNorm(b.data?.['صلة القرابة'])===supportNorm('رب الأسرة');
    return ah===bh ? a.recordId.localeCompare(b.recordId) : (ah?-1:1);
  });
  return rows;
}
async function familyUpdateSession(env, request) {
  const token=cleanString(request.headers.get('X-Family-Update-Session')||'',200);
  if(!token)return null;
  const tokenHash=await familyUpdateHash(token);
  const row=await env.DB.prepare('SELECT family_id,expires_at FROM family_update_sessions WHERE token_hash=? LIMIT 1').bind(tokenHash).first();
  if(!row || Number(row.expires_at)<now()) {
    if(row) await env.DB.prepare('DELETE FROM family_update_sessions WHERE token_hash=?').bind(tokenHash).run();
    return null;
  }
  return {familyId:String(row.family_id),expiresAt:Number(row.expires_at)};
}
async function familyUpdateVerify(request,env) {
  await ensureFamilyUpdateSchema(env);
  let body;try{body=await request.json()}catch{return json({ok:false,error:'البيانات غير صالحة'},400)}
  const familyId=familyUpdateDigits(body.familyId),code=familyUpdateDigits(body.code);
  if(familyId.length<5||code.length!==6)return json({ok:false,error:'أدخل رقم الهوية والرمز المكوّن من 6 أرقام.'},400);
  const t=now();
  const fail=await env.DB.prepare('SELECT failed_count,window_start,blocked_until FROM family_update_failures WHERE family_id=?').bind(familyId).first();
  if(fail && Number(fail.blocked_until)>t)return json({ok:false,error:'تجاوزت محاولات التحقق. حاول بعد ساعة أو اطلب من الإدارة إصدار رمز جديد.'},429);
  const row=await env.DB.prepare(`SELECT code_salt,code_hash,expires_at,used_at,revoked_at FROM family_update_codes WHERE family_id=? LIMIT 1`).bind(familyId).first();
  let valid=false;
  // الرمز صالح للاستخدام المتكرر طوال مدة صلاحيته ما لم يُلغَ.
  if(row && !row.revoked_at && Number(row.expires_at)>t) {
    valid=(await familyUpdateCodeHash(row.code_salt,code))===row.code_hash;
  }
  if(!valid) {
    const stale=!fail || t-Number(fail.window_start)>60*60*1000 || (Number(fail.blocked_until)>0 && Number(fail.blocked_until)<=t);
    const count=stale ? 1 : Number(fail.failed_count)+1;
    const start=stale ? t : Number(fail.window_start);
    const blocked=count>=5?t+60*60*1000:0;
    await env.DB.prepare(`INSERT INTO family_update_failures(family_id,failed_count,window_start,blocked_until) VALUES(?,?,?,?)
      ON CONFLICT(family_id) DO UPDATE SET failed_count=excluded.failed_count,window_start=excluded.window_start,blocked_until=excluded.blocked_until`)
      .bind(familyId,count,start,blocked).run();
    return json({ok:false,error:'تعذر التحقق من البيانات. راجع رقم الهوية والرمز.'},401);
  }
  const rows=await familyUpdateRows(env,familyId);
  if(!rows.length)return json({ok:false,error:'تعذر العثور على سجل الأسرة.'},404);
  const token=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
  const tokenHash=await familyUpdateHash(token), expires=Math.min(t+2*60*60*1000,Number(row.expires_at));
  let claim;
  try {
    // التحقق من نفس hash يمنع قبول رمز استُبدل أو أُلغي بالتزامن مع التحقق.
    claim=await env.DB.batch([
      env.DB.prepare(`UPDATE family_update_codes SET used_at=COALESCE(used_at,?),last_used_at=?,use_count=COALESCE(use_count,0)+1
        WHERE family_id=? AND code_hash=? AND revoked_at IS NULL AND expires_at>?`).bind(t,t,familyId,row.code_hash,t),
      env.DB.prepare(`INSERT INTO family_update_sessions(token_hash,family_id,expires_at,created_at)
        SELECT ?,?,?,? WHERE EXISTS (SELECT 1 FROM family_update_codes WHERE family_id=? AND code_hash=? AND last_used_at=? AND revoked_at IS NULL)`)
        .bind(tokenHash,familyId,expires,t,familyId,row.code_hash,t)
    ]);
  } catch {
    return json({ok:false,error:'تعذر إنشاء جلسة التحقق. حاول مرة أخرى.'},500);
  }
  if(!claim?.[0]?.meta?.changes || !claim?.[1]?.meta?.changes)
    return json({ok:false,error:'انتهت صلاحية الرمز أو تم إلغاؤه. اطلب رمزًا جديدًا من الإدارة.'},409);
  await env.DB.prepare('DELETE FROM family_update_failures WHERE family_id=?').bind(familyId).run();
  return json({ok:true,sessionToken:token,expiresAt:expires});
}
async function familyUpdateData(request,env) {
  await ensureFamilyUpdateSchema(env);
  const session=await familyUpdateSession(env,request);
  if(!session)return json({ok:false,error:'انتهت جلسة التحقق. أدخل رقم الهوية ورمز التحديث مجددًا.'},401);
  const rows=await familyUpdateRows(env,session.familyId);
  if(!rows.length)return json({ok:false,error:'تعذر العثور على بيانات الأسرة.'},404);
  const pending=await env.DB.prepare(`SELECT id,status,created_at FROM family_update_requests WHERE family_id=? AND status IN ('new','reviewing') ORDER BY created_at DESC LIMIT 1`).bind(session.familyId).first();
  // «داخل/خارج المخيم» شأن إداري: لا يُرسل إلى الأسرة في نموذج التحديث.
  return json({ok:true,records:rows.map(r=>{const data=supportPublicRecord(r.data);delete data['داخل/خارج المخيم'];return {...r,data}}),pendingRequest:pending?{id:pending.id,status:pending.status,createdAt:Number(pending.created_at)}:null});
}
async function familyUpdateSubmit(request,env) {
  await ensureFamilyUpdateSchema(env);
  const session=await familyUpdateSession(env,request);
  if(!session)return json({ok:false,error:'انتهت جلسة التحقق. أعد التحقق من هويتك.'},401);
  let body;try{body=await request.json()}catch{return json({ok:false,error:'البيانات غير صالحة'},400)}
  const updates=Array.isArray(body.updates)?body.updates:[], additions=Array.isArray(body.additions)?body.additions:[], deletions=Array.isArray(body.deletions)?body.deletions:[];
  if(updates.length>100||additions.length>30||deletions.length>100)return json({ok:false,error:'عدد التغييرات يتجاوز الحد المسموح.'},413);
  if(!updates.length&&!additions.length&&!deletions.length)return json({ok:false,error:'لم يتم إجراء أي تعديلات.'},400);
  const pending=await env.DB.prepare(`SELECT id FROM family_update_requests WHERE family_id=? AND status IN ('new','reviewing') LIMIT 1`).bind(session.familyId).first();
  if(pending)return json({ok:false,error:'لديك طلب تحديث قيد المراجعة بالفعل.',requestId:pending.id},409);
  const current=await familyUpdateRows(env,session.familyId), byId=new Map(current.map(r=>[r.recordId,r]));
  const seen=new Set(), cleanUpdates=[];
  for(const item of updates) {
    const id=cleanString(item?.recordId,200), old=byId.get(id), data=item?.data;
    if(!old||seen.has(id)||!data||typeof data!=='object'||Array.isArray(data))return json({ok:false,error:'أحد السجلات المطلوب تعديلها غير صالح.'},400);
    if(supportNorm(data['رقم هوية الأسرة'])!==supportNorm(session.familyId))return json({ok:false,error:'لا يمكن تغيير رقم هوية الأسرة المرتبط بالسجل.'},400);
    const cleaned=familyUpdateCleanData(old.data,data,session.familyId,false);
    if(!cleaned)return json({ok:false,error:'يتضمن التعديل حقولاً غير مسموح بتغييرها أو قيماً غير صالحة.'},400);
    seen.add(id);cleanUpdates.push({recordId:id,data:cleaned});
  }
  const cleanDeletes=[];
  for(const id0 of deletions) {
    const id=cleanString(id0,200), old=byId.get(id);
    if(!old||seen.has(id))return json({ok:false,error:'أحد الأفراد المطلوب حذفهم غير صالح.'},400);
    const headRecords=current.filter(r=>supportNorm(r.data?.['صلة القرابة'])===supportNorm('رب الأسرة'));
    const isHead=supportNorm(old.data?.['صلة القرابة'])===supportNorm('رب الأسرة') ||
      (!headRecords.length && id===current[0]?.recordId);
    if(isHead)return json({ok:false,error:'لا يمكن تقديم طلب حذف سجل رب الأسرة.'},400);
    seen.add(id);cleanDeletes.push(id);
  }
  const cleanAdds=[];
  for(const item of additions) {
    if(!item||typeof item!=='object'||Array.isArray(item))return json({ok:false,error:'بيانات الفرد الجديد غير صالحة.'},400);
    const data=familyUpdateCleanData({},item,session.familyId,true);
    if(!data)return json({ok:false,error:'بيانات الفرد الجديد تحتوي حقولاً غير مسموح بها أو قيماً غير صالحة.'},400);
    if(!String(data['اسم الفرد']||'').trim())return json({ok:false,error:'اسم الفرد الجديد مطلوب.'},400);
    // الفرد الجديد يأخذ مكان إقامة أسرته كما سجّلته الإدارة.
    const headData=(current.find(r=>supportNorm(r.data?.['صلة القرابة'])===supportNorm('رب الأسرة'))||current[0])?.data||{};
    if(headData['داخل/خارج المخيم'])data['داخل/خارج المخيم']=headData['داخل/خارج المخيم'];
    if(headData['العنوان'])data['العنوان']=headData['العنوان'];
    cleanAdds.push(data);
  }
  const snapshot={records:current.map(r=>({recordId:r.recordId,version:r.version,updatedAt:r.updatedAt,data:r.data}))};
  const payload={updates:cleanUpdates,additions:cleanAdds,deletions:cleanDeletes};
  const id=crypto.randomUUID(),t=now();
  try {
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO family_update_requests(id,family_id,status,snapshot_json,payload_json,created_at,updated_at)
        VALUES(?,?,'new',?,?,?,?)`).bind(id,session.familyId,JSON.stringify(snapshot),JSON.stringify(payload),t,t),
      env.DB.prepare(`INSERT INTO family_update_audit(id,request_id,family_id,actor,action,summary,created_at)
        VALUES(?,?,?,?,?,?,?)`).bind(crypto.randomUUID(),id,session.familyId,'رب الأسرة','إنشاء طلب تحديث',
          `تعديلات: ${cleanUpdates.length}، إضافات: ${cleanAdds.length}، طلبات حذف: ${cleanDeletes.length}`,t)
    ]);
  } catch(e) {
    const detail=String(e?.message||e);
    return json({ok:false,error:/unique|constraint/i.test(detail)?'يوجد طلب تحديث آخر قيد المراجعة بالفعل.':'تعذر حفظ الطلب وسجل التدقيق. لم يتم إنشاء الطلب.',code:'PENDING_REQUEST_EXISTS'},409);
  }
  return json({ok:true,requestId:id,status:'new',message:'تم إرسال طلب التحديث إلى الإدارة بنجاح.'});
}
async function familyUpdateAdmin(request,env) {
  const auth=await requirePrimaryDevice(request,env);
  if(!auth.ok)return json({ok:false,error:auth.error,code:auth.code||'AUTH'},auth.code==='READ_ONLY'?403:401);
  await ensureFamilyUpdateSchema(env);
  const url=new URL(request.url);
  if(request.method==='POST' && url.searchParams.get('action')==='issue-code') {
    let b;try{b=await request.json()}catch{return json({ok:false,error:'بيانات غير صالحة'},400)}
    const familyId=familyUpdateDigits(b.familyId), hours=Math.min(168,Math.max(1,Number(b.expiryHours)||24));
    if(familyId.length<5)return json({ok:false,error:'رقم هوية الأسرة غير صالح.'},400);
    const rows=await familyUpdateRows(env,familyId);
    if(!rows.length)return json({ok:false,error:'لم يتم العثور على أسرة بهذا الرقم في السجل.'},404);
    const code=String(crypto.getRandomValues(new Uint32Array(1))[0]%1000000).padStart(6,'0');
    const salt=Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
    const hash=await familyUpdateCodeHash(salt,code),t=now(),enc=await familyUpdateEncryptCode(env,code);
    const saved=await env.DB.prepare(`INSERT INTO family_update_codes(family_id,code_salt,code_hash,created_by,created_at,expires_at,used_at,revoked_at,code_enc,use_count,last_used_at)
      VALUES(?,?,?,?,?,?,NULL,NULL,?,0,NULL) ON CONFLICT(family_id) DO UPDATE SET code_salt=excluded.code_salt,code_hash=excluded.code_hash,
      created_by=excluded.created_by,created_at=excluded.created_at,expires_at=excluded.expires_at,used_at=NULL,revoked_at=NULL,
      code_enc=excluded.code_enc,use_count=0,last_used_at=NULL`)
      .bind(familyId,salt,hash,auth.username||'admin',t,t+hours*60*60*1000,enc).run();
    if(saved?.success===false || saved?.meta?.changes===0)
      throw new Error('لم تؤكد قاعدة البيانات حفظ رمز تحديث الأسرة');
    // حذف محاولات الفشل والتدقيق نشاطان مساعدان؛ فشلهما لا يحوّل إصداراً محفوظاً
    // إلى رسالة فشل مضللة بعد إنشاء الرمز فعلياً.
    await env.DB.prepare('DELETE FROM family_update_failures WHERE family_id=?').bind(familyId).run().catch(()=>null);
    // رمز مُصدر من «طلب تحديث بيانات» يُسجَّل مع السبب المكتوب في الرسالة النصية.
    const reason=cleanString(b.reason,200).trim();
    await env.DB.prepare(`INSERT INTO family_update_code_audit(id,family_id,actor,action,summary,created_at) VALUES(?,?,?,?,?,?)`)
      .bind(crypto.randomUUID(),familyId,auth.username||'admin',reason?'طلب تحديث':'إصدار رمز',reason||`انتهاء الصلاحية: ${new Date(t+hours*60*60*1000).toISOString()}`,t).run().catch(()=>null);
    await logDisplayActivity(env,auth.accountId||null,auth.username||'admin','إصدار رمز تحديث أسرة','إصدار رمز تحديث لأسرة',auth.deviceId||'');
    return json({ok:true,familyId,code,expiresAt:t+hours*60*60*1000,message:'شارك الرمز مع رب الأسرة؛ يمكن استخدامه طوال مدة الصلاحية ويمكنك عرضه لاحقاً من قائمة الرموز.'});
  }
  if(request.method==='POST' && url.searchParams.get('action')==='revoke-code') {
    let b;try{b=await request.json()}catch{return json({ok:false,error:'بيانات غير صالحة'},400)}
    const familyId=familyUpdateDigits(b.familyId);if(familyId.length<5)return json({ok:false,error:'رقم هوية الأسرة غير صالح.'},400);
    const t=now(),actor=auth.username||auth.fullName||'admin';
    const result=await env.DB.prepare(`UPDATE family_update_codes SET revoked_at=?,code_enc=NULL WHERE family_id=? AND revoked_at IS NULL AND expires_at>?`).bind(t,familyId,t).run();
    if(!result?.meta?.changes)return json({ok:false,error:'لا يوجد رمز فعال قابل للإلغاء لهذه الأسرة.'},409);
    await env.DB.prepare(`INSERT INTO family_update_code_audit(id,family_id,actor,action,summary,created_at) VALUES(?,?,?,?,?,?)`).bind(crypto.randomUUID(),familyId,actor,'إلغاء رمز','تم إلغاء الرمز يدويًا',t).run();
    await logDisplayActivity(env,auth.accountId||null,actor,'إلغاء رمز تحديث أسرة',familyId,auth.deviceId||'');
    return json({ok:true});
  }
  if(request.method==='GET' && url.searchParams.get('action')==='family-requests') {
    const familyId=familyUpdateDigits(url.searchParams.get('familyId'));
    if(familyId.length<5)return json({ok:false,error:'رقم هوية الأسرة غير صالح.'},400);
    const [list,code]=await Promise.all([
      env.DB.prepare(`SELECT actor,summary,created_at FROM family_update_code_audit WHERE family_id=? AND action='طلب تحديث' ORDER BY created_at DESC LIMIT 10`).bind(familyId).all(),
      env.DB.prepare(`SELECT created_at,expires_at,revoked_at,use_count,last_used_at FROM family_update_codes WHERE family_id=?`).bind(familyId).first()
    ]);
    const t=now();
    return json({ok:true,requests:(list.results||[]).map(r=>({reason:r.summary,actor:r.actor,createdAt:Number(r.created_at)})),
      code:code?{createdAt:Number(code.created_at),expiresAt:Number(code.expires_at),useCount:Number(code.use_count||0),
        lastUsedAt:code.last_used_at?Number(code.last_used_at):null,status:code.revoked_at?'revoked':Number(code.expires_at)<=t?'expired':'active'}:null});
  }
  if(request.method==='GET' && url.searchParams.get('action')==='codes') {
    const rows=await env.DB.prepare(`SELECT family_id,created_by,created_at,expires_at,used_at,revoked_at,code_enc,use_count,last_used_at FROM family_update_codes ORDER BY created_at DESC LIMIT 500`).all();
    const t=now(),key=await familyUpdateCodeKey(env);
    const codes=await Promise.all((rows.results||[]).map(async r=>{
      const status=r.revoked_at?'revoked':Number(r.expires_at)<=t?'expired':'active';
      // نعرض الرمز للرموز السارية فقط، لإعادة إرساله لرب الأسرة عند نسيانه.
      const code=status==='active'?await familyUpdateDecryptCode(env,r.code_enc,key):null;
      return {familyId:r.family_id,createdBy:r.created_by,createdAt:Number(r.created_at),expiresAt:Number(r.expires_at),
        usedAt:r.used_at?Number(r.used_at):null,lastUsedAt:r.last_used_at?Number(r.last_used_at):null,useCount:Number(r.use_count||0),
        revokedAt:r.revoked_at?Number(r.revoked_at):null,status,code,codeAvailable:status==='active'&&!!code};
    }));
    return json({ok:true,codes});
  }
  if(request.method==='GET' && url.searchParams.get('action')==='applied') {
    const id=cleanString(url.searchParams.get('id'),80);
    const prefix='family-update:'+(id?id+':':'');
    const end=prefix.slice(0,-1)+';';
    const rows=await env.DB.prepare(`SELECT record_id,data_json,version,deleted FROM sync_records
      WHERE record_id IN (SELECT record_id FROM sync_changes WHERE op_id>=? AND op_id<?)`).bind(prefix,end).all();
    const records=[];
    for(const r of rows.results||[]) {
      try{records.push({recordId:String(r.record_id),version:Number(r.version),deleted:Number(r.deleted)===1,data:JSON.parse(r.data_json||'{}')})}catch{}
    }
    return json({ok:true,records});
  }
  if(request.method==='GET' && url.searchParams.get('action')==='audit') {
    const [codes,requests]=await Promise.all([
      env.DB.prepare(`SELECT family_id,actor,action,summary,created_at FROM family_update_code_audit ORDER BY created_at DESC LIMIT 300`).all(),
      env.DB.prepare(`SELECT family_id,actor,action,summary,created_at FROM family_update_audit ORDER BY created_at DESC LIMIT 300`).all()
    ]);
    const items=[...(codes.results||[]),...(requests.results||[])].map(r=>({familyId:r.family_id,actor:r.actor,action:r.action,summary:r.summary,createdAt:Number(r.created_at)})).sort((a,b)=>b.createdAt-a.createdAt).slice(0,500);
    return json({ok:true,items});
  }
  if(request.method==='GET') {
    const id=cleanString(url.searchParams.get('id'),80),status=cleanString(url.searchParams.get('status')||'all',20);
    if(id) {
      const r=await env.DB.prepare('SELECT * FROM family_update_requests WHERE id=?').bind(id).first();
      if(!r)return json({ok:false,error:'الطلب غير موجود.'},404);
      return json({ok:true,request:{id:r.id,familyId:r.family_id,status:r.status,snapshot:JSON.parse(r.snapshot_json),payload:JSON.parse(r.payload_json),createdAt:Number(r.created_at),updatedAt:Number(r.updated_at),reviewedBy:r.reviewed_name,reviewedAt:r.reviewed_at?Number(r.reviewed_at):null,rejectionReason:r.rejection_reason}});
    }
    const rows=await env.DB.prepare(`SELECT id,family_id,status,created_at,updated_at,reviewed_name,reviewed_at,rejection_reason,payload_json,snapshot_json
      FROM family_update_requests WHERE (?='all' OR status=?) ORDER BY created_at DESC LIMIT 500`).bind(status,status).all();
    return json({ok:true,requests:(rows.results||[]).map(r=>{let p={},s={};try{p=JSON.parse(r.payload_json)}catch{};try{s=JSON.parse(r.snapshot_json)}catch{};const head=(s.records||[]).find(x=>supportNorm(x.data?.['صلة القرابة'])===supportNorm('رب الأسرة'))||(s.records||[])[0];return {id:r.id,familyId:r.family_id,familyName:String(head?.data?.['اسم رب الأسرة']||head?.data?.['اسم الفرد']||''),status:r.status,createdAt:Number(r.created_at),updatedAt:Number(r.updated_at),reviewedBy:r.reviewed_name,reviewedAt:r.reviewed_at?Number(r.reviewed_at):null,rejectionReason:r.rejection_reason,updates:p.updates?.length||0,additions:p.additions?.length||0,deletions:p.deletions?.length||0}})});
  }
  if(request.method==='POST') {
    let b;try{b=await request.json()}catch{return json({ok:false,error:'بيانات غير صالحة'},400)}
    const id=cleanString(url.searchParams.get('id')||b.id,80),decision=cleanString(b.decision,20);
    const row=await env.DB.prepare('SELECT * FROM family_update_requests WHERE id=?').bind(id).first();
    if(!row)return json({ok:false,error:'الطلب غير موجود.'},404);
    if(!['new','reviewing'].includes(row.status))return json({ok:false,error:'تمت معالجة هذا الطلب مسبقًا.'},409);
    const t=now(),actor=auth.username||auth.fullName||'admin';
    if(decision==='reviewing') {
      const result=await env.DB.batch([
        env.DB.prepare(`UPDATE family_update_requests SET status='reviewing',updated_at=?,reviewed_by=?,reviewed_name=?,reviewed_at=NULL WHERE id=? AND status='new'`).bind(t,actor,auth.fullName||actor,id),
        env.DB.prepare(`INSERT INTO family_update_audit(id,request_id,family_id,actor,action,summary,created_at)
          SELECT ?,?,?,?,?,?,? WHERE changes()=1`)
          .bind(crypto.randomUUID(),id,row.family_id,actor,'بدء مراجعة الطلب','تم تحويل الطلب إلى قيد المراجعة',t)
      ]);
      if(!result?.[0]?.meta?.changes||!result?.[1]?.meta?.changes)return json({ok:false,error:'تعذر تغيير حالة الطلب؛ ربما تمت معالجته.'},409);
      await logDisplayActivity(env,auth.accountId||null,actor,'بدء مراجعة طلب تحديث أسرة',`الطلب ${id}`,auth.deviceId||'');
      return json({ok:true,status:'reviewing'});
    }
    if(decision==='reject') {
      const reason=cleanString(b.reason,1000);
      if(reason.length<3)return json({ok:false,error:'سبب الرفض مطلوب.'},400);
      const result=await env.DB.batch([
        env.DB.prepare(`UPDATE family_update_requests SET status='rejected',updated_at=?,reviewed_by=?,reviewed_name=?,reviewed_at=?,rejection_reason=?
          WHERE id=? AND status IN ('new','reviewing')`).bind(t,actor,auth.fullName||actor,t,reason,id),
        env.DB.prepare(`INSERT INTO family_update_audit(id,request_id,family_id,actor,action,summary,created_at)
          SELECT ?,?,?,?,?,?,? WHERE changes()=1`)
          .bind(crypto.randomUUID(),id,row.family_id,actor,'رفض الطلب',reason,t)
      ]);
      if(!result?.[0]?.meta?.changes||!result?.[1]?.meta?.changes)return json({ok:false,error:'تمت معالجة الطلب من مسؤول آخر.'},409);
      await logDisplayActivity(env,auth.accountId||null,actor,'رفض طلب تحديث أسرة',`الطلب ${id} · ${reason}`,auth.deviceId||'');
      return json({ok:true,status:'rejected'});
    }
    if(decision!=='approve')return json({ok:false,error:'الإجراء غير صحيح.'},400);
    let snapshot,payload;try{snapshot=JSON.parse(row.snapshot_json);payload=JSON.parse(row.payload_json)}catch{return json({ok:false,error:'بيانات الطلب تالفة.'},500)}
    const current=await familyUpdateRows(env,row.family_id), currentMap=new Map(current.map(x=>[x.recordId,x]));
    /* فحص على مستوى الخانة: التعارض فقط إذا تغيّرت بعد تقديم الطلب نفسُ الخانات اللي الأسرة طالبة تعدّلها.
       الخانات المحسوبة تلقائياً (حالة الاكتمال) وأي خانة ثانية تغيّرت لا توقف الاعتماد، وتبقى قيمتها الحالية محفوظة. */
    const FU_DERIVED=new Set(['#','حالة اكتمال بيانات الأسرة','__syncId','__syncVersion']);
    const fuVal=v=>v===undefined||v===null?'':(typeof v==='object'?JSON.stringify(v):String(v).trim());
    const snapMap=new Map((snapshot.records||[]).map(x=>[x.recordId,x]));
    const conflictFields=[];
    const mergedUpdates=new Map();
    for(const item of payload.updates||[]) {
      const cur=currentMap.get(item.recordId), old=snapMap.get(item.recordId);
      if(!cur||!old)return json({ok:false,error:'تعارض في البيانات: أحد سجلات الأسرة المطلوب تعديلها لم يعد موجوداً. لم يتم تطبيق أي تغيير؛ يلزم مراجعة الطلب.',code:'VERSION_CONFLICT'},409);
      const want=item.data||{}, base=old.data||{}, now0=cur.data||{};
      const merged={...now0};
      for(const k of new Set([...Object.keys(want),...Object.keys(base)])) {
        if(FU_DERIVED.has(k))continue;
        const w=fuVal(want[k]), b=fuVal(base[k]), c=fuVal(now0[k]);
        if(w===b)continue;                    // الأسرة ما غيّرت هاي الخانة: تبقى القيمة الحالية
        if(c!==b&&c!==w){conflictFields.push(k);continue}  // حدا غيّر نفس الخانة لقيمة ثانية
        if(k in want)merged[k]=want[k]; else delete merged[k];
      }
      mergedUpdates.set(item.recordId,merged);
    }
    for(const id0 of payload.deletions||[]) {
      const cur=currentMap.get(id0), old=snapMap.get(id0);
      if(!cur||!old)continue;
      for(const k of new Set([...Object.keys(cur.data||{}),...Object.keys(old.data||{})])) {
        if(FU_DERIVED.has(k))continue;
        if(fuVal(cur.data?.[k])!==fuVal(old.data?.[k])){conflictFields.push(k);break}
      }
    }
    if(conflictFields.length)return json({ok:false,error:'تعارض في البيانات: تم تعديل نفس الخانات المطلوبة ('+[...new Set(conflictFields)].slice(0,6).join('، ')+') بعد تقديم الطلب. لم يتم تطبيق أي تغيير؛ يلزم مراجعة الطلب.',code:'VERSION_CONFLICT'},409);
    const idChanges=[...(payload.updates||[]).map(x=>({recordId:x.recordId,data:mergedUpdates.get(x.recordId)||x.data})),
      ...(payload.deletions||[]).map(recordId=>({recordId,deleted:true})),...(payload.additions||[]).map((data,i)=>({recordId:'new:'+i,data}))];
    const identities=await identityGuard(env,idChanges);
    for(const c of idChanges){if(c.deleted)continue;const clash=identities.check(c.recordId,c.data);
      if(clash)return json({ok:false,error:'لم يتم تطبيق أي تغيير. '+clash.message,code:clash.code},409);
      identities.accept(c.recordId,c.data);}
    const statements=[],device='family-update:'+String(auth.username||'admin'),opIds=[];
    const addExistingChange=(recordId,operation,data,currentRow)=>{
      const version=currentRow.version+1,updatedAt=t,opId='family-update:'+id+':'+recordId;
      const jsonData=data?JSON.stringify(data):null;opIds.push(opId);
      statements.push(env.DB.prepare(`UPDATE sync_records SET data_json=?,updated_at=?,version=?,deleted=?,updated_by=?
        WHERE record_id=? AND version=? AND deleted=0`)
        .bind(jsonData??JSON.stringify(currentRow.data),updatedAt,version,operation==='delete'?1:0,device,recordId,currentRow.version));
      statements.push(env.DB.prepare(`INSERT INTO sync_changes(op_id,record_id,operation,data_json,updated_at,version,device_id,created_at)
        SELECT ?,?,?,?,?,?,?,? WHERE EXISTS (
          SELECT 1 FROM sync_records WHERE record_id=? AND version=? AND updated_at=? AND deleted=?
        )`).bind(opId,recordId,operation,jsonData,updatedAt,version,device,t,recordId,version,updatedAt,operation==='delete'?1:0));
    };
    for(const item of payload.updates||[]) {
      const cur=currentMap.get(item.recordId);
      const mergedData=mergedUpdates.get(item.recordId)||item.data;
      if(!cur||supportNorm(mergedData?.['رقم هوية الأسرة'])!==supportNorm(row.family_id))return json({ok:false,error:'تعذر التحقق من سجل ضمن الطلب.'},409);
      addExistingChange(item.recordId,'upsert',mergedData,cur);
    }
    for(const id0 of payload.deletions||[]) {
      const cur=currentMap.get(id0);if(!cur)return json({ok:false,error:'تعذر العثور على فرد مطلوب حذفه.'},409);
      addExistingChange(id0,'delete',null,cur);
    }
    for(const data of payload.additions||[]) {
      if(supportNorm(data?.['رقم هوية الأسرة'])!==supportNorm(row.family_id))return json({ok:false,error:'بيانات فرد جديد لا تتبع الأسرة.'},409);
      const newId='r-'+crypto.randomUUID(),opId='family-update:'+id+':'+newId,jsonData=JSON.stringify(data);opIds.push(opId);
      statements.push(env.DB.prepare(`INSERT INTO sync_records(record_id,data_json,updated_at,version,deleted,updated_by,created_at)
        VALUES(?,?,?,1,0,?,?)`).bind(newId,jsonData,t,device,t));
      statements.push(env.DB.prepare(`INSERT INTO sync_changes(op_id,record_id,operation,data_json,updated_at,version,device_id,created_at)
        VALUES(?,?, 'upsert', ?, ?, 1, ?, ?)`).bind(opId,newId,jsonData,t,device,t));
    }
    statements.push(env.DB.prepare(`UPDATE family_update_requests SET status='approved',updated_at=?,reviewed_by=?,reviewed_name=?,reviewed_at=?
      WHERE id=? AND status IN ('new','reviewing')`).bind(t,actor,auth.fullName||actor,t,id));
    const expectedOps=opIds.length, placeholders=opIds.map(()=>'?').join(',');
    statements.push(env.DB.prepare(`INSERT INTO family_update_audit(id,request_id,family_id,actor,action,summary,created_at)
      VALUES(?,?,?,?,CASE WHEN changes()=1 AND (SELECT COUNT(*) FROM sync_changes WHERE op_id IN (${placeholders}))=? THEN 'اعتماد الطلب' ELSE 'ABORT' END,?,?)`)
      .bind(crypto.randomUUID(),id,row.family_id,actor,...opIds,expectedOps,
        `تعديلات: ${(payload.updates||[]).length}، إضافات: ${(payload.additions||[]).length}، حذف: ${(payload.deletions||[]).length}`,t));
    try { await env.DB.batch(statements); }
    catch(e) {
      const detail=String(e?.message||e);
      const conflict=/constraint failed|not null constraint|unique constraint/i.test(detail);
      return json({ok:false,error:conflict?'تعارض أو اعتماد متزامن: لم يتم تطبيق أي تغيير. حدّث الطلب وراجع السجلات الحالية.':'تعذر اعتماد الطلب ذريًا؛ لم يتم تأكيد أي تغيير.',code:conflict?'VERSION_CONFLICT':'ATOMIC_APPLY_FAILED'},conflict?409:500);
    }
    const latest=await env.DB.prepare('SELECT seq FROM sync_changes ORDER BY seq DESC LIMIT 1').first();
    await setMeta(env,'latest_seq',Number(latest?.seq||0));
    await setMeta(env,'authoritative_generation',Number(await getMeta(env,'authoritative_generation')||0)+1);
    await setMeta(env,'authoritative_snapshot_at',t);
    await setMeta(env,'authoritative_record_count',await activeAuthoritativeCount(env));
    await logDisplayActivity(env,auth.accountId||null,actor,'اعتماد طلب تحديث أسرة',`الطلب ${id}`,auth.deviceId||'');
    return json({ok:true,status:'approved',applied:{updates:(payload.updates||[]).length,additions:(payload.additions||[]).length,deletions:(payload.deletions||[]).length}});
  }
  return json({ok:false,error:'طريقة الطلب غير مدعومة.'},405);
}


const mooodWorker = {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "access-control-allow-origin": ALLOWED_ORIGIN,
          "access-control-allow-methods": "GET,POST,OPTIONS",
          "access-control-allow-headers": "Content-Type, Authorization, X-Device-Id, X-Support-Session, X-Winter-Token, X-Family-Update-Session"
        }
      });
    }

    const url = new URL(request.url);
    try {
      // Camp manager: every write waits for the main account's approval (reads pass straight through).
      if (request.method !== "GET" && !managerPasses(url.pathname)) {
        const mgr = await managerSessionIfAny(request, env);
        if (mgr) return await captureManagerRequest(request, env, mgr, url.pathname);
      }
      if (url.pathname.startsWith("/admin/approvals") || url.pathname === "/manager/requests" || url.pathname === "/auth/print-request") { const ar = await approvalsRoute(request, env, url); if (ar) return ar; }
      if (url.pathname === "/auth/trail" || url.pathname === "/admin/trail") { const tr = await trailRoute(request, env, url); if (tr) return tr; }
      if (url.pathname === "/auth/presence" && request.method === "POST") return await presence(request, env);
      if (url.pathname === "/auth/display-role" && request.method === "POST") return await setDisplayRole(request, env);
      if (url.pathname === "/update" && request.method === "GET")
        return env.ASSETS.fetch(new Request(new URL("/update.html", request.url), request));
      if (url.pathname === "/family-updates/verify" && request.method === "POST")
        return await familyUpdateVerify(request, env);
      if (url.pathname === "/family-updates/data" && request.method === "GET")
        return await familyUpdateData(request, env);
      if (url.pathname === "/family-updates/requests" && request.method === "POST")
        return await familyUpdateSubmit(request, env);
      if (url.pathname === "/admin/family-updates" && ["GET","POST"].includes(request.method))
        return await familyUpdateAdmin(request, env);
      if (url.pathname.startsWith("/api/employment-survey/")) return await employmentSurvey(request, env, displaySession);
      if (url.pathname === "/admin/family-intake" && ["GET","POST"].includes(request.method)) {
        if(!env.ABU_OREIBAN_ADMIN)return json({ok:false,error:"ربط طلبات الأسر غير متاح حالياً"},503);
        const authorization=request.headers.get("Authorization");
        if(!authorization?.startsWith("Bearer "))return json({ok:false,error:"سجّل الدخول إلى MOOD"},401);
        const destination=new URL("https://abu-oreiban-admin.internal/api/family-intake/mood-review");
        const id=url.searchParams.get("id");
        if(id)destination.searchParams.set("id",id);
        if(request.method==="GET" && url.searchParams.get("status")==="all")destination.searchParams.set("status","all");
        const reference=url.searchParams.get("reference");
        if(request.method==="GET" && reference && /^[1-9][0-9]{5}$/.test(reference))destination.searchParams.set("reference",reference);
        return await env.ABU_OREIBAN_ADMIN.fetch(destination,{method:request.method,
          headers:{Authorization:authorization,"Content-Type":"application/json",Origin:destination.origin},
          body:request.method==="POST"?request.body:undefined});
      }
      if (url.pathname === "/institutions/public-totals") return publicOverview(request,env);
      if (url.pathname === "/institutions/classifications") return institutionClassifications(request, env);
      if (url.pathname.startsWith("/winter/bridge/")) return await winterBridge(request,env);
      if (url.pathname === "/api/ai/chat" && request.method === "POST") return await aiChatWithRoutineIntake(request, env);
      if (url.pathname === "/palpay/ingest" && request.method === "POST") {
        const intakeCopy=request.clone();
        const response=await palpayIngest(request,env);
        if(response.ok){
          try{
            const payload=await response.clone().json();
            if(payload.accepted){
              const raw=await intakeCopy.json();
              await fundAutoApply(env,String(raw.eventId||'').trim());
            }
          }catch(e){console.error('fund_auto_match_failed',String(e?.message||e))}
        }
        return response;
      }
      if (url.pathname === "/palpay/admin/inbox" && request.method === "GET") return await palpayInbox(request,env,fundAdmin);
      if (url.pathname === "/palpay/admin/candidates" && request.method === "GET") return await palpayCandidates(request,env,fundAdmin);
      if (url.pathname === "/fund/resident/search" && request.method === "GET") return await fundResidentSearch(request,env);
      if (url.pathname === "/fund/resident/stream" && request.method === "GET") return await streamFund(request,env);
      if (url.pathname === "/fund/resident/live" && request.method === "GET") return await watchFund(request,env);
      if (url.pathname === "/fund/resident/status" && request.method === "GET") return await fundResidentStatus(request,env);
      if (url.pathname === "/winter/admin/clothing" && ["GET","POST"].includes(request.method)) return await winterClothingAdmin(request,env);
      if (url.pathname === "/winter/admin/requests" && ["GET","POST"].includes(request.method)) return await winterAdminQueue(request,env);
      if (url.pathname === "/fund/admin/list" && request.method === "GET") return await fundList(request,env);
      if (url.pathname === "/fund/admin/payment" && request.method === "POST") return await fundSave(request,env);
      if (url.pathname === "/fund/admin/void" && request.method === "POST") return await fundVoid(request,env);
      if (url.pathname === "/admin/area-delegates" && ["GET","POST"].includes(request.method)) return await areaDelegates(request, env, { json, cleanString, now, requirePrimaryDevice });
      if (url.pathname === "/admin/camp-assets" && ["GET","POST"].includes(request.method)) return await campAssets(request, env, { json, now, requirePrimaryDevice });
      if (url.pathname === "/admin/aid-lookup" && ["GET","POST"].includes(request.method)) return await aidAdmin(request, env, { json, now, requirePrimaryDevice, displaySession, logDisplayActivity });
      if ((url.pathname === "/aid/campaigns" && request.method === "GET") || (url.pathname === "/aid/lookup" && request.method === "POST")) return await aidPublic(request, env, { json, now, hashText, familyMembers: registeredFamily });
      if (url.pathname === "/announcements" && request.method === "GET") return await listPublicAnnouncements(request, env);
      if (url.pathname === "/announcements/admin" && request.method === "GET") return await listAdminAnnouncements(request, env);
      if (url.pathname === "/announcements/admin" && request.method === "POST") return await saveAnnouncement(request, env);
      if (url.pathname.startsWith("/wa-bot/") || url.pathname.startsWith("/wa/admin")) { waReady(); const wa = await waRoute(request, env, url); if (wa) return wa; }
      if (url.pathname === "/support/challenge" && request.method === "POST") return await supportChallenge(request, env);
      if (url.pathname === "/support/verify" && request.method === "POST") return await supportVerify(request, env);
      if (url.pathname === "/support/contact" && request.method === "POST") return await supportSaveWhatsapp(request, env);
      if (url.pathname === "/support/whatsapp/admin" && request.method === "GET") return await listFamilyWhatsapp(request, env);
      if (url.pathname === "/support/lookup" && request.method === "POST") return await supportLookup(request, env);
      if (url.pathname === "/staff/contributions" && request.method === "POST") return await staffContributions(request,env);
      if (url.pathname === "/staff/distributions/lookup" && request.method === "POST") return await staffDistributionLookup(request, env);
      if (url.pathname === "/staff/distributions/offline" && request.method === "POST") return await staffDistributionLookup(request, env, true);
      if (url.pathname === "/support/distributions" && request.method === "POST") return await supportDistributionHistory(request, env);
      if (url.pathname === "/support/submit" && request.method === "POST") return await supportSubmit(request, env);
      if (url.pathname === "/support/notifications" && request.method === "GET") return await supportNotifications(request, env);
      if (url.pathname === "/support/logout" && request.method === "POST") return await supportLogout(request, env);
      if (url.pathname === "/support/reply" && request.method === "POST") return await supportReply(request, env);
      if (url.pathname === "/support/devices" && request.method === "GET") return await supportDevices(request, env);
      if (url.pathname === "/support/devices/revoke" && request.method === "POST") return await supportRevokeDevices(request, env);
      if (url.pathname === "/support/push/key" && request.method === "GET") return await pushKey(request, env);
      if (url.pathname === "/support/push/subscribe" && request.method === "POST") return await pushSubscribe(request, env);
      if (url.pathname === "/support/push/unsubscribe" && request.method === "POST") return await pushUnsubscribe(request, env);
      if (url.pathname === "/support/status" && request.method === "POST") return await supportStatus(request, env);
      if (url.pathname === "/support/list" && request.method === "GET") return await supportList(request, env);
      if (url.pathname === "/support/update" && request.method === "POST") return await supportUpdate(request, env);
      if (url.pathname === "/support/attachment" && request.method === "GET") return await supportAttachment(request, env);
      if (url.pathname === "/support/events" && request.method === "GET") return await supportEvents(request, env);
      if (url.pathname === "/support/logins" && request.method === "GET") return await supportLogins(request, env);
      if (url.pathname === "/health") return await health(env);
      if (url.pathname === "/auth/display-login" && request.method === "POST") return await displayLogin(request, env);
      if (url.pathname === "/auth/display-validate" && request.method === "GET") return await displayValidate(request, env);
      if (url.pathname === "/auth/admin-setup" && request.method === "POST") return await adminSetup(request, env);
      if (url.pathname === "/auth/admin-password" && request.method === "POST") return await adminChangePassword(request, env);
      if (url.pathname === "/auth/logout" && request.method === "POST") return await authLogout(request, env);
      if (url.pathname === "/auth/display-accounts" && request.method === "GET") return await listDisplayAccounts(request, env);
      if (url.pathname === "/auth/display-accounts" && request.method === "POST") return await createDisplayAccount(request, env);
      if (url.pathname === "/auth/display-account" && request.method === "POST") return await setDisplayAccount(request, env);
      if (url.pathname === "/auth/display-revoke-session" && request.method === "POST") return await revokeDisplaySession(request, env);
      if (url.pathname === "/auth/display-permissions" && request.method === "POST") return await setDisplayPermissions(request, env);
      if (url.pathname === "/auth/display-emergency-lock" && request.method === "POST") return await setDisplayEmergencyLock(request, env);
      if (url.pathname === "/auth/display-activity" && request.method === "GET") return await listDisplayActivity(request, env);
      if (url.pathname === "/sync/admin/integrity" && request.method === "GET") return await syncIntegrityDashboard(request, env);
      if (url.pathname === "/sync/admin/recovery/restore" && request.method === "POST") return await recoveryC3Restore(request, env);
      if (url.pathname === "/sync/admin/recovery/inspect" && request.method === "POST") return await recoveryInspect(request, env);
      if (url.pathname === "/sync/admin/recovery/deleted" && request.method === "GET") return await recoveryDeletedList(request, env);
      if (url.pathname === "/admin/notifications" && request.method === "GET") return await adminNotificationCounts(request, env);
      if (url.pathname === "/sync/admin/trash" && request.method === "GET") return await trashList(request, env);
      if (url.pathname === "/sync/admin/trash/purge" && request.method === "POST") return await trashPurge(request, env);
      if (url.pathname === "/sync/admin/trash/restore" && request.method === "POST") return await trashRestore(request, env);
      if (url.pathname === "/sync/role" && request.method === "GET") return await role(request, env);
      if (url.pathname === "/sync/pulse" && request.method === "GET") return await syncPulse(request, env);
      if (url.pathname === "/sync/claim-primary" && request.method === "POST") return await claimPrimary(request, env);
      if (url.pathname === "/sync/deleted-status" && request.method === "POST") return await deletedStatus(request, env);
      if (url.pathname === "/sync/pull" && request.method === "GET") return await pull(request, env);
      if (url.pathname === "/sync/push" && request.method === "POST") return await push(request, env);
      if (url.pathname === "/sync/primary-reconcile" && request.method === "POST") return await primaryReconcile(request, env);
      if (url.pathname === "/sync/admin/refresh-authoritative-meta" && request.method === "POST") return await refreshAuthoritativeMeta(request, env);
      if (url.pathname === "/sync/authoritative" && request.method === "GET") return await authoritativeSnapshot(request, env);
      if (url.pathname === "/sync/versions" && request.method === "GET") return await recordVersions(request, env);
      if (url.pathname === "/sync/bootstrap" && request.method === "POST") return await bootstrap(request, env);
      if (env.ASSETS) return await env.ASSETS.fetch(request);
      return json({ ok: false, error: "واجهة التطبيق غير مفعلة: اربط Static Assets" }, 404);
    } catch (e) {
      const incidentId=crypto.randomUUID();
      console.error('worker_internal_error',incidentId,url.pathname,String(e?.stack||e));
      const internalMessage=String(e?.message||e||"");
      const quota=/exceeded.*(row read|daily|limit)|free tier daily row read limit/i.test(internalMessage);
      return json({ ok:false, error:quota?"تم تجاوز حصة قراءة قاعدة البيانات اليومية في Cloudflare D1؛ انتظر تجديد الحصة ولا تعِد تسجيل العملية قبل مراجعتها":"تعذر إتمام الطلب في الخادم؛ لم يتم تأكيد تسجيل العملية", code:quota?"D1_READ_QUOTA":"SERVER_ERROR", incidentId }, quota?503:500);
    }
  }
};
export default mooodWorker;
trailInit({ json, now, displaySession, requireAuth });
approvalsInit({ json, now, displaySession, requireAuth, logDisplayActivity, setMeta, getMeta, randomToken, makePasswordHash, normalizePermissions: normalizeDisplayPermissions, route: (req, env) => mooodWorker.fetch(req, env) });
