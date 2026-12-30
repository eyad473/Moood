/* المطابقة الذكية — تحويل نص ملصوق (أسماء، أرقام هويات، جوالات، أعمدة من Excel أو رسالة واتساب)
 * إلى مستفيدين مسجلين في MOOD، مع تمييز المطابق والمتشابه وغير الموجود والمكرر.
 * يستخدمه: التسجيل الجماعي للتوزيعات، وكشوف مناديب المناطق.
 */
(function(){
'use strict';

/* ---------- تطبيع ---------- */
const DIGITS=s=>String(s??'').replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-1632)).replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-1776));
const TITLES=new Set(['الحاج','الحاجه','حاج','حاجه','السيد','السيده','الشيخ','الاستاذ','استاذ','الدكتور','د','م','المهندس','المرحوم','المرحومه','السيدة']);
function normName(s){
  let t=DIGITS(s).toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g,'')        // تشكيل وتطويل
    .replace(/[إأآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/ؤ/g,'و').replace(/ئ/g,'ي')
    .replace(/[^a-z\u0621-\u064A\s]/g,' ')
    .replace(/\s+/g,' ').trim();
  // «عبد الله» = «عبدالله»، «أبو خالد» = «ابوخالد»، «أبو» = «ابو»
  t=t.replace(/(^|\s)(عبد|ابو|ابن|بن|ام|نور|سيف|شمس|علاء|عز|صلاح|جمال|محي|بهاء|ضياء|سعد)\s+(ال)/g,'$1$2$3')
     .replace(/(^|\s)ابو\s+(?=\S)/g,'$1ابو');
  return t.split(' ').filter(w=>w&&!TITLES.has(w)).join(' ');
}
const tokens=s=>{const n=normName(s);return n?n.split(' '):[]};
const isPhone=n=>/^(?:00)?(?:970|972)?0?5[69]\d{7}$/.test(n);
const phoneKey=n=>{const d=DIGITS(n).replace(/\D/g,'');const m=d.match(/5[69]\d{7}$/);return m?m[0]:''};
const idKey=n=>{const d=DIGITS(n).replace(/\D/g,'');return d?d.replace(/^0+(?=\d{9})/,''):''};

/* ---------- تحليل النص الملصوق ---------- */
function parse(text){
  const src=DIGITS(String(text??'')).replace(/\u200f|\u200e|\u202b|\u202c/g,'');
  const out=[];
  for(let line of src.split(/\r?\n|[,،;؛|]+/)){
    line=line.trim(); if(!line)continue;
    // ترقيم في بداية السطر: «1-»، «12)»، «(3)»، «•»، «-»
    line=line.replace(/^\s*(?:\(?\d{1,3}\s*[-.)\]:ـ/]+|\(\d{1,3}\)|[•●▪*–\-])\s*/,'').trim();
    if(!line)continue;
    const cells=line.split(/\t| {3,}/).map(c=>c.trim()).filter(Boolean);
    const ids=[],phones=[];
    // أرقام متتالية؛ الجوال المكتوب على أجزاء «059 912 3456» يُجمع، والهوية بجانب الجوال لا تُدمج معه
    const runs=(line.match(/\+?\d+/g)||[]).map(x=>x.replace(/^\+/,''));
    for(let i=0;i<runs.length;i++){
      let n=runs[i];
      if(n.length<7){let j=i,acc=n;while(j+1<runs.length&&runs[j+1].length<=4&&(acc+runs[j+1]).length<=14){acc+=runs[++j];if(isPhone(acc)){n=acc;i=j;break}}}
      if(isPhone(n))phones.push(phoneKey(n));else if(/^\d{7,10}$/.test(n))ids.push(idKey(n));
    }
    // اختر خلية الاسم: أول خلية فيها كلمتان عربيتان على الأقل، وإلا النص بعد حذف الأرقام
    let name='';
    if(cells.length>1){const textCells=cells.filter(c=>!/^\+?[\d\s-]+$/.test(c));name=textCells.find(c=>tokens(c).length>=2)||textCells[0]||''}
    else name=line.replace(/(?:\+|00)?\d[\d\s-]*\d|\d/g,' ');
    name=name.replace(/(رقم\s*)?(الهويه|الهوية|هويه|هوية|جوال|الجوال|موبايل|تلفون|هاتف|رقم)\s*[:：]?/g,' ').replace(/[:：()\[\]{}"'«»]/g,' ').replace(/\s+/g,' ').trim();
    const nameToks=tokens(name);
    if(!nameToks.length&&ids.length>1){ids.forEach(id=>out.push({raw:id,ids:[id],phones:[],name:''}));continue}
    if(!nameToks.length&&!ids.length&&phones.length>1){phones.forEach(p=>out.push({raw:p,ids:[],phones:[p],name:''}));continue}
    if(!nameToks.length&&!ids.length&&!phones.length)continue;
    out.push({raw:line,ids,phones,name:nameToks.length?name:''});
  }
  return out;
}

/* ---------- تشابه الأسماء ---------- */
function lev(a,b,max){
  if(Math.abs(a.length-b.length)>max)return max+1;
  let prev=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=1;i<=a.length;i++){
    const cur=[i];let best=i;
    for(let j=1;j<=b.length;j++){const v=Math.min(prev[j]+1,cur[j-1]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));cur.push(v);if(v<best)best=v}
    if(best>max)return max+1;prev=cur;
  }
  return prev[b.length];
}
function tokenSim(a,b){
  if(a===b)return 1;
  const L=Math.min(a.length,b.length);
  // الأسماء القصيرة (محمد/أحمد، سعيد/سعدي) تختلف بحرف واحد فلا تُعامل كأخطاء إملائية
  if(L>=5){const max=L>=6?2:1,d=lev(a,b,max);if(d<=max)return d===1?.86:.72}
  if(L>=3&&(a.startsWith(b)||b.startsWith(a)))return .62;
  return 0;
}
/* 100 = الاسم نفسه. يعطي وزناً أعلى للاسم الأول وترتيب الأسماء. */
function nameScore(q,c){
  if(!q.length||!c.length)return 0;
  if(q.join(' ')===c.join(' '))return 100;
  let sum=0,matched=0,lastPos=-1,ordered=true;const used=new Set();
  for(const t of q){
    let best=0,pos=-1;
    c.forEach((u,i)=>{if(used.has(i))return;const s=tokenSim(t,u);if(s>best||(s===best&&s>0&&pos>i)){best=s;pos=i}});
    if(best>0){used.add(pos);sum+=best;matched++;if(pos<lastPos)ordered=false;lastPos=pos}
  }
  const precision=sum/q.length, recall=matched/c.length, first=tokenSim(q[0],c[0]);
  if(precision<.6||first<.6)return Math.round(precision*45);
  let score=62*precision+18*recall+14*first+(ordered?6:0);
  // «أحمد محمد» يطابق «أحمد محمد علي حسن» جيداً لكنه أقل من الاسم الكامل
  if(q.length<3&&c.length>q.length)score-=6;
  return Math.max(0,Math.min(99,Math.round(score)));
}

/* ---------- الفهرس ----------
 * items: [{key,name,id,phones:[],ids:[],alt:[{name,label}],group,meta}]
 *   ids: كل الهويات التي تدل على العنصر (هوية الأسرة وهويات أفرادها مثلاً)
 *   alt: أسماء بديلة (أفراد الأسرة) بوزن أقل
 *   group: هوية تجمع عدة عناصر (هوية الأسرة في كشف الأفراد) */
function buildIndex(items){
  const byId=new Map(),byPhone=new Map(),byGroup=new Map();
  const add=(m,k,v)=>{if(!k)return;let a=m.get(k);if(!a)m.set(k,a=[]);if(!a.includes(v))a.push(v)};
  for(const it of items){
    it._t=tokens(it.name);it._alt=(it.alt||[]).map(a=>({...a,_t:tokens(a.name)}));
    (it.ids||[]).forEach(id=>add(byId,idKey(id),it));
    (it.phones||[]).forEach(p=>add(byPhone,phoneKey(p),it));
    if(it.group)add(byGroup,idKey(it.group),it);
  }
  return {items,byId,byPhone,byGroup};
}

const OK=88,MAYBE=68;
/* رقمان يختلفان بخانة واحدة، أو خانة ناقصة/زائدة، أو خانتين متجاورتين مبدّلتين */
function idTypo(a,b){
  if(a===b||Math.abs(a.length-b.length)>1)return false;
  if(a.length!==b.length){const s=a.length<b.length?a:b,l=s===a?b:a;for(let i=0;i<l.length;i++)if(l.slice(0,i)+l.slice(i+1)===s)return true;return false}
  const d=[];for(let i=0;i<a.length;i++)if(a[i]!==b[i])d.push(i);
  return d.length===1||d.length===2&&d[1]===d[0]+1&&a[d[0]]===b[d[1]]&&a[d[1]]===b[d[0]];
}
/* الشخص نفسه مسجل في أكثر من ملف (زوج لأكثر من زوجة): نتيجة واحدة */
const onePerId=list=>{const seen=new Set();return list.filter(x=>{const k=idKey(x.item.id);if(!k)return true;if(seen.has(k))return false;seen.add(k);return true})};
function matchOne(e,ix){
  const cand=new Map();
  const put=(it,score,via)=>{const old=cand.get(it.key);if(!old||old.score<score)cand.set(it.key,{item:it,score,via})};
  let groupHits=null;
  for(const id of e.ids){
    (ix.byId.get(id)||[]).forEach(it=>put(it,100,'id'));
    if(!ix.byId.get(id)?.length&&ix.byGroup.get(id)?.length)groupHits=ix.byGroup.get(id);
  }
  if(!cand.size&&groupHits){
    return {status:'group',picks:groupHits.map(it=>({item:it,score:100,via:'group'})),note:'كل المسجلين تحت هوية الأسرة ('+groupHits.length+')'};
  }
  if(!cand.size)for(const p of e.phones)(ix.byPhone.get(p)||[]).forEach(it=>put(it,96,'phone'));
  const q=tokens(e.name);
  if(cand.size){
    let list=[...cand.values()];
    // تحقق إضافي: هل الاسم المكتوب بجانب الهوية يشبه الاسم المسجل؟
    if(q.length)list.forEach(x=>{x.nameCheck=Math.max(nameScore(q,x.item._t),...x.item._alt.map(a=>nameScore(q,a._t)))});
    list.sort((a,b)=>b.score-a.score||(b.nameCheck||0)-(a.nameCheck||0));list=onePerId(list);
    // جوال أو سطر يدل على أكثر من فرد في الأسرة: الاسم المكتوب يحسم إن كان واضحاً
    const byName=q.length>1&&list[1]&&list[0].score===list[1].score&&list[0].nameCheck>=OK&&list[0].nameCheck-list[1].nameCheck>=15;
    if(list.length===1||byName||list[0].via==='id'&&list.filter(x=>x.via==='id').length===1){
      const top=list[0];const warn=q.length&&top.nameCheck<MAYBE?'الاسم المكتوب لا يشبه الاسم المسجل لهذه الهوية':'';
      return {status:'ok',picks:[top],warn};
    }
    return {status:'ambiguous',picks:list.slice(0,8)};
  }
  // هوية غير مسجلة لكنها قريبة جداً من هوية مسجلة: خطأ طباعة محتمل
  const near=new Map();
  for(const id of e.ids)if(id.length>=8)for(const [known,its] of ix.byId)if(idTypo(id,known))its.forEach(it=>near.set(it,known));
  if(!q.length&&near.size)return {status:'maybe',picks:onePerId([...near.keys()].map(item=>({item,score:80,via:'typo'}))).slice(0,8)};
  if(!q.length)return {status:'none',picks:[],note:e.ids.length?'الهوية غير مسجلة':e.phones.length?'الجوال غير مسجل':''};
  for(const it of ix.items){
    let s=nameScore(q,it._t),via='name',label='';
    for(const a of it._alt){const v=nameScore(q,a._t)-4;if(v>s){s=v;via='alt';label=a.label||a.name}}
    if(near.has(it)&&s>=45){s=Math.min(97,s+25);via='typo'}
    if(s>=MAYBE-10)cand.set(it.key,{item:it,score:s,via,label});
  }
  const list=onePerId([...cand.values()].sort((a,b)=>b.score-a.score)).slice(0,8);
  if(!list.length||list[0].score<MAYBE)return {status:'none',picks:list.filter(x=>x.score>=MAYBE-10).slice(0,5),note:list.length?'أقرب الأسماء أقل من حد الثقة':''};
  const top=list[0],second=list[1];
  if(top.score>=OK&&(!second||top.score-second.score>=6||second.score<MAYBE))return {status:'ok',picks:[top],warn:!e.ids.length?'':near.has(top.item)?`الهوية المكتوبة ${e.ids[0]} فيها خطأ خانة؛ المسجلة ${near.get(top.item)}`:'الهوية المكتوبة غير مسجلة؛ المطابقة بالاسم فقط'};
  if(top.score===100&&second?.score===100)return {status:'ambiguous',picks:list.filter(x=>x.score===100),note:'الاسم نفسه مسجل أكثر من مرة'};
  return {status:top.score>=OK?'ambiguous':'maybe',picks:list.filter(x=>x.score>=MAYBE-10)};
}

/* يطابق كل المدخلات ويكشف التكرار داخل النص نفسه */
function matchAll(entries,ix){
  const seen=new Map();
  return entries.map((e,i)=>{
    const r={entry:e,index:i,...matchOne(e,ix)};
    if(r.status==='ok'){const k=r.picks[0].item.key;if(seen.has(k)){r.status='dup';r.dupOf=seen.get(k)}else seen.set(k,i)}
    r.choice=r.status==='ok'?r.picks[0].item.key:'';
    return r;
  });
}

window.MooodMatch={parse,buildIndex,matchAll,matchOne,normName,tokens,nameScore,digits:DIGITS,idKey,phoneKey,THRESHOLD:{OK,MAYBE}};

/* =====================================================================
 * لوحة «الإدخال الذكي» داخل نافذة التسجيل الجماعي للتوزيعات
 * ===================================================================== */
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const say=(m)=>typeof window.toast==='function'?window.toast(m):alert(m);
const $=id=>document.getElementById(id);
const rowsOf=()=>{try{return Array.isArray(data)?data:[]}catch(_){return []}};
const S={results:[],ix:null,scope:''};

window.MooodMatch.ui={esc,STATUS:()=>STATUS,VIA:()=>VIA};

/* فهرس يطابق مفاتيح bulkUniverse في app.js تماماً */
function bulkIndex(scope){
  const uni=typeof window.__distBulkUniverse==='function'?window.__distBulkUniverse(scope,''):[];
  const byKey=new Map(uni.map(x=>[x.key,x]));
  const rows=rowsOf(),items=new Map();
  const s=v=>String(v??'').trim();
  if(scope==='families'){
    for(const r of rows){
      const fid=s(r['رقم هوية الأسرة']),head=s(r['اسم رب الأسرة']),key='f|'+(fid||head);
      const u=byKey.get(key);if(!u)continue;
      let it=items.get(key);
      if(!it){it={key,name:u.name,id:u.id,ids:[fid],phones:[],alt:[],meta:{members:u.memberCount||0}};items.set(key,it)}
      const pid=s(r['رقم هوية الفرد']),pn=s(r['اسم الفرد']);
      if(pid)it.ids.push(pid);
      [r['رقم الجوال'],r['رقم جوال بديل']].forEach(p=>{const k=phoneKey(p);if(k&&!it.phones.includes(k))it.phones.push(k)});
      if(pn&&normName(pn)!==normName(u.name))it.alt.push({name:pn,label:pn+' ('+(s(r['صلة القرابة'])||'فرد')+')'});
    }
  }else{
    const famPhones=new Map();
    for(const r of rows){const fid=s(r['رقم هوية الأسرة'])||s(r['اسم رب الأسرة']);[r['رقم الجوال'],r['رقم جوال بديل']].forEach(p=>{const k=phoneKey(p);if(k){if(!famPhones.has(fid))famPhones.set(fid,new Set());famPhones.get(fid).add(k)}})}
    for(const u of uni){
      items.set(u.key,{key:u.key,name:u.name,id:u.id,ids:[u.id],group:u.fid,phones:[...(famPhones.get(u.fid||u.family)||[])],alt:[],meta:{family:u.family}});
    }
  }
  return buildIndex([...items.values()]);
}

function received(item,scope){
  const type=($('bulkRegType')?.value||'').trim();
  if(!type||typeof window.distCampaignFindDuplicate!=='function')return null;
  const draft=scope==='families'?{type,familyId:item.id,familyName:item.name,beneficiaryType:'عائلة'}:{type,beneficiaryType:scope==='children'?'طفل':'فرد',personId:item.id,familyId:item.group,familyName:item.meta?.family||'',beneficiaryName:item.name};
  try{return window.distCampaignFindDuplicate(draft,'')}catch(_){return null}
}

const STATUS={ok:['sp-ok','مطابق'],group:['sp-ok','هوية أسرة'],ambiguous:['sp-warn','اختر الصحيح'],maybe:['sp-warn','تشابه — تأكد'],none:['sp-bad','غير موجود'],dup:['sp-mute','مكرر في النص'],got:['sp-mute','استلم سابقاً']};
const VIA={typo:'هوية قريبة',id:'بالهوية',phone:'بالجوال',name:'بالاسم',alt:'عبر فرد',group:'هوية الأسرة'};

function chosenItems(r){
  if(r.status==='group')return r.picks.map(p=>p.item);
  if(!r.choice)return [];
  const p=r.picks.find(x=>x.item.key===r.choice);return p?[p.item]:[];
}

function analyse(){
  const box=$('spInput');if(!box)return;
  const scope=$('bulkRegScope')?.value||'families';
  const entries=parse(box.value);
  S.scope=scope;S.ix=bulkIndex(scope);S.results=matchAll(entries,S.ix);
  for(const r of S.results){
    const its=chosenItems(r);
    r.got=its.length&&its.every(it=>received(it,scope))?received(its[0],scope):null;
  }
  draw();
}

function draw(){
  const out=$('spResult');if(!out)return;
  const R=S.results;
  if(!R.length){out.innerHTML=$('spInput').value.trim()?'<div class="sp-empty">لم أجد أسماء أو أرقام هويات في النص.</div>':'';return}
  const count=k=>R.filter(r=>k(r)).length;
  const ready=R.filter(r=>!r.got&&r.status!=='dup'&&chosenItems(r).length);
  const readyN=ready.reduce((n,r)=>n+chosenItems(r).length,0);
  const needs=count(r=>(r.status==='ambiguous'||r.status==='maybe')&&!r.choice);
  const filtered=typeof window.__distBulkUniverse==='function'&&['bulkRegInside','bulkRegMinMembers','bulkRegMaxMembers','bulkRegMinAge','bulkRegMaxAge','bulkRegGender','bulkRegMarital','bulkRegSpecial'].some(id=>$(id)?.value);
  const chips=[
    ['sp-ok','جاهز للإضافة',readyN],['sp-warn','يحتاج اختيار',needs],['sp-bad','غير موجود',count(r=>r.status==='none')],
    ['sp-mute','مكرر',count(r=>r.status==='dup')],['sp-mute','استلم هذا النوع سابقاً',count(r=>r.got)]
  ].filter(c=>c[2]).map(c=>`<span class="sp-chip ${c[0]}"><b>${c[2]}</b> ${c[1]}</span>`).join('');
  const rows=R.map((r,i)=>{
    const st=r.got?STATUS.got:STATUS[r.status]||STATUS.none;
    let res='';
    if(r.status==='ok'||r.status==='dup'){const p=r.picks[0];res=`<b>${esc(p.item.name)}</b><small>${esc(p.item.id||'بدون هوية')} · ${VIA[p.via]||''}${p.label?' · '+esc(p.label):''}</small>${r.warn?`<small class="sp-warn-t">⚠ ${esc(r.warn)}</small>`:''}${r.status==='dup'?`<small>مكرر مع السطر ${r.dupOf+1}</small>`:''}`}
    else if(r.status==='group')res=`<b>${r.picks.length} مستفيد</b><small>${esc(r.note||'')}: ${r.picks.slice(0,4).map(p=>esc(p.item.name)).join('، ')}${r.picks.length>4?'…':''}</small>`;
    else if(r.picks.length)res=`<select class="sp-pick" data-i="${i}" aria-label="اختر المستفيد الصحيح"><option value="">— اختر من ${r.picks.length} نتائج —</option>${r.picks.map(p=>`<option value="${esc(p.item.key)}" ${r.choice===p.item.key?'selected':''}>${esc(p.item.name)} · ${esc(p.item.id||'—')} · ${p.score}%${p.label?' · '+esc(p.label):''}</option>`).join('')}</select>`;
    else res=`<small>${esc(r.note||'لا يوجد اسم قريب في السجل'+(filtered?' (قد تستبعده الفلاتر الحالية)':''))}</small>`;
    if(r.got)res+=`<small class="sp-warn-t">استلم «${esc(r.got.type)}» بتاريخ ${esc(r.got.date||'')}</small>`;
    return `<tr class="${st[0]}-row"><td>${i+1}</td><td class="sp-raw">${esc(r.entry.raw)}</td><td class="sp-res">${res}</td><td><span class="sp-chip ${st[0]}">${st[1]}</span></td><td><button type="button" class="sp-x" data-x="${i}" aria-label="حذف السطر">✕</button></td></tr>`;
  }).join('');
  out.innerHTML=`<div class="sp-chips">${chips}</div>
  <div class="sp-tablewrap"><table class="sp-table"><thead><tr><th>#</th><th>المُدخل</th><th>النتيجة في السجل</th><th>الحالة</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
  <div class="sp-actions"><button type="button" class="btn primary" id="spApply" ${readyN?'':'disabled'}>✓ تحديد ${readyN} مستفيد في القائمة</button>${count(r=>r.status==='none')?'<button type="button" class="btn" id="spCopyMissing">نسخ غير الموجودين</button>':''}<span class="sp-hint">${needs?'اختر الصحيح من القوائم المنسدلة ليُضاف مع المطابقين.':'راجع النتائج ثم اضغط تحديد.'}</span></div>`;
}

function apply(){
  if(!(window.bulkRegSelected instanceof Set))window.bulkRegSelected=new Set();
  let n=0;
  for(const r of S.results){if(r.got||r.status==='dup')continue;for(const it of chosenItems(r)){if(!bulkRegSelected.has(it.key)){bulkRegSelected.add(it.key);n++}}}
  const q=$('bulkRegSearch');if(q)q.value='';
  const only=$('spOnlySelected');if(only)only.checked=true;
  window.renderBulkRegisterPeople?.();
  say(n?`تم تحديد ${n} مستفيد. راجع القائمة ثم احفظ التوزيع.`:'كل المطابقين محددون مسبقاً');
}

function mount(){
  const modal=$('distBulkRegisterModal');if(!modal||$('spBox'))return;
  const body=modal.querySelector('.modalbody');if(!body)return;
  const box=document.createElement('details');box.className='sp-box';box.id='spBox';box.open=true;
  box.innerHTML=`<summary><span class="sp-spark" aria-hidden="true">✦</span><span><b>الإدخال الذكي</b><small>الصق قائمة الأسماء أو أرقام الهويات دفعة واحدة، والنظام يتعرف عليها تلقائياً</small></span></summary>
  <div class="sp-inner">
   <textarea id="spInput" rows="5" dir="rtl" placeholder="مثال:&#10;1- أحمد محمد أبو عريبان&#10;2- 401234567&#10;محمود خالد، 0599123456، فاطمة حسن&#10;أو انسخ عمود الأسماء/الهويات من Excel أو من رسالة واتساب"></textarea>
   <div class="sp-bar"><button type="button" class="btn primary" id="spRun">تحليل ومطابقة</button><button type="button" class="btn" id="spClear">مسح</button><label class="sp-only"><input type="checkbox" id="spOnlySelected"> عرض المحددين فقط في القائمة</label><span class="sp-hint">يقبل: اسم في كل سطر، أسماء مفصولة بفواصل، هويات (عربية أو إنجليزية)، جوالات، أو صفوف منسوخة من Excel. هوية أي فرد تدل على أسرته.</span></div>
   <div id="spResult" aria-live="polite"></div>
  </div>`;
  body.prepend(box);
  let t=0;const later=()=>{clearTimeout(t);t=setTimeout(analyse,450)};
  $('spInput').addEventListener('paste',()=>setTimeout(analyse,30));
  $('spInput').addEventListener('input',later);
  $('spRun').onclick=analyse;
  $('spClear').onclick=()=>{$('spInput').value='';S.results=[];draw();$('spInput').focus()};
  $('spOnlySelected').onchange=()=>window.renderBulkRegisterPeople?.();
  $('spResult').addEventListener('change',e=>{const s=e.target.closest('.sp-pick');if(!s)return;const r=S.results[+s.dataset.i];r.choice=s.value;const its=chosenItems(r);r.got=its.length&&received(its[0],S.scope)||null;
    // اختيار نفس الشخص مرتين يجعل الثاني مكرراً
    if(r.choice&&S.results.some((o,j)=>o!==r&&o.status!=='dup'&&chosenItems(o).some(it=>it.key===r.choice))){r.status='dup';r.dupOf=S.results.findIndex(o=>o!==r&&chosenItems(o).some(it=>it.key===r.choice))}
    draw()});
  $('spResult').addEventListener('click',e=>{
    const x=e.target.closest('.sp-x');if(x){S.results.splice(+x.dataset.x,1);draw();return}
    if(e.target.closest('#spApply'))apply();
    if(e.target.closest('#spCopyMissing')){const t=S.results.filter(r=>r.status==='none').map(r=>r.entry.raw).join('\n');navigator.clipboard?.writeText(t).then(()=>say('تم نسخ غير الموجودين'),()=>say(t))}
  });
  ['bulkRegScope','bulkRegType'].forEach(id=>$(id)?.addEventListener('change',()=>{if($('spInput').value.trim())analyse()}));
  $('bulkRegType')?.addEventListener('input',()=>{clearTimeout(t);if($('spInput').value.trim())t=setTimeout(analyse,600)});
}

/* «عرض المحددين فقط» + تنظيف اللوحة عند فتح النافذة */
function wrap(){
  const render=window.renderBulkRegisterPeople;
  if(typeof render==='function'&&!render.__sp){
    const w=function(){const r=render.apply(this,arguments);const only=$('spOnlySelected')?.checked;const tb=$('bulkRegTbody');if(tb)tb.querySelectorAll('tr').forEach(tr=>{const c=tr.querySelector('.bulk-reg-check');tr.hidden=!!(only&&c&&!c.checked)});return r};
    w.__sp=true;window.renderBulkRegisterPeople=w;
  }
  const open=window.openDistBulkRegisterModal;
  if(typeof open==='function'&&!open.__sp){
    const w=function(){mount();const i=$('spInput');if(i)i.value='';const o=$('spOnlySelected');if(o)o.checked=false;S.results=[];draw();return open.apply(this,arguments)};
    w.__sp=true;window.openDistBulkRegisterModal=w;
  }
}

/* زر «لصق أسماء أو هويات» في صفحة التوزيعات: يفتح التسجيل الجماعي والمؤشر في صندوق اللصق */
window.openDistSmartPaste=function(){
  window.openDistBulkRegisterModal();
  const box=$('spBox');if(box)box.open=true;
  setTimeout(()=>{const i=$('spInput');if(i){i.focus();box?.scrollIntoView({block:'start',behavior:'smooth'})}},120);
};

function boot(){mount();wrap()}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
window.addEventListener('load',wrap);
})();
