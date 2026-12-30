"""Render Mèo Cam: python meo_cam_render.py STATE OUT_DIR --size 384 --frames 0,3,6 --samples 48"""
import argparse, math, os, sys
import bpy
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import meo_cam_model as mc

TAU = math.tau
LOOP = 30  # frames in every loop, played at 15 fps
rad = math.radians


def ease(x):
    x = min(1, max(0, x))
    return x * x * (3 - 2 * x)


def bump(t, start, length):
    """0 → 1 → 0 between start and start+length of the loop."""
    k = (t - start) / length
    return math.sin(math.pi * k) ** 2 if 0 < k < 1 else 0.0


def pose(R, state, t):
    """Set every joint for time t in [0, 1). Uses only whole cycles, so loops close."""
    s1, c1, s2 = math.sin(TAU * t), math.cos(TAU * t), math.sin(2 * TAU * t)
    show = {"mouth_smile"}
    eyes, blink, lift = "open", 0.0, 0.0
    sq = 1 + 0.012 * s1
    head = [0, 0, 0]
    al, ar = [0, rad(16), 0], [0, rad(-16), 0]
    reach = [1, 1]
    pen, penrot, ears = False, (0, 0, 0), [rad(5) * bump(t, .55, .12), 0]
    wag, look = s1, 0.0

    if state == "neutral":
        blink = max(bump(t, .18, .11), bump(t, .30, .11))
        head = [rad(1.5) * s1, rad(2.5) * s1, rad(4) * c1]
        al, ar = [rad(-6), rad(14 + 2 * s1), 0], [rad(-6), rad(-14 - 2 * s1), 0]
    elif state == "cheer":
        hop = abs(math.sin(TAU * t))
        lift = 0.46 * hop
        sq = 0.90 + 0.15 * ease(hop * 2.2)
        eyes = "happy"
        show = {"mouth_open"}
        head = [rad(-5) * hop, rad(5) * s1, 0]
        al, ar = [rad(-10), rad(122 + 14 * hop), 0], [rad(-10), rad(-122 - 14 * hop), 0]
        reach = [1.32, 1.32]
        ears = [rad(-9) * hop, rad(9) * hop]
        wag = s2
    elif state == "point":
        blink = bump(t, .62, .11)
        show = {"mouth_open"} if s2 > -0.2 else {"mouth_smile"}
        head = [0, rad(-5 + 2 * s1), rad(-7)]
        al = [rad(-8), rad(38), 0]
        ar = [rad(-22), rad(-118 - 8 * s2), 0]
        reach = [1, 1.28]
        pen, penrot = True, (0, rad(168 + 6 * s2), 0)
    elif state == "strict":
        show = {"mouth_flat", "frownL", "frownR"}
        tap = bump(t, .10, .16) + bump(t, .30, .16)
        blink = .26 + .74 * bump(t, .74, .12)
        head = [rad(4), rad(4), rad(6) * s1]
        al = [rad(-20), rad(52), rad(60)]
        ar = [rad(-58 - 16 * tap), rad(-26), rad(-20)]
        pen, penrot = True, (rad(38), rad(8), 0)
    elif state == "sleep":
        eyes = "sleep"
        sq = 1 + 0.022 * s1
        head = [rad(11 + 2.5 * s1), rad(9), 0]
        al, ar = [rad(-24), rad(8), 0], [rad(-24), rad(-8), 0]
        ears = [rad(-7), rad(7)]
        wag = 0.35 * s1
    elif state == "fire":
        lift = 0.05 * abs(s2)
        sq = 1 + 0.025 * s2
        blink = bump(t, .47, .10)
        show = {"mouth_open", "frownL", "frownR"}
        head = [rad(-3), rad(3) * s1, 0]
        al, ar = [rad(-18), rad(42 + 5 * s2), rad(30)], [rad(-18), rad(-126 - 8 * s2), 0]
        reach = [1, 1.34]
        wag = s2

    R["root"].location.z = lift
    R["body"].scale = (1 / math.sqrt(sq), 1 / math.sqrt(sq), sq)
    R["head"].rotation_euler = head
    R["armL"].rotation_euler, R["armR"].rotation_euler = al, ar
    R["armL"].scale.z, R["armR"].scale.z = reach
    R["head"].scale = (1.07,) * 3
    R["earL"].rotation_euler.y, R["earR"].rotation_euler.y = ears
    R["tag"].rotation_euler = (0, rad(5) * math.sin(TAU * t - .7), 0)
    for k in ("mouth_smile", "mouth_open", "mouth_flat", "frownL", "frownR"):
        hide(R[k], k not in show)
    shut = eyes == "open" and blink > 0.8
    for n in "LR":
        hide(R["eye" + n], eyes != "open" or shut)
        hide(R["happy" + n], eyes != "happy")
        hide(R["sleep" + n], not (eyes == "sleep" or shut))
        R["eye" + n].scale = (1, 1, 1 - .92 * min(blink, .8))
    hide(R["pen"], not pen)
    R["pen"].rotation_euler = penrot

    pts = [Vector((0.30, 0.52, 0.35 + lift))]
    for i in range(1, 7):
        k = i / 6
        a = rad(8 + 78 * k) + rad(15) * wag * k
        pts.append(pts[-1] + Vector((math.cos(a) * .29, 0.02, math.sin(a) * .29)))
    mc.set_tube(R["tail"], pts)
    R["tailtip"].location = pts[-1] - mc.world_of(R["body"])


def hide(o, flag):
    o.hide_render = flag
    for c in o.children:
        hide(c, flag)


class Flames:
    """Three nested sheets of flame behind the cat, each a fan of pointed, swaying tongues."""
    # base x, tip x, tip height, thickness
    TONGUES = ((0.0, 0.10, 6.05, 1.00), (-0.45, -0.95, 5.30, .86), (0.50, 1.10, 5.05, .86), (-0.85, -1.85, 4.45, .78),
               (0.90, 1.95, 4.05, .78), (-1.10, -2.35, 3.05, .62), (1.12, 2.40, 2.75, .62))
    LAYERS = (  # name, width, height, thickness, depth, colours low/high, glow
        ("outer", 1.00, 1.00, 1.00, 1.60, "#ff7a00", "#e01600", .92),
        ("mid", .84, .85, .90, 1.05, "#ffb70f", "#ff5a00", 1.0),
        ("inner", .66, .69, .78, 0.62, "#fff0a0", "#ffbe00", 1.05),
    )
    N = 11

    def __init__(self):
        self.items = []
        for li, (nm, wide, high, thick, y, lo, hi, glow) in enumerate(self.LAYERS):
            mat = mc.fire_material(nm, lo, hi, glow, .4, 5.2 * high)
            for i, (x0, x1, z1, r) in enumerate(self.TONGUES):
                o = mc.tube(f"{nm}{i}", [(0, 0, 0)] * self.N, [.1] * self.N, mat, None)
                self.items.append((o, x0 * wide, x1 * wide, z1 * high, r * thick * .92, y + .05 * (i % 3), li * 1.9 + i * 2.4))
        spark = mc.fire_material("spark", "#ffc21a", "#ff5a00", 1.2, 0, 5)
        self.sparks = [mc.ball(f"spark{i}", (0, 0, 0), 0.05, spark, None) for i in range(14)]

    def update(self, t):
        for o, x0, x1, z1, r, y, ph in self.items:
            top = z1 * (1 + .09 * math.sin(TAU * t * 2 + ph) + .045 * math.sin(TAU * t * 3 + ph * 1.7))
            pts = []
            for j, p in enumerate(o.data.splines[0].points):
                k = j / (self.N - 1)
                # Bow outwards first, then curl back up like a licking flame.
                x = x0 + (x1 - x0) * math.sin(math.pi / 2 * min(1, k * 1.35)) - (x1 - x0) * .22 * max(0, k - .55) / .45
                x += .30 * k ** 1.4 * math.sin(TAU * (t * 2 - k * .85) + ph)
                pts.append((x, y, .55 + (top - .55) * k))
                body = (.80 + .55 * math.sin(math.pi * min(1, k * 1.5)) * .5) * (1 - k) ** .78
                p.radius = max(.004, r * body * (1 + .10 * math.sin(TAU * (t * 2 - k * 1.5) + ph) * k * (1 - k) * 4))
            mc.set_tube(o, pts)
        for i, sp in enumerate(self.sparks):
            k = (t + i * 5 / 14) % 1
            side = -1 if i % 2 else 1
            x = side * (1.35 + 1.0 * ((i * .37) % 1)) * (1 - .15 * k) + .14 * math.sin(TAU * (t + i * .21))
            sp.location = (x, -.2 + .5 * ((i * .61) % 1), .9 + 5.0 * k)
            r = .10 * math.sin(math.pi * k) ** .7 * (.55 + .7 * ((i * .73) % 1))
            sp.scale = (max(r, .001) * .8, max(r, .001) * .8, max(r, .001) * 1.25)


class Extras:
    """Stars around the cheering cat and the Zs over the sleeping one."""
    def __init__(self, R, state):
        self.state, self.items = state, []
        if state == "cheer":
            gold = R["M"]["gold"]
            self.items = [mc.star(f"star{i}", .21 if i % 2 else .27, gold, None) for i in range(5)]
        if state == "sleep":
            m = mc.material("zed", "#8b93ff", .3, emit=.25)
            for i in range(3):
                e = mc.empty(f"z{i}", (0, 0, 0))
                p = [(-.13, 0, .14), (.13, 0, .14), (-.13, 0, -.14), (.13, 0, -.14)]
                for a, b in zip(p, p[1:]):
                    a, b = Vector(a), Vector(b)
                    mc.tube("zs", [a.lerp(b, j / 3) for j in range(4)], [.04] * 4, m, e)
                self.items.append(e)

    def update(self, t):
        for i, o in enumerate(self.items):
            if self.state == "cheer":
                a = rad((-62, -34, 38, 64, 4)[i])
                w = .5 + .5 * math.sin(TAU * (t * 2 + i * .23))
                d = (2.05, 2.42, 2.42, 2.05, 2.0)[i] + .10 * w
                o.location = (math.sin(a) * d * .92, .45, 2.05 + math.cos(a) * d)
                o.rotation_euler = (0, rad(18) * math.sin(TAU * (t + i * .2)), 0)
                o.scale = (.62 + .48 * w,) * 3
            else:
                k = (t + i / 3) % 1
                o.location = (1.42 + .50 * k + .08 * math.sin(TAU * (k + .2)), -.4, 2.95 + 1.15 * k)
                o.scale = (max(.001, (.55 + .75 * k) * math.sin(math.pi * k) ** .5),) * 3


def light(name, loc, size, power, color, aim=(0, 0, 1.6)):
    l = bpy.data.lights.new(name, "AREA")
    l.size, l.energy, l.color = size, power, color
    o = bpy.data.objects.new(name, l)
    bpy.context.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (Vector(aim) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()


def stage(state, size, samples, threads):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = samples
    sc.cycles.use_adaptive_sampling = True
    sc.cycles.adaptive_threshold = .03
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 2
    sc.cycles.denoising_quality = "FAST"
    sc.cycles.caustics_reflective = sc.cycles.caustics_refractive = False
    sc.render.use_persistent_data = True
    sc.render.film_transparent = True
    sc.render.resolution_x = sc.render.resolution_y = size
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGBA"
    sc.view_settings.view_transform = "Standard"
    sc.render.threads_mode, sc.render.threads = "FIXED", threads
    w = bpy.data.worlds.new("w")
    sc.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (.82, .87, 1, 1)
    bg.inputs[1].default_value = .42
    light("key", (-3.6, -5.2, 6.2), 3.2, 420, (1, .95, .88))
    light("fill", (4.6, -4.2, 2.6), 4.0, 130, (.86, .90, 1))
    light("rim", (2.6, 4.4, 5.0), 2.4, 420, (1, .82, .62) if state != "sleep" else (.72, .78, 1))
    cam = bpy.data.cameras.new("cam")
    cam.lens = 85
    o = bpy.data.objects.new("cam", cam)
    bpy.context.collection.objects.link(o)
    aim, dist = {"cheer": ((0, 0, 2.30), 13.8), "fire": ((0, 0, 3.12), 17.6), "flame": ((0, 0, 3.12), 17.6), "point": ((.12, 0, 1.98), 11.6),
                 "sleep": ((.16, 0, 2.05), 12.0)}.get(state, ((.06, 0, 1.98), 11.4))
    o.location = Vector(aim) + Vector((0, -dist, dist * .10))
    o.rotation_euler = (Vector(aim) - o.location).to_track_quat("-Z", "Y").to_euler()
    sc.camera = o


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("state", help="neutral, cheer, point, strict, sleep, fire or flame")
    ap.add_argument("out")
    ap.add_argument("--size", type=int, default=340)
    ap.add_argument("--frames", default="all")
    ap.add_argument("--samples", type=int, default=12)
    ap.add_argument("--threads", type=int, default=2)
    a = ap.parse_args()
    R = mc.build()
    stage(a.state, a.size, a.samples, a.threads)
    fire = Flames() if a.state in ("fire", "flame") else None
    extras = Extras(R, a.state)
    frames = range(LOOP) if a.frames == "all" else [int(f) for f in a.frames.split(",")]
    os.makedirs(a.out, exist_ok=True)
    for f in frames:
        t = f / LOOP
        pose(R, a.state, t)
        extras.update(t)
        if a.state == "flame":
            hide(R["root"], True)
        if fire:
            fire.update(t)
        bpy.context.scene.render.filepath = os.path.join(a.out, f"{a.state}-{f:03d}.png")
        bpy.ops.render.render(write_still=True)


main()
