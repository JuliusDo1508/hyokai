// The only signalling-specific import. Trystero's default strategy is Nostr.
import { getRelaySockets, joinRoom } from 'trystero';
import { localRoom } from './lan';

export const lan = !!document.querySelector('meta[name="hyokai-lan"]');

type Peer = { peerId: string };
interface Transport {
  ready: Promise<unknown>;
  leave(): Promise<unknown>;
  onPeerJoin(handler: (peer: Peer) => void): void;
  onPeerLeave(handler: (peer: Peer) => void): void;
  makeAction<T>(name: string): {
    onMessage(handler: (value: T, peer: Peer) => void): void;
    send(value: T, options?: { target: string | string[] }): Promise<unknown>;
  };
}

export function connect(room: string, disconnected: () => void): Transport {
  if (lan) return localRoom(room, disconnected);
  if (!crypto.subtle || !window.RTCPeerConnection) throw Error('WebRTC requires a secure context');
  return joinRoom(
    {
      appId: 'hyokai-dive-v2',
      identity: 'none',
      relayConfig: {
        urls: ['wss://nostr.overmind.lol', 'wss://relay.mostro.network',
          'wss://relay.primal.net', 'wss://relay.nostr.net'],
      },
    },
    room,
  );
}

export const signallingOnline = () => lan || Object.values(getRelaySockets()).some((s) => s.readyState === WebSocket.OPEN);
