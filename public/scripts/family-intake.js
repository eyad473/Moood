const base='/admin/family-intake';
const labels={pending:'بانتظار المراجعة',applying:'جارٍ الاعتماد',conflict:'تعارض هوية',approved:'مقبول',accepted:'مقبول',applied:'مقبول',rejected:'مرفوض'};
const familyLabels={phone:'الهاتف',alternatePhone:'الهاتف البديل',address:'العنوان',completeness:'اكتمال البيانات',governorate:'المحافظة الأصلية',originalHousing:'حالة المسكن الأصلي',currentHousing:'السكن الحالي',familyNotes:'ملاحظات الأسرة'};
const personLabels={name:'الاسم',identity:'الهوية',relation:'صلة القرابة',gender:'الجنس',social:'الحالة الاجتماعية',birthDate:'تاريخ الميلاد',age:'العمر',chronic:'مرض مزمن',health:'نوع المرض',injured:'إصابة',injuryCause:'سبب الإصابة',injuryDetails:'تفاصيل الإصابة',disabled:'إعاقة',disabilityType:'نوع الإعاقة',orphan:'يتيم أو منفصل عن ذويه',pregnant:'حامل',nursing:'مرضعة',personNotes:'ملاحظات الفرد'};
const terminal=s=>['approved','accepted','applied','rejected'].includes(s);
const tone=s=>s==='rejected'?'rejected':terminal(s)?'approved':'pending';
function node(tag,text,style){
 const element=document.createElement(tag);
 if(text!==null&&text!==undefined)element.textContent=text;
 if(style)element.className=style;
 return element;
}
function details(title,data,fields){
 const group=node('section',null,'fi-group');group.append(node('h4',title));
 const values=node('dl',null,'fi-grid');
 for(const [key,label] of Object.entries(fields)){
  if(data[key]===undefined||data[key]===null||data[key]==='')continue;
  const field=node('div',null,'fi-field');field.append(node('dt',label,'muted'),node('dd',typeof data[key]==='boolean'?(data[key]?'نعم':'لا'):String(data[key])));values.append(field);
 }
 group.append(values);return group;
}
export async function render(root,api,active,reload,afterApprove){
 const {requests}=await api(base+'?status=all');
 if(!active())return;
 const list=node('div',null,'fi-list');
 const filters=node('div',null,'fi-filters');list.append(filters);
 const counts={all:requests.length,pending:requests.filter(r=>!terminal(r.status)).length,approved:requests.filter(r=>tone(r.status)==='approved').length,rejected:requests.filter(r=>tone(r.status)==='rejected').length};
 for(const [key,label] of Object.entries({all:'الكل',pending:'قيد المراجعة',approved:'مقبول',rejected:'مرفوض'})){const b=node('button',label+' ('+counts[key]+')','btn');b.type='button';b.setAttribute('aria-pressed',String(key==='all'));b.onclick=()=>{for(const x of filters.children)x.setAttribute('aria-pressed',String(x===b));for(const c of list.querySelectorAll('.fi-card'))c.hidden=key!=='all'&&c.dataset.status!==key;};filters.append(b);}
 if(!requests.length)list.append(node('p','لا توجد طلبات تسجيل.','notice'));
 for(const request of requests){
  const card=node('article',null,'fi-card');card.dataset.status=tone(request.status);
  const ref=request.id.replaceAll('-','').slice(0,12).toUpperCase().match(/.{1,4}/g).join('-');
  const header=node('div',null,'fi-header');
  const intro=node('div');intro.append(node('h3',request.head_name||request.headName||'طلب تسجيل أسرة'),node('p',(labels[request.status]||request.status)+' · '+request.member_count+' أفراد','fi-status'));
  const open=node('button','عرض الطلب','btn');open.type='button';
  intro.append(node('small',ref,'fi-ref'));
  const content=node('section',null,'fi-content');header.append(intro,open);card.append(header,content);list.append(card);
  const path=base+'?id='+encodeURIComponent(request.id);
  open.onclick=async()=>{
   if(open.getAttribute('aria-expanded')==='true'){content.replaceChildren();open.textContent='عرض الطلب';open.setAttribute('aria-expanded','false');return;}
   open.disabled=true;
   try{
    const {data,status}=await api(path);
    if(!card.isConnected)return;
    if(!data){content.textContent='تفاصيل الطلب غير متاحة من الخادم.';return;}
    content.replaceChildren();open.textContent='طيّ الطلب';open.setAttribute('aria-expanded','true');
    if(data.people?.[0]?.name)intro.querySelector('h3').textContent=data.people[0].name;
    content.append(details('بيانات الأسرة',data.family,familyLabels));
    data.people.forEach((person,i)=>content.append(details(i?'الفرد '+(i+1):'رب الأسرة',person,personLabels)));
    if(terminal(status||request.status)){
     if(tone(status||request.status)==='approved'){
      const retry=node('button','تحديث الأسرة في المنظومة','btn');const msg=node('p',null,'muted');
      retry.onclick=async()=>{retry.disabled=true;try{await afterApprove(data,request.id);msg.textContent='تم تحديث الأسرة والإحصائيات.';}catch(e){msg.textContent=e.message;}finally{retry.disabled=false;}};content.append(retry,msg);
     }return;
    }
    const classification=node('select');classification.setAttribute('aria-label','تصنيف الأسرة');
    for(const key of ['','داخل المخيم','خارج المخيم'])classification.add(new Option(key||'اختر تصنيف الأسرة',key));
    const actions=node('div',null,'fi-actions'),message=node('p',null,'muted');message.setAttribute('role','status');
    if(status!=='conflict')actions.append(classification);
    for(const [decision,label] of [['approve','اعتماد وتسجيل الأسرة'],['reject','رفض الطلب']]){
     if(status==='conflict'&&decision==='approve'||status==='applying'&&decision==='reject')continue;
     const action=node('button',label,decision==='approve'?'btn primary':'btn');action.type='button';
     action.onclick=async()=>{
      if(decision==='approve'&&!classification.value){message.textContent='اختر تصنيف الأسرة أولاً.';return;}
      if(!confirm(label+'؟'))return;
      const buttons=actions.querySelectorAll('button');buttons.forEach(button=>button.disabled=true);
      try{
       await api(path,{method:'POST',body:JSON.stringify({decision,classification:classification.value})});
       message.textContent=decision==='approve'?'تم قبول عملية الاعتماد؛ جارٍ التحقق من ظهور السجلات…':'تم رفض الطلب.';
       if(decision==='approve'){try{await afterApprove(data,request.id);}catch(error){message.textContent='تم إرسال الاعتماد، لكن لم يتأكد ظهور السجلات: '+error.message;const retry=node('button','إعادة محاولة تحديث الأسرة','btn');retry.onclick=async()=>{retry.disabled=true;try{await afterApprove(data,request.id);await reload();}catch(e){message.textContent=e.message;retry.disabled=false;}};content.append(retry);return;}}
       if(card.isConnected)await reload();
      }catch(error){message.textContent=error.message;buttons.forEach(button=>button.disabled=false);}
     };
     actions.append(action);
    }
    content.append(actions,message);
   }catch(error){content.textContent=error.message;}finally{open.disabled=false;}
  };
 }
 root.replaceChildren(list);
}
