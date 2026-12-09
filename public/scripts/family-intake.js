/* مساحة عمل طلبات تسجيل الأسر الجديدة — لوحة الإدارة */
import {$,ic,btn,busy,empty,norm,initial,when,ago,ageHours,plural,toast,modal,confirmBox,copy,progress} from './fx-ui.js?v=1';

const base='/admin/family-intake';
const LABELS={pending:'بانتظار المراجعة',applying:'جارٍ الاعتماد',conflict:'تعارض هوية',approved:'مقبول',accepted:'مقبول',applied:'مقبول',rejected:'مرفوض'};
const FAMILY_FIELDS={phone:'الهاتف',alternatePhone:'الهاتف البديل',address:'العنوان',governorate:'المحافظة الأصلية',originalHousing:'حالة المسكن الأصلي',currentHousing:'السكن الحالي',completeness:'اكتمال البيانات',familyNotes:'ملاحظات الأسرة'};
const BASIC={identity:'رقم الهوية',relation:'صلة القرابة',gender:'الجنس',social:'الحالة الاجتماعية',birthDate:'تاريخ الميلاد',age:'العمر'};
const HEALTH={chronic:'مرض مزمن',health:'نوع المرض',injured:'إصابة',injuryCause:'سبب الإصابة',injuryDetails:'تفاصيل الإصابة',disabled:'إعاقة',disabilityType:'نوع الإعاقة',orphan:'يتيم أو منفصل عن ذويه',pregnant:'حامل',nursing:'مرضعة'};
const FLAGS={chronic:'مرض مزمن',injured:'إصابة',disabled:'إعاقة',orphan:'يتيم',pregnant:'حامل',nursing:'مرضعة'};
const terminal=s=>['approved','accepted','applied','rejected'].includes(s);
const tone=s=>s==='rejected'?'rejected':terminal(s)?'approved':s==='conflict'?'conflict':'pending';
const TONE_BADGE={pending:'b-new',conflict:'b-reviewing',approved:'b-approved',rejected:'b-rejected'};
const yes=v=>v===true||v==='نعم'||v==='yes'||v==='true';
const show=v=>typeof v==='boolean'?(v?'نعم':'لا'):String(v);
const refOf=id=>String(id||'').replaceAll('-','').slice(0,12).toUpperCase().match(/.{1,4}/g)?.join('-')||'';
const createdOf=r=>Number(r.created_at||r.createdAt||r.submitted_at||r.submittedAt||0)||0;
const refText=r=>r?.reference?String(r.reference):refOf(r?.id);
const nameOf=r=>r.head_name||r.headName||'طلب رقم '+refText(r);
const decidedOf=r=>Number(r.decided_at||r.decidedAt||0)||0;
const countOf=r=>Number(r.member_count??r.memberCount??0)||0;
const digits=s=>String(s??'').replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\D/g,'');
function ageOf(p){
 if(!empty(p.age))return Number(p.age);
 const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(p.birthDate||''));if(!m)return null;
 const b=new Date(+m[1],+m[2]-1,+m[3]),n=new Date();let y=n.getFullYear()-b.getFullYear();if(n<new Date(n.getFullYear(),b.getMonth(),b.getDate()))y--;return y>=0?y:null;
}
const idOk=id=>{if(!/^\d{9}$/.test(id))return false;let s=0;for(let i=0;i<9;i++){let v=+id[i]*(i%2?2:1);if(v>9)v-=9;s+=v}return s%10===0};

export async function render(root,api,active,reload,afterApprove,pre={}){
 const S={requests:[],filter:'pending',query:'',sort:'oldest',openId:null};
 // آخر نسخة محفوظة تُرسم فوراً، والنسخة الحديثة تصل في الخلفية دون شاشة انتظار.
 const fresh=pre.fresh||api(base+'?status=all');
 let first=pre.cached;
 if(!first){first=await fresh;if(!active())return}
 else fresh.then(res=>{
  if(!wrap.isConnected||!active())return;
  const next=res.requests||[];if(JSON.stringify(next)===JSON.stringify(S.requests))return;
  S.requests=next;draw();
 }).catch(()=>{});
 document.querySelectorAll('.fx-drawer.fi,.fx-scrim.fi').forEach(n=>n.remove());
 S.requests=first.requests||[];
 const wrap=$('div',undefined,'fx');

 /* ---- المؤشرات ---- */
 const kpis=$('div',undefined,'fx-kpis');
 const sla=$('div',undefined,'fx-sla');
 /* ---- الأدوات ---- */
 const tools=$('div',undefined,'fx-tools');
 const sb=$('label',undefined,'fx-search');const search=$('input','','',{type:'search',placeholder:'ابحث بالاسم أو رقم الهوية أو رقم الطلب أو الجوال','aria-label':'بحث في طلبات التسجيل'});sb.append(ic('search'),search);
 const sort=$('select','','fx-select',{'aria-label':'ترتيب'});[['oldest','الأقدم أولاً'],['newest','الأحدث أولاً'],['size','الأكبر عدداً']].forEach(([v,l])=>{const o=$('option',l);o.value=v;sort.append(o)});
 sort.onchange=()=>{S.sort=sort.value;draw()};
 tools.append(sb,sort);
 const chips=$('div',undefined,'fx-chips',{role:'group','aria-label':'تصفية حسب الحالة'});
 const FILTERS=[['pending','بانتظار القرار'],['conflict','تعارض هوية'],['approved','مقبول'],['rejected','مرفوض'],['all','الكل']];
 const chipEls={};FILTERS.forEach(([k,l])=>{const c=$('button',undefined,'fx-chip',{type:'button','aria-pressed':'false'});c.append($('span',l),$('b','0'));c.onclick=()=>{S.filter=k;draw()};chipEls[k]=c;chips.append(c)});
 const list=$('div',undefined,'fx-list',{'aria-live':'polite'});
 wrap.append(kpis,sla,tools,chips,list);
 let st;search.oninput=()=>{clearTimeout(st);st=setTimeout(()=>{S.query=norm(search.value);draw()},120)};

 const inFilter=(r,f)=>f==='all'||(f==='pending'?!terminal(r.status):tone(r.status)===f);
 function drawKpis(){
  const c=f=>S.requests.filter(r=>inFilter(r,f)).length;
  const pend=S.requests.filter(r=>!terminal(r.status));
  const people=pend.reduce((n,r)=>n+countOf(r),0);
  const items=[['pending',c('pending'),'بانتظار القرار','inbox','k-new'],['conflict',c('conflict'),'تعارض هوية','alert','k-reviewing'],['approved',c('approved'),'مقبولة','check','k-approved'],['rejected',c('rejected'),'مرفوضة','ban','k-rejected'],['pending',people,'فرداً في الانتظار','users','k-codes']];
  kpis.replaceChildren(...items.map(([f,n,l,i,k])=>{
   const b=$('button',undefined,'fx-kpi '+k,{type:'button','aria-label':l+': '+n});const iw=$('span',undefined,'fx-kpi-ic');iw.append(ic(i,20));
   const t=$('span');t.append($('b',String(n)),$('small',l));b.append(iw,t);b.onclick=()=>{S.filter=f;draw()};return b;
  }));
  const dated=pend.filter(r=>createdOf(r));
  if(!pend.length){sla.className='fx-sla ok';sla.replaceChildren(ic('check'),$('span','لا توجد طلبات تسجيل بانتظار القرار.'))}
  else if(dated.length){
   const old=dated.reduce((a,b)=>createdOf(a)<createdOf(b)?a:b),h=ageHours(createdOf(old));
   sla.className='fx-sla '+(h>72?'bad':h>24?'warn':'ok');
   sla.replaceChildren(ic('clock'),$('span',`${plural(pend.length,'طلب واحد','طلبان','طلبات','طلباً')} بانتظار القرار · أقدمها أُرسل ${ago(createdOf(old))}`),btn('افتح الأقدم','link sm',()=>openDrawer(old.id)));
  }else{sla.className='fx-sla warn';sla.replaceChildren(ic('clock'),$('span',`${plural(pend.length,'طلب واحد','طلبان','طلبات','طلباً')} بانتظار القرار`))}
 }
 function filtered(){
  let l=S.requests.filter(r=>inFilter(r,S.filter));
  if(S.query)l=l.filter(r=>norm([nameOf(r),refText(r),refOf(r.id),r.id,r.head_identity,r.phone].filter(Boolean).join(' ')).includes(S.query));
  l.sort(S.sort==='newest'?(a,b)=>createdOf(b)-createdOf(a):S.sort==='size'?(a,b)=>countOf(b)-countOf(a):(a,b)=>createdOf(a)-createdOf(b));
  return l;
 }
 function draw(){
  drawKpis();
  FILTERS.forEach(([k])=>{chipEls[k].querySelector('b').textContent=S.requests.filter(r=>inFilter(r,k)).length;chipEls[k].setAttribute('aria-pressed',String(S.filter===k))});
  const l=filtered();
  if(!l.length){
   const d=$('div',undefined,'fx-empty');d.append(ic(S.query?'search':'inbox',30),$('p',S.query?'لا توجد نتائج مطابقة.':S.filter==='pending'?'لا توجد طلبات تسجيل بانتظار القرار.':'لا توجد طلبات في هذا التصنيف.'));
   if(S.filter!=='all'||S.query)d.append(btn('عرض كل الطلبات','ghost sm',()=>{S.filter='all';S.query='';search.value='';draw()}));
   list.replaceChildren(d);return;
  }
  list.replaceChildren(...l.map(card));
 }
 function card(r){
  const t=tone(r.status),c=createdOf(r),h=c?ageHours(c):0,pend=!terminal(r.status);
  const el=$('button',undefined,'fx-req s-'+(t==='pending'?'new':t==='conflict'?'reviewing':t)+(S.openId===r.id?' is-open':''),{type:'button','data-id':r.id});
  const main=$('span',undefined,'fx-req-main');
  const title=$('span',undefined,'fx-req-title');title.append($('strong',nameOf(r)),$('span',LABELS[r.status]||r.status,'fx-badge '+TONE_BADGE[t]));
  const meta=$('span',undefined,'fx-req-meta');meta.append($('span','#'+refText(r),'fx-mono'));
  if(r.head_identity)meta.append($('span','هوية '+r.head_identity,'fx-mono'));
  const dc=decidedOf(r);
  if(!pend&&dc){const tm=$('span',(t==='rejected'?'رُفض ':'اعتُمد ')+ago(dc));tm.title=when(dc);meta.append(tm)}
  else if(c){const tm=$('span',ago(c),pend&&h>72?'fx-late bad':pend&&h>24?'fx-late warn':'');tm.title=when(c);meta.append(tm)}
  const tags=$('span',undefined,'fx-req-tags');tags.append($('span',plural(countOf(r)||0,'فرد واحد','فردان','أفراد','فرداً'),'fx-tag t-u'));
  if(r.status==='conflict')tags.append($('span','هوية مسجلة مسبقاً','fx-tag t-d'));
  if(r.classification)tags.append($('span',r.classification,'fx-tag'));
  if(r.governorate)tags.append($('span',String(r.governorate).replace(/^محافظة\s+/,''),'fx-tag'));
  main.append(title,meta,tags);
  const go=ic('chevL',18);go.classList.add('fx-go');
  el.append($('span',initial(nameOf(r)),'fx-av'),main,go);
  el.onclick=()=>openDrawer(r.id);
  return el;
 }

 /* ---- لوحة التفاصيل ---- */
 const scrim=$('div',undefined,'fx-scrim fi'),drawer=$('aside',undefined,'fx-drawer fi',{role:'dialog','aria-modal':'true','aria-label':'تفاصيل طلب التسجيل'});
 const dHead=$('div',undefined,'fx-d-head'),dBody=$('div',undefined,'fx-d-body'),dFoot=$('div',undefined,'fx-d-foot');
 drawer.append(dHead,dBody,dFoot);drawer.hidden=scrim.hidden=true;document.body.append(scrim,drawer);
 let lastFocus=null,tok=0;
 const close=()=>{drawer.classList.remove('show');scrim.classList.remove('show');S.openId=null;setTimeout(()=>{if(!S.openId)drawer.hidden=scrim.hidden=true},250);document.removeEventListener('keydown',keys);lastFocus?.focus?.();list.querySelectorAll('.is-open').forEach(n=>n.classList.remove('is-open'))};
 scrim.onclick=close;
 function keys(e){if(document.querySelector('.fx-overlay'))return;if(e.key==='Escape')close();if(e.target.matches('input,textarea,select'))return;if(e.key==='j')step(1);if(e.key==='k')step(-1)}
 function step(d){const l=filtered(),i=l.findIndex(x=>x.id===S.openId);if(l[i+d])openDrawer(l[i+d].id)}
 async function openDrawer(id){
  if(!drawer.classList.contains('show'))lastFocus=document.activeElement;
  S.openId=id;const my=++tok;
  list.querySelectorAll('.fx-req').forEach(n=>n.classList.toggle('is-open',n.dataset.id===id));
  drawer.hidden=scrim.hidden=false;requestAnimationFrame(()=>{drawer.classList.add('show');scrim.classList.add('show')});
  document.removeEventListener('keydown',keys);document.addEventListener('keydown',keys);
  const r=S.requests.find(x=>x.id===id)||{id,status:'pending'};
  drawHead(r);dBody.replaceChildren(...Array.from({length:3},()=>$('div',undefined,'fx-skel')));dFoot.replaceChildren();
  try{
   const res=await api(base+'?id='+encodeURIComponent(id));
   if(my!==tok)return;
   const status=res.status||r.status;
   const info={...r,status,classification:res.classification||r.classification,decided_at:res.decidedAt||r.decided_at,reference:res.reference||r.reference};
   if(res.summary&&!info.head_name)info.head_name=res.summary.name;
   if(!res.data){drawHead(info);dBody.replaceChildren(summaryCard(info,res.summary,status));drawFoot(info,null,status);return}
   drawHead(info,res.data);drawBody(res.data,status,res.source);drawFoot(info,res.data,status);
   dHead.querySelector('.fx-close')?.focus();
  }catch(e){if(my===tok){const d=empt('alert',e.message);d.classList.add('err');d.append(btn('إعادة المحاولة','primary sm',()=>openDrawer(id),'refresh'));dBody.replaceChildren(d)}}
 }
 const empt=(i,t)=>{const d=$('div',undefined,'fx-empty');d.append(ic(i,28),$('p',t));return d};
 function summaryCard(r,sm,status){
  const s=section('ملخص الطلب','info');
  const g=kv({name:sm?.name||r.head_name,identity:sm?.identity||r.head_identity,phone:sm?.phone||r.phone,governorate:sm?.governorate||r.governorate,count:countOf(r)?plural(countOf(r),'فرد واحد','فردان','أفراد','فرداً'):''},{name:'رب الأسرة',identity:'رقم الهوية',phone:'الجوال',governorate:'المحافظة الأصلية',count:'عدد الأفراد'});
  if(g)s.append(g);
  const n=$('div',undefined,'fx-note '+(tone(status)==='rejected'?'warn':'info'));
  n.append(ic('info'),$('span',tone(status)==='rejected'?'رُفض هذا الطلب، وحُذفت تفاصيل الأفراد من الخادم حفاظاً على الخصوصية. يمكن للأسرة تقديم طلب جديد.':'تفاصيل الأفراد غير متاحة لهذا الطلب.'));
  const w=$('div');w.append(n,s);return w;
 }
 function showInSystem(r,data){
  const id=String(data?.people?.[0]?.identity||r.head_identity||'').trim();
  close();
  if(typeof window.showView==='function')window.showView('families');
  setTimeout(()=>{const q=document.getElementById('fq');if(q){q.value=id||nameOf(r);q.dispatchEvent(new Event('input',{bubbles:true}));q.scrollIntoView({block:'center'})}},120);
 }
 function drawHead(r,data){
  const l=filtered(),i=l.findIndex(x=>x.id===S.openId);
  const nav=$('div',undefined,'fx-d-nav');
  const p=btn('','icon',()=>step(-1),'chevR');p.disabled=i<=0;p.setAttribute('aria-label','الطلب السابق');
  const n=btn('','icon',()=>step(1),'chevL');n.disabled=i<0||i>=l.length-1;n.setAttribute('aria-label','الطلب التالي');
  const x=btn('','icon fx-close',close,'x');x.setAttribute('aria-label','إغلاق');
  nav.append(x,$('span',undefined,'fx-grow'),$('span',i>=0?`${i+1} من ${l.length}`:'','fx-muted sm'),p,n);
  const name=data?.people?.[0]?.name||nameOf(r);
  const id=$('div',undefined,'fx-d-id');id.append($('span',initial(name),'fx-av lg'));
  const t=$('div',undefined,'fx-grow');const h=$('h3');h.append($('span',name),$('span',LABELS[r.status]||r.status,'fx-badge '+TONE_BADGE[tone(r.status)]));
  const meta=$('div',undefined,'fx-d-meta');
  const rc=$('button',undefined,'fx-refchip',{type:'button',title:'نسخ رقم المرجع'});rc.append($('span','#'+refText(r),'fx-mono'),ic('copy',14));rc.onclick=()=>copy(refText(r),'تم نسخ رقم الطلب');
  meta.append(rc);if(createdOf(r))meta.append($('span','أُرسل '+ago(createdOf(r))));
  if(terminal(r.status)&&decidedOf(r))meta.append($('span',(tone(r.status)==='rejected'?'رُفض ':'اعتُمد ')+ago(decidedOf(r))));
  if(r.classification)meta.append($('span',r.classification));
  t.append(h,meta);id.append(t);dHead.replaceChildren(nav,id);
 }
 function kv(obj,fields){
  const g=$('div',undefined,'fx-kv');
  for(const [k,l] of Object.entries(fields)){if(empty(obj?.[k]))continue;const d=$('div');d.append($('small',l),$('b',show(obj[k])));g.append(d)}
  return g.childElementCount?g:null;
 }
 function section(title,icon,cls,count){
  const s=$('section',undefined,'fx-sec '+(cls||''));const h=$('header');const iw=$('span',undefined,'fx-sec-ic');iw.append(ic(icon,16));h.append(iw,$('h4',title));
  if(count!=null)h.append($('span',String(count),'fx-count'));s.append(h);return s;
 }
 function drawBody(data,status,source){
  const people=data.people||[],fam=data.family||{};
  const nodes=[];
  if(source==='mood'){const n=$('div',undefined,'fx-note ok');n.append(ic('check'),$('span','الأسرة مسجلة في المنظومة. البيانات المعروضة مأخوذة من سجلات المنظومة الحالية.'));nodes.push(n)}
  // ملخص الأسرة
  const ages=people.map(ageOf).filter(a=>a!=null);
  const males=people.filter(p=>p.gender==='ذكر').length,females=people.filter(p=>p.gender==='أنثى').length;
  const kids=ages.filter(a=>a<18).length,flagged=people.filter(p=>Object.keys(FLAGS).some(k=>yes(p[k]))).length;
  const sum=$('div',undefined,'fx-sum');
  [['t-u',people.length,'أفراد'],['',males+' / '+females,'ذكور / إناث'],['t-a',kids,'أطفال دون 18'],['t-d',flagged,'حالات صحية']].forEach(([c,n,l])=>{const d=$('div',undefined,'fx-sum-i '+c);d.append($('b',String(n)),$('small',l));sum.append(d)});
  nodes.push(sum);
  // تنبيهات جودة البيانات
  const warns=[];
  if(status==='conflict')warns.push(['bad','alert','يوجد تعارض في الهوية: أحد أفراد الطلب مسجل مسبقاً في المنظومة. لا يمكن اعتماد الطلب قبل حل التعارض؛ راجع السجلات القائمة أو ارفض الطلب.']);
  const ids=people.map(p=>digits(p.identity)).filter(Boolean),dup=ids.filter((v,i)=>ids.indexOf(v)!==i);
  if(dup.length)warns.push(['bad','id',`رقم هوية مكرر داخل الطلب: ${[...new Set(dup)].join('، ')}`]);
  const bad=people.filter(p=>p.identity&&!idOk(digits(p.identity)));
  if(bad.length)warns.push(['warn','id',`يُرجى التحقق من صحة رقم الهوية لـ: ${bad.map(p=>p.name||digits(p.identity)).join('، ')}`]);
  const noId=people.filter(p=>empty(p.identity));if(noId.length)warns.push(['warn','id',`${plural(noId.length,'فرد واحد','فردان','أفراد','فرداً')} دون رقم هوية.`]);
  const heads=people.filter(p=>p.relation==='رب الأسرة');if(heads.length>1)warns.push(['warn','users','الطلب يحتوي أكثر من «رب أسرة».']);
  if(empty(fam.phone))warns.push(['warn','phone','لا يوجد رقم هاتف للتواصل مع الأسرة.']);
  warns.forEach(([t,i,m])=>{const n=$('div',undefined,'fx-note '+t);n.append(ic(i),$('span',m));nodes.push(n)});
  // بيانات الأسرة
  const fs=section('بيانات الأسرة','home');const fk=kv(fam,FAMILY_FIELDS);if(fk)fs.append(fk);else fs.append($('p','لا توجد بيانات عامة.','fx-muted sm fx-pad'));
  if(fam.phone){const r=$('div',undefined,'fx-row fx-pad');r.append(btn('نسخ الهاتف','ghost sm',()=>copy(String(fam.phone),'تم نسخ الرقم'),'copy'),btn('اتصال','ghost sm',()=>{location.href='tel:'+digits(fam.phone)},'phone'));fs.append(r)}
  nodes.push(fs);
  // الأفراد
  people.forEach((p,i)=>{
   const flags=Object.entries(FLAGS).filter(([k])=>yes(p[k])).map(([,l])=>l);
   const s=section((i===0?'رب الأسرة: ':'')+(p.name||'فرد '+(i+1)),i===0?'user':'users',i===0?'':'');
   const sub=$('div',undefined,'fx-sec-sub');[p.relation,p.gender,ageOf(p)!=null&&ageOf(p)+' سنة'].filter(Boolean).forEach(v=>sub.append($('span',String(v))));
   flags.forEach(f=>{const t=$('span',undefined,'fx-mini h');t.append(ic('heart',12),f);sub.append(t)});
   s.querySelector('header').after(sub);
   const b=kv(p,BASIC);if(b)s.append(b);
   const hl=Object.fromEntries(Object.entries(HEALTH).filter(([k])=>!empty(p[k])&&!(p[k]===false||p[k]==='لا')));
   const hk=kv(p,hl);if(hk){hk.classList.add('is-health');s.append(hk)}
   if(!empty(p.personNotes)){const n=$('p','ملاحظات: '+p.personNotes,'fx-muted sm fx-pad');s.append(n)}
   nodes.push(s);
  });
  dBody.replaceChildren(...nodes);dBody.scrollTop=0;
 }
 function drawFoot(r,data,status){
  dFoot.replaceChildren();
  const path=base+'?id='+encodeURIComponent(r.id);
  if(terminal(status)){
   if(tone(status)==='approved'){
    dFoot.append(btn('عرض الأسرة في المنظومة','ok',()=>showInSystem(r,data),'users'));
    if(data?.people?.length)dFoot.append(btn('تحديث الأسرة على هذا الجهاز','ghost',async e=>{const b=e.currentTarget;busy(b,true);try{await afterApprove(data,r.id);toast('تم تحديث الأسرة والإحصائيات','ok')}catch(err){toast(err.message,'error')}finally{busy(b,false)}},'sync'));
   }
   else dFoot.append($('span','تمت معالجة هذا الطلب بالرفض.','fx-muted sm'));
   return;
  }
  if(status==='applying'){dFoot.append($('span','جارٍ اعتماد الطلب على الخادم… حدّث القائمة بعد قليل.','fx-muted sm fx-grow'),btn('تحديث','ghost sm',()=>refresh(r.id),'refresh'));return}
  const rej=btn('رفض','danger-soft',async()=>{
   if(!await confirmBox({title:'رفض طلب التسجيل؟',text:`سيُغلق طلب «${nameOf(r)}» دون تسجيل الأسرة.`,yes:'رفض الطلب',danger:true,icon:'ban'}))return;
   busy(rej,true);try{await api(path,{method:'POST',body:JSON.stringify({decision:'reject',classification:''})});toast('تم رفض الطلب','ok');await refresh(r.id)}catch(e){toast(e.message,'error');busy(rej,false)}
  },'ban');
  if(status==='conflict'){dFoot.append($('span','لا يمكن الاعتماد بسبب تعارض الهوية.','fx-muted sm fx-grow'),rej);return}
  // التصنيف + الاعتماد
  let cls='';
  const box=$('div',undefined,'fx-classify');
  const seg=$('div',undefined,'fx-seg two',{role:'radiogroup','aria-label':'تصنيف الأسرة'});
  ['داخل المخيم','خارج المخيم'].forEach(v=>{const b=$('button',v,'',{type:'button',role:'radio','aria-checked':'false'});b.onclick=()=>{cls=v;[...seg.children].forEach(x=>x.setAttribute('aria-checked',String(x===b)));ok.disabled=false;hint.hidden=true};seg.append(b)});
  const hint=$('small','اختر تصنيف الأسرة لتفعيل الاعتماد','fx-muted sm');
  box.append($('small','تصنيف الأسرة','fx-lbl'),seg,hint);
  const ok=btn('اعتماد وتسجيل الأسرة','ok',async()=>{
   if(!cls)return;
   if(!await confirmBox({title:'اعتماد وتسجيل الأسرة؟',text:`ستُسجَّل أسرة «${nameOf(r)}» (${plural(data.people?.length||0,'فرد واحد','فردان','أفراد','فرداً')}) بتصنيف «${cls}» في MOOD.`,yes:'اعتماد وتسجيل',icon:'check'}))return;
   const pr=progress('جارٍ اعتماد طلب التسجيل',['اعتماد الطلب في الخادم','تسجيل الأسرة وظهورها في المنظومة','تحديث قائمة الطلبات']);
   let stage=0;pr.step(0);
   try{
    await api(path,{method:'POST',body:JSON.stringify({decision:'approve',classification:cls})});
    stage=1;pr.step(1);await afterApprove(data,r.id);
    stage=2;pr.step(2);await refresh(r.id);
    pr.finish('تم تسجيل الأسرة وتحديث الإحصائيات بنجاح. افتح «عرض الأسرة في المنظومة» للتأكد.');
   }catch(e){
    pr.finish(stage?`تم إرسال الاعتماد، لكن لم يتأكد ظهور السجلات: ${e.message} افتح الطلب واضغط «تحديث الأسرة في المنظومة».`:e.message,{failedAt:stage});
    refresh(r.id).catch(()=>{});
   }
  },'check');ok.disabled=true;
  dFoot.append(box,rej,ok);
 }
 async function refresh(keepId){
  const res=await api(base+'?status=all');
  if(!wrap.isConnected)return;
  S.requests=res.requests||[];draw();
  if(keepId&&S.openId===keepId)openDrawer(keepId);
 }

 draw();
 root.replaceChildren(wrap);
 // تنظيف اللوحة عند مغادرة الصفحة أو إعادة الرسم
 const watch=setInterval(()=>{if(!wrap.isConnected){clearInterval(watch);document.removeEventListener('keydown',keys);drawer.remove();scrim.remove()}},400);
}
