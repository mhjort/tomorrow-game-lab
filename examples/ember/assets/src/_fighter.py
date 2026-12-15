"""Rig the two portrait-derived meshes in their front T poses."""
from pathlib import Path
import bpy
import bmesh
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


def build(script, forward):
    name = Path(script).stem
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
    align_arms(body, h)
    detail(body)
    elbow_bones(R.rig_biped(body, lm), body)
    # Blend across each hinge, with rigid face, belt, fists and boots. Use
    # identical weights at UV splits so seams stay closed as the joints bend.
    groups = body.vertex_groups
    for vert in body.data.vertices:
        x, depth, z = (body.matrix_world @ vert.co) / h
        side = '.L' if x > 0 else '.R'
        x = abs(x)
        if z > .62 and x > .093:
            if x < .20:
                a,b,t = 'chest','upper_arm'+side,smooth(x,.097,.171)
            elif x < .268:
                a,b,t = 'upper_arm'+side,'elbow'+side,smooth(x,.210,.268)
            elif x < .345:
                a,b,t = 'elbow'+side,'forearm'+side,smooth(x,.268,.298)
            else:
                a,b,t = 'forearm'+side,'hand'+side,smooth(x,.375,.412)
        elif z > .787:
            # The forward edge of the mask reaches below the neck pivot.
            # Bind the chin to the skull and leave the collar on the chest.
            jaw = smooth(-depth,.035,.065)*smooth(x,.066,.042)
            a,b,t = 'chest','head',smooth(z,.815,.874-.020*jaw)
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
