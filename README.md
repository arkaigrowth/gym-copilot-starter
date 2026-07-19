# Gym Co-Pilot Starter

![works with: any coding agent](https://img.shields.io/badge/works%20with-any%20coding%20agent-2ea44f)
![data: plain JSON in git](https://img.shields.io/badge/data-plain%20JSON%20in%20git-1f6feb)
![tooling: python3 · node (optional)](https://img.shields.io/badge/tooling-python3%20%C2%B7%20node%20(optional)-8957e5)
![status: v0.1 starter](https://img.shields.io/badge/status-v0.1%20starter-orange)

> **Talk between sets. Own a history that never lies.**

Your workout tracker is a folder of JSON files plus an AI agent. There's no app.

You talk, the agent logs. Point an AI coding agent (like Codex in the ChatGPT app) at this
folder, say "gym," and dictate your sets between rounds, like *"135 for 8, felt easy."* The agent
writes each set into a JSON file, tells you the next set, and can tell you what you lifted last
time. **The files *are* the app; the agent is the UI.**

---

## The problem

- Workout apps make you tap a screen mid-set, and that friction is exactly what kills
  consistent logging.
- Your training history is locked inside someone else's app, behind an account and an export
  button.
- *"What did I do last time?"* is unanswerable when nobody recorded what the load number
  **meant** (per hand? total? machine stack?)

---

## What you get

- **Just talk between sets.** *"45s, 10 reps, felt easy"*: the agent logs perfectly
  structured JSON and tells you what's next. No taps, no mid-set menus.
- **You own everything.** Plain JSON, on your machine, in git, readable by any capable agent.
  No account, no lock-in, no export button.
- **A history you can trust.** Every set records its `load_basis`, so *"last time"* never lies,
  and a validator (`scripts/check_workouts.py`) catches logging mistakes before you commit.

---

## 60-second quickstart

```bash
# 1. Get the folder onto your machine
git clone https://github.com/arkaigrowth/gym-copilot-starter.git   # or just copy the folder

# 2. Point your AI agent (e.g. Codex in the ChatGPT app) at this folder
#    as its working directory. It auto-reads AGENTS.md and knows the rules.

# 3. At the gym, paste the boot message from QUICKSTART.md and start dictating.

# Optional: validate a session after logging (needs python3):
python3 scripts/check_workouts.py
```

Full walkthrough (creating your own program, the exact first message, how to dictate) is in
**[QUICKSTART.md](QUICKSTART.md)**.

---

## What a reply looks like

Every gym reply follows **CHALKLINE** ([docs/display-protocol.md](docs/display-protocol.md)):
glanceable `**LABEL** data` lines, ending in **SAY**, the one thing to dictate next. After you
say *"50 for 12, felt easy,"* the agent answers like this:

> **LOGGED** 1A-1 Goblet Squat · 50 lb single dumbbell x12 · "felt easy"
> **NOW** ▶ 1A set 2 of 3 · 8-10 reps @RIR2 · rest 120s
> **NEXT** 2A Dumbbell Bench Press · 3x8-12 · load is per hand
> **LEFT** 1A ·· 2A ··· 3A ··· 4A ··· 5A ·· 6A ··
> **SAY** reps when set 2 is done.

Notice the load basis is spelled out (*single dumbbell*), your note is echoed back verbatim, and
there's exactly one next action. That is the whole interaction, one set at a time.

---

## Demo

<!-- TODO: embed an asciinema recording here of one voice-to-JSON round trip: dictating a set
     out loud and the agent logging it into workouts/sessions/*.json. -->

*A short asciinema recording of one voice-to-JSON round trip is planned but not yet recorded.*

---

## How it works

<details>
<summary><strong>From taps-and-lock-in to talk-and-own</strong> (click to expand)</summary>

```mermaid
flowchart LR
    subgraph before["Without it"]
        P1["Tap a screen mid-set"]
        P2["History locked in<br/>someone else's cloud"]
        P3["Last-time is a guess:<br/>per hand? total? stack?"]
    end
    subgraph tool["Gym Co-Pilot Starter"]
        S1["Talk between sets;<br/>the agent writes the JSON"]
        S2["Plain JSON on your<br/>machine, in git"]
        S3["Every set records<br/>its load_basis"]
    end
    subgraph after["What you get"]
        O1["Consistent logging,<br/>zero taps"]
        O2["You own it; any capable<br/>agent can read it"]
        O3["Last-time never lies"]
    end
    P1 --> S1 --> O1
    P2 --> S2 --> O2
    P3 --> S3 --> O3
```

</details>

<details>
<summary><strong>A gym session, end to end</strong> (click to expand)</summary>

```mermaid
sequenceDiagram
    actor L as Lifter
    participant A as AI Agent
    participant F as workouts/ JSON
    participant V as Validator

    L->>A: "Gym time"
    A->>F: read state.json (active + next)
    A-->>L: NOW: first set + last-time
    L->>A: "50 for 12, felt easy"
    A->>F: write the set to today's session file
    A-->>L: LOGGED + the next set
    Note over L,A: one set at a time, no taps
    L->>A: "close it"
    A->>V: python3 scripts/check_workouts.py
    V-->>A: ids resolve, one session open, bases legal
    A-->>L: DONE: session summary + what's next
```

</details>

---

## File map

The repo is small on purpose: read it top to bottom and you understand the whole system.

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

Everything with `example-` in the name is demo data, delete it once you've logged a couple of
your own workouts. The `sessions/` files are the source of truth; `state.json`, `today.json`,
and `derived/` are rebuildable caches you never edit by hand.

---

## How it compares

| Alternative | Best for | The trade-off you're making |
|-------------|----------|------------------------------|
| **Hevy / Strong** | polished, tap-driven mobile logging | Beautiful apps, but you tap a screen mid-set and your data lives in their cloud. |
| **Spreadsheets** | owning your own data | You keep the file, but editing rows and columns mid-workout is brutal. |
| **Notes / voice memos** | zero-friction capture | Nothing to tap-fight, but zero structure: no queryable history, no validation. |
| **Gym Co-Pilot Starter** | talking, then owning the record | Voice-first via an AI agent, local plain-JSON you own, load-basis-aware history, agent-agnostic. |

In prose:

- **Hevy / Strong** are the polished incumbents. Great UI, but it's a *tap-driven* UI, and the
  history is theirs, not yours.
- **Spreadsheets** give you ownership without the app lock-in, but nobody wants to fight cells
  between sets, and there's nothing enforcing that "45" meant per-hand.
- **Notes and voice memos** are the lowest-friction capture there is, and also the least useful
  later: no structure, no history you can query, no validator.
- **Gym Co-Pilot Starter** is the combination those miss: you *talk* (no taps), you *own* plain
  JSON in git, and the data model plus validator make "last time" trustworthy, with any capable
  agent, not one vendor's.

---

## Own your data

The design is deliberately boring where it counts:

- **Plain JSON, in git.** Every workout is a file you can read, diff, back up, and grep. No
  database, no binary blobs, no account.
- **Agent-agnostic.** The rules live in `AGENTS.md` and the specs in `docs/`; any capable
  coding agent can pick this up and behave the same way.
- **Rebuildable caches.** `state.json` and the `derived/` files are conveniences; if one ever
  disagrees with your `sessions/`, the sessions win and the helper scripts rebuild the rest.

---

## Start here

Open **[QUICKSTART.md](QUICKSTART.md)**: it walks you through your first session end to end:
pointing the agent at this folder, creating your own program via
**[docs/template-authoring.md](docs/template-authoring.md)**, the exact first message to paste,
how to dictate, and how to check it worked. The schemas behind it all live in
**[docs/data-model.md](docs/data-model.md)**.

---

## Status & scope

This is a **v0.1 starter kit**, not a finished product. It ships with one example program day and
one example logged session so you can see the shape, then author your own. It works with any
capable coding agent, but it hasn't been battle-tested across every one; expect to tune the
`AGENTS.md` rules to your agent and your routine. Issues and improvements welcome.

---

## Credits & inspiration

Born from a multi-agent steelman review of a personal AI-first workout tracker. The reply format
is the **CHALKLINE** protocol ([docs/display-protocol.md](docs/display-protocol.md)). No external
code dependencies to credit: the Python checker uses only the standard library, and the
rebuilders are plain Node.

---

## License

MIT. See [LICENSE](LICENSE) for the full text.
