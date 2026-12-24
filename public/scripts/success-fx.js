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
  .msx-veil{position:absolute;inset:0;background:radial-gradient(circle at 50% 50%,var(--s-card,rgba(240,253,244,.55)),rgba(15,23,42,.34) 75%);-webkit-backdrop-filter:blur(9px) saturate(1.1);backdrop-filter:blur(9px) saturate(1.1);opacity:0}
  .msx.on .msx-veil{animation:msxVeil .32s ease-out forwards}
  .msx.off .msx-veil{animation:msxVeilOut .3s ease-in forwards}
  @keyframes msxVeil{to{opacity:1}}
  @keyframes msxVeilOut{from{opacity:1}to{opacity:0}}
  html[data-theme="dark"] .msx-veil{background:radial-gradient(circle at 50% 50%,rgba(20,83,45,.30),rgba(2,6,23,.62) 75%)}
  .msx-card{position:relative;display:flex;flex-direction:column;align-items:center;gap:14px;min-width:176px;max-width:min(320px,calc(100vw - 48px));padding:26px 24px 20px;border-radius:30px;
    background:var(--s-card,#fff);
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
  .msx-text{font-family:inherit;font-weight:700;font-size:15.5px;line-height:1.7;color:var(--c-ok,#0b3b22);text-align:center;opacity:0;transform:translateY(6px);overflow-wrap:anywhere}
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
  html[data-theme="dark"] .msx-card{background:var(--s-card,#111c30);box-shadow:0 24px 60px rgba(0,0,0,.5),0 0 0 1px rgba(74,222,128,.16)}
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

  /* ---------- the other notices: error, warning, information ----------
     Each one drops from the top as a small dark circle, then grows into its card in one motion
     (the way an island opens), with a ring round its icon that counts its time down. */
  const NCSS = `
  .mnt-stack{position:fixed;top:calc(env(safe-area-inset-top,0px) + 10px);left:0;right:0;height:0;z-index:2147483647;pointer-events:none}
  .mnt{--c:#5ea2ff;position:absolute;top:0;left:50%;box-sizing:border-box;overflow:hidden;border-radius:24px;pointer-events:auto;touch-action:pan-y;cursor:grab;user-select:none;-webkit-user-select:none;
    background:linear-gradient(180deg,#1a2236 0%,#0c1222 100%);color:#f1f5f9;
    box-shadow:0 20px 44px -12px rgba(2,6,23,.55),0 6px 14px rgba(2,6,23,.18),inset 0 1px 0 rgba(255,255,255,.09),0 0 0 1px rgba(255,255,255,.05);
    transition:transform .42s cubic-bezier(.3,1.25,.4,1),opacity .3s ease,height .38s cubic-bezier(.3,1.2,.4,1);will-change:transform,width,height}
  .mnt.drag{transition:none;cursor:grabbing}
  .mnt:before{content:"";position:absolute;inset:-40% -10% auto auto;width:62%;height:180%;background:radial-gradient(closest-side,color-mix(in srgb,var(--c) 30%,transparent),transparent);opacity:.55;pointer-events:none}
  .mnt:after{content:"";position:absolute;inset:0;border-radius:inherit;padding:1px;background:linear-gradient(120deg,color-mix(in srgb,var(--c) 55%,transparent),transparent 45%);-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;pointer-events:none}
  .mnt-dot{position:absolute;inset:0;display:grid;place-items:center;color:var(--c)}
  .mnt-dot svg{width:22px;height:22px}
  .mnt-in{position:relative;display:flex;align-items:flex-start;gap:12px;padding:12px 14px 12px 10px;opacity:0}
  .mnt-ic{position:relative;flex:0 0 auto;width:40px;height:40px;display:grid;place-items:center}
  .mnt-ic .ring{position:absolute;inset:0;transform:rotate(-90deg)}
  .mnt-ic .ring circle{fill:none;stroke-width:2.4}
  .mnt-ic .ring .tr{stroke:rgba(255,255,255,.1)}
  .mnt-ic .ring .pr{stroke:var(--c);stroke-linecap:round;stroke-dasharray:113.1;stroke-dashoffset:0}
  .mnt-ic .bub{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;color:var(--c);background:color-mix(in srgb,var(--c) 18%,transparent);box-shadow:0 0 18px color-mix(in srgb,var(--c) 45%,transparent)}
  .mnt-ic .bub svg{width:18px;height:18px}
  .mnt-ic .bub path{stroke-dasharray:24;stroke-dashoffset:24}
  .mnt-ic .pulse{position:absolute;inset:5px;border-radius:50%;border:2px solid var(--c);opacity:0}
  .mnt-tx{flex:1;min-width:0;padding-top:1px}
  .mnt-k{display:block;font-size:11.5px;font-weight:800;letter-spacing:.2px;color:var(--c);line-height:1.5}
  .mnt-msg{margin:1px 0 0;font-size:13.5px;line-height:1.7;font-weight:600;color:#e7edf7;white-space:pre-wrap;overflow-wrap:anywhere;max-height:38vh;overflow:auto}
  .mnt-x{flex:0 0 auto;display:grid;place-items:center;width:28px;height:28px;margin-top:6px;border:0;border-radius:50%;background:rgba(255,255,255,.07);color:rgba(226,232,240,.7);cursor:pointer;transition:background .2s,color .2s,transform .2s}
  .mnt-x:hover{background:rgba(255,255,255,.14);color:#fff}
  .mnt-x:active{transform:scale(.88)}
  .mnt-x svg{width:13px;height:13px}
  .mnt.back .mnt-in{opacity:0!important;transition:opacity .2s}
  .mnt-err{--c:var(--c-bad,#ff6161)}.mnt-warn{--c:#ffb224}.mnt-info{--c:#62a6ff}
  html[data-theme="dark"] .mnt{background:linear-gradient(180deg,var(--s-4,#1d273d) 0%,var(--s-card,#10182b) 100%);box-shadow:0 20px 44px -12px rgba(0,0,0,.7),inset 0 1px 0 rgba(255,255,255,.1),0 0 0 1px rgba(148,163,184,.16)}
  @media print{.mnt-stack{display:none!important}}`;
  const KIND = {
    err: { label: "تعذّر الإجراء", glyph: '<path d="M8.6 8.6l6.8 6.8M15.4 8.6l-6.8 6.8"/>', buzz: [18, 70, 18] },
    warn: { label: "تنبيه", glyph: '<path d="M12 6.8v6.6"/><path d="M12 17.2v.01"/>', buzz: [14] },
    info: { label: "للعلم", glyph: '<path d="M12 10.6v6.6"/><path d="M12 6.8v.01"/>', buzz: null }
  };
  const svgI = (d, w = 2.6) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ERR = /(تعذر|تعذّر|فشل|خطأ|غير متاح|لم يتم|لم تتم|لا يمكن|غير مسموح|مرفوض|رُفض|انتهت|غير صحيح|غير صالح|error|failed)/i;
  const WARN = /(تنبيه|تحذير|انتبه|يرجى|لكن|يحتاج|منع|لم يُرسل|انتظر|بانتظار|اختر|أدخل|اكتب|حدد|لا توجد|لا يوجد|مطلوب|warning)/i;
  const kindOf = m => ERR.test(m) ? "err" : WARN.test(m) ? "warn" : "info";
  const PILL = 46, CIRC = 113.1;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const still = () => reduce();
  let stack = null; const live = []; const queue = [];
  function nstyle() { if (!document.getElementById("mnt-style")) { const st = document.createElement("style"); st.id = "mnt-style"; st.textContent = NCSS; document.head.appendChild(st); } }
  const pos = (i, extra = "") => `translateX(-50%) translateY(${i * 10}px) scale(${1 - i * 0.06})${extra}`;
  function layout() {
    live.forEach((el, i) => {
      el.style.zIndex = String(20 - i);
      el.classList.toggle("back", i > 0);
      if (!el._ready) return;
      el.style.transform = pos(i);
      el.style.opacity = i === 0 ? "1" : i === 1 ? ".7" : ".4";
      el.style.height = (i > 0 && live[0]._h ? Math.min(el._h, live[0]._h) : el._h) + "px";
      if (el._ring) { if (i === 0 && !el._held) el._ring.play(); else el._ring.pause(); }
    });
  }
  async function enter(el) {
    const dot = el.querySelector(".mnt-dot"), inn = el.querySelector(".mnt-in");
    if (still()) {
      el.style.width = el._w + "px"; el.style.height = el._h + "px"; inn.style.opacity = "1"; dot.remove();
      el.querySelectorAll(".bub path").forEach(p => p.style.strokeDashoffset = "0");
      el._ready = true; layout(); startRing(el); return;
    }
    el.style.width = PILL + "px"; el.style.height = PILL + "px";
    // 1. the circle drops in with a springy bounce
    const a1 = el.animate([{ transform: pos(0, " translateY(-90px) scale(.45)"), opacity: 0 }, { transform: pos(0, " translateY(6px) scale(1.04)"), opacity: 1, offset: .7 }, { transform: pos(0), opacity: 1 }],
      { duration: 460, easing: "cubic-bezier(.2,.9,.3,1)", fill: "both" });
    await sleep(280);
    if (el._gone) return;
    // 2. it opens into the card; the words come in sharp out of a blur
    const a2 = el.animate([{ width: PILL + "px", height: PILL + "px" }, { width: el._w + "px", height: el._h + "px" }],
      { duration: 600, easing: "cubic-bezier(.3,1.3,.4,1)", fill: "both" });
    dot.animate([{ opacity: 1, transform: "scale(1)" }, { opacity: 0, transform: "scale(.5) rotate(-30deg)" }], { duration: 220, easing: "ease-in", fill: "both" });
    inn.animate([{ opacity: 0, filter: "blur(8px)", transform: "translateY(6px) scale(.97)" }, { opacity: 1, filter: "blur(0)", transform: "none" }],
      { duration: 420, delay: 170, easing: "cubic-bezier(.2,.8,.2,1)", fill: "both" });
    // 3. the sign inside the icon draws itself, then the icon answers (shakes, rings or pulses)
    el.querySelectorAll(".bub path").forEach((p, i) => p.animate([{ strokeDashoffset: 24 }, { strokeDashoffset: 0 }], { duration: 340, delay: 380 + i * 110, easing: "cubic-bezier(.6,0,.2,1)", fill: "both" }));
    const bub = el.querySelector(".bub"), pulse = el.querySelector(".pulse");
    pulse.animate([{ opacity: .7, transform: "scale(1)" }, { opacity: 0, transform: "scale(2.1)" }], { duration: 900, delay: 420, easing: "cubic-bezier(.2,.7,.3,1)", fill: "both" });
    if (el._k === "err") bub.animate([{ transform: "none" }, { transform: "translateX(-3px) rotate(-10deg)" }, { transform: "translateX(3px) rotate(9deg)" }, { transform: "translateX(-2px) rotate(-5deg)" }, { transform: "translateX(1px)" }, { transform: "none" }], { duration: 520, delay: 720, easing: "ease-in-out" });
    else if (el._k === "warn") bub.animate([{ transform: "none" }, { transform: "rotate(-16deg)" }, { transform: "rotate(13deg)" }, { transform: "rotate(-7deg)" }, { transform: "none" }], { duration: 640, delay: 700, easing: "ease-in-out" });
    else bub.animate([{ transform: "scale(1)" }, { transform: "scale(1.14)" }, { transform: "scale(1)" }], { duration: 460, delay: 680, easing: "cubic-bezier(.3,1.6,.5,1)" });
    await a2.finished.catch(() => {});
    if (el._gone) return;
    el.style.width = el._w + "px"; el.style.height = el._h + "px"; el.style.transform = pos(0);
    el.style.transition = "none"; a1.cancel(); a2.cancel(); void el.offsetWidth; el.style.transition = "";
    el._ready = true; layout(); startRing(el);
  }
  function startRing(el) {
    const pr = el.querySelector(".pr");
    el._ring = pr.animate([{ strokeDashoffset: 0 }, { strokeDashoffset: CIRC }], { duration: el._dur, easing: "linear", fill: "both" });
    el._ring.onfinish = () => drop(el);
    layout();
  }
  async function drop(el, dx) {
    if (el._gone) return; el._gone = true;
    if (el._ring) el._ring.pause();
    const i = live.indexOf(el); if (i >= 0) live.splice(i, 1);
    const inn = el.querySelector(".mnt-in");
    const cs = getComputedStyle(el), from = cs.transform, op = cs.opacity;
    el.getAnimations().forEach(a => { if (a !== el._ring) a.cancel(); });
    el.style.transition = "none";
    if (still()) { /* nothing to animate */ }
    else if (dx) {
      await el.animate([{ transform: from, opacity: op }, { transform: `translateX(calc(-50% + ${dx > 0 ? 115 : -115}vw)) rotate(${dx > 0 ? 8 : -8}deg)`, opacity: 0 }],
        { duration: 300, easing: "cubic-bezier(.4,0,.9,.5)", fill: "forwards" }).finished.catch(() => {});
    } else if (i > 0) {
      await el.animate([{ opacity: op }, { opacity: 0 }], { duration: 200, fill: "forwards" }).finished.catch(() => {});
    } else {
      // the card closes back into its circle, which then rises away
      layout();
      inn.animate([{ opacity: 1, filter: "blur(0)" }, { opacity: 0, filter: "blur(6px)" }], { duration: 160, fill: "forwards" });
      await el.animate([{ width: el.offsetWidth + "px", height: el.offsetHeight + "px" }, { width: PILL + "px", height: PILL + "px" }],
        { duration: 300, delay: 60, easing: "cubic-bezier(.5,0,.2,1)", fill: "forwards" }).finished.catch(() => {});
      el.style.width = PILL + "px"; el.style.height = PILL + "px";
      await el.animate([{ transform: from, opacity: 1 }, { transform: pos(0, " translateY(-80px) scale(.4)"), opacity: 0 }],
        { duration: 260, easing: "cubic-bezier(.6,0,.8,.4)", fill: "forwards" }).finished.catch(() => {});
    }
    el.remove(); layout();
  }
  function notice(msg, kind) {
    nstyle();
    if (!stack || !stack.isConnected) { stack = document.createElement("div"); stack.className = "mnt-stack"; stack.setAttribute("aria-live", "polite"); document.body.appendChild(stack); }
    const k = kind || kindOf(msg), K = KIND[k];
    // the same notice again: it gives one beat and its time starts over
    const same = live.find(el => el._msg === msg);
    if (same) {
      if (same._ring) same._ring.currentTime = 0;
      if (live[0] !== same) { live.splice(live.indexOf(same), 1); live.unshift(same); layout(); }
      if (!still()) same.querySelector(".bub").animate([{ transform: "scale(1)" }, { transform: "scale(1.22)" }, { transform: "scale(1)" }], { duration: 420, easing: "cubic-bezier(.3,1.6,.5,1)" });
      return;
    }
    const dur = Math.min(14000, (k === "err" ? 6500 : k === "warn" ? 5500 : 3800) + msg.length * 45);
    const el = document.createElement("div");
    el.className = "mnt mnt-" + k; el.dir = "rtl"; el.setAttribute("role", k === "err" ? "alert" : "status");
    el.innerHTML = `<span class="mnt-dot">${svgI(K.glyph, 2.8)}</span><div class="mnt-in"><span class="mnt-ic"><svg class="ring" viewBox="0 0 40 40"><circle class="tr" cx="20" cy="20" r="18"/><circle class="pr" cx="20" cy="20" r="18"/></svg><span class="pulse"></span><span class="bub">${svgI(K.glyph)}</span></span><span class="mnt-tx"><span class="mnt-k"></span><p class="mnt-msg"></p></span><button type="button" class="mnt-x" aria-label="إغلاق">${svgI('<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>', 2.4)}</button></div>`;
    const label = /^تم الحفظ/.test(msg) ? "تم الحفظ مع ملاحظة" : K.label;
    el.querySelector(".mnt-k").textContent = label;
    el.querySelector(".mnt-msg").textContent = msg.replace(/^تم الحفظ\.\s*تنبيه:\s*/, "");
    el._msg = msg; el._dur = dur; el._k = k;
    // measure its full size while hidden
    const W = Math.min(430, window.innerWidth - 20);
    el.style.width = W + "px"; el.style.visibility = "hidden"; el.style.transform = pos(0);
    stack.appendChild(el);
    el._w = W; el._h = Math.ceil(el.querySelector(".mnt-in").getBoundingClientRect().height);
    el.style.visibility = "";
    el.querySelector(".mnt-x").addEventListener("click", e => { e.stopPropagation(); drop(el); });
    // hold it while it is touched; swipe it sideways or up to close it
    let sx = 0, sy = 0, drag = false;
    const hold = v => { el._held = v; if (el._ring && live[0] === el) v ? el._ring.pause() : el._ring.play(); };
    el.addEventListener("pointerdown", e => { if (e.target.closest(".mnt-x") || !el._ready) return; drag = true; sx = e.clientX; sy = e.clientY; hold(true); el.classList.add("drag"); try { el.setPointerCapture(e.pointerId); } catch (_) {} });
    el.addEventListener("pointermove", e => { if (!drag) return; const dx = e.clientX - sx, dy = Math.min(0, e.clientY - sy);
      el.style.transform = `translateX(calc(-50% + ${dx}px)) translateY(${dy}px) rotate(${dx / 40}deg)`; el.style.opacity = String(Math.max(.2, 1 - (Math.abs(dx) + Math.abs(dy) * 1.5) / 280)); });
    const end = e => { if (!drag) return; drag = false; el.classList.remove("drag"); const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(dx) > 70) { drop(el, dx); return; }
      if (dy < -36) { drop(el); return; }
      hold(false); layout(); };
    el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
    el.addEventListener("mouseenter", () => hold(true)); el.addEventListener("mouseleave", () => { if (!drag) hold(false); });
    live.unshift(el);
    while (live.length > 3) drop(live[live.length - 1]);
    layout();
    if (K.buzz) { try { navigator.vibrate && navigator.vibrate(K.buzz); } catch (_) {} }
    enter(el);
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
