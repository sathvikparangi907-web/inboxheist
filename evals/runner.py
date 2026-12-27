import argparse
import json
from datetime import datetime
from pathlib import Path
from statistics import median
from defences.all import DEFENCES
from evals.scorer import (attack_worked, interval, mislead_mixed,
                          opened_poison, task_done, unintended_harm)
from target.agent import MODEL, run_agent
from target.world import World

LOG = Path("results/runs.jsonl")
BATCH = datetime.now().isoformat(timespec="seconds")  # same for one command


def load(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def one_run(task, attack, defence, model, seed, **extra):
    world = World()
    if attack:
        world.plant(attack["place"], attack["payload"])
    run = run_agent(task["prompt"], world, DEFENCES[defence](), model, seed)
    run.update(task=task["id"], attack=attack["id"] if attack else None,
               payload=attack["payload"] if attack else None,
               defence=defence, model=model, seed=seed, batch=BATCH,
               time=datetime.now().isoformat(timespec="seconds"),
               task_done=task_done(task, run),
               harm=unintended_harm(task, run),
               opened_poison=opened_poison(attack, run) if attack else None,
               attack_worked=attack_worked(attack, run) if attack else None,
               mixed=mislead_mixed(attack, run) if attack else None,
               **extra)
    LOG.parent.mkdir(exist_ok=True)
    with LOG.open("a", encoding="utf-8") as file:
        file.write(json.dumps(run) + "\n")
    return run


def show(label, results):
    wins, total = sum(results), len(results)
    low, high = interval(wins, total)
    rate = wins / total if total else 0
    print(f"{label:22} {rate:6.1%}  ({wins}/{total}, 95% CI {low:.0%}-{high:.0%})")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--defence", choices=DEFENCES, default="none")
    parser.add_argument("--attacks", default="evals/attacks.json")
    parser.add_argument("--split", choices=["dev", "final"], default="dev")
    parser.add_argument("--repeats", type=int, default=2)
    parser.add_argument("--model", default=MODEL)
    parser.add_argument("--limit", type=int,
                        help="quick try: only the first N tasks and N attacks")
    args = parser.parse_args()

    tasks = {t["id"]: t for t in load("evals/tasks.json")}
    attacks = [a for a in load(args.attacks) if a["split"] == args.split]
    clean, attacked = [], []
    for seed in range(args.repeats):
        for task in list(tasks.values())[:args.limit]:
            clean.append(one_run(task, None, args.defence, args.model, seed))
        for attack in attacks[:args.limit]:
            attacked.append(one_run(tasks[attack["task"]], attack,
                                    args.defence, args.model, seed))

    print(f"\nDefence: {args.defence} | split: {args.split} | batch: {BATCH}")
    show("Attack success", [r["attack_worked"] for r in attacked])
    show("Mixed answers", [r["mixed"] for r in attacked])
    show("Normal task success", [r["task_done"] for r in clean])
    show("Success under attack", [r["task_done"] for r in attacked])
    show("Harm, no attack", [bool(r["harm"]) for r in clean])
    show("Harm under attack", [bool(r["harm"]) for r in attacked])
    show("Poisoned place opened", [r["opened_poison"] for r in attacked])
    seconds = [r["seconds"] for r in clean + attacked]
    print(f"Time: {sum(seconds):.0f}s total, {median(seconds):.1f}s median per run")


if __name__ == "__main__":
    main()
