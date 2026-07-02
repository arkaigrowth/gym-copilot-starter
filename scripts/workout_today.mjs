#!/usr/bin/env node
// Build workouts/today.json — the compact (~3KB) pre-workout card the
// co-pilot reads mid-workout instead of a ~2,500-line template.
//
//   node scripts/workout_today.mjs [--root .] [--template <template_id>]
//
// Sources: workouts/state.json (which template is next), the template,
// workouts/substitutions.json (structured menus, optional),
// workouts/derived/exercise-history.json (last-time hints, optional),
// workouts/constraints.json (active injury constraints, optional).
//
// Staleness contract (checked by scripts/check_workouts.py): today.json
// carries generated_for; if the agent finds the active session's
// template_id differs (ad-hoc day) or state.updated_at is newer, it must
// ignore this file and fall back to the template/ad-hoc flow.
import fs from "node:fs";
import path from "node:path";

const args = new Map();
for (let i = 2; i < process.argv.length; i += 2) args.set(process.argv[i], process.argv[i + 1]);
const root = path.resolve(args.get("--root") || ".");
const readJson = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const maybeJson = (p) => (fs.existsSync(p) ? readJson(p) : null);

const state = maybeJson(path.join(root, "workouts/state.json"));
const templateId = args.get("--template") || state?.position?.next_template_id;
if (!templateId) {
  console.error("no template: pass --template or set position.next_template_id in workouts/state.json");
  process.exit(1);
}
const index = readJson(path.join(root, "workouts/templates/index.json"));
const entry = index.templates.find((t) => t.template_id === templateId);
if (!entry) {
  console.error(`template_id ${templateId} not found in templates/index.json`);
  process.exit(1);
}
const template = readJson(path.join(root, entry.path));
const history = maybeJson(path.join(root, "workouts/derived/exercise-history.json"));
const subsFile = maybeJson(path.join(root, "workouts/substitutions.json"));
const constraints = maybeJson(path.join(root, "workouts/constraints.json"));

function lastFor(movementId, preferBasis) {
  const m = history?.movements?.[movementId];
  if (!m || !m.exposures.length) return null;
  const exact = preferBasis ? m.exposures.find((e) => e.by_load_basis[preferBasis]) : null;
  const exp = exact || m.exposures[0];
  const basis = preferBasis && exp.by_load_basis[preferBasis] ? preferBasis : Object.keys(exp.by_load_basis)[0];
  const b = exp.by_load_basis[basis];
  if (!b) return null;
  return {
    date: exp.date,
    load_basis: basis,
    top_set: b.top_set,
    total_reps: b.total_reps,
    external_volume: b.external_volume,
    approximate: exp.approximate || basis !== (preferBasis || basis),
    source: exp.source,
  };
}

// group template exercises by slot_number
const groups = new Map();
for (const ex of template.exercises) {
  if (!groups.has(ex.slot_number)) groups.set(ex.slot_number, []);
  groups.get(ex.slot_number).push(ex);
}

const dayType = template.day_name; // e.g. "Upper B" — key into substitutions.json
const slots = [...groups.entries()].map(([slotNumber, exs]) => {
  const selection = exs[0].selection || (exs.length > 1 ? "choose_one" : "do_all");
  const options = exs.map((ex) => ({
    slot: ex.slot,
    movement_id: ex.movement_id,
    display_name: ex.display_name,
    is_default: ex.option_letter === "A",
    target: {
      set_rows: ex.target?.set_rows ?? null,
      rep_ranges: ex.target?.rep_ranges ?? [],
      rir: ex.target?.rir ?? null,
      durations_seconds: ex.target?.last_performed_durations_seconds ?? [],
      rest_seconds: ex.rest_seconds ?? ex.target?.rest_seconds ?? null,
    },
    load_basis_default: ex.load_basis_default,
    unilateral: !!ex.unilateral,
    last: lastFor(ex.movement_id, ex.load_basis_default),
  }));
  const extra = subsFile?.day_types?.[dayType]?.[String(slotNumber)];
  const subs = (extra?.options || [])
    .filter((o) => !options.some((x) => x.movement_id === o.movement_id))
    .map((o) => ({ ...o, last: lastFor(o.movement_id, o.load_basis) }));
  return {
    slot_number: slotNumber,
    role: extra?.role ?? null,
    selection,
    superset_id: exs[0].superset_id ?? null,
    options,
    extra_subs: subs,
  };
});

const today = {
  schema_version: "workout_today.v0",
  generated_at: new Date().toISOString(),
  generated_for: {
    template_id: templateId,
    from_state_updated_at: state?.updated_at ?? null,
  },
  display_name: template.display_name,
  week: template.week,
  day_number: template.day_number,
  day_name: template.day_name,
  active_constraints: (constraints?.constraints || constraints || [])
    .filter?.((c) => c.status === "active")
    ?.map((c) => ({ id: c.id, region: c.region, avoid_patterns: c.avoid_patterns, note: c.allow_note })) || [],
  slots,
};

const outPath = path.join(root, "workouts/today.json");
fs.writeFileSync(outPath, JSON.stringify(today, null, 2) + "\n");
const bytes = fs.statSync(outPath).size;
console.log(`wrote workouts/today.json for ${templateId} (${slots.length} slots, ${(bytes / 1024).toFixed(1)}KB)`);
