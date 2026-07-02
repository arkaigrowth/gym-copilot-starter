# Authoring Your Own Program

The starter ships with one example day (`Full Body A`). To track *your* routine,
you don't hand-write JSON — you paste your program into a thread and the agent
generates the files, then you review them together.

## What the agent creates

From your routine description, the agent writes:

- one `workouts/templates/<your-day>.json` per training day (`workout_template.v2`)
- an updated `workouts/templates/index.json` listing each new template
- any missing `workouts/exercises.json` entries for movements not already in the
  catalog (`workout_exercises.v2`)

Then you check it: `python3 scripts/check_workouts.py`.

## How to describe your routine

Plain language is fine. For each day, list the movements in order, and for each
movement give: sets × rep range, how hard (RIR or "leave 2 in the tank"), and rest.
Mention if a slot is a "pick one of these" choice, and if a movement is done per
side (like split squats or single-arm rows).

You don't need to know load numbers — those get logged when you actually train.

## Copy-paste authoring prompt

Paste this into the agent, then paste your routine under it:

```
Author workout templates from the routine below, following docs/data-model.md.

For each training day, create a workout_template.v2 file in workouts/templates/
and add it to workouts/templates/index.json. For every movement:
- resolve it against workouts/exercises.json (check movement_id + aliases);
- if it's not in the catalog, add a workout_exercises.v2 entry for it
  (snake_case movement_id, display_name, a few aliases, primary_pattern,
  primary/secondary muscles, equipment, default_load_basis, permanent_notes);
- pick load_basis_default from the load_basis enum in docs/data-model.md.

Use target.rep_ranges as an array of hyphen strings (one per set, e.g. "8-12"),
target.rir as a string, and rest_seconds in seconds. Mark selection "choose_one"
for pick-one slots and "do_all" otherwise. Set unilateral: true for per-side work.

When you're done, run python3 scripts/check_workouts.py and show me each new
template so I can confirm the movements and targets before we save.

My routine:
[paste your routine here]
```

## Worked mini-example

You paste:

> Day: Push A.
> 1) Dumbbell bench press — 3 sets of 8-12, leave about 2 in the tank, rest ~2 min.
> 2) Then either overhead dumbbell press or lateral raises, 3 sets of 12-15, rest 90s.
> 3) Finish with hammer curls, 2 sets of 12-15, near failure.

The agent produces one template exercise like this (slot 1):

```json
{
  "sequence": 1,
  "slot": "1A",
  "slot_number": 1,
  "option_letter": "A",
  "selection": "do_all",
  "movement_id": "dumbbell_bench_press",
  "display_name": "Dumbbell Bench Press",
  "target": {
    "set_rows": 3,
    "rep_ranges": ["8-12", "8-12", "8-12"],
    "rir": "2",
    "rest_seconds": 120
  },
  "load_basis_default": "per_dumbbell",
  "unilateral": false,
  "note_lines": ["Load is per hand.", "Stop about 2 reps shy of failure."]
}
```

Slot 2 becomes two entries sharing `slot_number: 2` with `selection:
"choose_one"` (options `2A` overhead press and `2B` lateral raise), and slot 3 is
the hammer curl. `dumbbell_bench_press`, `overhead_press_dumbbell`,
`lateral_raise_dumbbell`, and `hammer_curl_dumbbell` already exist in the starter
catalog, so no new catalog entries are needed here.

If you'd named a movement the catalog doesn't have — say "pec deck" — the agent
would add a `workout_exercises.v2` entry first:

```json
{
  "schema_version": "workout_exercises.v2",
  "movement_id": "pec_deck",
  "display_name": "Pec Deck",
  "aliases": ["pec deck", "machine fly", "butterfly"],
  "primary_pattern": "horizontal_press",
  "primary_muscles": ["chest"],
  "secondary_muscles": ["front delts"],
  "equipment": "machine",
  "default_load_basis": "machine_stack",
  "permanent_notes": ["Load is the machine stack number.", "Squeeze at the midline; keep the shoulders down."],
  "updated_at": "2026-01-05"
}
```

## After authoring

Once your program is in, update `workouts/state.json` so `position.next_template_id`
points at the day you'll do first (or just run `node scripts/workout_state.mjs` to
rebuild it from your sessions). Then delete the `example-*.json` files — the
example template, its index entry, and the example session — so your history
starts clean.
