---
name: game-judge
description: Test a web game in headless Chrome (WebGPU and WebGL2) with deterministic JSON scenarios and bots, capture screenshots, errors, perf and backend parity, then score it with independent judge agents (visual fidelity vs key art, gameplay vs brief, technical, asset quality) and produce a prioritized fix list. Use after building or changing a browser game, to diagnose motion defects, record a gameplay clip, verify it works, or decide what to fix next.
---

# game-judge

Two stages: the **playtest** produces facts cheaply and deterministically, and the **judges** turn those facts into scores and fixes. Always make the playtest pass before running the judges.

Requirements in the game project:
- the `window.__game` contract (see `web-game-runtime`)
- `playwright-core` as a devDependency
- Google Chrome installed
- optionally ffmpeg, for the parity check

## 1. Playtest
```bash
pnpm build && node <skill>/scripts/playtest.ts            # serves dist/ with vite preview
node <skill>/scripts/playtest.ts --dev                        # or serve via vite dev (no build)
#   --backends webgpu,webgl2  --scenarios tests/scenarios  --perf 3  --require-webgpu  --parity-min 0.9  --headed
```
Output goes to `.lab/runs/<ts>/`, with `.lab/runs/latest` linking to the newest run. It contains:
- `report.json`: every step with `stateAfter`, errors, perf, parity
- `summary.md`
- `webgpu/*.png` and `webgl2/*.png`

Exit codes: 0 = pass, 1 = a scenario failed or there was a console error, 2 = setup failure.

For a reported motion defect or a requested gameplay clip, use only the relevant replay and capture steps in `references/motion-review.md`. It covers replaying consecutive ticks, checking deformed triangles and capturing the actual game with synchronized sound.

### Scenarios (`tests/scenarios/*.json`, run in name order, fresh page each)
```json
{ "name": "straight-putt", "description": "what rule this proves",
  "steps": [
    { "step": 10 },                                        // advance 10 fixed ticks (1/60 s each)
    { "input": { "type": "shoot", "angle": 0, "power": 0.7 } },
    { "until": "state.phase === 'holed'", "max": 900 },    // step until true (fails if never)
    { "assert": "state.strokes === 1", "label": "hole in one" },
    { "screenshot": "after" },
    { "screenshot": "overview", "compare": "design/reference/keyart.png" }, // framed like this reference frame
    { "key": "Space", "steps": 30 },                       // real keyboard: hold for 30 ticks
    { "key": ["ArrowUp", "ArrowRight"], "steps": 60, "release": false }, // a chord, kept down; then { "keyUp": [...] }
    { "drag": { "from": [640, 500], "to": [640, 650] } },  // real pointer drag (press, move, release)
    { "drag": { "from": [640, 500], "to": [600, 650], "hold": 60, "release": false } }, // keep it pressed for 60 ticks
    { "pointerUp": true },                                 // release a held drag
    { "script": "bots/play-round.ts", "args": {} },        // file: `async (game: GameHooks<State, Action>, args) => result`
    { "eval": "window.__game.getState().phase" }
  ] }
```
- `state` in expressions is `__game.getState()`; `result` is what the last `script` or `eval` step returned, so a bot can run an A/B check ("climbing speeds the swing up, compared with not climbing") and an `assert` can test it: `{ "assert": "result.climbed > result.held" }`.
- Write one scenario per brief rule. `input` steps skip the real controls, so also write **at least one real-input scenario per control scheme**: a held `drag`/`key`, asserts while it is held (no drift), then the release (see the controls reference in the `web-game-runtime` skill). Include a full-game bot and a boot scenario that takes an **overview** screenshot framed like the key art.
- Give every screenshot that is framed like a reference frame a `compare` path (the overview → `keyart.png`, chase shots → the matching video frame). The visual judge compares only these pairs for palette and composition. Other shots (debug cameras, modal cards, the win screen) are context for polish only.
- **Always capture motion frames.** Stills hide flicker. In one scenario, take two bursts of 6–8 consecutive ticks: one during the main action, one while the camera moves (if it can). Alternate `{ "step": 1 }` and `{ "screenshot": "motion-action-01" }`, `-02`, … (`motion-camera-01`, … for the other), with no `compare`. To keep a control held through a burst, start it with `"release": false`. Flip through the frames yourself: look for surfaces that flicker or shimmer, parts that pop or jump, and sliding feet. The pack lists them for the visual judges.
- For each changed interaction, capture the real control path before, during and after the change in each affected view. For example, press the character switch key, capture the alternate fighter, perform an attack, then switch back. Assert state as well as capturing the rendered result.
- Open the captures after each iteration. Compare variants at gameplay scale and review motion through recovery. Record the expected appearance, observed result and evidence filenames. Flag a visible mismatch with the request even when state assertions pass. If a view was never inspected, mark it unverified.
- When a defect is reported on one character, inspect the same action on every other character, including the CPU opponent, even if the fix only touches one. Shared poses and rigs often carry a milder version. Report what you find before calling the action done.
- **Check balance with numbers** when the game has an opponent, several characters or competing moves. A single bot that wins proves little. Follow `references/balance.md`: simulate spam, beginner and skilled players against the real rules and compare win rates.
- Take a screenshot right after each *natural* level transition (won/finished → next level), not only after `loadLevel` hooks. Backend-specific bugs hide there.
- Fix failures in the game, not by loosening asserts, unless the brief changed.
- Run both backends in one playtest process (`--backends webgpu,webgl2`). Two processes for the same project can fail at startup on Vite's preview lock. That is a setup error, not a game failure.
- The playtest serves `dist/` with `vite preview` when it exists. If `src/`, `public/` or `index.html` is newer, it warns and tests the dev server instead: an old release build had made every new assertion fail. Run `pnpm release` before a judged round so `dist/release-report.json` matches.

## 2. Judges (independent agents)
First build the visual judge's evidence pack. It holds a same-height side-by-side image per `compare` pair, plus measured palettes and colour metrics, so the judge quotes numbers instead of guessing hex values:
```bash
node <skill>/scripts/visual-pack.ts .lab/runs/latest      # → <run>/visual-pack/pack.md (needs ffmpeg)
```
Rubrics are in `judges/`:
- `visual-fidelity.md`
- `gameplay.md`
- `technical.md`
- `asset-quality.md`

The output format is `judges/_output-schema.json`. Each judge:
- reads only the inputs its rubric lists
- returns `{judge, score 0-10, pass, summary, issues[{severity, title, evidence, fix}]}`
- has its output written to `.lab/runs/<ts>/judges/<judge>.json`

**Visual fidelity runs as a panel of three** (`visual-fidelity-1.json` … `-3.json`, same prompt, separate agents). One visual judge is too noisy to act on: in the snowplough proof the *same* build scored 6.4, 6.6, 6.4 and 6.8, which is as wide as eight rounds of real fixes. The aggregator takes the panel's median score and criteria, and puts an issue on the fix list only when most of the panel raised it.

**Claude Code:** launch all six agents (three visual, one each for the others) **in parallel** as subagents (Agent tool, general-purpose) in one message. Give each a self-contained prompt:
1. The full text of its rubric file.
2. The absolute project path and run directory.
3. The paths of the `<skill>` scripts it may run.
4. The instruction "Return only the JSON object."

Do **not** include your own opinion of the game or what you changed. Judges that know the builder's intent are lenient. Write each returned JSON to the judges folder.

**Agents without subagents:** run the rubrics one at a time in a fresh context if you can. Otherwise run them yourself, strictly from the listed inputs, and score adversarially.

## 3. Aggregate
```bash
node <skill>/scripts/aggregate.ts .lab/runs/latest     # → verdict.md + verdict.json; exit 0 = PASS
```
`verdict.md` contains:
- a score table (a panel shows its median and every member's score) and the panel's per-criterion medians
- the fix list ordered blocker → major → minor, each panel issue with how many judges raised it
- issues only a minority of a panel raised: verify them against the reference before acting
- any judge outputs that failed validation (re-run those judges)

When iterating:
- Apply the fixes in order.
- **Measure before acting** on a colour or shape claim: sample the reference and the screenshot (the pack's palettes, or a crop of both). Never reverse an earlier fix on a judge's word alone. In the snowplough proof, "roofs read as cobalt plastic, should be white" was followed without measuring. The reference roof tops measured deep blue, and later judges complained the other way.
- **Don't move the target.** Judges never read `art-bible.md` or notes, but the builder does. Write what you learn while iterating in `design/notes.md`, not into the art bible: a judge that read the art bible quoted the builder's fixes back as reference facts.
- Keep the framing of `compare` shots fixed between rounds unless the fix is about the camera; otherwise rounds aren't comparable.
- Re-run the playtest and `visual-pack.ts`, then only the judges whose inputs changed (e.g. the visual panel only after a `style.json` tweak).
- If the same element still looks wrong after two fixes, rebuild it another way instead of tuning it again.
- The first PASS is a draft: `make-web-game` step 9 does one polish pass and a fresh judged round after it.
- Stop after 10 rounds and report what is left, with the scores of judges run on the final build (not an earlier one).

## Thresholds
| judge | passes at |
|---|---|
| visual-fidelity | ≥ 7.0 |
| gameplay | ≥ 7.0 |
| technical | ≥ 7.5 |
| asset-quality | ≥ 7.0 |

A judge with any `blocker` issue fails regardless of its score.
