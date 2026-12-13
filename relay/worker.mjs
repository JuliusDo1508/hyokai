// Live connections only. No accounts, stored messages or saved game data.
// Keep v5 alive for open tabs. New crews use one Durable Object per code.
// Only public listing changes cross into the shared directory.
const pathPattern = /^\/v[56]\/(open|([A-HJ-NP-Z2-9]{5})\/(host|guest))$/;
const regions = new Set(['wnam','enam','apac-se','apac-ne','apac','weur','eeur','oc']);
const directory = 'hyokai-v6-open';
const active = ws => ws.readyState === WebSocket.OPEN;
const send = (ws, packet) => {
  if (active(ws)) ws.send(JSON.stringify(packet));
};
const info = ws => ws.deserializeAttachment();
const other = (type, id) => ({ type, peerId: String(id) });

export default {
  fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path === '/health') return Response.json({ service: 'hyokai-crew', version: 6 });
    const match = pathPattern.exec(path);
    if (!match) return new Response(null, {status:404});
    const origin = request.headers.get('Origin');
    if (origin !== env.ORIGIN && origin !== new URL(request.url).origin) return new Response(null, {status:403});
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return new Response(null, {status:426});
    const [, , code, role] = match;
    const regional = path.startsWith('/v6/');
    const key = regional ? (code ? 'hyokai-v6-' + code : directory) : 'hyokai-v5';
    const id = env.CREW.idFromName(key);
    // Only the host chooses a hint, and the code isn't shown until it's ready.
    const hint = new URL(request.url).searchParams.get('region');
    const stub = regional && role === 'host' && regions.has(hint)
      ? env.CREW.get(id, {locationHint:hint}) : env.CREW.get(id);
    return stub.fetch(request);
  },
};

export class Harbor {
  constructor(state, env) {
    this.env = env;
    this.entries = new Map();
    this.outgoing = Promise.resolve();
    this.state = state;
    this.rates = new WeakMap();
  }

  sockets(tag) {
    return this.state.getWebSockets(tag).filter(active);
  }

  // Private DO-to-DO calls only. The public worker rejects this path.
  publish(packet) {
    // Serialize updates per room so that a late advertisement can't undo a close.
    this.outgoing = this.outgoing.then(async () => {
      const lobby = this.env.CREW.get(this.env.CREW.idFromName(directory));
      await lobby.fetch('https://directory/internal', { method:'POST', body:JSON.stringify(packet) });
    }).catch(() => {}); // The next advertisement refreshes the listing.
    this.state.waitUntil(this.outgoing);
  }

  prune() {
    const now = Date.now();
    for (const [key, entry] of this.entries) if (entry.until <= now) this.entries.delete(key);
  }

  async listing(request) {
    const packet = await request.json();
    this.prune();
    if (packet.type === 'leave') this.entries.delete(packet.peerId);
    else this.entries.set(packet.peerId, { packet, until:Date.now()+25000 });
    for (const ws of this.sockets('open')) send(ws, packet);
    return new Response(null, { status:204 });
  }

  fetch(request) {
    const path = new URL(request.url).pathname;
    if (path === '/internal' && request.method === 'POST') return this.listing(request);
    const regional = path.startsWith('/v6/');
    const [, , code, role] = pathPattern.exec(path);
    const [client, server] = Object.values(new WebSocketPair());
    const response = new Response(null, { status:101, webSocket:client });
    const reject = (reason) => {
      server.accept();
      server.close(4001,reason);
      return response;
    };
    if (this.sockets().length >= 256) return reject('busy');
    const room = code || 'open';
    const host = role === 'host';
    const group = this.sockets(room);
    const owner = group.find(ws => info(ws).id === 0);
    if (host && owner) return reject('collision');
    if (code && !host && !owner) return reject('missing');
    // Zero belongs to the host. Allow a few extra sockets for full-room
    // rejections and retries. A byte of recipient bits covers the group.
    const id = !code ? -1 : host ? 0 : [1,2,3,4,5,6,7].find(i => !group.some(ws => info(ws).id === i));
    if (id === undefined) return reject('busy');
    this.state.acceptWebSocket(server,host ? [room,'hosts'] : [room]);
    server.serializeAttachment({room,id,regional});
    send(server,{type:'ready'});
    if (!code && regional) {
      this.prune();
      for (const {packet} of this.entries.values()) send(server, packet);
    } else if (!code) {
      for (const ws of this.sockets('hosts')) {
        const {listing} = info(ws);
        if (listing) send(server,{...other('list',listing.code),value:listing});
      }
    } else if (!host) {
      send(owner,other('join',id));
      send(server,other('join',0));
    }
    return response;
  }

  webSocketMessage(ws, data) {
    const {room,id,regional} = info(ws);
    const now = Date.now();
    let rate = this.rates.get(ws);
    if (!rate || now-rate.start >= 1000) {
      rate = { start:now, n:0, bytes:0, ads:0 };
      this.rates.set(ws,rate);
    }
    const binary = typeof data !== 'string';
    const size = binary ? data.byteLength : data.length;
    rate.bytes += size;
    if (++rate.n > 100 || rate.bytes > 512 * 1024 ||
        size > (binary ? (id === 0 ? 128 * 1024 : 13) : 4096)) {
      ws.close(4002,'limit');
      return;
    }
    if (room === 'open') return;
    if (binary) {
      if (size < 2 || (id !== 0 && size !== 13)) return;
      // Replace target bits with the authenticated sender's connection ID.
      const bytes = new Uint8Array(data);
      const mask = bytes[0];
      bytes[0] = id;
      for (const peer of this.sockets(room)) {
        if (peer === ws) continue;
        const target = info(peer).id;
        if ((id === 0 || target === 0) && (mask & (1 << target))) peer.send(data);
      }
      return;
    }
    let packet;
    try { packet = JSON.parse(data); } catch { return; }
    const value = packet?.value;
    if (!value || typeof value !== 'object') return;
    if (packet.type === 'list' && id === 0) {
      const {name,count,max,started} = value;
      if (typeof name !== 'string' || !/^[A-Za-z0-9 _-]{1,16}$/.test(name) ||
          (max !== 2 && max !== 3) || !Number.isInteger(count) || count < 1 ||
          count > max || typeof started !== 'boolean') return;
      const listing = {code:room,name,count,max,started};
      if (regional && ++rate.ads > 6) return;
      ws.serializeAttachment({room,id,regional,listing});
      const ad = {...other('list',room),value:listing};
      if (regional) this.publish(ad);
      else for (const peer of this.sockets('open')) send(peer,ad);
      return;
    }
    if (packet.type !== 'crew' || !Array.isArray(packet.target)) return;
    for (const peer of this.sockets(room)) {
      const target = info(peer).id;
      if (peer !== ws && (id === 0 || target === 0) && packet.target.includes(String(target)))
        send(peer,{...other('crew',id),value});
    }
  }

  webSocketClose(ws) {
    // Acknowledge the close handshake on older Workers compatibility dates.
    if (ws.readyState === WebSocket.CLOSING) ws.close(1000,'');
    const {room,id,listing,regional} = info(ws);
    if (room === 'open') return;
    if (this.sockets(room).some(peer => peer !== ws && info(peer).id === id)) return;
    if (listing && regional) this.publish(other('leave',room));
    else if (listing) for (const peer of this.sockets('open')) send(peer,other('leave',room));
    for (const peer of this.sockets(room)) {
      if (peer === ws) continue;
      if (id === 0) {
        send(peer,other('leave',0));
        peer.close(4000,'ended');
      } else if (info(peer).id === 0) send(peer,other('leave',id));
    }
  }

  webSocketError(ws) {
    ws.close(1011,'network');
  }
}
