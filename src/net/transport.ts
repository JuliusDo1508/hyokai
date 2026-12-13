// The public default works even without WebRTC. Both players can opt into
// the old direct transport with ?direct if the relay itself is unavailable.
import { relayRoom, relayOnline, relayOrigin } from './relay';
import { getRelaySockets, joinRoom } from 'trystero';
import { localRoom } from './lan';

export const lan = !!document.querySelector('meta[name="hyokai-lan"]');

export const relayed = !lan && !new URLSearchParams(location.search).has('direct') &&
  (!!import.meta.env.VITE_COOP_RELAY || location.origin === relayOrigin || location.origin === 'https://juliusdo1508.github.io');

type Peer = { peerId: string };
interface Transport {
  readonly congested?: boolean;
  ready: Promise<unknown>;
  leave(): Promise<unknown>;
  onPeerJoin(handler: (peer: Peer) => void): void;
  onPeerLeave(handler: (peer: Peer) => void): void;
  makeAction<T>(name: string): {
    onMessage(handler: (value: T, peer: Peer) => void): void;
    send(value: T, options?: { target: string | string[] }): Promise<unknown>;
  };
}

export function connect(room: string, disconnected: (reason:string) => void, host = false, region = ''): Transport {
  if (lan) return localRoom(room, () => disconnected('Local server disconnected.'));
  if (relayed) return relayRoom(room, disconnected, host, region);
  if (!crypto.subtle || !window.RTCPeerConnection) throw Error('WebRTC requires a secure context');
  return joinRoom(
    {
      appId: 'hyokai-dive-v4',
      identity: 'none',
      relayConfig: {
        urls: ['wss://nostr.overmind.lol', 'wss://relay.mostro.network',
          'wss://relay.primal.net', 'wss://relay.nostr.net'],
      },
    },
    room,
  );
}

export const signallingOnline = () => relayed ? relayOnline() : lan || Object.values(getRelaySockets()).some((s) => s.readyState === WebSocket.OPEN);
