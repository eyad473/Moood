/* Detailed user trail.
   On every account other than the main one: records the sections opened (and those refused),
   clicks, searches, choices, modals, messages shown, printing and print refusals, and sends them
   in small batches. On the main account: the "تتبع مفصّل" panel that tells each user's story. */
(function () {
  "use strict";
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const clean = (v, n = 80) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
  const role = () => { try { return currentAccountRole(); } catch (_) { return ""; } };
  const token = () => { try { return authSessionToken(); } catch (_) { return ""; } };
  const signedIn = () => !!token() && document.getElementById("displayLoginOverlay")?.hidden !== false;
  const activeView = () => document.querySelector(".view.active")?.id || "";
  const ICONS = {"view": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><polygon points=\"16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76\"/>", "ban": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"m4.9 4.9 14.2 14.2\"/>", "click": "<path d=\"M9 9l5 12 1.8-5.2L21 14Z\"/><path d=\"M7.2 2.2 8 5.1\"/><path d=\"m5.1 8-2.9-.8\"/><path d=\"M14 4.1 12 6\"/><path d=\"m6 12-1.9 2\"/>", "pen": "<path d=\"M12 20h9\"/><path d=\"M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z\"/>", "search": "<circle cx=\"11\" cy=\"11\" r=\"8\"/><path d=\"m21 21-4.3-4.3\"/>", "window": "<rect x=\"2\" y=\"4\" width=\"20\" height=\"16\" rx=\"2\"/><path d=\"M2 9h20\"/>", "message": "<path d=\"M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z\"/>", "printer": "<path d=\"M6 9V2h12v7\"/><path d=\"M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2\"/><rect x=\"6\" y=\"14\" width=\"12\" height=\"8\"/>", "lock": "<rect x=\"3\" y=\"11\" width=\"18\" height=\"11\" rx=\"2\"/><path d=\"M7 11V7a5 5 0 0 1 10 0v4\"/>", "send": "<path d=\"m22 2-7 20-4-9-9-4Z\"/><path d=\"M22 2 11 13\"/>", "pause": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M10 15V9\"/><path d=\"M14 15V9\"/>", "play": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><polygon points=\"10 8 16 12 10 16 10 8\"/>", "power": "<path d=\"M12 2v10\"/><path d=\"M18.4 6.6a9 9 0 1 1-12.77.04\"/>", "eye": "<path d=\"M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/>", "clock": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M12 6v6l4 2\"/>", "dot": "<circle cx=\"12\" cy=\"12\" r=\"3\"/>"};
  const svg = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ICONS.dot}</svg>`;
  const QKEY = "aboreiban_trail_queue_v1";

  const VIEW_NAMES = { dashboard: "الرئيسية", familySearch: "البحث الشامل", families: "إدارة العائلات", records: "السجلات", sectors: "قواطع المخيم", campMap: "خريطة المخيم", distributions: "إدارة التوزيعات", areaDelegates: "مناديب المناطق", classified: "الكشوفات المصنفة", campFund: "صندوق المخيم", campAssets: "صندوق الأمانات", aidLookup: "استعلام أسماء المساعدات", officialDocs: "الإصدارات الرسمية", familyIntake: "طلبات تسجيل الأسر", familyUpdates: "طلبات تحديث بيانات الأسر", supportInbox: "طلبات الدعم الفني", waBot: "واتساب الآلي", whatsapp: "واتساب العائلات", loginLog: "سجل دخول الأهالي", trash: "سلة المهملات", offlineChanges: "التعديلات المعلقة", syncCenter: "مركز المزامنة", settings: "الإعدادات", usersAdmin: "المستخدمون والصلاحيات", approvals: "الطلبات والموافقات", myRequests: "طلباتي" };
  const viewName = v => VIEW_NAMES[v] || v || "";

  /* ================= Recording (non-main accounts) ================= */
  let queue = [];
  try { queue = JSON.parse(localStorage.getItem(QKEY) || "[]"); if (!Array.isArray(queue)) queue = []; } catch (_) { queue = []; }
  let last = null;
  function record(type, label = "", detail = "", view) {
    if (role() === "admin") return;
    const e = { at: Date.now(), type, view: view ?? activeView(), label: clean(label, 160), detail: clean(detail, 300) };
    // the same click or message twice within a second is one event
    if (last && last.type === e.type && last.label === e.label && last.detail === e.detail && e.at - last.at < 1000) return;
    last = e; queue.push(e);
    if (queue.length > 600) queue = queue.slice(-600);
    save();
  }
  function save() { try { localStorage.setItem(QKEY, JSON.stringify(queue)); } catch (_) {} }
  let flushing = false;
  async function flush(keepalive = false) {
    if (flushing || !queue.length || !signedIn() || !navigator.onLine) return;
    if (role() === "admin") { queue = []; save(); return; }
    flushing = true;
    const batch = queue.slice(0, 150);
    try {
      const r = await fetch(SYNC_API_URL + "/auth/trail", { method: "POST", keepalive, cache: "no-store", headers: { "Content-Type": "application/json", "X-Device-Id": syncDeviceId(), "Authorization": "Bearer " + token() }, body: JSON.stringify({ app: "camp", events: batch }) });
      if (r.ok || r.status === 400) { queue = queue.slice(batch.length); save(); }
    } catch (_) {} finally { flushing = false; }
  }
  window.mooodTrail = record;
  setInterval(() => flush(), 6000);
  window.addEventListener("pagehide", () => flush(true));

  // sections opened, and sections refused (accounts-admin.js refuses them before this wrapper runs)
  const prevShow = window.showView;
  if (typeof prevShow === "function") {
    window.showView = function (id) {
      const allowed = typeof viewAllowed !== "function" || viewAllowed(id);
      const before = activeView();
      const r = prevShow.apply(this, arguments);
      if (!allowed) record("blocked", viewName(id), "", before);
      else if (id && id !== before) record("view", viewName(id), "", id);
      return r;
    };
  }
  // messages shown on the screen
  if (typeof window.toast === "function") {
    const prevToast = window.toast;
    window.toast = function (msg) { try { if (signedIn()) record("notice", msg); } catch (_) {} return prevToast.apply(this, arguments); };
  }
  function contextOf(el) {
    const modal = el.closest(".modal,.ua-modal,.mo-np,[role=dialog]");
    const mt = modal?.querySelector(".modalhead b,.ua-sheet-head b,h3,h2")?.textContent;
    const row = el.closest("tr,article,li,.card,.family-card,.fam-card");
    let rt = "";
    if (row && row !== el) { const c = row.querySelector("b,strong,h3,h4,td:nth-child(2),td"); rt = c && !c.contains(el) ? c.textContent : ""; }
    return [mt ? "في نافذة «" + clean(mt, 50) + "»" : "", rt ? "«" + clean(rt, 60) + "»" : ""].filter(Boolean).join(" · ");
  }
  function labelOf(el) {
    return clean(el.getAttribute("aria-label") || el.getAttribute("title") || el.textContent || el.value || el.getAttribute("data-act") || "", 70);
  }
  document.addEventListener("click", e => {
    if (!signedIn() || role() === "admin") return;
    const el = e.target.closest?.("button,a,[role=button],[role=tab],[data-view],[data-drawer-view],[data-mobile-view],summary,.chip,[onclick],input[type=checkbox],input[type=radio]");
    if (!el || el.matches("input[type=text],input[type=search]")) return;
    if (el.matches("input[type=checkbox],input[type=radio]")) return; // reported by "change" with the choice
    const label = labelOf(el); if (!label) return;
    record("click", label, contextOf(el));
  }, true);
  function fieldLabel(el) {
    const byFor = el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)?.textContent;
    const wrap = el.closest("label")?.childNodes?.[0]?.textContent || el.closest(".field")?.querySelector("label")?.textContent;
    return clean(byFor || wrap || el.getAttribute("aria-label") || el.placeholder || el.name || el.id || "حقل", 60);
  }
  const isSearch = el => el.type === "search" || /search|query|^q$|filter/i.test(el.id || "") || /بحث|ابحث/.test((el.placeholder || "") + " " + (el.getAttribute("aria-label") || "") + " " + fieldLabel(el));
  const searchTimers = new WeakMap();
  document.addEventListener("input", e => {
    const el = e.target; if (!signedIn() || role() === "admin" || !el.matches?.("input,textarea") || !isSearch(el)) return;
    clearTimeout(searchTimers.get(el));
    searchTimers.set(el, setTimeout(() => { const v = clean(el.value, 80); if (v) record("search", v, fieldLabel(el)); }, 1300));
  }, true);
  document.addEventListener("change", e => {
    const el = e.target; if (!signedIn() || role() === "admin" || !el.matches?.("input,select,textarea")) return;
    if (el.type === "password" || el.type === "hidden" || isSearch(el)) return;
    let v;
    if (el.tagName === "SELECT") v = clean(el.selectedOptions?.[0]?.textContent || el.value, 80);
    else if (el.type === "checkbox") v = el.checked ? "تفعيل" : "إلغاء";
    else if (el.type === "radio") { if (!el.checked) return; v = clean(el.closest("label")?.textContent || el.value, 80); }
    else if (el.type === "file") v = el.files?.length ? `${el.files.length} ملف` : "";
    else v = clean(el.value, 80);
    record("input", fieldLabel(el), v);
  }, true);
  // windows opened (family details, forms, ...)
  new MutationObserver(list => {
    if (!signedIn() || role() === "admin") return;
    for (const m of list) {
      const t = m.target;
      if (t.classList?.contains("modal") && t.classList.contains("show") && !(m.oldValue || "").includes("show")) {
        const title = t.querySelector(".modalhead b,.modalhead h3,h2,h3")?.textContent;
        if (title) record("modal", title);
      }
    }
  }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["class"], attributeOldValue: true });
  document.addEventListener("visibilitychange", () => { if (!signedIn()) return; if (document.hidden) { record("away", "خرج من البرنامج مؤقتاً"); flush(true); } else record("back", "رجع إلى البرنامج"); });
  let openedOnce = false;
  setInterval(() => { if (!openedOnce && signedIn() && role() && role() !== "admin") { openedOnce = true; record("open", "فتح البرنامج", "", activeView()); } }, 1500);

  /* ================= The main account's panel ================= */
  const KIND = {
    view: { ic: "view", c: "view", t: e => `دخل قسم «${e.label}»` },
    blocked: { ic: "ban", c: "bad", t: e => `حاول فتح «${e.label}» — مُنع، القسم غير متاح له` },
    click: { ic: "click", c: "click", t: e => `نقر «${e.label}»` },
    input: { ic: "pen", c: "input", t: e => `اختار في «${e.label}»: ${e.detail || "—"}` },
    search: { ic: "search", c: "search", t: e => `بحث عن «${e.label}»` },
    modal: { ic: "window", c: "modal", t: e => `فتح نافذة «${e.label}»` },
    notice: { ic: "message", c: "msg", t: e => `ظهرت له رسالة: ${e.label}` },
    print: { ic: "printer", c: "ok", t: e => `طبع أو صدّر كشفاً${e.label ? ": «" + e.label + "»" : ""}` },
    print_denied: { ic: "lock", c: "bad", t: () => "حاول طباعة أو تصدير كشف — مُنع لعدم وجود إذن" },
    print_request: { ic: "send", c: "warn", t: () => "أرسل طلب إذن الطباعة" },
    away: { ic: "pause", c: "muted", t: () => "خرج من البرنامج مؤقتاً (صغّر الشاشة أو فتح تطبيقاً آخر)" },
    back: { ic: "play", c: "muted", t: () => "رجع إلى البرنامج" },
    open: { ic: "power", c: "view", t: () => "فتح البرنامج" }
  };
  const FILTERS = [["", "الكل"], ["view", "التنقل"], ["click", "النقرات"], ["search", "البحث والاختيارات"], ["bad", "المحاولات الممنوعة"], ["print", "الطباعة"], ["notice", "الرسائل"]];
  const inFilter = (e, f) => !f || (f === "bad" ? (e.type === "blocked" || e.type === "print_denied") : f === "search" ? (e.type === "search" || e.type === "input") : f === "print" ? e.type.startsWith("print") : f === "view" ? ["view", "modal", "open", "away", "back"].includes(e.type) : e.type === f);
  const st = { id: 0, items: [], filter: "", summary: new Map(), timer: 0, lastId: 0, serverTime: Date.now(), skew: 0 };
  const api = (p, o = {}) => window.authFetch(p, o);
  const fmtTime = t => new Date(t).toLocaleTimeString("ar-EG-u-nu-latn", { hour: "numeric", minute: "2-digit", second: "2-digit" });
  const fmtDay = t => { const d = new Date(t), n = new Date(); const y = new Date(n - 86400000); return d.toDateString() === n.toDateString() ? "اليوم" : d.toDateString() === y.toDateString() ? "أمس" : d.toLocaleDateString("ar-EG-u-nu-latn", { weekday: "long", day: "numeric", month: "long" }); };
  const dur = ms => { const m = Math.round(ms / 60000); if (m < 1) return "أقل من دقيقة"; if (m < 60) return m === 1 ? "دقيقة" : m === 2 ? "دقيقتان" : m <= 10 ? `${m} دقائق` : `${m} دقيقة`; const h = Math.floor(m / 60), r = m % 60; return `${h} ساعة${r ? " و" + r + " د" : ""}`; };
  const ago = t => { const d = Math.max(0, Date.now() + st.skew - t); if (d < 60000) return "الآن"; return "منذ " + dur(d); };

  function analyse(items) {
    // time spent in each section: until the next section, a pause, or 20 minutes without any event
    const asc = [...items].sort((a, b) => a.at - b.at || a.id - b.id), time = new Map(), visits = new Map();
    let cur = null, since = 0, prev = 0;
    for (const e of asc) {
      if (cur && prev) time.set(cur, (time.get(cur) || 0) + Math.min(e.at - prev, 20 * 60000));
      if (e.type === "view" || e.type === "open") { cur = e.label && e.type === "view" ? e.label : viewName(e.view) || cur; since = e.at; if (e.type === "view") visits.set(e.label, (visits.get(e.label) || 0) + 1); }
      if (e.type === "away") cur = null; else if (e.type === "back") cur = viewName(e.view) || cur;
      prev = e.at;
    }
    const day = Date.now() - 86400000, today = items.filter(e => e.at > day);
    return { time, visits, today: today.length, refused: today.filter(e => e.type === "blocked" || e.type === "print_denied").length, clicks: today.filter(e => e.type === "click").length, searches: today.filter(e => e.type === "search").length, active: [...time.values()].reduce((a, b) => a + b, 0) };
  }
  function nowLine(a, items) {
    const sess = (a.sessions || []).find(s => s.lastSeenAt && Date.now() + st.skew - s.lastSeenAt < 60000 && s.state !== "away");
    if (sess) return `<span class="ut-live"><i></i>متصل الآن</span> يتصفح «${esc(viewName(sess.view) || sess.appName)}» على ${esc(sess.device || "")}`;
    const l = items[0];
    return l ? `<span class="ut-off"><i></i>غير متصل</span> آخر حركة ${esc(ago(l.at))}: ${esc(KIND[l.type]?.t(l) || "")}` : `<span class="ut-off"><i></i>غير متصل</span> لا توجد حركة مسجلة بعد`;
  }
  function paint(root, list) {
    const a = list.find(x => x.id === st.id);
    const people = list.filter(x => x.role !== "admin").map(x => {
      const sm = st.summary.get(x.id), on = (x.sessions || []).some(s => s.lastSeenAt && Date.now() + st.skew - s.lastSeenAt < 60000 && s.state !== "away");
      return `<button type="button" class="ut-person ${x.id === st.id ? "on" : ""}" data-ut-user="${x.id}"><span class="ut-av ${on ? "live" : ""}">${esc((x.fullName || x.username).trim().split(/\s+/).slice(0, 2).map(w => w[0]).join(""))}<i></i></span><span class="ut-pn"><b>${esc(x.fullName)}</b><small>${x.role === "manager" ? "مدير المخيم" : "حساب عرض"}${sm ? ` · ${sm.today} حركة اليوم` : ""}</small></span>${sm?.refused ? `<span class="ut-badge" title="محاولات ممنوعة اليوم">${sm.refused}</span>` : ""}</button>`;
    }).join("") || `<div class="ua-empty">لا يوجد مستخدمون.</div>`;
    let main;
    if (!a) main = `<div class="ut-pick"><div class="ut-pick-ic">${svg("eye")}</div><b>اختر مستخدماً</b><p>تظهر قصة كل ما فعله بالتفصيل: الأقسام التي دخلها وكم بقي فيها، كل نقرة وبحث واختيار، الرسائل التي ظهرت له، وكل محاولة لفتح شيء غير مسموح له.</p></div>`;
    else {
      const an = analyse(st.items);
      const top = [...an.time.entries()].sort((x, y) => y[1] - x[1]).slice(0, 6), max = top[0]?.[1] || 1;
      const shown = st.items.filter(e => inFilter(e, st.filter));
      let html = "", day = "", lastView = "";
      for (const e of shown) {
        const d = fmtDay(e.at); if (d !== day) { day = d; lastView = ""; html += `<div class="ut-day"><span>${esc(d)}</span></div>`; }
        const k = KIND[e.type] || { ic: "dot", c: "muted", t: x => x.label };
        const where = e.type !== "view" && e.view && viewName(e.view) !== lastView ? `<span class="ut-where">في ${esc(viewName(e.view))}</span>` : "";
        if (e.type === "view") lastView = e.label; else if (e.view) lastView = viewName(e.view);
        html += `<div class="ut-ev ${k.c}"><time>${esc(fmtTime(e.at))}</time><span class="ut-ic">${svg(k.ic)}</span><div class="ut-tx"><p>${esc(k.t(e))}</p>${e.type !== "input" && e.detail ? `<small>${esc(e.detail)}</small>` : ""}${where}</div></div>`;
      }
      main = `<div class="ut-head"><div class="ut-av big">${esc((a.fullName || "").trim().split(/\s+/).slice(0, 2).map(w => w[0]).join(""))}</div><div><h3>${esc(a.fullName)}</h3><small dir="ltr">${esc(a.username)}</small> <span class="ua-role ${a.role === "manager" ? "mgr" : ""}">${a.role === "manager" ? "مدير المخيم" : "حساب عرض"}</span><p class="ut-now">${nowLine(a, st.items)}</p></div></div>
        <div class="ut-tiles"><div><b>${an.today}</b><span>حركة خلال ٢٤ ساعة</span></div><div><b>${dur(an.active)}</b><span>وقت التصفح الفعلي</span></div><div><b>${an.clicks}</b><span>نقرة</span></div><div><b>${an.searches}</b><span>عملية بحث</span></div><div class="${an.refused ? "bad" : ""}"><b>${an.refused}</b><span>محاولة ممنوعة</span></div></div>
        ${top.length ? `<div class="ut-bars"><h4>أين قضى وقته</h4>${top.map(([n, t]) => `<div class="ut-bar"><span>${esc(n)}</span><div><i style="width:${Math.max(4, Math.round(t / max * 100))}%"></i></div><b>${esc(dur(t))}</b><small>${an.visits.get(n) || 0} زيارة</small></div>`).join("")}</div>` : ""}
        <div class="ut-filters">${FILTERS.map(([v, l]) => `<button type="button" data-ut-f="${v}" class="${st.filter === v ? "on" : ""}">${l}</button>`).join("")}</div>
        <div class="ut-feed">${html || `<div class="ua-empty">لا توجد حركة مطابقة.</div>`}</div>
        ${st.items.length >= 400 ? `<div class="ut-more"><button type="button" class="ua-btn" data-ut-more>عرض أقدم</button></div>` : ""}`;
    }
    root.innerHTML = `<div class="ut-wrap"><aside class="ut-people"><div class="ut-people-h"><b>المستخدمون</b><span class="ua-live"><span></span>مباشر</span></div>${people}</aside><section class="ut-main">${main}</section></div>`;
  }
  async function loadSummary() {
    const r = await api("/admin/trail", { method: "GET" });
    st.skew = Number(r.serverTime || Date.now()) - Date.now();
    st.summary = new Map((r.summary || []).map(x => [x.accountId, x]));
  }
  async function loadItems(more = false) {
    if (!st.id) { st.items = []; return; }
    if (more) { const oldest = st.items[st.items.length - 1]?.id || 0; const r = await api(`/admin/trail?accountId=${st.id}&before=${oldest}&limit=400`, { method: "GET" }); st.items = st.items.concat(r.items || []); return; }
    if (st.lastId && st.items.length) { const r = await api(`/admin/trail?accountId=${st.id}&after=${st.lastId}&limit=400`, { method: "GET" }); st.items = (r.items || []).concat(st.items); }
    else { const r = await api(`/admin/trail?accountId=${st.id}&limit=400`, { method: "GET" }); st.items = r.items || []; }
    st.lastId = st.items[0]?.id || st.lastId;
  }
  window.mooodTrailPanel = {
    async render(body, list, pickId) {
      if (pickId !== undefined && Number(pickId) !== st.id) { st.id = Number(pickId) || 0; st.items = []; st.lastId = 0; }
      if (!body.querySelector(".ut-wrap")) body.innerHTML = `<div class="ua-empty">جارٍ تحميل التتبع...</div>`;
      try { await Promise.all([loadSummary(), loadItems()]); } catch (e) { body.innerHTML = `<div class="ua-empty err">${esc(e.message || "تعذر تحميل التتبع")}</div>`; return; }
      const sc = body.querySelector(".ut-feed")?.scrollTop || 0;
      paint(body, list);
      const f = body.querySelector(".ut-feed"); if (f) f.scrollTop = sc;
      if (!body.dataset.utBound) {
        body.dataset.utBound = "1";
        body.addEventListener("click", async e => {
          const u = e.target.closest("[data-ut-user]"), f = e.target.closest("[data-ut-f]"), m = e.target.closest("[data-ut-more]");
          const lst = window.mooodUsersList?.() || list;
          if (u) { st.id = Number(u.dataset.utUser); st.items = []; st.lastId = 0; st.filter = ""; await this.render(body, lst); }
          else if (f) { st.filter = f.dataset.utF; paint(body, lst); }
          else if (m) { m.disabled = true; try { await loadItems(true); } catch (_) {} paint(body, lst); }
        });
      }
    },
    async refresh(body, list) { if (body.querySelector(".ut-wrap")) await this.render(body, list); }
  };
})();
