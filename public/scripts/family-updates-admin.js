const STATUS={new:'جديد',reviewing:'قيد المراجعة',approved:'معتمد',rejected:'مرفوض'};
const CODE_STATUS={active:'ساري',used:'مستخدم',expired:'منتهي',revoked:'ملغى'};
const $=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const button=(text,cls,onclick)=>{const b=$('button',text,'btn'+(cls?' '+cls:''));b.type='button';if(onclick)b.onclick=onclick;return b};
const when=v=>new Date(v).toLocaleString('ar-EG',{dateStyle:'medium',timeStyle:'short'});
const empty=v=>v===undefined||v===null||String(v).trim()==='';
const badge=(map,key)=>$('span',map[key]||key,'fu-badge '+key);

const spinner=()=>{const n=$('div',undefined,'fu-spinner');n.setAttribute('role','status');n.setAttribute('aria-label','تحميل');return n};
const busy=(b,on)=>{b.disabled=on;b.classList.toggle('fu-busy',on);b.setAttribute('aria-busy',on)};
const norm=s=>String(s??'').replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[إأآ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/\s+/g,' ').trim().toLowerCase();
const title=(num,text)=>{const d=$('div',undefined,'fu-title');d.append($('span',num,'fu-num'),$('h3',text));return d};

/* نافذة تقدم تفاعلية */
function progress(heading,labels){
 const overlay=$('div',undefined,'fu-overlay'),box=$('div',undefined,'fu-dialog'),list=$('ul',undefined,'fu-steps'),note=$('p','','fu-meta'),footer=$('div',undefined,'fu-row');
 box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');box.setAttribute('aria-live','polite');
 const items=labels.map(l=>{const li=$('li');li.append($('i'),$('span',l));list.append(li);return li});
 box.append($('h3',heading),list,note,footer);overlay.append(box);document.body.append(overlay);
 const close=()=>overlay.remove();
 return {
  step(i){items.forEach((li,n)=>li.className=n<i?'ok':n===i?'run':'')},
  finish(text,{failedAt,extra}={}){
   items.forEach((li,n)=>li.className=failedAt===undefined||n<failedAt?'ok':n===failedAt?'fail':'');
   box.querySelector('h3').textContent=failedAt===undefined?'اكتملت العملية':'تحتاج إلى متابعة';
   note.textContent=text;
   const ok=button('إغلاق','primary',close);footer.replaceChildren(...(extra?[extra(close),ok]:[ok]));
  }
 };
}

export async function render(root,authFetch,app){
 const wrap=$('div',undefined,'fu-admin');

 /* ---- إصدار الرمز: بحث عن رب الأسرة ثم تأكيد ---- */
 const issueBox=$('section',undefined,'fu-box');
 const search0=$('input');search0.type='search';search0.placeholder='ابحث باسم رب الأسرة أو الهوية أو الجوال';search0.setAttribute('aria-label','بحث عن رب الأسرة');
 const matches=$('div'),panel=$('div');panel.setAttribute('aria-live','polite');
 const nameOf=familyId=>app.heads().find(h=>h.id===familyId)?.name||'';
 search0.oninput=()=>{
  panel.replaceChildren();
  const q=norm(search0.value);
  if(q.length<2){matches.replaceChildren();return}
  const words=q.split(' ');
  const found=app.heads().filter(h=>{const t=norm(h.name+' '+h.id+' '+h.phone);return words.every(w=>t.includes(w))});
  matches.replaceChildren(...found.slice(0,8).map(pick));
  if(!found.length)matches.append($('p','لا توجد أسرة مطابقة.','fu-meta'));
  else if(found.length>8)matches.append($('p',`و${found.length-8} نتيجة أخرى، أكمل كتابة الاسم.`,'fu-meta'));
 };
 function pick(h){
  const b=$('button',undefined,'fu-pick');b.type='button';b.setAttribute('aria-pressed','false');
  const text=$('span');text.append($('strong',h.name||'بدون اسم'),$('small',h.id?`هوية ${h.id} · ${h.count} أفراد`:'لا يوجد رقم هوية في السجل'));
  b.append($('span',(h.name||'؟').trim().charAt(0),'fu-avatar'),text);
  b.disabled=!h.id;
  b.onclick=()=>{matches.replaceChildren(b);b.setAttribute('aria-pressed','true');confirmPanel(h)};
  return b;
 }
 function confirmPanel(h){
  const card=$('div',undefined,'fu-confirm');
  const expiry=$('select');expiry.setAttribute('aria-label','مدة صلاحية الرمز');
  [['24','صالح لمدة 24 ساعة'],['1','صالح لمدة ساعة'],['72','صالح لمدة 3 أيام'],['168','صالح لمدة 7 أيام']].forEach(([v,l])=>{const o=$('option',l);o.value=v;expiry.append(o)});
  const error=$('p','','fu-meta');
  const go=button('تأكيد وإنشاء الرمز','primary',()=>createCode(h,expiry,go,error));
  const row=$('div',undefined,'fu-row');
  row.append(expiry,go,button('تغيير الأسرة','',()=>{panel.replaceChildren();search0.value='';matches.replaceChildren();search0.focus()}));
  card.append($('strong','إنشاء رمز لأسرة: '+h.name),$('p',`سيرتبط الرمز بهوية ${h.id} فقط، وأي رمز سابق لها يُلغى.`,'fu-meta'),row,error);
  panel.replaceChildren(card);
 }
 async function createCode(h,expiry,go,error){
  busy(go,true);error.textContent='';
  try{
   const r=await authFetch('/admin/family-updates?action=issue-code',{method:'POST',body:JSON.stringify({familyId:h.id,expiryHours:Number(expiry.value)})});
   const link=new URL('/update',location.origin).href;
   const message=`إدارة مخيم أبو عريبان\nلتحديث بيانات أسرتكم افتحوا الرابط:\n${link}\nثم أدخلوا رقم هوية رب الأسرة ورمز التحديث: ${r.code}\nصالح حتى: ${when(r.expiresAt)}\nالرمز يُستخدم مرة واحدة، يرجى عدم مشاركته.`;
   const ticket=$('div',undefined,'fu-ticket');
   const note=$('p','','fu-meta');
   const copy=async text=>{try{await navigator.clipboard.writeText(text);note.textContent='تم النسخ ✓'}catch{note.textContent='تعذر النسخ تلقائياً، انسخ الرمز يدوياً.'}};
   const actions=$('div',undefined,'fu-row');
   actions.append(button('نسخ الرسالة كاملة','primary',()=>copy(message)),button('نسخ الرمز فقط','',()=>copy(r.code)),
    button('إرسال عبر واتساب','',()=>window.open('https://wa.me/?text='+encodeURIComponent(message),'_blank','noopener')));
   ticket.append($('strong',h.name),$('div','هوية '+r.familyId,'fu-meta'),$('strong',r.code,'fu-code'),$('div','صالح حتى '+when(r.expiresAt),'fu-meta'),actions,note);
   panel.replaceChildren(ticket);matches.replaceChildren();search0.value='';
   loadCodes();
  }catch(e){error.textContent=e.message;busy(go,false)}
 }
 issueBox.append(title('1','إصدار رمز تحديث'),$('p','ابحث عن رب الأسرة، اختره، ثم أكّد.','fu-meta'),search0,matches,panel);

 /* ---- الطلبات ---- */
 const listBox=$('section',undefined,'fu-box');
 const stats=$('div',undefined,'fu-stats');
 const tools=$('div',undefined,'fu-row');
 const refresh=button('تحديث القائمة','',async()=>{busy(refresh,true);await load();busy(refresh,false)});
 const search=$('input');search.type='search';search.placeholder='بحث بالاسم أو رقم الهوية';search.setAttribute('aria-label','بحث في الطلبات');
 tools.append(search,refresh);
 const results=$('div');
 listBox.append(title('2','طلبات الأسر'),stats,tools,results);
 let requests=[],filter='all';
 search.oninput=()=>draw();

 async function load(){
  results.replaceChildren(spinner());
  try{requests=(await authFetch('/admin/family-updates?status=all')).requests;draw()}
  catch(e){results.textContent=e.message}
 }
 function draw(){
  stats.replaceChildren(...Object.entries(STATUS).map(([key,label])=>{
   const b=$('button',undefined,'fu-stat');b.type='button';b.setAttribute('aria-pressed',filter===key);
   b.append($('b',String(requests.filter(x=>x.status===key).length)),$('span',label));
   b.onclick=()=>{filter=filter===key?'all':key;draw()};return b;
  }));
  const q=search.value.trim().toLowerCase();
  const list=requests.filter(x=>(filter==='all'||x.status===filter)&&(!q||(x.familyName+' '+x.familyId+' '+x.id).toLowerCase().includes(q)));
  results.replaceChildren(...(list.length?list.map(card):[$('p','لا توجد طلبات.','fu-meta')]));
 }
 function card(req){
  const item=$('article',undefined,'fu-item');
  const head=$('div',undefined,'fu-head');head.append($('strong',req.familyName||'أسرة'),badge(STATUS,req.status));
  const detail=$('div');
  const open=button('عرض التفاصيل','',async()=>{
   if(detail.childElementCount){detail.replaceChildren();open.textContent='عرض التفاصيل';return}
   busy(open,true);
   try{await showDetail(req,detail);open.textContent='إخفاء التفاصيل'}
   catch(e){detail.replaceChildren($('p',e.message,'fu-meta'))}
   finally{busy(open,false)}
  });
  const actions=$('div',undefined,'fu-row');actions.append(open);
  item.append(head,$('p',`هوية ${req.familyId} · ${when(req.createdAt)}`,'fu-meta'),$('p','رقم المتابعة: '+req.id.slice(0,8).toUpperCase(),'fu-meta'),
   $('p',`تعديلات ${req.updates} · إضافات ${req.additions} · حذف ${req.deletions}`,'fu-meta'),actions,detail);
  return item;
 }
 async function showDetail(req,detail){
  const x=(await authFetch('/admin/family-updates?id='+encodeURIComponent(req.id))).request;
  const before=rid=>x.snapshot.records.find(o=>o.recordId===rid)?.data||{};
  const name=d=>d['اسم الفرد']||d['اسم رب الأسرة']||'';
  const blocks=[];
  const block=(title,lines)=>{const s=$('div',undefined,'fu-change');s.append($('strong',title),...lines);blocks.push(s)};
  (x.payload.updates||[]).forEach(u=>{
   const old=before(u.recordId);
   const lines=Object.keys(u.data).filter(k=>String(old[k]??'')!==String(u.data[k]??'')&&!k.endsWith('?')).map(k=>{
    const p=$('p',k+': ');p.append($('del',empty(old[k])?'فارغ':String(old[k])),' ← ',$('b',empty(u.data[k])?'فارغ':String(u.data[k])));return p;
   });
   block('تعديل: '+name(old),lines);
  });
  (x.payload.additions||[]).forEach(d=>block('إضافة فرد: '+name(d),Object.entries(d).filter(([k,v])=>!empty(v)&&!k.endsWith('?')).map(([k,v])=>$('p',`${k}: ${v}`))));
  (x.payload.deletions||[]).forEach(rid=>{const old=before(rid);block('طلب حذف: '+name(old),[$('p',['صلة القرابة','رقم هوية الفرد','تاريخ الميلاد'].filter(k=>!empty(old[k])).map(k=>`${k}: ${old[k]}`).join(' · '))])});
  detail.replaceChildren(...blocks);
  if(x.status==='rejected'&&x.rejectionReason)detail.append($('p','سبب الرفض: '+x.rejectionReason,'fu-meta'));
  const actions=$('div',undefined,'fu-row');
  if(x.status==='approved'){
   actions.append(button('تحديث سجل العائلة على هذا الجهاز','',()=>approve(req,false)));
   detail.append(actions);return;
  }
  if(x.status!=='new'&&x.status!=='reviewing')return;
  const decide=async(btn,decision,reason)=>{
   const all=[...actions.querySelectorAll('button')];all.forEach(b=>b.disabled=true);busy(btn,true);
   try{await authFetch('/admin/family-updates?id='+encodeURIComponent(req.id),{method:'POST',body:JSON.stringify({decision,reason})});await load()}
   catch(e){alert(e.message);all.forEach(b=>b.disabled=false);busy(btn,false)}
  };
  actions.append(button('اعتماد الطلب','primary',()=>{if(confirm('اعتماد التغييرات وتحديث سجلات الأسرة؟'))approve(req,true)}));
  if(x.status==='new'){const b=button('قيد المراجعة','',()=>decide(b,'reviewing',''));actions.append(b)}
  const reject=button('رفض الطلب','',()=>{const reason=prompt('سبب رفض الطلب:');if(reason?.trim())decide(reject,'reject',reason.trim())});
  actions.append(reject);
  detail.append(actions);
 }
 /* الاعتماد ثم تحديث سجل العائلة على هذا الجهاز مع إظهار كل مرحلة */
 async function approve(req,needsDecision,overwrite=false){
  const labels=['اعتماد الطلب في الخادم','تحديث سجل العائلة','تحديث قائمة الطلبات'];
  const p=progress(needsDecision?'جارٍ اعتماد الطلب':'تحديث سجل العائلة',labels);
  let stage=needsDecision?0:1;p.step(stage);
  try{
   if(needsDecision)await authFetch('/admin/family-updates?id='+encodeURIComponent(req.id),{method:'POST',body:JSON.stringify({decision:'approve'})});
   stage=1;p.step(1);
   const m=await app.apply(req.id,overwrite);
   stage=2;p.step(2);await load();
   if(m.blocked)p.finish(`يوجد ${m.blocked} سجل عليه تعديل محلي غير مرفوع على هذا الجهاز، فلم يُستبدل.`,{failedAt:1,
    extra:close=>button('استبدال بالمعتمد','',()=>{if(confirm('سيُلغى التعديل المحلي غير المرفوع على هذه السجلات. متابعة؟')){close();approve(req,false,true)}})});
   else p.finish(m.changed?`تم تحديث ${m.changed} سجل في صفحة العائلة.`:'سجل العائلة على هذا الجهاز محدّث.');
  }catch(e){
   p.finish(stage?`الطلب معتمد، لكن تعذر تحديث هذا الجهاز: ${e.message} افتح الطلب واضغط «تحديث سجل العائلة».`:e.message,{failedAt:stage});
   load();
  }
 }

 /* ---- الرموز والسجل ---- */
 const section=(title,loader)=>{
  const box=$('details',undefined,'fu-box'),body=$('div');box.append($('summary',title),body);
  box.ontoggle=()=>{if(box.open)loader(body)};return {box,body};
 };
 const fill=async(body,fetcher)=>{body.replaceChildren(spinner());try{const items=await fetcher();body.replaceChildren(...(items.length?items:[$('p','لا توجد بيانات.','fu-meta')]))}catch(e){body.textContent=e.message}};
 const codes=section('الرموز الصادرة',body=>fill(body,async()=>(await authFetch('/admin/family-updates?action=codes')).codes.map(c=>{
  const item=$('article',undefined,'fu-item'),head=$('div',undefined,'fu-head');
  head.append($('strong',nameOf(c.familyId)||'هوية '+c.familyId),badge(CODE_STATUS,c.status));
  item.append(head,$('p',`هوية ${c.familyId} · صدر ${when(c.createdAt)} · ينتهي ${when(c.expiresAt)}`,'fu-meta'));
  if(c.status==='active'){const actions=$('div',undefined,'fu-row');const revoke=button('إلغاء الرمز','',async()=>{
   if(!confirm('إلغاء الرمز الساري لهذه الأسرة؟'))return;busy(revoke,true);
   try{await authFetch('/admin/family-updates?action=revoke-code',{method:'POST',body:JSON.stringify({familyId:c.familyId})});loadCodes()}
   catch(e){alert(e.message);busy(revoke,false)}
  });actions.append(revoke);item.append(actions)}
  return item;
 })));
 function loadCodes(){if(codes.box.open)codes.box.ontoggle()}
 const audit=section('سجل العمليات',body=>fill(body,async()=>(await authFetch('/admin/family-updates?action=audit')).items.map(x=>{
  const item=$('article',undefined,'fu-item');
  item.append($('strong',`${x.action} · هوية ${x.familyId}`),$('p',`${x.action==='إصدار رمز'?'':x.summary+' · '}بواسطة ${x.actor} · ${when(x.createdAt)}`,'fu-meta'));
  return item;
 })));

 wrap.append(issueBox,listBox,codes.box,audit.box);
 root.replaceChildren(wrap);
 await load();
}
