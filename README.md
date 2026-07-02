# Gym Co-Pilot Starter

**Your workout tracker is a folder of JSON files plus an AI agent. There's no app.**

You talk, the agent logs. Point an AI coding agent (like Codex in the ChatGPT app)
at this folder, say "gym," and dictate your sets between rounds — "135 for 8, felt
easy." The agent writes each set into a JSON file, tells you the next set, and can
tell you what you lifted last time. The files *are* the app; the agent is the UI.

Why a folder of files instead of an app:

- It's yours. Plain JSON, on your machine, in git. No account, no export.
- Any capable agent can read and write it — you're not locked into one tool.
- History is a real question with a real answer, because every set records what
  the load number means (per hand? total? machine stack?), so "last time" never
  lies.

## File map

```
gym-copilot-starter/
├── README.md                  ← you are here
├── QUICKSTART.md              ← do this first: your first session, end to end
├── AGENTS.md                  ← the rules the agent auto-loads (how it behaves)
├── docs/
│   ├── data-model.md          ← the JSON schemas, load_basis enum, volume math
│   ├── display-protocol.md    ← CHALKLINE: how the agent formats replies
│   └── template-authoring.md  ← how to turn YOUR routine into templates
├── workouts/
│   ├── exercises.json         ← movement catalog (the source of truth for ids)
│   ├── constraints.json       ← things to train around (empty to start)
│   ├── state.json             ← pointer: what's active, what's next (rebuildable)
│   ├── templates/
│   │   ├── index.json         ← lists your program days
│   │   └── example-full-body-a.json   ← one example day
│   └── sessions/
│       └── example-2026-01-05-full-body-a.json  ← one example logged workout
└── scripts/
    ├── check_workouts.py      ← validates the files (run after logging)
    ├── workout_state.mjs      ← rebuilds state.json from your sessions
    ├── workout_history.mjs    ← builds per-exercise history from your sessions
    └── workout_today.mjs      ← builds a compact "today card" for the next day
```

Everything with `example-` in the name is demo data — delete it once you've logged
a couple of your own workouts.

## Start here

Open **[QUICKSTART.md](QUICKSTART.md)**. It walks you through your first session
end to end: pointing the agent at this folder, creating your own program, the exact
first message to paste, how to dictate, and how to check it worked.
