# Reviewing movement and recording gameplay

Use the running game for evidence of gameplay. Keep generated reference footage separate.

## Isolate a transient defect

- Recreate the camera, model, input sequence and graphics mode. With `?test`, wait for `window.__game.ready`, replay the setup and step one tick per frame through the suspect interval. Capture before, during and after contact. A large `step(n)` renders only the final state.
- Inspect the sequence at normal speed for cadence, then frame by frame for sliding feet, joint collapse, flickering triangles and misplaced effects. Include idle breathing, reversals, interruptions and reset when relevant.
- Compare identical inputs and ticks in dev and the optimized release. Check both backends. Two backends can agree on the same broken geometry.
- For a suspected spike, update world matrices, evaluate the posed vertices and measure each indexed triangle's longest edge in world space. Check for nonfinite coordinates too. Compare each model's peak against its healthy range in the same motion. Log the first failing tick, mesh and vertex pair. Compression may reorder vertices, so compare lengths rather than vertex IDs across builds.
- A nearly character-height edge appearing for just a few ticks warrants checking normalized integer writes and whether anatomical masks were evaluated in decoded model coordinates. Preserve a small regression test using the failing pose or release asset.

## Capture a short clip when requested

1. Pick a sequence that shows the requested view clearly, including the action and its outcome. Use real controls or the game's input hook. Leave a short lead-in and time for the result to read.
2. Capture the game viewport at a fixed size. At 60 simulation ticks/s and 30 fps, step twice per captured frame. For other rates, advance to the rounded cumulative target tick each frame. Render after changing modes. Save sequential frames in a fresh directory so a shorter retake cannot inherit an old ending.
3. Offline stepping can run faster or slower than wall time. For sound, record event ticks and schedule sources **and** gain/pitch automation on an offline audio timeline at `tick / hz`. An oscillator started with bare `start()` can play from time zero even if its gain change was scheduled later. For real-time capture, record the game audio and video on the same clock.
4. Example for 30 fps PNGs and a synchronized WAV, from the capture directory:

```bash
ffmpeg -framerate 30 -i %04d.png -i game.wav -c:v libx264 -crf 17 -pix_fmt yuv420p -c:a aac -af apad -shortest -movflags +faststart gameplay.mp4
ffmpeg -i gameplay.mp4 -af volumedetect -f null -
```

For silent footage omit the audio input, audio flags and `-shortest`. Check the encoded clip's duration, framing, first and last frames, and sound at the first event. Unexpected sound during a quiet lead-in or sustained clipping warrants checking the audio schedule.
