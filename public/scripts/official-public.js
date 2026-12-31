import { paginate } from './official-render.js?v=1';
const d = JSON.parse(document.getElementById('doc').textContent), body = document.body, pages = document.getElementById('pages'), wide = matchMedia('(min-width:860px)');
const fit = () => { const s = pages.firstElementChild; if (s) s.style.zoom = wide.matches ? '' : Math.min(1, (document.documentElement.clientWidth - 12) / 794); };
const toggle = document.getElementById('toggle');
let asPages = false;
const show = () => { body.classList.toggle('paged', wide.matches || asPages); if (toggle) toggle.textContent = asPages ? 'عرض للقراءة' : 'عرض كصفحات'; fit(); };
document.fonts.ready.then(() => { paginate(document.querySelector('.od-flow'), pages, d); body.classList.add('has-pages'); show(); if (location.hash && body.classList.contains('paged')) document.getElementById('p-' + location.hash.slice(1))?.scrollIntoView(); });
wide.addEventListener('change', show); addEventListener('resize', fit);
toggle?.addEventListener('click', () => { asPages = !asPages; show(); scrollTo(0, 0); });
document.getElementById('print')?.addEventListener('click', () => print());
document.getElementById('share')?.addEventListener('click', async e => {
  const b = e.currentTarget, data = { title: d.c.title, url: d.url };
  if (navigator.share) { try { await navigator.share(data); } catch {} return; }
  try { await navigator.clipboard.writeText(d.url); const t = b.textContent; b.textContent = 'نُسخ الرابط'; setTimeout(() => { b.textContent = t; }, 1600); } catch { prompt('انسخ الرابط', d.url); }
});
