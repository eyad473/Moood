export class FundLive {
  constructor(state) {
    this.state = state;
  }

  async fetch(request) {
    const path = new URL(request.url).pathname;
    if (path === "/key") {
      const secret = await this.state.storage.transaction(async (storage) => {
        const saved = await storage.get("staff-key");
        if (saved) return saved;
        const generated = crypto.randomUUID() + crypto.randomUUID();
        await storage.put("staff-key", generated);
        return generated;
      });
      return new Response(secret);
    }
    if (path === "/watch") {
      const [client, server] = Object.values(new WebSocketPair());
      this.state.acceptWebSocket(server);
      return new Response(null, {
        status: 101, webSocket: client, headers: { "Sec-WebSocket-Protocol": "fund-live" },
      });
    }
    if (path === "/changed" && request.method === "POST") {
      for (const socket of this.state.getWebSockets()) {
        try { socket.send("changed"); } catch {}
      }
      return new Response(null, { status: 204 });
    }
    return new Response(null, { status: 404 });
  }

  webSocketClose(socket) {
    if (socket.readyState !== WebSocket.CLOSED) socket.close(1000);
  }
}
