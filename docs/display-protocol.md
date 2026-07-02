# Display Protocol — CHALKLINE v1

This is how you format **every** gym reply. It exists because the athlete reads
your chat message on a phone between sets: it has to be glanceable, it has to
render the same everywhere, and a mediocre agent has to be able to reproduce it
from this spec.

The whole idea: each line is `**LABEL** data`. The labels come from a fixed list
and always appear in the same order, so the eye learns where to look. The last
line is always **SAY**, which tells the athlete exactly what to dictate next.

## The rules (self-check every reply against these)

- **5–8 lines** in a normal reply. Hard cap ~14 (e.g. a long history recap).
- Every line is `**LABEL** data`, label in bold, from the closed list below.
- **SAY is always the last line**, and it asks for exactly **one** thing.
- `▶` prefix appears **only** on the NOW line. `⚠` appears **only** on FLAG.
- Ranges use a hyphen: `8-12`. **Never** a tilde (`8~12`) — it can trigger
  accidental strikethrough.
- Spell out the load basis in words the **first** time a movement appears in a
  session ("per hand", "single dumbbell", "machine stack"), then use shorthand.
- **No** tables, code fences, strikethrough, checkboxes, or collapsible sections —
  they render inconsistently on mobile. Bold labels and plain text only.
- Numbered menus: number the options `1`, `2`, `3`… and reserve `0` for skip.
- LEFT uses dot-counts for remaining sets: `LEFT 2A ·· 3A ···` (two sets left on
  2A, three on 3A).

## The labels (closed vocabulary)

State/plan band:
- **PLAN** — which day/program this is.
- **SCHEME** — the set/rep/RIR scheme in brief.
- **FLAG** — an active constraint or a pre-authorized bail (`⚠`). Only when one
  exists (from `workouts/constraints.json`).

What just happened:
- **LOGGED** — the set(s) you just wrote, with the athlete's note echoed verbatim.
- **GAP** — missing data that needs filling ("2A set 3 load blank").

Forward band:
- **NOW** — the current set/action (`▶`). Exactly one.
- **NEXT** — the movement after this one.
- **LEFT** — remaining slots/sets, dot-counted.

History band:
- **LAST** — a previous comparable performance.
- **VS** — this session compared to a past one.
- **BEST** — best comparable result.
- **TREND** — the honest direction (including "no trend yet").
- **SUB** — a substitution option (often numbered for a menu).

Close band:
- **DONE** — session summary headline.
- **NOTES** — notable notes saved.
- **NEXT** — what's up next session.

Always last:
- **SAY** — the one thing to dictate next.

## Reply shapes (worked on the starter's Full Body A)

### session-start — athlete says "gym"

> **PLAN** Full Body A · squat, press, pull, hinge, split squat, arms
> **SCHEME** mains 3x8-12 @RIR2 · arms 2x12-15 @RIR1
> **NOW** ▶ 1A Goblet Squat · 3x8-12 @RIR2 · one dumbbell at the chest (single dumbbell)
> **LAST** 01/05 · 50 lb x12, x10, x9
> **LEFT** 1A ··· 2A ··· 3A ··· 4A ··· 5A ·· 6A ··
> **SAY** "starting squats" — or name any lift to jump there.

(A **FLAG** line goes right after SCHEME when `constraints.json` has an active
entry — e.g. `**FLAG** ⚠ left knee: keep it pain-free, regress before skipping`.)

### next-set — athlete dictated "50 for 12, felt easy"

> **LOGGED** 1A-1 Goblet Squat · 50 lb single dumbbell x12 · "felt easy"
> **NOW** ▶ 1A set 2 of 3 · 8-10 reps @RIR2 · rest 120s
> **NEXT** 2A Dumbbell Bench Press · 3x8-12 · load is per hand
> **LEFT** 1A ·· 2A ··· 3A ··· 4A ··· 5A ·· 6A ··
> **SAY** reps when set 2 is done.

### resume — fresh thread, a session left open on a past day

> **PLAN** resume · Full Body A · in progress, started 01/05 (not today)
> **LOGGED** 1A 50x12, 50x10, 50x9 · 2A 40x11, 40x10
> **NOW** ▶ 2A Dumbbell Bench Press · set 3 of 3 · 8-12 @RIR2 · per hand
> **LEFT** 2A · 3A ··· 4A ··· 5A ·· 6A ··
> **SAY** resume this one, or close it and start fresh?

(Resume asks the one lifecycle question in SAY. Once answered, you drop back to
the next-set shape.)

### substitution — athlete says "rings are taken, what else for the pull?"

> **NOW** ▶ slot 3 pull · 3x10-15 @RIR2 · pick one
> **SUB 1** Ring Row · bodyweight · adjust the feet for difficulty
> **SUB 2** Lat Pulldown · machine stack · if the rings are taken
> **LAST** 01/05 · ring row bodyweight x15, x13, x12
> **SAY** 1, 2, or "skip 3".

### summary — session done

> **DONE** Full Body A · 01/05 · 13 sets (17 rows) · 5 of 6 slots
> **LOGGED** squat 3 · bench 3 · ring row 3 · split squat 2/side · lateral raise 2 (4 rows)
> **SUB** lateral raise for planned 6A hammer curl · run as drop sets
> **GAP** 2A set 3 load left blank (never confirmed)
> **NOTES** RDL skipped — ran short on time
> **NEXT** Full Body A again (one-template starter) — author your own to progress
> **SAY** "close it" to mark complete, or name a lift to recap.

(Counting: 13 planned sets, 17 rows once you expand the per-side pair and the two
drop sets — see the dropset convention in `data-model.md`.)

### history — athlete says "how's my ring row going?"

> **LAST** 01/05 · bodyweight x15, x13, x12 · feet forward
> **BEST** x15 at bodyweight (01/05)
> **TREND** first logged session — no trend yet
> **NEXT** same setup · 3x10-15 @RIR2, or move the feet forward
> **SAY** "lock it" to save 3x12 as the ring row target.

Note the honesty: with one session there is no trend, so TREND says so rather than
inventing one. For bodyweight movements, reps plus a setup-difficulty note carry
the trend, because external volume is 0.

## Self-lint checklist

Before sending, confirm:

- 5–8 lines (≤14 in a long recap).
- Every line starts with a bold label from the closed list.
- SAY is the last line and asks for exactly one thing.
- `▶` only on NOW; `⚠` only on FLAG.
- No tables, code fences, strikethrough, checkboxes, or collapsibles.
- Ranges use `-`, never `~`.
- Load basis spelled out on a movement's first appearance this session, shorthand
  after.
- Any numbered menu numbers its options and reserves `0` for skip.
