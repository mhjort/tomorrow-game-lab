# Ember Temple

A single-player ninja duel built with GPT 6.3 Astra. The game opens in 3D by default. Switch to painted 2D mid-round and the browser remembers your choice.

From the repository root, run `pnpm install` and `pnpm --filter ember dev`. Open the URL printed by Vite.

| Keys | Action |
| --- | --- |
| A / D or ← / → | Move |
| W / ↑ | Jump once per press. Steer with A/D or ←/→ to evade a strike. |
| J / K | Punch / kick. Press K in flight for a jumping kick. |
| L | Guard |
| C | Toggle Aya, a female ninja, or Ren mid-duel. Both share the same moves and damage. |
| V | Switch graphics |
| R | Restart |

## Blender-only rigging and export

Run `pnpm --filter ember assets` with Blender installed to rebuild all three fighters from the included source meshes. The [Blender scripts](assets/src/) align the joints, fit the faces, weight the meshes and export the playable GLBs. The game handles poses and cloth motion in real time.

Aya has her own [portrait](design/reference/aya.png), [T pose](design/reference/aya-rig.png), textured mesh and weighted spine, neck and shoulder joints. Her elbows and wrists use their own measured pivots. Her side-on stance, compact guard and tucked kicks use the same contact frames as Ren’s moves. Rebuild her alone with `pnpm --filter ember assets aya`.

The original portraits and Tripo meshes were generated via Runware. Playing the game and rebuilding the rigs require no API key. See the [asset records](assets/media.lock.json) and [design brief](design/brief.md) for details.
