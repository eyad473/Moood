/* MOOD — تحسين المرحلة الأولى: حركة الإغلاق للنوافذ، والأرقام المتحركة.
   عرض فقط: لا يقرأ ولا يكتب أي بيانات. */
(function(){
  'use strict';
  const reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)');
  const still=()=>!!(reduce&&reduce.matches);

  /* ---------- إغلاق ناعم للنوافذ ----------
     النوافذ تُغلق بإزالة class="show"؛ نبقيها ظاهرة لحظة قصيرة لتشغيل حركة الإغلاق. */
  function watchModals(){
    const seen=new WeakSet();
    const attach=m=>{
      if(seen.has(m))return;seen.add(m);
      let was=m.classList.contains('show'),timer=0;
      new MutationObserver(()=>{
        const now=m.classList.contains('show');
        if(now===was)return;was=now;
        clearTimeout(timer);
        if(now){m.classList.remove('mo-closing');return}
        if(still())return;
        m.classList.add('mo-closing');
        timer=setTimeout(()=>m.classList.remove('mo-closing'),200);
      }).observe(m,{attributes:true,attributeFilter:['class']});
    };
    document.querySelectorAll('.modal').forEach(attach);
    new MutationObserver(recs=>{for(const r of recs)for(const n of r.addedNodes){if(n.nodeType!==1)continue;if(n.classList?.contains('modal'))attach(n);n.querySelectorAll?.('.modal').forEach(attach)}})
      .observe(document.body,{childList:true,subtree:true});
  }

  /* ---------- الأرقام المتحركة ----------
     عند تغيّر رقم في بطاقات الإحصاء يتحرك بنعومة من قيمته السابقة إلى الجديدة. */
  const SEL=['.stat .num','.family-overview-card strong','.dist-stat b','.mini-stat b','.home-analysis-item strong','.ad-kpis b','.ad-kpis strong'];
  const parse=t=>{const m=/^(\D*?)(\d[\d,]*)(\D*)$/.exec(String(t).trim());if(!m)return null;const n=Number(m[2].replace(/,/g,''));return Number.isFinite(n)?{pre:m[1],n,suf:m[3],comma:m[2].includes(',')}:null};
  const fmt=(p,v)=>p.pre+(p.comma?Math.round(v).toLocaleString('en-US'):String(Math.round(v)))+p.suf;
  const ease=x=>1-Math.pow(1-x,3);
  const state=new WeakMap();
  function animate(el,fromN,to){
    const st=state.get(el)||{};state.set(el,st);
    cancelAnimationFrame(st.raf);
    const dur=Math.min(700,320+Math.log10(Math.abs(to.n-fromN)+1)*120),t0=performance.now();
    st.target=fmt(to,to.n);el.classList.add('mo-counting');
    const step=now=>{const k=Math.max(0,Math.min(1,(now-t0)/dur));const txt=k<1?fmt(to,fromN+(to.n-fromN)*ease(k)):st.target;st.writing=txt;el.textContent=txt;
      if(k<1)st.raf=requestAnimationFrame(step);else{st.raf=0;el.classList.remove('mo-counting')}};
    st.raf=requestAnimationFrame(step);
  }
  function onChange(el){
    const st=state.get(el)||{};state.set(el,st);
    const txt=el.textContent;
    if(txt===st.writing)return;               // كتابتنا نحن أثناء العد
    const to=parse(txt),from=st.last;st.last=to;
    if(!to||still()||!el.isConnected||!el.offsetParent)return;
    const fromN=from?from.n:0;
    if(fromN===to.n||(from&&(from.pre!==to.pre||from.suf!==to.suf)))return;
    if(!from&&to.n===0)return;
    if(!firstTime(el))return;                 // بعد أول عدّ يبقى الرقم ثابتاً ويتحدث مباشرة
    animate(el,fromN,to);
  }
  /* العدّ يحدث مرة واحدة فقط لكل رقم في الجلسة، ثم تبقى الأرقام ثابتة عند التنقل بين الأقسام */
  const doneKeys=new Set();
  function keyOf(el){const v=el.closest('.view');if(!v)return null;const list=[...v.querySelectorAll(SEL.join(','))];return v.id+'|'+list.indexOf(el)}
  function firstTime(el){const k=keyOf(el);if(!k||doneKeys.has(k))return false;doneKeys.add(k);return true}
  function watchNumbers(){
    const bound=new WeakSet();
    const bind=()=>{document.querySelectorAll(SEL.join(',')).forEach(el=>{if(bound.has(el))return;bound.add(el);
      state.set(el,{last:parse(el.textContent)});
      new MutationObserver(()=>onChange(el)).observe(el,{childList:true,characterData:true,subtree:true});})};
    bind();
    let q=false;new MutationObserver(()=>{if(q)return;q=true;requestAnimationFrame(()=>{q=false;bind()})}).observe(document.body,{childList:true,subtree:true});
    // عند فتح قسم لأول مرة فقط: حرّك أرقامه من الصفر، وبعدها تبقى ثابتة
    const sv=()=>{const cur=window.showView;if(typeof cur!=='function'||cur.__moMotion)return;
      const w=function(){const r=cur.apply(this,arguments);try{if(!still()){const v=document.querySelector('.view.active');v&&v.querySelectorAll(SEL.join(',')).forEach(el=>{const p=parse(el.textContent);if(p&&p.n>0&&firstTime(el))animate(el,0,p)})}}catch(e){}return r};
      w.__moMotion=true;Object.keys(cur).forEach(k=>{try{w[k]=cur[k]}catch(e){}});window.showView=w};
    sv();window.addEventListener('load',()=>setTimeout(sv,50),{once:true});
  }

  function init(){try{watchModals()}catch(e){console.warn('MOOD motion',e)}try{watchNumbers()}catch(e){console.warn('MOOD motion',e)}}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
