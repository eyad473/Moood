// الرد الآلي على المكالمات: يشغّل تسجيلاً صوتياً ثم يُنهي المكالمة.
// يعمل كـ Webhook لمزوّد الاتصالات (Twilio أو أي مزوّد يدعم TwiML مثل Telnyx/SignalWire).
//
// الإعداد:
// 1) ضع ملف الصوت في: public/assets/voice/greeting.mp3
//    (أو حدّد رابطاً آخر عبر المتغيّر VOICE_AUDIO_URL في wrangler.toml)
// 2) في لوحة Twilio > Phone Numbers > الرقم > Voice Configuration:
//    "A call comes in" → Webhook → https://<نطاقك>/voice/incoming  (HTTP POST)

const DEFAULT_AUDIO_PATH = "/assets/voice/greeting.mp3";

function xmlEscape(value) {
  return String(value).replace(/[<>&'"]/g, (c) => ({
    "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;"
  })[c]);
}

export function voiceIncoming(request, env) {
  const url = new URL(request.url);
  const audioUrl = env.VOICE_AUDIO_URL
    ? new URL(env.VOICE_AUDIO_URL, url.origin).toString()
    : new URL(DEFAULT_AUDIO_PATH, url.origin).toString();

  // <Play> يشغّل التسجيل مرة واحدة، و<Hangup/> يفصل المكالمة فور انتهائه.
  const twiml =
    '<?xml version="1.0" encoding="UTF-8"?>' +
    "<Response>" +
    `<Play loop="1">${xmlEscape(audioUrl)}</Play>` +
    "<Hangup/>" +
    "</Response>";

  return new Response(twiml, {
    status: 200,
    headers: {
      "content-type": "text/xml; charset=utf-8",
      "cache-control": "no-store"
    }
  });
}
