# Fitting a close-up character

Keep the approved portrait as the visual target. For image-to-3D, derive a full-body T or A pose showing both hands, separate legs and complete soles. Match the costume, face and proportions. A dramatic action pose can fuse a glove to a chest or a scarf to an arm. Check the raw mesh from the side before spending time on weights.

## Diagnose the bend

1. Reproduce the reported silhouette at the gameplay camera angle. Inspect the same pose from the side with joint centres visible. A convincing front projection can hide a pivot outside the limb in depth.
2. On the scaled, oriented mesh, take narrow cross-sections along each limb. Estimate the centre between opposing skin surfaces, excluding loose fabric and armour. Compare several adjacent slices at the shoulder, elbow and wrist or hip, knee and ankle. Measure the sole below the ankle separately for each boot.
3. If the pivot misses the limb, pass corrected landmarks to `rig_biped`. If a shared runtime skeleton is intentional, smoothly recenter the mesh around that skeleton instead. Keep the runtime bind vectors and segment lengths consistent after either change.
4. If the pivot is centred but a deep bend collapses, inspect weights. Keep hard cuffs mostly rigid and blend the skin around the hinge. For a tight elbow, try a helper bone at the hinge parented to the upper arm. Blend weights from upper arm through helper to forearm. Drive the helper halfway between the two **bind-relative rotations in the same frame** using quaternion slerp, then convert to its parent's local frame. A helper needs animation in every pose path.
5. If tiny gaps open, compare duplicated UV seam positions and weights. Smooth coincident vertices together while preserving UVs and hard edges. Check for holes after subdivision before accepting extra geometry.
6. Give an uncovered neck its own bone between chest and head. The line where a scarf or collar meets the skin is tilted, low under the chin and high at the nape. Weight by distance from that plane. A horizontal cut binds half the chin to the chest and the back of the scarf to the skull. Sample the lowest chin vertices when testing for face drift.
7. Measure limb lengths per character. Reusing another fighter's elbow and wrist fractions can put the pivots inside rigid bracers. Pass the same measured offsets to the runtime arm solver.
8. After moving vertices, rebuild the custom normals. Compare the generated roughness average with the rest of the cast: one flat 0.25 map made a character look like wet plastic beside 0.85–0.95 neighbours.

Verify rest, maximum bend, extension and return on both sides. A silhouette that works only while stationary calls for checking pose transitions and foot contact in the running game.
