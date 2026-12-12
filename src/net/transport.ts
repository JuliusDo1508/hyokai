// The only signalling-specific import. Trystero's default strategy is Nostr.
import { getRelaySockets, joinRoom } from 'trystero';

export function connect(room: string) {
  return joinRoom(
    {
      appId: 'hyokai-dive-v1',
      identity: 'none',
      relayConfig: {
        urls: ['wss://relay.ditto.pub', 'wss://nostr.overmind.lol', 'wss://relay.mostro.network'],
        redundancy: 3,
      },
      rtcConfig: { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] },
    },
    room,
  );
}

export const signallingOnline = () => Object.values(getRelaySockets()).some((s) => s.readyState === WebSocket.OPEN);
