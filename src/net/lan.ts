// Same three actions as online play, routed by the local Vite host.
type Peer = { peerId: string };
type Packet = { type: string; value: unknown; peerId: string };

export function localRoom(name: string, disconnected: () => void) {
  const socket = new WebSocket('ws://' + location.host + '/crew/' + name);
  let closed = false;
  const ready = new Promise<void>((resolve, reject) => {
    socket.onopen = () => resolve();
    socket.onerror = () => reject(Error('LAN connection failed'));
  });
  socket.onclose = () => {
    if (!closed) disconnected();
  };
  const handlers = new Map<string, (p: Packet) => void>();
  socket.onmessage = ({ data }) => {
    const packet: Packet = JSON.parse(data);
    if (!closed) handlers.get(packet.type)?.(packet);
  };
  return {
    ready,
    onPeerJoin: (fn: (peer: Peer) => void) => handlers.set('join', fn),
    onPeerLeave: (fn: (peer: Peer) => void) => handlers.set('leave', fn),
    async leave() {
      closed = true;
      socket.close();
    },
    makeAction<T>(type: string) {
      return {
        onMessage(fn: (value: T, peer: Peer) => void) {
          handlers.set(type, (packet) => {
            let value = packet.value;
            if (type === 'frame') {
              if (typeof value !== 'string') return;
              try {
                value = Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
              } catch {
                return;
              }
            }
            fn(value as T, packet);
          });
        },
        async send(data: T, opts?: { target: string | string[] }) {
          await ready;
          if (closed || socket.readyState !== WebSocket.OPEN) return;
          const value = data instanceof Uint8Array ? btoa(String.fromCharCode(...data)) : data;
          const target = typeof opts?.target === 'string' ? [opts.target] : opts?.target;
          socket.send(JSON.stringify({ type, target, value }));
        },
      };
    },
  };
}
