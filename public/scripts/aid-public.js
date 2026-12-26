/* صفحة الأهالي: استعلام برقم هوية رب الأسرة. الرقم لا يُحفظ على الجهاز ولا يظهر في الرابط. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id), input = $('id'), go = $('go'), hint = $('hint'), result = $('result');
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const latin = v => String(v ?? '').replace(/[٠-٩]/g, d => d.charCodeAt(0) - 1632).replace(/[۰-۹]/g, d => d.charCodeAt(0) - 1776).replace(/\D/g, '');
  const only = new URLSearchParams(location.search).get('c') || '', hintText = hint.textContent;
  const I = {
    shirt: '<path d="M8 3 3 6l2 4 2-1v12h10V9l2 1 2-4-5-3a4 4 0 0 1-8 0Z"/>', shoe: '<path d="M3 7v9a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1c0-2.5-2-3.5-5-4l-4-4-2 2c-2 1-4 .5-5-3Z"/><path d="M3 20h18"/>', bed: '<path d="M3 18V8M3 14h18v4M21 14a4 4 0 0 0-4-4h-6v4"/><circle cx="7" cy="11" r="1.7"/>', drop: '<path d="M12 3s6 6.4 6 11a6 6 0 0 1-12 0c0-4.6 6-11 6-11Z"/>',
    box: '<path d="m21 8-9-5-9 5 9 5 9-5Z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>', cash: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/>', tent: '<path d="M3.5 20 12 4l8.5 16"/><path d="m8.5 20 3.5-6 3.5 6"/><path d="M2 20h20"/>', bag: '<path d="M6 9a6 6 0 0 1 12 0v10a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2Z"/><path d="M9 14h6v7H9z"/>',
    bottle: '<path d="M9 3h6v3l1.5 3V20a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1V9L9 6Z"/><path d="M7.5 13h9"/>', pot: '<path d="M4 10h16v7a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3Z"/><path d="M2 10h20M8 6h8"/>', heart: '<path d="M12 20s-8-5-8-10.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.5C20 15 12 20 12 20Z"/>', med: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/>', sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2"/>', gift: '<rect x="4" y="9" width="16" height="11" rx="1"/><path d="M4 13h16M12 9v11M12 9S8 9 8 6.5 11 4 12 9c1-5 4-5 4-2.5S12 9 12 9Z"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'
  };
  const CAT = { winter_clothes: 'shirt', summer_clothes: 'shirt', eid_clothes: 'shirt', clothes: 'shirt', shoes: 'shoe', blankets: 'bed', hygiene: 'bottle', dignity: 'bag', diapers: 'heart', baby_milk: 'bottle', meals: 'pot', cash: 'cash', shelter: 'tent', water: 'drop', kitchen: 'pot', school: 'bag', toys: 'gift', orphans: 'heart', medical: 'med', solar: 'sun', gas: 'pot', other: 'gift' };
  const svg = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${I[n] || I.box}</svg>`, cat = k => `<span class="cat">${svg(CAT[k] || 'box')}</span>`;
  const day = d => new Date(d + 'T00:00:00Z').toLocaleDateString('ar-EG-u-nu-latn', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' });
  const clock = t => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'صباحاً' : h < 16 ? 'ظهراً' : 'مساءً'}`; };
  const relDay = d => { const f = o => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Gaza' }).format(new Date(Date.now() + o * 864e5)); return d === f(0) ? 'اليوم، ' : d === f(1) ? 'غداً، ' : ''; };
  const ORD = ['', 'الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة'];
  const batch = p => p.batch > 1 ? `الدفعة ${ORD[p.batch] || p.batch}` : '';

  async function call(path, body) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 20000);
    try { const r = await fetch(path, { method: body ? 'POST' : 'GET', cache: 'no-store', signal: ctl.signal, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body) }); const j = await r.json(); if (!j.ok) throw Object.assign(Error(j.error || ''), { known: r.status < 500 }); return j; }
    finally { clearTimeout(t); }
  }
  const msg = (t, p, bad) => `<div class="msg${bad ? ' bad' : ''}"><b>${t}</b><p>${p}</p></div>`;
  const daysTo = d => Math.round((Date.parse(d + 'T00:00:00Z') - Date.parse(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Gaza' }).format(new Date()) + 'T00:00:00Z')) / 864e5);
  const left = d => { const n = daysTo(d); return n < 0 ? '' : n === 0 ? 'الاستلام اليوم' : n === 1 ? 'الاستلام غداً' : n === 2 ? 'باقي يومان' : n <= 10 ? `باقي ${n} أيام` : `باقي ${n} يوماً`; };
  const names = n => n === 1 ? 'اسم واحد' : n === 2 ? 'اسمان' : n <= 10 ? `${n} أسماء` : `${n} اسماً`;
  /* مسار كل اسم: أين وصل وما الخطوة التالية */
  const track = p => { const at = p.state === 'confirmed' ? 2 : 1, s = p.state === 'confirmed' ? ['في الكشف', 'مؤكد', 'الاستلام'] : ['مرشح', 'تأكيد الدفعة', 'الاستلام']; return `<ol class="track" aria-label="مرحلة الاسم">${s.map((t, i) => `<li class="${i < at ? 'done' : i === at ? 'next' : ''}"><i>${i < at ? svg('check') : ''}</i>${t}</li>`).join('')}</ol>`; };
  const person = (p, i) => `<li class="person ${p.state === 'confirmed' ? 'ok' : 'nm'}" style="--d:${Math.min(i, 8) * 70 + 120}ms">
      <div class="ptop"><div class="pname"><b>${p.whole ? (p.name ? 'عائلة ' + esc(p.name) : 'العائلة كاملة') : esc(p.name)}</b>${p.whole ? '<small>المساعدة للعائلة كاملة</small>' : ''}</div>
      <span class="st ${p.state === 'confirmed' ? 'ok' : 'nm'}">${svg(p.state === 'confirmed' ? 'check' : 'clock')}${p.state === 'confirmed' ? 'استلام مؤكد' : 'مرشح'}</span></div>
      ${p.size || p.qty > 1 || p.state !== 'confirmed' && batch(p) ? `<div class="tags">${p.size ? `<span>المقاس <b>${esc(p.size)}</b></span>` : ''}${p.qty > 1 ? `<span>العدد <b>${p.qty}</b></span>` : ''}${p.state !== 'confirmed' && batch(p) ? `<span>${batch(p)}</span>` : ''}</div>` : ''}
      ${track(p)}</li>`;
  function camp(c) {
    const nom = c.people.filter(p => p.state === 'nominated').length, sure = c.people.length - nom;
    const when = [c.date && [nom && sure ? 'موعد استلام المؤكدين' : 'موعد الاستلام', day(c.date)], c.time && ['الساعة', clock(c.time)], c.place && ['المكان', c.place]].filter(Boolean);
    return `<article class="camp"><header>${cat(c.category)}<div><h3>${esc(c.title)}</h3><p class="cnt">${sure ? `<span class="ok">${sure} مؤكد</span>` : ''}${nom ? `<span class="nm">${nom} مرشح</span>` : ''}</p></div></header>
      ${sure && when.length ? `${c.date && left(c.date) ? `<p class="left">${svg('clock')}${left(c.date)}</p>` : ''}<div class="when">${when.map(([a, b]) => `<div><span>${a}</span><b>${esc(b)}</b></div>`).join('')}</div>` : ''}
      <ul>${c.people.map(person).join('')}</ul>
      ${nom ? `<p class="why"><b>ما معنى مرشح؟</b>${esc(c.nomineeNote || 'اسمه ضمن المرشحين للدفعة القادمة، وسيُعلن موعد استلامه لاحقاً.')}</p>` : ''}
      ${c.note ? `<p class="why note"><b>تعليمات</b>${esc(c.note)}</p>` : ''}</article>`;
  }
  $('form').addEventListener('submit', async e => {
    e.preventDefault();
    const id = latin(input.value); input.value = id;
    if (id.length !== 9) { hint.textContent = id.length ? `رقم الهوية 9 أرقام، والمكتوب ${id.length}.` : 'اكتبوا رقم هوية رب الأسرة أولاً.'; hint.classList.add('bad'); input.focus(); return; }
    hint.textContent = hintText; hint.classList.remove('bad'); go.disabled = true; result.innerHTML = '<div class="wait" role="status"><span></span>جارٍ البحث في الكشوف المعتمدة…</div>';
    try {
      const { items } = await call('/aid/lookup', { id });
      if (only) items.sort((a, b) => (b.code === only) - (a.code === only));
      const all = items.flatMap(c => c.people), sure = all.filter(p => p.state === 'confirmed').length;
      result.innerHTML = items.length ? `<div class="sumup"><span class="tick">${svg('check')}</span><div><b>لعائلتكم ${names(all.length)}${items.length > 1 ? ` في ${items.length === 2 ? 'كشفين' : items.length + ' كشوف'}` : ''}</b><span>${sure ? `${sure} استلام مؤكد` : ''}${sure && all.length > sure ? '، و' : ''}${all.length > sure ? `${all.length - sure} مرشح لدفعة لاحقة` : ''}</span></div></div>${items.map(camp).join('')}<button type="button" class="again" data-again>استعلام عن عائلة أخرى</button>` : msg('لا يوجد اسم على هذا الرقم في الكشوف الحالية', 'تأكدوا أن الرقم هو هوية رب الأسرة المسجّل في المخيم. وقد تُضاف كشوف جديدة لاحقاً.');
      result.focus({ preventScroll: true }); result.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth', block: 'start' }); input.blur();
    } catch (x) { result.innerHTML = msg(x.known ? esc(x.message) : 'تعذّر الاتصال', x.known ? '' : 'تأكدوا من الإنترنت ثم أعيدوا المحاولة.', true); }
    go.disabled = false;
  });
  const dots = () => [...$('dots').children].forEach((d, i) => d.classList.toggle('on', i < input.value.length));
  result.addEventListener('click', e => { if (!e.target.closest('[data-again]')) return; result.innerHTML = ''; input.value = ''; dots(); scrollTo({ top: 0, behavior: 'smooth' }); input.focus({ preventScroll: true }); });
  input.addEventListener('input', () => { const v = latin(input.value); if (v !== input.value) input.value = v; if (hint.classList.contains('bad')) { hint.textContent = hintText; hint.classList.remove('bad'); } dots(); });
  call('/aid/campaigns').then(({ items }) => {
    if (!items.length) return;
    if (only) items.sort((a, b) => (b.code === only) - (a.code === only));
    $('list').innerHTML = items.map(c => `<li class="${c.ended ? 'end' : ''}">${cat(c.category)}<div>${esc(c.title)}<small>${c.ended ? 'انتهت' : c.date ? esc(relDay(c.date) + day(c.date)) : 'الموعد يُعلن لاحقاً'}</small></div></li>`).join('');
    $('open').hidden = false;
  }).catch(() => {});
})();
