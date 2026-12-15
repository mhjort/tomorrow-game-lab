"""Fit eyelids, eyes and the stitched veil edge to each head before skinning."""
import math
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import lab_bpy as L


def detail(body):
    mesh = body.data
    surface = BVHTree.FromPolygons([v.co for v in mesh.vertices],
                                   [p.vertices[:] for p in mesh.polygons])
    ren = body.name == "ren"
    height = 1.704 if ren else 1.709
    half_span = .036 if ren else .035
    verts, faces, slots = [], [], []
    materials = [
        L.material("Sclera", (.38, .30, .23, 1), .68),
        L.material("Iris", (.046, .022, .012, 1), .52),
        L.material("Lash", (.006, .003, .004, 1), .89),
        L.material("Catchlight", (.9, .8, .66, 1), .15, emission=(1, .9, .75, 1)),
        L.material("Hem", (.026, .021, .026, 1), .76),
        L.material("Hem thread", (.114, .044, .034, 1) if ren else (.025, .097, .12, 1)),
    ]

    def patch(cols, rows, material, coords):
        for j in range(rows+1):
            for i in range(cols+1):
                x, z, relief = coords(i/cols, j/rows)
                p = surface.ray_cast(Vector((x, -1, z)), Vector((0, 1, 0)))[0]
                idx = len(verts)
                verts.append((x, p.y-relief, z))
                if i and j:
                    faces.append((idx-cols-2, idx-cols-1, idx, idx-1))
                    slots.append(material)

    for sign in (-1, 1):
        def eye(t, s, depth):
            x = sign*half_span + t*.015
            arc = max(0, 1-t*t)
            z = height + sign*t*.0021 + arc*(s-.5)*.0074
            return x, z, .0014 + depth + arc*.0014

        patch(20, 4, 0, lambda u,v: eye(1.98*u-.99, v, 0))
        for material, radius, depth in [(1,.41,.00045),(2,.23,.00085),(3,.078,.0012)]:
            def iris(u, v):
                t = (u*2-1)*radius
                s = math.sqrt(max(0, radius*radius-t*t))*(v*2-1)
                return eye(t - (.12 if material == 3 else 0),
                           .52+s*(1.04 if material == 1 else 1.4)+(.19 if material == 3 else 0), depth)
            patch(16, 4, material, iris)
        patch(20, 2, 2, lambda u,v: eye(u*1.98-.99, .94+.28*v, .00095))
        patch(18, 2, 2, lambda u,v: (sign*half_span+u*.036-.018,
              height+.008+.006*sign*(u*2-1)+(.002+v*.005)*math.sin(u*math.pi), .002))

    def seam(u, v):
        x = (u-.5)*.139
        z = height-.015-.015*math.sin(abs(x)*21)**1.4
        return x, z+v*.003, .001+.0015*math.sin(v*math.pi)
    patch(56, 4, 4, seam)
    for i in range(24):
        def thread(u, v):
            x,z,y = seam((i+.6*u)/24, .33+.27*v)
            return x,z,y+.0004
        patch(2, 1, 5, thread)

    geo = bpy.data.meshes.new("Face")
    geo.from_pydata(verts, [], faces)
    for mat in materials:
        geo.materials.append(mat)
    for p, slot in zip(geo.polygons, slots):
        p.material_index = slot
        p.use_smooth = True
    obj = bpy.data.objects.new("Face", geo)
    bpy.context.collection.objects.link(obj)
    L.join([body, obj], body.name)
