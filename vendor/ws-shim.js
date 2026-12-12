// بديل خفيف لمكتبة ws داخل Cloudflare Workers: اتصال WebSocket صادر عبر fetch مع ترويسة Origin.
import { EventEmitter } from 'node:events';
export default class WebSocket extends EventEmitter {
  static CONNECTING = 0; static OPEN = 1; static CLOSING = 2; static CLOSED = 3;
  constructor(url, opts = {}) { super(); this.readyState = 0; this._open(url, opts); }
  async _open(url, opts) {
    try {
      const headers = { Upgrade: 'websocket', ...(opts.headers || {}) };
      if (opts.origin) headers.Origin = opts.origin;
      const res = await fetch(String(url).replace(/^ws/, 'http'), { headers });
      const ws = res.webSocket;
      if (!ws) throw new Error('WebSocket upgrade failed: ' + res.status);
      ws.accept(); this.ws = ws; this.readyState = 1;
      // الرسائل الثنائية قد تصل Blob أو ArrayBuffer؛ نحافظ على ترتيبها
      let chain = Promise.resolve();
      ws.addEventListener('message', e => {
        const d = e.data;
        chain = chain.then(async () => {
          let buf;
          if (typeof d === 'string') buf = Buffer.from(d);
          else if (d instanceof ArrayBuffer) buf = Buffer.from(d);
          else if (ArrayBuffer.isView(d)) buf = Buffer.from(d.buffer, d.byteOffset, d.byteLength);
          else if (d && typeof d.arrayBuffer === 'function') buf = Buffer.from(await d.arrayBuffer());
          else return;
          this.emit('message', buf);
        }).catch(err => this.emit('error', err));
      });
      ws.addEventListener('close', e => { if (this.readyState === 3) return; this.readyState = 3; this.emit('close', e.code, Buffer.from(e.reason || '')); });
      ws.addEventListener('error', e => this.emit('error', new Error(e?.message || 'WebSocket error')));
      this.emit('open');
    } catch (e) {
      this.readyState = 3; this.emit('error', e); this.emit('close', 1006, Buffer.from(''));
    }
  }
  send(d, cb) { try { this.ws.send(d); cb && cb(); } catch (e) { cb && cb(e); } }
  close() {
    if (this.readyState >= 2) return;
    this.readyState = 3;
    try { this.ws?.close(1000); } catch {}
    queueMicrotask(() => this.emit('close', 1000, Buffer.from('')));
  }
  terminate() { this.close(); }
  setMaxListeners() { return this; }
}
export const WebSocketServer = class {};
