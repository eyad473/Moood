#!/data/data/com.termux/files/usr/bin/bash
# تشغيل البوت على هاتف أندرويد عبر تطبيق Termux
cd "$(dirname "$0")"
command -v node >/dev/null || pkg install -y nodejs-lts
[ -d node_modules ] || npm install --no-audit --no-fund
termux-wake-lock 2>/dev/null
while true; do node bot.mjs; echo "توقف البوت، إعادة التشغيل بعد 10 ثوانٍ..."; sleep 10; done
