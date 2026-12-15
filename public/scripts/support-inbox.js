/* صندوق طلبات الدعم الفني — مساحة عمل الإدارة (نفس نظام fx لصفحتي طلبات الأسر) */
import {$,ic,btn,busy,empty,norm,initial,when,ago,ageHours,plural,toast,modal,confirmBox,copy} from './fx-ui.js?v=1';

const STATUSES=['جديد','قيد المراجعة','تم الرد','تم الحل','مرفوض'];
const SKEY={'جديد':'new','قيد المراجعة':'reviewing','تم الرد':'replied','تم الحل':'resolved','مرفوض':'rejected'};
const TYPES=['استفسار','شكوى','اقتراح','طلب تحديث بيانات','طلب مساعدة','طلب آخر'];
const PRIORITIES=['عادي','مهم','عاجل'];
const OPEN=s=>s==='جديد'||s==='قيد المراجعة';
const TEMPLATES=[
 ['استلام','تم استلام طلبكم وهو قيد المراجعة لدى إدارة المخيم، وسنوافيكم بالرد في أقرب وقت.'],
 ['تمت المعالجة','تمت معالجة طلبكم بنجاح. شكراً لتواصلكم مع إدارة المخيم.'],
 ['مراجعة الإدارة','يرجى مراجعة مكتب إدارة المخيم مع إحضار الهوية والمستندات اللازمة لاستكمال الطلب.'],
 ['بيانات ناقصة','نرجو تزويدنا بمعلومات إضافية أو توضيح أكثر حتى نتمكن من متابعة طلبكم.'],
 ['تحويل للجهة المختصة','تم تحويل طلبكم إلى الجهة المختصة للمتابعة، وسنبلغكم بأي مستجدات.'],
 ['خارج الاختصاص','نعتذر، الطلب خارج اختصاص إدارة المخيم حالياً. يمكنكم التواصل معنا لأي استفسار آخر.']
];
const BRAND={navy:'#0b3d6b',navy2:'#0f5a8f',green:'#23801f',red:'#8b1a1a',gold:'#f5b301',ink:'#13263b',muted:'#5b6f84',bg:'#f3f6fa',line:'#dfe6ee'};
const S_COLOR={'جديد':'#2563eb','قيد المراجعة':'#d97706','تم الرد':'#0e7490','تم الحل':'#059669','مرفوض':'#dc2626'};
const P_COLOR={'عادي':'#64748b','مهم':'#d97706','عاجل':'#dc2626'};

const fmtDate=new Intl.DateTimeFormat('ar-EG-u-nu-latn',{dateStyle:'medium',timeStyle:'short'});
const dt=v=>v?fmtDate.format(new Date(Number(v))):'—';
const digits=s=>String(s||'').replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\D/g,'');
function intlPhone(r){
 const w=digits(r.whatsapp);if(w.length>=9)return w.replace(/^00/,'');
 const p=digits(r.phone);if(p.length<9)return '';
 if(p.startsWith('970')||p.startsWith('972'))return p;
 return '970'+p.replace(/^0/,'');
}
const waUrl=(phone,text)=>(phone?'https://wa.me/'+phone:'https://wa.me/')+'?text='+encodeURIComponent(text);

/* ---------- نصوص المشاركة ---------- */
function shareText(r,o={}){
 const L=[];
 L.push('*مخيم أبو عريبان — طلب دعم فني*');
 L.push(`رقم الطلب: #${r.ticketNo}`);
 L.push(`النوع: ${r.requestType||'—'} · الأولوية: ${r.priority||'عادي'}`);
 L.push(`الحالة: ${r.status||'—'}`);
 L.push(`الأسرة: ${r.familyName||'—'}`);
 if(o.id&&r.familyId)L.push(`رقم الهوية: ${r.familyId}`);
 if(o.phone&&r.phone)L.push(`الجوال: ${r.phone}`);
 L.push(`تاريخ الإرسال: ${dt(r.createdAt)}`);
 L.push('────────────');
 L.push(`*الموضوع:* ${r.subject||'—'}`);
 L.push('*التفاصيل:*');L.push(r.message||'—');
 if(r.requestedChanges)L.push('*التعديلات المطلوبة:*',r.requestedChanges);
 if(o.reply!==false&&r.staffReply)L.push('────────────','*رد الإدارة:*',r.staffReply);
 if(o.reply!==false&&r.resolution)L.push('*الحل المتخذ:*',r.resolution);
 if(o.note&&r.internalNote)L.push('*ملاحظة داخلية:*',r.internalNote);
 if(r.attachments?.length)L.push(`المرفقات: ${r.attachments.length}`);
 L.push('────────────','إدارة مخيم أبو عريبان');
 return L.join('\n');
}
function familyReplyText(r){
 return `إدارة مخيم أبو عريبان\nبخصوص طلبكم رقم #${r.ticketNo}${r.subject?` («${r.subject}»)`:''}:\n\n${r.staffReply||''}${r.resolution&&r.status==='تم الحل'?`\n\nالإجراء المتخذ: ${r.resolution}`:''}\n\nحالة الطلب: ${r.status}\nيمكنكم متابعة الطلب من بوابة الأهالي برقم المتابعة.`;
}

/* ---------- صورة المشاركة (بهوية المخيم) ---------- */
let logoP=null;
function logo(){
 if(!logoP)logoP=new Promise(res=>{const i=new Image();i.onload=()=>res(i);i.onerror=()=>res(null);i.src='./assets/camp-logo.webp'});
 return logoP;
}
const FONT='"IBM Plex Sans Arabic",Cairo,Tahoma,sans-serif';
function wrap(ctx,text,maxW,maxLines){
 const out=[];
 for(const para of String(text||'').replace(/\r/g,'').split('\n')){
  const words=para.split(/\s+/).filter(Boolean);if(!words.length){out.push('');continue}
  let line='';
  for(const w of words){
   const test=line?line+' '+w:w;
   if(ctx.measureText(test).width<=maxW){line=test;continue}
   if(line)out.push(line);
   // كلمة أطول من السطر: تقسيم بالحروف
   if(ctx.measureText(w).width>maxW){let part='';for(const ch of w){if(ctx.measureText(part+ch).width>maxW){out.push(part);part=ch}else part+=ch}line=part}else line=w;
  }
  if(line)out.push(line);
 }
 while(out.length&&out[out.length-1]==='')out.pop();
 if(maxLines&&out.length>maxLines){const cut=out.slice(0,maxLines);cut[maxLines-1]=cut[maxLines-1].replace(/\s*\S*$/,'')+' …';return cut}
 return out;
}
function rr(ctx,x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath()}
async function ticketImage(r,o={}){
 try{await Promise.all(['400','600','700'].map(w=>document.fonts?.load(`${w} 30px "IBM Plex Sans Arabic"`,'طلب')))}catch{}
 const img=await logo();
 const W=1080,P=56,CW=W-P*2,IN=CW-64;
 const m=document.createElement('canvas').getContext('2d');
 const f=(w,s)=>`${w} ${s}px ${FONT}`;
 // ---- حساب التخطيط ----
 const blocks=[];
 const addBlock=(title,body,tone,max)=>{if(empty(body))return;m.font=f(400,30);blocks.push({title,lines:wrap(m,body,IN-8,max),tone})};
 m.font=f(700,40);const subj=wrap(m,r.subject||'بدون عنوان',IN,3);
 addBlock('تفاصيل الطلب',r.message,'plain',14);
 addBlock('التعديلات المطلوبة',r.requestedChanges,'plain',6);
 if(o.reply!==false){addBlock('رد إدارة المخيم',r.staffReply,'reply',10);addBlock('الحل المتخذ',r.resolution,'solve',8)}
 if(o.note)addBlock('ملاحظة داخلية',r.internalNote,'note',6);
 const HEAD=300,META=150,LH=48;
 let h=HEAD+40+META+28;
 const cardTop=h;let ch=40+subj.length*56+20;
 for(const b of blocks)ch+=24+44+b.lines.length*LH+(b.tone==='plain'?10:40);
 ch+=24;h+=ch+40+120;
 const c=document.createElement('canvas');c.width=W;c.height=Math.max(h,1080);
 const ctx=c.getContext('2d');ctx.direction='rtl';ctx.textBaseline='alphabetic';
 // خلفية
 ctx.fillStyle=BRAND.bg;ctx.fillRect(0,0,W,c.height);
 // ترويسة
 const g=ctx.createLinearGradient(0,0,W,HEAD);g.addColorStop(0,BRAND.navy2);g.addColorStop(1,BRAND.navy);
 ctx.fillStyle=g;ctx.fillRect(0,0,W,HEAD);
 ctx.globalAlpha=.07;ctx.fillStyle='#fff';for(let i=0;i<6;i++){ctx.beginPath();ctx.arc(140-i*10,HEAD+30,120+i*55,0,Math.PI*2);ctx.lineWidth=2;ctx.strokeStyle='#fff';ctx.stroke()}ctx.globalAlpha=1;
 // شريط الهوية
 const stripe=[BRAND.green,'#ffffff',BRAND.red,BRAND.gold];stripe.forEach((col,i)=>{ctx.fillStyle=col;ctx.fillRect(i*W/4,HEAD,W/4,10)});
 // الشعار
 const LX=W-P-150,LY=64;
 ctx.save();ctx.shadowColor='#00000040';ctx.shadowBlur=24;ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(LX+75,LY+75,82,0,Math.PI*2);ctx.fill();ctx.restore();
 if(img){ctx.save();ctx.beginPath();ctx.arc(LX+75,LY+75,78,0,Math.PI*2);ctx.clip();ctx.drawImage(img,330,10,880,950,LX+75-66,LY+75-71,132,143);ctx.restore()}
 ctx.textAlign='right';ctx.fillStyle='#fff';
 ctx.font=f(700,50);ctx.fillText('مخيم أبو عريبان',LX-30,128);
 ctx.font=f(500,30);ctx.globalAlpha=.88;ctx.fillText('إدارة المخيم · طلب دعم فني',LX-30,180);ctx.globalAlpha=1;
 ctx.font=f(400,24);ctx.globalAlpha=.75;ctx.fillText('صدر في '+dt(Date.now()),LX-30,226);ctx.globalAlpha=1;
 // رقم الطلب
 ctx.font=f(700,44);const tn='#'+r.ticketNo;const tw=ctx.measureText(tn).width+56;
 rr(ctx,P,96,tw,88,24);ctx.fillStyle='#ffffff1f';ctx.fill();ctx.strokeStyle='#ffffff66';ctx.lineWidth=2;ctx.stroke();
 ctx.fillStyle='#fff';ctx.textAlign='center';ctx.direction='ltr';ctx.fillText(tn,P+tw/2,156);ctx.direction='rtl';
 ctx.font=f(500,22);ctx.globalAlpha=.8;ctx.fillText('رقم المتابعة',P+tw/2,220);ctx.globalAlpha=1;
 // شريط البيانات
 let y=HEAD+40;
 const cells=[['الحالة',r.status||'—',S_COLOR[r.status]||BRAND.navy],['نوع الطلب',r.requestType||'—',BRAND.navy],['الأولوية',r.priority||'عادي',P_COLOR[r.priority]||BRAND.muted],['تاريخ الإرسال',dt(r.createdAt),BRAND.navy]];
 const cw=(CW-3*16)/4;
 cells.forEach(([k,v,col],i)=>{
  const x=W-P-(i+1)*cw-i*16;
  rr(ctx,x,y,cw,META-20,22);ctx.fillStyle='#fff';ctx.fill();ctx.strokeStyle=BRAND.line;ctx.lineWidth=2;ctx.stroke();
  ctx.fillStyle=col;rr(ctx,x+cw-10,y+24,6,META-68,3);ctx.fill();
  ctx.textAlign='right';ctx.fillStyle=BRAND.muted;ctx.font=f(500,22);ctx.fillText(k,x+cw-30,y+50);
  ctx.fillStyle=col;let fs=k==='تاريخ الإرسال'?22:32;ctx.font=f(700,fs);while(ctx.measureText(v).width>cw-44&&fs>16){fs--;ctx.font=f(700,fs)}
  ctx.fillText(v,x+cw-30,y+98);
 });
 // البطاقة الرئيسية
 y=cardTop;
 ctx.save();ctx.shadowColor='#0b2a4a1f';ctx.shadowBlur=30;ctx.shadowOffsetY=8;rr(ctx,P,y,CW,ch,30);ctx.fillStyle='#fff';ctx.fill();ctx.restore();
 const R=W-P-32;let yy=y+40;
 // الأسرة
 ctx.textAlign='right';ctx.fillStyle=BRAND.muted;ctx.font=f(500,24);
 const fam=['الأسرة: '+(r.familyName||'—')];if(o.id&&r.familyId)fam.push('الهوية: '+r.familyId);if(o.phone&&r.phone)fam.push('الجوال: '+r.phone);
 ctx.fillText(fam.join('   ·   '),R,yy+4);yy+=30;
 ctx.fillStyle=BRAND.ink;ctx.font=f(700,40);
 for(const l of subj){yy+=56;ctx.fillText(l,R,yy-10)}
 yy+=20;
 for(const b of blocks){
  yy+=24;
  const tone={reply:['#e8f6f8','#0e7490'],solve:['#e7f6ee','#059669'],note:['#fff6e5','#b45309'],plain:[null,BRAND.navy]}[b.tone];
  const bh=44+b.lines.length*LH+(b.tone==='plain'?10:40);
  if(tone[0]){rr(ctx,P+24,yy-6,CW-48,bh,20);ctx.fillStyle=tone[0];ctx.fill();ctx.fillStyle=tone[1];rr(ctx,W-P-30,yy+12,6,bh-36,3);ctx.fill()}
  else{ctx.strokeStyle=BRAND.line;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(P+32,yy-6);ctx.lineTo(W-P-32,yy-6);ctx.stroke()}
  const ix=tone[0]?R-24:R;
  ctx.fillStyle=tone[1];ctx.font=f(700,26);ctx.fillText(b.title,ix,yy+(tone[0]?34:30));
  ctx.fillStyle=BRAND.ink;ctx.font=f(400,30);
  let ly=yy+(tone[0]?34:30)+LH;for(const l of b.lines){ctx.fillText(l,ix,ly);ly+=LH}
  yy+=bh;
 }
 // التذييل
 const fy=c.height-92;
 ctx.fillStyle=BRAND.navy;ctx.fillRect(0,fy,W,92);
 stripe.forEach((col,i)=>{ctx.fillStyle=col;ctx.fillRect(i*W/4,fy,W/4,6)});
 ctx.fillStyle='#fff';ctx.textAlign='right';ctx.font=f(600,26);ctx.fillText('إدارة مخيم أبو عريبان',W-P,fy+58);
 
 return new Promise((res,rej)=>c.toBlob(b=>b?res(b):rej(new Error('تعذر إنشاء الصورة')),'image/png'));
}

/* ======================================================================= */
export async function render(root,api){
 const S={items:[],filter:'open',type:'',priority:'',query:'',sort:'newest',openTicket:null,loadedAt:0,lastNew:null};
 document.querySelectorAll('.fx-drawer.si,.fx-scrim.si').forEach(n=>n.remove());
 const wrapEl=$('div',undefined,'fx si-root');

 /* ---- الترويسة ---- */
 const kpis=$('div',undefined,'fx-kpis');
 const sla=$('div',undefined,'fx-sla');sla.hidden=true;
 const linkRow=$('div',undefined,'fx-linkrow');
 const stamp=$('span','','fx-stamp');
 const refreshBtn=btn('تحديث','ghost sm',async()=>{busy(refreshBtn,true);await load(true,true);busy(refreshBtn,false)},'refresh');
 const exportBtn=btn('تصدير CSV','ghost sm',exportCsv,'list');
 linkRow.append(stamp,exportBtn,refreshBtn);
 const top=$('div',undefined,'fx-top');top.append(kpis,sla,linkRow);

 /* ---- أدوات ---- */
 const tools=$('div',undefined,'fx-tools');
 const sBox=$('label',undefined,'fx-search');const search=$('input','','',{type:'search',placeholder:'ابحث برقم الطلب أو الاسم أو الهوية أو الجوال أو نص الطلب','aria-label':'بحث في طلبات الدعم'});sBox.append(ic('search'),search);
 const mkSel=(label,opts,val,on)=>{const s=$('select','','fx-select',{'aria-label':label});opts.forEach(([v,l])=>{const o=$('option',l);o.value=v;s.append(o)});s.value=val;s.onchange=()=>on(s.value);return s};
 const typeSel=mkSel('نوع الطلب',[['','كل الأنواع'],...TYPES.map(t=>[t,t])],'',v=>{S.type=v;drawList()});
 const prioSel=mkSel('الأولوية',[['','كل الأولويات'],...PRIORITIES.map(t=>[t,t])],'',v=>{S.priority=v;drawList()});
 const sortSel=mkSel('ترتيب',[['newest','الأحدث أولاً'],['priority','العاجل ثم الأقدم'],['oldest','الأقدم أولاً'],['updated','آخر تحديث']],S.sort,v=>{S.sort=v;drawList()});
 tools.append(sBox,typeSel,prioSel,sortSel);
 const chips=$('div',undefined,'fx-chips',{role:'group','aria-label':'تصفية حسب الحالة'});
 const FILTERS=[['open','بانتظار المعالجة'],...STATUSES.map(s=>[s,s]),['all','الكل']];
 const chipEls={};FILTERS.forEach(([k,l])=>{const c=$('button',undefined,'fx-chip',{type:'button','aria-pressed':'false'});c.append($('span',l),$('b','0'));c.onclick=()=>{S.filter=k;drawList()};chipEls[k]=c;chips.append(c)});
 const listEl=$('div',undefined,'fx-list',{'aria-live':'polite'});
 wrapEl.append(top,tools,chips,listEl);
 root.replaceChildren(wrapEl);
 let st;search.oninput=()=>{clearTimeout(st);st=setTimeout(()=>{S.query=norm(search.value);drawList()},120)};
 const skeleton=n=>Array.from({length:n},()=>$('div',undefined,'fx-skel'));
 function errorBox(msg,retry){const d=$('div',undefined,'fx-empty err');d.append(ic('alert',28),$('p',msg));if(retry)d.append(btn('إعادة المحاولة','primary sm',retry,'refresh'));return d}

 async function load(silent,manual){
  if(!silent)listEl.replaceChildren(...skeleton(4));
  try{
   const r=await api('/support/list?limit=1000',{method:'GET'});
   if(!Array.isArray(r.items))throw new Error('استجابة الطلبات غير صالحة');
   const before=S.openTicket?S.items.find(x=>x.ticketNo===S.openTicket)?.updatedAt:null;
   S.items=r.items;S.loadedAt=Date.now();
   const nNew=S.items.filter(x=>x.status==='جديد').length;
   if(silent&&!manual&&S.lastNew!=null&&nNew>S.lastNew)toast(plural(nNew-S.lastNew,'وصل طلب دعم جديد','وصل طلبان جديدان','طلبات جديدة','طلباً جديداً'),'ok');
   S.lastNew=nNew;syncTypes();drawKpis();drawList();
   try{window.__abuSupportSeen?.(S.items.filter(x=>x.status==='جديد').map(x=>String(x.ticketNo)))}catch{}
   if(S.openTicket){const now=S.items.find(x=>x.ticketNo===S.openTicket);if(!now)closeDrawer(true);else if(now.updatedAt!==before&&!dirty())drawAll();else drawHead(now)}
  }catch(e){
   if(!silent||!S.items.length)listEl.replaceChildren(errorBox(e.code==='READ_ONLY'?'صندوق الدعم الفني متاح من الحساب الرئيسي فقط.':(e.message||'تعذر تحميل الطلبات'),()=>load()));
   else if(manual)toast(e.message||'تعذر التحديث','error');
  }
 }

 function syncTypes(){
  const all=[...new Set([...TYPES,...S.items.map(x=>x.requestType).filter(Boolean)])];
  if(all.length===typeSel.options.length-1)return;
  const v=typeSel.value;typeSel.replaceChildren(...[['','كل الأنواع'],...all.map(t=>[t,t])].map(([val,l])=>{const o=$('option',l);o.value=val;return o}));typeSel.value=v;
 }
 function drawKpis(){
  const c=s=>S.items.filter(x=>x.status===s).length;
  const items=[['جديد','new','طلبات جديدة','inbox'],['قيد المراجعة','reviewing','قيد المراجعة','eye'],['تم الرد','replied','تم الرد','send'],['تم الحل','approved','تم الحل','check'],['مرفوض','rejected','مرفوضة','ban']];
  kpis.replaceChildren(...items.map(([s,k,l,i])=>{
   const b=$('button',undefined,'fx-kpi k-'+k,{type:'button'});
   const iw=$('span',undefined,'fx-kpi-ic');iw.append(ic(i,20));
   const t=$('span');t.append($('b',String(c(s))),$('small',l));b.append(iw,t);
   b.onclick=()=>{S.filter=s;drawList()};b.setAttribute('aria-label',l+': '+c(s));return b;
  }));
  const pend=S.items.filter(x=>OPEN(x.status));
  sla.hidden=false;
  if(pend.length){
   const oldest=pend.reduce((a,b)=>a.createdAt<b.createdAt?a:b);
   const h=ageHours(oldest.createdAt),late=pend.filter(x=>ageHours(x.createdAt)>48).length,urgent=pend.filter(x=>x.priority==='عاجل').length;
   sla.className='fx-sla '+(h>72||urgent?'bad':h>24?'warn':'ok');
   sla.replaceChildren(ic(urgent?'alert':'clock'),$('span',`${plural(pend.length,'طلب واحد','طلبان','طلبات','طلباً')} بانتظار المعالجة · الأقدم وصل ${ago(oldest.createdAt)}`+(late?` · ${plural(late,'طلب','طلبان','طلبات','طلباً')} تجاوز 48 ساعة`:'')+(urgent?` · ${urgent} عاجل`:'')));
   sla.append(btn('افتح الأقدم','link sm',()=>openDrawer(oldest.ticketNo)));
  }else{sla.className='fx-sla ok';sla.replaceChildren(ic('check'),$('span','لا توجد طلبات دعم بانتظار المعالجة.'))}
  stamp.textContent=S.loadedAt?'آخر تحديث '+ago(S.loadedAt):'';
 }

 function filtered(){
  let list=S.items.filter(x=>S.filter==='all'||(S.filter==='open'?OPEN(x.status):x.status===S.filter));
  if(S.type)list=list.filter(x=>x.requestType===S.type);
  if(S.priority)list=list.filter(x=>(x.priority||'عادي')===S.priority);
  const q=S.query;
  if(q){const qd=digits(q);list=list.filter(x=>norm([x.ticketNo,x.familyName,x.familyId,x.phone,x.subject,x.message,x.requestedChanges,x.requestType,x.staffReply,x.resolution].join(' ')).includes(q)||(qd.length>=3&&(digits(x.phone).includes(qd)||digits(x.familyId).includes(qd)||String(x.ticketNo).includes(qd))))}
  const pr=x=>({'عاجل':0,'مهم':1}[x.priority]??2);
  const sorts={newest:(a,b)=>b.createdAt-a.createdAt,oldest:(a,b)=>a.createdAt-b.createdAt,updated:(a,b)=>b.updatedAt-a.updatedAt,
   priority:(a,b)=>Number(OPEN(b.status))-Number(OPEN(a.status))||pr(a)-pr(b)||(OPEN(a.status)?a.createdAt-b.createdAt:b.updatedAt-a.updatedAt)};
  return list.sort(sorts[S.sort]||sorts.newest);
 }
 function drawList(){
  FILTERS.forEach(([k])=>{
   const n=k==='all'?S.items.length:k==='open'?S.items.filter(x=>OPEN(x.status)).length:S.items.filter(x=>x.status===k).length;
   chipEls[k].querySelector('b').textContent=n;chipEls[k].setAttribute('aria-pressed',String(S.filter===k));
  });
  const list=filtered();
  if(!list.length){
   const narrowed=S.filter!=='all'||S.query||S.type||S.priority;
   const d=$('div',undefined,'fx-empty');d.append(ic(S.query?'search':'inbox',30),$('p',S.query?'لا توجد نتائج مطابقة للبحث.':S.filter==='open'?'لا توجد طلبات بانتظار المعالجة حالياً.':'لا توجد طلبات في هذا التصنيف.'));
   if(narrowed)d.append(btn('عرض كل الطلبات','ghost sm',()=>{S.filter='all';S.query='';S.type='';S.priority='';search.value='';typeSel.value='';prioSel.value='';drawList()}));
   listEl.replaceChildren(d);return;
  }
  listEl.replaceChildren(...list.map(rowCard));
 }
 function badge(status){return $('span',status||'—','fx-badge si-b-'+(SKEY[status]||'x'))}
 function prioTag(p){return p&&p!=='عادي'?$('span',p,'fx-tag si-p-'+(p==='عاجل'?'u':'i')):null}
 function rowCard(x){
  const pend=OPEN(x.status),h=ageHours(x.createdAt);
  const card=$('button',undefined,'fx-req si-s-'+(SKEY[x.status]||'x')+(S.openTicket===x.ticketNo?' is-open':''),{type:'button','data-ticket':x.ticketNo});
  const av=$('span',initial(x.familyName),'fx-av');
  const main=$('span',undefined,'fx-req-main');
  const t=$('span',undefined,'fx-req-title');t.append($('strong',x.familyName||'أسرة بدون اسم'),badge(x.status));const pt=prioTag(x.priority);if(pt)t.append(pt);
  const subj=$('span',x.subject||'بدون عنوان','si-subj');
  const meta=$('span',undefined,'fx-req-meta');
  meta.append($('span','#'+x.ticketNo,'fx-mono'),$('span',x.requestType||'طلب'));
  const tm=$('span',ago(x.createdAt),pend&&h>72?'fx-late bad':pend&&h>24?'fx-late warn':'');tm.title=dt(x.createdAt);meta.append(tm);
  const tags=$('span',undefined,'fx-req-tags');
  if(x.attachments?.length){const a=$('span',undefined,'fx-tag');a.append(ic('link',12),`${x.attachments.length} مرفق`);tags.append(a)}
  if(x.confidential)tags.append($('span','سرّي','fx-tag si-p-u',{title:'أرسلته الأسرة بسرية: لا تشارك اسمها خارج الإدارة'}));
  const fam=(x.messages||[]).filter(m=>m.author==='family');
  if(fam.length)tags.append($('span',fam.length===1?'ردّ من الأسرة':fam.length+' ردود من الأسرة','fx-tag si-t-ok'));
  if(x.staffReply)tags.append($('span','يوجد رد','fx-tag t-u'));
  if(x.resolution)tags.append($('span','موثّق الحل','fx-tag si-t-ok'));
  if(x.handledBy&&!pend)tags.append($('span','بواسطة '+x.handledBy,'fx-tag'));
  main.append(t,subj,meta);if(tags.childElementCount)main.append(tags);
  const go=ic('chevL',18);go.classList.add('fx-go');
  card.append(av,main,go);card.onclick=()=>openDrawer(x.ticketNo);
  return card;
 }

 /* ================= لوحة التفاصيل ================= */
 const drawer=$('aside',undefined,'fx-drawer si',{role:'dialog','aria-modal':'true','aria-label':'تفاصيل طلب الدعم'});
 const scrim=$('div',undefined,'fx-scrim si');
 const dHead=$('div',undefined,'fx-d-head'),dBody=$('div',undefined,'fx-d-body'),dFoot=$('div',undefined,'fx-d-foot');
 drawer.append(dHead,dBody,dFoot);drawer.hidden=scrim.hidden=true;document.body.append(scrim,drawer);
 let lastFocus=null,F=null,saving=false;
 const cur=()=>S.items.find(x=>x.ticketNo===S.openTicket);
 function dirty(){
  if(!F)return false;const r=cur();if(!r)return false;
  return F.status!==r.status||F.priority!==(r.priority||'عادي')||F.reply.value!==(r.staffReply||'')||F.resolution.value!==(r.resolution||'')||F.note.value!==(r.internalNote||'');
 }
 async function guard(){if(!dirty())return true;return confirmBox({title:'تغييرات غير محفوظة',text:'لديك تعديلات على هذا الطلب لم تُحفظ. هل تريد تجاهلها؟',yes:'تجاهل التعديلات',no:'متابعة التحرير',danger:true})}
 async function closeDrawer(force){
  if(!force&&!(await guard()))return;
  drawer.classList.remove('show');scrim.classList.remove('show');S.openTicket=null;F=null;
  setTimeout(()=>{if(!S.openTicket)drawer.hidden=scrim.hidden=true},250);
  document.removeEventListener('keydown',dKeys);lastFocus?.focus?.();
  listEl.querySelectorAll('.is-open').forEach(n=>n.classList.remove('is-open'));
 }
 scrim.onclick=()=>closeDrawer();
 function dKeys(e){
  if(!document.body.contains(drawer)){document.removeEventListener('keydown',dKeys);return}
  if(document.querySelector('.fx-overlay'))return;
  if(e.key==='Escape')closeDrawer();
  if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();save()}
  if(e.target.matches('input,textarea,select'))return;
  if(e.key==='j')step(1);if(e.key==='k')step(-1);
 }
 async function step(d){const l=filtered(),i=l.findIndex(x=>x.ticketNo===S.openTicket);const n=l[i+d];if(n&&await guard())openDrawer(n.ticketNo,true)}
 async function openDrawer(ticket,skipGuard){
  if(S.openTicket&&S.openTicket!==ticket&&!skipGuard&&!(await guard()))return;
  if(!drawer.classList.contains('show'))lastFocus=document.activeElement;
  S.openTicket=ticket;
  listEl.querySelectorAll('.fx-req').forEach(n=>n.classList.toggle('is-open',n.dataset.ticket===ticket));
  drawer.hidden=scrim.hidden=false;requestAnimationFrame(()=>{drawer.classList.add('show');scrim.classList.add('show')});
  document.removeEventListener('keydown',dKeys);document.addEventListener('keydown',dKeys);
  drawAll();dHead.querySelector('.fx-close')?.focus();
 }
 function drawAll(){const r=cur();if(!r)return;drawHead(r);drawBody(r);drawFoot(r);loadEvents(r)}

 function drawHead(r){
  const list=filtered(),i=list.findIndex(x=>x.ticketNo===r.ticketNo);
  const nav=$('div',undefined,'fx-d-nav');
  const prev=btn('','icon',()=>step(-1),'chevR');prev.disabled=i<=0;prev.setAttribute('aria-label','الطلب السابق');prev.title='السابق (K)';
  const next=btn('','icon',()=>step(1),'chevL');next.disabled=i<0||i>=list.length-1;next.setAttribute('aria-label','الطلب التالي');next.title='التالي (J)';
  const close=btn('','icon fx-close',()=>closeDrawer(),'x');close.setAttribute('aria-label','إغلاق');
  nav.append(close,$('span',undefined,'fx-grow'),$('span',i>=0?`${i+1} من ${list.length}`:'','fx-muted sm'),prev,next);
  const id=$('div',undefined,'fx-d-id');id.append($('span',initial(r.familyName),'fx-av lg'));
  const t=$('div',undefined,'fx-grow');
  const h=$('h3');h.append($('span',r.familyName||'أسرة'),badge(r.status));const pt=prioTag(r.priority);if(pt)h.append(pt);
  const meta=$('div',undefined,'fx-d-meta');
  const ref=$('button',undefined,'fx-refchip',{type:'button',title:'نسخ رقم الطلب'});ref.append($('span','#'+r.ticketNo,'fx-mono'),ic('copy',14));ref.onclick=()=>copy(String(r.ticketNo),'تم نسخ رقم الطلب');
  meta.append(ref,$('span',r.requestType||'طلب'),$('span','هوية '+(r.familyId||'—')));
  t.append(h,meta);id.append(t);dHead.replaceChildren(nav,id);
 }
 function section(title,icon,cls,extra){
  const s=$('section',undefined,'fx-sec '+(cls||''));
  const h=$('header');const iw=$('span',undefined,'fx-sec-ic');iw.append(ic(icon,16));h.append(iw,$('h4',title));if(extra)h.append(extra);
  s.append(h);return s;
 }
 function timeline(r){
  const ol=$('ol',undefined,'fx-tl si-tl');
  const add=(cls,title,sub)=>{const li=$('li',undefined,cls);li.append($('i'),$('b',title),$('small',sub));ol.append(li)};
  add('done','الاستلام',dt(r.createdAt));
  add(r.status==='جديد'?'cur':'done','المراجعة',r.status==='جديد'?'لم تبدأ بعد':r.status==='قيد المراجعة'?'جارية الآن':'تمت');
  add(r.staffReply?'done':r.status==='قيد المراجعة'?'cur':'','الرد على الأسرة',r.staffReply?(r.repliedAt?dt(r.repliedAt):'تم'):'لم يُرسل بعد');
  if(r.status==='تم الحل')add('done ok','الإغلاق: تم الحل',r.resolvedAt?dt(r.resolvedAt):'تم');
  else if(r.status==='مرفوض')add('done bad','الإغلاق: مرفوض',dt(r.updatedAt));
  else add(r.status==='تم الرد'?'cur':'','الإغلاق','بانتظار الحل');
  return ol;
 }
 function textBlock(label,value){const d=$('div',undefined,'si-text');d.append($('small',label),$('p',value||'—'));return d}
 function drawBody(r){
  const nodes=[timeline(r)];
  if(r.status==='جديد'){
   const n=$('div',undefined,'fx-note');n.append(ic('info'),$('span','طلب جديد لم تبدأ مراجعته. ابدأ المراجعة ليظهر للأسرة أن طلبها قيد المتابعة.'));
   n.append(btn('بدء المراجعة','primary sm',async b=>{setStatus('قيد المراجعة');await save(b.currentTarget||b.target)},'eye'));nodes.push(n);
  }
  // الطلب
  const sReq=section('تفاصيل الطلب','inbox');
  const body=$('div',undefined,'si-req');
  body.append($('h5',r.subject||'بدون عنوان','si-req-subj'),$('p',r.message||'—','si-req-msg'));
  if(r.requestedChanges)body.append(textBlock('التعديلات المطلوبة',r.requestedChanges));
  const meta=$('div',undefined,'fx-kv');
  [['تاريخ الإرسال',dt(r.createdAt)],['آخر تحديث',dt(r.updatedAt)],['نوع الطلب',r.requestType||'—'],['آخر من عالج',r.handledBy||'—']].forEach(([k,v])=>{const d=$('div');d.append($('small',k),$('b',v));meta.append(d)});
  sReq.append(body,meta);nodes.push(sReq);
  if(r.confidential){const n=$('div',undefined,'fx-note');n.append(ic('info'),$('span','طلب سرّي: أرسلته الأسرة على أن اسمها يصل لإدارة المخيم فقط. لا تشارك اسم الأسرة أو تفاصيل الطلب مع أي جهة أخرى.'));nodes.push(n)}
  if(r.messages?.length){
   const sMsg=section('المحادثة مع الأسرة','inbox','',$('span',String(r.messages.length),'fx-count'));
   const th=$('div',undefined,'si-thread');
   r.messages.forEach(m=>{
    const mine=m.author==='staff';
    const b=$('div',undefined,'si-msg '+(mine?'si-msg-staff':'si-msg-family'));
    b.append($('small',(mine?'الإدارة'+(m.actor?' · '+m.actor:''):'الأسرة')+' · '+dt(m.createdAt),'fx-muted sm'),$('p',m.body));
    if(m.attachments?.length)b.append($('small','مرفقات: '+m.attachments.map(f=>f.name).join('، '),'fx-muted sm'));
    th.append(b);
   });
   sMsg.append(th);nodes.push(sMsg);
  }
  // الأسرة
  const sFam=section('بيانات صاحب الطلب','user');
  const kv=$('div',undefined,'fx-kv');
  [['اسم رب الأسرة',r.familyName||'—'],['رقم الهوية',r.familyId||'—'],['رقم الجوال',r.phone||'—'],['واتساب الأسرة',r.whatsapp||'غير مسجل']].forEach(([k,v])=>{const d=$('div');d.append($('small',k),$('b',v,/رقم|واتساب/.test(k)?'fx-mono':''));kv.append(d)});
  const acts=$('div',undefined,'si-acts');
  const phone=intlPhone(r);
  if(r.phone){const call=btn('اتصال','ghost sm',()=>{location.href='tel:'+digits(r.phone)},'phone');acts.append(call)}
  if(phone)acts.append(btn('محادثة واتساب','ghost sm',()=>window.open(waUrl(phone,''),'_blank','noopener'),'wa'));
  acts.append(btn('نسخ الهوية','ghost sm',()=>copy(String(r.familyId||''),'تم نسخ رقم الهوية'),'copy'));
  sFam.append(kv,acts);nodes.push(sFam);
  // المرفقات
  if(r.attachments?.length){
   const sAtt=section('المرفقات','link','',$('span',String(r.attachments.length),'fx-count'));
   const lst=$('div',undefined,'si-files');
   r.attachments.forEach(f=>{
    const row=$('div',undefined,'si-file');
    const isImg=/^image\//.test(f.type||''),isPdf=/pdf/.test(f.type||'');
    const iw=$('span',isImg?'IMG':isPdf?'PDF':'DOC','si-file-ic');
    const nm=$('div',undefined,'fx-grow');nm.append($('b',f.name||'مرفق'),$('small',Math.max(1,Math.ceil((Number(f.size)||0)/1024))+' KB'+(f.fromReply?' · من ردّ الأسرة':''),'fx-muted sm'));
    row.append(iw,nm);
    if(isImg||isPdf)row.append(btn('معاينة','ghost sm',e=>attachment(f,'view',e.currentTarget),'eye'));
    row.append(btn('تنزيل','ghost sm',e=>attachment(f,'download',e.currentTarget),'copy'));
    lst.append(row);
   });
   sAtt.append(lst);nodes.push(sAtt);
  }
  // المعالجة
  nodes.push(workForm(r));
  // السجل
  const sLog=section('سجل الإجراءات','clock');const logBody=$('div',undefined,'si-log');logBody.append($('p','جارٍ تحميل السجل…','fx-muted sm'));sLog.append(logBody);sLog.dataset.log='1';nodes.push(sLog);
  dBody.replaceChildren(...nodes);dBody.scrollTop=0;
 }
 function workForm(r){
  const s=section('المعالجة والرد','edit','si-work');
  const box=$('div',undefined,'si-form');
  F={status:r.status,priority:r.priority||'عادي'};
  // الحالة
  const stWrap=$('div',undefined,'si-field');stWrap.append($('label','حالة الطلب'));
  const seg=$('div',undefined,'si-seg',{role:'radiogroup','aria-label':'حالة الطلب'});
  F.seg={};STATUSES.forEach(st=>{const b=$('button',st,'si-seg-b si-sg-'+SKEY[st],{type:'button',role:'radio'});b.onclick=()=>setStatus(st);F.seg[st]=b;seg.append(b)});
  stWrap.append(seg);
  // الأولوية
  const prWrap=$('div',undefined,'si-field');prWrap.append($('label','الأولوية'));
  const pseg=$('div',undefined,'si-seg sm',{role:'radiogroup','aria-label':'الأولوية'});
  F.pseg={};PRIORITIES.forEach(p=>{const b=$('button',p,'si-seg-b si-pg-'+(p==='عاجل'?'u':p==='مهم'?'i':'n'),{type:'button',role:'radio'});b.onclick=()=>{F.priority=p;paintSeg();onChange()};F.pseg[p]=b;pseg.append(b)});
  prWrap.append(pseg);
  // الرد
  const rWrap=$('div',undefined,'si-field');
  const rl=$('label','رد الإدارة للأسرة');rl.append($('span','يظهر للأسرة في بوابة الأهالي','si-hint'));
  const tpl=$('div',undefined,'si-tpl');
  TEMPLATES.forEach(([k,v])=>{const c=$('button',k,'fx-chip',{type:'button',title:v});c.onclick=()=>{const t=F.reply;t.value=t.value.trim()?t.value.trim()+'\n'+v:v;onChange();t.focus()};tpl.append(c)});
  F.reply=$('textarea','', 'fx-input',{rows:'4',maxlength:'3000',placeholder:'اكتب رداً واضحاً للأسرة…','aria-label':'رد الإدارة'});F.reply.value=r.staffReply||'';
  F.rCount=$('small','','si-count');
  rWrap.append(rl,tpl,F.reply,F.rCount);
  // الحل
  const sWrap=$('div',undefined,'si-field');
  const sl=$('label','الحل / الإجراء المتخذ');sl.append($('span','للتوثيق الإداري','si-hint'));
  F.resolution=$('textarea','','fx-input',{rows:'3',maxlength:'3000',placeholder:'مثال: تم إصلاح نقطة المياه بالتنسيق مع فريق الصيانة يوم …','aria-label':'الحل المتخذ'});F.resolution.value=r.resolution||'';
  sWrap.append(sl,F.resolution);
  // ملاحظة
  const nWrap=$('div',undefined,'si-field');
  const nl=$('label','ملاحظة داخلية');nl.append($('span','لا تظهر للأسرة','si-hint'));
  F.note=$('textarea','','fx-input',{rows:'2',maxlength:'3000',placeholder:'ملاحظات فريق الإدارة (اختياري)','aria-label':'ملاحظة داخلية'});F.note.value=r.internalNote||'';
  nWrap.append(nl,F.note);
  F.err=$('p','','fx-err',{role:'alert'});
  F.stateMsg=$('div',undefined,'si-dirty');
  box.append(stWrap,prWrap,rWrap,sWrap,nWrap,F.err,F.stateMsg);
  [F.reply,F.resolution,F.note].forEach(t=>t.addEventListener('input',onChange));
  s.append(box);paintSeg();onChange();
  return s;
 }
 function paintSeg(){
  if(!F)return;
  for(const [k,b] of Object.entries(F.seg)){b.setAttribute('aria-checked',String(F.status===k));b.classList.toggle('on',F.status===k)}
  for(const [k,b] of Object.entries(F.pseg)){b.setAttribute('aria-checked',String(F.priority===k));b.classList.toggle('on',F.priority===k)}
 }
 function setStatus(s){if(!F)return;F.status=s;paintSeg();onChange()}
 function validate(){
  if(!F)return '';const reply=F.reply.value.trim(),res=F.resolution.value.trim();
  if(F.status==='تم الرد'&&reply.length<2)return 'اكتب الرد الذي سيظهر للأسرة قبل اختيار «تم الرد».';
  if(F.status==='مرفوض'&&reply.length<2)return 'اكتب سبب الرفض للأسرة في خانة الرد.';
  if(F.status==='تم الحل'&&res.length<2&&reply.length<2)return 'وثّق الحل المتخذ أو اكتب رداً للأسرة قبل الإغلاق.';
  return '';
 }
 function onChange(){
  if(!F)return;
  F.rCount.textContent=F.reply.value.length+' من 3000 حرف';
  const d=dirty(),err=validate();
  F.err.textContent=d?err:'';
  F.stateMsg.className='si-dirty'+(d?' on':'');F.stateMsg.textContent=d?'● تغييرات غير محفوظة':'';
  if(F.saveBtn){F.saveBtn.disabled=!d||!!err||saving}
  // تلميح: رد جديد والحالة ما زالت مفتوحة
  const r=cur();
  if(F.hint)F.hint.hidden=!(r&&F.reply.value.trim()&&F.reply.value!==(r.staffReply||'')&&OPEN(F.status));
 }
 function drawFoot(r){
  const save1=btn('حفظ التغييرات','primary',e=>save(e.currentTarget),'check');F.saveBtn=save1;
  const replied=btn('حفظ كـ«تم الرد»','ghost sm',e=>{setStatus('تم الرد');save(e.currentTarget)},'send');
  F.hint=$('div',undefined,'si-foot-hint');F.hint.append($('span','كتبت رداً جديداً والحالة ما زالت مفتوحة.'),replied);F.hint.hidden=true;
  const toFamily=btn('إرسال الرد للأسرة','wa',()=>sendToFamily(),'wa');
  const share=btn('مشاركة','ghost',()=>shareDialog(),'send');
  const row=$('div',undefined,'si-foot-row');row.append(save1,toFamily,share);
  dFoot.replaceChildren(F.hint,row);onChange();
 }
 async function save(button){
  const r=cur();if(!r||!F||saving)return;
  if(!dirty()){toast('لا توجد تغييرات للحفظ');return}
  const err=validate();if(err){F.err.textContent=err;toast(err,'error');return}
  saving=true;busy(button,true);if(F.saveBtn&&F.saveBtn!==button)F.saveBtn.disabled=true;
  const ticket=r.ticketNo;
  try{
   const res=await api('/support/update',{method:'POST',body:JSON.stringify({ticketNo:ticket,status:F.status,priority:F.priority,staffReply:F.reply.value,resolution:F.resolution.value,internalNote:F.note.value,expectedUpdatedAt:r.updatedAt})});
   if(res.item){const i=S.items.findIndex(x=>x.ticketNo===ticket);if(i>=0)S.items[i]={...S.items[i],...res.item}}
   toast(res.unchanged?'لم يتغير شيء':'تم حفظ الطلب #'+ticket,'ok');
   drawKpis();drawList();if(S.openTicket===ticket)drawAll();
   try{window.__abuSupportPoll?.()}catch{}
  }catch(e){
   if(e.status===409||e.code==='CONFLICT'){
    const keep={reply:F.reply.value,resolution:F.resolution.value,note:F.note.value,status:F.status,priority:F.priority};
    modal({title:'تعارض في الحفظ',text:e.message,tone:'danger',actions:[
     {label:'إغلاق',cls:'ghost'},
     {label:'نسخ ردّي',cls:'ghost',icon:'copy',run:(b,c)=>{copy(keep.reply,'تم نسخ الرد الذي كتبته');}},
     {label:'تحميل آخر نسخة',cls:'primary',icon:'refresh',run:async(b,c)=>{busy(b,true);c();F=null;await load(true,true);if(S.openTicket)drawAll()}}
    ]});
   }else{if(F)F.err.textContent=e.message||'تعذر الحفظ';toast('تعذر حفظ الطلب: '+(e.message||'خطأ غير معروف'),'error')}
  }finally{saving=false;busy(button,false);onChange()}
 }
 async function loadEvents(r){
  const ticket=r.ticketNo;
  try{
   const res=await api('/support/events?ticket='+encodeURIComponent(ticket),{method:'GET'});
   if(S.openTicket!==ticket)return;
   const box=dBody.querySelector('[data-log] .si-log');if(!box)return;
   const items=[...(res.items||[]),{action:'created',summary:'استلام الطلب من بوابة الأهالي',actor:r.familyName||'الأسرة',createdAt:r.createdAt,toStatus:'جديد'}];
   const ol=$('ol',undefined,'si-events');
   items.forEach(ev=>{
    const li=$('li');const dot=$('i');dot.style.background=S_COLOR[ev.toStatus]||'#94a3b8';
    const t=$('div',undefined,'fx-grow');
    const plain=ev.action==='created'||ev.action==='legacy'||ev.fromStatus===ev.toStatus;
    const title=plain?ev.summary:`تغيير الحالة: ${ev.fromStatus} ← ${ev.toStatus}`;
    t.append($('b',title),$('small',[!plain?ev.summary:ev.action==='legacy'?'الحالة: '+ev.toStatus:'',ev.actor,dt(ev.createdAt)].filter(Boolean).join(' · ')));
    li.append(dot,t);ol.append(li);
   });
   box.replaceChildren(ol);
  }catch(e){const box=dBody.querySelector('[data-log] .si-log');if(box&&S.openTicket===ticket)box.replaceChildren($('p','تعذر تحميل السجل: '+(e.message||''),'fx-muted sm'))}
 }
 async function attachment(f,mode,button){
  busy(button,true);
  try{
   const res=await api('/support/attachment?id='+encodeURIComponent(f.id),{method:'GET'});
   const raw=atob(res.attachment.data),bytes=new Uint8Array(raw.length);for(let k=0;k<raw.length;k++)bytes[k]=raw.charCodeAt(k);
   const blob=new Blob([bytes],{type:res.attachment.type||'application/octet-stream'}),url=URL.createObjectURL(blob);
   if(mode==='view'&&/^image\//.test(blob.type)){
    const im=$('img','','si-preview',{src:url,alt:f.name||'مرفق'});
    modal({title:f.name||'مرفق',body:im,actions:[{label:'تنزيل',cls:'ghost',icon:'copy',run:()=>dl(url,f.name)},{label:'إغلاق',cls:'primary'}]});
    setTimeout(()=>URL.revokeObjectURL(url),300000);
   }else if(mode==='view'){window.open(url,'_blank','noopener');setTimeout(()=>URL.revokeObjectURL(url),300000)}
   else{dl(url,res.attachment.name||f.name);setTimeout(()=>URL.revokeObjectURL(url),30000)}
  }catch(e){toast('تعذر فتح المرفق: '+(e.message||''),'error')}
  finally{busy(button,false)}
 }
 function dl(url,name){const a=$('a','','',{href:url,download:name||'file'});document.body.append(a);a.click();a.remove()}
 function sendToFamily(){
  const r=cur();if(!r)return;
  const live={...r,staffReply:F?.reply.value??r.staffReply,resolution:F?.resolution.value??r.resolution,status:F?.status??r.status};
  if(!live.staffReply?.trim()){toast('اكتب رد الإدارة أولاً ثم أرسله للأسرة.','error');F?.reply.focus();return}
  const phone=intlPhone(r);
  const text=familyReplyText(live);
  const pre=$('pre',text,'si-pre');
  const body=$('div');body.append(pre);
  if(!phone)body.append($('p','لا يوجد رقم واتساب أو جوال صالح للأسرة؛ سيفتح واتساب لاختيار جهة الاتصال يدوياً.','fx-err'));
  if(dirty())body.append($('p','تنبيه: الرد لم يُحفظ بعد في المنظومة. احفظ التغييرات حتى يظهر الرد في بوابة الأهالي أيضاً.','si-warn'));
  modal({title:'إرسال الرد للأسرة عبر واتساب',text:phone?'سيُرسل إلى: +'+phone:'',body,actions:[
   {label:'نسخ النص',cls:'ghost',icon:'copy',run:()=>copy(text,'تم نسخ الرسالة')},
   {label:'فتح واتساب',cls:'wa',icon:'wa',run:(b,c)=>{window.open(waUrl(phone,text),'_blank','noopener');c()}}
  ]});
 }
 function shareDialog(){
  const r=cur();if(!r)return;
  const live=()=>({...r,staffReply:F?.reply.value??r.staffReply,resolution:F?.resolution.value??r.resolution,internalNote:F?.note.value??r.internalNote,status:F?.status??r.status,priority:F?.priority??r.priority});
  const o={id:false,phone:false,reply:true,note:false};
  const body=$('div',undefined,'si-share');
  const opts=$('div',undefined,'si-share-opts');
  const tg=(k,l)=>{const lab=$('label',undefined,'si-check');const c=$('input','','',{type:'checkbox'});c.checked=o[k];c.onchange=()=>{o[k]=c.checked;pv()};lab.append(c,$('span',l));opts.append(lab)};
  tg('reply','تضمين رد الإدارة والحل');tg('id','إظهار رقم الهوية');tg('phone','إظهار رقم الجوال');tg('note','تضمين الملاحظة الداخلية');
  const pre=$('pre','','si-pre');const pv=()=>{pre.textContent=shareText(live(),o)};pv();
  const privacy=$('p','البيانات الشخصية مخفية افتراضياً. فعّل إظهارها فقط عند المشاركة مع فريق الإدارة.','fx-muted sm');
  body.append(opts,privacy,pre);
  modal({title:'مشاركة الطلب #'+r.ticketNo,body,actions:[
   {label:'نسخ النص',cls:'ghost',icon:'copy',run:()=>copy(shareText(live(),o),'تم نسخ نص الطلب')},
   {label:'صورة',cls:'ghost',icon:'eye',run:async(b,c)=>{busy(b,true);try{const blob=await ticketImage(live(),o);c();imageDialog(blob,r)}catch(e){toast(e.message||'تعذر إنشاء الصورة','error')}finally{busy(b,false)}}},
   {label:'واتساب',cls:'wa',icon:'wa',run:(b,c)=>{window.open(waUrl('',shareText(live(),o)),'_blank','noopener');c()}}
  ]});
 }
 function imageDialog(blob,r){
  const url=URL.createObjectURL(blob),name=`طلب-دعم-${r.ticketNo}.png`;
  const file=new File([blob],name,{type:'image/png'});
  const im=$('img','','si-preview',{src:url,alt:'صورة الطلب'});
  const acts=[{label:'تنزيل',cls:'ghost',icon:'copy',run:()=>dl(url,name)}];
  if(window.ClipboardItem&&navigator.clipboard?.write)acts.push({label:'نسخ الصورة',cls:'ghost',icon:'copy',run:async()=>{try{await navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);toast('تم نسخ الصورة، الصقها في واتساب','ok')}catch{toast('المتصفح لا يدعم نسخ الصور؛ استخدم التنزيل','error')}}});
  if(navigator.canShare?.({files:[file]}))acts.push({label:'مشاركة',cls:'wa',icon:'send',run:async()=>{try{await navigator.share({files:[file],title:'طلب دعم فني #'+r.ticketNo})}catch(e){if(e?.name!=='AbortError')toast('تعذرت المشاركة: '+(e.message||''),'error')}}});
  const m=modal({title:'صورة الطلب #'+r.ticketNo,body:im,actions:acts});
  m.box.classList.add('si-img-modal');
  const obs=new MutationObserver(()=>{if(!document.body.contains(m.box)){URL.revokeObjectURL(url);obs.disconnect()}});obs.observe(document.body,{childList:true});
 }
 function exportCsv(){
  const list=filtered();if(!list.length){toast('لا توجد طلبات للتصدير','error');return}
  const cols=[['ticketNo','رقم الطلب'],['status','الحالة'],['priority','الأولوية'],['requestType','النوع'],['familyName','الأسرة'],['familyId','الهوية'],['phone','الجوال'],['subject','الموضوع'],['message','التفاصيل'],['staffReply','رد الإدارة'],['resolution','الحل المتخذ'],['handledBy','آخر من عالج'],['createdAt','تاريخ الإرسال'],['updatedAt','آخر تحديث']];
  const q=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
  const rows=[cols.map(c=>q(c[1])).join(','),...list.map(x=>cols.map(([k])=>q(/At$/.test(k)?dt(x[k]):x[k])).join(','))];
  const url=URL.createObjectURL(new Blob(['﻿'+rows.join('\r\n')],{type:'text/csv;charset=utf-8'}));
  dl(url,'طلبات-الدعم-الفني-'+new Date().toISOString().slice(0,10)+'.csv');setTimeout(()=>URL.revokeObjectURL(url),30000);
 }

 /* ---- تحديث دوري ---- */
 const timer=setInterval(()=>{if(!document.body.contains(wrapEl)){clearInterval(timer);if(!S.openTicket){drawer.remove();scrim.remove()}return}if(!document.hidden&&!saving)load(true)},45000);
 window.__abuSupportOpenTicket=t=>openDrawer(String(t));
 await load();
}
