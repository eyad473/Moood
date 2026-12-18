/* MOOD — المرحلة الخامسة: الأداء والسلاسة.
   طبقة عرض فقط: لا تغيّر البيانات ولا الحفظ ولا المزامنة.
   - تأجيل البحث أثناء الكتابة بدل إعادة الرسم مع كل حرف.
   - عرض الجداول الطويلة على دفعات مع زر «عرض المزيد». */
(function(){
  'use strict';
  const debounce=(fn,ms)=>{let t;return function(){clearTimeout(t);t=setTimeout(()=>{try{fn()}catch(e){console.warn('MOOD perf',e)}},ms)}};
  window.scheduleDistRender=debounce(()=>window.renderDistributions&&window.renderDistributions(),220);
  window.scheduleDistCoverageRender=debounce(()=>window.renderDistributionCoverage&&window.renderDistributionCoverage(),220);

  const STEP=150;
  const TABLES=[
    {tbody:'distTbody',render:'renderDistributions',keys:['distQ','distBeneficiary','distType','distFrom','distTo'],unit:'سجل'},
    {tbody:'distCoverageTbody',render:'renderDistributionCoverage',keys:['distCoverageScope','distCoverageType','distCoverageStatus','distCoverageSearch'],unit:'مستفيد'}
  ];
  const state=new Map(TABLES.map(t=>[t.tbody,{limit:STEP,key:null}]));
  function prep(t){
    const st=state.get(t.tbody);
    const key=t.keys.map(id=>document.getElementById(id)?.value||'').join('|');
    if(key!==st.key){st.key=key;st.limit=STEP}
    // السجلات تُبنى مباشرة بالحد المطلوب في دالة الرسم الأساسية (التوزيعات)
    if(t.tbody==='distTbody')window.__distRowLimit=st.limit;
  }
  function clip(t){
    const tb=document.getElementById(t.tbody);if(!tb)return;
    const st=state.get(t.tbody);
    tb.querySelectorAll('tr.ui-more-row').forEach(r=>r.remove());
    const rows=[...tb.rows].filter(r=>r.cells.length>1);
    const total=t.tbody==='distTbody'&&Number.isFinite(window.__distRowTotal)?Math.max(window.__distRowTotal,rows.length):rows.length;
    if(total<=st.limit)return;
    const rest=total-Math.min(rows.length,st.limit);
    for(let i=st.limit;i<rows.length;i++)rows[i].remove();
    const tr=document.createElement('tr');tr.className='ui-more-row no-print';
    const td=document.createElement('td');td.colSpan=20;
    const btn=document.createElement('button');btn.type='button';btn.className='btn ui-more-btn';
    btn.textContent=`عرض المزيد — متبقٍ ${rest.toLocaleString('ar-u-nu-latn')} ${t.unit}`;
    btn.addEventListener('click',()=>{st.limit+=STEP*2;const y=window.scrollY;window[t.render]();window.scrollTo({top:y,behavior:'instant'})});
    td.appendChild(btn);tr.appendChild(td);tb.appendChild(tr);
  }
  function wrap(){
    for(const t of TABLES){
      const cur=window[t.render];
      if(typeof cur!=='function'||cur.__moodPerf)continue;
      const w=function(){try{prep(t)}catch(e){}const r=cur.apply(this,arguments);try{clip(t)}catch(e){console.warn('MOOD perf clip',e)}return r};
      w.__moodPerf=true;window[t.render]=w;
    }
  }
  wrap();
  window.addEventListener('load',()=>setTimeout(wrap,0),{once:true});
})();
