/* طلب تحديث بيانات أسرة برسالة نصية: سبب يكتبه المسؤول + رمز تحديث يُصدر للأسرة + الرابط القصير للنموذج، ثم فتح تطبيق الرسائل. */
import {$,btn,busy,toast,modal,copy,when} from './fx-ui.js?v=1';

export const SHORT_BASE='aboreiban.pages.dev';
const EXPIRY=[['24','يوم واحد'],['72','3 أيام'],['168','7 أيام']];

const digits=s=>String(s??'').replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/\D/g,'');
const clean=v=>String(v??'').trim().replace(/^\.+$/,'');
const female=v=>['أنثى','انثى'].includes(clean(v));

// رقم الجوال بصيغة يقبلها تطبيق الرسائل: 059xxxxxxx محلياً أو +970/+972 دولياً.
export function smsNumber(raw){
 const d=digits(raw);
 if(/^(970|972)5\d{8}$/.test(d))return '+'+d;
 if(/^00(970|972)5\d{8}$/.test(d))return '+'+d.slice(2);
 if(/^05\d{8}$/.test(d))return d;
 if(/^5\d{8}$/.test(d))return '0'+d;
 return '';
}
// iOS يستخدم "&body=" وأندرويد "?body=".
export function smsHref(number,body){
 const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 return 'sms:'+number+(ios?'&':'?')+'body='+encodeURIComponent(body);
}
// الاسم في الرسالة: الاسم الأول واسم العائلة فقط (مع البادئات المركبة مثل «عبد» و«أبو»).
const JOIN_FIRST=new Set(['عبد']),JOIN_LAST=new Set(['أبو','ابو','بن','بني','آل','أم','ام','بنت','ال']);
export function shortName(full){
 const w=clean(full).split(/\s+/).filter(Boolean);
 if(w.length<=2)return w.join(' ');
 let first=w[0],i=1;
 if(JOIN_FIRST.has(w[0])&&w.length>2){first=w[0]+' '+w[1];i=2}
 let last=w[w.length-1],j=w.length-1;
 if(j-1>=i&&JOIN_LAST.has(w[j-1])){last=w[j-1]+' '+last;j--}
 return j<=i?w.join(' '):first+' '+last;
}
const shortDate=t=>{const d=new Date(t);return d.getDate()+'/'+(d.getMonth()+1)};
// الصيغة الرسمية الثابتة؛ السبب يوضع كما كتبه المسؤول.
export function buildMessage({name,isFemale,reason,code,expiresAt}){
 const r=clean(reason).replace(/[.。،,؛;:\s]+$/,'');
 return [
  `${isFemale?'السيدة':'السيد'} ${shortName(name)||'رب الأسرة'} ${isFemale?'المحترمة':'المحترم'}،`,
  `نرجو تحديث بيانات أسرتكم بخصوص: ${r}.`,
  `${SHORT_BASE}/update`,
  `الرمز: ${code} (صالح حتى ${shortDate(expiresAt)})`,
  'إدارة مخيم أبو عريبان'
 ].join('\n');
}

export function open({familyId,rows,api}){
 const isHead=r=>['رب الأسرة','ربة الأسرة'].includes(clean(r['صلة القرابة']));
 const head=rows.find(isHead)||rows[0]||{};
 const name=clean(head['اسم رب الأسرة'])||clean(head['اسم الفرد']);
 const isFemale=female(head['الجنس'])||clean(head['صلة القرابة'])==='ربة الأسرة';
 const phones=[head['رقم الجوال'],head['رقم جوال بديل'],...rows.map(r=>r['رقم الجوال'])].map(smsNumber).filter(Boolean);

 const body=$('div',undefined,'fur');
 const who=$('p',`${name||'أسرة بدون اسم'} · هوية ${familyId}`,'fx-muted');
 const reasonLbl=$('label',undefined,'fur-field');
 const reason=$('textarea','','fx-input',{rows:'2',maxlength:'200',placeholder:'مثال: تغيير عنوان السكن','aria-label':'سبب طلب التحديث'});
 reasonLbl.append($('small','سبب التحديث (يُكتب في الرسالة كما هو)','fx-lbl'),reason);
 const row=$('div',undefined,'fur-row');
 const phoneLbl=$('label',undefined,'fur-field');
 const phone=$('input','','fx-input',{type:'tel',dir:'ltr',inputmode:'tel',placeholder:'059xxxxxxx','aria-label':'رقم الجوال'});
 phone.value=phones[0]||'';
 phoneLbl.append($('small','رقم الجوال','fx-lbl'),phone);
 const expLbl=$('label',undefined,'fur-field');
 const exp=$('select','','fx-select',{'aria-label':'صلاحية الرمز'});
 EXPIRY.forEach(([v,l])=>{const o=$('option',l);o.value=v;if(v==='168')o.selected=true;exp.append(o)});
 expLbl.append($('small','صلاحية الرمز','fx-lbl'),exp);
 row.append(phoneLbl,expLbl);
 const err=$('p','','fur-err');err.hidden=true;
 const history=$('div',undefined,'fur-hist');
 body.append(who,reasonLbl,row,err,history);

 const m=modal({title:'طلب تحديث بيانات',body});
 const fail=t=>{err.textContent=t;err.hidden=!t};
 reason.oninput=phone.oninput=()=>fail('');
 m.setActions([
  {label:'إلغاء',cls:'ghost'},
  {label:'إصدار الرمز وإنشاء الرسالة',cls:'primary',icon:'send',run:async b=>{
   const why=clean(reason.value);
   if(!why){fail('اكتب سبب التحديث.');reason.focus();return}
   const number=smsNumber(phone.value);
   if(!number){fail('أدخل رقم جوال صحيحاً، مثل 0599123456.');phone.focus();return}
   fail('');busy(b,true);
   try{
    const r=await api('/admin/family-updates?action=issue-code',{method:'POST',body:JSON.stringify({familyId,reason:why,expiryHours:Number(exp.value)})});
    preview(buildMessage({name,isFemale,reason:why,code:r.code,expiresAt:r.expiresAt}),number);
   }catch(e){fail(e.message||'تعذر إصدار رمز التحديث.');busy(b,false)}
  }}
 ]);
 setTimeout(()=>reason.focus(),60);

 // سجل آخر الطلبات المرسلة لهذه الأسرة، وحالة رمزها الحالي (إصدار رمز جديد يُلغي السابق).
 api('/admin/family-updates?action=family-requests&familyId='+encodeURIComponent(familyId),{method:'GET'}).then(r=>{
  if(!body.isConnected)return;
  const c=r.code,list=(r.requests||[]).slice(0,5);
  if(c&&c.status==='active'){
   const n=$('p',`للأسرة رمز ساري حتى ${when(c.expiresAt)}${c.useCount?` · استُخدم ${c.useCount}`:' · لم يُستخدم بعد'}. إصدار رمز جديد يُلغي الرمز السابق.`,'fx-muted sm');
   history.append(n);
  }
  if(!list.length)return;
  history.append($('small','طلبات سابقة','fx-lbl'));
  for(const l of list){
   const it=$('div',undefined,'fur-hist-item');
   it.append($('span',l.reason||'—'),$('small',`${when(l.createdAt)} · ${l.actor||''}`,'fx-muted'));
   history.append(it);
  }
 }).catch(()=>{});

 function preview(text,number){
  m.setTitle('الرسالة جاهزة');
  const pv=$('div',undefined,'fur');
  const to=$('p',`إلى: ${number}`,'fx-muted');to.dir='rtl';
  const ta=$('textarea','','fx-input fur-msg',{rows:'12','aria-label':'نص الرسالة'});ta.value=text;
  pv.append(to,ta,$('p','يمكنك تعديل النص قبل الإرسال. اضغط «فتح الرسائل» ثم «إرسال» في تطبيق الرسائل.','fx-muted sm'));
  body.replaceWith(pv);
  m.setActions([
   {label:'نسخ',cls:'ghost',icon:'copy',run:()=>copy(ta.value,'تم نسخ الرسالة')},
   {label:'فتح الرسائل',cls:'primary',icon:'send',run:(b,close)=>{location.href=smsHref(number,ta.value);toast('تم تجهيز الرسالة في تطبيق الرسائل','ok');setTimeout(close,400)}}
  ]);
 }
}
