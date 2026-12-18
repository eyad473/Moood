/* MOOD — تحسين المرحلة الثانية: النماذج والإدخال.
   عرض وتجربة إدخال فقط: لا يغيّر طريقة الحفظ ولا الفحوص ولا البيانات. */
(function(){
  'use strict';
  const $=id=>document.getElementById(id);

  /* 1) تقسيم الحقول إلى مجموعات واضحة (عناوين تُدرج قبل الحقل الأول لكل مجموعة) */
  const SECTIONS={
    familyForm:[['f_head','بيانات رب الأسرة','user'],['f_phone','التواصل','phone'],['f_inside','السكن والإقامة','home'],['f_notes','ملاحظات','note']],
    personForm:[['p_name','البيانات الأساسية','user'],['p_chronic','الحالة الصحية','heart'],['p_orphan','حالات خاصة','star'],['p_notes','ملاحظات','note']],
    distModal:[['distBeneficiaryForm','المستفيد','user'],['distTypeForm','المساعدة','box'],['distQty','الكمية والتسليم','check'],['distNotes','ملاحظات','note']]
  };
  const ICON={user:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 8a7 7 0 0 1 14 0',phone:'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2',home:'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',heart:'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',star:'M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.4 9.3l6-.7z',box:'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10',check:'M20 6L9 17l-5-5',note:'M5 4h10l4 4v12H5zM14 4v5h5M8 13h8M8 17h5'};
  function sections(){
    for(const [root,list] of Object.entries(SECTIONS)){
      const host=$(root);if(!host)continue;
      for(const [fid,title,icon] of list){
        const field=$(fid)?.closest('.field');if(!field||field.previousElementSibling?.classList.contains('mo-form-sec'))continue;
        const h=document.createElement('div');h.className='mo-form-sec';h.setAttribute('role','presentation');
        h.innerHTML=`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[icon]}"/></svg><span>${title}</span>`;
        field.parentNode.insertBefore(h,field);
      }
    }
  }

  /* 2) لوحة الأرقام على الهاتف لحقول الهوية والجوال */
  const NUMERIC=['f_id','f_phone','f_alt','p_id','distPersonId','distFamilyId'];
  function keyboards(){
    for(const id of NUMERIC){const el=$(id);if(!el||el.type==='number')continue;
      el.setAttribute('inputmode','numeric');el.setAttribute('autocomplete','off');el.setAttribute('enterkeyhint','next');el.setAttribute('dir','ltr');el.classList.add('mo-num-input');}
    ['f_head','p_name','distName'].forEach(id=>$(id)?.setAttribute('enterkeyhint','next'));
  }

  /* 3) الحقول المرتبطة: تظهر عند الحاجة فقط (وتبقى ظاهرة إن كان فيها قيمة) */
  const DEPENDS=[['p_chronic',['p_disease']],['p_injury',['p_injuryreason','p_injurydetails']],['p_disability',['p_disabilitytype']]];
  const yes=v=>/^(نعم|yes)$/i.test(String(v||'').trim());
  function syncDepends(){
    for(const [parent,kids] of DEPENDS){const p=$(parent);if(!p)continue;
      for(const k of kids){const el=$(k),f=el?.closest('.field');if(!f)continue;
        const show=yes(p.value)||String(el.value||'').trim()!=='';
        if(f.classList.contains('mo-dep-hidden')===show){f.classList.toggle('mo-dep-hidden',!show);if(show&&yes(p.value))f.classList.add('mo-dep-reveal')}}}
    // الحمل والرضاعة للإناث فقط (أو إن كانت القيمة مدخلة مسبقاً)
    const g=$('p_gender')?.value||'';const fem=/أنثى|انثى/.test(g);
    for(const k of ['p_preg','p_lact']){const el=$(k),f=el?.closest('.field');if(!f)continue;const show=fem||!g||yes(el.value);f.classList.toggle('mo-dep-hidden',!show)}
  }
  function bindDepends(){
    for(const id of ['p_chronic','p_injury','p_disability','p_gender'])$(id)?.addEventListener('change',syncDepends);
    const modal=$('personModal');if(modal)new MutationObserver(()=>{if(modal.classList.contains('show'))setTimeout(syncDepends,0)}).observe(modal,{attributes:true,attributeFilter:['class']});
  }

  /* 4) رسالة الخطأ تظهر تحت الحقل نفسه، والنافذة تنزل إليه */
  function fieldErrors(){
    const orig=window.familyFormError;if(typeof orig!=='function'||orig.__mo)return;
    const w=function(formId,message,fieldId){
      const r=orig.apply(this,arguments);
      try{
        const form=$(formId);form?.querySelectorAll('.mo-field-error').forEach(x=>x.remove());
        const el=$(fieldId),f=el?.closest('.field');
        if(f){f.classList.remove('mo-dep-hidden');const m=document.createElement('div');m.className='mo-field-error';m.setAttribute('role','alert');m.textContent=message;f.appendChild(m);
          form?.classList.add('mo-has-field-error');f.classList.remove('mo-shake');void f.offsetWidth;f.classList.add('mo-shake');
          el.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
          const clear=()=>{m.remove();f.classList.remove('mo-shake');el.removeAttribute('aria-invalid');form?.classList.remove('mo-has-field-error')};el.addEventListener('input',clear,{once:true});el.addEventListener('change',clear,{once:true});}
      }catch(e){}
      return r};
    w.__mo=true;window.familyFormError=w;try{familyFormError=w}catch(e){}
    const oc=window.familyFormClearError;if(typeof oc==='function'&&!oc.__mo){const c=function(formId){const r=oc.apply(this,arguments);try{const fm=$(formId);fm?.querySelectorAll('.mo-field-error').forEach(x=>x.remove());fm?.classList.remove('mo-has-field-error')}catch(e){}return r};c.__mo=true;window.familyFormClearError=c;try{familyFormClearError=c}catch(e){}}
  }

  function init(){try{sections();keyboards();bindDepends();fieldErrors()}catch(e){console.warn('MOOD forms',e)}}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
  window.addEventListener('load',()=>setTimeout(()=>{try{sections();keyboards();fieldErrors()}catch(e){}},0),{once:true});
})();
