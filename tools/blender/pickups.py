"""Bold, single-body frozen-city pickups, in game metres (x right, y up, z forward).

Run: python -m tools.blender.run tools/blender/pickups.py [--only pk_health pk_wLance]
Each export is an isolated root/body pair; colours and paint codes live on vertices.
"""
import argparse
import math
import sys
from pathlib import Path

import bmesh
from mathutils import Vector

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO))
from tools.blender import kit  # noqa: E402
from tools.blender.kit import Part, hex_rgb as H  # noqa: E402

WHITE, ICE, ICE_D = H('f4f6ef'), H('b9e1f2'), H('689bb8')
ORANGE, ORANGE_D = H('ff7a1a'), H('bd4f17')
TEAL, TEAL_D = H('4df2e6'), H('177e83')
NAVY, NAVY_L = H('212a3d'), H('34435a')
METAL, METAL_L, DARK = H('4b525e'), H('9ba7ae'), H('1b222d')
AMBER, AMBER_D, COPPER = H('ffb43a'), H('a96c25'), H('d58a4d')
ZAXIS = (90, 0, 0)

# Measured POSITION bounds of the ten .placeholder originals, including their offsets.
# Fit mesh vertices, never nodes: cast.ts only keeps part translations.
BOUNDS = {
    'pk_health': ((-.165, 0, -.157411814), (.165, .515, .167)),
    'pk_healthBig': ((-.3225, .01, -.2225), (.3225, .33, .236)),
    'pk_armor': ((-.28428334, .0075, -.041625), (.28428334, .5375, .0875)),
    'pk_armorBig': ((-.25, .08, -.15), (.25, .65, .158)),
    'pk_ammoBullets': ((-.26, .01, -.16), (.26, .375, .1775)),
    'pk_ammoShells': ((-.23, 0, -.282272577), (.23, .285356671, .15)),
    'pk_ammoCells': ((-.21, 0, -.12), (.21, .455, .12)),
    'pk_wKestrel': ((-.09, .025, -.395), (.25236699, .103, .4)),
    'pk_wBreaker': ((-.115, .01, -.25), (.202411801, .145, .36)),
    'pk_wLance': ((-.116, .01, -.328516603), (.198350966, .11, .475)),
}


def slab(p, outline, depth, at, colour, code='matte', plane='xz'):
    """Extruded polygon, baked into the same Part; profile face is flat-shaded."""
    verts = []
    for d in (-depth / 2, depth / 2):
        for a, b in outline:
            co = (a, d, b) if plane == 'xz' else (a, b, d)
            verts.append(p.bm.verts.new(co))
    n = len(outline)
    p.bm.faces.new(list(reversed(verts[:n])))
    p.bm.faces.new(verts[n:])
    for i in range(n):
        j = (i + 1) % n
        p.bm.faces.new((verts[i], verts[j], verts[n+j], verts[n+i]))
    p._finish(verts, at, colour, code, (0, 0, 0), False)
    return p


def chamfer(p, size, at, colour, code='matte', cut=.025):
    x, y, z = size
    c = min(cut, x*.22, z*.22)
    return slab(p, [(-x/2+c,-z/2),(x/2-c,-z/2),(x/2,-z/2+c),
                    (x/2,z/2-c),(x/2-c,z/2),(-x/2+c,z/2),
                    (-x/2,z/2-c),(-x/2,-z/2+c)], y, at, colour, code)


def cross_top(p, at, span, arm, depth, colour=ORANGE):
    x, y, z = at
    p.box((span, depth, arm), (x,y,z), colour, 'gloss')
    p.box((arm, depth+.0005, span), (x,y,z), colour, 'gloss')


def health(p):
    p.cyl(.148,.35,(0,.22,0),WHITE,'gloss',segs=12)
    p.cyl(.165,.065,(0,.045,0),NAVY,'gloss',segs=12)
    p.cyl(.165,.055,(0,.415,0),WHITE,'gloss',segs=12)
    p.cyl(.151,.075,(0,.22,0),ORANGE,'gloss',segs=12)
    # Four broad cross uprights wrap the canister; the lid carries a top-down cross too.
    for x,z,s in ((0,.146,(.075,.22,.012)),(0,-.146,(.075,.22,.012)),
                  (.146,0,(.012,.22,.075)),(-.146,0,(.012,.22,.075))):
        p.box(s,(x,.22,z),ORANGE,'gloss')
    cross_top(p,(0,.446,0),.23,.065,.012)
    p.cyl(.037,.045,(0,.485,0),ORANGE,'glow',segs=12)
    for x in (-.09,.09):
        p.box((.026,.03,.045),(x,.448,-.074),METAL,'metal')


def health_big(p):
    chamfer(p,(.645,.23,.44),(0,.145,0),WHITE,'gloss',.045)
    chamfer(p,(.647,.03,.445),(0,.233,0),NAVY,'gloss',.045)
    chamfer(p,(.63,.057,.43),(0,.275,0),WHITE,'gloss',.045)
    cross_top(p,(0,.311,0),.31,.09,.018)
    p.box((.37,.022,.012),(0,.275,.222),ORANGE,'glow')
    # Open grab handle and two chunky clasps.
    for x in (-.075,.075):
        p.box((.035,.055,.03),(x,.12,-.235),NAVY,'gloss')
    p.box((.185,.035,.035),(0,.105,-.255),NAVY,'gloss')
    for x in (-.225,.225):
        p.box((.065,.065,.025),(x,.23,.215),METAL,'metal')
        p.box((.032,.028,.028),(x,.23,.225),ORANGE,'gloss')
    for x in (-.277,.277):
        for z in (-.17,.17):
            chamfer(p,(.075,.25,.075),(x,.145,z),ICE_D,'metal',.018)


def armor(p):
    # Bent hexagon: six boundary points and a proud central ridge, not a flat badge.
    outline = [(-.19,.53),(.19,.53),(.284,.36),(.19,.0075),(-.19,.0075),(-.284,.36)]
    centre = (0,.30,.082)
    rim = []
    for x,y in outline:
        rim.append(p.bm.verts.new((x,y,-.018 + .020*(1-abs(x)/.284))))
    back = [p.bm.verts.new((v.co.x,v.co.y,-.042)) for v in rim]
    peak = p.bm.verts.new(centre)
    faces=[]
    for i in range(len(rim)):
        j=(i+1)%len(rim)
        faces.append(p.bm.faces.new((rim[i],rim[j],peak)))
        p.bm.faces.new((back[i],back[j],rim[j],rim[i]))
    p.bm.faces.new(list(reversed(back)))
    p._finish(rim+back+[peak],(0,0,0),ICE,'metal',(0,0,0),False)
    # Perimeter lines follow the actual curve and remain broad at game scale.
    for i,(x,y) in enumerate(outline):
        xx,yy=outline[(i+1)%len(outline)]
        z=-.018+.020*(1-abs(x)/.284)
        zz=-.018+.020*(1-abs(xx)/.284)
        a,b=Vector((x,y,z)),Vector((xx,yy,zz))
        delta=b-a
        p.cyl(.011,delta.length,(a+b)/2,TEAL,'glow',
              rot=(0,0,-math.degrees(math.atan2(delta.x,delta.y))),segs=8)
    p.box((.028,.27,.015),(0,.31,.073),WHITE,'metal')
    p.box((.12,.037,.025),(0,.39,.073),TEAL,'glow')


def armor_big(p):
    # Navy carrier, cut neck opening, shoulder straps and layered chest plates.
    carrier=[(-.19,.08),(.19,.08),(.25,.45),(.18,.57),(.095,.57),
             (.075,.47),(-.075,.47),(-.095,.57),(-.18,.57),(-.25,.45)]
    slab(p,carrier,.19,(0,.08,0),NAVY,'matte','xy')
    for s in (-1,1):
        plate=[(.018*s,.31),(.205*s,.30),(.225*s,.47),(.155*s,.56),(.035*s,.50)]
        slab(p,plate,.055,(0,0,.118),ICE,'metal','xy')
        p.box((.022,.17,.025),(s*.025,.411,.152),TEAL,'glow')
        p.box((.10,.045,.205),(s*.14,.60,0),ICE_D,'metal')
        p.box((.065,.018,.18),(s*.14,.656,0),TEAL,'glow')
        for yy,w in ((.235,.17),(.16,.15)):
            p.box((w,.065,.055),(s*.096,yy,.112),ICE_D,'metal')
    p.box((.32,.018,.025),(0,.273,.151),TEAL,'glow')
    p.box((.37,.058,.22),(0,.11,0),NAVY_L,'gloss')
    p.box((.065,.055,.025),(0,.11,.126),METAL_L,'metal')
    p.box((.026,.024,.03),(0,.11,.14),TEAL,'glow')


def bullets(p):
    chamfer(p,(.52,.22,.3375),(0,.12,.00875),AMBER,'gloss',.035)
    chamfer(p,(.49,.026,.30),(0,.239,.00875),AMBER_D,'metal',.025)
    for z in (-.122,.140):
        p.box((.45,.018,.027),(0,.256,z),AMBER,'gloss')
    for x in (-.225,.225):
        p.box((.035,.23,.30),(x,.135,.009),AMBER_D,'metal')
    p.box((.24,.07,.014),(0,.13,.18),AMBER_D,'matte')
    for x in (-.15,0,.15):
        for z in (-.065,.075):
            p.cyl(.034,.015,(x,.26,z),DARK,'metal',segs=8)
            p.cyl(.021,.075,(x,.278,z),METAL_L,'metal',segs=8)
            p.cyl(.035,.065,(x,.3425,z),ICE,'metal',r2=0,segs=4)
    p.box((.17,.045,.018),(0,.17,.183),AMBER,'glow')


def shells(p):
    chamfer(p,(.46,.075,.40),(0,.0375,-.055),METAL,'metal',.035)
    for x in (-.165,0,.165):
        p.cyl(.063,.22,(x,.155,-.065),ICE,'gloss',segs=10)
        p.cyl(.066,.045,(x,.108,-.065),METAL_L,'metal',segs=10)
        p.cyl(.054,.035,(x,.2725,-.065),WHITE,'gloss',r2=.025,segs=10)
        p.cyl(.055,.015,(x,.205,-.065),ICE_D,'metal',segs=10)
    for z in (-.235,.125):
        p.box((.46,.12,.035),(0,.09,z),DARK,'metal')
        p.box((.30,.025,.012),(0,.105,z+(.02 if z>0 else -.02)),ICE,'gloss')
    # Squat canister rack, with end rails visible around the pale shells.
    for x in (-.215,.215):
        p.box((.03,.11,.43),(x,.09,-.065),METAL,'metal')


def cells(p):
    for x in (-.108,.108):
        p.cyl(.089,.28,(x,.24,0),TEAL,'glow',segs=12)
        for yy in (.055,.411):
            p.cyl(.102,.088,(x,yy,0),METAL,'metal',segs=12)
            p.cyl(.074,.018,(x,yy+(.045 if yy>.2 else -.045),0),DARK,'metal',segs=12)
        for z in (-.091,.091):
            p.box((.025,.30,.025),(x,.24,z),METAL_L,'metal')
        for yy in (.15,.32):
            p.cyl(.096,.018,(x,yy,0),METAL,'metal',segs=12)
        p.cyl(.05,.012,(x,.475,0),TEAL,'glow',segs=10)
    p.box((.4,.025,.24),(0,.018,0),DARK,'metal')


def gun_base(p, rear, end, width=.10):
    # Side profile lies in x/z, so the recognisable concept silhouette faces the camera.
    chamfer(p,(width,.055,end-rear),(0,.062,(end+rear)/2),NAVY,'metal',.018)
    chamfer(p,(width*.83,.014,(end-rear)*.80),(-.003,.098,(end+rear)/2),METAL,'metal',.012)
    grip=[(.03,rear+.07),(.085,rear+.055),(.15,rear-.055),(.095,rear-.075)]
    slab(p,grip,.050,(0,.058,0),DARK,'gloss')
    slab(p,[(.063,rear+.045),(.082,rear+.035),(.129,rear-.05),(.105,rear-.055)],
         .012,(0,.091,0),NAVY_L,'gloss')
    # Open trigger guard, simplified enough to survive minification.
    p.box((.10,.029,.018),(.08,.06,rear+.095),METAL,'metal')
    p.box((.018,.029,.075),(.125,.06,rear+.127),METAL,'metal')
    p.box((.065,.029,.018),(.098,.06,rear+.165),METAL,'metal')
    for z in (rear+.035,end-.025):
        p.cyl(.009,.006,(-.03,.111,z),METAL_L,'metal',segs=8)


def stock(p, rear, end, x=-.007):
    # Three rails form the concept's open triangular skeleton stock.
    slab(p,[(-.075,rear),(-.055,rear),(-.04,end),(-.065,end)],.04,(x,.06,0),METAL,'metal')
    slab(p,[(-.06,rear),(-.045,rear),(.04,end),(.02,end)],.038,(x,.06,0),METAL,'metal')
    chamfer(p,(.15,.056,.038),(x,.06,rear),DARK,'gloss',.008)


def kestrel(p):
    gun_base(p,-.12,.16,.115)
    stock(p,-.375,-.115)
    p.cyl(.027,.115,(0,.062,.212),NAVY,'metal',rot=ZAXIS,segs=10)
    p.cyl(.011,.10,(0,.062,.308),METAL_L,'metal',rot=ZAXIS,segs=8)
    p.cyl(.017,.05,(0,.062,.375),METAL_L,'metal',r2=0,rot=ZAXIS,segs=6)
    chamfer(p,(.10,.06,.10),(0,.065,.21),NAVY_L,'metal',.015)
    p.box((.014,.012,.065),(0,.103,.21),TEAL,'glow')
    # Exposed drum with six bright needle cartridges on its upward face.
    p.cyl(.084,.065,(.16,.063,.015),DARK,'metal',segs=16)
    p.cyl(.068,.012,(.16,.100,.015),METAL,'metal',segs=16)
    for x in (.12,.16,.20):
        p.box((.016,.012,.073),(x,.110,.015),TEAL,'glow')
    for z in (-.05,0,.05):
        p.box((.014,.012,.032),(0,.112,z),TEAL,'glow',rot=(0,-22,0))
    p.box((.026,.02,.027),(-.025,.102,-.13),METAL_L,'metal')


def breaker(p):
    gun_base(p,-.095,.105,.13)
    # Broad solid stock, orange heel and twin frost barrels.
    slab(p,[(-.085,-.25),(.065,-.25),(.055,-.205),(-.015,-.145),
            (-.015,-.09),(-.07,-.09),(-.07,-.18)],.072,(0,.067,0),NAVY,'gloss')
    p.box((.14,.076,.025),(-.01,.067,-.237),ORANGE,'gloss')
    for x in (-.053,.035):
        p.cyl(.041,.235,(x,.075,.228),NAVY,'metal',rot=ZAXIS,segs=12)
        p.cyl(.043,.025,(x,.075,.345),METAL_L,'metal',rot=ZAXIS,segs=12)
        p.cyl(.031,.027,(x,.075,.347),DARK,'matte',rot=ZAXIS,segs=12)
        p.box((.015,.012,.065),(x,.119,.29),TEAL,'glow')
    # Chunky pale frost ribs signal the scatter gun even at pickup scale.
    for z in (.115,.15,.185,.22):
        p.box((.14,.095,.017),(-.01,.075,z),METAL,'metal')
        slab(p,[(-.082,z-.013),(-.048,z-.02),(-.02,z-.007),(.02,z-.018),
                (.065,z-.008),(.054,z+.015),(-.045,z+.013)],
             .016,(0,.13,0),ICE,'gloss')
    chamfer(p,(.085,.055,.15),(.13,.068,.17),ORANGE,'gloss',.012)
    for z in (.12,.15,.18,.21):
        p.box((.09,.008,.009),(.13,.1,z),ORANGE_D,'gloss')
    p.box((.014,.012,.12),(-.04,.108,-.165),TEAL,'glow')


def lance(p):
    gun_base(p,-.14,.02,.105)
    stock(p,-.315,-.14)
    p.box((.026,.05,.03),(-.065,.06,-.298),ORANGE,'gloss')
    # Long glowing accelerator with three conspicuous copper induction coils.
    p.cyl(.018,.36,(0,.062,.232),TEAL,'glow',rot=ZAXIS,segs=10)
    for x in (-.035,.035):
        p.box((.012,.019,.37),(x,.062,.23),METAL_L,'metal')
    for z in (.105,.235,.365):
        for dz in (-.021,-.007,.007,.021):
            p.cyl(.047,.009,(0,.062,z+dz),COPPER,'metal',rot=ZAXIS,segs=16)
        for dz in (-.029,.029):
            p.cyl(.05,.009,(0,.062,z+dz),METAL,'metal',rot=ZAXIS,segs=12)
    p.cyl(.017,.07,(0,.062,.427),NAVY,'metal',r2=.01,rot=ZAXIS,segs=8)
    # Arrow point is flat, as in the concept, with a bright central needle.
    slab(p,[(0,.49),(-.035,.43),(-.011,.44),(0,.415),(.011,.44),(.035,.43)],
         .025,(0,.062,0),METAL_L,'metal')
    p.box((.009,.012,.053),(0,.082,.445),TEAL,'glow')
    chamfer(p,(.08,.065,.06),(0,.062,.038),METAL,'metal',.01)
    p.box((.052,.009,.04),(0,.101,.038),TEAL,'glow')
    for z in (-.085,-.055,-.025):
        p.box((.015,.01,.02),(0,.111,z),TEAL,'glow',rot=(0,-22,0))


BUILDERS = dict(zip(BOUNDS, (health,health_big,armor,armor_big,bullets,shells,cells,kestrel,breaker,lance)))


def build(kind):
    kit.new_scene()
    root = kit.root(kind)
    p = Part(kind,'body',root,(0,0,0))
    BUILDERS[kind](p)
    # Match source envelopes exactly while keeping the root and body at identity.
    lo = [min(v.co[i] for v in p.bm.verts) for i in range(3)]
    hi = [max(v.co[i] for v in p.bm.verts) for i in range(3)]
    target_lo,target_hi = BOUNDS[kind]
    for v in p.bm.verts:
        v.co = [(v.co[i]-lo[i])/(hi[i]-lo[i])*(target_hi[i]-target_lo[i])+target_lo[i]
                for i in range(3)]
    bmesh.ops.recalc_face_normals(p.bm,faces=list(p.bm.faces))
    p.done()
    return root


if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--out-dir', default=str(REPO/'public/assets/models'))
    ap.add_argument('--only', nargs='+', choices=tuple(BOUNDS), metavar='KIND')
    a = ap.parse_args(argv)
    for kind in a.only or BOUNDS:
        out = Path(a.out_dir)/f'{kind}.glb'
        kit.export_glb(build(kind),out)
        print('EXPORTED',out)
