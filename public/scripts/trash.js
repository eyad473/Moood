/* سلة المهملات — السجلات المحذوفة من المنظومة وما زالت محفوظة في قاعدة البيانات */
import {$,ic,btn,busy,norm,initial,when,ago,plural,toast,modal,confirmBox} from './fx-ui.js?v=1';

const base='/sync/admin/trash';
const members=n=>plural(n,'فرد واحد','فردان','أفراد','فرداً');
const records=n=>plural(n,'سجل واحد','سجلان','سجلات','سجلاً');

export async function render(root,api,active,{afterRestore,afterPurge,cached,fresh,save}={}){
 const S={families:[],distributions:[],filter:'families',query:'',selected:new Set(),open:new Set()};
 // آخر نسخة محفوظة تُرسم فوراً، والنسخة الحديثة تصل في الخلفية دون شاشة انتظار.
 const live=fresh||api(base,{method:'GET'});
 let res=cached;
 if(!res){res=await live;if(!active())return}
 else live.then(r=>{
  if(!wrap.isConnected||!active())return;
  const f=r.families||[],d=r.distributions||[];
  if(JSON.stringify([f,d])===JSON.stringify([S.families,S.distributions]))return;
  S.families=f;S.distributions=d;draw();
 }).catch(()=>{});
 S.families=res.families||[];S.distributions=res.distributions||[];

 const wrap=$('div',undefined,'fx tr');
 const note=$('div',undefined,'fx-note info');
 note.append(ic('info'),$('span','الحذف من المنظومة يُخفي السجل فقط ويبقى محفوظاً في قاعدة البيانات D1. من هنا تسترجعه كما كان، أو تحذفه نهائياً فيُمسح من D1 مع كل نسخه السابقة ويصبح رقم الهوية متاحاً للتسجيل من جديد.'));
 const kpis=$('div',undefined,'fx-kpis');
 const tools=$('div',undefined,'fx-tools');
 const sb=$('label',undefined,'fx-search');
 const search=$('input','','',{type:'search',placeholder:'ابحث بالاسم أو الهوية أو الجوال','aria-label':'بحث في سلة المهملات'});
 sb.append(ic('search'),search);tools.append(sb);
 const chips=$('div',undefined,'fx-chips',{role:'group','aria-label':'نوع السجلات'});
 const FILTERS=[['families','الأسر والأفراد'],['distributions','التوزيعات']];
 const chipEls={};
 FILTERS.forEach(([k,l])=>{const c=$('button',undefined,'fx-chip',{type:'button','aria-pressed':'false'});c.append($('span',l),$('b','0'));c.onclick=()=>{S.filter=k;S.selected.clear();draw()};chipEls[k]=c;chips.append(c)});
 const bar=$('div',undefined,'tr-bar');
 const list=$('div',undefined,'fx-list',{'aria-live':'polite'});
 wrap.append(note,kpis,tools,chips,bar,list);
 if(res.truncated){const n=$('div',undefined,'fx-note');n.append(ic('alert'),$('span','تعرض السلة أحدث 5000 سجل محذوف. احذف نهائياً ما لا تحتاجه ليظهر الباقي.'));wrap.insertBefore(n,kpis)}
 root.replaceChildren(wrap);
 let st;search.oninput=()=>{clearTimeout(st);st=setTimeout(()=>{S.query=norm(search.value);draw()},120)};

 const familyIds=f=>f.members.map(m=>m.id);
 const familyTitle=f=>f.head||f.members.find(m=>m.relation==='رب الأسرة')?.name||f.members[0]?.name||'سجل بدون اسم';
 const items=()=>S.filter==='families'?S.families:S.distributions;
 const keyOf=x=>S.filter==='families'?x.key:x.id;
 const idsOf=x=>S.filter==='families'?familyIds(x):[x.id];
 function visible(){
  const l=items();if(!S.query)return l;
  return l.filter(x=>norm(S.filter==='families'
   ?[familyTitle(x),x.familyId,x.phone,...x.members.flatMap(m=>[m.name,m.identity])].join(' ')
   :[x.name,x.family,x.familyId,x.type,x.reference,x.date].join(' ')).includes(S.query));
 }
 function drawKpis(){
  const people=S.families.reduce((n,f)=>n+f.members.length,0);
  const whole=S.families.filter(f=>!f.familyActive).length;
  const data=[['families',whole,'أسر محذوفة','home'],['families',people,'أفراد محذوفون','users'],['distributions',S.distributions.length,'توزيعات محذوفة','inbox']];
  kpis.replaceChildren(...data.map(([f,n,l,i])=>{
   const b=$('button',undefined,'fx-kpi k-rejected',{type:'button','aria-label':l+': '+n});
   const iw=$('span',undefined,'fx-kpi-ic');iw.append(ic(i,20));const t=$('span');t.append($('b',String(n)),$('small',l));
   b.append(iw,t);b.onclick=()=>{S.filter=f;S.selected.clear();draw()};return b;
  }));
 }
 function drawBar(){
  const l=visible(),n=S.selected.size;
  if(!l.length){bar.replaceChildren();return}
  const all=$('label',undefined,'tr-all');const cb=$('input','','',{type:'checkbox','aria-label':'تحديد الكل'});
  cb.checked=n>0&&l.every(x=>S.selected.has(keyOf(x)));cb.indeterminate=n>0&&!cb.checked;
  cb.onchange=()=>{if(cb.checked)l.forEach(x=>S.selected.add(keyOf(x)));else S.selected.clear();draw()};
  all.append(cb,$('span',n?'المحدد: '+n:'تحديد الكل'));
  const acts=$('div',undefined,'tr-acts');
  if(n){
   const chosen=l.filter(x=>S.selected.has(keyOf(x)));
   acts.append(btn('استرجاع','ghost sm',e=>restore(chosen,e.currentTarget),'refresh'),btn('حذف نهائي','danger sm',e=>purge(chosen,e.currentTarget),'trash'));
  }else acts.append(btn('إفراغ السلة','danger-soft sm',e=>purgeAll(e.currentTarget),'trash'));
  bar.replaceChildren(all,acts);
 }
 function draw(){
  drawKpis();
  chipEls.families.querySelector('b').textContent=S.families.length;chipEls.distributions.querySelector('b').textContent=S.distributions.length;
  FILTERS.forEach(([k])=>chipEls[k].setAttribute('aria-pressed',String(S.filter===k)));
  const keys=new Set(items().map(keyOf));for(const k of [...S.selected])if(!keys.has(k))S.selected.delete(k);
  drawBar();
  const l=visible();
  if(!l.length){
   const d=$('div',undefined,'fx-empty');
   d.append(ic(S.query?'search':'trash',30),$('p',S.query?'لا توجد نتائج مطابقة.':S.filter==='families'?'لا توجد أسر أو أفراد محذوفون في قاعدة البيانات.':'لا توجد توزيعات محذوفة في قاعدة البيانات.'));
   list.replaceChildren(d);return;
  }
  list.replaceChildren(...l.map(x=>S.filter==='families'?familyCard(x):distCard(x)));
 }
 function check(x){
  const c=$('input','','tr-check',{type:'checkbox','aria-label':'تحديد'});c.checked=S.selected.has(keyOf(x));
  c.onclick=e=>e.stopPropagation();c.onchange=()=>{c.checked?S.selected.add(keyOf(x)):S.selected.delete(keyOf(x));drawBar();c.closest('.tr-item')?.classList.toggle('is-sel',c.checked)};
  return c;
 }
 function actions(x){
  const a=$('div',undefined,'tr-item-acts');
  a.append(btn('استرجاع','ghost sm',e=>restore([x],e.currentTarget),'refresh'),btn('حذف نهائي','danger sm',e=>purge([x],e.currentTarget),'trash'));
  return a;
 }
 function familyCard(f){
  const el=$('article',undefined,'tr-item'+(S.selected.has(f.key)?' is-sel':''));
  const head=$('div',undefined,'tr-item-head');
  const main=$('div',undefined,'fx-req-main');
  const title=$('span',undefined,'fx-req-title');
  title.append($('strong',f.familyActive?'أفراد محذوفون من أسرة '+familyTitle(f):familyTitle(f)),$('span',f.familyActive?'أفراد فقط':'أسرة كاملة','fx-badge '+(f.familyActive?'b-reviewing':'b-rejected')));
  const meta=$('span',undefined,'fx-req-meta');
  if(f.familyId)meta.append($('span','هوية الأسرة '+f.familyId,'fx-mono'));
  if(f.phone)meta.append($('span',f.phone,'fx-mono'));
  if(f.deletedAt){const t=$('span','حُذفت '+ago(f.deletedAt));t.title=when(f.deletedAt);meta.append(t)}
  const tags=$('span',undefined,'fx-req-tags');tags.append($('span',members(f.members.length),'fx-tag t-u'));
  if(f.governorate)tags.append($('span',String(f.governorate).replace(/^محافظة\s+/,''),'fx-tag'));
  if(f.members.some(m=>m.identityInUse))tags.append($('span','رقم هوية مستخدم في سجل نشط','fx-tag t-d'));
  if(f.members.some(m=>m.empty))tags.append($('span','بعض السجلات بلا بيانات','fx-tag t-d'));
  main.append(title,meta,tags);
  head.append(check(f),$('span',initial(familyTitle(f)),'fx-av'),main);
  const det=$('details',undefined,'tr-members');det.open=S.open.has(f.key);det.ontoggle=()=>det.open?S.open.add(f.key):S.open.delete(f.key);
  det.append($('summary','عرض الأفراد ('+f.members.length+')'));
  const ul=$('ul');
  for(const m of f.members){
   const li=$('li');const t=$('span');t.append($('b',m.name||'بدون اسم'),$('small',[m.relation,m.identity].filter(Boolean).join(' · ')||m.id));
   li.append(t);if(m.identityInUse)li.append($('span','الهوية مستخدمة','fx-tag t-d'));ul.append(li);
  }
  det.append(ul);
  el.append(head,det,actions(f));
  return el;
 }
 function distCard(d){
  const el=$('article',undefined,'tr-item'+(S.selected.has(d.id)?' is-sel':''));
  const head=$('div',undefined,'tr-item-head');
  const main=$('div',undefined,'fx-req-main');
  const title=$('span',undefined,'fx-req-title');title.append($('strong',d.name||d.family||'توزيع بدون اسم'),$('span',d.type||'توزيع','fx-badge b-rejected'));
  const meta=$('span',undefined,'fx-req-meta');
  if(d.date)meta.append($('span',d.date,'fx-mono'));
  if(d.reference)meta.append($('span',d.reference,'fx-mono'));
  if(d.deletedAt){const t=$('span','حُذف '+ago(d.deletedAt));t.title=when(d.deletedAt);meta.append(t)}
  const tags=$('span',undefined,'fx-req-tags');
  if(d.quantity)tags.append($('span',[d.quantity,d.unit].filter(Boolean).join(' '),'fx-tag t-u'));
  if(d.family&&d.family!==d.name)tags.append($('span','أسرة '+d.family,'fx-tag'));
  if(d.beneficiaryType)tags.append($('span',d.beneficiaryType,'fx-tag'));
  if(d.empty)tags.append($('span','بلا بيانات','fx-tag t-d'));
  main.append(title,meta,tags);
  head.append(check(d),$('span',initial(d.name||d.family),'fx-av'),main);
  el.append(head,actions(d));
  return el;
 }

 async function send(path,ids,extra){
  const done=[],other=[];
  for(let i=0;i<ids.length;i+=200){
   const r=await api(base+path,{method:'POST',body:JSON.stringify({recordIds:ids.slice(i,i+200),...extra})});
   done.push(...(r.purgedIds||r.restoredIds||[]));other.push(...(r.refused||[]),...(r.notInTrash||[]).map(id=>({id,reason:'السجل ليس في سلة المهملات'})));
  }
  return {done,other};
 }
 function drop(ids){
  const gone=new Set(ids);
  S.families=S.families.map(f=>({...f,members:f.members.filter(m=>!gone.has(m.id))})).filter(f=>f.members.length);
  S.distributions=S.distributions.filter(d=>!gone.has(d.id));
  save?.({families:S.families,distributions:S.distributions,truncated:res.truncated});
  S.selected.clear();draw();
 }
 function label(list){
  if(list.length===1)return S.filter==='families'?'«'+familyTitle(list[0])+'»':'«'+(list[0].name||list[0].type||'التوزيع')+'»';
  return S.filter==='families'?plural(list.length,'أسرة واحدة','أسرتان','أسر','أسرة'):plural(list.length,'توزيع واحد','توزيعان','توزيعات','توزيعاً');
 }
 async function purge(list,b){
  const ids=list.flatMap(idsOf);
  const ok=await confirmBox({title:'حذف نهائي من قاعدة البيانات',danger:true,tone:'danger',yes:'حذف نهائياً',icon:'trash',
   text:`سيُحذف ${label(list)} (${records(ids.length)}) من D1 نهائياً مع كل النسخ السابقة. لا يمكن التراجع عن هذه العملية، ويصبح رقم الهوية متاحاً للتسجيل من جديد.`});
  if(!ok)return;
  busy(b,true);
  try{
   const {done,other}=await send('/purge',ids,{confirm:'PURGE'});
   drop(done);afterPurge?.(done);
   toast(other.length?`حُذف ${records(done.length)} نهائياً، وتعذر حذف ${other.length}`:`حُذف ${records(done.length)} نهائياً من قاعدة البيانات`,other.length?'error':'ok');
  }catch(e){toast(e.message||'تعذر الحذف النهائي','error')}finally{busy(b,false)}
 }
 async function restore(list,b){
  const ids=list.flatMap(idsOf);
  const ok=await confirmBox({title:'استرجاع إلى المنظومة',yes:'استرجاع',icon:'refresh',text:`سيعود ${label(list)} (${records(ids.length)}) إلى المنظومة كما كان قبل الحذف.`});
  if(!ok)return;
  busy(b,true);
  try{
   const {done,other}=await send('/restore',ids,{confirm:true});
   drop(done);
   if(done.length)await afterRestore?.(done);
   if(other.length){
    const why=[...new Set(other.map(x=>x.reason))].join('، ');
    modal({title:done.length?'استُرجع جزء من السجلات':'تعذر الاسترجاع',tone:'danger',text:`استُرجع ${records(done.length)}، وبقي ${records(other.length)} في السلة: ${why}.`,actions:[{label:'حسناً',cls:'primary'}]});
   }else toast(`استُرجع ${records(done.length)} إلى المنظومة`,'ok');
  }catch(e){toast(e.message||'تعذر الاسترجاع','error')}finally{busy(b,false)}
 }
 async function purgeAll(b){
  const list=items();if(!list.length)return;
  const ids=list.flatMap(idsOf),word='حذف';
  const body=$('div');const input=$('input','','fx-input',{type:'text','aria-label':'اكتب '+word+' للتأكيد',placeholder:'اكتب: '+word});body.append(input);
  const m=modal({title:'إفراغ سلة المهملات',tone:'danger',
   text:`سيُحذف كل ما في قسم «${S.filter==='families'?'الأسر والأفراد':'التوزيعات'}» (${records(ids.length)}) من D1 نهائياً. لا يمكن التراجع. اكتب «${word}» للتأكيد.`,body,
   actions:[{label:'إلغاء',cls:'ghost'},{label:'إفراغ السلة',cls:'danger',icon:'trash',run:async(btnEl,close)=>{
    if(input.value.trim()!==word){input.focus();toast('اكتب «'+word+'» للتأكيد','error');return}
    close();busy(b,true);
    try{const {done,other}=await send('/purge',ids,{confirm:'PURGE'});drop(done);afterPurge?.(done);
     toast(other.length?`حُذف ${records(done.length)} نهائياً، وتعذر حذف ${other.length}`:`أُفرغت السلة: حُذف ${records(done.length)} نهائياً`,other.length?'error':'ok')}
    catch(e){toast(e.message||'تعذر إفراغ السلة','error')}finally{busy(b,false)}
   }}]});
  setTimeout(()=>input.focus(),50);return m;
 }
 draw();
}
