/* علامة النجاح: صح أخضر متحرك مع صوت النجاح، عند كل إجراء ناجح في المنظومة.
 * تلتقط رسائل النجاح التي تظهرها المنظومة أصلاً (تم الحفظ، تمت الإضافة، حُذفت...)،
 * فلا حاجة لتعديل كل زر على حدة. الحركة مضبوطة على نغمتي الصوت:
 *   0 ms   النغمة الأولى  → تظهر الدائرة الخضراء
 *   140 ms النغمة الثانية → تُرسم علامة الصح وتنطلق الموجة والشرارات
 */
(function () {
  "use strict";
  if (window.mooodSuccess) return;
  const SOUND_URL = "./assets/sounds/success.m4a?v=1";
  const MUTE_KEY = "moood_success_sound_off";
  const HIT2 = 140;     // second note, ms after the first
  const HOLD = 1450;    // how long the badge stays
  const reduce = () => window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- sound ---------- */
  let ctx = null, buffer = null, loading = null, fallback = null;
  function audioCtx() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { ctx = window.__abAudio || new AC(); window.__abAudio = ctx; } catch (_) { ctx = null; }
    return ctx;
  }
  function load() {
    if (buffer || loading) return loading;
    const a = audioCtx();
    if (!a) return null;
    loading = fetch(SOUND_URL).then(r => r.arrayBuffer())
      .then(b => new Promise((res, rej) => { const p = a.decodeAudioData(b, res, rej); if (p && p.then) p.then(res, rej); }))
      .then(b => { buffer = b; return b; })
      .catch(() => { loading = null; return null; });
    return loading;
  }
  // Phones only allow sound after the person has touched the page once: wake it up then.
  function unlock() {
    const a = audioCtx();
    if (a && a.state === "suspended") a.resume().catch(() => {});
    load();
  }
  ["pointerdown", "touchstart", "keydown"].forEach(e => addEventListener(e, unlock, { capture: true, passive: true }));

  const muted = () => { try { return localStorage.getItem(MUTE_KEY) === "1"; } catch (_) { return false; } };
  /* Plays the sound; returns how many ms until it is actually heard, so the picture can wait for it. */
  function play() {
    if (muted()) return 0;
    const a = audioCtx();
    if (a && buffer && a.state === "running") {
      try {
        const src = a.createBufferSource(), g = a.createGain();
        g.gain.value = 0.9; src.buffer = buffer; src.connect(g).connect(a.destination); src.start();
        return Math.min(120, Math.max(0, ((a.outputLatency || 0) + (a.baseLatency || 0)) * 1000));
      } catch (_) {}
    }
    try { fallback = fallback || new Audio(SOUND_URL); fallback.currentTime = 0; fallback.volume = 0.9; fallback.play().catch(() => {}); } catch (_) {}
    if (a && !buffer) load();
    return 40;
  }

  /* ---------- picture ---------- */
  const css = `
  .msx{position:fixed;inset:0;z-index:2147483646;display:grid;place-items:center;pointer-events:auto;cursor:pointer}
  .msx-veil{position:absolute;inset:0;background:radial-gradient(circle at 50% 50%,rgba(240,253,244,.55),rgba(15,23,42,.34) 75%);-webkit-backdrop-filter:blur(9px) saturate(1.1);backdrop-filter:blur(9px) saturate(1.1);opacity:0}
  .msx.on .msx-veil{animation:msxVeil .32s ease-out forwards}
  .msx.off .msx-veil{animation:msxVeilOut .3s ease-in forwards}
  @keyframes msxVeil{to{opacity:1}}
  @keyframes msxVeilOut{from{opacity:1}to{opacity:0}}
  html[data-theme="dark"] .msx-veil{background:radial-gradient(circle at 50% 50%,rgba(20,83,45,.30),rgba(2,6,23,.62) 75%)}
  .msx-card{position:relative;display:flex;flex-direction:column;align-items:center;gap:14px;min-width:176px;max-width:min(320px,calc(100vw - 48px));padding:26px 24px 20px;border-radius:30px;
    background:#fff;
    box-shadow:0 24px 60px rgba(6,40,24,.22),0 2px 0 rgba(255,255,255,.7) inset,0 0 0 1px rgba(22,163,74,.10);
    opacity:0;transform:translateY(10px) scale(.82);pointer-events:auto;cursor:pointer}
  .msx.on .msx-card{animation:msxIn .42s cubic-bezier(.18,1.35,.4,1) forwards}
  .msx.off .msx-card,.msx.off .msx-card.beat{animation:msxOut .26s cubic-bezier(.4,0,1,1) forwards}
  .msx-art{position:relative;width:96px;height:96px}
  .msx-art svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
  .msx-glow{position:absolute;inset:-14px;border-radius:50%;background:radial-gradient(circle,rgba(34,197,94,.42),rgba(34,197,94,0) 68%);opacity:0;transform:scale(.6)}
  .msx-disc{transform-origin:48px 48px;transform:scale(0)}
  .msx-rim{fill:none;stroke:rgba(255,255,255,.55);stroke-width:1.5}
  .msx-tick{fill:none;stroke:#fff;stroke-width:7.5;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:60;stroke-dashoffset:60;filter:drop-shadow(0 2px 2px rgba(6,78,38,.35))}
  .msx-wave{fill:none;stroke:#22c55e;stroke-width:3;transform-origin:48px 48px;opacity:0}
  .msx-spark{transform-origin:48px 48px;opacity:0}
  .msx-text{font-family:inherit;font-weight:700;font-size:15.5px;line-height:1.7;color:#0b3b22;text-align:center;opacity:0;transform:translateY(6px);overflow-wrap:anywhere}
  .msx.on .msx-disc{animation:msxPop .5s cubic-bezier(.2,1.6,.4,1) forwards}
  .msx.on .msx-glow{animation:msxGlow 1.1s ease-out ${HIT2}ms forwards}
  .msx.on .msx-tick{animation:msxDraw .34s cubic-bezier(.55,0,.25,1) ${HIT2}ms forwards}
  .msx.on .msx-wave.w1{animation:msxWave .7s cubic-bezier(.1,.6,.3,1) ${HIT2}ms forwards}
  .msx.on .msx-wave.w2{animation:msxWave .9s cubic-bezier(.1,.6,.3,1) ${HIT2 + 110}ms forwards}
  .msx.on .msx-spark{animation:msxSpark .62s cubic-bezier(.15,.7,.3,1) ${HIT2 + 40}ms forwards}
  .msx.on .msx-text{animation:msxText .4s ease-out ${HIT2 + 140}ms forwards}
  .msx.on .msx-card.beat{animation:msxIn .42s cubic-bezier(.18,1.35,.4,1) forwards,msxBeat .36s ease-out ${HIT2}ms}
  @keyframes msxIn{to{opacity:1;transform:none}}
  @keyframes msxOut{from{opacity:1;transform:none}to{opacity:0;transform:translateY(-8px) scale(.94)}}
  @keyframes msxPop{0%{transform:scale(0)}60%{transform:scale(1.12)}100%{transform:scale(1)}}
  @keyframes msxDraw{to{stroke-dashoffset:0}}
  @keyframes msxGlow{0%{opacity:0;transform:scale(.6)}35%{opacity:1;transform:scale(1.05)}100%{opacity:.35;transform:scale(1.15)}}
  @keyframes msxWave{0%{opacity:.75;transform:scale(1)}100%{opacity:0;transform:scale(1.75)}}
  @keyframes msxSpark{0%{opacity:0;transform:rotate(var(--r)) translateY(0) scale(.4)}25%{opacity:1}100%{opacity:0;transform:rotate(var(--r)) translateY(-64px) scale(1)}}
  @keyframes msxText{to{opacity:1;transform:none}}
  @keyframes msxBeat{0%{scale:1}40%{scale:1.035}100%{scale:1}}
  html[data-theme="dark"] .msx-card{background:#111c30;box-shadow:0 24px 60px rgba(0,0,0,.5),0 0 0 1px rgba(74,222,128,.16)}
  html[data-theme="dark"] .msx-text{color:#dcfce7}
  @media (prefers-reduced-motion:reduce){.msx.on .msx-card,.msx.on .msx-disc,.msx.on .msx-tick,.msx.on .msx-text{animation-duration:.01s!important;animation-delay:0s!important}.msx-wave,.msx-spark,.msx-glow{display:none}}
  @media print{.msx{display:none!important}}`;
  function style() {
    if (document.getElementById("msx-style")) return;
    const s = document.createElement("style"); s.id = "msx-style"; s.textContent = css; document.head.appendChild(s);
  }
  const SPARKS = [[0, "#22c55e", 4], [45, "#86efac", 3], [90, "#16a34a", 4], [135, "#4ade80", 3], [180, "#22c55e", 4], [225, "#bbf7d0", 3], [270, "#16a34a", 4], [315, "#4ade80", 3]];
  function art() {
    return `<span class="msx-glow"></span><svg viewBox="0 0 96 96" aria-hidden="true">
      <defs><linearGradient id="msxG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4ade80"/><stop offset=".55" stop-color="#22c55e"/><stop offset="1" stop-color="#15803d"/></linearGradient></defs>
      <circle class="msx-wave w1" cx="48" cy="48" r="44"/><circle class="msx-wave w2" cx="48" cy="48" r="44"/>
      ${SPARKS.map(([r, c, s]) => `<circle class="msx-spark" style="--r:${r}deg" cx="48" cy="6" r="${s}" fill="${c}"/>`).join("")}
      <g class="msx-disc"><circle cx="48" cy="48" r="44" fill="url(#msxG)"/><circle class="msx-rim" cx="48" cy="48" r="40.5"/>
      <path class="msx-tick" d="M29 49.5 42 62 67 35"/></g></svg>`;
  }

  let host = null, hideTimer = 0, outTimer = 0, last = 0, lastText = "";
  function hide() {
    if (!host) return;
    clearTimeout(hideTimer);
    host.classList.add("off");
    const h = host; outTimer = setTimeout(() => { h.remove(); if (host === h) host = null; flushQueue(); }, 290);
  }
  /* Ends the check early (but never before the check is drawn), for a notice that must follow it. */
  function hideSoon() {
    if (!host || host.classList.contains("off")) return 0;
    const left = Math.max(0, 760 - (Date.now() - last));
    clearTimeout(hideTimer); hideTimer = setTimeout(hide, left);
    return left + 300;
  }
  function show(text) {
    style();
    const now = Date.now();
    // A second success right after the first only updates the words.
    if (host && host.classList.contains("on") && now - last < 900) {
      const tx = host.querySelector(".msx-text"); if (tx && text) tx.textContent = text;
      clearTimeout(hideTimer); hideTimer = setTimeout(hide, HOLD); return;
    }
    if (host) { clearTimeout(outTimer); host.remove(); host = null; }
    last = now; lastText = text;
    const wait = play();
    try { navigator.vibrate && navigator.vibrate([12, HIT2 - 12, 26]); } catch (_) {}
    const h = document.createElement("div");
    h.className = "msx"; h.setAttribute("role", "status"); h.setAttribute("aria-live", "polite");
    h.innerHTML = `<div class="msx-veil"></div><div class="msx-card beat"><div class="msx-art">${art()}</div><div class="msx-text"></div></div>`;
    h.querySelector(".msx-text").textContent = text || "تم بنجاح";
    h.addEventListener("click", hide);
    document.body.appendChild(h); host = h;
    const go = () => { if (host === h) h.classList.add("on"); };
    wait > 8 && !reduce() ? setTimeout(go, wait) : requestAnimationFrame(go);
    hideTimer = setTimeout(hide, HOLD + wait);
  }

  /* ---------- which messages are a success ---------- */
  const OK = /^(✓\s*)?(تم|تمت|تمّت|تمّ|نجح|نجحت|اكتمل|اكتملت|حُفظ|حفظ|حُفظت|حفظت|أُضيف|أضيف|أُضيفت|أضيفت|حُذف|حذف|حُذفت|حذفت|نُقل|نقل|نُقلت|نقلت|سُجّل|سجّل|سُجّلت|سجّلت|سجلت|استُرجع|استرجع|استُرجعت|أُرسل|أرسل|أُرسلت|أرسلت|اعتُمد|اعتمد|اعتُمدت|أُلغي|ألغي|أُلغيت|فُعّل|تفعيل الحساب تم)/;
  // warnings, and the automatic messages of syncing in the background, are not a person's action
const NOT = /(تنبيه|تحذير|تعذر|تعذّر|فشل|خطأ|لم يتم|لم تتم|لم يُرسل|لم يرسل|لا يمكن|لا توجد|لكن|غير مسموح|يرجى|حاول مرة|مرفوض|رُفض|منع|يحتاج|تم العثور|جاري المزامنة|بانتظار عودة|تلقائياً|من السحابة|بأحدث نسخة|تحديث جديد للمنظومة|تمت مزامنة|ناقصة على هذا الجهاز|تطبيق تعديلات الأسر)/;
  function isSuccess(msg) { const s = String(msg ?? "").trim(); return s.length > 1 && s.length < 220 && OK.test(s) && !NOT.test(s); }

  /* ---------- the other notices: error, warning, information ---------- */
  const NCSS = `
  .mnt-stack{position:fixed;top:calc(env(safe-area-inset-top,0px) + 12px);left:50%;transform:translateX(-50%);z-index:2147483647;display:flex;flex-direction:column;align-items:center;gap:8px;width:min(440px,calc(100vw - 24px));pointer-events:none}
  .mnt{--k:#2563eb;--kb:#eff6ff;position:relative;display:flex;align-items:flex-start;gap:11px;width:100%;box-sizing:border-box;padding:12px 12px 14px 10px;border-radius:18px;background:#fff;color:#0f1f3a;
    box-shadow:0 14px 34px rgba(15,23,42,.16),0 2px 6px rgba(15,23,42,.06),0 0 0 1px rgba(15,23,42,.06);overflow:hidden;pointer-events:auto;touch-action:pan-y;cursor:grab;
    opacity:0;transform:translateY(-120%) scale(.9);will-change:transform,opacity}
  .mnt.shown{opacity:1;transform:none}
  .mnt.shown .mnt-ic{opacity:1;transform:none}
  .mnt.in{animation:mntIn .52s cubic-bezier(.2,1.25,.35,1) forwards}
  .mnt.out{animation:mntOut .3s cubic-bezier(.5,0,.9,.4) forwards}
  .mnt.bump{animation:mntBump .38s ease-out}
  .mnt-ic{flex:0 0 auto;display:grid;place-items:center;width:34px;height:34px;border-radius:12px;background:var(--kb);color:var(--k);transform:scale(.4);opacity:0}
  .mnt.in .mnt-ic,.mnt.bump .mnt-ic{animation:mntIc .5s cubic-bezier(.2,1.6,.4,1) .1s forwards}
  .mnt.bump .mnt-ic{opacity:1;transform:none}
  .mnt-ic svg{width:19px;height:19px}
  .mnt-err.in .mnt-ic svg{animation:mntShake .5s ease-in-out .45s}
  .mnt-warn.in .mnt-ic svg{animation:mntRing .7s ease-in-out .4s}
  .mnt-msg{flex:1;min-width:0;margin:6px 0 0;font-family:inherit;font-size:14px;line-height:1.75;font-weight:600;white-space:pre-wrap;overflow-wrap:anywhere;max-height:40vh;overflow:auto}
  .mnt-x{flex:0 0 auto;display:grid;place-items:center;width:30px;height:30px;margin-top:2px;border:0;border-radius:10px;background:transparent;color:#94a3b8;cursor:pointer}
  .mnt-x:hover{background:#f1f5f9;color:#475569}
  .mnt-x svg{width:15px;height:15px}
  .mnt-bar{position:absolute;inset:auto 0 0 0;height:3px;background:color-mix(in srgb,var(--k) 14%,transparent)}
  .mnt-bar i{position:absolute;inset:0;background:var(--k);transform-origin:right;animation:mntBar var(--d) linear forwards}
  .mnt.hold .mnt-bar i{animation-play-state:paused}
  .mnt-err{--k:#dc2626;--kb:#fef2f2}.mnt-warn{--k:#d97706;--kb:#fffbeb}.mnt-info{--k:#2563eb;--kb:#eff6ff}
  .mnt:before{content:"";position:absolute;inset:0 0 0 auto;width:4px;background:var(--k);border-radius:0 18px 18px 0}
  @keyframes mntIn{0%{opacity:0;transform:translateY(-120%) scale(.9)}60%{opacity:1}100%{opacity:1;transform:none}}
  @keyframes mntOut{from{opacity:1;transform:translate(var(--sx,0),0)}to{opacity:0;transform:translate(var(--ox,0),-60%) scale(.94)}}
  @keyframes mntBump{0%{transform:none}35%{transform:scale(1.03)}100%{transform:none}}
  @keyframes mntIc{to{opacity:1;transform:none}}
  @keyframes mntShake{0%,100%{transform:none}20%{transform:translateX(-3px) rotate(-8deg)}40%{transform:translateX(3px) rotate(8deg)}60%{transform:translateX(-2px)}80%{transform:translateX(2px)}}
  @keyframes mntRing{0%,100%{transform:none}25%{transform:rotate(-14deg)}50%{transform:rotate(12deg)}75%{transform:rotate(-6deg)}}
  @keyframes mntBar{from{transform:scaleX(1)}to{transform:scaleX(0)}}
  html[data-theme="dark"] .mnt{background:#111c30;color:#e5edf9;box-shadow:0 14px 34px rgba(0,0,0,.45),0 0 0 1px rgba(148,163,184,.14)}
  html[data-theme="dark"] .mnt-err{--kb:#7f1d1d55;--k:#f87171}html[data-theme="dark"] .mnt-warn{--kb:#78350f55;--k:#fbbf24}html[data-theme="dark"] .mnt-info{--kb:#1e3a8a55;--k:#7aa7ff}
  html[data-theme="dark"] .mnt-x:hover{background:#1e293b;color:#cbd5e1}
  @media (prefers-reduced-motion:reduce){.mnt.in,.mnt.out,.mnt.bump{animation-duration:.01s!important}.mnt-ic{opacity:1;transform:none}}
  @media print{.mnt-stack{display:none!important}}`;
  const NICON = {
    err: '<circle cx="12" cy="12" r="9"/><path d="M15 9l-6 6M9 9l6 6"/>',
    warn: '<path d="M12 3.5 2.5 20h19Z"/><path d="M12 10v4.5M12 17.5h.01"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.5h.01"/>'
  };
  const svgI = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ERR = /(تعذر|تعذّر|فشل|خطأ|غير متاح|لم يتم|لم تتم|لا يمكن|غير مسموح|مرفوض|رُفض|انتهت|غير صحيح|غير صالح|error|failed)/i;
  const WARN = /(تنبيه|تحذير|انتبه|يرجى|لكن|يحتاج|منع|لم يُرسل|انتظر|بانتظار|اختر|أدخل|اكتب|حدد|لا توجد|لا يوجد|مطلوب|warning)/i;
  const kindOf = m => ERR.test(m) ? "err" : WARN.test(m) ? "warn" : "info";
  let stack = null; const queue = [];
  function nstyle() { if (!document.getElementById("mnt-style")) { const st = document.createElement("style"); st.id = "mnt-style"; st.textContent = NCSS; document.head.appendChild(st); } }
  function dropNotice(el, dx) {
    if (!el || el.classList.contains("out")) return;
    clearTimeout(el._t); el.style.setProperty("--ox", dx ? (dx > 0 ? "70%" : "-70%") : "0");
    el.classList.remove("in", "bump"); el.classList.add("out");
    setTimeout(() => {
      // the ones below slide up smoothly instead of jumping
      el.style.transition = "height .22s ease, margin .22s ease, padding .22s ease";
      el.style.height = el.offsetHeight + "px"; void el.offsetHeight;
      el.style.height = "0px"; el.style.paddingTop = el.style.paddingBottom = "0px"; el.style.marginTop = "-8px";
      setTimeout(() => el.remove(), 230);
    }, 280);
  }
  function arm(el) {
    clearTimeout(el._t); el._left = el._left ?? el._dur; el._start = Date.now();
    el._t = setTimeout(() => dropNotice(el), el._left);
  }
  function pause(el) { if (el._t) { clearTimeout(el._t); el._t = 0; el._left = Math.max(400, el._left - (Date.now() - el._start)); el.classList.add("hold"); } }
  function resume(el) { if (!el._t && !el.classList.contains("out")) { el.classList.remove("hold"); arm(el); } }
  function notice(msg, kind) {
    nstyle();
    if (!stack || !stack.isConnected) { stack = document.createElement("div"); stack.className = "mnt-stack"; stack.setAttribute("aria-live", "polite"); document.body.appendChild(stack); }
    const k = kind || kindOf(msg);
    // the same notice again: it just pulses and starts its time again
    for (const el of stack.children) if (el._msg === msg && !el.classList.contains("out")) {
      el.classList.remove("in", "bump"); void el.offsetWidth; el.classList.add("bump"); el._left = el._dur; arm(el);
      const bar = el.querySelector(".mnt-bar i"); bar.style.animation = "none"; void bar.offsetWidth; bar.style.animation = ""; return;
    }
    const dur = Math.min(13000, (k === "err" ? 6500 : k === "warn" ? 5200 : 3600) + msg.length * 45);
    const el = document.createElement("div");
    el.className = "mnt mnt-" + k; el.setAttribute("role", k === "err" ? "alert" : "status");
    el.style.setProperty("--d", dur + "ms");
    el.innerHTML = `<span class="mnt-ic">${svgI(NICON[k])}</span><p class="mnt-msg"></p><button type="button" class="mnt-x" aria-label="إغلاق">${svgI('<path d="M6 6l12 12M18 6 6 18"/>')}</button><span class="mnt-bar"><i></i></span>`;
    el.querySelector(".mnt-msg").textContent = msg;
    el._msg = msg; el._dur = dur;
    el.querySelector(".mnt-x").addEventListener("click", e => { e.stopPropagation(); dropNotice(el); });
    // hold it while it is touched; swipe it sideways or up to close it
    let sx = 0, sy = 0, drag = false;
    el.addEventListener("pointerdown", e => { if (e.target.closest(".mnt-x")) return; drag = true; sx = e.clientX; sy = e.clientY; pause(el); el.style.transition = "none"; try { el.setPointerCapture(e.pointerId); } catch (_) {} });
    el.addEventListener("pointermove", e => { if (!drag) return; const dx = e.clientX - sx, dy = Math.min(0, e.clientY - sy); el.style.transform = `translate(${dx}px,${dy}px)`; el.style.opacity = String(Math.max(.25, 1 - (Math.abs(dx) + Math.abs(dy)) / 260)); });
    const end = e => { if (!drag) return; drag = false; const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(dx) > 70 || dy < -40) { el.style.setProperty("--sx", dx + "px"); el.style.transform = ""; el.style.opacity = ""; dropNotice(el, dx); return; }
      el.style.transition = "transform .3s cubic-bezier(.2,1.3,.4,1),opacity .2s"; el.style.transform = ""; el.style.opacity = ""; resume(el); };
    el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
    el.addEventListener("mouseenter", () => pause(el)); el.addEventListener("mouseleave", () => { if (!drag) resume(el); });
    stack.prepend(el);
    while (stack.children.length > 3) { const old = stack.lastElementChild; if (old.classList.contains("out")) old.remove(); else { dropNotice(old); break; } }
    requestAnimationFrame(() => { el.classList.add("in", "shown"); arm(el); });
  }
  function flushQueue() { while (queue.length) { const [m, k] = queue.shift(); notice(m, k); } }
  /* Every message on the screen goes through here: a success gets the green check, the rest a notice.
     A notice that comes while the check is showing waits until the check has finished. */
  function notify(msg, kind) {
    const m = String(msg ?? "").trim(); if (!m) return;
    if (kind === "success" || (!kind && isSuccess(m))) { show(m); return; }
    const k = kind === "error" ? "err" : kind === "warn" ? "warn" : kind === "info" ? "info" : "";
    if (host && !host.classList.contains("off")) { queue.push([m, k]); hideSoon(); return; }
    if (host) { queue.push([m, k]); return; }
    notice(m, k);
  }
  window.mooodNotify = notify;

  window.mooodSuccess = {
    show,
    isSuccess,
    /* Called from the system's message boxes: shows the check and says whether it took the message. */
    claim(msg, force) { if (!force && !isSuccess(msg)) return false; try { show(String(msg).trim()); return true; } catch (_) { return false; } },
    get muted() { return muted(); },
    setMuted(v) { try { v ? localStorage.setItem(MUTE_KEY, "1") : localStorage.removeItem(MUTE_KEY); } catch (_) {} }
  };
  // The old short beep now plays only when no check was just shown (they never sound together).
  window.playSaveSound = function () { if (Date.now() - last > 700) play(); };
})();
