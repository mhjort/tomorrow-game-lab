"""Rig the portrait-derived meshes in their front T poses."""
import math
from pathlib import Path
import bpy
import bmesh
import numpy as np
import lab_bpy as L
import lab_rig as R
from _face import detail

def smooth(x, start, end):
    t = min(1, max(0, (x-start)/(end-start)))
    return t*t*(3-2*t)

def align_arms(body, h):
    # The generated upper arms sweep behind the plane of the T pose. Place
    # their measured centres on the same line as the runtime arm solver.
    ren = body.name == "ren"
    profile = [(.12, .031), (.19, .033), (.23, .039),
               (.26, .049 if ren else .041), (.29, .040 if ren else .038),
               (.34, .033), (.39, .020), (.43, .002 if ren else .012)]
    bm = bmesh.new()
    bm.from_mesh(body.data)
    # Weld coincident vertices at UV islands before smoothing across seams.
    arm = [v for v in bm.verts if .19 < abs(v.co.x)/h < .32 and v.co.z/h > .67]
    bmesh.ops.remove_doubles(bm, verts=arm, dist=.0001)
    # Soften the faceted skin while preserving the rim of the bracer.
    skin = [v for v in bm.verts if .222 < abs(v.co.x)/h < .281 and v.co.z/h > .68]
    for _ in range(2):
        bmesh.ops.smooth_vert(bm, verts=skin, factor=.28, use_axis_x=True,
                              use_axis_y=True, use_axis_z=True)
    for v in bm.verts:
        x = abs(v.co.x)/h
        if x < .09 or v.co.z/h < .65:
            continue
        depth = profile[0][1]
        for (start, a), (end, b) in zip(profile, profile[1:]):
            depth += (b-a)*smooth(x, start, end)
        v.co.y -= depth*h*smooth(x,.09,.169)*smooth(v.co.z/h,.65,.71)
        v.co.z += h*(.004 if ren else -.009)*smooth(x,.21,.24)*smooth(x,.43,.39)
    bm.normal_update()
    bm.to_mesh(body.data)
    bm.free()
    body.data.update()


def elbow_bones(rig, body):
    # A halfway rotation at the joint avoids the loss of volume from mixing
    # two opposing skin matrices directly at a tightly flexed elbow.
    L.select_only(rig)
    bpy.ops.object.mode_set(mode='EDIT')
    for side in ['.L','.R']:
        bones = rig.data.edit_bones
        upper = bones['upper_arm'+side]
        joint = bones.new('elbow'+side)
        joint.parent = upper
        joint.head = upper.tail
        joint.tail = joint.head + upper.vector.normalized()*.04
    bpy.ops.object.mode_set(mode='OBJECT')
    for side in ['.L','.R']:
        body.vertex_groups.new(name='elbow'+side)


def nape(y, z):
    """Signed height above Aya's scarf edge, which runs low under the chin and high at the nape."""
    return z - (.831 + .33*y)


def aya_shape(body, h):
    """Fit the sculpt to the rig. Returns each vertex's height above the scarf edge, measured first."""
    # The bun adds height above the skull. Raise the shoulder line and
    # centre the sleeves on the arm solver without stretching the face.
    edge = []
    for vert in body.data.vertices:
        v = vert.co
        x, z = abs(v.x)/h, v.z/h
        above = nape(v.y/h, z) if x < .09 else -1
        edge.append(above)
        sleeve = smooth(x,.075,.15)*smooth(z,.65,.71)
        v.y -= .021*h*sleeve
        v.x *= 1+.045*sleeve
        v.z += h*(.022*smooth(z,.55,.74)-.014*smooth(x,.13,.39)*sleeve)
        # Lift the jaw clear of the scarf so that a little throat shows.
        v.z += .009*h*smooth(above,-.004,.012)
        # The generated gauntlets are wider than her face. Shrink them about the wrist.
        x = abs(v.x)/h
        if sleeve and x > .36:
            scale = 1-.14*smooth(x,.362,.394)
            v.y *= scale
            v.z = h*.765+(v.z-h*.765)*scale
            if x > .386:
                v.x = math.copysign(h*(.386+(x-.386)*.86), v.x)
        # Slim the upper sleeve, then bring the whole arm in and down. The sculpt's
        # square T-pose shoulders look too broad for her waist once the arms drop.
        x = abs(v.x)/h
        slim = 1-.12*smooth(x,.085,.12)*smooth(x,.25,.19)*sleeve
        v.y *= slim
        v.z = h*.772+(v.z-h*.772)*slim
        arm = smooth(z,.65,.71)
        v.x -= math.copysign(.018*h*smooth(x,.055,.115)*arm, v.x)
        v.z -= .012*h*smooth(x,.045,.11)*arm
    body.data.update()
    return edge


def matte(body):
    """Her generated roughness is a flat .25, which reads as wet plastic beside Ren and Sora (.85-.95)."""
    nodes = body.data.materials[0].node_tree.nodes
    images = {n.image.name.split('_')[0]: n.image for n in nodes if n.type == 'TEX_IMAGE'}
    color, orm = images['Color'], images['ORM']
    def read(img):
        px = np.empty(img.size[0]*img.size[1]*4, dtype=np.float32)
        img.pixels.foreach_get(px)
        return px.reshape(-1, 4)
    rgb, out = read(color)[:, :3], read(orm)
    high, low = rgb.max(1), rgb.min(1)
    # Dyed cloth and leather are dark or saturated. Skin and hair are neither.
    cloth = np.clip(((high-low)/np.maximum(high, .01)-.42)/.2, 0, 1)
    cloth = np.maximum(cloth, np.clip((.42-high)/.15, 0, 1))
    out[:, 1] = np.clip(.64+.22*cloth+(out[:, 1]-.25)*.6, 0, 1)
    orm.pixels.foreach_set(out.ravel())
    orm.update()
    orm.pack()


def rebuild_normals(body):
    """Reshaping leaves the imported normals stale. Average each corner over the faces it meets,
    ignoring UV seams and splitting at sharp folds."""
    mesh = body.data
    around = {}
    def key(i):
        return tuple(round(c, 5) for c in mesh.vertices[i].co)
    for poly in mesh.polygons:
        for i in poly.vertices:
            around.setdefault(key(i), []).append(poly)
    normals = []
    for poly in mesh.polygons:
        for i in poly.vertices:
            total = poly.normal*poly.area
            for other in around[key(i)]:
                if other.index != poly.index and other.normal.dot(poly.normal) > .35:
                    total = total+other.normal*other.area
            normals.append(total.normalized() if total.length > 1e-12 else poly.normal)
    mesh.normals_split_custom_set(normals)


def aya_spine(rig, body, h):
    # Split the hips-to-chest segment without moving the limb pivots.
    L.select_only(rig)
    bpy.ops.object.mode_set(mode='EDIT')
    bones = rig.data.edit_bones
    hips, chest = bones['hips'], bones['chest']
    chest.use_connect = False
    hips.tail = hips.head.lerp(chest.head, .5)
    spine = bones.new('spine')
    spine.head, spine.tail = hips.tail, chest.head
    spine.parent = hips
    spine.use_connect = True
    chest.parent = spine
    chest.use_connect = True
    # The neck carries the scarf between the collarbones and the skull base.
    head = bones['head']
    head.use_connect = False
    neck = bones.new('neck')
    neck.head = (0, .012*h, .815*h)
    neck.tail = head.head
    neck.parent = chest
    head.parent = neck
    # Halfway joints keep the shoulders round as the arms drop from the T pose.
    for side in ['.L','.R']:
        upper = bones['upper_arm'+side]
        joint = bones.new('deltoid'+side)
        joint.parent = upper.parent
        joint.head = upper.head
        joint.tail = joint.head + upper.vector.normalized()*.04
    bpy.ops.object.mode_set(mode='OBJECT')
    for name in ['spine','neck','deltoid.L','deltoid.R']:
        body.vertex_groups.new(name=name)


def build(script, forward):
    name = Path(script).stem
    aya = name == 'aya'
    L.reset_scene()
    body = L.import_glb(f'assets/generated/{name}-body.glb', name, forward=forward,
                        height=1.84, max_texture=2048, pbr=True)
    # The long overlapping tabard hides the anatomical hip in a silhouette scan.
    # Measure arms from the T pose and place leg pivots behind the armor.
    lm = R.biped_landmarks(body)
    h = lm['head_top'].z
    lm['hips'] = (0,0,.525*h)
    lm['chest'] = (0,0,.665*h)
    lm['neck'] = (0,0,.862*h)
    for side, sign in [('L',1),('R',-1)]:
        def point(x,z,y=0):
            return (x*sign*h,y*h,z*h)
        lm['hip.'+side] = point(.058,.516)
        lm['knee.'+side] = point(.087,.268,-.012)
        lm['ankle.'+side] = point(.108,.065,.01)
        lm['toe.'+side] = point(.112,.024,-.087)
        lm['shoulder.'+side] = point(.125,.775)
        lm['elbow.'+side] = point(.268,.765)
        lm['wrist.'+side] = point(.396,.76)
    if aya:
        edge = aya_shape(body, h)
        matte(body)
        rebuild_normals(body)
        lm['neck'] = (0,.004*h,.893*h)
        for side, sign in [('L',1),('R',-1)]:
            # Her elbow creases just above the bracer. Her wrist is the gap below the hand plate.
            lm['shoulder.'+side] = (.094*sign*h,0,.763*h)
            lm['elbow.'+side] = (.236*sign*h,0,.7545*h)
            lm['wrist.'+side] = (.368*sign*h,0,.753*h)
    else:
        align_arms(body, h)
        detail(body)
    rig = R.rig_biped(body, lm)
    elbow_bones(rig, body)
    if aya:
        aya_spine(rig, body, h)
    # Blend across each hinge, with rigid face, belt, fists and boots. Use
    # identical weights at UV splits so seams stay closed as the joints bend.
    groups = body.vertex_groups
    for vert in body.data.vertices:
        x, depth, z = (body.matrix_world @ vert.co) / h
        side = '.L' if x > 0 else '.R'
        x = abs(x)
        if aya and z > .62 and x > .068:
            if x < .1:
                # The ribs below the armpit stay with the chest.
                a,b,t = 'chest','deltoid'+side,smooth(x,.068,.1)*smooth(z,.69,.725)
            elif x < .172:
                a,b,t = 'deltoid'+side,'upper_arm'+side,smooth(x,.1,.14)
            elif x < .232:
                a,b,t = 'upper_arm'+side,'elbow'+side,smooth(x,.194,.232)
            elif x < .312:
                a,b,t = 'elbow'+side,'forearm'+side,smooth(x,.232,.256)
            else:
                a,b,t = 'forearm'+side,'hand'+side,smooth(x,.352,.376)
        elif z > .62 and x > .093:
            if x < .20:
                a,b,t = 'chest','upper_arm'+side,smooth(x,.097,.171)
            elif x < .268:
                a,b,t = 'upper_arm'+side,'elbow'+side,smooth(x,.210,.268)
            elif x < .345:
                a,b,t = 'elbow'+side,'forearm'+side,smooth(x,.268,.298)
            else:
                a,b,t = 'forearm'+side,'hand'+side,smooth(x,.375,.412)
        elif aya and z > .787:
            above = edge[vert.index]
            if above < -.004:
                a,b,t = 'chest','neck',smooth(above,-.036,-.004)
            else:
                a,b,t = 'neck','head',smooth(above,-.004,.012)
        elif z > .787:
            # The forward edge of the mask reaches below the neck pivot.
            # Bind the chin to the skull and leave the collar on the chest.
            jaw = smooth(-depth,.035,.065)*smooth(x,.066,.042)
            a,b,t = 'chest','head',smooth(z,.815,.874-.020*jaw)
        elif aya and z > .56:
            if z < .625:
                a,b,t = 'hips','spine',smooth(z,.56,.625)
            else:
                a,b,t = 'spine','chest',smooth(z,.625,.719)
        elif z > .56:
            a,b,t = 'hips','chest',smooth(z,.597,.734)
        elif z > .36:
            a,b,t = 'hips','thigh'+side,smooth(z,.554,.448)*smooth(x,.004,.046)
        elif z > .15:
            a,b,t = 'thigh'+side,'shin'+side,smooth(z,.303,.231)
        else:
            a,b,t = 'shin'+side,'foot'+side,smooth(z,.092,.04)
        for idx in [g.group for g in vert.groups]:
            groups[idx].remove([vert.index])
        if t < 1:
            groups[a].add([vert.index],1-t,'REPLACE')
        if t > 0:
            groups[b].add([vert.index],t,'REPLACE')
    L.finish(script, L.load_style())
