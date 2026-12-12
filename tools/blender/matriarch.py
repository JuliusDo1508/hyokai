"""Mechanical kraken queen: deep-maroon tentacles, ivory porcelain torso, black cable hair.
Original skeleton offsets are preserved verbatim."""
import argparse
import math
import sys
from pathlib import Path
from mathutils import Vector

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO))
from tools.blender import kit
from tools.blender.kit import Part, hex_rgb as H

K = 'matriarch'
JOINTS = {'tail_0': ('cable_0', [0.1430385708808899, -1.3914974927902222, 0.2580382823944092]),
 'cable_0': ('cables', [0.06505618244409561, 0, 0.15705952048301697]),
 'tail_1': ('cable_1', [0.30858683586120605, -1.3792115449905396, 0.08961544185876846]),
 'cable_1': ('cables', [0.15705952048301697, 0, 0.06505618244409561]),
 'tail_2': ('cable_2', [0.27279236912727356, -1.3846648931503296, -0.15043503046035767]),
 'cable_2': ('cables', [0.15705952048301697, 0, -0.06505618244409561]),
 'tail_3': ('cable_3', [0.08889909833669662, -1.2984468936920166, -0.30643025040626526]),
 'cable_3': ('cables', [0.06505618244409561, 0, -0.15705952048301697]),
 'tail_4': ('cable_4', [-0.1478387713432312, -1.3738811016082764, -0.2676134705543518]),
 'cable_4': ('cables', [-0.06505618244409561, 0, -0.15705952048301697]),
 'tail_5': ('cable_5', [-0.32113268971443176, -1.375246286392212, -0.09378274530172348]),
 'cable_5': ('cables', [-0.15705952048301697, 0, -0.06505618244409561]),
 'tail_6': ('cable_6', [-0.2868436872959137, -1.314486026763916, 0.1574791669845581]),
 'cable_6': ('cables', [-0.15705952048301697, 0, 0.06505618244409561]),
 'tail_7': ('cable_7', [-0.08461315184831619, -1.2834794521331787, 0.29352718591690063]),
 'cable_7': ('cables', [-0.06505618244409561, 0, 0.15705952048301697]),
 'cables': ('waist', [0, -0.23000001907348633, 0]),
 'pod1_L': ('fore1_L', [0.600799560546875, 0.3493022918701172, -0.0838325023651123]),
 'fore1_L': ('arm1_L', [0.6866281032562256, 0.3992023468017578, -0.09580856561660767]),
 'arm1_L': ('chest', [0.28999999165534973, 0.7900002002716064, -0.12999999523162842]),
 'pod1_R': ('fore1_R', [-0.600799560546875, 0.3493022918701172, -0.0838325023651123]),
 'fore1_R': ('arm1_R', [-0.6866281032562256, 0.3992023468017578, -0.09580856561660767]),
 'arm1_R': ('chest', [-0.28999999165534973, 0.7900002002716064, -0.12999999523162842]),
 'pod2_L': ('fore2_L', [0.6855788230895996, 0, -0.1413564682006836]),
 'fore2_L': ('arm2_L', [0.7835187315940857, 0, -0.16155022382736206]),
 'arm2_L': ('chest', [0.3199999928474426, 0.46000003814697266, -0.11999999731779099]),
 'pod2_R': ('fore2_R', [-0.6855788230895996, 0, -0.1413564682006836]),
 'fore2_R': ('arm2_R', [-0.7835187315940857, 0, -0.16155022382736206]),
 'arm2_R': ('chest', [-0.3199999928474426, 0.46000003814697266, -0.11999999731779099]),
 'pod3_L': ('fore3_L', [0.6109864711761475, -0.32680678367614746, -0.09946292638778687]),
 'fore3_L': ('arm3_L', [0.698270320892334, -0.3734934329986572, -0.11367190629243851]),
 'arm3_L': ('chest', [0.27000001072883606, 0.20000004768371582, -0.11999999731779099]),
 'pod3_R': ('fore3_R', [-0.6109864711761475, -0.32680678367614746, -0.09946292638778687]),
 'fore3_R': ('arm3_R', [-0.698270320892334, -0.3734934329986572, -0.11367190629243851]),
 'arm3_R': ('chest', [-0.27000001072883606, 0.20000004768371582, -0.11999999731779099]),
 'hair': ('head', [0, 0.46000003814697266, -0.04999999701976776]),
 'head': ('chest', [0, 0.8799998760223389, -0.009999999776482582]),
 'hand_L': ('forearm_L', [0.019999980926513672, -0.46000003814697266, 0.05000000074505806]),
 'forearm_L': ('upperarm_L', [0.06000000238418579, -0.43000006675720215, -0.07000000029802322]),
 'upperarm_L': ('chest', [0.3700000047683716, 0.6700000762939453, 0.019999999552965164]),
 'hand_R': ('forearm_R', [-0.019999980926513672, -0.46000003814697266, 0.05000000074505806]),
 'forearm_R': ('upperarm_R', [-0.06000000238418579, -0.43000006675720215, -0.07000000029802322]),
 'upperarm_R': ('chest', [-0.3700000047683716, 0.6700000762939453, 0.019999999552965164]),
 'chest': ('waist', [0, 0.1699998378753662, 0]),
 'waist': ('matriarch', [0, 3.1500000953674316, 0])}
# Own colour identity: deep maroon tentacles, ivory porcelain torso, black cable hair.
IVORY, MAROON, DEEP_MAROON = H('efe6d6'), H('7d1f2a'), H('521219')
HAIR = H('1a1a1f')
GUN, DARK, FROST = H('3b3f47'), H('26282d'), H('dfeef5')
GLOW = H('ff4a3d')
X90 = (90, 0, 0)


def rod(p, a, b, r, c, code='metal', r2=None, segs=12):
    a, b = Vector(a), Vector(b)
    v = b - a
    rot = tuple(math.degrees(t) for t in v.to_track_quat('Y', 'Z').to_euler())
    p.cyl(r, v.length, (a+b)/2, c, code, r2=r2, rot=rot, segs=segs)


def ball(p, r, at, c=GUN, squash=(1, 1, 1)):
    p.sphere(r, at, c, 'metal', squash=squash, segs=12, rings=6)


def path(p, pts, r, c=GUN, code='metal'):
    for a, b in zip(pts, pts[1:]):
        rod(p, a, b, r, c, code, segs=10)
    for at in pts[1:-1]:
        p.sphere(r, at, c, code, segs=10, rings=6)


def loft(p, sections, c, code='matte', n=12):
    rows, verts = [], []
    for x, y, z, w, d in sections:
        row = [p.bm.verts.new((x+math.cos(i*math.tau/n)*w, y,
                                   z+math.sin(i*math.tau/n)*d)) for i in range(n)]
        rows.append(row)
        verts.extend(row)
    p.bm.faces.new(list(reversed(rows[0])))
    for a, b in zip(rows, rows[1:]):
        for i in range(n):
            j = (i+1) % n
            p.bm.faces.new((a[i], a[j], b[j], b[i]))
    p.bm.faces.new(rows[-1])
    p._finish(verts, (0, 0, 0), c, code, (0, 0, 0), False)


def studs(p, at, radius, n=8):
    x, y, z = at
    for i in range(n):
        t = i*math.tau/n
        p.cyl(.012, .014, (x+radius*math.cos(t), y+radius*math.sin(t), z),
              GUN, 'metal', rot=X90, segs=8)


def lens(p, at, r):
    x, y, z = at
    p.cyl(r*1.25, .07, (x, y, z-.045), DARK, 'metal', rot=X90)
    p.cyl(r*1.10, .045, (x, y, z), DEEP_MAROON, 'metal', rot=X90)
    p.cyl(r*.86, .025, (x, y, z+.028), GLOW, 'glow', rot=X90, segs=16)
    studs(p, (x, y, z+.035), r*1.12, 6)


def weather(p, x, y, z, scale=1):
    # Discrete worn-paint flecks, never noisy texture.
    for dx, dy, w, h in ((0, 0, .035, .018), (.05, .04, .018, .03),
                         (-.05, -.04, .025, .012)):
        p.box((w*scale, h*scale, .008), (x+dx*scale, y+dy*scale, z), DEEP_MAROON,
              rot=(0, 0, 19))


def torso(p):
    loft(p, [(0,-.06,0,.21,.15), (0,.16,0,.20,.16), (0,.38,0,.28,.19),
             (0,.63,0,.36,.20), (0,.78,0,.31,.17), (0,.88,0,.13,.12)], DARK)
    for s in (-1, 1):
        p.sphere(.235, (s*.17,.59,.055), IVORY, 'gloss', squash=(.95,1.05,.80), segs=12,rings=8)
        loft(p, [(s*.13,.06,.10,.06,.06), (s*.20,.29,.10,.09,.10),
                 (s*.24,.40,.11,.10,.10)], IVORY)
        path(p, [(s*.09,.02,.17),(s*.10,.20,.20),(s*.08,.37,.23)], .025, GUN)
        p.box((.11,.05,.02), (s*.22,.74,.16), MAROON, rot=(0,0,-s*20))
        weather(p,s*.20,.63,.235)
        for y in (.12,.22,.32): p.box((.08,.018,.025),(s*.14,y,.19),GUN,'metal')
    loft(p, [(0,.14,.16,.04,.03),(0,.37,.23,.10,.025),
             (0,.48,.24,.13,.035),(0,.56,.24,.09,.035)], IVORY)
    lens(p,(0,.63,.25),.115)
    p.cyl(.12,.10,(0,.87,0),GUN,'metal')


def waist(p):
    loft(p, [(0,-.68,0,.26,.24),(0,-.48,0,.44,.30),
             (0,-.22,0,.41,.28),(0,.03,0,.24,.18),(0,.17,0,.21,.15)], DARK)
    for s in (-1,1):
        loft(p, [(s*.28,-.57,.10,.13,.15),(s*.34,-.36,.09,.17,.20),
                 (s*.25,-.16,.07,.14,.17),(s*.20,.02,.04,.06,.13)], IVORY)
        loft(p, [(s*.50,-.52,.02,.025,.07),(s*.43,-.29,0,.12,.15),
                 (s*.26,-.17,0,.13,.17)], MAROON)
        path(p,[(s*.13,-.57,.26),(s*.17,-.30,.28),(s*.12,-.07,.19)],.035,GUN)
        weather(p,s*.31,-.35,.29,1.3)
    loft(p,[(0,-.61,.19,.07,.10),(0,-.39,.28,.15,.055),
            (0,-.19,.24,.17,.055)],IVORY)


def head(p):
    p.cyl(.09,.17,(0,.03,0),DARK,'metal')
    loft(p,[(0,.12,.025,.07,.09),(0,.19,.02,.15,.15),(0,.35,0,.185,.17),
            (0,.51,-.015,.18,.15),(0,.60,-.02,.12,.10)],IVORY,'gloss')
    for s in (-1,1):
        p.box((.15,.065,.04),(s*.105,.40,.151),DARK,'gloss',rot=(0,0,-s*15))
        p.box((.11,.030,.015),(s*.10,.405,.178),GLOW,'glow',rot=(0,0,-s*15))
        p.box((.14,.035,.04),(s*.11,.455,.14),MAROON,rot=(0,0,-s*17))
        p.cyl(.105,.065,(s*.195,.34,-.025),GUN,'metal',rot=(0,0,90))
        p.cyl(.074,.07,(s*.22,.34,-.025),MAROON,rot=(0,0,90))
        path(p,[(s*.16,.32,.12),(s*.13,.24,.15),(s*.08,.20,.15)],.014,GUN)
    p.box((.045,.065,.035),(0,.325,.177),IVORY,rot=(15,0,0))
    p.box((.064,.009,.012),(0,.239,.151),DEEP_MAROON)
    loft(p,[(0,.50,-.02,.18,.16),(0,.61,-.03,.21,.17),
            (0,.74,-.04,.11,.12)],HAIR,'matte')
    lens(p,(0,.62,.155),.10)
    for s in (-1,1):
        loft(p,[(s*.23,.48,-.03,.22,.13),(s*.27,.58,-.04,.20,.16),
                (s*.16,.68,-.04,.07,.10)],IVORY)
        loft(p,[(s*.43,.48,-.02,.035,.09),(s*.25,.64,-.07,.09,.13),
                (s*.21,.86,-.10,.015,.025)],HAIR,'matte')
        weather(p,s*.25,.58,.101)


def hair(p):
    # Heavy cable crown; these loops retain the original tall silhouette.
    for i in range(8):
        s = -1 if i%2 else 1
        spread = .23 + (i//2)*.10
        high = .61 + (i//2)*.08
        pts=[(s*.05,.11,-.11),(s*.035,high*.70,-.16),
             (s*.12,high,-.23),(s*spread*.70,high*.95,-.33),
             (s*(spread+.12),high*.64,-.42),
             (s*(spread+.16),high*.30,-.51),
             (s*(spread+.11),.06,-.60),(s*.20,-.10,-.65)]
        path(p,pts,.043,HAIR,'matte')
        for j in (1,3):
            a,b=Vector(pts[j]),Vector(pts[j+1])
            m=a.lerp(b,.22)
            rod(p,m,m+(b-a).normalized()*.07,.050,GUN)
    p.box((.13,.035,.03),(0,.24,.03),FROST)


def main_arm(p, name):
    s=1 if name.endswith('_L') else -1
    if name.startswith('upperarm'):
        end=JOINTS['forearm_'+name[-1]][1]
        ball(p,.125,(0,0,0),DARK)
        rod(p,(0,-.03,0),end,.085,DARK,'metal',r2=.065)
        p.sphere(.14,(s*.025,-.04,0),IVORY,'gloss',squash=(1.1,.85,1),segs=12,rings=6)
        rod(p,(s*.04,-.12,.05),(s*.06,-.32,.005),.045,IVORY,'matte')
    elif name.startswith('forearm'):
        end=JOINTS['hand_'+name[-1]][1]
        ball(p,.075,(0,0,0))
        rod(p,(0,-.045,0),end,.086,IVORY,'matte',r2=.060)
        p.box((.09,.22,.05),(s*.02,-.20,.075),MAROON,rot=(0,0,-s*5))
        p.cyl(.075,.06,(s*.02,-.39,.04),GUN,'metal')
    else:
        p.box((.10,.11,.07),(0,-.07,.018),IVORY)
        for i in range(4):
            x=(i-1.5)*.031
            path(p,[(x,-.10,.035),(x+s*.02,-.17,.055),
                    (x+s*.035,-.215,.10)],.013,GUN)
        path(p,[(-s*.05,-.055,.035),(-s*.09,-.11,.08),(-s*.07,-.145,.11)],.019,IVORY,'matte')


def weapon_arm(p, name):
    s=1 if name.endswith('_L') else -1
    num=int(name[3]) if name.startswith('arm') else int(name[4])
    target=('fore' if name.startswith('arm') else 'pod')+str(num)+'_'+name[-1]
    end=Vector(JOINTS[target][1])
    ball(p,.092,(0,0,0),DARK)
    rod(p,Vector((0,0,0)).lerp(end,.08),end*.94,.055,GUN)
    rod(p,end*.18,end*.78,.089,MAROON,'matte',r2=.065)
    rod(p,end*.50,end*.75,.093,IVORY,'matte',r2=.082)
    # Exposed lower hydraulic piston and a protected power cable.
    a=Vector((0,-.07,.025)); b=end+Vector((0,-.07,.025))
    rod(p,a.lerp(b,.12),a.lerp(b,.85),.022,GUN)
    path(p,[(0,0,-.065),tuple(end*.5+Vector((0,-.10,-.04))),tuple(end)],.023,DARK)
    p.cyl(.058,.12,(0,0,.01),GUN,'metal',rot=X90)
    p.cyl(.025,.127,(0,0,.01),MAROON,'metal',rot=X90)


def pod(p, name):
    s=1 if name.endswith('_L') else -1
    centre=(s*.13,0,-.005)
    p.sphere(.215,centre,MAROON,squash=(1,1,.8),segs=12,rings=8)
    for i in range(6):
        a=i*math.tau/6
        x,y=centre[0]+math.cos(a)*.19,math.sin(a)*.19
        p.box((.09,.095,.19),(x,y,-.015),IVORY if i%2 else MAROON,rot=(0,0,math.degrees(a)))
    lens(p,(s*.13,0,.18),.145)
    for x in (-.06,.06):
        p.cyl(.026,.09,(s*.13+x,-.16,.15),GUN,'metal',rot=X90,segs=10)
        p.cyl(.015,.012,(s*.13+x,-.16,.20),DARK,'gloss',rot=X90,segs=10)
    weather(p,s*.13,.16,.112)
    p.box((.075,.025,.04),(s*.13,.205,.03),FROST)


def cables(p):
    # Octopus mantle below the android pelvis.
    loft(p,[(0,-1.52,-.06,.48,.31),(0,-1.12,-.04,.64,.38),
            (0,-.65,-.015,.45,.31),(0,-.28,0,.27,.23),(0,.02,0,.24,.20)],DARK)
    for i in range(8):
        a=(i+.5)*math.tau/8
        x,z=math.sin(a),math.cos(a)
        loft(p,[(x*.45,-1.44,z*.28,.18,.13),
                (x*.52,-1.10,z*.30,.19,.13),
                (x*.37,-.69,z*.22,.15,.10),
                (x*.29,-.48,z*.18,.07,.07)],DEEP_MAROON if i%2 else MAROON)
    # Vertical umbilicals behind the torso become its articulated cable hair.
    for x in (-.22,0,.22):
        path(p,[(x,-.75,-.25),(x*.8,-.15,-.30),(x*1.7,.50,-.36),
                (x*1.4,1.0,-.40)],.04,HAIR,'matte')


def cable(p, name, worlds):
    i=int(name.split('_')[1]); w=Vector(worlds[name])
    s=1 if i<4 else -1
    # Separate hanging strands read as cable hair, mounted behind the android.
    top=Vector((s*(.14+(i%4)*.07),4.72-(i%3)*.03,-.43))
    target=Vector(worlds['tail_'+str(i)])
    pts=[top,Vector((s*(.44+(i%4)*.07),4.20,-.57)),
         Vector((s*(.47+(i%4)*.06),3.45,-.67)),
         Vector((s*(.50+(i%4)*.04),2.60,-.64)),target]
    local=[tuple(v-w) for v in pts]
    path(p,local,.040,HAIR,'matte')
    for j in range(1,4):
        a,b=Vector(local[j]),Vector(local[j+1]); m=a.lerp(b,.16)
        rod(p,m,m+(b-a).normalized()*.07,.048,GUN)


def tail(p, name, worlds):
    i=int(name.split('_')[1]); w=Vector(worlds[name]); s=1 if i<4 else -1
    # Eight distinct fanned arms; preserve the shallow original gameplay depth.
    lane=i%4
    endx=s*(1.66,1.98,1.83,1.53)[lane]
    ztip=(.39,.10,-.46,-.77)[lane]
    low=(.28,.66,.98,1.25)[lane]
    pts=[w,Vector((s*.70,1.15+lane*.08,w.z)),
         Vector((s*1.02,low+.18,ztip*.78)),
         Vector((s*1.36,low-.05,ztip)),
         Vector((endx*.95,low+.02,ztip)),
         Vector((endx,low+.16,ztip+.02)),
         Vector((endx+s*.055,low+.31,ztip+.015))]
    radii=(.20,.19,.16,.135,.105,.070,.012)
    for j,(a,b) in enumerate(zip(pts,pts[1:])):
        d=(b-a).normalized(); aa=a.lerp(b,.08); bb=a.lerp(b,.90)
        rod(p,tuple(a-w),tuple(b-w),radii[j]*.80,DARK,r2=radii[j+1]*.86)
        rod(p,tuple(aa-w),tuple(bb-w),radii[j],MAROON if j%2==0 else DEEP_MAROON,
            'matte',r2=radii[j+1],segs=12)
        # Dark hinge rings separate the chunky maroon segments.
        rod(p,tuple(a-w-d*.025),tuple(a-w+d*.045),radii[j]*1.02,GUN)
        if j<5:
            m=a.lerp(b,.53); r=(radii[j]+radii[j+1])*.5
            # Suckers face front for readability from the game's high camera.
            for f in (.33,.70):
                q=a.lerp(b,f)-w; q.z+=r*.87
                p.cyl(r*.35,.035,q,IVORY,rot=X90,segs=10)
                q.z+=.022
                p.cyl(r*.16,.009,q,DEEP_MAROON,'matte',rot=X90,segs=10)
            q=m-w; q.y+=r*.75
            p.box((r*.75,.023,r*.55),q,DEEP_MAROON if j%2==0 else MAROON,rot=(0,0,s*20))
            if j in (0,2):
                q=m-w; q.z+=r*.92
                weather(p,q.x,q.y,q.z,.7)
                for k in range(3):
                    at=(q.x+.035*(k-1),q.y+.10,q.z-.015)
                    p.sphere(.024,at,IVORY,squash=(1,1,.55),segs=8,rings=6)
                    p.cyl(.010,.008,(at[0],at[1],at[2]+.015),DEEP_MAROON,rot=X90,segs=8)
    # One small frost chip per arm, with no large white snow blanket.
    q=pts[3]-w; q.y+=.12
    p.box((.10,.018,.07),q,FROST,rot=(0,0,s*16))


def build():
    kit.new_scene()
    root=kit.root(K); objects={'matriarch':root}; worlds={'matriarch':(0,0,0)}
    def world(name):
        if name not in worlds:
            parent,t=JOINTS[name]
            worlds[name]=tuple(Vector(world(parent))+Vector(t))
        return worlds[name]
    for name in JOINTS: world(name)
    def make(name):
        if name in objects: return objects[name]
        parent,t=JOINTS[name]
        p=Part(K,name,make(parent),t)
        if name=='waist': waist(p)
        elif name=='chest': torso(p)
        elif name=='head': head(p)
        elif name=='hair': hair(p)
        elif name=='cables': cables(p)
        elif name.startswith('cable_'): cable(p,name,worlds)
        elif name.startswith('tail_'): tail(p,name,worlds)
        elif name.startswith('pod'): pod(p,name)
        elif name.startswith('arm') or name.startswith('fore1') or name.startswith('fore2') or name.startswith('fore3'):
            weapon_arm(p,name)
        else: main_arm(p,name)
        objects[name]=p.done()
        return objects[name]
    for name in JOINTS: make(name)
    return root


if __name__=='__main__':
    argv=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    ap=argparse.ArgumentParser()
    ap.add_argument('--out',default=str(REPO/'public/assets/models/matriarch.glb'))
    args=ap.parse_args(argv)
    kit.export_glb(build(),Path(args.out))
    print('EXPORTED',args.out)
