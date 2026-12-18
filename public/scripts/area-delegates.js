/* مناديب المناطق — كشف عائلات لكل مندوب، حاسبة حصص دقيقة للتوزيع الميداني، وتصدير Excel احترافي.
 * مثال: وصل أرز ← اختر «لكل أسرة: 1» ← مندوب «أبو خالد» عنده 40 أسرة ← يستلم 40 بالضبط مع كشف موقع.
 */
const API='/admin/area-delegates';
const CACHE='moood_area_delegates_cache_v1', CALC='moood_area_delegates_calc_v1';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>Number(n||0).toLocaleString('ar-EG',{maximumFractionDigits:2});
const norm=v=>String(v??'').trim().toLowerCase().replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-1632)).replace(/[أإآٱ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/[ًٌٍَُِّْـ]/g,'').replace(/\s+/g,' ');
const digits=v=>String(v??'').replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-1632)).replace(/\D/g,'');
const familyKey=(fid,head)=>fid?'id:'+fid:'name:'+norm(head);
const MODES={family:'لكل أسرة',person:'لكل فرد',tiers:'حسب حجم الأسرة'};
const DEFAULT_CALC={type:'',unit:'وجبة',mode:'family',perFamily:1,perPerson:1,t1:1,t2:2,t3:3,stock:'',round:true};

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
  const say=(m)=>ctx.toast?ctx.toast(m):alert(m);
  const ro=()=>ctx.readOnly();
  const S={items:[],q:'',filter:'all',calc:{...DEFAULT_CALC,...readJSON(CALC,{})},sheet:null,busy:false};

  /* ---------- العائلات من السجل ---------- */
  let FAM=new Map();
  function buildFamilies(){
    const m=new Map();
    for(const r of ctx.rows()){
      const fid=String(r['رقم هوية الأسرة']||'').trim(),head=String(r['اسم رب الأسرة']||'').trim();
      if(!fid&&!head)continue;
      const key=familyKey(fid,head);
      let f=m.get(key);
      if(!f){f={key,bulkKey:'f|'+(fid||head),name:head,id:fid,phone:'',phone2:'',address:'',inside:'',members:0,children:0,ids:[],memberNames:[]};m.set(key,f)}
      f.members++;
      const age=ctx.ageOf(r);if(age!==null&&age!==undefined&&age<18)f.children++;
      if(!f.phone&&r['رقم الجوال'])f.phone=String(r['رقم الجوال']).trim();
      if(!f.phone2&&r['رقم جوال بديل'])f.phone2=String(r['رقم جوال بديل']).trim();
      if(!f.address&&r['العنوان'])f.address=String(r['العنوان']).trim();
      if(!f.inside&&r['داخل/خارج المخيم'])f.inside=String(r['داخل/خارج المخيم']).trim();
      const pid=String(r['رقم هوية الفرد']||'').trim();if(pid)f.ids.push(pid);
      const pn=String(r['اسم الفرد']||'').trim();if(pn&&pn!==head)f.memberNames.push({name:pn,label:pn+' ('+(String(r['صلة القرابة']||'').trim()||'فرد')+')'});
    }
    FAM=m;
  }
  const owner=()=>{const o=new Map();S.items.forEach(d=>d.families.forEach(k=>{if(!o.has(k))o.set(k,d)}));return o};

  /* ---------- حاسبة الحصص ---------- */
  function share(f,c=S.calc){
    const n=Math.max(1,f.members||1);let q;
    if(c.mode==='person')q=n*Number(c.perPerson||0);
    else if(c.mode==='tiers')q=Number(n<=3?c.t1:n<=6?c.t2:c.t3)||0;
    else q=Number(c.perFamily||0);
    return c.round&&c.mode==='person'?Math.ceil(q):Math.round(q*100)/100;
  }
  function stats(keys){
    let fam=0,mem=0,kids=0,need=0,missing=0;
    for(const k of keys){const f=FAM.get(k);if(!f){missing++;continue}fam++;mem+=f.members;kids+=f.children;need+=share(f)}
    return {fam,mem,kids,need:Math.round(need*100)/100,missing};
  }
  const calcText=c=>c.mode==='person'?`${fmt(c.perPerson)} ${c.unit||''} لكل فرد${c.round?' (تقريب للأعلى)':''}`:c.mode==='tiers'?`1–3 أفراد: ${fmt(c.t1)} · 4–6: ${fmt(c.t2)} · 7+: ${fmt(c.t3)} ${c.unit||''}`:`${fmt(c.perFamily)} ${c.unit||''} لكل أسرة`;

  /* ---------- التحميل ---------- */
  async function load(fresh=true){
    const cached=readJSON(CACHE,null);
    if(cached?.items&&!S.items.length){S.items=cached.items;draw()}
    if(!fresh)return;
    try{const r=await api(API,{method:'GET'});S.items=r.items||[];writeJSON(CACHE,{items:S.items,at:Date.now()});draw()}
    catch(e){if(!cached)root.querySelector('.ad-grid')?.replaceChildren(Object.assign(document.createElement('p'),{className:'ad-empty',textContent:e.message||'تعذّر تحميل المناديب'}));else say('تعرض آخر نسخة محفوظة — '+(e.message||'تعذّر الاتصال'))}
  }
  async function save(d,{silent}={}){
    if(ro()){say('هذا الحساب للعرض فقط');return false}
    const body={action:'save',delegate:{id:d.id||'',name:d.name,phone:d.phone,area:d.area,notes:d.notes,families:d.families},baseUpdatedAt:d.updatedAt||0};
    try{
      const r=await api(API,{method:'POST',body:JSON.stringify(body)});
      S.items=r.items||S.items;writeJSON(CACHE,{items:S.items,at:Date.now()});
      if(!silent)say(r.moved?`تم الحفظ، ونُقلت ${r.moved} عائلة من مندوب آخر`:'تم حفظ المندوب');
      draw();return r.id||true;
    }catch(e){
      if(e.status===409||e.code==='CONFLICT'){await load();say(e.message);}else say(e.message||'تعذّر الحفظ');
      return false;
    }
  }

  /* ---------- الصفحة الرئيسية ---------- */
  root.innerHTML=`<div class="ad">
   <header class="ad-hero">
    <div class="ad-hero-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c1-3.5 3.5-5.5 6.5-5.5s5.5 2 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c1.8.8 3 2.6 3.5 5.2"/></svg></div>
    <div class="ad-hero-copy"><span class="ad-eyebrow">التوزيع الميداني</span><h2>مناديب المناطق</h2><p>لكل مندوب كشف عائلاته. اختر نوع المساعدة وطريقة الحساب، فتظهر حصة كل مندوب بالضبط مع كشف Excel جاهز للتوقيع.</p></div>
    <div class="ad-hero-acts">
     <button type="button" class="btn primary" data-act="new">＋ مندوب جديد</button>
     <button type="button" class="btn" data-act="export-all">⬇ تصدير كل المناديب</button>
     <button type="button" class="btn" data-act="refresh" aria-label="تحديث">↻</button>
    </div>
   </header>
   <div class="ad-kpis" id="adKpis"></div>
   <section class="ad-calc" aria-labelledby="adCalcT">
    <div class="ad-calc-head"><div><h3 id="adCalcT">حاسبة الحصص</h3><p>تُطبق على كل المناديب فوراً، وتظهر في الكشوف والتصدير.</p></div><span class="ad-live"><i></i> حساب مباشر</span></div>
    <div class="ad-calc-grid">
     <label class="ad-f"><span>نوع المساعدة</span><input data-c="type" list="distTypeList" placeholder="أرز، وجبات، طرود…"></label>
     <label class="ad-f"><span>الوحدة</span><input data-c="unit" placeholder="وجبة / كيس / طرد"></label>
     <label class="ad-f"><span>طريقة الحساب</span><select data-c="mode">${Object.entries(MODES).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select></label>
     <label class="ad-f" data-m="family"><span>الكمية لكل أسرة</span><input data-c="perFamily" type="number" min="0" step="any"></label>
     <label class="ad-f" data-m="person"><span>الكمية لكل فرد</span><input data-c="perPerson" type="number" min="0" step="any"></label>
     <label class="ad-f ad-chk" data-m="person"><input data-c="round" type="checkbox"><span>تقريب الحصة لعدد صحيح للأعلى</span></label>
     <label class="ad-f" data-m="tiers"><span>أسرة 1–3 أفراد</span><input data-c="t1" type="number" min="0" step="any"></label>
     <label class="ad-f" data-m="tiers"><span>أسرة 4–6 أفراد</span><input data-c="t2" type="number" min="0" step="any"></label>
     <label class="ad-f" data-m="tiers"><span>أسرة 7 فأكثر</span><input data-c="t3" type="number" min="0" step="any"></label>
     <label class="ad-f"><span>الكمية المتوفرة (اختياري)</span><input data-c="stock" type="number" min="0" step="any" placeholder="مثال: 500"></label>
    </div>
    <div class="ad-calc-sum" id="adCalcSum" aria-live="polite"></div>
   </section>
   <div class="ad-tools">
    <label class="ad-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg><input type="search" id="adQ" placeholder="ابحث باسم المندوب أو المنطقة أو الجوال أو اسم عائلة"></label>
    <div class="ad-chips" role="group" aria-label="تصفية"><button type="button" data-f="all" class="on">الكل</button><button type="button" data-f="empty">بلا عائلات</button><button type="button" data-f="unassigned">عائلات بلا مندوب</button></div>
   </div>
   <div class="ad-grid" id="adGrid" aria-live="polite"></div>
  </div>`;
  const $=s=>root.querySelector(s);

  // تعبئة الحاسبة
  root.querySelectorAll('[data-c]').forEach(el=>{
    const k=el.dataset.c;if(el.type==='checkbox')el.checked=!!S.calc[k];else el.value=S.calc[k]??'';
    el.addEventListener(el.tagName==='SELECT'||el.type==='checkbox'?'change':'input',()=>{
      S.calc[k]=el.type==='checkbox'?el.checked:el.type==='number'?(el.value===''?'':Number(el.value)):el.value;
      writeJSON(CALC,S.calc);syncModes();draw();
    });
  });
  function syncModes(){root.querySelectorAll('[data-m]').forEach(el=>el.hidden=el.dataset.m!==S.calc.mode)}
  syncModes();

  $('#adQ').addEventListener('input',e=>{S.q=e.target.value;drawGrid()});
  root.querySelector('.ad-chips').addEventListener('click',e=>{const b=e.target.closest('[data-f]');if(!b)return;S.filter=b.dataset.f;root.querySelectorAll('.ad-chips button').forEach(x=>x.classList.toggle('on',x===b));drawGrid()});
  root.addEventListener('click',async e=>{
    const a=e.target.closest('[data-act]');if(!a||!root.contains(a))return;
    const id=a.closest('[data-id]')?.dataset.id,d=S.items.find(x=>x.id===id);
    switch(a.dataset.act){
      case 'new':if(ro())return say('هذا الحساب للعرض فقط');openSheet(null);break;
      case 'refresh':buildFamilies();await load();say('تم تحديث المناديب');break;
      case 'export-all':exportAll();break;
      case 'open':openSheet(d);break;
      case 'xlsx':exportOne(d);break;
      case 'wa':whatsapp(d);break;
      case 'dist':registerDist(d);break;
      case 'assign':{const sel=a.closest('tr')?.querySelector('select');const to=S.items.find(x=>x.id===sel?.value);if(!to)return say('اختر المندوب');a.disabled=true;await save({...to,families:[...to.families,a.dataset.key]},{silent:true});say('تم تعيين العائلة للمندوب '+to.name);break}
    }
  });

  function draw(){drawKpis();drawCalc();drawGrid();if(S.sheet)S.sheet.refresh()}
  function drawKpis(){
    const own=owner(),assigned=[...FAM.keys()].filter(k=>own.has(k)).length;
    let mem=0;own.forEach((_,k)=>{const f=FAM.get(k);if(f)mem+=f.members});
    const pct=FAM.size?Math.round(assigned/FAM.size*100):0;
    $('#adKpis').innerHTML=[
      ['عدد المناديب',fmt(S.items.length),''],
      ['عائلات مغطاة',fmt(assigned),`${pct}% من ${fmt(FAM.size)} عائلة`],
      ['أفراد مغطون',fmt(mem),''],
      ['عائلات بلا مندوب',fmt(FAM.size-assigned),FAM.size-assigned?'اضغط «عائلات بلا مندوب» لتعيينها':'التغطية كاملة ✓']
    ].map(([t,v,s],i)=>`<div class="ad-kpi ${i===3&&FAM.size-assigned?'warn':''}"><span>${t}</span><b>${v}</b>${s?`<small>${s}</small>`:''}${i===1?`<i class="ad-bar"><i style="width:${pct}%"></i></i>`:''}</div>`).join('');
  }
  function drawCalc(){
    const c=S.calc,all=stats(S.items.flatMap(d=>d.families)),stock=c.stock===''?null:Number(c.stock);
    let stockHtml='';
    if(stock!==null&&Number.isFinite(stock)){
      const diff=Math.round((stock-all.need)*100)/100,p=all.need?Math.min(100,Math.round(stock/all.need*100)):100;
      stockHtml=`<div class="ad-stock ${diff<0?'bad':'ok'}"><div><b>${diff<0?'عجز':'فائض'}: ${fmt(Math.abs(diff))} ${esc(c.unit)}</b><small>المتوفر ${fmt(stock)} مقابل المطلوب ${fmt(all.need)} — يغطي ${p}%</small></div><i class="ad-bar"><i style="width:${p}%"></i></i></div>`;
    }
    $('#adCalcSum').innerHTML=`<div class="ad-total"><span>إجمالي المطلوب لكل المناديب${c.type?' من «'+esc(c.type)+'»':''}</span><b>${fmt(all.need)} <small>${esc(c.unit)}</small></b><small>${fmt(all.fam)} أسرة · ${fmt(all.mem)} فرد · ${esc(calcText(c))}</small></div>${stockHtml}`;
  }
  function drawGrid(){
    const grid=$('#adGrid');
    if(S.filter==='unassigned')return drawUnassigned(grid);
    const q=norm(S.q);
    const list=S.items.filter(d=>{
      if(S.filter==='empty'&&d.families.length)return false;
      if(!q)return true;
      if(norm([d.name,d.area,d.phone,d.notes].join(' ')).includes(q))return true;
      return d.families.some(k=>{const f=FAM.get(k);return f&&norm(f.name+' '+f.id).includes(q)});
    });
    if(!S.items.length){grid.innerHTML=`<div class="ad-empty-big"><b>لا يوجد مناديب بعد</b><p>أضف أول مندوب (الاسم، الجوال، المنطقة)، ثم أضف عائلات منطقته بالبحث أو بلصق قائمة أسماء/هويات دفعة واحدة.</p>${ro()?'':'<button type="button" class="btn primary" data-act="new">＋ إضافة أول مندوب</button>'}</div>`;return}
    if(!list.length){grid.innerHTML='<p class="ad-empty">لا نتائج مطابقة</p>';return}
    grid.innerHTML=list.map(d=>{
      const s=stats(d.families);
      return `<article class="ad-card" data-id="${esc(d.id)}">
       <div class="ad-card-top"><span class="ad-av">${esc((d.name||'؟').trim().charAt(0))}</span><div class="ad-card-id"><b>${esc(d.name)}</b><small>${d.area?'📍 '+esc(d.area):'بدون منطقة'}</small></div>
        ${d.phone?`<a class="ad-ph" href="tel:${esc(d.phone)}" dir="ltr">${esc(d.phone)}</a>`:''}</div>
       <div class="ad-card-stats"><div><b>${fmt(s.fam)}</b><span>أسرة</span></div><div><b>${fmt(s.mem)}</b><span>فرد</span></div><div><b>${fmt(s.kids)}</b><span>طفل</span></div></div>
       <div class="ad-need"><span>حصة المندوب${S.calc.type?' من '+esc(S.calc.type):''}</span><b>${fmt(s.need)} <small>${esc(S.calc.unit)}</small></b></div>
       ${s.missing?`<div class="ad-warn">⚠ ${s.missing} عائلة في الكشف لم تعد موجودة في السجل</div>`:''}
       <div class="ad-card-acts"><button type="button" class="btn primary" data-act="open">فتح الكشف</button><button type="button" class="btn" data-act="xlsx">Excel</button>${d.phone?'<button type="button" class="btn" data-act="wa" title="إرسال الحصة للمندوب عبر واتساب">واتساب</button>':''}${ro()?'':'<button type="button" class="btn" data-act="dist" title="تسجيل التوزيع لعائلات هذا المندوب">تسجيل التسليم</button>'}</div>
      </article>`}).join('');
  }
  function drawUnassigned(grid){
    const own=owner(),q=norm(S.q);
    const list=[...FAM.values()].filter(f=>!own.has(f.key)&&(!q||norm(f.name+' '+f.id+' '+f.address+' '+f.phone).includes(q))).sort((a,b)=>a.name.localeCompare(b.name,'ar'));
    if(!list.length){grid.innerHTML='<p class="ad-empty">كل العائلات لها مندوب ✓</p>';return}
    const opts=S.items.map(d=>`<option value="${esc(d.id)}">${esc(d.name)}${d.area?' — '+esc(d.area):''}</option>`).join('');
    grid.innerHTML=`<div class="ad-un"><div class="ad-un-head"><b>${fmt(list.length)} عائلة بلا مندوب</b><small>عيّن كل عائلة لمندوب من هنا مباشرة، أو افتح كشف المندوب واستخدم «لصق قائمة».</small></div>
     <div class="ad-tablewrap"><table class="ad-table"><thead><tr><th>#</th><th>رب الأسرة</th><th>الهوية</th><th>الأفراد</th><th>العنوان</th>${ro()||!S.items.length?'':'<th>تعيين لمندوب</th>'}</tr></thead><tbody>
     ${list.slice(0,400).map((f,i)=>`<tr><td>${i+1}</td><td><b>${esc(f.name)}</b></td><td dir="ltr">${esc(f.id||'—')}</td><td>${f.members}</td><td>${esc(f.address||'—')}</td>${ro()||!S.items.length?'':`<td class="ad-assign"><select aria-label="اختر المندوب"><option value="">اختر…</option>${opts}</select><button type="button" class="btn" data-act="assign" data-key="${esc(f.key)}">تعيين</button></td>`}</tr>`).join('')}
     </tbody></table></div>${list.length>400?`<p class="ad-empty">يعرض أول 400 — استخدم البحث لتضييق النتائج</p>`:''}</div>`;
  }

  /* ---------- كشف المندوب (نافذة كاملة) ---------- */
  function openSheet(d){
    if(S.sheet)S.sheet.close(true);
    const draft=d?{...d,families:[...d.families]}:{id:'',name:'',phone:'',area:'',notes:'',families:[],updatedAt:0};
    const original=JSON.stringify(draft);
    const ov=document.createElement('div');ov.className='ad-ov';
    ov.innerHTML=`<div class="ad-sheet" role="dialog" aria-modal="true" aria-label="كشف المندوب">
     <header class="ad-sh-head"><span class="ad-av lg" data-av></span><div class="ad-sh-title"><b data-title></b><small data-sub></small></div><button type="button" class="ad-x" data-s="close" aria-label="إغلاق">✕</button></header>
     <div class="ad-sh-body">
      <section class="ad-sh-info">
       <label class="ad-f"><span>اسم المندوب *</span><input data-d="name" maxlength="120" placeholder="مثال: أبو خالد"></label>
       <label class="ad-f"><span>رقم الجوال</span><input data-d="phone" inputmode="tel" dir="ltr" maxlength="20" placeholder="059xxxxxxx"></label>
       <label class="ad-f"><span>المنطقة</span><input data-d="area" maxlength="120" placeholder="مثال: البلوك الشمالي / شارع المدرسة"></label>
       <label class="ad-f ad-wide"><span>ملاحظات</span><input data-d="notes" maxlength="2000" placeholder="اختياري"></label>
      </section>
      <div class="ad-sh-stats" data-stats></div>
      ${ro()?'':`<section class="ad-add">
       <div class="ad-tabs" role="tablist"><button type="button" role="tab" data-tab="search" class="on">بحث وإضافة</button><button type="button" role="tab" data-tab="paste">✦ لصق قائمة ذكي</button><button type="button" role="tab" data-tab="suggest">اقتراحات المنطقة</button></div>
       <div data-pane="search"><input type="search" class="ad-in" data-in="search" placeholder="اسم رب الأسرة أو أي فرد، رقم هوية، أو جوال"><div class="ad-results" data-out="search"></div></div>
       <div data-pane="paste" hidden><textarea class="ad-in" data-in="paste" rows="5" placeholder="الصق أسماء أو أرقام هويات عائلات المنطقة — كل واحد في سطر، أو مفصولة بفواصل، أو عمود من Excel.&#10;هوية أي فرد في الأسرة تكفي."></textarea><div class="ad-results" data-out="paste"></div></div>
       <div data-pane="suggest" hidden><p class="ad-muted">عائلات بلا مندوب يشبه عنوانها اسم المنطقة المكتوب أعلاه.</p><div class="ad-results" data-out="suggest"></div></div>
      </section>`}
      <section class="ad-fams">
       <div class="ad-fams-head"><b>كشف العائلات</b><input type="search" class="ad-in sm" data-in="filter" placeholder="بحث داخل الكشف"></div>
       <div class="ad-tablewrap"><table class="ad-table"><thead><tr><th>#</th><th>رب الأسرة</th><th>الهوية</th><th>الجوال</th><th>الأفراد</th><th>الأطفال</th><th>الحصة</th>${ro()?'':'<th></th>'}</tr></thead><tbody data-rows></tbody></table></div>
      </section>
     </div>
     <footer class="ad-sh-foot">
      ${ro()?'':'<button type="button" class="btn primary" data-s="save">حفظ الكشف</button>'}
      <button type="button" class="btn" data-s="xlsx">تصدير Excel</button>
      <button type="button" class="btn" data-s="wa">واتساب للمندوب</button>
      ${ro()?'':'<button type="button" class="btn" data-s="dist">تسجيل التسليم</button><span class="ad-grow"></span><button type="button" class="btn danger" data-s="delete">حذف المندوب</button>'}
     </footer></div>`;
    document.body.append(ov);document.body.classList.add('ad-lock');
    const q=s=>ov.querySelector(s);
    ov.querySelectorAll('[data-d]').forEach(el=>{el.value=draft[el.dataset.d]||'';if(ro())el.readOnly=true;el.addEventListener('input',()=>{draft[el.dataset.d]=el.value;head();if(el.dataset.d==='area'&&tab==='suggest')suggest()})});
    let tab='search',pasteRes=[],filterQ='';
    const dirty=()=>JSON.stringify(draft)!==original;

    function head(){
      q('[data-av]').textContent=(draft.name||'؟').trim().charAt(0)||'؟';
      q('[data-title]').textContent=draft.name||'مندوب جديد';
      q('[data-sub]').textContent=[draft.area,draft.phone].filter(Boolean).join(' · ')||'أدخل بيانات المندوب ثم أضف العائلات';
    }
    function drawStats(){
      const s=stats(draft.families);
      q('[data-stats]').innerHTML=`<div><b>${fmt(s.fam)}</b><span>أسرة</span></div><div><b>${fmt(s.mem)}</b><span>فرد</span></div><div><b>${fmt(s.kids)}</b><span>طفل</span></div><div class="hl"><b>${fmt(s.need)} <small>${esc(S.calc.unit)}</small></b><span>الحصة${S.calc.type?' من '+esc(S.calc.type):''} · ${esc(MODES[S.calc.mode])}</span></div>`;
    }
    function drawRows(){
      const fq=norm(filterQ);
      const rows=draft.families.map(k=>({k,f:FAM.get(k)})).filter(({k,f})=>!fq||norm(f?f.name+' '+f.id+' '+f.phone:k).includes(fq))
        .sort((a,b)=>(a.f?.name||'').localeCompare(b.f?.name||'','ar'));
      q('[data-rows]').innerHTML=rows.length?rows.map(({k,f},i)=>f?`<tr><td>${i+1}</td><td><b>${esc(f.name)}</b>${f.address?`<small class="ad-sub">${esc(f.address)}</small>`:''}</td><td dir="ltr">${esc(f.id||'—')}</td><td dir="ltr">${esc(f.phone||'—')}</td><td>${f.members}</td><td>${f.children}</td><td><b>${fmt(share(f))}</b></td>${ro()?'':`<td><button type="button" class="ad-rm" data-rm="${esc(k)}" aria-label="إزالة من الكشف">✕</button></td>`}</tr>`
        :`<tr class="ad-missing"><td>${i+1}</td><td colspan="6">عائلة لم تعد في السجل (${esc(k.replace(/^(id|name):/,''))})</td>${ro()?'':`<td><button type="button" class="ad-rm" data-rm="${esc(k)}">✕</button></td>`}</tr>`).join('')
        :`<tr><td colspan="8"><div class="ad-empty">${draft.families.length?'لا نتائج':'لا عائلات بعد — أضفها من الأعلى'}</div></td></tr>`;
    }
    function famLine(f,extra=''){
      const own=owner().get(f.key),mine=draft.families.includes(f.key);
      return `<div class="ad-res"><div><b>${esc(f.name)}</b><small>${esc(f.id||'بدون هوية')} · ${f.members} فرد${f.address?' · '+esc(f.address):''}${extra}</small>${own&&own.id!==draft.id?`<small class="ad-tag">تابعة لـ ${esc(own.name)} — ستُنقل</small>`:''}</div>${mine?'<span class="ad-in-list">✓ في الكشف</span>':`<button type="button" class="btn sm" data-add="${esc(f.key)}">＋ إضافة</button>`}</div>`;
    }
    function search(){
      const v=q('[data-in="search"]').value,out=q('[data-out="search"]');
      const t=norm(v),d=digits(v);
      if(t.length<2&&d.length<3){out.innerHTML='';return}
      const res=[];
      for(const f of FAM.values()){
        let hit=norm(f.name).includes(t)||(d.length>=3&&(f.id.includes(d)||digits(f.phone).includes(d)||f.ids.some(x=>x.includes(d))));
        let via='';
        if(!hit&&t.length>=3){const m=f.memberNames.find(x=>norm(x.name).includes(t));if(m){hit=true;via=' · عبر '+m.label}}
        if(hit)res.push([f,via]);if(res.length>=30)break;
      }
      out.innerHTML=res.length?res.slice(0,12).map(([f,via])=>famLine(f,esc(via))).join(''):'<p class="ad-muted">لا توجد عائلة مطابقة</p>';
    }
    let pasteIx=null;
    function pasteCompute(){
      const txt=q('[data-in="paste"]').value,M=window.MooodMatch;
      if(!M||!txt.trim()){pasteRes=[];return}
      pasteIx=pasteIx||M.buildIndex([...FAM.values()].map(f=>({key:f.key,name:f.name,id:f.id,ids:[f.id,...f.ids],phones:[f.phone,f.phone2].filter(Boolean),alt:f.memberNames})));
      pasteRes=M.matchAll(M.parse(txt),pasteIx);
    }
    function paste(){
      const out=q('[data-out="paste"]');
      if(!window.MooodMatch){out.innerHTML='<p class="ad-muted">محرك المطابقة غير محمّل</p>';return}
      if(!pasteRes.length){out.innerHTML=q('[data-in="paste"]').value.trim()?'<p class="ad-muted">لم أجد أسماء أو هويات في النص</p>':'';return}
      const pick=r=>r.choice?FAM.get(r.choice):null;
      const ready=pasteRes.filter(r=>r.status!=='dup'&&pick(r)&&!draft.families.includes(r.choice));
      const cnt=s=>pasteRes.filter(r=>r.status===s).length;
      out.innerHTML=`<div class="ad-pchips"><span class="ok"><b>${ready.length}</b> جاهز للإضافة</span>${pasteRes.filter(r=>pick(r)&&draft.families.includes(r.choice)).length?`<span class="mute"><b>${pasteRes.filter(r=>pick(r)&&draft.families.includes(r.choice)).length}</b> موجود في الكشف</span>`:''}${cnt('ambiguous')+cnt('maybe')?`<span class="warn"><b>${cnt('ambiguous')+cnt('maybe')}</b> يحتاج اختيار</span>`:''}${cnt('none')?`<span class="bad"><b>${cnt('none')}</b> غير موجود</span>`:''}${cnt('dup')?`<span class="mute"><b>${cnt('dup')}</b> مكرر</span>`:''}</div>
       <div class="ad-plist">${pasteRes.map((r,i)=>{
         const f=pick(r);
         if(r.status==='ok'||r.status==='dup')return `<div class="ad-pr ${r.status==='dup'?'mute':'ok'}"><span class="ad-praw">${esc(r.entry.raw)}</span><span>← <b>${esc(f?.name||'')}</b> <small>${esc(f?.id||'')}${r.picks[0].via==='alt'?' · عبر '+esc(r.picks[0].label):''}${r.status==='dup'?' · مكرر':''}${r.warn?' · ⚠ '+esc(r.warn):''}</small></span></div>`;
         if(r.picks.length)return `<div class="ad-pr warn"><span class="ad-praw">${esc(r.entry.raw)}</span><select data-pick="${i}"><option value="">— اختر —</option>${r.picks.map(p=>`<option value="${esc(p.item.key)}" ${r.choice===p.item.key?'selected':''}>${esc(p.item.name)} · ${esc(p.item.id||'—')} · ${p.score}%</option>`).join('')}</select></div>`;
         return `<div class="ad-pr bad"><span class="ad-praw">${esc(r.entry.raw)}</span><small>${esc(r.note||'غير موجود في السجل')}</small></div>`;
       }).join('')}</div>
       ${ready.length?`<button type="button" class="btn primary" data-addall>＋ إضافة ${ready.length} عائلة للكشف</button>`:''}`;
    }
    function suggest(){
      const out=q('[data-out="suggest"]');if(!out)return;
      const words=norm(draft.area).split(' ').filter(w=>w.length>=3);
      if(!words.length){out.innerHTML='<p class="ad-muted">اكتب اسم المنطقة في بيانات المندوب أولاً.</p>';return}
      const own=owner();
      const list=[...FAM.values()].filter(f=>!own.has(f.key)&&!draft.families.includes(f.key)&&f.address&&words.some(w=>norm(f.address).includes(w)));
      out.innerHTML=list.length?`<button type="button" class="btn primary" data-addsug>＋ إضافة كل الاقتراحات (${list.length})</button>`+list.slice(0,40).map(f=>famLine(f)).join(''):'<p class="ad-muted">لا توجد عائلات بلا مندوب بعنوان مشابه.</p>';
      out._list=list;
    }
    const add=keys=>{let n=0;for(const k of keys)if(k&&!draft.families.includes(k)){draft.families.push(k);n++}refresh();return n};
    function refresh(){head();drawStats();drawRows();if(!ro()){if(tab==='search')search();if(tab==='paste')paste();if(tab==='suggest')suggest()}}

    ov.addEventListener('input',e=>{
      const k=e.target.dataset?.in;
      if(k==='search')search();
      if(k==='filter'){filterQ=e.target.value;drawRows()}
      if(k==='paste'){clearTimeout(ov._t);ov._t=setTimeout(()=>{pasteCompute();paste()},400)}
    });
    ov.addEventListener('change',e=>{const s=e.target.closest('[data-pick]');if(!s)return;pasteRes[+s.dataset.pick].choice=s.value;
      const r=pasteRes[+s.dataset.pick];
      if(s.value&&pasteRes.some(o=>o!==r&&o.choice===s.value&&o.status!=='dup')){r.status='dup';r.picks=r.picks.filter(p=>p.item.key===s.value)}
      paste();
    });
    ov.addEventListener('click',async e=>{
      if(e.target===ov)return close();
      const t=e.target.closest('[data-tab]');
      if(t){tab=t.dataset.tab;ov.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('on',b===t));ov.querySelectorAll('[data-pane]').forEach(p=>p.hidden=p.dataset.pane!==tab);refresh();ov.querySelector(`[data-pane="${tab}"] .ad-in`)?.focus();return}
      const a=e.target.closest('[data-add]');if(a){add([a.dataset.add]);return}
      if(e.target.closest('[data-addall]')){const n=add(pasteRes.filter(r=>r.status!=='dup'&&r.choice&&FAM.get(r.choice)).map(r=>r.choice));say(`أُضيفت ${n} عائلة — اضغط «حفظ الكشف»`);return}
      if(e.target.closest('[data-addsug]')){const n=add((q('[data-out="suggest"]')._list||[]).map(f=>f.key));say(`أُضيفت ${n} عائلة — راجعها ثم احفظ`);return}
      const rm=e.target.closest('[data-rm]');if(rm){draft.families=draft.families.filter(k=>k!==rm.dataset.rm);refresh();return}
      const s=e.target.closest('[data-s]')?.dataset.s;if(!s)return;
      if(s==='close')return close();
      if(s==='xlsx')return exportOne(draft);
      if(s==='wa')return whatsapp(draft);
      if(s==='dist')return registerDist(draft,dirty());
      if(s==='save'){
        if((draft.name||'').trim().length<2){say('اكتب اسم المندوب');q('[data-d="name"]').focus();return}
        draft.phone=digits(draft.phone);
        if(draft.phone&&(draft.phone.length<7||draft.phone.length>15)){say('رقم الجوال غير صحيح');return}
        const btn=e.target.closest('[data-s]');btn.disabled=true;
        const id=await save(draft);btn.disabled=false;
        if(id){const fresh=S.items.find(x=>x.id===(typeof id==='string'?id:draft.id));if(fresh){Object.assign(draft,{...fresh,families:[...fresh.families]})}close(true)}
        return;
      }
      if(s==='delete'){
        if(!draft.id){close(true);return}
        if(!confirm(`حذف المندوب «${draft.name}»؟ العائلات لا تُحذف من السجل، وتصبح بلا مندوب.`))return;
        try{const r=await api(API,{method:'POST',body:JSON.stringify({action:'delete',id:draft.id})});S.items=r.items||[];writeJSON(CACHE,{items:S.items,at:Date.now()});say('تم حذف المندوب');close(true);draw()}catch(err){say(err.message||'تعذّر الحذف')}
      }
    });
    const key=e=>{if(e.key==='Escape')close()};document.addEventListener('keydown',key);
    function close(force){
      if(!force&&!ro()&&dirty()&&!confirm('لم تحفظ التعديلات على الكشف. إغلاق دون حفظ؟'))return;
      ov.remove();document.removeEventListener('keydown',key);document.body.classList.remove('ad-lock');S.sheet=null;
    }
    S.sheet={close,refresh:()=>{drawStats();drawRows()}};
    refresh();setTimeout(()=>q(draft.name?'[data-in="search"]':'[data-d="name"]')?.focus(),60);
  }

  /* ---------- واتساب وتسجيل التسليم ---------- */
  function whatsapp(d){
    if(!d?.phone)return say('لا يوجد رقم جوال لهذا المندوب');
    const s=stats(d.families),c=S.calc;
    let p=digits(d.phone);if(p.startsWith('00'))p=p.slice(2);else if(p.startsWith('0'))p='970'+p.slice(1);else if(p.length===9)p='970'+p;
    const msg=[`السلام عليكم ${d.name}`,c.type?`توزيع: ${c.type}`:'كشف عائلات منطقتك',d.area?`المنطقة: ${d.area}`:'',`عدد الأسر: ${s.fam}`,`عدد الأفراد: ${s.mem}`,`الكمية المخصصة لك: ${fmt(s.need)} ${c.unit||''}`,`طريقة الحساب: ${calcText(c)}`,'— إدارة مخيم أبو عريبان'].filter(Boolean).join('\n');
    window.open('https://wa.me/'+p+'?text='+encodeURIComponent(msg),'_blank','noopener');
  }
  function registerDist(d,unsaved){
    if(ro())return say('هذا الحساب للعرض فقط');
    if(typeof window.openDistBulkRegisterWith!=='function')return say('نافذة التسجيل الجماعي غير متاحة');
    const fams=d.families.map(k=>FAM.get(k)).filter(Boolean);
    if(!fams.length)return say('لا توجد عائلات في كشف هذا المندوب');
    const c=S.calc,uniform=c.mode==='family'||new Set(fams.map(f=>share(f))).size===1;
    const detail=[`توزيع ميداني عبر المندوب: ${d.name}${d.area?' — '+d.area:''}`,uniform?'':`الحصص حسب ${MODES[c.mode]}: ${calcText(c)}`].filter(Boolean).join('\n');
    S.sheet?.close(true);
    window.openDistBulkRegisterWith(fams.map(f=>f.bulkKey),{type:c.type,unit:c.unit,qty:uniform?share(fams[0]):'',details:detail,qtyByKey:uniform?null:new Map(fams.map(f=>[f.bulkKey,share(f)])),qtyLabel:calcText(c)});
    say(`تم تحديد ${fams.length} عائلة${uniform?'':' وحصة كل أسرة محسوبة بدقة'}. راجع ثم احفظ التوزيع.`+(unsaved?' (تنبيه: تعديلات الكشف غير المحفوظة لم تُحفظ)':''));
  }

  /* ---------- Excel ---------- */
  const C={deep:'FF123A37',green:'FF075C4D',soft:'FFF0F8F4',line:'FFD2E6DD',ink:'FF142D2D',muted:'FF48605B',gold:'FFFFF4D8',white:'FFFFFFFF'};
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
  function delegateSheet(wb,d,title){
    const COLS=['م','اسم رب الأسرة','رقم الهوية','رقم الجوال','عدد الأفراد','الأطفال',`الحصة (${S.calc.unit||'وحدة'})`,'استلم ✓','التوقيع / البصمة'];
    const W=[6,34,15,15,11,9,13,9,24];
    const ws=wb.addWorksheet(sheetName(wb,d.name),{views:[{rightToLeft:true,state:'frozen',ySplit:7}],pageSetup:{paperSize:9,orientation:'portrait',fitToPage:true,fitToWidth:1,fitToHeight:0,horizontalCentered:true,margins:{left:.3,right:.3,top:.45,bottom:.5,header:.2,footer:.25}},headerFooter:{oddFooter:`&R${d.name}&Cصفحة &P من &N&L&D`}});
    ws.columns=W.map(w=>({width:w}));
    const s=stats(d.families),c=S.calc;
    band(ws,1,'مخيم أبو عريبان',COLS.length,{font:font({size:16,bold:true,color:{argb:C.white}}),fill:fill(C.deep),alignment:{horizontal:'center',vertical:'middle'},h:30});
    band(ws,2,title||`كشف توزيع ميداني — المندوب ${d.name}`,COLS.length,{font:font({size:13,bold:true,color:{argb:C.white}}),fill:fill(C.green),alignment:{horizontal:'center',vertical:'middle'},h:24});
    infoRow(ws,3,[['المندوب',d.name],['الجوال',d.phone||'—'],['المنطقة',d.area||'—']],COLS.length);
    infoRow(ws,4,[['نوع المساعدة',c.type||'—'],['طريقة الحساب',calcText(c)],['تاريخ الكشف',new Date().toLocaleDateString('ar-EG')]],COLS.length);
    infoRow(ws,5,[['عدد الأسر',fmt(s.fam)],['عدد الأفراد',fmt(s.mem)],['إجمالي الحصة',`${fmt(s.need)} ${c.unit||''}`]],COLS.length);
    ws.getCell(5,7).fill=fill(C.gold);
    const h=ws.getRow(7);h.values=COLS;h.height=26;
    h.eachCell(x=>{x.font=font({bold:true,color:{argb:C.white}});x.fill=fill(C.green);x.alignment={horizontal:'center',vertical:'middle',wrapText:true};x.border=border});
    ws.pageSetup.printTitlesRow='7:7';
    const fams=d.families.map(k=>FAM.get(k)).filter(Boolean).sort((a,b)=>a.name.localeCompare(b.name,'ar'));
    fams.forEach((f,i)=>{
      const r=ws.addRow([i+1,f.name,f.id||'',f.phone||'',f.members,f.children,share(f),'☐','']);r.height=24;
      r.eachCell({includeEmpty:true},(x,col)=>{x.border=border;x.font=font();x.alignment={horizontal:col===2?'right':'center',vertical:'middle'};if(i%2)x.fill=fill(C.soft)});
      r.getCell(3).numFmt='@';r.getCell(4).numFmt='@';r.getCell(7).font=font({bold:true});
    });
    const first=8,last=7+fams.length;
    const t=ws.addRow(['','الإجمالي','','',fams.length?{formula:`SUM(E${first}:E${last})`,result:s.mem}:0,fams.length?{formula:`SUM(F${first}:F${last})`,result:s.kids}:0,fams.length?{formula:`SUM(G${first}:G${last})`,result:s.need}:0,'','']);
    t.height=26;t.eachCell({includeEmpty:true},x=>{x.font=font({bold:true,color:{argb:C.white}});x.fill=fill(C.deep);x.alignment={horizontal:'center',vertical:'middle'};x.border=border});
    ws.addRow([]);
    const sig=ws.addRow(['','توقيع المندوب: ........................','','','','توقيع المسؤول: ........................']);
    ws.mergeCells(sig.number,2,sig.number,4);ws.mergeCells(sig.number,6,sig.number,9);sig.height=30;
    sig.eachCell(x=>{x.font=font({bold:true,color:{argb:C.muted}});x.alignment={horizontal:'right',vertical:'middle'}});
    return ws;
  }
  function summarySheet(wb,list,title){
    const COLS=['م','المندوب','الجوال','المنطقة','عدد الأسر','الأفراد','الأطفال',`الكمية المطلوبة (${S.calc.unit||'وحدة'})`,'توقيع الاستلام'];
    const ws=wb.addWorksheet('ملخص المناديب',{views:[{rightToLeft:true,state:'frozen',ySplit:6}],pageSetup:{paperSize:9,orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0,horizontalCentered:true}});
    ws.columns=[6,26,15,24,11,11,10,18,22].map(w=>({width:w}));
    const c=S.calc,all=stats(list.flatMap(d=>d.families));
    band(ws,1,'مخيم أبو عريبان',COLS.length,{font:font({size:16,bold:true,color:{argb:C.white}}),fill:fill(C.deep),alignment:{horizontal:'center',vertical:'middle'},h:30});
    band(ws,2,title||'ملخص توزيع المناديب',COLS.length,{font:font({size:13,bold:true,color:{argb:C.white}}),fill:fill(C.green),alignment:{horizontal:'center',vertical:'middle'},h:24});
    infoRow(ws,3,[['نوع المساعدة',c.type||'—'],['طريقة الحساب',calcText(c)],['تاريخ الكشف',new Date().toLocaleDateString('ar-EG')]],COLS.length);
    const stock=c.stock===''?null:Number(c.stock);
    infoRow(ws,4,[['عدد المناديب',fmt(list.length)],['إجمالي المطلوب',`${fmt(all.need)} ${c.unit||''}`],['المتوفر / الفرق',stock===null?'—':`${fmt(stock)} / ${stock-all.need<0?'عجز':'فائض'} ${fmt(Math.abs(stock-all.need))}`]],COLS.length);
    const h=ws.getRow(6);h.values=COLS;h.height=26;ws.pageSetup.printTitlesRow='6:6';
    h.eachCell(x=>{x.font=font({bold:true,color:{argb:C.white}});x.fill=fill(C.green);x.alignment={horizontal:'center',vertical:'middle',wrapText:true};x.border=border});
    list.forEach((d,i)=>{const s=stats(d.families);const r=ws.addRow([i+1,d.name,d.phone||'',d.area||'',s.fam,s.mem,s.kids,s.need,'']);r.height=24;
      r.eachCell({includeEmpty:true},(x,col)=>{x.border=border;x.font=font({bold:col===8});x.alignment={horizontal:[2,4].includes(col)?'right':'center',vertical:'middle'};if(i%2)x.fill=fill(C.soft)});r.getCell(3).numFmt='@'});
    const f=7,l=6+list.length;
    const t=ws.addRow(['','الإجمالي','','',...['E','F','G','H'].map((col,j)=>list.length?{formula:`SUM(${col}${f}:${col}${l})`,result:[all.fam,all.mem,all.kids,all.need][j]}:0),'']);
    t.height=26;t.eachCell({includeEmpty:true},x=>{x.font=font({bold:true,color:{argb:C.white}});x.fill=fill(C.deep);x.alignment={horizontal:'center',vertical:'middle'};x.border=border});
  }
  async function download(wb,name){
    const buf=await wb.xlsx.writeBuffer();
    const url=URL.createObjectURL(new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
    const a=document.createElement('a');a.href=url;a.download=String(name).replace(/[\\/:*?"<>|\u0000-\u001f]/g,' ').replace(/\s+/g,' ').trim().slice(0,120)+'.xlsx';document.body.append(a);a.click();setTimeout(()=>{a.remove();URL.revokeObjectURL(url)},4000);
  }
  async function askTitle(suggested){
    if(typeof ctx.askTitle==='function'){const t=await ctx.askTitle({title:suggested,subtitle:''},'excel');return t}
    return prompt('عنوان الكشف',suggested);
  }
  async function exportOne(d){
    if(!d)return;
    if(!d.families.length)return say('لا توجد عائلات في كشف هذا المندوب');
    const title=await askTitle(`كشف ${S.calc.type?'توزيع '+S.calc.type:'عائلات'} — المندوب ${d.name}${d.area?' ('+d.area+')':''}`);if(!title)return;
    try{const X=await loadExcel(),wb=new X.Workbook();wb.creator='MOOD';wb.created=new Date();delegateSheet(wb,d,title);await download(wb,title);say('تم تصدير كشف المندوب '+d.name)}
    catch(e){console.error(e);say('تعذّر التصدير: '+(e.message||''))}
  }
  async function exportAll(){
    const list=S.items.filter(d=>d.families.length);
    if(!list.length)return say('لا يوجد مناديب لديهم عائلات');
    const title=await askTitle(`كشف توزيع المناديب${S.calc.type?' — '+S.calc.type:''}`);if(!title)return;
    try{const X=await loadExcel(),wb=new X.Workbook();wb.creator='MOOD';summarySheet(wb,list,title);list.forEach(d=>delegateSheet(wb,d,`${title} — ${d.name}`));await download(wb,title);say(`تم تصدير ${list.length} مندوب في ملف واحد (ملخص + ورقة لكل مندوب)`)}
    catch(e){console.error(e);say('تعذّر التصدير: '+(e.message||''))}
  }

  buildFamilies();
  draw();
  await load();
}

function readJSON(k,def){try{const v=JSON.parse(localStorage.getItem(k)||'null');return v??def}catch(_){return def}}
function writeJSON(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(_){}}
