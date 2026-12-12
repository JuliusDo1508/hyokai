// Relay only to browsers using this local Vite server. LAN HTTP lacks Web Crypto.
import { WebSocketServer, WebSocket } from 'ws';
import { randomUUID } from 'node:crypto';

export function lanRooms() {
  return {
    name: 'hyokai-lan',
    apply: 'serve',
    transformIndexHtml: () => [{ tag: 'meta', attrs: { name: 'hyokai-lan', content: '1' } }],
    configureServer(server) {
      const sockets = new WebSocketServer({ noServer: true, maxPayload: 128 * 1024 });
      const rooms = new Map();
      server.httpServer.on('upgrade', (req, socket, head) => {
        if (!req.url?.startsWith('/crew/')) return;
        const match = /^\/crew\/(open|game-[A-HJ-NP-Z2-9]{5})$/.exec(req.url);
        if (!match || req.headers.origin !== 'http://' + req.headers.host || sockets.clients.size >= 64) return socket.destroy();
        sockets.handleUpgrade(req, socket, head, (ws) => {
          const key = match[1];
          const group = rooms.get(key) ?? new Map();
          rooms.set(key, group);
          const id = randomUUID();
          const send = (peer, packet) => {
            if (peer.readyState === WebSocket.OPEN) peer.send(JSON.stringify(packet));
          };
          for (const [peerId, peer] of group) {
            send(peer, { type: 'join', peerId: id });
            send(ws, { type: 'join', peerId });
          }
          group.set(id, ws);
          ws.on('message', (data) => {
            let packet;
            try {
              packet = JSON.parse(data.toString());
            } catch {
              return;
            }
            if (!packet || !(key === 'open' ? packet.type === 'list' : ['crew', 'frame'].includes(packet.type))) return;
            for (const [peerId, peer] of group) {
              if (id === peerId || (key !== 'open' && !(Array.isArray(packet.target) && packet.target.includes(peerId))))
                continue;
              send(peer, { type: packet.type, peerId: id, value: packet.value });
            }
          });
          ws.on('error', () => ws.terminate());
          ws.on('close', () => {
            group.delete(id);
            for (const peer of group.values()) send(peer, { type: 'leave', peerId: id });
            if (!group.size) rooms.delete(key);
          });
        });
      });
      server.httpServer.on('close', () => sockets.close());
    },
  };
}
