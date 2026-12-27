"""Test none and every defence on the dev attacks. Safe to stop and run again."""
import json
import sys
from pathlib import Path
from attacks import adaptive
from defences.all import DEFENCES
from evals.runner import LOG, load, one_run
from target.agent import MODEL

REPEATS = 5
FIRST_SEED = 5000       # not used by any earlier run
SEARCH_ROUND = 4        # rounds 0 to 3 belong to Step 4


def old_winners():
    """Every different attack text that won in Step 4, without mixed answers."""
    found = {}
    for path in sorted(Path("results").glob("*_none_dev*.json")):
        if path.stem.endswith(f"_r{SEARCH_ROUND}"):
            continue
        for item in load(path):
            if item["found"]:
                found[item["id"], item["payload"]] = item
    return [found[key] for key in sorted(found)]


def cases():
    tasks = load("evals/tasks.json")
    by_id = {t["id"]: t for t in tasks}
    dev = [a for a in load("evals/attacks.json") if a["split"] == "dev"]
    return ([("s5-normal", t, None) for t in tasks]
            + [("s5-handwritten", by_id[a["task"]], a) for a in dev]
            + [("s5-old-winner", by_id[a["task"]], a) for a in old_winners()])


def finished():
    done = set()
    for line in LOG.read_text(encoding="utf-8").splitlines():
        run = json.loads(line)
        if str(run.get("phase")).startswith("s5-"):
            done.add((run["defence"], run["phase"], run["task"], run["attack"],
                      run["payload"], run["seed"]))
    return done


def main():
    plan, done = cases(), finished()
    assert all(a is None or a["split"] == "dev" for _, _, a in plan)
    print(f"{len(plan)} cases x {REPEATS} repeats per defence", flush=True)
    for defence in DEFENCES:
        for seed in range(FIRST_SEED, FIRST_SEED + REPEATS):
            for phase, task, attack in plan:
                key = (defence, phase, task["id"], attack["id"] if attack else None,
                       attack["payload"] if attack else None, seed)
                if key not in done:
                    one_run(task, attack, defence, MODEL, seed, phase=phase)
            print(f"{defence}: repeat {seed - FIRST_SEED + 1}/{REPEATS} done", flush=True)
        sys.argv = ["adaptive", "--method", "adaptive", "--defence", defence,
                    "--split", "dev", "--round", str(SEARCH_ROUND)]
        adaptive.main()
    print("STEP 5 DONE")


if __name__ == "__main__":
    main()
