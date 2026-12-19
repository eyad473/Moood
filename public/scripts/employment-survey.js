const API = "/api/employment-survey/";
const ADMIN = new URLSearchParams(location.search).has("admin");
if (ADMIN) document.body.classList.add("admin");
const CONTACT = "aboreiban-employment-link";
const root = document.getElementById("content");
const message = document.getElementById("message");
const statusLabels = {
  gaza:"موظف حكومة غزة", ramallah:"موظف حكومة رام الله", international:"موظف مؤسسة دولية",
  local:"موظف مؤسسة أو جمعية محلية", private:"موظف قطاع خاص", daily:"عامل بأجر يومي",
  business:"صاحب مشروع أو تجارة", self:"يعمل لحسابه الخاص", retired:"متقاعد",
  stopped:"كان يعمل وتوقف", unemployed:"لا يعمل", deceased:"متوفى", unknown:"غير معلوم", other:"أخرى",
};
const incomeLabels = { full:"كامل ومنتظم", partial:"جزئي", irregular:"متقطع", suspended:"متوقف", variable:"دخل غير ثابت", unknown:"غير معلوم" };
const incomeStatuses = new Set("gaza ramallah international local private daily business self retired other".split(" "));
const notice = (value, warning = false) => {
  message.textContent = value;
  message.toggleAttribute("data-warning", warning);
};
const element = (tag, content) => {
  const el = document.createElement(tag);
  if (content != null) el.textContent = content;
  return el;
};
function button(label, handler, secondary = false) {
  const el = element("button", label);
  el.type = "button";
  if (secondary) el.className = "secondary";
  el.onclick = handler;
  return el;
}
function select(label, choices, current, onChange) {
  const field = element("label", label);
  const input = element("select");
  input.add(new Option("اختر", ""));
  for (const [value,text] of Object.entries(choices)) input.add(new Option(text,value));
  input.value = current || "";
  input.onchange = () => onChange(input.value);
  field.append(input);
  return field;
}
let db;
function openDatabase() {
  return new Promise((resolve,reject) => {
    const request = indexedDB.open("moood-employment-survey-v1", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("records");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
function store(key, value) {
  return new Promise((resolve,reject) => {
    const tx = db.transaction("records", value === undefined ? "readonly" : "readwrite", { durability: "strict" });
    const request = value === undefined ? tx.objectStore("records").get(key) : tx.objectStore("records").put(value,key);
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = tx.onerror = () => reject(tx.error || request.error);
  });
}
async function api(route, token, payload) {
  const res = await fetch(API + route, {
    method: payload === undefined ? "GET" : "POST",
    headers: { Authorization: "Bearer " + token, ...(payload === undefined ? {} : { "Content-Type": "application/json" }) },
    body: payload === undefined ? undefined : JSON.stringify(payload),
    cache:"no-store", signal:AbortSignal.timeout(12_000),
  });
  const data = await res.json();
  if (!res.ok && !(res.status === 409 && data.record)) throw Object.assign(new Error(data.error || "تعذّر الاتصال"), { status: res.status });
  return data;
}
let token, key, state, syncing = false;
let writes = Promise.resolve();
function change(apply) {
  const commit = async () => {
    const next = (await store(key)) || structuredClone(state);
    apply(next);
    await store(key,next);
    state = next;
  };
  const work = writes.then(() => navigator.locks ? navigator.locks.request(key, commit) : commit());
  writes = work.catch(() => {});
  return work;
}
function valid(record) { return record?.status && (record.status !== "other" || record.detail.trim()); }
function paint() {
  const family = state.families[state.position];
  const r = state.reviews[family.id];
  const current = state.drafts[family.id] || r || {status:"",income:"",detail:""};
  const saved = Object.keys(state.reviews).length;
  const pending = Object.values(state.reviews).filter(item => item.pending).length;
  const panel = element("section");
  panel.className = "review-panel";
  const heading = element("div");
  heading.className = "family-heading";
  const reviewer = element("p",state.reviewer.name);
  reviewer.className = "muted";
  const count = element("p","الأسرة " + family.seq + " من " + state.families.length + " · " + saved + " تقييماً محفوظاً");
  count.className = "muted";
  const progress = element("progress");
  progress.setAttribute("aria-label","التقييمات المحفوظة");
  progress.max = state.families.length;
  progress.value = saved;
  heading.append(reviewer,element("h2",family.name),count,progress);
  const body = element("div");
  body.className = "review-body";
  body.append(select("الحالة الوظيفية",statusLabels,current.status,async status => {
    if (!status) return paint();
    await edit(family.id,{status,income:incomeStatuses.has(status) && incomeStatuses.has(current.status) ? current.income : "",detail:status === "other" ? current.detail : ""},true);
  }));
  if (incomeStatuses.has(current.status)) {
    const income = select("انتظام الدخل (اختياري)",incomeLabels,current.income,
      value => edit(family.id,{...current,income:value},false));
    body.append(income);
  }
  if (current.status === "other") {
    const label = element("label","طبيعة العمل");
    const input = element("input");
    input.value = current.detail;
    input.maxLength = 160;
    input.oninput = () => edit(family.id,{...current,detail:input.value},false);
    label.append(input);
    body.append(label);
  }
  const actions = element("div");
  actions.className = "actions";
  const prior = button("السابقة",() => move(-1),true);
  prior.disabled = state.position === 0;
  const next = button("التالية",() => move(1));
  next.disabled = state.position === state.families.length - 1;
  actions.append(prior,next);
  body.append(actions);
  if (r?.conflict) {
    const conflict = element("div");
    conflict.className = "conflict";
    conflict.append(element("p","تم تعديل هذه الأسرة من جهاز آخر. الحالة هناك: " + statusLabels[r.conflict.status]));
    conflict.append(button("اعتماد نسخة الجهاز الآخر",async () => {
      await change(s => {s.reviews[family.id] = s.reviews[family.id].conflict;delete s.drafts[family.id];});
      paint();
    },true),button("إرسال تقييمي الحالي",async () => {
      await change(s => {const item=s.reviews[family.id];item.rev=item.conflict.rev;delete item.conflict;item.mutation=crypto.randomUUID();});
      paint();
      synchronize();
    },true));
    body.append(conflict);
  }
  const connection = element("p", pending ? pending + " بانتظار المزامنة" : "لا توجد تعديلات بانتظار المزامنة");
  connection.id = "survey-sync-count";
  connection.className = "sync-caption";
  const sync = element("div");
  sync.className = "sync-strip";
  sync.append(connection,button("مزامنة الآن",synchronize,true));
  body.append(sync);
  panel.append(heading,body);
  root.replaceChildren(panel);
}
async function edit(family, input, redraw) {
  try {
    await change(s => {
      const previous = s.reviews[family];
      const { status, income, detail } = input;
      if (!valid(input)) {
        s.drafts[family] = { status, income, detail };
        return;
      }
      delete s.drafts[family];
      s.reviews[family] = { family,status,income,detail,rev:previous?.rev || 0,mutation:crypto.randomUUID(),pending:true,conflict:previous?.conflict };
    });
    if (redraw) paint();
    notice("تم الحفظ على هذا الجهاز");
    if (valid(input)) synchronize();
  } catch { notice("تعذّر الحفظ على الجهاز. أعد المحاولة قبل المغادرة.",true); }
}
async function move(offset) {
  try {
    await change(s => { s.position = Math.max(0,Math.min(s.families.length - 1,s.position + offset)); });
    paint();
  } catch { notice("تعذّر حفظ مكان التوقف",true); }
}
async function synchronize() {
  if (syncing || !state || !navigator.onLine) return;
  syncing = true;
  try {
    await writes;
    for (const family of Object.keys(state.reviews)) {
      while (state.reviews[family]?.pending && !state.reviews[family]?.conflict) {
        const {status,income,detail,rev,mutation} = state.reviews[family];
        const {record} = await api("work",token,{family,status,income,detail,rev,mutation});
        await change(s => {
          const local = s.reviews[family];
          if (record.mutation !== mutation) local.conflict = record;
          else if (local.mutation === mutation) s.reviews[family] = record;
          else local.rev = record.rev;
        });
      }
    }
    const pending = Object.values(state.reviews).filter(r => r.pending);
    const count = document.getElementById("survey-sync-count");
    if (count) count.textContent = pending.length ? pending.length + " بانتظار المزامنة" : "لا توجد تعديلات بانتظار المزامنة";
    if (pending.some(r => r.conflict)) {
      notice("توجد تقييمات تحتاج مراجعة اختلاف بين جهازين",true);
      const focused = document.activeElement;
      if (!focused || !["INPUT","SELECT"].includes(focused.tagName)) paint();
    } else notice("تمت المزامنة مع الإدارة");
  } catch (e) { notice(e.status === 401 ? "رمز الدخول توقف. اطلب من المدير رابطاً صالحاً. تم الاحتفاظ بالتعديلات المحلية." : "المزامنة مؤجلة. تقييماتك محفوظة على الجهاز.",true); }
  finally { syncing = false; }
}
async function runReviewer() {
  db = await openDatabase();
  const fragment = new URLSearchParams(location.hash.slice(1)).get("key");
  if (fragment && !/^[a-f\d]{64}$/.test(fragment)) { notice("رابط العضو غير صالح",true); return; }
  token = fragment || await store(CONTACT);
  if (!token) { notice("افتح الرابط الخاص الذي أرسله لك مدير المخيم");return; }
  key = "review:" + token;
  const previousToken = await store(CONTACT);
  state = await store(key);
  if (!state && navigator.onLine) {
    const server = await api("work",token);
    if (previousToken && previousToken !== token) {
      const old = await store("review:" + previousToken);
      if (old?.reviewer.id === server.reviewer.id) state = old;
    }
    if (!state) {
      const reviews = Object.fromEntries(server.reviews.map(r => [r.family,r]));
      const first = server.families.findIndex(f => !reviews[f.id]);
      state = { reviewer:server.reviewer, families:server.families, reviews, drafts:{}, position:Math.max(0,first) };
    }
    await store(key,state);
  }
  if (!state) { notice("افتح رابطك أول مرة وأنت متصل لتنزيل كشف الأسر",true); return; }
  await store(CONTACT,token);
  if (fragment) history.replaceState(null,"",location.pathname + location.search);
  try { await navigator.storage?.persist?.(); } catch {}
  paint();
  addEventListener("online",synchronize);
  addEventListener("offline",() => notice("بدون إنترنت. التقييمات تُحفظ على الجهاز."));
  addEventListener("visibilitychange",() => {if (!document.hidden) synchronize();});
  setInterval(() => {if (!document.hidden && Object.values(state.reviews).some(r => r.pending && !r.conflict)) synchronize();},20_000);
  if (navigator.onLine) synchronize();
  else notice("بدون إنترنت. التقييمات تُحفظ على الجهاز.");
}
function adminToken() {
  try { return JSON.parse(localStorage.getItem("aboreiban_display_session_v52"))?.token; }
  catch { return null; }
}
async function showRosterSetup(overview, session) {
  root.replaceChildren(overview);
  notice("جارٍ قراءة سجل MOOD...");
  const { candidates, target } = await api("admin/roster",session);
  notice("");
  overview.append(element("p", "الأسر المسجلة داخل المخيم في MOOD: " + candidates.length));
  if (candidates.length < target) {
    overview.append(element("p","المسح يحتاج إلى " + target + " أسرة. راجع أسماء أرباب الأسر وتصنيف «داخل المخيم» في سجل MOOD."),
      button("إعادة قراءة سجل MOOD",() => runAdmin().catch(showError),true));
    return;
  }
  const selected = new Set(candidates.length === target ? candidates.map(r => r.selection) : []);
  const nameGrid = element("div");
  nameGrid.className = "name-grid";
  const names = Array.from({length:6},(_,i) => {
    const label = element("label","اسم العضو " + (i + 1));
    const input = element("input");
    input.autocomplete = "off";
    input.maxLength = 180;
    label.append(input);
    nameGrid.append(label);
    return input;
  });
  const total = element("p");
  const list = element("div");
  list.className = "roster-options";
  const search = element("input");
  search.placeholder = "ابحث باسم رب الأسرة";
  search.setAttribute("aria-label",search.placeholder);
  const activate = button("اعتماد كشف MOOD",async () => {
    const reviewers = names.map((input,i) => ({ id:"r"+(i+1), name:input.value.trim() }));
    if (reviewers.some(r => !r.name) || new Set(reviewers.map(r => r.name)).size !== 6) {
      notice("أدخل أسماء الأعضاء الستة دون تكرار",true);
      return;
    }
    activate.disabled = true;
    try {
      await api("admin/initialize",session,{selected:[...selected],reviewers});
      await runAdmin();
    } catch (error) {
      notice(error.message,true);
      activate.disabled = selected.size !== target;
    }
  });
  const updateCount = () => {
    total.textContent = "المختار: " + selected.size + " من " + target;
    activate.disabled = selected.size !== target;
  };
  const normalize = (value) => value.replace(/[أإآٱ]/g,"ا").replace(/[ً-ْـ]/g,"").trim();
  function renderList() {
    list.replaceChildren();
    for (const r of candidates.filter(item => normalize(item.name).includes(normalize(search.value)))) {
      const label = element("label",r.name);
      const input = element("input");
      input.type = "checkbox";
      input.checked = selected.has(r.selection);
      input.onchange = () => {
        if (input.checked && selected.size >= target) {
          input.checked = false;
          notice("وصلت إلى " + target + " أسرة. ألغِ اختيار أسرة أولاً إذا أردت استبدالها.",true);
          return;
        }
        if (input.checked) selected.add(r.selection);
        else selected.delete(r.selection);
        notice("");
        updateCount();
      };
      label.prepend(input);
      list.append(label);
    }
  }
  search.oninput = renderList;
  const details = element("details");
  details.append(element("summary","مراجعة أسماء الأسر واختيارها"),search,list);
  details.open = candidates.length !== target;
  overview.append(nameGrid,total,details,activate);
  renderList();
  updateCount();
}
async function runAdmin() {
  const session = adminToken();
  if (!session) {
    const link = element("a","افتح MOOD وسجّل الدخول كمدير");
    link.href = "./";
    root.replaceChildren(link);
    return;
  }
  const dashboard = await api("admin",session);
  notice("");
  const overview = element("section");
  const title = element("h2","متابعة تقييمات الفريق");
  overview.append(title);
  if (!dashboard.families.length) {
    await showRosterSetup(overview,session);
    return;
  }
  overview.className = "team";
  title.remove();
  const heading = element("div");
  heading.className = "section-heading";
  const tools = element("div");
  tools.className = "report-tools";
  const exportButton = button("تنزيل Excel للطباعة",async () => {
    if (typeof window.mooodCanPrint === "function" && !window.mooodCanPrint()) { window.mooodNoPrint?.(); return; }
    exportButton.disabled = true;
    exportButton.textContent = "جارٍ تجهيز Excel…";
    try {
      const [{ downloadExcel }, latest] = await Promise.all([
        import("./employment-survey-excel.js?v=2"),
        api("admin",session),
      ]);
      await downloadExcel(latest,statusLabels,incomeLabels);
      notice("تم تجهيز ملف Excel لأحدث التقييمات المستلمة.");
    } catch (error) {
      notice(error.message || "تعذّر تنزيل ملف Excel.",true);
    } finally {
      exportButton.disabled = false;
      exportButton.textContent = "تنزيل Excel للطباعة";
    }
  });
  tools.append(exportButton,button("تحديث النتائج",() => runAdmin().catch(showError),true));
  heading.append(title,tools);
  const metrics = element("div");
  metrics.className = "metrics";
  for (const [label,value] of [["الأسر",dashboard.families.length],["الأعضاء",dashboard.reviewers.length],["التقييمات المستلمة",dashboard.reviews.length]]) {
    const metric = element("div");
    metric.className = "metric";
    metric.append(element("strong",value),element("span",label));
    metrics.append(metric);
  }
  const total = element("p",dashboard.reviews.length + " من " + (dashboard.families.length * dashboard.reviewers.length) + " تقييماً مستلماً");
  total.className = "muted";
  overview.append(heading,metrics,total);
  const reviewers = Object.fromEntries(dashboard.reviewers.map(r => [r.id,r.name]));
  const families = Object.fromEntries(dashboard.families.map(f => [f.id,f.name]));
  for (const r of dashboard.reviewers) {
    const line = element("div");
    line.className = "reviewer";
    const count = dashboard.reviews.filter(item => item.reviewer === r.id).length;
    const progress = element("progress");
    progress.max = dashboard.families.length;
    progress.value = count;
    progress.setAttribute("aria-label","تقييمات " + r.name);
    const summary = element("div");
    summary.className = "reviewer-progress";
    summary.append(element("p",r.name + " · " + count + "/" + dashboard.families.length),progress);
    line.append(summary);
    let linked = !!r.linked;
    const generate = button(linked ? "إصدار رابط بديل" : "إصدار رابط العضو",async () => {
      if (linked && !confirm("إصدار رابط جديد يوقف الرابط القديم. متابعة؟")) return;
      generate.disabled = true;
      try {
        const result = await api("admin/link",session,{id:r.id});
        const url = new URL(location.pathname,location.origin);
        url.hash = "key=" + result.token;
        const field = element("input");
        field.readOnly = true;
        field.value = url.href;
        field.setAttribute("aria-label","رابط العضو");
        const copy = button("نسخ الرابط",async () => {
          try { await navigator.clipboard.writeText(field.value);notice("تم نسخ الرابط"); }
          catch { field.select();notice("حدّد الرابط وانسخه"); }
        },true);
        line.querySelector(".actions")?.remove();
        const actions = element("div");
        actions.className = "actions";
        actions.append(field,copy);
        line.append(actions);
        linked = true;
        generate.textContent = "إصدار رابط بديل";
      } catch (error) { showError(error); }
      finally { generate.disabled = false; }
    },true);
    line.append(generate);
    overview.append(line);
  }
  const activity = element("section");
  activity.append(element("h2","آخر التقييمات والتعديلات المستلمة"));
  const list = element("ul");
  list.className = "result-list";
  for (const r of dashboard.reviews.slice(0,20)) {
    const updated = new Date(r.updated).toLocaleString("ar-PS-u-nu-latn");
    list.append(element("li",updated + " · " + reviewers[r.reviewer] + " · " + families[r.family] + " · " + statusLabels[r.status] + (r.income ? " · " + incomeLabels[r.income] : "")));
  }
  activity.append(list.childNodes.length ? list : element("p","لا توجد تقييمات مستلمة"));
  const compare = element("section");
  const table = element("ul");
  table.className = "result-list";
  const workByFamily = new Map();
  for (const r of dashboard.reviews) {
    if (!workByFamily.has(r.family)) workByFamily.set(r.family, []);
    workByFamily.get(r.family).push(r);
  }
  function showFamily(id) {
    table.replaceChildren();
    const values = workByFamily.get(id) || [];
    for (const r of dashboard.reviewers) {
      const entry = values.find(value => value.reviewer === r.id);
      table.append(element("li", r.name + " · " + (entry ? statusLabels[entry.status] + (entry.income ? " · " + incomeLabels[entry.income] : "") + (entry.detail ? " · " + entry.detail : "") : "لم يرسل بعد")));
    }
  }
  compare.append(element("h2","مقارنة تقييمات الأسرة"),
    select("رب الأسرة",families,dashboard.families[0].id,showFamily),table);
  showFamily(dashboard.families[0].id);
  const grid = element("div");
  grid.className = "admin-grid";
  const secondary = element("div");
  secondary.className = "admin-secondary";
  secondary.append(activity,compare);
  grid.append(overview,secondary);
  root.replaceChildren(grid);
}
function showError(error) {
  notice(error.status === 403 ? "افتح MOOD وسجّل الدخول بحساب المدير ثم ارجع إلى هذه الصفحة." : error.message || "تعذّر فتح المسح",true);
}
if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js?v=98").catch(() => {});
(ADMIN ? runAdmin() : runReviewer()).catch(showError);
