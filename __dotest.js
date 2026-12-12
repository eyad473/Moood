import mood, { WaLive as Base, FundLive } from './index.js';
export { FundLive };
export class WaLive extends Base {
  async fetch(req) {
    if (new URL(req.url).pathname !== '/selftest') return super.fetch(req);
    Object.defineProperty(Buffer.prototype,'__moodUtf8Fix',{value:true});await this.authState();
    const B = await import('baileys');
    const out = { selftest: B.__selfTest };
    for (const n of [30, 60, 240]) { const text = 'السلام عليكم ورحمة الله، نفيدكم بأنه '.repeat(10).slice(0, n); try { out[n] = B.encodeWAMessage({ conversation: text }).length; } catch (e) { out[n] = String(e); } }
    return Response.json(out);
  }
}
export default { async fetch(req, env, ctx) {
  if (new URL(req.url).pathname === '/selftest') return env.WA_LIVE.get(env.WA_LIVE.idFromName('t')).fetch('https://x/selftest');
  return mood.fetch(req, env, ctx);
} };
