import { realmFor, type Theme } from '../data/themes';
import type { Room } from '../world/types';

// # breaks the outline into the abyss, o is low cover. Each court has two
// routes around its centre. The generator reserves door approaches and
// flood-fills after placement, so these can also frame multi-door rooms.
const courts = [
  [
    { name: 'TWIN TIDES', lanes: [
      '##...##',
      '.......',
      '.##.##.',
      '.......',
      '.oo.oo.',
      '.......',
      '##...##',
    ] },
    { name: 'TRIDENT STEPS', lanes: [
      '#.....#',
      '..o.o..',
      '#.#.#.#',
      '#.....#',
      '#..#..#',
      '...#...',
      '.......',
    ] },
  ], [
    { name: 'ICEBOUND PASS', lanes: [
      '.......',
      '.o...o.',
      '#.....#',
      '##...##',
      '#.....#',
      '..o.o..',
      '.......',
    ] },
    { name: 'SHARD GALLERY', lanes: [
      '...#..#',
      '.o.#...',
      '..o..#.',
      '#.....#',
      '.#..o..',
      '...#.o.',
      '#..#...',
    ] },
  ], [
    { name: 'THE CRUCIBLE', lanes: [
      '##...##',
      '#..o..#',
      '..#.#..',
      '.......',
      '..#.#..',
      '#..o..#',
      '##...##',
    ] },
    { name: 'BELLOWS', lanes: [
      '#......',
      '...o..#',
      '.###...',
      '.......',
      '...###.',
      '#..o...',
      '......#',
    ] },
  ], [
    { name: 'THORN COURT', lanes: [
      '##...##',
      '#.....#',
      '...o...',
      '.#...#.',
      '..#.#..',
      '.......',
      '##...##',
    ] },
    { name: 'ORACLE’S KNOT', lanes: [
      '.......',
      '.###.o.',
      '.....#.',
      '.o...#.',
      '.#.....',
      '.o.###.',
      '.......',
    ] },
  ],
];

export function courtPalette(depth: number, theme: Theme) {
  const realm = realmFor(depth);
  return realm ? realm + 1 : +(theme.key === 'servers');
}

// Compact rooms deserve their own footprints. Dropping a column of the large
// designs can close the escape route, especially across the two tide banks.
const small = [
  [
    ['#...#','.....','.o.o.','.....','#...#'],
    ['.....','#.#.#','..o..','#...#','.....'],
  ], [
    ['..o..','.....','#...#','.....','..o..'],
    ['...o.','.#...','.....','...#.','.o...'],
  ], [
    ['#...#','.....','.o.o.','.....','..#..'],
    ['.....','.##..','.....','..##.','.....'],
  ], [
    ['#...#','..o..','.....','.#.#.','.....'],
    ['.....','.o.#.','...#.','.#...','.....'],
  ],
];

export function courtLayout(r: Pick<Room, 'w'|'h'>, palette: number, variant: number, turns: number) {
  const court = courts[palette][variant & 1];
  const design = Math.min(r.w,r.h) < 7 ? small[palette][variant & 1] : court.lanes;
  const edge = design.length - 1;
  const bank = edge / 2;
  const lane = (x: number, n: number) => x < bank ? x : x >= n-bank ? edge+1+x-n : bank;
  const rows: string[] = [];
  for (let z = 0; z < r.h; z++) {
    let row = '';
    for (let x = 0; x < r.w; x++) {
      let u = lane(x, r.w), v = lane(z, r.h);
      for (let i = 0; i < (turns & 3); i++) [u,v] = [edge-v, u];
      row += design[v][u];
    }
    rows.push(row);
  }
  return { name: court.name, rows };
}
