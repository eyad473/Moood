const STATUS={new:'جديد',reviewing:'قيد المراجعة',approved:'معتمد',rejected:'مرفوض'};
const CODE_STATUS={active:'ساري',used:'مستخدم',expired:'منتهي',revoked:'ملغى'};
const $=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const button=(text,cls,onclick)=>{const b=$('button',text,'btn'+(cls?' '+cls:''));b.type='button';if(onclick)b.onclick=onclick;return b};
const when=v=>new Date(v).toLocaleString('ar-EG',{dateStyle:'medium',timeStyle:'short'});
const empty=v=>v===undefined||v===null||String(v).trim()==='';
const badge=(map,key)=>$('span',map[key]||key,'fu-badge '+key);

export async function render(root,authFetch){
 const wrap=$('div',undefined,'fu-admin');

 /* ---- إصدار الرمز ---- */
 const issueBox=$('section',undefined,'fu-box');
 issueBox.append($('h3','إصدار رمز تحديث'),$('p','رمز من 6 أرقام يُستخدم مرة واحدة، ولا يظهر مجدداً بعد مغادرة الصفحة.','fu-meta'));
 const row=$('div',undefined,'fu-row');
 const id=$('input');id.placeholder='رقم هوية رب الأسرة';id.inputMode='numeric';id.maxLength=20;id.setAttribute('aria-label','رقم هوية رب الأسرة');
 const expiry=$('select');expiry.setAttribute('aria-label','مدة صلاحية الرمز');
 [['24','صالح لمدة 24 ساعة'],['1','صالح لمدة ساعة'],['72','صالح لمدة 3 أيام'],['168','صالح لمدة 7 أيام']].forEach(([v,l])=>{const o=$('option',l);o.value=v;expiry.append(o)});
 const result=$('div');result.setAttribute('role','status');
 const issue=button('إصدار الرمز','primary',async()=>{
  if(!id.value.trim()){result.textContent='أدخل رقم الهوية أولاً.';id.focus();return}
  issue.disabled=true;result.textContent='جارٍ إصدار الرمز…';
  try{
   const r=await authFetch('/admin/family-updates?action=issue-code',{method:'POST',body:JSON.stringify({familyId:id.value,expiryHours:Number(expiry.value)})});
   const link=new URL('/update',location.origin).href;
   const message=`إدارة مخيم أبو عريبان\nلتحديث بيانات أسرتكم افتحوا الرابط:\n${link}\nرمز التحديث: ${r.code}\nصالح حتى: ${when(r.expiresAt)}\nالرمز يُستخدم مرة واحدة، يرجى عدم مشاركته.`;
   const ticket=$('div',undefined,'fu-ticket');
   const note=$('p','','fu-meta');
   const copy=async text=>{try{await navigator.clipboard.writeText(text);note.textContent='تم النسخ.'}catch{note.textContent='تعذر النسخ تلقائياً، انسخ الرمز يدوياً.'}};
   const actions=$('div',undefined,'fu-row');
   actions.append(button('نسخ الرسالة كاملة','primary',()=>copy(message)),button('نسخ الرمز فقط','',()=>copy(r.code)),
    button('إرسال عبر واتساب','',()=>window.open('https://wa.me/?text='+encodeURIComponent(message),'_blank','noopener')));
   ticket.append($('div','رمز الأسرة '+r.familyId),$('strong',r.code,'fu-code'),$('div','صالح حتى '+when(r.expiresAt),'fu-meta'),actions,note);
   result.replaceChildren(ticket);
   loadCodes();
  }catch(e){result.textContent=e.message}finally{issue.disabled=false}
 });
 row.append(id,expiry,issue);issueBox.append(row,result);

 /* ---- الطلبات ---- */
 const listBox=$('section',undefined,'fu-box');
 const stats=$('div',undefined,'fu-stats');
 const tools=$('div',undefined,'fu-row');
 const search=$('input');search.type='search';search.placeholder='بحث بالاسم أو رقم الهوية';search.setAttribute('aria-label','بحث في الطلبات');
 tools.append(search,button('تحديث القائمة','',()=>load()));
 const results=$('div');
 listBox.append($('h3','طلبات الأسر'),stats,tools,results);
 let requests=[],filter='all';
 search.oninput=()=>draw();

 async function load(){
  results.textContent='جارٍ تحميل الطلبات…';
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
   open.disabled=true;
   try{await showDetail(req,detail);open.textContent='إخفاء التفاصيل'}
   catch(e){detail.replaceChildren($('p',e.message,'fu-meta'))}
   finally{open.disabled=false}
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
  if(x.status!=='new'&&x.status!=='reviewing')return;
  const actions=$('div',undefined,'fu-row');
  const decide=async(decision,reason,question)=>{
   if(question&&!confirm(question))return;
   const all=[...actions.querySelectorAll('button')];all.forEach(b=>b.disabled=true);
   try{await authFetch('/admin/family-updates?id='+encodeURIComponent(req.id),{method:'POST',body:JSON.stringify({decision,reason})});await load()}
   catch(e){alert(e.message);all.forEach(b=>b.disabled=false)}
  };
  actions.append(button('اعتماد الطلب','primary',()=>decide('approve','','اعتماد التغييرات وتحديث سجلات الأسرة؟')));
  if(x.status==='new')actions.append(button('قيد المراجعة','',()=>decide('reviewing','')));
  actions.append(button('رفض الطلب','',()=>{const reason=prompt('سبب رفض الطلب:');if(reason?.trim())decide('reject',reason.trim())}));
  detail.append(actions);
 }

 /* ---- الرموز والسجل ---- */
 const section=(title,loader)=>{
  const box=$('details',undefined,'fu-box'),body=$('div');box.append($('summary',title),body);
  box.ontoggle=()=>{if(box.open)loader(body)};return {box,body};
 };
 const fill=async(body,fetcher)=>{body.textContent='جارٍ التحميل…';try{const items=await fetcher();body.replaceChildren(...(items.length?items:[$('p','لا توجد بيانات.','fu-meta')]))}catch(e){body.textContent=e.message}};
 const codes=section('الرموز الصادرة',body=>fill(body,async()=>(await authFetch('/admin/family-updates?action=codes')).codes.map(c=>{
  const item=$('article',undefined,'fu-item'),head=$('div',undefined,'fu-head');
  head.append($('strong','هوية '+c.familyId),badge(CODE_STATUS,c.status));
  item.append(head,$('p',`صدر ${when(c.createdAt)} · ينتهي ${when(c.expiresAt)}`,'fu-meta'));
  if(c.status==='active'){const actions=$('div',undefined,'fu-row');const revoke=button('إلغاء الرمز','',async()=>{
   if(!confirm('إلغاء الرمز الساري لهذه الأسرة؟'))return;revoke.disabled=true;
   try{await authFetch('/admin/family-updates?action=revoke-code',{method:'POST',body:JSON.stringify({familyId:c.familyId})});loadCodes()}
   catch(e){alert(e.message);revoke.disabled=false}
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
