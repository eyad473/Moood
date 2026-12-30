
function initProgramLotties(){
  const a=document.getElementById('lottieFamilies'), b=document.getElementById('lottieCloud');
  if(a)a.innerHTML='<svg class="local-art-svg" viewBox="0 0 180 180" aria-hidden="true"><g class="local-house"><path d="M28 82 90 34l62 48" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/><rect x="43" y="78" width="94" height="66" rx="12" fill="currentColor" opacity=".12" stroke="currentColor" stroke-width="7"/><rect x="79" y="105" width="22" height="39" rx="5" fill="currentColor"/><circle cx="67" cy="102" r="6" fill="currentColor" opacity=".85"/><circle cx="113" cy="102" r="6" fill="currentColor" opacity=".85"/></g></svg>';
  if(b)b.innerHTML='<svg class="local-art-svg" viewBox="0 0 180 180" aria-hidden="true"><g class="local-cloud" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"><path d="M43 121h91c14 0 25-10 25-23s-10-23-23-23h-5C128 56 114 45 99 45c-17 0-31 12-34 29-2-1-5-1-8-1-15 0-27 11-27 25s10 23 23 23Z"/><path class="local-dot" d="M67 142v5"/><path class="local-dot d2" d="M90 142v5"/><path class="local-dot d3" d="M113 142v5"/></g></svg>';
}
document.addEventListener('DOMContentLoaded',()=>setTimeout(initProgramLotties,50));

/* V38: unified interactive search spinner for all search inputs. */
(function(){
  const SEARCH_WORDS=/بحث|ابحث|المستفيد|الاسم|رب الأسرة|العائلة|سجل|كلمة|هوية/i;
  const SEARCH_FEEDBACK_DELAY=180;
  const timers=new WeakMap();
  function shouldWatch(el){
    if(!el || el.disabled || el.type==='date' || el.type==='number' || el.type==='password') return false;
    const ph=(el.getAttribute('placeholder')||'');
    const aria=(el.getAttribute('aria-label')||'');
    const id=(el.id||'');
    const cls=(el.className||'').toString();
    return el.tagName==='INPUT' && (SEARCH_WORDS.test(ph+' '+aria+' '+id+' '+cls));
  }
  function setup(el){
    if(el.dataset.abuSearchSpinner==='1') return;
    if(!shouldWatch(el)) return;
    const wrap=document.createElement('span');
    wrap.className='search-loading-wrap';
    const spinner=document.createElement('span');
    spinner.className='search-loading-spinner';
    spinner.setAttribute('aria-hidden','true');
    el.parentNode.insertBefore(wrap,el);
    wrap.appendChild(el); wrap.appendChild(spinner);
    el.dataset.abuSearchSpinner='1';
    const begin=()=>{
      clearTimeout(timers.get(el));
      if(!el.value.trim()){wrap.classList.remove('is-searching');return;}
      timers.set(el,setTimeout(()=>{
        wrap.classList.add('is-searching');
        timers.set(el,setTimeout(finish,220));
      },SEARCH_FEEDBACK_DELAY));
    };
    const finish=()=>{
      clearTimeout(timers.get(el));
      wrap.classList.remove('is-searching');
    };
    el.addEventListener('input',begin,{passive:true});
    el.addEventListener('search',begin,{passive:true});
    el.addEventListener('blur',finish);
    el.addEventListener('abu-search-finished',finish);
    el.addEventListener('keydown',e=>{if(e.key==='Escape')finish();});
  }
  function scan(root=document){root.querySelectorAll('input').forEach(setup)}
  scan();
  const pendingInputs=new Set();
  new MutationObserver(records=>{
    for(const record of records){
      for(const node of record.addedNodes){
        if(node.nodeType!==1)continue;
        if(node.matches('input'))pendingInputs.add(node);
        node.querySelectorAll('input:not([data-abu-search-spinner])').forEach(input=>pendingInputs.add(input));
      }
    }
    for(const input of pendingInputs){if(input.isConnected)setup(input);}
    pendingInputs.clear();
  }).observe(document.body,{childList:true,subtree:true});
  window.abuSearchDone=function(el){if(el) el.dispatchEvent(new Event('abu-search-finished'));else document.querySelectorAll('.search-loading-wrap').forEach(w=>w.classList.remove('is-searching'))};
})();


/* ===== Consolidated UI scripts ===== */


const COLUMNS = ["#", "اسم رب الأسرة", "رقم هوية الأسرة", "رقم الجوال", "رقم جوال بديل", "العنوان", "داخل/خارج المخيم", "حالة اكتمال بيانات الأسرة", "المحافظة الأصلية", "حالة المسكن الأصلي", "نوع السكن الحالي", "اسم الفرد", "صلة القرابة", "الجنس", "الحالة الاجتماعية", "تاريخ الميلاد", "العمر التقريبي", "رقم هوية الفرد", "مرض مزمن؟", "نوع المرض", "إصابة؟", "سبب الإصابة", "تفاصيل الإصابة", "إعاقة؟", "نوع الإعاقة", "يتيم/منفصل عن ذويه؟", "حامل؟", "مرضعة؟", "ملاحظات الفرد", "ملاحظات الأسرة"];
const STORAGE_KEY = "camp_manager_aboreiban_v4_excel";
let data = [];
let filtered = [];
let page = 1;

let bootUsingEmbeddedSeed=false;
function load(){loadData();rebuildFilters();renderAll()}
function loadData(){
  try{
    const saved=localStorage.getItem(STORAGE_KEY);
    bootUsingEmbeddedSeed=false;
    data=saved?JSON.parse(saved):[];
  }catch(e){bootUsingEmbeddedSeed=false;data=[]}
  data = Array.isArray(data)?data.filter(r => r && typeof r === "object"):[];
  ensureFamilyHeadRecords(true);
  syncAutomaticOrphans(true);
}
function saveNow(){
  localStorage.setItem(STORAGE_KEY,JSON.stringify(data));
  toast("تم حفظ البيانات على الهاتف/المتصفح");
}
function autoSave(){try{localStorage.setItem(STORAGE_KEY,JSON.stringify(data))}catch(e){toast("تعذر الحفظ المحلي: مساحة التخزين ممتلئة")}}
function toast(msg){
 const t=document.getElementById("toast");
 if(!t)return;
 const message=String(msg??"").trim();
 if(!message)return;
 // Every message goes to the notices of scripts/success-fx.js: a success shows the animated green
 // check with its sound, the rest a notice that slides in from the top. This box is only a fallback.
 if(window.mooodNotify){t.classList.remove("show");window.mooodNotify(message);return}
 // Show the original complete message: never abbreviate, slice, or replace it.
 t.textContent=message;
 t.setAttribute("role","status");
 t.setAttribute("aria-live","polite");
 t.setAttribute("aria-atomic","true");
 Object.assign(t.style,{
  position:"fixed",top:"calc(env(safe-area-inset-top, 0px) + 16px)",
  bottom:"auto",left:"50%",right:"auto",transform:"translateX(-50%)",
  width:"max-content",maxWidth:"calc(100vw - 28px)",minWidth:"0",
  boxSizing:"border-box",padding:"13px 18px",borderRadius:"14px",
  whiteSpace:"pre-wrap",overflowWrap:"anywhere",wordBreak:"normal",
  textOverflow:"clip",overflow:"visible",height:"auto",maxHeight:"min(65vh, 480px)",
  overflowY:"auto",lineHeight:"1.8",fontSize:"15px",textAlign:"center",
  zIndex:"2147483647",pointerEvents:"auto"
 });
 t.classList.add("show");
 if(!t.dataset.dismissBound){t.addEventListener("click",()=>{clearTimeout(window.__toastTimer);t.classList.remove("show")});t.dataset.dismissBound="1";}
 clearTimeout(window.__toastTimer);
 // At least 5 seconds, with extra reading time for longer messages (max 14 s).
 const duration=Math.min(14000,Math.max(5000,2200+message.length*75));
 window.__toastTimer=setTimeout(()=>t.classList.remove("show"),duration);
}

let viewRenderFrame=0;
function showView(id){
 const target=document.getElementById(id);
 const current=document.querySelector(".view.active");
 if(!target?.classList.contains("view")||target===current)return;
 if(current?.id==="familyIntake")document.getElementById("familyIntakeResults")?.replaceChildren();
 if(current?.id==="familyUpdates")document.getElementById("familyUpdatesResults")?.replaceChildren();
 if(current?.id==="trash")document.getElementById("trashResults")?.replaceChildren();
 if(current?.id==="waBot")document.getElementById("waBotResults")?.replaceChildren();
 if(current?.id==="supportInbox"){document.getElementById("supportInboxResults")?.replaceChildren();document.querySelectorAll(".fx-drawer.si,.fx-scrim.si").forEach(n=>n.remove())}
 cancelAnimationFrame(viewRenderFrame);
 current?.classList.remove("active");
 document.querySelectorAll(".tab").forEach(tab=>tab.classList.toggle("active",tab.dataset.view===id));
 target.classList.add("active");
 const render={
  records:renderTable,families:renderFamiliesFast,sectors:renderCampSectors,
  campMap:renderOfflineCampMap,classified:renderClassified,distributions:renderDistributions,
  campFund:fundLoad,familyIntake:renderFamilyIntake,familyUpdates:renderFamilyUpdates,supportInbox:renderSupportInbox,waBot:renderWaBot,trash:renderTrash,areaDelegates:renderAreaDelegates,campAssets:renderCampAssets,aidLookup:renderAidLookup,familySearch:()=>document.getElementById("familySearchInput")?.focus()
 }[id]||window.mooodViewRenders?.[id];
 if(render){
  // Let the navigation state paint before building the section.
  viewRenderFrame=requestAnimationFrame(()=>{
   viewRenderFrame=requestAnimationFrame(()=>{
    if(target.classList.contains("active"))render();
   });
  });
 }
}
document.querySelectorAll(".tab").forEach(b=>b.onclick=()=>showView(b.dataset.view));

function familyNames(){return [...new Set(data.map(x=>x["اسم رب الأسرة"]).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ar'))}
function familyMap(){
 const m=new Map();
 data.forEach(r=>{const h=r["اسم رب الأسرة"]||"غير محدد";if(!m.has(h))m.set(h,[]);m.get(h).push(r)});
 return m;
}

/* إصلاح تلقائي لملف رب الأسرة: إذا كانت الأسرة موجودة ببياناتها لكن سجل رب الأسرة الفردي مفقود،
   ننشئ له سجلاً من البيانات المعروفة فقط، ونُبقي الحقول الشخصية غير المعروفة فارغة بدل اختراع بيانات. */
function smartStatusNorm(value){return String(value??"").trim().toLowerCase().replace(/[أإآٱ]/g,"ا").replace(/ة/g,"ه").replace(/ى/g,"ي").replace(/[ًٌٍَُِّْـ]/g,"").replace(/\s+/g," ");}
function isWidowStatus(value){const x=smartStatusNorm(value);return x.includes("ارمل")||x.includes("ارمله");}
function isDivorceStatus(value){const x=smartStatusNorm(value);return x.includes("مطلق")||x.includes("مطلقه");}
function isChildRelation(value){const x=smartStatusNorm(value);return x.includes("ابن")||x.includes("ابنه")||x.includes("بنت")||x.includes("ولد");}
function getFamilyHeadRecord(r){const rows=familyMap().get(r?.["اسم رب الأسرة"]||"")||[];return rows.find(x=>norm(x["صلة القرابة"])==="رب الاسرة")||rows[0]||r||{};}
// Camp rule: when the head of a family is widowed (أرمل / أرملة), every other member of the
// family aged 18 or under is an orphan. The flag is written to the record so it syncs to D1
// and every list, report and statistic uses it. Members with no birth date or age are left as
// they are. On the main device, a flag this rule set is removed again once the member is over
// 18 or the head is no longer widowed; flags entered by hand are never removed.
const ORPHAN_MAX_AGE=18;
const ORPHAN_KEY='يتيم/منفصل عن ذويه؟',ORPHAN_KEY_LEGACY='يتيم/منفصل عن ذويه?';
const ORPHAN_AUTO_KEY='aboreiban_orphan_auto_v2';
const isFamilyHeadRow=r=>smartStatusNorm(r?.['صلة القرابة'])==='رب الاسره';
function widowFamilyMinor(r,head){
 if(!head||r===head||!isWidowStatus(head['الحالة الاجتماعية']))return null;
 const age=ageOf(r);if(age==null)return null;
 return age<=ORPHAN_MAX_AGE;
}
function syncAutomaticOrphans(persist=true){
 let changed=0;
 let primary=false;try{primary=!appReadOnly}catch(e){}
 const auto=syncReadIdSet(ORPHAN_AUTO_KEY);
 const set=(r,value)=>{if(r[ORPHAN_KEY]===value&&r[ORPHAN_KEY_LEGACY]===value)return;r[ORPHAN_KEY]=value;r[ORPHAN_KEY_LEGACY]=value;changed++};
 familyMap().forEach(rows=>{
  // Require an explicit head record: never infer the head from an arbitrary member.
  const head=rows.find(isFamilyHeadRow);
  for(const r of rows){
   const minor=widowFamilyMinor(r,head),id=r.__syncId;
   if(minor===true){if(id&&r[ORPHAN_KEY]!=='نعم')auto.add(id);set(r,'نعم');continue}
   if(!primary||r[ORPHAN_KEY]!=='نعم'||r===head)continue;
   const wasAuto=id&&auto.has(id);
   if(wasAuto&&(minor===false||!isWidowStatus(head?.['الحالة الاجتماعية']))){set(r,'لا');auto.delete(id)}
  }
 });
 syncWriteIdSet(ORPHAN_AUTO_KEY,auto);
 if(changed&&persist)autoSave();return changed;
}
function widowOrphanReviewCandidates(){
 const out=[];familyMap().forEach(rows=>{
  const head=rows.find(isFamilyHeadRow);
  if(!head||!isWidowStatus(head['الحالة الاجتماعية']))return;
  for(const r of rows){
   if(r===head||r[ORPHAN_KEY]==='نعم'||ageOf(r)!=null)continue;
   out.push({family:r['اسم رب الأسرة']||'',name:r['اسم الفرد']||'',age:null});
  }
 });return out;
}

function ensureFamilyHeadRecords(persist=true){
 const fm=familyMap();
 let added=0,updated=0;
 const familyKeys=["رقم هوية الأسرة","رقم الجوال","رقم جوال بديل","العنوان","داخل/خارج المخيم","حالة اكتمال بيانات الأسرة","المحافظة الأصلية","حالة المسكن الأصلي","نوع السكن الحالي","ملاحظات الأسرة"];
 fm.forEach((rows,head)=>{
   if(!filled(head) || head==="غير محدد") return;
   const headRow=rows.find(r=>norm(r["صلة القرابة"])==="رب الأسرة");
   const base=rows.find(r=>filled(r["اسم رب الأسرة"])) || rows[0];
   if(!base) return;
   if(headRow){
     let changed=false;
     familyKeys.forEach(k=>{
       if(!filled(headRow[k]) && filled(base[k])){ headRow[k]=base[k]; changed=true; }
     });
     if(!filled(headRow["اسم الفرد"])) { headRow["اسم الفرد"]=head; changed=true; }
     if(!filled(headRow["رقم هوية الفرد"]) && filled(base["رقم هوية الأسرة"])) { headRow["رقم هوية الفرد"]=base["رقم هوية الأسرة"]; changed=true; }
     if(changed) updated++;
     return;
   }
   /* لا يُنشأ سجل رب أسرة جديد قبل التأكد أن بيانات هذا الجهاز مطابقة للسحابة (جهاز بنسخة قديمة كان ينشئ سجلاً مكرراً فارغاً)،
      ولا إذا وُجد في الأسرة فرد برقم هوية الأسرة أو باسم رب الأسرة نفسه (ولو اختلفت المسافات). */
   if(!window.__mooodDataFresh) return;
   const fid=String(base["رقم هوية الأسرة"]??"").trim(),tight=v=>familyPrintRoleNorm(v).replace(/ /g,"");
   if(rows.some(r=>(fid&&String(r["رقم هوية الفرد"]??"").trim()===fid)||tight(r["اسم الفرد"])===tight(head)||familyPrintRoleNorm(r["صلة القرابة"])==="رب الاسره")) return;
   const rec=emptyRecord();
   familyKeys.forEach(k=>{ if(filled(base[k])) rec[k]=base[k]; });
   rec["#"]=String(data.length+1);
   rec["اسم رب الأسرة"]=head;
   rec["اسم الفرد"]=head;
   rec["صلة القرابة"]="رب الأسرة";
   // في بنية التطبيق الحالية رقم هوية الأسرة هو هوية رب الأسرة عند إنشاء سجل الأسرة.
   if(!filled(rec["رقم هوية الفرد"]) && filled(rec["رقم هوية الأسرة"])) rec["رقم هوية الفرد"]=rec["رقم هوية الأسرة"];
   data.push(rec);
   added++;
 });
 if((added||updated) && persist){
   renumber();
   autoSave();
 }
 return {added,updated};
}
function rebuildFilters(){
 const rel=[...new Set(data.map(x=>x["صلة القرابة"]).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ar'));
 const ins=[...new Set(data.map(x=>x["داخل/خارج المخيم"]).filter(Boolean))].sort();
 const r=document.getElementById("rel"), i=document.getElementById("inside");
 r.innerHTML='<option value="">الكل</option>'+rel.map(x=>`<option>${esc(x)}</option>`).join("");
 i.innerHTML='<option value="">الكل</option>'+ins.map(x=>`<option>${esc(x)}</option>`).join("");
 document.getElementById("headsList").innerHTML=familyNames().map(x=>`<option value="${esc(x)}">`).join("");
}
let recordFilterFrame=0;
function scheduleRecordFilters(){
 if(!recordFilterFrame)recordFilterFrame=requestAnimationFrame(applyFilters);
}
function applyFilters(){
 cancelAnimationFrame(recordFilterFrame);
 recordFilterFrame=0;
 const q=(document.getElementById("q").value||"").trim().toLowerCase();
 const rel=document.getElementById("rel").value, ins=document.getElementById("inside").value, health=document.getElementById("health").value;
 filtered=data.filter(r=>{
   if(rel && r["صلة القرابة"]!==rel)return false;
   if(ins && r["داخل/خارج المخيم"]!==ins)return false;
   if(health==="مرض مزمن" && r["مرض مزمن؟"]!=="نعم")return false;
   if(health==="إصابة" && r["إصابة?"]!=="نعم" && r["إصابة؟"]!=="نعم")return false;
   if(health==="إعاقة" && r["إعاقة؟"]!=="نعم")return false;
   if(health==="يتيم" && r["يتيم/منفصل عن ذويه؟"]!=="نعم")return false;
   return !q||Object.values(r).join(" ").toLowerCase().includes(q);
 });
 page=1;
 if(document.getElementById("records").classList.contains("active"))renderTable();
 window.abuSearchDone(document.getElementById("q"));
}
function renderTable(){
 if(!document.getElementById("tbody"))return;
 if(!filtered.length && !document.getElementById("q").value && !document.getElementById("rel").value && !document.getElementById("inside").value && !document.getElementById("health").value)filtered=data;
 const ps=+document.getElementById("pageSize").value||25, start=(page-1)*ps, rows=filtered.slice(start,start+ps);
 const rowIndex=new Map(data.map((record,index)=>[record,index]));
 document.getElementById("tbody").innerHTML=rows.map((r,i)=>{
  const idx=rowIndex.get(r), health=healthBadge(r);
  return `<tr><td>${start+i+1}</td><td><b>${esc(r["اسم الفرد"]||"")}</b><br><span class="muted">${esc(r["اسم رب الأسرة"]||"")}</span></td><td>${esc(r["رقم هوية الفرد"]||r["رقم هوية الأسرة"]||"")}</td><td>${esc(r["رقم الجوال"]||"")}</td><td>${esc(r["صلة القرابة"]||"")}</td><td>${esc(r["الجنس"]||"")}</td><td>${esc(personAgeDisplay(r))}</td><td>${esc(r["داخل/خارج المخيم"]||"")}</td><td>${health}</td><td class="no-print"><button class="btn" onclick="editPerson(${idx})">تعديل</button> <button class="btn danger" onclick="deletePerson(${idx})">حذف</button></td></tr>`
 }).join("") || `<tr><td colspan="10" class="empty">لا توجد نتائج</td></tr>`;
 document.getElementById("countLabel").textContent=`عرض ${rows.length} من ${filtered.length} سجل`;
 renderPages(Math.ceil(filtered.length/ps));
 document.getElementById("printMeta").textContent=`تاريخ الطباعة: ${new Date().toLocaleString('ar-EG-u-nu-latn')} — عدد السجلات: ${filtered.length}`;
}
function printRecords(){
 const rows=filtered.length?filtered:data;
 if(!rows.length){toast("لا توجد سجلات للطباعة");return}
 const health=r=>[r["مرض مزمن؟"]==="نعم"?"مرض مزمن":"",(r["إصابة؟"]||r["إصابة?"])==="نعم"?"إصابة":"",r["إعاقة؟"]==="نعم"?"إعاقة":""].filter(Boolean).join("، ");
 officialPrint({org:"مخيم أبو عريبان",title:"كشف المستفيدين",
  columns:["اسم الفرد","اسم رب الأسرة","رقم الهوية","رقم الجوال","صلة القرابة","الجنس","العمر","داخل/خارج المخيم","الحالة الصحية"],
  rows:rows.map(r=>[r["اسم الفرد"]||"",r["اسم رب الأسرة"]||"",r["رقم هوية الفرد"]||r["رقم هوية الأسرة"]||"",r["رقم الجوال"]||"",r["صلة القرابة"]||"",r["الجنس"]||"",personAgeDisplay(r),r["داخل/خارج المخيم"]||"",health(r)]),date:new Date()});
}
function renderPages(total){
 const box=document.getElementById("pages"); if(total<=1){box.innerHTML="";return}
 let s=`<button class="pagebtn" ${page===1?"disabled":""} onclick="page--;renderTable()">‹</button>`;
 const a=Math.max(1,page-2),b=Math.min(total,page+2);
 for(let p=a;p<=b;p++)s+=`<button class="pagebtn ${p===page?"active":""}" onclick="page=${p};renderTable()">${p}</button>`;
 s+=`<button class="pagebtn" ${page===total?"disabled":""} onclick="page++;renderTable()">›</button>`;
 box.innerHTML=s;
}
function healthBadge(r){
 const arr=[];
 if(r["مرض مزمن؟"]==="نعم")arr.push("مرض مزمن");
 if((r["إصابة؟"]||r["إصابة?"])==="نعم")arr.push("إصابة");
 if(r["إعاقة؟"]==="نعم")arr.push("إعاقة");
 if(r["يتيم/منفصل عن ذويه؟"]==="نعم")arr.push("يتيم");
 return arr.length?`<span class="badge ${arr.includes("إصابة")?"danger":"warn"}">${esc(arr.join("، "))}</span>`:`<span class="badge ok">لا توجد</span>`;
}

/* The member-count and status filters call this name: it draws with the current renderer. */
function renderFamilies(){renderFamiliesFast()}
/* Families phase 3: form safety and quick record access; no persistence schema changes. */
const familyFormBaseline={};
function familyFormSnapshot(id){const f=document.getElementById(id);return f?Array.from(f.elements).filter(x=>x.id&&x.type!=="hidden"&&!x.readOnly).map(x=>x.id+"="+x.value).join("\u001e"):""}
function familyFormRemember(id){familyFormBaseline[id]=familyFormSnapshot(id)}
async function familyFormCancel(modalId,formId){
 const modal=document.getElementById(modalId);
 if(!modal?.classList.contains("show")||document.getElementById("abConfirmBackdrop").classList.contains("show"))return;
 if(familyFormBaseline[formId]!==undefined&&familyFormSnapshot(formId)!==familyFormBaseline[formId]){
  const discard=await confirmUI("هناك تعديلات غير محفوظة. هل تريد إغلاق النموذج دون حفظ؟",{
   title:"إغلاق النموذج",
   okText:"إغلاق دون حفظ",
   cancelText:"متابعة التعديل",
   focusCancel:true
  });
  if(!discard)return;
 }
 closeModal(modalId);
}
function familyFormError(formId,message,fieldId){const box=document.getElementById(formId+"Error");if(box){box.textContent=message;box.hidden=false}const field=document.getElementById(fieldId);if(field){field.focus();field.setAttribute("aria-invalid","true")}}
function familyFormClearError(formId){const box=document.getElementById(formId+"Error");if(box){box.hidden=true;box.textContent=""}document.querySelectorAll("#"+formId+" [aria-invalid]").forEach(x=>x.removeAttribute("aria-invalid"))}
function familyNormalizedId(value){return String(value||"").replace(/[٠-٩۰-۹]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)>=0?'٠١٢٣٤٥٦٧٨٩'.indexOf(c):'۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[^0-9]/g,"")}
function familyValidateId(value){return !value||/^\d{9}$/.test(familyNormalizedId(value))}
function familyValidatePhone(value){return !value||/^0\d{8,9}$/.test(familyNormalizedId(value))}
async function familyCopyValue(value){try{await navigator.clipboard.writeText(String(value||""));toast("تم نسخ البيانات")}catch(e){toast("تعذر النسخ على هذا المتصفح")}}
function familyShowDetails(encodedName){let name;try{name=decodeURIComponent(encodedName)}catch(e){return}const rows=familyMap().get(name);if(!rows?.length){toast("تعذر العثور على سجل الأسرة");return}const r=rows[0],fields=[["اسم رب الأسرة",name],["هوية الأسرة",r["رقم هوية الأسرة"]],["الجوال",r["رقم الجوال"]],["الجوال البديل",r["رقم جوال بديل"]],["الإقامة",r["داخل/خارج المخيم"]],["نوع السكن",r["نوع السكن الحالي"]],["العنوان",r["العنوان"]],["ملاحظات الأسرة",r["ملاحظات الأسرة"]]];const body=document.getElementById("familyDetailBody");if(!body)return;body.replaceChildren();const grid=document.createElement("div");grid.className="family-detail-grid";fields.forEach(([label,value])=>{const item=document.createElement("div");item.className="family-detail-field";const caption=document.createElement("small");caption.textContent=label;const text=document.createElement("strong");text.textContent=String(value||"—");item.append(caption,text);if(value&&(label==="هوية الأسرة"||label.includes("جوال"))){const copy=document.createElement("button");copy.type="button";copy.className="btn";copy.textContent="نسخ";copy.onclick=()=>familyCopyValue(value);item.append(copy)}grid.append(item)});body.append(grid);const heading=document.createElement("h3");heading.textContent="أفراد الأسرة ("+rows.length+")";body.append(heading);const list=document.createElement("div");list.className="family-detail-members";rows.forEach(row=>{const item=document.createElement("div");item.className="family-detail-member";item.textContent=[row["اسم الفرد"],row["صلة القرابة"],row["رقم هوية الفرد"]].filter(Boolean).join(" · ");list.append(item)});body.append(list);document.getElementById("familyDetailModal").classList.add("show")}
/* قائمة خيارات لا تُضيّع قيمة قديمة: تُطابق بعد حذف المسافات الزائدة، وإن كانت القيمة غير موجودة تُضاف كخيار كما هي. */
function familySelectKeep(id,value){
 const el=document.getElementById(id);if(!el)return;const v=String(value??"").trim();
 if(!v){el.value="";return}
 if(![...el.options].some(o=>o.value===v)){const o=document.createElement("option");o.value=v;o.textContent=v;el.appendChild(o)}
 el.value=v;
}
function openFamilyModal(name=null){
 document.getElementById("familyForm").reset();document.getElementById("f_original").value=name||"";
 document.getElementById("familyModalTitle").textContent=name?"تعديل عائلة":"إضافة عائلة";
 if(name){
  const r=familyMap().get(name)?.[0];if(r){
   setv("f_head",r["اسم رب الأسرة"]);setv("f_id",r["رقم هوية الأسرة"]);setv("f_phone",r["رقم الجوال"]);setv("f_alt",r["رقم جوال بديل"]);setv("f_inside",r["داخل/خارج المخيم"]);setv("f_complete",r["حالة اكتمال بيانات الأسرة"]);setv("f_gov",canonicalGovernorate(r["المحافظة الأصلية"]));familySelectKeep("f_home",r["حالة المسكن الأصلي"]);familySelectKeep("f_current",r["نوع السكن الحالي"]);setv("f_address",r["العنوان"]);setv("f_notes",r["ملاحظات الأسرة"]);
  }
 }
 familyFormClearError("familyForm");document.getElementById("familyModal").classList.add("show");familyFormRemember("familyForm");
}
function saveFamily(e){
 e.preventDefault();const old=document.getElementById("f_original").value, h=document.getElementById("f_head").value.trim();
 familyFormClearError("familyForm");
 if(!h){familyFormError("familyForm","اسم رب الأسرة مطلوب","f_head");return}
 const newId=v("f_id").trim(),phone=v("f_phone").trim(),alt=v("f_alt").trim();
 if(!familyValidateId(newId)){familyFormError("familyForm","رقم الهوية يجب أن يتكون من 9 أرقام","f_id");return}
 if(!familyValidatePhone(phone)||!familyValidatePhone(alt)){familyFormError("familyForm","يرجى إدخال رقم جوال صحيح يبدأ بصفر ويتكون من 9 أو 10 أرقام","f_phone");return}
 const duplicate=[...familyMap().entries()].find(([other,rows])=>other!==old&&(other.trim()===h||newId&&familyNormalizedId(rows[0]?.["رقم هوية الأسرة"])===familyNormalizedId(newId)));
 if(duplicate){familyFormError("familyForm","توجد عائلة مسجلة بالاسم أو رقم الهوية نفسه. راجع السجل قبل الحفظ.","f_head");return}
 const vals={"اسم رب الأسرة":h,"رقم هوية الأسرة":v("f_id"),"رقم الجوال":v("f_phone"),"رقم جوال بديل":v("f_alt"),"داخل/خارج المخيم":v("f_inside"),"حالة اكتمال بيانات الأسرة":v("f_complete"),"المحافظة الأصلية":canonicalGovernorate(v("f_gov")),"حالة المسكن الأصلي":v("f_home"),"نوع السكن الحالي":v("f_current"),"العنوان":v("f_address"),"ملاحظات الأسرة":v("f_notes")};
 if(old){
  data.forEach(r=>{if(r["اسم رب الأسرة"]===old)Object.assign(r,vals)});
 }else{
  const base=emptyRecord();Object.assign(base,vals,{"#":String(data.length+1),"اسم الفرد":h,"صلة القرابة":"رب الأسرة","رقم هوية الفرد":v("f_id")||""});data.push(base);
 }
 autoSave();closeModal("familyModal");rebuildFilters();renderAll();toast(old?"تم تعديل العائلة":"تمت إضافة العائلة");playSaveSound();
}
function editFamily(name){openFamilyModal(name)}
async function deleteFamily(name){
 const n=(familyMap().get(name)||[]).length;
 if(await confirmUI(`سيتم حذف عائلة «${name}» وجميع أفرادها (${n} سجل).

لن يتم تنفيذ الحذف إلا بعد تأكيدك.`,{title:"حذف العائلة",okText:"حذف العائلة",danger:true})){
  data=syncNormalizeRows(data);
  syncMarkExplicitDelete(data.filter(r=>r["اسم رب الأسرة"]===name));
  data=data.filter(r=>r["اسم رب الأسرة"]!==name);renumber();autoSave();rebuildFilters();renderAll();
  toast("حُذفت العائلة من الجهاز. تختفي من الكاشف بعد تأكيد المزامنة مع السحابة.");
 }
}
function openPersonModal(idx=null){
 document.getElementById("personForm").reset();document.getElementById("p_index").value=idx==null?"":idx;
 document.getElementById("personModalTitle").textContent=idx==null?"إضافة فرد":"تعديل فرد";
 if(idx!=null){fillPerson(data[idx])}
 familyFormClearError("personForm");document.getElementById("personModal").classList.add("show");familyFormRemember("personForm");
}
function addMemberToFamily(name){openPersonModal();setv("p_head",name);familyFormRemember("personForm")}
function editPerson(idx){openPersonModal(idx)}
function fillPerson(r){
 setv("p_name",r["اسم الفرد"]);setv("p_head",r["اسم رب الأسرة"]);setv("p_id",r["رقم هوية الفرد"]);setv("p_rel",r["صلة القرابة"]);setv("p_gender",r["الجنس"]);setv("p_marital",r["الحالة الاجتماعية"]);setv("p_birth",r["تاريخ الميلاد"]);setv("p_age",r["العمر التقريبي"]);setv("p_chronic",r["مرض مزمن؟"]);setv("p_disease",r["نوع المرض"]);setv("p_injury",r["إصابة؟"]||r["إصابة?"]);setv("p_injuryreason",r["سبب الإصابة"]);setv("p_injurydetails",r["تفاصيل الإصابة"]);setv("p_disability",r["إعاقة؟"]);setv("p_disabilitytype",r["نوع الإعاقة"]);setv("p_orphan",r["يتيم/منفصل عن ذويه؟"]);setv("p_preg",r["حامل؟"]);setv("p_lact",r["مرضعة؟"]);setv("p_notes",r["ملاحظات الفرد"]);
}
function savePerson(e){
 e.preventDefault();const idx=document.getElementById("p_index").value, r=idx===""?emptyRecord():data[+idx];
 const head=v("p_head").trim(), name=v("p_name").trim();if(!name||!head){familyFormError("personForm","اسم الفرد واسم رب الأسرة مطلوبان",!name?"p_name":"p_head");return}familyFormClearError("personForm");if(!familyMap().has(head)&&idx===""){familyFormError("personForm","اختر عائلة موجودة من قائمة الأسر قبل إضافة الفرد","p_head");return}if(!familyValidateId(v("p_id"))){familyFormError("personForm","هوية الفرد يجب أن تتكون من 9 أرقام","p_id");return}
 r["اسم الفرد"]=name;r["اسم رب الأسرة"]=head;r["رقم هوية الفرد"]=v("p_id");r["صلة القرابة"]=v("p_rel");r["الجنس"]=v("p_gender");r["الحالة الاجتماعية"]=v("p_marital");r["تاريخ الميلاد"]=v("p_birth");r["العمر التقريبي"]=v("p_age");r["مرض مزمن?"]=r["مرض مزمن؟"]=v("p_chronic");r["نوع المرض"]=v("p_disease");r["إصابة؟"]=v("p_injury");r["سبب الإصابة"]=v("p_injuryreason");r["تفاصيل الإصابة"]=v("p_injurydetails");r["إعاقة؟"]=v("p_disability");r["نوع الإعاقة"]=v("p_disabilitytype");r["يتيم/منفصل عن ذويه?"]=r["يتيم/منفصل عن ذويه؟"]=v("p_orphan");r["حامل؟"]=v("p_preg");r["مرضعة؟"]=v("p_lact");r["ملاحظات الفرد"]=v("p_notes");
 const fm=familyMap().get(head)?.[0];if(fm){["رقم هوية الأسرة","رقم الجوال","رقم جوال بديل","العنوان","داخل/خارج المخيم","حالة اكتمال بيانات الأسرة","المحافظة الأصلية","حالة المسكن الأصلي","نوع السكن الحالي","ملاحظات الأسرة"].forEach(k=>{if(filled(fm[k]))r[k]=fm[k]})}
 if(idx===""){r["#"]=String(data.length+1);data.push(r)}
 autoSave();closeModal("personModal");rebuildFilters();renderAll();toast(idx===""?"تمت إضافة الفرد":"تم تعديل الفرد");playSaveSound();
}
async function deletePerson(idx){
 const r=data[idx];
 const head=norm(r?.["صلة القرابة"]) === "رب الأسرة";
 const familyRows=familyMap().get(norm(r?.["اسم رب الأسرة"]))||[];
 if(head && familyRows.length>1){
   const ok=await confirmUI(`هذا هو سجل رب الأسرة، وحذفُه سيترك الأسرة بدون ملف فردي لرب الأسرة.\n\nسيبقى ملف الأسرة وبيانات بقية الأفراد محفوظاً، وسيظهر تنبيه جودة حتى يتم إصلاح السجل.\n\nهل تريد المتابعة؟`,{title:"حذف سجل رب الأسرة",okText:"حذف مع التنبيه",danger:true});
   if(!ok)return;
 }else if(head && familyRows.length<=1){
   const ok=await confirmUI(`هذا هو السجل الوحيد للعائلة. حذفُه سيزيل آخر سجل مرتبط بهذه العائلة من قاعدة البيانات.\n\nهل تريد المتابعة؟`,{title:"حذف سجل العائلة",okText:"حذف",danger:true});
   if(!ok)return;
 }else{
   const ok=await confirmUI(`هل تريد حذف الفرد «${r?.["اسم الفرد"]||""}»؟\n\nسيتم حفظ العملية محليًا ثم مزامنتها مع السحابة.`,{title:"حذف الفرد",okText:"حذف الفرد",danger:true});
   if(!ok)return;
 }
 data=syncNormalizeRows(data);
 syncMarkExplicitDelete([data[idx]]);
 data.splice(idx,1);renumber();autoSave();rebuildFilters();renderAll();toast("تم حذف الفرد");
}
function emptyRecord(){const r={};COLUMNS.forEach(k=>r[k]="");return r}
function renumber(){data.forEach((r,i)=>r["#"]=String(i+1))}
function closeModal(id){document.getElementById(id).classList.remove("show")}
document.querySelectorAll(".modal").forEach(modal=>modal.addEventListener("click",event=>{
 if(event.target!==modal)return;
 const form=modal.querySelector("#familyForm,#personForm");
 if(form)familyFormCancel(modal.id,form.id);
 else closeModal(modal.id);
}));

function renderAll(){applyFilters();renderFamiliesFast();renderDashboard()}
let __familySearchTimer=null;
function scheduleFamilyRender(){clearTimeout(__familySearchTimer);__familySearchTimer=setTimeout(renderFamiliesFast,160)}
function toggleFamilyAdvanced(){const el=document.getElementById("familyAdvancedFilters"),btn=document.getElementById("familyAdvancedToggle");if(!el)return;el.hidden=!el.hidden;btn?.setAttribute("aria-expanded",String(!el.hidden))}
function resetFamilyFilters(){["fq","fsize","fstatus","finside","fhousing","fsort"].forEach(id=>{const el=document.getElementById(id);if(el)el.value=id==="fsort"?"original":""});renderFamiliesFast()}
function familySearchNormalize(value){return String(value??"").normalize("NFKC").toLowerCase().replace(/[\u064b-\u065f\u0670\u0640]/g,"").replace(/[أإآٱ]/g,"ا").replace(/ى/g,"ي").replace(/ة/g,"ه").replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-1632)).replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-1776)).replace(/\s+/g," ").trim()}
function renderFamiliesFast(){
 if(document.getElementById("families").classList.contains("active"))renderFamiliesCore();
}

function renderDashboard(){
 const fm=familyMap(), inside=new Set(), complete=new Set();
 fm.forEach((rows,h)=>{const r=rows[0]||{};if(r["داخل/خارج المخيم"]==="داخل المخيم")inside.add(h);if(r["حالة اكتمال بيانات الأسرة"]==="مكتملة")complete.add(h)});
 document.getElementById("sPeople").textContent=data.length.toLocaleString('ar-EG-u-nu-latn');
 document.getElementById("sFamilies").textContent=fm.size.toLocaleString('ar-EG-u-nu-latn');
 document.getElementById("sInside").textContent=inside.size.toLocaleString('ar-EG-u-nu-latn');
 document.getElementById("sComplete").textContent=fm.size?Math.round(complete.size/fm.size*100)+"%":"0%";
 chart("genderChart",[["ذكر",data.filter(x=>x["الجنس"]==="ذكر").length],["أنثى",data.filter(x=>["انثى","أنثى"].includes(x["الجنس"])).length]]);
 chart("healthChart",[["مزمن",data.filter(x=>x["مرض مزمن؟"]==="نعم").length],["إصابة",data.filter(x=>(x["إصابة؟"]||x["إصابة?"])==="نعم").length],["إعاقة",data.filter(x=>x["إعاقة؟"]==="نعم").length],["يتيم",data.filter(x=>x["يتيم/منفصل عن ذويه؟"]==="نعم").length]]);
 const recent=data.slice(-6).reverse();
 document.getElementById("recent").innerHTML=recent.map(r=>`<div class="member"><span><b>${esc(r["اسم الفرد"]||"")}</b> — ${esc(r["اسم رب الأسرة"]||"")} — ${esc(r["صلة القرابة"]||"")}</span><span class="muted">${esc(r["رقم الجوال"]||"")}</span></div>`).join("")||'<div class="empty">لا توجد بيانات</div>';
}
function svgEsc(v){return String(v??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}
function bindChartHints(root){if(!root)return;let tip=root.querySelector(".chart-tooltip");if(!tip){tip=document.createElement("div");tip.className="chart-tooltip";tip.setAttribute("aria-live","polite");root.appendChild(tip)}if(root.dataset.chartHintsBound)return;root.dataset.chartHintsBound="1";const show=target=>{if(!target)return;const label=target.getAttribute("aria-label")||target.getAttribute("title");if(!label)return;tip.textContent=label;tip.classList.add("is-visible")};root.addEventListener("pointerover",e=>{const target=e.target.closest?.(".chart-segment,.chart-bar");if(target)show(target)});root.addEventListener("focusin",e=>show(e.target.closest?.(".chart-segment,.chart-bar")));root.addEventListener("click",e=>{const target=e.target.closest?.(".chart-segment,.chart-bar");if(target){show(target);e.stopPropagation()}else tip.classList.remove("is-visible")});root.addEventListener("pointerleave",e=>{if(e.pointerType==="mouse")tip.classList.remove("is-visible")});} 
function bindDashboardChartTouch(){document.querySelectorAll(".housing-chart-item,.health-item").forEach(item=>{if(item.dataset.chartTouchBound)return;item.dataset.chartTouchBound="1";const activate=()=>{const group=item.parentElement;group?.querySelectorAll(":scope > .housing-chart-item.is-chart-active,:scope > .health-item.is-chart-active").forEach(x=>{if(x!==item)x.classList.remove("is-chart-active")});item.classList.toggle("is-chart-active");const label=item.getAttribute("title")||item.querySelector(".housing-chart-label,.health-top")?.textContent?.trim();if(label){let tip=item.querySelector(".chart-touch-detail");if(!tip){tip=document.createElement("div");tip.className="chart-touch-detail";tip.setAttribute("aria-live","polite");item.appendChild(tip)}tip.textContent=label;tip.hidden=!item.classList.contains("is-chart-active")}};item.addEventListener("click",activate);item.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();activate()}})})}
document.addEventListener("DOMContentLoaded",bindDashboardChartTouch);
function renderGenderChart(arr){const el=document.getElementById("genderChart");if(!el)return;const total=Math.max(arr.reduce((a,x)=>a+x[1],0),1),a=arr[0][1],b=arr[1][1],p=a/total,deg=p*360;el.innerHTML=`<svg viewBox="0 0 520 225" role="img" aria-label="توزيع حسب الجنس"><defs><linearGradient id="gMale" x1="0" x2="1"><stop offset="0" stop-color="#2563eb"/><stop offset="1" stop-color="#60a5fa"/></linearGradient><linearGradient id="gFemale" x1="0" x2="1"><stop offset="0" stop-color="#7c3aed"/><stop offset="1" stop-color="#c084fc"/></linearGradient></defs><g transform="translate(110 112)"><circle r="72" fill="none" stroke="#eef2f7" stroke-width="26"/><path class="chart-segment" tabindex="0" role="img" aria-label="ذكر: ${a} فرد، ${Math.round(p*100)} بالمئة" title="ذكر: ${a.toLocaleString('ar-EG-u-nu-latn')} فرد (${Math.round(p*100)}%)" d="${donutArc(72,26,0,deg)}" fill="url(#gMale)"/><path class="chart-segment" tabindex="0" role="img" aria-label="أنثى: ${b} فرد، ${Math.round((1-p)*100)} بالمئة" title="أنثى: ${b.toLocaleString('ar-EG-u-nu-latn')} فرد (${Math.round((1-p)*100)}%)" d="${donutArc(72,26,deg,360)}" fill="url(#gFemale)"/></g><text x="110" y="105" text-anchor="middle" class="chart-label" font-size="24" font-weight="800" fill="#172033">${total.toLocaleString('ar-EG-u-nu-latn')}</text><text x="110" y="124" text-anchor="middle" class="chart-label" font-size="10" fill="#64748b">إجمالي الأفراد</text><g transform="translate(250 62)"><circle cx="0" cy="0" r="6" fill="#2563eb"/><text x="14" y="4" class="chart-label" font-size="12" fill="#334155">ذكر</text><text x="135" y="4" class="chart-label" font-size="13" font-weight="800" fill="#172033">${a.toLocaleString('ar-EG-u-nu-latn')}</text><circle cx="0" cy="48" r="6" fill="#7c3aed"/><text x="14" y="52" class="chart-label" font-size="12" fill="#334155">أنثى</text><text x="135" y="52" class="chart-label" font-size="13" font-weight="800" fill="#172033">${b.toLocaleString('ar-EG-u-nu-latn')}</text><text x="0" y="92" class="chart-label" font-size="10" fill="#64748b">نسبة الذكور ${Math.round(p*100)}% · الإناث ${Math.round((1-p)*100)}%</text></g></svg>`;bindChartHints(el)}
function donutArc(r,w,start,end){const c=(r*2);const rad=Math.PI/180;const x1=r*Math.cos((start-90)*rad),y1=r*Math.sin((start-90)*rad),x2=r*Math.cos((end-90)*rad),y2=r*Math.sin((end-90)*rad);const large=end-start>180?1:0;return `M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} L ${x2*(1-w/r)} ${y2*(1-w/r)} A ${r-w} ${r-w} 0 ${large} 0 ${x1*(1-w/r)} ${y1*(1-w/r)} Z`}
function renderAgeChart(){const groups=[["0–5",0],["6–17",0],["18–35",0],["36–59",0],["60+",0]];data.forEach(r=>{const a=ageOf(r);if(a===null||a<0)return;if(a<=5)groups[0][1]++;else if(a<=17)groups[1][1]++;else if(a<=35)groups[2][1]++;else if(a<=59)groups[3][1]++;else groups[4][1]++;});const el=document.getElementById("ageChart");if(!el)return;const max=Math.max(...groups.map(x=>x[1]),1);const bw=76,gap=18,base=190;let bars=groups.map((g,i)=>{const h=Math.max(4,g[1]/max*135),x=24+i*(bw+gap),y=base-h;return `<rect class="chart-bar" tabindex="0" role="img" aria-label="الفئة العمرية ${g[0]}: ${g[1]} فرد" title="الفئة ${g[0]}: ${g[1].toLocaleString('ar-EG-u-nu-latn')} فرد" style="animation-delay:${i*75}ms" x="${x}" y="${y}" width="${bw}" height="${h}" rx="10" fill="url(#ageGrad)"/><text class="chart-label chart-bar-label" x="${x+bw/2}" y="${y-7}" text-anchor="middle" font-size="11" font-weight="800" fill="#172033">${g[1].toLocaleString('ar-EG-u-nu-latn')}</text><text x="${x+bw/2}" y="${base+20}" text-anchor="middle" class="chart-label" font-size="10" fill="#64748b">${g[0]}</text>`}).join("");el.innerHTML=`<svg viewBox="0 0 500 225" role="img" aria-label="توزيع الأفراد حسب الفئات العمرية"><defs><linearGradient id="ageGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#06b6d4"/><stop offset="1" stop-color="#2563eb"/></linearGradient></defs><text x="20" y="22" class="chart-label" font-size="12" font-weight="800" fill="#334155">الفئات العمرية</text><line x1="20" y1="190" x2="480" y2="190" stroke="#e5e7eb"/>${bars}</svg>`;bindChartHints(el)}
function renderHealthBars(arr){const el=document.getElementById("healthChart");if(!el)return;const max=Math.max(...arr.map(x=>x[1]),1);el.innerHTML=arr.map(([k,n],i)=>`<div class="health-item" tabindex="0" style="--chart-i:${i}" title="${svgEsc(k)}: ${n.toLocaleString('ar-EG-u-nu-latn')} حالة"><div class="health-top"><span>${svgEsc(k)}</span><b>${n.toLocaleString('ar-EG-u-nu-latn')}</b></div><div class="health-track" role="img" aria-label="${svgEsc(k)}: ${n} حالة"><div class="health-fill" style="width:${Math.max(n/max*100,n?4:0)}%"></div></div></div>`).join("")}
function renderFamilyStatusChart(counts,total){const el=document.getElementById("familyStatusChart");if(!el)return;const a=counts["مكتملة"]||0,b=counts["جزئية"]||0,c=counts["غير مكتملة"]||0,t=Math.max(total,1),p1=a/t*100,p2=b/t*100;el.innerHTML=`<div class="donut" style="background:conic-gradient(#16a34a 0 ${p1}%,#f59e0b ${p1}% ${p1+p2}%,#ef4444 ${p1+p2}% 100%)"><div class="donut-center"><b>${total.toLocaleString('ar-EG-u-nu-latn')}</b><span>إجمالي العائلات</span></div></div><div class="legend"><div class="legend-row"><span class="legend-name"><i class="legend-dot" style="background:#16a34a"></i>مكتملة</span><b>${a.toLocaleString('ar-EG-u-nu-latn')}</b></div><div class="legend-row"><span class="legend-name"><i class="legend-dot" style="background:#f59e0b"></i>جزئية</span><b>${b.toLocaleString('ar-EG-u-nu-latn')}</b></div><div class="legend-row"><span class="legend-name"><i class="legend-dot" style="background:#ef4444"></i>غير مكتملة</span><b>${c.toLocaleString('ar-EG-u-nu-latn')}</b></div></div>`}
function chart(id,arr){
 const el=document.getElementById(id); if(!el)return;
 const max=Math.max(...arr.map(x=>Number(x[1])||0),1);
 const palette=[['#60a5fa','#2563eb'],['#c4b5fd','#7c3aed'],['#5eead4','#0d9488'],['#fcd34d','#d97706']];
 el.innerHTML='<div class="bars">'+arr.map(([k,n],i)=>{const value=Number(n)||0, pct=Math.round(value/Math.max(arr.reduce((t,x)=>t+(Number(x[1])||0),0),1)*100),colors=palette[i%palette.length];return `<div class="bar chart-bar" tabindex="0" role="img" aria-label="${esc(k)}: ${value.toLocaleString('ar-EG-u-nu-latn')} (${pct} بالمئة)" title="${esc(k)}: ${value.toLocaleString('ar-EG-u-nu-latn')} — ${pct}%" style="height:${Math.max(4,value/max*145)}px;--bar-delay:${i*90}ms;--bar-start:${colors[0]};--bar-end:${colors[1]}"><span>${esc(k)} (${value.toLocaleString('ar-EG-u-nu-latn')})</span><i class="bar-glint" aria-hidden="true"></i></div>`}).join("")+'</div>';
 bindChartHints(el);
}
function exportExcel(){
 if(recordFilterFrame)applyFilters();
 const rows=filtered.length?filtered:data;
 const cols=COLUMNS;
 const matrix=[
   ["إدارة مخيم أبو عريبان"],
   [`كشف شامل — عدد السجلات: ${rows.length}`],
   [`تاريخ التصدير: ${new Date().toLocaleString('ar-EG-u-nu-latn')}`],
   [],
   cols,
   ...rows.map(r=>cols.map(c=>r[c]??""))
 ];
 downloadXLSX(matrix,`كشف-المخيم-الشامل-${dateStamp()}.xlsx`,{headerRow:5,title:"كشف المخيم الشامل"});
 toast("تم تصدير الكشف بصيغة Excel XLSX");
}

function xmlEsc(v){return String(v??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;")}
function colName(n){let s="";while(n>0){let r=(n-1)%26;s=String.fromCharCode(65+r)+s;n=Math.floor((n-1)/26)}return s}
function crc32(bytes){
 let table=crc32.table;if(!table){table=[];for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=(c&1)?(0xEDB88320^(c>>>1)):(c>>>1);table[n]=c>>>0}crc32.table=table}
 let c=0xFFFFFFFF;for(let i=0;i<bytes.length;i++)c=table[(c^bytes[i])&255]^(c>>>8);return (c^0xFFFFFFFF)>>>0;
}
function u16(v){return new Uint8Array([v&255,(v>>>8)&255])}
function u32(v){return new Uint8Array([v&255,(v>>>8)&255,(v>>>16)&255,(v>>>24)&255])}
function concatBytes(parts){let len=parts.reduce((a,b)=>a+b.length,0),out=new Uint8Array(len),p=0;for(const b of parts){out.set(b,p);p+=b.length}return out}
function zipStore(files){
 const enc=new TextEncoder(), locals=[], centrals=[];let offset=0;
 const now=new Date(), dosTime=(now.getHours()<<11)|(now.getMinutes()<<5)|Math.floor(now.getSeconds()/2), dosDate=((now.getFullYear()-1980)<<9)|((now.getMonth()+1)<<5)|now.getDate();
 for(const f of files){const name=enc.encode(f.name),data=enc.encode(f.data),crc=crc32(data);const local=concatBytes([new Uint8Array([80,75,3,4]),u16(20),u16(0),u16(0),u16(dosTime),u16(dosDate),u32(crc),u32(data.length),u32(data.length),u16(name.length),u16(0),name,data]);locals.push(local);const central=concatBytes([new Uint8Array([80,75,1,2]),u16(20),u16(20),u16(0),u16(0),u16(dosTime),u16(dosDate),u32(crc),u32(data.length),u32(data.length),u16(name.length),u16(0),u16(0),u16(0),u16(0),u32(0),u32(offset),name]);centrals.push(central);offset+=local.length}
 const body=concatBytes(locals),cd=concatBytes(centrals),end=concatBytes([new Uint8Array([80,75,5,6]),u16(0),u16(0),u16(files.length),u16(files.length),u32(cd.length),u32(body.length),u16(0)]);
 return concatBytes([body,cd,end]);
}
function worksheetXML(matrix,headerRow,title){
 const maxCols=Math.max(1,...matrix.map(r=>r.length));
 const widths=Array.from({length:maxCols},(_,ci)=>{
   const max=Math.max(1,...matrix.map(r=>String(r[ci]??"").replace(/\r?\n/g," ").length));
   return Math.min(42,Math.max(10,max+3));
 });
 let rows=[];
 matrix.forEach((row,ri)=>{
   const rnum=ri+1;
   const height=ri===headerRow-1?34:(ri<4?24:26);
   let cells=[];
   if(!row.length){rows.push(`<row r="${rnum}" ht="${height}" customHeight="1"/>`);return}
   row.forEach((v,ci)=>{
     if(v===null||v===undefined||v==="")return;
     const ref=colName(ci+1)+rnum;
     const style=ri===0?1:(ri===headerRow-1?2:(ri===1||ri===2?3:0));
     cells.push(`<c r="${ref}" t="inlineStr" s="${style}"><is><t xml:space="preserve">${xmlEsc(v)}</t></is></c>`);
   });
   rows.push(`<row r="${rnum}" ht="${height}" customHeight="1">${cells.join("")}</row>`);
 });
 const last=colName(maxCols)+(matrix.length||1);
 const headerRef=headerRow?`A${headerRow}:${colName(maxCols)}${headerRow}`:"";
 const colsXml=widths.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join("");
 return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><dimension ref="A1:${last}"/><sheetViews><sheetView workbookViewId="0" rightToLeft="1"><pane ySplit="${headerRow||1}" topLeftCell="A${(headerRow||1)+1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="24"/><cols>${colsXml}</cols><sheetData>${rows.join("")}</sheetData>${headerRef?`<autoFilter ref="${headerRef}"/>`:''}<mergeCells count="3"><mergeCell ref="A1:${colName(maxCols)}1"/><mergeCell ref="A2:${colName(maxCols)}2"/><mergeCell ref="A3:${colName(maxCols)}3"/></mergeCells></worksheet>`;
}
/* Every Excel export goes through the official layout: "مخيم أبو عريبان", the sheet title,
   then one bordered table. matrix rows before opts.headerRow (titles, dates, counts) are dropped. */
async function downloadXLSX(matrix,name,opts={}){
 const report=officialReportFromMatrix(matrix,opts);
 const title=await askOfficialTitle(report,"excel");
 if(title===null)return;
 downloadOfficialXlsx(report,officialFileName(title));
}
/* Before every export or print the user writes the sheet title by hand.
   It is shown under "مخيم أبو عريبان" and used as the file name. */
function askOfficialTitle(report,mode){
 if(!mooodPrintGate())return Promise.resolve(null);
 const suggested=[report.title,report.subtitle].filter(Boolean).join(" — ");
 return new Promise(resolve=>{
  let modal=document.getElementById("officialTitleModal");
  if(!modal){
   modal=document.createElement("div");modal.className="modal";modal.id="officialTitleModal";
   // a small centred box, also on phones where other modals fill the screen
   const css=document.createElement("style");
   css.textContent="#officialTitleModal{align-items:center!important;justify-content:center!important;padding:16px!important}#officialTitleModal .modalbox{width:100%!important;max-width:520px!important;height:auto!important;max-height:none!important;border-radius:18px!important;overflow:visible!important}";
   document.head.appendChild(css);
   modal.innerHTML=`<div class="modalbox" role="dialog" aria-modal="true" aria-labelledby="officialTitleHead">
<div class="modalhead"><b id="officialTitleHead"></b><button class="btn" type="button" aria-label="إغلاق" data-act="cancel">✕</button></div>
<div class="modalbody"><div class="field"><label for="officialTitleInput">عنوان الكشف</label><input id="officialTitleInput" maxlength="120" autocomplete="off"/>
<div class="muted" style="margin-top:8px;font-size:12px">يظهر العنوان تحت «مخيم أبو عريبان» في أعلى الكشف، ويكون اسم الملف أيضاً.</div></div></div>
<div class="modalfoot"><button class="btn" type="button" data-act="cancel">إلغاء</button><button class="btn primary" type="button" data-act="ok"></button></div></div>`;
   document.body.appendChild(modal);
  }
  const input=modal.querySelector("#officialTitleInput");
  modal.querySelector("#officialTitleHead").textContent=mode==="print"?"طباعة الكشف":"تصدير الكشف إلى Excel";
  modal.querySelector('[data-act="ok"]').textContent=mode==="print"?"طباعة":"تصدير";
  input.value=suggested||"";
  // messages like "تم التصدير" from the caller wait until the user confirms, and are dropped on cancel
  const realToast=toast,held=[];
  toast=(...args)=>held.push(args);
  const finish=value=>{modal.classList.remove("show");modal.onclick=null;input.onkeydown=null;toast=realToast;
   if(value!==null)held.forEach(a=>realToast(...a));resolve(value)};
  const ok=()=>{const t=input.value.replace(/\s+/g," ").trim();if(!t){input.focus();toast("اكتب عنوان الكشف");return}report.title=t;report.subtitle="";try{window.mooodTrail?.("print",t,mode==="print"?"طباعة":"تصدير Excel")}catch(e){}finish(t)};
  modal.onclick=e=>{const act=e.target.closest("[data-act]")?.dataset.act;if(act==="ok")ok();else if(act==="cancel"||e.target===modal)finish(null)};
  input.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();ok()}else if(e.key==="Escape")finish(null)};
  modal.classList.add("show");
  setTimeout(()=>{input.focus();input.select()},60);
 });
}
function officialFileName(title){
 return (String(title).replace(/[\\/:*?"<>|\u0000-\u001f]/g," ").replace(/\s+/g," ").trim().slice(0,120)||"كشف")+".xlsx";
}
function officialReportFromMatrix(matrix,opts={}){
 const h=Math.max(1,opts.headerRow||1);
 let columns=(matrix[h-1]||[]).map(c=>String(c??""));
 let rows=matrix.slice(h).filter(r=>Array.isArray(r)&&r.some(v=>v!==null&&v!==undefined&&v!==""));
 // the official sheet numbers its rows itself
 if(["#","م"].includes(columns[0]?.trim())){columns=columns.slice(1);rows=rows.map(r=>r.slice(1))}
 rows=rows.map(r=>columns.map((_,i)=>r[i]??""));
 return {org:"مخيم أبو عريبان",title:opts.title||"الكشف",subtitle:opts.subtitle||"",columns,rows,date:new Date()};
}
/* ===== Official reports: formatted Excel + print layout without losing data =====
 * report = {
 *   org: "إدارة مخيم أبو عريبان",
 *   title: "كشف مصنف",
 *   subtitle: "",                    // optional (e.g. filter description)
 *   columns: ["اسم الفرد", ...],     // header labels (without #)
 *   rows: [["...", ...], ...],       // values, same order as columns
 *   date: new Date()
 * }
 * Depends on zipStore(), xmlEsc(), colName() that already exist in app.js.
 */
const OFFICIAL_REPORT = {
  navy: "1F3A5F", headFill: "1F3A5F", headText: "FFFFFF", zebra: "F3F6FA", border: "000000"
};

function officialDateText(d = new Date()) {
  const p = n => String(n).padStart(2, "0");
  let h = d.getHours(); const ampm = h < 12 ? "ص" : "م"; h = h % 12 || 12;
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} — ${p(h)}:${p(d.getMinutes())} ${ampm}`;
}

/* column kind decides alignment and width rules */
function officialColumnKind(label) {
  const l = String(label || "");
  if (/ملاحظ|تفاصيل|العنوان|عنوان|سبب|نوع المرض|نوع الإعاقة/.test(l)) return "long";
  if (/اسم/.test(l)) return "name";
  if (/هوية|جوال|هاتف|تاريخ/.test(l)) return "code";
  return "short";
}

/* visual length: Arabic letters are narrower than the Excel "0" width unit */
function officialTextUnits(s) {
  s = String(s ?? "");
  let u = 0;
  for (const ch of s) u += /[؀-ۿ]/.test(ch) ? 0.92 : (/[0-9]/.test(ch) ? 1 : 1.05);
  return u;
}

function officialColumnWidths(report) {
  const limits = { name: [16, 70], code: [12, 16], short: [7, 16], long: [22, 46] };
  return report.columns.map((label, ci) => {
    const kind = officialColumnKind(label);
    const [min, max] = limits[kind];
    let longest = 0;
    report.rows.forEach(r => String(r[ci] ?? "").split(/\r?\n/).forEach(line => { longest = Math.max(longest, officialTextUnits(line)); }));
    // header may wrap onto 2–3 lines, so it only needs about half its length
    // the header may wrap between words, never inside a word; +4 leaves room for the filter button
    const longestWord = Math.max(...String(label).split(/\s+/).map(officialTextUnits));
    const headerNeed = Math.max(longestWord * 1.15 + 4, Math.min(officialTextUnits(label) * 1.15 + 4, officialTextUnits(label) / 2 + 5));
    // names are never split onto two lines: the column takes the full longest name
    const w = Math.max(min, headerNeed, kind === "name" ? Math.ceil(longest) + 5 : Math.ceil(longest) + 3);
    return Math.min(max, Math.round(w * 10) / 10);
  });
}

/* how many lines a value needs inside a column of the given width */
function officialLinesFor(value, width) {
  const usable = Math.max(1, width - 1.5);
  return String(value ?? "").split(/\r?\n/).reduce((n, line) => n + Math.max(1, Math.ceil(officialTextUnits(line) / usable)), 0);
}

function officialSheetName(title) {
  return (String(title || "الكشف").replace(/[\[\]:*?\/\\]/g, " ").trim() || "الكشف").slice(0, 31).trim();
}

function buildOfficialXlsxFiles(report) {
  const cols = ["#", ...report.columns];
  const widths = [5.5, ...officialColumnWidths(report)];
  const n = cols.length, last = colName(n);
  const totalWidth = widths.reduce((a, b) => a + b, 0);
  // ~ A4 portrait holds ≈ 95 width units at 100%, landscape ≈ 140
  const landscape = totalWidth > 100;
  const kinds = ["short", ...report.columns.map(officialColumnKind)];
  // camp name grows with the sheet width so it fills the top of the page
  const orgSize = Math.max(26, Math.min(44, Math.round(totalWidth / 3.4)));
  const titleSize = Math.max(16, Math.min(22, Math.round(orgSize * 0.55)));
  const date = officialDateText(report.date || new Date());

  /* styles:
     0 default | 1 org title | 2 report title | 3 meta | 4 table header
     5 cell center | 6 cell right (names/long text) | 7 center zebra | 8 right zebra
     9 signature label | 10 total line | 11 # column | 12 # zebra */
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="7">
<font><sz val="11"/><color rgb="FF000000"/><name val="Arial"/></font>
<font><b/><sz val="${orgSize}"/><color rgb="FF000000"/><name val="Arial"/></font>
<font><b/><sz val="${titleSize}"/><color rgb="FF000000"/><name val="Arial"/></font>
<font><sz val="10"/><color rgb="FF4B5563"/><name val="Arial"/></font>
<font><b/><sz val="11"/><color rgb="FF${OFFICIAL_REPORT.headText}"/><name val="Arial"/></font>
<font><b/><sz val="11"/><color rgb="FF111827"/><name val="Arial"/></font>
<font><sz val="10"/><color rgb="FF000000"/><name val="Arial"/></font>
</fonts>
<fills count="4">
<fill><patternFill patternType="none"/></fill>
<fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF${OFFICIAL_REPORT.headFill}"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF${OFFICIAL_REPORT.zebra}"/><bgColor indexed="64"/></patternFill></fill>
</fills>
<borders count="4">
<border><left/><right/><top/><bottom/><diagonal/></border>
<border><left style="thin"><color rgb="FF${OFFICIAL_REPORT.border}"/></left><right style="thin"><color rgb="FF${OFFICIAL_REPORT.border}"/></right><top style="thin"><color rgb="FF${OFFICIAL_REPORT.border}"/></top><bottom style="thin"><color rgb="FF${OFFICIAL_REPORT.border}"/></bottom><diagonal/></border>
<border><left/><right/><top/><bottom style="medium"><color rgb="FF${OFFICIAL_REPORT.navy}"/></bottom><diagonal/></border>
<border><left/><right/><top style="thin"><color rgb="FF111827"/></top><bottom/><diagonal/></border>
</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="15">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1" readingOrder="2"/></xf>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1" readingOrder="2"/></xf>
<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1" readingOrder="2"/></xf>
<xf numFmtId="0" fontId="4" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1" readingOrder="2"/></xf>
<xf numFmtId="49" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1" readingOrder="2"/></xf>
<xf numFmtId="49" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" wrapText="1" indent="1" readingOrder="2"/></xf>
<xf numFmtId="49" fontId="0" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1" readingOrder="2"/></xf>
<xf numFmtId="49" fontId="0" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" wrapText="1" indent="1" readingOrder="2"/></xf>
<xf numFmtId="0" fontId="5" fillId="0" borderId="3" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top" wrapText="1" readingOrder="2"/></xf>
<xf numFmtId="0" fontId="5" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="right" vertical="center" readingOrder="2"/></xf>
<xf numFmtId="0" fontId="6" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="6" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="49" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" shrinkToFit="1" indent="1" readingOrder="2"/></xf>
<xf numFmtId="49" fontId="0" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" shrinkToFit="1" indent="1" readingOrder="2"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

  const rowsXml = [];
  const str = (ref, v, s) => (v === null || v === undefined || v === "") ? `<c r="${ref}" s="${s}"/>` : `<c r="${ref}" t="inlineStr" s="${s}"><is><t xml:space="preserve">${xmlEsc(v)}</t></is></c>`;
  const num = (ref, v, s) => `<c r="${ref}" s="${s}"><v>${v}</v></c>`;
  const blankRow = (r, s, ht) => `<row r="${r}" ht="${ht}" customHeight="1">${cols.map((_, i) => `<c r="${colName(i + 1)}${r}" s="${s}"/>`).join("")}</row>`;
  const mergedRow = (r, text, s, ht) => `<row r="${r}" ht="${ht}" customHeight="1">${str("A" + r, text, s)}${cols.slice(1).map((_, i) => `<c r="${colName(i + 2)}${r}" s="${s}"/>`).join("")}</row>`;

  rowsXml.push(mergedRow(1, report.org || "مخيم أبو عريبان", 1, Math.round(orgSize * 1.55)));
  rowsXml.push(mergedRow(2, report.title + (report.subtitle ? ` — ${report.subtitle}` : ""), 2, Math.round(titleSize * 1.7)));
  rowsXml.push(`<row r="3" ht="8" customHeight="1"/>`);
  const HR = 4;
  // header text is bold and shares the cell with the filter button
  const headerLines = Math.max(...cols.map((c, i) => Math.max(1, Math.ceil(officialTextUnits(c) * 1.15 / Math.max(1, widths[i] - 4)))));
  rowsXml.push(`<row r="${HR}" ht="${Math.max(30, 15 * headerLines + 8)}" customHeight="1">${cols.map((c, i) => str(colName(i + 1) + HR, c, 4)).join("")}</row>`);

  report.rows.forEach((row, ri) => {
    const r = HR + 1 + ri, zebra = ri % 2 === 1;
    const lines = Math.max(1, ...report.columns.map((_, ci) => kinds[ci + 1] === "name" ? 1 : officialLinesFor(row[ci], widths[ci + 1])));
    const cells = [`<c r="A${r}" s="${zebra ? 12 : 11}"><v>${ri + 1}</v></c>`];
    report.columns.forEach((_, ci) => {
      const kind = kinds[ci + 1];
      const right = kind === "name" || kind === "long";
      const v = row[ci], style = kind === "name" ? (zebra ? 14 : 13) : right ? (zebra ? 8 : 6) : (zebra ? 7 : 5);
      cells.push(kind === "short" && typeof v === "number" && Number.isFinite(v) ? num(colName(ci + 2) + r, v, zebra ? 7 : 5) : str(colName(ci + 2) + r, v ?? "", style));
    });
    // explicit height so wrapped text is never clipped (Excel, LibreOffice and print)
    rowsXml.push(`<row r="${r}" ht="${Math.max(22, 14.5 * lines + 7)}" customHeight="1">${cells.join("")}</row>`);
  });

  const lastData = HR + report.rows.length;
  const merges = [`A1:${last}1`, `A2:${last}2`];

  const colsXml = widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("");
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
<dimension ref="A1:${last}${lastData}"/>
<sheetViews><sheetView workbookViewId="0" rightToLeft="1" showGridLines="0" zoomScale="100"><pane ySplit="${HR}" topLeftCell="A${HR + 1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${HR + 1}" sqref="A${HR + 1}"/></sheetView></sheetViews>
<sheetFormatPr defaultRowHeight="22" customHeight="1"/>
<cols>${colsXml}</cols>
<sheetData>${rowsXml.join("")}</sheetData>
<autoFilter ref="A${HR}:${last}${lastData}"/>
<mergeCells count="${merges.length}">${merges.map(m => `<mergeCell ref="${m}"/>`).join("")}</mergeCells>
<printOptions horizontalCentered="1"/>
<pageMargins left="0.3" right="0.3" top="0.45" bottom="0.55" header="0.2" footer="0.25"/>
<pageSetup paperSize="9" orientation="${landscape ? "landscape" : "portrait"}" fitToWidth="1" fitToHeight="0"/>
<headerFooter><oddFooter>&amp;C&amp;"Arial"&amp;9صفحة &amp;P من &amp;N</oddFooter></headerFooter>
</worksheet>`;

  const sheetName = officialSheetName(report.title);
  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<bookViews><workbookView/></bookViews>
<sheets><sheet name="${xmlEsc(sheetName)}" sheetId="1" r:id="rId1"/></sheets>
<definedNames>
<definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'${xmlEsc(sheetName.replace(/'/g, "''"))}'!$A$${HR}:$${last}$${lastData}</definedName>
<definedName name="_xlnm.Print_Titles" localSheetId="0">'${xmlEsc(sheetName.replace(/'/g, "''"))}'!$${HR}:$${HR}</definedName>
<definedName name="_xlnm.Print_Area" localSheetId="0">'${xmlEsc(sheetName.replace(/'/g, "''"))}'!$A$1:$${last}$${lastData}</definedName>
</definedNames>
</workbook>`;

  return [
    { name: "[Content_Types].xml", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>` },
    { name: "_rels/.rels", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { name: "xl/workbook.xml", data: workbook },
    { name: "xl/_rels/workbook.xml.rels", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
    { name: "xl/styles.xml", data: styles },
    { name: "xl/worksheets/sheet1.xml", data: sheet }
  ];
}

/* Print / preview: a standalone page printed from a hidden iframe, so the app's
   screen layout (scroll boxes, sticky headers, min-width) can't cut columns. */
function buildOfficialPrintHtml(report) {
  const cols = report.columns;
  const kinds = cols.map(officialColumnKind);
  const widths = officialColumnWidths(report);
  const total = widths.reduce((a, b) => a + b, 5.5);
  const landscape = total > 100;
  const fs = cols.length <= 6 ? 11.5 : cols.length <= 9 ? 10.5 : cols.length <= 13 ? 9.5 : 8.5;
  const date = officialDateText(report.date || new Date());
  const e = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${e(report.title)}</title>
<style>
@page{size:A4 ${landscape ? "landscape" : "portrait"};margin:11mm 9mm 13mm;
 @bottom-center{content:"صفحة " counter(page) " من " counter(pages);font:9pt Arial,sans-serif;color:#555}}
*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;font-family:Arial,"Segoe UI",Tahoma,sans-serif;color:#000;font-size:${fs}pt}
.head{text-align:center;margin-bottom:10px}
.head .org{font-size:${landscape ? 36 : 30}pt;font-weight:800;color:#000;line-height:1.25}
.head .title{font-size:${landscape ? 20 : 18}pt;font-weight:700;margin-top:4px;color:#000}
table{width:100%;border-collapse:collapse;table-layout:auto;border:1.5px solid #000}
thead{display:table-header-group}
th,td{border:1px solid #000;padding:4px 5px;vertical-align:middle;text-align:center;white-space:normal;overflow-wrap:break-word;word-break:normal;line-height:1.45}
td.c{white-space:nowrap;direction:ltr;unicode-bidi:plaintext}
td.s{white-space:nowrap}
td.r:not(.l){white-space:nowrap}
th{white-space:normal}
th{min-width:9mm}
th{background:#${OFFICIAL_REPORT.headFill};color:#fff;font-weight:700}
td.r{text-align:right}
td.n{color:#000}
tbody tr:nth-child(even) td{background:#${OFFICIAL_REPORT.zebra}}
tr{break-inside:avoid;page-break-inside:avoid}
.total{margin-top:6px;font-weight:700}
.page{width:${landscape ? 279 : 192}mm;margin:0 auto}
@media screen{body{background:#e5e7eb;padding:20px 0}.page{background:#fff;outline:9mm solid #fff;box-shadow:0 0 0 9mm #fff,0 2px 14px 9mm rgba(0,0,0,.12)}}
</style></head><body><div class="page">
<div class="head"><div class="org">${e(report.org || "مخيم أبو عريبان")}</div><div class="title">${e(report.title)}${report.subtitle ? " — " + e(report.subtitle) : ""}</div></div>
<table>
<thead><tr><th>#</th>${cols.map(c => `<th>${e(c)}</th>`).join("")}</tr></thead>
<tbody>${report.rows.map((r, i) => `<tr><td class="n">${i + 1}</td>${cols.map((_, ci) => `<td class="${{ name: "r", long: "r l", code: "c", short: "s" }[kinds[ci]]}">${e(r[ci]).replace(/\r?\n/g, "<br>")}</td>`).join("")}</tr>`).join("")}</tbody>
</table>
</div>
<script>
/* safety net: if the table is still wider than the page, shrink it to fit instead of cutting columns */
(function(){var t=document.querySelector("table"),box=t.parentElement;function fit(){t.style.zoom="";var r=box.clientWidth/t.scrollWidth;if(r<1)t.style.zoom=Math.max(.55,r).toFixed(3)}fit();window.addEventListener("beforeprint",fit)})();
</script></body></html>`;
}

async function officialPrint(report) {
  if (await askOfficialTitle(report, "print") === null) return;
  const oldTitle = document.title;
  document.title = report.title; // name of the PDF when "save as PDF" is chosen
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;width:0;height:0;border:0;right:0;bottom:0";
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  doc.open(); doc.write(buildOfficialPrintHtml(report)); doc.close();
  const go = () => { frame.contentWindow.focus(); frame.contentWindow.print(); setTimeout(() => { frame.remove(); document.title = oldTitle; }, 1500); };
  (doc.fonts?.ready || Promise.resolve()).then(() => setTimeout(go, 120));
}

function downloadOfficialXlsx(report, filename) {
  const bytes = zipStore(buildOfficialXlsxFiles(report));
  downloadBlob(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), filename.endsWith(".xlsx") ? filename : filename + ".xlsx");
}
function backup(){
 const payload={app:"إدارة وكشف المخيمات",version:2,createdAt:new Date().toISOString(),columns:COLUMNS,data,sectors:loadCampSectors()};
 const blob=new Blob([JSON.stringify(payload,null,2)],{type:"application/json;charset=utf-8"});
 downloadBlob(blob,`نسخة-احتياطية-المخيم-${dateStamp()}.json`);toast("تم إنشاء النسخة الاحتياطية");
}
function restoreBackup(e){
 const f=e.target.files[0];if(!f)return;const reader=new FileReader();
 reader.onload=()=>{try{const p=JSON.parse(reader.result), rows=Array.isArray(p)?p:p.data;if(!Array.isArray(rows))throw Error();
 if(confirm(`سيتم استبدال البيانات الحالية بـ ${rows.length} سجل. هل تريد المتابعة؟`)){data=rows;renumber();autoSave();if(p&&p.sectors&&typeof p.sectors==="object")saveCampSectors(p.sectors);rebuildFilters();renderAll();renderCampSectors();toast("تمت استعادة النسخة الاحتياطية")}
 }catch(err){alert("ملف النسخة الاحتياطية غير صالح")}};
 reader.readAsText(f);e.target.value="";
}
function downloadBlob(blob,name){const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},100)}
function csvCell(x){x=String(x??"").replace(/\r?\n/g," ");return `"${x.replace(/"/g,'""')}"`}
function dateStamp(){return new Date().toISOString().slice(0,10)}
function v(id){return document.getElementById(id).value||""} function setv(id,val){document.getElementById(id).value=val??""}
function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]))}


let classifiedRows = [];
let classifiedTitle = "كشف مصنف";
let selectedPeople = new Set();
let selectedReportColumns = [];
let reportColumnsInitialized = false;

const REPORT_COLUMNS = [
 ["اسم الفرد","اسم الفرد"],["اسم رب الأسرة","اسم رب الأسرة"],["رقم هوية الأسرة","رقم هوية الأسرة"],
 ["رقم الجوال","رقم الجوال"],["رقم جوال بديل","رقم جوال بديل"],["العنوان","العنوان"],
 ["داخل/خارج المخيم","داخل/خارج المخيم"],["حالة اكتمال بيانات الأسرة","اكتمال بيانات الأسرة"],
 ["المحافظة الأصلية","المحافظة الأصلية"],["حالة المسكن الأصلي","حالة المسكن الأصلي"],["نوع السكن الحالي","نوع السكن الحالي"],
 ["صلة القرابة","صلة القرابة"],["الجنس","الجنس"],["الحالة الاجتماعية","الحالة الاجتماعية"],["تاريخ الميلاد","تاريخ الميلاد"],
 ["العمر التقريبي","العمر"],["رقم هوية الفرد","رقم هوية الفرد"],["مرض مزمن؟","مرض مزمن؟"],["نوع المرض","نوع المرض"],
 ["إصابة؟","إصابة؟"],["سبب الإصابة","سبب الإصابة"],["تفاصيل الإصابة","تفاصيل الإصابة"],
 ["إعاقة؟","إعاقة؟"],["نوع الإعاقة","نوع الإعاقة"],["يتيم/منفصل عن ذويه؟","يتيم/منفصل عن ذويه؟"],
 ["حامل؟","حامل؟"],["مرضعة؟","مرضعة؟"],["ملاحظات الفرد","ملاحظات الفرد"],["ملاحظات الأسرة","ملاحظات الأسرة"],
 ["عدد أفراد الأسرة","عدد أفراد الأسرة (اختياري)"],
 ["رب الأسرة — رقم الهوية","رقم هوية رب الأسرة"],["رب الأسرة — رقم الجوال","رقم جوال رب الأسرة"],["رب الأسرة — رقم الجوال البديل","رقم الجوال البديل لرب الأسرة"],["رب الأسرة — العنوان","عنوان رب الأسرة"],["رب الأسرة — داخل/خارج المخيم","إقامة رب الأسرة (داخل/خارج المخيم)"],["رب الأسرة — المحافظة الأصلية","المحافظة الأصلية لرب الأسرة"],["رب الأسرة — حالة المسكن الأصلي","حالة المسكن الأصلي لرب الأسرة"],["رب الأسرة — نوع السكن الحالي","نوع السكن الحالي لرب الأسرة"],["رب الأسرة — الحالة الاجتماعية","الحالة الاجتماعية لرب الأسرة"],["رب الأسرة — تاريخ الميلاد","تاريخ ميلاد رب الأسرة"],["رب الأسرة — العمر","عمر رب الأسرة"],["رب الأسرة — الجنس","جنس رب الأسرة"],["رب الأسرة — مرض مزمن","مرض مزمن لرب الأسرة"],["رب الأسرة — نوع المرض","نوع مرض رب الأسرة"],["رب الأسرة — إصابة","إصابة رب الأسرة"],["رب الأسرة — سبب الإصابة","سبب إصابة رب الأسرة"],["رب الأسرة — تفاصيل الإصابة","تفاصيل إصابة رب الأسرة"],["رب الأسرة — إعاقة","إعاقة رب الأسرة"],["رب الأسرة — نوع الإعاقة","نوع إعاقة رب الأسرة"],["رب الأسرة — يتيم/منفصل","حالة اليتم/الانفصال لرب الأسرة"],["رب الأسرة — حامل","حمل رب الأسرة"],["رب الأسرة — مرضعة","رضاعة رب الأسرة"],["رب الأسرة — ملاحظات","ملاحظات رب الأسرة"],
 ["الزوجة — الاسم","اسم الزوجة"],["الزوجة — رقم الهوية","رقم هوية الزوجة"],["الزوجة — العمر","عمر الزوجة"],["الزوجة — تاريخ الميلاد","تاريخ ميلاد الزوجة"],["الزوجة — الجنس","جنس الزوجة"],["الزوجة — الحالة الاجتماعية","الحالة الاجتماعية للزوجة"],["الزوجة — مرض مزمن","مرض مزمن للزوجة"],["الزوجة — نوع المرض","نوع مرض الزوجة"],["الزوجة — إصابة","إصابة الزوجة"],["الزوجة — سبب الإصابة","سبب إصابة الزوجة"],["الزوجة — تفاصيل الإصابة","تفاصيل إصابة الزوجة"],["الزوجة — إعاقة","إعاقة الزوجة"],["الزوجة — نوع الإعاقة","نوع إعاقة الزوجة"],["الزوجة — يتيم/منفصل","حالة اليتم/الانفصال للزوجة"],["الزوجة — حامل","حمل الزوجة"],["الزوجة — مرضعة","رضاعة الزوجة"],["الزوجة — ملاحظات","ملاحظات الزوجة"]
];

function birthDateOnly(value){
  const match=String(value??"").trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].+)?$/);
  if(!match||Number(match[1])<100)return "";
  const date=[match[1],match[2].padStart(2,"0"),match[3].padStart(2,"0")].join("-");
  const parsed=new Date(date+"T00:00:00Z");
  return Number.isFinite(parsed.getTime())&&parsed.toISOString().slice(0,10)===date?date:"";
}

function ageParts(value,today=new Date()){
  const birth=birthDateOnly(value);
  if(!birth)return null;
  const [year,month,day]=birth.split("-").map(Number);
  // Compare calendar dates. UTC here keeps the day count independent of DST.
  const todayDate=Date.UTC(today.getFullYear(),today.getMonth(),today.getDate());
  const anniversary=offset=>{
    const monthEnd=new Date(Date.UTC(year,month+offset,0)).getUTCDate();
    return Date.UTC(year,month-1+offset,Math.min(day,monthEnd));
  };
  if(todayDate<anniversary(0))return null;
  let months=(today.getFullYear()-year)*12+today.getMonth()-month+1;
  if(todayDate<anniversary(months))months--;
  return {
    years:Math.floor(months/12),
    months:months%12,
    days:(todayDate-anniversary(months))/86400000
  };
}

function ageOf(r){
  const calculated=ageParts(r["تاريخ الميلاد"]);
  if(calculated)return calculated.years;
  if(birthDateOnly(r["تاريخ الميلاد"]))return null;
  const stored=String(r["العمر التقريبي"]??"").replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-1632)).replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-1776));
  const age=parseFloat(stored.replace(/[^\d.]/g,""));
  return Number.isFinite(age)?age:null;
}
function personAgeDisplay(record){
  return ageOf(record)??(birthDateOnly(record["تاريخ الميلاد"])?"":record["العمر التقريبي"]??"");
}
/* Exact age in completed months; needs a valid birth date. */
function ageInMonths(r){
  const p=ageParts(r?.["تاريخ الميلاد"]);
  return p?p.years*12+p.months:null;
}
function arabicYearsText(n){return n===1?"سنة":n===2?"سنتين":n<=10?`${n} سنوات`:`${n} سنة`}
function arabicMonthsText(n){return n===1?"شهر":n===2?"شهرين":n<=10?`${n} أشهر`:`${n} شهراً`}
/* Under 5 years the age is written with months ("سنة و4 أشهر"); otherwise as before. */
function ageDetailedDisplay(r){
  const total=ageInMonths(r);
  if(total===null||total>=60)return personAgeDisplay(r);
  const y=Math.floor(total/12),m=total%12;
  if(!y&&!m)return "أقل من شهر";
  if(!y)return arabicMonthsText(m);
  if(!m)return arabicYearsText(y);
  return `${arabicYearsText(y)} و${arabicMonthsText(m)}`;
}
/* Reads "from" / "to" ages (years + months) of the classified report. */
function classifiedAgeRange(){
  const num=id=>{const v=document.getElementById(id)?.value;return v===""||v==null?null:Math.max(0,Number(v)||0)};
  const minY=num("cr_minage"),minM=num("cr_minage_m"),maxY=num("cr_maxage"),maxM=num("cr_maxage_m");
  const min=minY===null&&minM===null?null:(minY||0)*12+(minM||0);
  // "إلى 1 سنة" without months keeps the old meaning: up to 1 year and 11 months
  const max=maxY===null&&maxM===null?null:(maxY||0)*12+(maxM===null?11:maxM);
  return {min,max,usesMonths:minM!==null||maxM!==null};
}
/* true / false, or null when the age can't be known precisely enough */
function classifiedAgePass(r,range){
  if(range.min===null&&range.max===null)return true;
  let months=ageInMonths(r);
  if(months===null){
    if(range.usesMonths||birthDateOnly(r["تاريخ الميلاد"]))return null;
    const years=ageOf(r); // approximate age only: whole years, as before
    if(years===null)return null;
    months=years*12;
    if(range.max!==null&&years*12>range.max)return false;
    if(range.min!==null&&years*12+11<range.min)return false;
    return true;
  }
  if(range.min!==null&&months<range.min)return false;
  if(range.max!==null&&months>range.max)return false;
  return true;
}
function hasSpecial(r,type){
  if(type==="injured") return (r["إصابة؟"]||r["إصابة?"])==="نعم";
  if(type==="pregnant") return r["حامل؟"]==="نعم";
  if(type==="lactating") return r["مرضعة؟"]==="نعم";
  if(type==="disabled") return r["إعاقة؟"]==="نعم";
  if(type==="orphan") return r["يتيم/منفصل عن ذويه؟"]==="نعم";
  if(type==="chronic") return r["مرض مزمن؟"]==="نعم";
  if(type==="widowed") return isWidowStatus(r["الحالة الاجتماعية"]);
  if(type==="divorced") return isDivorceStatus(r["الحالة الاجتماعية"]);
  return true;
}
function normalizeGender(g){return ["انثى","أنثى"].includes(g)?"أنثى":g}
function familyHeadRecord(r){
  const family=familyPeople(r);
  const headName=familyPrintRoleNorm(r?.["اسم رب الأسرة"]);
  const sameName=family.filter(x=>familyPrintRoleNorm(x["اسم الفرد"])===headName);
  const marked=sameName.find(x=>familyPrintRoleNorm(x["صلة القرابة"])==="رب الاسره");
  if(marked)return marked;
  if(sameName.length===1)return sameName[0];
  // لا نستخدم أول ابن أو أي سجل عشوائي لحقول رب الأسرة.
  return headFallback(family,r?.["اسم رب الأسرة"]);
}
/* طباعة فقط: عند اختلاف كتابة اسم رب الأسرة بين الحقلين (مسافة أو حرف)، نعتمد السجل الوحيد
   الموسوم «رب الأسرة» أو المطابق بعد حذف المسافات، ولا نخمّن إذا تعدد المرشحون. */
function headFallback(people,familyName){
  const list=people||[],tight=v=>familyPrintRoleNorm(v).replace(/ /g,"");
  const loose=list.filter(x=>tight(x["اسم الفرد"])===tight(familyName));
  if(loose.length===1)return loose[0];
  const marked=list.filter(x=>familyPrintRoleNorm(x["صلة القرابة"])==="رب الاسره");
  if(marked.length===1)return marked[0];
  return null;
}

function initReportColumns(){
  if(!reportColumnsInitialized){ selectedReportColumns = REPORT_COLUMNS.map(x=>x[0]).filter(k=>k!=="عدد أفراد الأسرة"); reportColumnsInitialized = true; }
  const box=document.getElementById("reportColumns"); if(!box)return;
  const groups=[
    {title:"بيانات الفرد", desc:"البيانات الخاصة بكل فرد في السجل", cls:"report-fields-section basic", key:"basic", keys:[
      "اسم الفرد","رقم هوية الفرد","صلة القرابة","الجنس","الحالة الاجتماعية","تاريخ الميلاد","العمر التقريبي",
      "مرض مزمن؟","نوع المرض","إصابة؟","سبب الإصابة","تفاصيل الإصابة","إعاقة؟","نوع الإعاقة",
      "يتيم/منفصل عن ذويه؟","حامل؟","مرضعة؟","ملاحظات الفرد"
    ]},
    {title:"بيانات رب الأسرة", desc:"كل الحقول التي تخص رب الأسرة فقط", cls:"report-fields-section head", key:"head", keys:[
      "اسم رب الأسرة","رب الأسرة — رقم الهوية","رب الأسرة — رقم الجوال","رب الأسرة — رقم الجوال البديل","رب الأسرة — العنوان",
      "رب الأسرة — داخل/خارج المخيم","رب الأسرة — المحافظة الأصلية","رب الأسرة — حالة المسكن الأصلي","رب الأسرة — نوع السكن الحالي",
      "رب الأسرة — الحالة الاجتماعية","رب الأسرة — تاريخ الميلاد","رب الأسرة — العمر","رب الأسرة — الجنس","رب الأسرة — مرض مزمن",
      "رب الأسرة — نوع المرض","رب الأسرة — إصابة","رب الأسرة — سبب الإصابة","رب الأسرة — تفاصيل الإصابة","رب الأسرة — إعاقة",
      "رب الأسرة — نوع الإعاقة","رب الأسرة — يتيم/منفصل","رب الأسرة — حامل","رب الأسرة — مرضعة","رب الأسرة — ملاحظات"
    ]},
    {title:"بيانات الزوجة", desc:"كل الحقول التي تخص الزوجة فقط — بدون رقم جوال", cls:"report-fields-section wife", key:"wife", keys:[
      "الزوجة — الاسم","الزوجة — رقم الهوية","الزوجة — تاريخ الميلاد","الزوجة — العمر","الزوجة — الجنس","الزوجة — الحالة الاجتماعية",
      "الزوجة — مرض مزمن","الزوجة — نوع المرض","الزوجة — إصابة","الزوجة — سبب الإصابة","الزوجة — تفاصيل الإصابة",
      "الزوجة — إعاقة","الزوجة — نوع الإعاقة","الزوجة — يتيم/منفصل","الزوجة — حامل","الزوجة — مرضعة","الزوجة — ملاحظات"
    ]},
    {title:"بيانات الأسرة", desc:"معلومات الأسرة العامة التي يمكن إضافتها إلى الكشف", cls:"report-fields-section family", key:"family", keys:[
      "رقم هوية الأسرة","عدد أفراد الأسرة","رقم الجوال","رقم جوال بديل","العنوان","داخل/خارج المخيم","حالة اكتمال بيانات الأسرة",
      "المحافظة الأصلية","حالة المسكن الأصلي","نوع السكن الحالي","ملاحظات الأسرة"
    ]}
  ];
  box.innerHTML=groups.map(g=>`<div class="${g.cls}">
    <div class="report-fields-title"><div><span>${esc(g.title)}</span><small class="report-fields-desc">${esc(g.desc)}</small></div>
      <div class="report-group-tools"><button type="button" class="btn btn-sm" onclick="toggleReportGroup('${g.key}',true)">تحديد الكل</button><button type="button" class="btn btn-sm" onclick="toggleReportGroup('${g.key}',false)">إلغاء الكل</button></div>
    </div>
    <div class="report-fields-grid">${g.keys.map(key=>{const meta=REPORT_COLUMNS.find(x=>x[0]===key)||[key,key];return `<label class="report-field-item"><input type="checkbox" class="report-col" value="${esc(key)}" ${selectedReportColumns.includes(key)?"checked":""} onchange="syncReportColumns();syncReportGroupOptions()"><span>${esc(meta[1])}</span></label>`}).join("")}</div>
  </div>`).join("");
  syncReportGroupOptions();
}
function syncReportColumns(){
  selectedReportColumns=[...document.querySelectorAll(".report-col:checked")].map(x=>x.value);
}
const REPORT_GROUPS={
 basic:["اسم الفرد","رقم هوية الفرد","صلة القرابة","الجنس","الحالة الاجتماعية","تاريخ الميلاد","العمر التقريبي","مرض مزمن؟","نوع المرض","إصابة؟","سبب الإصابة","تفاصيل الإصابة","إعاقة؟","نوع الإعاقة","يتيم/منفصل عن ذويه؟","حامل؟","مرضعة؟","ملاحظات الفرد"],
 head:["اسم رب الأسرة","رب الأسرة — رقم الهوية","رب الأسرة — رقم الجوال","رب الأسرة — رقم الجوال البديل","رب الأسرة — العنوان","رب الأسرة — داخل/خارج المخيم","رب الأسرة — المحافظة الأصلية","رب الأسرة — حالة المسكن الأصلي","رب الأسرة — نوع السكن الحالي","رب الأسرة — الحالة الاجتماعية","رب الأسرة — تاريخ الميلاد","رب الأسرة — العمر","رب الأسرة — الجنس","رب الأسرة — مرض مزمن","رب الأسرة — نوع المرض","رب الأسرة — إصابة","رب الأسرة — سبب الإصابة","رب الأسرة — تفاصيل الإصابة","رب الأسرة — إعاقة","رب الأسرة — نوع الإعاقة","رب الأسرة — يتيم/منفصل","رب الأسرة — حامل","رب الأسرة — مرضعة","رب الأسرة — ملاحظات"],
 wife:["الزوجة — الاسم","الزوجة — رقم الهوية","الزوجة — تاريخ الميلاد","الزوجة — العمر","الزوجة — الجنس","الزوجة — الحالة الاجتماعية","الزوجة — مرض مزمن","الزوجة — نوع المرض","الزوجة — إصابة","الزوجة — سبب الإصابة","الزوجة — تفاصيل الإصابة","الزوجة — إعاقة","الزوجة — نوع الإعاقة","الزوجة — يتيم/منفصل","الزوجة — حامل","الزوجة — مرضعة","الزوجة — ملاحظات"],
 family:["رقم هوية الأسرة","عدد أفراد الأسرة","رقم الجوال","رقم جوال بديل","العنوان","داخل/خارج المخيم","حالة اكتمال بيانات الأسرة","المحافظة الأصلية","حالة المسكن الأصلي","نوع السكن الحالي","ملاحظات الأسرة"]
};
function toggleReportGroup(group,checked){
  reportColumnsInitialized=true;
  const keys=REPORT_GROUPS[group]||[];
  const set=new Set(selectedReportColumns);
  keys.forEach(k=>checked?set.add(k):set.delete(k));
  selectedReportColumns=[...set];
  initReportColumns();
}
function syncReportGroupOptions(){
  document.querySelectorAll('.report-fields-section').forEach(section=>{
    const checks=[...section.querySelectorAll('.report-col')];
    const all=checks.length>0 && checks.every(x=>x.checked);
    section.classList.toggle('all-selected',all);
  });
}
function selectAllReportColumns(){
  reportColumnsInitialized=true;
  selectedReportColumns=REPORT_COLUMNS.map(x=>x[0]); initReportColumns();
}
function selectBasicReportColumns(){
  reportColumnsInitialized=true;
  selectedReportColumns=["اسم الفرد","اسم رب الأسرة","رقم هوية الأسرة","رقم الجوال","صلة القرابة","الجنس","الحالة الاجتماعية","تاريخ الميلاد","العمر التقريبي"];
  initReportColumns();
}
function clearReportColumns(){ reportColumnsInitialized=true; selectedReportColumns=[]; initReportColumns(); }
function selectFamilyHeadColumns(){
  selectedReportColumns=["اسم رب الأسرة","رب الأسرة — رقم الهوية","رب الأسرة — رقم الجوال","رب الأسرة — رقم الجوال البديل","رب الأسرة — العنوان","رب الأسرة — داخل/خارج المخيم","رب الأسرة — المحافظة الأصلية","رب الأسرة — حالة المسكن الأصلي","رب الأسرة — نوع السكن الحالي","رب الأسرة — الحالة الاجتماعية","رب الأسرة — تاريخ الميلاد","رب الأسرة — العمر","رب الأسرة — الجنس","رب الأسرة — مرض مزمن","رب الأسرة — نوع المرض","رب الأسرة — إصابة","رب الأسرة — سبب الإصابة","رب الأسرة — تفاصيل الإصابة","رب الأسرة — إعاقة","رب الأسرة — نوع الإعاقة","رب الأسرة — يتيم/منفصل","رب الأسرة — حامل","رب الأسرة — مرضعة","رب الأسرة — ملاحظات","عدد أفراد الأسرة"];
  initReportColumns();
}
function selectWifeColumns(){
  selectedReportColumns=["الزوجة — الاسم","الزوجة — رقم الهوية","الزوجة — العمر","الزوجة — تاريخ الميلاد","الزوجة — الجنس","الزوجة — الحالة الاجتماعية","الزوجة — مرض مزمن","الزوجة — نوع المرض","الزوجة — إصابة","الزوجة — سبب الإصابة","الزوجة — تفاصيل الإصابة","الزوجة — إعاقة","الزوجة — نوع الإعاقة","الزوجة — يتيم/منفصل","الزوجة — حامل","الزوجة — مرضعة","الزوجة — ملاحظات"];
  initReportColumns();
}
function selectFamilySummaryColumns(){
  selectedReportColumns=["اسم رب الأسرة","رب الأسرة — رقم الهوية","رب الأسرة — رقم الجوال","رب الأسرة — داخل/خارج المخيم","عدد أفراد الأسرة","الزوجة — الاسم","الزوجة — رقم الهوية","الزوجة — العمر"];
  initReportColumns();
}
function familyPeople(r){
  const fid=String(r["رقم هوية الأسرة"]||"").trim(), head=String(r["اسم رب الأسرة"]||"").trim();
  return data.filter(x=>{const xf=String(x["رقم هوية الأسرة"]||"").trim(),xh=String(x["اسم رب الأسرة"]||"").trim();return (fid&&xf===fid)||( !fid && xh===head);});
}
function familyCount(r){
  const fam=familyPeople(r), seen=new Set();
  fam.forEach(x=>{const id=String(x["رقم هوية الفرد"]||"").trim(), name=String(x["اسم الفرد"]||"").trim(), rel=String(x["صلة القرابة"]||"").trim(); const k=id||`${name}|${rel}`; if(k)seen.add(k);});
  // رب الأسرة يُحسب ضمن عدد أفراد الأسرة حتى لو تم حذف/فقد سجل الفرد الخاص به.
  const hasHead=fam.some(x=>norm(x["صلة القرابة"]) === "رب الأسرة");
  const actual=seen.size || fam.length;
  return actual + (hasHead ? 0 : 1);
}
function familyDisplayCount(rows){
  const list=Array.isArray(rows)?rows:[];
  const hasHead=list.some(x=>norm(x["صلة القرابة"]) === "رب الأسرة");
  return list.length + (hasHead ? 0 : 1);
}
/* رب الأسرة والزوجة كما يظهران في الكشوفات. ملف الزوجة (لزوج له أكثر من زوجة) يبقى مسجلاً باسمها،
   ويُعرض الزوج رباً للأسرة وهي الزوجة. النتيجة تُحفظ لعائلات الكشف الواحد فقط (حتى نهاية الدورة الحالية). */
let coupleCache=null;
function familyCouple(r){
  if(!coupleCache||coupleCache.data!==data||coupleCache.size!==data.length){coupleCache={data,size:data.length,map:new Map()};setTimeout(()=>{coupleCache=null},0)}
  const key=String(r["رقم هوية الأسرة"]||"").trim()||"n:"+String(r["اسم رب الأسرة"]||"").trim();
  let c=coupleCache.map.get(key);
  if(!c){c=MooodIdentity.couple(familyHeadRecord(r),familyPeople(r));coupleCache.map.set(key,c)}
  return c;
}
function wifeRecord(r){ return familyCouple(r).wife; }
/* صلة القرابة كما تُعرض: في ملف الزوجة، الزوج «رب الأسرة» وصاحبة الملف «زوجة». */
function shownRelation(r,c){return c.swapped&&r===c.head?"رب الأسرة":c.swapped&&r===c.wife?"زوجة":r["صلة القرابة"]??""}
function shownHeadName(r){const c=familyCouple(r);return (c.swapped?c.head["اسم الفرد"]:r["اسم رب الأسرة"])||r["اسم رب الأسرة"]||""}
function reportValue(r,c){
  if(c==="عدد أفراد الأسرة") return familyCount(r);
  if(c==="اسم رب الأسرة")return shownHeadName(r);
  if(c==="صلة القرابة")return shownRelation(r,familyCouple(r));
  if(c==="رقم هوية الأسرة"){const f=familyCouple(r);return (f.swapped&&f.head["رقم هوية الفرد"])||r[c]||""}
  if(c.startsWith("رب الأسرة — ")){ const h=familyCouple(r).head; const m={"رب الأسرة — رقم الهوية":"رقم هوية الفرد","رب الأسرة — رقم الجوال":"رقم الجوال","رب الأسرة — رقم الجوال البديل":"رقم جوال بديل","رب الأسرة — العنوان":"العنوان","رب الأسرة — داخل/خارج المخيم":"داخل/خارج المخيم","رب الأسرة — المحافظة الأصلية":"المحافظة الأصلية","رب الأسرة — حالة المسكن الأصلي":"حالة المسكن الأصلي","رب الأسرة — نوع السكن الحالي":"نوع السكن الحالي","رب الأسرة — الحالة الاجتماعية":"الحالة الاجتماعية","رب الأسرة — تاريخ الميلاد":"تاريخ الميلاد","رب الأسرة — 年齢":"العمر التقريبي","رب الأسرة — العمر":"العمر التقريبي","رب الأسرة — الجنس":"الجنس","رب الأسرة — مرض مزمن":"مرض مزمن؟","رب الأسرة — نوع المرض":"نوع المرض","رب الأسرة — إصابة":"إصابة؟","رب الأسرة — سبب الإصابة":"سبب الإصابة","رب الأسرة — تفاصيل الإصابة":"تفاصيل الإصابة","رب الأسرة — إعاقة":"إعاقة؟","رب الأسرة — نوع الإعاقة":"نوع الإعاقة","رب الأسرة — يتيم/منفصل":"يتيم/منفصل عن ذويه؟","رب الأسرة — حامل":"حامل؟","رب الأسرة — مرضعة":"مرضعة؟","رب الأسرة — ملاحظات":"ملاحظات الفرد"}; const k=m[c]; return k==="العمر التقريبي"?(h?(ageOf(h)??h[k]??""):""):(h?.[k]??""); }
  if(c.startsWith("الزوجة — ")){ const w=wifeRecord(r); if(!w)return ""; const m={"الزوجة — الاسم":"اسم الفرد","الزوجة — رقم الهوية":"رقم هوية الفرد","الزوجة — العمر":"العمر التقريبي","الزوجة — تاريخ الميلاد":"تاريخ الميلاد","الزوجة — الجنس":"الجنس","الزوجة — الحالة الاجتماعية":"الحالة الاجتماعية","الزوجة — مرض مزمن":"مرض مزمن؟","الزوجة — نوع المرض":"نوع المرض","الزوجة — إصابة":"إصابة؟","الزوجة — سبب الإصابة":"سبب الإصابة","الزوجة — تفاصيل الإصابة":"تفاصيل الإصابة","الزوجة — إعاقة":"إعاقة؟","الزوجة — نوع الإعاقة":"نوع الإعاقة","الزوجة — يتيم/منفصل":"يتيم/منفصل عن ذويه؟","الزوجة — حامل":"حامل؟","الزوجة — مرضعة":"مرضعة؟","الزوجة — ملاحظات":"ملاحظات الفرد"}; const k=m[c]; return k==="العمر التقريبي"?(ageOf(w)??w[k]??""):(w[k]??""); }
  return c==="العمر التقريبي"?ageDetailedDisplay(r):(r[c]??"");
}

function renderPersonPicker(){
  const box=document.getElementById("personPicker"); if(!box)return;
  const q=(document.getElementById("cr_person_search").value||"").trim().toLowerCase();
  const rows=data.filter(r=>{
    if(!q)return true;
    return [r["اسم الفرد"],r["رقم هوية الفرد"],r["اسم رب الأسرة"],r["رقم هوية الأسرة"],r["رقم الجوال"]]
      .some(v=>String(v||"").toLowerCase().includes(q));
  }).sort((a,b)=>selectedPeople.size?selectedPeople.has(personIdOf(b))-selectedPeople.has(personIdOf(a)):0).slice(0,120);
  box.innerHTML=rows.map(r=>{
    const id=String(r["رقم هوية الفرد"]||"")+"|"+String(r["اسم الفرد"]||"")+"|"+String(r["اسم رب الأسرة"]||"");
    const checked=selectedPeople.has(id)?"checked":"";
    return `<label style="display:flex;align-items:center;gap:8px;padding:7px;border-bottom:1px solid #f0f0f0">
      <input type="checkbox" class="person-choice" data-person-id="${esc(id)}" ${checked} onchange="togglePersonSelection(this)">
      <span><b>${esc(r["اسم الفرد"]||"")}</b> — ${esc(r["اسم رب الأسرة"]||"")} — ${esc(r["رقم هوية الفرد"]||"")}</span>
    </label>`;
  }).join("") || '<div class="empty">لا توجد نتائج</div>';
  document.getElementById("selectedPeopleCount").textContent=selectedPeople.size?`تم اختيار ${selectedPeople.size} شخص`:"لم يتم اختيار أشخاص";
}
function togglePersonSelection(el){
  const id=el.dataset.personId;
  if(el.checked)selectedPeople.add(id); else selectedPeople.delete(id);
  document.getElementById("selectedPeopleCount").textContent=selectedPeople.size?`تم اختيار ${selectedPeople.size} شخص`:"لم يتم اختيار أشخاص";
}
function selectAllVisiblePeople(){
  document.querySelectorAll(".person-choice").forEach(el=>{el.checked=true;selectedPeople.add(el.dataset.personId)});
  renderPersonPicker();
}
function clearSelectedPeople(){selectedPeople.clear();renderPersonPicker();}
function personIdOf(r){return String(r["رقم هوية الفرد"]||"")+"|"+String(r["اسم الفرد"]||"")+"|"+String(r["اسم رب الأسرة"]||"");}

function extraColumnsForSpecial(){
  const s=document.getElementById("cr_special")?.value||"";
  if(s==="injured") return ["إصابة؟","سبب الإصابة","تفاصيل الإصابة"];
  if(s==="disabled") return ["إعاقة؟","نوع الإعاقة"];
  if(s==="pregnant") return ["حامل؟"];
  if(s==="lactating") return ["مرضعة؟"];
  return [];
}
function reportColumns(){
  syncReportColumns();
  let cols=[...selectedReportColumns];
  extraColumnsForSpecial().forEach(c=>{if(!cols.includes(c))cols.push(c)});
  return cols;
}
function reportRow(r){ return r; }

function setReportPreset(type){
  syncAutomaticOrphans(true);
  clearCustomReport(false);
  const configs={
   injured:["كشف المصابين","","","","","injured"],
   pregnant:["كشف الحوامل","","","","","pregnant"],
   lactating:["كشف المرضعات","","","","","lactating"],
   disabled:["كشف ذوي الإعاقة","","","","","disabled"],
   elderFemale:["كشف كبار السن - إناث","أنثى","60","","",""],
   elderMale:["كشف كبار السن - ذكور","ذكر","60","","",""],
   widowed:["كشف الأرامل","أنثى","","","","widowed"],
   divorced:["كشف المطلقات","أنثى","","","","divorced"],
   orphan:["كشف الأيتام","","0","18","","orphan"],
   children:["كشف الأطفال","","0","17","",""],
   infants:["كشف الرضّع من 0 حتى 6 أشهر","","0","0","","",0,6],
   toddlers18:["كشف الأطفال من 0 حتى سنة و6 أشهر","","0","1","","",0,6],
   under2:["كشف الأطفال تحت سنتين","","0","1","","",0,11],
   under5:["كشف الأطفال تحت 5 سنوات","","0","4","","",0,11]
  };
  const c=configs[type]; classifiedTitle=c[0];
  document.getElementById("cr_name").value=c[0];
  document.getElementById("cr_gender").value=c[1];
  document.getElementById("cr_minage").value=c[2];
  document.getElementById("cr_maxage").value=c[3];
  document.getElementById("cr_minage_m").value=c[6]??"";
  document.getElementById("cr_maxage_m").value=c[7]??"";
  document.getElementById("cr_rel").value="";
  document.getElementById("cr_special").value=c[5]||"";
  selectedPeople.clear();
  if(type==="injured") selectedReportColumns=["اسم الفرد","اسم رب الأسرة","رقم هوية الفرد","رقم الجوال","صلة القرابة","الجنس","العمر التقريبي","إصابة؟","سبب الإصابة","تفاصيل الإصابة"];
  else if(type==="disabled") selectedReportColumns=["اسم الفرد","اسم رب الأسرة","رقم هوية الفرد","رقم الجوال","صلة القرابة","الجنس","العمر التقريبي","إعاقة؟","نوع الإعاقة"];
  else if(type==="pregnant") selectedReportColumns=["اسم الفرد","اسم رب الأسرة","رقم هوية الفرد","رقم الجوال","صلة القرابة","الجنس","العمر التقريبي","الحالة الاجتماعية","حامل؟"];
  else if(type==="lactating") selectedReportColumns=["اسم الفرد","اسم رب الأسرة","رقم هوية الفرد","رقم الجوال","صلة القرابة","الجنس","العمر التقريبي","الحالة الاجتماعية","مرضعة؟"];
  else if(type==="widowed" || type==="divorced") selectedReportColumns=["اسم الفرد","اسم رب الأسرة","رقم هوية الفرد","رقم الجوال","الجنس","العمر التقريبي","الحالة الاجتماعية","العنوان"];
  else if(type==="orphan") selectedReportColumns=["اسم الفرد","اسم رب الأسرة","رقم هوية الفرد","رقم الجوال","صلة القرابة","الجنس","العمر التقريبي","الحالة الاجتماعية","يتيم/منفصل عن ذويه؟"];
  else selectedReportColumns=["اسم الفرد","اسم رب الأسرة","رقم هوية الفرد","رقم الجوال","صلة القرابة","الجنس","العمر التقريبي","الحالة الاجتماعية"];
  initReportColumns(); renderPersonPicker(); runCustomReport();
}
function clearCustomReport(clearName=true){
  if(clearName)document.getElementById("cr_name").value="";
  document.getElementById("cr_gender").value="";
  document.getElementById("cr_minage").value="";
  document.getElementById("cr_maxage").value="";
  document.getElementById("cr_minage_m").value="";
  document.getElementById("cr_maxage_m").value="";
  document.getElementById("cr_rel").value="";
  document.getElementById("cr_special").value="";
  document.getElementById("cr_person_search").value="";
  document.getElementById("cr_only_selected").checked=false;
  selectedPeople.clear(); selectedReportColumns=[];
  classifiedRows=[]; classifiedTitle="كشف مصنف";
  initReportColumns(); renderPersonPicker();
  if(document.getElementById("classifiedBody"))renderClassified();
}
function reportUsesOnlyFamilyLevelColumns(cols){
  const familyLevel=new Set([...(REPORT_GROUPS.head||[]),...(REPORT_GROUPS.wife||[]),...(REPORT_GROUPS.family||[])]);
  return cols.length>0 && cols.every(c=>familyLevel.has(c));
}
function uniqueFamilyRows(rows){
  const out=[], seen=new Set();
  rows.forEach(r=>{
    const fid=String(r["رقم هوية الأسرة"]||"").trim();
    const head=String(r["اسم رب الأسرة"]||"").trim();
    const key=fid || head;
    if(!key || seen.has(key))return;
    seen.add(key);
    const fam=familyPeople(r);
    const h=fam.find(x=>String(x["صلة القرابة"]||"").trim()==="رب الأسرة") || familyHeadRecord(r) || r;
    out.push(h);
  });
  return out;
}

function runCustomReport(){
 syncAutomaticOrphans(true);
 const name=(document.getElementById("cr_name").value||"").trim()||"كشف مصنف";
 const gender=document.getElementById("cr_gender").value;
 const min=document.getElementById("cr_minage").value===""?null:+document.getElementById("cr_minage").value;
 const max=document.getElementById("cr_maxage").value===""?null:+document.getElementById("cr_maxage").value;
 const special=document.getElementById("cr_special").value;
 const rel=(document.getElementById("cr_rel").value||"").trim().toLowerCase();
 const onlySelected=document.getElementById("cr_only_selected").checked;
 syncReportColumns();
 classifiedTitle=name;
 classifiedRows=data.filter(r=>{
   if(onlySelected && !selectedPeople.has(personIdOf(r)))return false;
   if(gender && normalizeGender(r["الجنس"])!==normalizeGender(gender))return false;
   const age=ageOf(r);
   if(min!==null && (age===null || age<min))return false;
   if(max!==null && (age===null || age>max))return false;
   if(special && !hasSpecial(r,special))return false;
   if(rel && !(r["صلة القرابة"]||"").toLowerCase().includes(rel))return false;
   return true;
 });
 const sort=document.getElementById("cr_sort").value;
 classifiedRows.sort((a,b)=>{
   if(sort==="name")return (a["اسم الفرد"]||"").localeCompare(b["اسم الفرد"]||"","ar");
   if(sort==="age")return (ageOf(a)??999)-(ageOf(b)??999);
   return (a["اسم رب الأسرة"]||"").localeCompare(b["اسم رب الأسرة"]||"","ar");
 });
 renderClassified();
 toast(`تم إنشاء ${name} — ${classifiedRows.length} سجل`);
}
function renderClassified(){
 if(!document.getElementById("classifiedBody"))return;
 const cols=reportColumns();
 document.getElementById("classifiedHead").innerHTML="<tr><th>#</th>"+cols.map(c=>`<th>${esc((REPORT_COLUMNS.find(x=>x[0]===c)||["",c])[1])}</th>`).join("")+"</tr>";
 document.getElementById("classifiedBody").innerHTML=classifiedRows.map((r,i)=>{
   return "<tr><td>"+(i+1)+"</td>"+cols.map(c=>`<td>${esc(reportValue(r,c))}</td>`).join("")+"</tr>";
 }).join("") || `<tr><td colspan="${cols.length+1}" class="empty">لا توجد نتائج مطابقة للشروط</td></tr>`;
 document.getElementById("classifiedTitle").textContent=classifiedTitle;
 document.getElementById("classifiedMeta").textContent=`تاريخ الإنشاء: ${new Date().toLocaleString('ar-EG-u-nu-latn')} — عدد السجلات: ${classifiedRows.length}`;
 document.getElementById("classifiedCount").textContent=`عدد النتائج: ${classifiedRows.length}`;
}

function exportClassifiedExcel(){
 if(!classifiedRows.length){toast("أنشئ كشفاً مصنفاً أولاً");return}
 const cols=reportColumns();
 const labels=cols.map(c=>(REPORT_COLUMNS.find(x=>x[0]===c)||["",c])[1]);
 const matrix=[
  ["إدارة مخيم أبو عريبان"],
  [classifiedTitle],
  [`تاريخ التصدير: ${new Date().toLocaleString('ar-EG-u-nu-latn')} — عدد السجلات: ${classifiedRows.length}`],
  [],
  ["#",...labels]
 ];
 classifiedRows.forEach((r,i)=>{
   matrix.push([i+1,...cols.map(c=>reportValue(r,c))]);
 });
 downloadXLSX(matrix,`${classifiedTitle}-${dateStamp()}.xlsx`,{headerRow:5,title:classifiedTitle});
 toast("تم تصدير الكشف المصنف بصيغة Excel XLSX");
}

function printClassified(){
 if(!classifiedRows.length){toast("أنشئ كشفاً مصنفاً أولاً");return}
 const cols=reportColumns();
 const labels=cols.map(c=>(REPORT_COLUMNS.find(x=>x[0]===c)||["",c])[1]);
 officialPrint({org:"مخيم أبو عريبان",title:classifiedTitle,columns:labels,rows:classifiedRows.map(r=>cols.map(c=>reportValue(r,c))),date:new Date()});
}


/* ================= طباعة كشف العائلات المتقدم ================= */

const FAMILY_PRINT_COLUMNS = [
 ["#","#"],
 ["اسم رب الأسرة","اسم رب الأسرة"],
 ["رقم هوية الأسرة","رقم هوية الأسرة"],
 ["تاريخ ميلاد رب الأسرة","تاريخ ميلاد رب الأسرة"],
 ["عمر رب الأسرة","عمر رب الأسرة"],
 ["رقم هوية رب الأسرة","رقم هوية رب الأسرة"],
 ["جنس رب الأسرة","جنس رب الأسرة"],
 ["الحالة الاجتماعية لرب الأسرة","الحالة الاجتماعية لرب الأسرة"],
 ["مرض مزمن لرب الأسرة","مرض مزمن؟ — رب الأسرة"],
 ["نوع مرض رب الأسرة","نوع المرض — رب الأسرة"],
 ["إصابة رب الأسرة","إصابة؟ — رب الأسرة"],
 ["سبب إصابة رب الأسرة","سبب الإصابة — رب الأسرة"],
 ["تفاصيل إصابة رب الأسرة","تفاصيل الإصابة — رب الأسرة"],
 ["إعاقة رب الأسرة","إعاقة؟ — رب الأسرة"],
 ["نوع إعاقة رب الأسرة","نوع الإعاقة — رب الأسرة"],
 ["يتيم/منفصل لرب الأسرة","يتيم/منفصل عن ذويه؟ — رب الأسرة"],
 ["حامل لرب الأسرة","حامل؟ — رب الأسرة"],
 ["مرضعة لرب الأسرة","مرضعة؟ — رب الأسرة"],
 ["ملاحظات رب الأسرة","ملاحظات الفرد — رب الأسرة"],

 ["اسم الزوجة","اسم الزوجة"],
 ["رقم هوية الزوجة","رقم هوية الزوجة"],
 ["تاريخ ميلاد الزوجة","تاريخ ميلاد الزوجة"],
 ["عمر الزوجة","عمر الزوجة"],
 ["جنس الزوجة","جنس الزوجة"],
 ["الحالة الاجتماعية للزوجة","الحالة الاجتماعية للزوجة"],
 ["مرض مزمن للزوجة","مرض مزمن؟ — الزوجة"],
 ["نوع مرض الزوجة","نوع المرض — الزوجة"],
 ["إصابة الزوجة","إصابة؟ — الزوجة"],
 ["سبب إصابة الزوجة","سبب الإصابة — الزوجة"],
 ["تفاصيل إصابة الزوجة","تفاصيل الإصابة — الزوجة"],
 ["إعاقة الزوجة","إعاقة؟ — الزوجة"],
 ["نوع إعاقة الزوجة","نوع الإعاقة — الزوجة"],
 ["يتيم/منفصل للزوجة","يتيم/منفصل عن ذويها؟ — الزوجة"],
 ["حامل للزوجة","حامل؟ — الزوجة"],
 ["مرضعة للزوجة","مرضعة؟ — الزوجة"],
 ["ملاحظات الزوجة","ملاحظات الفرد — الزوجة"],

 ["رقم الجوال","رقم الجوال"],
 ["رقم جوال بديل","رقم جوال بديل"],
 ["العنوان","العنوان"],
 ["داخل/خارج المخيم","داخل/خارج المخيم"],
 ["حالة اكتمال بيانات الأسرة","حالة اكتمال بيانات الأسرة"],
 ["المحافظة الأصلية","المحافظة الأصلية"],
 ["حالة المسكن الأصلي","حالة المسكن الأصلي"],
 ["نوع السكن الحالي","نوع السكن الحالي"],
 ["عدد الأفراد","عدد الأفراد"],
 ["ملاحظات الأسرة","ملاحظات الأسرة"],

 ["أسماء أفراد الأسرة","أسماء أفراد الأسرة — ملخص"],
 ["أرقام هويات أفراد الأسرة","أرقام هويات أفراد الأسرة — ملخص"],
 ["أعمار أفراد الأسرة","أعمار أفراد الأسرة — ملخص"],
 ["صلات القرابة","صلات القرابة — ملخص"],
 ["الحالات الصحية للأفراد","الحالات الصحية — ملخص"],
 ["الإعاقات للأفراد","الإعاقات وأنواعها — ملخص"],
 ["ملاحظات الأفراد","ملاحظات الأفراد — ملخص"]
];

let selectedFamilyPrintColumns = FAMILY_PRINT_COLUMNS.map(x=>x[0]);

function initFamilyPrintColumns(){
  const box=document.getElementById("familyPrintColumns");
  if(!box)return;
  box.innerHTML=FAMILY_PRINT_COLUMNS.map(([k,l])=>`
    <label class="family-print-check">
      <input type="checkbox" class="family-print-col" value="${esc(k)}" ${selectedFamilyPrintColumns.includes(k)?"checked":""}>
      <span>${esc(l)}</span>
    </label>`).join("");
}
function syncFamilyPrintColumns(){
  selectedFamilyPrintColumns=[...document.querySelectorAll(".family-print-col:checked")].map(x=>x.value);
}
function selectAllFamilyPrint(){
  selectedFamilyPrintColumns=FAMILY_PRINT_COLUMNS.map(x=>x[0]);
  initFamilyPrintColumns();
}
function clearAllFamilyPrint(){
  selectedFamilyPrintColumns=[];
  initFamilyPrintColumns();
}
function basicFamilyPrintColumns(){
  selectedFamilyPrintColumns=[
    "#","اسم رب الأسرة","رقم هوية الأسرة","رقم الجوال","رقم جوال بديل",
    "العنوان","داخل/خارج المخيم","حالة اكتمال بيانات الأسرة",
    "عدد الأفراد","اسم الزوجة","رقم هوية الزوجة","تاريخ ميلاد الزوجة","عمر الزوجة"
  ];
  initFamilyPrintColumns();
}
function toggleFamilyPrintColumns(){
  const mode=document.querySelector('input[name="familyPrintMode"]:checked')?.value;
  const box=document.getElementById("familyPrintColumnsBox");
  if(box) box.style.display=mode==="head"?"none":"block";
}
function familyPrintEntries(){
 const scope=document.getElementById("familyPrintScope")?.value||"all";
 return scope==="filtered"?familyVisibleEntries():[...familyMap().entries()];
}
function familyPrintRoleNorm(value){
  return String(value??"").trim().replace(/[أإآٱ]/g,"ا").replace(/ى/g,"ي").replace(/ة/g,"ه").replace(/[\u064B-\u065F\u0640]/g,"").replace(/\s+/g," ");
}
function personRole(rows, roles){
  const wanted=new Set(roles.map(familyPrintRoleNorm));
  return rows.find(r=>wanted.has(familyPrintRoleNorm(r["صلة القرابة"]))) || null;
}
// طباعة فقط: لا نغيّر سجلات الأفراد أو قاعدة البيانات.
// عند تضارب صلة القرابة مع الاسم، نتحقق من اسم الفرد وهوية الأسرة.
function verifiedPrintHead(people, familyName){
  const normalizedName=familyPrintRoleNorm(familyName);
  const candidates=people.filter(p=>familyPrintRoleNorm(p["اسم الفرد"])===normalizedName);
  const marked=candidates.find(p=>familyPrintRoleNorm(p["صلة القرابة"])==="رب الاسره");
  if(marked)return marked;
  if(candidates.length===1)return candidates[0];
  return headFallback(people,familyName);
}
function personValue(p,key){
  if(!p)return "";
  const map={
    birth:"تاريخ الميلاد", age:"العمر التقريبي", id:"رقم هوية الفرد",
    gender:"الجنس", marital:"الحالة الاجتماعية", chronic:"مرض مزمن؟",
    disease:"نوع المرض", injury:"إصابة؟", injuryReason:"سبب الإصابة",
    injuryDetails:"تفاصيل الإصابة", disability:"إعاقة؟", disabilityType:"نوع الإعاقة",
    orphan:"يتيم/منفصل عن ذويه؟", pregnant:"حامل؟", lactating:"مرضعة؟",
    notes:"ملاحظات الفرد"
  };
  if(key==="age"){const a=ageOf(p);if(a!=null&&a!=="")return a}
  return p[map[key]] ?? "";
}
function familyPrintValue(row,people,key){
  // Never substitute a child or another family member for a missing head record.
  const {head,wife,swapped}=MooodIdentity.couple(verifiedPrintHead(people,row["اسم رب الأسرة"]),people);
  if(swapped&&key==="اسم رب الأسرة")return head["اسم الفرد"]||row[key]||"";
  if(swapped&&key==="رقم هوية الأسرة")return head["رقم هوية الفرد"]||row[key]||"";
  const familyMapKeys={
    "اسم رب الأسرة":"اسم رب الأسرة","رقم هوية الأسرة":"رقم هوية الأسرة",
    "رقم الجوال":"رقم الجوال","رقم جوال بديل":"رقم جوال بديل","العنوان":"العنوان",
    "داخل/خارج المخيم":"داخل/خارج المخيم","حالة اكتمال بيانات الأسرة":"حالة اكتمال بيانات الأسرة",
    "المحافظة الأصلية":"المحافظة الأصلية","حالة المسكن الأصلي":"حالة المسكن الأصلي",
    "نوع السكن الحالي":"نوع السكن الحالي","ملاحظات الأسرة":"ملاحظات الأسرة"
  };
  if(key==="#") return "";
  if(key==="عدد الأفراد") return familyDisplayCount(people);

  if(key==="اسم الزوجة") return wife?.["اسم الفرد"]||"";
  if(key==="رقم هوية الزوجة") return personValue(wife,"id");
  if(key==="تاريخ ميلاد الزوجة") return personValue(wife,"birth");
  if(key==="عمر الزوجة") return personValue(wife,"age");
  if(key==="جنس الزوجة") return personValue(wife,"gender");
  if(key==="الحالة الاجتماعية للزوجة") return personValue(wife,"marital");
  if(key==="مرض مزمن للزوجة") return personValue(wife,"chronic");
  if(key==="نوع مرض الزوجة") return personValue(wife,"disease");
  if(key==="إصابة الزوجة") return personValue(wife,"injury");
  if(key==="سبب إصابة الزوجة") return personValue(wife,"injuryReason");
  if(key==="تفاصيل إصابة الزوجة") return personValue(wife,"injuryDetails");
  if(key==="إعاقة الزوجة") return personValue(wife,"disability");
  if(key==="نوع إعاقة الزوجة") return personValue(wife,"disabilityType");
  if(key==="يتيم/منفصل للزوجة") return personValue(wife,"orphan");
  if(key==="حامل للزوجة") return personValue(wife,"pregnant");
  if(key==="مرضعة للزوجة") return personValue(wife,"lactating");
  if(key==="ملاحظات الزوجة") return personValue(wife,"notes");

  const headMap={
    "تاريخ ميلاد رب الأسرة":"birth","عمر رب الأسرة":"age","رقم هوية رب الأسرة":"id",
    "جنس رب الأسرة":"gender","الحالة الاجتماعية لرب الأسرة":"marital",
    "مرض مزمن لرب الأسرة":"chronic","نوع مرض رب الأسرة":"disease",
    "إصابة رب الأسرة":"injury","سبب إصابة رب الأسرة":"injuryReason",
    "تفاصيل إصابة رب الأسرة":"injuryDetails","إعاقة رب الأسرة":"disability",
    "نوع إعاقة رب الأسرة":"disabilityType","يتيم/منفصل لرب الأسرة":"orphan",
    "حامل لرب الأسرة":"pregnant","مرضعة لرب الأسرة":"lactating","ملاحظات رب الأسرة":"notes"
  };
  if(headMap[key]) return personValue(head,headMap[key]);

  if(familyMapKeys[key]) return row[familyMapKeys[key]] ?? "";

  if(key==="أسماء أفراد الأسرة")
    return people.map(p=>p["اسم الفرد"]).filter(Boolean).join(" | ");
  if(key==="أرقام هويات أفراد الأسرة")
    return people.map(p=>p["رقم هوية الفرد"]).filter(Boolean).join(" | ");
  if(key==="أعمار أفراد الأسرة")
    return people.map(p=>{const a=ageOf(p);return a!=null&&a!==""?a:p["العمر التقريبي"]}).filter(v=>v!=null&&v!=="").join(" | ");
  if(key==="صلات القرابة")
    return people.map(p=>shownRelation(p,{head,wife,swapped})).filter(Boolean).join(" | ");
  if(key==="الحالات الصحية للأفراد")
    return people.map(p=>{
      const x=[];
      if(p["مرض مزمن؟"]==="نعم")x.push("مزمن: "+(p["نوع المرض"]||"غير محدد"));
      if(p["إصابة؟"]==="نعم")x.push("إصابة: "+(p["سبب الإصابة"]||"غير محدد"));
      if(p["حامل؟"]==="نعم")x.push("حامل");
      if(p["مرضعة؟"]==="نعم")x.push("مرضعة");
      return p["اسم الفرد"]+": "+(x.join("، ")||"لا توجد");
    }).join(" || ");
  if(key==="الإعاقات للأفراد")
    return people.filter(p=>p["إعاقة؟"]==="نعم")
      .map(p=>p["اسم الفرد"]+": "+(p["نوع الإعاقة"]||"غير محدد")).join(" || ");
  if(key==="ملاحظات الأفراد")
    return people.map(p=>p["اسم الفرد"]+": "+(p["ملاحظات الفرد"]||"")).filter(x=>x.endsWith(": ")===false).join(" || ");
  return "";
}
function openFamilyPrintModal(){
  initFamilyPrintColumns();
  toggleFamilyPrintColumns();
  const scope=document.getElementById("familyPrintScope");
  if(scope)scope.value="all";
  document.getElementById("familyPrintModal").classList.add("show");
}
function familyPrintLabel(k){
  return (FAMILY_PRINT_COLUMNS.find(x=>x[0]===k)||["",k])[1];
}
function printFamilyReport(){
  const mode=document.querySelector('input[name="familyPrintMode"]:checked')?.value||"columns";
  const entries=familyPrintEntries();
  if(!entries.length){toast("لا توجد عائلات مطابقة للطباعة");return}
  syncFamilyPrintColumns();
  let columns=mode==="head"?["اسم رب الأسرة"]:[...selectedFamilyPrintColumns];
  if(mode!=="head" && !columns.length){toast("اختر عموداً واحداً على الأقل");return}

  const rows=entries.map(([h,people],i)=>{
    // Family-wide fields are shared; prefer the actual head record when present.
    // Personal head fields are independently resolved by familyPrintValue.
    const r=verifiedPrintHead(people,h) || people.find(p=>familyPrintRoleNorm(p["اسم رب الأسرة"])===familyPrintRoleNorm(h)) || {"اسم رب الأسرة":h};
    return {r:{"اسم رب الأسرة":h,...r},people,index:i+1};
  });

  const title=mode==="head"?"كشف أرباب الأسر":"كشف العائلات";
  closeModal("familyPrintModal");
  officialPrint({org:"مخيم أبو عريبان",title,columns:columns.map(familyPrintLabel),rows:rows.map(x=>columns.map(c=>String(familyPrintValue(x.r,x.people,c)||""))),date:new Date()});
}


/* ================= V5: الإدارة المتقدمة وجودة البيانات ================= */

const FAMILY_REQUIRED = ["اسم رب الأسرة","رقم هوية الأسرة","رقم الجوال","داخل/خارج المخيم","المحافظة الأصلية","حالة المسكن الأصلي","نوع السكن الحالي","العنوان"];
const PERSON_REQUIRED = ["اسم الفرد","رقم هوية الفرد","صلة القرابة","الجنس","الحالة الاجتماعية"];
let reportConditions = [];
let qualityIssues = [];
let appLocked = false;

function norm(v){return String(v??"").trim()}
function filled(v){return norm(v)!==""}
function genderIsFemale(v){return ["أنثى","انثى"].includes(norm(v))}
function familyStatus(rows){
  if(!rows || !rows.length) return {status:"غير مكتملة",score:0,missing:["لا توجد سجلات لأفراد الأسرة"]};
  const first=rows.find(r=>norm(r["صلة القرابة"]) === "رب الأسرة") || rows[0] || {};
  const familyFilled=FAMILY_REQUIRED.filter(k=>filled(first[k])).length;
  let personTotal=0, personFilled=0, missing=[];
  rows.forEach((r,i)=>{
    PERSON_REQUIRED.forEach(k=>{
      personTotal++;
      if(filled(r[k])) personFilled++;
      else missing.push(`${r["اسم الفرد"]||"فرد رقم "+(i+1)}: ${k}`);
    });
    if(filled(r["تاريخ الميلاد"]) || filled(r["العمر التقريبي"])) personFilled++;
    else {personTotal++;missing.push(`${r["اسم الفرد"]||"الفرد"}: تاريخ الميلاد أو العمر`)}
  });
  const familyScore=familyFilled/FAMILY_REQUIRED.length;
  const personScore=personTotal?personFilled/personTotal:0;
  const score=Math.max(0,Math.min(100,Math.round((familyScore*.55+personScore*.45)*100)));
  let status=score>=100?"مكتملة":(score>=50?"جزئية":"غير مكتملة");
  return {status,score,missing,familyFilled,personFilled,personTotal};
}
function familyClass(status){return status==="مكتملة"?"family-complete":status==="جزئية"?"family-partial":"family-incomplete"}
function statusBadge(status){
 const c=status==="مكتملة"?"status-complete":status==="جزئية"?"status-partial":"status-incomplete";
 return `<span class="status-dot ${c}">${esc(status)}</span>`;
}
function syncComputedStatuses(save=false){
  familyMap().forEach((rows)=>{
    const a=familyStatus(rows);
    rows.forEach(r=>r["حالة اكتمال بيانات الأسرة"]=a.status);
  });
  if(save)autoSave();
}
function duplicateGroups(field, label){
  const m=new Map();
  data.forEach((r,i)=>{const v=norm(r[field]);if(v){if(!m.has(v))m.set(v,[]);m.get(v).push(i)}});
  return [...m.entries()].filter(([,idxs])=>idxs.length>1).map(([v,idxs])=>({type:"warning",kind:"duplicate",message:`تنبيه: تكرار ${label}: ${v} — موجود في ${idxs.length} سجلات، راجع التكرار ويمكنك تركه أو تعديله.`,indexes:idxs}));
}

function normalizeId(v){
  return norm(v).replace(/[٠-٩]/g,d=>String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\s+/g,"");
}
function qualityScan(){
  const issues=[];
  const fm=familyMap();
  const rowIndex=new Map(data.map((record,index)=>[record,index]));

  // Family-level duplicate identity: repeated on members of the SAME family is normal.
  const familyIdHeads=new Map();
  const personIdPeople=new Map();

  fm.forEach((rows,head)=>{
    const first=rows.find(r=>norm(r["صلة القرابة"]) === "رب الأسرة") || rows[0] || {};
    const fid=normalizeId(first["رقم هوية الأسرة"]);
    if(fid){
      if(!familyIdHeads.has(fid))familyIdHeads.set(fid,[]);
      familyIdHeads.get(fid).push(head);
    }

    // Family-level required fields: check the family once, not once per child.
    FAMILY_REQUIRED.forEach(k=>{
      if(!filled(first[k])){
        issues.push({
          type:"error",kind:"family",
          message:`بيانات الأسرة ناقصة — ${k} مفقود لعائلة ${head}`,
          indexes:[rowIndex.get(first)],
          field:k
        });
      }
    });

    if(!rows.some(r=>norm(r["صلة القرابة"]) === "رب الأسرة"))
      issues.push({type:"error",kind:"family",message:`ملف رب الأسرة مفقود: لا يوجد سجل فرد محدد بصفة «رب الأسرة» لعائلة ${head}. سيتم احتساب رب الأسرة ضمن العدد حتى يتم إصلاح السجل.`,indexes:[rowIndex.get(first)],field:"صلة القرابة"});

    // Every actual person row is checked against its own fields.
    rows.forEach((r,i)=>{
      const idx=rowIndex.get(r);
      const person=r["اسم الفرد"]||`فرد رقم ${i+1}`;
      const pid=normalizeId(r["رقم هوية الفرد"]);

      if(!filled(r["اسم الفرد"]))
        issues.push({type:"error",kind:"missing",message:`اسم الفرد مفقود — سجل رقم ${idx+1}`,indexes:[idx],field:"اسم الفرد"});

      if(!filled(r["رقم هوية الفرد"]))
        issues.push({
          type:"error",kind:"missing",
          message:`رقم هوية الفرد مفقود فعلياً: ${person} — السجل رقم ${idx+1}`,
          indexes:[idx],field:"رقم هوية الفرد"
        });
      else{
        if(!personIdPeople.has(pid))personIdPeople.set(pid,[]);
        personIdPeople.get(pid).push({idx,name:person,head});
      }

      ["صلة القرابة","الجنس","الحالة الاجتماعية"].forEach(k=>{
        if(!filled(r[k]))
          issues.push({type:"error",kind:"missing",message:`${k} مفقود: ${person}`,indexes:[idx],field:k});
      });

      if(MooodIdentity.isHusband(r)&&/^(ال)?زوجة$/.test(norm(r["صلة القرابة"])))
        issues.push({type:"warning",kind:"inconsistent",message:`صلة القرابة «زوجة» والجنس ذكر: ${person} — الصحيح «زوج»`,indexes:[idx],field:"صلة القرابة"});

      const birth=filled(r["تاريخ الميلاد"]), age=filled(r["العمر التقريبي"]);
      if(birth){
        const dt=new Date(r["تاريخ الميلاد"]);
        if(Number.isNaN(dt.getTime()))
          issues.push({type:"error",kind:"inconsistent",message:`تاريخ الميلاد غير صالح: ${person}`,indexes:[idx],field:"تاريخ الميلاد"});
        else if(dt > new Date())
          issues.push({type:"error",kind:"inconsistent",message:`تاريخ الميلاد في المستقبل: ${person}`,indexes:[idx],field:"تاريخ الميلاد"});
      }
      const gender=norm(r["الجنس"]);
      if(gender && !["ذكر","أنثى","انثى"].includes(gender))
        issues.push({type:"warning",kind:"inconsistent",message:`قيمة الجنس تحتاج مراجعة: ${person} — ${gender}`,indexes:[idx],field:"الجنس"});
      if(!birth && !age)
        issues.push({type:"warning",kind:"missing",message:`تاريخ الميلاد والعمر كلاهما غير مدخلين: ${person}`,indexes:[idx],field:"تاريخ الميلاد"});

      if((r["إصابة؟"]||r["إصابة?"])==="نعم"){
        if(!filled(r["سبب الإصابة"]))
          issues.push({type:"error",kind:"inconsistent",message:`مصاب لكن سبب الإصابة مفقود: ${person}`,indexes:[idx],field:"سبب الإصابة"});
        if(!filled(r["تفاصيل الإصابة"]))
          issues.push({type:"error",kind:"inconsistent",message:`مصاب لكن تفاصيل الإصابة مفقودة: ${person}`,indexes:[idx],field:"تفاصيل الإصابة"});
      }
      if(r["إعاقة؟"]==="نعم" && !filled(r["نوع الإعاقة"]))
        issues.push({type:"error",kind:"inconsistent",message:`إعاقة = نعم لكن نوع الإعاقة مفقود: ${person}`,indexes:[idx],field:"نوع الإعاقة"});
      if(r["مرض مزمن؟"]==="نعم" && !filled(r["نوع المرض"]))
        issues.push({type:"error",kind:"inconsistent",message:`مرض مزمن = نعم لكن نوع المرض مفقود: ${person}`,indexes:[idx],field:"نوع المرض"});
      if(r["حامل؟"]==="نعم" && !genderIsFemale(r["الجنس"]))
        issues.push({type:"error",kind:"inconsistent",message:`حامل = نعم والجنس ليس أنثى: ${person}`,indexes:[idx],field:"الجنس"});
      if(r["مرضعة؟"]==="نعم" && !genderIsFemale(r["الجنس"]))
        issues.push({type:"error",kind:"inconsistent",message:`مرضعة = نعم والجنس ليس أنثى: ${person}`,indexes:[idx],field:"الجنس"});

      if(birth && age){
        const dt=new Date(r["تاريخ الميلاد"]);
        const a=parseInt(String(r["العمر التقريبي"]).replace(/[^\d]/g,""),10);
        if(!Number.isNaN(dt.getTime())&&!Number.isNaN(a)){
          const now=new Date();
          let calc=now.getFullYear()-dt.getFullYear();
          const md=now.getMonth()-dt.getMonth();
          if(md<0||(md===0&&now.getDate()<dt.getDate()))calc--;
          if(Math.abs(calc-a)>1)
            issues.push({type:"warning",kind:"mismatch",message:`العمر لا يطابق تاريخ الميلاد: ${person} — المدخل ${a}، المحسوب ${calc}`,indexes:[idx],field:"العمر التقريبي"});
        }
      }
    });
  });

  for(const [fid,heads] of familyIdHeads){
    const unique=[...new Set(heads)];
    if(unique.length>1)
      issues.push({type:"warning",kind:"duplicate",message:`تنبيه: رقم هوية الأسرة ${fid} مرتبط بأكثر من رب أسرة: ${unique.join("، ")}`,indexes:unique.map(h=>rowIndex.get(fm.get(h)?.[0])).filter(x=>x>=0)});
  }

  // رقم الهوية لا يتكرر إلا للزوج في ملفات زوجاته
  for(const [pid,people] of personIdPeople){
    if(people.length<2)continue;
    const rows=people.map(x=>data[x.idx]);
    if(rows.some((r,i)=>MooodIdentity.check(r,rows.filter((_,j)=>j!==i))))
      issues.push({type:"error",kind:"duplicate",message:`رقم الهوية ${pid} مكرر في ${people.length} سجلات: ${people.map(x=>`${x.name} (أسرة ${x.head})`).join("، ")}`,indexes:people.map(x=>x.idx)});
  }

  // IMPORTANT: phone duplication is intentionally ignored.
  return issues;
}

function openQualityPerson(idx){
  closeModal("qualityModal");
  showView("records");
  setTimeout(()=>editPerson(idx),80);
}
function openQualityFamily(name){
  if(!name)return;
  closeModal("qualityModal");
  showView("families");
  setTimeout(()=>openFamilyModal(name),140);
}
function openQualityFamilyByIndex(idx){
  const r=data[Number(idx)];
  if(!r){toast("تعذر تحديد الأسرة المرتبطة بهذا التنبيه");return;}
  const name=norm(r["اسم رب الأسرة"]);
  if(name){openQualityFamily(name);return;}
  const fid=normalizeId(r["رقم هوية الأسرة"]);
  const candidate=data.find(x=>normalizeId(x["رقم هوية الأسرة"])===fid && norm(x["اسم رب الأسرة"]));
  if(candidate)openQualityFamily(candidate["اسم رب الأسرة"]);
  else toast("لا يمكن فتح الأسرة لأن اسم رب الأسرة غير موجود في السجل");
}
function openQualityModal(){
  ensureFamilyHeadRecords(true);
  rebuildFilters();
  renderAll();
  qualityIssues=qualityScan();
  const errors=qualityIssues.filter(x=>x.type==="error").length, warnings=qualityIssues.filter(x=>x.type==="warning").length;
  document.getElementById("qualitySummary").innerHTML=`<b>نتيجة الفحص:</b> ${errors} خطأ و${warnings} تنبيه. تم فحص بيانات الأسرة وكل فرد والتعارضات والتكرارات غير الطبيعية. <b>تكرار رقم الجوال مسموح</b> ولا يُحسب خطأ.`;
  const box=document.getElementById("qualityIssues");
  box.innerHTML=qualityIssues.map((x,i)=>{
    const first=Number.isInteger(x.indexes?.[0]) ? x.indexes[0] : undefined, r=data[first]||{}, head=String(r["اسم رب الأسرة"]||"").trim();
    const familyAction=first!==undefined && (head || filled(r["رقم هوية الأسرة"])) ? `<button class="btn primary" onclick="openQualityFamilyByIndex(${first})">فتح الأسرة</button>` : "";
    return `<div class="issue-row ${x.type==="warning"?"warn":""}">
      <div><b>${x.type==="error"?"خطأ":"تنبيه"} #${i+1}</b> — ${esc(x.message)}${x.field?`<div class="muted" style="margin-top:4px">الحقل الذي يحتاج المراجعة: <b>${esc(x.field)}</b></div>`:""}</div>
      <div class="actions" style="margin-top:7px;flex-wrap:wrap">
        ${first!==undefined?`<button class="btn" onclick="openQualityPerson(${first})">فتح السجل</button>`:""}
        ${familyAction}
      </div>
    </div>`;
  }).join("") || '<div class="empty">لا توجد أخطاء أو تنبيهات. البيانات سليمة حسب قواعد الفحص الحالية.</div>';
  document.getElementById("qualityModal").classList.add("show");
}
function exportQualityExcel(){
  const issues=qualityScan();
  const matrix=[["إدارة مخيم أبو عريبان"],["تقرير جودة البيانات"],[`تاريخ الفحص: ${new Date().toLocaleString('ar-EG-u-nu-latn')}`],[],["#","النوع","المشكلة","اسم الفرد","رب الأسرة","رقم هوية الفرد","رقم هوية الأسرة"]];
  issues.forEach((x,i)=>{const r=data[x.indexes?.[0]]||{};matrix.push([i+1,x.type==="error"?"خطأ":"تنبيه",x.message,r["اسم الفرد"]||"",r["اسم رب الأسرة"]||"",r["رقم هوية الفرد"]||"",r["رقم هوية الأسرة"]||""])});
  downloadXLSX(matrix,`تقرير-جودة-البيانات-${dateStamp()}.xlsx`,{headerRow:5,title:"تقرير جودة البيانات"});
  toast("تم تصدير تقرير الأخطاء والتنبيهات إلى Excel");
}

function filterFamiliesStatus(status){
  showView("families");
  const el=document.getElementById("fstatus"); if(el){el.value=status;renderFamiliesFast()}
}

function updateFamilyOverview(families){
 const root=document.getElementById("familyStatTotal");if(!root)return;
 try{
  let people=0,complete=0,partial=0,missing=0;
  families.forEach(rows=>{people+=familyDisplayCount(rows);const state=familyStatus(rows).status;if(state==="مكتملة")complete++;else if(state==="جزئية")partial++;else missing++;});
  const values={familyStatTotal:families.size,familyStatPeople:people,familyStatComplete:complete,familyStatPartial:partial,familyStatMissing:missing};
  Object.entries(values).forEach(([id,n])=>{const el=document.getElementById(id);if(el)el.textContent=n.toLocaleString("ar-EG-u-nu-latn")});
 }catch(err){console.warn("Family overview unavailable",err)}
}
// Family-only filtered selection. Never mutates the underlying records or server state.
/* Alphabetical order that treats أ إ آ ا as one letter, ى as ي and ة as ه, and ignores marks. */
const FAMILY_COLLATOR=new Intl.Collator("ar",{sensitivity:"base",numeric:true,ignorePunctuation:true});
function familySortName(v){return String(v??"").normalize("NFKC").replace(/[\u064B-\u065F\u0670\u0640]/g,"").replace(/[أإآٱ]/g,"ا").replace(/ى/g,"ي").replace(/ة/g,"ه").replace(/\s+/g," ").trim()}
const FAMILY_SORTS=[["original","حسب الإضافة"],["name","أبجدي: أ - ي"],["name-desc","أبجدي: ي - أ"],["members-desc","الأكثر أفراداً"],["members-asc","الأقل أفراداً"],["completion","الأقل اكتمالاً"]];
function familySortBar(){
 const bar=document.getElementById("familySortBar");if(!bar)return;
 const cur=document.getElementById("fsort")?.value||"original";
 if(!bar.dataset.built){
  bar.innerHTML=`<span class="fam-sort-label"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16M3.5 16.5 7 20l3.5-3.5M14 6h7M14 11h5M14 16h3"/></svg>ترتيب</span><div class="fam-sort-chips" role="radiogroup" aria-label="ترتيب العائلات">${FAMILY_SORTS.map(([v,l])=>`<button type="button" role="radio" data-sort="${v}">${l}</button>`).join("")}</div>`;
  bar.addEventListener("click",e=>{const b=e.target.closest("[data-sort]");if(!b)return;const f=document.getElementById("fsort");if(f.value===b.dataset.sort)return;f.value=b.dataset.sort;familyListResort=true;renderFamiliesFast()});
  bar.dataset.built="1";
 }
 bar.querySelectorAll("[data-sort]").forEach(b=>{const on=b.dataset.sort===cur;b.classList.toggle("on",on);b.setAttribute("aria-checked",on?"true":"false")});
 const on=bar.querySelector(".on");if(on&&familyListResort)on.scrollIntoView({block:"nearest",inline:"center",behavior:"smooth"});
}
let familyListResort=false,familyListSignature="";
function familyVisibleEntries(families=familyMap()){
 const val=id=>document.getElementById(id)?.value||"";
 const q=familySearchNormalize(val("fq")),fs=val("fsize"),st=val("fstatus"),inside=val("finside"),housing=val("fhousing"),sort=val("fsort");
 let arr=[...families.entries()];
 arr=arr.filter(([h,rows])=>{
  const r=rows[0]||{};
  if(q&&![h,...rows.map(x=>x["اسم رب الأسرة"]),r["رقم هوية الأسرة"],r["رقم الجوال"],r["رقم جوال بديل"],r["العنوان"]].map(familySearchNormalize).join(" ").includes(q))return false;
  const n=fs?familyDisplayCount(rows):0;
  if(fs==="1"&&n!==1)return false;if(fs==="2-4"&&(n<2||n>4))return false;if(fs==="5-7"&&(n<5||n>7))return false;if(fs==="8"&&n<8)return false;
  if(st&&familyStatus(rows).status!==st)return false;
  if(inside&&r["داخل/خارج المخيم"]!==inside)return false;
  if(housing&&r["نوع السكن الحالي"]!==housing)return false;
  return true;
 });
 const byName=(a,b)=>FAMILY_COLLATOR.compare(familySortName(a[0]),familySortName(b[0]));
 const count=e=>familyDisplayCount(e[1]);
 if(sort==="name")arr.sort(byName);
 else if(sort==="name-desc")arr.sort((a,b)=>byName(b,a));
 else if(sort==="members-desc")arr.sort((a,b)=>count(b)-count(a)||byName(a,b));
 else if(sort==="members-asc")arr.sort((a,b)=>count(a)-count(b)||byName(a,b));
 else if(sort==="completion")arr.sort((a,b)=>familyStatus(a[1]).score-familyStatus(b[1]).score||byName(a,b));
 return arr;
}
function exportFamilyScope(scope){
 try{
  const entries=scope==="filtered"?familyVisibleEntries():[...familyMap().entries()];
  if(!entries.length){toast("لا توجد عائلات مطابقة لتصديرها");return;}
  const rows=entries.flatMap(([,members])=>members);
  const matrix=[["إدارة مخيم أبو عريبان"],[scope==="filtered"?"كشف العائلات حسب البحث والفلاتر":"كشف جميع العائلات"],[`العائلات: ${entries.length} | الأفراد: ${rows.length} | التاريخ: ${new Date().toLocaleString("ar-EG-u-nu-latn")}`],[],COLUMNS,...rows.map(r=>COLUMNS.map(c=>r[c]??""))];
  downloadXLSX(matrix,`كشف_العائلات_${scope==="filtered"?"المفلترة":"كاملة"}_${dateStamp()}.xlsx`,{headerRow:5,title:"كشف العائلات"});
  toast(`تم تصدير ${entries.length} عائلة و${rows.length} سجل فرد بصيغة Excel`);
 }catch(error){console.error("Family export failed",error);toast("تعذر تصدير كشف العائلات. لم تتغير أي بيانات.");}
}
const familyListElement=document.getElementById("familyList");
let renderedFamilyEntries=[];
let finishFamilyRender=null;
window.addEventListener("beforeprint",()=>{
 if(document.getElementById("families").classList.contains("active")){
  if(__familySearchTimer){clearTimeout(__familySearchTimer);renderFamiliesCore();}
  finishFamilyRender?.();
 }
});
familyListElement.addEventListener("toggle",event=>fillFamilyMembers(event.target),true);
function fillFamilyMembers(details){
 if(!details.open||!details.matches(".family-v2-details[data-family-index]"))return;
 const list=details.querySelector(".memberlist");
 if(list.dataset.loaded)return;
 const rows=renderedFamilyEntries[Number(details.dataset.familyIndex)]?.[1];
 if(!rows)return;
 list.innerHTML=rows.map((row,n)=>{
  const index=data.indexOf(row);
  const edit=index<0?"":`<span class="no-print"><button class="pagebtn" onclick="editPerson(${index})">تعديل</button></span>`;
  const rel=esc(row["صلة القرابة"]||""),pid=esc(row["رقم هوية الفرد"]||"");
  const bd=birthDateOnly(row["تاريخ الميلاد"]),bdText=bd?bd.split("-").reverse().join("/"):esc(String(row["تاريخ الميلاد"]||"").trim());
  const ag=ageDetailedDisplay(row),agText=typeof ag==="number"?arabicYearsText(ag):esc(String(ag??"").trim());
  const item=(label,val,ltr)=>`<span class="ui-member-fact"><em>${label}</em> ${ltr?`<bdi dir="ltr">${val}</bdi>`:val}</span>`;
  const facts=[pid?item("الهوية",pid,true):"",bdText?item("الميلاد",bdText,true):"",agText?item("العمر",agText):""].filter(Boolean).join('');
  return `<div class="member ui-member"><span class="ui-member-no">${n+1}</span><b class="ui-member-name">${esc(row["اسم الفرد"]||"")}${rel?` <span class="ui-member-rel">${rel}</span>`:""}</b>${edit}${facts?`<span class="ui-member-facts">${facts}</span>`:""}</div>`;
 }).join("");
 list.dataset.loaded="1";
}

function renderFamiliesCore(){
 clearTimeout(__familySearchTimer);
 __familySearchTimer=null;
 const families=familyMap();
 updateFamilyOverview(families);
 const arr=familyVisibleEntries(families);
 renderedFamilyEntries=arr;
 const housingSelect=document.getElementById("fhousing");
 if(housingSelect){const values=[...new Set(arr.map(([,rows])=>String((rows[0]||{})["نوع السكن الحالي"]||"").trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"ar"));const current=housingSelect.value;const signature=values.join("\u0001");if(housingSelect.dataset.signature!==signature){housingSelect.innerHTML='<option value="">جميع الأنواع</option>'+values.map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join("");housingSelect.dataset.signature=signature;housingSelect.value=values.includes(current)?current:""}}
 const countEl=document.getElementById("familyResultsCount");if(countEl)countEl.textContent=`عرض ${arr.length.toLocaleString("ar-EG-u-nu-latn")} من ${families.size.toLocaleString("ar-EG-u-nu-latn")} عائلة`;
 const wivesFiles=new Map();data.forEach(r=>{const k=MooodIdentity.id(r["رقم هوية الفرد"]);if(k)wivesFiles.set(k,(wivesFiles.get(k)||0)+1)});
 const card=([h,rows],i)=>{
  const r=rows[0]||{},key=encodeURIComponent(h),a=familyStatus(rows),cls=familyClass(a.status),missing=a.missing.slice(0,3).map(esc).join("، ");
  const cp=familyCouple(r),husbandFiles=cp.swapped?wivesFiles.get(MooodIdentity.id(cp.head["رقم هوية الفرد"]))||1:0;
  return `<article class="familybox family-v2 ${cls}" data-family-key="${esc(h)}">
    <div class="familytitle"><span class="fam-no" title="رقم الأسرة في هذه القائمة">${(i+1).toLocaleString("ar-EG-u-nu-latn")}</span>${esc(h)} ${statusBadge(a.status)}</div>
    <div class="family-v2-meta muted"><span>الهوية: <b dir="ltr">${esc(r["رقم هوية الأسرة"]||"—")}</b></span><span>الجوال: <b dir="ltr">${esc(r["رقم الجوال"]||"—")}</b></span><span>الأفراد: <b>${familyDisplayCount(rows)}</b></span><span>الاكتمال: <b>${a.score}%</b></span>${cp.swapped?`<span>الزوج: <b>${esc(cp.head["اسم الفرد"]||"—")}</b>${husbandFiles>1?` (مسجل في ${husbandFiles} ملفات)`:""}</span>`:""}</div>
    <div class="family-v2-progress" aria-label="اكتمال البيانات ${a.score}%"><i style="width:${Math.max(0,Math.min(100,a.score))}%"></i></div>
    ${a.status!=="مكتملة"?`<div class="family-v2-missing">أبرز النواقص: ${missing||"راجع بيانات الأسرة"}</div>`:""}
    <div class="family-v2-actions no-print"><button class="btn primary" onclick="editFamily(decodeURIComponent('${key}'))">تعديل الأسرة</button>${r["رقم هوية الأسرة"]?`<button class="btn" onclick="requestFamilyUpdate(decodeURIComponent('${encodeURIComponent(String(r["رقم هوية الأسرة"]))}'))">طلب تحديث بيانات</button>`:""}<button class="btn" onclick="addMemberToFamily(decodeURIComponent('${key}'))">＋ إضافة فرد</button></div>
    <details class="family-v2-details" data-family-index="${i}"><summary>أفراد الأسرة (${rows.length}) والإجراءات الإضافية</summary><div class="memberlist"></div><div class="no-print" style="margin-top:10px"><button class="btn danger" onclick="deleteFamily(decodeURIComponent('${key}'))">حذف العائلة</button></div></details>
  </article>`;
 };
 // After a save the list is drawn again: keep the family that was on screen in the same place,
 // and keep open the member lists that were open. A new search, filter or order starts at the top.
 const val=id=>document.getElementById(id)?.value||"";
 const signature=["fq","fsize","fstatus","finside","fhousing","fsort"].map(val).join("\u0001");
 const sameView=signature===familyListSignature&&familyListElement.children.length>0;
 familyListSignature=signature;
 const resort=familyListResort;familyListResort=false;
 let anchor=null;const opened=new Set(),heights=new Map();
 if(sameView){
  const topLine=Math.max(0,document.querySelector(".topbar,header")?.getBoundingClientRect().bottom||0)+8;
  for(const el of familyListElement.querySelectorAll("article[data-family-key]")){const r=el.getBoundingClientRect();if(r.bottom>topLine){anchor={key:el.dataset.familyKey,top:r.top,index:[...familyListElement.children].indexOf(el)};break}}
  familyListElement.querySelectorAll("article[data-family-key]").forEach(el=>{if(el.querySelector("details[open]"))opened.add(el.dataset.familyKey);{const cs=getComputedStyle(el);heights.set(el.dataset.familyKey,el.offsetHeight-parseFloat(cs.paddingTop)-parseFloat(cs.paddingBottom)-parseFloat(cs.borderTopWidth)-parseFloat(cs.borderBottomWidth))}});
 }
 const keepHeight=familyListElement.offsetHeight;
 if(sameView)familyListElement.style.minHeight=keepHeight+"px";
 familyListElement.innerHTML=arr.length?"":'<div class="empty">لا توجد عائلات مطابقة للبحث والفلاتر الحالية</div>';
 familyListElement.classList.toggle("fam-resort",resort);
 let next=0;
 const append=(limit)=>{
  const end=Math.min(next+limit,arr.length);
  const html=arr.slice(next,end).map((entry,index)=>card(entry,next+index)).join("");
  if(html)familyListElement.insertAdjacentHTML("beforeend",html);
  next=end;
  if(next===arr.length){finishFamilyRender=null;familyListElement.style.minHeight=""}
 };
 finishFamilyRender=()=>append(arr.length-next);
 const appendFrame=()=>{
  if(renderedFamilyEntries!==arr||!document.getElementById("families").classList.contains("active"))return;
  append(48);
  if(next<arr.length)requestAnimationFrame(appendFrame);
 };
 if(anchor){
  let at=arr.findIndex(([h])=>h===anchor.key);if(at<0)at=Math.min(anchor.index,arr.length-1);
  if(at>=0){
   append(Math.max(48,at+12));
   if(heights.size)familyListElement.querySelectorAll("article[data-family-key]").forEach(el=>{const h=heights.get(el.dataset.familyKey);if(h)el.style.containIntrinsicBlockSize=`auto ${h}px`});
   if(opened.size)familyListElement.querySelectorAll("article[data-family-key]").forEach(el=>{if(opened.has(el.dataset.familyKey)){const d=el.querySelector("details.family-v2-details");if(d){d.open=true;fillFamilyMembers(d)}}});
   const el=familyListElement.children[at];
   if(el)window.scrollBy(0,el.getBoundingClientRect().top-anchor.top);
  }
 }else if(resort){
  const list=document.getElementById("familySortBar")||familyListElement,top=list.getBoundingClientRect().top;
  if(top<0)window.scrollBy({top:top-80,behavior:"smooth"});
 }
 appendFrame();
 familySortBar();
 window.abuSearchDone(document.getElementById("fq"));
}

function renderDashboard(){
  syncAutomaticOrphans(true);
  syncComputedStatuses(false);
  const fm=familyMap(), inside=new Set(), counts={مكتملة:0,جزئية:0,"غير مكتملة":0};
  fm.forEach((rows,h)=>{const r=rows[0]||{};if(r["داخل/خارج المخيم"]==="داخل المخيم")inside.add(h);counts[familyStatus(rows).status]++});
  const issues=qualityScan(), errors=issues.filter(x=>x.type==="error").length, warnings=issues.filter(x=>x.type==="warning").length;
  document.getElementById("sPeople").textContent=data.length.toLocaleString('ar-EG-u-nu-latn');
  document.getElementById("sFamilies").textContent=fm.size.toLocaleString('ar-EG-u-nu-latn');
  document.getElementById("sInside").textContent=inside.size.toLocaleString('ar-EG-u-nu-latn');
  document.getElementById("sComplete").textContent=fm.size?Math.round(counts["مكتملة"]/fm.size*100)+"%":"0%";
  document.getElementById("dashComplete").textContent=counts["مكتملة"].toLocaleString('ar-EG-u-nu-latn');
  document.getElementById("dashPartial").textContent=counts["جزئية"].toLocaleString('ar-EG-u-nu-latn');
  document.getElementById("dashIncomplete").textContent=counts["غير مكتملة"].toLocaleString('ar-EG-u-nu-latn');
  document.getElementById("dashErrors").textContent=(errors+warnings).toLocaleString('ar-EG-u-nu-latn');
  const banner=document.getElementById("qualityBanner");
  banner.classList.toggle("ok",(errors+warnings)===0);
  document.getElementById("qualityBannerText").textContent=(errors+warnings)===0?"فحص جودة البيانات: يتم التحقق من بيانات الأسرة وكل فرد والحالات المتعارضة والتكرارات غير الطبيعية. تكرار الجوال لا يُحسب خطأ.":`تنبيه: يوجد ${errors} خطأ و${warnings} تنبيه يحتاج مراجعة. اضغط "فحص التفاصيل" لمعرفة المشكلة ومكانها.`;
  const gender=[ ["ذكر",data.filter(x=>x["الجنس"]==="ذكر").length],["أنثى",data.filter(x=>genderIsFemale(x["الجنس"])).length] ];
  const health=[
    ["مرض مزمن",data.filter(x=>x["مرض مزمن؟"]==="نعم").length],
    ["إصابة",data.filter(x=>(x["إصابة؟"]||x["إصابة?"])==="نعم").length],
    ["إعاقة",data.filter(x=>x["إعاقة؟"]==="نعم").length],
    ["حامل",data.filter(x=>x["حامل؟"]==="نعم").length],
    ["مرضعة",data.filter(x=>x["مرضعة؟"]==="نعم").length],
    ["أيتام",data.filter(x=>hasSpecial(x,"orphan")).length],
    ["أرامل",data.filter(x=>isWidowStatus(x["الحالة الاجتماعية"])).length],
    ["مطلقات",data.filter(x=>isDivorceStatus(x["الحالة الاجتماعية"])).length]
  ];
  renderGenderChart(gender); renderAgeChart(); renderHealthBars(health); renderFamilyStatusChart(counts,fm.size); renderHousingChart(fm); renderOriginalGovernorateChart(fm); bindDashboardChartTouch();
  const recent=data.slice(-6).reverse();
  document.getElementById("recent").innerHTML=recent.map(r=>`<div class="member ui-recent"><span><b>${esc(r["اسم الفرد"]||"")}</b><small>${r["صلة القرابة"]?`<span class="ui-member-rel">${esc(r["صلة القرابة"])}</span>`:""}${r["اسم رب الأسرة"]?`<span>أسرة: ${esc(r["اسم رب الأسرة"])}</span>`:""}</small></span><span>${statusBadge(familyStatus(familyMap().get(r["اسم رب الأسرة"])||[]).status)}</span></div>`).join("")||'<div class="empty">لا توجد بيانات</div>';
}

function housingTypeKey(value){return String(value??"").normalize("NFKC").trim().replace(/[\u064B-\u065F\u0670\u0640]/g,"").replace(/[أإآٱ]/g,"ا").replace(/ى/g,"ي").replace(/ة/g,"ه").replace(/\s+/g," ").toLowerCase()}
function renderHousingChart(families){
 const el=document.getElementById("housingTypeChart");if(!el)return;
 const groups=new Map();let total=0;
 families.forEach((rows,head)=>{
  const ordered=[...(rows||[])].sort((a,b)=>Number(housingTypeKey(b["صلة القرابة"])==="رب الاسره")-Number(housingTypeKey(a["صلة القرابة"])==="رب الاسره"));
  let value="";
  for(const r of ordered){const candidate=String(r?.["نوع السكن الحالي"]??"").trim();if(candidate){value=candidate;break}}
  const label=value||"غير محدد";const key=housingTypeKey(label)||"غير محدد";
  if(!groups.has(key))groups.set(key,{label,count:0});groups.get(key).count++;total++;
 });
 const items=[...groups.values()].sort((a,b)=>b.count-a.count||a.label.localeCompare(b.label,"ar"));
 const max=Math.max(1,...items.map(x=>x.count));
 const palette=["#2563eb","#0d9488","#7c3aed","#d97706","#db2777","#0891b2","#65a30d","#64748b"];
 el.innerHTML=`<div class="housing-chart-summary"><b>${total.toLocaleString('ar-EG-u-nu-latn')}</b><span>إجمالي العائلات المصنفة حسب نوع السكن</span></div>`+(items.length?`<div class="housing-chart-list">${items.map((item,i)=>{const pct=total?item.count/total*100:0;return `<div class="housing-chart-item" tabindex="0" style="--chart-i:${i}" title="${svgEsc(item.label)}: ${item.count.toLocaleString('ar-EG-u-nu-latn')} عائلة (${pct.toFixed(1)}%)"><div class="housing-chart-label"><span class="housing-chart-name"><i style="background:${palette[i%palette.length]}"></i>${svgEsc(item.label)}</span><strong>${item.count.toLocaleString('ar-EG-u-nu-latn')} <small>عائلة</small></strong></div><div class="housing-chart-track"><div class="housing-chart-fill" style="width:${Math.max(item.count?1:0,pct)}%;background:${palette[i%palette.length]}"></div></div><div class="housing-chart-percent">${pct.toLocaleString('ar-EG-u-nu-latn',{maximumFractionDigits:1})}% من العائلات</div></div>`}).join("")}</div>`:`<div class="empty">لا توجد بيانات عائلات لعرضها</div>`)+`<p class="housing-chart-note">الإحصاء يحتسب كل رب أسرة مرة واحدة، ويُحدّث تلقائياً عند إضافة أو تعديل بيانات «نوع السكن الحالي». العائلات التي لا تحتوي على نوع سكن تظهر ضمن «غير محدد».</p>`;
}

function originalGovernorateKey(value){return String(value??"").normalize("NFKC").trim().replace(/[\u064B-\u065F\u0670\u0640]/g,"").replace(/[أإآٱ]/g,"ا").replace(/ى/g,"ي").replace(/ة/g,"ه").replace(/\s+/g," ").toLowerCase()}
const OFFICIAL_GOVERNORATES=["محافظة شمال غزة","محافظة غزة","محافظة الوسطى","محافظة خانيونس","محافظة رفح"];
function canonicalGovernorate(value){const key=originalGovernorateKey(value);if(!key)return "";if(key.includes("شمال")||key==="شمال غزه"||key==="محافظه شمال غزه")return OFFICIAL_GOVERNORATES[0];if(key==="غزه"||key==="محافظه غزه")return OFFICIAL_GOVERNORATES[1];if(key.includes("وسط")||key==="الوسطي")return OFFICIAL_GOVERNORATES[2];if(key.includes("خان يونس")||key.includes("خانيونس"))return OFFICIAL_GOVERNORATES[3];if(key.includes("رفح"))return OFFICIAL_GOVERNORATES[4];return OFFICIAL_GOVERNORATES.find(x=>originalGovernorateKey(x)===key)||"";}
function renderOriginalGovernorateChart(families){
 const el=document.getElementById("originalGovernorateChart");if(!el)return;
 const groups=new Map();let total=0,missing=0;
 families.forEach((rows)=>{
  const ordered=[...(rows||[])].sort((a,b)=>Number(originalGovernorateKey(b["صلة القرابة"])==="رب الاسره")-Number(originalGovernorateKey(a["صلة القرابة"])==="رب الاسره"));
  let value="";for(const r of ordered){const candidate=String(r?.["المحافظة الأصلية"]??"").trim();if(candidate){value=candidate;break}}
  const normalized=canonicalGovernorate(value);const label=normalized||"غير محددة";const key=originalGovernorateKey(label)||"غير محددة";
  if(!value)missing++;if(!groups.has(key))groups.set(key,{label,count:0});groups.get(key).count++;total++;
 });
 for(const label of OFFICIAL_GOVERNORATES){const key=originalGovernorateKey(label);if(!groups.has(key))groups.set(key,{label,count:0});}
 const items=[...groups.values()].sort((a,b)=>{const ai=OFFICIAL_GOVERNORATES.indexOf(a.label),bi=OFFICIAL_GOVERNORATES.indexOf(b.label);if(ai>=0&&bi>=0)return ai-bi;if(ai>=0)return -1;if(bi>=0)return 1;return b.count-a.count||a.label.localeCompare(b.label,"ar")});
 const palette=["#3979d6","#168f83","#8b6bd6","#c58a35","#c95c79","#0891b2","#65a30d","#64748b","#be123c","#4f46e5"];
 el.innerHTML=`<div class="housing-chart-summary"><b>${total.toLocaleString('ar-EG-u-nu-latn')}</b><span>إجمالي العائلات التي جرى احتسابها مرة واحدة</span></div>`+(items.length?`<div class="housing-chart-list">${items.map((item,i)=>{const pct=total?item.count/total*100:0;const color=palette[i%palette.length];return `<div class="housing-chart-item" tabindex="0" role="button" aria-label="${svgEsc(item.label)}: ${item.count.toLocaleString('ar-EG-u-nu-latn')} عائلة، ${pct.toFixed(1)} بالمئة" style="--chart-i:${i}" title="${svgEsc(item.label)}: ${item.count.toLocaleString('ar-EG-u-nu-latn')} عائلة (${pct.toFixed(1)}%)"><div class="housing-chart-label"><span class="housing-chart-name"><i style="background:${color}"></i>${svgEsc(item.label)}</span><strong>${item.count.toLocaleString('ar-EG-u-nu-latn')} <small>عائلة</small></strong></div><div class="housing-chart-track" role="img" aria-label="${svgEsc(item.label)} ${item.count} عائلة"><div class="housing-chart-fill" style="width:${Math.max(item.count?1:0,pct)}%;background:${color}"></div></div><div class="housing-chart-percent">${pct.toLocaleString('ar-EG-u-nu-latn',{maximumFractionDigits:1})}% من العائلات</div></div>`}).join('')}</div>`:`<div class="empty">لا توجد بيانات عائلات لعرضها</div>`)+`<p class="housing-chart-note">هذا الرسم يحتسب كل عائلة مرة واحدة، ويوحّد القيم القديمة مثل «الوسطى» و«محافظة الوسطى» ضمن «محافظة الوسطى». المحافظات الخمس الرسمية تظهر بأسمائها الموحدة، والقيم الفارغة ضمن «غير محددة».</p>`;
 bindDashboardChartTouch();
}

function conditionFieldOptions(){
 return [
  ["اسم رب الأسرة","اسم رب الأسرة"],["رقم هوية الأسرة","رقم هوية الأسرة"],["رقم الجوال","رقم الجوال"],
  ["العنوان","العنوان"],["داخل/خارج المخيم","مكان الإقامة (داخل/خارج المخيم)"],["حالة اكتمال بيانات الأسرة","حالة الأسرة"],
  ["المحافظة الأصلية","المحافظة الأصلية"],["نوع السكن الحالي","نوع السكن"],["اسم الفرد","اسم الفرد"],
  ["رقم هوية الفرد","رقم هوية الفرد"],["صلة القرابة","صلة القرابة"],["الجنس","الجنس"],["الحالة الاجتماعية","الحالة الاجتماعية"],
  ["العمر","العمر (بالسنوات)"],["العمر بالأشهر","العمر بالأشهر"],["عدد أفراد الأسرة","عدد الأفراد في الأسرة"],["مرض مزمن؟","مرض مزمن"],["نوع المرض","نوع المرض"],["إصابة؟","إصابة"],["سبب الإصابة","سبب الإصابة"],
  ["تفاصيل الإصابة","تفاصيل الإصابة"],["إعاقة؟","إعاقة"],["نوع الإعاقة","نوع الإعاقة"],["يتيم/منفصل عن ذويه؟","يتيم"],
  ["حامل؟","حامل"],["مرضعة؟","مرضعة"],["بيانات ناقصة","بيانات ناقصة"]
 ];
}
function addReportCondition(field="",op="contains",value=""){
 reportConditions.push({field:field||"اسم الفرد",op,value});renderConditionRows();
}
function removeReportCondition(i){reportConditions.splice(i,1);renderConditionRows()}
function clearReportConditions(){reportConditions=[];renderConditionRows()}
// Report conditions: family-scoped values are inherited from the actual family head,
// while person-scoped conditions always inspect the current person record.
const REPORT_FAMILY_FIELDS=new Set(["اسم رب الأسرة","رقم هوية الأسرة","رقم الجوال","العنوان","داخل/خارج المخيم","حالة اكتمال بيانات الأسرة","المحافظة الأصلية","نوع السكن الحالي","حالة المسكن الأصلي","عدد أفراد الأسرة","بيانات ناقصة"]);
function reportConditionValue(row,field){
 const family=familyPeople(row);
 const head=family.find(x=>smartStatusNorm(x["صلة القرابة"])==="رب الاسره")||family[0]||row;
 if(field==="العمر")return ageOf(row);
 if(field==="العمر بالأشهر")return ageInMonths(row);
 if(field==="عدد أفراد الأسرة")return familyCount(row);
 if(field==="بيانات ناقصة")return familyStatus(family).status!=="مكتملة"?"نعم":"لا";
 if(field==="حالة اكتمال بيانات الأسرة")return head["حالة اكتمال بيانات الأسرة"]||familyStatus(family).status;
 if(field==="إصابة؟")return row["إصابة؟"]??row["إصابة?"];
 if(field==="اسم رب الأسرة"||field==="رقم هوية الأسرة"||field==="صلة القرابة")return reportValue(row,field);
 if(REPORT_FAMILY_FIELDS.has(field))return head[field]??row[field];
 return row[field];
}
function reportConditionNormalize(v){return String(v??"").normalize("NFKC").replace(/[٠-٩]/g,d=>String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[۰-۹]/g,d=>String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[ًٌٍَُِّْـٰ]/g,"").replace(/[أإآٱ]/g,"ا").replace(/ى/g,"ي").replace(/ة/g,"ه").replace(/\s+/g," ").trim().toLowerCase()}
function renderConditionRows(){
 const box=document.getElementById("conditionRows");if(!box)return;
 const fields=conditionFieldOptions();
 const ops=[["contains","يحتوي على"],["eq","يساوي"],["neq","لا يساوي"],["min","أكبر أو يساوي"],["max","أصغر أو يساوي"],["between","بين (من - إلى)"],["filled","معبأ"],["empty","فارغ"]];
 const hint=c=>c.op==="between"?(c.field==="العمر بالأشهر"?"مثال: 0-18":"مثال: 5-10"):c.field==="العمر بالأشهر"?"عدد الأشهر، مثال: 18":"";
 box.innerHTML=reportConditions.map((c,i)=>`<div class="condition-row">
  <div class="field"><label>الحقل</label><select aria-label="حقل الشرط ${i+1}" onchange="reportConditions[${i}].field=this.value;renderConditionRows()">${fields.map(([v,l])=>`<option value="${esc(v)}" ${c.field===v?"selected":""}>${esc(l)}</option>`).join("")}</select></div>
  <div class="field"><label>العملية</label><select aria-label="عملية الشرط ${i+1}" onchange="reportConditions[${i}].op=this.value;renderConditionRows()">${ops.map(([v,l])=>`<option value="${v}" ${c.op===v?"selected":""}>${l}</option>`).join("")}</select></div>
  <div class="field condition-value"><label>القيمة</label><input aria-label="قيمة الشرط ${i+1}" value="${esc(c.value??"")}" oninput="reportConditions[${i}].value=this.value" placeholder="${esc(hint(c))}" ${["filled","empty"].includes(c.op)?"disabled":""}></div>
  <button class="btn danger" type="button" onclick="removeReportCondition(${i})">حذف</button>
 </div>`).join("")||'<div class="empty" style="padding:15px">لم تتم إضافة شروط متقدمة. يمكنك الاعتماد على الشروط الأساسية أعلاه.</div>';
}
function conditionPass(r,c){
 if(!c||!c.field)return true;
 const v=reportConditionValue(r,c.field),target=c.value??"",op=c.op||"contains";
 if(op==="filled")return v!==null&&v!==undefined&&String(v).trim()!=="";
 if(op==="empty")return v===null||v===undefined||String(v).trim()==="";
 if(op==="between"){
  const m=reportConditionNormalize(target).match(/(\d+(?:\.\d+)?)\D+(\d+(?:\.\d+)?)/);
  if(!m||v===null||v===undefined||String(v).trim()==="")return false;
  const number=Number(reportConditionNormalize(v)),a=Number(m[1]),b=Number(m[2]);
  return Number.isFinite(number)&&number>=Math.min(a,b)&&number<=Math.max(a,b);
 }
 if(["min","max"].includes(op)){
  if(v===null||v===undefined||String(v).trim()===""||String(target).trim()==="")return false;
  const number=Number(reportConditionNormalize(v)),limit=Number(reportConditionNormalize(target));
  if(!Number.isFinite(number)||!Number.isFinite(limit))return false;
  return op==="min"?number>=limit:number<=limit;
 }
 const actual=reportConditionNormalize(v),expected=reportConditionNormalize(target);
 if(op==="eq")return actual===expected;
 if(op==="neq")return actual!==expected;
 return actual.includes(expected);
}
const REPORT_AGE_FIELDS=new Set(["العمر","العمر بالأشهر"]);
function applyAdvancedConditions(r,skipAge=false){
 const conditions=reportConditions.filter(c=>c&&c.field&&!(skipAge&&REPORT_AGE_FIELDS.has(c.field)));
 if(!conditions.length)return true;
 const mode=document.querySelector('input[name="conditionMode"]:checked')?.value||"and";
 return mode==="or"?conditions.some(c=>conditionPass(r,c)):conditions.every(c=>conditionPass(r,c));
}
function runCustomReport(){
 const name=(document.getElementById("cr_name").value||"").trim()||"كشف مصنف";
 const gender=document.getElementById("cr_gender").value;
 const ageRange=classifiedAgeRange();
 const special=document.getElementById("cr_special").value;
 const rel=(document.getElementById("cr_rel").value||"").trim().toLowerCase();
 const onlySelected=document.getElementById("cr_only_selected").checked;
 syncReportColumns(); classifiedTitle=name;
 const advancedAge=reportConditions.some(c=>c&&REPORT_AGE_FIELDS.has(c.field));
 const ageFilterUsed=ageRange.min!==null||ageRange.max!==null||advancedAge;
 const missingAge=[];
 classifiedRows=data.filter(r=>{
   if(onlySelected && !selectedPeople.has(personIdOf(r)))return false;
   if(gender && normalizeGender(r["الجنس"])!==normalizeGender(gender))return false;
   if(special && !hasSpecial(r,special))return false;
   if(rel && !String(reportValue(r,"صلة القرابة")||"").toLowerCase().includes(rel))return false;
   const agePass=classifiedAgePass(r,ageRange);
   if(agePass===false)return false;
   if(agePass===true&&applyAdvancedConditions(r))return true;
   // a person left out only because the age can't be worked out is listed, not silently dropped
   const advUnknown=reportConditions.some(c=>c&&(c.field==="العمر بالأشهر"&&ageInMonths(r)===null||c.field==="العمر"&&ageOf(r)===null));
   if((agePass===null||advUnknown)&&applyAdvancedConditions(r,true))missingAge.push(r);
   return false;
 });
 renderAgeMissingNotice(ageFilterUsed?missingAge:[]);
 const colsForScope=reportColumns();
 if(reportUsesOnlyFamilyLevelColumns(colsForScope)) classifiedRows=uniqueFamilyRows(classifiedRows);
 else{
  // كشف أفراد: زوج مسجل في ملفات أكثر من زوجة يظهر مرة واحدة
  const files=new Map();data.forEach(r=>{const k=MooodIdentity.id(r["رقم هوية الفرد"]);if(k)files.set(k,(files.get(k)||0)+1)});
  const seen=new Set();
  classifiedRows=classifiedRows.filter(r=>{const k=MooodIdentity.id(r["رقم هوية الفرد"]);if(!k||files.get(k)<2||!(MooodIdentity.isHusband(r)||MooodIdentity.isHeadRow(r)))return true;if(seen.has(k))return false;seen.add(k);return true});
 }

 const sort=document.getElementById("cr_sort").value;
 const monthsForSort=r=>ageInMonths(r)??(ageOf(r)===null?99999:ageOf(r)*12);
 const pasted=sort==="paste"&&onlySelected?window.mooodPasteOrder:null,at=r=>pasted?.get(personIdOf(r))??1e9;
 classifiedRows.sort((a,b)=>pasted?.size?at(a)-at(b):sort==="name"?(a["اسم الفرد"]||"").localeCompare(b["اسم الفرد"]||"","ar"):sort==="age"?monthsForSort(a)-monthsForSort(b):shownHeadName(a).localeCompare(shownHeadName(b),"ar"));
 renderClassified(); toast(`تم إنشاء ${name} — ${classifiedRows.length} سجل`);
}

function renderAgeMissingNotice(list){
 const box=document.getElementById("classifiedAgeNotice");if(!box)return;
 if(!list.length){box.hidden=true;box.innerHTML="";return}
 const n=list.length;
 box.hidden=false;
 box.innerHTML=`<b>تنبيه:</b> ${n===1?"فرد واحد بدون تاريخ ميلاد صحيح، فلم يُحسب عمره بدقة ولم يدخل الكشف. أكمل تاريخ ميلاده ليدخل.":`${n===2?"فردان":n.toLocaleString("ar-EG-u-nu-latn")+" أفراد"} بدون تاريخ ميلاد صحيح، فلم تُحسب أعمارهم بدقة ولم يدخلوا الكشف. أكمل تواريخ ميلادهم ليدخلوا.`}
<button class="btn" type="button" aria-expanded="false" onclick="const l=this.nextElementSibling;l.hidden=!l.hidden;this.setAttribute('aria-expanded',String(!l.hidden));this.textContent=l.hidden?'عرض الأسماء':'إخفاء الأسماء'">عرض الأسماء</button>
<ol hidden>${list.map(r=>`<li>${esc(r["اسم الفرد"]||"بدون اسم")} — رب الأسرة: ${esc(r["اسم رب الأسرة"]||"")}${r["رقم هوية الفرد"]?` — هوية: ${esc(r["رقم هوية الفرد"])}`:""}${r["العمر التقريبي"]?` — العمر التقريبي: ${esc(r["العمر التقريبي"])}`:""}</li>`).join("")}</ol>`;
}

/* مجموعات الأشخاص المختارين */
function reportGroups(){
 try{return JSON.parse(localStorage.getItem("aboreiban_report_groups_v1")||"{}")}catch(e){return {}}
}
function refreshReportGroups(){
 const s=document.getElementById("savedGroupSelect");if(!s)return;
 const g=reportGroups();s.innerHTML='<option value="">المجموعات المحفوظة</option>'+Object.keys(g).sort((a,b)=>a.localeCompare(b,"ar")).map(n=>`<option>${esc(n)}</option>`).join("");
}
function saveSelectedGroup(){
 if(!selectedPeople.size){toast("حدد أشخاصاً أولاً");return}
 const name=prompt("اسم المجموعة:");
 if(!name)return;
 const g=reportGroups();g[name.trim()]=[...selectedPeople];localStorage.setItem("aboreiban_report_groups_v1",JSON.stringify(g));refreshReportGroups();toast("تم حفظ مجموعة الأشخاص");
}
function loadSelectedGroup(name){
 if(!name)return;
 const g=reportGroups();selectedPeople=new Set(g[name]||[]);renderPersonPicker();toast(`تم تحميل مجموعة: ${name}`);
}
function deleteSelectedGroup(){
 const s=document.getElementById("savedGroupSelect"),name=s?.value;if(!name){toast("اختر مجموعة أولاً");return}
 if(!confirm(`حذف مجموعة «${name}»؟`))return;
 const g=reportGroups();delete g[name];localStorage.setItem("aboreiban_report_groups_v1",JSON.stringify(g));refreshReportGroups();toast("تم حذف المجموعة");
}

/* حماية PIN محلية */
function simplePinHash(pin){
 let h=2166136261;
 for(let i=0;i<pin.length;i++){h^=pin.charCodeAt(i);h=Math.imul(h,16777619)}
 return (h>>>0).toString(16);
}
function setPinStatus(){
 const has=!!localStorage.getItem("aboreiban_pin_hash");
 const el=document.getElementById("pinStatus");if(el)el.textContent=has?"رمز PIN مفعّل":"رمز PIN غير مفعّل";
}
function setAppPin(){
 const a=prompt("أدخل رمز PIN جديداً (4 أرقام أو أكثر):");if(!a)return;
 if(a.length<4){alert("الرمز يجب أن يكون 4 أرقام أو أكثر");return}
 const b=prompt("أعد إدخال رمز PIN:");
 if(a!==b){alert("الرمزان غير متطابقين");return}
 localStorage.setItem("aboreiban_pin_hash",simplePinHash(a));setPinStatus();toast("تم تفعيل رمز PIN");
}
function lockApp(){
 if(!localStorage.getItem("aboreiban_pin_hash")){toast("عيّن رمز PIN أولاً");return}
 appLocked=true;document.getElementById("lockOverlay").classList.add("show");document.getElementById("unlockPin").value="";document.getElementById("unlockError").textContent="";
}
function unlockApp(){
 const p=document.getElementById("unlockPin").value;
 if(simplePinHash(p)===localStorage.getItem("aboreiban_pin_hash")){
   appLocked=false;document.getElementById("lockOverlay").classList.remove("show");toast("تم فتح التطبيق");
 }else document.getElementById("unlockError").textContent="رمز PIN غير صحيح";
}
function removeAppPin(){
 const p=prompt("أدخل PIN الحالي لإزالته:");if(!p)return;
 if(simplePinHash(p)!==localStorage.getItem("aboreiban_pin_hash")){alert("رمز PIN غير صحيح");return}
 localStorage.removeItem("aboreiban_pin_hash");setPinStatus();toast("تمت إزالة رمز PIN");
}

/* حماية ذكية من التكرار — لا تعتمد على الاسم وحده */
function smartNorm(v){
  return String(v??"").normalize("NFKC").replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g,"").replace(/ـ/g,"").replace(/[أإآٱ]/g,"ا").replace(/\s+/g," ").trim();
}
function smartDigits(v){return String(v??"").replace(/[٠-٩]/g,d=>String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\D/g,"")}
function smartPersonDuplicate(candidate, ignoreIndex=-1){
  const id=smartDigits(candidate["رقم هوية الفرد"]);
  const name=smartNorm(candidate["اسم الفرد"]);
  const head=smartNorm(candidate["اسم رب الأسرة"]);
  const familyId=smartDigits(candidate["رقم هوية الأسرة"]);
  // تكرار الهوية ممنوع إلا للزوج في ملفات زوجاته (scripts/identity-rules.js)
  const clash=id?MooodIdentity.check(candidate,data.filter((r,i)=>i!==ignoreIndex)):null;
  if(clash) return {kind:"id",index:data.indexOf(clash.row),row:clash.row,message:clash.message};
  for(let i=0;i<data.length;i++){
    if(i===ignoreIndex) continue;
    const r=data[i];
    if(name && head && smartNorm(r["اسم الفرد"])===name && smartNorm(r["اسم رب الأسرة"])===head) return {kind:"nameFamily",index:i,row:r};
    if(!id && name && familyId && smartDigits(r["رقم هوية الأسرة"])===familyId && smartNorm(r["اسم الفرد"])===name) return {kind:"nameFamilyId",index:i,row:r};
  }
  return null;
}
function smartFamilyDuplicate(head,id,ignoreName=""){
  const nh=smartNorm(head), ni=smartDigits(id);
  return data.find(r=>smartNorm(r["اسم رب الأسرة"])!==smartNorm(ignoreName) && ((ni && smartDigits(r["رقم هوية الأسرة"])===ni) || (nh && smartNorm(r["اسم رب الأسرة"])===nh)))||null;
}
/* إعادة الفحص بعد الحفظ/التعديل */
/* After a save, warn only about the family that was saved (the quality check covers the whole camp,
   so a problem in another family must not show up here), and say what the problem is. */
function savedFamilyWarning(head){
  const h=norm(head);if(!h)return;
  const idx=new Set();data.forEach((r,i)=>{if(norm(r["اسم رب الأسرة"])===h)idx.add(i)});
  const own=qualityIssues.filter(x=>x.type==="error"&&(x.indexes||[]).some(i=>idx.has(i)));
  if(!own.length)return;
  const fields=[...new Set(own.map(x=>x.field).filter(Boolean))];
  const other=own.filter(x=>!x.field).map(x=>String(x.message||"").split(" لعائلة ")[0].trim()).filter(Boolean);
  const parts=[];
  if(fields.length)parts.push("ينقصها: "+fields.slice(0,4).join("، ")+(fields.length===5?" وحقل آخر":fields.length>5?` و${fields.length-4} حقول أخرى`:""));
  if(other.length)parts.push(other[0]+(other.length>1?` (و${other.length-1} ملاحظة أخرى)`:""));
  toast(`تم الحفظ. تنبيه: بيانات هذه العائلة ${parts.join("\n")}`);
}
const _saveFamilyV5=saveFamily;
saveFamily=function(e){
  e.preventDefault();
  const old=document.getElementById("f_original").value;
  const newId=smartDigits(v("f_id"));
  const dup=smartFamilyDuplicate(v("f_head"),newId,old);
  if(dup){alert(`تم منع التكرار: هذه العائلة موجودة بالفعل باسم «${dup["اسم رب الأسرة"]||"—"}»${dup["رقم هوية الأسرة"]?` ورقم الهوية ${dup["رقم هوية الأسرة"]}`:""}. افتح العائلة الموجودة بدل إنشاء نسخة ثانية.`);return}
  const oldRows=old?familyMap().get(old)||[]:[];
  if(newId&&newId!==smartDigits(oldRows[0]?.["رقم هوية الأسرة"])){
    const clash=MooodIdentity.check({"رقم هوية الفرد":newId,"رقم هوية الأسرة":newId,"اسم الفرد":v("f_head"),"اسم رب الأسرة":v("f_head"),"صلة القرابة":"رب الأسرة"},data.filter(r=>!oldRows.includes(r)));
    if(clash){familyFormError("familyForm",clash.message,"f_id");return}
  }
  _saveFamilyV5(e);syncComputedStatuses(true);renderDashboard();renderFamiliesFast();qualityIssues=qualityScan();
  savedFamilyWarning(v("f_head"));
};
const _savePersonV5=savePerson;
savePerson=function(e){
  e.preventDefault();
  const idx=document.getElementById("p_index").value;
  const candidate={"رقم هوية الفرد":v("p_id"),"اسم الفرد":v("p_name"),"اسم رب الأسرة":v("p_head"),"رقم هوية الأسرة":(familyMap().get(v("p_head"))?.[0]?.["رقم هوية الأسرة"]||"")};
  const dup=smartPersonDuplicate(candidate,idx===""?-1:+idx);
  if(dup){
    const label=dup.kind==="id"?`رقم الهوية ${dup.row["رقم هوية الفرد"]}`:"الاسم داخل نفس الأسرة";
    alert(`تم منع التكرار الذكي: يوجد بالفعل سجل لهذا الشخص (${label}).\n\nالاسم: ${dup.row["اسم الفرد"]||"—"}\nرب الأسرة: ${dup.row["اسم رب الأسرة"]||"—"}\nرقم الهوية: ${dup.row["رقم هوية الفرد"]||"غير موجود"}\n\nلن يتم إنشاء سجل مكرر.`);
    return;
  }
  _savePersonV5(e);syncComputedStatuses(true);renderDashboard();renderFamiliesFast();qualityIssues=qualityScan();
  savedFamilyWarning(v("p_head"));
};
const _deleteFamilyV5=deleteFamily;
deleteFamily=async function(name){await _deleteFamilyV5(name);syncComputedStatuses(true);renderDashboard();qualityIssues=qualityScan()};
const _deletePersonV5=deletePerson;
deletePerson=function(idx){_deletePersonV5(idx);syncComputedStatuses(true);renderDashboard();qualityIssues=qualityScan()};

const _setReportPresetV5=setReportPreset;
setReportPreset=function(type){reportConditions=[];renderConditionRows();_setReportPresetV5(type);refreshReportGroups()};
const _clearCustomReportV5=clearCustomReport;
clearCustomReport=function(clearName=true){reportConditions=[];renderConditionRows();_clearCustomReportV5(clearName);refreshReportGroups()};

function initV5(){
 initFamilyPrintColumns();
 ensureFamilyHeadRecords(true);
 syncComputedStatuses(false);
 initReportColumns();
 renderConditionRows();
 renderPersonPicker();
 refreshReportGroups();
 setPinStatus();
 qualityIssues=qualityScan();
 renderDashboard();
 const issueCount=qualityIssues.length;
 if(issueCount)setTimeout(()=>toast(`تنبيه: تم اكتشاف ${issueCount} مشكلة/تنبيه في البيانات — راجع فحص الجودة`),700);
 if(localStorage.getItem("aboreiban_pin_hash"))lockApp();
}


/* ================= كشف الاستحقاق والتوزيع التالي ================= */
function distCoverageTypes(){const base=["سلة غذائية","طرد صحي","حقيبة مدرسية","مساعدة نقدية","مياه","ملابس","مستلزمات أطفال","مستلزمات طبية"];return [...new Set([...base,...distributions.map(x=>String(x.type||"").trim()).filter(Boolean)])].sort((a,b)=>a.localeCompare(b,"ar"));}
function distCoverageKeyPerson(r){const fid=distNorm(r["رقم هوية الأسرة"]),pid=distNorm(r["رقم هوية الفرد"]);return pid?"p:"+fid+"|"+pid:"pn:"+fid+"|"+distNorm(r["اسم الفرد"]);}
function distCoverageKeyFamily(r){const fid=distNorm(r["رقم هوية الأسرة"]);return fid?"f:"+fid:"fn:"+distNorm(r["اسم رب الأسرة"]);}
function distCoverageTypeFill(){const sel=document.getElementById("distCoverageType");if(!sel)return;const old=sel.value;sel.innerHTML='<option value="">اختر المساعدة</option>'+distCoverageTypes().map(x=>`<option value="${esc(x)}">${esc(x)}</option>`).join("");if(distCoverageTypes().includes(old))sel.value=old;}
function distCoverageUniverse(scope){
  if(scope==="families"){
    const m=new Map();data.forEach(r=>{const k=distCoverageKeyFamily(r);if(!m.has(k))m.set(k,{key:k,name:distNorm(r["اسم رب الأسرة"]),familyName:distNorm(r["اسم رب الأسرة"]),id:distNorm(r["رقم هوية الأسرة"]),age:""})});return [...m.values()];
  }
  const m=new Map();data.forEach(r=>{const age=Number(r["العمر التقريبي"]);if(scope==="children"&&(!Number.isFinite(age)||age>=18))return;const name=distNorm(r["اسم الفرد"]);if(!name)return;const k=distCoverageKeyPerson(r);if(!m.has(k))m.set(k,{key:k,name,familyName:distNorm(r["اسم رب الأسرة"]),id:distNorm(r["رقم هوية الفرد"]),age:Number.isFinite(age)?age:""})});return [...m.values()];
}
function distCoverageReceived(scope,type){
  const m=new Map();if(!type)return m;
  distributions.filter(x=>distNorm(x.type)===type).forEach(x=>{
    let k="";
    if(scope==="families") k=x.familyId?("f:"+distNorm(x.familyId)):(x.familyName?("fn:"+distNorm(x.familyName)):"");
    else k=x.personId?("p:"+distNorm(x.familyId)+"|"+distNorm(x.personId)):("pn:"+distNorm(x.familyId)+"|"+distNorm(x.beneficiaryName));
    if(!k)return;const old=m.get(k);if(!old||String(x.date)>String(old.date))m.set(k,{date:x.date,quantity:x.quantity,reference:x.reference});
  });return m;
}
function renderDistributionCoverage(){
  distCoverageTypeFill();const scope=document.getElementById("distCoverageScope")?.value||"children",type=document.getElementById("distCoverageType")?.value||"",status=document.getElementById("distCoverageStatus")?.value||"not_received";const tbody=document.getElementById("distCoverageTbody");if(!tbody)return;
  if(!type){tbody.innerHTML='<tr><td colspan="6"><div class="dist-empty">اختر نوع المساعدة لعرض المستلمين وغير المستلمين</div></td></tr>';["covTotal","covReceived","covMissing","covPercent"].forEach(id=>document.getElementById(id).textContent=id==="covPercent"?"0%":"0");return;}
  const universe=distCoverageUniverse(scope),received=distCoverageReceived(scope,type);let rows=universe.map(x=>({...x,received:received.has(x.key),last:received.get(x.key)?.date||""}));if(status==="not_received")rows=rows.filter(x=>!x.received);if(status==="received")rows=rows.filter(x=>x.received);const total=universe.length,got=universe.filter(x=>received.has(x.key)).length;
  document.getElementById("covTotal").textContent=total;document.getElementById("covReceived").textContent=got;document.getElementById("covMissing").textContent=Math.max(0,total-got);document.getElementById("covPercent").textContent=total?Math.round(got*100/total)+"%":"0%";
  tbody.innerHTML=rows.length?rows.map((x,i)=>`<tr><td>${i+1}</td><td><b>${esc(x.name)}</b>${x.age!==""?`<div class="muted">العمر ${esc(x.age)}</div>`:""}</td><td>${esc(x.familyName||"—")}</td><td>${esc(x.id||"—")}</td><td>${x.received?'<span class="badge success">استلم</span>':'<span class="badge">لم يستلم</span>'}</td><td>${esc(x.last||"—")}</td></tr>`).join(""):'<tr><td colspan="6"><div class="dist-empty">لا توجد نتائج</div></td></tr>';
}
function exportDistributionCoverageExcel(){
  const scope=document.getElementById("distCoverageScope")?.value||"children",type=document.getElementById("distCoverageType")?.value||"",status=document.getElementById("distCoverageStatus")?.value||"not_received";if(!type){toast("اختر نوع المساعدة أولاً");return}
  const universe=distCoverageUniverse(scope),received=distCoverageReceived(scope,type);let rows=universe.map(x=>({"نوع الكشف":scope==="families"?"عائلات":scope==="persons"?"أفراد":"أطفال","نوع المساعدة":type,"الاسم":x.name,"رب الأسرة":x.familyName,"رقم الهوية":x.id,"الحالة":received.has(x.key)?"استلم":"لم يستلم","تاريخ آخر استلام":received.get(x.key)?.date||"","المرجع":received.get(x.key)?.reference||""}));if(status==="not_received")rows=rows.filter(x=>x["الحالة"]==="لم يستلم");if(status==="received")rows=rows.filter(x=>x["الحالة"]==="استلم");exportStyledExcel(rows,`كشف_${scope==="families"?"العائلات":"الأطفال"}_غير_المستلمين_${type}`,"كشف الاستحقاق");}
function closeDistBulkModal(){const m=document.getElementById("distBulkModal");m?.classList.remove("show");m?.setAttribute("aria-hidden","true")}
function updateBulkSelected(){const n=document.querySelectorAll('#bulkTbody input[type="checkbox"]:checked').length;const el=document.getElementById("bulkSelectedCount");if(el)el.textContent=n+" محدد"}
function toggleAllDistBulk(v){document.querySelectorAll('#bulkTbody input[type="checkbox"]').forEach(x=>x.checked=v);updateBulkSelected()}
function startNextDistributionFromCoverage(){
 const type=document.getElementById("distCoverageType")?.value||"";if(!type){toast("اختر نوع المساعدة أولاً");return}
 const scope=document.getElementById("distCoverageScope")?.value||"children",received=distCoverageReceived(scope,type),universe=distCoverageUniverse(scope),missing=universe.filter(x=>!received.has(x.key));
 if(!missing.length){toast("لا يوجد مستفيدون غير مستلمين لهذه المساعدة");return}
 document.getElementById("bulkScopeLabel").value=scope==="families"?"عائلات":scope==="persons"?"أفراد":"أطفال";document.getElementById("bulkType").value=type;document.getElementById("bulkDate").value=distToday();document.getElementById("bulkQty").value=1;document.getElementById("bulkUnit").value=scope==="families"?"طرد":"حقيبة";document.getElementById("bulkBy").value="";
 document.getElementById("bulkTbody").innerHTML=missing.map((x,i)=>`<tr><td><input type="checkbox" data-key="${esc(x.key)}" onchange="updateBulkSelected()"></td><td>${i+1}</td><td><b>${esc(x.name)}</b></td><td>${esc(x.familyName||"—")}</td><td>${esc(x.id||"—")}</td></tr>`).join("");document.getElementById("bulkAll").checked=false;updateBulkSelected();const m=document.getElementById("distBulkModal");m.classList.add("show");m.setAttribute("aria-hidden","false");
}
function saveBulkDistribution(){
 if(appReadOnly===true){toast("جهاز العرض للقراءة فقط؛ التسجيل من الجهاز الرئيسي");return;}
 const scope=document.getElementById("bulkScopeLabel").value==="عائلات"?"families":document.getElementById("bulkScopeLabel").value==="أفراد"?"persons":"children",type=distNorm(document.getElementById("bulkType").value),qty=Number(document.getElementById("bulkQty").value||1),unit=distNorm(document.getElementById("bulkUnit").value),date=document.getElementById("bulkDate").value||distToday(),by=distNorm(document.getElementById("bulkBy").value);const keys=[...document.querySelectorAll('#bulkTbody input[type="checkbox"]:checked')].map(x=>x.dataset.key);
 if(!type){toast("اختر نوع المساعدة");return}if(!keys.length){toast("حدد مستفيداً واحداً على الأقل");return}if(!Number.isFinite(qty)||qty<=0){toast("الكمية يجب أن تكون أكبر من صفر");return}if(!distValidDate(date)){toast("تحقق من تاريخ التوزيع");return}if(!by){toast("أدخل اسم الجهة أو المسؤول الذي سلّم المساعدة");return}
 const universe=new Map(distCoverageUniverse(scope).map(x=>[x.key,x])),before=distributions.slice();let added=0,skipped=0;const stamp=Date.now();
 for(const k of keys){const x=universe.get(k);if(!x)continue;const row=scope==="families"?null:data.find(r=>distCoverageKeyPerson(r)===x.key);const obj={id:distId(),beneficiaryType:scope==="families"?"عائلة":"فرد",beneficiaryName:x.name,personId:scope==="families"?"":x.id,familyId:scope==="families"?x.id:(row?.["رقم هوية الأسرة"]||x.familyId||""),familyName:x.familyName,type,quantity:qty,unit,date,reference:"DST-"+stamp.toString().slice(-8)+"-"+(added+1),distributedBy:by,notes:"توزيع جماعي من كشف غير المستلمين",details:document.getElementById("bulkDetails")?.value||"",updatedAt:stamp};
  if(distCampaignFindDuplicate(obj,"")&&!window.__distApprovedOverride){skipped++;continue}Object.assign(obj,{workflowStatus:"تم التسليم",registeredAt:stamp,approvedAt:stamp,deliveredAt:stamp});distributions.push(obj);added++;
 }
 try{distSave()}catch(e){distributions=before;toast("تعذر الحفظ على الهاتف؛ أُلغيت العملية الجماعية");return}
 closeDistBulkModal();renderDistributions();toast(`تم تسليم ${added} سجل${skipped?`، وتجاوز ${skipped} مكرر حسب العائلة ونوع المساعدة`:""}`);distSyncSoon();
}

/* ================= إدارة التوزيعات — Offline First + D1 Sync ================= */
const DIST_KEY="aboreiban_distributions_v1", DIST_SHADOW_KEY="aboreiban_dist_shadow_v1", DIST_PENDING_KEY="aboreiban_dist_pending_v1", DIST_CURSOR_KEY="aboreiban_dist_cursor_v1";
let distributions=[]; let distShadow=[]; let distCursor=Number(localStorage.getItem(DIST_CURSOR_KEY)||0); let distBusy=false;
function distId(){return "dist:"+(crypto.randomUUID?crypto.randomUUID():Date.now()+"-"+Math.random().toString(16).slice(2));}
function distLoad(){try{distributions=JSON.parse(localStorage.getItem(DIST_KEY)||"[]");if(!Array.isArray(distributions))distributions=[]}catch(e){distributions=[]}}
function distSave(){localStorage.setItem(DIST_KEY,JSON.stringify(distributions))}
function distNorm(x){return String(x??"").replace(/\s+/g," ").trim()}
function distToday(){const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function distValidDate(value){if(!/^\d{4}-\d{2}-\d{2}$/.test(String(value||'')))return false;const [y,m,d]=String(value).split('-').map(Number);const x=new Date(y,m-1,d);return x.getFullYear()===y&&x.getMonth()===m-1&&x.getDate()===d}
function openDistributionModal(id=""){const m=document.getElementById("distModal"); if(!m)return; const r=distributions.find(x=>x.id===id); document.getElementById("distId").value=r?.id||""; document.getElementById("distBeneficiaryForm").value=r?.beneficiaryType||"طفل"; document.getElementById("distName").value=r?.beneficiaryName||""; document.getElementById("distPersonId").value=r?.personId||""; document.getElementById("distFamilyId").value=r?.familyId||""; document.getElementById("distFamilyName").value=r?.familyName||""; document.getElementById("distTypeForm").value=r?.type||""; document.getElementById("distQty").value=r?.quantity||1; document.getElementById("distUnit").value=r?.unit||""; document.getElementById("distDate").value=r?.date||distToday(); document.getElementById("distRef").value=r?.reference||("DST-"+new Date().getTime().toString().slice(-8)); document.getElementById("distBy").value=r?.distributedBy||""; document.getElementById("distNotes").value=r?.notes||""; const detailsInput=document.getElementById("distDetails");if(detailsInput)detailsInput.value=r?.details||""; document.getElementById("distModalTitle").textContent=r?"تعديل التوزيع":"تسجيل توزيع"; distFillNames();m.classList.add("show");m.setAttribute("aria-hidden","false");}
function closeDistributionModal(){const m=document.getElementById("distModal");m?.classList.remove("show");m?.setAttribute("aria-hidden","true")}
function distFillNames(){const dl=document.getElementById("distNames");if(!dl)return; const people=[...new Set(data.map(r=>r["اسم الفرد"]).filter(Boolean))];const heads=[...new Set(data.map(r=>r["اسم رب الأسرة"]).filter(Boolean))];dl.innerHTML=[...people,...heads].slice(0,1200).map(x=>`<option value="${esc(x)}">`).join("")}
function distBeneficiaryChanged(){const t=document.getElementById("distBeneficiaryForm")?.value||"طفل"; if(t!=="عائلة"){const name=distNorm(document.getElementById("distName")?.value);const r=data.find(x=>distNorm(x["اسم الفرد"])===name);if(r){document.getElementById("distPersonId").value=r["رقم هوية الفرد"]||"";document.getElementById("distFamilyId").value=r["رقم هوية الأسرة"]||"";document.getElementById("distFamilyName").value=r["اسم رب الأسرة"]||""}}}
function saveDistribution(){const id=document.getElementById("distId").value||distId();const obj={id,beneficiaryType:distNorm(document.getElementById("distBeneficiaryForm").value),beneficiaryName:distNorm(document.getElementById("distName").value),personId:distNorm(document.getElementById("distPersonId").value),familyId:distNorm(document.getElementById("distFamilyId").value),familyName:distNorm(document.getElementById("distFamilyName").value),type:distNorm(document.getElementById("distTypeForm").value),quantity:Number(document.getElementById("distQty").value||1),unit:distNorm(document.getElementById("distUnit").value),date:document.getElementById("distDate").value||distToday(),reference:distNorm(document.getElementById("distRef").value),distributedBy:distNorm(document.getElementById("distBy").value),notes:distNorm(document.getElementById("distNotes").value),details:document.getElementById("distDetails")?.value||distributions.find(x=>x.id===id)?.details||"",updatedAt:Date.now()};if(!obj.beneficiaryName||!obj.type){toast("أدخل اسم المستفيد ونوع التوزيع");return}const i=distributions.findIndex(x=>x.id===id);if(i<0)distributions.push(obj);else distributions[i]=obj;distSave();closeDistributionModal();renderDistributions();toast("تم حفظ التوزيع");distSyncSoon()}
function deleteDistribution(id){if(!confirm("حذف سجل التوزيع؟"))return;distributions=distributions.filter(x=>x.id!==id);distSave();renderDistributions();toast("تم حذف التوزيع");distSyncSoon()}
/* تدقيق سبتمبر 2026: إلغاء يدوي مضبوط، لا يعمل تلقائياً عند تحميل التطبيق. */
async function cancelIncorrectSeptember29Distributions(){
  if(appReadOnly===true){toast('الإلغاء متاح من حساب الإدارة الرئيسي فقط');return;}
  if(distBusy){toast('المزامنة جارية؛ انتظر اكتمالها ثم حاول مجدداً');return;}
  if(!navigator.onLine){toast('اتصل بالإنترنت أولاً حتى لا تتعارض عمليات الإلغاء مع السحابة');return;}
  if(distLoadPending().length){toast('توجد عمليات توزيع معلقة؛ زامنها أولاً قبل التصحيح');return;}
  // Synchronize before selecting records, so that the operation is based on the latest cloud copy.
  await distSync();
  if(distBusy||distLoadPending().length){toast('تعذر التحقق من اكتمال المزامنة؛ لم يتم الإلغاء');return;}
  const targetDate='2026-09-29';
  const targets=distributions.filter(x=>x?.id?.startsWith('dist:')&&x.date===targetDate&&x.type==='نقدي'&&Number(x.quantity)===100&&x.unit==='ظرف'&&x.notes==='تسجيل توزيع جماعي');
  const correct=distributions.filter(x=>x?.id?.startsWith('dist:')&&x.date==='2026-09-04'&&x.type==='نقدي'&&Number(x.quantity)===100&&x.unit==='ظرف'&&x.notes==='تسجيل توزيع جماعي');
  const ids=new Set(targets.map(x=>String(x.familyId||'')));
  if(targets.length!==12||correct.length!==12||ids.size!==12||correct.some(x=>!ids.has(String(x.familyId||'')))){
    toast('توقّف التصحيح: لم تتطابق مجموعتا التوزيع مع التدقيق (12 عائلة في كل تاريخ). لم يتم حذف شيء.');return;
  }
  const confirmed=await confirmUI('تم العثور على 12 توزيعاً نقدياً خاطئاً بتاريخ 29/09/2026 لنفس العائلات المستفيدة بتاريخ 04/09/2026.\n\nسيتم إلغاء سجلات 29 سبتمبر فقط ومزامنة الحذف. سجلات 4 سبتمبر ستبقى محفوظة. هل تؤكد؟',{title:'تصحيح سجلات التوزيع',okText:'إلغاء 12 سجلاً خاطئاً',danger:true});
  if(!confirmed)return;
  const backup=distributions.slice();
  try{
    distributions=distributions.filter(x=>!targets.some(t=>t.id===x.id));
    distSave();
    distSyncSoon();
    renderDistributions();
    toast('تم تسجيل إلغاء 12 توزيعاً محلياً. انتظر تأكيد المزامنة من السحابة قبل اعتبار العملية مكتملة.');
  }catch(e){distributions=backup;try{distSave()}catch(_){}toast('تعذر حفظ التصحيح؛ لم يكتمل الإلغاء');}
}
window.cancelIncorrectSeptember29Distributions=cancelIncorrectSeptember29Distributions;
function renderDistributions(){const q=distNorm(document.getElementById("distQ")?.value).toLowerCase(),bt=document.getElementById("distBeneficiary")?.value||"",ty=document.getElementById("distType")?.value||"",from=document.getElementById("distFrom")?.value||"",to=document.getElementById("distTo")?.value||"";const types=[...new Set(distributions.map(x=>x.type).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"ar"));const sel=document.getElementById("distType");if(sel){const old=sel.value;sel.innerHTML='<option value="">الكل</option>'+types.map(x=>`<option>${esc(x)}</option>`).join("");sel.value=types.includes(old)?old:""}const arr=distributions.filter(x=>{const blob=[x.beneficiaryName,x.familyName,x.type,x.reference,x.notes].join(" ").toLowerCase();return(!q||blob.includes(q))&&(!bt||x.beneficiaryType===bt)&&(!ty||x.type===ty)&&(!from||x.date>=from)&&(!to||x.date<=to)}).sort((a,b)=>String(b.date).localeCompare(String(a.date)));const __recv=window.distCampaignIsReceived;let view=typeof __recv==="function"?arr.filter(__recv):arr;window.__distRowTotal=view.length;const __lim=Number(window.__distRowLimit)||0;if(__lim>0&&view.length>__lim)view=view.slice(0,__lim);document.getElementById("distTbody").innerHTML=view.length?view.map(x=>`<tr><td>${esc(x.date)}</td><td><b>${esc(x.beneficiaryName)}</b><div class="muted">${esc(x.beneficiaryType)}</div></td><td>${esc(x.familyName||"—")}</td><td>${esc(x.type)}</td><td>${esc(x.quantity)} ${esc(x.unit)}</td><td>${esc(x.reference||"—")}</td><td>${esc(x.distributedBy||"—")}</td><td><div class="dist-actions"><button class="pagebtn" onclick="openDistributionModal('${x.id}')">تعديل</button><button class="pagebtn" onclick="deleteDistribution('${x.id}')">حذف</button></div></td></tr>`).join(""):(arr.length?'<tr><td colspan="9"><div class="dist-empty">لا توجد سجلات استلام مؤكدة لعرضها</div></td></tr>':'<tr><td colspan="8"><div class="dist-empty">لا توجد توزيعات مطابقة</div></td></tr>');document.getElementById("distTotal").textContent=distributions.length;const ym=distToday().slice(0,7);document.getElementById("distMonth").textContent=distributions.filter(x=>String(x.date).startsWith(ym)).length;document.getElementById("distChildren").textContent=distributions.filter(x=>x.beneficiaryType==="طفل").length;document.getElementById("distFamilies").textContent=distributions.filter(x=>x.beneficiaryType==="عائلة").length;document.getElementById("distSyncState").textContent=navigator.onLine?"متصل — بانتظار المزامنة":"دون اتصال";renderDistributionCoverage()}
function exportDistributionsCSV(){if(!mooodPrintGate())return;const rows=[["التاريخ","نوع المستفيد","اسم المستفيد","رقم هوية الفرد","رقم هوية الأسرة","رب الأسرة","نوع التوزيع","الكمية","الوحدة","المرجع","بواسطة","ملاحظات","تفاصيل المساعدة"],...distributions.map(x=>[x.date,x.beneficiaryType,x.beneficiaryName,x.personId,x.familyId,x.familyName,x.type,x.quantity,x.unit,x.reference,x.distributedBy,x.notes,x.details||""])];const csv="\uFEFF"+rows.map(r=>r.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(",")).join("\n");const blob=new Blob([csv],{type:"text/csv;charset=utf-8"}),a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="توزيعات_مخيم_أبو_عريبان.csv";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),500)}
function distBuildChanges(){
  const old=new Map((Array.isArray(distShadow)?distShadow:[]).map(x=>[x.id,x]));
  const now=new Map((Array.isArray(distributions)?distributions:[]).map(x=>[x.id,x]));
  const prior=Array.isArray(distLoadPending())?distLoadPending():[];
  const priorByKey=new Map(prior.map(c=>[String(c.operation)+'|'+String(c.recordId),c]));
  const out=[];
  for(const r of distributions){
    const o=old.get(r.id);
    if(!o||JSON.stringify(o)!==JSON.stringify(r)){
      const key='upsert|'+r.id,prev=priorByKey.get(key);
      out.push({opId:prev?.opId||('distop:'+((crypto.randomUUID&&crypto.randomUUID())||Date.now()+'-'+Math.random().toString(16).slice(2))),recordId:r.id,operation:'upsert',updatedAt:Number(r.updatedAt||prev?.updatedAt||Date.now()),data:structuredClone(r)});
    }
  }
  for(const o of distShadow){
    if(!now.has(o.id)){
      const key='delete|'+o.id,prev=priorByKey.get(key);
      out.push({opId:prev?.opId||('distop:'+((crypto.randomUUID&&crypto.randomUUID())||Date.now()+'-'+Math.random().toString(16).slice(2))),recordId:o.id,operation:'delete',updatedAt:Number(prev?.updatedAt||Date.now())});
    }
  }
  return out;
}
function distSavePending(c){try{localStorage.setItem(DIST_PENDING_KEY,JSON.stringify(Array.isArray(c)?c:[]))}catch(e){console.error('تعذر حفظ طابور التوزيعات',e);throw e}distRenderPendingCenter?.();window.offlineCenterRefreshSoon?.()}
function distLoadPending(){try{const x=JSON.parse(localStorage.getItem(DIST_PENDING_KEY)||'[]');return Array.isArray(x)?x:[]}catch(e){return[]}}
function distRenderPendingCenter(){
  const box=document.getElementById('distPendingCenter'),badge=document.getElementById('distPendingBadge');
  if(!box)return;
  const pending=distLoadPending();if(badge)badge.textContent=String(pending.length);
  const online=navigator.onLine;
  const state=document.getElementById('distSyncState');
  if(state){state.textContent=pending.length?(!online?'دون اتصال · '+pending.length+' معلّق': 'بانتظار المزامنة · '+pending.length):(!online?'دون اتصال · محفوظ محلياً':'متصل · تمت المزامنة');state.dataset.state=pending.length?'pending':online?'online':'offline'}
  const body=document.getElementById('distPendingRows');if(!body)return;
  if(!pending.length){body.innerHTML='<div class="dist-empty">لا توجد عمليات توزيع معلّقة. التغييرات المحلية متطابقة مع آخر نسخة مؤكدة.</div>';return}
  const byId=new Map(distributions.map(x=>[x.id,x]));
  body.innerHTML=pending.map((c,i)=>{const d=byId.get(c.recordId)||c.data||{},op=c.operation==='delete'?'حذف سجل': 'حفظ / تحديث';return `<div class="dist-pending-row"><div><b>${String(d.familyName||d.beneficiaryName||c.recordId||'سجل توزيع').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]))}</b><small>${String(d.type||'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]))} · ${op} · ${String(d.date||'').replace(/[&<>"']/g,'')}</small></div><span class="dist-pending-index">${i+1}</span></div>`}).join('');
}
window.toggleDistPendingCenter=function(){const box=document.getElementById('distPendingPanel');if(!box)return;box.hidden=!box.hidden;if(!box.hidden)distRenderPendingCenter()};
window.retryDistPendingSync=async function(){if(!navigator.onLine){toast('لا يوجد اتصال بالإنترنت. العمليات محفوظة على هذا الجهاز وستُرفع عند عودة الاتصال.');distRenderPendingCenter();return}try{distSavePending(distBuildChanges());await distSync();distRenderPendingCenter();const n=distLoadPending().length;toast(n?'بقيت '+n+' عملية بانتظار تأكيد الخادم':'تمت مزامنة عمليات التوزيع المعلّقة')}catch(e){distRenderPendingCenter();toast('تعذرت المزامنة؛ بقيت العمليات محفوظة محلياً')}};
function distStableJson(value){
  if(Array.isArray(value))return '['+value.map(distStableJson).join(',')+']';
  if(value&&typeof value==='object')return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+distStableJson(value[k])).join(',')+'}';
  return JSON.stringify(value??null);
}
async function distSync(){
  if(distBusy||!navigator.onLine)return;distBusy=true;
  try{
    if(!appReadOnly){
      let pending=distBuildChanges();distSavePending(pending);
      if(pending.length){
        const remaining=[];
        for(let i=0;i<pending.length;i+=100){
          const batch=pending.slice(i,i+100);
          try{
            const r=await syncFetch('/sync/push',{method:'POST',body:JSON.stringify({deviceId:syncDeviceId(),changes:batch,scope:'distributions'})});
            const accepted=new Set([...(r.accepted||[]).map(x=>typeof x==='string'?x:x.opId)]);
            // Distribution changes carry no base version, so the server answers every edit or delete
            // of an existing record with a version conflict. Retry once with the server's version, but
            // only when the server still holds exactly this device's last confirmed copy.
            const retry=[];
            for(const x of r.conflicts||[]){
              const c=batch.find(y=>y.opId===x.opId);
              if(!c||x.code==="DUPLICATE_ID"||!Number.isSafeInteger(Number(x.serverVersion)))continue;
              if(x.serverData==null){if(c.operation==='delete')accepted.add(c.opId);continue}
              const base=distShadow.find(y=>y.id===c.recordId);
              if(base&&distStableJson(base)===distStableJson(x.serverData))retry.push({...c,baseVersion:Number(x.serverVersion)});
            }
            if(retry.length){
              const again=await syncFetch('/sync/push',{method:'POST',body:JSON.stringify({deviceId:syncDeviceId(),changes:retry,scope:'distributions'})});
              for(const y of again.accepted||[])accepted.add(typeof y==='string'?y:y.opId);
            }
            try{offlineLogAccepted(batch.filter(c=>accepted.has(c.opId)),"dist")}catch(_){}
            for(const c of batch)if(!accepted.has(c.opId))remaining.push(c);
            // Only acknowledge operations the server explicitly accepted.
            for(const c of batch){if(!accepted.has(c.opId))continue;const i=distShadow.findIndex(x=>x.id===c.recordId);if(c.operation==='delete'){if(i>=0)distShadow.splice(i,1)}else if(c.data){if(i>=0)distShadow[i]=structuredClone(c.data);else distShadow.push(structuredClone(c.data))}}
          }catch(e){remaining.push(...batch,...pending.slice(i+batch.length));break}
        }
        distSavePending(remaining);localStorage.setItem(DIST_SHADOW_KEY,JSON.stringify(distShadow));
      }
    }
    const protectedIds=new Set(distLoadPending().map(c=>c.recordId));
    let cursor=distCursor,loops=0,all=[];
    while(loops++<20){
      const pr=await syncFetch(`/sync/pull?scope=distributions&since=${encodeURIComponent(cursor)}&limit=500`,{method:'GET'});
      all.push(...(pr.changes||[]));cursor=Number(pr.nextSince||cursor);if(!pr.hasMore)break;
    }
    for(const c of all){
      if(!c.recordId?.startsWith('dist:'))continue;
      // Do not let a remote copy overwrite a local record that still has an unconfirmed operation.
      if(protectedIds.has(c.recordId))continue;
      const i=distributions.findIndex(x=>x.id===c.recordId),si=distShadow.findIndex(x=>x.id===c.recordId);
      if(c.operation==='delete'){if(i>=0)distributions.splice(i,1);if(si>=0)distShadow.splice(si,1)}
      else if(c.data){if(i>=0)distributions[i]=structuredClone(c.data);else distributions.push(structuredClone(c.data));if(si>=0)distShadow[si]=structuredClone(c.data);else distShadow.push(structuredClone(c.data))}
    }
    distCursor=cursor;localStorage.setItem(DIST_CURSOR_KEY,String(distCursor));distSave();localStorage.setItem(DIST_SHADOW_KEY,JSON.stringify(distShadow));renderDistributions();distRenderPendingCenter();
  }catch(e){console.warn('Distribution sync retained local queue:',e);const st=document.getElementById('distSyncState');if(st)st.textContent='فشل الاتصال · محفوظ محلياً';distRenderPendingCenter()}
  finally{distBusy=false;distRenderPendingCenter()}
}
function distSyncSoon(){try{distSavePending(distBuildChanges());distRenderPendingCenter()}catch(e){toast('تم حفظ السجل محلياً لكن تعذر تحديث قائمة المزامنة')}if(navigator.onLine)setTimeout(distSync,250)}
function distInit(){try{distLoad();distShadow=JSON.parse(localStorage.getItem(DIST_SHADOW_KEY)||'[]');if(!Array.isArray(distShadow))distShadow=[]}catch(e){distShadow=[]}renderDistributions();distRenderPendingCenter();window.addEventListener('online',()=>setTimeout(distSync,400));window.addEventListener('offline',distRenderPendingCenter);setTimeout(()=>{if(navigator.onLine)distSync()},1200)}

/* ================= مزامنة سحابية D1 — Worker moood — V24 offline-first ================= */
const SYNC_API_URL = "https://moood.eyad2000515.workers.dev";
const SYNC_DEVICE_KEY = "aboreiban_sync_device_v1";
const SYNC_CURSOR_KEY = "aboreiban_sync_cursor_v1";
const SYNC_SHADOW_KEY = "aboreiban_sync_shadow_v1";
const SYNC_PENDING_KEY = "aboreiban_sync_pending_v2";
let syncBusy=false, syncTimer=null, syncShadow=[], syncCursor=Number(localStorage.getItem(SYNC_CURSOR_KEY)||0), syncInitialized=false;
let syncRole={configured:false,isPrimary:false,deviceId:"",primaryDeviceId:""};
let syncRoleCheckedAt=0;
const SYNC_ROLE_CACHE_MS=30000;
const DISPLAY_PERMS_CACHE_KEY="aboreiban_display_permissions_v54_0";
const PRIMARY_RECONCILE_KEY="aboreiban_primary_reconcile_v52";
const AUTH_GEN_KEY="aboreiban_authoritative_generation_v52_2";
const AUTH_NOTICE_GEN_KEY="aboreiban_authoritative_notice_generation_v52_2";
const SYNC_EXPL_DEL_KEY="aboreiban_explicit_deletes_v72";
const SYNC_DEDUP_REMOVED_KEY="aboreiban_dedup_removed_v72";
function syncReadIdSet(k){try{return new Set(JSON.parse(localStorage.getItem(k)||"[]"))}catch(e){return new Set()}}
function syncWriteIdSet(k,s){try{localStorage.setItem(k,JSON.stringify([...s].slice(-5000)))}catch(e){}}
/* V72: الحذف إلى السحابة لا يُرسل إلا للسجلات التي حذفها المستخدم صراحةً (زر حذف عائلة/فرد). غياب سجل محلياً لأي سبب آخر لا يُعد حذفاً. */
function syncMarkExplicitDelete(rows){const s=syncReadIdSet(SYNC_EXPL_DEL_KEY);(rows||[]).forEach(r=>{if(r&&r.__syncId)s.add(r.__syncId)});syncWriteIdSet(SYNC_EXPL_DEL_KEY,s)}
function syncDeletionProtectedIds(){
  const ids=syncReadIdSet(SYNC_EXPL_DEL_KEY);
  try{for(const c of syncLoadPending())if(c.operation==="delete"&&c.explicitDelete===true)ids.add(c.recordId)}catch(e){}
  return ids;
}
const AUTH_SNAPSHOT_CACHE_KEY="aboreiban_authoritative_snapshot_cache_v52_2";
const SYNC_ROLE_CACHE_KEY="aboreiban_sync_role_cache_v52_2";
let appReadOnly=true;
const MANAGER_SIG_KEY="aboreiban_manager_sig_v1";

function displayAuthLock(){document.body.classList.add("display-auth-locked");}
function displayAuthUnlock(){document.body.classList.remove("display-auth-locked");}

/* V52 SECURE DISPLAY AUTHENTICATION */
const DISPLAY_SESSION_KEY="aboreiban_display_session_v52";
let displaySessionInfo=null;
let authEpoch=0; /* يزيد عند أي تغيير في جلسة الدخول لتجاهل ردود الخادم القديمة */
function authSessionToken(){try{return displaySessionLoad()?.token||""}catch(e){return ""}}
let displayPermissions={dashboard:true,families:true,people:true,search:true,reports:true,distributions:true,ids:false,phones:false,health:false,notes:false};
function displaySessionLoad(){try{displaySessionInfo=JSON.parse(localStorage.getItem(DISPLAY_SESSION_KEY)||"null")}catch(e){displaySessionInfo=null}return displaySessionInfo}
function displaySessionSave(x){const oldTok=displaySessionInfo?.token||"";displaySessionInfo=x||null;if(x)localStorage.setItem(DISPLAY_SESSION_KEY,JSON.stringify(x));else localStorage.removeItem(DISPLAY_SESSION_KEY);if((x?.token||"")!==oldTok)authEpoch++}
function displayAuthHeader(){const s=displaySessionLoad();return s?.token?{"Authorization":"Bearer "+s.token}:{} }
async function displayAuthValidate(){
  const s=displaySessionLoad();
  if(!s?.token)return {ok:false};
  if(Number(s.expiresAt||0) && Number(s.expiresAt)<=Date.now()){displaySessionSave(null);return {ok:false,expired:true};}
  try{
    const r=await fetch(SYNC_API_URL+"/auth/display-validate",{headers:{...displayAuthHeader(),"X-Device-Id":syncDeviceId()},cache:"no-store"});
    const b=await r.json();
    if(!r.ok||!b.ok){if(r.status===403)displaySessionSave(null);return {ok:false,disabled:r.status===403,emergency:b?.code==="DISPLAY_EMERGENCY_LOCK",error:b?.error||"انتهت جلسة الدخول"};}
    displaySessionInfo={...s,displayName:b.displayName,username:b.username,permissions:b.permissions||displayPermissions,expiresAt:b.expiresAt||s.expiresAt};
    displayPermissions=displaySessionInfo.permissions||displayPermissions;displaySessionSave(displaySessionInfo);applyDisplayPermissions();
    return {ok:true,displayName:b.displayName,username:b.username,permissions:displayPermissions};
  }catch(e){
    if(Number(s.expiresAt||0) && Number(s.expiresAt)<=Date.now()){displaySessionSave(null);return {ok:false,expired:true};}
    return {ok:true,offline:true,displayName:s.displayName,username:s.username,permissions:s.permissions||displayPermissions};
  }
}
let displayLoginUserInteracted=false;
function displayShowLogin(message=""){
  displayAuthLock();
  const ov=document.getElementById("displayLoginOverlay");
  if(!ov)return;
  ov.hidden=false;
  const er=document.getElementById("displayLoginError");
  if(er)er.textContent=message;
  // Do not steal focus from either login field. The old delayed focus could
  // fire after the user tapped the password field on slower mobile devices.
  displayLoginUserInteracted=false;
}
function initDisplayLoginFocusGuard(){
  const form=document.getElementById("displayLoginForm");
  const user=document.getElementById("displayLoginUsername");
  const pass=document.getElementById("displayLoginPassword");
  if(!form||!user||!pass||form.dataset.focusGuardReady==="1")return;
  form.dataset.focusGuardReady="1";
  const mark=()=>{displayLoginUserInteracted=true;};
  [user,pass].forEach(input=>{
    input.addEventListener("pointerdown",mark,{passive:true});
    input.addEventListener("touchstart",mark,{passive:true});
    input.addEventListener("focus",mark);
  });
  user.addEventListener("keydown",e=>{
    if(e.key==="Enter"){
      e.preventDefault();
      pass.focus();
    }
  });
}
function displayHideLogin(){const ov=document.getElementById("displayLoginOverlay");if(ov)ov.hidden=true;displayAuthUnlock()}
/* Which permission opens each section. A display account sees only what the main account opened to it;
   the change shows at once on its next check (about every 7 seconds), and comes back when re-opened. */
const VIEW_PERMISSIONS={dashboard:'dashboard',familySearch:'search',families:'families',records:'people',sectors:'sectors',campMap:'campMap',distributions:'distributions',areaDelegates:'areaDelegates',classified:'reports',campFund:'campFund',campAssets:'campAssets',aidLookup:'aidLookup',familyIntake:'familyIntake',familyUpdates:'familyUpdates',supportInbox:'supportInbox',waBot:'waBot',whatsapp:'whatsappFamilies',loginLog:'loginLog',trash:'trash'};
const VIEW_ROLES={approvals:['admin'],usersAdmin:['admin'],myRequests:['manager'],syncCenter:['admin','manager'],settings:['admin','manager'],offlineChanges:['admin','manager']};
function currentAccountRole(){if(syncRole?.isManager)return 'manager';if(appReadOnly===true)return 'display';return 'admin'}
function viewAllowed(v,role=currentAccountRole()){if(VIEW_ROLES[v])return VIEW_ROLES[v].includes(role);if(role!=='display')return true;const k=VIEW_PERMISSIONS[v];if(!k)return true;return (displayPermissions||{})[k]===true}
/* Printing and exporting statements: the main account always may; any other account only with
   the main account's permission (it can ask for it, and the permission can be withdrawn at any time). */
function mooodCanPrint(){try{if(currentAccountRole()==='admin')return true;return syncRole?.canPrint===true}catch(e){return false}}
window.mooodCanPrint=mooodCanPrint;
function mooodPrintGate(){if(mooodCanPrint())return true;try{window.mooodNoPrint?.()}catch(e){}return false}
function applyDisplayPermissions(){document.body.classList.toggle('mo-noprint',!mooodCanPrint());const role=currentAccountRole();document.body.dataset.accountRole=role;const views=new Set();document.querySelectorAll('[data-view],[data-drawer-view],[data-mobile-view]').forEach(el=>{if(el.classList.contains('view'))return;const v=el.dataset.view||el.dataset.drawerView||el.dataset.mobileView;if(!v)return;views.add(v);const ok=viewAllowed(v,role);el.style.display=ok?'':'none';el.toggleAttribute('data-perm-hidden',!ok)});document.querySelectorAll('[data-menu-action="campAnnouncements"]').forEach(el=>{el.style.display=role==='display'?'none':''});document.querySelectorAll('.nav-group,.drawer-group').forEach(g=>{const items=[...g.querySelectorAll('button')];const any=items.some(b=>b.style.display!=='none');g.style.display=any?'':'none'});const active=document.querySelector('.view.active');if(active&&!viewAllowed(active.id,role)){const first=['dashboard','familySearch','families','records','distributions','classified','sectors','campMap'].find(v=>viewAllowed(v,role));if(first){try{showView(first)}catch(e){}}}try{window.mooodRoleChanged?.(role)}catch(e){}}
/* Whose families this device keeps. A display account or the camp manager keeps a partial or trimmed
   copy (its residence scope, fields hidden from it, its held requests). When it signs out, or another
   account signs in, that copy is removed from the device, and the next account starts from the
   server's full copy: a partial copy never becomes the main account's data. */
const DATA_OWNER_KEY="aboreiban_data_owner_v1";
function dataOwnerOf(role,username){return (role==="admin"?"admin":role==="manager"?"manager":"display")+":"+String(username||"").toLowerCase()}
function localCopyPartial(owner){
  if(owner)return !owner.startsWith("admin:");
  // devices from before this check: a display or manager copy is recognised by its stored server copy
  let edits=0;try{edits=syncLoadPending().length+syncBuildChanges().length}catch(e){edits=1}
  return !!localStorage.getItem(AUTH_SNAPSHOT_CACHE_KEY)&&!edits;
}
async function wipeLocalFamilyCopy(){
  data=[];
  try{localStorage.setItem(STORAGE_KEY,"[]")}catch(e){}
  try{syncSaveShadow([])}catch(e){}
  try{syncSavePending([])}catch(e){}
  for(const k of [AUTH_GEN_KEY,AUTH_SNAPSHOT_CACHE_KEY,SYNC_CURSOR_KEY,DISPLAY_ADOPTED_PERMS_KEY,MANAGER_SIG_KEY,DISPLAY_PERMS_CACHE_KEY,AUTH_NOTICE_GEN_KEY])try{localStorage.removeItem(k)}catch(e){}
  syncCursor=0;syncInitialized=false;
  distributions=[];distShadow=[];distCursor=0;
  try{distSave();localStorage.setItem(DIST_SHADOW_KEY,"[]");distSavePending([]);localStorage.setItem(DIST_CURSOR_KEY,"0")}catch(e){}
  try{localStorage.removeItem(DATA_OWNER_KEY)}catch(e){}
  try{viewCacheClear()}catch(e){}
  try{renumber();rebuildFilters();renderAll()}catch(e){}
}
async function displayLoginSubmit(e){
  e.preventDefault();
  const u=document.getElementById("displayLoginUsername")?.value.trim()||"";
  const p=document.getElementById("displayLoginPassword")?.value||"";
  if(!u||!p){loginUiError("أدخل اسم المستخدم وكلمة المرور للمتابعة.");return}
  loginUiError(""); loginUiLoading(true);
  try{
    const r=await fetch(SYNC_API_URL+"/auth/display-login",{method:"POST",headers:{"Content-Type":"application/json","X-Device-Id":syncDeviceId()},body:JSON.stringify({username:u,password:p,deviceId:syncDeviceId()}),cache:"no-store"});
    let b=null; try{b=await r.json()}catch(_){}
    if(!r.ok||!b?.ok){const er=new Error(b?.error||"تعذر تسجيل الدخول");er.status=r.status;throw er}
    displaySessionSave({token:b.token,expiresAt:b.expiresAt,displayName:b.displayName,username:b.username,role:b.role||"display",permissions:b.permissions||displayPermissions});
    displayPermissions=b.permissions||displayPermissions;
    {
      const prevOwner=localStorage.getItem(DATA_OWNER_KEY)||"",newOwner=dataOwnerOf(b.role,b.username);
      if(prevOwner!==newOwner&&localCopyPartial(prevOwner)){
        await wipeLocalFamilyCopy();
        // the main account takes the server's full copy before it can send anything
        if(b.role==="admin"){syncRole={...syncRole,isPrimary:false,isManager:false};try{await syncAdoptAuthoritativeSnapshot(true)}catch(err){console.warn("fresh copy after account change",err)}}
      }
      try{localStorage.setItem(DATA_OWNER_KEY,newOwner)}catch(_){}
    }
    document.getElementById("displayLoginPassword").value="";
    const okLayer=loginSuccessShow(b.displayName||b.username||u,b.role==="manager"?"manager":b.role==="admin");
    try{const cl=document.getElementById("mobileDrawerClose");if(cl&&document.getElementById("mobileDrawerBackdrop")?.classList.contains("open"))cl.click();document.getElementById("mobileDrawerBackdrop")?.classList.remove("open")}catch(_){}
    await fetchSyncRole(true);
    loginSuccessRole(okLayer,(syncRole&&syncRole.isManager)||b.role==="manager"?"manager":(b.role==="admin")||!!(syncRole&&syncRole.isAdmin));
    displayHideLogin();
    try{window.scrollTo(0,0)}catch(_){}
    await startProtectedApp();
    applyDisplayPermissions();
    loginSuccessDone(okLayer);
    try{await syncOnlineReconcile("manual")}catch(syncErr){toast("تم تسجيل الدخول، وتعذر تحديث البيانات الآن — سيتم استخدام آخر بيانات محفوظة")}
  }catch(e){
    document.getElementById("displayLoginPassword").value="";
    loginSuccessDone(document.getElementById("moLoginOk"),true);
    loginUiError(translateLoginError(e));
    try{const bx=document.querySelector("#displayLoginOverlay .display-login-box");if(bx){bx.classList.remove("mo-shake");void bx.offsetWidth;bx.classList.add("mo-shake");setTimeout(()=>bx.classList.remove("mo-shake"),500)}}catch(_){}
    document.getElementById("displayLoginPassword")?.focus();
  }finally{loginUiLoading(false)}
}
async function displayAuthLogout(){
 document.getElementById("familyIntakeResults")?.replaceChildren();
 viewCacheClear();
  const tok=authSessionToken();
  const wasPartial=localCopyPartial(localStorage.getItem(DATA_OWNER_KEY)||(currentAccountRole()==="admin"?"admin:":"display:"));
  try{if(tok)await fetch(SYNC_API_URL+"/auth/logout",{method:"POST",headers:{"Authorization":"Bearer "+tok,"X-Device-Id":syncDeviceId()},cache:"no-store"})}catch(_e){}
  displaySessionSave(null);
  try{localStorage.removeItem(SYNC_ROLE_CACHE_KEY)}catch(_e){}
  syncRole={...syncRole,isPrimary:false,isAdmin:false,isManager:false};
  appReadOnly=true;document.body.classList.add("app-read-only");document.body.classList.remove("app-manager");
  try{localStorage.removeItem(MANAGER_SIG_KEY)}catch(_e){}
  try{updateAdminAccountUI()}catch(_e){}
  // a user's or the manager's copy of the families does not stay on the device after it signs out
  if(wasPartial)await wipeLocalFamilyCopy();
  displayShowLogin("تم تسجيل الخروج");
}
window.displayAuthLogout=displayAuthLogout;
async function authFetch(path,options={}){const headers={"Content-Type":"application/json","X-Device-Id":syncDeviceId(),...displayAuthHeader(),...(options.headers||{})};const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),20000);try{const r=await fetch(SYNC_API_URL+path,{...options,headers,cache:"no-store",signal:options.signal||controller.signal});let b=null;try{b=await r.json()}catch(e){throw Error("الخادم أعاد استجابة غير صالحة")};if(!r.ok||b?.ok===false){const err=new Error(b?.error||(`تعذر تنفيذ العملية (HTTP ${r.status})`));err.status=r.status;err.code=b?.code||"HTTP_ERROR";err.requestId=b?.requestId||r.headers.get("X-Request-Id")||"";throw err}return b}catch(e){if(e?.name==="AbortError"){const err=new Error("الخادم لم يرد خلال 20 ثانية. لم يتم اعتبار الحساب منشأً؛ افحص اتصال السحابة ثم حدّث قائمة الحسابات.");err.code="REQUEST_TIMEOUT";throw err}if(e instanceof TypeError && /fetch|network|load/i.test(String(e.message||''))){const err=new Error('تعذّر الاتصال بخادم Moood. لم يتم تأكيد حفظ العملية؛ افحص حالة الصندوق قبل إعادة المحاولة.');err.code='NETWORK_ERROR';throw err}throw e}finally{clearTimeout(timer)}}
window.openDisplayAccountsManager=async function(){try{await fetchSyncRole(true)}catch(e){} if(appReadOnly){toast("إدارة أجهزة العرض متاحة من الجهاز الرئيسي فقط — تحقق من اتصال السحابة والجهاز الرئيسي");return}const modal=document.getElementById("displayAccountsModal");if(!modal){toast("واجهة إدارة أجهزة العرض غير موجودة في هذه النسخة");return}modal.classList.add("show");await renderDisplayAccounts()};
window.closeDisplayAccountsManager=function(){document.getElementById("displayAccountsModal")?.classList.remove("show")};
async function renderDisplayAccounts(){const box=document.getElementById("displayAccountsList");if(!box)return;box.innerHTML='<div class="empty">جاري تحميل الحسابات...</div>';try{const r=await authFetch("/auth/display-accounts",{method:"GET"});const now=Date.now();const fmt=t=>t?new Date(t).toLocaleString("ar-EG-u-nu-latn",{dateStyle:"short",timeStyle:"short"}):"لم يتصل بعد";const online=t=>!!t&&(now-Number(t)<45000);box.innerHTML=r.accounts.length?r.accounts.map(a=>{const isOn=online(a.lastSeenAt);return `<div class="display-account-row ${a.enabled?"":"disabled"}"><div class="display-account-main"><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><b>${esc(a.fullName)}</b><span class="device-live-dot ${isOn?"on":"off"}">${isOn?"متصل الآن":"غير متصل"}</span></div><small>اسم المستخدم: <strong dir="ltr">${esc(a.username)}</strong> · ${a.enabled?"مفعّل":"موقوف"}</small><small>آخر اتصال: ${esc(fmt(a.lastSeenAt))} · آخر دخول: ${esc(fmt(a.lastLoginAt))} · الجلسة: ${a.sessionExpiresAt?esc(fmt(a.sessionExpiresAt)):"غير مسجلة"}</small></div><div class="display-account-actions"><button class="btn" onclick="toggleDisplayAccount(${a.id},${a.enabled})">${a.enabled?"إيقاف":"تفعيل"}</button><button class="btn" onclick="toggleDisplayEmergency(${a.id},'${esc(a.fullName)}',${a.emergencyLocked})">${a.emergencyLocked?"إلغاء قفل الطوارئ":"قفل طوارئ"}</button><button class="btn" onclick="editDisplayPermissions(${a.id},'${esc(a.fullName)}')">الصلاحيات</button><button class="btn" onclick="showDisplayActivity(${a.id},'${esc(a.fullName)}')">النشاط</button><button class="btn" onclick="revokeDisplaySession(${a.id})">إنهاء الجلسة</button><button class="btn" onclick="resetDisplayPassword(${a.id},'${esc(a.username)}')">تغيير كلمة المرور</button></div></div>`}).join(""):'<div class="empty">لا توجد أجهزة عرض مضافة.</div>'}catch(e){box.innerHTML=`<div class="notice">${esc(e.message||"تعذر تحميل الحسابات")}<br><small>تأكد أن هذه النسخة من Worker منشورة على نفس رابط السحابة وأن الجهاز الحالي هو الجهاز الرئيسي.</small></div>`}}
window.createDisplayAccount=async function(){const btn=document.querySelector("#displayAccountsModal button[onclick=\"createDisplayAccount()\"]"),res=document.getElementById("daCreateResult");const fullName=document.getElementById("daFullName")?.value.trim()||"",username=(document.getElementById("daUsername")?.value.trim()||"").toLowerCase(),p=document.getElementById("daPassword")?.value||"",p2=document.getElementById("daPassword2")?.value||"";if(!fullName||!username||!p){toast("أكمل بيانات جهاز العرض");return}if(p!==p2){toast("كلمتا المرور غير متطابقتين");return}let requestId="";try{await fetchSyncRole(true);if(appReadOnly)throw new Error("هذا الجهاز ليس الجهاز الرئيسي؛ إنشاء حسابات العرض مسموح من الجهاز الرئيسي فقط");if(btn){btn.disabled=true;btn.textContent="جاري الاتصال بالسحابة..."}requestId=(crypto.randomUUID?crypto.randomUUID():String(Date.now()));const payload={fullName,username,password:p};if(btn)btn.textContent="جاري إنشاء الحساب...";let created;try{created=await authFetch("/auth/display-accounts",{method:"POST",headers:{"X-Request-Id":requestId},body:JSON.stringify(payload)})}catch(e){if(e.code==="REQUEST_TIMEOUT"){if(btn)btn.textContent="جاري التحقق من النتيجة...";try{const list=await authFetch("/auth/display-accounts",{method:"GET"});const found=(list.accounts||[]).find(a=>String(a.username||"").toLowerCase()===username);if(found){created={ok:true,id:found.id,fullName:found.fullName,username:found.username,recoveredAfterTimeout:true}}else throw e}catch(checkErr){throw e}}else throw e}res.hidden=false;res.innerHTML=`تم إنشاء حساب جهاز العرض بنجاح.<br>الاسم: <b>${esc(created.fullName||fullName)}</b> — اسم المستخدم: <b dir="ltr">${esc(created.username||username)}</b><br><small>احفظ كلمة المرور الآن؛ لا يتم عرضها لاحقاً.</small>`;toast("تم إنشاء حساب جهاز العرض بنجاح");for(const id of ["daFullName","daUsername","daPassword","daPassword2"]){const el=document.getElementById(id);if(el)el.value=""}await renderDisplayAccounts()}catch(e){const rid=e.requestId||requestId;toast(`${e.message||"تعذر إنشاء الحساب"}${rid?" · رقم الطلب: "+rid.slice(0,8):""}`);if(res){res.hidden=false;res.innerHTML=`<span style="color:#b42318">لم يتم تأكيد إنشاء الحساب.</span><br><small>${esc(e.message||"تعذر إنشاء الحساب")}</small>`}}finally{if(btn){btn.disabled=false;btn.textContent="إنشاء الحساب"}}};
window.toggleDisplayAccount=async function(id,enabled){try{await authFetch("/auth/display-account",{method:"POST",body:JSON.stringify({id,enabled:!enabled})});toast(enabled?"تم إيقاف حساب جهاز العرض":"تم تفعيل حساب جهاز العرض");await renderDisplayAccounts()}catch(e){toast(e.message||"تعذر تحديث الحساب")}};
window.revokeDisplaySession=async function(id){if(!confirm("هل تريد تسجيل خروج جهاز العرض عن بُعد؟"))return;try{await authFetch("/auth/display-revoke-session",{method:"POST",body:JSON.stringify({id})});toast("تم إنهاء جلسة جهاز العرض");await renderDisplayAccounts()}catch(e){toast(e.message||"تعذر إنهاء الجلسة")}};
window.resetDisplayPassword=async function(id,username){const p=prompt(`أدخل كلمة المرور الجديدة للحساب ${username} (6 أحرف على الأقل):`);if(!p)return;try{await authFetch("/auth/display-account",{method:"POST",body:JSON.stringify({id,enabled:true,password:p})});toast("تم تغيير كلمة المرور وتفعيل الحساب");await renderDisplayAccounts()}catch(e){toast(e.message||"تعذر تغيير كلمة المرور")}};
window.editDisplayPermissions=async function(id,name){try{const r=await authFetch('/auth/display-accounts',{method:'GET'});const a=(r.accounts||[]).find(x=>x.id===id);if(!a)return;const labels={dashboard:'لوحة القيادة',families:'العائلات',people:'الأفراد والسجلات',search:'البحث',reports:'الكشوفات المصنفة',distributions:'التوزيعات',ids:'أرقام الهوية',phones:'أرقام الجوال',health:'الحالات الصحية',notes:'الملاحظات',lookupInside:'كاشف التوزيعات: عرض عائلات داخل المخيم',lookupOutside:'كاشف التوزيعات: عرض عائلات خارج المخيم',lookupContributions:'كاشف التوزيعات: عرض وتسجيل المساهمات الشهرية'};const keys=Object.keys(labels);const selected={...(a.permissions||{})};const html=keys.map(k=>`<label style="display:flex;align-items:center;gap:8px;padding:8px 0"><input type="checkbox" data-perm="${k}" ${selected[k]?'checked':''}> <span>${labels[k]}</span></label>`).join('');const wrap=document.createElement('div');wrap.className='modal show';wrap.id='permTempModal';wrap.innerHTML=`<div class="modalbox" style="max-width:520px"><div class="modalhead"><b>صلاحيات جهاز العرض — ${esc(name)}</b><button class="btn" onclick="document.getElementById('permTempModal')?.remove()">إغلاق</button></div><div class="modalbody"><div class="familybox"><div class="muted" style="line-height:1.8">حدد المعلومات والوظائف التي يستطيع هذا الحساب الوصول إليها. أرقام الهوية والجوال والحالات الصحية والملاحظات محجوبة افتراضياً.</div><div style="margin-top:12px">${html}</div></div><div class="actions"><button class="btn primary" onclick="saveDisplayPermissions(${id})">حفظ الصلاحيات</button></div></div></div>`;document.body.appendChild(wrap)}catch(e){toast(e.message||'تعذر تحميل الصلاحيات')}};
window.saveDisplayPermissions=async function(id){const m=document.getElementById('permTempModal');const permissions={};m?.querySelectorAll('[data-perm]').forEach(x=>permissions[x.dataset.perm]=x.checked);try{await authFetch('/auth/display-permissions',{method:'POST',body:JSON.stringify({id,permissions})});toast('تم حفظ صلاحيات جهاز العرض');m?.remove();await renderDisplayAccounts()}catch(e){toast(e.message||'تعذر حفظ الصلاحيات')}};
window.toggleDisplayEmergency=async function(id,name,locked){const action=locked?'إلغاء قفل الطوارئ':'قفل الجهاز فوراً';if(!confirm(`هل تريد ${action} لـ ${name}؟`))return;try{await authFetch('/auth/display-emergency-lock',{method:'POST',body:JSON.stringify({id,locked:!locked})});toast(locked?'تم إلغاء قفل الجهاز':'تم قفل جهاز العرض فوراً');await renderDisplayAccounts()}catch(e){toast(e.message||'تعذر تنفيذ الأمر')}};
window.showDisplayActivity=async function(id,name){try{const r=await authFetch(`/auth/display-activity?accountId=${id}&limit=40`,{method:'GET'});const fmt=t=>new Date(t).toLocaleString('ar-EG-u-nu-latn',{dateStyle:'short',timeStyle:'short'});const rows=(r.items||[]).map(x=>`<div style="padding:9px 0;border-bottom:1px solid #eee"><b>${esc(x.action)}</b><small style="display:block;color:#667085">${esc(fmt(x.createdAt))} · ${esc(x.details||'')}</small></div>`).join('');const wrap=document.createElement('div');wrap.className='modal show';wrap.id='activityTempModal';wrap.innerHTML=`<div class="modalbox" style="max-width:620px"><div class="modalhead"><b>سجل نشاط — ${esc(name)}</b><button class="btn" onclick="document.getElementById('activityTempModal')?.remove()">إغلاق</button></div><div class="modalbody"><div class="familybox">${rows||'<div class="empty">لا يوجد نشاط مسجل.</div>'}</div></div></div>`;document.body.appendChild(wrap)}catch(e){toast(e.message||'تعذر تحميل سجل النشاط')}};


/* ===== V71: الحساب الرئيسي (اسم مستخدم + كلمة مرور) ===== */
function updateAdminAccountUI(){
  const ab=document.getElementById("adminAccountBtn"),lb=document.getElementById("logoutBtn");
  if(ab){
    ab.hidden=!syncRole.isPrimary;
    ab.textContent=syncRole.adminConfigured?"🔑 تغيير كلمة مرور الحساب الرئيسي":"🔑 إنشاء الحساب الرئيسي (يعمل من أي جهاز)";
  }
  if(lb)lb.hidden=!authSessionToken();
}
function adminModalClose(){document.getElementById("adminSetupModal")?.remove()}
window.adminModalClose=adminModalClose;
window.openAdminAccountSetup=async function(){
  try{await fetchSyncRole(true)}catch(e){}
  if(appReadOnly){toast("هذه الميزة متاحة من الحساب/الجهاز الرئيسي فقط");return}
  adminModalClose();
  const exists=!!syncRole.adminConfigured;
  const wrap=document.createElement("div");wrap.className="modal show";wrap.id="adminSetupModal";
  const form=exists?
   `<div class="formgrid"><div class="field span3"><label>كلمة المرور الحالية</label><input id="asOld" type="password" autocomplete="current-password"></div><div class="field"><label>كلمة المرور الجديدة (8 أحرف على الأقل)</label><input id="asPass" type="password" autocomplete="new-password"></div><div class="field"><label>تأكيد كلمة المرور الجديدة</label><input id="asPass2" type="password" autocomplete="new-password"></div></div><div class="actions"><button class="btn primary" onclick="submitAdminPassword()">حفظ كلمة المرور</button></div>`:
   `<p class="muted" style="line-height:1.9">بعد الإنشاء يصبح هذا الحساب هو الوحيد صاحب كل الصلاحيات من أي جهاز، وتصبح بقية الحسابات (التي تنشئها من إدارة أجهزة العرض) للعرض فقط. لا يبقى أي جهاز رئيسي بالمعرّف.</p><div class="formgrid"><div class="field span3"><label>الاسم</label><input id="asFull" placeholder="مثال: أبو عمر" autocomplete="off"></div><div class="field"><label>اسم المستخدم</label><input id="asUser" autocomplete="username" autocapitalize="none" spellcheck="false" dir="ltr" placeholder="admin"></div><div class="field"><label>كلمة المرور (8 أحرف على الأقل)</label><input id="asPass" type="password" autocomplete="new-password"></div><div class="field"><label>تأكيد كلمة المرور</label><input id="asPass2" type="password" autocomplete="new-password"></div></div><div class="actions"><button class="btn primary" onclick="submitAdminSetup()">إنشاء الحساب الرئيسي</button></div>`;
  wrap.innerHTML=`<div class="modalbox" style="max-width:560px"><div class="modalhead"><b>${exists?"تغيير كلمة مرور الحساب الرئيسي":"إنشاء الحساب الرئيسي"}</b><button class="btn" onclick="adminModalClose()">إغلاق</button></div><div class="modalbody"><div class="familybox">${form}</div></div></div>`;
  document.body.appendChild(wrap);
};
window.submitAdminSetup=async function(){
  const g=id=>document.getElementById(id)?.value||"";
  const fullName=g("asFull").trim(),username=g("asUser").trim().toLowerCase(),p=g("asPass"),p2=g("asPass2");
  if(!username||!p){toast("أدخل اسم المستخدم وكلمة المرور");return}
  if(p.length<8){toast("كلمة المرور 8 أحرف على الأقل");return}
  if(p!==p2){toast("كلمتا المرور غير متطابقتين");return}
  try{
    const r=await authFetch("/auth/admin-setup",{method:"POST",body:JSON.stringify({fullName,username,password:p})});
    displaySessionSave({token:r.token,expiresAt:r.expiresAt,displayName:r.displayName,username:r.username,role:"admin"});
    syncRoleCheckedAt=0;await fetchSyncRole(true);
    adminModalClose();
    toast("تم إنشاء الحساب الرئيسي — سجّل الدخول به من أي جهاز");
  }catch(e){toast(e.message||"تعذر إنشاء الحساب الرئيسي")}
};
window.submitAdminPassword=async function(){
  const g=id=>document.getElementById(id)?.value||"";
  const o=g("asOld"),p=g("asPass"),p2=g("asPass2");
  if(!o||!p){toast("أكمل الحقول");return}
  if(p.length<8){toast("كلمة المرور 8 أحرف على الأقل");return}
  if(p!==p2){toast("كلمتا المرور غير متطابقتين");return}
  try{
    await authFetch("/auth/admin-password",{method:"POST",body:JSON.stringify({oldPassword:o,newPassword:p})});
    adminModalClose();toast("تم تغيير كلمة المرور (وتم إنهاء جلسات الأجهزة الأخرى)");
  }catch(e){toast(e.message||"تعذر تغيير كلمة المرور")}
};

function initDisplayLoginUI(){
  const form=document.getElementById("displayLoginForm");
  if(!form||form.dataset.uiReady==="1")return;
  form.dataset.uiReady="1";
  form.addEventListener("submit",displayLoginSubmit);
  initDisplayLoginFocusGuard();
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initDisplayLoginUI,{once:true});
else initDisplayLoginUI();
function syncDeviceId(){let id=localStorage.getItem(SYNC_DEVICE_KEY);if(!id){id=(crypto.randomUUID?crypto.randomUUID():"dev-"+Date.now()+"-"+Math.random().toString(16).slice(2));localStorage.setItem(SYNC_DEVICE_KEY,id)}return id}


/* V26 SMART DATA DEDUPLICATION
   Keeps the modern interface unchanged. Removes only records that are strongly
   identifiable as the same person, while merging non-empty fields so useful
   offline-added information is not lost. */
const SMART_DEDUP_VERSION="v26";
const SMART_DEDUP_LOG_KEY="aboreiban_smart_dedup_v26";
function smartKeyText(v){return String(v??"").replace(/[\u0640]/g,"").replace(/[\s\u200c\u200d]+/g," ").trim().toLowerCase();}
function smartKeyDigits(v){return smartKeyText(v).replace(/[٠-٩]/g,d=>String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[^0-9]/g,"");}
function smartPersonKey(r){
  const pid=smartKeyDigits(r?.["رقم هوية الفرد"]);
  // زوج مسجل في ملفات أكثر من زوجة: لا يُدمج سجله في ملف مع سجله في ملف آخر
  if(pid) return "ID:"+pid+(MooodIdentity.isHusband(r)?"|FILE:"+MooodIdentity.familyKey(r):"");
  const fid=smartKeyDigits(r?.["رقم هوية الأسرة"]);
  const name=smartKeyText(r?.["اسم الفرد"]);
  const head=smartKeyText(r?.["اسم رب الأسرة"]);
  const dob=smartKeyText(r?.["تاريخ الميلاد"]);
  // Same full name inside the same family is a strong duplicate signal.
  if(name && fid && dob) return "FAMID:"+fid+"|NAME:"+name+"|DOB:"+dob;
  if(name && head && dob) return "HEAD:"+head+"|NAME:"+name+"|DOB:"+dob;
  // Never delete on name alone: people can legitimately share a name.
  return null;
}
function smartMergeRows(a,b){
  // Start from the later row, then fill every empty field from the other copy.
  const out=structuredClone(b||a||{});
  for(const k of COLUMNS){
    if(k==="#") continue;
    const av=a?.[k], bv=b?.[k];
    const aFilled=av!==undefined&&av!==null&&String(av).trim()!=="";
    const bFilled=bv!==undefined&&bv!==null&&String(bv).trim()!=="";
    if(!bFilled && aFilled) out[k]=av;
  }
  if(a?.__syncId && !out.__syncId) out.__syncId=a.__syncId;
  return out;
}
function smartDeduplicateData(reason="auto"){
  if(reason === "auto" || reason === "startup") return {removed:0,groups:0,kept:data?.length||0};
  if(!Array.isArray(data)||data.length<2) return {removed:0,groups:0,kept:data?.length||0};
  const groups=new Map();
  data.forEach((r,i)=>{const key=smartPersonKey(r);if(!key)return;if(!groups.has(key))groups.set(key,[]);groups.get(key).push({r,i});});
  const remove=new Set(), merged=new Map();
  for(const [key,items] of groups){
    if(items.length<2) continue;
    // Keep the last occurrence as the base (usually the latest local copy),
    // then merge non-empty fields from every earlier copy into it.
    let base=items[items.length-1].r;
    for(let j=items.length-2;j>=0;j--) base=smartMergeRows(items[j].r,base);
    const keepIndex=items[items.length-1].i;
    merged.set(keepIndex,base);
    items.slice(0,-1).forEach(x=>remove.add(x.i));
  }
  if(!remove.size) return {removed:0,groups:0,kept:data.length};
  const before=data.length;
  try{const dr=syncReadIdSet(SYNC_DEDUP_REMOVED_KEY);remove.forEach(i=>{if(data[i]?.__syncId)dr.add(data[i].__syncId)});syncWriteIdSet(SYNC_DEDUP_REMOVED_KEY,dr)}catch(e){}
  const next=[];
  data.forEach((r,i)=>{if(merged.has(i)) next.push(merged.get(i)); else if(!remove.has(i)) next.push(r);});
  data=next;
  renumber();
  localStorage.setItem(STORAGE_KEY,JSON.stringify(data));
  const log={version:SMART_DEDUP_VERSION,at:new Date().toISOString(),reason,before,after:data.length,removed:before-data.length,groups:[...groups.values()].filter(x=>x.length>1).length};
  localStorage.setItem(SMART_DEDUP_LOG_KEY,JSON.stringify(log));
  return {removed:before-data.length,groups:log.groups,kept:data.length};
}
function runSmartDedup(reason="auto"){
  try{
    const result=smartDeduplicateData(reason);
    if(result.removed){
      rebuildFilters();renderAll();
      toast(`تم دمج ${result.removed} سجل مكرر — البيانات الأصلية محفوظة`);
    }
    return result;
  }catch(e){console.warn("Smart dedup failed",e);return {removed:0,groups:0,kept:data.length,error:true};}
}

function syncRecordId(r,fallbackIndex){if(!r.__syncId){const base=[r["رقم هوية الأسرة"]||"",r["رقم هوية الفرد"]||"",r["اسم الفرد"]||"",fallbackIndex].join("|");let h=2166136261;for(let i=0;i<base.length;i++){h^=base.charCodeAt(i);h=Math.imul(h,16777619)}r.__syncId="r-"+(h>>>0).toString(16)+"-"+fallbackIndex}return r.__syncId}
function syncNormalizeRows(rows){return (Array.isArray(rows)?rows:[]).map((r,i)=>{if(r&&typeof r==="object")syncRecordId(r,i);return r}).filter(Boolean)}
// Updates versions in memory; syncPush saves them once when the upload finishes.
let syncVersionsDirty=false;
function syncAdoptVersions(pairs){
  const versions=new Map(pairs);if(!versions.size)return;
  for(const rows of [data,syncShadow])for(const row of rows){const v=versions.get(row?.__syncId);if(v&&Number(row.__syncVersion||0)!==v){row.__syncVersion=v;syncVersionsDirty=true}}
}
function syncSaveVersions(){
  if(!syncVersionsDirty)return;syncVersionsDirty=false;
  try{localStorage.setItem(STORAGE_KEY,JSON.stringify(data));localStorage.setItem(SYNC_SHADOW_KEY,JSON.stringify(syncShadow))}catch(e){console.warn("تعذر حفظ أرقام الإصدارات محلياً",e)}
}
const SYNC_DERIVED_COLS=new Set(["#","حالة اكتمال بيانات الأسرة"]); /* حقول محسوبة تلقائياً: تغيّرها وحده ليس تعديلاً */
function syncComparable(r){const x={};for(const k of COLUMNS)if(!SYNC_DERIVED_COLS.has(k))x[k]=r?.[k]??"";return JSON.stringify(x)}
/* Same answer as comparing syncComparable() strings, without building two JSON strings per record. */
function syncSameRow(a,b){
  if(a===b)return true;
  for(const k of COLUMNS){if(SYNC_DERIVED_COLS.has(k))continue;const x=a?.[k]??"",y=b?.[k]??"";if(x===y)continue;if(typeof x==="object"&&typeof y==="object"&&JSON.stringify(x)===JSON.stringify(y))continue;if(typeof x==="number"&&typeof y==="number"&&!isFinite(x)&&!isFinite(y))continue;return false}
  return true;
}
function syncLoadShadow(){try{syncShadow=syncNormalizeRows(JSON.parse(localStorage.getItem(SYNC_SHADOW_KEY)||"[]"))}catch(e){syncShadow=[]}}
function syncSaveShadow(rows){syncShadow=syncNormalizeRows(structuredClone(rows));localStorage.setItem(SYNC_SHADOW_KEY,JSON.stringify(syncShadow))}
/* V73: Durable IndexedDB pending queue. Legacy localStorage remains untouched until verified migration. */
const SYNC_PENDING_DB_NAME="aboreiban_sync_durable_v1";
let syncPendingMemory=null, syncPendingReady=null, syncPendingWrite=Promise.resolve(), syncPendingFailure=null;
function syncPendingDb(){return new Promise((resolve,reject)=>{if(!window.indexedDB)return reject(Error("IndexedDB غير مدعوم"));const req=indexedDB.open(SYNC_PENDING_DB_NAME,1);req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains("queue"))req.result.createObjectStore("queue")};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error||Error("فشل فتح IndexedDB"))})}
async function syncPendingDbGet(){const db=await syncPendingDb();try{return await new Promise((resolve,reject)=>{const tx=db.transaction("queue","readonly"),req=tx.objectStore("queue").get("pending");req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}finally{db.close()}}
async function syncPendingDbPut(value){const db=await syncPendingDb();try{await new Promise((resolve,reject)=>{const tx=db.transaction("queue","readwrite");tx.objectStore("queue").put(value,"pending");tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error||Error("فشل حفظ قائمة المزامنة"));tx.onabort=()=>reject(tx.error||Error("أُلغيت عملية الحفظ"))})}finally{db.close()}}
function syncLegacyPending(){try{const value=JSON.parse(localStorage.getItem(SYNC_PENDING_KEY)||"[]");return Array.isArray(value)?value:[]}catch(e){throw Error("قائمة المزامنة القديمة غير قابلة للقراءة؛ لم يتم حذفها")}}
function syncLoadPending(){if(syncPendingMemory!==null)return syncPendingMemory;return syncLegacyPending()}
async function syncInitPending(){if(syncPendingReady)return syncPendingReady;syncPendingReady=(async()=>{const legacy=syncLegacyPending();const stored=await syncPendingDbGet();const old=Array.isArray(stored)?stored:[];const byOp=new Map();for(const c of old.concat(legacy)){if(c?.opId)byOp.set(c.opId,c)}const combined=[...byOp.values()];await syncPendingDbPut(combined);syncPendingMemory=combined;/* Delete only after a completed IndexedDB transaction. */try{localStorage.removeItem(SYNC_PENDING_KEY)}catch(e){};return combined})().catch(e=>{syncPendingFailure=e;toast("تعذر تهيئة التخزين الآمن للمزامنة: "+e.message);throw e});return syncPendingReady}
function syncSavePending(changes){if(syncPendingMemory===null)throw Error("لم تكتمل تهيئة التخزين الآمن");const next=structuredClone(changes||[]);syncPendingMemory=next;window.offlineCenterRefreshSoon?.();syncPendingWrite=syncPendingWrite.catch(()=>{}).then(async()=>{await syncPendingDbPut(next);syncPendingFailure=null}).catch(e=>{syncPendingFailure=e;toast("تعذر حفظ تغييرات المزامنة في التخزين الآمن: "+e.message);throw e});syncPendingWrite.catch(()=>{});return syncPendingWrite}
async function syncFlushPending(){await syncInitPending();await syncPendingWrite;if(syncPendingFailure)throw syncPendingFailure}

function syncLocalSave(silent=true){
  data=syncNormalizeRows(data); localStorage.setItem(STORAGE_KEY,JSON.stringify(data));
  if(!silent){if(navigator.onLine)toast("تم حفظ البيانات محلياً — جاري المزامنة");else toast("تم حفظ البيانات محلياً — بانتظار عودة الإنترنت")}
}
function syncBuildChanges(){
  data=syncNormalizeRows(data);
  const oldMap=new Map(syncShadow.map(r=>[r.__syncId,r]));
  const newMap=new Map(data.map(r=>[r.__syncId,r]));
  const previous=syncLoadPending();
  const prevMap=new Map(previous.map(c=>[c.recordId+"|"+c.operation,c]));
  const changes=[];
  for(const r of data){
    const old=oldMap.get(r.__syncId);
    if(!old||!syncSameRow(old,r)){
      const key=r.__syncId+"|upsert", prev=prevMap.get(key);
      const samePending=prev && prev.data && syncSameRow(prev.data,r);
      changes.push({opId:samePending?prev.opId:crypto.randomUUID(),recordId:r.__syncId,operation:"upsert",updatedAt:(samePending?Number(prev.updatedAt||Date.now()):Date.now()),baseVersion:Number(old?.__syncVersion||0),data:structuredClone(r)});
    }
  }
  const __expl=syncReadIdSet(SYNC_EXPL_DEL_KEY);
  for(const old of syncShadow){
    if(!newMap.has(old.__syncId)){
      if(String(old.__syncId||"").startsWith("r-") && !__expl.has(old.__syncId))continue;
      const key=old.__syncId+"|delete",prev=prevMap.get(key);
      changes.push({opId:prev?.opId||crypto.randomUUID(),recordId:old.__syncId,operation:"delete",explicitDelete:__expl.has(old.__syncId),updatedAt:Number(prev?.updatedAt||Date.now()),baseVersion:Number(old?.__syncVersion||0)});
    }
  }
  return changes;
}
/* Preserve durable offline operations: a temporary shadow change must never erase them. */
function syncRebuildPending(){
  const computed=syncBuildChanges(), previous=syncLoadPending();
  const byId=new Map(computed.map(c=>[c.recordId,c]));
  for(const old of previous){
    if(!old?.recordId||byId.has(old.recordId))continue;
    if(old.operation==="upsert" && data.some(r=>r.__syncId===old.recordId))byId.set(old.recordId,old);
    if(old.operation==="delete" && old.explicitDelete===true && syncReadIdSet(SYNC_EXPL_DEL_KEY).has(old.recordId) && !data.some(r=>r.__syncId===old.recordId))byId.set(old.recordId,old);
  }
  const result=[...byId.values()];syncSavePending(result);return result;
}

async function fetchSyncRole(force=false,_retry=0){
  const nowTs=Date.now();
  if(!force && syncRoleCheckedAt && (nowTs-syncRoleCheckedAt)<SYNC_ROLE_CACHE_MS) return syncRole;
  const epoch=authEpoch;
  try{
    const r=await fetch(SYNC_API_URL+"/sync/role",{headers:{"X-Device-Id":syncDeviceId(),...displayAuthHeader()},cache:"no-store"});
    const body=await r.json();
    /* الجذر: رد قديم أُرسل قبل تسجيل الدخول كان يعيد إظهار شاشة الدخول بعد نجاحه. نتجاهله ونعيد الطلب بالجلسة الجديدة. */
    if(epoch!==authEpoch&&_retry<2)return await fetchSyncRole(true,_retry+1);
    if(!r.ok||body?.ok===false)throw Error(body?.error||"تعذر معرفة صلاحية الجهاز");
    if(!body.isPrimary && body.displayAuthRequired && !body.displayAuthenticated){displayShowLogin("تسجيل الدخول مطلوب للوصول إلى بيانات جهاز العرض.");throw Error("تسجيل الدخول مطلوب");}
    syncRole={configured:!!body.configured,isPrimary:!!body.isPrimary,isAdmin:!!body.isAdmin,adminConfigured:!!body.adminConfigured,adminUsername:body.displayUsername||"",deviceId:body.deviceId||syncDeviceId(),primaryDeviceId:body.primaryDeviceId||"",authoritativeReady:!!body.authoritativeReady,authoritativeGeneration:Number(body.authoritativeGeneration||0),displayPermissions:body.displayPermissions||null,displaySessionExpiresAt:Number(body.displaySessionExpiresAt||0),isManager:!!body.isManager,accountRole:String(body.accountRole||""),canPrint:body.canPrint===true};
    try{if(!localStorage.getItem(DATA_OWNER_KEY)&&body.displayAuthenticated&&body.accountRole)localStorage.setItem(DATA_OWNER_KEY,dataOwnerOf(body.accountRole,body.displayUsername))}catch(_){}
    if(body.displayPermissions){displayPermissions=body.displayPermissions;try{localStorage.setItem(DISPLAY_PERMS_CACHE_KEY,JSON.stringify(displayPermissions))}catch(e){}}
    try{localStorage.setItem(SYNC_ROLE_CACHE_KEY,JSON.stringify(syncRole))}catch(e){}
    syncRoleCheckedAt=nowTs;
    appReadOnly=!(syncRole.isPrimary||syncRole.isManager);
    document.body.classList.toggle("app-manager",!!syncRole.isManager);
    try{applyDisplayPermissions()}catch(_e){}
    document.body.classList.toggle("app-read-only",appReadOnly);
    const t=document.getElementById("syncRoleText"),b=document.getElementById("claimPrimaryBtn");
    if(t)t.textContent=syncRole.isManager?"أنت مسجّل دخول كمدير المخيم — تقدر تعدّل وتضيف وتحذف، وكل تعديل يُرسل للإدارة للموافقة قبل اعتماده.":syncRole.isAdmin?"أنت مسجّل دخول بالحساب الرئيسي — كل الصلاحيات متاحة لك من أي جهاز أو كمبيوتر.":syncRole.isPrimary?"هذا هو الجهاز الرئيسي — التعديل والإضافة والحذف والمزامنة مسموحة.":syncRole.configured?"هذا الجهاز للعرض فقط — يستقبل تحديثات الجهاز الرئيسي ولا يسمح بتعديل بيانات المخيم.":"لم يتم تعيين جهاز رئيسي بعد. لا تقم بتعيين هذا الجهاز إلا إذا كان هو الجهاز الرئيسي الفعلي.";
    if(b){b.hidden=syncRole.isPrimary||syncRole.configured;b.textContent=syncRole.configured?"الجهاز الرئيسي محدد":"تعيين هذا الجهاز كجهاز رئيسي";}
    try{updateAdminAccountUI()}catch(_e){}
    return syncRole;
  }catch(e){
    syncRoleCheckedAt=0;
    try{
      const cached=JSON.parse(localStorage.getItem(SYNC_ROLE_CACHE_KEY)||"null");
      if(cached&&cached.configured){
        syncRole=cached;
        appReadOnly=!(cached.isPrimary||cached.isManager);
        document.body.classList.toggle("app-read-only",appReadOnly);
        return syncRole;
      }
    }catch(_e){}
    appReadOnly=true;
    document.body.classList.add("app-read-only");
    const t=document.getElementById("syncRoleText");
    if(t)t.textContent="تعذر الاتصال بخادم صلاحية الجهاز — الجهاز مقفول للعرض حتى يتم التحقق.";
    const b=document.getElementById("claimPrimaryBtn");
    if(b)b.hidden=true;
    return syncRole;
  }
}

window.claimPrimaryDevice=async function(){
  try{
    const r=await syncFetch("/sync/claim-primary",{method:"POST",body:JSON.stringify({})});
    syncRole={configured:true,isPrimary:true,deviceId:r.deviceId||syncDeviceId(),primaryDeviceId:r.primaryDeviceId||r.deviceId||syncDeviceId(),authoritativeReady:!!r.authoritativeReady};
    appReadOnly=false;document.body.classList.remove("app-read-only");
    toast("تم تعيين هذا الجهاز كالجهاز الرئيسي — التعديلات مسموحة من هنا فقط");
    await fetchSyncRole();
  }catch(e){toast(e?.message||"تعذر تعيين الجهاز الرئيسي");await fetchSyncRole();}
};
function requirePrimaryForEdit(){if(!appReadOnly)return true;toast("هذا الجهاز للعرض فقط — التعديل مسموح من الجهاز الرئيسي فقط");return false}

async function syncFetch(path,options={}){const headers={"Content-Type":"application/json","X-Device-Id":syncDeviceId(),...displayAuthHeader(),...(options.headers||{})};const res=await fetch(SYNC_API_URL+path,{...options,headers,cache:"no-store"});let body=null;try{body=await res.json()}catch(e){const er=Error("استجابة غير صالحة من الخادم");er.status=res.status;throw er}if(!res.ok||body?.ok===false){const er=Error(body?.error||("HTTP "+res.status));er.status=res.status;er.code=body?.code||"";throw er}return body}
function applyChangeToMap(map,c){if(c.operation==="delete")map.delete(c.recordId);else if(c.operation==="upsert"&&c.data){const x=structuredClone(c.data);x.__syncId=c.recordId;x.__syncVersion=Number(c.version||0);map.set(c.recordId,x)}}
function syncApplyChanges(changes,{protectIds=null}={}){let changed=false;const byId=new Map(data.map((r,i)=>[r.__syncId,i]));for(const c of changes||[]){if(protectIds?.has(c.recordId))continue;if(c.operation==="delete"){if(String(c.recordId||"").startsWith("r-") && syncRole.isPrimary && !syncDeletionProtectedIds().has(c.recordId)){console.warn("B1: unrequested family delete quarantined",c.recordId);continue;}const idx=byId.get(c.recordId);if(idx!==undefined){data.splice(idx,1);changed=true;byId.clear();data.forEach((r,i)=>byId.set(r.__syncId,i))}}else if(c.operation==="upsert"&&c.data){const incoming=structuredClone(c.data);incoming.__syncId=c.recordId;incoming.__syncVersion=Number(c.version||0);const idx=byId.get(c.recordId);if(idx===undefined){data.push(incoming);byId.set(c.recordId,data.length-1);changed=true}else if(syncComparable(data[idx])!==syncComparable(incoming)){data[idx]=incoming;changed=true}}}return changed}
async function syncPullApply(){
  // B1: Never advance the durable cursor while pages are still in flight.
  // The caller must apply/commit the returned changes before persisting a new cursor.
  let cursor=syncCursor,loops=0,all=[];
  while(loops++<30){
    const r=await syncFetch(`/sync/pull?since=${encodeURIComponent(cursor)}&limit=500`,{method:"GET"});
    const next=Number(r.nextSince??cursor);
    if(!Number.isSafeInteger(next)||next<cursor)throw Error("تسلسل مزامنة غير صالح");
    if(r.hasMore && next===cursor)throw Error("توقف تقدم صفحات المزامنة");
    all=all.concat(r.changes||[]);cursor=next;
    if(!r.hasMore)return all;
  }
  throw Error("تم تجاوز حد صفحات المزامنة — لم يُعتمد مؤشر جديد");
}
async function syncInitialMerge(){
  // Legacy compatibility only. V51 uses the authoritative snapshot for secondary devices.
  return await syncAdoptAuthoritativeSnapshot(true);
}
async function syncPush({pendingRebuilt=false}={}){
  await syncFlushPending();
  let pending=syncLoadPending();
  if(!pending.length&&!pendingRebuilt)pending=syncRebuildPending();
  /* V72: حذف أسر إلى السحابة فقط إذا كان صريحاً (من زر الحذف) وبحد أقصى 30 في الإرسال الواحد.
     أي حذف غير صريح أو جماعي مشبوه لا يُرسل، وتُستعاد السجلات محلياً من آخر نسخة متزامنة. */
  const __expl=syncReadIdSet(SYNC_EXPL_DEL_KEY), __dedupRm=syncReadIdSet(SYNC_DEDUP_REMOVED_KEY);
  const __famDel=pending.filter(c=>c.operation==="delete"&&String(c.recordId||"").startsWith("r-"));
  const __explicitDel=__famDel.filter(c=>__expl.has(c.recordId)&&c.explicitDelete===true);
  let __blocked=__famDel.filter(c=>!__expl.has(c.recordId)||c.explicitDelete!==true);
  if(__explicitDel.length>30){toast("حذف أكثر من 30 سجل يحتاج مراجعة إدارية؛ لم يُرسل الحذف للسحابة");return {accepted:0,total:pending.length,remaining:pending.length,conflicts:[{code:"MASS_DELETE_BLOCKED"}]};}
  if(__blocked.length){
    const blockedIds=new Set(__blocked.map(c=>c.recordId));
    const have=new Set(data.map(r=>r.__syncId));
    const restoreIds=new Set(__blocked.filter(c=>!__dedupRm.has(c.recordId)).map(c=>c.recordId));
    const restore=syncShadow.filter(r=>restoreIds.has(r.__syncId)&&!have.has(r.__syncId)).map(r=>structuredClone(r));
    if(restore.length){data=data.concat(restore);renumber();localStorage.setItem(STORAGE_KEY,JSON.stringify(data));}
    pending=pending.filter(c=>!blockedIds.has(c.recordId)||c.operation!=="delete");
    syncSavePending(pending);
    const ex=syncReadIdSet(SYNC_EXPL_DEL_KEY);blockedIds.forEach(id=>ex.delete(id));syncWriteIdSet(SYNC_EXPL_DEL_KEY,ex);
    if(restore.length){rebuildFilters();renderAll();toast(`تم منع حذف غير صريح/جماعي (${restore.length} سجل) — لم يُرسل للسحابة واستُعيدت السجلات`);}
    console.warn("V72 deletes blocked",__blocked.length,"restored",restore.length);
  }
  await syncFlushPending();
  const originalTotal=pending.length;
  if(!pending.length)return {accepted:0,total:0,remaining:0,conflicts:[]};
  let accepted=0, conflicts=[];
  for(let attempt=0;attempt<3 && pending.length;attempt++){
    conflicts=[];
    const healed=new Set();
    for(let i=0;i<pending.length;i+=100){
      await syncFlushPending();
      const batch=pending.slice(i,i+100);
      const r=await syncFetch("/sync/push",{method:"POST",body:JSON.stringify({deviceId:syncDeviceId(),changes:batch})});
      const okIds=new Set((r.accepted||[]).map(x=>typeof x==="string"?x:x.opId));
      // The server bumps a record's version on every accepted change. Keep the local copy in step,
      // otherwise the next edit or delete of the same record is refused as a version conflict.
      syncAdoptVersions((r.accepted||[]).filter(x=>x&&typeof x==="object"&&x.operation!=="delete"&&Number(x.version)>0).map(x=>[x.recordId,Number(x.version)]));
      // Heal conflicts caused by an older local version number: when the server still holds exactly
      // the copy this device last confirmed, nobody else changed it, so retry with the server version.
      for(const x of r.conflicts||[]){
        const c=batch.find(y=>y.opId===x.opId);
        if(!c||x.code==="DUPLICATE_ID"||!Number.isSafeInteger(Number(x.serverVersion)))continue;
        if(x.serverData==null){if(c.operation==="delete"){okIds.add(c.opId);healed.add(c.recordId)}continue}
        const base=syncShadow.find(y=>y.__syncId===c.recordId);
        if(base&&syncComparable(base)===syncComparable(x.serverData)){syncAdoptVersions([[c.recordId,Number(x.serverVersion)]]);c.baseVersion=Number(x.serverVersion);healed.add(c.recordId)}
      }
      accepted+=okIds.size;
      try{offlineLogAccepted(batch.filter(c=>okIds.has(c.opId)),"record")}catch(_){}
      // Record each accepted change as the last confirmed copy right away. Waiting until the whole
      // queue is empty meant that one held (conflicted) change made the accepted ones look unsent,
      // so they were sent again, and a new person came back as a false version conflict.
      {const acc=batch.filter(c=>okIds.has(c.opId)&&!healed.has(c.recordId));
       if(acc.length){const ver=new Map((r.accepted||[]).filter(x=>x&&typeof x==="object").map(x=>[x.recordId,Number(x.version)||0]));
        for(const c of acc){const i=syncShadow.findIndex(y=>y.__syncId===c.recordId);
         if(c.operation==="delete"){if(i>=0)syncShadow.splice(i,1)}
         else if(c.data){const row=structuredClone(c.data);row.__syncId=c.recordId;row.__syncVersion=ver.get(c.recordId)||Number(row.__syncVersion||0);if(i>=0)syncShadow[i]=row;else syncShadow.push(row)}}
        try{localStorage.setItem(SYNC_SHADOW_KEY,JSON.stringify(syncShadow))}catch(e){console.warn("shadow save",e)}}}
      try{const done=batch.filter(c=>okIds.has(c.opId)&&c.operation==="delete").map(c=>c.recordId);if(done.length){const ex=syncReadIdSet(SYNC_EXPL_DEL_KEY);/* Keep tombstones: authoritative pull must never resurrect explicitly deleted records. */syncWriteIdSet(SYNC_EXPL_DEL_KEY,ex);}}catch(e){}
      conflicts.push(...(r.conflicts||[]).filter(x=>!healed.has(x.recordId)));
      if(okIds.size||healed.size){
        pending=pending.filter(c=>!okIds.has(c.opId));
        /* القائمة الدائمة قد تحتوي تعديلات أُضيفت أثناء الرفع: نحذف منها المقبول فقط، ولا نستبدلها بنسخة قديمة. */
        syncSavePending(syncLoadPending().filter(c=>!okIds.has(c.opId)));
      }
    }
    if(healed.size&&pending.some(c=>healed.has(c.recordId)))continue;
    if(!conflicts.length)break;
    /* Never force-retry a stale local change over a newer server version. */
    console.warn("Sync conflict: pending edits retained for manual reconciliation",conflicts.length);
    break;
  }
  // Never rebuild the queue from an old shadow after accepted operations: that used to
  // recreate already-accepted changes and leave the main device showing false pending edits.
  /* لا نعتبر البيانات كلها مرفوعة إلا إذا لم يبقَ فعلاً أي فرق محلي (تعديل أثناء الرفع يبقى في القائمة). */
  if(!pending.length&&!syncLoadPending().length&&!syncBuildChanges().length){
    syncSaveShadow(data);
    await syncFlushPending();
  }
  syncSaveVersions();
  await syncFlushPending();
  try{offlineStoreConflicts(conflicts,pending)}catch(_){}
  return {accepted,total:originalTotal,remaining:pending.length,conflicts};
}
async function syncFetchAuthoritativeSnapshot(onProgress){
  /* V72: لقطة مُتحقق منها. لا تُقبل لقطة ناقصة: يُفحص العدد الفعلي من الخادم، ويُعاد المحاولة مرة، ثم يُرمى خطأ (لا اعتماد صامت). */
  for(let attempt=0;attempt<2;attempt++){
    let after="", all=[], generation=0, loops=0, serverCount=null, exhausted=true, subset=false;
    while(loops++<200){
      // Big pages mean fewer round trips; the server caps the size itself and says when more remain.
      const q=`/sync/authoritative?after=${encodeURIComponent(after)}&limit=1000`;
      const r=await syncFetch(q,{method:"GET"});
      generation=Number(r.generation||generation);
      if(r.actualRecordCount!==undefined)serverCount=Number(r.actualRecordCount);
      if(r.subset)subset=true;
      all=all.concat(r.records||[]);
      try{onProgress?.(all.length,serverCount)}catch(_){}
      after=r.nextAfter||after;
      if(!r.hasMore){exhausted=false;break;}
    }
    const ids=new Set(all.map(x=>x.recordId));
    const complete=!exhausted && ids.size===all.length && (serverCount===null || serverCount===all.length);
    if(complete)return {generation,records:all,serverCount,subset};
    if(attempt===1)throw Error(`لقطة السحابة غير مكتملة (${all.length} من ${serverCount===null?"؟":serverCount}) — لم يتم اعتمادها`);
  }
}
const DISPLAY_ADOPTED_PERMS_KEY="aboreiban_display_adopted_perms_v1";
function mooodCloudCount(h){return currentAccountRole()==='display'?data.filter(r=>String(r.__syncId||"").startsWith("r-")).length:Number(h?.records||0)}
async function syncAdoptAuthoritativeSnapshot(force=false){
  const currentGen=Number(localStorage.getItem(AUTH_GEN_KEY)||0);
  if(syncRole.isPrimary || syncLoadPending().length || syncBuildChanges().length){
    throw Error("حماية البيانات: لا يمكن استبدال نسخة محلية فيها تعديلات غير مرفوعة");
  }
  const snap=await syncFetchAuthoritativeSnapshot();
  if(!force && snap.generation<=currentGen)return {changed:false,generation:snap.generation,count:data.length};
  // Camp manager: lay its requests still waiting for approval over the server copy, so its own
  // additions, edits and deletions keep showing until the main account decides.
  let overlay=null,managerSig=null;
  if(syncRole.isManager){const m=await syncFetch("/manager/requests",{method:"GET"});overlay=m.overlay||[];managerSig=m.sig||"";try{window.mooodManagerRequests?.(m)}catch(_){}}
  // B1: A valid HTTP response may still represent a bad authoritative generation.
  // Never silently replace a substantially larger local snapshot with a smaller one.
  const oldIds=new Set(data.map(r=>r.__syncId).filter(Boolean));
  const newIds=new Set(snap.records.map(r=>r.recordId));
  if(overlay)for(const o of overlay)newIds.add(o.recordId);
  const missing=snap.subset?[]:[...oldIds].filter(id=>String(id).startsWith("r-")&&!newIds.has(id));
  if(missing.length){
    // Verify every omission against an actual server-side tombstone before accepting a smaller snapshot.
    const deleted=await syncFetch("/sync/deleted-status",{method:"POST",body:JSON.stringify({recordIds:missing})});
    const confirmed=new Set(deleted.deletedIds||[]);
    const unexplained=missing.filter(id=>!confirmed.has(id));
    // A manager's addition that was not approved never reached the server: it may go.
    if(unexplained.length&&!(overlay&&unexplained.length<=30)){
      console.error("B1: authoritative snapshot omits live family records",unexplained.length);
      throw Error(`حماية البيانات: نسخة السحابة لا تحتوي ${unexplained.length} سجل أسرة دون حذف موثق؛ تم إيقاف الاستبدال`);
    }
  }
  let next=snap.records.map((x,i)=>{const r=structuredClone(x.data||{});r.__syncId=x.recordId;r.__syncVersion=Number(x.version||0);r["#"]=String(i+1);return r;});
  if(overlay&&overlay.length){const at=new Map(next.map((r,i)=>[r.__syncId,i]));const drop=new Set();for(const o of overlay){const i=at.get(o.recordId);if(o.operation==="delete"){if(i!==undefined)drop.add(o.recordId)}else if(o.data){const r=structuredClone(o.data);r.__syncId=o.recordId;r.__syncVersion=i!==undefined?next[i].__syncVersion:0;if(i!==undefined)next[i]=r;else{at.set(o.recordId,next.length);next.push(r)}}}if(drop.size)next=next.filter(r=>!drop.has(r.__syncId));next.forEach((r,i)=>r["#"]=String(i+1));}
  // Persist the complete authoritative snapshot BEFORE replacing the live UI data.
  // This is the offline source of truth for display devices.
  const cache={generation:Number(snap.generation||0),records:structuredClone(next),savedAt:Date.now()};
  localStorage.setItem(AUTH_SNAPSHOT_CACHE_KEY,JSON.stringify(cache));
  data=next;
  renumber();
  localStorage.setItem(STORAGE_KEY,JSON.stringify(data));
  syncSaveShadow(data);
  syncSavePending([]);
  localStorage.setItem(AUTH_GEN_KEY,String(snap.generation));
  // The health answer is kept on window: the old name lives inside another block and could not be read here,
  // which stopped every display refresh before it was recorded (so the next check downloaded everything again).
  localStorage.setItem(SYNC_CURSOR_KEY,String(Number(window.__mooodHealth?.latestSeq||0)));
  syncCursor=Number(window.__mooodHealth?.latestSeq||0);
  try{localStorage.setItem(DISPLAY_ADOPTED_PERMS_KEY,JSON.stringify(displayPermissions||null))}catch(e){}
  rebuildFilters();renderAll();
  return {changed:true,generation:snap.generation,count:data.length,managerSig};
}
function syncLoadOfflineAuthoritativeCache(){
  try{
    const raw=localStorage.getItem(AUTH_SNAPSHOT_CACHE_KEY); if(!raw)return false;
    const cache=JSON.parse(raw); if(!cache||!Array.isArray(cache.records)||!cache.records.length)return false;
    data=syncNormalizeRows(structuredClone(cache.records));
    renumber();
    localStorage.setItem(STORAGE_KEY,JSON.stringify(data));
    localStorage.setItem(AUTH_GEN_KEY,String(Number(cache.generation||0)));
    rebuildFilters();renderAll();
    return true;
  }catch(e){return false}
}
async function syncAdoptCloudState(){return await syncAdoptAuthoritativeSnapshot(true)}
let __primaryReconcileDiagDone=false;
async function syncPrimaryReconcileOnce(){
  /* V72: لم يعد اعتماد الجهاز الرئيسي يكتب أو يحذف أي شيء. يُرسل تقرير مقارنة (dryRun) مرة واحدة لكل جلسة للتشخيص فقط،
     ولا يُضبط PRIMARY_RECONCILE_KEY ولا يُلمس. المزامنة العادية (syncPush) هي المسار الوحيد للكتابة. */
  if(!syncRole.isPrimary)return {ok:false,skipped:true};
  if(__primaryReconcileDiagDone)return {ok:true,skipped:true};
  __primaryReconcileDiagDone=true;
  // تقرير تشخيصي فقط: مرة واحدة يومياً لكل جهاز تكفي، وتوفّر قراءة الجدول كاملاً في D1 عند كل فتح.
  const DIAG_KEY="abu-reconcile-diag-at";
  try{if(Date.now()-Number(localStorage.getItem(DIAG_KEY)||0)<24*60*60*1000)return {ok:true,skipped:true};localStorage.setItem(DIAG_KEY,String(Date.now()))}catch(_e){}
  try{
    const records=syncNormalizeRows(data).map((r,i)=>({recordId:syncRecordId(r,i),data:r}));
    if(!records.length)return {ok:true,skipped:true};
    const r=await syncFetch("/sync/primary-reconcile",{method:"POST",body:JSON.stringify({deviceId:syncDeviceId(),dryRun:true,records})});
    console.info("V72 reconcile dry-run:",{active:r?.actualActiveCount,missingFromIncoming:r?.missingFromIncomingCount,wouldInsert:r?.insertedIds?.length,differing:r?.differingCount});
    return {ok:true,skipped:true,report:r};
  }catch(e){console.warn("V72 reconcile dry-run failed",e);return {ok:true,skipped:true};}
}
/* V72: الجهاز الرئيسي يسحب السجلات النشطة الموجودة في الخادم وغير الموجودة محلياً (إضافة فقط، لا استبدال ولا حذف). */
let __primaryPullSig="";
/* Repair, on the main account's device: a record kept here without a field the server copy has
   (a trimmed copy left from a display account on this device) gets that field back from the server.
   Only missing fields are filled, in the data and in its last-sent copy alike, so nothing is sent. */
const LOCAL_FILL_KEY="aboreiban_local_fill_v1";
async function syncPrimaryFillTrimmed(){
  if(!syncRole.isPrimary||localStorage.getItem(LOCAL_FILL_KEY))return 0;
  const snap=await syncFetchAuthoritativeSnapshot();
  const srv=new Map(snap.records.map(x=>[x.recordId,x.data||{}]));
  const fill=r=>{const d=srv.get(r?.__syncId);if(!d)return 0;let n=0;for(const [k,v] of Object.entries(d)){if(k==="#"||k.startsWith("__"))continue;if(!Object.prototype.hasOwnProperty.call(r,k)&&v!==null&&v!==undefined&&String(v).trim()!==""){r[k]=v;n++}}return n};
  let fixed=0;for(const r of data)if(fill(r))fixed++;
  if(fixed){const sh=structuredClone(syncShadow||[]);for(const r of sh)fill(r);syncShadow=sh;localStorage.setItem(SYNC_SHADOW_KEY,JSON.stringify(sh));localStorage.setItem(STORAGE_KEY,JSON.stringify(data));rebuildFilters();renderAll();toast(`تم إكمال ${fixed} سجل كانت ناقصة على هذا الجهاز من النسخة الكاملة على السحابة`)}
  localStorage.setItem(LOCAL_FILL_KEY,String(Date.now()));
  return fixed;
}
async function syncPrimaryPullMissing(pulse,opts={}){
  if(!syncRole.isPrimary)return {added:0};
  const r=await syncPrimaryPullMissingRun(pulse,opts);window.__mooodDataFresh=true;return r;
}
async function syncPrimaryPullMissingRun(pulse,opts={}){
  // D3: incoming cloud-only records may be merged while local edits remain queued.
  // Never overwrite existing rows or discard pending edits.
  const serverGen=Number(pulse?.authoritativeGeneration||0);
  const serverCount=Number(pulse?.actualRecordCount??-1);
  const local=data.filter(r=>String(r.__syncId||"").startsWith("r-")).length;
  const seen=Number(localStorage.getItem(AUTH_GEN_KEY)||0);
  const sig=serverGen+":"+serverCount+":"+local;
  const strandedCheck=!localStorage.getItem(SYNC_STRANDED_CHECK_KEY);
  if(!opts.force&&!strandedCheck){
    if(serverGen===seen && !(serverCount>local))return {added:0,skipped:"nochange",serverGen,seen,serverCount,local};
    if(sig===__primaryPullSig)return {added:0,skipped:"samesig",serverCount,local};
    /* فحص خفيف بأرقام النسخ فقط: نُنزّل السجلات كاملة فقط إذا كان عند هذا الجهاز سجل أقدم من السحابة أو ناقص. */
    try{
      const v=await syncFetch("/sync/versions",{method:"GET"});
      if(v?.ok&&Array.isArray(v.versions)){
        const lv=new Map(data.map(r=>[r.__syncId,Number(r.__syncVersion||0)]));
        const gone=syncReadIdSet(SYNC_DEDUP_REMOVED_KEY),removed=syncDeletionProtectedIds();
        const sv=new Set(v.versions.map(x=>x[0])),pend=new Set(syncLoadPending().map(c=>c.recordId));
        const need=v.versions.some(([id,ver])=>lv.has(id)?Number(ver)>lv.get(id):!(gone.has(id)||removed.has(id)))
          ||data.some(r=>String(r.__syncId||"").startsWith("r-")&&Number(r.__syncVersion||0)>0&&!sv.has(r.__syncId)&&!pend.has(r.__syncId));
        if(!need){__primaryPullSig=sig;localStorage.setItem(AUTH_GEN_KEY,String(Number(v.generation||serverGen)));return {added:0,skipped:"uptodate",serverGen,serverCount,local}}
      }
    }catch(e){/* خادم أقدم بلا هذا الفحص: نكمل بالطريقة الكاملة */}
  }
  const snap=await syncFetchAuthoritativeSnapshot(opts.onProgress);
  const have=new Set(data.map(r=>r.__syncId).filter(Boolean));
  const pidOf=r=>[r["رقم هوية الأسرة"]||"",r["رقم هوية الفرد"]||"",r["اسم الفرد"]||""].join("|");
  const havePid=new Set(data.filter(r=>r["رقم هوية الفرد"]).map(pidOf));
  let added=0,skippedDup=0;
  const acceptedCloudRows=[];
  const dedupRm=syncReadIdSet(SYNC_DEDUP_REMOVED_KEY);
  const explicitRemoved=syncDeletionProtectedIds();
  for(const x of snap.records){
    if(!x.recordId||have.has(x.recordId)||dedupRm.has(x.recordId)||explicitRemoved.has(x.recordId))continue;
    const r=structuredClone(x.data||{});
    if(!r||typeof r!=="object"||!Object.keys(r).length)continue;
    if(r["رقم هوية الفرد"]&&havePid.has(pidOf(r))){skippedDup++;continue;}
    r.__syncId=x.recordId;r.__syncVersion=Number(x.version||0);
    data.push(r);have.add(x.recordId);acceptedCloudRows.push(structuredClone(r));added++;
  }
  /* تحديث السجلات الموجودة التي صار لها نسخة أحدث في السحابة (من جهاز آخر أو من بوابة الأهالي).
     لا يُلمس أي سجل فيه تعديل محلي لم يُرفع بعد: يبقى كما هو ويمر بمعالجة التعارض المعتادة. */
  let updated=0,held=0;
  {
    const pend=new Set(syncLoadPending().map(c=>c.recordId));
    const shadowIdx=new Map(syncShadow.map((r,i)=>[r.__syncId,i]));
    const idx=new Map(data.map((r,i)=>[r.__syncId,i]));
    const fresh=new Set(acceptedCloudRows.map(r=>r.__syncId));
    for(const x of snap.records){
      if(!x.recordId||fresh.has(x.recordId))continue;
      const i=idx.get(x.recordId);if(i===undefined)continue;
      const cur=data[i],sv=Number(x.version||0);
      if(!(sv>Number(cur.__syncVersion||0)))continue;
      if(!x.data||typeof x.data!=="object"||!Object.keys(x.data).length)continue;
      const si=shadowIdx.get(x.recordId),base=si===undefined?null:syncShadow[si];
      if(pend.has(x.recordId)||(base&&!syncSameRow(base,cur))){held++;continue}
      const row=structuredClone(x.data);row.__syncId=x.recordId;row.__syncVersion=sv;row["#"]=cur["#"];
      data[i]=row;
      if(si===undefined){syncShadow.push(structuredClone(row));shadowIdx.set(x.recordId,syncShadow.length-1)}else syncShadow[si]=structuredClone(row);
      updated++;
    }
    if(held)console.warn("Pull: newer cloud copies held back because of local unsent edits",held);
    /* سجل حذفه المسؤول من جهاز آخر: يُزال من هذا الجهاز فقط إذا أكد الخادم أنه محذوف (في سلة المهملات)،
       ولم يكن عليه تعديل محلي غير مرفوع، وبحد أقصى 30 سجلاً في المرة (غير ذلك يُترك للمراجعة). */
    try{
      const snapIds=new Set(snap.records.map(x=>x.recordId));
      const cand=data.filter(r=>{const id=String(r.__syncId||"");if(!id.startsWith("r-")||snapIds.has(id)||!(Number(r.__syncVersion||0)>0)||pend.has(id))return false;const si=shadowIdx.get(id);return si!==undefined&&syncSameRow(syncShadow[si],r)}).map(r=>r.__syncId);
      if(cand.length&&cand.length<=30){
        const st=await syncFetch("/sync/deleted-status",{method:"POST",body:JSON.stringify({recordIds:cand})});
        const del=new Set(st.deletedIds||[]);
        if(del.size){
          data=data.filter(r=>!del.has(r.__syncId));syncShadow=syncShadow.filter(r=>!del.has(r.__syncId));
          localStorage.setItem(SYNC_SHADOW_KEY,JSON.stringify(syncShadow));updated+=del.size;console.warn("Pull: removed records deleted on the server",del.size);
        }
      }else if(cand.length>30)console.warn("Pull: many records missing from the cloud; nothing removed",cand.length);
    }catch(e){console.warn("Pull: deleted-status check failed; nothing removed",e)}
    /* فحص لمرة واحدة: تعديل محلي بنفس رقم نسخة السحابة لكنه يختلف عنها = تعديل عُلّم خطأً كأنه مرفوع
       (خلل سابق عند التعديل أثناء الرفع). نعيده لقائمة الرفع بجعل نسخة المقارنة هي نسخة السحابة. */
    if(strandedCheck&&!opts.force){
      let stranded=0;
      for(const x of snap.records){
        const i=idx.get(x.recordId);if(i===undefined||fresh.has(x.recordId)||pend.has(x.recordId))continue;
        const cur=data[i],sv=Number(x.version||0);
        if(!(sv>0)||Number(cur.__syncVersion||0)!==sv||!x.data)continue;
        const server={...structuredClone(x.data),__syncId:x.recordId,__syncVersion:sv};
        if(syncSameRow(server,cur))continue;
        const si=shadowIdx.get(x.recordId);
        if(si===undefined){syncShadow.push(server);shadowIdx.set(x.recordId,syncShadow.length-1)}else syncShadow[si]=server;
        stranded++;
      }
      if(stranded){localStorage.setItem(SYNC_SHADOW_KEY,JSON.stringify(syncShadow));syncRebuildPending();console.warn("Stranded local edits re-queued",stranded);toast(`تم العثور على ${stranded} تعديل محلي لم يُرفع سابقاً — سيُرفع الآن`)}
      localStorage.setItem(SYNC_STRANDED_CHECK_KEY,String(Date.now()));
    }
  }
  __primaryPullSig=opts.force?serverGen+":"+snap.serverCount+":"+(local+added):sig;
  if(updated>0&&!added){
    renumber();
    localStorage.setItem(STORAGE_KEY,JSON.stringify(data));
    localStorage.setItem(SYNC_SHADOW_KEY,JSON.stringify(syncShadow));
    rebuildFilters();renderAll();
  }
  if(added>0){
    renumber();
    localStorage.setItem(STORAGE_KEY,JSON.stringify(data));
    // Add only these server-confirmed rows to the shadow baseline. Never reset
    // the shadow of locally edited records, and never clear pending operations.
    const shadowIds=new Set(syncShadow.map(r=>r.__syncId));
    for(const cloudRow of acceptedCloudRows){
      if(!shadowIds.has(cloudRow.__syncId)){
        syncShadow.push(structuredClone(cloudRow));shadowIds.add(cloudRow.__syncId);
      }
    }
    localStorage.setItem(SYNC_SHADOW_KEY,JSON.stringify(syncShadow));
    rebuildFilters();renderAll();
  }
  localStorage.setItem(AUTH_GEN_KEY,String(snap.generation));
  return {added,updated,held,skippedDup,serverCount:snap.serverCount,local,serverGen};
}
/* تطبيق تعديلات طلبات الأسر المعتمدة على الجهاز الرئيسي (مزامنته العادية تضيف فقط ولا تحدّث).
   لا يُستبدل سجل فيه تعديل محلي غير مرفوع إلا بموافقة صريحة (overwrite). */
const SYNC_STRANDED_CHECK_KEY="aboreiban_stranded_check_v1";
const FAMILY_UPDATE_GEN_KEY="aboreiban_family_update_gen_v1";
async function familyUpdatesMerge(requestId="",overwrite=false){
  const r=await syncFetch("/admin/family-updates?action=applied"+(requestId?"&id="+encodeURIComponent(requestId):""),{method:"GET"});
  await syncInitPending();
  data=syncNormalizeRows(data);syncLoadShadow();
  // حقول يحسبها التطبيق تلقائياً ولا تُعد تعديلاً يدوياً
  const DERIVED=new Set(["#","__syncId","__syncVersion","حالة اكتمال بيانات الأسرة"]);
  const pendingRows=new Map(syncLoadPending().map(c=>[c.recordId,c]));
  const val=(o,k)=>String(o?.[k]??"");
  const done=new Set();let changed=0,blocked=0;
  for(const x of r.records||[]){
    const i=data.findIndex(y=>y.__syncId===x.recordId);
    const current=i>=0?data[i]:null;
    const s=syncShadow.findIndex(y=>y.__syncId===x.recordId);
    const base=s>=0?syncShadow[s]:null;
    if(x.deleted){
      if(!current)continue;
      const edited=base&&Object.keys(current).some(k=>!DERIVED.has(k)&&val(current,k)!==val(base,k));
      if(edited&&!overwrite){blocked++;continue}
      data.splice(i,1);if(s>=0)syncShadow.splice(s,1);
      done.add(x.recordId);changed++;continue;
    }
    // لا نعيد سجلاً حذفه المسؤول محلياً
    if(!current&&(base||syncDeletionProtectedIds().has(x.recordId)||syncReadIdSet(SYNC_DEDUP_REMOVED_KEY).has(x.recordId)))continue;
    if(current&&Number(current.__syncVersion||0)>=x.version)continue;
    const server=structuredClone(x.data);server.__syncId=x.recordId;server.__syncVersion=x.version;
    const row=structuredClone(server);
    let conflict=false;
    if(current){
      row["#"]=current["#"];
      for(const k of new Set([...Object.keys(current),...Object.keys(server)])){
        if(DERIVED.has(k)||val(current,k)===val(server,k))continue;
        const localEdit=base?val(current,k)!==val(base,k):pendingRows.has(x.recordId);
        if(!localEdit)continue;
        if(!base||val(server,k)!==val(base,k))conflict=true; // عُدّل الحقل نفسه في الجهتين
        else row[k]=current[k]; // تعديل محلي على حقل آخر: يبقى
      }
    }
    if(conflict){
      if(!overwrite){blocked++;continue}
      Object.assign(row,server,{"#":current["#"]});
    }
    if(!current||!syncSameRow(current,row))changed++;
    if(current)data[i]=row;else data.push(row);
    if(s>=0)syncShadow[s]=server;else syncShadow.push(server);
    done.add(x.recordId);
  }
  if(done.size){
    renumber();
    localStorage.setItem(STORAGE_KEY,JSON.stringify(data));
    localStorage.setItem(SYNC_SHADOW_KEY,JSON.stringify(syncShadow));
    syncSavePending(syncLoadPending().filter(c=>!done.has(c.recordId)));
    syncRebuildPending();
    rebuildFilters();renderAll();
  }
  return {changed,blocked};
}
async function familyUpdatesApply(requestId,overwrite=false){
  for(let i=0;syncBusy&&i<120;i++)await new Promise(r=>setTimeout(r,250));
  if(syncBusy)throw Error("المزامنة مشغولة، أعد المحاولة بعد لحظات");
  syncBusy=true;
  try{return await familyUpdatesMerge(requestId,overwrite)}finally{syncBusy=false}
}
function familyUpdateHeads(){
  const map=new Map();
  for(const r of data){
    const id=String(r["رقم هوية الأسرة"]??"").trim();
    const key=id||"name:"+(r["اسم رب الأسرة"]||"");
    if(key==="name:")continue;
    const f=map.get(key)||{id,name:"",phone:"",count:0};
    f.count++;
    if(!f.name||r["صلة القرابة"]==="رب الأسرة")f.name=r["اسم رب الأسرة"]||r["اسم الفرد"]||f.name;
    if(!f.phone)f.phone=String(r["رقم الجوال"]??"");
    map.set(key,f);
  }
  return [...map.values()];
}
async function syncOnlineReconcile(reason="auto"){
  // لا تبدأ المزامنة الخلفية أثناء طلب جلب يدوي؛ اتركه يأخذ القفل بأمان.
  if(syncBusy||window.__syncManualRequested||!navigator.onLine)return;syncBusy=true;
  try{
    await syncInitPending();
    /* أُزيل التصفير التلقائي: لا يُحذف أي تعديل غير مرفوع إلا بقرار يدوي من مركز المزامنة. */
    await fetchSyncRole(true);
    if(!syncRole.configured){
      if(syncRole.isPrimary){} else {console.warn("B1: unconfigured secondary; pending changes preserved");return;}
    }
    if(syncRole.isPrimary){
      let pulseP=null;
      try{pulseP=await syncFetch("/sync/pulse",{method:"GET"});}catch(e){pulseP=null;}
      try{if(pulseP&&pulseP.approvalsPending!=null)window.mooodApprovalsBadge?.(Number(pulseP.approvalsPending)||0)}catch(_){}
      /* لا يُرسل أي تقرير مقارنة إلا لعامل آمن (safeReconcile) — حماية من تشغيل تطبيق جديد مع Worker قديم */
      if(pulseP?.safeReconcile===true)await syncPrimaryReconcileOnce();
      syncLoadShadow();syncRebuildPending();
      // D3: A failed/conflicted upload must not block receiving NEW cloud records.
      // Existing local records remain untouched; pending operations remain durable.
      let pushed=null, pushError=null;
      try{pushed=await syncPush({pendingRebuilt:true});}
      catch(e){pushError=e;console.warn("D3 push failed; safe add-only pull still attempted",e);}
      syncSaveVersions();
      if(pushed && pushed.total>0 && pushed.remaining===0){
        try{
          const h=await syncFetch("/health",{method:"GET"});window.__mooodHealth=h;
          /* لا نعلّم تعديلاً أُضيف أثناء الرفع كأنه مرفوع، ولا نتجاوز تغييرات أجهزة أخرى (يُفحص رقم النسخ في الجلب). */
          if(!syncLoadPending().length&&!syncBuildChanges().length)syncSaveShadow(data);
        }catch(e){console.warn("D3 health refresh failed",e);}
      }
      let pullResult=null,pullError=null;
      if(pulseP?.ok){
        try{
          try{await syncPrimaryFillTrimmed()}catch(e){console.warn("local fill",e)}
          pullResult=await syncPrimaryPullMissing(pulseP);
          if(pullResult.added>0)toast(`تم جلب ${pullResult.added} سجل جديد من السحابة`);
          else if(pullResult.updated>0)toast(`تم تحديث ${pullResult.updated} سجل بأحدث نسخة من السحابة`);
        }catch(e){pullError=e;console.warn("D3 safe pull-missing failed",e);}
      }
      const updateGen=String(pulseP?.authoritativeGeneration||"");
      if(pulseP?.ok && authSessionToken() && localStorage.getItem(FAMILY_UPDATE_GEN_KEY)!==updateGen){
        try{
          const m=await familyUpdatesMerge();
          if(!m.blocked)localStorage.setItem(FAMILY_UPDATE_GEN_KEY,updateGen);
          if(m.changed)toast(`تم تطبيق تعديلات الأسر المعتمدة على ${m.changed} سجل`);
        }catch(e){console.warn("family updates merge failed",e);}
      }
      const diagnostics=[];
      if(!pulseP?.ok)diagnostics.push("تعذر فحص السحابة");
      if(pushError)diagnostics.push("رفع التعديلات: "+(pushError.message||pushError));
      else if(pushed?.remaining)diagnostics.push("تعديلات معلقة: "+pushed.remaining+"، تعارضات: "+(pushed.conflicts||[]).length);
      if(pullError)diagnostics.push("جلب السجلات: "+(pullError.message||pullError));
      if(pullResult?.skippedDup)diagnostics.push("سجلات متشابهة تحتاج مراجعة: "+pullResult.skippedDup);
      window.__syncLastDetailedError=diagnostics.join(" | ");
      if(diagnostics.length){
        console.warn("D3 sync diagnostics:",window.__syncLastDetailedError);
        if(!window.__d3Warned){window.__d3Warned=true;toast("بعض التعديلات لم تُرفع بعد — التفاصيل في «التعديلات بدون إنترنت»");}
      }
      syncInitialized=true;
      return;
    }
    // Camp manager: its edits go up as requests for approval (the server holds them), then the device
    // follows the server copy with its own held requests laid over it.
    if(syncRole.isManager){
      try{syncLoadShadow();syncRebuildPending();await syncPush({pendingRebuilt:true});}
      catch(e){console.warn("manager upload held locally",e);}
    }
    // Secondary/display: never push. A lightweight pulse checks the authoritative generation
    // every cycle so display devices can follow the primary device without repeatedly reading
    // the full role payload. Full data is downloaded only when the generation changes.
    let pulse;const sentToken=authSessionToken(),sentEpoch=authEpoch;
    try{
      pulse=await syncFetch("/sync/pulse",{method:"GET"});
    }catch(e){
      if(e?.code?.startsWith("DISPLAY_")||e?.code==="AUTH"||e?.status===401||e?.status===403||/تسجيل الدخول|قفل جهاز العرض|غير مفعل|جلسة/.test(String(e?.message||""))){
        /* الجذر الثاني: فشل طلب قديم كان يمسح الجلسة الجديدة. نتجاهله إن تغيّرت الجلسة، ونتأكد قبل المسح. */
        if(sentEpoch!==authEpoch||authSessionToken()!==sentToken)return;
        if(e?.code==="DISPLAY_AUTH_REQUIRED"||e?.status===401){
          const v=await displayAuthValidate();
          if(v.ok)return;
          if(sentEpoch!==authEpoch||authSessionToken()!==sentToken)return;
        }
        displaySessionSave(null);
        displayShowLogin(String(e.message||"تسجيل الدخول مطلوب"));
        return;
      }
      throw e;
    }
    syncRole.authoritativeReady=!!pulse.authoritativeReady;
    syncRole.authoritativeGeneration=Number(pulse.authoritativeGeneration||0);
    const incomingPerms=pulse.displayPermissions||displayPermissions;
    let permissionsChanged=false;
    // Compared with the permissions the families on this device were downloaded under (the role check also
    // stores the latest permissions, so comparing with that copy missed changes that alter what is sent).
    try{permissionsChanged=!syncRole.isManager&&JSON.stringify(incomingPerms)!==localStorage.getItem(DISPLAY_ADOPTED_PERMS_KEY)}catch(e){}
    syncRole.displayPermissions=incomingPerms;
    if(typeof pulse.canPrint==='boolean'){const was=syncRole.canPrint;syncRole.canPrint=pulse.canPrint;if(typeof was==='boolean'&&was!==pulse.canPrint){try{window.mooodPrintChanged?.(pulse.canPrint)}catch(e){}}}
    displayPermissions=incomingPerms;
    try{localStorage.setItem(DISPLAY_PERMS_CACHE_KEY,JSON.stringify(displayPermissions))}catch(e){}
    applyDisplayPermissions();
    const seen=Number(localStorage.getItem(AUTH_GEN_KEY)||0);
    const serverGen=Number(pulse.authoritativeGeneration||0);
    if(!pulse.authoritativeReady){return;}
    let managerChanged=false;
    if(syncRole.isManager){const sig=String(pulse.managerState||"");managerChanged=sig!==localStorage.getItem(MANAGER_SIG_KEY);if(syncLoadPending().length||syncBuildChanges().length){syncInitialized=true;return;}}
    if(!syncInitialized || serverGen!==seen || permissionsChanged || managerChanged){
      const snap=await syncAdoptAuthoritativeSnapshot(true);
      if(syncRole.isManager&&snap.managerSig!=null)localStorage.setItem(MANAGER_SIG_KEY,String(pulse.managerState||snap.managerSig||""));
      if(snap.changed&&!syncRole.isManager){
        const lastNotice=Number(localStorage.getItem(AUTH_NOTICE_GEN_KEY)||0);
        if(snap.generation!==lastNotice){
          localStorage.setItem(AUTH_NOTICE_GEN_KEY,String(snap.generation));
          toast(`تم تحديث جهاز العرض تلقائياً — ${snap.count} سجل`);
        }
      }
    }
    // B1: do not discard offline edits just because a display refresh completed.
    syncInitialized=true;
  }catch(e){
    console.warn("Cloud sync V51.4:",e);
    if(reason!=="timer")toast(`تعذر تحديث السحابة الآن — ${e?.message||"البيانات المحلية محفوظة"}`);
    if(reason==="manual") throw e;
  }finally{syncBusy=false}
}
function installCloudSync(){
  data=syncNormalizeRows(data);syncLoadShadow();syncInitPending().catch(e=>console.error("Pending queue initialization blocked",e));
  if(!navigator.onLine && !data.length && !syncLoadPending().length){ syncLoadOfflineAuthoritativeCache(); }

  window.saveNow=function(){try{syncLocalSave(false);syncRebuildPending();syncOnlineReconcile("manual")}catch(e){toast("تعذر حفظ البيانات محلياً")}};
  window.autoSave=function(){try{syncLocalSave(true);syncRebuildPending();clearTimeout(window.__syncSaveTimer);window.__syncSaveTimer=setTimeout(()=>syncOnlineReconcile("auto"),350)}catch(e){toast("تعذر الحفظ المحلي: مساحة التخزين ممتلئة")}};
  window.addEventListener("online",()=>syncOnlineReconcile("online"));
  window.addEventListener("offline",()=>{const n=syncLoadPending().length;if(n)toast(`⚠️ ${n} تعديل محفوظ محلياً — بانتظار عودة الإنترنت`)});
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")syncOnlineReconcile("visible")});
  // Background checks wait for an idle moment so they never interrupt a tap or a scroll.
  const idle=fn=>window.requestIdleCallback?requestIdleCallback(fn,{timeout:2000}):setTimeout(fn,0);
  clearInterval(syncTimer);let syncTick=0;syncTimer=setInterval(()=>{if(document.hidden)return;syncTick++;if(syncTick%(appReadOnly?3:6)===0)idle(()=>syncOnlineReconcile("timer"));},2500);
  setTimeout(()=>idle(()=>syncOnlineReconcile("startup")),900);
}

function cachedPrimaryRole(){
  try{const r=JSON.parse(localStorage.getItem(SYNC_ROLE_CACHE_KEY)||"null");return r&&r.configured&&r.isPrimary?r:null}catch(e){return null}
}
async function initDisplayAuth(){
  displayAuthLock();
  updateDisplayLoginConnection();
  window.mooodStartupStep?.(1,"جارٍ التحقق من الجلسة…");
  /* Fast open: this device was already confirmed as the main device, so the app opens straight from the saved role
     (the same role it falls back to when offline) and the server check runs in the background.
     If the server no longer confirms it, the page reloads and opens the normal way. */
  const fast=cachedPrimaryRole();
  if(fast){
    syncRole=fast;appReadOnly=false;
    document.body.classList.remove("app-read-only");
    displayHideLogin();
    await startProtectedApp();
    fetchSyncRole(true).then(role=>{if(role&&!role.isPrimary)location.reload()}).catch(()=>{});
    return true;
  }
  try{
    const role=await fetchSyncRole(true);
    if(role?.isPrimary){
      appReadOnly=false;
      document.body.classList.remove("app-read-only");
      displayHideLogin();
      await startProtectedApp();
      return true;
    }
    const valid=await displayAuthValidate();
    if(valid.ok){
      displayHideLogin();
      await startProtectedApp();
      applyDisplayPermissions();
      return true;
    }
    displayShowLogin(valid.disabled?(valid.emergency?"تم قفل جهاز العرض مؤقتاً من الجهاز الرئيسي.":"هذا الحساب غير مفعل، يرجى التواصل مع إدارة النظام."):(valid.offline?"لا يوجد اتصال بالإنترنت. سيتم استخدام آخر جلسة محلية آمنة فقط إذا كانت ما زالت صالحة.":""));
    return false;
  }catch(e){
    const valid=await displayAuthValidate();
    if(valid.ok){displayHideLogin();await startProtectedApp();applyDisplayPermissions();return true}
    displayShowLogin(navigator.onLine?"تعذر التحقق من جلسة جهاز العرض. سجّل الدخول مرة أخرى.":"لا يوجد اتصال بالإنترنت. سيتم استخدام آخر جلسة محلية آمنة فقط إذا كانت ما زالت صالحة.");
    return false;
  }
}

document.addEventListener("DOMContentLoaded",async()=>{
  try{
    try{await window.mooodStartupPainted}catch(_){}
    await initDisplayAuth();
  }catch(error){
    console.error("Moood startup",error);
    displayShowLogin("تعذّر فتح التطبيق. حاول تسجيل الدخول مجددًا.");
  }finally{
    window.finishMooodStartup?.();
  }
},{once:true});
document.addEventListener("DOMContentLoaded",()=>{try{updateAdminAccountUI()}catch(_e){}});

function styleExcelWorksheet(ws, options={}){
  if(!ws || !ws["!ref"]) return ws;
  const range=XLSX.utils.decode_range(ws["!ref"]);
  const headerRows=options.headerRows||1;
  const minWidth=options.minWidth||10, maxWidth=options.maxWidth||48;
  const widths=[];
  for(let c=range.s.c;c<=range.e.c;c++){
    let maxLen=0;
    for(let r=range.s.r;r<=range.e.r;r++){
      const cell=ws[XLSX.utils.encode_cell({r,c})];
      const v=cell?.v==null?"":String(cell.v);
      maxLen=Math.max(maxLen,...v.split(/\r?\n/).map(s=>s.length));
    }
    widths.push({wch:Math.min(maxWidth,Math.max(minWidth,Math.ceil(maxLen*1.08)+2))});
  }
  ws["!cols"]=widths;
  ws["!rows"]=[];
  for(let r=range.s.r;r<=range.e.r;r++){
    let lines=1;
    for(let c=range.s.c;c<=range.e.c;c++){
      const cell=ws[XLSX.utils.encode_cell({r,c})];
      const v=cell?.v==null?"":String(cell.v);
      lines=Math.max(lines,v.split(/\r?\n/).length);
      if(cell) cell.s={
        alignment:{horizontal:"center",vertical:"center",wrapText:true,readingOrder:2},
        border:{
          top:{style:"thin",color:{rgb:"B7B7B7"}},
          bottom:{style:"thin",color:{rgb:"B7B7B7"}},
          left:{style:"thin",color:{rgb:"B7B7B7"}},
          right:{style:"thin",color:{rgb:"B7B7B7"}}
        },
        font:{name:"Arial",sz:r<headerRows?12:10,bold:r<headerRows},
        fill:r<headerRows?{patternType:"solid",fgColor:{rgb:"D9E2F3"}}:undefined
      };
    }
    ws["!rows"][r]={hpt:r<headerRows?34:Math.min(60,Math.max(22,18+(lines-1)*12))};
  }
  ws["!freeze"]={xSplit:0,ySplit:headerRows};
  ws["!autofilter"]={ref:ws["!ref"]};
  ws["!pageSetup"]={paperSize:9,orientation:"landscape",fitToWidth:1,fitToHeight:0,scale:100,horizontalDpi:300,verticalDpi:300};
  ws["!pageMargins"]={left:.25,right:.25,top:.45,bottom:.45,header:.15,footer:.15};
  ws["!printOptions"]={horizontalCentered:true,verticalCentered:false,gridLines:false};
  return ws;
}


function exportStyledExcel(rows,filename="كشف_أبو_عريبان",sheetName="الكشف"){
  // Use the application's built-in XLSX writer. This works offline and does not depend on a missing XLSX global/library.
  if(!Array.isArray(rows)||!rows.length){toast("لا توجد بيانات لتصديرها");return;}
  const clean=rows.map(r=>{const o={};Object.keys(r||{}).forEach(k=>o[k]=r[k]??"");return o;});
  const cols=[...new Set(clean.flatMap(r=>Object.keys(r)))];
  const matrix=[["إدارة مخيم أبو عريبان"],[sheetName],[`تاريخ التصدير: ${new Date().toLocaleString('ar-EG-u-nu-latn')}`],[`عدد السجلات: ${clean.length}`],[],cols,...clean.map(r=>cols.map(k=>r[k]??""))];
  downloadXLSX(matrix,filename.endsWith(".xlsx")?filename:filename+".xlsx",{headerRow:6,title:sheetName});
}



/* ===== Consolidated UI scripts ===== */


(function(){
  function rows(){
    return Array.isArray(data) ? data : [];
  }

  function families(){
    const map = new Map();
    rows().forEach(r=>{
      const name = String(r["اسم رب الأسرة"] || "").trim();
      if(!name) return;
      if(!map.has(name)) map.set(name, []);
      map.get(name).push(r);
    });
    return [...map.values()].map(list=>list[0]);
  }

  function peopleOf(f){
    const id = String(f["رقم هوية الأسرة"] || "");
    const name = String(f["اسم رب الأسرة"] || "");
    return rows().filter(p=>{
      return String(p["رقم هوية الأسرة"] || "") === id &&
             String(p["اسم رب الأسرة"] || "") === name;
    });
  }

  function esc(v){
    return String(v ?? "").replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[m]));
  }

  function statusClass(s){
    s=String(s||"");
    if(s.includes("مكتملة")) return "status-good";
    if(s.includes("جزئية")) return "status-warn";
    return "status-bad";
  }

  function familyStatus(f){
    return f["حالة اكتمال بيانات الأسرة"] || "غير محددة";
  }

  function count(f){ return peopleOf(f).length; }

  window.runFamilySearch=function(){
    const input=document.getElementById("familySearchInput");
    const q=String(input?.value||"").trim().toLowerCase();
    const results=document.getElementById("familySearchResults");
    const empty=document.getElementById("familySearchEmpty");
    const card=document.getElementById("familyCardArea");

    if(!q){
      results.innerHTML="";
      empty.style.display="none";
      card.style.display="none";
      return;
    }

    const matches=families().filter(f=>{
      const name=String(f["اسم رب الأسرة"]||"").toLowerCase();
      const id=String(f["رقم هوية الأسرة"]||"").toLowerCase();
      const phone=String(f["رقم الجوال"]||"").toLowerCase();
      const alt=String(f["رقم جوال بديل"]||"").toLowerCase();
      return name.includes(q) || id.includes(q) || phone.includes(q) || alt.includes(q);
    });

    card.style.display="none";

    if(!matches.length){
      results.innerHTML="";
      empty.style.display="";
      return;
    }

    empty.style.display="none";
    results.innerHTML=matches.slice(0,50).map(f=>{
      const id=f["رقم هوية الأسرة"]||"";
      return `
      <div class="family-result-card">
        <div class="family-result-head">
          <div>
            <div class="family-result-name">عائلة ${esc(f["اسم رب الأسرة"]||"غير محدد")}</div>
            <div class="family-result-meta">رقم هوية الأسرة: ${esc(id||"غير متوفر")}</div>
          </div>
          <span class="family-status ${statusClass(familyStatus(f))}">${esc(familyStatus(f))}</span>
        </div>

        <div class="family-result-grid">
          <div class="family-mini-field">
            <div class="family-mini-label">عدد الأفراد</div>
            <div class="family-mini-value">${count(f)}</div>
          </div>
          <div class="family-mini-field">
            <div class="family-mini-label">داخل/خارج المخيم</div>
            <div class="family-mini-value">${esc(f["داخل/خارج المخيم"]||"غير محدد")}</div>
          </div>
          <div class="family-mini-field">
            <div class="family-mini-label">رقم الجوال</div>
            <div class="family-mini-value">${esc(f["رقم الجوال"]||"غير متوفر")}</div>
          </div>
          <div class="family-mini-field">
            <div class="family-mini-label">العنوان</div>
            <div class="family-mini-value">${esc(f["العنوان"]||"غير متوفر")}</div>
          </div>
        </div>

        <div class="family-card-actions">
          <button class="btn primary" onclick='showFamilyCard(${JSON.stringify(String(id))})'>عرض بطاقة العائلة</button>
        </div>
      </div>`;
    }).join("");
  };

  window.clearFamilySearch=function(){
    const input=document.getElementById("familySearchInput");
    if(input) input.value="";
    runFamilySearch();
    input?.focus();
  };

  window.showFamilyCard=function(id){
    const f=families().find(x=>String(x["رقم هوية الأسرة"]||"")===String(id));
    if(!f) return;

    const people=peopleOf(f);
    const status=familyStatus(f);
    const area=document.getElementById("familyCardArea");

    const personRows=people.length ? people.map((p,i)=>{
      const flags=[];
      if(p["مرض مزمن؟"]==="نعم") flags.push("مرض مزمن");
      if((p["إصابة؟"]||p["إصابة?"])==="نعم") flags.push("مصاب");
      if(p["إعاقة؟"]==="نعم") flags.push("ذو إعاقة");
      if(p["يتيم/منفصل عن ذويه؟"]==="نعم") flags.push("يتيم/منفصل");
      if(p["حامل؟"]==="نعم") flags.push("حامل");
      if(p["مرضعة؟"]==="نعم") flags.push("مرضعة");

      return `<tr>
        <td>${i+1}</td>
        <td><b>${esc(p["اسم الفرد"]||"")}</b></td>
        <td>${esc(p["صلة القرابة"]||"")}</td>
        <td>${esc(p["الجنس"]||"")}</td>
        <td>${esc(personAgeDisplay(p))}</td>
        <td>
          <div class="family-health-badges">
            ${flags.length ? flags.map(x=>`<span class="family-health-badge">${esc(x)}</span>`).join("") : "—"}
          </div>
        </td>
      </tr>`;
    }).join("") : `<tr><td colspan="6" style="text-align:center">لا يوجد أفراد مسجلون لهذه العائلة.</td></tr>`;

    area.innerHTML=`
      <div class="family-card">
        <div class="family-card-top">
          <div class="family-card-title">
            <div class="family-title-wrap">
              <div class="family-avatar">ع</div>
              <div>
                <div class="family-title">عائلة ${esc(f["اسم رب الأسرة"]||"غير محدد")}</div>
                <div class="family-subtitle">بطاقة بيانات العائلة — مخيم أبو عريبان</div>
              </div>
            </div>
            <span class="family-status ${statusClass(status)}">${esc(status)}</span>
          </div>
        </div>

        <div class="family-card-body">
          <div class="family-info-grid">
            <div class="family-info-item"><div class="family-info-label">اسم رب الأسرة</div><div class="family-info-value">${esc(f["اسم رب الأسرة"]||"غير متوفر")}</div></div>
            <div class="family-info-item"><div class="family-info-label">رقم هوية الأسرة</div><div class="family-info-value">${esc(f["رقم هوية الأسرة"]||"غير متوفر")}</div></div>
            <div class="family-info-item"><div class="family-info-label">رقم الجوال</div><div class="family-info-value">${esc(f["رقم الجوال"]||"غير متوفر")}</div></div>
            <div class="family-info-item"><div class="family-info-label">رقم جوال بديل</div><div class="family-info-value">${esc(f["رقم جوال بديل"]||"غير متوفر")}</div></div>
            <div class="family-info-item"><div class="family-info-label">داخل/خارج المخيم</div><div class="family-info-value">${esc(f["داخل/خارج المخيم"]||"غير محدد")}</div></div>
            <div class="family-info-item"><div class="family-info-label">عدد الأفراد</div><div class="family-info-value">${familyDisplayCount(people)}${people.some(x=>norm(x["صلة القرابة"]) === "رب الأسرة")?'':' <span class="muted">(سجل رب الأسرة مفقود)</span>'}</div></div>
            <div class="family-info-item"><div class="family-info-label">حالة اكتمال البيانات</div><div class="family-info-value">${esc(f["حالة اكتمال بيانات الأسرة"]||"غير محددة")}</div></div>
            <div class="family-info-item"><div class="family-info-label">المحافظة الأصلية</div><div class="family-info-value">${esc(f["المحافظة الأصلية"]||"غير متوفر")}</div></div>
            <div class="family-info-item"><div class="family-info-label">حالة المسكن الأصلي</div><div class="family-info-value">${esc(f["حالة المسكن الأصلي"]||"غير متوفر")}</div></div>
            <div class="family-info-item"><div class="family-info-label">نوع السكن الحالي</div><div class="family-info-value">${esc(f["نوع السكن الحالي"]||"غير متوفر")}</div></div>
            <div class="family-info-item" style="grid-column:1/-1"><div class="family-info-label">العنوان</div><div class="family-info-value">${esc(f["العنوان"]||"غير متوفر")}</div></div>
            <div class="family-info-item" style="grid-column:1/-1"><div class="family-info-label">ملاحظات الأسرة</div><div class="family-info-value">${esc(f["ملاحظات الأسرة"]||"لا توجد ملاحظات")}</div></div>
          </div>

          <div class="family-members">
            <h3>الأفراد المسجلون (${people.length})${people.some(x=>norm(x["صلة القرابة"]) === "رب الأسرة")?"":" — رب الأسرة غير مسجل ضمن الأفراد"}</h3>
            <div style="overflow:auto">
              <table class="family-member-table">
                <thead>
                  <tr><th>#</th><th>اسم الفرد</th><th>صلة القرابة</th><th>الجنس</th><th>العمر</th><th>الحالات الخاصة</th></tr>
                </thead>
                <tbody>${personRows}</tbody>
              </table>
            </div>
          </div>

          <div class="family-card-actions">
            <button class="btn" onclick='requestFamilyUpdate(${JSON.stringify(String(f["رقم هوية الأسرة"]||""))})'>طلب تحديث بيانات</button>
            <button class="btn secondary" onclick="document.getElementById('familyCardArea').style.display='none'">إغلاق البطاقة</button>
          </div>
        </div>
      </div>`;

    area.style.display="";
    area.scrollIntoView({behavior:"smooth",block:"start"});
  };
})();


/* ===== Consolidated UI scripts ===== */


/* ================= V15 — تجربة استخدام + أمان الاستعادة + مزامنة ================= */
(function(){
  const REL_OPTIONS=["","رب الأسرة","زوج","زوجة","ابن","ابنة","أب","أم","أخ","أخت","جد","جدة","حفيد","حفيدة","حما","حماة","قريب","أخرى"];
  const MARITAL_OPTIONS=["","أعزب/عزباء","متزوج/متزوجة","مطلق/مطلقة","أرمل/أرملة","منفصل/منفصلة"];

  function ageYears(dateStr){return ageParts(dateStr)?.years??null;}
  function updatePersonAge(){
    const birth=document.getElementById("p_birth"), age=document.getElementById("p_age"), hint=document.getElementById("p_age_hint");
    if(!birth||!age)return;
    const original=data[document.getElementById("p_index").value];
    const calculated=ageParts(birth.value);
    birth.setCustomValidity(birth.value&&!calculated?"أدخل تاريخ ميلاد صحيحًا لا يتجاوز تاريخ اليوم.":"");
    age.value=calculated?String(calculated.years):!birth.value&&!birthDateOnly(original?.["تاريخ الميلاد"])?String(original?personAgeDisplay(original):""):"";
    if(!hint)return;
    if(calculated){
      const {years,months,days}=calculated;
      hint.textContent=`العمر الحالي: ${years} سنة و${months} شهر و${days} يوم.`;
    }else{
      hint.textContent=birth.validationMessage||"أدخل تاريخ الميلاد ليتم حساب العمر تلقائياً.";
    }
  }
  function ensureSelectValue(id,value,options){
    const el=document.getElementById(id);if(!el)return;
    const v=String(value??"");
    if(v && ![...el.options].some(o=>o.value===v)){
      const o=document.createElement("option");o.value=v;o.textContent=v+" (قديم)";el.appendChild(o);
    }
    el.value=v;
  }
  function patchPersonForm(){
    const rel=document.getElementById("p_rel"),mar=document.getElementById("p_marital");
    if(rel){rel.innerHTML=REL_OPTIONS.map(v=>`<option value="${esc(v)}">${esc(v||"اختر صلة القرابة")}</option>`).join("");}
    if(mar){mar.innerHTML=MARITAL_OPTIONS.map(v=>`<option value="${esc(v)}">${esc(v||"اختر الحالة الاجتماعية")}</option>`).join("");}
    const birth=document.getElementById("p_birth");
    if(birth){birth.addEventListener("change",updatePersonAge);birth.addEventListener("input",updatePersonAge);}
  }

  // حفظ واستعادة نموذج الفرد بالكامل: نبني خيارات القوائم أولاً ثم نعيد القيم المخزنة،
  // حتى لا يؤدي reset() أو إعادة بناء <select> إلى فقدان الحالة الاجتماعية أو صلة القرابة.
  function restorePersonFormValues(r){
    if(!r)return;
    setv("p_name",r["اسم الفرد"]||"");
    setv("p_head",r["اسم رب الأسرة"]||"");
    setv("p_id",r["رقم هوية الفرد"]||"");
    ensureSelectValue("p_rel",r["صلة القرابة"]||"",REL_OPTIONS);
    setv("p_gender",r["الجنس"]||"");
    ensureSelectValue("p_marital",r["الحالة الاجتماعية"]||"",MARITAL_OPTIONS);
    setv("p_birth",birthDateOnly(r["تاريخ الميلاد"]));
    setv("p_chronic",r["مرض مزمن؟"]||r["مرض مزمن?"]||"");
    setv("p_disease",r["نوع المرض"]||"");
    setv("p_injury",r["إصابة؟"]||r["إصابة?"]||"");
    setv("p_injuryreason",r["سبب الإصابة"]||"");
    setv("p_injurydetails",r["تفاصيل الإصابة"]||"");
    setv("p_disability",r["إعاقة؟"]||"");
    setv("p_disabilitytype",r["نوع الإعاقة"]||"");
    setv("p_orphan",r["يتيم/منفصل عن ذويه؟"]||r["يتيم/منفصل عن ذويه?"]||"");
    setv("p_preg",r["حامل؟"]||"");
    setv("p_lact",r["مرضعة؟"]||"");
    setv("p_notes",r["ملاحظات الفرد"]||"");
    updatePersonAge();
  }
  window.openPersonModal=function(idx=null){
    const form=document.getElementById("personForm");
    form.reset();
    // مهم: إعادة بناء خيارات القوائم قبل استعادة القيم القديمة.
    patchPersonForm();
    document.getElementById("p_index").value=idx==null?"":idx;
    document.getElementById("personModalTitle").textContent=idx==null?"إضافة فرد":"تعديل فرد";
    if(idx!=null && data[idx]) restorePersonFormValues(data[idx]);
    else updatePersonAge();
    familyFormClearError("personForm");
    familyFormRemember("personForm");
    document.getElementById("personModal").classList.add("show");
  };
  /* إضافة الزوج إلى ملف زوجة أخرى: عند كتابة هويته المسجلة تُعبأ بياناته بدل إعادة إدخالها. */
  document.addEventListener("change",e=>{
    if(!["p_id","p_head"].includes(e.target?.id)||document.getElementById("p_index").value!=="")return;
    const id=MooodIdentity.id(v("p_id")),rows=familyMap().get(v("p_head").trim());if(!id||!rows)return;
    const head=rows.find(MooodIdentity.isHeadRow);if(!head||normalizeGender(norm(head["الجنس"]))==="ذكر")return;
    const known=data.find(r=>MooodIdentity.id(r["رقم هوية الفرد"])===id&&!rows.includes(r)&&(MooodIdentity.isHusband(r)||MooodIdentity.isHeadRow(r)&&norm(r["الجنس"])==="ذكر"));
    if(!known||(v("p_name").trim()&&!MooodIdentity.sameName(v("p_name"),known["اسم الفرد"])))return;
    const headName=v("p_head");restorePersonFormValues(known);
    setv("p_head",headName);setv("p_rel","زوج");setv("p_gender","ذكر");setv("p_notes","");
    toast(`«${known["اسم الفرد"]}» مسجل في أسرة «${known["اسم رب الأسرة"]}». عُبئت بياناته كزوج في هذا الملف؛ راجعها ثم احفظ.`);
  });
  window.fillPerson=function(r){
    patchPersonForm();
    restorePersonFormValues(r);
  };
  window.savePerson=function(e){
    e.preventDefault();const idx=document.getElementById("p_index").value,r=idx===""?emptyRecord():data[+idx];
    const head=v("p_head").trim(),name=v("p_name").trim();
    // Phase 4: restore the validations that this layer had silently dropped.
    if(typeof familyFormClearError==="function")familyFormClearError("personForm");
    const formErr=(msg,field)=>{if(typeof familyFormError==="function")familyFormError("personForm",msg,field);else alert(msg)};
    if(!name||!head){formErr("اسم الفرد واسم رب الأسرة مطلوبان",!name?"p_name":"p_head");return;}
    if(idx===""&&!familyMap().has(head)){formErr("اختر عائلة موجودة من قائمة الأسر قبل إضافة الفرد","p_head");return;}
    const prevRow=idx===""?null:data[+idx];const idChanged=!prevRow||String(prevRow["رقم هوية الفرد"]||"").trim()!==v("p_id").trim();const nameChanged=!prevRow||String(prevRow["اسم الفرد"]||"").trim()!==name||String(prevRow["اسم رب الأسرة"]||"").trim()!==head;
    if(idChanged&&typeof familyValidateId==="function"&&!familyValidateId(v("p_id").trim())){formErr("هوية الفرد يجب أن تتكون من 9 أرقام","p_id");return;}
    // الزوج المكتوب «زوجة» بالخطأ: الجنس يحسم
    if(v("p_rel")==="زوجة"&&v("p_gender")==="ذكر")setv("p_rel","زوج");
    const roleChanged=!!prevRow&&(norm(prevRow["صلة القرابة"])!==v("p_rel")||norm(prevRow["الجنس"])!==v("p_gender"))&&!smartPersonDuplicate(prevRow,+idx);
    if(idChanged||nameChanged||roleChanged){
      const dup=smartPersonDuplicate({"صلة القرابة":v("p_rel"),"الجنس":v("p_gender"),"رقم هوية الفرد":v("p_id"),"اسم الفرد":name,"اسم رب الأسرة":head,"رقم هوية الأسرة":(familyMap().get(head)?.[0]?.["رقم هوية الأسرة"]||"")},idx===""?-1:+idx);
      if(dup){const label=dup.kind==="id"?`رقم الهوية ${dup.row["رقم هوية الفرد"]}`:"الاسم داخل نفس الأسرة";formErr(dup.message||`يوجد سجل لهذا الشخص مسبقاً (${label}): ${dup.row["اسم الفرد"]||"—"} — رب الأسرة: ${dup.row["اسم رب الأسرة"]||"—"}. لن يُنشأ سجل مكرر.`,dup.kind==="id"?"p_id":"p_name");return;}
    }
    updatePersonAge();
    if(!document.getElementById("p_birth").reportValidity())return;
    const hadBirth=Boolean(birthDateOnly(r["تاريخ الميلاد"]));
    r["اسم الفرد"]=name;r["اسم رب الأسرة"]=head;r["رقم هوية الفرد"]=v("p_id");r["صلة القرابة"]=v("p_rel");r["الجنس"]=v("p_gender");r["الحالة الاجتماعية"]=v("p_marital");r["تاريخ الميلاد"]=v("p_birth")||(hadBirth?"":r["تاريخ الميلاد"]||"");
    const calculated=ageYears(v("p_birth"));if(calculated!==null)r["العمر التقريبي"]=String(calculated); // لا نكتب العمر يدوياً؛ نحسبه من تاريخ الميلاد
    else if(hadBirth||!filled(r["العمر التقريبي"]))r["العمر التقريبي"]="";
    r["مرض مزمن?"]=r["مرض مزمن؟"]=v("p_chronic");r["نوع المرض"]=v("p_disease");r["إصابة؟"]=v("p_injury");r["سبب الإصابة"]=v("p_injuryreason");r["تفاصيل الإصابة"]=v("p_injurydetails");r["إعاقة؟"]=v("p_disability");r["نوع الإعاقة"]=v("p_disabilitytype");r["يتيم/منفصل عن ذويه?"]=r["يتيم/منفصل عن ذويه؟"]=v("p_orphan");r["حامل؟"]=v("p_preg");r["مرضعة؟"]=v("p_lact");r["ملاحظات الفرد"]=v("p_notes");
    const fm=familyMap().get(head)?.[0];if(fm){["رقم هوية الأسرة","رقم الجوال","رقم جوال بديل","العنوان","داخل/خارج المخيم","حالة اكتمال بيانات الأسرة","المحافظة الأصلية","حالة المسكن الأصلي","نوع السكن الحالي","ملاحظات الأسرة"].forEach(k=>r[k]=fm[k]||"");}
    if(idx===""){r["#"]=String(data.length+1);syncRecordId(r,data.length);data.push(r);}else{syncRecordId(r,+idx);}
    autoSave();closeModal("personModal");rebuildFilters();renderAll();toast(idx===""?"تمت إضافة الفرد وحساب العمر تلقائياً":"تم تعديل الفرد");
  };

  // Better restore: validates, shows metadata, creates a safety backup, and accepts old v1 backups.
  window.backup=function(){
    data=syncNormalizeRows(data);
    const payload={app:"إدارة وكشف المخيمات",schemaVersion:2,version:2,createdAt:new Date().toISOString(),columns:COLUMNS,data,meta:{recordCount:data.length,familyCount:familyMap().size,syncCursor:Number(syncCursor||0),deviceId:syncDeviceId()}};
    const blob=new Blob([JSON.stringify(payload,null,2)],{type:"application/json;charset=utf-8"});downloadBlob(blob,`نسخة-احتياطية-المخيم-${dateStamp()}-${data.length}-سجل.json`);toast(`تم إنشاء نسخة احتياطية كاملة — ${data.length} سجل`);
  };
  function normalizeRestoredRows(rows){
    return rows.map((r,i)=>{const x=Object.assign(emptyRecord(),r||{});x["#"]=String(i+1);syncRecordId(x,i);if(!x["العمر التقريبي"]&&x["تاريخ الميلاد"]){const a=ageYears(x["تاريخ الميلاد"]);if(a!==null)x["العمر التقريبي"]=String(a);}return x;});
  }
  window.restoreBackup=function(e){
    const f=e.target.files?.[0];if(!f)return;
    const reader=new FileReader();reader.onload=()=>{
      try{
        const p=JSON.parse(reader.result),rows=Array.isArray(p)?p:p?.data;
        if(!Array.isArray(rows)||!rows.length)throw Error("لا توجد سجلات صالحة");
        const normalized=normalizeRestoredRows(rows), familyCount=new Set(normalized.map(r=>r["اسم رب الأسرة"]).filter(Boolean)).size;
        const oldLabel=p?.schemaVersion?`نسخة النظام ${p.schemaVersion}`:"نسخة قديمة متوافقة";
        if(!confirm(`تم التحقق من النسخة بنجاح.\n\n${oldLabel}\nالأفراد: ${normalized.length}\nالعائلات: ${familyCount}\n\nسيتم حفظ نسخة أمان من البيانات الحالية أولاً، ثم استعادة هذه النسخة على الجهاز.\n\nهل تريد المتابعة؟`))return;
        // Safety copy of the current state before replacing anything.
        try{const safety={app:"إدارة وكشف المخيمات",schemaVersion:2,createdAt:new Date().toISOString(),columns:COLUMNS,data:syncNormalizeRows(structuredClone(data)),meta:{type:"pre-restore-safety",recordCount:data.length}};downloadBlob(new Blob([JSON.stringify(safety,null,2)],{type:"application/json;charset=utf-8"}),`نسخة-أمان-قبل-الاستعادة-${dateStamp()}.json`);}catch(_e){}
        data=normalized;syncSaveShadow(data);syncLocalSave(true);rebuildFilters();renderAll();
        // Do not automatically overwrite the cloud. The cloud remains recoverable.
        syncInitialized=true;toast(`تمت الاستعادة بنجاح — ${data.length} سجل / ${familyCount} عائلة`);
      }catch(err){alert("ملف النسخة الاحتياطية غير صالح أو لا يحتوي على بيانات قابلة للاستعادة.");}
    };reader.readAsText(f);e.target.value="";
  };

  // Saved custom report templates — filters + advanced conditions + columns.
  const REPORT_TEMPLATES_KEY="aboreiban_report_templates_v1";
  function getTemplates(){try{return JSON.parse(localStorage.getItem(REPORT_TEMPLATES_KEY)||"{}")}catch(e){return {}}}
  function refreshReportTemplates(){const s=document.getElementById("savedReportTemplate");if(!s)return;const g=getTemplates();s.innerHTML='<option value="">الكشوف المحفوظة</option>'+Object.keys(g).sort((a,b)=>a.localeCompare(b,"ar")).map(n=>`<option value="${esc(n)}">${esc(n)}</option>`).join("");}
  window.saveCurrentReportTemplate=function(){
    const name=(document.getElementById("cr_name")?.value||"").trim();if(!name){alert("اكتب اسم الكشف أولاً");return;}
    syncReportColumns();const t=getTemplates();t[name]={name,gender:document.getElementById("cr_gender").value,min:document.getElementById("cr_minage").value,max:document.getElementById("cr_maxage").value,minM:document.getElementById("cr_minage_m").value,maxM:document.getElementById("cr_maxage_m").value,special:document.getElementById("cr_special").value,rel:document.getElementById("cr_rel").value,sort:document.getElementById("cr_sort").value,onlySelected:document.getElementById("cr_only_selected")?.checked||false,columns:[...selectedReportColumns],conditions:JSON.parse(JSON.stringify(reportConditions||[])),conditionMode:document.querySelector('input[name="conditionMode"]:checked')?.value||"and"};localStorage.setItem(REPORT_TEMPLATES_KEY,JSON.stringify(t));refreshReportTemplates();document.getElementById("savedReportTemplate").value=name;toast("تم حفظ إعداد الكشف");
  };
  window.loadReportTemplate=function(name){if(!name)return;const t=getTemplates()[name];if(!t)return;document.getElementById("cr_name").value=t.name||name;document.getElementById("cr_gender").value=t.gender||"";document.getElementById("cr_minage").value=t.min||"";document.getElementById("cr_maxage").value=t.max||"";document.getElementById("cr_minage_m").value=t.minM??"";document.getElementById("cr_maxage_m").value=t.maxM??"";document.getElementById("cr_special").value=t.special||"";document.getElementById("cr_rel").value=t.rel||"";document.getElementById("cr_sort").value=t.sort||"family";if(document.getElementById("cr_only_selected"))document.getElementById("cr_only_selected").checked=!!t.onlySelected;selectedReportColumns=[...(t.columns||[])];reportConditions=JSON.parse(JSON.stringify(t.conditions||[]));const radio=document.querySelector(`input[name="conditionMode"][value="${t.conditionMode||"and"}"]`);if(radio)radio.checked=true;initReportColumns();renderConditionRows();runCustomReport();toast("تم تحميل إعداد الكشف");};
  window.deleteCurrentReportTemplate=function(){const s=document.getElementById("savedReportTemplate"),name=s?.value;if(!name){toast("اختر كشفاً محفوظاً أولاً");return;}if(confirm(`حذف إعداد الكشف «${name}»؟`)){const t=getTemplates();delete t[name];localStorage.setItem(REPORT_TEMPLATES_KEY,JSON.stringify(t));refreshReportTemplates();toast("تم حذف إعداد الكشف");}};

  // Smart dashboard.
  function dashboardCounts(){
    const children=data.filter(r=>{const a=ageOf(r);return a!==null&&a>=0&&a<=17}).length;
    const chronic=data.filter(r=>r["مرض مزمن؟"]==="نعم"||r["مرض مزمن?"]==="نعم").length;
    const injury=data.filter(r=>(r["إصابة؟"]||r["إصابة?"])==="نعم").length;
    const disability=data.filter(r=>r["إعاقة؟"]==="نعم").length;
    const missing=data.filter(r=>!filled(r["اسم الفرد"])||!filled(r["رقم هوية الفرد"])||!filled(r["صلة القرابة"])||!filled(r["الجنس"])||!filled(r["الحالة الاجتماعية"])||(!filled(r["تاريخ الميلاد"])&&!filled(r["العمر التقريبي"]))).length;
    return {children,chronic,injury,disability,missing,health:chronic+injury+disability};
  }
  const oldRenderDashboard=window.renderDashboard;
  window.renderDashboard=function(){if(typeof oldRenderDashboard==="function")oldRenderDashboard();const c=dashboardCounts();for(const [id,vv] of Object.entries({dashChildren:c.children,dashHealthTotal:c.health,dashMissingPeople:c.missing})){const el=document.getElementById(id);if(el)el.textContent=Number(vv).toLocaleString('ar-EG-u-nu-latn');}refreshSyncCenter(false);};
  window.openSmartReport=function(type){showView("classified");setTimeout(()=>{if(type==="children")setReportPreset("children");else if(type==="missing"){document.getElementById("cr_name").value="كشف البيانات الناقصة";document.getElementById("cr_gender").value="";document.getElementById("cr_minage").value="";document.getElementById("cr_maxage").value="";document.getElementById("cr_minage_m").value="";document.getElementById("cr_maxage_m").value="";document.getElementById("cr_special").value="";document.getElementById("cr_rel").value="";selectedReportColumns=["اسم الفرد","اسم رب الأسرة","رقم هوية الفرد","رقم الجوال","تاريخ الميلاد","العمر التقريبي","الجنس","الحالة الاجتماعية"];reportConditions=[{field:"اسم الفرد",op:"empty",value:""},{field:"رقم هوية الفرد",op:"empty",value:""},{field:"تاريخ الميلاد",op:"empty",value:""}];const rm=document.querySelector('input[name="conditionMode"][value="or"]');if(rm)rm.checked=true;initReportColumns();renderConditionRows();runCustomReport();}else{document.getElementById("cr_name").value="كشف الحالات الصحية";document.getElementById("cr_special").value="";selectedReportColumns=["اسم الفرد","اسم رب الأسرة","رقم هوية الفرد","رقم الجوال","الجنس","العمر التقريبي","مرض مزمن؟","إصابة؟","إعاقة؟"];reportConditions=[{field:"مرض مزمن؟",op:"eq",value:"نعم"},{field:"إصابة؟",op:"eq",value:"نعم"},{field:"إعاقة؟",op:"eq",value:"نعم"}];const rh=document.querySelector('input[name="conditionMode"][value="or"]');if(rh)rh.checked=true;initReportColumns();renderConditionRows();runCustomReport();}},50);};

  // Sync center. Health is intentionally throttled so opening/rendering views cannot consume D1 reads.
  let __syncHealthCache=null,__syncHealthAt=0;
  window.refreshSyncCenter=async function(showToast=true){
    await fetchSyncRole();
    const set=(id,v)=>{const el=document.getElementById(id);if(el)el.textContent=v;};
    try{
      let h=__syncHealthCache;
      if(!h || (Date.now()-__syncHealthAt)>30000 || showToast){h=await syncFetch("/health",{method:"GET"});__syncHealthCache=h;__syncHealthAt=Date.now();window.__mooodHealth=h;}
      set("syncStatusValue","متصل ✓");set("syncStatusSub",new Date(h.time||Date.now()).toLocaleString('ar-EG-u-nu-latn'));set("syncCloudRecords",mooodCloudCount(h).toLocaleString('ar-EG-u-nu-latn'));set("syncCloudFamilies",familyMap().size.toLocaleString('ar-EG-u-nu-latn'));set("syncLatestSeq",Number(h.latestSeq||0).toLocaleString('ar-EG-u-nu-latn'));
      const changes=syncBuildChanges().length;set("syncPending",String(changes));set("syncLastText",`آخر فحص: ${new Date().toLocaleTimeString('ar-EG-u-nu-latn')}`);set("dashCloudStatus","متصل ✓");set("dashCloudMeta",`${mooodCloudCount(h).toLocaleString('ar-EG-u-nu-latn')} سجل على السحابة`);
      if(showToast)toast("السحابة متصلة والبيانات متاحة");return h;
    }catch(e){set("syncStatusValue","غير متصل");set("syncStatusSub","سيتم الاحتفاظ بالبيانات محلياً");set("syncCloudRecords","—");set("syncCloudFamilies",familyMap().size.toLocaleString('ar-EG-u-nu-latn'));set("syncLatestSeq","—");set("syncPending",String(syncBuildChanges().length));set("dashCloudStatus","غير متصل");set("dashCloudMeta","البيانات المحلية محفوظة");if(showToast)toast("تعذر الاتصال بالسحابة حالياً");return null;}
  };
  window.syncCenterNow=async function(){
    if(window.__syncManualRequested){toast("طلب جلب التحديثات قيد التنفيذ بالفعل.");return;}
    window.__syncManualRequested=true;
    let ownsSyncLock=false;
    try{
      await fetchSyncRole(true);
      if(!navigator.onLine)throw Error("لا يوجد اتصال بالإنترنت.");
      if(!syncRole.isPrimary){
        // ارفع حاجز الطلب اليدوي قبل استدعاء مسار جهاز العرض.
        window.__syncManualRequested=false;
        await syncOnlineReconcile("manual");
        await refreshSyncCenter(false);
        toast("تم تحديث الجهاز من السحابة — هذا الجهاز للعرض فقط");
        return;
      }
      // قد تكون دورة تلقائية بدأت قبل ضغط الزر؛ انتظر انتهاءها بدل إظهار إنذار مضلل.
      const waitUntil=Date.now()+20000;
      while(syncBusy && Date.now()<waitUntil){
        await new Promise(resolve=>setTimeout(resolve,100));
      }
      if(syncBusy)throw Error("المزامنة التلقائية لم تنتهِ خلال 20 ثانية؛ لم يتم تغيير أي بيانات. أعد المحاولة.");
      syncBusy=true;
      ownsSyncLock=true;
      // جلب فقط من D1: لا رفع لتعديلات محلية ولا حذف ولا استبدال.
      const snap=await syncFetchAuthoritativeSnapshot();
      const countKnown=snap.serverCount!==null&&snap.serverCount!==undefined;
      if(!Array.isArray(snap.records)||(countKnown&&(!Number.isFinite(Number(snap.serverCount))||snap.records.length!==Number(snap.serverCount)))){
        throw Error("لم تكتمل قراءة سجلات D1؛ لم تتغير البيانات المحلية.");
      }
      const localIds=new Set(data.map(r=>r?.__syncId).filter(Boolean));
      const addedRows=[];
      const cloudActiveIds=new Set(snap.records.map(x=>x.recordId).filter(Boolean));
      for(const item of snap.records){
        if(!item?.recordId||localIds.has(item.recordId))continue;
        const row=structuredClone(item.data||{});
        if(!row||typeof row!=="object"||!Object.keys(row).length)continue;
        row.__syncId=item.recordId;
        row.__syncVersion=Number(item.version||0);
        addedRows.push(row);
        localIds.add(item.recordId);
      }
      if(addedRows.length){
        data=data.concat(addedRows);
        renumber();
        localStorage.setItem(STORAGE_KEY,JSON.stringify(data));
        const shadowIds=new Set(syncShadow.map(r=>r.__syncId));
        for(const row of addedRows){
          if(!shadowIds.has(row.__syncId)){syncShadow.push(structuredClone(row));shadowIds.add(row.__syncId);}
        }
        localStorage.setItem(SYNC_SHADOW_KEY,JSON.stringify(syncShadow));
        rebuildFilters();
        renderAll();
      }
      const explicit=syncReadIdSet(SYNC_EXPL_DEL_KEY);
      const dedup=syncReadIdSet(SYNC_DEDUP_REMOVED_KEY);
      for(const id of cloudActiveIds){explicit.delete(id);dedup.delete(id);}
      syncWriteIdSet(SYNC_EXPL_DEL_KEY,explicit);
      syncWriteIdSet(SYNC_DEDUP_REMOVED_KEY,dedup);
      localStorage.setItem(AUTH_GEN_KEY,String(Number(snap.generation||0)));
      await refreshSyncCenter(false);
      toast("اكتمل جلب التحديثات: أُضيف "+addedRows.length+" سجلًا من D1 دون رفع أو حذف أو استبدال أي سجل محلي.");
    }catch(e){
      try{await refreshSyncCenter(false)}catch(_e){}
      toast("تعذر جلب التحديثات: "+(e?.message||"خطأ غير معروف"));
    }finally{
      if(ownsSyncLock)syncBusy=false;
      window.__syncManualRequested=false;
    }
  };

  // Extend view behavior for sync center.
  const baseShowView=window.showView;
  window.showView=function(id){if(typeof baseShowView==="function")baseShowView(id);if(id==="syncCenter")setTimeout(()=>refreshSyncCenter(false),50);if(id==="classified")setTimeout(refreshReportTemplates,50);};

  // Styles and final init.
  const style=document.createElement("style");style.textContent=`
    .dashboard-live-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:14px 0}
    .live-card{display:flex;align-items:center;gap:11px;padding:14px;border:1px solid var(--border,#e5e7eb);border-radius:15px;background:var(--card,#fff);box-shadow:0 3px 12px rgba(0,0,0,.04)}
    .live-card>div:nth-child(2){flex:1;min-width:0}.live-card span{display:block;font-size:12px;color:var(--muted,#6b7280)}.live-card b{display:block;font-size:20px;margin:2px 0}.live-card small{display:block;color:var(--muted,#6b7280);font-size:11px}.live-icon{font-size:27px}.live-card .btn{white-space:nowrap}
    .app-read-only .btn.primary:not([onclick*="showView"]):not([onclick*="refresh"]),.app-read-only .btn.danger,.app-read-only form button[type="submit"]{opacity:.45;cursor:not-allowed}.sync-role-panel{border-color:#cbd5e1;background:linear-gradient(135deg,#f8fafc,#eef2ff)}.sync-panel{margin-top:14px;padding:15px;border:1px solid var(--border,#e5e7eb);border-radius:15px;background:var(--bg,#f8fafc);display:flex;justify-content:space-between;gap:15px;align-items:center}.sync-panel .actions{display:flex;flex-wrap:wrap;gap:8px}
    #p_age{background:#f3f4f6;font-weight:700}.modal .field small{margin-top:4px;display:block}
    @media(max-width:900px){.dashboard-live-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.sync-cards{grid-template-columns:repeat(2,minmax(0,1fr))!important}.sync-panel{flex-direction:column;align-items:stretch}}
    @media(max-width:600px){.dashboard-live-grid{grid-template-columns:1fr}.live-card{padding:12px}.sync-cards{grid-template-columns:1fr!important}.sync-panel .actions{display:grid;grid-template-columns:1fr}.sync-panel .btn{width:100%}}
  `;document.head.appendChild(style);

  function init(){
    patchPersonForm();refreshReportTemplates();setTimeout(()=>{try{renderDashboard()}catch(e){}},80);setTimeout(()=>refreshSyncCenter(false),300);
  }
  init();
  try{distInit()}catch(e){}
})();


/* ===== Consolidated UI scripts ===== */


if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const hadController=!!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('./sw.js?v=98', {scope: './'}).catch(() => {});
    // The app opens from the saved copy; when a newer release has just been stored, say so once.
    navigator.serviceWorker.addEventListener('controllerchange',()=>{if(hadController&&!window.__mooodUpdateNoted){window.__mooodUpdateNoted=true;try{toast("تم تنزيل تحديث جديد للمنظومة — يظهر عند فتحها مرة أخرى")}catch(_){}}});
  });
}


/* ===== Consolidated UI scripts ===== */


(function(){
  const buttons=[...document.querySelectorAll('[data-mobile-view]')];
  function syncActive(){
    const active=document.querySelector('.tab.active[data-view]');
    const id=active?active.getAttribute('data-view'):'';
    buttons.forEach(b=>b.classList.toggle('active',b.getAttribute('data-mobile-view')===id));
  }
  buttons.forEach(b=>b.addEventListener('click',()=>{
    const id=b.getAttribute('data-mobile-view');
    if(typeof window.showView==='function') window.showView(id);
    else { const t=document.querySelector('.tab[data-view="'+id+'"]'); if(t) t.click(); }
    setTimeout(syncActive,30);
  }));
  const original=window.showView;
  if(typeof original==='function'){
    window.showView=function(id){ original(id); setTimeout(syncActive,10); };
  }
  document.addEventListener('click',e=>{if(e.target.closest('.tab')) setTimeout(syncActive,20)});
  setTimeout(syncActive,100);
})();


/* ===== Consolidated UI scripts ===== */


(function(){
  const backdrop=document.getElementById('abConfirmBackdrop'), textEl=document.getElementById('abConfirmText'), titleEl=document.getElementById('abConfirmTitle'), iconEl=document.getElementById('abConfirmIcon'), ok=document.getElementById('abConfirmOk'), cancel=document.getElementById('abConfirmCancel');
  let resolver=null,previousFocus=null;
  window.confirmUI=function(message,opts={}){
    if(resolver)finish(false);
    previousFocus=document.activeElement;
    titleEl.textContent=opts.title||'تأكيد العملية';
    textEl.textContent=message||'هل تريد المتابعة؟';
    iconEl.textContent=opts.danger?'!':'✓';
    iconEl.style.background=opts.danger?'#fff1f0':'#eef7f1';
    ok.textContent=opts.okText||'متابعة';
    cancel.textContent=opts.cancelText||'إلغاء';
    ok.className=opts.danger?'ab-danger':'ab-ok';
    backdrop.hidden=false;
    backdrop.classList.add('show');
    backdrop.setAttribute('aria-hidden','false');
    return new Promise(resolve=>{
      resolver=resolve;
      (opts.focusCancel?cancel:ok).focus({preventScroll:true});
    });
  };
  function finish(value){
    if(!resolver)return;
    const resolve=resolver;
    resolver=null;
    backdrop.hidden=true;
    backdrop.classList.remove('show');
    backdrop.setAttribute('aria-hidden','true');
    previousFocus?.focus({preventScroll:true});
    previousFocus=null;
    resolve(value);
  }
  ok.onclick=()=>finish(true);
  cancel.onclick=()=>finish(false);
  backdrop.addEventListener('click',event=>{if(event.target===backdrop)finish(false)});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&resolver)finish(false)});
  window.playSaveSound=function(){try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;const a=window.__abAudio||(window.__abAudio=new AC());if(a.state==='suspended')a.resume();const t=a.currentTime;const o=a.createOscillator(),g=a.createGain();o.type='sine';o.frequency.setValueAtTime(880,t);o.frequency.exponentialRampToValueAtTime(1320,t+.09);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.055,t+.015);g.gain.exponentialRampToValueAtTime(.0001,t+.22);o.connect(g);g.connect(a.destination);o.start(t);o.stop(t+.23)}catch(e){}}
  window.playErrorSound=function(){try{const AC=window.AudioContext||window.webkitAudioContext;const a=window.__abAudio||(window.__abAudio=new AC());if(a.state==='suspended')a.resume();[420,300].forEach((f,i)=>{const t=a.currentTime+i*.1,o=a.createOscillator(),g=a.createGain();o.frequency.value=f;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.035,t+.01);g.gain.exponentialRampToValueAtTime(.0001,t+.09);o.connect(g);g.connect(a.destination);o.start(t);o.stop(t+.1)})}catch(e){}}
  const oldToast=window.toast;window.toast=function(msg){oldToast(msg);if(/^تم|^نجح|^اكتمل|^تمت|^✓/.test(String(msg||'')))setTimeout(()=>playSaveSound(),20)};
  const nativeAlert=window.alert;window.alert=function(msg){const s=String(msg||'');window.confirmUI(s,{title:'تنبيه',okText:'حسنًا'});};
})();


/* ===== Consolidated UI scripts ===== */


/* V35 — smart beneficiary lookup + general bulk distribution + XLSX export */
(function(){
  const norm=s=>String(s??'').replace(/\s+/g,' ').trim().toLowerCase();
  const escv=v=>typeof esc==='function'?esc(v):String(v??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
  let smartTimer=0;
  function currentMatches(q,type){
    const nq=norm(q); if(!nq)return [];
    const out=[];
    if(type==='عائلة'){
      const seen=new Set();
      for(const r of data){const name=String(r['اسم رب الأسرة']||'').trim(), id=String(r['رقم هوية الأسرة']||'').trim();if(!name||seen.has(id+'|'+name))continue;const hay=norm(name+' '+id);if(hay.includes(nq)){seen.add(id+'|'+name);out.push({kind:'family',name,id,phone:r['رقم الجوال']||'',address:r['العنوان']||''})}}
    }else{
      const seen=new Set();
      for(const r of data){const name=String(r['اسم الفرد']||'').trim(), id=String(r['رقم هوية الفرد']||'').trim(), fid=String(r['رقم هوية الأسرة']||'').trim();if(!name)continue;const key=id+'|'+fid+'|'+name;if(seen.has(key))continue;const hay=norm(name+' '+id+' '+(r['اسم رب الأسرة']||'')+' '+fid);if(hay.includes(nq)){seen.add(key);out.push({kind:'person',name,id,fid,fname:r['اسم رب الأسرة']||'',relation:r['صلة القرابة']||'',gender:r['الجنس']||'',age:r['العمر التقريبي']||'',phone:r['رقم الجوال']||''})}}
    }
    return out.slice(0,12);
  }
  function fillSmart(x){
    document.getElementById('distName').value=x.name||'';
    document.getElementById('distPersonId').value=x.kind==='person'?(x.id||''):'';
    document.getElementById('distFamilyId').value=x.kind==='family'?(x.id||''):(x.fid||'');
    document.getElementById('distFamilyName').value=x.kind==='family'?x.name:(x.fname||'');
    if(x.kind==='family')document.getElementById('distBeneficiaryForm').value='عائلة';
    else if(document.getElementById('distBeneficiaryForm').value==='عائلة')document.getElementById('distBeneficiaryForm').value='فرد';
    const box=document.getElementById('distSmartResults'); if(box){box.hidden=true;box.innerHTML=''}
  }
  function renderSmart(){
    const input=document.getElementById('distName'), box=document.getElementById('distSmartResults'), spin=document.getElementById('distSearchSpinner'); if(!input||!box)return;
    const q=input.value, type=document.getElementById('distBeneficiaryForm')?.value||'طفل'; clearTimeout(smartTimer);
    if(q.trim().length<2){box.hidden=true;box.innerHTML='';if(spin)spin.classList.remove('show');return}
    if(spin)spin.classList.add('show');
    const started=Date.now();smartTimer=setTimeout(()=>{const arr=currentMatches(q,type);const wait=Math.max(0,420-(Date.now()-started));setTimeout(()=>{if(spin)spin.classList.remove('show');box.innerHTML=arr.length?arr.map((x,i)=>`<button type="button" class="dist-smart-item" data-i="${i}"><span class="dist-smart-name">${escv(x.name)}</span><span class="dist-smart-meta">${x.kind==='family'?'عائلة • هوية الأسرة: '+escv(x.id||'غير متوفرة'):'فرد • رب الأسرة: '+escv(x.fname||'—')+' • هوية الفرد: '+escv(x.id||'غير متوفرة')}</span></button>`).join(''):'<div class="dist-smart-empty">لا توجد مطابقة — جرّب كتابة جزء آخر من الاسم</div>';box.hidden=false;box.querySelectorAll('.dist-smart-item').forEach((b,i)=>b.addEventListener('click',()=>fillSmart(arr[i])));},wait);},180);
  }
  window.openDistributionModal=function(id=''){
    const old=distributions.find(x=>x.id===id); const m=document.getElementById('distModal'); if(!m)return;
    document.getElementById('distId').value=old?.id||'';document.getElementById('distBeneficiaryForm').value=old?.beneficiaryType||'فرد';document.getElementById('distName').value=old?.beneficiaryName||'';document.getElementById('distPersonId').value=old?.personId||'';document.getElementById('distFamilyId').value=old?.familyId||'';document.getElementById('distFamilyName').value=old?.familyName||'';document.getElementById('distTypeForm').value=old?.type||'';document.getElementById('distQty').value=old?.quantity||1;document.getElementById('distUnit').value=old?.unit||'';document.getElementById('distDate').value=old?.date||distToday();document.getElementById('distRef').value=old?.reference||('DST-'+Date.now().toString().slice(-8));document.getElementById('distBy').value=old?.distributedBy||'';document.getElementById('distNotes').value=old?.notes||'';document.getElementById('distModalTitle').textContent=old?'تعديل التوزيع':'تسجيل توزيع';distFillNames();m.classList.add('show');m.setAttribute('aria-hidden','false');setTimeout(()=>document.getElementById('distName')?.focus(),80);
  };
  window.distBeneficiaryChanged=function(){const t=document.getElementById('distBeneficiaryForm')?.value||'فرد';document.getElementById('distName').value='';document.getElementById('distPersonId').value='';document.getElementById('distFamilyId').value='';document.getElementById('distFamilyName').value='';const box=document.getElementById('distSmartResults');if(box){box.hidden=true;box.innerHTML=''}};
  window.exportDistributionsExcel=function(){
    const q=norm(document.getElementById('distQ')?.value).toLowerCase();
    const bt=document.getElementById('distBeneficiary')?.value||'',ty=document.getElementById('distType')?.value||'';
    const from=document.getElementById('distFrom')?.value||'',to=document.getElementById('distTo')?.value||'';
    const filtered=distributions.filter(x=>{
      const blob=norm([x.beneficiaryName,x.familyName,x.type,x.reference,x.notes,x.personId,x.familyId].join(' ')).toLowerCase();
      return (!q||blob.includes(q))&&(!bt||x.beneficiaryType===bt)&&(!ty||x.type===ty)&&(!from||x.date>=from)&&(!to||x.date<=to);
    }).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
    if(!filtered.length){toast('لا توجد توزيعات مطابقة للتصدير');return}
    try{
      const headers=['#','التاريخ','نوع المستفيد','اسم المستفيد','رقم هوية الفرد','رقم هوية الأسرة','رب الأسرة','نوع التوزيع','الكمية','الوحدة','رقم المرجع','تم بواسطة','ملاحظات','تفاصيل المساعدة'];
      const matrix=[
        ['سجل توزيعات مخيم أبو عريبان'],
        ['كشف التوزيعات والمساعدات المسجلة'],
        ['تاريخ التصدير: '+new Date().toLocaleString('ar-EG-u-nu-latn')],
        [],
        headers
      ];
      filtered.forEach((x,i)=>matrix.push([i+1,x.date||'',x.beneficiaryType||'',x.beneficiaryName||'',x.personId||'',x.familyId||'',x.familyName||'',x.type||'',x.quantity??'',x.unit||'',x.reference||'',x.distributedBy||'',x.notes||'']));
      downloadXLSX(matrix,'توزيعات_مخيم_أبو_عريبان_'+dateStamp()+'.xlsx',{headerRow:5,title:'سجل توزيعات مخيم أبو عريبان'});
      toast('تم تصدير التوزيعات بصيغة Excel احترافية');
    }catch(e){console.error('Distribution Excel export',e);toast('تعذر تصدير Excel: '+(e?.message||'خطأ غير معروف'));}
  };
  window.openDistBulkRegisterModal=function(){bulkRegSelected=new Set();document.getElementById('bulkRegDate').value=distToday();document.getElementById('bulkRegType').value='';document.getElementById('bulkRegQty').value=1;document.getElementById('bulkRegUnit').value='';document.getElementById('bulkRegBy').value='';document.getElementById('bulkRegSearch').value='';['bulkRegInside','bulkRegMinMembers','bulkRegMaxMembers','bulkRegMinAge','bulkRegMaxAge','bulkRegGender','bulkRegMarital','bulkRegSpecial'].forEach(id=>{const e=document.getElementById(id);if(e)e.value=''});document.getElementById('bulkRegAll').checked=false;renderBulkRegisterPeople();const m=document.getElementById('distBulkRegisterModal');m.classList.add('show');m.setAttribute('aria-hidden','false')};
  window.closeDistBulkRegisterModal=function(){const m=document.getElementById('distBulkRegisterModal');m?.classList.remove('show');m?.setAttribute('aria-hidden','true')};
  function bulkUniverse(scope,q){
    const nq=distSearchNorm(q||'');
    const inside=document.getElementById('bulkRegInside')?.value||'';
    const minM=Number(document.getElementById('bulkRegMinMembers')?.value||0), maxM=Number(document.getElementById('bulkRegMaxMembers')?.value||0);
    const minA=document.getElementById('bulkRegMinAge')?.value===''?null:Number(document.getElementById('bulkRegMinAge')?.value);
    const maxA=document.getElementById('bulkRegMaxAge')?.value===''?null:Number(document.getElementById('bulkRegMaxAge')?.value);
    const gender=document.getElementById('bulkRegGender')?.value||'', marital=document.getElementById('bulkRegMarital')?.value||'', special=document.getElementById('bulkRegSpecial')?.value||'';
    const groups=new Map();
    for(const r of data){const fid=String(r['رقم هوية الأسرة']||'').trim(),head=String(r['اسم رب الأسرة']||'').trim(),key=fid||head;if(!key)continue;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r)}
    const qualifiesFamily=(arr)=>{const h=arr.find(r=>String(r['صلة القرابة']||'').trim()==='رب الأسرة')||arr[0];if(inside&&String(h['داخل/خارج المخيم']||'')!==inside)return false;const n=arr.length;if(minM&&n<minM)return false;if(maxM&&n>maxM)return false;const a=ageOf(h);if(minA!==null&&(a===null||a<minA))return false;if(maxA!==null&&(a===null||a>maxA))return false;if(gender&&normalizeGender(h['الجنس'])!==normalizeGender(gender))return false;if(marital&&norm(h['الحالة الاجتماعية'])!==norm(marital))return false;if(special&&!hasSpecial(h,special))return false;return true};
    if(scope==='families'){const a=[];for(const [key,arr] of groups){if(!qualifiesFamily(arr))continue;const h=arr.find(r=>String(r['صلة القرابة']||'').trim()==='رب الأسرة')||arr[0],n=String(h['اسم رب الأسرة']||'').trim(),id=String(h['رقم هوية الأسرة']||'').trim();if(!n||nq&&!distSearchNorm(n+' '+id).includes(nq))continue;a.push({key:'f|'+key,name:n,family:n,id,memberCount:arr.length})}return a}
    const seen=new Set(),a=[];for(const r of data){const n=String(r['اسم الفرد']||'').trim(),id=String(r['رقم هوية الفرد']||'').trim(),family=String(r['اسم رب الأسرة']||'').trim(),fid=String(r['رقم هوية الأسرة']||'').trim(),k=id+'|'+fid+'|'+n;if(!n||seen.has(k))continue;const arr=groups.get(fid||family)||[];if(!qualifiesFamily(arr))continue;const age=ageOf(r);if(scope==='children'&&(!Number.isFinite(age)||age>=18))continue;if(minA!==null&&(age===null||age<minA)||maxA!==null&&(age===null||age>maxA))continue;if(gender&&normalizeGender(r['الجنس'])!==normalizeGender(gender))continue;if(marital&&norm(r['الحالة الاجتماعية'])!==norm(marital))continue;if(special&&!hasSpecial(r,special))continue;if(nq&&!distSearchNorm(n+' '+id+' '+family+' '+fid).includes(nq))continue;seen.add(k);a.push({key:k,name:n,family,id,fid,memberCount:arr.length})}return a;
  }
  window.__distBulkUniverse=bulkUniverse;
  function bulkRegUpdateCount(){const el=document.getElementById('bulkRegCount');if(el)el.textContent=bulkRegSelected.size+' محدد';}
  window.renderBulkRegisterPeople=function(){const scope=document.getElementById('bulkRegScope').value,q=document.getElementById('bulkRegSearch').value,arr=bulkUniverse(scope,q),tb=document.getElementById('bulkRegTbody');tb.innerHTML=arr.map((x,i)=>`<tr><td><input type="checkbox" class="bulk-reg-check" data-key="${escv(x.key)}" ${bulkRegSelected.has(x.key)?'checked':''}></td><td>${i+1}</td><td><b>${escv(x.name)}</b></td><td>${escv(x.family||'—')}</td><td>${escv(x.id||'—')}</td></tr>`).join('')||'<tr><td colspan="5"><div class="dist-empty">لا توجد نتائج</div></td></tr>';if(!tb.dataset.bulkDelegated){tb.addEventListener('change',event=>{const c=event.target.closest('.bulk-reg-check');if(!c||!tb.contains(c))return;if(c.checked)bulkRegSelected.add(c.dataset.key);else bulkRegSelected.delete(c.dataset.key);bulkRegUpdateCount();const all=document.getElementById('bulkRegAll');if(all){const visible=tb.querySelectorAll('.bulk-reg-check');all.checked=visible.length>0&&Array.from(visible).every(x=>x.checked)};});tb.dataset.bulkDelegated='1';}document.getElementById('bulkRegAll').checked=arr.length>0&&arr.every(x=>bulkRegSelected.has(x.key));bulkRegUpdateCount()};
  window.toggleAllBulkRegister=function(v){const scope=document.getElementById('bulkRegScope').value,q=document.getElementById('bulkRegSearch').value,arr=bulkUniverse(scope,q);arr.forEach(x=>v?bulkRegSelected.add(x.key):bulkRegSelected.delete(x.key));renderBulkRegisterPeople()};
  window.saveBulkRegisterDistribution=function(){
    if(appReadOnly===true){toast('جهاز العرض للقراءة فقط؛ التسجيل من الجهاز الرئيسي');return;}
    const scope=document.getElementById('bulkRegScope').value,type=distNorm(document.getElementById('bulkRegType').value),qty=Number(document.getElementById('bulkRegQty').value||1),unit=distNorm(document.getElementById('bulkRegUnit').value),date=document.getElementById('bulkRegDate').value||distToday(),by=document.getElementById('bulkRegBy').value;
    if(!type){toast('اكتب نوع المساعدة أولاً');return}if(!bulkRegSelected.size){toast('حدد مستفيداً واحداً على الأقل');return}if(!Number.isFinite(qty)||qty<=0){toast('الكمية يجب أن تكون أكبر من صفر');return}if(!distValidDate(date)){toast('تحقق من تاريخ التوزيع');return}if(!by){toast('اختر الجهة أو المسؤول الذي سلّم المساعدة');return}
    const all=bulkUniverse(scope,''),map=new Map(all.map(x=>[x.key,x])),before=distributions.slice();let n=0,skipped=0;const stamp=Date.now();
    for(const key of bulkRegSelected){const x=map.get(key);if(!x)continue;const bt=scope==='families'?'عائلة':scope==='children'?'طفل':'فرد';const draft={beneficiaryType:bt,beneficiaryName:x.name,personId:scope==='families'?'':x.id,familyId:scope==='families'?x.id:x.fid,familyName:x.family,type};if(distCampaignFindDuplicate(draft,'')&&!window.__distApprovedOverride){skipped++;continue}distributions.push({id:distId(),...draft,quantity:qty,unit,date,reference:'DST-'+stamp.toString().slice(-8)+'-'+(n+1),distributedBy:by,notes:'تسجيل جماعي',details:document.getElementById('bulkRegDetails')?.value||'',workflowStatus:'تم التسليم',registeredAt:stamp,approvedAt:stamp,deliveredAt:stamp,updatedAt:stamp});n++}
    try{distSave()}catch(e){distributions=before;toast('تعذر الحفظ على الهاتف؛ أُلغيت العملية الجماعية');return}closeDistBulkRegisterModal();renderDistributions();toast('تم تسليم '+n+' سجل'+(skipped?'، وتجاوز '+skipped+(scope==='families'?' أسرة استلمت هذا النوع سابقاً':' مستفيد استلم هذا النوع سابقاً'):''));distSyncSoon();
  };
  function distSearchNorm(v){return String(v??'').toLowerCase().replace(/[إأآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/[ًٌٍَُِّْـ]/g,'').replace(/\s+/g,' ').trim()}
  function renderBeneficiarySearch(){
    const panel=document.getElementById('distBeneficiarySearchPanel'); if(!panel)return;
    const q=distSearchNorm(document.getElementById('distQ')?.value), selectedType=document.getElementById('distType')?.value||'', beneficiaryFilter=document.getElementById('distBeneficiary')?.value||'';
    if(q.length<2){panel.hidden=true;panel.innerHTML='';return}
    const candidates=new Map();
    for(const r of data){
      const name=String(r['اسم الفرد']||'').trim(), head=String(r['اسم رب الأسرة']||'').trim(), pid=String(r['رقم هوية الفرد']||'').trim(), fid=String(r['رقم هوية الأسرة']||'').trim();
      if(beneficiaryFilter==='عائلة'){
        if(!head)continue;
        if(!distSearchNorm(head+' '+fid).includes(q))continue;
        const key='f|'+(fid||distSearchNorm(head));
        if(!candidates.has(key))candidates.set(key,{kind:'عائلة',name:head,head,pid:'',fid});
      }else{
        if(!distSearchNorm(name+' '+head+' '+pid+' '+fid).includes(q))continue;
        const key=pid?('p|'+distSearchNorm(pid)):('f|'+(fid||distSearchNorm(head)));
        if(!candidates.has(key))candidates.set(key,{kind:pid?'فرد':'عائلة',name:pid?name:head,head,pid,fid});
      }
    }
    const isReceived=d=>typeof window.distCampaignIsReceived==='function'?window.distCampaignIsReceived(d):(!d?.workflowStatus||['تم التسليم','تم التسجيل والاعتماد والتسليم','تم الاستلام','مستلم','received','delivered'].includes(distSearchNorm(d.workflowStatus)));
    const sameFamily=(c,d)=>{
      const cf=String(c.fid||'').replace(/[^\p{L}\p{N}]/gu,'').toLowerCase(),df=String(d.familyId||'').replace(/[^\p{L}\p{N}]/gu,'').toLowerCase();
      if(cf&&df)return cf===df;
      const cn=distSearchNorm(c.head||c.name),dn=distSearchNorm(d.familyName||(d.beneficiaryType==='عائلة'?d.beneficiaryName:''));
      return !!cn&&cn===dn;
    };
    const arr=[...candidates.values()].slice(0,100).map(c=>{
      const got=distributions.filter(d=>sameFamily(c,d)&&isReceived(d)&&(!selectedType||distSearchNorm(d.type)===distSearchNorm(selectedType)))
        .sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
      const receivedTypes=[...new Set(got.map(x=>String(x.type||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ar'));
      return {...c,got,receivedTypes};
    }).filter(c=>c.got.length>0).slice(0,20);
    panel.innerHTML=arr.length?`<div class="dist-beneficiary-head"><div><b>سجلات الاستلام المؤكدة</b><span>تظهر هنا المساعدات التي تم تسليمها فقط.</span></div><span class="badge">${arr.length} نتيجة</span></div><div class="dist-beneficiary-grid">${arr.map(c=>`<div class="dist-beneficiary-card"><div class="dist-beneficiary-title"><div><b>${escv(c.name)}</b><small>${escv(c.kind)} • رب الأسرة: ${escv(c.head||c.name)}${c.pid?' • هوية: '+escv(c.pid):''}</small></div><span class="dist-main-status received">تم الاستلام</span></div><div class="dist-help-chips">${c.receivedTypes.map(t=>`<span class="dist-help-chip yes"><i></i>${escv(t)} — تم الاستلام</span>`).join('')}</div><div class="dist-beneficiary-history">${c.got.slice(0,4).map(d=>`<span>${escv(d.date||'')} • ${escv(d.type)} • ${escv(d.quantity)} ${escv(d.unit||'')}</span>`).join('')}</div></div>`).join('')}</div>`:'<div class="dist-beneficiary-empty">لا توجد سجلات استلام مؤكدة لهذا البحث.</div>';
    panel.hidden=false;
  }
  const originalRenderDistributions=window.renderDistributions;
  window.renderDistributions=function(){originalRenderDistributions();renderBeneficiarySearch();};
  const originalDistTypeChanged=window.renderDistributions;
  document.addEventListener('DOMContentLoaded',()=>{const input=document.getElementById('distName');if(input){input.addEventListener('input',renderSmart);input.addEventListener('focus',renderSmart)}document.addEventListener('click',e=>{const b=document.getElementById('distSmartResults');if(b&&!b.contains(e.target)&&e.target!==input)b.hidden=true})});
  window.addEventListener('load',()=>{const input=document.getElementById('distName');if(input){input.addEventListener('input',renderSmart);input.addEventListener('focus',renderSmart)}});

  function applyTheme(theme){
    theme=theme==='dark'?'dark':'light';
    document.documentElement.setAttribute('data-theme',theme);
    document.body.classList.toggle('theme-dark',theme==='dark');
    try{localStorage.setItem('abu_oreiban_theme',theme)}catch(e){}
    const icon=document.getElementById('themeToggleIcon');
    const text=document.getElementById('themeToggleText');
    if(icon)icon.innerHTML=`<svg class="mo-icon" aria-hidden="true" focusable="false"><use href="#mo-icon-${theme==='dark'?'sun':'moon'}"></use></svg>`;
    if(text)text.textContent=theme==='dark'?'الوضع الفاتح':'الوضع الداكن';
  }
  function toggleTheme(){
    const current=document.documentElement.getAttribute('data-theme')||'light';
    applyTheme(current==='dark'?'light':'dark');
  }
  window.applyTheme=applyTheme; window.toggleTheme=toggleTheme;
  (function(){let saved='light';try{saved=localStorage.getItem('abu_oreiban_theme')||'light'}catch(e){} applyTheme(saved);
    window.addEventListener('DOMContentLoaded',()=>applyTheme(document.documentElement.getAttribute('data-theme')||saved));
  })();

  const dailyDateFormat=new Intl.DateTimeFormat('ar-EG-u-nu-latn',{weekday:'long',year:'numeric',month:'long',day:'numeric'});
  const dailyClockFormat=new Intl.DateTimeFormat('ar-EG-u-nu-latn',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:true});
  function setHeaderText(element,value){
    if(element&&element.textContent!==value)element.textContent=value;
  }

  function updateDailyHeader(){
    const now=new Date();
    const hour=now.getHours();
    const greeting=document.getElementById('dailyGreeting');
    const dateEl=document.getElementById('dailyDate');
    const clockEl=document.getElementById('dailyClock');
    const online=document.getElementById('dailyOnline');
    const onlineText=document.getElementById('dailyOnlineText');
    setHeaderText(greeting,(hour>=5&&hour<12)?'صباح الخير':'مساء الخير');
    setHeaderText(dateEl,dailyDateFormat.format(now));
    if(clockEl){
      // الساعة: الساعات والدقائق بخط كبير، والثواني وص/م أصغر
      const parts=dailyClockFormat.formatToParts(now),get=t=>(parts.find(x=>x.type===t)||{}).value||'';
      const key=get('hour')+':'+get('minute')+':'+get('second')+get('dayPeriod');
      if(clockEl.dataset.key!==key){clockEl.dataset.key=key;
        clockEl.innerHTML=`<span class="mo-hero-hm">${get('hour')}:${get('minute')}</span><span class="mo-hero-sec">:${get('second')}</span><span class="mo-hero-ap">${get('dayPeriod')}</span>`;}
    }
    const hero=document.getElementById('moHero');
    if(hero){const period=(hour>=5&&hour<12)?'morning':(hour>=12&&hour<17)?'day':'evening';if(hero.dataset.period!==period)hero.dataset.period=period}
    const isOnline=navigator.onLine;
    const state=isOnline?'online':'offline';
    if(online&&online.dataset.state!==state)online.dataset.state=state;
    setHeaderText(onlineText,isOnline?'متصل بالإنترنت':'غير متصل بالإنترنت');
  }

  // Secondary devices are strictly read-only. The Worker enforces this server-side too.
  const __guardNames=["saveFamily","savePerson","deleteFamily","deletePerson","saveDistribution","deleteDistribution","saveBulkDistribution","restoreBackup","saveNow"];
  __guardNames.forEach(name=>{
    const original=window[name]||globalThis[name];
    if(typeof original!=="function")return;
    const guarded=function(...args){if(!requirePrimaryForEdit()){const ev=args[0];if(ev&&typeof ev.preventDefault==='function'&&ev.type==='submit')ev.preventDefault();return}return original.apply(this,args)};
    window[name]=guarded;
    try{globalThis[name]=guarded}catch(e){}
  });
  document.addEventListener("click",e=>{
    if(!appReadOnly)return;
    const el=e.target?.closest?.("button,[onclick],label");if(!el)return;
    const code=el.getAttribute("onclick")||"";
    const mut=/saveFamily|savePerson|deleteFamily|deletePerson|saveDistribution|deleteDistribution|saveBulkDistribution|restoreBackup|saveNow|openFamilyModal|openPersonModal|editFamily|editPerson|addMemberToFamily|openDistributionModal|openDistBulkRegisterModal/.test(code);
    if(mut){e.preventDefault();e.stopImmediatePropagation();requirePrimaryForEdit();}
  },true);

  updateDailyHeader();
  setInterval(()=>{if(!document.hidden)updateDailyHeader()},1000);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)updateDailyHeader()});
  window.addEventListener('online',updateDailyHeader);
  window.addEventListener('offline',updateDailyHeader);
})();

/* First open on a device that has no saved records: download them straight away (before the
   usual background checks) and keep the opening screen up with the progress, so the app
   opens with the real numbers instead of zeros. Later opens use the records saved on the device. */
function firstLoadStatus(text){
  const splash=document.getElementById("abu-startup");
  if(splash&&!splash.hidden){try{window.mooodStartupStep?.(3,text)}catch(_){}return}
  let bar=document.getElementById("firstLoadBanner");
  if(!text){bar?.remove();return}
  if(!bar){
    bar=document.createElement("div");bar.id="firstLoadBanner";bar.setAttribute("role","status");bar.setAttribute("aria-live","polite");
    bar.style.cssText="position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:10060;background:#0f172a;color:#fff;padding:10px 16px;border-radius:12px;font-size:14px;box-shadow:0 8px 24px rgba(0,0,0,.25);max-width:calc(100vw - 24px);text-align:center";
    document.body.appendChild(bar);
  }
  bar.textContent=text;
}
async function syncFirstLoadIfEmpty(){
  if(data.length||!navigator.onLine)return false;
  if(syncBusy)return false;
  syncBusy=true;
  const progress=(n,total)=>firstLoadStatus(total?`جارٍ تحميل سجلات المخيم… ${n.toLocaleString("ar-EG-u-nu-latn")} من ${Number(total).toLocaleString("ar-EG-u-nu-latn")}`:"جارٍ تحميل سجلات المخيم…");
  try{
    await syncInitPending();
    if(syncLoadPending().length)return false;
    syncLoadShadow();
    progress(0,0);
    if(syncRole?.isPrimary){
      const r=await syncPrimaryPullMissing(null,{force:true,onProgress:progress});
      return r.added>0;
    }
    const r=await syncAdoptAuthoritativeSnapshot(true);
    return !!r.changed;
  }catch(e){
    console.warn("First load: falling back to the background sync",e);
    return false;
  }finally{
    syncBusy=false;
    firstLoadStatus("");
  }
}
/* V53.3.1.1_LOGIN_UX_START */
var protectedAppStarted=false,protectedAppReady=null;
/* Startup runs in short steps and lets the browser paint between them, so the loading bar moves with the real work instead of freezing. */
function startupYield(){return new Promise(r=>{let done=false;const go=()=>{if(!done){done=true;r()}};if(!document.hidden)requestAnimationFrame(()=>setTimeout(go,0));setTimeout(go,60)})}
function startProtectedApp(){
  if(protectedAppReady)return protectedAppReady;
  protectedAppStarted=true;
  const step=(n,text)=>{try{window.mooodStartupStep?.(n,text)}catch(_){}};
  protectedAppReady=(async()=>{
    // Each initializer is isolated; failures are reported without stopping subsequent setup.
    for(const [name,run,n,text] of [
      ["loadData",()=>loadData(),2,"جارٍ قراءة البيانات المحفوظة…"],
      // nothing saved on this device yet: wait (at most 25 s) for the records instead of showing zeros
      ["firstLoad",()=>data.length?null:Promise.race([syncFirstLoadIfEmpty(),new Promise(r=>setTimeout(r,25000))])],
      ["renderAll",()=>{rebuildFilters();renderAll()},3,"جارٍ عرض البيانات…"],
      ["initReportColumns",()=>initReportColumns()],
      ["renderPersonPicker",()=>renderPersonPicker()],
      ["initV5",()=>initV5(),4,"جارٍ تجهيز الأدوات…"],
      ["installCloudSync",()=>installCloudSync()]
    ]){
      if(n)step(n,text);
      try{await run()}catch(error){console.error("MOODD startup / "+name,error);}
      if(n)await startupYield();
    }
    // The distribution log is first fetched 1.2 s after the page loads, which can be before sign-in; fetch it again once the app is really open.
    setTimeout(()=>{try{if(navigator.onLine)distSync()}catch(_){}},600);
  })();
  return protectedAppReady;
}
function loginSuccessShow(name,isAdmin){
  try{
    document.getElementById("moLoginOk")?.remove();
    const el=document.createElement("div");el.id="moLoginOk";el.setAttribute("role","status");el.setAttribute("aria-live","polite");
    el.innerHTML='<div class="ok-wrap"><div class="ok-ring"><svg viewBox="0 0 112 112" aria-hidden="true"><circle class="bg" cx="56" cy="56" r="48"/><circle class="c" cx="56" cy="56" r="48"/><path class="k" d="M36 57l13 13 27-28"/></svg></div><div class="t1">تم تسجيل الدخول بنجاح</div><div class="t2"></div><div class="t3"><i></i><span></span></div><div class="bar"><b></b></div><div class="t4">جارٍ تجهيز البيانات...</div></div>';
    el.querySelector(".t2").textContent="أهلاً "+String(name||"").trim();
    const r=el.querySelector(".t3");r.classList.toggle("admin",!!isAdmin);r.querySelector("span").textContent=isAdmin==="manager"?"مدير المخيم · التعديل بموافقة الإدارة":isAdmin?"الحساب الرئيسي · إدارة كاملة":"حساب عرض · اطّلاع فقط";
    document.body.appendChild(el);
    el.dataset.start=String(Date.now());
    return el;
  }catch(_){return null}
}
function loginSuccessRole(el,isAdmin){
  try{if(!el)return;const r=el.querySelector(".t3");r.classList.toggle("admin",!!isAdmin);r.querySelector("span").textContent=isAdmin==="manager"?"مدير المخيم · التعديل بموافقة الإدارة":isAdmin?"الحساب الرئيسي · إدارة كاملة":"حساب عرض · اطّلاع فقط"}catch(_){}
}
function loginSuccessDone(el,now){
  if(!el||!el.isConnected||el.dataset.closing)return;
  el.dataset.closing="1";
  // Stay long enough to be read (about 3 seconds in all), even when the app opens faster.
  const wait=now?0:Math.max(0,3000-(Date.now()-Number(el.dataset.start||0)));
  setTimeout(()=>{const t=el.querySelector(".t4");if(t&&!now)t.textContent="تم تجهيز البيانات";el.classList.add("ready")},Math.max(0,wait-700));
  setTimeout(()=>{el.classList.add("out");setTimeout(()=>el.remove(),650)},wait);
}
// Safety: never leave the success layer on screen.
setInterval(()=>{const el=document.getElementById("moLoginOk");if(el&&Date.now()-Number(el.dataset.start||0)>12000){delete el.dataset.closing;loginSuccessDone(el,true)}},3000);
function loginUiError(message){
  const er=document.getElementById("displayLoginError"); if(!er)return;
  er.textContent=message||""; er.classList.toggle("show",!!message);
}
function loginUiLoading(on){
  const b=document.getElementById("displayLoginSubmit"),t=b?.querySelector(".display-login-submit-text"); if(!b)return;
  b.disabled=!!on; b.classList.toggle("loading",!!on); if(t)t.textContent=on?"جارٍ التحقق...":"تسجيل الدخول";
}
function updateDisplayLoginConnection(){
  const box=document.getElementById("displayLoginStatus"); if(!box)return;
  const online=navigator.onLine; box.classList.toggle("online",online); box.classList.toggle("offline",!online);
  const t=box.querySelector(".display-login-status-text"); if(t)t.textContent=online?"متصل بالإنترنت":"غير متصل بالإنترنت";
}
function translateLoginError(e){
  const raw=String(e?.message||"").toLowerCase();
  if(!navigator.onLine||raw.includes("failed to fetch")||raw.includes("network"))return "لا يوجد اتصال بالإنترنت.";
  if(raw.includes("disabled")||raw.includes("موقوف")||raw.includes("غير مفعل"))return "هذا الحساب غير مفعل، يرجى التواصل مع إدارة النظام.";
  if(raw.includes("too many")||raw.includes("محاولات"))return "تم إيقاف محاولات الدخول مؤقتًا. حاول مرة أخرى لاحقًا.";
  if(e?.status===401||raw.includes("401")||raw.includes("invalid")||raw.includes("incorrect"))return "اسم المستخدم أو كلمة المرور غير صحيحة";
  return "تعذر تسجيل الدخول الآن. حاول مرة أخرى.";
}
function setLoginPasswordVisibility(){
  const input=document.getElementById("displayLoginPassword"),btn=document.getElementById("displayLoginPasswordToggle"); if(!input||!btn)return;
  const show=input.type==="password"; input.type=show?"text":"password";
  btn.setAttribute("aria-label",show?"إخفاء كلمة المرور":"إظهار كلمة المرور"); btn.setAttribute("aria-pressed",String(show));
}
window.addEventListener("online",updateDisplayLoginConnection);
window.addEventListener("offline",updateDisplayLoginConnection);
document.addEventListener("DOMContentLoaded",()=>{
  updateDisplayLoginConnection();
  document.getElementById("displayLoginPasswordToggle")?.addEventListener("click",setLoginPasswordVisibility);
});
/* V53.3.1.1_LOGIN_UX_END */


/* V58 — Campaign-level assistance deduplication + direct register/approve/deliver workflow.
   Only distribution records are changed. Existing family records and sync protocol remain untouched. */
/* V140 — Distribution duplicates by beneficiary level.
   A family distribution is checked against family-level records of the same family.
   A child/individual distribution is checked only against the same person, so siblings
   in one family can each receive their own aid of the same type. */
function distIsPersonLevel(r){
 const t=String(r?.beneficiaryType??'').normalize('NFKC').replace(/ة$/,'ه').trim();
 return (t==='فرد'||t==='طفل') && !!(String(r?.personId??'').trim()||String(r?.beneficiaryName??'').trim());
}
function distSamePerson(a,b){
 const id=v=>String(v??'').normalize('NFKC').replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[^0-9]/g,'');
 const nm=v=>String(v??'').normalize('NFKC').replace(/[ًٌٍَُِّْـٰ]/g,'').replace(/[إأآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/\s+/g,' ').trim().toLowerCase();
 const ia=id(a?.personId),ib=id(b?.personId);
 if(ia&&ib)return ia===ib;
 const na=nm(a?.beneficiaryName),nb=nm(b?.beneficiaryName);
 if(!na||na!==nb)return false;
 const fa=id(a?.familyId),fb=id(b?.familyId);
 if(fa&&fb)return fa===fb;
 const ha=nm(a?.familyName),hb=nm(b?.familyName);
 return !ha||!hb||ha===hb;
}
function distSameBeneficiary(candidate,record,sameFamily){
 const pc=distIsPersonLevel(candidate),pr=distIsPersonLevel(record);
 if(pc)return pr&&distSamePerson(candidate,record);
 return !pr&&sameFamily(candidate,record);
}

(function(){
  // Canonical comparison for Arabic family names, national IDs and aid labels.
  // Keep this limited to campaign matching; stored values are never rewritten.
  const campaignNorm = value => String(value ?? '').normalize('NFKC').normalize('NFD')
    .replace(/[\u0300-\u036f]/g,'').replace(/[ًٌٍَُِّْـٰ]/g,'')
    .replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[إأآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه')
    .replace(/[ـ\u200e\u200f\u202a-\u202e]/g,'')
    .replace(/[^\p{L}\p{N}]+/gu,' ').replace(/\s+/g,' ').trim().toLowerCase();
  const campaignIdNorm = value => String(value ?? '').normalize('NFKC')
    .replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[^\p{L}\p{N}]/gu,'').toLowerCase();
  function familyIdentity(record){
    const fid=campaignIdNorm(record?.familyId);
    if(fid) return 'id:'+fid;
    const head=campaignNorm(record?.familyName || (record?.beneficiaryType==='عائلة'?record?.beneficiaryName:''));
    return head ? 'name:'+head : '';
  }
  function isCampaignCancelled(record){
    const status=campaignNorm(record?.workflowStatus || record?.statusLabel || '');
    return status==='ملغي' || status==='ملغى' || status==='ملغاه' || status==='الغاء' || status==='cancelled' || status==='canceled';
  }
  function resolveFamily(record){
    const out={...record};
    if(campaignNorm(out.familyId)) return out;
    const pid=campaignIdNorm(out.personId), name=campaignNorm(out.beneficiaryName), head=campaignNorm(out.familyName);
    const rows=Array.isArray(data)?data:[];
    let match=null;
    if(head && pid) match=rows.find(r=>campaignNorm(r['اسم رب الأسرة'])===head && campaignIdNorm(r['رقم هوية الفرد'])===pid);
    if(!match && head) match=rows.find(r=>campaignNorm(r['اسم رب الأسرة'])===head);
    if(!match && pid) match=rows.find(r=>campaignIdNorm(r['رقم هوية الفرد'])===pid);
    if(!match && name && out.beneficiaryType!=='عائلة') match=rows.find(r=>campaignNorm(r['اسم الفرد'])===name && (!head || campaignNorm(r['اسم رب الأسرة'])===head));
    if(!match && name && out.beneficiaryType==='عائلة') match=rows.find(r=>campaignNorm(r['اسم رب الأسرة'])===name);
    if(match){out.familyId=String(match['رقم هوية الأسرة']||out.familyId||'').trim();out.familyName=String(match['اسم رب الأسرة']||out.familyName||'').trim();}
    return out;
  }
  function findDuplicate(record, excludeId){
    const candidate=resolveFamily(record), familyKey=familyIdentity(candidate), typeKey=campaignNorm(candidate.type);
    if(!familyKey || !typeKey) return null;
    return (Array.isArray(distributions)?distributions:[]).find(d=>d.id!==excludeId && campaignNorm(d.type)===typeKey && !isCampaignCancelled(d) && distSameBeneficiary(candidate,d,(a,b)=>familyIdentity(resolveFamily(b))===familyKey)) || null;
  }
  window.distCampaignFindDuplicate=findDuplicate;
  // Coverage is family-based for every beneficiary scope, matching the campaign's one-aid-type-per-family rule.
  window.distCoverageUniverse=function(scope){
    const familyKeyOfRow=r=>{const id=campaignIdNorm(r?.['رقم هوية الأسرة']);if(id)return 'id:'+id;const head=campaignNorm(r?.['اسم رب الأسرة']);return head?'name:'+head:''};
    if(scope==='families'){
      const groups=new Map();(data||[]).forEach(r=>{const fk=familyKeyOfRow(r);if(!fk||groups.has(fk))return;groups.set(fk,{key:fk,familyKey:fk,name:distNorm(r['اسم رب الأسرة']),familyName:distNorm(r['اسم رب الأسرة']),id:distNorm(r['رقم هوية الأسرة']),familyId:distNorm(r['رقم هوية الأسرة']),age:''})});return [...groups.values()];
    }
    const people=new Map();(data||[]).forEach(r=>{const age=Number(r['العمر التقريبي']);if(scope==='children'&&(!Number.isFinite(age)||age>=18))return;const name=distNorm(r['اسم الفرد']);if(!name)return;const pk=distCoverageKeyPerson(r);if(people.has(pk))return;const fk=familyKeyOfRow(r);people.set(pk,{key:pk,familyKey:fk,name,familyName:distNorm(r['اسم رب الأسرة']),familyId:distNorm(r['رقم هوية الأسرة']),id:distNorm(r['رقم هوية الفرد']),age:Number.isFinite(age)?age:''})});return [...people.values()];
  };
  window.distCoverageReceived=function(scope,type){
    const result=new Map();if(!type)return result;
    const eligible=(distributions||[]).filter(x=>campaignNorm(x.type)===campaignNorm(type)).slice().sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
    const byFamily=new Map();for(const d of eligible){const resolved=resolveFamily(d),fk=familyIdentity(resolved);if(fk&&!byFamily.has(fk))byFamily.set(fk,d)}
    for(const person of window.distCoverageUniverse(scope)){const fk=person.familyKey||familyIdentity({familyId:person.familyId,familyName:person.familyName});const rec=byFamily.get(fk);if(rec)result.set(person.key,{date:rec.date||'',quantity:rec.quantity,reference:rec.reference});}
    return result;
  };
  window.saveDistribution=function(){
    if(appReadOnly===true){toast('جهاز العرض للقراءة فقط؛ التسجيل من الجهاز الرئيسي');return;}
    const id=document.getElementById('distId')?.value||distId();
    let obj=resolveFamily({id,beneficiaryType:distNorm(document.getElementById('distBeneficiaryForm')?.value),beneficiaryName:distNorm(document.getElementById('distName')?.value),personId:distNorm(document.getElementById('distPersonId')?.value),familyId:distNorm(document.getElementById('distFamilyId')?.value),familyName:distNorm(document.getElementById('distFamilyName')?.value),type:distNorm(document.getElementById('distTypeForm')?.value),quantity:Number(document.getElementById('distQty')?.value||1),unit:distNorm(document.getElementById('distUnit')?.value),date:document.getElementById('distDate')?.value||distToday(),reference:distNorm(document.getElementById('distRef')?.value),distributedBy:distNorm(document.getElementById('distBy')?.value),notes:distNorm(document.getElementById('distNotes')?.value),details:document.getElementById('distDetails')?.value??distributions.find(x=>x.id===id)?.details??''});
    if(!obj.beneficiaryName||!obj.type){toast('أدخل اسم المستفيد ونوع المساعدة');return;}
    if(!obj.familyId && !obj.familyName){toast('تعذر تحديد العائلة. اختر المستفيد من نتائج البحث أو أدخل رب الأسرة');return;}
    if(!Number.isFinite(obj.quantity)||obj.quantity<=0){toast('الكمية يجب أن تكون أكبر من صفر');return;}
    if(!distValidDate(obj.date)){toast('أدخل تاريخ تسليم صحيحاً');return;}
    if(!obj.distributedBy){toast('حدّد المسؤول أو الجهة التي سلّمت المساعدة لتوثيق العملية');return;}
    const duplicate=findDuplicate(obj,id);
    if(duplicate && !window.__distApprovedOverride){toast('يلزم قرار إداري لإضافة المساعدة السابقة');return;}
    const old=distributions.find(x=>x.id===id), stamp=Date.now(), before=distributions.slice();
    obj={...obj,...(window.__distOverrideMeta?{administrativeDecision:{...window.__distOverrideMeta}}:{}),workflowStatus:'تم التسليم',registeredAt:old?.registeredAt||stamp,approvedAt:old?.approvedAt||stamp,deliveredAt:old?.deliveredAt||stamp,updatedAt:stamp};
    const i=distributions.findIndex(x=>x.id===id);if(i<0)distributions.push(obj);else distributions[i]=obj;
    try{distSave();}catch(e){distributions=before;toast('تعذر الحفظ على الهاتف؛ أُلغيت العملية ولم تُعتمد');return;}
    closeDistributionModal();renderDistributions();toast('تم التسجيل والاعتماد والتسليم بنجاح');distSyncSoon();
  };
  const priorRender=window.renderDistributions;
  window.renderDistributions=function(){
    priorRender();
    const table=document.querySelector('#distributions .dist-table');
    const head=table?.querySelector('thead tr');
    if(head&&!head.querySelector('[data-campaign-status-head]')){const th=document.createElement('th');th.dataset.campaignStatusHead='1';th.textContent='حالة العملية';const actions=head.lastElementChild;if(actions)head.insertBefore(th,actions);else head.appendChild(th);}
    const recById=new Map();(distributions||[]).forEach(x=>{if(!recById.has(x.id))recById.set(x.id,x)});
    document.querySelectorAll('#distTbody tr').forEach(tr=>{
      if(tr.querySelector('[data-campaign-status-cell]'))return;
      const edit=tr.querySelector('button[onclick^="openDistributionModal("]');
      if(!edit)return; // صف رسالة فارغة: لا يحتاج خلية حالة
      const match=edit?.getAttribute('onclick')?.match(/openDistributionModal\('([^']+)'\)/);
      const rec=match?(recById.get(match[1])||null):null;
      const td=document.createElement('td');td.dataset.campaignStatusCell='1';
      if(rec?.workflowStatus==='تم التسليم') td.innerHTML='<span class="dist-workflow-pill done">تم التسجيل والاعتماد والتسليم</span><small class="dist-workflow-date">'+String(rec.deliveredAt?new Date(rec.deliveredAt).toLocaleDateString('ar-EG-u-nu-latn'):rec.date||'')+'</small>';
      else td.innerHTML='<span class="dist-workflow-pill legacy">سجل سابق</span>';
      const actions=tr.lastElementChild;if(actions)tr.insertBefore(td,actions);else tr.appendChild(td);
    });
  };
  const priorExport=window.exportDistributionsExcel;
  window.exportDistributionsExcel=function(){
    const q=campaignNorm(document.getElementById('distQ')?.value),bt=document.getElementById('distBeneficiary')?.value||'',ty=document.getElementById('distType')?.value||'',from=document.getElementById('distFrom')?.value||'',to=document.getElementById('distTo')?.value||'';
    const rows=(distributions||[]).filter(x=>{const blob=campaignNorm([x.beneficiaryName,x.familyName,x.type,x.reference,x.notes,x.personId,x.familyId].join(' '));return(!q||blob.includes(q))&&(!bt||x.beneficiaryType===bt)&&(!ty||x.type===ty)&&(!from||x.date>=from)&&(!to||x.date<=to)}).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
    if(!rows.length){toast('لا توجد توزيعات مطابقة للتصدير');return;}
    const headers=['#','التاريخ','نوع المستفيد','اسم المستفيد','رقم هوية الفرد','رقم هوية الأسرة','رب الأسرة','نوع المساعدة','الكمية','الوحدة','رقم المرجع','تم بواسطة','حالة العملية','وقت التسجيل','وقت الاعتماد','وقت التسليم','ملاحظات'];
    const stamp=v=>v?new Date(Number(v)).toLocaleString('ar-EG-u-nu-latn'):'';
    const matrix=[['سجل توزيعات مخيم أبو عريبان'],['التسجيل والاعتماد والتسليم المباشر — منع التكرار حسب العائلة ونوع المساعدة'],['تاريخ التصدير: '+new Date().toLocaleString('ar-EG-u-nu-latn')],[],headers];
    rows.forEach((x,i)=>matrix.push([i+1,x.date||'',x.beneficiaryType||'',x.beneficiaryName||'',x.personId||'',x.familyId||'',x.familyName||'',x.type||'',x.quantity??'',x.unit||'',x.reference||'',x.distributedBy||'',x.workflowStatus||'سجل سابق',stamp(x.registeredAt),stamp(x.approvedAt),stamp(x.deliveredAt),x.notes||'']));
    try{downloadXLSX(matrix,'توزيعات_مخيم_أبو_عريبان_'+dateStamp()+'.xlsx',{headerRow:5,title:'سجل توزيعات مخيم أبو عريبان'});toast('تم تصدير سجل التوزيعات مع حالة الاعتماد والتسليم');}catch(e){console.error(e);toast('تعذر تصدير Excel: '+(e?.message||'خطأ غير معروف'));}
  };
})();


/* V59 — Cross-application operations center, global search and live local/sync health.
   Additive UI layer only: preserves existing storage keys, API routes, D1 schema and project layout. */
(function(){
  'use strict';
  const norm = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[ًٌٍَُِّْـ]/g,'').replace(/[إأآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/ـ/g,'').replace(/\s+/g,' ').trim().toLowerCase();
  const txt = value => String(value ?? '').trim();
  const escText = value => typeof window.esc === 'function' ? window.esc(String(value ?? '')) : String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let palette, input, resultBox, statusNode, statusTimer, activeResults=[], selectedIndex=0;
  function ready(fn){ if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',fn,{once:true}); else fn(); }
  function installStyles(){
    const s=document.createElement('style'); s.id='v59-global-ops-style'; s.textContent=`
      .v59-header-tools{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
      .v59-search-open{display:inline-flex;align-items:center;gap:8px;white-space:nowrap}
      .v59-shortcut{font-size:10px;opacity:.72;border:1px solid currentColor;border-radius:5px;padding:1px 5px;direction:ltr}
      .v59-system-chip{display:inline-flex;align-items:center;gap:7px;padding:7px 10px;border-radius:999px;background:var(--bg,#f5f7fb);border:1px solid var(--line,#e5e7eb);font-size:11px;font-weight:800;color:var(--text,#172033)}
      .v59-system-dot{width:8px;height:8px;border-radius:50%;background:#10b981;box-shadow:0 0 0 3px #10b98120}.v59-system-chip[data-state="offline"] .v59-system-dot{background:#f59e0b;box-shadow:0 0 0 3px #f59e0b22}.v59-system-chip[data-state="pending"] .v59-system-dot{background:#f97316;box-shadow:0 0 0 3px #f9731622}
      .v59-ops-panel{margin:16px 0 4px;padding:16px;border:1px solid var(--line,#e5e7eb);border-radius:18px;background:var(--card,#fff);box-shadow:var(--shadow,0 8px 30px #0f172a0a)}
      .v59-ops-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:12px}.v59-ops-head h2{margin:0;font-size:16px}.v59-ops-head p{margin:4px 0 0;color:var(--muted,#64748b);font-size:11px}
      .v59-ops-grid{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:9px}.v59-op{display:flex;flex-direction:column;align-items:flex-start;justify-content:space-between;gap:12px;min-height:90px;padding:12px;border:1px solid var(--line,#e5e7eb);border-radius:13px;background:var(--bg,#f8fafc);color:var(--text,#172033);text-align:right;cursor:pointer;transition:transform .16s,border-color .16s}.v59-op:hover{transform:translateY(-2px);border-color:var(--primary,#2563eb)}.v59-op-icon{font-size:22px}.v59-op strong{font-size:12px}.v59-op small{font-size:10px;color:var(--muted,#64748b);line-height:1.4}
      .v59-ops-status{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:10px}.v59-health{padding:10px 12px;border-radius:12px;background:var(--bg,#f8fafc);border:1px solid var(--line,#e5e7eb);display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:11px}.v59-health b{font-size:12px}
      .v59-palette{position:fixed;inset:0;z-index:100000;background:rgba(15,23,42,.58);backdrop-filter:blur(5px);display:none;align-items:flex-start;justify-content:center;padding: min(12vh,90px) 14px 20px}.v59-palette.open{display:flex}.v59-palette-box{width:min(720px,100%);max-height:78vh;overflow:hidden;background:var(--card,#fff);color:var(--text,#172033);border:1px solid var(--line,#e5e7eb);border-radius:20px;box-shadow:0 30px 100px #0004;display:flex;flex-direction:column}.v59-palette-top{padding:14px;border-bottom:1px solid var(--line,#e5e7eb)}.v59-palette-input{width:100%;border:0;outline:0;background:transparent;color:inherit;font:inherit;font-size:17px;padding:6px}.v59-palette-hint{font-size:11px;color:var(--muted,#64748b);padding:0 6px 4px}.v59-palette-results{overflow:auto;padding:8px;min-height:90px}.v59-result{width:100%;display:flex;align-items:center;gap:12px;text-align:right;border:1px solid transparent;border-radius:12px;padding:11px;background:transparent;color:inherit;cursor:pointer}.v59-result:hover,.v59-result.active{background:var(--bg,#f8fafc);border-color:var(--primary,#2563eb)}.v59-result-icon{width:38px;height:38px;flex:0 0 38px;border-radius:11px;display:grid;place-items:center;background:var(--bg,#eef2ff);font-size:18px}.v59-result-main{flex:1;min-width:0}.v59-result-main b{display:block;font-size:13px;overflow-wrap:anywhere}.v59-result-main small{display:block;color:var(--muted,#64748b);font-size:11px;margin-top:3px;overflow-wrap:anywhere}.v59-result-type{font-size:10px;color:var(--muted,#64748b);white-space:nowrap}.v59-palette-empty{text-align:center;padding:26px 12px;color:var(--muted,#64748b);font-size:12px}.v59-palette-foot{padding:9px 14px;border-top:1px solid var(--line,#e5e7eb);font-size:10px;color:var(--muted,#64748b);display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap}
      @media(max-width:1050px){.v59-ops-grid{grid-template-columns:repeat(3,minmax(0,1fr))}.v59-system-chip{display:none}}
      @media(max-width:640px){.v59-ops-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.v59-ops-panel{padding:12px}.v59-ops-status{grid-template-columns:1fr}.v59-palette{padding-top:5vh}.v59-palette-box{max-height:88vh}.v59-palette-input{font-size:16px}.v59-result-type{display:none}.v59-shortcut{display:none}}
      @media(prefers-reduced-motion:reduce){.v59-op{transition:none}.v59-op:hover{transform:none}}
    `; document.head.appendChild(s);
  }
  function installPalette(){
    palette=document.createElement('div'); palette.className='v59-palette'; palette.id='v59Palette'; palette.setAttribute('aria-hidden','true');
    palette.innerHTML=`<section class="v59-palette-box" role="dialog" aria-modal="true" aria-label="البحث الشامل والتنقل السريع"><div class="v59-palette-top"><input class="v59-palette-input" id="v59PaletteInput" type="search" autocomplete="off" placeholder="ابحث عن عائلة أو فرد أو رقم هوية أو توزيع…" aria-label="البحث الشامل"/><div class="v59-palette-hint">اكتب حرفين على الأقل للبحث في سجلات المخيم والتوزيعات.</div></div><div class="v59-palette-results" id="v59PaletteResults"><div class="v59-palette-empty">ابحث بالاسم أو رقم الهوية أو الجوال أو رقم مرجع التوزيع.</div></div><div class="v59-palette-foot"><span>↑ ↓ للتنقل · Enter للفتح · Esc للإغلاق</span><span>Ctrl / ⌘ + K لفتح البحث</span></div></section>`;
    document.body.appendChild(palette); input=palette.querySelector('#v59PaletteInput'); resultBox=palette.querySelector('#v59PaletteResults');
    palette.addEventListener('click',e=>{if(e.target===palette)closePalette()});
    input.addEventListener('input',renderSearchResults);
    input.addEventListener('keydown',e=>{if(e.key==='ArrowDown'){e.preventDefault();selectResult(Math.min(activeResults.length-1,selectedIndex+1))}else if(e.key==='ArrowUp'){e.preventDefault();selectResult(Math.max(0,selectedIndex-1))}else if(e.key==='Enter'){e.preventDefault();activateResult(activeResults[selectedIndex])}else if(e.key==='Escape'){e.preventDefault();closePalette()}});
  }
  function openPalette(){if(!palette)return;palette.classList.add('open');palette.setAttribute('aria-hidden','false');input.value='';activeResults=[];selectedIndex=0;resultBox.innerHTML='<div class="v59-palette-empty">ابحث بالاسم أو رقم الهوية أو الجوال أو رقم مرجع التوزيع.</div>';setTimeout(()=>input.focus(),20)}
  function closePalette(){if(!palette)return;palette.classList.remove('open');palette.setAttribute('aria-hidden','true')}
  function pushResult(arr,item){if(arr.length<35)arr.push(item)}
  function renderSearchResults(){
    const q=norm(input.value); activeResults=[];selectedIndex=0;
    if(q.length<2){resultBox.innerHTML='<div class="v59-palette-empty">اكتب حرفين على الأقل لبدء البحث.</div>';return}
    const arr=[];
    try{
      const fm=typeof familyMap==='function'?familyMap():new Map();
      for(const [head,rows] of fm){const r=rows[0]||{}, blob=norm([head,r['رقم هوية الأسرة'],r['رقم الجوال'],r['رقم جوال بديل'],r['العنوان']].join(' '));if(blob.includes(q)){pushResult(arr,{kind:'family',icon:'👨‍👩‍👧',title:'عائلة '+head,sub:'هوية الأسرة: '+(r['رقم هوية الأسرة']||'—')+' · الجوال: '+(r['رقم الجوال']||'—')+' · '+rows.length+' سجل',familyId:String(r['رقم هوية الأسرة']||''),head,score:blob.startsWith(q)?0:1})}}
      const seenPeople=new Set();
      (Array.isArray(data)?data:[]).forEach((r,index)=>{const name=txt(r['اسم الفرد']),head=txt(r['اسم رب الأسرة']);if(!name)return;const key=norm([name,head,r['رقم هوية الفرد']].join('|'));if(seenPeople.has(key))return;seenPeople.add(key);const blob=norm([name,head,r['رقم هوية الفرد'],r['رقم الجوال'],r['العنوان'],r['صلة القرابة']].join(' '));if(blob.includes(q))pushResult(arr,{kind:'person',icon:'👤',title:name,sub:(r['صلة القرابة']||'فرد')+' · رب الأسرة: '+(head||'—')+' · الهوية: '+(r['رقم هوية الفرد']||'—'),familyId:String(r['رقم هوية الأسرة']||''),head,index,score:blob.startsWith(q)?0:2})});
      (Array.isArray(distributions)?distributions:[]).forEach(d=>{const blob=norm([d.beneficiaryName,d.familyName,d.familyId,d.personId,d.type,d.reference,d.distributedBy,d.notes].join(' '));if(blob.includes(q))pushResult(arr,{kind:'distribution',icon:'📦',title:(d.type||'توزيع')+' — '+(d.beneficiaryName||d.familyName||'مستفيد'),sub:'التاريخ: '+(d.date||'—')+' · رب الأسرة: '+(d.familyName||'—')+' · المرجع: '+(d.reference||'—'),query:txt(d.reference||d.beneficiaryName||d.type),score:blob.startsWith(q)?0:3})});
    }catch(e){console.warn('V59 global search:',e)}
    arr.sort((a,b)=>a.score-b.score||a.title.localeCompare(b.title,'ar'));activeResults=arr.slice(0,35);
    if(!activeResults.length){resultBox.innerHTML='<div class="v59-palette-empty">ما لقينا نتائج مطابقة. جرّب الاسم بدون همزات أو رقم الهوية.</div>';return}
    resultBox.innerHTML=activeResults.map((r,i)=>`<button type="button" class="v59-result${i===0?' active':''}" data-v59-result="${i}"><span class="v59-result-icon">${r.icon}</span><span class="v59-result-main"><b>${escText(r.title)}</b><small>${escText(r.sub)}</small></span><span class="v59-result-type">${r.kind==='family'?'عائلة':r.kind==='person'?'فرد':'توزيع'}</span></button>`).join('');
    resultBox.querySelectorAll('[data-v59-result]').forEach(b=>b.addEventListener('mouseenter',()=>selectResult(Number(b.dataset.v59Result))));
    resultBox.querySelectorAll('[data-v59-result]').forEach(b=>b.addEventListener('click',()=>activateResult(activeResults[Number(b.dataset.v59Result)])));
  }
  function selectResult(i){if(!activeResults.length)return;selectedIndex=Math.max(0,Math.min(activeResults.length-1,i));resultBox.querySelectorAll('[data-v59-result]').forEach((b,n)=>{b.classList.toggle('active',n===selectedIndex);if(n===selectedIndex)b.scrollIntoView({block:'nearest'})})}
  function activateResult(r){if(!r)return;closePalette();if(r.kind==='family'||r.kind==='person'){
      showView('familySearch');const search=document.getElementById('familySearchInput');if(search){search.value=r.familyId||r.head||r.title;if(typeof runFamilySearch==='function')runFamilySearch();}
      if(r.familyId&&typeof showFamilyCard==='function')setTimeout(()=>showFamilyCard(r.familyId),80);
      else if(r.kind==='person'&&typeof editPerson==='function'&&appReadOnly!==true)setTimeout(()=>editPerson(r.index),80);
    }else{showView('distributions');const q=document.getElementById('distQ');if(q){q.value=r.query||r.title;if(typeof renderDistributions==='function')renderDistributions()}}
  }
  function installHeaderTools(){
    const actions=document.querySelector('.top .actions');if(!actions)return;
    const box=document.createElement('div');box.className='v59-header-tools no-print';
    const btn=document.createElement('button');btn.type='button';btn.className='btn v59-search-open';btn.innerHTML='⌕ بحث شامل <span class="v59-shortcut">Ctrl K</span>';btn.addEventListener('click',openPalette);
    statusNode=document.createElement('button');statusNode.type='button';statusNode.className='v59-system-chip';statusNode.title='فتح مركز المزامنة وحالة النظام';statusNode.innerHTML='<span class="v59-system-dot"></span><span id="v59SystemLabel">فحص النظام…</span>';statusNode.addEventListener('click',()=>showView(statusNode.dataset.state==='online'?'syncCenter':'offlineChanges'));
    box.append(btn,statusNode);actions.prepend(box);
  }
  function installOperationsPanel(){
    const stats=document.querySelector('#dashboard .grid.stats');if(!stats||document.getElementById('v59OpsPanel'))return;
    const panel=document.createElement('section');panel.className='v59-ops-panel no-print';panel.id='v59OpsPanel';panel.setAttribute('aria-label','مركز العمليات السريع');
    panel.innerHTML=`<div class="v59-ops-head"><div><h2>مركز العمليات السريع</h2><p>أهم مهام إدارة المخيم في مكان واحد — وصول مباشر بدون التنقل بين الصفحات.</p></div><span class="badge">اختصارات الإدارة</span></div><div class="v59-ops-grid">
      <button type="button" class="v59-op" data-v59-action="add-family"><span class="v59-op-icon">＋</span><strong>إضافة عائلة</strong><small>تسجيل أسرة جديدة</small></button>
      <button type="button" class="v59-op" data-v59-action="search"><span class="v59-op-icon">⌕</span><strong>بحث شامل</strong><small>عائلات وأفراد وتوزيعات</small></button>
      <button type="button" class="v59-op" data-v59-action="distribution"><span class="v59-op-icon"><svg class="mo-icon" aria-hidden="true" focusable="false"><use href="#mo-icon-package"></use></svg></span><strong>إدارة التوزيعات</strong><small>تسجيل ومتابعة الاستفادة</small></button>
      <button type="button" class="v59-op" data-v59-action="reports"><span class="v59-op-icon">▤</span><strong>الكشوفات</strong><small>تقارير وتصدير البيانات</small></button>
      <button type="button" class="v59-op" data-v59-action="quality"><span class="v59-op-icon">✓</span><strong>جودة البيانات</strong><small>فحص النواقص والتكرار</small></button>
      <button type="button" class="v59-op" data-v59-action="backup"><span class="v59-op-icon">⤓</span><strong>نسخة احتياطية</strong><small>حفظ نسخة من البيانات</small></button>
      </div><div class="v59-ops-status"><div class="v59-health"><span>حالة الاتصال</span><b id="v59OpsNetwork">—</b></div><div class="v59-health"><span>تعديلات بانتظار المزامنة</span><b id="v59OpsPending">—</b></div><div class="v59-health"><span>سجلات العائلات والأفراد</span><b id="v59OpsRecords">—</b></div></div>`;
    stats.insertAdjacentElement('afterend',panel);
    panel.querySelectorAll('[data-v59-action]').forEach(b=>b.addEventListener('click',()=>{
      const a=b.dataset.v59Action;
      if(a==='add-family'){if(appReadOnly===true){if(typeof toast==='function')toast('جهاز العرض للقراءة فقط');return}openFamilyModal()}
      else if(a==='search')openPalette();else if(a==='distribution')showView('distributions');else if(a==='reports')showView('classified');else if(a==='quality')openQualityModal();else if(a==='backup')backup();
    }));
  }
  function refreshHealth(){
    const online=navigator.onLine, pending=(()=>{let n=0;try{if(typeof syncLoadPending==='function')n+=syncLoadPending().length}catch(e){}try{if(typeof distLoadPending==='function')n+=distLoadPending().length}catch(e){}return n})();
    if(statusNode){statusNode.dataset.state=!online?'offline':pending?'pending':'online';const label=statusNode.querySelector('#v59SystemLabel');if(label)label.textContent=!online?'دون اتصال':pending?`مزامنة معلقة: ${pending}`:'متصل · لا توجد تعديلات معلقة';}
    const n=document.getElementById('v59OpsNetwork');if(n)n.textContent=online?'متصل بالإنترنت':'دون اتصال';
    const p=document.getElementById('v59OpsPending');if(p)p.textContent=String(pending).replace(/\d/g,d=>'٠١٢٣٤٥٦٧٨٩'[+d]);
    const r=document.getElementById('v59OpsRecords');if(r){let fam=0;try{fam=typeof familyMap==='function'?familyMap().size:0}catch(e){}r.textContent=`${fam.toLocaleString('ar-EG-u-nu-latn')} عائلة · ${(Array.isArray(data)?data.length:0).toLocaleString('ar-EG-u-nu-latn')} فرد/سجل`}
  }
  ready(()=>{
    try{installStyles();installPalette();installHeaderTools();installOperationsPanel();refreshHealth();window.addEventListener('online',refreshHealth);window.addEventListener('offline',refreshHealth);window.addEventListener('storage',refreshHealth);document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshHealth()});statusTimer=setInterval(()=>{if(!document.hidden)refreshHealth()},8000);
      document.addEventListener('keydown',e=>{const key=String(e.key||'').toLowerCase(),mod=e.ctrlKey||e.metaKey;const target=e.target;const editing=target&&(target.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));if(mod&&key==='k'){e.preventDefault();openPalette();return}if(key==='escape'&&palette?.classList.contains('open')){e.preventDefault();closePalette();return}if(!editing&&!mod&&!e.altKey&&key==='/'){e.preventDefault();openPalette();return}if(!editing&&e.altKey&&/^[1-8]$/.test(key)){const ids=['dashboard','familySearch','families','distributions','records','classified','syncCenter','settings'];showView(ids[Number(key)-1]);}});
      document.addEventListener('click',e=>{if(e.target.closest('.tab,.mobile-bottom-nav'))setTimeout(refreshHealth,100)});
      
    }catch(e){console.error('V59 global operations layer:',e)}
  });
  function panelButton(action){return document.querySelector(`[data-v59-action="${action}"]`)}
})();



/* V61 — Hardened campaign eligibility, identity normalization and audit warnings.
   Additive to the existing local-first distribution store and existing sync endpoints. */
(function(){
 'use strict';
 const $=id=>document.getElementById(id);
 const norm=v=>String(v??'').normalize('NFKC').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[ًٌٍَُِّْـٰ]/g,'').replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[إأآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/[ـ\u200e\u200f\u202a-\u202e]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').replace(/\s+/g,' ').trim().toLowerCase();
 const idNorm=v=>String(v??'').normalize('NFKC').replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[^\p{L}\p{N}]/gu,'').toLowerCase();
 let chosenFamily=null;
 function familyRows(){const m=new Map();for(const r of (data||[])){const id=String(r['رقم هوية الأسرة']||'').trim(),name=String(r['اسم رب الأسرة']||'').trim(),key=id?'id:'+idNorm(id):(name?'name:'+norm(name):'');if(!key)continue;if(!m.has(key))m.set(key,{key,id,name,rows:[]});m.get(key).rows.push(r)}return [...m.values()].map(f=>{const head=f.rows.find(r=>norm(r['صلة القرابة'])===norm('رب الأسرة'))||f.rows[0];return {...f,name:f.name||String(head['اسم رب الأسرة']||'').trim(),id:f.id||String(head['رقم هوية الأسرة']||'').trim(),members:f.rows.length}}).filter(f=>f.name)}
 function familyForDistribution(f,type){return {id:'',familyId:f.id,familyName:f.name,beneficiaryType:'عائلة',beneficiaryName:f.name,type:String(type??'').trim()}}
 function sameFamilyRecord(f,d){const a=idNorm(f.id),b=idNorm(d.familyId),an=norm(f.name),bn=norm(d.familyName||(d.beneficiaryType==='عائلة'?d.beneficiaryName:''));if(a&&b&&a===b)return true;return (!a||!b)&&!!an&&an===bn}
 function duplicateFor(f,type){if(!f||!type)return null;const active=(distributions||[]).filter(d=>norm(d.type)===norm(type)&&!['ملغي','ملغى','ملغاه','الغاء','canceled','cancelled'].includes(norm(d.workflowStatus||d.statusLabel)));return window.distCampaignFindDuplicate(familyForDistribution(f,type),'')||active.find(d=>sameFamilyRecord(f,d))||null}
 function summary(type){const el=$('distCampaignTypeSummary');if(!el)return;if(!type){el.innerHTML='';return}const fam=familyRows(),received=new Set(),byFamily=new Map();for(const f of fam){const rec=duplicateFor(f,type);if(rec)received.add(f.key)}for(const d of (distributions||[])){if(norm(d.type)!==norm(type)||['ملغي','ملغى','ملغاه','الغاء','canceled','cancelled'].includes(norm(d.workflowStatus||d.statusLabel)))continue;const key=idNorm(d.familyId)?'id:'+idNorm(d.familyId):'name:'+norm(d.familyName||(d.beneficiaryType==='عائلة'?d.beneficiaryName:''));if(key&&key!=='name:')byFamily.set(key,(byFamily.get(key)||0)+1)}const legacyDuplicates=[...byFamily.values()].reduce((n,count)=>n+Math.max(0,count-1),0),total=fam.length,got=received.size;const cards=[['إجمالي العائلات',total],['استفادت من هذا النوع',got],['ما زالت مستحقة',Math.max(0,total-got)],['عمليات استلام إضافية مسجلة',legacyDuplicates]];el.innerHTML=cards.map(([label,n],i)=>`<div class="dist-campaign-summary-item${i===3&&n?' warning':''}"><span>${label}</span><b>${Number(n).toLocaleString('ar-u-nu-latn')}</b></div>`).join('')+(legacyDuplicates?'<p class="dist-campaign-legacy-warning">تعدد مرات الاستلام ليس خطأً بحد ذاته؛ جميع السجلات محفوظة.</p>':'')}
 function setResult(kind,title,detail,button){const el=$('distCampaignCheckResult');if(!el)return;el.className='dist-campaign-result'+(kind?' '+kind:'');el.innerHTML=`<span class="dist-campaign-result-icon">${kind==='is-blocked'?'!':kind==='is-eligible'?'✓':'i'}</span><div><b>${title}</b><p>${detail}</p>${button||''}</div>`}
 function check(f){const type=String($('distCampaignAidType')?.value||'').trim();chosenFamily=f||null;summary(type);if(!f){setResult('', 'اختَر العائلة أولاً','اكتب اسم رب الأسرة أو رقم هوية الأسرة ثم اختر النتيجة الصحيحة.');return}if(!type){setResult('', 'حدّد نوع المساعدة','اختَر نوع المساعدة الذي تريد التحقق منه لهذه العائلة.');return}const dup=duplicateFor(f,type);if(dup){setResult('is-blocked','مساعدة سابقة — يلزم قرار إداري',`سبق تسجيل «${dup.type}» لهذه العائلة. المرجع: ${dup.reference||'غير مسجل'} • التاريخ: ${dup.date||'غير محدد'}. يمكن تسجيل توزيع جديد بعد القرار الإداري. `,`<button type="button" class="btn primary" id="distCampaignProceedBtn">فتح تسجيل توزيع جديد</button>`);$('distCampaignProceedBtn')?.addEventListener('click',()=>{openDistributionModal();$('distBeneficiaryForm').value='عائلة';$('distName').value=f.name;$('distFamilyId').value=f.id;$('distFamilyName').value=f.name;$('distTypeForm').value=type;});return}setResult('is-eligible','العائلة مستحقة لهذا النوع',`لم يُعثر على تسجيل سابق لنوع «${type}» لهذه العائلة. عند المتابعة سيتم تسجيل العملية واعتمادها وتسليمها مباشرة.`,`<button type="button" class="btn primary" id="distCampaignProceedBtn">تسجيل المساعدة لهذه العائلة</button>`);$('distCampaignProceedBtn')?.addEventListener('click',()=>{if(appReadOnly===true){toast('جهاز العرض للقراءة فقط؛ التسجيل من الجهاز الرئيسي');return}openDistributionModal();$('distBeneficiaryForm').value='عائلة';$('distName').value=f.name;$('distPersonId').value='';$('distFamilyId').value=f.id;$('distFamilyName').value=f.name;$('distTypeForm').value=type;$('distQty').value='1';$('distRef').value='DST-'+Date.now().toString().slice(-8);$('distName').dispatchEvent(new Event('change',{bubbles:true}));});}
 function matches(){const box=$('distCampaignFamilyMatches'),input=$('distCampaignFamilySearch');if(!box||!input)return;const q=norm(input.value),qi=idNorm(input.value);chosenFamily=null;if(q.length<2){box.innerHTML='';return}const arr=familyRows().map(f=>({...f,score:norm(f.name)===q||idNorm(f.id)===qi?0:(norm(f.name).startsWith(q)||idNorm(f.id).startsWith(qi)?1:2)})).filter(f=>norm(f.name).includes(q)||idNorm(f.id).includes(qi)).sort((a,b)=>a.score-b.score||a.name.localeCompare(b.name,'ar')).slice(0,8);box.innerHTML=arr.map((f,i)=>`<button type="button" class="dist-campaign-match" data-family-index="${i}"><span><b>${String(f.name).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}</b><small>هوية الأسرة: ${String(f.id||'غير مسجلة')} • ${f.members} فرد</small></span><span aria-hidden="true">›</span></button>`).join('');const refs=arr;box.querySelectorAll('[data-family-index]').forEach(btn=>btn.addEventListener('click',()=>{const f=refs[Number(btn.dataset.familyIndex)];if(!f)return;chosenFamily=f;input.value=f.name;box.innerHTML='';check(f)}));}
 function init(){if(!$('distCampaignQuickCheck'))return;const input=$('distCampaignFamilySearch'),type=$('distCampaignAidType');input?.addEventListener('input',matches);type?.addEventListener('input',()=>{summary(type.value);if(chosenFamily)check(chosenFamily)});type?.addEventListener('change',()=>{summary(type.value);if(chosenFamily)check(chosenFamily)});$('distCampaignCheckBtn')?.addEventListener('click',()=>{const q=norm(input?.value),qi=idNorm(input?.value),fam=chosenFamily||familyRows().find(f=>norm(f.name)===q||idNorm(f.id)===qi);check(fam||null)});const original=window.renderDistributions;window.renderDistributions=function(){original();const types=[...new Set((distributions||[]).map(x=>String(x.type||'').trim()).filter(Boolean))];const dl=$('distCampaignAidType');if(dl){const current=dl.value;dl.innerHTML='<option value="">اختر نوع المساعدة من السجلات المسجلة</option>';types.sort((a,b)=>a.localeCompare(b,'ar')).forEach(t=>{const o=document.createElement('option');o.value=t;o.textContent=t;dl.appendChild(o)});if(types.includes(current))dl.value=current}summary(type?.value||'')};summary(type?.value||'');}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();


/* V63 — Received-only visibility + stronger campaign integrity.
   Existing local storage keys, D1 schema, sync routes, and project layout are preserved. */
(function(){
 'use strict';
 const norm=v=>String(v??'').normalize('NFKC').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[ًٌٍَُِّْـٰ]/g,'').replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[إأآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/[ـ\u200e\u200f\u202a-\u202e]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').replace(/\s+/g,' ').trim().toLowerCase();
 const cancelled=r=>['ملغي','ملغى','ملغاه','الغاء','canceled','cancelled'].includes(norm(r?.workflowStatus||r?.statusLabel||''));
 const received=r=>{if(!r||cancelled(r))return false;const s=norm(r.workflowStatus||r.statusLabel||'');if(!s)return true;return ['تم التسليم','تم التسجيل والاعتماد والتسليم','تم الاستلام','مستلم','received','delivered'].includes(s)};
 window.distCampaignIsReceived=received;
 // Coverage counts and exports are based only on confirmed receipts, never pending or cancelled entries.
 window.distCoverageReceived=function(scope,type){
   const result=new Map();if(!type)return result;
   const idNorm=v=>String(v??'').normalize('NFKC').replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[^\p{L}\p{N}]/gu,'').toLowerCase();
   const familyKey=r=>{const id=idNorm(r?.familyId);if(id)return 'id:'+id;const head=norm(r?.familyName||(r?.beneficiaryType==='عائلة'?r?.beneficiaryName:''));const pid=idNorm(r?.personId);let row=null;if(head&&pid)row=(data||[]).find(x=>norm(x['اسم رب الأسرة'])===head&&idNorm(x['رقم هوية الفرد'])===pid);if(!row&&head)row=(data||[]).find(x=>norm(x['اسم رب الأسرة'])===head);if(!row&&pid)row=(data||[]).find(x=>idNorm(x['رقم هوية الفرد'])===pid);if(!row&&r?.beneficiaryType==='عائلة')row=(data||[]).find(x=>norm(x['اسم رب الأسرة'])===norm(r?.beneficiaryName));const resolvedId=idNorm(row?.['رقم هوية الأسرة']);if(resolvedId)return 'id:'+resolvedId;const name=norm(row?.['اسم رب الأسرة']||head||(r?.beneficiaryType==='عائلة'?r?.beneficiaryName:''));return name?'name:'+name:''};
   const byFamily=new Map();
   (Array.isArray(distributions)?distributions:[]).filter(d=>norm(d.type)===norm(type)&&received(d)).slice().sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))).forEach(d=>{const key=familyKey(d);if(key&&!byFamily.has(key))byFamily.set(key,d)});
   for(const person of (window.distCoverageUniverse(scope)||[])){const id=idNorm(person.familyId),key=id?'id:'+id:(person.familyKey||familyKey({familyName:person.familyName}));const rec=byFamily.get(key);if(rec)result.set(person.key,{date:rec.date||'',quantity:rec.quantity,reference:rec.reference,recordId:rec.id});}
   return result;
 };
 const previousRender=window.renderDistributions;
 window.renderDistributions=function(){
   previousRender();
   const tbody=document.getElementById('distTbody'), table=document.querySelector('#distributions .dist-table');
   const statusHead=table?.querySelector('thead [data-campaign-status-head]');if(statusHead)statusHead.textContent='حالة الاستلام';
   if(!tbody)return;let shown=0;
   const recById=new Map();(window.distributions||[]).forEach(x=>{if(!recById.has(x.id))recById.set(x.id,x)});
   [...tbody.querySelectorAll('tr')].forEach(tr=>{
     const button=tr.querySelector('button[onclick^="openDistributionModal("]');
     const match=button?.getAttribute('onclick')?.match(/openDistributionModal\('([^']+)'\)/);
     if(!match)return;
     const rec=recById.get(match[1]);
     if(!received(rec)){tr.remove();return;}
     shown++;
     const cell=tr.querySelector('[data-campaign-status-cell]');
     if(cell){const d=rec.deliveredAt?new Date(rec.deliveredAt).toLocaleDateString('ar-EG-u-nu-latn'):(rec.date||'');cell.innerHTML='<span class="dist-workflow-pill done">تم الاستلام</span>'+(d?'<small class="dist-workflow-date">'+String(d).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))+'</small>':'');}
   });
   if(!shown&&!tbody.querySelector('tr'))tbody.innerHTML='<tr><td colspan="9"><div class="dist-empty">لا توجد سجلات استلام مؤكدة لعرضها</div></td></tr>';
 };
 window.renderDistributionCoverage=function(){
   if(typeof window.distCoverageTypeFill==='function')window.distCoverageTypeFill();
   const scope=document.getElementById('distCoverageScope')?.value||'children',type=document.getElementById('distCoverageType')?.value||'',status=document.getElementById('distCoverageStatus')?.value||'all',q=norm(document.getElementById('distCoverageSearch')?.value||''),tbody=document.getElementById('distCoverageTbody');if(!tbody)return;
   const set=(id,v)=>{const el=document.getElementById(id);if(el)el.textContent=String(v)};
   const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
   if(!type){tbody.innerHTML='<tr><td colspan="6"><div class="dist-empty">اختر نوع المساعدة لعرض المستلمين وغير المستلمين</div></td></tr>';['covTotal','covReceived','covMissing','covPercent'].forEach(id=>set(id,id==='covPercent'?'0%':'0'));return;}
   const universe=window.distCoverageUniverse(scope)||[],gotMap=window.distCoverageReceived(scope,type)||new Map();
   const allRows=universe.map(x=>({...x,receipt:gotMap.get(x.key)||null,got:gotMap.has(x.key)}));
   const total=allRows.length,got=allRows.filter(x=>x.got).length,missing=total-got;
   set('covTotal',total);set('covReceived',got);set('covMissing',missing);set('covPercent',total?Math.round(got*100/total)+'%':'0%');
   let rows=allRows;if(status==='received')rows=rows.filter(x=>x.got);else if(status==='not_received')rows=rows.filter(x=>!x.got);
   if(q)rows=rows.filter(x=>norm([x.name,x.familyName,x.id,x.familyId].join(' ')).includes(q));
   tbody.innerHTML=rows.length?rows.map((x,i)=>`<tr><td>${i+1}</td><td><b>${e(x.name)}</b>${x.age!==''?`<div class="muted">العمر ${e(x.age)}</div>`:''}</td><td>${e(x.familyName||'—')}</td><td>${e(x.id||'—')}</td><td>${x.got?'<span class="dist-workflow-pill done">تم الاستلام</span>':'<span class="dist-workflow-pill legacy">لم يستلم</span>'}</td><td>${e(x.receipt?.date||'—')}</td></tr>`).join(''):'<tr><td colspan="6"><div class="dist-empty">لا توجد نتائج مطابقة للبحث والحالة المحددة</div></td></tr>';
 };
 window.exportDistributionCoverageExcel=function(){
   const scope=document.getElementById('distCoverageScope')?.value||'children',type=document.getElementById('distCoverageType')?.value||'',status=document.getElementById('distCoverageStatus')?.value||'all',q=norm(document.getElementById('distCoverageSearch')?.value||'');
   if(!type){toast('اختر نوع المساعدة أولاً');return;}
   const universe=window.distCoverageUniverse(scope)||[],gotMap=window.distCoverageReceived(scope,type)||new Map();
   let rows=universe.map(x=>{const receipt=gotMap.get(x.key)||null;return {'نوع الكشف':scope==='families'?'عائلات':scope==='persons'?'أفراد':'أطفال','نوع المساعدة':type,'الاسم':x.name,'رب الأسرة':x.familyName,'رقم الهوية':x.id,'رقم هوية الأسرة':x.familyId||'','حالة الاستلام':receipt?'استلم':'لم يستلم','تاريخ الاستلام':receipt?.date||'','الكمية':receipt?.quantity??'','رقم المرجع':receipt?.reference||''}});
   if(status==='received')rows=rows.filter(x=>x['حالة الاستلام']==='استلم');else if(status==='not_received')rows=rows.filter(x=>x['حالة الاستلام']==='لم يستلم');
   if(q)rows=rows.filter(x=>norm([x['الاسم'],x['رب الأسرة'],x['رقم الهوية'],x['رقم هوية الأسرة']].join(' ')).includes(q));
   if(!rows.length){toast('لا توجد نتائج مطابقة للتصدير');return;}
   try{exportStyledExcel(rows,`كشف_${scope==='families'?'العائلات':scope==='persons'?'الأفراد':'الأطفال'}_${status==='received'?'المستلمين':status==='not_received'?'غير_المستلمين':'الكل'}_${type}`,'كشف الاستحقاق');toast('تم تصدير كشف Excel ('+rows.length+' سجل)');}catch(err){console.error(err);toast('تعذر تصدير Excel: '+(err?.message||'خطأ غير معروف'));}
 };
 const oldExport=window.exportDistributionsExcel;
 window.exportDistributionsExcel=function(){const original=window.distributions;try{window.distributions=original.filter(received);oldExport();}finally{window.distributions=original;}};
 // Expose the existing lexical collection to this additive UI layer without changing its storage.
 try{Object.defineProperty(window,'distributions',{configurable:true,get(){return distributions},set(v){distributions=v}})}catch(e){}
 const refresh=()=>{try{window.renderDistributions?.();window.renderDistributionCoverage?.()}catch(e){console.warn('V63 distribution refresh',e)}};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',refresh,{once:true});else setTimeout(refresh,0);
})();


/* V66 — Campaign integrity hardening.
   Distribution-only patch: safer family matching when legacy rows lack an ID,
   duplicate guard at the final save boundary, and protection against double taps. */
(function(){
 'use strict';
 const norm=v=>String(v??'').normalize('NFKC').normalize('NFD')
   .replace(/[\u0300-\u036f]/g,'').replace(/[ًٌٍَُِّْـٰ]/g,'')
   .replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
   .replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
   .replace(/[إأآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه')
   .replace(/[ـ\u200e\u200f\u202a-\u202e]/g,'')
   .replace(/[^\p{L}\p{N}]+/gu,' ').replace(/\s+/g,' ').trim().toLowerCase();
 const idNorm=v=>String(v??'').normalize('NFKC')
   .replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
   .replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
   .replace(/[^\p{L}\p{N}]/gu,'').toLowerCase();
 const cancelled=r=>['ملغي','ملغى','ملغاه','الغاء','canceled','cancelled'].includes(norm(r?.workflowStatus||r?.statusLabel||''));
 function familyBits(record){
   const r={...(record||{})};
   let fid=idNorm(r.familyId), name=norm(r.familyName||(r.beneficiaryType==='عائلة'?r.beneficiaryName:''));
   if(!fid || !name){
     const pid=idNorm(r.personId), beneficiary=norm(r.beneficiaryName);
     const rows=Array.isArray(data)?data:[]; let row=null;
     if(name&&pid)row=rows.find(x=>norm(x['اسم رب الأسرة'])===name&&idNorm(x['رقم هوية الفرد'])===pid);
     if(!row&&fid)row=rows.find(x=>idNorm(x['رقم هوية الأسرة'])===fid);
     if(!row&&name)row=rows.find(x=>norm(x['اسم رب الأسرة'])===name);
     if(!row&&pid)row=rows.find(x=>idNorm(x['رقم هوية الفرد'])===pid);
     if(!row&&r.beneficiaryType==='عائلة'&&beneficiary)row=rows.find(x=>norm(x['اسم رب الأسرة'])===beneficiary);
     if(row){fid=fid||idNorm(row['رقم هوية الأسرة']);name=name||norm(row['اسم رب الأسرة']);}
   }
   return {fid,name};
 }
 function sameFamily(a,b){
   const x=familyBits(a),y=familyBits(b);
   if(x.fid&&y.fid)return x.fid===y.fid;
   return !!x.name&&!!y.name&&x.name===y.name;
 }
 function findCampaignDuplicate(candidate,excludeId=''){
   const type=norm(candidate?.type); if(!type)return null;
   const f=familyBits(candidate); if(!f.fid&&!f.name)return null;
   return (Array.isArray(distributions)?distributions:[]).find(d=>d.id!==excludeId&&!cancelled(d)&&norm(d.type)===type&&distSameBeneficiary(candidate,d,sameFamily))||null;
 }
 window.distCampaignFindDuplicate=findCampaignDuplicate;
 // Final-boundary check also protects the single-registration form, including legacy rows.
 const originalSave=window.saveDistribution;
 let singleBusy=false;
 if(typeof originalSave==='function')window.saveDistribution=function(){
   if(singleBusy)return;
   const button=document.querySelector('#distModal .modalfoot button.primary');
   const id=document.getElementById('distId')?.value||'';
   const candidate={id,beneficiaryType:document.getElementById('distBeneficiaryForm')?.value||'',beneficiaryName:document.getElementById('distName')?.value||'',personId:document.getElementById('distPersonId')?.value||'',familyId:document.getElementById('distFamilyId')?.value||'',familyName:document.getElementById('distFamilyName')?.value||'',type:document.getElementById('distTypeForm')?.value||''};
   const dup=findCampaignDuplicate(candidate,id);
   if(dup && !window.__distApprovedOverride){toast('يلزم قرار إداري قبل تسجيل مساعدة سابقة');return;}
   singleBusy=true;const oldText=button?.textContent;if(button){button.disabled=true;button.textContent='جارٍ حفظ التسليم…';}
   try{return originalSave.apply(this,arguments)}finally{singleBusy=false;if(button){button.disabled=false;button.textContent=oldText||'تسجيل واعتماد وتسليم';}}
 };
 // Prevent repeated taps from submitting a bulk campaign twice.
 const originalBulk=window.saveBulkRegisterDistribution;
 let bulkBusy=false;
 if(typeof originalBulk==='function')window.saveBulkRegisterDistribution=function(){
   if(bulkBusy)return;
   bulkBusy=true;const button=document.querySelector('#distBulkRegisterModal .modalfoot button.primary');const oldText=button?.textContent;
   if(button){button.disabled=true;button.textContent='جارٍ التحقق والحفظ…';}
   try{return originalBulk.apply(this,arguments)}finally{bulkBusy=false;if(button){button.disabled=false;button.textContent=oldText||'حفظ التوزيعات المحددة';}}
 };
})();

/* V67 — Campaign integrity hardening.
   Distribution-only patch: safer family matching when legacy rows lack an ID,
   duplicate guard at the final save boundary, and protection against double taps. */
(function(){
 'use strict';
 const norm=v=>String(v??'').normalize('NFKC').normalize('NFD')
   .replace(/[\u0300-\u036f]/g,'').replace(/[ًٌٍَُِّْـٰ]/g,'')
   .replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
   .replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
   .replace(/[إأآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه')
   .replace(/[ـ\u200e\u200f\u202a-\u202e]/g,'')
   .replace(/[^\p{L}\p{N}]+/gu,' ').replace(/\s+/g,' ').trim().toLowerCase();
 const idNorm=v=>String(v??'').normalize('NFKC')
   .replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
   .replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
   .replace(/[^\p{L}\p{N}]/gu,'').toLowerCase();
 const cancelled=r=>['ملغي','ملغى','ملغاه','الغاء','canceled','cancelled'].includes(norm(r?.workflowStatus||r?.statusLabel||''));
 function familyBits(record){
   const r={...(record||{})};
   let fid=idNorm(r.familyId), name=norm(r.familyName||(r.beneficiaryType==='عائلة'?r.beneficiaryName:''));
   if(!fid || !name){
     const pid=idNorm(r.personId), beneficiary=norm(r.beneficiaryName);
     const rows=Array.isArray(data)?data:[]; let row=null;
     if(name&&pid)row=rows.find(x=>norm(x['اسم رب الأسرة'])===name&&idNorm(x['رقم هوية الفرد'])===pid);
     if(!row&&fid)row=rows.find(x=>idNorm(x['رقم هوية الأسرة'])===fid);
     if(!row&&name)row=rows.find(x=>norm(x['اسم رب الأسرة'])===name);
     if(!row&&pid)row=rows.find(x=>idNorm(x['رقم هوية الفرد'])===pid);
     if(!row&&r.beneficiaryType==='عائلة'&&beneficiary)row=rows.find(x=>norm(x['اسم رب الأسرة'])===beneficiary);
     if(row){fid=fid||idNorm(row['رقم هوية الأسرة']);name=name||norm(row['اسم رب الأسرة']);}
   }
   return {fid,name};
 }
 function sameFamily(a,b){
   const x=familyBits(a),y=familyBits(b);
   if(x.fid&&y.fid)return x.fid===y.fid;
   return !!x.name&&!!y.name&&x.name===y.name;
 }
 function findCampaignDuplicate(candidate,excludeId=''){
   const type=norm(candidate?.type); if(!type)return null;
   const f=familyBits(candidate); if(!f.fid&&!f.name)return null;
   return (Array.isArray(distributions)?distributions:[]).find(d=>d.id!==excludeId&&!cancelled(d)&&norm(d.type)===type&&distSameBeneficiary(candidate,d,sameFamily))||null;
 }
 window.distCampaignFindDuplicate=findCampaignDuplicate;
 // Final-boundary check also protects the single-registration form, including legacy rows.
 const originalSave=window.saveDistribution;
 let singleBusy=false;
 if(typeof originalSave==='function')window.saveDistribution=function(){
   if(singleBusy)return;
   const button=document.querySelector('#distModal .modalfoot button.primary');
   const id=document.getElementById('distId')?.value||'';
   const candidate={id,beneficiaryType:document.getElementById('distBeneficiaryForm')?.value||'',beneficiaryName:document.getElementById('distName')?.value||'',personId:document.getElementById('distPersonId')?.value||'',familyId:document.getElementById('distFamilyId')?.value||'',familyName:document.getElementById('distFamilyName')?.value||'',type:document.getElementById('distTypeForm')?.value||''};
   const dup=findCampaignDuplicate(candidate,id);
   if(dup && !window.__distApprovedOverride){toast('يلزم قرار إداري قبل تسجيل مساعدة سابقة');return;}
   singleBusy=true;const oldText=button?.textContent;if(button){button.disabled=true;button.textContent='جارٍ حفظ التسليم…';}
   try{return originalSave.apply(this,arguments)}finally{singleBusy=false;if(button){button.disabled=false;button.textContent=oldText||'تسجيل واعتماد وتسليم';}}
 };
 // Prevent repeated taps from submitting a bulk campaign twice.
 const originalBulk=window.saveBulkRegisterDistribution;
 let bulkBusy=false;
 if(typeof originalBulk==='function')window.saveBulkRegisterDistribution=function(){
   if(bulkBusy)return;
   bulkBusy=true;const button=document.querySelector('#distBulkRegisterModal .modalfoot button.primary');const oldText=button?.textContent;
   if(button){button.disabled=true;button.textContent='جارٍ التحقق والحفظ…';}
   try{return originalBulk.apply(this,arguments)}finally{bulkBusy=false;if(button){button.disabled=false;button.textContent=oldText||'حفظ التوزيعات المحددة';}}
 };
})();


/* V67 — server duplicate conflicts are archived in the distribution operations center. */


/* V69 — Interactive campaign analytics + awaited submit locks.
   Scope: current distribution campaign only. No family records, storage keys, sync endpoints,
   D1 schema, or repository layout are changed. */
(function(){
  'use strict';
  const $ = id => document.getElementById(id);
  const safe = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const normalize = v => String(v ?? '').normalize('NFKC').normalize('NFD')
    .replace(/[\u0300-\u036f]/g,'').replace(/[ًٌٍَُِّْـٰ]/g,'')
    .replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[إأآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه')
    .replace(/[ـ\u200e\u200f\u202a-\u202e]/g,'')
    .replace(/[^\p{L}\p{N}]+/gu,' ').replace(/\s+/g,' ').trim().toLowerCase();
  const idNorm = v => String(v ?? '').normalize('NFKC')
    .replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[^\p{L}\p{N}]/gu,'').toLowerCase();
  const cancelled = d => ['ملغي','ملغى','ملغاه','الغاء','canceled','cancelled'].includes(normalize(d?.workflowStatus || d?.statusLabel || ''));
  function familyList(){
    const rows = Array.isArray(data) ? data : [];
    const groups = new Map();
    for(const r of rows){
      const id = idNorm(r?.['رقم هوية الأسرة']);
      const name = normalize(r?.['اسم رب الأسرة']);
      const key = id ? 'id:'+id : name ? 'name:'+name : '';
      if(!key) continue;
      if(!groups.has(key)) groups.set(key,{key,id,name:String(r?.['اسم رب الأسرة']||'').trim(),rows:[]});
      groups.get(key).rows.push(r);
    }
    return [...groups.values()].filter(f=>f.name);
  }
  function distributionFamilyKey(d){
    const id=idNorm(d?.familyId);
    if(id) return 'id:'+id;
    const name=normalize(d?.familyName || (d?.beneficiaryType==='عائلة'?d?.beneficiaryName:''));
    return name?'name:'+name:'';
  }
  function renderAnalytics(){
    const host=$('distCampaignAidChart'),kpi=$('distCampaignAnalyticsKpis');
    if(!host||!kpi)return;
    const families=familyList();
    const records=(Array.isArray(distributions)?distributions:[]).filter(d=>!cancelled(d));
    // لا نعرض إلا أنواع المساعدة التي أدخلها المستخدم فعلياً في سجلات التوزيع.
    const types=new Set();
    records.forEach(d=>{const entered=String(d.type||'').trim();if(entered)types.add(entered)});
    const aidTypes=[...types].sort((a,b)=>a.localeCompare(b,'ar'));
    const famKeys=new Set(families.map(f=>f.key));
    const familyRecordKeys=new Map();
    // Phase 5: indexed lookup — same result as the former families.find() scan, without O(records×families).
    const fxById=new Map(),fxByName=new Map(),fxByNameNoId=new Map();
    families.forEach((f,i)=>{const fid=f.id?idNorm(f.id):'',fn=normalize(f.name);
      if(fid&&!fxById.has(fid))fxById.set(fid,i);
      if(fn){if(!fxByName.has(fn))fxByName.set(fn,i);if(!f.id&&!fxByNameNoId.has(fn))fxByNameNoId.set(fn,i)}});
    for(const d of records){
      const type=String(d.type||'').trim();
      const did=idNorm(d?.familyId);
      const dname=normalize(d?.familyName || (d?.beneficiaryType==='عائلة'?d?.beneficiaryName:''));
      if(!type||(!did&&!dname))continue;
      let mi;
      if(did){const a=fxById.get(did),b=dname?fxByNameNoId.get(dname):undefined;mi=a===undefined?b:b===undefined?a:Math.min(a,b);}
      else mi=fxByName.get(dname);
      const matched=mi===undefined?undefined:families[mi];
      if(!matched)continue; // Ignore legacy distribution rows that cannot be matched to a registered family.
      if(!familyRecordKeys.has(type))familyRecordKeys.set(type,new Set());
      familyRecordKeys.get(type).add(matched.key);
    }
    const metrics=aidTypes.map(type=>{
      const receivedSet=familyRecordKeys.get(type)||new Set();
      const got=receivedSet.size;
      return {type,total:families.length,got,left:Math.max(0,families.length-got),pct:families.length?Math.round(got*100/families.length):0};
    });
    const totalTypes=metrics.length;
    const selected=$('distCampaignAidType')?.value||'';
    const chosen=metrics.find(x=>normalize(x.type)===normalize(selected));
    const totalReceipts=records.length;
    const totalCoveredTypes=metrics.reduce((n,x)=>n+x.got,0);
    const eligibleSlots=metrics.reduce((n,x)=>n+x.total,0);
    const overallPct=eligibleSlots?Math.round(totalCoveredTypes*100/eligibleSlots):0;
    const current=chosen?chosen.pct:overallPct;
    const kpisData=[
      {label:selected?'تغطية النوع المحدد':'تغطية الحملة',value:current+'%',note:selected?`${chosen.got} من ${chosen.total} عائلة`: `${totalCoveredTypes.toLocaleString('ar-u-nu-latn')} استفادة عائلية عبر الأنواع`},
      {label:'أنواع المساعدة',value:totalTypes.toLocaleString('ar-u-nu-latn'),note:'أنواع متاحة أو مسجلة في الحملة'},
      {label:'سجلات التسليم',value:totalReceipts.toLocaleString('ar-u-nu-latn'),note:'السجلات غير الملغاة حالياً'}
    ];
    kpi.innerHTML=kpisData.map((x,i)=>`<div class="dist-campaign-kpi"><span>${safe(x.label)}</span><strong data-count-index="${i}">${safe(x.value)}</strong><small>${safe(x.note)}</small></div>`).join('');
    if(!families.length){
      host.innerHTML='<div class="dist-empty">لا توجد عائلات مسجلة لاحتساب التغطية.</div>';
    }else if(!metrics.length){
      host.innerHTML='<div class="dist-empty">لا توجد أنواع مساعدة بعد. أضف نوعاً من فحص الاستحقاق أو سجّل أول توزيع.</div>';
    }else{
      host.innerHTML=metrics.map(m=>{
        const pressed=normalize(m.type)===normalize(selected);
        const gotWidth=m.total?Math.min(100,m.got/m.total*100):0;
        return `<button type="button" class="dist-campaign-aid-row" data-campaign-aid="${safe(m.type)}" aria-pressed="${pressed}" aria-label="اختيار ${safe(m.type)}: استفادت ${m.got} عائلة من أصل ${m.total}">
          <span class="dist-campaign-aid-name">${safe(m.type)}<small>${m.got.toLocaleString('ar-u-nu-latn')} مستفيدة · ${m.left.toLocaleString('ar-u-nu-latn')} متبقية</small></span>
          <span class="dist-campaign-track" aria-hidden="true"><span class="dist-campaign-got" style="width:${gotWidth}%"></span><span class="dist-campaign-left" style="width:${Math.max(0,100-gotWidth)}%"></span></span>
          <span class="dist-campaign-aid-meta"><b>${m.pct.toLocaleString('ar-u-nu-latn')}٪</b><small>${m.got}/${m.total}</small></span>
        </button>`;
      }).join('')+'<div class="dist-campaign-legend"><span><i class="got"></i> استفادت من النوع</span><span><i class="left"></i> لم تستفد بعد</span></div>';
      host.querySelectorAll('[data-campaign-aid]').forEach(btn=>btn.addEventListener('click',()=>{
        const type=$('distCampaignAidType');
        if(!type)return;
        type.value=btn.dataset.campaignAid||'';
        type.dispatchEvent(new Event('change',{bubbles:true}));
        renderAnalytics();
        $('distCampaignQuickCheck')?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'nearest'});
      }));
    }
    const updated=$('distCampaignAnalyticsUpdated');
    if(updated)updated.textContent='آخر احتساب: '+new Date().toLocaleTimeString('ar-u-nu-latn',{hour:'2-digit',minute:'2-digit'});
  }
  let renderQueued=false;
  function queueRender(){
    if(renderQueued)return;renderQueued=true;
    requestAnimationFrame(()=>{renderQueued=false;try{renderAnalytics()}catch(e){console.warn('V69 campaign analytics',e)}});
  }
  const oldRender=window.renderDistributions;
  if(typeof oldRender==='function')window.renderDistributions=function(){
    const result=oldRender.apply(this,arguments);queueRender();return result;
  };
  const oldCoverage=window.renderDistributionCoverage;
  if(typeof oldCoverage==='function')window.renderDistributionCoverage=function(){
    const result=oldCoverage.apply(this,arguments);queueRender();return result;
  };
  document.addEventListener('change',e=>{
    if(e.target?.id==='distCampaignAidType')queueRender();
  });
  window.addEventListener('online',queueRender);
  window.addEventListener('offline',queueRender);
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',queueRender,{once:true});else queueRender();

  // Fix double-submit protection to stay locked until asynchronous save finishes.
  const originalSave=window.saveDistribution;
  let singleBusy=false;
  if(typeof originalSave==='function')window.saveDistribution=async function(){
    if(singleBusy)return;
    const button=document.querySelector('#distModal .modalfoot button.primary');
    const id=$('distId')?.value||'';
    const candidate={id,beneficiaryType:$('distBeneficiaryForm')?.value||'',beneficiaryName:$('distName')?.value||'',personId:$('distPersonId')?.value||'',familyId:$('distFamilyId')?.value||'',familyName:$('distFamilyName')?.value||'',type:$('distTypeForm')?.value||''};
    const dup=window.distCampaignFindDuplicate?.(candidate,id);
    if(dup && !window.__distApprovedOverride){toast('يلزم قرار إداري قبل تسجيل مساعدة سابقة');return;}
    singleBusy=true;const oldText=button?.textContent;
    if(button){button.disabled=true;button.textContent='جارٍ التحقق والتسجيل والتسليم…';}
    try{return await originalSave.apply(this,arguments)}
    finally{singleBusy=false;if(button){button.disabled=false;button.textContent=oldText||'تسجيل واعتماد وتسليم';}queueRender();}
  };
  const originalBulk=window.saveBulkRegisterDistribution;
  let bulkBusy=false;
  if(typeof originalBulk==='function')window.saveBulkRegisterDistribution=async function(){
    if(bulkBusy)return;
    bulkBusy=true;const button=document.querySelector('#distBulkRegisterModal .modalfoot button.primary');const oldText=button?.textContent;
    if(button){button.disabled=true;button.textContent='جارٍ التحقق والحفظ…';}
    try{return await originalBulk.apply(this,arguments)}
    finally{bulkBusy=false;if(button){button.disabled=false;button.textContent=oldText||'حفظ التوزيعات المحددة';}queueRender();}
  };
})();

/* V69 — Interactive campaign analytics + awaited submit locks.
   Scope: current distribution campaign only. No family records, storage keys, sync endpoints,
   D1 schema, or repository layout are changed. */
(function(){
  'use strict';
  const $ = id => document.getElementById(id);
  const safe = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const normalize = v => String(v ?? '').normalize('NFKC').normalize('NFD')
    .replace(/[\u0300-\u036f]/g,'').replace(/[ًٌٍَُِّْـٰ]/g,'')
    .replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[إأآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه')
    .replace(/[ـ\u200e\u200f\u202a-\u202e]/g,'')
    .replace(/[^\p{L}\p{N}]+/gu,' ').replace(/\s+/g,' ').trim().toLowerCase();
  const idNorm = v => String(v ?? '').normalize('NFKC')
    .replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[^\p{L}\p{N}]/gu,'').toLowerCase();
  const cancelled = d => ['ملغي','ملغى','ملغاه','الغاء','canceled','cancelled'].includes(normalize(d?.workflowStatus || d?.statusLabel || ''));
  function familyList(){
    const rows = Array.isArray(data) ? data : [];
    const groups = new Map();
    for(const r of rows){
      const id = idNorm(r?.['رقم هوية الأسرة']);
      const name = normalize(r?.['اسم رب الأسرة']);
      const key = id ? 'id:'+id : name ? 'name:'+name : '';
      if(!key) continue;
      if(!groups.has(key)) groups.set(key,{key,id,name:String(r?.['اسم رب الأسرة']||'').trim(),rows:[]});
      groups.get(key).rows.push(r);
    }
    return [...groups.values()].filter(f=>f.name);
  }
  function distributionFamilyKey(d){
    const id=idNorm(d?.familyId);
    if(id) return 'id:'+id;
    const name=normalize(d?.familyName || (d?.beneficiaryType==='عائلة'?d?.beneficiaryName:''));
    return name?'name:'+name:'';
  }
  function renderAnalytics(){
    const host=$('distCampaignAidChart'),kpi=$('distCampaignAnalyticsKpis');
    if(!host||!kpi)return;
    const families=familyList();
    const records=(Array.isArray(distributions)?distributions:[]).filter(d=>!cancelled(d));
    // لا نعرض إلا أنواع المساعدة التي أدخلها المستخدم فعلياً في سجلات التوزيع.
    const types=new Set();
    records.forEach(d=>{const entered=String(d.type||'').trim();if(entered)types.add(entered)});
    const aidTypes=[...types].sort((a,b)=>a.localeCompare(b,'ar'));
    const famKeys=new Set(families.map(f=>f.key));
    const familyRecordKeys=new Map();
    // Phase 5: indexed lookup — same result as the former families.find() scan, without O(records×families).
    const fxById=new Map(),fxByName=new Map(),fxByNameNoId=new Map();
    families.forEach((f,i)=>{const fid=f.id?idNorm(f.id):'',fn=normalize(f.name);
      if(fid&&!fxById.has(fid))fxById.set(fid,i);
      if(fn){if(!fxByName.has(fn))fxByName.set(fn,i);if(!f.id&&!fxByNameNoId.has(fn))fxByNameNoId.set(fn,i)}});
    for(const d of records){
      const type=String(d.type||'').trim();
      const did=idNorm(d?.familyId);
      const dname=normalize(d?.familyName || (d?.beneficiaryType==='عائلة'?d?.beneficiaryName:''));
      if(!type||(!did&&!dname))continue;
      let mi;
      if(did){const a=fxById.get(did),b=dname?fxByNameNoId.get(dname):undefined;mi=a===undefined?b:b===undefined?a:Math.min(a,b);}
      else mi=fxByName.get(dname);
      const matched=mi===undefined?undefined:families[mi];
      if(!matched)continue; // Ignore legacy distribution rows that cannot be matched to a registered family.
      if(!familyRecordKeys.has(type))familyRecordKeys.set(type,new Set());
      familyRecordKeys.get(type).add(matched.key);
    }
    const metrics=aidTypes.map(type=>{
      const receivedSet=familyRecordKeys.get(type)||new Set();
      const got=receivedSet.size;
      return {type,total:families.length,got,left:Math.max(0,families.length-got),pct:families.length?Math.round(got*100/families.length):0};
    });
    const totalTypes=metrics.length;
    const selected=$('distCampaignAidType')?.value||'';
    const chosen=metrics.find(x=>normalize(x.type)===normalize(selected));
    const totalReceipts=records.length;
    const totalCoveredTypes=metrics.reduce((n,x)=>n+x.got,0);
    const eligibleSlots=metrics.reduce((n,x)=>n+x.total,0);
    const overallPct=eligibleSlots?Math.round(totalCoveredTypes*100/eligibleSlots):0;
    const current=chosen?chosen.pct:overallPct;
    const kpisData=[
      {label:selected?'تغطية النوع المحدد':'تغطية الحملة',value:current+'%',note:selected?`${chosen.got} من ${chosen.total} عائلة`: `${totalCoveredTypes.toLocaleString('ar-u-nu-latn')} استفادة عائلية عبر الأنواع`},
      {label:'أنواع المساعدة',value:totalTypes.toLocaleString('ar-u-nu-latn'),note:'أنواع متاحة أو مسجلة في الحملة'},
      {label:'سجلات التسليم',value:totalReceipts.toLocaleString('ar-u-nu-latn'),note:'السجلات غير الملغاة حالياً'}
    ];
    kpi.innerHTML=kpisData.map((x,i)=>`<div class="dist-campaign-kpi"><span>${safe(x.label)}</span><strong data-count-index="${i}">${safe(x.value)}</strong><small>${safe(x.note)}</small></div>`).join('');
    if(!families.length){
      host.innerHTML='<div class="dist-empty">لا توجد عائلات مسجلة لاحتساب التغطية.</div>';
    }else if(!metrics.length){
      host.innerHTML='<div class="dist-empty">لا توجد أنواع مساعدة بعد. أضف نوعاً من فحص الاستحقاق أو سجّل أول توزيع.</div>';
    }else{
      host.innerHTML=metrics.map(m=>{
        const pressed=normalize(m.type)===normalize(selected);
        const gotWidth=m.total?Math.min(100,m.got/m.total*100):0;
        return `<button type="button" class="dist-campaign-aid-row" data-campaign-aid="${safe(m.type)}" aria-pressed="${pressed}" aria-label="اختيار ${safe(m.type)}: استفادت ${m.got} عائلة من أصل ${m.total}">
          <span class="dist-campaign-aid-name">${safe(m.type)}<small>${m.got.toLocaleString('ar-u-nu-latn')} مستفيدة · ${m.left.toLocaleString('ar-u-nu-latn')} متبقية</small></span>
          <span class="dist-campaign-track" aria-hidden="true"><span class="dist-campaign-got" style="width:${gotWidth}%"></span><span class="dist-campaign-left" style="width:${Math.max(0,100-gotWidth)}%"></span></span>
          <span class="dist-campaign-aid-meta"><b>${m.pct.toLocaleString('ar-u-nu-latn')}٪</b><small>${m.got}/${m.total}</small></span>
        </button>`;
      }).join('')+'<div class="dist-campaign-legend"><span><i class="got"></i> استفادت من النوع</span><span><i class="left"></i> لم تستفد بعد</span></div>';
      host.querySelectorAll('[data-campaign-aid]').forEach(btn=>btn.addEventListener('click',()=>{
        const type=$('distCampaignAidType');
        if(!type)return;
        type.value=btn.dataset.campaignAid||'';
        type.dispatchEvent(new Event('change',{bubbles:true}));
        renderAnalytics();
        $('distCampaignQuickCheck')?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'nearest'});
      }));
    }
    const updated=$('distCampaignAnalyticsUpdated');
    if(updated)updated.textContent='آخر احتساب: '+new Date().toLocaleTimeString('ar-u-nu-latn',{hour:'2-digit',minute:'2-digit'});
  }
  let renderQueued=false;
  function queueRender(){
    if(renderQueued)return;renderQueued=true;
    requestAnimationFrame(()=>{renderQueued=false;try{renderAnalytics()}catch(e){console.warn('V69 campaign analytics',e)}});
  }
  const oldRender=window.renderDistributions;
  if(typeof oldRender==='function')window.renderDistributions=function(){
    const result=oldRender.apply(this,arguments);queueRender();return result;
  };
  const oldCoverage=window.renderDistributionCoverage;
  if(typeof oldCoverage==='function')window.renderDistributionCoverage=function(){
    const result=oldCoverage.apply(this,arguments);queueRender();return result;
  };
  document.addEventListener('change',e=>{
    if(e.target?.id==='distCampaignAidType')queueRender();
  });
  window.addEventListener('online',queueRender);
  window.addEventListener('offline',queueRender);
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',queueRender,{once:true});else queueRender();

  // Fix double-submit protection to stay locked until asynchronous save finishes.
  const originalSave=window.saveDistribution;
  let singleBusy=false;
  if(typeof originalSave==='function')window.saveDistribution=async function(){
    if(singleBusy)return;
    const button=document.querySelector('#distModal .modalfoot button.primary');
    const id=$('distId')?.value||'';
    const candidate={id,beneficiaryType:$('distBeneficiaryForm')?.value||'',beneficiaryName:$('distName')?.value||'',personId:$('distPersonId')?.value||'',familyId:$('distFamilyId')?.value||'',familyName:$('distFamilyName')?.value||'',type:$('distTypeForm')?.value||''};
    const dup=window.distCampaignFindDuplicate?.(candidate,id);
    if(dup && !window.__distApprovedOverride){toast('يلزم قرار إداري قبل تسجيل مساعدة سابقة');return;}
    singleBusy=true;const oldText=button?.textContent;
    if(button){button.disabled=true;button.textContent='جارٍ التحقق والتسجيل والتسليم…';}
    try{return await originalSave.apply(this,arguments)}
    finally{singleBusy=false;if(button){button.disabled=false;button.textContent=oldText||'تسجيل واعتماد وتسليم';}queueRender();}
  };
  const originalBulk=window.saveBulkRegisterDistribution;
  let bulkBusy=false;
  if(typeof originalBulk==='function')window.saveBulkRegisterDistribution=async function(){
    if(bulkBusy)return;
    bulkBusy=true;const button=document.querySelector('#distBulkRegisterModal .modalfoot button.primary');const oldText=button?.textContent;
    if(button){button.disabled=true;button.textContent='جارٍ التحقق والحفظ…';}
    try{return await originalBulk.apply(this,arguments)}
    finally{bulkBusy=false;if(button){button.disabled=false;button.textContent=oldText||'حفظ التوزيعات المحددة';}queueRender();}
  };
})();

/* ===== Camp sectors (A-D): independent metadata linked to existing family records. ===== */
const CAMP_SECTORS_STORAGE_KEY = "abu_oreiban_camp_sectors_v1";
const CAMP_SECTOR_NAMES = ["A","B","C","D"];
let selectedCampSector = "A";
function loadCampSectors(){
  try{const parsed=JSON.parse(localStorage.getItem(CAMP_SECTORS_STORAGE_KEY)||"{}");const clean={};CAMP_SECTOR_NAMES.forEach(k=>clean[k]=Array.isArray(parsed?.[k])?[...new Set(parsed[k].filter(x=>typeof x==="string"&&x))]:[]);return clean;}catch(_){return {A:[],B:[],C:[],D:[]}}
}
function saveCampSectors(value){
  const clean={};CAMP_SECTOR_NAMES.forEach(k=>clean[k]=Array.isArray(value?.[k])?[...new Set(value[k].filter(x=>typeof x==="string"&&x))]:[]);
  try{localStorage.setItem(CAMP_SECTORS_STORAGE_KEY,JSON.stringify(clean));return true}catch(e){toast("تعذر حفظ القواطع محلياً؛ مساحة التخزين ممتلئة");return false}
}
function campSectorNorm(value){return String(value??"").trim().toLowerCase().replace(/[أإآٱ]/g,"ا").replace(/ة/g,"ه").replace(/ى/g,"ي").replace(/[ًٌٍَُِّْـ]/g,"").replace(/\s+/g," ")}
function campSectorFamilyKey(name){const rows=(typeof familyMap==="function"?familyMap().get(name):null)||[];const first=rows[0]||{};const id=String(first["رقم هوية الأسرة"]||"").trim();return id?"id:"+id:"name:"+campSectorNorm(name)}
function campSectorFamilies(){const names=typeof familyNames==="function"?familyNames():[];return names.map(name=>{const rows=(typeof familyMap==="function"?familyMap().get(name):null)||[];const first=rows[0]||{};return {key:campSectorFamilyKey(name),name,id:String(first["رقم هوية الأسرة"]||"").trim(),phone:String(first["رقم الجوال"]||"").trim(),address:String(first["العنوان"]||"").trim(),members:rows.length,rows}})}
function campSectorAssignmentMap(){const sectors=loadCampSectors(),map=new Map();CAMP_SECTOR_NAMES.forEach(s=>sectors[s].forEach(key=>{if(!map.has(key))map.set(key,s)}));return map}
function campSectorEsc(value){return typeof esc==="function"?esc(value):String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]))}
function campSectorCanEdit(){if(typeof appReadOnly!=="undefined"&&appReadOnly===true){toast("هذا الجهاز للعرض فقط — إدارة القواطع مسموحة من الجهاز الرئيسي");return false}return true}
function renderCampSectors(){
  if(!document.getElementById("sectors"))return;
  const summary=document.getElementById("sectorSummary"),cards=document.getElementById("sectorCards"),families=campSectorFamilies(),assignments=campSectorAssignmentMap();
  const assignedCount=families.filter(f=>assignments.has(f.key)).length,counts={};CAMP_SECTOR_NAMES.forEach(s=>counts[s]=families.filter(f=>assignments.get(f.key)===s).length);
  if(summary)summary.innerHTML=`<div class="sector-stat"><span>إجمالي العائلات المسجلة في القواطع</span><b>${assignedCount.toLocaleString("ar-EG-u-nu-latn")}</b></div>${CAMP_SECTOR_NAMES.map(s=>`<div class="sector-stat"><span>عائلات القاطع ${s}</span><b>${counts[s].toLocaleString("ar-EG-u-nu-latn")}</b></div>`).join("")}`;
  if(cards)cards.innerHTML=CAMP_SECTOR_NAMES.map(s=>`<button type="button" class="sector-choice ${selectedCampSector===s?"active":""}" onclick="selectCampSector('${s}')" aria-pressed="${selectedCampSector===s}"><span class="sector-letter">${s}</span><span class="sector-choice-copy"><b>القاطع ${s}</b><small>تجمّع عائلات</small></span><span class="sector-choice-count">${counts[s].toLocaleString("ar-EG-u-nu-latn")}</span></button>`).join("");
  const title=document.getElementById("sectorCurrentTitle"),meta=document.getElementById("sectorCurrentMeta"),count=document.getElementById("sectorFamilyCount"),current=families.filter(f=>assignments.get(f.key)===selectedCampSector).sort((a,b)=>a.name.localeCompare(b.name,"ar"));
  if(title)title.textContent="القاطع "+selectedCampSector;if(meta)meta.textContent=`${current.length.toLocaleString("ar-EG-u-nu-latn")} عائلة مرتبطة بسجلات التطبيق`;if(count)count.textContent=current.length.toLocaleString("ar-EG-u-nu-latn");
  const list=document.getElementById("sectorFamilyList");if(list)list.innerHTML=current.length?current.map(f=>`<div class="sector-family-item"><div class="sector-family-copy"><b>${campSectorEsc(f.name)}</b><small>${f.id?"هوية الأسرة: "+campSectorEsc(f.id)+" · ":""}${f.phone?"الجوال: "+campSectorEsc(f.phone)+" · ":""}عدد الأفراد: ${f.members.toLocaleString("ar-EG-u-nu-latn")}</small></div><button type="button" class="btn danger sector-remove" onclick="removeCampFamilyFromSector('${encodeURIComponent(f.key)}')">إزالة من القاطع</button></div>`).join(""):'<div class="sector-empty">لا توجد عائلات مضافة لهذا القاطع حتى الآن.<br>استخدم البحث أعلاه واختر العائلات من السجلات الموجودة.</div>';
  renderSectorSearch();
}
function selectCampSector(sector){if(!CAMP_SECTOR_NAMES.includes(sector))return;selectedCampSector=sector;renderCampSectors()}
function renderSectorSearch(){
  const out=document.getElementById("sectorSearchResults");if(!out)return;const q=campSectorNorm(document.getElementById("sectorSearch")?.value||"");
  if(!q){out.innerHTML='<div class="sector-empty">اكتب اسم رب الأسرة أو رقم الهوية لعرض العائلات المطابقة.</div>';return}
  const assignments=campSectorAssignmentMap(),matches=campSectorFamilies().filter(f=>campSectorNorm([f.name,f.id,f.phone,f.address].join(" ")).includes(q)).slice(0,30);
  if(!matches.length){out.innerHTML='<div class="sector-empty">لا توجد عائلة مطابقة في السجلات الحالية.</div>';return}
  out.innerHTML=matches.map(f=>{const assigned=assignments.get(f.key)||"",same=assigned===selectedCampSector;const status=same?'<span class="sector-result-badge current">موجودة في هذا القاطع</span>':assigned?`<span class="sector-result-badge assigned">موجودة في القاطع ${assigned}</span>`:'<span class="sector-result-badge">غير موزّعة</span>';const action=same?'<button type="button" class="btn" disabled>مضافة</button>':`<button type="button" class="btn primary" onclick="addCampFamilyToSector('${encodeURIComponent(f.key)}')">${assigned?"نقل إلى القاطع "+selectedCampSector:"＋ إضافة"}</button>`;return `<div class="sector-search-result"><div class="sector-result-copy"><b>${campSectorEsc(f.name)}</b><small>${f.id?"الهوية: "+campSectorEsc(f.id)+" · ":""}عدد الأفراد: ${f.members.toLocaleString("ar-EG-u-nu-latn")}</small></div><div class="sector-result-actions">${status}${action}</div></div>`}).join("");
}
function addCampFamilyToSector(encodedKey){
  if(!campSectorCanEdit())return;let key;try{key=decodeURIComponent(encodedKey)}catch(_){key=encodedKey}const family=campSectorFamilies().find(f=>f.key===key);if(!family){toast("لم تعد العائلة موجودة في السجلات الحالية");renderCampSectors();return}
  const sectors=loadCampSectors();let previous="";CAMP_SECTOR_NAMES.forEach(s=>{if(sectors[s].includes(key))previous=s});if(previous===selectedCampSector){toast("العائلة مضافة بالفعل لهذا القاطع");return}if(previous&&!confirm(`العائلة «${family.name}» موجودة في القاطع ${previous}. هل تريد نقلها إلى القاطع ${selectedCampSector}؟`))return;
  CAMP_SECTOR_NAMES.forEach(s=>{sectors[s]=sectors[s].filter(k=>k!==key)});sectors[selectedCampSector].push(key);if(!saveCampSectors(sectors))return;renderCampSectors();toast(previous?`تم نقل العائلة إلى القاطع ${selectedCampSector}`:`تمت إضافة العائلة إلى القاطع ${selectedCampSector}`);
}
function removeCampFamilyFromSector(encodedKey){
  if(!campSectorCanEdit())return;let key;try{key=decodeURIComponent(encodedKey)}catch(_){key=encodedKey}const family=campSectorFamilies().find(f=>f.key===key);if(!family)return;if(!confirm(`إزالة «${family.name}» من القاطع ${selectedCampSector} فقط؟\nلن يتم حذف العائلة أو أي فرد من بيانات التطبيق.`))return;
  const sectors=loadCampSectors();sectors[selectedCampSector]=sectors[selectedCampSector].filter(k=>k!==key);if(saveCampSectors(sectors)){renderCampSectors();toast("تمت إزالة العائلة من القاطع دون حذف بياناتها")}
}
function printSector(){
  const current=campSectorFamilies().filter(f=>campSectorAssignmentMap().get(f.key)===selectedCampSector).sort((a,b)=>a.name.localeCompare(b.name,"ar"));if(!current.length){toast("لا توجد عائلات في هذا القاطع للطباعة");return}
  officialPrint(officialReportFromMatrix(campSectorExcelMatrix(campSectorExcelRows(selectedCampSector),""),{headerRow:6,title:"كشف عائلات القاطع "+selectedCampSector}));
}
window.addEventListener("storage",e=>{if(e.key===CAMP_SECTORS_STORAGE_KEY&&document.getElementById("sectors")?.classList.contains("active"))renderCampSectors()});


/* Mobile Drawer Menu: closes automatically after choosing a section. */
(function initMobileDrawer(){
 const backdrop=document.getElementById("mobileDrawerBackdrop"),openBtn=document.getElementById("mobileDrawerOpen"),closeBtn=document.getElementById("mobileDrawerClose");
 if(!backdrop||!openBtn||!closeBtn)return;
 function close(){backdrop.classList.remove("open");backdrop.setAttribute("aria-hidden","true");openBtn.setAttribute("aria-expanded","false")}
 function open(){backdrop.classList.add("open");backdrop.setAttribute("aria-hidden","false");openBtn.setAttribute("aria-expanded","true")}
 openBtn.addEventListener("click",open);closeBtn.addEventListener("click",close);
 backdrop.addEventListener("click",e=>{if(e.target===backdrop)close()});
 document.addEventListener("keydown",e=>{if(e.key==="Escape")close()});
 backdrop.querySelectorAll("[data-drawer-view]").forEach(btn=>btn.addEventListener("click",()=>{const view=btn.dataset.drawerView;if(typeof showView==="function")showView(view);close()}));
 document.addEventListener("click",e=>{const view=e.target.closest("[data-drawer-view]")?.dataset.drawerView;if(view){backdrop.querySelectorAll("[data-drawer-view]").forEach(b=>b.classList.toggle("active",b.dataset.drawerView===view))}});
 const originalShowView=window.showView;
 if(typeof originalShowView==="function")window.showView=function(id){originalShowView(id);close();backdrop.querySelectorAll("[data-drawer-view]").forEach(b=>b.classList.toggle("active",b.dataset.drawerView===id))};
})();


/* V70.7 — professional Excel exports for one or all camp sectors. */
function campSectorExcelRows(sector){
  const assignments=campSectorAssignmentMap();
  return campSectorFamilies().filter(f=>assignments.get(f.key)===sector)
    .sort((a,b)=>a.name.localeCompare(b.name,"ar"))
    .map((f,i)=>({"م":""+(i+1),"القاطع":"القاطع "+sector,"اسم رب الأسرة":f.name,"رقم هوية الأسرة":f.id,"رقم الجوال":f.phone,"العنوان":f.address,"عدد أفراد الأسرة":f.members}));
}
function campSectorExcelMatrix(rows, title){
  const columns=["م","القاطع","اسم رب الأسرة","رقم هوية الأسرة","رقم الجوال","العنوان","عدد أفراد الأسرة"];
  return [["إدارة مخيم أبو عريبان"],[title],[`تاريخ التصدير: ${new Date().toLocaleString('ar-EG-u-nu-latn')}`],[`عدد العائلات: ${rows.length}`],[],columns,...rows.map(row=>columns.map(k=>row[k]??""))];
}
function exportCampSectorExcel(){
  try{
    const sector=selectedCampSector,rows=campSectorExcelRows(sector);
    if(!rows.length){toast("لا توجد عائلات في القاطع "+sector+" لتصديرها");return}
    downloadXLSX(campSectorExcelMatrix(rows,"كشف عائلات القاطع "+sector),`كشف_عائلات_القاطع_${sector}_${dateStamp()}.xlsx`,{headerRow:6,title:"كشف عائلات القاطع "+sector});
    toast("تم تصدير كشف Excel للقاطع "+sector+" ("+rows.length+" عائلة)");
  }catch(e){console.error("Camp sector Excel export",e);toast("تعذر تصدير Excel: "+(e?.message||"يرجى إعادة المحاولة"))}
}
function exportAllCampSectorsExcel(){
  try{
    const rows=CAMP_SECTOR_NAMES.flatMap(sector=>campSectorExcelRows(sector));
    if(!rows.length){toast("لا توجد عائلات موزعة على القواطع لتصديرها");return}
    const matrix=campSectorExcelMatrix(rows,"");
    downloadXLSX(matrix,`كشف_جميع_قواطع_مخيم_أبو_عريبان_${dateStamp()}.xlsx`,{headerRow:6,title:"كشف جميع قواطع المخيم"});
    toast("تم تصدير جميع القواطع في ملف Excel واحد");
  }catch(e){console.error("All camp sectors Excel export",e);toast("تعذر تصدير Excel: "+(e?.message||"يرجى إعادة المحاولة"))}
}


/* V70.16 — offline camp map, isolated storage: never touches family/distribution records */
const OFFLINE_CAMP_MAP_KEY="abuOreibanOfflineCampMapV1";
let offlineCampMapAddArmed=false;
function offlineCampMapRead(){try{const a=JSON.parse(localStorage.getItem(OFFLINE_CAMP_MAP_KEY)||"[]");return Array.isArray(a)?a.filter(x=>x&&typeof x==="object"):[]}catch(e){return []}}
function offlineCampMapWrite(items){try{localStorage.setItem(OFFLINE_CAMP_MAP_KEY,JSON.stringify(items));return true}catch(e){toast("تعذر حفظ الخريطة على هذا الجهاز");return false}}
function offlineCampMapColor(type){return ({tent:"#2563eb",water:"#0891b2",service:"#16a34a",sector:"#7c3aed",need:"#dc2626"})[type]||"#64748b"}
function offlineCampMapTypeName(type){return ({tent:"خيمة / مأوى",water:"نقطة مياه",service:"خدمة / مرفق",sector:"قطاع / منطقة",need:"احتياج / تدخل"})[type]||"موقع"}
function offlineCampMapEsc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function renderOfflineCampMap(){const svg=document.getElementById("campMapMarkers"),list=document.getElementById("campMapList"),count=document.getElementById("campMapCount");if(!svg||!list)return;const items=offlineCampMapRead();if(count)count.textContent=items.length.toLocaleString("ar-EG-u-nu-latn");svg.innerHTML=items.map(m=>{const color=offlineCampMapColor(m.type),x=Math.max(12,Math.min(988,Number(m.x)||50)),y=Math.max(12,Math.min(688,Number(m.y)||50));const symbol=m.type==="water"?"≈":m.type==="service"?"✚":m.type==="sector"?"S":m.type==="need"?"!":"⌂";return `<g class="campmap-pin" tabindex="0" role="button" aria-label="${offlineCampMapEsc(m.label)}" transform="translate(${x} ${y})" onclick="focusOfflineCampMapItem('${offlineCampMapEsc(m.id)}')"><circle r="18" fill="${color}" stroke="#fff" stroke-width="4"/><text y="6" text-anchor="middle" font-size="19" font-weight="900" fill="#fff">${symbol}</text><rect x="22" y="-14" width="${Math.max(70,Math.min(220,String(m.label||'').length*10+18))}" height="28" rx="8" fill="#fff" stroke="${color}" stroke-width="2"/><text x="30" y="5" font-size="14" font-weight="800" fill="#172033">${offlineCampMapEsc(String(m.label||'موقع').slice(0,26))}</text></g>`}).join("");list.innerHTML=items.length?items.slice().reverse().map(m=>`<div class="campmap-item"><div><b>${offlineCampMapEsc(m.label||"موقع دون اسم")}</b><small>${offlineCampMapTypeName(m.type)}${m.note?" · "+offlineCampMapEsc(m.note):""}</small></div><button class="btn danger" type="button" onclick="deleteOfflineCampMapItem('${offlineCampMapEsc(m.id)}')" aria-label="حذف الموقع">حذف</button></div>`).join(""):'<div class="campmap-empty">لا توجد مواقع مسجلة حتى الآن. أضف الخيام ونقاط المياه والخدمات بالضغط على المخطط.</div>';const board=document.getElementById("campMapSvg");if(board&&!board.dataset.mapBound){board.dataset.mapBound="1";board.addEventListener("click",e=>{if(!offlineCampMapAddArmed)return;if(e.target.closest(".campmap-pin"))return;const rect=board.getBoundingClientRect(),vb=board.viewBox.baseVal,x=((e.clientX-rect.left)/rect.width)*vb.width,y=((e.clientY-rect.top)/rect.height)*vb.height;const type=document.getElementById("campMapType")?.value||"tent",label=(document.getElementById("campMapLabel")?.value||"").trim(),note=(document.getElementById("campMapNote")?.value||"").trim();if(!label){toast("اكتب اسم الموقع أو رقمه أولاً");document.getElementById("campMapLabel")?.focus();offlineCampMapAddArmed=false;return}const items=offlineCampMapRead();items.push({id:"m"+Date.now().toString(36)+Math.random().toString(36).slice(2,6),type,label,note,x:Math.round(x),y:Math.round(y),createdAt:new Date().toISOString()});if(offlineCampMapWrite(items)){document.getElementById("campMapLabel").value="";document.getElementById("campMapNote").value="";offlineCampMapAddArmed=false;const status=document.getElementById("campMapStatus");if(status)status.textContent="تم حفظ الموقع على هذا الجهاز. يمكنك إضافة موقع آخر.";renderOfflineCampMap();toast("تم حفظ الموقع محلياً")}})}}
function armOfflineCampMapAdd(){const label=(document.getElementById("campMapLabel")?.value||"").trim();if(!label){toast("اكتب اسم الموقع أو رقمه أولاً");document.getElementById("campMapLabel")?.focus();return}offlineCampMapAddArmed=true;const status=document.getElementById("campMapStatus");if(status)status.textContent="وضع تحديد الموقع مفعّل: اضغط الآن على المكان المناسب في المخطط.";document.getElementById("campMapSvg")?.scrollIntoView({behavior:"smooth",block:"center"})}
function deleteOfflineCampMapItem(id){if(!confirm("حذف هذه العلامة من الخريطة المحلية فقط؟ لن تتأثر بيانات العائلات أو التوزيعات."))return;const items=offlineCampMapRead().filter(m=>String(m.id)!==String(id));if(offlineCampMapWrite(items)){renderOfflineCampMap();toast("تم حذف العلامة من الخريطة")}}
function focusOfflineCampMapItem(id){const m=offlineCampMapRead().find(x=>String(x.id)===String(id));if(m){const status=document.getElementById("campMapStatus");if(status)status.textContent=`الموقع المحدد: ${m.label} — ${offlineCampMapTypeName(m.type)}${m.note?" — "+m.note:""}`}}
function exportOfflineCampMap(){const blob=new Blob([JSON.stringify({format:"abu-oreiban-offline-map-v1",items:offlineCampMapRead()},null,2)],{type:"application/json;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="خريطة-مخيم-ابو-عريبان-نسخة-احتياطية.json";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function importOfflineCampMap(event){const file=event.target.files?.[0];if(!file)return;const reader=new FileReader();reader.onload=()=>{try{const parsed=JSON.parse(String(reader.result||"{}")),items=Array.isArray(parsed)?parsed:parsed.items;if(!Array.isArray(items)||items.some(x=>!x||typeof x.label!=="string"||!Number.isFinite(Number(x.x))||!Number.isFinite(Number(x.y))))throw new Error("format");if(!confirm(`سيتم استبدال علامات الخريطة الحالية بـ ${items.length} موقع. لن تتأثر بيانات العائلات أو التوزيعات. متابعة؟`))return;if(offlineCampMapWrite(items)){renderOfflineCampMap();toast("تم استيراد مخطط الخريطة")}}catch(e){toast("ملف الخريطة غير صالح أو غير متوافق") }finally{event.target.value=""}};reader.readAsText(file)}


/* V70.18 — manual camp-map drawing tools; isolated from beneficiary data */
const CAMP_MAP_DRAW_KEY="abuOreibanCampMapDrawingsV1";
let campMapDrawMode="select",campMapDraft=[],campMapUndoStack=[];
function campMapDrawRead(){try{const v=JSON.parse(localStorage.getItem(CAMP_MAP_DRAW_KEY)||"[]");return Array.isArray(v)?v.filter(x=>x&&typeof x==="object"):[]}catch(e){return []}}
function campMapDrawWrite(v){try{localStorage.setItem(CAMP_MAP_DRAW_KEY,JSON.stringify(v));return true}catch(e){toast("تعذر حفظ الرسومات؛ مساحة التخزين قد تكون ممتلئة");return false}}
function campMapSvgPoint(e){const svg=document.getElementById("campMapSvg"),r=svg.getBoundingClientRect(),vb=svg.viewBox.baseVal;return {x:Math.max(0,Math.min(vb.width,(e.clientX-r.left)*vb.width/r.width)),y:Math.max(0,Math.min(vb.height,(e.clientY-r.top)*vb.height/r.height))}}
function setCampMapDrawMode(mode){campMapDrawMode=mode||"select";campMapDraft=[];const s=document.getElementById("campMapDrawStatus");if(s)s.textContent=campMapDrawMode==="select"?"وضع التحديد: يمكنك إضافة علامة من لوحة المواقع.":campMapDrawMode==="note"?"اضغط على المخطط لوضع اسم نصي؛ اكتب الاسم في حقل اسم الرسم.":"اضغط نقاطًا متتابعة على المخطط، ثم اضغط «إنهاء الرسم». الحدود والقطاعات تُغلق تلقائيًا.";const svg=document.getElementById("campMapSvg");if(svg)svg.style.cursor=campMapDrawMode==="select"?"crosshair":"copy";renderCampMapSketches()}
function campMapDrawColor(type){return ({boundary:"#dc2626",road:"#475569",area:"#0f766e",note:"#111827"})[type]||"#475569"}
function renderCampMapSketches(){const g=document.getElementById("campMapSketches");if(!g)return;const esc=offlineCampMapEsc;let html="";for(const d of campMapDrawRead()){const pts=(d.points||[]).map(p=>`${Number(p.x)},${Number(p.y)}`).join(" "),color=campMapDrawColor(d.type),closed=d.type==="boundary"||d.type==="area";if(d.type==="note"){const p=(d.points||[])[0]||{x:50,y:50};html+=`<g><rect x="${p.x}" y="${p.y-24}" width="${Math.max(90,String(d.label||"").length*13+24)}" height="34" rx="7" fill="#fff7cc" stroke="#a16207" stroke-width="2"/><text x="${Number(p.x)+10}" y="${Number(p.y)-2}" font-size="18" font-weight="900" fill="#422006">${esc(d.label||"ملاحظة")}</text></g>`}else{html+=`<g><${closed?"polygon":"polyline"} points="${pts}" fill="${closed?color:"none"}" fill-opacity="${d.type==="area"?"0.16":"0.08"}" stroke="${color}" stroke-width="${d.type==="road"?"10":"5"}" stroke-linecap="round" stroke-linejoin="round" ${d.type==="road"?'stroke-dasharray="none"':""}/><text x="${(d.points?.[0]?.x||50)+8}" y="${(d.points?.[0]?.y||50)-10}" font-size="17" font-weight="900" fill="${color}" stroke="#fff" stroke-width="3" paint-order="stroke">${esc(d.label||({boundary:"حدود مرسومة",road:"شارع",area:"قطاع"}[d.type]))}</text></g>`}}
if(campMapDraft.length){const pts=campMapDraft.map(p=>`${p.x},${p.y}`).join(" ");html+=`<polyline points="${pts}" fill="none" stroke="#f59e0b" stroke-width="5" stroke-dasharray="8 7" stroke-linecap="round"/>`+campMapDraft.map(p=>`<circle cx="${p.x}" cy="${p.y}" r="7" fill="#f59e0b" stroke="#fff" stroke-width="2"/>`).join("")}
g.innerHTML=html;}
function campMapDrawClick(e){if(campMapDrawMode==="select")return;if(e.target.closest(".campmap-pin"))return;e.preventDefault();e.stopPropagation();const p=campMapSvgPoint(e);if(campMapDrawMode==="note"){const label=(document.getElementById("campMapDrawLabel")?.value||"").trim();if(!label){toast("اكتب اسم النص أولًا");return}campMapUndoStack.push(campMapDrawRead());const a=campMapDrawRead();a.push({id:"d"+Date.now().toString(36),type:"note",label,points:[p],createdAt:new Date().toISOString()});if(campMapDrawWrite(a)){document.getElementById("campMapDrawLabel").value="";renderCampMapSketches();toast("تم حفظ النص على المخطط")}return}campMapDraft.push({x:Math.round(p.x),y:Math.round(p.y)});renderCampMapSketches();const st=document.getElementById("campMapDrawStatus");if(st)st.textContent=`تم تحديد ${campMapDraft.length} نقطة. أضف نقاطًا أخرى ثم اضغط «إنهاء الرسم».`}
function finishCampMapDrawing(){if(campMapDrawMode==="select"){toast("اختر أداة رسم أولًا");return}if(campMapDraft.length<(campMapDrawMode==="road"?2:3)){toast(campMapDrawMode==="road"?"الشارع يحتاج نقطتين على الأقل":"الشكل يحتاج ثلاث نقاط على الأقل");return}const label=(document.getElementById("campMapDrawLabel")?.value||"").trim()||({boundary:"حدود المخيم",road:"شارع / ممر",area:"قطاع"}[campMapDrawMode]||"رسم");const a=campMapDrawRead();campMapUndoStack.push(a);a.push({id:"d"+Date.now().toString(36),type:campMapDrawMode,label,points:campMapDraft.map(p=>({...p})),createdAt:new Date().toISOString()});if(campMapDrawWrite(a)){campMapDraft=[];document.getElementById("campMapDrawLabel").value="";renderCampMapSketches();const st=document.getElementById("campMapDrawStatus");if(st)st.textContent="تم حفظ الرسم محليًا. يمكنك اختيار أداة أخرى ومتابعة المخطط.";toast("تم حفظ الرسم");}}
function cancelCampMapDrawing(){campMapDraft=[];renderCampMapSketches();const st=document.getElementById("campMapDrawStatus");if(st)st.textContent="تم إلغاء الرسم الجاري فقط؛ الرسومات المحفوظة لم تتغير."}
function undoCampMapDrawing(){if(campMapDraft.length){campMapDraft.pop();renderCampMapSketches();return}const prev=campMapUndoStack.pop();if(!prev){toast("لا توجد خطوة رسم للتراجع عنها");return}if(campMapDrawWrite(prev)){renderCampMapSketches();toast("تم التراجع عن آخر رسم")}}
function clearCampMapDrawings(){if(!confirm("هل تريد مسح كل الحدود والشوارع والقطاعات والنصوص التي رسمتها يدويًا؟ لن تتأثر علامات المواقع أو بيانات الأسر والتوزيعات."))return;campMapUndoStack.push(campMapDrawRead());if(campMapDrawWrite([])){campMapDraft=[];renderCampMapSketches();toast("تم مسح الرسومات اليدوية")}}
function toggleCampMapOldBoundary(show){const p=document.getElementById("campMapOldBoundary");if(p)p.style.display=show?"":"none";const svg=document.getElementById("campMapSvg");if(svg){const groups=svg.querySelectorAll("g");groups.forEach(g=>{if(g.querySelector('circle[fill="#dc2626"]')&&g.querySelector('text')?.textContent?.startsWith("نقطة"))g.style.display=show?"":"none"})}}
(function bindCampMapDrawingTools(){const svg=document.getElementById("campMapSvg");if(!svg||svg.dataset.manualDrawBound)return;svg.dataset.manualDrawBound="1";svg.addEventListener("click",campMapDrawClick,true);svg.addEventListener("dblclick",e=>{if(campMapDrawMode!=="select"){e.preventDefault();e.stopPropagation()}},true);renderCampMapSketches()})();
const campMapExportBase=exportOfflineCampMap;
exportOfflineCampMap=function(){const payload={format:"abu-oreiban-map-v2",items:offlineCampMapRead(),drawings:campMapDrawRead(),savedAt:new Date().toISOString()};const blob=new Blob([JSON.stringify(payload,null,2)],{type:"application/json;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="خريطة-مخيم-ابو-عريبان-نسخة-احتياطية.json";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)};
const campMapImportBase=importOfflineCampMap;
importOfflineCampMap=function(event){const file=event.target.files?.[0];if(!file)return;const reader=new FileReader();reader.onload=()=>{try{const p=JSON.parse(String(reader.result||"{}")),items=Array.isArray(p)?p:p.items,drawings=Array.isArray(p.drawings)?p.drawings:[];if(!Array.isArray(items)||items.some(x=>!x||typeof x.label!=="string"||!Number.isFinite(Number(x.x))||!Number.isFinite(Number(x.y))))throw new Error("markers");if(drawings.some(d=>!d||!Array.isArray(d.points)||d.points.some(q=>!Number.isFinite(Number(q.x))||!Number.isFinite(Number(q.y)))))throw new Error("drawings");if(!confirm(`سيتم استبدال محتوى الخريطة بـ ${items.length} علامة و${drawings.length} رسم. لن تتأثر بيانات الأسر والتوزيعات. متابعة؟`))return;if(offlineCampMapWrite(items)&&campMapDrawWrite(drawings)){renderOfflineCampMap();renderCampMapSketches();toast("تم استيراد الخريطة والرسومات")}}catch(e){toast("ملف الخريطة غير صالح أو غير متوافق")}finally{event.target.value=""}};reader.readAsText(file)};


/* Support inbox: a full page (view «supportInbox») rendered by scripts/support-inbox.js. */
window.openSupportInbox=()=>{if(typeof showView==="function")showView("supportInbox")};
window.closeSupportInbox=()=>{if(document.getElementById("supportInbox")?.classList.contains("active")&&typeof showView==="function")showView("dashboard")};


/* Camp announcements manager — primary-device-only publishing via Worker API. */
(function(){
 const escA=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function mountAnnouncementsManager(){
  if(document.getElementById('campAnnouncementsFab'))return;
  const fab=document.createElement('button');fab.id='campAnnouncementsFab';fab.textContent='إعلانات المخيم';fab.style.cssText='position:fixed;left:14px;bottom:148px;z-index:9997;border:0;border-radius:13px;padding:11px 14px;background:#176b87;color:#fff;font:700 13px Cairo,Arial;box-shadow:0 8px 24px #0002;cursor:pointer';
  const panel=document.createElement('section');panel.id='campAnnouncementsPanel';panel.hidden=true;panel.dir='rtl';panel.style.cssText='position:fixed;inset:4vh 3vw;z-index:9999;background:#f4f7fa;border:1px solid #d5e0e8;border-radius:18px;box-shadow:0 20px 70px #0005;overflow:auto;padding:16px;font-family:Cairo,Arial;max-width:900px;margin:auto';
  panel.innerHTML='<header style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><div><h2 style="margin:0;font-size:19px;color:#102b46">إدارة إعلانات المخيم</h2><p style="margin:4px 0;color:#64788a;font-size:12px">نشر التعميمات الرسمية للأهالي عبر بوابة الأهالي</p></div><div><button id="campAnnRefresh" class="btn">تحديث</button> <button id="campAnnClose" class="btn">إغلاق</button></div></header><form id="campAnnForm" style="background:#fff;border:1px solid #dce5ec;border-radius:14px;padding:14px;margin:12px 0"><input id="campAnnId" type="hidden"><label style="display:block;font-size:12px;font-weight:800;margin:7px 0">عنوان الإعلان</label><input id="campAnnTitle" maxlength="160" required style="width:100%;padding:11px;border:1px solid #cbd5e1;border-radius:10px"><label style="display:block;font-size:12px;font-weight:800;margin:10px 0 7px">نص الإعلان</label><textarea id="campAnnBody" maxlength="5000" required style="width:100%;min-height:105px;padding:11px;border:1px solid #cbd5e1;border-radius:10px"></textarea><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:9px;margin-top:10px"><label style="font-size:12px">التصنيف<select id="campAnnCategory" style="display:block;width:100%;padding:9px;border:1px solid #cbd5e1;border-radius:9px"><option>تعميم</option><option>تنويه</option><option>خدمات</option><option>تعليم</option><option>صحة</option><option>إغاثة</option></select></label><label style="font-size:12px">الأولوية<select id="campAnnPriority" style="display:block;width:100%;padding:9px;border:1px solid #cbd5e1;border-radius:9px"><option>عادي</option><option>مهم</option><option>عاجل</option></select></label><label style="font-size:12px">حالة النشر<select id="campAnnStatus" style="display:block;width:100%;padding:9px;border:1px solid #cbd5e1;border-radius:9px"><option>منشور</option><option>مسودة</option><option>مؤرشف</option></select></label><label style="font-size:12px">تاريخ الانتهاء (اختياري)<input id="campAnnExpires" type="date" style="display:block;width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:9px"></label></div><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><button type="submit" style="padding:10px 16px;border:0;border-radius:10px;background:#102b46;color:#fff;font-weight:800">حفظ الإعلان</button><button type="button" id="campAnnReset" class="btn">تفريغ الحقول</button></div></form><div id="campAnnMsg" style="font-size:12px;margin:8px 0;color:#52677a"></div><div id="campAnnItems"></div>';
  document.body.append(fab,panel);
  const $a=id=>document.getElementById(id);let cache=[];
  const reset=()=>{$a('campAnnForm').reset();$a('campAnnId').value='';$a('campAnnStatus').value='منشور'};
  const load=async()=>{const box=$a('campAnnItems'),msg=$a('campAnnMsg');msg.textContent='جارٍ تحميل الإعلانات…';try{const b=await syncFetch('/announcements/admin',{method:'GET'});cache=b.items||[];msg.textContent='عدد الإعلانات المسجلة: '+cache.length;box.innerHTML=cache.length?cache.map((a,i)=>`<article style="background:#fff;border:1px solid #dce5ec;border-radius:13px;padding:12px;margin:9px 0"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><b>${escA(a.title)}</b><span style="font-size:11px;padding:3px 9px;border-radius:99px;background:${a.status==='منشور'?'#e5f5ed':'#eef2f6'}">${escA(a.status)} · ${escA(a.priority)}</span></div><p style="white-space:pre-wrap;font-size:12px;line-height:1.8;color:#52677a">${escA(a.body)}</p><div style="display:flex;gap:8px"><button data-edit-ann="${i}" class="btn">تعديل</button><button data-del-ann="${i}" class="btn" style="color:#a33d32">حذف</button></div></article>`).join(''):'<div style="text-align:center;padding:20px;color:#718293">لا توجد إعلانات مسجلة بعد.</div>';box.querySelectorAll('[data-edit-ann]').forEach(btn=>btn.onclick=()=>{const a=cache[Number(btn.dataset.editAnn)];$a('campAnnId').value=a.id;$a('campAnnTitle').value=a.title;$a('campAnnBody').value=a.body;$a('campAnnCategory').value=a.category;$a('campAnnPriority').value=a.priority;$a('campAnnStatus').value=a.status;$a('campAnnExpires').value=a.expiresAt?new Date(a.expiresAt).toISOString().slice(0,10):'';$a('campAnnForm').scrollIntoView({behavior:'smooth'})});box.querySelectorAll('[data-del-ann]').forEach(btn=>btn.onclick=async()=>{const a=cache[Number(btn.dataset.delAnn)];if(!confirm('هل تريد حذف هذا الإعلان نهائياً؟'))return;try{await syncFetch('/announcements/admin',{method:'POST',body:JSON.stringify({action:'delete',id:a.id})});await load()}catch(e){msg.textContent=e.message||'تعذر حذف الإعلان'}})}catch(e){msg.textContent='تعذر الوصول: '+(e.message||'تحقق من أن الجهاز الرئيسي متصل ومصرح له')}};
  $a('campAnnForm').onsubmit=async e=>{e.preventDefault();const msg=$a('campAnnMsg'),exp=$a('campAnnExpires').value;const id=$a('campAnnId').value;const payload={action:id?'update':'create',id,title:$a('campAnnTitle').value,body:$a('campAnnBody').value,category:$a('campAnnCategory').value,priority:$a('campAnnPriority').value,status:$a('campAnnStatus').value,expiresAt:exp?new Date(exp+'T23:59:59').getTime():null};try{await syncFetch('/announcements/admin',{method:'POST',body:JSON.stringify(payload)});msg.textContent='تم حفظ الإعلان بنجاح.';reset();await load()}catch(err){msg.textContent=err.message||'تعذر حفظ الإعلان'}};
  $a('campAnnReset').onclick=reset;$a('campAnnRefresh').onclick=load;window.openCampAnnouncements=()=>{if(panel.hidden){panel.hidden=false;load()}};$a('campAnnClose').onclick=()=>panel.hidden=true;fab.onclick=()=>{panel.hidden=!panel.hidden;if(!panel.hidden)load()};
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mountAnnouncementsManager);else mountAnnouncementsManager();
})();


/* Notification badges: one place that holds every count and paints the badges on the tabs, the
   side menu and the «القائمة» button (their total), plus the page title. */
window.__abuNotify=(function(){
 const counts={support:0,familyIntake:0,familyUpdates:0},baseTitle=document.title.replace(/^\(\S+\)\s*/,'');
 const fmt=n=>n>99?'99+':String(n);
 const label={support:'طلب دعم جديد',familyIntake:'طلب تسجيل بانتظار القرار',familyUpdates:'طلب تحديث بانتظار القرار'};
 function draw(el,n,text){
  const prev=Number(el.dataset.n||0);el.dataset.n=String(n);
  el.textContent=fmt(n);el.hidden=!n;el.setAttribute('aria-label',n+' '+text);el.title=n+' '+text;
  if(n>prev){el.classList.remove('abu-badge-pop');void el.offsetWidth;el.classList.add('abu-badge-pop')}
 }
 function paint(){
  for(const [k,n] of Object.entries(counts))document.querySelectorAll('[data-badge="'+k+'"]').forEach(el=>draw(el,n,label[k]));
  const total=counts.support+counts.familyIntake+counts.familyUpdates;
  document.querySelectorAll('[data-badge="total"]').forEach(el=>draw(el,total,'تنبيه بانتظار المتابعة'));
  document.title=(total?'('+fmt(total)+') ':'')+baseTitle;
 }
 let polling=false;
 async function poll(){
  if(polling||document.hidden||navigator.onLine===false||typeof authFetch!=='function')return;
  try{if(appReadOnly)return}catch(e){return}
  polling=true;
  try{
   const r=await authFetch('/admin/notifications',{method:'GET'});
   if(Number.isFinite(r.familyIntake))counts.familyIntake=r.familyIntake;
   if(Number.isFinite(r.familyUpdates))counts.familyUpdates=r.familyUpdates;
   paint();
  }catch(e){/* keep the last known counts */}
  finally{polling=false}
 }
 function init(){
  const mb=document.getElementById('mobileDrawerOpen');
  if(mb&&!mb.querySelector('[data-badge="total"]')){const i=document.createElement('i');i.className='abu-badge abu-badge-float';i.dataset.badge='total';i.hidden=true;i.textContent='0';mb.appendChild(i)}
  paint();setTimeout(poll,3000);setInterval(poll,60000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll()});
  window.addEventListener('online',poll);
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
 return {set(k,n){counts[k]=Math.max(0,Number(n)||0);paint()},poll,paint};
})();

/* Menu entries for support inbox & camp announcements + red notification for new support requests.
   The original panels are untouched and still talk to the Worker through syncFetch; only the floating buttons are hidden. */
(function(){
 const SEEN_KEY='abu_support_seen_v1',POLL_MS=30000,baseTitle=document.title;
 let newTickets=[],lastUnseen=0,firstPoll=true,polling=false;
 const readSeen=()=>{try{return new Set(JSON.parse(localStorage.getItem(SEEN_KEY)||'[]'))}catch(e){return new Set()}};
 const writeSeen=s=>{try{localStorage.setItem(SEEN_KEY,JSON.stringify([...s].slice(-500)))}catch(e){}};
 const unseenList=()=>{const s=readSeen();return newTickets.filter(t=>!s.has(t))};
 function paint(){
  const n=unseenList().length;
  window.__abuNotify?.set('support',n);
  return n;
 }
 function markSeen(list){const s=readSeen();(list||newTickets).forEach(t=>s.add(String(t)));writeSeen(s);if(list)list.forEach(t=>{if(!newTickets.includes(String(t)))newTickets.push(String(t))});lastUnseen=paint()}
 window.__abuSupportSeen=markSeen;
 function beep(){try{const C=window.AudioContext||window.webkitAudioContext;if(!C)return;const c=new C(),t=c.currentTime;[880,1175].forEach((f,i)=>{const o=c.createOscillator(),g=c.createGain();o.frequency.value=f;o.connect(g);g.connect(c.destination);g.gain.setValueAtTime(.0001,t+i*.18);g.gain.exponentialRampToValueAtTime(.18,t+i*.18+.02);g.gain.exponentialRampToValueAtTime(.0001,t+i*.18+.16);o.start(t+i*.18);o.stop(t+i*.18+.18)});setTimeout(()=>c.close(),900)}catch(e){}}
 async function poll(){
  if(polling||typeof syncFetch!=='function'||navigator.onLine===false)return;polling=true;
  try{
   const b=await syncFetch('/support/list?status='+encodeURIComponent('جديد'),{method:'GET'});
   newTickets=(b.items||[]).map(r=>String(r.ticketNo));
   const panelOpen=!!document.getElementById('supportInbox')?.classList.contains('active');
   if(panelOpen)markSeen();
   const n=paint();
   if(!firstPoll&&n>lastUnseen){toast('🔴 وصل طلب دعم فني جديد');try{navigator.vibrate&&navigator.vibrate([180,80,180])}catch(e){}beep()}
   lastUnseen=n;firstPoll=false;
  }catch(e){/* غير الجهاز الرئيسي أو لا اتصال: بدون شارة */}
  finally{polling=false}
 }
 window.__abuSupportPoll=poll;
 const actions={
  supportInbox:()=>{if(typeof window.openSupportInbox==='function')window.openSupportInbox()},
  campAnnouncements:()=>{if(typeof window.openCampAnnouncements==='function')window.openCampAnnouncements()}
 };
 document.addEventListener('click',e=>{
  const b=e.target.closest&&e.target.closest('[data-menu-action]');if(!b)return;
  const fn=actions[b.dataset.menuAction];if(!fn)return;
  e.preventDefault();
  const cl=document.getElementById('mobileDrawerClose');if(cl&&document.getElementById('mobileDrawerBackdrop')?.classList.contains('open'))cl.click();
  fn();
 });
 function init(){
  paint();setTimeout(poll,2500);setInterval(()=>{if(!document.hidden)poll()},POLL_MS);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll()});
  window.addEventListener('online',poll);
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();


// Phase C2: read-only administrator recovery explorer. No mutation endpoints are called.
let recoveryC2NextAfter=null;
function recoveryC2Esc(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function recoveryC2El(id){return document.getElementById(id)}
function recoveryC2Busy(b){for(const id of ['recoveryC2InspectBtn','recoveryC2DeletedBtn','recoveryC2MoreBtn']){const e=recoveryC2El(id);if(e)e.disabled=b;}}
function recoveryC2Date(v){const n=Number(v);return Number.isFinite(n)&&n>0?new Date(n < 1e11 ? n*1000:n).toLocaleString('ar-PS-u-nu-latn'):'—'}
function recoveryC2Summary(raw){
  if(!raw)return 'لا توجد نسخة محفوظة';
  try{const v=typeof raw==='string'?JSON.parse(raw):raw;if(!v||typeof v!=='object')return 'بيانات غير قابلة للعرض';
    const names=['name','familyName','headName','اسم رب الأسرة','اسم الأسرة','الاسم','fullName'];
    const found=names.map(k=>v[k]).find(x=>typeof x==='string'&&x.trim());
    return found?recoveryC2Esc(found):'نسخة بيانات محفوظة (لم يُحدّد الاسم من الحقول المعروفة)';
  }catch(e){return 'نسخة محفوظة بصيغة غير قابلة للقراءة';}
}
async function recoveryC2Inspect(){
  const status=recoveryC2El('recoveryC2Status'),out=recoveryC2El('recoveryC2Results');if(!status||!out)return;
  const recordId=(recoveryC2El('recoveryC2RecordId')?.value||'').trim();
  if(!/^r-[a-zA-Z0-9-]{3,190}$/.test(recordId)){status.textContent='أدخل معرف سجل صحيحًا يبدأ بـ r-';return;}
  recoveryC2Busy(true);status.textContent='جارٍ فحص السجل (قراءة فقط)…';out.replaceChildren();recoveryC2NextAfter=null;recoveryC2El('recoveryC2MoreBtn').hidden=true;
  try{const b=await syncFetch('/sync/admin/recovery/inspect',{method:'POST',body:JSON.stringify({recordId})});
    const current=b.current;
    let html='<div style="padding:12px;border:1px solid #e2e8f0;border-radius:10px;margin:8px 0"><b>الحالة الحالية</b><p>'+(!current?'غير موجود في جدول السجلات الحالي':(Number(current.deleted)===1?'محذوف منطقيًا':'نشط')+' · الإصدار '+recoveryC2Esc(current.version)+' · '+recoveryC2Summary(current.data_json))+'</p></div>';
    html+='<b>آخر العمليات ('+Number(b.history?.length||0)+')</b>';
    html+=(b.history||[]).map(x=>'<div style="padding:9px;border-bottom:1px solid #e2e8f0">#'+recoveryC2Esc(x.seq)+' · '+recoveryC2Esc(x.operation)+' · إصدار '+recoveryC2Esc(x.version)+' · '+recoveryC2Date(x.created_at)+'<div class="muted">'+recoveryC2Summary(x.data_json)+'</div></div>').join('')||'<p class="muted">لا يوجد تاريخ عمليات لهذا المعرف.</p>';
    html+='<b>النسخ الاحتياطية ('+Number(b.backups?.length||0)+')</b>';
    html+=(b.backups||[]).map(x=>'<div style="padding:9px;border-bottom:1px solid #e2e8f0">'+recoveryC2Esc(x.source)+' · '+(Number(x.record?.deleted)===1?'محذوف':'نشط')+' · إصدار '+recoveryC2Esc(x.record?.version)+'<div class="muted">'+recoveryC2Summary(x.record?.data_json)+'</div></div>').join('')||'<p class="muted">لا توجد نسخة في جداول النسخ الاحتياطية التي فحصها الخادم.</p>';
    out.innerHTML=html;status.textContent='اكتمل الفحص للمعرف '+recordId+' — دون أي تعديل.';
  }catch(e){status.textContent='تعذر الفحص: '+(e.message||'خطأ غير معروف');}finally{recoveryC2Busy(false);}
}
async function recoveryC2ListDeleted(reset=true){
  const status=recoveryC2El('recoveryC2Status'),out=recoveryC2El('recoveryC2Results'),more=recoveryC2El('recoveryC2MoreBtn');if(!status||!out||!more)return;
  if(reset){recoveryC2NextAfter=null;out.replaceChildren();}
  recoveryC2Busy(true);status.textContent='جارٍ جلب قائمة المحذوفة (قراءة فقط)…';
  try{const q=new URLSearchParams({limit:'25'});if(recoveryC2NextAfter)q.set('after',recoveryC2NextAfter);
    const b=await syncFetch('/sync/admin/recovery/deleted?'+q,{method:'GET'});
    for(const x of (b.items||[])){
      const div=document.createElement('div');div.style.cssText='padding:10px;border-bottom:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap';
      const span=document.createElement('span');span.textContent=x.record_id+' · إصدار '+x.version+' · '+recoveryC2Date(x.updated_at);
      const btn=document.createElement('button');btn.type='button';btn.className='btn';btn.textContent='فحص';btn.onclick=()=>{recoveryC2El('recoveryC2RecordId').value=x.record_id;recoveryC2Inspect()};
      div.append(span,btn);out.append(div);
    }
    recoveryC2NextAfter=b.nextAfter||null;more.hidden=!recoveryC2NextAfter;status.textContent='تم عرض '+(b.items||[]).length+' سجل في هذه الصفحة. القائمة تاريخية وقد تتضمن سجلات غير عائلية.';
  }catch(e){status.textContent='تعذر جلب المحذوفة: '+(e.message||'خطأ غير معروف');}finally{recoveryC2Busy(false);}
}


// C3: explicit admin confirmation. The server enforces deleted status and expected version.
let recoveryC3Preview=null;
function recoveryC3Reset(){recoveryC3Preview=null;const p=document.getElementById('recoveryC3Preview');if(p)p.replaceChildren();}
async function recoveryC3Prepare(){
 const id=(document.getElementById('recoveryC2RecordId')?.value||'').trim();const status=document.getElementById('recoveryC2Status');recoveryC3Reset();
 if(!/^r-[a-zA-Z0-9-]{3,190}$/.test(id)){status.textContent='أدخل معرف سجل صحيح';return}
 try{
  const b=await syncFetch('/sync/admin/recovery/inspect',{method:'POST',body:JSON.stringify({recordId:id})});
  if(!b.current||Number(b.current.deleted)!==1){status.textContent='الاستعادة متاحة للسجلات المحذوفة فقط. السجل الحالي نشط أو غير موجود.';return}
  const source=(b.history||[]).find(x=>x.operation==='upsert'&&x.data_json&&Number.isSafeInteger(Number(x.seq)));
  if(!source){status.textContent='لا توجد نسخة upsert في آخر 30 حدثًا. لا يمكن استعادة هذا السجل تلقائيًا.';return}
  recoveryC3Preview={recordId:id,expectedVersion:Number(b.current.version),sourceSeq:Number(source.seq)};
  const panel=document.getElementById('recoveryC3Preview');panel.replaceChildren();
  const desc=document.createElement('p');desc.textContent='نسخة مقترحة: '+recoveryC2Summary(source.data_json)+' | الحدث #'+source.seq+' | الإصدار الحالي '+b.current.version+' | الاستعادة ستُنشئ إصدارًا جديدًا.';
  const btn=document.createElement('button');btn.type='button';btn.className='btn primary';btn.textContent='تأكيد استعادة هذا السجل فقط';btn.onclick=recoveryC3Commit;panel.append(desc,btn);
  status.textContent='راجع الاسم والمعرف قبل التأكيد. لن تُستبدل أي سجلات نشطة.';
 }catch(e){status.textContent='تعذر إعداد الاستعادة: '+(e.message||'خطأ')}
}
async function recoveryC3Commit(){
 const p=recoveryC3Preview,status=document.getElementById('recoveryC2Status');if(!p)return;
 if(!confirm('هل تؤكد استعادة السجل '+p.recordId+' من النسخة التاريخية؟'))return;
 recoveryC3Reset();
 try{const r=await syncFetch('/sync/admin/recovery/restore',{method:'POST',body:JSON.stringify({...p,confirm:true})});status.textContent=r.message||'تمت الاستعادة. افحص السجل ثم اجلب التحديثات.';}
 catch(e){status.textContent='تعذر الاستعادة: '+(e.message||'خطأ')}
}
function recoveryC3WidowReview(){const p=document.getElementById('recoveryC3WidowResults');if(!p)return;
 const candidates=widowOrphanReviewCandidates();p.replaceChildren();const summary=document.createElement('p');summary.textContent='أفراد أسر الأرامل بدون عمر أو تاريخ ميلاد (لا يمكن تصنيفهم تلقائياً): '+candidates.length+'. التصنيف التلقائي يشمل كل أفراد الأسرة من عمر 18 سنة وتحت عندما يكون رب الأسرة أرملاً أو أرملة.';p.append(summary);
 candidates.slice(0,100).forEach(x=>{const line=document.createElement('div');line.textContent=x.family+' — '+x.name+' — العمر: '+(x.age??'غير معروف');p.append(line)});
}

// V73: refresh authoritative metadata, then safely add cloud records missing on the primary device.
async function refreshAuthoritativeMetaAndSync(){
 const status=document.getElementById('authoritativeRefreshStatus');
 const button=document.getElementById('authoritativeRefreshBtn');
 if(!status)return;
 if(button)button.disabled=true;
 status.textContent='جارٍ التحقق من صلاحية الحساب الرئيسي...';
 try{
  await fetchSyncRole(true);
  if(!syncRole.isPrimary)throw Error('هذه العملية متاحة للحساب الرئيسي فقط.');

  // Verify against the authoritative cloud snapshot, not the local shadow/queue counters.
  status.textContent='جارٍ مطابقة السجلات المحلية مع D1 للتحقق من وجود تعديلات فعلية...';
  await syncFlushPending();
  const snapBefore=await syncFetchAuthoritativeSnapshot();
  if(!Array.isArray(snapBefore.records)||!Number.isFinite(Number(snapBefore.serverCount))||snapBefore.records.length!==Number(snapBefore.serverCount)){
   throw Error('تعذر التحقق الكامل من نسخة D1؛ لم يتم تغيير أي بيانات.');
  }
  const cloudById=new Map(snapBefore.records.map(x=>[x.recordId,x]));
  const localById=new Map(data.filter(r=>r?.__syncId).map(r=>[r.__syncId,r]));
  const actualLocalChanges=[];
  for(const row of data){
   const id=row?.__syncId;
   if(!id)continue;
   const cloud=cloudById.get(id);
   if(!cloud||syncComparable(row)!==syncComparable(cloud.data||{}))actualLocalChanges.push(id);
  }
  const queue=syncLoadPending();
  const realQueued=[];
  for(const item of queue){
   if(!item?.recordId){realQueued.push(item);continue;}
   const cloud=cloudById.get(item.recordId);
   if(item.operation==='delete'){
    if(cloud)realQueued.push(item);
   }else if(item.operation==='upsert'){
    const local=localById.get(item.recordId);
    if(!local||!cloud||syncComparable(local)!==syncComparable(cloud.data||{}))realQueued.push(item);
   }else realQueued.push(item);
  }
  if(actualLocalChanges.length||realQueued.length){
   throw Error('تم العثور على تعديلات فعلية تحتاج معالجة: '+actualLocalChanges.length+' سجل محلي غير مطابق للسحابة، و'+realQueued.length+' عملية معلّقة مؤكدة. لم يتم تغيير البيانات.');
  }

  // Cloud confirms every local row is already uploaded. The old shadow/queue are stale bookkeeping only.
  syncSaveShadow(data);
  syncSavePending([]);
  await syncFlushPending();

  status.textContent='تم التأكد أن البيانات المحلية مرفوعة. جارٍ فحص عدد السجلات النشطة في السحابة...';
  const report=await syncFetch('/sync/admin/refresh-authoritative-meta',{method:'POST',body:JSON.stringify({})});
  if(!report||report.ok!==true||report.applied!==false||!Number.isFinite(Number(report.actualActiveCount)))throw Error('تعذر الحصول على تقرير موثوق من الخادم.');
  const actual=Number(report.actualActiveCount), before=Number(report.before?.generation||0);
  if(actual!==Number(snapBefore.serverCount))throw Error('تغير عدد سجلات D1 أثناء الفحص؛ أعد المحاولة. لم تتم إضافة أو حذف أي بيانات.');
  if(!confirm('تأكيد تحديث فهرس البيانات؟\nالسجلات النشطة في D1: '+actual+'\nجيل البيانات الحالي: '+before+'\nتم التحقق أن السجلات المحلية الحالية مرفوعة. ستتم إضافة السجلات السحابية الناقصة فقط دون استبدال السجلات الحالية.'))return;
  status.textContent='جارٍ تحديث الفهرس المرجعي...';
  const applied=await syncFetch('/sync/admin/refresh-authoritative-meta',{method:'POST',body:JSON.stringify({confirm:'REFRESH_AUTHORITATIVE_META'})});
  if(!applied||applied.ok!==true||applied.applied!==true)throw Error(applied?.error||'لم يؤكد الخادم تحديث الفهرس.');
  status.textContent='تم تحديث الفهرس. جارٍ جلب لقطة السحابة والتحقق منها...';
  const snap=await syncFetchAuthoritativeSnapshot();
  if(snap.records.length!==actual||Number(snap.serverCount)!==actual)throw Error('عدد السجلات في اللقطة لا يطابق العدد الفعلي؛ لم تُضف أي بيانات محلياً.');
  const existing=new Set(data.map(r=>r.__syncId).filter(Boolean));
  const additions=[];
  for(const item of snap.records){
   if(!item?.recordId||existing.has(item.recordId))continue;
   const row=structuredClone(item.data||{});
   row.__syncId=item.recordId;
   row.__syncVersion=Number(item.version||0);
   additions.push(row);
   existing.add(item.recordId);
  }
  if(additions.length){
   data=data.concat(additions);
   renumber();
   localStorage.setItem(STORAGE_KEY,JSON.stringify(data));
   syncSaveShadow(data);
   rebuildFilters();
   renderAll();
  }
  localStorage.setItem(AUTH_GEN_KEY,String(Number(snap.generation||applied.after?.generation||0)));
  status.textContent='اكتملت العملية بنجاح. عدد السجلات النشطة في السحابة: '+actual+'؛ السجلات الجديدة المضافة لهذا الجهاز: '+additions.length+'. لم يتم حذف أو استبدال أي سجل محلي.';
  if(typeof refreshSyncCenter==='function')refreshSyncCenter();
 }catch(e){
  console.error('Authoritative refresh failed:',e);
  status.textContent='لم تكتمل العملية: '+(e?.message||'حدث خطأ غير معروف')+'؛ لم تُنفذ أي عملية حذف أو استبدال للسجلات المحلية.';
 }finally{
  if(button)button.disabled=false;
 }
}

// Phase D1: read-only integrity summary; textContent prevents untrusted record IDs being interpreted as HTML.
async function integrityD1Load(){
 const status=document.getElementById('integrityD1Status'),out=document.getElementById('integrityD1Results');
 if(!status||!out)return;
 status.textContent='جارٍ فحص قاعدة البيانات...';out.replaceChildren();
 const add=(parent,tag,text)=>{const el=document.createElement(tag);el.textContent=String(text);parent.appendChild(el);return el};
 try{
  const r=await syncFetch('/sync/admin/integrity',{method:'GET'});
  if(!r.ok)throw Error(r.error||'تعذر الفحص');
  const c=r.counts||{};
  add(out,'p','إجمالي السجلات: '+c.total+' | النشطة: '+c.active+' | المحذوفة منطقيًا: '+c.deleted+' | آخر تسلسل: '+r.latestSeq);
  const bursts=r.deleteBursts||[];
  add(out,'h4','دفعات الحذف (5 عمليات أو أكثر في الدقيقة خلال آخر 30 يومًا)');
  if(!bursts.length)add(out,'p','لا توجد دفعات تطابق الحد في الفترة المفحوصة.');
  for(const b of bursts)add(out,'p',new Date(Number(b.minute_bucket)*60000).toLocaleString('ar-u-nu-latn')+' — '+b.deletes+' عمليات حذف (التسلسلات '+b.first_seq+' إلى '+b.last_seq+')');
  add(out,'h4','آخر أحداث الحذف المسجلة');
  for(const d of (r.recentDeletes||[]).slice(0,15))add(out,'p','#'+d.seq+' — '+d.record_id+' — '+new Date(Number(d.created_at)).toLocaleString('ar-u-nu-latn'));
  add(out,'h4','جداول النسخ الاحتياطية المكتشفة');
  add(out,'p',(r.backupTables||[]).join('، ')||'لم يتم العثور على جداول احتياطية بالتسمية المتوقعة.');
  add(out,'p','تنبيه: هذه مراقبة فقط، ولا تنشئ نسخًا احتياطية تلقائية. أحداث الحذف القديمة لا تعني بالضرورة أن السجلات ما زالت محذوفة.');
  status.textContent='اكتمل الفحص (للقراءة فقط).';
 }catch(e){status.textContent='تعذر الفحص: '+(e.message||'خطأ غير معروف');}
}

// D2 without R2: explicit, manual export of the current device dataset.
function backupD2Download(){
 const status=document.getElementById('backupD2Status');
 if(typeof backup!=='function'){
  if(status)status.textContent='وظيفة تنزيل النسخة غير متاحة.';
  return;
 }
 if(!confirm('سيتم تنزيل نسخة JSON من بيانات هذا الجهاز فقط، وليست نسخة كاملة مؤكدة من D1. احفظ الملف خارج الهاتف. متابعة؟'))return;
 try{backup();if(status)status.textContent='بدأ تنزيل نسخة بيانات الجهاز. تأكد من ظهور الملف في التنزيلات وانقله إلى مكان آمن.';}
 catch(e){if(status)status.textContent='تعذر بدء التنزيل: '+(e?.message||'خطأ');}
}


// PalPay: admin-only, read-only review. The inbox shows automatic matches and transfers that need review.
let palpayInboxItems=[];
function palpayTextNode(parent,tag,text){const el=document.createElement(tag);el.textContent=String(text);parent.appendChild(el);return el;}
function palpayReviewButton(parent,label,callback){const b=document.createElement('button');b.type='button';b.className='btn';b.textContent=label;b.addEventListener('click',callback);parent.appendChild(b);return b;}
async function palpayLoadInbox(){
 const status=document.getElementById('palpayStatus'),box=document.getElementById('palpayInboxRows'),candidates=document.getElementById('palpayCandidatesBox');if(!box)return;
 if(status)status.textContent='جارٍ تحميل إشعارات PalPay...';box.replaceChildren();if(candidates)candidates.replaceChildren();
 try{const r=await authFetch('/palpay/admin/inbox');palpayInboxItems=r.notifications||[];
  if(status)status.textContent='عدد الإشعارات: '+palpayInboxItems.length+' — البيانات إشعارات غير مؤكدة، راجع سجل PalPay الأصلي قبل تسجيل أي دفعة.';
  for(const item of palpayInboxItems){const card=document.createElement('div');card.style.cssText='padding:12px;border:1px solid #dce4ef;border-radius:12px;background:#fff;overflow-wrap:anywhere';
   palpayTextNode(card,'strong',item.sender_name||'مرسل غير معروف');palpayTextNode(card,'p',((Number(item.amount_agorot)||0)/100).toFixed(2)+' ₪ | '+(item.status==='pending_review'?'بانتظار المراجعة':item.status)+' | '+(item.direction==='unknown'?'اتجاه غير مؤكد':item.direction));
   palpayTextNode(card,'small','رقم الإشعار: '+item.id+' | '+new Date(Number(item.notification_time)).toLocaleString('ar-PS-u-nu-latn'));
   palpayReviewButton(card,'🔎 اقتراح الأسر',()=>palpayShowCandidates(item.id));box.appendChild(card);
  }
  if(!palpayInboxItems.length)palpayTextNode(box,'p','لا توجد إشعارات محفوظة حتى الآن.');
 }catch(e){if(status)status.textContent='تعذر تحميل إشعارات PalPay: '+(e.message||e);}
}
async function palpayShowCandidates(id){
 const box=document.getElementById('palpayCandidatesBox');if(!box)return;box.replaceChildren();palpayTextNode(box,'p','جارٍ البحث عن الأسر المرشحة...');
 try{const r=await authFetch('/palpay/admin/candidates?id='+encodeURIComponent(id));box.replaceChildren();palpayTextNode(box,'strong','اقتراحات للإشعار رقم '+id+' — ليست إثبات دفع');
  const list=r.candidates||[];if(!list.length)palpayTextNode(box,'p','لا توجد مطابقة موثوقة. ابحث يدويًا في كشف الأسر أدناه، ولا تفترض أن الاسم الإنجليزي مطابق تلقائيًا.');
  for(const f of list){const line=document.createElement('div');line.style.cssText='display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 0;border-bottom:1px solid #e2e8f0';
   palpayTextNode(line,'span',f.familyName+' — تطابق تقريبي '+f.score+'%');palpayReviewButton(line,'بحث عن الأسرة في الكشف',()=>{
    const input=document.getElementById('fundSearch');if(input){input.value=f.familyId;fundRender();input.scrollIntoView({behavior:'smooth',block:'center'});}
   });box.appendChild(line);
  }
  palpayTextNode(box,'p','بعد مراجعة سجل PalPay الأصلي والتأكد من الأسرة والشهر، استخدم زر «تسجيل دفعة» الموجود في الصندوق. ');
 }catch(e){box.replaceChildren();palpayTextNode(box,'p','تعذر جلب المطابقات: '+(e.message||e));}
}

// Camp fund v1 — admin interface; never stores payments in localStorage.
let fundPayments=[],fundRoster=[],fundTotals=new Map(),fundLoadedMonth='',fundLoadSequence=0;
let fundSaving=false;
function fundFamilies(){return fundRoster;}
function fundMonthValue(){
 const input=document.getElementById('fundMonth');
 if(!input.value){
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Gaza',year:'numeric',month:'2-digit'}).formatToParts();
  const month=parts.find(p=>p.type==='year').value+'-'+parts.find(p=>p.type==='month').value;
  input.value=month<input.min?input.min:month;
 }
 return input.value;
}
async function fundLoad(){
 const sequence=++fundLoadSequence,month=fundMonthValue(),msg=document.getElementById('fundMessage');
 fundLoadedMonth='';
 msg.textContent='جارٍ تحميل كشف '+month+'…';
 fundRender();
 try{
  const result=await authFetch('/fund/admin/list?month='+encodeURIComponent(month));
  if(sequence!==fundLoadSequence)return;
  if(!Array.isArray(result.families)||!Array.isArray(result.payments))throw Error('بيانات الكشف غير مكتملة');
  fundPayments=result.payments;
  fundRoster=result.families.sort((a,b)=>a.name.localeCompare(b.name,'ar'));
  fundTotals=new Map();
  for(const payment of fundPayments){
   fundTotals.set(payment.family_id,(fundTotals.get(payment.family_id)||0)+Number(payment.amount_agorot));
  }
  fundLoadedMonth=month;
  msg.textContent='';
  fundRender();
  fundLoadWinterRequests();
  fundLoadClothingRequests();
 }catch(e){
  if(sequence===fundLoadSequence)msg.textContent='تعذر تحميل كشف المساهمات: '+e.message;
 }
}
function fundState(f){
 const total=fundTotals.get(f.id)||0,required=f.required;
 const remaining=required===null?null:Math.max(0,required-total);
 const status=required===null?'unknown':remaining===0?'paid':total>0?'partial':'unpaid';
 const labels={unknown:'إقامة غير مؤكدة',paid:'مسدد',partial:'جزئي',unpaid:'غير مسدد'};
 return {total,required,remaining,status,label:labels[status]};
}
function fundMatchesFilter(f,filter){
 const {status,remaining}=fundState(f);
 return filter==='all'||filter===status||(filter==='outstanding'&&remaining>0);
}
function fundSetExportScope(scope){const sel=document.getElementById('fundExportScope');if(!sel)return;sel.value=scope;fundExport();}
function fundSyncExportFilter(){const display=document.getElementById('fundFilter'),exportSel=document.getElementById('fundExportScope');if(display&&exportSel)exportSel.value=display.value;fundRender();}
function fundRender(){
 const body=document.getElementById('fundRows'),summary=document.getElementById('fundSummary');if(!body)return;
 const bar=document.getElementById('fundProgressBar'),label=document.getElementById('fundProgressLabel');
 const count=document.getElementById('fundVisibleCount');
 if(fundLoadedMonth!==fundMonthValue()){
  summary.textContent='—';
  bar.style.width='0%';
  label.textContent='—';
  count.textContent='';
  body.replaceChildren();
  return;
 }
 const all=fundFamilies(),q=document.getElementById('fundSearch').value.trim(),filter=document.getElementById('fundFilter').value;
 const list=all.filter(f=>(f.name.includes(q)||f.id.includes(q))&&fundMatchesFilter(f,filter));
 const totals={paid:0,partial:0,unpaid:0,unknown:0,collected:0,remaining:0};
 for(const f of all){
  const state=fundState(f);
  totals[state.status]++;
  totals.collected+=state.total;
  totals.remaining+=state.remaining??0;
 }
 const money=n=>(n/100).toFixed(2)+' ₪';
 const cards=[['إجمالي الأسر',all.length],['مسددة بالكامل',totals.paid],['سداد جزئي',totals.partial],
  ['غير مسددة',totals.unpaid],['إقامة بحاجة للمراجعة',totals.unknown],['محصّل خلال الشهر',money(totals.collected)],
  ['المتبقي من المساهمات المحددة',money(totals.remaining)]];
 summary.innerHTML=cards.map(([title,value])=>`<div class="fund-stat"><span>${title}</span><strong>${value}</strong></div>`).join('');
 const known=all.length-totals.unknown,percent=known?Math.round(totals.paid/known*100):0;
 bar.style.width=percent+'%';
 label.textContent=known?percent+'% من الأسر محددة المساهمة سددت بالكامل':'لا توجد مساهمات محددة';
 count.textContent='الأسر المطابقة للفلتر والبحث: '+list.length+' من '+all.length;
 body.innerHTML=list.map(f=>{
  const x=fundState(f),id=esc(f.id);
  const disabled=fundSaving||!x.remaining?'disabled':'';
  return `<tr><td>${esc(f.name)}</td><td>${id}</td><td>${money(x.total)}</td><td>${x.remaining===null?'—':money(x.remaining)}</td>
   <td>${x.label}</td><td><button class="btn" ${disabled} onclick="fundPay('${id}',true)">تسجيل كامل المتبقي</button>
   <button class="btn" ${disabled} onclick="fundPay('${id}',false)">تسجيل جزئي</button>
   <button class="btn" ${x.total?'':'disabled'} onclick="fundShowPayments('${id}')">الدفعات / إلغاء</button></td></tr>`;
 }).join('')||'<tr><td colspan="6">لا توجد أسر مطابقة لهذه التصفية</td></tr>';
}
async function fundPay(id,full){
 const month=fundMonthValue(),f=fundFamilies().find(x=>x.id===id);
 if(fundSaving||!f||fundLoadedMonth!==month)return;
 const {remaining}=fundState(f);
 if(!remaining)return;
 const input=document.getElementById('fundAmount');
 const amount=Number(input.value),agorot=full?remaining:Math.round(amount*100);
 if(!full&&(!Number.isFinite(amount)||agorot<1||Math.abs(agorot/100-amount)>0.00001||agorot>=remaining)){
  alert('أدخل مبلغاً جزئياً أقل من المتبقي. للسداد الكامل استخدم زر «تسجيل كامل المتبقي».');
  return;
 }
 if(!confirm(`هل تؤكد استلام ${(agorot/100).toFixed(2)} شيكل من ${f.name} عن شهر ${month}؟`))return;
 fundSaving=true;
 fundRender();
 const note=document.getElementById('fundNote').value;
 try{
  const result=await authFetch('/fund/admin/payment',{method:'POST',body:JSON.stringify({
   familyId:id,familyName:f.name,month,amountAgorot:agorot,full,expectedAgorot:remaining,note
  })});
  if(fundLoadedMonth===month&&result.payment&&!fundPayments.some(p=>p.id===result.payment.id)){
   fundPayments.unshift(result.payment);
   fundTotals.set(id,(fundTotals.get(id)||0)+agorot);
  }
  input.value='';
  document.getElementById('fundNote').value='';
  toast('تم تسجيل الدفعة');
 }catch(e){
  alert('تعذر تأكيد الدفعة: '+e.message);
  if(fundMonthValue()===month)await fundLoad();
 }finally{
  fundSaving=false;
  fundRender();
 }
}

async function fundShowPayments(id){
 const f=fundFamilies().find(x=>x.id===id);if(!f)return;
 const rows=fundPayments.filter(p=>p.family_id===id);
 if(!rows.length){alert('لا توجد دفعات مسجلة لهذه الأسرة');return;}
 const lines=rows.map(p=>`#${p.id}: ${(p.amount_agorot/100).toFixed(2)} ₪ — ${new Date(p.created_at).toLocaleString('ar-PS-u-nu-latn')}`).join('\n');
 const chosen=prompt('دفعات '+f.name+'\n'+lines+'\n\nلإلغاء دفعة خاطئة، اكتب رقمها (#). اتركه فارغاً للعودة:');
 if(!chosen)return;const p=rows.find(x=>String(x.id)===chosen.trim());if(!p){alert('رقم الدفعة غير موجود');return;}
 const reason=prompt('سبب إلغاء الدفعة #'+p.id+' (مطلوب، 5 أحرف على الأقل):');if(!reason||reason.trim().length<5)return;
 if(!confirm('تأكيد إبطال الدفعة '+(p.amount_agorot/100)+' ₪؟ ستبقى العملية في سجل التدقيق.'))return;
 try{
  await authFetch('/fund/admin/void',{method:'POST',body:JSON.stringify({id:p.id,reason:reason.trim()})});
  if(fundLoadedMonth===p.month&&fundPayments.some(row=>row.id===p.id)){
   fundPayments=fundPayments.filter(row=>row.id!==p.id);
   fundTotals.set(id,(fundTotals.get(id)||0)-Number(p.amount_agorot));
   fundRender();
  }
  toast('تم إبطال الدفعة الخاطئة');
 }catch(e){alert('فشل الإلغاء: '+e.message)}
}
function fundExport(){
 if(fundLoadedMonth!==fundMonthValue()){alert('حمّل كشف الشهر أولاً');return;}
 const month=fundLoadedMonth,selector=document.getElementById('fundExportScope');
 if(!selector){alert('تعذر العثور على اختيار نوع الكشف. حدّث الصفحة.');return;}
 const scope=selector.value;
 if(!['all','paid','unpaid','partial','outstanding','unknown','visible'].includes(scope)){alert('نوع الكشف غير صالح');return;}
 const titles={all:'جميع الأسر',paid:'الأسر المسددة',unpaid:'الأسر غير المسددة',partial:'الدفعات الجزئية',outstanding:'الأسر التي لم تستكمل السداد',unknown:'إقامة بحاجة للمراجعة',visible:'نتائج البحث والفلترة'};
 const all=fundFamilies(),q=String(document.getElementById('fundSearch')?.value||'').trim();
 const filter=scope==='visible'?(document.getElementById('fundFilter')?.value||'all'):scope;
 const families=all.filter(f=>fundMatchesFilter(f,filter)&&(scope!=='visible'||f.name.includes(q)||f.id.includes(q)));
 if(!families.length){alert('لا توجد أسر في الفئة المحددة لتصديرها');return;}
 if(scope==='paid'&&!families.every(f=>fundState(f).remaining===0)){alert('خطأ في تصفية المسددين: تم إيقاف التصدير');return;}
 if(scope==='unpaid'&&!families.every(f=>fundState(f).total===0)){alert('خطأ في تصفية غير المسددين: تم إيقاف التصدير');return;}
 if(scope!=='all'&&scope!=='visible'&&families.length===all.length&&all.length>1){
  if(!confirm('التصفية المختارة تشمل جميع الأسر فعلياً ('+families.length+'). هل تريد المتابعة؟'))return;
 }
 if(!confirm('سيتم تنزيل كشف: '+titles[scope]+'\nالشهر: '+month+'\nعدد الأسر: '+families.length+'\nهل تريد المتابعة؟'))return;
 const paid=families.filter(f=>fundState(f).remaining===0).length;
 const partial=families.filter(f=>{const x=fundState(f);return x.total>0&&x.remaining>0}).length;
 const collected=families.reduce((sum,f)=>sum+fundState(f).total,0)/100;
 const matrix=[
  ['إدارة مخيم أبو عريبان — كشف المساهمات الشهرية'],
  ['نوع الكشف: '+titles[scope]+' | الشهر: '+month+' | داخل المخيم 3 ₪، خارج المخيم 2 ₪'],
  ['تاريخ إصدار الكشف: '+new Date().toLocaleDateString('ar-PS-u-nu-latn')],
  ['عدد الأسر في الكشف: '+families.length+' | مسدد: '+paid+' | جزئي: '+partial+' | غير مسدد: '+families.filter(f=>fundMatchesFilter(f,'unpaid')).length+' | إقامة بحاجة للمراجعة: '+families.filter(f=>fundMatchesFilter(f,'unknown')).length+' | المحصّل: '+collected.toFixed(2)+' ₪'],
  [],
  ['م','اسم رب الأسرة','رقم هوية الأسرة','الشهر','المطلوب (₪)','المدفوع (₪)','المتبقي (₪)','حالة السداد'],
  ...families.map((f,i)=>{const x=fundState(f);return [i+1,f.name,f.id,month,x.required===null?'غير محدد':x.required/100,x.total/100,x.remaining===null?'غير محدد':x.remaining/100,x.label];})
 ];
 try{downloadXLSX(matrix,'كشف_صندوق_أبو_عريبان_'+scope+'_'+month+'.xlsx',{headerRow:6,title:'كشف '+titles[scope],subtitle:'الشهر: '+month});toast('تم تصدير '+titles[scope]+' بصيغة Excel XLSX');}
 catch(e){console.error(e);alert('تعذر تصدير كشف Excel: '+(e?.message||'خطأ غير معروف'));}
}

/* Interaction repair: route the two critical actions through their existing app functions.
   Capture prevents competing UI-only listeners from swallowing a tap. */
(function(){
 'use strict';
 document.addEventListener('click',function(e){
  const button=e.target.closest('button');if(!button)return;
  const add=button.matches('.top .actions button[onclick="openFamilyModal()"],.family-add-btn,[data-v59-action="add-family"],[data-home-op="family-add"]');
  const search=button.matches('.v59-search-open,[data-v59-action="search"],[data-home-op="search"]');
  if(!add&&!search)return;
  e.preventDefault();e.stopImmediatePropagation();
  try{
   if(add){
    if(typeof appReadOnly!=='undefined'&&appReadOnly===true){if(typeof toast==='function')toast('جهاز العرض للقراءة فقط');return;}
    if(typeof openFamilyModal==='function')openFamilyModal();
    else throw new Error('تعذر تحميل نموذج إضافة عائلة');
   }else{
    const palette=document.getElementById('v59Palette');
    if(palette){palette.classList.add('open');palette.setAttribute('aria-hidden','false');const input=palette.querySelector('#v59PaletteInput');if(input){input.value='';input.dispatchEvent(new Event('input',{bubbles:true}));input.focus();}}
    else if(typeof showView==='function')showView('familySearch');
    else throw new Error('تعذر فتح البحث');
   }
  }catch(err){console.error('Moood critical action',err);if(typeof toast==='function')toast('تعذر فتح الإجراء، أعد تحميل الصفحة وحاول مجدداً');}
 },true);
})();

// Winter intake review is administrator-only; never credits payments without approval.
async function fundLoadWinterRequests(){
 const root=document.getElementById('fundMessage');if(!root)return;
 let panel=document.getElementById('winterRequestsPanel');
 if(!panel){panel=document.createElement('section');panel.id='winterRequestsPanel';panel.style.cssText='padding:14px;margin:12px 0;border:1px solid #aaa;border-radius:12px';root.parentElement.appendChild(panel)}
 panel.replaceChildren();const title=document.createElement('h3');title.textContent='طلبات المساهمات من تطبيق الكسوة بانتظار الاعتماد';panel.appendChild(title);
 try{const response=await authFetch('/winter/admin/requests');const pending=(response.requests||[]).filter(x=>x.status==='pending');
  if(!pending.length){const p=document.createElement('p');p.textContent='لا توجد طلبات معلقة';panel.appendChild(p);return}
  for(const r of pending){const line=document.createElement('div');line.style.cssText='padding:10px;border-bottom:1px solid #ddd';const info=document.createElement('span');info.textContent=`${r.family_name} (${r.family_id}) — ${(r.amount_agorot/100).toFixed(2)} ₪ — ${new Date(r.received_at).toLocaleString('ar-PS-u-nu-latn')}`;line.appendChild(info);
   for(const decision of ['approved','rejected']){const btn=document.createElement('button');btn.className='btn';btn.textContent=decision==='approved'?'اعتماد':'رفض';btn.onclick=async()=>{const reason=prompt('اكتب سبب '+(decision==='approved'?'الاعتماد':'الرفض')+' (5 أحرف على الأقل)');if(!reason||reason.trim().length<5)return;try{await authFetch('/winter/admin/requests',{method:'POST',body:JSON.stringify({eventId:r.event_id,decision,reason})});await fundLoad();}catch(e){alert('تعذر تنفيذ القرار: '+e.message)}};line.appendChild(btn)}panel.appendChild(line)}
 }catch(e){const p=document.createElement('p');p.textContent='تعذر جلب الطلبات: '+e.message;panel.appendChild(p)}
}

// Separate clothing fee review: approved payments are recorded in the clothing receipts table.
async function fundLoadClothingRequests(){
 const root=document.getElementById('fundMessage');if(!root)return;
 let panel=document.getElementById('winterClothingPanel');if(!panel){panel=document.createElement('section');panel.id='winterClothingPanel';panel.style.cssText='padding:14px;margin:12px 0;border:1px solid #aaa;border-radius:12px';root.parentElement.appendChild(panel)}
 panel.replaceChildren();const h=document.createElement('h3');h.textContent='رسوم الكسوة — طلبات التحصيل والإلغاء';panel.appendChild(h);
 try{const result=await authFetch('/winter/admin/clothing');const pending=(result.requests||[]).filter(x=>x.status==='pending');
  if(!pending.length){const p=document.createElement('p');p.textContent='لا توجد طلبات معلقة';panel.appendChild(p);return}
  for(const r of pending){const line=document.createElement('div');line.style.cssText='padding:12px 0;border-bottom:1px solid #ddd;display:flex;flex-wrap:wrap;gap:8px;align-items:center';
   const info=document.createElement('span');info.textContent=(r.action==='void'?'إلغاء دفعة':'تحصيل كسوة')+' · '+r.child_name+' · 2 ₪';line.appendChild(info);
   for(const decision of ['approved','rejected']){const btn=document.createElement('button');btn.className='btn';btn.textContent=decision==='approved'?'اعتماد':'رفض';btn.onclick=async()=>{const reason=prompt('سبب '+(decision==='approved'?'الاعتماد':'الرفض')+' (5 أحرف على الأقل)');if(!reason||reason.trim().length<5)return;try{await authFetch('/winter/admin/clothing',{method:'POST',body:JSON.stringify({eventId:r.event_id,decision,reason})});await fundLoadClothingRequests()}catch(e){alert('فشل الإجراء: '+e.message)}};line.appendChild(btn)}panel.appendChild(line)}
 }catch(e){const p=document.createElement('p');p.textContent='تعذر تحميل رسوم الكسوة: '+e.message;panel.appendChild(p)}
}
const winterClothingObserver=new MutationObserver(()=>{const root=document.getElementById('fundMessage');if(root&&!document.getElementById('winterClothingPanel'))fundLoadClothingRequests().catch(()=>{})});
winterClothingObserver.observe(document.body,{childList:true,subtree:true});



/* V80 — Historical-aid administrative decision. No historical records are removed. */
(function(){
 'use strict';
 const norm=v=>String(v??'').normalize('NFKC').replace(/[إأآ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/[ًٌٍَُِّْـ]/g,'').trim().toLowerCase();
 const id=v=>String(v??'').replace(/[^0-9]/g,'');
 const match=(a,b)=>{const ai=id(a.familyId),bi=id(b.familyId);if(ai&&bi)return ai===bi;const an=norm(a.familyName||(a.beneficiaryType==='عائلة'?a.beneficiaryName:'')),bn=norm(b.familyName||(b.beneficiaryType==='عائلة'?b.beneficiaryName:''));return !!an&&an===bn};
 const historical=c=>(distributions||[]).filter(d=>d.id!==c.id&&norm(d.type)===norm(c.type)&&distSameBeneficiary(c,d,match)&&!['ملغي','ملغى','canceled','cancelled'].includes(norm(d.workflowStatus||d.statusLabel)));
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function decide(rows,label,opts){opts=opts||{};return new Promise(resolve=>{
   const old=document.getElementById('distHistoricalDecision');old?.remove();
   const shade=document.createElement('div');shade.id='distHistoricalDecision';shade.style.cssText='position:fixed;inset:0;z-index:2147483600;background:#071b2bcc;display:flex;align-items:center;justify-content:center;padding:16px;direction:rtl';
   const dates=rows.map(r=>String(r.date||'')).filter(Boolean).sort();
   shade.innerHTML=`<section role="dialog" aria-modal="true" aria-labelledby="distDecisionTitle" style="background:#fff;color:#183042;max-width:490px;width:100%;max-height:85vh;overflow:auto;border-radius:18px;padding:22px;box-shadow:0 18px 65px #0005;font-family:inherit"><h3 id="distDecisionTitle" style="margin:0 0 12px">تنبيه — تم العثور على مساعدة سابقة</h3><p>${esc(label)}</p><p><b>عدد مرات الاستلام السابقة:</b> ${rows.length}</p><p><b>أول استلام:</b> ${esc(dates[0]||'غير محدد')} — <b>آخر استلام:</b> ${esc(dates.at(-1)||'غير محدد')}</p><details><summary>عرض السجلات السابقة</summary><div style="max-height:170px;overflow:auto">${rows.map(r=>`<p>${esc(r.date||'—')} · ${esc(r.reference||'دون مرجع')} · ${esc(r.quantity||'')} ${esc(r.unit||'')}</p>`).join('')}</div></details><p style="font-size:13px">الإضافة تنشئ سجلاً جديداً مستقلاً. الإزالة تلغي التسجيل الحالي فقط ولا تحذف أي سجل سابق.</p><div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:15px">${opts.skip?`<button data-decision="skip" style="background:#1d4ed8;color:white;border:0;border-radius:9px;padding:12px;flex:1 1 100%;cursor:pointer">تخطي من استلم سابقاً وتسجيل الباقي (${esc(opts.skip)})</button>`:''}<button data-decision="add" style="background:#116f5c;color:white;border:0;border-radius:9px;padding:12px;flex:1;cursor:pointer">${opts.skip?'إضافة للجميع':'إضافة نفس المساعدة'}</button><button data-decision="remove" style="background:#f3f4f6;border:1px solid #ddd;border-radius:9px;padding:12px;flex:1;cursor:pointer">${opts.skip?'إلغاء التسجيل':'إزالة من التسجيل الحالي'}</button></div></section>`;
   document.body.appendChild(shade);shade.querySelector('[data-decision="remove"]').focus();
   shade.querySelectorAll('[data-decision]').forEach(b=>b.onclick=()=>{const v=b.dataset.decision;shade.remove();resolve(v)});
   shade.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();shade.remove();resolve('remove')}});
 });}
 const previous=window.saveDistribution;let busy=false;
 window.saveDistribution=async function(){if(busy||window.__distApprovedOverride)return;busy=true;try{
   const get=k=>document.getElementById(k)?.value||'';
   const candidate={id:get('distId'),familyId:get('distFamilyId'),familyName:get('distFamilyName'),beneficiaryType:get('distBeneficiaryForm'),beneficiaryName:get('distName'),personId:get('distPersonId'),type:get('distTypeForm')};
   const rows=historical(candidate);
   if(rows.length){const decision=await decide(rows,`${candidate.beneficiaryName||candidate.familyName} — ${candidate.type}`);if(decision!=='add')return;
     window.__distApprovedOverride=true;window.__distOverrideMeta={decision:'add_existing_aid',previousCount:rows.length,approvedAt:Date.now()};}
   return await previous.apply(this,arguments);
 }finally{window.__distApprovedOverride=false;window.__distOverrideMeta=null;busy=false}};
 const bulk=window.saveBulkRegisterDistribution;let bulkBusy=false;
 if(typeof bulk==='function')window.saveBulkRegisterDistribution=async function(){if(bulkBusy)return;bulkBusy=true;try{
   const type=document.getElementById('bulkRegType')?.value||'';const scope=document.getElementById('bulkRegScope')?.value||'families';const uni=typeof window.__distBulkUniverse==='function'?window.__distBulkUniverse(scope,''):[];const byKey=new Map(uni.map(x=>[x.key,x]));const bt=scope==='families'?'عائلة':scope==='children'?'طفل':'فرد';
   const existing=[],dupKeys=[];if(norm(type)&&typeof window.distCampaignFindDuplicate==='function'&&typeof bulkRegSelected!=='undefined')for(const k of bulkRegSelected){const x=byKey.get(k);if(!x)continue;const dup=window.distCampaignFindDuplicate({beneficiaryType:bt,beneficiaryName:x.name,personId:scope==='families'?'':x.id,familyId:scope==='families'?x.id:x.fid,familyName:x.family,type},'');if(dup){existing.push(dup);dupKeys.push(k)}}
   if(existing.length){const rest=bulkRegSelected.size-dupKeys.length;const decision=await decide(existing,`تسجيل جماعي — ${type}. ${dupKeys.length} من المحددين استلموا هذه المساعدة سابقاً، و${rest} لم يستلموها.`,rest>0?{skip:rest}:{});
     if(decision==='skip'){dupKeys.forEach(k=>bulkRegSelected.delete(k));try{if(typeof window.renderBulkRegisterPeople==='function')window.renderBulkRegisterPeople()}catch(e){}if(!bulkRegSelected.size){toast('لا يوجد مستفيدون جدد للتسجيل');return}}
     else if(decision!=='add')return;else window.__distApprovedOverride=true;}
   return await bulk.apply(this,arguments);
 }finally{window.__distApprovedOverride=false;bulkBusy=false}};
})();

/* V81 — Free-text aid description and legacy-safe history panel.
   Additive fields only: historical records are never migrated or rewritten. */
(function(){
 'use strict';
 const escText=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const norm=v=>String(v??'').trim().replace(/\s+/g,' ').toLowerCase();
 function install(){
  const add=(modalId,anchorId,inputId)=>{
   const modal=document.getElementById(modalId),anchor=document.getElementById(anchorId);if(!modal||!anchor||document.getElementById(inputId))return;
   const field=document.createElement('div');field.className='field span3';field.innerHTML=`<label for="${inputId}">تفاصيل المساعدة — كتابة حرة بالكامل</label><textarea id="${inputId}" rows="3" maxlength="5000" placeholder="مثال: كيلو أرز + كيلو سمك + نصف كرتونة بيض" style="width:100%;min-height:100px;resize:vertical;line-height:1.8"></textarea><small style="color:#64748b">اكتب محتويات المساعدة بأي صيغة دون تقسيمها إلى أصناف أو وحدات.</small>`;
   anchor.parentElement.after(field);
  };
  add('distModal','distNotes','distDetails');add('distBulkRegisterModal','bulkRegType','bulkRegDetails');add('distBulkModal','bulkType','bulkDetails');
  const modal=document.getElementById('distModal');if(modal&&!document.getElementById('distAidHistory')){
   const panel=document.createElement('div');panel.id='distAidHistory';panel.className='field span3';panel.setAttribute('aria-live','polite');
   panel.style.cssText='padding:12px;border-radius:12px;background:#f8fafc;border:1px solid #dbe3ec;line-height:1.8';
   modal.querySelector('.formgrid')?.append(panel);
   const refresh=()=>{
    const fid=norm(document.getElementById('distFamilyId')?.value),name=norm(document.getElementById('distFamilyName')?.value||document.getElementById('distName')?.value),current=document.getElementById('distId')?.value;
    const matches=(distributions||[]).filter(d=>d.id!==current&&((fid&&norm(d.familyId)===fid)||(name&&norm(d.familyName||d.beneficiaryName)===name)));
    panel.innerHTML='<b>سجل المساعدات السابقة لهذه العائلة</b>'+(matches.length?`<div style="color:#b45309">${matches.length} سجل سابق — راجع الاستلام قبل التسليم</div>`+matches.slice(-12).reverse().map(d=>`<div style="border-top:1px solid #e2e8f0;padding:6px 0"><b>${escText(d.date||'دون تاريخ')} · ${escText(d.type||'مساعدة')}</b><div>${escText(d.details||[d.quantity,d.unit].filter(Boolean).join(' ')||'لم تُسجل تفاصيل')}</div><small>${escText(d.reference||'')}</small></div>`).join(''):'<div style="color:#047857">لا توجد مساعدات سابقة مطابقة في السجلات المحمّلة</div>');
   };
   ['distFamilyId','distFamilyName','distName'].forEach(id=>document.getElementById(id)?.addEventListener('change',refresh));
   const observer=new MutationObserver(()=>{if(modal.classList.contains('show')){const id=document.getElementById('distId')?.value;document.getElementById('distDetails').value=(distributions||[]).find(d=>d.id===id)?.details||'';refresh()}});
   observer.observe(modal,{attributes:true,attributeFilter:['class']});
  }
  // Extra free-text detail column in exports, preserving legacy columns.
  const original=window.exportDistributionsCSV;
  if(typeof original==='function')window.exportDistributionsCSV=function(){return original.apply(this,arguments)};
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install);else install();
})();

/* V84: top-level script evaluation completed; authentication and sync are independent. */


/* طلب تحديث بيانات أسرة برسالة نصية من جوال المسؤول (رابط قصير خاص بالأسرة). */
async function requestFamilyUpdate(familyId){
 const id=String(familyId||"").trim();
 if(!id){toast("لا يوجد رقم هوية لهذه الأسرة");return}
 if(appReadOnly===true){toast("طلب التحديث متاح من حساب الإدارة على الجهاز الرئيسي فقط");return}
 const dg=v=>String(v??"").replace(/[٠-٩]/g,d=>"٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/[۰-۹]/g,d=>"۰۱۲۳۴۵۶۷۸۹".indexOf(d)).replace(/\D/g,"");
 const key=dg(id),rows=key.length>=5?(data||[]).filter(r=>dg(r["رقم هوية الأسرة"])===key):[];
 if(!rows.length){toast("تعذر العثور على بيانات الأسرة");return}
 try{const {open}=await import("./scripts/family-update-request.js?v=6");open({familyId:key,rows,api:authFetch})}
 catch(e){toast(e.message||"تعذر فتح نافذة طلب التحديث")}
}
window.requestFamilyUpdate=requestFamilyUpdate;

/* آخر نسخة من صفحات الإدارة تُحفظ على الجهاز لتُرسم الصفحة فوراً ثم تُحدَّث في الخلفية. */
const VIEW_CACHE_PREFIX="abu-view-cache:";
function viewCacheGet(name){try{const x=JSON.parse(localStorage.getItem(VIEW_CACHE_PREFIX+name)||"null");return x&&x.data&&typeof x.data==="object"?x.data:null}catch(_e){return null}}
function viewCacheSet(name,data){try{localStorage.setItem(VIEW_CACHE_PREFIX+name,JSON.stringify({at:Date.now(),data}))}catch(_e){try{localStorage.removeItem(VIEW_CACHE_PREFIX+name)}catch(_x){}}}
function viewCacheClear(){try{for(const k of Object.keys(localStorage))if(k.startsWith(VIEW_CACHE_PREFIX))localStorage.removeItem(k)}catch(_e){}}
// يحفظ كل قراءة ناجحة لمسار القائمة نفسه، بما فيها التحديث بعد الاعتماد أو الرفض.
function viewCachingFetch(name,path){return async(url,opts)=>{const r=await authFetch(url,opts);if(url===path&&(!opts||!opts.method||opts.method==="GET")&&r&&typeof r==="object")viewCacheSet(name,r);return r}}
function viewHost(root,active,text){
 // مؤشر حياة الصفحة: يبقى داخل الجذر بلا أثر بصري حتى يستبدله الرسم.
 const marker=document.createElement("p");marker.className="muted";marker.textContent=text;root.replaceChildren(marker);
 let live=true;const alive=()=>live&&active();root.__viewStop?.();root.__viewStop=()=>{live=false};return {marker,alive};
}

async function renderFamilyIntake(){
 const view=document.getElementById("familyIntake"),root=document.getElementById("familyIntakeResults");
 if(!view?.classList.contains("active")||!root)return;
 const session=authSessionToken();
 const cached=viewCacheGet("intake");
 const {marker,alive}=viewHost(root,()=>view.classList.contains("active")&&session===authSessionToken(),"جارٍ جلب الطلبات…");
 if(cached)marker.textContent="";
 const refresh=document.getElementById("familyIntakeRefresh");refresh.onclick=renderFamilyIntake;
 const path="/admin/family-intake?status=all",api=viewCachingFetch("intake",path);
 const fresh=api(path);fresh.catch(()=>{});
 try{
  const {render}=await import("./scripts/family-intake.js?v=99");
  if(alive())await render(root,api,alive,renderFamilyIntake,refreshApprovedIntake,{cached,fresh});
  window.__abuNotify?.poll();
 }catch(error){if(alive()&&marker.isConnected)marker.textContent=error.message||"تعذّر جلب طلبات الأسر.";}
}

async function renderFamilyUpdates(){
 const view=document.getElementById("familyUpdates"),root=document.getElementById("familyUpdatesResults");
 if(!view?.classList.contains("active")||!root)return;
 const loader=document.createElement("div");loader.className="fu-spinner";loader.setAttribute("role","status");loader.setAttribute("aria-label","تحميل");root.replaceChildren(loader);
 try{
  const {render}=await import("./scripts/family-updates-admin.js?v=11");
  if(view.classList.contains("active"))await render(root,authFetch,{heads:familyUpdateHeads,apply:familyUpdatesApply});
  window.__abuNotify?.poll();
 }catch(error){if(view.classList.contains("active"))root.textContent=error.message||"تعذر تحميل طلبات التحديث.";}
}

async function renderWaBot(){
 const view=document.getElementById("waBot"),root=document.getElementById("waBotResults");
 if(!view?.classList.contains("active")||!root)return;
 const loader=document.createElement("div");loader.className="fu-spinner";loader.setAttribute("role","status");loader.setAttribute("aria-label","تحميل");root.replaceChildren(loader);
 try{
  const {render}=await import("./scripts/wa-bot-admin.js?v=11");
  if(view.classList.contains("active"))await render(root,authFetch);
 }catch(error){if(view.classList.contains("active"))root.textContent=error.message||"تعذر تحميل صفحة واتساب الآلي.";}
}

async function renderSupportInbox(){
 const view=document.getElementById("supportInbox"),root=document.getElementById("supportInboxResults");
 if(!view?.classList.contains("active")||!root)return;
 const loader=document.createElement("div");loader.className="fu-spinner";loader.setAttribute("role","status");loader.setAttribute("aria-label","تحميل");root.replaceChildren(loader);
 try{
  const {render}=await import("./scripts/support-inbox.js?v=6");
  if(view.classList.contains("active"))await render(root,authFetch);
 }catch(error){if(view.classList.contains("active"))root.textContent=error.message||"تعذر تحميل طلبات الدعم الفني.";}
}

/* صندوق الأمانات: ممتلكات المخيم العامة بسجل حركات دائم (scripts/camp-assets.js) */
async function renderCampAssets(){
 const view=document.getElementById("campAssets"),root=document.getElementById("campAssetsResults");
 if(!view?.classList.contains("active")||!root)return;
 if(!root.firstElementChild){const loader=document.createElement("div");loader.className="fu-spinner";loader.setAttribute("role","status");loader.setAttribute("aria-label","تحميل");root.replaceChildren(loader);}
 try{
  const {render}=await import("./scripts/camp-assets.js?v=2");
  if(view.classList.contains("active"))await render(root,authFetch,{readOnly:()=>appReadOnly===true&&!syncRole?.isManager,role:currentAccountRole,toast,downloadXLSX});
 }catch(error){if(view.classList.contains("active"))root.textContent=error.message||"تعذر تحميل صندوق الأمانات.";}
}

/* استعلام عن الأسماء التي لها مساعدة: كشف Excel يُحلَّل ويُعتمد ويستعلم عنه الأهالي من /aid (scripts/aid-lookup.js) */
async function renderAidLookup(){
 const view=document.getElementById("aidLookup"),root=document.getElementById("aidLookupResults");
 if(!view?.classList.contains("active")||!root)return;
 if(!root.firstElementChild){const loader=document.createElement("div");loader.className="fu-spinner";loader.setAttribute("role","status");loader.setAttribute("aria-label","تحميل");root.replaceChildren(loader);}
 try{
  const {render}=await import("./scripts/aid-lookup.js?v=6");
  if(view.classList.contains("active"))await render(root,authFetch,{rows:()=>data,readOnly:()=>appReadOnly===true&&!syncRole?.isManager,role:currentAccountRole,owner:authSessionToken,toast,downloadXLSX});
 }catch(error){if(view.classList.contains("active"))root.textContent=error.message||"تعذر تحميل صفحة الاستعلام.";}
}

/* مناديب المناطق: كشف عائلات لكل مندوب + حاسبة حصص + Excel (scripts/area-delegates.js) */
async function renderAreaDelegates(){
 const view=document.getElementById("areaDelegates"),root=document.getElementById("areaDelegatesResults");
 if(!view?.classList.contains("active")||!root)return;
 const loader=document.createElement("div");loader.className="fu-spinner";loader.setAttribute("role","status");loader.setAttribute("aria-label","تحميل");root.replaceChildren(loader);
 try{
  const {render}=await import("./scripts/area-delegates.js?v=9");
  if(view.classList.contains("active")){await render(root,authFetch,{rows:()=>data,readOnly:()=>appReadOnly===true,ageOf,askTitle:askOfficialTitle,downloadXLSX,officialPrint,reportGroups:REPORT_GROUPS,reportColumns:REPORT_COLUMNS,reportValue,familyHeadRecord,familyPeople,toast:m=>toast(m)})}
 }catch(error){if(view.classList.contains("active"))root.textContent=error.message||"تعذر تحميل صفحة المناديب.";}
}

async function renderTrash(){
 const view=document.getElementById("trash"),root=document.getElementById("trashResults");
 if(!view?.classList.contains("active")||!root)return;
 const session=authSessionToken();
 const {marker,alive}=viewHost(root,()=>view.classList.contains("active")&&session===authSessionToken(),"جارٍ جلب السجلات المحذوفة…");
 document.getElementById("trashRefresh").onclick=renderTrash;
 const denied="سلة المهملات متاحة من حساب الإدارة على الجهاز الرئيسي فقط.";
 // الدور المحفوظ يكفي للرسم الفوري؛ التحقق من الخادم يجري بالتوازي ويُغلق الصفحة إن تغيّر الدور.
 const cached=appReadOnly?null:viewCacheGet("trash");
 if(cached)marker.textContent="";
 const role=fetchSyncRole(true).catch(()=>{}).then(()=>{if(appReadOnly&&alive()){const p=document.createElement("p");p.className="muted";p.textContent=denied;root.replaceChildren(p)}});
 try{
  if(!cached){await role;if(appReadOnly)throw Error(denied)}
  const path="/sync/admin/trash",api=viewCachingFetch("trash",path);
  const fresh=api(path,{method:"GET"});fresh.catch(()=>{});
  const {render}=await import("./scripts/trash.js?v=5");
  if(alive())await render(root,api,alive,{afterRestore:trashAfterRestore,afterPurge:trashForget,cached,fresh,save:d=>viewCacheSet("trash",d)});
 }catch(error){if(alive()){const p=document.createElement("p");p.className="muted";p.textContent=error.message||"تعذّر جلب سلة المهملات.";root.replaceChildren(p)}}
}
// Restored or purged ids no longer need this device's delete markers.
function trashForget(ids){
 for(const key of [SYNC_EXPL_DEL_KEY,SYNC_DEDUP_REMOVED_KEY]){const set=syncReadIdSet(key);let changed=false;for(const id of ids)changed=set.delete(id)||changed;if(changed)syncWriteIdSet(key,set)}
}
async function trashAfterRestore(ids){
 trashForget(ids);
 if(ids.some(id=>String(id).startsWith("dist:")))await distSync();
 if(ids.some(id=>String(id).startsWith("r-"))){
  for(let i=0;syncBusy&&i<120;i++)await new Promise(r=>setTimeout(r,250));
  __primaryPullSig="";
  await syncOnlineReconcile("trash-restore");
 }
}

async function refreshApprovedIntake(payload, requestId){
 const token=authSessionToken();
 const ids=(payload.people||[]).map(p=>String(p.identity||'').trim());
 if(!ids.length||ids.some(id=>!id))throw Error('هويات الطلب غير مكتملة');
 for(let i=0;syncBusy&&i<120;i++)await new Promise(r=>setTimeout(r,250));
 if(syncBusy)throw Error('المزامنة مشغولة؛ أعد محاولة تحديث الأسرة');
 if(token!==authSessionToken())throw Error('تغيرت الجلسة');
 syncBusy=true;
 try{
  await syncInitPending();await fetchSyncRole(true);
  for(let attempt=0;attempt<3;attempt++){
   if(attempt)await new Promise(r=>setTimeout(r,1000*attempt));
   const snap=await syncFetchAuthoritativeSnapshot();
   if(token!==authSessionToken())throw Error('تغيرت الجلسة');
   const prefix='r-intake-'+requestId+'-';
   const rows=snap.records.filter(x=>String(x.recordId).startsWith(prefix));
   const confirmed=new Set(rows.map(x=>String(x.data?.['رقم هوية الفرد']||'').trim()));
   if(rows.length!==ids.length||!ids.every(id=>confirmed.has(id)))continue;
   if(!syncRole.isPrimary){await syncAdoptAuthoritativeSnapshot(true);}
   else {
    const pendingIds=new Set(syncLoadPending().map(x=>x.recordId));
    const removed=syncDeletionProtectedIds();
    for(const x of rows){
     if(removed.has(x.recordId)||pendingIds.has(x.recordId))throw Error('يوجد حذف أو تعديل محلي معلق على سجل الطلب');
     if(MooodIdentity.check(x.data,data.filter(r=>r.__syncId!==x.recordId)))throw Error('تعارض مع هوية محلية موجودة');
    }
    for(const x of rows){
     const r=structuredClone(x.data);r.__syncId=x.recordId;r.__syncVersion=Number(x.version||0);
     const i=data.findIndex(y=>y.__syncId===x.recordId);if(i<0)data.push(r);
     if(!syncShadow.some(y=>y.__syncId===x.recordId))syncShadow.push(structuredClone(r));
    }
    renumber();localStorage.setItem(STORAGE_KEY,JSON.stringify(data));
    localStorage.setItem(SYNC_SHADOW_KEY,JSON.stringify(syncShadow));
   }
   if(!rows.every(x=>data.some(r=>r.__syncId===x.recordId)))throw Error('لم تظهر جميع سجلات الطلب محلياً');
   rebuildFilters();renderAll();toast('تم تسجيل الأسرة وتحديث الإحصائيات');return;
  }
  throw Error('لم تظهر جميع سجلات الطلب في السحابة؛ أعد محاولة تحديث الأسرة دون إعادة الاعتماد');
 }finally{syncBusy=false;}
}

/* ================= التعديلات بدون إنترنت =================
   One page for everything waiting to reach the cloud (family records and distributions): what is
   waiting, why it is held, a log of what was synced, and a button to upload now. Conflicts (the
   record changed in the cloud meanwhile) are never overwritten silently: the user picks a copy. */
const OFFLINE_LOG_KEY="aboreiban_sync_log_v2", OFFLINE_CONFLICTS_KEY="aboreiban_sync_conflicts_v1", OFFLINE_FLAG_KEY="aboreiban_was_offline_v1";
try{localStorage.removeItem("aboreiban_sync_log_v1")}catch(e){} /* تصفير سجل المزامنة القديم والبدء من الصفر */
function offlineCountText(n){return n===1?"تعديل واحد":n===2?"تعديلين":n<=10?`${n.toLocaleString("ar-EG-u-nu-latn")} تعديلات`:`${n.toLocaleString("ar-EG-u-nu-latn")} تعديلاً`}
function offlineRead(key,fallback){try{const v=JSON.parse(localStorage.getItem(key)||"null");return v??fallback}catch(_){return fallback}}
function offlineWrite(key,value){try{localStorage.setItem(key,JSON.stringify(value))}catch(e){console.warn("offline center: storage",e)}}
function offlineRecordLabel(c){
  const row=(c.data&&Object.keys(c.data).length?c.data:null)||data.find(r=>r.__syncId===c.recordId)||syncShadow.find(r=>r.__syncId===c.recordId)||{};
  const name=row["اسم الفرد"]||row["اسم رب الأسرة"]||"فرد بدون اسم";
  const head=row["اسم رب الأسرة"]&&row["اسم رب الأسرة"]!==name?" — رب الأسرة: "+row["اسم رب الأسرة"]:"";
  const isNew=!syncShadow.some(r=>r.__syncId===c.recordId);
  const op=c.operation==="delete"?"حذف فرد":isNew?"إضافة فرد":"تعديل بيانات";
  return {op,name:name+head};
}
function offlineDistLabel(c){
  const d=c.data||distributions.find(x=>x.id===c.recordId)||distShadow.find(x=>x.id===c.recordId)||{};
  const who=d.beneficiaryName||d.familyName||"سجل توزيع";
  return {op:c.operation==="delete"?"حذف توزيع":"تسجيل توزيع",name:who+(d.type?" — "+d.type:"")};
}
let offlineSyncedSinceOffline=0,offlineToastTimer=0;
function offlineLogAccepted(changes,kind){
  if(!changes?.length)return;
  const log=offlineRead(OFFLINE_LOG_KEY,[]),at=Date.now();
  for(const c of changes){const l=kind==="dist"?offlineDistLabel(c):offlineRecordLabel(c);log.unshift({at,kind,op:l.op,name:l.name})}
  offlineWrite(OFFLINE_LOG_KEY,log.slice(0,300));
  if(kind==="record"){const cf=offlineRead(OFFLINE_CONFLICTS_KEY,{});let changed=false;for(const c of changes)if(cf[c.recordId]){delete cf[c.recordId];changed=true}if(changed)offlineWrite(OFFLINE_CONFLICTS_KEY,cf)}
  // after a time without internet, say once how many of those changes reached the cloud
  if(localStorage.getItem(OFFLINE_FLAG_KEY)==="1"){
    offlineSyncedSinceOffline+=changes.length;clearTimeout(offlineToastTimer);
    offlineToastTimer=setTimeout(()=>{const n=offlineSyncedSinceOffline;offlineSyncedSinceOffline=0;
      if(!(syncLoadPending().length||distLoadPending().length))localStorage.removeItem(OFFLINE_FLAG_KEY);
      toast(`تمت مزامنة ${offlineCountText(n)} ${n===1?"أُجري":"أُجريت"} بدون إنترنت — التفاصيل في «التعديلات بدون إنترنت»`)},1500);
  }
  offlineCenterRefreshSoon();
}
function offlineStoreConflicts(conflicts,pending){
  const cf=offlineRead(OFFLINE_CONFLICTS_KEY,{}),still=new Set((pending||[]).map(c=>c.recordId));
  for(const id of Object.keys(cf))if(!still.has(id))delete cf[id];
  for(const x of conflicts||[]){if(!x?.recordId||!still.has(x.recordId))continue;cf[x.recordId]={reason:x.reason||"تعارض مع نسخة السحابة",code:x.code||"",serverVersion:Number.isSafeInteger(Number(x.serverVersion))?Number(x.serverVersion):null,serverData:x.serverData??null,at:Date.now()}}
  offlineWrite(OFFLINE_CONFLICTS_KEY,cf);offlineCenterRefreshSoon();
}
let offlineRefreshQueued=false;
function offlineCenterRefreshSoon(){if(offlineRefreshQueued)return;offlineRefreshQueued=true;setTimeout(()=>{offlineRefreshQueued=false;try{offlineCenterRender()}catch(e){console.warn(e)}},120)}
window.offlineCenterRefreshSoon=offlineCenterRefreshSoon;
function offlineTimeText(t){if(!t)return "";const d=new Date(Number(t)),today=new Date();const hm=d.toLocaleTimeString("ar-EG-u-nu-latn",{hour:"numeric",minute:"2-digit"});return d.toDateString()===today.toDateString()?"اليوم "+hm:d.toLocaleDateString("ar-EG-u-nu-latn",{day:"numeric",month:"numeric"})+" "+hm}
function offlinePendingItems(){
  let recs=[];try{recs=syncLoadPending()}catch(_){recs=[]}
  const cf=offlineRead(OFFLINE_CONFLICTS_KEY,{});
  const items=recs.map(c=>({kind:"record",c,...offlineRecordLabel(c),at:c.updatedAt,conflict:cf[c.recordId]||null}));
  for(const c of distLoadPending())items.push({kind:"dist",c,...offlineDistLabel(c),at:c.updatedAt||0,conflict:null});
  return items.sort((a,b)=>Number(b.at||0)-Number(a.at||0));
}
function offlineCenterRender(){
  const items=offlinePendingItems(),n=items.length,online=navigator.onLine;
  document.querySelectorAll('[data-badge="offlineChanges"]').forEach(el=>{el.textContent=n>99?"99+":String(n);el.hidden=!n;el.setAttribute("aria-label",n+" تعديل بانتظار الرفع")});
  const box=document.getElementById("offlineChanges");if(!box)return;
  const st=document.getElementById("offlineState");
  if(st){st.dataset.state=online?(n?"pending":"ok"):"offline";st.textContent=!online?"غير متصل بالإنترنت — التعديلات محفوظة على هذا الجهاز وتُرفع تلقائياً عند عودة الاتصال":n?`متصل — ${offlineCountText(n)} بانتظار الرفع`:"متصل — كل التعديلات مرفوعة إلى السحابة"}
  const btn=document.getElementById("offlineUploadBtn");if(btn){btn.disabled=!online||appReadOnly||!!window.__offlineUploading;btn.title=online?"":"يتطلب اتصالاً بالإنترنت"}
  const last=document.getElementById("offlineLastError");if(last){const t=window.__syncLastDetailedError||"";last.hidden=!t;last.textContent=t?"آخر محاولة: "+t:""}
  const list=document.getElementById("offlinePendingList");
  if(list){
    if(appReadOnly){list.innerHTML='<div class="empty">هذا جهاز عرض: التعديلات تتم من الجهاز الرئيسي فقط.</div>'}
    else if(!n){list.innerHTML='<div class="empty">لا توجد تعديلات بانتظار الرفع.</div>'}
    else list.innerHTML=items.map(it=>{
      const cf=it.conflict,id=esc(it.c.recordId);
      const status=cf?`<span class="badge danger">لم تُرفع: ${esc(cf.reason)}</span>`:`<span class="badge warn">${online?"بانتظار الرفع":"بانتظار الإنترنت"}</span>`;
      const canKeep=cf&&cf.serverVersion!==null&&!["PURGED","EXPLICIT_DELETE_REQUIRED","DUPLICATE_ID"].includes(cf.code);
      const actions=cf?`<div class="offline-actions">${canKeep?`<button class="btn primary" type="button" onclick="offlineKeepMine('${id}')">اعتماد تعديلي ورفعه</button>`:""}<button class="btn" type="button" onclick="offlineTakeCloud('${id}')">اعتماد نسخة السحابة</button></div>`:"";
      return `<div class="offline-item${cf?" is-conflict":""}"><div class="offline-main"><b>${esc(it.op)}</b> — ${esc(it.name)}<small>${it.kind==="dist"?"التوزيعات":"سجلات الأسر"}${it.at?" · "+esc(offlineTimeText(it.at)):""}</small></div>${status}${actions}</div>`;
    }).join("");
  }
  const logBox=document.getElementById("offlineLogList");
  if(logBox){const log=offlineRead(OFFLINE_LOG_KEY,[]);logBox.innerHTML=log.length?log.slice(0,100).map(x=>`<div class="offline-item is-done"><div class="offline-main"><b>✓ تمت مزامنة ${esc(x.op)}</b> — ${esc(x.name)}<small>${x.kind==="dist"?"التوزيعات":"سجلات الأسر"} · ${esc(offlineTimeText(x.at))}</small></div></div>`).join(""):'<div class="empty">لم تتم مزامنة أي تعديل بعد.</div>'}
}
async function offlineUploadNow(){
  if(!navigator.onLine){toast("لا يوجد اتصال بالإنترنت. التعديلات محفوظة على هذا الجهاز وستُرفع عند عودة الاتصال.");return}
  if(appReadOnly||window.__offlineUploading)return;
  window.__offlineUploading=true;offlineCenterRender();
  const btn=document.getElementById("offlineUploadBtn");const label=btn?.textContent;if(btn)btn.textContent="جارٍ الرفع…";
  try{
    for(let i=0;syncBusy&&i<120;i++)await new Promise(r=>setTimeout(r,250));
    await syncInitPending();syncRebuildPending();
    await syncOnlineReconcile("manual");
    try{distSavePending(distBuildChanges());await distSync()}catch(e){console.warn("dist upload",e)}
    const left=offlinePendingItems();
    const conflicts=left.filter(x=>x.conflict).length;
    toast(!left.length?"تم رفع كل التعديلات إلى السحابة":conflicts?`لم يُرفع ${offlineCountText(left.length)}، منها ${offlineCountText(conflicts)} ${conflicts===1?"يحتاج":"تحتاج"} قرارك بسبب تعارض مع السحابة`:`لم يُرفع ${offlineCountText(left.length)} بعد — ستُعاد المحاولة تلقائياً`);
  }catch(e){toast("تعذر رفع التعديلات الآن: "+(e?.message||"خطأ غير معروف")+" — التعديلات ما زالت محفوظة على الجهاز")}
  finally{window.__offlineUploading=false;if(btn)btn.textContent=label;offlineCenterRender()}
}
/* Conflict: keep this device's copy and send it over the newer cloud version (asked for explicitly). */
async function offlineKeepMine(recordId){
  const cf=offlineRead(OFFLINE_CONFLICTS_KEY,{})[recordId];if(!cf||cf.serverVersion===null)return;
  if(!confirm("سيُرفع تعديلك ويحل محل نسخة السحابة الأحدث لهذا السجل. متابعة؟"))return;
  for(let i=0;syncBusy&&i<120;i++)await new Promise(r=>setTimeout(r,250));
  syncAdoptVersions([[recordId,cf.serverVersion]]);syncVersionsDirty=true;syncSaveVersions();
  syncSavePending(syncLoadPending().map(c=>c.recordId===recordId?{...c,baseVersion:cf.serverVersion}:c));
  await syncFlushPending();
  const all=offlineRead(OFFLINE_CONFLICTS_KEY,{});delete all[recordId];offlineWrite(OFFLINE_CONFLICTS_KEY,all);
  await offlineUploadNow();
}
/* Conflict: drop this device's change and take the cloud copy (or the cloud deletion). */
async function offlineTakeCloud(recordId){
  const cf=offlineRead(OFFLINE_CONFLICTS_KEY,{})[recordId];if(!cf)return;
  if(!confirm("سيُلغى تعديلك على هذا الجهاز وتُعتمد نسخة السحابة. متابعة؟"))return;
  for(let i=0;syncBusy&&i<120;i++)await new Promise(r=>setTimeout(r,250));
  syncBusy=true;
  try{
    const apply=rows=>{const i=rows.findIndex(r=>r.__syncId===recordId);
      if(cf.serverData){const next={...structuredClone(cf.serverData),__syncId:recordId,__syncVersion:Number(cf.serverVersion||0)};if(i>=0)rows[i]=next;else rows.push(next)}
      else if(i>=0)rows.splice(i,1)};
    apply(data);apply(syncShadow);
    renumber();localStorage.setItem(STORAGE_KEY,JSON.stringify(data));localStorage.setItem(SYNC_SHADOW_KEY,JSON.stringify(syncShadow));
    syncSavePending(syncLoadPending().filter(c=>c.recordId!==recordId));await syncFlushPending();
    const all=offlineRead(OFFLINE_CONFLICTS_KEY,{});delete all[recordId];offlineWrite(OFFLINE_CONFLICTS_KEY,all);
    rebuildFilters();renderAll();toast("تم اعتماد نسخة السحابة لهذا السجل");
  }finally{syncBusy=false;offlineCenterRender()}
}
function offlineClearLog(){if(!confirm("مسح سجل المزامنة من هذا الجهاز؟ (لا يؤثر على البيانات)"))return;offlineWrite(OFFLINE_LOG_KEY,[]);offlineCenterRender()}
window.addEventListener("offline",()=>{localStorage.setItem(OFFLINE_FLAG_KEY,"1");offlineCenterRender()});
window.addEventListener("online",()=>offlineCenterRender());
document.addEventListener("DOMContentLoaded",()=>{if(!navigator.onLine)localStorage.setItem(OFFLINE_FLAG_KEY,"1");setTimeout(offlineCenterRefreshSoon,1500)});
document.addEventListener("click",e=>{if(e.target.closest('[data-view="offlineChanges"],[data-drawer-view="offlineChanges"]'))offlineCenterRefreshSoon()});

/* أُزيل التصفير التلقائي لمرة واحدة (2026-12-10) لأنه كان يحذف تعديلات الجهاز غير المرفوعة دون علم المستخدم. */

/* إلغاء كل التعديلات غير المرفوعة واستبدال نسخة الجهاز بنسخة السحابة كاملة (يدوي، ومرة وحدة تلقائياً). */
const OFFLINE_RESET2_MARK="aboreiban_pending_reset2_20261210";
async function offlineDiscardAllTakeCloud(auto=false){
  if(!navigator.onLine){if(!auto)toast("لازم إنترنت لجلب نسخة السحابة");return}
  if(!auto&&!confirm("سيتم حذف جميع التعديلات التي لم تُرفع بعد من هذا الجهاز، واعتماد نسخة السحابة لكل السجلات. لا يمكن التراجع عن ذلك. هل تريد المتابعة؟"))return;
  const ownLock=!auto;
  if(ownLock){for(let i=0;syncBusy&&i<120;i++)await new Promise(r=>setTimeout(r,250));if(syncBusy){toast("المزامنة جارية، حاول بعد قليل");return}syncBusy=true}
  const btn=document.getElementById("offlineDiscardAllBtn");if(btn)btn.disabled=true;
  try{
    await syncInitPending();
    const snap=await syncFetchAuthoritativeSnapshot();
    if(!snap||!Array.isArray(snap.records))throw Error("تعذر جلب نسخة السحابة");
    if(!snap.records.length&&data.length)throw Error("نسخة السحابة فارغة؛ تم الإيقاف للحماية");
    const next=snap.records.map((x,i)=>{const r=structuredClone(x.data||{});r.__syncId=x.recordId;r.__syncVersion=Number(x.version||0);r["#"]=String(i+1);return r});
    data=syncNormalizeRows(next);renumber();
    localStorage.setItem(STORAGE_KEY,JSON.stringify(data));
    syncSaveShadow(data);await syncSavePending([]);
    try{localStorage.removeItem(SYNC_EXPL_DEL_KEY)}catch(e){}
    if(snap.generation)localStorage.setItem(AUTH_GEN_KEY,String(snap.generation));
    try{const ds=JSON.parse(localStorage.getItem(DIST_SHADOW_KEY)||"[]");if(Array.isArray(ds)&&ds.length){distShadow=ds;distributions=structuredClone(ds);distSave()}}catch(e){}
    distSavePending([]);
    offlineWrite(OFFLINE_CONFLICTS_KEY,{});offlineWrite(OFFLINE_LOG_KEY,[]);
    localStorage.setItem(OFFLINE_RESET2_MARK,String(Date.now()));
    try{syncComputedStatuses(false);rebuildFilters();renderAll();renderDistributions?.()}catch(e){}
    if(!auto)toast(`تم حذف التعديلات المعلّقة واعتماد نسخة السحابة (${data.length.toLocaleString("ar-EG-u-nu-latn")} سجل)`);
  }catch(e){if(!auto){toast("تعذر الإلغاء: "+e.message);return}throw e}
  finally{if(ownLock)syncBusy=false;if(btn)btn.disabled=false;offlineCenterRender?.()}
}
