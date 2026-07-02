#!/usr/bin/env node
// Build workouts/derived/exercise-history.json from sessions + Hevy import.
//
//   node scripts/workout_history.mjs [--root .]
//
// Output: one entry per movement_id, exposures sorted newest-first.
// - Sets are grouped by (movement_id, load_basis) so "last time" never
//   mixes per-dumbbell numbers with machine-stack numbers.
// - Dropset segments (set_id 6A-1a/1b/1c) collapse into one set with
//   segments preserved and reps summed; top load = heaviest segment.
// - Per-side rows (4A-1L/1R) collapse into one set with per-side detail.
// - Hevy rows (workouts_endpoint.matched_workouts only — the other copy in
//   that file is incomplete) are tagged approximate: true; weight_kg is
//   converted to lb; Hevy has no load_basis so basis falls back to the
//   catalog default and is flagged.
//
// External volume rules (docs/data-model.md):
//   per_dumbbell / per_cable_stack / plate_loaded_per_side: load x reps x 2 when side=both
//   single_dumbbell / machine_stack / barbell_total / external_added / plate_loaded_total: load x reps
//   bodyweight_only / assistance / unknown: 0
import fs from "node:fs";
import path from "node:path";

const args = new Map();
for (let i = 2; i < process.argv.length; i += 2) args.set(process.argv[i], process.argv[i + 1]);
const root = path.resolve(args.get("--root") || ".");
const readJson = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const LB_PER_KG = 2.2046226218;

const catalog = readJson(path.join(root, "workouts/exercises.json"));
const byId = new Map();
const byHevyId = new Map();
const byAlias = new Map();
for (const e of catalog.exercises) {
  byId.set(e.movement_id, e);
  if (e.source_exercise_template_id) byHevyId.set(e.source_exercise_template_id, e);
  for (const a of e.aliases || []) byAlias.set(String(a).trim().toLowerCase(), e);
}
const resolve = (mid) => (byId.get(mid) || byAlias.get(String(mid).trim().toLowerCase()) || null);

function perSideFactor(basis, side) {
  const perSide = ["per_dumbbell", "per_cable_stack", "plate_loaded_per_side"].includes(basis);
  return perSide && side === "both" ? 2 : 1;
}
function externalVolume(basis, side, load, reps) {
  if (["bodyweight_only", "assistance", "unknown"].includes(basis)) return 0;
  if (load == null || reps == null) return 0;
  return load * reps * perSideFactor(basis, side);
}

// ---- collapse session sets into logical sets ----
function parseSetId(setId) {
  // "6A-1a" -> base "6A-1", segment "a"; "4A-1L" -> base "4A-1", side "L"
  const m = String(setId).match(/^(.+?-\d+)([a-z])?([LR])?$/);
  if (!m) return { base: String(setId), segment: null, sideSuffix: null };
  return { base: m[1], segment: m[2] || null, sideSuffix: m[3] || null };
}

function collapseSets(sets) {
  const groups = new Map();
  for (const st of sets) {
    const { base } = parseSetId(st.set_id);
    const key = `${base}|${st.load_basis}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(st);
  }
  const logical = [];
  for (const [key, rows] of groups) {
    const basis = key.split("|")[1];
    const isDropset = rows.length > 1 && rows.some((r) => parseSetId(r.set_id).segment);
    const isPerSide = rows.length > 1 && rows.every((r) => ["left", "right"].includes(r.side));
    if (isDropset) {
      const totalReps = rows.reduce((n, r) => n + (r.reps || 0), 0);
      logical.push({
        set_number: rows[0].planned_set_number,
        side: rows[0].side,
        load_basis: basis,
        kind: "dropset",
        top_load: Math.max(...rows.map((r) => r.load_value ?? 0)),
        total_reps: totalReps,
        segments: rows.map((r) => ({ load: r.load_value, reps: r.reps })),
        external_volume: rows.reduce((n, r) => n + externalVolume(basis, r.side, r.load_value, r.reps), 0),
      });
    } else if (isPerSide) {
      logical.push({
        set_number: rows[0].planned_set_number,
        side: "per_side",
        load_basis: basis,
        kind: "per_side",
        sides: Object.fromEntries(rows.map((r) => [r.side, { load: r.load_value, reps: r.reps }])),
        top_load: Math.max(...rows.map((r) => r.load_value ?? 0)),
        total_reps: rows.reduce((n, r) => n + (r.reps || 0), 0),
        external_volume: rows.reduce((n, r) => n + externalVolume(basis, r.side, r.load_value, r.reps), 0),
      });
    } else {
      for (const r of rows) {
        logical.push({
          set_number: r.planned_set_number,
          side: r.side,
          load_basis: basis,
          kind: "normal",
          load: r.load_value,
          reps: r.reps,
          duration_seconds: r.duration_seconds ?? null,
          external_volume: externalVolume(basis, r.side, r.load_value, r.reps),
        });
      }
    }
  }
  return logical.sort((a, b) => (a.set_number ?? 0) - (b.set_number ?? 0));
}

function summarize(logicalSets) {
  const byBasis = {};
  for (const s of logicalSets) {
    const b = (byBasis[s.load_basis] ??= { sets: [], top_set: null, total_reps: 0, external_volume: 0 });
    b.sets.push(s);
    b.total_reps += s.total_reps ?? s.reps ?? 0;
    b.external_volume += s.external_volume;
    const load = s.top_load ?? s.load ?? 0;
    const reps = s.total_reps ?? s.reps ?? 0;
    if (!b.top_set || (load ?? 0) > (b.top_set.load ?? 0) ||
        ((load ?? 0) === (b.top_set.load ?? 0) && reps > (b.top_set.reps ?? 0))) {
      b.top_set = { load, reps, kind: s.kind };
    }
  }
  return byBasis;
}

const movements = new Map();
function addExposure(movementId, displayName, exposure) {
  if (!movements.has(movementId)) {
    movements.set(movementId, { display_name: displayName, exposures: [] });
  }
  movements.get(movementId).exposures.push(exposure);
}

// ---- sessions (source of truth) ----
const warnings = [];
const sessionsDir = path.join(root, "workouts/sessions");
for (const f of fs.readdirSync(sessionsDir).filter((x) => x.endsWith(".json")).sort()) {
  const s = readJson(path.join(sessionsDir, f));
  for (const ex of s.selected_exercises || []) {
    if (!ex.sets || !ex.sets.length) continue;
    const entry = resolve(ex.movement_id);
    const mid = entry ? entry.movement_id : ex.movement_id;
    if (!entry) warnings.push(`session ${f}: unresolved movement_id ${ex.movement_id}`);
    addExposure(mid, ex.display_name, {
      date: s.date,
      session_id: s.session_id,
      source: "session",
      slot: ex.slot,
      substituted_for_slot: ex.substituted_for_slot ?? null,
      approximate: false,
      by_load_basis: summarize(collapseSets(ex.sets)),
      set_note_count: ex.sets.filter((x) => x.set_notes).length,
    });
  }
}

// ---- Hevy import (approximate) ----
const hevyPath = path.join(root, "workouts/history/hevy-legs-daily-history.json");
if (fs.existsSync(hevyPath)) {
  const hevy = readJson(hevyPath);
  const matched = hevy.workouts_endpoint?.matched_workouts || [];
  for (const w of matched) {
    const date = (w.start_time || "").slice(0, 10);
    for (const ex of w.exercises || []) {
      const entry = byHevyId.get(ex.exercise_template_id);
      if (!entry) {
        warnings.push(`hevy: no catalog match for ${ex.title} (${ex.exercise_template_id})`);
        continue;
      }
      const basis = entry.default_load_basis || "unknown";
      const logical = (ex.sets || []).map((st, i) => {
        const load = st.weight_kg != null ? Math.round(st.weight_kg * LB_PER_KG * 10) / 10 : null;
        return {
          set_number: i + 1, side: "both", load_basis: basis, kind: "normal",
          load, reps: st.reps ?? null, duration_seconds: st.duration_seconds ?? null,
          external_volume: externalVolume(basis, "both", load, st.reps),
        };
      });
      addExposure(entry.movement_id, entry.display_name, {
        date,
        session_id: `hevy:${w.id}`,
        source: "hevy",
        slot: null,
        substituted_for_slot: null,
        approximate: true,
        approximate_reason: "hevy import: kg->lb conversion, load_basis assumed from catalog default",
        title: w.title,
        by_load_basis: summarize(logical),
        set_note_count: ex.notes ? 1 : 0,
      });
    }
  }
}

// ---- write ----
for (const m of movements.values()) m.exposures.sort((a, b) => (a.date < b.date ? 1 : -1));
const out = {
  schema_version: "exercise_history.v0",
  generated_at: new Date().toISOString(),
  source_files: ["workouts/sessions/*.json", "workouts/history/hevy-legs-daily-history.json (matched_workouts)"],
  volume_rules: "see scripts/workout_history.mjs header + docs/data-model.md",
  warnings,
  movements: Object.fromEntries([...movements.entries()].sort()),
};
const outDir = path.join(root, "workouts/derived");
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "exercise-history.json"), JSON.stringify(out, null, 2) + "\n");
console.log(`wrote workouts/derived/exercise-history.json: ${movements.size} movements, ${warnings.length} warning(s)`);
warnings.forEach((w) => console.log("  warn: " + w));
