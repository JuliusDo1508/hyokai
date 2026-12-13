import * as THREE from 'three';
import type { MythId } from '../data/myths';

type V = [number,number,number];
const gold = 0xe99b32, light = 0xffe49c, dark = 0x1a233d;
const sea = 0x028b98, foam = 0x82fff4, blue = 0x13598c;
const violet = 0x7548cd, pearl = 0xf6ebff;
const tau = Math.PI * 2;

// Model in hand space, where +Z points along the cast. A single indexed
// vertex-painted mesh per relic uses the diver's existing skin and ink passes.
class Smith {
  private pos: number[] = [];
  private color: number[] = [];
  private normal: number[] = [];
  private index: number[] = [];
  add(g: THREE.BufferGeometry, tint: number, shine=.48) {
    const k = this.pos.length/3;
    const c = new THREE.Color(tint);
    const p = g.getAttribute('position'), n = g.getAttribute('normal');
    for (let i=0;i<p.count;i++) {
      this.pos.push(p.getX(i),p.getY(i),p.getZ(i));
      this.normal.push(n.getX(i),n.getY(i),n.getZ(i));
      this.color.push(c.r,c.g,c.b,shine);
    }
    if (g.index) for (let i=0;i<g.index.count;i++) this.index.push(k+g.index.getX(i));
    else for (let i=0;i<p.count;i++) this.index.push(k+i);
    g.dispose();
  }

  bar(a: V,b: V, r: number, end: number, tint: number, glow=false) {
    const from = new THREE.Vector3(...a);
    const d = new THREE.Vector3(...b).sub(from);
    const g = new THREE.CylinderGeometry(end,r,d.length(),8);
    const mid = from.addScaledVector(d,.5);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize()));
    this.add(g.translate(mid.x,mid.y,mid.z),tint,glow?.18:.48);
  }

  stone(x:number,y:number,z:number,r:number,tint:number,glow=false) {
    this.add(new THREE.IcosahedronGeometry(r,0).translate(x,y,z),tint,glow?.17:.46);
  }

  arc(x:number,y:number,z:number,r:number,rim:number,start:number,len:number,tint:number,glow=false) {
    const g = new THREE.TorusGeometry(r,rim,5,Math.ceil(len*4),len);
    this.add(g.rotateZ(start).rotateX(Math.PI*.5).translate(x,y,z),tint,glow?.16:.52);
  }

  blade(points: [number,number][],tint:number,y:number,thickness:number,glow=false) {
    const path = new THREE.Shape(points.map(([x,z])=>new THREE.Vector2(x,-z)));
    const g = new THREE.ExtrudeGeometry(path,{depth:thickness,bevelEnabled:false});
    this.add(g.rotateX(-Math.PI*.5).translate(0,y-thickness*.5,0),tint,glow?.18:.46);
  }

  bake() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(this.pos,3));
    g.setAttribute('normal',new THREE.Float32BufferAttribute(this.normal,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(this.color,4));
    g.setIndex(this.index);
    return g;
  }
}

function model(id: MythId) {
  const m = new Smith();
  if (id==='glaive') {
    m.bar([0,0,-.31],[0,0,.84],.04,.041,blue);
    m.bar([0,.028,.18],[0,.028,.74],.019,.019,foam,true);
    for (const z of [-.27,-.09,.08,.28,.56,.64,.73])
      m.bar([0,0,z],[0,0,z+.046],.058,.06,gold);
    m.stone(0,0,-.31,.067,light);
    for (const sign of [-1,1]) {
      m.bar([0,0,.82],[sign*.2,0,.96],.075,.043,gold);
      m.blade([[sign*.17,.89],[sign*.24,.92],[sign*.29,1.28],[sign*.16,1.13]],light,0,.071);
      m.blade([[sign*.17,.91],[sign*.24,.95],[sign*.27,1.2],[sign*.18,1.11]],sea,.042,.02);
    }
    m.blade([[-.115,.94],[0,1.5],[.115,.94],[0,.8]],foam,0,.078,true);
    m.blade([[-.083,.96],[0,1.42],[.083,.96],[0,.83]],blue,.042,.02);
    m.blade([[0,.7],[-.27,.72],[-.43,.91],[-.44,1.17],[-.33,.99],[-.18,.87],[0,.86]],gold,0,.059);
    m.blade([[0,.74],[-.26,.75],[-.4,.92],[-.43,1.14],[-.34,1.01],[-.17,.83],[0,.84]],foam,.039,.019,true);
    m.stone(0,0,.825,.121,gold);
    m.stone(0,.076,.831,.078,foam,true);
  } else if (id==='sun') {
    m.bar([0,0,-.13],[0,0,.51],.066,.095,dark);
    m.bar([0,0,.08],[0,0,.16],.082,.087,light);
    m.bar([0,0,.29],[0,0,.46],.1,.153,gold);
    m.arc(0,0,.58,.233,.045,2.74,3.94,gold);
    m.arc(0,.05,.58,.214,.016,2.74,3.94,light,true);
    m.stone(0,.049,.604,.179,0xff7325,true);
    m.stone(0,.12,.63,.136,0xffe251,true);
    m.stone(.03,.196,.64,.078,0xfffee5,true);
    for (let j=0;j<7;j++) {
      const a=tau*j/7+.22, x=Math.cos(a), z=Math.sin(a);
      m.bar([x*.16,0,.61+z*.16],[x*.327,.049,.61+z*.327],.052,.001,light);
    }
  } else {
    m.bar([0,0,-.15],[0,0,.32],.042,.042,gold);
    m.arc(0,.02,.32,.28,.055,.61,5.06,pearl,true);
    m.arc(0,.065,.32,.224,.037,.55,5.18,violet);
    m.arc(0,.089,.32,.19,.019,.85,4.65,gold);
    m.blade([[.19,.52],[.37,.32],[.17,.385]],pearl,.04,.059,true);
    m.blade([[.19,.12],[.37,.32],[.17,.255]],pearl,.04,.059,true);
    m.stone(-.06,.046,.32,.11,violet);
    m.stone(-.06,.105,.32,.087,pearl,true);
    for (let j=0;j<5;j++) {
      const a=.84+j*1.15;
      m.stone(.27*Math.cos(a),.077,.32+.27*Math.sin(a),.04,light);
    }
  }
  return m.bake();
}

const shared = new Map<MythId,THREE.BufferGeometry>();
export function equipMythModels(root: THREE.Object3D) {
  const wrist = root.getObjectByName('hero_hand_R');
  if (!wrist) return;
  for (const id of ['glaive','sun','moon'] as const) {
    if (!shared.has(id)) shared.set(id,model(id));
    const mesh = new THREE.Mesh(shared.get(id)!);
    mesh.name = 'hero_'+id;
    wrist.add(mesh);
  }
}
