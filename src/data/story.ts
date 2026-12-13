// Each guardian holds one distress beacon. Reconstruct the tally from the
// same gate state that the host sends, even after a retry or missed event.
export const PATROL = ['Aki', 'Ren', 'Sora'];
export const rescued = (floor: number, liftOnline: boolean) =>
  Math.min(PATROL.length, Math.floor((floor - (liftOnline ? 0 : 1)) / 3));

export const MISSION = 'Rifts open at random off Hokkaido. Japan’s military sends Sgt. Kai Mizuno to find a missing patrol. The rift seals behind him in a flooded Greek temple.';

// The entry belongs to the floor just reached. The lift shows it before
// the next descent and the pause screen makes it available during play.
export const LOG = [
  '',
  '04:17. I jumped through the rift after three missing soldiers. The sea closed over my head. Then I landed on marble.',
  'Aki scratched an arrow into the ice. She always marks the way back. This one points down.',
  'Aki’s beacon is moving. Every time Poseidon lifts his trident, the signal climbs.',
  'Aki made it back. She says Ren stayed behind to hold a door for her. I can still smell the smoke on her jacket.',
  'Ren stamped his tag into the hot brass. I found the print beside a footprint twice my height.',
  'Two tugs means “pull me out.” Ren’s alive. I have to get past Talos to reach him.',
  'Ren’s back with his sister. Sora stayed below with the last flare. She thinks she can open the rift from this side.',
  'A red flare above the trees. Three voices on Sora’s channel. Only one knows the call sign we used as kids.',
  'Sora has the other end of my line. The Kraken Queen is wrapped around the gate. One last push and we all go home.',
];

export const DISPATCHES = [
  '', 'search_orders', 'lost_ice', 'lost_tides', 'temple_4', 'lost_kilns',
  'lost_forge', 'lost_grove', 'lost_orchard', 'lost_heart',
];
