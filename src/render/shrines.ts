import * as THREE from 'three';
import { C, CELL, type FloorPlan, type Room } from '../world/types';
import { RIM_H } from './ruins';

// The camera in HYŌKAI always looks north. Carved figures sit on the solid
// side of a terrace, leaning back over the water. Reserve the full footprint
// up to the crown, so even a wide shrine never covers a route or a fight.
export interface Shrine { x: number; z: number; size: number }

export function shrineSites(plan: FloorPlan): Shrine[] {
  const { w, h, cell, region } = plan;
  const placed: Shrine[] = [];
  const near = (a: Shrine, b: Shrine) => Math.hypot(a.x - b.x, a.z - b.z) < (a.size + b.size) * 1.3;
  const solid = (x: number, z: number) => x >= 0 && z >= 0 && x < w && z < h && cell[z*w+x] === C.Solid;
  const locate = (room: Room) => {
    const start = room.kind === 'start';
    const boss = room.kind === 'boss';
    if (!start && !boss && !room.trial && room.kind !== 'exit' && room.kind !== 'loot') return;
    const target = start ? plan.start : {x:room.cx,z:room.cz};
    const candidates: (Shrine & { score: number })[] = [];
    const size = boss ? 5.8 : start ? 4.6 : 4.2;
    for (const q of room.cells) {
      if (cell[q] !== C.Open || region[q] !== room.id) continue;
      const x = q % w, z = Math.floor(q / w);
      for (const dir of [-1,0,1]) {
        const xc = (x+.5)*CELL + dir*(HALF_CELL + size*.52);
        const zc = (z+.5)*CELL + (dir === 0 ? -HALF_CELL-.52 : 1.2);
        const site = { x:xc, z:zc, size };
        if (placed.some(s => near(s,site))) continue;
        // North-facing banks may be interrupted by a pillar, door or another chamber.
        const loX = Math.floor((xc-size*.5)/CELL), hiX = Math.floor((xc+size*.5)/CELL);
        const loZ = Math.floor((zc-size-.28)/CELL), hiZ = Math.floor((zc+.1)/CELL);
        let ok = true;
        for (let i=loX;i<=hiX;i++) for (let j=loZ;j<=hiZ;j++) if (!solid(i,j)) ok = false;
        if (!ok) continue;
        const dx = Math.abs(xc-target.x), dz = zc-target.z;
        let score = dx * .48 + Math.abs(dz - 1);
        if (dir === 0) score = Math.abs(dz+3)*1.4 + dx*.55;
        if (start && dx > 9) score += 3;
        if (!start && !dir) score -= 2.4;
        if (plan.doors.some(d => Math.hypot((d.cx+.5)*CELL-xc,(d.cz+.5)*CELL-zc) < size*.5+2.6)) score += 16;
        candidates.push({ ...site, score });
      }
    }
    candidates.sort((a,b)=>a.score-b.score);
    const pick = candidates[0];
    if (pick && pick.score < 16) placed.push(pick);
  };
  const start = plan.rooms.find(r=>r.kind==='start');
  if (start) locate(start);
  for (const room of plan.rooms) if (room !== start) locate(room);
  return placed;
}

const HALF_CELL = CELL * .5;

export function shrineMaterial(time: THREE.IUniform) {
  return new THREE.ShaderMaterial({
    uniforms:{ uGuardians:{ value:null }, uTime:time, uStyle:{value:0} },
    side:THREE.DoubleSide,
    vertexShader:`
      varying vec2 vUv;
      varying vec3 vP;
      void main() {
        vUv = uv;
        vP = position;
        gl_Position = projectionMatrix * viewMatrix * vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 vUv;
      varying vec3 vP;
      uniform float uTime;
      uniform float uStyle;
      uniform sampler2D uGuardians;
      void main() {
        vec2 q = vec2(mod(uStyle,2.),floor(uStyle*.5));
        vec4 sampleArt = texture(uGuardians, (q+clamp(vUv,.008,.992))*.5);
        if (sampleArt.a < .48) discard;
        float ray = .56 + .44*sin(uTime*1.35 + vP.x*1.75 + sin(vP.z*4.));
        float tilt = .4 + .6*smoothstep(.0,.32,1.-vUv.y);
        vec3 rim = uStyle < .5 ? vec3(.09,.76,.84) : uStyle < 1.5 ? vec3(.17,.57,.95) :
          uStyle < 2.5 ? vec3(1.,.31,.055) : vec3(.73,.35,.84);
        vec3 c = sampleArt.rgb * (.68 + .28*tilt);
        float metal = smoothstep(.53,.92,sampleArt.r);
        c *= mix(vec3(.8,.92,1.),vec3(1.),metal);
        c += rim*(.028+.12*metal)*ray;
        c += rim*pow(vUv.y,5.)*.24;
        gl_FragColor = vec4(c*tilt,1.);
      }`
  });
}

export function buildShrines(sites: Shrine[], material: THREE.ShaderMaterial) {
  const pos: number[] = [], uv: number[] = [], index: number[] = [];
  for (const s of sites) {
    const n = pos.length/3;
    const x0 = s.x-s.size*.5, x1 = s.x+s.size*.5;
    const y = RIM_H+.055, top = y+s.size*.72, back = s.z - s.size*.69;
    pos.push(x0,y,s.z, x1,y,s.z, x1,top,back, x0,top,back);
    uv.push(0,1, 1,1, 1,0, 0,0);
    index.push(n,n+1,n+2,n,n+2,n+3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(index);
  return new THREE.Mesh(geo,material);
}
