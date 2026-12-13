// The hosted game uses one secure WebSocket to the lobby or the crew.
// Only the host has a route to all players. No ICE or local network access.
const endpoint = import.meta.env.VITE_COOP_RELAY || 'wss://hyokai-crew.hyokai.workers.dev/v6/';
type Peer = { peerId:string };
type Envelope = { type:string; peerId:string; value?:unknown };
export const relayOrigin = new URL(endpoint.replace(/^ws/, 'http')).origin;
let active = 0;
export const relayOnline = () => active > 0;

export function relayRoom(name:string, disconnected:(reason:string)=>void, host:boolean, region = '') {
  const path = name === 'open' ? 'open' : name.slice(5) + (host ? '/host' : '/guest');
  const url = new URL(endpoint + path);
  if (host && region) url.searchParams.set('region',region);
  const socket = new WebSocket(url);
  socket.binaryType = 'arraybuffer';
  const handlers = new Map<string, (e:Envelope)=>void>();
  let closed = false, connected = false;
  let accept:()=>void, reject:(e:Error)=>void;
  const ready = new Promise<void>((resolve, fail) => { accept = resolve; reject = fail; });
  const timer = window.setTimeout(() => finish('Relay did not respond. Check your connection and retry.'), 12000);
  function finish(reason?:string) {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    if (connected) active--;
    else reject(new Error(reason || 'Closed'));
    socket.close();
    if (connected && reason) disconnected(reason);
  }

  socket.onclose = e => {
    const errors:Record<string,string> = {
      missing: 'No host for that code. Refresh both devices, then ask the host for a new code.',
      collision: 'That code is already in use. Retry for a new one.',
      busy: 'Room service busy. Retry in a moment.',
      ended: 'Host left',
      limit: 'Room traffic limit reached. Please rejoin.',
    };
    finish(errors[e.reason] || 'Lost the co-op relay. Check your connection and retry.');
  };
  socket.onmessage = ({data}) => {
    if (closed) return;
    if (data instanceof ArrayBuffer) {
      if (data.byteLength < 2) return;
      const bytes = new Uint8Array(data);
      handlers.get('frame')?.({type:'frame', peerId:String(bytes[0]), value:bytes.subarray(1)});
      return;
    }
    const packet:Envelope = JSON.parse(data);
    if (!connected && packet.type === 'ready') {
      connected = true;
      active++;
      clearTimeout(timer);
      accept();
    } else if (connected) handlers.get(packet.type)?.(packet);
  };

  return {
    ready,
    // About 200 ms at the snapshot budget or six guest packets.
    get congested() { return socket.bufferedAmount > (host ? 10000 : 6 * 13); },
    onPeerJoin: (fn:(peer:Peer)=>void) => handlers.set('join',fn),
    onPeerLeave: (fn:(peer:Peer)=>void) => handlers.set('leave',fn),
    async leave() { finish(); },
    makeAction<T>(type:string) {
      return {
        onMessage(fn:(value:T,peer:Peer)=>void) {
          handlers.set(type, packet => fn(packet.value as T,packet));
        },
        async send(value:T, opts?:{target:string|string[]}) {
          if (!connected) await ready;
          if (closed || socket.readyState !== WebSocket.OPEN) return;
          const target = typeof opts?.target === 'string' ? [opts.target] : opts?.target;
          if (value instanceof Uint8Array) {
            if (!target?.length) return;
            // The first byte is a recipient mask on send and the source ID on receive.
            const bytes = new Uint8Array(value.length + 1);
            for (const id of target) bytes[0] |= 1 << Number(id);
            bytes.set(value,1);
            socket.send(bytes);
          } else socket.send(JSON.stringify({type,target,value}));
        },
      };
    },
  };
}
