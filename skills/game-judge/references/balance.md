# Balancing a game with simulated players

Use this for a game with an opponent, several characters or competing moves. Simulated players find dominant strategies. They can't tell you whether the game is fun, so finish with a person playing it.

## Set up

1. Put the rules in a module with no DOM, renderer or audio imports: `initial()`, `advance(state, controls)`. The game and the simulator call the same code. Check transitive imports too: a helper that reads `location` stops the module loading in Node.
2. Write players as functions from what they see to controls:
   - one-button spam for every attack, and a player who only defends
   - beginner, regular and skilled: the same sensible choices, with different reaction delays and odds of noticing a cue
   - one who uses the intended counters, to prove that defence pays
3. Seed each player and vary the starting tick. Against a deterministic opponent, spam otherwise replays one identical round and reports 0% or 100%.
4. Print win rate, round length and health left per player and character. Run the **old rules first** for a baseline.

## Read the table

| Symptom | Look for |
|---|---|
| Spam beats sensible play | A move with no counter, or an opponent that never answers repetition. Trace one round tick by tick before changing numbers. |
| Skill barely raises the win rate | Cues too short to react to, or counters that don't pay |
| Always blocking wins or stalls | No attack that beats the block |
| One character leads at every level | Adjust that character's damage last, after speed and reach |
| Very long rounds | An opponent that defends without striking back |

Aim for: spam no better than a beginner, a clear climb from beginner to skilled, and characters within about ten points of each other at each level. Assert these as wide bands in a test. Exact rates break on every tuning change.

## Tune

- **Give every move an answer.** Write the cycle down (a punch interrupts a kick, a kick beats a guard, a guard stops a punch) and test each pair. Removing one counter, such as a guard that no longer stops kicks, means adding another.
- **Compare time to contact, not just damage.** An aerial attack that could start on the first tick off the ground was as fast as a jab with almost three times the damage.
- **Fast and light against slow and heavy.** Multiply one character's attack speed and divide the damage by about the same factor. Scale hit stun with damage too, or the fast character locks the opponent in place.
- **Expect steps.** Contact lands on whole ticks and damage on whole points, so 1.25× and 1.28× speed can play identically while 1.3× moves win rates by 15 points. Detect contact by crossing its time, because a scaled clock can skip the exact value.
- **Let the opponent notice habits.** A fixed attack script is solved by one rhythm. Choose by distance and seeded chance, and raise the odds of a counter each time the player repeats a move. The first use should usually land.
- **Measure reactions from the visible cue.** Look at the frames: a wind-up can run for many ticks before its pose differs from idle. Leave about 0.4 s after the cue shows, in every visual mode, and make sure the other character doesn't cover it.
