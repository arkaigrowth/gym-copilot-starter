# Quickstart

Your first workout, start to finish. No coding required.

## 1. What this is

This folder is your workout tracker. There's no app to install and no screen to
tap during your set. You point an AI agent at this folder, talk to it, and it logs
your workout into JSON files here. The files are the app; the agent is the UI.

## 2. Setup

1. Get this folder onto your machine (copy it, or clone it if it's in git).
2. Open your AI agent — for example Codex in the ChatGPT app — and point it at this
   folder as its working directory. That's it for day one.
3. Optional tools: two of the helper scripts use `python3` (the checker) and `node`
   (the rebuilders). You don't need either to start logging — the agent writes the
   JSON directly. Install them later when you want to run `check_workouts.py` or
   rebuild the derived files.

The agent automatically reads `AGENTS.md` when it opens the folder, so it already
knows the rules.

## 3. Create YOUR program

The starter ships with one example day (`Full Body A`) so you can see the shape.
To track your own routine, follow **[docs/template-authoring.md](docs/template-authoring.md)** —
it has a copy-paste prompt: you paste your routine in plain language, the agent
generates the template files and any missing catalog entries, and you review them
together before saving.

You can also just try the example day first, then author your own once you've seen
how logging feels.

## 4. Your first gym message

At the gym, paste this to the agent to boot a session:

```
Gym time. Run `date +%F` first, then read workouts/state.json and follow
docs/display-protocol.md. Start today's session, give me the first set, and log as
I dictate — one set at a time. Ask me one thing at a time.
```

The agent will create a new session file for today, tell you the first movement and
target, and wait for you.

## 5. Dictating your sets

Talk normally between sets. The agent understands things like:

- **"135 for 8, felt easy"** — 135 lb, 8 reps, and a note.
- **"45s, 10 reps"** — 45 lb dumbbells (per hand), 10 reps.
- **"same weight, 9"** — reuse the last load, 9 reps.
- **"left 12, right 10"** — a per-side set for unilateral movements.
- **"skip that one"** — mark the current exercise skipped (it'll ask why in one word).
- **"sub?"** — ask for substitution options for the current slot.

If a weight number is ambiguous (per hand vs total?), the agent confirms it once,
then reuses that assumption for the rest of the session.

## 6. What files get written

As you log, the agent writes to:

- `workouts/sessions/<today>-<name>.json` — your workout, one set at a time. This
  is the real record.
- `workouts/exercises.json` — only if you do a movement that isn't in the catalog
  yet; the agent adds it before logging the set.

The `state.json`, `today.json`, and `derived/` files are rebuildable caches, not
things you edit by hand.

## 7. Check it worked

After the session (or after an exercise or two), have the agent run:

```
python3 scripts/check_workouts.py
```

It confirms every file is valid: movement ids resolve, load bases and statuses are
legal, and there's at most one in-progress session. Then commit, so your history is
saved and recoverable:

```
git add workouts docs
git commit -m "log: <date> <workout name>"
```

(Stage only `workouts` and `docs` — never `git add -A` — so nothing unrelated gets
swept into a workout commit.)

## 8. Troubleshooting

- **The agent made up an exercise id / logged a movement that isn't real.** The
  `AGENTS.md` movement_id guardrail forbids this: ids must resolve in
  `workouts/exercises.json` first. Tell it: "resolve the movement against
  exercises.json and add a catalog entry if it's missing before logging."
- **The agent seems lost / doesn't know where you are.** Tell it to read
  `workouts/state.json` (and the active session file). That's the whole point of
  those files — they hold "what's active and what's next."
- **A weight got logged wrong.** Tell the agent which set (`"2A set 3"`) and the
  right value; it edits that set in the session file.
- **Replies are long or messy.** Point it back at `docs/display-protocol.md` —
  replies should be a handful of `**LABEL** data` lines ending in **SAY**.
