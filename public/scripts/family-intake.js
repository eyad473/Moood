const base='/admin/family-intake';
const labels={pending:'بانتظار المراجعة',applying:'جارٍ الاعتماد',conflict:'تعارض هوية'};
const familyLabels={phone:'الهاتف',alternatePhone:'الهاتف البديل',address:'العنوان',completeness:'اكتمال البيانات',governorate:'المحافظة الأصلية',originalHousing:'حالة المسكن الأصلي',currentHousing:'السكن الحالي',familyNotes:'ملاحظات الأسرة'};
const personLabels={name:'الاسم',identity:'الهوية',relation:'صلة القرابة',gender:'الجنس',social:'الحالة الاجتماعية',birthDate:'تاريخ الميلاد',age:'العمر',chronic:'مرض مزمن',health:'نوع المرض',injured:'إصابة',injuryCause:'سبب الإصابة',injuryDetails:'تفاصيل الإصابة',disabled:'إعاقة',disabilityType:'نوع الإعاقة',orphan:'يتيم أو منفصل عن ذويه',pregnant:'حامل',nursing:'مرضعة',personNotes:'ملاحظات الفرد'};
function node(tag,text,style){
 const element=document.createElement(tag);
 if(text)element.textContent=text;
 if(style)element.className=style;
 return element;
}
function details(title,data,fields){
 const group=node('section',null,'notice');group.append(node('h4',title));
 const values=node('dl',null,'filters');
 for(const [key,label] of Object.entries(fields)){
  if(!data[key])continue;
  const field=node('div',null,'field');field.append(node('dt',label,'muted'),node('dd',data[key]));values.append(field);
 }
 group.append(values);return group;
}
export async function render(root,api,active,reload){
 const {requests}=await api(base);
 if(!active())return;
 const list=node('div');
 if(!requests.length)list.append(node('p','لا توجد طلبات معلّقة للمراجعة.','notice'));
 for(const request of requests){
  const card=node('article',null,'card');
  const ref=request.id.replaceAll('-','').slice(0,12).toUpperCase().match(/.{1,4}/g).join('-');
  const header=node('div',null,'cardhead');
  const intro=node('div');intro.append(node('h3','طلب تسجيل · '+request.member_count+' أفراد'),node('p',labels[request.status]+' · '+ref,'muted'));
  const open=node('button','عرض الطلب','btn');open.type='button';
  const content=node('section');header.append(intro,open);card.append(header,content);list.append(card);
  const path=base+'?id='+encodeURIComponent(request.id);
  open.onclick=async()=>{
   if(content.childNodes.length){content.replaceChildren();open.textContent='عرض الطلب';return;}
   open.disabled=true;
   try{
    const {data,status}=await api(path);
    if(!card.isConnected)return;
    if(!data){content.textContent='سبق اتخاذ قرار بشأن الطلب.';return;}
    open.textContent='طيّ الطلب';
    content.append(details('بيانات الأسرة',data.family,familyLabels));
    data.people.forEach((person,i)=>content.append(details(i?'الفرد '+(i+1):'رب الأسرة',person,personLabels)));
    const classification=node('select');classification.setAttribute('aria-label','تصنيف الأسرة');
    for(const key of ['','داخل المخيم','خارج المخيم'])classification.add(new Option(key||'اختر تصنيف الأسرة',key));
    const actions=node('div',null,'actions'),message=node('p',null,'muted');message.setAttribute('role','status');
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
