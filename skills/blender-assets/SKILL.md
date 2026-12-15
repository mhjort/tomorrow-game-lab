---
name: blender-assets
description: Create game-ready 3D assets by writing Python scripts that run in headless Blender, exporting GLB for three.js with physics collider tags for Rapier and preview renders for review. Use when a web game needs 3D models, levels, props or characters built procedurally (no hand modelling), or when generating key-art/preview renders with Blender.
---

# blender-assets

Every asset is a **Python script** (`assets/src/<name>.py`) that rebuilds it from scratch. Running a script produces two files:
- `public/models/<name>.glb`
- `.lab/previews/<name>.png`, a preview render that you and the asset judge review

Files in this skill's `scripts/`:
- `lab_bpy.py`: helper module. Copy it into `assets/src/` and don't edit the copy, so it can be refreshed later.
- `lab_rig.py`: auto-rigging and procedural animation for characters and four-legged animals, and moving parts (wheels, rotors) for vehicles and machines (needs `lab_bpy`). Copy it next to `lab_bpy.py` when a game has any of them.
- `run_blender.sh <script.py> [args]`: runs a single script headless (`blender -b --factory-startup --python-exit-code 1`).
- `inspect_glb.ts <glb...>`: triangle count, size, materials and colliders. Budgets are opt-in flags (`--max-tris`, `--max-kb`) for the `optimize-web-game` pass. No dependencies.

The web-game-runtime template already includes `pnpm assets` (its build-assets script):
- It builds every `assets/src/*.py` except files starting with `_` or `lab_`, which are treated as helpers.
- Pass asset names to build only those: `pnpm assets hole1 ball`.
- Add `--no-preview` to skip the preview renders.

## Asset script skeleton
```python
"""<what it is, size, gameplay role>"""
import os, sys; sys.path.insert(0, os.path.dirname(__file__))
import lab_bpy as L

L.reset_scene()
style = L.load_style()                       # design/style.json (searched upward from cwd)
turf = L.material("Turf", L.color("turf", style), roughness=0.9)
floor = L.box("Floor", (4, 4, 0.1), (0, 0, -0.05), turf)
L.tag_collider(floor, "trimesh", friction=0.8, restitution=0.1)
L.finish(__file__, style)                    # exports GLB + renders preview
```
Helpers in `lab_bpy`:
- Primitives: `box`, `cylinder`, `sphere`
- Mesh operations: `bevel`, `boolean_cut`, `cut_hole` (cup/pit/goal: cut + wall + floor + sensor), `join`, `apply_all_modifiers`, `apply_transform`
- Repeated small meshes (grass blades, posts, pebbles): `instances(name, [(mesh, loc, rot, scale), ...])` stores each mesh once with a transform per copy (glTF `EXT_mesh_gpu_instancing`, an `InstancedMesh` in three.js). Joining thousands of copies stores every vertex of every copy: Blossom Swing's world.glb went from 7.5 MB to 2.3 MB.
- Styling and tagging: `material`, `color`, `tag_collider`
- Output: `export_glb`, `render_preview`, `setup_camera`, `setup_lighting`
- Diagnostics: `triangle_count`, and `args()` for the script arguments after `--`
- Generated models: `import_glb` (below)

For custom shapes, build them with `bmesh` or `mesh.from_pydata`, as `_course.py` does in the minigolf example.

## Generated models (`import_glb`)
Characters, vehicles and organic props come from `generate-media` as raw GLBs in `./assets/generated/` (image → 3D). Each one still gets a script here, so it follows the same conventions and review loop:
```python
L.reset_scene()
plough = L.import_glb("assets/generated/plough.glb", "Plough", forward="+X", length=3.2, max_tris=4000, max_texture=1024)
L.tag_collider(plough, "hull", friction=0.6)
L.finish(__file__, L.load_style())
```
`import_glb` joins the meshes and turns the front to −Y (three.js +Z). It scales uniformly to `height` (Z) or `length` (Y) in meters, puts the origin at bottom-centre and decimates to `max_tris`. It shrinks textures to `max_texture` px and exports them as JPEG, and by default (`pbr=False`) it drops metallic, roughness and normal maps for a flat toy look. `forward` is the axis the raw model faces: read it from generate-media's preview sheet. The model keeps its own texture colours, so `style.json` doesn't restyle it: generate its reference image from the key art instead.

## Rigging and animation (`lab_rig`)
Rigging happens here, in Blender, for any biped, four-legged animal or vehicle: generated or scripted. The character must stand in a **T- or A-pose** (arms away from the body), so ask for one in its reference image.
```python
import lab_bpy as L, lab_rig as R
body = L.import_glb("assets/generated/villager.glb", "Villager", forward="+X", height=1.1, max_tris=6000)
rig = R.rig_biped(body)                     # landmarks measured from the mesh, printed as "[lab_rig] landmarks {...}"
R.add_biped_clips(rig)                      # idle 2 s, walk 1 s, run 0.6 s (loops), jump 0.8 s (once); in place
R.render_pose_sheet(rig, ".lab/previews/villager-poses.png")
L.finish(__file__)                          # GLB with a 16-joint skin and one glTF animation per clip
```
- `rig_biped` measures the hips, knees, ankles, toes, shoulders, elbows, wrists, hands and neck from the mesh. It builds the armature (`root`, `hips`, `chest`, `head`, `upper_arm/forearm/hand.L/R`, `thigh/shin/foot.L/R`; `.L` = the character's left = +X) and skins each vertex to its nearest bones. Bones never pull across the centre line, and it works on the non-manifold meshes that image-to-3D produces. Everything above the neck and inside the head's width is bound rigidly to `head`: on a big boxy head, the lower corners are nearer the shoulders than the head bone, and lifting the arms dragged the face into a V. The torso width comes from the gaps between face spans, so A-pose hands hanging beside the hem don't count as torso.
- For close-up characters, deep bends or generated clothing that hides joints, see `references/joint-fit.md` before tuning animation curves.
- **Look at the pose sheet**: one row per clip (idle, walk, run, jump), 4 frames each. Knees and elbows must bend at the joints, and nothing may tear or stretch across the body. If a joint is off, fix that landmark: `R.rig_biped(body, landmarks={"hip.L": (0.08, 0, 0.3), "hip.R": (-0.08, 0, 0.3)})`.
- `add_biped_clips(rig, clips=(...), stride_deg=28)` keys every bone in every clip, so clips never inherit each other's pose. The game moves the character; clips only bob in place.
- `add_hang_clips(rig)` adds `hang` (loop), `swing` (scrub it: u=0 legs kicked forward, 1 tucked back), `climb` (hand over hand) and `pull` (both hands on a line overhead) for rope swings, ladders, bell ropes and monkey bars. The game pins the midpoint of the hand bones to the grip point each frame and drives `swing`/`pull` with `animator.scrub(name, u)` from the pendulum's angle.
- `add_seated_clips(rig)` adds `sit` (loop), `kick` (scrub it: u=0 legs out front, 1 tucked under), `fly` (arms flung up) and `land` (sitting on the ground) for swings, benches, carts and boats. The game puts the `hips` bone on the seat every frame (move the model by seat − hips world position).
- A long coat, dress or A-line raincoat hides the crotch, and T-pose arms level with the coat's shoulders hide the shoulders: the auto landmarks put a raincoat child's hips at its ankles (the legs never bent) and its shoulders on the centre line (raising the arms stretched the hood). Print the mesh's x-extent per 2.5 cm height band, read the leg gap, coat hem, arm line and neck from it, and pass every landmark (`rig_biped(body, landmarks={...})`).
- In the game: `createAnimator(model)` from the runtime's `animation.ts`, `play('walk')` from `update(dt)`, and `update(dt)` in the fixed step (see `web-game-runtime`).

### Four-legged animals
```python
body = L.import_glb("assets/generated/fox.glb", "Fox", forward="-Y", length=0.9, max_tris=5000)
rig = R.rig_quadruped(body)       # legs .FL .FR .HL .HR (H = hind, L = +X), hips, chest, neck, head, tail.1/2
R.add_quadruped_clips(rig)        # idle 2 s, walk 1 s, trot 0.6 s, gallop 0.45 s; all loops, in place
R.render_pose_sheet(rig, ".lab/previews/fox-poses.png")
```
- The animal must **stand on all four legs** with air between its front and hind legs (ask for "standing on all four legs, legs straight and apart, side view" in the reference image). The belly is the top of that gap, measured from the feet up; legs, spine height, head (whatever sticks out in front of the front legs) and tail (behind the hind legs) follow from it. Fix a landmark the same way as for bipeds (`landmarks={"ankle.HL": (x, y, z), ...}`).
- The head is rigid in front of the head joint, and a thigh never takes vertices more than 10% of the height above its hip, so the flank stays with the body. Pick the gait from the speed and scale it with `play(name, { timeScale })`.

### Vehicles and machines: rigid parts, no skeleton
```python
body = L.import_glb("assets/generated/plough.glb", "Plough", forward="-X", length=3.6)
R.rig_vehicle(body)               # cuts wheel.FL/FR/RL/RR out; prints "[lab_rig] wheels [...]"
R.rig_rotor(body, "propeller", (0, -1.9, 0.8), axis="Y", radius=0.5, depth=0.2)  # centre in metres, world space
R.render_parts_sheet(body, ".lab/previews/plough-parts.png")
```
- `rig_vehicle` finds the wheels itself: ground contacts that don't straddle the centre line, each with a circle fitted to its tyre's bottom profile. A blade, skid or bumper touching the ground is skipped ("no tyre arc"). Wheels are named by axle (F/R, or F/M/R) and side (L = +X, R, C = centre); the F axle steers (`steer=("F",)`). If the printed list is wrong, pass `wheels=[{"name", "center", "radius", "width"}]`.
- Each part becomes an **empty on its axis** (extras `wheel_radius`/`steer` or `spin_axis`) holding the cut-out mesh, and the body becomes `<name>Body` under an empty with the model's name: the release's meshopt step rewrites mesh nodes' transforms, and a wheel's pivot moved 1 cm off its hub before the empties.
- **Look at the parts sheet** (front three-quarter and side, wheels rolled and steered, rotors turned): no body faces may turn with a part, and no tyre or blade may stay behind.
- In the game: `createParts(model)` from `animation.ts`, then `parts.drive(speed * dt, steer)` (radians, positive = left) and `parts.spin(turnsPerSecond * dt)` in the fixed step.

## Conventions (the runtime depends on these)
- **Units:** meters. Blender is +Z up; the glTF export is +Y up, so Blender `(x, y, z)` becomes three.js `(x, z, -y)`. Put the origin where the game will place the object (usually bottom-center).
- **Physics tags** are custom properties. They export as glTF extras and arrive in three.js as `userData`:
  - `collider`: `trimesh` (static level geometry), `hull` (convex props), `cuboid`, or `ball`.
  - `friction` and `restitution`.
  - `sensor = 1` marks a trigger. Sensors are hidden at runtime.
  - `collider_only = 1` marks an invisible collision proxy.
  - Names ending in `_col` or `_hull` also work.
  - Dynamic bodies (player, ball) are created in code. Their GLB is visual only.
- **Holes and hazards are real geometry.** Make cups, pits and goals with `cut_hole`; never fake them with a dark decal, because physics needs something to drop into. Water, lava and out-of-bounds zones are **sensors** (`sensor=True`), not solid colliders, so the game can detect them.
- **Markers:** add named empties such as `Spawn`, `Tee`, `Goal` or `Checkpoint1` instead of hard-coding positions in game code.
- **Determinism:** seed all randomness with `random.Random(seed)`. Running the same script twice must produce the same file.
- **Style:** never hard-code colours. Use `L.color("<palette role>", style)`, so changing `style.json` restyles everything. Levels with their own look (beach, snow, city…) use `L.load_style(theme="snow")`: the `style.json` theme is merged over the base, the same way the game's `setTheme("snow")` does, so the GLB and the in-game sky and light match. Theme-only roles (`"snow"`, `"glass"`) go in the theme's `palette`.
- **Fidelity first, no fixed budgets:** while building to a reference, model what the reference shows (rounded snow, real silhouettes) and don't trim it to fit a triangle count. Avoid only waste: subdivision or hidden faces that add nothing visible. `node <skill>/scripts/inspect_glb.ts public/models/*.glb` reports counts and sizes; budgets are opt-in flags (`--max-tris`, `--max-kb`) used by the `optimize-web-game` pass, which asks the user before any compromise that changes the look. In the snowplough proof a 20k-per-file cap held the roofs to flat chamfered slabs through six judge rounds.
- **One asset per script.** Shared building code goes in `assets/src/_<name>.py`, which the build skips.

## Review loop (always)
1. `pnpm assets <name>`
2. **Look at `.lab/previews/<name>.png`** and compare it with the key art and the art bible. A level or landscape framed whole is a few pixels per prop: frame the player's view with `L.finish(__file__, style, {"target": (x, y, z), "distance": d, "fov_deg": 60, "size": (1344, 768)})`. Fix the silhouette, proportions and colours before writing any game code that uses the asset.
3. `L.finish` fails the build on **z-fighting**: faces of different materials that lie in the same plane, are seen
   from the same side and overlap ("Z-FIGHT Tower_stoneLit / Tower_stoneWarm: 23 m2 … near (x, y, z)"). An open
   shell (a tube without caps, a plane, a terrain sheet) counts from both sides unless its material culls back
   faces. Fix the geometry: move one surface by ≥ 1 cm, or end the hidden part inside the solid it meets.
   `check_coplanar=False` is only for intended decals.
4. Run `inspect_glb.ts` and confirm the colliders list contains every gameplay surface.

## Gotchas
- glTF imports use quaternion rotation, so setting `rotation_euler` on an imported object does nothing. And `bound_box` stays stale after `obj.data.transform()` until the depsgraph updates. `import_glb` works on mesh data and vertex bounds for these reasons.
- Auto-rig arms: only vertices near the arm count, since in a T/A-pose the hand is the arm's lowest point. Scarf ends or a cape hanging at the sides are also "outside the torso", and once dragged a girl's shoulders to her waist. The head's width is measured only above the arms: a big-headed character's T-pose arms are at neck height, and a row through them bound the whole arm rigidly to the head (the arms never moved).
- Auto-rig landmarks are read from height bands made of the **faces** that overlap each band, not the vertices inside it. On a coarse mesh a band can fall between vertex rings and see only a nose, which put a test figure's neck mid-head. The leg-gap test uses 1% of the height: toy characters' legs nearly touch, and at 2.5% the crotch landed at the ankles.
- Decimate **before** setting the origin: decimation moves outer vertices, and a model grounded first ended up 2 cm under the floor.
- `--factory-startup` gives an empty, predictable scene. Don't depend on user preferences or add-ons.
- Target the latest Blender LTS (5.2). The EEVEE engine id is `BLENDER_EEVEE` (Blender 4.x called it `BLENDER_EEVEE_NEXT`). New materials and worlds already have node trees, so do not set `use_nodes`: it is deprecated and will be removed in 6.0.
- Preview backdrop: `setup_lighting` lights the scene with `style.ambient` but shows the camera `style.background` (a Light Path "Is Camera Ray" mix in the world). Blender 5.2's EEVEE honours this; 4.x silently showed the ambient colour. So set `background` in `style.json` explicitly.
- Stacked boxes z-fight wherever two tops (or two bottoms) share a height: a shaft whose top was flush with the
  plinth top (both z = 0) striped the bell tower's floor in the game. A block resting **on** another is fine (their
  contact faces face opposite ways and are hidden); a block passing **through** a slab must end inside it, not flush
  with its underside. The `finish()` check catches both.
- A lining inside a cut (a cup's wall, a pipe in a drilled hole, a frame in a window opening) must not sit at the cut's own size: the cut leaves faces in the surface exactly there. The minigolf cup's wall was an open tube at the cup's radius and its rim flickered between turf and cup colour; `cut_hole` now makes the wall 1 cm wider. The contact was opposite-facing, which the check used to pass as hidden, but an open tube is seen through its back faces.
- Two meshes of one surface (a grass hilltop over a valley) overlap somewhere: offset the hidden one by ≥ 30 cm, not a few. A vertical offset barely separates near-vertical faces (their plane distance is offset × normal.z), and two grids of different spacing drift apart between grid points: the `finish()` check flagged 4 cm on a steep bank and 15 cm on a long drop.
- `recalc_face_normals` on an open sheet (terrain, a plane) may turn every face downward. It renders the same when the material is double-sided, but the z-fighting check once compared only faces with the same normal, so a down-facing valley was never checked against the hill above it.
- Put props on terrain by **raycasting the mesh** (`mathutils.bvhtree.BVHTree.FromObject` + `ray_cast` down), not by evaluating the height function the mesh was sampled from: between grid points the mesh is linear, and on slopes props sank by up to a metre.
- Booleans: use the EXACT solver (the `boolean_cut` default), and cut a single mesh before joining it with others. A cutter built with bmesh must have outward normals (`bmesh.ops.recalc_face_normals`): an inside-out cutter makes the cut a silent no-op (the bell tower's arches were simply missing). The cut also appends an empty material slot to the target, so find slots by name (`obj.data.materials.find("stoneShade")`), not by index.
- `poly.center` and `poly.normal` are object-local. `L.box` keeps its origin at the box's middle, so compare face centres with world heights via `obj.matrix_world @ poly.center`.
- Shade the insides of openings (arch soffits, pier sides) with a darker palette role per face (append a second material slot, then for each `poly` set `poly.material_index` where the world-space face centre is inside the opening and the normal points across it). One flat material reads as evenly lit, and the judges asked for the reference's shade side in every round.
- **A node with both a mesh and child nodes** (a bell whose clapper is its child) gets its mesh moved into a new unnamed child by the release build's meshopt quantization, and `pnpm release` stops with "optimization changed the node set". Make the parent an empty (the pivot) and parent the mesh and the other children to it.
- Don't give materials metalness unless the game has an environment map: without one, a metallic bronze bell rendered near-black.
- glTF splits vertices along hard edges. The runtime welds them again before building trimesh colliders, so flat shading is safe.
- To render key art or marketing stills, write a separate script that calls `L.setup_camera`, `L.setup_lighting` and `L.configure_render` without exporting.
- `L.apply_transform` keeps each object's own origin (location is not applied). To rotate a group of parts about a shared point (a house turned to face its street), multiply each part's `matrix_world` by the group transform; setting `rotation_euler` turns every part about its own centre.
- `L.join` keeps the first object's origin. Set it explicitly afterwards (`origin_set(type="ORIGIN_CURSOR")`) so pivots mean something.
- `mat.use_backface_culling = True` exports single-sided materials (half the fragment cost on closed meshes), but hand-built `from_pydata` faces then need outward winding: run `bmesh.ops.recalc_face_normals` and check the preview. Inverted roofs rendered black in-game.
- Thick snow on a roof: build a solid bevelled slab per roof side (box, `T` about 0.3 m, a 1-segment bevel, overhanging the eaves) plus a rounded tube along the ridge. A bevelled shell over the roof has no visible edge thickness, so judges read it as "flat thin slabs". A 2-segment bevel is rounder, but costs about 120 tris per house.
- Root flares, buttresses, a branch's collar: grow them out of the trunk's **own surface** (push each ring vertex out by a per-angle lobe that fades with height), not as separate tubes pushed into the trunk. The tubes leave a crease where they meet, and any grain or texture turns direction across it. Blossom Swing's roots read as stuck-on cones until they became bulges of the trunk mesh.
- Give each layout its own `random.Random(seed)` (orchard rows, props, grass). With one shared stream, adding grass blades reshuffled every tree after them, and the tree count the tests assert changed.
