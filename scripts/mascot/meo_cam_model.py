"""Mèo Cam, the WriteBuddy mascot, as a 3D model.

Every part is built from code so the character can be re-rendered or re-posed
without a binary scene file. The cat faces -Y; Z is up; the feet sit at z = 0.
"""
import bpy, math
from mathutils import Vector

TAU = math.tau
HEAD_C = Vector((0, 0, 2.42))
HEAD_R = Vector((1.18, 0.98, 0.98))


def srgb(hex_):
    h = hex_.lstrip("#")
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (*out, 1)


def material(name, color, rough=0.45, coat=0.0, metal=0.0, emit=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = srgb(color)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Coat Weight"].default_value = coat
    b.inputs["Coat Roughness"].default_value = 0.12
    b.inputs["Metallic"].default_value = metal
    if emit:
        b.inputs["Emission Color"].default_value = srgb(color)
        b.inputs["Emission Strength"].default_value = emit
    return m


def fire_material(name, low, high, strength, z0, z1):
    """Glowing material that runs from `low` at height z0 to `high` at z1."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    em = nt.nodes.new("ShaderNodeEmission")
    gloss = nt.nodes.new("ShaderNodeBsdfPrincipled")
    add = nt.nodes.new("ShaderNodeAddShader")
    geo = nt.nodes.new("ShaderNodeNewGeometry")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    rng = nt.nodes.new("ShaderNodeMapRange")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    rng.inputs["From Min"].default_value = z0
    rng.inputs["From Max"].default_value = z1
    ramp.color_ramp.elements[0].color = srgb(low)
    ramp.color_ramp.elements[1].color = srgb(high)
    gloss.inputs["Base Color"].default_value = srgb(high)
    gloss.inputs["Roughness"].default_value = 0.35
    em.inputs["Strength"].default_value = strength
    ln = nt.links.new
    ln(geo.outputs["Position"], sep.inputs[0])
    ln(sep.outputs["Z"], rng.inputs["Value"])
    ln(rng.outputs["Result"], ramp.inputs["Fac"])
    ln(ramp.outputs["Color"], em.inputs["Color"])
    ln(em.outputs[0], add.inputs[0])
    ln(gloss.outputs[0], add.inputs[1])
    ln(add.outputs[0], out.inputs["Surface"])
    return m


def empty(name, loc, parent=None):
    o = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(o)
    o.location = Vector(loc) - (world_of(parent) if parent else Vector())
    o.parent = parent
    return o


def world_of(o):
    v = Vector()
    while o:
        v += o.location
        o = o.parent
    return v


def adopt(o, parent, mat):
    if mat:
        o.data.materials.append(mat)
    if parent:
        o.location = o.location - world_of(parent)
        o.parent = parent
    return o


def ball(name, c, r, mat, parent, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=28, location=c)
    o = bpy.context.object
    o.name = name
    o.scale = r if hasattr(r, "__len__") else (r, r, r)
    o.rotation_euler = rot
    bpy.ops.object.shade_smooth()
    return adopt(o, parent, mat)


def tube(name, pts, radii, mat, parent, cyclic=False, flat=1.0):
    """A smooth rope through world-space points; `radii` tapers it."""
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = 1.0
    cu.bevel_resolution = 6
    cu.resolution_u = 10
    cu.use_fill_caps = True
    sp = cu.splines.new("NURBS")
    sp.points.add(len(pts) - 1)
    base = world_of(parent) if parent else Vector()
    for p, co, r in zip(sp.points, pts, radii):
        p.co = (*(Vector(co) - base), 1)
        p.radius = r
    sp.order_u = 4
    sp.use_cyclic_u = cyclic
    sp.use_endpoint_u = not cyclic
    o = bpy.data.objects.new(name, cu)
    bpy.context.collection.objects.link(o)
    cu.materials.append(mat)
    o.parent = parent
    return o


def set_tube(o, pts):
    base = world_of(o.parent) if o.parent else Vector()
    for p, co in zip(o.data.splines[0].points, pts):
        p.co = (*(Vector(co) - base), 1)


def on_head(x, z, lift=0.0, back=False):
    """Point on the head surface at offset (x, z) from its centre."""
    k = max(0.0, 1 - (x / HEAD_R.x) ** 2 - (z / HEAD_R.z) ** 2)
    y = HEAD_R.y * math.sqrt(k) * (1 if back else -1)
    n = Vector((x / HEAD_R.x ** 2, y / HEAD_R.y ** 2, z / HEAD_R.z ** 2)).normalized()
    return HEAD_C + Vector((x, y, z)) + n * lift


def ear(side, mats, head):
    piv = empty(f"ear{side}", HEAD_C + Vector((side * 0.68, 0.02, 0.58)), head)
    for nm, w, h, d, dy, mat in (("out", 0.62, 0.86, 0.34, 0, mats["fur"]),
                                 ("in", 0.40, 0.60, 0.22, -0.17, mats["pink"])):
        bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=1, radius2=0.22, depth=2, location=(0, 0, 0),
                                        rotation=(0, 0, math.radians(45)))
        o = bpy.context.object
        bpy.ops.object.transform_apply(rotation=True)
        o.scale = (w * 1.25, d * 1.25, h / 2 * 1.25)
        o.location = world_of(piv) + Vector((side * 0.03, dy, h * 0.42))
        o.rotation_euler = (0, side * math.radians(20), 0)
        s = o.modifiers.new("round", "SUBSURF")
        s.levels = s.render_levels = 4
        bpy.ops.object.shade_smooth()
        adopt(o, piv, mat)
    return piv


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    M = {
        "fur": material("fur", "#fb9a45", 0.55),
        "stripe": material("stripe", "#e8590c", 0.55),
        "cream": material("cream", "#fff3e2", 0.55),
        "pink": material("pink", "#f58fb8", 0.5),
        "navy": material("navy", "#14243f", 0.25, 0.6),
        "eye": material("eye", "#0d1830", 0.06, 1.0),
        "white": material("white", "#ffffff", 0.3, emit=0.9),
        "indigo": material("indigo", "#5457ee", 0.22, 0.9),
        "gold": material("gold", "#ffc81f", 0.25, 0.8),
        "red": material("red", "#ef3b3b", 0.25, 0.8),
        "tongue": material("tongue", "#f2607d", 0.4),
        "mouth": material("mouth", "#7a1230", 0.5),
    }
    R = {}
    root = R["root"] = empty("root", (0, 0, 0))
    body = R["body"] = empty("body", (0, 0, 0.05), root)
    head = R["head"] = empty("head", (0, 0, 1.62), body)

    # torso, belly, feet
    ball("torso", (0, 0, 0.92), (0.80, 0.68, 0.92), M["fur"], body)
    ball("belly", (0, -0.21, 0.84), (0.57, 0.52, 0.70), M["cream"], body)
    for s in (-1, 1):
        ball(f"foot{s}", (s * 0.43, -0.34, 0.17), (0.33, 0.44, 0.20), M["cream"], root)
        for k in (-1, 0, 1):
            ball(f"toe{s}{k}", (s * 0.43 + k * 0.155, -0.70, 0.17), (0.095, 0.10, 0.105), M["cream"], root)
        ball(f"thigh{s}", (s * 0.52, -0.04, 0.42), (0.40, 0.48, 0.40), M["fur"], body)
        for z, w in ((1.18, 0.30), (0.92, 0.36)):
            pts = []
            for i in range(6):
                a = math.radians(8 + i * 13)
                k = math.sqrt(max(0, 1 - ((z - 0.92) / 0.92) ** 2))
                pts.append((s * 0.805 * k * math.cos(a - 0.35), -0.685 * k * math.sin(a - 0.35), z - 0.012 * i))
            tube(f"side{s}{z}", pts, [0.012, 0.045, 0.055, 0.05, 0.035, 0.008], M["stripe"], body)

    # head
    ball("skull", HEAD_C, HEAD_R, M["fur"], head)
    for s in (-1, 1):
        ball(f"cheek{s}", HEAD_C + Vector((s * 0.56, -0.24, -0.34)), (0.60, 0.62, 0.50), M["fur"], head)
        ball(f"muzzle{s}", HEAD_C + Vector((s * 0.215, -0.82, -0.36)), (0.30, 0.25, 0.235), M["cream"], head)
        ball(f"blush{s}", HEAD_C + Vector((s * 0.80, -0.655, -0.36)), (0.17, 0.07, 0.105), M["pink"], head,
             (0, 0, s * math.radians(36)))
        for k, zz in enumerate((-0.30, -0.42)):
            a, b = Vector((s * 0.46, -0.99, zz)), Vector((s * (1.08 - k * .05), -0.98, zz + 0.10 - 0.17 * k))
            tube(f"whisker{s}{k}", [HEAD_C + a.lerp(b, i / 4) + Vector((0, 0, 0.03 * math.sin(i / 4 * math.pi))) for i in range(5)],
                 [0.014, 0.013, 0.011, 0.008, 0.003], M["white"], head)
        for k, (zz, ln) in enumerate(((0.10, .20), (-0.12, .17))):
            tube(f"cheekstripe{s}{k}", [on_head(s * (1.165 - ln * i / 4 - abs(zz) * .1), zz + 0.02 * i, 0.0) for i in range(5)],
                 [0.05, 0.05, 0.045, 0.03, 0.006], M["stripe"], head)
    ball("chin", HEAD_C + Vector((0, -0.70, -0.52)), (0.25, 0.24, 0.17), M["cream"], head)
    for x, z0, z1, r in ((0, 0.50, 0.95, 0.085), (-0.27, 0.60, 0.90, 0.07), (0.27, 0.60, 0.90, 0.07)):
        n = 7
        pts = [on_head(x * (1 - .18 * (1 - i / (n - 1))), z0 + (z1 - z0) * i / (n - 1), -0.012) for i in range(n)]
        tube(f"brow{x}", pts, [0.012, r * .8, r, r, r, r * .8, 0.02], M["stripe"], head)
    R["earL"], R["earR"] = ear(-1, M, head), ear(1, M, head)

    # nose and mouths
    ball("nose", HEAD_C + Vector((0, -1.075, -0.235)), (0.105, 0.065, 0.07), M["pink"], head)
    my = -1.075
    R["mouth_smile"] = tube("smile", [HEAD_C + Vector(p) for p in (
        (-0.20, my + .03, -0.40), (-0.15, my, -0.455), (-0.05, my, -0.455), (0, my + .035, -0.375),
        (0.05, my, -0.455), (0.15, my, -0.455), (0.20, my + .03, -0.40))], [0.02] + [0.024] * 5 + [0.02], M["navy"], head)
    op = R["mouth_open"] = empty("mouth_open", HEAD_C + Vector((0, -0.985, -0.44)), head)
    # A ball with its top pressed flat, so the open mouth is a smile and not an "o".
    cav = ball("cavity", HEAD_C + Vector((0, -0.985, -0.42)), (0.235, 0.115, 0.235), M["mouth"], op)
    for v in cav.data.vertices:
        if v.co.z > 0:
            v.co.z *= 0.22
    ball("tongue", HEAD_C + Vector((0, -1.035, -0.565)), (0.135, 0.075, 0.075), M["tongue"], op)
    R["mouth_flat"] = tube("flat", [HEAD_C + Vector(p) for p in (
        (-0.15, my + .01, -0.465), (-0.05, my, -0.432), (0.05, my, -0.432), (0.15, my + .01, -0.465))], [0.022] * 4, M["navy"], head)

    # eyes
    for s, nm in ((-1, "L"), (1, "R")):
        c = on_head(s * 0.455, 0.05)
        e = R["eye" + nm] = empty("eye" + nm, c, head)
        yaw = s * math.radians(22)
        ball("ball" + nm, c + Vector((0, 0.045, 0)), (0.190, 0.10, 0.235), M["eye"], e, (0, 0, yaw))
        ball("hiA" + nm, c + Vector((-0.062, -0.058, 0.092)), (0.062, 0.03, 0.070), M["white"], e, (0, 0, yaw))
        ball("hiB" + nm, c + Vector((0.066, -0.052, -0.095)), (0.030, 0.02, 0.033), M["white"], e, (0, 0, yaw))
        for key, bend in (("happy", 1), ("sleep", -1)):
            pts = [on_head(s * 0.455 + x, 0.04 + bend * (0.10 - 0.20 * (x / .18) ** 2) * .85, 0.012)
                   for x in (-0.18, -0.12, -0.05, 0.05, 0.12, 0.18)]
            R[key + nm] = tube(key + nm, pts, [0.03, 0.036, 0.04, 0.04, 0.036, 0.03], M["navy"], head)
        # The inner end sits lower than the outer end, which reads as a frown.
        R["frown" + nm] = tube("frown" + nm, [on_head(s * (0.27 + 0.36 * i / 4), 0.415 + 0.11 * i / 4, 0.03) for i in range(5)],
                               [0.03, 0.045, 0.05, 0.045, 0.025], M["stripe"], head)

    # glasses: rounded squares that follow the face
    for s in (-1, 1):
        cx, w, h, rr = s * 0.465, 0.335, 0.315, 0.17
        pts = []
        for qx, qz, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
            for d in (0, 30, 60, 90):
                a = math.radians(a0 + d)
                x, z = cx + qx * (w - rr) + rr * math.cos(a), 0.04 + qz * (h - rr) + rr * math.sin(a)
                p = on_head(x, z, 0)
                pts.append((p.x, min(p.y, -0.60) - 0.135, p.z))
        tube(f"rim{s}", pts, [0.050] * len(pts), M["indigo"], head, cyclic=True)
        tube(f"temple{s}", [HEAD_C + Vector((s * x, y, .08)) for x, y in ((0.80, -0.75), (0.98, -0.66), (1.13, -0.42), (1.17, -0.1))],
             [0.045] * 4, M["indigo"], head)
    tube("bridge", [HEAD_C + Vector((x, -1.10 - .02 * (1 - abs(x) / .14), 0.075)) for x in (-0.14, -0.05, 0.05, 0.14)], [0.045] * 4, M["indigo"], head)

    # collar and W tag
    bpy.ops.mesh.primitive_torus_add(major_radius=0.62, minor_radius=0.105, major_segments=64, minor_segments=20, location=(0, -0.02, 1.60))
    col = bpy.context.object
    col.scale = (1, 0.93, 1)
    bpy.ops.object.shade_smooth()
    adopt(col, body, M["indigo"])
    tag = R["tag"] = empty("tag", (0, -0.66, 1.55), body)
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=0.235, depth=0.075, location=(0, -0.76, 1.32), rotation=(math.radians(90), 0, 0))
    disc = bpy.context.object
    bv = disc.modifiers.new("soft", "BEVEL")
    bv.width, bv.segments = 0.03, 5
    bpy.ops.object.shade_smooth()
    adopt(disc, tag, M["gold"])
    w = [(-0.125, 0.085), (-0.068, -0.085), (0, 0.045), (0.068, -0.085), (0.125, 0.085)]
    for (x0, z0), (x1, z1) in zip(w, w[1:]):
        tube("w", [(x0 + (x1 - x0) * i / 3, -0.805, 1.32 + z0 + (z1 - z0) * i / 3) for i in range(4)], [0.024] * 4, M["navy"], tag)

    # arms: pivot at the shoulder, hanging straight down at rest
    for s, nm in ((-1, "L"), (1, "R")):
        sh = Vector((s * 0.66, -0.12, 1.34))
        a = R["arm" + nm] = empty("arm" + nm, sh, body)
        tube("limb" + nm, [sh + Vector((0, 0, -0.02 - 0.72 * i / 5)) for i in range(6)], [0.19, 0.205, 0.20, 0.195, 0.19, 0.17], M["fur"], a)
        ball("shoulder" + nm, sh, 0.19, M["fur"], a)
        ball("paw" + nm, sh + Vector((0, -0.02, -0.76)), (0.225, 0.215, 0.21), M["cream"], a)
        for zz in (-0.28, -0.46):
            bpy.ops.mesh.primitive_torus_add(major_radius=0.172, minor_radius=0.04, location=sh + Vector((0, 0, zz)))
            bpy.ops.object.shade_smooth()
            adopt(bpy.context.object, a, M["stripe"])

    # red marking pen, held in the right-hand paw of the picture
    ps = world_of(R["armR"]) + Vector((0, -0.24, -0.76))
    pen = R["pen"] = empty("pen", ps, R["armR"])
    for nm, z, r, d, mat in (("barrel", 0.10, 0.085, 0.80, "red"), ("cap", 0.56, 0.092, 0.16, "navy")):
        bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=r, depth=d, location=ps + Vector((0, 0, z)))
        o = bpy.context.object
        b = o.modifiers.new("soft", "BEVEL")
        b.width, b.segments = 0.025, 4
        bpy.ops.object.shade_smooth()
        adopt(o, pen, M[mat])
    bpy.ops.mesh.primitive_cone_add(vertices=40, radius1=0.018, radius2=0.08, depth=0.20, location=ps + Vector((0, 0, -0.40)))
    bpy.ops.object.shade_smooth()
    adopt(bpy.context.object, pen, M["navy"])

    # tail
    R["tail"] = tube("tail", [(0, 0, 0)] * 7, [0.13, 0.15, 0.155, 0.155, 0.155, 0.15, 0.10], M["fur"], body)
    R["tailtip"] = ball("tailtip", (0, 0, 0), 0.165, M["stripe"], body)
    R["M"] = M
    return R


def star(name, r, mat, parent):
    pts = [(math.sin(i * math.pi / 5) * r * (1 if i % 2 == 0 else 0.5), 0, math.cos(i * math.pi / 5) * r * (1 if i % 2 == 0 else 0.5)) for i in range(10)]
    me = bpy.data.meshes.new(name)
    me.from_pydata(pts, [], [list(range(10))])
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    s = o.modifiers.new("thick", "SOLIDIFY")
    s.thickness, s.offset = 0.10, 0
    b = o.modifiers.new("soft", "BEVEL")
    b.width, b.segments = 0.03, 4
    me.materials.append(mat)
    o.parent = parent
    return o
