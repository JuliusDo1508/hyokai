import type { Renderer } from '../render/renderer';
import { birdSpot, discPoint, PALETTE, SUN_DROP, type Cast, type RGB } from './myths';

const tau = Math.PI*2;
const ice: RGB = [1.16,1.55,1.68], pearl: RGB=[1.48,1.34,1.74], amber: RGB=[1.7,1.28,.47];
const deep: RGB = [.09,.25,.41];
const fraction = (k:number) => Math.max(0,Math.min(1,k));
const ease = (u:number) => u*u*(3-2*u);

// Short-lived, tapered ribbons go in the same buffered pass as the rest of
// the combat FX. Visitors draw from the host's cast age and chosen endpoint.
export function drawCast(r: Renderer, c: Cast) {
  const cam=r.camera.position, t=c.age, k=fraction(t/c.life);
  const p=c.owner;
  const line = (ax:number,ay:number,az:number,bx:number,by:number,bz:number,
    col: RGB,w:number,a:number,w2=w,a2=a,soft=0) =>
    r.lines.add(cam,ax,ay,az,bx,by,bz,w,...col,a,a2,w2,soft);
  function arc(x:number,y:number,z:number,rad:number,angle:number,sweep:number,
    color:RGB,px:number,alpha:number,tip=1,rise=0,dr=0,soft=0) {
    const n=Math.max(5,Math.ceil(Math.abs(sweep)*Math.min(10,4+rad*2)));
    let ax=x+Math.cos(angle)*rad, az=z+Math.sin(angle)*rad, ay=y, aw=px;
    for(let i=1;i<=n;i++) {
      const u=i/n, a=angle+u*sweep, h=rad+u*dr;
      const bx=x+Math.cos(a)*h,bz=z+Math.sin(a)*h,by=y+u*rise,bw=px*(1+(tip-1)*u);
      line(ax,ay,az,bx,by,bz,color,aw,alpha,bw,alpha,soft);
      ax=bx; ay=by; az=bz; aw=bw;
    }
  }
  function star(x:number,y:number,z:number,len:number,col:RGB,alpha=1,n=4,phase=0) {
    for (let i=0;i<n;i++) {
      const a=i*tau/n+phase;
      const l=i%2?len*.63:len;
      line(x,y,z,x+Math.cos(a)*l,y,z+Math.sin(a)*l,col,4,alpha,.2,0);
    }
  }

  if(c.kind==='pulse') {
    const fade=(1-k)*(1-k), radius=c.size*(1-(1-k)**3);
    const col=PALETTE[c.stage];
    arc(c.x,.17,c.z,radius,0,tau,col,11,fade,1,0,0,.88);
    for(let j=0;j<9;j++) {
      const a=tau*j/9+t*.83;
      arc(c.x,.15,c.z,radius,a,.52,col,3.5,fade,.12,.07);
      const dx=Math.cos(a)*radius,dz=Math.sin(a)*radius;
      line(c.x+dx*.84,.14,c.z+dz*.84,c.x+dx*1.07,.4+k*.39,c.z+dz*1.07,col,3.6,fade,.26,.08);
    }
  } else if (c.kind==='glaive') {
    const spin=c.stage===3;
    const angle=Math.atan2(c.tz,c.tx), dir=c.stage===2?-1:1;
    const travel=ease(fraction((k-.04)/.73));
    const a=angle+(spin?-.91:-dir*1.39)+travel*(spin?tau:dir*2.78);
    const len=-dir*(spin?4.85:2.43)*fraction(k*3.1);
    const fade=fraction((1-k)*3.8);
    const d=c.size;
    const y=.66+.22*Math.cos(k*Math.PI);
    arc(p.x,y,p.z,d*.87,a,len,PALETTE[0],36,fade*.54,.06,.32,-.58,.86);
    arc(p.x,y,p.z,d*.89,a,len,PALETTE[0],13,fade*.90,.02,.32,-.59);
    arc(p.x,y+.06,p.z,d*.93,a,len*.86,ice,3.8,fade,.07,.28,-.55);
    arc(p.x,y-.13,p.z,d*.72,a-.22*dir,len,PALETTE[0],2.5,fade*.87,.08,.17,-.62);
    if (spin) arc(p.x,.22,p.z,d*.92,a+Math.PI,len*.77,ice,6,fade*.74,.06,.24,-.52);
    star(p.x+Math.cos(a)*d*.89,y,p.z+Math.sin(a)*d*.89,.45,ice,fade);
  } else if (c.kind==='sun') {
    const u=fraction(t/SUN_DROP);
    const x=c.x+(c.tx-c.x)*u,z=c.z+(c.tz-c.z)*u;
    const y=.16+1.15*(1-u)+7.6*u*(1-u);
    const d=c.size*(u<1?1:1.24);
    // Broken gold brackets belong to the diver. Enemy attacks keep their
    // familiar solid red ring, so similar area attacks never share a cue.
    for(let j=0;j<6;j++) {
      const a=j*tau/6+t;
      arc(c.tx,.063,c.tz,d,a,.7,amber,2.7,.78,.19);
      const dx=Math.cos(a), dz=Math.sin(a);
      line(c.tx+dx*d,.06,c.tz+dz*d,c.tx+dx*d*.68,.06,c.tz+dz*d*.68,amber,3,.9,.23,.1);
    }
    if (u<1) {
      for (let j=1;j<6;j++) {
        const s=fraction(u-j*.034);
        line(x,y,z,c.x+(c.tx-c.x)*s,.16+1.15*(1-s)+7.6*s*(1-s),c.z+(c.tz-c.z)*s,PALETTE[1],22,.47,.4,0,.74);
      }
      arc(x,y,z,.22,0,tau,PALETTE[1],24,.76,1,0,0,.76);
      arc(x,y+.02,z,.14,0,tau,amber,8,.97);
      star(x,y+.08,z,.7,amber,1,10,t*4);
    } else {
      const age=t-SUN_DROP, fade=1-age/.37;
      line(c.tx,.13,c.tz,c.tx,.63+2.4*fade,c.tz,amber,36,fade,.12,0,.74);
      star(c.tx,.28,c.tz,2.9,PALETTE[1],fade,12);
    }
  } else if(c.kind==='moon') {
    const {x,z}=discPoint(c,t), a=t*12, d=c.size*.8;
    for(let j=0;j<9;j++) {
      const back=discPoint(c,t-.014*(j+1)),start=discPoint(c,t-.014*j);
      line(start.x,1,start.z,back.x,1,back.z,PALETTE[2],18-j*1.8,.74-j*.073,16-j*1.76,.67-j*.07,.8);
    }
    arc(x,1,z,d,a,4.9,deep,10,.97,.36);
    arc(x,1.03,z,d,a,4.9,PALETTE[2],8,.99,.05);
    arc(x,1.09,z,d,a,5,pearl,4.5,.98,.04);
    arc(x,1.08,z,d*.82,a+3.8,3.8,pearl,5,.95,.09);
    star(x,1.1,z,.52,pearl,.94,4,a);
  } else if(c.kind==='vortex') {
    const fade=fraction(t*4)*fraction((1-k)*7);
    for(let i=0;i<4;i++) {
      const a=i*tau/4-3*t;
      arc(c.x,.07,c.z,c.size,a,.93,PALETTE[4],2,.64*fade,.12);
      arc(c.x,.23,c.z,.14,a,3.85,PALETTE[4],13,.57*fade,.03,-.16,c.size-.34,.69);
      arc(c.x,.24,c.z,.16,a,3.8,ice,2.6,.7*fade,.04,-.07,c.size-.41);
    }
    for(let i=0;i<12;i++) {
      const a=i*2.38-3*t, d=.41+3.74*(1-(t*.61+i*.37)%1);
      star(c.x+Math.cos(a)*d,.37,c.z+Math.sin(a)*d,.17,ice,.82*fade,4,a);
    }
    arc(c.x,.37,c.z,.13,0,tau,PALETTE[4],6,fade,1,.81,.47);
  } else if(c.kind==='aegis') {
    const fade=fraction((1-k)*6), d=c.size;
    arc(p.x,.1,p.z,d,0,tau,PALETTE[3],2,.35*fade);
    for(let i=0;i<8;i++) {
      const a=i*tau/8+t*1.1, s=Math.sin(a), v=Math.cos(a);
      const y=.84+Math.sin(t*5+a*3)*.097;
      arc(p.x,y,p.z,d,a,.69,PALETTE[3],12,.57*fade,.05,0,0,.85);
      arc(p.x,y,p.z,d,a,.69,PALETTE[3],3.4,fade,.08);
      const x=p.x+v*d,z=p.z+s*d;
      for(const side of [-1,1]) {
        line(x,y-.39,z,x+s*side*.21,y,z-v*side*.21,PALETTE[3],1.1,fade,3.8,fade);
        line(x,y+.26,z,x+s*side*.21,y,z-v*side*.21,ice,1.8,fade,3.8,fade);
      }
      if (i<c.stage) star(x,y,z,.38,amber,fade,6);
    }
  } else if(c.kind==='bird') {
    const {x,z}=birdSpot(c);
    const y=2.25+.13*Math.cos(8*t), a=t*3.9;
    const dx=-Math.sin(a),dz=Math.cos(a);
    const fade=fraction((1-k)*6);
    const scale=.88*ease(fade)*ease(fraction(t*8));
    if (r.cast?.has('sunbird')) {
      const bird = r.cast.take('sunbird');
      bird.group.position.set(x,y,z);
      bird.group.rotation.set(Math.sin(t*7)*.11, Math.atan2(dx*2,dz), .29,'YXZ');
      bird.group.scale.setScalar(scale);
      for (const side of [-1,1]) {
        bird.bone['wing'+side].rotation.z=side*(.23+Math.sin(t*16)*.69);
        bird.bone['fan'+side].rotation.z=side*(Math.sin(t*16-1.1)*.52-.16);
      }
      bird.bone.train.rotation.set(Math.cos(t*8)*.27,.41+Math.sin(t*12)*.14,0);
      bird.paint.uniforms.uFlash.value=.058;
      if (bird.xray) bird.xray.visible=false;
      bird.group.updateMatrixWorld(true);
      r.shadows.add(x,z,.31,.26);
    }
    // Two hairline embers follow its turning path, leaving the body legible.
    for (const side of [-1,1]) {
      const u=.9+side*.116;
      let ax=x-dx*.55+dz*side*.12,az=z-dz*.55-dx*side*.12;
      for(let j=0;j<6;j++) {
        const ang=a-.41-.102*j;
        const {x:bx,z:bz}=birdSpot(c,ang,u);
        line(ax,y-.11-j*.022,az,bx,y-.132-j*.022,bz,side>0?amber:PALETTE[1],
          2.35-j*.32,scale*(.68-j*.108),2.03-j*.32,scale*(.572-j*.108));
        ax=bx; az=bz;
      }
    }
    if (!r.cast) star(x,y,z,.31,amber,fade,6);
  }
}
