/* قاعدة رقم الهوية في MOOD — ملف واحد تستخدمه الواجهة (قبل app.js) والخادم (index.js).
 * رقم الهوية لا يتكرر في السجل، إلا في حالة واحدة: رجل متزوج أكثر من زوجة ولكل زوجة ملف أسرة باسمها.
 * عندها يُسجل الزوج نفسه بصلة «زوج» في ملف كل زوجة (وقد يكون رب الأسرة في ملفه الخاص)، بحد أقصى أربعة ملفات.
 */
(function(root){
'use strict';
const K={fid:'رقم هوية الأسرة',head:'اسم رب الأسرة',pid:'رقم هوية الفرد',name:'اسم الفرد',rel:'صلة القرابة',gender:'الجنس'};
const MAX_FILES=4;
const digits=v=>String(v??'').normalize('NFKC').replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-1632)).replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-1776));
const id=v=>digits(v).replace(/[^\p{L}\p{N}]/gu,'');
const text=v=>String(v??'').normalize('NFKC').replace(/[\u064B-\u065F\u0670\u0640\u200c-\u200f\u202a-\u202e]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/ؤ/g,'و').replace(/ئ/g,'ي').replace(/\s+/g,' ').trim();
const nameTokens=v=>text(v).replace(/(^| )(عبد|ابو) (?=\S)/g,'$1$2').split(' ').filter(Boolean);
/* الاسم نفسه، ولو كُتب مرة ثلاثياً ومرة رباعياً */
function sameName(a,b){
  const x=nameTokens(a),y=nameTokens(b),s=x.length<=y.length?x:y,l=s===x?y:x;
  if(s.length<2||s[0]!==l[0])return false;
  let j=0;for(const w of s){while(j<l.length&&l[j]!==w)j++;if(j++>=l.length)return false}
  return true;
}
const male=r=>text(r?.[K.gender])==='ذكر',female=r=>text(r?.[K.gender])==='انثي';
const familyKey=r=>id(r?.[K.fid])||text(r?.[K.head]);
const isHeadRow=r=>text(r?.[K.rel])==='رب الاسره';
/* الزوج داخل ملف زوجته. سجلات قديمة كتبت صلته «زوجة» وجنسه ذكر، فالجنس هو الفيصل. */
function isHusband(r){
  const rel=text(r?.[K.rel]).replace(/^ال/,'');
  if(rel!=='زوج'&&rel!=='زوجه')return false;
  if(rel==='زوج'?female(r):!male(r))return false;
  const p=id(r[K.pid]);return !p||p!==id(r[K.fid]);
}
const isOwnHead=r=>isHeadRow(r)&&!female(r);
function sharedPair(a,b){
  if(familyKey(a)===familyKey(b))return false;
  if(!(isHusband(a)||isHusband(b)))return false;
  if(!(isHusband(a)||isOwnHead(a))||!(isHusband(b)||isOwnHead(b)))return false;
  return sameName(a[K.name],b[K.name]);
}
/* others = السجلات الأخرى النشطة. يعيد null إن كان الرقم مسموحاً، وإلا {row,code,message}. */
function check(row,others){
  const p=id(row?.[K.pid]);if(!p)return null;
  const same=(others||[]).filter(o=>o&&id(o[K.pid])===p);if(!same.length)return null;
  const bad=same.find(o=>!sharedPair(row,o));
  if(bad){
    const where=`«${bad[K.name]||'—'}» في أسرة «${bad[K.head]||'—'}»`;
    const spouse=(isHusband(bad)||isOwnHead(bad))&&!female(row)&&familyKey(bad)!==familyKey(row);
    let hint='';
    if(spouse)hint=!isHusband(row)&&!isHeadRow(row)?' إذا كان هو نفسه زوجاً لأكثر من زوجة فاختر صلة القرابة «زوج» والجنس «ذكر».':!sameName(row[K.name],bad[K.name])?' إذا كان هو نفسه زوجاً لأكثر من زوجة فاكتب اسمه كما هو مسجل.':'';
    return {row:bad,code:'DUPLICATE_ID',message:`رقم الهوية ${p} مسجل مسبقاً باسم ${where}. لا يُسمح بتكرار رقم الهوية.${hint}`};
  }
  if(same.length>=MAX_FILES)return {row:same[0],code:'DUPLICATE_ID',message:`الزوج صاحب الهوية ${p} مسجل في ${same.length} ملفات زوجات، وهو الحد الأقصى.`};
  return null;
}
/* من يظهر «رب الأسرة» ومن يظهر «الزوجة» في الكشوفات: ملف الزوجة يبقى باسمها في السجل، ويُعرض زوجها رباً للأسرة. */
function couple(head,people){
  const spouse=r=>/^(ال)?زوج/.test(text(r?.[K.rel]));
  if(head&&!male(head)){const h=(people||[]).find(r=>r!==head&&isHusband(r));if(h)return {head:h,wife:head,swapped:true}}
  return {head:head||null,wife:(people||[]).find(r=>r!==head&&spouse(r))||null,swapped:false};
}
root.MooodIdentity={id,text,sameName,isHusband,isHeadRow,sharedPair,check,couple,familyKey,MAX_FILES};
})(globalThis);
