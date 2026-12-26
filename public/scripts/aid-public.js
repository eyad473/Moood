/* صفحة الأهالي: استعلام برقم هوية رب الأسرة. الرقم لا يُحفظ على الجهاز ولا يظهر في الرابط. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id), input = $('id'), go = $('go'), cells = [...$('cells').querySelectorAll('i')], tents = [...document.querySelectorAll('.t')].sort((a, b) => a.style.getPropertyValue('--i') - b.style.getPropertyValue('--i')), hint = $('hint'), result = $('result');
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const latin = v => String(v ?? '').replace(/[٠-٩]/g, d => d.charCodeAt(0) - 1632).replace(/[۰-۹]/g, d => d.charCodeAt(0) - 1776).replace(/\D/g, '');
  const only = new URLSearchParams(location.search).get('c') || '', hintText = hint.textContent;
  const I = {
    shirt: '<path d="M8 3 3 6l2 4 2-1v12h10V9l2 1 2-4-5-3a4 4 0 0 1-8 0Z"/>', shoe: '<path d="M3 7v9a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1c0-2.5-2-3.5-5-4l-4-4-2 2c-2 1-4 .5-5-3Z"/><path d="M3 20h18"/>', bed: '<path d="M3 18V8M3 14h18v4M21 14a4 4 0 0 0-4-4h-6v4"/><circle cx="7" cy="11" r="1.7"/>', drop: '<path d="M12 3s6 6.4 6 11a6 6 0 0 1-12 0c0-4.6 6-11 6-11Z"/>',
    box: '<path d="m21 8-9-5-9 5 9 5 9-5Z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>', cash: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/>', tent: '<path d="M3.5 20 12 4l8.5 16"/><path d="m8.5 20 3.5-6 3.5 6"/><path d="M2 20h20"/>', bag: '<path d="M6 9a6 6 0 0 1 12 0v10a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2Z"/><path d="M9 14h6v7H9z"/>',
    bottle: '<path d="M9 3h6v3l1.5 3V20a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1V9L9 6Z"/><path d="M7.5 13h9"/>', pot: '<path d="M4 10h16v7a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3Z"/><path d="M2 10h20M8 6h8"/>', heart: '<path d="M12 20s-8-5-8-10.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.5C20 15 12 20 12 20Z"/>', med: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/>', sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2"/>', gift: '<rect x="4" y="9" width="16" height="11" rx="1"/><path d="M4 13h16M12 9v11M12 9S8 9 8 6.5 11 4 12 9c1-5 4-5 4-2.5S12 9 12 9Z"/>',
    chev: '<path d="m6 9 6 6 6-6"/>', x: '<path d="M7 7l10 10"/><path d="M17 7 7 17"/>', check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'
  };
  const CAT = { winter_clothes: 'shirt', summer_clothes: 'shirt', eid_clothes: 'shirt', clothes: 'shirt', shoes: 'shoe', blankets: 'bed', hygiene: 'bottle', dignity: 'bag', diapers: 'heart', baby_milk: 'bottle', meals: 'pot', cash: 'cash', shelter: 'tent', water: 'drop', kitchen: 'pot', school: 'bag', toys: 'gift', orphans: 'heart', medical: 'med', solar: 'sun', gas: 'pot', other: 'gift' };
  const svg = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${I[n] || I.box}</svg>`, cat = k => `<span class="cat">${svg(CAT[k] || 'box')}</span>`;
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
  const TZ = 'Asia/Gaza', gaza = d => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d);
  const daysTo = d => Math.round((Date.parse(d + 'T00:00:00Z') - Date.parse(gaza(new Date()) + 'T00:00:00Z')) / 864e5);
  /* لحظة الموعد بتوقيت غزة مهما كان توقيت الجهاز */
  const moment = (d, t) => { const u = Date.parse(`${d}T${t}:00Z`), p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(u).map(x => [x.type, x.value])); return u - (Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`) - u); };
  const part = (d, o) => new Date(d + 'T00:00:00Z').toLocaleDateString('ar-EG-u-nu-latn', { timeZone: 'UTC', ...o });
  const count = n => n === 1 ? 'اسم واحد' : n === 2 ? 'اسمان' : n <= 10 ? `${n} أسماء` : `${n} اسماً`;
  const state = s => { document.body.dataset.state = s; };

  const NOTE = 'اسمه ضمن المرشحين للدفعة القادمة، وسيُعلن موعد استلامه لاحقاً.';
  /* نفس دالة العمر في aid-analyze.js */
  function ageText(birth, today) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(birth || '') || birth > today) return '';
    const [y, m, d] = birth.split('-').map(Number), [Y, M, D] = today.split('-').map(Number), last = new Date(Date.UTC(Y, M, 0)).getUTCDate();
    const n = (Y - y) * 12 + M - m - (D < Math.min(d, last) ? 1 : 0), a = Math.floor(n / 12), b = n % 12;
    const years = a === 1 ? 'سنة' : a === 2 ? 'سنتان' : a <= 10 ? `${a} سنوات` : `${a} سنة`, months = b === 1 ? 'شهر' : b === 2 ? 'شهران' : b <= 10 ? `${b} أشهر` : `${b} شهراً`;
    return !n ? 'أقل من شهر' : a >= 5 || !b ? years : !a ? months : `${years} و${months}`;
  }
  const yearsOf = n => n === 1 ? 'سنة' : n === 2 ? 'سنتان' : n <= 10 ? `${n} سنوات` : `${n} سنة`;
  /* شريط بطاقة الهوية: يظهر منه ما هو مسجّل فقط */
  function idStrip(p) {
    const full = /^\d{4}-/.test(p.birth || ''), age = full ? ageText(p.birth, gaza(new Date())) : p.age ? yearsOf(p.age) + ' تقريباً' : '';
    const f = [p.id && ['رقم الهوية', `<bdi dir="ltr">${esc(p.id)}</bdi>`], p.birth && [full ? 'تاريخ الميلاد' : 'سنة الميلاد', `<bdi dir="ltr">${esc(p.birth.split('-').reverse().join('/'))}</bdi>`], age && ['العمر', age]].filter(Boolean);
    return f.length ? `<dl class="idc">${f.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>` : '';
  }
  function person(p, i) {
    const ok = p.state === 'confirmed', at = p.received ? 3 : ok ? 2 : 1, steps = ok ? ['في الكشف', 'مؤكد', 'الاستلام'] : ['مرشح', 'تأكيد الدفعة', 'الاستلام'];
    const tags = [p.size && `<span>المقاس <b>${esc(p.size)}</b></span>`, p.qty > 1 && `<span>العدد <b>${p.qty}</b></span>`, p.whole && '<span>المساعدة للعائلة كاملة</span>'].filter(Boolean).join('');
    return `<li class="person ${ok ? 'ok' : 'nm'}${i === 0 ? ' open' : ''}" style="--d:${600 + Math.min(i, 8) * 90}ms"><button type="button" class="ptop" aria-expanded="${i === 0}">
        <span class="mark">${svg(ok ? 'check' : 'clock')}</span><span class="pn"><b>${p.whole ? (p.name ? 'عائلة ' + esc(p.name) : 'العائلة كاملة') : esc(p.name)}</b><span>${p.received ? 'تم الاستلام، ' + part(gaza(new Date(p.received)), { weekday: 'long', day: 'numeric', month: 'long' }) : ok ? 'استلام مؤكد' : 'مرشح' + (batch(p) ? '، ' + batch(p) : '')}</span></span>${svg('chev').replace('"ic"', '"ic chev"')}</button>${idStrip(p)}
      <div class="more"><div>${tags ? `<div class="tags">${tags}</div>` : ''}<ol class="track">${steps.map((t, k) => `<li class="${k < at ? 'done' : k === at ? 'next' : ''}"><i>${k < at ? svg('check') : ''}</i>${t}</li>`).join('')}</ol></div></div></li>`;
  }
  function camp(c, k) {
    const nom = c.people.some(p => p.state === 'nominated'), sure = c.people.some(p => p.state === 'confirmed' && !p.received), n = c.date ? daysTo(c.date) : null;
    const head = n < 0 && n !== null ? 'كان موعد الاستلام ' + part(c.date, { weekday: 'long' }) : n === 0 ? 'الاستلام اليوم' : n === 1 ? 'الاستلام غداً' : n === 2 ? 'الاستلام بعد غد' : n !== null ? 'الاستلام ' + part(c.date, { weekday: 'long' }) : 'موعد الاستلام يُعلن لاحقاً';
    const at = c.date && c.time ? moment(c.date, c.time) : 0;
    return `<article class="camp" style="--k:${k}"><header>${cat(c.category)}<h3>${esc(c.title)}</h3></header>
      ${sure ? `<div class="date">${c.date ? `<div class="cal"><small>${part(c.date, { month: 'long' })}</small><b>${part(c.date, { day: 'numeric' })}</b></div>` : ''}<div class="dt"><b>${head}</b>${c.time || n !== null && n >= 0 && n <= 2 ? `<span>${[n !== null && n >= 0 && n <= 2 && part(c.date, { weekday: 'long' }), c.time && 'الساعة ' + clock(c.time)].filter(Boolean).join('، ')}</span>` : ''}${c.place ? `<span>${esc(c.place)}</span>` : ''}${nom ? '<span>هذا الموعد للأسماء المؤكدة فقط</span>' : ''}</div></div>
        ${at > Date.now() ? `<div class="cd" data-at="${at}" aria-hidden="true"><div><b></b><span>يوم</span></div><div><b></b><span>ساعة</span></div><div><b></b><span>دقيقة</span></div></div>` : ''}` : ''}
      <ul>${c.people.map(person).join('')}</ul>
      ${nom ? `<div class="why nomw">${c.nomineeDate ? `<div class="cal"><small>${part(c.nomineeDate, { month: 'long' })}</small><b>${part(c.nomineeDate, { day: 'numeric' })}</b></div>` : svg('clock')}<div><b>${c.nomineeDate ? `الموعد المتوقع للمرشحين: ${part(c.nomineeDate, { weekday: 'long' })}${c.nomineeTime ? '، الساعة ' + clock(c.nomineeTime) : ''}` : 'موعد المرشحين لم يتحدد بعد'}</b>${esc(c.nomineeDate && (!c.nomineeNote || c.nomineeNote === NOTE) ? 'اسمه ضمن المرشحين للدفعة القادمة. راجعوا هذه الصفحة قبل الموعد لتأكيده.' : c.nomineeNote || NOTE)}</div></div>` : ''}
      ${c.note ? `<p class="why note"><b>تعليمات</b>${esc(c.note)}</p>` : ''}</article>`;
  }
  function tick() { document.querySelectorAll('.cd').forEach(e => { const m = Math.max(0, Math.ceil((e.dataset.at - Date.now()) / 6e4)); if (!m) return e.remove(); [Math.floor(m / 1440), Math.floor(m % 1440 / 60), m % 60].forEach((v, i) => { e.children[i].firstElementChild.textContent = v; }); }); }
  setInterval(tick, 15000);

  /* كل رقم يُكتب يضيء خيمة في المشهد */
  function paint() {
    const v = input.value;
    cells.forEach((c, i) => { if (c.textContent !== (v[i] || '')) c.textContent = v[i] || ''; c.classList.toggle('on', i < v.length); c.classList.toggle('cur', i === Math.min(v.length, 8) && v.length < 9); });
    tents.forEach((t, i) => t.classList.toggle('on', i < v.length));
  }
  /* الهوية والميلاد والعمر تصل من الخادم بعد جواب صحيح فقط */
  function gate(r) {
    if (r.details === 'open') return `<p class="gate done">${svg('check')}تم التحقق، ظهرت أرقام الهوية وتواريخ الميلاد</p>`;
    if (r.details === 'unknown') return `<p class="gate off">لإظهار أرقام الهوية وتواريخ الميلاد راجعوا إدارة المخيم، سنة ميلاد رب الأسرة غير مسجّلة.</p>`;
    if (r.details === 'blocked') return `<p class="gate off">انتهت محاولات اليوم لإظهار أرقام الهوية وتواريخ الميلاد. الأسماء والموعد ظاهرة تحت، ولتصحيح سنة الميلاد راجعوا إدارة المخيم.</p>`;
    if (r.details !== 'locked' && r.details !== 'wrong') return '';
    return `<form class="gate" id="gate" novalidate autocomplete="off"><label for="year"><b>ما سنة ميلاد رب الأسرة؟</b><span>لإظهار رقم الهوية وتاريخ الميلاد والعمر لكل اسم</span></label>
      <div><input id="year" name="aid-y" type="text" inputmode="numeric" maxlength="4" dir="ltr" placeholder="0000" autocomplete="off" aria-describedby="yhint"><button type="submit">إظهار</button></div>
      <p id="yhint" class="hint${r.details === 'wrong' ? ' bad' : ''}" role="status">${r.details === 'wrong' ? `السنة لا تطابق المسجّل عندنا. ${r.left === 1 ? 'باقي محاولة واحدة' : r.left === 2 ? 'باقي محاولتان' : `باقي ${r.left} محاولات`} اليوم.` : ''}</p></form>`;
  }
  let current = '';
  function showFound(r, still) {
    const { items } = r, all = items.flatMap(c => c.people), got = all.filter(p => p.received).length, sure = all.filter(p => p.state === 'confirmed').length - got, wait = all.length - got - sure;
    result.classList.toggle('still', !!still);
    result.innerHTML = `<div class="sum"><h2>لعائلتكم ${count(all.length)}</h2><p>${got === all.length ? 'تم الاستلام' : sure === all.length ? 'استلام مؤكد' : wait === all.length ? 'ضمن المرشحين لدفعة لاحقة' : [got && `${got} تم استلامه`, sure && `${sure} استلام مؤكد`, wait && `${wait} مرشح لدفعة لاحقة`].filter(Boolean).join('، ')}</p></div>${gate(r)}${items.map(camp).join('')}<button type="button" class="soft" data-again>استعلام عن عائلة أخرى</button>`; tick();
  }
  const sorted = items => only ? items.sort((a, b) => (b.code === only) - (a.code === only)) : items;
  result.addEventListener('input', e => { if (e.target.id === 'year') { const v = latin(e.target.value).slice(0, 4); if (v !== e.target.value) e.target.value = v; } });
  result.addEventListener('submit', async e => {
    e.preventDefault(); const y = $('year'), h = $('yhint'), b = e.target.querySelector('button'), bad = t => { h.textContent = t; h.classList.add('bad'); };
    if (b.disabled) return; if (!/^(19|20)\d{2}$/.test(y.value)) { bad('اكتبوا السنة من 4 أرقام، مثل 1985.'); return y.focus(); }
    const id = current; b.disabled = true; b.textContent = 'لحظة…';
    try {
      const r = await call('/aid/lookup', { id, year: y.value }); if (id !== current || document.body.dataset.state !== 'found') return;
      sorted(r.items); if (!r.items.length) return search();
      showFound(r, true); if (r.details === 'wrong') $('year').focus({ preventScroll: true });
    } catch (x) { b.disabled = false; b.textContent = 'إظهار'; bad(x.known ? x.message : 'تعذّر الاتصال، جرّبوا مرة ثانية.'); }
  });
  let open = null, busy = false, timer = 0;
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, top = () => scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
  async function search() {
    clearTimeout(timer); if (busy) return;
    const id = input.value;
    if (id.length !== 9) { hint.textContent = id.length ? `رقم الهوية 9 أرقام، والمكتوب ${id.length}.` : 'اكتبوا رقم هوية رب الأسرة أولاً.'; hint.classList.add('bad'); input.focus(); return; }
    busy = true; hint.textContent = hintText; hint.classList.remove('bad'); go.disabled = true; go.firstElementChild.textContent = 'نبحث في الكشوف…'; result.innerHTML = ''; tents.forEach(t => t.classList.remove('on')); state('search'); input.blur(); top();
    try {
      const [r] = await Promise.all([call('/aid/lookup', { id }), new Promise(r => setTimeout(r, calm ? 0 : 1100))]), { items } = r;
      sorted(items); current = id;
      if (items.length) {
        state('found'); showFound(r);
      } else {
        state('none');
        const live = open?.filter(c => !c.ended) || [];
        result.innerHTML = `<div class="none"><span class="x">${svg('x')}</span><h2>لا يوجد أي مستفيد لديكم من ${live.length === 1 ? `حملة «${esc(live[0].title)}»` : live.length > 1 ? 'الحملات الحالية' : 'الحملة'}</h2><p>الرقم الذي كتبتموه: <bdi dir="ltr">${id}</bdi></p><button type="button" class="soft" data-again>كتابة رقم آخر</button></div>`;
      }
      result.focus({ preventScroll: true });
    } catch (x) { state('idle'); paint(); result.innerHTML = `<div class="err"><b>${x.known ? esc(x.message) : 'تعذّر الاتصال'}</b>${x.known ? '' : '<p>تأكدوا من الإنترنت ثم اضغطوا استعلام مرة ثانية.</p>'}</div>`; }
    busy = false; go.disabled = false; go.firstElementChild.textContent = 'استعلام';
  }
  $('form').addEventListener('submit', e => { e.preventDefault(); search(); });
  input.addEventListener('input', () => {
    const v = latin(input.value).slice(0, 9); if (v !== input.value) input.value = v;
    if (document.body.dataset.state === 'none') { state('idle'); result.innerHTML = ''; }
    if (hint.classList.contains('bad')) { hint.textContent = hintText; hint.classList.remove('bad'); }
    paint(); clearTimeout(timer); if (v.length === 9) timer = setTimeout(search, 450);
  });
  /* المؤشر دائماً في آخر الرقم، وبعد نتيجة «لا يوجد» يبدأ اللمس رقماً جديداً */
  const caret = () => { const n = input.value.length; if (input.selectionStart === input.selectionEnd) try { input.setSelectionRange(n, n); } catch {} };
  input.addEventListener('focus', () => { if (document.body.dataset.state === 'none') { input.value = ''; result.innerHTML = ''; state('idle'); paint(); } caret(); });
  for (const e of ['click', 'keyup']) input.addEventListener(e, caret);
  result.addEventListener('click', e => {
    const p = e.target.closest('.ptop'); if (p) { const on = p.parentElement.classList.toggle('open'); p.setAttribute('aria-expanded', on); return; }
    if (e.target.closest('[data-again]')) { result.innerHTML = ''; input.value = ''; state('idle'); paint(); top(); input.focus({ preventScroll: true }); }
  });
  paint();
  call('/aid/campaigns').then(({ items }) => {
    open = items;
    if (!items.length) return;
    if (only) items.sort((a, b) => (b.code === only) - (a.code === only));
    $('list').innerHTML = items.map(c => `<li class="${c.ended ? 'end' : ''}">${cat(c.category)}<div>${esc(c.title)}<small>${c.ended ? 'انتهت' : c.date ? esc(relDay(c.date) + day(c.date)) : 'الموعد يُعلن لاحقاً'}</small></div></li>`).join('');
    $('open').hidden = false;
  }).catch(() => {});
})();
