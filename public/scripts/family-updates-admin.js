/* مساحة عمل طلبات تحديث بيانات الأسر — لوحة الإدارة */
const STATUS={new:'جديد',reviewing:'قيد المراجعة',approved:'معتمد',rejected:'مرفوض'};
const CODE_STATUS={active:'ساري',used:'مستخدم',expired:'منتهي',revoked:'ملغى'};
const FAMILY_KEYS=['اسم رب الأسرة','رقم هوية الأسرة','رقم الجوال','رقم جوال بديل','داخل/خارج المخيم','المحافظة الأصلية','حالة المسكن الأصلي','نوع السكن الحالي','العنوان','ملاحظات الأسرة','حالة اكتمال بيانات الأسرة'];
const LABELS={'داخل/خارج المخيم':'مكان الإقامة','اسم الفرد':'الاسم','رقم هوية الفرد':'رقم الهوية','رقم هوية الأسرة':'هوية رب الأسرة'};
const HEALTH=/مرض|إصابة|اصابة|إعاقة|اعاقة|معاق|حامل|حمل|مرضعة|رضاعة|يتيم|صحي/;
const REJECT_REASONS=['البيانات غير مطابقة لبطاقة الهوية','يلزم إحضار مستندات داعمة إلى الإدارة','طلب مكرر أو تمت معالجته سابقاً','معلومات ناقصة أو غير واضحة'];
const EXPIRY=[['1','ساعة'],['24','24 ساعة'],['72','3 أيام'],['168','7 أيام']];

/* ---------- أدوات ---------- */
const $=(tag,text,cls,attrs)=>{const n=document.createElement(tag);if(text!=null&&text!=='')n.textContent=text;if(cls)n.className=cls;if(attrs)for(const[k,v]of Object.entries(attrs))n.setAttribute(k,v);return n};
const ICONS={
 search:'<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',refresh:'<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>',
 check:'<path d="M5 12.5l4.5 4.5L19 7.5"/>',x:'<path d="M6 6l12 12M18 6L6 18"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 key:'<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3M15 8l2 2"/>',inbox:'<path d="M3 13l3-8h12l3 8v6H3z"/><path d="M3 13h5l1 3h6l1-3h5"/>',
 list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
 home:'<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',plus:'<path d="M12 5v14M5 12h14"/>',trash:'<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
 edit:'<path d="M4 20h4L19 9l-4-4L4 16z"/>',copy:'<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a1 1 0 0 1 1-1h10"/>',
 wa:'<path d="M4 20l1.3-4A8 8 0 1 1 8 19z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 .8a4 4 0 0 1-2.3-2.3l.8-1-1-2z"/>',
 heart:'<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.5 15.4 12 20 12 20z"/>',
 alert:'<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
 chevR:'<path d="M9 6l6 6-6 6"/>',chevL:'<path d="M15 6l-6 6 6 6"/>',link:'<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
 eye:'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',ban:'<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>',
 sync:'<path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5"/>',send:'<path d="M21 3L3 10.5l7 3 3 7z"/><path d="M10 13.5L21 3"/>'
};
const ic=(name,size=18)=>{const s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('width',size);s.setAttribute('height',size);s.setAttribute('aria-hidden','true');s.setAttribute('class','fx-ic');s.innerHTML=ICONS[name]||'';return s};
const btn=(label,cls,onclick,icon)=>{const b=$('button',undefined,'fx-btn'+(cls?' '+cls:''));b.type='button';if(icon)b.append(ic(icon,17));if(label)b.append($('span',label));if(onclick)b.onclick=onclick;return b};
const busy=(b,on)=>{if(!b)return;b.disabled=on;b.classList.toggle('is-busy',on);b.setAttribute('aria-busy',String(on))};
const empty=v=>v===undefined||v===null||String(v).trim()==='';
const norm=s=>String(s??'').replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[إأآ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/\s+/g,' ').trim().toLowerCase();
const ref=id=>String(id||'').slice(0,8).toUpperCase();
const initial=n=>(String(n||'').trim()||'؟').charAt(0);
const label=k=>LABELS[k]||k.replace(/[؟?]$/,'؟');
const dateFmt=new Intl.DateTimeFormat('ar-EG-u-nu-latn',{dateStyle:'medium',timeStyle:'short'});
const dayFmt=new Intl.DateTimeFormat('ar-EG-u-nu-latn',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
const when=v=>v?dateFmt.format(new Date(v)):'—';
const rtf=new Intl.RelativeTimeFormat('ar',{numeric:'auto'});
function ago(t){
 const d=(t-Date.now())/1000,a=Math.abs(d);
 if(a<60)return d<0?'الآن':'خلال لحظات';
 if(a<3600)return rtf.format(Math.round(d/60),'minute');
 if(a<86400)return rtf.format(Math.round(d/3600),'hour');
 if(a<86400*30)return rtf.format(Math.round(d/86400),'day');
 return when(t);
}
const ageHours=t=>(Date.now()-t)/36e5;
const plural=(n,one,two,few,many)=>n===1?one:n===2?two:(n>=3&&n<=10?n+' '+few:n+' '+many);

/* ---------- نوافذ وتنبيهات ---------- */
function toast(text,kind=''){
 let host=document.querySelector('.fx-toasts');if(!host){host=$('div',undefined,'fx-toasts',{'aria-live':'polite'});document.body.append(host)}
 const t=$('div',undefined,'fx-toast '+kind,{role:kind==='error'?'alert':'status'});
 t.append(ic(kind==='error'?'alert':kind==='ok'?'check':'info'),$('span',text));
 host.append(t);setTimeout(()=>{t.classList.add('out');setTimeout(()=>t.remove(),250)},kind==='error'?6000:3500);
}
function modal({title,text,body,actions=[],tone='',dismiss=true}){
 const prev=document.activeElement;
 const ov=$('div',undefined,'fx-overlay'),box=$('div',undefined,'fx-modal '+tone,{role:'dialog','aria-modal':'true'});
 const h=$('h3',title);box.append(h);if(text)box.append($('p',text,'fx-muted'));if(body)box.append(body);
 const foot=$('div',undefined,'fx-modal-foot');box.append(foot);ov.append(box);document.body.append(ov);
 const close=()=>{ov.remove();document.removeEventListener('keydown',key);prev?.focus?.()};
 const key=e=>{if(e.key==='Escape'&&dismiss)close()};document.addEventListener('keydown',key);
 if(dismiss)ov.addEventListener('click',e=>{if(e.target===ov)close()});
 const setActions=list=>{foot.replaceChildren(...list.map(a=>{const b=btn(a.label,a.cls,()=>a.run?a.run(b,close):close(),a.icon);return b}));foot.lastElementChild?.focus()};
 setActions(actions);
 return {box,close,setActions,setTitle:t=>h.textContent=t};
}
const confirmBox=(o)=>new Promise(res=>{modal({...o,actions:[{label:o.no||'إلغاء',cls:'ghost',run:(b,c)=>{c();res(false)}},{label:o.yes||'تأكيد',cls:o.danger?'danger':'primary',icon:o.icon,run:(b,c)=>{c();res(true)}}]})});
async function copy(text,msg='تم النسخ'){
 try{await navigator.clipboard.writeText(text);toast(msg,'ok')}
 catch{const t=$('textarea');t.value=text;document.body.append(t);t.select();let ok=false;try{ok=document.execCommand('copy')}catch{}t.remove();toast(ok?msg:'تعذر النسخ تلقائياً',ok?'ok':'error')}
}
function progress(title,labels){
 const list=$('ul',undefined,'fx-steps');
 const items=labels.map(l=>{const li=$('li');li.append($('i'),$('span',l));list.append(li);return li});
 const note=$('p','','fx-muted');const body=$('div');body.append(list,note);
 const m=modal({title,body,actions:[],dismiss:false});
 return {
  step(i){items.forEach((li,n)=>li.className=n<i?'ok':n===i?'run':'')},
  finish(text,{failedAt,extra}={}){
   items.forEach((li,n)=>li.className=failedAt===undefined||n<failedAt?'ok':n===failedAt?'fail':'');
   m.setTitle(failedAt===undefined?'اكتملت العملية بنجاح':'تحتاج إلى متابعة');note.textContent=text;
   const acts=[{label:'إغلاق',cls:'primary'}];if(extra)acts.unshift(extra(m.close));
   m.setActions(acts);
  }
 };
}

/* ---------- تحليل الطلب ---------- */
function analyse(x){
 const snap=x.snapshot?.records||[],before=rid=>snap.find(o=>o.recordId===rid)?.data||{};
 const name=d=>d['اسم الفرد']||d['اسم رب الأسرة']||'فرد';
 const family=new Map(),members=[];
 for(const u of x.payload?.updates||[]){
  const old=before(u.recordId),rows=[];
  const keys=[...new Set([...Object.keys(u.data||{}),...Object.keys(old)])].filter(k=>!k.endsWith('?')&&k!=='رقم هوية رب الأسرة');
  for(const k of keys){
   const a=old[k],b=u.data?.[k];if(!(k in (u.data||{})))continue;
   if(String(a??'')===String(b??''))continue;
   if(FAMILY_KEYS.includes(k)){if(!family.has(k))family.set(k,{key:k,old:a,new:b});continue}
   rows.push({key:k,old:a,new:b,health:HEALTH.test(k)});
  }
  if(rows.length)members.push({recordId:u.recordId,name:name(u.data||old),relation:old['صلة القرابة']||'',id:old['رقم هوية الفرد']||'',gender:old['الجنس']||'',rows});
 }
 const additions=(x.payload?.additions||[]).map(d=>({name:name(d),data:d,rows:Object.entries(d).filter(([k,v])=>!empty(v)&&!k.endsWith('?')&&!FAMILY_KEYS.includes(k)).map(([k,v])=>({key:k,new:v,health:HEALTH.test(k)}))}));
 const deletions=(x.payload?.deletions||[]).map(rid=>{const d=before(rid);return {name:name(d),data:d}});
 const head=snap.find(r=>r.data?.['صلة القرابة']==='رب الأسرة')?.data||snap[0]?.data||{};
 const health=members.some(m=>m.rows.some(r=>r.health))||additions.some(a=>a.rows.some(r=>r.health));
 return {family:[...family.values()],members,additions,deletions,head,health,size:snap.length};
}

/* ======================================================================= */
export async function render(root,authFetch,app){
 const S={requests:[],codes:null,audit:null,filter:'pending',query:'',sort:'oldest',tab:'requests',loadedAt:0,openId:null,lastNew:null};
 document.querySelectorAll('.fx-drawer,.fx-scrim').forEach(n=>n.remove()); // من عرض سابق
 const nameOf=fid=>app.heads().find(h=>h.id===fid)?.name||'';
 const wrap=$('div',undefined,'fx');

 /* ---- الترويسة ---- */
 const top=$('div',undefined,'fx-top');
 const kpis=$('div',undefined,'fx-kpis');
 const sla=$('div',undefined,'fx-sla');sla.hidden=true;
 const linkRow=$('div',undefined,'fx-linkrow');
 const formUrl=new URL('/update',location.origin).href;
 const openForm=btn('نموذج الأهالي','ghost sm',()=>window.open(formUrl,'_blank','noopener'),'link');
 const copyForm=btn('نسخ الرابط','ghost sm',()=>copy(formUrl,'تم نسخ رابط النموذج'),'copy');
 const refreshBtn=btn('تحديث','ghost sm',async()=>{busy(refreshBtn,true);await reloadAll();busy(refreshBtn,false)},'refresh');
 const stamp=$('span','','fx-stamp');
 linkRow.append(stamp,openForm,copyForm,refreshBtn);
 top.append(kpis,sla,linkRow);

 /* ---- التبويبات ---- */
 const tabsEl=$('div',undefined,'fx-tabs',{role:'tablist'});
 const TABS=[['requests','الطلبات','inbox'],['issue','إصدار رمز','key'],['codes','الرموز','list'],['audit','السجل','clock']];
 const panes={},tabBtns={};
 TABS.forEach(([k,l,i])=>{
  const b=$('button',undefined,'fx-tab',{type:'button',role:'tab','aria-selected':'false','data-k':k});b.append(ic(i,17),$('span',l));
  const n=$('em','','fx-tab-n');n.hidden=true;b.append(n);b.onclick=()=>setTab(k);tabBtns[k]=b;tabsEl.append(b);
  panes[k]=$('section',undefined,'fx-pane',{role:'tabpanel'});panes[k].hidden=true;
 });
 tabsEl.onkeydown=e=>{if(!['ArrowLeft','ArrowRight'].includes(e.key))return;const i=TABS.findIndex(t=>t[0]===S.tab);const j=(i+(e.key==='ArrowLeft'?1:-1)+TABS.length)%TABS.length;setTab(TABS[j][0]);tabBtns[TABS[j][0]].focus()};
 function setTab(k){
  S.tab=k;TABS.forEach(([t])=>{tabBtns[t].setAttribute('aria-selected',String(t===k));panes[t].hidden=t!==k});
  if(k==='codes'&&!S.codes)loadCodes();if(k==='audit'&&!S.audit)loadAudit();
  if(k==='issue')setTimeout(()=>issueSearch.focus(),50);
 }
 wrap.append(top,tabsEl,...Object.values(panes));

 /* ================= الطلبات ================= */
 const reqTools=$('div',undefined,'fx-tools');
 const sBox=$('label',undefined,'fx-search');const reqSearch=$('input','', '',{type:'search',placeholder:'ابحث بالاسم أو الهوية أو رقم المتابعة','aria-label':'بحث في الطلبات'});sBox.append(ic('search'),reqSearch);
 const chips=$('div',undefined,'fx-chips',{role:'group','aria-label':'تصفية حسب الحالة'});
 const FILTERS=[['pending','بانتظار القرار'],['new','جديد'],['reviewing','قيد المراجعة'],['approved','معتمد'],['rejected','مرفوض'],['all','الكل']];
 const chipEls={};FILTERS.forEach(([k,l])=>{const c=$('button',undefined,'fx-chip',{type:'button','aria-pressed':'false'});c.append($('span',l),$('b','0'));c.onclick=()=>{S.filter=k;drawList()};chipEls[k]=c;chips.append(c)});
 const sortSel=$('select','', 'fx-select',{'aria-label':'ترتيب'});[['oldest','الأقدم أولاً'],['newest','الأحدث أولاً'],['size','الأكثر تغييرات']].forEach(([v,l])=>{const o=$('option',l);o.value=v;sortSel.append(o)});
 sortSel.value=S.sort;sortSel.onchange=()=>{S.sort=sortSel.value;drawList()};
 reqTools.append(sBox,sortSel);
 const listEl=$('div',undefined,'fx-list',{'aria-live':'polite'});
 panes.requests.append(reqTools,chips,listEl);
 let st;reqSearch.oninput=()=>{clearTimeout(st);st=setTimeout(()=>{S.query=norm(reqSearch.value);drawList()},120)};

 const skeleton=n=>Array.from({length:n},()=>$('div',undefined,'fx-skel'));

 async function loadRequests(silent){
  if(!silent)listEl.replaceChildren(...skeleton(4));
  try{
   const r=await authFetch('/admin/family-updates?status=all');
   const prevNew=S.lastNew;S.requests=r.requests||[];S.loadedAt=Date.now();
   const nNew=S.requests.filter(x=>x.status==='new').length;
   if(silent&&prevNew!=null&&nNew>prevNew)toast(plural(nNew-prevNew,'وصل طلب جديد','وصل طلبان جديدان','طلبات جديدة','طلباً جديداً'),'ok');
   S.lastNew=nNew;drawKpis();drawList();
  }catch(e){if(!silent){listEl.replaceChildren(errorBox(e.message,()=>loadRequests()))}}
 }
 function errorBox(msg,retry){const d=$('div',undefined,'fx-empty err');d.append(ic('alert',28),$('p',msg));if(retry)d.append(btn('إعادة المحاولة','primary sm',retry,'refresh'));return d}

 function drawKpis(){
  const c=k=>S.requests.filter(x=>x.status===k).length;
  const pend=S.requests.filter(x=>x.status==='new'||x.status==='reviewing');
  const active=S.codes?S.codes.filter(x=>x.status==='active').length:null;
  const items=[['new',c('new'),'طلبات جديدة','inbox'],['reviewing',c('reviewing'),'قيد المراجعة','eye'],['approved',c('approved'),'معتمدة','check'],['rejected',c('rejected'),'مرفوضة','ban'],['codes',active,'رموز سارية','key']];
  kpis.replaceChildren(...items.map(([k,n,l,i])=>{
   const b=$('button',undefined,'fx-kpi k-'+k,{type:'button'});
   const iw=$('span',undefined,'fx-kpi-ic');iw.append(ic(i,20));
   const t=$('span');t.append($('b',n==null?'—':String(n)),$('small',l));b.append(iw,t);
   b.onclick=()=>{if(k==='codes'){setTab('codes')}else{S.filter=k;setTab('requests');drawList()}};
   b.setAttribute('aria-label',l+': '+(n??'غير محمّل'));
   return b;
  }));
  const n=pend.length;tabBtns.requests.querySelector('em').textContent=n;tabBtns.requests.querySelector('em').hidden=!n;
  // مؤشر زمن الانتظار
  if(n){
   const oldest=pend.reduce((a,b)=>a.createdAt<b.createdAt?a:b);
   const h=ageHours(oldest.createdAt),late=pend.filter(x=>ageHours(x.createdAt)>48).length;
   sla.hidden=false;sla.className='fx-sla '+(h>72?'bad':h>24?'warn':'ok');
   sla.replaceChildren(ic('clock'),$('span',`أقدم طلب بانتظار القرار أُرسل ${ago(oldest.createdAt)}`+(late?` · ${plural(late,'طلب واحد','طلبان','طلبات','طلباً')} تجاوز 48 ساعة`:'')));
   const go=btn('افتح الأقدم','link sm',()=>openDrawer(oldest.id));sla.append(go);
  }else{sla.hidden=false;sla.className='fx-sla ok';sla.replaceChildren(ic('check'),$('span','لا توجد طلبات بانتظار القرار. عمل رائع!'))}
  stamp.textContent=S.loadedAt?'آخر تحديث '+ago(S.loadedAt):'';
 }

 function filtered(){
  const q=S.query;
  let list=S.requests.filter(x=>S.filter==='all'||(S.filter==='pending'?(x.status==='new'||x.status==='reviewing'):x.status===S.filter));
  if(q)list=list.filter(x=>norm(x.familyName+' '+x.familyId+' '+ref(x.id)+' '+x.id).includes(q));
  const size=x=>x.updates+x.additions*2+x.deletions*2;
  list.sort(S.sort==='newest'?(a,b)=>b.createdAt-a.createdAt:S.sort==='size'?(a,b)=>size(b)-size(a):(a,b)=>a.createdAt-b.createdAt);
  return list;
 }
 function drawList(){
  FILTERS.forEach(([k])=>{
   const n=k==='all'?S.requests.length:k==='pending'?S.requests.filter(x=>x.status==='new'||x.status==='reviewing').length:S.requests.filter(x=>x.status===k).length;
   chipEls[k].querySelector('b').textContent=n;chipEls[k].setAttribute('aria-pressed',String(S.filter===k));
  });
  const list=filtered();
  if(!list.length){
   const d=$('div',undefined,'fx-empty');d.append(ic(S.query?'search':'inbox',30),$('p',S.query?'لا توجد نتائج مطابقة للبحث.':S.filter==='pending'?'لا توجد طلبات بانتظار القرار حالياً.':'لا توجد طلبات في هذا التصنيف.'));
   if(S.filter!=='all'||S.query)d.append(btn('عرض كل الطلبات','ghost sm',()=>{S.filter='all';S.query='';reqSearch.value='';drawList()}));
   listEl.replaceChildren(d);return;
  }
  listEl.replaceChildren(...list.map(rowCard));
 }
 function rowCard(x){
  const pend=x.status==='new'||x.status==='reviewing',h=ageHours(x.createdAt);
  const card=$('button',undefined,'fx-req s-'+x.status+(S.openId===x.id?' is-open':''),{type:'button','data-id':x.id});
  const av=$('span',initial(x.familyName),'fx-av');
  const main=$('span',undefined,'fx-req-main');
  const t=$('span',undefined,'fx-req-title');t.append($('strong',x.familyName||'أسرة بدون اسم'),$('span',STATUS[x.status]||x.status,'fx-badge b-'+x.status));
  const meta=$('span',undefined,'fx-req-meta');
  meta.append($('span','هوية '+x.familyId),$('span','#'+ref(x.id),'fx-mono'));
  const tm=$('span',ago(x.createdAt),pend&&h>72?'fx-late bad':pend&&h>24?'fx-late warn':'');tm.title=when(x.createdAt);meta.append(tm);
  const tags=$('span',undefined,'fx-req-tags');
  if(x.updates)tags.append($('span',`${x.updates} تعديل`,'fx-tag t-u'));
  if(x.additions)tags.append($('span',`${x.additions} إضافة`,'fx-tag t-a'));
  if(x.deletions)tags.append($('span',`${x.deletions} حذف`,'fx-tag t-d'));
  if(!pend&&x.reviewedBy)tags.append($('span',(x.status==='approved'?'اعتمده ':'رفضه ')+x.reviewedBy,'fx-tag'));
  main.append(t,meta,tags);
  const go=ic('chevL',18);go.classList.add('fx-go');
  card.append(av,main,go);
  card.onclick=()=>openDrawer(x.id);
  return card;
 }

 /* ================= لوحة التفاصيل ================= */
 const drawer=$('aside',undefined,'fx-drawer',{role:'dialog','aria-modal':'true','aria-label':'تفاصيل الطلب'});
 const scrim=$('div',undefined,'fx-scrim');
 const dHead=$('div',undefined,'fx-d-head'),dBody=$('div',undefined,'fx-d-body'),dFoot=$('div',undefined,'fx-d-foot');
 drawer.append(dHead,dBody,dFoot);drawer.hidden=scrim.hidden=true;
 document.body.append(scrim,drawer);
 let lastFocus=null,dToken=0;
 const closeDrawer=()=>{drawer.classList.remove('show');scrim.classList.remove('show');S.openId=null;setTimeout(()=>{if(!S.openId){drawer.hidden=scrim.hidden=true}},250);document.removeEventListener('keydown',dKeys);lastFocus?.focus?.();listEl.querySelectorAll('.is-open').forEach(n=>n.classList.remove('is-open'))};
 scrim.onclick=closeDrawer;
 function dKeys(e){
  if(document.querySelector('.fx-overlay'))return;
  if(e.key==='Escape')closeDrawer();
  if(e.target.matches('input,textarea,select'))return;
  if(e.key==='j'||e.key==='ArrowDown'&&e.altKey)step(1);
  if(e.key==='k'||e.key==='ArrowUp'&&e.altKey)step(-1);
 }
 function step(d){const l=filtered(),i=l.findIndex(x=>x.id===S.openId);const n=l[i+d];if(n)openDrawer(n.id)}

 async function openDrawer(id){
  if(!drawer.classList.contains('show'))lastFocus=document.activeElement;
  S.openId=id;const my=++dToken;
  listEl.querySelectorAll('.fx-req').forEach(n=>n.classList.toggle('is-open',n.dataset.id===id));
  drawer.hidden=scrim.hidden=false;requestAnimationFrame(()=>{drawer.classList.add('show');scrim.classList.add('show')});
  document.removeEventListener('keydown',dKeys);document.addEventListener('keydown',dKeys);
  const brief=S.requests.find(x=>x.id===id);
  drawHead(brief,null);dBody.replaceChildren(...skeleton(3));dFoot.replaceChildren();
  try{
   const x=(await authFetch('/admin/family-updates?id='+encodeURIComponent(id))).request;
   if(my!==dToken)return;
   drawHead(brief||x,x);drawDetail(x);drawActions(x);
   dHead.querySelector('.fx-close')?.focus();
  }catch(e){if(my===dToken)dBody.replaceChildren(errorBox(e.message,()=>openDrawer(id)))}
 }
 function drawHead(b,x){
  const list=filtered(),i=list.findIndex(r=>r.id===S.openId);
  const nav=$('div',undefined,'fx-d-nav');
  const prev=btn('','icon',()=>step(-1),'chevR');prev.disabled=i<=0;prev.setAttribute('aria-label','الطلب السابق');prev.title='السابق (K)';
  const next=btn('','icon',()=>step(1),'chevL');next.disabled=i<0||i>=list.length-1;next.setAttribute('aria-label','الطلب التالي');next.title='التالي (J)';
  const pos=$('span',i>=0?`${i+1} من ${list.length}`:'','fx-muted sm');
  const close=btn('','icon fx-close',closeDrawer,'x');close.setAttribute('aria-label','إغلاق');
  nav.append(close,$('span',undefined,'fx-grow'),pos,prev,next);
  const id=$('div',undefined,'fx-d-id');
  const name=b?.familyName||nameOf(b?.familyId)||'أسرة';
  id.append($('span',initial(name),'fx-av lg'));
  const t=$('div',undefined,'fx-grow');
  const h=$('h3');h.append($('span',name),$('span',STATUS[(x||b)?.status]||'','fx-badge b-'+(x||b)?.status));
  const meta=$('div',undefined,'fx-d-meta');
  meta.append($('span','هوية '+(b?.familyId||'')));
  const r=$('button',undefined,'fx-refchip',{type:'button',title:'نسخ رقم المتابعة'});r.append($('span','#'+ref(S.openId),'fx-mono'),ic('copy',14));r.onclick=()=>copy(ref(S.openId),'تم نسخ رقم المتابعة');
  meta.append(r);
  t.append(h,meta);id.append(t);
  dHead.replaceChildren(nav,id);
 }
 function timeline(x){
  const ol=$('ol',undefined,'fx-tl');
  const add=(cls,title,sub)=>{const li=$('li',undefined,cls);li.append($('i'),$('b',title),$('small',sub));ol.append(li)};
  add('done','استلام الطلب',when(x.createdAt)+' · '+ago(x.createdAt));
  if(x.status==='new')add('cur','بانتظار المراجعة','لم يبدأ أحد المراجعة بعد');
  else add(x.status==='reviewing'?'cur':'done','المراجعة',x.status==='reviewing'?'قيد المراجعة الآن':'تمت');
  if(x.status==='approved')add('done ok','تم الاعتماد',when(x.reviewedAt)+(x.reviewedBy?' · بواسطة '+x.reviewedBy:''));
  else if(x.status==='rejected')add('done bad','تم الرفض',when(x.reviewedAt)+(x.reviewedBy?' · بواسطة '+x.reviewedBy:''));
  else add('','القرار','اعتماد أو رفض');
  return ol;
 }
 function diffTable(rows,mode){
  const t=$('div',undefined,'fx-diff');
  rows.forEach(r=>{
   const row=$('div',undefined,'fx-diff-row'+(r.health?' is-health':''));
   const k=$('div',undefined,'fx-diff-k');k.append($('span',label(r.key)));if(r.health){const h=$('span',undefined,'fx-mini h');h.append(ic('heart',12),'صحي');k.append(h)}
   const v=$('div',undefined,'fx-diff-v');
   if(mode!=='add'){v.append($('del',empty(r.old)?'فارغ':String(r.old)),$('span','←','fx-arrow'))}
   v.append($('ins',empty(r.new)?'فارغ':String(r.new)));
   row.append(k,v);t.append(row);
  });
  return t;
 }
 function section(title,icon,cls,count){
  const s=$('section',undefined,'fx-sec '+(cls||''));
  const h=$('header');const iw=$('span',undefined,'fx-sec-ic');iw.append(ic(icon,16));h.append(iw,$('h4',title));if(count!=null)h.append($('span',String(count),'fx-count'));
  s.append(h);return s;
 }
 function drawDetail(x){
  const a=analyse(x);
  const nodes=[];
  // ملخص
  const sum=$('div',undefined,'fx-sum');
  [['t-u',a.members.reduce((n,m)=>n+m.rows.length,0)+a.family.length,'حقل معدّل'],['t-a',a.additions.length,'فرد مضاف'],['t-d',a.deletions.length,'طلب حذف'],['',a.size,'أفراد في السجل']].forEach(([c,n,l])=>{const d=$('div',undefined,'fx-sum-i '+c);d.append($('b',String(n)),$('small',l));sum.append(d)});
  nodes.push(sum);
  if(a.health){const n=$('div',undefined,'fx-note warn');n.append(ic('heart'),$('span','يتضمن الطلب تغييرات على بيانات صحية حساسة؛ يُرجى التحقق منها بعناية قبل الاعتماد.'));nodes.push(n)}
  if(x.status==='rejected'&&x.rejectionReason){const n=$('div',undefined,'fx-note bad');n.append(ic('ban'),$('span','سبب الرفض: '+x.rejectionReason));nodes.push(n)}
  nodes.push(timeline(x));
  if(a.family.length){const s=section('بيانات الأسرة العامة','home','',a.family.length);s.append(diffTable(a.family));nodes.push(s)}
  a.members.forEach(m=>{
   const s=section(m.name,'user','',m.rows.length);
   const sub=$('div',undefined,'fx-sec-sub');[m.relation,m.id&&'هوية '+m.id].filter(Boolean).forEach(v=>sub.append($('span',v)));
   s.querySelector('header').after(sub);s.append(diffTable(m.rows));nodes.push(s);
  });
  a.additions.forEach(m=>{
   const s=section('إضافة: '+m.name,'plus','is-add');s.append(diffTable(m.rows,'add'));nodes.push(s);
  });
  a.deletions.forEach(m=>{
   const s=section('طلب حذف: '+m.name,'trash','is-del');
   const info=$('div',undefined,'fx-kv');
   ['صلة القرابة','رقم هوية الفرد','الجنس','تاريخ الميلاد','العمر التقريبي'].filter(k=>!empty(m.data[k])).forEach(k=>{const d=$('div');d.append($('small',label(k)),$('b',String(m.data[k])));info.append(d)});
   s.append(info);nodes.push(s);
  });
  if(!a.family.length&&!a.members.length&&!a.additions.length&&!a.deletions.length){const e=$('div',undefined,'fx-empty');e.append(ic('info',26),$('p','لا توجد فروقات ظاهرة بين الطلب والسجل الحالي.'));nodes.push(e)}
  dBody.replaceChildren(...nodes);dBody.scrollTop=0;
 }
 function drawActions(x){
  dFoot.replaceChildren();
  if(x.status==='approved'){
   dFoot.append($('span','الطلب معتمد. إن لم يظهر التحديث في صفحة العائلة على هذا الجهاز:','fx-muted sm fx-grow'),btn('مزامنة سجل العائلة','ghost',()=>approve(x,false),'sync'));return;
  }
  if(x.status==='rejected'){dFoot.append($('span','تمت معالجة هذا الطلب بالرفض.','fx-muted sm'));return}
  const rejectB=btn('رفض','danger-soft',()=>rejectFlow(x),'ban');
  const approveB=btn('اعتماد الطلب','ok',async()=>{
   if(await confirmBox({title:'اعتماد الطلب؟',text:'ستُطبَّق التغييرات على سجلات الأسرة فوراً، ويُحدَّث سجل العائلة على هذا الجهاز.',yes:'اعتماد وتطبيق',icon:'check'}))approve(x,true);
  },'check');
  if(x.status==='new'){
   const rev=btn('بدء المراجعة','ghost',async()=>{busy(rev,true);try{await decide(x,'reviewing','');toast('تم نقل الطلب إلى قيد المراجعة','ok');await loadRequests(true);openDrawer(x.id)}catch(e){toast(e.message,'error');busy(rev,false)}},'eye');
   dFoot.append(rejectB,rev,approveB);
  }else dFoot.append(rejectB,approveB);
 }
 const decide=(x,decision,reason)=>authFetch('/admin/family-updates?id='+encodeURIComponent(x.id),{method:'POST',body:JSON.stringify({decision,reason})});
 function rejectFlow(x){
  const body=$('div',undefined,'fx-reject');
  const ta=$('textarea','', 'fx-input',{rows:'3',placeholder:'اكتب سبب الرفض ليظهر في سجل الطلب…','aria-label':'سبب الرفض',maxlength:'500'});
  const quick=$('div',undefined,'fx-chips');
  REJECT_REASONS.forEach(r=>{const c=$('button',r,'fx-chip',{type:'button'});c.onclick=()=>{ta.value=r;ta.dispatchEvent(new Event('input'));ta.focus()};quick.append(c)});
  const err=$('p','','fx-err');ta.oninput=()=>{err.textContent=''};
  body.append($('small','أسباب شائعة:','fx-muted'),quick,ta,err);
  const m=modal({title:'رفض طلب '+(x.familyName||nameOf(x.familyId)||'الأسرة'),text:'سيتم إغلاق الطلب دون تعديل بيانات الأسرة، ويمكن للأسرة تقديم طلب جديد.',body,tone:'danger',actions:[
   {label:'إلغاء',cls:'ghost'},
   {label:'تأكيد الرفض',cls:'danger',icon:'ban',run:async(b,close)=>{
    const reason=ta.value.trim();if(reason.length<3){err.textContent='سبب الرفض مطلوب (3 أحرف على الأقل).';ta.focus();return}
    busy(b,true);
    try{await decide(x,'reject',reason);close();toast('تم رفض الطلب','ok');await loadRequests(true);openDrawer(x.id)}
    catch(e){err.textContent=e.message;busy(b,false)}
   }}]});
  setTimeout(()=>ta.focus(),50);return m;
 }
 /* الاعتماد ثم تحديث سجل العائلة على هذا الجهاز مع إظهار كل مرحلة */
 async function approve(x,needsDecision,overwrite=false){
  const p=progress(needsDecision?'جارٍ اعتماد الطلب':'مزامنة سجل العائلة',['اعتماد الطلب في الخادم','تحديث سجل العائلة على هذا الجهاز','تحديث قائمة الطلبات']);
  let stage=needsDecision?0:1;p.step(stage);
  try{
   if(needsDecision)await decide(x,'approve');
   stage=1;p.step(1);
   const m=await app.apply(x.id,overwrite);
   stage=2;p.step(2);await loadRequests(true);if(S.openId===x.id)openDrawer(x.id);
   if(m?.blocked)p.finish(`يوجد ${m.blocked} سجل عليه تعديل محلي غير مرفوع على هذا الجهاز، فلم يُستبدل.`,{failedAt:1,
    extra:close=>({label:'استبدال بالمعتمد',cls:'danger',run:async()=>{close();if(await confirmBox({title:'استبدال التعديلات المحلية؟',text:'سيُلغى التعديل المحلي غير المرفوع على هذه السجلات.',yes:'استبدال',danger:true}))approve(x,false,true)}})});
   else p.finish(m?.changed?`تم تحديث ${m.changed} سجل في صفحة العائلة.`:'سجل العائلة على هذا الجهاز محدّث.');
  }catch(e){
   const conflict=/تعارض/.test(e.message||'');
   p.finish(stage?`الطلب معتمد، لكن تعذر تحديث هذا الجهاز: ${e.message} افتح الطلب واضغط «مزامنة سجل العائلة».`:conflict?e.message+' يُنصح برفض الطلب وإصدار رمز جديد للأسرة لتقديم طلب محدّث.':e.message,{failedAt:stage});
   loadRequests(true);
  }
 }

 /* ================= إصدار رمز ================= */
 const issue=panes.issue;
 const steps=$('ol',undefined,'fx-mini-steps');['اختر الأسرة','حدد الصلاحية','أرسل الرمز'].forEach((s,i)=>{const li=$('li',undefined,i===0?'on':'');li.append($('b',String(i+1)),$('span',s));steps.append(li)});
 const isBox=$('label',undefined,'fx-search lg');const issueSearch=$('input','', '',{type:'search',placeholder:'ابحث باسم رب الأسرة أو رقم الهوية أو الجوال','aria-label':'بحث عن رب الأسرة',autocomplete:'off'});isBox.append(ic('search'),issueSearch);
 const matches=$('div',undefined,'fx-matches',{role:'listbox'}),stage=$('div',undefined,'fx-stage',{'aria-live':'polite'});
 issue.append(steps,isBox,matches,stage);
 const setStep=i=>[...steps.children].forEach((li,n)=>{li.className=n<i?'done':n===i?'on':''});
 let mIdx=-1,found=[];
 issueSearch.oninput=()=>{
  stage.replaceChildren();setStep(0);const q=norm(issueSearch.value);mIdx=-1;
  if(q.length<2){matches.replaceChildren();if(q.length)matches.append($('p','اكتب حرفين على الأقل…','fx-muted sm'));return}
  const words=q.split(' ');
  found=app.heads().filter(h=>{const t=norm(h.name+' '+h.id+' '+h.phone);return words.every(w=>t.includes(w))});
  matches.replaceChildren(...found.slice(0,8).map((h,i)=>pick(h,i)));
  if(!found.length)matches.append($('p','لا توجد أسرة مطابقة.','fx-muted sm'));
  else if(found.length>8)matches.append($('p',`و${found.length-8} نتيجة أخرى، أكمل الكتابة لتضييق البحث.`,'fx-muted sm'));
 };
 issueSearch.onkeydown=e=>{
  const opts=[...matches.querySelectorAll('.fx-pick:not(:disabled)')];if(!opts.length)return;
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();mIdx=(mIdx+(e.key==='ArrowDown'?1:-1)+opts.length)%opts.length;opts.forEach((o,i)=>o.classList.toggle('is-active',i===mIdx));opts[mIdx].scrollIntoView({block:'nearest'})}
  if(e.key==='Enter'){e.preventDefault();(opts[mIdx]||opts[0]).click()}
 };
 function pick(h){
  const b=$('button',undefined,'fx-pick',{type:'button',role:'option'});
  const t=$('span',undefined,'fx-grow');t.append($('strong',h.name||'بدون اسم'),$('small',h.id?`هوية ${h.id} · ${h.count} أفراد${h.phone?' · '+h.phone:''}`:'لا يوجد رقم هوية في السجل'));
  b.append($('span',initial(h.name),'fx-av'),t);
  const active=S.codes?.find(c=>c.familyId===h.id&&c.status==='active');
  const pend=S.requests.find(r=>r.familyId===h.id&&(r.status==='new'||r.status==='reviewing'));
  if(pend)b.append($('span','طلب قيد المعالجة','fx-tag t-d'));else if(active)b.append($('span','رمز ساري','fx-tag t-u'));
  b.disabled=!h.id;
  b.onclick=()=>{matches.replaceChildren(b);b.classList.add('is-picked');confirmPanel(h,{active,pend})};
  return b;
 }
 function confirmPanel(h,{active,pend}){
  setStep(1);
  const card=$('div',undefined,'fx-card');
  card.append($('h4','إنشاء رمز تحديث لأسرة '+h.name));
  if(pend){const n=$('div',undefined,'fx-note warn');n.append(ic('alert'),$('span',`لدى هذه الأسرة طلب بانتظار القرار (#${ref(pend.id)}). لن تتمكن من إرسال طلب جديد قبل معالجته.`));const o=btn('فتح الطلب','link sm',()=>{setTab('requests');openDrawer(pend.id)});n.append(o);card.append(n)}
  if(active){const n=$('div',undefined,'fx-note');n.append(ic('info'),$('span',`يوجد رمز ساري حتى ${when(active.expiresAt)} وسيُلغى تلقائياً عند إصدار رمز جديد.`));card.append(n)}
  const seg=$('div',undefined,'fx-seg',{role:'radiogroup','aria-label':'مدة صلاحية الرمز'});let hours='24';
  EXPIRY.forEach(([v,l])=>{const b=$('button',l,'',{type:'button',role:'radio','aria-checked':String(v===hours)});b.onclick=()=>{hours=v;[...seg.children].forEach(x=>x.setAttribute('aria-checked',String(x===b)))};seg.append(b)});
  const err=$('p','','fx-err');
  const go=btn('إنشاء الرمز','primary',()=>createCode(h,hours,go,err),'key');
  const row=$('div',undefined,'fx-row');row.append(btn('تغيير الأسرة','ghost',()=>{stage.replaceChildren();issueSearch.value='';matches.replaceChildren();setStep(0);issueSearch.focus()}),go);
  card.append($('small','مدة الصلاحية','fx-lbl'),seg,$('p',`الرمز مرتبط بهوية ${h.id} فقط، ويُستخدم مرة واحدة.`,'fx-muted sm'),row,err);
  stage.replaceChildren(card);go.focus();
 }
 async function createCode(h,hours,go,err){
  busy(go,true);err.textContent='';
  try{
   const r=await authFetch('/admin/family-updates?action=issue-code',{method:'POST',body:JSON.stringify({familyId:h.id,expiryHours:Number(hours)})});
   setStep(2);
   const link=formUrl+'?id='+encodeURIComponent(r.familyId);
   const message=`إدارة مخيم أبو عريبان\nلتحديث بيانات أسرتكم افتحوا الرابط:\n${link}\nثم أدخلوا رقم هوية رب الأسرة ورمز التحديث: ${r.code}\nصالح حتى: ${when(r.expiresAt)}\nالرمز يُستخدم مرة واحدة، يرجى عدم مشاركته.`;
   const t=$('div',undefined,'fx-ticket');
   const digits=$('div',undefined,'fx-code',{'aria-label':'الرمز '+r.code});[...String(r.code)].forEach(d=>digits.append($('span',d)));
   const pre=$('pre',message,'fx-msg');
   const acts=$('div',undefined,'fx-row');
   const phone=String(h.phone||'').replace(/\D/g,'');
   const wa=phone.length>=9?'https://wa.me/'+(phone.startsWith('0')?'970'+phone.slice(1):phone)+'?text='+encodeURIComponent(message):'https://wa.me/?text='+encodeURIComponent(message);
   acts.append(btn('نسخ الرسالة','primary',()=>copy(message,'تم نسخ الرسالة'),'copy'),btn('نسخ الرمز','ghost',()=>copy(r.code,'تم نسخ الرمز'),'key'),btn('واتساب','wa',()=>window.open(wa,'_blank','noopener'),'wa'));
   const head=$('div',undefined,'fx-ticket-h');head.append(ic('check',22),$('span','تم إنشاء الرمز بنجاح'));
   t.append(head,$('strong',h.name),$('small','هوية '+r.familyId+' · صالح حتى '+when(r.expiresAt),'fx-muted'),digits,$('p','⚠ لن يظهر هذا الرمز مرة أخرى بعد مغادرة الصفحة.','fx-warnline'),acts,$('small','نص الرسالة','fx-lbl'),pre,btn('إصدار رمز لأسرة أخرى','link',()=>{stage.replaceChildren();matches.replaceChildren();issueSearch.value='';setStep(0);issueSearch.focus()},'plus'));
   stage.replaceChildren(t);matches.replaceChildren();issueSearch.value='';
   toast('تم إنشاء الرمز','ok');S.codes=null;S.audit=null;loadCodes(true);
  }catch(e){err.textContent=e.message;busy(go,false)}
 }

 /* ================= الرموز ================= */
 const codesPane=panes.codes;
 const cTools=$('div',undefined,'fx-tools');
 const cs=$('label',undefined,'fx-search');const cSearch=$('input','', '',{type:'search',placeholder:'بحث بالاسم أو الهوية','aria-label':'بحث في الرموز'});cs.append(ic('search'),cSearch);
 const cChips=$('div',undefined,'fx-chips');let cFilter='active';
 const cChipEls={};[['active','سارية'],['used','مستخدمة'],['expired','منتهية'],['revoked','ملغاة'],['all','الكل']].forEach(([k,l])=>{const c=$('button',undefined,'fx-chip',{type:'button','aria-pressed':'false'});c.append($('span',l),$('b','0'));c.onclick=()=>{cFilter=k;drawCodes()};cChipEls[k]=c;cChips.append(c)});
 cTools.append(cs);const codesList=$('div',undefined,'fx-list');
 codesPane.append(cTools,cChips,codesList);
 cSearch.oninput=()=>drawCodes();
 async function loadCodes(silent){
  if(!silent)codesList.replaceChildren(...skeleton(3));
  try{S.codes=(await authFetch('/admin/family-updates?action=codes')).codes||[];drawCodes();drawKpis()}
  catch(e){if(!silent)codesList.replaceChildren(errorBox(e.message,()=>loadCodes()))}
 }
 function drawCodes(){
  if(!S.codes)return;
  Object.entries(cChipEls).forEach(([k,c])=>{c.querySelector('b').textContent=k==='all'?S.codes.length:S.codes.filter(x=>x.status===k).length;c.setAttribute('aria-pressed',String(cFilter===k))});
  const n=S.codes.filter(x=>x.status==='active').length;tabBtns.codes.querySelector('em').textContent=n;tabBtns.codes.querySelector('em').hidden=!n;
  const q=norm(cSearch.value);
  const list=S.codes.filter(c=>(cFilter==='all'||c.status===cFilter)&&(!q||norm(nameOf(c.familyId)+' '+c.familyId).includes(q)));
  if(!list.length){const d=$('div',undefined,'fx-empty');d.append(ic('key',28),$('p','لا توجد رموز في هذا التصنيف.'));if(cFilter==='active')d.append(btn('إصدار رمز','primary sm',()=>setTab('issue'),'plus'));codesList.replaceChildren(d);return}
  codesList.replaceChildren(...list.map(c=>{
   const row=$('div',undefined,'fx-row-card');
   const nm=nameOf(c.familyId);
   row.append($('span',initial(nm||'#'),'fx-av'));
   const m=$('div',undefined,'fx-grow');
   const t=$('div',undefined,'fx-req-title');t.append($('strong',nm||'هوية '+c.familyId),$('span',CODE_STATUS[c.status]||c.status,'fx-badge c-'+c.status));
   const meta=$('div',undefined,'fx-req-meta');meta.append($('span','هوية '+c.familyId),$('span','صدر '+ago(c.createdAt)+(c.createdBy?' · '+c.createdBy:'')));
   if(c.status==='active'){const left=c.expiresAt-Date.now();meta.append($('span','ينتهي '+ago(c.expiresAt),left<3*36e5?'fx-late warn':''))}
   else if(c.status==='used')meta.append($('span','استُخدم '+ago(c.usedAt)));
   else if(c.status==='revoked')meta.append($('span','أُلغي '+ago(c.revokedAt)));
   else meta.append($('span','انتهى '+ago(c.expiresAt)));
   m.append(t,meta);row.append(m);
   if(c.status==='active'){
    const rv=btn('إلغاء','danger-soft sm',async()=>{
     if(!await confirmBox({title:'إلغاء الرمز؟',text:`لن تتمكن أسرة ${nm||c.familyId} من استخدام هذا الرمز بعد الآن.`,yes:'إلغاء الرمز',danger:true,no:'تراجع'}))return;
     busy(rv,true);
     try{await authFetch('/admin/family-updates?action=revoke-code',{method:'POST',body:JSON.stringify({familyId:c.familyId})});toast('تم إلغاء الرمز','ok');S.audit=null;loadCodes(true)}
     catch(e){toast(e.message,'error');busy(rv,false)}
    },'ban');row.append(rv);
   }else if(c.status!=='used'){
    const h=app.heads().find(x=>x.id===c.familyId);
    if(h)row.append(btn('رمز جديد','ghost sm',()=>{setTab('issue');issueSearch.value=c.familyId;issueSearch.dispatchEvent(new Event('input'));matches.querySelector('.fx-pick')?.click()},'key'));
   }
   return row;
  }));
 }

 /* ================= السجل ================= */
 const auditPane=panes.audit;
 const aTools=$('div',undefined,'fx-tools');const as=$('label',undefined,'fx-search');const aSearch=$('input','', '',{type:'search',placeholder:'بحث بالهوية أو المنفذ أو الإجراء','aria-label':'بحث في السجل'});as.append(ic('search'),aSearch);aTools.append(as);
 const auditList=$('div',undefined,'fx-audit');auditPane.append(aTools,auditList);
 aSearch.oninput=()=>drawAudit();
 async function loadAudit(){
  auditList.replaceChildren(...skeleton(4));
  try{S.audit=(await authFetch('/admin/family-updates?action=audit')).items||[];drawAudit()}
  catch(e){auditList.replaceChildren(errorBox(e.message,loadAudit))}
 }
 const ACT_ICON=a=>/اعتماد/.test(a)?['check','ok']:/رفض|إلغاء/.test(a)?['ban','bad']:/مراجعة/.test(a)?['eye','warn']:/رمز/.test(a)?['key','info']:['inbox','info'];
 function drawAudit(){
  if(!S.audit)return;
  const q=norm(aSearch.value);
  const list=S.audit.filter(x=>!q||norm(x.familyId+' '+x.actor+' '+x.action+' '+x.summary+' '+nameOf(x.familyId)).includes(q)).slice(0,300);
  if(!list.length){const d=$('div',undefined,'fx-empty');d.append(ic('clock',28),$('p','لا توجد عمليات مسجلة.'));auditList.replaceChildren(d);return}
  const out=[];let day='';
  list.forEach(x=>{
   const d=dayFmt.format(new Date(x.createdAt));if(d!==day){day=d;out.push($('h5',d,'fx-day'))}
   const row=$('div',undefined,'fx-ev');const [i,tone]=ACT_ICON(x.action);
   const dot=$('span',undefined,'fx-ev-ic '+tone);dot.append(ic(i,15));
   const body=$('div',undefined,'fx-grow');
   const nm=nameOf(x.familyId);
   body.append($('b',x.action+' · '+(nm||'هوية '+x.familyId)),$('small',[x.action==='إصدار رمز'?'':x.summary,'بواسطة '+x.actor].filter(Boolean).join(' · '),'fx-muted'));
   const tm=$('time',new Date(x.createdAt).toLocaleTimeString('ar-EG-u-nu-latn',{hour:'2-digit',minute:'2-digit'}),'fx-muted sm');
   row.append(dot,body,tm);out.push(row);
  });
  auditList.replaceChildren(...out);
 }

 /* ================= التشغيل ================= */
 async function reloadAll(){await Promise.all([loadRequests(S.requests.length>0),loadCodes(true)]);if(S.audit)loadAudit();if(S.openId)openDrawer(S.openId)}
 root.replaceChildren(wrap);
 setTab('requests');
 await Promise.all([loadRequests(),loadCodes(true)]);
 // تحديث تلقائي هادئ عند العودة للصفحة أو كل دقيقتين
 const alive=()=>root.isConnected&&wrap.isConnected&&root.closest('.view')?.classList.contains('active')!==false;
 const tick=()=>{if(!wrap.isConnected){clearInterval(timer);document.removeEventListener('visibilitychange',vis);drawer.remove();scrim.remove();return}
  if(document.visibilityState==='visible'&&alive()&&!S.openId&&Date.now()-S.loadedAt>110000)loadRequests(true);else if(S.loadedAt)stamp.textContent='آخر تحديث '+ago(S.loadedAt)};
 const vis=()=>{if(document.visibilityState==='visible')tick()};
 const timer=setInterval(tick,30000);document.addEventListener('visibilitychange',vis);
}
