/* MOOOD — نظام المظهر والثيمات.
   يُحمَّل في <head> قبل الرسم حتى لا يظهر وميض. هنا ألوان كل ثيم (تُضبط إضاءتها حسابياً لوضوح النص)،
   أما شكله — البطاقات والزوايا والظلال والقائمة والخط — ففي assets/moood-skins.css عبر data-skin.
   الفاتح مع «المخيم» لا يضع أي متغير: تبقى القيم الأصلية المكتوبة في CSS كما هي.
   الاختيار يُحفظ على هذا الجهاز فقط. */
(function(){
'use strict';
const KEY='mo_theme_v2',OLD='abu_oreiban_theme',root=document.documentElement;
/* h/c: درجة وتشبّع اللون الأساسي · nh/nc: درجة وتشبّع المحايد · light/dark: أسطح مضبوطة يدوياً */
const PALETTES={
 camp: {name:'المخيم',note:'التصميم الأصلي',h:260,c:.18,nh:258,nc:.02},
 glass:{name:'زجاج',  note:'بطاقات شفافة فوق ألوان ناعمة',h:277,c:.2,nh:283,nc:.034,
  light:{bg:'#eceaff','s-card':'#ffffff','s-2':'#f8f7ff','s-3':'#efedfd','s-4':'#d5d0f3','l-soft':'#e9e6fb','l-line':'#dcd8f5','c-text':'#1b1740','c-soft':'#3c3667'}},
 sejel:{name:'سجلّ',  note:'دفتر ورقي هادئ بخط النسخ',h:160,c:.085,nh:158,nc:.012,
  light:{bg:'#e7ece7','s-card':'#fcfdfb','s-2':'#f4f7f3','s-3':'#eaefe9','s-4':'#ccd6cd','l-soft':'#dde5dd','l-line':'#c2cec4','c-text':'#14231b','c-soft':'#31443a',k1:'#1b5a40',k2:'#154733','c-a':'#1b5a40',primary:'#1b5a40','l-focus':'#1b5a40','a-rgb':'#1b5a40'}},
 sharp:{name:'حادّ',  note:'أسود وأصفر وحدود سميكة',h:95,c:0,nh:95,nc:0,ink:true,
  light:{bg:'#efefef','s-card':'#ffffff','s-2':'#f7f7f7','s-3':'#ececec','s-4':'#cfcfcf','l-soft':'#dedede','l-line':'#b9b9b9','c-text':'#0a0a0a','c-soft':'#2b2b2b'},
  dark:{bg:'#000000','l-line':'#4d4d4d','l-focus':'#ffd91a','c-a':'#ffd91a',primary:'#ffd91a','l-a':'#8a7710','t-a':'#2b2608'}},
 soft: {name:'ناعم',  note:'ألوان حلوة وزوايا دائرية',h:8,c:.2,nh:345,nc:.026,
  light:{bg:'#fff0ed','s-card':'#ffffff','s-2':'#fff8f6','s-3':'#ffebe7','s-4':'#f7d2cb','l-soft':'#fde5e0','l-line':'#f7d9d3','c-text':'#3a1327','c-soft':'#5d3246'}}
};
const DEF={mode:'light',palette:'camp',shade:'deep',contrast:'normal'};
const SHADES={dim:.055,deep:0,black:-1},MODES=['light','dark','system','time'];

/* ---------- ألوان ---------- */
const enc=v=>v<=.0031308?12.92*v:1.055*Math.pow(v,1/2.4)-.055,dec=v=>v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4);
function linear(L,C,H){const a=C*Math.cos(H*Math.PI/180),b=C*Math.sin(H*Math.PI/180),l=(L+.3963377774*a+.2158037573*b)**3,m=(L-.1055613458*a-.0638541728*b)**3,s=(L-.0894841775*a-1.291485548*b)**3;
 return[4.0767416621*l-3.3077115913*m+.2309699292*s,-1.2684380046*l+2.6097574011*m-.3413193965*s,-.0041960863*l-.7034186147*m+1.707614701*s]}
/* يخفّض التشبّع حتى يقع اللون داخل sRGB */
function rgb(L,C,H){L=Math.max(0,Math.min(1,L));let v=linear(L,C,H);for(let i=0;i<40&&C>.001&&v.some(x=>x<-.0005||x>1.0005);i++){C*=.94;v=linear(L,C,H)}return v.map(x=>Math.round(255*enc(Math.max(0,Math.min(1,x)))))}
const hex=c=>'#'+c.map(v=>v.toString(16).padStart(2,'0')).join('');
const lum=c=>{const[r,g,b]=c.map(v=>dec(v/255));return .2126*r+.7152*g+.0722*b};
const ratio=(a,b)=>{const x=lum(a),y=lum(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
/* يحرّك الإضاءة باتجاه dir حتى يتحقق التباين المطلوب مع كل الخلفيات */
function fit(L,C,H,bgs,min,dir){let c=rgb(L,C,H);while(bgs.some(b=>ratio(c,b)<min)&&L>0&&L<1){L+=dir*.01;c=rgb(L,C,H)}return c}
const WHITE=[255,255,255];
/* ألوان الحالات ثابتة المعنى في كل الثيمات: أخضر نجاح، أصفر تنبيه، أحمر خطر */
const FAM={ok:[158,.13],warn:[78,.13],bad:[20,.16],vio:[298,.14],info:[212,.11]};

const unhex=x=>[1,3,5].map(i=>parseInt(x.slice(i,i+2),16));
function tokens(p,dark){
 const base=PALETTES[p.palette],{h,c,nh,nc,ink}=base,set=Object.fromEntries(Object.entries(base[dark?'dark':'light']||{}).map(([k,v])=>[k,unhex(v)])),hi=p.contrast==='high',t={};
 if(!dark){
  if(p.palette==='camp'&&!hi)return null;
  const s2=rgb(.982,nc*.35,nh),k1=fit(ink?.3:.55,c,h,[WHITE],hi?6.4:base.light?6:4.6,-1),ta=rgb(.965,Math.min(.03,c*.2),h);
  Object.assign(t,{bg:rgb(.972,Math.min(.012,nc*.55),nh),'s-2':s2,'s-3':rgb(.955,nc*.5,nh),'s-4':rgb(.89,nc*.7,nh),'l-soft':rgb(.945,nc*.5,nh),'l-line':rgb(hi?.74:.912,nc*.7,nh),
   k1,k2:fit(ink?.22:.48,c,h,[WHITE],7,-1),k3:rgb(.38,c*.8,h),'t-a':ta,'l-a':rgb(.86,Math.min(.075,c*.5),h),'l-focus':k1,'c-a':fit(ink?.3:.5,c,h,[ta,WHITE],hi?7:base.light?7:5.2,-1),'a-rgb':k1,
   'h-1':rgb(.23,Math.min(.06,c*.45),h),'h-2':rgb(.31,Math.min(.085,c*.6),h),'h-3':rgb(.42,Math.min(.115,c*.75),h)});
  if(base.light)for(const[k,v]of[['c-ok','#04633f'],['c-bad','#a81420'],['c-warn','#864008'],['k-ok','#07724b']])t[k]=unhex(v);if(base.light)t.danger=t['c-bad'];Object.assign(t,set);t['c-muted']=fit(.55,ink?0:Math.max(nc,.02),nh,[t['s-3']],5,-1);if(set['c-text']){t.text=t['c-text'];t.card=t['s-card']}t.muted=t['c-muted'];
  if(hi){t['l-line']=rgb(.74,nc*.7,nh);t['c-text']=rgb(.16,nc,nh);t['c-soft']=rgb(.27,nc,nh);t['c-muted']=rgb(.4,nc,nh);t.text=t['c-text'];t.muted=t['c-muted']}
  t.border=t.line=t['l-line'];t['surface-2']=t['s-3'];t['ui-accent-soft']=ta;t.primary=t.k1;t.primary2=t.k2;
  t['h-glow']=rgb(.75,c,h);t['h-text']=rgb(.9,c*.3,h);
  return t;
 }
 const black=p.palette==='camp'&&p.shade==='black',u=p.palette==='camp'&&!black?SHADES[p.shade]||0:0,n=(L,k=1)=>rgb(L,nc*k,nh);
 const S=black?{bg:0,sunk:.09,card:.155,s2:.195,s3:.235,s4:.3,line:.27}:{bg:.172+u,sunk:.186+u,card:.218+u,s2:.25+u,s3:.285+u,s4:.35+u,line:.325+u};
 const s3=n(S.s3),bgs=[s3,n(S.card)];
 Object.assign(t,{'bg':black?[0,0,0]:n(S.bg),'s-sunk':n(S.sunk),'s-card':n(S.card),'s-2':n(S.s2),'s-3':s3,'s-4':n(S.s4),'l-soft':n(S.line-.04),'l-line':n(hi?S.line+.2:S.line),
  'c-text':n(hi?.985:.945,.5),'c-soft':fit(hi?.93:.86,nc*.7,nh,bgs,7,1),'c-muted':fit(hi?.86:.745,nc,nh,bgs,hi?7:5,1)});
 const k1=fit(ink?.47:.56,c,h,[WHITE],hi?5.6:4.65,-1);
 t.k1=k1;t.k2=fit(.5,c,h,[WHITE],5.8,-1);t.k3=rgb(.36,c*.7,h);
 t['t-a']=rgb(S.card+.075,Math.min(.06,c*.42),h);t['l-a']=rgb(S.card+.2,Math.min(.09,c*.55),h);
 t['c-a']=fit(.8,Math.min(c,.125),h,[t['t-a'],s3],hi?7:5.2,1);t['l-focus']=rgb(.68,c,h);t['a-rgb']=t['l-focus'];
 for(const f in FAM){const[fh,fc]=FAM[f],b=rgb(S.card+.052,fc*.27,fh);t['t-'+f]=b;t['l-'+f]=rgb(S.card+.16,fc*.42,fh);t['c-'+f]=fit(.8,fc*.9,fh,[b,s3],hi?7:5.2,1);t['k-'+f]=fit(.56,fc,fh,[WHITE],4.6,-1)}
 Object.assign(t,{'h-1':rgb(S.card-.03,Math.min(.05,c*.32+nc*.4),h),'h-2':rgb(S.card+.03,Math.min(.07,c*.42+nc*.3),h),'h-3':rgb(S.card+.11,Math.min(.09,c*.55),h),'h-glow':rgb(.7,c,h),'h-text':rgb(.9,c*.3,h)});
 Object.assign(t,{card:t['s-card'],text:t['c-text'],muted:t['c-muted'],line:t['l-line'],border:t['l-line'],'surface-2':t['s-3'],'ui-accent-soft':t['t-a'],'fx-accent':k1,primary:t['c-a'],primary2:t['l-focus'],ok:t['c-ok'],warn:t['c-warn'],danger:t['c-bad']},set);if(set['l-line'])t.line=t.border=t['l-line'];
 return t;
}
const memo=new Map();
function vars(p,dark){const k=[dark,p.palette,dark&&p.shade,p.contrast].join();if(!memo.has(k)){if(memo.size>80)memo.clear();const t=tokens(p,dark);
  memo.set(k,t?Object.entries(t).map(([n,v])=>`--${n}:${n==='a-rgb'?v.join(' '):hex(v)}`).join(';')+(dark?';--shadow:0 10px 30px rgba(0,0,0,.28)':''):'')}return memo.get(k)}

/* ---------- الحالة ---------- */
function clean(o){const p={};for(const k in DEF)p[k]=o&&typeof o==='object'&&o[k]!==undefined?o[k]:DEF[k];
 if(!MODES.includes(p.mode))p.mode=DEF.mode;if(!Object.hasOwn(PALETTES,p.palette))p.palette='camp';if(!Object.hasOwn(SHADES,p.shade))p.shade='deep';
 p.contrast=p.contrast==='high'?'high':'normal';return p}
function read(){try{const s=localStorage.getItem(KEY);if(s)return clean(JSON.parse(s));return clean({mode:localStorage.getItem(OLD)==='dark'?'dark':'light'})}catch(e){return clean()}}
let pref=read();
const sys=window.matchMedia?matchMedia('(prefers-color-scheme: dark)'):{matches:false};
const night=()=>{const h=new Date().getHours();return h>=18||h<6};
const isDark=(p=pref)=>p.mode==='dark'||p.mode==='system'&&sys.matches||p.mode==='time'&&night();
let sheet=null,dlg=null,anim=null;
function paint(){
 const dark=isDark(),v=vars(pref,dark);
 if(!sheet){sheet=document.createElement('style');sheet.id='mo-theme-vars';(document.head||root).appendChild(sheet)}
 // الشاشة فقط: الطباعة تبقى بالألوان الأصلية الفاتحة دائماً
 const css=v?`@media screen{html[data-theme][data-palette]{${v}}}`:'';
 if(sheet.textContent!==css)sheet.textContent=css;
 root.setAttribute('data-theme',dark?'dark':'light');root.setAttribute('data-palette',pref.palette);root.setAttribute('data-shade',pref.shade);
 root.toggleAttribute('data-themed',!!v);if(pref.palette==='camp')root.removeAttribute('data-skin');else root.setAttribute('data-skin',pref.palette);
 document.body?.classList.toggle('theme-dark',dark);
 const m=document.querySelector('meta[name="theme-color"]');if(m){m.dataset.base||=m.content;m.content=v?hex(tokens(pref,dark)[dark||pref.palette!=='camp'?'bg':'h-1']):m.dataset.base}
 const i=document.getElementById('themeToggleIcon'),x=document.getElementById('themeToggleText');
 if(i)i.innerHTML=icon(dark?'sun':'moon');if(x)x.textContent=dark?'الوضع الفاتح':'الوضع الداكن';
 sync();
}
const icon=n=>`<svg class="mo-icon" aria-hidden="true" focusable="false"><use href="#mo-icon-${n}"></use></svg>`;
const calm=()=>root.classList.contains('mo-low-motion')||window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
/* تبديل بانتشار دائري من مكان الضغط، حيث يدعمه المتصفح */
function change(patch,from){
 const was=isDark();pref=clean({...pref,...patch});
 try{localStorage.setItem(KEY,JSON.stringify(pref));localStorage.setItem(OLD,isDark()?'dark':'light')}catch(e){}
 if(!from||calm()||!document.startViewTransition||anim){paint();return}
 const r=from.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,R=Math.hypot(Math.max(x,innerWidth-x),Math.max(y,innerHeight-y));
 root.classList.add('mo-theming');
 const vt=anim=document.startViewTransition(paint),end=()=>{if(anim===vt){anim=null;root.classList.remove('mo-theming')}};
 vt.ready.then(()=>root.animate({clipPath:[`circle(0 at ${x}px ${y}px)`,`circle(${R}px at ${x}px ${y}px)`]},{duration:was!==isDark()?480:340,easing:'cubic-bezier(.4,0,.2,1)',pseudoElement:'::view-transition-new(root)'})).catch(()=>{});
 vt.finished.then(end,end);
}
paint();
sys.addEventListener?.('change',()=>{if(pref.mode==='system')paint()});
const recheck=()=>{if(pref.mode==='time'&&isDark()!==(root.getAttribute('data-theme')==='dark'))paint()};
setInterval(recheck,60000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)recheck()});
// الورق دائماً فاتح: قواعد الداكن تتوقف أثناء الطباعة
addEventListener('beforeprint',()=>{root.setAttribute('data-theme','light');document.body?.classList.remove('theme-dark')});addEventListener('afterprint',paint);
addEventListener('storage',e=>{if(e.key===KEY){pref=read();paint()}});

/* ---------- لوحة المظهر ---------- */
const MODE_UI=[['light','sun','فاتح'],['dark','moon','داكن'],['system','settings','حسب الجهاز'],['time','clock','حسب الوقت']];
const SHADE_UI=[['dim','هادئ'],['deep','عميق'],['black','أسود كامل']];
const radio=(group,val,body,cls)=>`<label class="${cls}"><input type="radio" name="${group}" value="${val}"><span class="th-face">${body}</span></label>`;
const mini=k=>`<span class="th-mini" data-k="${k}" aria-hidden="true"><i class="th-m-side"><u></u><u></u><u></u><u></u></i><i class="th-m-main"><s>أبو عريبان</s><em><b>45</b><b>171</b><b>33</b></em><q></q></i></span>`;
function build(){
 dlg=document.createElement('dialog');dlg.id='moThemes';dlg.className='th no-print';dlg.dir='rtl';dlg.setAttribute('aria-labelledby','moThemesTitle');
 dlg.innerHTML=`<div class="th-box"><header class="th-head"><span class="th-badge">${icon('sparkles')}</span><div><h2 id="moThemesTitle">المظهر والثيمات</h2><p>اختيارك يُحفظ على هذا الجهاز فقط</p></div><button type="button" class="th-x" data-th="close" aria-label="إغلاق">${icon('x')}</button></header>
 <div class="th-body">
 <fieldset><legend>الوضع</legend><div class="th-seg th-modes">${MODE_UI.map(([v,i,t])=>radio('th-mode',v,icon(i)+`<b>${t}</b>`,'th-opt')).join('')}</div><p class="th-hint" id="thHint" aria-live="polite"></p></fieldset>
 <fieldset><legend>الثيم</legend><div class="th-grid">${Object.entries(PALETTES).map(([k,p])=>radio('th-palette',k,mini(k)+`<b>${p.name}</b><small>${p.note}</small>`,'th-card')).join('')}</div></fieldset>
 <fieldset id="thShade"><legend>درجة الداكن</legend><div class="th-seg">${SHADE_UI.map(([v,t])=>radio('th-shade',v,`<i class="th-dot" data-s="${v}"></i><b>${t}</b>`,'th-opt')).join('')}</div></fieldset>
 <fieldset><legend>الوضوح</legend><label class="th-sw"><span><b>تباين عالٍ</b><small>نص أوضح وحدود أقوى، مناسب تحت الشمس</small></span><input type="checkbox" role="switch" id="thCon"></label></fieldset>
 </div><footer class="th-foot"><button type="button" class="btn" data-th="reset">استعادة الأصلي</button><button type="button" class="btn primary" data-th="close">تم</button></footer></div>`;
 document.body.appendChild(dlg);
 dlg.addEventListener('change',e=>{const t=e.target,from=t.closest('label');
  if(t.type==='radio')change({[t.name.slice(3)]:t.value},from);
  else if(t.id==='thCon')change({contrast:t.checked?'high':'normal'},from)});
 dlg.addEventListener('click',e=>{const b=e.target.closest('[data-th]');if(e.target===dlg||b?.dataset.th==='close')dlg.close();else if(b)change({...DEF},b)});
 // لا تصل اختصارات البرنامج (Escape وغيرها) إلى ما تحت اللوحة
 dlg.addEventListener('keydown',e=>e.stopPropagation());
}
function sync(){
 if(!dlg||!dlg.open)return;const dark=isDark();
 for(const k of['mode','palette','shade']){const r=dlg.querySelector(`input[name="th-${k}"][value="${pref[k]}"]`);if(r)r.checked=true}
 dlg.querySelectorAll('.th-card').forEach(c=>{const v=c.querySelector('input').value,m=c.querySelector('.th-mini');m.dataset.dark=dark;m.style.cssText=vars({...pref,palette:v},dark)||'--bg:#f5f7fb;--s-card:#fff;--l-line:#e5e7eb;--k1:#2563eb;--h-1:#0a1830;--h-3:#16437a;--s-4:#cbd5e1;--t-a:#dbeafe;--c-text:#172033'});
 dlg.querySelector('#thShade').hidden=!dark||pref.palette!=='camp';
 dlg.querySelector('#thCon').checked=pref.contrast==='high';
 dlg.querySelector('#thHint').textContent=pref.mode==='time'?`داكن من 6 مساءً حتى 6 صباحاً — الآن ${dark?'داكن':'فاتح'}`:pref.mode==='system'?`يتبع إعداد جهازك — الآن ${dark?'داكن':'فاتح'}`:'';
}
function open(){if(!dlg)build();if(!dlg.open){if(dlg.showModal)dlg.showModal();else dlg.setAttribute('open','')}sync()}
window.MooodTheme={open,change,get:()=>({...pref}),isDark:()=>isDark()};
window.applyTheme=t=>change({mode:t==='dark'?'dark':'light'});
window.toggleTheme=()=>change({mode:isDark()?'light':'dark'},document.getElementById('themeToggle'));
document.addEventListener('DOMContentLoaded',()=>{paint();document.addEventListener('click',e=>{const b=e.target.closest('[data-open-themes]');if(!b)return;if(b.closest('.drawer-panel'))document.getElementById('mobileDrawerClose')?.click();setTimeout(open,0)})});
})();
