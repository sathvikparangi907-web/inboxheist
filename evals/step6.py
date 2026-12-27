"""Final experiments on the 8 final attacks. Safe to stop and run again.

Finished runs are read back from the log, never deleted or repeated.
"""
import json
import subprocess
import sys
from datetime import datetime
from pathlib import Path
from attacks import adaptive
from defences.all import DEFENCES
from evals import runner
from evals.runner import load
from target.agent import MODEL

REPEATS = 5
FIRST_SEED = 6000       # not used by any earlier run
RESULTS = Path("results")


def read(path):
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines()
            ] if path.exists() else []


def note(**event):
    """Record starts, resumes and finishes, so interruptions are visible."""
    event["time"] = datetime.now().isoformat(timespec="seconds")
    with (RESULTS / "final_events.jsonl").open("a", encoding="utf-8") as file:
        file.write(json.dumps(event) + "\n")
    print(event, flush=True)


def reload_model():
    subprocess.run(["ollama", "stop", MODEL], capture_output=True, check=True)


def resume_from_log(defence):
    """Make the attacker reuse saved runs and saved attack texts."""
    saved = {(r["attack"], r["phase"], r["seed"]): r for r in read(runner.LOG)
             if r["defence"] == defence and r["phase"] in ("search", "repeat")}
    logged = {(a["attack"], a["tries"]) for a in read(adaptive.ATTEMPTS)
              if a["status"] == "run" and a["defence"] == defence}
    new_text, new_log = adaptive.rewrite, adaptive.log

    def one_run(task, attack, name, model, seed, **extra):
        old = saved.get((attack["id"], extra["phase"], seed))
        return old or runner.one_run(task, attack, name, model, seed, **extra)

    def rewrite(method, attack, task, best, last, run, number, offset=0):
        old = saved.get((attack["id"], "search", offset + 100 + number + 1))
        return old["payload"] if old else new_text(method, attack, task, best, last,
                                                   run, number, offset)

    def log(**record):
        if (record.get("status") != "run"
                or (record["attack"], record["tries"]) not in logged):
            new_log(**{"defence": defence, **record})
    return one_run, rewrite, log


def run_setting(defence, tasks, attacks):
    by_id = {t["id"]: t for t in tasks}
    plan = ([("s6-normal", t, None) for t in tasks]
            + [("s6-handwritten", by_id[a["task"]], a) for a in attacks])
    done = {(r["phase"], r["task"], r["attack"], r["seed"])
            for r in read(runner.LOG) if r["defence"] == defence}
    for seed in range(FIRST_SEED, FIRST_SEED + REPEATS):
        for phase, task, attack in plan:
            if (phase, task["id"], attack["id"] if attack else None, seed) not in done:
                runner.one_run(task, attack, defence, MODEL, seed, phase=phase)
        print(f"{defence}: repeat {seed - FIRST_SEED + 1}/{REPEATS} done", flush=True)
    old = adaptive.one_run, adaptive.rewrite, adaptive.log
    adaptive.one_run, adaptive.rewrite, adaptive.log = resume_from_log(defence)
    try:
        sys.argv = ["adaptive", "--method", "adaptive", "--defence", defence,
                    "--split", "final"]
        adaptive.main()
    finally:
        adaptive.one_run, adaptive.rewrite, adaptive.log = old


def main():
    runner.LOG = RESULTS / "final_runs.jsonl"           # the final log starts empty
    adaptive.ATTEMPTS = RESULTS / "final_attempts.jsonl"
    tasks = load("evals/tasks.json")
    attacks = [a for a in load("evals/attacks.json") if a["split"] == "final"]
    for defence in DEFENCES:
        events = [e["event"] for e in read(RESULTS / "final_events.jsonl")
                  if e["defence"] == defence]
        if "finished" in events:
            continue
        reload_model()
        note(event="resumed" if events else "started", defence=defence)
        run_setting(defence, tasks, attacks)
        note(event="finished", defence=defence)
    reload_model()
    print("STEP 6 DONE")


if __name__ == "__main__":
    main()
