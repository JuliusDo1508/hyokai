"""Spindle: red-violet sea-urchin turret with plum spines and a brass collar; original translation-only rig."""
import argparse
import math
import random
import sys
from pathlib import Path

from mathutils import Vector

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO))
from tools.blender import kit
from tools.blender.kit import Part, hex_rgb as H

K = "spindle"
# Own colour identity: red-violet urchin, deep plum spines, brass collar ring.
URCHIN, DEEP_URCHIN, PLUM, DARK_PLUM = H("8e2a6e"), H("6c1f54"), H("3a1a48"), H("26102f")
BRASS = H("b08a3e")
METAL, JOINT, FROST = H("3b3f47"), H("26282d"), H("dfeef5")
CORAL = H("ff4a3d")
X90 = (90, 0, 0)
# Exact local translations from .placeholder/public/assets/models/spindle.glb.
ARM_JOINTS = ((0, 0, 0.4399999976158142),
              (0.3810511827468872, 0, -0.2199999988079071),
              (-0.3810511827468872, 0, -0.2199999988079071))
CLAW_JOINTS = ((0, -0.6700000166893005, 0.05999999865889549),
               (0.05196152254939079, -0.6700000166893005, -0.029999999329447746),
               (-0.05196152254939079, -0.6700000166893005, -0.029999999329447746))


def direction(a):
    return Vector((math.sin(a), 0, math.cos(a)))


def beam(p, a, b, w, d, color, code="matte"):
    a, b = Vector(a), Vector(b)
    v = b - a
    p.box((w, v.length, d), (a+b)/2, color, code,
          rot=tuple(math.degrees(t) for t in v.to_track_quat("Y", "Z").to_euler()))


def cone(p, a, b, r, color, r2=0.003, code="matte"):
    a, b = Vector(a), Vector(b)
    v = b-a
    p.cyl(r, v.length, (a+b)/2, color, code, r2=r2,
          rot=tuple(math.degrees(t) for t in v.to_track_quat("Y", "Z").to_euler()), segs=10)


def ring(p, radius, y, h, color, thickness=.035, n=16):
    """A real annulus, so no filled disk blocks the underside."""
    verts = []
    rows = []
    for r, yy in ((radius-thickness, y-h/2), (radius, y-h/2),
                  (radius, y+h/2), (radius-thickness, y+h/2)):
        row = [p.bm.verts.new((r*math.sin(i*math.tau/n), yy,
                               r*math.cos(i*math.tau/n))) for i in range(n)]
        rows.append(row)
        verts.extend(row)
    for a, b in zip(rows, rows[1:]+rows[:1]):
        for i in range(n):
            j = (i+1) % n
            p.bm.faces.new((a[i], a[j], b[j], b[i]))
    p._finish(verts, (0, 0, 0), color, "metal", (0, 0, 0), False)


def patch(p, yaw, pitch, radius, color, seed, size=.06):
    """Irregular enamel losses following the spherical shell, with no textures."""
    rng = random.Random(seed)
    normal = Vector((math.cos(pitch)*math.sin(yaw), math.sin(pitch),
                     math.cos(pitch)*math.cos(yaw)))
    tangent = Vector((math.cos(yaw), 0, -math.sin(yaw)))
    bitangent = normal.cross(tangent)
    vv = []
    for i in range(7):
        a = i*math.tau/7
        d = size*rng.uniform(.65, 1.25)
        v = (normal + tangent*math.cos(a)*d/radius + bitangent*math.sin(a)*d/radius).normalized()
        vv.append(p.bm.verts.new(Vector((0, .49, .025))+v*radius))
    p.bm.faces.new(vv)
    p._finish(vv, (0, 0, 0), color, "matte", (0, 0, 0), False)


def body(root):
    p = Part(K, "body", root, (0, 0, 0))
    p.sphere(.345, (0, .49, .025), URCHIN, segs=16, rings=12)
    # Deeper-violet mottling, broad enough to survive the game's high camera.
    for i, (yaw, pitch, size) in enumerate(((-1.0, -.45, .09), (.75, -.57, .095),
            (1.65, .18, .07), (-2.2, .35, .075), (.35, .80, .065),
            (-.46, .20, .046), (2.8, -.50, .085), (0, -.85, .075))):
        patch(p, yaw, pitch, .347, DEEP_URCHIN, i+10, size)
        patch(p, yaw+.035, pitch-.02, .348, PLUM, i+30, size*.34)
    for i in range(19):
        patch(p, i*2.399, math.sin(i*2.1)*.9, .349, DEEP_URCHIN, i+90, .012+(i%3)*.004)
    # Two staggered whorls and a crown: strong urchin outline without a noisy forest.
    for row, (pitch, count, offset, length) in enumerate(((.15, 9, .12, .25),
                                                        (.83, 6, .48, .23),
                                                        (-.58, 7, .40, .17))):
        for i in range(count):
            a = i*math.tau/count+offset
            n = Vector((math.sin(a)*math.cos(pitch), math.sin(pitch),
                        math.cos(a)*math.cos(pitch)))
            # Leave an unobstructed round central eye facing +Z.
            if n.z > .82 and abs(n.x) < .34 and abs(pitch) < .4:
                continue
            center = Vector((0, .49, .025))
            start = center+n*.305
            tip = center+n*(.345+length)
            tip.z = max(-.477, min(.625, tip.z))
            cone(p, start, tip, .056 if row < 2 else .043, PLUM, code="gloss")
            cone(p, start-n*.005, start+n*.039, .062 if row < 2 else .047,
                 DARK_PLUM, r2=.052 if row < 2 else .038)
    cone(p, (0, .80, .025), (0, .9831970930099487, .025), .056, PLUM, code="gloss")
    # Forward rake restores the original depth envelope without hiding the eye.
    cone(p, (.133,.594,.301), (.255,.705,.674), .057, PLUM, code="gloss")
    # Inset metal eye bezel, glossy rim and coral emissive core.
    for r, depth, z, col, code in ((.125, .055, .353, BRASS, "metal"),
            (.108, .058, .382, METAL, "metal"), (.087, .030, .419, JOINT, "gloss")):
        p.cyl(r, depth, (0, .49, z), col, code, rot=X90, segs=16)
    p.sphere(.078, (0, .49, .438), CORAL, "glow", squash=(1, 1, .32), segs=16, rings=10)
    for a in range(0, 360, 60):
        t = math.radians(a)
        p.sphere(.009, (.114*math.sin(t), .49+.114*math.cos(t), .388),
                 BRASS, "metal", segs=8, rings=4)
    # Small frost and barnacles only; silhouette remains mechanical.
    patch(p, -.5, 1.12, .352, FROST, 103, .065)
    for x, y, z, r in ((.19,.72,.218,.031),(.235,.70,.189,.027),
                        (.248,.742,.123,.023),(-.25,.37,.232,.026)):
        p.sphere(r, (x,y,z), DEEP_URCHIN, squash=(1,1,.70), segs=10, rings=6)
        p.sphere(r*.44, (x,y+.003,z+r*.63), PLUM, squash=(1,1,.3), segs=8, rings=4)
    p.cyl(.20,.09,(0,.115,.025),JOINT,"metal",segs=12)
    return p.done()


def collar(body_ob):
    p = Part(K, "collar", body_ob, (0, 0, 0))
    ring(p, .452, .025, .125, BRASS, thickness=.070)
    ring(p, .463, .088, .018, BRASS, thickness=.075)  # top trim: brass reads from the high camera
    ring(p, .463, -.038, .018, JOINT, thickness=.075)
    for i in range(12):
        a = i*math.tau/12
        n = direction(a)
        at = n*.451+Vector((0,.027,0))
        p.box((.11,.075,.027),at,BRASS if i%3==0 else URCHIN,"metal" if i%3==0 else "matte",rot=(0,math.degrees(a),0))
        p.box((.081,.020,.030),n*.456+Vector((0,-.012,0)),CORAL,"glow",rot=(0,math.degrees(a),0))
        p.sphere(.009,n*.471+Vector((0,.051,0)),JOINT,"metal",segs=8,rings=4)
    return p.done()


def limbs(body_ob, collar_ob):
    for i in range(3):
        a = i*math.tau/3
        n = direction(a)
        side = Vector((math.cos(a),0,-math.sin(a)))
        origin = Vector(ARM_JOINTS[i])
        p = Part(K, f"arm_{i}", collar_ob, ARM_JOINTS[i])
        def local(rad,y):
            return n*rad+Vector((0,y,0))-origin
        shoulder, elbow, wrist = local(.338,-.079), local(.458,-.34), local(.45,-.645)
        p.sphere(.059,shoulder,JOINT,"metal",segs=12,rings=6)
        beam(p,shoulder,elbow,.071,.067,URCHIN)
        beam(p,elbow,wrist,.079,.068,URCHIN)
        beam(p,elbow+(wrist-elbow)*.55,wrist,.082,.071,PLUM)
        beam(p,shoulder+Vector((0,-.06,0))+n*.042,elbow+n*.042,.021,.018,BRASS,"metal")
        p.sphere(.057,elbow,METAL,"metal",segs=12,rings=6)
        p.sphere(.036,elbow+n*.036,JOINT,"metal",squash=(1,1,1),segs=10,rings=6)
        p.sphere(.043,wrist,JOINT,"metal",segs=12,rings=6)
        p.done()
        # The claws are body children in the original, despite meeting the arms visually.
        q = Part(K,f"claw_{i}",body_ob,CLAW_JOINTS[i])
        co = Vector(CLAW_JOINTS[i])
        center = n*.45+Vector((0,-.674,0))-co
        q.sphere(.047,center,METAL,"metal",segs=12,rings=6)
        q.box((.070,.042,.065),center,URCHIN,rot=(0,math.degrees(a),0))
        for sign in (-1,1):
            # Broad hooked plate jaws: a chunky silhouette and an open gripping gap.
            outline = ((.027,-.005),(.071,-.014),(.107,-.069),(.092,-.143),
                       (.038,-.206),(.055,-.127),(.056,-.075),(.024,-.042))
            vv = []
            rows = []
            for depth in (-.025,.025):
                row = [q.bm.verts.new(center+side*(sign*x)+Vector((0,y,0))+n*depth)
                       for x,y in outline]
                rows.append(row)
                vv.extend(row)
            q.bm.faces.new(list(reversed(rows[0])))
            q.bm.faces.new(rows[1])
            for j in range(len(outline)):
                k = (j+1)%len(outline)
                q.bm.faces.new((rows[0][j],rows[0][k],rows[1][k],rows[1][j]))
            q._finish(vv,(0,0,0),PLUM,"metal",(0,0,0),False)
            beam(q,center+side*(sign*.060)+Vector((0,-.027,0))+n*.026,
                 center+side*(sign*.084)+Vector((0,-.065,0))+n*.026,
                 .012,.009,BRASS,"metal")
        q.done()


def build():
    kit.new_scene()
    root = kit.root(K)
    b = body(root)
    c = collar(b)
    limbs(b, c)
    return root


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(REPO/"public/assets/models/spindle.glb"))
    args = ap.parse_args(argv)
    kit.export_glb(build(), Path(args.out))
    print("EXPORTED", args.out)
