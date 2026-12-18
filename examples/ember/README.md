# Ember Temple

A single-player ninja duel built with GPT 6.3 Astra. The game opens in 3D by default. Switch to painted 2D mid-round and the browser remembers your choice.

From the repository root, run `pnpm install` and `pnpm --filter ember dev`. Open the URL printed by Vite.

| Keys | Action |
| --- | --- |
| A / D or ← / → | Move |
| W / ↑ | Jump once per press. Steer with A/D or ←/→ to evade a strike. |
| J / K | Punch / kick. Press K in flight for a jumping kick. |
| L | Guard |
| V | Switch graphics |
| R | Restart |

## Blender-only rigging and export

Run `pnpm --filter ember assets` with Blender installed to rebuild both fighters from the included source meshes. The [Blender scripts](assets/src/) align the joints, fit the faces, weight the meshes and export the playable GLBs. The game handles poses and cloth motion in real time.

The original portraits and Tripo meshes were generated via Runware. Playing the game and rebuilding the rigs require no API key. See the [asset records](assets/media.lock.json) and [design brief](design/brief.md) for details.
