/* Users, permissions, camp-manager approvals and live activity. */
(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const api = (p, o = {}) => window.authFetch ? window.authFetch(p, o) : authFetch(p, o);
  const say = m => { try { toast(m); } catch (_) {} };
  const role = () => { try { return currentAccountRole(); } catch (_) { return "display"; } };
  const ONLINE_MS = 60000;
  const ICONS = {"printer": "<path d=\"M6 9V2h12v7\"/><path d=\"M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2\"/><rect x=\"6\" y=\"14\" width=\"12\" height=\"8\"/>", "lock": "<rect x=\"3\" y=\"11\" width=\"18\" height=\"11\" rx=\"2\"/><path d=\"M7 11V7a5 5 0 0 1 10 0v4\"/>", "clock": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M12 6v6l4 2\"/>", "dot": "<circle cx=\"12\" cy=\"12\" r=\"3\"/>"};
  const svg = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ICONS.dot}</svg>`;
  const VIEW_NAMES = { dashboard: "الرئيسية", familySearch: "البحث", families: "العائلات", records: "السجلات", sectors: "القواطع", campMap: "خريطة المخيم", distributions: "التوزيعات", areaDelegates: "مناديب المناطق", classified: "الكشوفات", campFund: "صندوق المخيم", campAssets: "صندوق الأمانات", aidLookup: "استعلام أسماء المساعدات", officialDocs: "الإصدارات الرسمية", familyIntake: "طلبات التسجيل", familyUpdates: "طلبات التحديث", supportInbox: "الدعم الفني", waBot: "واتساب الآلي", whatsapp: "واتساب العائلات", loginLog: "سجل دخول الأهالي", trash: "سلة المهملات", offlineChanges: "التعديلات بدون إنترنت", syncCenter: "السحابة", settings: "الإعدادات", usersAdmin: "المستخدمون", approvals: "طلبات مدير المخيم", myRequests: "طلباتي" };
  const PERM_GROUPS = [
    { title: "أقسام المنظومة", hint: "القسم المغلق يختفي من قائمة المستخدم فوراً، ويرجع لما تفتحه.", items: [
      ["dashboard", "لوحة القيادة"], ["search", "البحث"], ["families", "العائلات"], ["people", "السجلات والأفراد"], ["sectors", "القواطع"], ["campMap", "خريطة المخيم"],
      ["distributions", "التوزيعات"], ["areaDelegates", "مناديب المناطق"], ["reports", "الكشوفات المصنفة"], ["campFund", "صندوق المخيم"], ["campAssets", "صندوق الأمانات"], ["aidLookup", "استعلام أسماء المساعدات"], ["officialDocs", "الإصدارات الرسمية"],
      ["familyIntake", "طلبات تسجيل الأسر"], ["familyUpdates", "طلبات تحديث بيانات الأسر"], ["supportInbox", "طلبات الدعم الفني"], ["waBot", "واتساب الآلي"],
      ["whatsappFamilies", "واتساب العائلات"], ["loginLog", "سجل دخول الأهالي"], ["trash", "سلة المهملات"]] },
    { title: "البيانات الحساسة", hint: "إذا أُغلقت لا تصل هذه البيانات إلى جهاز المستخدم أصلاً.", items: [["ids", "أرقام الهوية"], ["phones", "أرقام الجوال"], ["health", "الحالات الصحية"], ["notes", "الملاحظات"]] },
    { title: "كاشف التوزيعات", hint: "تطبيق الكشف الميداني عن التوزيعات.", items: [["kashef", "السماح بالدخول إلى كاشف التوزيعات"], ["lookupInside", "عرض عائلات داخل المخيم"], ["lookupOutside", "عرض عائلات خارج المخيم"], ["lookupContributions", "عرض وتسجيل المساهمات الشهرية"]] }
  ];
  const RESIDENCE = [["all", "كل العائلات", "يرى عائلات داخل المخيم وخارجه"], ["inside", "داخل المخيم فقط", "لا تصله أي عائلة من خارج المخيم"], ["outside", "خارج المخيم فقط", "لا تصله أي عائلة من داخل المخيم"]];
  const PRESETS = {
    full: k => k !== "lookupAllResidences",
    basic: k => ["dashboard", "search", "families", "people", "sectors", "campMap", "reports", "kashef", "lookupInside"].includes(k),
    none: () => false
  };
  const ACTION_NAMES = { dist_lookup: "بحث في كاشف التوزيعات" };

  function ago(t, nowTs = Date.now()) {
    if (!t) return "لم يتصل بعد";
    const d = Math.max(0, nowTs - t), m = Math.round(d / 60000);
    if (d < 45000) return "الآن";
    if (m < 60) return m <= 1 ? "قبل دقيقة" : m === 2 ? "قبل دقيقتين" : m <= 10 ? `قبل ${m} دقائق` : `قبل ${m} دقيقة`;
    const h = Math.round(m / 60);
    if (h < 24) return h === 1 ? "قبل ساعة" : h === 2 ? "قبل ساعتين" : h <= 10 ? `قبل ${h} ساعات` : `قبل ${h} ساعة`;
    const days = Math.round(h / 24);
    if (days < 7) return days === 1 ? "أمس" : days === 2 ? "قبل يومين" : `قبل ${days} أيام`;
    return fmt(t, true);
  }
  function fmt(t, dateOnly) { try { return new Date(t).toLocaleString("ar-EG-u-nu-latn", dateOnly ? { dateStyle: "medium" } : { dateStyle: "medium", timeStyle: "short" }); } catch (_) { return ""; } }
  const initials = n => String(n || "?").trim().split(/\s+/).slice(0, 2).map(w => w[0]).join("");
  function onlineSession(a, nowTs) { return (a.sessions || []).find(s => s.lastSeenAt && nowTs - s.lastSeenAt < ONLINE_MS && s.state !== "away"); }
  function lastSession(a) { return (a.sessions || [])[0] || null; }

  /* ---------------- Users ---------------- */
  let users = { list: [], serverTime: 0, tab: "users", timer: 0, filterUser: "", filterType: "", activity: [], busy: false };
  async function loadUsers() {
    const r = await api("/auth/display-accounts", { method: "GET" });
    users.list = r.accounts || []; users.serverTime = Number(r.serverTime || Date.now()); users.skew = Date.now() - users.serverTime;
  }
  function nowServer() { return Date.now() - (users.skew || 0); }
  function userCard(a) {
    const t = nowServer(), on = onlineSession(a, t), last = lastSession(a);
    const state = !a.enabled ? ["off", "موقوف"] : a.emergencyLocked ? ["lock", "مقفول طارئاً"] : on ? ["on", "متصل الآن"] : ["idle", "غير متصل"];
    const where = on ? `يتصفح «${esc(VIEW_NAMES[on.view] || on.appName || "المنظومة")}» على ${esc(on.appName)}` : last ? `آخر ظهور ${esc(ago(last.lastSeenAt || a.lastSeenAt, t))} · ${esc(last.appName || "")}` : `آخر ظهور ${esc(ago(a.lastSeenAt, t))}`;
    const sessions = (a.sessions || []).slice(0, 4).map(s => {
      const live = s.lastSeenAt && t - s.lastSeenAt < ONLINE_MS && s.state !== "away";
      return `<li class="${live ? "live" : ""}"><span class="ua-app ${s.app === "kashef" ? "k" : ""}">${esc(s.appName)}</span><span>${esc(s.device)}</span><span class="ua-muted">${live ? (VIEW_NAMES[s.view] ? "في " + esc(VIEW_NAMES[s.view]) : "نشط") : esc(ago(s.lastSeenAt, t))}</span></li>`;
    }).join("");
    const isMgr = a.role === "manager";
    const openCount = Object.entries(a.permissions || {}).filter(([k, v]) => v === true && k !== "lookupAllResidences" && k !== "print").length;
    const canPrint = a.permissions?.print === true, scope = a.permissions?.residenceScope || "all";
    const scopeTxt = isMgr || scope === "all" ? "" : ` · العائلات: ${scope === "inside" ? "داخل المخيم فقط" : "خارج المخيم فقط"}`;
    return `<article class="ua-card ${state[0]}" data-id="${a.id}">
      <div class="ua-top">
        <div class="ua-avatar ${state[0]}">${esc(initials(a.fullName))}<i></i></div>
        <div class="ua-who"><b>${esc(a.fullName)}</b><small dir="ltr">${esc(a.username)}</small></div>
        <span class="ua-role ${isMgr ? "mgr" : ""}">${isMgr ? "مدير المخيم" : "حساب عرض"}</span>
      </div>
      <div class="ua-status ${state[0]}"><span class="ua-dot"></span><b>${state[1]}</b><span>${where}</span></div>
      <div class="ua-meta"><span>آخر دخول: <b>${a.lastLoginAt ? esc(fmt(a.lastLoginAt)) : "لم يدخل بعد"}</b></span><span>${isMgr ? "كل الصلاحيات · بموافقتك" : `${openCount} صلاحية مفتوحة${scopeTxt}`}</span></div>
      <button type="button" class="ua-print ${canPrint ? "on" : ""}" data-act="print" title="${canPrint ? "اضغط لإيقاف الطباعة فوراً" : "اضغط للسماح بالطباعة"}"><span class="ua-print-ic">${svg("printer")}</span><b>${canPrint ? "الطباعة مسموحة" : "الطباعة ممنوعة"}</b><span class="ua-print-sw"><i></i></span></button>
      ${sessions ? `<ul class="ua-sessions">${sessions}</ul>` : ""}
      <div class="ua-actions">
        <button class="ua-btn primary" data-act="perms">${isMgr ? "الدور والصلاحيات" : "الصلاحيات"}</button>
        <button class="ua-btn" data-act="activity">النشاط</button>
        <button class="ua-btn trail" data-act="trail">تتبع مفصّل</button>
        <button class="ua-btn" data-act="role">${isMgr ? "إلغاء صفة المدير" : "تعيين مدير المخيم"}</button>
        <button class="ua-btn" data-act="revoke">إنهاء الجلسات</button>
        <button class="ua-btn" data-act="lock">${a.emergencyLocked ? "فك القفل" : "قفل طارئ"}</button>
        <button class="ua-btn" data-act="toggle">${a.enabled ? "إيقاف" : "تفعيل"}</button>
        <button class="ua-btn" data-act="password">كلمة المرور</button>
      </div>
    </article>`;
  }
  function renderUsersBody() {
    const root = $("usersAdminRoot"); if (!root) return;
    const t = nowServer();
    const online = users.list.filter(a => onlineSession(a, t)).length;
    const mgr = users.list.find(a => a.role === "manager");
    const head = root.querySelector(".ua-stats");
    if (head) head.innerHTML = `<div><b>${users.list.length}</b><span>مستخدم</span></div><div class="on"><b>${online}</b><span>متصل الآن</span></div><div><b>${users.list.filter(a => a.lastLoginAt && t - a.lastLoginAt < 86400000).length}</b><span>دخلوا اليوم</span></div><div class="mgr"><b>${mgr ? esc(mgr.fullName.split(" ")[0]) : "—"}</b><span>مدير المخيم</span></div>`;
    const body = root.querySelector(".ua-body"); if (!body) return;
    if (users.tab === "users") {
      const sorted = [...users.list].sort((a, b) => (onlineSession(b, t) ? 1 : 0) - (onlineSession(a, t) ? 1 : 0) || (b.role === "manager") - (a.role === "manager") || Number(b.lastSeenAt || 0) - Number(a.lastSeenAt || 0));
      body.innerHTML = sorted.length ? `<div class="ua-grid">${sorted.map(userCard).join("")}</div>` : `<div class="ua-empty">لا يوجد مستخدمون بعد. أضف مستخدماً من «إضافة مستخدم».</div>`;
    } else if (users.tab === "activity") renderActivity(body);
    else if (users.tab === "trail") window.mooodTrailPanel?.render(body, users.list, users.trailUser);
    else renderCreate(body);
  }
  async function renderUsers() {
    const root = $("usersAdminRoot"); if (!root) return;
    if (!root.dataset.ready) {
      root.dataset.ready = "1";
      root.innerHTML = `<div class="ua-hero"><div><h2>المستخدمون والصلاحيات</h2><p>من متصل الآن، وماذا يرى كل شخص، وسجل كل دخول وخروج.</p></div><div class="ua-live"><span></span>مباشر</div></div>
        <div class="ua-stats"></div>
        <div class="ua-tabs" role="tablist"><button data-tab="users" class="on">المستخدمون</button><button data-tab="activity">سجل النشاط</button><button data-tab="trail">تتبع مفصّل</button><button data-tab="create">إضافة مستخدم</button></div>
        <div class="ua-body"><div class="ua-empty">جارٍ التحميل...</div></div>`;
      root.addEventListener("click", onUsersClick);
      root.addEventListener("change", e => { if (e.target.id === "uaFilterUser") { users.filterUser = e.target.value; renderActivity(root.querySelector(".ua-body"), true); } if (e.target.id === "uaFilterType") { users.filterType = e.target.value; renderActivity(root.querySelector(".ua-body"), false); } });
    }
    try { await loadUsers(); renderUsersBody(); } catch (e) { const b = root.querySelector(".ua-body"); if (b) b.innerHTML = `<div class="ua-empty err">${esc(e.message || "تعذر تحميل المستخدمين")}</div>`; }
    clearInterval(users.timer);
    users.timer = setInterval(async () => {
      if (document.hidden || !$("usersAdmin")?.classList.contains("active")) { if (!$("usersAdmin")?.classList.contains("active")) clearInterval(users.timer); return; }
      if (users.busy || document.querySelector(".ua-modal")) return;
      try { await loadUsers(); if (users.tab === "users") renderUsersBody(); else if (users.tab === "activity") { await loadActivity(); paintActivity(); } else if (users.tab === "trail") await window.mooodTrailPanel?.refresh(root.querySelector(".ua-body"), users.list); } catch (_) {}
    }, 5000);
  }
  function onUsersClick(e) {
    const tab = e.target.closest("[data-tab]");
    if (tab) { users.tab = tab.dataset.tab; tab.parentElement.querySelectorAll("button").forEach(b => b.classList.toggle("on", b === tab)); renderUsersBody(); return; }
    const b = e.target.closest("[data-act]"); if (!b) return;
    const card = b.closest("[data-id]"), id = Number(card?.dataset.id), a = users.list.find(x => x.id === id);
    if (!a) return;
    const act = b.dataset.act;
    if (act === "perms") return openPerms(a);
    if (act === "print") return togglePrint(a, b);
    if (act === "trail") { users.tab = "trail"; users.trailUser = a.id; document.querySelectorAll("#usersAdminRoot .ua-tabs button").forEach(x => x.classList.toggle("on", x.dataset.tab === "trail")); return renderUsersBody(); }
    if (act === "activity") { users.tab = "activity"; users.filterUser = String(a.id); document.querySelectorAll("#usersAdminRoot .ua-tabs button").forEach(x => x.classList.toggle("on", x.dataset.tab === "activity")); return renderUsersBody(); }
    if (act === "role") return openRole(a);
    if (act === "revoke") return window.revokeDisplaySession(a.id);
    if (act === "lock") return window.toggleDisplayEmergency(a.id, a.fullName, a.emergencyLocked);
    if (act === "toggle") return window.toggleDisplayAccount(a.id, a.enabled);
    if (act === "password") return window.resetDisplayPassword(a.id, a.username);
  }
  function modal(html, cls = "") {
    const m = document.createElement("div"); m.className = "ua-modal " + cls;
    m.innerHTML = `<div class="ua-sheet" role="dialog" aria-modal="true">${html}</div>`;
    m.addEventListener("click", e => { if (e.target === m || e.target.closest("[data-close]")) m.remove(); });
    document.body.appendChild(m); return m;
  }
  function openPerms(a) {
    if (a.role === "manager") return openRole(a);
    const sel = { ...(a.permissions || {}) };
    const groups = PERM_GROUPS.map(g => `<section class="ua-pgroup"><header><b>${g.title}</b><small>${g.hint}</small></header>${g.items.map(([k, l]) => `<label class="ua-switch"><span>${l}</span><input type="checkbox" data-perm="${k}" ${sel[k] ? "checked" : ""}><i></i></label>`).join("")}</section>`).join("");
    const m = modal(`<header class="ua-sheet-head"><div><b>صلاحيات ${esc(a.fullName)}</b><small>حساب عرض · يطّلع فقط ولا يعدّل</small></div><button class="ua-x" data-close aria-label="إغلاق">×</button></header>
      <div class="ua-presets"><span>اختيار سريع:</span><button data-preset="full">كل شيء</button><button data-preset="basic">أساسي</button><button data-preset="none">لا شيء</button></div>
      <div class="ua-sheet-body">
        <section class="ua-pgroup"><header><b>العائلات التي تظهر له</b><small>يطبَّق على كل الأقسام والكشوفات والطباعة. لا يظهر للمستخدم أي تنبيه بذلك، يرى عائلاته فقط.</small></header>
          <div class="ua-scope">${RESIDENCE.map(([v, l, h]) => `<label class="ua-scope-opt"><input type="radio" name="uaScope" value="${v}" ${(sel.residenceScope || "all") === v ? "checked" : ""}><span><b>${l}</b><small>${h}</small></span></label>`).join("")}</div></section>
        <section class="ua-pgroup"><header><b>الطباعة والتصدير</b><small>بدونها لا يقدر يطبع أي كشف أو ينزّله Excel، ويظهر له زر يطلب منك الإذن. تقدر توقفها بأي وقت.</small></header>
          <label class="ua-switch"><span>السماح بطباعة الكشوفات وتصديرها</span><input type="checkbox" data-perm="print" data-keep ${sel.print ? "checked" : ""}><i></i></label></section>
        ${groups}</div>
      <footer class="ua-sheet-foot"><button class="ua-btn" data-close>إلغاء</button><button class="ua-btn primary" data-save>حفظ الصلاحيات</button></footer>`);
    m.addEventListener("click", async e => {
      const p = e.target.closest("[data-preset]");
      if (p) { const f = PRESETS[p.dataset.preset]; m.querySelectorAll("[data-perm]:not([data-keep])").forEach(x => x.checked = f(x.dataset.perm)); return; }
      if (!e.target.closest("[data-save]")) return;
      const permissions = { ...(a.permissions || {}) }; m.querySelectorAll("[data-perm]").forEach(x => permissions[x.dataset.perm] = x.checked); permissions.residenceScope = m.querySelector('[name="uaScope"]:checked')?.value || "all";
      const btn = e.target.closest("[data-save]"); btn.disabled = true; btn.textContent = "جارٍ الحفظ...";
      try { await api("/auth/display-permissions", { method: "POST", body: JSON.stringify({ id: a.id, permissions }) }); m.remove(); say("تم حفظ الصلاحيات — تظهر على جهازه خلال ثوانٍ"); await renderUsers(); }
      catch (err) { btn.disabled = false; btn.textContent = "حفظ الصلاحيات"; say(err.message || "تعذر حفظ الصلاحيات"); }
    });
  }
  async function togglePrint(a, btn) {
    const next = a.permissions?.print !== true;
    btn.disabled = true;
    try {
      await api("/auth/display-permissions", { method: "POST", body: JSON.stringify({ id: a.id, permissions: { ...(a.permissions || {}), print: next } }) });
      say(next ? `تم السماح لـ ${a.fullName} بطباعة الكشوفات` : `تم إيقاف الطباعة عن ${a.fullName} فوراً`);
      await renderUsers();
    } catch (err) { btn.disabled = false; say(err.message || "تعذر تغيير إذن الطباعة"); }
  }
  function openRole(a) {
    const isMgr = a.role === "manager";
    const m = modal(`<header class="ua-sheet-head"><div><b>${isMgr ? "إلغاء صفة مدير المخيم" : "تعيين مدير المخيم"}</b><small>${esc(a.fullName)}</small></div><button class="ua-x" data-close aria-label="إغلاق">×</button></header>
      <div class="ua-sheet-body"><div class="ua-explain">${isMgr
        ? `<p>سيرجع <b>${esc(a.fullName)}</b> حساب عرض عادي بالصلاحيات المحفوظة له، ولن يقدر يعدّل شيئاً.</p><p>الطلبات التي أرسلها وما زالت بانتظارك تبقى في «طلبات مدير المخيم» حتى تقرر فيها.</p>`
        : `<p>مدير المخيم يرى كل أقسام المنظومة ويقدر <b>يضيف ويعدّل ويحذف</b> مثلك تماماً.</p><ul><li>كل ما يفعله يظهر على جهازه فوراً.</li><li>ويصلك هنا كطلب: «مدير المخيم يريد حذف عائلة كذا».</li><li><b>قبول</b>: يُنفَّذ الإجراء ويظهر عند الجميع.</li><li><b>رفض</b>: لا يتغير شيء، ويرجع الشيء لحالته الأصلية على جهازه.</li></ul><p class="ua-muted">لا يقدر مدير المخيم يغيّر كلمة مرور الحساب الرئيسي أو ينشئ حسابات.</p>`}</div></div>
      <footer class="ua-sheet-foot"><button class="ua-btn" data-close>إلغاء</button><button class="ua-btn ${isMgr ? "danger" : "primary"}" data-go>${isMgr ? "إلغاء الصفة" : "تعيين كمدير المخيم"}</button></footer>`);
    m.querySelector("[data-go]").addEventListener("click", async e => {
      e.target.disabled = true;
      try { await api("/auth/display-role", { method: "POST", body: JSON.stringify({ id: a.id, role: isMgr ? "display" : "manager" }) }); m.remove(); say(isMgr ? "أصبح حساب عرض" : `تم تعيين ${a.fullName} مديراً للمخيم — يسري عند دخوله التالي`); await renderUsers(); }
      catch (err) { e.target.disabled = false; say(err.message || "تعذر تغيير الدور"); }
    });
  }
  function renderCreate(body) {
    body.innerHTML = `<div class="ua-create"><h3>إضافة مستخدم جديد</h3><p class="ua-muted">ينشأ كحساب عرض بصلاحيات أساسية، وتقدر تعدّلها أو تعيّنه مديراً للمخيم بعد الإنشاء.</p>
      <div class="ua-form"><label>الاسم الرباعي<input id="daFullName" placeholder="مثال: محمد أحمد عبد الله علي"></label><label>اسم المستخدم<input id="daUsername" dir="ltr" autocomplete="off" placeholder="mohammad01"></label><label>كلمة المرور<input id="daPassword" type="password" autocomplete="new-password" placeholder="6 أحرف على الأقل"></label><label>تأكيد كلمة المرور<input id="daPassword2" type="password" autocomplete="new-password"></label></div>
      <div class="ua-actions"><button class="ua-btn primary" onclick="createDisplayAccount()">إنشاء الحساب</button></div><div id="daCreateResult" class="notice" hidden></div></div>`;
  }
  async function loadActivity() {
    const q = users.filterUser ? `accountId=${encodeURIComponent(users.filterUser)}&` : "";
    const r = await api(`/auth/display-activity?${q}limit=100`, { method: "GET" });
    users.activity = r.items || [];
  }
  function actKind(x) {
    const a = x.action || "";
    if (/^تسجيل دخول/.test(a)) return "in"; if (/خروج|إنهاء جلسة/.test(a)) return "out"; if (/فتح التطبيق|إغلاق التطبيق/.test(a)) return "open";
    if (/فاشلة|منع|قفل/.test(a)) return "warn"; if (/طلب موافقة|مدير المخيم/.test(a)) return "mgr"; if (a === "dist_lookup") return "kashef"; return "admin";
  }
  function actDetails(x) {
    if (x.action === "تغيير الصلاحيات") { try { const p = JSON.parse(x.details); const n = Object.entries(p).filter(([k, v]) => v && k !== "lookupAllResidences").length; return `${n} صلاحية مفتوحة`; } catch (_) {} }
    if (x.action === "dist_lookup") return String(x.details || "").replace("mode=id", "بالهوية").replace("mode=name", "بالاسم").replace("mode=size", "بعدد الأفراد").replace("offline download", "تنزيل للعمل بدون إنترنت").replace(/last3=(\d+)/, "· آخر أرقام $1");
    return x.details || "";
  }
  function paintActivity() {
    const list = document.querySelector("#usersAdminRoot .ua-feed"); if (!list) return;
    const names = new Map(users.list.map(a => [a.id, a.fullName]));
    const items = users.activity.filter(x => !users.filterType || actKind(x) === users.filterType);
    let day = "", html = "";
    for (const x of items) {
      const d = fmt(x.createdAt, true); if (d !== day) { day = d; html += `<div class="ua-day">${esc(d)}</div>`; }
      const k = actKind(x);
      html += `<div class="ua-ev ${k}"><span class="ua-ev-dot"></span><div><b>${esc(ACTION_NAMES[x.action] || x.action)}</b><span class="ua-ev-who">${esc(x.accountRole === "admin" ? "الحساب الرئيسي" : (names.get(x.accountId) || x.fullName || x.username || ""))}</span><small>${esc(actDetails(x))}</small></div><time>${esc(new Date(x.createdAt).toLocaleTimeString("ar-EG-u-nu-latn", { hour: "numeric", minute: "2-digit" }))}</time></div>`;
    }
    list.innerHTML = html || `<div class="ua-empty">لا يوجد نشاط مطابق.</div>`;
  }
  async function renderActivity(body, reload = true) {
    if (!body.querySelector(".ua-feed")) {
      const opts = users.list.map(a => `<option value="${a.id}">${esc(a.fullName)}</option>`).join("");
      body.innerHTML = `<div class="ua-filters"><select id="uaFilterUser"><option value="">كل المستخدمين</option>${opts}</select><select id="uaFilterType"><option value="">كل الأنشطة</option><option value="in">تسجيل الدخول</option><option value="out">الخروج وإنهاء الجلسات</option><option value="open">فتح التطبيق وإغلاقه</option><option value="kashef">بحث كاشف التوزيعات</option><option value="mgr">مدير المخيم</option><option value="warn">محاولات فاشلة وقفل</option><option value="admin">إدارة الحسابات</option></select></div><div class="ua-feed"><div class="ua-empty">جارٍ التحميل...</div></div>`;
    }
    const su = $("uaFilterUser"), st = $("uaFilterType"); if (su) su.value = users.filterUser; if (st) st.value = users.filterType;
    if (reload) { try { await loadActivity(); } catch (e) { const f = body.querySelector(".ua-feed"); if (f) f.innerHTML = `<div class="ua-empty err">${esc(e.message)}</div>`; return; } }
    paintActivity();
  }
  window.mooodUsersList = () => users.list;
  window.renderDisplayAccounts = async function () { if ($("usersAdmin")?.classList.contains("active")) { await loadUsers(); renderUsersBody(); } };
  window.openDisplayAccountsManager = function () { if (role() !== "admin") { say("إدارة المستخدمين متاحة من الحساب الرئيسي فقط"); return; } try { showView("usersAdmin"); } catch (_) {} };

  /* ---------------- Approvals (main account) ---------------- */
  let appr = { tab: "pending", items: [], count: null };
  const ICON = { "حذف": "del", "إضافة": "add", "تسجيل توزيع": "add", "تعديل": "edit" };
  const kindOf = t => { for (const k in ICON) if (String(t || "").startsWith(k)) return ICON[k]; return "act"; };
  function fieldsTable(d) {
    if (!d) return "";
    if (d.members && d.members.length) return `<table class="ua-diff"><thead><tr><th>الاسم</th><th>الصلة</th><th>الهوية</th></tr></thead><tbody>${d.members.map(m => `<tr><td>${esc(m.name)}</td><td>${esc(m.relation)}</td><td>${esc(m.id)}</td></tr>`).join("")}</tbody></table>`;
    if (d.fields && d.fields.length) return `<table class="ua-diff"><thead><tr><th>الحقل</th><th>قبل</th><th>بعد</th></tr></thead><tbody>${d.fields.map(f => `<tr><td>${esc(f.field)}</td><td class="b">${esc(f.before) || "—"}</td><td class="a">${esc(f.after) || "—"}</td></tr>`).join("")}</tbody></table>`;
    if (d.before && !d.after) { const keys = ["اسم الفرد", "صلة القرابة", "رقم هوية الفرد", "تاريخ الميلاد", "رقم الجوال", "beneficiaryName", "type", "date"]; const rows = keys.filter(k => d.before[k]).map(k => `<tr><td>${esc(k)}</td><td colspan="2">${esc(d.before[k])}</td></tr>`).join(""); return rows ? `<table class="ua-diff"><tbody>${rows}</tbody></table>` : ""; }
    if (d.body) return `<pre class="ua-pre">${esc(JSON.stringify(d.body, null, 1).slice(0, 1200))}</pre>`;
    return "";
  }
  function apprCard(x) {
    const k = kindOf(x.title);
    const st = x.status === "approved" ? `<span class="ua-chip ok">تمت الموافقة</span>` : x.status === "rejected" ? `<span class="ua-chip no">مرفوض</span>` : x.status === "withdrawn" ? `<span class="ua-chip">سُحب الطلب</span>` : "";
    const err = x.result && x.result.error ? `<div class="ua-warn">آخر محاولة تنفيذ لم تنجح: ${esc(x.result.error)}</div>` : "";
    return `<article class="ua-req ${k}" data-rid="${x.id}"><div class="ua-req-ico"></div><div class="ua-req-main">
      <div class="ua-req-top"><b>${esc(x.title || "طلب")}</b>${st}<time>${esc(ago(x.updatedAt))}</time></div>
      <p>${esc(x.summary || "")}</p><small class="ua-muted">من ${esc(x.fullName || x.username)}${x.decidedAt ? ` · قرار ${esc(x.decidedBy || "")} ${esc(ago(x.decidedAt))}` : ""}</small>${err}
      ${x.kind === "print_access" ? "" : `<details><summary>التفاصيل</summary>${fieldsTable(x.details) || '<div class="ua-muted">لا توجد تفاصيل إضافية.</div>'}</details>`}
      ${x.status === "pending" ? (x.kind === "print_access"
        ? `<div class="ua-actions"><button class="ua-btn ok" data-dec="approve">السماح بالطباعة</button><button class="ua-btn danger" data-dec="reject">رفض</button></div><small class="ua-muted">تقدر توقف الطباعة عنه بأي وقت من «المستخدمون».</small>`
        : `<div class="ua-actions"><button class="ua-btn ok" data-dec="approve">قبول وتنفيذ</button><button class="ua-btn danger" data-dec="reject">رفض وإرجاع</button></div>`) : ""}
    </div></article>`;
  }
  async function renderApprovals() {
    const root = $("approvalsRoot"); if (!root) return;
    if (!root.dataset.ready) {
      root.dataset.ready = "1";
      root.innerHTML = `<div class="ua-hero mgr"><div><h2>الطلبات بانتظار قرارك</h2><p>كل ما يفعله مدير المخيم، وطلبات إذن الطباعة من المستخدمين، تنتظر قرارك هنا. القبول ينفّذه عند الجميع، والرفض يرجعه لأصله.</p></div><div class="ua-live"><span></span>مباشر</div></div>
        <div class="ua-tabs"><button data-atab="pending" class="on">بانتظار القرار <i data-approvals-badge></i></button><button data-atab="done">تم البت فيها</button><span class="ua-grow"></span><button class="ua-btn ok" data-all hidden>قبول الكل</button></div>
        <div class="ua-reqs"><div class="ua-empty">جارٍ التحميل...</div></div>`;
      root.addEventListener("click", onApprClick);
    }
    try {
      const r = await api(`/admin/approvals?status=${appr.tab === "pending" ? "pending" : "done"}&limit=150`, { method: "GET" });
      appr.items = r.items || []; window.mooodApprovalsBadge(Number(r.pending || 0), true);
      const box = root.querySelector(".ua-reqs");
      box.innerHTML = appr.items.length ? appr.items.map(apprCard).join("") : `<div class="ua-empty">${appr.tab === "pending" ? "لا توجد طلبات بانتظارك الآن." : "لا يوجد سجل بعد."}</div>`;
      const all = root.querySelector("[data-all]"); all.hidden = !(appr.tab === "pending" && appr.items.length > 1);
    } catch (e) { root.querySelector(".ua-reqs").innerHTML = `<div class="ua-empty err">${esc(e.message || "تعذر تحميل الطلبات")}</div>`; }
  }
  async function decide(ids, decision, force = false) {
    const r = await api("/admin/approvals/decide", { method: "POST", body: JSON.stringify({ ids, decision, force }) }).catch(e => ({ results: [{ ok: false, error: e.message }] }));
    return r.results || [];
  }
  async function onApprClick(e) {
    const t = e.target.closest("[data-atab]");
    if (t) { appr.tab = t.dataset.atab; t.parentElement.querySelectorAll("[data-atab]").forEach(b => b.classList.toggle("on", b === t)); return renderApprovals(); }
    if (e.target.closest("[data-all]")) {
      const ids = appr.items.filter(x => x.status === "pending").map(x => x.id);
      if (!ids.length || !confirm(`قبول وتنفيذ ${ids.length} طلب من مدير المخيم؟`)) return;
      const res = await decide(ids, "approve"); const ok = res.filter(x => x.ok).length, bad = res.length - ok;
      say(bad ? `تم قبول ${ok}، و${bad} يحتاج مراجعة منفردة` : `تم قبول ${ok} طلب وتنفيذها`); afterDecision(); return;
    }
    const b = e.target.closest("[data-dec]"); if (!b) return;
    const card = b.closest("[data-rid]"), id = Number(card.dataset.rid), x = appr.items.find(y => y.id === id);
    const dec = b.dataset.dec;
    if (dec === "reject" && !confirm(`رفض: ${x?.summary || "الطلب"}؟\nلن يتغير شيء، ويرجع لحالته الأصلية على جهاز مدير المخيم.`)) return;
    card.classList.add("busy"); card.querySelectorAll("button").forEach(y => y.disabled = true);
    let [res] = await decide([id], dec);
    if (res && !res.ok && res.conflict) {
      if (confirm(res.error + "\n\nهل تريد اعتماد طلب المدير فوق النسخة الحالية؟")) [res] = await decide([id], "approve", true);
    }
    if (res?.ok) { card.classList.add(dec === "approve" ? "done-ok" : "done-no"); say(dec === "approve" ? "تم القبول والتنفيذ" : "تم الرفض — رجع لحالته الأصلية"); setTimeout(afterDecision, 450); }
    else { card.classList.remove("busy"); card.querySelectorAll("button").forEach(y => y.disabled = false); say(res?.error || "تعذر تنفيذ القرار"); }
  }
  function afterDecision() { renderApprovals(); try { syncOnlineReconcile("auto"); } catch (_) {} try { if (typeof distSync === "function") setTimeout(distSync, 600); } catch (_) {} }
  window.mooodApprovalsBadge = function (n, quiet) {
    const prev = appr.count; appr.count = n;
    document.querySelectorAll("[data-approvals-badge]").forEach(el => { el.textContent = n > 0 ? String(n) : ""; el.classList.toggle("show", n > 0); });
    if (!quiet && prev !== null && n > prev) say(n - prev === 1 ? "وصل طلب جديد من مدير المخيم بانتظار موافقتك" : `وصلت ${n - prev} طلبات جديدة من مدير المخيم`);
    if (!quiet && prev !== n && $("approvals")?.classList.contains("active")) renderApprovals();
  };

  /* ---------------- Camp manager ---------------- */
  const SEEN_KEY = "aboreiban_manager_seen_v1";
  let mine = { items: [] };
  window.mooodManagerRequests = function (m) {
    mine = m || { items: [] };
    let seen = {}; try { seen = JSON.parse(localStorage.getItem(SEEN_KEY) || "{}"); } catch (_) {}
    const first = !Object.keys(seen).length;
    for (const x of mine.items || []) {
      if (!first && seen[x.id] === "pending" && x.status !== "pending") {
        if (x.status === "approved") say(`وافقت الإدارة: ${x.summary}`);
        else if (x.status === "rejected") say(`رفضت الإدارة: ${x.summary} — ورجع لحالته الأصلية`);
      }
      seen[x.id] = x.status;
    }
    try { localStorage.setItem(SEEN_KEY, JSON.stringify(seen)); } catch (_) {}
    paintManagerBar();
    if ($("myRequests")?.classList.contains("active")) renderMine();
  };
  function paintManagerBar() {
    let bar = $("moManagerBar");
    if (role() !== "manager") { bar?.remove(); return; }
    const n = (mine.items || []).filter(x => x.status === "pending").length;
    if (!bar) { bar = document.createElement("button"); bar.id = "moManagerBar"; bar.type = "button"; bar.addEventListener("click", () => { try { showView("myRequests"); } catch (_) {} }); document.body.appendChild(bar); }
    bar.innerHTML = `<span class="d"></span><b>وضع مدير المخيم</b><span>تعديلاتك تُرسل للإدارة للموافقة</span>${n ? `<i>${n} بانتظار</i>` : ""}`;
  }
  async function renderMine() {
    const root = $("myRequestsRoot"); if (!root) return;
    if (!root.dataset.ready) { root.dataset.ready = "1"; root.innerHTML = `<div class="ua-hero mgr"><div><h2>طلباتي للإدارة</h2><p>كل تعديل تعمله يظهر عندك فوراً ويُرسل للإدارة. إذا قبلته الإدارة يُعتمد عند الجميع، وإذا رفضته يرجع لحالته الأصلية.</p></div></div><div class="ua-reqs"></div>`; }
    try { const m = await api("/manager/requests", { method: "GET" }); mine = m; } catch (_) {}
    const box = root.querySelector(".ua-reqs");
    box.innerHTML = (mine.items || []).length ? mine.items.map(x => {
      const st = x.status === "pending" ? `<span class="ua-chip wait">بانتظار الإدارة</span>` : x.status === "approved" ? `<span class="ua-chip ok">تمت الموافقة</span>` : x.status === "rejected" ? `<span class="ua-chip no">مرفوض · رجع لأصله</span>` : `<span class="ua-chip">ملغي</span>`;
      return `<article class="ua-req ${kindOf(x.title)}"><div class="ua-req-ico"></div><div class="ua-req-main"><div class="ua-req-top"><b>${esc(x.title)}</b>${st}<time>${esc(ago(x.updatedAt))}</time></div><p>${esc(x.summary)}</p>${x.note ? `<small class="ua-muted">ملاحظة الإدارة: ${esc(x.note)}</small>` : ""}</div></article>`;
    }).join("") : `<div class="ua-empty">لم ترسل أي طلب بعد.</div>`;
  }

  /* ---------------- Presence (live status) ---------------- */
  let lastPing = 0, opened = false, pingTimer = 0;
  function activeView() { return document.querySelector(".view.active")?.id || ""; }
  async function ping(extra = {}) {
    let tok = ""; try { tok = authSessionToken(); } catch (_) {}
    if (!tok || !navigator.onLine) return;
    lastPing = Date.now();
    const body = { app: "camp", view: activeView(), state: document.hidden ? "away" : "active", ...extra };
    if (!opened && !extra.state) { body.event = "open"; }
    try {
      await fetch(SYNC_API_URL + "/auth/presence", { method: "POST", keepalive: !!extra.keepalive, headers: { "Content-Type": "application/json", "X-Device-Id": syncDeviceId(), "Authorization": "Bearer " + tok }, body: JSON.stringify(body), cache: "no-store" });
      if (body.event === "open") opened = true;
    } catch (_) {}
  }
  function startPresence() {
    clearInterval(pingTimer);
    pingTimer = setInterval(() => { if (!document.hidden && Date.now() - lastPing > 19000) ping(); }, 5000);
    document.addEventListener("visibilitychange", () => { if (document.hidden) ping({ state: "away", keepalive: true }); else ping(); });
    window.addEventListener("pagehide", () => ping({ state: "away", keepalive: true }));
  }
  const origShow = window.showView;
  if (typeof origShow === "function") {
    window.showView = function (id) {
      if (typeof viewAllowed === "function" && !viewAllowed(id)) { say("هذا القسم غير متاح لحسابك"); return; }
      const r = origShow.apply(this, arguments);
      if (Date.now() - lastPing > 3000) setTimeout(() => ping(), 300);
      return r;
    };
  }
  window.mooodViewRenders = Object.assign(window.mooodViewRenders || {}, { usersAdmin: renderUsers, approvals: renderApprovals, myRequests: renderMine });
  window.mooodRoleChanged = function (r) { paintManagerBar(); if (r === "manager" && !mine.items.length) api("/manager/requests", { method: "GET" }).then(m => window.mooodManagerRequests(m)).catch(() => {}); };
  window.mooodPresencePing = ping;
  startPresence();
  // The first ping waits until the user is signed in.
  const waitLogin = setInterval(() => { let t = ""; try { t = authSessionToken(); } catch (_) {} if (t && document.getElementById("displayLoginOverlay")?.hidden !== false) { clearInterval(waitLogin); ping(); } }, 1500);
  /* ---------- No permission to print: a formal notice, and a request to the main account ---------- */
  window.mooodNoPrint = async function () {
    if (document.querySelector(".mo-np")) return;
    try { window.mooodTrail?.("print_denied"); } catch (_) {}
    const m = document.createElement("div"); m.className = "mo-np"; m.setAttribute("role", "alertdialog"); m.setAttribute("aria-modal", "true");
    m.innerHTML = `<div class="mo-np-box"><div class="mo-np-top"><div class="mo-np-ic">${svg("lock")}</div><h3>لا تملك صلاحية الطباعة</h3></div>
      <div class="mo-np-body"><p>عذراً، لا تملك صلاحية طباعة الكشوفات أو تصديرها أو عرض نتائجها للطباعة.</p><p>هذه العملية تتطلب إذناً مسبقاً من إدارة المخيم.</p><div class="mo-np-st"></div></div>
      <div class="mo-np-foot"><button type="button" class="go" data-np="ask">طلب إذن الطباعة</button><button type="button" data-np="close">إغلاق</button></div></div>`;
    document.body.appendChild(m);
    const st = m.querySelector(".mo-np-st"), ask = m.querySelector('[data-np="ask"]');
    const pending = t => { st.innerHTML = `<span class="mo-np-state">${svg("clock")} طلبك ${t ? "مُرسل منذ " + esc(new Date(t).toLocaleString("ar-EG-u-nu-latn", { dateStyle: "short", timeStyle: "short" })) : "مُرسل"} — بانتظار موافقة الإدارة</span>`; ask.disabled = true; ask.textContent = "تم إرسال الطلب"; };
    m.addEventListener("click", async e => {
      const b = e.target.closest("[data-np]");
      if (e.target === m || b?.dataset.np === "close") { m.remove(); return; }
      if (b?.dataset.np !== "ask") return;
      ask.disabled = true; ask.textContent = "جارٍ الإرسال...";
      try {
        const r = await api("/auth/print-request", { method: "POST", body: "{}" });
        if (r.canPrint) { m.remove(); say("لديك إذن الطباعة الآن، أعد المحاولة"); return; }
        pending(r.requestedAt); try { window.mooodTrail?.("print_request"); } catch (_) {} say("تم إرسال طلب إذن الطباعة للإدارة");
      } catch (err) { ask.disabled = false; ask.textContent = "طلب إذن الطباعة"; say(err.message || "تعذر إرسال الطلب، تحقق من الاتصال"); }
    });
    try { const r = await api("/auth/print-request", { method: "GET" }); if (r.pending) pending(r.requestedAt); } catch (_) {}
  };
  window.mooodPrintChanged = function (allowed) {
    document.querySelector(".mo-np")?.remove();
    say(allowed ? "تمت الموافقة على طلبك: يمكنك الآن طباعة الكشوفات" : "تم إيقاف صلاحية الطباعة لحسابك من الإدارة");
  };
})();
