#!/usr/bin/env node
// Rebuild workouts/state.json from sessions/*.json + templates/index.json.
//
// sessions/*.json are the source of truth; state.json is a derived cache.
// Run this whenever state.json looks stale or after hand-editing sessions:
//   node scripts/workout_state.mjs [--root .] [--dry-run]
//
// Rules:
// - active_session   = the (at most one) session with status in_progress
// - last_completed   = completed session with the newest date
// - position.next_*  = template after the last completed template-linked
//                      session in index order; ad-hoc sessions never advance
//                      position; wraps from w4-4 back to w1-1 (wave reset)
// - deferred         = preserved from the existing state.json (not derivable)
import fs from "node:fs";
import path from "node:path";

const args = new Map();
const flags = new Set();
for (let i = 2; i < process.argv.length; i += 1) {
  const a = process.argv[i];
  if (a === "--dry-run") flags.add(a);
  else { args.set(a, process.argv[i + 1]); i += 1; }
}
const root = path.resolve(args.get("--root") || ".");
const readJson = (p) => JSON.parse(fs.readFileSync(p, "utf8"));

const index = readJson(path.join(root, "workouts/templates/index.json"));
const order = index.templates.map((t) => t.template_id);

const sessionsDir = path.join(root, "workouts/sessions");
const sessions = fs.readdirSync(sessionsDir)
  .filter((f) => f.endsWith(".json"))
  .map((f) => ({ file: `workouts/sessions/${f}`, ...readJson(path.join(sessionsDir, f)) }));

const inProgress = sessions.filter((s) => s.status === "in_progress");
if (inProgress.length > 1) {
  console.error(`ERROR: ${inProgress.length} in_progress sessions (invariant: at most one):`);
  inProgress.forEach((s) => console.error(`  - ${s.file}`));
  process.exit(1);
}

const completed = sessions
  .filter((s) => s.status === "completed")
  .sort((a, b) => (a.date < b.date ? 1 : -1));
const lastCompleted = completed[0] || null;

const lastTemplateLinked = completed.find((s) => order.includes(s.template_id)) || null;
let position = null;
if (lastTemplateLinked) {
  const i = order.indexOf(lastTemplateLinked.template_id);
  const nextId = order[(i + 1) % order.length];
  const entry = index.templates.find((t) => t.template_id === nextId);
  position = {
    week: entry.week,
    next_day: entry.day_number,
    next_template_id: nextId,
    wrapped_wave: (i + 1) >= order.length,
  };
}

const statePath = path.join(root, "workouts/state.json");
const prev = fs.existsSync(statePath) ? readJson(statePath) : {};

// local date, not UTC — staleness rules compare against `date +%F`
const localDate = new Date().toLocaleDateString("en-CA");

const state = {
  schema_version: "workout_state.v0",
  updated_at: localDate,
  program_id: prev.program_id || "my-program",
  position,
  active_session: inProgress.length ? inProgress[0].file : null,
  deferred: prev.deferred || [],
  last_completed: lastCompleted
    ? { session_id: lastCompleted.session_id, date: lastCompleted.date, template_id: lastCompleted.template_id }
    : null,
  note: "Derived cache. sessions/*.json are the source of truth; rebuild with: node scripts/workout_state.mjs",
};

const out = JSON.stringify(state, null, 2) + "\n";
if (flags.has("--dry-run")) {
  process.stdout.write(out);
} else {
  fs.writeFileSync(statePath, out);
  console.log(`wrote workouts/state.json (active: ${state.active_session || "none"}, next: ${position ? position.next_template_id : "unknown"})`);
}
