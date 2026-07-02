#!/usr/bin/env python3
"""Workout data validator (stdlib only, no dependencies).

Checks workouts/*.json for the failure modes that actually happen:
orphan movement_ids, broken template references, out-of-enum values,
multiple in_progress sessions, and state.json drift.

Usage:
    python3 scripts/check_workouts.py [--root PATH] [--json]

Exit code 0 = no errors (warnings allowed), 1 = errors found.

This file is intentionally standalone so it can be copied verbatim into
sibling repos (e.g. gym-copilot-starter). Canonical copy lives in
lifeos-health; re-copy on spec bumps.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

LOAD_BASIS = {
    "per_dumbbell",
    "single_dumbbell",
    "barbell_total",
    "machine_stack",
    "plate_loaded_total",
    "plate_loaded_per_side",
    "per_cable_stack",
    "external_added",
    "assistance",
    "bodyweight_only",
    "unknown",
}
SIDES = {"both", "left", "right", "alternating"}
SESSION_STATUS = {"in_progress", "completed", "abandoned"}
EXERCISE_STATUS = {"planned", "in_progress", "completed", "skipped"}
SET_STATUS = {"completed", "skipped"}
SESSION_SCHEMAS = {"workout_session.v0", "workout_session.v1"}
TEMPLATE_SCHEMAS = {"workout_template.v1", "workout_template.v2"}
CATALOG_SCHEMAS = {"workout_exercises.v1", "workout_exercises.v2"}
SET_ID_RE = re.compile(r"^[A-Z]?\d+[A-Z]?-\d+[a-z]?(?:[LR])?$")
# load_basis_default may additionally be the ask-first sentinel (never valid on a logged set)
DEFAULT_ONLY_BASIS = {"confirm_load_basis"}


def load_json(path, errors):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        errors.append(f"{path}: unreadable or invalid JSON: {exc}")
        return None


def check_workouts(root):
    root = Path(root)
    errors: list[str] = []
    warnings: list[str] = []
    wdir = root / "workouts"
    if not wdir.is_dir():
        return ["workouts/ directory missing"], warnings

    # --- catalog ---
    catalog_ids: set[str] = set()
    alias_map: dict[str, str] = {}
    hevy_template_ids: set[str] = set()
    catalog_path = wdir / "exercises.json"
    catalog = load_json(catalog_path, errors) if catalog_path.exists() else None
    if catalog is None:
        errors.append("workouts/exercises.json missing or unreadable")
    else:
        if catalog.get("schema_version") not in CATALOG_SCHEMAS:
            warnings.append(f"exercises.json: unknown schema_version {catalog.get('schema_version')!r}")
        for i, e in enumerate(catalog.get("exercises", [])):
            mid = e.get("movement_id")
            if not mid:
                errors.append(f"exercises.json[{i}]: missing movement_id")
                continue
            if mid in catalog_ids:
                errors.append(f"exercises.json: duplicate movement_id {mid}")
            catalog_ids.add(mid)
            if "-" in mid:
                warnings.append(f"exercises.json: movement_id {mid} is not snake_case")
            for alias in e.get("aliases", []) or []:
                alias_map.setdefault(str(alias).strip().lower(), mid)
            if e.get("default_load_basis") not in LOAD_BASIS | DEFAULT_ONLY_BASIS:
                warnings.append(f"exercises.json {mid}: default_load_basis {e.get('default_load_basis')!r} not in enum")
            if e.get("source_exercise_template_id"):
                hevy_template_ids.add(e["source_exercise_template_id"])

    def resolves(mid):
        return mid in catalog_ids or str(mid).strip().lower() in alias_map

    # --- templates ---
    template_ids: set[str] = set()
    index_path = wdir / "templates" / "index.json"
    index = load_json(index_path, errors) if index_path.exists() else None
    if index:
        for entry in index.get("templates", []):
            template_ids.add(entry.get("template_id"))
            rel = entry.get("path")
            if rel and not (root / rel).exists():
                errors.append(f"templates/index.json: path does not exist: {rel}")

    template_files = (
        sorted(p for p in (wdir / "templates").glob("*.json") if p.name != "index.json")
        if (wdir / "templates").is_dir()
        else []
    )
    for tp in template_files:
        t = load_json(tp, errors)
        if t is None:
            continue
        if t.get("schema_version") not in TEMPLATE_SCHEMAS:
            warnings.append(f"{tp.name}: unknown schema_version {t.get('schema_version')!r}")
        tid = t.get("template_id")
        if tid and tid != tp.stem:
            warnings.append(f"{tp.name}: template_id {tid!r} does not match filename")
        if tid and index and tid not in template_ids:
            errors.append(f"{tp.name}: template_id {tid!r} missing from templates/index.json")
        for ex in t.get("exercises", []):
            mid = ex.get("movement_id")
            if mid and not resolves(mid):
                errors.append(f"{tp.name} slot {ex.get('slot')}: movement_id {mid!r} not in catalog")
            sel = ex.get("selection")
            if sel is not None and sel not in {"choose_one", "do_all"}:
                errors.append(f"{tp.name} slot {ex.get('slot')}: selection {sel!r} invalid")
            lb = ex.get("load_basis_default")
            if lb is not None and lb not in LOAD_BASIS | DEFAULT_ONLY_BASIS:
                warnings.append(f"{tp.name} slot {ex.get('slot')}: load_basis_default {lb!r} not in enum")

    # --- sessions ---
    in_progress: list[str] = []
    session_status: dict[str, str] = {}
    session_dates: dict[str, str] = {}
    sdir = wdir / "sessions"
    for sp in sorted(sdir.glob("*.json")) if sdir.is_dir() else []:
        s = load_json(sp, errors)
        if s is None:
            continue
        name = sp.name
        if s.get("schema_version") not in SESSION_SCHEMAS:
            warnings.append(f"{name}: unknown schema_version {s.get('schema_version')!r}")
        status = s.get("status")
        if status not in SESSION_STATUS:
            errors.append(f"{name}: status {status!r} not in {sorted(SESSION_STATUS)}")
        elif status == "in_progress":
            in_progress.append(name)
        sid = s.get("session_id")
        if sid:
            session_status[sid] = status
            session_dates[sid] = s.get("date", "")
        tid = s.get("template_id")
        if tid and not tid.startswith("ad-hoc-") and index and tid not in template_ids:
            errors.append(f"{name}: template_id {tid!r} not in templates/index.json (use ad-hoc-* for improvised sessions)")
        seen_set_ids: set[str] = set()
        for ex in s.get("selected_exercises", []):
            mid = ex.get("movement_id")
            slot = ex.get("slot")
            if mid and not resolves(mid):
                errors.append(f"{name} slot {slot}: movement_id {mid!r} not in catalog — add a catalog entry or fix the id")
            ex_status = ex.get("status")
            if ex_status is not None and ex_status not in EXERCISE_STATUS:
                errors.append(f"{name} slot {slot}: exercise status {ex_status!r} invalid")
            lb_default = ex.get("load_basis_default")
            if lb_default is not None and lb_default not in LOAD_BASIS | DEFAULT_ONLY_BASIS:
                errors.append(f"{name} slot {slot}: load_basis_default {lb_default!r} not in enum")
            for st in ex.get("sets", []):
                sid_ = st.get("set_id", "?")
                if sid_ in seen_set_ids:
                    errors.append(f"{name}: duplicate set_id {sid_}")
                seen_set_ids.add(sid_)
                if not SET_ID_RE.match(str(sid_)):
                    warnings.append(f"{name}: set_id {sid_!r} does not match expected pattern")
                if st.get("load_basis") not in LOAD_BASIS:
                    errors.append(f"{name} set {sid_}: load_basis {st.get('load_basis')!r} not in enum")
                if st.get("side") not in SIDES:
                    errors.append(f"{name} set {sid_}: side {st.get('side')!r} not in enum")
                if st.get("status") not in SET_STATUS:
                    warnings.append(f"{name} set {sid_}: set status {st.get('status')!r} unexpected")
                reps = st.get("reps")
                if reps is not None and not isinstance(reps, int):
                    errors.append(f"{name} set {sid_}: reps must be int or null, got {reps!r}")
                lv = st.get("load_value")
                if lv is not None and not isinstance(lv, (int, float)):
                    errors.append(f"{name} set {sid_}: load_value must be number or null, got {lv!r}")
                if lv is None and st.get("load_basis") not in {"bodyweight_only", "unknown"} and not st.get("set_notes"):
                    warnings.append(f"{name} set {sid_}: load_value null with no explanatory set_notes")
                rir = st.get("rir")
                if rir is not None and not isinstance(rir, (int, float, str)):
                    errors.append(f"{name} set {sid_}: rir must be number, string, or null")

    if len(in_progress) > 1:
        errors.append(f"multiple in_progress sessions: {in_progress} (invariant: at most one)")

    # --- state.json cross-checks ---
    state_path = wdir / "state.json"
    if state_path.exists():
        state = load_json(state_path, errors)
        if state:
            active = state.get("active_session")
            if active:
                ap = root / active
                if not ap.exists():
                    errors.append(f"state.json: active_session path does not exist: {active}")
                else:
                    s = load_json(ap, errors)
                    if s and s.get("status") != "in_progress":
                        errors.append(
                            f"state.json: active_session {active} has status {s.get('status')!r}, expected in_progress"
                        )
            elif in_progress:
                errors.append(f"state.json: active_session is null but {in_progress[0]} is in_progress")
            nt = (state.get("position") or {}).get("next_template_id")
            if nt and index and nt not in template_ids:
                errors.append(f"state.json: next_template_id {nt!r} not in templates/index.json")
            lc = state.get("last_completed") or {}
            lc_id = lc.get("session_id")
            if lc_id and lc_id in session_status and session_status[lc_id] != "completed":
                errors.append(f"state.json: last_completed {lc_id} has status {session_status[lc_id]!r}")
            completed_dates = [d for i, d in session_dates.items() if session_status.get(i) == "completed"]
            if lc.get("date") and completed_dates and lc["date"] < max(completed_dates):
                warnings.append("state.json: last_completed is older than the newest completed session — run the rebuild script")

    # --- constraints.json ---
    c_path = wdir / "constraints.json"
    if c_path.exists():
        cons = load_json(c_path, errors)
        if cons is not None:
            items = cons.get("constraints", cons) if isinstance(cons, dict) else cons
            if not isinstance(items, list):
                errors.append("constraints.json: expected a list of constraints")
            else:
                for i, c in enumerate(items):
                    if not isinstance(c, dict) or not c.get("id") or c.get("status") not in {"active", "resolved"}:
                        errors.append(f"constraints.json[{i}]: needs id and status active|resolved")
                    for mid in c.get("avoid_movement_ids", []) if isinstance(c, dict) else []:
                        if not resolves(mid):
                            warnings.append(f"constraints.json[{i}]: avoid_movement_id {mid!r} not in catalog")

    # --- derived files (optional) ---
    hist_path = wdir / "derived" / "exercise-history.json"
    if hist_path.exists():
        hist = load_json(hist_path, errors)
        if hist:
            for mid in (hist.get("movements") or {}):
                if not resolves(mid):
                    warnings.append(f"derived/exercise-history.json: movement {mid!r} not in catalog")

    today_path = wdir / "today.json"
    if today_path.exists():
        today = load_json(today_path, errors)
        if today:
            gen_for = (today.get("generated_for") or {}).get("template_id")
            if state_path.exists():
                state = load_json(state_path, []) or {}
                nt = (state.get("position") or {}).get("next_template_id")
                if gen_for and nt and gen_for != nt:
                    warnings.append(
                        f"today.json was generated for {gen_for!r} but state points at {nt!r} — regenerate or ignore it"
                    )

    return errors, warnings


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--root", default=".", help="repo root (default: cwd)")
    ap.add_argument("--json", action="store_true", help="machine-readable output")
    args = ap.parse_args()

    errors, warnings = check_workouts(args.root)
    if args.json:
        print(json.dumps({"ok": not errors, "errors": errors, "warnings": warnings}, indent=2))
    else:
        for e in errors:
            print(f"ERROR: {e}")
        for w in warnings:
            print(f"warn:  {w}")
        print(f"{'OK' if not errors else 'FAIL'} — {len(errors)} error(s), {len(warnings)} warning(s)")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
