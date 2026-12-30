/* محلل كشوف المساعدات — يقرأ أي ترتيب للأعمدة ويستخرج: التصنيف، الجهة، الموعد، المكان، والأسماء مع حالتها.
 * قواعد ثابتة وقابلة للاختبار (بدون شاشة وبدون شبكة):
 *   analyzeWorkbook({fileName, sheets, register, today}) → { meta, tables, rows, notes }
 *   sheets: [{name, rows:[[خلية]]}] والخلية نص أو رقم أو Date.
 *   register: سجلات المخيم كما هي في MOOD؛ المطابقة عليها تكشف الخطأ في الرقم أو الاسم.
 * لا يُخمَّن شيء بصمت: كل سطر فيه شك يخرج بعلامة «مراجعة» مع سببه.
 */

/* ---------- تطبيع ---------- */
export const latin = v => String(v ?? '').replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 1632)).replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 1776));
const invisible = /[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;
export const text = v => {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return Number.isFinite(+v) ? isoOf(v) : '';
  return String(v).replace(invisible, '').replace(/[\u00a0\s]+/g, ' ').trim();
};
export const norm = v => latin(text(v)).toLowerCase()
  .replace(/[\u064b-\u065f\u0670\u0640]/g, '').replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
  .replace(/[^a-z0-9\u0621-\u064a\s/.:\-]/g, ' ').replace(/\s+/g, ' ').trim();
const TITLES = new Set(['الحاج', 'الحاجه', 'حاج', 'السيد', 'السيده', 'الشيخ', 'الاستاذ', 'الدكتور', 'المهندس', 'المرحوم', 'المرحومه', 'الشهيد', 'الشهيده', 'الطفل', 'الطفله', 'الطالب', 'الطالبه']);
export function nameKey(v) {
  let t = norm(v).replace(/[^\u0621-\u064a\s]/g, ' ').replace(/\s+/g, ' ').trim();
  t = t.replace(/(^|\s)(عبد)\s+(\S)/g, '$1$2$3').replace(/(^|\s)(نور|سيف|شمس|علاء|عز|صلاح|جمال|محي|محيي|بهاء|ضياء|سعد|حسام|تقي)\s+(الدين|الله)/g, '$1$2$3').replace(/(^|\s)ابو\s+(?=\S)/g, '$1ابو').replace(/(^|\s)ام\s+(?=\S)/g, '$1ام');
  return t.split(' ').filter(w => w && !TITLES.has(w)).join(' ');
}
const nameTokens = v => { const k = nameKey(v); return k ? k.split(' ') : []; };

/* رقم الهوية: 9 خانات مع خانة تحقق. Excel يحذف الأصفار من البداية أحياناً فنعيدها. */
export function idDigits(v) {
  if (typeof v === 'number' && Number.isFinite(v)) v = String(Math.round(v));
  let s = latin(text(v));
  if (/^\d+(?:\.\d+)?e\+?\d+$/i.test(s)) s = String(Math.round(Number(s)));
  s = s.replace(/^(\d+)\.0+$/, '$1');
  const d = s.replace(/[\s\-_.'`]/g, '');
  if (!/^\d+$/.test(d)) return '';
  return d.length === 8 && validId('0' + d) ? '0' + d : d;
}
export function validId(d) {
  if (!/^\d{9}$/.test(d) || /^(\d)\1{8}$/.test(d)) return false;
  let sum = 0;
  for (let i = 0; i < 9; i++) { let x = Number(d[i]) * (i % 2 ? 2 : 1); if (x > 9) x -= 9; sum += x; }
  return sum % 10 === 0;
}
const isPhone = d => /^(?:00)?(?:970|972)?0?5[69]\d{7}$/.test(d) && !(d.length === 9 && validId(d));

/* ---------- تواريخ ---------- */
const pad = n => String(n).padStart(2, '0');
/* ExcelJS يعطي التاريخ بتوقيت UTC، فنقرأ خاناته كما كُتبت دون إزاحة. */
function isoOf(d) { return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; }
const MONTHS = { يناير: 1, 'كانون الثاني': 1, 'كانون ثاني': 1, فبراير: 2, شباط: 2, مارس: 3, اذار: 3, ابريل: 4, نيسان: 4, مايو: 5, ايار: 5, يونيو: 6, حزيران: 6, يوليو: 7, تموز: 7, اغسطس: 8, اب: 8, سبتمبر: 9, ايلول: 9, اكتوبر: 10, 'تشرين الاول': 10, 'تشرين اول': 10, نوفمبر: 11, 'تشرين الثاني': 11, 'تشرين ثاني': 11, ديسمبر: 12, 'كانون الاول': 12, 'كانون اول': 12 };
const ymd = (y, m, d) => {
  y = Number(y); m = Number(m); d = Number(d); if (y < 100) y += 2000;
  const t = new Date(Date.UTC(y, m - 1, d));
  return y >= 1900 && y <= 2100 && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? isoOf(t) : '';
};
export function addDays(iso, n) { const t = new Date(iso + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return isoOf(t); }
export function findDate(raw, today) {
  const t = norm(raw); let m;
  if ((m = t.match(/(?:^|\D)(20\d{2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{1,2})(?!\d)/))) return ymd(m[1], m[2], m[3]);
  if ((m = t.match(/(?:^|\D)(\d{1,2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(20\d{2}|\d{2})(?!\d)/))) return ymd(m[3], m[2], m[1]);
  const names = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join('|');
  if ((m = t.match(new RegExp(`(?:^|\\D)(\\d{1,2})\\s*(?:من\\s+)?(?:شهر\\s+)?(${names})(?:\\s*[/\\-]\\s*(?:${names}))?(?:\\s+(20\\d{2}))?(?![\\u0621-\\u064a])`)))) {
    let y = m[3];
    if (!y) { y = today.slice(0, 4); const g = ymd(y, MONTHS[m[2]], m[1]); if (g && g < addDays(today, -120)) y = Number(y) + 1; }
    return ymd(y, MONTHS[m[2]], m[1]);
  }
  if (/(^|\s)(بعد غد|بعد بكرا|بعد بكره)(\s|$)/.test(t)) return addDays(today, 2);
  if (/(^|\s)(غدا|يوم غد|بكرا|بكره)(\s|$)/.test(t)) return addDays(today, 1);
  return '';
}
export function findTime(raw) {
  const t = norm(raw);
  const m = t.match(/(?:الساعه|ساعه)\s*:?\s*(\d{1,2})(?:\s*[:.]\s*(\d{2}))?\s*(صباحا|صباح|ص|مساء|م|ظهرا|الظهر|عصرا|العصر)?(?=\s|$|[-/])/) || t.match(/(?:^|\s)(\d{1,2})\s*:\s*(\d{2})\s*(صباحا|ص|مساء|م|ظهرا|عصرا)?(?=\s|$|[-/])/);
  if (!m) return '';
  let h = Number(m[1]); const min = Number(m[2] || 0), p = m[3] || '';
  if (h > 23 || min > 59) return '';
  if (/^(مساء|م|عصر|العصر)/.test(p) && h < 12) h += 12;
  else if (/^(ظهر|الظهر)/.test(p) && h < 5) h += 12;
  else if (!p && h >= 1 && h <= 5) h += 12; // «الساعة 2» في كشف توزيع تعني بعد الظهر
  return `${pad(h)}:${pad(min)}`;
}

/* ---------- التصنيفات ---------- */
/* gender: صيغة «مقدمة / مقدم». kw: كلمات بوزن؛ الأدق أثقل من العام. */
export const CATEGORIES = [
  { key: 'winter_clothes', label: 'كسوة شتوية', g: 'f', kw: [[/كسو[هات]*\s*(ال)?شت/, 10], [/ملابس\s*(ال)?شت/, 10], [/(جاكيت|جواكت|معطف|معاطف|بيجام)/, 6], [/winter\s*cloth/, 10]] },
  { key: 'summer_clothes', label: 'كسوة صيفية', g: 'f', kw: [[/كسو[هات]*\s*(ال)?صيف/, 10], [/ملابس\s*(ال)?صيف/, 10]] },
  { key: 'eid_clothes', label: 'كسوة العيد', g: 'f', kw: [[/كسو[هات]*\s*(ال)?عيد/, 10], [/ملابس\s*(ال)?عيد/, 10]] },
  { key: 'clothes', label: 'كسوة', g: 'f', kw: [[/كسو[هات]*/, 5], [/ملابس/, 5], [/cloth/, 5]] },
  { key: 'shoes', label: 'أحذية', g: 'f', kw: [[/(احذيه|حذاء|بوت شتوي|shoes)/, 7]] },
  { key: 'blankets', label: 'بطانيات وفرشات', g: 'f', kw: [[/(بطاني|حرامات|اغطيه|فرشات|فراش|blanket|mattress)/, 7]] },
  { key: 'hygiene', label: 'طرد نظافة', g: 'm', kw: [[/(نظافه|صحيه للنظافه|hygiene)/, 8], [/(شامبو|صابون)/, 6], [/فوط\s*صحيه/, 7]] },
  { key: 'dignity', label: 'حقيبة كرامة', g: 'f', kw: [[/(حقيبه|حقائب|حقايب|طرد|طرود)\s*(ال)?كرامه/, 11], [/dignity/, 10]] },
  { key: 'diapers', label: 'حفاضات أطفال', g: 'f', kw: [[/(حفاض|بامبرز|diaper|pampers)/, 9]] },
  { key: 'baby_milk', label: 'حليب ومكملات أطفال', g: 'm', kw: [[/حليب/, 8], [/(مكمل|سيريلاك|بلمبي|تغذيه علاجيه|plumpy)/, 8]] },
  { key: 'flour', label: 'طحين', g: 'm', kw: [[/(طحين|دقيق|flour)/, 9]] },
  { key: 'bread', label: 'خبز', g: 'm', kw: [[/(خبز|ربطات)/, 8]] },
  { key: 'vegetables', label: 'خضار وفواكه', g: 'f', kw: [[/(خضار|خضروات|سله خضار|فواكه)/, 9]] },
  { key: 'meat', label: 'لحوم وأضاحي', g: 'f', kw: [[/(لحوم|لحمه|لحم|اضاحي|اضحيه|دجاج)/, 9]] },
  { key: 'meals', label: 'وجبات ساخنة', g: 'f', kw: [[/(وجبه|وجبات|تكيه|طعام مطبوخ)/, 8]] },
  { key: 'food', label: 'طرد غذائي', g: 'm', kw: [[/(طرد|طرود|سله|سلال|كرتونه)\s*(ال)?(غذاييه|غذايي|تموينيه|تموين)/, 9], [/(غذاييه|غذايي|تموين|مواد غذاييه|food)/, 7]] },
  { key: 'cash', label: 'مساعدة نقدية', g: 'f', kw: [[/(نقدي|كاش|حواله|حوالات|محفظه|cash)/, 9], [/(قسيمه|قسايم|كوبون|voucher)/, 7]] },
  { key: 'shelter', label: 'خيام وشوادر', g: 'f', kw: [[/(خيمه|خيام|شادر|شوادر|شوارع نايلون|نايلون|tent|tarpaulin)/, 9]] },
  { key: 'water', label: 'مياه وخزانات', g: 'f', kw: [[/(مياه|خزان|جالون|جالونات)/, 6]] },
  { key: 'kitchen', label: 'أدوات مطبخ', g: 'f', kw: [[/(ادوات|طقم|عده)\s*(ال)?(مطبخ|طبخ|مطبخيه)/, 9], [/(kitchen)/, 8]] },
  { key: 'school', label: 'حقيبة مدرسية', g: 'f', kw: [[/(مدرسي|قرطاسيه|حقيبه مدرس|حقايب مدرس|school)/, 9]] },
  { key: 'toys', label: 'هدايا وألعاب أطفال', g: 'f', kw: [[/(العاب|هدايا|هديه|toys)/, 7]] },
  { key: 'orphans', label: 'كفالة أيتام', g: 'f', kw: [[/(كفاله|كفالات)/, 8]] },
  { key: 'medical', label: 'مساعدة طبية', g: 'f', kw: [[/(ادويه|دواء|علاج|كراسي متحركه|كرسي متحرك|سماعات|نظارات|طبيه)/, 7]] },
  { key: 'solar', label: 'إنارة وطاقة شمسية', g: 'f', kw: [[/(طاقه شمسيه|لوح شمسي|كشاف|اناره|لمبات)/, 8]] },
  { key: 'gas', label: 'غاز طهي', g: 'm', kw: [[/(غاز|حطب)/, 7]] },
  { key: 'other', label: 'مساعدة', g: 'f', kw: [] }
];
export const CATEGORY = Object.fromEntries(CATEGORIES.map(c => [c.key, c]));
export function classify(lines) {
  const score = new Map();
  for (const { t, w } of lines) {
    const n = norm(t); if (!n) continue;
    for (const c of CATEGORIES) for (const [re, pts] of c.kw) if (re.test(n)) score.set(c.key, (score.get(c.key) || 0) + pts * w);
  }
  const list = [...score].sort((a, b) => b[1] - a[1]);
  if (!list.length) return { key: '', sure: false };
  const [key, s] = list[0], second = list.find(([k]) => k !== key && !(CATEGORY[key].label.startsWith(CATEGORY[k].label) || CATEGORY[k].label.startsWith('كسوة') && CATEGORY[key].label.startsWith('كسوة')));
  return { key, sure: !second || s >= second[1] * 1.4, alt: second ? second[0] : '' };
}

/* ---------- الجهة المانحة ---------- */
const DONORS = [
  ['اليونيسف', /(اليونيسف|اليونسيف|يونيسف|يونسيف|اليونسف|يونسف|اليونيسيف|unicef)/], ['الأونروا', /(الاونروا|اونروا|وكاله الغوث|unrwa)/],
  ['برنامج الأغذية العالمي', /(الاغذيه العالمي|الغذاء العالمي|(^|\s)wfp(\s|$))/], ['منظمة الصحة العالمية', /(الصحه العالميه)/],
  ['صندوق الأمم المتحدة للسكان', /(للسكان|unfpa)/], ['المفوضية السامية', /(المفوضيه|unhcr)/], ['المنظمة الدولية للهجرة', /(الدوليه للهجره|(^|\s)iom(\s|$))/],
  ['برنامج الأمم المتحدة الإنمائي', /(الانمايي|undp)/],
  ['الهلال الأحمر الفلسطيني', /الهلال الاحمر الفلسطيني/], ['الهلال الأحمر القطري', /الهلال الاحمر القطري/], ['الهلال الأحمر الإماراتي', /الهلال الاحمر الاماراتي/], ['الهلال الأحمر المصري', /الهلال الاحمر المصري/], ['الهلال الأحمر', /الهلال الاحمر/],
  ['الصليب الأحمر', /(الصليب الاحمر|icrc)/], ['أطباء بلا حدود', /(اطباء بلا حدود|msf)/], ['أوكسفام', /(اوكسفام|اكسفام|oxfam)/],
  ['المجلس النرويجي للاجئين', /(النرويجي|(^|\s)nrc(\s|$))/], ['المجلس الدنماركي للاجئين', /(الدنماركي|(^|\s)drc(\s|$))/],
  ['إنقاذ الطفل', /(انقاذ الطفل|انقاذ الاطفال|save the children)/], ['الإغاثة الإسلامية', /(الاغاثه الاسلاميه|islamic relief)/],
  ['المطبخ المركزي العالمي', /(المطبخ المركزي|المطبخ العالمي|(^|\s)wck(\s|$)|world central kitchen)/], ['ميرسي كور', /(ميرسي كور|mercy corps)/],
  ['كير الدولية', /(كير الدوليه|care international)/], ['أنيرا', /(انيرا|anera)/], ['العمل ضد الجوع', /(العمل ضد الجوع|action against hunger)/], ['الإغاثة الكاثوليكية', /(الاغاثه الكاثوليكيه|(^|\s)crs(\s|$))/],
  ['قطر الخيرية', /قطر الخيريه/], ['الهيئة الخيرية الأردنية الهاشمية', /(الاردنيه الهاشميه|الخيريه الهاشميه)/], ['مركز الملك سلمان للإغاثة', /الملك سلمان/],
  ['اللجنة المصرية', /اللجنه المصريه/], ['الفارس الشهم', /الفارس الشهم/], ['هيئة الإغاثة التركية', /((^|\s)ihh(\s|$)|الاغاثه التركيه)/], ['وزارة التنمية الاجتماعية', /التنميه الاجتماعيه/]
];
const DONOR_STOP = /\s+(?=(?:بتاريخ|تاريخ|يوم|ليوم|الموافق|الساعه|الساعة|في\s|لاطفال|لأطفال|للاطفال|للأطفال|لمخيم|لأهالي|لاهالي|لاسر|لأسر|للاسر|للأسر|لعائلات|مخيم|الدفعه|الدفعة|دفعه|دفعة|المرحله|المرحلة|بالتعاون|بالتنسيق|غدا|غداً|بكرا|كشف|لسنه|لسنة|لعام|شتاء|المرشحين|المؤكدين|\d))/;
const DONOR_LEAD = /(?:مقدم(?:ة|ه)?\s+من(?:\s+قبل)?|بتمويل(?:\s+من)?|تمويل|بدعم(?:\s+من)?|بتبرع(?:\s+من)?|تبرع(?:\s+من)?|برعاية|برعايه|منحة\s+من|هدية\s+من|(?:ال)?جه[ةه]\s*(?:ال)?(?:مانح[ةه]|داعم[ةه]|ممول[ةه]|موزع[ةه]|منفذ[ةه])|(?:ال)?مانح|(?:ال)?ممول|(?:ال)?مؤسس[ةه]\s*(?:المانح[ةه]|الداعم[ةه])?\s*:)\s*[:：\-]?\s*/;
export function findDonor(lines) {
  for (const { t } of lines) { const n = norm(t); for (const [name, re] of DONORS) if (re.test(n)) return { name, sure: true }; }
  const clip = v => text(v).replace(/[_|]+/g, ' ').split(/[\n،,؛()[\]–—]|\s-\s/)[0].split(DONOR_STOP)[0].replace(/[.\-:：\s]+$/, '').trim().slice(0, 80);
  for (const { t } of lines) {
    const s = text(t).replace(/_/g, ' '), m = s.match(DONOR_LEAD);
    if (m) { const v = clip(s.slice(m.index + m[0].length)); if (v.length >= 3 && nameTokens(v).length) return { name: v, sure: true }; }
  }
  for (const { t } of lines) {
    const s = text(t).replace(/_/g, ' '), m = s.match(/(?:^|\s)((?:مؤسس[ةه]|جمعي[ةه]|منظم[ةه]|هيئ[ةه]|مبادر[ةه]|حمل[ةه]\s+تبرع)\s+.{2,60})/);
    if (m) { const v = clip(m[1]); if (v.split(' ').length >= 2) return { name: v, sure: false }; }
  }
  return { name: '', sure: false };
}
export function composeTitle(category, donor) {
  const c = CATEGORY[category] || CATEGORY.other;
  return donor ? `${c.label} ${c.g === 'm' ? 'مقدم' : 'مقدمة'} من ${donor}` : c.label;
}

/* ---------- الدفعة والحالة ---------- */
const ORD = [[/(الاولي|الاول|اولي|(^|\s)1(\s|$))/, 1], [/(الثانيه|ثانيه|الثاني|(^|\s)2(\s|$))/, 2], [/(الثالثه|ثالثه|(^|\s)3(\s|$))/, 3], [/(الرابعه|رابعه|(^|\s)4(\s|$))/, 4], [/(الخامسه|خامسه|(^|\s)5(\s|$))/, 5]];
export function findBatch(raw, bare = false) {
  const n = norm(raw).replace(/[-/.:]/g, ' ').replace(/\s+/g, ' ');
  const m = n.match(/(?:دفعه|دفعات|مرحله|وجبه توزيع|جوله|فوج)\s*(?:رقم\s*)?(\S+)/) || (bare ? [0, n] : null);
  if (!m) return 0;
  const w = ' ' + String(m[1]) + ' ', d = String(m[1]).match(/^\d{1,2}$/);
  if (d) return Number(d[0]);
  for (const [re, k] of ORD) if (re.test(w)) return k;
  return /(لاحقه|القادمه|التاليه)/.test(w) ? 2 : 0;
}
/* confirmed | nominated | excluded | '' (لا يقول شيئاً) */
export function readState(raw) {
  const n = norm(raw); if (!n) return '';
  if (/(غير\s*مستحق|غير\s*مقبول|مرفوض|ملغي|ملغى|مستبعد|محذوف|متوفي|مكرر)/.test(n)) return 'excluded';
  if (/(غير\s*(مؤكد|موكد|معتمد)|مرشح|احتياط|انتظار|موجل|لاحق|القادمه|مبدئي|قيد\s*(ال)?(دراسه|مراجعه|تدقيق)|nominat|waiting|pending|reserve)/.test(n)) return 'nominated';
  const b = findBatch(n); if (b) return b >= 2 ? 'nominated' : 'confirmed';
  if (/(موكد|مؤكد|معتمد|مقبول|مستحق|اساسي|مستلم|تم الاستلام|استلم|يستلم|confirmed|approved)/.test(n)) return 'confirmed';
  return '';
}

/* ---------- عناوين الأعمدة ---------- */
const HEADISH = /((^|\s)(ال)?رب(ه)?(\s|$)|(^|\s)ولي(\s|$)|الاب(\s|$)|والد|الاسره|العايله|عايله|المعيل|معيل|الزوج(\s|$)|head)/;
const CHILDISH = /(طفل|الابن|ابن|الابناء|الفرد|فرد|افراد|المستفيد|مستفيد|الطالب|child|beneficiary|member)/;
export function headerRole(raw) {
  const n = norm(raw).replace(/[/:.\-]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!n || n.length > 60) return '';
  if (/^(م|ت|#|no|رقم|الرقم|مسلسل|الرقم المسلسل|رقم مسلسل|التسلسل|تسلسل|الرقم التسلسلي|العدد التسلسلي|serial)$/.test(n)) return 'seq';
  if (/(هوي|رقم وطني|الرقم الوطني|(^|\s)id(\s|$)|identity)/.test(n)) return /(نوع)/.test(n) ? '' : HEADISH.test(n) && !/(طفل|الطالب|الفرد|المستفيد)/.test(n) ? 'headId' : CHILDISH.test(n) ? 'personId' : 'anyId';
  if (/(جوال|هاتف|موبايل|تلفون|تليفون|phone|mobile|واتس)/.test(n)) return 'phone';
  if (/(ميلاد|تولد|birth|dob)/.test(n)) return 'birth';
  if (/^(ال)?(عمر|سن|age)(\s|$)/.test(n)) return 'age';
  if (/^(ال)?جنس$|gender|sex|^نوع الجنس$/.test(n)) return 'gender';
  if (/(مقاس|قياس|نمره|size)/.test(n)) return 'size';
  if (/(قرابه|صله|relation)/.test(n)) return 'relation';
  if (/(دفعه|مرحله|فوج|batch)/.test(n)) return 'batch';
  if (/(عدد|كميه|qty|quantity)/.test(n)) return /(افراد|اطفال|الاسره|ابناء)/.test(n) ? 'members' : 'qty';
  if (/(جهه|مانح|ممول|موسسه|المتبرع|donor)/.test(n)) return 'donor';
  if (/(نوع|صنف|بيان|تصنيف)\s*(ال)?(مساعد|طرد|توزيع|كسو|صنف)?/.test(n) && !/(سكن|اعاقه|مرض|نزوح)/.test(n)) return 'kind';
  if (/(تاريخ|موعد|يوم)\s*(ال)?(توزيع|استلام|تسليم|حمله)?/.test(n)) return 'date';
  if (/(عنوان|سكن|مكان|منطقه|قاطع|الخيمه|address)/.test(n)) return 'address';
  if (/(ملاحظ|note|remark)/.test(n)) return 'notes';
  if (/(توقيع|بصمه|signature)/.test(n)) return 'signature';
  if (/(حاله|وضع|status)/.test(n)) return /(صحي|اجتماعي|زوجي|عايل|سكن)/.test(n) ? '' : 'state';
  if (/(اعتماد|مرشح|ترشيح|الاستلام)/.test(n)) return 'state';
  if (/(اسم|name|الاسماء|رباعي)/.test(n) || /^(ال)?(طفل|مستفيد|فرد|طالب|ابن)[هاينون]*$/.test(n) || /^(رب|ربه) (الاسره|العايله)$/.test(n) || /^ولي الامر$/.test(n))
    return HEADISH.test(n) && !/(طفل|الطالب|الفرد|المستفيد)/.test(n) ? 'headName' : CHILDISH.test(n) ? 'personName' : 'anyName';
  return '';
}
const STRONG = new Set(['headId', 'personId', 'anyId', 'headName', 'personName', 'anyName']);
export const ROLE_LABEL = { seq: 'تسلسل', headId: 'هوية رب الأسرة', personId: 'هوية الفرد / الطفل', anyId: 'رقم هوية', headName: 'اسم رب الأسرة', personName: 'اسم الفرد / الطفل', anyName: 'اسم', phone: 'جوال', birth: 'تاريخ الميلاد', age: 'العمر', gender: 'الجنس', size: 'المقاس', relation: 'صلة القرابة', batch: 'الدفعة', qty: 'العدد / الكمية', members: 'عدد الأفراد', donor: 'الجهة', kind: 'نوع المساعدة', date: 'التاريخ', address: 'العنوان', notes: 'ملاحظات', signature: 'توقيع', state: 'الحالة', '': 'غير مستخدم' };

/* ---------- العمر ---------- */
/* YYYY-MM-DD ← «8 سنوات»، ولمن هم دون الخامسة «3 سنوات و7 أشهر» */
export function ageText(birth, today) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birth || '') || birth > today) return '';
  const [y, m, d] = birth.split('-').map(Number), [Y, M, D] = today.split('-').map(Number), last = new Date(Date.UTC(Y, M, 0)).getUTCDate();
  const n = (Y - y) * 12 + M - m - (D < Math.min(d, last) ? 1 : 0), a = Math.floor(n / 12), b = n % 12;
  const years = a === 1 ? 'سنة' : a === 2 ? 'سنتان' : a <= 10 ? `${a} سنوات` : `${a} سنة`, months = b === 1 ? 'شهر' : b === 2 ? 'شهران' : b <= 10 ? `${b} أشهر` : `${b} شهراً`;
  return !n ? 'أقل من شهر' : a >= 5 || !b ? years : !a ? months : `${years} و${months}`;
}
export const showBirth = b => /^\d{4}-/.test(b || '') ? b.split('-').reverse().join('/') : b || '';

/* ---------- سجل المخيم ---------- */
const F = { fam: 'رقم هوية الأسرة', head: 'اسم رب الأسرة', pid: 'رقم هوية الفرد', name: 'اسم الفرد', rel: 'صلة القرابة', birth: 'تاريخ الميلاد', year: 'سنة الميلاد' };
export function buildRegister(records) {
  const byPerson = new Map(), byFamily = new Map(), byName = new Map(), people = [];
  for (const r of records || []) {
    const fam = idDigits(r[F.fam]), pid = idDigits(r[F.pid]), name = text(r[F.name]) || text(r[F.head]);
    if (!fam || !name) continue;
    const p = { fam, pid, name, tokens: nameTokens(name), headName: text(r[F.head]), relation: text(r[F.rel]), birth: birthOf(r[F.birth]), year: Number(latin(text(r[F.year])).match(/(19|20)\d{2}/)?.[0]) || 0 };
    p.head = pid ? pid === fam : /^رب/.test(norm(p.relation)); if (p.birth) p.year = Number(p.birth.slice(0, 4));
    people.push(p);
    // زوج في ملفات أكثر من زوجة: ملفه الخاص أولاً، ثم أول ملف زوجة
    if (pid) { const o = byPerson.get(pid); if (o) o.files = p.files = (o.files || 1) + 1; if (!o || p.head && !o.head) byPerson.set(pid, p); }
    if (!byFamily.has(fam)) byFamily.set(fam, []);
    byFamily.get(fam).push(p);
    const k = p.tokens.join(' '); if (!byName.has(k)) byName.set(k, []); byName.get(k).push(p);
  }
  return { byPerson, byFamily, byName, people };
}
function birthOf(v) {
  if (v instanceof Date) return text(v);
  const t = latin(text(v)).trim(), p = t.match(/^((?:19|20)\d{2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{1,2})(?!\d)/), q = t.match(/^(\d{1,2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*((?:19|20)\d{2})(?!\d)/);
  if (p) return ymd(p[1], p[2], p[3]); if (q) return ymd(q[3], q[2], q[1]);
  const n = Number(latin(text(v)));
  if (Number.isFinite(n) && n > 20000 && n < 60000) return addDays('1899-12-30', Math.floor(n));
  return findDate(v, '2026-01-01') || '';
}
function lev(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const cur = [i]; for (let j = 1; j <= b.length; j++) cur.push(Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))); prev = cur; }
  return prev[b.length];
}
const wordSame = (a, b) => a === b ? 1 : Math.min(a.length, b.length) >= 5 && lev(a, b, 1) <= 1 ? .85 : 0;
/* 0..100: الاسم الأول شرط، ثم نسبة الكلمات المشتركة بالترتيب. */
export function sameName(a, b) {
  if (!a.length || !b.length) return 0;
  const first = wordSame(a[0], b[0]); if (!first) return 0;
  const [s, l] = a.length <= b.length ? [a, b] : [b, a]; let j = 0, sum = 0;
  for (const w of s) { for (let k = j; k < l.length; k++) { const v = wordSame(w, l[k]); if (v) { sum += v; j = k + 1; break; } } }
  return Math.round(100 * sum / s.length * (s.length === 1 ? .75 : 1));
}
/* رقمان يختلفان بخانة واحدة أو بخانتين متجاورتين مبدّلتين */
function idTypo(a, b) {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  if (a.length !== b.length) { const [s, l] = a.length < b.length ? [a, b] : [b, a]; for (let i = 0; i < l.length; i++) if (l.slice(0, i) + l.slice(i + 1) === s) return true; return false; }
  const d = []; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d.push(i);
  return d.length === 1 || d.length === 2 && d[1] === d[0] + 1 && a[d[0]] === b[d[1]] && a[d[1]] === b[d[0]];
}

/* ---------- استخراج الجدول من الورقة ---------- */
const cellsOf = r => (r || []).map(text);
function findHeader(rows) {
  let best = null;
  for (let i = 0; i < Math.min(rows.length, 40); i++) {
    const two = cellsOf(rows[i]), roles = two.map(headerRole), kinds = new Set(roles.filter(Boolean));
    const strong = [...kinds].filter(k => STRONG.has(k)).length, filled = two.filter(Boolean).length;
    if (!strong || two.some(c => /^\d{9}$/.test(latin(c)))) continue;
    const s = strong * 3 + kinds.size - (filled - roles.filter(Boolean).length) * .3;
    if ((kinds.size >= 2 || filled === 1) && (!best || s > best.s + .5)) best = { i, s, roles };
  }
  if (!best) return null;
  // عنوان على سطرين: «رب الأسرة» فوق «الاسم | رقم الهوية»
  const up = best.i > 0 ? cellsOf(rows[best.i - 1]) : [], here = cellsOf(rows[best.i]);
  if (up.filter(Boolean).length >= 2 || up.filter(Boolean).length === 1 && here.length > 3 && HEADISH.test(norm(up.find(Boolean))) && norm(up.find(Boolean)).split(' ').length <= 3) {
    let group = '';
    here.forEach((h, c) => { if (up[c]) group = up[c]; const g = norm(group); if (h && group && g.split(' ').length <= 4 && (HEADISH.test(g) || CHILDISH.test(g)) && /^any/.test(best.roles[c])) best.roles[c] = headerRole(h + ' ' + group) || best.roles[c]; });
  }
  // السطر التالي قد يكمل العنوان
  const down = cellsOf(rows[best.i + 1]);
  if (down.length && down.some(Boolean) && !down.some(c => /\d{5,}/.test(latin(c))) && down.map(headerRole).filter(Boolean).length >= 2) {
    down.forEach((h, c) => { const r = headerRole((here[c] ? here[c] + ' ' : '') + h); if (r) best.roles[c] = r; }); best.skip = 1;
  }
  return best;
}
const ID_ROLES = ['headId', 'personId', 'anyId'], NAME_ROLES = ['headName', 'personName', 'anyName'];
function columnStats(rows, c) {
  const v = rows.map(r => r[c]).filter(x => text(x) !== ''), n = v.length || 1;
  const rate = f => v.filter(f).length / n;
  return {
    n: v.length, id: rate(x => { const d = idDigits(x); return d.length === 9 && !isPhone(d) || d.length === 8; }), phone: rate(x => isPhone(idDigits(x))),
    name: rate(x => !/\d/.test(latin(text(x))) && nameTokens(x).length >= 2), word: rate(x => nameTokens(x).length === 1 && !/\d/.test(latin(text(x)))), date: rate(x => x instanceof Date || !!findDate(text(x), '2026-01-01')),
    state: rate(x => !!readState(x)), small: rate(x => /^\d{1,2}$/.test(latin(text(x)))), gender: rate(x => /^(ذكر|انثي|بنت|ولد|ذ|ا|male|female|m|f)$/.test(norm(x)))
  };
}
function fixRoles(roles, body, width, reg, notes) {
  const st = Array.from({ length: width }, (_, c) => columnStats(body, c));
  const has = r => roles.includes(r);
  for (let c = 0; c < width; c++) {
    roles[c] ||= '';
    if (!st[c].n) { if (roles[c] !== 'seq') roles[c] = roles[c] && ID_ROLES.concat(NAME_ROLES).includes(roles[c]) ? roles[c] : ''; continue; }
    // العنوان يقول شيئاً والمحتوى شيئاً آخر: المحتوى هو الحكم
    if (ID_ROLES.includes(roles[c]) && st[c].id < .3 && st[c].name > .6) roles[c] = roles[c].replace('Id', 'Name');
    else if (NAME_ROLES.includes(roles[c]) && st[c].id > .7) roles[c] = roles[c].replace('Name', 'Id');
    else if (roles[c] === 'phone' && st[c].phone < .3 && st[c].id > .7) roles[c] = 'anyId';
    else if (!roles[c]) roles[c] = st[c].id > .7 ? 'anyId' : st[c].phone > .6 ? 'phone' : st[c].name > .7 && !has('anyName') && !has('personName') ? 'anyName' : st[c].gender > .8 ? 'gender' : st[c].state > .7 ? 'state' : '';
  }
  // عمود هوية بلا وصف: السجل يحدد هل هو لرب الأسرة أم للفرد
  const inFam = c => { let f = 0, p = 0, n = 0; for (const r of body) { const d = idDigits(r[c]); if (!d) continue; n++; if (reg.byFamily.has(d)) f++; else if (reg.byPerson.has(d)) p++; } return { f, p, n }; };
  const anyIds = roles.map((r, c) => r === 'anyId' ? c : -1).filter(c => c >= 0);
  for (const c of anyIds) {
    if (has('headId') && !has('personId')) roles[c] = 'personId';
    else if (has('personId') && !has('headId')) roles[c] = 'headId';
    else if (!has('headId') && !has('personId') && anyIds.length > 1) {
      const s = anyIds.map(k => ({ k, ...inFam(k), rep: repeats(body, k) })).sort((a, b) => b.f - a.f || b.rep - a.rep);
      roles[s[0].k] = 'headId'; roles[s[1].k] = 'personId';
      notes.push('في الكشف عمودا هوية بدون وصف واضح؛ حدّدت هوية رب الأسرة من سجل المخيم.');
    }
  }
  const anyNames = roles.map((r, c) => r === 'anyName' ? c : -1).filter(c => c >= 0);
  for (const c of anyNames) {
    if (has('headName') && !has('personName')) roles[c] = 'personName';
    else if (has('personName') && !has('headName') && st[c].name > .5) roles[c] = 'headName';
    else if (anyNames.length > 1 && !has('headName') && !has('personName')) { const s = [...anyNames].sort((a, b) => repeats(body, b) - repeats(body, a)); roles[s[0]] = 'headName'; roles[s[1]] = 'personName'; }
  }
  // «الاسم» وحده بجانب «هوية رب الأسرة» يبقى anyName، والمطابقة تقرر هل هو رب الأسرة نفسه أم طفل
  const seen = new Set();
  for (let c = 0; c < width; c++) { const r = roles[c]; if (!r || r === 'notes') continue; if (seen.has(r)) roles[c] = r === 'size' ? 'size2' : ''; else seen.add(r); }
  return roles;
}
const repeats = (body, c) => { const v = body.map(r => norm(r[c])).filter(Boolean); return v.length ? 1 - new Set(v).size / v.length : 0; };
const FOOTER = /^(المجموع|الاجمالي|اجمالي|العدد الكلي|مجموع|التوقيع|توقيع|اعداد|اعتماد|مدير المخيم|ختم|صفحه)/;

export function readTable(sheet, reg, notes, forcedRoles) {
  const rows = sheet.rows || [], width = rows.reduce((m, r) => Math.max(m, (r || []).length), 0);
  const head = findHeader(rows);
  let start, roles;
  if (head) { start = head.i + 1 + (head.skip || 0); roles = head.roles.slice(); }
  else {
    start = rows.findIndex(r => cellsOf(r).some(c => { const d = idDigits(c); return d.length === 9 && !isPhone(d); }) || cellsOf(r).filter(c => nameTokens(c).length >= 3).length && cellsOf(r).filter(Boolean).length <= 2 && !classify([{ t: cellsOf(r).join(' '), w: 1 }]).key && !/(كشف|اسماء|قايمه)/.test(norm(cellsOf(r).join(' '))));
    if (start < 0) return { sheet: sheet.name, title: rows.map(r => cellsOf(r).filter(Boolean).join(' ')).filter(Boolean).slice(0, 12), roles: [], rows: [], header: [] };
    roles = [];
    notes.push(`الورقة «${sheet.name}» بدون سطر عناوين؛ عرفت الأعمدة من محتواها.`);
  }
  const top = rows.slice(0, head ? head.i : start).map(r => [...new Set(cellsOf(r).filter(Boolean))].join(' ')).filter(Boolean);
  const body = rows.slice(start);
  const sample = body.filter(r => cellsOf(r).filter(Boolean).length > 1 || !head).slice(0, 400);
  const header = head ? cellsOf(rows[head.i]).map((c, i) => [c, head.skip ? text(rows[head.i + 1]?.[i]) : ''].filter(Boolean).join(' ')) : [];
  if (forcedRoles) roles = Array.from({ length: width }, (_, c) => forcedRoles[c] || '');
  else roles = fixRoles(Array.from({ length: width }, (_, c) => roles[c] || ''), sample, width, reg, notes);
  const col = {}; roles.forEach((r, c) => { if (r && col[r] === undefined) col[r] = c; });
  const get = (r, k) => col[k] === undefined ? '' : r[col[k]];

  const out = []; let section = { state: readState(sheet.name) === 'excluded' ? '' : readState(sheet.name), batch: findBatch(sheet.name) }, last = null, filledDown = 0;
  body.forEach((r, i) => {
    const cells = cellsOf(r), filled = cells.filter(Boolean); if (!filled.length) return;
    if (head && cells.map(headerRole).filter(x => STRONG.has(x)).length && cells.filter((c, k) => c && c === header[k]).length >= 2) return; // عنوان مكرر في كل صفحة
    const uniq = [...new Set(filled)];
    const hasId = ID_ROLES.some(k => idDigits(get(r, k)).length >= 7), hasName = NAME_ROLES.some(k => nameTokens(get(r, k)).length);
    // سطر فاصل مثل «المرشحين - الدفعة الثانية» يغيّر حالة ما بعده
    if (!hasId && uniq.length <= 2) {
      const line = uniq.join(' '), st = readState(line), b = findBatch(line);
      if ((st && st !== 'excluded' || b) && (uniq.length === 1 || !hasName)) { section = { state: st || (b >= 2 ? 'nominated' : 'confirmed'), batch: b }; last = null; return; }
      if (FOOTER.test(norm(line))) return;
    }
    if (!hasId && !hasName) return;
    if (!hasId && FOOTER.test(norm(filled[0]))) return;
    const row = { line: start + i + 1, sheet: sheet.name, headId: idDigits(get(r, 'headId')), personId: idDigits(get(r, 'personId')), anyId: idDigits(get(r, 'anyId')), headName: text(get(r, 'headName')), personName: text(get(r, 'personName')), anyName: text(get(r, 'anyName')) };
    // هوية رب الأسرة مكتوبة مرة واحدة فوق أسماء أطفاله
    if (last && (row.personName || row.personId) && !row.headId && !row.headName && (last.headId || last.headName) && (col.headId !== undefined || col.headName !== undefined)) { row.headId = last.headId; row.headName = last.headName; row.filled = true; filledDown++; }
    if (row.headId || row.headName) last = row;
    row.birth = birthOf(get(r, 'birth')); row.age = Number(latin(text(get(r, 'age'))).match(/\d{1,2}/)?.[0]) || 0;
    row.size = [text(get(r, 'size')), text(get(r, 'size2'))].filter(Boolean).join(' / ').slice(0, 40);
    row.qty = Number(latin(text(get(r, 'qty'))).match(/\d{1,4}/)?.[0]) || 0;
    const note = text(get(r, 'notes')), bcell = text(get(r, 'batch')), scell = text(get(r, 'state'));
    row.batch = findBatch(bcell, true) || findBatch(scell) || findBatch(note) || section.batch || 0;
    const own = readState(scell) || (/(دفعه|مرشح|احتياط|انتظار|غير مستحق|ملغي|مرفوض|مستبعد)/.test(norm(note)) ? readState(note) : '');
    row.state = own || (row.batch ? (row.batch >= 2 ? 'nominated' : 'confirmed') : section.state) || '';
    row.stateText = scell; row.note = note.slice(0, 200);
    row.kind = text(get(r, 'kind')); row.donor = text(get(r, 'donor')); row.date = get(r, 'date') instanceof Date ? text(get(r, 'date')) : findDate(text(get(r, 'date')), sheet.today || '2026-01-01');
    out.push(row);
  });
  if (filledDown) notes.push(`${filledDown} سطر بدون هوية رب أسرة أخذ هوية السطر الذي فوقه (نفس العائلة)، وتأكدت منها من السجل.`);
  return { sheet: sheet.name, title: top, header, roles, rows: out };
}

/* ---------- مطابقة سطر واحد بالسجل ---------- */
export function matchRow(row, reg) {
  const warn = [], done = (o) => ({ warn, ...o });
  let { headId, personId } = row; const any = row.anyId;
  let pName = row.personName, hName = row.headName; const anyName = row.anyName;
  if (any && !headId && !personId) { if (reg.byFamily.has(any)) headId = any; else if (reg.byPerson.has(any)) personId = any; else headId = any; }
  if (anyName && !pName) pName = anyName;
  const qp = nameTokens(pName), qh = nameTokens(hName);
  const famOf = f => reg.byFamily.get(f) || [], headOf = f => famOf(f).find(p => p.head) || famOf(f)[0];
  const asPerson = (p, how) => done({ how, family: p.fam, person: p.pid, name: p.name, headName: headOf(p.fam)?.name || p.headName, relation: p.relation, inCamp: true, year: p.year });
  const nameWarn = (p, q) => { if (q.length && sameName(q, p.tokens) < 60) warn.push(`الاسم في الكشف «${pName}» لا يشبه المسجّل لهذه الهوية «${p.name}»`); };

  // 1) هوية الفرد: أقوى دليل
  let p = personId && (headId && famOf(headId).find(m => m.pid === personId) || reg.byPerson.get(personId));
  if (p) {
    nameWarn(p, qp);
    if (p.files > 1 && headId !== p.fam) warn.push('هذا الزوج مسجل في ملفات أكثر من زوجة؛ تأكد أن العائلة المختارة هي المقصودة');
    if (headId && headId !== p.fam && headId !== p.pid) warn.push(reg.byFamily.has(headId) ? 'هوية رب الأسرة في الكشف لعائلة أخرى غير عائلة هذا الفرد؛ اعتُمدت عائلته في سجل المخيم' : 'هوية رب الأسرة في الكشف مختلفة عن المسجّلة؛ اعتُمدت المسجّلة');
    return asPerson(p, 'id');
  }
  // 2) هوية رب الأسرة، أو هوية أحد أفراد الأسرة كُتبت مكانها (هوية الزوجة مثلاً)
  let fam = headId && (reg.byFamily.has(headId) ? headId : reg.byPerson.get(headId)?.fam) || '';
  if (fam) {
    const members = famOf(fam), h = headOf(fam);
    if (qh.length && h && !members.some(m => sameName(qh, m.tokens) >= 60)) warn.push(`اسم رب الأسرة في الكشف «${hName}» لا يشبه المسجّل «${h.name}»`);
    if (!qp.length) return done({ how: 'head', family: fam, person: '', name: '', whole: true, headName: h?.name || hName, inCamp: true });
    const s = members.map(m => ({ m, s: sameName(qp, m.tokens) })).filter(x => x.s >= 60).sort((a, b) => b.s - a.s);
    let pick = s[0]; const same = s.filter(x => pick && x.s >= pick.s - 5);
    if (same.length > 1) { const y = Number(row.birth?.slice(0, 4)); const by = y && same.filter(x => x.m.year === y); pick = by && by.length === 1 ? by[0] : null; if (!pick) { warn.push(`في العائلة أكثر من فرد يشبه «${pName}»؛ اختر الصحيح`); return done({ how: 'head', family: fam, person: '', name: pName, headName: h?.name || hName, inCamp: true, options: same.map(x => opt(x.m)) }); } }
    if (pick) {
      if (personId && pick.m.pid && personId !== pick.m.pid && !idTypo(personId, pick.m.pid)) warn.push('هوية الفرد في الكشف مختلفة عن المسجّلة لنفس الاسم');
      if (row.filled && pick.s < 75) warn.push('اسم قريب داخل عائلة السطر السابق');
      // كشف فيه «اسم + هوية رب الأسرة» فقط، والاسم هو رب الأسرة نفسه: المستفيد هو العائلة
      if (pick.m.head && !row.personName && !personId && anyName) return done({ how: 'head', family: fam, person: '', name: '', whole: true, headName: pick.m.name, inCamp: true });
      return asPerson(pick.m, 'head');
    }
    warn.push(`«${pName}» غير مسجّل ضمن أفراد هذه العائلة`);
    return done({ how: 'head', family: fam, person: personId || '', name: pName, headName: h?.name || hName, inCamp: true, options: members.slice(0, 14).map(opt) });
  }
  // 3) لا رقم معروف: بالاسم الكامل، ونقارنه برقم الكشف إن وُجد
  const byName = q => { if (q.length < 3) return []; const exact = reg.byName.get(q.join(' ')); if (exact) return exact.map(m => ({ m, s: 100 })); return reg.people.filter(m => m.tokens.length >= 3 && m.tokens[0][0] === q[0][0]).map(m => ({ m, s: sameName(q, m.tokens) })).filter(x => x.s >= 90 && Math.min(q.length, x.m.tokens.length) >= 3).sort((a, b) => b.s - a.s).slice(0, 8); };
  const given = personId || headId;
  let hits = byName(qp);
  if (qh.length) { const fams = new Set(byName(qh).map(x => x.m.fam)); if (hits.length && fams.size) { const both = hits.filter(x => fams.has(x.m.fam)); if (both.length) hits = both; } else if (!hits.length && fams.size === 1) { const f = [...fams][0], r2 = matchRow({ ...row, headId: f, anyId: '', personId: '' }, reg); r2.warn.unshift(given ? 'رقم الهوية في الكشف غير موجود بالسجل؛ عُرفت العائلة من اسم رب الأسرة' : 'لا يوجد رقم هوية؛ عُرفت العائلة من اسم رب الأسرة'); return r2; } }
  if (row.birth && hits.length > 1) { const by = hits.filter(x => x.m.birth === row.birth); if (by.length === 1) hits = by; }
  if (hits.length === 1) {
    const m = hits[0].m, cand = [m.pid, m.fam].filter(Boolean), typo = given && cand.find(c => idTypo(given, c));
    if (typo) warn.push(`رقم الهوية في الكشف ${given} فيه خطأ خانة؛ الصحيح من السجل ${typo}`);
    else if (given) { warn.push('رقم الهوية في الكشف غير موجود بالسجل، والاسم مطابق لشخص برقم آخر'); }
    else if (hits[0].s < 100) warn.push('مطابقة بالاسم فقط والكتابة مختلفة قليلاً');
    else warn.push('مطابقة بالاسم الكامل فقط (لا يوجد رقم هوية)');
    return asPerson(m, 'name');
  }
  if (hits.length > 1) { warn.push('الاسم مسجّل لأكثر من شخص؛ اختر الصحيح'); return done({ how: 'none', family: '', person: '', name: pName || hName, headName: hName, options: hits.map(x => opt(x.m)) }); }
  // 4) خارج السجل لكن هوية رب الأسرة مكتوبة: الاستعلام بها يعمل
  if (headId && headId.length === 9 && !(any && any === headId && !row.headId)) {
    warn.push(validId(headId) ? 'العائلة غير موجودة في سجل المخيم' : 'رقم هوية رب الأسرة غير موجود بالسجل ويبدو فيه خطأ');
    return done({ how: 'out', family: headId, person: personId || '', name: pName, whole: !pName, headName: hName, inCamp: false });
  }
  if (given && given.length === 9) { warn.push(validId(given) ? 'الرقم والاسم غير موجودين في سجل المخيم' : 'رقم الهوية غير موجود بالسجل ويبدو فيه خطأ'); return done({ how: 'out', family: given, person: '', name: pName || hName, headName: hName, inCamp: false }); }
  warn.push(given ? 'رقم الهوية ناقص أو زائد خانات والاسم غير معروف' : 'لا يوجد رقم هوية والاسم غير معروف في السجل');
  return done({ how: 'none', family: '', person: '', name: pName || hName, headName: hName });
}
const opt = m => ({ family: m.fam, person: m.pid, name: m.name, head: m.headName, relation: m.relation, year: m.year });
export const optionOf = opt;

/* ---------- التحليل الكامل ---------- */
export function readMeta({ fileName, tables, sheets, today }) {
  const lines = [];
  for (const t of tables) for (const l of t.title) lines.push({ t: l, w: 3 });
  lines.push({ t: String(fileName || '').replace(/\.[a-z]{2,4}$/i, '').replace(/[_+]+/g, ' '), w: 2 });
  for (const s of sheets) if (!/^(sheet|ورقه|ورقة|book)\s*\d*$/i.test(text(s.name))) lines.push({ t: s.name, w: 2 });
  const common = k => { const m = new Map(); for (const t of tables) for (const r of t.rows) if (r[k]) m.set(r[k], (m.get(r[k]) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1])[0]; };
  const kind = common('kind'), donorCol = common('donor'), dateCol = common('date');
  const heads = tables.map(t => ({ t: t.header.join(' '), w: .6 }));
  const cat = classify([...lines, ...(kind ? [{ t: kind[0], w: 3 }] : []), ...heads]);
  let donor = findDonor(lines); if (!donor.name && donorCol) donor = { name: findDonor([{ t: donorCol[0] }]).name || donorCol[0].slice(0, 80), sure: true };
  let date = '', time = '', place = '';
  for (const { t } of lines) { date ||= findDate(t, today); time ||= findTime(t); if (!place) { const m = text(t).match(/(?:مكان\s*(?:التوزيع|الاستلام|التسليم)?|(?:نقطة|نقطه|مركز)\s*(?:التوزيع|الاستلام))\s*[:：\-]\s*([^،,\n|]{3,80})/); if (m) place = m[1].replace(/\s*(?:بتاريخ|التاريخ|الساعة|الساعه|يوم).*$/, '').trim(); } }
  if (!date && dateCol) date = dateCol[0];
  const firstLine = lines.find(l => l.w === 3 && classify([{ t: l.t, w: 1 }]).key);
  const title = cat.key && (donor.name || !firstLine) ? composeTitle(cat.key, donor.name) : firstLine ? firstLine.t.replace(/^\s*(كشف|كشوفات|قائمة|أسماء|اسماء)\s*(ب?أسماء|ب?اسماء)?\s*/, '').slice(0, 120) : cat.key ? composeTitle(cat.key, donor.name) : '';
  return { title, category: cat.key, categorySure: cat.sure, categoryAlt: cat.alt || '', donor: donor.name, donorSure: donor.sure, date, dateOld: !!date && date < today, time, place, lines: lines.map(l => l.t).slice(0, 12), batch: lines.map(l => findBatch(l.t)).find(Boolean) || 0, state: lines.map(l => readState(l.t)).find(s => s === 'nominated') || '' };
}
export function analyzeWorkbook({ fileName = '', sheets = [], register = [], today, roles = null }) {
  const notes = [], reg = register?.byPerson ? register : buildRegister(register);
  const tables = sheets.map((s, i) => readTable({ ...s, today }, reg, notes, roles?.[i])), used = tables.filter(t => t.rows.length);
  const meta = readMeta({ fileName, tables, sheets, today });
  const rows = [], seen = new Map();
  const multi = new Set(used.flatMap(t => t.rows.map(r => r.state)).filter(Boolean)).size > 1;
  for (const t of used) for (const r of t.rows) {
    const m = matchRow(r, reg);
    const src = r.state ? 'sheet' : 'default';
    let state = r.state || (meta.batch >= 2 || !multi && meta.state === 'nominated' ? 'nominated' : 'confirmed');
    const batch = r.batch || (meta.batch && !multi ? meta.batch : 0);
    if (!r.state && multi) m.warn.push('الحالة غير مكتوبة لهذا الاسم مع أنها مكتوبة لغيره؛ اعتبرته «استلام مؤكد»');
    const row = { n: rows.length + 1, sheet: r.sheet, line: r.line, family: m.family, person: m.person, name: m.whole ? '' : m.name, raw: [r.personName || r.anyName, r.headName].filter(Boolean).join(' — '), rawId: r.personId || r.headId || r.anyId, headName: m.headName || '', relation: m.relation || '', whole: !!m.whole, size: r.size, qty: r.qty, batch, state: state === 'excluded' ? 'confirmed' : state, stateFrom: src, excluded: state === 'excluded', reason: state === 'excluded' ? (r.stateText || r.note) : '', how: m.how, inCamp: !!m.inCamp, warn: m.warn, options: m.options || [], note: r.note, birth: r.birth || '' };
    const key = row.family && (row.whole ? row.family + '|*' : row.person ? 'p' + row.person : row.family + '|' + nameKey(row.name));
    if (key && !row.excluded) {
      const first = seen.get(key);
      if (first) { row.excluded = true; row.dup = first.n; row.reason = `مكرر — موجود في السطر ${first.line}${first.sheet !== row.sheet ? ' من ورقة «' + first.sheet + '»' : ''}`; if (first.state !== row.state) first.warn.push('نفس الاسم مكتوب مرة «مؤكد» ومرة «مرشح»؛ اعتُمدت الأولى'); }
      else seen.set(key, row);
    }
    rows.push(row);
  }
  for (const r of rows) r.status = statusOf(r);
  return { meta, tables, rows, notes: [...new Set(notes)], register: reg };
}
/* ok: جاهز | review: يحتاج نظرة وتأكيد | error: لا يمكن نشره بدون عائلة | out: مستبعد */
export function statusOf(r) { return r.excluded ? 'out' : !/^\d{5,12}$/.test(r.family || '') ? 'error' : r.warn?.length && !r.reviewed ? 'review' : 'ok'; }

/* ---------- نص ملصوق أو CSV → جدول ---------- */
export function parseDelimited(src) {
  const s = String(src || '').replace(/^\ufeff/, '').replace(/\r\n?/g, '\n'), first = s.split('\n').slice(0, 20).join('\n');
  const sep = ['\t', ';', '|', ','].map(c => [c, first.split(c).length]).sort((a, b) => b[1] - a[1])[0]; const d = sep[1] > 1 ? sep[0] : '\t';
  const rows = [[]]; let cell = '', q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"' && !cell) q = true; else if (c === d) { rows.at(-1).push(cell); cell = ''; } else if (c === '\n') { rows.at(-1).push(cell); cell = ''; rows.push([]); } else cell += c;
  }
  rows.at(-1).push(cell);
  // «1- أحمد محمد علي 400000001» في خلية واحدة: افصل الرقم عن الاسم
  const out = rows.filter(r => r.some(x => x.trim()));
  if (out.every(r => r.length === 1)) return out.map(([x]) => { const t = latin(x), ids = t.match(/(?<!\d)\d{9}(?!\d)/g); if (!ids) return [x.replace(/^\s*\(?\d{1,4}\s*[-.)ـ]+\s*/, '')]; return [x.replace(/[\d٠-٩]+/g, ' ').replace(/^[\s\-.):]+/, '').replace(/(رقم)?\s*(ال)?هوي[ةه]\s*:?/g, ' ').replace(/\s+[-:–]\s*$/, '').replace(/\s+/g, ' ').trim(), ...ids]; });
  return out;
}
