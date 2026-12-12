"""MIO detail pass. Geometry stays inside the original articulated parts."""
import argparse, math, sys
from pathlib import Path
from mathutils import Vector
REPO=Path(__file__).resolve().parents[2]; sys.path.insert(0,str(REPO))
from tools.blender import kit
from tools.blender.kit import Part, hex_rgb as H
K="hero"; NAVY,NAVY2=H("212a3d"),H("2f3b57"); ORANGE=H("ff7a1a"); TEAL=H("4df2e6")
SKIN,EYE,MOUTH=H("f3c6ab"),H("302027"),H("b66c61"); WHITE,BLACK=H("fffaf1"),H("141012")
BOOT,METAL,METAL_D=H("1b1e26"),H("727985"),H("353a46"); HAIR=H("261b1c"); X90=(90,0,0)
def loft(p,ss,c,code="matte",n=12):
 q=[(math.cos(i*math.tau/n),math.sin(i*math.tau/n)) for i in range(n)]; rr=[]; vv=[]
 for x,y,z,w,d in ss:
  r=[p.bm.verts.new((x+a*w,y,z+b*d)) for a,b in q]; rr.append(r); vv+=r
 p.bm.faces.new(list(reversed(rr[0])))
 for a,b in zip(rr,rr[1:]):
  for i in range(n): j=(i+1)%n; p.bm.faces.new((a[i],a[j],b[j],b[i]))
 p.bm.faces.new(rr[-1]); p._finish(vv,(0,0,0),c,code,(0,0,0),True); return p
def beam(p,a,b,w,d,c,code="matte"):
 v=Vector(b)-Vector(a); p.box((w,v.length,d),(Vector(a)+Vector(b))/2,c,code,rot=tuple(math.degrees(t) for t in v.to_track_quat("Y","Z").to_euler()))
def pipe(p,pts,r,c,code="matte"):
 for a,b in zip(pts,pts[1:]):
  v=Vector(b)-Vector(a); p.cyl(r,v.length+r*.4,(Vector(a)+Vector(b))/2,c,code,rot=tuple(math.degrees(t) for t in v.to_track_quat("Y","Z").to_euler()),segs=8)
def buckle(p,x,y,z,w=.036,h=.039):
 p.box((w,h,.012),(x,y,z),METAL,"metal"); p.box((w-.009,h-.01,.014),(x,y,z+.004),BOOT)
def body(root):
 a=Part(K,"hips",root,(0,.93,0)); loft(a,[(0,-.11,0,.15,.10),(0,-.02,0,.15,.105),(0,.055,0,.13,.09)],NAVY)
 a.box((.29,.04,.21),(0,.03,0),BOOT); buckle(a,0,.03,.11,.05,.044)
 for s in (-1,1):
  a.box((.06,.08,.045),(s*.13,-.015,.1),METAL_D); pipe(a,[(s*.08,0,.11),(s*.10,-.07,.11),(s*.12,-.11,.1)],.005,TEAL,"glow")
 a=a.done(); c=Part(K,"chest",a,(0,.09,0))
 loft(c,[(0,-.04,0,.12,.09),(0,.08,0,.12,.09),(0,.25,0,.165,.105),(0,.34,0,.155,.10),(0,.38,0,.10,.08)],NAVY)
 for s in (-1,1):
  pipe(c,[(s*.05,-.02,.095),(s*.05,.08,.10),(s*.085,.19,.115),(s*.09,.29,.11)],.006,TEAL,"glow")
  beam(c,(s*.10,-.02,.11),(s*.125,.31,.12),.032,.02,BOOT); beam(c,(s*.125,.31,.12),(s*.12,.37,-.02),.034,.02,BOOT); buckle(c,s*.12,.26,.14)
  c.cyl(.045,.26,(s*.055,.19,-.15),METAL,"metal",segs=12); c.sphere(.045,(s*.055,.33,-.15),METAL,"metal",squash=(1,.65,1),segs=12,rings=6); c.cyl(.018,.025,(s*.055,.35,-.15),METAL_D,"metal")
 for y in (.10,.28): c.box((.21,.023,.02),(0,y,-.195),BOOT)
 c.cyl(.075,.07,(0,.37,0),NAVY2,segs=16)
 pipe(c,[(-.11,.34,.08),(-.10,.31,.12),(-.07,.29,.145),(0,.28,.155),(.07,.29,.145),(.10,.31,.12),(.11,.34,.08)],.014,BOOT)
 c.cyl(.045,.026,(0,.29,.16),METAL,"metal",rot=X90,segs=20); c.cyl(.028,.03,(0,.29,.18),METAL_D,"metal",rot=X90,segs=16); c.box((.024,.006,.008),(0,.326,.182),TEAL,"glow")
 return a,c.done()
def head_and_hat(ch):
 h=Part(K,"head",ch,(0,.38,0)); h.cyl(.043,.09,(0,.03,0),SKIN); h.sphere(.115,(0,.16,.005),SKIN,squash=(.92,1,.92),segs=20,rings=12); h.sphere(.116,(0,.17,-.02),HAIR,"hair",squash=(1,1.1,.8),segs=16,rings=10)
 for s in (-1,1):
  h.sphere(.024,(s*.10,.145,.02),HAIR,"hair",squash=(.8,2,1),segs=10,rings=8); h.sphere(.026,(s*.043,.17,.102),WHITE,squash=(1,.7,.25),segs=12,rings=8); h.sphere(.013,(s*.042,.17,.109),EYE,squash=(.8,1,.3),segs=10,rings=8); h.sphere(.004,(s*.039,.176,.113),WHITE,segs=8,rings=6)
 h.box((.024,.005,.005),(0,.11,.1),MOUTH)
 for x,y,z,dx in [(-.06,.24,.075,-.08),(-.02,.25,.09,-.05),(.025,.25,.09,-.01),(.06,.24,.07,.04)]:
  b=(dx,.19,.10); vs=[h.bm.verts.new(v) for v in [(x-.018,y,z),(x+.018,y,z),b,(x,y,z-.012)]]
  for ii in ((0,1,2),(0,3,1),(0,2,3),(1,3,2)): h.bm.faces.new([vs[i] for i in ii])
  h._finish(vs,(0,0,0),HAIR,"hair",(0,0,0),False)
 h=h.done(); t=Part(K,"hat",h,(0,.255,-.005))
 loft(t,[(0,-.012,0,.164,.14),(0,.01,0,.174,.15),(0,.04,0,.155,.135),(0,.11,-.004,.13,.116),(0,.19,-.006,.09,.085),(0,.26,-.006,.04,.04),(0,.285,-.006,.004,.004)],ORANGE,"gloss",24)
 for s in (-1,1):
  t.sphere(.055,(s*.09,.07,.12),WHITE,squash=(1,1,.65),segs=16,rings=10); t.sphere(.026,(s*.095,.078,.15),BLACK,squash=(1,1,.5),segs=12,rings=8); t.sphere(.008,(s*.09,.09,.16),WHITE,segs=8,rings=6)
  t.box((.12,.10,.04),(s*.15,.18,-.006),ORANGE,"gloss",rot=(0,0,s*35))
 t=t.done()
 for i,a in enumerate((70,115,155,-70,-115,-155)):
  dx,dz=math.sin(math.radians(a)),math.cos(math.radians(a)); q=Part(K,f"hat_t{i}",t,(.145*dx,-.01,.145*dz)); L=(.28,.23,.20)[i%3]
  loft(q,[(0,.005,0,.03,.027),(dx*.02,-L*.25,dz*.02,.037,.03),(dx*.04,-L*.52,dz*.03,.032,.026),(dx*.04,-L*.78,dz*.04,.026,.022),(dx*.02,-L,dz*.03,.006,.007)],ORANGE,"gloss",10).done()
def limbs(hips,ch):
 hands={}
 for side,s in (("L",1),("R",-1)):
  u=Part(K,f"upperarm_{side}",ch,(.168*s,.315,-.004)); loft(u,[(0,.02,0,.05,.05),(0,-.08,0,.06,.06),(0,-.19,0,.05,.05),(0,-.26,0,.043,.044)],NAVY); u.sphere(.06,(s*.01,0,.01),NAVY2,"metal",squash=(1,.9,1),segs=12,rings=8); u.box((.025,.055,.10),(s*.05,-.07,0),BOOT); pipe(u,[(s*.04,-.06,.05),(s*.02,-.15,.05),(0,-.23,.04)],.005,TEAL,"glow"); u=u.done()
  f=Part(K,f"forearm_{side}",u,(.02*s,-.26,0)); loft(f,[(0,0,0,.04,.045),(0,-.08,0,.047,.05),(0,-.16,0,.038,.04),(0,-.21,0,.033,.035)],NAVY2); f.cyl(.042,.05,(0,-.17,0),BOOT); f.box((.025,.02,.01),(0,-.17,.045),TEAL,"glow"); f=f.done()
  a=Part(K,f"hand_{side}",f,(.006*s,-.217,0)); a.box((.05,.052,.06),(0,0,.03),NAVY2); a.box((.032,.02,.01),(0,0,.065),TEAL,"glow")
  for j in range(4): a.box((.01,.032,.02),((j-1.5)*.012,-.03,.04),BOOT)
  a.box((.018,.035,.022),(-s*.028,-.01,.025),BOOT); hands[side]=a.done()
  th=Part(K,f"thigh_{side}",hips,(.088*s,-.06,0)); loft(th,[(0,0,0,.07,.08),(0,-.08,0,.076,.08),(0,-.22,0,.065,.07),(0,-.37,0,.055,.058),(0,-.395,0,.055,.055)],NAVY); pipe(th,[(s*.02,-.02,.08),(s*.035,-.18,.07),(s*.04,-.31,.06),(s*.02,-.37,.05)],.006,TEAL,"glow")
  if side=="R":
   for yy in (-.12,-.27): th.cyl(.07,.03,(0,yy,0),BOOT); buckle(th,s*.045,yy,.07)
   th.box((.05,.19,.075),(s*.085,-.19,0),METAL_D); th.box((.055,.04,.084),(s*.085,-.09,0),BOOT)
  else: th.box((.035,.15,.09),(s*.08,-.17,0),NAVY2)
  th=th.done(); sh=Part(K,f"shin_{side}",th,(0,-.395,.004)); loft(sh,[(0,.02,0,.055,.06),(0,-.08,0,.058,.06),(0,-.22,0,.05,.055),(0,-.32,0,.055,.052),(0,-.39,0,.045,.045)],NAVY2); sh.sphere(.057,(0,-.015,.04),NAVY2,"metal",squash=(.95,1.1,.45),segs=12,rings=8)
  for xx in (-.03,.03):
   for yy in (-.045,.02): sh.sphere(.004,(xx,yy,.063),METAL,"metal",segs=6,rings=4)
  pipe(sh,[(0,-.08,.05),(s*.02,-.20,.05),(s*.03,-.30,.05)],.006,TEAL,"glow"); sh.cyl(.055,.06,(0,-.35,0),BOOT); sh=sh.done()
  ft=Part(K,f"foot_{side}",sh,(0,-.39,-.004)); ft.box((.126,.03,.26),(0,-.07,.05),METAL_D); ft.box((.118,.05,.24),(0,-.032,.05),BOOT); ft.box((.10,.07,.10),(0,.004,-.008),BOOT); ft.box((.11,.018,.03),(0,.006,.065),NAVY2); ft.box((.07,.007,.01),(0,.028,.11),TEAL,"glow")
  for z in (-.05,-.005,.04,.085,.13,.17): ft.box((.128,.012,.016),(0,-.074,z),BOOT)
  ft.done()
 return hands
def muzzle(p,a,b,y,r):
 v=[p.bm.verts.new(z) for z in [(0,y,b),(-r,y,a),(0,y+r*.5,a),(r,y,a),(0,y-r*.5,a)]]
 for ii in ((0,1,2),(0,2,3),(0,3,4),(0,4,1),(1,4,3,2)): p.bm.faces.new([v[i] for i in ii])
 p._finish(v,(0,0,0),METAL,"metal",(0,0,0),False)
def grips(p):
 p.box((.038,.10,.047),(0,-.02,.01),BOOT,rot=(14,0,0))
 for s in (-1,1): p.box((.005,.07,.028),(s*.02,-.025,.01),ORANGE,"gloss",rot=(14,0,0))
def lights(p,y,z,l,x):
 for s in (-1,1): p.box((.008,.008,l),(s*x,y,z),TEAL,"glow")
def guns(hand):
 p=Part(K,"hornet",hand,(0,0,0)); grips(p); p.box((.06,.05,.14),(0,.0757,.07),NAVY2); p.box((.065,.03,.10),(0,.08,.08),METAL,"metal"); p.cyl(.018,.07,(0,.0757,.20),METAL_D,"metal",rot=X90); muzzle(p,.23,.2718,.0757,.023); lights(p,.08,.09,.06,.033); p.cyl(.022,.06,(0,.012,.12),TEAL,"glow",rot=X90); p.box((.06,.02,.03),(.03,-.003,-.005),METAL_D); p.box((.027,.06,.035),(.06,-.035,-.005),BOOT); p.done()
 p=Part(K,"kestrel",hand,(0,0,0)); grips(p); p.box((.075,.085,.26),(0,.08,.12),NAVY2); p.box((.08,.05,.11),(0,.09,.11),METAL_D,"metal")
 for y in (.055,.11): beam(p,(0,y,-.01),(0,y,-.17),.016,.016,METAL,"metal")
 p.box((.05,.12,.025),(0,.06,-.175),BOOT); p.cyl(.06,.06,(0,-.015,.13),METAL_D,"metal",rot=(0,90,0),segs=16); p.cyl(.03,.13,(0,.0925,.31),NAVY2,rot=X90); lights(p,.10,.31,.08,.034); p.cyl(.015,.14,(0,.0925,.44),METAL_D,"metal",rot=X90)
 for z in (.39,.46,.49): p.cyl(.022,.014,(0,.0925,z),METAL,"metal",rot=X90)
 muzzle(p,.50,.5687,.0925,.008)
 for s in (-1,1):
  for z in (.08,.12,.16): p.box((.005,.034,.01),(s*.041,.09,z),TEAL,"glow")
 p.box((.04,.02,.03),(.028,-.005,.1645),METAL_D); p.box((.03,.09,.04),(.0438,-.0535,.1645),BOOT); p.done()
 p=Part(K,"breaker",hand,(0,0,0)); grips(p); p.box((.09,.09,.22),(0,.08,.08),NAVY2); p.box((.09,.045,.13),(0,.09,.09),METAL,"metal"); p.box((.05,.12,.10),(0,.05,-.15),NAVY2); p.box((.06,.13,.02),(0,.05,-.20),ORANGE,"gloss")
 for y in (.10,.04): p.cyl(.027,.37,(0,y,.375),METAL_D,"metal",rot=X90,segs=16); p.cyl(.03,.02,(0,y,.55),METAL,"metal",rot=X90,segs=16)
 for z in (.22,.26,.30,.34,.38): p.box((.08,.11,.015),(0,.08,z),METAL,"metal")
 lights(p,.11,.46,.06,.03); p.box((.105,.04,.15),(.02,.005,.28),ORANGE,"gloss"); p.box((.035,.06,.10),(.065,.03,.26),METAL_D,"metal"); p.box((.038,.034,.095),(.0816,.056,.266),ORANGE,"gloss"); p.done()
 p=Part(K,"lance",hand,(0,0,0)); grips(p); p.box((.08,.09,.2),(0,.08,.06),NAVY2)
 for y in (.04,.12): beam(p,(0,y,-.02),(0,y,-.18),.016,.016,METAL,"metal")
 p.box((.055,.14,.025),(0,.05,-.20),NAVY2); p.box((.06,.14,.012),(0,.05,-.21),ORANGE,"gloss"); p.cyl(.023,.43,(0,.0864,.37),METAL,"metal",rot=X90); p.cyl(.014,.43,(0,.0864,.37),TEAL,"glow",rot=X90)
 for z in (.29,.42,.55):
  p.cyl(.045,.035,(0,.0864,z),BOOT,rot=X90,segs=16)
  for dz in (-.012,0,.012): p.cyl(.042,.006,(0,.0864,z+dz),ORANGE,"metal",rot=X90,segs=16)
 lights(p,.09,.06,.06,.04); p.cyl(.03,.02,(0,.0864,.60),METAL_D,"metal",rot=X90); muzzle(p,.63,.6772,.0864,.036); p.box((.043,.075,.065),(0,.0064,.1812),BOOT); p.done()
def build():
 kit.new_scene(); root=kit.root(K); hips,ch=body(root); head_and_hat(ch); hands=limbs(hips,ch); guns(hands["R"]); return root
if __name__=="__main__":
 argv=sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []; ap=argparse.ArgumentParser(); ap.add_argument("--out",default=str(REPO/"public/assets/models/hero.glb")); a=ap.parse_args(argv); kit.export_glb(build(),Path(a.out)); print("EXPORTED",a.out)
