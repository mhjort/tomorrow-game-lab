# Ember Temple

A single-player ninja duel built with GPT 6.3 Astra. The game opens in 3D by default. Switch to painted 2D mid-round and the browser remembers your choice.

From the repository root, run `pnpm install` and `pnpm --filter ember dev`. Open the URL printed by Vite.

| Keys | Action |
| --- | --- |
| A / D or ← / → | Move |
| W / ↑ | Jump once per press. Steer with A/D or ←/→ to evade a strike. |
| J / K | Punch / kick. Press K in flight for a jumping kick. |
| L | Guard. Stops punches and jumping kicks. A standing kick goes in under it. |
| C | Toggle Aya, a female ninja, or Ren mid-duel. She moves and strikes faster. He hits harder. |
| V | Switch graphics |
| R | Restart |

## Fighting

- **Punch** beats a kick up close. A guard stops it.
- **Kick** goes under a guard and reaches further. It is slow enough to punch first, back away from or jump over.
- **Jumping kick** hits hardest. A guard stops it.
- **Guard** leaves an opening for a punch in return.

| | Walk | Punch | Kick | Jumping kick |
| --- | --- | --- | --- | --- |
| Ren | 4.6 | 10 damage in 7 ticks | 18 in 15 | 24 |
| Aya | 5.8 | 8 damage in 6 ticks | 15 in 12 | 20 |

Sora raises his knee and holds it before he kicks. That is your cue. He learns what you repeat, so mix your attacks.

A knockout drops the loser in stages: hips, back, head, arms, then the legs slide flat. Ren drives his fist at the sky, Aya hops with both arms up and Sora flexes. Each plays this once, then stands at ease: catching their breath, shifting weight, glancing around and gesturing at uneven moments that differ from win to win. The timing is in [src/finish.ts](src/finish.ts).

The rules are in [src/duel.ts](src/duel.ts). After changing a number, run `node scripts/balance.ts` to see how beginners, skilled players and button mashers fare with each fighter.

## Blender-only rigging and export

Run `pnpm --filter ember assets` with Blender installed to rebuild all three fighters from the included source meshes. The [Blender scripts](assets/src/) align the joints, fit the faces, weight the meshes and export the playable GLBs. The game handles poses and cloth motion in real time.

Aya has her own [portrait](design/reference/aya.png), [T pose](design/reference/aya-rig.png), textured mesh and weighted spine, neck and shoulder joints. Her elbows and wrists use their own measured pivots. Her side-on stance, compact guard and tucked kicks follow the same contact poses as Ren’s moves at her own speed. Rebuild her alone with `pnpm --filter ember assets aya`.

The original portraits and Tripo meshes were generated via Runware. Playing the game and rebuilding the rigs require no API key. See the [asset records](assets/media.lock.json) and [design brief](design/brief.md) for details.
