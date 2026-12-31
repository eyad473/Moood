import { paginate } from './official-render.js?v=1';
const d = JSON.parse(document.getElementById('doc').textContent), body = document.body, pages = document.getElementById('pages'), wide = matchMedia('(min-width:860px)'), pics = !!pages.firstElementChild, toggle = document.getElementById('toggle');
const fit = () => { const s = pages.querySelector('.od-sheets'); if (s) s.style.zoom = wide.matches ? '' : Math.min(1, (document.documentElement.clientWidth - 12) / 794); };
let asPages = pics || wide.matches;
const show = () => { body.classList.toggle('paged', asPages || (!pics && wide.matches)); toggle.textContent = asPages ? 'عرض للقراءة' : 'عرض كصفحات'; fit(); };
if (pics) show(); else document.fonts.ready.then(() => { paginate(document.querySelector('.od-flow'), pages, d); body.classList.add('has-pages'); show(); }); // لا ملف PDF بعد: تُرسم الصفحات هنا
addEventListener('resize', fit);
toggle.addEventListener('click', () => { asPages = !asPages; show(); scrollTo(0, 0); });
addEventListener('beforeprint', () => pages.querySelectorAll('img').forEach(i => { i.loading = 'eager'; }));
document.getElementById('print')?.addEventListener('click', async () => { await Promise.all([...pages.querySelectorAll('img')].map(i => { i.loading = 'eager'; return i.complete || new Promise(r => { i.onload = i.onerror = r; }); })); print(); });
document.getElementById('share')?.addEventListener('click', async e => {
  const b = e.currentTarget, data = { title: d.c.title, url: d.url };
  if (navigator.share) { try { await navigator.share(data); } catch {} return; }
  try { await navigator.clipboard.writeText(d.url); const t = b.textContent; b.textContent = 'نُسخ الرابط'; setTimeout(() => { b.textContent = t; }, 1600); } catch { prompt('انسخ الرابط', d.url); }
});
