/* MOOD — تحسين المرحلة الرابعة: لوحة القيادة والرسوم الموجودة (عرض فقط، لا يمس البيانات) */
(function(){
  'use strict';
  const AR=/[\u0600-\u06FF]/;

  // 1) نصوص الرسوم SVG كانت مصممة باتجاه LTR فتُقص في الصفحة العربية («ذك»، «أنث»، «الفئات»)
  //    وتنعكس الفئات العمرية («17–6»). نضبط اتجاه كل نص ومحاذاته دون تغيير المحتوى.
  function fixSvgText(box){
    const svg=box&&box.querySelector('svg');if(!svg||svg.__moBidi)return;svg.__moBidi=true;
    for(const t of svg.querySelectorAll('text')){
      const s=t.textContent||'',anchor=t.getAttribute('text-anchor')||'start';
      if(!AR.test(s)){t.setAttribute('direction','ltr');t.style.unicodeBidi='isolate';continue}
      t.setAttribute('direction','rtl');
      if(anchor==='start')t.setAttribute('text-anchor','end');
      else if(anchor==='end')t.setAttribute('text-anchor','start');
    }
  }
  // مفتاح رسم الجنس: ترتيب عربي (النقطة يميناً ثم الاسم ثم العدد يساراً)
  function mirrorGenderLegend(box){
    const svg=box&&box.querySelector('svg');if(!svg||svg.__moLegend)return;svg.__moLegend=true;
    const g=[...svg.querySelectorAll('g[transform]')].find(x=>/translate\(250[ ,]/.test(x.getAttribute('transform')||''));if(!g)return;
    const W=170;
    for(const c of g.querySelectorAll('circle'))c.setAttribute('cx',String(W));
    for(const t of g.querySelectorAll('text')){
      const x=+t.getAttribute('x')||0,s=t.textContent||'';
      if(AR.test(s)){t.setAttribute('direction','rtl');t.setAttribute('text-anchor','start');t.setAttribute('x',String(x===0?W+6:W-14))}
      else{t.setAttribute('direction','ltr');t.setAttribute('text-anchor','start');t.setAttribute('x','0')}
    }
  }
  // النسبة المئوية داخل نص عربي: نعزل «78%» حتى لا تنقلب إلى «%78»
  function isolatePercents(box){
    const svg=box&&box.querySelector('svg');if(!svg)return;
    for(const t of svg.querySelectorAll('text')){const s=t.textContent||'';if(AR.test(s)&&/\d%/.test(s)&&!/\u200f/.test(s))t.textContent=s.replace(/(\d+(?:\.\d+)?)%/g,'\u200f$1%\u200f')}
  }
  function fixCharts(){
    for(const id of ['genderChart','ageChart']){const b=document.getElementById(id);fixSvgText(b);isolatePercents(b)}
    mirrorGenderLegend(document.getElementById('genderChart'));
    tightGender(document.getElementById('genderChart'));
  }
  // على الجوال: نقص الفراغ حول رسم الجنس حتى يكبر الرسم والخط بدل أن يصغر داخل مساحة فارغة
  function tightGender(box){
    const svg=box&&box.querySelector('svg');if(!svg||svg.__moTight||!matchMedia('(max-width:700px)').matches)return;
    try{const bb=svg.getBBox();if(!bb||bb.width<50)return;svg.__moTight=true;const pd=10;
      svg.setAttribute('viewBox',[bb.x-pd,bb.y-pd,bb.width+pd*2,bb.height+pd*2].map(n=>Math.round(n)).join(' '))}catch(e){}
  }

  // 2) الحلقة لا تُرسم إطلاقاً عندما تكون النسبة 100% (قوس من نقطة إلى نفسها)
  function patchDonutArc(){
    const orig=window.donutArc;if(typeof orig!=='function'||orig.__mo)return;
    const f=function(r,w,start,end){if(end-start>=360)end=start+359.99;return orig.call(this,r,w,start,end)};
    f.__mo=true;try{window.donutArc=f}catch(e){}
  }

  // 3) البنود الصفرية تبهت قليلاً حتى تبرز الأرقام الفعلية
  function markZero(){
    for(const it of document.querySelectorAll('#dashboard .health-item')){const b=it.querySelector('.health-top b');it.classList.toggle('mo-zero',!!b&&/^\s*0\s*$/.test(b.textContent))}
    for(const it of document.querySelectorAll('#dashboard .housing-chart-item')){const s=it.querySelector('.housing-chart-label strong');it.classList.toggle('mo-zero',!!s&&/^\s*0(\s|$)/.test(s.textContent))}
    for(const it of document.querySelectorAll('#familyStatusChart .legend-row')){const b=it.querySelector('b');it.classList.toggle('mo-zero',!!b&&/^\s*0\s*$/.test(b.textContent))}
  }

  let q=false;
  function run(){q=false;fixCharts();markZero()}
  function schedule(){if(!q){q=true;requestAnimationFrame(run)}}
  function init(){
    patchDonutArc();
    const dash=document.getElementById('dashboard');
    if(dash)new MutationObserver(schedule).observe(dash,{childList:true,subtree:true});
    run();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
  window.addEventListener('load',()=>{patchDonutArc();schedule()},{once:true});
})();
