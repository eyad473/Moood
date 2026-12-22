/* مكونات واجهة مشتركة لصفحات الإدارة (fx) — أزرار، أيقونات، نوافذ، تنبيهات، تنسيق التواريخ */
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
 users:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c1-3.5 3.5-5.5 6.5-5.5s5.5 2 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c1.8.8 3 2.6 3.5 5.2"/>',phone:'<rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18h2"/>',map:'<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',id:'<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="12" r="2.5"/><path d="M14 10h4M14 14h3"/>',shield:'<path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z"/>',
 sync:'<path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5"/>',send:'<path d="M21 3L3 10.5l7 3 3 7z"/><path d="M10 13.5L21 3"/>'
};
const ic=(name,size=18)=>{const s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('width',size);s.setAttribute('height',size);s.setAttribute('aria-hidden','true');s.setAttribute('class','fx-ic');s.innerHTML=ICONS[name]||'';return s};
const btn=(label,cls,onclick,icon)=>{const b=$('button',undefined,'fx-btn'+(cls?' '+cls:''));b.type='button';if(icon)b.append(ic(icon,17));if(label)b.append($('span',label));if(onclick)b.onclick=onclick;return b};
const busy=(b,on)=>{if(!b)return;b.disabled=on;b.classList.toggle('is-busy',on);b.setAttribute('aria-busy',String(on))};
const empty=v=>v===undefined||v===null||String(v).trim()==='';
const norm=s=>String(s??'').replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[إأآ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/\s+/g,' ').trim().toLowerCase();
const initial=n=>(String(n||'').trim()||'؟').charAt(0);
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
 if(window.mooodNotify){window.mooodNotify(text,kind==='error'?'error':kind==='ok'?'success':'');return}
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

export {$,ICONS,ic,btn,busy,empty,norm,initial,dateFmt,dayFmt,when,rtf,ago,ageHours,plural,toast,modal,confirmBox,copy,progress};
