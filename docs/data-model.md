# Data Model

Every file under `workouts/` is plain JSON. This doc is the contract: the agent
writes files that match these shapes, and `scripts/check_workouts.py` enforces
them. `schema_version` strings are the compatibility gate — don't change them
casually.

Layer summary:

- **Sessions are the source of truth.** `state.json`, `today.json`, and anything
  under `derived/` are rebuildable caches. If a cache disagrees with the sessions,
  the sessions are right — rebuild the cache.
- Three note layers: **permanent** movement notes (in the catalog), **session**
  notes (one workout), and **set** notes (one performed set).

---

## `workouts/exercises.json` — movement catalog (`workout_exercises.v2`)

Top level: `{ "schema_version": "workout_exercises.v2", "updated_at": "YYYY-MM-DD",
"exercises": [ ...entries ] }`.

Each entry:

| field | meaning |
|---|---|
| `schema_version` | `"workout_exercises.v2"` |
| `movement_id` | stable snake_case id, e.g. `dumbbell_bench_press`. This is what sets point at. |
| `display_name` | human name, e.g. `"Dumbbell Bench Press"` |
| `aliases` | other spellings the athlete might say (`"db bench"`, `"flat db press"`). The lookup falls back to these. |
| `primary_pattern` | movement pattern, e.g. `squat`, `hinge`, `horizontal_press`, `vertical_pull` |
| `primary_muscles` | array of muscle names |
| `secondary_muscles` | array of muscle names |
| `equipment` | one of `dumbbell`, `barbell`, `cable`, `machine`, `bodyweight`, `rings`, `kettlebell`, `parallettes`, `band`, `other` |
| `default_load_basis` | the load basis to assume for this movement (see enum below) |
| `permanent_notes` | cues/setup that are true every time (not session-specific) |
| `updated_at` | `YYYY-MM-DD` |

The catalog is the guardrail: a set's `movement_id` must resolve here (by id or
alias) before it's written. If it doesn't, the agent asks and adds an entry.

---

## `workouts/templates/*.json` — planned program (`workout_template.v2`)

A template is a plan: slots, options, rep targets, rest. It is not a log.

Top level:

```
{
  "schema_version": "workout_template.v2",
  "template_id": "example-full-body-a",   // matches the id in templates/index.json
  "display_name": "Example Full Body A",
  "day_name": "Full Body A",              // the day-type key (used by today.json / substitutions)
  "slot_rule": "…prose describing how slots/options work…",
  "exercises": [ ...template exercises ]
}
```

Each template exercise:

| field | meaning |
|---|---|
| `sequence` | integer order across the whole template |
| `slot` | label like `"1A"`, `"3B"` |
| `slot_number` | the number part (`1`, `3`) — options that share a slot_number are alternatives |
| `option_letter` | the letter part (`"A"`, `"B"`) |
| `selection` | `"choose_one"` (pick one lettered option for the day) or `"do_all"` (perform every option in the slot) |
| `movement_id` | resolves in the catalog |
| `display_name` | human name |
| `target.set_rows` | planned number of sets |
| `target.rep_ranges` | array of range **strings**, one per planned set, e.g. `["8-12","8-12","8-12"]`. Use a hyphen, never a tilde. |
| `target.rir` | target reps-in-reserve as a string, e.g. `"2"` or `"1-2"` |
| `target.rest_seconds` | rest between sets |
| `load_basis_default` | expected load basis for this movement in this plan |
| `unilateral` | `true` if logged per side |
| `note_lines` | array of short cue/setup lines |

`rep_ranges` length should equal `set_rows`.

### `workouts/templates/index.json` (`workout_template_index.v1`)

Lists every template so scripts can find them:

```
{
  "schema_version": "workout_template_index.v1",
  "templates": [
    { "template_id": "...", "display_name": "...", "day_name": "...",
      "week": null, "day_number": 1, "path": "workouts/templates/<file>.json" }
  ]
}
```

`week` and `day_number` drive program-position advancement in
`scripts/workout_state.mjs`; for a non-periodized program `week` can be `null`.

---

## `workouts/sessions/*.json` — performed workout (`workout_session.v1`)

The source of truth. Filename: `<YYYY-MM-DD>-<slug>.json` (example files are
prefixed `example-` so you can delete them all at once).

Top level:

| field | meaning |
|---|---|
| `schema_version` | `"workout_session.v1"` |
| `session_id` | `YYYY-MM-DD-slug` |
| `date` | `YYYY-MM-DD` |
| `status` | `in_progress` \| `completed` \| `abandoned` (at most one `in_progress` across all sessions) |
| `template_id` | a real id from the index, or `ad-hoc-<slug>` for an unplanned session |
| `display_name` | human name |
| `session_notes` | array of notes for this whole workout |
| `selected_exercises` | array of session exercises |

Each session exercise:

| field | meaning |
|---|---|
| `slot` | slot label being worked (`"6A"`) |
| `movement_id` | the movement **actually performed** (resolves in catalog) |
| `display_name` | human name |
| `role` | short role label (`"horizontal press"`) |
| `status` | `planned` \| `in_progress` \| `completed` \| `skipped` |
| `skip_reason` | present only when `status` is `skipped` |
| `substituted_for_slot` | present when the movement replaced a planned slot's option — set to that slot (`"6A"`). See guardrail below. |
| `target` | same shape as the template target |
| `load_basis_default` | expected basis |
| `session_notes` | notes for this exercise today |
| `sets` | array of set logs |

Each set:

| field | meaning |
|---|---|
| `set_id` | `"2A-1"`. Per-side rows use an `L`/`R` suffix: `"5A-1L"`, `"5A-1R"`. Dropset segments use a lowercase letter: `"6A-1a"`, `"6A-1b"`, `"6A-1c"`. |
| `planned_set_number` | which planned set this row belongs to (per-side rows and dropset segments of one set share the same number) |
| `side` | `both` \| `left` \| `right` \| `alternating` |
| `load_value` | number, `0` for bodyweight, or `null` **only** with an explaining `set_notes` |
| `load_unit` | e.g. `"lb"` |
| `load_basis` | see enum — the basis that actually applied to this set |
| `reps` | integer, or `null` for a pure-duration hold |
| `duration_seconds` | present for timed holds (planks, carries); optional otherwise |
| `rir` | reps in reserve, or `null` |
| `status` | `completed` \| `skipped` |
| `set_notes` | free text; store the athlete's words verbatim |

**Substitution guardrail.** Never log one movement's numbers under another
movement's `movement_id`. If slot 6A's planned option was Hammer Curl and the
athlete did lateral raises, the exercise gets `movement_id:
"lateral_raise_dumbbell"` **and** `substituted_for_slot: "6A"`. Choosing a
different lettered option that's already in the slot (3A ring row vs 3B lat
pulldown) is a normal `choose_one` selection, not a substitution — no
`substituted_for_slot` needed.

**`set_log_format_example`.** Every session file ends with one example set object,
so an agent that opens only the session file learns the exact write format.

---

## `workouts/state.json` — program pointer (`workout_state.v0`, derived)

```
{
  "schema_version": "workout_state.v0",
  "updated_at": "YYYY-MM-DD",
  "program_id": "example-full-body",
  "position": { "week": null, "next_day": 1, "next_template_id": "example-full-body-a" },
  "active_session": null,                 // path to the in_progress session, or null
  "deferred": [],                         // template_ids pushed to do next (not derivable)
  "last_completed": { "session_id": "...", "date": "...", "template_id": "..." }
}
```

Rebuild it with `node scripts/workout_state.mjs`, which recomputes from the
sessions + template index: `active_session` = the one `in_progress` session,
`last_completed` = newest completed session, `position.next_*` = the template
after the last completed template-linked session (ad-hoc sessions never advance
position). `deferred` is preserved from the previous state (it's a choice, not
derivable).

---

## `workouts/constraints.json` — train-around list (`workout_constraints.v0`)

Empty by default (`{"schema_version":"workout_constraints.v0","constraints":[]}`).
Each constraint:

```
{
  "id": "left-knee",
  "region": "left knee",
  "status": "active",                 // active | resolved
  "avoid_patterns": ["lunge"],        // movement patterns to filter out of menus
  "avoid_movement_ids": ["bulgarian_split_squat_dumbbell"],
  "allow_note": "cranky knee — keep it pain-free, regress before skipping",
  "started": "YYYY-MM-DD",
  "last_reviewed": "YYYY-MM-DD"
}
```

Active constraints are what the co-pilot surfaces on the FLAG line and uses to
auto-filter substitution menus, so the athlete doesn't have to re-state them every
session. (Example above uses a generic "cranky knee" — fill in your own.)

---

## `workouts/substitutions.json` — structured menus (`workout_substitutions.v0`, optional)

Not shipped in the starter, but `scripts/workout_today.mjs` reads it if present.
Shape: `day_types → slot_number → menu`, so substitution options live once per
day-type instead of being duplicated in every template.

```
{
  "schema_version": "workout_substitutions.v0",
  "day_types": {
    "Full Body A": {
      "3": {
        "role": "horizontal/vertical pull",
        "selection": "choose_one",
        "options": [
          { "movement_id": "ring_row", "label": "Ring Row", "option_letter": "A",
            "load_basis": "bodyweight_only", "tier": "menu", "caveat": "adjust feet for difficulty" }
        ],
        "extra": [
          { "movement_id": "one_arm_dumbbell_row", "label": "One-Arm DB Row",
            "load_basis": "per_dumbbell", "tier": "exact_sub", "caveat": "" }
        ],
        "pt_regression": { "movement_id": "band_row", "label": "Band Row", "caveat": "1-2 easy sets" }
      }
    }
  }
}
```

`tier` is `menu` (a first-class option), `exact_sub` (a close swap), or
`pt_regression` (a rehab-style easy option).

---

## `load_basis` — what the load number means

Always record what a load number represents, so history never compares apples to
oranges. Dictation inference is how you turn what the athlete says into a basis.

| value | meaning | dictation |
|---|---|---|
| `per_dumbbell` | one dumbbell in each hand; number is per hand | "45s" → 45 per hand |
| `single_dumbbell` | one dumbbell/kettlebell total | "one 50" / "50 goblet" |
| `barbell_total` | total bar load including the bar if known | "135 on the bar" |
| `machine_stack` | the number shown on the stack | "stack at 120" |
| `plate_loaded_total` | plate-loaded machine, total plates on | "two plates total" |
| `plate_loaded_per_side` | plate-loaded machine, plates per side | "a plate a side" |
| `per_cable_stack` | one cable stack per side (dual-cable movements) | "20 a side" |
| `external_added` | added load only (vest, belt, chains, backpack) | "35 vest" → 35 external_added |
| `assistance` | assistance load on an assisted-bodyweight machine | "60 assist" |
| `bodyweight_only` | no external load | log `load_value: 0` |
| `unknown` | messy import only; avoid during live logging | — |

Plus one sentinel: **`confirm_load_basis`** — allowed only as a
`load_basis_default` placeholder meaning "ask before the first set." It must
**never** appear on a logged set; by the time you write a set you know the basis.

### External volume math (per set)

Used by `scripts/workout_history.mjs` to compute training volume:

- `per_dumbbell`, `per_cable_stack`, `plate_loaded_per_side`:
  `load × reps × 2` when `side` is `both` (both limbs loaded); `× 1` for a
  single-side row.
- `single_dumbbell`, `machine_stack`, `barbell_total`, `external_added`,
  `plate_loaded_total`: `load × reps`.
- `bodyweight_only`, `assistance`, `unknown`: `0` (rep count and difficulty notes
  carry the trend instead of external volume).

### Dropset counting

When you display a count, planned sets are primary and rows go in parentheses:
"2 sets (4 rows)". A dropset counts as **one** planned set with segments `a`/`b`/`c`
that share one `planned_set_number`; the segment reps sum to the set's total reps.
Per-side pairs are similar: `L` + `R` are two rows of one planned set.
