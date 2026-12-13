/* واتساب الآلي — ربط البوت بالباركود، إعدادات الإشعارات، ومتابعة الصندوق الصادر والرسائل الواردة */
import {$,ic,btn,busy,when,ago,toast,modal,confirmBox,copy} from './fx-ui.js?v=1';

const STATUS={pending:['بالانتظار','p'],retry:['إعادة محاولة','w'],sending:['قيد الإرسال','p'],sent:['أُرسلت','ok'],failed:['فشلت','bad'],no_number:['لا يوجد رقم','bad'],no_whatsapp:['لا يوجد واتساب','bad'],expired:['انتهت صلاحيتها','bad'],cancelled:['أُلغيت','x'],optout:['الأسرة أوقفت الإشعارات','x']};
const KIND_ICON={support_created:'inbox',support_reply:'send',fund:'check',dist:'heart',test:'info'};
const KIND_LABEL={support_created:'استلام طلب دعم',support_reply:'رد طلب دعم',fund:'وصل مساهمة',dist:'إشعار توزيع',test:'رسالة تجريبية'};
const ZIP='https://github.com/eyad473/Moood/archive/refs/heads/main.zip';

export async function render(root,api){
 const S={d:null,filter:'all',tab:'outbox',timer:0};
 const wrap=$('div',undefined,'fx wa-root');
 const hero=$('div',undefined,'wa-hero');
 const kpis=$('div',undefined,'fx-kpis wa-kpis');
 const setup=$('section',undefined,'fx-sec wa-setup');
 const conf=$('section',undefined,'fx-sec');
 const tabs=$('div',undefined,'fx-tabs',{role:'tablist'});
 const pane=$('div',undefined,'fx-pane');
 wrap.append(hero,kpis,setup,conf,tabs,pane);root.replaceChildren(wrap);
 const alive=()=>document.body.contains(wrap);

 async function load(silent){
  try{S.d=await api('/wa/admin/status?status='+(S.filter==='all'?'':S.filter),{method:'GET'});draw()}
  catch(e){if(!silent){const d=$('div',undefined,'fx-empty err');d.append(ic('alert',28),$('p',e.code==='READ_ONLY'?'واتساب الآلي متاح من الحساب الرئيسي فقط.':(e.message||'تعذر التحميل')),btn('إعادة المحاولة','primary sm',()=>load(),'refresh'));root.replaceChildren(d)}}
  clearTimeout(S.timer);if(alive())S.timer=setTimeout(()=>load(true),['qr','connecting'].includes(S.d?.bot?.state)?4000:15000);
 }
 function draw(){drawHero();drawKpis();drawSetup();drawConf();drawTabs();drawPane()}

 function drawHero(){
  const b=S.d.bot||{},online=b.online,st=b.state;
  const tone=online&&st==='open'?'ok':online&&st==='qr'?'warn':'bad';
  hero.className='wa-hero '+tone;
  const left=$('div',undefined,'wa-hero-main');
  const cloud=S.d.cloud,isCloud=b.mode==='cloud';
  const title=online&&st==='open'?'واتساب مربوط ويعمل تلقائياً':online&&st==='qr'?'امسح الباركود لربط رقم الواتساب':online&&st==='connecting'?'جارٍ الاتصال بواتساب…':cloud&&(!b.at||isCloud)?'رقم الواتساب غير مربوط':b.at?'البوت غير متصل':'البوت لم يُشغَّل بعد';
  const sub=online&&st==='open'?`الرقم المربوط: +${b.me}${b.name?' · '+b.name:''}${isCloud?' · يعمل من خادم MOOD دون أي جهاز':' · على جهاز '+(b.host||'—')}`
   :online&&st==='qr'?'من هاتف رقم المخيم: افتح واتساب ← الإعدادات (أو ⋮) ← الأجهزة المرتبطة ← ربط جهاز، ثم وجّه الكاميرا نحو الباركود.'
   :online&&st==='connecting'?'لحظات وسيظهر الباركود أو تكتمل عملية الربط.'
   :cloud&&(!b.at||isCloud)?'اضغط «إظهار باركود الربط» وامسحه من هاتف رقم المخيم. لا يحتاج أي تثبيت أو جهاز إضافي.'
   :b.at?`آخر اتصال ${ago(b.at)}${b.host?' من جهاز '+b.host:''}. تأكد أن جهاز البوت يعمل ومتصل بالإنترنت؛ الرسائل تنتظر في الصندوق ولا تضيع.`:'اتبع خطوات التشغيل بالأسفل.';
  const dot=$('span',undefined,'wa-dot');
  const h=$('h3');h.append(dot,$('span',title));
  left.append(h,$('p',sub,'fx-muted'));
  if(b.error&&tone!=='ok')left.append($('p',b.error,'wa-err'));
  if(S.d.settings.paused){const p=$('div',undefined,'fx-note warn');p.append(ic('alert'),$('span','الإرسال متوقف مؤقتاً؛ الرسائل الجديدة تنتظر في الصندوق حتى تستأنف.'),btn('استئناف الإرسال','primary sm',()=>saveSettings({paused:false}),'check'));left.append(p)}
  const R=b.restriction;
  if(R&&R.active&&(!R.until||R.until>Date.now())){
   const end=R.until?new Intl.DateTimeFormat('ar-EG-u-nu-latn',{timeZone:'Asia/Gaza',weekday:'long',hour:'numeric',minute:'2-digit'}).format(new Date(R.until)):'';
   const p=$('div',undefined,'fx-note warn');
   p.append(ic('alert'),$('span',`واتساب يقيّد رقم المخيم مؤقتاً من بدء محادثات جديدة${end?' حتى '+end:''}. تصل الرسائل حالياً فقط للأسر التي سبق أن راسلت رقم المخيم، وباقي الرسائل تنتظر وتُرسل تلقائياً بعد رفع التقييد. لتجنّب التقييد: اطلب من الأسر إرسال أي رسالة لرقم المخيم مرة واحدة.`));
   left.append(p);
  }
  hero.replaceChildren(left);
  if(cloud){
   const acts=$('div',undefined,'wa-hero-acts');
   if(!(online&&['open','qr','connecting'].includes(st))||(!isCloud&&!(online&&st==='open')))acts.append(btn('إظهار باركود الربط','primary',cloudConnect,'link'));
   if(online&&st==='qr')acts.append(btn('باركود جديد','ghost sm',cloudConnect,'refresh'));
   if(isCloud&&b.me&&st==='open')acts.append(btn('فصل الرقم','ghost sm danger',cloudLogout,'ban'));
   if(acts.childNodes.length)left.append(acts);
  }
  if(online&&st==='qr'&&b.qr){const q=$('div',undefined,'wa-qr');q.append($('img','','',{src:b.qr,alt:'باركود ربط واتساب',width:'260',height:'260'}),$('small','يتجدد تلقائياً — امسحه خلال دقيقة','fx-muted sm'));hero.append(q)}
 }
 async function cloudConnect(e){
  const b=e?.currentTarget;busy(b,true);
  try{const r=await api('/wa/admin/action',{method:'POST',body:JSON.stringify({action:'cloudConnect'})});if(r.state==='open')toast('الرقم مربوط ويعمل','ok');await load(true)}
  catch(err){toast(err.message||'تعذر إظهار الباركود','error')}finally{busy(b,false)}
 }
 async function cloudLogout(e){
  if(!(await confirmBox({title:'فصل رقم الواتساب؟',text:'ستتوقف الإشعارات الآلية حتى تربط الرقم من جديد بمسح الباركود. الرسائل الجديدة تنتظر في الصندوق.',yes:'فصل الرقم',danger:true})))return;
  const b=e?.currentTarget;busy(b,true);
  try{await api('/wa/admin/action',{method:'POST',body:JSON.stringify({action:'cloudLogout'})});toast('تم فصل الرقم','ok');await load(true)}
  catch(err){toast(err.message||'تعذر فصل الرقم','error')}finally{busy(b,false)}
 }
 function drawKpis(){
  const c=S.d.counts||{},n=k=>k.reduce((a,x)=>a+(c[x]||0),0);
  const items=[['sent',S.d.sentToday,'أُرسلت اليوم','send','approved'],['open',n(['pending','retry','sending']),'بالانتظار','clock','reviewing'],['problem',n(['failed','no_number','no_whatsapp','expired']),'تحتاج متابعة','alert','rejected'],['all',n(Object.keys(STATUS)),'كل الرسائل','list','new'],['optout',S.d.optouts,'أوقفوا الإشعارات','ban','codes']];
  kpis.replaceChildren(...items.map(([f,v,l,i,k])=>{const b=$('button',undefined,'fx-kpi k-'+k,{type:'button'});const iw=$('span',undefined,'fx-kpi-ic');iw.append(ic(i,20));const t=$('span');t.append($('b',String(v??0)),$('small',l));b.append(iw,t);if(f!=='optout')b.onclick=()=>{S.filter=f==='sent'?'sent':f;S.tab='outbox';load()};return b}));
 }
 function drawSetup(){
  const b=S.d.bot||{};
  const done1=S.d.tokenSet,done2=!!b.at,done3=b.state==='open'&&b.online;
  setup.hidden=S.d.cloud?!setup.dataset.force:(done1&&done2&&done3&&!setup.dataset.force);
  const h=$('header');const iw=$('span',undefined,'fx-sec-ic');iw.append(ic('key',16));h.append(iw,$('h4','خطوات التشغيل'));
  if(done3)h.append(btn('إخفاء','link sm',()=>{delete setup.dataset.force;setup.hidden=true}));
  const ol=$('ol',undefined,'wa-steps');
  const step=(ok,title,body)=>{const li=$('li',undefined,ok?'done':'');li.append($('b',title));if(body)li.append(body);ol.append(li)};
  const t=$('div',undefined,'wa-step-body');
  t.append($('p','رمز سري يربط البوت بـ MOOD. إنشاء رمز جديد يُلغي الرمز السابق.','fx-muted sm'),btn(done1?'إنشاء رمز جديد':'إنشاء رمز الربط',done1?'ghost sm':'primary sm',newToken,'key'));
  step(done1,'١. إنشاء رمز ربط البوت',t);
  const r=$('div',undefined,'wa-step-body');
  r.append($('p','على كمبيوتر الإدارة (أو هاتف أندرويد عبر Termux) يبقى شغالاً ومتصلاً بالإنترنت:','fx-muted sm'));
  const ul=$('ul',undefined,'wa-ul');
  [['ثبّت Node.js (الإصدار 20 أو أحدث) من nodejs.org'],['نزّل ملفات المشروع وفك الضغط، وافتح مجلد ','wa-bot'],['على ويندوز: شغّل الملف ','start-windows.bat',' — وعلى أندرويد: ','bash start-android.sh'],['عند أول تشغيل الصق رمز الربط عندما يطلبه البرنامج']].forEach(parts=>{const li=$('li');parts.forEach((p,i)=>li.append(i%2?$('code',p):p));ul.append(li)});
  r.append(ul,btn('تنزيل ملفات المشروع (ZIP)','ghost sm',()=>window.open(ZIP,'_blank','noopener'),'link'));
  step(done2,'٢. تشغيل البوت على جهاز الإدارة',r);
  step(done3,'٣. مسح الباركود من واتساب الرقم المخصص للمخيم',$('p','يظهر الباركود في أعلى هذه الصفحة وفي نافذة البوت. يُنصح برقم مخصص للإشعارات وليس رقماً شخصياً.','fx-muted sm'));
  setup.replaceChildren(h,ol);
  if(S.d.cloud){const n=$('p','طريقة بديلة اختيارية: تشغيل البوت على جهاز خاص بدلاً من خادم MOOD. لا حاجة لها عادةً.','fx-muted sm');setup.insertBefore(n,ol)}
 }
 async function newToken(e){
  const b=e?.currentTarget;
  if(S.d.tokenSet&&!(await confirmBox({title:'إنشاء رمز جديد؟',text:'سيتوقف البوت الحالي عن العمل حتى تضع الرمز الجديد فيه (npm start -- --setup).',yes:'إنشاء رمز جديد',danger:true})))return;
  busy(b,true);
  try{const r=await api('/wa/admin/action',{method:'POST',body:JSON.stringify({action:'token'})});
   const box=$('div');const code=$('pre',r.token,'wa-token');box.append($('p','انسخ الرمز الآن والصقه في البوت عند أول تشغيل. لن يظهر مرة أخرى، ولا تشاركه مع أحد.','fx-muted'),code);
   modal({title:'رمز ربط البوت',body:box,actions:[{label:'نسخ الرمز',cls:'primary',icon:'copy',run:()=>copy(r.token,'تم نسخ رمز الربط')},{label:'إغلاق',cls:'ghost'}]});
   load(true);
  }catch(err){toast(err.message||'تعذر إنشاء الرمز','error')}finally{busy(b,false)}
 }
 function drawConf(){
  const s=S.d.settings;
  const h=$('header');const iw=$('span',undefined,'fx-sec-ic');iw.append(ic('edit',16));h.append(iw,$('h4','الإشعارات الآلية'));
  const grid=$('div',undefined,'wa-toggles');
  const desc={support_created:'عند تقديم طلب من بوابة الأهالي: «تم استلام طلبكم ورقمه …»',support_reply:'كل رد يُحفظ في صندوق الدعم، وعند الحل أو الرفض',fund:'عند تأكيد دفعة (كاشف التوزيعات، الإدارة، أو PalPay): الوصل كصورة مع نصه',dist:'عند تسجيل مساعدة لأسرة: نوعها وكميتها وتاريخها (التسجيل الجديد فقط، لا الاستيراد القديم)'};
  for(const [k,l] of Object.entries(S.d.kinds)){
   const lab=$('label',undefined,'wa-toggle');const cb=$('input','','',{type:'checkbox',role:'switch'});cb.checked=!!s.kinds[k];
   cb.onchange=()=>saveSettings({kinds:{...s.kinds,[k]:cb.checked}});
   const t=$('span');t.append($('b',l),$('small',desc[k]||''));lab.append(cb,t);grid.append(lab);
  }
  const extra=$('div',undefined,'wa-extra');
  const ar=$('label',undefined,'wa-toggle sm');const arc=$('input','','',{type:'checkbox',role:'switch'});arc.checked=s.autoReply;arc.onchange=()=>saveSettings({autoReply:arc.checked});const art=$('span');art.append($('b','الرد الآلي على الرسائل الواردة'),$('small','حالة الطلب عند إرسال رقمه، وتعريف بالخدمة مرة كل 12 ساعة'));ar.append(arc,art);
  const cap=$('label',undefined,'wa-field');cap.append($('span','الحد اليومي للرسائل'));const capI=$('input','','fx-input',{type:'number',min:'10',max:'2000',value:String(s.dailyCap)});capI.onchange=()=>saveSettings({dailyCap:Number(capI.value)});cap.append(capI);
  const pause=btn(s.paused?'استئناف الإرسال':'إيقاف الإرسال مؤقتاً',s.paused?'primary sm':'danger-soft sm',()=>saveSettings({paused:!s.paused}),s.paused?'check':'ban');
  const nc=$('label',undefined,'wa-field');nc.append($('span','حد المحادثات الجديدة يومياً'));const ncI=$('input','','fx-input',{type:'number',min:'1',max:'200',value:String(s.newChatCap||15)});ncI.onchange=()=>saveSettings({newChatCap:Number(ncI.value)});nc.append(ncI);
  extra.append(ar,cap,nc,pause);
  const n=S.d.newChats||{};
  const note=$('p',`إرسال بأسلوب بشري: الأسر التي سبق أن تواصلت مع رقم المخيم تصلها الرسائل فوراً. أما المحادثات الجديدة فتُرسل واحدة كل دقيقة إلى دقيقتين ونصف، بحد ${s.newChatCap||15} يومياً، ولا تُبدأ بين 10 مساءً و8 صباحاً. اليوم: ${n.count||0} محادثة جديدة.`,'fx-muted sm');
  conf.replaceChildren(h,grid,extra,note);
  if(S.d.cloud&&setup.hidden){const adv=btn('متقدم: تشغيل البوت على جهاز خاص','link sm',()=>{setup.dataset.force='1';drawSetup();setup.scrollIntoView({behavior:'smooth'})},'key');adv.classList.add('wa-adv');conf.append(adv)}
 }
 async function saveSettings(patch){
  try{const r=await api('/wa/admin/action',{method:'POST',body:JSON.stringify({action:'settings',...patch})});S.d.settings=r.settings;draw();toast('تم حفظ الإعدادات','ok')}
  catch(e){toast(e.message||'تعذر الحفظ','error');draw()}
 }
 function drawTabs(){
  const T=[['outbox','الصندوق الصادر','send'],['inbound','الرسائل الواردة','inbox'],['test','رسالة تجريبية','info']];
  tabs.replaceChildren(...T.map(([k,l,i])=>{const b=$('button',undefined,'fx-tab',{type:'button',role:'tab','aria-selected':String(S.tab===k)});b.append(ic(i,17),$('span',l));if(k==='inbound'&&S.d.inbound.length){const n=$('em',String(S.d.inbound.length),'fx-tab-n wa-n');b.append(n)}b.onclick=()=>{S.tab=k;drawTabs();drawPane()};return b}));
 }
 function drawPane(){
  if(S.tab==='outbox')return drawOutbox();
  if(S.tab==='inbound')return drawInbound();
  drawTest();
 }
 function drawOutbox(){
  const chips=$('div',undefined,'fx-chips');
  [['all','الكل'],['open','بالانتظار'],['sent','أُرسلت'],['problem','تحتاج متابعة'],['cancelled','أُلغيت']].forEach(([k,l])=>{const c=$('button',l,'fx-chip',{type:'button','aria-pressed':String(S.filter===k)});c.onclick=()=>{S.filter=k;load()};chips.append(c)});
  const tools=$('div',undefined,'wa-tools');tools.append(chips);
  if(S.filter==='problem'&&S.d.items.some(x=>['failed','expired'].includes(x.status)))tools.append(btn('إعادة إرسال الفاشلة','ghost sm',async e=>{busy(e.currentTarget,true);try{const r=await api('/wa/admin/action',{method:'POST',body:JSON.stringify({action:'retryAll'})});toast(`أُعيدت ${r.count} رسالة للانتظار`,'ok');load()}catch(err){toast(err.message,'error')}},'refresh'));
  const list=$('div',undefined,'fx-list');
  if(!S.d.items.length){const d=$('div',undefined,'fx-empty');d.append(ic('send',28),$('p',S.filter==='all'?'لا توجد رسائل بعد. فعّل الإشعارات وستظهر الرسائل هنا فور حدوثها.':'لا توجد رسائل في هذا التصنيف.'));list.append(d)}
  for(const x of S.d.items){
   const [sl,tone]=STATUS[x.status]||[x.status,'x'];
   const card=$('article',undefined,'wa-msg t-'+tone);
   const iw=$('span',undefined,'wa-msg-ic');iw.append(ic(KIND_ICON[x.kind]||'send',18));
   const main=$('div',undefined,'fx-grow');
   const t=$('div',undefined,'wa-msg-t');t.append($('b',x.familyName||KIND_LABEL[x.kind]||x.kind),$('span',sl,'wa-badge t-'+tone));
   const meta=$('div',undefined,'fx-req-meta');meta.append($('span',KIND_LABEL[x.kind]||x.kind));if(x.hasMedia)meta.append($('span','مع صورة الوصل'));
   meta.append($('span',x.status==='sent'?`إلى +${x.sentTo} · ${ago(x.sentAt)}`:ago(x.createdAt)));
   if(x.status==='sent')meta.append($('span',{4:'✓✓ قُرئت',3:'✓✓ وصلت لجهاز الأسرة',2:'✓ استلمها خادم واتساب'}[x.ack]||'بانتظار تأكيد واتساب','wa-ack a'+(x.ack||0)));if(x.attempts>1)meta.append($('span',`محاولات: ${x.attempts}`));
   main.append(t,meta);if(x.error&&x.status!=='sent')main.append($('p',x.error,'wa-err'));
   const det=$('details',undefined,'wa-det');det.append($('summary','نص الرسالة'),$('pre',x.text,'wa-pre'));main.append(det);
   const acts=$('div',undefined,'wa-acts');
   if(['failed','no_number','no_whatsapp','expired','retry','cancelled','optout'].includes(x.status))acts.append(btn('إعادة','ghost sm',e=>act('retry',x.id,e.currentTarget),'refresh'));
   if(['pending','retry','no_number'].includes(x.status))acts.append(btn('إلغاء','danger-soft sm',e=>act('cancel',x.id,e.currentTarget),'x'));
   card.append(iw,main,acts);list.append(card);
  }
  pane.replaceChildren(tools,list);
 }
 async function act(action,id,b){busy(b,true);try{await api('/wa/admin/action',{method:'POST',body:JSON.stringify({action,id})});toast(action==='retry'?'أُعيدت الرسالة للانتظار':'أُلغيت الرسالة','ok');load(true)}catch(e){toast(e.message,'error');busy(b,false)}}
 function drawInbound(){
  const list=$('div',undefined,'fx-list');
  list.append($('p','رسائل الأهالي إلى رقم البوت. هذا الرقم للإشعارات؛ تابع الرسائل المهمة من صندوق الدعم أو تواصل مع الأسرة مباشرة.','fx-muted sm'));
  if(!S.d.inbound.length){const d=$('div',undefined,'fx-empty');d.append(ic('inbox',28),$('p','لا توجد رسائل واردة.'));list.append(d)}
  for(const m of S.d.inbound){
   const card=$('article',undefined,'wa-msg t-p');
   const iw=$('span',undefined,'wa-msg-ic');iw.append(ic('user',18));
   const main=$('div',undefined,'fx-grow');
   const t=$('div',undefined,'wa-msg-t');t.append($('b',m.name||('+'+m.number)),$('span','+'+m.number,'fx-mono fx-muted sm'));
   main.append(t,$('p',m.text,'wa-in'),$('small',ago(m.createdAt),'fx-muted sm'));
   if(m.reply){const det=$('details',undefined,'wa-det');det.append($('summary','الرد الآلي'),$('pre',m.reply,'wa-pre'));main.append(det)}
   const acts=$('div',undefined,'wa-acts');acts.append(btn('ردّ يدوياً','ghost sm',()=>window.open('https://wa.me/'+m.number,'_blank','noopener'),'wa'));
   card.append(iw,main,acts);list.append(card);
  }
  pane.replaceChildren(list);
 }
 function drawTest(){
  const box=$('section',undefined,'fx-sec');const body=$('div',undefined,'wa-test');
  const num=$('input','','fx-input',{type:'tel',placeholder:'0599123456',dir:'ltr','aria-label':'رقم الجوال'});
  const txt=$('textarea','','fx-input',{rows:'3',placeholder:'نص الرسالة (اختياري)'});
  const send=btn('إرسال رسالة تجريبية','primary',async e=>{busy(e.currentTarget,true);try{await api('/wa/admin/action',{method:'POST',body:JSON.stringify({action:'test',number:num.value,text:txt.value})});toast('وُضعت الرسالة في الصندوق الصادر وسيرسلها البوت خلال ثوانٍ','ok');S.tab='outbox';S.filter='all';load()}catch(err){toast(err.message,'error')}finally{busy(e.currentTarget,false)}},'send');
  body.append($('p','للتأكد من أن البوت يرسل فعلاً. جرّبها على رقمك أولاً.','fx-muted sm'),num,txt,send);box.append(body);pane.replaceChildren(box);
 }

 await load();
}
