# Ember Temple
One side-view duel against the CPU. Move with A/D or arrows. W or ↑ jumps once per press. A running jump keeps its momentum. Steer in flight and time the apex to evade a strike. Press K in flight for one jumping kick. A clean jumping kick deals 24 damage and pushes the opponent back twice as far as a standing kick (18 damage). The guard stops punches and jumping kicks. A standing kick goes in under it, so back away, jump or punch first. Punch and guard resume after landing. J punches quickly, K kicks farther, L guards. Hold to repeat. Reduce enemy health to zero. R resets. C switches between Ren and Aya, a female ninja with her own articulated spine and high guard who moves and strikes about a quarter faster for about a fifth less damage, and wears her silver hair in a bun with a plum wrap jacket. No combos or progression.
The test API accepts {type:"down"|"up",code:KeyboardEvent.code} and {type:"reset"}. State exposes player and cpu x, hp, guard, stun, move and timing, plus phase and Sora's current plan. Sora picks moves by distance and by what the player repeats. The rules live in src/duel.ts without rendering, and scripts/balance.ts plays thousands of rounds against them.

Graphics default to real-time 3D. Click the 2D or 3D buttons or press V to switch in place. The browser remembers the choice. The test state includes graphics. Tests always start in 3D.

The [3D fighter references](art-bible.md#3d-fighter-targets) set the final character quality goal. Keep the painted 2D mode independent.

## 3D fighter pipeline

The portrait PNGs guide the separate T poses in design/reference. The media lock preserves all three generated Tripo meshes in assets/generated. Run `pnpm assets` from examples/ember to rebuild the textured, skinned GLBs with Blender. The game loads those GLBs from public/models. Only `pnpm media` needs Runware when generating new sources.

All three skeletons face +Z in Three.js. The renderer applies combat poses relative to the bind rotations so that bone roll survives export. Check the browser's graphics scenario after a rebuild, particularly the elbow, tabard and ankle bends during the kick, guard and punch.

The animation state advances on fixed ticks even in painted mode. Run `node --test tests/motion.test.ts` for interruption, knockout and scarf constraints. The Blender face helper fits geometry by raycasting against Ren’s and Sora’s hoods. Aya’s face is part of her own mesh. Check the eye locations again if either source mesh changes.

The ending lives in src/finish.ts: one timeline for the collapse and one celebration per fighter, shared by both views. The celebration plays once and gives way to an uneven, seeded rest that must never look like a loop. Everything has settled 88 ticks after the knockout. tests/finish.test.ts measures the skinned meshes against the boards, so rerun it after changing a pose or rebuilding a rig.

Run `node --test tests/*.test.ts` to check motion, endings and fabric. The 3D solver welds duplicate UV vertices for simulation, follows the rig in world space, and returns bounded offsets to bind space for rendering. The belt and bracers stay pinned. Separate constrained panels hang from the belt. The solver uses the posed surface as its collision boundary and resets after a gap in 3D ticks.
