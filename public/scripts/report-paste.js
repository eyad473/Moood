/* اللصق الذكي في الكشوفات المصنفة ← «اختيار أشخاص محددين».
 * يلصق المستخدم أسماء أو هويات أو جوالات، فتُطابق مع السجل (MooodMatch في smart-match.js) وتُحدد للكشف. */
(function(){
'use strict';
const M=window.MooodMatch,{esc}=M.ui,$=id=>document.getElementById(id),s=v=>String(v??'').trim();
const S={R:[],target:'person'};
window.mooodPasteOrder=new Map(); // مفتاح الشخص ← موضعه في القائمة الملصقة

const phonesOf=r=>[r['رقم الجوال'],r['رقم جوال بديل']].map(M.phoneKey).filter(Boolean);
/* الأشخاص: عنصر لكل سجل. العائلات: عنصر لكل ملف أسرة، تدل عليه هوية أو اسم أي فرد فيه. */
function index(target){
  const items=new Map();
  if(target==='person')for(const r of data){
    if(!s(r['اسم الفرد']))continue;
    items.set(personIdOf(r),{key:personIdOf(r),name:s(r['اسم الفرد']),id:s(r['رقم هوية الفرد']),ids:[s(r['رقم هوية الفرد'])],phones:phonesOf(r),group:s(r['رقم هوية الأسرة']),sub:`${shownRelation(r,familyCouple(r))||'فرد'} · أسرة ${shownHeadName(r)}`,rows:[r]});
  }else for(const r of data){
    const key=s(r['رقم هوية الأسرة'])||s(r['اسم رب الأسرة']);if(!key)continue;
    let it=items.get(key);
    if(!it){it={key,name:s(r['اسم رب الأسرة']),id:s(r['رقم هوية الأسرة']),ids:[s(r['رقم هوية الأسرة'])],phones:[],alt:[],rows:[]};items.set(key,it)}
    it.rows.push(r);it.ids.push(s(r['رقم هوية الفرد']));it.phones.push(...phonesOf(r).filter(p=>!it.phones.includes(p)));
    if(s(r['اسم الفرد'])&&M.normName(r['اسم الفرد'])!==M.normName(it.name))it.alt.push({name:s(r['اسم الفرد']),label:`${s(r['اسم الفرد'])} (${s(r['صلة القرابة'])||'فرد'})`});
  }
  for(const it of items.values())if(!it.sub){const c=familyCouple(it.rows[0]);it.sub=(c.swapped?`الزوج: ${s(c.head['اسم الفرد'])} · `:'')+`${it.rows.length} أفراد`}
  return M.buildIndex([...items.values()]);
}
function analyse(){
  S.target=$('rpTarget').value;
  S.R=M.matchAll(M.parse($('rpInput').value),index(S.target));
  // هوية الزوج في كشف العائلات تدل على ملفات كل زوجاته
  if(S.target!=='person')for(const r of S.R)if(r.status==='ambiguous'&&r.picks.length>1&&r.picks.every(p=>p.via==='id')&&r.entry.ids.length===1){r.status='group';r.note='ملفات زوجات هذا الزوج'}
  draw();
}
const chosen=r=>r.status==='dup'?[]:r.status==='group'?r.picks.map(p=>p.item):r.picks.filter(p=>p.item.key===r.choice).map(p=>p.item);
const rowsOf=it=>S.target==='head'?[familyCouple(it.rows[0]).head||it.rows[0]]:it.rows;
/* الأشخاص الناتجون بترتيب اللصق وبدون تكرار */
function people(){const out=new Set();for(const r of S.R)for(const it of chosen(r))for(const row of rowsOf(it))out.add(personIdOf(row));return [...out]}

function draw(){
  const out=$('rpResult'),R=S.R;
  if(!R.length){out.innerHTML=$('rpInput').value.trim()?'<div class="sp-empty">لم أجد أسماء أو أرقام هويات في النص.</div>':'';return}
  const n=people().length,count=f=>R.filter(f).length,needs=count(r=>['ambiguous','maybe'].includes(r.status)&&!r.choice),none=count(r=>r.status==='none');
  const chips=[['sp-ok','شخص جاهز للكشف',n],['sp-warn','يحتاج اختيارك',needs],['sp-bad','غير موجود',none],['sp-mute','مكرر في النص',count(r=>r.status==='dup')]].filter(c=>c[2]).map(c=>`<span class="sp-chip ${c[0]}"><b>${c[2]}</b> ${c[1]}</span>`).join('');
  // ما يحتاج قراراً يظهر أولاً، والترقيم يبقى رقم السطر في القائمة الملصقة
  const weight=r=>['ambiguous','maybe'].includes(r.status)?0:r.status==='none'?1:r.warn?2:3;
  const rows=R.map((r,i)=>({r,i})).sort((a,b)=>weight(a.r)-weight(b.r)||a.i-b.i).map(({r,i})=>{
    const st=M.ui.STATUS()[r.status];let res;
    if(r.status==='ok'||r.status==='dup'){const p=r.picks[0];res=`<b>${esc(p.item.name)}</b><small>${esc(p.item.id||'بدون هوية')} · ${esc(p.item.sub)} · ${M.ui.VIA()[p.via]||''}${p.label?' · '+esc(p.label):''}</small>${r.warn?`<small class="sp-warn-t">⚠ ${esc(r.warn)}</small>`:''}${r.status==='dup'?`<small>مكرر مع السطر ${r.dupOf+1}</small>`:''}`}
    else if(r.status==='group')res=`<b>${r.picks.length} ${S.target==='person'?'أفراد':'ملفات'}</b><small>${esc(r.note||'')}: ${r.picks.slice(0,4).map(p=>esc(p.item.name)).join('، ')}${r.picks.length>4?'…':''}</small>`;
    else if(r.picks.length)res=`<select data-i="${i}" aria-label="اختر الشخص الصحيح للسطر ${i+1}"><option value="">— ${r.status==='none'?'غير مؤكد، أقرب':'اختر من'} ${r.picks.length} نتائج —</option>${r.picks.map(p=>`<option value="${esc(p.item.key)}" ${r.choice===p.item.key?'selected':''}>${esc(p.item.name)} · ${esc(p.item.id||'—')} · ${esc(p.item.sub)}${p.label?' · '+esc(p.label):''}${p.via==='typo'?' · هوية قريبة':''}</option>`).join('')}</select>`;
    else res=`<small>${esc(r.note||'لا يوجد اسم قريب في السجل')}</small>`;
    return `<tr class="${st[0]}-row"><td>${i+1}</td><td class="sp-raw">${esc(r.entry.raw)}</td><td class="sp-res">${res}</td><td><span class="sp-chip ${st[0]}">${st[1]}</span></td><td><button type="button" class="sp-x" data-x="${i}" aria-label="حذف السطر ${i+1}">✕</button></td></tr>`;
  }).join('');
  out.innerHTML=`<div class="sp-chips">${chips}</div>
  <div class="sp-tablewrap"><table class="sp-table"><thead><tr><th>#</th><th>المُدخل</th><th>النتيجة في السجل</th><th>الحالة</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
  <div class="sp-actions"><button type="button" class="btn primary" data-do="report" ${n?'':'disabled'}>إنشاء الكشف لـ ${n} شخص</button><button type="button" class="btn" data-do="select" ${n?'':'disabled'}>إضافتهم للتحديد فقط</button>${none?'<button type="button" class="btn" data-do="copy">نسخ غير الموجودين</button>':''}</div>`;
}
/* fresh: الكشف من هذه القائمة وحدها. وإلا تُضاف إلى المحددين سابقاً. */
function apply(fresh){
  const keys=people();if(!keys.length)return;
  if(fresh){selectedPeople.clear();mooodPasteOrder.clear()}
  for(const k of keys){selectedPeople.add(k);if(!mooodPasteOrder.has(k))mooodPasteOrder.set(k,mooodPasteOrder.size)}
  $('cr_only_selected').checked=true;$('cr_person_search').value='';$('cr_sort').value='paste';
  renderPersonPicker();
  if(!fresh){toast(`تم تحديد ${keys.length} شخص للكشف`);return}
  runCustomReport();
  const filters=['cr_gender','cr_minage','cr_maxage','cr_minage_m','cr_maxage_m','cr_special','cr_rel'].some(id=>$(id)?.value)||reportConditions.length;
  if(filters)toast('تم إنشاء الكشف. انتبه: شروط الكشف الأخرى (الجنس، العمر، الحالة…) مفعّلة وقد تستبعد بعض الأسماء الملصقة.');
  $('classifiedTitle')?.scrollIntoView({block:'start',behavior:'smooth'});
}
function mount(){
  const host=$('reportPaste');if(!host||host.firstChild)return;
  host.innerHTML=`<details class="sp-box" open><summary><span class="sp-spark" aria-hidden="true">✦</span><span><b>لصق ذكي للأسماء أو أرقام الهويات</b><small>الصق القائمة كما هي من واتساب أو Excel، والنظام يتعرف على الأشخاص</small></span></summary>
  <div class="sp-inner">
   <textarea id="rpInput" rows="5" dir="rtl" aria-label="قائمة الأسماء أو الهويات" placeholder="1- أحمد محمد خالد&#10;401234567&#10;محمود خالد، 0599123456"></textarea>
   <div class="field"><label for="rpTarget">من يدخل الكشف؟</label><select id="rpTarget"><option value="person">الشخص المكتوب نفسه</option><option value="head">رب أسرة الشخص المكتوب</option><option value="family">كل أفراد أسرة الشخص المكتوب</option></select></div>
   <div class="sp-bar"><button type="button" class="btn primary" id="rpRun">تحليل ومطابقة</button><button type="button" class="btn" id="rpClear">مسح</button><span class="sp-hint">يتحمل اختلاف كتابة الأسماء (أ/ا، ة/ه، عبد الله/عبدالله)، والأرقام العربية، وخطأ خانة واحدة في الهوية.</span></div>
   <div id="rpResult" aria-live="polite"></div>
  </div></details>`;
  let t=0;const box=$('rpInput');
  box.addEventListener('input',()=>{clearTimeout(t);t=setTimeout(analyse,450)});
  box.addEventListener('paste',()=>{clearTimeout(t);setTimeout(()=>{clearTimeout(t);analyse()},30)});
  $('rpTarget').onchange=()=>{if(box.value.trim())analyse()};
  $('rpRun').onclick=analyse;
  $('rpClear').onclick=()=>{box.value='';S.R=[];draw();box.focus()};
  $('rpResult').addEventListener('change',e=>{if(e.target.dataset.i===undefined)return;S.R[+e.target.dataset.i].choice=e.target.value;draw()});
  $('rpResult').addEventListener('click',e=>{
    const x=e.target.closest('[data-x]');if(x){S.R.splice(+x.dataset.x,1);S.R.forEach(r=>{if(r.dupOf>+x.dataset.x)r.dupOf--;else if(r.dupOf===+x.dataset.x&&r.status==='dup'){r.status='ok';r.choice=r.picks[0].item.key}});draw();return}
    const act=e.target.closest('[data-do]')?.dataset.do;
    if(act==='report')apply(true);if(act==='select')apply(false);
    if(act==='copy'){const text=S.R.filter(r=>r.status==='none').map(r=>r.entry.raw).join('\n');navigator.clipboard?.writeText(text).then(()=>toast('تم نسخ غير الموجودين'),()=>toast(text))}
  });
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount);else mount();
})();
