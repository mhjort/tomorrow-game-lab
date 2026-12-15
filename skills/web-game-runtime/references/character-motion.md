# Character motion and contact

## One simulation, several views

Keep action phase, hit timing, health, movement and seeded effect events in the fixed-step simulation. Feed each renderer the same state. Switch mid-action and compare against an uninterrupted replay at the same tick. Keep preferences out of deterministic tests. A renderer that skipped ticks should reinitialize its local cloth history from the current pose before drawing again.

## Use contact to constrain the pose

- **Floating heel or twisted rear foot.** Measure ankle-to-sole distance on each model. Set a planted foot's world target from the ground and its intended yaw. Solve the knee toward the toes with a stable bend direction. Control sole roll independently of shin rotation. Clamp the two-bone reach just inside the triangle limits to avoid flips.
- **Exaggerated stepping.** For a guarded shuffle, start with the foot nearest the destination, advance phase by distance travelled and keep the swing low. Ease in lift over the first step. Track the supporting sole in world space through starts, stops and reversals. Check for sliding as well as penetration.
- **Hands drifting or snapping.** Anchor resting targets relative to the moving chest or neck. Use a consistent elbow bend direction and preserve bind roll. Inspect how wrist and forearm line up at full extension. Test interruption during anticipation, recovery and return to rest.
- **Cloth jumping.** Advance on simulation ticks after updating bones and world matrices. Pin rigid areas, share simulation points across coincident UV seams and bound motion relative to the posed surface. Reset history after a teleport or restart. When the GPU still applies skinning, transform the simulated point back through the inverse blended skin matrix before writing the position. See `references/webgpu-notes.md` for compressed attributes.

## Make the contact readable

Record the point, direction, outcome and seed once on contact. When views have different proportions, map the same event to the visible contact in each view. Project through the updated camera for screen effects. Check the first flash against the touching surfaces and follow it through camera motion.

For stylized impacts, combine a brief local flash with directional streaks and a few slower particles. Vary shape, spread and decay for different outcomes. A short local light can tie the effect to 3D surfaces. If poses pause on contact, decide explicitly whether particles keep moving. Derive their age from ticks including the pause, without advancing the underlying action. Review the first frame, peak and fade for readability.
