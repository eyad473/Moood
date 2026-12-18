/* MOOOD — المرحلة 1: سلوك هيكل التطبيق (قائمة «المزيد»، إخفاء المجموعات الفارغة، الانتقالات وحفظ موضع التمرير).
   طبقة عرض فقط: لا تقرأ ولا تكتب أي بيانات. */
(function(){
  'use strict';
  const $=id=>document.getElementById(id);

  /* ---------- قائمة «المزيد» في الرأس ---------- */
  function setupMore(){
    const btn=$('hdrMoreBtn'),menu=$('hdrMoreMenu');if(!btn||!menu||btn.dataset.ready)return;btn.dataset.ready='1';
    const close=focusBtn=>{if(menu.hidden)return;menu.hidden=true;btn.setAttribute('aria-expanded','false');if(focusBtn)btn.focus()};
    const open=()=>{menu.hidden=false;btn.setAttribute('aria-expanded','true');menu.querySelector('button')?.focus()};
    btn.addEventListener('click',e=>{e.stopPropagation();menu.hidden?open():close()});
    menu.addEventListener('click',e=>{
      const b=e.target.closest('[data-hdr]');if(!b)return;close();
      const act=b.dataset.hdr;
      if(act==='excel'&&typeof window.exportExcel==='function')window.exportExcel();
      else if(act==='backup'&&typeof window.backup==='function')window.backup();
      else if(act==='restore')$('restoreInput')?.click();
    });
    document.addEventListener('click',e=>{if(!menu.hidden&&!e.target.closest('.hdr-more-wrap'))close()});
    document.addEventListener('keydown',e=>{
      if(menu.hidden)return;
      if(e.key==='Escape'){e.preventDefault();close(true);return}
      if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const items=[...menu.querySelectorAll('button')];const i=items.indexOf(document.activeElement);items[(i+(e.key==='ArrowDown'?1:-1)+items.length)%items.length]?.focus()}
    });
  }

  /* ---------- إخفاء عناوين المجموعات التي أُخفيت كل عناصرها (صلاحيات جهاز العرض) ---------- */
  function syncGroups(){
    document.querySelectorAll('.nav-group,.drawer-group').forEach(g=>{
      const items=[...g.querySelectorAll('button')];
      const visible=items.some(b=>b.style.display!=='none'&&!b.hidden);
      if(visible)g.removeAttribute('data-empty');else g.setAttribute('data-empty','');
    });
  }
  function watchGroups(){
    syncGroups();
    const mo=new MutationObserver(()=>{clearTimeout(watchGroups.t);watchGroups.t=setTimeout(syncGroups,30)});
    document.querySelectorAll('nav.tabs,.drawer-items').forEach(n=>mo.observe(n,{subtree:true,attributes:true,attributeFilter:['style','hidden']}));
  }

  /* ---------- الانتقال بين الأقسام + حفظ موضع التمرير لكل قسم ---------- */
  const scrollMemory=new Map();let inShow=false;
  function wrapShowView(){
    const base=window.showView;if(typeof base!=='function'||base.__shell)return;
    const wrapped=function(id){
      if(inShow)return base.apply(this,arguments);
      inShow=true;try{
      const before=document.querySelector('.view.active');
      if(before&&before.id!==id)scrollMemory.set(before.id,window.scrollY);
      const r=base.apply(this,arguments);
      const now=document.querySelector('.view.active');
      if(now&&now!==before){
        const y=scrollMemory.get(now.id)||0;
        // القسم قد يُرسم بعد إطارين؛ نعيد المحاولة حتى يصل الطول المطلوب ما لم يحرّك المستخدم الصفحة.
        const token=wrapped.token=(wrapped.token||0)+1;let tries=0,last=-1;
        const restore=()=>{if(token!==wrapped.token)return;if(last>=0&&Math.abs(window.scrollY-last)>4)return;
          window.scrollTo({top:y,behavior:'instant'});last=window.scrollY;
          if(Math.abs(window.scrollY-y)>4&&++tries<12)setTimeout(restore,60)};
        restore(); // قبل الرسم مباشرة: لا قفزة مرئية
        // أبقِ القسم النشط ظاهراً داخل القائمة الجانبية
        const tab=document.querySelector(`nav.tabs .tab[data-view="${CSS.escape(now.id)}"]`);
        const nav=tab&&tab.closest('nav.tabs');
        if(nav&&nav.scrollHeight>nav.clientHeight){const nr=nav.getBoundingClientRect(),tr=tab.getBoundingClientRect();
          if(tr.top<nr.top+8)nav.scrollTop-=nr.top+8-tr.top;else if(tr.bottom>nr.bottom-8)nav.scrollTop+=tr.bottom-nr.bottom+8;}
        if(nav&&nav.scrollWidth>nav.clientWidth){const nr=nav.getBoundingClientRect(),tr=tab.getBoundingClientRect();
          if(tr.left<nr.left+8)nav.scrollLeft-=nr.left+8-tr.left;else if(tr.right>nr.right-8)nav.scrollLeft+=tr.right-nr.right+8;}
      }
      return r;
      }finally{inShow=false}
    };
    wrapped.__shell=true;
    window.showView=wrapped;
  }


  // جداول تتحول إلى بطاقات على الهاتف: نضع عنوان العمود على كل خلية (عرض فقط)
  const CARD_BODIES=['tbody','distTbody','distCoverageTbody'];
  const NUM_HEAD=/^(#|رقم الهوية|رقم هوية.*|رقم الجوال|الجوال|رقم الجوال البديل|التاريخ|تاريخ.*|العمر|الكمية|رقم المرجع|عدد.*)$/;
  function labelBody(tb){
    const t=tb.closest('table');if(!t)return;
    t.classList.add('ui-cardify');
    const heads=[...t.querySelectorAll('thead th')].map(th=>th.textContent.replace(/\s+/g,' ').trim());
    for(const tr of tb.rows){
      const cells=tr.cells;
      if(cells.length===1&&cells[0].colSpan>1){tr.classList.add('ui-row-empty');continue}
      tr.classList.remove('ui-row-empty');
      let i=0;for(const td of cells){const h=heads[i]||'';if(td.getAttribute('data-label')!==h)td.setAttribute('data-label',h);
        td.classList.toggle('ui-cell-actions',h==='إجراءات'||(!h&&!!td.querySelector('button')));
        td.classList.toggle('ui-num',NUM_HEAD.test(h));
        for(const bt of td.querySelectorAll('button'))if(/^\s*حذف/.test(bt.textContent)||/delete/i.test(bt.getAttribute('onclick')||''))bt.classList.add('ui-del');
        i+=td.colSpan||1}
    }
  }
  function watchTables(){
    for(const id of CARD_BODIES){const tb=document.getElementById(id);if(!tb||tb.__uiCards)continue;tb.__uiCards=true;
      let q=false;const run=()=>{q=false;labelBody(tb)};
      new MutationObserver(()=>{if(!q){q=true;requestAnimationFrame(run)}}).observe(tb,{childList:true,subtree:true});
      labelBody(tb)}
  }

  function init(){setupMore();watchGroups();wrapShowView();watchTables()}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
  // بعض الطبقات تلف showView بعد التحميل؛ نتأكد أن الالتفاف الخاص بنا هو الخارجي.
  window.addEventListener('load',()=>setTimeout(wrapShowView,0),{once:true});
})();
