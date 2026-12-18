/* مناديب المناطق — كشوفات فقط (منفصلة تماماً عن التوزيعات).
 * لكل مندوب: اسمه وجواله ومنطقته وكشف عائلاته. العائلة إما من سجل المخيم،
 * أو عائلة من منطقة بعيدة تُضاف يدوياً (أو بلصق قائمة) دون أن تدخل سجل المخيم.
 */
const API='/admin/area-delegates';
const CACHE='moood_area_delegates_cache_v1';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>Number(n||0).toLocaleString('ar-EG');
const norm=v=>String(v??'').trim().toLowerCase().replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-1632)).replace(/[أإآٱ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/[ًٌٍَُِّْـ]/g,'').replace(/\s+/g,' ');
const digits=v=>String(v??'').replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-1632)).replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-1776)).replace(/\D/g,'');
const familyKey=(fid,head)=>fid?'id:'+fid:'name:'+norm(head);
const keyOf=x=>typeof x==='string'?x:x?.k;
const newKey=()=>'m:'+(crypto.randomUUID?crypto.randomUUID().replace(/-/g,'').slice(0,20):Date.now().toString(36)+Math.random().toString(36).slice(2,10));

let excelLib;
function loadExcel(){
  if(!excelLib)excelLib=new Promise((ok,fail)=>{
    if(globalThis.ExcelJS?.Workbook)return ok(globalThis.ExcelJS);
    const s=document.createElement('script');s.src=new URL('../assets/vendor/exceljs-4.4.0.min.js',import.meta.url).href;
    s.onload=()=>globalThis.ExcelJS?.Workbook?ok(globalThis.ExcelJS):fail(Error('تعذّر تشغيل مكتبة Excel'));
    s.onerror=()=>{s.remove();excelLib=null;fail(Error('تعذّر تحميل مكتبة Excel. تحقق من الاتصال.'))};
    document.head.append(s);
  });
  return excelLib;
}

export async function render(root,api,ctx){
  const say=m=>ctx.toast?ctx.toast(m):alert(m);
  const ro=()=>ctx.readOnly();
  const S={items:[],q:'',filter:'all',sheet:null};

  /* ---------- عائلات سجل المخيم ---------- */
  let FAM=new Map(),BY_ID=new Map();
  function buildFamilies(){
    const m=new Map(),ids=new Map();
    for(const r of ctx.rows()){
      const fid=String(r['رقم هوية الأسرة']||'').trim(),head=String(r['اسم رب الأسرة']||'').trim();
      if(!fid&&!head)continue;
      const key=familyKey(fid,head);
      let f=m.get(key);
      if(!f){f={key,name:head,id:fid,phone:'',phone2:'',address:'',inside:'',members:0,children:0,ids:[],memberNames:[],source:'camp'};m.set(key,f)}
      f.members++;
      const age=ctx.ageOf(r);if(age!==null&&age!==undefined&&age<18)f.children++;
      if(!f.phone&&r['رقم الجوال'])f.phone=String(r['رقم الجوال']).trim();
      if(!f.phone2&&r['رقم جوال بديل'])f.phone2=String(r['رقم جوال بديل']).trim();
      if(!f.address&&r['العنوان'])f.address=String(r['العنوان']).trim();
      if(!f.inside&&r['داخل/خارج المخيم'])f.inside=String(r['داخل/خارج المخيم']).trim();
      const pid=String(r['رقم هوية الفرد']||'').trim();if(pid){f.ids.push(pid);ids.set(pid,key)}
      if(fid)ids.set(fid,key);
      const pn=String(r['اسم الفرد']||'').trim();if(pn&&pn!==head)f.memberNames.push({name:pn,label:pn+' ('+(String(r['صلة القرابة']||'').trim()||'فرد')+')'});
    }
    FAM=m;BY_ID=ids;
  }
  /* عنصر الكشف ← بيانات عرض موحدة */
  const view=x=>typeof x==='string'?FAM.get(x)||null:{key:x.k,name:x.name,id:x.id||'',phone:x.phone||'',address:x.address||'',notes:x.notes||'',members:Number(x.members)||0,children:Number(x.children)||0,source:'manual'};
  const owner=()=>{const o=new Map();S.items.forEach(d=>d.families.forEach(x=>{const k=keyOf(x);if(!o.has(k))o.set(k,d)}));return o};
  /* هوية عائلة يدوية مستخدمة في كشف مندوب آخر؟ */
  const manualIdOwner=(id,exceptDelegate)=>{if(!id)return null;for(const d of S.items){if(d.id===exceptDelegate)continue;if(d.families.some(x=>typeof x!=='string'&&x.id===id))return d}return null};
  function stats(list){
    let fam=0,mem=0,kids=0,manual=0,missing=0;
    for(const x of list){const f=view(x);if(!f){missing++;continue}fam++;mem+=f.members;kids+=f.children;if(f.source==='manual')manual++}
    return {fam,mem,kids,manual,missing};
  }

  /* ---------- التحميل والحفظ ---------- */
  async function load(){
    const cached=readJSON(CACHE,null);
    if(cached?.items&&!S.items.length){S.items=cached.items;draw()}
    try{const r=await api(API,{method:'GET'});S.items=r.items||[];writeJSON(CACHE,{items:S.items,at:Date.now()});draw()}
    catch(e){if(!cached)$('#adGrid').innerHTML=`<p class="ad-empty">${esc(e.message||'تعذّر تحميل المناديب')}</p>`;else say('تعرض آخر نسخة محفوظة — '+(e.message||'تعذّر الاتصال'))}
  }
  async function save(d){
    if(ro()){say('هذا الحساب للعرض فقط');return false}
    const body={action:'save',delegate:{id:d.id||'',name:d.name,phone:d.phone,area:d.area,notes:d.notes,families:d.families},baseUpdatedAt:d.updatedAt||0};
    try{
      const r=await api(API,{method:'POST',body:JSON.stringify(body)});
      S.items=r.items||S.items;writeJSON(CACHE,{items:S.items,at:Date.now()});
      say(r.moved?`تم حفظ الكشف، ونُقلت ${r.moved} عائلة من مندوب آخر`:'تم حفظ الكشف');
      draw();return r.id||true;
    }catch(e){if(e.status===409||e.code==='CONFLICT')await load();say(e.message||'تعذّر الحفظ');return false}
  }

  /* ---------- الصفحة ---------- */
  root.innerHTML=`<div class="ad">
   <header class="ad-hero">
    <div class="ad-hero-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg></div>
    <div class="ad-hero-copy"><span class="ad-eyebrow">كشوفات المناطق</span><h2>مناديب المناطق</h2><p>لكل منطقة مندوب مسؤول وكشف عائلاتها، حتى المناطق البعيدة عن المخيم. أضف العائلات من سجل المخيم أو يدوياً، أو الصق قائمة كاملة، وصدّر الكشف Excel.</p></div>
    <div class="ad-hero-acts">
     <button type="button" class="btn primary" data-act="new">＋ مندوب جديد</button>
     <button type="button" class="btn" data-act="export-all">⬇ تصدير كل الكشوفات</button>
     <button type="button" class="btn" data-act="refresh" aria-label="تحديث">↻</button>
    </div>
   </header>
   <div class="ad-kpis" id="adKpis"></div>
   <div class="ad-tools">
    <label class="ad-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg><input type="search" id="adQ" placeholder="ابحث باسم المندوب أو المنطقة أو الجوال أو اسم/هوية عائلة"></label>
    <div class="ad-chips" role="group" aria-label="تصفية"><button type="button" data-f="all" class="on">كل المناديب</button><button type="button" data-f="empty">بلا عائلات</button><button type="button" data-f="outside">عائلات خارج المخيم بلا مندوب</button></div>
   </div>
   <div class="ad-grid" id="adGrid" aria-live="polite"></div>
  </div>`;
  const $=s=>root.querySelector(s);

  $('#adQ').addEventListener('input',e=>{S.q=e.target.value;drawGrid()});
  root.querySelector('.ad-chips').addEventListener('click',e=>{const b=e.target.closest('[data-f]');if(!b)return;S.filter=b.dataset.f;root.querySelectorAll('.ad-chips button').forEach(x=>x.classList.toggle('on',x===b));drawGrid()});
  root.addEventListener('click',async e=>{
    const a=e.target.closest('[data-act]');if(!a||!root.contains(a))return;
    const d=S.items.find(x=>x.id===a.closest('[data-id]')?.dataset.id);
    switch(a.dataset.act){
      case 'new':if(ro())return say('هذا الحساب للعرض فقط');openSheet(null);break;
      case 'refresh':buildFamilies();await load();say('تم التحديث');break;
      case 'export-all':exportAll();break;
      case 'open':openSheet(d);break;
      case 'xlsx':exportOne(d);break;
      case 'wa':whatsapp(d);break;
      case 'assign':{const sel=a.closest('tr')?.querySelector('select');const to=S.items.find(x=>x.id===sel?.value);if(!to)return say('اختر المندوب');a.disabled=true;if(await save({...to,families:[...to.families,a.dataset.key]}))say('أُضيفت العائلة لكشف '+to.name);else a.disabled=false;break}
    }
  });

  function draw(){drawKpis();drawGrid();S.sheet?.refresh()}
  function drawKpis(){
    const all=stats(S.items.flatMap(d=>d.families));
    $('#adKpis').innerHTML=[
      ['عدد المناديب',S.items.length,''],['عائلات في الكشوف',all.fam,''],['أفراد',all.mem,all.kids?fmt(all.kids)+' طفل':''],
      ['عائلات من خارج سجل المخيم',all.manual,'مضافة يدوياً للمناطق البعيدة']
    ].map(([t,v,s])=>`<div class="ad-kpi"><span>${t}</span><b>${fmt(v)}</b>${s?`<small>${s}</small>`:''}</div>`).join('');
  }
  function drawGrid(){
    const grid=$('#adGrid');
    if(S.filter==='outside')return drawOutside(grid);
    const q=norm(S.q);
    const list=S.items.filter(d=>{
      if(S.filter==='empty'&&d.families.length)return false;
      if(!q)return true;
      if(norm([d.name,d.area,d.phone,d.notes].join(' ')).includes(q))return true;
      return d.families.some(x=>{const f=view(x);return f&&norm(f.name+' '+f.id).includes(q)});
    });
    if(!S.items.length){grid.innerHTML=`<div class="ad-empty-big"><b>لا يوجد مناديب بعد</b><p>أضف مندوب المنطقة (الاسم، الجوال، المنطقة)، ثم أضف عائلات منطقته: من سجل المخيم، أو يدوياً إن لم تكن مسجلة، أو بلصق قائمة أسماء وهويات دفعة واحدة.</p>${ro()?'':'<button type="button" class="btn primary" data-act="new">＋ إضافة أول مندوب</button>'}</div>`;return}
    if(!list.length){grid.innerHTML='<p class="ad-empty">لا نتائج مطابقة</p>';return}
    grid.innerHTML=list.map(d=>{const s=stats(d.families);return `<article class="ad-card" data-id="${esc(d.id)}">
       <div class="ad-card-top"><span class="ad-av">${esc((d.name||'؟').trim().charAt(0))}</span><div class="ad-card-id"><b>${esc(d.name)}</b><small>${d.area?'📍 '+esc(d.area):'بدون منطقة'}</small></div>${d.phone?`<a class="ad-ph" href="tel:${esc(d.phone)}" dir="ltr">${esc(d.phone)}</a>`:''}</div>
       <div class="ad-card-stats"><div><b>${fmt(s.fam)}</b><span>أسرة</span></div><div><b>${fmt(s.mem)}</b><span>فرد</span></div><div><b>${fmt(s.kids)}</b><span>طفل</span></div></div>
       ${s.manual?`<div class="ad-note">${fmt(s.manual)} عائلة مضافة يدوياً (خارج سجل المخيم)</div>`:''}
       ${s.missing?`<div class="ad-warn">⚠ ${s.missing} عائلة في الكشف لم تعد موجودة في سجل المخيم</div>`:''}
       <div class="ad-card-acts"><button type="button" class="btn primary" data-act="open">فتح الكشف</button><button type="button" class="btn" data-act="xlsx">تصدير Excel</button>${d.phone?'<button type="button" class="btn" data-act="wa">واتساب</button>':''}</div>
      </article>`}).join('');
  }
  function drawOutside(grid){
    const own=owner(),q=norm(S.q);
    const list=[...FAM.values()].filter(f=>!own.has(f.key)&&f.inside==='خارج المخيم'&&(!q||norm(f.name+' '+f.id+' '+f.address+' '+f.phone).includes(q))).sort((a,b)=>(a.address||'').localeCompare(b.address||'','ar')||a.name.localeCompare(b.name,'ar'));
    if(!list.length){grid.innerHTML='<p class="ad-empty">لا توجد عائلات «خارج المخيم» بلا مندوب</p>';return}
    const opts=S.items.map(d=>`<option value="${esc(d.id)}">${esc(d.name)}${d.area?' — '+esc(d.area):''}</option>`).join('');
    const can=!ro()&&S.items.length;
    grid.innerHTML=`<div class="ad-un"><div class="ad-un-head"><b>${fmt(list.length)} عائلة مسجلة «خارج المخيم» وليس لها مندوب</b><small>مرتبة حسب العنوان. أضف كل عائلة لكشف مندوب منطقتها مباشرة.</small></div>
     <div class="ad-tablewrap"><table class="ad-table"><thead><tr><th>#</th><th>رب الأسرة</th><th>الهوية</th><th>الأفراد</th><th>العنوان</th>${can?'<th>إضافة لكشف مندوب</th>':''}</tr></thead><tbody>
     ${list.slice(0,400).map((f,i)=>`<tr><td>${i+1}</td><td><b>${esc(f.name)}</b></td><td dir="ltr">${esc(f.id||'—')}</td><td>${f.members}</td><td>${esc(f.address||'—')}</td>${can?`<td class="ad-assign"><select aria-label="اختر المندوب"><option value="">اختر…</option>${opts}</select><button type="button" class="btn" data-act="assign" data-key="${esc(f.key)}">إضافة</button></td>`:''}</tr>`).join('')}
     </tbody></table></div>${list.length>400?'<p class="ad-empty">يعرض أول 400 — استخدم البحث لتضييق النتائج</p>':''}</div>`;
  }

  /* ---------- كشف المندوب ---------- */
  function openSheet(d){
    if(S.sheet)S.sheet.close(true);
    const draft=d?JSON.parse(JSON.stringify(d)):{id:'',name:'',phone:'',area:'',notes:'',families:[],updatedAt:0};
    const original=JSON.stringify(draft);
    const ov=document.createElement('div');ov.className='ad-ov';
    ov.innerHTML=`<div class="ad-sheet" role="dialog" aria-modal="true" aria-label="كشف المندوب">
     <header class="ad-sh-head"><span class="ad-av lg" data-av></span><div class="ad-sh-title"><b data-title></b><small data-sub></small></div><button type="button" class="ad-x" data-s="close" aria-label="إغلاق">✕</button></header>
     <div class="ad-sh-body">
      <section class="ad-sh-info">
       <label class="ad-f"><span>اسم المندوب *</span><input data-d="name" maxlength="120" placeholder="مثال: أبو خالد"></label>
       <label class="ad-f"><span>رقم الجوال</span><input data-d="phone" inputmode="tel" dir="ltr" maxlength="20" placeholder="059xxxxxxx"></label>
       <label class="ad-f"><span>المنطقة</span><input data-d="area" maxlength="120" placeholder="مثال: حي الأمل / شرق الطريق"></label>
       <label class="ad-f ad-wide"><span>ملاحظات</span><input data-d="notes" maxlength="2000" placeholder="اختياري"></label>
      </section>
      <div class="ad-sh-stats" data-stats></div>
      ${ro()?'':`<section class="ad-add">
       <div class="ad-tabs" role="tablist"><button type="button" data-tab="paste" class="on">✦ لصق قائمة</button><button type="button" data-tab="search">من سجل المخيم</button><button type="button" data-tab="manual">＋ عائلة يدوياً</button><button type="button" data-tab="suggest">اقتراحات المنطقة</button></div>
       <div data-pane="paste"><textarea class="ad-in" data-in="paste" rows="5" dir="rtl" placeholder="الصق أسماء أو أرقام هويات عائلات المنطقة — كل واحد في سطر، أو مفصولة بفواصل، أو صفوف من Excel (اسم، هوية، جوال، عدد الأفراد).&#10;المسجل في المخيم يُتعرف عليه تلقائياً، وغير المسجل يمكن إضافته كعائلة يدوية."></textarea><div class="ad-results" data-out="paste"></div></div>
       <div data-pane="search" hidden><input type="search" class="ad-in" data-in="search" placeholder="اسم رب الأسرة أو أي فرد، رقم هوية، أو جوال"><div class="ad-results" data-out="search"></div></div>
       <div data-pane="manual" hidden><p class="ad-muted">لعائلة من منطقة بعيدة غير مسجلة في سجل المخيم. تبقى في كشف المندوب فقط ولا تُضاف إلى سجل المخيم.</p>
        <div class="ad-manual">
         <label class="ad-f ad-wide2"><span>اسم رب الأسرة *</span><input data-m="name" maxlength="120"></label>
         <label class="ad-f"><span>رقم الهوية</span><input data-m="id" inputmode="numeric" dir="ltr" maxlength="12"></label>
         <label class="ad-f"><span>الجوال</span><input data-m="phone" inputmode="tel" dir="ltr" maxlength="20"></label>
         <label class="ad-f"><span>عدد الأفراد</span><input data-m="members" type="number" min="0" max="60"></label>
         <label class="ad-f"><span>منهم أطفال</span><input data-m="children" type="number" min="0" max="60"></label>
         <label class="ad-f ad-wide2"><span>العنوان</span><input data-m="address" maxlength="160"></label>
         <label class="ad-f ad-wide2"><span>ملاحظات</span><input data-m="notes" maxlength="300"></label>
        </div><button type="button" class="btn primary" data-manual-add>＋ إضافة العائلة للكشف</button></div>
       <div data-pane="suggest" hidden><p class="ad-muted">عائلات من سجل المخيم بلا مندوب، عنوانها يشبه اسم المنطقة.</p><div class="ad-results" data-out="suggest"></div></div>
      </section>`}
      <section class="ad-fams">
       <div class="ad-fams-head"><b>كشف العائلات</b><input type="search" class="ad-in sm" data-in="filter" placeholder="بحث داخل الكشف"></div>
       <div class="ad-tablewrap"><table class="ad-table"><thead><tr><th>#</th><th>رب الأسرة</th><th>الهوية</th><th>الجوال</th><th>الأفراد</th><th>الأطفال</th><th>المصدر</th>${ro()?'':'<th></th>'}</tr></thead><tbody data-rows></tbody></table></div>
      </section>
     </div>
     <footer class="ad-sh-foot">
      ${ro()?'':'<button type="button" class="btn primary" data-s="save">حفظ الكشف</button>'}
      <button type="button" class="btn" data-s="xlsx">تصدير Excel</button>
      <button type="button" class="btn" data-s="wa">واتساب للمندوب</button>
      ${ro()?'':'<span class="ad-grow"></span><button type="button" class="btn danger" data-s="delete">حذف المندوب</button>'}
     </footer></div>`;
    document.body.append(ov);document.body.classList.add('ad-lock');
    const q=s=>ov.querySelector(s);
    let tab='paste',pasteRes=[],pasteIx=null,filterQ='';
    const dirty=()=>JSON.stringify(draft)!==original;
    const has=k=>draft.families.some(x=>keyOf(x)===k);
    ov.querySelectorAll('[data-d]').forEach(el=>{el.value=draft[el.dataset.d]||'';if(ro())el.readOnly=true;el.addEventListener('input',()=>{draft[el.dataset.d]=el.value;head();if(el.dataset.d==='area'&&tab==='suggest')suggest()})});

    function head(){
      q('[data-av]').textContent=(draft.name||'؟').trim().charAt(0)||'؟';
      q('[data-title]').textContent=draft.name||'مندوب جديد';
      q('[data-sub]').textContent=[draft.area,draft.phone].filter(Boolean).join(' · ')||'أدخل بيانات المندوب ثم أضف العائلات';
    }
    function drawStats(){
      const s=stats(draft.families);
      q('[data-stats]').innerHTML=`<div><b>${fmt(s.fam)}</b><span>أسرة</span></div><div><b>${fmt(s.mem)}</b><span>فرد</span></div><div><b>${fmt(s.kids)}</b><span>طفل</span></div><div><b>${fmt(s.manual)}</b><span>مضافة يدوياً</span></div>`;
    }
    function drawRows(){
      const fq=norm(filterQ);
      const rows=draft.families.map(x=>({x,f:view(x)})).filter(({x,f})=>!fq||norm(f?f.name+' '+f.id+' '+f.phone:keyOf(x)).includes(fq)).sort((a,b)=>(a.f?.name||'').localeCompare(b.f?.name||'','ar'));
      const rm=k=>ro()?'':`<td><button type="button" class="ad-rm" data-rm="${esc(k)}" aria-label="إزالة من الكشف">✕</button></td>`;
      q('[data-rows]').innerHTML=rows.length?rows.map(({x,f},i)=>{
        if(!f)return `<tr class="ad-missing"><td>${i+1}</td><td colspan="6">عائلة لم تعد في سجل المخيم (${esc(keyOf(x).replace(/^(id|name):/,''))})</td>${rm(keyOf(x))}</tr>`;
        if(f.source==='manual'&&!ro()){const k=esc(f.key),inp=(fld,v,attrs='')=>`<input class="ad-cell" data-edit="${k}" data-f="${fld}" value="${esc(v)}" ${attrs}>`;
          return `<tr class="ad-manual-row"><td>${i+1}</td><td>${inp('name',f.name,'maxlength="120" aria-label="اسم رب الأسرة"')}</td><td>${inp('id',f.id,'dir="ltr" inputmode="numeric" maxlength="12" aria-label="الهوية"')}</td><td>${inp('phone',f.phone,'dir="ltr" maxlength="20" aria-label="الجوال"')}</td><td>${inp('members',f.members||'','type="number" min="0" max="60" aria-label="الأفراد"')}</td><td>${inp('children',f.children||'','type="number" min="0" max="60" aria-label="الأطفال"')}</td><td><span class="ad-src manual">يدوي</span></td>${rm(f.key)}</tr>`}
        return `<tr><td>${i+1}</td><td><b>${esc(f.name)}</b>${f.address?`<small class="ad-sub">${esc(f.address)}</small>`:''}</td><td dir="ltr">${esc(f.id||'—')}</td><td dir="ltr">${esc(f.phone||'—')}</td><td>${f.members}</td><td>${f.children}</td><td><span class="ad-src ${f.source}">${f.source==='manual'?'يدوي':'سجل المخيم'}</span></td>${rm(f.key)}</tr>`;
      }).join(''):`<tr><td colspan="8"><div class="ad-empty">${draft.families.length?'لا نتائج':'لا عائلات بعد — أضفها من الأعلى'}</div></td></tr>`;
    }
    function famLine(f,extra=''){
      const own=owner().get(f.key);
      return `<div class="ad-res"><div><b>${esc(f.name)}</b><small>${esc(f.id||'بدون هوية')} · ${f.members} فرد${f.inside?' · '+esc(f.inside):''}${f.address?' · '+esc(f.address):''}${extra}</small>${own&&own.id!==draft.id?`<small class="ad-tag">في كشف ${esc(own.name)} — ستُنقل</small>`:''}</div>${has(f.key)?'<span class="ad-in-list">✓ في الكشف</span>':`<button type="button" class="btn sm" data-add="${esc(f.key)}">＋ إضافة</button>`}</div>`;
    }
    function search(){
      const v=q('[data-in="search"]').value,out=q('[data-out="search"]'),t=norm(v),d=digits(v);
      if(t.length<2&&d.length<3){out.innerHTML='';return}
      const res=[];
      for(const f of FAM.values()){
        let hit=norm(f.name).includes(t)||(d.length>=3&&(f.id.includes(d)||digits(f.phone).includes(d)||f.ids.some(x=>x.includes(d)))),via='';
        if(!hit&&t.length>=3){const m=f.memberNames.find(x=>norm(x.name).includes(t));if(m){hit=true;via=' · عبر '+m.label}}
        if(hit)res.push([f,via]);if(res.length>=30)break;
      }
      out.innerHTML=res.length?res.slice(0,12).map(([f,via])=>famLine(f,esc(via))).join(''):'<p class="ad-muted">غير مسجلة في سجل المخيم — أضفها من تبويب «＋ عائلة يدوياً».</p>';
    }
    /* لصق قائمة: المسجل في المخيم يُطابق تلقائياً، وغير المسجل يُعرض للإضافة اليدوية */
    function pasteCompute(){
      const txt=q('[data-in="paste"]').value,M=window.MooodMatch;
      if(!M||!txt.trim()){pasteRes=[];return}
      pasteIx=pasteIx||M.buildIndex([...FAM.values()].map(f=>({key:f.key,name:f.name,id:f.id,ids:[f.id,...f.ids],phones:[f.phone,f.phone2].filter(Boolean),alt:f.memberNames})));
      pasteRes=M.matchAll(M.parse(txt),pasteIx);
      for(const r of pasteRes){
        if(r.status!=='none')continue;
        const id=r.entry.ids[0],nm=M.normName(r.entry.name||'');
        if(draft.families.some(x=>typeof x!=='string'&&(id&&x.id===id||!id&&nm&&M.normName(x.name)===nm)))r.status='inlist';
        r.members=membersFrom(r.entry.raw);
      }
    }
    /* عدد الأفراد من صف Excel: خلية رقمية صغيرة (1–40) ليست أول خلية */
    function membersFrom(raw){
      const cells=String(raw).split(/\t| {3,}/).map(c=>c.trim());
      if(cells.length<2)return 0;
      const n=cells.slice(1).map(c=>/^[0-9٠-٩]{1,2}$/.test(c)?Number(digits(c)):0).find(v=>v>0&&v<=40);
      return n||0;
    }
    const manualOf=r=>({k:newKey(),name:(r.entry.name||'').trim(),id:r.entry.ids[0]||'',phone:r.entry.phones[0]?'0'+r.entry.phones[0]:'',members:r.members||0,children:0,address:draft.area||'',notes:''});
    function paste(){
      const out=q('[data-out="paste"]');
      if(!window.MooodMatch){out.innerHTML='<p class="ad-muted">محرك المطابقة غير محمّل</p>';return}
      if(!pasteRes.length){out.innerHTML=q('[data-in="paste"]').value.trim()?'<p class="ad-muted">لم أجد أسماء أو هويات في النص</p>':'';return}
      const pick=r=>r.choice?FAM.get(r.choice):null;
      const ready=pasteRes.filter(r=>r.status!=='dup'&&pick(r)&&!has(r.choice));
      const inList=pasteRes.filter(r=>r.status==='inlist'||(r.status!=='dup'&&pick(r)&&has(r.choice))).length;
      const newOnes=pasteRes.filter(r=>r.status==='none');
      const named=newOnes.filter(r=>(r.entry.name||'').trim().length>=2);
      const needs=pasteRes.filter(r=>(r.status==='ambiguous'||r.status==='maybe')&&!r.choice).length;
      const dups=pasteRes.filter(r=>r.status==='dup').length;
      out.innerHTML=`<div class="ad-pchips">${ready.length?`<span class="ok"><b>${ready.length}</b> من سجل المخيم</span>`:''}${newOnes.length?`<span class="new"><b>${newOnes.length}</b> غير مسجلة في المخيم</span>`:''}${needs?`<span class="warn"><b>${needs}</b> يحتاج اختيار</span>`:''}${inList?`<span class="mute"><b>${inList}</b> موجودة في الكشف</span>`:''}${dups?`<span class="mute"><b>${dups}</b> مكرر</span>`:''}</div>
       <div class="ad-plist">${pasteRes.map((r,i)=>{
         const f=pick(r);
         if(r.status==='inlist')return `<div class="ad-pr mute"><span class="ad-praw">${esc(r.entry.raw)}</span><small>موجودة في الكشف (يدوية)</small></div>`;
         if(r.status==='ok'||r.status==='dup')return `<div class="ad-pr ${r.status==='dup'||has(r.choice)?'mute':'ok'}"><span class="ad-praw">${esc(r.entry.raw)}</span><span>← <b>${esc(f?.name||'')}</b> <small>${esc(f?.id||'')}${r.picks[0].via==='alt'?' · عبر '+esc(r.picks[0].label):''}${r.status==='dup'?' · مكرر':has(r.choice)?' · في الكشف':''}${r.warn?' · ⚠ '+esc(r.warn):''}</small></span></div>`;
         if(r.picks.length&&r.status!=='none')return `<div class="ad-pr warn"><span class="ad-praw">${esc(r.entry.raw)}</span><select data-pick="${i}"><option value="">— اختر من سجل المخيم —</option>${r.picks.map(p=>`<option value="${esc(p.item.key)}" ${r.choice===p.item.key?'selected':''}>${esc(p.item.name)} · ${esc(p.item.id||'—')} · ${p.score}%</option>`).join('')}<option value="__manual">ليست أياً منها — عائلة غير مسجلة</option></select></div>`;
         const ok=(r.entry.name||'').trim().length>=2;
         return `<div class="ad-pr new"><span class="ad-praw">${esc(r.entry.raw)}</span><small>${ok?'غير مسجلة في المخيم ← عائلة يدوية: <b>'+esc(r.entry.name)+'</b>'+(r.entry.ids[0]?' · '+esc(r.entry.ids[0]):'')+(r.members?' · '+r.members+' أفراد':''):'هوية غير مسجلة ولا يوجد اسم — اكتب الاسم بجانبها في النص'}</small></div>`;
       }).join('')}</div>
       <div class="ad-pacts">${ready.length?`<button type="button" class="btn primary" data-addall>＋ إضافة ${ready.length} من سجل المخيم</button>`:''}${named.length?`<button type="button" class="btn" data-addmanual>＋ إضافة ${named.length} غير مسجلة كعائلات يدوية</button>`:''}</div>`;
    }
    function suggest(){
      const out=q('[data-out="suggest"]');if(!out)return;
      const words=norm(draft.area).split(' ').filter(w=>w.length>=3);
      if(!words.length){out.innerHTML='<p class="ad-muted">اكتب اسم المنطقة في بيانات المندوب أولاً.</p>';return}
      const own=owner();
      const list=[...FAM.values()].filter(f=>!own.has(f.key)&&!has(f.key)&&f.address&&words.some(w=>norm(f.address).includes(w)));
      out.innerHTML=list.length?`<button type="button" class="btn primary" data-addsug>＋ إضافة كل الاقتراحات (${list.length})</button>`+list.slice(0,40).map(f=>famLine(f)).join(''):'<p class="ad-muted">لا توجد عائلات في سجل المخيم بعنوان مشابه وبلا مندوب.</p>';
      out._list=list;
    }
    function addKeys(keys){let n=0;for(const k of keys)if(k&&!has(k)){draft.families.push(k);n++}refresh();return n}
    function addManual(items){
      let n=0;const skipped=[];
      for(const m of items){
        if(m.id&&BY_ID.has(m.id)){const k=BY_ID.get(m.id);if(!has(k)){draft.families.push(k);n++}continue}   // مسجلة فعلاً في المخيم
        if(m.id&&draft.families.some(x=>typeof x!=='string'&&x.id===m.id)){skipped.push(m.name+' (مكررة في الكشف)');continue}
        const other=manualIdOwner(m.id,draft.id);if(other){skipped.push(`${m.name} (في كشف ${other.name})`);continue}
        draft.families.push(m);n++;
      }
      refresh();
      if(skipped.length)say('لم تُضف: '+skipped.slice(0,4).join('، ')+(skipped.length>4?'…':''));
      return n;
    }
    function refresh(){head();drawStats();drawRows();if(!ro()){if(tab==='search')search();if(tab==='paste'){pasteCompute();paste()}if(tab==='suggest')suggest()}}

    ov.addEventListener('input',e=>{
      const k=e.target.dataset?.in;
      if(k==='search')search();
      if(k==='filter'){filterQ=e.target.value;drawRows()}
      if(k==='paste'){clearTimeout(ov._t);ov._t=setTimeout(()=>{pasteCompute();paste()},400)}
      const ed=e.target.closest('[data-edit]');
      if(ed){const it=draft.families.find(x=>typeof x!=='string'&&x.k===ed.dataset.edit);if(it){const f=ed.dataset.f;it[f]=['members','children'].includes(f)?Number(ed.value)||0:['id','phone'].includes(f)?digits(ed.value):ed.value;drawStats()}}
    });
    ov.addEventListener('change',e=>{
      const s=e.target.closest('[data-pick]');if(!s)return;const r=pasteRes[+s.dataset.pick];
      if(s.value==='__manual'){r.status='none';r.choice='';r.picks=[];r.members=membersFrom(r.entry.raw)}
      else{r.choice=s.value;if(s.value&&pasteRes.some(o=>o!==r&&o.choice===s.value&&o.status!=='dup')){r.status='dup';r.picks=r.picks.filter(p=>p.item.key===s.value)}}
      paste();
    });
    ov.addEventListener('click',async e=>{
      if(e.target===ov)return close();
      const t=e.target.closest('[data-tab]');
      if(t){tab=t.dataset.tab;ov.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('on',b===t));ov.querySelectorAll('[data-pane]').forEach(p=>p.hidden=p.dataset.pane!==tab);refresh();ov.querySelector(`[data-pane="${tab}"] input,[data-pane="${tab}"] textarea`)?.focus();return}
      const a=e.target.closest('[data-add]');if(a){addKeys([a.dataset.add]);return}
      if(e.target.closest('[data-addall]')){const keys=pasteRes.filter(r=>r.status!=='dup'&&r.choice&&FAM.get(r.choice)).map(r=>r.choice);const n=addKeys(keys);say(`أُضيفت ${n} عائلة — اضغط «حفظ الكشف»`);return}
      if(e.target.closest('[data-addmanual]')){const n=addManual(pasteRes.filter(r=>r.status==='none'&&(r.entry.name||'').trim().length>=2).map(manualOf));say(`أُضيفت ${n} عائلة يدوية — راجع عدد الأفراد في الجدول ثم احفظ`);return}
      if(e.target.closest('[data-addsug]')){const n=addKeys((q('[data-out="suggest"]')._list||[]).map(f=>f.key));say(`أُضيفت ${n} عائلة — راجعها ثم احفظ`);return}
      if(e.target.closest('[data-manual-add]')){
        const v=f=>q(`[data-m="${f}"]`).value.trim();
        const m={k:newKey(),name:v('name'),id:digits(v('id')),phone:digits(v('phone')),members:Number(v('members'))||0,children:Number(v('children'))||0,address:v('address')||draft.area||'',notes:v('notes')};
        if(m.name.length<2){say('اكتب اسم رب الأسرة');q('[data-m="name"]').focus();return}
        if(m.id&&BY_ID.has(m.id)){const f=FAM.get(BY_ID.get(m.id));if(confirm(`الهوية ${m.id} مسجلة في المخيم ضمن أسرة «${f?.name}». إضافتها من سجل المخيم بدل الإدخال اليدوي؟`)){addKeys([BY_ID.get(m.id)]);ov.querySelectorAll('[data-m]').forEach(i=>i.value='')}return}
        if(addManual([m])){ov.querySelectorAll('[data-m]').forEach(i=>i.value='');q('[data-m="name"]').focus();say('أُضيفت العائلة — اضغط «حفظ الكشف» عند الانتهاء')}
        return;
      }
      const rm=e.target.closest('[data-rm]');if(rm){draft.families=draft.families.filter(x=>keyOf(x)!==rm.dataset.rm);refresh();return}
      const s=e.target.closest('[data-s]')?.dataset.s;if(!s)return;
      if(s==='close')return close();
      if(s==='xlsx')return exportOne(draft);
      if(s==='wa')return whatsapp(draft);
      if(s==='save'){
        if((draft.name||'').trim().length<2){say('اكتب اسم المندوب');q('[data-d="name"]').focus();return}
        draft.phone=digits(draft.phone);
        if(draft.phone&&(draft.phone.length<7||draft.phone.length>15)){say('رقم جوال المندوب غير صحيح');return}
        if(draft.families.some(x=>typeof x!=='string'&&String(x.name||'').trim().length<2)){say('عائلة يدوية بدون اسم في الكشف — أكمل الاسم أو احذفها');return}
        const btn=e.target.closest('[data-s]');btn.disabled=true;
        const ok=await save(draft);btn.disabled=false;
        if(ok)close(true);
        return;
      }
      if(s==='delete'){
        if(!draft.id){close(true);return}
        if(!confirm(`حذف المندوب «${draft.name}» وكشفه؟ عائلات سجل المخيم لا تُحذف من السجل، أما العائلات المضافة يدوياً فتُحذف مع الكشف.`))return;
        try{const r=await api(API,{method:'POST',body:JSON.stringify({action:'delete',id:draft.id})});S.items=r.items||[];writeJSON(CACHE,{items:S.items,at:Date.now()});say('تم حذف المندوب');close(true);draw()}catch(err){say(err.message||'تعذّر الحذف')}
      }
    });
    const key=e=>{if(e.key==='Escape')close()};document.addEventListener('keydown',key);
    function close(force){
      if(!force&&!ro()&&dirty()&&!confirm('لم تحفظ التعديلات على الكشف. إغلاق دون حفظ؟'))return;
      ov.remove();document.removeEventListener('keydown',key);document.body.classList.remove('ad-lock');S.sheet=null;
    }
    S.sheet={close,refresh:()=>{drawStats();drawRows()}};
    refresh();setTimeout(()=>q(draft.name?'[data-in="paste"]':'[data-d="name"]')?.focus(),60);
  }

  function whatsapp(d){
    if(!d?.phone)return say('لا يوجد رقم جوال لهذا المندوب');
    const s=stats(d.families);
    let p=digits(d.phone);if(p.startsWith('00'))p=p.slice(2);else if(p.startsWith('0'))p='970'+p.slice(1);else if(p.length===9)p='970'+p;
    const msg=[`السلام عليكم ${d.name}`,`كشف عائلات منطقتك${d.area?': '+d.area:''}`,`عدد الأسر: ${s.fam}`,`عدد الأفراد: ${s.mem}`,'— إدارة مخيم أبو عريبان'].join('\n');
    window.open('https://wa.me/'+p+'?text='+encodeURIComponent(msg),'_blank','noopener');
  }

  /* ---------- Excel ---------- */
  const C={deep:'FF123A37',green:'FF075C4D',soft:'FFF0F8F4',line:'FFD2E6DD',ink:'FF142D2D',muted:'FF48605B',white:'FFFFFFFF'};
  const fill=c=>({type:'pattern',pattern:'solid',fgColor:{argb:c}});
  const border={top:{style:'thin',color:{argb:C.line}},left:{style:'thin',color:{argb:C.line}},bottom:{style:'thin',color:{argb:C.line}},right:{style:'thin',color:{argb:C.line}}};
  const font=(o={})=>({name:'Arial',size:11,color:{argb:C.ink},...o});
  function sheetName(wb,n){let b=String(n||'مندوب').replace(/[\[\]:*?/\\]/g,' ').trim().slice(0,28)||'مندوب',x=b,i=2;while(wb.getWorksheet(x))x=b.slice(0,25)+' '+(i++);return x}
  function band(ws,row,text,cols,style){ws.mergeCells(row,1,row,cols);const c=ws.getCell(row,1);c.value=text;Object.assign(c,style);ws.getRow(row).height=style.h||22}
  function infoRow(ws,row,pairs,cols){
    const span=Math.floor(cols/pairs.length);
    pairs.forEach(([k,v],i)=>{const s=1+i*span,e=i===pairs.length-1?cols:s+span-1;ws.mergeCells(row,s,row,e);const c=ws.getCell(row,s);c.value={richText:[{text:k+': ',font:font({bold:true,color:{argb:C.muted}})},{text:String(v??'—'),font:font({bold:true})}]};c.alignment={horizontal:'right',vertical:'middle',readingOrder:'rtl'};c.fill=fill(C.soft);c.border=border});
    ws.getRow(row).height=22;
  }
  const headRow=(ws,row,cols)=>{const h=ws.getRow(row);h.values=cols;h.height=26;h.eachCell(x=>{x.font=font({bold:true,color:{argb:C.white}});x.fill=fill(C.green);x.alignment={horizontal:'center',vertical:'middle',wrapText:true};x.border=border});ws.pageSetup.printTitlesRow=row+':'+row};
  const totalRow=r=>{r.height=26;r.eachCell({includeEmpty:true},x=>{x.font=font({bold:true,color:{argb:C.white}});x.fill=fill(C.deep);x.alignment={horizontal:'center',vertical:'middle'};x.border=border})};
  const today=()=>new Date().toLocaleDateString('ar-EG');
  function delegateSheet(wb,d,title){
    const COLS=['م','اسم رب الأسرة','رقم الهوية','رقم الجوال','عدد الأفراد','الأطفال','العنوان','المصدر','ملاحظات'];
    const ws=wb.addWorksheet(sheetName(wb,d.name),{views:[{rightToLeft:true,state:'frozen',ySplit:7}],pageSetup:{paperSize:9,orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0,horizontalCentered:true,margins:{left:.3,right:.3,top:.45,bottom:.5,header:.2,footer:.25}},headerFooter:{oddFooter:`&R${d.name}&Cصفحة &P من &N&L&D`}});
    ws.columns=[6,32,14,14,11,9,26,13,24].map(w=>({width:w}));
    const s=stats(d.families);
    band(ws,1,'مخيم أبو عريبان',COLS.length,{font:font({size:16,bold:true,color:{argb:C.white}}),fill:fill(C.deep),alignment:{horizontal:'center',vertical:'middle'},h:30});
    band(ws,2,title,COLS.length,{font:font({size:13,bold:true,color:{argb:C.white}}),fill:fill(C.green),alignment:{horizontal:'center',vertical:'middle'},h:24});
    infoRow(ws,3,[['المندوب',d.name],['الجوال',d.phone||'—'],['المنطقة',d.area||'—']],COLS.length);
    infoRow(ws,4,[['عدد الأسر',fmt(s.fam)],['عدد الأفراد',fmt(s.mem)],['تاريخ الكشف',today()]],COLS.length);
    infoRow(ws,5,[['عدد الأطفال',fmt(s.kids)],['من سجل المخيم',fmt(s.fam-s.manual)],['مضافة يدوياً',fmt(s.manual)]],COLS.length);
    headRow(ws,7,COLS);
    const fams=d.families.map(view).filter(Boolean).sort((a,b)=>a.name.localeCompare(b.name,'ar'));
    fams.forEach((f,i)=>{
      const r=ws.addRow([i+1,f.name,f.id||'',f.phone||'',f.members||'',f.children||'',f.address||'',f.source==='manual'?'إضافة يدوية':'سجل المخيم',f.notes||'']);r.height=22;
      r.eachCell({includeEmpty:true},(x,col)=>{x.border=border;x.font=font();x.alignment={horizontal:[2,7,9].includes(col)?'right':'center',vertical:'middle',wrapText:col===7||col===9};if(i%2)x.fill=fill(C.soft)});
      r.getCell(3).numFmt='@';r.getCell(4).numFmt='@';
      if(f.source==='manual')r.getCell(8).font=font({bold:true,color:{argb:'FFB45309'}});
    });
    const a=8,b=7+fams.length;
    totalRow(ws.addRow(['','الإجمالي: '+fams.length+' أسرة','','',fams.length?{formula:`SUM(E${a}:E${b})`,result:s.mem}:0,fams.length?{formula:`SUM(F${a}:F${b})`,result:s.kids}:0,'','','']));
    ws.addRow([]);
    const sig=ws.addRow(['','توقيع المندوب: ........................','','','','','اعتماد الإدارة: ........................']);
    ws.mergeCells(sig.number,2,sig.number,4);ws.mergeCells(sig.number,7,sig.number,9);sig.height=30;
    sig.eachCell(x=>{x.font=font({bold:true,color:{argb:C.muted}});x.alignment={horizontal:'right',vertical:'middle'}});
  }
  function summarySheet(wb,list,title){
    const COLS=['م','المندوب','الجوال','المنطقة','عدد الأسر','الأفراد','الأطفال','مضافة يدوياً','ملاحظات'];
    const ws=wb.addWorksheet('ملخص المناديب',{views:[{rightToLeft:true,state:'frozen',ySplit:5}],pageSetup:{paperSize:9,orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0,horizontalCentered:true}});
    ws.columns=[6,26,15,26,11,11,10,13,26].map(w=>({width:w}));
    const all=stats(list.flatMap(d=>d.families));
    band(ws,1,'مخيم أبو عريبان',COLS.length,{font:font({size:16,bold:true,color:{argb:C.white}}),fill:fill(C.deep),alignment:{horizontal:'center',vertical:'middle'},h:30});
    band(ws,2,title,COLS.length,{font:font({size:13,bold:true,color:{argb:C.white}}),fill:fill(C.green),alignment:{horizontal:'center',vertical:'middle'},h:24});
    infoRow(ws,3,[['عدد المناديب',fmt(list.length)],['إجمالي الأسر',fmt(all.fam)],['تاريخ الكشف',today()]],COLS.length);
    headRow(ws,5,COLS);
    list.forEach((d,i)=>{const s=stats(d.families);const r=ws.addRow([i+1,d.name,d.phone||'',d.area||'',s.fam,s.mem,s.kids,s.manual,d.notes||'']);r.height=24;
      r.eachCell({includeEmpty:true},(x,col)=>{x.border=border;x.font=font();x.alignment={horizontal:[2,4,9].includes(col)?'right':'center',vertical:'middle'};if(i%2)x.fill=fill(C.soft)});r.getCell(3).numFmt='@'});
    const a=6,b=5+list.length;
    totalRow(ws.addRow(['','الإجمالي','','',...['E','F','G','H'].map((col,j)=>({formula:`SUM(${col}${a}:${col}${b})`,result:[all.fam,all.mem,all.kids,all.manual][j]})),'']));
  }
  async function download(wb,name){
    const buf=await wb.xlsx.writeBuffer();
    const url=URL.createObjectURL(new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
    const a=document.createElement('a');a.href=url;a.download=String(name).replace(/[\\/:*?"<>|\u0000-\u001f]/g,' ').replace(/\s+/g,' ').trim().slice(0,120)+'.xlsx';document.body.append(a);a.click();setTimeout(()=>{a.remove();URL.revokeObjectURL(url)},4000);
  }
  async function askTitle(suggested){return typeof ctx.askTitle==='function'?ctx.askTitle({title:suggested,subtitle:''},'excel'):prompt('عنوان الكشف',suggested)}
  async function exportOne(d){
    if(!d)return;
    if(!d.families.length)return say('لا توجد عائلات في كشف هذا المندوب');
    const title=await askTitle(`كشف عائلات ${d.area?'منطقة '+d.area:'المنطقة'} — المندوب ${d.name}`);if(!title)return;
    try{const X=await loadExcel(),wb=new X.Workbook();wb.creator='MOOD';wb.created=new Date();delegateSheet(wb,d,title);await download(wb,title);say('تم تصدير كشف المندوب '+d.name)}
    catch(e){console.error(e);say('تعذّر التصدير: '+(e.message||''))}
  }
  async function exportAll(){
    const list=S.items.filter(d=>d.families.length);
    if(!list.length)return say('لا يوجد مناديب لديهم عائلات');
    const title=await askTitle('كشف مناديب المناطق');if(!title)return;
    try{const X=await loadExcel(),wb=new X.Workbook();wb.creator='MOOD';summarySheet(wb,list,title);list.forEach(d=>delegateSheet(wb,d,`${title} — ${d.name}${d.area?' ('+d.area+')':''}`));await download(wb,title);say(`تم تصدير ${list.length} كشف في ملف واحد (ملخص + ورقة لكل مندوب)`)}
    catch(e){console.error(e);say('تعذّر التصدير: '+(e.message||''))}
  }

  buildFamilies();
  draw();
  await load();
}

function readJSON(k,def){try{const v=JSON.parse(localStorage.getItem(k)||'null');return v??def}catch(_){return def}}
function writeJSON(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(_){}}
